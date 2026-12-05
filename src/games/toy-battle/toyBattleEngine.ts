import { shuffleArray } from '../../hub/random';
import { TERRAINS, TROOP_DEFS, TROOP_LIST } from './data';
import {
  BaseNodeDef,
  ToyBattleConfig,
  ToyBattleLogEntry,
  ToyBattlePlayerState,
  ToyBattleState,
  TroopTile,
} from './types';

export const MAX_RACK_SIZE = 8;

function cloneToyState(state: ToyBattleState): ToyBattleState {
  return structuredClone(state);
}

function addToyLog(
  state: ToyBattleState,
  category: ToyBattleLogEntry['category'],
  message: string
): void {
  state.log.unshift({
    id: `tb_${state.turn}_${state.log.length}`,
    turn: state.turn,
    category,
    message,
  });
  if (state.log.length > 120) state.log.length = 120;
}

function buildArmyTiles(
  ownerIndex: 0 | 1,
  rng: () => number
): TroopTile[] {
  const tiles: TroopTile[] = [];
  let seq = 0;
  for (const def of TROOP_LIST) {
    for (let i = 0; i < def.countInArmy; i++) {
      seq += 1;
      tiles.push({
        id: `t${ownerIndex}_${def.kind}_${seq}`,
        kind: def.kind,
        ownerIndex,
      });
    }
  }
  return shuffleArray(tiles, rng);
}

export function createToyBattleGame(
  config: ToyBattleConfig,
  rng: () => number = Math.random
): ToyBattleState {
  const terrain = TERRAINS[config.terrainId];
  const hq1 = terrain.bases.find((b) => b.hqOwner === 0)!;
  const hq2 = terrain.bases.find((b) => b.hqOwner === 1)!;

  const buildPlayer = (
    idx: 0 | 1,
    cfg: ToyBattleConfig['players'][0],
    hqId: string,
    color: string
  ): ToyBattlePlayerState => {
    const reserve = buildArmyTiles(idx, rng);
    const rack = reserve.splice(0, 3); // 3 starting troops on rack
    return {
      id: `p_${idx + 1}`,
      name: cfg.name.trim() || (idx === 0 ? 'Blue Squad' : 'Red Squad'),
      isAi: Boolean(cfg.isAi),
      color,
      hqBaseId: hqId,
      rack,
      reserve,
      discard: [],
      medals: 0,
    };
  };

  const baseStacks: Record<string, TroopTile[]> = {};
  for (const b of terrain.bases) {
    baseStacks[b.id] = [];
  }

  const state: ToyBattleState = {
    turn: 1,
    terrainId: terrain.id,
    medalGoal: terrain.medalGoal,
    currentPlayerIndex: 0,
    players: [
      buildPlayer(0, config.players[0], hq1.id, '#38bdf8'),
      buildPlayer(1, config.players[1], hq2.id, '#f43f5e'),
    ],
    baseStacks,
    claimedRegions: {},
    pending: null,
    winnerIndex: null,
    winReason: null,
    log: [],
  };

  addToyLog(
    state,
    'system',
    `Toy Battle started on ${terrain.name}! Capture the enemy HQ or reach ${terrain.medalGoal} Medals to win!`
  );

  return state;
}

export function getTopTile(
  state: ToyBattleState,
  baseId: string
): TroopTile | null {
  const stack = state.baseStacks[baseId];
  if (!stack || stack.length === 0) return null;
  return stack[stack.length - 1];
}

export function getBaseController(
  state: ToyBattleState,
  baseId: string
): 0 | 1 | null {
  const top = getTopTile(state, baseId);
  if (top) return top.ownerIndex;
  const terrain = TERRAINS[state.terrainId];
  const node = terrain.bases.find((b) => b.id === baseId);
  if (node?.hqOwner !== undefined) return node.hqOwner;
  return null;
}

// Official Supply Line Rule:
// Returns all base IDs reachable via an unbroken chain of bases currently controlled by playerIndex starting from their HQ.
export function getConnectedTargetableBaseIds(
  state: ToyBattleState,
  playerIndex: 0 | 1
): Set<string> {
  const terrain = TERRAINS[state.terrainId];
  const nodeMap = new Map<string, BaseNodeDef>(
    terrain.bases.map((b) => [b.id, b])
  );
  const hqId = state.players[playerIndex].hqBaseId;

  const controlledVisited = new Set<string>([hqId]);
  const queue: string[] = [hqId];
  const reachable = new Set<string>();

  while (queue.length > 0) {
    const currId = queue.shift()!;
    const node = nodeMap.get(currId);
    if (!node) continue;

    for (const nbId of node.neighbors) {
      reachable.add(nbId);
      const nbNode = nodeMap.get(nbId);
      if (!nbNode || nbNode.hqOwner !== undefined) continue;
      const top = getTopTile(state, nbId);
      if (top && top.ownerIndex === playerIndex && !controlledVisited.has(nbId)) {
        controlledVisited.add(nbId);
        queue.push(nbId);
      }
    }
  }

  // Own HQ can never be targeted
  reachable.delete(hqId);
  return reachable;
}

