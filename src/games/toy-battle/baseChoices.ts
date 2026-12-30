import { TERRAINS, TROOP_DEFS } from './data';
import {
  counted,
  deployTroop,
  getTopTile,
  hasNoTroops,
  isHqInReach,
  resolveCastleRetreat,
  resolveJumboDiscard,
  resolveVolcanoPickDest,
  resolveVolcanoPickEnemy,
  rivalOf,
  troopLabel,
} from './toyBattleEngine';
import type { BaseNodeDef, ToyBattleState, ToyPendingAction, TroopKind, TroopTile } from './types';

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

const FOLLOW_UP: Record<ToyPendingAction['type'], string> = {
  jumbo_discard: 'Then you may knock out an enemy',
  capn_extra_deploy: 'Then you may place 1 more troop',
  castle_retreat: 'Then you may take a troop back',
  cemetery_revive: 'Then you may take back a lost troop',
  volcano_erupt_pick_enemy: 'Then you may push an enemy away',
  volcano_erupt_pick_dest: 'Then you choose where it goes',
};
/** What a special base brings once Jumbo or Cap’n on it is done, or null when nothing would come of it. */
function later(state: ToyBattleState, base: BaseNodeDef, seat: 0 | 1): string | null {
  const [me, them] = [state.players[seat], state.players[rivalOf(seat)]];
  switch (state.specialBasesEnabled ? base.special : undefined) {
    case 'castle_retreat':
      return 'After that, take a troop back';
    case 'cemetery_revive':
      return me.discard.length > 0 ? 'After that, take back a lost troop' : null;
    case 'volcano_erupt':
      return base.neighbors.some((id) => getTopTile(state, id)?.ownerIndex === rivalOf(seat)) ? 'After that, push an enemy away' : null;
    case 'clouds_draw':
      return me.reserve.length > 0 ? 'After that you draw 1 troop' : null;
    case 'battlefield_pin':
      return them.rack.length > 0 ? `After that, 1 of ${them.name}’s troops is locked` : null;
    default:
      return null;
  }
}

/** How the match ends with this move, once everybody can see that the other player has no troops left. */
export function finalScore(next: ToyBattleState, seat: 0 | 1): string | null {
  const { winnerIndex: winner, players } = next;
  if (winner === null || winner === 'draw' || players[winner].medals >= next.medalGoal || !hasNoTroops(next, rivalOf(seat))) return null;
  const [mine, theirs] = [players[seat].medals, players[rivalOf(seat)].medals];
  if (mine === theirs) return `Ends the match ${mine} to ${theirs}, and you win the tie`;
  return `Ends the match: you ${winner === seat ? 'win' : 'lose'} ${mine} to ${theirs}`;
}

const HAS_TRICK: ReadonlySet<TroopKind> = new Set(['skully', 'capn', 'jumbo', 'xb42', 'star']);

/** "Trick: draw 1 troop" */
export const trickOf = (kind: TroopKind): string => {
  const { shortEffect } = TROOP_DEFS[kind];
  return HAS_TRICK.has(kind) ? `Trick: ${shortEffect.charAt(0).toLowerCase()}${shortEffect.slice(1)}` : shortEffect;
};

/**
 * What choosing this base does, for the step before it is done. Random and unseen troops are only counted,
 * never named.
 */
