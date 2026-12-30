import React, { useEffect, useRef } from 'react';
import { Crown, LifeBuoy } from 'lucide-react';
import { useMatchMemory } from '../../../hub/partyCoach';
import { useModalFocusTrap } from '../../../hub/useModalFocusTrap';
import { useSteps } from '../../../hub/useSteps';
import { teamGoals, teamResultText } from '../tell';
import type { EndeavorState } from '../types';
import { TeamGoalLine } from './Goals';

/** The last move stays in sight first. */
const LAST_MOVE_MS = 1800;
const INTRO_MS = 1800;
const GOAL_MS = 1500;

/** The end of a match as a team: one goal after the other is checked, and only then everybody knows. */
export const TeamResult: React.FC<{ state: EndeavorState; next: React.ReactNode }> = ({ state, next }) => {
  const goals = teamGoals(state);
  const seed = state.seed ?? 0;
  const [step, jump] = useSteps('endeavor-deep-sea.result', String(seed), [{ ms: LAST_MOVE_MS }, { ms: INTRO_MS }, ...goals.map(() => ({ ms: GOAL_MS })), { ms: 0 }]);
  const checked = step - 1;
  const told = checked > goals.length;
  const [atTable, setAtTable] = useMatchMemory('endeavor-deep-sea.atTable', seed, false);
  const root = useRef<HTMLElement>(null);
  useModalFocusTrap(step > 0 && !atTable, root);
  const lines = useRef<HTMLUListElement>(null);
  // On a small phone the next goal may be out of sight; once told, bring the verdict back into view.
  useEffect(() => {
    if (told) root.current?.scrollTo({ top: 0, behavior: 'smooth' });
    else lines.current?.children[checked - 1]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [checked, told]);
  if (step === 0) return null;
  if (told && atTable) {
    return <button type="button" className="fc-back tc-theme" data-theme="maritime" onClick={() => setAtTable(false)}><Crown size={20} aria-hidden="true" /> Final result</button>;
  }
  const result = teamResultText(state.coopResult!, state.players.length === 1);
  const reached = goals.slice(0, checked).filter((g) => g.met).length;
  return (
    <section ref={root} className="eds-result tc-theme" data-theme="maritime" data-won={(told && state.coopResult!.won) || undefined} role="dialog" aria-modal="true" aria-label="Final result">
      <header role="status">
        {told && (state.coopResult!.won ? <Crown size={40} aria-hidden="true" /> : <LifeBuoy size={40} aria-hidden="true" />)}
        <div>
          <h2>{told ? result.title : 'Did you do it?'}</h2>
          <p>{told ? result.text : checked === 0 ? `You need ${state.coopDifficulty} of these goals.` : `${reached} so far. You need ${state.coopDifficulty}.`}</p>
        </div>
      </header>
      <ul ref={lines} className="eds-teamgoals">{goals.map((goal, i) => <TeamGoalLine key={goal.title} goal={goal} hidden={i >= checked} />)}</ul>
      <footer>
        {told && next}
        <button type="button" onClick={() => (told ? setAtTable(true) : jump(goals.length + 2))}>{told ? 'Look at the table' : 'Show the result now'}</button>
      </footer>
    </section>
  );
};