export function canTroopCoverTarget(
  tile: TroopTile,
  targetTop: TroopTile | null,
  playerIndex: 0 | 1
): boolean {
  if (!targetTop) return true; // Empty base
  if (targetTop.ownerIndex === playerIndex) return true; // Reinforce own base

  // Enemy-controlled base: Kwak beats all AND loses to all; otherwise strict strength > enemy strength
  if (tile.kind === 'kwak' || targetTop.kind === 'kwak') return true;
  const myStr = TROOP_DEFS[tile.kind].strength ?? 0;
  const oppStr = TROOP_DEFS[targetTop.kind].strength ?? 0;
  return myStr > oppStr;
}

export function getValidTargetBaseIds(
  state: ToyBattleState,
  playerIndex: 0 | 1,
  tile: TroopTile
): string[] {
  const terrain = TERRAINS[state.terrainId];
  const myHq = state.players[playerIndex].hqBaseId;
  const enemyHq = state.players[playerIndex === 0 ? 1 : 0].hqBaseId;
  const connected = getConnectedTargetableBaseIds(state, playerIndex);

  const valid: string[] = [];
  for (const base of terrain.bases) {
    if (base.id === myHq) continue;

    if (base.id === enemyHq) {
      // Enemy HQ ALWAYS requires a connected path (even for Hook!)
      if (connected.has(enemyHq)) valid.push(enemyHq);
      continue;
    }

    // Hook (4) ignores connection rule on non-HQ bases!
    const inSupply = tile.kind === 'hook' || connected.has(base.id);
    if (!inSupply) continue;

    const top = getTopTile(state, base.id);
    if (canTroopCoverTarget(tile, top, playerIndex)) {
      valid.push(base.id);
    }
  }

  return valid;
}

export function canPlayerDraw(
  state: ToyBattleState,
  playerIndex: 0 | 1
): boolean {
  const p = state.players[playerIndex];
  return p.reserve.length > 0 && p.rack.length < MAX_RACK_SIZE;
}

export function hasAnyLegalDeploy(
  state: ToyBattleState,
  playerIndex: 0 | 1
): boolean {
  const p = state.players[playerIndex];
  return p.rack.some(
    (tile) => getValidTargetBaseIds(state, playerIndex, tile).length > 0
  );
}

function drawTilesForPlayer(
  state: ToyBattleState,
  playerIndex: 0 | 1,
  count: number
): number {
  const p = state.players[playerIndex];
  let drawn = 0;
  while (drawn < count && p.reserve.length > 0 && p.rack.length < MAX_RACK_SIZE) {
    p.rack.push(p.reserve.shift()!);
    drawn += 1;
  }
  return drawn;
}

function checkRegionMedals(state: ToyBattleState): void {
  if (state.winnerIndex !== null) return;
  const terrain = TERRAINS[state.terrainId];

  for (const region of terrain.regions) {
    if (state.claimedRegions[region.id] !== undefined) continue;

    for (const pidx of [0, 1] as const) {
      const ownsAll = region.borderBaseIds.every((bid) => {
        const top = getTopTile(state, bid);
        return top !== null && top.ownerIndex === pidx;
      });
      if (ownsAll) {
        state.claimedRegions[region.id] = pidx;
        state.players[pidx].medals += region.medals;
        addToyLog(
          state,
          'medal',
          `${state.players[pidx].name} surrounded ${region.name} and claimed ${region.medals} Medal(s)! (Total: ${state.players[pidx].medals}/${state.medalGoal})`
        );
        if (state.players[pidx].medals >= state.medalGoal) {
          state.winnerIndex = pidx;
          state.winReason = `MEDAL VICTORY! ${state.players[pidx].name} collected ${state.players[pidx].medals} Medals on ${terrain.name}!`;
          addToyLog(state, 'win', state.winReason);
          return;
        }
      }
    }
  }
}

