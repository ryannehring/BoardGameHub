import { TROOP_DEFS } from './data';
import { drawCount, outcome } from './story';
import { canPlayerDraw, getTopTile, hasNoTroops, rivalOf } from './toyBattleEngine';
import type { ToyBattleState } from './types';

export interface TvPrompt {
  title: string;
  text: string;
  playerIndex: 0 | 1 | null;
}

/** What the table is waiting for, from public facts only. Nothing here may depend on what is in a hand. */
export function tvPrompt(state: ToyBattleState): TvPrompt {
  const end = outcome(state, null);
  if (end) return { title: end.title, text: end.reason, playerIndex: state.winnerIndex === 'draw' ? null : state.winnerIndex };
  const playerIndex = state.currentPlayerIndex;
  const { name } = state.players[playerIndex];
  const p = state.pending;
  switch (p?.type) {
    case 'jumbo_discard':
      return { title: `${name} can knock out an enemy`, text: 'Picking one of the marked troops beside Jumbo.', playerIndex };
    case 'capn_extra_deploy':
      return { title: `${name} can place 1 more troop`, text: 'Cap’n brings a friend.', playerIndex };
    case 'castle_retreat':
      return { title: `${name} can take a troop back`, text: 'Picking one of the marked troops for their hand.', playerIndex };
    case 'cemetery_revive':
      return { title: `${name} can take back a lost troop`, text: 'Picking one of the troops that were knocked out or shot.', playerIndex };
    case 'volcano_erupt_pick_enemy':
      return { title: `${name} can push an enemy away`, text: 'Picking one of the marked troops beside the crater.', playerIndex };
    case 'volcano_erupt_pick_dest': {
      const pushed = getTopTile(state, p.enemyBaseId);
      return {
        title: `${name} pushes ${pushed ? TROOP_DEFS[pushed.kind].name : 'a troop'}`,
        text: 'Picking one of the marked bases.',
        playerIndex,
      };
    }
    default:
      return {
        title: `${name}’s turn`,
        text: [
          canPlayerDraw(state, playerIndex) ? `Placing a troop, or drawing ${drawCount(state, playerIndex)} from the bag.` : 'Placing a troop.',
          ...(hasNoTroops(state, rivalOf(playerIndex)) ? [`${state.players[rivalOf(playerIndex)].name} has no troops left, so this is the last turn.`] : []),
        ].join(' '),
        playerIndex,
      };
  }
}

/** One short line under each squad on the TV. */
export function seatStatus(state: ToyBattleState, playerIndex: 0 | 1): string {
  const { isAi, standIn } = state.players[playerIndex];
  if (state.winnerIndex !== null) return state.winnerIndex === playerIndex ? 'Winner' : '';
  if (standIn) return 'Away. The computer plays for them.';
  if (state.currentPlayerIndex !== playerIndex) return 'Waiting';
  return state.pending && !isAi ? 'Choosing on their phone' : 'Taking a turn';
}
