import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar } from 'recharts';
import { useEffect, useId, useRef, useState } from 'react';
import { allItems, type Workspace } from '../lib/model';
import { daysEnding, localDate, parseDay, formatDate } from '../lib/dates';

const chartColors = ['var(--chart-primary)', 'var(--chart-secondary)', 'var(--tone-blue)', 'var(--tone-rose)'];
/** Tooltips use the same frosted material as menus and popovers. */
const tooltipStyle = { background: 'var(--material)', backdropFilter: 'blur(20px) saturate(180%)', border: '1px solid var(--card-border)', borderRadius: 12, fontSize: 12, boxShadow: 'var(--shadow-pop)', padding: '8px 12px' };
const tooltipLabel = { color: 'var(--text)', fontWeight: 600, marginBottom: 4 };
const axisTick = { fill: 'var(--muted)', fontSize: 11 };
function activityData(workspace: Workspace, days: number) {
  const items = allItems(workspace);
  return daysEnding(days).map(date => ({ date, label: formatDate(parseDay(date)),
    habits: workspace.protocols.reduce((count, protocol) => count + protocol.logs.filter(log => log.date === date && log.status === 'done').length, 0),
    notes: items.filter(item => item.type === 'note' && item.createdAt && localDate(new Date(item.createdAt)) === date).length,
  }));
}
export function ActivityChart({ workspace, days = 14, height = 220 }: { workspace: Workspace; days?: number; height?: number }) {
  const id = useId().replace(/:/g, ''); const data = activityData(workspace, days);
  return <div className="chart" style={{ height }}><ResponsiveContainer width="100%" height="100%"><AreaChart data={data} margin={{ top: 12, right: 8, left: -25, bottom: 0 }}>
    <defs><linearGradient id={`fill-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--chart-primary)" stopOpacity={.28}/><stop offset="100%" stopColor="var(--chart-primary)" stopOpacity={0}/></linearGradient></defs>
    <CartesianGrid vertical={false} stroke="var(--separator)"/><XAxis dataKey="label" axisLine={false} tickLine={false} minTickGap={32} tick={axisTick} dy={8}/><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={axisTick} domain={[0, 'auto']}/>
    <Tooltip contentStyle={tooltipStyle} labelStyle={tooltipLabel} cursor={{ stroke: 'var(--border-strong)', strokeWidth: 1 }}/>
    <Area type="monotone" dataKey="habits" name="Habits completed" stroke="var(--chart-primary)" strokeWidth={2.5} fill={`url(#fill-${id})`} activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--surface)' }} isAnimationActive={false}/>
    <Area type="monotone" dataKey="notes" name="Notes created" stroke="var(--chart-secondary)" strokeWidth={2.5} fill="transparent" activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--surface)' }} isAnimationActive={false}/>
  </AreaChart></ResponsiveContainer></div>;
}
export function ContentChart({ workspace }: { workspace: Workspace }) {
  const items = allItems(workspace); const data = [{ name: 'Notes', type: 'note' }, { name: 'Tasks', type: 'todo' }, { name: 'Images', type: 'attachment' }, { name: 'Folders', type: 'folder' }].map(entry => ({ ...entry, value: items.filter(item => item.type === entry.type).length }));
  const display = items.length ? data : [{ name: 'No content yet', value: 1 }];
  return <><div className="donut-chart"><ResponsiveContainer width="100%" height={190}><PieChart><Pie data={display} dataKey="value" innerRadius={62} outerRadius={84} cornerRadius={items.length ? 6 : 0} paddingAngle={items.length ? 3 : 0} stroke="none" startAngle={90} endAngle={-270} isAnimationActive={false}>{display.map((entry, index) => <Cell key={entry.name} fill={items.length ? chartColors[index] : 'var(--fill)'}/>)}</Pie>{items.length > 0 && <Tooltip contentStyle={tooltipStyle}/>}</PieChart></ResponsiveContainer><div className="donut-label"><strong>{items.length}</strong><span>Total items</span></div></div><div className="chart-key">{data.map((entry, index) => <div key={entry.name}><i style={{ background: chartColors[index] }}/><span>{entry.name}</span><strong>{entry.value}</strong></div>)}</div></>;
}
/** Square day cells, as many weeks as fit the panel. */
export function Heatmap({ workspace, cell = 13, gap = 3 }: { workspace: Workspace; cell?: number; gap?: number }) {
  const ref = useRef<HTMLDivElement>(null); const [weeks, setWeeks] = useState(16);
  useEffect(() => {
    const element = ref.current; if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWeeks(Math.max(8, Math.min(53, Math.floor((entry.contentRect.width + gap) / (cell + gap))))));
    observer.observe(element); return () => observer.disconnect();
  }, [cell, gap]);
  const days = weeks * 7; const dates = daysEnding(days); const counts = new Map<string, number>();
  for (const protocol of workspace.protocols) for (const log of protocol.logs) if (log.status === 'done') counts.set(log.date, (counts.get(log.date) || 0) + 1);
  const max = Math.max(1, ...dates.map(date => counts.get(date) || 0));
  return <><div className="heatmap-months"><span>{formatDate(parseDay(dates[0]), { month: 'long', year: 'numeric' })}</span><span>{formatDate(new Date(), { month: 'long', year: 'numeric' })}</span></div><div ref={ref} className="heatmap-scroll"><div className="heatmap" style={{ gridTemplateColumns: `repeat(${weeks}, ${cell}px)`, gridTemplateRows: `repeat(7, ${cell}px)`, gap }}>{dates.map(date => { const count = counts.get(date) || 0; return <div key={date} className={`heat-cell level-${count ? Math.max(1, Math.ceil(count / max * 4)) : 0}`} tabIndex={0} aria-label={`${formatDate(parseDay(date), { dateStyle: 'full' })}: ${count} habits completed`} title={`${formatDate(parseDay(date))} · ${count} habits completed`}/>; })}</div></div><div className="heatmap-caption"><span>{dates.filter(date => counts.has(date)).length} active days in the last {weeks} weeks</span><span>Less <i className="level-0"/><i className="level-1"/><i className="level-2"/><i className="level-3"/><i className="level-4"/> More</span></div></>;
}
export function WeekdayChart({ workspace }: { workspace: Workspace }) {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']; const data = days.map(day => ({ day, done: 0 }));
  for (const protocol of workspace.protocols) for (const log of protocol.logs) if (log.status === 'done') data[(parseDay(log.date).getDay() + 6) % 7].done++;
  return <div className="chart" style={{ height: 190 }}><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 12, left: -25, right: 0 }}><CartesianGrid vertical={false} stroke="var(--separator)"/><XAxis dataKey="day" tickLine={false} axisLine={false} tick={axisTick}/><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={axisTick}/><Tooltip contentStyle={tooltipStyle} labelStyle={tooltipLabel} cursor={{ fill: 'var(--fill)', radius: 8 } as object}/><Bar dataKey="done" name="Completed" fill="var(--chart-primary)" radius={[6, 6, 6, 6]} maxBarSize={28} isAnimationActive={false}/></BarChart></ResponsiveContainer></div>;
}
