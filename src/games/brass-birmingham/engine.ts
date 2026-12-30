import {
  createSeededRng,
  nextStateRandom,
  resolveGameSeed,
  shuffleArray,
} from '../../hub/random';
import { distinctNames, listNames } from '../../hub/words';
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
  ROMAN,
  TILE_DEF_BY_ID,
  buildDeckForPlayerCount,
  cardName,
  edgeEnds,
  highestSpaceForIncomeLevel,
  incomeSpaceToLevel,
  makeWildCard,
  marketNextBuyPrice,
  marketNextSellPrice,
  tileName,
} from './data';
import type {
  BeerSourceChoice,
  BrassAction,
  BrassState,
  BuiltTile,
  CardDef,
  Era,
  EraScoringEntry,
  BrassCutsceneEvent,
  IndustryTileDef,
  IndustryType,
  LinkEdgeDef,
  LogEntry,
  PlacedMerchantSlot,
  PlayerMatStack,
  PlayerSetupConfig,
  PlayerState,
  RoundEnd,
  RoundEndRow,
  SellTileSelection,
} from './types';

function cloneState(state: BrassState): BrassState {
  return JSON.parse(JSON.stringify(state)) as BrassState;
}

function addLog(
  state: BrassState,
  text: string,
  tone: LogEntry['tone'] = 'action',
  actorId?: string
): LogEntry {
  const entry: LogEntry = {
    id: state.nextLogId++,
    era: state.era,
    round: state.round,
    actorId,
    text,
    tone,
    ...(tone === 'action' && state.players.find((p) => p.id === actorId)?.standIn && { by: 'computer' as const }),
  };
  state.log.unshift(entry);
  if (state.log.length > 220) {
    state.log.length = 220;
  }
  return entry;
}

/** What the last line has caused. The two are told together. */
function addMore(state: BrassState, text: string, actorId?: string): void {
  addLog(state, text, 'market', actorId).more = true;
}

/** The card somebody has given for an action. */
const paidWith = (card: CardDef): string => (card.kind.startsWith('wild') ? 'a joker' : `card ${cardName(card)}`);

const placeName = (locationId: string): string => LOCATION_BY_ID[locationId]?.name ?? locationId;

/** Money that may be below zero: "£4", "−£3". */
export const pounds = (n: number): string => (n < 0 ? `−£${-n}` : `£${n}`);
const incomeStep = (from: number, to: number): string => (from === to ? `income stays ${pounds(to)}` : `income ${pounds(from)} → ${pounds(to)}`);

/** "Dudley – Birmingham". */
export const linkName = (edge: LinkEdgeDef): string => `${placeName(edge.from)} – ${placeName(edge.to)}`;

export function getActivePlayer(state: BrassState): PlayerState {
  const id = state.turnOrder[state.activeTurnIdx] ?? state.players[0].id;
  return state.players.find((p) => p.id === id) ?? state.players[0];
}

/** Who has to do something now. Before the round can end, that may be somebody who cannot pay the interest. */
export function getActingPlayer(state: BrassState): PlayerState {
  const id = state.debts?.[0]?.playerId ?? state.pendingGloucesterDevelop?.playerId;
  return state.players.find((p) => p.id === id) ?? getActivePlayer(state);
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
      name: cfg.name.trim() || `Player ${idx + 1}`,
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
    `The canals begin: ${maxRoundsPerEra} rounds. ${orderText(state)}`,
    'era'
  );

  return state;
}

