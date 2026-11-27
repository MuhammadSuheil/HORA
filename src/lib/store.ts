import { create } from 'zustand';
import { api } from './api';
import type { Board, DesktopAPI, Item, ItemType, Workspace } from './model';

interface Toast { id: number; message: string; error: boolean }
interface Store {
  workspace: Workspace | null; loading: boolean; error: string | null; toasts: Toast[];
  searchOpen: boolean; capture: { type: ItemType; boardId?: string; parentId?: string } | null;
  /** The board being created ('new') or edited, from any page. */
  boardForm: Board | 'new' | null;
  confirmation: { title: string; message: string; resolve: (value: boolean) => void } | null;
  refresh(): Promise<void>;
  /** Runs a mutation in order. `refresh: false` skips re-reading the whole workspace (pair it with patchItem). */
  act<T>(operation: (client: DesktopAPI) => Promise<T>, message?: string, options?: { refresh?: boolean }): Promise<{ value: T } | undefined>;
  /** Applies an already-saved change to one item locally, keeping its position within its board. */
  patchItem(id: string, patch: Partial<Item>): void;
  notify(message: string, error?: boolean): void;
  confirm(title: string, message: string): Promise<boolean>;
}
let queue: Promise<unknown> = Promise.resolve();
/** Electron prefixes IPC rejections with "Error invoking remote method 'x': Error:"; show only the human message. */
export function readableError(error: unknown, fallback = 'Could not save. Please try again.'): string {
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  const message = raw.replace(/^Error invoking remote method '[^']+':\s*/, '').replace(/^(?:[A-Za-z]*Error:\s*)+/, '').trim();
  return message || fallback;
}
export const useWorkspace = create<Store>((set, get) => ({
  workspace: null, loading: true, error: null, toasts: [], searchOpen: false, capture: null, boardForm: null, confirmation: null,
  async refresh() { try { const workspace = await api.getWorkspace(); set({ workspace, loading: false, error: null }); } catch (error) { set({ loading: false, error: readableError(error, 'Could not open workspace.') }); } },
  async act<T>(operation: (client: DesktopAPI) => Promise<T>, message?: string, options?: { refresh?: boolean }) {
    const task = queue.then(async () => {
      try {
        const value = await operation(api);
        if (options?.refresh !== false) set({ workspace: await api.getWorkspace(), error: null });
        if (message) get().notify(message); return { value };
      }
      catch (error) { get().notify(readableError(error), true); return undefined; }
    }); queue = task; return task;
  },
  patchItem(id, patch) {
    set(state => {
      if (!state.workspace) return {};
      const current = state.workspace.boards.flatMap(board => board.items).find(item => item.id === id); if (!current) return {};
      const next: Item = { ...current, ...patch };
      const boards = state.workspace.boards.map(board => {
        if (board.id === current.boardId && board.id === next.boardId) return { ...board, items: board.items.map(item => item.id === id ? next : item) };
        if (board.id === current.boardId) return { ...board, items: board.items.filter(item => item.id !== id) };
        if (board.id === next.boardId) return { ...board, items: [...board.items, next] };
        return board;
      });
      return { workspace: { ...state.workspace, boards } };
    });
  },
  notify(message, error = false) { const id = Date.now() + Math.random(); set(state => ({ toasts: [...state.toasts.slice(-2), { id, message, error }] })); setTimeout(() => set(state => ({ toasts: state.toasts.filter(toast => toast.id !== id) })), error ? 8000 : 4000); },
  confirm(title, message) { return new Promise(resolve => set({ confirmation: { title, message, resolve } })); },
}));
export const openBoardForm = (board: Board | 'new') => useWorkspace.setState({ boardForm: board });
export const openCapture = (type: ItemType = 'note', boardId?: string, parentId?: string) => useWorkspace.setState({ capture: { type, boardId, parentId } });
