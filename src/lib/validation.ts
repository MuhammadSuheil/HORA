import type { Item, Workspace } from './model';
export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid data.');
  return value as Record<string, unknown>;
}
export function text(value: unknown, max = 500): string {
  if (typeof value !== 'string' || value.length > max) throw new Error('Invalid text.'); return value;
}
export function color(value: unknown): string {
  const result = text(value, 7); if (!/^#[0-9a-f]{6}$/i.test(result)) throw new Error('Choose a valid color.'); return result;
}
export function day(value: unknown): string {
  const result = text(value, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result) || new Date(`${result}T12:00:00Z`).toISOString().slice(0, 10) !== result) throw new Error('Invalid date.');
  return result;
}
export function choice<T extends string>(value: unknown, options: readonly T[]): T {
  if (!options.includes(value as T)) throw new Error('Invalid option.'); return value as T;
}
export function number(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw new Error('Number out of range.'); return value;
}
export function boolean(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new Error('Invalid toggle.'); return value;
}
export function validateBackup(value: unknown): Workspace {
  const envelope = record(value);
  if (envelope.version !== 1) throw new Error('This backup version is not supported.');
  const data = record(envelope.workspace); const user = record(data.user);
  text(user.name); text(user.bio, 5000); color(user.accent); choice(user.theme, ['light', 'dark', 'system']);
  if (!Array.isArray(data.boards) || !Array.isArray(data.protocols)) throw new Error('Incomplete backup.');
  const ids = new Set<string>(); const items = new Map<string, Item>(); const daily = new Set<string>();
  const unique = (value: unknown) => { const id = text(value, 200); if (!id || ids.has(id)) throw new Error('Duplicate or empty ID.'); ids.add(id); return id; };
  const timestamp = (value: unknown) => { if (value !== null && (typeof value !== 'string' || Number.isNaN(Date.parse(value)))) throw new Error('Invalid timestamp.'); };
  for (const raw of data.boards) {
    const board = record(raw); const id = unique(board.id); text(board.title); color(board.color); boolean(board.isPinned);
    number(board.width, 0, 2000); number(board.height, 0, 10000); number(board.orderIndex, 0, 1000000); timestamp(board.createdAt);
    if (!Array.isArray(board.items)) throw new Error('Missing board items.');
    for (const rawItem of board.items) {
      const item = record(rawItem); const itemId = unique(item.id);
      if (item.boardId !== id) throw new Error('Item belongs to a different board.');
      text(item.title); text(item.content, 32 * 1024 * 1024); choice(item.type, ['note', 'todo', 'folder', 'attachment']);
      choice(item.priority, ['None', 'Low', 'Medium', 'High', 'Urgent']); boolean(item.isDone); boolean(item.isPinned);
      if (item.deadline !== null && (typeof item.deadline !== 'string' || Number.isNaN(Date.parse(item.deadline)))) throw new Error('Invalid deadline.');
      if (!Array.isArray(item.tags) || item.tags.length > 20) throw new Error('Invalid tags.'); item.tags.forEach(tag => text(tag, 100));
      if (item.parentId !== null) text(item.parentId, 200);
      if (item.dailyDate !== null) { const date = day(item.dailyDate); if (daily.has(date)) throw new Error('Duplicate daily note.'); daily.add(date); }
      timestamp(item.createdAt); timestamp(item.updatedAt); items.set(itemId, item as unknown as Item);
    }
  }
  for (const item of items.values()) {
    const visited = new Set([item.id]); let current = item;
    while (current.parentId) {
      const parent = items.get(current.parentId);
      if (!parent || parent.type !== 'folder' || parent.boardId !== item.boardId || visited.has(parent.id)) throw new Error('Invalid folder hierarchy.');
      visited.add(parent.id); current = parent;
    }
  }
  for (const raw of data.protocols) {
    const protocol = record(raw); unique(protocol.id); text(protocol.title); text(protocol.group); color(protocol.color);
    number(protocol.targetDays, 1, 7); timestamp(protocol.createdAt);
    if (!Array.isArray(protocol.logs)) throw new Error('Missing habit logs.'); const dates = new Set<string>();
    for (const rawLog of protocol.logs) {
      const log = record(rawLog); const date = day(log.date); if (dates.has(date)) throw new Error('Duplicate habit date.'); dates.add(date);
      choice(log.status, ['done', 'missed', 'rest', 'none']);
    }
  }
  return data as unknown as Workspace;
}
