import React, { useEffect, useRef, useState } from 'react';
import { mascotArt } from './assets';
import { MASCOTS, MASCOT_IDS } from './data';
import { ODDS_PARTS, countOdds, oddsPart, type LiveOdds, type RaceEnd } from './odds';
import { isFaceDown, type RaceView } from './playback';
import { ORDINALS, rankOf, statusOf } from './RaceTrack';
import { FormChips } from './SlipStand';
import type { DerbyState, RaceCard } from './types';

/**
 * Cards that have come up, as far as this screen has shown them. While a flip plays, the state
 * already knows how it ends, so this stays with the last quiet moment plus the card on show.
 */
export function useUsedCards(state: DerbyState | null, view: RaceView | null): readonly RaceCard[] {
  const key = state ? `${state.seed}-${state.race}` : '';
  const quiet = useRef<{ key: string; used: readonly RaceCard[] }>({ key: '', used: [] });
  if (!state || !view) return [];
  if (!view.busy || !view.flip) {
    quiet.current = { key, used: state.flipped };
    return state.flipped;
  }
  const { card } = view.flip;
  const before = quiet.current.key === key ? quiet.current.used : state.flipped.filter((c) => c.id !== card.id);
  return isFaceDown(view) ? before : [...before, card];
}

/** The chances on the board, worked out in small slices while nothing moves, so no animation waits for them. */
function useLiveOdds(state: DerbyState, idle: boolean): LiveOdds | null {
  const race = `${state.seed}-${state.race}`;
  const [odds, setOdds] = useState<{ race: string; now: LiveOdds } | null>(null);
  useEffect(() => {
    if (!idle) return;
    const ends: RaceEnd[] = [];
    let part = 0;
    let timer = window.setTimeout(function slice() {
      ends.push(...oddsPart(state, part++));
      if (part < ODDS_PARTS) timer = window.setTimeout(slice, 12);
      else setOdds({ race, now: countOdds(state, ends) });
    }, 60);
    return () => window.clearTimeout(timer);
    // Peeking and burying change nothing about the chances.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [race, state.flipSeq, idle]);
  return odds?.race === race ? odds.now : null;
}

/** Each mascot's chances right now, from what the whole table can see. In lane order, so rows never jump. */
export const OddsBoard: React.FC<{ state: DerbyState; view: RaceView; used: readonly RaceCard[] }> = ({ state, view, used }) => {
  const odds = useLiveOdds(state, !view.busy && state.phase === 'racing');
  // With a winner over the line, the chances of winning mean nothing any more.
  const won = MASCOT_IDS.some((id) => view.runners[id].place === 1);
  const fits = odds && (odds.racingFor === 'second') === won ? odds : null;
  return (
    <ol className="fd-odds" aria-label="Live chances">
      {MASCOT_IDS.map((id) => {
        const rank = rankOf(view.runners, id);
        const r = view.runners[id];
        const chance = fits?.percent[id] ?? 0;
        return (
          <li key={id} style={{ '--slip': MASCOTS[id].color } as React.CSSProperties} data-rank={rank ?? undefined} data-done={r.place !== null || undefined}>
            <img src={mascotArt(id, r.place !== null ? 'cheer' : r.down ? 'fall' : 'stand')} alt="" />
            <div>
              <p><strong>{MASCOTS[id].name}</strong> {rank && <i>{ORDINALS[rank]}</i>}</p>
              <span>{statusOf(view.runners, id)}</span>
              {r.place === null && (
                <>
                  <span className="fd-chance"><i style={{ width: `${chance}%` }} />{fits && <b>{chance}% {won ? 'for second' : 'to win'}</b>}</span>
                  <FormChips id={id} news={state.news} used={used} />
                </>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
};
