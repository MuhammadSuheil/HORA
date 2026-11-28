import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { motion } from 'framer-motion';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search, GripVertical, MoreHorizontal, Pin, ArrowUpRight, FileText, Folder, FolderInput, ChevronDown, ChevronRight, Check, Image, X, Pencil, LayoutGrid, Download, Files } from 'lucide-react';
import { droppedFiles, hasFiles, importFiles, openLinkedFile, pickedFiles, useFileStatus, type FileStatus } from '../lib/files';
import { FileGlyph } from '../components/FileGlyph';
import { useWorkspace, openCapture, openBoardForm } from '../lib/store';
import { allItems, assetIndex, excerpt, fileExtension, formatBytes, isImageSource, noteCover, type Board, type Item } from '../lib/model';
import { boardSpan, reorder } from '../lib/layout';
import { Empty, PageHeader } from '../components/ui';
import { contextMenu, openContextMenu, openMenuBelow, type MenuItem } from '../lib/menu';
import { boardMenu, itemMenu } from '../lib/actions';
import { cardSpring, enterFrom, enterTo, exitTo, exitTransition, EXIT_MS } from '../lib/motion';

function BoardItem({ item, board, depth = 0, files, covers }: { item: Item; board: Board; depth?: number; files: Map<string, FileStatus>; covers: Map<string, string> }) {
  const [open, setOpen] = useState(true); const navigate = useNavigate(); const act = useWorkspace(state => state.act);
  const menu = contextMenu(() => itemMenu(item, navigate, { inShelter: true }), item.title);
  if (item.type === 'folder') return <div className="board-folder"><div className="board-folder-title" {...menu}><button onClick={() => setOpen(value => !value)} aria-expanded={open}>{open ? <ChevronDown size={13}/> : <ChevronRight size={13}/>}<Folder size={14}/><span>{item.title}</span></button><button className="icon-button" aria-label={`Add to ${item.title}`} onClick={() => openCapture('note', board.id, item.id)}><Plus size={13}/></button><button className="icon-button" aria-label={`Edit ${item.title}`} onClick={() => navigate(`/note/${item.id}`)}><Pencil size={12}/></button></div>{open && depth < 30 && <div className="folder-children">{board.items.filter(child => child.parentId === item.id).map(child => <BoardItem key={child.id} item={child} board={board} depth={depth + 1} files={files} covers={covers}/>)}{!board.items.some(child => child.parentId === item.id) && <span className="folder-empty">Nothing here yet.</span>}</div>}</div>;
  if (item.type === 'todo') return <div className={`board-task ${item.isDone ? 'done' : ''}`} {...menu}><button className={`task-check ${item.isDone ? 'checked' : ''}`} aria-label={`${item.isDone ? 'Reopen' : 'Complete'} ${item.title}`} onClick={() => void act(client => client.saveNote({ id: item.id, isDone: !item.isDone }))}><Check size={12}/></button><button className="board-task-title" onClick={() => navigate(`/tasks?item=${item.id}`)}>{item.title}</button>{item.priority !== 'None' && <i className={`priority-dot ${item.priority.toLowerCase()}`} title={item.priority}/>}</div>;
  if (item.type === 'file') {
    const status = files.get(item.id); const missing = status?.exists === false;
    const detail = missing ? 'Missing · moved or deleted' : [fileExtension(item.title).toUpperCase() || 'File', status && status.size ? formatBytes(status.size) : ''].filter(Boolean).join(' · ');
    return <button className={`board-file ${missing ? 'missing' : ''}`} {...menu} title={`${item.content}\nDouble-click to open`} aria-label={`${item.title}, linked file. Press Enter or double-click to open.`} onDoubleClick={() => openLinkedFile(item)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); openLinkedFile(item); } }}><span className="board-file-icon"><FileGlyph name={item.title}/></span><span className="board-file-text"><strong>{item.title}</strong><small>{detail}</small></span></button>;
  }
  if (item.type === 'attachment') return <button className="board-image" {...menu} onClick={() => navigate(`/note/${item.id}`)}>{isImageSource(item.content) ? <img src={item.content} alt={item.title} loading="lazy" decoding="async"/> : <Image size={22}/>}<span>{item.title}</span></button>;
  return <button className="board-note" {...menu} onClick={() => navigate(`/note/${item.id}`)}><FileText size={15}/><div><strong>{item.title}</strong>{item.content && <p>{excerpt(item.content, 90)}</p>}{item.tags.length > 0 && <span className="board-tags">{item.tags.slice(0, 2).map(tag => <small key={tag}>#{tag}</small>)}</span>}</div>{covers.has(item.id) ? <img className="board-note-cover" src={covers.get(item.id)} alt="" loading="lazy" decoding="async"/> : <ArrowUpRight size={13} className="row-arrow"/>}</button>;
}
export function Notes() {
  const workspace = useWorkspace(state => state.workspace)!; const act = useWorkspace(state => state.act); const confirm = useWorkspace(state => state.confirm); const navigate = useNavigate();
  const [search, setSearch] = useState(''); const [params, setParams] = useSearchParams(); const focusId = params.get('board');
  const [columns, setColumns] = useState(6); const gridRef = useRef<HTMLDivElement>(null);
  const [sizes, setSizes] = useState<Record<string, { cols: number; rows: number }>>({}); const [dragging, setDragging] = useState<string | null>(null);
  /** While dragging, the order shown on screen; persisted on drop, discarded on cancel. */
  const [preview, setPreview] = useState<string[] | null>(null);
  /** Boards present when the page opened appear instantly; boards created later animate in. */
  const [initialIds] = useState(() => new Set(workspace.boards.map(board => board.id)));
  /** A board being deleted plays its exit before it is removed. */
  const [leaving, setLeaving] = useState<string | null>(null);
  const deleteBoard = async (board: Board) => {
    if (!await confirm('Delete this board?', `“${board.title}” and everything inside it will be deleted. A safety backup is saved before deletion.`)) return;
    setLeaving(board.id); await new Promise(resolve => setTimeout(resolve, EXIT_MS));
    const result = await act(client => client.deleteBoard(board.id), 'Board deleted'); if (!result) setLeaving(null);
  };
  const dragState = useRef({ dropped: false, lastSwap: 0, crossGroup: false, x: 0, y: 0 });
  const resize = useRef<{ id: string; x: number; y: number; cols: number; rows: number; unit: number } | null>(null);
  useEffect(() => { const grid = gridRef.current; if (!grid) return; const observer = new ResizeObserver(([entry]) => setColumns(entry.contentRect.width >= 900 ? 6 : entry.contentRect.width >= 580 ? 4 : 2)); observer.observe(grid); return () => observer.disconnect(); }, []);
  const sorted = [...workspace.boards].sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || a.orderIndex - b.orderIndex);
  const byId = new Map(sorted.map(board => [board.id, board]));
  const ordered = preview && preview.length === sorted.length && preview.every(id => byId.has(id)) ? preview.map(id => byId.get(id)!) : sorted;
  const filtered = ordered.filter(board => (!focusId || board.id === focusId) && `${board.title} ${board.items.map(item => item.type === 'attachment' ? item.title : `${item.title} ${item.content}`).join(' ')}`.toLowerCase().includes(search.toLowerCase()));
  const canDrag = !search && !focusId;
  /** Files dragged in from outside: which board (or the open grid) would receive them. */
  const [fileTarget, setFileTarget] = useState<string | null>(null);
  const files = useFileStatus(allItems(workspace));
  /** Each note's first image, shown as a small cover on its row. */
  const covers = new Map<string, string>(); { const everything = allItems(workspace); const assets = assetIndex(everything); for (const item of everything) { const cover = noteCover(item, assets); if (cover) covers.set(item.id, cover); } }
  const fileInput = useRef<HTMLInputElement>(null); const folderInput = useRef<HTMLInputElement>(null);
  useEffect(() => { const reset = () => setFileTarget(null); window.addEventListener('drop', reset); window.addEventListener('dragend', reset); return () => { window.removeEventListener('drop', reset); window.removeEventListener('dragend', reset); }; }, []);
  const dropFiles = (event: DragEvent, boardId?: string) => {
    event.preventDefault(); event.stopPropagation(); setFileTarget(null);
    const dropped = droppedFiles(event.dataTransfer); void dropped.files.then(list => importFiles(list, { boardId, folder: dropped.folder }));
  };
  const overFiles = (event: DragEvent, target: string) => {
    if (!hasFiles(event.dataTransfer)) return false;
    event.preventDefault(); event.stopPropagation(); event.dataTransfer.dropEffect = 'copy'; if (fileTarget !== target) setFileTarget(target); return true;
  };
  const leaveFiles = (event: DragEvent, target: string) => { if (fileTarget === target && !event.currentTarget.contains(event.relatedTarget as Node | null)) setFileTarget(null); };
  /** One menu for a board, from a right-click anywhere on its card or from its "…" button. */
  const menuFor = (board: Board, span: { cols: number; rows: number }): MenuItem[] => boardMenu(board, navigate, { onDelete: deleteBoard, focused: !!focusId, extra: focusId ? [] : [
    { heading: 'Card Size' },
    ...([['Compact', 2, 2], ['Wide', 4, 3], ['Tall', 2, 4], ['Large', 6, 4]] as const).map(([label, cols, rows]) => ({ label, checked: span.cols === Math.min(cols, columns) && span.rows === rows, onSelect: () => void persistSize(board.id, Math.min(cols, columns), rows) })),
  ] });
  const persistSize = async (id: string, cols: number, rows: number) => {
    await act(client => client.saveBoard({ id, width: cols * 160, height: rows * 100 }));
    setSizes(current => { const next = { ...current }; delete next[id]; return next; });
  };
  const startResize = (event: ReactPointerEvent<HTMLButtonElement>, board: Board) => {
    event.preventDefault(); const span = sizes[board.id] || boardSpan(board, columns);
    resize.current = { id: board.id, x: event.clientX, y: event.clientY, ...span, unit: ((gridRef.current?.clientWidth || 900) + 16) / columns };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const start = resize.current; if (!start) return;
    setSizes(current => ({ ...current, [start.id]: { cols: Math.max(2, Math.min(columns, start.cols + Math.round((event.clientX - start.x) / start.unit))), rows: Math.max(2, Math.min(6, start.rows + Math.round((event.clientY - start.y) / 112))) } }));
  };
  const endResize = () => { const start = resize.current; if (!start) return; const size = sizes[start.id] || start; resize.current = null; void persistSize(start.id, size.cols, size.rows); };
  const cancelResize = () => { const start = resize.current; resize.current = null; if (start) setSizes(current => { const next = { ...current }; delete next[start.id]; return next; }); };
  /**
   * Cards make room live as a board is dragged over them. After a swap, cards slide under a still pointer, so another
   * swap needs both a short cooldown and real pointer movement; otherwise neighbours would flip back and forth.
   */
  const dragOverBoard = (target: Board, now: number, x: number, y: number) => {
    if (!dragging || target.id === dragging) return;
    const source = byId.get(dragging); if (!source) return;
    if (source.isPinned !== target.isPinned) { dragState.current.crossGroup = true; return; }
    const state = dragState.current;
    if (now - state.lastSwap < 280 || (state.lastSwap && Math.hypot(x - state.x, y - state.y) < 24)) return;
    const current = ordered.map(board => board.id); const next = reorder(current.map(id => ({ id })), dragging, target.id).map(entry => entry.id);
    if (next.join() !== current.join()) { Object.assign(state, { lastSwap: now, x, y }); setPreview(next); }
  };
  const commitOrder = async () => {
    const ids = preview; const crossGroup = dragState.current.crossGroup;
    dragState.current = { dropped: true, lastSwap: 0, crossGroup: false, x: 0, y: 0 }; setDragging(null);
    if (!ids || ids.join() === sorted.map(board => board.id).join()) {
      setPreview(null);
      if (crossGroup) useWorkspace.getState().notify('Pinned boards stay together. Unpin a board to move it to another group.');
      return;
    }
    await act(client => client.reorderBoards(ids)); setPreview(null);
  };
  return <div className="page shelter-page"><PageHeader eyebrow="YOUR COLLECTIONS" title={focusId ? workspace.boards.find(board => board.id === focusId)?.title || 'Board' : 'Shelter'} description={focusId ? 'Everything in this collection, with room to work.' : 'A home for your projects, notes, and unfinished ideas.'} actions={<>{focusId && <button className="button secondary" onClick={() => setParams({})}><X size={15}/>All boards</button>}<button className="button secondary" aria-haspopup="menu" onClick={event => openMenuBelow(event.currentTarget, [{ heading: 'Import into Shelter' }, { label: 'Markdown, Images, or Files…', icon: Files, onSelect: () => fileInput.current?.click() }, { label: 'Folder or Obsidian Vault…', icon: FolderInput, onSelect: () => folderInput.current?.click() }], 'Import', { end: true })}><Download size={15}/>Import</button><button className="button" onClick={() => openBoardForm('new')}><Plus size={16}/>New board</button></>}/>
    <div className="shelter-toolbar"><div className="input-with-icon"><Search size={16}/><input aria-label="Search boards and content" placeholder="Find a board or something inside…" value={search} onChange={event => setSearch(event.target.value)}/></div><span><LayoutGrid size={15}/>{filtered.length} boards</span><small>{search ? 'Clear search to rearrange boards' : focusId ? 'Focused view' : 'Drag to arrange · drop files or a vault to import'}</small></div>
    <input ref={fileInput} type="file" multiple hidden aria-label="Import files" onChange={event => { const list = pickedFiles(event.target.files); event.target.value = ''; void importFiles(list, { boardId: focusId || undefined }); }}/>
    <input ref={folderInput} type="file" hidden aria-label="Import a folder" {...{ webkitdirectory: '', directory: '' }} onChange={event => { const list = pickedFiles(event.target.files); event.target.value = ''; void importFiles(list, { folder: true }); }}/>
    {fileTarget === 'grid' && <div className="shelter-drop-hint" role="status">Drop to import · folders become boards, loose files go to Inbox</div>}
    <div ref={gridRef} className={`bento-grid ${focusId ? 'focused' : ''} ${fileTarget === 'grid' ? 'file-drop' : ''}`} style={{ '--columns': columns } as CSSProperties} onDragOver={event => { if (overFiles(event, 'grid')) return; if (canDrag && dragging) event.preventDefault(); }} onDragLeave={event => leaveFiles(event, 'grid')} onDrop={event => { if (hasFiles(event.dataTransfer)) { dropFiles(event); return; } if (!dragging) return; event.preventDefault(); void commitOrder(); }} onContextMenu={event => { if (event.target === event.currentTarget) openContextMenu(event, [{ label: 'New Board…', icon: Plus, onSelect: () => openBoardForm('new') }], 'Shelter'); }}>
      {filtered.map(board => { const span = sizes[board.id] || boardSpan(board, columns); const roots = board.items.filter(item => !item.parentId || !board.items.some(parent => parent.id === item.parentId)); return <motion.article layout="position" initial={initialIds.has(board.id) ? false : enterFrom} animate={leaving === board.id ? { ...exitTo, transition: exitTransition } : enterTo} transition={cardSpring} key={board.id} className={`bento-card ${dragging && dragging !== board.id && preview ? 'make-room' : ''} ${dragging === board.id ? 'dragging' : ''} ${fileTarget === board.id ? 'file-drop-target' : ''}`} style={{ '--board-color': board.color, gridColumn: `span ${focusId ? columns : span.cols}`, gridRow: `span ${focusId ? 6 : span.rows}` } as CSSProperties} onContextMenu={event => openContextMenu(event, menuFor(board, span), board.title)} onDragOver={event => { if (overFiles(event, board.id)) return; if (canDrag && dragging) { event.preventDefault(); dragOverBoard(board, event.timeStamp, event.clientX, event.clientY); } }} onDragLeave={event => leaveFiles(event, board.id)} onDrop={event => { if (hasFiles(event.dataTransfer)) dropFiles(event, board.id); }} data-drop-label={`Drop to add to ${board.title}`}>
        <header className="bento-header"><button className="drag-handle" draggable={canDrag} aria-label={`Drag ${board.title}`} title="Drag board" disabled={!canDrag} onDragStart={event => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', board.id); dragState.current = { dropped: false, lastSwap: 0, crossGroup: false, x: 0, y: 0 }; setDragging(board.id); }} onDragEnd={() => { if (!dragState.current.dropped) setPreview(null); dragState.current.dropped = false; setDragging(null); }}><GripVertical size={17}/></button><span className="board-icon"><Folder size={17}/></span><h2>{board.title}</h2>{board.isPinned && <Pin size={13}/>}<button className="icon-button board-more" aria-label={`Options for ${board.title}`} aria-haspopup="menu" onClick={event => openMenuBelow(event.currentTarget, menuFor(board, span), board.title, { end: true })}><MoreHorizontal size={19}/></button></header>
        <div className="bento-content">{roots.map(item => <BoardItem key={item.id} item={item} board={board} files={files} covers={covers}/>)}{!roots.length && <div className="empty-board"><div className="board-orbit"><FileText size={23}/></div><strong>A little space for {board.title.toLowerCase()}.</strong><span>Add a note, a task, or an image.</span><button className="text-link" onClick={() => openCapture('note', board.id)}>Add your first note<ArrowUpRight size={13}/></button></div>}</div>
        <footer className="bento-footer"><details className="board-add"><summary><Plus size={14}/>Add to board</summary><div className="menu-panel">{(['note', 'todo', 'folder', 'attachment'] as const).map(type => <button key={type} onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); openCapture(type, board.id); }}>{type === 'todo' ? 'Task' : type === 'attachment' ? 'Image' : type === 'folder' ? 'Folder' : 'Note'}</button>)}</div></details><span>{board.items.length} items</span><button className="icon-button" onClick={() => setParams(focusId ? {} : { board: board.id })} aria-label={focusId ? 'Close focused board' : `Focus ${board.title}`}><ArrowUpRight size={14}/></button></footer>
        {!focusId && <button className="resize-handle" aria-label={`Resize ${board.title}; use arrow keys or drag`} onPointerDown={event => startResize(event, board)} onPointerMove={moveResize} onPointerUp={endResize} onPointerCancel={cancelResize} onLostPointerCapture={() => { if (resize.current) cancelResize(); }} onKeyDown={event => { if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return; event.preventDefault(); void persistSize(board.id, Math.max(2, Math.min(columns, span.cols + (event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0))), Math.max(2, Math.min(6, span.rows + (event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0)))); }}><svg width="10" height="10" viewBox="0 0 10 10"><path d="M2 8L8 2M6 8L8 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg></button>}
      </motion.article>; })}
      {!focusId && !search && <motion.button layout="position" transition={cardSpring} className="new-board-tile" style={{ gridColumn: 'span 2', gridRow: 'span 2' }} onClick={() => openBoardForm('new')}><span><Plus size={26} strokeWidth={1.8}/></span><strong>Make some room</strong><small>Create a new board</small></motion.button>}
    </div>{!filtered.length && (search || focusId) && <Empty title="No boards found" description="Try another search or return to all boards." action={<button className="button secondary" onClick={() => { setSearch(''); setParams({}); }}>Show all boards</button>}/>}
  </div>;
}

