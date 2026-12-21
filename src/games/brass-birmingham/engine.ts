import {
  createSeededRng,
  nextStateRandom,
  resolveGameSeed,
  shuffleArray,
} from '../../hub/random';
import {
  ALL_INDUSTRY_TYPES,
  EDGE_BY_ID,
  INDUSTRY_META,
  INDUSTRY_TILES,
  LINK_EDGES,
  LOCATION_BY_ID,
  LOCATIONS,
  MERCHANT_TILES_BY_PLAYER_COUNT,
  PLAYER_PALETTES,
  TILE_DEF_BY_ID,
  buildDeckForPlayerCount,
  highestSpaceForIncomeLevel,
  incomeSpaceToLevel,
  makeWildCard,
  marketNextBuyPrice,
  marketNextSellPrice,
} from './data';
import type {
  BeerSourceChoice,
  BrassAction,
  BrassState,
  BuiltTile,
  CardDef,
  Era,
  EraScoringEntry,
  IndustryTileDef,
  IndustryType,
  LogEntry,
  PlacedMerchantSlot,
  PlayerMatStack,
  PlayerSetupConfig,
  PlayerState,
  SellTileSelection,
  SellableIndustry,
} from './types';

function cloneState(state: BrassState): BrassState {
  return JSON.parse(JSON.stringify(state)) as BrassState;
}

function addLog(
  state: BrassState,
  text: string,
  tone: LogEntry['tone'] = 'action',
  actorId?: string
): void {
  state.log.unshift({
    id: state.nextLogId++,
    era: state.era,
    round: state.round,
    actorId,
    text,
    tone,
  });
  if (state.log.length > 220) {
    state.log.length = 220;
  }
}

export function getActivePlayer(state: BrassState): PlayerState {
  const id = state.turnOrder[state.activeTurnIdx] ?? state.players[0].id;
  return state.players.find((p) => p.id === id) ?? state.players[0];
}

export function getPlayerById(state: BrassState, id: string): PlayerState {
  const p = state.players.find((pl) => pl.id === id);
  if (!p) throw new Error(`Unknown player id: ${id}`);
  return p;
}

export function getLowestTileDef(
  player: PlayerState,
  industry: IndustryType
): IndustryTileDef | null {
  const stack = player.mat[industry].find((s) => s.remaining > 0);
  if (!stack) return null;
  return TILE_DEF_BY_ID[stack.tileDefId] ?? null;
}

export function getPlayerIncomeLevel(player: PlayerState): number {
  return incomeSpaceToLevel(player.incomeSpace);
}

function createInitialMat(): Record<IndustryType, PlayerMatStack[]> {
  const mat = {} as Record<IndustryType, PlayerMatStack[]>;
  for (const ind of ALL_INDUSTRY_TYPES) {
    mat[ind] = INDUSTRY_TILES[ind].map((t) => ({
      tileDefId: t.id,
      level: t.level,
      remaining: t.copies,
    }));
  }
  return mat;
}

export function createInitialState(
  setupPlayers: PlayerSetupConfig[],
  rawSeed?: string | number | null
): BrassState {
  const count = Math.max(2, Math.min(4, setupPlayers.length)) as 2 | 3 | 4;
  const seed = resolveGameSeed(rawSeed);
  const prng = createSeededRng(seed);

  const deck = shuffleArray(buildDeckForPlayerCount(count), () => prng.next());
  const players: PlayerState[] = setupPlayers.slice(0, count).map((cfg, idx) => {
    const palette = PLAYER_PALETTES[idx % PLAYER_PALETTES.length];
    const hand = deck.splice(0, 8);
    // Canal Era official setup: 1 face-down card to each player's discard pile so round count aligns cleanly
    const initialDiscard = deck.splice(0, 1);
    return {
      id: cfg.id,
      name: cfg.name.trim() || `Industrialist ${idx + 1}`,
      color: palette.color,
      accentBg: palette.accentBg,
      characterName: palette.characterName,
      ai: cfg.ai,
      money: 17,
      spentThisRound: 0,
      incomeSpace: 10, // Income level £0
      vp: 0,
      hand,
      discard: initialDiscard,
      mat: createInitialMat(),
      linksRemaining: 14,
      loansTaken: 0,
    };
  });

  const turnOrder = shuffleArray(
    players.map((p) => p.id),
    () => prng.next()
  );

  // Board tile slots
  const boardTiles: Record<string, (BuiltTile | null)[]> = {};
  for (const loc of LOCATIONS) {
    if (!loc.isMerchant) {
      boardTiles[loc.id] = loc.slots.map(() => null);
    }
  }

  // Merchant tile setup
  const merchantPool = shuffleArray(MERCHANT_TILES_BY_PLAYER_COUNT[count], () => prng.next());
  const merchants: Record<string, PlacedMerchantSlot[]> = {};
  let mIdx = 0;
  for (const loc of LOCATIONS) {
    if (!loc.isMerchant) continue;
    const active = (loc.merchantMinPlayers ?? 2) <= count;
    const slotCount = loc.merchantSlotCount ?? 1;
    const slots: PlacedMerchantSlot[] = [];
    for (let i = 0; i < slotCount; i++) {
      if (active && mIdx < merchantPool.length) {
        const demand = merchantPool[mIdx++];
        slots.push({
          slotIndex: i,
          demand,
          beerAvailable: demand !== 'blank',
        });
      }
    }
    merchants[loc.id] = slots;
  }

  const maxRoundsPerEra = count === 2 ? 10 : count === 3 ? 9 : 8;

  const state: BrassState = {
    seed,
    rng: prng.getState(),
    playerCount: count,
    era: 'canal',
    round: 1,
    maxRoundsPerEra,
    phase: 'playing',
    turnOrder,
    activeTurnIdx: 0,
    actionsTakenThisTurn: 0,
    actionsAllowedThisTurn: 1, // Round 1 of Canal Era: 1 action each!
    players,
    drawDeck: deck,
    wildLocationSupply: 4,
    wildIndustrySupply: 4,
    boardTiles,
    merchants,
    links: {},
    coalMarket: { cubes: 13, maxCubes: 14, overflowPrice: 8 },
    ironMarket: { cubes: 8, maxCubes: 10, overflowPrice: 6 },
    pendingGloucesterDevelop: null,
    lastCutscene: null,
    lastCanalScoring: null,
    lastRailScoring: null,
    winnerIds: [],
    nextUid: 1,
    nextLogId: 1,
    log: [],
  };

  addLog(
    state,
    `Canal Era begins (${count} players, ${maxRoundsPerEra} rounds). Round 1 grants 1 action per industrialist; turn order: ${turnOrder
      .map((id) => getPlayerById(state, id).name)
      .join(' → ')}.`,
    'era'
  );

  return state;
}

// ---------------------------------------------------------------------------
// Network & Supply Graph Queries (Pure)
// ---------------------------------------------------------------------------

export function hasAnyPresenceOnBoard(state: BrassState, playerId: string): boolean {
  for (const slots of Object.values(state.boardTiles)) {
    for (const tile of slots) {
      if (tile && tile.ownerId === playerId) return true;
    }
  }
  for (const link of Object.values(state.links)) {
    if (link.ownerId === playerId) return true;
  }
  return false;
}

export function getPlayerNetworkLocations(state: BrassState, playerId: string): Set<string> {
  const locs = new Set<string>();
  for (const [locId, slots] of Object.entries(state.boardTiles)) {
    for (const tile of slots) {
      if (tile && tile.ownerId === playerId) {
        locs.add(locId);
      }
    }
  }
  for (const link of Object.values(state.links)) {
    if (link.ownerId === playerId) {
      const edge = EDGE_BY_ID[link.edgeId];
      if (edge) {
        locs.add(edge.from);
        locs.add(edge.to);
      }
    }
  }
  return locs;
}

/**
 * Shared board connectivity BFS across ALL placed links (any player's links).
 * Optional `extraEdgeIds` lets us simulate connectivity when placing a 1st/2nd rail.
 */
export function getConnectedComponent(
  state: BrassState,
  startLocationId: string,
  extraEdgeIds: string[] = []
): Map<string, number> {
  const adj = new Map<string, string[]>();
  const addEdge = (a: string, b: string) => {
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a)!.push(b);
    adj.get(b)!.push(a);
  };

  for (const link of Object.values(state.links)) {
    const edge = EDGE_BY_ID[link.edgeId];
    if (edge) addEdge(edge.from, edge.to);
  }
  for (const eid of extraEdgeIds) {
    const edge = EDGE_BY_ID[eid];
    if (edge) addEdge(edge.from, edge.to);
  }

  const dist = new Map<string, number>();
  dist.set(startLocationId, 0);
  const queue: string[] = [startLocationId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const d = dist.get(cur)!;
    for (const nxt of adj.get(cur) ?? []) {
      if (!dist.has(nxt)) {
        dist.set(nxt, d + 1);
        queue.push(nxt);
      }
    }
  }
  return dist;
}

