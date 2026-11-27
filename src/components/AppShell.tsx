import { Suspense, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Search, Plus, ChevronRight, CalendarDays, CircleHelp } from 'lucide-react';
import { Titlebar } from './Titlebar';
import { Sidebar } from './Sidebar';
import { WorkspaceDialogs } from './WorkspaceDialogs';
import { useWorkspace, openCapture } from '../lib/store';
import { DEFAULT_USER } from '../lib/model';
import { localDate } from '../lib/dates';
const labels: Record<string, string> = { '/': 'Overview', '/notes': 'Shelter', '/library': 'All notes', '/tasks': 'Tasks', '/getgood': 'Get Good', '/connections': 'Connections', '/settings': 'Settings' };
export function AppShell() {
  const { pathname } = useLocation(); const navigate = useNavigate(); const workspace = useWorkspace(state => state.workspace);
  const loading = useWorkspace(state => state.loading); const error = useWorkspace(state => state.error); const refresh = useWorkspace(state => state.refresh);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('hora.sidebar.collapsed') === 'true');
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() === 'k') { event.preventDefault(); useWorkspace.setState({ searchOpen: !useWorkspace.getState().searchOpen }); }
      if (event.key.toLowerCase() === 'n') { event.preventDefault(); openCapture(); }
      if (event.key === ',') { event.preventDefault(); navigate('/settings'); }
      if (event.shiftKey && event.key.toLowerCase() === 'd') { event.preventDefault(); void useWorkspace.getState().act(client => client.dailyNote(localDate())).then(result => { if (result) navigate(`/note/${result.value}`); }); }
    };
    window.addEventListener('keydown', listener); return () => window.removeEventListener('keydown', listener);
  }, [navigate]);
  useEffect(() => {
    const theme = workspace?.user.theme || 'light'; const media = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => { document.documentElement.dataset.theme = theme === 'system' ? media.matches ? 'dark' : 'light' : theme; };
    apply(); document.documentElement.style.setProperty('--accent', workspace?.user.accent || DEFAULT_USER.accent);
    media.addEventListener('change', apply); return () => media.removeEventListener('change', apply);
  }, [workspace?.user.theme, workspace?.user.accent]);
  useEffect(() => {
    let today = localDate();
    const id = setInterval(() => { if (localDate() !== today) { today = localDate(); void refresh(); } }, 30000);
    return () => clearInterval(id);
  }, [refresh]);
  if (!workspace) return <><Titlebar/><div className="loading-screen"><div className="brand-loading">hora.</div><p>{loading ? 'Opening your workspace…' : error || 'Could not open workspace.'}</p>{!loading && <button className="button" onClick={() => void refresh()}>Try again</button>}</div></>;
  return <div className="app"><Titlebar/><div className="app-body"><Sidebar collapsed={collapsed} toggle={() => setCollapsed(value => { localStorage.setItem('hora.sidebar.collapsed', String(!value)); return !value; })}/>
    <div className="main-shell"><header className="topbar"><div className="breadcrumb"><span>Workspace</span><ChevronRight size={13}/><strong>{labels[pathname] || 'Note'}</strong></div><div className="topbar-actions"><button aria-label="Search workspace" className="search-trigger" onClick={() => useWorkspace.setState({ searchOpen: true })}><Search size={16}/><span>Search anything</span><kbd>Ctrl K</kbd></button><button className="icon-button" title="Keyboard shortcuts in Settings" aria-label="Keyboard shortcuts" onClick={() => navigate('/settings')}><CircleHelp size={18}/></button><button className="user-avatar" aria-label="Profile settings" onClick={() => navigate('/settings')}>{workspace.user.name?.[0]?.toUpperCase() || 'H'}</button></div></header>
    {error && <div className="error-banner" role="alert">{error}<button onClick={() => void refresh()}>Retry</button></div>}
    <main className="main-content" id="main-content"><Suspense fallback={<div className="route-loading muted">Opening page...</div>}><Outlet/></Suspense></main><footer className="app-footer"><span><i/>All yours. All local.</span><button onClick={async () => { const result = await useWorkspace.getState().act(client => client.dailyNote(localDate())); if (result) navigate(`/note/${result.value}`); }}><CalendarDays size={12}/>Today’s page</button><button onClick={() => openCapture()}><Plus size={12}/>Quick capture</button></footer>
    </div></div><WorkspaceDialogs/></div>;
}

