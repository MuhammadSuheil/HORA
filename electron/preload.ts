// Sandboxed Electron preloads use CommonJS even when the application uses ESM.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { contextBridge, ipcRenderer } = require('electron');
import type { DesktopAPI } from '../src/lib/model';
const api: DesktopAPI = {
  minimize: () => ipcRenderer.send('window:minimize'), maximize: () => ipcRenderer.send('window:maximize'), close: () => ipcRenderer.send('window:close'),
  getWorkspace: () => ipcRenderer.invoke('workspace:get'),
  saveBoard: data => ipcRenderer.invoke('board:save', data), deleteBoard: id => ipcRenderer.invoke('board:delete', id), reorderBoards: ids => ipcRenderer.invoke('board:reorder', ids),
  saveNote: data => ipcRenderer.invoke('note:save', data), deleteNote: id => ipcRenderer.invoke('note:delete', id), dailyNote: date => ipcRenderer.invoke('note:daily', date),
  saveProtocol: data => ipcRenderer.invoke('protocol:save', data), deleteProtocol: id => ipcRenderer.invoke('protocol:delete', id), setLog: data => ipcRenderer.invoke('protocol:log', data),
  saveUser: data => ipcRenderer.invoke('user:save', data), exportBackup: () => ipcRenderer.invoke('data:export'), importBackup: () => ipcRenderer.invoke('data:import'),
  dataLocation: () => ipcRenderer.invoke('data:location'), openExternal: url => ipcRenderer.invoke('external:open', url),
};
contextBridge.exposeInMainWorld('electronAPI', api);
