import { Suspense, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { Search, ChevronLeft, ChevronRight, PanelLeft } from 'lucide-react';
import { Titlebar, WindowControls } from './Titlebar';
import { Sidebar } from './Sidebar';
import { WorkspaceDialogs } from './WorkspaceDialogs';
import { useWorkspace, openCapture } from '../lib/store';
import { DEFAULT_USER } from '../lib/model';
import { localDate } from '../lib/dates';
import { api, modKey } from '../lib/api';
import { dismissSplash, splashGone } from '../lib/splash';

const labels: Record<string, string> = { '/': 'Overview', '/notes': 'Shelter', '/library': 'All Notes', '/tasks': 'Tasks', '/getgood': 'Get Good', '/trackers': 'Trackers', '/connections': 'Connections', '/settings': 'Settings' };
const readCollapsed = () => { try { return localStorage.getItem('hora.sidebar.collapsed') === 'true'; } catch { return false; } };

/** Back/forward availability, derived from React Router's history index. */
function useHistoryButtons() {
  const location = useLocation(); const type = useNavigationType();
  const index = (window.history.state as { idx?: number } | null)?.idx ?? 0;
  // A push or replace discards the forward stack; going back or forward keeps the furthest entry reachable.
  const next = (furthest: number) => type === 'POP' ? Math.max(furthest, index) : index;
  const [tracked, setTracked] = useState(() => ({ key: location.key, furthest: index }));
  const furthest = tracked.key === location.key ? tracked.furthest : next(tracked.furthest);
  if (tracked.key !== location.key) setTracked({ key: location.key, furthest });
  return { canGoBack: index > 0, canGoForward: index < furthest };
}

export function AppShell() {
  const { pathname } = useLocation(); const navigate = useNavigate(); const workspace = useWorkspace(state => state.workspace);
  const loading = useWorkspace(state => state.loading); const error = useWorkspace(state => state.error); const refresh = useWorkspace(state => state.refresh);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const toolbar = useRef<HTMLElement>(null); const content = useRef<HTMLElement>(null);
  const { canGoBack, canGoForward } = useHistoryButtons();
  const toggleSidebar = () => setCollapsed(value => { try { localStorage.setItem('hora.sidebar.collapsed', String(!value)); } catch { /* Collapsing still works for this session. */ } return !value; });
  useEffect(() => { void refresh(); }, [refresh]);
  // Tray actions (desktop): the window is already shown by the main process.
  // The splash leaves once the workspace (or an error) is on screen.
  useEffect(() => { if (workspace || (!loading && error)) dismissSplash(); }, [workspace, loading, error]);
  useEffect(() => api.onCommand?.(command => void splashGone().then(() => {
    if (command === 'new-note') openCapture();
    else if (command === 'search') useWorkspace.setState({ searchOpen: true });
    else void useWorkspace.getState().act(client => client.dailyNote(localDate())).then(result => { if (result) navigate(`/note/${result.value}`); });
  })), [navigate]);
  // Files dropped outside a drop zone (a Shelter board or a note) do nothing, instead of the window opening them.
  useEffect(() => {
    const isFiles = (event: DragEvent) => !!event.dataTransfer && [...event.dataTransfer.types].includes('Files');
    const over = (event: DragEvent) => { if (!isFiles(event)) return; event.preventDefault(); event.dataTransfer!.dropEffect = 'none'; };
    const drop = (event: DragEvent) => { if (!isFiles(event)) return; event.preventDefault(); useWorkspace.getState().notify('Drop files onto a Shelter board, or into a note while writing.'); };
    window.addEventListener('dragover', over); window.addEventListener('drop', drop);
    return () => { window.removeEventListener('dragover', over); window.removeEventListener('drop', drop); };
  }, []);
  // <details> menus close like native ones: on an outside press, on Escape, and after choosing an item.
  useEffect(() => {
    const menus = () => document.querySelectorAll<HTMLDetailsElement>('details.board-menu[open], details.board-add[open]');
    const press = (event: PointerEvent) => { for (const menu of menus()) if (!menu.contains(event.target as Node)) menu.open = false; };
    const key = (event: KeyboardEvent) => { if (event.key !== 'Escape') return; for (const menu of menus()) { menu.open = false; menu.querySelector('summary')?.focus(); } };
    const choose = (event: MouseEvent) => { const item = (event.target as Element).closest('.menu-panel > button'); if (item) item.closest('details')?.removeAttribute('open'); };
    document.addEventListener('pointerdown', press); document.addEventListener('keydown', key); document.addEventListener('click', choose);
    return () => { document.removeEventListener('pointerdown', press); document.removeEventListener('keydown', key); document.removeEventListener('click', choose); };
  }, []);
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key === 'k') { event.preventDefault(); useWorkspace.setState({ searchOpen: !useWorkspace.getState().searchOpen }); }
      if (key === 'n' && !event.shiftKey) { event.preventDefault(); openCapture(); }
      if (event.key === ',') { event.preventDefault(); navigate('/settings'); }
      if (event.key === '\\') { event.preventDefault(); toggleSidebar(); }
      if (event.key === '[') { event.preventDefault(); navigate(-1); }
      if (event.key === ']') { event.preventDefault(); navigate(1); }
      if (event.shiftKey && key === 'd') { event.preventDefault(); void useWorkspace.getState().act(client => client.dailyNote(localDate())).then(result => { if (result) navigate(`/note/${result.value}`); }); }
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
  // Each page starts at the top, and the toolbar regains its transparent state.
  useEffect(() => { content.current?.scrollTo({ top: 0 }); if (toolbar.current) toolbar.current.dataset.scrolled = 'false'; }, [pathname]);
  if (!workspace) return <div className="app loading-app"><Titlebar/><div className="loading-screen">{loading ? <span className="spinner" aria-hidden="true"/> : null}<div className="brand-loading">hora<span>.</span></div><p>{loading ? 'Opening your workspace…' : error || 'Could not open workspace.'}</p>{!loading && <button className="button" onClick={() => void refresh()}>Try Again</button>}</div></div>;
  const title = labels[pathname] || 'Note';
  return <div className={`app ${collapsed ? 'sidebar-collapsed' : ''}`}><Sidebar collapsed={collapsed}/>
    <div className="main-shell">
      <header ref={toolbar} className="topbar" data-scrolled="false">
        <div className="toolbar-leading">
          <button className="toolbar-button" aria-label={collapsed ? 'Show sidebar' : 'Hide sidebar'} title={`${collapsed ? 'Show' : 'Hide'} sidebar (${modKey} \\)`} onClick={toggleSidebar}><PanelLeft size={18} strokeWidth={1.75}/></button>
          <div className="toolbar-history"><button className="toolbar-button" aria-label="Back" title="Back" disabled={!canGoBack} onClick={() => navigate(-1)}><ChevronLeft size={20} strokeWidth={2}/></button><button className="toolbar-button" aria-label="Forward" title="Forward" disabled={!canGoForward} onClick={() => navigate(1)}><ChevronRight size={20} strokeWidth={2}/></button></div>
          <h2 className="toolbar-title">{title}</h2>
        </div>
        <div className="topbar-actions">
          <button aria-label="Search workspace" className="search-trigger" onClick={() => useWorkspace.setState({ searchOpen: true })}><Search size={14} strokeWidth={2.2}/><span>Search</span><kbd>{modKey} K</kbd></button>
          <button className="user-avatar" aria-label="Profile settings" title="Profile & settings" onClick={() => navigate('/settings')}>{workspace.user.name?.[0]?.toUpperCase() || 'H'}</button>
          <WindowControls/>
        </div>
      </header>
      <main ref={content} className="main-content" id="main-content" onScroll={event => { const scrolled = String(event.currentTarget.scrollTop > 4); if (toolbar.current && toolbar.current.dataset.scrolled !== scrolled) toolbar.current.dataset.scrolled = scrolled; }}>
        {error && <div className="error-banner" role="alert"><span>{error}</span><button onClick={() => void refresh()}>Retry</button></div>}
        <Suspense fallback={<div className="route-loading"><span className="spinner" aria-hidden="true"/></div>}><Outlet/></Suspense>
      </main>
    </div><WorkspaceDialogs/></div>;
}
