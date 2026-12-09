import { generateCryptoSeed, nextStateRandom, resolveGameSeed, shuffleArray } from '../../hub/random';
import {
  ALL_BUILDING_IDS,
  BUILDINGS,
  GOOD_INFO,
  GOODS_ORDER,
  PLAYER_COLORS,
  PR_ASSETS,
  ROLES,
  SETUP_BY_PLAYERS,
} from './data';
import {
  BuildingId,
  CargoShip,
  GoodType,
  IslandTileKind,
  PuertoRicoConfig,
  PuertoRicoLogEntry,
  PuertoRicoPlayer,
  PuertoRicoState,
  RoleId,
  ScoreBreakdown,
} from './types';

function cloneState(state: PuertoRicoState): PuertoRicoState {
  return structuredClone(state);
}

function nextUid(state: PuertoRicoState, prefix: string): string {
  state.nextUid += 1;
  return `${prefix}_${state.nextUid}`;
}

function addLog(
  state: PuertoRicoState,
  category: PuertoRicoLogEntry['category'],
  message: string
): void {
  state.log.unshift({
    id: `pr_${state.round}_${state.log.length}_${state.nextUid}`,
    round: state.round,
    category,
    message,
  });
  if (state.log.length > 180) state.log.length = 180;
}

function setEvent(
  state: PuertoRicoState,
  kind: NonNullable<PuertoRicoState['lastActionEvent']>['kind'],
  playerIndex: number,
  badge: string,
  label: string
): void {
  state.nextUid += 1;
  state.lastActionEvent = {
    id: `ev_${state.round}_${state.nextUid}`,
    kind,
    playerIndex,
    badge,
    label,
  };
}

function triggerEndGame(state: PuertoRicoState, reason: string): void {
  state.endGameTriggered = true;
  if (!state.endGameReasons.includes(reason)) {
    state.endGameReasons.push(reason);
    addLog(state, 'system', `ENDGAME TRIGGERED: ${reason}! Game ends after this round.`);
  }
}

// ============================================================================
// QUERY HELPERS (exported for UI & AI)
// ============================================================================

export function hasBuilding(player: PuertoRicoPlayer, buildingId: BuildingId): boolean {
  return player.buildings.some((b) => b.buildingId === buildingId);
}

export function hasActiveBuilding(
  player: PuertoRicoPlayer,
  buildingId: BuildingId
): boolean {
  return player.buildings.some((b) => b.buildingId === buildingId && b.colonists > 0);
}

export function getUsedCitySpaces(player: PuertoRicoPlayer): number {
  return player.buildings.reduce(
    (sum, b) => sum + BUILDINGS[b.buildingId].citySpaces,
    0
  );
}

export function getActiveQuarriesCount(player: PuertoRicoPlayer): number {
  return player.island.filter((t) => t.kind === 'quarry' && t.colonists > 0).length;
}

export function getTotalGoods(player: PuertoRicoPlayer): number {
  return GOODS_ORDER.reduce((sum, g) => sum + player.goods[g], 0);
}

export function getTotalColonists(player: PuertoRicoPlayer): number {
  const bCols = player.buildings.reduce((s, b) => s + b.colonists, 0);
  const iCols = player.island.reduce((s, t) => s + t.colonists, 0);
  return bCols + iCols + player.sanJuanColonists;
}

export function getEmptyCitySlots(player: PuertoRicoPlayer): number {
  return player.buildings.reduce(
    (s, b) => s + Math.max(0, BUILDINGS[b.buildingId].maxColonists - b.colonists),
    0
  );
}

export function getEmptyIslandSlots(player: PuertoRicoPlayer): number {
  return player.island.reduce((s, t) => s + (t.colonists === 0 ? 1 : 0), 0);
}

export function getBuildingCost(
  state: PuertoRicoState,
  playerIndex: number,
  buildingId: BuildingId
): number {
  const player = state.players[playerIndex];
  const def = BUILDINGS[buildingId];
  const quarryDiscount = Math.min(def.column, getActiveQuarriesCount(player));
  const chooserDiscount =
    state.phase === 'builder' && state.roleChooserIndex === playerIndex ? 1 : 0;
  return Math.max(0, def.cost - quarryDiscount - chooserDiscount);
}

export function canBuildBuilding(
  state: PuertoRicoState,
  playerIndex: number,
  buildingId: BuildingId
): boolean {
  if (state.phase !== 'builder' || state.activePlayerIndex !== playerIndex) return false;
  if ((state.buildingSupply[buildingId] ?? 0) <= 0) return false;
  const player = state.players[playerIndex];
  if (hasBuilding(player, buildingId)) return false;
  const def = BUILDINGS[buildingId];
  if (getUsedCitySpaces(player) + def.citySpaces > 12) return false;
  return player.doubloons >= getBuildingCost(state, playerIndex, buildingId);
}

export function getTradePrice(
  state: PuertoRicoState,
  playerIndex: number,
  good: GoodType
): number {
  const player = state.players[playerIndex];
  const base = GOOD_INFO[good].tradeValue;
  const chooserBonus =
    state.phase === 'trader' && state.roleChooserIndex === playerIndex ? 1 : 0;
  const smallMkt = hasActiveBuilding(player, 'small_market') ? 1 : 0;
  const largeMkt = hasActiveBuilding(player, 'large_market') ? 2 : 0;
  return base + chooserBonus + smallMkt + largeMkt;
}

export function getSellableGoods(
  state: PuertoRicoState,
  playerIndex: number
): GoodType[] {
  if (state.tradingHouse.length >= 4) return [];
  const player = state.players[playerIndex];
  const hasOffice = hasActiveBuilding(player, 'office');
  return GOODS_ORDER.filter(
    (g) => player.goods[g] > 0 && (hasOffice || !state.tradingHouse.includes(g))
  );
}

export interface LegalShipmentOption {
  good: GoodType;
  target: string; // CargoShip.id or 'wharf'
  quantity: number;
  vpEarned: number;
}

export function getLegalShipments(
  state: PuertoRicoState,
  playerIndex: number
): LegalShipmentOption[] {
  const player = state.players[playerIndex];
  const meta = state.captainMeta;
  const options: LegalShipmentOption[] = [];

  const harborBonus = hasActiveBuilding(player, 'harbor') ? 1 : 0;
  const privilegeBonus =
    state.roleChooserIndex === playerIndex && meta && !meta.privilegeUsed ? 1 : 0;

  for (const good of GOODS_ORDER) {
    const owned = player.goods[good];
    if (owned <= 0) continue;

    // Check if any ship already carries this good
    const existingShip = state.cargoShips.find((s) => s.good === good);
    for (const ship of state.cargoShips) {
      const space = ship.capacity - ship.count;
      if (space <= 0) continue;
      if (ship.good === good) {
        const qty = Math.min(owned, space);
        options.push({
          good,
          target: ship.id,
          quantity: qty,
          vpEarned: qty + harborBonus + privilegeBonus,
        });
      } else if (ship.good === null && !existingShip) {
        const qty = Math.min(owned, space);
        options.push({
          good,
          target: ship.id,
          quantity: qty,
          vpEarned: qty + harborBonus + privilegeBonus,
        });
      }
    }

    // Active Wharf (once per Captain phase)
    if (
      hasActiveBuilding(player, 'wharf') &&
      meta &&
      !meta.wharfUsedBy.includes(playerIndex)
    ) {
      options.push({
        good,
        target: 'wharf',
        quantity: owned,
        vpEarned: owned + harborBonus + privilegeBonus,
      });
    }
  }

  return options;
}

