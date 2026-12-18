import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFileSync } from 'node:child_process';
import { randomId, sanitizeName, extForCodec } from './util.mjs';

function which(cmd) {
  try {
    const out = execFileSync(process.platform === 'win32' ? 'where.exe' : 'which', [cmd], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    return out.split(/\r?\n/).map((s) => s.trim()).find(Boolean) || null;
  } catch {
    return null;
  }
}

function findYtDlp() {
  if (process.env.OFFMUSIC_YTDLP && fs.existsSync(process.env.OFFMUSIC_YTDLP)) return process.env.OFFMUSIC_YTDLP;
  const local = process.env.LOCALAPPDATA || '';
  const links = path.join(local, 'Microsoft', 'WinGet', 'Links', 'yt-dlp.exe');
  if (fs.existsSync(links)) return links;
  const pkgs = path.join(local, 'Microsoft', 'WinGet', 'Packages');
  try {
    for (const d of fs.readdirSync(pkgs)) {
      if (d.toLowerCase().startsWith('yt-dlp')) {
        const cand = findFileRecursive(path.join(pkgs, d), 'yt-dlp.exe', 4);
        if (cand) return cand;
      }
    }
  } catch { /* ignore */ }
  // where.exe отдаёт путь в OEM-кодировке, поэтому это лишь запасной вариант
  const w = which('yt-dlp');
  if (w) return w;
  return 'yt-dlp';
}

function findFileRecursive(dir, name, depth) {
  if (depth < 0) return null;
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return null; }
  for (const e of ents) {
    const full = path.join(dir, e.name);
    if (e.isFile() && e.name.toLowerCase() === name) return full;
    if (e.isDirectory()) {
      const r = findFileRecursive(full, name, depth - 1);
      if (r) return r;
    }
  }
  return null;
}

function findFfmpeg() {
  if (process.env.OFFMUSIC_FFMPEG && fs.existsSync(process.env.OFFMUSIC_FFMPEG)) return process.env.OFFMUSIC_FFMPEG;
  const links = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe');
  if (fs.existsSync(links)) return links;
  const w = which('ffmpeg');
  if (w) return w;
  return 'ffmpeg';
}

export class DownloadManager {
  constructor({ library, config, yandex }) {
    this.library = library;
    this.config = config;
    this.yandex = yandex;
    this.jobs = [];
    this.working = false;
    this.proc = null;
    this.ytdlp = findYtDlp();
    this.ffmpeg = findFfmpeg();
    this.tmpDir = path.join(os.tmpdir(), 'offmusic');
    try { fs.mkdirSync(this.tmpDir, { recursive: true }); } catch { /* ignore */ }
  }

  publicJob(j) {
    return {
      id: j.id, source: j.source, type: j.type || 'track', url: j.url || '', title: j.title || '', artist: j.artist || '',
      album: j.album || '', cover: j.cover || null, duration: j.duration || 0,
      status: j.status, progress: Math.max(0, Math.min(1, Number(j.progress) || 0)), error: j.error || '',
      createdAt: j.createdAt, startedAt: j.startedAt || null, finishedAt: j.finishedAt || null,
      file: j.file || null, trackId: j.trackId || null, playlist: !!j.playlist, via: j.via || '', warning: j.warning || '', trackIds: Array.isArray(j.trackIds) ? j.trackIds : [],
    };
  }

  list() {
    // Для больших очередей (например, «Мне нравится» на сотни треков) последние 80 задач — это
    // только что добавленные queued, а текущая задача с прогрессом остаётся далеко в начале.
    // Отдаём активные задачи + первые 20 queued + последние 20 завершённых.
    const out = []; const seen = new Set();
    const add = (j) => { if (j && !seen.has(j.id)) { seen.add(j.id); out.push(j); } };
    for (const j of this.jobs) if (['resolving', 'downloading', 'tagging'].includes(j.status)) add(j);
    let q = 0;
    for (const j of this.jobs) if (j.status === 'queued' && q < 20) { add(j); q++; }
    const finished = this.jobs.filter((j) => j.status === 'done' || j.status === 'error');
    for (const j of finished.slice(-20)) add(j);
    return out.map((j) => this.publicJob(j));
  }
  stats() {
    const c = { total: this.jobs.length, queued: 0, active: 0, done: 0, error: 0 };
    for (const j of this.jobs) {
      if (j.status === 'queued') c.queued++;
      else if (['resolving', 'downloading', 'tagging'].includes(j.status)) c.active++;
      else if (j.status === 'done') c.done++;
      else if (j.status === 'error') c.error++;
    }
    return c;
  }

