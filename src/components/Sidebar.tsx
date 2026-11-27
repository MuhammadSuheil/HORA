import { NavLink, Link, useNavigate } from 'react-router-dom';
import { House, PanelsTopLeft, BookOpen, CircleCheck, ChartNoAxesCombined, ListChecks, Waypoints, Settings2, Plus, CalendarDays, ChevronRight, Star, Folder, SquarePen } from 'lucide-react';
import { contextMenu } from '../lib/menu';
import { boardMenu, itemMenu } from '../lib/actions';
import { useWorkspace, openCapture, openBoardForm } from '../lib/store';
import { allItems } from '../lib/model';
import { localDate } from '../lib/dates';
import { isDesktop, modKey } from '../lib/api';

const navigation = [
  { path: '/', label: 'Overview', icon: House },
  { path: '/notes', label: 'Shelter', icon: PanelsTopLeft },
  { path: '/library', label: 'All Notes', icon: BookOpen },
  { path: '/tasks', label: 'Tasks', icon: CircleCheck },
  { path: '/getgood', label: 'Get Good', icon: ChartNoAxesCombined },
  { path: '/trackers', label: 'Trackers', icon: ListChecks },
  { path: '/connections', label: 'Connections', icon: Waypoints },
];

export function Sidebar({ collapsed }: { collapsed: boolean }) {
  const workspace = useWorkspace(state => state.workspace)!; const act = useWorkspace(state => state.act); const navigate = useNavigate();
  const items = allItems(workspace);
  const favorites = items.filter(item => item.isPinned && item.type === 'note').slice(0, 5);
  const openTasks = items.filter(item => item.type === 'todo' && !item.isDone).length;
  const initial = workspace.user.name?.[0]?.toUpperCase() || 'H';
  return <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
    <div className="sidebar-titlebar"><Link className="brand" to="/" aria-label="HORA overview"><img className="logo-light" src="./EMBLEM_BLACK.png" alt=""/><img className="logo-dark" src="./EMBLEM_WHITE.png" alt=""/><span>hora<span className="brand-dot">.</span></span></Link></div>
    <button className="workspace-switch" onClick={() => navigate('/settings')} title="Workspace settings"><span className="workspace-avatar">{initial}</span><span><strong>{workspace.user.name ? `${workspace.user.name}’s Space` : 'My Workspace'}</strong><small>Personal workspace</small></span><ChevronRight size={14}/></button>
    <div className="sidebar-scroll">
      <div className="sidebar-section-label">Workspace</div>
      <nav>{navigation.map(({ path, label, icon: Icon }) => <NavLink key={path} end={path === '/'} to={path} title={label} aria-label={label} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={17} strokeWidth={1.9}/><span>{label}</span>{path === '/tasks' && openTasks > 0 && <small>{openTasks}</small>}</NavLink>)}
        <button className="nav-link daily-nav" onClick={async () => { const result = await act(client => client.dailyNote(localDate())); if (result) navigate(`/note/${result.value}`); }} title="Open today’s note"><CalendarDays size={17} strokeWidth={1.9}/><span>Today’s Page</span></button>
      </nav>
      {!collapsed && <>
        <div className="sidebar-section-label spaced">Collections<button aria-label="New board" title="New board" onClick={() => openBoardForm('new')}><Plus size={14} strokeWidth={2.2}/></button></div>
        <div className="collection-nav">{workspace.boards.slice(0, 6).map(board => <Link key={board.id} to={`/notes?board=${board.id}`} {...contextMenu(() => boardMenu(board, navigate), board.title)}><i style={{ color: board.color }}><Folder size={16} strokeWidth={2} fill="currentColor" fillOpacity={.18}/></i><span>{board.title}</span><small>{board.items.length}</small></Link>)}{!workspace.boards.length && <span className="sidebar-hint">Your boards will appear here.</span>}</div>
        {favorites.length > 0 && <><div className="sidebar-section-label spaced">Favorites</div><div className="collection-nav">{favorites.map(item => <Link className="favorite-link" key={item.id} to={`/note/${item.id}`} {...contextMenu(() => itemMenu(item, navigate), item.title)}><Star size={14} fill="currentColor"/><span>{item.title}</span></Link>)}</div></>}
      </>}
    </div>
    <div className="sidebar-bottom">
      <button className="sidebar-capture" onClick={() => openCapture()} title={`New note (${modKey} N)`}><SquarePen size={16} strokeWidth={1.9}/><span>New Note</span><kbd>{modKey} N</kbd></button>
      <NavLink to="/settings" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} title="Settings" aria-label="Settings"><Settings2 size={17} strokeWidth={1.9}/><span>Settings</span></NavLink>
      <div className="local-status"><i/><span>{isDesktop ? 'Saved on this computer' : 'Saved in this browser'}</span></div>
    </div>
  </aside>;
}