/**
 * Official Puerto Rico rule: shipping on public Cargo Ships is strictly mandatory,
 * whereas using your own Private Wharf is OPTIONAL. A player may pass ('pass_wharf')
 * if and only if they have 0 legal public Cargo Ship options and >=1 Wharf options.
 */
export function canPassOptionalWharf(
  state: PuertoRicoState,
  playerIndex: number
): boolean {
  const opts = getLegalShipments(state, playerIndex);
  return opts.length > 0 && opts.every((o) => o.target === 'wharf');
}

export function getWarehouseCapacity(player: PuertoRicoPlayer): number {
  return (
    (hasActiveBuilding(player, 'small_warehouse') ? 1 : 0) +
    (hasActiveBuilding(player, 'large_warehouse') ? 2 : 0)
  );
}

export function playerNeedsStorageDecision(player: PuertoRicoPlayer): boolean {
  const ownedTypes = GOODS_ORDER.filter((g) => player.goods[g] > 0);
  const totalBarrels = getTotalGoods(player);
  if (totalBarrels <= 1) return false;
  const whSlots = getWarehouseCapacity(player);
  if (ownedTypes.length <= whSlots) return false;
  // Even if ownedTypes === whSlots + 1, if the smallest type has only 1 barrel, they keep all!
  const sortedCounts = ownedTypes.map((g) => player.goods[g]).sort((a, b) => b - a);
  const afterWarehouses = sortedCounts.slice(whSlots);
  const remainingTotal = afterWarehouses.reduce((s, c) => s + c, 0);
  return remainingTotal > 1;
}

export function computePlayerProduction(player: PuertoRicoPlayer): Record<GoodType, number> {
  const out: Record<GoodType, number> = {
    corn: 0,
    indigo: 0,
    sugar: 0,
    tobacco: 0,
    coffee: 0,
  };

  for (const good of GOODS_ORDER) {
    const staffedPlantations = player.island.filter(
      (t) => t.kind === good && t.colonists > 0
    ).length;
    if (good === 'corn') {
      out.corn = staffedPlantations;
    } else {
      const staffedProdSlots = player.buildings.reduce((sum, b) => {
        const def = BUILDINGS[b.buildingId];
        return def.produces === good ? sum + b.colonists : sum;
      }, 0);
      out[good] = Math.min(staffedPlantations, staffedProdSlots);
    }
  }
  return out;
}

export function computeScores(state: PuertoRicoState): ScoreBreakdown[] {
  return state.players
    .map((p, idx) => {
      const buildingVp = p.buildings.reduce(
        (sum, b) => sum + BUILDINGS[b.buildingId].vp,
        0
      );
      let largeBuildingBonusVp = 0;
      const largeBuildingDetails: string[] = [];

      for (const b of p.buildings) {
        const def = BUILDINGS[b.buildingId];
        if (def.category !== 'violet_large' || b.colonists <= 0) continue;

        if (b.buildingId === 'guild_hall') {
          let pts = 0;
          for (const ob of p.buildings) {
            const odef = BUILDINGS[ob.buildingId];
            if (odef.category === 'production_large') pts += 2;
            else if (odef.category === 'production_small') pts += 1;
          }
          largeBuildingBonusVp += pts;
          largeBuildingDetails.push(`Guild Hall: +${pts}`);
        } else if (b.buildingId === 'residence') {
          const islandCount = p.island.length;
          const pts =
            islandCount >= 12 ? 7 : islandCount === 11 ? 6 : islandCount === 10 ? 5 : 4;
          largeBuildingBonusVp += pts;
          largeBuildingDetails.push(`Residence (${islandCount} tiles): +${pts}`);
        } else if (b.buildingId === 'fortress') {
          const pts = Math.floor(getTotalColonists(p) / 3);
          largeBuildingBonusVp += pts;
          largeBuildingDetails.push(`Fortress (${getTotalColonists(p)} col): +${pts}`);
        } else if (b.buildingId === 'customs_house') {
          const pts = Math.floor(p.vpChips / 4);
          largeBuildingBonusVp += pts;
          largeBuildingDetails.push(`Customs House (${p.vpChips} VP): +${pts}`);
        } else if (b.buildingId === 'city_hall') {
          const violets = p.buildings.filter((ob) => {
            const cat = BUILDINGS[ob.buildingId].category;
            return cat === 'violet_small' || cat === 'violet_large';
          }).length;
          largeBuildingBonusVp += violets;
          largeBuildingDetails.push(`City Hall (${violets} violet): +${violets}`);
        }
      }

      const totalVp = p.vpChips + buildingVp + largeBuildingBonusVp;
      const tieBreaker = p.doubloons + getTotalGoods(p);

      return {
        playerIndex: idx,
        playerId: p.id,
        name: p.name,
        vpChips: p.vpChips,
        buildingVp,
        largeBuildingBonusVp,
        largeBuildingDetails,
        totalVp,
        tieBreaker,
      };
    })
    .sort((a, b) => b.totalVp - a.totalVp || b.tieBreaker - a.tieBreaker);
}

// ============================================================================
// GAME INITIALIZATION (Official 2P / 3P / 4P / 5P Setup per Workshop 421072314)
// ============================================================================

