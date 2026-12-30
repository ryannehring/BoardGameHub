import { aiStep, actorSeat, apply, isPrinted } from './engine';
import { wakhanStep } from './wakhan';
import type { Action, PamirState } from './types';

/** Notes how many lines this step has told: a step can hold several moves, such as a card and what follows from it. */
function noted(before: PamirState, after: PamirState): PamirState {
  return after === before || !isPrinted(before) ? after : { ...after, fresh: (after.told ?? 0) - (before.told ?? 0) };
}

/** One step of whichever computer has to act now. The same state while the table waits for a person. */
export function computerStep(state: PamirState): PamirState {
  const seat = actorSeat(state);
  const person = seat === null ? undefined : state.players[seat];
  if (!person?.ai) return state;
  return noted(state, person.wakhan ? wakhanStep(state) : aiStep(state));
}

/** A move of the person in this seat. The same state if somebody else is to act by the time it arrives. */
export function personStep(state: PamirState, seat: number | null, action: Action): PamirState {
  if (seat === null || actorSeat(state) !== seat || state.players[seat]!.ai) return state;
  return noted(state, apply(state, action));
}

/** The same for two tables on which the same thing is to be decided. */
export const stepOf = (state: PamirState): string => {
  const person = state.players[state.active]!;
  return [
    state.seed, state.turn ?? state.checks, state.active, state.actionsTaken, state.asked ?? 0, Boolean(state.prompt), state.pending?.pile, person.hand.length, person.court.length, person.used.length,
    state.wakhan?.ask?.cardId, state.over,
  ].join();
};
