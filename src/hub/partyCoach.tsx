import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { BellRing, ChevronLeft, ChevronRight, Lightbulb, Tv } from 'lucide-react';
import { getRoomCodeFromUrl } from './lanSync';
import { readSaved, thisDeal, writeSaved } from './saved';
import './partyCoach.css';

export { savedPlayerName, savePlayerName } from './saved';

/*
 * Help for people who joined a party game by scanning a code and have never played it: how-to
 * cards for the lobby, one bar that always says what is happening and what to do, and tips that
 * show once per device. Colors come from --pc-accent, --pc-ink and --pc-panel on any parent.
 */

/** An on/off choice this device remembers. */
export function useSavedFlag(key: string, fallback: boolean): [boolean, (next: boolean) => void] {
  const [on, setOn] = useState(() => {
    const saved = readSaved(key);
    return saved === null ? fallback : saved === '1';
  });
  const set = useCallback((next: boolean) => {
    setOn(next);
    writeSaved(key, next ? '1' : '0');
  }, [key]);
  return [on, set];
}

/**
 * Something this device remembers for one match: a page that was closed or reloaded carries on where
 * it was, and the next match starts with a clean sheet.
 */
export function useMatchMemory<T>(key: string, seed: string | number, start: T): [T, (next: T) => void] {
  // In a room everybody has the same seed, dealt at random. On one device the same one may come twice.
  const match = getRoomCodeFromUrl() ? String(seed) : `${seed}/${thisDeal()}`;
  const recall = (): T => {
    try {
      const saved = JSON.parse(readSaved(key) ?? 'null') as { match: string; value: T } | null;
      return saved?.match === match ? saved.value : start;
    } catch {
      return start;
    }
  };
  const [saved, setSaved] = useState(() => ({ match, value: recall() }));
  if (saved.match !== match) setSaved({ match, value: recall() });
  const save = (value: T) => {
    setSaved({ match, value });
    writeSaved(key, JSON.stringify({ match, value }));
  };
  return [saved.match === match ? saved.value : start, save];
}

/** A short buzz, on phones that can. iPhones ignore it, so never rely on it alone. */
export function buzz(pattern: number | number[] = 18) {
  try {
    if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(pattern);
  } catch {
    // Some browsers only allow it after a tap.
  }
}

/** Keeps the screen on during a match, so nobody has to unlock their phone when their turn comes. */
export function useScreenAwake(active: boolean) {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const hold = async () => {
      if (done || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (done) void lock.release();
      } catch {
        // Low battery, or a browser that wants a tap first: the next tap tries again.
      }
    };
    void hold();
    document.addEventListener('visibilitychange', hold);
    document.addEventListener('pointerdown', hold);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', hold);
      document.removeEventListener('pointerdown', hold);
      void lock?.release().catch(() => {});
    };
  }, [active]);
}

/** A little shake: this can't be pressed right now. */
function nudge(target: EventTarget) {
  if (target instanceof Element) target.closest('button')?.animate?.([{ translate: '0' }, { translate: '-6px 0' }, { translate: '6px 0' }, { translate: '0' }], { duration: 260 });
}

export interface FreshScreen { 'data-fresh'?: true; onClickCapture?: (e: React.MouseEvent) => void }

/**
 * For the part of a screen that changes by itself. What is new fades in, and until it is there a tap does
 * nothing: the finger was already on its way to whatever was there before. Buttons to hold work at once.
 */
export function useFreshScreen(beat: string, ms = 320): FreshScreen {
  const [settled, setSettled] = useState(beat);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(beat), ms);
    return () => window.clearTimeout(timer);
  }, [beat, ms]);
  if (settled === beat) return {};
  return { 'data-fresh': true, onClickCapture: (e) => { e.stopPropagation(); e.preventDefault(); nudge(e.target); } };
}

export interface NowBarProps {
  /** This player has something to do. */
  mine: boolean;
  /** Something is happening on the TV: eyes up. */
  look?: boolean;
  title: string;
  text?: string;
  image?: string;
  /** Changes when a new thing starts, so the bar can catch the eye again. */
  beat?: string | number;
  /** Quiet games, such as a night phase, must not give the player away. */
  silent?: boolean;
  /** A button at the end of the bar, for something to do while waiting. */
  action?: React.ReactNode;
}

/** Always in the same place: what is happening, and what this player does about it. */
export const NowBar: React.FC<NowBarProps> = ({ mine, look, title, text, image, beat, silent, action }) => {
  const last = useRef(mine);
  useEffect(() => {
    if (mine && !last.current && !silent) buzz([24, 60, 24]);
    last.current = mine;
  }, [mine, silent]);
  return (
    <div className="pc-now" data-mine={mine} data-look={look || undefined}>
      <div className="pc-now-say" role="status" aria-live="polite">
        <div key={`${mine}-${beat ?? title}`} className="pc-now-in">
          {look && <Tv size={34} aria-hidden="true" />}
          {image && <img src={image} alt="" />}
          <div>
            <strong>{title}</strong>
            {text && <span>{text}</span>}
          </div>
        </div>
      </div>
      {action}
    </div>
  );
};

/** What this player has to do right now, or null. Set it around pop-ups and drawers, which cover the bar above. */
export const TurnContext = createContext<string | null>(null);

