import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronRight, Inbox } from 'lucide-react';
import { Link } from 'react-router-dom';

/** A sheet-style dialog. The spotlight variant hides its title visually; the alert variant centers it like a system alert. */
export function Modal({ title, children, onClose, wide = false, variant = 'sheet', className = '' }: { title: string; children: ReactNode; onClose(): void; wide?: boolean; variant?: 'sheet' | 'spotlight' | 'alert'; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null); const id = useId();
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close(); }, []);
  return createPortal(<dialog ref={ref} className={`modal ${wide ? 'wide' : ''} ${variant} ${className}`} aria-labelledby={id} onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) { const bounds = ref.current!.getBoundingClientRect(); if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose(); } }}>
    {variant === 'spotlight' ? <h2 id={id} className="sr-only">{title}</h2> : variant === 'alert' ? <h2 id={id} className="alert-title">{title}</h2> : <header className="modal-header"><h2 id={id}>{title}</h2><button className="close-button" aria-label="Close dialog" onClick={onClose}><X size={14} strokeWidth={2.6}/></button></header>}
    {children}
  </dialog>, document.body);
}
export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return <header className="page-header"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{actions && <div className="page-actions">{actions}</div>}</header>;
}
export function Empty({ title, description, action, icon }: { title: string; description?: string; action?: ReactNode; icon?: ReactNode }) {
  return <div className="empty-state"><div className="empty-symbol">{icon || <Inbox size={26} strokeWidth={1.6}/>}</div><h3>{title}</h3>{description && <p>{description}</p>}{action}</div>;
}
export function PanelHeading({ title, detail, to }: { title: string; detail?: string; to?: string }) {
  return <div className="panel-heading"><div><h2>{title}</h2>{detail && <p>{detail}</p>}</div>{to && <Link className="panel-link" to={to} aria-label={`Open ${title}`}>Show All<ChevronRight size={14} strokeWidth={2.2}/></Link>}</div>;
}
