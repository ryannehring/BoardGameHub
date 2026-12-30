import React from 'react';
import { Check, Eye, RotateCcw } from 'lucide-react';
import { TableDialog } from '../../../hub/TableDialog';
import { FIGHTERS } from '../fighters';
import { faceName } from '../signs';
import { endReason, endTitle } from '../tell';
import type { TagTeamState } from '../types';
import { SIDES, type Side } from '../viewHelpers';
import { HealthLine, inRing } from './FighterPanel';

interface EndWindowProps {
  state: TagTeamState;
  me: Side | null;
  /** The people who play here, for "Same fighters again". Empty for somebody who looks on. */
  mine: readonly Side[];
  onRematch: () => void;
  onLook: () => void;
  /** The shared "Play again". */
  next: React.ReactNode;
  /** Whom the others wait for in the shared one. */
  eager: string | null;
}

/** Who has won, and why. It opens when this device has told the last turn to its end. */
export const EndWindow: React.FC<EndWindowProps> = ({ state, me, mine, onRematch, onLook, next, eager }) => {
  const { players, winnerIndex: winner, outcome, rematch } = state;
  const title = endTitle(state, me);
  const asked = mine.length > 0 && mine.every((s) => rematch?.[s]);
  const waiting = SIDES.find((s) => !players[s].isAi && !rematch?.[s]);
  const wants = SIDES.find((s) => !mine.includes(s) && rematch?.[s]);
  return (
    <div className="tc-theme" data-theme="arena">
      <TableDialog label={title} onDismiss={onLook} maxWidth={620} className="bgh-dialog tc-dialog tt-end">
        <h2 data-won={(winner !== 'draw' && (me === null || winner === me)) || undefined}>{title}</h2>
        <p className="tt-end-why">{endReason(state, me)}</p>
        <div className="tt-end-teams">
          {SIDES.map((side) => (
            <section key={side} data-won={side === winner || undefined}>
              <h3>{side === me ? 'Your team' : `${players[side].name}’s team`}</h3>
              {players[side].fighters.map((f) => {
                const out = outcome?.fallen.some((x) => x.side === side && x.fighterId === f.fighterId);
                return (
                  <div key={f.fighterId} className={out ? 'is-out' : undefined}>
                    <img src={FIGHTERS[f.fighterId].portraitUrl} alt="" />
                    <span><b>{faceName(f)}</b><HealthLine {...inRing(f, Math.max(0, f.hp))} out={out} /></span>
                  </div>
                );
              })}
            </section>
          ))}
        </div>
        {next}
        {(eager || mine.length > 0) && <p className="tt-end-hint">{eager ?? 'You can choose other fighters then.'}</p>}
        {wants !== undefined && !asked && <p className="tt-end-hint"><b>{players[wants].name} would like to play again with the same fighters.</b></p>}
        <div className="tt-end-more">
          {mine.length > 0 && (asked && waiting !== undefined
            ? <p role="status"><Check size={20} aria-hidden="true" /> Waiting for {players[waiting].name}</p>
            : <button type="button" data-wanted={(wants !== undefined && !asked) || undefined} onClick={onRematch}><RotateCcw size={18} aria-hidden="true" /> {wants !== undefined ? 'Yes, the same fighters' : 'Same fighters again'}</button>)}
          <button type="button" onClick={onLook}><Eye size={18} aria-hidden="true" /> Look at the table</button>
        </div>
      </TableDialog>
    </div>
  );
};
