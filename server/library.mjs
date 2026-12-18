import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { parseFile } from 'music-metadata';
import { isAudioFile, sha1, shortId, sleep, mimeFor, sanitizeName } from './util.mjs';

// Быстрая проверка MP4: moov перед mdat (faststart) или в конце. Кэш по пути+размеру+mtime.
const _mp4FastCache = new Map();
function mp4MoovFirst(file) {
  try {
    const st = fs.statSync(file);
    const key = file + '|' + st.size + '|' + st.mtimeMs;
    const cached = _mp4FastCache.get(key); if (cached !== undefined) return cached;
    const fd = fs.openSync(file, 'r');
    let pos = 0, seenMdat = false, res = false;
    const buf = Buffer.alloc(16);
    for (let i = 0; i < 16 && pos + 8 <= st.size; i++) {
      fs.readSync(fd, buf, 0, Math.min(16, st.size - pos), pos);
      let n = buf.readUInt32BE(0);
      const type = buf.toString('ascii', 4, 8);
      if (n === 1) n = Number(buf.readBigUInt64BE(8));
      if (n === 0) n = st.size - pos;
      if (!n || n < 8) break;
      if (type === 'moov' && !seenMdat) { res = true; break; }
      if (type === 'mdat') seenMdat = true;
      pos += n;
    }
    fs.closeSync(fd);
    if (_mp4FastCache.size > 4000) _mp4FastCache.clear();
    _mp4FastCache.set(key, res);
    return res;
  } catch { return false; }
}

function normRoot(root) {
  return path.resolve(root).toLowerCase();
}

async function walk(dir, out, depth = 0) {
  if (depth > 12) return;
  let entries;
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name.startsWith('.') || ent.name === 'node_modules' || ent.name === '$RECYCLE.BIN' || ent.name === 'System Volume Information') continue;
      await walk(full, out, depth + 1);
    } else if (ent.isFile() && isAudioFile(full)) {
      out.push(full);
    }
  }
}

function folderCover(dir) {
  for (const name of ['cover.jpg', 'cover.jpeg', 'cover.png', 'cover.webp', 'folder.jpg', 'folder.jpeg', 'folder.png', 'front.jpg', 'front.png']) {
    const p = path.join(dir, name);
    try {
      if (fs.statSync(p).isFile()) return p;
    } catch { /* нет файла */ }
  }
  return null;
}

/**
 * Музыкальная библиотека: JSON-база в dataDir, аудиофайлы — в roots.
 * Никаких нативных зависимостей: JSON + кэш обложек.
 */
export class Library {
  constructor({ dataDir, config }) {
    this.dataDir = dataDir;
    this.config = config;
    this.file = path.join(dataDir, 'library.json');
    this.coversDir = path.join(dataDir, 'covers');
    this.data = { version: 1, tracks: {}, playlists: [], covers: {}, stats: { totalSeconds: 0 } };
    this.saveTimer = null;
    this.scanStatus = { running: false, processed: 0, total: 0, added: 0, updated: 0, removed: 0, errors: 0, current: '' };
    this.noteSources = new Map();
    this.folderCoverCache = new Map();
    fs.mkdirSync(this.coversDir, { recursive: true });
  }

  load() {
    try {
      if (fs.existsSync(this.file)) {
        const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        if (parsed && typeof parsed === 'object' && parsed.tracks) {
          this.data = {
            version: 1,
            tracks: parsed.tracks || {},
            playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
            covers: parsed.covers || {},
            stats: parsed.stats || { totalSeconds: 0 },
          };
        }
      }
    } catch (e) {
      // повреждённую базу не теряем — откладываем в сторону
      try { fs.copyFileSync(this.file, this.file + '.broken-' + Date.now()); } catch { /* ignore */ }
      console.error('[library] не удалось прочитать library.json:', e.message);
    }
    return this;
  }

  saveNow() {
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    fs.mkdirSync(this.dataDir, { recursive: true });
    const tmp = this.file + '.tmp';
    try {
      fs.writeFileSync(tmp, JSON.stringify(this.data), 'utf8');
      fs.renameSync(tmp, this.file);
    } catch (e) {
      console.error('[library] ошибка сохранения:', e.message);
    }
  }

