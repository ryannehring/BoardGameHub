import React, { useRef } from 'react';
import { Crown } from 'lucide-react';
import { NextGame } from '../../hub/tableRoom';
import type { useLanRoom } from '../../hub/useLanRoom';
import { useModalFocusTrap } from '../../hub/useModalFocusTrap';
import { useSteps } from '../../hub/useSteps';
import '../../hub/finalCount.css';
import { outcome, personIn, type Reader } from './story';
import type { Side, WotrState } from './types';
import { PICTURE } from './WotrPieces';
import { POINTS_TO_WIN, pointsOf } from './WotrSheets';

const SIDES: readonly Side[] = ['fp', 'shadow'];

/** The end of the war, in the look of the hub's final count: points alone do not decide it. */
export const WotrResult: React.FC<{
  state: WotrState;
  reader: Reader;
  lan: ReturnType<typeof useLanRoom<WotrState>>;
  onAgain: (swap: boolean) => void;
  onNewGame: () => void;
  onLook: () => void;
}> = ({ state, reader, lan, onAgain, onNewGame, onLook }) => {
  const root = useRef<HTMLElement>(null);
  useModalFocusTrap(true, root);
  const [at] = useSteps('bgh.wotr.end', `${state.seed} ${state.nextLogId}`, [{ ms: 2200 }, { ms: 0 }]);
  const told = at === 1;
  const { title, reason } = outcome(state, reader);
  const online = Boolean(lan.roomId);
  return (
    <section ref={root} className="fc-root tc-theme wr-end" data-theme="temple" data-over={told || undefined} role="dialog" aria-modal="true" aria-label="The end of the war">
      <header key={at} role="status">
        {told ? <><Crown size={44} aria-hidden="true" /><img src={PICTURE.crest[state.winner!]} alt="" /></> : <img src={PICTURE.eyeTile} alt="" />}
        <div>
          <h2>{told ? title : 'The war is over'}</h2>
          <p>{told ? reason : ''}</p>
        </div>
      </header>
      <div className="fc-table">
        <table>
          <thead><tr><td />{SIDES.map((side) => <th key={side} scope="col"><img src={PICTURE.crest[side]} alt="" /><span>{personIn(state, side, reader).name}</span></th>)}</tr></thead>
          <tbody>
            <tr><th scope="row">Points of cities and strongholds</th>{SIDES.map((side) => <td key={side}>{pointsOf(state, side)} of {POINTS_TO_WIN[side]}</td>)}</tr>
            <tr><th scope="row">Corruption of the Ring-bearers</th><td colSpan={2}>{Math.min(12, state.fellowship.corruption)} of 12</td></tr>
            <tr><th scope="row">Rounds</th><td colSpan={2}>{state.round}</td></tr>
          </tbody>
        </table>
      </div>
      <footer>
        {told && (
          <>
            <NextGame lan={lan} seats={SIDES.map((id) => ({ id, name: state.players[id].name }))} onLocal={() => onAgain(false)} theme="temple" />
            {online && <p>In the waiting room you can also swap sides.</p>}
            <div>
              {!online && <button type="button" onClick={() => onAgain(true)}>Again, with swapped sides</button>}
              <button type="button" onClick={onLook}>Look at the map</button>
            </div>
            {!online && <button type="button" onClick={onNewGame}>Back to the first page</button>}
          </>
        )}
      </footer>
    </section>
  );
};
