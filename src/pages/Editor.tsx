import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Star, Download, Trash2, Check, Circle, Bold, Italic, Heading2, List, ListChecks, Code, Link2, PanelLeft, Eye, Columns2, Maximize2, Minimize2, FileText, Save, RotateCcw, ArrowUpRight, FolderOpen } from 'lucide-react';
import { useWorkspace } from '../lib/store';
import { allItems, formatBytes, tagsFromText, wikiLinks, type Item, type ItemInput } from '../lib/model';
import { attachToNote, hasFiles, openLinkedFile, revealLinkedFile, useFileStatus } from '../lib/files';
import { isDesktop } from '../lib/api';
import { FileGlyph } from '../components/FileGlyph';
import { download } from '../lib/api';
import { formatDate } from '../lib/dates';
import { Empty } from '../components/ui';
import { Markdown } from '../components/Markdown';

interface Draft { title: string; content: string; tags: string; boardId: string }
/** A linked file: where it is, whether it's still there, and how to open it. */
function LinkedFile({ item }: { item: Item }) {
  const status = useFileStatus([item]).get(item.id);
  return <div className="linked-file-view">
    <span className="linked-file-glyph"><FileGlyph name={item.title} size={44}/></span>
    <strong>{item.title}</strong>
    <code title={item.content}>{item.content}</code>
    <span className={`linked-file-status ${status && !status.exists ? 'missing' : ''}`}>{!isDesktop ? 'Linked files open in the desktop app.' : !status ? 'Checking…' : status.exists ? formatBytes(status.size) : 'This file was moved or deleted.'}</span>
    <div className="linked-file-actions"><button className="button" disabled={!isDesktop || status?.exists === false} onClick={() => openLinkedFile(item)}><ArrowUpRight size={15}/>Open</button><button className="button secondary" disabled={!isDesktop || status?.exists === false} onClick={() => revealLinkedFile(item)}><FolderOpen size={15}/>Show in File Explorer</button></div>
    <small>HORA keeps a link to this file, not a copy. Moving or renaming it on your computer breaks the link.</small>
  </div>;
}
function NoteDocument({ note }: { note: Item }) {
  const workspace = useWorkspace(state => state.workspace)!; const act = useWorkspace(state => state.act); const confirm = useWorkspace(state => state.confirm); const navigate = useNavigate();
  const initial: Draft = { title: note.title, content: note.content, tags: note.tags.join(', '), boardId: note.boardId };
  const draftKey = `hora.draft.${note.id}`;
  const [draft, setDraft] = useState<Draft>(() => { try { const saved = localStorage.getItem(draftKey); if (saved) { const parsed = JSON.parse(saved); if (typeof parsed.title === 'string' && typeof parsed.content === 'string' && typeof parsed.tags === 'string' && typeof parsed.boardId === 'string') return parsed; } } catch { /* Keep the saved note available when a local draft is invalid. */ } return initial; });
  const [mode, setMode] = useState<'edit' | 'split' | 'read'>('split'); const [focus, setFocus] = useState(false); const [status, setStatus] = useState<'saved' | 'pending' | 'saving' | 'error'>('saved');
  const textarea = useRef<HTMLTextAreaElement>(null); const latest = useRef(draft); const saved = useRef(JSON.stringify(initial)); const discard = useRef(false);
  const save = useCallback(async () => {
    const value = latest.current; const signature = JSON.stringify(value); if (signature === saved.current || discard.current) return;
    setStatus('saving');
    // An image's content is its stored picture (a URL on desktop): never send it back from the editor.
    const payload: ItemInput = { id: note.id, title: value.title, tags: tagsFromText(value.tags), boardId: value.boardId, ...(note.type === 'attachment' ? {} : { content: value.content }) };
    if (value.boardId !== note.boardId) payload.parentId = null;
    // Autosave fires while typing: patch this note locally instead of re-reading every note and image.
    const result = await act(client => client.saveNote(payload), undefined, { refresh: false });
    if (result) useWorkspace.getState().patchItem(note.id, { title: value.title.trim() || 'Untitled', ...(payload.content === undefined ? {} : { content: payload.content }), tags: payload.tags, boardId: value.boardId, ...(payload.parentId === null ? { parentId: null } : {}), updatedAt: new Date().toISOString() });
    if (result) { saved.current = signature; if (JSON.stringify(latest.current) === signature) { setStatus('saved'); localStorage.removeItem(draftKey); } else setStatus('pending'); }
    else setStatus('error');
  }, [act, note.id, note.boardId, note.type, draftKey]);
  const saveRef = useRef(save);
  useEffect(() => { saveRef.current = save; }, [save]);
  useEffect(() => { const timer = setTimeout(() => void save(), 800); return () => clearTimeout(timer); }, [draft, save]);
  useEffect(() => () => { if (!discard.current) void saveRef.current(); }, []);
  useEffect(() => { const listener = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); void save(); } }; window.addEventListener('keydown', listener); return () => window.removeEventListener('keydown', listener); }, [save]);
  const change = (patch: Partial<Draft>) => {
    const next = { ...latest.current, ...patch }; latest.current = next; setDraft(next); setStatus('pending');
    try { localStorage.setItem(draftKey, JSON.stringify(next)); } catch { useWorkspace.getState().notify('The recovery draft could not be stored. Use Save before leaving this note.', true); }
  };
  const insert = (before: string, after = '') => {
    const input = textarea.current; if (!input) { setMode('edit'); return; }
    const start = input.selectionStart; const end = input.selectionEnd;
    change({ content: draft.content.slice(0, start) + before + draft.content.slice(start, end) + after + draft.content.slice(end) });
    requestAnimationFrame(() => { input.focus(); input.setSelectionRange(start + before.length, end + before.length); });
  };
  /** Inserts Markdown on its own line at the caret. */
  const insertBlock = (snippet: string) => {
    const input = textarea.current; const current = latest.current.content;
    const start = input ? input.selectionStart : current.length; const end = input ? input.selectionEnd : current.length;
    const before = current.slice(0, start); const block = `${before && !before.endsWith('\n') ? '\n' : ''}${snippet}\n`;
    change({ content: before + block + current.slice(end) });
    requestAnimationFrame(() => { if (!input) return; input.focus(); input.setSelectionRange(start + block.length, start + block.length); });
  };
  const [dropping, setDropping] = useState(false);
  /** Images dropped or pasted into the note are stored and embedded; other files are linked (desktop). */
  const attach = async (files: File[]) => { if (!files.length) return; const snippets = await attachToNote(files, latest.current.boardId); if (snippets.length) insertBlock(snippets.join('\n')); };
  const notes = allItems(workspace).filter(item => item.type === 'note');
  const backlinks = notes.filter(item => item.id !== note.id && wikiLinks(item.content).some(title => title.toLowerCase() === draft.title.toLowerCase()));
  const board = workspace.boards.find(entry => entry.id === draft.boardId); const words = draft.content.trim() ? draft.content.trim().split(/\s+/).length : 0;
  return <div className={`editor-page ${focus ? 'focus-mode' : ''}`}>
    <div className="editor-top"><Link className="text-link" to="/library"><ArrowLeft size={16}/>All notes</Link><span className={`save-status ${status}`} role="status">{status === 'saved' ? <Check size={13}/> : <Circle size={10}/>}{{ saved: 'Saved', pending: 'Unsaved changes', saving: 'Saving…', error: 'Save failed' }[status]}</span><div className="editor-top-actions"><button className="icon-button" title="Save now (Ctrl S)" aria-label="Save note" onClick={() => void save()}><Save size={17}/></button><button className={`icon-button ${note.isPinned ? 'favorite-on' : ''}`} aria-label={note.isPinned ? 'Remove from favorites' : 'Add to favorites'} onClick={() => void act(client => client.saveNote({ id: note.id, isPinned: !note.isPinned }))}><Star size={17} fill={note.isPinned ? 'currentColor' : 'none'}/></button>{note.type === 'note' && <button className="icon-button" aria-label="Export Markdown" title="Export Markdown" onClick={() => download(`${draft.title.replace(/[<>:"/\\|?*]/g, '-') || 'note'}.md`, `# ${draft.title}\n\n${draft.content}`)}><Download size={17}/></button>}<button className="icon-button" aria-label={focus ? 'Exit focus mode' : 'Focus mode'} onClick={() => setFocus(value => !value)}>{focus ? <Minimize2 size={17}/> : <Maximize2 size={17}/>}</button><button className="icon-button danger-text" aria-label="Delete note" onClick={async () => { if (await confirm('Delete this item?', note.type === 'folder' ? 'This folder and its contents will be deleted. A safety backup is saved first.' : 'This item will be deleted. A safety backup is saved first.')) { discard.current = true; const result = await act(client => client.deleteNote(note.id), 'Item deleted'); if (result) { localStorage.removeItem(draftKey); navigate('/library'); } else discard.current = false; } }}><Trash2 size={17}/></button></div></div>
    <div className="editor-heading"><div className="eyebrow"><i style={{ background: board?.color }}/>{board?.title || 'Note'}{note.dailyDate && <span> / DAILY PAGE</span>}</div><input className="note-title-input" aria-label="Note title" value={draft.title} maxLength={500} onChange={event => change({ title: event.target.value })} placeholder="Untitled"/><div className="note-properties"><label>Board<select value={draft.boardId} disabled={note.type === 'folder'} onChange={event => change({ boardId: event.target.value })}>{workspace.boards.map(entry => <option key={entry.id} value={entry.id}>{entry.title}</option>)}</select></label><label>Tags<input placeholder="ideas, reading, work" value={draft.tags} aria-label="Note tags, separated by commas" onChange={event => change({ tags: event.target.value })}/></label><span>Created {formatDate(note.createdAt)}</span></div></div>
    {status === 'error' && <div className="error-banner">Your draft is kept on this computer.<button onClick={() => void save()}><RotateCcw size={14}/>Retry save</button></div>}
    {note.type === 'file' ? <LinkedFile item={note}/> : note.type === 'attachment' ? <div className="attachment-view"><img src={note.content} alt={draft.title}/></div> : <><div className="editor-toolbar"><div className="format-buttons">{[{ label: 'Bold', icon: Bold, before: '**', after: '**' }, { label: 'Italic', icon: Italic, before: '*', after: '*' }, { label: 'Heading', icon: Heading2, before: '\n## ' }, { label: 'Bullet list', icon: List, before: '\n- ' }, { label: 'Checklist', icon: ListChecks, before: '\n- [ ] ' }, { label: 'Code block', icon: Code, before: '\n\x60\x60\x60\n', after: '\n\x60\x60\x60\n' }].map(tool => <button key={tool.label} className="icon-button" title={tool.label} aria-label={tool.label} disabled={mode === 'read'} onClick={() => insert(tool.before, tool.after)}><tool.icon size={16}/></button>)}<div className="link-insert"><Link2 size={15}/><select aria-label="Insert a note link" disabled={mode === 'read'} value="" onChange={event => { if (event.target.value) insert(`[[${event.target.value}]]`); }}><option value="">Link a note</option>{notes.filter(item => item.id !== note.id).map(item => <option key={item.id} value={item.title}>{item.title}</option>)}</select></div></div><div className="segmented">{([{ mode: 'edit', label: 'Write', icon: PanelLeft }, { mode: 'split', label: 'Split', icon: Columns2 }, { mode: 'read', label: 'Read', icon: Eye }] as const).map(entry => <button key={entry.mode} className={mode === entry.mode ? 'active' : ''} onClick={() => setMode(entry.mode)} aria-label={entry.label}><entry.icon size={14}/><span>{entry.label}</span></button>)}</div></div><div className={`editor-body mode-${mode}`}>
      {mode !== 'read' && <div className={`source-pane ${dropping ? 'dropping' : ''}`}><textarea ref={textarea} aria-label="Note content" onDragOver={event => { if (!hasFiles(event.dataTransfer)) return; event.preventDefault(); event.stopPropagation(); event.dataTransfer.dropEffect = 'copy'; if (!dropping) setDropping(true); }} onDragLeave={() => setDropping(false)} onDrop={event => { if (!hasFiles(event.dataTransfer)) return; event.preventDefault(); event.stopPropagation(); setDropping(false); void attach([...event.dataTransfer.files]); }} onPaste={event => { const files = [...event.clipboardData.files]; if (files.length) { event.preventDefault(); void attach(files); } }} placeholder="Start writing. Use Markdown for formatting, [[note title]] to connect ideas, and drop or paste images and files to attach them." value={draft.content} onChange={event => change({ content: event.target.value })} spellCheck onKeyDown={event => { if (event.key === 'Tab') { event.preventDefault(); insert('  '); } }}/><span className="source-label">MARKDOWN</span></div>}
      {mode !== 'edit' && <div className="preview-pane">{draft.content ? <Markdown content={draft.content}/> : <div className="preview-placeholder"><FileText size={23}/><p>Your words will appear here.</p></div>}</div>}
    </div></>}
    {note.type === 'note' && <div className="editor-footer"><span>{words} words · {Math.max(1, Math.ceil(words / 220))} min read</span><span>Use [[note title]] to connect your writing</span></div>}<section className="backlinks"><h3><Link2 size={15}/>Linked from <span>{backlinks.length}</span></h3>{backlinks.length ? backlinks.map(item => <Link key={item.id} to={`/note/${item.id}`}><FileText size={14}/>{item.title}</Link>) : <p>Notes that link to this page will appear here.</p>}</section>
  </div>;
}
export function Editor() {
  const { id } = useParams(); const workspace = useWorkspace(state => state.workspace)!; const note = allItems(workspace).find(item => item.id === id);
  return note ? <NoteDocument key={note.id} note={note}/> : <Empty title="This note isn’t here" description="It may have been deleted or moved to another workspace." action={<Link className="button" to="/library">Back to notes</Link>}/>;
}