export function createPuertoRicoGame(
  config: PuertoRicoConfig,
  customRng?: () => number
): PuertoRicoState {
  const seed = config.seed !== undefined ? resolveGameSeed(config.seed) : generateCryptoSeed();
  const holder = { seed, rng: seed >>> 0 };
  const rng = customRng ?? (() => nextStateRandom(holder));
  const count = Math.max(2, Math.min(5, config.players.length));
  const setup = SETUP_BY_PLAYERS[count];

  let uidCounter = 0;
  const genUid = (prefix: string) => {
    uidCounter += 1;
    return `${prefix}_${uidCounter}`;
  };

  // Build plantation deck (minus starting tiles!)
  const basePlantationCounts: Record<GoodType, number> = setup.isTwoPlayerVariant
    ? { corn: 7, indigo: 9, sugar: 8, tobacco: 6, coffee: 5 }
    : { corn: 10, indigo: 12, sugar: 11, tobacco: 9, coffee: 8 };

  for (const startCrop of setup.startingPlantations) {
    basePlantationCounts[startCrop] -= 1;
  }

  const rawPlantations: GoodType[] = [];
  for (const g of GOODS_ORDER) {
    for (let i = 0; i < basePlantationCounts[g]; i++) {
      rawPlantations.push(g);
    }
  }
  const shuffledPlantations = shuffleArray(rawPlantations, rng);
  const faceUpPlantations = shuffledPlantations.splice(0, count + 1);

  const goodsSupply: Record<GoodType, number> = setup.isTwoPlayerVariant
    ? { corn: 8, indigo: 9, sugar: 9, tobacco: 7, coffee: 7 }
    : { corn: 10, indigo: 11, sugar: 11, tobacco: 9, coffee: 9 };

  const buildingSupply = {} as Record<BuildingId, number>;
  for (const bid of ALL_BUILDING_IDS) {
    const def = BUILDINGS[bid];
    buildingSupply[bid] = setup.isTwoPlayerVariant
      ? def.supplyTwoPlayer
      : def.supplyStandard;
  }

  const roleDoubloons = {} as Record<RoleId, number>;
  for (const rid of Object.keys(ROLES) as RoleId[]) {
    roleDoubloons[rid] = 0;
  }

  const cargoShips: CargoShip[] = setup.shipCapacities.map((cap, idx) => ({
    id: `ship_${cap}_${idx}`,
    capacity: cap,
    good: null,
    count: 0,
    imageUrl: PR_ASSETS.ships[cap] ?? PR_ASSETS.ships[6],
  }));

  const players: PuertoRicoPlayer[] = config.players.slice(0, count).map((cfg, idx) => ({
    id: `p_${idx + 1}`,
    name: cfg.name.trim() || `Governor ${idx + 1}`,
    isAi: Boolean(cfg.isAi),
    color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
    doubloons: setup.startingDoubloons,
    vpChips: 0,
    sanJuanColonists: 0,
    buildings: [],
    island: [
      {
        uid: genUid('isl'),
        kind: setup.startingPlantations[idx],
        colonists: 0,
      },
    ],
    goods: { corn: 0, indigo: 0, sugar: 0, tobacco: 0, coffee: 0 },
  }));

  const state: PuertoRicoState = {
    round: 1,
    phase: 'select_role',
    players,
    governorIndex: 0,
    roleSelectorIndex: 0,
    roleChooserIndex: null,
    activeRole: null,
    activePlayerIndex: 0,
    actedPlayerIndices: [],
    rolesInGame: [...setup.roles],
    availableRoles: [...setup.roles],
    roleDoubloons,
    rolesChosenThisRound: 0,
    vpPool: setup.vpPool,
    colonistSupply: setup.colonistSupply,
    colonistShip: count,
    goodsSupply,
    quarriesRemaining: setup.quarries,
    plantationDeck: shuffledPlantations,
    plantationDiscard: [],
    faceUpPlantations,
    buildingSupply,
    cargoShips,
    tradingHouse: [],
    settlerMeta: null,
    craftsmanMeta: null,
    captainMeta: null,
    endGameTriggered: false,
    endGameReasons: [],
    finalScores: null,
    winnerIndices: [],
    lastActionEvent: null,
    log: [],
    nextUid: uidCounter,
    seed: holder.seed,
    rng: holder.rng,
  };

  addLog(
    state,
    'system',
    `Puerto Rico started (${count} Governors • Seed #${seed}${
      setup.isTwoPlayerVariant ? ' — Official 2P Variant' : ''
    })! ${players[0].name} is Governor for Round 1.`
  );

  return state;
}

// ============================================================================
// INTERNAL PHASE TRANSITION HELPERS
// ============================================================================

function drawPlantationFromDeck(
  state: PuertoRicoState,
  rng: () => number
): GoodType | null {
  if (state.plantationDeck.length === 0 && state.plantationDiscard.length > 0) {
    state.plantationDeck = shuffleArray(state.plantationDiscard, rng);
    state.plantationDiscard = [];
  }
  return state.plantationDeck.shift() ?? null;
}

function finishRolePhase(state: PuertoRicoState, rng: () => number): void {
  // Clean up role-specific artifacts
  if (state.phase === 'settler') {
    state.plantationDiscard.push(...state.faceUpPlantations);
    state.faceUpPlantations = [];
    const targetCount = state.players.length + 1;
    for (let i = 0; i < targetCount; i++) {
      const drawn = drawPlantationFromDeck(state, rng);
      if (drawn) state.faceUpPlantations.push(drawn);
    }
    state.settlerMeta = null;
  } else if (state.phase === 'trader') {
    if (state.tradingHouse.length >= 4) {
      for (const g of state.tradingHouse) {
        state.goodsSupply[g] += 1;
      }
      state.tradingHouse = [];
      addLog(state, 'trade', 'Trading House was full (4/4) and cleared back to the supply.');
    }
  } else if (state.phase === 'captain') {
    // Full Cargo Ships sail and empty back into Goods Supply!
    for (const ship of state.cargoShips) {
      if (ship.good && ship.count >= ship.capacity) {
        state.goodsSupply[ship.good] += ship.count;
        addLog(
          state,
          'ship',
          `${ship.capacity}-Cargo Ship sailed with ${ship.count} ${GOOD_INFO[ship.good].name} and returned empty!`
        );
        ship.good = null;
        ship.count = 0;
      }
    }
    state.captainMeta = null;
  } else if (state.phase === 'craftsman') {
    state.craftsmanMeta = null;
  }

  state.rolesChosenThisRound += 1;
  state.roleChooserIndex = null;
  state.activeRole = null;
  state.actedPlayerIndices = [];

  const setup = SETUP_BY_PLAYERS[state.players.length];
  if (state.rolesChosenThisRound >= setup.rolesPerRound) {
    // Round complete!
    if (state.endGameTriggered) {
      state.phase = 'game_over';
      const scores = computeScores(state);
      state.finalScores = scores;
      const topVp = scores[0].totalVp;
      const topTb = scores[0].tieBreaker;
      state.winnerIndices = scores
        .filter((s) => s.totalVp === topVp && s.tieBreaker === topTb)
        .map((s) => s.playerIndex);
      addLog(
        state,
        'system',
        `GAME OVER! Winner: ${state.winnerIndices
          .map((i) => state.players[i].name)
          .join(' & ')} (${topVp} VP)!`
      );
      return;
    }

    // Add +1 Doubloon onto every unchosen Role card
    for (const rid of state.availableRoles) {
      state.roleDoubloons[rid] = (state.roleDoubloons[rid] ?? 0) + 1;
    }
    state.availableRoles = [...state.rolesInGame];
    state.rolesChosenThisRound = 0;
    state.governorIndex = (state.governorIndex + 1) % state.players.length;
    state.roleSelectorIndex = state.governorIndex;
    state.activePlayerIndex = state.governorIndex;
    state.round += 1;
    state.phase = 'select_role';

    addLog(
      state,
      'system',
      `=== Round ${state.round}: +1 Doubloon on unchosen roles. ${state.players[state.governorIndex].name} is now Governor! ===`
    );
    return;
  }

  // Next player selects a role
  state.roleSelectorIndex = (state.roleSelectorIndex + 1) % state.players.length;
  state.activePlayerIndex = state.roleSelectorIndex;
  state.phase = 'select_role';
}

function advanceStandardTurnOrder(state: PuertoRicoState, rng: () => number): void {
  const n = state.players.length;
  if (!state.actedPlayerIndices.includes(state.activePlayerIndex)) {
    state.actedPlayerIndices.push(state.activePlayerIndex);
  }
  if (state.actedPlayerIndices.length >= n) {
    finishRolePhase(state, rng);
    return;
  }
  state.activePlayerIndex = (state.activePlayerIndex + 1) % n;

  // Auto-skip players in Trader phase if Trading House is full or they have nothing legal to sell
  if (state.phase === 'trader') {
    while (state.actedPlayerIndices.length < n) {
      if (
        state.tradingHouse.length >= 4 ||
        getSellableGoods(state, state.activePlayerIndex).length === 0
      ) {
        state.actedPlayerIndices.push(state.activePlayerIndex);
        if (state.actedPlayerIndices.length >= n) {
          finishRolePhase(state, rng);
          return;
        }
        state.activePlayerIndex = (state.activePlayerIndex + 1) % n;
      } else {
        break;
      }
    }
  }
}

