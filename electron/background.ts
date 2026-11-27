import { app, Menu, Tray, nativeImage } from 'electron';
import path from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import type { AppCommand } from '../src/lib/model';

/** Desktop-only preferences, kept beside the window state rather than in the workspace database. */
export interface Preferences { closeToTray: boolean; openAtLogin: boolean; trayHintShown: boolean }
const DEFAULTS: Preferences = { closeToTray: true, openAtLogin: false, trayHintShown: false };
const preferencesPath = () => path.join(app.getPath('userData'), 'preferences.json');

export function loadPreferences(): Preferences {
  try {
    const raw = JSON.parse(readFileSync(preferencesPath(), 'utf8')) as Record<string, unknown>;
    return {
      closeToTray: typeof raw.closeToTray === 'boolean' ? raw.closeToTray : DEFAULTS.closeToTray,
      openAtLogin: raw.openAtLogin === true,
      trayHintShown: raw.trayHintShown === true,
    };
  } catch { return { ...DEFAULTS }; }
}
export function savePreferences(preferences: Preferences) {
  try { writeFileSync(preferencesPath(), JSON.stringify(preferences)); } catch { /* Preferences are a convenience; never block the app. */ }
}

/** Login items only make sense for an installed build; development runs would register electron.exe. */
export const loginItemSupported = () => app.isPackaged && (process.platform === 'win32' || process.platform === 'darwin');
export function applyLoginItem(openAtLogin: boolean) {
  if (loginItemSupported()) app.setLoginItemSettings({ openAtLogin, args: ['--hidden'] });
}

/** Sharp tray icons at every common Windows display scale. */
function trayIcon(file: string) {
  const source = nativeImage.createFromPath(file);
  if (source.isEmpty()) return source;
  const icon = nativeImage.createEmpty();
  for (const [scaleFactor, size] of [[1, 16], [1.25, 20], [1.5, 24], [2, 32]] as const) {
    icon.addRepresentation({ scaleFactor, width: size, height: size, buffer: source.resize({ width: size, height: size, quality: 'best' }).toPNG() });
  }
  return icon;
}

export function createTray({ iconPath, open, command, quit }: { iconPath: string; open(): void; command(name: AppCommand): void; quit(): void }) {
  const tray = new Tray(trayIcon(iconPath));
  tray.setToolTip('HORA');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open HORA', click: open },
    { type: 'separator' },
    { label: 'New Note', click: () => command('new-note') },
    { label: 'Today’s Page', click: () => command('daily') },
    { label: 'Search…', click: () => command('search') },
    { type: 'separator' },
    { label: 'Quit HORA', click: quit },
  ]));
  // Windows and Linux open on a single click; macOS shows the menu, as menu-bar extras do.
  if (process.platform !== 'darwin') tray.on('click', open);
  return tray;
}
