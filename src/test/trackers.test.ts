import { describe, expect, it } from 'vitest';
import { DEFAULT_USER, type Tracker, type Workspace } from '../lib/model';
import { TRACKER_TEMPLATES, completionRate, daySummary, keptEntries, optionCounts, resolveTracker, resolveTrackerEntry, trackerStreak, weeklyCounts } from '../lib/trackers';
import { validateBackup } from '../lib/validation';

const now = new Date(2026, 10, 4, 18, 0); // Wednesday, November 4, 2026
let counter = 0; const nextId = () => `entry-${++counter}`;
const prayer = (): Tracker => ({
  id: 'prayer', title: 'Prayer', mode: 'daily', color: '#34c759', icon: 'moon', orderIndex: 0, createdAt: '2026-11-01T00:00:00Z', entries: [],
  slots: [{ id: 'fajr', label: 'Fajr' }, { id: 'isha', label: 'Isha' }],
  options: [{ id: 'mosque', label: 'Mosque', color: '#34c759', counts: true }, { id: 'home', label: 'Home', color: '#007aff', counts: true }, { id: 'missed', label: 'Missed', color: '#ff3b30', counts: false }],
});
const jobs = (): Tracker => ({ ...prayer(), id: 'jobs', title: 'Job applications', mode: 'list', slots: [], options: [{ id: 'applied', label: 'Applied', color: '#007aff', counts: false }, { id: 'offer', label: 'Offer', color: '#34c759', counts: true }] });
const log = (tracker: Tracker, date: string, slotId: string, optionId: string) => { const entry = resolveTrackerEntry(tracker, { trackerId: tracker.id, date, slotId, optionId }, now, nextId); tracker.entries = [...tracker.entries.filter(item => item.id !== entry.id), entry]; return entry; };

describe('tracker definitions', () => {
  it('every template is a valid tracker', () => {
    for (const template of TRACKER_TEMPLATES) {
      const draft = template.build(); const definition = resolveTracker(undefined, { ...draft, title: draft.title || template.name }, template.key);
      expect(definition.mode).toBe(template.mode); expect(definition.options.length).toBeGreaterThan(0);
      expect(definition.slots.length > 0).toBe(template.mode === 'daily');
    }
  });
  it('requires options, keeps the type fixed, and gives list trackers no check-ins', () => {
    expect(() => resolveTracker(undefined, { title: 'Empty', mode: 'daily', slots: [{ id: 'a', label: 'Today' }], options: [] }, 'x')).toThrow('between 1 and 12 options');
    expect(() => resolveTracker(prayer(), { mode: 'list' }, 'prayer')).toThrow('can’t be changed');
    expect(() => resolveTracker(undefined, { mode: 'list', options: jobs().options, slots: [{ id: 'a', label: 'Today' }] }, 'x')).toThrow('no daily check-ins');
    expect(resolveTracker(prayer(), { title: '  Salah  ' }, 'prayer')).toMatchObject({ title: 'Salah', mode: 'daily', slots: prayer().slots });
  });
  it('removing an option or check-in drops only the entries that used it', () => {
    const tracker = prayer(); log(tracker, '2026-11-03', 'fajr', 'mosque'); log(tracker, '2026-11-03', 'isha', 'home'); log(tracker, '2026-11-04', 'fajr', 'home');
    expect(keptEntries({ ...tracker, options: tracker.options.filter(option => option.id !== 'home') }, tracker.entries)).toHaveLength(1);
    expect(keptEntries({ ...tracker, slots: tracker.slots.filter(slot => slot.id !== 'isha') }, tracker.entries)).toHaveLength(2);
  });
});