function finishTurnAndAdvance(state: ToyBattleState): void {
  if (state.winnerIndex !== null) return;
  state.pending = null;
  const nextIdx: 0 | 1 = state.currentPlayerIndex === 0 ? 1 : 0;
  state.currentPlayerIndex = nextIdx;
  if (nextIdx === 0) state.turn += 1;

  // Check Depletion Win condition: if the incoming player cannot Draw AND cannot Deploy
  if (!canPlayerDraw(state, nextIdx) && !hasAnyLegalDeploy(state, nextIdx)) {
    const m0 = state.players[0].medals;
    const m1 = state.players[1].medals;
    if (m0 > m1) {
      state.winnerIndex = 0;
      state.winReason = `DEPLETION VICTORY! ${state.players[nextIdx].name} has no legal moves left. ${state.players[0].name} wins on Medals (${m0} vs ${m1})!`;
    } else if (m1 > m0) {
      state.winnerIndex = 1;
      state.winReason = `DEPLETION VICTORY! ${state.players[nextIdx].name} has no legal moves left. ${state.players[1].name} wins on Medals (${m1} vs ${m0})!`;
    } else {
      // Tiebreaker: total bases currently controlled
      const terrain = TERRAINS[state.terrainId];
      let b0 = 0;
      let b1 = 0;
      for (const b of terrain.bases) {
        if (b.hqOwner !== undefined) continue;
        const top = getTopTile(state, b.id);
        if (top?.ownerIndex === 0) b0++;
        else if (top?.ownerIndex === 1) b1++;
      }
      if (b0 > b1) {
        state.winnerIndex = 0;
        state.winReason = `TIEBREAKER VICTORY! Medals tied (${m0}-${m1}), ${state.players[0].name} controls more bases (${b0} vs ${b1})!`;
      } else if (b1 > b0) {
        state.winnerIndex = 1;
        state.winReason = `TIEBREAKER VICTORY! Medals tied (${m0}-${m1}), ${state.players[1].name} controls more bases (${b1} vs ${b0})!`;
      } else {
        state.winnerIndex = 'draw';
        state.winReason = `DRAW! No moves left and both squads are dead even on Medals (${m0}) and Bases (${b0})!`;
      }
    }
    addToyLog(state, 'win', state.winReason);
  }
}

export function drawTwoTroops(state: ToyBattleState): ToyBattleState {
  if (state.winnerIndex !== null || state.pending) return state;
  const pidx = state.currentPlayerIndex;
  if (!canPlayerDraw(state, pidx)) return state;

  const next = cloneToyState(state);
  const drawn = drawTilesForPlayer(next, pidx, 2);
  addToyLog(
    next,
    'draw',
    `${next.players[pidx].name} drew ${drawn} Troop(s) from Reserve (Rack: ${next.players[pidx].rack.length}/${MAX_RACK_SIZE}).`
  );
  finishTurnAndAdvance(next);
  return next;
}

