/** attachment: an image stored in the workspace. file: a link to a file on disk (its path), opened with its own app. */
export type ItemType = 'note' | 'todo' | 'folder' | 'attachment' | 'file';
export const ITEM_TYPES: readonly ItemType[] = ['note', 'todo', 'folder', 'attachment', 'file'];
export type Priority = 'None' | 'Low' | 'Medium' | 'High' | 'Urgent';
export type LogStatus = 'done' | 'missed' | 'rest' | 'none';
export type Theme = 'light' | 'dark' | 'system';
export type Timestamp = string | Date | null;
export interface Item {
  id: string; boardId: string; parentId: string | null; title: string;
  content: string; type: ItemType; isDone: boolean; priority: Priority;
  deadline: string | null; isPinned: boolean; tags: string[];
  dailyDate: string | null; createdAt: Timestamp; updatedAt: Timestamp;
}
export interface Board {
  id: string; title: string; color: string; isPinned: boolean;
  orderIndex: number; width: number; height: number; createdAt: Timestamp; items: Item[];
}
export interface HabitLog { date: string; status: LogStatus }
export interface Protocol {
  id: string; title: string; group: string; targetDays: number;
  color: string; createdAt: Timestamp; logs: HabitLog[];
}
export interface User { name: string; bio: string; theme: Theme; accent: string }
/**
 * A tracker logs anything with its own set of options.
 * - daily: fixed check-ins every day (e.g. five prayers), each logged with one option (Mosque, Home, Missed…).
 * - list: open-ended entries with a name and a status (e.g. job applications: Applied, Interview, Offer…).
 */
