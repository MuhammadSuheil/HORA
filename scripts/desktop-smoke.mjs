import { _electron as electron, expect } from '@playwright/test';
import { DatabaseSync } from 'node:sqlite';
import { mkdir, mkdtemp, readdir, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';

await mkdir('artifacts', { recursive: true });
const directory = await mkdtemp(path.resolve('artifacts/desktop-smoke-'));
const databasePath = path.join(directory, 'hora.db');
const legacy = new DatabaseSync(databasePath);
legacy.exec("CREATE TABLE boards (id TEXT PRIMARY KEY,title TEXT NOT NULL,color TEXT,is_pinned INTEGER,created_at INTEGER); CREATE TABLE notes (id TEXT PRIMARY KEY,board_id TEXT,title TEXT,content TEXT,type TEXT,is_pinned INTEGER,created_at INTEGER,updated_at INTEGER); INSERT INTO boards VALUES ('legacy-board','An existing collection','#477869',0,0); INSERT INTO notes VALUES ('legacy-note','legacy-board','An existing note','Keep these words exactly.','note',0,0,0);"); legacy.close();
const environment = { ...process.env, HORA_SMOKE_TEST: '1', HORA_DB_PATH: databasePath };
delete environment.ELECTRON_RUN_AS_NODE; delete environment.VITE_DEV_SERVER_URL;
let app;
// A window size saved on a much larger monitor must come back fitted to this screen.
await writeFile(path.join(directory, 'window-state.json'), JSON.stringify({ x: 4000, y: 3000, width: 3200, height: 2100, maximized: false }));
try {
  app = await electron.launch({ args: ['.'], env: environment, timeout: 20000 });
  app.process().stderr.on('data', data => process.stderr.write(data));
  const page = await app.firstWindow({ timeout: 20000 });
  await expect(page.getByRole('heading', { name: /Good / })).toBeVisible();
  const placement = await app.evaluate(({ BrowserWindow, screen }) => { const bounds = BrowserWindow.getAllWindows()[0].getBounds(); return { bounds, area: screen.getDisplayMatching(bounds).workArea }; });
  const { bounds, area } = placement;
  expect(bounds.width).toBeLessThanOrEqual(Math.min(1280, area.width)); expect(bounds.height).toBeLessThanOrEqual(Math.min(820, area.height));
  expect(bounds.x).toBeGreaterThanOrEqual(area.x); expect(bounds.y).toBeGreaterThanOrEqual(area.y);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(area.x + area.width); expect(bounds.y + bounds.height).toBeLessThanOrEqual(area.y + area.height);
  // Showing Up: hovering a day grows it, which must not bring up a scrollbar that squeezes the grid. Real Windows
  // scrollbars take room (the browser tests' overlay scrollbars don't), and hover needs a visible window.
  await app.evaluate(({ BrowserWindow }) => { const window = BrowserWindow.getAllWindows()[0]; window.setBounds({ width: 1280, height: 820 }); window.showInactive(); });
  const heatmap = page.locator('.dashboard-bottom .heatmap-scroll'); const cells = page.locator('.dashboard-bottom .heat-cell'); const count = await cells.count();
  for (const index of [6, count - 1, 0]) {
    await cells.nth(index).hover(); await page.waitForTimeout(350);
    expect(await heatmap.evaluate(element => [element.offsetHeight, element.offsetWidth]), `hovering day ${index}`).toEqual(await heatmap.evaluate(element => [element.clientHeight, element.clientWidth]));
  }
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].hide());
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
  // Images are served over hora-asset:// (not inlined), still render, and cannot be overwritten by their own URL.
  const image = await page.evaluate(async board => {
    const api = window.electronAPI; const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    const id = await api.saveNote({ boardId: board, type: 'attachment', title: 'pixel.png', content: png });
    const find = async () => (await api.getWorkspace()).boards.flatMap(entry => entry.items).find(item => item.id === id);
    const before = await find();
    await api.saveNote({ id, title: 'renamed.png', content: before.content });
    const after = await find();
    const loaded = await new Promise(resolve => { const img = new Image(); img.onload = () => resolve(img.naturalWidth); img.onerror = () => resolve(0); img.src = after.content; });
    return { url: before.content, sameImage: after.content.split('?')[0] === before.content.split('?')[0], title: after.title, width: loaded };
  }, ids.board);
  expect(image.url.startsWith('hora-asset://attachment/')).toBe(true);
  expect(image).toMatchObject({ sameImage: true, title: 'renamed.png', width: 1 });
  // Trackers: one check-in per day and slot; removing an option removes the entries that used it (after a backup).
  const tracker = await page.evaluate(async () => {
    const api = window.electronAPI; const today = new Date(); const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const mosque = { id: 'mosque', label: 'Mosque', color: '#34c759', counts: true }; const home = { id: 'home', label: 'Home', color: '#007aff', counts: true };
    const id = await api.saveTracker({ title: 'Prayer', mode: 'daily', color: '#34c759', icon: 'moon', slots: [{ id: 'fajr', label: 'Fajr' }, { id: 'isha', label: 'Isha' }], options: [mosque, home] });
    const first = await api.saveTrackerEntry({ trackerId: id, date, slotId: 'fajr', optionId: 'home' });
    const again = await api.saveTrackerEntry({ trackerId: id, date, slotId: 'fajr', optionId: 'mosque' });
    await api.saveTrackerEntry({ trackerId: id, date, slotId: 'isha', optionId: 'home' });
    const future = await api.saveTrackerEntry({ trackerId: id, date: '2999-01-01', slotId: 'fajr', optionId: 'mosque' }).then(() => 'saved', error => String(error));
    await api.saveTracker({ id, options: [mosque] });
    const list = await api.saveTracker({ title: 'Job applications', mode: 'list', color: '#5856d6', icon: 'briefcase', slots: [], options: [{ id: 'applied', label: 'Applied', color: '#007aff', counts: false }] });
    await api.saveTrackerEntry({ trackerId: list, title: 'Acme', optionId: 'applied', date: '2999-01-01', note: 'Interview later' });
    return { id, list, sameEntry: first === again, future };
  });
  // Linked files: stored as a full path, checked for existence, never launched when they are programs.
  const pdf = path.join(directory, 'Quarterly report.pdf'); await writeFile(pdf, '%PDF-1.4 test');
  const program = path.join(directory, 'setup.exe'); await writeFile(program, 'MZ');
  const links = await page.evaluate(async ({ board, pdf, program }) => {
    const api = window.electronAPI;
    const file = await api.saveNote({ boardId: board, type: 'file', title: 'Quarterly report.pdf', content: pdf });
    const exe = await api.saveNote({ boardId: board, type: 'file', title: 'setup.exe', content: program });
    const relative = await api.saveNote({ boardId: board, type: 'file', title: 'x.pdf', content: 'docs\\x.pdf' }).then(() => 'saved', error => String(error));
    const blocked = await api.openFile(exe).then(() => 'opened', error => String(error));
    const notLinked = await api.openFile(board).then(() => 'opened', error => String(error));
    return { file, exe, relative, blocked, notLinked, info: await api.fileInfo([file]) };
  }, { board: ids.board, pdf, program });
  expect(links.relative).toContain('full location'); expect(links.blocked).toContain('aren’t opened'); expect(links.notLinked).toContain('no longer in your workspace');
  expect(links.info).toEqual([{ id: links.file, exists: true, size: 13 }]);
  await unlink(pdf);
  expect(await page.evaluate(id => window.electronAPI.fileInfo([id]), links.file)).toEqual([{ id: links.file, exists: false, size: 0 }]);
  expect(await page.evaluate(id => window.electronAPI.openFile(id).then(() => 'opened', error => String(error)), links.file)).toContain('moved or deleted');
  expect(tracker.sameEntry).toBe(true); expect(tracker.future).toContain('Future days');
  await page.reload();
  const saved = await page.evaluate(() => window.electronAPI.getWorkspace());
  expect(saved.trackers.find(entry => entry.id === tracker.id).entries.map(entry => `${entry.slotId}:${entry.optionId}`)).toEqual(['fajr:mosque']);
  expect(saved.trackers.find(entry => entry.id === tracker.list).entries[0]).toMatchObject({ title: 'Acme', date: '2999-01-01', note: 'Interview later' });
  expect(saved.boards.find(board => board.id === ids.board).items[0].content).toBe('SQLite, through the isolated preload.');
  expect(saved.protocols.find(protocol => protocol.id === ids.protocol).logs.map(log => log.status)).toEqual(['rest']);
  await page.evaluate(id => window.electronAPI.deleteBoard(id), ids.board);
  expect((await readdir(directory)).some(file => file.includes('before-delete'))).toBe(true);
  await app.close(); app = null;
  const reopened = new DatabaseSync(databasePath); expect(reopened.prepare("SELECT content FROM notes WHERE id='legacy-note'").get().content).toBe('Keep these words exactly.'); reopened.close();
  // A tray action survives the restart from tray-only into the full app (carried as --hora-command).
  app = await electron.launch({ args: ['.', '--hora-command=new-note'], env: environment, timeout: 20000 });
  const woken = await app.firstWindow({ timeout: 20000 });
  await expect(woken.getByRole('heading', { name: 'New Note' })).toBeVisible({ timeout: 15000 });
  await app.close(); app = null;
  console.log('Desktop smoke passed: file routing, preload bridge, legacy migration and backup, SQLite CRUD, image protocol and attachment guard, daily uniqueness, log replacement, trackers, linked files, window fitted to the screen, deletion backup, persistence, and tray actions across a restart.');
  console.log(`Isolated test database: ${databasePath}`);
} finally { if (app) await app.close(); }
