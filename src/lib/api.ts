import type { DesktopAPI, Workspace, Item, Protocol, Board } from './model';
import { DEFAULT_USER } from './model';
import { localDate } from './dates';
import { record, text, validateBackup } from './validation';
import { keptEntries, resolveTracker, resolveTrackerEntry } from './trackers';

export const BROWSER_KEY = 'hora.studio.workspace.v1';
export const isDesktop = !!window.electronAPI;
/** The modifier key label shown in shortcuts: ⌘ on Apple platforms, Ctrl elsewhere. */
export const modKey = window.electronAPI?.platform === 'darwin' || /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl';
const read = (): Workspace => {
  const data = localStorage.getItem(BROWSER_KEY);
  return data ? validateBackup(JSON.parse(data)) : { user: { ...DEFAULT_USER }, boards: [], protocols: [], trackers: [] };
};
const safety = (workspace: Workspace) => localStorage.setItem(`${BROWSER_KEY}.safety`, JSON.stringify({ version: 1, workspace }));
const write = (workspace: Workspace) => localStorage.setItem(BROWSER_KEY, JSON.stringify({ version: 1, workspace: validateBackup({ version: 1, workspace }) }));
export function download(name: string, content: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([content], { type })); const link = document.createElement('a');
  link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const browserAPI: DesktopAPI = {
  minimize() {}, maximize() {}, close() {},
  async getWorkspace() { if (location.protocol === 'file:') throw new Error('The desktop connection could not start. Restart HORA.'); return read(); },
  async saveBoard(data) {
    const ws = read(); const existing = ws.boards.find(board => board.id === data.id); const id = data.id || crypto.randomUUID();
    if (existing) Object.assign(existing, data);
    else ws.boards.push({ title: 'Untitled board', color: '#007aff', isPinned: false, orderIndex: ws.boards.length, width: 320, height: 300, createdAt: new Date().toISOString(), items: [], ...data, id } as Board);
    write(ws); return id;
  },
  async deleteBoard(id) { const ws = read(); localStorage.setItem(`${BROWSER_KEY}.safety`, JSON.stringify({ version: 1, workspace: ws })); ws.boards = ws.boards.filter(board => board.id !== id); write(ws); },
  async reorderBoards(ids) {
    const ws = read(); if (ids.length !== ws.boards.length || new Set(ids).size !== ws.boards.length || ws.boards.some(board => !ids.includes(board.id))) throw new Error('Board order is out of date.');
    ws.boards = ids.map((id, orderIndex) => ({ ...ws.boards.find(board => board.id === id)!, orderIndex })); write(ws);
  },
  async saveNote(data) {
    const ws = read(); const all = ws.boards.flatMap(board => board.items); const existing = all.find(item => item.id === data.id);
    const id = data.id || crypto.randomUUID(); const boardId = data.boardId || existing?.boardId;
    const board = ws.boards.find(entry => entry.id === boardId); if (!board) throw new Error('Choose a board.');
    const item: Item = { id, boardId: board.id, parentId: null, title: 'Untitled', type: 'note', content: '', tags: [], dailyDate: null, priority: 'None', isDone: false, deadline: null, isPinned: false, createdAt: new Date().toISOString(), ...existing, ...data, updatedAt: new Date().toISOString() };
    if (item.parentId && !board.items.some(parent => parent.id === item.parentId && parent.type === 'folder' && parent.id !== id)) throw new Error('Invalid folder.');
    for (const entry of ws.boards) entry.items = entry.items.filter(note => note.id !== id);
    board.items.push(item); write(ws); return id;
  },
  async deleteNote(id) {
    const ws = read(); localStorage.setItem(`${BROWSER_KEY}.safety`, JSON.stringify({ version: 1, workspace: ws })); const deleted = new Set([id]);
    let changed = true; while (changed) { changed = false; for (const item of ws.boards.flatMap(board => board.items)) if (item.parentId && deleted.has(item.parentId) && !deleted.has(item.id)) { deleted.add(item.id); changed = true; } }
    for (const board of ws.boards) board.items = board.items.filter(item => !deleted.has(item.id)); write(ws);
  },
  async dailyNote(date) {
    const ws = read(); const existing = ws.boards.flatMap(board => board.items).find(item => item.dailyDate === date); if (existing) return existing.id;
    let board = ws.boards.find(entry => entry.id === 'hora-daily-pages');
    if (!board) { board = { id: 'hora-daily-pages', title: 'Daily pages', color: '#ff9500', isPinned: false, orderIndex: ws.boards.length, width: 320, height: 300, createdAt: new Date().toISOString(), items: [] }; ws.boards.push(board); }
    const id = crypto.randomUUID(); board.items.push({ id, boardId: board.id, title: date, type: 'note', content: '## On my mind\n\n\n## Today\n\n- [ ] \n\n## A note to remember\n\n', dailyDate: date, tags: ['journal'], parentId: null, isDone: false, priority: 'None', deadline: null, isPinned: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }); write(ws); return id;
  },
  async saveProtocol(data) {
    const ws = read(); const existing = ws.protocols.find(entry => entry.id === data.id); const id = data.id || crypto.randomUUID();
    if (existing) Object.assign(existing, data); else ws.protocols.push({ title: 'New habit', group: 'Personal', color: '#34c759', targetDays: 7, createdAt: new Date().toISOString(), logs: [], ...data, id } as Protocol);
    write(ws); return id;
  },
  async deleteProtocol(id) { const ws = read(); localStorage.setItem(`${BROWSER_KEY}.safety`, JSON.stringify({ version: 1, workspace: ws })); ws.protocols = ws.protocols.filter(protocol => protocol.id !== id); write(ws); },
  async setLog(data) {
    const ws = read(); const protocol = ws.protocols.find(entry => entry.id === data.protocolId);
    if (!protocol || data.date > localDate() || (protocol.createdAt && data.date < localDate(new Date(protocol.createdAt)))) throw new Error('This day is outside the habit schedule.');
    protocol.logs = protocol.logs.filter(log => log.date !== data.date); if (data.status !== 'none') protocol.logs.push({ date: data.date, status: data.status }); write(ws);
  },
  async saveTracker(data) {
    const ws = read(); const input = record(data); const id = input.id === undefined ? crypto.randomUUID() : text(input.id, 200);
    const existing = ws.trackers.find(tracker => tracker.id === id); const definition = resolveTracker(existing, data, id);
    if (existing) {
      const entries = keptEntries(definition, existing.entries); if (entries.length !== existing.entries.length) safety(read());
      Object.assign(existing, definition, { entries });
    } else ws.trackers.push({ ...definition, orderIndex: ws.trackers.length, createdAt: new Date().toISOString(), entries: [] });
    write(ws); return id;
  },
  async deleteTracker(id) { const ws = read(); safety(ws); ws.trackers = ws.trackers.filter(tracker => tracker.id !== id); write(ws); },
  async saveTrackerEntry(data) {
    const ws = read(); const tracker = ws.trackers.find(entry => entry.id === record(data).trackerId); if (!tracker) throw new Error('This tracker no longer exists.');
    const entry = resolveTrackerEntry(tracker, data, new Date(), () => crypto.randomUUID());
    tracker.entries = [...tracker.entries.filter(current => current.id !== entry.id), entry]; write(ws); return entry.id;
  },
  async deleteTrackerEntry(id) { const ws = read(); for (const tracker of ws.trackers) tracker.entries = tracker.entries.filter(entry => entry.id !== id); write(ws); },
  async saveUser(user) { const ws = read(); ws.user = user; write(ws); },
  async exportBackup() { download(`HORA-${localDate()}.json`, JSON.stringify({ version: 1, workspace: read() }, null, 2), 'application/json'); return true; },
  async importBackup() {
    return new Promise<boolean>((resolve, reject) => {
      const input = document.createElement('input'); input.type = 'file'; input.accept = '.json';
      input.addEventListener('cancel', () => resolve(false), { once: true });
      input.onchange = async () => { try {
        const file = input.files?.[0]; if (!file) { resolve(false); return; } if (file.size > 100 * 1024 * 1024) throw new Error('Backup is larger than 100 MB.');
        const data = validateBackup(JSON.parse(await file.text())); localStorage.setItem(`${BROWSER_KEY}.safety`, JSON.stringify({ version: 1, workspace: read() })); write(data); resolve(true);
      } catch (error) { reject(error); } }; input.click();
    });
  },
  async dataLocation() { return 'This browser’s local storage. The desktop app has a separate SQLite workspace.'; },
  async openExternal(url) { if (/^https?:\/\//i.test(url)) window.open(url, '_blank', 'noopener,noreferrer'); },
};
export const api: DesktopAPI = window.electronAPI || browserAPI;
