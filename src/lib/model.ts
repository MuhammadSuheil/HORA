export type ItemType = 'note' | 'todo' | 'folder' | 'attachment';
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
export const excerpt = (value: string, limit = 140) => value.replace(/[#*`>[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, limit);
export function wikiLinks(content: string): string[] {
  return [...content.matchAll(/\[\[([^\]\n]+)\]\]/g)].map(match => match[1].trim());
}
