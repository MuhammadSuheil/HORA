import { NavLink, Link, useNavigate } from 'react-router-dom';
import { House, PanelsTopLeft, BookOpen, CircleCheck, ChartNoAxesCombined, Waypoints, Settings2, Plus, PanelLeftClose, CalendarDays, ChevronDown, ArrowUpRight, Star } from 'lucide-react';
import { useWorkspace, openCapture } from '../lib/store';
import { allItems } from '../lib/model';
import { localDate } from '../lib/dates';
import { isDesktop } from '../lib/api';
const navigation = [
  { path: '/', label: 'Overview', icon: House },
  { path: '/notes', label: 'Shelter', icon: PanelsTopLeft },
  { path: '/library', label: 'All notes', icon: BookOpen },
  { path: '/tasks', label: 'Tasks', icon: CircleCheck },
  { path: '/getgood', label: 'Get Good', icon: ChartNoAxesCombined },
  { path: '/connections', label: 'Connections', icon: Waypoints },
];
export function Sidebar({ collapsed, toggle }: { collapsed: boolean; toggle(): void }) {
  const workspace = useWorkspace(state => state.workspace)!; const act = useWorkspace(state => state.act); const navigate = useNavigate();
  const favorites = allItems(workspace).filter(item => item.isPinned && item.type === 'note').slice(0, 4);
  return <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
    <Link className="brand" to="/" aria-label="HORA overview"><img src="./EMBLEM_WHITE.png" alt=""/><span>hora<span className="brand-dot">.</span></span></Link>
    <button className="workspace-switch" onClick={() => navigate('/settings')} title="Workspace settings"><span className="workspace-avatar">{workspace.user.name?.[0]?.toUpperCase() || 'H'}</span><span><strong>{workspace.user.name ? `${workspace.user.name}’s space` : 'My workspace'}</strong><small>Personal workspace</small></span><ChevronDown size={15}/></button>
    <div className="sidebar-section-label">WORKSPACE</div>
    <nav>{navigation.map(({ path, label, icon: Icon }) => <NavLink key={path} end={path === '/'} to={path} title={label} aria-label={label} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={18} strokeWidth={1.6}/><span>{label}</span>{path === '/tasks' && <small>{allItems(workspace).filter(item => item.type === 'todo' && !item.isDone).length}</small>}</NavLink>)}</nav>
    <div className="sidebar-divider"/>
    <button className="nav-link daily-nav" onClick={async () => { const result = await act(client => client.dailyNote(localDate())); if (result) navigate(`/note/${result.value}`); }} title="Open today’s note"><CalendarDays size={18}/><span>Daily note</span><ArrowUpRight size={13}/></button>
    {!collapsed && <><div className="sidebar-section-label spaced">COLLECTIONS<button aria-label="Open Shelter" onClick={() => navigate('/notes')}><Plus size={14}/></button></div><div className="collection-nav">{workspace.boards.slice(0, 4).map(board => <Link key={board.id} to={`/notes?board=${board.id}`}><i style={{ background: board.color }}/><span>{board.title}</span><small>{board.items.length}</small></Link>)}{!workspace.boards.length && <span className="sidebar-hint">Your boards will appear here.</span>}</div>
    {favorites.length > 0 && <><div className="sidebar-section-label spaced">FAVORITES</div>{favorites.map(item => <Link className="favorite-link" key={item.id} to={`/note/${item.id}`}><Star size={13}/><span>{item.title}</span></Link>)}</>}</>}
    <div className="sidebar-bottom"><button className="sidebar-capture" onClick={() => openCapture()} title="New note"><Plus size={17}/><span>New note</span><kbd>Ctrl N</kbd></button><NavLink to="/settings" className="nav-link" title="Settings"><Settings2 size={18}/><span>Settings</span></NavLink><div className="local-status"><i/><span>{isDesktop ? 'Saved on this computer' : 'Browser workspace'}</span><button onClick={toggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}><PanelLeftClose size={16}/></button></div></div>
  </aside>;
}

