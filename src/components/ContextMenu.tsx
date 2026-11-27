import { useEffect, useLayoutEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';
import { closeMenu as close, useMenu } from '../lib/menu';

/** Renders the open context menu (see lib/menu) as a glass panel at the pointer. */

export function ContextMenuHost() {
  const menu = useMenu(state => state.menu); const ref = useRef<HTMLDivElement>(null);
  // Keep the whole menu on screen: flip left or up when it would overflow the window.
  useLayoutEffect(() => {
    const element = ref.current; if (!element || !menu) return;
    const { width, height } = element.getBoundingClientRect(); const margin = 8;
    const start = menu.alignEnd ? menu.x - width : menu.x;
    const left = Math.max(margin, start + width + margin > innerWidth ? menu.alignEnd ? innerWidth - width - margin : menu.x - width : start);
    const top = menu.y + height + margin > innerHeight ? Math.max(margin, Math.min(menu.y - height, innerHeight - height - margin)) : menu.y;
    element.style.left = `${left}px`; element.style.top = `${top}px`; element.style.transformOrigin = `${left + width / 2 < menu.x ? 'right' : 'left'} ${top < menu.y ? 'bottom' : 'top'}`;
    // Keyboard users land on the first item; a pointer opening only focuses the menu, so nothing looks pre-selected.
    if (menu.keyboard) element.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
    else element.focus({ preventScroll: true });
  }, [menu]);
  // Close like a native menu: on a press elsewhere, scrolling, resizing, or leaving the window.
  useEffect(() => {
    if (!menu) return;
    const press = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) close(); };
    const dismiss = () => close();
    // A scroll that brought the clicked element into view is delivered a frame after the click; only later scrolls close.
    const opened = performance.now(); const scroll = (event: Event) => { if (performance.now() - opened > 200 && !ref.current?.contains(event.target as Node)) close(); };
    document.addEventListener('pointerdown', press, true); document.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', dismiss); window.addEventListener('blur', dismiss);
    return () => { document.removeEventListener('pointerdown', press, true); document.removeEventListener('scroll', scroll, true); window.removeEventListener('resize', dismiss); window.removeEventListener('blur', dismiss); };
  }, [menu]);
  if (!menu) return null;
  const keys = (event: ReactKeyboardEvent) => {
    const buttons = [...ref.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]; const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const move = (next: number) => { event.preventDefault(); buttons[(next + buttons.length) % buttons.length]?.focus(); };
    if (event.key === 'Escape') { event.preventDefault(); close(true); }
    else if (event.key === 'ArrowDown') move(index + 1);
    else if (event.key === 'ArrowUp') move(index < 0 ? buttons.length - 1 : index - 1);
    else if (event.key === 'Home') move(0);
    else if (event.key === 'End') move(buttons.length - 1);
    else if (event.key === 'Tab') { event.preventDefault(); close(true); }
  };
  return createPortal(<div ref={ref} className="menu-panel context-menu" role="menu" tabIndex={-1} aria-label={menu.label} style={{ left: menu.x, top: menu.y }} onKeyDown={keys} onContextMenu={event => event.preventDefault()}>
    {menu.items.map((item, index) => item === 'separator' ? <hr key={index} role="separator"/>
      : 'heading' in item ? <div key={index} className="menu-heading" role="presentation">{item.heading}</div>
      : <button key={index} role={item.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={item.checked} className={item.danger ? 'danger-text' : ''} disabled={item.disabled} onClick={() => { close(true); item.onSelect(); }}>
        {item.swatch ? <i className="menu-swatch" style={{ background: item.swatch }}/> : item.icon ? <item.icon size={14}/> : <i className="menu-icon-space"/>}
        <span>{item.label}</span>{item.checked && <Check size={14} className="menu-check"/>}
      </button>)}
  </div>, document.body);
}
