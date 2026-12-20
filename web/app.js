/* Spectra Music — интерфейс. Один код для десктопа (Electron) и Android (WebView + мост AndroidHost). */
'use strict';

// ============================================================ утилиты
const NATIVE = (typeof window.AndroidHost !== 'undefined') ? window.AndroidHost : null;
const IS_ANDROID = !!NATIVE;
const IS_TV = IS_ANDROID && window.innerWidth >= 900;
const UI_STYLE_KEY = 'om_style';
const YANDEX_PHONE_TOKEN_KEY = 'om_yandex_token';
const WAVE_DL_KEY = 'om_wave_liked_downloads';
const LAST_TRACK_KEY = 'om_last_played_track';
const UI_STYLES = {
  clay: { name: 'Тёплый рельеф', description: 'Мягкая тема по умолчанию: объёмные панели, тёплый серый и жёлтый акцент', color: '#e5e4e1' },
  'clay-dark': { name: 'Тёмный рельеф', description: 'Тёмная версия мягкой темы: тёплый графит, объёмные панели и жёлтый акцент', color: '#1d1a18' },
};
function normalizeUiStyle(value) {
  if (UI_STYLES[value]) return value;
  if (value === 'dark') return 'clay-dark';
  return 'clay';
}
function currentUiStyle() { return normalizeUiStyle(document.documentElement.getAttribute('data-style') || 'clay'); }
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICONS = {
  lyrics: '<path d="M4 6h16"/><path d="M4 11h11"/><path d="M4 16h14"/><path d="M4 21h7"/>',
  mic: '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/>',
  karaoke: '<path d="M14.8 2.8a3 3 0 0 1 4.4 4.1l-7.9 8.5-4.9 1.2 1.1-4.8z"/><path d="M12.9 6.2l4.5 4.1"/><path d="M4.7 14.5a4 4 0 0 1-2.9 4.1 4.1 4.1 0 0 0 4.4-3.2"/><path d="M19.6 2l.55 1.15L21.4 3.7l-1.25.55L19.6 5.5l-.55-1.25L17.8 3.7l1.25-.55z" fill="currentColor" stroke="none"/>',
  game: '<rect x="2" y="7" width="20" height="11" rx="4"/><line x1="7" y1="11" x2="7" y2="15"/><line x1="5" y1="13" x2="9" y2="13"/><circle cx="16" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="18.4" cy="14.4" r="1.1" fill="currentColor" stroke="none"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM19 14h2v2h-2zM14 19h3v2h-3zM19 18h2v3h-2z"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><line x1="12" y1="2" x2="12" y2="4.5"/><line x1="12" y1="19.5" x2="12" y2="22"/><line x1="4.2" y1="4.2" x2="6" y2="6"/><line x1="18" y1="18" x2="19.8" y2="19.8"/><line x1="2" y1="12" x2="4.5" y2="12"/><line x1="19.5" y1="12" x2="22" y2="12"/><line x1="4.2" y1="19.8" x2="6" y2="18"/><line x1="18" y1="6" x2="19.8" y2="4.2"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
  palette: '<path d="M12 3a9 9 0 0 0 0 18h1.5a2.2 2.2 0 0 0 .3-4.38l-.6-.08a1.8 1.8 0 0 1 .25-3.58H15a6 6 0 0 0 6-6C21 4.8 16.97 3 12 3z"/><circle cx="7.5" cy="11.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="9.6" cy="7.8" r="1.2" fill="currentColor" stroke="none"/><circle cx="14" cy="7.2" r="1.2" fill="currentColor" stroke="none"/><circle cx="17.3" cy="10.2" r="1.2" fill="currentColor" stroke="none"/>',
  library: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  disc: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/>',
  list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="3.2" cy="6" r="1.1" fill="currentColor" stroke="none"/><circle cx="3.2" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="3.2" cy="18" r="1.1" fill="currentColor" stroke="none"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  sync: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
  heartFilled: '<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>',
  stats: '<line x1="6" y1="20" x2="6" y2="13"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="18" y1="20" x2="18" y2="9"/><line x1="3" y1="20" x2="21" y2="20"/>',
  rain: '<path d="M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25"/><line x1="8" y1="19" x2="8" y2="23"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="16" y1="19" x2="16" y2="23"/>',
  wave: '<path d="M2.5 8c2.1 0 2.1-2 4.2-2s2.1 2 4.2 2 2.1-2 4.2-2 2.1 2 4.2 2 2.1-2 2.2-2"/><path d="M2.5 13c2.1 0 2.1-2 4.2-2s2.1 2 4.2 2 2.1-2 4.2-2 2.1 2 4.2 2 2.1-2 2.2-2"/><path d="M2.5 18c2.1 0 2.1-2 4.2-2s2.1 2 4.2 2 2.1-2 4.2-2 2.1 2 4.2 2 2.1-2 2.2-2"/>',
  play: '<polygon points="6 3 21 12 6 21 6 3" fill="currentColor" stroke="none"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/>',
  prev: '<polygon points="19 20 9 12 19 4 19 20" fill="currentColor" stroke="none"/><line x1="5" y1="5" x2="5" y2="19" stroke-width="2.4" stroke-linecap="round"/>',
  next: '<polygon points="5 4 15 12 5 20 5 4" fill="currentColor" stroke="none"/><line x1="19" y1="5" x2="19" y2="19" stroke-width="2.4" stroke-linecap="round"/>',
  shuffle: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/>',
  repeat: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
  mute: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>',
  queue: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1.4" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r="1.4" fill="currentColor" stroke="none"/>',
  more: '<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  left: '<polyline points="15 18 9 12 15 6"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  menu: '<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>',
  wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20" stroke-width="2.5" stroke-linecap="round"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  smartphone: '<rect x="5" y="2" width="14" height="20" rx="3"/><line x1="12" y1="18" x2="12.01" y2="18" stroke-width="2.4" stroke-linecap="round"/>',
  expand: '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>',
  compress: '<polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  yt: '<path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z"/><polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" fill="currentColor" stroke="none"/>',
};
function icon(name, size = 18, cls = '') {
  // Иконки: собственный встроенный набор (window.YM_ICONS больше не используется).
  const ym = window.YM_ICONS && window.YM_ICONS[name];
  if (ym) {
    return `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="${ym.vb}" fill="currentColor" aria-hidden="true">${ym.html}</svg>`;
  }
  return `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}
/** Своя простая иконка без sprite-clipPath: нужна там, где спрайт Яндекса теряет clip из-за скрытого stage. */
function basicIcon(name, size = 18, cls = '') {
  return `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}
const fmtTime = (sec) => {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};
const fmtTotal = (sec) => {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  if (h) return `${h} ч ${m} мин`;
  return `${Math.max(1, Math.round(s / 60))} мин`;
};
const fmtBytes = (n) => {
  n = Number(n) || 0;
  if (n < 1024) return n + ' Б';
  if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' КБ';
  if (n < 1024 ** 3) return (n / 1024 / 1024).toFixed(1) + ' МБ';
  return (n / 1024 ** 3).toFixed(2) + ' ГБ';
};
const plural = (n, a, b, c) => { const m = Math.abs(n) % 100, d = m % 10; if (m > 10 && m < 20) return c; if (d > 1 && d < 5) return b; if (d === 1) return a; return c; };
const fmtDate = (ts) => {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
};
const hashHue = (seed) => { let h = 0; for (const ch of String(seed || 'offmusic')) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };

// ============================================================ состояние
const S = {
  isAndroid: IS_ANDROID,
  style: 'clay',
  state: null,
  library: { tracks: [], playlists: [] },
  trackMap: new Map(),
  lastPlayedStub: null,
  eqDebug: false,
  eqBandGates: null,
  view: 'tracks',
  detail: null,
  query: '',
  sort: 'added',
  scroll: {},
  jobs: [],
  dlStats: null,
  statsData: null, statsLoading: false,
  rain: { enabled: false, volume: 0.5, trackId: '' },
  sleep: { active: false, endsAt: 0, totalSec: 0, lastMinutes: 30, timer: 0 },
  sleepDraftMin: 30,
  lyrics: { open: false, trackId: '', lines: [], synced: false, active: -1, loading: false, error: '', hint: '', retry: false, userScrollAt: 0, token: 0, local: false, allowUpload: false },
  dlTab: 'youtube',
  ytResults: null,
  yxResults: null,
  ytQuery: '',
  yxQuery: '',
  linkUrl: '',
  autoDownloads: [], autoUrl: '', autoInterval: 60,
  ytBusy: false,
  yxBusy: false,
  yandexStatus: null,
  device: null,
  deviceTimer: null,
  draftRoots: null,
  scanInfo: null,
  karaoke: { on: false },
  lyricsEditor: null,
  lmQuery: '',
  lyricsSearch: { query: '', ids: new Set() },
  wave: { active: false, loading: false, loadingMore: false, error: '', sessionId: '', tracks: [], byId: new Map(), seenKeys: new Set(), backend: '', terminated: false, play: null, feedbackChain: null, fetchPromise: null },
  waveDownloads: { items: [], running: false, pcOnline: false },
  yandex: {
    library: null, libraryLoading: false, libraryError: '',
    cache: { artists: {}, albums: {}, playlists: {}, similar: {} },
    loading: {}, errors: {}, importing: '', lastImport: '',
    lyricsJob: null, lyricsTimer: 0,
  },
  phoneLogin: null,
  player: { queue: [], index: -1, currentId: null, playing: false, shuffle: false, repeat: 'off', seeking: false, history: [], context: '' },
  android: {
    manifest: null, local: { tracks: {}, covers: {} },
    serverUrl: localStorage.getItem('om_server') || '', pin: localStorage.getItem('om_pin') || '',
    discovered: [], discovering: false, lastSync: Number(localStorage.getItem('om_lastSync') || 0),
    sync: { active: false, phase: '', done: 0, total: 0, current: '', currentProgress: 0, bytes: 0, totalBytes: 0, error: '', abort: false },
    apkInfo: null, update: { status: '', progress: 0, error: '' },
    remoteJobs: [], remoteActive: 0, remoteBusy: false,
    listenStats: { totalSeconds: 0, byTrack: {} },
    lyrics: { active: false, cancel: false, done: 0, total: 0, saved: 0, missing: 0, failed: 0, count: 0, current: '', error: '', finished: false },
  },
  game: null, // { bullet: { playlistId, roundSeconds, bonusSeconds }, clocktower: { activeScenarioId, scenarios: [{id,name,music}] } }
  gameTab: localStorage.getItem('om_game_tab') === 'clocktower' ? 'clocktower' : 'bullet',
  ctActiveCat: '',
  bullet: { phase: 'idle', remaining: 0, endAt: 0, readyAt: 0, round: 0, index: -1, paused: false, timer: null },
  modal: null,
};

// ============================================================ стиль оформления
function syncStyleButton() {
  const sb = $('#styleBtn');
  if (!sb) return;
  const cur = currentUiStyle();
  const d = UI_STYLES[cur];
  sb.innerHTML = icon('palette', 18) + '<span class="btn-label">Стиль</span>';
  sb.title = 'Стиль оформления: ' + d.name;
  sb.setAttribute('aria-label', 'Стиль оформления: ' + d.name);
}
function updateAndroidSystemBars() {
  if (!IS_ANDROID || !NATIVE || typeof NATIVE.setSystemBarsTheme !== 'function') return;
  try {
    const style = currentUiStyle();
    const color = style === 'clay-dark' ? '#1b1815' : '#e5e4e1';
    const lightBackground = style !== 'clay-dark';
    NATIVE.setSystemBarsTheme(color, lightBackground);
  } catch { /* ignore */ }
}
function themeLogoFile() {
  const style = currentUiStyle();
  return style === 'clay-dark' ? 'logo-clay-dark.png' : 'logo-clay.png';
}
function syncThemeLogos() {
  const src = themeLogoFile();
  document.querySelectorAll('.brand-logo img, .home-logo img').forEach((img) => {
    if (img.getAttribute('src') !== src) img.setAttribute('src', src);
  });
}
function applyUiStyle(value, opts = {}) {
  const style = normalizeUiStyle(value);
  S.style = style;
  const root = document.documentElement;
  root.setAttribute('data-style', style);
  document.body.classList.toggle('style-clay', style === 'clay' || style === 'clay-dark');
  document.body.classList.remove('style-biology');
  if (opts.persist !== false) { try { localStorage.setItem(UI_STYLE_KEY, style); } catch { /* ignore */ } }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', UI_STYLES[style].color);
  if (window.offmusicDesktop && typeof window.offmusicDesktop.setUiTheme === 'function') {
    try { window.offmusicDesktop.setUiTheme(style); } catch { /* ignore */ }
  }
  syncStyleButton();
  syncThemeLogos();
  updateAndroidSystemBars();
  if (!opts.silent) toast('Стиль: ' + UI_STYLES[style].name, 'ok');
}
/** Миниатюра интерфейса для карточки выбора стиля. Цвета не зависят от активной темы. */
function stylePreviewHtml(kind) {
  return `<span class="style-preview style-preview-${kind}" aria-hidden="true">
    <span class="usp-side"><span class="usp-logo"></span><span class="usp-nav on"></span><span class="usp-nav"></span><span class="usp-nav"></span><span class="usp-nav"></span></span>
    <span class="usp-main">
      <span class="usp-head"><b>Медиатека</b><span class="usp-chip">Стиль</span></span>
      <span class="usp-card"><span class="usp-cover"></span><span class="usp-copy"><b>Любимый трек</b><i>Исполнитель · альбом</i></span><span class="usp-play"></span></span>
      <span class="usp-slider"><span class="usp-fill"></span><span class="usp-thumb"></span></span>
      <span class="usp-row"><span class="usp-dot"></span><span class="usp-line"></span><span class="usp-time"></span></span>
      <span class="usp-row"><span class="usp-dot"></span><span class="usp-line short"></span><span class="usp-time"></span></span>
    </span>
  </span>`;
}
function openStylePicker() {
  const cur = currentUiStyle();
  const card = (key) => {
    const d = UI_STYLES[key];
    const on = cur === key;
    return `<button class="style-card ${on ? 'active' : ''}" data-action="set-style" data-style="${key}" type="button" role="radio" aria-checked="${on ? 'true' : 'false'}" aria-label="${esc(d.name)}. ${esc(d.description)}">
      ${stylePreviewHtml(key)}
      <span class="style-card-info">
        <span class="style-card-text"><span class="style-card-name">${esc(d.name)}</span><span class="style-card-sub">${esc(d.description)}</span></span>
        <span class="style-radio" aria-hidden="true">${on ? icon('check', 14) : ''}</span>
      </span>
    </button>`;
  };
  S.modal = { type: 'style-picker' };
  openModal(`<div class="style-picker">
    <div class="style-picker-head">
      <div><div class="style-picker-kicker">${icon('palette', 15)}<span>Оформление</span></div><h3>Выберите стиль</h3></div>
      <button class="icon-btn style-picker-close" data-action="modal-close" type="button" aria-label="Закрыть">${icon('x', 20)}</button>
    </div>
    <p class="style-picker-lead">Стиль применяется сразу и запоминается на этом устройстве. Музыка, библиотека и настройки остаются на месте.</p>
    <div class="style-grid" role="radiogroup" aria-label="Стиль оформления">${card('clay')}${card('clay-dark')}</div>
    <div class="style-picker-foot"><span class="style-picker-auto">${icon('check', 15)}<span>Выбор сохраняется автоматически</span></span><button class="primary-btn small-btn" data-action="modal-close" type="button">Готово</button></div>
  </div>`);
  setTimeout(() => { const a = document.querySelector('.style-picker .style-card.active'); if (a) { try { a.focus({ preventScroll: true }); } catch { /* ignore */ } } }, 60);
}
function styleSettingPanelHtml() {
  const cur = currentUiStyle();
  const d = UI_STYLES[cur];
  return `<div class="panel style-setting-panel"><h2>${icon('palette', 19)} Стиль оформления</h2>
    <div class="hint" style="margin-top:0">Внешний вид приложения. Стиль сохраняется на этом устройстве.</div>
    <button class="style-setting-btn" data-action="open-style-picker" type="button" aria-haspopup="dialog" aria-label="Выбрать стиль оформления. Сейчас: ${esc(d.name)}">
      <span class="style-setting-swatch swatch-${cur}" aria-hidden="true"><i></i><b></b><em></em></span>
      <span class="style-setting-copy"><small>Текущий стиль</small><strong>${esc(d.name)}</strong></span>
      <span class="style-setting-go">${icon('next', 18)}</span>
    </button>
  </div>`;
}

// ============================================================ модалки, тосты
function toast(msg, type = 'info', ms = 3200) {
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .25s'; setTimeout(() => el.remove(), 300); }, ms);
}
function openModal(html) {
  const root = $('#modalRoot');
  root.innerHTML = `<div class="modal-backdrop" data-action="modal-close"></div><div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  root.classList.add('open');
  setTimeout(() => { const inp = root.querySelector('input, textarea'); if (inp) { inp.focus(); inp.select?.(); } }, 30);
  if (IS_TV) setTimeout(tvEnsureFocus, 80);
}
function closeModal() {
  stopQrScanner();
  if (S.lyrics && S.lyrics.open) { S.lyrics.open = false; S.lyrics.token = (S.lyrics.token || 0) + 1; }
  if (S.lyricsEditor) { S.lyricsEditor.token = (S.lyricsEditor.token || 0) + 1; S.lyricsEditor = null; }
  if (S.karaoke && S.karaoke.on) { S.karaoke.on = false; try { reloadAudioSourcePreserveTime(); } catch { /* ignore */ } }
  if (S.modal && S.modal.type === 'phone-yandex-login' && S.phoneLogin) {
    S.phoneLogin.active = false;
    if (S.phoneLogin.timer) { clearTimeout(S.phoneLogin.timer); S.phoneLogin.timer = 0; }
  }
  document.body.classList.remove('karaoke-on');
  $('#modalRoot').classList.remove('open'); $('#modalRoot').innerHTML = ''; S.modal = null;
  try { if (IS_TV && NATIVE && typeof NATIVE.stopTvPairing === 'function') NATIVE.stopTvPairing(); } catch { /* ignore */ }
  if (IS_TV) setTimeout(tvEnsureFocus, 80);
}

// ============================================================ источник данных
async function api(path, opts = {}) {
  const headers = { ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}) };
  let url = path;
  if (IS_ANDROID) {
    url = (S.android.serverUrl || '') + path;
    if (S.android.pin) headers['X-OffMusic-Pin'] = S.android.pin;
  }
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), opts.timeout || 30000);
  try {
    const res = await fetch(url, { method: opts.method || 'GET', headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined, signal: ctrl.signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(data.error || ('Ошибка ' + res.status)); e.status = res.status; e.code = data.code; throw e; }
    return data;
  } catch (e) {
    if (e.name === 'AbortError') { const err = new Error('Сервер не отвечает'); err.code = 'TIMEOUT'; throw err; }
    throw e;
  } finally { clearTimeout(to); }
}

function trackById(id) { return S.trackMap.get(id) || (S.wave && S.wave.byId.get(id)) || (S.lastPlayedStub && S.lastPlayedStub.id === id ? S.lastPlayedStub : null); }

/** Запрос к компьютеру с телефона (адрес и PIN берутся из настроек синхронизации). */
async function androidFetch(path, opts = {}) {
  const base = (S.android.serverUrl || '').replace(/\/+$/, '');
  const headers = {};
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (S.android.pin) headers['X-OffMusic-Pin'] = S.android.pin;
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), opts.timeout || 20000);
  try {
    const res = await fetch(base + path, {
      method: opts.method || 'GET', headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(data.error || ('HTTP ' + res.status)); e.status = res.status; e.code = data.code; throw e; }
    return data;
  } catch (e) {
    if (e.name === 'AbortError') { const err = new Error('Сервер не отвечает'); err.code = 'TIMEOUT'; throw err; }
    if (e instanceof TypeError) { const err = new Error('Нет связи с сервером'); err.code = 'NETWORK'; throw err; }
    throw e;
  } finally { clearTimeout(to); }
}
function rebuildTrackMap() { S.trackMap = new Map(S.library.tracks.map((t) => [t.id, t])); }

function coverSrc(cover) {
  if (!cover) return null;
  if (/^https?:\/\//i.test(String(cover))) return String(cover);
  if (IS_ANDROID) return (S.android.local.covers && S.android.local.covers[cover]) ? '/_local/covers/' + encodeURIComponent(cover) : null;
  return '/api/cover/' + encodeURIComponent(cover);
}
function coverHtml(cover, cls = '', size = 0, seed = '') {
  const src = coverSrc(cover);
  return `<div class="cover ${cls}" style="--h:${hashHue(seed)}">${src ? `<img src="${esc(src)}" alt="" loading="lazy" draggable="false" onerror="this.remove()">` : `<span class="ph">${icon('music', size ? Math.max(14, Math.round(size * 0.36)) : 26)}</span>`}</div>`;
}
function trackSrc(t) {
  if (t && t.wave) {
    if (t.wavePhone) {
      if (!t.waveDirectUrl) {
        try {
          const raw = NATIVE.yandexAudioUrl(String(t.yandexId), 'hq');
          const j = JSON.parse(raw || '{}');
          if (j && j.url) { t.waveDirectUrl = String(j.url); t.waveDirectCodec = j.codec || ''; }
          else { t.waveAudioError = (j && j.error) || 'Яндекс не дал ссылку на аудио'; return ''; }
        } catch (e) { t.waveAudioError = (e && e.message) || 'Не удалось получить ссылку на аудио'; return ''; }
      }
      return t.waveDirectUrl;
    }
    const base = IS_ANDROID ? String(S.android.serverUrl || '').replace(/\/+$/, '') : '';
    if (IS_ANDROID && !base) return '';
    let qs = 'session=' + encodeURIComponent(t.waveSession || '') + '&key=' + encodeURIComponent(t.waveKey || '');
    if (IS_ANDROID) {
      qs += '&quality=hq';
      if (S.android.pin) qs += '&pin=' + encodeURIComponent(S.android.pin);
    } else {
      const q = ['lossless', 'hq', 'nq'].includes(S.state && S.state.quality) ? S.state.quality : 'hq';
      qs += '&quality=' + encodeURIComponent(q);
    }
    return base + '/api/wave/audio?' + qs;
  }
  if (IS_ANDROID) return `/_local/tracks/${encodeURIComponent(t.id)}.${t.ext || 'mp3'}`;
  return '/api/stream/' + encodeURIComponent(t.id);
}

// ---------- минус (инструментал) для караоке ----------
const MINUS_WORD_RE = /(^|[^\p{L}\p{N}])(минус(?:овка|овки|овку)?|instrumental|backing|karaoke|караоке)(?=$|[^\p{L}\p{N}])/iu;
const normMinusTitle = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function looksLikeMinusTrack(t) {
  return !!t && (MINUS_WORD_RE.test(t.title || '') || MINUS_WORD_RE.test(t.album || ''));
}
function artistsOverlap(a, b) {
  const na = normMinusTitle(a), nb = normMinusTitle(b);
  if (!na || !nb) return true;
  const words = (s) => s.split(' ').filter((x) => x.length > 1);
  const wa = words(na), wb = words(nb);
  return wa.some((x) => wb.includes(x));
}
function findAutoMinus(t) {
  const ot = normMinusTitle(t.title);
  if (!ot) return null;
  let best = null, bestScore = Infinity;
  for (const c of S.library.tracks || []) {
    if (c.id === t.id || !looksLikeMinusTrack(c)) continue;
    const ct = normMinusTitle(c.title);
    if (!ct || !(ct.includes(ot) || ot.includes(ct))) continue;
    if (!artistsOverlap(t.artist, c.artist)) continue;
    const dd = Math.abs((Number(c.duration) || 0) - (Number(t.duration) || 0));
    if (t.duration && c.duration && dd > Math.max(15, t.duration * 0.12)) continue;
    const score = dd + (ct.includes(ot) ? 0 : 5);
    if (score < bestScore) { best = c; bestScore = score; }
  }
  return best;
}
function resolveMinusFor(t) {
  if (!t) return null;
  if (t.instrumentalId) {
    const m = trackById(t.instrumentalId);
    if (m && m.id !== t.id) return m;
  }
  if (t.instrumentalAuto === false) return null;
  return findAutoMinus(t);
}
function audioTrackFor(t) {
  if (!t) return null;
  if (S.karaoke && S.karaoke.on) {
    const m = resolveMinusFor(t);
    if (m) return m;
  }
  return t;
}
function currentAudioTrackId() {
  const t = P.currentId ? trackById(P.currentId) : null;
  const a = audioTrackFor(t);
  return a ? a.id : '';
}

/** Перезагружает источник под текущий режим (караоке/оригинал), сохраняя позицию и play/pause. */
function reloadAudioSourcePreserveTime() {
  const t = P.currentId ? trackById(P.currentId) : null;
  if (!t) return;
  const target = audioTrackFor(t);
  const src = trackSrc(target);
  const cur = audio.currentTime || 0;
  const playing = !audio.paused && !audio.ended;
  if (audio.dataset.src === src && audio.getAttribute('src')) {
    // источник уже тот же (например, минуса у трека нет) — ничего не перезагружаем
    return;
  }
  audio.dataset.src = src;
  audio.src = src;
  audio.load();
  try { audio.currentTime = Math.min(cur, Number(target.duration) || cur); } catch { /* ignore */ }
  if (playing) audio.play().catch(() => { /* ошибка придёт в error */ });
  updatePlayerUI();
}
const SRC_LABEL = { youtube: 'YouTube', yandex: 'Яндекс', local: 'диск' };
function srcTag(source) {
  const s = source || 'local';
  if (s === 'local') return '';
  return `<span class="src-tag ${s === 'youtube' ? 'yt' : 'yx'}">${SRC_LABEL[s] || esc(s)}</span>`;
}

// ---------- фильтрация и группировка ----------
function matchesQuery(t, terms) {
  if (!terms.length) return true;
  const hay = `${t.title} ${t.artist} ${t.artists ? t.artists.join(' ') : ''} ${t.album || ''} ${t.genre || ''} ${t.year || ''}`.toLowerCase();
  if (terms.every((w) => hay.includes(w))) return true;
  return !!(S.lyricsSearch && S.lyricsSearch.query === S.query.trim() && S.lyricsSearch.ids && S.lyricsSearch.ids.has(t.id));
}
function getTerms() { return S.query.trim().toLowerCase().split(/\s+/).filter(Boolean); }
let lyricsSearchTimer = 0, lyricsSearchSeq = 0;
function normLyricSearch(s) {
  return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
async function localLyricsSearchIds(terms) {
  try {
    const db = await lyricsLocal.open();
    const rows = await new Promise((resolve, reject) => {
      const q = db.transaction('texts', 'readonly').objectStore('texts').getAll();
      q.onsuccess = () => resolve(q.result || []);
      q.onerror = () => reject(q.error || new Error('IndexedDB error'));
    });
    return new Set(rows.filter((r) => { const hay = normLyricSearch(r.text); return terms.every((w) => hay.includes(w)); }).map((r) => r.trackId));
  } catch { return new Set(); }
}
/** Поиск по словам в текстах: сервер ищет по сохранённым LRC (и метаданным), телефон без ПК — по IndexedDB. */
function queueLyricsSearch() {
  clearTimeout(lyricsSearchTimer);
  const q = String(S.query || '').trim();
  const seq = ++lyricsSearchSeq;
  if (!q) { S.lyricsSearch = { query: '', ids: new Set() }; return; }
  lyricsSearchTimer = setTimeout(async () => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    let ids;
    try {
      if (IS_ANDROID && !String(S.android.serverUrl || '').trim()) ids = await localLyricsSearchIds(terms);
      else {
        const path = '/api/search/lyrics?q=' + encodeURIComponent(q);
        const r = IS_ANDROID ? await androidFetch(path, { timeout: 12000 }) : await api(path, { timeout: 12000 });
        ids = new Set(r.ids || []);
      }
    } catch { ids = new Set(); }
    if (seq !== lyricsSearchSeq || String(S.query || '').trim() !== q) return;
    S.lyricsSearch = { query: q, ids };
    renderView();
  }, 300);
}
function sortTracks(list) {
  const arr = [...list];
  const by = S.sort;
  if (by === 'title') arr.sort((a, b) => a.title.localeCompare(b.title, 'ru'));
  else if (by === 'artist') arr.sort((a, b) => a.artist.localeCompare(b.artist, 'ru') || (a.album || '').localeCompare(b.album || '', 'ru') || ((a.trackNo || 0) - (b.trackNo || 0)) || a.title.localeCompare(b.title, 'ru'));
  else if (by === 'album') arr.sort((a, b) => (a.album || 'яяя').localeCompare(b.album || 'яяя', 'ru') || ((a.trackNo || 0) - (b.trackNo || 0)) || a.title.localeCompare(b.title, 'ru'));
  else if (by === 'duration') arr.sort((a, b) => (b.duration || 0) - (a.duration || 0));
  else arr.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  return arr;
}
const albumKey = (t) => `${t.artist || ''}||${t.album || ''}`;
const albumLabel = (t) => t.album || 'Без альбома';

// ============================================================ рендер: каркас
function playlistIconHtml(pl, size = 15) { return pl && pl.icon ? `<span class="pl-emoji" aria-hidden="true">${esc(pl.icon)}</span>` : icon('list', size); }
function renderNav() {
  const count = S.library.tracks.length;
  const items = [
    { id: 'tracks', label: 'Медиатека', icon: 'library', badge: count || '' },
  ];
  if (!IS_ANDROID || IS_TV) items.push({ id: 'yandex', label: 'Яндекс и волна', icon: 'wave' });
  items.push(
    { id: 'favorites', label: 'Избранное', icon: 'heart' },
    { id: 'playlists', label: 'Плейлисты', icon: 'list' },
    { id: 'artists', label: 'Артисты', icon: 'users' },
    { id: 'albums', label: 'Альбомы', icon: 'disc' },
  );
  if (!IS_ANDROID || IS_TV) items.push({ id: 'game', label: 'Игровая', icon: 'game' });
  if (!IS_ANDROID || IS_TV) items.push({ id: 'downloads', label: 'Загрузки', icon: 'download', badge: (S.jobs.filter((j) => ['queued', 'resolving', 'downloading', 'tagging'].includes(j.status)).length) || '' });
  else items.push({ id: 'downloads', label: 'Скачать с YouTube', icon: 'download', badge: ((S.android.remoteJobs || []).filter((j) => ['queued', 'resolving', 'downloading', 'tagging'].includes(j.status)).length) || '' });
  items.push({ id: 'stats', label: 'Статистика', icon: 'stats' });
  items.push({ id: 'sync', label: 'Синхронизация', icon: 'sync' });
  items.push({ id: 'settings', label: 'Настройки', icon: 'settings' });
  if (IS_TV) { const keep = new Set(['tracks', 'playlists', 'favorites', 'sync', 'settings']); items.splice(0, items.length, ...items.filter((it) => keep.has(it.id))); }
  const activeParent = { artist: 'artists', album: 'albums', playlist: 'playlists', lyricsManager: 'settings', yartist: 'yandex', yalbum: 'yandex', yplaylist: 'yandex', ysimilar: 'yandex' }[S.view] ?? S.view;
  $('#nav').innerHTML = items.map((it) => `<button class="nav-item ${activeParent === it.id ? 'active' : ''}" data-action="nav" data-view="${it.id}" type="button" title="${esc(it.label)}" aria-label="${esc(it.label)}">${icon(it.icon, 19)}<span>${it.label}</span>${it.badge ? `<span class="nav-badge">${it.badge}</span>` : ''}</button>`).join('');
  // плейлисты в сайдбаре
  const pls = S.library.playlists || [];
  $('#sidePlaylists').innerHTML = pls.length
    ? pls.map((p) => `<button class="side-pl ${S.view === 'playlist' && S.detail === p.id ? 'active' : ''}" data-action="go-playlist" data-id="${esc(p.id)}" type="button">${playlistIconHtml(p, 15)}<span>${esc(p.name)}</span></button>`).join('')
    : `<div class="side-empty">Пока пусто. Создайте плейлист — в него можно собирать треки из медиатеки.</div>`;
  $('#brandSub').textContent = IS_TV ? 'на телевизоре' : (IS_ANDROID ? 'на телефоне' : (S.state?.deviceName || 'музыка на диске'));
}

function renderSideSync() {
  // Блок «Синхронизация по Wi-Fi» в сайдбаре скрыт: адрес, статистика и инструкция и так есть
  // в разделе «Синхронизация» (и в настройках). Оставляем только саму навигацию.
  const foot = document.querySelector('.side-foot');
  if (foot) foot.style.display = 'none';
}

function renderTopbar() {
  const st = S.state;
  syncStyleButton();
  $('#rescanBtn').innerHTML = (st?.scanning ? '<span class="spinner"></span>' : icon('sync', 17)) + '<span class="btn-label">Обновить</span>';
  $('#rescanBtn').disabled = !!st?.scanning;
  const dl = $('#topDownloadBtn');
  dl.innerHTML = icon('download', 18) + 'Скачать';
  dl.classList.toggle('hidden', IS_ANDROID);
  const hasText = !!S.query;
  $('.search-wrap').classList.toggle('has-text', hasText);
  $('#searchInput').placeholder = IS_ANDROID ? 'Поиск по названию, исполнителю или тексту…' : 'Поиск: трек, артист, альбом или слово из текста…';
}

function renderAll() {
  renderNav();
  renderSideSync();
  renderTopbar();
  renderView();
  updatePlayerUI();
  renderQueue();
  renderMobileTabs();
}

function setView(view, detail = null) {
  if (view === 'wave') { view = 'yandex'; detail = null; }
  if (S.view === view && S.detail === detail) return;
  if (IS_TV && view !== S.view) S.tvLimit = 60;
  S.view = view; S.detail = detail;
  document.body.classList.toggle('stage-open', view === 'stage');
  if (view !== 'stage') { clearTimeout(stageIdleTimer); document.body.classList.remove('stage-idle'); }
  if (view === 'settings' && !IS_ANDROID) { S.draftRoots = [...(S.state?.roots || [])]; refreshYandexStatus(); }
  closeSidebar();
  renderNav(); renderSideSync(); renderTopbar();
  $('#view').scrollTop = 0;
  renderView();
  if (IS_TV) setTimeout(tvEnsureFocus, 80);
  if (view === 'downloads') { if (IS_ANDROID) pollRemoteJobs(); else pollDownloads(); }
  if (view === 'stats') loadStats();
  if (view === 'sync' && IS_ANDROID) { updateSyncProgressUI(); refreshAndroidApkInfo(); }
  if (view === 'game') refreshGame().then(() => { if (S.view === 'game') renderView(); });
  if (view === 'yandex') loadYandexLibrary().catch(() => {});
  if (view === 'yplaylist') loadYandexPlaylist(detail).catch(() => {});
  if (view === 'yartist') loadYandexArtist(detail).catch(() => {});
  if (view === 'yalbum') loadYandexAlbum(detail).catch(() => {});
  if (view === 'ysimilar') loadYandexSimilar(detail).catch(() => {});
  updateAndroidSystemBars();
}
function openSidebar() { document.body.classList.add('sidebar-open'); $('#overlay').classList.add('show'); if (typeof renderMobileTabs === 'function') renderMobileTabs(); }
function closeSidebar() { document.body.classList.remove('sidebar-open'); $('#overlay').classList.remove('show'); if (typeof renderMobileTabs === 'function') renderMobileTabs(); }
/** Нижнее мобильное меню в стиле Яндекс Музыки: 4 иконки, без подписей. */
function renderMobileTabs() {
  const el = document.getElementById('mobileTabs'); if (!el) return;
  const items = [
    { key: 'home', icon: 'music', label: 'Главная', action: 'nav', view: 'home', active: S.view === 'home' },
    { key: 'games', icon: 'game', label: 'Игры', action: 'nav', view: 'game', active: S.view === 'game' },
    { key: 'yandex', icon: 'wave', label: 'Яндекс Музыка и Моя волна', action: 'nav', view: 'yandex', active: ['yandex', 'wave', 'yplaylist', 'yartist', 'yalbum', 'ysimilar'].includes(S.view) },
    { key: 'library', icon: 'library', label: 'Медиатека', action: 'nav', view: 'tracks', active: ['tracks', 'artists', 'artist', 'albums', 'album', 'playlists', 'playlist'].includes(S.view) },
  ];
  el.innerHTML = items.map((it) => `<button class="mtab ${it.active ? 'active' : ''}" data-action="${it.action}" ${it.view ? `data-view="${it.view}"` : ''} type="button" aria-label="${it.label}" title="${it.label}">${icon(it.icon, 25)}</button>`).join('');
}

// ============================================================ рендер: виды
function isWaveView() { return ['wave', 'yandex'].includes(S.view); }
function emptyState(title, text, actions = '') {
  return `<div class="empty">${icon('music', 34)}<div class="big">${esc(title)}</div><div>${text}</div>${actions ? `<div class="empty-actions">${actions}</div>` : ''}</div>`;
}

function trackRow(t, i, opts = {}) {
  const cur = S.player.currentId === t.id;
  const inPlaylist = opts.playlistId || '';
  return `<div class="track-row ${cur ? 'playing' : ''} ${t.favorite ? 'is-fav' : ''}" data-action="play-track" data-id="${t.id}">
    <div class="track-num">${cur && S.player.playing ? icon('volume', 15) : (i + 1)}</div>
    <div class="track-main">${coverHtml(t.cover, '', 42, t.id)}<div class="track-texts"><div class="t-title">${esc(t.title)}</div><div class="t-artist">${esc(t.artist)}${srcTag(t.source)}</div></div></div>
    <div class="t-album">${esc(t.album || '—')}</div>
    <button class="icon-btn fav-btn ${t.favorite ? 'on' : ''}" data-action="toggle-fav" data-id="${t.id}" type="button" title="${t.favorite ? 'Убрать из избранного' : 'В избранное'}" aria-label="В избранное">${icon(t.favorite ? 'heartFilled' : 'heart', 17)}</button>
    <div class="t-dur">${fmtTime(t.duration)}</div>
    <button class="icon-btn t-more" data-action="track-menu" data-id="${t.id}" ${inPlaylist ? `data-playlist="${esc(inPlaylist)}"` : ''} type="button" title="Ещё" aria-label="Ещё">${icon('more', 18)}</button>
  </div>`;
}
function tracksTable(list, opts = {}) {
  if (!list.length) return '';
  return `<div class="tracks"><div class="track-head"><div>#</div><div>Трек</div><div>Альбом</div><div></div><div style="text-align:right">Время</div><div></div></div>${list.map((t, i) => trackRow(t, i, opts)).join('')}</div>`;
}
function toolbarSort() {
  const opts = [['added', 'Сначала новые'], ['title', 'По названию'], ['artist', 'По артисту'], ['album', 'По альбому'], ['duration', 'По длительности']];
  return `<div class="toolbar"><span class="label">Сортировка:</span><select class="input" id="sortSelect" aria-label="Сортировка">${opts.map(([v, l]) => `<option value="${v}" ${S.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
}

/** Мобильная «Главная» — полноэкранный плеер в духе «Моей волны» Яндекс Музыки. */
function viewHome() {
  const t = P.currentId ? trackById(P.currentId) : null;
  const favOn = t ? (t.wave ? !!t.waveLiked : !!t.favorite) : false;
  const smCoverInner = t ? (coverSrc(t.cover) ? `<img src="${esc(coverSrc(t.cover))}" alt="">` : `<span class="ph">${icon('music', 54)}</span>`) : `<span class="ph">${icon('music', 54)}</span>`;
  return `<div class="home-screen" id="homeScreen">
    <canvas id="stageEq" class="stage-eq" aria-hidden="true"></canvas>
    <div class="stage-vignette" aria-hidden="true"></div>
    <div class="home-top">
      <button class="home-logo" data-action="mobile-menu" type="button" title="Меню" aria-label="Меню"><img src="${themeLogoFile()}" alt=""></button>
      <div class="home-context-pill"><span>${esc(playbackContextLabel())}</span></div>
      <div class="home-top-actions">
        <button class="home-search-btn" data-action="mobile-search" type="button" aria-label="Поиск">${icon('search', 22)}</button>
      </div>
    </div>
    <div class="hm-body">
      <div class="hm-song" id="hmSong">
        <div class="sm-artist" id="smArtist">${t ? esc(t.title) : 'Spectra Music'}</div>
        ${t ? `<div class="sm-cover cover" id="smCover" data-action="open-now-playing" data-tid="${esc(t.id)}" style="--h:${hashHue(t.id)}">${smCoverInner}</div>` : `<div class="sm-cover cover home-no-cover"><span class="ph">${icon('music', 54)}</span></div>`}
        <div class="sm-controls">
          <button class="sm-play" id="smPlay" data-action="stage-play" type="button" title="Играть / пауза" aria-label="Играть">${icon(P.playing ? 'pause' : 'play', 28)}</button>
          <div class="sm-title-pill"><span id="smTitle" class="clickable-artist" data-action="go-artist" data-name="${t ? esc(t.artist || '') : ''}" role="button" tabindex="0" title="Открыть карточку артиста">${t ? esc(t.artist || 'Spectra Music') : 'Ничего не играет'}</span></div>
          <button class="sm-fav ${favOn ? 'on' : ''}" id="smFav" data-action="stage-fav" type="button" title="${t ? (t.wave ? (favOn ? 'Убрать лайк в волне' : 'Нравится в волне') : (favOn ? 'Убрать из избранного' : 'В избранное')) : 'В избранное'}" aria-label="В избранное" style="${t ? '' : 'display:none'}">${icon(favOn ? 'heartFilled' : 'heart', 22)}</button>
        </div>
      </div>
      ${t ? `<div class="home-sound-row"><button class="home-sleep-btn wave-home-btn" data-action="home-wave" type="button" title="Включить «Мою волну»" ${S.wave.loading ? 'disabled' : ''}>${icon('wave', 14)}<span>${S.wave.loading ? 'волна…' : 'волна'}</span></button><button class="home-sleep-btn ${S.sleep && S.sleep.active ? 'on' : ''}" data-action="sleep-timer-open" type="button" title="Таймер сна">${icon('clock', 14)}<span id="homeSleepText">${(S.sleep && S.sleep.active) ? (fmtSleepClock(Math.max(0, Math.ceil((S.sleep.endsAt - Date.now()) / 1000)))) : 'таймер сна'}</span></button><button class="home-sleep-btn home-rain-btn ${S.rain.enabled ? 'on' : ''}" data-action="rain-toggle" type="button" title="Эмбиент: нажмите — включить, зажмите — выбрать" aria-label="Эмбиент">${icon('rain', 14)}<span>эмбиент</span></button>${!(t && t.wave) ? `<button class="home-sleep-btn home-lyrics-btn" data-action="lyrics-open" type="button" title="Текст песни">${icon('lyrics', 14)}<span>текст</span></button>` : ''}</div>` : ''}
    </div>
  </div>`;
}

// ============================================================ «Моя волна» (настоящая rotor-сессия Яндекса)
function phoneWaveCapable() {
  return IS_ANDROID && !!NATIVE && typeof NATIVE.setYandexToken === 'function' && typeof NATIVE.getYandexToken === 'function' && typeof NATIVE.yandexAudioUrl === 'function';
}
function yandexPhoneToken() {
  try { return localStorage.getItem(YANDEX_PHONE_TOKEN_KEY) || ''; } catch { return ''; }
}
function saveYandexPhoneToken(token) {
  const t = String(token || '').trim();
  if (!t) return;
  try { localStorage.setItem(YANDEX_PHONE_TOKEN_KEY, t); } catch { /* ignore */ }
  try { NATIVE.setYandexToken(t); } catch { /* ignore */ }
}
function clearYandexPhoneToken() {
  try { localStorage.removeItem(YANDEX_PHONE_TOKEN_KEY); } catch { /* ignore */ }
  try { if (typeof NATIVE.clearYandexToken === 'function') NATIVE.clearYandexToken(); else NATIVE.setYandexToken(''); } catch { /* ignore */ }
}
function phoneB64(text) {
  try { return btoa(unescape(encodeURIComponent(String(text)))); } catch { return ''; }
}
/** Запрос к api.music.yandex.net через нативный same-origin прокси Android-приложения. */
async function phoneYandexApi(pathname, opts = {}) {
  const token = yandexPhoneToken();
  if (!token) { const e = new Error('Яндекс Музыка не подключена на телефоне'); e.code = 'NO_TOKEN'; e.status = 401; throw e; }
  try { NATIVE.setYandexToken(token); } catch { /* ignore */ }
  const method = opts.method || 'GET';
  const qs = new URLSearchParams();
  qs.set('path', pathname); qs.set('method', method);
  if (opts.body !== undefined) qs.set('body', phoneB64(JSON.stringify(opts.body)));
  let res;
  try { res = await fetch('/_yandex/api?' + qs.toString()); }
  catch { const e = new Error('Нет связи с Яндекс Музыкой'); e.code = 'NETWORK'; throw e; }
  let data = {}; const text = await res.text();
  try { data = JSON.parse(text); } catch { /* not json */ }
  if (!res.ok || (data && data.error && !data.result)) {
    const rawErr = data && data.error;
    const msg = rawErr && typeof rawErr === 'object'
      ? (rawErr.message || rawErr.error || '')
      : (rawErr || (data && (data.message || data.error_description)) || '');
    const e = new Error(msg || ('Яндекс Музыка: HTTP ' + res.status));
    e.status = res.status; e.code = (data && data.code) || (typeof rawErr === 'string' ? rawErr : 'YANDEX_ERROR');
    throw e;
  }
  return data;
}
function coverFromYandexUri(uri) {
  if (!uri) return null;
  let s = String(uri);
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  return s.replace('%%', '200x200');
}
/** sequence rotor-сессии → поля, которые понимает наш плеер. */
function mapPhoneRotorTracks(sequence) {
  const out = [];
  for (const item of Array.isArray(sequence) ? sequence : []) {
    if (!item || item.type !== 'track' || !item.track) continue;
    const t = item.track;
    const yid = String(t.id ?? t.realId ?? '');
    if (!yid || t.available === false) continue;
    const artists = (Array.isArray(t.artists) ? t.artists : []).map((a) => a && a.name).filter(Boolean);
    const album = (Array.isArray(t.albums) && t.albums[0]) || {};
    const key = album.id != null ? `${yid}:${album.id}` : yid;
    out.push({
      yandexId: yid, yandexKey: key, title: t.title || 'Без названия',
      artist: artists.join(', ') || 'Неизвестный исполнитель', artists,
      album: album.title || '', albumId: album.id ?? null,
      duration: Math.round((Number(t.durationMs) || 0) / 1000),
      cover: coverFromYandexUri(t.coverUri || album.coverUri),
      available: t.available !== false, explicit: !!t.explicit,
      sourceUrl: album.id ? `https://music.yandex.ru/album/${album.id}/track/${t.id}` : `https://music.yandex.ru/track/${t.id}`,
      liked: !!(item.liked || t.liked || t.userInfo?.liked),
    });
  }
  return out;
}
async function phoneWaveStart(seeds = ['user:onyourwave']) {
  const useSeeds = Array.isArray(seeds) && seeds.length ? seeds.map(String).slice(0, 3) : ['user:onyourwave'];
  const data = await phoneYandexApi('/rotor/session/new', { method: 'POST', body: {
    seeds: useSeeds, includeTracksInResponse: true, includeWaveModel: false, interactive: false, allowExplicit: true,
  } });
  const res = (data && data.result) || {};
  if (!res.radioSessionId) throw new Error('Яндекс не вернул сессию «Моей волны»');
  const batchId = res.batchId ? String(res.batchId) : '';
  const tracks = mapPhoneRotorTracks(res.sequence);
  try {
    await phoneYandexApi('/rotor/session/' + encodeURIComponent(String(res.radioSessionId)) + '/feedback', {
      method: 'POST', body: { event: { type: 'radioStarted', timestamp: new Date().toISOString() }, batchId },
    });
  } catch (e) { console.warn('phone wave radioStarted', e); }
  return { sessionId: String(res.radioSessionId), batchId, tracks, terminated: !!res.terminated };
}
async function phoneWaveNext(sessionId, queue) {
  const data = await phoneYandexApi('/rotor/session/' + encodeURIComponent(sessionId) + '/tracks', {
    method: 'POST', body: { queue: Array.from(queue || []).map(String) },
  });
  const res = (data && data.result) || {};
  if (res.unknownSession) { const e = new Error('Сессия «Моей волны» устарела — нажмите «Новая волна».'); e.code = 'WAVE_EXPIRED'; e.status = 410; throw e; }
  return { batchId: res.batchId ? String(res.batchId) : '', tracks: mapPhoneRotorTracks(res.sequence), terminated: !!res.terminated };
}
function phoneYandexFeedback(t, type, opts = {}) {
  const event = { type, timestamp: new Date().toISOString(), trackId: String(t.yandexId) };
  if (['trackFinished', 'skip', 'dislike'].includes(type)) event.totalPlayedSeconds = Math.max(0, Math.round(Number(opts.seconds) || 0));
  const body = { event };
  const batchId = opts.batchId || t.waveBatch;
  if (batchId) body.batchId = batchId;
  return phoneYandexApi('/rotor/session/' + encodeURIComponent(t.waveSession) + '/feedback', { method: 'POST', body });
}
function phoneYandexLoginHtml() {
  const st = S.phoneLogin || {};
  const active = !!st.active;
  return `<div class="phone-login-sheet">
    <div class="phone-login-head"><div><div class="style-picker-kicker">${icon('user', 15)}<span>Яндекс Музыка</span></div><h3>Вход на телефоне</h3></div><button class="icon-btn style-picker-close" data-action="modal-close" type="button" aria-label="Закрыть">${icon('x', 20)}</button></div>
    <p class="phone-login-lead">Откройте страницу Яндекса и введите код. После подтверждения «Моя волна» будет работать на телефоне сама, без компьютера.</p>
    ${st.error ? `<div class="notice error">${icon('info', 18)}<div>${esc(st.error)}</div></div>` : ''}
    ${st.userCode ? `<div class="phone-login-code"><div class="phone-login-code-label">Код для входа</div><div class="code-big" id="phoneYandexCode">${esc(st.userCode)}</div><div class="hint">${esc(String(st.verificationUrl || 'https://id.yandex.ru/device').replace(/^https?:\/\//, ''))}</div></div>` : ''}
    <div class="phone-login-actions">
      ${active ? `<button class="primary-btn" data-action="phone-yandex-open" type="button">${icon('external', 17)}<span>Открыть страницу Яндекса</span></button>` : ''}
      <button class="ghost-btn" data-action="${active ? 'modal-close' : 'phone-yandex-login'}" type="button">${active ? 'Отмена' : 'Повторить'}</button>
    </div>
    ${active ? `<div class="status-line phone-login-status"><span class="spinner"></span><span id="phoneYandexStatus">${esc(st.status || 'Ждём подтверждения…')}</span></div>` : ''}
  </div>`;
}
function schedulePhoneYandexPoll(delay) {
  const st = S.phoneLogin; if (!st || !st.active) return;
  if (st.timer) clearTimeout(st.timer);
  st.timer = setTimeout(phoneYandexLoginPoll, delay);
}
async function phoneYandexLoginStart() {
  if (!IS_ANDROID || !phoneWaveCapable()) { toast('Вход в Яндекс на телефоне доступен только в Android-приложении', 'error'); return; }
  if (S.phoneLogin && S.phoneLogin.active) { S.modal = { type: 'phone-yandex-login' }; openModal(phoneYandexLoginHtml()); return; }
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let did = ''; for (let i = 0; i < 10; i++) did += chars[Math.floor(Math.random() * chars.length)];
  try {
    const res = await fetch('https://oauth.yandex.ru/device/code', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: '23cabbbdc6cd418abb4b39c32c41195d', device_id: did, device_name: 'Spectra Music Android' }).toString(),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.device_code) throw new Error(j.error_description || j.error || ('HTTP ' + res.status));
    S.phoneLogin = {
      active: true, deviceCode: j.device_code, userCode: j.user_code,
      verificationUrl: j.verification_url || j.verification_uri || 'https://id.yandex.ru/device',
      expiresAt: Date.now() + (Number(j.expires_in) || 600) * 1000, interval: Number(j.interval) || 5,
      status: 'Ждём подтверждения…', error: '', timer: 0,
    };
    S.modal = { type: 'phone-yandex-login' };
    openModal(phoneYandexLoginHtml());
    schedulePhoneYandexPoll(1000);
  } catch (e) {
    toast('Не удалось начать вход: ' + (e.message || e), 'error');
  }
}
async function phoneYandexLoginPoll() {
  const st = S.phoneLogin; if (!st || !st.active) return;
  st.timer = 0;
  if (Date.now() > st.expiresAt) {
    st.active = false; st.error = 'Код истёк. Нажмите «Повторить», чтобы получить новый.';
    if (S.modal && S.modal.type === 'phone-yandex-login') openModal(phoneYandexLoginHtml());
    return;
  }
  try {
    const res = await fetch('https://oauth.yandex.ru/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'device_code', code: st.deviceCode,
        client_id: '23cabbbdc6cd418abb4b39c32c41195d', client_secret: '53bc75238f0c4d08a118e51fe9203300',
      }).toString(),
    });
    const j = await res.json().catch(() => ({}));
    if (S.phoneLogin !== st || !st.active) return;
    if (res.ok && j.access_token) {
      saveYandexPhoneToken(j.access_token);
      st.active = false;
      if (st.timer) { clearTimeout(st.timer); st.timer = 0; }
      closeModal();
      toast('Яндекс Музыка подключена на телефоне', 'ok');
      if (isWaveView()) { renderView(); startWave(); }
      else if (S.view === 'home') { renderView(); startWave({ fromHome: true }); }
      return;
    }
    const code = String(j.error || '');
    if (code === 'authorization_pending' || code === 'slow_down') {
      if (code === 'slow_down') st.interval = Math.min(20, Math.max(st.interval || 5, 5) + 2);
      const el = document.getElementById('phoneYandexStatus'); if (el) el.textContent = 'Ждём подтверждения…';
      schedulePhoneYandexPoll(Math.max(2000, st.interval * 1000));
      return;
    }
    st.active = false; st.error = j.error_description || code || 'Не удалось войти';
    if (S.modal && S.modal.type === 'phone-yandex-login') openModal(phoneYandexLoginHtml());
  } catch (e) {
    if (S.phoneLogin === st && st.active) schedulePhoneYandexPoll(5000);
  }
}
function waveAvailable() {
  if (!IS_ANDROID) return true;
  if (phoneWaveCapable() && yandexPhoneToken()) return true;
  return !!String((S.android && S.android.serverUrl) || '').trim();
}
function waveReset() {
  const w = S.wave;
  w.startSeq = (w.startSeq || 0) + 1;
  w.active = false; w.loading = false; w.loadingMore = false; w.error = '';
  w.sessionId = ''; w.batchId = ''; w.tracks = []; w.byId = new Map();
  w.seenKeys = new Set(); w.backend = ''; w.terminated = false; w.play = null; w.fetchPromise = null;
  w.seedLabel = ''; w.seeds = [];
}
function waveUiSig() {
  const w = S.wave;
  return [w.active ? 1 : 0, w.loading ? 1 : 0, w.loadingMore ? 1 : 0, w.tracks.length, w.error || '', w.terminated ? 1 : 0, P.currentId || '', P.playing ? 1 : 0].join('|');
}
function waveKeyOf(raw) {
  return String(raw.yandexKey || raw.waveKey || (raw.albumId != null ? `${raw.yandexId}:${raw.albumId}` : raw.yandexId));
}
function waveTrackId(sessionId, key) { return 'wave:' + sessionId + ':' + key; }
function normalizeWaveTrack(raw, sessionId, batchId) {
  const key = waveKeyOf(raw);
  return {
    ...raw, id: waveTrackId(sessionId, key), yandexKey: key, waveKey: key,
    source: 'yandex', ext: '', wave: true, waveSession: sessionId,
    waveBatch: String(batchId || raw.waveBatch || ''), waveLiked: !!raw.liked, waveDisliked: false,
    wavePhone: S.wave.backend === 'phone',
  };
}
function registerWaveTracks(rawTracks, sessionId, batchId) {
  const added = [];
  for (const raw of Array.isArray(rawTracks) ? rawTracks : []) {
    if (!raw || !raw.yandexId) continue;
    const key = waveKeyOf(raw);
    S.wave.seenKeys.add(key);
    const id = waveTrackId(sessionId, key);
    if (S.wave.byId.has(id)) continue;
    const t = normalizeWaveTrack(raw, sessionId, batchId);
    S.wave.byId.set(id, t);
    S.wave.tracks.push(t);
    added.push(t);
  }
  return added;
}
function waveSendFeedback(t, type, opts = {}) {
  if (!t || !t.wave || !t.waveSession) return Promise.resolve(null);
  const body = { sessionId: t.waveSession, key: t.waveKey || t.yandexKey, batchId: opts.batchId || t.waveBatch || '', type };
  if (opts.seconds !== undefined) body.seconds = Math.max(0, Number(opts.seconds) || 0);
  const prev = S.wave.feedbackChain || Promise.resolve();
  const send = t.wavePhone
    ? () => phoneYandexFeedback(t, type, opts)
    : () => api('/api/wave/feedback', { method: 'POST', body, timeout: 15000 });
  const next = prev.catch(() => {}).then(send);
  S.wave.feedbackChain = next.catch(() => {});
  return next.catch((e) => { console.warn('wave feedback', e); return null; });
}
function waveFinalizeTrack(t, reason = 'skip') {
  if (!t || !t.wave) return;
  const p = S.wave.play;
  if (!p || p.id !== t.id || p.finalized) return;
  p.finalized = true;
  if (!p.started) return;
  if (reason === 'finished') {
    waveSendFeedback(t, 'trackFinished', { seconds: Math.round(audio.duration || t.duration || 0), batchId: p.batchId });
  } else {
    waveSendFeedback(t, 'skip', { seconds: Math.max(0, audio.currentTime || 0), batchId: p.batchId });
  }
}
function waveOnAudioPlay() {
  const t = P.currentId ? trackById(P.currentId) : null;
  const p = S.wave.play;
  if (!t || !t.wave || !p || p.id !== t.id || !S.wave.active || t.waveSession !== S.wave.sessionId || p.started) return;
  p.started = true;
  waveSendFeedback(t, 'trackStarted', { batchId: p.batchId });
  waveMaybePrefetch();
}
function waveMaybePrefetch() {
  const w = S.wave;
  if (!w.active || !w.sessionId || w.terminated || w.loadingMore) return;
  const cur = P.currentId ? trackById(P.currentId) : null;
  if (!cur || !cur.wave || cur.waveSession !== w.sessionId) return;
  if (P.queue.length - P.index <= 2) waveFetchMore();
}
async function waveFetchMore() {
  const w = S.wave;
  const sid = w.sessionId;
  if (!w.active || !sid || w.terminated) return false;
  if (w.loadingMore) return w.fetchPromise || false;
  w.loadingMore = true;
  if (isWaveView()) renderView();
  const job = (async () => {
    try {
      const r = w.backend === 'phone'
        ? await phoneWaveNext(sid, w.seenKeys)
        : await api('/api/wave/next', { method: 'POST', body: { sessionId: sid }, timeout: 45000 });
      if (!S.wave.active || S.wave.sessionId !== sid) return false;
      const batchId = String(r.batchId || w.batchId || '');
      const added = registerWaveTracks(r.tracks || [], sid, batchId);
      if (batchId) w.batchId = batchId;
      w.terminated = !!r.terminated;
      for (const t of added) if (!P.queue.includes(t.id)) P.queue.push(t.id);
      w.error = '';
      renderQueue();
      return added.length > 0;
    } catch (e) {
      if (S.wave.sessionId === sid) {
        if (IS_ANDROID) { try { logAndroidError('wave', 'next: ' + (e.message || e), { code: e.code || '', status: e.status || 0, backend: w.backend || '' }); } catch { /* ignore */ } }
        if (e.code === 'WAVE_EXPIRED' || e.status === 410) { w.terminated = true; w.error = 'Сессия «Моей волны» устарела — нажмите «Новая волна».'; }
        else w.error = e.message || 'Не удалось получить следующие треки';
        toast(w.error, 'error');
      }
      return false;
    }
  })();
  w.fetchPromise = job;
  try {
    return await job;
  } finally {
    if (S.wave === w && w.fetchPromise === job) {
      w.loadingMore = false;
      w.fetchPromise = null;
      if (isWaveView()) renderView();
    }
  }
}
async function startWave(opts = {}) {
  if (IS_ANDROID && phoneWaveCapable() && !yandexPhoneToken()) { toast('Сначала войдите в Яндекс Музыку на телефоне'); phoneYandexLoginStart(); return; }
  if (!waveAvailable()) { toast(IS_ANDROID ? 'Нужна связь с ПК — укажите адрес компьютера в Настройках' : '«Моя волна» сейчас недоступна', 'error'); return; }
  if (S.wave.loading) return;
  const fromHome = !!opts.fromHome && S.view === 'home';
  const prev = P.currentId ? trackById(P.currentId) : null;
  if (prev && prev.wave) waveFinalizeTrack(prev, 'skip');
  waveReset();
  const phone = IS_ANDROID && phoneWaveCapable() && !!yandexPhoneToken();
  S.wave.backend = phone ? 'phone' : 'pc';
  const seeds = Array.isArray(opts && opts.seeds) && opts.seeds.length ? opts.seeds.map(String).slice(0, 3) : ['user:onyourwave'];
  S.wave.seeds = seeds; S.wave.seedLabel = String((opts && opts.label) || '');
  const seq = S.wave.startSeq = (S.wave.startSeq || 0) + 1;
  S.wave.loading = true; S.wave.error = '';
  if (fromHome) renderView();
  else if (!isWaveView()) setView('wave'); else renderView();
  try {
    const r = phone
      ? await phoneWaveStart(seeds)
      : await api('/api/wave/start', { method: 'POST', body: { seeds }, timeout: 60000 });
    if (S.wave.startSeq !== seq) return;
    const sid = String(r.sessionId || '');
    if (!sid) throw new Error('Яндекс не вернул сессию волны');
    S.wave.sessionId = sid; S.wave.batchId = String(r.batchId || '');
    S.wave.terminated = !!r.terminated; S.wave.loading = false; S.wave.active = true;
    const tracks = registerWaveTracks(r.tracks || [], sid, S.wave.batchId);
    if (!tracks.length) throw new Error('Яндекс не вернул треки для волны — попробуйте ещё раз');
    P.shuffle = false; P.repeat = 'off'; P.history = []; P.shuffleFuture = []; P.queue = tracks.map((t) => t.id); P.index = 0;
    P.context = 'Моя волна';
    loadCurrent(true);
    if (isWaveView() || fromHome) renderView();
  } catch (e) {
    if (S.wave.startSeq !== seq) return;
    if (IS_ANDROID) { try { logAndroidError('wave', 'start: ' + (e.message || e), { code: e.code || '', status: e.status || 0, backend: S.wave.backend || '' }); } catch { /* ignore */ } }
    if (phone && (e.status === 401 || e.code === 'NO_TOKEN' || e.code === 'UNAUTHORIZED')) {
      clearYandexPhoneToken();
      S.wave.loading = false; S.wave.active = false; S.wave.error = '';
      toast('Яндекс Музыка отклонила вход — войдите заново', 'error');
      if (isWaveView()) renderView();
      return;
    }
    S.wave.loading = false; S.wave.active = false; S.wave.error = e.message || 'Не удалось запустить «Мою волну»';
    toast(S.wave.error, 'error');
    if (isWaveView() || fromHome || S.view === 'home') renderView();
  }
}
function waveReact(id, kind) {
  const t = trackById(id);
  if (!t || !t.wave || !S.wave.active) return;
  if (kind === 'like') {
    const next = !t.waveLiked;
    t.waveLiked = next; if (next) t.waveDisliked = false;
    waveSendFeedback(t, next ? 'like' : 'unlike');
    if (IS_ANDROID && next && phoneWaveCapable() && t.wavePhone) queueWaveLikeDownload(t);
    else if (IS_ANDROID && !next) removeQueuedWaveDownload(t);
  } else {
    const next = !t.waveDisliked;
    t.waveDisliked = next; if (next) t.waveLiked = false;
    if (next) {
      waveFinalizeTrack(t, 'skip');
      waveSendFeedback(t, 'dislike', { seconds: Math.max(0, audio.currentTime || 0) });
      toast('Поняли — волна предложит другое');
      if (isWaveView()) renderView();
      nextTrack(false).catch(() => {});
      return;
    }
    waveSendFeedback(t, 'undislike');
  }
  if (isWaveView()) renderView(); else updatePlayerUI();
}
function wavePlayTrack(id) {
  const t = trackById(id);
  if (!t || !t.wave || !S.wave.active) return;
  if (P.currentId === id) { togglePlay(); return; }
  const idx = P.queue.indexOf(id);
  if (idx < 0) return;
  P.index = idx; P.history = []; P.shuffleFuture = []; loadCurrent(true);
  if (isWaveView()) renderView();
}
function viewWave(showHead = true) {
  const w = S.wave;
  const head = showHead ? `<div class="page-head wave-head"><div class="ph-text"><div class="kicker">${w.seedLabel ? 'Яндекс Музыка · ' + esc(w.seedLabel) : 'Яндекс Музыка · персональная станция'}</div><h1>${w.seedLabel ? 'Волна по выбору' : 'Моя волна'}</h1><div class="page-sub">Бесконечная подборка по твоим вкусам. Лайки, пропуски и прослушивания меняют следующие треки.</div></div></div>` : '';
  if (IS_ANDROID && phoneWaveCapable() && !yandexPhoneToken()) {
    return `<div class="wave-page">${head}<div class="wave-hero wave-hero-idle"><div class="wave-big-ico">${icon('wave', 54)}</div><h2>Войдите в Яндекс Музыку</h2><div class="wave-lead">Телефон может запускать «Мою волну» сам, без компьютера. Войдите в свой аккаунт Яндекса по коду один раз — доступ останется на телефоне.</div><div class="wave-actions"><button class="primary-btn wave-start-btn" data-action="phone-yandex-login" type="button">${icon('user', 18)}<span>Войти в Яндекс</span></button></div><div class="wave-hint">Понадобится интернет. Часть треков может требовать Яндекс Плюс.</div></div></div>`;
  }
  if (!waveAvailable()) {
    return `<div class="wave-page">${head}<div class="wave-hero wave-hero-idle"><div class="wave-big-ico">${icon('wave', 54)}</div><h2>Нужна связь с компьютером</h2><div class="wave-lead">Настоящая «Моя волна» использует токен Яндекса, который хранится на ПК. Подключитесь к компьютеру по Wi-Fi — и волна заработает.</div><div class="wave-actions"><button class="primary-btn" data-action="nav" data-view="sync" type="button">${icon('sync', 17)}<span>К синхронизации</span></button><button class="ghost-btn" data-action="nav" data-view="settings" type="button">${icon('settings', 17)}<span>Настройки</span></button></div></div></div>`;
  }
  if (!IS_ANDROID && S.state && S.state.yandexConnected === false) {
    return `<div class="wave-page">${head}<div class="wave-hero wave-hero-idle"><div class="wave-big-ico">${icon('wave', 54)}</div><h2>Подключите Яндекс Музыку</h2><div class="wave-lead">«Моя волна» работает через твой аккаунт Яндекса. Войдите в Настройках — и можно будет слушать персональную волну прямо в Spectra Music.</div><div class="wave-actions"><button class="primary-btn" data-action="nav" data-view="settings" type="button">${icon('settings', 17)}<span>Открыть настройки</span></button></div></div></div>`;
  }
  if (w.loading) {
    return `<div class="wave-page">${head}<div class="wave-hero wave-hero-idle"><span class="spinner wave-spinner"></span><h2>Настраиваем волну…</h2><div class="wave-lead">Спрашиваем Яндекс Музыку, что тебе сейчас подходит.</div></div></div>`;
  }
  if (!w.active || !w.tracks.length) {
    return `<div class="wave-page">${head}${w.error ? `<div class="notice error wave-error">${icon('info', 18)}<div>${esc(w.error)}</div></div>` : ''}<div class="wave-hero wave-hero-idle"><div class="wave-big-ico">${icon('wave', 54)}</div><h2>${w.error ? 'Волна не запустилась' : 'Твоя персональная волна'}</h2><div class="wave-lead">${w.error ? 'Проверьте связь с Яндекс Музыкой и попробуйте ещё раз.' : 'Яндекс Музыка подберёт треки по твоим лайкам, истории и тому, что ты слушаешь прямо сейчас. Волна бесконечная — когда партия заканчивается, приходит следующая.'}</div><div class="wave-actions"><button class="primary-btn wave-start-btn" data-action="wave-start" type="button">${icon('wave', 19)}<span>Включить волну</span></button></div><div class="wave-hint">Нужна подключённая Яндекс Музыка. Часть треков может требовать Яндекс Плюс.</div></div></div>`;
  }
  const curRaw = P.currentId ? trackById(P.currentId) : null;
  const cur = curRaw && curRaw.wave && curRaw.waveSession === w.sessionId ? curRaw : w.tracks[0];
  const rows = w.tracks.map((t, i) => {
    const on = cur && cur.id === t.id;
    return `<button class="wave-row ${on ? 'playing' : ''}" data-action="wave-play" data-id="${esc(t.id)}" type="button" aria-label="${esc(t.title + ' — ' + t.artist)}">
      <span class="wave-row-num">${on ? (P.playing ? icon('volume', 15) : icon('play', 13)) : (i + 1)}</span>
      ${coverHtml(t.cover, 'wave-row-cover', 38, t.id)}
      <span class="wave-row-text"><b>${esc(t.title)}</b><small>${esc(t.artist)}${t.album ? ' · ' + esc(t.album) : ''}</small></span>
      <span class="wave-row-marks">${t.waveLiked ? `<span title="Нравится">${icon('heartFilled', 15)}</span>` : ''}${t.waveDisliked ? `<span class="wave-dislike" title="Не нравится">${icon('x', 15)}</span>` : ''}</span>
      <span class="wave-row-dur">${fmtTime(t.duration)}</span>
    </button>`;
  }).join('');
  const status = w.loadingMore
    ? `<span class="spinner"></span><span>Подбираем следующие треки…</span>`
    : w.error ? `<span class="wave-err">${esc(w.error)}</span>`
      : w.terminated ? `<span>Яндекс закончил эту волну. Нажмите «Новая волна», чтобы начать заново.</span>`
        : `<span>${icon('wave', 15)} Волна продолжится сама: Яндекс подберёт следующие треки по твоим лайкам и пропускам.</span>`;
  return `<div class="wave-page">${head}
    <div class="wave-hero wave-hero-live">
      <span class="wave-bgmark" aria-hidden="true">${icon('wave', 190)}</span>
      <div class="wave-now">
        ${coverHtml(cur.cover, 'wave-cover', 180, cur.id)}
        <div class="wave-now-text">
          <div class="wave-now-kicker">${icon('wave', 15)}<span>${P.playing ? 'Сейчас звучит' : 'На паузе'}</span></div>
          <h2 class="wave-now-title">${esc(cur.title)}</h2>
          <div class="wave-now-artist">${esc(cur.artist)}${cur.album ? ' · ' + esc(cur.album) : ''}</div>
          <div class="wave-actions">
            <button class="primary-btn wave-play-btn" data-action="wave-toggle" type="button">${icon(P.playing ? 'pause' : 'play', 19)}<span>${P.playing ? 'Пауза' : 'Слушать'}</span></button>
            <button class="ghost-btn" data-action="wave-next" type="button">${icon('next', 17)}<span>Следующий</span></button>
            <button class="wave-react ${cur.waveLiked ? 'on' : ''}" data-action="wave-like" data-id="${esc(cur.id)}" type="button" title="Нравится — учтём в волне" aria-pressed="${cur.waveLiked ? 'true' : 'false'}">${icon(cur.waveLiked ? 'heartFilled' : 'heart', 17)}<span>Нравится</span></button>
            <button class="wave-react wave-react-no ${cur.waveDisliked ? 'on' : ''}" data-action="wave-dislike" data-id="${esc(cur.id)}" type="button" title="Не нравится — Яндекс предложит другое" aria-pressed="${cur.waveDisliked ? 'true' : 'false'}">${icon('x', 17)}<span>Не нравится</span></button>
            <button class="ghost-btn wave-new-btn" data-action="wave-start" type="button">${icon('sync', 17)}<span>Новая волна</span></button>
          </div>
        </div>
      </div>
    </div>
    ${IS_ANDROID ? `<div id="waveDlWrap">${waveDownloadsHtml()}</div>` : ''}
    <div class="wave-list-section">
      <div class="wave-list-head"><h2>Волна</h2><span class="wave-list-count">${w.tracks.length} ${plural(w.tracks.length, 'трек', 'трека', 'треков')}${w.terminated ? '' : ' · продолжение подгрузится само'}</span></div>
      <div class="wave-list">${rows}</div>
      <div class="wave-status">${status}</div>
      ${w.error && !w.terminated ? `<div class="wave-retry-row"><button class="ghost-btn small-btn" data-action="wave-retry" type="button">${icon('sync', 15)}<span>Повторить</span></button></div>` : ''}
    </div>
  </div>`;
}

// ============================================================ Лайкнутые треки волны → загрузка в память телефона
let waveDlTimer = 0;
function waveDownloadLocalId(yandexId) {
  const hex = (Number(yandexId) || 0).toString(16).padStart(8, '0');
  return ('a7' + hex).slice(0, 32);
}
function waveDownloadItemFor(yandexId) {
  const id = String(yandexId ?? '');
  return (S.waveDownloads.items || []).find((x) => String(x.yandexId) === id) || null;
}
function saveWaveDownloads() {
  try { localStorage.setItem(WAVE_DL_KEY, JSON.stringify(S.waveDownloads.items || [])); } catch { /* ignore */ }
}
function loadWaveDownloads() {
  let arr = [];
  try { arr = JSON.parse(localStorage.getItem(WAVE_DL_KEY) || '[]'); } catch { arr = []; }
  if (!Array.isArray(arr)) arr = [];
  S.waveDownloads.items = arr.filter((x) => x && x.yandexId).map((x) => ({
    ...x, yandexId: String(x.yandexId), localId: x.localId || waveDownloadLocalId(x.yandexId),
    ext: 'm4a', status: ['queued', 'downloading', 'done', 'error'].includes(x.status) ? x.status : 'queued',
    progress: Number(x.progress) || 0, error: x.error || '', size: Number(x.size) || 0,
  }));
  let changed = false;
  for (const it of S.waveDownloads.items) {
    // Прерванные и ранее неудачные загрузки после перезапуска снова пробуем автоматически.
    if (it.status === 'downloading' || it.status === 'error') {
      it.status = 'queued'; it.progress = 0; it.error = ''; it.autoRetried = false; changed = true;
    }
  }
  if (changed) saveWaveDownloads();
}
function queueWaveLikeDownload(t) {
  if (!IS_ANDROID || !t || !t.wavePhone || !t.yandexId) return;
  const items = S.waveDownloads.items;
  let it = waveDownloadItemFor(t.yandexId);
  if (it) {
    if (it.status === 'done') { toast('Этот трек уже сохранён в памяти телефона', 'ok'); return; }
    if (it.status === 'downloading') { toast('Трек уже скачивается'); return; }
    it.status = 'queued'; it.error = ''; it.progress = 0; it.autoRetried = false;
    it.title = t.title || it.title; it.artist = t.artist || it.artist;
  } else {
    it = {
      localId: waveDownloadLocalId(t.yandexId), yandexId: String(t.yandexId),
      title: t.title || 'Без названия', artist: t.artist || '', album: t.album || '', albumId: t.albumId ?? null,
      cover: t.cover || null, duration: Number(t.duration) || 0, ext: 'm4a', status: 'queued', progress: 0,
      error: '', addedAt: Date.now(), completedAt: 0, size: 0,
    };
    items.push(it);
  }
  saveWaveDownloads();
  toast('Добавлено в очередь загрузки — скачаем, когда рядом будет ПК', 'ok');
  updateWaveDownloadsDom();
  scheduleWaveDownloads(400);
}
function removeQueuedWaveDownload(t) {
  if (!IS_ANDROID || !t || !t.yandexId) return;
  const items = S.waveDownloads.items;
  const i = items.findIndex((x) => String(x.yandexId) === String(t.yandexId) && (x.status === 'queued' || x.status === 'error'));
  if (i < 0) return;
  items.splice(i, 1);
  saveWaveDownloads();
  updateWaveDownloadsDom();
  toast('Убрано из очереди загрузки');
}
function waveDownloadedTracks() {
  if (!IS_ANDROID) return [];
  const local = (S.android && S.android.local && S.android.local.tracks) || {};
  return S.waveDownloads.items.filter((it) => it.status === 'done' && local[it.localId]).map((it) => ({
    id: it.localId, title: it.title || 'Без названия', artist: it.artist || '', artists: [it.artist || ''],
    album: it.album || '', albumId: it.albumId ?? null, duration: Number(it.duration) || 0, cover: it.cover || null,
    ext: local[it.localId] || 'm4a', source: 'yandex', yandexId: String(it.yandexId), favorite: true,
    waveDownloaded: true, waveLiked: true, addedAt: it.addedAt || 0,
  }));
}
function waveDownloadsHtml() {
  if (!IS_ANDROID) return '';
  const D = S.waveDownloads;
  const items = D.items || [];
  if (!items.length) return '';
  const done = items.filter((x) => x.status === 'done').length;
  const queued = items.filter((x) => x.status === 'queued').length;
  const downloading = items.filter((x) => x.status === 'downloading').length;
  const errors = items.filter((x) => x.status === 'error').length;
  const sum = [`сохранено ${done}`];
  if (downloading) sum.push(`скачивается ${downloading}`);
  if (queued) sum.push(`в очереди ${queued}`);
  if (errors) sum.push(`ошибок ${errors}`);
  const headStatus = D.running
    ? (D.pcOnline ? 'Скачиваем с Яндекса в память телефона…' : 'Ищем ПК…')
    : (queued ? (D.pcOnline ? 'Ждём загрузки…' : 'Ждём, когда рядом будет ПК (та же Wi‑Fi сеть)…') : (done ? 'Сохранённые треки доступны во «Всей музыке» и играют без интернета.' : ''));
  const rows = items.slice().sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0)).slice(0, 8).map((it) => {
    const pct = Math.round((Number(it.progress) || 0) * 100);
    const st = it.status === 'done' ? 'сохранён' : it.status === 'downloading' ? ('скачивается ' + pct + '%') : it.status === 'error' ? ('ошибка: ' + (it.error || 'не удалось')) : 'в очереди';
    return `<div class="wave-dl-item ${esc(it.status)}">
      ${coverHtml(it.cover, 'wave-dl-cover', 32, it.localId || it.yandexId)}
      <span class="wave-dl-text"><b>${esc(it.title || 'Без названия')}</b><small>${esc(it.artist || '')} · ${esc(st)}</small>${it.status === 'downloading' ? `<span class="wave-dl-bar"><span style="width:${Math.max(0, Math.min(100, pct))}%"></span></span>` : ''}</span>
      ${it.status === 'error' ? `<button class="ghost-btn small-btn wave-dl-retry" data-action="wave-dl-retry" data-yid="${esc(it.yandexId)}" type="button">Повторить</button>` : (it.status === 'done' ? `<span class="wave-dl-ok">${icon('check', 15)}</span>` : `<span class="wave-dl-clock">${icon('clock', 15)}</span>`)}
    </div>`;
  }).join('');
  return `<div class="wave-dl-section" id="waveDlPanel">
    <div class="wave-dl-head"><h2>${icon('download', 18)} Лайкнутые треки в память телефона</h2><span class="wave-dl-sum">${esc(sum.join(' · '))}</span></div>
    <div class="wave-dl-hint">${esc(headStatus || 'Лайк в волне ставит трек в очередь. Когда ПК рядом, трек скачивается в память телефона и появляется во «Всей музыке».')}</div>
    <div class="wave-dl-list">${rows}</div>
  </div>`;
}
function updateWaveDownloadsDom() {
  if (!IS_ANDROID) return;
  const wrap = document.getElementById('waveDlWrap');
  if (wrap) { wrap.innerHTML = waveDownloadsHtml(); return; }
  if (isWaveView()) renderView();
}
function scheduleWaveDownloads(delay = 1000) {
  if (!IS_ANDROID) return;
  clearTimeout(waveDlTimer);
  waveDlTimer = setTimeout(() => { processWaveDownloads().catch(() => {}); }, Math.max(100, delay));
}
function androidWaveDirectInfo(yandexId, force) {
  try {
    if (!NATIVE || typeof NATIVE.yandexAudioUrl !== 'function') return { url: '', error: 'Нативный мост недоступен' };
    // Важно вызывать метод именно как NATIVE.xxx(...): оторванная от объекта функция
    // в WebView даёт Illegal invocation, и это выглядело как «Яндекс не дал ссылку».
    const raw = force && typeof NATIVE.refreshYandexAudioUrl === 'function'
      ? NATIVE.refreshYandexAudioUrl(String(yandexId), 'hq')
      : NATIVE.yandexAudioUrl(String(yandexId), 'hq');
    const j = JSON.parse(raw || '{}');
    return j && j.url ? { url: String(j.url), error: '' } : { url: '', error: (j && j.error) || 'Яндекс не дал ссылку на аудио' };
  } catch (e) { return { url: '', error: (e && e.message) || 'Не удалось получить ссылку на аудио' }; }
}
function androidWaveDirectUrl(yandexId, force) { return androidWaveDirectInfo(yandexId, force).url; }
async function processOneWaveDownload(it) {
  it.status = 'downloading'; it.progress = 0; it.error = '';
  updateWaveDownloadsDom();
  try {
    // Сначала берём уже закэшированную нативным мостом ссылку (её получил плеер при старте трека).
    const first = androidWaveDirectInfo(it.yandexId, false);
    if (!first.url) throw new Error(first.error || 'Яндекс не дал ссылку на аудио');
    let ev;
    try { ev = await nativeDownloadTrack(it.localId, first.url, 'm4a'); }
    catch (e) {
      const msg = String((e && e.message) || '');
      if (!/HTTP (401|403)|not-allowed|истек|expired/i.test(msg)) throw e;
      const fresh = androidWaveDirectInfo(it.yandexId, true);
      if (!fresh.url) throw new Error(fresh.error || msg);
      ev = await nativeDownloadTrack(it.localId, fresh.url, 'm4a');
    }
    it.status = 'done'; it.progress = 1; it.size = Number(ev && ev.size) || 0; it.completedAt = Date.now(); it.error = '';
    saveWaveDownloads();
    const A = S.android;
    if (!A.local) A.local = { tracks: {}, covers: {}, sizes: {} };
    A.local.tracks[it.localId] = 'm4a';
    if (!A.local.sizes) A.local.sizes = {};
    A.local.sizes[it.localId] = Number(ev && ev.size) || 0;
    rebuildAndroidLibrary();
    toast('«' + it.title + '» сохранён в памяти телефона', 'ok');
    try { logAndroidError('wave', 'liked download done', { yandexId: it.yandexId, title: it.title, size: it.size }); } catch { /* ignore */ }
    if (isWaveView()) renderView();
  } catch (e) {
    const msg = String((e && e.message) || e || 'Ошибка загрузки');
    if (!it.autoRetried) {
      it.autoRetried = true; it.status = 'queued'; it.error = msg; it.progress = 0;
      saveWaveDownloads();
      try { logAndroidError('wave', 'liked download retry: ' + msg, { yandexId: it.yandexId, title: it.title }); } catch { /* ignore */ }
      toast('Не удалось скачать «' + it.title + '» — попробуем ещё раз', 'error');
      scheduleWaveDownloads(10000);
    } else {
      it.status = 'error'; it.error = msg; it.progress = 0;
      saveWaveDownloads();
      try { logAndroidError('wave', 'liked download error: ' + msg, { yandexId: it.yandexId, title: it.title }); } catch { /* ignore */ }
      toast('Не удалось скачать «' + it.title + '»: ' + msg, 'error');
    }
    updateWaveDownloadsDom();
  }
}
async function processWaveDownloads() {
  if (!IS_ANDROID) return;
  const D = S.waveDownloads;
  if (D.running) return;
  if (!D.items.some((x) => x.status === 'queued')) { updateWaveDownloadsDom(); return; }
  if (!S.android.serverUrl) {
    D.pcOnline = false; updateWaveDownloadsDom(); scheduleWaveDownloads(12000); return;
  }
  if (S.android.sync.active) { scheduleWaveDownloads(4000); return; }
  D.running = true;
  try {
    let online = false;
    try { await androidFetch('/api/ping', { timeout: 8000 }); online = true; } catch { online = false; }
    D.pcOnline = online;
    if (!online) { updateWaveDownloadsDom(); return; }
    for (const it of D.items) {
      if (it.status !== 'queued') continue;
      if (S.android.sync.active) break;
      await processOneWaveDownload(it);
    }
  } finally {
    D.running = false;
    updateWaveDownloadsDom();
    if (D.items.some((x) => x.status === 'queued')) scheduleWaveDownloads(D.pcOnline ? 5000 : 15000);
  }
}

function viewLibrary(favoritesOnly) {
  const terms = getTerms();
  const base = S.library.tracks.filter((t) => matchesQuery(t, terms) && (!favoritesOnly || t.favorite));
  const list = sortTracks(base);
  const allCount = S.library.tracks.length;
  const totalDur = base.reduce((s, t) => s + (t.duration || 0), 0);
  const head = `<div class="page-head"><div class="ph-text"><div class="kicker">${favoritesOnly ? 'Ваши любимые треки' : (IS_ANDROID ? (IS_TV ? 'На телевизоре' : 'На телефоне') : 'Ваша фонотека')}</div><h1>${favoritesOnly ? 'Избранное' : 'Вся музыка'}</h1><div class="page-sub">${base.length} ${plural(base.length, 'трек', 'трека', 'треков')} · ${fmtTotal(totalDur)}${S.query ? ' · найдено по запросу' : ''}</div></div>
    <div class="page-actions">${!favoritesOnly ? `<button class="ghost-btn wave-link-btn" data-action="nav" data-view="wave" type="button" title="Персональная станция Яндекс Музыки">${icon('wave', 17)}Моя волна</button>` : ''}${list.length ? `<button class="round-play" data-action="play-visible" type="button" title="Слушать" aria-label="Слушать">${icon('play', 20)}</button><button class="ghost-btn" data-action="shuffle-visible" type="button">${icon('shuffle', 17)}Перемешать</button>` : ''}</div></div>`;
  let body;
  if (!allCount) {
    body = emptyState(IS_ANDROID ? (IS_TV ? 'На телевизоре пока нет музыки' : 'На телефоне пока нет музыки') : 'Библиотека пуста',
      IS_ANDROID ? 'Подключитесь к компьютеру в той же Wi-Fi сети и синхронизируйте треки.' : 'Добавьте папку с музыкой или скачайте треки с YouTube и Яндекс Музыки.',
      IS_ANDROID ? `<button class="primary-btn" data-action="nav" data-view="sync" type="button">${icon('sync', 18)}Синхронизировать</button>` : `<button class="primary-btn" data-action="nav" data-view="downloads" type="button">${icon('download', 18)}Скачать музыку</button><button class="ghost-btn" data-action="nav" data-view="settings" type="button">${icon('folder', 18)}Указать папку</button>`);
  } else if (!list.length) {
    body = emptyState(favoritesOnly ? 'В избранном пусто' : 'Ничего не найдено', favoritesOnly ? 'Нажимайте на сердечко у трека, чтобы добавить его сюда.' : 'Попробуйте изменить запрос.');
  } else {
    const tvLimit = IS_TV ? Math.min(list.length, S.tvLimit || 60) : list.length;
    const shownList = IS_TV ? list.slice(0, tvLimit) : list;
    body = toolbarSort() + tracksTable(shownList);
    if (IS_TV && shownList.length < list.length) body += `<div class="row tv-more-wrap" style="justify-content:center;align-items:center;margin:18px 0"><button class="ghost-btn" data-action="tv-show-more" type="button">Показать ещё ${Math.min(60, list.length - shownList.length)}</button><span class="muted" style="margin-left:12px">Показано ${shownList.length} из ${list.length}</span></div>`;
  }
  // ---- мобильные шапки в стиле Яндекс Музыки (на десктопе скрыты CSS) ----
  const favHero = favoritesOnly ? `<div class="mfav-hero">
      <div class="mfav-heart">${icon('heart', 92)}</div>
      <h1>Мне нравится</h1>
      <div class="mfav-sub">${base.length} ${plural(base.length, 'трек', 'трека', 'треков')} · ${fmtTotal(totalDur)}</div>
      ${list.length ? `<div class="mfav-actions"><button class="mfav-play" data-action="play-visible" type="button">${icon('play', 24)}<span>Слушать</span></button><button class="mfav-shuffle" data-action="shuffle-visible" type="button">${icon('shuffle', 18)}<span>Перемешать</span></button></div>` : ''}
    </div>` : '';
  let colHero = '';
  if (!favoritesOnly && allCount) {
    const pls = S.library.playlists || [];
    const favCount = S.library.tracks.filter((t) => t.favorite).length;
    const plsHtml = pls.map((p) => {
      const ids = p.trackIds.filter((id) => trackById(id)); const first = ids.length ? trackById(ids[0]) : null;
      return `<button class="mcol-pl" data-action="play-playlist" data-id="${esc(p.id)}" type="button">${first ? coverHtml(first.cover, 'mcol-pl-cover', 0, first.id) : `<span class="ph mcol-pl-cover">${playlistIconHtml(p, 22)}</span>`}<span class="mcol-pl-text"><b>${esc(p.name)}</b><small>${ids.length} ${plural(ids.length, 'трек', 'трека', 'треков')}</small></span>${icon('next', 18)}</button>`;
    }).join('');
    colHero = `<div class="mcol-hero">
      <div class="mcol-top"><h1>Коллекция</h1><button class="icon-btn" data-action="mobile-search" type="button" aria-label="Поиск">${icon('search', 22)}</button></div>
      <button class="mcol-like" data-action="nav" data-view="favorites" type="button"><span class="mcol-like-heart">${icon('heart', 34)}</span><span class="mcol-like-text"><b>Мне нравится</b><small>${favCount} ${plural(favCount, 'трек', 'трека', 'треков')}</small></span><span class="mcol-chev">${icon('next', 20)}</span></button>
      ${plsHtml}
    </div>`;
  }
  const hasMobileHero = !!(favHero || colHero);
  return `<div class="lib-page ${favoritesOnly ? 'fav-page' : 'col-page'} ${hasMobileHero ? 'has-mhero' : ''}">${favHero}${colHero}${head}${body}</div>`;
}

function viewArtists() {
  const terms = getTerms();
  const map = new Map();
  for (const t of S.library.tracks) {
    const name = t.artist || 'Неизвестный исполнитель';
    if (!map.has(name)) map.set(name, { name, tracks: [], cover: t.cover, seed: t.id });
    const a = map.get(name); a.tracks.push(t); if (!a.cover && t.cover) a.cover = t.cover;
  }
  let artists = [...map.values()];
  if (terms.length) artists = artists.filter((a) => terms.every((w) => a.name.toLowerCase().includes(w)) || a.tracks.some((t) => matchesQuery(t, terms)));
  artists.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const head = `<div class="page-head"><div class="ph-text"><div class="kicker">Кто в фонотеке</div><h1>Артисты</h1><div class="page-sub">${artists.length} ${plural(artists.length, 'исполнитель', 'исполнителя', 'исполнителей')}</div></div></div>`;
  if (!artists.length) return head + emptyState('Артистов нет', 'Добавьте музыку в библиотеку — исполнители появятся здесь.');
  return head + `<div class="grid artist-grid">${artists.map((a) => `<div class="card artist-card" data-action="go-artist" data-name="${esc(a.name)}" role="button" tabindex="0">${coverHtml(a.cover, 'round', 150, a.seed)}<div class="card-title">${esc(a.name)}</div><div class="card-sub">${a.tracks.length} ${plural(a.tracks.length, 'трек', 'трека', 'треков')}</div></div>`).join('')}</div>`;
}

function albumsOf(tracks) {
  const map = new Map();
  for (const t of tracks) {
    const key = albumKey(t);
    if (!map.has(key)) map.set(key, { key, title: albumLabel(t), artist: t.albumArtist || t.artist || 'Неизвестный исполнитель', tracks: [], cover: t.cover, seed: t.id, year: t.year || null });
    const a = map.get(key); a.tracks.push(t); if (!a.cover && t.cover) a.cover = t.cover; if (!a.year && t.year) a.year = t.year;
  }
  return [...map.values()].sort((a, b) => a.title.localeCompare(b.title, 'ru') || a.artist.localeCompare(b.artist, 'ru'));
}
function albumCards(list) {
  return `<div class="grid">${list.map((a) => `<div class="card" data-action="go-album" data-key="${esc(a.key)}" role="button" tabindex="0">${coverHtml(a.cover, 'card-cover', 172, a.seed)}<div class="card-title">${esc(a.title)}</div><div class="card-sub">${esc(a.artist)}${a.year ? ' · ' + a.year : ''} · ${a.tracks.length} ${plural(a.tracks.length, 'трек', 'трека', 'треков')}</div></div>`).join('')}</div>`;
}
function viewAlbums() {
  const terms = getTerms();
  let list = albumsOf(S.library.tracks);
  if (terms.length) list = list.filter((a) => terms.every((w) => (a.title + ' ' + a.artist).toLowerCase().includes(w)) || a.tracks.some((t) => matchesQuery(t, terms)));
  const head = `<div class="page-head"><div class="ph-text"><div class="kicker">Коллекция</div><h1>Альбомы</h1><div class="page-sub">${list.length} ${plural(list.length, 'альбом', 'альбома', 'альбомов')}</div></div></div>`;
  if (!list.length) return head + emptyState('Альбомов нет', 'Добавьте музыку с тегами альбома — альбомы появятся здесь.');
  return head + albumCards(list);
}

function viewArtistDetail(name) {
  const terms = getTerms();
  const all = S.library.tracks.filter((t) => (t.artist || 'Неизвестный исполнитель') === name);
  if (!all.length) return `<button class="back-link" data-action="nav" data-view="artists" type="button">${icon('left', 16)}К артистам</button>` + emptyState('Артист не найден', 'Возможно, треки были удалены.');
  const list = all.filter((t) => matchesQuery(t, terms)).sort((a, b) => (a.album || '').localeCompare(b.album || '', 'ru') || ((a.discNo || 0) - (b.discNo || 0)) || ((a.trackNo || 0) - (b.trackNo || 0)) || a.title.localeCompare(b.title, 'ru'));
  const albums = albumsOf(all);
  const totalDur = all.reduce((s, t) => s + (t.duration || 0), 0);
  return `<button class="back-link" data-action="nav" data-view="artists" type="button">${icon('left', 16)}Все артисты</button>
  <div class="detail-hero"><div class="detail-cover cover round" style="--h:${hashHue(all[0].id)}">${coverSrc(all[0].cover) ? `<img src="${esc(coverSrc(all[0].cover))}" alt="">` : `<span class="ph">${icon('user', 60)}</span>`}</div>
    <div class="detail-info"><div class="kicker">Артист</div><h1>${esc(name)}</h1><div class="page-sub">${all.length} ${plural(all.length, 'трек', 'трека', 'треков')} · ${albums.length} ${plural(albums.length, 'альбом', 'альбома', 'альбомов')} · ${fmtTotal(totalDur)}</div>
    <div class="page-actions" style="margin-top:16px"><button class="primary-btn" data-action="play-artist" data-name="${esc(name)}" type="button">${icon('play', 18)}Слушать</button><button class="ghost-btn" data-action="shuffle-artist" data-name="${esc(name)}" type="button">${icon('shuffle', 17)}Перемешать</button></div></div></div>
    ${albums.length ? `<div class="section"><h2>Альбомы</h2>${albumCards(albums)}</div>` : ''}
    <div class="section"><h2>Треки</h2>${list.length ? tracksTable(list) : emptyState('Ничего не найдено', 'Попробуйте изменить запрос.')}</div>`;
}

function viewAlbumDetail(key) {
  const terms = getTerms();
  const all = S.library.tracks.filter((t) => albumKey(t) === key);
  if (!all.length) return `<button class="back-link" data-action="nav" data-view="albums" type="button">${icon('left', 16)}К альбомам</button>` + emptyState('Альбом не найден', 'Возможно, треки были удалены.');
  const list = all.filter((t) => matchesQuery(t, terms)).sort((a, b) => ((a.discNo || 0) - (b.discNo || 0)) || ((a.trackNo || 0) - (b.trackNo || 0)) || a.title.localeCompare(b.title, 'ru'));
  const first = all[0];
  const totalDur = all.reduce((s, t) => s + (t.duration || 0), 0);
  return `<button class="back-link" data-action="nav" data-view="albums" type="button">${icon('left', 16)}Все альбомы</button>
  <div class="detail-hero"><div class="detail-cover">${coverHtml(first.cover, '', 210, first.id)}</div>
    <div class="detail-info"><div class="kicker">Альбом${first.year ? ' · ' + first.year : ''}</div><h1>${esc(albumLabel(first))}</h1><div class="page-sub"><button class="link-like" data-action="go-artist" data-name="${esc(first.artist)}" type="button">${esc(first.artist)}</button> · ${all.length} ${plural(all.length, 'трек', 'трека', 'треков')} · ${fmtTotal(totalDur)}</div>
    <div class="page-actions" style="margin-top:16px"><button class="primary-btn" data-action="play-album" data-key="${esc(key)}" type="button">${icon('play', 18)}Слушать</button><button class="ghost-btn" data-action="shuffle-album" data-key="${esc(key)}" type="button">${icon('shuffle', 17)}Перемешать</button></div></div></div>
    ${list.length ? tracksTable(list) : emptyState('Ничего не найдено', 'Попробуйте изменить запрос.')}`;
}

function viewPlaylists() {
  const pls = S.library.playlists || [];
  const head = `<div class="page-head"><div class="ph-text"><div class="kicker">Свои подборки</div><h1>Плейлисты</h1><div class="page-sub">${pls.length} ${plural(pls.length, 'плейлист', 'плейлиста', 'плейлистов')}</div></div><div class="page-actions"><button class="primary-btn" data-action="new-playlist" type="button">${icon('plus', 18)}Новый плейлист</button></div></div>`;
  if (!pls.length) return head + emptyState('Плейлистов пока нет', 'Создайте плейлист и добавляйте в него треки через кнопку ⋯ у трека.', `<button class="primary-btn" data-action="new-playlist" type="button">${icon('plus', 18)}Новый плейлист</button>`);
  return head + `<div class="grid">${pls.map((p) => {
    const trs = p.trackIds.map(trackById).filter(Boolean);
    const cv = trs.find((t) => t.cover);
    const dur = trs.reduce((s, t) => s + (t.duration || 0), 0);
    return `<div class="card" data-action="go-playlist" data-id="${esc(p.id)}" role="button" tabindex="0">${coverHtml(cv ? cv.cover : null, 'card-cover', 172, p.id)}<div class="card-title">${esc(p.name)}</div><div class="card-sub">${trs.length} ${plural(trs.length, 'трек', 'трека', 'треков')}${dur ? ' · ' + fmtTotal(dur) : ''}</div></div>`;
  }).join('')}</div>`;
}

function viewPlaylist(id) {
  const terms = getTerms();
  const pl = (S.library.playlists || []).find((p) => p.id === id);
  if (!pl) return `<button class="back-link" data-action="nav" data-view="playlists" type="button">${icon('left', 16)}К плейлистам</button>` + emptyState('Плейлист не найден', 'Возможно, он был удалён.');
  const all = pl.trackIds.map(trackById).filter(Boolean);
  const list = all.filter((t) => matchesQuery(t, terms));
  const dur = all.reduce((s, t) => s + (t.duration || 0), 0);
  const cv = all.find((t) => t.cover);
  return `<button class="back-link" data-action="nav" data-view="playlists" type="button">${icon('left', 16)}Все плейлисты</button>
  <div class="detail-hero"><div class="detail-cover">${coverHtml(cv ? cv.cover : null, '', 210, pl.id)}</div>
    <div class="detail-info"><div class="kicker">Плейлист</div><h1>${esc(pl.name)}</h1><div class="page-sub">${all.length} ${plural(all.length, 'трек', 'трека', 'треков')}${all.length ? ' · ' + fmtTotal(dur) : ''}</div>
    <div class="page-actions" style="margin-top:16px">${all.length ? `<button class="primary-btn" data-action="play-playlist" data-id="${esc(pl.id)}" type="button">${icon('play', 18)}Слушать</button><button class="ghost-btn" data-action="shuffle-playlist" data-id="${esc(pl.id)}" type="button">${icon('shuffle', 17)}Перемешать</button>` : ''}<button class="ghost-btn" data-action="rename-playlist" data-id="${esc(pl.id)}" type="button">${icon('edit', 16)}Переименовать</button><button class="ghost-btn" data-action="delete-playlist" data-id="${esc(pl.id)}" type="button">${icon('trash', 16)}Удалить</button></div></div></div>
    ${all.length ? (list.length ? tracksTable(list, { playlistId: pl.id }) : emptyState('Ничего не найдено', 'Попробуйте изменить запрос.')) : emptyState('Плейлист пуст', 'Откройте любой трек в медиатеке, нажмите ⋯ → «Добавить в плейлист» и выберите этот плейлист.', `<button class="ghost-btn" data-action="nav" data-view="tracks" type="button">${icon('library', 17)}В медиатеку</button>`)}`;
}

// ---------- загрузки ----------
function jobStatusText(j) {
  switch (j.status) {
    case 'queued': return 'В очереди';
    case 'resolving': return 'Получаем данные…';
    case 'downloading': return j.progress > 0 ? `Скачивается · ${Math.round(j.progress * 100)}%` : 'Скачивается…';
    case 'tagging': return 'Теги и обложка…';
    case 'done': return 'Готово — добавлено в библиотеку';
    case 'error': return 'Ошибка';
    default: return j.status;
  }
}
function jobHtml(j) {
  const active = ['queued', 'resolving', 'downloading', 'tagging'].includes(j.status);
  const pct = Math.round((j.progress || 0) * 100);
  const sub = j.status === 'error' ? `<div class="job-sub err">${esc(j.error || 'Не удалось скачать')}</div>` : `<div class="job-sub">${esc([j.artist, j.album].filter(Boolean).join(' · ') || (j.source === 'yandex' ? 'Яндекс Музыка' : 'YouTube'))} — ${esc(jobStatusText(j))}</div>`;
  return `<div class="job ${j.status === 'error' ? 'error' : ''} ${j.status === 'done' ? 'done' : ''}">
    ${coverHtml(j.cover || null, '', 42, j.title || j.id)}
    <div class="job-main"><div class="job-title">${esc(j.title || j.url || 'Без названия')}${srcTag(j.source)}</div>${sub}
      ${j.status === 'error' ? '' : `<div class="progress ${active && j.status !== 'downloading' ? 'indeterminate' : ''}"><div style="width:${j.status === 'done' ? 100 : pct}%"></div></div>`}
    </div>
    ${j.status === 'downloading' && pct ? `<div class="job-pct">${pct}%</div>` : ''}
    ${active ? `<button class="icon-btn small" data-action="job-cancel" data-id="${esc(j.id)}" title="Отменить" aria-label="Отменить">${icon('x', 16)}</button>` : (j.status === 'error' || j.status === 'done' ? `<button class="icon-btn small" data-action="job-remove" data-id="${esc(j.id)}" title="Убрать из списка" aria-label="Убрать">${icon('x', 15)}</button>` : '')}
  </div>`;
}
function jobsListHtml() {
  const st = S.dlStats;
  const summary = st && (st.queued || st.active || st.done || st.error)
    ? `<div class="notice" style="margin-bottom:10px">${icon('download', 18)}<div>Очередь: ${st.active ? `<b>скачивается ${st.active}</b>` : 'ожидание'} · в очереди ${st.queued} · готово ${st.done}${st.error ? ` · ошибок ${st.error}` : ''}</div></div>` : '';
  if (!S.jobs.length) return summary + `<div class="muted" style="padding:6px 2px">Пока ничего не скачивалось.</div>`;
  const order = (j) => ['resolving', 'downloading', 'tagging'].includes(j.status) ? 0 : j.status === 'queued' ? 1 : 2;
  const sorted = [...S.jobs].sort((a, b) => order(a) - order(b));
  return summary + sorted.map(jobHtml).join('');
}
function renderJobsList() {
  const el = $('#jobsList');
  if (el) el.innerHTML = jobsListHtml();
}
// ============================================================ Яндекс Музыка: библиотека, артисты, альбомы, похожие
function yxKey(type, id) { return type + ':' + String(id); }
function yxCache(type, id) { return (S.yandex.cache[type] || {})[String(id)] || null; }
function yxBusy(type, id) { return !!S.yandex.loading[yxKey(type, id)]; }
function yxErr(type, id) { return S.yandex.errors[yxKey(type, id)] || ''; }
async function loadYandexLibrary(force = false) {
  const Y = S.yandex;
  if (!force && Y.library) return;
  if (Y.libraryLoading) return;
  Y.libraryLoading = true; Y.libraryError = '';
  if (S.view === 'yandex') renderView();
  try {
    Y.library = await api('/api/yandex/library' + (force ? '?fresh=1' : ''), { timeout: 60000 });
  } catch (e) { Y.libraryError = e.message || 'Не удалось загрузить библиотеку Яндекса'; }
  finally {
    Y.libraryLoading = false;
    if (S.view === 'yandex') renderView();
  }
  pollYandexLyricsState().catch(() => {});
}
async function loadYandexPlaylist(kind, force = false) {
  const Y = S.yandex; const k = String(kind); const key = yxKey('playlists', k);
  if (!force && (Y.cache.playlists[k] || Y.loading[key])) return;
  Y.loading[key] = true; delete Y.errors[key];
  if (S.view === 'yplaylist' && String(S.detail) === k) renderView();
  try {
    if (k === 'likes') {
      const r = await api('/api/yandex/likes/tracks', { timeout: 180000 });
      const lib = Y.library || {};
      Y.cache.playlists[k] = { kind: 'likes', title: 'Мне нравится', owner: lib.name || lib.login || '', trackCount: r.tracks.length, cover: null, tracks: r.tracks };
    } else {
      const r = await api('/api/yandex/playlists/' + encodeURIComponent(k), { timeout: 60000 });
      Y.cache.playlists[k] = r.playlist;
    }
  } catch (e) { Y.errors[key] = e.message || 'Не удалось открыть плейлист'; }
  finally { delete Y.loading[key]; if (S.view === 'yplaylist' && String(S.detail) === k) renderView(); }
}
async function loadYandexArtist(id, force = false) {
  const Y = S.yandex; const k = String(id); const key = yxKey('artists', k);
  if (!force && (Y.cache.artists[k] || Y.loading[key])) return;
  Y.loading[key] = true; delete Y.errors[key];
  if (S.view === 'yartist' && String(S.detail) === k) renderView();
  try { Y.cache.artists[k] = await api('/api/yandex/artists/' + encodeURIComponent(k), { timeout: 60000 }); }
  catch (e) { Y.errors[key] = e.message || 'Не удалось открыть артиста'; }
  finally { delete Y.loading[key]; if (S.view === 'yartist' && String(S.detail) === k) renderView(); }
}
async function loadYandexAlbum(id, force = false) {
  const Y = S.yandex; const k = String(id); const key = yxKey('albums', k);
  if (!force && (Y.cache.albums[k] || Y.loading[key])) return;
  Y.loading[key] = true; delete Y.errors[key];
  if (S.view === 'yalbum' && String(S.detail) === k) renderView();
  try { const r = await api('/api/yandex/albums/' + encodeURIComponent(k), { timeout: 60000 }); Y.cache.albums[k] = r.album; }
  catch (e) { Y.errors[key] = e.message || 'Не удалось открыть альбом'; }
  finally { delete Y.loading[key]; if (S.view === 'yalbum' && String(S.detail) === k) renderView(); }
}
async function loadYandexSimilar(id, force = false) {
  const Y = S.yandex; const k = String(id); const key = yxKey('similar', k);
  if (!force && (Y.cache.similar[k] || Y.loading[key])) return;
  Y.loading[key] = true; delete Y.errors[key];
  if (S.view === 'ysimilar' && String(S.detail) === k) renderView();
  try { const r = await api('/api/yandex/similar?type=track&id=' + encodeURIComponent(k), { timeout: 60000 }); Y.cache.similar[k] = r.tracks || []; }
  catch (e) { Y.errors[key] = e.message || 'Не удалось загрузить похожие треки'; }
  finally { delete Y.loading[key]; if (S.view === 'ysimilar' && String(S.detail) === k) renderView(); }
}
function openYandexArtist(id) { if (!id) return; setView('yartist', String(id)); loadYandexArtist(id).catch(() => {}); }
function openYandexAlbum(id) { if (!id) return; setView('yalbum', String(id)); loadYandexAlbum(id).catch(() => {}); }
function openYandexPlaylist(kind) { const k = String(kind || ''); if (!k) return; setView('yplaylist', k); loadYandexPlaylist(k).catch(() => {}); }
function openYandexSimilar(id, title) { if (!id) return; S.yandex.similarTitle = title || ''; setView('ysimilar', String(id)); loadYandexSimilar(id).catch(() => {}); }
function yandexTrackRow(t) {
  const yid = t && t.yandexId ? String(t.yandexId) : '';
  const artistId = t && t.artistIds && t.artistIds[0] ? String(t.artistIds[0]) : '';
  const artistHtml = artistId
    ? `<button class="yx-link" data-action="y-open-artist" data-id="${esc(artistId)}" type="button">${esc(t.artist || '')}</button>`
    : esc(t.artist || '');
  const albumHtml = t.album
    ? (t.albumId ? ` · <button class="yx-link" data-action="y-open-album" data-id="${esc(t.albumId)}" type="button">${esc(t.album)}</button>` : ' · ' + esc(t.album))
    : '';
  return `<div class="sr-row yx-track-row">
    ${coverHtml(t.cover || null, '', 54, yid || t.title)}
    <div class="sr-main"><div class="sr-title">${esc(t.title || 'Без названия')}</div><div class="sr-sub">${artistHtml}${albumHtml}</div></div>
    <div class="sr-dur">${fmtTime(t.duration || 0)}</div>
    <div class="yx-row-actions">
      ${yid ? `<button class="ghost-btn small-btn" data-action="y-dl-track" data-id="${esc(yid)}" type="button">${icon('download', 15)}Скачать</button>` : ''}
      ${yid ? `<button class="ghost-btn small-btn" data-action="y-wave-track" data-id="${esc(yid)}" type="button" title="Волна по этому треку">${icon('wave', 15)}Волна</button>` : ''}
      ${yid ? `<button class="ghost-btn small-btn" data-action="y-similar-track" data-id="${esc(yid)}" data-title="${esc(t.title || '')}" type="button">Похожие</button>` : ''}
    </div>
  </div>`;
}
function yandexTrackList(tracks, emptyText = 'Треков нет') {
  if (!tracks || !tracks.length) return `<div class="muted" style="padding:10px 2px">${esc(emptyText)}</div>`;
  return `<div class="yx-track-list">${tracks.map((t) => yandexTrackRow(t)).join('')}</div>`;
}
function yandexSectionsLoading(title) {
  return `<div class="empty"><span class="spinner"></span><div class="big">${esc(title)}</div><div>Спрашиваем Яндекс Музыку…</div></div>`;
}
function yandexLyricsHtml() {
  const j = S.yandex.lyricsJob;
  if (j && j.active) {
    const pct = j.total ? Math.round((j.done / j.total) * 100) : 0;
    return `<div class="yx-lyrics-card sync-card"><h2>${icon('lyrics', 19)} Тексты песен</h2>
      <div class="yx-lyrics-current">${esc(j.current || 'Собираем список…')}</div>
      <div class="progress" style="margin-top:8px"><div style="width:${pct}%"></div></div>
      <div class="yx-lyrics-stats">${j.done} из ${j.total} · сохранено ${j.saved} · уже было ${j.existing} · без текста ${j.missing} · ошибок ${j.failed}</div>
      <div class="yx-actions" style="margin-top:10px"><button class="ghost-btn small-btn" data-action="y-lyrics-cancel" type="button">Остановить</button></div>
    </div>`;
  }
  if (j && j.finished) {
    const err = j.error ? `<div class="notice warn" style="margin-top:8px">${icon('info', 16)}<div>${esc(j.error)}</div></div>` : '';
    return `<div class="yx-lyrics-card sync-card"><h2>${icon('lyrics', 19)} Тексты песен</h2>
      <div class="yx-lyrics-stats">Готово: сохранено ${j.saved}, уже было ${j.existing}, без текста ${j.missing}, ошибок ${j.failed}.</div>${err}
      <div class="yx-actions" style="margin-top:10px"><button class="ghost-btn small-btn" data-action="y-lyrics-start" type="button">${icon('sync', 15)}Проверить снова</button></div>
    </div>`;
  }
  return `<div class="yx-lyrics-card sync-card"><h2>${icon('lyrics', 19)} Тексты песен</h2>
    <div class="muted">Подтянем тексты из Яндекса в нашу локальную базу для всех треков медиатеки. Уже сохранённые тексты останутся, новые — появятся в плеере и синхронизируются на телефон.</div>
    <div class="yx-actions" style="margin-top:10px"><button class="primary-btn small-btn" data-action="y-lyrics-start" type="button">${icon('lyrics', 16)}Синхронизировать тексты</button></div>
  </div>`;
}
function updateYandexLyricsBox() {
  const el = document.getElementById('yandexLyricsBox');
  if (el) el.innerHTML = yandexLyricsHtml();
}
function yandexImportHtml() {
  if (IS_ANDROID) return '';
  const st = S.dlStats || {};
  const jobs = S.jobs || [];
  const active = jobs.filter((j) => ['queued', 'resolving', 'downloading', 'tagging'].includes(j.status));
  const show = active.length || st.active || st.queued || S.yandex.importing || S.yandex.lastImport;
  if (!show) return '';
  const summary = `<div class="yx-import-summary">${icon('download', 17)}<span>${S.yandex.importing ? 'Ставим в очередь…' : 'Очередь загрузок'}: выполняется ${st.active || 0} · в очереди ${st.queued || 0} · готово ${st.done || 0}${st.error ? ' · ошибок ' + st.error : ''}</span><button class="yx-link" data-action="nav" data-view="downloads" type="button">Открыть загрузки →</button></div>`;
  const rows = active.slice(0, 4).map(jobHtml).join('');
  return `<div class="yx-import-box">${summary}${rows ? `<div class="jobs" style="margin-top:8px">${rows}</div>` : ''}</div>`;
}
function updateYandexImportBox() {
  const el = document.getElementById('yandexImportBox');
  if (el) el.innerHTML = yandexImportHtml();
}
async function pollYandexLyricsState() {
  try {
    const r = await api('/api/yandex/sync-lyrics/status', { timeout: 15000 });
    S.yandex.lyricsJob = r.job || null;
  } catch { /* ignore */ }
  updateYandexLyricsBox();
  if (S.yandex.lyricsJob && S.yandex.lyricsJob.active) {
    clearTimeout(S.yandex.lyricsTimer);
    S.yandex.lyricsTimer = setTimeout(() => { pollYandexLyricsState().catch(() => {}); }, 900);
  }
}
async function startYandexLyricsSync() {
  try {
    const r = await api('/api/yandex/sync-lyrics', { method: 'POST', body: {}, timeout: 15000 });
    S.yandex.lyricsJob = r.job || null;
    updateYandexLyricsBox();
    if (S.yandex.lyricsJob && S.yandex.lyricsJob.active) {
      clearTimeout(S.yandex.lyricsTimer);
      S.yandex.lyricsTimer = setTimeout(() => { pollYandexLyricsState().catch(() => {}); }, 600);
    }
  } catch (e) { toast(e.message || 'Не удалось запустить синхронизацию текстов', 'error'); }
}
async function cancelYandexLyricsSync() {
  try {
    const r = await api('/api/yandex/sync-lyrics/cancel', { method: 'POST', body: {}, timeout: 15000 });
    S.yandex.lyricsJob = r.job || S.yandex.lyricsJob;
    updateYandexLyricsBox();
  } catch { /* ignore */ }
}
async function runYandexImport(body, key, confirmText) {
  const Y = S.yandex;
  if (Y.importing) { toast('Дождитесь окончания текущей операции'); return; }
  if (confirmText && !confirm(confirmText)) return;
  Y.importing = key; Y.lastImport = '';
  if (S.view === 'yandex' || S.view === 'yplaylist' || S.view === 'yartist' || S.view === 'yalbum') renderView();
  try {
    const r = await api('/api/yandex/import', { method: 'POST', body, timeout: 240000 });
    Y.lastImport = r.message || 'Готово';
    toast(Y.lastImport, 'ok');
    if (r.playlist || r.target === 'likes' || r.existing) { try { await refreshLibrary({ rerender: false }); } catch { /* ignore */ } renderNav(); }
    if (!IS_ANDROID) pollDownloads();
  } catch (e) {
    Y.lastImport = 'Ошибка импорта: ' + (e.message || e);
    toast(e.message || 'Не удалось импортировать', 'error');
  } finally {
    Y.importing = '';
    if (S.view === 'yandex' || S.view === 'yplaylist' || S.view === 'yartist' || S.view === 'yalbum') renderView();
  }
}
/** Единый экран «Яндекс и волна»: персональная волна и библиотека Яндекс Музыки в одном меню. */
function viewYandexUnified() {
  const Y = S.yandex;
  const refresh = Y.library ? `<button class="ghost-btn" data-action="y-refresh" type="button" ${Y.libraryLoading ? 'disabled' : ''}>${icon('sync', 16)}Обновить</button>` : '';
  const head = `<div class="page-head yw-head"><div class="ph-text"><div class="kicker">Яндекс Музыка · персональная подборка</div><h1>Яндекс и волна</h1><div class="page-sub">Твоя персональная волна и библиотека Яндекс Музыки — лайки, плейлисты и импорт — в одном месте.</div></div><div class="page-actions">${refresh}</div></div>`;
  return `<div class="yw-unified">
    ${head}
    <section class="yw-wave">${viewWave(false)}</section>
    <div class="yw-divider" aria-hidden="true"><span>${icon('music', 15)}<b>Яндекс Музыка · лайки и плейлисты</b></span></div>
    <section class="yw-yandex">${viewYandex(false)}</section>
  </div>`;
}
function viewYandex(showHead = true) {
  const Y = S.yandex;
  const actions = `${Y.library ? `<button class="ghost-btn" data-action="y-refresh" type="button" ${Y.libraryLoading ? 'disabled' : ''}>${icon('sync', 16)}Обновить</button>` : ''}`;
  const head = showHead ? `<div class="page-head"><div class="ph-text"><div class="kicker">Яндекс Музыка</div><h1>Яндекс Музыка</h1><div class="page-sub">Твои лайки и плейлисты из Яндекса. Можно импортировать в медиатеку и скачать на диск ПК, а затем синхронизировать на телефон.</div></div><div class="page-actions">${actions}</div></div>` : '';
  let body = '';
  if (IS_ANDROID && !String(S.android.serverUrl || '').trim()) {
    body = emptyState('Нужна связь с ПК', 'Раздел Яндекс Музыки открывается через компьютер: на нём хранится токен и идёт импорт. Подключи компьютер в той же Wi‑Fi сети.', `<button class="primary-btn" data-action="nav" data-view="sync" type="button">${icon('sync', 18)}К синхронизации</button>`);
    return head + body;
  }
  if (!Y.library) {
    if (Y.libraryLoading) return head + yandexSectionsLoading('Загружаем Яндекс Музыку…');
    if (Y.libraryError) {
      return head + `<div class="notice error">${icon('info', 18)}<div>${esc(Y.libraryError)}</div></div><div class="yx-actions" style="margin-top:12px"><button class="primary-btn" data-action="y-retry-library" type="button">${icon('sync', 17)}Повторить</button><button class="ghost-btn" data-action="nav" data-view="settings" type="button">${icon('settings', 17)}Настройки</button></div>`;
    }
    return head + yandexSectionsLoading('Загружаем Яндекс Музыку…');
  }
  const lib = Y.library;
  const busyLikes = Y.importing === 'likes';
  const likesCard = `<div class="sync-card yx-likes-card">
    <div class="yx-likes-icon">${icon('heartFilled', 38)}</div>
    <div class="yx-likes-info"><div class="kicker">${esc(lib.name || lib.login || 'Аккаунт Яндекса')}${lib.plus ? ' · Плюс' : ''}</div><h2>Мне нравится</h2><div class="page-sub">${Number(lib.likesCount || 0).toLocaleString('ru-RU')} ${plural(Number(lib.likesCount || 0), 'трек', 'трека', 'треков')} в Яндексе</div></div>
    <div class="yx-actions">
      <button class="ghost-btn" data-action="y-open-playlist" data-kind="likes" type="button">${icon('list', 17)}Открыть</button>
      <button class="primary-btn" data-action="y-import-likes" type="button" ${busyLikes || Y.importing ? 'disabled' : ''}>${busyLikes ? '<span class="spinner"></span>Ставим в очередь…' : icon('download', 17) + 'Скачать все лайки'}</button>
    </div>
  </div>`;
  const pls = lib.playlists || [];
  const plHtml = pls.length ? `<div class="yx-pl-grid">${pls.map((p) => {
    const busy = Y.importing === ('pl:' + p.kind);
    return `<div class="yx-pl-wrap">
      <button class="card yx-pl-card" data-action="y-open-playlist" data-kind="${esc(p.kind)}" type="button">${coverHtml(p.cover || null, 'card-cover', 172, p.kind)}<div class="card-title">${esc(p.title || 'Плейлист')}</div><div class="card-sub">${Number(p.trackCount || 0)} ${plural(Number(p.trackCount || 0), 'трек', 'трека', 'треков')}${p.owner ? ' · ' + esc(p.owner) : ''}</div></button>
      <button class="ghost-btn small-btn yx-pl-dl" data-action="y-import-playlist" data-kind="${esc(p.kind)}" type="button" ${busy || Y.importing ? 'disabled' : ''}>${busy ? '<span class="spinner"></span>Ставим…' : icon('download', 15) + 'Скачать в медиатеку'}</button>
    </div>`;
  }).join('')}</div>` : `<div class="muted" style="padding:8px 2px">Плейлистов в Яндексе пока нет.</div>`;
  body = `${likesCard}
    ${Y.lastImport ? `<div class="notice" style="margin-top:14px">${icon('check', 18)}<div>${esc(Y.lastImport)}</div></div>` : ''}
    <div id="yandexImportBox" style="margin-top:12px">${yandexImportHtml()}</div>
    <div class="section"><div class="section-head"><h2>${icon('list', 19)} Плейлисты Яндекса</h2></div>${plHtml}</div>
    <div id="yandexLyricsBox" style="margin-top:20px">${yandexLyricsHtml()}</div>`;
  return head + body;
}
function viewYandexPlaylist(kind) {
  const k = String(kind || ''); const Y = S.yandex; const pl = Y.cache.playlists[k];
  const back = `<button class="back-link" data-action="nav" data-view="yandex" type="button">${icon('left', 16)}Яндекс Музыка</button>`;
  if (!pl) {
    if (yxErr('playlists', k)) return back + `<div class="notice error">${icon('info', 18)}<div>${esc(yxErr('playlists', k))}</div></div><button class="primary-btn" data-action="y-open-playlist" data-kind="${esc(k)}" type="button">Повторить</button>`;
    return back + yandexSectionsLoading('Открываем плейлист…');
  }
  const isLikes = k === 'likes';
  const tracks = pl.tracks || [];
  const shown = tracks.slice(0, isLikes ? 300 : 500);
  const cover = pl.cover || (tracks[0] && tracks[0].cover) || null;
  const busy = Y.importing === (isLikes ? 'likes' : 'pl:' + k);
  const btn = isLikes
    ? `<button class="primary-btn" data-action="y-import-likes" type="button" ${busy || Y.importing ? 'disabled' : ''}>${busy ? '<span class="spinner"></span>Ставим в очередь…' : icon('download', 18) + 'Скачать все лайки'}</button>`
    : `<button class="primary-btn" data-action="y-import-playlist" data-kind="${esc(k)}" type="button" ${busy || Y.importing ? 'disabled' : ''}>${busy ? '<span class="spinner"></span>Ставим в очередь…' : icon('download', 18) + 'Скачать плейлист'}</button>`;
  return `${back}
  <div class="detail-hero"><div class="detail-cover">${coverHtml(cover, '', 210, k)}</div>
    <div class="detail-info"><div class="kicker">${isLikes ? 'Яндекс Музыка · лайки' : 'Плейлист Яндекса'}${pl.owner ? ' · ' + esc(pl.owner) : ''}</div><h1>${esc(pl.title || 'Плейлист')}</h1>
      <div class="page-sub">${Number(pl.trackCount || tracks.length)} ${plural(Number(pl.trackCount || tracks.length), 'трек', 'трека', 'треков')}</div>
      <div class="page-actions" style="margin-top:16px">${btn}</div>
      ${Y.lastImport ? `<div class="hint" style="margin-top:10px">${esc(Y.lastImport)}</div>` : ''}
      <div id="yandexImportBox" style="margin-top:12px">${yandexImportHtml()}</div>
    </div></div>
    ${yandexTrackList(shown, 'В этом плейлисте пока нет доступных треков')}
    ${tracks.length > shown.length ? `<div class="hint" style="margin-top:10px">Показано ${shown.length} из ${tracks.length}. Кнопка загрузки обработает весь плейлист.</div>` : ''}`;
}
function viewYandexArtist(id) {
  const k = String(id || ''); const Y = S.yandex; const d = Y.cache.artists[k];
  const back = `<button class="back-link" data-action="nav" data-view="yandex" type="button">${icon('left', 16)}Яндекс Музыка</button>`;
  if (!d) {
    if (yxErr('artists', k)) return back + `<div class="notice error">${icon('info', 18)}<div>${esc(yxErr('artists', k))}</div></div><button class="primary-btn" data-action="y-open-artist" data-id="${esc(k)}" type="button">Повторить</button>`;
    return back + yandexSectionsLoading('Открываем артиста…');
  }
  const a = d.artist || {}; const busy = Y.importing === ('artist:' + k);
  const sims = (d.similarArtists || []).map((s) => `<button class="yx-sim-artist" data-action="y-open-artist" data-id="${esc(s.id)}" type="button">${coverHtml(s.cover || null, 'yx-sim-cover', 72, s.id)}<span>${esc(s.name || '')}</span></button>`).join('');
  const albums = (d.albums || []).map((al) => `<button class="card yx-album-card" data-action="y-open-album" data-id="${esc(al.id)}" type="button">${coverHtml(al.cover || null, 'card-cover', 172, al.id)}<div class="card-title">${esc(al.title || '')}</div><div class="card-sub">${al.year ? al.year + ' · ' : ''}${Number(al.trackCount || 0)} ${plural(Number(al.trackCount || 0), 'трек', 'трека', 'треков')}</div></button>`).join('');
  return `${back}
  <div class="detail-hero"><div class="detail-cover">${coverHtml(a.cover || null, '', 210, k)}</div>
    <div class="detail-info"><div class="kicker">Артист Яндекс Музыки${a.genres && a.genres.length ? ' · ' + esc(a.genres.join(', ')) : ''}</div><h1>${esc(a.name || 'Артист')}</h1>
      <div class="page-sub">${a.likesCount ? Number(a.likesCount).toLocaleString('ru-RU') + ' лайков · ' : ''}${d.albums ? d.albums.length + ' ' + plural(d.albums.length, 'альбом', 'альбома', 'альбомов') : ''}</div>
      <div class="page-actions" style="margin-top:16px"><button class="primary-btn" data-action="y-wave-artist" data-id="${esc(k)}" type="button">${icon('wave', 18)}Волна по артисту</button><button class="ghost-btn" data-action="y-import-artist" data-id="${esc(k)}" type="button" ${busy || Y.importing ? 'disabled' : ''}>${busy ? '<span class="spinner"></span>Ставим…' : icon('download', 17) + 'Скачать популярные'}</button></div>
      ${Y.lastImport ? `<div class="hint" style="margin-top:10px">${esc(Y.lastImport)}</div>` : ''}
    </div></div>
    ${sims ? `<div class="section"><div class="section-head"><h2>Похожие артисты</h2></div><div class="yx-sim-grid">${sims}</div></div>` : ''}
    <div class="section"><div class="section-head"><h2>Популярные треки</h2></div>${yandexTrackList(d.popularTracks || [], 'Популярных треков не найдено')}</div>
    <div class="section"><div class="section-head"><h2>Альбомы</h2></div>${albums ? `<div class="yx-pl-grid">${albums}</div>` : `<div class="muted">Альбомов не найдено.</div>`}</div>`;
}
function viewYandexAlbum(id) {
  const k = String(id || ''); const Y = S.yandex; const al = Y.cache.albums[k];
  const back = `<button class="back-link" data-action="nav" data-view="yandex" type="button">${icon('left', 16)}Яндекс Музыка</button>`;
  if (!al) {
    if (yxErr('albums', k)) return back + `<div class="notice error">${icon('info', 18)}<div>${esc(yxErr('albums', k))}</div></div><button class="primary-btn" data-action="y-open-album" data-id="${esc(k)}" type="button">Повторить</button>`;
    return back + yandexSectionsLoading('Открываем альбом…');
  }
  const busy = Y.importing === ('album:' + k);
  const artistId = al.artistIds && al.artistIds[0];
  const artist = artistId ? `<button class="yx-link" data-action="y-open-artist" data-id="${esc(artistId)}" type="button">${esc(al.artist || '')}</button>` : esc(al.artist || '');
  return `${back}
  <div class="detail-hero"><div class="detail-cover">${coverHtml(al.cover || null, '', 210, k)}</div>
    <div class="detail-info"><div class="kicker">Альбом${al.year ? ' · ' + al.year : ''}${al.genre ? ' · ' + esc(al.genre) : ''}</div><h1>${esc(al.title || 'Альбом')}</h1>
      <div class="page-sub">${artist} · ${Number(al.trackCount || (al.tracks || []).length)} ${plural(Number(al.trackCount || (al.tracks || []).length), 'трек', 'трека', 'треков')}</div>
      <div class="page-actions" style="margin-top:16px"><button class="primary-btn" data-action="y-wave-album" data-id="${esc(k)}" type="button">${icon('wave', 18)}Волна по альбому</button><button class="ghost-btn" data-action="y-import-album" data-id="${esc(k)}" type="button" ${busy || Y.importing ? 'disabled' : ''}>${busy ? '<span class="spinner"></span>Ставим в очередь…' : icon('download', 17) + 'Скачать альбом'}</button></div>
      ${Y.lastImport ? `<div class="hint" style="margin-top:10px">${esc(Y.lastImport)}</div>` : ''}
    </div></div>
    ${yandexTrackList(al.tracks || [], 'В этом альбоме нет доступных треков')}`;
}
function viewYandexSimilar(id) {
  const k = String(id || ''); const Y = S.yandex; const list = Y.cache.similar[k];
  const back = `<button class="back-link" data-action="nav" data-view="yandex" type="button">${icon('left', 16)}Яндекс Музыка</button>`;
  const title = Y.similarTitle ? `Похожие на «${Y.similarTitle}»` : 'Похожие треки';
  if (!list) {
    if (yxErr('similar', k)) return back + `<div class="notice error">${icon('info', 18)}<div>${esc(yxErr('similar', k))}</div></div><button class="primary-btn" data-action="y-similar-track" data-id="${esc(k)}" type="button">Повторить</button>`;
    return back + yandexSectionsLoading('Ищем похожие треки…');
  }
  return `${back}<div class="page-head"><div class="ph-text"><div class="kicker">Яндекс Музыка · рекомендации</div><h1>${esc(title)}</h1><div class="page-sub">${list.length} ${plural(list.length, 'трек', 'трека', 'треков')} · ${icon('wave', 15)} можно включить волну по любому из них</div></div><div class="page-actions"><button class="primary-btn" data-action="y-wave-track" data-id="${esc(k)}" type="button">${icon('wave', 18)}Волна по исходному треку</button></div></div>
    ${yandexTrackList(list, 'Похожих треков не найдено')}`;
}

function autoDownloadsPanelHtml() {
  const items = S.autoDownloads || [];
  const sel = Number(S.autoInterval) || 60;
  const opts = [[15, 'каждые 15 минут'], [60, 'каждый час'], [360, 'каждые 6 часов'], [720, 'каждые 12 часов'], [1440, 'раз в сутки']];
  const options = opts.map(([v, label]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${label}</option>`).join('');
  const fmtNext = (v) => v ? new Date(v).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
  const list = items.length ? `<div class="autodl-list">${items.map((x) => `<div class="autodl-row"><div class="autodl-info"><b>${esc(x.name || 'YouTube')}</b><span>${esc(x.url)}</span><small>Проверка: каждые ${x.intervalMinutes < 60 ? x.intervalMinutes + ' мин' : (x.intervalMinutes % 60 ? Math.round(x.intervalMinutes / 60 * 10) / 10 + ' ч' : x.intervalMinutes / 60 + ' ч')} · следующая: ${fmtNext(x.nextAt)}${x.lastError ? ' · ошибка: ' + esc(x.lastError) : ''}</small></div><button class="ghost-btn small-btn" data-action="autodl-run" data-id="${esc(x.id)}" type="button">${icon('sync', 15)}Сейчас</button><button class="icon-btn small" data-action="autodl-remove" data-id="${esc(x.id)}" type="button" title="Убрать из автозагрузки">${icon('x', 15)}</button></div>`).join('')}</div>` : '';
  return `<div class="section autodl-section"><div class="section-head"><h2>${icon('sync', 18)} Постоянные ссылки</h2></div><div class="hint" style="margin-top:0">Добавьте ссылку на YouTube-плейлист — приложение само проверяет его по выбранному интервалу и скачивает только новые треки. Уже скачанные треки не загружаются повторно.</div><div class="dl-search-row"><input class="input" id="autoUrl" placeholder="https://www.youtube.com/playlist?list=…" value="${esc(S.autoUrl || '')}" autocomplete="off" spellcheck="false"><select class="input" id="autoInterval" style="max-width:185px">${options}</select><button class="primary-btn" data-action="autodl-add" type="button">${icon('plus', 16)}Добавить</button></div>${list}</div>`;
}

function viewDownloads() {
  const tab = S.dlTab;
  const tabs = `<div class="dl-tabs"><button class="dl-tab ${tab === 'youtube' ? 'active' : ''}" data-action="dl-tab" data-tab="youtube">${icon('yt', 17)}YouTube</button><button class="dl-tab ${tab === 'yandex' ? 'active' : ''}" data-action="dl-tab" data-tab="yandex">${icon('music', 16)}Яндекс Музыка</button><button class="dl-tab ${tab === 'link' ? 'active' : ''}" data-action="dl-tab" data-tab="link">${icon('link', 16)}Ссылка</button></div>`;
  let panel = '';
  if (tab === 'youtube') {
    panel += `<div class="dl-search-row"><input class="input" id="ytQuery" placeholder="Что найти на YouTube: исполнитель, трек…" value="${esc(S.ytQuery)}" autocomplete="off"><button class="primary-btn" data-action="yt-search" type="button" ${S.ytBusy ? 'disabled' : ''}>${S.ytBusy ? '<span class="spinner"></span>' : icon('search', 17)}Найти</button></div>`;
    if (S.ytResults) {
      panel += S.ytResults.length ? `<div class="search-results">${S.ytResults.map((r, i) => `<div class="sr-row">${coverHtml(null, '', 54, r.videoId)}<div class="sr-main"><div class="sr-title">${esc(r.title)}</div><div class="sr-sub">${esc(r.artist)}${r.views ? ' · ' + Number(r.views).toLocaleString('ru-RU') + ' просмотров' : ''}</div></div><div class="sr-dur">${fmtTime(r.duration)}</div><button class="ghost-btn small-btn" data-action="dl-yt" data-index="${i}" type="button">${icon('download', 15)}Скачать</button></div>`).join('')}</div>` : `<div class="notice">Ничего не найдено. Попробуйте другой запрос.</div>`;
    } else {
      panel += `<div class="notice">${icon('info', 18)}<div>Найдите трек на YouTube или вставьте ссылку на видео / плейлист во вкладке «Ссылка». Скачается лучший доступный звук в MP3 с обложкой и тегами.</div></div>`;
    }
  } else if (tab === 'yandex') {
    if (!S.state?.yandexConnected) {
      panel += `<div class="notice warn">${icon('user', 18)}<div>Яндекс Музыка не подключена. Войдите в аккаунт Яндекса в Настройках — по коду с телефона или вставив токен.</div><button class="primary-btn small-btn" data-action="nav" data-view="settings" type="button">Открыть настройки</button></div>`;
    } else {
      panel += `<div class="dl-search-row"><input class="input" id="yxQuery" placeholder="Что найти в Яндекс Музыке: исполнитель, трек…" value="${esc(S.yxQuery)}" autocomplete="off"><button class="primary-btn" data-action="yx-search" type="button" ${S.yxBusy ? 'disabled' : ''}>${S.yxBusy ? '<span class="spinner"></span>' : icon('search', 17)}Найти</button></div>`;
      if (S.yxResults) {
        panel += S.yxResults.length ? `<div class="search-results">${S.yxResults.map((r, i) => `<div class="sr-row"><div class="cover" style="--h:${hashHue(r.yandexId)}">${r.cover ? `<img src="${esc(r.cover)}" alt="" loading="lazy" onerror="this.remove()">` : `<span class="ph">${icon('music', 20)}</span>`}</div><div class="sr-main"><div class="sr-title">${esc(r.title)}</div><div class="sr-sub">${esc(r.artist)}${r.album ? ' · ' + esc(r.album) : ''}${r.available === false ? ' · недоступно' : ''}</div></div><div class="sr-dur">${fmtTime(r.duration)}</div><button class="ghost-btn small-btn" data-action="dl-yx" data-index="${i}" type="button" ${r.available === false ? 'disabled' : ''}>${icon('download', 15)}Скачать</button></div>`).join('')}</div>` : `<div class="notice">Ничего не найдено. Попробуйте другой запрос.</div>`;
      } else {
        panel += `<div class="notice">${icon('info', 18)}<div>Поиск идёт по каталогу Яндекс Музыки через ваш аккаунт. Качество выбирается в Настройках: lossless (FLAC) доступен с подпиской Плюс. Также можно вставить ссылку на трек, альбом или плейлист во вкладке «Ссылка».</div></div>`;
      }
    }
  } else {
    panel += `<div class="dl-top"><input class="input" id="linkUrl" placeholder="https://music.yandex.ru/album/…  или  https://www.youtube.com/watch?v=…" value="${esc(S.linkUrl)}" autocomplete="off" spellcheck="false"><button class="primary-btn" data-action="dl-link" type="button">${icon('download', 17)}Скачать</button></div>
    <div class="notice">${icon('link', 18)}<div>Поддерживаются ссылки: YouTube (видео, плейлист, канал), YouTube Music, Яндекс Музыка (трек, альбом, плейлист — включая ссылки вида music.yandex.ru/playlists/ps.…), а также SoundCloud, VK и другие площадки, которые умеет yt-dlp. Ссылка на Яндекс Музыку обрабатывается через подключённый аккаунт.</div></div>`;
  }
  const active = S.dlStats ? (S.dlStats.active + S.dlStats.queued) : S.jobs.filter((j) => ['queued', 'resolving', 'downloading', 'tagging'].includes(j.status)).length;
  return `<div class="page-head"><div class="ph-text"><div class="kicker">Пополняем фонотеку</div><h1>Загрузки</h1><div class="page-sub">Треки сохраняются на диск в папку музыки и сразу попадают в медиатеку</div></div></div>
    ${tabs}${panel}
    ${autoDownloadsPanelHtml()}
    <div class="section"><div class="section-head"><h2>Очередь и история${active ? ` · ${active} в работе` : ''}</h2></div><div class="jobs" id="jobsList">${jobsListHtml()}</div></div>`;
}

// ---------- синхронизация ----------
function syncStatsDesktop() {
  const st = S.state;
  if (!st) return '';
  return `<div class="stat-row"><div class="stat"><b>${st.counts.tracks}</b><span>треков в медиатеке</span></div><div class="stat"><b>${fmtBytes(st.counts.bytes)}</b><span>объём музыки</span></div><div class="stat"><b>${st.pinSet ? 'PIN' : 'открыта'}</b><span>защита синхронизации</span></div></div>`;
}
function viewSyncDesktop() {
  const st = S.state || { addresses: [], port: 8740, counts: { tracks: 0, bytes: 0 } };
  const addrs = st.addresses || [];
  const addrHtml = addrs.length ? addrs.map((a, i) => `<div class="sync-addr"><div style="flex:1;min-width:0"><small>${esc(a.name)}</small><code>http://${esc(a.address)}:${st.port}/</code></div><button class="icon-btn small" data-action="copy" data-text="http://${esc(a.address)}:${st.port}/" title="Скопировать адрес" aria-label="Скопировать адрес">${icon('copy', 16)}</button></div>`).join('')
    : `<div class="notice warn">Не удалось определить адрес в локальной сети. Проверьте подключение к Wi-Fi.</div>`;
  const qrHtml = st.syncQr ? `<div class="sync-qr"><div class="sync-qr-code">${qrSvgFor(st.syncQr)}</div><div class="sync-qr-text"><b>${icon('qr', 17)} QR-код для синхронизации</b><span>На телефоне открой Spectra Music → «Синхронизация» → «Сканировать QR с компьютера». Адрес${st.pinSet ? ' и PIN' : ''} подставятся сами.</span></div></div>` : '';
  return `<div class="page-head"><div class="ph-text"><div class="kicker">Телефон рядом</div><h1>Синхронизация</h1><div class="page-sub">Треки копируются с этого компьютера на телефон по вашей Wi-Fi сети — без облака и интернета</div></div></div>
  <div class="sync-hero">
    <div class="sync-card"><h2>${icon('wifi', 19)} Как подключить телефон</h2>
      <ol class="steps">
        <li>Установите <b>Spectra Music</b> на Android (файл APK — в папке с приложением или на рабочем столе).</li>
        <li>Подключите телефон и компьютер к <b>одной Wi-Fi сети</b>.</li>
        <li>Откройте на телефоне раздел <b>«Синхронизация»</b> и нажмите «Найти в сети» — Spectra Music сам найдёт этот компьютер. Либо введите адрес вручную:</li>
      </ol>
      ${addrHtml}
      ${qrHtml}
      ${syncStatsDesktop()}
    </div>
    <div class="sync-card"><h2>${icon('info', 19)} Что синхронизируется</h2>
      <p class="muted" style="margin:0 0 12px;line-height:1.6">На телефон скачиваются все треки медиатеки, их обложки и метаданные, а также плейлисты. На телефоне музыка доступна <b>офлайн</b>: интернет и компьютер для прослушивания не нужны.</p>
      <p class="muted" style="margin:0 0 12px;line-height:1.6">Повторная синхронизация скачивает только новое. Если трек удалён из медиатеки на компьютере, он удалится и с телефона при следующей синхронизации.</p>
      <p class="muted" style="margin:0;line-height:1.6">Скачивание с YouTube и Яндекс Музыки, поиск и изменение плейлистов пока доступны только на компьютере. Придумайте PIN в Настройках, чтобы посторонние в сети не могли забирать ваши треки.</p>
      <div style="margin-top:16px"><button class="ghost-btn" data-action="nav" data-view="settings" type="button">${icon('settings', 17)}Настройки синхронизации</button></div>
    </div>
  </div>
  <div class="sync-card"><h2>${icon('smartphone', 19)} Android — офлайн-плеер</h2>
  <p class="muted" style="margin:0;line-height:1.6">На телефоне работает тот же интерфейс: медиатека, артисты, альбомы, плейлисты, избранное и плеер. Откройте раздел «Синхронизация» на телефоне, выберите этот компьютер и нажмите «Синхронизировать».</p>
  <p class="muted" style="margin:12px 0 0;line-height:1.6"><b>Обновление приложения:</b> APK телефона лежит на компьютере — в разделе «Синхронизация» на телефоне появится кнопка «Установить обновление», если версия на ПК новее. Скачать и установить его можно прямо оттуда, по той же Wi‑Fi сети.</p>
  ${st.apk ? `<div class="notice" style="margin-top:14px">${icon('download', 18)}<div>APK для телефона: <b>версия ${esc(st.apk.version)}</b> (код ${st.apk.versionCode}), ${fmtBytes(st.apk.size)}. Он отдаётся телефону по адресу <code>/api/apk</code> (с PIN, если он задан).</div></div>` : `<div class="notice warn" style="margin-top:14px">${icon('info', 18)}<div>APK для телефона не найден в этой сборке — установить новый файл можно с рабочего стола (SpectraMusic…apk).</div></div>`}
  ${st.tools && (!st.tools.ytdlp || !st.tools.ffmpeg) ? `<div class="notice error" style="margin-top:14px">${icon('info', 18)}Не найдены yt-dlp или ffmpeg — скачивание может не работать.</div>` : ''}
  <div class="row" style="margin-top:12px"><button class="ghost-btn small-btn" data-action="open-reports" type="button">${icon('upload', 15)}Отчёты об ошибках с телефона: ${st.reportsCount || 0}</button></div>
  </div>`;
}

function viewSyncAndroid() {
  const A = S.android, sy = A.sync;
  const n = S.library.tracks.length;
  let prog = '';
  if (sy.active || sy.phase === 'done' || sy.phase === 'error') {
    const total = sy.total || 0;
    const pct = sy.phase === 'done' ? 100 : (total ? Math.round((sy.done / total) * 100) : 0);
    prog = `<div class="sync-progress" id="syncProgress">
      <div class="line"><span id="syncDone">${sy.done} из ${sy.total} ${plural(sy.total || 0, 'трек', 'трека', 'треков')}</span><span id="syncPct">${sy.phase === 'error' ? 'ошибка' : (sy.phase === 'manifest' ? 'получаем список…' : pct + '%')}</span></div>
      <div class="progress ${sy.phase === 'manifest' ? 'indeterminate' : ''}"><div id="syncFill" style="width:${pct}%"></div></div>
      <div class="sync-current" id="syncCurrent">${sy.phase === 'error' ? esc(sy.error) : esc(sy.current || (sy.phase === 'done' ? 'Готово! Все треки на телефоне.' : ''))}</div></div>`;
  } else if (A.lastSync) {
    prog = `<div class="status-line">${icon('check', 16)}<span class="ok">Последняя синхронизация: ${esc(fmtDate(A.lastSync))}</span></div>`;
  }
  const servers = A.discovered.length ? `<div class="row" style="margin-top:10px">${A.discovered.map((s) => `<button class="ghost-btn small-btn" data-action="use-server" data-url="${esc(s.url)}" type="button">${icon('wifi', 15)}${esc(s.name)} · ${esc(s.address)}</button>`).join('')}</div>` : '';
  // ---- обновление приложения (APK) с компьютера ----
  let myVer = ''; let myCode = 0;
  try { myVer = NATIVE.getVersion ? NATIVE.getVersion() : ''; myCode = NATIVE.getVersionCode ? Number(NATIVE.getVersionCode()) : 0; } catch { /* ignore */ }
  const up = A.update || { status: '', progress: 0, error: '' };
  const apk = A.apkInfo || null;
  let updBlock = '';
  if (!A.serverUrl) {
    updBlock = `<div class="hint">Укажите компьютер или найдите его в сети — здесь появится кнопка обновления приложения, если на компьютере лежит более новый APK.</div>`;
  } else if (!apk) {
    updBlock = `<div class="hint">Проверяем наличие APK на компьютере… Если его нет в сборке, обновить приложение можно вручную файлом с рабочего стола. <button class="ghost-btn small-btn" data-action="check-apk-update" type="button">Проверить</button></div>`;
  } else if (apk.versionCode <= myCode) {
    updBlock = `<div class="status-line">${icon('check', 16)}<span class="ok">У тебя последняя версия — ${esc(myVer || String(myCode))}. На компьютере тоже ${esc(apk.version)}.</span></div>`;
  } else if (up.status === 'downloading' || up.status === 'installing' || up.status === 'permission' || up.status === 'error') {
    const pct = Math.round((up.progress || 0) * 100);
    const label = up.status === 'downloading' ? `Скачиваем обновление ${apk.version}… ${pct}%`
      : up.status === 'installing' ? 'Установщик открыт — нажмите «Установить» / «Обновить» в системном окне.'
      : up.status === 'permission' ? 'Разреши установку из этого приложения в открывшихся настройках, вернись и нажми «Установить обновление» ещё раз.'
      : 'Ошибка обновления: ' + (up.error || 'не удалось скачать');
    updBlock = `<div class="upd-box">
      <div class="upd-title">Обновление Spectra Music: ${esc(myVer || myCode)} → <b>${esc(apk.version)}</b> (${fmtBytes(apk.size)})</div>
      <div class="progress" style="margin-top:10px"><div style="width:${up.status === 'downloading' ? pct : (up.status === 'error' ? 0 : 100)}%"></div></div>
      <div class="sync-current" style="color:${up.status === 'error' ? '#ff9b9b' : ''}">${esc(label)}</div>
      ${(up.status === 'error' || up.status === 'permission' || up.status === 'installing') ? `<div class="row" style="margin-top:10px"><button class="primary-btn small-btn" data-action="android-update" type="button">${icon('download', 16)}${up.status === 'error' ? 'Попробовать снова' : up.status === 'installing' ? 'Открыть установщик ещё раз' : 'Установить обновление'}</button></div>` : ''}
    </div>`;
  } else {
    updBlock = `<div class="upd-box">
      <div class="upd-title">Доступно обновление: ${esc(myVer || String(myCode))} → <b>${esc(apk.version)}</b></div>
      <div class="hint" style="margin-top:6px">APK скачается с компьютера по Wi‑Fi (${fmtBytes(apk.size)}), затем откроется системный установщик.</div>
      <div class="row" style="margin-top:12px"><button class="primary-btn" data-action="android-update" type="button">${icon('download', 18)}Установить обновление</button></div>
    </div>`;
  }
  return `${IS_TV ? `<div class="sync-card tv-update-card" style="margin-bottom:18px"><h2>${icon('download', 19)} Обновление приложения на ТВ</h2><div class="hint" style="margin-bottom:10px">Версия на ТВ: <b>${esc(myVer || String(myCode))}</b> (код ${myCode}).</div>${updBlock}</div>` : ''}<div class="page-head"><div class="ph-text"><div class="kicker">${IS_TV ? 'Телевизор + компьютер' : 'Телефон + компьютер'}</div><h1>Синхронизация</h1><div class="page-sub">Треки копируются с компьютера по Wi-Fi — потом слушайте офлайн</div></div></div>
  <div class="sync-hero" style="grid-template-columns:1fr">
    <div class="sync-card">
      <h2>${icon('wifi', 19)} Компьютер в сети</h2>
      <div class="field" style="margin-top:6px"><label>Адрес сервера</label><div class="row"><input class="input" id="serverUrlInput" placeholder="http://192.168.1.10:8740" value="${esc(A.serverUrl)}" autocomplete="off" spellcheck="false" inputmode="url"><button class="ghost-btn" data-action="discover" type="button" ${A.discovering ? 'disabled' : ''}>${A.discovering ? '<span class="spinner"></span>' : icon('wifi', 17)}Найти в сети</button></div>
      <div class="hint">Включите Spectra Music на компьютере и убедитесь, что оба устройства в одной Wi-Fi сети. Адрес компьютера показан у него в разделе «Синхронизация».</div>${servers}<div class="row" style="margin-top:10px">${IS_TV ? `<button class="primary-btn small-btn" data-action="tv-pair-open" type="button">${icon('qr', 16)}Подключить с телефона по QR</button>` : `<button class="ghost-btn small-btn" data-action="scan-qr" type="button">${icon('qr', 16)}Сканировать QR (ПК или ТВ)</button>`}</div></div>
      <div class="field"><label>PIN синхронизации (если задан на компьютере)</label><input class="input" id="syncPinInput" placeholder="4–8 цифр" value="${esc(A.pin)}" inputmode="numeric" autocomplete="off"></div>
      <div class="row" style="margin-top:16px">
        ${sy.active ? `<button class="ghost-btn" data-action="stop-sync" type="button">${icon('x', 17)}Остановить</button>` : `<button class="primary-btn" data-action="start-sync" type="button">${icon('sync', 18)}Синхронизировать</button>`}
        ${A.serverUrl && !sy.active ? `<button class="ghost-btn" data-action="open-server" type="button">${icon('external', 16)}Проверить связь</button>` : ''}
      </div>
      <div class="row" style="margin-top:10px">
        <button class="ghost-btn small-btn" data-action="check-files" type="button">${icon('check', 16)}Проверить файлы</button>
        <button class="ghost-btn small-btn" data-action="send-report" type="button">${icon('upload', 16)}Отправить отчёт об ошибках на ПК</button>
        <button class="ghost-btn small-btn" data-action="nav" data-view="downloads" type="button">${icon('download', 16)}Скачать с YouTube</button>
      </div>
      ${prog}
      <div class="stat-row"><div class="stat"><b>${n}</b><span>треков на телефоне</span></div><div class="stat"><b>${A.manifest?.tracks?.length ?? '—'}</b><span>в библиотеке ПК</span></div><div class="stat"><b>${A.lastSync ? esc(new Date(A.lastSync).toLocaleDateString('ru-RU')) : '—'}</b><span>последняя синхронизация</span></div></div>
      ${lyricsSyncBoxHtml()}
      <div class="upd-section"><h2 style="font-size:20px;margin-bottom:8px">${icon('download', 19)} Обновление приложения</h2>
        <div class="hint" style="margin-bottom:10px">Версия на телефоне: <b>${esc(myVer || String(myCode))}</b> (код ${myCode}).</div>
        ${updBlock}
      </div>
    </div>
    <div class="sync-card">
      <h2>${icon('info', 19)} Как это работает</h2>
      <ol class="steps">
        <li>На телефоне откройте этот раздел, нажмите «Найти в сети» или впишите адрес с экрана компьютера.</li>
        <li>Нажмите «Синхронизировать» — скачаются новые треки, обложки и плейлисты.</li>
        <li>Слушайте музыку без интернета: медиатека на телефоне работает офлайн.</li>
      </ol>
      <p class="muted" style="margin:14px 0 0;line-height:1.6">Скачивание с YouTube и Яндекс Музыки и добавление треков — на компьютере. Чтобы обновить музыку на телефоне, снова нажмите «Синхронизировать», когда будете в той же сети.</p>
    </div>
  </div>`;
}

function viewSync() { return IS_ANDROID ? viewSyncAndroid() : viewSyncDesktop(); }

function lyricsSyncBoxHtml() {
  const L = S.android.lyrics || {};
  return `<div class="lyrics-sync-box" id="lyricsSyncBox">
    <div class="lyrics-sync-head">
      <div class="lyrics-sync-info">
        <div class="lyrics-sync-title">${icon('lyrics', 17)}<span>Тексты песен</span></div>
        <div class="hint">Скачанные тексты хранятся на телефоне и открываются без компьютера. В памяти: <b id="lyricsSavedCount">${Number(L.count) || 0}</b>.</div>
      </div>
      <button class="ghost-btn small-btn" id="lyricsDownloadBtn" data-action="lyrics-download-all" type="button">${icon('lyrics', 16)}Скачать тексты</button>
    </div>
    <div class="lyrics-sync-progress" id="lyricsSyncProgress" style="display:none">
      <div class="progress" style="margin-top:10px"><div id="lyricsSyncBar" style="width:0%"></div></div>
      <div class="sync-current" id="lyricsSyncText"></div>
    </div>
  </div>`;
}

function updateLyricsSyncUI() {
  if (!IS_ANDROID) return;
  const L = S.android.lyrics || {};
  const btn = document.getElementById('lyricsDownloadBtn');
  if (btn) {
    btn.innerHTML = icon(L.active ? 'x' : 'lyrics', 16) + (L.active ? 'Остановить' : 'Скачать тексты');
    btn.disabled = !!(L.active && L.cancel);
  }
  const cnt = document.getElementById('lyricsSavedCount'); if (cnt) cnt.textContent = String(Number(L.count) || 0);
  const prog = document.getElementById('lyricsSyncProgress');
  const bar = document.getElementById('lyricsSyncBar');
  const txt = document.getElementById('lyricsSyncText');
  if (!prog || !bar || !txt) return;
  const show = !!(L.active || L.finished || L.error);
  prog.style.display = show ? '' : 'none';
  if (!show) return;
  let pct = 0, text = '', err = false;
  if (L.active) {
    pct = L.total ? Math.round((L.done / L.total) * 100) : 0;
    text = `Скачиваем тексты: ${L.done} из ${L.total}` + (L.current ? ' · ' + L.current : '');
  } else if (L.error) {
    pct = L.total ? Math.round((L.done / L.total) * 100) : 0;
    text = L.error;
    err = true;
  } else {
    pct = 100;
    const count = Number(L.count) || 0;
    text = `Готово. В памяти: ${count} ${plural(count, 'текст', 'текста', 'текстов')}` + (L.missing ? `, нет текста у ${L.missing}` : '') + (L.failed ? `, ошибок: ${L.failed}` : '');
  }
  bar.style.width = pct + '%';
  txt.textContent = text;
  txt.style.color = err ? '#ff9b9b' : '';
}

async function refreshLyricsCacheInfo() {
  if (!IS_ANDROID) return;
  try {
    S.android.lyrics.count = await lyricsLocal.count();
    if (S.view === 'sync') updateLyricsSyncUI();
  } catch { /* ignore */ }
}

/** Скачивает с ПК тексты для всех треков на телефоне и складывает в IndexedDB — после этого ПК не нужен. */
async function downloadAllLyrics() {
  if (!IS_ANDROID) return;
  const L = S.android.lyrics;
  if (L.active) { L.cancel = true; updateLyricsSyncUI(); return; }
  if (!String(S.android.serverUrl || '').trim()) { toast('Сначала укажите адрес компьютера и синхронизируйтесь', 'error'); return; }
  const tracks = (S.library.tracks || []).slice();
  if (!tracks.length) { toast('На телефоне пока нет треков — сначала синхронизируйте музыку', 'error'); return; }
  Object.assign(L, { active: true, cancel: false, done: 0, total: tracks.length, saved: 0, missing: 0, failed: 0, current: '', error: '', finished: false });
  updateLyricsSyncUI();
  let stopped = false;
  for (const t of tracks) {
    if (L.cancel) { stopped = true; break; }
    L.current = t.title;
    try {
      const have = await lyricsLocal.get(t.id);
      if (have && have.text) { L.done++; if (L.done % 3 === 0) updateLyricsSyncUI(); continue; }
      const r = await androidFetch('/api/tracks/' + encodeURIComponent(t.id) + '/lyrics', { timeout: 30000 });
      const ok = await lyricsLocal.put({ trackId: t.id, text: r.text || '', synced: !!r.synced, writers: r.writers || [], fetchedAt: Date.now(), source: 'yandex' });
      if (ok) L.saved++; else L.failed++;
    } catch (e) {
      if (e.code === 'NO_LYRICS' || e.status === 404) L.missing++;
      else if (e.code === 'PIN_REQUIRED') { L.error = 'Неверный PIN синхронизации — скачивание остановлено'; L.failed++; break; }
      else if (e.code === 'NO_TOKEN' || e.code === 'UNAUTHORIZED' || e.status === 401) { L.error = 'Яндекс Музыка не подключена на компьютере — скачивание остановлено'; L.failed++; break; }
      else if (e.code === 'NETWORK' || e.code === 'TIMEOUT') { L.error = 'Нет связи с компьютером — скачивание остановлено'; L.failed++; break; }
      else L.failed++;
    }
    L.done++;
    if (L.done % 3 === 0) updateLyricsSyncUI();
  }
  L.active = false; L.current = ''; L.finished = true; L.cancel = false;
  if (stopped && !L.error) L.error = 'Скачивание остановлено';
  L.count = await lyricsLocal.count();
  updateLyricsSyncUI();
  toast(L.error ? L.error : `Тексты сохранены: ${L.count}`, L.error ? 'error' : 'ok');
}

// ============================================================ QR-код синхронизации и сканер в Android-приложении
function qrSvgFor(text) {
  try {
    if (typeof qrcode !== 'function' || !text) return '';
    const qr = qrcode(0, 'M');
    qr.addData(String(text));
    qr.make();
    const n = qr.getModuleCount(); const quiet = 2; const size = n + quiet * 2;
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + quiet},${r + quiet}h1v1h-1z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="QR-код для синхронизации"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  } catch { return ''; }
}
const qrScan = { stream: null, timer: 0 };
function stopQrScanner() {
  if (qrScan.timer) { clearInterval(qrScan.timer); qrScan.timer = 0; }
  try { if (qrScan.stream) qrScan.stream.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
  qrScan.stream = null;
}
function parseSyncQr(text) {
  if (!text) return null;
  const raw = String(text).trim();
  try {
    const j = JSON.parse(raw);
    if (j && j.t === 'spectra-sync' && typeof j.url === 'string' && /^https?:\/\//i.test(j.url)) return { url: j.url, pin: typeof j.pin === 'string' ? j.pin : '' };
    if (j && j.t === 'spectra-tv-pair' && typeof j.ip === 'string' && Number(j.port)) return { tvPair: true, ip: j.ip, port: Math.round(Number(j.port)) };
  } catch { /* not json */ }
  if (/^https?:\/\//i.test(raw)) return { url: raw, pin: '' };
  return null;
}
function applySyncQr(text) {
  const p = parseSyncQr(text);
  if (!p) { toast('Это не QR-код синхронизации Spectra Music', 'error'); return false; }
  if (p.tvPair) {
    if (!IS_ANDROID || !NATIVE || typeof NATIVE.sendTvPairing !== 'function') { toast('Передать адрес на ТВ можно только с телефона Spectra Music', 'error'); return false; }
    if (!S.android.serverUrl) { toast('Сначала подключи телефон к компьютеру в разделе «Синхронизация»', 'error'); return false; }
    const sent = NATIVE.sendTvPairing(p.ip, p.port, S.android.serverUrl.replace(/\/+$/, ''), S.android.pin || '');
    toast(sent ? 'Адрес отправлен телевизору — смотри экран ТВ' : 'Не удалось отправить адрес телевизору', sent ? 'ok' : 'error');
    return sent;
  }
  S.android.serverUrl = p.url.replace(/\/+$/, '');
  S.android.pin = /^\d{4,8}$/.test(p.pin) ? p.pin : '';
  try { localStorage.setItem('om_server', S.android.serverUrl); localStorage.setItem('om_pin', S.android.pin); } catch { /* ignore */ }
  const si = document.getElementById('serverUrlInput'); if (si) si.value = S.android.serverUrl;
  const pi = document.getElementById('syncPinInput'); if (pi) pi.value = S.android.pin;
  toast(p.pin ? 'QR считан: адрес и PIN подставлены' : 'QR считан: адрес компьютера подставлен', 'ok');
  refreshAndroidApkInfo();
  return true;
}
function openTvPairModal() {
  if (!IS_TV || !NATIVE) return;
  try {
    const ip = String(NATIVE.getLanIp ? NATIVE.getLanIp() : '').trim();
    if (!ip) { toast('Не удалось определить IP телевизора', 'error'); return; }
    const port = 8762;
    const started = !!(NATIVE.startTvPairing && NATIVE.startTvPairing());
    if (!started) { toast('Не удалось включить приём на ТВ', 'error'); return; }
    const payload = JSON.stringify({ t: 'spectra-tv-pair', ip, port });
    S.modal = { type: 'tv-pair' };
    openModal(`<h3>${icon('qr', 19)} Подключить с телефона</h3><div style="width:min(80vmin,900px);margin:12px auto;background:#fff;padding:12px;border-radius:18px">${qrSvgFor(payload)}</div><div class="hint" style="text-align:center">На телефоне: Spectra Music → Синхронизация → «Сканировать QR (ПК или ТВ)» — наведи камеру на этот код. Телефон должен быть уже подключён к компьютеру.</div><div class="hint" style="text-align:center">IP телевизора: <b>${esc(ip)}</b> · порт ${port}</div><div class="modal-actions"><button class="ghost-btn small-btn" data-action="modal-close" type="button">Закрыть</button></div>`);
  } catch (e) { toast('Ошибка QR: ' + (e && e.message ? e.message : e), 'error'); }
}

function waitCameraPermission() {
  if (!IS_ANDROID || !NATIVE) return Promise.resolve(false);
  try { if (NATIVE.hasCameraPermission && NATIVE.hasCameraPermission()) return Promise.resolve(true); } catch { /* ignore */ }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok) => { if (settled) return; settled = true; S.cameraPermResolve = null; resolve(!!ok); };
    S.cameraPermResolve = finish;
    try { NATIVE.requestCameraPermission(); } catch { finish(false); return; }
    setTimeout(() => finish(false), 90000);
  });
}
async function openQrScanner() {
  if (!IS_ANDROID) return;
  stopQrScanner();
  openModal(`<h3>Сканировать QR для синхронизации</h3>
    <div class="qr-scan-wrap"><video id="qrVideo" playsinline muted></video><div class="qr-scan-frame" aria-hidden="true"></div></div>
    <div id="qrScanStatus" class="hint" style="margin-top:10px">Наведите камеру на QR-код с экрана компьютера или телевизора.</div>
    <div class="modal-actions"><button class="ghost-btn small-btn" data-action="modal-close" type="button">Закрыть</button></div>`);
  const statusEl = document.getElementById('qrScanStatus');
  const ok = await waitCameraPermission();
  if (!document.getElementById('qrVideo')) return;
  if (!ok) { if (statusEl) statusEl.textContent = 'Нет разрешения на камеру. Разрешите камеру для Spectra Music в настройках Android и попробуйте снова.'; return; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { if (statusEl) statusEl.textContent = 'Камера недоступна в этой версии WebView.'; return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } });
    if (!document.getElementById('qrVideo')) { stream.getTracks().forEach((t) => t.stop()); return; }
    qrScan.stream = stream;
    const video = document.getElementById('qrVideo');
    video.srcObject = stream;
    try { await video.play(); } catch { /* ignore */ }
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (statusEl) statusEl.textContent = 'Наводим камеру…';
    qrScan.timer = setInterval(() => {
      try {
        if (!document.getElementById('qrVideo') || !video.videoWidth) return;
        const w = Math.min(640, video.videoWidth); const h = Math.round(video.videoHeight * w / video.videoWidth);
        canvas.width = w; canvas.height = h; ctx.drawImage(video, 0, 0, w, h);
        const img = ctx.getImageData(0, 0, w, h);
        if (typeof jsQR !== 'function') return;
        const code = jsQR(img.data, w, h, { inversionAttempts: 'attemptBoth' });
        if (code && code.data) {
          if (parseSyncQr(code.data)) { stopQrScanner(); closeModal(); applySyncQr(code.data); }
          else { const s = document.getElementById('qrScanStatus'); if (s) s.textContent = 'Видим QR, но это не код Spectra Music. Покажите QR из раздела «Синхронизация» на компьютере.'; }
        }
      } catch { /* ignore frame */ }
    }, 180);
  } catch (e) {
    if (statusEl) statusEl.textContent = 'Не удалось открыть камеру: ' + (e && e.message ? e.message : e);
    stopQrScanner();
  }
}

// ============================================================ Игровая: Bullet! (таймер) и «Кровь на часовой башне» (музыка фаз)
function ensureGameShape(g) {
  const x = g && typeof g === 'object' ? g : {};
  x.bullet = x.bullet && typeof x.bullet === 'object' ? x.bullet : {};
  if (typeof x.bullet.roundSeconds !== 'number') x.bullet.roundSeconds = 180;
  if (typeof x.bullet.preludeSeconds !== 'number') x.bullet.preludeSeconds = 5;
  if (typeof x.bullet.endingSeconds !== 'number') x.bullet.endingSeconds = 10;
  if (typeof x.bullet.shuffle !== 'boolean') x.bullet.shuffle = false;
  x.clocktower = x.clocktower && typeof x.clocktower === 'object' ? x.clocktower : {};
  if (!Array.isArray(x.clocktower.scenarios)) x.clocktower.scenarios = [];
  for (const s of x.clocktower.scenarios) { if (!s.music || typeof s.music !== 'object') s.music = {}; }
  if (!x.clocktower.scenarios.some((s) => s.id === x.clocktower.activeScenarioId)) x.clocktower.activeScenarioId = x.clocktower.scenarios[0]?.id || null;
  return x;
}
async function refreshGame() {
  if (IS_ANDROID) {
    // на телефоне настройки игр хранятся локально (серверный /api/game доступен только с ПК)
    try { const raw = localStorage.getItem('om_game_android'); if (raw) S.game = ensureGameShape(JSON.parse(raw)); } catch { /* ignore */ }
    if (!S.game) S.game = ensureGameShape({});
    if (!S.game.clocktower.scenarios.length) { S.game.clocktower.scenarios = [{ id: 'main', name: 'Основной сценарий', music: {} }]; S.game.clocktower.activeScenarioId = 'main'; }
    return;
  }
  try { const r = await api('/api/game'); S.game = ensureGameShape(r.game || {}); }
  catch { if (!S.game) S.game = ensureGameShape({}); }
}
async function saveGameConfig(mutator) {
  const g = ensureGameShape(JSON.parse(JSON.stringify(S.game || {})));
  try { mutator(g); } catch { /* ignore */ }
  if (IS_ANDROID) {
    S.game = ensureGameShape(g);
    try { localStorage.setItem('om_game_android', JSON.stringify(S.game)); } catch { /* ignore */ }
    if (S.view === 'game') renderView();
    return;
  }
  try {
    const r = await api('/api/game', { method: 'POST', body: { game: g } });
    S.game = ensureGameShape(r.game || g);
    if (S.view === 'game') renderView();
  } catch (e) { toast(e.message || 'Не удалось сохранить игровые настройки', 'error'); }
}
function gameBulletCfg() { return ensureGameShape(S.game || {}).bullet; }
function bulletPlaylist() {
  const b = gameBulletCfg();
  const pls = S.library.playlists || [];
  return pls.find((p) => p.id === b.playlistId) || pls.find((p) => /bullet|буллет/i.test(p.name)) || null;
}
function bulletPlaylistIds() { const pl = bulletPlaylist(); return pl ? pl.trackIds.filter((id) => trackById(id)) : []; }
function bulletTimerSeconds() { return Math.max(5, Math.min(3600, Number(gameBulletCfg().roundSeconds) || 180)); }
function bulletPreludeSeconds() { return Math.max(0, Math.min(60, Number(gameBulletCfg().preludeSeconds ?? 5))); }
function bulletEndingSeconds() { return Math.max(0, Math.min(60, Number(gameBulletCfg().endingSeconds ?? 10))); }

function ensureBulletTicker() { if (S.bullet.timer) return; S.bullet.timer = setInterval(bulletTick, 100); }
function bulletTimeline() { const pre = bulletPreludeSeconds(), main = bulletTimerSeconds(), end = bulletEndingSeconds(); return { pre, main, end, mainStart: pre, mainEnd: pre + main, total: pre + main + end }; }
function bulletPhaseAt(t) { const T = bulletTimeline(); return t < T.mainStart ? 'prelude' : (t < T.mainEnd ? 'running' : 'ending'); }
/** Порядок раундов: обычный (как в плейлисте) или перемешанный без повторов до конца круга. */
function bulletRoundOrder() {
  const ids = bulletPlaylistIds();
  if (!gameBulletCfg().shuffle) return ids;
  const b = S.bullet;
  if (!Array.isArray(b.order) || b.order.length !== ids.length || b.order.some((id) => !ids.includes(id))) b.order = ctShuffled(ids);
  return b.order.slice();
}
function bulletStartRound(index, round) {
  const ids = bulletRoundOrder();
  if (!ids.length) { toast('Сначала выберите плейлист для Bullet! в настройках ниже'); return; }
  const idx = ((index % ids.length) + ids.length) % ids.length;
  P.shuffle = false;
  P.queue = ids.slice();
  P.index = idx;
  P.history = []; P.shuffleFuture = [];
  loadCurrent(true);
  try { audio.currentTime = 0; } catch { /* ignore */ }
  const b = S.bullet;
  const T = bulletTimeline();
  b.phase = T.pre > 0 ? 'prelude' : 'running';
  b.index = idx; b.round = round || b.round || 1; b.paused = false;
  ensureBulletTicker();
  document.body.classList.add('bullet-mode');
  updateBulletUI();
}
function bulletPrimary() {
  const b = S.bullet;
  if (b.phase === 'idle') { b.round = 0; b.order = null; bulletStartRound(0, 1); return; }
  if (b.phase === 'ready') {
    const order = bulletRoundOrder();
    let next = b.index + 1;
    if (next >= order.length) { if (gameBulletCfg().shuffle) b.order = null; next = 0; }
    bulletStartRound(next, (b.round || 0) + 1);
    return;
  }
}
function bulletRestart() { const b = S.bullet; if (b.index < 0) return; bulletStartRound(b.index, b.round || 1); }
function bulletTogglePause() {
  const b = S.bullet;
  if (!b || b.phase === 'idle' || b.phase === 'ready') return;
  if (audio.paused) audio.play().catch(() => {}); else audio.pause();
  updateBulletUI();
}
/** После перемотки: фаза снова определяется позицией трека. */
function bulletAfterSeek() {
  const b = S.bullet; if (!b || b.phase === 'idle') return;
  const t = audio.currentTime || 0; const T = bulletTimeline();
  b.phase = t < T.mainStart ? 'prelude' : (t < T.mainEnd ? 'running' : (t < T.total ? 'ending' : 'ready'));
  updateBulletUI();
}
function bulletTick() {
  const b = S.bullet;
  if (!b || b.phase === 'idle' || b.phase === 'ready') return;
  const T = bulletTimeline();
  const t = audio.currentTime || 0;
  let want = bulletPhaseAt(t);
  if (audio.ended || t >= T.total - 0.03) {
    if (b.phase !== 'ready') { b.phase = 'ready'; try { audio.pause(); } catch { /* ignore */ } }
  } else if (b.phase !== want) {
    b.phase = want;
  }
  updateBulletUI();
}
/** Полноэкранный режим именно для экрана таймера (DOM Fullscreen API: Esc выходит, остальное приложение скрыто). */
async function toggleBulletFullscreen() {
  const el = document.getElementById('bulletScreen');
  if (!el) return;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await el.requestFullscreen();
  } catch (e) { toast('Не удалось включить полноэкранный режим', 'error'); }
}
function bulletActionsHtml() {
  const b = S.bullet; const paused = audio.paused;
  if (b.phase === 'idle') return `<button class="game-primary" data-action="bullet-primary" type="button">${icon('play', 26)}<span>Начать раунд</span></button>`;
  if (b.phase === 'ready') return `<button class="game-primary" data-action="bullet-primary" type="button">${icon('next', 26)}<span>Следующий раунд</span></button><button class="game-secondary" data-action="bullet-restart" type="button">${icon('repeat', 18)}<span>Повторить трек</span></button>`;
  return `<button class="game-secondary" data-action="bullet-pause" type="button">${icon(paused ? 'play' : 'pause', 18)}<span>${paused ? 'Продолжить' : 'Пауза'}</span></button><button class="game-secondary" data-action="bullet-restart" type="button">${icon('repeat', 18)}<span>Заново</span></button>`;
}
function updateBulletUI() {
  const b = S.bullet;
  document.body.classList.toggle('bullet-mode', S.view === 'game' && S.gameTab === 'bullet' && b.phase !== 'idle');
  const timerEl = document.getElementById('bulletTimer');
  if (!timerEl) return;
  const T = bulletTimeline();
  const t = audio.currentTime || 0;
  const dur = audio.duration || 0;
  const paused = b.phase !== 'idle' && b.phase !== 'ready' && audio.paused;
  let displaySecs = 0, fraction = 0;
  if (b.phase === 'idle') { displaySecs = T.main; fraction = 1; }
  else if (b.phase === 'prelude') { displaySecs = Math.max(0, T.mainStart - t); fraction = T.pre > 0 ? displaySecs / T.pre : 0; }
  else if (b.phase === 'running') { displaySecs = Math.max(0, T.mainEnd - t); fraction = displaySecs / T.main; }
  else { displaySecs = 0; fraction = 0; }
  timerEl.textContent = fmtTime(Math.ceil(displaySecs));
  timerEl.classList.toggle('prelude', b.phase === 'prelude');
  timerEl.classList.toggle('ending', b.phase === 'ending');
  timerEl.classList.toggle('ended', b.phase === 'ready');
  timerEl.classList.toggle('paused', !!paused);
  const bar = document.getElementById('bulletBar');
  if (bar) bar.style.width = (Math.min(1, Math.max(0, fraction)) * 100).toFixed(1) + '%';
  const ids = bulletPlaylistIds(); const pl = bulletPlaylist();
  const roundEl = document.getElementById('bulletRound');
  if (roundEl) roundEl.textContent = b.round ? `Раунд ${b.round} · трек ${ids.length ? Math.min(ids.length, b.index + 1) : '—'} из ${ids.length || '—'}` : 'Раунд ещё не начат';
  const status = document.getElementById('bulletStatus');
  if (status) {
    let st = '';
    if (b.phase === 'idle') st = ids.length ? 'Готовы? Нажмите «Начать раунд»' : 'Выберите плейлист Bullet! в настройках ниже';
    else if (b.phase === 'prelude') st = paused ? 'Пауза — нажмите «Продолжить»' : 'Приготовьтесь! Отсчёт до старта основного таймера';
    else if (b.phase === 'running') st = paused ? 'Пауза — нажмите «Продолжить»' : 'Идёт раунд';
    else if (b.phase === 'ending') st = (paused ? 'Пауза — ' : 'Время вышло! ') + `Экран окончания · до конца раунда ${Math.max(0, Math.ceil(T.total - t))} с`;
    else if (b.phase === 'ready') st = 'Раунд окончен — нажмите «Следующий раунд»';
    status.textContent = st;
  }
  const nowEl = document.getElementById('bulletNow');
  if (nowEl) {
    const tr = P.currentId ? trackById(P.currentId) : null;
    if (b.phase === 'idle') nowEl.textContent = pl ? `Плейлист: «${pl.name}» · ${ids.length} треков` : 'Плейлист Bullet! пока не выбран';
    else nowEl.textContent = tr ? `♪ ${tr.title} — ${tr.artist}` : '';
  }
  // перемотка по треку (работает и в полноэкранном режиме)
  const seek = document.getElementById('bulletSeek');
  if (seek) {
    const total = dur > 0 ? dur : T.total;
    const val = total > 0 ? Math.min(1, Math.max(0, t / total)) : 0;
    seek.value = String(Math.round(val * 1000));
    seek.style.setProperty('--p', (val * 100).toFixed(1) + '%');
  }
  const tc = document.getElementById('bulletTimeCur'); if (tc) tc.textContent = fmtTime(t);
  const td = document.getElementById('bulletTimeDur'); if (td) td.textContent = fmtTime(dur > 0 ? dur : T.total);
  // кнопки перестраиваем ТОЛЬКО при смене фазы/паузы — иначе клики теряются, а в fullscreen DOM не подменяется
  const actions = document.getElementById('bulletActions');
  if (actions) {
    const key = b.phase + '|' + (paused ? 'p' : 'r') + '|' + (b.round || 0);
    if (actions.dataset.key !== key) { actions.dataset.key = key; actions.innerHTML = bulletActionsHtml(); }
  }
}

function openBulletPlaylistPicker() {
  const pls = S.library.playlists || [];
  if (!pls.length) { toast('В медиатеке пока нет плейлистов — загрузите музыку или создайте плейлист'); return; }
  const cur = bulletPlaylist();
  openModal(`<h3>Плейлист для Bullet!</h3><div class="hint" style="margin-bottom:10px">Выбери плейлист, треки которого станут раундами. Порядок треков в плейлисте — порядок раундов (если не включено «Раунды вперемешку»).</div>
    <div class="ct-picker-list" id="bulletPickList">${pls.map((p) => `<label class="ct-pick-row"><input type="radio" name="bulletPick" class="ct-pick-bullet" value="${esc(p.id)}" ${cur && cur.id === p.id ? 'checked' : ''}><span class="ct-pick-ic">${icon('list', 17)}</span><span class="ct-pick-text"><b>${esc(p.name)}</b><small>${p.trackIds.filter((id) => trackById(id)).length} треков</small></span></label>`).join('')}</div>
    <div class="modal-actions"><button class="ghost-btn small-btn" data-action="modal-close" type="button">Отмена</button><button class="primary-btn small-btn" data-action="bullet-playlist-apply" type="button">${icon('check', 16)}Выбрать</button></div>`);
}
async function applyBulletPlaylistPick() {
  const el = document.querySelector('.ct-pick-bullet:checked');
  if (!el) { toast('Выберите плейлист', 'error'); return; }
  const id = el.value;
  if (S.bullet.phase !== 'idle') { S.bullet.phase = 'idle'; S.bullet.remaining = 0; try { audio.pause(); } catch { /* ignore */ } document.body.classList.remove('bullet-mode'); }
  S.bullet.order = null;
  await saveGameConfig((g) => { g.bullet.playlistId = id; });
  closeModal();
}
function viewBullet() {
  const pl = bulletPlaylist(); const ids = bulletPlaylistIds();
  const T = bulletTimeline();
  const opts = (S.library.playlists || []).map((p) => `<option value="${esc(p.id)}" ${pl && pl.id === p.id ? 'selected' : ''}>${esc(p.name)} — ${p.trackIds.filter((id) => trackById(id)).length} треков</option>`).join('');
  const avg = ids.length ? Math.round(ids.reduce((s, id) => s + ((trackById(id) && trackById(id).duration) || 0), 0) / ids.length) : 0;
  return `<div class="bullet-screen" id="bulletScreen">
    <canvas id="gameEq" class="stage-eq" aria-hidden="true"></canvas>
    <div class="stage-vignette" aria-hidden="true"></div>
    <div class="bullet-head"><div class="bullet-head-left"><span class="bullet-logo">BULLET!</span><span id="bulletRound" class="bullet-round">Раунд ещё не начат</span></div>
      <button class="stage-ico" data-action="bullet-fullscreen" type="button" title="Таймер во весь экран" aria-label="Таймер во весь экран">${icon('expand', 20)}</button></div>
    <div class="bullet-center">
      <div class="bullet-timer" id="bulletTimer">${fmtTime(T.main)}</div>
      <div class="bullet-progress"><div id="bulletBar"></div></div>
      <div class="bullet-status" id="bulletStatus"></div>
      <div class="bullet-now" id="bulletNow"></div>
    </div>
    <div class="bullet-seekrow"><span class="time" id="bulletTimeCur">0:00</span><input id="bulletSeek" class="range bullet-seek" type="range" min="0" max="1000" value="0" step="1" aria-label="Перемотка трека"><span class="time" id="bulletTimeDur">${fmtTime(T.total)}</span></div>
    <div class="bullet-actions" id="bulletActions"></div>
  </div>
  <div class="panel game-settings">
    <h2>${icon('settings', 19)} Настройки Bullet!</h2>
    <div class="game-settings-grid">
      <div class="field"><label>Плейлист с треками-таймерами</label>
        <button type="button" class="pick-field" data-action="bullet-pick-playlist">${pl ? `<span class="pick-field-ic">${icon('list', 18)}</span><span class="pick-field-text"><b>${esc(pl.name)}</b><small>${ids.length} треков${avg ? ` · средняя длина ${Math.floor(avg / 60)}:${String(avg % 60).padStart(2, '0')}` : ''}</small></span>` : `<span class="pick-field-text"><b>Выбрать плейлист…</b><small>Пока не выбран</small></span>`}<span class="pick-field-edit">Изменить</span></button>
        <div class="hint">Обычно это плейлист с YouTube вроде «Bullet … 3 MINUTE TIMER». Порядок треков = порядок раундов.</div></div>
      <div class="field"><label>Порядок раундов</label><label class="ct-shuffle"><input type="checkbox" id="bulletShuffleCheck" ${gameBulletCfg().shuffle ? 'checked' : ''}><span>Раунды вперемешку</span></label><div class="hint">Случайный порядок треков без повторов до конца круга, затем новая перемешка.</div></div>
      <div class="field"><label>Основной таймер раунда, сек</label><div class="row"><input class="input" id="bulletSecondsInput" type="number" min="10" max="3600" step="5" value="${T.main}" style="max-width:130px"><span class="muted">секунд</span></div><div class="hint">По умолчанию 180 секунд (3:00).</div></div>
      <div class="field"><label>Отсчёт «Приготовьтесь» до старта, сек</label><div class="row"><input class="input" id="bulletPreludeInput" type="number" min="0" max="60" step="1" value="${T.pre}" style="max-width:130px"><span class="muted">секунд</span></div><div class="hint">Первые 5 секунд трека — обратный отсчёт до старта основного таймера, игроки готовятся.</div></div>
      <div class="field"><label>Экран окончания (00:00 мигает), сек</label><div class="row"><input class="input" id="bulletEndingInput" type="number" min="0" max="60" step="1" value="${T.end}" style="max-width:130px"><span class="muted">секунд</span></div><div class="hint">После нуля 10 секунд титров — таймер мигает 00:00, музыка доигрывает, затем пауза и кнопка «Следующий раунд».</div></div>
    </div>
    <div class="hint" style="margin-top:12px">Длина трека = отсчёт + раунд + окончание: ${T.pre} + ${T.main} + ${T.end} = ${fmtTime(T.total)}${avg ? ` (средняя длина треков в плейлисте ${Math.floor(avg / 60)}:${String(avg % 60).padStart(2, '0')})` : ''}. ${pl ? `Плейлист: «${esc(pl.name)}» · ${ids.length} треков.` : 'Плейлист не выбран — загрузите музыку во вкладке «Загрузки» или выберите существующий плейлист.'}</div>
    <div class="row" style="margin-top:12px"><button class="ghost-btn small-btn" data-action="nav" data-view="downloads" type="button">${icon('download', 15)}Загрузить музыку</button><button class="ghost-btn small-btn" data-action="nav" data-view="playlists" type="button">${icon('list', 15)}Все плейлисты</button></div>
  </div>`;
}

const CT_CATS = [['ambient', 'Эмбиент', 'music'], ['day', 'День', 'sun'], ['firstNight', 'Первая ночь', 'moon'], ['otherNights', 'Остальные ночи', 'moon']];
function ctState() { return ensureGameShape(S.game || {}).clocktower; }
function ctActiveScenario() { const ct = ctState(); return ct.scenarios.find((s) => s.id === ct.activeScenarioId) || ct.scenarios[0] || null; }
function ctSourceInfo(it) {
  if (!it) return { exists: false, icon: 'music', name: '—' };
  if (it.type === 'track') {
    const t = trackById(it.id);
    return t ? { exists: true, icon: 'music', name: t.title, sub: t.artist, label: `Трек · ${t.artist} — ${t.title}` } : { exists: false, icon: 'music', name: 'Трек удалён' };
  }
  if (it.type === 'playlist') {
    const p = (S.library.playlists || []).find((x) => x.id === it.id);
    return p ? { exists: true, icon: 'list', name: p.name, sub: `${p.trackIds.length} тр.`, label: `Плейлист · ${p.name}` } : { exists: false, icon: 'list', name: 'Плейлист удалён' };
  }
  return { exists: false, icon: 'music', name: '—' };
}
function ctItems(m) { if (!m) return []; return Array.isArray(m.items) ? m.items : (m.type && m.id ? [{ type: m.type, id: m.id }] : []); }
function ctKey(it) { return it.type + ':' + it.id; }
function ctPlayableIds(m) {
  const ids = [];
  for (const it of ctItems(m)) {
    if (it.type === 'track') { if (trackById(it.id) && !ids.includes(it.id)) ids.push(it.id); }
    else if (it.type === 'playlist') { const p = (S.library.playlists || []).find((x) => x.id === it.id); if (p) for (const id of p.trackIds) { if (trackById(id) && !ids.includes(id)) ids.push(id); } }
  }
  return ids;
}
function ctShuffled(arr) { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function ctMappingLabel(m) {
  const items = ctItems(m); if (!items.length) return 'не назначено';
  const total = ctPlayableIds(m).length;
  if (items.length === 1) {
    const it = items[0]; const inf = ctSourceInfo(it);
    if (!inf.exists) return it.type === 'playlist' ? 'плейлист удалён' : 'трек удалён';
    if (it.type === 'playlist') return `Плейлист · ${inf.name} · ${total} тр.${m.shuffle ? ' · вперемешку' : ''}`;
    return `Трек · ${inf.name} — ${inf.sub}`;
  }
  return `${items.length} ${plural(items.length, 'источник', 'источника', 'источников')} · ${total} треков${m.shuffle ? ' · вперемешку' : ''}`;
}
function viewClocktower() {
  const ct = ctState(); const sc = ctActiveScenario();
  const scenTabs = ct.scenarios.map((s) => `<button class="game-tab ct-scenario ${sc && s.id === sc.id ? 'active' : ''}" data-action="ct-scenario" data-id="${esc(s.id)}" type="button">${esc(s.name)}</button>`).join('');
  const header = `<div class="ct-scenarios"><span class="ct-scen-label">Сценарий:</span><div class="ct-scen-pills">${scenTabs || '<span class="muted">Сценариев пока нет</span>'}<button class="ghost-btn small-btn" data-action="ct-add-scenario" type="button">${icon('plus', 15)}Добавить сценарий</button></div></div>`;
  if (!sc) {
    return `${header}<div class="empty">${icon('moon', 34)}<div class="big">Добавьте сценарий</div><div>У каждого сценария своя музыка для эмбиента, дня, первой ночи и остальных ночей.</div><div class="empty-actions"><button class="primary-btn" data-action="ct-add-scenario" type="button">${icon('plus', 18)}Добавить сценарий</button></div></div>`;
  }
  const music = sc.music || {};
  const playButtons = CT_CATS.map(([key, label, ic]) => `<button class="ct-play ${S.ctActiveCat === key ? 'playing' : ''}" data-action="ct-play" data-cat="${key}" type="button"><span class="ct-ic">${icon(ic, 34)}</span><span class="ct-label">${label}</span><span class="ct-sub">${esc(ctMappingLabel(music[key]))}</span></button>`).join('');
  const rows = CT_CATS.map(([key, label, ic]) => {
    const m = music[key]; const items = ctItems(m); const sh = m ? m.shuffle !== false : true;
    const chips = items.length ? items.map((it) => {
      const inf = ctSourceInfo(it);
      const nm = it.type === 'playlist' ? inf.name : (inf.exists ? `${inf.name} — ${inf.sub}` : inf.name);
      return `<span class="ct-chip ${inf.exists ? '' : 'missing'}">${icon(inf.icon, 14)}<span class="ct-chip-name">${esc(nm)}</span><button class="ct-chip-x" data-action="ct-remove-source" data-cat="${key}" data-key="${esc(ctKey(it))}" type="button" aria-label="Убрать">×</button></span>`;
    }).join('') : '<span class="ct-chips-empty">ничего не выбрано</span>';
    return `<div class="ct-row"><div class="ct-row-label">${icon(ic, 18)}<span>${label}</span></div><div class="ct-row-main"><div class="ct-chips">${chips}</div><div class="ct-row-actions"><button class="ghost-btn small-btn" data-action="ct-pick" data-cat="${key}" type="button">${icon('plus', 15)}Выбрать музыку…</button>${items.length ? `<label class="ct-shuffle" title="Играть выбранные источники вперемешку"><input type="checkbox" class="ct-shuffle-check" data-cat="${key}" ${sh ? 'checked' : ''}><span>Вперемешку</span></label>` : ''}</div></div></div>`;
  }).join('');
  return `${header}
  <div class="ct-stage">
    <div class="ct-stage-head"><div><div class="kicker">Кровь на часовой башне</div><h2 class="ct-scen-title">${esc(sc.name)}</h2></div><div class="ct-manage"><button class="ghost-btn small-btn" data-action="ct-rename-scenario" data-id="${esc(sc.id)}" type="button">${icon('edit', 15)}Переименовать</button><button class="ghost-btn small-btn" data-action="ct-delete-scenario" data-id="${esc(sc.id)}" type="button">${icon('trash', 15)}Удалить</button></div></div>
    <p class="muted" style="margin:0 0 18px;line-height:1.6">Нажмите кнопку — зазвучит музыка, назначенная для этой части игры. В разных сценариях может быть разная музыка.</p>
    <div class="ct-buttons">${playButtons}</div>
  </div>
  <div class="panel game-settings">
    <h2>${icon('settings', 19)} Музыка сценария «${esc(sc.name)}»</h2>
    <div class="ct-map-grid">${rows}</div>
    <div class="hint" style="margin-top:12px">Для каждой части соберите набор из любых плейлистов и треков — можно несколько. «Вперемешку» перемешивает все треки набора; выключено — играют подряд по кругу. Крестик убирает источник. Настройки хранятся на компьютере и относятся к выбранному сценарию.</div>
    <div class="row" style="margin-top:12px"><button class="ghost-btn small-btn" data-action="nav" data-view="downloads" type="button">${icon('download', 15)}Загрузить музыку</button><button class="ghost-btn small-btn" data-action="nav" data-view="playlists" type="button">${icon('list', 15)}Плейлисты</button></div>
  </div>`;
}
function viewGame() {
  const tab = S.gameTab === 'clocktower' ? 'clocktower' : 'bullet';
  const tabs = `<div class="game-tabs"><button class="game-tab ${tab === 'bullet' ? 'active' : ''}" data-action="game-tab" data-tab="bullet" type="button">${icon('game', 18)}Bullet!</button><button class="game-tab ${tab === 'clocktower' ? 'active' : ''}" data-action="game-tab" data-tab="clocktower" type="button">${icon('moon', 18)}Кровь на часовой башне</button></div>`;
  const head = `<div class="page-head"><div class="ph-text"><div class="kicker">Музыка как часть игры</div><h1>Игровая</h1><div class="page-sub">Таймеры раундов и музыка для настольных игр</div></div></div>`;
  return head + tabs + (tab === 'clocktower' ? viewClocktower() : viewBullet());
}
function openCtScenarioModal(mode, id) {
  S.modal = { type: 'ct-scenario', mode, id };
  const sc = mode === 'rename' ? ctState().scenarios.find((s) => s.id === id) : null;
  openModal(`<h3>${mode === 'rename' ? 'Переименовать сценарий' : 'Новый сценарий'}</h3><input class="input" id="ctScenarioName" maxlength="60" placeholder="Например, Trouble Brewing" value="${sc ? esc(sc.name) : ''}"><div class="modal-actions"><button class="ghost-btn small-btn" data-action="modal-close" type="button">Отмена</button><button class="primary-btn small-btn" data-action="ct-scenario-save" type="button">${mode === 'rename' ? 'Сохранить' : 'Добавить'}</button></div>`);
}

// ---------- красивый выбор источников музыки для категории (модалка с поиском и множественным выбором) ----------
let ctPicker = null; // { cat, selected: Set<'playlist:id'|'track:id'>, query }
function ctPickRow(key, iconName, title, sub) {
  const checked = ctPicker.selected.has(key);
  return `<label class="ct-pick-row"><input type="checkbox" class="ct-pick" data-key="${esc(key)}" ${checked ? 'checked' : ''}><span class="ct-pick-ic">${icon(iconName, 17)}</span><span class="ct-pick-text"><b>${esc(title)}</b><small>${esc(sub)}</small></span></label>`;
}
function renderCtPickerList() {
  const list = document.getElementById('ctPickerList'); if (!list || !ctPicker) return;
  const q = (ctPicker.query || '').trim().toLowerCase();
  const pls = (S.library.playlists || []).filter((p) => !q || p.name.toLowerCase().includes(q));
  const tracks = [...S.library.tracks].sort((a, b) => a.artist.localeCompare(b.artist, 'ru') || a.title.localeCompare(b.title, 'ru')).filter((t) => !q || ((t.artist + ' ' + t.title).toLowerCase().includes(q)));
  let h = '';
  if (pls.length) h += `<div class="ct-pick-head">Плейлисты</div>` + pls.map((p) => ctPickRow('playlist:' + p.id, 'list', p.name, `${p.trackIds.filter((id) => trackById(id)).length} треков`)).join('');
  if (tracks.length) h += `<div class="ct-pick-head">Треки</div>` + tracks.map((t) => ctPickRow('track:' + t.id, 'music', `${t.artist} — ${t.title}`, `${fmtTime(t.duration || 0)}${t.source ? ' · ' + t.source : ''}`)).join('');
  if (!h) h = `<div class="ct-pick-empty">Ничего не найдено</div>`;
  list.innerHTML = h;
  const cnt = document.getElementById('ctPickerCount'); if (cnt) cnt.textContent = `Выбрано: ${ctPicker.selected.size}`;
}
function openCtPicker(cat) {
  const sc = ctActiveScenario(); if (!sc) { toast('Сначала добавьте сценарий'); return; }
  const m = sc.music && sc.music[cat];
  ctPicker = { cat, selected: new Set(ctItems(m).map(ctKey)), query: '' };
  const label = (CT_CATS.find((c) => c[0] === cat) || [cat, cat])[1];
  openModal(`<h3>Музыка: ${esc(label)}</h3><div class="hint" style="margin-bottom:10px">Отметь всё, что должно звучать для этой кнопки: можно несколько плейлистов и отдельных треков.</div>
    <input class="input" id="ctPickerSearch" placeholder="Поиск по трекам и плейлистам…" autocomplete="off" spellcheck="false">
    <div class="ct-pick-count" id="ctPickerCount"></div>
    <div class="ct-picker-list" id="ctPickerList"></div>
    <div class="modal-actions"><button class="ghost-btn small-btn" data-action="modal-close" type="button">Отмена</button><button class="primary-btn small-btn" data-action="ct-picker-apply" type="button">${icon('check', 16)}Применить</button></div>`);
  renderCtPickerList();
  const inp = document.getElementById('ctPickerSearch');
  if (inp) inp.addEventListener('input', () => { if (ctPicker) { ctPicker.query = inp.value; renderCtPickerList(); } });
  const list = document.getElementById('ctPickerList');
  if (list) list.addEventListener('change', (ev) => {
    const el = ev.target.closest('.ct-pick'); if (!el || !ctPicker) return;
    if (el.checked) ctPicker.selected.add(el.dataset.key); else ctPicker.selected.delete(el.dataset.key);
    const cnt = document.getElementById('ctPickerCount'); if (cnt) cnt.textContent = `Выбрано: ${ctPicker.selected.size}`;
  });
}
async function applyCtPicker() {
  if (!ctPicker) return;
  const cat = ctPicker.cat;
  const items = [...ctPicker.selected].map((k) => { const i = k.indexOf(':'); return { type: k.slice(0, i), id: k.slice(i + 1) }; }).filter((x) => x.type === 'playlist' || x.type === 'track');
  await saveGameConfig((g) => {
    const ct = g.clocktower; const sc = ct.scenarios.find((s) => s.id === ct.activeScenarioId); if (!sc) return;
    if (!sc.music) sc.music = {};
    if (items.length) { const prev = sc.music[cat]; sc.music[cat] = { items, shuffle: !(prev && prev.shuffle === false) }; }
    else delete sc.music[cat];
  });
  ctPicker = null;
  closeModal();
}
function playClocktowerCategory(cat) {
  const sc = ctActiveScenario(); if (!sc) { toast('Сначала добавьте сценарий'); return; }
  const m = sc.music && sc.music[cat];
  if (!ctItems(m).length) { toast('Для этой кнопки музыка не назначена — выберите её ниже в настройках сценария'); return; }
  const ids = ctPlayableIds(m);
  if (!ids.length) { toast('Назначенная музыка не найдена в медиатеке'); return; }
  if (S.bullet.phase !== 'idle') { S.bullet.phase = 'idle'; S.bullet.paused = false; S.bullet.remaining = 0; document.body.classList.remove('bullet-mode'); }
  S.ctActiveCat = cat;
  P.shuffle = false;
  const queue = m.shuffle === false ? ids.slice() : ctShuffled(ids);
  P.repeat = queue.length > 1 ? 'all' : 'off';
  P.queue = queue; P.index = 0; P.history = []; P.shuffleFuture = [];
  loadCurrent(true);
  renderView();
  toast('Играет: ' + ctMappingLabel(m), 'ok');
}


// ---------- дебаг-режим эквалайзера: 12 крупных шариков в один ряд ----------
function eqDebugPanelHtml() {
  const on = !!S.eqDebug;
  if (!S.eqBandGates) S.eqBandGates = loadEqBandGates();
  const eqGates = S.eqBandGates;
  const gateHtml = Array.from({ length: 12 }, (_, k) => {
    const hue = (k * 137.508 + 18) % 360;
    const lo = Math.round(eqGates[k][0] * 100);
    const hi = Math.round(eqGates[k][1] * 100);
    return `<div class="eq-gate-item" data-band="${k}"><div class="eq-gate-head"><span class="eq-gate-dot" style="--h:${hue.toFixed(1)}"></span><span>Шар ${k + 1}</span><output class="eq-gate-out" id="eqGateOut${k}">${lo}–${hi}%</output></div><label class="eq-gate-slider"><span>от</span><input type="range" data-eq-gate="lo" data-band="${k}" min="0" max="99" step="1" value="${lo}" aria-label="Шар ${k + 1}: нижний порог активации, %"></label><label class="eq-gate-slider"><span>до</span><input type="range" data-eq-gate="hi" data-band="${k}" min="1" max="100" step="1" value="${hi}" aria-label="Шар ${k + 1}: верхний порог активации, %"></label></div>`;
  }).join('');
  const balls = Array.from({ length: 12 }, (_, k) => {
    const hue = (k * 137.508 + 18) % 360;
    return `<div class="eq-debug-col"><span class="eq-debug-ball" data-band="${k}" style="--h:${hue.toFixed(1)}"></span><span class="eq-debug-num">${k + 1}</span></div>`;
  }).join('');
  return `<div class="panel eq-debug-panel">
    <h2>${icon('stats', 19)} Дебаг эквалайзера</h2>
    <div class="hint">12 шариков в один ряд. Каждый показывает энергию только своей полосы спектра: 1 — бас, 12 — верх. Включите музыку и смотрите на реакцию.</div>
    <div class="row" style="margin-top:12px"><button class="${on ? 'primary-btn' : 'ghost-btn'} small-btn" data-action="eq-debug-toggle" type="button">${on ? 'Выключить дебаг-режим' : 'Включить дебаг-режим'}</button></div>
    <div class="eq-debug-box ${on ? '' : 'hidden'}" id="eqDebugBox">
      <div class="eq-debug-row" id="eqDebugRow">${balls}</div>
      <div class="eq-debug-scale"><span>бас</span><span>середина</span><span>верх</span></div>
      <div class="eq-debug-status" id="eqDebugStatus"></div>
    </div>
    <div class="eq-gate-editor ${on ? '' : 'hidden'}" id="eqGateEditor">
      <div class="eq-gate-title"><b>Пороги активации</b><span>от–до, % от громкости полосы</span></div>
      <div class="eq-gate-grid">${gateHtml}</div>
      <div class="row" style="margin-top:10px"><button class="ghost-btn small-btn" data-action="eq-gates-reset" type="button">Сбросить пороги</button></div>
    </div>
  </div>`;
}
let eqDebugRaf = 0;
let eqDebugLevels = new Float32Array(12);
function eqDebugActive() { return !!(S.eqDebug && S.view === 'settings'); }
function stopEqDebugLoop() { if (eqDebugRaf) { cancelAnimationFrame(eqDebugRaf); eqDebugRaf = 0; } }
function startEqDebug() {
  stopEqDebugLoop();
  if (!eqDebugActive()) return;
  const row = document.getElementById('eqDebugRow');
  const status = document.getElementById('eqDebugStatus');
  if (!row) return;
  ensureAnalyser();
  if (IS_ANDROID) syncVizAudio(true);
  const balls = Array.from(row.querySelectorAll('.eq-debug-ball'));
  eqDebugLevels = new Float32Array(12);
  const tick = () => {
    if (!eqDebugActive() || !document.getElementById('eqDebugRow')) { eqDebugRaf = 0; return; }
    const an = stageEq.analyser;
    let live = false;
    if (an && stageEq.data && stageEq.audioCtx && stageEq.audioCtx.state === 'running' && !audio.paused) {
      an.getByteFrequencyData(stageEq.data);
      live = true;
    }
    const vals = new Array(12).fill(0);
    let peak = 0.03;
    if (live) {
      for (let k = 0; k < 12; k++) {
        const f0 = 0.02 + Math.pow(k / 12, 1.55) * 0.60;
        const f1 = 0.02 + Math.pow((k + 1) / 12, 1.55) * 0.60;
        const start = Math.min(stageEq.data.length - 1, Math.floor(f0 * stageEq.data.length));
        const end = Math.max(start + 1, Math.min(stageEq.data.length, Math.floor(f1 * stageEq.data.length)));
        let sum = 0, cnt = 0;
        for (let b = start; b < end; b++) { sum += stageEq.data[b]; cnt++; }
        const v = (sum / Math.max(1, cnt)) / 255;
        vals[k] = v; if (v > peak) peak = v;
      }
    } else {
      for (let k = 0; k < 12; k++) vals[k] = 0.12 + 0.05 * Math.sin(performance.now() / 550 + k);
      peak = 0.18;
    }
    const loud = Math.min(1, 0.28 + 0.62 * Math.pow(peak, 0.8));
    let hot = 0;
    for (let k = 0; k < 12; k++) {
      const rawRel = live && peak > 0.0001 ? (vals[k] || 0) / peak : 0;
      // Порог зависит от полосы: шар 1 — 90–100%, шары 2–5 — 80–100%, шары 6–12 — 60–90%.
      const target = live ? blobBandCut(k, rawRel) : 0;
      const alpha = live ? (target > eqDebugLevels[k] ? 0.64 : 0.17) : 0.07;
      eqDebugLevels[k] += (target - eqDebugLevels[k]) * alpha;
      const lvl = Math.max(0, Math.min(1, eqDebugLevels[k]));
      if (lvl > 0.02) hot++;
      const el = balls[k];
      if (el) {
        const raised = Math.pow(lvl, 0.9);
        el.style.setProperty('--s', (0.28 + 1.02 * raised).toFixed(3));
        el.style.setProperty('--o', (0.30 + 0.70 * raised).toFixed(3));
        el.style.setProperty('--g', (6 + 28 * lvl).toFixed(1) + 'px');
      }
    }
    if (status) status.textContent = live ? ('Спектр живой · пик ' + Math.round(peak * 100) + '% · активно: ' + hot + '/12') : (audio.paused ? 'Музыка на паузе — шарики в покое' : 'Ожидание спектра…');
    eqDebugRaf = requestAnimationFrame(tick);
  };
  eqDebugRaf = requestAnimationFrame(tick);
}

// ---------- настройки ----------
function viewSettingsDesktop() {
  const st = S.state;
  if (!st) return '';
  const roots = S.draftRoots || st.roots || [];
  const ys = S.yandexStatus;
  let yandexBlock = '';
  if (ys?.connected) {
    yandexBlock = `<div class="status-line">${icon('check', 16)}<span class="ok">Подключено: ${esc(ys.login || 'аккаунт Яндекса')}</span></div>
      <div class="hint">Музыка скачивается с вашего аккаунта. Выбранное качество: ${st.quality === 'lossless' ? 'lossless (FLAC, нужен Плюс)' : st.quality === 'hq' ? 'высокое (≈320 кбит/с)' : 'обычное (≈128 кбит/с)'}.</div>
      <div class="row" style="margin-top:12px"><button class="ghost-btn small-btn" data-action="yx-logout" type="button">${icon('x', 15)}Выйти из Яндекса</button></div>`;
  } else if (S.device) {
    const d = S.device;
    yandexBlock = `<div class="connect-box"><div class="hint" style="margin-top:0">Откройте страницу Яндекса и введите этот код:</div><div class="code-big">${esc(d.userCode)}</div>
      <div class="row"><button class="primary-btn small-btn" data-action="yx-open" type="button">${icon('external', 15)}Открыть ${esc(d.verificationUrl.replace(/^https?:\/\//, ''))}</button><button class="ghost-btn small-btn" data-action="yx-cancel-device" type="button">Отмена</button></div>
      <div class="status-line"><span class="spinner"></span><span>Ждём подтверждения входа… Код действует до ${esc(new Date(d.expiresAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }))}</span></div></div>`;
  } else {
    yandexBlock = `<div class="hint">Войдите в свой аккаунт Яндекс Музыки: по коду на сайте Яндекса (как на телевизоре) или вставьте OAuth-токен вручную. Так приложение получает доступ к поиску и скачиванию треков.</div>
      <div class="row" style="margin-top:12px"><button class="primary-btn small-btn" data-action="yx-login" type="button">${icon('user', 16)}Войти по коду</button></div>
      <details style="margin-top:14px"><summary class="muted" style="cursor:pointer;font-size:12.5px">Вставить токен вручную</summary><div class="field"><label>OAuth-токен Яндекса</label><textarea class="input" id="yxTokenInput" placeholder="y0_AgAAAA…" spellcheck="false"></textarea><div class="row" style="margin-top:8px"><button class="ghost-btn small-btn" data-action="yx-save-token" type="button">Сохранить токен</button></div><div class="hint">Токен можно взять из заголовка Authorization запросов api.music.yandex.net в инструментах разработчика браузера.</div></div></details>`;
    if (ys && ys.connected === false && ys.error) yandexBlock += `<div class="notice error" style="margin-top:12px">${icon('info', 16)}<div>${esc(ys.error)}</div></div>`;
  }
  const scanLine = st.scanning ? `<div class="scan-line" id="scanLine"><span class="spinner"></span> Идёт сканирование…</div>` : `<div class="scan-line" id="scanLine">${st.lastScanAt ? 'Последнее сканирование: ' + esc(fmtDate(st.lastScanAt)) : ''}</div>`;
  return `<div class="page-head"><div class="ph-text"><div class="kicker">Всё под контролем</div><h1>Настройки</h1><div class="page-sub">Папки с музыкой, аккаунт Яндекс Музыки, синхронизация</div></div></div>
  ${updatePanelHtml()}
  ${eqDebugPanelHtml()}
  <div class="settings-grid">
    ${styleSettingPanelHtml()}
    <div class="panel"><h2>${icon('folder', 19)} Папки с музыкой</h2>
      <div id="rootsList">${roots.map((r, i) => `<div class="folder-item">${icon('folder', 15)}<span>${esc(r)}</span><button class="icon-btn small" data-action="root-remove" data-index="${i}" title="Убрать папку" type="button">${icon('x', 15)}</button></div>`).join('') || '<div class="muted" style="font-size:13px">Папок пока нет</div>'}</div>
      <div class="row" style="margin-top:10px"><input class="input" id="rootInput" placeholder="C:\\Музыка" autocomplete="off" spellcheck="false">${window.offmusicDesktop ? `<button class="ghost-btn" data-action="root-browse" type="button" title="Выбрать папку">${icon('folder', 16)}Обзор…</button>` : ''}<button class="ghost-btn" data-action="root-add" type="button">${icon('plus', 16)}Добавить</button></div>
      <div class="row" style="margin-top:10px"><button class="primary-btn small-btn" data-action="roots-save" type="button">${icon('check', 15)}Сохранить папки</button><button class="ghost-btn small-btn" data-action="rescan" type="button">${icon('sync', 15)}Пересканировать</button></div>
      <div class="hint">Файлы из этих папок попадают в медиатеку. Первая папка также используется для новых скачанных треков. При скачивании из Яндекс Музыки треки раскладываются по папкам «Артист / Альбом».</div>${scanLine}
    </div>
    <div class="panel"><h2>${icon('music', 19)} Яндекс Музыка</h2>${yandexBlock}
      <div class="field" style="margin-top:16px"><label>Качество скачивания</label><select class="input" id="qualitySelect"><option value="lossless" ${st.quality === 'lossless' ? 'selected' : ''}>Lossless — FLAC (нужна подписка Плюс)</option><option value="hq" ${st.quality === 'hq' ? 'selected' : ''}>Высокое — AAC 192 кбит/с (компактно)</option><option value="nq" ${st.quality === 'nq' ? 'selected' : ''}>Обычное — до 128 кбит/с</option></select></div>
    </div>
    <div class="panel"><h2>${icon('wifi', 19)} Синхронизация и устройство</h2>
      <div class="field"><label>Имя компьютера в сети</label><div class="row"><input class="input" id="deviceNameInput" value="${esc(st.deviceName)}" maxlength="50"><button class="ghost-btn small-btn" data-action="save-device-name" type="button">Сохранить</button></div></div>
      <div class="field"><label>PIN для подключения с телефона</label><div class="row"><input class="input" id="pinInput" placeholder="${st.pinSet ? 'PIN задан — введите новый, чтобы изменить' : 'Не задан — 4–8 цифр'}" inputmode="numeric" maxlength="8" autocomplete="off"><button class="ghost-btn small-btn" data-action="save-pin" type="button">Сохранить PIN</button>${st.pinSet ? `<button class="ghost-btn small-btn" data-action="clear-pin" type="button">Убрать</button>` : ''}</div>
        <div class="hint">Если PIN задан, телефон введёт его при синхронизации. Остальные API (загрузки, настройки) по сети недоступны в любом случае.</div></div>
      <div class="kv"><b>Адреса</b><span>${(st.addresses || []).map((a) => `http://${esc(a.address)}:${st.port}/`).join('<br>') || '—'}</span><b>Версия</b><span>${esc(st.version)}</span><b>Данные</b><span>${esc(st.dataDir || '')}</span><b>yt-dlp</b><span>${esc(st.tools?.ytdlp || '')}</span><b>ffmpeg</b><span>${esc(st.tools?.ffmpeg || '')}</span></div>
    </div>
    ${rainPanelHtml()}
    ${lyricsManagerEntryHtml()}
  </div>`;
}

function viewSettingsAndroid() {
  const A = S.android;
  const st = { version: '1.0.0' };
  return `<div class="page-head"><div class="ph-text"><div class="kicker">Настройки</div><h1>Spectra Music ${IS_TV ? 'на телевизоре' : 'на телефоне'}</h1><div class="page-sub">${S.library.tracks.length} ${plural(S.library.tracks.length, 'трек', 'трека', 'треков')} доступно офлайн</div></div></div>
  ${updatePanelHtml()}
  ${eqDebugPanelHtml()}
  <div class="settings-grid">
    ${styleSettingPanelHtml()}
    <div class="panel"><h2>${icon('wifi', 19)} Подключение к компьютеру</h2>
      <div class="field"><label>Адрес сервера</label><input class="input" id="serverUrlInput" placeholder="http://192.168.1.10:8740" value="${esc(A.serverUrl)}" inputmode="url" autocomplete="off" spellcheck="false"></div>
      <div class="field"><label>PIN синхронизации</label><input class="input" id="syncPinInput" placeholder="если задан на компьютере" value="${esc(A.pin)}" inputmode="numeric" autocomplete="off"></div>
      <div class="row" style="margin-top:14px"><button class="ghost-btn small-btn" data-action="discover" type="button">${icon('wifi', 15)}Найти в сети</button><button class="primary-btn small-btn" data-action="nav" data-view="sync" type="button">${icon('sync', 15)}К синхронизации</button></div>
      <div class="hint">Адрес показывается на компьютере в разделе «Синхронизация». Сервер доступен, только пока открыто приложение Spectra Music на компьютере.</div>
    </div>
    <div class="panel"><h2>${icon('info', 19)} О приложении</h2>
      <div class="kv"><b>Версия</b><span>${esc(st.version)}</span><b>Хранилище</b><span>Копия медиатеки компьютера хранится внутри приложения. Удалять её вручную не нужно — синхронизация сама поддерживает её в актуальном состоянии.</span><b>Скачивание</b><span>Новые треки с YouTube и Яндекс Музыки добавляются на компьютере, затем синхронизируются на телефон.</span><b>Избранное</b><span>Сердечки, поставленные на телефоне, сохраняются только на телефоне.</span></div>
    </div>
    ${rainPanelHtml()}
    ${lyricsManagerEntryHtml()}
  </div>`;
}

// ============================================================ Редактор текстов (Настройки → Тексты песен)
function lyricsManagerEntryHtml() {
  return `<div class="panel"><h2>${icon('lyrics', 19)} Тексты песен</h2><div class="hint">Редактировать текст, вписать свой вручную или пересканировать Whisper. Там же можно назначить минус для караоке.</div><div class="row" style="margin-top:12px"><button class="primary-btn small-btn" data-action="nav" data-view="lyricsManager" type="button">${icon('lyrics', 16)}Открыть редактор текстов</button></div></div>`;
}

function viewLyricsManager() {
  const q = S.lmQuery || '';
  return `<div class="page-head"><div class="ph-text"><div class="kicker">Настройки → Тексты</div><h1>Тексты песен</h1><div class="page-sub">Редактирование, ручной ввод и пересканирование через Whisper</div></div></div>
  <div class="panel lm-panel">
    <div class="row lm-toolbar">
      <button class="ghost-btn small-btn" data-action="nav" data-view="settings" type="button">${icon('left', 16)}В настройки</button>
      <input class="input" id="lmSearch" placeholder="Поиск по названию, исполнителю, альбому…" value="${esc(q)}" autocomplete="off" spellcheck="false">
      ${IS_ANDROID ? `<button class="ghost-btn small-btn" data-action="nav" data-view="sync" type="button">${icon('sync', 16)}Синхронизировать</button>` : `<button class="ghost-btn small-btn" data-action="rescan" type="button">${icon('sync', 16)}Пересканировать библиотеку</button>`}
    </div>
    <div class="hint" style="margin-top:8px">Выберите трек → откроется редактор. Там можно сохранить текст как есть, вручную поправить таймкоды или нажать «Пересканировать» — Whisper заново расставит время строк.${IS_ANDROID && !S.android.serverUrl ? ' Для редактирования на телефоне нужна связь с ПК.' : ''}</div>
    <div class="lm-count" id="lmCount"></div>
    <div class="lm-list" id="lmList"></div>
  </div>`;
}

function renderLyricsManagerList() {
  const list = document.getElementById('lmList');
  if (!list) return;
  const q = (S.lmQuery || '').trim().toLowerCase();
  let arr = (S.library.tracks || []).filter((t) => !q || `${t.title || ''} ${t.artist || ''} ${t.album || ''}`.toLowerCase().includes(q));
  arr.sort((a, b) => (a.artist || '').localeCompare(b.artist || '', 'ru') || (a.title || '').localeCompare(b.title || '', 'ru'));
  const total = arr.length;
  arr = arr.slice(0, 100);
  const cnt = document.getElementById('lmCount'); if (cnt) cnt.textContent = total ? `Показано ${arr.length} из ${total}` : '';
  list.innerHTML = arr.length
    ? arr.map((t) => `<div class="lm-row"><div class="lm-main">${coverHtml(t.cover, 'lm-cover', 36, t.id)}<div class="lm-texts"><div class="lm-title">${esc(t.title || 'Без названия')}</div><div class="lm-sub">${esc(t.artist || 'Неизвестный исполнитель')}${t.album ? ' · ' + esc(t.album) : ''} · ${fmtTime(t.duration || 0)}</div></div></div><button class="ghost-btn small-btn" data-action="lyrics-edit-open" data-id="${esc(t.id)}" type="button">${icon('edit', 15)}Редактировать</button></div>`).join('')
    : '<div class="muted" style="padding:18px 4px">Ничего не найдено</div>';
}

function bindLyricsManager() {
  const inp = document.getElementById('lmSearch');
  if (inp) inp.addEventListener('input', () => { S.lmQuery = inp.value; renderLyricsManagerList(); });
  renderLyricsManagerList();
}

function setLyricsEditorStatus(text, isError = false) {
  const el = document.getElementById('lyricsEditorStatus');
  if (!el) return;
  el.textContent = text || '';
  el.style.color = isError ? '#ff9b9b' : '';
}

function setLyricsEditorBusy(busy) {
  ['lyricsEditorSave', 'lyricsEditorAlign', 'lyricsEditorReset'].forEach((id) => {
    const b = document.getElementById(id); if (b) b.disabled = !!busy;
  });
}

async function openLyricsEditor(trackId) {
  if (IS_ANDROID && !String(S.android.serverUrl || '').trim()) { toast('Нужна связь с компьютером — текст хранится на ПК', 'error'); return; }
  const t = trackById(trackId);
  if (!t) { toast('Трек не найден', 'error'); return; }
  closeModal();
  const token = Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  S.lyricsEditor = { trackId, token };
  openModal(`<div class="lyrics-editor">
    <h3>${icon('edit', 18)} Текст песни</h3>
    <div class="hint" style="margin:-4px 0 10px">${esc(t.artist || '')} — ${esc(t.title || '')}</div>
    <textarea id="lyricsEditorText" class="input" spellcheck="false" placeholder="Вставь текст строками или вставь LRC с таймкодами [00:12.34]…"></textarea>
    <div class="lyrics-editor-status" id="lyricsEditorStatus">Загружаем текущий текст…</div>
    <div class="lyrics-editor-actions">
      <button class="ghost-btn small-btn" data-action="modal-close" type="button">Закрыть</button>
      <button class="ghost-btn small-btn" id="lyricsEditorReset" data-action="lyrics-editor-reset" type="button">${icon('trash', 15)}Сбросить текст</button>
      <button class="ghost-btn small-btn" id="lyricsEditorSave" data-action="lyrics-editor-save" type="button">${icon('check', 15)}Сохранить</button>
      <button class="primary-btn small-btn" id="lyricsEditorAlign" data-action="lyrics-editor-align" type="button">${icon('sync', 15)}Пересканировать</button>
    </div>
  </div>`);
  S.modal = { type: 'lyrics-editor', trackId };
  try {
    const r = await api('/api/tracks/' + encodeURIComponent(trackId) + '/lyrics', { timeout: 30000 });
    if (!S.lyricsEditor || S.lyricsEditor.token !== token) return;
    const ta = document.getElementById('lyricsEditorText'); if (ta) ta.value = r.text || '';
    setLyricsEditorStatus(r.synced ? 'Текст синхронизирован. Можно править строки и таймкоды.' : 'Текст без таймкодов — нажми «Пересканировать», чтобы расставить время.');
  } catch (e) {
    if (!S.lyricsEditor || S.lyricsEditor.token !== token) return;
    if (e.status === 404 || e.code === 'NO_LYRICS') setLyricsEditorStatus('Текста пока нет — впиши свой ниже.');
    else setLyricsEditorStatus(e.message || 'Не удалось загрузить текст', true);
  }
}

async function saveLyricsEditor(sync) {
  const ed = S.lyricsEditor;
  if (!ed) return;
  const ta = document.getElementById('lyricsEditorText');
  const text = String(ta?.value || '').replace(/\r\n?/g, '\n').trim();
  if (!text) { setLyricsEditorStatus('Вставь текст песни', true); return; }
  if (text.length > 80000) { setLyricsEditorStatus('Текст слишком большой — максимум 80 000 символов', true); return; }
  const token = ed.token, trackId = ed.trackId;
  setLyricsEditorBusy(true);
  try {
    if (sync) {
      setLyricsEditorStatus('Отправляем текст на пересканирование…');
      const r = await api('/api/tracks/' + encodeURIComponent(trackId) + '/lyrics/align', { method: 'POST', body: { text }, timeout: 30000 });
      if (!S.lyricsEditor || S.lyricsEditor.token !== token) return;
      const job = r.job;
      if (!job) throw new Error('Сервер не вернул задание');
      if (job.status === 'done') { await finishLyricsEditorJob(job, token); return; }
      setLyricsEditorStatus('Подготовка…');
      pollLyricsEditorJob(job.id, token);
    } else {
      setLyricsEditorStatus('Сохраняем…');
      const r = await api('/api/tracks/' + encodeURIComponent(trackId) + '/lyrics/manual', { method: 'POST', body: { text }, timeout: 30000 });
      if (!S.lyricsEditor || S.lyricsEditor.token !== token) return;
      if (ta) ta.value = r.text || text;
      setLyricsEditorStatus(r.synced ? 'Сохранено (с таймкодами).' : 'Сохранено как обычный текст без таймкодов.');
      toast('Текст сохранён', 'ok');
      setLyricsEditorBusy(false);
    }
  } catch (e) {
    if (!S.lyricsEditor || S.lyricsEditor.token !== token) return;
    setLyricsEditorStatus(e.message || 'Не удалось сохранить текст', true);
    setLyricsEditorBusy(false);
  }
}

async function finishLyricsEditorJob(job, token) {
  const ed = S.lyricsEditor;
  if (!ed || ed.token !== token) return;
  try {
    const r = await api('/api/tracks/' + encodeURIComponent(ed.trackId) + '/lyrics', { timeout: 30000 });
    if (!S.lyricsEditor || S.lyricsEditor.token !== token) return;
    const ta = document.getElementById('lyricsEditorText'); if (ta) ta.value = r.text || '';
  } catch { /* оставляем введённый текст в поле */ }
  const res = job.result || {};
  const msg = typeof res.matchedLines === 'number'
    ? `Пересканировано: совпало ${res.matchedLines} из ${res.lines} строк` + (job.warning ? ' — ' + job.warning : '')
    : 'Текст пересканирован';
  setLyricsEditorStatus(msg);
  setLyricsEditorBusy(false);
  toast('Текст пересканирован', 'ok');
}

async function pollLyricsEditorJob(jobId, token) {
  if (!S.lyricsEditor || S.lyricsEditor.token !== token) return;
  let job;
  try {
    job = (await api('/api/lyrics-align/' + encodeURIComponent(jobId), { timeout: 15000 })).job;
  } catch (e) {
    if (!S.lyricsEditor || S.lyricsEditor.token !== token) return;
    setLyricsEditorStatus('Потеряна связь с компьютером: ' + (e.message || 'нет ответа'), true);
    setLyricsEditorBusy(false);
    return;
  }
  if (!S.lyricsEditor || S.lyricsEditor.token !== token) return;
  if (job.status === 'done') { await finishLyricsEditorJob(job, token); return; }
  if (job.status === 'error') {
    setLyricsEditorStatus(job.error || 'Не удалось пересканировать', true);
    setLyricsEditorBusy(false);
    return;
  }
  const step = job.step === 'converting' ? 'Конвертируем аудио…'
    : job.step === 'transcribing' ? 'Whisper слушает песню…'
    : job.step === 'aligning' ? 'Сопоставляем строки с музыкой…'
    : 'Подготовка…';
  setLyricsEditorStatus(step + (job.progress ? ' ' + job.progress + '%' : ''));
  setTimeout(() => { pollLyricsEditorJob(jobId, token); }, 1200);
}

async function resetLyricsEditor() {
  const ed = S.lyricsEditor;
  if (!ed) return;
  if (!window.confirm('Удалить сохранённый текст этого трека? Следующий запрос снова возьмёт текст из Яндекса, если он там есть.')) return;
  const token = ed.token;
  setLyricsEditorBusy(true);
  try {
    await api('/api/tracks/' + encodeURIComponent(ed.trackId) + '/lyrics', { method: 'DELETE', timeout: 15000 });
    if (!S.lyricsEditor || S.lyricsEditor.token !== token) return;
    const ta = document.getElementById('lyricsEditorText'); if (ta) ta.value = '';
    setLyricsEditorStatus('Сохранённый текст удалён. Впиши новый или закрой и открой трек заново.');
    toast('Текст сброшен', 'ok');
    setLyricsEditorBusy(false);
  } catch (e) {
    setLyricsEditorStatus(e.message || 'Не удалось сбросить текст', true);
    setLyricsEditorBusy(false);
  }
}

function renderView(opts = {}) {
  const v = $('#view');
  const key = S.view + ':' + (S.detail || '');
  const savedScroll = S.scroll[key] || 0;
  let html = '';
  switch (S.view) {
    case 'tracks': html = viewLibrary(false); break;
    case 'wave': html = viewYandexUnified(); break;
    case 'yandex': html = viewYandexUnified(); break;
    case 'yplaylist': html = viewYandexPlaylist(S.detail); break;
    case 'yartist': html = viewYandexArtist(S.detail); break;
    case 'yalbum': html = viewYandexAlbum(S.detail); break;
    case 'ysimilar': html = viewYandexSimilar(S.detail); break;
    case 'favorites': html = viewLibrary(true); break;
    case 'artists': html = viewArtists(); break;
    case 'artist': html = viewArtistDetail(S.detail); break;
    case 'albums': html = viewAlbums(); break;
    case 'album': html = viewAlbumDetail(S.detail); break;
    case 'playlists': html = viewPlaylists(); break;
    case 'playlist': html = viewPlaylist(S.detail); break;
    case 'downloads': html = IS_ANDROID ? viewAndroidRemoteDownloads() : viewDownloads(); break;
    case 'stats': html = viewStats(); break;
    case 'sync': html = viewSync(); break;
    case 'settings': html = IS_ANDROID ? viewSettingsAndroid() : viewSettingsDesktop(); break;
    case 'lyricsManager': html = viewLyricsManager(); break;
    case 'stage': html = viewStage(); break;
    case 'home': html = viewHome(); break;
    case 'game': html = viewGame(); break;
    default: html = viewLibrary(false);
  }
  v.innerHTML = html;
  if (isWaveView()) S._waveUiSig = waveUiSig();
  if (S.view === 'lyricsManager') bindLyricsManager();
  document.body.classList.toggle('home-view', S.view === 'home');
  if (!opts.reset) v.scrollTop = savedScroll;
  if (S.view === 'downloads') renderJobsList();
  if (S.view === 'sync' && IS_ANDROID) { updateSyncProgressUI(); updateLyricsSyncUI(); }
  if (S.view === 'stage' || S.view === 'home') { startStageVisuals(); syncStageUI(); }
  else if (S.view === 'game' && S.gameTab === 'bullet') { startStageVisuals('gameEq'); updateBulletUI(); }
  else { stopStageVisuals(); document.body.classList.remove('bullet-mode'); }
  if (S.view === 'settings' && S.eqDebug) startEqDebug(); else stopEqDebugLoop();
  if (S.view === 'settings' && IS_ANDROID) syncVizAudio(true);
  renderMobileTabs();
}
let scrollSaveTimer = null;
function onViewScroll() {
  clearTimeout(scrollSaveTimer);
  scrollSaveTimer = setTimeout(() => { S.scroll[S.view + ':' + (S.detail || '')] = $('#view').scrollTop; }, 150);
}

// ============================================================ плеер
const audio = $('#audio');
audio.crossOrigin = 'anonymous';
const P = S.player;
S.volume = 80;
try { const sv = localStorage.getItem('om_volume'); if (sv !== null && sv !== '' && !Number.isNaN(Number(sv))) S.volume = Math.max(0, Math.min(100, Number(sv))); } catch { /* ignore */ }

// ============================================================ дождь (фон + шум на репите)
const rainAudio = $('#rainAudio');
const ambientAudio = $('#ambientAudio');
try {
  S.rain.enabled = localStorage.getItem('om_rain') === '1';
  S.rain.trackId = localStorage.getItem('om_ambient_track') || '';
  const rvRaw = localStorage.getItem('om_rain_vol');
  if (rvRaw !== null && rvRaw !== '') {
    const rv = Number(rvRaw);
    if (isFinite(rv) && rv >= 0 && rv <= 1) S.rain.volume = rv;
  }
} catch { /* ignore */ }
if (rainAudio) { rainAudio.loop = true; rainAudio.volume = Math.max(0, Math.min(1, S.rain.volume)); }
// Дождь через Web Audio AudioBufferSourceNode с loop=true — без паузы и щелчка на стыке 5-минутного файла.
const rainSound = { ctx: null, source: null, gain: null, buffer: null, playing: false, pausedByPlayback: false };
const rainState = { canvas: null, ctx: null, raf: 0, drops: [], last: 0, w: 0, h: 0 };
let rainBlobUrl = null;
function rainResize() {
  const c = rainState.canvas || (rainState.canvas = document.getElementById('rainCanvas'));
  if (!c) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = window.innerWidth, H = window.innerHeight;
  c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
  rainState.ctx = c.getContext('2d');
  rainState.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  rainState.w = W; rainState.h = H;
  rainState.ctx.lineCap = 'round';
  if (!rainState.drops.length) {
    const count = Math.max(90, Math.min(300, Math.round(W * H / 3700)));
    for (let i = 0; i < count; i++) {
      const layer = i % 3;
      rainState.drops.push({
        x: Math.random() * (W + 140) - 20,
        y: Math.random() * H,
        len: 13 + layer * 11 + Math.random() * 22,
        speed: 430 + layer * 210 + Math.random() * 430,
        alpha: 0.1 + layer * 0.075 + Math.random() * 0.16,
        width: 0.8 + layer * 0.45 + Math.random() * 0.35,
      });
    }
  }
}
function rainFrame(now) {
  if (!S.rain.enabled) { rainState.raf = 0; return; }
  const dt = Math.min(0.05, Math.max(0.001, (now - rainState.last) / 1000 || 0.016));
  rainState.last = now;
  const ctx = rainState.ctx; if (!ctx) return;
  ctx.clearRect(0, 0, rainState.w, rainState.h);
  for (const d of rainState.drops) {
    d.y += d.speed * dt; d.x -= d.speed * 0.12 * dt;
    if (d.y > rainState.h + 20) { d.y = -d.len - Math.random() * rainState.h * 0.2; d.x = Math.random() * (rainState.w + 120) - 20; }
    if (d.x < -30) d.x += rainState.w + 50;
    ctx.strokeStyle = 'rgba(178, 215, 255, ' + d.alpha.toFixed(2) + ')';
    ctx.lineWidth = d.width;
    // капля летит вниз-влево, значит её верхний хвост должен быть правее нижнего конца
    ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.len * 0.16, d.y - d.len); ctx.stroke();
  }
  rainState.raf = requestAnimationFrame(rainFrame);
}
let ambientBlobUrl = null;
let ambientLoadToken = 0;
function ambientTrack() { const id = S.rain && S.rain.trackId; return id ? trackById(id) : null; }
function ambientLabel() { const t = ambientTrack(); return t ? (t.title || 'Трек') : 'Обычный дождь'; }
/** Запуск выбранного трека как фонового эмбиента (петлёй, отдельный audio, без вмешательства в основной плеер). */
async function startAmbientTrack(t) {
  const token = ++ambientLoadToken;
  document.body.classList.add('rain-on');
  rainSound.pausedByPlayback = false;
  rainState.last = performance.now();
  rainResize();
  if (!rainState.raf) rainState.raf = requestAnimationFrame(rainFrame);
  if (rainSound.source) { try { rainSound.source.stop(); } catch { /* ignore */ } try { rainSound.source.disconnect(); } catch { /* ignore */ } rainSound.source = null; }
  if (rainSound.gain) { try { rainSound.gain.disconnect(); } catch { /* ignore */ } rainSound.gain = null; }
  rainSound.playing = false;
  if (rainAudio) { try { rainAudio.pause(); } catch { /* ignore */ } }
  if (!ambientAudio) return;
  const src = trackSrc(t);
  const fallback = async (msg) => {
    logAndroidError('ambient', msg || 'no src', { trackId: t.id });
    toast('Не удалось включить эмбиент — включён обычный дождь', 'error');
    S.rain.trackId = '';
    try { localStorage.removeItem('om_ambient_track'); } catch { /* ignore */ }
    await startRain();
  };
  if (!src) { await fallback('no src'); return; }
  ambientAudio.loop = true;
  ambientAudio.volume = Math.max(0, Math.min(1, S.rain.volume));
  try {
    if (IS_ANDROID) {
      // На Android читаем файл целиком в Blob (обходит Range/moov-концовку WebView).
      const r = await fetch(src, { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = await r.arrayBuffer();
      if (!buf.byteLength) throw new Error('пустой файл');
      if (token !== ambientLoadToken || S.rain.trackId !== t.id) return;
      if (ambientBlobUrl) { try { URL.revokeObjectURL(ambientBlobUrl); } catch { /* ignore */ } }
      const ext = String(t.ext || '').toLowerCase();
      ambientBlobUrl = URL.createObjectURL(new Blob([buf], { type: ext === 'mp3' ? 'audio/mpeg' : 'audio/mp4' }));
      ambientAudio.dataset.src = src;
      ambientAudio.src = ambientBlobUrl;
      ambientAudio.load();
    } else if (ambientAudio.dataset.src !== src) {
      ambientAudio.dataset.src = src;
      ambientAudio.src = src;
      ambientAudio.load();
    }
    if (token !== ambientLoadToken || S.rain.trackId !== t.id) return;
    if (S.rain.enabled) await ambientAudio.play();
    if (S.rain.enabled && P.currentId && audio.paused) pauseRainPlayback();
  } catch (e) {
    if (token !== ambientLoadToken) return;
    await fallback(String(e && e.message ? e.message : e));
  }
}
async function startRain() {
  const at = ambientTrack();
  if (S.rain && S.rain.trackId && !at) {
    S.rain.trackId = '';
    try { localStorage.removeItem('om_ambient_track'); } catch { /* ignore */ }
  }
  if (at) { await startAmbientTrack(at); return; }
  if (ambientAudio) { try { ambientAudio.pause(); } catch { /* ignore */ } }
  document.body.classList.add('rain-on');
  rainSound.pausedByPlayback = false;
  rainState.last = performance.now();
  rainResize();
  if (!rainState.raf) rainState.raf = requestAnimationFrame(rainFrame);
  // Сначала бесшовный луп через Web Audio; если Web Audio недоступен — старый <audio loop>.
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      if (!rainSound.ctx) rainSound.ctx = new AC();
      const ctx = rainSound.ctx;
      if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
      if (!rainSound.buffer) {
        const r = await fetch('rain.mp3', { cache: 'no-store' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const arr = await r.arrayBuffer();
        rainSound.buffer = await new Promise((resolve, reject) => ctx.decodeAudioData(arr, resolve, reject));
      }
      if (rainSound.source) { try { rainSound.source.stop(); } catch { /* ignore */ } try { rainSound.source.disconnect(); } catch { /* ignore */ } }
      if (rainSound.gain) { try { rainSound.gain.disconnect(); } catch { /* ignore */ } }
      const src = ctx.createBufferSource();
      src.buffer = rainSound.buffer;
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = Math.max(0, Math.min(1, S.rain.volume));
      src.connect(gain); gain.connect(ctx.destination);
      src.start(0);
      rainSound.source = src; rainSound.gain = gain; rainSound.playing = true;
      if (rainAudio) { try { rainAudio.pause(); } catch { /* ignore */ } }
      if (P.currentId && audio.paused) pauseRainPlayback();
      return;
    }
  } catch (e) {
    logAndroidError('rain', 'gapless: ' + String(e && e.message ? e.message : e));
  }
  if (!rainAudio) return;
  rainAudio.volume = Math.max(0, Math.min(1, S.rain.volume));
  try {
    if (IS_ANDROID && !rainBlobUrl) {
      // на Android статический ассет отдаётся WebResourceResponse без Range — читаем rain.mp3 целиком в Blob
      const r = await fetch('rain.mp3', { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const b = await r.blob();
      rainBlobUrl = URL.createObjectURL(new Blob([b], { type: 'audio/mpeg' }));
      rainAudio.src = rainBlobUrl;
      rainAudio.load();
    }
    if (S.rain.enabled) await rainAudio.play(); // WebView может ждать жеста — пользователь уже нажал кнопку
    rainSound.playing = true;
  } catch (e) { logAndroidError('rain', String(e && e.message ? e.message : e)); }
  if (S.rain.enabled && P.currentId && audio.paused) pauseRainPlayback();
}
function stopRain() {
  document.body.classList.remove('rain-on');
  if (rainState.raf) { cancelAnimationFrame(rainState.raf); rainState.raf = 0; }
  if (rainSound.source) { try { rainSound.source.stop(); } catch { /* ignore */ } try { rainSound.source.disconnect(); } catch { /* ignore */ } rainSound.source = null; }
  if (rainSound.gain) { try { rainSound.gain.disconnect(); } catch { /* ignore */ } rainSound.gain = null; }
  rainSound.playing = false;
  rainSound.pausedByPlayback = false;
  if (rainAudio) { try { rainAudio.pause(); } catch { /* ignore */ } }
  if (ambientAudio) { try { ambientAudio.pause(); } catch { /* ignore */ } }
  if (rainState.ctx) { try { rainState.ctx.clearRect(0, 0, rainState.w, rainState.h); } catch { /* ignore */ } }
}
/** Пауза эмбиента вместе с музыкой: он остаётся включённым, звук и анимация замирают. */
function pauseRainPlayback() {
  if (!S.rain || !S.rain.enabled) return;
  rainSound.pausedByPlayback = true;
  if (ambientTrack()) {
    if (ambientAudio) { try { ambientAudio.pause(); } catch { /* ignore */ } }
  } else if (rainSound.ctx) {
    try { rainSound.ctx.suspend().catch(() => {}); } catch { /* ignore */ }
  } else if (rainAudio) {
    try { rainAudio.pause(); } catch { /* ignore */ }
  }
  if (rainState.raf) { cancelAnimationFrame(rainState.raf); rainState.raf = 0; }
}
/** Возобновление эмбиента с того же места после снятия паузы с музыки. */
function resumeRainPlayback() {
  if (!S.rain || !S.rain.enabled || !rainSound.pausedByPlayback) return;
  rainSound.pausedByPlayback = false;
  if (ambientTrack()) {
    if (ambientAudio) ambientAudio.play().catch(() => {});
  } else if (rainSound.ctx) {
    try { rainSound.ctx.resume().catch(() => {}); } catch { /* ignore */ }
  } else if (rainAudio) {
    rainAudio.play().catch(() => {});
  }
  if (!rainState.raf && rainState.ctx) {
    rainState.last = performance.now();
    rainState.raf = requestAnimationFrame(rainFrame);
  }
}
let ambientLongPressSuppress = null;
let ambientPressTimer = 0;
function toggleRain() {
  S.rain.enabled = !S.rain.enabled;
  try { localStorage.setItem('om_rain', S.rain.enabled ? '1' : '0'); } catch { /* ignore */ }
  if (S.rain.enabled) startRain(); else stopRain();
  if (S.view === 'settings' || S.view === 'home' || S.view === 'stage') renderView();
  const t = ambientTrack();
  toast(S.rain.enabled ? ('Эмбиент включён' + (t ? ': ' + (t.title || 'Трек') : ' — обычный дождь')) : 'Эмбиент выключен', 'ok');
}
function openAmbientMenu() {
  const curId = S.rain && S.rain.trackId ? String(S.rain.trackId) : '';
  openModal(`<div class="ambient-sheet">
    <h3>${icon('rain', 18)} Эмбиент</h3>
    <div class="hint" style="margin:-4px 0 9px">Что звучит на фоне вместе с музыкой. Нажмите на кнопку эмбиента — включить или выключить, зажмите — открыть этот выбор.</div>
    <div class="ambient-vol-menu"><label for="ambientVolMenu">Громкость эмбиента</label><input id="ambientVolMenu" type="range" min="0" max="100" step="1" value="${Math.round((S.rain && S.rain.volume !== undefined ? S.rain.volume : .5) * 100)}" style="--p:${Math.round((S.rain && S.rain.volume !== undefined ? S.rain.volume : .5) * 100)}%"><span id="ambientVolMenuValue">${Math.round((S.rain && S.rain.volume !== undefined ? S.rain.volume : .5) * 100)}%</span></div>
    <button class="ambient-row ${!curId ? 'active' : ''}" data-action="ambient-select" data-kind="rain" type="button"><span class="ambient-ico">${icon('rain', 22)}</span><span class="ambient-ti"><b>Обычный дождь</b><span>Предустановленный эмбиент</span></span><span class="ambient-check">${!curId ? icon('check', 18) : ''}</span></button>
    <div class="hint" style="margin:12px 0 5px">Или выберите любой трек из медиатеки — он будет играть на репите на фоне.</div>
    <input class="input" id="ambientSearch" placeholder="Поиск трека по названию или исполнителю…" autocomplete="off" spellcheck="false">
    <div class="ambient-list" id="ambientList"></div>
    <div class="modal-actions"><button class="ghost-btn small-btn" data-action="modal-close" type="button">Закрыть</button></div>
  </div>`);
  S.modal = { type: 'ambient-picker', query: '' };
  renderAmbientPickerList();
  const inp = document.getElementById('ambientSearch');
  if (inp) inp.addEventListener('input', () => { if (S.modal && S.modal.type === 'ambient-picker') { S.modal.query = inp.value; renderAmbientPickerList(); } });
}
function renderAmbientPickerList() {
  const list = document.getElementById('ambientList');
  if (!list || !S.modal || S.modal.type !== 'ambient-picker') return;
  const q = String(S.modal.query || '').trim().toLowerCase();
  const curId = S.rain && S.rain.trackId ? String(S.rain.trackId) : '';
  const arr = (S.library.tracks || []).filter((x) => !q || `${x.title || ''} ${x.artist || ''} ${x.album || ''}`.toLowerCase().includes(q));
  arr.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'ru') || (a.artist || '').localeCompare(b.artist || '', 'ru'));
  list.innerHTML = arr.slice(0, 100).map((x) => `<button class="ambient-row ${x.id === curId ? 'active' : ''}" data-action="ambient-select" data-kind="track" data-id="${esc(x.id)}" type="button"><span class="ambient-ico">${coverHtml(x.cover, 'ambient-cover', 36, x.id)}</span><span class="ambient-ti"><b>${esc(x.title || 'Без названия')}</b><span>${esc(x.artist || '')}${x.album ? ' · ' + esc(x.album) : ''}</span></span><span class="ambient-check">${x.id === curId ? icon('check', 18) : ''}</span></button>`).join('') || '<div class="muted" style="padding:14px 2px">Ничего не найдено</div>';
}
function selectAmbient(trackId) {
  const id = trackId && trackById(trackId) ? String(trackId) : '';
  S.rain.trackId = id;
  try { if (id) localStorage.setItem('om_ambient_track', id); else localStorage.removeItem('om_ambient_track'); } catch { /* ignore */ }
  S.rain.enabled = true;
  try { localStorage.setItem('om_rain', '1'); } catch { /* ignore */ }
  closeModal();
  stopRain();
  startRain();
  if (S.view === 'settings' || S.view === 'home' || S.view === 'stage') renderView();
  const t = ambientTrack();
  toast(t ? ('Эмбиент: ' + (t.title || 'трек')) : 'Эмбиент: обычный дождь', 'ok');
}
function rainPanelHtml() {
  const on = !!(S.rain && S.rain.enabled);
  const vol = Math.round((S.rain && S.rain.volume !== undefined ? S.rain.volume : 0.5) * 100);
  const mvol = Math.max(0, Math.min(100, Math.round(Number(S.volume) || 0)));
  const cur = ambientLabel();
  return `<div class="panel rain-panel"><h2>${icon('volume', 19)} Громкость и эмбиент</h2>
    <div class="field" style="margin-top:0"><label>Громкость музыки</label>
      <div class="row" style="align-items:center"><input id="musicVolumeSetting" class="range" type="range" min="0" max="100" value="${mvol}" aria-label="Громкость музыки" style="flex:1;--p:${mvol}%"><span class="muted" id="musicVolLabel" style="min-width:42px;text-align:right">${mvol}%</span></div>
    </div>
    <div class="field"><label>Громкость эмбиента</label>
      <div class="row" style="align-items:center"><input id="rainVolume" class="range" type="range" min="0" max="100" value="${vol}" aria-label="Громкость эмбиента" style="flex:1;--p:${vol}%"><span class="muted" id="rainVolLabel" style="min-width:42px;text-align:right">${vol}%</span></div>
    </div>
    <div class="hint" style="margin-top:2px">Громкости независимые: музыка и эмбиент регулируются отдельно. Эмбиент играет на репите вместе с музыкой; по умолчанию — обычный дождь.</div>
    <div class="row" style="margin-top:10px;align-items:center"><button class="${on ? 'primary-btn' : 'ghost-btn'} small-btn" data-action="rain-toggle" type="button">${icon('rain', 16)}${on ? 'Выключить эмбиент' : 'Включить эмбиент'}</button><button class="ghost-btn small-btn" data-action="ambient-menu" type="button" title="Выбрать эмбиент">${icon('music', 16)}<span style="max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(cur)}</span></button></div>
  </div>`;
}

const GITHUB_RELEASE_REPO = 'V1ri0n/SpectraMusic';
function getUpdateState() {
  if (!S.updateCheck) {
    let checkedAt = 0;
    try { checkedAt = Number(localStorage.getItem('om_update_check_at') || 0) || 0; } catch { /* ignore */ }
    S.updateCheck = { checkedAt, latest: null, error: '', checking: false };
  }
  return S.updateCheck;
}
function getAppVersion() {
  if (IS_ANDROID) { try { return String(NATIVE.getVersion ? NATIVE.getVersion() : '').replace(/^v/, ''); } catch { /* ignore */ } }
  return String((S.state && S.state.version) || '').replace(/^v/, '');
}
function parseAppVersion(v) { const m = String(v || '').replace(/^v/, '').match(/^(\d+)\.(\d+)\.(\d+)/); return m ? [+m[1], +m[2], +m[3]] : null; }
function isNewerAppVersion(a, b) {
  const x = parseAppVersion(a), y = parseAppVersion(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
function updateAsset(suffix) {
  const latest = getUpdateState().latest;
  if (!latest || !Array.isArray(latest.assets)) return null;
  const want = String(suffix || '').toLowerCase();
  return latest.assets.find((a) => String(a.name || '').toLowerCase().endsWith(want)) || null;
}
function updateDownloadUrl() {
  const a = updateAsset(IS_ANDROID ? '.apk' : '.zip');
  return a ? a.url : ((getUpdateState().latest && getUpdateState().latest.url) || ('https://github.com/' + GITHUB_RELEASE_REPO + '/releases/latest'));
}
function updateHasNew() {
  const st = getUpdateState(), cur = getAppVersion();
  return !!(st.latest && cur && isNewerAppVersion(st.latest.version, cur));
}
function updateAutoCheckEnabled() { try { return localStorage.getItem('om_update_check_enabled') !== '0' && localStorage.getItem('om_update_notifications') !== '0'; } catch { return true; } }
async function checkForUpdates(force = false) {
  if (!force && !updateAutoCheckEnabled()) { renderUpdateNotice(); return; }
  const st = getUpdateState();
  const now = Date.now();
  if (!force && now - st.checkedAt < 6 * 60 * 60 * 1000) { renderUpdateNotice(); return; }
  if (st.checking) return;
  st.checking = true; st.error = '';
  if (S.view === 'settings') renderView();
  const ctrl = new AbortController();
  const timeout = setTimeout(() => { try { ctrl.abort(); } catch { /* ignore */ } }, 8000);
  try {
    const r = await fetch('https://api.github.com/repos/' + GITHUB_RELEASE_REPO + '/releases/latest', { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store', signal: ctrl.signal });
    if (!r.ok) throw new Error('GitHub: HTTP ' + r.status);
    const j = await r.json();
    const assets = (Array.isArray(j.assets) ? j.assets : []).map((a) => ({ name: String(a.name || ''), url: String(a.browser_download_url || ''), size: Number(a.size) || 0, digest: String(a.digest || '') }));
    st.latest = { version: String(j.tag_name || '').replace(/^v/, ''), tag: String(j.tag_name || ''), name: String(j.name || j.tag_name || ''), url: String(j.html_url || ''), publishedAt: String(j.published_at || ''), assets };
    st.checkedAt = Date.now();
    try { localStorage.setItem('om_update_check_at', String(st.checkedAt)); } catch { /* ignore */ }
    st.error = '';
  } catch (e) {
    st.error = String(e && e.message ? e.message : e);
  } finally {
    clearTimeout(timeout);
    st.checking = false;
    renderUpdateNotice();
    if (S.view === 'settings') renderView();
  }
}
function renderUpdateNotice() {
  const el = document.getElementById('updateNotice');
  if (!el) return;
  const st = getUpdateState();
  const cur = getAppVersion();
  const latest = st.latest;
  let dismissed = '';
  try { dismissed = localStorage.getItem('om_update_dismissed') || ''; } catch { /* ignore */ }
  const has = !!(latest && cur && isNewerAppVersion(latest.version, cur) && dismissed !== latest.version && updateAutoCheckEnabled());
  if (!has) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  const action = IS_ANDROID
    ? `<button class="primary-btn small-btn" data-action="android-github-update" type="button">${icon('download', 15)}Установить</button>`
    : `<button class="primary-btn small-btn" data-action="open-url" data-url="${esc(updateDownloadUrl())}" type="button">${icon('download', 15)}Скачать</button>`;
  el.innerHTML = `<span class="un-ico">${icon('download', 18)}</span><span class="un-text"><b>Доступно обновление ${esc(latest.version)}</b><small>у тебя ${esc(cur)}</small></span>${action}<button class="icon-btn small" data-action="update-dismiss" data-version="${esc(latest.version)}" type="button" aria-label="Скрыть уведомление">${icon('x', 15)}</button>`;
  el.classList.remove('hidden');
}
function updatePanelHtml() {
  const st = getUpdateState(), cur = getAppVersion() || '—', latest = st.latest;
  const has = updateHasNew(), auto = updateAutoCheckEnabled();
  let stateText;
  if (st.checking) stateText = 'Проверяем обновления через GitHub…';
  else if (st.error) stateText = 'Не удалось проверить: ' + st.error;
  else if (has) stateText = 'Доступна новая версия ' + latest.version;
  else if (!auto && !latest) stateText = 'Автопроверка обновлений отключена.';
  else if (latest) stateText = 'У тебя последняя версия — ' + cur;
  else stateText = 'Проверим наличие новой версии на GitHub.';
  let btn = '';
  if (has) btn = IS_ANDROID ? `<button class="primary-btn small-btn" data-action="android-github-update" type="button">${icon('download', 16)}Установить ${esc(latest.version)}</button>` : `<button class="primary-btn small-btn" data-action="open-url" data-url="${esc(updateDownloadUrl())}" type="button">${icon('download', 16)}Скачать ${esc(latest.version)}</button>`;
  const sub = auto ? 'Приложение само проверяет GitHub при запуске и раз в 6 часов.' : 'Автоматическая проверка выключена. Кнопка «Проверить обновления» работает вручную.';
  return `<div class="panel update-panel"><h2>${icon('download', 19)} Обновления</h2>
    <div class="hint" style="margin-top:0">Текущая версия: <b>${esc(cur)}</b>. ${sub}</div>
    <div class="status-line" style="margin-top:8px">${st.checking ? '<span class="spinner"></span>' : has ? icon('download', 16) : st.error ? icon('info', 16) : icon('check', 16)}<span class="${has ? '' : st.error ? 'muted' : 'ok'}">${esc(stateText)}</span></div>
    <div class="row" style="margin-top:10px"><button class="ghost-btn small-btn" data-action="update-check" type="button" ${st.checking ? 'disabled' : ''}>${icon('sync', 15)}Проверить обновления</button>${btn}<button class="ghost-btn small-btn" data-action="update-toggle-check" type="button">${auto ? 'Отключить проверку обновлений' : 'Включить проверку обновлений'}</button></div>
  </div>`;
}
function downloadGithubUpdate() {
  if (!IS_ANDROID) { return; }
  const latest = getUpdateState().latest;
  const a = updateAsset('.apk');
  if (!latest || !a || !NATIVE || typeof NATIVE.installUpdate !== 'function') { toast('В релизе нет APK для установки — открою страницу релиза'); try { if (latest && NATIVE && NATIVE.openExternal) NATIVE.openExternal(latest.url); } catch { /* ignore */ } return; }
  S.android.update = { status: 'downloading', progress: 0, error: '' };
  renderUpdateNotice();
  if (S.view === 'settings' || S.view === 'sync') renderView();
  try {
    const sha = String(a.digest || '').replace(/^sha256:/i, '');
    const ok = NATIVE.installUpdate(a.url, '', sha);
    if (!ok) throw new Error('Не удалось запустить загрузку');
  } catch (e) {
    S.android.update = { status: 'error', progress: 0, error: String(e && e.message ? e.message : 'ошибка') };
    renderUpdateNotice();
    if (S.view === 'settings' || S.view === 'sync') renderView();
    toast('Не удалось запустить обновление', 'error');
  }
}

function getQueueTracks() { return P.queue.map(trackById).filter(Boolean); }
function setQueue(ids, startId) {
  const uniq = [];
  for (const id of ids) if (trackById(id) && !uniq.includes(id)) uniq.push(id);
  P.queue = uniq;
  P.index = startId ? uniq.indexOf(startId) : (uniq.length ? 0 : -1);
  P.history = []; P.shuffleFuture = [];
}

function lastPlayedSnapshot(t) {
  return {
    id: String(t.id), title: t.title || '', artist: t.artist || '', album: t.album || '',
    year: t.year || null, duration: Number(t.duration) || 0,
    cover: typeof t.cover === 'string' ? t.cover : null,
    favorite: !!t.favorite, source: t.source || '', ext: t.ext || '',
    context: P.context || '', savedAt: Date.now(),
    queue: Array.isArray(P.queue) ? P.queue.slice(0, 3000) : [],
    index: Number.isFinite(P.index) ? P.index : 0,
    shuffle: !!P.shuffle, repeat: P.repeat || 'off',
  };
}
function saveLastPlayedTrack(t) {
  if (!t || !t.id) return;
  try { localStorage.setItem(LAST_TRACK_KEY, JSON.stringify(lastPlayedSnapshot(t))); } catch { /* ignore */ }
}
/** После перезагрузки показывает последний трек на Главной в состоянии паузы (без автозапуска). */
function restoreLastPlayedTrack() {
  if (P.currentId) return;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(LAST_TRACK_KEY) || 'null'); } catch { saved = null; }
  if (!saved || !saved.id) return;
  let t = trackById(saved.id);
  const fromLibrary = !!t;
  if (!t) {
    t = {
      id: String(saved.id), title: saved.title || 'Без названия', artist: saved.artist || 'Неизвестный исполнитель',
      album: saved.album || '', year: saved.year || null, duration: Number(saved.duration) || 0,
      cover: typeof saved.cover === 'string' ? saved.cover : null, favorite: !!saved.favorite,
      source: saved.source || '', ext: saved.ext || '', _restoredStub: true,
    };
    S.lastPlayedStub = t;
  } else {
    S.lastPlayedStub = null;
  }
  P.context = saved.context || 'Коллекция';
  if (String(P.context).indexOf('Плейлист') === 0) P.context = 'Плейлист';
  const savedQueue = Array.isArray(saved.queue) ? saved.queue : [];
  const restoredIds = [];
  const seenIds = new Set();
  for (const id of savedQueue) {
    if (!id || seenIds.has(id)) continue;
    seenIds.add(id);
    if (trackById(id)) restoredIds.push(id);
  }
  if (!restoredIds.includes(t.id)) restoredIds.unshift(t.id);
  let restoredIndex = restoredIds.indexOf(t.id);
  // Старый снимок без очереди (или очередь схлопнулась до одного трека): собираем по контексту.
  if (restoredIds.length <= 1) {
    let fallback = [];
    const ctx = String(P.context || '');
    if (ctx.indexOf('Плейлист') === 0) {
      const pl = (S.library.playlists || []).find((p) => (p.trackIds || []).includes(t.id));
      if (pl) fallback = pl.trackIds || [];
    } else if (ctx === 'Лайки' || ctx === 'Избранное') {
      fallback = (S.library.tracks || []).filter((x) => x.favorite).map((x) => x.id);
    }
    if (fallback.length <= 1 && (S.library.tracks || []).some((x) => x.id === t.id)) {
      fallback = (S.library.tracks || []).map((x) => x.id);
    }
    const fb = [];
    for (const id of fallback) { if (!seenIds.has(id) && trackById(id)) { seenIds.add(id); fb.push(id); } }
    if (fb.length > 1) {
      restoredIds.length = 0;
      for (const id of fb) restoredIds.push(id);
      if (!restoredIds.includes(t.id)) restoredIds.unshift(t.id);
      restoredIndex = restoredIds.indexOf(t.id);
    }
  }
  P.queue = restoredIds;
  P.index = Math.max(0, restoredIndex);
  P.history = []; P.shuffleFuture = [];
  if (typeof saved.shuffle === 'boolean') P.shuffle = saved.shuffle;
  if (saved.repeat === 'off' || saved.repeat === 'all' || saved.repeat === 'one') P.repeat = saved.repeat;
  if (fromLibrary) {
    loadCurrent(false);
  } else {
    P.currentId = t.id;
    updatePlayerUI();
    renderQueue();
    highlightPlayingRows();
  }
  // После восстановления трека сразу отдаём Android оболочке metadata/состояние:
  // иначе медиа-плашка и Bluetooth-кнопки не появляются до первого ручного Play.
  if (IS_ANDROID) {
    try { updateAndroidPlaybackService(); pushAndroidMediaInfo(); scheduleAndroidMediaUpdate(); } catch { /* ignore */ }
  }
}
function loadCurrent(autoPlay = true) {
  const nextId = P.queue[P.index] || null;
  const t = nextId ? trackById(nextId) : null;
  const prevId = P.currentId;
  if (IS_ANDROID && S.android && prevId !== nextId) { S.android.blobTried = null; S.android.repairTried = null; androidLastGood = { id: '', src: '', time: 0 }; }
  if (prevId && prevId !== nextId) {
    const prevT = trackById(prevId);
    if (prevT && prevT.wave) {
      waveFinalizeTrack(prevT, 'skip');
      if (!(t && t.wave && S.wave.active && t.waveSession === S.wave.sessionId)) waveReset();
    }
  }
  if (!t) { if (S.lyrics.open) closeModal(); P.currentId = null; listenSwitch(''); revokeAndroidBlob(); audio.dataset.src = ''; audio.removeAttribute('src'); audio.load(); updatePlayerUI(); return; }
  if (S.lyrics.open && S.lyrics.trackId !== t.id) closeModal();
  P.currentId = t.id;
  saveLastPlayedTrack(t);
  if (t.wave && S.wave.active && t.waveSession === S.wave.sessionId) {
    const p = S.wave.play;
    if (!p || p.id !== t.id) S.wave.play = { id: t.id, sessionId: t.waveSession, batchId: t.waveBatch || '', started: false, finalized: false };
  }
  listenSwitch(t.id);
  const playT = audioTrackFor(t) || t;
  if (androidBlobFor && androidBlobFor !== playT.id) revokeAndroidBlob();
  // MP4 с moov в конце WebView не всегда читает напрямую (data source error) —
  // если сервер пометил такой трек faststart:false, сразу играем через Blob, без попытки прямого src
  if (IS_ANDROID && playT.ext === 'm4a' && playT.faststart === false) {
    if (S.android) S.android.blobTried = playT.id;
    updatePlayerUI(); renderQueue(); highlightPlayingRows();
    androidBlobFallback(playT.id);
    return;
  }
  const src = trackSrc(playT);
  if (!src && t.wavePhone) {
    P.playing = false;
    const errMsg = t.waveAudioError || 'Яндекс не дал ссылку на аудио';
    if (IS_ANDROID) { try { logAndroidError('wave', 'audio url: ' + errMsg, { trackId: t.id, title: t.title || '', yandexId: t.yandexId || '' }); } catch { /* ignore */ } }
    toast('Не удалось запустить трек «Моей волны»: ' + errMsg, 'error');
    updatePlayerUI(); renderQueue(); highlightPlayingRows();
    return;
  }
  // Прямой поток Яндекса на Android идёт с CDN без CORS: для <audio> убираем crossOrigin.
  // Для локальных/проксированных URL (в т.ч. ПК-режима) crossOrigin нужен анализатору.
  try {
    if (t.wavePhone && /^https?:\/\//i.test(String(src))) audio.removeAttribute('crossorigin');
    else if (audio.getAttribute('crossorigin') !== 'anonymous') audio.crossOrigin = 'anonymous';
  } catch { /* ignore */ }
  if (audio.dataset.src !== src) { audio.dataset.src = src; audio.src = src; audio.load(); }
  if (stageEq.active && !stageEq.analyser) ensureAnalyser();
  try { audio.volume = S.volume / 100; } catch { /* ignore */ }
  if (autoPlay) { audio.play().then(() => { P.playing = true; updatePlayerUI(); }).catch((e) => { if (e.name !== 'AbortError' && !IS_ANDROID) toast('Не удалось воспроизвести: ' + (e.message || 'ошибка'), 'error'); }); }
  updatePlayerUI();
  renderQueue();
  highlightPlayingRows();
  if (t.wave) waveMaybePrefetch();
  if (!IS_ANDROID) { /* no-op */ } else { /* android no media session */ }
}
let trimEndBusy = false;
function applyTrimStartBoundary() {
  const t = P.currentId ? trackById(P.currentId) : null;
  const start = Number(t && t.trimStart) || 0;
  if (start > 0.01 && audio.readyState >= 1 && audio.currentTime < start - 0.15) { try { audio.currentTime = start; } catch { /* ignore */ } }
}
function enforceTrimEnd() {
  const t = P.currentId ? trackById(P.currentId) : null;
  const end = Number(t && t.trimEnd) || 0;
  if (!end || trimEndBusy || audio.paused) return;
  if (audio.currentTime >= end - 0.05) {
    trimEndBusy = true;
    try { audio.pause(); } catch { /* ignore */ }
    try { onEnded(); } catch { /* ignore */ }
    setTimeout(() => { trimEndBusy = false; }, 400);
  }
}
function currentViewPlaybackContext() {
  if (S.view === 'favorites') return 'Лайки';
  if (S.view === 'playlist') {
    const pl = (S.library.playlists || []).find((p) => p.id === S.detail);
    return pl ? 'Плейлист' : 'Плейлист';
  }
  return 'Коллекция';
}
function playbackContextLabel() {
  const t = P.currentId ? trackById(P.currentId) : null;
  if (!t) return 'Сейчас играет';
  return P.context || currentViewPlaybackContext();
}
function playContext(list, startId, opts = {}) {
  const ids = list.map((t) => (typeof t === 'string' ? t : t.id));
  if (!ids.length) return;
  P.context = opts.context || currentViewPlaybackContext();
  if (opts.shuffle) {
    const arr = [...ids];
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    P.shuffle = true;
    P.queue = arr;
    P.index = startId ? Math.max(0, arr.indexOf(startId)) : 0;
    // перемешанный контекст уже случайный: начинаем с первого
    P.index = 0;
    P.history = []; P.shuffleFuture = [];
    loadCurrent(true);
    return;
  }
  setQueue(ids, startId);
  loadCurrent(true);
  if (IS_ANDROID) { /* no-op */ }
}
function togglePlay() {
  if (!P.currentId) {
    // запустить то, что видно на экране; на главной (там нет списка) — случайный трек из всей медиатеки
    const list = visiblePlayableTracks();
    if (list.length) { playContext(list, list[0].id); return; }
    const all = S.library.tracks || [];
    if (all.length) { playContext(all, null, { shuffle: true }); return; }
    toast('В медиатеке пока нет музыки');
    return;
  }
  if (audio.paused) {
    const cur = trackById(P.currentId);
    if (!audio.getAttribute('src') && cur) {
      if (cur._restoredStub) { toast('Этот трек был из «Моей волны» — включите волну заново', 'info'); return; }
      loadCurrent(true);
      return;
    }
    audio.play().catch((e) => toast('Не удалось воспроизвести', 'error'));
  } else audio.pause();
}
function visiblePlayableTracks() {
  // список для запуска с текущего экрана
  const terms = getTerms();
  if (S.view === 'tracks' || S.view === 'favorites') return sortTracks(S.library.tracks.filter((t) => matchesQuery(t, terms) && (S.view !== 'favorites' || t.favorite)));
  if (S.view === 'artist') return S.library.tracks.filter((t) => (t.artist || 'Неизвестный исполнитель') === S.detail && matchesQuery(t, terms)).sort((a, b) => (a.album || '').localeCompare(b.album || '', 'ru') || ((a.trackNo || 0) - (b.trackNo || 0)));
  if (S.view === 'album') return S.library.tracks.filter((t) => albumKey(t) === S.detail && matchesQuery(t, terms)).sort((a, b) => ((a.discNo || 0) - (b.discNo || 0)) || ((a.trackNo || 0) - (b.trackNo || 0)));
  if (S.view === 'playlist') { const pl = (S.library.playlists || []).find((p) => p.id === S.detail); return pl ? pl.trackIds.map(trackById).filter(Boolean).filter((t) => matchesQuery(t, terms)) : []; }
  return [];
}
function playPauseIconPlaying() { $('#btnPlay').innerHTML = P.playing ? icon('pause', 21) : icon('play', 21); $('#btnPlay').setAttribute('aria-label', P.playing ? 'Пауза' : 'Играть'); }
function updatePlayerUI() {
  const t = P.currentId ? trackById(P.currentId) : null;
  const pc = $('#playerCover');
  pc.className = 'player-cover cover';
  if (t) { pc.style.setProperty('--h', hashHue(t.id)); pc.innerHTML = coverSrc(t.cover) ? `<img src="${esc(coverSrc(t.cover))}" alt="">` : `<span class="ph">${icon('music', 22)}</span>`; } else { pc.innerHTML = `<span class="ph">${icon('music', 22)}</span>`; }
  $('#playerTitle').textContent = t ? t.title : 'Ничего не играет';
  $('#playerArtist').textContent = t ? t.artist : 'Выберите трек из библиотеки';
  const pf = $('#playerFav');
  const favOn = t ? (t.wave ? !!t.waveLiked : !!t.favorite) : false;
  pf.style.display = t ? '' : 'none';
  pf.classList.toggle('on', favOn);
  pf.innerHTML = icon(favOn ? 'heartFilled' : 'heart', 18);
  pf.title = t ? (t.wave ? (favOn ? 'Убрать лайк в волне' : 'Нравится в волне') : (favOn ? 'Убрать из избранного' : 'В избранное')) : 'В избранное';
  playPauseIconPlaying();
  $('#btnShuffle').classList.toggle('active', P.shuffle);
  $('#btnRepeat').classList.toggle('active', P.repeat !== 'off');
  $('#btnRepeat').title = P.repeat === 'one' ? 'Повтор одного трека' : P.repeat === 'all' ? 'Повтор всей очереди' : 'Повтор выключен';
  $('#btnRepeat').innerHTML = P.repeat === 'one' ? icon('repeat', 18) + '<span style="position:absolute;font-size:9px;font-weight:800;transform:translate(9px,6px)">1</span>' : icon('repeat', 18);
  $('#btnRepeat').style.position = 'relative';
  const muted = audio.muted || S.volume === 0;
  $('#btnMute').innerHTML = icon(muted ? 'mute' : 'volume', 18);
  $('#btnQueue').classList.toggle('active', $('#queuePanel').classList.contains('open'));
  const v = $('#volume');
  if (v) { v.value = S.volume; v.style.setProperty('--p', S.volume + '%'); }
  if (!t || !audio.duration) { $('#timeCur').textContent = t ? fmtTime(audio.currentTime || 0) : '0:00'; $('#timeDur').textContent = t ? fmtTime(t.duration || 0) : '0:00'; }
  if (S.view === 'home') {
    if (S._homeTrackId !== (P.currentId || '')) { S._homeTrackId = P.currentId || ''; renderView(); }
    else syncStageUI();
  } else if (S.view === 'stage') syncStageUI();
  if (isWaveView() && S._waveUiSig !== waveUiSig()) renderView();
  if (S.view === 'game' && S.gameTab === 'bullet') updateBulletUI();
  if (S.karaoke && S.karaoke.on) updateKaraokeBar();
  if (IS_ANDROID) syncVizAudio();
  if (IS_ANDROID) updateAndroidPlaybackService();
}
function updateSeekUI() {
  const dur = audio.duration || (P.currentId ? trackById(P.currentId)?.duration : 0) || 0;
  const cur = audio.currentTime || 0;
  const seek = $('#seek');
  if (!P.seeking && dur > 0) { seek.value = String(Math.round((cur / dur) * 1000)); seek.style.setProperty('--p', ((cur / dur) * 100).toFixed(1) + '%'); }
  $('#timeCur').textContent = fmtTime(cur);
  $('#timeDur').textContent = fmtTime(dur);
  // главный экран (stage): своя полоса перемотки и время
  const ss = document.getElementById('stageSeek');
  if (ss) {
    const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;
    ss.value = String(Math.round(pct * 10));
    ss.style.setProperty('--p', pct.toFixed(1) + '%');
  }
  const stc = document.getElementById('stageTimeCur'); if (stc) stc.textContent = fmtTime(cur);
  const std = document.getElementById('stageTimeDur'); if (std) std.textContent = fmtTime(dur);
  // Мобильный полноэкранный плеер использует отдельные smSeek/smTimeCur/smTimeDur —
  // обновляем их на каждом timeupdate, а не только при смене состояния плеера.
  if (document.getElementById('smSeek')) updateStageSeek();
  if (S.lyrics && S.lyrics.open) lyricsTick();
  if (IS_ANDROID) syncVizAudio();
}

// ============================================================ главный экран (stage): размытый эквалайзер, обложка, управление
const STAGE_BARS = 72;
const stageEq = { raf: 0, canvas: null, ctx: null, analyser: null, data: null, levels: null, audioCtx: null, active: false, filter: null, captureStream: null, silentGain: null, vizAudio: null };
let stageIdleTimer = 0;
const STAGE_IDLE_MS = 7000;

function stageVizSrc(t) {
  // Для phone-волны основной поток идёт с CDN напрямую (без CORS). Для анализатора
  // берём тот же трек через нативный same-origin прокси `/_yandex/wave-audio` —
  // так Web Audio получает данные спектра, а основной звук остаётся на прямом потоке.
  if (IS_ANDROID && t && t.wavePhone && t.yandexId) return '/_yandex/wave-audio?track=' + encodeURIComponent(t.yandexId) + '&quality=hq';
  return audio.currentSrc || audio.getAttribute('src') || '';
}

/** Аудио-анализатор для эквалайзера (Web Audio API). Создаётся один раз; звук идёт через него. */
function ensureAnalyser() {
  if (stageEq.analyser) return stageEq.analyser;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    stageEq.audioCtx = stageEq.audioCtx || new AC();
    const an = stageEq.audioCtx.createAnalyser();
    an.fftSize = 1024;
    an.smoothingTimeConstant = 0.82;
    if (IS_ANDROID) {
      // На Android НЕ пропускаем основной audio через Web Audio и не используем captureStream
      // (он ломает прогресс/конец трека в WebView). Для эквалайзера играет невидимый клон
      // трека через свой MediaElementSource -> анализатор -> Gain(0), поэтому основной звук
      // остаётся прямым и не щёлкает.
      if (!stageEq.vizAudio) {
        const v = new Audio();
        v.preload = 'auto';
        v.volume = 1;
        v.crossOrigin = 'anonymous';
        stageEq.vizAudio = v;
      }
      const v = stageEq.vizAudio;
      const curVizTrack = P.currentId ? trackById(P.currentId) : null;
      const srcUrl = stageVizSrc(curVizTrack);
      if (srcUrl && v.dataset.vizSrc !== srcUrl) {
        v.dataset.vizSrc = srcUrl;
        v.src = srcUrl;
        v.load();
      }
      const src = stageEq.audioCtx.createMediaElementSource(v);
      const silent = stageEq.audioCtx.createGain();
      silent.gain.value = 0;
      src.connect(an);
      an.connect(silent);
      silent.connect(stageEq.audioCtx.destination);
      stageEq.silentGain = silent;
      syncVizAudio(true);
    } else {
      const src = stageEq.audioCtx.createMediaElementSource(audio);
      const filter = stageEq.audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 20000;
      filter.Q.value = 0.8;
      src.connect(filter);
      filter.connect(an);
      an.connect(stageEq.audioCtx.destination);
      stageEq.filter = filter;
    }
    stageEq.analyser = an;
    stageEq.data = new Uint8Array(an.frequencyBinCount);
    if (stageEq.audioCtx.state === 'suspended') stageEq.audioCtx.resume().catch(() => {});
  } catch (e) {
    console.warn('analyser недоступен:', e);
    stageEq.analyser = null;
  }
  return stageEq.analyser;
}

/** Держит невидимый клон трека (Android-анализатор) в синхроне с основным audio. */
function syncVizAudio(force = false) {
  if (!IS_ANDROID || !stageEq.vizAudio) return;
  const v = stageEq.vizAudio;
  const t = P.currentId ? trackById(P.currentId) : null;
  const srcUrl = stageVizSrc(t);
  if (!srcUrl) { if (!v.paused) { try { v.pause(); } catch { /* ignore */ } } return; }
  const cur = Number(audio.currentTime) || 0;
  const shouldPlay = !audio.paused && (!!stageEq.active || eqDebugActive());
  if (v.dataset.vizSrc !== srcUrl) {
    v.dataset.vizSrc = srcUrl;
    v.src = srcUrl;
    v.load();
    try { v.currentTime = cur; } catch { /* metadata ещё не готово */ }
  } else if (force || Math.abs((v.currentTime || 0) - cur) > 0.75) {
    try { v.currentTime = cur; } catch { /* ignore */ }
  }
  try { v.playbackRate = audio.playbackRate || 1; } catch { /* ignore */ }
  if (shouldPlay) { if (v.paused) v.play().catch(() => {}); }
  else if (!v.paused) { try { v.pause(); } catch { /* ignore */ } }
}

function stageActivity() {
  if (S.view !== 'stage') return;
  document.body.classList.remove('stage-idle');
  clearTimeout(stageIdleTimer);
  stageIdleTimer = setTimeout(() => { if (S.view === 'stage') document.body.classList.add('stage-idle'); }, STAGE_IDLE_MS);
}
function openStage() {
  if (S.view !== 'stage') S.stageReturn = { view: S.view, detail: S.detail };
  setView('stage');
  stageActivity();
}
function closeStage() {
  clearTimeout(stageIdleTimer);
  document.body.classList.remove('stage-idle');
  const back = S.stageReturn || { view: 'tracks', detail: null };
  if (back.view === 'stage') setView('tracks', null); else setView(back.view || 'tracks', back.detail || null);
}
async function toggleStageFullscreen() {
  try {
    if (window.offmusicDesktop && window.offmusicDesktop.toggleFullscreen) { await window.offmusicDesktop.toggleFullscreen(); return; }
    if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen();
  } catch (e) { toast('Не удалось переключить полноэкранный режим', 'error'); }
}

function viewStage() {
  const t = P.currentId ? trackById(P.currentId) : null;
  const favOn = t ? (t.wave ? !!t.waveLiked : !!t.favorite) : false;
  const contextLabel = playbackContextLabel();
  const coverInner = t ? (coverSrc(t.cover) ? `<img src="${esc(coverSrc(t.cover))}" alt="">` : `<span class="ph">${icon('music', 96)}</span>`) : `<span class="ph">${icon('music', 96)}</span>`;
  const smCoverInner = t ? (coverSrc(t.cover) ? `<img src="${esc(coverSrc(t.cover))}" alt="">` : `<span class="ph">${icon('music', 54)}</span>`) : `<span class="ph">${icon('music', 54)}</span>`;
  return `<div class="stage" id="stageRoot">
    <canvas id="stageEq" class="stage-eq" aria-hidden="true"></canvas>
    <div class="stage-vignette" aria-hidden="true"></div>
    <div class="stage-top stage-chrome">
      <button class="stage-back" data-action="stage-back" type="button" title="Назад (Esc)">${icon('left', 18)}<span>Медиатека</span></button>
      <div class="stage-brand">Spectra Music</div>
      <div class="stage-top-right">
        <button class="stage-ico" id="stageMore" data-action="track-menu" data-id="${t ? esc(t.id) : ''}" type="button" title="Меню трека" aria-label="Меню трека" ${t ? '' : 'disabled'}>${icon('more', 20)}</button>
        <button class="stage-ico" id="stageFull" data-action="stage-fullscreen" type="button" title="Во весь экран" aria-label="Во весь экран">${icon('expand', 20)}</button>
      </div>
    </div>
    <div class="stage-center">
      <div id="stageCover" class="cover stage-cover" data-tid="${t ? esc(t.id) : ''}" style="--h:${hashHue(t ? t.id : 'spectra')}">${coverInner}</div>
      <div class="stage-meta"><div id="stageTitle" class="stage-title">${t ? esc(t.title) : 'Ничего не играет'}</div><div id="stageArtist" class="stage-artist clickable-artist" data-action="go-artist" data-name="${t ? esc(t.artist || '') : ''}" role="button" tabindex="0" title="Открыть карточку артиста">${t ? esc(t.artist + (t.album ? ' · ' + t.album : '')) : 'Включите трек в медиатеке — и экран оживёт'}</div></div>
    </div>
    <div class="stage-bottom stage-chrome">
      <div class="stage-seekrow"><span id="stageTimeCur" class="time">0:00</span><input id="stageSeek" class="range stage-seek" type="range" min="0" max="1000" value="0" step="1" aria-label="Позиция трека"><span id="stageTimeDur" class="time">0:00</span></div>
      <div class="stage-controls">
        <button class="icon-btn stage-ctrl" id="stageShuffle" data-action="stage-shuffle" type="button" title="Перемешать" aria-label="Перемешать">${icon('shuffle', 22)}</button>
        <button class="icon-btn stage-ctrl" id="stagePrev" data-action="stage-prev" type="button" title="Предыдущий трек" aria-label="Предыдущий трек">${icon('prev', 26)}</button>
        <button class="stage-play" id="stagePlay" data-action="stage-play" type="button" title="Играть / пауза" aria-label="Играть">${icon('play', 30)}</button>
        <button class="icon-btn stage-ctrl" id="stageNext" data-action="stage-next" type="button" title="Следующий трек" aria-label="Следующий трек">${icon('next', 26)}</button>
        <button class="icon-btn stage-ctrl" id="stageRepeat" data-action="stage-repeat" type="button" title="Повтор" aria-label="Повтор">${icon('repeat', 22)}</button>
      </div>
      <div class="stage-subrow">
        <button class="icon-btn stage-ctrl-sm ${favOn ? 'on' : ''}" id="stageFav" data-action="stage-fav" type="button" title="${t ? (t.wave ? (favOn ? 'Убрать лайк в волне' : 'Нравится в волне') : (favOn ? 'Убрать из избранного' : 'В избранное')) : 'В избранное'}" aria-label="В избранное" style="${t ? '' : 'display:none'}">${icon(favOn ? 'heartFilled' : 'heart', 19)}</button>
        <button class="icon-btn stage-ctrl-sm ${S.sleep && S.sleep.active ? 'on' : ''}" data-action="sleep-timer-open" type="button" title="Таймер сна" aria-label="Таймер сна">${icon('clock', 19)}</button>
        <button class="icon-btn stage-ctrl-sm ${S.rain.enabled ? 'on' : ''}" data-action="rain-toggle" type="button" title="Эмбиент: нажмите — включить, зажмите — выбрать" aria-label="Эмбиент">${icon('rain', 19)}</button>
        <button class="stage-text-btn ${t && t.wave ? 'hidden' : ''}" data-action="lyrics-open" type="button" title="Текст песни">${icon('lyrics', 18)}<span>Текст</span></button>
        <button class="stage-text-btn ${t && t.wave ? 'hidden' : ''}" data-action="karaoke-open" type="button" title="Караоке во весь экран">${icon('karaoke', 18)}<span>Караоке</span></button>
        
        <button class="icon-btn stage-ctrl-sm" id="stageMute" data-action="stage-mute" type="button" title="Звук" aria-label="Звук">${icon('volume', 19)}</button>
        <input id="stageVolume" class="range stage-volume" type="range" min="0" max="100" value="${S.volume}" aria-label="Громкость">
      </div>
    </div>
    <div class="stage-mobile" id="stageMobile">
      <div class="sm-top stage-chrome">
        <button class="stage-ico sm-back" data-action="stage-back" type="button" title="Назад" aria-label="Назад">${icon('left', 20)}</button>
        <div class="sm-context">${esc(contextLabel)}</div>
        <div class="sm-top-actions">
          <button class="stage-ico" id="smMore" data-action="track-menu" data-id="${t ? esc(t.id) : ''}" type="button" title="Меню трека" aria-label="Меню трека" ${t ? '' : 'disabled'}>${icon('more', 20)}</button>
          <button class="stage-ico ${t && t.wave ? 'hidden' : ''}" id="smKaraoke" data-action="karaoke-open" type="button" title="Караоке" aria-label="Караоке">${icon('karaoke', 20)}</button>
          <button class="stage-ico ${t && t.wave ? 'hidden' : ''}" id="smLyrics" data-action="lyrics-open" type="button" title="Текст песни" aria-label="Текст песни">${icon('lyrics', 20)}</button>
          
          <button class="stage-ico" id="smFull" data-action="stage-fullscreen" type="button" title="Во весь экран" aria-label="Во весь экран">${icon('expand', 20)}</button>
        </div>
      </div>
      <div class="sm-body">
        <div class="sm-artist" id="smArtist">${t ? esc(t.title || 'Без названия') : 'Spectra Music'}</div>
        <div class="sm-cover cover" id="smCover" data-tid="${t ? esc(t.id) : ''}" style="--h:${hashHue(t ? t.id : 'spectra')}">${smCoverInner}</div>
        <div class="sm-controls">
          <button class="sm-play" id="smPlay" data-action="stage-play" type="button" title="Играть / пауза" aria-label="Играть">${icon(P.playing ? 'pause' : 'play', 28)}</button>
          <div class="sm-title-pill"><span id="smTitle" class="clickable-artist" data-action="go-artist" data-name="${t ? esc(t.artist || '') : ''}" role="button" tabindex="0" title="Открыть карточку артиста">${t ? esc(t.artist || 'Spectra Music') : 'Ничего не играет'}</span></div>
<button class="sm-fav ${favOn ? 'on' : ''}" id="smFav" data-action="stage-fav" type="button" title="${t ? (t.wave ? (favOn ? 'Убрать лайк в волне' : 'Нравится в волне') : (favOn ? 'Убрать из избранного' : 'В избранное')) : 'В избранное'}" aria-label="В избранное" style="${t ? '' : 'display:none'}">${icon(favOn ? 'heartFilled' : 'heart', 22)}</button>
        </div>
      </div>
      <div class="sm-bottom stage-chrome">
        <div class="sm-seekrow"><span id="smTimeCur" class="time">0:00</span><input id="smSeek" class="range sm-seek" type="range" min="0" max="1000" value="0" step="1" aria-label="Позиция трека"><span id="smTimeDur" class="time">0:00</span></div>
        <div class="sm-extra">
          <button class="icon-btn sm-ctrl ${S.sleep && S.sleep.active ? 'on' : ''}" data-action="sleep-timer-open" type="button" title="Таймер сна" aria-label="Таймер сна">${icon('clock', 19)}</button>
          <button class="icon-btn sm-ctrl ${S.rain.enabled ? 'on' : ''}" data-action="rain-toggle" type="button" title="Эмбиент: нажмите — включить, зажмите — выбрать" aria-label="Эмбиент">${icon('rain', 19)}</button>
          <button class="icon-btn sm-ctrl" id="smShuffle" data-action="stage-shuffle" type="button" title="Перемешать" aria-label="Перемешать">${icon('shuffle', 19)}</button>
          <button class="icon-btn sm-ctrl" data-action="stage-prev" type="button" title="Предыдущий трек" aria-label="Предыдущий трек">${icon('prev', 22)}</button>
          <button class="icon-btn sm-ctrl" data-action="stage-next" type="button" title="Следующий трек" aria-label="Следующий трек">${icon('next', 22)}</button>
          <button class="icon-btn sm-ctrl" id="smRepeat" data-action="stage-repeat" type="button" title="Повтор" aria-label="Повтор">${icon('repeat', 19)}</button>
          <button class="icon-btn sm-ctrl" id="smMute" data-action="stage-mute" type="button" title="Звук" aria-label="Звук">${icon('volume', 18)}</button>
          <input id="smVolume" class="range sm-volume" type="range" min="0" max="100" value="${S.volume}" aria-label="Громкость">
        </div>
      </div>
    </div>
  </div>`;
}

// ============================================================ Таймер сна
/** Формат как в Яндекс Музыке: общее число минут и секунды (30:00, 73:00), без часов. */
function fmtSleepClock(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
function sleepDialSvg() {
  const labels = [];
  for (let m = 0; m < 60; m += 5) {
    const a = (m / 60) * Math.PI * 2 - Math.PI / 2;
    const x = 130 + Math.cos(a) * 117; const y = 130 + Math.sin(a) * 117;
    labels.push(`<text class="sleep-tick" x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" dominant-baseline="central">${m}</text>`);
  }
  return `<svg class="sleep-dial" id="sleepDial" viewBox="0 0 260 260" role="slider" aria-label="Таймер сна"> <circle class="sleep-ring-bg" cx="130" cy="130" r="96"/> <circle id="sleepArc" class="sleep-ring-fg" cx="130" cy="130" r="96" transform="rotate(-90 130 130)"/> ${labels.join('')} <circle id="sleepThumb" class="sleep-thumb" cx="130" cy="34" r="8"/> </svg>`;
}
function updateSleepDialUi() {
  const v = Math.max(1, Math.min(180, Math.round(S.sleepDraftMin || 30)));
  const C = 2 * Math.PI * 96;
  let frac = (v % 60) / 60; if (frac === 0 && v >= 60) frac = 1;
  const arc = document.getElementById('sleepArc');
  if (arc) arc.setAttribute('stroke-dasharray', `${(frac * C).toFixed(1)} ${C.toFixed(1)}`);
  const ang = frac * Math.PI * 2 - Math.PI / 2;
  const thumb = document.getElementById('sleepThumb');
  if (thumb) { thumb.setAttribute('cx', (130 + Math.cos(ang) * 96).toFixed(1)); thumb.setAttribute('cy', (130 + Math.sin(ang) * 96).toFixed(1)); }
  const val = document.getElementById('sleepValue'); if (val) val.textContent = fmtSleepClock(v * 60);
  const rem = document.getElementById('sleepRemaining');
  if (rem) rem.textContent = (S.sleep && S.sleep.active) ? ('Осталось: ' + fmtSleepClock(Math.max(0, Math.ceil((S.sleep.endsAt - Date.now()) / 1000)))) : 'Выбери, через сколько выключить музыку';
}
function openSleepTimer() {
  if (!S.sleep) S.sleep = { active: false, endsAt: 0, totalSec: 0, lastMinutes: 30, timer: 0 };
  S.sleepDraftMin = S.sleep.active ? Math.max(1, Math.ceil((S.sleep.endsAt - Date.now()) / 60000)) : (S.sleep.lastMinutes || 30);
  openModal(`<div class="sleep-sheet"><h3>Таймер сна</h3><div class="sleep-dial-wrap">${sleepDialSvg()}<div class="sleep-value" id="sleepValue"></div></div><div class="sleep-rem" id="sleepRemaining"></div><div class="sleep-actions"><button class="sleep-start" id="sleepStartBtn" data-action="sleep-timer-start" type="button">Запустить</button>${S.sleep.active ? `<button class="ghost-btn small-btn" data-action="sleep-timer-stop" type="button">Остановить таймер</button>` : ''}</div></div>`);
  updateSleepDialUi();
  const dial = document.getElementById('sleepDial'); if (!dial) return;
  const angleOf = (ev) => { const r = dial.getBoundingClientRect(); const x = ev.clientX - (r.left + r.width / 2); const y = ev.clientY - (r.top + r.height / 2); return Math.atan2(y, x) * 180 / Math.PI; };
  let dragging = false, last = 0, base = 0, acc = 0;
  dial.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    try { dial.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
    dragging = true; last = angleOf(ev); acc = 0;
    let a = last + 90; while (a < 0) a += 360; while (a >= 360) a -= 360;
    let m = Math.round(a / 360 * 60); if (m < 1) m = 60;
    S.sleepDraftMin = Math.max(1, Math.min(180, m)); base = S.sleepDraftMin;
    updateSleepDialUi();
  });
  dial.addEventListener('pointermove', (ev) => {
    if (!dragging) return;
    const a = angleOf(ev); let d = a - last; while (d > 180) d -= 360; while (d < -180) d += 360;
    acc += d; last = a;
    S.sleepDraftMin = Math.max(1, Math.min(180, Math.round(base + acc / 6)));
    updateSleepDialUi();
  });
  const up = (ev) => { if (!dragging) return; dragging = false; try { dial.releasePointerCapture(ev.pointerId); } catch { /* ignore */ } };
  dial.addEventListener('pointerup', up); dial.addEventListener('pointercancel', up);
}
function updateSleepIndicators() {
  const sl = S.sleep;
  document.querySelectorAll('[data-action="sleep-timer-open"]').forEach((btn) => btn.classList.toggle('on', !!(sl && sl.active)));
  const rem = sl && sl.active ? Math.max(0, Math.ceil((sl.endsAt - Date.now()) / 1000)) : 0;
  const h = document.getElementById('homeSleepText');
  if (h) h.textContent = sl && sl.active ? (fmtSleepClock(rem)) : 'таймер сна';
  if (document.getElementById('sleepValue')) updateSleepDialUi();
}
function sleepTick() {
  const sl = S.sleep; if (!sl || !sl.active) { if (sl && sl.timer) { clearInterval(sl.timer); sl.timer = 0; } return; }
  if (Date.now() >= sl.endsAt) {
    sl.active = false; sl.endsAt = 0;
    if (sl.timer) { clearInterval(sl.timer); sl.timer = 0; }
    let rainStopped = false;
    try { if (!audio.paused) audio.pause(); } catch { /* ignore */ }
    // таймер сна выключает и музыку, и шум дождя (если дождь был включён)
    try {
      if ((S.rain && S.rain.enabled) || rainSound.playing || (rainAudio && !rainAudio.paused) || (ambientAudio && !ambientAudio.paused)) {
        if (S.rain) S.rain.enabled = false;
        try { localStorage.setItem('om_rain', '0'); } catch { /* ignore */ }
        stopRain(); rainStopped = true;
        if (S.view === 'settings' || S.view === 'home' || S.view === 'stage') renderView();
      }
    } catch { /* ignore */ }
    toast('Таймер сна: ' + (rainStopped ? 'музыка и эмбиент остановлены' : 'музыка остановлена'), 'ok');
  }
  updateSleepIndicators();
}
function ensureSleepTicker() { if (!S.sleep) return; if (S.sleep.timer) return; S.sleep.timer = setInterval(sleepTick, 500); }
function startSleepTimer() {
  const mins = Math.max(1, Math.min(180, Math.round(S.sleepDraftMin || 30)));
  S.sleep.lastMinutes = mins; S.sleep.endsAt = Date.now() + mins * 60000; S.sleep.totalSec = mins * 60; S.sleep.active = true;
  ensureSleepTicker(); updateSleepIndicators();
  closeModal();
  toast('Таймер сна: ' + fmtSleepClock(mins * 60) + ' — музыка и эмбиент выключатся автоматически', 'ok');
}
function stopSleepTimer() {
  if (S.sleep) { S.sleep.active = false; S.sleep.endsAt = 0; if (S.sleep.timer) { clearInterval(S.sleep.timer); S.sleep.timer = 0; } }
  updateSleepIndicators();
  toast('Таймер сна выключен');
}

// ============================================================ Текст песни (Яндекс Музыка)
// Локальный кэш текстов на телефоне: IndexedDB (не localStorage — тексты всех треков могут занять больше 5 МБ).
const lyricsLocal = {
  dbPromise: null,
  open() {
    if (typeof indexedDB === 'undefined') return Promise.reject(new Error('IndexedDB недоступен'));
    if (!this.dbPromise) {
      this.dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open('spectra-lyrics', 1);
        req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains('texts')) db.createObjectStore('texts', { keyPath: 'trackId' }); };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IndexedDB недоступен'));
      });
    }
    return this.dbPromise;
  },
  async get(trackId) {
    try {
      const db = await this.open();
      return await new Promise((resolve, reject) => {
        const q = db.transaction('texts', 'readonly').objectStore('texts').get(String(trackId));
        q.onsuccess = () => resolve(q.result || null);
        q.onerror = () => reject(q.error || new Error('IndexedDB error'));
      });
    } catch { return null; }
  },
  async put(item) {
    try {
      const db = await this.open();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('texts', 'readwrite');
        tx.objectStore('texts').put(item);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('IndexedDB error'));
        tx.onabort = () => reject(tx.error || new Error('IndexedDB abort'));
      });
      return true;
    } catch { return false; }
  },
  async count() {
    try {
      const db = await this.open();
      return await new Promise((resolve, reject) => {
        const q = db.transaction('texts', 'readonly').objectStore('texts').count();
        q.onsuccess = () => resolve(q.result || 0);
        q.onerror = () => reject(q.error || new Error('IndexedDB error'));
      });
    } catch { return 0; }
  },
};

function lyricsModalHtml(t) {
  const cover = coverSrc(t.cover);
  const karaoke = !!(S.karaoke && S.karaoke.on);
  let minusLabel = 'Назначить минус';
  if (karaoke) { const m = resolveMinusFor(t); if (m) minusLabel = 'Минус: ' + (m.title || '').slice(0, 34); }
  const bar = karaoke ? `<div class="karaoke-bar">
      <button class="icon-btn karaoke-ctrl" data-action="stage-prev" type="button" title="Предыдущий трек" aria-label="Предыдущий трек">${icon('prev', 22)}</button>
      <button class="karaoke-play" id="kPlay" data-action="stage-play" type="button" title="Играть / пауза" aria-label="Играть">${basicIcon(P.playing ? 'pause' : 'play', 26)}</button>
      <button class="icon-btn karaoke-ctrl" data-action="stage-next" type="button" title="Следующий трек" aria-label="Следующий трек">${icon('next', 22)}</button>
      <button class="karaoke-minus-btn" id="kMinusBtn" data-action="karaoke-minus-picker" type="button" title="Выбрать минус">${icon('music', 16)}<span id="kMinusLabel">${esc(minusLabel)}</span></button>
    </div>` : '';
  return `<div class="lyrics-sheet ${karaoke ? 'karaoke-mode' : ''}" id="lyricsSheet">
    <div class="lyrics-head">
      <button class="lyrics-close icon-btn" data-action="modal-close" type="button" aria-label="Закрыть текст" title="Назад">${icon('left', 20)}</button>
      <div class="lyrics-head-mid">
        <div class="lyrics-kicker">${karaoke ? 'Караоке' : 'Текст песни'}</div>
        <div class="lyrics-head-title">${esc(t.title)}</div>
        <div class="lyrics-head-artist">${esc(t.artist)}</div>
      </div>
      <div class="lyrics-head-side">${icon('music', 18)}${cover ? `<img src="${esc(cover)}" alt="" onerror="this.remove()">` : ''}</div>
    </div>
    <div class="lyrics-local-note" id="lyricsLocalNote" style="display:none"></div>
    <div class="lyrics-body" id="lyricsBody"></div>
    ${bar}
  </div>`;
}

function updateLyricsSaveNote() {
  const el = document.getElementById('lyricsLocalNote');
  if (!el) return;
  const L = S.lyrics;
  const show = IS_ANDROID && !!L.local && !L.error && L.lines.length > 0;
  el.style.display = show ? '' : 'none';
  el.innerHTML = show ? `${icon('check', 14)}<span>Сохранено на телефоне — можно открывать без компьютера</span>` : '';
}

/** LRC с Яндекса → строки с временем; если разметки нет — обычный текст. */
function parseLyricsText(raw) {
  const src = String(raw || '').replace(/\r\n?/g, '\n');
  const timed = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  const off = src.match(/^\[offset:([+-]?\d+)\]\s*$/mi);
  const offset = off ? (Number(off[1]) || 0) / 1000 : 0;
  const lines = [];
  let synced = false;
  for (const rawLine of src.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^\[(ar|al|ti|by|re|ve|length|offset|lang|tool):/i.test(line)) continue;
    timed.lastIndex = 0;
    const tags = [];
    let m;
    while ((m = timed.exec(line))) tags.push(Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3].padEnd(3, '0').slice(0, 3)) / 1000 : 0));
    let text = line.replace(timed, '').trim();
    if (!text) { if (tags.length) continue; text = line; }
    if (tags.length) { synced = true; for (const t of tags) lines.push({ t: Math.max(0, t + offset), text }); }
    else lines.push({ text });
  }
  if (!synced) return { synced: false, lines: lines.map((x) => x.text) };
  return { synced: true, lines: lines.filter((x) => Number.isFinite(x.t)).sort((a, b) => a.t - b.t) };
}

function lyricsStateHtml(title, hint, retry, extra = '') {
  return `<div class="lyrics-state"><div class="lyrics-state-title">${esc(title)}</div>${hint ? `<div class="lyrics-state-hint">${esc(hint)}</div>` : ''}${retry ? '<button class="lyrics-retry" data-action="lyrics-open" type="button">Попробовать снова</button>' : ''}${extra}</div>`;
}

function renderLyricsBody() {
  const body = $('#lyricsBody');
  if (!body) return;
  const L = S.lyrics;
  if (L.loading) {
    body.innerHTML = `<div class="lyrics-state"><span class="lyrics-spinner" aria-hidden="true"></span><div class="lyrics-state-title">Загружаем текст…</div></div>`;
    return;
  }
  if (L.error) {
    body.innerHTML = lyricsStateHtml(L.error, L.hint, L.retry, L.allowUpload ? `<button class="lyrics-upload-btn" data-action="lyrics-upload-open" type="button">${icon('upload', 16)}<span>Загрузить свой текст</span></button>` : '');
    return;
  }
  if (!L.lines.length) { body.innerHTML = lyricsStateHtml('Текст пустой', 'Яндекс Музыка вернула пустой текст.', false); return; }
  if (L.synced) {
    body.innerHTML = `<div class="lyrics-lines">${L.lines.map((l, i) => `<button type="button" class="lyrics-line" data-line="${i}" data-action="lyrics-seek" data-t="${l.t}" title="Перейти к этой строке">${esc(l.text)}</button>`).join('')}</div>`;
  } else {
    body.innerHTML = `<div class="lyrics-lines lyrics-plain">${L.lines.map((l) => `<p class="lyrics-line">${esc(l.text)}</p>`).join('')}</div>`;
  }
  body.scrollTop = 0;
}

/** Подсвечивает текущую строку по audio.currentTime и подкручивает её к центру. */
function lyricsTick() {
  const L = S.lyrics;
  if (!L || !L.open || !L.synced || !L.lines.length) return;
  const body = document.getElementById('lyricsBody');
  if (!body) return;
  const cur = Number(audio.currentTime) || 0;
  let idx = -1;
  for (let i = 0; i < L.lines.length; i++) { if (L.lines[i].t <= cur + 0.15) idx = i; else break; }
  if (idx === L.active) return;
  L.active = idx;
  const els = body.querySelectorAll('.lyrics-line');
  els.forEach((el, i) => { el.classList.toggle('active', i === idx); el.classList.toggle('past', i < idx); });
  if (idx < 0) return;
  if (Date.now() - (L.userScrollAt || 0) < 3500) return; // пользователь сам листает — не дёргаем
  const el = els[idx];
  if (!el) return;
  // Активная строка поднимается к верху текста, а следующие читаются ниже — как в караоке.
  const top = Math.max(0, el.offsetTop - 4);
  body.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}

function applyLyricsPayload(r, fromLocal) {
  const L = S.lyrics;
  const parsed = parseLyricsText(r.text || '');
  L.loading = false;
  L.synced = parsed.lines.length ? !!parsed.synced : false;
  L.lines = parsed.lines;
  L.active = -1;
  L.local = !!fromLocal;
  L.error = '';
  L.hint = '';
  L.retry = false;
  L.allowUpload = false;
  if (!parsed.lines.length) { L.error = 'Текст пустой'; L.hint = 'Яндекс Музыка вернула пустой текст.'; }
  renderLyricsBody();
  updateLyricsSaveNote();
  if (L.synced && !L.error) lyricsTick();
}

async function loadLyricsForCurrent(t, token) {
  const stale = () => !S.lyrics.open || S.lyrics.token !== token || S.lyrics.trackId !== t.id;
  if (IS_ANDROID) {
    const cached = await lyricsLocal.get(t.id);
    if (stale()) return;
    if (cached && cached.text) {
      S.lyrics.loading = false;
      applyLyricsPayload(cached, true);
      refreshLyricsFromServer(t, token, cached.text);
      return;
    }
  }
  if (IS_ANDROID && !String(S.android.serverUrl || '').trim()) {
    if (stale()) return;
    S.lyrics.loading = false;
    S.lyrics.error = 'Текста нет на телефоне';
    S.lyrics.hint = 'Подключитесь к компьютеру и нажмите «Скачать тексты» в разделе «Синхронизация». После этого текст будет открываться без ПК.';
    S.lyrics.retry = false;
    S.lyrics.allowUpload = false;
    renderLyricsBody();
    updateLyricsSaveNote();
    return;
  }
  try {
    const url = '/api/tracks/' + encodeURIComponent(t.id) + '/lyrics';
    const r = IS_ANDROID
      ? await androidFetch(url, { timeout: 35000 })
      : await api(url, { timeout: 35000 });
    if (stale()) return;
    let saved = false;
    if (IS_ANDROID) {
      saved = await lyricsLocal.put({ trackId: t.id, text: r.text || '', synced: !!r.synced, writers: r.writers || [], fetchedAt: Date.now(), source: r.source || 'yandex' });
      if (stale()) return;
      if (saved) {
        S.android.lyrics.count = await lyricsLocal.count();
        if (S.view === 'sync') updateLyricsSyncUI();
      }
    }
    S.lyrics.local = saved;
    applyLyricsPayload(r, saved);
  } catch (e) {
    if (stale()) return;
    S.lyrics.loading = false;
    S.lyrics.local = false;
    S.lyrics.allowUpload = false;
    const code = e.code || '';
    if (code === 'NO_LYRICS' || e.status === 404) {
      S.lyrics.error = 'Для этого трека нет текста';
      S.lyrics.hint = 'Яндекс Музыка не нашла текст этой песни. Можно загрузить свой текст — Whisper на компьютере синхронизирует его с музыкой.';
      S.lyrics.retry = false;
      S.lyrics.allowUpload = true;
    } else if (code === 'PIN_REQUIRED') {
      S.lyrics.error = 'Нужен PIN синхронизации';
      S.lyrics.hint = 'Укажите PIN на телефоне в разделе «Синхронизация».';
      S.lyrics.retry = true;
    } else if (code === 'NO_TOKEN' || code === 'UNAUTHORIZED' || e.status === 401) {
      S.lyrics.error = 'Яндекс Музыка не подключена';
      S.lyrics.hint = 'Войдите в аккаунт Яндекс Музыки в настройках на компьютере — и текст появится.';
      S.lyrics.retry = true;
    } else if (IS_ANDROID && (code === 'NETWORK' || e.name === 'TypeError')) {
      S.lyrics.error = 'Нет связи с компьютером';
      S.lyrics.hint = 'Текст не сохранён на телефоне. Включите Spectra Music на компьютере и повторите или заранее скачайте тексты в «Синхронизации».';
      S.lyrics.retry = true;
    } else if (code === 'TIMEOUT' || e.name === 'AbortError') {
      S.lyrics.error = 'Сервер не отвечает';
      S.lyrics.hint = 'Проверьте, что Spectra Music открыт на компьютере и телефон в той же Wi-Fi сети.';
      S.lyrics.retry = true;
    } else {
      S.lyrics.error = 'Не удалось получить текст';
      S.lyrics.hint = e.message || 'Попробуйте ещё раз.';
      S.lyrics.retry = true;
    }
    renderLyricsBody();
    updateLyricsSaveNote();
  }
}

function openLyrics() {
  const t = P.currentId ? trackById(P.currentId) : null;
  if (!t) { toast('Сначала включите трек'); return; }
  if (t.wave) { toast('Для треков «Моей волны» текст пока недоступен'); return; }
  S.modal = null;
  document.body.classList.toggle('karaoke-on', !!(S.karaoke && S.karaoke.on));
  const token = (S.lyrics.token || 0) + 1;
  S.lyrics = { open: true, trackId: t.id, lines: [], synced: false, active: -1, loading: true, error: '', hint: '', retry: false, userScrollAt: 0, token, local: false, allowUpload: false };
  openModal(lyricsModalHtml(t));
  const body = $('#lyricsBody');
  if (body) {
    const mark = () => { if (S.lyrics.open) S.lyrics.userScrollAt = Date.now(); };
    body.addEventListener('wheel', mark, { passive: true });
    body.addEventListener('touchstart', mark, { passive: true });
    body.addEventListener('pointerdown', mark, { passive: true });
  }
  renderLyricsBody();
  loadLyricsForCurrent(t, token);
}

// ============================================================ Караоке и минус
function updateKaraokeBar() {
  const play = document.getElementById('kPlay');
  if (play) play.innerHTML = basicIcon(P.playing ? 'pause' : 'play', 26);
  const lab = document.getElementById('kMinusLabel');
  if (lab) {
    const t = P.currentId ? trackById(P.currentId) : null;
    const m = t ? resolveMinusFor(t) : null;
    lab.textContent = m ? ('Минус: ' + (m.title || '').slice(0, 34)) : 'Назначить минус';
  }
}

function openKaraoke() {
  if (!P.currentId) { toast('Сначала включите трек', 'error'); return; }
  if (trackById(P.currentId)?.wave) { toast('Для треков «Моей волны» караоке пока недоступно'); return; }
  S.karaoke.on = true;
  reloadAudioSourcePreserveTime();
  openLyrics();
}

function renderMinusPickerList() {
  const list = document.getElementById('minusList');
  if (!list || !S.modal || S.modal.type !== 'minus-picker') return;
  const q = String(S.modal.query || '').trim().toLowerCase();
  const trackId = S.modal.trackId;
  const arr = (S.library.tracks || []).filter((x) => x.id !== trackId && (!q || `${x.title || ''} ${x.artist || ''} ${x.album || ''}`.toLowerCase().includes(q)));
  arr.sort((a, b) => (looksLikeMinusTrack(b) ? 1 : 0) - (looksLikeMinusTrack(a) ? 1 : 0) || (a.artist || '').localeCompare(b.artist || '', 'ru') || (a.title || '').localeCompare(b.title || '', 'ru'));
  const cur = trackById(trackId);
  list.innerHTML = arr.slice(0, 80).map((x) => `<button class="minus-row ${cur && cur.instrumentalId === x.id ? 'active' : ''}" data-action="set-minus" data-id="${esc(x.id)}" type="button"><span class="minus-row-title">${esc(x.title || 'Без названия')}</span><span class="minus-row-sub">${esc(x.artist || '')}${looksLikeMinusTrack(x) ? ' · похоже на минус' : ''} · ${fmtTime(x.duration || 0)}</span></button>`).join('') || '<div class="muted" style="padding:14px 2px">Ничего не найдено</div>';
}

function openMinusPicker() {
  const t = P.currentId ? trackById(P.currentId) : null;
  if (!t) { toast('Сначала включите трек', 'error'); return; }
  openModal(`<div class="minus-picker-sheet">
    <h3>${icon('music', 18)} Минус для трека</h3>
    <div class="hint" style="margin:-4px 0 8px">${esc(t.artist || '')} — ${esc(t.title || '')}. Найденный или назначенный минус автоматически включается в режиме караоке.</div>
    <div class="row" style="margin-bottom:10px">
      <button class="ghost-btn small-btn" data-action="set-minus-auto" type="button">Автоподбор</button>
      <button class="ghost-btn small-btn" data-action="set-minus-off" type="button">Без минуса</button>
    </div>
    <input class="input" id="minusSearch" placeholder="Поиск минуса по названию или исполнителю…" autocomplete="off" spellcheck="false">
    <div class="hint" style="margin:8px 0 4px">Список треков из медиатеки. Можно заранее добавить файл минуса в папку с музыкой и пересканировать библиотеку.</div>
    <div class="minus-list" id="minusList"></div>
    <div class="modal-actions"><button class="ghost-btn small-btn" id="minusBackBtn" data-action="karaoke-open" type="button">Назад в караоке</button></div>
  </div>`);
  S.modal = { type: 'minus-picker', trackId: t.id, query: '' };
  renderMinusPickerList();
  const inp = document.getElementById('minusSearch');
  if (inp) inp.addEventListener('input', () => { if (S.modal && S.modal.type === 'minus-picker') { S.modal.query = inp.value; renderMinusPickerList(); } });
}

async function setMinusForTrack(trackId, instrumentalId, auto) {
  const t = trackById(trackId);
  if (!t) return;
  const patch = { instrumentalId: instrumentalId || null, auto: auto !== false };
  try {
    if (IS_ANDROID) {
      if (String(S.android.serverUrl || '').trim()) {
        try { await androidFetch('/api/tracks/' + encodeURIComponent(trackId) + '/instrumental', { method: 'POST', body: patch, timeout: 15000 }); } catch { /* офлайн — сохраним локально в манифест */ }
      }
      t.instrumentalId = patch.instrumentalId; t.instrumentalAuto = patch.auto;
      if (S.android.manifest) {
        const mt = (S.android.manifest.tracks || []).find((x) => x.id === trackId);
        if (mt) { mt.instrumentalId = patch.instrumentalId; mt.instrumentalAuto = patch.auto; }
        try { localStorage.setItem('om_manifest', JSON.stringify(S.android.manifest)); } catch { /* ignore */ }
      }
    } else {
      const r = await api('/api/tracks/' + encodeURIComponent(trackId) + '/instrumental', { method: 'POST', body: patch, timeout: 15000 });
      t.instrumentalId = r.track ? r.track.instrumentalId : patch.instrumentalId;
      t.instrumentalAuto = r.track ? r.track.instrumentalAuto : patch.auto;
    }
    if (S.modal && S.modal.type === 'minus-picker') S.modal = null;
    S.karaoke.on = true;
    reloadAudioSourcePreserveTime();
    openLyrics();
    if (S.library.tracks) rebuildTrackMap();
  } catch (e) {
    toast(e.message || 'Не удалось назначить минус', 'error');
  }
}

/** На Android: если ПК доступен, тихо проверяем, не исправлен ли текст на сервере. */
async function refreshLyricsFromServer(t, token, oldText) {
  if (!String(S.android.serverUrl || '').trim()) return;
  try {
    const r = await androidFetch('/api/tracks/' + encodeURIComponent(t.id) + '/lyrics', { timeout: 15000 });
    if (!r || !r.text || r.text === oldText) return;
    if (!S.lyrics.open || S.lyrics.token !== token || S.lyrics.trackId !== t.id) return;
    const saved = await lyricsLocal.put({
      trackId: t.id, text: r.text, synced: !!r.synced, writers: r.writers || [],
      fetchedAt: Date.now(), source: r.source || 'yandex',
    });
    if (!S.lyrics.open || S.lyrics.token !== token || S.lyrics.trackId !== t.id) return;
    S.lyrics.local = saved;
    applyLyricsPayload(r, saved);
    S.android.lyrics.count = await lyricsLocal.count();
    if (S.view === 'sync') updateLyricsSyncUI();
    toast('Текст обновлён с компьютера', 'ok');
  } catch { /* ПК недоступен — оставляем локальную копию */ }
}

// ============================================================ Свой текст → Whisper → LRC
function openLyricsUploadModal() {
  const t = P.currentId ? trackById(P.currentId) : null;
  if (!t) { toast('Сначала включите трек'); return; }
  if (IS_ANDROID && !String(S.android.serverUrl || '').trim()) {
    toast('Нужна связь с компьютером: Whisper синхронизирует текст на ПК', 'error');
    return;
  }
  closeModal();
  openModal(`<div class="lyrics-upload-sheet">
    <h3>Свой текст песни</h3>
    <div class="hint" style="margin-bottom:10px">Вставь текст строками. Whisper на компьютере послушает трек и расставит время для каждой строки. Первый запуск может занять пару минут — аудио обрабатывается локально.</div>
    <textarea id="lyricsUploadText" class="input" rows="10" placeholder="Например:&#10;Первая строка песни&#10;Вторая строка песни…" spellcheck="false"></textarea>
    <div class="lyrics-upload-row">
      <label for="lyricsUploadLang">Язык песни</label>
      <select id="lyricsUploadLang" class="input">
        <option value="">Определить автоматически</option>
        <option value="ru">Русский</option>
        <option value="en">English</option>
        <option value="uk">Українська</option>
        <option value="de">Deutsch</option>
      </select>
    </div>
    <div class="lyrics-upload-status" id="lyricsUploadStatus"></div>
    <div class="modal-actions">
      <button class="ghost-btn small-btn" data-action="modal-close" type="button">Отмена</button>
      <button class="primary-btn small-btn" id="lyricsUploadStart" data-action="lyrics-upload-start" type="button">${icon('lyrics', 16)}Синхронизировать</button>
    </div>
  </div>`);
  S.modal = { type: 'lyrics-upload', trackId: t.id, token: Date.now() + '-' + Math.random().toString(36).slice(2, 8) };
}

function setLyricsUploadStatus(text, isError = false) {
  const el = document.getElementById('lyricsUploadStatus');
  if (!el) return;
  el.textContent = text || '';
  el.style.color = isError ? '#ff9b9b' : '';
}

async function startLyricsUpload() {
  const m = S.modal;
  if (!m || m.type !== 'lyrics-upload') return;
  const text = ($('#lyricsUploadText')?.value || '').trim();
  if (!text) { setLyricsUploadStatus('Вставь текст песни', true); toast('Вставь текст песни', 'error'); return; }
  if (text.length > 80000) { setLyricsUploadStatus('Текст слишком большой — максимум 80 000 символов', true); return; }
  const btn = document.getElementById('lyricsUploadStart');
  if (btn) btn.disabled = true;
  const lang = $('#lyricsUploadLang')?.value || '';
  const trackId = m.trackId;
  const token = m.token;
  setLyricsUploadStatus('Отправляем текст на синхронизацию…');
  try {
    if (IS_ANDROID && !String(S.android.serverUrl || '').trim()) {
      const e = new Error('Нет связи с компьютером — Whisper работает на ПК'); e.code = 'NETWORK'; throw e;
    }
    const path = '/api/tracks/' + encodeURIComponent(trackId) + '/lyrics/align';
    const r = IS_ANDROID
      ? await androidFetch(path, { method: 'POST', body: { text, lang }, timeout: 30000 })
      : await api(path, { method: 'POST', body: { text, lang }, timeout: 30000 });
    if (S.modal !== m || m.token !== token) return;
    const job = r.job;
    if (!job) throw new Error('Сервер не вернул задание');
    if (job.status === 'done') { lyricsAlignDone(job, trackId, m); return; }
    setLyricsUploadStatus('Подготовка…');
    pollLyricsAlignJob(job.id, trackId, token);
  } catch (e) {
    if (S.modal !== m) return;
    if (e.code === 'ALIGN_BUSY') setLyricsUploadStatus(e.message || 'Синхронизация уже идёт — дождитесь окончания', true);
    else setLyricsUploadStatus(e.message || 'Не удалось запустить синхронизацию', true);
    if (btn) btn.disabled = false;
  }
}

function lyricsAlignDone(job, trackId, modal) {
  const res = job.result || {};
  const line = typeof res.matchedLines === 'number'
    ? `Готово: совпало ${res.matchedLines} из ${res.lines} строк` + (job.warning ? ' — ' + job.warning : '')
    : 'Готово: текст синхронизирован';
  setLyricsUploadStatus(line, false);
  toast('Текст синхронизирован', 'ok');
  setTimeout(() => {
    if (S.modal !== modal) return;
    S.modal = null;
    if (trackById(P.currentId)?.id === trackId) openLyrics();
  }, 700);
}

async function pollLyricsAlignJob(jobId, trackId, token) {
  const m = S.modal;
  if (!m || m.type !== 'lyrics-upload' || m.token !== token) return;
  let job;
  try {
    job = (await (IS_ANDROID
      ? androidFetch('/api/lyrics-align/' + encodeURIComponent(jobId), { timeout: 15000 })
      : api('/api/lyrics-align/' + encodeURIComponent(jobId), { timeout: 15000 }))).job;
    if (!job) throw new Error('Сервер не вернул состояние задания');
  } catch (e) {
    if (S.modal !== m) return;
    setLyricsUploadStatus('Потеряна связь с компьютером: ' + (e.message || 'нет ответа'), true);
    const btn = document.getElementById('lyricsUploadStart'); if (btn) btn.disabled = false;
    return;
  }
  if (S.modal !== m || m.token !== token) return;
  if (job.status === 'done') { lyricsAlignDone(job, trackId, m); return; }
  if (job.status === 'error') {
    setLyricsUploadStatus(job.error || 'Не удалось синхронизировать текст', true);
    const btn = document.getElementById('lyricsUploadStart'); if (btn) btn.disabled = false;
    return;
  }
  const step = job.step === 'converting' ? 'Конвертируем аудио…'
    : job.step === 'transcribing' ? 'Whisper слушает песню…'
    : job.step === 'aligning' ? 'Сопоставляем строки с музыкой…'
    : 'Подготовка…';
  setLyricsUploadStatus(step + (job.progress ? ' ' + job.progress + '%' : ''));
  setTimeout(() => { pollLyricsAlignJob(jobId, trackId, token); }, 1200);
}

/** Обновляет элементы главного экрана из состояния плеера (не перерисовывая canvas). */
function syncStageUI() {
  if (S.view !== 'stage' && S.view !== 'home') return;
  const t = P.currentId ? trackById(P.currentId) : null;
  const sp = document.getElementById('stagePlay');
  if (sp) {
    sp.innerHTML = icon(P.playing ? 'pause' : 'play', 30);
    sp.setAttribute('aria-label', P.playing ? 'Пауза' : 'Играть');
  }
  const ssh = document.getElementById('stageShuffle'); if (ssh) ssh.classList.toggle('active', P.shuffle);
  const sr = document.getElementById('stageRepeat');
  if (sr) {
    sr.classList.toggle('active', P.repeat !== 'off');
    sr.title = P.repeat === 'one' ? 'Повтор одного трека' : P.repeat === 'all' ? 'Повтор всей очереди' : 'Повтор выключен';
    sr.innerHTML = icon('repeat', 22) + (P.repeat === 'one' ? '<span class="rep-one">1</span>' : '');
  }
  const muted = audio.muted || S.volume === 0;
  const sm = document.getElementById('stageMute'); if (sm) sm.innerHTML = icon(muted ? 'mute' : 'volume', 19);
  const sv = document.getElementById('stageVolume'); if (sv) { sv.value = S.volume; sv.style.setProperty('--p', S.volume + '%'); }
  const favOn = t ? (t.wave ? !!t.waveLiked : !!t.favorite) : false;
  const favTitle = t ? (t.wave ? (favOn ? 'Убрать лайк в волне' : 'Нравится в волне') : (favOn ? 'Убрать из избранного' : 'В избранное')) : 'В избранное';
  const sf = document.getElementById('stageFav'); if (sf) { sf.style.display = t ? '' : 'none'; sf.classList.toggle('on', favOn); sf.innerHTML = icon(favOn ? 'heartFilled' : 'heart', 19); sf.title = favTitle; }
  const full = document.getElementById('stageFull'); if (full) full.innerHTML = icon(document.fullscreenElement ? 'compress' : 'expand', 20);
  const cov = document.getElementById('stageCover');
  const tid = t ? t.id : '';
  if (cov && cov.dataset.tid !== tid) {
    cov.dataset.tid = tid;
    cov.style.setProperty('--h', hashHue(t ? t.id : 'spectra'));
    cov.innerHTML = t ? (coverSrc(t.cover) ? `<img src="${esc(coverSrc(t.cover))}" alt="">` : `<span class="ph">${icon('music', 96)}</span>`) : `<span class="ph">${icon('music', 96)}</span>`;
  }
  const stt = document.getElementById('stageTitle'); if (stt) stt.textContent = t ? t.title : 'Ничего не играет';
  const sa = document.getElementById('stageArtist'); if (sa) { sa.textContent = t ? (t.artist + (t.album ? ' · ' + t.album : '')) : 'Включите трек в медиатеке — и экран оживёт'; sa.dataset.name = t ? (t.artist || '') : ''; }
  // ----- мобильная раскладка (как в референсе): big artist → cover → [play][title pill][heart] → album
  const smPlayEl = document.getElementById('smPlay'); if (smPlayEl) { smPlayEl.innerHTML = icon(P.playing ? 'pause' : 'play', 28); smPlayEl.setAttribute('aria-label', P.playing ? 'Пауза' : 'Играть'); }
  const smShuffleEl = document.getElementById('smShuffle'); if (smShuffleEl) smShuffleEl.classList.toggle('active', P.shuffle);
  const smRepeatEl = document.getElementById('smRepeat');
  if (smRepeatEl) {
    smRepeatEl.classList.toggle('active', P.repeat !== 'off');
    smRepeatEl.title = sr ? sr.title : 'Повтор';
    smRepeatEl.innerHTML = icon('repeat', 19) + (P.repeat === 'one' ? '<span class="rep-one">1</span>' : '');
  }
  const smMuteEl = document.getElementById('smMute'); if (smMuteEl) smMuteEl.innerHTML = icon(muted ? 'mute' : 'volume', 18);
  const smVolumeEl = document.getElementById('smVolume'); if (smVolumeEl) { smVolumeEl.value = S.volume; smVolumeEl.style.setProperty('--p', S.volume + '%'); }
  const smFavEl = document.getElementById('smFav'); if (smFavEl) { smFavEl.style.display = t ? '' : 'none'; smFavEl.classList.toggle('on', favOn); smFavEl.innerHTML = icon(favOn ? 'heartFilled' : 'heart', 22); smFavEl.title = favTitle; }
  const smFullEl = document.getElementById('smFull'); if (smFullEl) smFullEl.innerHTML = icon(document.fullscreenElement ? 'compress' : 'expand', 20);
  const smCov = document.getElementById('smCover');
  if (smCov && smCov.dataset.tid !== tid) {
    smCov.dataset.tid = tid;
    smCov.style.setProperty('--h', hashHue(t ? t.id : 'spectra'));
    smCov.innerHTML = t ? (coverSrc(t.cover) ? `<img src="${esc(coverSrc(t.cover))}" alt="">` : `<span class="ph">${icon('music', 54)}</span>`) : `<span class="ph">${icon('music', 54)}</span>`;
  }
  const smTitleEl = document.getElementById('smTitle'); if (smTitleEl) { smTitleEl.textContent = t ? (t.artist || 'Spectra Music') : 'Ничего не играет'; smTitleEl.dataset.name = t ? (t.artist || '') : ''; }
  const smArtistEl = document.getElementById('smArtist'); if (smArtistEl) smArtistEl.textContent = t ? (t.title || 'Без названия') : 'Spectra Music';
  const ctxLabel = playbackContextLabel();
  const homeCtx = document.querySelector('#homeScreen .home-context-pill span');
  if (homeCtx) homeCtx.textContent = ctxLabel;
  const smCtx = document.querySelector('#stageMobile .sm-context');
  if (smCtx) smCtx.textContent = ctxLabel;
  if (!stageEq.active) startStageVisuals();
  updateStageSeek();
}
function updateStageSeek() {
  const dur = audio.duration || (P.currentId ? trackById(P.currentId)?.duration : 0) || 0;
  const cur = audio.currentTime || 0;
  const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;
  const ss = document.getElementById('stageSeek');
  if (ss) { ss.value = String(Math.round(pct * 10)); ss.style.setProperty('--p', pct.toFixed(1) + '%'); }
  const stc = document.getElementById('stageTimeCur'); if (stc) stc.textContent = fmtTime(cur);
  const std = document.getElementById('stageTimeDur'); if (std) std.textContent = fmtTime(dur);
  // мобильный дубль полосы перемотки
  const ssM = document.getElementById('smSeek'); if (ssM) { ssM.value = String(Math.round(pct * 10)); ssM.style.setProperty('--p', pct.toFixed(1) + '%'); }
  const stcM = document.getElementById('smTimeCur'); if (stcM) stcM.textContent = fmtTime(cur);
  const stdM = document.getElementById('smTimeDur'); if (stdM) stdM.textContent = fmtTime(dur);
}

function startStageVisuals(canvasId = 'stageEq') {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  ensureAnalyser();
  stageEq.canvas = canvas;
  stageEq.ctx = canvas.getContext('2d');
  if (!stageEq.levels || stageEq.levels.length !== STAGE_BARS) stageEq.levels = new Float32Array(STAGE_BARS);
  stageEq.active = true;
  if (IS_ANDROID) syncVizAudio(true);
  if (stageEq.raf) cancelAnimationFrame(stageEq.raf);
  const loop = (now) => { if (!stageEq.active) return; drawStageEq(now); stageEq.raf = requestAnimationFrame(loop); };
  stageEq.raf = requestAnimationFrame(loop);
}
function stopStageVisuals() {
  stageEq.active = false;
  if (IS_ANDROID) syncVizAudio(true);
  if (stageEq.raf) cancelAnimationFrame(stageEq.raf);
  stageEq.raf = 0;
}

// ---------- «Биология»: сосуды, клетки-эритроциты и аминокислота, собранная из блоков ----------
function bioHash(str) {
  let h = 2166136261;
  for (const ch of String(str || '')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function bioRand(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function bioRgba(hex, alpha) {
  let h = String(hex || '#0fb5a8').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16) || 0;
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
}
function biologyChain() {
  const cur = P.currentId ? trackById(P.currentId) : null;
  const key = String(P.currentId || 'spectra') + '|' + (S.rain.enabled ? 'rain' : '') + '|' + (S.lyrics.open ? 'lyrics' : '');
  if (stageEq.bioChain && stageEq.bioChain.key === key) return stageEq.bioChain;
  const rng = bioRand(bioHash(String(P.currentId || 'spectra') + '|' + ((cur && cur.title) || '') + '|' + ((cur && cur.artist) || '')));
  const codes = ['A', 'R', 'N', 'D', 'C', 'E', 'Q', 'G', 'H', 'I', 'L', 'K', 'M', 'F', 'P', 'S', 'T', 'W', 'Y', 'V'];
  const colors = ['#ef6b8a', '#8670f6', '#16c7b8', '#f0a23e', '#55a8f5', '#72c45b', '#f17f69', '#d766c8', '#319ad2', '#efb83e'];
  const blocks = [];
  const baseCount = 6 + Math.floor(rng() * 4);
  for (let i = 0; i < baseCount; i++) {
    blocks.push({
      kind: 'amino', letter: codes[Math.floor(rng() * codes.length)], color: colors[Math.floor(rng() * colors.length)],
      shape: Math.floor(rng() * 3), size: 0.82 + rng() * 0.42, phase: rng() * Math.PI * 2, wobble: 0.55 + rng() * 0.55,
    });
  }
  if (S.rain.enabled) blocks.push({ kind: 'rain', letter: 'H₂O', color: '#4aaee8', shape: 3, size: 1.02, phase: rng() * 6.28, wobble: 0.8, label: 'дождь' });
  if (S.lyrics.open) blocks.push({ kind: 'lyrics', letter: 'Aa', color: '#8a70f4', shape: 4, size: 1.02, phase: rng() * 6.28, wobble: 0.8, label: 'текст' });
  stageEq.bioChain = { key, blocks };
  return stageEq.bioChain;
}
function bioVesselY(band, u, t) {
  const bases = [0.21, 0.43, 0.65, 0.86];
  const p = band * 1.37;
  const shift = 0.066 * Math.sin(u * 6.283 + p + t * (0.05 + band * 0.008))
    + 0.04 * Math.sin(u * 12.8 - p * 0.7 + t * 0.07)
    + 0.024 * Math.sin(u * 23 - p * 1.3 - t * 0.045);
  return bases[band % bases.length] + shift;
}
function bioPathBand(ctx, band, t, W, H, steps = 42) {
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = -W * 0.05 + u * W * 1.1;
    const y = bioVesselY(band, u, t) * H;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
}
function drawBiologyEqLegacy(now, W, H, live) {
  const { ctx } = stageEq;
  const t = now / 1000;
  const B = stageEq.bio || (stageEq.bio = { last: 0, cells: [], chainShown: 0 });
  const dt = B.last ? Math.min(0.05, Math.max(0.001, (now - B.last) / 1000)) : 0.016;
  B.last = now;
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  ctx.shadowBlur = 0;
  const scale = W < 640 ? 0.68 : 1;
  const vWidth = Math.max(52, H * 0.078);
  // 1) сосуды: широкие полупрозрачные русла с плазмой
  for (let band = 0; band < 4; band++) {
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(235, 104, 138, 0.18)'; ctx.shadowBlur = 24;
    const grad = ctx.createLinearGradient(0, 0, W, H * 0.2);
    grad.addColorStop(0, 'rgba(105, 206, 210, 0.18)');
    grad.addColorStop(0.34, 'rgba(238, 125, 151, 0.20)');
    grad.addColorStop(0.68, 'rgba(228, 100, 135, 0.22)');
    grad.addColorStop(1, 'rgba(115, 170, 231, 0.16)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = vWidth * (band === 1 || band === 2 ? 1.06 : 0.88);
    bioPathBand(ctx, band, t, W, H); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 245, 247, 0.34)';
    ctx.lineWidth = Math.max(8, vWidth * 0.34);
    bioPathBand(ctx, band, t, W, H); ctx.stroke();
    ctx.strokeStyle = 'rgba(193, 76, 112, 0.16)';
    ctx.lineWidth = 1.4;
    bioPathBand(ctx, band, t, W, H); ctx.stroke();
    ctx.restore();
  }
  // 2) клетки-эритроциты: каждая привязана к полосе спектра, плывёт по сосуду
  const cellCount = Math.max(14, Math.min(30, Math.round(W / 58)));
  if (!B.cells.length || B.cells.length !== cellCount) {
    const cr = bioRand(bioHash('cells:' + cellCount));
    B.cells = [];
    for (let k = 0; k < cellCount; k++) {
      B.cells.push({ pos: (k / cellCount + cr() * 0.08) % 1, vessel: k % 4, lane: (cr() - 0.5) * 2, size: 0.72 + cr() * 0.5, phase: cr() * 6.28, level: 0.22, raw: 0 });
    }
  }
  const data = stageEq.data;
  let maxRaw = 0.02;
  for (let k = 0; k < cellCount; k++) {
    const c = B.cells[k];
    let raw = 0;
    if (live && data && data.length) {
      const frac = 0.02 + Math.pow((k + 0.5) / cellCount, 1.32) * 0.56;
      const p = Math.min(data.length - 1, Math.round(frac * data.length));
      const span = Math.max(1, Math.floor(data.length / 120));
      let sum = 0, n = 0;
      for (let j = p; j < Math.min(data.length, p + span); j++) { sum += data[j]; n++; }
      raw = Math.pow((sum / Math.max(1, n)) / 255, 1.05);
    } else {
      raw = 0.22 + 0.08 * Math.sin(t * 1.15 + k * 0.9);
    }
    c.raw = raw; if (raw > maxRaw) maxRaw = raw;
  }
  const loud = Math.min(1, 0.32 + 0.68 * maxRaw);
  for (let k = 0; k < cellCount; k++) {
    const c = B.cells[k];
    let target = 0.2;
    if (live) target = (0.14 + 0.86 * Math.min(1, c.raw / maxRaw)) * loud;
    else target = Math.max(0.12, c.raw);
    c.level += (target - c.level) * (live ? (target > c.level ? 0.22 : 0.07) : 0.04);
    const lv = Math.max(0, Math.min(1.15, c.level));
    c.pos = (c.pos + dt * (0.018 + 0.045 * lv + 0.004 * c.size)) % 1;
    const x = -W * 0.05 + c.pos * W * 1.1;
    const u = x / W;
    const y0 = bioVesselY(c.vessel, u, t) * H;
    const y = y0 + c.lane * vWidth * 0.17 + Math.sin(t * 0.8 + c.phase) * H * 0.007;
    const dy = bioVesselY(c.vessel, u + 0.012, t) * H - bioVesselY(c.vessel, u - 0.012, t) * H;
    const ang = Math.atan2(dy, W * 0.024) + Math.sin(t * 0.45 + c.phase) * 0.12;
    const base = Math.max(8, Math.min(W, H) * (W < 640 ? 0.037 : 0.030));
    const rx = base * c.size * (0.76 + 0.5 * Math.min(1.1, lv));
    const ry = rx * (0.57 + 0.06 * Math.sin(t * 0.9 + c.phase));
    const alpha = Math.min(0.94, 0.48 + 0.46 * Math.min(1, lv));
    ctx.save();
    ctx.translate(x, y); ctx.rotate(ang);
    ctx.shadowColor = 'rgba(236, 98, 132, ' + (0.18 + 0.25 * lv).toFixed(3) + ')';
    ctx.shadowBlur = 12 + 20 * lv;
    const grd = ctx.createRadialGradient(-rx * 0.1, -ry * 0.12, rx * 0.05, 0, 0, rx);
    grd.addColorStop(0, 'rgba(255, 245, 247, ' + (alpha * 0.62).toFixed(3) + ')');
    grd.addColorStop(0.42, 'rgba(249, 177, 193, ' + alpha.toFixed(3) + ')');
    grd.addColorStop(0.78, 'rgba(235, 117, 146, ' + alpha.toFixed(3) + ')');
    grd.addColorStop(1, 'rgba(195, 63, 100, ' + (alpha * 0.78).toFixed(3) + ')');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(191, 57, 93, ' + (alpha * 0.35).toFixed(3) + ')'; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.18 + 0.14 * lv).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(-rx * 0.27, -ry * 0.33, rx * 0.26, ry * 0.2, -0.45, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(150, 38, 72, ' + (0.10 + 0.1 * lv).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.52, ry * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  // 3) аминокислота из блоков: детерминирована треком, + блок дождя и + блок текста
  const chain = biologyChain();
  const blocks = chain.blocks;
  const br = W < 640 ? 12.5 : 17.5;
  const spacing = W < 640 ? 29 : Math.min(52, (W * 0.66) / Math.max(1, blocks.length - 1));
  const total = spacing * (blocks.length - 1);
  const centerX = W * 0.5;
  const baseBand = W < 640 ? 1 : 0;
  const pts = blocks.map((b, i) => {
    const u = (centerX + (i * spacing - total / 2)) / W;
    const x = centerX + (i * spacing - total / 2) + Math.sin(t * 0.42 + b.phase) * 4.5 * scale;
    const wave = bioVesselY(baseBand, u, t) * H;
    const mobileLift = W < 640 ? H * (S.view === 'stage' ? 0.31 : 0.075) : 0;
    const y = wave + mobileLift + Math.sin(t * 0.68 + b.phase) * 9 * scale - (b.kind === 'amino' ? 0 : 2) + (b.kind === 'amino' ? -14 * scale : -4 * scale);
    const dy = bioVesselY(baseBand, u + 0.012, t) * H - bioVesselY(baseBand, u - 0.012, t) * H;
    return { x, y, ang: Math.atan2(dy, W * 0.024) + Math.sin(t * 0.45 + b.phase) * 0.1 };
  });
  // связи между блоками
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(45, 106, 124, 0.22)';
  ctx.lineWidth = 2.4 * scale;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) { if (i === 0) ctx.moveTo(pts[i].x, pts[i].y); else ctx.lineTo(pts[i].x, pts[i].y); }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 1.1 * scale;
  ctx.stroke();
  ctx.restore();
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]; const p = pts[i];
    const r = br * b.size;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang * 0.7 + (b.kind === 'amino' ? Math.sin(t * 0.36 + b.phase) * 0.12 : 0));
    ctx.shadowColor = bioRgba(b.color, 0.38); ctx.shadowBlur = 15;
    ctx.fillStyle = bioRgba(b.color, 0.80);
    ctx.beginPath();
    if (b.shape === 1) {
      const rr = 6;
      ctx.moveTo(-r + rr, -r); ctx.lineTo(r - rr, -r); ctx.quadraticCurveTo(r, -r, r, -r + rr);
      ctx.lineTo(r, r - rr); ctx.quadraticCurveTo(r, r, r - rr, r); ctx.lineTo(-r + rr, r);
      ctx.quadraticCurveTo(-r, r, -r, r - rr); ctx.lineTo(-r, -r + rr); ctx.quadraticCurveTo(-r, -r, -r + rr, -r); ctx.closePath();
    } else if (b.shape === 2) {
      for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; const px = Math.cos(a) * r, py = Math.sin(a) * r; if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.closePath();
    } else if (b.shape === 3) {
      ctx.moveTo(0, -r * 1.12); ctx.bezierCurveTo(r * 0.2, -r * 0.5, r, -r * 0.05, r, r * 0.36);
      ctx.bezierCurveTo(r, r * 0.9, r * 0.43, r * 1.08, 0, r * 1.08); ctx.bezierCurveTo(-r * 0.43, r * 1.08, -r, r * 0.9, -r, r * 0.36);
      ctx.bezierCurveTo(-r, -r * 0.05, -r * 0.2, -r * 0.5, 0, -r * 1.12); ctx.closePath();
    } else if (b.shape === 4) {
      ctx.ellipse(0, 0, r * 1.08, r * 0.92, 0, 0, Math.PI * 2);
    } else {
      ctx.arc(0, 0, r, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)'; ctx.lineWidth = 1.5 * scale; ctx.stroke();
    // полупрозрачное ядро/блик
    ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.beginPath(); ctx.ellipse(-r * 0.27, -r * 0.32, r * 0.30, r * 0.21, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const fs = Math.max(9, Math.round(r * (b.kind === 'amino' ? 0.78 : 0.55)));
    ctx.font = '750 ' + fs + 'px ui-rounded, "Segoe UI", system-ui, sans-serif';
    ctx.fillText(b.letter, 0, r * 0.05);
    ctx.restore();
    if (b.label) {
      ctx.save();
      ctx.font = '600 ' + Math.max(9, Math.round(10 * scale)) + 'px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillStyle = bioRgba(b.color, 0.92);
      ctx.fillText('+ ' + b.label, p.x, p.y + r + 10 * scale);
      ctx.restore();
    }
  }
  // подпись цепочки — как в лабораторном журнале
  if (pts.length) {
    const startX = pts[0].x - br * blocks[0].size;
    const yCap = Math.min(...pts.map((p) => p.y)) - br * 1.6 - 15 * scale;
    ctx.save();
    ctx.font = '700 ' + Math.max(9, Math.round(10 * scale)) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(28, 99, 116, 0.58)';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('АМИНОКИСЛОТА ТРЕКА · ' + blocks.length + ' ЭЛЕМЕНТ' + (blocks.length === 1 ? '' : 'ОВ'), Math.max(14, startX), Math.max(18, yCap));
    ctx.restore();
  }
}

/** «Биология»: по светлому фону пролетают размытые клетки. Каждая привязана
 *  к полосе спектра и пульсирует размером/яркостью/скоростью как эквалайзер.
 *  Никаких сосудов, аминокислот и дождевых блоков здесь нет — только клетки. */
function drawBiologyEq(now, W, H, live) {
  const { ctx } = stageEq;
  const t = now / 1000;
  const B = stageEq.bio || (stageEq.bio = { last: 0, cells: [] });
  const dt = B.last ? Math.min(0.05, Math.max(0.001, (now - B.last) / 1000)) : 0.016;
  B.last = now;
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  ctx.shadowBlur = 0;
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.42, Math.min(W, H) * 0.06, W * 0.5, H * 0.48, Math.max(W, H) * 0.72);
  bg.addColorStop(0, '#861820'); bg.addColorStop(0.38, '#5b0b11'); bg.addColorStop(0.72, '#330509'); bg.addColorStop(1, '#160103');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const count = Math.max(14, Math.min(30, Math.round(W / 52)));
  if (!B.cells.length || B.cells.length !== count) {
    const rnd = bioRand(bioHash('biology-cells:' + count));
    B.cells = [];
    for (let k = 0; k < count; k++) {
      B.cells.push({
        x: rnd(), y: 0.05 + rnd() * 0.9,
        dir: rnd() < 0.5 ? -1 : 1,
        speed: 0.012 + rnd() * 0.036,
        size: 0.72 + rnd() * 0.95,
        phase: rnd() * Math.PI * 2,
        wobble: 0.4 + rnd() * 0.9,
        hue: 353 + rnd() * 12,
        level: 0.18,
      });
    }
  }
  const data = stageEq.data;
  let maxRaw = 0.02, bassSum = 0, bassN = 0;
  for (let k = 0; k < count; k++) {
    const c = B.cells[k];
    let raw = 0;
    if (live && data && data.length) {
      const frac = 0.015 + Math.pow((k + 0.5) / count, 1.28) * 0.56;
      const p = Math.min(data.length - 1, Math.round(frac * data.length));
      const span = Math.max(1, Math.floor(data.length / 110));
      let sum = 0, n = 0;
      for (let j = p; j < Math.min(data.length, p + span); j++) { sum += data[j]; n++; }
      raw = Math.pow((sum / Math.max(1, n)) / 255, 1.05);
      if (k < Math.max(2, Math.round(count * 0.18))) { bassSum += sum / Math.max(1, n) / 255; bassN++; }
    } else {
      raw = 0.2 + 0.06 * Math.sin(t * 1.15 + k * 0.8);
    }
    c.raw = raw; if (raw > maxRaw) maxRaw = raw;
  }
  const loud = Math.min(1, 0.30 + 0.70 * maxRaw);
  const bass = live && bassN ? Math.min(1, (bassSum / bassN) * 2.4) : 0.25;
  const base = Math.max(16, Math.min(W, H) * (W < 640 ? 0.067 : 0.058));
  for (let k = 0; k < count; k++) {
    const c = B.cells[k];
    const target = live ? (0.12 + 0.88 * Math.min(1, c.raw / maxRaw)) * loud : Math.max(0.12, c.raw);
    c.level += (target - c.level) * (live ? (target > c.level ? 0.24 : 0.07) : 0.04);
    const lv = Math.max(0, Math.min(1.15, c.level));
    c.x = (((c.x + c.dir * dt * c.speed * (0.70 + 0.68 * lv + 0.18 * bass)) % 1) + 1) % 1;
    const margin = base * 2.2;
    const px = c.x * (W + margin * 2) - margin;
    const py = H * (c.y + 0.022 * Math.sin(t * (0.22 + c.wobble * 0.16) + c.phase) + 0.011 * Math.sin(t * 0.11 + c.phase * 1.7));
    const beat = 1 + 0.07 * bass + 0.05 * Math.sin(t * 7.2 + c.phase);
    const rx = base * c.size * (0.70 + 0.48 * Math.min(1.1, lv)) * beat;
    const ry = rx * (0.62 + 0.055 * Math.sin(t * 0.8 + c.phase));
    const alpha = Math.min(0.97, 0.52 + 0.42 * Math.min(1, lv));
    const hue = ((c.hue % 360) + 360) % 360;
    const ang = Math.sin(t * 0.22 + c.phase) * 0.38 + c.phase;
    ctx.save();
    ctx.translate(px, py); ctx.rotate(ang);
    ctx.shadowColor = 'hsla(' + hue.toFixed(0) + ', 78%, 62%, ' + (0.16 + 0.20 * lv).toFixed(3) + ')';
    ctx.shadowBlur = 14 + 18 * lv;
    const grd = ctx.createRadialGradient(-rx * 0.12, -ry * 0.10, rx * 0.04, 0, 0, rx);
    grd.addColorStop(0, 'hsla(' + hue.toFixed(0) + ', 86%, 31%, ' + alpha.toFixed(3) + ')');
    grd.addColorStop(0.28, 'hsla(' + hue.toFixed(0) + ', 88%, 42%, ' + alpha.toFixed(3) + ')');
    grd.addColorStop(0.68, 'hsla(' + hue.toFixed(0) + ', 90%, 50%, ' + alpha.toFixed(3) + ')');
    grd.addColorStop(0.86, 'hsla(' + hue.toFixed(0) + ', 96%, 61%, ' + alpha.toFixed(3) + ')');
    grd.addColorStop(1, 'hsla(' + hue.toFixed(0) + ', 82%, 28%, ' + (alpha * 0.92).toFixed(3) + ')');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'hsla(' + hue.toFixed(0) + ', 80%, 24%, ' + (alpha * 0.55).toFixed(3) + ')';
    ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = 'hsla(' + hue.toFixed(0) + ', 100%, 88%, ' + (0.20 + 0.17 * lv).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(-rx * 0.25, -ry * 0.30, rx * 0.26, ry * 0.16, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'hsla(' + hue.toFixed(0) + ', 72%, 22%, ' + (0.18 + 0.12 * lv).toFixed(3) + ')';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.54, ry * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

/** Отрисовка эквалайзера как цветной точечной матрицы (halftone / ASCII-фильтр):
 *  симметричные колонки круглых точек разного размера на тёмной дот-сетке. */
function defaultEqBandGates() {
  return Array.from({ length: 12 }, (_, k) => k === 0 ? [0.90, 1] : (k >= 5 ? [0.60, 0.90] : [0.80, 1]));
}
function loadEqBandGates() {
  const def = defaultEqBandGates();
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('om_eq_band_gates') || 'null'); } catch { saved = null; }
  if (!Array.isArray(saved) || saved.length !== 12) return def;
  return def.map((d, k) => {
    const g = saved[k];
    if (Array.isArray(g) && isFinite(Number(g[0])) && isFinite(Number(g[1])) && Number(g[1]) > Number(g[0])) {
      const lo = Math.max(0, Math.min(99, Math.round(Number(g[0]) * 100)));
      const hi = Math.max(lo + 1, Math.min(100, Math.round(Number(g[1]) * 100)));
      return [lo / 100, hi / 100];
    }
    return d;
  });
}
function saveEqBandGates() {
  try { localStorage.setItem('om_eq_band_gates', JSON.stringify(S.eqBandGates)); } catch { /* ignore */ }
}
function blobBandCut(k, rawRel) {
  if (!S.eqBandGates) S.eqBandGates = loadEqBandGates();
  const g = S.eqBandGates[k] || defaultEqBandGates()[k];
  const lo = Number(g[0]), hi = Number(g[1]);
  const span = Math.max(0.01, hi - lo);
  return Math.max(0, Math.min(1, (rawRel - lo) / span));
}
function pickBlobTarget(pos, k, aspect = 1) {
  const asp = aspect || 1;
  let bestX = 0.5, bestY = 0.5, bestScore = -1;
  // Выбираем из 32 случайных точек самую далёкую от текущих позиций и целей других шаров.
  for (let attempt = 0; attempt < 32; attempt++) {
    const cx = 0.08 + Math.random() * 0.84;
    const cy = 0.08 + Math.random() * 0.84;
    let near = Infinity;
    for (let j = 0; j < pos.x.length; j++) {
      if (j === k) continue;
      let d = Math.hypot(cx - pos.x[j], (cy - pos.y[j]) * asp);
      if (d < near) near = d;
      if (pos.tx[j] || pos.ty[j]) {
        d = Math.hypot(cx - pos.tx[j], (cy - pos.ty[j]) * asp);
        if (d < near) near = d;
      }
    }
    if (near > bestScore) { bestScore = near; bestX = cx; bestY = cy; }
  }
  pos.tx[k] = bestX; pos.ty[k] = bestY;
}
function drawStageEq(now) {
  const { canvas, ctx } = stageEq;
  if (!canvas || !ctx) return;
  const W0 = canvas.clientWidth;
  const dpr = IS_TV ? Math.min(1, 1280 / Math.max(1, W0)) : Math.min(2, window.devicePixelRatio || 1);
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (!W || !H) return;
  const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
  if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  let live = false;
  const an = stageEq.analyser;
  if (an && stageEq.data && stageEq.audioCtx && stageEq.audioCtx.state === 'running' && !audio.paused) {
    an.getByteFrequencyData(stageEq.data);
    if (IS_ANDROID) { for (let i = 0; i < stageEq.data.length; i++) stageEq.data[i] = Math.min(255, stageEq.data[i] * 1.35); }
    live = true;
  }
  if (S.style === 'biology') { drawBiologyEq(now, W, H, live); return; }
  const gap = Math.max(14, Math.min(22, Math.round(W / 58)));
  const cols = Math.max(18, Math.floor(W / gap));
  const colGap = W / cols;
  const rows = Math.max(10, Math.ceil(H / gap));
  if (!stageEq.dotLevels || stageEq.dotLevels.length !== cols) stageEq.dotLevels = new Float32Array(cols);
  const levels = stageEq.dotLevels;
  const tsec = now / 1000;
  const half = (cols - 1) / 2;

  // совсем слабая фоновая дот-сетка
  ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
  const dotStep = IS_TV ? 2 : 1;
  for (let j = 0; j < rows; j += dotStep) {
    for (let i = 0; i < cols; i += dotStep) {
      ctx.beginPath(); ctx.arc((i + 0.5) * colGap, (j + 0.5) * gap, 0.7, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Цветные «шары»-эквалайзер: каждый шар привязан к полосе спектра и пульсирует
  // размером и яркостью от громкости своей полосы ( позиция почти статична, лишь лёгкое покачивание ).
  ctx.globalCompositeOperation = 'lighter';
  const blobCount = IS_TV ? 8 : 12;
  if (!stageEq.blobLevels || stageEq.blobLevels.length !== blobCount) stageEq.blobLevels = new Float32Array(blobCount);
  const bLevels = stageEq.blobLevels;
  if (typeof stageEq.beatLevel !== 'number') stageEq.beatLevel = 0;
  const bandVals = new Array(blobCount);
  let maxBand = 0;
  let bassTarget = 0;
  // Страховка для Android: если спектр недоступен (например, поток с CDN без CORS),
  // шары всё равно должны быть видны и пульсировать, а не застывать.
  const phantomBeat = !live && IS_ANDROID && !audio.paused;
  if (live) {
    const bassBins = Math.max(1, Math.floor(stageEq.data.length * 0.035));
    let bassSum = 0;
    for (let b = 0; b < bassBins; b++) bassSum += stageEq.data[b];
    bassTarget = Math.min(1, (bassSum / bassBins) / 255);
    for (let k = 0; k < blobCount; k++) {
      // У каждого шара своя логарифмическая полоса от баса (0.02) до верха спектра (0.62).
      // Ширина полосы растёт к высоким частотам, поэтому каждый шар живёт в своём диапазоне.
      const f0 = 0.02 + Math.pow(k / blobCount, 1.55) * 0.60;
      const f1 = 0.02 + Math.pow((k + 1) / blobCount, 1.55) * 0.60;
      const start = Math.min(stageEq.data.length - 1, Math.floor(f0 * stageEq.data.length));
      const end = Math.max(start + 1, Math.min(stageEq.data.length, Math.floor(f1 * stageEq.data.length)));
      let sum = 0, cnt = 0;
      for (let b = start; b < end; b++) { sum += stageEq.data[b]; cnt++; }
      const v = (sum / Math.max(1, cnt)) / 255;
      bandVals[k] = v; if (v > maxBand) maxBand = v;
    }
  } else if (phantomBeat) {
    const phase = (tsec * 1.85) % 1;
    const kick = Math.pow(Math.max(0, 1 - phase * 2.6), 2.2);
    for (let k = 0; k < blobCount; k++) {
      bandVals[k] = 0.08 + kick * (0.46 - 0.025 * k) * (0.55 + 0.45 * Math.pow(1 - k / blobCount, 0.7))
        + 0.07 * (0.5 + 0.5 * Math.sin(tsec * 2.3 + k * 1.1));
      if (bandVals[k] > maxBand) maxBand = bandVals[k];
    }
    bassTarget = 0.22 + 0.68 * kick;
  }
  // Общий бас-толчок: все кружки заметно дышат вместе с битом, а не просто горят на постоянной яркости.
  stageEq.beatLevel += (bassTarget - stageEq.beatLevel) * (bassTarget > stageEq.beatLevel ? 0.58 : 0.16);
  const beat = Math.max(0, Math.min(1, stageEq.beatLevel));
  const beatLive = live || phantomBeat;
  const pulse = beatLive ? (0.86 + 0.20 * beat) : 0.92;
  // Медленное случайное блуждание: у каждого шара своя цель, скорость и пауза после прихода.
  const blobAspect = H / Math.max(1, W);
  if (!stageEq.blobPos || !stageEq.blobPos.x || stageEq.blobPos.x.length !== blobCount) {
    const pos = { x: new Float32Array(blobCount), y: new Float32Array(blobCount), tx: new Float32Array(blobCount), ty: new Float32Array(blobCount), wait: new Float32Array(blobCount), speed: new Float32Array(blobCount) };
    for (let k = 0; k < blobCount; k++) {
      pos.x[k] = (k * 0.6180339 + 0.13) % 1;
      pos.y[k] = (k * 0.381966 + 0.21 + 0.17 * Math.sin(k * 1.7) + 1) % 1;
      pos.speed[k] = 0.012 + Math.random() * 0.022;
      pos.wait[k] = 0;
    }
    for (let k = 0; k < blobCount; k++) pickBlobTarget(pos, k, blobAspect);
    stageEq.blobPos = pos;
  }
  const bpos = stageEq.blobPos;
  const prevBlobT = stageEq.blobLastT;
  stageEq.blobLastT = now;
  const blobDt = prevBlobT ? Math.min(0.06, Math.max(0.001, (now - prevBlobT) / 1000)) : 0.016;
  const peak = Math.max(0.03, maxBand);
  // громкость нормируем относительно самой громкой полосы: шары не «залипают» в максимуме,
  // а разница между полосами остаётся видимой даже на громкой музыке
  const loud = Math.min(1, 0.28 + 0.62 * Math.pow(peak, 0.8));
  // «Страх соседей»: мягко расталкиваем сблизившиеся пары, даже пока шары ждут.
  const blobMinSep = blobAspect > 1.2 ? 0.24 : 0.21;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < blobCount; i++) {
      for (let j = i + 1; j < blobCount; j++) {
        const sdx = bpos.x[i] - bpos.x[j];
        const sdy = (bpos.y[i] - bpos.y[j]) * blobAspect;
        const sd = Math.hypot(sdx, sdy);
        if (sd > 0.0001 && sd < blobMinSep) {
          const push = (blobMinSep - sd) * 0.5;
          const nx = sdx / sd, ny = sdy / sd;
          bpos.x[i] = Math.max(0.05, Math.min(0.95, bpos.x[i] + nx * push));
          bpos.y[i] = Math.max(0.05, Math.min(0.95, bpos.y[i] + (ny * push) / blobAspect));
          bpos.x[j] = Math.max(0.05, Math.min(0.95, bpos.x[j] - nx * push));
          bpos.y[j] = Math.max(0.05, Math.min(0.95, bpos.y[j] - (ny * push) / blobAspect));
        }
      }
    }
  }
  for (let k = 0; k < blobCount; k++) {
    let a = 0.16 + 0.1 * Math.sin(tsec * 0.8 + k * 1.3);
    if (beatLive) {
      // Энергия полосы относительно самой громкой в кадре, плюс общая громкость кадра:
      // тихие места гаснут, на ударе баса кружки резко вспыхивают (атака быстрее отпускания),
      // но при громкой музыке не залипают все сразу в максимуме.
      // Каждый шар реагирует на энергию только своей полосы (rel), сжатие даёт шанс и тихим высоким частотам.
      const rawRel = Math.max(0, bandVals[k] || 0) / peak;
      a = blobBandCut(k, rawRel);
      if (k < 3) a = Math.min(1.0, a * (1 + 0.08 * beat));
    }
    bLevels[k] += (a - bLevels[k]) * (beatLive ? (a > bLevels[k] ? 0.55 : 0.14) : 0.07);
    const lvl = Math.max(0, Math.min(1, bLevels[k]));
    // стабильные «случайные» места + очень лёгкое покачивание, чтобы шары не летали по экрану
    // Медленно и случайно блуждает по экрану: своя случайная цель, скорость и пауза.
    if (bpos.wait[k] > 0) { bpos.wait[k] -= blobDt; }
    else {
      const bdx = bpos.tx[k] - bpos.x[k], bdy = bpos.ty[k] - bpos.y[k];
      const bdist = Math.hypot(bdx, bdy);
      if (bdist < 0.012) {
        bpos.x[k] = bpos.tx[k]; bpos.y[k] = bpos.ty[k];
        pickBlobTarget(bpos, k, blobAspect);
        bpos.wait[k] = 1.5 + Math.random() * 4.5;
      } else {
        // Мягко отталкивается от соседей, чтобы не сбиваться в кучу и не идти в одну точку.
        let rx = bdx / bdist, ry = bdy / bdist;
        const avoidR = 0.26;
        for (let j = 0; j < blobCount; j++) {
          if (j === k) continue;
          const ddx = bpos.x[k] - bpos.x[j];
          const ddy = (bpos.y[k] - bpos.y[j]) * blobAspect;
          const d = Math.hypot(ddx, ddy);
          if (d > 0.0001 && d < avoidR) {
            const push = ((avoidR - d) / avoidR) * 2.4;
            rx += ddx / d * push;
            ry += (ddy / d * push) / blobAspect;
          }
        }
        const rl = Math.hypot(rx, ry) || 1;
        const step = Math.min(bdist, bpos.speed[k] * blobDt);
        bpos.x[k] = Math.max(0.05, Math.min(0.95, bpos.x[k] + rx / rl * step));
        bpos.y[k] = Math.max(0.05, Math.min(0.95, bpos.y[k] + ry / rl * step));
      }
    }
    const cx = W * (0.08 + 0.84 * bpos.x[k]) + W * 0.018 * Math.sin(tsec * 0.35 + k * 1.2);
    const cy = H * (0.08 + 0.84 * bpos.y[k]) + H * 0.018 * Math.cos(tsec * 0.29 + k * 1.7);
    const rrBase = W < 640 ? W : Math.max(W, H);
    // Размер разный: низкие (басовые) шары заметно крупнее, высокочастотные меньше; лёгкая индивидуальная вариация.
    const bandSize = (0.72 + 0.64 * Math.pow(1 - k / (blobCount - 1), 0.72)) * (0.88 + 0.24 * Math.abs(Math.sin(k * 2.31 + 0.7)));
    const rr = rrBase * (0.055 + 0.385 * Math.pow(lvl, 0.9)) * bandSize * pulse * 0.7;
    const hueB = ((k * 137.508 + 24 * Math.sin(k * 1.3 + tsec * 0.08) + tsec * 5) % 360 + 360) % 360;
    const al = Math.min(0.62, (0.028 + 0.56 * Math.pow(lvl, 0.85)) * (0.74 + 0.3 * beat));
    const grd = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
    grd.addColorStop(0, 'hsla(' + hueB.toFixed(0) + ', 100%, 58%, ' + al.toFixed(3) + ')');
    grd.addColorStop(0.55, 'hsla(' + hueB.toFixed(0) + ', 100%, 58%, ' + (al * 0.45).toFixed(3) + ')');
    grd.addColorStop(1, 'hsla(' + hueB.toFixed(0) + ', 100%, 58%, 0)');
    ctx.fillStyle = grd;
    ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
  }

  // Спектр (по колонкам) задаёт «дыхание» яркости, а точечное поле — дот-маску поверх пятен.
  for (let i = 0; i < cols; i++) {
    const x = (i + 0.5) * colGap;
    const off = Math.min(1, Math.abs(i - half) / Math.max(1, half));
    let target;
    if (live) {
      const bin = Math.min(stageEq.data.length - 1, Math.round((0.012 + Math.pow(off, 1.5) * 0.62) * stageEq.data.length));
      target = Math.pow(stageEq.data[bin] / 255, 0.9) * 2.1 + 0.18;
    } else {
      target = 0.42 + 0.26 * Math.sin(tsec * 0.9 + off * 6.2) + 0.18 * Math.sin(tsec * 1.7 + i * 0.71) + 0.1 * Math.sin(tsec * 0.5 + i * 0.23);
      target = Math.max(0.2, target);
    }
    levels[i] += (target - levels[i]) * (live ? 0.34 : 0.07);
    const lv = Math.max(0.08, Math.min(1.65, levels[i]));
    const e = Math.min(1.25, lv);
    for (let j = 0; j < rows; j++) {
      const y = (j + 0.5) * gap;
      const u = x / W, v = y / H;
      // пятно: положительная часть суммы синусов, плавно дрейфующая во времени
      const f = (Math.sin(u * 5.7 + v * 3.6 + tsec * 0.2)
        + 0.82 * Math.sin(u * 2.9 - v * 5.4 - tsec * 0.14)
        + 0.56 * Math.sin(u * 9.3 + v * 7.7 + tsec * 0.09)) / 2.1;
      const blob = Math.max(0, f);
      if (blob < 0.06) continue;
      const energy = blob * blob;
      const rad = gap * (0.09 + 0.17 * energy) * (0.7 + 0.3 * Math.min(1, e));
      // оттенок — отдельное случайное поле (цветовые области не совпадают с яркостными)
      const hn = Math.sin(u * 4.7 - v * 2.1 + tsec * 0.16)
        + 0.8 * Math.sin(u * 2.2 + v * 5.9 - tsec * 0.11)
        + 0.5 * Math.sin(u * 8.3 - v * 7.1 + tsec * 0.07);
      const hue = ((200 + hn * 95 + tsec * 10) % 360 + 360) % 360;
      ctx.fillStyle = 'hsl(' + hue.toFixed(0) + ', 100%, 64%)';
      ctx.globalAlpha = Math.min(0.92, (0.22 + 0.72 * energy) * (0.55 + 0.45 * Math.min(1, e)));
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}
function highlightPlayingRows() {
  $$('#view .track-row').forEach((row, idx) => {
    const on = row.dataset.id === P.currentId;
    row.classList.toggle('playing', on);
    const num = row.querySelector('.track-num');
    if (num) { if (on) num.innerHTML = P.playing ? icon('volume', 15) : icon('pause', 13); else num.textContent = String(idx + 1); }
  });
  // при перерисовке списка номера остальных строк восстанавливаются из renderView — но после остановки подсветки обновим весь вид, если нужно
}

async function nextTrack(auto = false) {
  if (!P.queue.length) return;
  const waveHere = () => {
    const t = P.currentId ? trackById(P.currentId) : null;
    return !!(S.wave.active && t && t.wave && t.waveSession === S.wave.sessionId);
  };
  if (waveHere() && P.index >= P.queue.length - 1 && !S.wave.terminated) await waveFetchMore();
  let ni;
  const shuffleHere = P.shuffle && !waveHere();
  if (shuffleHere) {
    if (!Array.isArray(P.history)) P.history = [];
    if (!Array.isArray(P.shuffleFuture)) P.shuffleFuture = [];
    if (P.queue.length > 1 && P.shuffleFuture.length) {
      ni = P.shuffleFuture.pop();
    } else if (P.queue.length > 1) {
      const played = new Set([P.index, ...P.history, ...P.shuffleFuture]);
      const pool = [];
      for (let i = 0; i < P.queue.length; i++) if (!played.has(i)) pool.push(i);
      if (!pool.length) { P.history = []; P.shuffleFuture = []; for (let i = 0; i < P.queue.length; i++) if (i !== P.index) pool.push(i); }
      ni = pool.length ? pool[Math.floor(Math.random() * pool.length)] : P.index;
    } else ni = P.index + 1;
  } else ni = P.index + 1;
  if (ni >= P.queue.length) {
    if (waveHere()) {
      P.playing = false; updatePlayerUI();
      if (!auto) toast(S.wave.terminated ? 'Волна закончилась — нажмите «Новая волна»' : 'Не удалось получить следующие треки волны');
      return;
    }
    if (P.repeat === 'all' || (!auto && P.repeat !== 'off')) ni = 0;
    else if (!auto) ni = 0;
    else { P.playing = false; updatePlayerUI(); return; }
  }
  if (shuffleHere) { if (!Array.isArray(P.history)) P.history = []; P.history.push(P.index); if (P.history.length > 1000) P.history.shift(); }
  P.index = ni;
  loadCurrent(true);
}
function prevTrack() {
  if (!P.queue.length) return;
  if (P.shuffle) {
    if (!Array.isArray(P.shuffleFuture)) P.shuffleFuture = [];
    if (Array.isArray(P.history) && P.history.length) {
      const prev = P.history.pop();
      if (prev >= 0 && prev < P.queue.length) { P.shuffleFuture.push(P.index); P.index = prev; loadCurrent(true); return; }
    }
    try { audio.currentTime = 0; } catch { /* ignore */ }
    return;
  }
  if (audio.currentTime > 3) { audio.currentTime = 0; return; }
  if (S.wave.active && P.index === 0) { audio.currentTime = 0; return; }
  P.index = P.index > 0 ? P.index - 1 : P.queue.length - 1;
  loadCurrent(true);
}
// ============================================================ статистика прослушиваний
const listenState = { id: '', sec: 0, counted: false, pendingSec: 0, pendingCount: false, lastTick: 0, timer: 0 };
function recordListening(id, seconds, countPlay) {
  if (!id) return;
  const listenTrack = trackById(id);
  if (listenTrack && listenTrack.wave) return;
  const sec = Math.max(0, Math.round(Number(seconds) || 0));
  if (!sec && !countPlay) return;
  if (IS_ANDROID) {
    const A = S.android; if (!A.listenStats) A.listenStats = { totalSeconds: 0, byTrack: {} };
    const ls = A.listenStats; if (!ls.byTrack) ls.byTrack = {};
    const rec = ls.byTrack[id] || (ls.byTrack[id] = { playCount: 0, listenedSeconds: 0, lastPlayed: 0 });
    if (countPlay) rec.playCount = (rec.playCount || 0) + 1;
    if (sec > 0) { rec.listenedSeconds = (rec.listenedSeconds || 0) + sec; ls.totalSeconds = (ls.totalSeconds || 0) + sec; }
    rec.lastPlayed = Date.now();
    try { localStorage.setItem('om_listen_stats', JSON.stringify(ls)); } catch { /* ignore */ }
    if (A.serverUrl) { try { androidFetch(`/api/tracks/${encodeURIComponent(id)}/listen`, { method: 'POST', body: { seconds: sec, countPlay: !!countPlay }, timeout: 8000 }).catch(() => {}); } catch { /* ignore */ } }
    return;
  }
  api(`/api/tracks/${encodeURIComponent(id)}/listen`, { method: 'POST', body: { seconds: sec, countPlay: !!countPlay } }).catch(() => {});
}
function listenFlush() {
  const st = listenState; if (!st.id) return;
  const sec = st.pendingSec, cp = st.pendingCount;
  if (sec < 0.5 && !cp) return;
  st.pendingSec = 0; st.pendingCount = false;
  recordListening(st.id, sec, cp);
}
function listenTick() {
  const st = listenState;
  if (!st.id || st.id !== P.currentId) return;
  if (audio.paused || audio.ended) { st.lastTick = Date.now(); return; }
  const now = Date.now(); const dt = Math.max(0, Math.min(2, (now - st.lastTick) / 1000)); st.lastTick = now;
  st.sec += dt; st.pendingSec += dt;
  const tr = trackById(st.id); const dur = Number((tr && tr.duration) || audio.duration || 0);
  const threshold = dur > 0 ? Math.max(5, Math.min(30, dur * 0.5)) : 30;
  if (!st.counted && st.sec >= threshold) { st.counted = true; st.pendingCount = true; }
  if (st.pendingSec >= 10 || st.pendingCount) listenFlush();
}
function listenSwitch(id) {
  if (!id) { listenFlush(); listenState.id = ''; return; }
  if (listenState.id === id) { listenState.lastTick = Date.now(); return; }
  if (listenState.id) listenFlush();
  listenState.id = id; listenState.sec = 0; listenState.counted = false; listenState.pendingSec = 0; listenState.pendingCount = false; listenState.lastTick = Date.now();
  if (!listenState.timer) listenState.timer = setInterval(listenTick, 1000);
}
function fmtListenMinutes(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s >= 3600) return Math.floor(s / 3600) + ' ч ' + Math.round((s % 3600) / 60) + ' мин';
  return Math.round(s / 60) + ' мин';
}
function localStatsPayload() {
  const A = S.android; const ls = (A.listenStats) || { totalSeconds: 0, byTrack: {} }; const by = ls.byTrack || {};
  const tracks = (S.library.tracks || []).map((t) => {
    const r = by[t.id] || {};
    return { ...t, playCount: Number(r.playCount) || 0, listenedSeconds: Number(r.listenedSeconds) || 0, lastPlayed: Number(r.lastPlayed) || 0 };
  });
  const top = tracks.filter((t) => t.playCount > 0)
    .sort((a, b) => b.playCount - a.playCount || b.listenedSeconds - a.listenedSeconds || b.lastPlayed - a.lastPlayed)
    .slice(0, 10);
  return {
    totalSeconds: Math.max(0, Math.round(Number(ls.totalSeconds) || 0)),
    totalMinutes: Math.round((Number(ls.totalSeconds) || 0) / 60),
    totalPlays: tracks.reduce((s, t) => s + t.playCount, 0),
    tracksWithPlays: tracks.filter((t) => t.playCount > 0).length,
    top,
  };
}
async function loadStats() {
  S.statsLoading = true;
  if (IS_ANDROID) {
    const A = S.android; let pc = null;
    if (A.serverUrl) { try { const r = await androidFetch('/api/stats', { timeout: 9000 }); if (r && Array.isArray(r.top)) pc = r; } catch { /* offline — локальная статистика */ } }
    S.statsData = pc ? { ...pc, source: 'pc' } : { ...localStatsPayload(), source: 'phone' };
  } else {
    try { const r = await api('/api/stats', { timeout: 15000 }); S.statsData = { ...r, source: 'pc' }; }
    catch (e) { S.statsData = null; toast('Не удалось загрузить статистику: ' + (e.message || e), 'error'); }
  }
  S.statsLoading = false;
  if (S.view === 'stats') renderView();
}
function viewStats() {
  const sd = S.statsData;
  const head = `<div class="page-head"><div class="ph-text"><div class="kicker">Твоя музыка</div><h1>Статистика</h1><div class="page-sub">${sd && sd.source === 'phone' ? 'Прослушивания на этом телефоне' : (sd && sd.source === 'pc' ? (IS_ANDROID ? 'Данные с компьютера' : 'Прослушивания на компьютере') : 'Прослушивания')}</div></div></div>`;
  if (!sd) return head + `<div class="empty">${icon('stats', 34)}<div class="big">Считаем…</div><div>Загружаем статистику прослушиваний.</div></div>`;
  const top = Array.isArray(sd.top) ? sd.top : [];
  const cards = `<div class="stats-cards">
    <div class="stats-card"><b>${fmtListenMinutes(sd.totalSeconds || 0)}</b><span>всего прослушано</span></div>
    <div class="stats-card"><b>${Number(sd.totalPlays) || 0}</b><span>прослушиваний</span></div>
    <div class="stats-card"><b>${Number(sd.tracksWithPlays) || 0}</b><span>треков слушал</span></div>
  </div>`;
  const rows = top.map((t, i) => {
    const pc = Number(t.playCount) || 0;
    return `<div class="stats-top-row"><span class="stats-rank">${i + 1}</span>${coverHtml(t.cover, 'stats-cover', 48, t.id)}<div class="stats-ti"><b>${esc(t.title)}</b><span>${esc(t.artist || '')}</span></div><div class="stats-nums"><b>${pc} ${plural(pc, 'раз', 'раза', 'раз')}</b><span>${fmtListenMinutes(t.listenedSeconds || 0)}</span></div></div>`;
  }).join('');
  return head + cards + `<div class="section"><div class="section-head"><h2>Топ-10 часто прослушиваемых</h2></div>${top.length ? `<div class="stats-top">${rows}</div>` : `<div class="empty">${icon('stats', 34)}<div class="big">Пока нет статистики</div><div>Послушай музыку — треки появятся здесь. Прослушивание засчитывается после 30 секунд (или половины короткого трека).</div></div>`}</div>`;
}
function onEnded() {
  listenFlush(); listenState.id = '';
  setTimeout(() => { updateAndroidPlaybackService(); scheduleAndroidMediaUpdate(); }, 350);
  // Bullet!: музыка кончилась — раунд встаёт на паузу до нажатия «Следующий раунд»
  if (S.view === 'game' && S.gameTab === 'bullet' && (S.bullet.phase === 'prelude' || S.bullet.phase === 'running' || S.bullet.phase === 'ending')) {
    S.bullet.phase = 'ready';
    try { audio.pause(); } catch { /* ignore */ }
    updateBulletUI();
    return;
  }
  const curT = P.currentId ? trackById(P.currentId) : null;
  // «Повтор одного» должен проверяться раньше ветки волны: иначе трек из «Моей волны»
  // всегда финализировался и уходил в nextTrack, игнорируя включённый repeat-one.
  if (P.repeat === 'one') { restartCurrentTrackForRepeat(); return; }
  if (curT && curT.wave) {
    waveFinalizeTrack(curT, 'finished');
    nextTrack(true).catch(() => {});
    return;
  }
  nextTrack(true);
}
/** Повтор текущего трека (в том числе трека «Моей волны») без перехода к следующему. */
function restartCurrentTrackForRepeat() {
  try { audio.currentTime = 0; } catch { /* ignore */ }
  const pr = audio.play();
  if (pr && typeof pr.catch === 'function') {
    pr.catch((e) => {
      if (IS_ANDROID) { try { logAndroidError('media', 'repeat-one: ' + (e && e.message ? e.message : e), { trackId: P.currentId }); } catch { /* ignore */ } }
      // Если стрим не дал перемотаться — перезагружаем тот же источник.
      try { if (P.currentId) { audio.dataset.src = ''; loadCurrent(true); } } catch { /* ignore */ }
    });
  }
}
function setVolume(v) {
  S.volume = Math.max(0, Math.min(100, Math.round(v)));
  audio.volume = S.volume / 100;
  if (S.volume > 0) audio.muted = false;
  try { localStorage.setItem('om_volume', String(S.volume)); } catch { /* ignore */ }
  updatePlayerUI();
}

function renderQueue() {
  const q = getQueueTracks();
  $('#queueCount').textContent = q.length ? `${q.length} ${plural(q.length, 'трек', 'трека', 'треков')}` : '';
  $('#queueList').innerHTML = q.length ? q.map((t, i) => `<button class="queue-item ${i === P.index ? 'current' : ''}" data-action="play-queue" data-index="${i}" type="button">${coverHtml(t.cover, '', 36, t.id)}<div class="q-texts"><div class="q-title">${esc(t.title)}</div><div class="q-artist">${esc(t.artist)}</div></div><div class="q-num">${i === P.index && P.playing ? '▶' : fmtTime(t.duration)}</div></button>`).join('') : `<div class="empty" style="padding:22px 12px;font-size:13px">Очередь пуста. Включите любой трек — здесь появится список воспроизведения.</div>`;
}

// ============================================================ действия
async function refreshState(opts = {}) {
  if (IS_ANDROID) return;
  try {
    const st = await api('/api/state');
    const wasScanning = S.state?.scanning;
    S.state = st;
    if (Array.isArray(st.autoDownloads)) S.autoDownloads = st.autoDownloads;
    renderUpdateNotice();
    if (st.pinSet !== undefined) { /* noop */ }
    const active = st.downloads?.active || 0;
    renderNav(); renderSideSync(); renderTopbar();
    if (wasScanning && !st.scanning) { await refreshLibrary(); }
    if (S.view === 'sync') { /* адрес мог смениться */ if (!document.hidden) renderView(); }
    if (S.view === 'settings') {
      const line = $('#scanLine');
      if (line) line.innerHTML = st.scanning ? '<span class="spinner"></span> Идёт сканирование…' : (st.lastScanAt ? 'Последнее сканирование: ' + esc(fmtDate(st.lastScanAt)) : '');
    }
  } catch { /* сервер мог быть ещё не готов */ }
}

async function refreshLibrary(opts = {}) {
  if (IS_ANDROID) return;
  try {
    const lib = await api('/api/library');
    S.library = lib;
    rebuildTrackMap();
    S.draftRoots = S.draftRoots; // не трогаем черновик
    if (opts.rerender !== false) renderAll(); else { renderNav(); renderSidePlaylistsSafe(); }
  } catch (e) { console.error(e); }
}
function renderSidePlaylistsSafe() { renderNav(); renderSideSync(); }

async function refreshYandexStatus() {
  if (IS_ANDROID) return;
  try { S.yandexStatus = await api('/api/yandex/status'); } catch { S.yandexStatus = { connected: false, error: 'не удалось проверить' }; }
  if (S.view === 'settings') renderView();
  if (S.state) S.state.yandexConnected = !!S.yandexStatus?.connected;
  renderTopbar();
}

async function toggleFavorite(id) {
  const t = trackById(id);
  if (!t) return;
  if (t.wave) {
    if (!S.wave.active || t.waveSession !== S.wave.sessionId) { toast('Волна не активна — включите «Мою волну»'); return; }
    waveReact(t.id, 'like');
    return;
  }
  const newVal = !t.favorite;
  if (IS_ANDROID) {
    t.favorite = newVal;
    if (S.android.manifest) { const mt = S.android.manifest.tracks.find((x) => x.id === id); if (mt) mt.favorite = newVal; try { localStorage.setItem('om_manifest', JSON.stringify(S.android.manifest)); } catch { /* ignore */ } }
  } else {
    try { const r = await api(`/api/tracks/${id}/favorite`, { method: 'POST', body: { value: newVal } }); t.favorite = r.track.favorite; } catch (e) { toast(e.message, 'error'); return; }
  }
  if (S.view === 'tracks' || S.view === 'favorites' || S.view === 'playlist' || S.view === 'artist' || S.view === 'album') {
    const row = $(`.track-row[data-id="${id}"]`);
    if (row) { row.classList.toggle('is-fav', newVal); const b = row.querySelector('.fav-btn'); if (b) { b.classList.toggle('on', newVal); b.title = newVal ? 'Убрать из избранного' : 'В избранное'; b.innerHTML = icon(newVal ? 'heartFilled' : 'heart', 17); } }
    if (S.view === 'favorites') renderView();
  }
  updatePlayerUI();
  if (S.view === 'artists' || S.view === 'albums') renderView();
}

function openTrackMenu(id, playlistId) {
  const t = trackById(id);
  if (!t) return;
  S.modal = { type: 'track-menu', id, playlistId };
  const pls = S.library.playlists || [];
  openModal(`<h3>${esc(t.title)}</h3><div class="muted" style="font-size:12.5px;margin-top:-6px">${esc(t.artist)}${t.album ? ' · ' + esc(t.album) : ''}</div>
    <div class="menu-sep"></div>
    <div class="menu-label">Добавить в плейлист</div>
    <div class="menu-list">${pls.map((p) => `<button class="menu-item" data-action="add-to-playlist" data-id="${esc(p.id)}" data-track="${esc(id)}" type="button">${icon('list', 16)}${esc(p.name)}</button>`).join('') || '<div class="muted" style="padding:4px 12px;font-size:13px">Плейлистов пока нет</div>'}
      <button class="menu-item" data-action="new-playlist" data-track="${esc(id)}" type="button">${icon('plus', 16)}Новый плейлист…</button></div>
    ${playlistId ? `<div class="menu-sep"></div><button class="menu-item" data-action="remove-from-playlist" data-id="${esc(playlistId)}" data-track="${esc(id)}" type="button">${icon('trash', 16)}Убрать из этого плейлиста</button>` : ''}
    <div class="menu-sep"></div><div class="menu-label">Трек</div>
    <button class="menu-item" data-action="edit-track" data-id="${esc(id)}" type="button">${icon('edit', 16)}Название и иконка…</button>
    <button class="menu-item" data-action="trim-track" data-id="${esc(id)}" type="button">${icon('edit', 16)}Обрезать трек…</button><button class="menu-item" data-action="delete-track" data-id="${esc(id)}" type="button">${icon('trash', 16)}Удалить трек</button>
    ${t.sourceUrl ? `<div class="menu-sep"></div><button class="menu-item" data-action="open-url" data-url="${esc(t.sourceUrl)}" type="button">${icon('external', 16)}Открыть источник</button>` : ''}
    <div class="modal-actions"><button class="ghost-btn small-btn" data-action="modal-close" type="button">Закрыть</button></div>`);
}

function openTrackEditModal(id) {
  const t = trackById(id); if (!t) return;
  S.modal = { type: 'edit-track', id };
  openModal(`<h3>${icon('edit', 18)} Название и иконка трека</h3><div class="field"><label for="editTrackTitle">Название</label><input class="input" id="editTrackTitle" value="${esc(t.rawTitle || t.title)}" maxlength="200" autocomplete="off"></div><div class="field"><label for="editTrackIcon">Иконка (эмодзи, можно оставить пустой)</label><input class="input" id="editTrackIcon" value="${esc(t.icon || '')}" maxlength="8" placeholder="🎵" autocomplete="off"></div><div class="modal-actions"><button class="ghost-btn small-btn" data-action="modal-close" type="button">Отмена</button><button class="primary-btn small-btn" data-action="edit-track-submit" data-id="${esc(id)}" type="button">Сохранить</button></div>`);
  setTimeout(() => { const inp = document.getElementById('editTrackTitle'); if (inp) { inp.focus(); try { inp.select(); } catch { /* ignore */ } } }, 60);
}

function openTrackTrimModal(id) {
  const t = trackById(id); if (!t) return;
  S.modal = { type: 'trim-track', id };
  const dur = Number(t.duration) || 0;
  openModal(`<h3>${icon('edit', 18)} Обрезка трека</h3><div class="hint" style="margin-top:0">Файл не изменяется: начало и конец сохраняются как настройки, обрезку можно сбросить в любой момент. Длительность: ${fmtTime(dur)}.</div><div class="field"><label for="trimStartInput">Начало, секунд</label><input class="input" id="trimStartInput" type="number" min="0" step="0.1" value="${Number(t.trimStart) || 0}" inputmode="decimal"></div><div class="field"><label for="trimEndInput">Конец, секунд (0 — до конца трека)</label><input class="input" id="trimEndInput" type="number" min="0" step="0.1" value="${Number(t.trimEnd) || 0}" inputmode="decimal"></div><div class="modal-actions"><button class="ghost-btn small-btn" data-action="trim-track-reset" data-id="${esc(id)}" type="button">Сбросить обрезку</button><button class="ghost-btn small-btn" data-action="modal-close" type="button">Отмена</button><button class="primary-btn small-btn" data-action="trim-track-save" data-id="${esc(id)}" type="button">Сохранить</button></div>`);
}

function openTrackDeleteModal(id) {
  const t = trackById(id); if (!t) return;
  S.modal = { type: 'delete-track', id };
  openModal(`<h3>${icon('trash', 18)} Удалить трек?</h3><div class="hint" style="margin-top:0">«${esc(t.title)}» будет убран из медиатеки и всех плейлистов, а файл перемещён в корзину Spectra Music. Отменить удаление можно, вернув файл из папки trash.</div><div class="modal-actions"><button class="ghost-btn small-btn" data-action="modal-close" type="button">Отмена</button><button class="primary-btn small-btn" data-action="delete-track-confirm" data-id="${esc(id)}" type="button">${icon('trash', 16)}Удалить</button></div>`);
}

function openNewPlaylistModal(trackId) {
  S.modal = { type: 'new-playlist', trackId };
  openModal(`<h3>Новый плейлист</h3><input class="input" id="newPlaylistName" placeholder="Название плейлиста" maxlength="80" autocomplete="off"><div class="modal-actions"><button class="ghost-btn small-btn" data-action="modal-close" type="button">Отмена</button><button class="primary-btn small-btn" data-action="create-playlist" type="button">${trackId ? 'Создать и добавить' : 'Создать'}</button></div>`);
}
async function createPlaylist(name, trackId) {
  const n = String(name || '').trim();
  if (!n) { toast('Введите название плейлиста', 'error'); return; }
  try {
    if (IS_ANDROID) {
      // на телефоне плейлисты живут в локальной копии манифеста
      if (!S.android.manifest) throw new Error('Сначала синхронизируйтесь с компьютером');
      const pl = { id: 'local' + Math.random().toString(16).slice(2, 12), name: n, createdAt: Date.now(), trackIds: trackId ? [trackId] : [] };
      S.android.manifest.playlists = [...(S.android.manifest.playlists || []), pl];
      S.library.playlists = S.android.manifest.playlists;
      localStorage.setItem('om_manifest', JSON.stringify(S.android.manifest));
      closeModal(); renderAll(); toast('Плейлист создан на телефоне', 'ok');
      return;
    }
    const r = await api('/api/playlists', { method: 'POST', body: { name: n } });
    if (trackId) await api(`/api/playlists/${r.playlist.id}/tracks`, { method: 'POST', body: { trackId } });
    await refreshLibrary();
    closeModal();
    toast('Плейлист создан', 'ok');
  } catch (e) { toast(e.message || 'Не удалось создать плейлист', 'error'); }
}
async function addToPlaylist(playlistId, trackId) {
  try {
    await api(`/api/playlists/${playlistId}/tracks`, { method: 'POST', body: { trackId } });
    closeModal();
    await refreshLibrary();
    toast('Добавлено в плейлист', 'ok');
  } catch (e) { toast(e.message, 'error'); }
}
async function removeFromPlaylist(playlistId, trackId) {
  try {
    await api(`/api/playlists/${playlistId}/tracks/${trackId}`, { method: 'DELETE' });
    closeModal();
    await refreshLibrary();
    toast('Убрано из плейлиста');
  } catch (e) { toast(e.message, 'error'); }
}

async function saveSettings(patch) {
  try {
    const st = await api('/api/settings', { method: 'POST', body: patch });
    S.state = st;
    if (patch.roots) { S.draftRoots = [...st.roots]; S.scanInfo = null; }
    if (S.view === 'settings') await refreshYandexStatus();
    renderNav(); renderSideSync(); renderTopbar();
    return st;
  } catch (e) { toast(e.message || 'Не удалось сохранить', 'error'); return null; }
}

function openDeviceLogin() {
  api('/api/yandex/device/start', { method: 'POST', body: {} }).then((d) => {
    S.device = { ...d, expiresAt: Date.now() + d.expiresIn * 1000 };
    startDevicePolling();
    if (S.view === 'settings') renderView();
  }).catch((e) => toast(e.message || 'Не удалось начать вход', 'error'));
}
function startDevicePolling() {
  clearInterval(S.deviceTimer);
  S.deviceTimer = setInterval(async () => {
    if (!S.device) { clearInterval(S.deviceTimer); return; }
    if (Date.now() > S.device.expiresAt) { clearInterval(S.deviceTimer); S.device = null; toast('Код входа истёк — попробуйте снова', 'error'); if (S.view === 'settings') renderView(); return; }
    try {
      const r = await api('/api/yandex/device/poll', { method: 'POST', body: { deviceCode: S.device.deviceCode } });
      if (r.connected) {
        clearInterval(S.deviceTimer); S.device = null; S.yandexStatus = r;
        if (S.state) S.state.yandexConnected = true;
        toast('Яндекс Музыка подключена: ' + (r.login || 'аккаунт Яндекса'), 'ok');
        if (S.view === 'settings' || S.view === 'downloads') renderView();
        renderTopbar();
      }
    } catch (e) {
      clearInterval(S.deviceTimer); S.device = null; toast(e.message || 'Ошибка входа', 'error'); if (S.view === 'settings') renderView();
    }
  }, 3000);
}

// ---------- YouTube / Яндекс запросы ----------
async function ytSearch() {
  const q = ($('#ytQuery')?.value ?? S.ytQuery).trim();
  S.ytQuery = q;
  if (!q) { toast('Введите запрос'); return; }
  S.ytBusy = true; renderView();
  try { const r = await api('/api/search/youtube?q=' + encodeURIComponent(q), { timeout: 90000 }); S.ytResults = r.results || []; }
  catch (e) { S.ytResults = []; toast(e.message || 'Поиск YouTube не удался', 'error'); }
  finally { S.ytBusy = false; if (S.view === 'downloads') renderView(); }
}
async function yxSearch() {
  const q = ($('#yxQuery')?.value ?? S.yxQuery).trim();
  S.yxQuery = q;
  if (!q) { toast('Введите запрос'); return; }
  S.yxBusy = true; renderView();
  try { const r = await api('/api/search/yandex?q=' + encodeURIComponent(q), { timeout: 45000 }); S.yxResults = r.results || []; }
  catch (e) { S.yxResults = []; toast(e.message || 'Поиск не удался', 'error'); if (e.code === 'NO_TOKEN') { S.state && (S.state.yandexConnected = false); refreshYandexStatus(); } }
  finally { S.yxBusy = false; if (S.view === 'downloads') renderView(); }
}
async function addDownload(body, okMsg) {
  try {
    const r = await api('/api/downloads', { method: 'POST', body, timeout: 60000 });
    if (r.message || okMsg) toast(r.message || okMsg, 'ok');
    if (r.playlist || r.likes) await refreshLibrary(); // сразу показать созданный плейлист / новые лайки
    pollDownloads();
  }
  catch (e) { toast(e.message || 'Не удалось поставить загрузку', 'error'); if (e.code === 'NO_TOKEN') refreshYandexStatus(); }
}
async function pollDownloads() {
  if (IS_ANDROID) return;
  try {
    const d = await api('/api/downloads');
    const prev = new Map(S.jobs.map((j) => [j.id, j.status]));
    S.jobs = d.jobs || [];
    S.dlStats = d.stats || null;
    updateYandexImportBox();
    let newlyDone = 0;
    for (const j of S.jobs) { if (j.status === 'done' && prev.has(j.id) && prev.get(j.id) !== 'done') newlyDone++; }
    if (newlyDone) {
      toast(newlyDone === 1 ? 'Трек скачан и добавлен в библиотеку' : `Загрузки завершены: ${newlyDone}`, 'ok');
      if (S.view === 'downloads') await refreshLibrary({ rerender: false }); else await refreshLibrary();
    }
    if (S.view === 'downloads') renderJobsList();
    renderNav();
  } catch { /* ignore */ }
}

// ---------- Android: локальная библиотека, синхронизация, обнаружение ----------
function rebuildAndroidLibrary() {
  const A = S.android;
  const m = A.manifest;
  const local = A.local && A.local.tracks ? A.local.tracks : {};
  const tracks = (m?.tracks || []).filter((t) => local[t.id]).map((t) => ({ ...t }));
  const have = new Set(tracks.map((t) => t.id));
  for (const t of waveDownloadedTracks()) { if (!have.has(t.id)) { tracks.push(t); have.add(t.id); } }
  S.library = { tracks, playlists: m?.playlists || [], generatedAt: m?.generatedAt || 0 };
  rebuildTrackMap();
}
function loadAndroidLocal() {
  try { const raw = NATIVE.getLocalFiles(); const obj = JSON.parse(raw || '{}'); S.android.local = { tracks: obj.tracks || {}, covers: obj.covers || {}, sizes: obj.sizes || {} }; } catch { S.android.local = { tracks: {}, covers: {}, sizes: {} }; }
  try { const m = JSON.parse(localStorage.getItem('om_manifest') || 'null'); S.android.manifest = m && Array.isArray(m.tracks) ? m : null; } catch { S.android.manifest = null; }
  try { const l = JSON.parse(localStorage.getItem('om_android_errorlog') || '[]'); S.android.errorLog = Array.isArray(l) ? l : []; } catch { S.android.errorLog = []; }
  try { const ls = JSON.parse(localStorage.getItem('om_listen_stats') || 'null'); S.android.listenStats = ls && typeof ls === 'object' ? { totalSeconds: Number(ls.totalSeconds) || 0, byTrack: ls.byTrack && typeof ls.byTrack === 'object' ? ls.byTrack : {} } : { totalSeconds: 0, byTrack: {} }; } catch { S.android.listenStats = { totalSeconds: 0, byTrack: {} }; }
  loadWaveDownloads();
  rebuildAndroidLibrary();
}
/** Сообщает Android-оболочке, что музыка играет (foreground-сервис + wake lock, чтобы не засыпала в фоне). */
function updateAndroidPlaybackService() {
  if (!IS_ANDROID) return;
  // сервис держим, пока загружен трек (включая паузу) — так медиа-плашка остаётся с кнопкой «Играть»
  try { if (NATIVE && typeof NATIVE.setPlaybackState === 'function') NATIVE.setPlaybackState(!!P.currentId && !!audio.getAttribute('src')); } catch { /* ignore */ }
  // Не ждём setTimeout: в фоне WebView таймеры могут троттлиться, а плашка/Bluetooth должны обновиться сразу.
  try { pushAndroidMediaInfo(); } catch { /* ignore */ }
  scheduleAndroidMediaUpdate();
}
let androidMediaTimer = 0;
function scheduleAndroidMediaUpdate() {
  if (!IS_ANDROID) return;
  clearTimeout(androidMediaTimer);
  androidMediaTimer = setTimeout(pushAndroidMediaInfo, 180);
}
/** Передаёт в Java метаданные для MediaSession (обложка, название, исполнитель, длина, позиция, play/pause). */
function pushAndroidMediaInfo() {
  if (!IS_ANDROID || !NATIVE || typeof NATIVE.updateMediaInfo !== 'function') return;
  try {
    const t = P.currentId ? trackById(P.currentId) : null;
    const dur = (isFinite(audio.duration) && audio.duration > 0) ? audio.duration : (t && t.duration ? t.duration : 0);
    NATIVE.updateMediaInfo(JSON.stringify({
      id: P.currentId || '', title: t ? t.title : '', artist: t ? t.artist : '', album: t ? (t.album || '') : '',
      cover: t && t.cover ? t.cover : '', duration: Number(dur || 0), position: Number(audio.currentTime || 0),
      playing: !audio.paused && !!P.currentId,
      repeat: P.repeat || 'off', favorite: t ? (t.wave ? !!t.waveLiked : !!t.favorite) : false,
    }));
  } catch { /* ignore */ }
}
/** Журнал ошибок Android-клиента для отчёта на ПК (последние 60 записей, переживает перезапуск приложения). */
function logAndroidError(kind, message, extra) {
  try {
    if (!S.android) return;
    if (!Array.isArray(S.android.errorLog)) S.android.errorLog = [];
    const rec = { t: new Date().toISOString(), kind, message: String(message || '').slice(0, 1000) };
    if (extra && typeof extra === 'object') { for (const k of Object.keys(extra)) { if (extra[k] !== undefined && extra[k] !== null && extra[k] !== '') rec[k] = extra[k]; } }
    S.android.errorLog.push(rec);
    if (S.android.errorLog.length > 60) S.android.errorLog.splice(0, S.android.errorLog.length - 60);
    try { localStorage.setItem('om_android_errorlog', JSON.stringify(S.android.errorLog)); } catch { /* ignore */ }
  } catch { /* ignore */ }
}

const nativeWait = new Map();
const nativeCoverWait = new Map();
window.__omNative = {
  onDownload(json) {
    let ev; try { ev = typeof json === 'string' ? JSON.parse(json) : json; } catch { return; }
    if (!ev || !ev.id) return;
    if (ev.status === 'progress') {
      if (S.android.sync.active) { S.android.sync.currentProgress = Number(ev.progress) || 0; updateSyncProgressUI(); }
      const dl = (S.waveDownloads.items || []).find((x) => x.localId === ev.id);
      if (dl && dl.status === 'downloading') { dl.progress = Number(ev.progress) || 0; updateWaveDownloadsDom(); }
      return;
    }
    const w = nativeWait.get(ev.id);
    if (!w) return;
    nativeWait.delete(ev.id);
    if (ev.status === 'done') w.resolve(ev); else w.reject(new Error(ev.error || 'Ошибка загрузки файла'));
  },
  onCover(json) {
    let ev; try { ev = typeof json === 'string' ? JSON.parse(json) : json; } catch { return; }
    if (!ev || !ev.key) return;
    const w = nativeCoverWait.get(ev.key);
    if (w) { nativeCoverWait.delete(ev.key); clearTimeout(w.timer); w.resolve(!!ev.ok); }
  },
  onDiscovered(json) {
    let list = []; try { list = typeof json === 'string' ? JSON.parse(json) : json; } catch { return; }
    if (!Array.isArray(list)) list = [];
    S.android.discovered = list.map((s) => ({ name: s.name || 'Spectra Music', address: s.address, port: s.port, url: `http://${s.address}:${s.port}` }));
    S.android.discovering = false;
    if (!S.android.discovered.length) toast('Сервер не найден. Проверьте, что телефон и компьютер в одной Wi-Fi сети, и Spectra Music открыт на компьютере.');
    if (S.view === 'sync' || S.view === 'settings') renderView();
  },
  onCameraPermission(json) {
    let ev; try { ev = typeof json === 'string' ? JSON.parse(json) : json; } catch { ev = {}; }
    if (typeof S.cameraPermResolve === 'function') S.cameraPermResolve(!!(ev && ev.granted));
  },
  /** Команды с медиа-плашки Android / экрана блокировки: play, pause, next, prev, seek:<мс>. */
  onTvPairing(json) {
    let ev; try { ev = typeof json === 'string' ? JSON.parse(json) : json; } catch { return; }
    if (!ev || !ev.url) return;
    S.android.serverUrl = String(ev.url).replace(/\/+$/, '');
    S.android.pin = /^\d{4,8}$/.test(String(ev.pin || '')) ? String(ev.pin) : '';
    try { localStorage.setItem('om_server', S.android.serverUrl); localStorage.setItem('om_pin', S.android.pin); } catch { /* ignore */ }
    const si = document.getElementById('serverUrlInput'); if (si) si.value = S.android.serverUrl;
    const pi = document.getElementById('syncPinInput'); if (pi) pi.value = S.android.pin;
    closeModal();
    toast('Телевизор подключён к компьютеру', 'ok');
    refreshAndroidApkInfo();
    startSync();
  },
  onMediaCommand(cmd) {
    try {
      const c = typeof cmd === 'string' ? cmd : '';
      if (c === 'play') {
        if (!audio.src && P.currentId) loadCurrent(true);
        else if (audio.src) audio.play().catch((e) => logAndroidError('media', 'play: ' + (e && e.message ? e.message : e), { trackId: P.currentId }));
      }
      else if (c === 'pause') audio.pause();
      else if (c === 'next') nextTrack(true);
      else if (c === 'prev') prevTrack();
      else if (c === 'repeat') { P.repeat = P.repeat === 'off' ? 'all' : P.repeat === 'all' ? 'one' : 'off'; updatePlayerUI(); toast(P.repeat === 'one' ? 'Повтор: один трек' : P.repeat === 'all' ? 'Повтор: все' : 'Повтор: выкл'); }
      else if (c === 'like') { if (P.currentId) { Promise.resolve(toggleFavorite(P.currentId)).then(() => { try { pushAndroidMediaInfo(); } catch { /* ignore */ } scheduleAndroidMediaUpdate(); }).catch(() => {}); } }
      else if (c.indexOf('seek:') === 0) { const ms = Number(c.slice(5)); if (isFinite(ms)) audio.currentTime = Math.max(0, ms / 1000); }
      else if (c.indexOf('btlog:') === 0) { logAndroidError('bt', c.slice(6)); }
    } catch { /* ignore */ }
    try { pushAndroidMediaInfo(); } catch { /* ignore */ }
    scheduleAndroidMediaUpdate();
  },
  onUpdate(json) {
    let ev; try { ev = typeof json === 'string' ? JSON.parse(json) : json; } catch { return; }
    if (!ev) return;
    const prev = S.android.update || { status: '', progress: 0, error: '' };
    const pctNew = Math.floor((Number(ev.progress) || 0) * 100);
    const pctOld = Math.floor((Number(prev.progress) || 0) * 100);
    S.android.update = { status: ev.status || '', progress: Number(ev.progress) || 0, error: ev.error || '' };
    if (ev.status === 'error') { logAndroidError('update', ev.error || 'ошибка обновления APK', { status: ev.status }); toast('Не удалось обновить приложение: ' + (ev.error || 'ошибка'), 'error'); }
    if (S.view === 'sync' && (ev.status !== prev.status || pctNew !== pctOld)) renderView();
    if (IS_ANDROID) { try { renderUpdateNotice(); } catch { /* ignore */ } if (S.view === 'settings' && (ev.status !== prev.status || pctNew !== pctOld)) renderView(); }
  },
};

/** Спрашивает у компьютера, какой APK он готов отдать для обновления (/api/ping -> apk). */
let apkInfoBusy = false;
async function refreshAndroidApkInfo() {
  if (!IS_ANDROID || apkInfoBusy) return;
  if (!S.android.serverUrl) { S.android.apkInfo = null; return; }
  apkInfoBusy = true;
  try {
    const ping = await androidFetch('/api/ping', { timeout: 8000 });
    S.android.apkInfo = ping && ping.apk ? ping.apk : null;
  } catch { /* оставляем прошлое значение */ }
  finally { apkInfoBusy = false; }
  if (S.view === 'sync') renderView();
}

/** Просит нативный мост скачать APK с компьютера и открыть системный установщик. */
function downloadApkUpdate() {
  if (!IS_ANDROID || !S.android.apkInfo) return;
  const base = (S.android.serverUrl || '').replace(/\/+$/, '');
  if (!base) { toast('Сначала укажи компьютер в сети'); return; }
  S.android.update = { status: 'downloading', progress: 0, error: '' };
  if (S.view === 'sync') renderView();
  try {
    const ok = NATIVE.installUpdate(base + '/api/apk', S.android.pin || '', S.android.apkInfo.sha256 || '');
    if (!ok) throw new Error('Не удалось запустить загрузку');
  } catch (e) {
    S.android.update = { status: 'error', progress: 0, error: e && e.message ? e.message : 'ошибка' };
    if (S.view === 'sync') renderView();
    toast('Не удалось запустить обновление', 'error');
  }
}

function nativeDownloadTrack(id, url, ext) {
  return new Promise((resolve, reject) => {
    nativeWait.set(id, { resolve, reject });
    try {
      const ok = NATIVE.downloadTrack(id, url, ext || 'mp3', S.android.pin || '');
      if (!ok) { nativeWait.delete(id); reject(new Error('Не удалось начать загрузку')); }
    } catch (e) { nativeWait.delete(id); reject(new Error(String(e && e.message || e))); }
  });
}
function nativeDownloadCover(key, url) {
  return new Promise((resolve) => {
    const entry = { resolve, timer: null };
    entry.timer = setTimeout(() => { nativeCoverWait.delete(key); resolve(false); }, 15000);
    nativeCoverWait.set(key, entry);
    try { NATIVE.downloadCover(key, url, S.android.pin || ''); }
    catch { clearTimeout(entry.timer); nativeCoverWait.delete(key); resolve(false); }
  });
}

function updateSyncProgressUI() {
  if (!IS_ANDROID) return;
  const sy = S.android.sync;
  const doneEl = document.getElementById('syncDone');
  if (!doneEl) return;
  const total = sy.total || 0;
  const pct = sy.phase === 'done' ? 100 : (total ? Math.round(((sy.done + (sy.currentProgress || 0) * 0.0) / total) * 100) : 0);
  doneEl.textContent = `${sy.done} из ${sy.total} ${plural(sy.total || 0, 'трек', 'трека', 'треков')}`;
  const pctEl = document.getElementById('syncPct'); if (pctEl) pctEl.textContent = sy.phase === 'manifest' ? 'получаем список…' : pct + '%';
  const fill = document.getElementById('syncFill'); if (fill) fill.style.width = pct + '%';
  const cur = document.getElementById('syncCurrent'); if (cur) cur.textContent = sy.phase === 'error' ? sy.error : (sy.current || (sy.phase === 'done' ? 'Готово! Все треки на телефоне.' : ''));
}

/** Автолечение: трек не читается/не найден — перекачиваем его с компьютера и пробуем снова. */
let repairInFlight = null;
let androidBlobUrl = null, androidBlobFor = null, androidBlobInFlight = null;
let androidLastGood = { id: '', src: '', time: 0 };
function revokeAndroidBlob() {
  if (androidBlobUrl) { try { URL.revokeObjectURL(androidBlobUrl); } catch { /* ignore */ } }
  androidBlobUrl = null; androidBlobFor = null;
}
/** Keep the last real playback second, independent of audio.currentTime (an error event may reset it to 0). */
function rememberAndroidPosition() {
  if (!IS_ANDROID) return;
  const id = currentAudioTrackId() || P.currentId; if (!id) return;
  if (!audio.getAttribute('src') || audio.error) return;
  const tm = Number(audio.currentTime) || 0; if (!(tm > 0.05)) return;
  const src = audio.dataset.src || ''; if (!src) return;
  androidLastGood = { id, src, time: tm };
}
/** Запасной путь для WebView: читаем локальный файл целиком через fetch и играем из Blob.
 *  Обходит ошибки media-пайплайна с локальным источником (moov в конце MP4 / Range). */
async function androidBlobFallback(id) {
  if (!IS_ANDROID || !id || androidBlobInFlight === id) return;
  const t = trackById(id) || ((S.android.manifest && S.android.manifest.tracks) || []).find((x) => x.id === id);
  if (!t) return;
  // Capture the last good position BEFORE awaiting the network read: the failed <audio> element may already have reset currentTime to 0.
  const fallbackSrc = trackSrc(t);
  const sameSrcAtError = audio.dataset.src === fallbackSrc && !!audio.getAttribute('src');
  const lastGood = (androidLastGood.id === id && (!androidLastGood.src || androidLastGood.src === fallbackSrc)) ? Math.max(0, androidLastGood.time) : 0;
  const startAt = sameSrcAtError ? Math.max(Number(audio.currentTime) || 0, lastGood) : 0;
  androidBlobInFlight = id;
  try {
    const r = await fetch(trackSrc(t), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const buf = await r.arrayBuffer();
    if (!buf.byteLength) throw new Error('пустой файл');
    if (currentAudioTrackId() !== id) return;
    // If this is recovery of a track that was already playing, continue from the same second.
    // On first load (no matching src yet) we start from the beginning and autoplay.
    const sameSrc = audio.dataset.src === trackSrc(t) && !!audio.getAttribute('src');
    const resumeAt = sameSrc ? Math.max(startAt, Number(audio.currentTime) || 0) : 0;
    // Resume recovery playback even if the error already flipped paused/P.playing to false.
    const resumePlay = true;
    if (androidBlobUrl) { try { URL.revokeObjectURL(androidBlobUrl); } catch { /* ignore */ } }
    const ext = String(t.ext || '').toLowerCase();
    androidBlobUrl = URL.createObjectURL(new Blob([buf], { type: ext === 'mp3' ? 'audio/mpeg' : 'audio/mp4' }));
    androidBlobFor = id;
    audio.dataset.src = trackSrc(t);
    const applyBlob = () => {
      if (currentAudioTrackId() !== id) return;
      try {
        if (resumeAt > 0) {
          const dur = Number(audio.duration);
          audio.currentTime = Number.isFinite(dur) && dur > 0 ? Math.min(resumeAt, Math.max(0, dur - 0.15)) : resumeAt;
        }
      } catch { /* ignore */ }
      androidLastGood = { id, src: fallbackSrc, time: resumeAt };
      if (resumePlay) audio.play().catch(() => { /* ошибка придёт в error */ });
    };
    // IMPORTANT: never seek on the failed source before load(). Apply the saved position
    // only after the new Blob source has metadata; otherwise load() resets it back to 0.
    audio.addEventListener('loadedmetadata', applyBlob, { once: true });
    audio.dataset.src = trackSrc(t);
    audio.src = androidBlobUrl;
    audio.load();
    logAndroidError('blob', 'играем через blob (' + buf.byteLength + ' байт)', { trackId: id, title: t.title });
    try {
      const lg = S.android.errorLog || [];
      for (let i = lg.length - 1; i >= 0; i--) {
        if (lg[i].trackId === id && lg[i].kind === 'audio' && !lg[i].recovered) { lg[i].recovered = 'blob'; break; }
      }
      localStorage.setItem('om_android_errorlog', JSON.stringify(lg));
    } catch { /* ignore */ }
  } catch (e) {
    logAndroidError('blob', 'ошибка blob: ' + (e && e.message ? e.message : e), { trackId: id });
    if (currentAudioTrackId() === id && S.android.repairTried !== id) repairAndroidTrack(id);
  } finally {
    if (androidBlobInFlight === id) androidBlobInFlight = null;
  }
}
async function repairAndroidTrack(id) {
  const A = S.android;
  if (!IS_ANDROID || repairInFlight === id || A.repairTried === id) return;
  if (!A.serverUrl || !A.manifest) return;
  const t = (A.manifest.tracks || []).find((x) => x.id === id);
  if (!t) return;
  A.repairTried = id; repairInFlight = id;
  const repairResumeAt = (androidLastGood.id === id) ? Math.max(0, androidLastGood.time) : 0;
  toast('Файл не найден на телефоне — перекачиваем «' + t.title + '» с компьютера…');
  try {
    const base = A.serverUrl.replace(/\/+$/, '');
    const ev = await nativeDownloadTrack(id, base + '/api/sync/file/' + encodeURIComponent(id), t.ext || 'mp3');
    A.local.tracks[id] = t.ext || 'mp3';
    if (!A.local.sizes) A.local.sizes = {};
    A.local.sizes[id] = Number(ev && ev.size) || Number(t.size) || 0;
    if (t.cover && !A.local.covers[t.cover]) { const ok = await nativeDownloadCover(t.cover, base + '/api/cover/' + encodeURIComponent(t.cover)); if (ok) A.local.covers[t.cover] = true; }
    rebuildAndroidLibrary();
    toast('Файл перекачан — включаем', 'ok');
    repairInFlight = null;
    if (currentAudioTrackId() === id) {
      revokeAndroidBlob(); audio.dataset.src = ''; S.android.blobTried = null;
      if (repairResumeAt > 0.05) audio.addEventListener('loadedmetadata', () => {
        if (currentAudioTrackId() !== id) return;
        try { const dur = Number(audio.duration); audio.currentTime = Number.isFinite(dur) && dur > 0 ? Math.min(repairResumeAt, Math.max(0, dur - 0.15)) : repairResumeAt; } catch { /* ignore */ }
        audio.play().catch(() => {});
      }, { once: true });
      loadCurrent(true);
    }
  } catch (e) {
    repairInFlight = null;
    logAndroidError('repair', (e && e.message ? e.message : e), { trackId: id, title: t.title });
    toast('Не удалось перекачать файл: ' + (e && e.message ? e.message : e) + '. Нажмите «Синхронизировать» ещё раз.', 'error');
  }
}

// ============================================================ Проверка файлов и отчёт об ошибках (Android → ПК)
function androidFileIssues() {
  const A = S.android; const tracks = (A.manifest && A.manifest.tracks) || [];
  const missing = [], bad = [], unknown = [];
  for (const t of tracks) {
    if (!A.local.tracks[t.id]) { missing.push(t); continue; }
    if ((A.local.tracks[t.id] || '') !== (t.ext || 'mp3')) { bad.push(t); continue; }
    const hs = A.local.sizes ? A.local.sizes[t.id] : undefined;
    if (typeof hs !== 'number') { unknown.push(t); continue; }
    if (hs <= 0 || (t.size && hs !== t.size)) bad.push(t);
  }
  return { total: tracks.length, missing, bad, unknown };
}
function androidIssueReason(t) {
  const A = S.android;
  if (!A.local.tracks[t.id]) return 'файл отсутствует';
  if ((A.local.tracks[t.id] || '') !== (t.ext || 'mp3')) return 'старый формат — перекачать';
  const hs = A.local.sizes ? A.local.sizes[t.id] : undefined;
  if (typeof hs === 'number' && hs <= 0) return 'пустой файл';
  return 'недокачан (размер не совпал)';
}
function refreshAndroidLocalFromNative() {
  try {
    const raw = NATIVE.getLocalFiles(); const obj = JSON.parse(raw || '{}');
    S.android.local = { tracks: obj.tracks || {}, covers: obj.covers || {}, sizes: obj.sizes || {} };
    return true;
  } catch { return false; }
}
async function checkAndroidFiles() {
  if (!IS_ANDROID) return;
  const A = S.android;
  if (!A.manifest) { toast('Сначала синхронизируйтесь с компьютером'); return; }
  refreshAndroidLocalFromNative();
  let fresh = false;
  if (A.serverUrl) {
    try {
      const m = await androidFetch('/api/sync/manifest', { timeout: 12000 });
      if (m && Array.isArray(m.tracks)) {
        A.manifest = { name: m.name, version: m.version, generatedAt: m.generatedAt, tracks: m.tracks, playlists: m.playlists || [] };
        try { localStorage.setItem('om_manifest', JSON.stringify(A.manifest)); } catch { /* ignore */ }
        refreshAndroidLocalFromNative();
        rebuildAndroidLibrary(); rebuildTrackMap(); renderNav();
        fresh = true;
      }
    } catch { /* проверяем по сохранённому манифесту */ }
  }
  const iss = androidFileIssues();
  const list = [...iss.missing, ...iss.bad];
  const badTotal = list.length;
  const names = list.slice(0, 30).map((t) => `<li>${esc(t.artist || '')} — ${esc(t.title || '')} <span class="muted">${androidIssueReason(t)}</span></li>`).join('');
  openModal(`<h3>${icon('check', 20)} Проверка файлов</h3>
    <div class="report-summary">В списке синхронизации: <b>${iss.total}</b> · файлов на телефоне: <b>${Object.keys(A.local.tracks || {}).length}</b><br>${fresh ? 'Сверено со свежим списком и размерами с компьютера.' : (A.serverUrl ? 'Связи с компьютером нет — проверка по сохранённому списку.' : 'Проверка по сохранённому списку.')}</div>
    ${badTotal ? `<div class="notice warn" style="margin-top:12px">${icon('info', 18)}<div>Проблемных файлов: <b>${badTotal}</b> — отсутствует ${iss.missing.length}, недокачано ${iss.bad.length}.</div></div><ul class="report-list">${names}</ul>${badTotal > 30 ? `<div class="hint">…и ещё ${badTotal - 30}</div>` : ''}<div class="hint" style="margin-top:8px">Нажми «Перекачать проблемные» — они заново скачаются с компьютера.</div>` : `<div class="notice" style="margin-top:12px">${icon('check', 18)}<div>Все файлы на месте, размеры совпадают.</div></div>`}
    ${iss.unknown.length ? `<div class="hint" style="margin-top:8px">Не удалось проверить размер ${iss.unknown.length} файлов — установи актуальный APK.</div>` : ''}
    <div class="modal-actions">${badTotal ? `<button class="primary-btn small-btn" data-action="check-files-fix" type="button">${icon('download', 16)}Перекачать проблемные</button>` : ''}<button class="ghost-btn small-btn" data-action="modal-close" type="button">Закрыть</button></div>`);
}
function buildErrorReport(comment) {
  const A = S.android;
  let iss = { total: 0, missing: [], bad: [], unknown: [] };
  try { iss = androidFileIssues(); } catch { /* ignore */ }
  const t = P.currentId ? (trackById(P.currentId) || ((A.manifest && A.manifest.tracks) || []).find((x) => x.id === P.currentId)) : null;
  let ver = '', code = '', device = '';
  try { ver = NATIVE.getVersion ? NATIVE.getVersion() : ''; } catch { /* ignore */ }
  try { code = NATIVE.getVersionCode ? NATIVE.getVersionCode() : 0; } catch { /* ignore */ }
  try { device = NATIVE.getDeviceName ? NATIVE.getDeviceName() : ''; } catch { /* ignore */ }
  return {
    kind: 'spectra-music-android-error-report',
    createdAt: new Date().toISOString(),
    comment: String(comment || '').trim().slice(0, 2000),
    app: { version: ver, versionCode: code, device, userAgent: navigator.userAgent, screen: `${screen.width}x${screen.height} @${window.devicePixelRatio || 1}`, online: navigator.onLine },
    serverUrl: A.serverUrl || '', pinSet: !!A.pin,
    sync: { active: !!A.sync.active, phase: A.sync.phase || '', error: A.sync.error || '', done: A.sync.done || 0, total: A.sync.total || 0, current: A.sync.current || '', lastSync: A.lastSync || 0 },
    manifest: A.manifest ? { name: A.manifest.name || '', generatedAt: A.manifest.generatedAt || 0, tracks: (A.manifest.tracks || []).length, playlists: (A.manifest.playlists || []).length } : null,
    files: { localTracks: Object.keys(A.local.tracks || {}).length, missing: iss.missing.length, badSize: iss.bad.length, unknownSize: iss.unknown.length, problemTitles: [...iss.missing, ...iss.bad].slice(0, 30).map((x) => (x.artist || '') + ' — ' + (x.title || '')) },
    player: { view: S.view, trackId: P.currentId || '', trackTitle: t ? t.title : '', trackArtist: t ? t.artist : '', playing: !audio.paused, currentTime: Number((audio.currentTime || 0).toFixed(1)), duration: Number((audio.duration || 0).toFixed(1)), error: audio.error ? { code: audio.error.code, message: audio.error.message || '' } : null },
    errorLog: (A.errorLog || []).slice(-50),
    mediaDebug: (() => { try { return NATIVE && typeof NATIVE.playbackDebug === 'function' ? String(NATIVE.playbackDebug()) : ''; } catch (e) { return 'debug-error ' + (e && e.message ? e.message : e); } })(),
  };
}
function openErrorReportModal() {
  if (!S.android.serverUrl) { toast('Сначала укажи адрес компьютера'); return; }
  const r = buildErrorReport('');
  const iss = androidFileIssues();
  openModal(`<h3>${icon('upload', 20)} Отчёт об ошибках на ПК</h3>
    <div class="hint" style="margin-bottom:10px">Уйдёт на компьютер по Wi‑Fi и появится на ПК в разделе «Синхронизация» → «Отчёты об ошибках с телефона». В отчёте: версия приложения, состояние синхронизации, размеры файлов, текущий трек и последние ошибки.</div>
    <div class="report-summary">Телефон: <b>${esc(r.app.device || '—')}</b> · версия ${esc(r.app.version || '?')} (код ${r.app.versionCode || '?'})<br>Синхронизация: ${esc(r.sync.phase || '—')}${r.sync.error ? ' · ' + esc(r.sync.error) : ''} · ${r.sync.done}/${r.sync.total}<br>Файлы: ${r.files.localTracks} на телефоне · отсутствует ${iss.missing.length} · недокачано ${iss.bad.length}<br>Ошибок в журнале: ${r.errorLog.length}</div>
    <div class="field" style="margin-top:10px"><label>Что случилось? (необязательно)</label><textarea class="input" id="reportComment" rows="3" maxlength="2000" placeholder="Опиши, что делал и что пошло не так"></textarea></div>
    <div class="modal-actions"><button class="ghost-btn small-btn" data-action="modal-close" type="button">Отмена</button><button class="primary-btn small-btn" data-action="report-send" type="button">${icon('upload', 16)}Отправить на ПК</button></div>`);
}
async function sendErrorReport() {
  const comment = ($('#reportComment') && $('#reportComment').value) || '';
  const report = buildErrorReport(comment);
  try {
    const res = await androidFetch('/api/report', { method: 'POST', body: report, timeout: 20000 });
    S.android.lastReport = { id: res.id, at: Date.now() };
    closeModal();
    toast('Отчёт отправлен на компьютер', 'ok');
  } catch (e) {
    logAndroidError('report-send', e && e.message ? e.message : String(e));
    toast('Не удалось отправить отчёт: ' + (e && e.message ? e.message : e), 'error');
  }
}
async function openReportsModal() {
  try {
    const r = await api('/api/reports');
    const list = r.reports || [];
    if (!list.length) { toast('Отчётов с телефона пока нет'); return; }
    const items = list.map((rec) => {
      const rep = rec.report || {}; const dt = rec.receivedAt ? new Date(rec.receivedAt).toLocaleString('ru-RU') : '—';
      return `<details class="report-item"><summary><b>${esc(dt)}</b> · ${esc((rep.app && rep.app.device) || 'телефон')} · v${esc((rep.app && rep.app.version) || '?')}${rep.comment ? ' — ' + esc(String(rep.comment).slice(0, 70)) : ''}</summary><pre>${esc(JSON.stringify(rep, null, 2))}</pre></details>`;
    }).join('');
    openModal(`<h3>${icon('upload', 20)} Отчёты об ошибках с телефона</h3><div class="report-items">${items}</div><div class="modal-actions"><button class="ghost-btn small-btn" data-action="modal-close" type="button">Закрыть</button></div>`);
  } catch (e) { toast(e && e.message ? e.message : 'Не удалось загрузить отчёты', 'error'); }
}

// ============================================================ Скачивание с YouTube по ссылке с телефона (через ПК)
let remotePollTimer = 0;
function scheduleRemotePoll(ms = 1500) {
  if (!IS_ANDROID) return;
  clearTimeout(remotePollTimer);
  remotePollTimer = setTimeout(() => { pollRemoteJobs(); }, ms);
}
function remoteJobsHtml() {
  const jobs = S.android.remoteJobs || [];
  if (!jobs.length) return `<div class="hint">Пока нет заданий. Вставь ссылку и нажми «Скачать на компьютер».</div>`;
  return jobs.slice().reverse().map((j) => {
    let st = j.status;
    const pct = Math.round((Number(j.progress) || 0) * 100);
    if (j.status === 'done') st = 'готово';
    else if (j.status === 'error') st = 'ошибка';
    else if (j.status === 'queued') st = 'в очереди';
    else if (j.status === 'resolving') st = 'получаем ссылку…';
    else if (j.status === 'downloading') st = 'скачивается ' + pct + '%';
    else if (j.status === 'tagging') st = 'сохраняем ' + pct + '%';
    const title = j.title && j.title !== j.url ? j.title : 'YouTube';
    return `<div class="remote-job ${esc(j.status)}"><div class="remote-job-head"><b>${esc(title)}</b><span class="remote-job-status">${esc(st)}</span></div><div class="remote-job-url">${esc(j.url || '')}</div>${['resolving', 'downloading', 'tagging'].includes(j.status) ? `<div class="progress" style="margin-top:6px"><div style="width:${pct}%"></div></div>` : ''}${j.status === 'error' && j.error ? `<div class="remote-job-err">${esc(j.error)}</div>` : ''}${j.status === 'done' ? `<div class="hint" style="margin-top:4px">Готово на компьютере — нажми «Синхронизировать», чтобы скачать на телефон.</div>` : ''}</div>`;
  }).join('');
}
function renderRemoteJobs() { const el = document.getElementById('remoteJobs'); if (el) el.innerHTML = remoteJobsHtml(); }
async function pollRemoteJobs() {
  if (!IS_ANDROID) return;
  const A = S.android; if (!A.serverUrl) return;
  try {
    const d = await androidFetch('/api/remote/downloads', { timeout: 10000 });
    A.remoteJobs = Array.isArray(d.jobs) ? d.jobs : [];
    A.remoteActive = Number(d.active) || 0;
    if (S.view === 'downloads') { renderRemoteJobs(); renderNav(); }
    if (A.remoteActive > 0 && S.view === 'downloads') scheduleRemotePoll(1500);
  } catch (e) {
    if (S.view === 'downloads') { const el = document.getElementById('remoteJobs'); if (el && !(A.remoteJobs || []).length) el.innerHTML = `<div class="hint">Нет связи с компьютером: ${esc(e.message || e)}</div>`; }
  }
}
async function submitRemoteYoutube() {
  if (!IS_ANDROID) return;
  const A = S.android;
  if (!A.serverUrl) { toast('Сначала подключи компьютер в разделе «Синхронизация»'); return; }
  const inp = document.getElementById('remoteYoutubeUrl');
  const url = ((inp && inp.value) || '').trim();
  if (!url) { toast('Вставь ссылку на YouTube'); return; }
  if (!/^https?:\/\//i.test(url)) { toast('Ссылка должна начинаться с http:// или https://'); return; }
  if (A.remoteBusy) return;
  A.remoteBusy = true;
  const btn = document.getElementById('remoteYtBtn'); if (btn) { btn.disabled = true; btn.innerHTML = icon('sync', 18) + 'Отправляем…'; }
  try {
    const r = await androidFetch('/api/remote/youtube', { method: 'POST', body: { url }, timeout: 30000 });
    toast(r.message || 'Ссылка отправлена на компьютер', 'ok');
    if (inp) inp.value = '';
    await pollRemoteJobs();
    scheduleRemotePoll(800);
  } catch (e) { toast('Не удалось отправить ссылку: ' + (e && e.message ? e.message : e), 'error'); }
  finally { A.remoteBusy = false; const b2 = document.getElementById('remoteYtBtn'); if (b2) { b2.disabled = false; b2.innerHTML = icon('download', 18) + 'Скачать на компьютер'; } }
}
function viewAndroidRemoteDownloads() {
  const A = S.android;
  const head = `<div class="page-head"><div class="ph-text"><div class="kicker">Через подключённый компьютер</div><h1>Скачать с YouTube</h1><div class="page-sub">Ссылка уйдёт на компьютер — он скачает трек в медиатеку, потом синхронизируй его на телефон</div></div></div>`;
  if (!A.serverUrl) return head + `<div class="empty">${icon('download', 34)}<div class="big">Компьютер не подключён</div><div>Открой «Синхронизацию», укажи компьютер в Wi‑Fi сети — и можно будет отправлять ссылки с YouTube.</div><div class="empty-actions"><button class="primary-btn" data-action="nav" data-view="sync" type="button">${icon('sync', 18)}Синхронизация</button></div></div>`;
  return head + `<div class="sync-hero" style="grid-template-columns:1fr">
    <div class="sync-card">
      <div class="field" style="margin-top:0"><label>Ссылка на видео или плейлист YouTube</label><textarea class="input" id="remoteYoutubeUrl" rows="2" placeholder="https://www.youtube.com/watch?v=..." autocomplete="off" spellcheck="false"></textarea></div>
      <div class="hint">Можно вставлять ссылки с youtube.com, music.youtube.com, youtu.be. Компьютер скачает файл в свою медиатеку; после этого нажми «Синхронизировать», чтобы трек появился на телефоне.</div>
      <div class="row" style="margin-top:12px"><button class="primary-btn" id="remoteYtBtn" data-action="remote-yt-submit" type="button">${icon('download', 18)}Скачать на компьютер</button><button class="ghost-btn small-btn" data-action="nav" data-view="sync" type="button">${icon('sync', 16)}Синхронизировать</button></div>
    </div>
    <div class="sync-card"><h2>${icon('clock', 19)} Задания с телефона</h2><div id="remoteJobs">${remoteJobsHtml()}</div></div>
  </div>`;
}

async function startSync(opts = {}) {
  const A = S.android, sy = A.sync;
  if (sy.active) return;
  A.repairTried = null;
  const raw = ($('#serverUrlInput')?.value ?? A.serverUrl ?? '').trim();
  if (raw) A.serverUrl = raw;
  let base = A.serverUrl.trim().replace(/\/+$/, '');
  if (base && !/^https?:\/\//i.test(base)) base = 'http://' + base;
  if (!base) { if (!opts.auto) { toast('Укажите адрес компьютера или нажмите «Найти в сети»'); if (S.view === 'sync') renderView(); } return; }
  A.serverUrl = base; localStorage.setItem('om_server', base);
  const pin = ($('#syncPinInput')?.value ?? A.pin ?? '').trim();
  A.pin = pin; localStorage.setItem('om_pin', pin);
  Object.assign(A.sync, { active: true, phase: 'manifest', done: 0, total: 0, current: '', currentProgress: 0, bytes: 0, error: '', abort: false });
  if (S.view === 'sync') renderView();
  try {
    // Last-write-wins: send phone-side edits (title/icon/playlist icon/name) before pulling the fresh manifest.
    const localMeta = {
      tracks: ((A.manifest && A.manifest.tracks) || []).filter((t) => Number(t.metaUpdatedAt) > 0).map((t) => ({ id: t.id, rawTitle: t.rawTitle !== undefined ? t.rawTitle : t.title, title: t.title, icon: t.icon || '', trimStart: Number(t.trimStart) || 0, trimEnd: Number(t.trimEnd) || 0, metaUpdatedAt: Number(t.metaUpdatedAt) || 0 })),
      playlists: ((A.manifest && A.manifest.playlists) || []).filter((p) => Number(p.metaUpdatedAt) > 0).map((p) => ({ id: p.id, name: p.name, icon: p.icon || '', metaUpdatedAt: Number(p.metaUpdatedAt) || 0 })),
    };
    if (localMeta.tracks.length || localMeta.playlists.length) {
      await androidFetch('/api/sync/meta', { method: 'POST', body: localMeta, timeout: 15000 });
    }
    const manifest = await androidFetch('/api/sync/manifest', { timeout: 20000 });
    if (!manifest || !Array.isArray(manifest.tracks)) throw new Error('Сервер вернул неверный ответ');
    A.manifest = { name: manifest.name, version: manifest.version, generatedAt: manifest.generatedAt, tracks: manifest.tracks, playlists: manifest.playlists || [] };
    try { localStorage.setItem('om_manifest', JSON.stringify(A.manifest)); } catch (e) { toast('Не хватило места для сохранения списка треков', 'error'); }
    const tracks = A.manifest.tracks;
    // докачиваем не только отсутствующие, но и файлы, размер которых не совпал с манифестом
    // (например, оборванная синхронизация раньше могла оставить недокачанный файл)
    const need = tracks.filter((t) => {
      if (!A.local.tracks[t.id]) return true;
      // формат изменился (например, FLAC-m4a → MP3 для Android) — старый файл надо заменить
      if ((A.local.tracks[t.id] || '') !== (t.ext || 'mp3')) return true;
      const have = A.local.sizes ? A.local.sizes[t.id] : undefined;
      return !!(t.size && typeof have === 'number' && have !== t.size);
    });
    A.sync.total = need.length; A.sync.phase = 'files';
    A.sync.totalBytes = need.reduce((s, t) => s + (t.size || 0), 0);
    if (S.view === 'sync') renderView(); else { renderNav(); renderSideSync(); }
    let idx = 0;
    for (const t of need) {
      if (A.sync.abort) throw new Error('Синхронизация остановлена');
      A.sync.current = t.title + ' — ' + t.artist; A.sync.currentProgress = 0; updateSyncProgressUI();
      const url = base + '/api/sync/file/' + encodeURIComponent(t.id);
      const fileEv = await nativeDownloadTrack(t.id, url, t.ext || 'mp3');
      A.local.tracks[t.id] = t.ext || 'mp3';
      if (!A.local.sizes) A.local.sizes = {};
      A.local.sizes[t.id] = Number(fileEv && fileEv.size) || Number(t.size) || 0;
      A.sync.done++; A.sync.currentProgress = 0; A.sync.bytes += t.size || 0;
      rebuildAndroidLibrary();
      if (t.cover && !A.local.covers[t.cover]) { const ok = await nativeDownloadCover(t.cover, base + '/api/cover/' + encodeURIComponent(t.cover)); if (ok) A.local.covers[t.cover] = true; }
      idx++;
      updateSyncProgressUI();
      renderNav(); renderSideSync();
    }
    if (need.length === 0) { A.sync.done = 0; A.sync.total = 0; }
    // обложки для уже скачанных треков, если их не было
    for (const t of tracks) {
      if (!t.cover || A.local.covers[t.cover] || !A.local.tracks[t.id]) continue;
      const ok = await nativeDownloadCover(t.cover, base + '/api/cover/' + encodeURIComponent(t.cover));
      if (ok) A.local.covers[t.cover] = true;
    }
    // чистка: удаляем с телефона то, чего больше нет в библиотеке ПК
    if (tracks.length > 0) {
      const ids = new Set(tracks.map((t) => t.id));
      const likedIds = new Set((S.waveDownloads.items || []).filter((x) => x.status === 'done' || x.status === 'downloading').map((x) => x.localId));
      for (const id of Object.keys(A.local.tracks)) {
        if (!ids.has(id) && !likedIds.has(id)) { try { NATIVE.deleteTrack(id); } catch { /* ignore */ } delete A.local.tracks[id]; }
      }
    }
    A.sync.phase = 'done'; A.lastSync = Date.now(); localStorage.setItem('om_lastSync', String(A.lastSync));
    rebuildAndroidLibrary(); rebuildTrackMap();
    if (!opts.auto) toast(need.length ? `Готово: скачано ${need.length} ${plural(need.length, 'трек', 'трека', 'треков')}` : 'Всё уже синхронизировано', 'ok');
  } catch (e) {
    A.sync.phase = 'error';
    A.sync.error = (e.code === 'PIN_REQUIRED' || e.message === 'PIN_REQUIRED') ? 'Неверный PIN синхронизации' : (e.name === 'AbortError' || e.code === 'TIMEOUT' ? 'Сервер не отвечает — проверьте адрес и Wi-Fi' : (e.message || 'Ошибка синхронизации'));
    logAndroidError('sync', A.sync.error, { done: A.sync.done, total: A.sync.total, current: A.sync.current });
    if (!opts.auto) toast(A.sync.error, 'error');
  } finally {
    A.sync.active = false; A.sync.current = '';
    if (IS_ANDROID) scheduleWaveDownloads(1000);
    renderAll();
    if (IS_TV) setTimeout(() => { try { refreshAndroidApkInfo(); } catch { /* ignore */ } }, 400);
  }
}

function discoverAndroid() {
  S.android.discovering = true;
  S.android.discovered = [];
  if (S.view === 'sync' || S.view === 'settings') renderView();
  try { NATIVE.startDiscovery(); } catch (e) { S.android.discovering = false; toast('Не удалось запустить поиск сервера', 'error'); return; }
  clearTimeout(S._discoverTimer);
  S._discoverTimer = setTimeout(() => {
    if (S.android.discovering) { S.android.discovering = false; if (!S.android.discovered.length) toast('Сервер не найден. Проверьте Wi-Fi и что Spectra Music открыт на компьютере.'); if (S.view === 'sync' || S.view === 'settings') renderView(); }
    try { NATIVE.stopDiscovery(); } catch { /* ignore */ }
  }, 6000);
}

// ---------- общие действия из data-action ----------
async function handleAction(action, el, ev) {
  const id = el.dataset.id || '';
  switch (action) {
    // --- игровая вкладка ---
    case 'scan-qr': openQrScanner(); break;
    case 'tv-pair-open': openTvPairModal(); break;
    case 'tv-show-more': S.tvLimit = (S.tvLimit || 60) + 60; renderView(); break;
    case 'game-tab': { S.gameTab = el.dataset.tab === 'clocktower' ? 'clocktower' : 'bullet'; try { localStorage.setItem('om_game_tab', S.gameTab); } catch { /* ignore */ } S.ctActiveCat = ''; renderView(); break; }
    case 'bullet-primary': bulletPrimary(); break;
    case 'bullet-pause': bulletTogglePause(); break;
    case 'bullet-restart': bulletRestart(); break;
    case 'bullet-fullscreen': await toggleBulletFullscreen(); break;
    case 'bullet-pick-playlist': openBulletPlaylistPicker(); break;
    case 'bullet-playlist-apply': await applyBulletPlaylistPick(); break;
    case 'ct-scenario': { await saveGameConfig((g) => { g.clocktower.activeScenarioId = el.dataset.id; }); S.ctActiveCat = ''; break; }
    case 'ct-add-scenario': openCtScenarioModal('new'); break;
    case 'ct-rename-scenario': openCtScenarioModal('rename', el.dataset.id); break;
    case 'ct-delete-scenario': {
      const sc = ctState().scenarios.find((s) => s.id === el.dataset.id); if (!sc) break;
      if (!confirm(`Удалить сценарий «${sc.name}»? Настройки его музыки будут потеряны (сами треки останутся).`)) break;
      await saveGameConfig((g) => { const ct = g.clocktower; ct.scenarios = ct.scenarios.filter((s) => s.id !== el.dataset.id); if (ct.activeScenarioId === el.dataset.id) ct.activeScenarioId = ct.scenarios[0]?.id || null; });
      S.ctActiveCat = ''; break;
    }
    case 'ct-scenario-save': {
      const name = ($('#ctScenarioName')?.value || '').trim(); if (!name) { toast('Введите название сценария', 'error'); break; }
      const mode = S.modal?.mode || 'new'; const id = S.modal?.id;
      await saveGameConfig((g) => { const ct = g.clocktower; if (mode === 'rename') { const sc = ct.scenarios.find((s) => s.id === id); if (sc) sc.name = name; } else { const nid = 'sc' + Math.random().toString(16).slice(2, 10); ct.scenarios.push({ id: nid, name, music: {} }); ct.activeScenarioId = nid; } });
      closeModal(); break;
    }
    case 'ct-play': playClocktowerCategory(el.dataset.cat); break;
    case 'ct-pick': openCtPicker(el.dataset.cat); break;
    case 'ct-picker-apply': await applyCtPicker(); break;
    case 'ct-remove-source': {
      const cat = el.dataset.cat; const key = el.dataset.key;
      await saveGameConfig((g) => { const ct = g.clocktower; const sc = ct.scenarios.find((s) => s.id === ct.activeScenarioId); if (!sc || !sc.music || !sc.music[cat]) return; const m = sc.music[cat]; m.items = ctItems(m).filter((it) => ctKey(it) !== key); if (!m.items.length) delete sc.music[cat]; });
      break;
    }
    case 'open-stage': openStage(); break;
    case 'stage-back': closeStage(); break;
    case 'stage-play': {
      if (!P.currentId) {
        const all = S.library.tracks || [];
        if (all.length) playContext(all, null, { shuffle: true });
        else toast('В медиатеке пока нет музыки');
        break;
      }
      togglePlay();
      break;
    }
    case 'stage-prev': prevTrack(); break;
    case 'stage-next': nextTrack(false); break;
    case 'stage-shuffle': if (S.wave.active) { toast('В «Моей волне» порядок треков задаёт Яндекс'); break; } P.shuffle = !P.shuffle; P.history = []; P.shuffleFuture = []; updatePlayerUI(); break;
    case 'stage-repeat': P.repeat = P.repeat === 'off' ? 'all' : P.repeat === 'all' ? 'one' : 'off'; updatePlayerUI(); break;
    case 'stage-fav': if (P.currentId) await toggleFavorite(P.currentId); break;
    case 'stage-mute': audio.muted = !audio.muted; updatePlayerUI(); break;
    case 'stage-fullscreen': await toggleStageFullscreen(); syncStageUI(); break;
    case 'open-style-picker': openStylePicker(); break;
    case 'set-style': {
      const next = normalizeUiStyle(el.dataset.style);
      applyUiStyle(next, { silent: true });
      const picker = document.querySelector('.style-picker');
      if (picker) {
        picker.querySelectorAll('.style-card').forEach((c) => {
          const on = c.dataset.style === next;
          c.classList.toggle('active', on);
          c.setAttribute('aria-checked', on ? 'true' : 'false');
          const radio = c.querySelector('.style-radio');
          if (radio) radio.innerHTML = on ? icon('check', 14) : '';
        });
      }
      if (S.view === 'settings') renderView();
      break;
    }
    case 'phone-yandex-login': await phoneYandexLoginStart(); break;
    case 'phone-yandex-open': {
      const u = S.phoneLogin && S.phoneLogin.verificationUrl;
      if (u) { try { if (IS_ANDROID && NATIVE && NATIVE.openExternal) NATIVE.openExternal(u); else window.open(u, '_blank', 'noopener'); } catch { /* ignore */ } }
      break;
    }
    case 'home-wave': {
      const curT = P.currentId ? trackById(P.currentId) : null;
      if (S.wave.active && curT && curT.wave && curT.waveSession === S.wave.sessionId) {
        if (audio.paused) audio.play().catch(() => {});
        else toast('Моя волна уже играет', 'info');
        break;
      }
      await startWave({ fromHome: true });
      break;
    }
    case 'wave-start': await startWave(); break;
    case 'wave-toggle': togglePlay(); break;
    case 'wave-next': await nextTrack(false); break;
    case 'y-refresh': await loadYandexLibrary(true); break;
    case 'y-retry-library': S.yandex.libraryError = ''; await loadYandexLibrary(false); break;
    case 'y-open-playlist': openYandexPlaylist(el.dataset.kind); break;
    case 'y-open-artist': openYandexArtist(el.dataset.id); break;
    case 'y-open-album': openYandexAlbum(el.dataset.id); break;
    case 'y-import-likes':
      await runYandexImport({ target: 'likes' }, 'likes', 'Скачать все лайки из Яндекса? Уже имеющиеся в медиатеке треки получат сердечко, остальные встанут в очередь загрузки.');
      break;
    case 'y-import-playlist': await runYandexImport({ target: 'playlist', kind: el.dataset.kind }, 'pl:' + el.dataset.kind); break;
    case 'y-import-artist': await runYandexImport({ target: 'artist', artistId: el.dataset.id }, 'artist:' + el.dataset.id); break;
    case 'y-import-album': await runYandexImport({ target: 'album', albumId: el.dataset.id }, 'album:' + el.dataset.id); break;
    case 'y-dl-track': await runYandexImport({ target: 'track', trackId: el.dataset.id }, 'track:' + el.dataset.id); break;
    case 'y-wave-track': await startWave({ seeds: ['track:' + el.dataset.id], label: 'волна по треку' }); break;
    case 'y-wave-artist': await startWave({ seeds: ['artist:' + el.dataset.id], label: 'волна по артисту' }); break;
    case 'y-wave-album': await startWave({ seeds: ['album:' + el.dataset.id], label: 'волна по альбому' }); break;
    case 'y-similar-track': openYandexSimilar(el.dataset.id, el.dataset.title || ''); break;
    case 'y-lyrics-start': await startYandexLyricsSync(); break;
    case 'y-lyrics-cancel': await cancelYandexLyricsSync(); break;
    case 'wave-like': waveReact(el.dataset.id || P.currentId, 'like'); break;
    case 'wave-dislike': waveReact(el.dataset.id || P.currentId, 'dislike'); break;
    case 'wave-dl-retry': {
      const it = waveDownloadItemFor(el.dataset.yid);
      if (it && it.status !== 'downloading' && it.status !== 'done') {
        it.status = 'queued'; it.error = ''; it.progress = 0; it.autoRetried = false;
        saveWaveDownloads(); updateWaveDownloadsDom(); scheduleWaveDownloads(300);
      }
      break;
    }
    case 'wave-play': wavePlayTrack(el.dataset.id); break;
    case 'wave-retry': {
      const ok = await waveFetchMore();
      if (ok && P.index >= P.queue.length - 1) await nextTrack(false);
      break;
    }
    case 'nav': closeSidebar(); setView(el.dataset.view); break;
    case 'mobile-menu': openSidebar(); break;
    case 'home-context-close': { const p = document.querySelector('.home-context-pill'); if (p) p.style.display = 'none'; break; }
    case 'mobile-search': {
      if (!['tracks', 'favorites', 'artists', 'albums', 'playlists', 'playlist', 'artist', 'album'].includes(S.view)) setView('tracks');
      const inp = $('#searchInput');
      if (inp) { try { inp.focus(); inp.select && inp.select(); } catch { /* ignore */ } }
      const v = $('#view'); if (v) v.scrollTop = 0;
      break;
    }
    case 'modal-close': closeModal(); break;
    case 'go-artist': setView('artist', el.dataset.name); break;
    case 'go-album': setView('album', el.dataset.key); break;
    case 'go-playlist': setView('playlist', el.dataset.id); break;
    case 'open-now-playing': {
      if (!P.currentId) { toast('Ничего не играет — выберите трек'); break; }
      openStage();
      break;
    }
    case 'play-track': {
      const list = visiblePlayableTracks();
      const t = trackById(id);
      if (!t) break;
      if (IS_TV && P.currentId === id) { togglePlay(); break; }
      if (P.currentId === id && !audio.paused) { openStage(); }
      else if (P.currentId === id) { togglePlay(); }
      else { playContext(list.length ? list : S.library.tracks, id); }
      break;
    }
    case 'play-visible': { const list = visiblePlayableTracks(); if (list.length) playContext(list, list[0].id); break; }
    case 'shuffle-visible': { const list = visiblePlayableTracks(); if (list.length) playContext(list, null, { shuffle: true }); break; }
    case 'play-artist': { const list = visiblePlayableTracks(); if (list.length) playContext(list, list[0].id); break; }
    case 'shuffle-artist': { const list = visiblePlayableTracks(); if (list.length) playContext(list, null, { shuffle: true }); break; }
    case 'play-album': { const list = visiblePlayableTracks(); if (list.length) playContext(list, list[0].id); break; }
    case 'shuffle-album': { const list = visiblePlayableTracks(); if (list.length) playContext(list, null, { shuffle: true }); break; }
    case 'play-playlist': { const pl = (S.library.playlists || []).find((p) => p.id === id); if (pl) { const list = pl.trackIds.map(trackById).filter(Boolean); if (list.length) playContext(list, list[0].id, { context: 'Плейлист' }); } break; }
    case 'shuffle-playlist': { const pl = (S.library.playlists || []).find((p) => p.id === id); if (pl) { const list = pl.trackIds.map(trackById).filter(Boolean); if (list.length) playContext(list, null, { shuffle: true, context: 'Плейлист' }); } break; }
    case 'toggle-fav': await toggleFavorite(id); break;
    case 'track-menu': ev.stopPropagation(); openTrackMenu(id, el.dataset.playlist || ''); break;
    case 'new-playlist': { const tid = el.dataset.track || ''; openNewPlaylistModal(tid); break; }
    case 'create-playlist': {
      const name = $('#newPlaylistName')?.value || '';
      const trackId = S.modal?.type === 'new-playlist' ? S.modal.trackId : '';
      await createPlaylist(name, trackId);
      break;
    }
    case 'add-to-playlist': await addToPlaylist(id, el.dataset.track); break;
    case 'remove-from-playlist': await removeFromPlaylist(id, el.dataset.track); break;
    case 'rename-playlist': {
      const pl = (S.library.playlists || []).find((p) => p.id === id); if (!pl) break;
      S.modal = { type: 'rename-playlist', id };
      openModal(`<h3>${icon('edit', 18)} Изменить плейлист</h3><div class="field"><label for="renamePlaylistName">Название плейлиста</label><input class="input" id="renamePlaylistName" value="${esc(pl.name)}" maxlength="80" autocomplete="off"></div><div class="field"><label for="renamePlaylistIcon">Иконка (эмодзи, можно оставить пустой)</label><input class="input" id="renamePlaylistIcon" value="${esc(pl.icon || '')}" maxlength="8" placeholder="🎵" autocomplete="off"></div><div class="modal-actions"><button class="ghost-btn small-btn" data-action="modal-close" type="button">Отмена</button><button class="primary-btn small-btn" data-action="rename-playlist-submit" data-id="${esc(id)}" type="button">Сохранить</button></div>`);
      setTimeout(() => { const inp = document.getElementById('renamePlaylistName'); if (inp) { inp.focus(); try { inp.select(); } catch { /* ignore */ } } }, 60);
      break;
    }
    case 'rename-playlist-submit': {
      const name = $('#renamePlaylistName')?.value.trim(); const iconVal = ($('#renamePlaylistIcon')?.value || '').trim().slice(0, 8); if (!name) break;
      if (IS_ANDROID) {
        const m = S.android.manifest;
        const pl = (m && m.playlists || []).find((p) => p.id === id) || (S.library.playlists || []).find((p) => p.id === id);
        if (pl) { pl.name = name; pl.icon = iconVal; pl.metaUpdatedAt = Date.now(); }
        if (m) { S.library.playlists = m.playlists || []; try { localStorage.setItem('om_manifest', JSON.stringify(m)); } catch { /* ignore */ } }
        closeModal(); renderAll(); toast('Плейлист обновлён', 'ok'); break;
      }
      try { await api(`/api/playlists/${id}`, { method: 'PATCH', body: { name, icon: iconVal } }); closeModal(); await refreshLibrary(); toast('Плейлист обновлён', 'ok'); } catch (e) { toast(e.message, 'error'); }
      break;
    }
    case 'edit-track': openTrackEditModal(id); break;
    case 'edit-track-submit': {
      const title = ($('#editTrackTitle')?.value || '').trim(); const iconVal = ($('#editTrackIcon')?.value || '').trim().slice(0, 8); if (!title) break;
      if (IS_ANDROID) {
        const m = S.android.manifest; const mt = (m && m.tracks || []).find((x) => x.id === id); if (!mt) break;
        mt.rawTitle = title; mt.icon = iconVal; mt.title = iconVal ? (iconVal + ' ' + title) : title; mt.metaUpdatedAt = Date.now();
        try { localStorage.setItem('om_manifest', JSON.stringify(m)); } catch { /* ignore */ }
        const lt = trackById(id); if (lt) Object.assign(lt, { title: mt.title, rawTitle: title, icon: iconVal, metaUpdatedAt: mt.metaUpdatedAt });
        closeModal(); renderAll(); toast('Трек обновлён', 'ok'); break;
      }
      try { await api(`/api/tracks/${encodeURIComponent(id)}`, { method: 'PATCH', body: { title, icon: iconVal } }); closeModal(); await refreshLibrary(); toast('Трек обновлён', 'ok'); } catch (e) { toast(e.message, 'error'); }
      break;
    }
    case 'trim-track': openTrackTrimModal(id); break;
    case 'trim-track-save': {
      const startVal = Math.max(0, Number($('#trimStartInput')?.value) || 0), endVal = Math.max(0, Number($('#trimEndInput')?.value) || 0);
      if (IS_ANDROID) {
        const m = S.android.manifest; const mt = (m && m.tracks || []).find((x) => x.id === id); if (!mt) break;
        const dur = Number(mt.duration) || 0; let a = startVal, b = endVal;
        if (b > 0 && dur > 0) b = Math.min(b, dur);
        if (dur > 0) a = Math.min(a, Math.max(0, dur - 0.5));
        if (b > 0 && b <= a + 0.25) { toast('Конец обрезки должен быть больше начала', 'error'); break; }
        mt.trimStart = a; mt.trimEnd = b; mt.metaUpdatedAt = Date.now();
        const lt = trackById(id); if (lt) { lt.trimStart = a; lt.trimEnd = b; lt.metaUpdatedAt = mt.metaUpdatedAt; }
        try { localStorage.setItem('om_manifest', JSON.stringify(m)); } catch { /* ignore */ }
        closeModal(); renderAll(); toast('Обрезка сохранена — синхронизируется с ПК', 'ok'); break;
      }
      try { await api(`/api/tracks/${encodeURIComponent(id)}`, { method: 'PATCH', body: { trimStart: startVal, trimEnd: endVal } }); closeModal(); await refreshLibrary(); toast('Настройки обрезки сохранены', 'ok'); } catch (e) { toast(e.message, 'error'); }
      break;
    }
    case 'trim-track-reset': {
      if (IS_ANDROID) {
        const m = S.android.manifest; const mt = (m && m.tracks || []).find((x) => x.id === id); if (!mt) break;
        mt.trimStart = 0; mt.trimEnd = 0; mt.metaUpdatedAt = Date.now();
        const lt = trackById(id); if (lt) { lt.trimStart = 0; lt.trimEnd = 0; lt.metaUpdatedAt = mt.metaUpdatedAt; }
        try { localStorage.setItem('om_manifest', JSON.stringify(m)); } catch { /* ignore */ }
        closeModal(); renderAll(); toast('Обрезка сброшена', 'ok'); break;
      }
      try { await api(`/api/tracks/${encodeURIComponent(id)}`, { method: 'PATCH', body: { trimStart: 0, trimEnd: 0 } }); closeModal(); await refreshLibrary(); toast('Обрезка сброшена', 'ok'); } catch (e) { toast(e.message, 'error'); } break;
    }
    case 'delete-track': openTrackDeleteModal(id); break;
    case 'delete-track-confirm': {
      if (IS_ANDROID) {
        if (!S.android.serverUrl) { toast('Для удаления нужна связь с компьютером', 'error'); break; }
        try { await androidFetch(`/api/tracks/${encodeURIComponent(id)}`, { method: 'DELETE', timeout: 15000 }); }
        catch (e) { toast('Не удалось удалить на ПК: ' + (e.message || e), 'error'); break; }
        try { NATIVE.deleteTrack(id); } catch { /* ignore */ }
        delete S.android.local.tracks[id]; if (S.android.local.sizes) delete S.android.local.sizes[id];
        const m = S.android.manifest;
        if (m) { m.tracks = (m.tracks || []).filter((x) => x.id !== id); m.playlists = (m.playlists || []).map((p) => ({ ...p, trackIds: (p.trackIds || []).filter((x) => x !== id) })); try { localStorage.setItem('om_manifest', JSON.stringify(m)); } catch { /* ignore */ } }
        if (m) S.library.playlists = m.playlists || [];
        closeModal();
        if (P.currentId === id) { try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch { /* ignore */ } P.currentId = null; }
        P.queue = (P.queue || []).filter((x) => x !== id);
        rebuildAndroidLibrary(); rebuildTrackMap(); renderAll(); toast('Трек удалён', 'ok'); break;
      }
      try {
        await api(`/api/tracks/${encodeURIComponent(id)}`, { method: 'DELETE' });
        closeModal();
        if (P.currentId === id) { try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch { /* ignore */ } P.currentId = null; }
        P.queue = (P.queue || []).filter((x) => x !== id);
        await refreshLibrary(); toast('Трек удалён', 'ok');
      } catch (e) { toast(e.message, 'error'); }
      break;
    }
    case 'delete-playlist': {
      if (!confirm('Удалить плейлист? Сами треки останутся в библиотеке.')) break;
      if (IS_ANDROID) { S.android.manifest.playlists = (S.android.manifest.playlists || []).filter((p) => p.id !== id); S.library.playlists = S.android.manifest.playlists; localStorage.setItem('om_manifest', JSON.stringify(S.android.manifest)); setView('playlists'); renderAll(); break; }
      try { await api(`/api/playlists/${id}`, { method: 'DELETE' }); S.library.playlists = S.library.playlists.filter((p) => p.id !== id); setView('playlists'); await refreshLibrary(); toast('Плейлист удалён'); } catch (e) { toast(e.message, 'error'); }
      break;
    }
    case 'copy': {
      const text = el.dataset.text || '';
      try { await navigator.clipboard.writeText(text); toast('Адрес скопирован', 'ok'); } catch { toast('Не удалось скопировать', 'error'); }
      break;
    }
    case 'open-url': { const u = el.dataset.url; if (window.offmusicDesktop) window.offmusicDesktop.openExternal(u); else if (NATIVE) NATIVE.openExternal(u); else window.open(u, '_blank'); break; }
    // --- загрузки ---
    case 'dl-tab': S.dlTab = el.dataset.tab; renderView(); break;
    case 'yt-search': await ytSearch(); break;
    case 'yx-search': await yxSearch(); break;
    case 'dl-yt': { const r = S.ytResults?.[Number(el.dataset.index)]; if (r) await addDownload({ source: 'youtube', url: r.url, videoId: r.videoId, title: r.title, artist: r.artist, cover: r.cover, duration: r.duration }, 'Добавлено в очередь загрузок'); break; }
    case 'dl-yx': { const r = S.yxResults?.[Number(el.dataset.index)]; if (r) await addDownload({ source: 'yandex', trackId: r.yandexId, meta: r }, 'Добавлено в очередь загрузок'); break; }
    case 'dl-link': {
      const url = ($('#linkUrl')?.value || S.linkUrl || '').trim(); S.linkUrl = url;
      if (!url) { toast('Вставьте ссылку'); break; }
      await addDownload({ source: 'auto', url }, 'Добавлено в очередь загрузок');
      S.linkUrl = ''; renderView();
      break;
    }
    case 'autodl-add': {
      const url = ($('#autoUrl')?.value || S.autoUrl || '').trim(); const interval = Number($('#autoInterval')?.value) || S.autoInterval || 60;
      if (!url) { toast('Вставьте ссылку на YouTube-плейлист'); break; }
      try { const r = await api('/api/autodownloads', { method: 'POST', body: { url, intervalMinutes: interval }, timeout: 30000 }); S.autoDownloads = r.items || []; S.autoUrl = ''; renderView(); toast('Постоянная ссылка добавлена', 'ok'); pollDownloads(); } catch (e) { toast(e.message, 'error'); }
      break;
    }
    case 'autodl-remove': {
      try { await api(`/api/autodownloads/${encodeURIComponent(id)}`, { method: 'DELETE' }); const r = await api('/api/autodownloads', { timeout: 15000 }); S.autoDownloads = r.items || []; renderView(); toast('Ссылка удалена из автозагрузки'); } catch (e) { toast(e.message, 'error'); }
      break;
    }
    case 'autodl-run': {
      try { await api(`/api/autodownloads/${encodeURIComponent(id)}/run`, { method: 'POST', body: {} }); toast('Проверка запущена'); pollDownloads(); } catch (e) { toast(e.message, 'error'); }
      break;
    }
    case 'job-cancel': { try { await api(`/api/downloads/${id}/cancel`, { method: 'POST', body: {} }); pollDownloads(); } catch (e) { toast(e.message, 'error'); } break; }
    case 'job-remove': { try { await api(`/api/downloads/${id}`, { method: 'DELETE' }); pollDownloads(); } catch (e) { toast(e.message, 'error'); } break; }
    // --- настройки ---
    case 'rescan': { try { await api('/api/scan', { method: 'POST', body: {} }); if (S.state) S.state.scanning = true; renderTopbar(); toast('Сканируем папки…'); pollStateSoon(); } catch (e) { toast(e.message, 'error'); } break; }
    case 'root-add': { const val = ($('#rootInput')?.value || '').trim(); if (!val) break; S.draftRoots = [...(S.draftRoots || []), val]; $('#rootInput').value = ''; if (S.view === 'settings') renderView(); break; }
    case 'root-remove': { const i = Number(el.dataset.index); S.draftRoots = (S.draftRoots || []).filter((_, j) => j !== i); renderView(); break; }
    case 'root-browse': { try { const dir = await window.offmusicDesktop.chooseFolder(); if (dir) { S.draftRoots = [...new Set([...(S.draftRoots || []), dir])]; renderView(); } } catch { /* ignore */ } break; }
    case 'roots-save': {
      const roots = S.draftRoots || [];
      if (!roots.length) { toast('Нужна хотя бы одна папка', 'error'); break; }
      const st = await saveSettings({ roots });
      if (st) { toast('Папки сохранены — начинаем сканирование', 'ok'); renderView(); pollStateSoon(); }
      break;
    }
    case 'save-device-name': { const v = ($('#deviceNameInput')?.value || '').trim(); if (!v) break; const st = await saveSettings({ deviceName: v }); if (st) { toast('Имя сохранено', 'ok'); renderView(); } break; }
    case 'save-pin': { const v = ($('#pinInput')?.value || '').trim(); if (!/^\d{4,8}$/.test(v)) { toast('PIN — от 4 до 8 цифр', 'error'); break; } const st = await saveSettings({ pin: v }); if (st) { toast('PIN сохранён', 'ok'); renderView(); } break; }
    case 'clear-pin': { const st = await saveSettings({ pin: '' }); if (st) { toast('PIN убран'); renderView(); } break; }
    case 'yx-login': openDeviceLogin(); break;
    case 'yx-cancel-device': { clearInterval(S.deviceTimer); S.device = null; renderView(); break; }
    case 'yx-open': { if (S.device) { const u = S.device.verificationUrl; if (window.offmusicDesktop) window.offmusicDesktop.openExternal(u); else window.open(u, '_blank'); } break; }
    case 'yx-save-token': { const token = ($('#yxTokenInput')?.value || '').trim(); if (!token) { toast('Вставьте токен'); break; } try { const r = await api('/api/yandex/token', { method: 'POST', body: { token } }); S.yandexStatus = r; if (S.state) S.state.yandexConnected = true; toast('Яндекс Музыка подключена', 'ok'); renderView(); } catch (e) { toast(e.message || 'Токен не подошёл', 'error'); } break; }
    case 'yx-logout': { try { await api('/api/yandex/logout', { method: 'POST', body: {} }); S.yandexStatus = { connected: false }; if (S.state) S.state.yandexConnected = false; toast('Выход выполнен'); renderView(); } catch (e) { toast(e.message, 'error'); } break; }
    // --- android sync ---
    case 'discover': discoverAndroid(); break;
    case 'android-update': downloadApkUpdate(); break;
    case 'check-apk-update': refreshAndroidApkInfo(); break;
    case 'update-check': await checkForUpdates(true); break;
    case 'update-toggle-check': {
      const on = !updateAutoCheckEnabled();
      try { localStorage.setItem('om_update_check_enabled', on ? '1' : '0'); localStorage.removeItem('om_update_notifications'); } catch { /* ignore */ }
      renderUpdateNotice();
      if (S.view === 'settings') renderView();
      toast(on ? 'Автопроверка обновлений включена' : 'Автопроверка обновлений отключена');
      if (on) checkForUpdates(true);
      break;
    }
    case 'update-dismiss': try { localStorage.setItem('om_update_dismissed', el.dataset.version || ''); } catch { /* ignore */ } renderUpdateNotice(); break;
    case 'android-github-update': downloadGithubUpdate(); break;
    case 'use-server': { S.android.serverUrl = el.dataset.url; localStorage.setItem('om_server', S.android.serverUrl); const inp = $('#serverUrlInput'); if (inp) inp.value = S.android.serverUrl; toast('Выбран сервер: ' + el.dataset.url); refreshAndroidApkInfo(); break; }
    case 'open-server': { if (NATIVE && S.android.serverUrl) NATIVE.openExternal(S.android.serverUrl); break; }
    case 'start-sync': await startSync(); break;
    case 'remote-yt-submit': await submitRemoteYoutube(); break;
    case 'rain-toggle': {
      if (ambientLongPressSuppress && ambientLongPressSuppress === el) { ambientLongPressSuppress = null; break; }
      toggleRain(); break;
    }
    case 'ambient-menu': openAmbientMenu(); break;
    case 'ambient-select': selectAmbient(el.dataset.kind === 'rain' ? '' : (el.dataset.id || '')); break;
    case 'eq-debug-toggle': { S.eqDebug = !S.eqDebug; try { localStorage.setItem('om_eq_debug', S.eqDebug ? '1' : '0'); } catch { /* ignore */ } if (S.view === 'settings') renderView(); toast(S.eqDebug ? 'Дебаг эквалайзера включён' : 'Дебаг эквалайзера выключен', 'ok'); break; }
    case 'eq-gates-reset': { S.eqBandGates = defaultEqBandGates(); saveEqBandGates(); if (S.view === 'settings') renderView(); toast('Пороги эквалайзера сброшены', 'ok'); break; }
    case 'sleep-timer-open': openSleepTimer(); break;
    case 'lyrics-open': openLyrics(); break;
    case 'lyrics-download-all': downloadAllLyrics(); break;
    case 'lyrics-upload-open': openLyricsUploadModal(); break;
    case 'lyrics-upload-start': startLyricsUpload(); break;
    case 'lyrics-edit-open': openLyricsEditor(el.dataset.id); break;
    case 'lyrics-editor-save': saveLyricsEditor(false); break;
    case 'lyrics-editor-align': saveLyricsEditor(true); break;
    case 'lyrics-editor-reset': resetLyricsEditor(); break;
    case 'karaoke-open': openKaraoke(); break;
    case 'karaoke-minus-picker': openMinusPicker(); break;
    case 'set-minus-auto': setMinusForTrack(S.modal?.trackId, null, true); break;
    case 'set-minus-off': setMinusForTrack(S.modal?.trackId, null, false); break;
    case 'set-minus': setMinusForTrack(S.modal?.trackId, el.dataset.id, true); break;
    case 'lyrics-seek': {
      const sec = Number(el.dataset.t);
      if (!Number.isFinite(sec)) break;
      try { audio.currentTime = sec; } catch { break; }
      if (S.lyrics && S.lyrics.open) S.lyrics.userScrollAt = 0;
      updateSeekUI();
      lyricsTick();
      break;
    }
    case 'sleep-timer-start': startSleepTimer(); break;
    case 'sleep-timer-stop': stopSleepTimer(); closeModal(); break;
    case 'check-files': await checkAndroidFiles(); break;
    case 'check-files-fix': { closeModal(); if (!S.android.sync.active) await startSync(); break; }
    case 'send-report': openErrorReportModal(); break;
    case 'report-send': await sendErrorReport(); break;
    case 'open-reports': await openReportsModal(); break;
    case 'stop-sync': { S.android.sync.abort = true; try { NATIVE.cancelDownloads(); } catch { /* ignore */ } toast('Останавливаем синхронизацию…'); break; }
    case 'play-queue': { const i = Number(el.dataset.index); if (P.queue[i] && trackById(P.queue[i])) { P.index = i; P.history = []; P.shuffleFuture = []; loadCurrent(true); } break; }
    default: break;
  }
}

// ============================================================ события
function bindEvents() {
  document.addEventListener('click', async (ev) => {
    const el = ev.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;
    // клики внутри модалки, не закрывающие её
    try { await handleAction(action, el, ev); } catch (e) { console.error(e); toast(e.message || 'Ошибка', 'error'); }
  });
  document.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.id === 'searchInput') { S.query = t.value; renderTopbar(); renderView(); queueLyricsSearch(); }
    else if (t.id === 'ytQuery') S.ytQuery = t.value;
    else if (t.id === 'yxQuery') S.yxQuery = t.value;
    else if (t.id === 'linkUrl') S.linkUrl = t.value;
    else if (t.id === 'autoUrl') S.autoUrl = t.value;
    else if (t.id === 'autoInterval') S.autoInterval = Number(t.value) || 60;
    else if (t.id === 'serverUrlInput') S.android.serverUrl = t.value.trim();
    else if (t.id === 'syncPinInput') S.android.pin = t.value.trim();
    else if (t.id === 'stageSeek') { const dur = audio.duration || 0; const val = Number(t.value) / 1000; t.style.setProperty('--p', (val * 100).toFixed(1) + '%'); if (dur > 0) { audio.currentTime = val * dur; const stc = document.getElementById('stageTimeCur'); if (stc) stc.textContent = fmtTime(val * dur); } }
    else if (t.id === 'smSeek') { const dur = audio.duration || 0; const val = Number(t.value) / 1000; t.style.setProperty('--p', (val * 100).toFixed(1) + '%'); if (dur > 0) { audio.currentTime = val * dur; const stc = document.getElementById('smTimeCur'); if (stc) stc.textContent = fmtTime(val * dur); } }
    else if (t.id === 'bulletSeek') { const dur = audio.duration || 0; const val = Number(t.value) / 1000; if (dur > 0) { audio.currentTime = val * dur; bulletAfterSeek(); } }
    else if (t.id === 'stageVolume' || t.id === 'smVolume') setVolume(Number(t.value));
  });
  document.addEventListener('input', (ev) => {
    const t = ev.target;
    if (!t || !t.dataset || !t.dataset.eqGate) return;
    const k = Number(t.dataset.band);
    if (!Number.isInteger(k) || k < 0 || k >= 12) return;
    if (!S.eqBandGates) S.eqBandGates = loadEqBandGates();
    let lo = Math.round(S.eqBandGates[k][0] * 100);
    let hi = Math.round(S.eqBandGates[k][1] * 100);
    const v = Math.max(0, Math.min(100, Math.round(Number(t.value) || 0)));
    if (t.dataset.eqGate === 'lo') lo = Math.min(v, hi - 1);
    else hi = Math.max(v, lo + 1);
    lo = Math.max(0, Math.min(99, lo));
    hi = Math.max(lo + 1, Math.min(100, hi));
    S.eqBandGates[k] = [lo / 100, hi / 100];
    saveEqBandGates();
    const card = t.closest('.eq-gate-item');
    if (card) {
      const loInput = card.querySelector('[data-eq-gate="lo"]');
      const hiInput = card.querySelector('[data-eq-gate="hi"]');
      if (loInput) loInput.value = lo;
      if (hiInput) hiInput.value = hi;
      const out = card.querySelector('.eq-gate-out');
      if (out) out.textContent = lo + '–' + hi + '%';
    }
  });
  document.addEventListener('change', async (ev) => {
    const t = ev.target;
    if (t.id === 'sortSelect') { S.sort = t.value; renderView(); }
    else if (t.id === 'bulletPlaylistSelect') { await saveGameConfig((g) => { g.bullet.playlistId = t.value || null; }); }
    else if (t.id === 'bulletShuffleCheck') {
      const checked = !!t.checked;
      if (S.bullet.phase !== 'idle') { S.bullet.phase = 'idle'; S.bullet.remaining = 0; try { audio.pause(); } catch { /* ignore */ } document.body.classList.remove('bullet-mode'); }
      S.bullet.order = null;
      await saveGameConfig((g) => { g.bullet.shuffle = checked; });
    }
    else if (t.id === 'bulletSecondsInput') { const v = Math.max(10, Math.min(3600, Math.round(Number(t.value) || 180))); await saveGameConfig((g) => { g.bullet.roundSeconds = v; }); }
    else if (t.id === 'bulletPreludeInput') { const v = Math.max(0, Math.min(60, Math.round(Number(t.value) || 0))); await saveGameConfig((g) => { g.bullet.preludeSeconds = v; }); }
    else if (t.id === 'bulletEndingInput') { const v = Math.max(0, Math.min(60, Math.round(Number(t.value) || 0))); await saveGameConfig((g) => { g.bullet.endingSeconds = v; }); }
    else if (t.classList && t.classList.contains('ct-shuffle-check')) {
      const cat = t.dataset.cat; const checked = !!t.checked;
      await saveGameConfig((g) => { const ct = g.clocktower; const sc = ct.scenarios.find((s) => s.id === ct.activeScenarioId); if (sc && sc.music && sc.music[cat]) sc.music[cat].shuffle = checked; });
    }
    else if (t.id === 'qualitySelect') { const st = await saveSettings({ quality: t.value }); if (st) toast('Качество сохранено', 'ok'); }
    else if (t.id === 'serverUrlInput') { localStorage.setItem('om_server', S.android.serverUrl || ''); }
    else if (t.id === 'syncPinInput') { localStorage.setItem('om_pin', S.android.pin || ''); }
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; } if ($('#modalRoot').classList.contains('open')) { closeModal(); return; } if ($('#queuePanel').classList.contains('open')) { $('#queuePanel').classList.remove('open'); updatePlayerUI(); return; } if (S.view === 'stage') { closeStage(); return; } closeSidebar(); return; }
    const tag = (ev.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (ev.code === 'Space') { ev.preventDefault(); togglePlay(); }
    else if (ev.code === 'ArrowRight' && P.currentId) { audio.currentTime = Math.min((audio.duration || 1e9), audio.currentTime + 5); }
    else if (ev.code === 'ArrowLeft' && P.currentId) { audio.currentTime = Math.max(0, audio.currentTime - 5); }
  });
  // главный экран: движение мыши/касание/клавиши возвращают элементы управления, через 7 с они растворяются
  ['pointermove', 'pointerdown', 'touchstart', 'keydown'].forEach((evt) => document.addEventListener(evt, stageActivity, { passive: true }));
  document.addEventListener('fullscreenchange', () => { if (S.view === 'stage') syncStageUI(); if (S.view === 'game' && S.gameTab === 'bullet') updateBulletUI(); });
  // поиск
  $('#searchClear').addEventListener('click', () => { S.query = ''; $('#searchInput').value = ''; renderTopbar(); renderView(); queueLyricsSearch(); $('#searchInput').focus(); });
  $('#searchInput').addEventListener('search', () => { S.query = $('#searchInput').value; renderTopbar(); renderView(); queueLyricsSearch(); });
  // перерисовка списка после ввода поиска — сохраняем фокус не требуется, поле вне #view

  // навигация
  $('#menuBtn').innerHTML = icon('menu', 22);
  $('#menuBtn').addEventListener('click', openSidebar);
  $('#closeSidebar').innerHTML = icon('x', 20);
  $('#closeSidebar').addEventListener('click', closeSidebar);
  $('#overlay').addEventListener('click', closeSidebar);
  // свайп влево/вправо на плеере (Главная, полный экран, мини-плеер) — следующий/предыдущий трек;
  // в остальных местах свайп вправо открывает боковое меню, свайп влево (при открытом меню) — закрывает
  let _swipeStart = null;
  const animateTrackSwipe = (next) => {
    // двигаем только блок песни (исполнитель/обложка/название), а не весь экран
    const target = document.querySelector('.hm-song') || document.querySelector('.stage-mobile .sm-body');
    if (!target) return;
    target.classList.remove('swipe-next', 'swipe-prev');
    void target.offsetWidth;
    target.classList.add(next ? 'swipe-next' : 'swipe-prev');
    setTimeout(() => target.classList.remove('swipe-next', 'swipe-prev'), 320);
  };
  const swipePrevTrack = () => {
    if (!P.queue.length) return;
    if (P.shuffle) {
      if (!Array.isArray(P.shuffleFuture)) P.shuffleFuture = [];
      if (Array.isArray(P.history) && P.history.length) {
        const prev = P.history.pop();
        if (prev >= 0 && prev < P.queue.length) { P.shuffleFuture.push(P.index); P.index = prev; loadCurrent(true); return; }
      }
      try { audio.currentTime = 0; } catch { /* ignore */ }
      return;
    }
    P.index = P.index > 0 ? P.index - 1 : P.queue.length - 1;
    loadCurrent(true);
  };
  document.addEventListener('touchstart', (ev) => {
    if (!ev.touches || ev.touches.length !== 1) { _swipeStart = null; return; }
    const t = ev.touches[0];
    _swipeStart = { x: t.clientX, y: t.clientY, time: Date.now() };
  }, { passive: true });
  document.addEventListener('touchend', (ev) => {
    if (!_swipeStart || !ev.changedTouches || !ev.changedTouches.length) { _swipeStart = null; return; }
    const t = ev.changedTouches[0];
    const dx = t.clientX - _swipeStart.x; const dy = t.clientY - _swipeStart.y; const dt = Date.now() - _swipeStart.time; const sx = _swipeStart.x;
    _swipeStart = null;
    if (dt > 800 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (document.fullscreenElement) return;
    if ($('#modalRoot').classList.contains('open')) return;
    if (ev.target && ev.target.closest && ev.target.closest('input[type=range], .qr-scan-wrap, .sleep-dial')) return;
    const fromPlayer = S.view === 'stage' || S.view === 'home' || (ev.target && ev.target.closest && ev.target.closest('#player'));
    if (fromPlayer) {
      if (Math.abs(dx) >= 50) {
        if (dx < 0) { nextTrack(false); animateTrackSwipe(true); }
        else { swipePrevTrack(); animateTrackSwipe(false); }
      }
      return;
    }
    if (dx < 0 && document.body.classList.contains('sidebar-open')) { closeSidebar(); return; }
    if (dx > 0 && !document.body.classList.contains('sidebar-open') && (sx <= 70 || dx >= 110)) openSidebar();
  }, { passive: true });
  $('#newPlaylistSide').innerHTML = icon('plus', 16);
  $('#newPlaylistSide').addEventListener('click', () => { openNewPlaylistModal(''); });
  $('#searchIco').innerHTML = icon('search', 18);
  $('#searchClear').innerHTML = icon('x', 14);
  $('#rescanBtn').addEventListener('click', async () => { if (IS_ANDROID) return; try { await api('/api/scan', { method: 'POST', body: {} }); if (S.state) S.state.scanning = true; renderTopbar(); toast('Сканируем папки…'); pollStateSoon(); } catch (e) { toast(e.message, 'error'); } });
  $('#topDownloadBtn').addEventListener('click', () => setView('downloads'));

  // плеер
  $('#btnPlay').addEventListener('click', togglePlay);
  $('#btnPrev').innerHTML = icon('prev', 20);
  $('#btnNext').innerHTML = icon('next', 20);
  $('#btnShuffle').innerHTML = icon('shuffle', 18);
  $('#btnRepeat').innerHTML = icon('repeat', 18);
  $('#btnQueue').innerHTML = icon('queue', 19);
  $('#btnPrev').addEventListener('click', prevTrack);
  $('#btnNext').addEventListener('click', () => nextTrack(false));
  $('#btnShuffle').addEventListener('click', () => { if (S.wave.active) { toast('В «Моей волне» порядок треков задаёт Яндекс'); return; } P.shuffle = !P.shuffle; P.history = []; P.shuffleFuture = []; updatePlayerUI(); toast(P.shuffle ? 'Перемешивание включено' : 'Перемешивание выключено'); });
  $('#btnRepeat').addEventListener('click', () => { P.repeat = P.repeat === 'off' ? 'all' : P.repeat === 'all' ? 'one' : 'off'; updatePlayerUI(); });
  const seek = $('#seek');
  seek.addEventListener('pointerdown', () => { P.seeking = true; });
  seek.addEventListener('input', () => { const dur = audio.duration || 0; const val = Number(seek.value) / 1000; seek.style.setProperty('--p', (val * 100).toFixed(1) + '%'); if (dur > 0) { audio.currentTime = val * dur; $('#timeCur').textContent = fmtTime(val * dur); } });
  seek.addEventListener('change', () => { P.seeking = false; });
  seek.addEventListener('pointerup', () => { setTimeout(() => { P.seeking = false; }, 50); });
  $('#volume').addEventListener('input', (e) => setVolume(Number(e.target.value)));
  $('#btnMute').addEventListener('click', () => { audio.muted = !audio.muted; updatePlayerUI(); });
  $('#playerFav').addEventListener('click', () => { if (P.currentId) toggleFavorite(P.currentId); });
  $('#btnQueue').addEventListener('click', () => { $('#queuePanel').classList.toggle('open'); renderQueue(); updatePlayerUI(); });
  $('#queueClose').innerHTML = icon('x', 18);
  $('#queueClose').addEventListener('click', () => { $('#queuePanel').classList.remove('open'); updatePlayerUI(); });
  $('#view').addEventListener('scroll', onViewScroll, { passive: true });

  audio.addEventListener('play', () => { P.playing = true; if (P.currentId && listenState.id !== P.currentId) listenSwitch(P.currentId); listenState.lastTick = Date.now(); updatePlayerUI(); highlightPlayingRows(); renderQueue(); updateAndroidPlaybackService(); waveOnAudioPlay(); resumeRainPlayback(); });
  audio.addEventListener('pause', () => { P.playing = false; listenFlush(); updatePlayerUI(); highlightPlayingRows(); renderQueue(); updateAndroidPlaybackService(); pauseRainPlayback(); });
  audio.addEventListener('timeupdate', rememberAndroidPosition);
  audio.addEventListener('timeupdate', updateSeekUI);
  audio.addEventListener('seeked', rememberAndroidPosition);
  audio.addEventListener('pause', rememberAndroidPosition);
  audio.addEventListener('durationchange', updateSeekUI);
  audio.addEventListener('loadedmetadata', updateSeekUI);
  audio.addEventListener('loadedmetadata', applyTrimStartBoundary);
  audio.addEventListener('play', applyTrimStartBoundary);
  audio.addEventListener('timeupdate', enforceTrimEnd);
  audio.addEventListener('ended', onEnded);
  audio.addEventListener('seeked', () => { if (IS_ANDROID) scheduleAndroidMediaUpdate(); });
  audio.addEventListener('error', () => {
    if (!P.currentId || !audio.getAttribute('src')) return;
    const aid = currentAudioTrackId() || P.currentId;
    const t = trackById(aid) || ((S.android.manifest && S.android.manifest.tracks) || []).find((x) => x.id === aid);
    if (t && t.wave) {
      if (IS_ANDROID) { try { logAndroidError('wave', audio.error ? ('audio code ' + audio.error.code + ': ' + (audio.error.message || '')) : 'audio error', { trackId: aid, title: t.title || '', wavePhone: !!t.wavePhone, backend: S.wave.backend, src: String(audio.currentSrc || '').slice(0, 180) }); } catch { /* ignore */ } }
      if (IS_ANDROID && t.wavePhone && !t.waveRetried) {
        t.waveRetried = true;
        try {
          const raw = typeof NATIVE.refreshYandexAudioUrl === 'function'
            ? NATIVE.refreshYandexAudioUrl(String(t.yandexId), 'hq')
            : NATIVE.yandexAudioUrl(String(t.yandexId), 'hq');
          const j = JSON.parse(raw || '{}');
          if (j && j.url) {
            t.waveDirectUrl = String(j.url);
            audio.dataset.src = ''; audio.removeAttribute('src'); audio.load();
            setTimeout(() => { if (P.currentId === aid) loadCurrent(true); }, 250);
            return;
          }
        } catch { /* ignore and show the error */ }
      }
      toast('Не удалось воспроизвести трек из «Моей волны»: ' + (t.title || ''), 'error'); return;
    }
    if (IS_ANDROID) { logAndroidError('audio', audio.error ? ('code ' + audio.error.code + ': ' + (audio.error.message || '')) : 'audio error', { trackId: aid, title: t ? t.title : '', repairTried: S.android.repairTried === aid }); setTimeout(updateAndroidPlaybackService, 0); }
    if (IS_ANDROID && S.android.blobTried !== aid) {
      // Сначала пробуем прочитать локальный файл целиком и сыграть из Blob:
      // это лечит moov-в-конце MP4/Range-ошибки WebView без перекачки.
      S.android.blobTried = aid;
      androidBlobFallback(aid);
      return;
    }
    if (IS_ANDROID && S.android.repairTried !== aid) {
      // часто это обрывок файла после прерванной синхронизации — перекачиваем и пробуем снова
      repairAndroidTrack(aid);
      return;
    }
    toast('Не удалось воспроизвести' + (t ? ': ' + t.title : ''), 'error');
  });
  window.addEventListener('pagehide', () => { try { listenFlush(); } catch { /* ignore */ } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { try { listenFlush(); } catch { /* ignore */ } } });
  document.addEventListener('input', (ev) => {
    if (!ev.target) return;
    if (ev.target.id === 'musicVolumeSetting') {
      const val = Math.max(0, Math.min(100, Number(ev.target.value) || 0));
      setVolume(val);
      const lab = document.getElementById('musicVolLabel'); if (lab) lab.textContent = val + '%';
      ev.target.style.setProperty('--p', val + '%');
      return;
    }
    if (ev.target.id !== 'rainVolume' && ev.target.id !== 'ambientVolMenu') return;
    const v = Math.max(0, Math.min(1, Number(ev.target.value) / 100));
    S.rain.volume = v;
    try { localStorage.setItem('om_rain_vol', String(v)); } catch { /* ignore */ }
    if (rainAudio) rainAudio.volume = v;
    if (ambientAudio) ambientAudio.volume = v;
    if (rainSound.gain) { try { rainSound.gain.gain.value = v; } catch { /* ignore */ } }
    const lab = document.getElementById('rainVolLabel'); if (lab) lab.textContent = Math.round(v * 100) + '%';
    const mlab = document.getElementById('ambientVolMenuValue'); if (mlab) mlab.textContent = Math.round(v * 100) + '%';
    for (const sid of ['rainVolume', 'ambientVolMenu']) { const el = document.getElementById(sid); if (el) { el.value = Math.round(v * 100); el.style.setProperty('--p', Math.round(v * 100) + '%'); } }
  });
  // Долгое нажатие на кнопку эмбиента открывает выбор; короткое — включает/выключает.
  document.addEventListener('pointerdown', (ev) => {
    const el = ev.target && ev.target.closest ? ev.target.closest('[data-action="rain-toggle"]') : null;
    if (!el) return;
    if (ambientPressTimer) clearTimeout(ambientPressTimer);
    ambientLongPressSuppress = null;
    const sx = ev.clientX || 0, sy = ev.clientY || 0;
    const cancel = () => { if (ambientPressTimer) { clearTimeout(ambientPressTimer); ambientPressTimer = 0; } window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); };
    const move = (e) => { if (Math.hypot((e.clientX || 0) - sx, (e.clientY || 0) - sy) > 12) cancel(); };
    const end = () => cancel();
    ambientPressTimer = setTimeout(() => {
      ambientPressTimer = 0;
      ambientLongPressSuppress = el;
      try { openAmbientMenu(); } catch (e) { console.error(e); }
      setTimeout(() => { if (ambientLongPressSuppress === el) ambientLongPressSuppress = null; }, 1000);
    }, 520);
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  });
  document.addEventListener('contextmenu', (ev) => { if (ev.target && ev.target.closest && ev.target.closest('[data-action="rain-toggle"]')) ev.preventDefault(); });
  window.addEventListener('resize', () => { if (S.rain.enabled) rainResize(); });
  // клавиатурный доступ к карточкам
  document.addEventListener('keydown', (ev) => { if (ev.key !== 'Enter') return; const el = ev.target.closest && ev.target.closest('.card[data-action]'); if (el) el.click(); });
}

let stateTimer = null;
function pollStateSoon() { clearTimeout(stateTimer); stateTimer = setTimeout(() => refreshState(), 800); }

function startDesktopTimers() {
  setInterval(() => { if (!document.hidden) checkForUpdates(false); }, 6 * 60 * 60 * 1000);
  setInterval(() => { if (!document.hidden) refreshState(); }, 5000);
  setInterval(() => { if (!document.hidden) pollDownloads(); }, 1100);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refreshState(); pollDownloads(); } });
  window.addEventListener('focus', () => { refreshState(); pollDownloads(); });
}

// ============================================================ запуск
async function initDesktop() {
  if (window.offmusicDesktop) document.body.classList.add('desktop');
  applyUiStyle(currentUiStyle(), { persist: false, silent: true });
  try { S.eqDebug = localStorage.getItem('om_eq_debug') === '1'; } catch { /* ignore */ }
  S.eqBandGates = loadEqBandGates();
  bindEvents();
  renderAll();
  try { await refreshState(); } catch { /* ignore */ }
  await refreshLibrary();
  restoreLastPlayedTrack();
  try { S.yandexStatus = await api('/api/yandex/status'); } catch { /* ignore */ }
  try { await pollDownloads(); } catch { /* ignore */ }
  try { await refreshGame(); } catch { /* ignore */ }
  renderAll();
  startDesktopTimers();
  setTimeout(() => checkForUpdates(false), 1200);
  if (S.rain.enabled) startRain();
}

function initAndroid() {
  applyUiStyle(currentUiStyle(), { persist: false, silent: true });
  try { S.eqDebug = localStorage.getItem('om_eq_debug') === '1'; } catch { /* ignore */ }
  S.eqBandGates = loadEqBandGates();
  try { if (typeof NATIVE.setYandexToken === 'function') { const yt = yandexPhoneToken(); if (yt) NATIVE.setYandexToken(yt); } } catch { /* ignore */ }
  bindEvents();
  loadAndroidLocal();
  restoreLastPlayedTrack();
  if (S.waveDownloads.items.some((x) => x.status === 'queued')) scheduleWaveDownloads(3500);
  window.addEventListener('online', () => { if (IS_ANDROID) scheduleWaveDownloads(700); });
  document.addEventListener('visibilitychange', () => { if (IS_ANDROID && !document.hidden) scheduleWaveDownloads(900); });
  refreshLyricsCacheInfo();
  if (IS_TV) { document.body.classList.add('tv-mode'); document.documentElement.style.setProperty('--tv-zoom', '0.5'); }
  window.addEventListener('error', (e) => { if (IS_ANDROID) logAndroidError('jserror', e.message || '', { source: e.filename || '', line: e.lineno || 0 }); });
  window.addEventListener('unhandledrejection', (e) => { if (IS_ANDROID) logAndroidError('jsreject', String(e.reason && e.reason.message ? e.reason.message : e.reason)); });
S.view = IS_TV ? 'tracks' : 'home';
  updateAndroidSystemBars();
  renderAll();
  refreshGame().then(() => { if (S.view === 'home') renderMobileTabs(); });
  if (S.android.serverUrl) setTimeout(() => { refreshAndroidApkInfo(); }, 600);
  // автосинхронизация при запуске (если сервер уже был указан и в сети)
  try {
    if (S.android.serverUrl && NATIVE) {
      setTimeout(() => { startSync({ auto: true }); }, 1200);
    }
  } catch { /* ignore */ }
  setTimeout(() => checkForUpdates(false), 1200);
  if (S.rain.enabled) startRain();
  if (IS_TV) { setupTvNavigation(); setTimeout(tvEnsureFocus, 350); }
}

// ============================================================ TV / D-pad navigation
let tvNavReady = false;
function tvFocusables() {
  const modalRoot = document.getElementById('modalRoot');
  let scope = document;
  if (modalRoot && modalRoot.classList.contains('open')) scope = modalRoot;
  else if (S.view === 'stage') scope = document.getElementById('stageRoot') || document.getElementById('view') || document;
  // Make clickable cards/rows focusable for the remote; buttons/inputs are already focusable.
  for (const el of scope.querySelectorAll('[data-action]')) {
    if (el.classList.contains('modal-backdrop')) continue;
    if (/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) continue;
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
  }
  const sel = 'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return Array.from(scope.querySelectorAll(sel)).filter((el) => {
    if (el.closest('.hidden, [aria-hidden="true"]')) return false;
    if (el.matches('input[type="range"]')) return false;
    if (el.closest('#topbar, #updateNotice, .brand, .side-section')) return false;
    if (el.closest('#player') && !el.matches('#btnPrev, #btnPlay, #btnNext')) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
  });
}
function tvEnsureFocus() {
  if (!IS_TV) return;
  const modalRoot = document.getElementById('modalRoot');
  const modalOpen = !!(modalRoot && modalRoot.classList.contains('open'));
  const list = tvFocusables(); if (!list.length) return;
  const active = document.activeElement;
  if (active && active !== document.body && list.includes(active)) return;
  if (modalOpen) { const primary = modalRoot.querySelector('.primary-btn, button, input'); if (primary && list.includes(primary)) { primary.focus(); return; } }
  if (S.view === 'stage') { const playBtn = document.getElementById('stagePlay'); if (playBtn && list.includes(playBtn)) { playBtn.focus({ preventScroll: true }); return; } }
  const navActive = document.querySelector('#nav .nav-item.active');
  if (!modalOpen && navActive && list.includes(navActive)) { navActive.focus({ preventScroll: true }); return; }
  const first = list.find((el) => el.closest('#view')) || list[0]; if (first) { try { first.focus({ preventScroll: true }); } catch { first.focus(); } }
}
function tvMoveFocus(dir) {
  const list = tvFocusables(); if (!list.length) return false;
  const active = document.activeElement;
  if (!active || active === document.body || !list.includes(active)) { tvEnsureFocus(); return true; }
  const a = active.getBoundingClientRect(); const acx = a.left + a.width / 2; const acy = a.top + a.height / 2;
  const focusAndScroll = (el) => { if (!el) return; try { el.focus({ preventScroll: true }); } catch { el.focus(); } try { el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); } catch { /* ignore */ } };
  // From the sidebar, Right should enter the track list (first track), not stay on sidebar widgets.
  if (dir === 'right' && active.closest && active.closest('#sidebar')) {
    const inView = list.filter((el) => el.closest('#view'));
    const firstRow = inView.find((el) => el.matches('.track-row'));
    if (firstRow) { focusAndScroll(firstRow); return true; }
    if (inView.length) { focusAndScroll(inView[0]); return true; }
  }
  // On a track page, Right opens the fullscreen player with the currently playing track.
  if (dir === 'right' && S.view !== 'stage' && P.currentId && (active.closest('.track-row') || active.closest('#player'))) {
    openStage(); return true;
  }
  let best = null, bestScore = Infinity;
  for (const el of list) {
    if (el === active || active.contains(el) || el.contains(active)) continue;
    const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
    let primary, secondary;
    if (dir === 'right') { if (r.left < a.right - 4) continue; primary = Math.max(0, r.left - a.right); secondary = (r.top < a.bottom - 4 && r.bottom > a.top + 4) ? 0 : Math.abs(cy - acy); }
    else if (dir === 'left') { if (r.right > a.left + 4) continue; primary = Math.max(0, a.left - r.right); secondary = (r.top < a.bottom - 4 && r.bottom > a.top + 4) ? 0 : Math.abs(cy - acy); }
    else if (dir === 'down') { if (r.top < a.bottom - 4) continue; primary = Math.max(0, r.top - a.bottom); secondary = (r.left < a.right - 4 && r.right > a.left + 4) ? 0 : Math.abs(cx - acx); }
    else { if (r.bottom > a.top + 4) continue; primary = Math.max(0, a.top - r.bottom); secondary = (r.left < a.right - 4 && r.right > a.left + 4) ? 0 : Math.abs(cx - acx); }
    const score = primary + secondary * 0.75;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (best) { focusAndScroll(best); return true; }
  return true;
}
function setupTvNavigation() {
  if (tvNavReady || !IS_TV) return; tvNavReady = true;
  window.addEventListener('keydown', (ev) => {
    const tag = (ev.target && ev.target.tagName) || '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    const code = Number(ev.keyCode || ev.which || 0);
    const dirByCode = code === 37 ? 'left' : code === 38 ? 'up' : code === 39 ? 'right' : code === 40 ? 'down' : '';
    const dir = ev.key === 'ArrowLeft' ? 'left' : ev.key === 'ArrowRight' ? 'right' : ev.key === 'ArrowUp' ? 'up' : ev.key === 'ArrowDown' ? 'down' : dirByCode;
    if (dir) {
      if (typing) return;
      if (tvMoveFocus(dir)) { ev.preventDefault(); ev.stopPropagation(); }
      return;
    }
    if (ev.key === 'Enter' || ev.key === 'Select' || code === 13 || code === 23) {
      if (typing) return;
      const el = document.activeElement;
      if (el && el !== document.body && typeof el.click === 'function') { ev.preventDefault(); el.click(); }
      return;
    }
    if (ev.key === 'Escape') {
      if (typing) { try { ev.target.blur(); } catch { /* ignore */ } ev.preventDefault(); tvEnsureFocus(); return; }
      if (typeof window.__omBack === 'function') { window.__omBack(); ev.preventDefault(); }
    }
  }, true);
  // Focus should survive re-renders of views/modals.
  const mo = new MutationObserver(() => { clearTimeout(setupTvNavigation._t); setupTvNavigation._t = setTimeout(tvEnsureFocus, 120); });
  const view = document.getElementById('view'), modal = document.getElementById('modalRoot');
  if (view) mo.observe(view, { childList: true, subtree: false });
  if (modal) mo.observe(modal, { childList: true, subtree: false });
  // If the WebView loses its key focus or a re-render detaches the active node, restore a visible control.
  window.addEventListener('focus', () => setTimeout(tvEnsureFocus, 60));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(tvEnsureFocus, 120); });
  setInterval(() => { if (!document.hidden) tvEnsureFocus(); }, 800);
}

if (IS_ANDROID) {
  window.__omBack = function () {
    if ($('#modalRoot').classList.contains('open')) { closeModal(); return true; }
    if (S.view === 'stage') { closeStage(); return true; }
    if ($('#queuePanel').classList.contains('open')) { $('#queuePanel').classList.remove('open'); updatePlayerUI(); return true; }
    if (document.body.classList.contains('sidebar-open')) { closeSidebar(); return true; }
    if (S.view !== (IS_TV ? 'tracks' : 'home')) { setView(IS_TV ? 'tracks' : 'home'); return true; }
    return false;
  };
  initAndroid();
} else {
  initDesktop();
}
