import React, { useEffect, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';
import { useSteps } from '../../hub/useSteps';
import { FOTF_ASSETS } from './assets';
import { OBJECTIVES } from './data';
import { andList, heroInText, placeInText } from './tell';
import type { FateGameState } from './types';

/** Everybody sees the last move on the map first, then who has won, why, and how close it was. */
const LAST_MOVE_MS = 1900;
const HEADLINE_MS = 2100;
const REASON_MS = 1900;
const ROW_MS = 750;

export const FateEnding: React.FC<{
  state: FateGameState;
  nameOf: (seat: number) => string;
  /** The news of the last move are still being told. */
  hold: boolean;
  /** What comes next: the button that brings everybody back to the waiting room. */
  next: React.ReactNode;
  /** The result is on the screen, and the table may say it as well. */
  onTold: () => void;
}> = ({ state, nameOf, hold, next, onTold }) => {
  const won = state.status === 'won';
  const quests = state.objectives.filter((o) => won || !OBJECTIVES[o.id].isFinal);
  const done = quests.filter((o) => o.completed);
  const fallen = [...new Set(state.fallen ?? [])];
  const rows: { what: string; value: string; good?: boolean }[] = [
    ...quests.map((o) => ({
      what: OBJECTIVES[o.id].title, good: o.completed,
      value: !o.completed ? 'Not done' : o.doneBy ? `${heroInText(o.doneBy.hero)} (${nameOf(o.doneBy.seat)}), round ${o.completedRound}` : 'Done',
    })),
    { what: 'Rounds', value: String(state.round) },
    { what: 'Hope left', value: `${state.hope} of ${state.maxHope}` },
    { what: 'Cards left', value: String(state.playerDeck.length) },
    { what: 'Havens lost', value: fallen.length ? andList(fallen.map(placeInText)) : 'None' },
  ];
  const [at] = useSteps('fate.end', hold ? null : String(state.seed), [{ ms: LAST_MOVE_MS }, { ms: HEADLINE_MS }, { ms: REASON_MS }, ...rows.map(() => ({ ms: ROW_MS })), { ms: 0 }]);
  const [away, setAway] = useState(false);
  const open = !hold && at > 0 && !away;
  const ready = at >= rows.length + 3;

  useEffect(() => { if (!hold && at > 0) onTold(); }, [hold, at > 0]);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { panel.current?.querySelector('[data-now]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [at]);
  useEffect(() => {
    if (!open || !ready) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setAway(true); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, ready]);

  if (hold || at === 0) return null;
  if (away) return <button type="button" className="fotf-btn is-go fotf-see-end" onClick={() => setAway(false)}><Trophy size={18} aria-hidden="true" /> See the result</button>;
  return (
    <div className="fotf-end" data-won={won || undefined} role="dialog" aria-modal="true" aria-label={won ? 'You did it!' : 'The Shadow has won'}>
      <div ref={panel}>
        <img src={won ? FOTF_ASSETS.minis.oneRing : FOTF_ASSETS.minis.baradDur} alt="" />
        <h2>{won ? 'You did it!' : 'The Shadow has won'}</h2>
        {at > 1 && <p>{state.endReason}{won ? ' Middle-earth is free.' : done.length ? ` ${done.length} of ${quests.length} quests ${done.length === 1 ? 'was' : 'were'} done.` : ''}</p>}
        <dl>
          {rows.map((r, i) => (
            <div key={r.what} data-shown={at > i + 2 || undefined} data-now={at === i + 3 || undefined}>
              <dt>{r.good !== undefined && <i aria-hidden="true">{r.good ? '★' : '☆'}</i>}{r.what}</dt><dd>{r.value}</dd>
            </div>
          ))}
        </dl>
        {ready && (
          <footer data-now>
            {next}
            <button type="button" className="fotf-btn" onClick={() => setAway(true)}>Look at the board</button>
          </footer>
        )}
      </div>
    </div>
  );
};
