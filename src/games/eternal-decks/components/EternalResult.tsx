import React from 'react';
import { Check, Eye } from 'lucide-react';
import { NextGame } from '../../../hub/tableRoom';
import { useAwaySeats } from '../../../hub/useAwaySeats';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { useSteps } from '../../../hub/useSteps';
import { listNames } from '../../../hub/words';
import { ED_ASSETS, PLAYER_COLORS } from '../data';
import { endText, goalCount, goalRows, reachedText } from '../tell';
import type { EternalState } from '../types';
import { THEME } from '../viewHelpers';

const FIRST_MS = 1100;
const NEXT_MS = 850;

/** The end for everybody at once: what the team has reached, one after the other, and then how it went. */
export function EternalResult({ state, me, lan, onAgain, onChange, onLook }: {
  state: EternalState;
  me: number | null;
  lan: ReturnType<typeof useLanRoom<EternalState>>;
  /** Without a room: the same match once more. */
  onAgain: () => void;
  /** Without a room: to the first page, with everything still chosen. */
  onChange?: () => void;
  onLook: () => void;
}) {
  const { what, now } = goalCount(state);
  const steps = [{ ms: FIRST_MS }, ...Array.from({ length: now }, () => ({ ms: NEXT_MS })), { ms: 0 }];
  const [at] = useSteps('eternal-decks.end', `${state.seed}/${state.eventSeq}`, steps);
  const over = at === steps.length - 1;
  const lit = Math.min(at, now);
  const { title, why, tip } = endText(state, me);
  const rows = goalRows(state);
  const away = useAwaySeats(lan.here, lan.seatOwners);
  const again = lan.lobby?.again ?? [];
  const activeSeats = state.players.filter((p) => lan.seatOwners[String(p.id)] && !away.has(String(p.id)));
  const readyNames = activeSeats.filter((p) => again.includes(lan.seatOwners[String(p.id)])).map((p) => p.name);
  const showWaiting = Boolean(lan.roomId && lan.controlledPlayerId && !again.includes(lan.clientId) && readyNames.length > 0);
  return (
    <section className="ed-end tc-theme" data-theme={THEME} data-won={(over && state.outcome === 'win') || undefined} role="dialog" aria-modal="true" aria-label="The result">
      <header role="status">
        <h2>{over ? title : `How many ${what} do you have?`}</h2>
        <div className="ed-end-row" role="img" aria-label={`${lit} of 4 ${what}`}>
          {PLAYER_COLORS.map((color, i) => <img key={color} src={what === 'Stars' ? ED_ASSETS.tokens.star : ED_ASSETS.tokens.key(color)} alt="" data-lit={i < lit || undefined} />)}
        </div>
      </header>
      <div className="ed-end-more" data-on={over || undefined} aria-hidden={!over}>
        <p>{why}{state.outcome === 'loss' && ` ${reachedText(state)}`}</p>
        {tip && <p>{tip}</p>}
        {what === 'Stars' && (
          <ul>
            {rows.map((row) => <li key={row.id} data-done={row.done || undefined}><span>{row.text}</span><b>{row.done ? <Check size={17} aria-label="lit" /> : row.progress}</b></li>)}
          </ul>
        )}
      </div>
      <footer>
        {over && (
          <>
            {showWaiting && (
              <p className="ed-end-waiting" role="status">
                {listNames(readyNames)} {readyNames.length === 1 ? 'wants' : 'want'} to play again ({readyNames.length} of {activeSeats.length}).
              </p>
            )}
            <NextGame lan={lan} seats={state.players.map(({ id, name }) => ({ id: String(id), name }))} onLocal={onAgain} theme={THEME} />
            <div>
              <button type="button" onClick={onLook}><Eye size={18} aria-hidden="true" /> Look at the table</button>
              {onChange && <button type="button" onClick={onChange}>Choose something else</button>}
            </div>
          </>
        )}
      </footer>
    </section>
  );
}
