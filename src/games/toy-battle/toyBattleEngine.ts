import {
  generateCryptoSeed,
  nextStateRandom,
  resolveGameSeed,
  shuffleArray,
} from '../../hub/random';
import { distinctNames } from '../../hub/words';
import { TERRAINS, TROOP_DEFS, TROOP_LIST } from './data';
import {
  BaseNodeDef,
  ToyBattleConfig,
  ToyBattleHappening,
  ToyBattleLogEntry,
  ToyBattlePlayerState,
  ToyBattleState,
  ToyPendingAction,
  TroopTile,
} from './types';

export const MAX_RACK_SIZE = 8;
export const REMOVED_AT_SETUP = 4;
/** More than the longest chain of Cap'ns in one turn needs. */
const EVENTS_KEPT = 48;

export const rivalOf = (playerIndex: 0 | 1): 0 | 1 => (playerIndex === 0 ? 1 : 0);
/** Empty hand and empty bag, which everybody can see: the match ends as soon as this player has to move. */
export const hasNoTroops = (state: ToyBattleState, seat: 0 | 1): boolean =>
  state.players[seat].rack.length === 0 && state.players[seat].reserve.length === 0;
/** "Skully (1)" */
export function troopLabel(tile: TroopTile): string {
  const { name, badge } = TROOP_DEFS[tile.kind];
  return badge ? `${name} (${badge})` : name;
}
/** "1 medal", "2 medals" */
export const counted = (n: number, thing: string): string => `${n} ${thing}${n === 1 ? '' : 's'}`;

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
  if (state.log.length > 140) state.log.length = 140;
}

