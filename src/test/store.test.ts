import { describe, it, expect, beforeEach } from 'vitest';
import { readableError, useWorkspace } from '../lib/store';
import { DEFAULT_USER, type Item, type Workspace } from '../lib/model';

const item = (id: string, boardId: string, title = id): Item => ({ id, boardId, parentId: null, title, content: '', type: 'note', isDone: false, priority: 'None', deadline: null, isPinned: false, tags: [], dailyDate: null, createdAt: null, updatedAt: null });
const workspace = (): Workspace => ({
  user: { ...DEFAULT_USER },
  boards: [
    { id: 'a', title: 'A', color: '#007aff', isPinned: false, orderIndex: 0, width: 320, height: 300, createdAt: null, items: [item('1', 'a'), item('2', 'a'), item('3', 'a')] },
    { id: 'b', title: 'B', color: '#ff9500', isPinned: false, orderIndex: 1, width: 320, height: 300, createdAt: null, items: [item('4', 'b')] },
  ],
  protocols: [], trackers: [],
});

describe('readable errors', () => {
  it('strips Electron IPC prefixes so people see only the message', () => {
    expect(readableError(new Error("Error invoking remote method 'note:save': Error: Choose a board."))).toBe('Choose a board.');
    expect(readableError(new Error('TypeError: Invalid text.'))).toBe('Invalid text.');
    expect(readableError('Plain message')).toBe('Plain message');
  });
  it('falls back when there is nothing human to show', () => {
    expect(readableError(undefined)).toBe('Could not save. Please try again.');
    expect(readableError(new Error("Error invoking remote method 'x': "), 'Fallback')).toBe('Fallback');
  });
});

describe('local item patching (autosave without a full reload)', () => {
  beforeEach(() => useWorkspace.setState({ workspace: workspace() }));
  const ids = (boardId: string) => useWorkspace.getState().workspace!.boards.find(board => board.id === boardId)!.items.map(entry => entry.id);

  it('updates an item in place and keeps its position', () => {
    useWorkspace.getState().patchItem('2', { title: 'Renamed', content: 'New words' });
    const patched = useWorkspace.getState().workspace!.boards[0].items[1];
    expect(patched).toMatchObject({ id: '2', title: 'Renamed', content: 'New words' });
    expect(ids('a')).toEqual(['1', '2', '3']);
  });
  it('moves an item when its board changes', () => {
    useWorkspace.getState().patchItem('2', { boardId: 'b' });
    expect(ids('a')).toEqual(['1', '3']);
    expect(ids('b')).toEqual(['4', '2']);
  });
  it('leaves other boards untouched (same object) so they do not re-render', () => {
    const before = useWorkspace.getState().workspace!.boards[1];
    useWorkspace.getState().patchItem('1', { title: 'Only A changes' });
    expect(useWorkspace.getState().workspace!.boards[1]).toBe(before);
  });
  it('ignores unknown items', () => {
    const before = useWorkspace.getState().workspace;
    useWorkspace.getState().patchItem('missing', { title: 'Nope' });
    expect(useWorkspace.getState().workspace).toBe(before);
  });
});
