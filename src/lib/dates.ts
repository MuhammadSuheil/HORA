import type { Protocol, Timestamp } from './model';
export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function parseDay(day: string): Date { return new Date(`${day}T12:00:00`); }
export function addDays(date: Date, count: number): Date {
  const result = new Date(date); result.setDate(result.getDate() + count); return result;
}
export function mondayOf(date: Date): Date {
  const result = addDays(date, -((date.getDay() + 6) % 7)); result.setHours(12, 0, 0, 0); return result;
}
export function daysEnding(count: number, end = new Date()): string[] {
  return Array.from({ length: count }, (_, index) => localDate(addDays(end, index - count + 1)));
}
export function formatDate(value: Timestamp, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }): string {
  if (!value) return 'No date';
  const date = new Date(value); return Number.isNaN(date.getTime()) ? 'No date' : date.toLocaleDateString(undefined, options);
}
export function rating(rate: number): string {
  return rate >= 100 ? 'SSS' : rate >= 90 ? 'SS' : rate >= 80 ? 'S' : rate >= 65 ? 'A' : rate >= 50 ? 'B' : rate >= 35 ? 'C' : rate >= 20 ? 'D' : 'E';
}
export function weekStats(protocol: Protocol, monday: Date, now = new Date()) {
  const start = localDate(monday); const end = localDate(addDays(monday, 6)); const today = localDate(now);
  const done = protocol.logs.filter(log => log.date >= start && log.date <= end && log.date <= today && log.status === 'done').length;
  const rate = Math.min(100, Math.round(done / protocol.targetDays * 100));
  return { done, target: protocol.targetDays, rate, rank: rating(rate) };
}
export function streak(protocol: Protocol, now = new Date()): number {
  const logs = new Map(protocol.logs.map(log => [log.date, log.status])); let count = 0;
  const earliest = protocol.logs.reduce((min, log) => log.date < min ? log.date : min, localDate(now));
  for (let day = new Date(now), i = 0; localDate(day) >= earliest; day = addDays(day, -1), i++) {
    const status = logs.get(localDate(day));
    if (status === 'done') count++;
    else if (status === 'rest' || (i === 0 && (!status || status === 'none'))) continue;
    else break;
  }
  return count;
}
export function deadlineLabel(deadline: string | null): string {
  if (!deadline) return 'No due date'; const date = new Date(deadline);
  if (date < new Date()) return `Overdue · ${formatDate(date)}`;
  if (localDate(date) === localDate()) return `Today · ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  return formatDate(date);
}
export function dateTimeInput(value: string | null): string {
  if (!value) return ''; const date = new Date(value);
  return `${localDate(date)}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
