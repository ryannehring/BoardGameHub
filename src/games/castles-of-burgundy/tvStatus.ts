import { getActivePlayer, getPlayer } from './cobEngine';
import { BUILDING_META, CATEGORY_META } from './data';
import type { CobGameState, CobPendingAction, CobPlayerState } from './types';
import type { PhoneTab } from './viewHelpers';

function pendingText(state: CobGameState, pending: CobPendingAction): string {
  switch (pending.type) {
    case 'choose_start_castle':
      return 'Choosing a space for the starting Castle.';
    case 'castle_free_action':
      return 'Castle bonus: one free action with any die value.';
    case 'white_die_action':
      return `White Castle: one action with the white die (${state.whiteDie}).`;
    case 'ship_choose_depot':
      return pending.firstDepotChosen === undefined
        ? 'Ship: choosing a Depot to load Goods from.'
        : `Ship: may also load from a Depot next to ${pending.firstDepotChosen}.`;
    case 'ship_choose_color':
      return 'Ship: choosing one type of Goods to take.';
    case 'building_take_tile':
      return `${BUILDING_META[pending.buildingType].name}: taking a free ${pending.allowedCategories
        .map((c) => CATEGORY_META[c].shortName)
        .join(' / ')} tile.`;
    case 'building_city_hall_place':
      return 'City Hall: placing a stored tile for free.';
    case 'building_warehouse_sell':
      return 'Warehouse: selling Goods for free.';
    case 'storage_replace':
      return 'Storage is full. Choosing a tile to discard.';
    case 'storage_trim':
      return 'Discarding down to 3 stored tiles.';
    case 'crane_choose':
      return 'Crane: choosing a building effect to use.';
    case 'geese_choose':
      return 'Geese: choosing a livestock type to score.';
    case 'shield_choose_player':
      return 'Shield: choosing whose Knowledge to share.';
    case 'shield_tribute':
      return 'Paying tribute for Shields.';
  }
}

/** Whose move the table is waiting for, and what they are doing. */
export function tvPrompt(state: CobGameState): { player: CobPlayerState | null; title: string; text: string } {
  if (state.gameOver) {
    const winners = state.winnerIds.map((id) => getPlayer(state, id).name).join(' & ');
    return { player: null, title: 'Game over', text: `${winners} ${state.winnerIds.length === 1 ? 'wins' : 'win'}!` };
  }
  const { pending } = state;
  const player = pending ? getPlayer(state, pending.playerId) : getActivePlayer(state);
  const title = `${player.name}'s turn`;
  if (pending) return { player, title, text: pendingText(state, pending) };
  const dice = player.dice.filter((d) => !d.used).map((d) => d.value);
  const text =
    dice.length === 2
      ? `Dice to use: ${dice[0]} and ${dice[1]}.`
      : dice.length === 1
      ? `One die left: ${dice[0]}.`
      : player.silverlings >= 2 && !player.boughtBlackMarketThisTurn
      ? 'Both dice are used. May still buy from the Black Market.'
      : 'Both dice are used. Ending the turn.';
  return { player, title, text };
}

export function seatStatus(state: CobGameState, player: CobPlayerState): string {
  if (state.gameOver) return state.winnerIds.includes(player.id) ? 'Winner' : '';
  if (state.pending) {
    if (state.pending.playerId === player.id) return 'Choosing';
  } else if (getActivePlayer(state).id === player.id) {
    return 'Playing';
  }
  const place = state.turnOrder.indexOf(player.id) - state.currentTurnIndex;
  return place < 0 ? 'Done this round' : place === 1 ? 'Next' : 'Waiting';
}

const moveKey = (s: CobGameState) =>
  JSON.stringify([s.seq, s.phaseIndex, s.roundInPhase, s.currentTurnIndex, s.pending]);

/**
 * Which view a phone in a TV room should show after the table changed: the Depots when this player's
 * choice is made there, their Estate once their own move is done, or null to leave the view alone.
 */
export function phoneViewAfter(
  prev: CobGameState | null,
  next: CobGameState,
  playerId: string
): PhoneTab | null {
  if (prev && moveKey(prev) === moveKey(next)) return null;
  const { pending } = next;
  if (pending?.playerId === playerId) {
    return pending.type === 'building_take_tile' || pending.type === 'ship_choose_depot' ? 'market' : 'estate';
  }
  if (!prev) return 'estate';
  return (prev.pending?.playerId ?? getActivePlayer(prev).id) === playerId ? 'estate' : null;
}
