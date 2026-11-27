import { _electron as electron, expect } from '@playwright/test';
import { DatabaseSync } from 'node:sqlite';
import { mkdir, mkdtemp, readdir } from 'node:fs/promises';
import path from 'node:path';

await mkdir('artifacts', { recursive: true });
const directory = await mkdtemp(path.resolve('artifacts/desktop-smoke-'));
const databasePath = path.join(directory, 'hora.db');
const legacy = new DatabaseSync(databasePath);
legacy.exec("CREATE TABLE boards (id TEXT PRIMARY KEY,title TEXT NOT NULL,color TEXT,is_pinned INTEGER,created_at INTEGER); CREATE TABLE notes (id TEXT PRIMARY KEY,board_id TEXT,title TEXT,content TEXT,type TEXT,is_pinned INTEGER,created_at INTEGER,updated_at INTEGER); INSERT INTO boards VALUES ('legacy-board','An existing collection','#477869',0,0); INSERT INTO notes VALUES ('legacy-note','legacy-board','An existing note','Keep these words exactly.','note',0,0,0);"); legacy.close();
const environment = { ...process.env, HORA_SMOKE_TEST: '1', HORA_DB_PATH: databasePath };
delete environment.ELECTRON_RUN_AS_NODE; delete environment.VITE_DEV_SERVER_URL;
let app;
try {
  app = await electron.launch({ args: ['.'], env: environment, timeout: 20000 });
  app.process().stderr.on('data', data => process.stderr.write(data));
  const page = await app.firstWindow({ timeout: 20000 });
  await expect(page.getByRole('heading', { name: /Good / })).toBeVisible();
  const original = await page.evaluate(() => window.electronAPI.getWorkspace());
  expect(original.boards[0].items[0].content).toBe('Keep these words exactly.');
  expect((await readdir(directory)).some(file => file.includes('before-studio'))).toBe(true);
  const ids = await page.evaluate(async () => {
    const api = window.electronAPI;
    const board = await api.saveBoard({ title: 'Desktop test', width: 640, height: 400 });
    const note = await api.saveNote({ boardId: board, title: 'Native writing', content: 'SQLite, through the isolated preload.', tags: ['native'] });
    const protocol = await api.saveProtocol({ title: 'Test habit', targetDays: 5 });
    const today = new Date(); const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    await api.setLog({ protocolId: protocol, date, status: 'done' }); await api.setLog({ protocolId: protocol, date, status: 'rest' });
    const daily = await api.dailyNote(date); if (daily !== await api.dailyNote(date)) throw new Error('Duplicate daily note.');
    return { board, note, protocol };
  });
  await page.reload();
  const saved = await page.evaluate(() => window.electronAPI.getWorkspace());
  expect(saved.boards.find(board => board.id === ids.board).items[0].content).toBe('SQLite, through the isolated preload.');
  expect(saved.protocols.find(protocol => protocol.id === ids.protocol).logs.map(log => log.status)).toEqual(['rest']);
  await page.evaluate(id => window.electronAPI.deleteBoard(id), ids.board);
  expect((await readdir(directory)).some(file => file.includes('before-delete'))).toBe(true);
  await app.close(); app = null;
  const reopened = new DatabaseSync(databasePath); expect(reopened.prepare("SELECT content FROM notes WHERE id='legacy-note'").get().content).toBe('Keep these words exactly.'); reopened.close();
  console.log('Desktop smoke passed: file routing, preload bridge, legacy migration and backup, SQLite CRUD, daily uniqueness, log replacement, deletion backup, and persistence.');
  console.log(`Isolated test database: ${databasePath}`);
} finally { if (app) await app.close(); }
