// Сборка portable-версии для Windows:  node build/package.mjs
// Результат: dist/SpectraMusic-win32-x64/SpectraMusic.exe (затем папка пакуется в zip на рабочий стол).
import { packager } from '@electron/packager';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

const ignore = [
  /^\/_test($|\/)/,
  /^\/release-assets($|\/)/,
  /^\/_research($|\/)/,
  /^\/archive($|\/)/,
  /^\/dist($|\/)/,
  /^\/android($|\/)/,
  /^\/data($|\/)/,
  /^\/build\/android($|\/)/,
  /^\/build\/.*\.(log|txt)$/,
  /^\/README\.md$/,
  /^\/\.git($|\/)/,
];

const packagerOpts = {
  dir: root,
  out: path.join(root, 'dist'),
  name: 'SpectraMusic',
  executableName: 'SpectraMusic',
  appVersion: pkg.version,
  platform: 'win32',
  arch: 'x64',
  icon: path.join(root, 'build', 'icon.ico'),
  overwrite: true,
  asar: false,
  prune: true,
  ignore,
  win32metadata: {
    CompanyName: 'Spectra Music',
    FileDescription: 'Spectra Music — личная музыкальная библиотека',
    ProductName: 'Spectra Music',
    OriginalFilename: 'SpectraMusic.exe',
    InternalName: 'SpectraMusic',
  },
  quiet: false,
};
// Локальный кэш Electron используется, если он есть; в чистом клоне packager скачает его сам.
const localElectronZip = path.join(root, '_research', 'electron-v45.7.0-win32-x64.zip');
if (fs.existsSync(localElectronZip)) packagerOpts.electronZipDir = path.dirname(localElectronZip);
const appPaths = await packager(packagerOpts);
console.log('Готово:', appPaths);