// ============================================================================
// COLONIST AUTO-ASSIGNMENT (Optimal helper + AI + Mayor cleanup)
// ============================================================================

export function applyAutoAssignColonists(player: PuertoRicoPlayer): void {
  let pool = getTotalColonists(player);
  for (const b of player.buildings) b.colonists = 0;
  for (const t of player.island) t.colonists = 0;
  player.sanJuanColonists = 0;

  if (pool <= 0) return;

  // Priority 1: High-impact active violet buildings
  const violetPriority: BuildingId[] = [
    'harbor',
    'wharf',
    'factory',
    'university',
    'hospice',
    'large_market',
    'small_market',
    'office',
    'hacienda',
    'construction_hut',
    'large_warehouse',
    'small_warehouse',
    'guild_hall',
    'residence',
    'fortress',
    'customs_house',
    'city_hall',
  ];
  for (const bid of violetPriority) {
    if (pool <= 0) break;
    const b = player.buildings.find((x) => x.buildingId === bid);
    if (b && b.colonists < BUILDINGS[bid].maxColonists) {
      b.colonists += 1;
      pool -= 1;
    }
  }

  // Priority 2: Corn plantations (1 worker -> 1 barrel directly!)
  for (const t of player.island) {
    if (pool <= 0) break;
    if (t.kind === 'corn' && t.colonists === 0) {
      t.colonists = 1;
      pool -= 1;
    }
  }

  // Priority 3: Matched production pairs (Coffee -> Tobacco -> Sugar -> Indigo)
  const cropPriority: Exclude<GoodType, 'corn'>[] = ['coffee', 'tobacco', 'sugar', 'indigo'];
  for (const crop of cropPriority) {
    const plantations = player.island.filter((t) => t.kind === crop && t.colonists === 0);
    const prodBlds = player.buildings.filter((b) => BUILDINGS[b.buildingId].produces === crop);
    let pIdx = 0;
    for (const b of prodBlds) {
      const maxSlots = BUILDINGS[b.buildingId].maxColonists;
      while (b.colonists < maxSlots && pIdx < plantations.length && pool >= 2) {
        b.colonists += 1;
        plantations[pIdx].colonists = 1;
        pIdx += 1;
        pool -= 2;
      }
    }
  }

  // Priority 4: Quarries (up to 4)
  for (const t of player.island) {
    if (pool <= 0) break;
    if (t.kind === 'quarry' && t.colonists === 0) {
      t.colonists = 1;
      pool -= 1;
    }
  }

  // Priority 5: Fill any remaining building slots, then remaining island tiles (official rule: no idle San Juan colonists while slots exist!)
  for (const b of player.buildings) {
    const maxSlots = BUILDINGS[b.buildingId].maxColonists;
    while (b.colonists < maxSlots && pool > 0) {
      b.colonists += 1;
      pool -= 1;
    }
  }
  for (const t of player.island) {
    if (t.colonists === 0 && pool > 0) {
      t.colonists = 1;
      pool -= 1;
    }
  }

  player.sanJuanColonists = pool;
}

// ============================================================================
// PLAYER ACTIONS
// ============================================================================

export function selectRole(
  state: PuertoRicoState,
  playerIndex: number,
  roleId: RoleId,
  customRng?: () => number
): PuertoRicoState {
  if (state.phase !== 'select_role' || state.roleSelectorIndex !== playerIndex) {
    return state;
  }
  if (!state.availableRoles.includes(roleId)) return state;

  const next = cloneState(state);
  const rng = customRng ?? (() => nextStateRandom(next));
  const player = next.players[playerIndex];
  const roleDef = ROLES[roleId];

  next.availableRoles = next.availableRoles.filter((r) => r !== roleId);
  const bonusCoins = next.roleDoubloons[roleId] ?? 0;
  next.roleDoubloons[roleId] = 0;
  player.doubloons += bonusCoins;

  next.roleChooserIndex = playerIndex;
  next.activeRole = roleId;
  next.activePlayerIndex = playerIndex;
  next.actedPlayerIndices = [];

  addLog(
    next,
    'role',
    `${player.name} chose ${roleDef.name}${bonusCoins > 0 ? ` (+${bonusCoins} Doubloon${bonusCoins > 1 ? 's' : ''} from card)` : ''}!`
  );
  setEvent(
    next,
    'role',
    playerIndex,
    roleDef.name.toUpperCase(),
    `${player.name} selected ${roleDef.name}${bonusCoins > 0 ? ` (+${bonusCoins}💰)` : ''}`
  );

  // 1. Prospector resolves immediately!
  if (roleDef.baseKind === 'prospector') {
    player.doubloons += 1;
    addLog(next, 'role', `${player.name} prospected +1 Doubloon from the Bank!`);
    setEvent(next, 'role', playerIndex, '+1 DOUBLOON', `${player.name} prospected +1 Doubloon!`);
    finishRolePhase(next, rng);
    return next;
  }

  // 2. Settler
  if (roleDef.baseKind === 'settler') {
    next.phase = 'settler';
    next.settlerMeta = { haciendaUsedBy: [] };
    return next;
  }

  // 3. Mayor: distribute colonists immediately, refill Colonist Ship, then players arrange!
  if (roleDef.baseKind === 'mayor') {
    next.phase = 'mayor';
    if (next.colonistSupply > 0) {
      next.colonistSupply -= 1;
      player.sanJuanColonists += 1;
    }
    const n = next.players.length;
    let shipCols = next.colonistShip;
    next.colonistShip = 0;
    let cursor = playerIndex;
    while (shipCols > 0) {
      next.players[cursor].sanJuanColonists += 1;
      shipCols -= 1;
      cursor = (cursor + 1) % n;
    }

    // Refill Colonist Ship based on empty City Building circles (min N players)
    const totalEmptyCity = next.players.reduce((s, p) => s + getEmptyCitySlots(p), 0);
    const needed = Math.max(n, totalEmptyCity);
    if (next.colonistSupply < needed) {
      next.colonistShip = next.colonistSupply;
      next.colonistSupply = 0;
      triggerEndGame(next, 'Not enough Colonists to refill the Colonist Ship');
    } else {
      next.colonistSupply -= needed;
      next.colonistShip = needed;
    }

    addLog(
      next,
      'role',
      `Mayor distributed Colonists! Colonist Ship refilled with ${next.colonistShip} (${next.colonistSupply} left in supply).`
    );
    return next;
  }

  // 4. Builder
  if (roleDef.baseKind === 'builder') {
    next.phase = 'builder';
    return next;
  }

  // 5. Craftsman: produce goods for all players immediately!
  if (roleDef.baseKind === 'craftsman') {
    next.phase = 'craftsman';
    const n = next.players.length;
    const producedByPlayer: Record<number, GoodType[]> = {};

    for (let step = 0; step < n; step++) {
      const pi = (playerIndex + step) % n;
      const p = next.players[pi];
      const potential = computePlayerProduction(p);
      const producedTypes: GoodType[] = [];
      const summaryParts: string[] = [];

      for (const good of GOODS_ORDER) {
        const qty = Math.min(potential[good], next.goodsSupply[good]);
        if (qty > 0) {
          next.goodsSupply[good] -= qty;
          p.goods[good] += qty;
          producedTypes.push(good);
          summaryParts.push(`${qty} ${GOOD_INFO[good].name}`);
        }
      }
      producedByPlayer[pi] = producedTypes;

      // Active Factory bonus: 0/1/2/3/5 Doubloons for 1/2/3/4/5 distinct types produced!
      let factoryCoins = 0;
      if (hasActiveBuilding(p, 'factory') && producedTypes.length >= 2) {
        const table = [0, 0, 1, 2, 3, 5];
        factoryCoins = table[Math.min(5, producedTypes.length)];
        p.doubloons += factoryCoins;
      }

      if (summaryParts.length > 0) {
        addLog(
          next,
          'produce',
          `${p.name} produced ${summaryParts.join(', ')}${
            factoryCoins > 0 ? ` (+${factoryCoins}💰 Factory!)` : ''
          }.`
        );
      }
    }

    // Check Chooser's Craftsman Privilege (+1 extra barrel of any good they produced!)
    const chooserEligible = (producedByPlayer[playerIndex] ?? []).filter(
      (g) => next.goodsSupply[g] > 0
    );
    if (chooserEligible.length === 0) {
      finishRolePhase(next, rng);
      return next;
    }
    const chooser = next.players[playerIndex];
    if (chooserEligible.length === 1 && chooser.isAi) {
      const bonusGood = chooserEligible[0];
      next.goodsSupply[bonusGood] -= 1;
      chooser.goods[bonusGood] += 1;
      addLog(
        next,
        'produce',
        `${chooser.name} gained +1 bonus ${GOOD_INFO[bonusGood].name} (Craftsman privilege)!`
      );
      setEvent(
        next,
        'produce',
        playerIndex,
        `+1 ${GOOD_INFO[bonusGood].name.toUpperCase()}`,
        `${chooser.name} produced +1 bonus ${GOOD_INFO[bonusGood].name}!`
      );
      finishRolePhase(next, rng);
      return next;
    }

    // Human Chooser (1+ eligible goods) or AI Chooser (2+ eligible goods) -> prompt for Craftsman privilege barrel!
    next.craftsmanMeta = {
      producedByPlayer,
      awaitingChooserBonus: true,
    };
    next.activePlayerIndex = playerIndex;
    return next;
  }

  // 6. Trader
  if (roleDef.baseKind === 'trader') {
    next.phase = 'trader';
    // Skip players who can't sell immediately
    const n = next.players.length;
    while (next.actedPlayerIndices.length < n) {
      if (
        next.tradingHouse.length >= 4 ||
        getSellableGoods(next, next.activePlayerIndex).length === 0
      ) {
        next.actedPlayerIndices.push(next.activePlayerIndex);
        if (next.actedPlayerIndices.length >= n) {
          addLog(next, 'trade', 'No Governor had a legal good to sell in Trader phase.');
          finishRolePhase(next, rng);
          return next;
        }
        next.activePlayerIndex = (next.activePlayerIndex + 1) % n;
      } else {
        break;
      }
    }
    return next;
  }

  // 7. Captain
  if (roleDef.baseKind === 'captain') {
    next.phase = 'captain';
    next.captainMeta = {
      privilegeUsed: false,
      wharfUsedBy: [],
      consecutiveNoShip: 0,
      inStorageSubphase: false,
      storagePendingPlayers: [],
    };
    advanceCaptainPointer(next, playerIndex, rng);
    return next;
  }

  return next;
}

