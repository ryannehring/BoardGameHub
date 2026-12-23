import { TROOP_DEFS } from './data';
import { canPlayerDraw, getTopTile } from './toyBattleEngine';
import type { ToyBattleState } from './types';

export interface TvPrompt {
  title: string;
  text: string;
  playerIndex: 0 | 1 | null;
}

/** What the table is waiting for, from public facts only. Nothing here may depend on what is in a rack. */
export function tvPrompt(state: ToyBattleState): TvPrompt {
  if (state.winnerIndex !== null) {
    return state.winnerIndex === 'draw'
      ? { title: 'The battle is a draw', text: state.winReason ?? '', playerIndex: null }
      : { title: `${state.players[state.winnerIndex].name} wins!`, text: state.winReason ?? '', playerIndex: state.winnerIndex };
  }
  const playerIndex = state.currentPlayerIndex;
  const { name } = state.players[playerIndex];
  const p = state.pending;
  switch (p?.type) {
    case 'jumbo_discard':
      return { title: `${name} can knock out an enemy`, text: 'Jumbo hits one of the glowing troops next to it.', playerIndex };
    case 'capn_extra_deploy':
      return { title: `${name} can place 1 more troop`, text: 'Cap’n brings a friend along.', playerIndex };
    case 'castle_retreat':
      return { title: `${name} can call a troop back`, text: 'Choosing one of the glowing troops for the rack.', playerIndex };
    case 'cemetery_revive':
      return { title: `${name} can revive a troop`, text: 'Choosing from the discard pile.', playerIndex };
    case 'volcano_erupt_pick_enemy':
      return { title: `${name} can push an enemy`, text: 'Choosing one of the glowing troops by the crater.', playerIndex };
    case 'volcano_erupt_pick_dest': {
      const pushed = getTopTile(state, p.enemyBaseId);
      return {
        title: `${name} pushes ${pushed ? TROOP_DEFS[pushed.kind].name : 'a troop'}`,
        text: 'Choosing one of the glowing bases.',
        playerIndex,
      };
    }
    default:
      return {
        title: `${name}’s turn`,
        text: canPlayerDraw(state, playerIndex) ? 'Placing a troop, or drawing 2 from the bag.' : 'Placing a troop.',
        playerIndex,
      };
  }
}

/** One short line under each squad on the TV. */
export function seatStatus(state: ToyBattleState, playerIndex: 0 | 1): string {
  if (state.winnerIndex !== null) return state.winnerIndex === playerIndex ? 'Winner' : '';
  if (state.currentPlayerIndex !== playerIndex) return 'Waiting';
  return state.pending ? 'Choosing on their phone' : 'Taking a turn';
}
