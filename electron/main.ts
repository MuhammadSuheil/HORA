import { app, BrowserWindow, ipcMain, dialog, shell, nativeTheme, screen, protocol, type Tray } from 'electron';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile, writeFile, stat, readdir, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { eq, and, inArray } from 'drizzle-orm';
import { openDatabase } from '../db/index';
import { users, protocols, protocolLogs, boards, notes, trackers, trackerEntries } from '../db/schema';
import type { Item, Workspace, User, LogStatus, Theme, AppCommand, Tracker, TrackerIcon } from '../src/lib/model';
import { ITEM_TYPES, fileExtension } from '../src/lib/model';
import { applyLoginItem, createTray, loadPreferences, loginItemSupported, savePreferences, type Preferences } from './background';
import { DEFAULT_USER } from '../src/lib/model';
import { localDate } from '../src/lib/dates';
import { keptEntries, resolveTracker, resolveTrackerEntry } from '../src/lib/trackers';
import { record, text, color, day, choice, number, boolean, validateBackup } from '../src/lib/validation';

const dirname = path.dirname(fileURLToPath(import.meta.url));
const smokeTest = process.env.HORA_SMOKE_TEST === '1';
const isMac = process.platform === 'darwin';
let mainWindow: BrowserWindow | null = null;
const rendererFile = path.normalize(path.join(dirname, '../dist/index.html'));
const developmentURL = process.env.VITE_DEV_SERVER_URL;
const dbPath = process.env.HORA_DB_PATH || (app.isPackaged ? path.join(app.getPath('userData'), 'hora.db') : path.join(dirname, '../hora.db'));
if (smokeTest) app.setPath('userData', path.dirname(dbPath));

/** True when a URL is the bundled renderer (or the dev server). File paths are compared as paths, case-insensitively on Windows, so a drive letter reported as "D:" still matches "d:". */
function isRendererURL(url: string): boolean {
  try {
    if (developmentURL) return new URL(url).origin === new URL(developmentURL).origin;
    const page = path.normalize(fileURLToPath(url.split('#')[0]));
    return process.platform === 'win32' ? page.toLowerCase() === rendererFile.toLowerCase() : page === rendererFile;
  } catch { return false; }
}

/** Window background per theme, matching the renderer's canvas so startup never flashes. */
const CANVAS = { light: '#f5f5f7', dark: '#111113' } as const;
/**
 * Translucent "glass" window: Windows 11 22H2+ acrylic, or macOS vibrancy. The blurred desktop shows through and
 * the renderer dims it with its own tint. HORA_NO_GLASS=1 turns it off (e.g. for remote desktops).
 */
const glass = process.env.HORA_NO_GLASS !== '1' && (isMac || (process.platform === 'win32' && Number(os.release().split('.')[2]) >= 22621));
/** Deletion safety copies kept beside the database; migration and restore copies are never pruned. */
const MAX_DELETE_BACKUPS = 20;
const LOG_STATUSES: readonly LogStatus[] = ['done', 'missed', 'rest', 'none'];
/**
 * Linked files open with their default app, except programs and scripts: a link in an imported backup must never be
 * able to run code on a double-click. Those can only be shown in File Explorer.
 */
const NEVER_OPEN = new Set(['exe', 'msi', 'bat', 'cmd', 'com', 'scr', 'pif', 'cpl', 'ps1', 'psm1', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'wsh', 'hta', 'lnk', 'url', 'reg', 'jar', 'appx', 'msix', 'application', 'gadget', 'inf', 'sh', 'command', 'app']);

/**
 * Image attachments are served from the database over this private scheme, so workspace loads carry a short URL
 * instead of megabytes of base64, and Chromium caches each image. The ?v= version changes whenever the item does.
 */
const ASSET_SCHEME = 'hora-asset';
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
protocol.registerSchemesAsPrivileged([{ scheme: ASSET_SCHEME, privileges: { standard: true, secure: true } }]);

// ---------- Background mode ----------
/**
 * Two process shapes:
 * - Full: database, window, renderer, and GPU. Closing hides the window to the tray.
 * - Tray-only (`--hidden`): no database, no window, and no hardware acceleration — just the tray icon, a few tens of MB.
 * A window hidden for RELEASE_HIDDEN_WINDOW_MS restarts as tray-only; opening from the tray restarts as full.
 * Chromium keeps its GPU and network processes alive once started, so a restart is the only way to really let go.
 */