// --- SETTLER ACTIONS ---

export function useHaciendaAction(
  state: PuertoRicoState,
  playerIndex: number,
  customRng?: () => number
): PuertoRicoState {
  if (state.phase !== 'settler' || state.activePlayerIndex !== playerIndex) return state;
  const player = state.players[playerIndex];
  if (!hasActiveBuilding(player, 'hacienda')) return state;
  if (player.island.length >= 12) return state;
  if (state.settlerMeta?.haciendaUsedBy.includes(playerIndex)) return state;

  const next = cloneState(state);
  const rng = customRng ?? (() => nextStateRandom(next));
  const p = next.players[playerIndex];
  const drawn = drawPlantationFromDeck(next, rng);
  if (!drawn) return state;

  const freeCol: 0 | 1 =
    hasActiveBuilding(p, 'hospice') && next.colonistSupply > 0 ? 1 : 0;
  if (freeCol === 1) next.colonistSupply -= 1;

  p.island.push({
    uid: nextUid(next, 'isl'),
    kind: drawn,
    colonists: freeCol,
  });
  next.settlerMeta?.haciendaUsedBy.push(playerIndex);

  addLog(
    next,
    'role',
    `${p.name} used Hacienda to draw a ${GOOD_INFO[drawn].name} plantation${
      freeCol ? ' (+1 Hospice colonist!)' : ''
    }.`
  );
  return next;
}

export function takeSettlerTile(
  state: PuertoRicoState,
  playerIndex: number,
  choice: { kind: 'plantation'; displayIndex: number } | { kind: 'quarry' } | { kind: 'pass' },
  customRng?: () => number
): PuertoRicoState {
  if (state.phase !== 'settler' || state.activePlayerIndex !== playerIndex) return state;
  const next = cloneState(state);
  const rng = customRng ?? (() => nextStateRandom(next));
  const p = next.players[playerIndex];

  if (choice.kind === 'pass' || p.island.length >= 12) {
    addLog(next, 'role', `${p.name} passed on taking a Settler tile.`);
    advanceStandardTurnOrder(next, rng);
    return next;
  }

  let tileKind: IslandTileKind | null = null;
  if (choice.kind === 'quarry') {
    const canQuarry =
      next.quarriesRemaining > 0 &&
      (next.roleChooserIndex === playerIndex || hasActiveBuilding(p, 'construction_hut'));
    if (!canQuarry) return state;
    next.quarriesRemaining -= 1;
    tileKind = 'quarry';
  } else {
    if (choice.displayIndex < 0 || choice.displayIndex >= next.faceUpPlantations.length) {
      return state;
    }
    tileKind = next.faceUpPlantations.splice(choice.displayIndex, 1)[0];
  }

  const freeCol: 0 | 1 =
    hasActiveBuilding(p, 'hospice') && next.colonistSupply > 0 ? 1 : 0;
  if (freeCol === 1) next.colonistSupply -= 1;

  p.island.push({
    uid: nextUid(next, 'isl'),
    kind: tileKind,
    colonists: freeCol,
  });

  const tileLabel = tileKind === 'quarry' ? 'Quarry' : `${GOOD_INFO[tileKind].name} Plantation`;
  addLog(
    next,
    'role',
    `${p.name} settled a ${tileLabel}${freeCol ? ' (+1 Hospice colonist!)' : ''}.`
  );
  setEvent(next, 'settle', playerIndex, tileLabel.toUpperCase(), `${p.name} settled ${tileLabel}`);
  advanceStandardTurnOrder(next, rng);
  return next;
}

// --- MAYOR ACTIONS ---

export function toggleBuildingColonist(
  state: PuertoRicoState,
  playerIndex: number,
  buildingUid: string,
  delta: 1 | -1
): PuertoRicoState {
  if (state.phase !== 'mayor' || state.activePlayerIndex !== playerIndex) return state;
  const next = cloneState(state);
  const p = next.players[playerIndex];
  const b = p.buildings.find((x) => x.uid === buildingUid);
  if (!b) return state;
  const maxSlots = BUILDINGS[b.buildingId].maxColonists;

  if (delta === 1) {
    if (p.sanJuanColonists <= 0 || b.colonists >= maxSlots) return state;
    b.colonists += 1;
    p.sanJuanColonists -= 1;
  } else {
    if (b.colonists <= 0) return state;
    b.colonists -= 1;
    p.sanJuanColonists += 1;
  }
  return next;
}

