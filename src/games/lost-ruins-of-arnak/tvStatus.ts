import { choiceText } from './story';
import type { ArnakState } from './types';

/** One short line under each explorer on the TV. The prompt on top has the detail. */
export function seatStatus(state: ArnakState, idx: number): string {
  // Who has won is told by the final count, not here.
  if (state.gameOver) return 'Finished';
  if (state.players[idx].passed) return 'Passed this round';
  if (idx !== state.turn.player) return 'Waiting';
  return state.pending ? 'Making a choice' : state.turn.mainDone ? 'Finishing the turn' : 'Choosing an action';
}

/** Whose turn it is and what they are doing. The TV shows it; the phones act on it. */
export function tvPrompt(state: ArnakState): { title: string; text: string; player: number | null } {
  if (state.gameOver) return { title: 'The last round is over', text: 'Now the points are counted.', player: null };
  const player = state.turn.player;
  const text = state.pending
    ? choiceText(state.pending).replace(/^./, (c) => c.toUpperCase()) + '.'
    : state.players[player].isAi
    ? `The computer is ${state.turn.mainDone ? 'finishing the turn' : 'choosing an action'}.`
    : state.turn.mainDone
    ? 'The action is done. What still glows on the phone is free to use.'
    : 'One action on the phone: go to a site, overcome a guardian, research, buy or play a card, or pass.';
  return { title: `${state.players[player].name}’s turn`, text, player };
}
