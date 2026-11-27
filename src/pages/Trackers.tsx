import { useState, type CSSProperties, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowUpRight, CalendarCheck, ChevronLeft, ChevronRight, Eraser, Flame, MoreHorizontal, Pencil, Plus, Search, StickyNote, Target, Trash2, Trophy } from 'lucide-react';
import { useWorkspace } from '../lib/store';
import { excerpt, type Tracker, type TrackerEntry, type TrackerSlot } from '../lib/model';
import { addDays, formatDate, localDate, mondayOf, parseDay } from '../lib/dates';
import { byRecent, checkIns, completionRate, daySummary, entryKey, optionCounts, trackerStreak, weeklyCounts, type TrackerTemplate } from '../lib/trackers';
import { Glyph } from '../components/TrackerGlyph';
import { TemplateCards, TrackerEditor } from '../components/TrackerEditor';
import { Empty, Modal, PageHeader, PanelHeading } from '../components/ui';
import { openContextMenu, openMenuBelow, type MenuItem } from '../lib/menu';

/** "1 entry", "2 entries", "3 check-ins". */
const plural = (count: number, word: string) => `${count} ${count === 1 ? word : /[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}ies` : `${word}s`}`;
const dayLabel = (date: string, options: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }) => formatDate(parseDay(date), options);
const percent = (part: number, whole: number) => whole ? Math.round(part / whole * 100) : 0;

function NoteForm({ tracker, entry, title, onClose }: { tracker: Tracker; entry: TrackerEntry; title: string; onClose(): void }) {
  const act = useWorkspace(state => state.act); const [note, setNote] = useState(entry.note);
  const submit = async (event: FormEvent) => { event.preventDefault(); if (await act(client => client.saveTrackerEntry({ trackerId: tracker.id, id: entry.id, note }), 'Note saved')) onClose(); };
  return <Modal title={title} onClose={onClose}><form className="form-stack" onSubmit={submit}><label>Note<textarea autoFocus rows={4} maxLength={5000} value={note} onChange={event => setNote(event.target.value)} placeholder="Anything worth remembering about this one…"/></label><div className="form-footer"><button type="button" className="button secondary" onClick={onClose}>Cancel</button><button className="button">Save Note</button></div></form></Modal>;
}

// ---------- Daily check-ins ----------
function DailyTracker({ tracker }: { tracker: Tracker }) {
  const act = useWorkspace(state => state.act);
  const [offset, setOffset] = useState(0); const [noteFor, setNoteFor] = useState<{ entry: TrackerEntry; title: string } | null>(null);
  const today = localDate(); const map = checkIns(tracker); const options = new Map(tracker.options.map(option => [option.id, option]));
  const monday = addDays(mondayOf(new Date()), offset * 7); const dates = Array.from({ length: 7 }, (_, index) => localDate(addDays(monday, index)));
  const since = localDate(addDays(new Date(), -29));
  const now = daySummary(tracker, today, map); const month = completionRate(tracker, 30); const streak = trackerStreak(tracker);
  const totals = optionCounts(tracker, since); const logged = [...totals.values()].reduce((sum, value) => sum + value, 0);
  const set = (slot: TrackerSlot, date: string, optionId: string) => act(client => client.saveTrackerEntry({ trackerId: tracker.id, date, slotId: slot.id, optionId }));
  const clear = (entry: TrackerEntry) => act(client => client.deleteTrackerEntry(entry.id));
  /** Options for one check-in on one day: pick, add a note, or clear. Used by clicks and right-clicks alike. */
  const cellMenu = (slot: TrackerSlot, date: string): MenuItem[] => {
    const entry = map.get(entryKey(date, slot.id)); const title = `${slot.label} · ${dayLabel(date)}`;
    return [{ heading: title }, ...tracker.options.map(option => ({ label: option.label, swatch: option.color, checked: entry?.optionId === option.id, onSelect: () => void set(slot, date, option.id) })), 'separator',
      { label: entry?.note ? 'Edit Note…' : 'Add Note…', icon: StickyNote, disabled: !entry, onSelect: () => { if (entry) setNoteFor({ entry, title }); } },
      { label: 'Clear', icon: Eraser, disabled: !entry, onSelect: () => { if (entry) void clear(entry); } }];
  };
  return <>
    <div className="habit-metrics tracker-metrics">
      <div><span className="metric-icon" style={{ color: tracker.color }}><CalendarCheck size={19}/></span><div><small>Today</small><strong>{now.done}<span> / {now.total}</span></strong></div><div className="mini-progress"><i style={{ width: `${percent(now.done, now.total)}%`, background: tracker.color }}/></div></div>
      <div><span className="metric-icon" style={{ color: 'var(--blue)' }}><Target size={19}/></span><div><small>Last 30 days</small><strong>{month.rate}<span>% counted</span></strong></div></div>
      <div><span className="metric-icon ochre"><Flame size={19}/></span><div><small>Streak</small><strong>{streak}<span> {streak === 1 ? 'day' : 'days'}</span></strong></div></div>
    </div>
    <div className="tracker-daily-layout">
      <section className="panel tracker-today"><PanelHeading title="Today" detail={formatDate(new Date(), { weekday: 'long', month: 'long', day: 'numeric' })}/>
        <div className="checkin-list">{tracker.slots.map(slot => { const entry = map.get(entryKey(today, slot.id)); return <div className="checkin-row" key={slot.id} onContextMenu={event => openContextMenu(event, cellMenu(slot, today), slot.label)}>
          <span className="checkin-name"><strong>{slot.label}</strong>{entry?.note && <small>{excerpt(entry.note, 60)}</small>}</span>
          <div className="choice-chips" role="group" aria-label={`${slot.label} today`}>{tracker.options.map(option => { const on = entry?.optionId === option.id; return <button key={option.id} className={`choice-chip ${on ? 'on' : ''}`} style={{ '--chip': option.color } as CSSProperties} aria-pressed={on} aria-label={`${slot.label}: ${option.label}`} onClick={() => void (on && entry ? clear(entry) : set(slot, today, option.id))}>{option.label}</button>; })}</div>
        </div>; })}</div>
      </section>
      <section className="panel tracker-breakdown"><PanelHeading title="Last 30 Days" detail={logged ? `${plural(logged, 'check-in')} logged` : 'Nothing logged yet.'}/>
        <div className="stack-bar" aria-hidden="true">{tracker.options.map(option => <i key={option.id} style={{ flexGrow: totals.get(option.id) || 0, background: option.color }}/>)}</div>
        <ul className="breakdown-list">{tracker.options.map(option => <li key={option.id}><i style={{ background: option.color }}/><span>{option.label}</span><strong>{totals.get(option.id) || 0}</strong><small>{percent(totals.get(option.id) || 0, logged)}%</small></li>)}</ul>
        {tracker.slots.length > 1 && <><h3 className="breakdown-heading">By check-in</h3><div className="slot-breakdown">{tracker.slots.map(slot => { const counts = optionCounts(tracker, since, slot.id); const sum = [...counts.values()].reduce((total, value) => total + value, 0); return <div key={slot.id} className="slot-breakdown-row"><span>{slot.label}</span><div className="stack-bar thin" title={tracker.options.map(option => `${option.label}: ${counts.get(option.id) || 0}`).join(' · ')}>{tracker.options.map(option => <i key={option.id} style={{ flexGrow: counts.get(option.id) || 0, background: option.color }}/>)}</div><small>{sum}/30</small></div>; })}</div></>}
      </section>
    </div>
    <section className="habit-table-panel tracker-week">
      <div className="habit-table-toolbar"><div className="week-navigation"><button className="icon-button" aria-label="Previous week" onClick={() => setOffset(value => value - 1)}><ChevronLeft size={18}/></button><strong>{dayLabel(dates[0], { month: 'short', day: 'numeric' })} – {dayLabel(dates[6], { month: 'short', day: 'numeric', year: 'numeric' })}</strong><button className="icon-button" aria-label="Next week" disabled={offset === 0} onClick={() => setOffset(value => Math.min(0, value + 1))}><ChevronRight size={18}/></button>{offset !== 0 && <button className="text-link" onClick={() => setOffset(0)}>This week</button>}</div></div>
      <div className="habit-table-scroll"><table className="habit-table tracker-table"><thead><tr><th>CHECK-IN</th>{dates.map(date => <th key={date} className={date === today ? 'today' : ''}><span>{dayLabel(date, { weekday: 'short' })}</span><strong>{parseDay(date).getDate()}</strong></th>)}</tr></thead>
        <tbody>{tracker.slots.map(slot => <tr key={slot.id}><td><span className="habit-name"><i style={{ background: tracker.color }}/><span><strong>{slot.label}</strong></span></span></td>{dates.map(date => {
          const entry = map.get(entryKey(date, slot.id)); const option = entry && options.get(entry.optionId); const future = date > today;
          return <td key={date} className={date === today ? 'today' : ''}><button className={`log-cell tracker-cell ${option ? 'filled' : ''}`} style={option ? { '--cell': option.color } as CSSProperties : undefined} disabled={future}
            aria-label={`${slot.label}, ${dayLabel(date, { dateStyle: 'full' })}: ${option?.label || 'not logged'}`} title={option ? `${option.label}${entry?.note ? ` — ${entry.note}` : ''}` : undefined}
            onClick={event => openMenuBelow(event.currentTarget, cellMenu(slot, date), slot.label)} onContextMenu={event => { if (!future) openContextMenu(event, cellMenu(slot, date), slot.label); }}>
            {option ? option.label.slice(0, 1).toUpperCase() : future ? <span>·</span> : null}{entry?.note && <i className="cell-note"/>}
          </button></td>;
        })}</tr>)}</tbody></table></div>
      <div className="habit-table-footer">{tracker.options.map(option => <span key={option.id}><i style={{ background: option.color }}/>{option.label}</span>)}<small>Click a day to log it. Right-click for a note.</small></div>
    </section>
    {noteFor && <NoteForm tracker={tracker} entry={noteFor.entry} title={noteFor.title} onClose={() => setNoteFor(null)}/>}
  </>;
}

// ---------- Lists ----------
function EntryForm({ tracker, entry, onClose }: { tracker: Tracker; entry: TrackerEntry; onClose(): void }) {
  const act = useWorkspace(state => state.act); const confirm = useWorkspace(state => state.confirm);
  const [title, setTitle] = useState(entry.title); const [optionId, setOptionId] = useState(entry.optionId); const [date, setDate] = useState(entry.date); const [note, setNote] = useState(entry.note); const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => { event.preventDefault(); setBusy(true); const result = await act(client => client.saveTrackerEntry({ trackerId: tracker.id, id: entry.id, title, optionId, date, note }), 'Entry saved'); setBusy(false); if (result) onClose(); };
  const remove = async () => { if (await confirm('Delete this entry?', `“${entry.title}” will be removed from ${tracker.title}.`) && await act(client => client.deleteTrackerEntry(entry.id), 'Entry deleted')) onClose(); };
  return <Modal title="Entry Details" onClose={onClose}><form className="form-stack" onSubmit={submit}>
    <label>Name<input autoFocus required maxLength={500} value={title} onChange={event => setTitle(event.target.value)}/></label>
    <div className="form-row"><label>Status<select value={optionId} onChange={event => setOptionId(event.target.value)}>{tracker.options.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label><label>Date<input type="date" required value={date} onChange={event => setDate(event.target.value)}/></label></div>
    <label>Note<textarea rows={4} maxLength={5000} value={note} onChange={event => setNote(event.target.value)} placeholder="Links, contacts, next steps…"/></label>
    <div className="form-footer"><button className="icon-button danger-text" type="button" aria-label="Delete entry" onClick={() => void remove()}><Trash2 size={17}/></button><button type="button" className="button secondary" onClick={onClose}>Cancel</button><button className="button" disabled={busy}>{busy ? 'Saving…' : 'Save Entry'}</button></div>
  </form></Modal>;
}

function ListTracker({ tracker }: { tracker: Tracker }) {
  const act = useWorkspace(state => state.act); const confirm = useWorkspace(state => state.confirm);
  const [filter, setFilter] = useState('all'); const [query, setQuery] = useState(''); const [editing, setEditing] = useState<TrackerEntry | null>(null);
  const [title, setTitle] = useState(''); const [status, setStatus] = useState(tracker.options[0].id); const [date, setDate] = useState(localDate());
  const statusId = tracker.options.some(option => option.id === status) ? status : tracker.options[0].id;
  const options = new Map(tracker.options.map(option => [option.id, option])); const counts = optionCounts(tracker);
  const wins = tracker.options.filter(option => option.counts); const won = wins.reduce((sum, option) => sum + (counts.get(option.id) || 0), 0);
  const visible = [...tracker.entries].sort(byRecent).filter(entry => (filter === 'all' || entry.optionId === filter) && `${entry.title} ${entry.note}`.toLowerCase().includes(query.toLowerCase()));
  const weeks = weeklyCounts(tracker, 8, mondayOf(new Date())); const busiest = Math.max(1, ...weeks.map(week => week.count));
  const add = async (event: FormEvent) => { event.preventDefault(); if (await act(client => client.saveTrackerEntry({ trackerId: tracker.id, title, optionId: statusId, date }), `Added to ${tracker.title}`)) setTitle(''); };
  const setOption = (entry: TrackerEntry, optionId: string) => act(client => client.saveTrackerEntry({ trackerId: tracker.id, id: entry.id, optionId }));
  const remove = async (entry: TrackerEntry) => { if (await confirm('Delete this entry?', `“${entry.title}” will be removed from ${tracker.title}.`)) await act(client => client.deleteTrackerEntry(entry.id), 'Entry deleted'); };
  const statusItems = (entry: TrackerEntry): MenuItem[] => [{ heading: 'Status' }, ...tracker.options.map(option => ({ label: option.label, swatch: option.color, checked: entry.optionId === option.id, onSelect: () => void setOption(entry, option.id) }))];
  const entryMenu = (entry: TrackerEntry): MenuItem[] => [...statusItems(entry), 'separator', { label: 'Edit Entry…', icon: Pencil, onSelect: () => setEditing(entry) }, { label: 'Delete Entry', icon: Trash2, danger: true, onSelect: () => void remove(entry) }];
  return <>
    <div className="tracker-status-tiles">
      {[{ id: 'all', label: 'All', color: 'var(--graphite)', count: tracker.entries.length }, ...tracker.options.map(option => ({ id: option.id, label: option.label, color: option.color, count: counts.get(option.id) || 0 }))].map(tile =>
        <button key={tile.id} className={`smart-list ${filter === tile.id ? 'selected' : ''}`} style={{ '--tone': tile.color } as CSSProperties} aria-pressed={filter === tile.id} aria-label={`Show ${tile.label} (${tile.count})`} onClick={() => setFilter(tile.id)}>
          <span className="smart-list-icon"><i className="tile-dot"/></span><strong>{tile.count}</strong><span className="smart-list-label">{tile.label}</span>
        </button>)}
    </div>
    <div className="tracker-list-layout">
      <section className="panel tracker-entries">
        <form className="entry-add" onSubmit={add}>
          <input aria-label="New entry name" required maxLength={500} placeholder={`Add to ${tracker.title}…`} value={title} onChange={event => setTitle(event.target.value)}/>
          <select aria-label="New entry status" value={statusId} onChange={event => setStatus(event.target.value)}>{tracker.options.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}</select>
          <input aria-label="New entry date" type="date" required value={date} onChange={event => setDate(event.target.value)}/>
          <button className="button"><Plus size={15}/>Add</button>
        </form>
        <div className="input-with-icon entry-search"><Search size={15}/><input aria-label={`Search ${tracker.title}`} placeholder="Search entries…" value={query} onChange={event => setQuery(event.target.value)}/></div>
        <div className="entry-list">{visible.map(entry => { const option = options.get(entry.optionId); return <div className="entry-row" key={entry.id} onContextMenu={event => openContextMenu(event, entryMenu(entry), entry.title)}>
          <button className="status-pill" style={{ '--chip': option?.color } as CSSProperties} aria-label={`Status of ${entry.title}: ${option?.label}`} aria-haspopup="menu" onClick={event => openMenuBelow(event.currentTarget, statusItems(entry), entry.title)}><i/>{option?.label}</button>
          <button className="entry-title" onClick={() => setEditing(entry)}><strong>{entry.title}</strong>{entry.note && <span>{excerpt(entry.note, 90)}</span>}</button>
          <time dateTime={entry.date}>{dayLabel(entry.date, { month: 'short', day: 'numeric', year: 'numeric' })}</time>
          <button className="icon-button" aria-label={`Options for ${entry.title}`} aria-haspopup="menu" onClick={event => openMenuBelow(event.currentTarget, entryMenu(entry), entry.title, { end: true })}><MoreHorizontal size={16}/></button>
        </div>; })}
        {!visible.length && <Empty title={tracker.entries.length ? 'Nothing matches' : 'Nothing here yet'} description={tracker.entries.length ? 'Try another status or search.' : `Add your first entry to ${tracker.title} above.`}/>}</div>
      </section>
      <aside className="panel tracker-side">
        <PanelHeading title="Last 8 Weeks" detail="Entries added each week."/>
        <div className="week-bars">{weeks.map(week => <div key={week.start} className="week-bar" title={`Week of ${dayLabel(week.start, { month: 'short', day: 'numeric' })}: ${week.count}`}><span>{week.count || ''}</span><i style={{ height: `${Math.max(4, week.count / busiest * 100)}%`, background: week.count ? tracker.color : undefined }}/></div>)}</div>
        <div className="week-bars-axis"><span>{dayLabel(weeks[0].start, { month: 'short', day: 'numeric' })}</span><span>This week</span></div>
        {wins.length > 0 && <div className="success-rate"><Trophy size={18} style={{ color: tracker.color }}/><div><strong>{percent(won, tracker.entries.length)}%</strong><span>{won} of {plural(tracker.entries.length, 'entry')} reached {wins.map(option => option.label).join(' or ')}</span></div></div>}
      </aside>
    </div>
    {editing && <EntryForm key={editing.id} tracker={tracker} entry={editing} onClose={() => setEditing(null)}/>}
  </>;
}

// ---------- Page ----------
export function Trackers() {
  const workspace = useWorkspace(state => state.workspace)!; const act = useWorkspace(state => state.act); const confirm = useWorkspace(state => state.confirm);
  const [params, setParams] = useSearchParams(); const [form, setForm] = useState<{ tracker?: Tracker; template?: TrackerTemplate } | null>(null);
  const trackers = [...workspace.trackers].sort((a, b) => a.orderIndex - b.orderIndex);
  const selected = trackers.find(tracker => tracker.id === params.get('t')) ?? trackers[0];
  const select = (id: string) => setParams({ t: id }, { replace: true });
  const remove = async (tracker: Tracker) => {
    if (!await confirm('Delete this tracker?', `“${tracker.title}” and its ${plural(tracker.entries.length, 'entry')} will be deleted. A safety backup is saved first.`)) return;
    if (await act(client => client.deleteTracker(tracker.id), 'Tracker deleted') && tracker.id === selected?.id) setParams({}, { replace: true });
  };
  const trackerMenu = (tracker: Tracker): MenuItem[] => [
    { label: 'Open', icon: ArrowUpRight, onSelect: () => select(tracker.id) },
    { label: 'Edit Tracker…', icon: Pencil, onSelect: () => setForm({ tracker }) },
    { label: 'New Tracker…', icon: Plus, onSelect: () => setForm({}) }, 'separator',
    { label: 'Delete Tracker', icon: Trash2, danger: true, onSelect: () => void remove(tracker) },
  ];
  const summary = (tracker: Tracker) => tracker.mode === 'daily' ? (({ done, total }) => `${done}/${total} today`)(daySummary(tracker, localDate())) : plural(tracker.entries.length, 'entry');
  return <div className="page trackers-page">
    <PageHeader eyebrow="TRACK ANYTHING" title="Trackers" description="Prayers, job applications, workouts — log anything, your way." actions={<button className="button" onClick={() => setForm({})}><Plus size={16}/>New tracker</button>}/>
    {!selected ? <section className="panel tracker-empty"><PanelHeading title="What would you like to keep track of?" detail="Pick a template to start. Every name, check-in, and option can be changed."/><TemplateCards onPick={template => setForm({ template })}/></section> : <>
      <div className="tracker-switcher" role="tablist" aria-label="Trackers">
        {trackers.map(tracker => <button key={tracker.id} role="tab" aria-selected={tracker.id === selected.id} className={`tracker-chip ${tracker.id === selected.id ? 'selected' : ''}`} style={{ '--tone': tracker.color } as CSSProperties} onClick={() => select(tracker.id)} onContextMenu={event => openContextMenu(event, trackerMenu(tracker), tracker.title)}>
          <Glyph icon={tracker.icon} size={16}/><span>{tracker.title}</span><small>{summary(tracker)}</small>
        </button>)}
        <button className="tracker-chip add" aria-label="New tracker" onClick={() => setForm({})}><Plus size={16}/></button>
      </div>
      <div className="tracker-heading" onContextMenu={event => openContextMenu(event, trackerMenu(selected).slice(1), selected.title)}>
        <span className="tracker-glyph" style={{ color: selected.color }}><Glyph icon={selected.icon} size={24}/></span>
        <div><h2>{selected.title}</h2><p>{selected.mode === 'daily' ? `${plural(selected.slots.length, 'check-in')} a day` : plural(selected.entries.length, 'entry')} · {selected.options.map(option => option.label).join(', ')}</p></div>
        <div className="tracker-heading-actions"><button className="button secondary" onClick={() => setForm({ tracker: selected })}><Pencil size={15}/>Edit</button><button className="icon-button" aria-label={`Options for ${selected.title}`} aria-haspopup="menu" onClick={event => openMenuBelow(event.currentTarget, trackerMenu(selected).slice(1), selected.title, { end: true })}><MoreHorizontal size={18}/></button></div>
      </div>
      {selected.mode === 'daily' ? <DailyTracker key={selected.id} tracker={selected}/> : <ListTracker key={selected.id} tracker={selected}/>}
    </>}
    {form && <TrackerEditor key={form.tracker?.id || form.template?.key || 'new'} tracker={form.tracker} template={form.template} onClose={() => setForm(null)} onSaved={select} onDelete={tracker => { setForm(null); void remove(tracker); }}/>}
  </div>;
}