describe('tracker entries', () => {
  it('a daily check-in is unique per day: logging again changes it instead of adding another', () => {
    const tracker = prayer(); const first = log(tracker, '2026-11-04', 'fajr', 'home'); const second = log(tracker, '2026-11-04', 'fajr', 'mosque');
    expect(second.id).toBe(first.id); expect(tracker.entries).toHaveLength(1); expect(tracker.entries[0].optionId).toBe('mosque');
  });
  it('rejects future days, unknown options, and unknown check-ins', () => {
    const tracker = prayer();
    expect(() => log(tracker, '2026-11-05', 'fajr', 'mosque')).toThrow('Future days');
    expect(() => log(tracker, '2026-11-04', 'fajr', 'late')).toThrow('Choose one of the options');
    expect(() => log(tracker, '2026-11-04', 'tahajjud', 'mosque')).toThrow('Choose a check-in');
  });
  it('list entries need a name, may be dated ahead, and keep their fields when only the status changes', () => {
    const tracker = jobs();
    expect(() => resolveTrackerEntry(tracker, { trackerId: 'jobs', optionId: 'applied', title: ' ' }, now, nextId)).toThrow('Give this entry a name');
    const entry = resolveTrackerEntry(tracker, { trackerId: 'jobs', optionId: 'applied', title: 'Acme', date: '2026-11-20', note: 'Referral' }, now, nextId); tracker.entries = [entry];
    expect(resolveTrackerEntry(tracker, { trackerId: 'jobs', id: entry.id, optionId: 'offer' }, now, nextId)).toMatchObject({ id: entry.id, title: 'Acme', date: '2026-11-20', note: 'Referral', optionId: 'offer' });
    expect(() => resolveTrackerEntry(tracker, { trackerId: 'jobs', id: 'gone', optionId: 'offer' }, now, nextId)).toThrow('no longer exists');
  });
});

describe('tracker statistics', () => {
  it('counts only options marked as counting, and keeps a streak while today is in progress', () => {
    const tracker = prayer();
    for (const date of ['2026-11-01', '2026-11-02', '2026-11-03']) { log(tracker, date, 'fajr', 'mosque'); log(tracker, date, 'isha', 'home'); }
    log(tracker, '2026-11-04', 'fajr', 'missed');
    expect(daySummary(tracker, '2026-11-04')).toEqual({ logged: 1, done: 0, total: 2 });
    expect(trackerStreak(tracker, now)).toBe(3);
    log(tracker, '2026-11-02', 'isha', 'missed'); expect(trackerStreak(tracker, now)).toBe(1);
    expect(completionRate(tracker, 7, now)).toEqual({ done: 5, possible: 14, rate: 36 });
    expect(Object.fromEntries(optionCounts(tracker, '2026-11-01', 'isha'))).toEqual({ mosque: 0, home: 2, missed: 1 });
  });
  it('buckets list entries by week, oldest first', () => {
    const tracker = jobs(); tracker.entries = ['2026-10-20', '2026-11-02', '2026-11-04'].map((date, index) => ({ id: String(index), date, slotId: '', optionId: 'applied', title: 'A', note: '', createdAt: null, updatedAt: null }));
    expect(weeklyCounts(tracker, 3, new Date(2026, 10, 2, 12)).map(week => [week.start, week.count])).toEqual([['2026-10-19', 1], ['2026-10-26', 0], ['2026-11-02', 2]]);
  });
});

describe('tracker backups', () => {
  const base: Workspace = { user: DEFAULT_USER, boards: [], protocols: [], trackers: [] };
  it('restores a backup made before trackers existed', () => {
    const { trackers, ...older } = base; expect(trackers).toEqual([]);
    expect(validateBackup({ version: 1, workspace: older }).trackers).toEqual([]);
  });
  it('accepts valid trackers and rejects duplicate check-ins or unknown options', () => {
    const tracker = prayer(); log(tracker, '2026-11-03', 'fajr', 'mosque');
    const workspace = { ...base, trackers: [tracker] }; const copy = JSON.parse(JSON.stringify(workspace));
    expect(validateBackup({ version: 1, workspace: copy }).trackers[0].entries).toHaveLength(1);
    const duplicate = { ...tracker, entries: [tracker.entries[0], { ...tracker.entries[0], id: 'other' }] };
    expect(() => validateBackup({ version: 1, workspace: JSON.parse(JSON.stringify({ ...base, trackers: [duplicate] })) })).toThrow('Duplicate tracker check-in');
    const unknown = { ...tracker, entries: [{ ...tracker.entries[0], optionId: 'late' }] };
    expect(() => validateBackup({ version: 1, workspace: JSON.parse(JSON.stringify({ ...base, trackers: [unknown] })) })).toThrow('unknown option');
  });
});
