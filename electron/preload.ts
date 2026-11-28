// Sandboxed Electron preloads use CommonJS even when the application uses ESM.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { contextBridge, ipcRenderer, webUtils } = require('electron');
import type { AppCommand, DesktopAPI } from '../src/lib/model';
const COMMANDS: readonly AppCommand[] = ['new-note', 'daily', 'search'];
const isCommand = (value: unknown): value is AppCommand => COMMANDS.includes(value as AppCommand);
const api: DesktopAPI = {
  // Sandboxed preloads still receive process.platform; the renderer uses it to pick native or custom window controls.
  platform: process.platform,
  // Set by the main process when the window has a translucent system material behind it.
  material: process.argv.includes('--hora-material'),
  minimize: () => ipcRenderer.send('window:minimize'), maximize: () => ipcRenderer.send('window:maximize'), close: () => ipcRenderer.send('window:close'),
  getWorkspace: () => ipcRenderer.invoke('workspace:get'),
  saveBoard: data => ipcRenderer.invoke('board:save', data), deleteBoard: id => ipcRenderer.invoke('board:delete', id), reorderBoards: ids => ipcRenderer.invoke('board:reorder', ids),
  saveNote: data => ipcRenderer.invoke('note:save', data), deleteNote: id => ipcRenderer.invoke('note:delete', id), dailyNote: date => ipcRenderer.invoke('note:daily', date),
  saveProtocol: data => ipcRenderer.invoke('protocol:save', data), deleteProtocol: id => ipcRenderer.invoke('protocol:delete', id), setLog: data => ipcRenderer.invoke('protocol:log', data),
  saveTracker: data => ipcRenderer.invoke('tracker:save', data), deleteTracker: id => ipcRenderer.invoke('tracker:delete', id),
  saveTrackerEntry: data => ipcRenderer.invoke('tracker:entry', data), deleteTrackerEntry: id => ipcRenderer.invoke('tracker:entry:delete', id),
  saveUser: data => ipcRenderer.invoke('user:save', data), exportBackup: () => ipcRenderer.invoke('data:export'), importBackup: () => ipcRenderer.invoke('data:import'),
  dataLocation: () => ipcRenderer.invoke('data:location'), openExternal: url => ipcRenderer.invoke('external:open', url),
  openFile: id => ipcRenderer.invoke('file:open', id), revealFile: id => ipcRenderer.invoke('file:reveal', id), fileInfo: ids => ipcRenderer.invoke('file:info', ids),
  // Electron no longer exposes File.path; this is the supported way to learn where a dropped file lives.
  pathForFile: file => { try { return webUtils.getPathForFile(file); } catch { return ''; } },
  getPreferences: () => ipcRenderer.invoke('app:preferences'), setPreferences: data => ipcRenderer.invoke('app:preferences:set', data),
  onCommand: listener => {
    const handler = (_event: unknown, command: unknown) => { if (isCommand(command)) listener(command); };
    ipcRenderer.on('app:command', handler);
    // Registering also collects a command the tray queued while this window was being created.
    void ipcRenderer.invoke('app:ready').then((command: unknown) => { if (isCommand(command)) listener(command); });
    return () => { ipcRenderer.removeListener('app:command', handler); };
  },
};
contextBridge.exposeInMainWorld('electronAPI', api);
