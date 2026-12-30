import React, { useMemo } from 'react';
import { TurnLine } from '../../../hub/tableCoach';
import { choicePlace } from '../engine/hints';
import { newsFor, nowLine } from '../story';
import type { ArnakState } from '../types';
import { TravelChip } from './ArnakPieces';

export interface NowLineProps {
  state: ArnakState;
  me: number | null;
  canAct: boolean;
  /** Said instead: something comes before the turn, such as handing on the device. */
  instead?: string | null;
  /** What was picked already in a choice that takes two taps. */
  second: 'archaeologist' | 'guardian' | null;
  onBack: () => void;
  onSkip: () => void;
  /** Another button for this choice. */
  extra?: React.ReactNode;
  /** There is room for one button, and something else comes first. */
  noSkip?: boolean;
  /** A narrow screen: the news keep to what matters most. */
  short?: boolean;
}

/** More than two lines on a small phone: then the news below gets only one. */
const LONG = 70;

/**
 * The one line that is in sight on every tab: what happens now, and what the others did. A choice that is made
 * on the board is told here too, with its way out beside it.
 */
export const NowLine: React.FC<NowLineProps> = ({ state, me, canAct, instead, second, onBack, onSkip, extra, noSkip, short }) => {
  const choice = canAct && choicePlace(state.pending) !== null;
  const { pool } = state.turn;
  const now = useMemo(() => nowLine(state, me, canAct), [state, me, canAct]);
  const text = instead ?? (second === 'archaeologist' ? 'Tap the site where your archaeologist goes.'
    : second === 'guardian' ? 'Tap the empty site where the guardian goes.'
    : now);
  return (
    <div className={`arnak-line${choice ? ' is-choice' : ''}${text.length > LONG ? ' is-long' : ''}`}>
      <TurnLine mine={canAct} theme="temple" last={(canAct && state.pending) || state.gameOver ? null : newsFor(state, me, short)}>{text}</TurnLine>
      {(choice || pool.length > 0) && (
        <div className="arnak-line-side">
          {pool.length > 0 && (
            <div className="arnak-line-pool" role="group" aria-label="Travel to use this turn">
              {pool.map((icon, i) => (
                <TravelChip key={i} icon={icon} />
              ))}
            </div>
          )}
          {choice && extra}
          {choice && !noSkip && (
            <button type="button" className="arnak-btn ghost" onClick={second ? onBack : onSkip}>
              {second ? 'Back' : 'Skip'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
