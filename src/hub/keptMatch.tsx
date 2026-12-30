import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { GameMenuTheme } from './GameMenu';
import { getRoomCodeFromUrl, setUrlParams, type GameType } from './lanSync';
import { keep, kept, useLeaving } from './resume';
import { dealAgain, dealAnew, thisDeal } from './saved';
import './gameMenu.css';
import './tableCoach.css';

/*
 * A match without a room lives in this tab only: against the computer, or on one device for everybody. Phones
 * reload pages all the time (a finger pulls down, the browser needs the memory), so it is kept on the device.
 */

interface Kept<T> { match: T; over: boolean; deal?: number }

const matchKey = (game: GameType) => `bgh.match.${game}`;
/** This tab was in the middle of it, so a reload goes straight back to the table. */
const HERE = 'bgh.match.here';
const SAVE_EVERY_MS = 1000;

let onTheTable = false;
/** True while the match on the screen would still be there after leaving. */
export const matchIsKept = (): boolean => onTheTable;
function read<T>(game: GameType): Kept<T> | null {
  try {
    return JSON.parse(window.localStorage.getItem(matchKey(game)) ?? 'null');
  } catch {
    return null;
  }
}

function write(game: GameType, value: Kept<unknown> | null) {
  try {
    if (value) window.localStorage.setItem(matchKey(game), JSON.stringify(value));
    else window.localStorage.removeItem(matchKey(game));
  } catch {
    // Private browsing, or no room left: the match lasts until the page closes.
  }
}

/**
 * `match` is everything needed to go on, as plain data, and null in a room or while there is no match. After a
 * reload `goOn` gets it back at once. On a later visit it is offered: put the returned card at the top of the
 * first page. A match that was given up or replaced is gone, and so is one that is `over`, as soon as it is left.
 */
export function useKeptMatch<T>(game: GameType, match: T | null, { over, goOn, theme }: { over: boolean; goOn: (match: T) => void; theme?: GameMenuTheme }): React.ReactNode {
  const [found, setFound] = useState<Kept<T> | null>(() => (getRoomCodeFromUrl() ? null : read<T>(game)));
  const [reloaded] = useState(() => kept<string>(HERE) === game);
  const latest = useRef({ match, over });
  latest.current = { match, over };
  const playing = match !== null;
  // The link to a room that is closed or full is of no use any more: after a reload it would hide this match. It goes
  // before the table is drawn for the first time, because the address says how the table names what it remembers.
  if (playing && getRoomCodeFromUrl()) setUrlParams(game, null);
  const save = useCallback(() => {
    if (latest.current.match !== null) write(game, { ...latest.current, deal: thisDeal() });
  }, [game]);

  const carryOn = (old: Kept<T>) => {
    dealAgain(old.deal);
    goOn(old.match);
  };

  useLayoutEffect(() => {
    // Set again as soon as the match is on the table. If it cannot be shown, the next visit starts on the first page.
    keep(HERE, null);
    dealAnew();
    if (found && reloaded) carryOn(found);
    else if (found?.over) write(game, null);
  }, []);

  useEffect(() => {
    if (!playing) return;
    onTheTable = true;
    keep(HERE, game);
    setFound(null);
    return () => {
      onTheTable = false;
      keep(HERE, null);
      // Given up, or in a room now. Whoever only goes back to the hub finds it again.
      if (latest.current.match !== null) return save();
      write(game, null);
      dealAnew();
    };
  }, [playing, game, save]);

  const timer = useRef(0);
  useEffect(() => {
    if (!playing || timer.current) return;
    timer.current = window.setTimeout(() => { timer.current = 0; save(); }, SAVE_EVERY_MS);
  }, [match, over, playing, save]);
  useEffect(() => () => { window.clearTimeout(timer.current); timer.current = 0; }, []);
  useLeaving(save);

  if (playing || !found || found.over || reloaded) return null;
  return (
    <div className="tc-kept tc-theme" data-theme={theme}>
      <p><b>Your last game is still here.</b> A new one takes its place.</p>
      <button type="button" onClick={() => carryOn(found)}>Go on with it</button>
    </div>
  );
}