export function isMerchantLocationActive(state: BrassState, merchantId: string): boolean {
  const slots = state.merchants[merchantId];
  return Boolean(slots && slots.length > 0);
}

export function isConnectedToAnyMerchant(
  state: BrassState,
  locationId: string,
  extraEdgeIds: string[] = []
): boolean {
  const dist = getConnectedComponent(state, locationId, extraEdgeIds);
  for (const loc of LOCATIONS) {
    if (loc.isMerchant && isMerchantLocationActive(state, loc.id) && dist.has(loc.id)) {
      return true;
    }
  }
  return false;
}

export interface ResourceSourceRef {
  locationId: string;
  slotIndex: number;
}

export interface CoalSourcePlan {
  ok: boolean;
  totalCost: number;
  mineSources: Array<{ locationId: string; slotIndex: number; count: number }>;
  marketCount: number;
  candidates?: Array<{ locationId: string; slotIndex: number; dist: number; available: number }>;
  hasTie?: boolean;
  reason?: string;
}

/**
 * Computes exact Coal consumption per official Brass: Birmingham rules:
 * Must take from closest connected Coal Mine(s) first (free).
 * When multiple connected mines tie at the same shortest distance, `preferredSources`
 * lets the active player choose which tied mine(s) to deplete first.
 * Any remainder must be bought from Coal Market ONLY if connected to an active Merchant.
 */
export function planCoalSupply(
  state: BrassState,
  locationIds: string[],
  amountNeeded: number,
  extraEdgeIds: string[] = [],
  preferredSources: ResourceSourceRef[] = []
): CoalSourcePlan {
  if (amountNeeded <= 0) {
    return { ok: true, totalCost: 0, mineSources: [], marketCount: 0, candidates: [], hasTie: false };
  }

  // Shortest distance from ANY of the target locationIds (for Rail edges, either endpoint works!)
  const bestDist = new Map<string, number>();
  for (const startId of locationIds) {
    const comp = getConnectedComponent(state, startId, extraEdgeIds);
    for (const [loc, d] of comp.entries()) {
      const prev = bestDist.get(loc);
      if (prev === undefined || d < prev) bestDist.set(loc, d);
    }
  }

  // Collect connected coal mines sorted by shortest link distance; preferred breaks ties within the same distance tier!
  const prefIndex = new Map(preferredSources.map((s, i) => [`${s.locationId}:${s.slotIndex}`, i]));
  const mines: Array<{ locationId: string; slotIndex: number; dist: number; available: number }> = [];
  for (const [locId, slots] of Object.entries(state.boardTiles)) {
    const d = bestDist.get(locId);
    if (d === undefined) continue;
    slots.forEach((tile, slotIndex) => {
      if (tile && tile.type === 'coal' && tile.resources > 0) {
        mines.push({ locationId: locId, slotIndex, dist: d, available: tile.resources });
      }
    });
  }
  mines.sort((a, b) => {
    if (a.dist !== b.dist) return a.dist - b.dist;
    const pa = prefIndex.get(`${a.locationId}:${a.slotIndex}`) ?? Number.MAX_SAFE_INTEGER;
    const pb = prefIndex.get(`${b.locationId}:${b.slotIndex}`) ?? Number.MAX_SAFE_INTEGER;
    if (pa !== pb) return pa - pb;
    return a.locationId.localeCompare(b.locationId) || a.slotIndex - b.slotIndex;
  });

  // Detect whether any consumed distance tier has a real choice among equidistant mines
  let remaining = amountNeeded;
  let hasTie = false;
  const mineSources: CoalSourcePlan['mineSources'] = [];
  let idx = 0;
  while (idx < mines.length && remaining > 0) {
    const tierDist = mines[idx].dist;
    const tier: typeof mines = [];
    while (idx < mines.length && mines[idx].dist === tierDist) {
      tier.push(mines[idx]);
      idx++;
    }
    const tierAvail = tier.reduce((s, m) => s + m.available, 0);
    if (tier.length > 1 && tierAvail > remaining) hasTie = true;
    for (const m of tier) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, m.available);
      mineSources.push({ locationId: m.locationId, slotIndex: m.slotIndex, count: take });
      remaining -= take;
    }
  }

  if (remaining <= 0) {
    return { ok: true, totalCost: 0, mineSources, marketCount: 0, candidates: mines, hasTie };
  }

  // Need Coal Market access -> must connect to at least one active Merchant
  const merchantReachable = LOCATIONS.some(
    (loc) => loc.isMerchant && isMerchantLocationActive(state, loc.id) && bestDist.has(loc.id)
  );
  if (!merchantReachable) {
    return {
      ok: false,
      totalCost: 0,
      mineSources,
      marketCount: remaining,
      candidates: mines,
      hasTie,
      reason: 'No connected Coal Mine or Merchant link for Coal Market.',
    };
  }

  let cubes = state.coalMarket.cubes;
  let totalCost = 0;
  for (let i = 0; i < remaining; i++) {
    totalCost += marketNextBuyPrice(cubes, state.coalMarket.maxCubes, state.coalMarket.overflowPrice);
    if (cubes > 0) cubes--;
  }

  return { ok: true, totalCost, mineSources, marketCount: remaining, candidates: mines, hasTie };
}

export interface IronSourcePlan {
  ok: boolean;
  totalCost: number;
  worksSources: Array<{ locationId: string; slotIndex: number; count: number }>;
  marketCount: number;
  candidates?: Array<{ locationId: string; slotIndex: number; available: number }>;
  hasChoice?: boolean;
}

/**
 * Computes exact Iron consumption per official rules:
 * Must take from any Iron Works on the board first (no connection needed, free).
 * When multiple Iron Works hold cubes, `preferredSources` lets the active player choose which to deplete first.
 * Remainder bought from Iron Market.
 */
export function planIronSupply(
  state: BrassState,
  amountNeeded: number,
  preferredSources: ResourceSourceRef[] = []
): IronSourcePlan {
  if (amountNeeded <= 0) {
    return { ok: true, totalCost: 0, worksSources: [], marketCount: 0, candidates: [], hasChoice: false };
  }

  const prefIndex = new Map(preferredSources.map((s, i) => [`${s.locationId}:${s.slotIndex}`, i]));
  const works: Array<{ locationId: string; slotIndex: number; available: number }> = [];
  for (const [locId, slots] of Object.entries(state.boardTiles)) {
    slots.forEach((tile, slotIndex) => {
      if (tile && tile.type === 'iron' && tile.resources > 0) {
        works.push({ locationId: locId, slotIndex, available: tile.resources });
      }
    });
  }
  works.sort((a, b) => {
    const pa = prefIndex.get(`${a.locationId}:${a.slotIndex}`) ?? Number.MAX_SAFE_INTEGER;
    const pb = prefIndex.get(`${b.locationId}:${b.slotIndex}`) ?? Number.MAX_SAFE_INTEGER;
    if (pa !== pb) return pa - pb;
    return a.available - b.available || a.locationId.localeCompare(b.locationId);
  });

  const totalAvail = works.reduce((s, w) => s + w.available, 0);
  const hasChoice = works.length > 1 && totalAvail > amountNeeded;

  let remaining = amountNeeded;
  const worksSources: IronSourcePlan['worksSources'] = [];
  for (const w of works) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, w.available);
    worksSources.push({ locationId: w.locationId, slotIndex: w.slotIndex, count: take });
    remaining -= take;
  }

  let cubes = state.ironMarket.cubes;
  let totalCost = 0;
  for (let i = 0; i < remaining; i++) {
    totalCost += marketNextBuyPrice(cubes, state.ironMarket.maxCubes, state.ironMarket.overflowPrice);
    if (cubes > 0) cubes--;
  }

  return { ok: true, totalCost, worksSources, marketCount: remaining, candidates: works, hasChoice };
}

export function cardMatchesBuild(
  state: BrassState,
  playerId: string,
  card: CardDef,
  locationId: string,
  industryType: IndustryType
): { ok: boolean; reason?: string } {
  if (card.kind === 'wild-location') {
    return { ok: true };
  }
  if (card.kind === 'location') {
    if (card.locationId === locationId) return { ok: true };
    return { ok: false, reason: `Card is for ${card.name}, not ${LOCATION_BY_ID[locationId]?.name ?? locationId}.` };
  }

  // Industry or Wild Industry card -> must be in player's network (unless no presence on board)
  if (card.kind === 'industry') {
    const match = card.industryMatch;
    const typeOk =
      (match === 'cotton-manufacturer' && (industryType === 'cotton' || industryType === 'manufacturer')) ||
      match === industryType;
    if (!typeOk) {
      return { ok: false, reason: `${card.name} card cannot build ${INDUSTRY_META[industryType].label}.` };
    }
  }

  if (hasAnyPresenceOnBoard(state, playerId)) {
    const net = getPlayerNetworkLocations(state, playerId);
    if (!net.has(locationId)) {
      return { ok: false, reason: `${LOCATION_BY_ID[locationId]?.name ?? locationId} is not in your network.` };
    }
  }
  return { ok: true };
}

