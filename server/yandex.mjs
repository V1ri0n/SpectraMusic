import crypto from 'node:crypto';

/**
 * Клиент Яндекс Музыки (без внешних зависимостей).
 * Токен — OAuth-токен аккаунта Яндекса (получается через Device Flow или вставляется вручную).
 * Эндпоинты и подпись соответствуют публичной библиотеке yandex-music 3.2.3 (MarshalX).
 */

const API = 'https://api.music.yandex.net';
const OAUTH = 'https://oauth.yandex.ru';
const ANDROID_CLIENT = 'YandexMusicAndroid/24023621';
const DESKTOP_CLIENT = 'YandexMusicDesktopAppWindows/5.95.0';
const FILE_INFO_KEY = 'kzqU4XhfCaY6B6JTHODeq5';
const SIGN_SALT = 'XGRlBW9FXlekgbPrRHuSiA';
const LYRICS_SIGN_KEY = 'p93jhgh689SBReK6ghtw62';
const CLIENT_ID = '23cabbbdc6cd418abb4b39c32c41195d';
const CLIENT_SECRET = '53bc75238f0c4d08a118e51fe9203300';
const FILE_INFO_CODECS = ['flac', 'flac-mp4', 'aac-mp4', 'he-aac-mp4', 'aac', 'he-aac', 'mp3'];

