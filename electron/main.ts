import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFile, writeFile, stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { eq, and, inArray } from 'drizzle-orm';
import { openDatabase } from '../db/index';
import { users, protocols, protocolLogs, boards, notes } from '../db/schema';
import type { Item, Workspace, User } from '../src/lib/model';
import { DEFAULT_USER } from '../src/lib/model';
import { localDate } from '../src/lib/dates';
import { record, text, color, day, choice, number, boolean, validateBackup } from '../src/lib/validation';

const dirname = path.dirname(fileURLToPath(import.meta.url));
let mainWindow: BrowserWindow | null = null;
const rendererFile = path.join(dirname, '../dist/index.html');
const rendererURL = pathToFileURL(rendererFile).href;
const developmentURL = process.env.VITE_DEV_SERVER_URL;
const dbPath = process.env.HORA_DB_PATH || (app.isPackaged ? path.join(app.getPath('userData'), 'hora.db') : path.join(dirname, '../hora.db'));
if (process.env.HORA_SMOKE_TEST === '1') app.setPath('userData', path.dirname(dbPath));

function createWindow() {
  mainWindow = new BrowserWindow({ width: 1440, height: 960, minWidth: 800, minHeight: 600, frame: false, backgroundColor: '#f6f5f0', show: process.env.HORA_SMOKE_TEST !== '1',
    webPreferences: { preload: path.join(dirname, 'preload.js'), nodeIntegration: false, contextIsolation: true, sandbox: true },
    icon: path.join(dirname, '../dist/ICON_PRIMARY.png'),
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = developmentURL ? new URL(url).origin === new URL(developmentURL).origin : url.split('#')[0] === rendererURL;
    if (!allowed) event.preventDefault();
  });
  if (developmentURL) void mainWindow.loadURL(developmentURL); else void mainWindow.loadFile(rendererFile);
}

