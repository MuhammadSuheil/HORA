// Checks the packaged build in release/win-unpacked (run `npm run dist` first) against a throwaway database:
// the bundled native SQLite module loads, data persists, images stream over hora-asset://, and the version is right.
import { _electron as electron, expect } from '@playwright/test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const executablePath = path.resolve('release/win-unpacked/HORA.exe');
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const directory = await mkdtemp(path.join(os.tmpdir(), 'hora-package-'));
const env = { ...process.env, HORA_SMOKE_TEST: '1', HORA_DB_PATH: path.join(directory, 'hora.db') };
delete env.ELECTRON_RUN_AS_NODE; delete env.VITE_DEV_SERVER_URL;
let app;
try {
  app = await electron.launch({ executablePath, env, timeout: 30000 });
  expect(await app.evaluate(({ app }) => app.isPackaged)).toBe(true);
  const page = await app.firstWindow();
  await expect(page.getByRole('heading', { name: /Good / })).toBeVisible({ timeout: 20000 });
  const result = await page.evaluate(async () => {
    const api = window.electronAPI; const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    const board = await api.saveBoard({ title: 'Packaged' });
    await api.saveNote({ boardId: board, title: 'Written in the installed app', content: 'Native SQLite works.' });
    const image = await api.saveNote({ boardId: board, type: 'attachment', title: 'pixel.png', content: png });
    const items = (await api.getWorkspace()).boards.flatMap(entry => entry.items);
    const url = items.find(item => item.id === image).content;
    const width = await new Promise(resolve => { const img = new Image(); img.onload = () => resolve(img.naturalWidth); img.onerror = () => resolve(0); img.src = url; });
    return { notes: items.length, url, width };
  });
  expect(result).toMatchObject({ notes: 2, width: 1 });
  expect(result.url.startsWith('hora-asset://')).toBe(true);
  await page.evaluate(() => { location.hash = '#/settings'; });
  await expect(page.getByText(`Version ${version}`)).toBeVisible();
  console.log(`Package smoke passed: HORA ${version} (packaged) — native SQLite, persistence, image protocol, and version.`);
} finally {
  if (app) await app.close().catch(() => undefined);
  await rm(directory, { recursive: true, force: true }).catch(() => undefined);
}
