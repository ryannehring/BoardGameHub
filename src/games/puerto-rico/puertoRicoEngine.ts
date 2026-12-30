import { generateCryptoSeed, nextStateRandom, resolveGameSeed, shuffleArray } from '../../hub/random';
import { distinctNames } from '../../hub/words';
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
  Extra,
  FieldLack,
  GoodType,
  HarvestRow,
  IslandTileKind,
  PrHappening,
  PuertoRicoConfig,
  PuertoRicoPlayer,
  PuertoRicoState,
  RoleId,
  ScoreBreakdown,
  SkipReason,
} from './types';

function cloneState(state: PuertoRicoState): PuertoRicoState {
  return structuredClone(state);
}

function nextUid(state: PuertoRicoState, prefix: string): string {
  state.nextUid += 1;
  return `${prefix}_${state.nextUid}`;
}

/** Enough for a long last round, and for whoever comes back after a while. */
const MOST_EVENTS = 200;

function tell(state: PuertoRicoState, happening: PrHappening): void {
  state.nextUid += 1;
  state.events = [...(state.events ?? []).slice(1 - MOST_EVENTS), { ...happening, id: state.nextUid, round: state.round }];
}

/** Several players who are skipped one after the other for the same reason are one piece of news. */
function tellSkipped(state: PuertoRicoState, player: number, role: 'trader' | 'captain', why: SkipReason): void {
  const last = state.events?.at(-1);
  if (last?.kind === 'skip' && last.role === role && last.why === why) last.players.push(player);
  else tell(state, { kind: 'skip', players: [player], role, why });
}

function startLastRound(state: PuertoRicoState, why: Extract<PrHappening, { kind: 'last-round' }>): void {
  if (state.endGameTriggered) return;
  state.endGameTriggered = true;
  tell(state, why);
}