export function toggleIslandColonist(
  state: PuertoRicoState,
  playerIndex: number,
  tileUid: string
): PuertoRicoState {
  if (state.phase !== 'mayor' || state.activePlayerIndex !== playerIndex) return state;
  const next = cloneState(state);
  const p = next.players[playerIndex];
  const t = p.island.find((x) => x.uid === tileUid);
  if (!t) return state;

  if (t.colonists === 0) {
    if (p.sanJuanColonists <= 0) return state;
    t.colonists = 1;
    p.sanJuanColonists -= 1;
  } else {
    t.colonists = 0;
    p.sanJuanColonists += 1;
  }
  return next;
}

export function autoStaffPlayerInMayor(
  state: PuertoRicoState,
  playerIndex: number
): PuertoRicoState {
  if (state.phase !== 'mayor' || state.activePlayerIndex !== playerIndex) return state;
  const next = cloneState(state);
  applyAutoAssignColonists(next.players[playerIndex]);
  return next;
}

export function confirmMayorPlacement(
  state: PuertoRicoState,
  playerIndex: number,
  customRng?: () => number
): PuertoRicoState {
  if (state.phase !== 'mayor' || state.activePlayerIndex !== playerIndex) return state;
  const next = cloneState(state);
  const rng = customRng ?? (() => nextStateRandom(next));
  const p = next.players[playerIndex];

  // Official rule: no colonists may remain in San Juan while open slots exist on the board!
  if (p.sanJuanColonists > 0 && (getEmptyCitySlots(p) > 0 || getEmptyIslandSlots(p) > 0)) {
    for (const b of p.buildings) {
      const maxSlots = BUILDINGS[b.buildingId].maxColonists;
      while (b.colonists < maxSlots && p.sanJuanColonists > 0) {
        b.colonists += 1;
        p.sanJuanColonists -= 1;
      }
    }
    for (const t of p.island) {
      if (t.colonists === 0 && p.sanJuanColonists > 0) {
        t.colonists = 1;
        p.sanJuanColonists -= 1;
      }
    }
  }

  setEvent(next, 'mayor', playerIndex, 'STAFFED', `${p.name} assigned their Colonists.`);
  advanceStandardTurnOrder(next, rng);
  return next;
}

// --- BUILDER ACTIONS ---

export function buildCityBuilding(
  state: PuertoRicoState,
  playerIndex: number,
  buildingId: BuildingId | null,
  customRng?: () => number
): PuertoRicoState {
  if (state.phase !== 'builder' || state.activePlayerIndex !== playerIndex) return state;
  const next = cloneState(state);
  const rng = customRng ?? (() => nextStateRandom(next));
  const p = next.players[playerIndex];

  if (!buildingId) {
    addLog(next, 'build', `${p.name} passed on building.`);
    advanceStandardTurnOrder(next, rng);
    return next;
  }

  if (!canBuildBuilding(state, playerIndex, buildingId)) return state;

  const cost = getBuildingCost(state, playerIndex, buildingId);
  const def = BUILDINGS[buildingId];
  p.doubloons -= cost;
  next.buildingSupply[buildingId] -= 1;

  const freeCol = hasActiveBuilding(p, 'university') && next.colonistSupply > 0 ? 1 : 0;
  if (freeCol === 1) next.colonistSupply -= 1;

  p.buildings.push({
    uid: nextUid(next, 'bld'),
    buildingId,
    colonists: freeCol,
  });

  addLog(
    next,
    'build',
    `${p.name} built ${def.name} for ${cost} Doubloon${cost === 1 ? '' : 's'}${
      freeCol ? ' (+1 University colonist!)' : ''
    }!`
  );
  setEvent(next, 'build', playerIndex, `BUILT ${def.name.toUpperCase()}`, `${p.name} built ${def.name} (${cost}💰)`);

  if (getUsedCitySpaces(p) >= 12) {
    triggerEndGame(next, `${p.name} filled all 12 City Spaces`);
  }

  advanceStandardTurnOrder(next, rng);
  return next;
}

// --- CRAFTSMAN BONUS ACTION ---

export function pickCraftsmanBonusGood(
  state: PuertoRicoState,
  playerIndex: number,
  good: GoodType,
  customRng?: () => number
): PuertoRicoState {
  if (
    state.phase !== 'craftsman' ||
    !state.craftsmanMeta?.awaitingChooserBonus ||
    state.roleChooserIndex !== playerIndex
  ) {
    return state;
  }
  const eligible = state.craftsmanMeta.producedByPlayer[playerIndex] ?? [];
  if (!eligible.includes(good) || state.goodsSupply[good] <= 0) return state;

  const next = cloneState(state);
  const rng = customRng ?? (() => nextStateRandom(next));
  next.goodsSupply[good] -= 1;
  next.players[playerIndex].goods[good] += 1;
  addLog(
    next,
    'produce',
    `${next.players[playerIndex].name} chose +1 bonus ${GOOD_INFO[good].name} (Craftsman privilege)!`
  );
  setEvent(
    next,
    'produce',
    playerIndex,
    `+1 ${GOOD_INFO[good].name.toUpperCase()}`,
    `${next.players[playerIndex].name} took +1 bonus ${GOOD_INFO[good].name}!`
  );
  finishRolePhase(next, rng);
  return next;
}

// --- TRADER ACTIONS ---

export function sellGoodInTrader(
  state: PuertoRicoState,
  playerIndex: number,
  good: GoodType | null,
  customRng?: () => number
): PuertoRicoState {
  if (state.phase !== 'trader' || state.activePlayerIndex !== playerIndex) return state;
  const next = cloneState(state);
  const rng = customRng ?? (() => nextStateRandom(next));
  const p = next.players[playerIndex];

  if (!good) {
    addLog(next, 'trade', `${p.name} passed on trading.`);
    advanceStandardTurnOrder(next, rng);
    return next;
  }

  if (!getSellableGoods(state, playerIndex).includes(good)) return state;
  const price = getTradePrice(state, playerIndex, good);
  p.goods[good] -= 1;
  p.doubloons += price;
  next.tradingHouse.push(good);

  addLog(
    next,
    'trade',
    `${p.name} sold 1 ${GOOD_INFO[good].name} to the Trading House for +${price} Doubloon${
      price === 1 ? '' : 's'
    }!`
  );
  setEvent(
    next,
    'trade',
    playerIndex,
    `+${price} DOUBLOONS`,
    `${p.name} sold ${GOOD_INFO[good].name} for ${price}💰`
  );

  advanceStandardTurnOrder(next, rng);
  return next;
}

// --- CAPTAIN ACTIONS ---