export interface BuildCheckResult {
  ok: boolean;
  totalCost: number;
  coalPlan?: CoalSourcePlan;
  ironPlan?: IronSourcePlan;
  tileDef?: IndustryTileDef;
  isOverbuild?: boolean;
  reason?: string;
}

export function checkBuildLegality(
  state: BrassState,
  playerId: string,
  card: CardDef,
  locationId: string,
  slotIndex: number,
  industryType: IndustryType,
  preferred?: { coalSources?: ResourceSourceRef[]; ironSources?: ResourceSourceRef[] }
): BuildCheckResult {
  const loc = LOCATION_BY_ID[locationId];
  if (!loc || loc.isMerchant) return { ok: false, totalCost: 0, reason: 'Cannot build in a Merchant town.' };
  const slotDef = loc.slots[slotIndex];
  if (!slotDef) return { ok: false, totalCost: 0, reason: 'Invalid build slot.' };

  const cardCheck = cardMatchesBuild(state, playerId, card, locationId, industryType);
  if (!cardCheck.ok) return { ok: false, totalCost: 0, reason: cardCheck.reason };

  const player = getPlayerById(state, playerId);
  const tileDef = getLowestTileDef(player, industryType);
  if (!tileDef) return { ok: false, totalCost: 0, reason: `No ${INDUSTRY_META[industryType].label} tiles left on your mat.` };

  if (state.era === 'rail' && tileDef.canalOnly) {
    return { ok: false, totalCost: 0, reason: `Level ${tileDef.level} ${INDUSTRY_META[industryType].label} is Canal-Era only — Develop it first!` };
  }
  if (state.era === 'canal' && tileDef.railOnly) {
    return { ok: false, totalCost: 0, reason: `Level ${tileDef.level} ${INDUSTRY_META[industryType].label} is Rail-Era only.` };
  }

  const slots = state.boardTiles[locationId] ?? [];
  const existing = slots[slotIndex];
  let isOverbuild = false;

  if (!existing) {
    if (!slotDef.allowed.includes(industryType)) {
      return { ok: false, totalCost: 0, reason: `Slot does not accept ${INDUSTRY_META[industryType].label}.` };
    }
    if (state.era === 'canal') {
      const alreadyInCity = slots.some((t) => t && t.ownerId === playerId);
      if (alreadyInCity) {
        return { ok: false, totalCost: 0, reason: 'Canal Era limit: max 1 industry tile per player per city.' };
      }
    }
  } else {
    isOverbuild = true;
    if (existing.type !== industryType) {
      return { ok: false, totalCost: 0, reason: 'Overbuilding must replace the same industry type.' };
    }
    if (tileDef.level <= existing.level) {
      return { ok: false, totalCost: 0, reason: `Must build higher than Level ${existing.level} to overbuild.` };
    }
    if (existing.ownerId !== playerId) {
      if (industryType !== 'coal' && industryType !== 'iron') {
        return { ok: false, totalCost: 0, reason: 'Can only overbuild opponent Coal Mines or Iron Works.' };
      }
      const totalCubesOnBoard = countResourceOnBoardAndMarket(state, industryType);
      if (totalCubesOnBoard > 0) {
        return {
          ok: false,
          totalCost: 0,
          reason: `Cannot overbuild opponent ${INDUSTRY_META[industryType].label} while ${totalCubesOnBoard} ${industryType} cube${totalCubesOnBoard === 1 ? '' : 's'} remain in play.`,
        };
      }
    }
  }

  const coalPlan = planCoalSupply(state, [locationId], tileDef.coalCost, [], preferred?.coalSources);
  if (!coalPlan.ok) {
    return { ok: false, totalCost: 0, reason: coalPlan.reason };
  }
  const ironPlan = planIronSupply(state, tileDef.ironCost, preferred?.ironSources);
  const totalCost = tileDef.cost + coalPlan.totalCost + ironPlan.totalCost;

  if (player.money < totalCost) {
    return {
      ok: false,
      totalCost,
      coalPlan,
      ironPlan,
      tileDef,
      isOverbuild,
      reason: `Costs £${totalCost} (you have £${player.money}).`,
    };
  }

  return { ok: true, totalCost, coalPlan, ironPlan, tileDef, isOverbuild };
}

export function countResourceOnBoardAndMarket(state: BrassState, kind: 'coal' | 'iron'): number {
  let total = kind === 'coal' ? state.coalMarket.cubes : state.ironMarket.cubes;
  for (const slots of Object.values(state.boardTiles)) {
    for (const tile of slots) {
      if (tile && tile.type === kind) total += tile.resources;
    }
  }
  return total;
}

export interface NetworkCheckResult {
  ok: boolean;
  totalCost: number;
  coalCost: number;
  needsBeer: boolean;
  legalBeerSources: Array<{ locationId: string; slotIndex: number; ownerId: string }>;
  reason?: string;
}

export function checkNetworkLegality(
  state: BrassState,
  playerId: string,
  edgeIds: string[],
  beerSource?: { locationId: string; slotIndex: number }
): NetworkCheckResult {
  const player = getPlayerById(state, playerId);
  if (edgeIds.length === 0) {
    return { ok: false, totalCost: 0, coalCost: 0, needsBeer: false, legalBeerSources: [], reason: 'Select at least 1 link.' };
  }
  if (state.era === 'canal' && edgeIds.length > 1) {
    return { ok: false, totalCost: 0, coalCost: 0, needsBeer: false, legalBeerSources: [], reason: 'Canal Era allows building 1 Canal per Network action.' };
  }
  if (state.era === 'rail' && edgeIds.length > 2) {
    return { ok: false, totalCost: 0, coalCost: 0, needsBeer: false, legalBeerSources: [], reason: 'Rail Era allows building 1 or 2 Rails per Network action.' };
  }
  if (new Set(edgeIds).size !== edgeIds.length) {
    return { ok: false, totalCost: 0, coalCost: 0, needsBeer: false, legalBeerSources: [], reason: 'Duplicate link selected.' };
  }
  if (player.linksRemaining < edgeIds.length) {
    return { ok: false, totalCost: 0, coalCost: 0, needsBeer: false, legalBeerSources: [], reason: 'Not enough Link tiles remaining.' };
  }

  const net = getPlayerNetworkLocations(state, playerId);
  const hasPresence = hasAnyPresenceOnBoard(state, playerId);
  const placedSoFar: string[] = [];

  for (let i = 0; i < edgeIds.length; i++) {
    const eid = edgeIds[i];
    const edge = EDGE_BY_ID[eid];
    if (!edge) return { ok: false, totalCost: 0, coalCost: 0, needsBeer: false, legalBeerSources: [], reason: 'Invalid link.' };
    if (!edge.modes.includes(state.era)) {
      return {
        ok: false,
        totalCost: 0,
        coalCost: 0,
        needsBeer: false,
        legalBeerSources: [],
        reason: `Route is ${state.era === 'canal' ? 'Rail-only' : 'Canal-only'}.`,
      };
    }
    if (state.links[eid]) {
      return { ok: false, totalCost: 0, coalCost: 0, needsBeer: false, legalBeerSources: [], reason: 'Link already built.' };
    }
    if (hasPresence || placedSoFar.length > 0) {
      if (!net.has(edge.from) && !net.has(edge.to)) {
        return { ok: false, totalCost: 0, coalCost: 0, needsBeer: false, legalBeerSources: [], reason: 'Link must connect to your network.' };
      }
    }
    net.add(edge.from);
    net.add(edge.to);
    placedSoFar.push(eid);
  }

  if (state.era === 'canal') {
    const cost = 3;
    if (player.money < cost) {
      return { ok: false, totalCost: cost, coalCost: 0, needsBeer: false, legalBeerSources: [], reason: `Canal costs £3 (you have £${player.money}).` };
    }
    return { ok: true, totalCost: cost, coalCost: 0, needsBeer: false, legalBeerSources: [] };
  }

  // Rail Era: 1 rail = £5 + 1 coal; 2 rails = £15 + 2 coal + 1 beer
  const baseCost = edgeIds.length === 1 ? 5 : 15;
  const edge1 = EDGE_BY_ID[edgeIds[0]]!;
  const coal1 = planCoalSupply(state, [edge1.from, edge1.to], 1);
  if (!coal1.ok) {
    return { ok: false, totalCost: baseCost, coalCost: 0, needsBeer: edgeIds.length === 2, legalBeerSources: [], reason: `1st Rail needs connected Coal: ${coal1.reason}` };
  }

  let totalCoalCost = coal1.totalCost;
  if (edgeIds.length === 2) {
    // Simulate consuming coal1 before planning coal2
    const sim = cloneState(state);
    consumeCoalFromPlan(sim, coal1);
    const edge2 = EDGE_BY_ID[edgeIds[1]]!;
    const coal2 = planCoalSupply(sim, [edge2.from, edge2.to], 1, [edgeIds[0]]);
    if (!coal2.ok) {
      return { ok: false, totalCost: baseCost, coalCost: totalCoalCost, needsBeer: true, legalBeerSources: [], reason: `2nd Rail needs connected Coal: ${coal2.reason}` };
    }
    totalCoalCost += coal2.totalCost;
  }

  const legalBeerSources: Array<{ locationId: string; slotIndex: number; ownerId: string }> = [];
  if (edgeIds.length === 2) {
    // Endpoints of the 2nd rail (or any endpoint connected via the newly laid rails)
    const endpoints = new Set<string>();
    for (const eid of edgeIds) {
      const e = EDGE_BY_ID[eid]!;
      endpoints.add(e.from);
      endpoints.add(e.to);
    }
    const connected = new Set<string>();
    for (const ep of endpoints) {
      for (const locId of getConnectedComponent(state, ep, edgeIds).keys()) {
        connected.add(locId);
      }
    }
    for (const [locId, slots] of Object.entries(state.boardTiles)) {
      slots.forEach((tile, slotIndex) => {
        if (tile && tile.type === 'brewery' && tile.resources > 0) {
          if (tile.ownerId === playerId || connected.has(locId)) {
            legalBeerSources.push({ locationId: locId, slotIndex, ownerId: tile.ownerId });
          }
        }
      });
    }
    if (legalBeerSources.length === 0) {
      return {
        ok: false,
        totalCost: baseCost + totalCoalCost,
        coalCost: totalCoalCost,
        needsBeer: true,
        legalBeerSources: [],
        reason: 'Double Rail requires 1 Beer (your own Brewery anywhere or a connected opponent Brewery).',
      };
    }
    if (beerSource) {
      const valid = legalBeerSources.some(
        (b) => b.locationId === beerSource.locationId && b.slotIndex === beerSource.slotIndex
      );
      if (!valid) {
        return {
          ok: false,
          totalCost: baseCost + totalCoalCost,
          coalCost: totalCoalCost,
          needsBeer: true,
          legalBeerSources,
          reason: 'Selected Brewery is not a legal Beer source for this Double Rail.',
        };
      }
    }
  }

  const totalCost = baseCost + totalCoalCost;
  if (player.money < totalCost) {
    return {
      ok: false,
      totalCost,
      coalCost: totalCoalCost,
      needsBeer: edgeIds.length === 2,
      legalBeerSources,
      reason: `Costs £${totalCost} (you have £${player.money}).`,
    };
  }

  return {
    ok: true,
    totalCost,
    coalCost: totalCoalCost,
    needsBeer: edgeIds.length === 2,
    legalBeerSources,
  };
}

