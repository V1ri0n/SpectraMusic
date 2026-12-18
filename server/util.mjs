import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const APP_NAME = 'Spectra Music';
let version = '1.3.0';
try { version = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'package.json'), 'utf8')).version || version; } catch { /* ignore */ }
export const APP_VERSION = version;

export function sha1(value) {
  return crypto.createHash('sha1').update(value).digest('hex');
}

export function shortId(value, length = 16) {
  return sha1(value).slice(0, length);
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Имя файла/папки, безопасное для Windows. */
export function sanitizeName(name, fallback = 'Без названия') {
  let n = String(name ?? '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '');
  if (!n) n = fallback;
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(n)) n = '_' + n;
  if (n.length > 110) n = n.slice(0, 110).trim();
  return n || fallback;
}

export const AUDIO_EXT = new Set([
  '.mp3', '.m4a', '.aac', '.flac', '.ogg', '.opus', '.wav', '.wma', '.webm',
]);

export const MIME = {
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.wav': 'audio/wav',
  '.wma': 'audio/x-ms-wma',
  '.webm': 'audio/webm',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

// Временные файлы yt-dlp / незавершённые загрузки не должны попадать в библиотеку.
export const TEMP_RE = /(\.part|\.ytdl|\.temp\.\w+|\.f\d+\.(mp4|m4a|webm)|\.part-Frag\d+)/i;

export function isAudioFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return AUDIO_EXT.has(ext) && !TEMP_RE.test(filePath);
}

export function mimeFor(filePath) {
  return MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

export function extForCodec(codec) {
  const c = String(codec || '').toLowerCase();
  // flac-mp4 / aac-mp4 — это MP4-контейнер (m4a), а не «.flac»: Яндекс отдаёт lossless во flac-mp4
  if (c === 'flac') return 'flac';
  if (c === 'mp3') return 'mp3';
  if (c.includes('mp4') || c.includes('aac')) return 'm4a';
  if (c === 'opus' || c === 'vorbis' || c === 'ogg') return 'ogg';
  if (c === 'flac-mp4' || c.startsWith('flac')) return 'flac';
  return 'mp3';
}

export function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

export function randomId(prefix = '') {
  return prefix + crypto.randomBytes(6).toString('hex');
}

/** JSON-ответ. */
export function sendJson(res, code, obj, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    ...extraHeaders,
  });
  res.end(body);
}

export class HttpError extends Error {
  constructor(code, message) {
    super(message);
    this.status = code;
  }
}

export async function readJsonBody(req, limit = 2 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, 'Слишком большой запрос');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'Некорректный JSON');
  }
}
