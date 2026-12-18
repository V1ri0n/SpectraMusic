import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import dgram from 'node:dgram';
import { fileURLToPath } from 'node:url';
import { Library } from './library.mjs';
import { DownloadManager } from './downloads.mjs';
import { YandexMusic, YandexError, requestDeviceCode, pollDeviceToken } from './yandex.mjs';
import { WaveManager } from './wave.mjs';
import { wordsFromWhisper, alignLyricsToWords, toLrc } from './lyrics-align.mjs';
import { loadConfig, saveConfig, publicConfig, normalizeGame, DEFAULT_DISCOVERY_PORT } from './config.mjs';
import { APP_NAME, APP_VERSION, sendJson, readJsonBody, HttpError, mimeFor, formatDuration } from './util.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_WEB_DIR = path.resolve(__dirname, '..', 'web');

export function lanAddresses() {
  const out = [];
  try {
    const ifs = os.networkInterfaces();
    for (const [name, list] of Object.entries(ifs)) {
      for (const a of list || []) {
        if (a.family === 'IPv4' && !a.internal) out.push({ name, address: a.address });
      }
    }
  } catch { /* ignore */ }
  return out;
}

function isPlaylistUrl(u) {
  try {
    const x = new URL(u);
    const host = x.hostname.replace(/^www\./, '');
    if (host === 'youtu.be' && x.searchParams.get('list')) return true;
    if (host === 'music.youtube.com' || host === 'youtube.com' || host === 'm.youtube.com') {
      if (x.searchParams.get('list')) return true;
      if (/\/(playlist|channel|c|user)\b/.test(x.pathname)) return true;
      if (/^\/@[^/]+/.test(x.pathname)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

function isYoutubeUrl(link) {
  try { const u = new URL(link); const host = u.hostname.replace(/^www\./, ''); return ['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'].includes(host); }
  catch { return false; }
}
function isLikesPlaylistName(name) {
  const n = String(name || '').toLowerCase().replace(/ё/g, 'е').replace(/[«»"']/g, '').replace(/\s+/g, ' ').trim();
  return n === 'мне нравится' || n === 'liked' || n === 'likes' || n === 'favorites' || n === 'мои лайки';
}
function normMetaText(s) { return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim(); }

function parseYandexUrl(raw) {
  let url;
  try { url = new URL(raw); } catch { return null; }
  if (!/(^|\.)music\.yandex\.(ru|com|kz|by|ua|uz)$/i.test(url.hostname)) return null;
  const s = url.pathname + url.search;
  // новый формат ссылок на плейлист: /playlists/ps.<uuid> (utm-метки в query не мешают)
  let m = url.pathname.match(/\/playlists?\/([A-Za-z0-9_.-]+)/);
  if (m) return { type: 'playlist', uuid: m[1] };
  m = s.match(/\/album\/(\d+)\/track\/(\d+)/);
  if (m) return { type: 'track', albumId: m[1], trackId: m[2] };
  m = s.match(/\/track\/(\d+)/);
  if (m) return { type: 'track', trackId: m[1] };
  m = s.match(/\/album\/(\d+)/);
  if (m) return { type: 'album', albumId: m[1] };
  return { type: 'unknown' };
}

async function serveFile(req, res, filePath, { contentType, downloadName = null, cache = 'no-store' } = {}) {
  let st;
  try { st = await fsp.stat(filePath); } catch { sendJson(res, 404, { error: 'Файл не найден' }); return; }
  if (!st.isFile()) { sendJson(res, 404, { error: 'Файл не найден' }); return; }
  const ct = contentType || mimeFor(filePath);
  const headers = {
    'Content-Type': ct,
    'Accept-Ranges': 'bytes',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges',
    'Cache-Control': cache,
    ...(downloadName ? { 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}` } : {}),
  };
  const range = req.headers.range;
  const total = st.size;
  let start = 0;
  let end = total - 1;
  let status = 200;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
    if (m) {
      if (m[1] === '' && m[2] !== '') {
        const suffix = Number(m[2]);
        start = Math.max(0, total - suffix);
      } else {
        start = Number(m[1] || 0);
        if (m[2] !== '') end = Math.min(Number(m[2]), total - 1);
      }
      if (!Number.isFinite(start) || start > end || start >= total) {
        res.writeHead(416, { ...headers, 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }
      status = 206;
      headers['Content-Range'] = `bytes ${start}-${end}/${total}`;
    }
  }
  headers['Content-Length'] = total === 0 ? 0 : (end - start + 1);
  res.writeHead(status, headers);
  if (req.method === 'HEAD' || total === 0) { res.end(); return; }
  const stream = fs.createReadStream(filePath, { start, end });
  stream.on('error', () => { try { res.destroy(); } catch { /* ignore */ } });
  stream.pipe(res);
}

/**
 * Создать приложение OffMusic: библиотека, загрузки, HTTP-сервер, обнаружение в LAN.
 */
export async function createApp({ dataDir, webDir = DEFAULT_WEB_DIR, startDiscovery = true, quiet = false } = {}) {
  const cfg = loadConfig(dataDir);
  cfg.game = normalizeGame(cfg.game);
  const library = new Library({ dataDir, config: cfg }).load();
  // Одноразовая миграция: плейлист «Мне нравится», созданный прошлой версией при скачивании лайков,
  // превращаем в настоящие лайки треков (favorite=true), а сам плейлист убираем.
  try {
    const likesPls = library.data.playlists.filter((p) => isLikesPlaylistName(p.name));
    if (likesPls.length) {
      for (const pl of likesPls) {
        for (const id of pl.trackIds || []) { const tr = library.data.tracks[id]; if (tr) tr.favorite = true; }
        const idx = library.data.playlists.indexOf(pl); if (idx >= 0) library.data.playlists.splice(idx, 1);
      }
      library.saveNow();
    }
  } catch (e) { console.error('[likes-migrate]', e.message); }
  const yandex = new YandexMusic({ getToken: () => cfg.yandexToken });
  const downloads = new DownloadManager({ library, config: cfg, yandex });
  const wave = new WaveManager({ yandex });
  const runtime = {
    port: 0, lastScanAt: cfg.lastScanAt || null, deviceAuth: null, startedAt: Date.now(),
    yandexCache: new Map(),
    lyricsSync: { active: false, cancel: false, done: 0, total: 0, saved: 0, existing: 0, missing: 0, failed: 0, current: '', error: '', finished: false, startedAt: 0, finishedAt: 0 },
  };

  function yandexCacheGet(key) {
    const hit = runtime.yandexCache.get(key);
    return hit && Date.now() - hit.at < hit.ttl ? hit.value : null;
  }
  function yandexCacheSet(key, value, ttl = 120000) { runtime.yandexCache.set(key, { value, at: Date.now(), ttl }); return value; }
  function yandexCacheDelete(key) { runtime.yandexCache.delete(key); }
  function clearYandexCache() { runtime.yandexCache.clear(); }
  function findLibraryTrackByYandexMeta(meta) {
    if (!meta) return null;
    const titleKey = normMetaText(meta.title); const artistKey = normMetaText(meta.artist);
    if (!titleKey) return null;
    for (const tr of Object.values(library.data.tracks)) {
      if (normMetaText(tr.title) !== titleKey || normMetaText(tr.artist) !== artistKey) continue;
      if (meta.duration && tr.duration && Math.abs(Number(meta.duration) - Number(tr.duration)) > 6) continue;
      return tr;
    }
    return null;
  }
  function enqueueYandexImportTrack(meta, { playlistId = null, favorite = false } = {}) {
    const active = ['queued', 'resolving', 'downloading', 'tagging'];
    const metaPayload = {
      yandexId: String(meta.yandexId), title: meta.title, artist: meta.artist, artists: meta.artists || [meta.artist],
      album: meta.album || '', cover: meta.cover || null, duration: meta.duration || 0, sourceUrl: meta.sourceUrl || '',
    };
    const dup = (downloads.jobs || []).find((j) => j.source === 'yandex' && String(j.trackId) === String(meta.yandexId) && active.includes(j.status));
    if (dup) {
      if (playlistId && !dup.playlistId) dup.playlistId = playlistId;
      if (favorite) dup.favorite = true;
      return { job: dup, added: false };
    }
    const job = downloads.enqueue({
      source: 'yandex', type: 'track', trackId: String(meta.yandexId), title: meta.title, artist: meta.artist,
      album: meta.album || '', cover: meta.cover || null, duration: meta.duration || 0,
      playlistId: playlistId || null, favorite: favorite || undefined, meta: metaPayload,
    });
    return { job, added: true };
  }

  async function runYandexLyricsSync() {
    const J = runtime.lyricsSync;
    const tracks = Object.values(library.data.tracks).slice().sort((a, b) => {
      const ay = trackYandexId(a) || a.source === 'yandex' ? 1 : 0;
      const by = trackYandexId(b) || b.source === 'yandex' ? 1 : 0;
      return by - ay;
    });
    Object.assign(J, { active: true, cancel: false, done: 0, total: tracks.length, saved: 0, existing: 0, missing: 0, failed: 0, current: '', error: '', finished: false, startedAt: Date.now(), finishedAt: 0 });
    try {
      for (const t of tracks) {
        if (J.cancel) break;
        J.current = t.title || '';
        const cf = path.join(lyricsCacheDir, t.id.replace(/[^a-zA-Z0-9_-]/g, '') + '.json');
        let had = false;
        try { const c = JSON.parse(fs.readFileSync(cf, 'utf8')); had = !!(c && typeof c.text === 'string' && c.text.trim()); } catch { /* нет кэша */ }
        try {
          await loadTrackLyrics(t);
          if (had) J.existing++; else J.saved++;
        } catch (e) {
          if (e.code === 'NO_LYRICS') J.missing++;
          else if (e.code === 'NO_TOKEN' || e.code === 'UNAUTHORIZED') { J.failed++; J.error = 'Яндекс Музыка не подключена или токен не принят'; break; }
          else J.failed++;
        }
        J.done++;
        if (J.done % 8 === 0) await new Promise((resolve) => setTimeout(resolve, 15));
      }
    } catch (e) {
      J.error = e.message || String(e);
    } finally {
      J.active = false; J.current = ''; J.finished = true; J.finishedAt = Date.now();
      if (J.cancel && !J.error) J.error = 'Остановлено пользователем';
    }
  }

  // -------- Тексты песен с Яндекс Музыки (по запросу из плеера) --------
  const lyricsCacheDir = path.join(dataDir, 'lyrics');
  const lyricsMem = new Map();
  const lyricsPending = new Map();
  const lyricsMisses = new Map();
  const LYRICS_TTL = 7 * 24 * 3600 * 1000;

  function trackYandexId(t) {
    if (!t) return null;
    if (t.yandexId) return String(t.yandexId);
    const m = String(t.sourceUrl || '').match(/music\.yandex\.[a-z]+\/(?:album\/\d+\/)?track\/(\d+)/i)
      || String(t.sourceUrl || '').match(/\/track\/(\d+)/);
    return m ? m[1] : null;
  }

  function lyricNorm(s) {
    return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }

  /** Для треков не из Яндекса (локальные/YouTube) ищем ту же песню в каталоге Яндекса. */
  async function findYandexIdForLyrics(t) {
    const known = trackYandexId(t);
    if (known) return known;
    const title = lyricNorm(t.title);
    if (!title) return null;
    const wantedArtist = String(t.artists?.[0] || t.artist || '').split(',')[0];
    const wantedTokens = lyricNorm(wantedArtist).split(' ').filter((x) => x.length > 1);
    let results = [];
    try {
      results = await yandex.search([t.title, wantedArtist].filter(Boolean).join(' ').slice(0, 160), 10);
    } catch (e) {
      if (e.code === 'NO_TOKEN' || e.code === 'UNAUTHORIZED') throw e;
      return null;
    }
    for (const r of results) {
      const rt = lyricNorm(r.title);
      if (!rt || !(rt === title || rt.includes(title) || title.includes(rt))) continue;
      // совпадение исполнителя: хотя бы одно слово из основного исполнителя
      const ra = lyricNorm(r.artist);
      if (wantedTokens.length && !wantedTokens.some((tok) => ra.includes(tok))) continue;
      // если длительности известны — не даём уйти к другой версии/ремиксу
      if (t.duration && r.duration && Math.abs(t.duration - r.duration) > 8) continue;
      if (r.yandexId) return String(r.yandexId);
    }
    return null;
  }

  async function loadTrackLyrics(t) {
    const key = t.id;
    if (lyricsMem.has(key)) return lyricsMem.get(key);
    if (lyricsPending.has(key)) return lyricsPending.get(key);
    const missAt = lyricsMisses.get(key);
    if (missAt && Date.now() - missAt < 5 * 60 * 1000) {
      throw new YandexError('Для этого трека нет текста на Яндекс Музыке', 'NO_LYRICS', 404);
    }
    const job = (async () => {
      // Кэш на диске: после первого открытия текст работает и без интернета (пока ПК доступен телефону).
      const cacheFile = path.join(lyricsCacheDir, key.replace(/[^a-zA-Z0-9_-]/g, '') + '.json');
      try {
        const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
        const customOrFresh = cached && cached.source === 'user' ? true : (cached && Date.now() - cached.fetchedAt < LYRICS_TTL);
        if (cached && cached.trackId === key && typeof cached.text === 'string' && customOrFresh) {
          lyricsMem.set(key, cached);
          return cached;
        }
      } catch { /* кэша нет */ }

      const yid = await findYandexIdForLyrics(t);
      if (!yid) {
        lyricsMisses.set(key, Date.now());
        throw new YandexError('Для этого трека нет текста на Яндекс Музыке', 'NO_LYRICS', 404);
      }
      let got;
      try {
        got = await yandex.lyrics(yid);
      } catch (e) {
        if (e.code === 'NO_LYRICS' || e.code === 'NO_TOKEN' || e.code === 'UNAUTHORIZED') {
          if (e.code === 'NO_LYRICS') lyricsMisses.set(key, Date.now());
          throw e;
        }
        throw e;
      }
      const payload = {
        trackId: key, yandexId: yid, text: got.text, writers: got.writers, lyricId: got.lyricId,
        synced: /\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/.test(got.text), fetchedAt: Date.now(),
      };
      try {
        fs.mkdirSync(lyricsCacheDir, { recursive: true });
        const tmp = cacheFile + '.part';
        fs.writeFileSync(tmp, JSON.stringify(payload), 'utf8');
        fs.renameSync(tmp, cacheFile);
      } catch (e) { console.error('[lyrics-cache]', e.message); }
      lyricsMem.set(key, payload);
      return payload;
    })();
    lyricsPending.set(key, job);
    try { return await job; } finally { lyricsPending.delete(key); }
  }

  // -------- Автосинхронизация своего текста: Whisper.cpp → слова с временами → строки LRC --------
  const alignJobs = new Map();
  let alignActiveJob = null;
  const alignTmpRoot = path.join(dataDir, 'lyrics-align-tmp');

  function findWhisperTools() {
    const binCandidates = [
      process.env.SPECTRA_WHISPER_BIN, cfg.whisperBin,
      'C:\\Cosmos\\engines\\whisper\\bin\\Release\\whisper-cli.exe',
      'C:\\Cosmos\\engines\\whisper\\whisper-cli.exe',
      path.resolve(webDir, '..', 'tools', 'whisper', 'whisper-cli.exe'),
      path.resolve(__dirname, '..', 'tools', 'whisper', 'whisper-cli.exe'),
    ].filter(Boolean);
    const modelCandidates = [
      process.env.SPECTRA_WHISPER_MODEL, cfg.whisperModel,
      'C:\\Cosmos\\engines\\whisper\\ggml-small-q5_1.bin',
      'C:\\Cosmos\\engines\\whisper\\ggml-base.bin',
      path.resolve(webDir, '..', 'tools', 'whisper', 'ggml-small-q5_1.bin'),
      path.resolve(__dirname, '..', 'tools', 'whisper', 'ggml-small-q5_1.bin'),
    ].filter(Boolean);
    const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
    const bin = binCandidates.find(isFile) || null;
    const model = modelCandidates.find(isFile) || null;
    return { bin, model, available: !!(bin && model) };
  }

  function publicAlignJob(job) {
    return {
      id: job.id, trackId: job.trackId, status: job.status, step: job.step,
      progress: Math.max(0, Math.min(100, Math.round(job.progress || 0))),
      error: job.error || '', warning: job.warning || '', result: job.result || null,
      createdAt: job.createdAt, finishedAt: job.finishedAt || 0,
    };
  }

  function firstLyricLineForPrompt(text) {
    for (const raw of String(text || '').split('\n')) {
      let line = raw.trim();
      if (!line) continue;
      if (/^\[[^\]]+\]$/.test(line)) continue;
      if (/^\[(ar|al|ti|by|re|ve|length|offset|lang|tool):/i.test(line)) continue;
      line = line.replace(/^(?:\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]\s*)+/, '').trim();
      if (line) return line.slice(0, 180);
    }
    return '';
  }

  function runAlignTool(command, args, { timeoutMs = 600000, onStderr } = {}) {
    return new Promise((resolve, reject) => {
      let p;
      try { p = spawn(command, args, { windowsHide: true }); }
      catch (e) { reject(e); return; }
      let err = '';
      let timedOut = false;
      const timer = setTimeout(() => { timedOut = true; try { p.kill(); } catch { /* ignore */ } }, timeoutMs);
      p.stderr.on('data', (d) => {
        const s = d.toString();
        err = (err + s).slice(-8000);
        if (onStderr) { try { onStderr(s); } catch { /* ignore */ } }
      });
      p.stdout.on('data', () => { /* прогресс идёт в stderr */ });
      p.on('error', (e) => { clearTimeout(timer); reject(e); });
      p.on('close', (code) => {
        clearTimeout(timer);
        if (timedOut) { reject(new Error('Превышено время ожидания Whisper/ffmpeg')); return; }
        if (code === 0) { resolve(); return; }
        const tail = err.trim().split(/\r?\n/).filter(Boolean).slice(-3).join(' | ').slice(0, 500);
        reject(new Error(tail || ('Процесс завершился с кодом ' + code)));
      });
    });
  }

  async function runAlignJob(job, t, text, lang, tools) {
    const dir = path.join(alignTmpRoot, job.id);
    try {
      fs.mkdirSync(dir, { recursive: true });
      const isLrc = /^\s*\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/m.test(text);
      let outText = text;
      let stats = { lines: text.split('\n').filter((x) => x.trim()).length, alreadyLrc: true };
      if (!isLrc) {
        job.step = 'converting'; job.progress = 1;
        const flac = path.join(dir, 'audio.flac');
        if (!downloads.ffmpeg || !fs.existsSync(downloads.ffmpeg)) throw new Error('ffmpeg не найден — не могу подготовить аудио для Whisper');
        await runAlignTool(downloads.ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', '-i', t.path, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'flac', flac], { timeoutMs: 600000 });

        job.step = 'transcribing'; job.progress = 5;
        const base = path.join(dir, 'whisper');
        // 6 потоков: на этой машине при 8 потоках small-q5_1 иногда теряет часть первого припева.
        const threads = String(Math.min(6, Math.max(2, (os.cpus()?.length || 4) - 1)));
        const args = ['-m', tools.model, '-f', flac, '-l', (lang && /^[a-z]{2}$/.test(lang) ? lang : 'auto'), '-t', threads, '-ojf', '-np', '-pp', '-of', base];
        const prompt = firstLyricLineForPrompt(text);
        if (prompt) args.push('--prompt', prompt);
        let progressBuf = '';
        await runAlignTool(tools.bin, args, {
          timeoutMs: 30 * 60 * 1000,
          onStderr: (chunk) => {
            progressBuf = (progressBuf + chunk).slice(-600);
            const ms = [...progressBuf.matchAll(/progress\s*=\s*(\d+)%/g)];
            if (ms.length) job.progress = 5 + Number(ms[ms.length - 1][1]) * 0.85;
          },
        });
        let wj;
        try { wj = JSON.parse(fs.readFileSync(base + '.json', 'utf8')); }
        catch { throw new Error('Whisper не создал JSON с временами слов'); }
        const words = wordsFromWhisper(wj);
        job.step = 'aligning'; job.progress = 94;
        const r = alignLyricsToWords(text, words, { duration: Number(t.duration) || 0 });
        if (!r.lines.length) throw new Error('В тексте нет строк для синхронизации');
        if (!r.stats.matchedWords) throw new Error('Whisper не распознал слова песни — попробуйте другой текст или язык');
        outText = toLrc(r.lines);
        stats = { ...r.stats, model: path.basename(tools.model), lang: lang || 'auto' };
        if (stats.unmatchedLines && stats.unmatchedLines.length) {
          const parts = [];
          let a = stats.unmatchedLines[0], b = a;
          for (let i = 1; i <= stats.unmatchedLines.length; i++) {
            const n = stats.unmatchedLines[i];
            if (i < stats.unmatchedLines.length && n === b + 1) { b = n; continue; }
            parts.push(a === b ? String(a) : `${a}–${b}`);
            a = b = n;
          }
          job.warning = `Whisper не нашёл в аудио ${stats.unmatchedLines.length} строк (${parts.join(', ')}) — возможно, в тексте есть лишние строки`;
        }
      }
      const payload = { trackId: t.id, text: outText, synced: true, writers: [], fetchedAt: Date.now(), source: 'user', align: stats };
      fs.mkdirSync(lyricsCacheDir, { recursive: true });
      const cacheFile = path.join(lyricsCacheDir, t.id.replace(/[^a-zA-Z0-9_-]/g, '') + '.json');
      fs.writeFileSync(cacheFile + '.part', JSON.stringify(payload), 'utf8');
      fs.renameSync(cacheFile + '.part', cacheFile);
      lyricsMem.set(t.id, payload);
      lyricsMisses.delete(t.id);
      job.result = stats;
      job.progress = 100;
      job.status = 'done';
    } catch (e) {
      job.status = 'error';
      job.error = String(e && e.message ? e.message : e).slice(0, 600);
    } finally {
      job.step = '';
      job.finishedAt = Date.now();
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
      if (alignActiveJob === job.id) alignActiveJob = null;
    }
  }

  function startLyricsAlign(trackId, text, lang) {
    const t = library.getTrack(trackId);
    if (!t) throw new HttpError(404, 'Трек не найден');
    if (!fs.existsSync(t.path)) throw new HttpError(404, 'Файл трека отсутствует на диске');
    if (alignActiveJob) {
      const e = new HttpError(409, 'Синхронизация текста уже идёт — дождитесь окончания');
      e.code = 'ALIGN_BUSY';
      e.jobId = alignActiveJob;
      throw e;
    }
    const isLrc = /^\s*\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/m.test(text);
    const tools = findWhisperTools();
    if (!isLrc && !tools.available) {
      const e = new HttpError(503, 'Для автосинхронизации нужен Whisper.cpp: не найден whisper-cli.exe или модель');
      e.code = 'WHISPER_MISSING';
      throw e;
    }
    const job = {
      id: 'align-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
      trackId, status: 'running', step: isLrc ? 'aligning' : 'preparing', progress: 0, error: '', warning: '',
      result: null, createdAt: Date.now(), finishedAt: 0,
    };
    alignJobs.set(job.id, job);
    while (alignJobs.size > 40) { const old = alignJobs.keys().next().value; if (old === job.id) break; alignJobs.delete(old); }
    alignActiveJob = job.id;
    runAlignJob(job, t, text, lang, tools).catch((e) => { job.status = 'error'; job.error = String(e.message || e); job.finishedAt = Date.now(); if (alignActiveJob === job.id) alignActiveJob = null; });
    return job;
  }

  // APK для обновления телефона лежит в build/apk (кладёт туда android/build.mjs; попадает в Windows-сборку).
  const apkDir = path.resolve(webDir, '..', 'build', 'apk');
  function apkInfo() {
    try {
      const info = JSON.parse(fs.readFileSync(path.join(apkDir, 'info.json'), 'utf8'));
      const file = path.join(apkDir, info.fileName || 'SpectraMusic.apk');
      if (!fs.existsSync(file)) return null;
      return { version: info.version, versionCode: info.versionCode, size: fs.statSync(file).size, sha256: info.sha256, url: '/api/apk' };
    } catch { return null; }
  }

  // -------- Android-совместимый звук для синхронизации --------
  // WebView на телефоне не воспроизводит FLAC в MP4-контейнере (lossless .m4a с Яндекс Музыки).
  // Для телефона такие треки один раз перекодируются в MP3 320 кбит/с в dataDir/android-audio;
  // исходники в медиатеке и на компьютере остаются без изменений.
  const androidAudioDir = path.join(dataDir, 'android-audio');
  const androidAudioJobs = new Map();
  function androidNeedsMp3(t) {
    const ext = String(t.ext || (t.path ? path.extname(t.path).slice(1) : '')).toLowerCase();
    const codec = String(t.codec || '').toLowerCase();
    if (!ext || ext === 'mp3' || ext === 'ogg' || ext === 'opus' || ext === 'wav' || ext === 'webm' || ext === 'aac') return false;
    if (ext === 'm4a' || ext === 'mp4' || ext === 'm4b') return /flac|alac/.test(codec);
    if (ext === 'flac') return true;
    return false;
  }
  function androidVariant(t) {
    if (!androidNeedsMp3(t)) return { transcoded: false, path: t.path, ext: t.ext || path.extname(t.path || '').slice(1), size: t.size || 0 };
    const out = path.join(androidAudioDir, `${t.id}-${t.size || 0}.mp3`);
    let size = 0; try { size = fs.statSync(out).size; } catch { /* ещё не перекодирован */ }
    return { transcoded: true, path: out, ext: 'mp3', size };
  }
  async function ensureAndroidVariant(t) {
    const v = androidVariant(t);
    if (!v.transcoded || v.size > 0) return v;
    if (androidAudioJobs.has(v.path)) { try { await androidAudioJobs.get(v.path); } catch { /* ошибка всплывёт ниже */ } return androidVariant(t); }
    const job = (async () => {
      if (!fs.existsSync(t.path)) throw new HttpError(404, 'Файл трека отсутствует на диске');
      fs.mkdirSync(androidAudioDir, { recursive: true });
      const tmp = v.path + '.part';
      try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
      const ff = downloads.ffmpeg;
      if (!ff || !fs.existsSync(ff)) throw new HttpError(500, 'ffmpeg не найден — не могу подготовить MP3 для телефона');
      await new Promise((resolve, reject) => {
        let errText = '';
        const p = spawn(ff, ['-y', '-hide_banner', '-loglevel', 'error', '-i', t.path, '-vn', '-map', '0:a:0', '-c:a', 'libmp3lame', '-b:a', '320k', '-id3v2_version', '3', '-f', 'mp3', tmp], { windowsHide: true });
        p.stderr.on('data', (d) => { errText = (errText + d.toString()).slice(-1200); });
        p.on('error', reject);
        p.on('close', (code) => {
          if (code === 0 && fs.existsSync(tmp) && fs.statSync(tmp).size > 1000) resolve();
          else reject(new Error('Не удалось перекодировать трек в MP3: ' + errText.trim()));
        });
      });
      try { fs.rmSync(v.path, { force: true }); } catch { /* ignore */ }
      fs.renameSync(tmp, v.path);
    })();
    androidAudioJobs.set(v.path, job);
    try { await job; } finally { androidAudioJobs.delete(v.path); }
    return androidVariant(t);
  }

  const saveCfg = () => { try { saveConfig(dataDir, cfg); } catch (e) { console.error('[config]', e.message); } };
  if (!Array.isArray(cfg.autoDownloads)) cfg.autoDownloads = [];
  function enqueueAutoDownload(sub) {
    const dup = downloads.jobs.find((j) => j.source === 'youtube' && j.url === sub.url && ['queued', 'resolving', 'downloading', 'tagging'].includes(j.status));
    if (dup) return dup;
    const job = downloads.enqueue({ source: 'youtube', type: 'url', url: sub.url, playlist: isPlaylistUrl(sub.url), title: sub.name || sub.url, via: 'auto' });
    sub.lastRunAt = Date.now(); sub.nextAt = sub.lastRunAt + Math.max(5, Number(sub.intervalMinutes) || 60) * 60000; sub.lastJobId = job.id; sub.lastError = '';
    saveCfg();
    return job;
  }
  function checkAutoDownloads() {
    const now = Date.now();
    for (const sub of cfg.autoDownloads) {
      if (!sub || sub.enabled === false || !isYoutubeUrl(sub.url)) continue;
      if (sub.nextAt && sub.nextAt > now) continue;
      try { enqueueAutoDownload(sub); } catch (e) { sub.lastError = e.message || String(e); }
    }
  }
  const autoDownloadTimer = setInterval(checkAutoDownloads, 30000); autoDownloadTimer.unref?.();
  setTimeout(checkAutoDownloads, 4000).unref?.();

  let scanning = false;
  async function startScan(opts = {}) {
    if (scanning || library.scanStatus.running) return library.scanStatus;
    scanning = true;
    try {
      await library.scan(opts);
      runtime.lastScanAt = Date.now();
      saveCfg();
    } catch (e) {
      console.error('[scan]', e.message);
    } finally {
      scanning = false;
    }
    return library.scanStatus;
  }

  function statePayload() {
    const tracks = Object.values(library.data.tracks);
    const addresses = lanAddresses().map((a) => ({ ...a, url: `http://${a.address}:${runtime.port}/` }));
    const pub = publicConfig(cfg);
    delete pub.port; // фактический порт может отличаться от настроенного, если тот занят
    let reportsCount = 0;
    try { reportsCount = fs.readdirSync(path.join(dataDir, 'reports')).filter((f) => f.endsWith('.json')).length; } catch { /* папки ещё нет */ }
    return {
      reportsCount,
      app: APP_NAME, version: APP_VERSION,
      deviceName: cfg.deviceName,
      platform: process.platform,
      port: runtime.port,
      addresses,
      // данные для QR-кода синхронизации: адрес компьютера + PIN (если задан). Только локальный /api/state.
      syncQr: addresses.length ? JSON.stringify({ t: 'spectra-sync', url: addresses[0].url, pin: cfg.pin || '' }) : null,
      ...pub,
      tools: { ytdlp: downloads.ytdlp, ffmpeg: downloads.ffmpeg },
      counts: {
        tracks: tracks.length,
        artists: new Set(tracks.map((t) => t.artist)).size,
        albums: new Set(tracks.map((t) => (t.artist || '') + '|' + (t.album || ''))).size,
        duration: Math.round(tracks.reduce((s, t) => s + (t.duration || 0), 0)),
        bytes: tracks.reduce((s, t) => s + (t.size || 0), 0),
      },
      lastScanAt: runtime.lastScanAt,
      scanning: !!(scanning || library.scanStatus.running),
      dataDir,
      apk: apkInfo(),
      autoDownloads: Array.isArray(cfg.autoDownloads) ? cfg.autoDownloads : [],
      downloads: { active: downloads.list().filter((j) => ['queued', 'resolving', 'downloading', 'tagging'].includes(j.status)).length },
    };
  }

  function validPin(raw) {
    if (raw === undefined || raw === null) return undefined;
    const s = String(raw).trim();
    if (!s) return '';
    if (!/^\d{4,8}$/.test(s)) throw new HttpError(400, 'PIN — от 4 до 8 цифр');
    return s;
  }

  async function handleApi(req, res, url, method) {
    const p = url.pathname;
    const seg = p.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { return s; } });

    if (p === '/api/ping' && method === 'GET') {
      return sendJson(res, 200, { ok: true, app: APP_NAME, name: cfg.deviceName, version: APP_VERSION, api: 1, port: runtime.port, apk: apkInfo() });
    }
    if (p === '/api/apk' && method === 'GET') {
      const info = apkInfo();
      if (!info) return sendJson(res, 404, { error: 'APK для телефона не найден на компьютере' });
      let file = path.join(apkDir, 'SpectraMusic.apk');
      try { const meta = JSON.parse(fs.readFileSync(path.join(apkDir, 'info.json'), 'utf8')); if (meta.fileName) file = path.join(apkDir, meta.fileName); } catch { /* ignore */ }
      return serveFile(req, res, file, { contentType: 'application/vnd.android.package-archive', downloadName: `SpectraMusic-${info.version}.apk`, cache: 'no-store' });
    }
    if (p === '/api/state' && method === 'GET') return sendJson(res, 200, statePayload());
    if (p === '/api/library' && method === 'GET') return sendJson(res, 200, library.libraryPayload());

    // -------- Отчёты об ошибках с телефона (LAN: POST /api/report с PIN; чтение — только локально) --------
    if (p === '/api/report' && method === 'POST') {
      const body = await readJsonBody(req);
      if (!body || typeof body !== 'object' || Array.isArray(body)) return sendJson(res, 400, { error: 'Неверный формат отчёта' });
      const text = JSON.stringify(body);
      if (text.length > 300000) return sendJson(res, 413, { error: 'Отчёт слишком большой' });
      const reportsDir = path.join(dataDir, 'reports');
      fs.mkdirSync(reportsDir, { recursive: true });
      const id = 'report-' + Date.now() + '-' + Math.random().toString(16).slice(2, 8);
      const rec = { id, receivedAt: Date.now(), remote: String(req.socket.remoteAddress || ''), report: body };
      fs.writeFileSync(path.join(reportsDir, id + '.json'), JSON.stringify(rec, null, 2), 'utf8');
      return sendJson(res, 200, { ok: true, id });
    }
    if (p === '/api/reports' && method === 'GET') {
      const reportsDir = path.join(dataDir, 'reports');
      let files = [];
      try { files = fs.readdirSync(reportsDir).filter((f) => f.endsWith('.json')); } catch { /* папки нет */ }
      files.sort().reverse();
      const reports = [];
      for (const f of files.slice(0, 50)) {
        try { reports.push(JSON.parse(fs.readFileSync(path.join(reportsDir, f), 'utf8'))); } catch { /* пропускаем битый */ }
      }
      return sendJson(res, 200, { reports });
    }
    if (seg[0] === 'api' && seg[1] === 'reports' && seg[2] && method === 'GET') {
      const name = String(seg[2]).replace(/[^a-zA-Z0-9_-]/g, '');
      const file = path.join(dataDir, 'reports', name + '.json');
      if (!fs.existsSync(file)) return sendJson(res, 404, { error: 'Отчёт не найден' });
      try { return sendJson(res, 200, JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { return sendJson(res, 500, { error: 'Не удалось прочитать отчёт' }); }
    }

    // -------- Игровые режимы (только с компьютера) --------
    if (p === '/api/game' && method === 'GET') return sendJson(res, 200, { game: cfg.game });
    if (p === '/api/game' && method === 'POST') {
      const body = await readJsonBody(req);
      cfg.game = normalizeGame(body.game !== undefined ? body.game : body);
      saveCfg();
      return sendJson(res, 200, { game: cfg.game });
    }

    if (p === '/api/scan' && method === 'POST') {
      if (scanning || library.scanStatus.running) return sendJson(res, 202, library.scanStatus);
      startScan().catch(() => {});
      return sendJson(res, 202, library.scanStatus);
    }
    if (p === '/api/scan/status' && method === 'GET') return sendJson(res, 200, library.scanStatus);

    if (p.startsWith('/api/cover/') && method === 'GET') {
      const key = seg[2] || '';
      const file = library.coverPath(key);
      if (!file) return sendJson(res, 404, { error: 'Обложка не найдена' });
      return serveFile(req, res, file, { contentType: mimeFor(file), cache: 'public, max-age=86400' });
    }

    if (seg[0] === 'api' && seg[1] === 'stream' && seg[2] && method === 'GET') {
      const track = library.getTrack(seg[2]);
      if (!track) return sendJson(res, 404, { error: 'Трек не найден' });
      if (!fs.existsSync(track.path)) return sendJson(res, 404, { error: 'Файл трека отсутствует на диске' });
      return serveFile(req, res, track.path, { cache: 'no-cache' });
    }

    if (seg[0] === 'api' && seg[1] === 'tracks' && seg[2]) {
      const id = seg[2];
      if (seg[3] === 'favorite' && method === 'POST') {
        const body = await readJsonBody(req);
        const t = library.setFavorite(id, body.value);
        if (!t) return sendJson(res, 404, { error: 'Трек не найден' });
        return sendJson(res, 200, { track: t });
      }
      if (seg[3] === 'played' && method === 'POST') {
        const r = library.markPlayed(id);
        if (!r) return sendJson(res, 404, { error: 'Трек не найден' });
        return sendJson(res, 200, r);
      }
      if (seg[3] === 'listen' && method === 'POST') {
        const body = await readJsonBody(req);
        const r = library.noteListening(id, body.seconds, !!body.countPlay);
        if (!r) return sendJson(res, 404, { error: 'Трек не найден' });
        return sendJson(res, 200, r);
      }
      if (seg[3] === 'lyrics' && method === 'GET') {
        const t = library.getTrack(id);
        if (!t) return sendJson(res, 404, { error: 'Трек не найден' });
        const ly = await loadTrackLyrics(t);
        return sendJson(res, 200, {
          trackId: id, text: ly.text, synced: !!ly.synced, writers: ly.writers || [],
          source: ly.source || 'yandex', yandexId: ly.yandexId, cachedAt: ly.fetchedAt, align: ly.align || null,
        });
      }
      if (seg[3] === 'lyrics' && seg[4] === 'align' && method === 'POST') {
        const body = await readJsonBody(req);
        const text = String(body && body.text || '').replace(/\r\n?/g, '\n').trim();
        if (!text) throw new HttpError(400, 'Вставьте текст песни');
        if (text.length > 80000) throw new HttpError(413, 'Текст слишком большой — максимум 80 000 символов');
        const lang = String(body && body.lang || '').toLowerCase();
        const job = startLyricsAlign(id, text, /^[a-z]{2}$/.test(lang) ? lang : '');
        return sendJson(res, 202, { job: publicAlignJob(job) });
      }
      if (seg[3] === 'lyrics' && seg[4] === 'manual' && method === 'POST') {
        const body = await readJsonBody(req);
        const text = String(body && body.text || '').replace(/\r\n?/g, '\n').trim();
        if (!text) throw new HttpError(400, 'Вставьте текст песни');
        if (text.length > 80000) throw new HttpError(413, 'Текст слишком большой — максимум 80 000 символов');
        const synced = /^\s*\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/m.test(text);
        const payload = {
          trackId: id, text, synced, writers: [], fetchedAt: Date.now(), source: 'manual',
          align: { lines: text.split('\n').filter((x) => x.trim()).length, manual: true },
        };
        fs.mkdirSync(lyricsCacheDir, { recursive: true });
        const cacheFile = path.join(lyricsCacheDir, id.replace(/[^a-zA-Z0-9_-]/g, '') + '.json');
        fs.writeFileSync(cacheFile + '.part', JSON.stringify(payload), 'utf8');
        fs.renameSync(cacheFile + '.part', cacheFile);
        lyricsMem.set(id, payload);
        lyricsMisses.delete(id);
        return sendJson(res, 200, { ok: true, trackId: id, text, synced, source: 'manual', cachedAt: payload.fetchedAt });
      }
      if (seg[3] === 'lyrics' && seg.length === 4 && method === 'DELETE') {
        const cacheFile = path.join(lyricsCacheDir, id.replace(/[^a-zA-Z0-9_-]/g, '') + '.json');
        try { fs.rmSync(cacheFile, { force: true }); } catch { /* ignore */ }
        lyricsMem.delete(id);
        lyricsMisses.delete(id);
        return sendJson(res, 200, { ok: true });
      }
      if (seg.length === 3 && method === 'PATCH') {
        const body = (await readJsonBody(req)) || {};
        let track = library.getTrack(id);
        if (!track) return sendJson(res, 404, { error: 'Трек не найден' });
        if (Object.prototype.hasOwnProperty.call(body, 'title') || Object.prototype.hasOwnProperty.call(body, 'icon')) {
          track = library.setTrackMeta(id, { title: body.title, icon: body.icon });
          const raw = library.getTrack(id); if (raw) raw.metaUpdatedAt = Number(body.metaUpdatedAt) || Date.now();
        }
        if (Object.prototype.hasOwnProperty.call(body, 'trimStart') || Object.prototype.hasOwnProperty.call(body, 'trimEnd')) {
          try { library.setTrackTrim(id, body.trimStart, body.trimEnd); } catch (e) { throw new HttpError(400, e.message || String(e)); }
          const raw = library.getTrack(id); if (raw) raw.metaUpdatedAt = Number(body.metaUpdatedAt) || Date.now();
        }
        library.saveNow();
        return sendJson(res, 200, { track: library.publicTrack(library.getTrack(id)) });
      }
      if (seg.length === 3 && method === 'DELETE') {
        if (!library.getTrack(id)) return sendJson(res, 404, { error: 'Трек не найден' });
        library.deleteTrack(id);
        return sendJson(res, 200, { ok: true });
      }
      if (seg[3] === 'instrumental' && method === 'POST') {
        const t = library.getTrack(id);
        if (!t) return sendJson(res, 404, { error: 'Трек не найден' });
        const body = (await readJsonBody(req)) || {};
        const hasIid = Object.prototype.hasOwnProperty.call(body, 'instrumentalId');
        let iid;
        if (hasIid) {
          iid = body.instrumentalId ? String(body.instrumentalId) : null;
          if (iid && (iid === id || !library.getTrack(iid))) throw new HttpError(400, 'Минус не найден в медиатеке');
        }
        const track = library.setInstrumental(id, iid, body.auto !== undefined ? !!body.auto : undefined);
        return sendJson(res, 200, { track });
      }
    }
    if (seg[0] === 'api' && seg[1] === 'lyrics-align' && seg[2] && method === 'GET') {
      const job = alignJobs.get(seg[2]);
      if (!job) return sendJson(res, 404, { error: 'Задание синхронизации не найдено' });
      return sendJson(res, 200, { job: publicAlignJob(job) });
    }
    if (p === '/api/autodownloads' && method === 'GET') return sendJson(res, 200, { items: cfg.autoDownloads });
    if (p === '/api/autodownloads' && method === 'POST') {
      const body = (await readJsonBody(req)) || {};
      const url = String(body.url || '').trim();
      if (!isYoutubeUrl(url)) throw new HttpError(400, 'Пока поддерживаются только ссылки YouTube');
      const interval = Math.max(5, Math.round(Number(body.intervalMinutes) || 60));
      const sub = { id: 'ad' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), url, name: isPlaylistUrl(url) ? 'YouTube-плейлист' : 'YouTube', intervalMinutes: interval, enabled: true, createdAt: Date.now(), nextAt: 0, lastRunAt: 0, lastJobId: '', lastError: '' };
      cfg.autoDownloads.push(sub); saveCfg(); setTimeout(checkAutoDownloads, 50);
      return sendJson(res, 201, { item: sub, items: cfg.autoDownloads });
    }
    if (seg[0] === 'api' && seg[1] === 'autodownloads' && seg[2]) {
      const i = cfg.autoDownloads.findIndex((x) => x.id === seg[2]);
      if (i < 0) return sendJson(res, 404, { error: 'Ссылка не найдена' });
      if (seg.length === 3 && method === 'DELETE') { cfg.autoDownloads.splice(i, 1); saveCfg(); return sendJson(res, 200, { ok: true }); }
      if (seg[3] === 'run' && method === 'POST') { cfg.autoDownloads[i].nextAt = 0; try { enqueueAutoDownload(cfg.autoDownloads[i]); } catch (e) { cfg.autoDownloads[i].lastError = e.message || String(e); throw new HttpError(400, e.message || String(e)); } return sendJson(res, 200, { item: cfg.autoDownloads[i] }); }
    }
    if (p === '/api/stats' && method === 'GET') return sendJson(res, 200, library.statsPayload());

    // -------- Плейлисты --------
    if (p === '/api/playlists' && method === 'POST') {
      const body = await readJsonBody(req);
      return sendJson(res, 201, { playlist: library.createPlaylist(body.name) });
    }
    if (seg[0] === 'api' && seg[1] === 'playlists' && seg[2]) {
      const id = seg[2];
      if (seg.length === 3 && method === 'PATCH') {
        const body = await readJsonBody(req);
        const pl = library.setPlaylistMeta(id, { name: body.name, icon: body.icon });
        if (!pl) return sendJson(res, 404, { error: 'Плейлист не найден' });
        return sendJson(res, 200, { playlist: pl });
      }
      if (seg.length === 3 && method === 'DELETE') {
        const ok = library.deletePlaylist(id);
        if (!ok) return sendJson(res, 404, { error: 'Плейлист не найден' });
        return sendJson(res, 200, { ok: true });
      }
      if (seg[3] === 'tracks' && seg.length === 4 && method === 'POST') {
        const body = await readJsonBody(req);
        const pl = library.addToPlaylist(id, body.trackId);
        if (!pl) return sendJson(res, 404, { error: 'Плейлист или трек не найден' });
        return sendJson(res, 200, { playlist: pl });
      }
      if (seg[3] === 'tracks' && seg.length === 5 && method === 'DELETE') {
        const pl = library.removeFromPlaylist(id, seg[4]);
        if (!pl) return sendJson(res, 404, { error: 'Плейлист не найден' });
        return sendJson(res, 200, { playlist: pl });
      }
    }

    // -------- Настройки --------
    if (p === '/api/settings' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = {};
      if (body.roots !== undefined) {
        if (!Array.isArray(body.roots)) throw new HttpError(400, 'roots должен быть массивом');
        const roots = body.roots.map((r) => String(r || '').trim()).filter(Boolean).map((r) => path.resolve(r));
        if (!roots.length) throw new HttpError(400, 'Нужна хотя бы одна папка с музыкой');
        if (roots.length > 20) throw new HttpError(400, 'Слишком много папок');
        for (const r of roots) {
          let st; try { st = fs.statSync(r); } catch { throw new HttpError(400, `Папка не найдена: ${r}`); }
          if (!st.isDirectory()) throw new HttpError(400, `Это не папка: ${r}`);
        }
        cfg.roots = roots;
        if (!fs.existsSync(roots[0])) fs.mkdirSync(roots[0], { recursive: true });
        result.rescan = true;
      }
      if (body.deviceName !== undefined) {
        const n = String(body.deviceName).trim().slice(0, 50);
        if (!n) throw new HttpError(400, 'Имя устройства не может быть пустым');
        cfg.deviceName = n;
      }
      if (body.quality !== undefined) {
        if (!['lossless', 'hq', 'nq'].includes(body.quality)) throw new HttpError(400, 'Неизвестное качество');
        cfg.quality = body.quality;
      }
      if (body.pin !== undefined) cfg.pin = validPin(body.pin);
      if (body.discovery !== undefined) cfg.discovery = !!body.discovery;
      saveCfg();
      if (result.rescan) startScan().catch(() => {});
      return sendJson(res, 200, statePayload());
    }

    // -------- Яндекс Музыка --------
    if (p === '/api/yandex/status' && method === 'GET') {
      if (!cfg.yandexToken) return sendJson(res, 200, { connected: false });
      try {
        const st = await yandex.status();
        return sendJson(res, 200, { connected: true, ...st });
      } catch (e) {
        return sendJson(res, 200, { connected: false, error: e.message, code: e.code || 'ERROR' });
      }
    }
    if (p === '/api/yandex/token' && method === 'POST') {
      const body = await readJsonBody(req);
      const token = String(body.token || '').trim().replace(/^OAuth\s+/i, '');
      if (!token) throw new HttpError(400, 'Пустой токен');
      const old = cfg.yandexToken;
      cfg.yandexToken = token;
      clearYandexCache();
      try {
        const st = await yandex.status();
        saveCfg();
        return sendJson(res, 200, { connected: true, ...st });
      } catch (e) {
        cfg.yandexToken = old;
        return sendJson(res, 400, { error: e.message || 'Токен не подошёл' });
      }
    }
    if (p === '/api/yandex/logout' && method === 'POST') {
      cfg.yandexToken = '';
      saveCfg();
      clearYandexCache();
      runtime.deviceAuth = null;
      return sendJson(res, 200, { ok: true });
    }
    if (p === '/api/yandex/device/start' && method === 'POST') {
      const dc = await requestDeviceCode('Spectra Music');
      runtime.deviceAuth = { ...dc, startedAt: Date.now() };
      return sendJson(res, 200, { deviceCode: dc.deviceCode, userCode: dc.userCode, verificationUrl: dc.verificationUrl, expiresIn: dc.expiresIn, interval: dc.interval });
    }
    if (p === '/api/yandex/device/poll' && method === 'POST') {
      const body = await readJsonBody(req);
      const dc = body.deviceCode || runtime.deviceAuth?.deviceCode;
      if (!dc) throw new HttpError(400, 'Нет активного входа');
      const r = await pollDeviceToken(dc);
      if (r.pending) return sendJson(res, 200, { pending: true });
      if (r.error) return sendJson(res, 400, { error: r.error });
      cfg.yandexToken = r.accessToken;
      saveCfg();
      clearYandexCache();
      runtime.deviceAuth = null;
      let st = {};
      try { st = await yandex.status(); } catch { /* ignore */ }
      return sendJson(res, 200, { connected: true, ...st });
    }

    // -------- Яндекс Музыка: библиотека, артисты, альбомы, похожие, импорт --------
    if (p === '/api/yandex/library' && method === 'GET') {
      if (!cfg.yandexToken) return sendJson(res, 401, { error: 'Сначала войдите в Яндекс Музыку в Настройках', code: 'NO_TOKEN' });
      const fresh = url.searchParams.get('fresh') === '1';
      let data = fresh ? null : yandexCacheGet('yandex-library');
      if (!data) {
        const st = await yandex.status();
        const uid = String(st.uid || '');
        if (!uid) throw new YandexError('Яндекс Музыка не вернула uid аккаунта', 'NO_UID', 502);
        const [playlists, refs] = await Promise.all([yandex.userPlaylists(uid), yandex.likedRefs(uid)]);
        data = { uid, login: st.login || '', name: st.name || '', plus: st.plus, likesCount: refs.length, playlists };
        yandexCacheSet('yandex-library', data, 60000);
      }
      return sendJson(res, 200, data);
    }
    if (p === '/api/yandex/likes/tracks' && method === 'GET') {
      if (!cfg.yandexToken) return sendJson(res, 401, { error: 'Сначала войдите в Яндекс Музыку в Настройках', code: 'NO_TOKEN' });
      const fresh = url.searchParams.get('fresh') === '1';
      let tracks = fresh ? null : yandexCacheGet('yandex-likes');
      if (!tracks) { tracks = await yandex.likedTracks(); yandexCacheSet('yandex-likes', tracks, 120000); }
      return sendJson(res, 200, { tracks });
    }
    if (seg[0] === 'api' && seg[1] === 'yandex' && seg[2] === 'playlists' && seg[3] && method === 'GET') {
      if (!cfg.yandexToken) return sendJson(res, 401, { error: 'Сначала войдите в Яндекс Музыку в Настройках', code: 'NO_TOKEN' });
      const uid = await yandex.accountUid();
      const playlist = await yandex.userPlaylist(uid, seg[3]);
      return sendJson(res, 200, { playlist });
    }
    if (seg[0] === 'api' && seg[1] === 'yandex' && seg[2] === 'artists' && seg[3] && method === 'GET') {
      if (!cfg.yandexToken) return sendJson(res, 401, { error: 'Сначала войдите в Яндекс Музыку в Настройках', code: 'NO_TOKEN' });
      const info = await yandex.artistBrief(seg[3]);
      return sendJson(res, 200, info);
    }
    if (seg[0] === 'api' && seg[1] === 'yandex' && seg[2] === 'albums' && seg[3] && method === 'GET') {
      if (!cfg.yandexToken) return sendJson(res, 401, { error: 'Сначала войдите в Яндекс Музыку в Настройках', code: 'NO_TOKEN' });
      const album = await yandex.album(seg[3]);
      return sendJson(res, 200, { album });
    }
    if (p === '/api/yandex/similar' && method === 'GET') {
      if (!cfg.yandexToken) return sendJson(res, 401, { error: 'Сначала войдите в Яндекс Музыку в Настройках', code: 'NO_TOKEN' });
      const type = String(url.searchParams.get('type') || 'track');
      const id = String(url.searchParams.get('id') || '').trim();
      if (!/^[0-9]{1,20}$/.test(id)) throw new HttpError(400, 'Некорректный id');
      if (type === 'artist') return sendJson(res, 200, { type, artists: await yandex.artistSimilar(id) });
      return sendJson(res, 200, { type: 'track', tracks: await yandex.trackSimilar(id) });
    }
    if (p === '/api/yandex/import' && method === 'POST') {
      if (!cfg.yandexToken) return sendJson(res, 401, { error: 'Сначала войдите в Яндекс Музыку в Настройках', code: 'NO_TOKEN' });
      const body = await readJsonBody(req);
      const target = String(body.target || '');
      const uid = await yandex.accountUid();
      let tracks = []; let playlist = null; let playlistName = ''; let favorite = false; let makePlaylist = false;
      if (target === 'likes') { tracks = await yandex.likedTracks(uid); favorite = true; }
      else if (target === 'playlist') {
        const pl = await yandex.userPlaylist(uid, String(body.kind || '')); tracks = pl.tracks; playlistName = pl.title; makePlaylist = true;
      } else if (target === 'album') {
        const alb = await yandex.album(String(body.albumId || '')); tracks = alb.tracks;
      } else if (target === 'track') {
        tracks = [await yandex.track(String(body.trackId || ''))];
      } else if (target === 'artist') {
        const brief = await yandex.artistBrief(String(body.artistId || '')); tracks = brief.popularTracks;
      } else throw new HttpError(400, 'Неизвестный объект импорта');
      if (makePlaylist && playlistName) {
        playlist = library.data.playlists.find((p) => p.name === playlistName) || library.createPlaylist(playlistName);
      }
      const added = []; let existing = 0; let favoritesMarked = 0; let alreadyQueued = 0;
      for (const t of tracks) {
        const found = findLibraryTrackByYandexMeta(t);
        if (found) {
          existing++;
          if (favorite && !found.favorite) { found.favorite = true; favoritesMarked++; }
          if (playlist) library.addToPlaylist(playlist.id, found.id);
          continue;
        }
        const r = enqueueYandexImportTrack(t, { playlistId: playlist ? playlist.id : null, favorite });
        if (r.added) added.push(r.job); else alreadyQueued++;
      }
      library.scheduleSave();
      yandexCacheDelete('yandex-library'); yandexCacheDelete('yandex-likes');
      let message;
      if (target === 'likes') message = `«Мне нравится»: уже в медиатеке ${existing}, отмечено лайками ${favoritesMarked}, поставлено в загрузку ${added.length}${alreadyQueued ? `, уже в очереди ${alreadyQueued}` : ''}`;
      else if (target === 'playlist') message = `Плейлист «${playlistName}»: уже в медиатеке ${existing}, поставлено в загрузку ${added.length}${alreadyQueued ? `, уже в очереди ${alreadyQueued}` : ''}`;
      else message = `Готово: уже в медиатеке ${existing}, поставлено в загрузку ${added.length}${alreadyQueued ? `, уже в очереди ${alreadyQueued}` : ''}`;
      return sendJson(res, 200, {
        target, total: tracks.length, existing, favoritesMarked, alreadyQueued, added: added.length,
        playlist: playlist ? { id: playlist.id, name: playlist.name } : null, jobs: added, message,
      });
    }
    if (p === '/api/yandex/sync-lyrics/status' && method === 'GET') {
      return sendJson(res, 200, { job: runtime.lyricsSync });
    }
    if (p === '/api/yandex/sync-lyrics/cancel' && method === 'POST') {
      if (runtime.lyricsSync.active) runtime.lyricsSync.cancel = true;
      return sendJson(res, 200, { job: runtime.lyricsSync });
    }
    if (p === '/api/yandex/sync-lyrics' && method === 'POST') {
      if (!runtime.lyricsSync.active) runYandexLyricsSync().catch((e) => console.error('[yandex-lyrics-sync]', e));
      return sendJson(res, 200, { job: runtime.lyricsSync });
    }

    // -------- «Моя волна»: настоящие персональные rotor-сессии Яндекс Музыки --------
    if (p === '/api/wave/start' && method === 'POST') {
      const body = (await readJsonBody(req)) || {};
      const seeds = Array.isArray(body.seeds)
        ? body.seeds.map(String).filter((s) => /^(user:onyourwave|track:\d{1,20}|artist:\d{1,20}|album:\d{1,20})$/.test(s)).slice(0, 3)
        : [];
      const r = await wave.start(seeds.length ? seeds : ['user:onyourwave']);
      return sendJson(res, 200, r);
    }
    if (p === '/api/wave/next' && method === 'POST') {
      const body = await readJsonBody(req);
      const r = await wave.next(String(body.sessionId || ''));
      return sendJson(res, 200, r);
    }
    if (p === '/api/wave/feedback' && method === 'POST') {
      const body = await readJsonBody(req);
      const r = await wave.feedback(String(body.sessionId || ''), body);
      return sendJson(res, 200, r);
    }
    if (p === '/api/wave/audio' && (method === 'GET' || method === 'HEAD')) {
      return wave.streamAudio(req, res, {
        sessionId: url.searchParams.get('session') || '',
        key: url.searchParams.get('key') || '',
        quality: url.searchParams.get('quality') || 'hq',
      });
    }

    // -------- Поиск --------
    if (p === '/api/search/youtube' && method === 'GET') {
      const q = (url.searchParams.get('q') || '').trim();
      if (!q) throw new HttpError(400, 'Пустой запрос');
      const limit = Math.max(1, Math.min(25, Number(url.searchParams.get('limit')) || 12));
      try {
        const results = await downloads.searchYoutube(q, limit);
        return sendJson(res, 200, { results });
      } catch (e) {
        return sendJson(res, 502, { error: e.message || 'Поиск YouTube не удался' });
      }
    }
    if (p === '/api/search/yandex' && method === 'GET') {
      const q = (url.searchParams.get('q') || '').trim();
      if (!q) throw new HttpError(400, 'Пустой запрос');
      try {
        const results = await yandex.search(q);
        return sendJson(res, 200, { results });
      } catch (e) {
        return sendJson(res, e.status || 502, { error: e.message || 'Поиск не удался', code: e.code || 'ERROR' });
      }
    }
    // Поиск по словам в текстах: метаданные + сохранённые LRC/тексты из dataDir/lyrics.
    if (p === '/api/search/lyrics' && method === 'GET') {
      const qRaw = String(url.searchParams.get('q') || '').trim();
      const terms = lyricNorm(qRaw).split(' ').filter(Boolean);
      if (!terms.length) return sendJson(res, 200, { ids: [], cached: 0 });
      const ids = [];
      let cachedCount = 0;
      for (const [id, t] of Object.entries(library.data.tracks)) {
        let lyr = '';
        try {
          const cf = path.join(lyricsCacheDir, id.replace(/[^a-zA-Z0-9_-]/g, '') + '.json');
          const c = JSON.parse(fs.readFileSync(cf, 'utf8'));
          if (c && c.trackId === id && typeof c.text === 'string') { lyr = c.text; cachedCount++; }
        } catch { /* текста ещё нет */ }
        const meta = lyricNorm([t.title, t.artist, t.album, (t.artists || []).join(' ')].join(' '));
        const hay = (meta + ' ' + lyricNorm(lyr)).trim();
        if (terms.every((w) => hay.includes(w))) ids.push(id);
      }
      return sendJson(res, 200, { ids, cached: cachedCount });
    }

    // -------- Загрузки --------
    if (p === '/api/downloads' && method === 'GET') {
      return sendJson(res, 200, { jobs: downloads.list(), stats: downloads.stats(), yandexConnected: !!cfg.yandexToken });
    }
    if (p === '/api/downloads' && method === 'POST') {
      const body = await readJsonBody(req);
      let source = body.source || 'auto';
      const added = [];

      if (source === 'auto') {
        if (body.url && parseYandexUrl(body.url)) source = 'yandex';
        else source = 'youtube';
      }

      const enqueueYandexTrack = (meta, playlistId = null, favorite = false) => {
        const dup = downloads.jobs.find((j) => j.source === 'yandex' && String(j.trackId) === String(meta.yandexId) && ['queued', 'resolving', 'downloading', 'tagging'].includes(j.status));
        if (dup) { if (playlistId && !dup.playlistId) dup.playlistId = playlistId; if (favorite) dup.favorite = true; return; }
        const job = downloads.enqueue({
          source: 'yandex', type: 'track', trackId: String(meta.yandexId),
          title: meta.title, artist: meta.artist, album: meta.album || '', cover: meta.cover || null,
          duration: meta.duration || 0,
          playlistId: playlistId || null, // если трек из плейлиста Яндекса — после скачивания попадёт в этот плейлист медиатеки
          favorite: favorite || undefined, // трек из «Мне нравится» — после скачивания станет лайком
          meta: { yandexId: String(meta.yandexId), title: meta.title, artist: meta.artist, artists: meta.artists || [meta.artist],
            album: meta.album || '', cover: meta.cover || null, duration: meta.duration || 0, sourceUrl: meta.sourceUrl || '' },
        });
        added.push(job);
      };

      if (source === 'yandex') {
        if (!cfg.yandexToken) return sendJson(res, 401, { error: 'Сначала войдите в Яндекс Музыку в Настройках', code: 'NO_TOKEN' });
        if (body.trackId) {
          // playlistId можно передать, чтобы докачать отдельный трек в существующий плейлист медиатеки
          const plId = body.playlistId && library.data.playlists.some((p) => p.id === body.playlistId) ? body.playlistId : null;
          if (body.meta) enqueueYandexTrack(body.meta, plId);
          else { const t = await yandex.track(body.trackId); enqueueYandexTrack(t, plId); }
        } else if (body.url) {
          const parsed = parseYandexUrl(body.url);
          if (!parsed || parsed.type === 'unknown') throw new HttpError(400, 'Не удалось разобрать ссылку Яндекс Музыки (поддерживаются трек, альбом и плейлист)');
          if (parsed.type === 'playlist') {
            const pl = await yandex.playlist(parsed.uuid);
            if (!pl.tracks.length) throw new HttpError(404, 'В плейлисте нет доступных треков');
            const plTitle = String(pl.title || '').trim();
            if (isLikesPlaylistName(plTitle)) {
              // «Мне нравится» — это лайки, а не отдельный плейлист: уже скачанные треки
              // сразу отмечаем сердечком (без перекачки), остальные ставим в очередь с флагом favorite.
              let marked = 0;
              for (const t of pl.tracks) {
                const titleKey = normMetaText(t.title); const artistKey = normMetaText(t.artist);
                let found = null;
                for (const tr of Object.values(library.data.tracks)) {
                  if (normMetaText(tr.title) !== titleKey || normMetaText(tr.artist) !== artistKey) continue;
                  if (t.duration && tr.duration && Math.abs(Number(t.duration) - Number(tr.duration)) > 4) continue;
                  found = tr; break;
                }
                if (found) { if (!found.favorite) found.favorite = true; marked++; continue; }
                enqueueYandexTrack(t, null, true);
              }
              if (marked) library.scheduleSave();
              return sendJson(res, 200, {
                jobs: added, all: downloads.list(), likes: true, favoritesMarked: marked,
                message: `«Мне нравится» — это лайки: ${marked ? `уже в медиатеке, отмечено сердечком ${marked}; ` : ''}в очередь поставлено ${added.length}${added.length ? ' — после скачивания они тоже станут лайками' : ''}.`,
              });
            }
            const plName = String(pl.title || 'Плейлист Яндекс Музыки').trim().slice(0, 80) || 'Плейлист Яндекс Музыки';
            // В медиатеке заводим (или находим уже существующий) плейлист с тем же названием;
            // треки добавляются в него по мере окончания скачивания, сохраняя порядок плейлиста.
            let target = library.data.playlists.find((p) => p.name === plName);
            const created = !target;
            if (!target) target = library.createPlaylist(plName);
            for (const t of pl.tracks) enqueueYandexTrack(t, target.id);
            library.scheduleSave();
            return sendJson(res, 200, {
              jobs: added, all: downloads.list(),
              playlist: { id: target.id, name: target.name, created },
              message: `Плейлист «${plName}» ${created ? 'создан в медиатеке' : 'найден в медиатеке'}: в очередь добавлено треков — ${added.length}${added.length < pl.tracks.length ? ` (ещё ${pl.tracks.length - added.length} уже в очереди)` : ''}`,
            });
          }
          if (parsed.type === 'album') {
            const alb = await yandex.album(parsed.albumId);
            for (const t of alb.tracks) enqueueYandexTrack({ ...t, album: t.album || alb.title });
            if (!alb.tracks.length) throw new HttpError(404, 'В альбоме нет треков');
          } else {
            let meta = null;
            if (parsed.albumId) {
              try { const alb = await yandex.album(parsed.albumId); meta = alb.tracks.find((t) => String(t.yandexId) === String(parsed.trackId)); } catch { meta = null; }
            }
            if (!meta) meta = await yandex.track(parsed.trackId);
            enqueueYandexTrack(meta);
          }
        } else throw new HttpError(400, 'Нужна ссылка или трек');
      } else {
        // YouTube и всё, что умеет yt-dlp
        let link = body.url || '';
        if (!link && body.videoId) link = `https://www.youtube.com/watch?v=${body.videoId}`;
        if (!link) throw new HttpError(400, 'Нужна ссылка на видео, плейлист или трек');
        if (!/^https?:\/\//i.test(link)) throw new HttpError(400, 'Нужна ссылка, начинающаяся с http(s)://');
        const dup = downloads.jobs.find((j) => j.source === 'youtube' && j.url === link && ['queued', 'downloading', 'resolving', 'tagging'].includes(j.status));
        if (!dup) {
          const job = downloads.enqueue({
            source: 'youtube', type: 'url', url: link, playlist: isPlaylistUrl(link),
            title: body.title || link, artist: body.artist || '', cover: body.cover || null, duration: body.duration || 0,
          });
          added.push(job);
        }
      }
      return sendJson(res, 200, { jobs: added, all: downloads.list() });
    }
    if (seg[0] === 'api' && seg[1] === 'downloads' && seg[2] && method === 'POST' && seg[3] === 'cancel') {
      const ok = downloads.cancel(seg[2]);
      if (!ok) return sendJson(res, 404, { error: 'Задание не найдено или уже завершено' });
      return sendJson(res, 200, { ok: true });
    }
    if (seg[0] === 'api' && seg[1] === 'downloads' && seg[2] && method === 'DELETE') {
      const i = downloads.jobs.findIndex((j) => j.id === seg[2]);
      if (i < 0) return sendJson(res, 404, { error: 'Задание не найдено' });
      const j = downloads.jobs[i];
      if (['queued', 'resolving', 'downloading', 'tagging'].includes(j.status)) downloads.cancel(j.id);
      downloads.jobs.splice(i, 1);
      return sendJson(res, 200, { ok: true });
    }

    // -------- Скачивание с YouTube по ссылке с телефона (LAN, с PIN если задан) --------
    if (p === '/api/remote/youtube' && method === 'POST') {
      const body = await readJsonBody(req);
      const link = String(body.url || '').trim();
      if (!/^https?:\/\//i.test(link)) throw new HttpError(400, 'Нужна ссылка на YouTube, начинающаяся с http(s)://');
      if (!isYoutubeUrl(link)) throw new HttpError(400, 'Сюда можно отправить только ссылку на YouTube');
      const active = ['queued', 'resolving', 'downloading', 'tagging'];
      const dup = downloads.jobs.find((j) => j.source === 'youtube' && j.url === link && active.includes(j.status));
      if (dup) {
        if (!dup.via) dup.via = 'android';
        return sendJson(res, 200, { ok: true, duplicate: true, job: downloads.publicJob(dup), message: dup.status === 'queued' ? 'Такая ссылка уже стоит в очереди на компьютере' : 'Эта ссылка уже скачивается на компьютере' });
      }
      const job = downloads.enqueue({ source: 'youtube', type: 'url', url: link, playlist: isPlaylistUrl(link), title: link, artist: '', via: 'android' });
      return sendJson(res, 200, { ok: true, job: downloads.publicJob(job), message: 'Ссылка отправлена на компьютер — скачивание началось' });
    }
    if (p === '/api/remote/downloads' && method === 'GET') {
      const jobs = downloads.list().filter((j) => j.via === 'android').slice(-20);
      const active = jobs.filter((j) => ['queued', 'resolving', 'downloading', 'tagging'].includes(j.status)).length;
      return sendJson(res, 200, { jobs, active });
    }

    // -------- Синхронизация (доступна по LAN с PIN, если задан) --------
    if (p === '/api/sync/meta' && method === 'POST') {
      const body = (await readJsonBody(req)) || {};
      const metaRes = library.applySyncedMeta(body);
      library.saveNow();
      return sendJson(res, 200, { ok: true, ...metaRes });
    }
    if (p === '/api/sync/manifest' && method === 'GET') {
      const manifest = library.syncManifest();
      // для несовместимых с Android WebView FLAC-в-MP4 треков сообщаем телефону MP3-вариант
      for (const tr of manifest.tracks) {
        const raw = library.getTrack(tr.id);
        if (!raw) continue;
        const v = androidVariant(raw);
        if (v.transcoded) { tr.ext = 'mp3'; tr.size = v.size; tr.androidMp3 = true; tr.originalExt = raw.ext || ''; tr.originalCodec = raw.codec || ''; }
      }
      return sendJson(res, 200, manifest);
    }
    if (seg[0] === 'api' && seg[1] === 'sync' && seg[2] === 'file' && seg[3] && method === 'GET') {
      const t = library.getTrack(seg[3]);
      if (!t || !fs.existsSync(t.path)) return sendJson(res, 404, { error: 'Трек не найден' });
      try {
        const v = await ensureAndroidVariant(t);
        return serveFile(req, res, v.path, { downloadName: path.basename(v.path), cache: 'no-store' });
      } catch (e) {
        return sendJson(res, 500, { error: e.message || 'Не удалось подготовить трек для телефона' });
      }
    }

    return sendJson(res, 404, { error: 'Неизвестный метод API' });
  }

  const server = http.createServer(async (req, res) => {
    const t0 = Date.now();
    try {
      const url = new URL(req.url, 'http://localhost');
      const method = req.method || 'GET';
      const p = url.pathname;

      // CORS для локального UI и Android-моста
      if (method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, X-OffMusic-Pin, Range, If-None-Match',
          'Access-Control-Max-Age': '86400',
          'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges',
        });
        res.end();
        return;
      }

      const remote = String(req.socket.remoteAddress || '');
      const isLocal = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
      if (p.startsWith('/api/')) {
        if (!isLocal) {
          const allowed = p === '/api/ping' || p === '/api/apk' || p === '/api/report' || p === '/api/remote/youtube' || p === '/api/remote/downloads' || p === '/api/stats' || p === '/api/search/lyrics' || (p.startsWith('/api/tracks/') && (p.endsWith('/listen') || p.endsWith('/lyrics') || p.endsWith('/lyrics/align') || p.endsWith('/lyrics/manual') || p.endsWith('/instrumental') || method === 'DELETE')) || p.startsWith('/api/lyrics-align/') || p.startsWith('/api/sync/') || p.startsWith('/api/wave/') || p.startsWith('/api/yandex/') || p.startsWith('/api/cover/');
          if (!allowed) return sendJson(res, 403, { error: 'Доступно только на этом компьютере' });
          if (cfg.pin && String(req.headers['x-offmusic-pin'] || url.searchParams.get('pin') || '') !== cfg.pin) {
            return sendJson(res, 401, { error: 'Нужен PIN синхронизации', code: 'PIN_REQUIRED' });
          }
        }
        await handleApi(req, res, url, method);
        return;
      }

      // Статика web/
      if (method !== 'GET' && method !== 'HEAD') { sendJson(res, 405, { error: 'Метод не поддерживается' }); return; }
      let rel = p === '/' ? '/index.html' : p;
      try { rel = decodeURIComponent(rel); } catch { /* ignore */ }
      const target = path.resolve(webDir, '.' + rel);
      if (!target.startsWith(path.resolve(webDir))) { sendJson(res, 403, { error: 'Запрещено' }); return; }
      if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
        // SPA-фолбэк
        const index = path.join(webDir, 'index.html');
        if (fs.existsSync(index)) return serveFile(req, res, index, { contentType: 'text/html; charset=utf-8', cache: 'no-cache' });
        sendJson(res, 404, { error: 'Не найдено' });
        return;
      }
      const ext = path.extname(target).toLowerCase();
      const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json' };
      return serveFile(req, res, target, { contentType: types[ext] || mimeFor(target), cache: ext === '.html' ? 'no-cache' : 'no-cache' });
    } catch (e) {
      const code = e instanceof HttpError ? e.status : (e instanceof YandexError ? e.status : 500);
      if (code >= 500) console.error('[http]', req.method, req.url, e);
      if (!res.headersSent) sendJson(res, code || 500, { error: e.message || 'Внутренняя ошибка', code: e.code || undefined });
      else try { res.end(); } catch { /* ignore */ }
    }
  });

  // Слушаем: если порт занят — следующий свободный (до +20)
  const wantPort = Number(cfg.port) || 8740;
  let listenPort = wantPort;
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      await new Promise((resolve, reject) => {
        const onErr = (e) => reject(e);
        server.once('error', onErr);
        server.listen(listenPort, '0.0.0.0', () => { server.removeListener('error', onErr); resolve(); });
      });
      break;
    } catch (e) {
      if (e.code === 'EADDRINUSE' && attempt < 19) { listenPort++; continue; }
      throw e;
    }
  }
  runtime.port = server.address().port;
  if (runtime.port !== wantPort) console.log(`[http] порт ${wantPort} занят — слушаем ${runtime.port}`);

  // Обнаружение в локальной сети (UDP-широковещание)
  let udp = null;
  if (startDiscovery) {
    try {
      udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      udp.on('message', (msg, rinfo) => {
        try {
          const m = JSON.parse(msg.toString('utf8'));
          if (!m || m.type !== 'offmusic.discover') return;
          const reply = Buffer.from(JSON.stringify({
            type: 'offmusic.server', name: cfg.deviceName || 'Spectra Music', port: runtime.port, version: APP_VERSION, api: 1,
          }), 'utf8');
          udp.send(reply, rinfo.port, rinfo.address);
        } catch { /* чужой пакет */ }
      });
      udp.on('error', (e) => console.error('[discovery]', e.message));
      udp.bind(DEFAULT_DISCOVERY_PORT, '0.0.0.0');
    } catch (e) {
      console.error('[discovery]', e.message);
    }
  }

  // Автоскан при старте (в фоне)
  setTimeout(() => { startScan().catch(() => {}); }, 300).unref?.();

  const shutdown = () => {
    try { library.saveNow(); } catch { /* ignore */ }
    try { udp?.close(); } catch { /* ignore */ }
    try { server.close(); } catch { /* ignore */ }
  };
  process.once('exit', () => { try { library.saveNow(); } catch { /* ignore */ } });

  return {
    cfg, library, downloads, yandex, wave, runtime, server, startScan, statePayload, shutdown,
    async close() { try { clearInterval(autoDownloadTimer); } catch { /* ignore */ } try { udp?.close(); } catch { /* ignore */ } await new Promise((r) => server.close(r)); library.saveNow(); },
  };
}

export { parseYandexUrl, isPlaylistUrl, serveFile };
