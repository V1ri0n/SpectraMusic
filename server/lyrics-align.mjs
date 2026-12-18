/**
 * Выравнивание произвольного текста песни по аудио.
 *
 * Whisper.cpp отдаёт поток слов с временами (JSON `-ojf`); здесь этот поток сопоставляется
 * с предоставленным пользователем текстом динамическим программированием (Needleman–Wash),
 * а для каждой строки берётся время её первого уверенно совпавшего слова. Пропущенные
 * Whisper слова не ломают текст: строки без совпадений интерполируются между соседними.
 *
 * Модуль не запускает Whisper и ничего не пишет на диск — только чистые функции.
 */

/** Нормализация слова для сравнения: регистр, ё, апострофы, пунктуация. */
export function lyricNormWord(raw) {
  return String(raw || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[’'`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Разбивает строку на нормализованные слова (дефисы и прочая пунктуация → пробел). */
export function lyricWords(line) {
  const n = lyricNormWord(line);
  return n ? n.split(/\s+/).filter(Boolean) : [];
}

/** Собирает слова с временами из JSON whisper.cpp `-ojf`. */
export function wordsFromWhisper(json) {
  const words = [];
  let cur = null;
  const finish = () => {
    if (!cur) return;
    for (const piece of lyricWords(cur.text)) words.push({ w: piece, start: cur.start, end: cur.end });
    cur = null;
  };
  const segs = Array.isArray(json?.transcription) ? json.transcription : [];
  for (const seg of segs) {
    for (const tok of seg.tokens || []) {
      const raw = String(tok?.text || '');
      const s = raw.trim();
      if (!s) continue;
      if (/^\[_/.test(s)) continue; // [_BEG_], [_TT_...] и прочие служебные
      const from = Number(tok?.offsets?.from);
      const to = Number(tok?.offsets?.to);
      const start = Number.isFinite(from) ? from / 1000 : (cur ? cur.end : 0);
      const end = Number.isFinite(to) ? to / 1000 : start;
      if (!/[\p{L}\p{N}]/u.test(s)) {
        if (cur) cur.end = end; // пунктуация не начинает новое слово
        continue;
      }
      const startsNew = /^\s/.test(raw) && cur && /[\p{L}\p{N}]/u.test(cur.text);
      if (startsNew) finish();
      if (!cur) cur = { text: s, start, end };
      else {
        cur.text += (startsNew ? ' ' : '') + s;
        cur.end = end;
      }
    }
  }
  finish();
  return words;
}

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = new Uint16Array(n + 1);
  let cur = new Uint16Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}

function wordSimilarity(a, b) {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const max = Math.max(a.length, b.length), min = Math.min(a.length, b.length);
  if (max <= 2) return 0;
  if (min / max < 0.5) return 0;
  const d = levenshtein(a, b);
  return 1 - d / max;
}

const PAIR_EXACT = 30;
const PAIR_FUZZY = 20;
const PAIR_MISMATCH = -12;
const GAP = -7;
const FUZZY_MIN = 0.72;

/** Строит соответствие «слова пользовательского текста → слова Whisper». */
export function matchWords(userWords, whisperWords) {
  const m = userWords.length, n = whisperWords.length;
  if (!m || !n) return [];
  const cols = n + 1;
  const dp = new Int32Array((m + 1) * cols);
  const trace = new Uint8Array((m + 1) * cols); // 1=diag, 2=up (skip user), 3=left (skip whisper)
  for (let i = 1; i <= m; i++) { dp[i * cols] = i * GAP; trace[i * cols] = 2; }
  for (let j = 1; j <= n; j++) { dp[j] = j * GAP; trace[j] = 3; }
  const simCache = new Map();
  for (let i = 1; i <= m; i++) {
    const uw = userWords[i - 1].w;
    for (let j = 1; j <= n; j++) {
      const ww = whisperWords[j - 1].w;
      const key = uw + '\u0000' + ww;
      let sim = simCache.get(key);
      if (sim === undefined) { sim = wordSimilarity(uw, ww); simCache.set(key, sim); }
      const pair = sim >= 0.999 ? PAIR_EXACT : (sim >= FUZZY_MIN ? PAIR_FUZZY : PAIR_MISMATCH);
      const diag = dp[(i - 1) * cols + j - 1] + pair;
      const up = dp[(i - 1) * cols + j] + GAP;
      const left = dp[i * cols + j - 1] + GAP;
      // при равенстве предпочитаем совпадение, но не ошибочную пару
      if (diag >= up && diag >= left && sim >= FUZZY_MIN) { dp[i * cols + j] = diag; trace[i * cols + j] = 1; }
      else if (up >= left) { dp[i * cols + j] = up; trace[i * cols + j] = 2; }
      else { dp[i * cols + j] = left; trace[i * cols + j] = 3; }
    }
  }
  const out = [];
  let i = m, j = n;
  while (i > 0 && j > 0) {
    const t = trace[i * cols + j];
    if (t === 1) {
      const sim = wordSimilarity(userWords[i - 1].w, whisperWords[j - 1].w);
      if (sim >= FUZZY_MIN) out.push({ ui: i - 1, wi: j - 1, sim });
      i--; j--;
    } else if (t === 2) i--;
    else j--;
  }
  out.reverse();
  return out;
}

/**
 * @param {string} text обычный текст (строки); LRC-метки, если есть, сохраняются как есть
 * @param {Array<{w:string,start:number,end:number}>} whisperWords
 * @param {{duration?:number}} opts
 * @returns {{synced:boolean,lines:Array<{t:number|null,text:string}>,stats:object}}
 */
export function alignLyricsToWords(text, whisperWords, opts = {}) {
  const rawLines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const items = [];
  for (const raw of rawLines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^\[[^\]]+\]$/.test(line)) continue; // [Куплет], [Chorus] и прочие заголовки
    if (/^\[(ar|al|ti|by|re|ve|length|offset|lang|tool):/i.test(line)) continue;
    const ws = lyricWords(line);
    if (ws.length) items.push({ text: line, ws });
  }
  if (!items.length) return { synced: false, lines: [], stats: { lines: 0, matchedWords: 0 } };

  const userWords = [];
  const lineStart = [];
  for (let li = 0; li < items.length; li++) {
    lineStart.push(userWords.length);
    for (const w of items[li].ws) userWords.push({ w, li });
  }
  const matches = matchWords(userWords, whisperWords);
  const firstByLine = new Map();
  const matchedUserSet = new Set();
  for (const m of matches) {
    matchedUserSet.add(m.ui);
    if (!firstByLine.has(userWords[m.ui].li)) firstByLine.set(userWords[m.ui].li, m);
  }
  const duration = Number(opts.duration) || 0;
  const times = new Array(items.length).fill(null);
  const SEC_PER_WORD = 0.32;
  for (let li = 0; li < items.length; li++) {
    const m = firstByLine.get(li);
    if (!m) continue;
    const before = m.ui - lineStart[li];
    const t = whisperWords[m.wi].start - Math.min(2.5, before * SEC_PER_WORD);
    times[li] = Math.max(0, t);
  }
  // строки без совпадений — интерполируем между соседними определёнными временами
  let prevKnown = -1;
  for (let li = 0; li < items.length; li++) {
    if (times[li] != null) {
      if (prevKnown < 0) {
        // до первого совпадения: распределяем от 0 до найденного времени
        for (let k = 0; k < li; k++) times[k] = li === 0 ? 0 : (times[li] * k) / li;
      }
      prevKnown = li;
    } else if (prevKnown >= 0) {
      let nextKnown = -1;
      for (let k = li + 1; k < items.length; k++) if (times[k] != null) { nextKnown = k; break; }
      if (nextKnown >= 0) {
        const span = nextKnown - prevKnown;
        for (let k = prevKnown + 1; k < nextKnown; k++) times[k] = times[prevKnown] + ((times[nextKnown] - times[prevKnown]) * (k - prevKnown)) / span;
      } else {
        // после последнего совпадения: прибавляем по строке, оценивая длину по словам
        for (let k = prevKnown + 1; k < items.length; k++) {
          const prev = times[k - 1];
          times[k] = prev + Math.max(1.2, Math.min(6, items[k - 1].ws.length * SEC_PER_WORD + 0.5));
        }
      }
    }
  }
  if (times.every((t) => t == null)) {
    // Whisper не распознал ни слова: равномерно по длительности — честно помечаем, что это оценка
    const dur = duration || items.length * 3;
    for (let li = 0; li < items.length; li++) times[li] = (dur * li) / Math.max(1, items.length);
  }
  let last = -1;
  for (let li = 0; li < items.length; li++) {
    let t = Number.isFinite(times[li]) ? times[li] : (last < 0 ? 0 : last + 2);
    if (last >= 0 && t < last + 0.15) t = last + 0.15;
    if (duration && t > Math.max(0, duration - 0.3)) t = Math.max(0, duration - 0.3);
    times[li] = t; last = t;
  }
  const matchedLines = items.filter((_, li) => firstByLine.has(li)).length;
  const unmatchedLines = [];
  for (let li = 0; li < items.length; li++) if (!firstByLine.has(li)) unmatchedLines.push(li + 1);
  return {
    synced: true,
    lines: items.map((it, li) => ({ t: Math.round(times[li] * 100) / 100, text: it.text })),
    stats: { lines: items.length, matchedLines, unmatchedLines, matchedWords: matches.length, whisperWords: whisperWords.length },
  };
}

/** LRC-представление для хранения/повторного использования (в том числе парсером web/app.js). */
export function toLrc(lines) {
  const fmt = (t) => {
    const cs = Math.max(0, Math.round(Number(t) * 100));
    const m = Math.floor(cs / 6000);
    const s = Math.floor((cs % 6000) / 100);
    const c = cs % 100;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
  };
  return lines.map((l) => `[${fmt(l.t)}] ${l.text}`).join('\n');
}