function advanceCaptainPointer(
  state: PuertoRicoState,
  startIdx: number,
  rng: () => number
): void {
  const meta = state.captainMeta;
  if (!meta) return;
  const n = state.players.length;
  let idx = startIdx;

  while (meta.consecutiveNoShip < n) {
    const opts = getLegalShipments(state, idx);
    if (opts.length > 0) {
      state.activePlayerIndex = idx;
      return;
    }
    meta.consecutiveNoShip += 1;
    idx = (idx + 1) % n;
  }

  // Nobody can ship anymore -> enter Storage / Spoilage check!
  const pending: number[] = [];
  const startStorage = state.roleChooserIndex ?? 0;
  for (let s = 0; s < n; s++) {
    const pi = (startStorage + s) % n;
    if (playerNeedsStorageDecision(state.players[pi])) {
      pending.push(pi);
    }
  }

  if (pending.length > 0) {
    meta.inStorageSubphase = true;
    meta.storagePendingPlayers = pending;
    state.activePlayerIndex = pending[0];
    return;
  }

  finishRolePhase(state, rng);
}

export function shipGoodsInCaptain(
  state: PuertoRicoState,
  playerIndex: number,
  good: GoodType | null,
  target: string,
  customRng?: () => number
): PuertoRicoState {
  if (
    state.phase !== 'captain' ||
    !state.captainMeta ||
    state.captainMeta.inStorageSubphase ||
    state.activePlayerIndex !== playerIndex
  ) {
    return state;
  }

  // Optional Private Wharf pass: ONLY legal when 0 public Cargo Ship options exist!
  if (target === 'pass_wharf') {
    if (!canPassOptionalWharf(state, playerIndex)) return state;
    const next = cloneState(state);
    const rng = customRng ?? (() => nextStateRandom(next));
    const p = next.players[playerIndex];
    const meta = next.captainMeta!;
    addLog(next, 'ship', `${p.name} chose not to use their optional Private Wharf.`);
    meta.consecutiveNoShip += 1;
    advanceCaptainPointer(next, (playerIndex + 1) % next.players.length, rng);
    return next;
  }

  if (!good) return state;

  const legal = getLegalShipments(state, playerIndex).find(
    (o) => o.good === good && o.target === target
  );
  if (!legal) return state;

  const next = cloneState(state);
  const rng = customRng ?? (() => nextStateRandom(next));
  const p = next.players[playerIndex];
  const meta = next.captainMeta!;

  p.goods[good] -= legal.quantity;
  if (target === 'wharf') {
    next.goodsSupply[good] += legal.quantity;
    meta.wharfUsedBy.push(playerIndex);
  } else {
    const ship = next.cargoShips.find((s) => s.id === target);
    if (!ship) return state;
    ship.good = good;
    ship.count += legal.quantity;
  }

  if (next.roleChooserIndex === playerIndex && !meta.privilegeUsed) {
    meta.privilegeUsed = true;
  }

  p.vpChips += legal.vpEarned;
  if (next.vpPool <= legal.vpEarned) {
    next.vpPool = 0;
    triggerEndGame(next, 'Victory Point chip supply exhausted');
  } else {
    next.vpPool -= legal.vpEarned;
  }

  addLog(
    next,
    'ship',
    `${p.name} shipped ${legal.quantity} ${GOOD_INFO[good].name} via ${
      target === 'wharf' ? 'Wharf' : `Cargo Ship`
    } for +${legal.vpEarned} VP!`
  );
  setEvent(
    next,
    'ship',
    playerIndex,
    `+${legal.vpEarned} VP`,
    `${p.name} shipped ${legal.quantity} ${GOOD_INFO[good].name} (+${legal.vpEarned} VP)`
  );

  meta.consecutiveNoShip = 0;
  advanceCaptainPointer(next, (playerIndex + 1) % next.players.length, rng);
  return next;
}

export function resolveCaptainStorage(
  state: PuertoRicoState,
  playerIndex: number,
  warehouseGoods: GoodType[],
  windroseGood: GoodType | null,
  customRng?: () => number
): PuertoRicoState {
  if (
    state.phase !== 'captain' ||
    !state.captainMeta?.inStorageSubphase ||
    state.activePlayerIndex !== playerIndex
  ) {
    return state;
  }

  const next = cloneState(state);
  const rng = customRng ?? (() => nextStateRandom(next));
  const p = next.players[playerIndex];
  const meta = next.captainMeta!;

  const whCap = getWarehouseCapacity(p);
  const keptTypes = new Set<GoodType>(warehouseGoods.slice(0, whCap));

  let keptSingle: GoodType | null = null;
  if (windroseGood && !keptTypes.has(windroseGood) && p.goods[windroseGood] > 0) {
    keptSingle = windroseGood;
  } else {
    // Auto-pick most valuable non-warehoused good for the 1 free barrel
    const fallback = [...GOODS_ORDER]
      .reverse()
      .find((g) => !keptTypes.has(g) && p.goods[g] > 0);
    keptSingle = fallback ?? null;
  }

  const spoiledParts: string[] = [];
  for (const g of GOODS_ORDER) {
    if (keptTypes.has(g)) continue;
    const keepAmt = g === keptSingle ? Math.min(1, p.goods[g]) : 0;
    const spoil = p.goods[g] - keepAmt;
    if (spoil > 0) {
      p.goods[g] = keepAmt;
      next.goodsSupply[g] += spoil;
      spoiledParts.push(`${spoil} ${GOOD_INFO[g].name}`);
    }
  }

  if (spoiledParts.length > 0) {
    addLog(next, 'ship', `${p.name} stored goods; spoiled: ${spoiledParts.join(', ')}.`);
  }

  meta.storagePendingPlayers = meta.storagePendingPlayers.filter((i) => i !== playerIndex);
  if (meta.storagePendingPlayers.length > 0) {
    next.activePlayerIndex = meta.storagePendingPlayers[0];
  } else {
    finishRolePhase(next, rng);
  }
  return next;
}

// ============================================================================
// TACTICAL AI ENGINE (Plays smart 2P / 3P / 4P / 5P Puerto Rico!)
// ============================================================================

