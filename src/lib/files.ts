/*
 * Files from outside the app: dropped from File Explorer, picked in a dialog, or pasted. Small things are stored
 * (images, Markdown); everything else is linked by its path and opened with its own app.
 */
import { useEffect, useState } from 'react';
import { api, isDesktop } from './api';
import { useWorkspace } from './store';
import { ATTACHMENT_SCHEME, type DesktopAPI, type Item, type Workspace } from './model';
import { ATTACHMENTS_FOLDER, kindOf, MAX_IMAGE_BYTES, planImport, type ImportPlan, type SourceFile } from './importer';

const MAX_MARKDOWN_BYTES = 8 * 1024 * 1024;
export interface PickedFile { file: File; path: string }

/**
 * The files in a drop, walking into dropped folders. Call it synchronously inside the drop handler: the browser
 * empties the DataTransfer once the event is over. Hidden folders such as .obsidian are skipped.
 */
export function droppedFiles(transfer: DataTransfer): { folder: boolean; files: Promise<PickedFile[]> } {
  const entries = [...transfer.items].filter(item => item.kind === 'file').map(item => item.webkitGetAsEntry?.() ?? null);
  const loose = [...transfer.files];
  if (!entries.length || entries.some(entry => !entry)) return { folder: false, files: Promise.resolve(loose.map(file => ({ file, path: file.name }))) };
  return { folder: entries.some(entry => entry!.isDirectory), files: Promise.all(entries.map(entry => walk(entry!))).then(lists => lists.flat()) };
}
async function walk(entry: FileSystemEntry): Promise<PickedFile[]> {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
    return [{ file, path: entry.fullPath.replace(/^\/+/, '') }];
  }
  const reader = (entry as FileSystemDirectoryEntry).createReader(); const children: FileSystemEntry[] = [];
  // readEntries returns entries in batches until it returns an empty one.
  for (;;) { const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject)); if (!batch.length) break; children.push(...batch); }
  return (await Promise.all(children.filter(child => !child.name.startsWith('.')).map(walk))).flat();
}
/** Files from an <input type="file">, keeping folder structure when a folder was picked. */
export const pickedFiles = (list: FileList | null): PickedFile[] => [...(list || [])].map(file => ({ file, path: file.webkitRelativePath || file.name }));
export const hasFiles = (transfer: DataTransfer | null) => !!transfer && [...transfer.types].includes('Files');

const dataUrl = (file: File) => new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); });
/** Reads what each file needs: text for notes, data for images, the full path for anything linked. */
export async function readSources(picked: PickedFile[]): Promise<SourceFile[]> {
  const sources: SourceFile[] = [];
  // A few at a time, so a large vault doesn't hold every file in memory at once.
  for (let index = 0; index < picked.length; index += 16) {
    sources.push(...await Promise.all(picked.slice(index, index + 16).map(async ({ file, path }) => {
      const source: SourceFile = { path, size: file.size, absolutePath: api.pathForFile?.(file) || undefined };
      const kind = kindOf(source);
      if (kind === 'markdown' && file.size <= MAX_MARKDOWN_BYTES) source.text = await file.text();
      if (kind === 'image' && file.size <= MAX_IMAGE_BYTES) source.dataUrl = await dataUrl(file);
      return source;
    })));
  }
  return sources;
}

/** Existing folder paths per board ("attachments", "projects/2026"), so imports reuse them. */
export function folderPaths(workspace: Workspace): Map<string, Map<string, string>> {
  const result = new Map<string, Map<string, string>>();
  for (const board of workspace.boards) {
    const byId = new Map(board.items.map(item => [item.id, item])); const paths = new Map<string, string>();
    for (const item of board.items) {
      if (item.type !== 'folder') continue;
      const segments: string[] = []; let current: Item | undefined = item; let guard = 0;
      while (current && guard++ < 50) { segments.unshift(current.title.toLowerCase()); current = current.parentId ? byId.get(current.parentId) : undefined; }
      paths.set(segments.join('/'), item.id);
    }
    result.set(board.id, paths);
  }
  return result;
}
const boardTitles = (workspace: Workspace) => new Map(workspace.boards.map(board => [board.title.toLowerCase(), board.id]));

function summary(plan: ImportPlan): string {
  const parts = [plan.counts.notes && `${plan.counts.notes} ${plan.counts.notes === 1 ? 'note' : 'notes'}`, plan.counts.images && `${plan.counts.images} ${plan.counts.images === 1 ? 'image' : 'images'}`, plan.counts.files && `${plan.counts.files} linked ${plan.counts.files === 1 ? 'file' : 'files'}`].filter(Boolean) as string[];
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  return `Imported ${list}${plan.skipped.length ? ` · ${plan.skipped.length} skipped` : ''}`;
}
const skippedHint = () => isDesktop ? 'Those files couldn’t be read.' : 'Linking PDFs and other files needs the desktop app; the browser can import Markdown and images.';