const RELEASE_HIDDEN_WINDOW_MS = Number(process.env.HORA_RELEASE_AFTER_MS) || 60_000; // Overridable for the performance check.
const COMMANDS: readonly AppCommand[] = ['new-note', 'daily', 'search'];
const trayOnly = !smokeTest && process.argv.includes('--hidden');
/** A tray action carried across the restart into the full app. */
const launchCommand = COMMANDS.find(command => process.argv.includes(`--hora-command=${command}`)) || null;
if (trayOnly) {
  // The tray needs no rendering: keep Chromium from starting a GPU process at all.
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('disable-gpu');
  app.commandLine.appendSwitch('in-process-gpu');
  // The tray makes no requests: run the network service inside this process instead of a separate one.
  app.commandLine.appendSwitch('enable-features', 'NetworkServiceInProcess2');
}
/**
 * The current arguments minus mode flags and one-shot debugging hooks: a preloaded module (`-r <file>`, as test
 * harnesses inject) or a Node inspector must not be re-injected into the restarted process.
 */
function restartArgs() {
  const args: string[] = [];
  for (let i = 1; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg === '-r' || arg === '--require') { i++; continue; }
    if (arg === '--hidden' || arg.startsWith('--hora-command=') || arg.startsWith('--inspect')) continue;
    args.push(arg);
  }
  return args;
}
/** Restarts this app with different arguments once the current process has fully exited (and saved). */
function restart(extra: string[]) { app.relaunch({ args: [...restartArgs(), ...extra] }); app.quit(); }
/** Tray-only → full app, optionally performing a tray action once the window is ready. */
const wake = (command?: AppCommand) => restart(command ? [`--hora-command=${command}`] : []);

// A second launch focuses the existing window (or wakes the tray) instead of opening the same database twice.
const primaryInstance = smokeTest || app.requestSingleInstanceLock();
if (!primaryInstance) app.quit();
app.on('second-instance', () => { if (trayOnly) wake(); else showWindow(); });
let tray: Tray | null = null;
let preferences: Preferences = { closeToTray: true, openAtLogin: false, trayHintShown: false };
let quitting = false;
let releaseTimer: NodeJS.Timeout | undefined;
let rendererReady = false;
let pendingCommand: AppCommand | null = launchCommand;
app.on('before-quit', () => { quitting = true; });

