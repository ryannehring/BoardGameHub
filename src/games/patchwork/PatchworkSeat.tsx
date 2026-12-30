import React, { useRef } from 'react';
import { useGlide } from '../../hub/useGlide';
import { PATCHWORK_ASSETS } from './assets';
import { PATCH_BY_ID } from './data';
import { countEmptySpaces, isAutomaSeat } from './engine';
import { PatchTileArt } from './PatchTileArt';
import { count } from './tell';
import type { PatchworkState, PlayerId } from './types';

const { tokens } = PATCHWORK_ASSETS;
export const tokenOf = (id: PlayerId): string => (id === 'p1' ? tokens.tokenP1 : tokens.tokenP2);

/** How far a cloth is: "4 buttons sewn on, 58 squares empty". */
export function clothText(state: PatchworkState, id: PlayerId): string {
  const { buttonIncome, grid } = state.players[id];
  return `${buttonIncome ? count(buttonIncome, 'button') : 'No buttons'} sewn on, ${count(countEmptySpaces(grid), 'square')} empty`;
}

interface SeatProps {
  state: PatchworkState;
  id: PlayerId;
  /** "You", or the name. */
  name: string;
  purse: number;
  acting: boolean;
  /** Has the 7 by 7. */
  seven: boolean;
}

const Purse: React.FC<{ purse: number }> = ({ purse }) => <span className="pw-purse"><img src={tokens.button1} alt="" /><b>{purse}</b></span>;
const Rosette: React.FC<{ show: boolean }> = ({ show }) => show && <img className="pw-rosette" src={tokens.bonus7x7} alt="Has the 7 by 7" title="First full square of 7 by 7: 7 points" />;

/** Over a cloth on a big screen. */
export const SeatHead: React.FC<SeatProps & { title: string; children?: React.ReactNode }> = ({ state, id, purse, acting, seven, title, children }) => (
  <header className="pw-head" data-by={id} data-acting={acting || undefined}>
    <img src={tokenOf(id)} alt="" />
    <h2>{title}</h2>
    <small>{isAutomaSeat(state, id) ? 'Plays by its cards' : clothText(state, id)}</small>
    <div>
      <Rosette show={seven} />
      <Purse purse={purse} />
      {children}
    </div>
  </header>
);

/** Both players at the top of a phone. A tap shows their cloth. */
export const SeatTabs: React.FC<{
  state: PatchworkState;
  seats: ReadonlyArray<Omit<SeatProps, 'state'>>;
  shown: PlayerId | null;
  /** This player gets a patch right now, but their cloth is not on the screen. */
  gets: { by: PlayerId; id: string; slot: number } | null;
  onShow: (id: PlayerId) => void;
}> = ({ state, seats, shown, gets, onShow }) => {
  const root = useRef<HTMLDivElement>(null);
  useGlide(root, state.seed);
  return (
    <div ref={root} className="pw-tabs" role="group" aria-label="Whose cloth">
      {seats.map(({ id, name, purse, acting, seven }) => {
        const patch = gets?.by === id ? PATCH_BY_ID[gets.id] : null;
        return (
          <button key={id} type="button" className="pw-tab" data-by={id} data-acting={acting || undefined} aria-pressed={shown === id} onClick={() => onShow(id)}>
            <img src={tokenOf(id)} alt="" />
            <span><strong>{name}</strong><Purse purse={purse} /></span>
            <Rosette show={seven} />
            {patch && gets && (
              <span className="pw-gets" data-glide={`gets-${patch.id}`} data-glide-from={`slot-${gets.slot}`}>
                <PatchTileArt cells={patch.cells} color={patch.color} accent={patch.accent} pattern={patch.pattern} buttonIncome={patch.buttonIncome} cellSize={Math.min(8, 26 / (1 + Math.max(...patch.cells.map(([, col]) => col))))} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