export function deployTroop(
  state: ToyBattleState,
  tileId: string,
  targetBaseId: string,
  rng: () => number = Math.random
): ToyBattleState {
  if (state.winnerIndex !== null) return state;
  if (state.pending && state.pending.type !== 'capn_extra_deploy') return state;

  const pidx = state.currentPlayerIndex;
  const oppIdx: 0 | 1 = pidx === 0 ? 1 : 0;
  const player = state.players[pidx];
  const tile = player.rack.find((t) => t.id === tileId);
  if (!tile) return state;

  const validTargets = getValidTargetBaseIds(state, pidx, tile);
  if (!validTargets.includes(targetBaseId)) return state;

  const next = cloneToyState(state);
  const nextPlayer = next.players[pidx];
  const nextOpp = next.players[oppIdx];
  const tileIdx = nextPlayer.rack.findIndex((t) => t.id === tileId);
  const [placedTile] = nextPlayer.rack.splice(tileIdx, 1);
  const def = TROOP_DEFS[placedTile.kind];

  const wasCapnBonus = next.pending?.type === 'capn_extra_deploy';
  next.pending = null;

  const prevTop = getTopTile(next, targetBaseId);
  next.baseStacks[targetBaseId].push(placedTile);

  const terrain = TERRAINS[next.terrainId];
  const targetNode = terrain.bases.find((b) => b.id === targetBaseId)!;

  addToyLog(
    next,
    'deploy',
    `${nextPlayer.name} deployed ${def.emoji} ${def.name} (${def.badge}) to ${targetNode.label}${
      prevTop && prevTop.ownerIndex === oppIdx
        ? ` — crushed enemy ${TROOP_DEFS[prevTop.kind].name}!`
        : ''
    }${wasCapnBonus ? ' (Cap’n bonus!)' : ''}`
  );

  // 1. Check HQ Capture Victory!
  if (targetBaseId === nextOpp.hqBaseId) {
    next.winnerIndex = pidx;
    next.winReason = `HQ CAPTURED! ${nextPlayer.name}’s ${def.name} stormed ${nextOpp.name}’s Headquarters!`;
    addToyLog(next, 'win', next.winReason);
    return next;
  }

  // 2. Check Region Medal Claims!
  checkRegionMedals(next);
  if (next.winnerIndex !== null) return next;

  // 3. Trigger Troop Ability!
  switch (placedTile.kind) {
    case 'skully': {
      const drawn = drawTilesForPlayer(next, pidx, 2);
      if (drawn > 0) {
        addToyLog(
          next,
          'ability',
          `Skully (1) effect: ${nextPlayer.name} drew ${drawn} Troop(s)!`
        );
      }
      break;
    }
    case 'star': {
      const drawn = drawTilesForPlayer(next, pidx, 1);
      if (drawn > 0) {
        addToyLog(
          next,
          'ability',
          `Star (6) effect: ${nextPlayer.name} drew 1 Troop!`
        );
      }
      break;
    }
    case 'xb42': {
      if (nextOpp.rack.length > 0) {
        const randIdx = Math.floor(rng() * nextOpp.rack.length);
        const [zapped] = nextOpp.rack.splice(randIdx, 1);
        nextOpp.discard.push(zapped);
        addToyLog(
          next,
          'ability',
          `XB-42 (5) zapped ${TROOP_DEFS[zapped.kind].emoji} ${TROOP_DEFS[zapped.kind].name} (${TROOP_DEFS[zapped.kind].badge}) out of ${nextOpp.name}’s Rack!`
        );
      }
      break;
    }
    case 'jumbo': {
      const adjEnemyBases = targetNode.neighbors.filter((nbId) => {
        const top = getTopTile(next, nbId);
        return top !== null && top.ownerIndex === oppIdx;
      });
      if (adjEnemyBases.length > 0) {
        next.pending = {
          type: 'jumbo_discard',
          playerIndex: pidx,
          sourceBaseId: targetBaseId,
          validTargetBaseIds: adjEnemyBases,
        };
        return next;
      }
      break;
    }
    case 'capn': {
      if (hasAnyLegalDeploy(next, pidx)) {
        next.pending = {
          type: 'capn_extra_deploy',
          playerIndex: pidx,
        };
        addToyLog(
          next,
          'ability',
          `Cap'n (2) rallies the squad — ${nextPlayer.name} may deploy 1 extra Troop!`
        );
        return next;
      }
      break;
    }
    default:
      break;
  }

  finishTurnAndAdvance(next);
  return next;
}

export function resolveJumboDiscard(
  state: ToyBattleState,
  targetBaseId: string
): ToyBattleState {
  if (!state.pending || state.pending.type !== 'jumbo_discard') return state;
  if (!state.pending.validTargetBaseIds.includes(targetBaseId)) return state;

  const next = cloneToyState(state);
  const pidx = next.pending!.playerIndex;
  const oppIdx: 0 | 1 = pidx === 0 ? 1 : 0;

  const stack = next.baseStacks[targetBaseId];
  const popped = stack?.pop();
  if (popped) {
    next.players[oppIdx].discard.push(popped);
    const revealed = getTopTile(next, targetBaseId);
    addToyLog(
      next,
      'ability',
      `Jumbo (3) knocked enemy ${TROOP_DEFS[popped.kind].name} off ${targetBaseId.toUpperCase()}!${
        revealed
          ? ` (${TROOP_DEFS[revealed.kind].name} underneath is now exposed!)`
          : ''
      }`
    );
  }

  next.pending = null;
  checkRegionMedals(next);
  if (next.winnerIndex !== null) return next;

  finishTurnAndAdvance(next);
  return next;
}

export function skipPendingToyAction(state: ToyBattleState): ToyBattleState {
  if (!state.pending || state.winnerIndex !== null) return state;
  const next = cloneToyState(state);
  finishTurnAndAdvance(next);
  return next;
}

