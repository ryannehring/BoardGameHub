import { createContext, useContext, useLayoutEffect, useRef, type KeyboardEventHandler, type ReactNode } from 'react';

/** Lets a forced choice step aside so the player can look at the island first. */
export const DialogPeekContext = createContext<(() => void) | null>(null);

interface TableDialogProps {
  children: ReactNode;
  label?: string;
  labelledBy?: string;
  className?: string;
  maxWidth?: number;
  onDismiss?: () => void;
  onKeyDown?: KeyboardEventHandler<HTMLDialogElement>;
}

export function TableDialog({ children, label, labelledBy, className = 'modal-card si-choice-dialog', maxWidth, onDismiss, onKeyDown }: TableDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const onPeek = useContext(DialogPeekContext);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement;
    const restoreFocus = opener instanceof HTMLElement && opener.matches(':focus-visible');
    dialog.showModal();
    return () => {
      dialog.close();
      if (restoreFocus && opener instanceof HTMLElement && opener.isConnected && !opener.matches(':disabled')) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);
  return <dialog ref={ref} className={className} aria-label={label} aria-labelledby={labelledBy} style={{ maxWidth }}
    onKeyDown={event => {
      onKeyDown?.(event);
      if (!onPeek || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.key.toLowerCase() !== 'p') return;
      if ((event.target as HTMLElement).closest('input, textarea, select')) return;
      event.preventDefault();
      event.stopPropagation();
      onPeek();
    }}
    onCancel={event => { event.preventDefault(); onDismiss?.(); }}
    onClick={event => {
      if (!onDismiss || event.target !== event.currentTarget) return;
      const { top, bottom, left, right } = event.currentTarget.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onDismiss();
    }}>
    {children}
    {onPeek && <button type="button" className="si-ph-peek" onClick={onPeek}>Peek Board <kbd className="si-kbd">P</kbd></button>}
  </dialog>;
}
