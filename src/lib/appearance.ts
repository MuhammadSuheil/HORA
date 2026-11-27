/** Window-level appearance flags, set on <html> before the first paint so the glass layers render correctly. */
const REDUCE_TRANSPARENCY_KEY = 'hora.reduceTransparency';

export function readReduceTransparency(): boolean {
  try { return localStorage.getItem(REDUCE_TRANSPARENCY_KEY) === 'true'; } catch { return false; }
}

export function setReduceTransparency(value: boolean) {
  try { localStorage.setItem(REDUCE_TRANSPARENCY_KEY, String(value)); } catch { /* Still applies for this session. */ }
  document.documentElement.dataset.transparency = value ? 'reduced' : 'full';
}

export function initAppearance() {
  const root = document.documentElement;
  // "web" means the browser workspace; desktop platforms reserve room for their native window controls.
  root.dataset.platform = window.electronAPI?.platform || 'web';
  // With a system material the page background stays clear so the blurred desktop shows through.
  root.dataset.material = String(!!window.electronAPI?.material);
  root.dataset.transparency = readReduceTransparency() ? 'reduced' : 'full';
}