export interface SellableTileOption {
  locationId: string;
  slotIndex: number;
  tile: BuiltTile;
  matchingMerchants: Array<{
    merchantId: string;
    merchantSlotIndex: number;
    merchantName: string;
    beerAvailable: boolean;
    bonusLabel: string;
  }>;
  breweryBeerSources: Array<{
    locationId: string;
    slotIndex: number;
    ownerId: string;
    resources: number;
    isOwn: boolean;
  }>;
}

export function getSellableOptions(state: BrassState, playerId: string): SellableTileOption[] {
  const options: SellableTileOption[] = [];

  for (const [locId, slots] of Object.entries(state.boardTiles)) {
    slots.forEach((tile, slotIndex) => {
      if (!tile || tile.ownerId !== playerId || tile.flipped) return;
      if (tile.type !== 'cotton' && tile.type !== 'manufacturer' && tile.type !== 'pottery') return;

      const comp = getConnectedComponent(state, locId);
      const matchingMerchants: SellableTileOption['matchingMerchants'] = [];
      for (const mLoc of LOCATIONS) {
        if (!mLoc.isMerchant || !comp.has(mLoc.id)) continue;
        const mSlots = state.merchants[mLoc.id] ?? [];
        for (const ms of mSlots) {
          if (ms.demand === tile.type || ms.demand === 'wild') {
            matchingMerchants.push({
              merchantId: mLoc.id,
              merchantSlotIndex: ms.slotIndex,
              merchantName: mLoc.name,
              beerAvailable: ms.beerAvailable,
              bonusLabel: mLoc.merchantBonusLabel ?? '',
            });
          }
        }
      }

      if (matchingMerchants.length === 0) return;

      const breweryBeerSources: SellableTileOption['breweryBeerSources'] = [];
      for (const [bLocId, bSlots] of Object.entries(state.boardTiles)) {
        bSlots.forEach((bTile, bSlotIndex) => {
          if (bTile && bTile.type === 'brewery' && bTile.resources > 0) {
            if (bTile.ownerId === playerId || comp.has(bLocId)) {
              breweryBeerSources.push({
                locationId: bLocId,
                slotIndex: bSlotIndex,
                ownerId: bTile.ownerId,
                resources: bTile.resources,
                isOwn: bTile.ownerId === playerId,
              });
            }
          }
        });
      }

      // Check if enough total beer exists (breweries + at most 1 merchant beer per matching merchant)
      const totalBreweryBeer = breweryBeerSources.reduce((s, b) => s + b.resources, 0);
      const hasMerchantBeer = matchingMerchants.some((m) => m.beerAvailable);
      if (totalBreweryBeer + (hasMerchantBeer ? 1 : 0) < tile.beerToSell) return;

      options.push({
        locationId: locId,
        slotIndex,
        tile,
        matchingMerchants,
        breweryBeerSources,
      });
    });
  }

  return options;
}

export function canDevelopIndustry(
  player: PlayerState,
  industry: IndustryType,
  alreadySelectedOnTrack = 0
): { ok: boolean; tileDef?: IndustryTileDef; reason?: string } {
  let skip = alreadySelectedOnTrack;
  let targetStack: PlayerMatStack | undefined;
  for (const s of player.mat[industry]) {
    if (s.remaining <= 0) continue;
    if (skip >= s.remaining) {
      skip -= s.remaining;
      continue;
    }
    targetStack = s;
    break;
  }
  const tileDef = targetStack ? TILE_DEF_BY_ID[targetStack.tileDefId] ?? null : null;
  if (!tileDef) return { ok: false, reason: `No ${INDUSTRY_META[industry].label} tiles left.` };
  if (tileDef.cannotDevelop) {
    return { ok: false, tileDef, reason: `Pottery L${tileDef.level} has a lightbulb icon and cannot be Developed.` };
  }
  return { ok: true, tileDef };
}

export function canTakeLoan(player: PlayerState): { ok: boolean; newLevel: number; newSpace: number; reason?: string } {
  const currentLevel = getPlayerIncomeLevel(player);
  const newLevel = currentLevel - 3;
  if (newLevel < -10) {
    return { ok: false, newLevel, newSpace: 0, reason: 'Income level is too low to drop 3 levels.' };
  }
  return { ok: true, newLevel, newSpace: highestSpaceForIncomeLevel(newLevel) };
}