/** The rules, always in sight on a phone: whoever is new does not look for them in a menu. */
export const HelpButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button type="button" className="pc-help" onClick={onClick} aria-label="How to play">?</button>
);

const BACK_TO_TURN = 'bgh-back-to-turn';

/** Whatever covers a player's turn closes at once when they take the way back: pop-ups, a big map, another tab. */
export function useBackToTurn(close: () => void) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    const run = () => latest.current();
    window.addEventListener(BACK_TO_TURN, run);
    return () => window.removeEventListener(BACK_TO_TURN, run);
  }, []);
}

/** Inside a pop-up: everybody is waiting for you, and one tap takes you back, however many things lie on top. */
export const TurnCall: React.FC<{ onBack?: () => void }> = ({ onBack }) => {
  const turn = useContext(TurnContext);
  return turn && (
    <button type="button" className="pc-call" onClick={() => { onBack?.(); window.dispatchEvent(new Event(BACK_TO_TURN)); }}><BellRing size={20} aria-hidden="true" /> <span><b>{turn}</b> Tap to go back to the game</span></button>
  );
};

export interface HowToCard {
  title: string;
  text: string;
  image?: string;
  art?: React.ReactNode;
}

/** Swipeable how-to cards. Buttons do the same as a swipe. */
export const HowToCards: React.FC<{ cards: readonly HowToCard[]; label?: string }> = ({ cards, label = 'How to play' }) => {
  const rail = useRef<HTMLOListElement>(null);
  const [at, setAt] = useState(0);
  const go = (to: number) => {
    const el = rail.current;
    const card = el?.children[Math.max(0, Math.min(cards.length - 1, to))] as HTMLElement | undefined;
    if (el && card) el.scrollTo({ left: card.offsetLeft - (el.clientWidth - card.clientWidth) / 2, behavior: 'smooth' });
  };
  const onScroll = () => {
    const el = rail.current;
    if (!el) return;
    const middle = el.scrollLeft + el.clientWidth / 2;
    const gaps = Array.from(el.children, (c) => Math.abs((c as HTMLElement).offsetLeft + c.clientWidth / 2 - middle));
    setAt(gaps.indexOf(Math.min(...gaps)));
  };
  return (
    <section className="pc-howto" aria-label={label}>
      <ol ref={rail} onScroll={onScroll} tabIndex={0} aria-label={`${label}, ${cards.length} cards`}>
        {cards.map((card, i) => (
          <li key={card.title} aria-label={`${i + 1} of ${cards.length}`}>
            {(card.art || card.image) && (
              <div className="pc-howto-art">{card.art ?? <img src={card.image} alt="" />}</div>
            )}
            <strong><i>{i + 1}</i> {card.title}</strong>
            <p>{card.text}</p>
          </li>
        ))}
      </ol>
      <div className="pc-howto-nav">
        <button type="button" onClick={() => go(at - 1)} disabled={at === 0} aria-label="Previous card"><ChevronLeft size={20} /></button>
        <span aria-hidden="true">{cards.map((c, i) => <i key={c.title} data-on={i === at} />)}</span>
        <button type="button" onClick={() => go(at + 1)} disabled={at >= cards.length - 1} aria-label="Next card"><ChevronRight size={20} /></button>
      </div>
    </section>
  );
};

export interface FirstTimeTips {
  enabled: boolean;
  setEnabled: (on: boolean) => void;
  isNew: (id: string) => boolean;
  gotIt: (id: string) => void;
}

/** Tips that show the first time something comes up on this device. Turning them on again starts over. */
export function useFirstTimeTips(gameType: string): FirstTimeTips {
  const key = `bgh.tips.${gameType}`;
  const [enabled, saveEnabled] = useSavedFlag(`${key}.on`, true);
  const read = () => (readSaved(key) ?? '').split(' ').filter(Boolean);
  const [seen, setSeen] = useState<string[]>(read);
  const save = (next: string[]) => {
    setSeen(next);
    writeSaved(key, next.join(' '));
  };
  return {
    enabled,
    setEnabled: (on) => {
      saveEnabled(on);
      if (on) save([]);
    },
    isNew: (id) => enabled && !seen.includes(id),
    gotIt: (id) => save([...new Set([...read(), ...seen, id])]),
  };
}

/** A tip that was on the screen for this long has been read, even if nobody has tapped “Got it”. */
const READ_MS = 15000;

export const CoachTip: React.FC<{ tips: FirstTimeTips; id: string; title: string; children: React.ReactNode }> = ({
  tips, id, title, children,
}) => {
  const latest = useRef(tips);
  latest.current = tips;
  useEffect(() => {
    const since = Date.now();
    return () => {
      if (Date.now() - since > READ_MS && latest.current.isNew(id)) latest.current.gotIt(id);
    };
  }, [id]);
  if (!tips.isNew(id)) return null;
  return (
    <aside className="pc-tip" aria-label={`Tip: ${title}`}>
      <strong><Lightbulb size={17} aria-hidden="true" /> {title}</strong>
      <button type="button" className="pc-tip-ok" onClick={() => tips.gotIt(id)}>Got it</button>
      <div>{children} <button type="button" className="pc-tip-off" onClick={() => tips.setEnabled(false)}>Hide all tips</button></div>
    </aside>
  );
};
