import React, { useRef } from 'react';
import { useGlide } from '../../hub/useGlide';
import { CASCADIA_ASSETS } from './assets';
import { CascadiaBoard } from './CascadiaBoard';
import { sumPoints } from './engine';
import { pointsWord } from './tell';
import type { CascadiaPlayer, CascadiaState, Points } from './types';

/** A small picture of a land. What is new there is set down from above. */
const SmallLand = React.memo<{ player: CascadiaPlayer; board: string }>(function SmallLand({ player, board }) {
  const land = useRef<SVGSVGElement>(null);
  useGlide(land, board);
  return <CascadiaBoard ref={land} player={player} markLast small />;
});

/** Everybody at the table with their points so far and a small picture of their land. A tap shows it large. */
export const CascadiaPlayers: React.FC<{
  state: CascadiaState;
  nameOf: (player: CascadiaPlayer) => string;
  worth: (player: CascadiaPlayer) => Points;
  /** Whose land is on the map. */
  viewedId?: string;
  onView: (playerId: string) => void;
}> = ({ state, nameOf, worth, viewedId, onView }) => (
  <ul className="cas-players">
    {state.players.map((p) => {
      const n = sumPoints(worth(p));
      const active = state.phase === 'playing' && state.players[state.activePlayerIndex] === p;
      return (
        <li key={p.id}>
          <button type="button" className="cas-player" data-active={active || undefined} aria-pressed={viewedId === undefined ? undefined : viewedId === p.id} onClick={() => onView(p.id)} aria-label={`${nameOf(p)}: ${n} ${pointsWord(n)}, ${p.natureTokens} ${p.natureTokens === 1 ? 'pinecone' : 'pinecones'}. Show the land`}>
            <strong><i className="cas-swatch" style={{ background: p.color }} />{nameOf(p)}</strong>
            <span><b>{n}</b> <img src={CASCADIA_ASSETS.tokens.nature} alt="" /> {p.natureTokens}</span>
            <SmallLand player={p} board={`${state.seed}-${p.id}`} />
          </button>
        </li>
      );
    })}
  </ul>
);
