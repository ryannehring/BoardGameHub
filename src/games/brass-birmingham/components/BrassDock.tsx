import React, { useEffect, useRef, useState } from 'react';
import { Banknote, Compass, Hammer, HandCoins, Info, SkipForward, TrainFront, Wrench } from 'lucide-react';
import { readingMs } from '../../../hub/autoCloseCutscenes';
import { ACTION_NAMES, saleText } from '../tell';
import type { BrassState } from '../types';
import type { Action, Turn } from '../useTurn';
import { Back, Go } from './BrassWindow';

const ACTIONS: readonly { id: Action; key: string; icon: React.ReactNode }[] = [
  { id: 'build', key: 'B', icon: <Hammer size={18} aria-hidden="true" /> },
  { id: 'network', key: 'N', icon: <TrainFront size={18} aria-hidden="true" /> },
  { id: 'develop', key: 'D', icon: <Wrench size={18} aria-hidden="true" /> },
  { id: 'sell', key: 'S', icon: <HandCoins size={18} aria-hidden="true" /> },
  { id: 'loan', key: 'O', icon: <Banknote size={18} aria-hidden="true" /> },
  { id: 'scout', key: 'C', icon: <Compass size={18} aria-hidden="true" /> },
  { id: 'pass', key: 'X', icon: <SkipForward size={18} aria-hidden="true" /> },
];

/** What each action is, for the buttons that have room for it. */
const brief = (id: Action, canals: boolean): string =>
  ({ build: 'a building', network: canals ? 'a canal, £3' : 'a railway', develop: 'better tiles', sell: 'your goods', loan: '£30 now', scout: 'for 2 jokers', pass: 'do nothing' })[id];

interface BrassDockProps {
  state: BrassState;
  turn: Turn;
  youId: string | null;
  compact: boolean;
  /** A window about this action is open, even if it has stepped aside for a look at the map. */
  busy: boolean;
  onAboutCard: () => void;
}

/** The seven actions. Once one is chosen: the places for it, and the button that does it. */
export const BrassDock: React.FC<BrassDockProps> = ({ state, turn, youId, compact, busy, onAboutCard }) => {
  const { mode, free, why, places, confirm, sales, short, card } = turn;
  const canals = state.era === 'canal';
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => {
    if (!said) return;
    const timer = window.setTimeout(() => setSaid(null), 1500 + readingMs(said));
    return () => window.clearTimeout(timer);
  }, [said]);
  useEffect(() => setSaid(null), [turn.moment, mode]);

  const row = useRef<HTMLDivElement>(null);
  useEffect(() => { if (row.current) row.current.scrollLeft = 0; }, [mode, card?.id]);

  const bubble = said && <p className="bb-said" role="status">{said}</p>;
  if (mode === 'idle') {
    return (
      <div className="bb-dock" data-waiting={!free || undefined} inert={busy || undefined}>
        {bubble}
        <div className="bb-actions">
          {ACTIONS.map(({ id, key, icon }) => {
            const no = free ? why[id] : 'Wait for your turn.';
            return (
              <button key={id} type="button" aria-disabled={Boolean(no) || undefined} title={no ?? (compact ? undefined : `Key ${key}`)} onClick={() => (no ? setSaid(no) : turn.pickMode(id))}>
                {icon}
                <span><b>{ACTION_NAMES[id]}</b>{!compact && <small>{brief(id, canals)}</small>}</span>
              </button>
            );
          })}
          {compact && (
            <button type="button" className="bb-about-card" aria-disabled={!card || undefined} onClick={() => (card ? onAboutCard() : setSaid('Tap a card first. Then you can read here what it does.'))}>
              <Info size={18} aria-hidden="true" /> <span><b>Card</b></span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const text = mode === 'loan' ? 'You get £30 now. After that, you earn £3 less at the end of every round.'
    : mode === 'scout' ? '3 cards go away. You get 2 jokers: one for any city, one for any building.'
    : mode === 'pass' ? 'You do nothing, and the card goes away.'
    : mode === 'develop' ? 'Old tiles leave your stock, so that you can build the better ones below them.'
    : null;
  return (
    <div className="bb-dock" data-mode={mode} inert={busy || undefined}>
      {bubble}
      <h2>{ACTION_NAMES[mode]}</h2>
      {compact && places.length > 0 && (
        <div ref={row} className="bb-places" role="group" aria-label="Where it is possible">
          {places.map(({ id, label, side, chosen }) => (
            <button key={id} type="button" aria-pressed={chosen} onClick={() => turn.pickPlace(id)}>{chosen && '✓ '}{label}{side && <b>{side}</b>}</button>
          ))}
        </div>
      )}
      {text && <p className="bb-dock-text">{text}</p>}
      {sales.map((sale) => <p key={`${sale.locationId}:${sale.slotIndex}`} className="bb-dock-text">{saleText(state, sale, youId, compact)}</p>)}
      {short && mode !== 'loan' && <p className="bb-warn">{short}</p>}
      <div className="bb-dock-go">
        <Back onBack={turn.reset} />
        {confirm && <Go {...confirm} />}
      </div>
    </div>
  );
};
