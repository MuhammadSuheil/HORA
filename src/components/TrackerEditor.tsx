import { useState, type CSSProperties, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import { CalendarDays, Check, ChevronLeft, ChevronRight, GripVertical, ListChecks, Pipette, Plus, Trash2, X } from 'lucide-react';
import { useWorkspace } from '../lib/store';
import { BOARD_COLORS, TRACKER_ICONS, type Tracker, type TrackerMode, type TrackerOption, type TrackerSlot } from '../lib/model';
import { MAX_TRACKER_OPTIONS, MAX_TRACKER_SLOTS } from '../lib/validation';
import { TRACKER_TEMPLATES, keptEntries, shortId, type TrackerDraft, type TrackerTemplate } from '../lib/trackers';
import { spring } from '../lib/motion';
import { Modal } from './ui';
import { Glyph } from './TrackerGlyph';

/** Apple system colors, including red and yellow, which suit options like "Missed" and "Partly". */
const OPTION_COLORS = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#30b0c7', '#007aff', '#5856d6', '#af52de', '#ff2d55', '#a2845e', '#8e8e93'];
const GREEN = '#34c759', BLUE = '#007aff', ORANGE = '#ff9500', RED = '#ff3b30', GRAY = '#8e8e93', PURPLE = '#af52de', YELLOW = '#ffcc00', TEAL = '#30b0c7';
type OptionSeed = readonly [label: string, color: string, counts: boolean];
const SLOT_PRESETS: { label: string; slots: string[] }[] = [
  { label: 'Once a day', slots: ['Today'] },
  { label: 'Morning & evening', slots: ['Morning', 'Evening'] },
  { label: 'Three meals', slots: ['Breakfast', 'Lunch', 'Dinner'] },
  { label: 'Five prayers', slots: ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] },
];
const OPTION_PRESETS: Record<TrackerMode, { label: string; options: OptionSeed[] }[]> = {
  daily: [
    { label: 'Done or skipped', options: [['Done', GREEN, true], ['Skipped', GRAY, false]] },
    { label: 'Yes, partly, no', options: [['Yes', GREEN, true], ['Partly', YELLOW, true], ['No', RED, false]] },
    { label: 'Where I prayed', options: [['Mosque', GREEN, true], ['Home', BLUE, true], ['Late', ORANGE, true], ['Missed', RED, false]] },
    { label: 'How it felt', options: [['Great', GREEN, true], ['Good', TEAL, true], ['Okay', YELLOW, true], ['Low', GRAY, false]] },
  ],
  list: [
    { label: 'To do, doing, done', options: [['To do', GRAY, false], ['In progress', BLUE, false], ['Done', GREEN, true]] },
    { label: 'Job pipeline', options: [['Applied', BLUE, false], ['Interview', PURPLE, false], ['Offer', GREEN, true], ['Rejected', GRAY, false]] },
    { label: 'Reading', options: [['Want to read', GRAY, false], ['Reading', BLUE, false], ['Finished', GREEN, true], ['Dropped', RED, false]] },
  ],
};
/** Built once, so the picker can show what each template contains. */
const TEMPLATE_PREVIEWS = new Map(TRACKER_TEMPLATES.map(template => [template.key, template.build()]));
const SCRATCH = new Set(['daily', 'list']);

