import type { Timestamp, Tracker, TrackerEntry, TrackerIcon, TrackerInput, TrackerMode, TrackerOption, TrackerSlot } from './model';
import { BOARD_COLORS } from './model';
import { record, text, color, day, choice, trackerIcon, trackerOptions, trackerSlots, TRACKER_MODES } from './validation';
import { addDays, localDate } from './dates';

/** Short ids for options and check-ins; they only need to be unique within one tracker. */
export const shortId = () => crypto.randomUUID().slice(0, 8);

export type TrackerDefinition = Omit<Tracker, 'entries' | 'orderIndex' | 'createdAt'>;

/**
 * Validates a save. Creating needs a mode, options and (for daily trackers) check-ins; editing may change any of
 * them except the mode, which decides what the existing entries mean.
 */
export function resolveTracker(existing: Tracker | undefined, input: unknown, id: string): TrackerDefinition {
  const data = record(input);
  const mode: TrackerMode = existing ? existing.mode : choice(data.mode ?? 'daily', TRACKER_MODES);
  if (existing && data.mode !== undefined && data.mode !== existing.mode) throw new Error('A tracker’s type can’t be changed after it’s created.');
  return {
    id, mode,
    title: data.title === undefined ? existing?.title || 'New tracker' : text(data.title).trim() || 'New tracker',
    color: data.color === undefined ? existing?.color || BOARD_COLORS[0] : color(data.color),
    icon: data.icon === undefined ? existing?.icon || 'check' : trackerIcon(data.icon),
    options: data.options === undefined && existing ? existing.options : trackerOptions(data.options),
    slots: data.slots === undefined && existing ? existing.slots : trackerSlots(data.slots ?? [], mode),
  };
}

/** Entries that still make sense after an edit: their option (and, for daily trackers, check-in) still exists. */
export function keptEntries(definition: Pick<Tracker, 'mode' | 'options' | 'slots'>, entries: TrackerEntry[]): TrackerEntry[] {
  const options = new Set(definition.options.map(option => option.id)); const slots = new Set(definition.slots.map(slot => slot.id));
  return entries.filter(entry => options.has(entry.optionId) && (definition.mode === 'list' || slots.has(entry.slotId)));
}

/**
 * Validates an entry save and returns the entry to store. A daily check-in is unique per day: logging the same day
 * and check-in again updates that entry instead of adding a second one. Future days can't be checked in yet.
 */
export function resolveTrackerEntry(tracker: Tracker, input: unknown, now: Date, newId: () => string): TrackerEntry {
  const data = record(input); const today = localDate(now);
  const existing = data.id === undefined ? undefined : tracker.entries.find(entry => entry.id === text(data.id, 200));
  if (data.id !== undefined && !existing) throw new Error('This entry no longer exists.');
  const date = data.date === undefined ? existing?.date ?? today : day(data.date);
  const optionId = data.optionId === undefined ? existing?.optionId : text(data.optionId, 100);
  if (!optionId || !tracker.options.some(option => option.id === optionId)) throw new Error(`Choose one of the options in “${tracker.title}”.`);
  let slotId = '';
  if (tracker.mode === 'daily') {
    slotId = data.slotId === undefined ? existing?.slotId ?? '' : text(data.slotId, 100);
    if (!tracker.slots.some(slot => slot.id === slotId)) throw new Error('Choose a check-in.');
    if (date > today) throw new Error('Future days can’t be logged yet.');
  }
  const occupant = tracker.mode === 'daily' ? tracker.entries.find(entry => entry.date === date && entry.slotId === slotId) : undefined;
  if (existing && occupant && occupant.id !== existing.id) throw new Error('That check-in is already logged.');
  const base = existing ?? occupant;
  const title = tracker.mode === 'daily' ? '' : data.title === undefined ? base?.title ?? '' : text(data.title).trim();
  if (tracker.mode === 'list' && !title) throw new Error('Give this entry a name.');
  const note = data.note === undefined ? base?.note ?? '' : text(data.note, 5000);
  const stamp = now.toISOString();
  return { id: base?.id ?? newId(), date, slotId, optionId, title, note, createdAt: base?.createdAt ?? stamp, updatedAt: stamp };
}

