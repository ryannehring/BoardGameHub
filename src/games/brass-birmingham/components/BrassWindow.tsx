import React, { useEffect, useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { DialogPeekContext, TableDialog } from '../../../hub/TableDialog';
import { isTypingInInput } from '../../../hub/useTabletopPreferences';

interface BrassWindowProps {
  title: string;
  text?: React.ReactNode;
  /** Leave it out for a choice that has to be made. */
  onClose?: () => void;
  /** The choice is about the map: the window can step aside for a look at it. */
  peek?: boolean;
  wide?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/** Every window of the game: a title, something to scroll, and what to do about it always in sight. */
export const BrassWindow: React.FC<BrassWindowProps> = ({ title, text, onClose, peek = false, wide = false, footer, children }) => {
  const [peeking, setPeeking] = useState(false);
  useEffect(() => {
    if (!peeking) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || (e.key !== 'Escape' && e.key.toLowerCase() !== 'p')) return;
      e.preventDefault();
      e.stopPropagation();
      setPeeking(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [peeking]);

  if (peeking) {
    return (
      <div className="bb-peek-bar">
        <button type="button" onClick={() => setPeeking(false)}><ArrowLeft size={18} aria-hidden="true" /> <span>Return to Choice<small>{title}</small></span> <kbd>P</kbd></button>
      </div>
    );
  }
  return (
    <DialogPeekContext.Provider value={peek ? () => setPeeking(true) : null}>
      <TableDialog label={title} onDismiss={onClose} className="bb-window" maxWidth={wide ? 860 : 560} peekButtonClassName="bb-window-peek" peekKbdClassName="bb-window-key">
        <h2>{title}</h2>
        {onClose && <button type="button" className="bb-window-close" onClick={onClose} aria-label={`Close: ${title}`}><X size={22} /></button>}
        <div className="bb-window-body">
          {text && <p className="bb-window-text">{text}</p>}
          {children}
        </div>
        {footer && <footer>{footer}</footer>}
      </TableDialog>
    </DialogPeekContext.Provider>
  );
};

/** What will happen, and what it costs. While it cannot happen yet, it says why. */
export const Go: React.FC<{ label: string; note?: string; why?: string | null; onGo: () => void }> = ({ label, note, why = null, onGo }) => (
  <button type="button" className="bb-go" aria-disabled={why !== null || undefined} onClick={() => { if (why === null) onGo(); }}>
    <b>{label}</b>
    {(why ?? note) && <small>{why ?? note}</small>}
  </button>
);

export const Back: React.FC<{ label?: string; onBack: () => void }> = ({ label = 'Back', onBack }) => (
  <button type="button" className="bb-back" onClick={onBack}><ArrowLeft size={18} aria-hidden="true" /> {label}</button>
);

interface OptionProps {
  picture?: React.ReactNode;
  title: string;
  /** At the right end, such as the price. */
  side?: string;
  text?: React.ReactNode;
  chosen?: boolean;
  /** Why it is not possible. */
  why?: string | null;
  onPick: () => void;
  /** More to read or to choose, once it is chosen. */
  children?: React.ReactNode;
}

export const Option: React.FC<OptionProps> = ({ picture, title, side, text, chosen, why = null, onPick, children }) => (
  <div className="bb-option" data-chosen={chosen || undefined} data-off={why !== null || undefined}>
    <button type="button" aria-pressed={chosen} aria-disabled={why !== null || undefined} onClick={() => { if (why === null) onPick(); }}>
      {picture}
      <span>
        <b>{title}{side && <strong>{side}</strong>}</b>
        {(why ?? text) && <small>{why ?? text}</small>}
      </span>
    </button>
    {children}
  </div>
);

/** A small choice inside of another one: which space, whose coal. */
export function Chips<T extends string | number>({ label, options, value, onPick }: { label: string; options: readonly { id: T; label: string }[]; value: T; onPick: (id: T) => void }) {
  return (
    <div className="bb-chips-row" role="group" aria-label={label}>
      <span>{label}</span>
      {options.map(({ id, label: name }) => <button key={id} type="button" aria-pressed={id === value} onClick={() => onPick(id)}>{name}</button>)}
    </div>
  );
}
