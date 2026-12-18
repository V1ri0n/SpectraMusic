// Spectra Music — Electron desktop shell.
// Запускает встроенный сервер (server/app.mjs) и открывает интерфейс в окне приложения.
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

app.setName('Spectra Music');
// Данные (config.json, library.json, обложки) — в %APPDATA%\SpectraMusic, туда же Chromium кладёт кэш.
// OFFMUSIC_DATA позволяет держать данные в другом месте (портативный режим / тесты).
const dataDir = process.env.OFFMUSIC_DATA ? path.resolve(process.env.OFFMUSIC_DATA) : path.join(app.getPath('appData'), 'SpectraMusic');
// Переезд с прежнего имени приложения: копируем настройки, базу и обложки из %APPDATA%\OffMusic.
if (!process.env.OFFMUSIC_DATA) {
  try {
    const oldDir = path.join(app.getPath('appData'), 'OffMusic');
    if (!fs.existsSync(path.join(dataDir, 'config.json')) && fs.existsSync(path.join(oldDir, 'config.json'))) {
      fs.mkdirSync(dataDir, { recursive: true });
      for (const item of ['config.json', 'library.json', 'covers']) {
        const src = path.join(oldDir, item);
        if (fs.existsSync(src)) fs.cpSync(src, path.join(dataDir, item), { recursive: true });
      }
      console.log('[main] данные перенесены из', oldDir, 'в', dataDir);
    }
  } catch (e) { console.error('[main] миграция данных:', e.message); }
}
try { fs.mkdirSync(dataDir, { recursive: true }); } catch (e) { console.error('[main] mkdir:', e.message); }
app.setPath('userData', dataDir);

let mainWindow = null;
let offmusic = null;
let quitting = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  // Музыкальный плеер: следующий трек очереди должен начинаться без дополнительного клика.
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

  app.whenReady().then(start).catch((e) => {
    console.error('[main] не удалось запуститься:', e);
    dialog.showErrorBox('Spectra Music', 'Не удалось запустить приложение:\n' + (e && e.message ? e.message : String(e)));
    app.quit();
  });

  app.on('window-all-closed', () => {
    app.quit();
  });

  app.on('before-quit', () => {
    quitting = true;
    try { offmusic && offmusic.shutdown(); } catch { /* ignore */ }
  });
}

async function start() {
  const root = path.join(__dirname, '..');
  const mod = await import(pathToFileURL(path.join(root, 'server', 'app.mjs')).href);
  offmusic = await mod.createApp({ dataDir: app.getPath('userData'), webDir: path.join(root, 'web') });
  console.log('[main] Spectra Music сервер слушает порт', offmusic.runtime.port, 'данные:', app.getPath('userData'));
  createWindow();
}

function createWindow() {
  const root = path.join(__dirname, '..');
  const iconPath = path.join(root, 'build', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1420,
    height: 900,
    minWidth: 1000,
    minHeight: 640,
    backgroundColor: '#000000',
    title: 'Spectra Music',
    show: false,
    // Как в Яндекс Музыке: системный заголовок окна скрыт; кнопки — поверх чёрной шапки
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#000000', symbolColor: '#ffffff', height: 32 },
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });
  Menu.setApplicationMenu(null);
  mainWindow.setMenuBarVisibility(false);

  const port = offmusic.runtime.port;
  const appOrigin = `http://127.0.0.1:${port}`;

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => { mainWindow = null; });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(appOrigin)) {
      e.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url).catch(() => {});
    }
  });

  // Полезные клавиши даже без меню
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const key = (input.key || '').toLowerCase();
    if (input.key === 'F5' || (input.control && key === 'r')) {
      mainWindow.webContents.reload();
      event.preventDefault();
    } else if (input.key === 'F12' || (input.control && input.shift && key === 'i')) {
      mainWindow.webContents.toggleDevTools();
      event.preventDefault();
    } else if (input.control && input.shift && key === 'f') {
      mainWindow.webContents.executeJavaScript("document.querySelector('#searchInput') && document.querySelector('#searchInput').focus()").catch(() => {});
      event.preventDefault();
    }
  });

  mainWindow.loadURL(appOrigin + '/');
}

// ---------- IPC для преload-моста ----------
ipcMain.handle('choose-folder', async () => {
  if (!mainWindow) return null;
  const r = await dialog.showOpenDialog(mainWindow, {
    title: 'Папка с музыкой',
    properties: ['openDirectory', 'createDirectory'],
  });
  return r.canceled || !r.filePaths.length ? null : r.filePaths[0];
});

ipcMain.handle('open-external', async (_ev, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
    try { await shell.openExternal(url); return true; } catch { return false; }
  }
  return false;
});

ipcMain.handle('get-desktop-info', () => ({
  version: app.getVersion(),
  dataDir: app.getPath('userData'),
  platform: process.platform,
}));

ipcMain.handle('toggle-fullscreen', (ev) => {
  const w = BrowserWindow.fromWebContents(ev.sender) || mainWindow;
  if (!w) return false;
  w.setFullScreen(!w.isFullScreen());
  return w.isFullScreen();
});

ipcMain.handle('set-ui-theme', (ev, theme) => {
  const w = BrowserWindow.fromWebContents(ev.sender) || mainWindow;
  if (!w) return false;
  const dark = theme === 'clay-dark' || theme === 'dark';
  const bg = dark ? '#1b1815' : '#e5e4e1';
  const symbol = dark ? '#f1ece4' : '#2d2a26';
  try { w.setBackgroundColor(bg); } catch { /* ignore */ }
  try { w.setTitleBarOverlay({ color: bg, symbolColor: symbol, height: 32 }); } catch { /* ignore */ }
  return true;
});
