import { create } from 'zustand';
import { api } from './api';
import type { DesktopAPI, ItemType, Workspace } from './model';

interface Toast { id: number; message: string; error: boolean }
interface Store {
  workspace: Workspace | null; loading: boolean; error: string | null; toasts: Toast[];
  searchOpen: boolean; capture: { type: ItemType; boardId?: string; parentId?: string } | null;
  confirmation: { title: string; message: string; resolve: (value: boolean) => void } | null;
  refresh(): Promise<void>;
  act<T>(operation: (client: DesktopAPI) => Promise<T>, message?: string): Promise<{ value: T } | undefined>;
  notify(message: string, error?: boolean): void;
  confirm(title: string, message: string): Promise<boolean>;
}
let queue: Promise<unknown> = Promise.resolve();
export const useWorkspace = create<Store>((set, get) => ({
  workspace: null, loading: true, error: null, toasts: [], searchOpen: false, capture: null, confirmation: null,
  async refresh() { try { const workspace = await api.getWorkspace(); set({ workspace, loading: false, error: null }); } catch (error) { set({ loading: false, error: String(error) }); } },
  async act<T>(operation: (client: DesktopAPI) => Promise<T>, message?: string) {
    const task = queue.then(async () => {
      try { const value = await operation(api); const workspace = await api.getWorkspace(); set({ workspace, error: null }); if (message) get().notify(message); return { value }; }
      catch (error) { get().notify(error instanceof Error ? error.message : 'Could not save. Please try again.', true); return undefined; }
    }); queue = task; return task;
  },
  notify(message, error = false) { const id = Date.now() + Math.random(); set(state => ({ toasts: [...state.toasts.slice(-2), { id, message, error }] })); setTimeout(() => set(state => ({ toasts: state.toasts.filter(toast => toast.id !== id) })), error ? 8000 : 4000); },
  confirm(title, message) { return new Promise(resolve => set({ confirmation: { title, message, resolve } })); },
}));
export const openCapture = (type: ItemType = 'note', boardId?: string, parentId?: string) => useWorkspace.setState({ capture: { type, boardId, parentId } });
