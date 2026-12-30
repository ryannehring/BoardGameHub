import React, { useEffect, useState } from 'react';
import { mascotArt } from './assets';
import { MASCOTS, MASCOT_IDS, SIDE_BETS } from './data';
import { ODDS_PARTS, countOdds, oddsPart, type LiveOdds, type RaceEnd } from './odds';
import type { RaceView } from './playback';
import { placeWord, sideBetProgress, statusOf } from './tally';
import type { DerbyState } from './types';

function useLiveOdds(state: DerbyState, idle: boolean): LiveOdds | null {
  const key = `${state.seed}-${state.race}`;
  const [odds, setOdds] = useState<{ key: string; now: LiveOdds } | null>(null);
  useEffect(() => {
    if (!idle) return;
    const ends: RaceEnd[] = [];
    let part = 0;
    let timer = window.setTimeout(function slice() {
      ends.push(...oddsPart(state, part++));
      if (part < ODDS_PARTS) timer = window.setTimeout(slice, 12);
      else setOdds({ key, now: countOdds(ends) });
    }, 50);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, state.flipSeq, idle]);
  return odds?.key === key ? odds.now : null;
}

export const OddsBoard: React.FC<{ state: DerbyState; view: RaceView }> = ({ state, view }) => {
  const odds = useLiveOdds(state, !view.busy && state.phase === 'racing');
  const sb = sideBetProgress(state.activeSideBet, view.runners, { ...state.facts, sideBetYes: view.sideBetYes });

  return (
    <div className="fd-odds-wrap">
      <div className="fd-odds-sb" data-state={sb.state}>
        <strong>{SIDE_BETS[state.activeSideBet].short}</strong>
        <span>{sb.text}{odds && sb.state === 'open' ? ` · ${odds.sideBetYesPct}% YES` : ''}</span>
      </div>
      <ol className="fd-odds" aria-label="Live mascot standings">
        {MASCOT_IDS.map((id) => {
          const r = view.runners[id];
          const chance = odds?.winPct[id] ?? 0;
          return (
            <li
              key={id}
              style={{ '--slip': MASCOTS[id].color } as React.CSSProperties}
              data-done={r.status !== 'racing' || undefined}
              data-dq={r.status === 'dq' || undefined}
            >
              <img src={mascotArt(id)} alt="" />
              <div>
                <p>
                  <strong>{MASCOTS[id].name}</strong>
                  {r.podiumPlace && <i>{placeWord(r.podiumPlace)}</i>}
                </p>
                <span>{statusOf(view.runners, id)}</span>
                {r.status === 'racing' && (
                  <span className="fd-chance">
                    <i style={{ width: `${chance}%` }} />
                    {odds && <b>{chance}% win</b>}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="fd-deck-meta">
        Deck: <b>{state.deck.length}</b> · Burned: <b>{state.burned.length}</b> · Flipped: <b>{state.flipped.length}</b>
      </p>
    </div>
  );
};
