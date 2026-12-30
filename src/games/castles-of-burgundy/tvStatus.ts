import { getActivePlayer, getPlayer } from './cobEngine';
import { canBuyTile, pendingWords, turnText } from './turnWords';
import type { CobGameState, CobPlayerState } from './types';

/** Whose move the table is waiting for, and what they are doing. The winner is only named once the points are counted. */
export function tvPrompt(state: CobGameState, counted = true): { player: CobPlayerState | null; title: string; text: string } {
  if (state.gameOver) return { player: null, title: 'The match is over', text: counted ? turnText(state, null) : 'The points are counted now.' };
  const { pending } = state;
  const player = pending ? getPlayer(state, pending.playerId) : getActivePlayer(state);
  const title = `${player.name}'s turn`;
  if (pending) {
    const { doing } = pendingWords(state, pending);
    return { player, title, text: `${doing[0].toUpperCase()}${doing.slice(1)}.` };
  }
  const dice = player.dice.filter((d) => !d.used).map((d) => d.value);
  const text =
    dice.length === 2
      ? `Dice to use: ${dice[0]} and ${dice[1]}.`
      : dice.length === 1
      ? `One die left: ${dice[0]}.`
      : canBuyTile(state, player)
      ? 'Both dice are used. A tile from the Black Market is still possible.'
      : `Both dice are used. ${player.name} can end the turn.`;
  return { player, title, text };
}

export function seatStatus(state: CobGameState, player: CobPlayerState, counted = true): string {
  if (state.gameOver) return counted && state.winnerIds.includes(player.id) ? 'Winner' : '';
  if (state.pending) {
    if (state.pending.playerId === player.id) return 'Choosing';
  } else if (getActivePlayer(state).id === player.id) {
    return 'Playing';
  }
  const place = state.turnOrder.indexOf(player.id) - state.currentTurnIndex;
  return place < 0 ? 'Done' : place === 1 ? 'Next' : 'Waiting';
}

/** The points to show for a player: the final ones once they are counted. */
export const pointsOf = (state: CobGameState, player: CobPlayerState, counted: boolean): number =>
  (counted && state.finalScores?.find((s) => s.playerId === player.id)?.totalVp) || player.vp;