  scheduleSave(delay = 500) {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => this.saveNow(), delay);
    this.saveTimer.unref?.();
  }

  /** Запомнить источник для файла, который сейчас появится в корне. */
  noteSource(absPath, info) {
    this.noteSources.set(path.resolve(absPath).toLowerCase(), info);
  }

  saveCoverBuffer(buffer, mime) {
    if (!buffer || !buffer.length) return null;
    const m = /png/i.test(mime || '') ? 'png' : /webp/i.test(mime || '') ? 'webp' : /gif/i.test(mime || '') ? 'gif' : 'jpg';
    const key = sha1(buffer).slice(0, 16) + '.' + m;
    const target = path.join(this.coversDir, key);
    if (!fs.existsSync(target)) {
      try { fs.writeFileSync(target, buffer); } catch (e) { console.error('[library] обложка не сохранена:', e.message); return null; }
    }
    this.data.covers[key] = key;
    return key;
  }

  async coverForParsed(common, filePath) {
    const pic = common?.picture?.[0];
    if (pic?.data) {
      const buf = Buffer.isBuffer(pic.data) ? pic.data : Buffer.from(pic.data);
      return this.saveCoverBuffer(buf, pic.format);
    }
    const dir = path.dirname(filePath);
    if (this.folderCoverCache.has(dir)) return this.folderCoverCache.get(dir);
    const fc = folderCover(dir);
    let key = null;
    if (fc) {
      try {
        const buf = await fsp.readFile(fc);
        key = this.saveCoverBuffer(buf, path.extname(fc));
      } catch { key = null; }
    }
    this.folderCoverCache.set(dir, key);
    return key;
  }

  async parseMeta(filePath, id) {
    let mm = null;
    try {
      mm = await parseFile(filePath, { duration: true, skipCovers: false });
    } catch (e) {
      // файл без читаемых тегов всё равно должен быть в библиотеке
      mm = null;
    }
    const common = mm?.common || {};
    const fmt = mm?.format || {};
    const base = path.basename(filePath, path.extname(filePath));
    const tags = common.artist ? String(common.artist).trim() : '';
    const artists = Array.isArray(common.artists) && common.artists.length ? common.artists : (tags ? tags.split(/\s*[,;]\s*/).filter(Boolean) : []);
    let title = String(common.title || '').trim() || base;
    const trackNo = common.track?.no ?? null;
    const discNo = common.disk?.no ?? null;
    const year = common.year ?? null;
    const genre = Array.isArray(common.genre) && common.genre.length ? String(common.genre[0]) : '';
    let cover = null;
    try { cover = await this.coverForParsed(common, filePath); } catch { cover = null; }
    const prev = this.data.tracks[id];
    if (prev && prev.titleOverride) title = prev.titleOverride;
    const note = this.noteSources.get(path.resolve(filePath).toLowerCase());
    const out = {
      title,
      artist: tags || artists.join(', ') || common.albumartist || 'Неизвестный исполнитель',
      artists: artists.length ? artists : [tags || 'Неизвестный исполнитель'],
      album: String(common.album || '').trim() || '',
      albumArtist: String(common.albumartist || '').trim() || '',
      trackNo,
      discNo,
      year,
      genre,
      duration: Math.round((fmt.duration || 0) * 100) / 100,
      bitrate: fmt.bitrate ? Math.round(fmt.bitrate / 1000) : null,
      sampleRate: fmt.sampleRate || null,
      codec: fmt.codec || '',
      cover,
      source: note?.source || prev?.source || 'local',
      sourceUrl: note?.sourceUrl || prev?.sourceUrl || '',
    };
    if (note) { this.noteSources.delete(path.resolve(filePath).toLowerCase()); if (note.fromYandex && note.coverUrl && !cover) { /* обложку поставит загрузчик */ } }
    return out;
  }

  async scan({ force = false } = {}) {
    if (this.scanStatus.running) return this.scanStatus;
    const st = this.scanStatus = { running: true, startedAt: Date.now(), processed: 0, total: 0, added: 0, updated: 0, removed: 0, errors: 0, current: '' };
    const alive = new Set();
    const scannedRoots = new Set();
    try {
      for (const root of this.config.roots) {
        let rootExists = false;
        try { rootExists = (await fsp.stat(root)).isDirectory(); } catch { rootExists = false; }
        if (!rootExists) continue;
        scannedRoots.add(normRoot(root));
        const files = [];
        await walk(root, files);
        st.total += files.length;
        const rootKey = shortId(normRoot(root), 8);
        const currentIds = new Set();
        for (const file of files) {
          const rel = path.relative(root, file);
          const id = shortId(rootKey + '|' + rel.toLowerCase(), 16);
          currentIds.add(id);
          alive.add(id);
          let stat;
          try { stat = await fsp.stat(file); } catch { st.processed++; continue; }
          const prev = this.data.tracks[id];
          if (!force && prev && prev.mtimeMs === stat.mtimeMs && prev.size === stat.size && prev.path === file) {
            st.processed++;
            continue;
          }
          try {
            const meta = await this.parseMeta(file, id);
            const existed = !!prev;
            this.data.tracks[id] = {
              ...(prev || {}),
              ...meta,
              id,
              path: file,
              root,
              rel,
              size: stat.size,
              mtimeMs: stat.mtimeMs,
              addedAt: prev?.addedAt || Date.now(),
              updatedAt: Date.now(),
              favorite: prev?.favorite || false,
              playCount: prev?.playCount || 0,
              lastPlayed: prev?.lastPlayed || null,
            };
            if (existed) st.updated++; else st.added++;
          } catch (e) {
            st.errors++;
            console.error('[library] ошибка чтения', file, e.message);
          }
          st.processed++;
          st.current = rel;
          if (st.processed % 20 === 0) await sleep(0);
        }
      }
      // удаляем из базы треки, чьих файлов больше нет (только в доступных корнях)
      for (const [id, t] of Object.entries(this.data.tracks)) {
        if (alive.has(id)) continue;
        if (scannedRoots.has(normRoot(t.root))) {
          delete this.data.tracks[id];
          st.removed++;
        }
      }
    } catch (e) {
      st.errors++;
      console.error('[library] скан упал:', e);
    }
    st.running = false;
    st.finishedAt = Date.now();
    st.current = '';
    this.config.lastScanAt = st.finishedAt;
    this.saveNow();
    return st;
  }

  publicTrack(t) {
    const _ext = path.extname(t.path).slice(1).toLowerCase();
    return {
      id: t.id, title: t.icon ? (t.icon + ' ' + t.title) : t.title, rawTitle: t.title, icon: t.icon || '', metaUpdatedAt: t.metaUpdatedAt || 0,
      artist: t.artist, artists: t.artists, album: t.album, albumArtist: t.albumArtist,
      trackNo: t.trackNo, discNo: t.discNo, year: t.year, genre: t.genre, duration: t.duration,
      bitrate: t.bitrate, sampleRate: t.sampleRate, codec: t.codec, size: t.size, cover: t.cover || null,
      favorite: !!t.favorite, source: t.source || 'local', sourceUrl: t.sourceUrl || '',
      addedAt: t.addedAt || null, playCount: t.playCount || 0, lastPlayed: t.lastPlayed || null,
      listenedSeconds: t.listenedSeconds || 0,
      instrumentalId: t.instrumentalId || null, instrumentalAuto: t.instrumentalAuto !== false,
      rel: t.rel, ext: _ext,
      // для m4a: moov в начале файла (true) или в конце (false — Android сыграет через blob без ошибки media-пайплайна)
      faststart: _ext === 'm4a' ? mp4MoovFirst(t.path) : true,
      trimStart: Number(t.trimStart) || 0, trimEnd: Number(t.trimEnd) || 0,
    };
  }

  libraryPayload() {
    return {
      tracks: Object.values(this.data.tracks).map((t) => this.publicTrack(t)),
      playlists: this.data.playlists,
      covers: Object.keys(this.data.covers),
      generatedAt: Date.now(),
    };
  }

  syncManifest() {
    return {
      name: this.config.deviceName || 'Spectra Music',
      version: 1,
      generatedAt: Date.now(),
      tracks: Object.values(this.data.tracks).map((t) => this.publicTrack(t)),
      playlists: this.data.playlists,
    };
  }

  getTrack(id) {
    return this.data.tracks[id] || null;
  }

  coverPath(key) {
    if (!/^[a-f0-9]{8,64}\.(jpg|jpeg|png|webp|gif)$/i.test(key)) return null;
    const p = path.join(this.coversDir, key);
    return fs.existsSync(p) ? p : null;
  }

  setFavorite(id, value) {
    const t = this.data.tracks[id];
    if (!t) return null;
    t.favorite = value === undefined ? !t.favorite : !!value;
    this.scheduleSave();
    return this.publicTrack(t);
  }

  /** Назначить/снять минус для трека. instrumentalId=null/'' — убрать; auto — разрешить автоподбор. */
  setInstrumental(id, instrumentalId, auto) {
    const t = this.data.tracks[id];
    if (!t) return null;
    if (instrumentalId !== undefined) {
      if (instrumentalId) t.instrumentalId = String(instrumentalId); else delete t.instrumentalId;
    }
    if (auto !== undefined) t.instrumentalAuto = auto !== false;
    this.scheduleSave();
    return this.publicTrack(t);
  }

  markPlayed(id) {
    const t = this.data.tracks[id];
    if (!t) return null;
    t.playCount = (t.playCount || 0) + 1;
    t.lastPlayed = Date.now();
    this.scheduleSave();
    return { playCount: t.playCount, lastPlayed: t.lastPlayed };
  }

  /** Учёт прослушивания: seconds — реально проигранное время, countPlay — засчитать прослушивание. */
  noteListening(id, seconds, countPlay = false) {
    const t = this.data.tracks[id];
    if (!t) return null;
    const sec = Math.max(0, Math.min(600, Math.round(Number(seconds) || 0)));
    if (!this.data.stats) this.data.stats = { totalSeconds: 0 };
    if (countPlay) t.playCount = (t.playCount || 0) + 1;
    if (sec > 0) {
      t.listenedSeconds = (t.listenedSeconds || 0) + sec;
      this.data.stats.totalSeconds = Math.max(0, Math.round(Number(this.data.stats.totalSeconds) || 0)) + sec;
    }
    t.lastPlayed = Date.now();
    this.scheduleSave();
    const payload = this.statsPayload();
    return { track: this.publicTrack(t), totalSeconds: payload.totalSeconds, totalPlays: payload.totalPlays };
  }

  statsPayload() {
    const tracks = Object.values(this.data.tracks);
    const top = tracks
      .filter((t) => (t.playCount || 0) > 0)
      .sort((a, b) => (b.playCount || 0) - (a.playCount || 0) || (b.listenedSeconds || 0) - (a.listenedSeconds || 0) || (b.lastPlayed || 0) - (a.lastPlayed || 0))
      .slice(0, 10)
      .map((t) => this.publicTrack(t));
    const totalSeconds = Math.max(0, Math.round(Number(this.data.stats && this.data.stats.totalSeconds) || 0));
    const totalPlays = tracks.reduce((s, t) => s + (t.playCount || 0), 0);
    return {
      totalSeconds, totalMinutes: Math.round(totalSeconds / 60), totalPlays,
      tracksWithPlays: tracks.filter((t) => (t.playCount || 0) > 0).length,
      top,
    };
  }

  createPlaylist(name) {
    const n = String(name || '').trim() || 'Новый плейлист';
    const pl = { id: shortId(Date.now() + ':' + Math.random(), 12), name: n, createdAt: Date.now(), metaUpdatedAt: Date.now(), icon: '', trackIds: [] };
    this.data.playlists.push(pl);
    this.scheduleSave();
    return pl;
  }

  setPlaylistMeta(id, { name, icon } = {}, opts = {}) {
    const pl = this.data.playlists.find((p) => p.id === id);
    if (!pl) return null;
    if (name !== undefined) { const n = String(name || '').trim().slice(0, 80); if (n) pl.name = n; }
    if (icon !== undefined) pl.icon = String(icon || '').trim().slice(0, 16);
    pl.metaUpdatedAt = Number(opts.timestamp) || Date.now();
    this.scheduleSave();
    return pl;
  }

  renamePlaylist(id, name) { return this.setPlaylistMeta(id, { name }); }

  setTrackMeta(id, { title, icon } = {}, opts = {}) {
    const t = this.data.tracks[id];
    if (!t) return null;
    if (title !== undefined) {
      const n = String(title || '').trim().slice(0, 200);
      if (n) { t.title = n; t.titleOverride = n; }
    }
    if (icon !== undefined) t.icon = String(icon || '').trim().slice(0, 16);
    t.metaUpdatedAt = Number(opts.timestamp) || Date.now();
    this.scheduleSave();
    return this.publicTrack(t);
  }

  setTrackTrim(id, start, end) {
    const t = this.data.tracks[id];
    if (!t) return null;
    const dur = Number(t.duration) || 0;
    let a = Number(start) || 0, b = Number(end) || 0;
    if (!a && !b) { delete t.trimStart; delete t.trimEnd; this.scheduleSave(); return this.publicTrack(t); }
    a = Math.max(0, a);
    if (b > 0 && dur > 0) b = Math.min(b, dur);
    if (b > 0 && b <= a + 0.25) b = dur > a + 0.5 ? dur : 0;
    if (b > 0 && b <= a) throw new Error('Конец обрезки должен быть больше начала');
    if (dur > 0 && a >= dur) a = Math.max(0, dur - 0.5);
    t.trimStart = a; t.trimEnd = b;
    if (t.trimStart < 0.01) delete t.trimStart;
    if (!t.trimEnd) delete t.trimEnd;
    this.scheduleSave();
    return this.publicTrack(t);
  }

  deleteTrack(id) {
    const t = this.data.tracks[id];
    if (!t) return false;
    try {
      if (t.path && fs.existsSync(t.path)) {
        const trashDir = path.join(this.dataDir, 'trash');
        fs.mkdirSync(trashDir, { recursive: true });
        const target = path.join(trashDir, Date.now() + ' - ' + path.basename(t.path));
        try { fs.renameSync(t.path, target); } catch { fs.copyFileSync(t.path, target); try { fs.unlinkSync(t.path); } catch { /* ignore */ } }
      }
    } catch (e) { console.error('[library] delete track file:', e.message); }
    delete this.data.tracks[id];
    for (const pl of this.data.playlists) if (Array.isArray(pl.trackIds)) pl.trackIds = pl.trackIds.filter((x) => x !== id);
    this.saveNow();
    return true;
  }

  applySyncedMeta(payload = {}) {
    let tracks = 0, playlists = 0;
    for (const x of Array.isArray(payload.tracks) ? payload.tracks : []) {
      const t = this.data.tracks[x && x.id]; if (!t) continue;
      const ts = Number(x.metaUpdatedAt) || 0;
      if (ts > (Number(t.metaUpdatedAt) || 0)) {
        this.setTrackMeta(t.id, { title: x.rawTitle !== undefined ? x.rawTitle : x.title, icon: x.icon || '' }, { timestamp: ts });
        if (x.trimStart !== undefined || x.trimEnd !== undefined) { try { this.setTrackTrim(t.id, x.trimStart, x.trimEnd); } catch { /* ignore invalid trim */ } }
        t.metaUpdatedAt = ts;
        tracks++;
      }
    }
    for (const x of Array.isArray(payload.playlists) ? payload.playlists : []) {
      const pl = this.data.playlists.find((p) => p.id === (x && x.id)); if (!pl) continue;
      const ts = Number(x.metaUpdatedAt) || 0;
      if (ts > (Number(pl.metaUpdatedAt) || 0)) {
        this.setPlaylistMeta(pl.id, { name: x.name, icon: x.icon || '' }, { timestamp: ts });
        playlists++;
      }
    }
    return { tracks, playlists };
  }

  deletePlaylist(id) {
    const i = this.data.playlists.findIndex((p) => p.id === id);
    if (i < 0) return false;
    this.data.playlists.splice(i, 1);
    this.scheduleSave();
    return true;
  }

  addToPlaylist(id, trackId) {
    const pl = this.data.playlists.find((p) => p.id === id);
    if (!pl) return null;
    if (!this.data.tracks[trackId]) return null;
    if (!pl.trackIds.includes(trackId)) pl.trackIds.push(trackId);
    this.scheduleSave();
    return pl;
  }

  removeFromPlaylist(id, trackId) {
    const pl = this.data.playlists.find((p) => p.id === id);
    if (!pl) return null;
    pl.trackIds = pl.trackIds.filter((x) => x !== trackId);
    this.scheduleSave();
    return pl;
  }

  /** После скачивания: найти трек по пути (для обновления источника/обложки). */
  findByPath(absPath) {
    const p = path.resolve(absPath).toLowerCase();
    return Object.values(this.data.tracks).find((t) => path.resolve(t.path).toLowerCase() === p) || null;
  }
}

export { sanitizeName, mimeFor };