function showWindow() {
  clearTimeout(releaseTimer);
  if (!mainWindow || mainWindow.isDestroyed()) { createWindow(true); return; }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show(); mainWindow.focus();
}
function hideToTray() {
  if (!mainWindow || !tray) return;
  mainWindow.hide();
  if (!preferences.trayHintShown) {
    preferences = { ...preferences, trayHintShown: true }; savePreferences(preferences);
    if (process.platform === 'win32') tray.displayBalloon({ title: 'HORA is still running', content: 'It’s in your hidden icons. Click to open; right-click for quick actions.', noSound: true });
  }
  clearTimeout(releaseTimer);
  const window = mainWindow;
  // Still hidden after the delay: hand over to a tray-only process. Quitting first lets the renderer and SQLite flush.
  releaseTimer = setTimeout(() => { if (!window.isDestroyed() && !window.isVisible()) restart(['--hidden']); }, RELEASE_HIDDEN_WINDOW_MS);
}
/** Delivers a tray action once the renderer is listening; a freshly created window collects it on startup. */
function sendCommand(command: AppCommand) {
  showWindow();
  if (rendererReady && mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('app:command', command);
  else pendingCommand = command;
}

// ---------- Window placement ----------
interface WindowState { x?: number; y?: number; width: number; height: number; maximized: boolean }
const MIN_SIZE = { width: 720, height: 520 } as const;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const windowStatePath = () => path.join(app.getPath('userData'), 'window-state.json');
/** A comfortable first size: most of the screen's work area, but never larger than 1280×820 or the screen itself. */
function defaultSize(area: Electron.Rectangle) {
  return { width: Math.round(Math.min(area.width, clamp(area.width * .8, MIN_SIZE.width, 1280))), height: Math.round(Math.min(area.height, clamp(area.height * .84, MIN_SIZE.height, 820))) };
}
const centered = (size: { width: number; height: number }, area: Electron.Rectangle) => ({ ...size, x: Math.round(area.x + (area.width - size.width) / 2), y: Math.round(area.y + (area.height - size.height) / 2) });
/**
 * The saved placement, made to fit the screen it lands on. A window larger than that screen (a size saved on a bigger
 * monitor, or the old 1440×960 default) starts at the default size instead, centred, so restoring it never overflows.
 */
function loadWindowState(): WindowState {
  const primary = screen.getPrimaryDisplay().workArea;
  const fallback: WindowState = { ...centered(defaultSize(primary), primary), maximized: false };
  try {
    const raw = JSON.parse(readFileSync(windowStatePath(), 'utf8')) as Record<string, unknown>;
    const width = Math.round(Number(raw.width)); const height = Math.round(Number(raw.height)); const x = Math.round(Number(raw.x)); const y = Math.round(Number(raw.y));
    if (![width, height].every(Number.isFinite)) return fallback;
    const maximized = raw.maximized === true;
    const placed = [x, y].every(Number.isFinite);
    const area = placed ? screen.getDisplayMatching({ x, y, width, height }).workArea : primary;
    if (width > area.width || height > area.height || width < MIN_SIZE.width || height < MIN_SIZE.height) return { ...centered(defaultSize(area), area), maximized };
    if (!placed) return { ...centered({ width, height }, area), maximized };
    // Keep the whole window on that screen.
    return { width, height, x: clamp(x, area.x, area.x + area.width - width), y: clamp(y, area.y, area.y + area.height - height), maximized };
  } catch { return fallback; }
}
/** Restoring from maximized (or moving to a smaller screen) must not leave a window larger than its screen. */
function keepOnScreen(window: BrowserWindow) {
  if (window.isDestroyed() || window.isMaximized() || window.isFullScreen()) return;
  const bounds = window.getBounds(); const area = screen.getDisplayMatching(bounds).workArea;
  if (bounds.width > area.width || bounds.height > area.height) window.setBounds(centered(defaultSize(area), area));
}
function trackWindowState(window: BrowserWindow) {
  let timer: NodeJS.Timeout | undefined;
  const save = () => {
    if (window.isDestroyed()) return;
    try { writeFileSync(windowStatePath(), JSON.stringify({ ...window.getNormalBounds(), maximized: window.isMaximized() })); }
    catch { /* Placement is a convenience and must never block closing. */ }
  };
  const schedule = () => { clearTimeout(timer); timer = setTimeout(save, 400); };
  window.on('resize', schedule); window.on('move', schedule); window.on('maximize', schedule); window.on('unmaximize', schedule);
  window.on('close', () => { clearTimeout(timer); save(); });
}

const windowBackground = () => glass ? '#00000000' : nativeTheme.shouldUseDarkColors ? CANVAS.dark : CANVAS.light;
/** Keeps the native window background in step with the active light or dark appearance. */
function syncNativeChrome() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.setBackgroundColor(windowBackground());
}
function applyTheme(theme: Theme) { nativeTheme.themeSource = theme; syncNativeChrome(); }

function createWindow(visible = true) {
  const state = loadWindowState();
  rendererReady = false;
  mainWindow = new BrowserWindow({
    x: state.x, y: state.y, width: state.width, height: state.height, minWidth: MIN_SIZE.width, minHeight: MIN_SIZE.height, show: false,
    backgroundColor: windowBackground(),
    // A hidden title bar keeps the native frame (resize edges, snapping, shadow, acrylic) while the renderer draws
    // its own compact window controls. macOS keeps its native traffic lights.
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    ...(isMac ? { trafficLightPosition: { x: 20, y: 18 } } : {}),
    ...(glass ? isMac ? { vibrancy: 'under-window' as const, visualEffectState: 'active' as const } : { backgroundMaterial: 'acrylic' as const } : {}),
    // Background throttling pauses timers and painting while the window is hidden in the tray.
    webPreferences: { preload: path.join(dirname, 'preload.js'), nodeIntegration: false, contextIsolation: true, sandbox: true, spellcheck: true, backgroundThrottling: true, additionalArguments: glass ? ['--hora-material'] : [] },
    icon: path.join(dirname, '../dist/ICON_PRIMARY.png'),
  });
  const window = mainWindow;
  window.once('ready-to-show', () => { if (smokeTest || !visible) return; if (state.maximized) window.maximize(); window.show(); });
  // With a tray, closing hides the window; quitting comes from the tray menu (or the OS).
  window.on('close', event => { if (!quitting && tray && preferences.closeToTray) { event.preventDefault(); hideToTray(); } });
  window.on('closed', () => { if (mainWindow === window) { mainWindow = null; rendererReady = false; } });
  trackWindowState(window);
  window.on('unmaximize', () => keepOnScreen(window));
  const refit = () => keepOnScreen(window); screen.on('display-metrics-changed', refit); window.on('closed', () => screen.removeListener('display-metrics-changed', refit));
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    if (!isRendererURL(url)) event.preventDefault();
  });
  if (developmentURL) void window.loadURL(developmentURL); else void window.loadFile(rendererFile);
}