/** "1 entry", "2 entries", "3 check-ins". */
const plural = (count: number, word: string) => `${count} ${count === 1 ? word : /[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}ies` : `${word}s`}`;
const sentence = (labels: string[]) => labels.length < 2 ? labels.join('') : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
const move = <T,>(list: T[], from: number, to: number) => { const next = [...list]; const [item] = next.splice(from, 1); next.splice(to, 0, item); return next; };
const sameLabels = (current: { label: string }[], labels: string[]) => current.map(entry => entry.label.trim().toLowerCase()).join('|') === labels.map(label => label.toLowerCase()).join('|');
/** A preset keeps the id of an existing row with the same name, so applying it on an existing tracker keeps its history. */
const reuse = (current: { id: string; label: string }[], label: string) => current.find(entry => entry.label.trim().toLowerCase() === label.toLowerCase())?.id ?? shortId();
const draftOf = (tracker: Tracker): TrackerDraft => ({ title: tracker.title, mode: tracker.mode, color: tracker.color, icon: tracker.icon, options: tracker.options.map(option => ({ ...option })), slots: tracker.slots.map(slot => ({ ...slot })) });

// ---------- Templates ----------
export function TemplateCards({ onPick }: { onPick(template: TrackerTemplate): void }) {
  return <div className="template-picker">
    <div className="template-grid">{TRACKER_TEMPLATES.filter(template => !SCRATCH.has(template.key)).map(template => { const preview = TEMPLATE_PREVIEWS.get(template.key)!; return (
      <button type="button" key={template.key} className="template-card" style={{ '--tone': template.color } as CSSProperties} onClick={() => onPick(template)}>
        <span className="template-top"><strong>{template.name}</strong><span className="template-icon"><Glyph icon={template.icon} size={20}/></span></span>
        <small>{template.description}</small>
        <span className="template-options">{preview.options.map(option => <span key={option.id} className="option-tag" style={{ '--chip': option.color } as CSSProperties}><i/>{option.label}</span>)}</span>
        <span className="template-kind">{template.mode === 'daily' ? `${plural(preview.slots.length, 'check-in')} a day` : 'List of entries'}</span>
      </button>); })}</div>
    <div className="template-scratch-label">Or start from scratch</div>
    <div className="template-scratch">{TRACKER_TEMPLATES.filter(template => SCRATCH.has(template.key)).map(template =>
      <button type="button" key={template.key} className="scratch-card" onClick={() => onPick(template)}>
        <span className="template-icon" style={{ color: template.color }}>{template.mode === 'daily' ? <CalendarDays size={19}/> : <ListChecks size={19}/>}</span>
        <span><strong>{template.name}</strong><small>{template.description}</small></span><ChevronRight size={16} className="scratch-chevron"/>
      </button>)}</div>
  </div>;
}

// ---------- Rows ----------
/** A draggable row: drag the grip, or focus it and use the arrow keys. */
function SortableRow<T extends { id: string }>({ item, label, index, count, onMove, children, below }: { item: T; label: string; index: number; count: number; onMove(to: number): void; children: ReactNode; below?: ReactNode }) {
  const controls = useDragControls();
  const keys = (event: ReactKeyboardEvent) => {
    if (event.key === 'ArrowUp' && index > 0) { event.preventDefault(); onMove(index - 1); }
    if (event.key === 'ArrowDown' && index < count - 1) { event.preventDefault(); onMove(index + 1); }
  };
  return <Reorder.Item as="div" value={item} dragListener={false} dragControls={controls} transition={spring} className="editor-row-wrap" whileDrag={{ scale: 1.015, boxShadow: '0 10px 28px rgba(0, 0, 0, .14)' }}>
    <div className="editor-row">
      <button type="button" className="drag-grip" aria-label={`Reorder ${label}; drag, or use the arrow keys`} disabled={count < 2} onPointerDown={event => { event.preventDefault(); controls.start(event); }} onKeyDown={keys}><GripVertical size={15}/></button>
      {children}
    </div>
    {below}
  </Reorder.Item>;
}

// ---------- Live preview ----------
/** How the tracker will look, updated as you type. Sample fills only; nothing here is saved. */
function TrackerPreview({ draft }: { draft: TrackerDraft }) {
  const options = draft.options.filter(option => option.label.trim()); const slots = draft.slots.filter(slot => slot.label.trim());
  const name = draft.title.trim() || 'Untitled tracker'; const daily = draft.mode === 'daily';
  const counting = options.filter(option => option.counts).map(option => option.label.trim()); const other = options.filter(option => !option.counts).map(option => option.label.trim());
  const pattern = [0, 0, 1, 0, 2, 0, 1];
  const sample = (day: number, row: number) => options.length ? options[pattern[(day + row) % pattern.length] % options.length] : undefined;
  const summary = daily
    ? counting.length ? `${sentence(counting)} ${counting.length === 1 ? 'counts' : 'count'} toward progress and streaks${other.length ? `; ${sentence(other)} ${other.length === 1 ? 'doesn’t' : 'don’t'}` : ''}.` : 'No option counts yet, so progress and streaks stay at zero.'
    : counting.length ? `Entries that reach ${sentence(counting)} count as a success.` : 'No status counts as a success yet.';
  return <>
    <div className="preview-label">Preview</div>
    <div className="preview-card">
      <span className="tracker-chip selected preview-chip" style={{ '--tone': draft.color } as CSSProperties}><Glyph icon={draft.icon} size={15}/><span>{name}</span></span>
      <div className="preview-heading"><span style={{ color: draft.color }}><Glyph icon={draft.icon} size={26}/></span><div><strong>{name}</strong><small>{daily ? `${plural(slots.length, 'check-in')} a day` : 'List of entries'}</small></div></div>
      {daily ? <>
        <div className="preview-section-title">Today</div>
        {slots.slice(0, 4).map((slot, row) => <div className="preview-checkin" key={slot.id}><span>{slot.label}</span><div className="preview-chips">{options.slice(0, 4).map((option, index) => <i key={option.id} className={row < 2 && index === row % options.length ? 'on' : ''} style={{ '--chip': option.color } as CSSProperties}>{option.label}</i>)}</div></div>)}
        {slots.length > 4 && <small className="preview-more">+{slots.length - 4} more</small>}
        <div className="preview-section-title">This week</div>
        <div className="preview-week">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => <div key={index}><small>{day}</small>{slots.slice(0, 3).map((slot, row) => { const option = index < 6 ? sample(index, row) : undefined; return <i key={slot.id} style={option ? { background: option.color } : undefined}/>; })}</div>)}</div>
      </> : <>
        <div className="preview-section-title">Statuses</div>
        <div className="preview-statuses">{options.map(option => <span key={option.id} className="status-pill" style={{ '--chip': option.color } as CSSProperties}><i/>{option.label}</span>)}</div>
        <div className="preview-section-title">Entries</div>
        {['Your first entry', 'Another one', 'And one more'].map((title, index) => { const option = options.length ? options[Math.min(index, options.length - 1)] : undefined; return <div className="preview-entry" key={title}>{option && <span className="status-pill" style={{ '--chip': option.color } as CSSProperties}><i/>{option.label}</span>}<strong>{title}</strong></div>; })}
      </>}
    </div>
    <p className="preview-summary">{summary}</p>
  </>;
}

// ---------- Editor ----------
export function TrackerEditor({ tracker, template, onClose, onSaved, onDelete }: { tracker?: Tracker; template?: TrackerTemplate; onClose(): void; onSaved(id: string): void; onDelete?(tracker: Tracker): void }) {
  const act = useWorkspace(state => state.act); const confirm = useWorkspace(state => state.confirm);
  const [draft, setDraft] = useState<TrackerDraft | null>(() => tracker ? draftOf(tracker) : template ? template.build() : null);
  const [busy, setBusy] = useState(false); const [palette, setPalette] = useState<string | null>(null);
  if (!draft) return <Modal title="New Tracker" wide className="template-sheet" onClose={onClose}><div className="form-stack"><p className="muted">Pick a starting point. Every name, check-in, option, and color can be changed later.</p><TemplateCards onPick={picked => setDraft(picked.build())}/></div></Modal>;

  const daily = draft.mode === 'daily';
  const update = (patch: Partial<TrackerDraft>) => setDraft(current => current && { ...current, ...patch });
  const setSlot = (id: string, patch: Partial<TrackerSlot>) => update({ slots: draft.slots.map(slot => slot.id === id ? { ...slot, ...patch } : slot) });
  const setOption = (id: string, patch: Partial<TrackerOption>) => update({ options: draft.options.map(option => option.id === id ? { ...option, ...patch } : option) });
  const applySlots = (labels: string[]) => update({ slots: labels.map(label => ({ id: reuse(draft.slots, label), label })) });
  const applyOptions = (seeds: OptionSeed[]) => update({ options: seeds.map(([label, color, counts]) => ({ id: reuse(draft.options, label), label, color, counts })) });
  const switchMode = (mode: TrackerMode) => { if (mode !== draft.mode) update({ mode, slots: mode === 'daily' ? [{ id: shortId(), label: 'Today' }] : [] }); };
  const usage = (key: 'optionId' | 'slotId', id: string) => tracker ? tracker.entries.filter(entry => entry[key] === id).length : 0;
  const removed = tracker ? tracker.entries.length - keptEntries(draft, tracker.entries).length : 0;
  const nextColor = OPTION_COLORS.find(value => !draft.options.some(option => option.color.toLowerCase() === value)) || BOARD_COLORS[draft.options.length % BOARD_COLORS.length];
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (removed && !await confirm('Remove entries?', `${plural(removed, 'entry')} used an option or check-in you removed, and will be deleted. A safety backup is saved first.`)) return;
    setBusy(true);
    const result = await act(client => client.saveTracker({ id: tracker?.id, ...draft }), tracker ? 'Tracker updated' : 'Tracker created');
    setBusy(false); if (result) { onSaved(result.value); onClose(); }
  };

  return <Modal title={tracker ? 'Edit Tracker' : 'New Tracker'} className="tracker-editor" onClose={onClose}>
    <form className="editor-layout" onSubmit={submit}>
      <div className="editor-main">
        <section className="editor-section identity">
          <span className="identity-glyph" style={{ color: draft.color }}><Glyph icon={draft.icon} size={40} strokeWidth={1.8}/></span>
          <input className="identity-name" aria-label="Name" autoFocus required maxLength={500} value={draft.title} placeholder="Name your tracker" onChange={event => update({ title: event.target.value })}/>
          {tracker && <span className="identity-kind">{daily ? 'Daily check-ins' : 'List of entries'} · {plural(tracker.entries.length, 'entry')} so far</span>}
          <div className="identity-colors" role="group" aria-label="Color">{BOARD_COLORS.map(value => <button type="button" key={value} style={{ background: value }} aria-label={`Use ${value}`} aria-pressed={draft.color === value} onClick={() => update({ color: value })}>{draft.color === value && <Check size={14} strokeWidth={3}/>}</button>)}</div>
          <div className="identity-icons" role="group" aria-label="Icon">{TRACKER_ICONS.map(icon => <button type="button" key={icon} aria-label={`Icon: ${icon}`} aria-pressed={draft.icon === icon} style={{ color: draft.icon === icon ? draft.color : undefined }} onClick={() => update({ icon })}><Glyph icon={icon}/></button>)}</div>
        </section>

        {!tracker && <section className="editor-section">
          <header><h3>Type</h3></header>
          <div className="type-cards" role="group" aria-label="Tracker type">{(['daily', 'list'] as const).map(mode => { const selected = draft.mode === mode; return (
            <button type="button" key={mode} aria-pressed={selected} className={`type-card ${selected ? 'selected' : ''}`} onClick={() => switchMode(mode)}>
              <span className="type-icon">{mode === 'daily' ? <CalendarDays size={20}/> : <ListChecks size={20}/>}</span>
              <strong>{mode === 'daily' ? 'Daily check-ins' : 'List of entries'}</strong>
              <small>{mode === 'daily' ? 'The same check-ins every day, like five prayers or one workout.' : 'Entries added as they happen, each with a status, like job applications.'}</small>
              {selected && <Check size={16} strokeWidth={2.6} className="type-check"/>}
            </button>); })}</div>
        </section>}

        {daily && <section className="editor-section">
          <header><h3>Check-ins each day</h3><span className="section-count">{draft.slots.length} of {MAX_TRACKER_SLOTS}</span></header>
          <div className="preset-chips" role="group" aria-label="Check-in presets">{SLOT_PRESETS.map(preset => { const active = sameLabels(draft.slots, preset.slots); return <button type="button" key={preset.label} className={`preset-chip ${active ? 'active' : ''}`} aria-pressed={active} onClick={() => applySlots(preset.slots)}>{active && <Check size={12} strokeWidth={3}/>}{preset.label}</button>; })}</div>
          <Reorder.Group as="div" axis="y" values={draft.slots} onReorder={slots => update({ slots })} className="editor-rows">
            {draft.slots.map((slot, index) => { const used = usage('slotId', slot.id); return (
              <SortableRow key={slot.id} item={slot} label={slot.label || `check-in ${index + 1}`} index={index} count={draft.slots.length} onMove={to => update({ slots: move(draft.slots, index, to) })}>
                <span className="row-index">{index + 1}</span>
                <input aria-label={`Check-in ${index + 1}`} required maxLength={60} value={slot.label} placeholder="Fajr, Morning, Today…" onChange={event => setSlot(slot.id, { label: event.target.value })}/>
                {used > 0 && <span className="row-usage" title={`${plural(used, 'entry')} logged for this check-in`}>{used} logged</span>}
                <button type="button" className="icon-button row-remove" aria-label={`Remove check-in ${index + 1}`} disabled={draft.slots.length <= 1} onClick={() => update({ slots: draft.slots.filter(entry => entry.id !== slot.id) })}><X size={14}/></button>
              </SortableRow>); })}
          </Reorder.Group>
          {draft.slots.length < MAX_TRACKER_SLOTS && <button type="button" className="text-link add-row" onClick={() => update({ slots: [...draft.slots, { id: shortId(), label: '' }] })}><Plus size={14}/>Add check-in</button>}
        </section>}

        <section className="editor-section">
          <header><h3>{daily ? 'Options' : 'Statuses'}</h3><span className="section-count">{draft.options.length} of {MAX_TRACKER_OPTIONS}</span></header>
          <p className="section-note">{daily ? 'What you can log for each check-in. Turn on Counts for the ones that add to progress and streaks.' : 'The stages an entry moves through. Turn on Counts for the ones that mean success.'}</p>
          <div className="preset-chips" role="group" aria-label={daily ? 'Option presets' : 'Status presets'}>{OPTION_PRESETS[draft.mode].map(preset => { const active = sameLabels(draft.options, preset.options.map(([label]) => label)); return <button type="button" key={preset.label} className={`preset-chip ${active ? 'active' : ''}`} aria-pressed={active} onClick={() => applyOptions(preset.options)}>{active && <Check size={12} strokeWidth={3}/>}{preset.label}</button>; })}</div>
          <Reorder.Group as="div" axis="y" values={draft.options} onReorder={options => update({ options })} className="editor-rows">
            {draft.options.map((option, index) => { const used = usage('optionId', option.id); const name = option.label.trim() || `Option ${index + 1}`; return (
              <SortableRow key={option.id} item={option} label={name} index={index} count={draft.options.length} onMove={to => update({ options: move(draft.options, index, to) })}
                below={palette === option.id && <div className="option-palette" role="group" aria-label={`Color for ${name}`}>
                  {OPTION_COLORS.map(value => { const selected = option.color.toLowerCase() === value; return <button type="button" key={value} style={{ background: value }} aria-label={`Use ${value}`} aria-pressed={selected} onClick={() => { setOption(option.id, { color: value }); setPalette(null); }}>{selected && <Check size={12} strokeWidth={3}/>}</button>; })}
                  <label className="custom-swatch" title="Custom color"><Pipette size={13}/><input type="color" aria-label={`Custom color for ${name}`} value={option.color} onChange={event => setOption(option.id, { color: event.target.value })}/></label>
                </div>}>
                <button type="button" className={`swatch-button ${palette === option.id ? 'open' : ''}`} style={{ background: option.color }} aria-label={`Color of option ${index + 1}`} aria-expanded={palette === option.id} onClick={() => setPalette(current => current === option.id ? null : option.id)}/>
                <input aria-label={`Option ${index + 1}`} required maxLength={60} value={option.label} placeholder={daily ? 'Mosque, Done, Great…' : 'Applied, Reading…'} onChange={event => setOption(option.id, { label: event.target.value })}/>
                {used > 0 && <span className="row-usage" title={`${plural(used, 'entry')} use this option`}>{used} logged</span>}
                <span className="counts-control"><span aria-hidden="true">Counts</span><button type="button" role="switch" className="switch small" aria-checked={option.counts} aria-label={`${name} counts ${daily ? 'toward progress' : 'as a success'}`} onClick={() => setOption(option.id, { counts: !option.counts })}><span/></button></span>
                <button type="button" className="icon-button row-remove" aria-label={`Remove option ${index + 1}`} disabled={draft.options.length <= 1} onClick={() => update({ options: draft.options.filter(entry => entry.id !== option.id) })}><X size={14}/></button>
              </SortableRow>); })}
          </Reorder.Group>
          {draft.options.length < MAX_TRACKER_OPTIONS && <button type="button" className="text-link add-row" onClick={() => update({ options: [...draft.options, { id: shortId(), label: '', color: nextColor, counts: true }] })}><Plus size={14}/>Add {daily ? 'option' : 'status'}</button>}
        </section>
        {removed > 0 && <p className="form-warning">Saving removes {plural(removed, 'entry')} that used a removed option or check-in. A safety backup is saved first.</p>}
      </div>

      <aside className="editor-preview" aria-label="Preview"><TrackerPreview draft={draft}/></aside>

      <footer className="editor-footer">
        {tracker && onDelete ? <button type="button" className="text-button danger-text" onClick={() => onDelete(tracker)}><Trash2 size={14}/>Delete Tracker</button>
          : !tracker && <button type="button" className="button secondary" onClick={() => setDraft(null)}><ChevronLeft size={15}/>Templates</button>}
        <span className="spacer"/>
        <button type="button" className="button secondary" onClick={onClose}>Cancel</button>
        <button className="button" disabled={busy}>{busy ? 'Saving…' : tracker ? 'Save Tracker' : 'Create Tracker'}</button>
      </footer>
    </form>
  </Modal>;
}
