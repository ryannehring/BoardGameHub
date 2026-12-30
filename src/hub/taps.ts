/*
 * What a finger does, in every game. A button looks pressed as soon as it is touched: browsers wait with
 * :active, or leave it out for a short tap, and then nobody knows whether the tap arrived.
 *
 * People double-tap phones out of habit, or because the first tap seemed to do nothing. By then something
 * else may lie under the finger: "End turn" where "Buy" was. A second tap that comes before anybody can have
 * read what is there now does nothing. The same button twice in a row is fine.
 */

/** Seeing that the screen has changed, and lifting the finger for it, takes longer than this. */
const READ_MS = 400;
const SAME_SPOT_PX = 24;
const CONTROLS = 'button, a[href], summary, label, input, select, textarea, [role="button"], [role="tab"], [role="option"], [role="menuitem"], [role="radio"], [role="checkbox"], [role="switch"]';

export interface Press { on: unknown; name: string; x: number; y: number; at: number }

export function createTapGuard() {
  /** The latest tap that counted, and since when its answer is on the screen. */
  let last: (Press & { shownAt: number }) | null = null;
  let finger: Press | null = null;
  let refused = false;
  let heldUntil = 0;
  return {
    /** `still` says whether that press is where it was: then its neighbor was there all along, and is meant. */
    down(press: Press, still: (before: Press) => boolean = () => false) {
      finger = press;
      refused = press.at < heldUntil || (last !== null
        && press.at - last.shownAt < READ_MS
        && Math.hypot(press.x - last.x, press.y - last.y) <= SAME_SPOT_PX
        && (press.on === last.on ? press.name !== last.name : !still(last)));
    },
    /** False for a tap that must not do anything. */
    tap(): boolean {
      if (refused) return false;
      if (finger) last = { ...finger, shownAt: Infinity };
      return true;
    },
    shown(at: number) {
      if (last?.shownAt === Infinity) last.shownAt = at;
    },
    hold(until: number) {
      heldUntil = Math.max(heldUntil, until);
      // A finger that is down already was meant for what has just gone.
      refused = true;
    },
    held: (at: number) => at < heldUntil,
  };
}

const guard = createTapGuard();

/** Something has just come or gone by itself. A tap or an Enter meant for what was there before must not hit what is there now. */
export const holdTaps = (ms = 320) => guard.hold(performance.now() + ms);

/** A native window lies above everything else on the page, also above a scene that has opened since. */
export const windowIsOnTop = (): boolean => document.querySelector('dialog[open]') !== null;

/** A finger that starts to scroll, or to drag the map, moves on before this. */
const SCROLLING_MS = 50;
const DRAGGED_PX = 10;
const PRESSED_MS = 140;

/** Marks the button under the finger with data-pressed. */
function createPress() {
  let el: Element | null = null;
  let timer = 0;
  let from = { x: 0, y: 0 };
  const show = () => el?.setAttribute('data-pressed', '');
  const end = () => {
    window.clearTimeout(timer);
    el?.removeAttribute('data-pressed');
    el = null;
  };
  return {
    start(next: Element | null, x: number, y: number) {
      end();
      from = { x, y };
      el = next?.matches(':disabled, [aria-disabled="true"], input, select, textarea') ? null : next;
      if (el) timer = window.setTimeout(show, SCROLLING_MS);
    },
    done() {
      window.clearTimeout(timer);
      show();
      timer = window.setTimeout(end, PRESSED_MS);
    },
    move(x: number, y: number) {
      if (el && Math.hypot(x - from.x, y - from.y) > DRAGGED_PX) end();
    },
    end,
  };
}

/** Numbers do not count: "Add a worker (2)" is still the same button when it says 3. */
const nameOf = (el: Element | null) => (el?.getAttribute('aria-label') ?? el?.textContent ?? '').replace(/\d+/g, '').trim().slice(0, 120);

const WINDOWS = 'dialog, [role="dialog"], [role="alertdialog"]';
/** Short, because whoever has opened the window with a tap may know already what comes next. */
const WINDOW_HOLD_MS = 200;

/** A question may open through somebody else's move. A tap meant for the table must not answer it. */
function holdForWindows() {
  new MutationObserver((changes) => {
    const covered = windowIsOnTop();
    const opened = changes.some((change) => [...change.addedNodes].some((node) => {
      if (!(node instanceof Element)) return false;
      const windows = node.matches(WINDOWS) ? [node] : [...node.querySelectorAll(WINDOWS)];
      // Under a native window nobody sees it, and nobody taps it.
      return windows.some((el) => !covered || el.closest('dialog'));
    }));
    if (opened) holdTaps(WINDOW_HOLD_MS);
  }).observe(document.body, { childList: true, subtree: true });
}

/** What a tap on this element would hit. */
const controlOf = (el: Element | null) => el?.closest(CONTROLS) ?? el;

export function installTaps() {
  const press = createPress();
  holdForWindows();
  window.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) return;
    const target = e.target instanceof Element ? e.target : null;
    const control = target?.closest(CONTROLS) ?? null;
    guard.down(
      { on: control ?? target, name: nameOf(control), x: e.clientX, y: e.clientY, at: e.timeStamp },
      (before) => controlOf(document.elementFromPoint(before.x, before.y)) === before.on,
    );
    if (e.pointerType !== 'mouse') press.start(control, e.clientX, e.clientY);
  }, true);
  window.addEventListener('pointermove', (e) => press.move(e.clientX, e.clientY), { capture: true, passive: true });
  window.addEventListener('pointerup', (e) => { if (e.isPrimary) press.done(); }, true);
  window.addEventListener('pointercancel', () => press.end(), true);
  window.addEventListener('keydown', (e) => {
    if ((e.key !== 'Enter' && e.key !== ' ') || !guard.held(e.timeStamp)) return;
    if (e.target instanceof Element && e.target.closest('input, textarea, [contenteditable="true"]')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  window.addEventListener('click', (e) => {
    // Without a count it comes from the keyboard, from a screen reader, or from code.
    if (e.detail === 0) return;
    if (!guard.tap()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    requestAnimationFrame(() => window.setTimeout(() => guard.shown(performance.now())));
  }, true);
}