export function runAiStep(
  state: PuertoRicoState,
  customRng?: () => number
): PuertoRicoState {
  if (state.phase === 'game_over') return state;
  const actorIdx =
    state.phase === 'select_role' ? state.roleSelectorIndex : state.activePlayerIndex;
  const ai = state.players[actorIdx];
  if (!ai?.isAi) return state;
  const baseHolder = { seed: state.seed, rng: state.rng };
  const rng = customRng ?? (() => nextStateRandom(baseHolder));

  // 1. Role Selection
  if (state.phase === 'select_role') {
    let bestRole: RoleId = state.availableRoles[0];
    let bestScore = -999;

    for (const rid of state.availableRoles) {
      const def = ROLES[rid];
      let score = (state.roleDoubloons[rid] ?? 0) * 2.4;

      if (def.baseKind === 'captain') {
        const goods = getTotalGoods(ai);
        const shippable = goods > 0 ? Math.min(goods, 5) : 0;
        score += shippable * 2.6 + (hasActiveBuilding(ai, 'harbor') ? 3 : 0);
        if (goods === 0) score -= 5;
      } else if (def.baseKind === 'craftsman') {
        const prod = computePlayerProduction(ai);
        const totalProd = GOODS_ORDER.reduce((s, g) => s + prod[g], 0);
        score += totalProd * 2.2 + (totalProd > 0 ? 1.5 : -4);
        if (hasActiveBuilding(ai, 'factory')) score += 2.5;
      } else if (def.baseKind === 'builder') {
        const affordable = ALL_BUILDING_IDS.filter((bid) => {
          if ((state.buildingSupply[bid] ?? 0) <= 0 || hasBuilding(ai, bid)) return false;
          const bdef = BUILDINGS[bid];
          if (getUsedCitySpaces(ai) + bdef.citySpaces > 12) return false;
          const qd = Math.min(bdef.column, getActiveQuarriesCount(ai));
          return ai.doubloons >= Math.max(0, bdef.cost - qd - 1);
        });
        score += affordable.length > 0 ? 4.5 + Math.min(ai.doubloons, 8) * 0.45 : -5;
      } else if (def.baseKind === 'mayor') {
        const emptyNeed = getEmptyCitySlots(ai) + getEmptyIslandSlots(ai);
        score += emptyNeed > 0 ? 3.5 + Math.min(emptyNeed, 4) * 1.1 : -2;
      } else if (def.baseKind === 'trader') {
        const sellable = getSellableGoods(state, actorIdx);
        if (sellable.length > 0) {
          const maxVal = Math.max(
            ...sellable.map((g) => GOOD_INFO[g].tradeValue + 1)
          );
          score += maxVal * 1.85;
        } else {
          score -= 5;
        }
      } else if (def.baseKind === 'settler') {
        score += ai.island.length < 10 ? 3.2 : 0.5;
        if (state.quarriesRemaining > 0 && getActiveQuarriesCount(ai) < 2) score += 2.2;
      } else if (def.baseKind === 'prospector') {
        score += 2.6;
      }

      score += rng() * 0.35;
      if (score > bestScore) {
        bestScore = score;
        bestRole = rid;
      }
    }

    return selectRole(state, actorIdx, bestRole, rng);
  }

  // 2. Settler
  if (state.phase === 'settler') {
    let cur = state;
    if (
      hasActiveBuilding(cur.players[actorIdx], 'hacienda') &&
      cur.players[actorIdx].island.length < 11 &&
      !cur.settlerMeta?.haciendaUsedBy.includes(actorIdx)
    ) {
      cur = useHaciendaAction(cur, actorIdx, rng);
    }
    const p = cur.players[actorIdx];
    if (p.island.length >= 12) {
      return takeSettlerTile(cur, actorIdx, { kind: 'pass' }, rng);
    }

    const canQuarry =
      cur.quarriesRemaining > 0 &&
      (cur.roleChooserIndex === actorIdx || hasActiveBuilding(p, 'construction_hut'));
    if (canQuarry && p.island.filter((t) => t.kind === 'quarry').length < 2) {
      return takeSettlerTile(cur, actorIdx, { kind: 'quarry' }, rng);
    }

    if (cur.faceUpPlantations.length > 0) {
      let bestIdx = 0;
      let bestScore = -99;
      cur.faceUpPlantations.forEach((crop, idx) => {
        let s = GOOD_INFO[crop].tradeValue * 1.4;
        if (crop === 'corn') s += 4.2;
        if (p.buildings.some((b) => BUILDINGS[b.buildingId].produces === crop)) s += 3.8;
        if (s > bestScore) {
          bestScore = s;
          bestIdx = idx;
        }
      });
      return takeSettlerTile(
        cur,
        actorIdx,
        { kind: 'plantation', displayIndex: bestIdx },
        rng
      );
    }
    return takeSettlerTile(cur, actorIdx, { kind: 'pass' }, rng);
  }

  // 3. Mayor
  if (state.phase === 'mayor') {
    const staffed = autoStaffPlayerInMayor(state, actorIdx);
    return confirmMayorPlacement(staffed, actorIdx, rng);
  }

  // 4. Builder
  if (state.phase === 'builder') {
    const affordable = ALL_BUILDING_IDS.filter((bid) =>
      canBuildBuilding(state, actorIdx, bid)
    );
    if (affordable.length === 0) {
      return buildCityBuilding(state, actorIdx, null, rng);
    }

    let bestBid: BuildingId | null = null;
    let bestScore = 1.0;

    for (const bid of affordable) {
      const def = BUILDINGS[bid];
      const cost = getBuildingCost(state, actorIdx, bid);
      let s = def.vp * 2.4 - cost * 0.35;

      // Strongly prioritize matching production plants for unrefined crops on island!
      if (def.produces) {
        const cropCount = ai.island.filter((t) => t.kind === def.produces).length;
        const existingCap = ai.buildings
          .filter((b) => BUILDINGS[b.buildingId].produces === def.produces)
          .reduce((sum, b) => sum + BUILDINGS[b.buildingId].maxColonists, 0);
        if (cropCount > existingCap) s += 5.5 + GOOD_INFO[def.produces].tradeValue;
        else s -= 2.5;
      }

      // Strong engine buildings
      if (bid === 'small_market' && state.round <= 4) s += 4.2;
      if (bid === 'harbor' || bid === 'wharf') s += 5.2;
      if (bid === 'factory' && ai.island.length >= 4) s += 4.6;
      if (bid === 'hospice' || bid === 'university') s += 3.8;
      if (def.category === 'violet_large') s += state.round >= 6 ? 7.5 : 3.5;

      s += rng() * 0.4;
      if (s > bestScore) {
        bestScore = s;
        bestBid = bid;
      }
    }

    return buildCityBuilding(state, actorIdx, bestBid, rng);
  }

  // 5. Craftsman chooser bonus
  if (state.phase === 'craftsman' && state.craftsmanMeta?.awaitingChooserBonus) {
    const eligible = (state.craftsmanMeta.producedByPlayer[actorIdx] ?? []).filter(
      (g) => state.goodsSupply[g] > 0
    );
    if (eligible.length > 0) {
      eligible.sort((a, b) => GOOD_INFO[b].tradeValue - GOOD_INFO[a].tradeValue);
      return pickCraftsmanBonusGood(state, actorIdx, eligible[0], rng);
    }
    return state;
  }

  // 6. Trader
  if (state.phase === 'trader') {
    const sellable = getSellableGoods(state, actorIdx);
    if (sellable.length === 0) return sellGoodInTrader(state, actorIdx, null, rng);
    sellable.sort(
      (a, b) => getTradePrice(state, actorIdx, b) - getTradePrice(state, actorIdx, a)
    );
    const top = sellable[0];
    if (getTradePrice(state, actorIdx, top) <= 0) {
      return sellGoodInTrader(state, actorIdx, null, rng);
    }
    return sellGoodInTrader(state, actorIdx, top, rng);
  }

  // 7. Captain
  if (state.phase === 'captain' && state.captainMeta) {
    if (state.captainMeta.inStorageSubphase) {
      const whCap = getWarehouseCapacity(ai);
      const owned = GOODS_ORDER.filter((g) => ai.goods[g] > 0).sort(
        (a, b) =>
          ai.goods[b] * 2 +
          GOOD_INFO[b].tradeValue -
          (ai.goods[a] * 2 + GOOD_INFO[a].tradeValue)
      );
      const whGoods = owned.slice(0, whCap);
      const rest = owned.slice(whCap).sort(
        (a, b) => GOOD_INFO[b].tradeValue - GOOD_INFO[a].tradeValue
      );
      return resolveCaptainStorage(state, actorIdx, whGoods, rest[0] ?? null, rng);
    }

    const opts = getLegalShipments(state, actorIdx);
    if (opts.length > 0) {
      opts.sort((a, b) => b.vpEarned - a.vpEarned || b.quantity - a.quantity);
      return shipGoodsInCaptain(state, actorIdx, opts[0].good, opts[0].target, rng);
    }
  }

  return state;
}
