import { Minus, Square, X } from 'lucide-react';
import { api, isDesktop } from '../lib/api';

/**
 * Compact window controls for Windows and Linux: bare thin glyphs, no shape behind them.
 * macOS shows its native traffic lights instead, and the browser workspace has none.
 */
export function WindowControls() {
  if (!isDesktop || api.platform === 'darwin') return null;
  return <div className="window-controls" role="group" aria-label="Window">
    <button aria-label="Minimize window" title="Minimize" onClick={() => api.minimize()}><Minus size={15} strokeWidth={1.6}/></button>
    <button aria-label="Maximize or restore window" title="Maximize" onClick={() => api.maximize()}><Square size={11.5} strokeWidth={1.7}/></button>
    <button className="close-window" aria-label="Close window" title="Close" onClick={() => api.close()}><X size={16} strokeWidth={1.6}/></button>
  </div>;
}

/** A draggable strip for screens shown before the workspace shell exists. */
export function Titlebar() {
  return <div className="titlebar"><WindowControls/></div>;
}
