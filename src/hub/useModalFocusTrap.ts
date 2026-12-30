import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { windowIsOnTop } from './taps';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** The keyboard stays in the open window, and goes back to the button that opened it. */
export function useModalFocusTrap(active: boolean, containerRef: RefObject<HTMLElement | null>): void {
  const openerRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, []);
  useEffect(() => {
    if (!active || typeof document === 'undefined') return;
    const container = containerRef.current;
    if (!container) return;
    // The window itself, not its first button: Enter and Space belong to the main button.
    if (!container.contains(document.activeElement)) {
      container.tabIndex = -1;
      container.style.outline = 'none';
      container.focus({ preventScroll: true });
    }
    const onTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || windowIsOnTop()) return;
      const items = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const activeEl = document.activeElement;
      if (e.shiftKey) {
        if (!container.contains(activeEl) || activeEl === first || activeEl === container) {
          e.preventDefault();
          last.focus({ preventScroll: true });
        }
      } else if (!container.contains(activeEl) || activeEl === last) {
        e.preventDefault();
        first.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', onTab, true);
    return () => window.removeEventListener('keydown', onTab, true);
  }, [active, containerRef]);
  // The button that opened it gets the focus back when it closes, not already for a look at the board.
  useEffect(() => () => {
    const opener = openerRef.current;
    if (opener?.isConnected && !opener.matches(':disabled')) opener.focus({ preventScroll: true });
  }, []);
}
