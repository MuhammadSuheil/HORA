import type { NavigateFunction } from 'react-router-dom';
import { ArrowUpRight, CircleCheck, Copy, FileText, Folder, FolderOpen, Image, ListTodo, Maximize2, PanelsTopLeft, Pencil, Pin, Plus, RotateCcw, Star, Trash2, Unlink } from 'lucide-react';
import { openLinkedFile, revealLinkedFile } from './files';
import { isDesktop } from './api';
import { useWorkspace, openCapture, openBoardForm } from './store';
import type { Board, Item } from './model';
import type { MenuItem } from './menu';

const nouns = { note: 'note', todo: 'task', folder: 'folder', attachment: 'image', file: 'file link' } as const;
const capitalized = (value: string) => value[0].toUpperCase() + value.slice(1);

/** Asks first, then deletes a note, task, folder (with its contents), or image. */
export async function deleteItem(item: Item): Promise<boolean> {
  const { confirm, act } = useWorkspace.getState(); const noun = nouns[item.type];
  if (item.type === 'file') {
    if (!await confirm('Remove this link?', `“${item.title}” is removed from HORA. The file itself stays where it is on your computer.`)) return false;
    return !!await act(client => client.deleteNote(item.id), 'Link removed');
  }
  const contents = item.type === 'folder' ? ' and everything inside it' : '';
  if (!await confirm(`Delete this ${noun}?`, `“${item.title}”${contents} will be deleted. A safety backup is saved first.`)) return false;
  return !!await act(client => client.deleteNote(item.id), `${capitalized(noun)} deleted`);
}
export async function deleteBoard(board: Board): Promise<boolean> {
  const { confirm, act } = useWorkspace.getState();
  if (!await confirm('Delete this board?', `“${board.title}” and everything inside it will be deleted. A safety backup is saved before deletion.`)) return false;
  return !!await act(client => client.deleteBoard(board.id), 'Board deleted');
}
const toggleDone = (item: Item) => void useWorkspace.getState().act(client => client.saveNote({ id: item.id, isDone: !item.isDone }), item.isDone ? 'Task reopened' : 'Task completed');
const toggleFavorite = (item: Item) => void useWorkspace.getState().act(client => client.saveNote({ id: item.id, isPinned: !item.isPinned }), item.isPinned ? 'Removed from Favorites' : 'Added to Favorites');

/** The right-click menu for a note, task, folder, or image, wherever it appears. */
export function itemMenu(item: Item, navigate: NavigateFunction, { inShelter = false } = {}): MenuItem[] {
  const reveal: MenuItem[] = inShelter ? [] : [{ label: 'Show in Shelter', icon: PanelsTopLeft, onSelect: () => navigate(`/notes?board=${item.boardId}`) }];
  const remove: MenuItem = { label: `Delete ${capitalized(nouns[item.type])}`, icon: Trash2, danger: true, onSelect: () => void deleteItem(item) };
  if (item.type === 'todo') return [
    { label: item.isDone ? 'Reopen Task' : 'Mark as Complete', icon: item.isDone ? RotateCcw : CircleCheck, onSelect: () => toggleDone(item) },
    { label: 'Edit Task…', icon: Pencil, onSelect: () => navigate(`/tasks?item=${item.id}`) }, ...reveal, 'separator', remove,
  ];
  if (item.type === 'file') return [
    { label: 'Open', icon: ArrowUpRight, disabled: !isDesktop, onSelect: () => openLinkedFile(item) },
    { label: 'Show in File Explorer', icon: FolderOpen, disabled: !isDesktop, onSelect: () => revealLinkedFile(item) },
    { label: 'Copy Path', icon: Copy, onSelect: () => void navigator.clipboard.writeText(item.content).then(() => useWorkspace.getState().notify('Path copied')) },
    ...reveal, 'separator', { label: 'Remove Link', icon: Unlink, danger: true, onSelect: () => void deleteItem(item) },
  ];
  if (item.type === 'folder') return [
    { label: 'Add a Note Here', icon: Plus, onSelect: () => openCapture('note', item.boardId, item.id) },
    { label: 'Rename Folder…', icon: Pencil, onSelect: () => navigate(`/note/${item.id}`) }, ...reveal, 'separator', remove,
  ];
  return [
    { label: item.type === 'attachment' ? 'Open Image' : 'Open Note', icon: ArrowUpRight, onSelect: () => navigate(`/note/${item.id}`) },
    { label: item.isPinned ? 'Remove from Favorites' : 'Add to Favorites', icon: Star, onSelect: () => toggleFavorite(item) }, ...reveal, 'separator', remove,
  ];
}

/** The right-click menu for a board: create, add to it, edit, pin, focus, delete. */
export function boardMenu(board: Board, navigate: NavigateFunction, { onDelete = deleteBoard, focused = false, extra = [] }: { onDelete?(board: Board): unknown; focused?: boolean; extra?: MenuItem[] } = {}): MenuItem[] {
  const act = useWorkspace.getState().act;
  return [
    { label: 'New Board…', icon: Plus, onSelect: () => openBoardForm('new') }, 'separator',
    { heading: `Add to ${board.title}` },
    { label: 'Note', icon: FileText, onSelect: () => openCapture('note', board.id) },
    { label: 'Task', icon: ListTodo, onSelect: () => openCapture('todo', board.id) },
    { label: 'Folder', icon: Folder, onSelect: () => openCapture('folder', board.id) },
    { label: 'Image', icon: Image, onSelect: () => openCapture('attachment', board.id) }, 'separator',
    { label: 'Edit Board…', icon: Pencil, onSelect: () => openBoardForm(board) },
    { label: board.isPinned ? 'Unpin' : 'Pin to Top', icon: Pin, onSelect: () => void act(client => client.saveBoard({ id: board.id, isPinned: !board.isPinned })) },
    { label: focused ? 'Show All Boards' : 'Focus Board', icon: Maximize2, onSelect: () => navigate(focused ? '/notes' : `/notes?board=${board.id}`) }, 'separator', ...extra, ...(extra.length ? ['separator' as const] : []),
    { label: 'Delete Board', icon: Trash2, danger: true, onSelect: () => void onDelete(board) },
  ];
}
