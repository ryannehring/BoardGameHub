import React from 'react';
import { Check } from 'lucide-react';
import { FACTION_META, scenarioFor, SETBACKS } from '../data';
import { goalValueForPlayer } from '../engine';
import { goalText, pickedOption, teamGoals } from '../tell';
import type { TableView } from './parts';

/** One goal of the team, with how far it is */
export const TeamGoalLine: React.FC<{ goal: ReturnType<typeof teamGoals>[number]; hidden?: boolean }> = ({ goal, hidden = false }) => (
  <li className="eds-teamgoal" data-met={(goal.met && !hidden) || undefined}>
    <i aria-hidden="true">{goal.met && !hidden && <Check size={18} strokeWidth={3} />}</i>
    <div>
      <b>{goal.title}</b>
      <small>{goal.what}{goal.note ? `. ${goal.note}` : ''}</small>
      {!goal.note && <span className="eds-progress" style={{ '--part': hidden ? 0 : Math.min(1, goal.current / goal.target) } as React.CSSProperties} />}
    </div>
    {!goal.note && <strong>{hidden ? '' : `${goal.current} of ${goal.target}`}</strong>}
  </li>
);

/** What brings points at the end, or what the team has to reach, and the rules of the mission */
export const GoalsPanel: React.FC<{ view: TableView }> = ({ view }) => {
  const { state, me, inspect } = view;
  const scenario = scenarioFor(state);
  const team = state.mode === 'competitive' ? null : teamGoals(state);
  const rules = scenario.printed?.rules ?? [];
  return (
    <>
      {team ? (
        <>
          <p className="eds-lead">{state.players.length > 1 ? 'Together, you' : 'You'} need {state.coopDifficulty} of 7 goals. You have {team.filter((g) => g.met).length} right now.</p>
          <ul className="eds-teamgoals">{team.map((goal) => <TeamGoalLine key={goal.title} goal={goal} />)}</ul>
          {team.length < 7 && <p>A new goal comes at the start of {team.length === 6 ? 'the next round' : 'each of the next rounds'}. After round 3, every round begins with a setback.</p>}
          {state.triggeredSetbacks.length > 0 && (
            <>
              <h3>Setbacks so far</h3>
              <ul className="eds-plain">{SETBACKS.filter((s) => state.triggeredSetbacks.includes(s.id)).map((s) => <li key={s.id}><b>{s.title}.</b> {s.description}</li>)}</ul>
            </>
          )}
        </>
      ) : (
        <ul className="eds-goals">
          {scenario.goals.map((goal) => {
            const values = state.players.map((p) => goalValueForPlayer(state, p.id, goal));
            const best = Math.max(...values);
            const picked = pickedOption(state, goal);
            return (
              <li key={goal.id}>
                <b>{goal.title}{picked ? `, ${picked.label.toLowerCase()}` : ''}</b>
                <p>{goalText(goal, state.mode, state.players.length, picked)}</p>
                <ul className="eds-counts">
                  {state.players.map((p) => (
                    <li key={p.id} data-best={(best > 0 && values[p.id] === best) || undefined}><i style={{ background: FACTION_META[p.faction].color }} />{p.id === me ? 'You' : p.name} <b>{values[p.id]}</b></li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
      <h3>Rules of this mission</h3>
      {rules.length > 0 ? <ul className="eds-plain">{rules.map((rule) => <li key={rule}>{rule}</li>)}</ul> : <p>This mission has no rules of its own.</p>}
      <button type="button" className="eds-btn" onClick={() => inspect({ kind: 'mission' })}>Show the mission sheet</button>
    </>
  );
};
