import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Search, Folder, CalendarDays, CircleCheck, CornerDownLeft, Check, X, Plus, Settings2, ListChecks, Paperclip } from 'lucide-react';
import { BoardForm } from './BoardForm';
import { ContextMenuHost } from './ContextMenu';
import { Modal } from './ui';
import { useWorkspace } from '../lib/store';
import { allItems, type ItemType } from '../lib/model';
import { localDate } from '../lib/dates';
import { modKey } from '../lib/api';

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
  return <Modal title={type === 'todo' ? 'New Task' : type === 'folder' ? 'New Folder' : type === 'attachment' ? 'Add an Image' : 'New Note'} onClose={close}>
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
  const boardOf = (id: string) => workspace.boards.find(board => board.id === id);
  const results = query.trim() ? allItems(workspace).filter(item => item.type !== 'attachment' && `${item.title} ${item.content} ${item.tags.join(' ')}`.toLowerCase().includes(query.toLowerCase())).slice(0, 12).map(item => ({ id: item.id, title: item.title, detail: `${item.type === 'todo' ? 'Task' : item.type === 'folder' ? 'Folder' : item.type === 'file' ? 'Linked file' : 'Note'} · ${boardOf(item.boardId)?.title || ''}`, color: boardOf(item.boardId)?.color, icon: item.type === 'todo' ? CircleCheck : item.type === 'folder' ? Folder : item.type === 'file' ? Paperclip : FileText, action: () => go(item.type === 'todo' ? `/tasks?item=${item.id}` : item.type === 'folder' ? `/notes?board=${item.boardId}` : `/note/${item.id}`) })) : [
    { id: 'daily', title: 'Open Today’s Page', detail: localDate(), color: '#ff9500', icon: CalendarDays, action: async () => { const result = await act(client => client.dailyNote(localDate())); if (result) go(`/note/${result.value}`); } },
    { id: 'new', title: 'Create a Note', detail: `${modKey} N`, color: '#007aff', icon: Plus, action: () => { close(); useWorkspace.setState({ capture: { type: 'note' } }); } },
    { id: 'shelter', title: 'Go to Shelter', detail: 'Boards & collections', color: '#5856d6', icon: Folder, action: () => go('/notes') },
    { id: 'trackers', title: 'Go to Trackers', detail: workspace.trackers.length ? workspace.trackers.slice(0, 3).map(tracker => tracker.title).join(', ') : 'Prayers, applications, anything', color: '#34c759', icon: ListChecks, action: () => go('/trackers') },
    { id: 'settings', title: 'Open Settings', detail: `${modKey} ,`, color: '#8e8e93', icon: Settings2, action: () => go('/settings') },
  ];
  return <Modal title="Search your workspace" wide variant="spotlight" onClose={close}>
    <div className="command-input"><Search size={22} strokeWidth={2}/><input autoFocus placeholder="Search HORA" value={query} onChange={event => { setQuery(event.target.value); setIndex(0); }} onKeyDown={event => {
      if (event.key === 'ArrowDown') { event.preventDefault(); setIndex(value => Math.min(results.length - 1, value + 1)); }
      if (event.key === 'ArrowUp') { event.preventDefault(); setIndex(value => Math.max(0, value - 1)); }
      if (event.key === 'Enter' && results[index]) { event.preventDefault(); void results[index].action(); }
    }} aria-label="Search workspace" aria-controls="search-results" aria-activedescendant={results[index] ? `result-${results[index].id}` : undefined}/></div>
    <div id="search-results" className="command-results" role="listbox" aria-label="Search results">{results.map((result, i) => <button id={`result-${result.id}`} key={result.id} role="option" aria-selected={i === index} className={`command-result ${i === index ? 'selected' : ''}`} onMouseEnter={() => setIndex(i)} onClick={() => void result.action()}><span className="result-icon" style={{ color: result.color || 'var(--accent)' }}><result.icon size={18} strokeWidth={2}/></span><span><strong>{result.title}</strong><small>{result.detail}</small></span><CornerDownLeft size={14} className="result-enter"/></button>)}{!results.length && <p className="search-empty">No Results<span>Try a shorter phrase or a tag.</span></p>}</div>
    <footer className="command-footer"><span>{query.trim() ? `${results.length} ${results.length === 1 ? 'result' : 'results'}` : 'Suggestions'}</span><span><kbd>↑</kbd><kbd>↓</kbd> Browse</span><span><kbd>↵</kbd> Open</span><span><kbd>esc</kbd> Close</span></footer>
  </Modal>;
}
export function WorkspaceDialogs() {
  const capture = useWorkspace(state => state.capture); const searchOpen = useWorkspace(state => state.searchOpen);
  const confirmation = useWorkspace(state => state.confirmation); const toasts = useWorkspace(state => state.toasts); const boardForm = useWorkspace(state => state.boardForm);
  const finish = (value: boolean) => { confirmation?.resolve(value); useWorkspace.setState({ confirmation: null }); };
  return <>{capture && <Capture {...capture}/>} {searchOpen && <CommandSearch/>}
    {boardForm && <BoardForm key={boardForm === 'new' ? 'new' : boardForm.id} board={boardForm === 'new' ? null : boardForm} onClose={() => useWorkspace.setState({ boardForm: null })}/>}
    <ContextMenuHost/>
    {confirmation && <Modal title={confirmation.title} variant="alert" onClose={() => finish(false)}><div className="alert-body"><p>{confirmation.message}</p><div className="alert-buttons"><button autoFocus className="button secondary" onClick={() => finish(false)}>Cancel</button><button className="button danger" onClick={() => finish(true)}>Continue</button></div></div></Modal>}
    <div className="toast-stack" aria-live="polite">{toasts.map(toast => <div key={toast.id} className={`toast ${toast.error ? 'error' : ''}`} role={toast.error ? 'alert' : 'status'}><span className="toast-icon">{toast.error ? <X size={15} strokeWidth={2.6}/> : <Check size={15} strokeWidth={2.6}/>}</span><span>{toast.message}</span><button className="toast-dismiss" onClick={() => useWorkspace.setState({ toasts: useWorkspace.getState().toasts.filter(entry => entry.id !== toast.id) })} aria-label="Dismiss notification"><X size={12} strokeWidth={2.4}/></button></div>)}</div>
  </>;
}