app.whenReady().then(async () => {
  const { db, sqlite } = await openDatabase(dbPath);
  const validSender = (event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) => {
    if (!mainWindow || event.sender !== mainWindow.webContents || event.senderFrame !== mainWindow.webContents.mainFrame) throw new Error('Unknown window.');
    const url = event.senderFrame?.url || '';
    if (developmentURL ? new URL(url).origin !== new URL(developmentURL).origin : url.split('#')[0] !== rendererURL) throw new Error('Unknown page.');
  };
  const handle = (name: string, fn: (data: unknown) => unknown) => ipcMain.handle(name, (event, data: unknown) => { validSender(event); return fn(data); });
  for (const command of ['minimize', 'maximize', 'close'] as const) ipcMain.on(`window:${command}`, event => {
    validSender(event);
    if (command === 'maximize') { if (mainWindow?.isMaximized()) mainWindow.unmaximize(); else mainWindow?.maximize(); }
    else mainWindow?.[command]();
  });
  const workspace = (): Workspace => {
    const user = db.select().from(users).get();
    const allNotes = db.select().from(notes).all(); const logs = db.select().from(protocolLogs).all();
    return {
      user: { name: user?.name || '', bio: user?.bio || '', theme: (user?.theme || 'light') as User['theme'], accent: user?.accent || DEFAULT_USER.accent },
      boards: db.select().from(boards).orderBy(boards.orderIndex).all().map(board => ({
        ...board, isPinned: !!board.isPinned, orderIndex: board.orderIndex || 0, width: board.width || 320, height: board.height || 300,
        items: allNotes.filter(note => note.boardId === board.id).map(note => ({ ...note, content: note.content || '', isPinned: !!note.isPinned, isDone: !!note.isDone, type: note.type as Item['type'], priority: (note.priority || 'None') as Item['priority'], tags: JSON.parse(note.tags || '[]') as string[] })),
      })),
      protocols: db.select().from(protocols).all().map(protocol => ({ ...protocol, logs: [...new Map(logs.filter(log => log.protocolId === protocol.id).map(log => [log.date, { date: log.date, status: choice(log.status, ['done', 'missed', 'rest', 'none']) }])).values()] })),
    };
  };
  const backup = async (reason: string) => { const destination = `${dbPath}.${reason}-${Date.now()}.bak`; await sqlite.backup(destination); return destination; };
  handle('workspace:get', () => workspace());
  handle('board:save', input => {
    const data = record(input); const id = data.id ? text(data.id, 200) : randomUUID();
    const existing = db.select().from(boards).where(eq(boards.id, id)).get();
    const patch = { title: data.title === undefined ? existing?.title || 'Untitled board' : text(data.title).trim() || 'Untitled board',
      color: data.color === undefined ? existing?.color || '#477869' : color(data.color),
      isPinned: data.isPinned === undefined ? !!existing?.isPinned : boolean(data.isPinned),
      width: data.width === undefined ? existing?.width || 320 : number(data.width, 160, 2000),
      height: data.height === undefined ? existing?.height || 300 : number(data.height, 100, 10000) };
    if (existing) db.update(boards).set(patch).where(eq(boards.id, id)).run();
    else db.insert(boards).values({ id, ...patch, orderIndex: db.select().from(boards).all().length }).run();
    return id;
  });
  handle('board:delete', async input => {
    const id = text(input, 200); await backup('before-delete');
    db.transaction(tx => { tx.delete(notes).where(eq(notes.boardId, id)).run(); tx.delete(boards).where(eq(boards.id, id)).run(); });
  });
  handle('board:reorder', input => {
    if (!Array.isArray(input)) throw new Error('Invalid order.'); const ids = input.map(id => text(id, 200));
    const existing = db.select({ id: boards.id }).from(boards).all();
    if (new Set(ids).size !== existing.length || ids.length !== existing.length || existing.some(board => !ids.includes(board.id))) throw new Error('Board order is out of date.');
    db.transaction(tx => ids.forEach((id, orderIndex) => tx.update(boards).set({ orderIndex }).where(eq(boards.id, id)).run()));
  });
  handle('note:save', input => {
    const data = record(input); const id = data.id ? text(data.id, 200) : randomUUID();
    const existing = db.select().from(notes).where(eq(notes.id, id)).get();
    const boardId = data.boardId === undefined ? existing?.boardId : text(data.boardId, 200);
    if (!boardId || !db.select().from(boards).where(eq(boards.id, boardId)).get()) throw new Error('Choose a board.');
    const parentId = data.parentId === undefined ? existing?.parentId || null : data.parentId === null ? null : text(data.parentId, 200);
    if (existing?.type === 'folder' && (parentId !== existing.parentId || boardId !== existing.boardId)) throw new Error('Move the contents of this folder first.');
    if (parentId) {
      const parent = db.select().from(notes).where(eq(notes.id, parentId)).get();
      if (parentId === id || !parent || parent.type !== 'folder' || parent.boardId !== boardId) throw new Error('Invalid parent folder.');
    }
    const tags = data.tags === undefined ? existing?.tags || '[]' : (() => { if (!Array.isArray(data.tags) || data.tags.length > 20) throw new Error('Use up to 20 tags.'); return JSON.stringify([...new Set(data.tags.map(tag => text(tag, 100).trim()).filter(Boolean))]); })();
    const deadline = data.deadline === undefined ? existing?.deadline || null : data.deadline === null ? null : text(data.deadline, 100);
    if (deadline && Number.isNaN(Date.parse(deadline))) throw new Error('Invalid deadline.');
    const patch = { boardId, parentId, title: data.title === undefined ? existing?.title || 'Untitled' : text(data.title).trim() || 'Untitled',
      content: data.content === undefined ? existing?.content || '' : text(data.content, 32 * 1024 * 1024),
      type: existing?.type || choice(data.type || 'note', ['note', 'todo', 'folder', 'attachment']),
      priority: data.priority === undefined ? existing?.priority || 'None' : choice(data.priority, ['None', 'Low', 'Medium', 'High', 'Urgent']),
      isDone: data.isDone === undefined ? !!existing?.isDone : boolean(data.isDone), isPinned: data.isPinned === undefined ? !!existing?.isPinned : boolean(data.isPinned),
      tags, deadline, updatedAt: new Date() };
    if (existing) db.update(notes).set(patch).where(eq(notes.id, id)).run(); else db.insert(notes).values({ id, ...patch }).run();
    return id;
  });
  handle('note:delete', async input => {
    const id = text(input, 200); await backup('before-delete');
    const descendants = new Set([id]); const entries = db.select().from(notes).all();
    let changed = true;
    while (changed) { changed = false; for (const entry of entries) if (entry.parentId && descendants.has(entry.parentId) && !descendants.has(entry.id)) { descendants.add(entry.id); changed = true; } }
    db.delete(notes).where(inArray(notes.id, [...descendants])).run();
  });
  handle('note:daily', input => db.transaction(tx => {
    const date = day(input); const existing = tx.select().from(notes).where(eq(notes.dailyDate, date)).get(); if (existing) return existing.id;
    const boardId = 'hora-daily-pages';
    if (!tx.select().from(boards).where(eq(boards.id, boardId)).get()) tx.insert(boards).values({ id: boardId, title: 'Daily pages', color: '#bb8155', width: 320, height: 300, orderIndex: tx.select().from(boards).all().length }).run();
    const id = randomUUID(); tx.insert(notes).values({ id, boardId, title: date, dailyDate: date, tags: '["journal"]', content: '## On my mind\n\n\n## Today\n\n- [ ] \n\n## A note to remember\n\n' }).run(); return id;
  }));
  handle('protocol:save', input => {
    const data = record(input); const id = data.id ? text(data.id, 200) : randomUUID(); const existing = db.select().from(protocols).where(eq(protocols.id, id)).get();
    const patch = { title: data.title === undefined ? existing?.title || 'New habit' : text(data.title).trim() || 'New habit', group: data.group === undefined ? existing?.group || 'Personal' : text(data.group), targetDays: data.targetDays === undefined ? existing?.targetDays || 7 : number(data.targetDays, 1, 7), color: data.color === undefined ? existing?.color || '#477869' : color(data.color) };
    if (existing) db.update(protocols).set(patch).where(eq(protocols.id, id)).run(); else db.insert(protocols).values({ id, ...patch }).run(); return id;
  });
  handle('protocol:delete', async input => { const id = text(input, 200); await backup('before-delete'); db.transaction(tx => { tx.delete(protocolLogs).where(eq(protocolLogs.protocolId, id)).run(); tx.delete(protocols).where(eq(protocols.id, id)).run(); }); });
  handle('protocol:log', input => {
    const data = record(input); const protocolId = text(data.protocolId, 200); const date = day(data.date); const status = choice(data.status, ['done', 'missed', 'rest', 'none']);
    const protocol = db.select().from(protocols).where(eq(protocols.id, protocolId)).get();
    if (!protocol || date > localDate() || (protocol.createdAt && date < localDate(protocol.createdAt))) throw new Error('Choose a day between the habit creation date and today.');
    db.transaction(tx => { tx.delete(protocolLogs).where(and(eq(protocolLogs.protocolId, protocolId), eq(protocolLogs.date, date))).run(); if (status !== 'none') tx.insert(protocolLogs).values({ protocolId, date, status }).run(); });
  });
  handle('user:save', input => {
    const data = record(input); const patch = { name: text(data.name), bio: text(data.bio, 5000), theme: choice(data.theme, ['light', 'dark', 'system']), accent: color(data.accent) };
    const existing = db.select().from(users).get(); if (existing) db.update(users).set(patch).where(eq(users.id, existing.id)).run(); else db.insert(users).values(patch).run();
  });
  handle('data:location', () => dbPath);
  handle('data:export', async () => {
    const result = await dialog.showSaveDialog(mainWindow!, { defaultPath: `HORA-${localDate()}.json`, filters: [{ name: 'HORA backup', extensions: ['json'] }] });
    if (result.canceled || !result.filePath) return false;
    await writeFile(result.filePath, JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), workspace: workspace() }, null, 2)); return true;
  });
  handle('data:import', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, { properties: ['openFile'], filters: [{ name: 'HORA backup', extensions: ['json'] }] });
    if (result.canceled || !result.filePaths[0]) return false;
    if ((await stat(result.filePaths[0])).size > 100 * 1024 * 1024) throw new Error('Backup is larger than 100 MB.');
    const data = validateBackup(JSON.parse(await readFile(result.filePaths[0], 'utf8')));
    const confirmation = await dialog.showMessageBox(mainWindow!, { type: 'warning', title: 'Restore workspace', message: 'Replace this workspace with the backup?', detail: 'A safety copy of your current database will be saved first.', buttons: ['Cancel', 'Restore backup'], defaultId: 0, cancelId: 0 });
    if (confirmation.response !== 1) return false;
    await backup('before-import');
    db.transaction(tx => {
      tx.delete(notes).run(); tx.delete(boards).run(); tx.delete(protocolLogs).run(); tx.delete(protocols).run(); tx.delete(users).run();
      tx.insert(users).values(data.user).run();
      for (const { items, ...board } of data.boards) {
        tx.insert(boards).values({ ...board, createdAt: board.createdAt ? new Date(board.createdAt) : null }).run();
        const pending = [...items]; const inserted = new Set<string>();
        while (pending.length) {
          const index = pending.findIndex(item => !item.parentId || inserted.has(item.parentId));
          if (index < 0) throw new Error('Invalid folders.'); const [item] = pending.splice(index, 1);
          tx.insert(notes).values({ ...item, tags: JSON.stringify(item.tags), createdAt: item.createdAt ? new Date(item.createdAt) : null, updatedAt: item.updatedAt ? new Date(item.updatedAt) : null }).run(); inserted.add(item.id);
        }
      }
      for (const { logs, ...protocol } of data.protocols) {
        tx.insert(protocols).values({ ...protocol, createdAt: protocol.createdAt ? new Date(protocol.createdAt) : null }).run();
        for (const log of logs) tx.insert(protocolLogs).values({ ...log, protocolId: protocol.id }).run();
      }
    }); return true;
  });
  handle('external:open', input => { const url = new URL(text(input, 4096)); if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Only web links can be opened.'); return shell.openExternal(url.href); });
  app.on('will-quit', () => sqlite.close());
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
}).catch(error => { if (process.env.HORA_SMOKE_TEST === '1') console.error(error); else dialog.showErrorBox('HORA could not open your workspace', String(error)); app.quit(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
