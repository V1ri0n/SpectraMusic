// Сборка Android APK:  node android/build.mjs
// 1) копирует web/ в assets/www  2) раскладывает иконки  3) вызывает android-nogradle/build_apk.py
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const main = path.join(here, 'app', 'src', 'main');
const www = path.join(main, 'assets', 'www');

// 1. web -> assets/www
fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(www, { recursive: true });
// копируем web целиком: html, стили (включая ym-theme.css), скрипты, спрайт иконок и шрифты
fs.cpSync(path.join(root, 'web'), www, { recursive: true });

// 2. иконки
const iconDirs = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
for (const [name] of Object.entries(iconDirs)) {
  const dir = path.join(main, 'res', 'mipmap-' + name);
  fs.mkdirSync(dir, { recursive: true });
  const src = path.join(root, 'build', 'android', `ic_launcher-${name}.png`);
  if (!fs.existsSync(src)) { console.error('Нет иконки', src); process.exit(1); }
  fs.copyFileSync(src, path.join(dir, 'ic_launcher.png'));
}

// 3. APK
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = pkg.version;
const versionCode = Number(process.env.ANDROID_VERSION_CODE || pkg.androidVersionCode || 1);
const out = path.join(here, 'build', `SpectraMusic-${version}.apk`);
const tool = process.env.ANDROID_NOGRADLE_PY || path.join(here, 'tools', 'build_apk.py');
const jdk = process.env.ANDROID_JDK || 'C:\\Program Files\\Eclipse Adoptium\\jdk-17.0.1.12-hotspot';

// aapt2 не открывает пути с кириллицей, поэтому при необходимости проект собирается через ASCII-путь.
// ASCII-джанкшен C:\OffMusicAndroid → папка android. Он же виден в APK? Нет, только путь сборки.
let project = here;
if (/[^\x00-\x7f]/.test(here)) {
  project = 'C:\\OffMusicAndroid';
  try {
    const st = fs.lstatSync(project);
    if (!st.isSymbolicLink()) { console.error('Мешает существующая папка', project); process.exit(1); }
  } catch {
    fs.symlinkSync(here, project, 'junction');
  }
}
const r = spawnSync('python', [
  tool,
  '--project', project,
  '--package', 'com.offmusic.app',
  '--out', path.join(project, 'build', `SpectraMusic-${version}.apk`),
  '--min', '29',
  '--target', '34',
  '--version-code', String(versionCode),
  '--version-name', version,
  '--jdk', jdk,
  '--sdk', process.env.ANDROID_SDK || 'C:\\Android\\Sdk',
], { stdio: 'inherit', cwd: root });
if (r.status !== 0) process.exit(r.status || 1);
console.log('APK готов:', out);

// 4. APK для авто-обновления с телефона: кладём в build/apk (попадёт в Windows-сборку)
//    + info.json, из которого сервер отдаёт версию и размер через /api/ping и /api/apk.
import crypto from 'node:crypto';
const apkDir = path.join(root, 'build', 'apk');
fs.rmSync(apkDir, { recursive: true, force: true });
fs.mkdirSync(apkDir, { recursive: true });
const latest = path.join(apkDir, 'SpectraMusic.apk');
fs.copyFileSync(out, latest);
const buf = fs.readFileSync(out);
const info = {
  version,
  versionCode,
  size: buf.length,
  sha256: crypto.createHash('sha256').update(buf).digest('hex'),
  fileName: 'SpectraMusic.apk',
  builtAt: Date.now(),
};
fs.writeFileSync(path.join(apkDir, 'info.json'), JSON.stringify(info, null, 2), 'utf8');
console.log('APK для обновления с телефона:', latest, 'versionCode', versionCode, 'sha256', info.sha256.slice(0, 16) + '…');
