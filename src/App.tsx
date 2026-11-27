import { lazy, Suspense } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
const Dashboard = lazy(() => import('./pages/Dashboard').then(module => ({ default: module.Dashboard })));
const Notes = lazy(() => import('./pages/Notes').then(module => ({ default: module.Notes })));
const Library = lazy(() => import('./pages/Library').then(module => ({ default: module.Library })));
const Editor = lazy(() => import('./pages/Editor').then(module => ({ default: module.Editor })));
const Tasks = lazy(() => import('./pages/Tasks').then(module => ({ default: module.Tasks })));
const GetGood = lazy(() => import('./pages/GetGood').then(module => ({ default: module.GetGood })));
const Trackers = lazy(() => import('./pages/Trackers').then(module => ({ default: module.Trackers })));
const Connections = lazy(() => import('./pages/Connections').then(module => ({ default: module.Connections })));
const Settings = lazy(() => import('./pages/Settings').then(module => ({ default: module.Settings })));
export function App() {
  return <HashRouter><Suspense fallback={<div className="loading-screen">Opening workspace…</div>}><Routes>
    <Route path="/" element={<AppShell/>}><Route index element={<Dashboard/>}/><Route path="notes" element={<Notes/>}/><Route path="library" element={<Library/>}/><Route path="note/:id" element={<Editor/>}/><Route path="tasks" element={<Tasks/>}/><Route path="getgood" element={<GetGood/>}/><Route path="trackers" element={<Trackers/>}/><Route path="connections" element={<Connections/>}/><Route path="settings" element={<Settings/>}/><Route path="*" element={<div className="empty-state"><h1>Page not found</h1><a href="#/">Return home</a></div>}/></Route>
  </Routes></Suspense></HashRouter>;
}
export default App;

