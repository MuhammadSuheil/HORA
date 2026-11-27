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
export interface Workspace { user: User; boards: Board[]; protocols: Protocol[] }
export type BoardInput = Partial<Pick<Board, 'id' | 'title' | 'color' | 'isPinned' | 'width' | 'height'>>;
export type ItemInput = Partial<Omit<Item, 'createdAt' | 'updatedAt'>>;
export type ProtocolInput = Partial<Omit<Protocol, 'createdAt' | 'logs'>>;
export interface DesktopAPI {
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
  saveUser(data: User): Promise<void>;
  exportBackup(): Promise<boolean>;
  importBackup(): Promise<boolean>;
  dataLocation(): Promise<string>;
  openExternal(url: string): Promise<void>;
}
export const DEFAULT_USER: User = { name: '', bio: '', theme: 'light', accent: '#516b88' };
export const BOARD_COLORS = ['#516b88', '#477869', '#bb8155', '#657ca5', '#a26d79', '#8c8855', '#85789e'];
export const allItems = (workspace: Workspace) => workspace.boards.flatMap(board => board.items);
export const tagsFromText = (value: string) => [...new Set(value.split(',').map(tag => tag.trim().replace(/^#/, '').toLowerCase()).filter(Boolean))].slice(0, 20);
export const excerpt = (value: string, limit = 140) => value.replace(/[#*`>[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, limit);
export function wikiLinks(content: string): string[] {
  return [...content.matchAll(/\[\[([^\]\n]+)\]\]/g)].map(match => match[1].trim());
}