/** Hospice and University: the new worker comes from the supply, or from the worker ship if that is empty. */
function takeFreeWorker(state: PuertoRicoState, player: PuertoRicoPlayer, building: 'hospice' | 'university'): 0 | 1 {
  if (!hasActiveBuilding(player, building)) return 0;
  if (state.colonistSupply > 0) state.colonistSupply -= 1;
  else if (state.colonistShip > 0) state.colonistShip -= 1;
  else return 0;
  return 1;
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

/** Whoever picks the Settler may take a quarry, and with a Construction Hut everybody may. */
export function mayTakeQuarry(state: PuertoRicoState, playerIndex: number): boolean {
  return state.quarriesRemaining > 0 && (state.roleChooserIndex === playerIndex || hasActiveBuilding(state.players[playerIndex], 'construction_hut'));
}

/** There is room on the island, and something to put there. */
export function canTakeField(state: PuertoRicoState, playerIndex: number): boolean {
  return state.players[playerIndex].island.length < 12 && (state.faceUpPlantations.length > 0 || mayTakeQuarry(state, playerIndex));
}

/** An active unused Hacienda can still draw a surprise field from the plantation deck/discard. */
export function canDrawHacienda(state: PuertoRicoState, playerIndex: number): boolean {
  const player = state.players[playerIndex];
  return (
    player.island.length < 12 &&
    hasActiveBuilding(player, 'hacienda') &&
    !state.settlerMeta?.haciendaUsedBy.includes(playerIndex) &&
    state.plantationDeck.length + state.plantationDiscard.length > 0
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

/** What makes a sale of this player worth more than the price of the good. */
export function getTradeExtras(state: PuertoRicoState, playerIndex: number): Extra[] {
  const player = state.players[playerIndex];
  return [
    ...(state.phase === 'trader' && state.roleChooserIndex === playerIndex ? ['trader' as const] : []),
    ...(['small_market', 'large_market'] as const).filter((id) => hasActiveBuilding(player, id)),
  ];
}

/** What makes a shipment of this player worth more than its barrels. */
export function getShipmentExtras(state: PuertoRicoState, playerIndex: number): Extra[] {
  const meta = state.captainMeta;
  return [
    ...(state.roleChooserIndex === playerIndex && meta && !meta.privilegeUsed ? ['captain' as const] : []),
    ...(hasActiveBuilding(state.players[playerIndex], 'harbor') ? ['harbor' as const] : []),
  ];
}

export function getTradePrice(
  state: PuertoRicoState,
  playerIndex: number,
  good: GoodType
): number {
  return getTradeExtras(state, playerIndex).reduce((sum, extra) => sum + (extra === 'large_market' ? 2 : 1), GOOD_INFO[good].tradeValue);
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

  const extra = getShipmentExtras(state, playerIndex).length;

  for (const good of GOODS_ORDER) {
    const owned = player.goods[good];
    if (owned <= 0) continue;

    // A kind of good has one ship. If it needs a new one, it must be an empty ship that takes the most of it.
    const own = state.cargoShips.filter((s) => s.good === good);
    const ships = own.length > 0 ? own : state.cargoShips.filter((s) => s.good === null);
    const room = (ship: CargoShip) => Math.min(owned, ship.capacity - ship.count);
    const most = Math.max(0, ...ships.map(room));
    for (const ship of ships) {
      if (most === 0 || room(ship) < most) continue;
      options.push({
        good,
        target: ship.id,
        quantity: most,
        vpEarned: most + extra,
      });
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
        vpEarned: owned + extra,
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

type IdleField = { uid: string; good: GoodType; why: FieldLack };

/** The fields that would give nothing at a harvest now, and what each of them lacks. */
export function idleFields(player: PuertoRicoPlayer): IdleField[] {
  return GOODS_ORDER.flatMap((good) => {
    const fields = player.island.filter((t) => t.kind === good).sort((a, b) => b.colonists - a.colonists);
    const works = player.buildings.filter((b) => BUILDINGS[b.buildingId].produces === good);
    const staff = good === 'corn' ? fields.length : works.reduce((n, b) => n + b.colonists, 0);
    const room = good === 'corn' ? fields.length : works.reduce((n, b) => n + BUILDINGS[b.buildingId].maxColonists, 0);
    return fields.flatMap(({ uid, colonists }, i): IdleField[] => {
      const inside = i < staff ? null : i < room ? 'staff' : 'building';
      if (colonists > 0) return inside ? [{ uid, good, why: inside }] : [];
      return [{ uid, good, why: inside ? (`worker+${inside}` as const) : 'worker' }];
    });
  });
}

/** What the harvest gives one player, with `supply` as the barrels that are left for them. */
function harvestFor(player: PuertoRicoPlayer, seat: number, supply: Record<GoodType, number>): HarvestRow {
  const wanted = computePlayerProduction(player);
  const row: HarvestRow = { player: seat, got: {}, coins: 0, idle: [] };
  for (const good of GOODS_ORDER) {
    const count = Math.min(wanted[good], supply[good]);
    if (count > 0) row.got[good] = count;
    if (count < wanted[good]) row.idle.push({ good, count: wanted[good] - count, why: 'supply' });
  }
  for (const { good, why } of idleFields(player)) {
    const same = row.idle.find((i) => i.good === good && i.why === why);
    if (same) same.count += 1;
    else row.idle.push({ good, count: 1, why });
  }
  if (hasActiveBuilding(player, 'factory')) row.coins = [0, 0, 1, 2, 3, 5][Object.keys(row.got).length];
  return row;
}

export function computeScores(state: PuertoRicoState): ScoreBreakdown[] {
  return state.players
    .map((p, idx) => {
      const buildingVp = p.buildings.reduce(
        (sum, b) => sum + BUILDINGS[b.buildingId].vp,
        0
      );
      const largeBuildingBonuses: ScoreBreakdown['largeBuildingBonuses'] = {};

      for (const b of p.buildings) {
        const def = BUILDINGS[b.buildingId];
        if (def.category !== 'violet_large' || b.colonists <= 0) continue;

        if (b.buildingId === 'guild_hall') {
          largeBuildingBonuses.guild_hall = p.buildings.reduce((pts, { buildingId }) => {
            const { category } = BUILDINGS[buildingId];
            return pts + (category === 'production_large' ? 2 : category === 'production_small' ? 1 : 0);
          }, 0);
        } else if (b.buildingId === 'residence') {
          largeBuildingBonuses.residence = Math.max(4, p.island.length - 5);
        } else if (b.buildingId === 'fortress') {
          largeBuildingBonuses.fortress = Math.floor(getTotalColonists(p) / 3);
        } else if (b.buildingId === 'customs_house') {
          largeBuildingBonuses.customs_house = Math.floor(p.vpChips / 4);
        } else if (b.buildingId === 'city_hall') {
          largeBuildingBonuses.city_hall = p.buildings.filter(({ buildingId }) => !BUILDINGS[buildingId].produces).length;
        }
      }

      const largeBuildingBonusVp = Object.values(largeBuildingBonuses).reduce((sum, pts) => sum + pts, 0);
      const totalVp = p.vpChips + buildingVp + largeBuildingBonusVp;
      const tieBreaker = p.doubloons + getTotalGoods(p);

      return {
        playerIndex: idx,
        playerId: p.id,
        name: p.name,
        vpChips: p.vpChips,
        buildingVp,
        largeBuildingBonusVp,
        largeBuildingBonuses,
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
    name: cfg.name.trim() || `Player ${idx + 1}`,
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
    finalScores: null,
    winnerIndices: [],
    events: [],
    nextUid: uidCounter,
    seed: holder.seed,
    rng: holder.rng,
  };

  tell(state, { kind: 'round', governor: 0 });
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
  } else if (state.phase === 'mayor') {
    // The mayor's last duty, after everybody has placed: a worker for each empty place in a building, and at least one per player.
    const wanted = Math.max(state.players.length, state.players.reduce((sum, p) => sum + getEmptyCitySlots(p), 0));
    const missing = Math.max(0, wanted - state.colonistShip);
    const added = Math.min(missing, state.colonistSupply);
    state.colonistSupply -= added;
    state.colonistShip += added;
    tell(state, { kind: 'worker-ship', aboard: state.colonistShip, left: state.colonistSupply });
    if (added < missing) startLastRound(state, { kind: 'last-round', why: 'workers' });
  } else if (state.phase === 'trader') {
    if (state.tradingHouse.length >= 4) {
      for (const g of state.tradingHouse) {
        state.goodsSupply[g] += 1;
      }
      state.tradingHouse = [];
      tell(state, { kind: 'house-cleared' });
    }
  } else if (state.phase === 'captain') {
    // Full Cargo Ships sail and empty back into Goods Supply!
    for (const ship of state.cargoShips) {
      if (ship.good && ship.count >= ship.capacity) {
        state.goodsSupply[ship.good] += ship.count;
        tell(state, { kind: 'sailed', good: ship.good, count: ship.count });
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
      tell(state, { kind: 'over' });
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
    tell(state, { kind: 'round', governor: state.governorIndex });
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
  if (state.phase === 'trader') findSeller(state, rng);
}

/** Goes on to the next player who can sell something, and tells why the others are skipped. */
function findSeller(state: PuertoRicoState, rng: () => number): void {
  const n = state.players.length;
  while (state.actedPlayerIndices.length < n) {
    const seat = state.activePlayerIndex;
    if (getSellableGoods(state, seat).length > 0) return;
    tellSkipped(state, seat, 'trader', state.tradingHouse.length >= 4 ? 'full' : getTotalGoods(state.players[seat]) > 0 ? 'taken' : 'nothing');
    state.actedPlayerIndices.push(seat);
    state.activePlayerIndex = (seat + 1) % n;
  }
  finishRolePhase(state, rng);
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

  // 1. Prospector resolves immediately!
  if (roleDef.baseKind === 'prospector') {
    player.doubloons += 1;
    tell(next, { kind: 'role', player: playerIndex, role: roleId, coins: bonusCoins + 1 });
    finishRolePhase(next, rng);
    return next;
  }
  tell(next, { kind: 'role', player: playerIndex, role: roleId, coins: bonusCoins });

  // 2. Settler
  if (roleDef.baseKind === 'settler') {
    next.phase = 'settler';
    next.settlerMeta = { haciendaUsedBy: [] };
    return next;
  }

  // 3. Mayor: the workers go around, then everybody places theirs. The ship is filled again at the end.
  if (roleDef.baseKind === 'mayor') {
    next.phase = 'mayor';
    const n = next.players.length;
    const got = next.players.map(() => 0);
    if (next.colonistSupply > 0) {
      next.colonistSupply -= 1;
      got[playerIndex] += 1;
    }
    for (let i = 0; i < next.colonistShip; i++) got[(playerIndex + i) % n] += 1;
    next.colonistShip = 0;
    next.players.forEach((p, i) => { p.sanJuanColonists += got[i]; });
    tell(next, { kind: 'workers', got });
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
    const rows = next.players.map((_, step) => {
      const seat = (playerIndex + step) % next.players.length;
      const p = next.players[seat];
      const row = harvestFor(p, seat, next.goodsSupply);
      for (const [good, count] of Object.entries(row.got) as [GoodType, number][]) {
        next.goodsSupply[good] -= count;
        p.goods[good] += count;
      }
      p.doubloons += row.coins;
      return row;
    });
    tell(next, { kind: 'harvest', rows });
    const producedByPlayer = Object.fromEntries(rows.map(({ player: seat, got }) => [seat, Object.keys(got) as GoodType[]]));

    // The privilege: one more barrel of a kind the chooser has just harvested, if there are any left
    if (!producedByPlayer[playerIndex].some((g) => next.goodsSupply[g] > 0)) {
      finishRolePhase(next, rng);
      return next;
    }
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
    findSeller(next, rng);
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

  // The Hospice brings a worker for the field that is taken next, not for this one.
  p.island.push({ uid: nextUid(next, 'isl'), kind: drawn, colonists: 0 });
  next.settlerMeta?.haciendaUsedBy.push(playerIndex);
  tell(next, { kind: 'field', player: playerIndex, tile: drawn, drawn: true, worker: false });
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
    tell(next, { kind: 'pass', player: playerIndex, role: 'settler' });
    advanceStandardTurnOrder(next, rng);
    return next;
  }

  let tileKind: IslandTileKind | null = null;
  if (choice.kind === 'quarry') {
    if (!mayTakeQuarry(state, playerIndex)) return state;
    next.quarriesRemaining -= 1;
    tileKind = 'quarry';
  } else {
    if (choice.displayIndex < 0 || choice.displayIndex >= next.faceUpPlantations.length) {
      return state;
    }
    tileKind = next.faceUpPlantations.splice(choice.displayIndex, 1)[0];
  }

  const colonists = takeFreeWorker(next, p, 'hospice');
  p.island.push({ uid: nextUid(next, 'isl'), kind: tileKind, colonists });
  tell(next, { kind: 'field', player: playerIndex, tile: tileKind, drawn: false, worker: colonists > 0 });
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

/** Nobody may keep workers in town while there is a free place for them. So many still need one. */
export function getWorkersToPlace(player: PuertoRicoPlayer): number {
  return Math.min(player.sanJuanColonists, getEmptyCitySlots(player) + getEmptyIslandSlots(player));
}

export function confirmMayorPlacement(
  state: PuertoRicoState,
  playerIndex: number,
  customRng?: () => number
): PuertoRicoState {
  if (state.phase !== 'mayor' || state.activePlayerIndex !== playerIndex) return state;
  if (getWorkersToPlace(state.players[playerIndex]) > 0) return state;
  const next = cloneState(state);
  const rng = customRng ?? (() => nextStateRandom(next));
  tell(next, { kind: 'placed', player: playerIndex, waiting: next.players[playerIndex].sanJuanColonists });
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
    tell(next, { kind: 'pass', player: playerIndex, role: 'builder' });
    advanceStandardTurnOrder(next, rng);
    return next;
  }

  if (!canBuildBuilding(state, playerIndex, buildingId)) return state;

  const cost = getBuildingCost(state, playerIndex, buildingId);
  p.doubloons -= cost;
  next.buildingSupply[buildingId] -= 1;

  const colonists = takeFreeWorker(next, p, 'university');
  p.buildings.push({ uid: nextUid(next, 'bld'), buildingId, colonists });
  tell(next, { kind: 'build', player: playerIndex, building: buildingId, cost, worker: colonists > 0 });
  if (getUsedCitySpaces(p) >= 12) startLastRound(next, { kind: 'last-round', why: 'city', player: playerIndex });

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
  tell(next, { kind: 'bonus', player: playerIndex, good });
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
    tell(next, { kind: 'pass', player: playerIndex, role: 'trader' });
    advanceStandardTurnOrder(next, rng);
    return next;
  }

  if (!getSellableGoods(state, playerIndex).includes(good)) return state;
  const price = getTradePrice(state, playerIndex, good);
  p.goods[good] -= 1;
  p.doubloons += price;
  next.tradingHouse.push(good);

  tell(next, { kind: 'sell', player: playerIndex, good, coins: price, extras: getTradeExtras(state, playerIndex) });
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
    if (!meta.served?.includes(idx)) {
      meta.served = [...(meta.served ?? []), idx];
      tellSkipped(state, idx, 'captain', getTotalGoods(state.players[idx]) > 0 ? 'no-room' : 'nothing');
    }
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
    const meta = next.captainMeta!;
    tell(next, { kind: 'pass', player: playerIndex, role: 'captain' });
    meta.served = [...(meta.served ?? []), playerIndex];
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
  meta.served = [...(meta.served ?? []), playerIndex];

  if (next.roleChooserIndex === playerIndex && !meta.privilegeUsed) {
    meta.privilegeUsed = true;
  }

  p.vpChips += legal.vpEarned;
  next.vpPool = Math.max(0, next.vpPool - legal.vpEarned);
  tell(next, {
    kind: 'ship', player: playerIndex, good, count: legal.quantity, points: legal.vpEarned,
    ship: next.cargoShips.find((s) => s.id === target)?.capacity ?? null, extras: getShipmentExtras(state, playerIndex),
  });
  if (next.vpPool === 0) startLastRound(next, { kind: 'last-round', why: 'points' });

  meta.consecutiveNoShip = 0;
  advanceCaptainPointer(next, (playerIndex + 1) % next.players.length, rng);
  return next;
}

type Barrels = Partial<Record<GoodType, number>>;

/** What stays and what spoils after shipping: whole kinds in a warehouse, and one single barrel of another kind. */
export function keepBarrels(player: PuertoRicoPlayer, warehouse: readonly GoodType[], single: GoodType | null): { kept: Barrels; lost: Barrels } {
  const whole = [...new Set(warehouse)].slice(0, getWarehouseCapacity(player));
  const others = GOODS_ORDER.filter((g) => player.goods[g] > 0 && !whole.includes(g));
  // One barrel always stays. Without a choice it is the most valuable one.
  const one = single && others.includes(single) ? single : others.at(-1);
  const kept: Barrels = {};
  const lost: Barrels = {};
  for (const g of GOODS_ORDER) {
    const count = player.goods[g];
    const stays = whole.includes(g) ? count : g === one ? 1 : 0;
    if (stays > 0) kept[g] = stays;
    if (count > stays) lost[g] = count - stays;
  }
  return { kept, lost };
}

/** The choice that lets the fewest barrels spoil. If there are several, the one that keeps the more valuable goods. */
export function bestStorage(player: PuertoRicoPlayer): { warehouse: GoodType[]; single: GoodType | null } {
  const owned = GOODS_ORDER.filter((g) => player.goods[g] > 0);
  const room = getWarehouseCapacity(player);
  const sets = owned.reduce<GoodType[][]>((all, g) => [...all, ...all.map((set) => [...set, g])], [[]]).filter((set) => set.length <= room);
  const choices = sets.flatMap((warehouse) => {
    const others = owned.filter((g) => !warehouse.includes(g));
    return (others.length > 0 ? others : [null]).map((single) => ({ warehouse, single }));
  });
  const worth = ({ warehouse, single }: (typeof choices)[number]) => (Object.entries(keepBarrels(player, warehouse, single).kept) as [GoodType, number][])
    .reduce((sum, [g, count]) => sum + count * (100 + GOOD_INFO[g].tradeValue), 0);
  return choices.reduce((best, choice) => (worth(choice) > worth(best) ? choice : best));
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

  const { kept, lost } = keepBarrels(p, warehouseGoods, windroseGood);
  for (const g of GOODS_ORDER) {
    p.goods[g] = kept[g] ?? 0;
    next.goodsSupply[g] += lost[g] ?? 0;
  }
  if (Object.keys(lost).length > 0) tell(next, { kind: 'spoiled', player: playerIndex, lost, kept });

  meta.storagePendingPlayers = meta.storagePendingPlayers.filter((i) => i !== playerIndex);
  if (meta.storagePendingPlayers.length > 0) {
    next.activePlayerIndex = meta.storagePendingPlayers[0];
  } else {
    finishRolePhase(next, rng);
  }
  return next;
}

// ============================================================================
// SEATS THAT CHANGE HANDS (possible at any time, also in the middle of somebody's turn)
// ============================================================================

/** The computer plays for somebody who is gone, until they are back. */
export function setStandIn(state: PuertoRicoState, playerId: string, on: boolean): PuertoRicoState {
  const seat = state.players.findIndex((p) => p.id === playerId);
  if (state.phase === 'game_over' || seat < 0 || (on ? state.players[seat].isAi : !state.players[seat].standIn)) return state;
  const next = cloneState(state);
  next.players[seat].isAi = on;
  next.players[seat].standIn = on || undefined;
  tell(next, { kind: 'away', player: seat, on });
  return next;
}

/** A person sits down on the seat of a computer player. */
export function takeOver(state: PuertoRicoState, playerId: string, name: string): PuertoRicoState {
  const seat = state.players.findIndex((p) => p.id === playerId);
  if (state.phase === 'game_over' || !state.players[seat]?.isAi) return state;
  const next = cloneState(state);
  const player = next.players[seat];
  const before = player.name;
  const others = next.players.filter((p) => p !== player).map((p) => p.name);
  player.name = distinctNames([...others, name.trim() || before]).pop()!;
  player.isAi = false;
  player.standIn = undefined;
  tell(next, { kind: 'take-over', player: seat, before });
  return next;
}

// ============================================================================
// TACTICAL AI ENGINE (Plays smart 2P / 3P / 4P / 5P Puerto Rico!)
// ============================================================================

/** Whoever has to do something now. */
export function getActor(state: PuertoRicoState): number {
  return state.phase === 'select_role' ? state.roleSelectorIndex : state.activePlayerIndex;
}

/** One step of a computer player. If the best idea is not allowed, it does the simplest thing that is. */
export function runAiStep(state: PuertoRicoState, customRng?: () => number): PuertoRicoState {
  if (state.phase === 'game_over' || !state.players[getActor(state)]?.isAi) return state;
  const next = chooseAiMove(state, customRng);
  return next === state ? simplestAiMove(state, customRng) : next;
}

function simplestAiMove(state: PuertoRicoState, rng?: () => number): PuertoRicoState {
  const seat = getActor(state);
  if (state.phase === 'select_role') return selectRole(state, seat, state.availableRoles[0], rng);
  if (state.phase === 'settler') return takeSettlerTile(state, seat, { kind: 'pass' }, rng);
  if (state.phase === 'mayor') return confirmMayorPlacement(autoStaffPlayerInMayor(state, seat), seat, rng);
  if (state.phase === 'builder') return buildCityBuilding(state, seat, null, rng);
  if (state.phase === 'trader') return sellGoodInTrader(state, seat, null, rng);
  if (state.phase === 'craftsman') {
    return GOODS_ORDER.map((good) => pickCraftsmanBonusGood(state, seat, good, rng)).find((next) => next !== state) ?? state;
  }
  if (state.captainMeta?.inStorageSubphase) return resolveCaptainStorage(state, seat, [], null, rng);
  const option = getLegalShipments(state, seat)[0];
  return option ? shipGoodsInCaptain(state, seat, option.good, option.target, rng) : state;
}

function chooseAiMove(
  state: PuertoRicoState,
  customRng?: () => number
): PuertoRicoState {
  const actorIdx = getActor(state);
  const ai = state.players[actorIdx];
  const baseHolder = { seed: state.seed, rng: state.rng };
  const rng = customRng ?? (() => nextStateRandom(baseHolder));
  const finish = (next: PuertoRicoState): PuertoRicoState =>
    !customRng && next !== state ? { ...next, rng: baseHolder.rng } : next;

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

    return finish(selectRole(state, actorIdx, bestRole, rng));
  }

  // 2. Settler
  if (state.phase === 'settler') {
    // The surprise field is a step of its own, so that everybody can see it arrive.
    if (hasActiveBuilding(ai, 'hacienda') && ai.island.length < 11 && !state.settlerMeta?.haciendaUsedBy.includes(actorIdx)) {
      const drawn = useHaciendaAction(state, actorIdx, rng);
      if (drawn !== state) return finish(drawn);
    }
    if (ai.island.length >= 12) {
      return finish(takeSettlerTile(state, actorIdx, { kind: 'pass' }, rng));
    }

    if (mayTakeQuarry(state, actorIdx) && ai.island.filter((t) => t.kind === 'quarry').length < 2) {
      return finish(takeSettlerTile(state, actorIdx, { kind: 'quarry' }, rng));
    }

    if (state.faceUpPlantations.length > 0) {
      let bestIdx = 0;
      let bestScore = -99;
      state.faceUpPlantations.forEach((crop, idx) => {
        let s = GOOD_INFO[crop].tradeValue * 1.4;
        if (crop === 'corn') s += 4.2;
        if (ai.buildings.some((b) => BUILDINGS[b.buildingId].produces === crop)) s += 3.8;
        if (s > bestScore) {
          bestScore = s;
          bestIdx = idx;
        }
      });
      return finish(takeSettlerTile(state, actorIdx, { kind: 'plantation', displayIndex: bestIdx }, rng));
    }
    return finish(takeSettlerTile(state, actorIdx, { kind: 'pass' }, rng));
  }

  // 3. Mayor
  if (state.phase === 'mayor') {
    const staffed = autoStaffPlayerInMayor(state, actorIdx);
    return finish(confirmMayorPlacement(staffed, actorIdx, rng));
  }

  // 4. Builder
  if (state.phase === 'builder') {
    const affordable = ALL_BUILDING_IDS.filter((bid) =>
      canBuildBuilding(state, actorIdx, bid)
    );
    if (affordable.length === 0) {
      return finish(buildCityBuilding(state, actorIdx, null, rng));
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

    return finish(buildCityBuilding(state, actorIdx, bestBid, rng));
  }

  // 5. Craftsman chooser bonus
  if (state.phase === 'craftsman' && state.craftsmanMeta?.awaitingChooserBonus) {
    const eligible = (state.craftsmanMeta.producedByPlayer[actorIdx] ?? []).filter(
      (g) => state.goodsSupply[g] > 0
    );
    eligible.sort((a, b) => GOOD_INFO[b].tradeValue - GOOD_INFO[a].tradeValue);
    return finish(pickCraftsmanBonusGood(state, actorIdx, eligible[0], rng));
  }

  // 6. Trader
  if (state.phase === 'trader') {
    const sellable = getSellableGoods(state, actorIdx);
    if (sellable.length === 0) return finish(sellGoodInTrader(state, actorIdx, null, rng));
    sellable.sort(
      (a, b) => getTradePrice(state, actorIdx, b) - getTradePrice(state, actorIdx, a)
    );
    const top = sellable[0];
    if (getTradePrice(state, actorIdx, top) <= 0) {
      return finish(sellGoodInTrader(state, actorIdx, null, rng));
    }
    return finish(sellGoodInTrader(state, actorIdx, top, rng));
  }

  // 7. Captain
  if (state.phase === 'captain' && state.captainMeta) {
    if (state.captainMeta.inStorageSubphase) {
      const { warehouse, single } = bestStorage(ai);
      return finish(resolveCaptainStorage(state, actorIdx, warehouse, single, rng));
    }

    const opts = getLegalShipments(state, actorIdx);
    if (opts.length > 0) {
      opts.sort((a, b) => b.vpEarned - a.vpEarned || b.quantity - a.quantity);
      return finish(shipGoodsInCaptain(state, actorIdx, opts[0].good, opts[0].target, rng));
    }
  }

  return state;
}