// === TACTICAL AI BOT FOR SOLO PLAY ===
export function takeAiTurn(
  state: ToyBattleState,
  rng: () => number = Math.random
): ToyBattleState {
  if (state.winnerIndex !== null) return state;
  const pidx = state.currentPlayerIndex;
  const oppIdx: 0 | 1 = pidx === 0 ? 1 : 0;
  const ai = state.players[pidx];
  const opp = state.players[oppIdx];
  const terrain = TERRAINS[state.terrainId];

  // If pending Jumbo discard: pick highest-strength adjacent enemy troop (or one blocking a region!)
  if (state.pending?.type === 'jumbo_discard') {
    let bestTarget = state.pending.validTargetBaseIds[0];
    let bestScore = -1;
    for (const bid of state.pending.validTargetBaseIds) {
      const top = getTopTile(state, bid);
      const str = top ? TROOP_DEFS[top.kind].strength ?? 5 : 1;
      const distToMyHq = bid === terrain.bases[1].id ? 2 : 0;
      const score = str * 2 + distToMyHq;
      if (score > bestScore) {
        bestScore = score;
        bestTarget = bid;
      }
    }
    return resolveJumboDiscard(state, bestTarget);
  }

  // Evaluate every legal (tile, targetBase) pair
  let bestMove: { tileId: string; baseId: string; score: number } | null = null;

  for (const tile of ai.rack) {
    const targets = getValidTargetBaseIds(state, pidx, tile);
    const def = TROOP_DEFS[tile.kind];

    for (const baseId of targets) {
      let score = 0;

      // 1. Instant HQ Capture = INFINITE priority!
      if (baseId === opp.hqBaseId) {
        return deployTroop(state, tile.id, baseId, rng);
      }

      const top = getTopTile(state, baseId);
      // Covering an enemy troop
      if (top && top.ownerIndex === oppIdx) {
        const oppStr = TROOP_DEFS[top.kind].strength ?? 1;
        score += 6 + oppStr * 1.4;
        // Kwak crushing Roxy/Star is huge value!
        if (tile.kind === 'kwak' && oppStr >= 6) score += 9;
        // Avoid wasting Roxy (7) on an empty base or Skully if weaker options exist
        if (tile.kind === 'roxy' && oppStr <= 2) score -= 3;
      } else if (!top) {
        score += 4;
        // Don't waste Kwak or Roxy on empty base unless needed
        if (tile.kind === 'kwak') score -= 4;
        if (tile.kind === 'roxy') score -= 2;
      } else {
        // Covering own troop is usually weak unless upgrading Skully/Kwak
        score -= 4;
      }

      // 2. Check if this placement immediately completes an unclaimed Region!
      for (const reg of terrain.regions) {
        if (state.claimedRegions[reg.id] !== undefined) continue;
        if (!reg.borderBaseIds.includes(baseId)) continue;
        const ownedAfter = reg.borderBaseIds.filter((bid) => {
          if (bid === baseId) return true;
          const t = getTopTile(state, bid);
          return t !== null && t.ownerIndex === pidx;
        }).length;
        if (ownedAfter === reg.borderBaseIds.length) {
          score += 20 + reg.medals * 8;
        } else {
          score += ownedAfter * 2.2 + reg.medals;
        }
      }

      // 3. Advancing closer to Enemy HQ
      const node = terrain.bases.find((b) => b.id === baseId)!;
      const oppHqNode = terrain.bases.find((b) => b.id === opp.hqBaseId)!;
      const dist = Math.hypot(node.x - oppHqNode.x, node.y - oppHqNode.y);
      score += Math.max(0, (700 - dist) / 90);
      if (node.neighbors.includes(opp.hqBaseId)) {
        score += 7; // Threatening enemy HQ next turn!
      }

      // 4. Ability bonuses
      if (tile.kind === 'skully' && ai.rack.length <= 5 && ai.reserve.length > 0) {
        score += 4;
      }
      if (tile.kind === 'capn' && ai.rack.length >= 2) score += 4.5;
      if (tile.kind === 'xb42' && opp.rack.length > 0) score += 4;
      if (tile.kind === 'jumbo') {
        const adjEnemies = node.neighbors.filter(
          (nb) => getTopTile(state, nb)?.ownerIndex === oppIdx
        ).length;
        score += adjEnemies > 0 ? 6 : 0;
      }

      score += rng() * 0.4;
      if (!bestMove || score > bestMove.score) {
        bestMove = { tileId: tile.id, baseId, score };
      }
    }
  }

  // If Cap'n bonus active: deploy if decent move, else skip
  if (state.pending?.type === 'capn_extra_deploy') {
    if (bestMove && bestMove.score > 1) {
      return deployTroop(state, bestMove.tileId, bestMove.baseId, rng);
    }
    return skipPendingToyAction(state);
  }

  // Decide between Drawing 2 vs Deploying best move
  if (
    canPlayerDraw(state, pidx) &&
    (ai.rack.length <= 1 || !bestMove || (ai.rack.length <= 2 && bestMove.score < 8))
  ) {
    return drawTwoTroops(state);
  }

  if (bestMove) {
    return deployTroop(state, bestMove.tileId, bestMove.baseId, rng);
  }

  if (canPlayerDraw(state, pidx)) {
    return drawTwoTroops(state);
  }

  return state;
}