/** Applies a plan: boards first, then folders (parents before children), notes, images, and links. */
async function applyPlan(plan: ImportPlan) {
  return useWorkspace.getState().act(async (client: DesktopAPI) => {
    for (const board of plan.boards) await client.saveBoard(board);
    for (const item of plan.items) await client.saveNote({ id: item.id, boardId: item.boardId, parentId: item.parentId, type: item.type, title: item.title, content: item.content, tags: item.tags });
    return plan;
  }, summary(plan));
}

/**
 * Imports files or folders. With a board, everything goes into it; without one, a dropped vault's top-level folders
 * become boards (reusing boards with the same name) and loose files go to an "Inbox" board.
 */
export async function importFiles(picked: PickedFile[], { boardId, folder = false }: { boardId?: string; folder?: boolean } = {}) {
  if (!picked.length) return;
  const { notify } = useWorkspace.getState();
  if (picked.length > 25) notify(`Importing ${picked.length} files…`);
  const sources = await readSources(picked);
  const workspace = useWorkspace.getState().workspace!;
  const plan = planImport(sources, {
    newId: () => crypto.randomUUID(), targetBoardId: boardId, existingFolders: folderPaths(workspace), existingBoards: boardTitles(workspace),
    rootTitle: folder ? undefined : 'Inbox',
  });
  if (!plan.items.length) { notify(`Nothing to import. ${skippedHint()}`, true); return; }
  const result = await applyPlan(plan);
  if (result && plan.skipped.length && !isDesktop) notify(skippedHint());
  return result?.value;
}

/** The board's top-level "Attachments" folder, created on first use. */
async function attachmentsFolder(client: DesktopAPI, boardId: string): Promise<string> {
  const board = useWorkspace.getState().workspace?.boards.find(entry => entry.id === boardId);
  const existing = board?.items.find(item => item.type === 'folder' && !item.parentId && item.title.toLowerCase() === ATTACHMENTS_FOLDER.toLowerCase());
  return existing?.id || client.saveNote({ boardId, parentId: null, type: 'folder', title: ATTACHMENTS_FOLDER });
}
const label = (name: string) => name.replace(/[[\]]/g, '');
/**
 * Stores files dropped or pasted into a note and returns the Markdown to insert: images are embedded, Markdown files
 * become their own notes (linked), and other files are linked by path (desktop).
 */
export async function attachToNote(files: File[], boardId: string): Promise<string[]> {
  const sources = await readSources(files.map(file => ({ file, path: file.name || 'Pasted image.png' })));
  let skipped = 0;
  const result = await useWorkspace.getState().act(async client => {
    const snippets: string[] = []; let folder: string | null = null;
    const inFolder = async () => folder ??= await attachmentsFolder(client, boardId);
    for (const source of sources) {
      const kind = kindOf(source); const name = label(source.path);
      if (kind === 'image' && source.dataUrl) snippets.push(`![${name}](${ATTACHMENT_SCHEME}${await client.saveNote({ boardId, parentId: await inFolder(), type: 'attachment', title: name, content: source.dataUrl })})`);
      else if (kind === 'file' && source.absolutePath) snippets.push(`[${name}](${ATTACHMENT_SCHEME}${await client.saveNote({ boardId, parentId: await inFolder(), type: 'file', title: name, content: source.absolutePath })})`);
      else if (kind === 'markdown' && source.text !== undefined) { const title = name.replace(/\.[^.]+$/, ''); await client.saveNote({ boardId, type: 'note', title, content: source.text }); snippets.push(`[[${title}]]`); }
      else skipped++;
    }
    return snippets;
  }, files.length > 1 ? `Added ${files.length - skipped} files` : undefined);
  if (skipped) useWorkspace.getState().notify(`${skipped === 1 ? 'A file was' : `${skipped} files were`} skipped. ${skippedHint()}`, true);
  return result?.value || [];
}

// ---------- Linked files ----------
export function openLinkedFile(item: Item) {
  if (!api.openFile) { useWorkspace.getState().notify('Opening linked files needs the desktop app.', true); return; }
  void useWorkspace.getState().act(client => client.openFile!(item.id), undefined, { refresh: false });
}
export function revealLinkedFile(item: Item) {
  if (!api.revealFile) { useWorkspace.getState().notify('Showing files needs the desktop app.', true); return; }
  void useWorkspace.getState().act(client => client.revealFile!(item.id), undefined, { refresh: false });
}
export type FileStatus = { exists: boolean; size: number };
/** Whether linked files still exist (and their size), rechecked when the window regains focus. */
export function useFileStatus(items: Item[]): Map<string, FileStatus> {
  const key = items.filter(item => item.type === 'file').map(item => item.id).join(',');
  const [status, setStatus] = useState<Map<string, FileStatus>>(() => new Map());
  useEffect(() => {
    if (!key || !api.fileInfo) return;
    let live = true;
    const check = () => { void api.fileInfo!(key.split(',')).then(list => { if (live) setStatus(new Map(list.map(entry => [entry.id, { exists: entry.exists, size: entry.size }]))); }).catch(() => undefined); };
    check(); window.addEventListener('focus', check);
    return () => { live = false; window.removeEventListener('focus', check); };
  }, [key]);
  return status;
}
