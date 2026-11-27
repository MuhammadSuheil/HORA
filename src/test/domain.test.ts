import { describe, it, expect } from 'vitest';
import { localDate, mondayOf, weekStats, streak, dateTimeInput } from '../lib/dates';
import { reorder, boardSpan } from '../lib/layout';
import { validateBackup } from '../lib/validation';
import { DEFAULT_USER, type Protocol, type Workspace } from '../lib/model';

const habit: Protocol = { id: 'h', title: 'Reading', group: 'Personal', targetDays: 5, color: '#477869', createdAt: '2026-10-01T12:00:00Z', logs: [] };
describe('calendar and habit rules', () => {
  it('uses local calendar components rather than UTC keys', () => {
    const date = new Date(2026, 9, 26, 0, 30);
    expect(localDate(date)).toBe('2026-10-26'); expect(localDate(mondayOf(date))).toBe('2026-10-26');
    expect(dateTimeInput(date.toISOString())).toBe('2026-10-26T00:30');
  });
  it('one completion does not make a full week perfect', () => {
    expect(weekStats({ ...habit, logs: [{ date: '2026-10-26', status: 'done' }] }, new Date(2026, 9, 26), new Date(2026, 10, 1))).toEqual({ done: 1, target: 5, rate: 20, rank: 'D' });
  });
  it('ignores future completions and completions in another week', () => {
    const logs: Protocol['logs'] = [{ date: '2026-10-25', status: 'done' }, { date: '2026-10-26', status: 'done' }, { date: '2026-10-30', status: 'done' }];
    expect(weekStats({ ...habit, logs }, new Date(2026, 9, 26), new Date(2026, 9, 27)).done).toBe(1);
  });
  it('rest preserves the streak, while a missed day breaks it', () => {
    const logs: Protocol['logs'] = [{ date: '2026-10-26', status: 'done' }, { date: '2026-10-27', status: 'rest' }, { date: '2026-10-28', status: 'done' }];
    expect(streak({ ...habit, logs }, new Date(2026, 9, 29))).toBe(2);
    expect(streak({ ...habit, logs: [...logs, { date: '2026-10-29', status: 'missed' }] }, new Date(2026, 9, 29))).toBe(0);
  });
});
describe('board layout', () => {
  it('reorders the complete collection without dropping hidden boards', () => {
    const items = [{ id: 'a' }, { id: 'hidden' }, { id: 'b' }];
    expect(reorder(items, 'a', 'b').map(item => item.id)).toEqual(['hidden', 'b', 'a']); expect(items[0].id).toBe('a');
  });
  it('clamps a wide card to the available columns', () => { expect(boardSpan({ width: 960, height: 300 }, 2)).toEqual({ cols: 2, rows: 3 }); });
});
describe('backup validation', () => {
  const workspace: Workspace = { user: DEFAULT_USER, boards: [], protocols: [habit], trackers: [] };
  it('accepts a valid backup', () => { expect(validateBackup({ version: 1, workspace })).toEqual(workspace); });
  it('rejects unknown versions and duplicate dates before restoring', () => {
    expect(() => validateBackup({ version: 2, workspace })).toThrow();
    expect(() => validateBackup({ version: 1, workspace: { ...workspace, protocols: [{ ...habit, logs: [{ date: '2026-10-26', status: 'done' }, { date: '2026-10-26', status: 'rest' }] }] } })).toThrow('Duplicate habit date');
  });
});