export class YandexError extends Error {
  constructor(message, code = 'YANDEX_ERROR', status = 502) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function coverUrl(uri, size = '200x200') {
  if (!uri) return null;
  let s = String(uri);
  if (/^https?:\/\//i.test(s)) return s.replace('%%', size);
  return 'https://' + s.replace('%%', size);
}

function artistsOf(t) {
  return (t.artists || []).map((a) => a && a.name).filter(Boolean);
}

function mapTrack(t, albumFallback = null) {
  const artists = artistsOf(t);
  const album = (Array.isArray(t.albums) && t.albums[0]) || albumFallback || {};
  const out = {
    yandexId: String(t.id ?? t.realId ?? ''),
    title: t.title || 'Без названия',
    artist: artists.join(', ') || 'Неизвестный исполнитель',
    artists,
    artistIds: (t.artists || []).map((a) => (a && a.id != null ? String(a.id) : '')).filter(Boolean),
    album: album.title || '',
    albumId: album.id ?? null,
    duration: Math.round((t.durationMs || 0) / 1000),
    cover: coverUrl(t.coverUri || album.coverUri, '200x200'),
    available: t.available !== false,
    explicit: !!t.explicit,
    sourceUrl: album.id ? `https://music.yandex.ru/album/${album.id}/track/${t.id}` : `https://music.yandex.ru/track/${t.id}`,
  };
  out.yandexKey = out.albumId != null ? `${out.yandexId}:${out.albumId}` : out.yandexId;
  return out;
}

/** sequence из rotor-сессии: только доступные треки, с ключом «id:albumId» для очереди и фидбека. */
function mapRotorSequence(result) {
  const out = [];
  for (const item of (result && Array.isArray(result.sequence) ? result.sequence : [])) {
    if (!item || item.type !== 'track' || !item.track) continue;
    const t = mapTrack(item.track);
    if (!t.yandexId || t.available === false) continue;
    out.push({ ...t, liked: !!(item.liked || item.track?.liked || item.track?.userInfo?.liked) });
  }
  return out;
}

function mapArtist(a) {
  if (!a) return null;
  const coverSrc = typeof a.cover === 'string' ? a.cover : (a.cover && a.cover.uri) || a.coverUri || a.ogImage || '';
  return {
    id: String(a.id ?? a.artistId ?? ''),
    name: a.name || 'РќРµРёР·РІРµСЃС‚РЅС‹Р№ РёСЃРїРѕР»РЅРёС‚РµР»СЊ',
    cover: coverUrl(coverSrc, '400x400'),
    genres: Array.isArray(a.genres) ? a.genres : [],
    likesCount: a.likesCount ?? null,
  };
}

function mapAlbumSummary(a) {
  if (!a) return null;
  return {
    id: String(a.id ?? ''),
    title: a.title || 'Р‘РµР· РЅР°Р·РІР°РЅРёСЏ',
    artist: artistsOf(a).join(', ') || 'РќРµРёР·РІРµСЃС‚РЅС‹Р№ РёСЃРїРѕР»РЅРёС‚РµР»СЊ',
    artists: artistsOf(a),
    artistIds: (a.artists || []).map((x) => (x && x.id != null ? String(x.id) : '')).filter(Boolean),
    cover: coverUrl(a.coverUri || (a.cover && a.cover.uri) || a.ogImage, '400x400'),
    year: a.year || null,
    genre: a.genre || '',
    releaseDate: a.releaseDate || '',
    trackCount: Number(a.trackCount) || 0,
  };
}

export class YandexMusic {
  constructor({ getToken }) {
    this.getToken = getToken;
  }

  async request(method, pathname, { query, form, json: jsonBody, headers } = {}) {
    const token = this.getToken();
    if (!token) throw new YandexError('Яндекс Музыка не подключена: войдите в аккаунт в Настройках', 'NO_TOKEN', 401);
    let url = API + pathname;
    if (query) {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null) qs.set(k, String(v));
      url += (url.includes('?') ? '&' : '?') + qs.toString();
    }
    const init = {
      method,
      headers: {
        Authorization: `OAuth ${token}`,
        'X-Yandex-Music-Client': ANDROID_CLIENT,
        'User-Agent': 'SpectraMusic/1.0',
        ...(headers || {}),
      },
    };
    if (form) {
      init.body = new URLSearchParams(form).toString();
      init.headers['Content-Type'] = 'application/x-www-form-urlencoded';
    }
    if (jsonBody !== undefined) {
      init.body = JSON.stringify(jsonBody);
      init.headers['Content-Type'] = 'application/json';
    }
    let res;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(30000) });
    } catch (e) {
      throw new YandexError('Нет связи с Яндекс Музыкой: ' + (e.message || e), 'NETWORK', 502);
    }
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not json */ }
    if (!res.ok) {
      const msg = json?.error?.message || json?.message || json?.error_description || text.slice(0, 200);
      if (res.status === 401 || res.status === 403) throw new YandexError('Яндекс Музыка отклонила токен: ' + msg, 'UNAUTHORIZED', 401);
      const err = new YandexError(`Яндекс Музыка (${res.status}): ${msg}`, 'YANDEX_ERROR', 502);
      err.httpStatus = res.status;
      throw err;
    }
    return json;
  }

  async status() {
    const r = await this.request('GET', '/account/status');
    const res = r?.result || {};
    const account = res.account || {};
    return {
      ok: true,
      login: account.login || account.display_name || account.full_name || 'Аккаунт Яндекса',
      name: account.display_name || account.full_name || account.login || '',
      uid: account.uid || null,
      plus: res.plus ? !!(res.plus.has_plus ?? res.plus.auto_renewable ?? true) : undefined,
    };
  }

  async accountUid() {
    const st = await this.status();
    if (!st.uid) throw new YandexError('Яндекс Музыка не вернула uid аккаунта', 'NO_UID', 502);
    return String(st.uid);
  }

  /** Ссылки на лайкнутые треки: [{ id, albumId, timestamp }] в порядке Яндекса. */
  async likedRefs(uid) {
    const u = uid || await this.accountUid();
    const r = await this.request('GET', `/users/${encodeURIComponent(u)}/likes/tracks`);
    const list = r?.result?.library?.tracks;
    return Array.isArray(list) ? list.filter((x) => x && x.id != null) : [];
  }

  /** Полные лайкнутые треки (с догрузкой метаданных батчами по /tracks). */
  async likedTracks(uid) {
    const refs = await this.likedRefs(uid);
    const byId = new Map(refs.map((x) => [String(x.id), x]));
    const ids = [...byId.keys()];
    const out = [];
    for (let i = 0; i < ids.length; i += 30) {
      const chunk = ids.slice(i, i + 30);
      let list = [];
      try {
        const r = await this.request('POST', '/tracks', { form: { 'track-ids': chunk.join(','), 'with-positions': 'false' } });
        list = Array.isArray(r?.result) ? r.result : [];
      } catch (e) {
        // Если батч не принят — пробуем по одному, чтобы не потерять всю синхронизацию.
        if (e.code === 'NO_TOKEN' || e.code === 'UNAUTHORIZED') throw e;
        for (const id of chunk) {
          try {
            const rr = await this.request('POST', '/tracks', { form: { 'track-ids': id, 'with-positions': 'false' } });
            if (Array.isArray(rr?.result)) list.push(...rr.result);
          } catch { /* пропускаем недоступный трек */ }
        }
      }
      const got = new Map(list.map((t) => [String(t.id), t]));
      for (const id of chunk) {
        const t = got.get(id);
        if (!t || t.available === false) continue;
        const ref = byId.get(id) || {};
        out.push({ ...mapTrack(t), liked: true, likedAt: ref.timestamp || null });
      }
    }
    return out;
  }

  async userPlaylists(uid) {
    const u = uid || await this.accountUid();
    const r = await this.request('GET', `/users/${encodeURIComponent(u)}/playlists/list`);
    const list = Array.isArray(r?.result) ? r.result : [];
    return list.map((p) => {
      const coverItem = p.cover && Array.isArray(p.cover.itemsUri) ? p.cover.itemsUri[0] : '';
      return {
        kind: p.kind != null ? String(p.kind) : '',
        uuid: p.playlistUuid || p.uuid || '',
        title: p.title || 'Плейлист',
        trackCount: Number(p.trackCount) || 0,
        cover: coverUrl(coverItem || (p.cover && p.cover.uri) || p.ogImage, '400x400'),
        owner: (p.owner && (p.owner.name || p.owner.login)) || '',
        visibility: p.visibility || '',
        modified: p.modified || null,
      };
    }).filter((p) => p.kind);
  }

  async userPlaylist(uid, kind) {
    const u = uid || await this.accountUid();
    const r = await this.request('GET', `/users/${encodeURIComponent(u)}/playlists/${encodeURIComponent(kind)}`);
    const p = r?.result;
    if (!p) throw new YandexError('Плейлист не найден', 'NOT_FOUND', 404);
    const tracks = [];
    for (const it of Array.isArray(p.tracks) ? p.tracks : []) {
      const t = it && it.track ? it.track : (it && it.title && it.id ? it : null);
      if (!t || t.available === false) continue;
      tracks.push(mapTrack(t));
    }
    const coverItem = p.cover && Array.isArray(p.cover.itemsUri) ? p.cover.itemsUri[0] : '';
    return {
      kind: p.kind != null ? String(p.kind) : String(kind),
      uuid: p.playlistUuid || '',
      title: p.title || 'Плейлист',
      owner: (p.owner && (p.owner.name || p.owner.login)) || '',
      trackCount: Number(p.trackCount) || tracks.length,
      cover: coverUrl(coverItem || (p.cover && p.cover.uri) || p.ogImage, '400x400'),
      tracks,
    };
  }

  async artistBrief(artistId) {
    const r = await this.request('GET', `/artists/${encodeURIComponent(artistId)}/brief-info`);
    const res = r?.result || {};
    if (!res.artist) throw new YandexError('Артист не найден', 'NOT_FOUND', 404);
    const albums = [...(res.albums || []), ...(res.alsoAlbums || [])].map(mapAlbumSummary).filter((a) => a && a.id);
    const seen = new Set();
    const uniq = albums.filter((a) => { if (seen.has(a.id)) return false; seen.add(a.id); return true; });
    return {
      artist: mapArtist(res.artist),
      popularTracks: (res.popularTracks || []).filter((t) => t && t.id).map((t) => mapTrack(t)),
      albums: uniq,
      similarArtists: (res.similarArtists || []).map(mapArtist).filter((a) => a && a.id),
    };
  }

  async artistSimilar(artistId) {
    const r = await this.request('GET', `/artists/${encodeURIComponent(artistId)}/similar`);
    return ((r?.result?.similarArtists) || []).map(mapArtist).filter((a) => a && a.id);
  }

  async trackSimilar(trackId) {
    const r = await this.request('GET', `/tracks/${encodeURIComponent(trackId)}/similar`);
    const res = r?.result || {};
    return (res.similarTracks || []).filter((t) => t && t.id && t.available !== false).map((t) => mapTrack(t));
  }

  async search(text, limit = 20) {
    const r = await this.request('GET', '/search', {
      query: { text, nocorrect: 'false', type: 'all', page: '0', 'playlist-in-best': 'false' },
    });
    const res = r?.result || {};
    const results = res.tracks?.results || [];
    return results.filter((t) => t && t.id).slice(0, limit).map((t) => mapTrack(t));
  }

  /** Плейлист по UUID из ссылки вида music.yandex.ru/playlists/ps.<uuid>. */
  async playlist(uuid) {
    const r = await this.request('GET', `/playlist/${encodeURIComponent(uuid)}`);
    const p = r?.result;
    if (!p) throw new YandexError('Плейлист не найден', 'NOT_FOUND', 404);
    const items = Array.isArray(p.tracks) ? p.tracks : [];
    const tracks = [];
    for (const it of items) {
      const t = it && it.track ? it.track : (it && it.title && it.id ? it : null);
      if (!t) continue;              // удалённый/недоступный трек в плейлисте
      if (t.available === false) continue;
      tracks.push(mapTrack(t));
    }
    return {
      uuid: p.playlistUuid || uuid,
      title: p.title || 'Плейлист',
      owner: p.owner?.name || p.owner?.login || '',
      trackCount: p.trackCount || items.length,
      tracks,
    };
  }

  async album(albumId) {
    const r = await this.request('GET', `/albums/${encodeURIComponent(albumId)}/with-tracks`);
    const a = r?.result;
    if (!a) throw new YandexError('Альбом не найден', 'NOT_FOUND', 404);
    const albumMeta = { id: a.id, title: a.title, coverUri: a.coverUri };
    const rawTracks = Array.isArray(a.tracks) ? a.tracks : (Array.isArray(a.volumes) ? a.volumes.flat() : []);
    const tracks = rawTracks.filter((t) => t && t.id).map((t) => mapTrack(t, albumMeta));
    return {
      id: a.id,
      title: a.title,
      artist: artistsOf(a).join(', ') || 'Неизвестный исполнитель',
      artists: artistsOf(a),
      artistIds: (a.artists || []).map((x) => (x && x.id != null ? String(x.id) : '')).filter(Boolean),
      cover: coverUrl(a.coverUri, '600x600'),
      year: a.year || null,
      genre: a.genre || '',
      releaseDate: a.releaseDate || '',
      trackCount: Number(a.trackCount) || tracks.length,
      tracks,
    };
  }

  async track(trackId) {
    const r = await this.request('POST', '/tracks', { form: { 'track-ids': String(trackId), 'with-positions': 'false' } });
    const list = r?.result || [];
    if (!list.length) throw new YandexError('Трек не найден', 'NOT_FOUND', 404);
    return mapTrack(list[0]);
  }

  // ---------- «Моя волна»: rotor-сессии Яндекса (тот же API, что у мобильного приложения) ----------

  /** Новая сессия радио. По умолчанию — персональная «Моя волна» (сид user:onyourwave). */
  async rotorSessionNew(seeds = ['user:onyourwave'], { allowExplicit = true, interactive = false } = {}) {
    const body = {
      seeds: Array.isArray(seeds) ? seeds : [seeds],
      includeTracksInResponse: true,
      includeWaveModel: false,
      interactive: !!interactive,
      allowExplicit: !!allowExplicit,
    };
    const r = await this.request('POST', '/rotor/session/new', { json: body });
    const res = r?.result || {};
    if (!res.radioSessionId) throw new YandexError('Яндекс не вернул сессию «Моей волны»', 'WAVE_START_FAILED', 502);
    return {
      radioSessionId: String(res.radioSessionId),
      batchId: res.batchId ? String(res.batchId) : '',
      tracks: mapRotorSequence(res),
      terminated: !!res.terminated,
    };
  }

  /** Следующая партия треков сессии. queue — уже полученные ключи «id:albumId», чтобы не повторяться. */
  async rotorSessionTracks(radioSessionId, queue = []) {
    const r = await this.request('POST', `/rotor/session/${encodeURIComponent(radioSessionId)}/tracks`, {
      json: { queue: Array.isArray(queue) ? queue.map(String) : [] },
    });
    const res = r?.result || {};
    return {
      batchId: res.batchId ? String(res.batchId) : '',
      tracks: mapRotorSequence(res),
      terminated: !!res.terminated,
      unknownSession: !!res.unknownSession,
    };
  }

  /** Обратная связь сессии: radioStarted, trackStarted, trackFinished, skip, like, unlike, dislike, undislike. */
  async rotorSessionFeedback(radioSessionId, { event, batchId } = {}) {
    if (!event || !event.type) throw new YandexError('Пустое событие «Моей волны»', 'BAD_WAVE_EVENT', 400);
    const body = { event };
    if (batchId) body.batchId = String(batchId);
    await this.request('POST', `/rotor/session/${encodeURIComponent(radioSessionId)}/feedback`, { json: body });
    return true;
  }

  /**
   * Текст песни с Яндекс Музыки в формате LRC (строки «[мм:сс.хх] текст»).
   * API отдаёт не сам текст, а ссылку на него; ссылка подписывается так же, как в yandex-music 0.7.0:
   * HMAC-SHA256(ключ, trackId + timestamp) → base64 → urlencode. Без подписи API отвечает 400.
   */
  async lyrics(trackId) {
    const ts = Math.floor(Date.now() / 1000);
    const sign = crypto.createHmac('sha256', LYRICS_SIGN_KEY).update(`${trackId}${ts}`).digest('base64');
    let r;
    try {
      r = await this.request('GET', `/tracks/${encodeURIComponent(trackId)}/lyrics`, {
        query: { timeStamp: ts, sign },
      });
    } catch (e) {
      if (e.httpStatus === 404) throw new YandexError('Для этого трека нет текста на Яндекс Музыке', 'NO_LYRICS', 404);
      throw e;
    }
    const info = r?.result;
    if (!info?.downloadUrl) throw new YandexError('Для этого трека нет текста на Яндекс Музыке', 'NO_LYRICS', 404);
    let res;
    try {
      res = await fetch(info.downloadUrl, { signal: AbortSignal.timeout(20000) });
    } catch (e) {
      throw new YandexError('Не удалось скачать текст песни: ' + (e.message || e), 'NETWORK', 502);
    }
    if (!res.ok) throw new YandexError(`Не удалось скачать текст песни (${res.status})`, 'LYRICS_DOWNLOAD', 502);
    const text = await res.text();
    if (!text.trim()) throw new YandexError('Для этого трека нет текста на Яндекс Музыке', 'NO_LYRICS', 404);
    return { text, lyricId: info.lyricId ?? null, writers: Array.isArray(info.writers) ? info.writers : [] };
  }

  /** Информация для скачивания: пробуем новый get-file-info, затем старый download-info. */
  async downloadInfo(trackId, quality = 'lossless') {
    let firstErr = null;
    try {
      const info = await this.fileInfo(trackId, quality);
      if (info?.url) return info;
      firstErr = new Error('пустой ответ get-file-info');
    } catch (e) {
      if (e.code === 'NO_TOKEN' || e.code === 'UNAUTHORIZED') throw e;
      firstErr = e;
      // старый способ ниже
    }
    try {
      return await this.legacyDownloadInfo(trackId, quality);
    } catch (e) {
      if (e.code === 'NO_TOKEN' || e.code === 'UNAUTHORIZED') throw e;
      const hint = firstErr && firstErr.message ? ` (get-file-info: ${firstErr.message})` : '';
      throw new YandexError((e.message || 'Не удалось получить ссылку на трек') + hint, e.code || 'NO_DOWNLOAD_INFO', e.status || 502);
    }
  }

  async fileInfo(trackId, quality) {
    const ts = Math.floor(Date.now() / 1000);
    const q = ['lossless', 'hq', 'nq'].includes(quality) ? quality : 'lossless';
    const codecs = FILE_INFO_CODECS;
    const message = `${ts}${trackId}${q}${codecs.join('')}raw`;
    const sign = crypto.createHmac('sha256', FILE_INFO_KEY).update(message).digest('base64').slice(0, -1);
    const query = {
      ts, trackId: String(trackId), quality: q, codecs: codecs.join(','), transports: 'raw', sign,
    };
    const r = await this.request('GET', '/get-file-info', { query, headers: { 'X-Yandex-Music-Client': DESKTOP_CLIENT } });
    // API отвечает в camelCase (downloadInfo); на всякий случай поддерживаем и snake_case
    const di = r?.result?.downloadInfo || r?.result?.download_info;
    if (!di?.url) return null;
    return { url: di.url, codec: di.codec, bitrate: di.bitrate, quality: di.quality, transport: di.transport, via: 'file-info' };
  }

  async legacyDownloadInfo(trackId, quality) {
    const r = await this.request('GET', `/tracks/${encodeURIComponent(trackId)}/download-info`);
    // старый download-info тоже приходит в camelCase: downloadInfoUrl / bitrateInKbps
    const list = (Array.isArray(r?.result) ? r.result : []).map((x) => ({
      ...x,
      download_info_url: x?.download_info_url || x?.downloadInfoUrl || '',
      bitrate_in_kbps: x?.bitrate_in_kbps ?? x?.bitrateInKbps ?? 0,
    })).filter((x) => x && x.download_info_url);
    if (!list.length) throw new YandexError('Яндекс не вернул варианты скачивания (возможно, нужна подписка Яндекс Плюс)', 'NO_DOWNLOAD_INFO', 502);
    const prefs = quality === 'lossless'
      ? ['flac', 'flac-mp4', 'aac-mp4', 'aac', 'mp3', 'he-aac']
      : quality === 'hq'
        ? ['aac-mp4', 'aac', 'mp3', 'flac', 'flac-mp4']
        : ['mp3', 'aac', 'aac-mp4', 'flac'];
    const nonPreview = list.filter((x) => !x.preview);
    const pool = nonPreview.length ? nonPreview : list;
    let pick = null;
    for (const codec of prefs) {
      const c = pool.filter((x) => String(x.codec).toLowerCase() === codec);
      if (c.length) { pick = c.sort((a, b) => (b.bitrate_in_kbps || 0) - (a.bitrate_in_kbps || 0))[0]; break; }
    }
    if (!pick) pick = pool.sort((a, b) => (b.bitrate_in_kbps || 0) - (a.bitrate_in_kbps || 0))[0];
    const xmlRes = await fetch(pick.download_info_url, { signal: AbortSignal.timeout(30000) });
    const xml = await xmlRes.text();
    if (!xmlRes.ok) throw new YandexError('Не удалось получить ссылку на файл (download-info)', 'NO_DIRECT_LINK', 502);
    const get = (tag) => (xml.match(new RegExp(`<${tag}>([^<]+)</${tag}>`)) || [])[1] || '';
    const host = get('host');
    const p = get('path');
    const ts = get('ts');
    const s = get('s');
    if (!host || !p || !ts || !s) throw new YandexError('Неожиданный ответ download-info', 'BAD_DOWNLOAD_INFO', 502);
    const sign = crypto.createHash('md5').update(SIGN_SALT + p.slice(1) + s).digest('hex');
    return {
      url: `https://${host}/get-mp3/${sign}/${ts}${p}`,
      codec: pick.codec,
      bitrate: pick.bitrate_in_kbps,
      quality: pick.preview ? 'preview' : quality,
      transport: 'legacy',
      preview: !!pick.preview,
      via: 'download-info',
    };
  }
}

