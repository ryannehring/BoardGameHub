import React, { useRef } from 'react';
import { Crown } from 'lucide-react';
import { getActor } from '../puertoRicoEngine';
import type { PuertoRicoState } from '../types';
import { Barrels, Coins, Points, usePieces, Workers } from './PrBits';

interface PrPlayersProps {
  state: PuertoRicoState;
  nameOf: (seat: number) => string;
  worth: (seat: number) => number;
  /** Whose board is shown next to it. */
  viewed?: number;
  /** On a laptop the barrels set off from here. On a phone these cards are on a page of their own. */
  spots: boolean;
  onView: (seat: number) => void;
}

/** Everybody at the table in the order of play, with what they have. A tap shows their board. */
export const PrPlayers: React.FC<PrPlayersProps> = ({ state, nameOf, worth, viewed, spots, onView }) => {
  const root = useRef<HTMLOListElement>(null);
  usePieces(root, `${state.seed}`);
  const actor = state.phase === 'game_over' ? -1 : getActor(state);
  return (
    <ol className="pr-players" ref={root}>
      {state.players.map((p, i) => (
        <li key={p.id}>
          <button
            type="button" className="pr-player" style={{ '--c': p.color } as React.CSSProperties} data-now={i === actor || undefined} aria-pressed={i === viewed}
            data-glide-spot={spots ? `player-${p.id}` : undefined} onClick={() => onView(i)} title="Show this board"
          >
            <span className="pr-player-name">
              <strong>{nameOf(i)}</strong>
              {i === state.governorIndex && <span className="pr-crown" data-glide="governor" role="img" aria-label="Governor" title="Governor: picks first in this round"><Crown size={18} /></span>}
              {p.standIn && <small>The computer plays</small>}
            </span>
            <span className="pr-player-has">
              <Coins n={p.doubloons} live />
              <Points n={worth(i)} live />
              {p.sanJuanColonists > 0 && <Workers n={p.sanJuanColonists} text=" in town" />}
              <Barrels goods={p.goods} live />
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
};