const parseTags = (value: string | null): string[] => {
  try { const parsed: unknown = JSON.parse(value || '[]'); return Array.isArray(parsed) ? parsed.filter((tag): tag is string => typeof tag === 'string') : []; }
  catch { return []; }
};
/** Options and check-ins are stored as JSON; an unreadable value loads as empty rather than failing the workspace. */
const parseList = <T>(value: string | null): T[] => {
  try { const parsed: unknown = JSON.parse(value || '[]'); return Array.isArray(parsed) ? parsed as T[] : []; } catch { return []; }
};
type TrackerRow = typeof trackers.$inferSelect; type TrackerEntryRow = typeof trackerEntries.$inferSelect;
const toTracker = (row: TrackerRow, entries: TrackerEntryRow[]): Tracker => ({
  id: row.id, title: row.title, mode: row.mode === 'list' ? 'list' : 'daily', color: row.color, icon: row.icon as TrackerIcon,
  options: parseList(row.options), slots: parseList(row.slots), orderIndex: row.orderIndex || 0, createdAt: row.createdAt,
  entries: entries.map(entry => ({ id: entry.id, date: entry.date, slotId: entry.slotId, optionId: entry.optionId, title: entry.title, note: entry.note, createdAt: entry.createdAt, updatedAt: entry.updatedAt })),
});
function groupBy<T, K>(rows: T[], key: (row: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const row of rows) { const id = key(row); const list = groups.get(id); if (list) list.push(row); else groups.set(id, [row]); }
  return groups;
}

