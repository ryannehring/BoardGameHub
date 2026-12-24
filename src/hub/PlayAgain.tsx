import React, { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import { listNames } from './words';
import './partyLobby.css';

export interface RematchVote {
  yes: number;
  of: number;
  /** Who has not answered yet. */
  waitingFor: readonly string[];
  /** Somebody else is looking on. */
  newcomer: boolean;
}

/** Another device is here without a seat in this match: often somebody who came late. They get one when the waiting room opens again. */
export const hasNewcomer = ({ here, lobby, seatOwners }: {
  here: readonly string[] | null; lobby: { hostClientId: string } | null; seatOwners: Readonly<Record<string, string>>;
}): boolean => Boolean(here?.some((id) => id !== lobby?.hostClientId && !Object.values(seatOwners).includes(id)));

const LET_IN = 'Is somebody new here? “Change who plays” lets them in.';

/**
 * The next match starts once everybody who is still here has asked for it, so nobody's result vanishes
 * because somebody else was quicker.
 */
export function useRematchVote({ open, people, votes, newcomer, delay, start }: {
  /** The match is over and everybody has seen how it ended. */
  open: boolean;
  people: readonly { id: string; name: string }[];
  votes: readonly string[];
  newcomer: boolean;
  /** How long this device waits before it starts the match. Null: another one does it. */
  delay: number | null;
  start: () => void;
}): RematchVote {
  const undecided = people.filter((p) => !votes.includes(p.id));
  const all = open && people.length > 0 && undecided.length === 0;
  const run = useRef(start);
  run.current = start;
  useEffect(() => {
    if (!all || delay === null) return;
    const timer = window.setTimeout(() => run.current(), 1200 + delay);
    return () => window.clearTimeout(timer);
  }, [all, delay]);
  return { yes: people.length - undecided.length, of: people.length, waitingFor: undecided.map((p) => p.name), newcomer };
}

/** For the shared screen: where to tap, and how many already have. `absent`: people who have left, for whom the computer plays. */
export const rematchText = ({ yes, of, newcomer }: RematchVote, absent: readonly string[] = []) =>
  `One more? Tap “Play again” on your phone. ${yes} of ${of} so far.${absent.length ? ` The computer plays for ${listNames(absent)}.` : ''}${newcomer ? ` ${LET_IN}` : ''}`;

/** The buttons under a final result, on a player's own screen. Without a `vote` there is nobody to wait for. */
export const PlayAgain: React.FC<{
  vote: RematchVote | null;
  voted: boolean;
  /** This player may start without the others. */
  canStart: boolean;
  onVote: () => void;
  onStart: () => void;
  onReopen?: () => void;
}> = ({ vote, voted, canStart, onVote, onStart, onReopen }) => (
  <div className="pl-again">
    {vote && voted
      ? <p role="status"><Check size={22} aria-hidden="true" /> {vote.waitingFor.length ? `Waiting for ${listNames(vote.waitingFor)}` : 'Here we go!'}</p>
      : <button type="button" className="pl-btn is-go" onClick={vote ? onVote : onStart}>Play again</button>}
    {vote && voted && canStart && vote.waitingFor.length > 0 && <button type="button" className="pl-btn" onClick={onStart}>Start without waiting</button>}
    {onReopen && <button type="button" className="pl-btn is-quiet" onClick={onReopen}>Change who plays</button>}
    {onReopen && vote?.newcomer && <small>{LET_IN}</small>}
  </div>
);
