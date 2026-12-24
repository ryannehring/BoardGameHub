import React, { useEffect, useRef, useState } from 'react';
import { Fingerprint } from 'lucide-react';
import { buzz } from './partyCoach';
import './partyHold.css';

/* Things that only happen while a finger stays down: a look at something secret, and moves nobody can take back. */

/**
 * Lifting a finger is a tap on whatever lies under it by then, and holding often changes the screen: a new
 * button may have come up right there. So the tap that ends a hold goes nowhere. The next touch counts again.
 */
function liftQuietly(finger: number) {
  let timer = 0;
  const stop = () => {
    window.clearTimeout(timer);
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', gone, true);
    window.removeEventListener('pointerdown', down, true);
    window.removeEventListener('click', eat, true);
  };
  const eat = (e: Event) => { e.stopPropagation(); e.preventDefault(); stop(); };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== finger) return;
    window.addEventListener('click', eat, true);
    timer = window.setTimeout(stop, 600);
  };
  const gone = (e: PointerEvent) => { if (e.pointerId === finger) stop(); };
  const down = (e: PointerEvent) => { if (timer || e.pointerId === finger) stop(); };
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', gone, true);
  window.addEventListener('pointerdown', down, true);
}

/** Let go within this time, and nobody has seen or done anything. */
const TOO_SHORT_MS = 380;

/** True while a finger (or Enter) is down. Letting go anywhere, or leaving the page, ends it. */
export function useHold(onChange?: (held: boolean) => void) {
  const [held, setHeld] = useState(false);
  const change = useRef(onChange);
  change.current = onChange;
  const set = (on: boolean) => {
    if (on === held) return;
    setHeld(on);
    change.current?.(on);
  };
  const live = useRef(held);
  live.current = held;
  useEffect(() => {
    const drop = () => { if (live.current) { setHeld(false); change.current?.(false); } };
    window.addEventListener('blur', drop);
    document.addEventListener('visibilitychange', drop);
    return () => {
      window.removeEventListener('blur', drop);
      document.removeEventListener('visibilitychange', drop);
      if (live.current) change.current?.(false);
    };
  }, []);
  return {
    held,
    release: () => set(false),
    props: {
      onPointerDown: (e: React.PointerEvent) => {
        if (e.button !== 0) return;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* A finger that is already gone. */ }
        liftQuietly(e.pointerId);
        set(true);
      },
      onPointerUp: () => set(false),
      onPointerCancel: () => set(false),
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
      onKeyDown: (e: React.KeyboardEvent) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); set(true); }
      },
      onKeyUp: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') set(false); },
    },
  };
}

/** True for a moment after somebody has only tapped a button that wants to be held down. */
function useTooShort(held: boolean, enough: number): boolean {
  const [short, setShort] = useState(false);
  const since = useRef(0);
  useEffect(() => {
    if (held) {
      since.current = Date.now();
      setShort(false);
    } else if (since.current && Date.now() - since.current < enough) {
      setShort(true);
      const timer = window.setTimeout(() => setShort(false), 2200);
      return () => window.clearTimeout(timer);
    }
  }, [held, enough]);
  return short;
}

/** For moves nobody can take back: it only counts after holding on for a moment. `className` is the game's own button. */
export const HoldButton: React.FC<{
  label: string; holding: string; className: string; ms?: number; tone?: string; onHold?: (held: boolean) => void; onDone: () => void;
}> = ({ label, holding, className, ms = 1300, tone, onHold, onDone }) => {
  const { held, props, release } = useHold(onHold);
  const short = useTooShort(held, ms - 50);
  const done = useRef(onDone);
  done.current = onDone;
  const drop = useRef(release);
  drop.current = release;
  useEffect(() => {
    if (!held) return;
    buzz(12);
    let beat = 0;
    const roll = window.setInterval(() => buzz(5 + Math.min(18, beat++ * 2)), 150);
    const timer = window.setTimeout(() => { buzz([25, 40, 60]); drop.current(); done.current(); }, ms);
    return () => { window.clearInterval(roll); window.clearTimeout(timer); };
  }, [held, ms]);
  return (
    <button type="button" className={`${className} ph-hold`} data-held={held || undefined} data-short={short || undefined} data-tone={tone} style={{ '--hold': `${ms}ms` } as React.CSSProperties} {...props}>
      <span>{held ? holding : short ? 'Keep your finger down longer' : label}</span>
    </button>
  );
};

const PEEK_WIDTH = 520;

/**
 * Hold to see, let go to hide, so nobody leaves their secrets lying open on the sofa. `big`: a card that
 * turns over in its place, with `cover` on its back. `onSeen` runs once somebody has had a proper look.
 */
export const HoldToSee: React.FC<{
  label: string; children: React.ReactNode; onSeen?: () => void; onHold?: (held: boolean) => void; big?: boolean; cover?: React.ReactNode; className?: string;
}> = ({ label, children, onSeen, onHold, big, cover, className = '' }) => {
  const button = useRef<HTMLButtonElement>(null);
  const [place, setPlace] = useState<React.CSSProperties>({});
  // Hands come from below, so it opens above the finger wherever there is room.
  const { held, props } = useHold((on) => {
    onHold?.(on);
    if (!on || big) return;
    const { top, bottom, left, width } = button.current!.getBoundingClientRect();
    const [wide, high] = [window.innerWidth, window.innerHeight];
    const half = Math.min(PEEK_WIDTH, wide - 20) / 2;
    setPlace({
      left: Math.min(Math.max(left + width / 2, half + 10), wide - half - 10), width: half * 2,
      ...(top > high * 0.45 ? { bottom: high - top + 10, maxHeight: top - 20 } : { top: bottom + 10, maxHeight: high - bottom - 20 }),
    });
  });
  const short = useTooShort(held, TOO_SHORT_MS);
  const seen = useRef(onSeen);
  seen.current = onSeen;
  useEffect(() => {
    if (!held) return;
    const timer = window.setTimeout(() => seen.current?.(), 700);
    return () => window.clearTimeout(timer);
  }, [held]);
  return (
    <div className={`ph-peek ${className}`} data-held={held || undefined} data-short={short || undefined} data-big={big || undefined}>
      {(big || held) && (
        <div className="ph-flip" style={big ? undefined : place}>
          <div className="ph-front" aria-hidden={!held}>{held && children}</div>
          {big && <div className="ph-back">{cover ?? <Fingerprint className="ph-print" strokeWidth={1.2} aria-hidden="true" />}</div>}
        </div>
      )}
      <button ref={button} type="button" className="ph-btn" {...props}>
        <Fingerprint size={big ? 26 : 20} aria-hidden="true" /> {held ? 'Let go to hide it' : short ? 'Keep your finger down' : label}
      </button>
    </div>
  );
};
