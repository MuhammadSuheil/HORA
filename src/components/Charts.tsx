import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar } from 'recharts';
import { useId } from 'react';
import { allItems, type Workspace } from '../lib/model';
import { daysEnding, localDate, parseDay, formatDate } from '../lib/dates';

const chartColors = ['var(--chart-primary)', 'var(--chart-secondary)', 'var(--tone-blue)', 'var(--tone-rose)'];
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
    <defs><linearGradient id={`fill-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--chart-primary)" stopOpacity={.2}/><stop offset="100%" stopColor="var(--chart-primary)" stopOpacity={0}/></linearGradient></defs>
    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5"/><XAxis dataKey="label" axisLine={false} tickLine={false} minTickGap={32} tick={{ fill: 'var(--muted)', fontSize: 10 }} dy={8}/><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 10 }} domain={[0, 'auto']}/>
    <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }} cursor={{ stroke: 'var(--border)' }}/>
    <Area type="monotone" dataKey="habits" name="Habits completed" stroke="var(--chart-primary)" strokeWidth={2.5} fill={`url(#fill-${id})`} isAnimationActive={false}/>
    <Area type="monotone" dataKey="notes" name="Notes created" stroke="var(--chart-secondary)" strokeWidth={2} strokeDasharray="4 4" fill="transparent" isAnimationActive={false}/>
  </AreaChart></ResponsiveContainer></div>;
}
export function ContentChart({ workspace }: { workspace: Workspace }) {
  const items = allItems(workspace); const data = [{ name: 'Notes', type: 'note' }, { name: 'Tasks', type: 'todo' }, { name: 'Images', type: 'attachment' }, { name: 'Folders', type: 'folder' }].map(entry => ({ ...entry, value: items.filter(item => item.type === entry.type).length }));
  const display = items.length ? data : [{ name: 'No content yet', value: 1 }];
  return <><div className="donut-chart"><ResponsiveContainer width="100%" height={175}><PieChart><Pie data={display} dataKey="value" innerRadius={58} outerRadius={75} paddingAngle={items.length ? 4 : 0} stroke="none" startAngle={90} endAngle={-270} isAnimationActive={false}>{display.map((entry, index) => <Cell key={entry.name} fill={items.length ? chartColors[index] : 'var(--border)'}/>)}</Pie>{items.length > 0 && <Tooltip contentStyle={{ background: 'var(--surface)', borderColor: 'var(--border)', borderRadius: 8, fontSize: 12 }}/>}</PieChart></ResponsiveContainer><div className="donut-label"><strong>{items.length}</strong><span>total items</span></div></div><div className="chart-key">{data.map((entry, index) => <div key={entry.name}><i style={{ background: chartColors[index] }}/><span>{entry.name}</span><strong>{entry.value}</strong></div>)}</div></>;
}
export function Heatmap({ workspace, days = 112 }: { workspace: Workspace; days?: number }) {
  const dates = daysEnding(days); const counts = new Map<string, number>();
  for (const protocol of workspace.protocols) for (const log of protocol.logs) if (log.status === 'done') counts.set(log.date, (counts.get(log.date) || 0) + 1);
  const max = Math.max(1, ...dates.map(date => counts.get(date) || 0));
  return <><div className="heatmap-months"><span>{formatDate(parseDay(dates[0]), { month: 'long' })}</span><span>{formatDate(new Date(), { month: 'long', year: 'numeric' })}</span></div><div className="heatmap-scroll"><div className="heatmap" style={{ gridTemplateColumns: `repeat(${Math.ceil(days / 7)}, 1fr)` }}>{dates.map(date => { const count = counts.get(date) || 0; return <div key={date} className={`heat-cell level-${count ? Math.max(1, Math.ceil(count / max * 4)) : 0}`} tabIndex={0} aria-label={`${formatDate(parseDay(date), { dateStyle: 'full' })}: ${count} habits completed`} title={`${formatDate(parseDay(date))} · ${count} habits completed`}/>; })}</div></div><div className="heatmap-caption"><span>{dates.filter(date => counts.has(date)).length} active days in the last {days} days</span><span>Less <i className="level-0"/><i className="level-1"/><i className="level-2"/><i className="level-3"/><i className="level-4"/> More</span></div></>;
}
export function WeekdayChart({ workspace }: { workspace: Workspace }) {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']; const data = days.map(day => ({ day, done: 0 }));
  for (const protocol of workspace.protocols) for (const log of protocol.logs) if (log.status === 'done') data[(parseDay(log.date).getDay() + 6) % 7].done++;
  return <div className="chart" style={{ height: 190 }}><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 12, left: -25, right: 0 }}><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5"/><XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }}/><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: 'var(--muted)' }}/><Tooltip contentStyle={{ background: 'var(--surface)', borderColor: 'var(--border)', borderRadius: 8, fontSize: 12 }}/><Bar dataKey="done" name="Completed" fill="var(--chart-primary)" radius={[5, 5, 0, 0]} maxBarSize={26} isAnimationActive={false}/></BarChart></ResponsiveContainer></div>;
}
