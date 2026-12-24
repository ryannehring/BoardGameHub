import React, { useCallback, useEffect, useRef, useState } from 'react';
import { buzz } from '../../hub/partyCoach';
import { DERBY_ART } from './assets';

/* Everybody waits for one player? Then nachos fly: thrown on a phone, they land on that player's card on the TV. */

/** Thinking is fine. The nachos come out after this. */
export const PATIENCE_MS = 4000;
/** However fast somebody taps, this many trays are in the air at once. */
const MOST_IN_THE_AIR = 12;
const MOST_AT_ONCE = 4;
const FLIGHT_MS = 1000;
const SPLAT_MS = 1700;

export const NachoButton: React.FC<{ name: string; /** It keeps its place in the bar until it is time. */ ready: boolean; onThrow: () => void }> = ({ name, ready, onThrow }) => {
  const [thrown, setThrown] = useState(0);
  return (
    <button type="button" className="fd-nachos" data-ready={ready || undefined} disabled={!ready} aria-label={`Throw nachos at ${name}`}
      onClick={() => { buzz(16); onThrow(); setThrown((n) => n + 1); }}>
      <img key={thrown} src={DERBY_ART.nachos} alt="" data-thrown={thrown ? '' : undefined} /><b>Throw!</b>
    </button>
  );
};

/** A tray on its way from one player's card to another's, by their places at the table. */
export interface Toss { id: number; from: number; to: number; late: number }

export function useTosses(): { tosses: readonly Toss[]; toss: (from: number, to: number, count: number) => void; landed: (id: number) => void } {
  const [tosses, setTosses] = useState<readonly Toss[]>([]);
  const nextId = useRef(1);
  const toss = useCallback((from: number, to: number, count: number) => {
    const more = Array.from({ length: Math.min(MOST_AT_ONCE, count) }, (_, i) => ({ id: nextId.current++, from, to, late: i * 130 }));
    setTosses((all) => [...all, ...more].slice(-MOST_IN_THE_AIR));
  }, []);
  const landed = useCallback((id: number) => setTosses((all) => all.filter((t) => t.id !== id)), []);
  return { tosses, toss, landed };
}

const seatCard = (at: number) => document.querySelectorAll<HTMLElement>('.bgh-tv-seat')[at] ?? null;

const Tray: React.FC<{ toss: Toss; onSplat: () => void; onGone: (id: number) => void }> = ({ toss, onSplat, onGone }) => {
  const tray = useRef<HTMLSpanElement>(null);
  const [down, setDown] = useState(false);
  const latest = useRef({ onSplat, onGone });
  latest.current = { onSplat, onGone };
  useEffect(() => {
    const [from, to] = [seatCard(toss.from), seatCard(toss.to)];
    if (!tray.current || !from || !to) {
      latest.current.onGone(toss.id);
      return;
    }
    const [a, b] = [from.getBoundingClientRect(), to.getBoundingClientRect()];
    // Not all on the same spot: the third tray is as funny as the first.
    const [x0, y0] = [a.left + a.width / 2, a.top];
    const [x1, y1] = [b.left + b.width * (.3 + .4 * ((toss.id * .37) % 1)), b.top + b.height * (.25 + .3 * ((toss.id * .59) % 1))];
    const high = Math.min(window.innerHeight * .55, window.innerHeight * .24 + Math.abs(x1 - x0) * .22);
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const flight = tray.current.animate(
      Array.from({ length: 21 }, (_, i) => {
        const t = calm ? 1 : i / 20;
        return { transform: `translate(${x0 + (x1 - x0) * t}px, ${y0 + (y1 - y0) * t - high * 4 * t * (1 - t)}px) rotate(${(x1 < x0 ? -1 : 1) * 400 * t}deg) scale(${1 + .5 * Math.sin(Math.PI * t)})` };
      }),
      { duration: calm ? 1 : FLIGHT_MS, delay: toss.late, fill: 'both' }
    );
    let gone = 0;
    flight.onfinish = () => {
      setDown(true);
      latest.current.onSplat();
      if (!calm) to.animate([{ rotate: '0deg' }, { rotate: '-2.5deg' }, { rotate: '2deg' }, { rotate: '-1deg' }, { rotate: '0deg' }], { duration: 420 });
      gone = window.setTimeout(() => latest.current.onGone(toss.id), SPLAT_MS);
    };
    return () => { flight.cancel(); window.clearTimeout(gone); };
  }, [toss]);
  return <span ref={tray} className="fd-tray" data-down={down || undefined}><i /><img src={DERBY_ART.nachos} alt="" /></span>;
};

/** Over everything on the TV. */
export const NachoRain: React.FC<{ tosses: readonly Toss[]; onSplat: () => void; onGone: (id: number) => void }> = ({ tosses, onSplat, onGone }) => (
  <div className="fd-nachorain" aria-hidden="true">{tosses.map((t) => <Tray key={t.id} toss={t} onSplat={onSplat} onGone={onGone} />)}</div>
);
