import type { DesktopAPI } from '../lib/model';
declare global {
  interface Window {
    electronAPI?: DesktopAPI;
    /** The launch splash (public/splash.js): ready() starts its exit; gone resolves once it has been removed. */
    horaSplash?: { ready(): void; gone: Promise<void> };
  }
  /** Injected by Vite from package.json. */
  const __APP_VERSION__: string;
}
