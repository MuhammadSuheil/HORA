import type { MouseEvent as ReactMouseEvent } from 'react';
import { create } from 'zustand';
import type { LucideIcon } from 'lucide-react';

/** One row of a menu: an action, a section heading, or a separator. */
export type MenuItem =
  | { label: string; icon?: LucideIcon; swatch?: string; checked?: boolean; danger?: boolean; disabled?: boolean; onSelect(): void }
  | { heading: string }
  | 'separator';

interface MenuState { menu: { x: number; y: number; alignEnd?: boolean; keyboard?: boolean; items: MenuItem[]; label: string; returnFocus: Element | null } | null }
export const useMenu = create<MenuState>(() => ({ menu: null }));
export const closeMenu = (restore = false) => {
  const menu = useMenu.getState().menu; useMenu.setState({ menu: null });
  if (restore && menu?.returnFocus instanceof HTMLElement) menu.returnFocus.focus();
};

/**
 * Opens a menu at the pointer for a right-click (or the keyboard's menu key, which reports no pointer position, so
 * the menu opens beside the focused element). The innermost handler wins: nested items stop the event from also
 * opening their card's menu.
 */
export function openContextMenu(event: ReactMouseEvent, items: MenuItem[], label = 'Options') {
  event.preventDefault(); event.stopPropagation();
  const keyboard = event.clientX === 0 && event.clientY === 0;
  const box = (event.currentTarget as Element).getBoundingClientRect();
  useMenu.setState({ menu: { x: keyboard ? box.left + 12 : event.clientX, y: keyboard ? box.top + Math.min(box.height, 28) : event.clientY, keyboard, items, label, returnFocus: document.activeElement } });
}
/** Opens the same menu below a button, for pickers and "more" buttons; `end` lines it up with the button's right edge. */
export function openMenuBelow(element: Element, items: MenuItem[], label = 'Options', { end = false } = {}) {
  const box = element.getBoundingClientRect();
  useMenu.setState({ menu: { x: end ? box.right : box.left, y: box.bottom + 6, alignEnd: end, items, label, returnFocus: element } });
}
/** Spread onto any element to give it a right-click menu; items are built lazily when the menu opens. */
export const contextMenu = (items: () => MenuItem[], label?: string) => ({ onContextMenu: (event: ReactMouseEvent) => openContextMenu(event, items(), label) });