/** "First Rose, then Max and Anna." */
const orderText = (state: BrassState): string => {
  const [first, ...rest] = state.turnOrder.map((id) => getPlayerById(state, id).name);
  return `First ${first}, then ${listNames(rest)}.`;
};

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
      if (edge) for (const end of edgeEnds(edge)) locs.add(end);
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
  const addEdge = (edgeId: string) => {
    const edge = EDGE_BY_ID[edgeId];
    if (!edge) return;
    const ends = edgeEnds(edge);
    for (const a of ends) {
      if (!adj.has(a)) adj.set(a, []);
      adj.get(a)!.push(...ends.filter((b) => b !== a));
    }
  };

  for (const link of Object.values(state.links)) {
    addEdge(link.edgeId);
  }
  for (const eid of extraEdgeIds) {
    addEdge(eid);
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
    if (loc.isMerchant && dist.has(loc.id)) {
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
 * Any remainder must be bought from Coal Market ONLY if connected to a Merchant town, with or without a tile.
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

  // Need Coal Market access -> must connect to at least one Merchant town
  const merchantReachable = LOCATIONS.some(
    (loc) => loc.isMerchant && bestDist.has(loc.id)
  );
  if (!merchantReachable) {
    return {
      ok: false,
      totalCost: 0,
      mineSources,
      marketCount: remaining,
      candidates: mines,
      hasTie,
      reason: `It needs coal, and no coal can get there. It comes along ${state.era === 'canal' ? 'canals' : 'railways'}, from a coal mine or from a merchant town.`,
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

/** The map and the market once this coal is gone, to plan what comes after it. */
function withoutCoal(state: BrassState, plan: CoalSourcePlan): BrassState {
  const boardTiles = { ...state.boardTiles };
  for (const { locationId, slotIndex, count } of plan.mineSources) {
    boardTiles[locationId] = boardTiles[locationId].map((t, i) => (t && i === slotIndex ? { ...t, resources: t.resources - count } : t));
  }
  return { ...state, boardTiles, coalMarket: { ...state.coalMarket, cubes: Math.max(0, state.coalMarket.cubes - plan.marketCount) } };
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
    return LOCATION_BY_ID[locationId]?.isFarmBrewery
      ? { ok: false, reason: 'At a farm you need a brewery card or the joker for any building.' }
      : { ok: true };
  }
  if (card.kind === 'location') {
    if (card.locationId === locationId) return { ok: true };
    return { ok: false, reason: `Your card is for ${card.name}.` };
  }

  // Industry or Wild Industry card -> must be in player's network (unless no presence on board)
  if (card.kind === 'industry') {
    const match = card.industryMatch;
    const typeOk =
      (match === 'cotton-manufacturer' && (industryType === 'cotton' || industryType === 'manufacturer')) ||
      match === industryType;
    if (!typeOk) {
      return { ok: false, reason: `Your card is for: ${cardName(card).toLowerCase()}.` };
    }
  }

  if (hasAnyPresenceOnBoard(state, playerId)) {
    const net = getPlayerNetworkLocations(state, playerId);
    if (!net.has(locationId)) {
      return { ok: false, reason: `With this card you build where you have a building or a ${state.era === 'canal' ? 'canal' : 'railway'} already.` };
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

/** Why another person's building has to stay where it is. Null if somebody else may build over it. */
function whyNotReplaced(state: BrassState, { ownerId, type }: BuiltTile): string | null {
  const whose = `This is ${getPlayerById(state, ownerId).name}’s ${INDUSTRY_META[type].label.toLowerCase()}.`;
  if (type !== 'coal' && type !== 'iron') {
    return `${whose} You can only replace other people’s coal mines and iron works, and only when no coal or iron is left.`;
  }
  const left = countResourceOnBoardAndMarket(state, type);
  return left === 0 ? null : `${whose} You can replace it only when there is no ${type} left on the map and in the market. There ${left === 1 ? 'is' : 'are'} still ${left}.`;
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
  if (!loc || loc.isMerchant) return { ok: false, totalCost: 0, reason: 'Nobody builds in a merchant town.' };
  const slotDef = loc.slots[slotIndex];
  if (!slotDef) return { ok: false, totalCost: 0, reason: 'There is no such space.' };
  const slots = state.boardTiles[locationId] ?? [];
  const existing = slots[slotIndex];
  const notYours = existing && existing.ownerId !== playerId && whyNotReplaced(state, existing);
  if (notYours) return { ok: false, totalCost: 0, reason: notYours };

  const cardCheck = cardMatchesBuild(state, playerId, card, locationId, industryType);
  if (!cardCheck.ok) return { ok: false, totalCost: 0, reason: cardCheck.reason };

  const player = getPlayerById(state, playerId);
  const tileDef = getLowestTileDef(player, industryType);
  if (!tileDef) return { ok: false, totalCost: 0, reason: `You have no ${INDUSTRY_META[industryType].many} left in your stock.` };

  if (state.era === 'rail' && tileDef.canalOnly) {
    return { ok: false, totalCost: 0, reason: `Your next one is level ${ROMAN[tileDef.level]}, and that is only for the time of the canals. Develop it away first.` };
  }
  if (state.era === 'canal' && tileDef.railOnly) {
    return { ok: false, totalCost: 0, reason: `Your next one is level ${ROMAN[tileDef.level]}, and that has to wait for the railways.` };
  }

  let isOverbuild = false;

  if (!existing) {
    if (!slotDef.allowed.includes(industryType)) {
      return { ok: false, totalCost: 0, reason: 'There is no free space for it here.' };
    }
    const ownSpaceFree = loc.slots.some(
      (s) => s.allowed.length === 1 && s.allowed[0] === industryType && !slots[s.slotIndex]
    );
    if (slotDef.allowed.length > 1 && ownSpaceFree) {
      return { ok: false, totalCost: 0, reason: `${loc.name} still has a free space just for this building.` };
    }
    if (state.era === 'canal') {
      const alreadyInCity = slots.some((t) => t && t.ownerId === playerId);
      if (alreadyInCity) {
        return { ok: false, totalCost: 0, reason: 'While there are canals, you may have only one building in each city.' };
      }
    }
  } else {
    isOverbuild = true;
    if (existing.type !== industryType) {
      return { ok: false, totalCost: 0, reason: 'The space is taken. You can only put a better building of the same kind on it.' };
    }
    if (tileDef.level <= existing.level) {
      return { ok: false, totalCost: 0, reason: `Your next one is level ${ROMAN[tileDef.level]}. It has to be better than the level ${ROMAN[existing.level]} that is here.` };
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
      reason: `It costs £${totalCost}, and you have £${player.money}.`,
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
    return { ok: false, totalCost: 0, coalCost: 0, needsBeer: false, legalBeerSources: [], reason: 'Choose a link first.' };
  }
  if (state.era === 'canal' && edgeIds.length > 1) {
    return { ok: false, totalCost: 0, coalCost: 0, needsBeer: false, legalBeerSources: [], reason: 'You dig one canal at a time.' };
  }
  if (state.era === 'rail' && edgeIds.length > 2) {
    return { ok: false, totalCost: 0, coalCost: 0, needsBeer: false, legalBeerSources: [], reason: 'You build one or two railways at a time.' };
  }
  if (new Set(edgeIds).size !== edgeIds.length) {
    return { ok: false, totalCost: 0, coalCost: 0, needsBeer: false, legalBeerSources: [], reason: 'These two are the same.' };
  }
  if (player.linksRemaining < edgeIds.length) {
    return { ok: false, totalCost: 0, coalCost: 0, needsBeer: false, legalBeerSources: [], reason: `You have no ${state.era === 'canal' ? 'canals' : 'railways'} left to build.` };
  }

  const net = getPlayerNetworkLocations(state, playerId);
  const hasPresence = hasAnyPresenceOnBoard(state, playerId);
  const placedSoFar: string[] = [];

  for (let i = 0; i < edgeIds.length; i++) {
    const eid = edgeIds[i];
    const edge = EDGE_BY_ID[eid];
    if (!edge) return { ok: false, totalCost: 0, coalCost: 0, needsBeer: false, legalBeerSources: [], reason: 'There is no such link.' };
    if (!edge.modes.includes(state.era)) {
      return {
        ok: false,
        totalCost: 0,
        coalCost: 0,
        needsBeer: false,
        legalBeerSources: [],
        reason: state.era === 'canal' ? 'Only a railway can go here, later.' : 'Only a canal could go here.',
      };
    }
    if (state.links[eid]) {
      return { ok: false, totalCost: 0, coalCost: 0, needsBeer: false, legalBeerSources: [], reason: 'This link is taken.' };
    }
    if (hasPresence || placedSoFar.length > 0) {
      if (!edgeEnds(edge).some((end) => net.has(end))) {
        return { ok: false, totalCost: 0, coalCost: 0, needsBeer: false, legalBeerSources: [], reason: 'It has to touch a city where you have a building or a link.' };
      }
    }
    for (const end of edgeEnds(edge)) net.add(end);
    placedSoFar.push(eid);
  }

  if (state.era === 'canal') {
    const cost = 3;
    if (player.money < cost) {
      return { ok: false, totalCost: cost, coalCost: 0, needsBeer: false, legalBeerSources: [], reason: `A canal costs £3, and you have £${player.money}.` };
    }
    return { ok: true, totalCost: cost, coalCost: 0, needsBeer: false, legalBeerSources: [] };
  }

  // Rail Era: 1 rail = £5 + 1 coal; 2 rails = £15 + 2 coal + 1 beer
  const baseCost = edgeIds.length === 1 ? 5 : 15;
  const edge1 = EDGE_BY_ID[edgeIds[0]]!;
  const coal1 = planCoalSupply(state, edgeEnds(edge1), 1);
  if (!coal1.ok) {
    return { ok: false, totalCost: baseCost, coalCost: 0, needsBeer: edgeIds.length === 2, legalBeerSources: [], reason: coal1.reason };
  }

  let totalCoalCost = coal1.totalCost;
  if (edgeIds.length === 2) {
    const edge2 = EDGE_BY_ID[edgeIds[1]]!;
    const coal2 = planCoalSupply(withoutCoal(state, coal1), edgeEnds(edge2), 1, [edgeIds[0]]);
    if (!coal2.ok) {
      return { ok: false, totalCost: baseCost, coalCost: totalCoalCost, needsBeer: true, legalBeerSources: [], reason: `The second railway: ${coal2.reason}` };
    }
    totalCoalCost += coal2.totalCost;
  }

  const legalBeerSources: Array<{ locationId: string; slotIndex: number; ownerId: string }> = [];
  if (edgeIds.length === 2) {
    // Endpoints of the 2nd rail (or any endpoint connected via the newly laid rails)
    const endpoints = new Set<string>();
    for (const eid of edgeIds) {
      const e = EDGE_BY_ID[eid]!;
      for (const end of edgeEnds(e)) endpoints.add(end);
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
        reason: 'Two railways at once need 1 beer: from your own brewery anywhere, or from another one that is connected.',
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
          reason: 'This brewery cannot give the beer.',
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
      reason: `${edgeIds.length === 1 ? 'It costs' : 'Together they cost'} £${totalCost}, and you have £${player.money}.`,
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
  if (!tileDef) return { ok: false, reason: `You have no ${INDUSTRY_META[industry].many} left in your stock.` };
  if (tileDef.cannotDevelop) {
    return { ok: false, tileDef, reason: `The ${tileName(industry, tileDef.level)} has a light bulb: it cannot be developed away, only built.` };
  }
  return { ok: true, tileDef };
}

export function canTakeLoan(player: PlayerState): { ok: boolean; newLevel: number; newSpace: number; reason?: string } {
  const currentLevel = getPlayerIncomeLevel(player);
  const newLevel = currentLevel - 3;
  if (newLevel < -10) {
    return { ok: false, newLevel, newSpace: 0, reason: 'Your income is too low for another loan: it cannot fall below −£10.' };
  }
  return { ok: true, newLevel, newSpace: highestSpaceForIncomeLevel(newLevel) };
}

export function canScout(state: BrassState, player: PlayerState): { ok: boolean; reason?: string } {
  if (player.hand.length < 3) {
    return { ok: false, reason: 'You need 3 cards for it.' };
  }
  const hasWild = player.hand.some((c) => c.kind === 'wild-location' || c.kind === 'wild-industry');
  if (hasWild) {
    return { ok: false, reason: 'You still hold a joker.' };
  }
  if (state.wildLocationSupply <= 0 || state.wildIndustrySupply <= 0) {
    return { ok: false, reason: 'All jokers are taken.' };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Internal State Mutation Helpers
// ---------------------------------------------------------------------------

function discardCardFromHand(state: BrassState, player: PlayerState, cardId: string): CardDef {
  const idx = player.hand.findIndex((c) => c.id === cardId);
  if (idx === -1) throw new Error(`Card ${cardId} is not in ${player.name}’s hand.`);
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

/** `tell`: in a sale, the line about the sale itself says what the income of the seller is afterwards. */
function flipTile(state: BrassState, tile: BuiltTile, locationId: string, tell: 'all' | 'no income' | 'nothing' = 'all'): void {
  if (tile.flipped) return;
  tile.flipped = true;
  const owner = getPlayerById(state, tile.ownerId);
  const before = getPlayerIncomeLevel(owner);
  owner.incomeSpace = Math.min(99, owner.incomeSpace + tile.incomeSteps);
  if (tell !== 'nothing') {
    const income = tell === 'all' ? ` (${incomeStep(before, getPlayerIncomeLevel(owner))})` : '';
    addMore(state, `${owner.name}’s ${INDUSTRY_META[tile.type].label.toLowerCase()} in ${placeName(locationId)} is empty and turned over${income}.`, owner.id);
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

  // Helper: link icons at a location (sum of linkVp of flipped tiles + the 2 printed ones of every merchant town)
  const linkIconsAt = (locId: string): number => {
    const loc = LOCATION_BY_ID[locId];
    if (!loc) return 0;
    if (loc.isMerchant) return 2;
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
    const pts = edgeEnds(edge).reduce((sum, end) => sum + linkIconsAt(end), 0);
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

/** Buildings somebody can sell to pay the interest. The least valuable ones come first. */
export function buildingsToSell(state: BrassState, playerId: string): { locationId: string; slotIndex: number; tile: BuiltTile; value: number }[] {
  return Object.entries(state.boardTiles)
    .flatMap(([locationId, slots]) => slots.flatMap((tile, slotIndex) =>
      tile?.ownerId === playerId ? [{ locationId, slotIndex, tile, value: Math.floor(tile.cost / 2) }] : []))
    .sort((a, b) => a.tile.vp - b.tile.vp || a.tile.cost - b.tile.cost);
}

function sellBuilding(state: BrassState, row: RoundEndRow, locationId: string, slotIndex: number): { value: number; text: string } {
  const { type, level, cost } = state.boardTiles[locationId][slotIndex]!;
  const value = Math.floor(cost / 2);
  state.boardTiles[locationId][slotIndex] = null;
  row.sold.push({ type, level, locationId, value });
  return { value, text: `${getPlayerById(state, row.playerId).name} sold the ${tileName(type, level)} in ${placeName(locationId)} for £${value} to pay the interest.` };
}

/** What is still owed after all buildings are gone costs points. What a sale has brought too much is kept. */
function settleDebt(state: BrassState, row: RoundEndRow, owed: number): void {
  const player = getPlayerById(state, row.playerId);
  if (owed > 0) {
    row.pointsLost = Math.min(player.vp, owed);
    player.vp -= row.pointsLost;
    addMore(state, `${player.name} could not pay £${owed}${row.pointsLost ? ` and lost ${row.pointsLost} ${row.pointsLost === 1 ? 'point' : 'points'}` : ''}.`, player.id);
  } else {
    player.money -= owed;
  }
  row.money = player.money;
}

function collectRoundIncome(state: BrassState): void {
  const end: RoundEnd = { era: state.era, round: state.round, rows: [], order: [...state.turnOrder] };
  const debts: NonNullable<BrassState['debts']> = [];
  state.lastRoundEnd = end;
  addLog(state, `Round ${state.round} is over.`, 'info');
  let anyone = false;
  for (const pid of state.turnOrder) {
    const player = getPlayerById(state, pid);
    const income = getPlayerIncomeLevel(player);
    const row: RoundEndRow = { playerId: pid, income, spent: player.spentThisRound, sold: [], pointsLost: 0, money: 0 };
    end.rows.push(row);
    if (income >= 0 || player.money >= -income) {
      player.money += income;
      if (income !== 0) {
        anyone = true;
        addMore(state, income > 0 ? `${player.name} got £${income} income.` : `${player.name} paid £${-income} interest.`, pid);
      }
    } else {
      anyone = true;
      let owed = -income - player.money;
      addMore(state, `${player.name} owed £${-income} interest and had only £${player.money}.`, pid);
      player.money = 0;
      if (!player.ai && buildingsToSell(state, pid).length > 0) {
        debts.push({ playerId: pid, owed });
      } else {
        for (const { locationId, slotIndex } of buildingsToSell(state, pid)) {
          if (owed <= 0) break;
          const { value, text } = sellBuilding(state, row, locationId, slotIndex);
          owed -= value;
          addMore(state, text, pid);
        }
        settleDebt(state, row, owed);
      }
    }
    row.money = player.money;
  }
  if (!anyone) addMore(state, 'Nobody got any income.');
  if (debts.length) state.debts = debts;
}

/** Somebody who cannot pay the interest has chosen what to sell. */
function payDebt(state: BrassState, action: BrassAction): void {
  const debt = state.debts![0];
  if (action.type !== 'sell-building' || action.playerId !== debt.playerId) throw new Error('First somebody has to pay the interest.');
  if (state.boardTiles[action.locationId]?.[action.slotIndex]?.ownerId !== debt.playerId) throw new Error('This is not your building.');
  const row = state.lastRoundEnd!.rows.find((r) => r.playerId === debt.playerId)!;
  const { value, text } = sellBuilding(state, row, action.locationId, action.slotIndex);
  addLog(state, text, 'action', debt.playerId);
  debt.owed -= value;
  if (debt.owed > 0 && buildingsToSell(state, debt.playerId).length > 0) return;
  settleDebt(state, row, debt.owed);
  state.debts!.shift();
  if (state.debts!.length > 0) return;
  state.debts = undefined;
  beginNextRound(state);
}

const countText = (points: number, forWhat: string): string => `${points} ${points === 1 ? 'point' : 'points'} for ${forWhat}`;

function transitionCanalToRailEra(state: BrassState): void {
  const scoring = scoreEra(state);
  state.lastCanalScoring = scoring;

  addLog(state, 'The canals are counted.', 'scoring');
  for (const e of scoring) {
    addMore(state, `${e.playerName} got ${countText(e.linkVp, 'canals')} and ${countText(e.industryVp, 'buildings')}: ${e.vpAfter} in all.`, e.playerId);
  }

  // All level I buildings leave the map
  const cleared: NonNullable<BrassCutsceneEvent['cleared']> = [];
  for (const [locationId, slots] of Object.entries(state.boardTiles)) {
    slots.forEach((tile, i) => {
      if (tile?.level !== 1) return;
      cleared.push({ playerId: tile.ownerId, type: tile.type, locationId });
      slots[i] = null;
    });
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
    title: 'The canals are counted',
    subtitle: `All canals and all level I buildings leave the map.`,
    era: 'canal',
    scoringEntries: scoring,
    cleared,
  };

  addLog(state, `The railways begin: ${state.maxRoundsPerEra} rounds, and 8 new cards for everybody. The canals and ${cleared.length} level I ${cleared.length === 1 ? 'building' : 'buildings'} left the map. ${orderText(state)}`, 'era');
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
    title: 'The railways are counted',
    subtitle: `${top.name} wins with ${top.vp} points.`,
    era: 'rail',
    scoringEntries: scoring,
  };

  addLog(state, 'The railways are counted.', 'scoring');
  for (const e of scoring) {
    addMore(state, `${e.playerName} got ${countText(e.linkVp, 'railways')} and ${countText(e.industryVp, 'buildings')}: ${e.vpAfter} in all.`, e.playerId);
  }
  addMore(state, `${top.name} won.`, top.id);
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

  // Whoever has spent least begins the next round. People who have spent the same keep their order.
  const before = [...state.turnOrder];
  const spent = (id: string) => getPlayerById(state, id).spentThisRound;
  state.turnOrder.sort((a, b) => spent(a) - spent(b) || before.indexOf(a) - before.indexOf(b));

  if (!(state.era === 'rail' && isLastRound(state))) collectRoundIncome(state);
  if (!state.debts) beginNextRound(state);
}

/** No round comes after this one in the time of the canals, or of the railways. */
const isLastRound = (state: BrassState): boolean => state.round >= state.maxRoundsPerEra || state.players.every((p) => p.hand.length === 0);

function beginNextRound(state: BrassState): void {
  for (const p of state.players) {
    p.spentThisRound = 0;
  }

  if (isLastRound(state)) {
    if (state.era === 'canal') {
      transitionCanalToRailEra(state);
    } else {
      finishRailEraAndGame(state);
    }
    return;
  }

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

  addLog(state, `Round ${state.round} of ${state.maxRoundsPerEra} begins. ${orderText(state)}`, 'info');
}

// ---------------------------------------------------------------------------
// Main Pure Reducer: applyAction
// ---------------------------------------------------------------------------

export function applyAction(prevState: BrassState, action: BrassAction): BrassState {
  if (prevState.phase === 'game-over') {
    throw new Error('Game is already over.');
  }
  const state = cloneState(prevState);
  if (action.type === 'stand-in' || action.type === 'take-over') {
    changeSeat(state, action);
    return state;
  }
  play(state, action);
  state.moves = (prevState.moves ?? 0) + 1;
  state.lastMove = {
    playerId: action.playerId,
    ...changesOnMap(prevState, state),
    stop: state.era !== prevState.era ? 'count' : state.lastCutscene?.id !== prevState.lastCutscene?.id ? 'scene' : state.round !== prevState.round ? 'round' : undefined,
  };
  return state;
}

/** The computer plays for somebody who is away, or somebody sits down where it has played until now. Possible at any time. */
function changeSeat(state: BrassState, action: Extract<BrassAction, { type: 'stand-in' | 'take-over' }>): void {
  const seat = getPlayerById(state, action.playerId);
  const tell = (text: string) => { addLog(state, text, 'info', seat.id).by = undefined; };
  if (action.type === 'take-over') {
    if (!seat.ai) return;
    const before = seat.name;
    const others = state.players.filter((p) => p !== seat).map((p) => p.name);
    seat.name = distinctNames([...others, action.name.trim() || before]).pop()!;
    seat.ai = false;
    seat.standIn = undefined;
    tell(seat.name === before ? `${seat.name} came to the table.` : `${seat.name} took over from ${before}.`);
    return;
  }
  if (action.on ? seat.ai : !seat.standIn) return;
  seat.ai = action.on;
  seat.standIn = action.on || undefined;
  tell(action.on ? `${seat.name} went away. The computer took over.` : `${seat.name} came back to the table.`);
}

function changesOnMap(before: BrassState, now: BrassState): Omit<NonNullable<BrassState['lastMove']>, 'playerId' | 'stop'> {
  const tilesOf = (state: BrassState) => Object.values(state.boardTiles).flat().filter((t): t is BuiltTile => t !== null);
  const old = new Map(tilesOf(before).map((t) => [t.uid, t]));
  return {
    tiles: tilesOf(now).filter((t) => !old.has(t.uid)).map((t) => t.uid),
    flipped: tilesOf(now).filter((t) => t.flipped && !old.get(t.uid)?.flipped).map((t) => t.uid),
    links: Object.keys(now.links).filter((id) => !before.links[id]),
  };
}

function play(state: BrassState, action: Exclude<BrassAction, { type: 'stand-in' | 'take-over' }>): void {
  if (state.debts) return payDebt(state, action);
  if (action.type === 'sell-building') throw new Error('Nobody has to sell a building now.');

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
      addLog(state, `${player.name} took a ${tileName(removed.type, removed.level)} out of the stock, as a gift from Gloucester.`, 'action', player.id);
    } else {
      addLog(state, `${player.name} did not want the gift from Gloucester.`, 'action', player.id);
    }

    state.pendingGloucesterDevelop.remaining -= 1;
    if (state.pendingGloucesterDevelop.remaining <= 0) {
      state.pendingGloucesterDevelop = null;
      advanceAfterAction(state);
    }
    return;
  }

  /** Log lines from here on belong to this action. */
  const before = state.nextLogId;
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

      const locName = placeName(action.locationId);
      // The mines and works that were emptied for it are told after it.
      const emptied = state.log.splice(0, state.nextLogId - before);
      addLog(state, `${active.name} built a ${tileName(built.type, built.level)} in ${locName} (£${check.totalCost}, ${paidWith(card)}).`, 'action', active.id);
      state.log.unshift(...emptied);

      // Auto-sell Coal to Coal Market if connected to a Merchant town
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
          addMore(state, `${active.name} sold ${soldCount} coal to the market for £${earned}.`, active.id);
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
          addMore(state, `${active.name} sold ${soldCount} iron to the market for £${earned}.`, active.id);
          if (earned >= 10) {
            state.lastCutscene = {
              id: state.nextUid++,
              kind: 'market-boom',
              title: 'The market needs iron',
              subtitle: `${active.name} sold ${soldCount} iron from ${locName} for £${earned}.`,
              era: state.era,
              actorId: active.id,
              actorName: active.name,
              actorColor: active.color,
              industryType: 'iron',
              industryLevel: built.level,
              locationName: locName,
              moneyGained: earned,
              incomeGained: built.resources === 0 ? incomeSpaceToLevel(Math.min(99, active.incomeSpace + built.incomeSteps)) - getPlayerIncomeLevel(active) : 0,
            };
          }
        }
        if (built.resources === 0) {
          flipTile(state, built, action.locationId);
        }
      }

      advanceAfterAction(state);
      return;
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
        const c1 = planCoalSupply(state, edgeEnds(e1), 1);
        consumeCoalFromPlan(state, c1);

        if (action.edgeIds.length === 2) {
          const e2 = EDGE_BY_ID[action.edgeIds[1]]!;
          const c2 = planCoalSupply(state, edgeEnds(e2), 1, [action.edgeIds[0]]);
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

      for (const eid of action.edgeIds) {
        state.links[eid] = { edgeId: eid, ownerId: active.id, era: state.era };
        active.linksRemaining -= 1;
      }
      const routes = action.edgeIds.map((id) => linkName(EDGE_BY_ID[id]!));
      const what = state.era === 'canal' ? `dug the canal ${routes[0]}` : routes.length === 1 ? `built the railway ${routes[0]}` : `built two railways, ${routes.join(' and ')}`;
      const emptied = state.log.splice(0, state.nextLogId - before);
      addLog(state, `${active.name} ${what} (£${check.totalCost}${routes.length === 2 ? ', 1 beer' : ''}, ${paidWith(card)}).`, 'action', active.id);
      state.log.unshift(...emptied);

      advanceAfterAction(state);
      return;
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

      const ironPlan = planIronSupply(state, action.industries.length, action.ironSources);
      if (active.money < ironPlan.totalCost) {
        throw new Error(`Develop requires £${ironPlan.totalCost} for Iron (you have £${active.money}).`);
      }

      discardCardFromHand(state, active, action.cardId);
      spendMoney(active, ironPlan.totalCost);
      consumeIronFromPlan(state, ironPlan);
      for (const ind of action.industries) {
        popLowestMatTile(active, ind);
      }

      const emptied = state.log.splice(0, state.nextLogId - before);
      addLog(
        state,
        `${active.name} developed: ${listNames(removedDefs.map((d) => `a ${tileName(d.type, d.level)}`))} left the stock (${ironPlan.totalCost ? `£${ironPlan.totalCost} for iron` : 'iron for free'}, ${paidWith(card)}).`,
        'action',
        active.id
      );
      state.log.unshift(...emptied);

      advanceAfterAction(state);
      return;
    }

    case 'sell': {
      const card = active.hand.find((c) => c.id === action.cardId);
      if (!card) throw new Error('Selected card is not in your hand.');
      if (action.sales.length === 0) throw new Error('Select at least 1 industry tile to Sell.');

      discardCardFromHand(state, active, action.cardId);

      let totalVp = 0;
      const incomeAtFirst = getPlayerIncomeLevel(active);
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
        const locName = placeName(sale.locationId);
        const merchantName = placeName(sale.merchantId);
        const comp = getConnectedComponent(state, sale.locationId);
        if (!comp.has(sale.merchantId)) {
          throw new Error(`${LOCATION_BY_ID[sale.locationId]?.name} is not connected to ${LOCATION_BY_ID[sale.merchantId]?.name}.`);
        }
        const mSlot = state.merchants[sale.merchantId]?.[sale.merchantSlotIndex];
        if (!mSlot || (mSlot.demand !== tile.type && mSlot.demand !== 'wild')) {
          throw new Error('Merchant does not demand this industry good.');
        }
        if (sale.beerSources.length !== tile.beerToSell) {
          throw new Error(`To sell from the ${tileName(tile.type, tile.level)} takes ${tile.beerToSell} beer.`);
        }
        const incomeBefore = getPlayerIncomeLevel(active);
        const line = addLog(state, '', 'action', active.id);
        if (sale !== action.sales[0]) line.more = true;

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
              flipTile(state, bTile, src.locationId, bTile.ownerId === active.id ? 'no income' : 'all');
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
              bonusTextParts.push('£5');
              addMore(state, `${active.name} used the beer in Warrington and got £5 for it.`, active.id);
            } else if (mLoc.merchantBonus === 'vp3') {
              active.vp += 3;
              bonusTextParts.push('3 points');
              addMore(state, `${active.name} used the beer in Nottingham and got 3 points for it.`, active.id);
            } else if (mLoc.merchantBonus === 'vp4') {
              active.vp += 4;
              bonusTextParts.push('4 points');
              addMore(state, `${active.name} used the beer in Shrewsbury and got 4 points for it.`, active.id);
            } else if (mLoc.merchantBonus === 'income2') {
              active.incomeSpace = Math.min(99, active.incomeSpace + 2);
              bonusTextParts.push('more income');
              addMore(state, `${active.name} used the beer in Oxford and got more income for it.`, active.id);
            } else if (mLoc.merchantBonus === 'develop') {
              gloucesterCount += 1;
              bonusTextParts.push('one old tile out of the stock');
              addMore(state, `${active.name} used the beer in Gloucester and may take an old tile out of the stock for it.`, active.id);
            }
          }
        }

        flipTile(state, tile, sale.locationId, 'nothing');
        totalVp += tile.vp;

        if (!biggestSale || tile.vp > biggestSale.tile.vp) {
          biggestSale = { tile, locName, merchantName };
        }
        line.text = `${active.name} sold ${INDUSTRY_META[tile.type].goods} from ${locName} to ${merchantName} (${sale === action.sales[0] ? `${paidWith(card)}, ` : ''}${incomeStep(incomeBefore, getPlayerIncomeLevel(active))}).`;
      }

      if (biggestSale && (totalVp >= 7 || bonusTextParts.length > 0)) {
        state.lastCutscene = {
          id: state.nextUid++,
          kind: 'merchant-sale',
          title: 'Sold!',
          subtitle: `${active.name} sold ${INDUSTRY_META[biggestSale.tile.type].goods} from ${biggestSale.locName} to ${biggestSale.merchantName}.`,
          era: state.era,
          actorId: active.id,
          actorName: active.name,
          actorColor: active.color,
          industryType: biggestSale.tile.type,
          industryLevel: biggestSale.tile.level,
          locationName: biggestSale.locName,
          merchantName: biggestSale.merchantName,
          vpGained: totalVp,
          incomeGained: getPlayerIncomeLevel(active) - incomeAtFirst,
          bonusText: bonusTextParts.length > 0 ? listNames(bonusTextParts) : undefined,
          sold: action.sales.map((sale) => ({ type: state.boardTiles[sale.locationId][sale.slotIndex]!.type, from: placeName(sale.locationId), to: placeName(sale.merchantId) })),
        };
      }

      if (gloucesterCount > 0) {
        const hasAnyDevelopable = ALL_INDUSTRY_TYPES.some((ind) => canDevelopIndustry(active, ind).ok);
        if (hasAnyDevelopable) {
          state.pendingGloucesterDevelop = {
            playerId: active.id,
            remaining: gloucesterCount,
          };
          return;
        }
      }

      advanceAfterAction(state);
      return;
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

      addLog(state, `${active.name} borrowed £30 (${paidWith(card)}, ${incomeStep(check.newLevel + 3, check.newLevel)}).`, 'action', active.id);

      advanceAfterAction(state);
      return;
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

      addLog(state, `${active.name} scouted: 3 cards for 2 jokers.`, 'action', active.id);

      advanceAfterAction(state);
      return;
    }

    case 'pass': {
      const card = active.hand.find((c) => c.id === action.cardId);
      if (!card) throw new Error('Selected card is not in your hand.');
      discardCardFromHand(state, active, action.cardId);
      addLog(state, `${active.name} passed (${paidWith(card)}).`, 'action', active.id);
      advanceAfterAction(state);
      return;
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

/** One way to sell: who buys, and where the beer comes from. */
export interface SaleChoice {
  merchantId: string;
  merchantSlotIndex: number;
  beerSources: BeerSourceChoice[];
}

/**
 * Every way to sell from this building, once the beer of the sales before it is gone. Buyers in the same town who
 * offer the same are one. The merchant's own beer comes first, then the player's breweries, then those of others.
 */
export function saleChoices({ tile, matchingMerchants, breweryBeerSources }: SellableTileOption, state: BrassState, before: readonly SellTileSelection[] = []): SaleChoice[] {
  const used = before.flatMap((sale) => sale.beerSources);
  const breweries = [...breweryBeerSources]
    .sort((a, b) => Number(b.isOwn) - Number(a.isOwn) || a.resources - b.resources)
    .map(({ locationId, slotIndex, resources }) => ({
      beer: { kind: 'brewery' as const, locationId, slotIndex },
      left: resources - used.filter((u) => u.kind === 'brewery' && u.locationId === locationId && u.slotIndex === slotIndex).length,
    }));
  const buyers = new Map<string, { merchantId: string; merchantSlotIndex: number; barrel: boolean; wild: boolean }>();
  for (const { merchantId, merchantSlotIndex, beerAvailable } of matchingMerchants) {
    const barrel = beerAvailable && !used.some((u) => u.kind === 'merchant' && u.merchantId === merchantId && u.merchantSlotIndex === merchantSlotIndex);
    const wild = state.merchants[merchantId]?.find((s) => s.slotIndex === merchantSlotIndex)?.demand === 'wild';
    const same = buyers.get(`${merchantId} ${barrel}`);
    // The barrel of somebody who buys everything can serve for more later on.
    if (!same || (same.wild && !wild)) buyers.set(`${merchantId} ${barrel}`, { merchantId, merchantSlotIndex, barrel, wild });
  }
  return [...buyers.values()].flatMap(({ merchantId, merchantSlotIndex, barrel }) => {
    const beers: { beer: BeerSourceChoice; left: number }[] = [...(barrel ? [{ beer: { kind: 'merchant' as const, merchantId, merchantSlotIndex }, left: 1 }] : []), ...breweries];
    const plans: BeerSourceChoice[][] = tile.beerToSell === 0 ? [[]]
      : tile.beerToSell === 1 ? beers.filter((b) => b.left > 0).map((b) => [b.beer])
      : beers.flatMap((a, i) => beers.slice(i).filter((b) => a.left > 0 && b.left > (a === b ? 1 : 0)).map((b) => [a.beer, b.beer]));
    return plans.map((beerSources) => ({ merchantId, merchantSlotIndex, beerSources }));
  });
}

/** Why there is nothing to sell. Null if there is. */
export function whyNothingToSell(state: BrassState, playerId: string): string | null {
  if (getSellableOptions(state, playerId).length > 0) return null;
  const waiting = Object.entries(state.boardTiles).flatMap(([locationId, slots]) =>
    slots.flatMap((tile) => (tile?.ownerId === playerId && !tile.flipped && INDUSTRY_META[tile.type].sellable ? [{ locationId, type: tile.type }] : [])));
  if (waiting.length === 0) return 'You have no cotton mill, manufacturer or pottery that waits for a buyer.';
  const buyersOf = ({ locationId, type }: (typeof waiting)[number]) =>
    [...getConnectedComponent(state, locationId).keys()].some((id) => state.merchants[id]?.some((s) => s.demand === type || s.demand === 'wild'));
  const thirsty = waiting.find(buyersOf);
  const { type, locationId } = thirsty ?? waiting[0];
  const yours = `Your ${INDUSTRY_META[type].label.toLowerCase()} in ${placeName(locationId)}`;
  return thirsty
    ? `${yours} has a way to a buyer, but there is not enough beer for the sale.`
    : `${yours} needs a way to a merchant town that buys ${INDUSTRY_META[type].goods}.`;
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
    if (loc.isMerchant) return 2;
    let sum = 0;
    for (const tile of state.boardTiles[locId] ?? []) {
      if (tile && tile.flipped) sum += tile.linkVp;
    }
    return sum;
  };

  for (const link of Object.values(state.links)) {
    const edge = EDGE_BY_ID[link.edgeId];
    if (!edge) continue;
    const pts = edgeEnds(edge).reduce((sum, end) => sum + linkIconsAt(end), 0);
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