export function canScout(state: BrassState, player: PlayerState): { ok: boolean; reason?: string } {
  if (player.hand.length < 3) {
    return { ok: false, reason: 'Scout requires at least 3 cards in hand.' };
  }
  const hasWild = player.hand.some((c) => c.kind === 'wild-location' || c.kind === 'wild-industry');
  if (hasWild) {
    return { ok: false, reason: 'Cannot Scout while you already hold a Wild card.' };
  }
  if (state.wildLocationSupply <= 0 || state.wildIndustrySupply <= 0) {
    return { ok: false, reason: 'Wild card supply is currently empty.' };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Internal State Mutation Helpers
// ---------------------------------------------------------------------------

function discardCardFromHand(state: BrassState, player: PlayerState, cardId: string): CardDef {
  const idx = player.hand.findIndex((c) => c.id === cardId);
  if (idx === -1) throw new Error(`Card ${cardId} not in ${player.name}'s hand.`);
  const [card] = player.hand.splice(idx, 1);
  if (card.kind === 'wild-location') {
    state.wildLocationSupply = Math.min(4, state.wildLocationSupply + 1);
  } else if (card.kind === 'wild-industry') {
    state.wildIndustrySupply = Math.min(4, state.wildIndustrySupply + 1);
  } else {
    player.discard.push(card);
  }
  return card;
}

function formatSignedPounds(amount: number): string {
  return amount < 0 ? `-£${-amount}` : `£${amount}`;
}

function flipTile(state: BrassState, tile: BuiltTile, locationId: string, silentLog = false): void {
  if (tile.flipped) return;
  tile.flipped = true;
  const owner = getPlayerById(state, tile.ownerId);
  owner.incomeSpace = Math.min(99, owner.incomeSpace + tile.incomeSteps);
  if (!silentLog) {
    const locName = LOCATION_BY_ID[locationId]?.name ?? locationId;
    const incLv = getPlayerIncomeLevel(owner);
    addLog(
      state,
      `${owner.name}'s L${tile.level} ${INDUSTRY_META[tile.type].label} in ${locName} flipped! (+${tile.incomeSteps} income space${tile.incomeSteps === 1 ? '' : 's'} → Lv ${formatSignedPounds(incLv)}, ${tile.vp} VP at era end)`,
      'market',
      owner.id
    );
  }
}

function consumeCoalFromPlan(state: BrassState, plan: CoalSourcePlan): void {
  for (const src of plan.mineSources) {
    const tile = state.boardTiles[src.locationId]?.[src.slotIndex];
    if (!tile) continue;
    tile.resources = Math.max(0, tile.resources - src.count);
    if (tile.resources === 0 && !tile.flipped) {
      flipTile(state, tile, src.locationId);
    }
  }
  for (let i = 0; i < plan.marketCount; i++) {
    if (state.coalMarket.cubes > 0) {
      state.coalMarket.cubes--;
    }
  }
}

function consumeIronFromPlan(state: BrassState, plan: IronSourcePlan): void {
  for (const src of plan.worksSources) {
    const tile = state.boardTiles[src.locationId]?.[src.slotIndex];
    if (!tile) continue;
    tile.resources = Math.max(0, tile.resources - src.count);
    if (tile.resources === 0 && !tile.flipped) {
      flipTile(state, tile, src.locationId);
    }
  }
  for (let i = 0; i < plan.marketCount; i++) {
    if (state.ironMarket.cubes > 0) {
      state.ironMarket.cubes--;
    }
  }
}

function spendMoney(player: PlayerState, amount: number): void {
  if (amount <= 0) return;
  if (player.money < amount) {
    throw new Error(`${player.name} needs £${amount} but only has £${player.money}.`);
  }
  player.money -= amount;
  player.spentThisRound += amount;
}

function popLowestMatTile(player: PlayerState, industry: IndustryType): IndustryTileDef {
  const stack = player.mat[industry].find((s) => s.remaining > 0);
  if (!stack) throw new Error(`No remaining ${industry} tiles on mat.`);
  stack.remaining -= 1;
  return TILE_DEF_BY_ID[stack.tileDefId]!;
}

// ---------------------------------------------------------------------------
// Era Scoring & Transition
// ---------------------------------------------------------------------------

function scoreEra(state: BrassState): EraScoringEntry[] {
  const linkVps: Record<string, number> = {};
  const indVps: Record<string, number> = {};
  for (const p of state.players) {
    linkVps[p.id] = 0;
    indVps[p.id] = 0;
  }

  // Helper: link icons at a location (sum of linkVp of flipped tiles + 2 for active merchant towns)
  const linkIconsAt = (locId: string): number => {
    const loc = LOCATION_BY_ID[locId];
    if (!loc) return 0;
    if (loc.isMerchant) {
      const activeSlots = (state.merchants[locId] ?? []).filter((m) => m.demand !== 'blank');
      return activeSlots.length > 0 ? 2 : 0;
    }
    let sum = 0;
    for (const tile of state.boardTiles[locId] ?? []) {
      if (tile && tile.flipped) sum += tile.linkVp;
    }
    return sum;
  };

  // 1. Score Links
  for (const link of Object.values(state.links)) {
    const edge = EDGE_BY_ID[link.edgeId];
    if (!edge) continue;
    const pts = linkIconsAt(edge.from) + linkIconsAt(edge.to);
    linkVps[link.ownerId] = (linkVps[link.ownerId] ?? 0) + pts;
  }

  // 2. Score Flipped Industries
  for (const slots of Object.values(state.boardTiles)) {
    for (const tile of slots) {
      if (tile && tile.flipped) {
        indVps[tile.ownerId] = (indVps[tile.ownerId] ?? 0) + tile.vp;
      }
    }
  }

  const entries: EraScoringEntry[] = state.players.map((p) => {
    const lvp = linkVps[p.id] ?? 0;
    const ivp = indVps[p.id] ?? 0;
    const before = p.vp;
    p.vp += lvp + ivp;
    return {
      playerId: p.id,
      playerName: p.name,
      color: p.color,
      linkVp: lvp,
      industryVp: ivp,
      totalGained: lvp + ivp,
      vpBefore: before,
      vpAfter: p.vp,
    };
  });

  entries.sort((a, b) => b.vpAfter - a.vpAfter);
  return entries;
}

function collectRoundIncome(state: BrassState): void {
  for (const pid of state.turnOrder) {
    const player = getPlayerById(state, pid);
    const inc = getPlayerIncomeLevel(player);
    if (inc >= 0) {
      player.money += inc;
      if (inc > 0) {
        addLog(state, `${player.name} collected £${inc} income (now £${player.money}).`, 'info', player.id);
      }
    } else {
      const owed = -inc;
      if (player.money >= owed) {
        player.money -= owed;
        addLog(state, `${player.name} paid £${owed} interest on loans (now £${player.money}).`, 'info', player.id);
      } else {
        let shortfall = owed - player.money;
        player.money = 0;
        // Forced sale of own industry tiles for half cost (rounded down)
        const ownTiles: Array<{ locId: string; slotIndex: number; tile: BuiltTile }> = [];
        for (const [locId, slots] of Object.entries(state.boardTiles)) {
          slots.forEach((tile, slotIndex) => {
            if (tile && tile.ownerId === player.id) ownTiles.push({ locId, slotIndex, tile });
          });
        }
        ownTiles.sort((a, b) => a.tile.vp - b.tile.vp || a.tile.cost - b.tile.cost);
        while (shortfall > 0 && ownTiles.length > 0) {
          const sold = ownTiles.shift()!;
          state.boardTiles[sold.locId][sold.slotIndex] = null;
          const value = Math.floor(sold.tile.cost / 2);
          shortfall -= value;
          addLog(
            state,
            `${player.name} liquidated L${sold.tile.level} ${INDUSTRY_META[sold.tile.type].label} in ${LOCATION_BY_ID[sold.locId]?.name} for £${value} to cover loan interest.`,
            'market',
            player.id
          );
        }
        if (shortfall > 0) {
          player.vp = Math.max(0, player.vp - shortfall);
          addLog(
            state,
            `${player.name} suffered £${shortfall} bankruptcy shortfall (-${shortfall} VP).`,
            'scoring',
            player.id
          );
        } else if (shortfall < 0) {
          player.money += -shortfall;
        }
      }
    }
  }
}

function transitionCanalToRailEra(state: BrassState): void {
  const scoring = scoreEra(state);
  state.lastCanalScoring = scoring;

  addLog(
    state,
    `Canal Era Scoring: ${scoring
      .map((e) => `${e.playerName} +${e.totalGained} VP (${e.linkVp} links, ${e.industryVp} industries → ${e.vpAfter} VP)`)
      .join(' · ')}.`,
    'scoring'
  );

  // Remove all Level 1 industries from the board
  let removedL1 = 0;
  for (const slots of Object.values(state.boardTiles)) {
    for (let i = 0; i < slots.length; i++) {
      const tile = slots[i];
      if (tile && tile.level === 1) {
        slots[i] = null;
        removedL1++;
      }
    }
  }

  // Remove all Canal links & restore link pools
  state.links = {};
  for (const p of state.players) {
    p.linksRemaining = 14;
  }

  // Reset Merchant Beer on all non-blank Merchants
  for (const mSlots of Object.values(state.merchants)) {
    for (const ms of mSlots) {
      if (ms.demand !== 'blank') ms.beerAvailable = true;
    }
  }

  // Reshuffle all non-wild cards into drawDeck and deal 8 fresh cards to each player
  const freshDeck = shuffleArray(buildDeckForPlayerCount(state.playerCount), () =>
    nextStateRandom(state)
  );
  for (const p of state.players) {
    p.hand = freshDeck.splice(0, 8);
    p.discard = [];
    p.spentThisRound = 0;
  }
  state.drawDeck = freshDeck;
  state.wildLocationSupply = 4;
  state.wildIndustrySupply = 4;

  state.era = 'rail';
  state.round = 1;
  state.activeTurnIdx = 0;
  state.actionsTakenThisTurn = 0;
  state.actionsAllowedThisTurn = 2;

  state.lastCutscene = {
    id: state.nextUid++,
    kind: 'era-scoring',
    title: 'Canal Era Concludes',
    subtitle: `${removedL1} obsolete Level 1 industries cleared · Canals drained · The Rail Era dawns!`,
    era: 'canal',
    scoringEntries: scoring,
  };

  addLog(
    state,
    `Rail Era begins! ${removedL1} Level 1 tiles removed, canals cleared, merchant beer restocked, and fresh 8-card hands dealt.`,
    'era'
  );
}

function finishRailEraAndGame(state: BrassState): void {
  const scoring = scoreEra(state);
  state.lastRailScoring = scoring;
  state.phase = 'game-over';

  // Official tiebreakers: VP -> Income Level -> Money -> Turn Order
  const ranked = [...state.players].sort((a, b) => {
    if (b.vp !== a.vp) return b.vp - a.vp;
    const incDiff = getPlayerIncomeLevel(b) - getPlayerIncomeLevel(a);
    if (incDiff !== 0) return incDiff;
    if (b.money !== a.money) return b.money - a.money;
    return state.turnOrder.indexOf(a.id) - state.turnOrder.indexOf(b.id);
  });

  const top = ranked[0];
  state.winnerIds = [top.id];

  state.lastCutscene = {
    id: state.nextUid++,
    kind: 'era-scoring',
    title: 'Final Rail Era Scoring',
    subtitle: `${top.name} triumphs with ${top.vp} VP to dominate the West Midlands!`,
    era: 'rail',
    scoringEntries: scoring,
  };

  addLog(
    state,
    `Final Rail Era Scoring: ${scoring
      .map((e) => `${e.playerName} +${e.totalGained} VP (${e.linkVp} links, ${e.industryVp} industries → ${e.vpAfter} VP)`)
      .join(' · ')}. Winner: ${top.name}!`,
    'scoring'
  );
}

function advanceAfterAction(state: BrassState): void {
  if (state.pendingGloucesterDevelop) return;

  state.actionsTakenThisTurn += 1;
  const active = getActivePlayer(state);

  if (state.actionsTakenThisTurn < state.actionsAllowedThisTurn && active.hand.length > 0) {
    return;
  }

  // End of this player's turn -> draw back up to 8 cards
  while (active.hand.length < 8 && state.drawDeck.length > 0) {
    active.hand.push(state.drawDeck.shift()!);
  }

  state.actionsTakenThisTurn = 0;
  state.activeTurnIdx += 1;

  // Skip any subsequent player whose hand was completely exhausted (e.g. late-era Scout)
  while (
    state.activeTurnIdx < state.turnOrder.length &&
    getPlayerById(state, state.turnOrder[state.activeTurnIdx]).hand.length === 0
  ) {
    state.activeTurnIdx += 1;
  }

  if (state.activeTurnIdx < state.turnOrder.length) {
    return;
  }

  // End of Round!
  // 1. Reorder turn order by least money spent this round (ties keep previous order)
  const prevOrder = [...state.turnOrder];
  state.turnOrder = [...prevOrder].sort((aId, bId) => {
    const a = getPlayerById(state, aId);
    const b = getPlayerById(state, bId);
    if (a.spentThisRound !== b.spentThisRound) return a.spentThisRound - b.spentThisRound;
    return prevOrder.indexOf(aId) - prevOrder.indexOf(bId);
  });

  const isFinalRoundOfEra = state.round >= state.maxRoundsPerEra || state.players.every((p) => p.hand.length === 0);

  // 2. Collect income (unless end of final Rail Era round)
  if (!(state.era === 'rail' && isFinalRoundOfEra)) {
    collectRoundIncome(state);
  }

  for (const p of state.players) {
    p.spentThisRound = 0;
  }

  if (isFinalRoundOfEra) {
    if (state.era === 'canal') {
      transitionCanalToRailEra(state);
    } else {
      finishRailEraAndGame(state);
    }
    return;
  }

  // Next Round in current Era
  state.round += 1;
  state.activeTurnIdx = 0;
  state.actionsTakenThisTurn = 0;
  state.actionsAllowedThisTurn = 2;
  while (
    state.activeTurnIdx < state.turnOrder.length &&
    getPlayerById(state, state.turnOrder[state.activeTurnIdx]).hand.length === 0
  ) {
    state.activeTurnIdx += 1;
  }
  if (state.activeTurnIdx >= state.turnOrder.length) {
    if (state.era === 'canal') transitionCanalToRailEra(state);
    else finishRailEraAndGame(state);
    return;
  }

  addLog(
    state,
    `${state.era === 'canal' ? 'Canal' : 'Rail'} Era — Round ${state.round}/${state.maxRoundsPerEra}. Turn order: ${state.turnOrder
      .map((id) => getPlayerById(state, id).name)
      .join(' → ')}.`,
    'info'
  );
}

// ---------------------------------------------------------------------------
// Main Pure Reducer: applyAction
// ---------------------------------------------------------------------------

export function applyAction(prevState: BrassState, action: BrassAction): BrassState {
  if (prevState.phase === 'game-over') {
    throw new Error('Game is already over.');
  }

  const state = cloneState(prevState);

  // Handle pending Gloucester Free Develop prompt first
  if (state.pendingGloucesterDevelop) {
    if (action.type !== 'resolve-gloucester-develop') {
      throw new Error('Resolve the Gloucester Free Develop bonus first.');
    }
    if (action.playerId !== state.pendingGloucesterDevelop.playerId) {
      throw new Error('Not your Gloucester Develop choice.');
    }
    const player = getPlayerById(state, action.playerId);
    if (action.industryType !== null) {
      const check = canDevelopIndustry(player, action.industryType);
      if (!check.ok) throw new Error(check.reason ?? 'Cannot develop that industry.');
      const removed = popLowestMatTile(player, action.industryType);
      addLog(
        state,
        `${player.name} used Gloucester's Merchant Bonus to Develop L${removed.level} ${INDUSTRY_META[action.industryType].label} for free.`,
        'market',
        player.id
      );
    } else {
      addLog(state, `${player.name} declined Gloucester's free Develop bonus.`, 'info', player.id);
    }

    state.pendingGloucesterDevelop.remaining -= 1;
    if (state.pendingGloucesterDevelop.remaining <= 0) {
      state.pendingGloucesterDevelop = null;
      advanceAfterAction(state);
    }
    return state;
  }

  const active = getActivePlayer(state);
  if (action.playerId !== active.id) {
    throw new Error(`It is ${active.name}'s turn, not ${action.playerId}.`);
  }

  switch (action.type) {
    case 'build': {
      const card = active.hand.find((c) => c.id === action.cardId);
      if (!card) throw new Error('Selected card is not in your hand.');
      const check = checkBuildLegality(
        state,
        active.id,
        card,
        action.locationId,
        action.slotIndex,
        action.industryType,
        { coalSources: action.coalSources, ironSources: action.ironSources }
      );
      if (!check.ok || !check.tileDef || !check.coalPlan || !check.ironPlan) {
        throw new Error(check.reason ?? 'Illegal Build action.');
      }

      discardCardFromHand(state, active, action.cardId);
      spendMoney(active, check.totalCost);
      consumeCoalFromPlan(state, check.coalPlan);
      consumeIronFromPlan(state, check.ironPlan);

      const tileDef = popLowestMatTile(active, action.industryType);
      const initialRes =
        tileDef.type === 'brewery' && state.era === 'rail'
          ? (tileDef.railEraResourceProduced ?? tileDef.resourceProduced)
          : tileDef.resourceProduced;

      const built: BuiltTile = {
        uid: `tile-${state.nextUid++}`,
        ownerId: active.id,
        type: tileDef.type,
        level: tileDef.level,
        tileDefId: tileDef.id,
        flipped: false,
        resources: initialRes,
        linkVp: tileDef.linkVp,
        vp: tileDef.vp,
        incomeSteps: tileDef.incomeSteps,
        beerToSell: tileDef.beerToSell,
        cost: tileDef.cost,
      };
      state.boardTiles[action.locationId][action.slotIndex] = built;

      const locName = LOCATION_BY_ID[action.locationId]?.name ?? action.locationId;
      addLog(
        state,
        `${active.name} built L${built.level} ${INDUSTRY_META[built.type].label} in ${locName} for £${check.totalCost} (discarded ${card.name}).`,
        'action',
        active.id
      );

      // Auto-sell Coal to Coal Market if connected to an active Merchant
      if (built.type === 'coal' && built.resources > 0 && isConnectedToAnyMerchant(state, action.locationId)) {
        let earned = 0;
        let soldCount = 0;
        while (built.resources > 0 && state.coalMarket.cubes < state.coalMarket.maxCubes) {
          const price = marketNextSellPrice(state.coalMarket.cubes, state.coalMarket.maxCubes);
          state.coalMarket.cubes += 1;
          built.resources -= 1;
          earned += price;
          soldCount += 1;
        }
        if (soldCount > 0) {
          active.money += earned;
          addLog(
            state,
            `${active.name} sold ${soldCount} Coal cube${soldCount === 1 ? '' : 's'} to the Coal Market for +£${earned}!`,
            'market',
            active.id
          );
        }
        if (built.resources === 0) {
          flipTile(state, built, action.locationId);
        }
      }

      // Auto-sell Iron to Iron Market immediately (no connection needed)
      if (built.type === 'iron' && built.resources > 0) {
        let earned = 0;
        let soldCount = 0;
        while (built.resources > 0 && state.ironMarket.cubes < state.ironMarket.maxCubes) {
          const price = marketNextSellPrice(state.ironMarket.cubes, state.ironMarket.maxCubes);
          state.ironMarket.cubes += 1;
          built.resources -= 1;
          earned += price;
          soldCount += 1;
        }
        if (soldCount > 0) {
          active.money += earned;
          addLog(
            state,
            `${active.name} sold ${soldCount} Iron cube${soldCount === 1 ? '' : 's'} to the Iron Market for +£${earned}!`,
            'market',
            active.id
          );
          if (earned >= 10) {
            state.lastCutscene = {
              id: state.nextUid++,
              kind: 'market-boom',
              title: 'Iron Market Boom!',
              subtitle: `${active.name}'s L${built.level} Iron Works in ${locName} flooded the Iron Exchange`,
              era: state.era,
              actorId: active.id,
              actorName: active.name,
              actorColor: active.color,
              industryType: 'iron',
              industryLevel: built.level,
              locationName: locName,
              moneyGained: earned,
              incomeGained: built.resources === 0 ? built.incomeSteps : 0,
              bonusText: `${soldCount} Iron sold for +£${earned}`,
            };
          }
        }
        if (built.resources === 0) {
          flipTile(state, built, action.locationId);
        }
      }

      advanceAfterAction(state);
      return state;
    }

    case 'network': {
      const card = active.hand.find((c) => c.id === action.cardId);
      if (!card) throw new Error('Selected card is not in your hand.');
      const check = checkNetworkLegality(state, active.id, action.edgeIds, action.beerSource);
      if (!check.ok) throw new Error(check.reason ?? 'Illegal Network action.');

      discardCardFromHand(state, active, action.cardId);
      spendMoney(active, check.totalCost);

      // Consume coal sequentially for Rail Era links
      if (state.era === 'rail') {
        const e1 = EDGE_BY_ID[action.edgeIds[0]]!;
        const c1 = planCoalSupply(state, [e1.from, e1.to], 1);
        consumeCoalFromPlan(state, c1);

        if (action.edgeIds.length === 2) {
          const e2 = EDGE_BY_ID[action.edgeIds[1]]!;
          const c2 = planCoalSupply(state, [e2.from, e2.to], 1, [action.edgeIds[0]]);
          consumeCoalFromPlan(state, c2);

          const chosenBeer = action.beerSource ?? check.legalBeerSources[0];
          const brewery = state.boardTiles[chosenBeer.locationId]?.[chosenBeer.slotIndex];
          if (!brewery || brewery.resources <= 0) {
            throw new Error('Selected Brewery has no Beer remaining.');
          }
          brewery.resources -= 1;
          if (brewery.resources === 0 && !brewery.flipped) {
            flipTile(state, brewery, chosenBeer.locationId);
          }
        }
      }

      const routeLabels: string[] = [];
      for (const eid of action.edgeIds) {
        state.links[eid] = { edgeId: eid, ownerId: active.id, era: state.era };
        active.linksRemaining -= 1;
        const edge = EDGE_BY_ID[eid]!;
        routeLabels.push(`${LOCATION_BY_ID[edge.from]?.name}–${LOCATION_BY_ID[edge.to]?.name}`);
      }

      addLog(
        state,
        `${active.name} built ${action.edgeIds.length === 2 ? '2 Rails' : state.era === 'canal' ? 'a Canal' : 'a Rail'} (${routeLabels.join(' & ')}) for £${check.totalCost}.`,
        'action',
        active.id
      );

      advanceAfterAction(state);
      return state;
    }

    case 'develop': {
      const card = active.hand.find((c) => c.id === action.cardId);
      if (!card) throw new Error('Selected card is not in your hand.');
      if (action.industries.length < 1 || action.industries.length > 2) {
        throw new Error('Develop must remove 1 or 2 industry tiles.');
      }

      // Validate sequentially on a copy of player mat
      const sim = cloneState(state);
      const simPlayer = getPlayerById(sim, active.id);
      const removedDefs: IndustryTileDef[] = [];
      for (const ind of action.industries) {
        const chk = canDevelopIndustry(simPlayer, ind);
        if (!chk.ok) throw new Error(chk.reason ?? `Cannot develop ${ind}.`);
        removedDefs.push(popLowestMatTile(simPlayer, ind));
      }

      const ironPlan = planIronSupply(state, action.industries.length);
      if (active.money < ironPlan.totalCost) {
        throw new Error(`Develop requires £${ironPlan.totalCost} for Iron (you have £${active.money}).`);
      }

      discardCardFromHand(state, active, action.cardId);
      spendMoney(active, ironPlan.totalCost);
      consumeIronFromPlan(state, ironPlan);
      for (const ind of action.industries) {
        popLowestMatTile(active, ind);
      }

      addLog(
        state,
        `${active.name} Developed ${removedDefs
          .map((d) => `L${d.level} ${INDUSTRY_META[d.type].label}`)
          .join(' & ')} (${ironPlan.totalCost > 0 ? `£${ironPlan.totalCost} Iron` : 'free Iron'}).`,
        'action',
        active.id
      );

      advanceAfterAction(state);
      return state;
    }

    case 'sell': {
      const card = active.hand.find((c) => c.id === action.cardId);
      if (!card) throw new Error('Selected card is not in your hand.');
      if (action.sales.length === 0) throw new Error('Select at least 1 industry tile to Sell.');

      discardCardFromHand(state, active, action.cardId);

      let totalVp = 0;
      let totalIncome = 0;
      let bonusTextParts: string[] = [];
      let gloucesterCount = 0;
      let biggestSale: { tile: BuiltTile; locName: string; merchantName: string } | null = null;

      for (const sale of action.sales) {
        const tile = state.boardTiles[sale.locationId]?.[sale.slotIndex];
        if (!tile || tile.ownerId !== active.id || tile.flipped) {
          throw new Error('Selected tile is not an unflipped tile you own.');
        }
        if (tile.type !== 'cotton' && tile.type !== 'manufacturer' && tile.type !== 'pottery') {
          throw new Error(`${INDUSTRY_META[tile.type].label} cannot be sold to a Merchant.`);
        }
        const comp = getConnectedComponent(state, sale.locationId);
        if (!comp.has(sale.merchantId)) {
          throw new Error(`${LOCATION_BY_ID[sale.locationId]?.name} is not connected to ${LOCATION_BY_ID[sale.merchantId]?.name}.`);
        }
        const mSlot = state.merchants[sale.merchantId]?.[sale.merchantSlotIndex];
        if (!mSlot || (mSlot.demand !== tile.type && mSlot.demand !== 'wild')) {
          throw new Error('Merchant does not demand this industry good.');
        }
        if (sale.beerSources.length !== tile.beerToSell) {
          throw new Error(`Selling L${tile.level} ${INDUSTRY_META[tile.type].label} requires ${tile.beerToSell} Beer.`);
        }

        // Consume beer sources
        for (const src of sale.beerSources) {
          if (src.kind === 'brewery') {
            const bTile = state.boardTiles[src.locationId]?.[src.slotIndex];
            if (!bTile || bTile.type !== 'brewery' || bTile.resources <= 0) {
              throw new Error('Selected Brewery has no Beer.');
            }
            if (bTile.ownerId !== active.id && !comp.has(src.locationId)) {
              throw new Error('Opponent Brewery must be connected to the selling industry.');
            }
            bTile.resources -= 1;
            if (bTile.resources === 0 && !bTile.flipped) {
              flipTile(state, bTile, src.locationId);
            }
          } else {
            if (src.merchantId !== sale.merchantId || src.merchantSlotIndex !== sale.merchantSlotIndex) {
              throw new Error('Merchant Beer may only be consumed from the exact Merchant you are selling to.');
            }
            if (!mSlot.beerAvailable) {
              throw new Error('Merchant Beer has already been consumed.');
            }
            mSlot.beerAvailable = false;
            // Apply Merchant Beer Bonus!
            const mLoc = LOCATION_BY_ID[sale.merchantId]!;
            if (mLoc.merchantBonus === 'money') {
              active.money += 5;
              bonusTextParts.push('Warrington +£5');
              addLog(state, `${active.name} claimed Warrington Merchant Bonus (+£5)!`, 'market', active.id);
            } else if (mLoc.merchantBonus === 'vp3') {
              active.vp += 3;
              bonusTextParts.push('Nottingham +3 VP');
              addLog(state, `${active.name} claimed Nottingham Merchant Bonus (+3 VP)!`, 'scoring', active.id);
            } else if (mLoc.merchantBonus === 'vp4') {
              active.vp += 4;
              bonusTextParts.push('Shrewsbury +4 VP');
              addLog(state, `${active.name} claimed Shrewsbury Merchant Bonus (+4 VP)!`, 'scoring', active.id);
            } else if (mLoc.merchantBonus === 'income2') {
              active.incomeSpace = Math.min(99, active.incomeSpace + 2);
              bonusTextParts.push('Oxford +2 Income');
              addLog(state, `${active.name} claimed Oxford Merchant Bonus (+2 Income spaces)!`, 'market', active.id);
            } else if (mLoc.merchantBonus === 'develop') {
              gloucesterCount += 1;
              bonusTextParts.push('Gloucester Free Develop');
            }
          }
        }

        flipTile(state, tile, sale.locationId, true);
        totalVp += tile.vp;
        totalIncome += tile.incomeSteps;

        const locName = LOCATION_BY_ID[sale.locationId]?.name ?? sale.locationId;
        const merchantName = LOCATION_BY_ID[sale.merchantId]?.name ?? sale.merchantId;
        if (!biggestSale || tile.vp > biggestSale.tile.vp) {
          biggestSale = { tile, locName, merchantName };
        }
        addLog(
          state,
          `${active.name} sold L${tile.level} ${INDUSTRY_META[tile.type].label} in ${locName} to ${merchantName} (+${tile.incomeSteps} income → Lv ${formatSignedPounds(getPlayerIncomeLevel(active))}, ${tile.vp} VP at era end).`,
          'market',
          active.id
        );
      }

      if (biggestSale && (totalVp >= 7 || bonusTextParts.length > 0)) {
        state.lastCutscene = {
          id: state.nextUid++,
          kind: 'merchant-sale',
          title: 'Merchant Shipment Sold!',
          subtitle: `${active.name} shipped ${INDUSTRY_META[biggestSale.tile.type].label} from ${biggestSale.locName} to ${biggestSale.merchantName}`,
          era: state.era,
          actorId: active.id,
          actorName: active.name,
          actorColor: active.color,
          industryType: biggestSale.tile.type,
          industryLevel: biggestSale.tile.level,
          locationName: biggestSale.locName,
          merchantName: biggestSale.merchantName,
          vpGained: totalVp,
          incomeGained: totalIncome,
          bonusText: bonusTextParts.length > 0 ? bonusTextParts.join(' · ') : undefined,
        };
      }

      if (gloucesterCount > 0) {
        const hasAnyDevelopable = ALL_INDUSTRY_TYPES.some((ind) => canDevelopIndustry(active, ind).ok);
        if (hasAnyDevelopable) {
          state.pendingGloucesterDevelop = {
            playerId: active.id,
            remaining: gloucesterCount,
          };
          addLog(
            state,
            `${active.name} triggered Gloucester's Merchant Bonus — choose 1 free tile to Develop!`,
            'market',
            active.id
          );
          return state;
        }
      }

      advanceAfterAction(state);
      return state;
    }

    case 'loan': {
      const card = active.hand.find((c) => c.id === action.cardId);
      if (!card) throw new Error('Selected card is not in your hand.');
      const check = canTakeLoan(active);
      if (!check.ok) throw new Error(check.reason ?? 'Cannot take Loan.');

      discardCardFromHand(state, active, action.cardId);
      active.money += 30;
      active.incomeSpace = check.newSpace;
      active.loansTaken += 1;

      addLog(
        state,
        `${active.name} took a £30 Loan (now £${active.money}, Income dropped 3 levels to ${formatSignedPounds(check.newLevel)}).`,
        'market',
        active.id
      );

      advanceAfterAction(state);
      return state;
    }

    case 'scout': {
      const check = canScout(state, active);
      if (!check.ok) throw new Error(check.reason ?? 'Cannot Scout.');
      if (new Set(action.cardIds).size !== 3) {
        throw new Error('Scout requires 3 distinct cards.');
      }
      for (const cid of action.cardIds) {
        discardCardFromHand(state, active, cid);
      }
      state.wildLocationSupply -= 1;
      state.wildIndustrySupply -= 1;
      active.hand.push(makeWildCard('wild-location', state.nextUid++));
      active.hand.push(makeWildCard('wild-industry', state.nextUid++));

      addLog(
        state,
        `${active.name} Scouted: discarded 3 cards to acquire Wild Location & Wild Industry.`,
        'action',
        active.id
      );

      advanceAfterAction(state);
      return state;
    }

    case 'pass': {
      const card = active.hand.find((c) => c.id === action.cardId);
      if (!card) throw new Error('Selected card is not in your hand.');
      discardCardFromHand(state, active, action.cardId);
      addLog(state, `${active.name} Passed (discarded ${card.name}).`, 'info', active.id);
      advanceAfterAction(state);
      return state;
    }

    default:
      throw new Error(`Unhandled action type.`);
  }
}

/**
 * Helper used by both UI & AI to auto-construct a valid BeerSourceChoice[] for selling a single tile.
 */
export function pickDefaultBeerSourcesForSale(
  state: BrassState,
  playerId: string,
  option: SellableTileOption,
  merchantId: string,
  merchantSlotIndex: number
): BeerSourceChoice[] | null {
  const needed = option.tile.beerToSell;
  if (needed === 0) return [];
  const chosen: BeerSourceChoice[] = [];

  // 1. Prefer Merchant Beer if available on this exact merchant (free bonus!)
  const m = option.matchingMerchants.find(
    (mm) => mm.merchantId === merchantId && mm.merchantSlotIndex === merchantSlotIndex
  );
  if (m && m.beerAvailable && chosen.length < needed) {
    chosen.push({ kind: 'merchant', merchantId, merchantSlotIndex });
  }

  // 2. Prefer own Breweries (flipping your own brewery gives YOU income & VP!)
  const sortedBreweries = [...option.breweryBeerSources].sort((a, b) => {
    if (a.isOwn !== b.isOwn) return a.isOwn ? -1 : 1;
    return a.resources - b.resources; // empty 1-barrel breweries first to flip them!
  });

  for (const b of sortedBreweries) {
    for (let r = 0; r < b.resources && chosen.length < needed; r++) {
      chosen.push({ kind: 'brewery', locationId: b.locationId, slotIndex: b.slotIndex });
    }
  }

  return chosen.length === needed ? chosen : null;
}

export function getLegalBuildTargetsForCard(
  state: BrassState,
  playerId: string,
  card: CardDef
): Array<{
  locationId: string;
  slotIndex: number;
  industryType: IndustryType;
  check: BuildCheckResult;
}> {
  const results: Array<{
    locationId: string;
    slotIndex: number;
    industryType: IndustryType;
    check: BuildCheckResult;
  }> = [];

  for (const loc of LOCATIONS) {
    if (loc.isMerchant) continue;
    if (card.kind === 'location' && card.locationId !== loc.id) continue;

    for (const slot of loc.slots) {
      const existing = state.boardTiles[loc.id]?.[slot.slotIndex];
      const candidateTypes: IndustryType[] = existing ? [existing.type] : slot.allowed;
      for (const ind of candidateTypes) {
        const chk = checkBuildLegality(state, playerId, card, loc.id, slot.slotIndex, ind);
        if (chk.ok) {
          results.push({ locationId: loc.id, slotIndex: slot.slotIndex, industryType: ind, check: chk });
        }
      }
    }
  }
  return results;
}

export function getLegalSingleNetworkEdges(state: BrassState, playerId: string): string[] {
  const legal: string[] = [];
  for (const edge of LINK_EDGES) {
    if (checkNetworkLegality(state, playerId, [edge.id]).ok) {
      legal.push(edge.id);
    }
  }
  return legal;
}

/**
 * Projects each player's current Links VP + Flipped Industries VP if the current Era ended right now.
 * Pure read-only helper for integrated VP previews in the Overview HUD.
 */
export function estimateCurrentEraScoring(
  state: BrassState
): Record<string, { linkVp: number; industryVp: number; total: number }> {
  const result: Record<string, { linkVp: number; industryVp: number; total: number }> = {};
  for (const p of state.players) {
    result[p.id] = { linkVp: 0, industryVp: 0, total: 0 };
  }

  const linkIconsAt = (locId: string): number => {
    const loc = LOCATION_BY_ID[locId];
    if (!loc) return 0;
    if (loc.isMerchant) {
      const activeSlots = (state.merchants[locId] ?? []).filter((m) => m.demand !== 'blank');
      return activeSlots.length > 0 ? 2 : 0;
    }
    let sum = 0;
    for (const tile of state.boardTiles[locId] ?? []) {
      if (tile && tile.flipped) sum += tile.linkVp;
    }
    return sum;
  };

  for (const link of Object.values(state.links)) {
    const edge = EDGE_BY_ID[link.edgeId];
    if (!edge) continue;
    const pts = linkIconsAt(edge.from) + linkIconsAt(edge.to);
    if (result[link.ownerId]) {
      result[link.ownerId].linkVp += pts;
    }
  }

  for (const slots of Object.values(state.boardTiles)) {
    for (const tile of slots) {
      if (tile && tile.flipped && result[tile.ownerId]) {
        result[tile.ownerId].industryVp += tile.vp;
      }
    }
  }

  for (const entry of Object.values(result)) {
    entry.total = entry.linkVp + entry.industryVp;
  }
  return result;
}

/**
 * Returns exact progress inside the player's current non-linear Income Track bracket.
 */
export function getIncomeBracketProgress(space: number): {
  level: number;
  space: number;
  nextLevel: number | null;
  stepsToNext: number;
  bracketProgressPct: number;
} {
  const s = Math.max(0, Math.min(99, Math.floor(space)));
  const level = incomeSpaceToLevel(s);
  if (level >= 30) {
    return { level: 30, space: s, nextLevel: null, stepsToNext: 0, bracketProgressPct: 100 };
  }
  const nextLevel = level + 1;
  const currentMax = highestSpaceForIncomeLevel(level);
  const prevMax = level > -10 ? highestSpaceForIncomeLevel(level - 1) : -1;
  const bracketSize = Math.max(1, currentMax - prevMax);
  const posInBracket = s - prevMax;
  const stepsToNext = currentMax + 1 - s;
  return {
    level,
    space: s,
    nextLevel,
    stepsToNext,
    bracketProgressPct: Math.min(100, Math.round((posInBracket / bracketSize) * 100)),
  };
}