// ---------- Templates ----------
const option = (label: string, colorValue: string, counts = true): TrackerOption => ({ id: shortId(), label, color: colorValue, counts });
const slots = (...labels: string[]): TrackerSlot[] => labels.map(label => ({ id: shortId(), label }));
export type TrackerDraft = Required<Omit<TrackerInput, 'id'>>;
export interface TrackerTemplate { key: string; name: string; description: string; mode: TrackerMode; icon: TrackerIcon; color: string; build(): TrackerDraft }
export const TRACKER_TEMPLATES: TrackerTemplate[] = [
  { key: 'prayer', name: 'Prayer', description: 'Five daily prayers — at the mosque, at home, late, or missed.', mode: 'daily', icon: 'moon', color: '#34c759', build: () => ({ title: 'Prayer', mode: 'daily', color: '#34c759', icon: 'moon', slots: slots('Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'), options: [option('Mosque', '#34c759'), option('Home', '#007aff'), option('Late', '#ff9500'), option('Missed', '#ff3b30', false)] }) },
  { key: 'jobs', name: 'Job applications', description: 'Every application and where it stands.', mode: 'list', icon: 'briefcase', color: '#5856d6', build: () => ({ title: 'Job applications', mode: 'list', color: '#5856d6', icon: 'briefcase', slots: [], options: [option('Applied', '#007aff', false), option('Interview', '#af52de', false), option('Offer', '#34c759'), option('Rejected', '#8e8e93', false)] }) },
  { key: 'workout', name: 'Workout', description: 'One check-in a day: gym, run, or rest.', mode: 'daily', icon: 'dumbbell', color: '#ff2d55', build: () => ({ title: 'Workout', mode: 'daily', color: '#ff2d55', icon: 'dumbbell', slots: slots('Today'), options: [option('Gym', '#ff2d55'), option('Run', '#ff9500'), option('Walk', '#30b0c7'), option('Rest', '#8e8e93', false)] }) },
  { key: 'mood', name: 'Mood', description: 'How each day felt, morning and evening.', mode: 'daily', icon: 'heart', color: '#ff9500', build: () => ({ title: 'Mood', mode: 'daily', color: '#ff9500', icon: 'heart', slots: slots('Morning', 'Evening'), options: [option('Great', '#34c759'), option('Good', '#30b0c7'), option('Okay', '#ffcc00'), option('Low', '#8e8e93', false)] }) },
  { key: 'reading', name: 'Reading list', description: 'Books to read, reading, and finished.', mode: 'list', icon: 'book', color: '#a2845e', build: () => ({ title: 'Reading list', mode: 'list', color: '#a2845e', icon: 'book', slots: [], options: [option('Want to read', '#8e8e93', false), option('Reading', '#007aff', false), option('Finished', '#34c759'), option('Dropped', '#ff3b30', false)] }) },
  { key: 'daily', name: 'Daily check-in', description: 'Start from scratch: your own check-ins and options.', mode: 'daily', icon: 'check', color: BOARD_COLORS[0], build: () => ({ title: '', mode: 'daily', color: BOARD_COLORS[0], icon: 'check', slots: slots('Today'), options: [option('Done', '#34c759'), option('Skipped', '#8e8e93', false)] }) },
  { key: 'list', name: 'List', description: 'Start from scratch: entries with your own statuses.', mode: 'list', icon: 'star', color: BOARD_COLORS[1], build: () => ({ title: '', mode: 'list', color: BOARD_COLORS[1], icon: 'star', slots: [], options: [option('To do', '#8e8e93', false), option('In progress', '#007aff', false), option('Done', '#34c759')] }) },
];

// ---------- Statistics ----------
export const entryKey = (date: string, slotId: string) => `${date}|${slotId}`;
export const checkIns = (tracker: Tracker) => new Map(tracker.entries.map(entry => [entryKey(entry.date, entry.slotId), entry]));
const counting = (tracker: Tracker) => new Set(tracker.options.filter(entry => entry.counts).map(entry => entry.id));

/** Per day: how many check-ins are logged, and how many count as done. */
export function daySummary(tracker: Tracker, date: string, map = checkIns(tracker)) {
  const counts = counting(tracker); let logged = 0; let done = 0;
  for (const slot of tracker.slots) { const entry = map.get(entryKey(date, slot.id)); if (entry) { logged++; if (counts.has(entry.optionId)) done++; } }
  return { logged, done, total: tracker.slots.length };
}
/** Consecutive days on which every check-in counted. Today doesn't break the streak while it's still in progress. */
export function trackerStreak(tracker: Tracker, now = new Date()): number {
  if (tracker.mode !== 'daily' || !tracker.slots.length) return 0;
  const map = checkIns(tracker); const earliest = tracker.entries.reduce((min, entry) => entry.date < min ? entry.date : min, localDate(now));
  let count = 0;
  for (let date = new Date(now), first = true; localDate(date) >= earliest; date = addDays(date, -1), first = false) {
    const summary = daySummary(tracker, localDate(date), map);
    if (summary.done === summary.total) count++;
    else if (!first) break;
  }
  return count;
}
/** Share of check-ins that counted over the last `days` days (today included). */
export function completionRate(tracker: Tracker, days: number, now = new Date()) {
  const map = checkIns(tracker); let done = 0;
  for (let i = 0; i < days; i++) done += daySummary(tracker, localDate(addDays(now, -i)), map).done;
  const possible = days * tracker.slots.length;
  return { done, possible, rate: possible ? Math.round(done / possible * 100) : 0 };
}
/** How often each option was chosen, optionally only for entries on or after `since` (and one check-in). */
export function optionCounts(tracker: Tracker, since?: string, slotId?: string): Map<string, number> {
  const result = new Map(tracker.options.map(entry => [entry.id, 0]));
  for (const entry of tracker.entries) if ((!since || entry.date >= since) && (!slotId || entry.slotId === slotId) && result.has(entry.optionId)) result.set(entry.optionId, result.get(entry.optionId)! + 1);
  return result;
}
/** Entries per week for the last `weeks` weeks, oldest first; weeks start on Monday. */
export function weeklyCounts(tracker: Tracker, weeks: number, monday: Date): { start: string; count: number }[] {
  return Array.from({ length: weeks }, (_, index) => {
    const start = localDate(addDays(monday, (index - weeks + 1) * 7)); const end = localDate(addDays(monday, (index - weeks + 1) * 7 + 6));
    return { start, count: tracker.entries.filter(entry => entry.date >= start && entry.date <= end).length };
  });
}
/** Newest first: by date, then by last change. */
export const byRecent = (a: TrackerEntry, b: TrackerEntry) => b.date.localeCompare(a.date) || time(b.updatedAt) - time(a.updatedAt);
const time = (value: Timestamp) => value ? new Date(value).getTime() || 0 : 0;
