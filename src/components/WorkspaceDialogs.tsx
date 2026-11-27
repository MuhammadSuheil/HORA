import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Search, Folder, CalendarDays, CheckSquare, ArrowUpRight, Check, AlertCircle } from 'lucide-react';
import { Modal } from './ui';
import { useWorkspace } from '../lib/store';
import { allItems, type ItemType } from '../lib/model';
import { localDate } from '../lib/dates';

const templates = {
  blank: '',
  meeting: '## Context\n\n\n## Notes\n\n- \n\n## Next steps\n\n- [ ] \n',
  project: '## The goal\n\n\n## Milestones\n\n- [ ] \n\n## Resources\n\n\n## Working notes\n\n',
  reading: '## Source\n\n\n## The idea\n\n\n## My take\n\n\n## Related notes\n\n',
};
function Capture({ type, boardId, parentId }: { type: ItemType; boardId?: string; parentId?: string }) {
  const workspace = useWorkspace(state => state.workspace)!; const act = useWorkspace(state => state.act); const navigate = useNavigate();
  const [title, setTitle] = useState(''); const [board, setBoard] = useState(boardId || workspace.boards[0]?.id || '');
  const [template, setTemplate] = useState<keyof typeof templates>('blank'); const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null); const [deadline, setDeadline] = useState('');
  const close = () => { if (!busy) useWorkspace.setState({ capture: null }); };
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    const result = await act(async client => {
      const target = board || await client.saveBoard({ title: 'Inbox', color: '#477869' });
      let content = templates[template];
      if (type === 'attachment') {
        if (!file) throw new Error('Choose an image.');
        if (file.size > 10 * 1024 * 1024) throw new Error('Use an image smaller than 10 MB.');
        content = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file); });
      }
      return client.saveNote({ boardId: target, parentId: board === boardId ? parentId || null : null, title: title.trim() || file?.name || 'Untitled', type, content, deadline: deadline ? new Date(deadline).toISOString() : null });
    }, type === 'todo' ? 'Task added' : undefined);
    setBusy(false);
    if (result) { useWorkspace.setState({ capture: null }); if (type === 'note' || type === 'attachment') navigate(`/note/${result.value}`); }
  };
  return <Modal title={type === 'todo' ? 'Add a task' : type === 'folder' ? 'New folder' : type === 'attachment' ? 'Add an image' : 'New note'} onClose={close}>
    <form className="form-stack" onSubmit={submit}>
      <label>Title<input autoFocus required={type !== 'attachment'} placeholder={type === 'todo' ? 'What needs doing?' : 'Give it a name'} value={title} onChange={event => setTitle(event.target.value)} maxLength={500}/></label>
      <label>Board<select value={board} onChange={event => setBoard(event.target.value)}>{!workspace.boards.length && <option value="">Create an Inbox board</option>}{workspace.boards.map(entry => <option key={entry.id} value={entry.id}>{entry.title}</option>)}</select></label>
      {type === 'note' && <label>Start with<select value={template} onChange={event => setTemplate(event.target.value as keyof typeof templates)}><option value="blank">A blank page</option><option value="meeting">Meeting notes</option><option value="project">Project outline</option><option value="reading">Reading notes</option></select></label>}
      {type === 'todo' && <label>Due date <span className="muted">(optional)</span><input type="datetime-local" value={deadline} onChange={event => setDeadline(event.target.value)}/></label>}
      {type === 'attachment' && <label>Image<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" required onChange={event => setFile(event.target.files?.[0] || null)}/><small>PNG, JPEG, WebP or GIF. Up to 10 MB.</small></label>}
      <div className="form-footer"><button type="button" className="button secondary" onClick={close} disabled={busy}>Cancel</button><button className="button" disabled={busy}>{busy ? 'Creating…' : 'Create'}</button></div>
    </form>
  </Modal>;
}
function CommandSearch() {
  const [query, setQuery] = useState(''); const [index, setIndex] = useState(0); const navigate = useNavigate();
  const workspace = useWorkspace(state => state.workspace)!; const act = useWorkspace(state => state.act);
  const close = () => useWorkspace.setState({ searchOpen: false });
  const go = (path: string) => { close(); navigate(path); };
  const results = query.trim() ? allItems(workspace).filter(item => item.type !== 'attachment' && `${item.title} ${item.content} ${item.tags.join(' ')}`.toLowerCase().includes(query.toLowerCase())).slice(0, 12).map(item => ({ id: item.id, title: item.title, detail: workspace.boards.find(board => board.id === item.boardId)?.title || '', icon: item.type === 'todo' ? CheckSquare : FileText, action: () => go(item.type === 'todo' ? `/tasks?item=${item.id}` : item.type === 'folder' ? `/notes?board=${item.boardId}` : `/note/${item.id}`) })) : [
    { id: 'daily', title: 'Open today’s daily note', detail: localDate(), icon: CalendarDays, action: async () => { const result = await act(client => client.dailyNote(localDate())); if (result) go(`/note/${result.value}`); } },
    { id: 'new', title: 'Create a note', detail: 'Ctrl N', icon: FileText, action: () => { close(); useWorkspace.setState({ capture: { type: 'note' } }); } },
    { id: 'shelter', title: 'Go to Shelter', detail: 'Boards & collections', icon: Folder, action: () => go('/notes') },
  ];
  return <Modal title="Search your workspace" wide onClose={close}>
    <div className="command-input"><Search size={20}/><input autoFocus placeholder="Search titles, writing, tasks, or tags…" value={query} onChange={event => { setQuery(event.target.value); setIndex(0); }} onKeyDown={event => {
      if (event.key === 'ArrowDown') { event.preventDefault(); setIndex(value => Math.min(results.length - 1, value + 1)); }
      if (event.key === 'ArrowUp') { event.preventDefault(); setIndex(value => Math.max(0, value - 1)); }
      if (event.key === 'Enter' && results[index]) { event.preventDefault(); void results[index].action(); }
    }} aria-label="Search workspace" aria-controls="search-results" aria-activedescendant={results[index] ? `result-${results[index].id}` : undefined}/></div>
    <div id="search-results" className="command-results" role="listbox" aria-label="Search results">{results.map((result, i) => <button id={`result-${result.id}`} key={result.id} role="option" aria-selected={i === index} className={`command-result ${i === index ? 'selected' : ''}`} onMouseEnter={() => setIndex(i)} onClick={() => void result.action()}><result.icon size={18}/><span><strong>{result.title}</strong><small>{result.detail}</small></span><ArrowUpRight size={16}/></button>)}{!results.length && <p className="search-empty">No matches. Try a shorter phrase or a tag.</p>}</div>
    <footer className="command-footer"><span>↑ ↓ to browse</span><span>Enter to open</span><span>Esc to close</span></footer>
  </Modal>;
}
export function WorkspaceDialogs() {
  const capture = useWorkspace(state => state.capture); const searchOpen = useWorkspace(state => state.searchOpen);
  const confirmation = useWorkspace(state => state.confirmation); const toasts = useWorkspace(state => state.toasts);
  const finish = (value: boolean) => { confirmation?.resolve(value); useWorkspace.setState({ confirmation: null }); };
  return <>{capture && <Capture {...capture}/>} {searchOpen && <CommandSearch/>}
    {confirmation && <Modal title={confirmation.title} onClose={() => finish(false)}><div className="form-stack"><p>{confirmation.message}</p><div className="form-footer"><button autoFocus className="button secondary" onClick={() => finish(false)}>Cancel</button><button className="button danger" onClick={() => finish(true)}>Continue</button></div></div></Modal>}
    <div className="toast-stack" aria-live="polite">{toasts.map(toast => <div key={toast.id} className={`toast ${toast.error ? 'error' : ''}`} role={toast.error ? 'alert' : 'status'}>{toast.error ? <AlertCircle size={18}/> : <Check size={18}/>}<span>{toast.message}</span><button className="icon-button" onClick={() => useWorkspace.setState({ toasts: toasts.filter(entry => entry.id !== toast.id) })} aria-label="Dismiss notification">×</button></div>)}</div>
  </>;
}
