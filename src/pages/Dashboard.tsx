import { useId, useState, type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, ChevronRight, FileText, PanelsTopLeft, CircleCheck, Flame, Plus, CalendarDays, Check, Clock, BookOpen } from 'lucide-react';
import { useWorkspace, openCapture } from '../lib/store';
import { allItems, assetIndex, excerpt, noteCover } from '../lib/model';
import { localDate, mondayOf, weekStats, streak, deadlineLabel, formatDate } from '../lib/dates';
import { ActivityChart, ContentChart, Heatmap } from '../components/Charts';
import dailyMountains from '../assets/daily-mountains.jpg';
import { PanelHeading } from '../components/ui';
import { contextMenu } from '../lib/menu';
import { itemMenu } from '../lib/actions';

const periods = [{ days: 14, label: '2W' }, { days: 30, label: '1M' }, { days: 90, label: '3M' }];

/** A Fitness-style ring: dimmed track, gradient stroke, rounded cap. */
function ProgressRing({ progress }: { progress: number }) {
  const id = useId().replace(/:/g, ''); const circumference = 2 * Math.PI * 56;
  return <svg viewBox="0 0 140 140" aria-hidden="true"><defs><linearGradient id={`ring-${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="var(--ring-start)"/><stop offset="100%" stopColor="var(--accent)"/></linearGradient></defs>
    <circle cx="70" cy="70" r="56" fill="none" stroke="var(--ring-track)" strokeWidth="16"/>
    {progress > 0 && <circle className="ring-progress" cx="70" cy="70" r="56" fill="none" stroke={`url(#ring-${id})`} strokeWidth="16" strokeLinecap="round" strokeDasharray={`${progress / 100 * circumference} ${circumference}`} transform="rotate(-90 70 70)"/>}
  </svg>;
}

export function Dashboard() {
  const workspace = useWorkspace(state => state.workspace)!; const act = useWorkspace(state => state.act); const navigate = useNavigate();
  const [period, setPeriod] = useState(14); const items = allItems(workspace); const notes = items.filter(item => item.type === 'note');
  const tasks = items.filter(item => item.type === 'todo'); const pending = tasks.filter(item => !item.isDone).sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'));
  const stats = workspace.protocols.map(protocol => weekStats(protocol, mondayOf(new Date()))); const done = stats.reduce((sum, entry) => sum + entry.done, 0); const target = stats.reduce((sum, entry) => sum + entry.target, 0);
  const progress = target ? Math.min(100, Math.round(done / target * 100)) : 0; const bestStreak = Math.max(0, ...workspace.protocols.map(protocol => streak(protocol)));
  const assets = assetIndex(items); const recent = [...notes].sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()).slice(0, 3);
  const hour = new Date().getHours(); const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const openToday = async () => { const result = await act(client => client.dailyNote(localDate())); if (result) navigate(`/note/${result.value}`); };
  return <div className="page dashboard">
    <header className="page-header"><div><div className="eyebrow">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div><h1>{greeting}{workspace.user.name ? `, ${workspace.user.name.split(' ')[0]}` : ''}<span className="heading-period">.</span></h1><p>Your notes, plans, and the things you’re making time for.</p></div><div className="page-actions"><button className="button secondary" onClick={() => openCapture()}><Plus size={16} strokeWidth={2.2}/>New note</button></div></header>
    <div className="dashboard-intro"><section className="daily-banner"><img className="daily-banner-photo" src={dailyMountains} alt="" fetchPriority="high"/><div className="daily-banner-copy"><div className="eyebrow"><CalendarDays size={13} strokeWidth={2.2}/>Today’s Page</div><h2>What’s on<br/><em>your mind?</em></h2><p>A place for today’s plans, loose thoughts, and anything worth keeping.</p><button className="button" onClick={() => void openToday()}>Open today’s note<ArrowUpRight size={15} strokeWidth={2.2}/></button></div><span className="illustration-caption">A little room to think.</span></section>
    <section className="week-card"><div className="week-card-heading"><span className="card-kicker"><Flame size={14} strokeWidth={2.2}/>This Week</span><Link to="/getgood" aria-label="Open habit tracker"><ChevronRight size={16} strokeWidth={2.2}/></Link></div><div className="week-ring"><ProgressRing progress={progress}/><div><strong>{progress}<small>%</small></strong><span>of weekly goal</span></div></div><p>{target ? <><strong>{done} of {target}</strong> habit completions</> : 'Set your first weekly habit goal.'}</p><Link to="/getgood" className="text-link">{target ? 'Check in with your habits' : 'Create a habit'}<ChevronRight size={14} strokeWidth={2.2}/></Link></section></div>
    <div className="metric-grid">{[
      { label: 'Notes', value: notes.length, icon: FileText, detail: 'Ideas worth keeping', route: '/library', tone: 'blue' },
      { label: 'Boards', value: workspace.boards.length, icon: PanelsTopLeft, detail: 'A place for every project', route: '/notes', tone: 'indigo' },
      { label: 'Tasks Done', value: tasks.filter(task => task.isDone).length, icon: CircleCheck, detail: `${pending.length} still on your list`, route: '/tasks', tone: 'green' },
      { label: 'Best Streak', value: bestStreak, unit: 'days', icon: Flame, detail: 'Rest days keep it alive', route: '/getgood', tone: 'orange' },
    ].map(metric => <Link key={metric.label} className={`metric-card ${metric.tone}`} to={metric.route}><div className="metric-top"><span className="metric-icon"><metric.icon size={16} strokeWidth={2.2}/></span><span className="metric-label">{metric.label}</span><ChevronRight size={15} strokeWidth={2.2} className="metric-chevron"/></div><strong>{metric.value}{metric.unit && <small>{metric.unit}</small>}</strong><span className="metric-detail">{metric.detail}</span></Link>)}</div>
    <div className="dashboard-charts"><section className="panel activity-panel"><div className="panel-heading"><div><h2>Activity</h2><p>Small things, adding up over time.</p></div><div className="segmented compact" role="group" aria-label="Activity period">{periods.map(entry => <button key={entry.days} className={period === entry.days ? 'active' : ''} aria-pressed={period === entry.days} title={`Last ${entry.days} days`} onClick={() => setPeriod(entry.days)}>{entry.label}</button>)}</div></div><div className="chart-legend"><span><i style={{ background: 'var(--chart-primary)' }}/>Habits completed</span><span><i style={{ background: 'var(--chart-secondary)' }}/>Notes created</span></div><ActivityChart workspace={workspace} days={period}/></section>
    <section className="panel"><PanelHeading title="Your Workspace" detail="A little of everything." to="/library"/><ContentChart workspace={workspace}/></section></div>
    <div className="dashboard-bottom"><section className="panel"><PanelHeading title="Showing Up" detail="Each square is a day, shaded by completed habits." to="/getgood"/><Heatmap workspace={workspace}/><div className="panel-note"><Flame size={14} strokeWidth={2.2}/><span>{workspace.protocols.length ? `Tracking ${workspace.protocols.length} habits. Rest days preserve your streak.` : 'Create a habit in Get Good to start filling in your days.'}</span></div></section>
    <section className="panel tasks-panel"><PanelHeading title="Reminders" detail={`${pending.length} open ${pending.length === 1 ? 'task' : 'tasks'}`} to="/tasks"/>{pending.slice(0, 4).map(task => <div className="dashboard-task" key={task.id} {...contextMenu(() => itemMenu(task, navigate), task.title)}><button className="task-check" aria-label={`Complete ${task.title}`} onClick={() => void act(client => client.saveNote({ id: task.id, isDone: true }))}><Check size={11} strokeWidth={3.2}/></button><Link to={`/tasks?item=${task.id}`}><strong>{task.title}</strong><small className={task.deadline && new Date(task.deadline) < new Date() ? 'overdue' : ''}><Clock size={11} strokeWidth={2.2}/>{deadlineLabel(task.deadline)}</small></Link></div>)}{!pending.length && <div className="quiet-empty"><CircleCheck size={28} strokeWidth={1.6}/><p>All done. Your list is clear.</p></div>}<button className="inline-add" onClick={() => openCapture('todo')}><Plus size={18} strokeWidth={2.2}/>New Reminder</button></section></div>
    <section className="recent-section"><div className="section-heading"><div><h2>Pick Up Where You Left Off</h2><p>Your recently edited notes.</p></div><Link className="panel-link" to="/library">Show All<ChevronRight size={14} strokeWidth={2.2}/></Link></div><div className="recent-grid">{recent.map(note => { const board = workspace.boards.find(entry => entry.id === note.boardId)!; return <Link className="recent-card" key={note.id} to={`/note/${note.id}`} {...contextMenu(() => itemMenu(note, navigate), note.title)} style={{ '--board-color': board.color } as CSSProperties}><div className="recent-meta"><span><i/>{board.title}</span><span>{formatDate(note.updatedAt)}</span></div><h3>{note.title}</h3>{(() => { const cover = noteCover(note, assets); return <>{cover && <img className="recent-cover" src={cover} alt="" loading="lazy" decoding="async"/>}<p className={cover ? 'with-cover' : ''}>{excerpt(note.content) || (cover ? '' : 'An unwritten page. Open it and start here.')}</p></>; })()}<footer><FileText size={13}/>{note.tags[0] ? <span>#{note.tags[0]}</span> : <span>Note</span>}</footer></Link>; })}{!recent.length && <button className="new-note-card" onClick={() => openCapture()}><BookOpen size={26} strokeWidth={1.6}/><span>Write your first note</span><Plus size={18}/></button>}</div></section>
  </div>;
}
