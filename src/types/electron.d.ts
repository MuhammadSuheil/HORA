import type { DesktopAPI } from '../lib/model';
declare global { interface Window { electronAPI?: DesktopAPI } }
