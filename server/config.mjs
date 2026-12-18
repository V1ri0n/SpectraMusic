import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const DEFAULT_PORT = 8740;
export const DEFAULT_DISCOVERY_PORT = 8741;

export function defaultDataDir() {
  if (process.env.OFFMUSIC_DATA) return path.resolve(process.env.OFFMUSIC_DATA);
  const base = process.env.APPDATA || path.join(os.homedir(), '.config');
  return path.join(base, 'SpectraMusic');
}

export function defaultMusicRoot() {
  if (process.platform === 'win32') {
    const drive = (process.env.SystemDrive || 'C:').replace(/[\\/]+$/, '');
    return `${drive}\\OffMusic`;
  }
  return path.join(os.homedir(), 'OffMusic');
}

export function defaultConfig() {
  let deviceName = 'Spectra Music';
  try { deviceName = os.hostname() || deviceName; } catch { /* ignore */ }
  return {
    roots: [defaultMusicRoot()],
    yandexToken: '',
    quality: 'lossless',
    deviceName,
    port: DEFAULT_PORT,
    discovery: true,
    pin: '',
    // Игровые режимы: Bullet! (таймер раунда под музыку) и «Кровь на часовой башне» (сценарии и музыка фаз)
    game: {
      bullet: { playlistId: null, roundSeconds: 180, preludeSeconds: 5, endingSeconds: 10, shuffle: false },
      clocktower: {
        activeScenarioId: 'main',
        scenarios: [{ id: 'main', name: 'Основной сценарий', music: {} }],
      },
    },
  };
}

/** Приводим настройки игровых режимов к известной форме (значения с клиента могут быть любыми). */
export function normalizeGame(raw) {
  const g = raw && typeof raw === 'object' ? raw : {};
  const b = g.bullet && typeof g.bullet === 'object' ? g.bullet : {};
  const bullet = {
    playlistId: typeof b.playlistId === 'string' && b.playlistId ? b.playlistId : null,
    roundSeconds: Math.min(3600, Math.max(10, Math.round(Number(b.roundSeconds) || 180))),
    preludeSeconds: Math.min(60, Math.max(0, Math.round(Number(b.preludeSeconds ?? 5) || 0))),
    endingSeconds: Math.min(60, Math.max(0, Math.round(Number(b.endingSeconds ?? 10) || 0))),
    shuffle: b.shuffle === true,
  };
  const ct = g.clocktower && typeof g.clocktower === 'object' ? g.clocktower : {};
  const used = new Set();
  const scenarios = (Array.isArray(ct.scenarios) ? ct.scenarios : []).slice(0, 60).map((s, i) => {
    let id = (typeof s?.id === 'string' && s.id) ? s.id.slice(0, 40) : `sc${i + 1}`;
    while (used.has(id)) id = id + '_' + (i + 1);
    used.add(id);
    const music = {};
    for (const cat of ['ambient', 'day', 'firstNight', 'otherNights']) {
      const m = s?.music?.[cat];
      // новый формат: { items: [{type,id}, ...], shuffle }, старый: { type, id } — переносим автоматически
      const rawItems = Array.isArray(m?.items) ? m.items : (m && (m.type === 'playlist' || m.type === 'track') && typeof m.id === 'string' && m.id ? [m] : []);
      const items = []; const seenKeys = new Set();
      for (const it of rawItems.slice(0, 200)) {
        if (!it || (it.type !== 'playlist' && it.type !== 'track') || typeof it.id !== 'string' || !it.id) continue;
        const id = it.id.slice(0, 80);
        const key = it.type + ':' + id;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key); items.push({ type: it.type, id });
      }
      if (items.length) music[cat] = { items: items.slice(0, 120), shuffle: m?.shuffle !== false };
    }
    return { id, name: String(s?.name || 'Сценарий').trim().slice(0, 60) || 'Сценарий', music };
  });
  let active = typeof ct.activeScenarioId === 'string' ? ct.activeScenarioId : null;
  if (!scenarios.some((s) => s.id === active)) active = scenarios.length ? scenarios[0].id : null;
  return { bullet, clocktower: { activeScenarioId: active, scenarios } };
}

export function loadConfig(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, 'config.json');
  let saved = {};
  try {
    if (fs.existsSync(file)) saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    saved = {};
  }
  const cfg = { ...defaultConfig(), ...saved };
  if (!Array.isArray(cfg.roots) || !cfg.roots.length) cfg.roots = [defaultMusicRoot()];
  cfg.roots = cfg.roots.filter((r) => typeof r === 'string' && r.trim()).map((r) => path.resolve(r));
  if (!cfg.roots.length) cfg.roots = [defaultMusicRoot()];
  // корень для музыки создаём сразу, чтобы первое скачивание не упало
  try { fs.mkdirSync(cfg.roots[0], { recursive: true }); } catch { /* покажет скан */ }
  return cfg;
}

export function saveConfig(dataDir, cfg) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, 'config.json');
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

/** Публичная часть настроек — без токена. */
export function publicConfig(cfg) {
  return {
    roots: cfg.roots,
    quality: cfg.quality,
    deviceName: cfg.deviceName,
    port: cfg.port,
    discovery: cfg.discovery,
    pinSet: !!cfg.pin,
    yandexConnected: !!cfg.yandexToken,
  };
}