app.whenReady().then(async () => {
  if (!primaryInstance) return;
  if (trayOnly) {
    preferences = loadPreferences();
    tray = createTray({ iconPath: path.join(dirname, '../dist/ICON_PRIMARY.png'), open: () => wake(), command: name => wake(name), quit: () => app.quit() });
    return;
  }
  const { db, sqlite } = await openDatabase(dbPath);
  const storedTheme = db.select({ theme: users.theme }).from(users).get()?.theme;
  nativeTheme.themeSource = storedTheme === 'dark' || storedTheme === 'light' || storedTheme === 'system' ? storedTheme : 'light';
  nativeTheme.on('updated', syncNativeChrome);

  const validSender = (event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) => {
    if (!mainWindow || event.sender !== mainWindow.webContents || event.senderFrame !== mainWindow.webContents.mainFrame) throw new Error('Unknown window.');
    if (!isRendererURL(event.senderFrame?.url || '')) throw new Error('Unknown page.');
  };
  const handle = (name: string, fn: (data: unknown) => unknown) => ipcMain.handle(name, (event, data: unknown) => { validSender(event); return fn(data); });
  for (const command of ['minimize', 'maximize', 'close'] as const) ipcMain.on(`window:${command}`, event => {
    validSender(event);
    if (command === 'maximize') { if (mainWindow?.isMaximized()) mainWindow.unmaximize(); else mainWindow?.maximize(); }
    else mainWindow?.[command]();
  });

  /** The whole workspace. Inline mode embeds image data (backups); otherwise images are hora-asset:// URLs. */
  const workspace = ({ inline = false } = {}): Workspace => {
    const user = db.select().from(users).get();
    const notesByBoard = groupBy(db.select().from(notes).all(), note => note.boardId);
    const logsByProtocol = groupBy(db.select().from(protocolLogs).all(), log => log.protocolId);
    const entriesByTracker = groupBy(db.select().from(trackerEntries).all(), entry => entry.trackerId);
    return {
      user: { name: user?.name || '', bio: user?.bio || '', theme: (user?.theme || 'light') as User['theme'], accent: user?.accent || DEFAULT_USER.accent },
      boards: db.select().from(boards).orderBy(boards.orderIndex).all().map(board => ({
        ...board, isPinned: !!board.isPinned, orderIndex: board.orderIndex || 0, width: board.width || 320, height: board.height || 300,
        items: (notesByBoard.get(board.id) || []).map(note => ({ ...note, content: !inline && note.type === 'attachment' && note.content?.startsWith('data:image/') ? `${ASSET_SCHEME}://attachment/${encodeURIComponent(note.id)}?v=${note.updatedAt?.getTime() || 0}` : note.content || '', isPinned: !!note.isPinned, isDone: !!note.isDone, type: note.type as Item['type'], priority: (note.priority || 'None') as Item['priority'], tags: parseTags(note.tags) })),
      })),
      // The latest row per date wins; rows with an unknown status are skipped rather than failing the whole workspace.
      protocols: db.select().from(protocols).all().map(protocol => ({ ...protocol, logs: [...new Map((logsByProtocol.get(protocol.id) || [])
        .filter(log => LOG_STATUSES.includes(log.status as LogStatus))
        .map(log => [log.date, { date: log.date, status: log.status as LogStatus }])).values()] })),
      trackers: db.select().from(trackers).orderBy(trackers.orderIndex).all().map(row => toTracker(row, entriesByTracker.get(row.id) || [])),
    };
  };
  const pruneBackups = async () => {
    const directory = path.dirname(dbPath); const prefix = `${path.basename(dbPath)}.before-delete-`;
    const copies = (await readdir(directory)).filter(name => name.startsWith(prefix) && name.endsWith('.bak'))
      .map(name => ({ name, time: Number(name.slice(prefix.length, -4)) || 0 })).sort((a, b) => b.time - a.time);
    await Promise.all(copies.slice(MAX_DELETE_BACKUPS).map(copy => unlink(path.join(directory, copy.name)).catch(() => undefined)));
  };
  const backup = async (reason: string) => {
    const destination = `${dbPath}.${reason}-${Date.now()}.bak`; await sqlite.backup(destination);
    if (reason === 'before-delete') await pruneBackups().catch(() => undefined);
    return destination;
  };

  protocol.handle(ASSET_SCHEME, request => {
    const url = new URL(request.url);
    if (url.hostname !== 'attachment') return new Response(null, { status: 404 });
    const row = db.select({ type: notes.type, content: notes.content }).from(notes).where(eq(notes.id, decodeURIComponent(url.pathname.slice(1)))).get();
    const content = row?.type === 'attachment' ? row.content || '' : ''; const comma = content.indexOf(',');
    const mime = content.slice(5, comma).replace(/;base64$/, '');
    // Raster images only: SVG could carry script, so it is never served.
    if (!content.startsWith('data:') || comma < 0 || !IMAGE_TYPES.has(mime)) return new Response(null, { status: 404 });
    return new Response(Buffer.from(content.slice(comma + 1), 'base64'), { headers: { 'content-type': mime, 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
  });
  // Test hook (performance check only): record when a woken window first loads its workspace.
  const readyFile = process.env.HORA_READY_FILE; let readyWritten = false;
  handle('workspace:get', () => {
    const result = workspace();
    if (readyFile && !readyWritten) { readyWritten = true; try { writeFileSync(readyFile, JSON.stringify({ boards: result.boards.length, at: Date.now() })); } catch { /* Test-only. */ } }
    return result;
  });
  handle('app:ready', () => { rendererReady = true; const command = pendingCommand; pendingCommand = null; return command; });
  const publicPreferences = () => ({ closeToTray: preferences.closeToTray, openAtLogin: loginItemSupported() ? app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin : false, loginItemSupported: loginItemSupported() });
  handle('app:preferences', () => publicPreferences());
  handle('app:preferences:set', input => {
    const data = record(input);
    if (data.closeToTray !== undefined) preferences = { ...preferences, closeToTray: boolean(data.closeToTray) };
    if (data.openAtLogin !== undefined) { preferences = { ...preferences, openAtLogin: boolean(data.openAtLogin) }; applyLoginItem(preferences.openAtLogin); }
    savePreferences(preferences); return publicPreferences();
  });
  handle('board:save', input => {
    const data = record(input); const id = data.id ? text(data.id, 200) : randomUUID();
    const existing = db.select().from(boards).where(eq(boards.id, id)).get();
    const patch = { title: data.title === undefined ? existing?.title || 'Untitled board' : text(data.title).trim() || 'Untitled board',
      color: data.color === undefined ? existing?.color || '#007aff' : color(data.color),
      isPinned: data.isPinned === undefined ? !!existing?.isPinned : boolean(data.isPinned),
      width: data.width === undefined ? existing?.width || 320 : number(data.width, 160, 2000),
      height: data.height === undefined ? existing?.height || 300 : number(data.height, 100, 10000) };
    if (existing) db.update(boards).set(patch).where(eq(boards.id, id)).run();
    else db.insert(boards).values({ id, ...patch, orderIndex: db.select({ id: boards.id }).from(boards).all().length }).run();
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
    if (!boardId || !db.select({ id: boards.id }).from(boards).where(eq(boards.id, boardId)).get()) throw new Error('Choose a board.');
    const parentId = data.parentId === undefined ? existing?.parentId || null : data.parentId === null ? null : text(data.parentId, 200);
    if (existing?.type === 'folder' && (parentId !== existing.parentId || boardId !== existing.boardId)) throw new Error('Move the contents of this folder first.');
    if (parentId) {
      const parent = db.select().from(notes).where(eq(notes.id, parentId)).get();
      if (parentId === id || !parent || parent.type !== 'folder' || parent.boardId !== boardId) throw new Error('Invalid parent folder.');
    }
    const tags = data.tags === undefined ? existing?.tags || '[]' : (() => { if (!Array.isArray(data.tags) || data.tags.length > 20) throw new Error('Use up to 20 tags.'); return JSON.stringify([...new Set(data.tags.map(tag => text(tag, 100).trim()).filter(Boolean))]); })();
    const deadline = data.deadline === undefined ? existing?.deadline || null : data.deadline === null ? null : text(data.deadline, 100);
    if (deadline && Number.isNaN(Date.parse(deadline))) throw new Error('Invalid deadline.');
    const type = existing?.type || choice(data.type || 'note', ITEM_TYPES);
    // An image keeps its stored picture unless new image data arrives; a linked file stores only a full path.
    let content = existing?.content || '';
    if (data.content !== undefined) {
      if (type === 'attachment') { if (String(data.content).startsWith('data:image/')) content = text(data.content, 32 * 1024 * 1024); }
      else if (type === 'file') { const location = text(data.content, 4096); if (!path.isAbsolute(location)) throw new Error('A linked file needs its full location.'); content = location; }
      else content = text(data.content, 32 * 1024 * 1024);
    }
    const patch = { boardId, parentId, title: data.title === undefined ? existing?.title || 'Untitled' : text(data.title).trim() || 'Untitled',
      content, type,
      priority: data.priority === undefined ? existing?.priority || 'None' : choice(data.priority, ['None', 'Low', 'Medium', 'High', 'Urgent']),
      isDone: data.isDone === undefined ? !!existing?.isDone : boolean(data.isDone), isPinned: data.isPinned === undefined ? !!existing?.isPinned : boolean(data.isPinned),
      tags, deadline, updatedAt: new Date() };
    if (existing) db.update(notes).set(patch).where(eq(notes.id, id)).run(); else db.insert(notes).values({ id, ...patch }).run();
    return id;
  });
  handle('note:delete', async input => {
    const id = text(input, 200); await backup('before-delete');
    const descendants = new Set([id]); const entries = db.select({ id: notes.id, parentId: notes.parentId }).from(notes).all();
    let changed = true;
    while (changed) { changed = false; for (const entry of entries) if (entry.parentId && descendants.has(entry.parentId) && !descendants.has(entry.id)) { descendants.add(entry.id); changed = true; } }
    db.delete(notes).where(inArray(notes.id, [...descendants])).run();
  });
  /** The path of a linked-file item; only paths stored on 'file' items can be opened or revealed. */
  const linkedFile = (input: unknown) => {
    const row = db.select({ type: notes.type, content: notes.content }).from(notes).where(eq(notes.id, text(input, 200))).get();
    if (row?.type !== 'file' || !row.content || !path.isAbsolute(row.content)) throw new Error('This linked file is no longer in your workspace.');
    return row.content;
  };
  handle('file:open', async input => {
    const location = linkedFile(input);
    if (!existsSync(location)) throw new Error('This file was moved or deleted. Remove the link, or drop the file in again.');
    if (NEVER_OPEN.has(fileExtension(location))) throw new Error('Programs and scripts aren’t opened from HORA. Use Show in File Explorer instead.');
    const error = await shell.openPath(location); if (error) throw new Error(error);
  });
  handle('file:reveal', input => {
    const location = linkedFile(input);
    if (!existsSync(location)) throw new Error('This file was moved or deleted.');
    shell.showItemInFolder(location);
  });
  handle('file:info', async input => {
    if (!Array.isArray(input) || input.length > 5000) throw new Error('Invalid files.');
    return Promise.all(input.map(async raw => {
      const id = text(raw, 200);
      try { const info = await stat(linkedFile(id)); return { id, exists: true, size: info.isFile() ? info.size : 0 }; } catch { return { id, exists: false, size: 0 }; }
    }));
  });
  handle('note:daily', input => db.transaction(tx => {
    const date = day(input); const existing = tx.select({ id: notes.id }).from(notes).where(eq(notes.dailyDate, date)).get(); if (existing) return existing.id;
    const boardId = 'hora-daily-pages';
    if (!tx.select({ id: boards.id }).from(boards).where(eq(boards.id, boardId)).get()) tx.insert(boards).values({ id: boardId, title: 'Daily pages', color: '#ff9500', width: 320, height: 300, orderIndex: tx.select({ id: boards.id }).from(boards).all().length }).run();
    const id = randomUUID(); tx.insert(notes).values({ id, boardId, title: date, dailyDate: date, tags: '["journal"]', content: '## On my mind\n\n\n## Today\n\n- [ ] \n\n## A note to remember\n\n' }).run(); return id;
  }));
  handle('protocol:save', input => {
    const data = record(input); const id = data.id ? text(data.id, 200) : randomUUID(); const existing = db.select().from(protocols).where(eq(protocols.id, id)).get();
    const patch = { title: data.title === undefined ? existing?.title || 'New habit' : text(data.title).trim() || 'New habit', group: data.group === undefined ? existing?.group || 'Personal' : text(data.group).trim() || 'Personal', targetDays: data.targetDays === undefined ? existing?.targetDays || 7 : number(data.targetDays, 1, 7), color: data.color === undefined ? existing?.color || '#34c759' : color(data.color) };
    if (existing) db.update(protocols).set(patch).where(eq(protocols.id, id)).run(); else db.insert(protocols).values({ id, ...patch }).run(); return id;
  });
  handle('protocol:delete', async input => { const id = text(input, 200); await backup('before-delete'); db.transaction(tx => { tx.delete(protocolLogs).where(eq(protocolLogs.protocolId, id)).run(); tx.delete(protocols).where(eq(protocols.id, id)).run(); }); });
  handle('protocol:log', input => {
    const data = record(input); const protocolId = text(data.protocolId, 200); const date = day(data.date); const status = choice(data.status, LOG_STATUSES);
    const protocol = db.select().from(protocols).where(eq(protocols.id, protocolId)).get();
    if (!protocol || date > localDate() || (protocol.createdAt && date < localDate(protocol.createdAt))) throw new Error('Choose a day between the habit creation date and today.');
    db.transaction(tx => { tx.delete(protocolLogs).where(and(eq(protocolLogs.protocolId, protocolId), eq(protocolLogs.date, date))).run(); if (status !== 'none') tx.insert(protocolLogs).values({ protocolId, date, status }).run(); });
  });
  const loadTracker = (id: string) => {
    const row = db.select().from(trackers).where(eq(trackers.id, id)).get();
    return row ? toTracker(row, db.select().from(trackerEntries).where(eq(trackerEntries.trackerId, id)).all()) : undefined;
  };
  handle('tracker:save', async input => {
    const data = record(input); const id = data.id === undefined ? randomUUID() : text(data.id, 200);
    const existing = loadTracker(id); const definition = resolveTracker(existing, input, id);
    const values = { title: definition.title, color: definition.color, icon: definition.icon, options: JSON.stringify(definition.options), slots: JSON.stringify(definition.slots) };
    if (!existing) { db.insert(trackers).values({ id, mode: definition.mode, ...values, orderIndex: db.select({ id: trackers.id }).from(trackers).all().length }).run(); return id; }
    // Removing an option or check-in removes the entries that used it, so a safety copy is saved first.
    const kept = new Set(keptEntries(definition, existing.entries).map(entry => entry.id));
    const removed = existing.entries.filter(entry => !kept.has(entry.id)).map(entry => entry.id);
    if (removed.length) await backup('before-delete');
    db.transaction(tx => { tx.update(trackers).set(values).where(eq(trackers.id, id)).run(); if (removed.length) tx.delete(trackerEntries).where(inArray(trackerEntries.id, removed)).run(); });
    return id;
  });
  handle('tracker:delete', async input => {
    const id = text(input, 200); await backup('before-delete');
    db.transaction(tx => { tx.delete(trackerEntries).where(eq(trackerEntries.trackerId, id)).run(); tx.delete(trackers).where(eq(trackers.id, id)).run(); });
  });
  handle('tracker:entry', input => {
    const tracker = loadTracker(text(record(input).trackerId, 200)); if (!tracker) throw new Error('This tracker no longer exists.');
    const entry = resolveTrackerEntry(tracker, input, new Date(), randomUUID);
    const values = { trackerId: tracker.id, date: entry.date, slotId: entry.slotId, optionId: entry.optionId, title: entry.title, note: entry.note, updatedAt: new Date() };
    if (tracker.entries.some(current => current.id === entry.id)) db.update(trackerEntries).set(values).where(eq(trackerEntries.id, entry.id)).run();
    else db.insert(trackerEntries).values({ id: entry.id, ...values, createdAt: new Date() }).run();
    return entry.id;
  });
  handle('tracker:entry:delete', input => { db.delete(trackerEntries).where(eq(trackerEntries.id, text(input, 200))).run(); });
  handle('user:save', input => {
    const data = record(input); const patch = { name: text(data.name).trim(), bio: text(data.bio, 5000), theme: choice(data.theme, ['light', 'dark', 'system'] as const), accent: color(data.accent) };
    const existing = db.select({ id: users.id }).from(users).get(); if (existing) db.update(users).set(patch).where(eq(users.id, existing.id)).run(); else db.insert(users).values(patch).run();
    applyTheme(patch.theme);
  });
  handle('data:location', () => dbPath);
  handle('data:export', async () => {
    const result = await dialog.showSaveDialog(mainWindow!, { defaultPath: `HORA-${localDate()}.json`, filters: [{ name: 'HORA backup', extensions: ['json'] }] });
    if (result.canceled || !result.filePath) return false;
    await writeFile(result.filePath, JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), workspace: workspace({ inline: true }) }, null, 2)); return true;
  });
  handle('data:import', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, { properties: ['openFile'], filters: [{ name: 'HORA backup', extensions: ['json'] }] });
    if (result.canceled || !result.filePaths[0]) return false;
    if ((await stat(result.filePaths[0])).size > 100 * 1024 * 1024) throw new Error('Backup is larger than 100 MB.');
    let parsed: unknown;
    try { parsed = JSON.parse(await readFile(result.filePaths[0], 'utf8')); } catch { throw new Error('This file is not a HORA backup.'); }
    const data = validateBackup(parsed);
    const confirmation = await dialog.showMessageBox(mainWindow!, { type: 'warning', title: 'Restore workspace', message: 'Replace this workspace with the backup?', detail: 'A safety copy of your current database will be saved first.', buttons: ['Cancel', 'Restore backup'], defaultId: 0, cancelId: 0 });
    if (confirmation.response !== 1) return false;
    await backup('before-import');
    db.transaction(tx => {
      tx.delete(notes).run(); tx.delete(boards).run(); tx.delete(protocolLogs).run(); tx.delete(protocols).run(); tx.delete(trackerEntries).run(); tx.delete(trackers).run(); tx.delete(users).run();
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
      const stamp = (value: string | Date | null) => value ? new Date(value) : null;
      for (const { entries, options, slots, ...tracker } of data.trackers) {
        tx.insert(trackers).values({ ...tracker, options: JSON.stringify(options), slots: JSON.stringify(slots), createdAt: stamp(tracker.createdAt) }).run();
        for (const entry of entries) tx.insert(trackerEntries).values({ ...entry, trackerId: tracker.id, createdAt: stamp(entry.createdAt), updatedAt: stamp(entry.updatedAt) }).run();
      }
    });
    applyTheme(data.user.theme); return true;
  });
  handle('external:open', input => { const url = new URL(text(input, 4096)); if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Only web links can be opened.'); return shell.openExternal(url.href); });
  app.on('will-quit', () => { try { sqlite.pragma('optimize'); } catch { /* Optimization is best-effort. */ } sqlite.close(); });
  preferences = loadPreferences();
  if (!smokeTest) tray = createTray({ iconPath: path.join(dirname, '../dist/ICON_PRIMARY.png'), open: showWindow, command: name => { if (COMMANDS.includes(name)) sendCommand(name); }, quit: () => app.quit() });
  createWindow(true);
  app.on('activate', () => showWindow());
}).catch(error => { if (smokeTest) console.error(error); else dialog.showErrorBox('HORA could not open your workspace', String(error)); app.quit(); });
// The tray-only process has no windows by design; without a tray, closing the window quits.
app.on('window-all-closed', () => { if (!isMac && !tray) app.quit(); });
