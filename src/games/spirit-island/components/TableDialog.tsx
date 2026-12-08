import { useLayoutEffect, useRef, type KeyboardEventHandler, type ReactNode } from 'react';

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
    onKeyDown={onKeyDown}
    onCancel={event => { event.preventDefault(); onDismiss?.(); }}
    onClick={event => {
      if (!onDismiss || event.target !== event.currentTarget) return;
      const { top, bottom, left, right } = event.currentTarget.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onDismiss();
    }}>
    {children}
  </dialog>;
}