// ---------- OAuth Device Flow (вход по коду, без копирования токена) ----------

function deviceId() {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let s = '';
  const bytes = crypto.randomBytes(10);
  for (let i = 0; i < 10; i++) s += chars[bytes[i] % chars.length];
  return s;
}

export async function requestDeviceCode(deviceName = 'Spectra Music') {
  const body = new URLSearchParams({ client_id: CLIENT_ID, device_id: deviceId(), device_name: deviceName }).toString();
  let res;
  try {
    res = await fetch(`${OAUTH}/device/code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(30000),
    });
  } catch (e) {
    throw new YandexError('Яндекс OAuth недоступен: ' + (e.message || e), 'NETWORK', 502);
  }
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* ignore */ }
  if (!res.ok || !json?.device_code) {
    throw new YandexError('Не удалось начать вход: ' + ((json && (json.error_description || json.error || json.message)) || text.slice(0, 200)), 'DEVICE_CODE_FAILED', 502);
  }
  return {
    deviceCode: json.device_code,
    userCode: json.user_code,
    verificationUrl: json.verification_url || json.verification_uri || 'https://id.yandex.ru/device',
    expiresIn: json.expires_in || 600,
    interval: json.interval || 5,
  };
}

export async function pollDeviceToken(deviceCode) {
  const body = new URLSearchParams({
    grant_type: 'device_code', code: deviceCode, client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
  }).toString();
  let res;
  try {
    res = await fetch(`${OAUTH}/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(30000),
    });
  } catch (e) {
    return { pending: true, error: e.message };
  }
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* ignore */ }
  if (res.ok && json?.access_token) {
    return { accessToken: json.access_token, refreshToken: json.refresh_token || '', expiresIn: json.expires_in || 0 };
  }
  const err = json?.error || text.slice(0, 200);
  if (err === 'authorization_pending' || err === 'slow_down') return { pending: true };
  return { error: String(json?.error_description || err || 'Не удалось войти'), code: String(err) };
}