export function describeBaseChoice(
  state: ToyBattleState,
  tileId: string | null,
  baseId: string
): { question: string; action: string; lines: string[] } {
  const seat = state.currentPlayerIndex;
  const rival = rivalOf(seat);
  const them = state.players[rival].name;
  const base = TERRAINS[state.terrainId].bases.find((b) => b.id === baseId)!;
  const top = getTopTile(state, baseId);
  const pending = state.pending?.type;
  const tile = state.players[seat].rack.find((t) => t.id === tileId);
  const next = applyBaseChoice(state, tileId, baseId);
  const whose = (t: TroopTile) => `${t.ownerIndex === seat ? 'your' : `${them}’s`} ${troopLabel(t)}`;
  const nameOf = (t: TroopTile) => TROOP_DEFS[t.kind].name;
  const lines: string[] = [];
  let question = 'This base?';
  let action = 'Choose this base';

  if (pending === 'jumbo_discard' && top) {
    question = `Knock out ${nameOf(top)}?`;
    action = `Knock out ${troopLabel(top)}`;
  } else if (pending === 'castle_retreat' && top) {
    question = `Take ${nameOf(top)} back into your hand?`;
    action = `Take ${troopLabel(top)} back`;
  } else if (pending === 'volcano_erupt_pick_enemy' && top) {
    question = `Push ${nameOf(top)} away?`;
    action = `Push ${troopLabel(top)}`;
  } else if (state.pending?.type === 'volcano_erupt_pick_dest') {
    const pushed = getTopTile(state, state.pending.enemyBaseId);
    question = `Push ${pushed ? nameOf(pushed) : 'it'} here?`;
    action = 'Push it here';
    if (top) lines.push(`Covers ${whose(top)}`);
  } else if (tile) {
    question = `Put ${nameOf(tile)} here?`;
    action = `Place ${troopLabel(tile)}`;
    if (base.hqOwner === rival) {
      return { question: `Walk into ${them}’s headquarters?`, action, lines: ['You win the match at once'] };
    }
    if (top) lines.push(top.ownerIndex === seat ? `Goes on top of ${whose(top)}` : `Covers ${whose(top)}`);
    const drawn = next.players[seat].rack.length - (state.players[seat].rack.length - 1);
    if (drawn > 0) lines.push(`You draw ${counted(drawn, 'troop')}`);
    if (next.players[rival].rack.length < state.players[rival].rack.length) lines.push(`Shoots 1 random troop out of ${them}’s hand`);
    const pinned = next.players[rival].pinnedTileId;
    if (pinned && pinned !== state.players[rival].pinnedTileId) lines.push(`Locks 1 of ${them}’s troops for a turn`);
    if (state.specialBasesEnabled && base.special === 'metalx_shield' && HAS_TRICK.has(tile.kind)) lines.push(`${nameOf(tile)}’s trick does not work here`);
  }

  if (pending === 'jumbo_discard' || pending === 'castle_retreat' || pending === 'volcano_erupt_pick_enemy') {
    const uncovered = state.baseStacks[baseId][state.baseStacks[baseId].length - 2];
    lines.push(uncovered ? `Then ${whose(uncovered)} under it holds the base` : 'Then this base is empty');
  }
  for (const idx of [seat, rival] as const) {
    const medals = next.players[idx].medals - state.players[idx].medals;
    if (medals > 0) {
      lines.unshift(`${idx === seat ? 'You win' : `${them} wins`} ${counted(medals, 'medal')}${next.winnerIndex === idx && next.players[idx].medals >= state.medalGoal ? ' and the match!' : ''}`);
    }
  }
  const end = finalScore(next, seat);
  if (end) lines.push(end);
  if (next.pending && next.pending.type !== pending) lines.push(FOLLOW_UP[next.pending.type]);
  const then = tile && (next.pending?.type === 'capn_extra_deploy' || next.pending?.type === 'jumbo_discard') ? later(next, base, seat) : null;
  if (then) lines.push(then);
  if (next.winnerIndex === null) {
    const wasOpen = isHqInReach(state, seat);
    const isOpen = isHqInReach(next, seat);
    if (wasOpen && !isOpen) lines.push(`Keeps ${them} out of your headquarters`);
    else if (isOpen && !next.pending) lines.push(wasOpen ? `${them} can still walk into your headquarters!` : `Lets ${them} walk into your headquarters!`);
  }
  if (tile && lines.length === 0) lines.push('You hold this base then');
  return { question, action, lines };
}