  enqueue(spec) {
    const job = {
      id: randomId('j'), createdAt: Date.now(), status: 'queued', progress: 0, error: '',
      source: spec.source || 'youtube', type: spec.type || 'track', ...spec,
    };
    this.jobs.push(job);
    // Большие импорты («Мне нравится» — больше тысячи треков) не должны выталкивать
    // из очереди ещё не скачанные задания: держим до 5000 записей, а список в UI и так ограничен.
    if (this.jobs.length > 5000) this.jobs.splice(0, this.jobs.length - 5000);
    this.kick();
    return this.publicJob(job);
  }

  cancel(id) {
    const job = this.jobs.find((j) => j.id === id);
    if (!job) return false;
    if (job.status === 'queued') {
      job.status = 'error'; job.error = 'Отменено'; job.finishedAt = Date.now();
      return true;
    }
    if (job.status !== 'done' && job.status !== 'error' && this.currentJob === job && this.proc) {
      job.cancelled = true;
      try { this.killTree(this.proc.pid); } catch { /* ignore */ }
      return true;
    }
    return false;
  }

  kick() {
    if (this.working) return;
    this.working = true;
    this.loop().catch((e) => console.error('[downloads] worker:', e)).finally(() => { this.working = false; });
  }

  async loop() {
    for (;;) {
      const job = this.jobs.find((j) => j.status === 'queued');
      if (!job) return;
      this.currentJob = job;
      job.startedAt = Date.now();
      job.status = 'downloading';
      try {
        if (job.source === 'yandex') await this.runYandex(job);
        else await this.runYoutube(job);
        if (job.cancelled) throw new Error('Отменено');
        job.status = 'done';
        job.progress = 1;
      } catch (e) {
        const msg = e.message || String(e);
        // кратковременные сетевые сбои (обрыв, таймаут, 5xx) — до двух повторов, чтобы плейлист не терял треки
        const transient = /fetch failed|Нет связи|timeout|timed out|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|socket hang up|network|terminated|aborted|other side closed|UND_ERR|HTTP 5\d\d/i.test(msg);
        if (!job.cancelled && transient && (job.retries || 0) < 2) {
          job.retries = (job.retries || 0) + 1;
          job.status = 'queued';
          job.error = '';
          job.progress = 0;
          job.startedAt = null;
          console.warn(`[downloads] повтор ${job.retries + 1}/2: ${job.title || job.url} — ${msg}`);
          await new Promise((r) => setTimeout(r, 1500 * job.retries));
        } else {
          job.status = 'error';
          job.error = job.cancelled ? 'Отменено' : msg;
          console.error('[downloads]', job.title || job.url, '→', job.error);
        }
      } finally {
        job.finishedAt = Date.now();
        this.proc = null;
        this.currentJob = null;
      }
    }
  }

