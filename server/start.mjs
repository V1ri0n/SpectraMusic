// Запуск сервера Spectra Music без Electron:  node server/start.mjs
import { createApp } from './app.mjs';
import { defaultDataDir } from './config.mjs';
import { lanAddresses } from './app.mjs';

const dataDir = defaultDataDir();
const app = await createApp({ dataDir });
console.log(`Spectra Music ${app.runtime.port}: http://127.0.0.1:${app.runtime.port}/`);
for (const a of lanAddresses()) console.log(`  для телефона: http://${a.address}:${app.runtime.port}/`);
console.log(`  данные: ${dataDir}`);
console.log(`  музыка: ${app.cfg.roots.join('; ')}`);

const stop = async () => { try { app.shutdown(); } catch { /* ignore */ } process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
