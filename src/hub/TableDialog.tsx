import { createContext, useContext, useLayoutEffect, useRef, type CSSProperties, type KeyboardEventHandler, type ReactNode } from 'react';
import './modalPrimitives.css';

/** Lets a forced choice step aside so the player can inspect the board first. */
export const DialogPeekContext = createContext<(() => void) | null>(null);

export interface TableDialogProps {
  children: ReactNode;
  label?: string;
  labelledBy?: string;
  className?: string;
  style?: CSSProperties;
  maxWidth?: number;
  onDismiss?: () => void;
  onKeyDown?: KeyboardEventHandler<HTMLDialogElement>;
  peekButtonClassName?: string;
  peekKbdClassName?: string;
  peekLabel?: string;
}

/**
 * Shared native `<dialog>` shell for BoardGameHub:
 * provides top-layer stacking, focus trapping, inert background, `Esc` cancel,
 * optional `P` Peek Board shortcut, and focus restoration to the opener.
 */
export function TableDialog({
  children,
  label,
  labelledBy,
  className = 'bgh-dialog',
  style,
  maxWidth,
  onDismiss,
  onKeyDown,
  peekButtonClassName = 'bgh-dialog-peek',
  peekKbdClassName = 'bgh-dialog-kbd',
  peekLabel = 'Peek Board',
}: TableDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const onPeek = useContext(DialogPeekContext);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement;
    const restoreFocus = opener instanceof HTMLElement && opener.matches(':focus-visible');
    if (typeof dialog.showModal === 'function' && !dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (typeof dialog.close === 'function' && dialog.open) {
        dialog.close();
      }
      if (restoreFocus && opener instanceof HTMLElement && opener.isConnected && !opener.matches(':disabled')) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={label}
      aria-labelledby={labelledBy}
      style={maxWidth !== undefined ? { maxWidth, ...style } : style}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (!onPeek || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.key.toLowerCase() !== 'p') return;
        if ((event.target as HTMLElement).closest('input, textarea, select')) return;
        event.preventDefault();
        event.stopPropagation();
        onPeek();
      }}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss?.();
      }}
      onClick={(event) => {
        if (!onDismiss || event.target !== event.currentTarget) return;
        const { top, bottom, left, right } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
          onDismiss();
        }
      }}
    >
      {children}
      {onPeek && (
        <button type="button" className={peekButtonClassName} onClick={onPeek}>
          {peekLabel} <kbd className={peekKbdClassName}>P</kbd>
        </button>
      )}
    </dialog>
  );
}