  killTree(pid) {
    if (process.platform === 'win32') {
      try { spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); } catch { /* ignore */ }
    } else {
      try { process.kill(pid, 'SIGKILL'); } catch { /* ignore */ }
    }
  }

  rootDir() {
    const root = this.config.roots[0];
    fs.mkdirSync(root, { recursive: true });
    return root;
  }

  newJobDone(job, file, trackId = null) {
    job.file = file;
    job.trackId = trackId;
    job.progress = 1;
  }

  /** После скачивания: пересканировать и проставить источник. */
  async registerFile(job, absFile, sourceUrl) {
    await this.library.scan();
    const track = this.library.findByPath(absFile);
    if (track) {
      track.source = job.source;
      track.sourceUrl = sourceUrl || '';
      if (job.cover && !track.cover) {
        try {
          const buf = Buffer.from(await (await fetch(job.cover, { signal: AbortSignal.timeout(15000) })).arrayBuffer());
          const key = this.library.saveCoverBuffer(buf, 'image/jpeg');
          if (key) track.cover = key;
        } catch { /* обложка не критична */ }
      }
      // трек из «Мне нравится» — после скачивания становится лайком
      if (job.favorite) track.favorite = true;
      this.library.saveNow();
      job.trackId = track.id;
      // трек из плейлиста Яндекса — добавляем в одноимённый плейлист медиатеки (без дублей)
      if (job.playlistId) this.library.addToPlaylist(job.playlistId, track.id);
      job.title = job.title || track.title;
      job.artist = job.artist || track.artist;
    }
    job.file = absFile;
  }

  // ---------------- YouTube (yt-dlp) ----------------

  async searchYoutube(query, limit = 12) {
    const args = ['--flat-playlist', '--dump-single-json', '--no-warnings', `ytsearch${limit}:${query}`];
    const { code, stdout, stderr } = await this.runCapture(args, 60000);
    if (code !== 0) throw new Error('Поиск YouTube не удался: ' + (stderr.trim().split(/\r?\n/).pop() || 'yt-dlp error'));
    let data;
    try { data = JSON.parse(stdout); } catch { throw new Error('YouTube вернул неожиданный ответ'); }
    const entries = Array.isArray(data.entries) ? data.entries : [];
    return entries.filter((e) => e && e.id).map((e) => ({
      videoId: e.id,
      url: `https://www.youtube.com/watch?v=${e.id}`,
      title: e.title || 'Без названия',
      artist: e.channel || e.uploader || e.uploaders || 'YouTube',
      duration: Math.round(e.duration || 0),
      cover: `https://i.ytimg.com/vi/${e.id}/mqdefault.jpg`,
      views: e.view_count || null,
    }));
  }

  runCapture(args, timeoutMs = 60000) {
    return new Promise((resolve) => {
      const fullArgs = [this.ytdlp, ...args];
      let child;
      try {
        child = spawn(fullArgs[0], fullArgs.slice(1), { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      } catch (e) {
        resolve({ code: -1, stdout: '', stderr: e.message });
        return;
      }
      let stdout = ''; let stderr = '';
      const timer = setTimeout(() => { try { this.killTree(child.pid); } catch { /* ignore */ } }, timeoutMs);
      child.stdout.on('data', (d) => { stdout += d.toString('utf8'); if (stdout.length > 20 * 1024 * 1024) stdout = stdout.slice(-10 * 1024 * 1024); });
      child.stderr.on('data', (d) => { stderr += d.toString('utf8'); if (stderr.length > 200000) stderr = stderr.slice(-100000); });
      child.on('error', (e) => { clearTimeout(timer); resolve({ code: -1, stdout, stderr: stderr + '\n' + e.message }); });
      child.on('close', (code) => { clearTimeout(timer); resolve({ code: code ?? -1, stdout, stderr }); });
    });
  }

  async runYoutube(job) {
    const ytdlp = this.ytdlp;
    const root = this.rootDir();
    const playlist = !!job.playlist;
    const outFile = path.join(this.tmpDir, job.id + '.path');
    try { fs.rmSync(outFile, { force: true }); } catch { /* ignore */ }
    const outputTemplate = playlist
      ? path.join(root, '%(playlist_title,uploader|YouTube)s', '%(playlist_index)02d - %(title)s.%(ext)s')
      : path.join(root, '%(uploader|YouTube)s', '%(title)s.%(ext)s');
    const args = [
      '--newline', '--no-warnings', '--windows-filenames', '--trim-filenames', '120',
      '-x', '--audio-format', 'mp3', '--audio-quality', '0',
      '--embed-thumbnail', '--add-metadata',
      '--ffmpeg-location', path.dirname(this.ffmpeg),
      '-o', outputTemplate,
      '--download-archive', path.join(this.library.dataDir, 'yt-dlp-archive.txt'),
      '--print-to-file', 'after_move:filepath', outFile,
    ];
    if (!playlist) args.push('--no-playlist');
    args.push(job.url);
    // If some playlist entries are unavailable, yt-dlp exits non-zero but still downloaded the rest.
    // Keep the successful files and create the playlist instead of losing the whole result.
    let ytdlpError = null;
    try { await this.runYtDlpJob(job, args); } catch (e) { ytdlpError = e; }
    // определяем итоговые файлы: yt-dlp пишет путь каждого трека в outFile (для плейлиста — все строки)
    let files = [];
    try {
      if (fs.existsSync(outFile)) {
        files = [...new Set(fs.readFileSync(outFile, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter((p) => p && fs.existsSync(p)))];
      }
    } catch { /* ignore */ }
    if (!files.length) {
      // запасной вариант — самый свежий аудиофайл в корне
      const fb = findNewestAudio(root, job.startedAt - 5000);
      if (fb) files = [fb];
    }
    if (!files.length) {
      if (ytdlpError) throw ytdlpError;
      // yt-dlp archive skipped everything: the subscription is up to date, not an error.
      job.trackIds = []; job.warning = 'Новых треков нет'; return;
    }
    // каждый скачанный трек получает источник youtube и попадает в библиотеку
    const trackIds = [];
    for (const f of files) {
      await this.registerFile(job, f, job.url);
      if (job.trackId && !trackIds.includes(job.trackId)) trackIds.push(job.trackId);
    }
    job.trackIds = trackIds;
    // плейлист с YouTube: создаём (или находим) плейлист медиатеки с названием папки плейлиста
    if (playlist && files.length) {
      let plName = 'Плейлист YouTube';
      try {
        const rel = path.relative(root, files[0]);
        const first = rel.split(path.sep)[0];
        if (first && first !== path.basename(files[0])) plName = first;
      } catch { /* ignore */ }
      plName = String(plName).trim().slice(0, 80) || plName;
      let target = this.library.data.playlists.find((p) => p.name === plName);
      if (!target) target = this.library.createPlaylist(plName);
      for (const tid of trackIds) this.library.addToPlaylist(target.id, tid);
      this.library.saveNow();
      job.playlistId = target.id;
      job.playlistName = target.name;
      job.title = 'Плейлист: ' + target.name;
      if (ytdlpError) job.warning = 'Загружено треков: ' + trackIds.length + '. Не все треки плейлиста удалось скачать: ' + String(ytdlpError.message || ytdlpError).slice(-400);
    }
  }

  async runYtDlpJob(job, args) {
    return new Promise((resolve, reject) => {
      let child;
      try {
        child = spawn(this.ytdlp, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      } catch (e) {
        reject(new Error('yt-dlp не запустился: ' + e.message));
        return;
      }
      this.proc = child;
      let stderrTail = '';
      let lastErr = '';
      let item = 0; let total = 0; let pct = 0;
      const onLine = (line) => {
        const l = line.trim();
        if (!l) return;
        const mItem = l.match(/Downloading item (\d+) of (\d+)/);
        if (mItem) { item = Number(mItem[1]); total = Number(mItem[2]); pct = 0; job.progress = total ? Math.max(0, (item - 1) / total) : 0; return; }
        const mPct = l.match(/^\[download\]\s+([\d.]+)%/);
        if (mPct) {
          pct = Number(mPct[1]);
          job.progress = total ? Math.min(1, ((item > 0 ? item - 1 : 0) + pct / 100) / total) : pct / 100;
          return;
        }
        if (/^\[ExtractAudio\]|^\[Metadata\]|^\[ThumbnailsConvertor\]|^\[EmbedThumbnail\]/.test(l)) {
          if (total) job.progress = Math.max(job.progress, (item / total) - 0.02);
          return;
        }
        if (l.startsWith('ERROR:') || l.startsWith('WARNING:')) lastErr = l;
      };
      let buf = '';
      child.stdout.on('data', (d) => { buf += d.toString('utf8'); let i; while ((i = buf.indexOf('\n')) >= 0) { onLine(buf.slice(0, i)); buf = buf.slice(i + 1); } });
      child.stderr.on('data', (d) => { stderrTail += d.toString('utf8'); if (stderrTail.length > 50000) stderrTail = stderrTail.slice(-20000); });
      child.on('error', (e) => reject(new Error('yt-dlp не запустился: ' + e.message)));
      child.on('close', (code) => {
        if (buf) onLine(buf);
        if (job.cancelled) { reject(new Error('Отменено')); return; }
        if (code === 0) { resolve(); return; }
        const errLines = (stderrTail + '\n' + lastErr).split(/\r?\n/).map((s) => s.replace(/^ERROR:\s*/, '').trim()).filter((s) => s && !s.startsWith('WARNING:'));
        reject(new Error(errLines.slice(-3).join(' / ') || `yt-dlp завершился с кодом ${code}`));
      });
    });
  }

  // ---------------- Яндекс Музыка ----------------

  async runYandex(job) {
    job.status = 'resolving';
    let meta = job.meta;
    if (!meta) {
      meta = await this.yandex.track(job.trackId);
      job.title = meta.title; job.artist = meta.artist; job.album = meta.album; job.duration = meta.duration; job.cover = meta.cover;
      job.meta = meta;
    }
    if (meta.available === false) throw new Error('Трек недоступен для прослушивания в вашем регионе');
    const quality = this.config.quality || 'lossless';
    const info = await this.yandex.downloadInfo(job.trackId, quality);
    if (info.preview) throw new Error('Яндекс вернул только 30-секундный отрывок — оформите подписку Яндекс Плюс или выберите другое качество');
    // «Высокое» (hq) = компактный AAC 192 кбит/с в .m4a — тот же формат, что и у сжатой библиотеки
    const compactAac = quality === 'hq';
    const ext = compactAac ? 'm4a' : extForCodec(info.codec);
    const root = this.rootDir();
    const artistDir = sanitizeName((meta.artists && meta.artists[0]) || meta.artist || 'Яндекс Музыка');
    const albumDir = sanitizeName(meta.album || 'Синглы');
    const dir = path.join(root, artistDir, albumDir);
    await fsp.mkdir(dir, { recursive: true });
    const titlePart = sanitizeName(meta.title);
    const fileName = titlePart + '.' + ext;
    const finalPath = path.join(dir, fileName);
    const tmpAudio = path.join(dir, `.offmusic-dl-${job.id}.${ext}`);
    job.status = 'downloading';
    job.progress = 0;
    try {
      await this.downloadToFile(info.url, tmpAudio, job);
    } catch (e) {
      try { fs.rmSync(tmpAudio, { force: true }); } catch { /* ignore */ }
      throw new Error('Не удалось скачать файл с Яндекса: ' + (e.message || e));
    }
    job.status = 'tagging';
    job.progress = 0.96;
    // обложка во временный файл
    let coverFile = null;
    if (meta.cover) {
      try {
        const coverRes = await fetch(meta.cover.replace(/200x200|400x400/, '600x600'), { signal: AbortSignal.timeout(20000) });
        if (coverRes.ok) {
          coverFile = path.join(this.tmpDir, job.id + '.cover.jpg');
          await fsp.writeFile(coverFile, Buffer.from(await coverRes.arrayBuffer()));
        }
      } catch { coverFile = null; }
    }
    try {
      await this.tagWithFfmpeg(tmpAudio, finalPath, meta, coverFile, ext, compactAac);
    } catch (e) {
      // если тегирование не удалось — кладём файл как есть
      try { await fsp.rename(tmpAudio, finalPath); } catch { /* ignore */ }
    }
    try { fs.rmSync(tmpAudio, { force: true }); } catch { /* ignore */ }
    if (coverFile) { try { fs.rmSync(coverFile, { force: true }); } catch { /* ignore */ } }
    job.meta = meta;
    await this.registerFile(job, finalPath, meta.sourceUrl || '');
    if (meta.sourceUrl) { const t = this.library.findByPath(finalPath); if (t) { t.sourceUrl = meta.sourceUrl; this.library.saveNow(); } }
  }

  async downloadToFile(url, dest, job) {
    const res = await fetch(url, { signal: AbortSignal.timeout(1000 * 60 * 30) });
    if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
    const total = Number(res.headers.get('content-length')) || 0;
    let received = 0;
    const out = fs.createWriteStream(dest);
    try {
      for await (const chunk of res.body) {
        if (job.cancelled) throw new Error('Отменено');
        received += chunk.length;
        if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
        if (total) job.progress = Math.min(0.95, received / total);
      }
    } finally {
      await new Promise((r) => out.end(r));
    }
    if (received < 1024) throw new Error('файл слишком маленький');
  }

  async tagWithFfmpeg(src, dest, meta, coverFile, ext, transcodeAac = false) {
    const metaArgs = [];
    const add = (k, v) => { if (v !== undefined && v !== null && v !== '') metaArgs.push('-metadata', `${k}=${v}`); };
    add('title', meta.title);
    add('artist', meta.artist || (meta.artists || []).join(', '));
    add('album', meta.album);
    add('album_artist', (meta.artists || [])[0]);
    if (meta.year) add('date', String(meta.year));
    if (meta.genre) add('genre', meta.genre);
    if (meta.trackNo) add('track', String(meta.trackNo));
    if (meta.discNo) add('disc', String(meta.discNo));
    const run = (args) => new Promise((resolve, reject) => {
      const c = spawn(this.ffmpeg, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
      let err = '';
      c.stderr.on('data', (d) => { err += d.toString('utf8'); });
      c.on('error', reject);
      c.on('close', (code) => code === 0 ? resolve() : reject(new Error(err.slice(-500) || 'ffmpeg code ' + code)));
    });
    const base = ['-y', '-hide_banner', '-loglevel', 'error', '-i', src];
    // m4a: явно выбираем mp4-muxer — контейнер ipod (по расширению .m4a) не умеет FLAC из Яндекс lossless
    const codecArgs = [...(ext === 'mp3' ? ['-id3v2_version', '3'] : []), ...(ext === 'm4a' ? ['-f', 'mp4', '-movflags', '+faststart'] : [])];
    // «Высокое»: перекодируем в AAC 192k .m4a, чтобы новые треки были такими же компактными, как сжатая библиотека
    const audioArgs = transcodeAac ? ['-c:a', 'aac', '-b:a', '192k'] : ['-c', 'copy'];
    if (coverFile) {
      try {
        await run([...base, '-i', coverFile, '-map', '0:a', '-map', '1:v', ...audioArgs, ...(transcodeAac ? ['-c:v', 'copy'] : []), '-disposition:v:0', 'attached_pic', ...metaArgs, ...codecArgs, dest]);
        return;
      } catch { /* пробуем без обложки */ }
    }
    await run([...base, '-map', '0:a', ...audioArgs, ...metaArgs, ...codecArgs, dest]);
  }
}

function findNewestAudio(root, since) {
  let best = null; let bestMtime = 0;
  const walk = (dir, depth) => {
    if (depth > 4) return;
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full, depth + 1);
      else if (e.isFile() && /\.(mp3|m4a|flac|ogg|opus|aac|wav)$/i.test(e.name) && !/^\./.test(e.name)) {
        try {
          const st = fs.statSync(full);
          if (st.mtimeMs >= since && st.mtimeMs > bestMtime) { best = full; bestMtime = st.mtimeMs; }
        } catch { /* ignore */ }
      }
    }
  };
  walk(root, 0);
  return best;
}

export { findYtDlp, findFfmpeg };
