import { useState, type FormEvent } from 'react';
import { Check } from 'lucide-react';
import { useWorkspace } from '../lib/store';
import { BOARD_COLORS, type Board } from '../lib/model';
import { Modal } from './ui';

/** Create or edit a board; opened from any page through openBoardForm. */
export function BoardForm({ board, onClose }: { board: Board | null; onClose(): void }) {
  const [title, setTitle] = useState(board?.title || ''); const [color, setColor] = useState(board?.color || BOARD_COLORS[0]); const [busy, setBusy] = useState(false); const act = useWorkspace(state => state.act);
  const submit = async (event: FormEvent) => { event.preventDefault(); setBusy(true); const result = await act(client => client.saveBoard({ id: board?.id, title, color }), board ? 'Board updated' : 'Board created'); setBusy(false); if (result) onClose(); };
  return <Modal title={board ? 'Edit Board' : 'A New Collection'} onClose={onClose}><form className="form-stack" onSubmit={submit}><label>Board name<input autoFocus required maxLength={500} value={title} onChange={event => setTitle(event.target.value)} placeholder="Reading, work, things to make…"/></label><fieldset className="color-picker"><legend>Color</legend>{BOARD_COLORS.map(value => <button type="button" aria-label={`Select ${value}`} aria-pressed={color === value} style={{ background: value }} className={color === value ? 'selected' : ''} key={value} onClick={() => setColor(value)}>{color === value && <Check size={17}/>}</button>)}<label className="custom-color">Custom<input type="color" value={color} onChange={event => setColor(event.target.value)}/></label></fieldset><div className="form-footer"><button type="button" className="button secondary" onClick={onClose}>Cancel</button><button className="button" disabled={busy}>{busy ? 'Saving…' : board ? 'Save board' : 'Create board'}</button></div></form></Modal>;
}