function addToyEvent(state: ToyBattleState, happening: ToyBattleHappening): void {
  const events = (state.events ??= []);
  events.push({
    ...happening,
    id: (events[events.length - 1]?.id ?? 0) + 1,
    move: state.turn * 2 + (state.currentPlayerIndex === state.startingPlayerIndex ? 0 : 1),
    by: state.currentPlayerIndex,
  });
  if (events.length > EVENTS_KEPT) events.splice(0, events.length - EVENTS_KEPT);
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
  customRng?: () => number
): ToyBattleState {
  const seed = config.seed != null ? resolveGameSeed(config.seed) : generateCryptoSeed();
  const rngHolder = { seed, rng: seed >>> 0 };
  const rng = customRng ?? (() => nextStateRandom(rngHolder));
  const terrain = TERRAINS[config.terrainId];
  const blueHqs = terrain.bases.filter((b) => b.hqOwner === 0).map((b) => b.id);
  const redHqs = terrain.bases.filter((b) => b.hqOwner === 1).map((b) => b.id);

  // Official Workshop Lua setup: randomly pick starter (unless explicitly provided)
  const starterIdx: 0 | 1 =
    config.startingPlayerIndex !== undefined
      ? config.startingPlayerIndex
      : rng() < 0.5
      ? 0
      : 1;

  const specialBasesEnabled = config.specialBasesEnabled ?? true;

  const buildPlayer = (
    idx: 0 | 1,
    cfg: ToyBattleConfig['players'][0],
    hqIds: string[],
    color: string
  ): ToyBattlePlayerState => {
    const reserve = buildArmyTiles(idx, rng);
    // Official rule: remove 4 random troops face-down to box (24 -> 20 active)
    reserve.splice(0, REMOVED_AT_SETUP);
    // Official rule: starter draws 3 troops; second player draws 4 troops
    const startCount = idx === starterIdx ? 3 : 4;
    const rack = reserve.splice(0, startCount);

    return {
      id: `p_${idx + 1}`,
      name: cfg.name.trim() || (idx === 0 ? 'Blue Squad' : 'Red Squad'),
      isAi: Boolean(cfg.isAi),
      color,
      hqBaseId: hqIds[0],
      hqBaseIds: hqIds,
      rack,
      reserve,
      discard: [],
      removedCount: REMOVED_AT_SETUP,
      pinnedTileId: null,
      medals: 0,
    };
  };

  const baseStacks: Record<string, TroopTile[]> = {};
  for (const b of terrain.bases) {
    baseStacks[b.id] = [];
  }

  const state: ToyBattleState = {
    seed: rngHolder.seed,
    rng: rngHolder.rng,
    turn: 1,
    terrainId: terrain.id,
    medalGoal: terrain.medalGoal,
    specialBasesEnabled,
    startingPlayerIndex: starterIdx,
    currentPlayerIndex: starterIdx,
    players: [
      buildPlayer(0, config.players[0], blueHqs, '#38bdf8'),
      buildPlayer(1, config.players[1], redHqs, '#f43f5e'),
    ],
    baseStacks,
    claimedRegions: {},
    pending: null,
    winnerIndex: null,
    winReason: null,
    lastPlayedBaseId: null,
    events: [],
    log: [],
  };

  const starterName = state.players[starterIdx].name;
  const secondName = state.players[starterIdx === 0 ? 1 : 0].name;

  addToyLog(
    state,
    'system',
    `How to win: take the enemy headquarters, or be first to ${terrain.medalGoal} medals. ${starterName} goes first with 3 troops, ${secondName} starts with 4.${specialBasesEnabled ? '' : ' Special bases do nothing in this match.'}`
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

/**
 * Official Supply Line Rule (supports 1 or 2 HQs such as Caribbean Sea & Tropical Pool):
 * Returns all slot IDs reachable via a continuous chain of bases controlled by playerIndex
 * starting from ANY of their HQs.
 */
export function getConnectedTargetableBaseIds(
  state: ToyBattleState,
  playerIndex: 0 | 1
): Set<string> {
  const terrain = TERRAINS[state.terrainId];
  const nodeMap = new Map<string, BaseNodeDef>(
    terrain.bases.map((b) => [b.id, b])
  );
  const myHqIds = state.players[playerIndex].hqBaseIds;
  const myHqSet = new Set(myHqIds);

  const controlledVisited = new Set<string>(myHqIds);
  const queue: string[] = [...myHqIds];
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

  for (const hq of myHqSet) reachable.delete(hq);
  return reachable;
}

/** Whether the rival's line leads to this player's headquarters, so that the next troop could walk in. */
export function isHqInReach(state: ToyBattleState, playerIndex: 0 | 1): boolean {
  const reach = getConnectedTargetableBaseIds(state, rivalOf(playerIndex));
  return state.players[playerIndex].hqBaseIds.some((id) => reach.has(id));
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

/** Checks Tropical Pool buoy strength restrictions (occurs BEFORE placement) */
export function satisfiesBaseRestriction(
  state: ToyBattleState,
  base: BaseNodeDef,
  tile: TroopTile
): boolean {
  if (!state.specialBasesEnabled) return true;
  if (base.special !== 'pool_limit' || !base.allowedStrengths?.length) return true;
  const str = TROOP_DEFS[tile.kind].strength;
  if (str === null) return base.allowsJoker === true; // Pool buoys refuse Kwak; Croisette piers admit it
  return base.allowedStrengths.includes(str);
}

export function getValidTargetBaseIds(
  state: ToyBattleState,
  playerIndex: 0 | 1,
  tile: TroopTile
): string[] {
  const player = state.players[playerIndex];
  // Battlefield Sniper Pin: pinned tile cannot be placed this turn
  if (player.pinnedTileId === tile.id) return [];

  const terrain = TERRAINS[state.terrainId];
  const myHqSet = new Set(player.hqBaseIds);
  const enemyHqSet = new Set(state.players[playerIndex === 0 ? 1 : 0].hqBaseIds);
  const connected = getConnectedTargetableBaseIds(state, playerIndex);

  const valid: string[] = [];
  for (const base of terrain.bases) {
    if (myHqSet.has(base.id)) continue;

    // Pre-placement restriction (Tropical Pool buoys & 6/7 HQs)
    if (!satisfiesBaseRestriction(state, base, tile)) continue;

    if (enemyHqSet.has(base.id)) {
      // Enemy HQ ALWAYS requires a connected path (even for Hook!)
      if (connected.has(base.id)) valid.push(base.id);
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
      const ownsAll = region.borderBaseIds.every(
        (bid) => getBaseController(state, bid) === pidx
      );
      if (ownsAll) {
        const player = state.players[pidx];
        state.claimedRegions[region.id] = pidx;
        player.medals += region.medals;
        addToyEvent(state, { kind: 'medals', owner: pidx, regionId: region.id, count: region.medals });
        addToyLog(state, 'medal', `${player.name} won ${counted(region.medals, 'medal')} and has ${player.medals} now.`);
        if (player.medals >= state.medalGoal) {
          state.winnerIndex = pidx;
          state.winReason = `${player.name} is first to ${state.medalGoal} medals.`;
          addToyEvent(state, { kind: 'won', owner: pidx, how: 'medals' });
          addToyLog(state, 'win', `${player.name} wins! ${state.winReason}`);
          return;
        }
      }
    }
  }
}

/**
 * Processes queued Special Base effects AFTER all Troop effects have finished
 * (official rulebook order on Page 1 of Player Aid!).
 */
function processDeferredSpecialBases(
  state: ToyBattleState,
  pidx: 0 | 1,
  queue: string[],
  rng: () => number
): boolean {
  if (!state.specialBasesEnabled || queue.length === 0 || state.winnerIndex !== null) {
    return false;
  }

  const terrain = TERRAINS[state.terrainId];
  const oppIdx: 0 | 1 = pidx === 0 ? 1 : 0;
  const player = state.players[pidx];
  const opp = state.players[oppIdx];

  const remaining = [...queue];
  while (remaining.length > 0) {
    const baseId = remaining.shift()!;
    const node = terrain.bases.find((b) => b.id === baseId);
    if (!node?.special) continue;

    switch (node.special) {
      case 'clouds_draw': {
        const drawn = drawTilesForPlayer(state, pidx, 1);
        if (drawn > 0) {
          addToyEvent(state, { kind: 'drew', count: 1 });
          addToyLog(state, 'ability', `${terrain.id === 'croisette' ? 'Ice cream' : 'Rainbow star'}: ${player.name} drew 1 troop.`);
        }
        break;
      }

      case 'battlefield_pin': {
        if (opp.rack.length > 0) {
          const candidates = opp.rack.filter((t) => t.id !== opp.pinnedTileId);
          const pool = candidates.length > 0 ? candidates : opp.rack;
          const picked = pool[Math.floor(rng() * pool.length)];
          opp.pinnedTileId = picked.id;
          addToyEvent(state, { kind: 'pinned' });
          addToyLog(state, 'ability', `${player.name} locked one of ${opp.name}’s troops for ${opp.name}’s next turn.`);
        }
        break;
      }

      case 'castle_retreat': {
        if (player.rack.length < MAX_RACK_SIZE) {
          const retreatable = terrain.bases
            .filter((b) => {
              if (b.hqOwner !== undefined || b.id === baseId) return false;
              const top = getTopTile(state, b.id);
              return top !== null && top.ownerIndex === pidx;
            })
            .map((b) => b.id);
          if (retreatable.length > 0) {
            state.pending = {
              type: 'castle_retreat',
              playerIndex: pidx,
              sourceBaseId: baseId,
              validTargetBaseIds: retreatable,
              deferredSpecialBaseIds: remaining,
            };
            return true;
          }
        }
        break;
      }

      case 'cemetery_revive': {
        if (player.rack.length < MAX_RACK_SIZE && player.discard.length > 0) {
          state.pending = {
            type: 'cemetery_revive',
            playerIndex: pidx,
            sourceBaseId: baseId,
            deferredSpecialBaseIds: remaining,
          };
          return true;
        }
        break;
      }

      case 'volcano_erupt': {
        const adjEnemyBases = node.neighbors.filter((nbId) => {
          const nb = terrain.bases.find((b) => b.id === nbId);
          if (!nb || nb.hqOwner !== undefined) return false;
          const top = getTopTile(state, nbId);
          if (!top || top.ownerIndex !== oppIdx) return false;
          // Must have at least 1 valid adjacent non-HQ destination base
          return nb.neighbors.some((destId) => {
            const dNode = terrain.bases.find((x) => x.id === destId);
            return dNode && dNode.hqOwner === undefined;
          });
        });
        if (adjEnemyBases.length > 0) {
          state.pending = {
            type: 'volcano_erupt_pick_enemy',
            playerIndex: pidx,
            sourceBaseId: baseId,
            validEnemyBaseIds: adjEnemyBases,
            deferredSpecialBaseIds: remaining,
          };
          return true;
        }
        break;
      }

      default:
        break;
    }
  }

  return false;
}

function finishTurnAndAdvance(state: ToyBattleState): void {
  if (state.winnerIndex !== null) return;
  const endingPlayerIdx = state.currentPlayerIndex;
  // Unpin Battlefield Sniper lock at the end of the pinned player's turn!
  if (state.players[endingPlayerIdx].pinnedTileId !== null) {
    state.players[endingPlayerIdx].pinnedTileId = null;
  }

  state.pending = null;
  const nextIdx: 0 | 1 = endingPlayerIdx === 0 ? 1 : 0;
  state.currentPlayerIndex = nextIdx;
  if (nextIdx === state.startingPlayerIndex) state.turn += 1;

  // Official Depletion End-of-Game Rule (Page 6):
  // If incoming player cannot Draw AND cannot Deploy, compare Medals; in a tie, the player who couldn't act LOSES!
  if (!canPlayerDraw(state, nextIdx) && !hasAnyLegalDeploy(state, nextIdx)) {
    const otherIdx = rivalOf(nextIdx);
    const stuck = state.players[nextIdx];
    const other = state.players[otherIdx];
    const tied = stuck.medals === other.medals;
    const winnerIdx = stuck.medals > other.medals ? nextIdx : otherIdx;
    const winner = state.players[winnerIdx];
    state.winnerIndex = winnerIdx;
    state.winReason = `${stuck.name} can neither draw nor place a troop. ${
      tied
        ? `The medals are tied at ${stuck.medals}, so ${winner.name} wins.`
        : `${winner.name} has more medals (${winner.medals} to ${state.players[rivalOf(winnerIdx)].medals}).`
    }`;
    addToyEvent(state, { kind: 'won', owner: winnerIdx, how: tied ? 'tie' : 'stuck' });
    addToyLog(state, 'win', `${winner.name} wins! ${state.winReason}`);
  }
}

export function drawTwoTroops(state: ToyBattleState): ToyBattleState {
  if (state.winnerIndex !== null || state.pending) return state;
  const pidx = state.currentPlayerIndex;
  if (!canPlayerDraw(state, pidx)) return state;

  const next = cloneToyState(state);
  const drawn = drawTilesForPlayer(next, pidx, 2);
  next.lastPlayedBaseId = null;
  addToyEvent(next, { kind: 'drew', count: drawn });
  addToyLog(next, 'draw', `${next.players[pidx].name} drew ${counted(drawn, 'troop')}.`);
  finishTurnAndAdvance(next);
  return next;
}

export function deployTroop(
  state: ToyBattleState,
  tileId: string,
  targetBaseId: string,
  customRng?: () => number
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
  const rng = customRng ?? (() => nextStateRandom(next));
  const nextPlayer = next.players[pidx];
  const nextOpp = next.players[oppIdx];
  const tileIdx = nextPlayer.rack.findIndex((t) => t.id === tileId);
  const [placedTile] = nextPlayer.rack.splice(tileIdx, 1);
  const def = TROOP_DEFS[placedTile.kind];

  const wasCapnBonus = next.pending?.type === 'capn_extra_deploy';
  const deferredSpecials = [
    ...(next.pending?.deferredSpecialBaseIds ?? []),
  ];
  next.pending = null;

  const prevTop = getTopTile(next, targetBaseId);
  next.baseStacks[targetBaseId].push(placedTile);
  next.lastPlayedBaseId = targetBaseId;

  const terrain = TERRAINS[next.terrainId];
  const targetNode = terrain.bases.find((b) => b.id === targetBaseId)!;

  // Queue this base's special effect (if any) to resolve AFTER all troop effects
  if (
    next.specialBasesEnabled &&
    targetNode.special &&
    targetNode.special !== 'pool_limit' &&
    targetNode.special !== 'metalx_shield'
  ) {
    deferredSpecials.push(targetBaseId);
  }

  addToyEvent(next, {
    kind: 'placed',
    tile: placedTile,
    baseId: targetBaseId,
    ...(prevTop && { covered: prevTop }),
    ...(wasCapnBonus && { extra: true }),
  });

  // 1. Check Multi-HQ Capture Victory!
  if (nextOpp.hqBaseIds.includes(targetBaseId)) {
    next.winnerIndex = pidx;
    next.winReason = `${nextPlayer.name}’s ${def.name} took ${nextOpp.name}’s headquarters.`;
    addToyEvent(next, { kind: 'won', owner: pidx, how: 'hq', tile: placedTile });
    addToyLog(next, 'win', `${nextPlayer.name} wins! ${next.winReason}`);
    return next;
  }

  const who = `${nextPlayer.name}${wasCapnBonus ? ' also' : ''}`;
  addToyLog(
    next,
    'deploy',
    !prevTop
      ? `${who} placed ${troopLabel(placedTile)}.`
      : prevTop.ownerIndex === oppIdx
      ? `${who} covered ${nextOpp.name}’s ${troopLabel(prevTop)} with ${troopLabel(placedTile)}.`
      : `${who} placed ${troopLabel(placedTile)} on top of their own ${troopLabel(prevTop)}.`
  );

  // 2. Check Region Medal Claims!
  checkRegionMedals(next);
  if (next.winnerIndex !== null) return next;

  // 3. Station Metal-X Anti-Effect Shield check
  const shielded = next.specialBasesEnabled && targetNode.special === 'metalx_shield';
  if (shielded && placedTile.kind !== 'roxy' && placedTile.kind !== 'kwak' && placedTile.kind !== 'hook') {
    addToyLog(next, 'ability', `Tricks do not work on that base, so ${def.name} did nothing more.`);
  }

  // 4. Trigger Troop Ability (unless blocked by Metal-X Shield)
  if (!shielded) {
    switch (placedTile.kind) {
      case 'skully': {
        const drawn = drawTilesForPlayer(next, pidx, 2);
        if (drawn > 0) {
          addToyEvent(next, { kind: 'drew', count: drawn });
          addToyLog(next, 'ability', `Skully: ${nextPlayer.name} drew ${counted(drawn, 'troop')}.`);
        }
        break;
      }
      case 'star': {
        const drawn = drawTilesForPlayer(next, pidx, 1);
        if (drawn > 0) {
          addToyEvent(next, { kind: 'drew', count: 1 });
          addToyLog(next, 'ability', `Star: ${nextPlayer.name} drew 1 troop.`);
        }
        break;
      }
      case 'xb42': {
        if (nextOpp.rack.length > 0) {
          const randIdx = Math.floor(rng() * nextOpp.rack.length);
          const [zapped] = nextOpp.rack.splice(randIdx, 1);
          if (nextOpp.pinnedTileId === zapped.id) nextOpp.pinnedTileId = null;
          nextOpp.discard.push(zapped);
          addToyEvent(next, { kind: 'shot', tile: zapped, at: randIdx });
          addToyLog(next, 'ability', `${nextPlayer.name}’s XB-42 shot ${troopLabel(zapped)} out of ${nextOpp.name}’s hand.`);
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
            deferredSpecialBaseIds: deferredSpecials,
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
            deferredSpecialBaseIds: deferredSpecials,
          };
          return next;
        }
        break;
      }
      default:
        break;
    }
  }

  // 5. Resolve Special Base effects (after all troop effects!)
  if (processDeferredSpecialBases(next, pidx, deferredSpecials, rng)) {
    return next;
  }

  finishTurnAndAdvance(next);
  return next;
}

export function resolveJumboDiscard(
  state: ToyBattleState,
  targetBaseId: string,
  customRng?: () => number
): ToyBattleState {
  if (!state.pending || state.pending.type !== 'jumbo_discard') return state;
  if (!state.pending.validTargetBaseIds.includes(targetBaseId)) return state;

  const next = cloneToyState(state);
  const rng = customRng ?? (() => nextStateRandom(next));
  const pidx = next.pending!.playerIndex;
  const oppIdx: 0 | 1 = pidx === 0 ? 1 : 0;
  const deferred = next.pending!.deferredSpecialBaseIds ?? [];

  const stack = next.baseStacks[targetBaseId];
  const popped = stack?.pop();
  if (popped) {
    next.players[oppIdx].discard.push(popped);
    const under = getTopTile(next, targetBaseId);
    addToyEvent(next, { kind: 'knocked', tile: popped, baseId: targetBaseId });
    addToyLog(
      next,
      'ability',
      `${next.players[pidx].name}’s Jumbo knocked out ${next.players[oppIdx].name}’s ${troopLabel(popped)}.${
        under ? ` ${next.players[under.ownerIndex].name}’s ${troopLabel(under)} under it holds the base now.` : ''
      }`
    );
  }

  next.pending = null;
  checkRegionMedals(next);
  if (next.winnerIndex !== null) return next;

  if (processDeferredSpecialBases(next, pidx, deferred, rng)) {
    return next;
  }

  finishTurnAndAdvance(next);
  return next;
}

export function resolveCastleRetreat(
  state: ToyBattleState,
  targetBaseId: string,
  customRng?: () => number
): ToyBattleState {
  if (!state.pending || state.pending.type !== 'castle_retreat') return state;
  if (!state.pending.validTargetBaseIds.includes(targetBaseId)) return state;

  const next = cloneToyState(state);
  const rng = customRng ?? (() => nextStateRandom(next));
  const pidx = next.pending!.playerIndex;
  const deferred = next.pending!.deferredSpecialBaseIds ?? [];
  const stack = next.baseStacks[targetBaseId];
  const popped = stack?.pop();

  if (popped && next.players[pidx].rack.length < MAX_RACK_SIZE) {
    next.players[pidx].rack.push(popped);
    addToyEvent(next, { kind: 'called', tile: popped, baseId: targetBaseId });
    addToyLog(next, 'ability', `${next.players[pidx].name} took ${troopLabel(popped)} from the board back into their hand.`);
  }

  next.pending = null;
  checkRegionMedals(next);
  if (next.winnerIndex !== null) return next;

  if (processDeferredSpecialBases(next, pidx, deferred, rng)) {
    return next;
  }

  finishTurnAndAdvance(next);
  return next;
}

export function resolveCemeteryRevive(
  state: ToyBattleState,
  tileId: string,
  customRng?: () => number
): ToyBattleState {
  if (!state.pending || state.pending.type !== 'cemetery_revive') return state;

  const next = cloneToyState(state);
  const rng = customRng ?? (() => nextStateRandom(next));
  const pidx = next.pending!.playerIndex;
  const deferred = next.pending!.deferredSpecialBaseIds ?? [];
  const player = next.players[pidx];
  const idx = player.discard.findIndex((t) => t.id === tileId);
  if (idx === -1) return state;

  const [revived] = player.discard.splice(idx, 1);
  if (player.rack.length < MAX_RACK_SIZE) {
    player.rack.push(revived);
    addToyEvent(next, { kind: 'revived', tile: revived });
    addToyLog(next, 'ability', `${player.name} took ${troopLabel(revived)} back from the lost troops.`);
  }

  next.pending = null;
  if (processDeferredSpecialBases(next, pidx, deferred, rng)) {
    return next;
  }

  finishTurnAndAdvance(next);
  return next;
}

export function resolveVolcanoPickEnemy(
  state: ToyBattleState,
  enemyBaseId: string
): ToyBattleState {
  if (!state.pending || state.pending.type !== 'volcano_erupt_pick_enemy') return state;
  if (!state.pending.validEnemyBaseIds.includes(enemyBaseId)) return state;

  const terrain = TERRAINS[state.terrainId];
  const enemyNode = terrain.bases.find((b) => b.id === enemyBaseId);
  if (!enemyNode) return state;

  const validDestBaseIds = enemyNode.neighbors.filter((nbId) => {
    const nb = terrain.bases.find((b) => b.id === nbId);
    return nb && nb.hqOwner === undefined;
  });
  if (validDestBaseIds.length === 0) return state;

  const next = cloneToyState(state);
  next.pending = {
    type: 'volcano_erupt_pick_dest',
    playerIndex: state.pending.playerIndex,
    sourceBaseId: state.pending.sourceBaseId,
    enemyBaseId,
    validDestBaseIds,
    deferredSpecialBaseIds: state.pending.deferredSpecialBaseIds,
  };
  return next;
}

export function resolveVolcanoPickDest(
  state: ToyBattleState,
  destBaseId: string,
  customRng?: () => number
): ToyBattleState {
  if (!state.pending || state.pending.type !== 'volcano_erupt_pick_dest') return state;
  if (!state.pending.validDestBaseIds.includes(destBaseId)) return state;

  const next = cloneToyState(state);
  const rng = customRng ?? (() => nextStateRandom(next));
  const pidx = state.pending.playerIndex;
  const enemyBaseId = state.pending.enemyBaseId;
  const deferred = state.pending.deferredSpecialBaseIds ?? [];

  const moved = next.baseStacks[enemyBaseId]?.pop();
  if (moved) {
    const under = getTopTile(next, destBaseId);
    next.baseStacks[destBaseId].push(moved);
    addToyEvent(next, {
      kind: 'pushed',
      tile: moved,
      baseId: enemyBaseId,
      toBaseId: destBaseId,
      ...(under && { covered: under }),
    });
    addToyLog(
      next,
      'ability',
      `${next.players[pidx].name} pushed ${next.players[moved.ownerIndex].name}’s ${troopLabel(moved)} ${
        under ? `on top of ${next.players[under.ownerIndex].name}’s ${troopLabel(under)}` : 'to an empty base'
      }.`
    );
  }

  next.pending = null;
  checkRegionMedals(next);
  if (next.winnerIndex !== null) return next;

  if (processDeferredSpecialBases(next, pidx, deferred, rng)) {
    return next;
  }

  finishTurnAndAdvance(next);
  return next;
}

export function skipPendingToyAction(
  state: ToyBattleState,
  customRng?: () => number
): ToyBattleState {
  if (!state.pending || state.winnerIndex !== null) return state;
  const next = cloneToyState(state);
  const rng = customRng ?? (() => nextStateRandom(next));
  const pidx = next.pending!.playerIndex;
  const deferred = next.pending!.deferredSpecialBaseIds ?? [];
  const what = next.pending!.type;
  next.pending = null;
  addToyEvent(next, { kind: 'skipped', what });
  addToyLog(next, 'ability', `${next.players[pidx].name} ${SKIPPED[what]}.`);

  if (processDeferredSpecialBases(next, pidx, deferred, rng)) {
    return next;
  }

  finishTurnAndAdvance(next);
  return next;
}

/** After the name of the player who did not want an effect. */
export const SKIPPED: Record<ToyPendingAction['type'], string> = {
  jumbo_discard: 'knocked nobody out',
  capn_extra_deploy: 'placed no second troop',
  castle_retreat: 'took no troop back',
  cemetery_revive: 'took no lost troop back',
  volcano_erupt_pick_enemy: 'pushed nobody',
  volcano_erupt_pick_dest: 'pushed nobody',
};

/** Who plays a seat: its person, or the computer while they are away. */
export function setStandIn(state: ToyBattleState, playerId: string, on: boolean): ToyBattleState {
  const seat = state.players.findIndex((p) => p.id === playerId);
  if (seat < 0 || state.winnerIndex !== null) return state;
  if (on ? state.players[seat].isAi : !state.players[seat].standIn) return state;
  const next = cloneToyState(state);
  const player = next.players[seat];
  player.isAi = on;
  if (on) player.standIn = true;
  else delete player.standIn;
  addToyLog(next, 'system', on ? `${player.name} is away. The computer plays for them.` : `${player.name} is back.`);
  return next;
}

/** A friend who came late goes on for a computer player. */
export function takeOverSeat(state: ToyBattleState, playerId: string, name: string): ToyBattleState {
  const seat = state.players.findIndex((p) => p.id === playerId);
  if (seat < 0 || !state.players[seat].isAi || state.winnerIndex !== null) return state;
  const next = cloneToyState(state);
  const player = next.players[seat];
  const before = player.name;
  player.name = distinctNames([next.players[seat === 0 ? 1 : 0].name, name.trim() || before])[1];
  player.isAi = false;
  delete player.standIn;
  addToyLog(next, 'system', `${player.name} plays for ${before} now.`);
  return next;
}

// === TACTICAL AI BOT FOR SOLO PLAY (ALL 9 TERRAINS + SPECIAL BASES) ===

/** The board with one more troop on a base or, without a troop, with the top one gone. Tricks are left out. */
function boardWith(state: ToyBattleState, baseId: string, tile?: TroopTile): ToyBattleState {
  const stack = state.baseStacks[baseId];
  return { ...state, baseStacks: { ...state.baseStacks, [baseId]: tile ? [...stack, tile] : stack.slice(0, -1) } };
}

/** What decides a match is worth more than anything else on the board. */
const DECIDES = 1000;

/** How good a board is for a player where it matters most: medals that go out now, and a headquarters the rival can walk into. */
function stakes(state: ToyBattleState, pidx: 0 | 1): number {
  let score = isHqInReach(state, pidx) ? -DECIDES : 0;
  for (const owner of [0, 1] as const) {
    const won = TERRAINS[state.terrainId].regions
      .filter((r) => state.claimedRegions[r.id] === undefined && r.borderBaseIds.every((id) => getBaseController(state, id) === owner))
      .reduce((n, r) => n + r.medals, 0);
    if (won === 0) continue;
    const worth = won * 10 + (state.players[owner].medals + won >= state.medalGoal ? 5 * DECIDES : 0);
    score += owner === pidx ? worth : -worth;
  }
  return score;
}

/** How good it is for a player to push the enemy on one base to another one. */
function pushScore(state: ToyBattleState, pidx: 0 | 1, fromId: string, toId: string): number {
  const under = getTopTile(state, toId);
  const after = boardWith(boardWith(state, fromId), toId, getTopTile(state, fromId)!);
  // Best on top of the enemy's own troop, worst on one of ours
  return stakes(after, pidx) - stakes(state, pidx) + (!under ? 0 : under.ownerIndex === pidx ? -10 : 8);
}

/** Whether a troop on this base, with its trick, keeps the rival out of this player's headquarters. */
function closesTheWay(state: ToyBattleState, pidx: 0 | 1, tile: TroopTile, base: BaseNodeDef): boolean {
  const after = boardWith(state, base.id, tile);
  if (!isHqInReach(after, pidx)) return true;
  if (state.specialBasesEnabled && base.special === 'metalx_shield') return false;
  if (tile.kind === 'jumbo') {
    return base.neighbors.some(
      (id) => getTopTile(after, id)?.ownerIndex === rivalOf(pidx) && !isHqInReach(boardWith(after, id), pidx)
    );
  }
  if (tile.kind === 'capn') {
    return state.players[pidx].rack.some(
      (friend) =>
        friend.id !== tile.id &&
        getValidTargetBaseIds(after, pidx, friend).some((id) => !isHqInReach(boardWith(after, id, friend), pidx))
    );
  }
  return false;
}

export function takeAiTurn(
  state: ToyBattleState,
  customRng?: () => number
): ToyBattleState {
  if (state.winnerIndex !== null) return state;
  const rngHolder = { seed: state.seed, rng: state.rng };
  const rng = customRng ?? (() => nextStateRandom(rngHolder));
  const withRng = (): ToyBattleState =>
    customRng ? state : { ...state, seed: rngHolder.seed, rng: rngHolder.rng };
  const pidx = state.currentPlayerIndex;
  const oppIdx: 0 | 1 = pidx === 0 ? 1 : 0;
  const ai = state.players[pidx];
  const opp = state.players[oppIdx];
  const terrain = TERRAINS[state.terrainId];

  // 1. Handle Pending Jumbo Discard
  if (state.pending?.type === 'jumbo_discard') {
    let bestTarget = state.pending.validTargetBaseIds[0];
    let bestScore = -Infinity;
    for (const bid of state.pending.validTargetBaseIds) {
      const top = getTopTile(state, bid);
      const str = top ? TROOP_DEFS[top.kind].strength ?? 5 : 1;
      const score = stakes(boardWith(state, bid), pidx) + str * 2 + rng() * 0.2;
      if (score > bestScore) {
        bestScore = score;
        bestTarget = bid;
      }
    }
    return resolveJumboDiscard(withRng(), bestTarget, customRng);
  }

  // 2. Handle Pending Castle Retreat (pick weakest or reusable Skully/Cap'n if safe)
  if (state.pending?.type === 'castle_retreat') {
    let bestTarget: string | null = null;
    let bestScore = 0;
    for (const bid of state.pending.validTargetBaseIds) {
      const top = getTopTile(state, bid);
      if (!top) continue;
      // Great to recall Skully/Cap'n/Hook/XB-42 for reuse!
      let score =
        top.kind === 'capn' ? 7 : top.kind === 'skully' ? 6 : top.kind === 'xb42' ? 6 : top.kind === 'hook' ? 5 : 1;
      // Avoid breaking supply if we only have a couple troops
      if (state.baseStacks[bid].length > 1) score += 2;
      score += stakes(boardWith(state, bid), pidx) - stakes(state, pidx);
      if (score > bestScore) {
        bestScore = score;
        bestTarget = bid;
      }
    }
    if (bestTarget && bestScore >= 5) {
      return resolveCastleRetreat(withRng(), bestTarget, customRng);
    }
    return skipPendingToyAction(withRng(), customRng);
  }

  // 3. Handle Pending Cursed Cemetery Revive (pick strongest discarded troop!)
  if (state.pending?.type === 'cemetery_revive') {
    if (ai.discard.length > 0 && ai.rack.length < MAX_RACK_SIZE) {
      const sorted = [...ai.discard].sort(
        (a, b) => (TROOP_DEFS[b.kind].strength ?? 6.5) - (TROOP_DEFS[a.kind].strength ?? 6.5)
      );
      return resolveCemeteryRevive(withRng(), sorted[0].id, customRng);
    }
    return skipPendingToyAction(withRng(), customRng);
  }

  // 4. Handle Pending Volcano Eruption Step 1 & Step 2
  if (state.pending?.type === 'volcano_erupt_pick_enemy') {
    let bestEnemy = state.pending.validEnemyBaseIds[0];
    let bestScore = -Infinity;
    for (const bid of state.pending.validEnemyBaseIds) {
      const picked = resolveVolcanoPickEnemy(state, bid);
      if (picked.pending?.type !== 'volcano_erupt_pick_dest') continue;
      const score = Math.max(...picked.pending.validDestBaseIds.map((dId) => pushScore(state, pidx, bid, dId)));
      if (score > bestScore) {
        bestScore = score;
        bestEnemy = bid;
      }
    }
    // Nothing good comes of any push: leave them where they are
    if (bestScore < 0) return skipPendingToyAction(withRng(), customRng);
    return resolveVolcanoPickEnemy(withRng(), bestEnemy);
  }
  if (state.pending?.type === 'volcano_erupt_pick_dest') {
    const { enemyBaseId, validDestBaseIds } = state.pending;
    let bestDest = validDestBaseIds[0];
    let bestScore = -Infinity;
    for (const dId of validDestBaseIds) {
      const score = pushScore(state, pidx, enemyBaseId, dId);
      if (score > bestScore) {
        bestScore = score;
        bestDest = dId;
      }
    }
    return resolveVolcanoPickDest(withRng(), bestDest, customRng);
  }

  // 5. Evaluate every legal (tile, targetBase) pair
  let bestMove: { tileId: string; baseId: string; score: number } | null = null;
  const inDanger = isHqInReach(state, pidx);
  const oppHqNodes = opp.hqBaseIds
    .map((id) => terrain.bases.find((b) => b.id === id))
    .filter(Boolean) as BaseNodeDef[];

  for (const tile of ai.rack) {
    const targets = getValidTargetBaseIds(state, pidx, tile);

    for (const baseId of targets) {
      let score = 0;

      // Instant HQ Capture = INFINITE priority!
      if (opp.hqBaseIds.includes(baseId)) {
        return deployTroop(withRng(), tile.id, baseId, customRng);
      }

      const node = terrain.bases.find((b) => b.id === baseId)!;
      const top = getTopTile(state, baseId);

      // The last medals win the match, and an open way to the own HQ loses it
      let medals = ai.medals;
      if (inDanger && closesTheWay(state, pidx, tile, node)) score += DECIDES;

      // Covering an enemy troop
      if (top && top.ownerIndex === oppIdx) {
        const oppStr = TROOP_DEFS[top.kind].strength ?? 1;
        score += 6 + oppStr * 1.4;
        if (tile.kind === 'kwak' && oppStr >= 6) score += 9;
        if (tile.kind === 'roxy' && oppStr <= 2) score -= 3;
      } else if (!top) {
        score += 4;
        if (tile.kind === 'kwak') score -= 4;
        if (tile.kind === 'roxy') score -= 2;
      } else {
        score -= 4;
      }

      // Check Region Medal progress & completion!
      for (const reg of terrain.regions) {
        if (state.claimedRegions[reg.id] !== undefined) continue;
        if (!reg.borderBaseIds.includes(baseId)) continue;
        const ownedAfter = reg.borderBaseIds.filter((bid) => {
          if (bid === baseId) return true;
          const t = getTopTile(state, bid);
          return t !== null && t.ownerIndex === pidx;
        }).length;
        if (ownedAfter === reg.borderBaseIds.length) {
          medals += reg.medals;
          score += 22 + reg.medals * 8;
        } else {
          score += ownedAfter * 2.3 + reg.medals;
        }
      }
      if (medals >= state.medalGoal) score += 5 * DECIDES;

      // Advancing closer to nearest Enemy HQ
      const minDist = Math.min(
        ...oppHqNodes.map((hq) => Math.hypot(node.x - hq.x, node.y - hq.y))
      );
      score += Math.max(0, (900 - minDist) / 115);
      if (opp.hqBaseIds.some((hqId) => node.neighbors.includes(hqId))) {
        score += 8;
      }

      // Special Base tactical value
      const shielded = state.specialBasesEnabled && node.special === 'metalx_shield';
      if (state.specialBasesEnabled && node.special) {
        if (node.special === 'clouds_draw' && ai.rack.length < MAX_RACK_SIZE) score += 3.5;
        if (node.special === 'battlefield_pin' && opp.rack.length > 0) score += 4;
        if (node.special === 'cemetery_revive' && ai.discard.length > 0) score += 4;
        if (shielded && (tile.kind === 'roxy' || tile.kind === 'kwak')) score += 2.5;
        if (shielded && (tile.kind === 'skully' || tile.kind === 'capn' || tile.kind === 'xb42')) {
          score -= 4; // avoid wasting abilities on anti-effect shield!
        }
      }

      // Troop ability bonuses (when not shielded)
      if (!shielded) {
        if (tile.kind === 'skully' && ai.rack.length <= 5 && ai.reserve.length > 0) score += 4;
        if (tile.kind === 'capn' && ai.rack.length >= 2) score += 4.5;
        if (tile.kind === 'xb42' && opp.rack.length > 0) score += 4;
        if (tile.kind === 'jumbo') {
          const adjEnemies = node.neighbors.filter(
            (nb) => getTopTile(state, nb)?.ownerIndex === oppIdx
          ).length;
          score += adjEnemies > 0 ? 6 : 0;
        }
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
      return deployTroop(withRng(), bestMove.tileId, bestMove.baseId, customRng);
    }
    return skipPendingToyAction(withRng(), customRng);
  }

  // Decide between Drawing 2 vs Deploying best move
  if (
    canPlayerDraw(state, pidx) &&
    (!bestMove || (bestMove.score < DECIDES / 2 && (ai.rack.length <= 1 || (ai.rack.length <= 2 && bestMove.score < 8))))
  ) {
    return drawTwoTroops(withRng());
  }

  if (bestMove) {
    return deployTroop(withRng(), bestMove.tileId, bestMove.baseId, customRng);
  }

  if (canPlayerDraw(state, pidx)) {
    return drawTwoTroops(withRng());
  }

  return withRng();
}
