import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { YandexError } from './yandex.mjs';

const SESSION_TTL_MS = 6 * 60 * 60 * 1000;
const AUDIO_URL_TTL_MS = 5 * 60 * 1000;
const MAX_SESSIONS = 64;
const MAX_AUDIO_CACHE = 180;
const QUALITIES = new Set(['hq', 'nq', 'lossless']);
const FEEDBACK_EVENTS = new Set(['trackStarted', 'trackFinished', 'skip', 'like', 'unlike', 'dislike', 'undislike']);

function safeSeconds(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(Math.min(n, 86400) * 10) / 10;
}

function mediaMime(codec) {
  const c = String(codec || '').toLowerCase();
  if (c === 'flac') return 'audio/flac';
  if (c === 'mp3') return 'audio/mpeg';
  if (c.includes('mp4') || c.includes('aac')) return 'audio/mp4';
  return 'audio/mpeg';
}

/**
 * «Моя волна»: держит rotor-сессии Яндекса и проксирует аудио.
 * Сессии живут в памяти; после перезапуска сервера клиент просто попросит новую волну.
 */
export class WaveManager {
  constructor({ yandex }) {
    this.yandex = yandex;
    this.sessions = new Map();
    this.audioCache = new Map();
  }

  _prune() {
    const cutoff = Date.now() - SESSION_TTL_MS;
    for (const [id, s] of this.sessions) {
      if (s.lastUsed < cutoff) this.sessions.delete(id);
    }
    while (this.sessions.size > MAX_SESSIONS) {
      const oldest = [...this.sessions.values()].sort((a, b) => a.lastUsed - b.lastUsed)[0];
      if (!oldest) break;
      this.sessions.delete(oldest.id);
    }
    const audioCutoff = Date.now() - AUDIO_URL_TTL_MS;
    for (const [key, v] of this.audioCache) if (v.at < audioCutoff) this.audioCache.delete(key);
    while (this.audioCache.size > MAX_AUDIO_CACHE) this.audioCache.delete(this.audioCache.keys().next().value);
  }

  _session(sessionId) {
    this._prune();
    const s = this.sessions.get(String(sessionId || ''));
    if (!s) throw new YandexError('Сессия «Моей волны» устарела — запустите новую', 'WAVE_EXPIRED', 410);
    return s;
  }

  _register(session, rawTracks, batchId) {
    const out = [];
    for (const raw of Array.isArray(rawTracks) ? rawTracks : []) {
      if (!raw || !raw.yandexId) continue;
      const key = String(raw.yandexKey || (raw.albumId != null ? `${raw.yandexId}:${raw.albumId}` : raw.yandexId));
      session.seenKeys.add(key);
      if (session.tracks.has(key)) continue;
      const track = {
        ...raw,
        yandexKey: key,
        wave: true,
        waveKey: key,
        waveBatch: String(batchId || ''),
        available: raw.available !== false,
      };
      session.tracks.set(key, track);
      out.push(track);
    }
    return out;
  }

  _payload(session, tracks) {
    return {
      sessionId: session.id,
      batchId: session.batchId,
      tracks,
      terminated: !!session.terminated,
    };
  }

  async start(seeds = ['user:onyourwave']) {
    const useSeeds = Array.isArray(seeds) && seeds.length ? seeds.map(String).slice(0, 3) : ['user:onyourwave'];
    const r = await this.yandex.rotorSessionNew(useSeeds);
    const session = {
      id: r.radioSessionId,
      createdAt: Date.now(),
      lastUsed: Date.now(),
      batchId: r.batchId || '',
      seenKeys: new Set(),
      tracks: new Map(),
      terminated: !!r.terminated,
      radioStarted: false,
    };
    const tracks = this._register(session, r.tracks, session.batchId);
    this.sessions.set(session.id, session);
    this._prune();
    try {
      await this.yandex.rotorSessionFeedback(session.id, {
        event: { type: 'radioStarted', timestamp: new Date().toISOString() },
        batchId: session.batchId,
      });
      session.radioStarted = true;
    } catch (e) {
      console.warn('[wave] radioStarted:', e.message || e);
    }
    return this._payload(session, tracks);
  }

  async next(sessionId) {
    const s = this._session(sessionId);
    if (s.terminated) return this._payload(s, []);
    let r = null;
    let tracks = [];
    // Иногда первая партия после пустой может состоять только из недоступных треков/рекламы.
    for (let attempt = 0; attempt < 2; attempt++) {
      r = await this.yandex.rotorSessionTracks(s.id, [...s.seenKeys]);
      if (r.unknownSession) {
        this.sessions.delete(s.id);
        throw new YandexError('Сессия «Моей волны» устарела — запустите новую', 'WAVE_EXPIRED', 410);
      }
      if (r.batchId) s.batchId = r.batchId;
      s.terminated = !!r.terminated;
      tracks = this._register(s, r.tracks, s.batchId);
      if (tracks.length || s.terminated || !r.tracks.length) break;
    }
    s.lastUsed = Date.now();
    return this._payload(s, tracks);
  }

