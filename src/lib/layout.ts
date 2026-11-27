import type { Board } from './model';
export function boardSpan(board: Pick<Board, 'width' | 'height'>, columns: number) {
  return { cols: Math.max(2, Math.min(columns, Math.round((board.width || 320) / 160))), rows: Math.max(2, Math.min(6, Math.round((board.height || 300) / 100))) };
}
export function reorder<T extends { id: string }>(items: T[], from: string, to: string): T[] {
  const source = items.findIndex(item => item.id === from); const target = items.findIndex(item => item.id === to);
  if (source < 0 || target < 0 || source === target) return items;
  const next = [...items]; const [item] = next.splice(source, 1); next.splice(target, 0, item); return next;
}
