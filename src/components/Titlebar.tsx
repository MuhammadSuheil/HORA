import { Minus, Square, X } from 'lucide-react';
import { api, isDesktop } from '../lib/api';
export function Titlebar() {
  return <div className="titlebar"><span className="titlebar-wordmark">HORA <span>/ personal workspace</span></span><div className="window-controls">{isDesktop && <><button aria-label="Minimize window" onClick={() => api.minimize()}><Minus size={13}/></button><button aria-label="Maximize or restore window" onClick={() => api.maximize()}><Square size={11}/></button><button className="close-window" aria-label="Close window" onClick={() => api.close()}><X size={14}/></button></>}</div></div>;
}

