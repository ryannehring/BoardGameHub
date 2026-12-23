import { TERRAINS, TROOP_DEFS } from './data';
import {
  deployTroop,
  getTopTile,
  resolveCastleRetreat,
  resolveJumboDiscard,
  resolveVolcanoPickDest,
  resolveVolcanoPickEnemy,
} from './toyBattleEngine';
import type { ToyBattleState, ToyPendingAction, TroopTile } from './types';

/** Bases that answer the open troop or special-base effect. Empty when it needs no place. */
export function pendingBaseIds(pending: ToyPendingAction | null): string[] {
  switch (pending?.type) {
    case 'jumbo_discard':
    case 'castle_retreat':
      return pending.validTargetBaseIds;
    case 'volcano_erupt_pick_enemy':
      return pending.validEnemyBaseIds;
    case 'volcano_erupt_pick_dest':
      return pending.validDestBaseIds;
    default:
      return [];
  }
}

/** Answers the open effect with a base, or deploys the selected troop there. */
export function applyBaseChoice(state: ToyBattleState, tileId: string | null, baseId: string): ToyBattleState {
  switch (state.pending?.type) {
    case 'jumbo_discard':
      return resolveJumboDiscard(state, baseId);
    case 'castle_retreat':
      return resolveCastleRetreat(state, baseId);
    case 'volcano_erupt_pick_enemy':
      return resolveVolcanoPickEnemy(state, baseId);
    case 'volcano_erupt_pick_dest':
      return resolveVolcanoPickDest(state, baseId);
    default:
      return tileId ? deployTroop(state, tileId, baseId) : state;
  }
}

const troopLabel = (tile: TroopTile) => `${TROOP_DEFS[tile.kind].name} (${TROOP_DEFS[tile.kind].badge})`;
const troops = (count: number) => `${count} ${count === 1 ? 'troop' : 'troops'}`;

const FOLLOW_UP: Record<ToyPendingAction['type'], string> = {
  jumbo_discard: 'Then knock out an enemy next to it',
  capn_extra_deploy: 'Then place 1 more troop',
  castle_retreat: 'Then you may call a troop back',
  cemetery_revive: 'Then you may revive a troop',
  volcano_erupt_pick_enemy: 'Then you may push an enemy',
  volcano_erupt_pick_dest: 'Then choose where it goes',
};

/**
 * What choosing this base does, for the confirm step on a phone. Random and unseen troops are
 * only counted, never named.
 */
export function describeBaseChoice(
  state: ToyBattleState,
  tileId: string | null,
  baseId: string
): { action: string; lines: string[] } {
  const seat = state.currentPlayerIndex;
  const rival = seat === 0 ? 1 : 0;
  const base = TERRAINS[state.terrainId].bases.find((b) => b.id === baseId)!;
  const top = getTopTile(state, baseId);
  const pending = state.pending?.type;
  const tile = state.players[seat].rack.find((t) => t.id === tileId);
  const next = applyBaseChoice(state, tileId, baseId);
  const lines: string[] = [];
  let action = 'Choose this base';

  if (pending === 'jumbo_discard' && top) action = `Knock out ${troopLabel(top)}`;
  else if (pending === 'castle_retreat' && top) action = `Call back ${troopLabel(top)}`;
  else if (pending === 'volcano_erupt_pick_enemy' && top) action = `Push ${troopLabel(top)}`;
  else if (pending === 'volcano_erupt_pick_dest') {
    action = 'Push it here';
    if (top) lines.push(`Covers ${top.ownerIndex === seat ? 'your' : 'enemy'} ${troopLabel(top)}`);
  } else if (tile) {
    action = `Place ${troopLabel(tile)}`;
    if (base.hqOwner === rival) return { action, lines: ['Takes the enemy HQ and wins the game'] };
    if (top) lines.push(top.ownerIndex === seat ? `On top of your ${troopLabel(top)}` : `Covers enemy ${troopLabel(top)}`);
    const drawn = next.players[seat].rack.length - (state.players[seat].rack.length - 1);
    if (drawn > 0) lines.push(`Draws ${troops(drawn)}`);
    if (next.players[rival].rack.length < state.players[rival].rack.length) lines.push('Zaps 1 random troop from the enemy rack');
    const pinned = next.players[rival].pinnedTileId;
    if (pinned && pinned !== state.players[rival].pinnedTileId) lines.push('Pins 1 enemy troop for a turn');
    if (state.specialBasesEnabled && base.special === 'metalx_shield') lines.push('Troop powers do not work here');
  }

  const uncovered = pending === 'jumbo_discard' || pending === 'castle_retreat' || pending === 'volcano_erupt_pick_enemy'
    ? state.baseStacks[baseId][state.baseStacks[baseId].length - 2]
    : undefined;
  if (uncovered) lines.push(`Uncovers ${uncovered.ownerIndex === seat ? 'your' : 'enemy'} ${troopLabel(uncovered)}`);
  for (const idx of [seat, rival] as const) {
    const medals = next.players[idx].medals - state.players[idx].medals;
    if (medals > 0) lines.unshift(`${idx === seat ? 'You win' : 'Your rival wins'} ${medals} ${medals === 1 ? 'medal' : 'medals'}`);
  }
  if (next.pending && next.pending.type !== pending) lines.push(FOLLOW_UP[next.pending.type]);
  return { action, lines };
}