export type TrackerMode = 'daily' | 'list';
export interface TrackerOption { id: string; label: string; color: string; counts: boolean }
export interface TrackerSlot { id: string; label: string }
export interface TrackerEntry {
  id: string; date: string; slotId: string; optionId: string; title: string; note: string;
  createdAt: Timestamp; updatedAt: Timestamp;
}
export interface Tracker {
  id: string; title: string; mode: TrackerMode; color: string; icon: TrackerIcon;
  options: TrackerOption[]; slots: TrackerSlot[]; orderIndex: number; createdAt: Timestamp; entries: TrackerEntry[];
}
export const TRACKER_ICONS = ['check', 'moon', 'sun', 'briefcase', 'book', 'dumbbell', 'droplet', 'heart', 'star', 'coffee', 'music', 'wallet'] as const;
export type TrackerIcon = typeof TRACKER_ICONS[number];
export type TrackerInput = Partial<Pick<Tracker, 'id' | 'title' | 'mode' | 'color' | 'icon' | 'options' | 'slots'>>;
export interface TrackerEntryInput { id?: string; trackerId: string; date?: string; slotId?: string; optionId?: string; title?: string; note?: string }
export interface Workspace { user: User; boards: Board[]; protocols: Protocol[]; trackers: Tracker[] }
export type BoardInput = Partial<Pick<Board, 'id' | 'title' | 'color' | 'isPinned' | 'width' | 'height'>>;
export type ItemInput = Partial<Omit<Item, 'createdAt' | 'updatedAt'>>;
export type ProtocolInput = Partial<Omit<Protocol, 'createdAt' | 'logs'>>;
/** Actions the tray menu can ask the window to perform. */
export type AppCommand = 'new-note' | 'daily' | 'search';
export interface AppPreferences { closeToTray: boolean; openAtLogin: boolean; loginItemSupported: boolean }
export interface DesktopAPI {
  /** Host operating system, exposed by the desktop preload; absent in the browser workspace. */
  platform?: string;
  /** True when the window shows a blurred desktop material (Windows acrylic, macOS vibrancy). */
  material?: boolean;
  minimize(): void; maximize(): void; close(): void;
  getWorkspace(): Promise<Workspace>;
  saveBoard(data: BoardInput): Promise<string>;
  deleteBoard(id: string): Promise<void>;
  reorderBoards(ids: string[]): Promise<void>;
  saveNote(data: ItemInput): Promise<string>;
  deleteNote(id: string): Promise<void>;
  dailyNote(date: string): Promise<string>;
  saveProtocol(data: ProtocolInput): Promise<string>;
  deleteProtocol(id: string): Promise<void>;
  setLog(data: { protocolId: string; date: string; status: LogStatus }): Promise<void>;
  saveTracker(data: TrackerInput): Promise<string>;
  deleteTracker(id: string): Promise<void>;
  /** Daily trackers keep one entry per day and check-in: saving the same day and check-in replaces it. */
  saveTrackerEntry(data: TrackerEntryInput): Promise<string>;
  deleteTrackerEntry(id: string): Promise<void>;
  saveUser(data: User): Promise<void>;
  exportBackup(): Promise<boolean>;
  importBackup(): Promise<boolean>;
  dataLocation(): Promise<string>;
  openExternal(url: string): Promise<void>;
  /** Desktop only: background (tray) preferences. */
  getPreferences?(): Promise<AppPreferences>;
  setPreferences?(data: Partial<Pick<AppPreferences, 'closeToTray' | 'openAtLogin'>>): Promise<AppPreferences>;
  /** Desktop only: open a linked file with its default app, or show it in File Explorer. */
  openFile?(id: string): Promise<void>;
  revealFile?(id: string): Promise<void>;
  /** Desktop only: whether linked files still exist, and their size. */
  fileInfo?(ids: string[]): Promise<{ id: string; exists: boolean; size: number }[]>;
  /** Desktop only: the full path of a file dropped from File Explorer ('' when it has none). */
  pathForFile?(file: File): string;
  /** Desktop only: subscribe to tray commands; returns an unsubscribe function. */
  onCommand?(listener: (command: AppCommand) => void): () => void;
}
export const DEFAULT_USER: User = { name: '', bio: '', theme: 'light', accent: '#007aff' };
/** Apple system colors: blue, indigo, purple, pink, orange, green, teal, brown, graphite. */
export const BOARD_COLORS = ['#007aff', '#5856d6', '#af52de', '#ff2d55', '#ff9500', '#34c759', '#30b0c7', '#a2845e', '#8e8e93'];
export const allItems = (workspace: Workspace) => workspace.boards.flatMap(board => board.items);
/** Image attachments are inline data in the browser workspace and hora-asset:// URLs on the desktop. */
export const isImageSource = (value: string) => value.startsWith('data:image/') || value.startsWith('hora-asset://');
export const tagsFromText = (value: string) => [...new Set(value.split(',').map(tag => tag.trim().replace(/^#/, '').toLowerCase()).filter(Boolean))].slice(0, 20);
/** A plain-text preview: no frontmatter, images, or link syntax (links keep their label). */
export const excerpt = (value: string, limit = 140) => value
  .replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '')
  .replace(/!\[\[[^\]\n]*\]\]|!\[[^\]\n]*\]\([^)\n]*\)/g, ' ')
  .replace(/\[\[([^\]\n|]*\|)?([^\]\n]*)\]\]/g, '$2')
  .replace(/\[([^\]\n]*)\]\([^)\n]*\)/g, '$1')
  .replace(/^\s*(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s*)?/gm, '')
  .replace(/[#*`>[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, limit);
/** The note a wiki link points to: [[Note]], [[Note|alias]], [[Note#Heading]], or an embed ![[Note]]. */
export const linkTarget = (inner: string) => inner.split('|')[0].split('#')[0].trim();
export function wikiLinks(content: string): string[] {
  return [...content.matchAll(/\[\[([^\]\n]+)\]\]/g)].map(match => linkTarget(match[1])).filter(Boolean);
}
/** Markdown references to stored images and linked files use this scheme: ![name](attachment:<item id>). */
export const ATTACHMENT_SCHEME = 'attachment:';
/** Images in a note, in order: ![alt](attachment:id or data:/hora-asset: URL) and Obsidian ![[name]] embeds. */
const IMAGE_EMBED = /!\[[^\]\n]*\]\(<?([^)\s>]+)>?[^)\n]*\)|!\[\[([^\]\n|#]+)/g;
/** Stored images and linked files, looked up by id or (for ![[name]] embeds) by title. */
export function assetIndex(items: Item[]) {
  const byId = new Map<string, Item>(); const byTitle = new Map<string, Item>();
  for (const item of items) if (item.type === 'attachment' || item.type === 'file') { byId.set(item.id, item); if (!byTitle.has(item.title.toLowerCase())) byTitle.set(item.title.toLowerCase(), item); }
  return { byId, byTitle };
}
type AssetIndex = ReturnType<typeof assetIndex>;
/** Attachments a note refers to, by id. */
export function referencedAssets(content: string, index: AssetIndex): Item[] {
  const found: Item[] = [];
  for (const match of content.matchAll(/\]\(attachment:([^)\s]+)\)/g)) { const item = index.byId.get(match[1]); if (item) found.push(item); }
  for (const match of content.matchAll(/!\[\[([^\]\n|#]+)/g)) { const item = index.byTitle.get(match[1].trim().toLowerCase()); if (item) found.push(item); }
  return found;
}
/** Images that belong to a note (embedded or linked from one): shown inside it, not as items of their own. */
export function noteAssets(items: Item[]): Set<string> {
  const index = assetIndex(items); const ids = new Set<string>();
  for (const item of items) if (item.type === 'note' && (item.content.includes(ATTACHMENT_SCHEME) || item.content.includes('![['))) for (const asset of referencedAssets(item.content, index)) ids.add(asset.id);
  return ids;
}
/** A note's first image, as a URL to show on cards, or null. */
export function noteCover(note: Item, index: AssetIndex): string | null {
  if (note.type !== 'note') return null;
  for (const match of note.content.matchAll(IMAGE_EMBED)) {
    if (match[2]) { const item = index.byTitle.get(match[2].trim().toLowerCase()); if (item?.type === 'attachment' && isImageSource(item.content)) return item.content; continue; }
    const url = match[1];
    if (url.startsWith(ATTACHMENT_SCHEME)) { const item = index.byId.get(url.slice(ATTACHMENT_SCHEME.length)); if (item?.type === 'attachment' && isImageSource(item.content)) return item.content; }
    else if (isImageSource(url)) return url;
  }
  return null;
}
export const fileExtension = (name: string) => { const dot = name.lastIndexOf('.'); return dot > 0 && dot < name.length - 1 ? name.slice(dot + 1).toLowerCase() : ''; };
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`; const units = ['KB', 'MB', 'GB']; let value = bytes / 1024; let unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++; }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}
