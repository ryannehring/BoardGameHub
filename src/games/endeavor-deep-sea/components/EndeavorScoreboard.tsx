import React from 'react';
import { DISC_ART } from '../assets';
import { scenarioFor } from '../data';
import type { EndeavorState } from '../types';

export const EndGameScoreboard: React.FC<{ game: EndeavorState; onAgain: () => void }> = ({
  game,
  onAgain,
}) => {
  const scenario = scenarioFor(game);
  return (
    <div className="eds-card eds-scoreboard">
      <h2>
        {game.coopResult
          ? game.coopResult.won
            ? 'Mission Accomplished!'
            : 'Mission Incomplete'
          : 'Expedition Complete — Final Scores'}
      </h2>

      {game.coopResult ? (
        <div className="eds-coop-summary">
          <p>
            Achieved <b>{game.coopResult.achieved}</b> of <b>{game.coopResult.needed}</b> required goals:
          </p>
          <div className="eds-coop-list">
            {game.coopResult.details.map((d, i) => (
              <div key={i} className={`eds-coop-row ${d.met ? 'is-met' : ''}`}>
                <span>
                  {d.met ? '✓ ' : '✗ '}
                  {d.title}
                </span>
                <b>
                  {d.note ?? `${d.current} / ${d.target}`}
                </b>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="eds-score-table">
        <div className="eds-score-row is-head">
          <span>Institute</span>
          <span>Tracks</span>
          <span>Impact</span>
          <span>Jrnl + T5</span>
          <span>Goals</span>
          <span>Left</span>
          <span>Total</span>
        </div>
        {game.scores.map((row, idx) => {
          const p = game.players[row.seat];
          if (!p) return null;
          return (
            <div key={row.seat} className={`eds-score-row ${idx === 0 ? 'is-winner' : ''}`}>
              <span className="eds-score-who">
                <img src={DISC_ART[p.faction]} alt="" className="eds-tiny-tok" />
                <b>
                  #{idx + 1} {p.name}
                </b>
              </span>
              <span>{row.attributes}</span>
              <span>{row.impact}</span>
              <span>{row.journals + row.tier5}</span>
              <span>{row.goals.reduce((a, b) => a + b, 0)}</span>
              <span>{row.leftovers}</span>
              <b className="eds-score-tot">{row.total} VP</b>
            </div>
          );
        })}
      </div>

      <p className="eds-muted">Scenario: {scenario.name}</p>
      <button type="button" className="eds-go" onClick={onAgain}>
        New Expedition
      </button>
    </div>
  );
};