  async feedback(sessionId, payload = {}) {
    const s = this._session(sessionId);
    const type = String(payload.type || '');
    if (!FEEDBACK_EVENTS.has(type)) throw new YandexError('Неизвестное событие «Моей волны»', 'BAD_WAVE_EVENT', 400);
    let track = payload.key ? s.tracks.get(String(payload.key)) : null;
    if (!track && payload.trackId) {
      track = [...s.tracks.values()].find((t) => String(t.yandexId) === String(payload.trackId)) || null;
    }
    if (!track) throw new YandexError('Трек не найден в сессии «Моей волны»', 'WAVE_TRACK_NOT_FOUND', 404);
    const event = { type, timestamp: new Date().toISOString(), trackId: String(track.yandexId) };
    if (['trackFinished', 'skip', 'dislike'].includes(type)) event.totalPlayedSeconds = safeSeconds(payload.seconds);
    const batchId = payload.batchId ? String(payload.batchId) : (track.waveBatch || s.batchId);
    await this.yandex.rotorSessionFeedback(s.id, { event, batchId });
    s.lastUsed = Date.now();
    return { ok: true };
  }

  getTrack(sessionId, key) {
    return this._session(sessionId).tracks.get(String(key || '')) || null;
  }

  async _resolveAudio(track, quality) {
    const q = QUALITIES.has(quality) ? quality : 'hq';
    const cacheKey = `${track.yandexKey}|${q}`;
    const now = Date.now();
    const cached = this.audioCache.get(cacheKey);
    if (cached && now - cached.at < AUDIO_URL_TTL_MS) return { ...cached, cached: true };
    const info = await this.yandex.downloadInfo(track.yandexId, q);
    if (!info || !info.url) throw new YandexError('Яндекс не дал ссылку на прослушивание трека', 'WAVE_NO_AUDIO', 502);
    const entry = { url: info.url, codec: info.codec || '', bitrate: info.bitrate || 0, at: now };
    this.audioCache.set(cacheKey, entry);
    return { ...entry, cached: false };
  }

  /**
   * Проксирование аудио «Моей волны» с поддержкой Range (перемотка работает).
   * Ссылка на файл подписывается Яндексом на минуты, поэтому кэшируем её ненадолго.
   */
  async streamAudio(req, res, { sessionId, key, quality } = {}) {
    const s = this._session(sessionId);
    const track = s.tracks.get(String(key || ''));
    if (!track) throw new YandexError('Трек не найден в сессии «Моей волны»', 'WAVE_TRACK_NOT_FOUND', 404);
    const q = QUALITIES.has(quality) ? quality : 'hq';
    s.lastUsed = Date.now();

    const openUpstream = async (info) => {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 30000);
      const headers = { 'User-Agent': 'SpectraMusic/1.0' };
      if (req.headers.range) headers.Range = String(req.headers.range);
      try {
        const resp = await fetch(info.url, {
          method: req.method === 'HEAD' ? 'HEAD' : 'GET',
          headers,
          signal: ac.signal,
        });
        clearTimeout(timer);
        return { resp, ac };
      } catch (e) {
        clearTimeout(timer);
        throw new YandexError('Не удалось соединиться с аудиосервером Яндекса: ' + (e.message || e), 'WAVE_AUDIO_ERROR', 502);
      }
    };
    const cancelUpstream = async (attempt) => {
      if (!attempt) return;
      try { await attempt.resp?.body?.cancel(); } catch { /* ignore */ }
      try { attempt.ac?.abort(); } catch { /* ignore */ }
    };

    let info = await this._resolveAudio(track, q);
    let attempt = await openUpstream(info);
    if ((attempt.resp.status === 401 || attempt.resp.status === 403) && info.cached) {
      await cancelUpstream(attempt);
      this.audioCache.delete(`${track.yandexKey}|${q}`);
      info = await this._resolveAudio(track, q);
      attempt = await openUpstream(info);
    }
    let up = attempt.resp;
    if (![200, 206, 416].includes(up.status)) {
      let detail = '';
      try { detail = (await up.text()).slice(0, 180); } catch { /* ignore */ }
      try { attempt.ac.abort(); } catch { /* ignore */ }
      throw new YandexError(`Не удалось открыть аудио «Моей волны» (${up.status})${detail ? ': ' + detail : ''}`, 'WAVE_AUDIO_ERROR', 502);
    }
    const headers = {
      'Content-Type': mediaMime(info.codec),
      'Cache-Control': 'no-store',
      'Accept-Ranges': 'bytes',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges',
    };
    for (const [from, to] of [['content-length', 'Content-Length'], ['content-range', 'Content-Range'], ['accept-ranges', 'Accept-Ranges']]) {
      const v = up.headers.get(from);
      if (v) headers[to] = v;
    }
    res.writeHead(up.status, headers);
    if (req.method === 'HEAD') {
      await cancelUpstream(attempt);
      res.end();
      return;
    }
    if (!up.body) { try { attempt.ac.abort(); } catch { /* ignore */ } res.end(); return; }
    const stream = Readable.fromWeb(up.body);
    const onClose = () => { try { stream.destroy(); } catch { /* ignore */ } try { attempt.ac.abort(); } catch { /* ignore */ } };
    // У Readable.fromWeb ошибка AbortError после закрытия вкладки не должна валить сервер.
    stream.on('error', (e) => {
      if (!res.destroyed && e && e.name !== 'AbortError' && e.code !== 'ABORT_ERR') console.warn('[wave-audio]', e.message || e);
    });
    res.once('close', onClose);
    try {
      await pipeline(stream, res);
    } catch (e) {
      if (e.code !== 'ERR_STREAM_PREMATURE_CLOSE' && !res.destroyed && e.name !== 'AbortError') console.warn('[wave-audio]', e.message || e);
    } finally {
      res.removeListener('close', onClose);
      try { stream.destroy(); } catch { /* ignore */ }
      try { attempt.ac.abort(); } catch { /* ignore */ }
    }
  }
}
