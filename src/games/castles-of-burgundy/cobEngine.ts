import { generateCryptoSeed, nextStateRandom, resolveGameSeed, shuffleArray } from '../../hub/random';
import { distinctNames, listNames } from '../../hub/words';
import {
  ALL_BUILDINGS,
  AREA_WORDS,
  ANIMAL_META,
  BUILDING_META,
  CATEGORY_META,
  createShields,
  createSupplyBags,
  DEPOT_CATEGORY_RECIPES,
  ESTATE_MAPS,
  getColorBonusVp,
  getNeighborKeys,
  getRegionSizeVp,
  goodsWord,
  KNOWLEDGE_TILES,
  PHASE_COMPLETION_BONUS,
  PHASE_LETTERS,
  PLAYER_COLORS,
  SHIELD_META,
  SHIELDS_PER_DEPOT,
} from './data';
import {
  AnimalType,
  BuildingType,
  CobConfig,
  CobGameState,
  CobLogEntry,
  CobPendingAction,
  CobPlayerState,
  DepotState,
  EstateHexDef,
  EstateMapDef,
  FinalScoreBreakdown,
  GoodsColor,
  GoodsTile,
  HexTile,
  PhaseLetter,
  PointKind,
  ShieldKind,
  TileCategory,
  TileKind,
} from './types';

const DEPOTS = [1, 2, 3, 4, 5, 6] as const;

function clone<T>(v: T): T {
  return structuredClone(v);
}

/** "1 worker", "2 workers" */
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function rollD6(rng: () => number): 1 | 2 | 3 | 4 | 5 | 6 {
  return (Math.floor(rng() * 6) + 1) as 1 | 2 | 3 | 4 | 5 | 6;
}

export function getPhaseLetter(state: CobGameState): PhaseLetter {
  return PHASE_LETTERS[Math.min(state.phaseIndex, 4)];
}

export function getEstateMap(estateId: string): EstateMapDef {
  return ESTATE_MAPS[estateId] ?? ESTATE_MAPS.estate_1;
}

export function getPlayer(state: CobGameState, playerId: string): CobPlayerState {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) throw new Error(`Player not found: ${playerId}`);
  return p;
}

export function getActivePlayer(state: CobGameState): CobPlayerState {
  const pid = state.turnOrder[state.currentTurnIndex] ?? state.players[0].id;
  return getPlayer(state, pid);
}

export function hasKnowledge(player: CobPlayerState, knowledgeId: number): boolean {
  return (
    Object.values(player.estateTiles).some(
      (t) => t.category === 'knowledge' && t.knowledgeId === knowledgeId
    ) || Boolean(player.copiedKnowledge?.includes(knowledgeId))
  );
}

export function hasShield(player: CobPlayerState, kind: ShieldKind): boolean {
  return Object.values(player.shields ?? {}).some((s) => s.kind === kind);
}

function ownKnowledgeIds(player: CobPlayerState): number[] {
  return Object.values(player.estateTiles).flatMap((t) =>
    t.category === 'knowledge' && t.knowledgeId ? [t.knowledgeId] : []
  );
}

/** Shield 6: keep each player's borrowed Monastery tiles in step with the copied estate. */
function syncCopiedKnowledge(state: CobGameState): void {
  for (const p of state.players) {
    if (!p.shields) continue;
    if (!hasShield(p, 6)) p.shieldCopyPlayerId = null;
    const source = state.players.find((o) => o.id === p.shieldCopyPlayerId);
    p.copiedKnowledge = source ? ownKnowledgeIds(source) : [];
  }
}

/** Every Worker taken from the supply goes through here so Shield 2 can share it. */
function gainWorkers(state: CobGameState, player: CobPlayerState, amount: number): void {
  if (amount <= 0) return;
  player.workers += amount;
  for (const other of state.players) {
    if (other.id === player.id || !hasShield(other, 2)) continue;
    other.workers += amount;
    addLog(state, 'bonus', `${other.name} also got ${count(amount, 'worker')} with the Shared Labor shield.`, { by: other.id, auto: true });
  }
}

export function circularDieDistance(from: number, to: number): number {
  const diff = Math.abs(from - to);
  return Math.min(diff, 6 - diff);
}

export function getWorkersNeededForDie(
  player: CobPlayerState,
  dieValue: number,
  targetValue: number,
  context: 'depot' | 'place_building' | 'place_ship_animal' | 'place_cmk' | 'place_inn' | 'sell'
): number {
  const dist = circularDieDistance(dieValue, targetValue);
  let freeDelta = 0;
  if (context === 'depot' && hasKnowledge(player, 12)) freeDelta = 1;
  else if (context === 'place_building' && hasKnowledge(player, 9)) freeDelta = 1;
  else if (context === 'place_ship_animal' && hasKnowledge(player, 10)) freeDelta = 1;
  else if (context === 'place_cmk' && hasKnowledge(player, 11)) freeDelta = 1;

  const rem = Math.max(0, dist - freeDelta);
  if (rem === 0) return 0;
  const step = hasKnowledge(player, 8) ? 2 : 1;
  return Math.ceil(rem / step);
}

export function getPlaceContext(
  cat: TileKind
): 'place_building' | 'place_ship_animal' | 'place_cmk' | 'place_inn' {
  if (cat === 'inn') return 'place_inn';
  if (cat === 'building') return 'place_building';
  if (cat === 'ship' || cat === 'animal') return 'place_ship_animal';
  return 'place_cmk';
}

export function describeTile(tile: HexTile): string {
  if (tile.category === 'castle') return 'Castle';
  if (tile.category === 'mine') return 'Mine';
  if (tile.category === 'ship') return 'Ship';
  if (tile.category === 'animal' && tile.animalType) {
    return `${tile.animalCount ?? 2} ${ANIMAL_META[tile.animalType].name}`;
  }
  if (tile.category === 'building' && tile.buildingType) {
    return BUILDING_META[tile.buildingType].name;
  }
  if (tile.category === 'knowledge' && tile.knowledgeId) {
    return KNOWLEDGE_TILES[tile.knowledgeId]?.name ?? 'Yellow tile';
  }
  return CATEGORY_META[tile.category].name;
}

/** The tile in the middle of a sentence: "a ship", "3 sheep", "a Bank", "the yellow tile Bridge". */
export function tileWords(tile: HexTile): string {
  const name = describeTile(tile);
  if (tile.category === 'animal') return name.toLowerCase();
  if (tile.category === 'building') return `a ${name}`;
  if (tile.category === 'knowledge') return `the yellow tile ${name}`;
  return `${tile.category === 'inn' ? 'an' : 'a'} ${name.toLowerCase()}`;
}

type LogDetails = Omit<Partial<CobLogEntry>, 'id' | 'phase' | 'round' | 'category' | 'message'>;

/** Messages about a player begin with the name and tell what happened, so that "You" fits in its place. */
function addLog(
  state: CobGameState,
  category: CobLogEntry['category'],
  message: string,
  details: LogDetails = {}
): void {
  state.seq += 1;
  state.log.unshift({
    id: `cob_log_${state.seq}`,
    phase: getPhaseLetter(state),
    round: state.roundInPhase,
    category,
    message,
    ...details,
  });
  if (state.log.length > 180) state.log.length = 180;
}

/** Every point made during the match goes through here, so that each one has a reason. */
function award(
  state: CobGameState,
  player: CobPlayerState,
  kind: PointKind,
  points: number,
  message: string,
  details: LogDetails & { why: string }
): void {
  player.vp += points;
  player.pointsFrom = { ...player.pointsFrom, [kind]: (player.pointsFrom?.[kind] ?? 0) + points };
  addLog(state, 'score', message, { by: player.id, points, ...details });
}

function queuePending(state: CobGameState, action: CobPendingAction, front = false): void {
  if (!state.pending) {
    state.pending = action;
  } else if (front) {
    state.pendingQueue.unshift(action);
  } else {
    state.pendingQueue.push(action);
  }
}

function advancePending(state: CobGameState): void {
  state.pending = state.pendingQueue.shift() ?? null;
}

function computeTurnOrder(players: CobPlayerState[]): string[] {
  return [...players]
    .sort((a, b) => {
      if (b.shipTrackPos !== a.shipTrackPos) return b.shipTrackPos - a.shipTrackPos;
      // Bridge (#27): always on top of its stack
      const bridge = Number(hasKnowledge(b, 27)) - Number(hasKnowledge(a, 27));
      return bridge || b.shipStackOrder - a.shipStackOrder;
    })
    .map((p) => p.id);
}

function drawFromBag(state: CobGameState, category: TileCategory): HexTile | null {
  const bag = state.tileBags[category];
  if (!bag || bag.length === 0) return null;
  return bag.shift() ?? null;
}

function restockPhaseDepots(state: CobGameState): void {
  const numPlayers = state.players.length;
  // Official rulebook scaling: 2 tiles/depot in 2P, 3 in 3P, 4 in 4P
  const tilesPerDepot = Math.max(2, Math.min(4, numPlayers));

  for (const num of DEPOTS) {
    const recipe = DEPOT_CATEGORY_RECIPES[num];
    const fresh: HexTile[] = [];
    for (let i = 0; i < tilesPerDepot; i++) {
      const cat = recipe[i % recipe.length];
      const drawn = drawFromBag(state, cat);
      if (drawn) fresh.push(drawn);
    }
    state.depots[num].tiles = fresh;
  }

  // Official Black Market scaling: 4 tiles in 2P, 6 in 3P, 8 in 4P
  const blackCount = numPlayers * 2;
  state.blackDepot = [];
  for (let i = 0; i < blackCount; i++) {
    const t = state.blackTileBag.shift();
    if (t) state.blackDepot.push(t);
  }

  // Inns are never cleared: each phase one more joins the stack beside the Black Depot
  const inn = state.innSupply?.shift();
  if (inn) state.innStack = [...(state.innStack ?? []), inn];

  // 5 Round Goods tiles revealed face-up on the Phase track (1 placed per round via White Die)
  state.roundGoodsQueue = [];
  for (let i = 0; i < 5; i++) {
    const g = state.goodsBag.shift();
    if (g) state.roundGoodsQueue.push(g);
  }
}

function startNewRound(state: CobGameState, rng: () => number): void {
  state.turnOrder = computeTurnOrder(state.players);
  state.currentTurnIndex = 0;

  // Roll white die and place round's Goods tile on matching depot
  state.whiteDie = rollD6(rng);
  const nextGood = state.roundGoodsQueue.shift();
  state.lastRoundGood = nextGood ?? null;
  if (nextGood) {
    state.depots[state.whiteDie].goods.push(nextGood);
  }

  // Roll every player's 2 personal dice & reset Black Market turn flag
  for (const p of state.players) {
    p.dice = [
      { id: `${p.id}_d1_${state.phaseIndex}_${state.roundInPhase}`, value: rollD6(rng), used: false },
      { id: `${p.id}_d2_${state.phaseIndex}_${state.roundInPhase}`, value: rollD6(rng), used: false },
    ];
    p.boughtBlackMarketThisTurn = false;
  }

  const firstPlayer = getPlayer(state, state.turnOrder[0]);
  addLog(
    state,
    'system',
    `Round ${state.roundInPhase}${
      nextGood ? `: new ${goodsWord(nextGood.colorIndex)} in depot ${state.whiteDie}` : ''
    }. ${firstPlayer.name} ${firstPlayer.name === 'You' ? 'go' : 'goes'} first.`
  );
}

export function createCobGame(
  config: CobConfig,
  customRng?: () => number
): CobGameState {
  const seed = config.seed !== undefined ? resolveGameSeed(config.seed) : generateCryptoSeed();
  const holder = { seed, rng: seed >>> 0 };
  const rng = customRng ?? (() => nextStateRandom(holder));
  const expansions = config.expansions ?? {};
  const { tileBags, blackTileBag, goodsBag } = createSupplyBags(rng, expansions);
  const numPlayers = Math.max(2, Math.min(4, config.players.length));
  const totalPhases: 3 | 5 = config.totalPhases ?? 5;

  const names = distinctNames(config.players.map((cfg, idx) => cfg.name.trim() || `Player ${idx + 1}`));
  const players: CobPlayerState[] = config.players.slice(0, numPlayers).map((cfg, idx) => {
    const estate = getEstateMap(cfg.estateId);
    // The Border Posts duchy has no fixed start: its owner picks a Castle space first
    const startHex = estate.hexes.find((h) => h.isStartCastle);

    // Starting goods: 3 random Goods tiles per player (official setup!)
    const initialGoodsSlots: { colorIndex: GoodsColor; count: number }[] = [];
    for (let g = 0; g < 3; g++) {
      const tile = goodsBag.shift();
      if (!tile) break;
      const existing = initialGoodsSlots.find((s) => s.colorIndex === tile.colorIndex);
      if (existing) existing.count += 1;
      else if (initialGoodsSlots.length < 3) {
        initialGoodsSlots.push({ colorIndex: tile.colorIndex, count: 1 });
      }
    }

    // Starting workers: 1st player gets 1, 2nd gets 2, 3rd gets 3, 4th gets 4 (official balance rule!)
    const startCastleTile: HexTile = {
      id: `start_castle_${idx + 1}`,
      category: 'castle',
    };

    const estateTiles: Record<string, HexTile> = startHex ? { [startHex.id]: startCastleTile } : {};

    // Note: starting castle is a size-1 region in Estate #1, mark its region completed without awarding phase bonus at setup (official rule!)
    const startRegionHexes = estate.hexes.filter((h) => h.regionId === startHex?.regionId);
    const completedRegions =
      startHex && startRegionHexes.length === 1 ? [startHex.regionId] : [];

    return {
      id: `cob_p_${idx + 1}`,
      name: names[idx],
      color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
      isAi: Boolean(cfg.isAi),
      estateId: estate.id,
      vp: 0,
      pointsFrom: {},
      silverlings: 1,
      workers: idx + 1,
      dice: [],
      storage: [null, null, null],
      goodsStorage: initialGoodsSlots,
      soldGoodsByColor: {},
      estateTiles,
      completedRegions,
      claimedBonusTiles: [],
      boughtBlackMarketThisTurn: false,
      shipTrackPos: 0,
      shipStackOrder: numPlayers - idx, // Player 1 starts on top
    };
  });

  const depots = {
    1: { number: 1, tiles: [], goods: [] },
    2: { number: 2, tiles: [], goods: [] },
    3: { number: 3, tiles: [], goods: [] },
    4: { number: 4, tiles: [], goods: [] },
    5: { number: 5, tiles: [], goods: [] },
    6: { number: 6, tiles: [], goods: [] },
  } as Record<1 | 2 | 3 | 4 | 5 | 6, DepotState>;

  const state: CobGameState = {
    phaseIndex: 0,
    totalPhases,
    roundInPhase: 1,
    turnOrder: players.map((p) => p.id),
    currentTurnIndex: 0,
    whiteDie: 1,
    lastRoundGood: null,
    depots,
    blackDepot: [],
    roundGoodsQueue: [],
    tileBags,
    blackTileBag,
    goodsBag,
    bonusTilesAvailable: {
      castle: { large: true, small: true },
      mine: { large: true, small: true },
      ship: { large: true, small: true },
      animal: { large: true, small: true },
      building: { large: true, small: true },
      knowledge: { large: true, small: true },
    },
    players,
    pending: null,
    pendingQueue: [],
    gameOver: false,
    finalScores: null,
    winnerIds: [],
    log: [],
    seq: 0,
    seed: holder.seed,
    rng: holder.rng,
    expansions,
    borderBonusAvailable: { large: true, small: true },
  };
  if (expansions.inns) {
    state.innSupply = [1, 2, 3, 4, 5].map((n) => ({ id: `inn_${n}`, category: 'inn', isBlackDepot: true }));
    state.innStack = [];
  }

  const stateRng = customRng ?? (() => nextStateRandom(state));
  if (expansions.shields) {
    const shields = createShields(stateRng);
    DEPOTS.forEach((n, i) => {
      state.depots[n].shields = shields.splice(0, SHIELDS_PER_DEPOT[numPlayers][i]);
    });
    for (const p of state.players) {
      p.shields = {};
      p.copiedKnowledge = [];
      p.shieldCopyPlayerId = null;
    }
  }
  restockPhaseDepots(state);
  addLog(
    state,
    'system',
    `The match begins: ${listNames(names)}. ${totalPhases} phases of 5 rounds each.`
  );
  startNewRound(state, stateRng);
  for (const pid of state.turnOrder) {
    if (Object.keys(getPlayer(state, pid).estateTiles).length === 0) {
      queuePending(state, { type: 'choose_start_castle', playerId: pid });
    }
  }

  return state;
}

// === VALIDATION & PLACEMENT HELPERS ===
export function getLegalPlacementHexes(
  player: CobPlayerState,
  tile: HexTile,
  dieValue?: number // undefined means free placement (City Hall or Castle wildcard)
): { hex: EstateHexDef; workersNeeded: number }[] {
  const estate = getEstateMap(player.estateId);
  const results: { hex: EstateHexDef; workersNeeded: number }[] = [];
  const allowDupBuildings = hasKnowledge(player, 1);

  for (const hex of estate.hexes) {
    if (tile.category !== 'inn' && hex.category !== tile.category) continue;
    if (
      tile.category === 'inn' &&
      estate.hexes.some(
        (o) => o.regionId === hex.regionId && player.estateTiles[o.id]?.category === 'inn'
      )
    ) {
      continue;
    }
    if (player.estateTiles[hex.id]) continue;

    // Must be adjacent to at least 1 already placed tile
    const neighbors = getNeighborKeys(hex.q, hex.r);
    const hasAdjacentPlaced = neighbors.some((nk) => Boolean(player.estateTiles[nk]));
    if (!hasAdjacentPlaced) continue;

    // Building duplicate check in same city region
    if (tile.category === 'building' && tile.buildingType && !allowDupBuildings) {
      const sameRegionDup = estate.hexes.some((other) => {
        if (other.regionId !== hex.regionId) return false;
        const placed = player.estateTiles[other.id];
        return placed?.category === 'building' && placed.buildingType === tile.buildingType;
      });
      if (sameRegionDup) continue;
    }

    if (dieValue === undefined) {
      results.push({ hex, workersNeeded: 0 });
    } else {
      const wNeeded = getWorkersNeededForDie(
        player,
        dieValue,
        hex.dieValue,
        getPlaceContext(tile.category)
      );
      if (player.workers >= wNeeded) {
        results.push({ hex, workersNeeded: wNeeded });
      }
    }
  }

  return results;
}

/** `sourceLabel` ends the sentence "Rose took a ship ...": "from depot 4 for 1 worker". */
function addTileToStorageOrPrompt(
  state: CobGameState,
  player: CobPlayerState,
  tile: HexTile,
  sourceLabel: string
): void {
  const emptyIdx = player.storage.findIndex((s) => s === null);
  if (emptyIdx !== -1 || hasShield(player, 4)) {
    if (emptyIdx !== -1) player.storage[emptyIdx] = tile;
    else player.storage.push(tile);
    addLog(state, 'action', `${player.name} took ${tileWords(tile)} ${sourceLabel}.`, { by: player.id, did: 'take', tile });
  } else {
    queuePending(
      state,
      {
        type: 'storage_replace',
        playerId: player.id,
        incomingTile: tile,
        sourceLabel,
      },
      true
    );
  }
}

export function canStoreGoodsColor(
  player: CobPlayerState,
  colorIndex: GoodsColor
): boolean {
  return (
    player.goodsStorage.some((s) => s.colorIndex === colorIndex) ||
    player.goodsStorage.length < 3
  );
}

function addGoodsToPlayer(
  player: CobPlayerState,
  colorIndex: GoodsColor
): boolean {
  const existing = player.goodsStorage.find((s) => s.colorIndex === colorIndex);
  if (existing) {
    existing.count += 1;
    return true;
  }
  if (player.goodsStorage.length < 3) {
    player.goodsStorage.push({ colorIndex, count: 1 });
    return true;
  }
  return false;
}

/** Shield 9 pays per tile and replaces Knowledge #3. */
export function getSellSilver(player: CobPlayerState, tileCount: number): number {
  if (hasShield(player, 9)) return tileCount;
  return hasKnowledge(player, 3) ? 2 : 1;
}

function executeSellGoodsColor(
  state: CobGameState,
  player: CobPlayerState,
  colorIndex: GoodsColor
): boolean {
  const idx = player.goodsStorage.findIndex((s) => s.colorIndex === colorIndex);
  if (idx === -1) return false;
  const slot = player.goodsStorage[idx];
  if (slot.count <= 0) return false;

  player.goodsStorage.splice(idx, 1);
  player.soldGoodsByColor[colorIndex] =
    (player.soldGoodsByColor[colorIndex] ?? 0) + slot.count;

  const vpPerTile = state.players.length;
  const vpGain = slot.count * vpPerTile;
  const silverGain = getSellSilver(player, slot.count);
  const workerGain = hasKnowledge(player, 4) ? 1 : 0;

  player.silverlings += silverGain;
  gainWorkers(state, player, workerGain);

  const what = goodsWord(colorIndex, slot.count);
  award(
    state,
    player,
    'goods',
    vpGain,
    `${player.name} sold ${what} for ${vpGain} points${workerGain ? `, ${silverGain} silver and 1 worker` : ` and ${silverGain} silver`}.`,
    { did: 'sell', goods: colorIndex, why: `${what} sold, ${vpPerTile} points each` }
  );
  return true;
}

/** Livestock on the same pasture, or on every pasture space with Shield 1 */
function getPastureTiles(player: CobPlayerState, hex: EstateHexDef): HexTile[] {
  const everywhere = hasShield(player, 1);
  return getEstateMap(player.estateId)
    .hexes.filter((h) => (everywhere ? h.category === 'animal' : h.regionId === hex.regionId))
    .flatMap((h) => {
      const placed = player.estateTiles[h.id];
      return placed?.category === 'animal' ? [placed] : [];
    });
}

function scoreLivestock(
  state: CobGameState,
  player: CobPlayerState,
  hex: EstateHexDef,
  animalType: AnimalType
): void {
  const tiles = getPastureTiles(player, hex);
  const perTile = hasKnowledge(player, 7) ? 1 : 0;
  const worth = (type: AnimalType) =>
    tiles
      .filter((t) => t.animalType === type)
      .reduce((sum, t) => sum + (t.animalCount ?? 0) + perTile, 0);

  // Geese in the pasture always score with whatever livestock is placed
  const geeseVp = worth('goose');
  const total = animalType === 'goose' ? geeseVp : worth(animalType) + geeseVp;
  const scored = [...new Set([animalType, 'goose' as const])].flatMap((type) => {
    const animals = tiles.reduce((sum, t) => sum + (t.animalType === type ? t.animalCount ?? 0 : 0), 0);
    return animals ? [{ animals, words: `${animals} ${ANIMAL_META[type].name.toLowerCase()}` }] : [];
  });
  const extra = total - scored.reduce((sum, s) => sum + s.animals, 0);
  const why = `${scored.map((s) => s.words).join(' and ')} in ${hasShield(player, 1) ? 'your pastures' : 'this pasture'}`;
  award(
    state,
    player,
    'animals',
    total,
    `${player.name} got ${total} points for ${scored.map((s) => s.words).join(' and ')} in ${hasShield(player, 1) ? 'all pastures' : 'one pasture'}${
      extra ? `, ${extra} of them with Animal Husbandry` : ''
    }.`,
    { why: extra ? `${why}, and ${extra} for Animal Husbandry` : why }
  );

  if (animalType === 'goose') {
    const options = [...new Set(tiles.flatMap((t) => (t.animalType && t.animalType !== 'goose' ? [t.animalType] : [])))]
      .map((type) => ({ animalType: type, vp: worth(type) }));
    if (options.length > 0) queuePending(state, { type: 'geese_choose', playerId: player.id, options });
  }
}

const BUILDING_TAKES: Record<'workshop' | 'church' | 'market', { categories: TileCategory[]; none: string }> = {
  workshop: { categories: ['building'], none: 'no building in the depots' },
  church: { categories: ['mine', 'knowledge', 'castle'], none: 'no castle, mine or yellow tile in the depots' },
  market: { categories: ['ship', 'animal'], none: 'no ship or animal tile in the depots' },
};

/** The Goods a Ship could take from a depot. Kinds that are stored already always fit, new kinds need one of the 3 places. */
export function getShipLoad(player: CobPlayerState, goods: GoodsTile[]): { fits: GoodsColor[]; newKinds: GoodsColor[]; room: number } {
  const kinds = [...new Set(goods.map((g) => g.colorIndex))];
  const isStored = (c: GoodsColor) => player.goodsStorage.some((s) => s.colorIndex === c);
  const newKinds = kinds.filter((c) => !isStored(c));
  const room = Math.max(0, 3 - player.goodsStorage.length);
  return { fits: room ? kinds : kinds.filter(isStored), newKinds, room };
}

/** Why the bonus of a tile that has just been placed is lost: "no goods to sell". Null if it is not. */
export function findLostBonus(state: CobGameState, player: CobPlayerState, category: TileKind, building?: BuildingType): string | null {
  if (category === 'ship') {
    const loads = DEPOTS.map((n) => getShipLoad(player, state.depots[n].goods));
    if (loads.some((l) => l.fits.length > 0)) return null;
    return loads.some((l) => l.newKinds.length > 0) ? 'no room for new kinds of goods' : 'no goods in the depots';
  }
  switch (building) {
    case 'warehouse':
      return player.goodsStorage.length > 0 ? null : 'no goods to sell';
    case 'workshop':
    case 'church':
    case 'market':
      return hasAnyDepotTileOf(state, BUILDING_TAKES[building].categories) ? null : BUILDING_TAKES[building].none;
    case 'city_hall':
      return player.storage.some((t) => t && getLegalPlacementHexes(player, t).length > 0) ? null : 'no other stored tile fits anywhere';
    default:
      return null;
  }
}

/** The same question before the tile is placed, so that nobody gives a bonus away without knowing. */
export function getLostBonus(state: CobGameState, playerId: string, storageIndex: number, hexId: string): string | null {
  const player = getPlayer(state, playerId);
  const tile = player.storage[storageIndex];
  if (!tile) return null;
  const after = {
    ...player,
    storage: player.storage.map((t, i) => (i === storageIndex ? null : t)),
    estateTiles: { ...player.estateTiles, [hexId]: tile },
  };
  const lost = findLostBonus(state, after, tile.category, tile.buildingType);
  if (!lost) return null;
  return tile.category === 'ship' ? `The ship brings you nothing now: ${lost}.` : `You get nothing from the ${describeTile(tile)} now: ${lost}.`;
}

/** Runs a building's printed effect. The Crane calls this for a building that was not placed. */
function triggerBuildingEffect(
  state: CobGameState,
  player: CobPlayerState,
  buildingType: BuildingType
): void {
  const lost = findLostBonus(state, player, 'building', buildingType);
  if (lost) {
    addLog(state, 'bonus', `${player.name} got nothing from the ${BUILDING_META[buildingType].name}: ${lost}.`, { by: player.id, auto: true });
    return;
  }
  switch (buildingType) {
    case 'boarding_house':
      gainWorkers(state, player, 4);
      addLog(state, 'bonus', `${player.name} got 4 workers from the Boarding House.`, { by: player.id });
      break;
    case 'bank':
      player.silverlings += 2;
      addLog(state, 'bonus', `${player.name} got 2 silver from the Bank.`, { by: player.id });
      break;
    case 'watchtower':
      award(state, player, 'watchtowers', 4, `${player.name} got 4 points for the Watchtower.`, { why: 'Watchtower' });
      break;
    case 'warehouse':
      queuePending(state, { type: 'building_warehouse_sell', playerId: player.id });
      break;
    case 'workshop':
    case 'church':
    case 'market':
      queuePending(state, {
        type: 'building_take_tile',
        playerId: player.id,
        buildingType,
        allowedCategories: BUILDING_TAKES[buildingType].categories,
      });
      break;
    case 'city_hall':
      queuePending(state, { type: 'building_city_hall_place', playerId: player.id });
      break;
    case 'white_castle':
      queuePending(state, { type: 'white_die_action', playerId: player.id });
      break;
    case 'crane':
      queuePending(state, { type: 'crane_choose', playerId: player.id });
      break;
  }
}

function placeTileAndTriggerEffects(
  state: CobGameState,
  player: CobPlayerState,
  tile: HexTile,
  hexId: string,
  workersPaid = 0
): void {
  const estate = getEstateMap(player.estateId);
  const hex = estate.hexes.find((h) => h.id === hexId);
  if (!hex) return;

  player.estateTiles[hexId] = tile;
  addLog(state, 'action', `${player.name} placed ${tileWords(tile)}${workersPaid ? ` for ${count(workersPaid, 'worker')}` : ''}.`, {
    by: player.id, did: 'place', tile,
  });

  // 1. Tile-specific immediate effect
  if (tile.category === 'animal' && tile.animalType && tile.animalCount) {
    scoreLivestock(state, player, hex, tile.animalType);
  } else if (tile.category === 'ship') {
    const maxStack = Math.max(0, ...state.players.map((p) => p.shipStackOrder));
    player.shipTrackPos += 1;
    player.shipStackOrder = maxStack + 1;
    const lost = findLostBonus(state, player, 'ship');
    if (lost) {
      addLog(state, 'bonus', `${player.name} got no goods with the ship: ${lost}.`, { by: player.id, auto: true });
    } else {
      queuePending(state, {
        type: 'ship_choose_depot',
        playerId: player.id,
        canTakeAdjacent: hasKnowledge(player, 5),
      });
      if (hasShield(player, 5)) queuePending(state, { type: 'ship_choose_color', playerId: player.id });
    }
  } else if (tile.category === 'castle') {
    addLog(state, 'bonus', `${player.name} got one extra action from the castle.`, { by: player.id });
    queuePending(state, {
      type: 'castle_free_action',
      playerId: player.id,
    });
  } else if (tile.category === 'building' && tile.buildingType) {
    triggerBuildingEffect(state, player, tile.buildingType);
  }

  syncCopiedKnowledge(state);
  checkBorderPosts(state, player);

  // 2. Check Region Completion
  if (!player.completedRegions.includes(hex.regionId)) {
    const regionHexes = estate.hexes.filter((h) => h.regionId === hex.regionId);
    const allFilled = regionHexes.every((h) => Boolean(player.estateTiles[h.id]));
    if (allFilled) {
      player.completedRegions.push(hex.regionId);
      const hasInn = regionHexes.some((h) => player.estateTiles[h.id]?.category === 'inn');
      const size = Math.min(8, regionHexes.length + (hasInn ? 1 : 0));
      const sizeVp = getRegionSizeVp(size);
      const phaseVp = PHASE_COMPLETION_BONUS[getPhaseLetter(state)];
      const area = AREA_WORDS[hex.category].one;
      const letter = getPhaseLetter(state);
      const spaces = `${count(regionHexes.length, 'space')}${hasInn ? ' and an inn' : ''}`;
      award(
        state,
        player,
        'areas',
        sizeVp + phaseVp,
        `${player.name} filled a ${area}: ${count(sizeVp, 'point')} for ${spaces} and ${phaseVp} for phase ${letter}.`,
        { why: `Full ${area}: ${sizeVp} for ${spaces}, ${phaseVp} for phase ${letter}` }
      );
    }
  }

  // 3. Check All-of-Color Completion Bonus Tile
  const allColorHexes = estate.hexes.filter((h) => h.category === hex.category);
  const allColorFilled = allColorHexes.every((h) => Boolean(player.estateTiles[h.id]));
  const alreadyClaimedColor = player.claimedBonusTiles.some(
    (b) => b.category === hex.category
  );
  if (allColorFilled && !alreadyClaimedColor) {
    const avail = state.bonusTilesAvailable[hex.category];
    const size = avail.large ? 'large' : avail.small ? 'small' : null;
    if (size) {
      avail[size] = false;
      const vp = getColorBonusVp(state.players.length, size) * (hasShield(player, 7) ? 2 : 1);
      player.claimedBonusTiles.push({ category: hex.category, size, vp });
      const { all } = AREA_WORDS[hex.category];
      const place = size === 'large' ? 'first' : 'second';
      award(state, player, 'colors', vp, `${player.name} was the ${place} to fill all ${all}: ${vp} points.`, {
        why: `The ${place} to fill all ${all}`,
      });
    }
  }
}

/** Every placed tile connects to the starting Castle, so a post counts once a tile touches it. */
function checkBorderPosts(state: CobGameState, player: CobPlayerState): void {
  const posts = getEstateMap(player.estateId).borderPosts;
  if (!posts) return;
  const before = player.borderPostsConnected ?? 0;
  const now = posts.filter((p) => p.hexIds.some((id) => player.estateTiles[id])).length;
  player.borderPostsConnected = now;
  if (now <= before || now < 2) return;

  const phaseVp = PHASE_COMPLETION_BONUS[getPhaseLetter(state)];
  let bonus = 0;
  const avail = state.borderBonusAvailable ?? { large: true, small: true };
  if (now === 3 && (avail.large || avail.small)) {
    const size = avail.large ? 'large' : 'small';
    avail[size] = false;
    state.borderBonusAvailable = avail;
    bonus = getColorBonusVp(state.players.length, size);
  }
  const parts = `${phaseVp} for phase ${getPhaseLetter(state)}`;
  award(
    state,
    player,
    'areas',
    phaseVp + bonus,
    `${player.name} connected ${now} border posts: ${phaseVp} points for phase ${getPhaseLetter(state)}${bonus ? ` and ${bonus} for all three` : ''}.`,
    { why: `${now} border posts connected: ${parts}${bonus ? `, ${bonus} for all three` : ''}` }
  );
}

function hasAnyDepotTileOf(state: CobGameState, cats: TileKind[]): boolean {
  return DEPOTS.some((n) =>
    state.depots[n].tiles.some((t) => cats.includes(t.category))
  );
}

// === MAIN PLAYER ACTIONS ===
/** 'castle_free' = any value, 'white_die' = White Castle bonus, otherwise one of the player's dice */
interface DieSource {
  /** undefined = wildcard */
  value: number | undefined;
  bonus: boolean;
}

function getDieSource(state: CobGameState, playerId: string, dieId: string): DieSource | null {
  if (state.gameOver) return null;
  if (dieId === 'castle_free' || dieId === 'white_die') {
    const type = dieId === 'castle_free' ? 'castle_free_action' : 'white_die_action';
    if (state.pending?.type !== type || state.pending.playerId !== playerId) return null;
    return { value: dieId === 'castle_free' ? undefined : state.whiteDie, bonus: true };
  }
  if (state.pending || getActivePlayer(state).id !== playerId) return null;
  const die = getPlayer(state, playerId).dice.find((d) => d.id === dieId && !d.used);
  return die ? { value: die.value, bonus: false } : null;
}

/** Spends the die (or closes the bonus prompt) and the Workers it needed. */
function spendDieSource(
  next: CobGameState,
  player: CobPlayerState,
  dieId: string,
  source: DieSource,
  workersCost: number
): void {
  player.workers -= workersCost;
  if (source.bonus) advancePending(next);
  else player.dice.find((d) => d.id === dieId)!.used = true;
}

function sourceWorkers(
  player: CobPlayerState,
  source: DieSource,
  target: number,
  context: 'depot' | 'sell'
): number {
  return source.value === undefined ? 0 : getWorkersNeededForDie(player, source.value, target, context);
}

export function useDieTakeTile(
  state: CobGameState,
  playerId: string,
  dieId: string,
  depotNumber: 1 | 2 | 3 | 4 | 5 | 6,
  tileId: string
): CobGameState {
  const source = getDieSource(state, playerId, dieId);
  if (!source) return state;

  const next = clone(state);
  const player = getPlayer(next, playerId);
  const depot = next.depots[depotNumber];
  const tileIdx = depot.tiles.findIndex((t) => t.id === tileId);
  if (tileIdx === -1) return state;
  const workersCost = sourceWorkers(player, source, depotNumber, 'depot');
  if (player.workers < workersCost) return state;

  spendDieSource(next, player, dieId, source, workersCost);
  const [tile] = depot.tiles.splice(tileIdx, 1);
  addTileToStorageOrPrompt(
    next,
    player,
    tile,
    `from depot ${depotNumber}${workersCost > 0 ? ` for ${count(workersCost, 'worker')}` : ''}`
  );
  return next;
}

export function useDiePlaceTile(
  state: CobGameState,
  playerId: string,
  dieId: string,
  storageIndex: number,
  hexId: string
): CobGameState {
  const source = getDieSource(state, playerId, dieId);
  if (!source) return state;

  const next = clone(state);
  const player = getPlayer(next, playerId);
  const tile = player.storage[storageIndex];
  if (!tile) return state;
  const match = getLegalPlacementHexes(player, tile, source.value).find((m) => m.hex.id === hexId);
  if (!match) return state;

  spendDieSource(next, player, dieId, source, match.workersNeeded);
  clearStorageSlot(player, storageIndex);
  placeTileAndTriggerEffects(next, player, tile, hexId, match.workersNeeded);
  return next;
}

export function useDieSellGoods(
  state: CobGameState,
  playerId: string,
  dieId: string,
  colorIndex: GoodsColor
): CobGameState {
  const source = getDieSource(state, playerId, dieId);
  if (!source) return state;

  const next = clone(state);
  const player = getPlayer(next, playerId);
  if (!player.goodsStorage.some((s) => s.colorIndex === colorIndex)) return state;
  const workersCost = sourceWorkers(player, source, colorIndex, 'sell');
  if (player.workers < workersCost) return state;

  spendDieSource(next, player, dieId, source, workersCost);
  executeSellGoodsColor(next, player, colorIndex);
  return next;
}

export function useDieTakeWorkers(
  state: CobGameState,
  playerId: string,
  dieId: string
): CobGameState {
  const source = getDieSource(state, playerId, dieId);
  if (!source) return state;

  const next = clone(state);
  const player = getPlayer(next, playerId);
  spendDieSource(next, player, dieId, source, 0);

  const wGain = hasKnowledge(player, 14) ? 4 : 2;
  const sGain = hasKnowledge(player, 13) ? 1 : 0;
  player.silverlings += sGain;
  addLog(
    next,
    'action',
    `${player.name} took ${wGain} workers${sGain ? ' and 1 silver' : ''}.`,
    { by: player.id }
  );
  gainWorkers(next, player, wGain);
  return next;
}

/** Storage slots 1-3 stay in place when emptied; slots added by Shield 4 disappear. */
function clearStorageSlot(player: CobPlayerState, index: number): void {
  if (index >= 3) player.storage.splice(index, 1);
  else player.storage[index] = null;
}

// === EXPANSION ACTIONS ===
export function canBuyWorkers(state: CobGameState, playerId: string): boolean {
  if (state.gameOver || state.phaseEnding || getActivePlayer(state).id !== playerId) return false;
  if (state.pending && (state.pending.playerId !== playerId || state.pending.type !== 'white_die_action')) {
    return false;
  }
  const player = getPlayer(state, playerId);
  return hasKnowledge(player, 28) && player.silverlings >= 1;
}

/** Knowledge #28: 1 Silverling buys 2 Workers, as often as you like on your turn. */
export function buyWorkers(state: CobGameState, playerId: string): CobGameState {
  if (!canBuyWorkers(state, playerId)) return state;
  const next = clone(state);
  const player = getPlayer(next, playerId);
  player.silverlings -= 1;
  addLog(next, 'action', `${player.name} bought 2 workers for 1 silver.`, { by: player.id });
  gainWorkers(next, player, 2);
  return next;
}

/** Workers needed to turn both dice into `depotNumber`, or null when a Shield cannot be taken now. */
export function getShieldWorkerCost(
  state: CobGameState,
  playerId: string,
  depotNumber: 1 | 2 | 3 | 4 | 5 | 6
): number | null {
  if (state.gameOver || state.pending || getActivePlayer(state).id !== playerId) return null;
  if (!state.depots[depotNumber].shields?.length) return null;
  const player = getPlayer(state, playerId);
  if (player.dice.length !== 2 || player.dice.some((d) => d.used)) return null;
  const step = hasKnowledge(player, 8) ? 2 : 1;
  return player.dice.reduce(
    (sum, d) => sum + Math.ceil(circularDieDistance(d.value, depotNumber) / step),
    0
  );
}

export function takeShield(
  state: CobGameState,
  playerId: string,
  depotNumber: 1 | 2 | 3 | 4 | 5 | 6,
  shieldId: string,
  castleHexId: string
): CobGameState {
  const cost = getShieldWorkerCost(state, playerId, depotNumber);
  if (cost === null) return state;
  const next = clone(state);
  const player = getPlayer(next, playerId);
  if (player.workers < cost || player.estateTiles[castleHexId]?.category !== 'castle') return state;
  const supply = next.depots[depotNumber].shields!;
  const idx = supply.findIndex((s) => s.id === shieldId);
  if (idx === -1) return state;

  player.workers -= cost;
  player.dice.forEach((d) => {
    d.used = true;
  });
  const [shield] = supply.splice(idx, 1);
  const replaced = player.shields?.[castleHexId];
  if (replaced?.kind === 6) player.shieldCopyPlayerId = null;
  player.shields = { ...player.shields, [castleHexId]: shield };
  addLog(
    next,
    'action',
    `${player.name} used both dice${cost ? ` and ${count(cost, 'worker')}` : ''} to take the ${SHIELD_META[shield.kind].name} shield from depot ${depotNumber}${
      replaced ? `, in place of ${SHIELD_META[replaced.kind].name}` : ''
    }.`,
    { by: player.id }
  );
  syncCopiedKnowledge(next);
  if (shield.kind === 6) queuePending(next, { type: 'shield_choose_player', playerId });
  queueStorageTrim(next, player);
  return next;
}

function queueStorageTrim(state: CobGameState, player: CobPlayerState): void {
  if (!hasShield(player, 4) && player.storage.length > 3) {
    queuePending(state, { type: 'storage_trim', playerId: player.id }, true);
  }
}

/** Shield 6: pick the player whose Knowledge tiles you share, or keep the choice for later. */
export function chooseShieldPlayer(
  state: CobGameState,
  playerId: string,
  targetId: string | 'later'
): CobGameState {
  const prompted = state.pending?.type === 'shield_choose_player' && state.pending.playerId === playerId;
  if (!prompted && (state.gameOver || state.pending || getActivePlayer(state).id !== playerId)) return state;
  const current = getPlayer(state, playerId);
  if (!hasShield(current, 6) || current.shieldCopyPlayerId) return state;
  if (targetId === 'later' && !prompted) return state;
  if (targetId === playerId) return state;
  const target = state.players.find((p) => p.id === targetId);
  if (targetId !== 'later' && !target) return state;

  const next = clone(state);
  if (prompted) advancePending(next);
  if (target) {
    const player = getPlayer(next, playerId);
    player.shieldCopyPlayerId = target.id;
    addLog(next, 'bonus', `${player.name} got a share in the yellow tiles of ${target.name}.`, { by: player.id });
    syncCopiedKnowledge(next);
  }
  return next;
}

export function resolveShieldTribute(
  state: CobGameState,
  playerId: string,
  keepHexIds: string[],
  workersPaid: number,
  customRng?: () => number
): CobGameState {
  if (state.pending?.type !== 'shield_tribute' || state.pending.playerId !== playerId) return state;
  const next = clone(state);
  const player = getPlayer(next, playerId);
  const held = player.shields ?? {};
  const keep = [...new Set(keepHexIds)].filter((id) => held[id]);
  const mayUseWorkers = keep.some((id) => held[id].kind === 3);
  const silver = keep.length - workersPaid;
  if (
    !Number.isInteger(workersPaid) ||
    workersPaid < 0 ||
    silver < 0 ||
    (workersPaid > 0 && !mayUseWorkers) ||
    player.workers < workersPaid ||
    player.silverlings < silver
  ) {
    return state;
  }

  const lost = Object.keys(held).filter((id) => !keep.includes(id));
  if (lost.some((id) => held[id].kind === 6)) player.shieldCopyPlayerId = null;
  player.workers -= workersPaid;
  player.silverlings -= silver;
  player.shields = Object.fromEntries(keep.map((id) => [id, held[id]]));
  const paid = [silver ? `${silver} silver` : '', workersPaid ? count(workersPaid, 'worker') : ''].filter(Boolean);
  const done = [
    keep.length ? `paid ${listNames(paid)} to keep ${count(keep.length, 'shield')}` : '',
    lost.length ? `gave up the ${lost.length === 1 ? 'shield' : 'shields'} ${listNames(lost.map((id) => SHIELD_META[held[id].kind].name))}` : '',
  ].filter(Boolean);
  addLog(next, 'action', `${player.name} ${done.join(' and ')}.`, { by: player.id });
  syncCopiedKnowledge(next);
  advancePending(next);
  queueStorageTrim(next, player);
  finishTributeIfDone(next, customRng);
  return next;
}

export function resolveStorageTrim(
  state: CobGameState,
  playerId: string,
  storageIndex: number,
  customRng?: () => number
): CobGameState {
  if (state.pending?.type !== 'storage_trim' || state.pending.playerId !== playerId) return state;
  const tile = getPlayer(state, playerId).storage[storageIndex];
  if (!tile) return state;
  const next = clone(state);
  const player = getPlayer(next, playerId);
  player.storage.splice(storageIndex, 1);
  addLog(next, 'action', `${player.name} gave up ${tileWords(tile)}.`, { by: player.id });
  if (player.storage.length <= 3) {
    advancePending(next);
    finishTributeIfDone(next, customRng);
  }
  return next;
}

export function resolveCrane(
  state: CobGameState,
  playerId: string,
  buildingType: BuildingType | 'skip'
): CobGameState {
  if (state.pending?.type !== 'crane_choose' || state.pending.playerId !== playerId) return state;
  if (buildingType !== 'skip' && !getCraneOptions(state).includes(buildingType)) return state;
  const next = clone(state);
  advancePending(next);
  if (buildingType !== 'skip') {
    const player = getPlayer(next, playerId);
    addLog(next, 'bonus', `${player.name} used the Crane as a ${BUILDING_META[buildingType].name}.`, { by: player.id });
    triggerBuildingEffect(next, player, buildingType);
  }
  return next;
}

export function getCraneOptions(state: CobGameState): BuildingType[] {
  return state.expansions?.whiteCastles ? [...ALL_BUILDINGS, 'white_castle'] : ALL_BUILDINGS;
}

export function resolveGeese(
  state: CobGameState,
  playerId: string,
  animalType: AnimalType
): CobGameState {
  if (state.pending?.type !== 'geese_choose' || state.pending.playerId !== playerId) return state;
  const option = state.pending.options.find((o) => o.animalType === animalType);
  if (!option) return state;
  const next = clone(state);
  const player = getPlayer(next, playerId);
  const kind = ANIMAL_META[animalType].name.toLowerCase();
  award(next, player, 'animals', option.vp, `${player.name} got ${option.vp} points for the ${kind} once more, thanks to the geese.`, {
    why: `The ${kind} once more, thanks to the geese`,
  });
  advancePending(next);
  return next;
}

/** Shield 5: take every Goods tile of one type from all six Depots. */
export function resolveShipChooseColor(
  state: CobGameState,
  playerId: string,
  colorIndex: GoodsColor | 'skip'
): CobGameState {
  if (state.pending?.type !== 'ship_choose_color' || state.pending.playerId !== playerId) return state;
  const next = clone(state);
  const player = getPlayer(next, playerId);
  if (colorIndex !== 'skip') {
    let taken = 0;
    if (!canStoreGoodsColor(player, colorIndex)) return state;
    for (const n of DEPOTS) {
      const depot = next.depots[n];
      const matching = depot.goods.filter((g) => g.colorIndex === colorIndex).length;
      for (let i = 0; i < matching; i++) addGoodsToPlayer(player, colorIndex);
      depot.goods = depot.goods.filter((g) => g.colorIndex !== colorIndex);
      taken += matching;
    }
    if (taken === 0) return state;
    addLog(next, 'bonus', `${player.name} took ${goodsWord(colorIndex, taken)} from all depots with the Goods Fleet shield.`, {
      by: player.id, goods: colorIndex,
    });
  }
  advancePending(next);
  return next;
}

export function chooseStartCastle(state: CobGameState, playerId: string, hexId: string): CobGameState {
  if (state.pending?.type !== 'choose_start_castle' || state.pending.playerId !== playerId) return state;
  const next = clone(state);
  const player = getPlayer(next, playerId);
  const estate = getEstateMap(player.estateId);
  const hex = estate.hexes.find((h) => h.id === hexId);
  if (hex?.category !== 'castle') return state;
  player.estateTiles[hexId] = { id: `start_castle_${playerId}`, category: 'castle' };
  if (estate.hexes.filter((h) => h.regionId === hex.regionId).length === 1) {
    player.completedRegions.push(hex.regionId);
  }
  player.borderPostsConnected = 0;
  addLog(next, 'action', `${player.name} placed the first castle.`, { by: player.id });
  advancePending(next);
  return next;
}

export function buyBlackMarketTile(
  state: CobGameState,
  playerId: string,
  source: 'black' | 'inn' | 1 | 2 | 3 | 4 | 5 | 6,
  tileId: string
): CobGameState {
  if (state.gameOver || state.pending) return state;
  if (getActivePlayer(state).id !== playerId) return state;

  const next = clone(state);
  const player = getPlayer(next, playerId);
  if (player.boughtBlackMarketThisTurn || player.silverlings < 2) return state;

  if (source !== 'black' && source !== 'inn' && !hasKnowledge(player, 6)) return state;

  const list =
    source === 'black'
      ? next.blackDepot
      : source === 'inn'
      ? next.innStack ?? []
      : next.depots[source].tiles;
  const idx = list.findIndex((t) => t.id === tileId);
  if (idx === -1) return state;

  player.silverlings -= 2;
  player.boughtBlackMarketThisTurn = true;
  const [tile] = list.splice(idx, 1);

  addTileToStorageOrPrompt(
    next,
    player,
    tile,
    `from ${typeof source === 'number' ? `depot ${source}` : 'the Black Market'} for 2 silver`
  );
  return next;
}

// === PENDING BONUS RESOLVERS ===
export function resolveStorageReplace(
  state: CobGameState,
  playerId: string,
  slotIndex: number | 'discard_new'
): CobGameState {
  if (state.pending?.type !== 'storage_replace' || state.pending.playerId !== playerId) {
    return state;
  }
  const next = clone(state);
  const pending = next.pending!;
  if (pending.type !== 'storage_replace') return state;
  const player = getPlayer(next, playerId);

  if (slotIndex === 'discard_new') {
    addLog(next, 'action', `${player.name} had no room for ${tileWords(pending.incomingTile)} and gave it up.`, { by: player.id });
  } else if (slotIndex >= 0 && slotIndex < 3) {
    const old = player.storage[slotIndex];
    player.storage[slotIndex] = pending.incomingTile;
    addLog(
      next,
      'action',
      `${player.name} took ${tileWords(pending.incomingTile)} ${pending.sourceLabel}${old ? ` and gave up ${tileWords(old)}` : ''}.`,
      { by: player.id, did: 'take', tile: pending.incomingTile }
    );
  } else {
    return state;
  }

  advancePending(next);
  return next;
}

/** "2 wine and 1 honey" */
function goodsList(goods: GoodsTile[]): string {
  const kinds = [...new Set(goods.map((g) => g.colorIndex))];
  return listNames(kinds.map((c) => goodsWord(c, goods.filter((g) => g.colorIndex === c).length)));
}

/** `keep` names the new kinds to take when the depot has more of them than there is room for. The rest stays there. */
export function resolveShipChooseDepot(
  state: CobGameState,
  playerId: string,
  depotNumber: 1 | 2 | 3 | 4 | 5 | 6 | 'done',
  keep: GoodsColor[] = []
): CobGameState {
  if (state.pending?.type !== 'ship_choose_depot' || state.pending.playerId !== playerId) {
    return state;
  }
  const next = clone(state);
  const pending = next.pending!;
  if (pending.type !== 'ship_choose_depot') return state;
  const player = getPlayer(next, playerId);

  if (depotNumber === 'done') {
    advancePending(next);
    return next;
  }

  if (pending.firstDepotChosen !== undefined) {
    const dist = circularDieDistance(pending.firstDepotChosen, depotNumber);
    if (dist !== 1) return state;
  }

  const depot = next.depots[depotNumber];
  const { fits, newKinds, room } = getShipLoad(player, depot.goods);
  if (fits.length === 0) return state;
  // Official rule: take all goods that fit into your 3 color slots; any goods that don't fit stay on the depot!
  const mustChoose = room > 0 && newKinds.length > room;
  if (mustChoose && (new Set(keep).size !== room || keep.some((c) => !newKinds.includes(c)))) return state;
  const left = mustChoose ? newKinds.filter((c) => !keep.includes(c)) : room > 0 ? [] : newKinds;
  const taken = depot.goods.filter((g) => !left.includes(g.colorIndex));
  depot.goods = depot.goods.filter((g) => left.includes(g.colorIndex));
  for (const g of taken) addGoodsToPlayer(player, g.colorIndex);
  addLog(
    next,
    'bonus',
    `${player.name} took ${goodsList(taken)} from depot ${depotNumber} with the ship${
      depot.goods.length ? ` and had no room for ${goodsList(depot.goods)}` : ''
    }.`,
    { by: player.id, goods: taken[0].colorIndex, depot: depotNumber }
  );

  if (pending.canTakeAdjacent && pending.firstDepotChosen === undefined) {
    const adjNums = DEPOTS.filter(
      (n) =>
        circularDieDistance(depotNumber, n) === 1 &&
        next.depots[n].goods.some((g) => canStoreGoodsColor(player, g.colorIndex))
    );
    if (adjNums.length > 0) {
      pending.firstDepotChosen = depotNumber;
      return next;
    }
  }

  advancePending(next);
  return next;
}

export function resolveBuildingTakeTile(
  state: CobGameState,
  playerId: string,
  depotNumber: 1 | 2 | 3 | 4 | 5 | 6 | 'skip',
  tileId?: string
): CobGameState {
  if (state.pending?.type !== 'building_take_tile' || state.pending.playerId !== playerId) {
    return state;
  }
  const next = clone(state);
  const pending = next.pending!;
  if (pending.type !== 'building_take_tile') return state;

  if (depotNumber === 'skip') {
    advancePending(next);
    return next;
  }

  const depot = next.depots[depotNumber];
  const idx = depot.tiles.findIndex(
    (t) => t.id === tileId && pending.allowedCategories.includes(t.category)
  );
  if (idx === -1) return state;

  const player = getPlayer(next, playerId);
  const [tile] = depot.tiles.splice(idx, 1);
  advancePending(next);
  addTileToStorageOrPrompt(
    next,
    player,
    tile,
    `from depot ${depotNumber} with the ${BUILDING_META[pending.buildingType].name}`
  );
  return next;
}

export function resolveCityHallPlace(
  state: CobGameState,
  playerId: string,
  storageIndex: number | 'skip',
  hexId?: string
): CobGameState {
  if (
    state.pending?.type !== 'building_city_hall_place' ||
    state.pending.playerId !== playerId
  ) {
    return state;
  }
  const next = clone(state);
  if (storageIndex === 'skip') {
    advancePending(next);
    return next;
  }
  const player = getPlayer(next, playerId);
  const tile = player.storage[storageIndex];
  if (!tile || !hexId) return state;

  const legal = getLegalPlacementHexes(player, tile);
  if (!legal.some((m) => m.hex.id === hexId)) return state;

  advancePending(next);
  clearStorageSlot(player, storageIndex);
  placeTileAndTriggerEffects(next, player, tile, hexId);
  return next;
}

export function resolveWarehouseSell(
  state: CobGameState,
  playerId: string,
  colorIndex: GoodsColor | 'skip'
): CobGameState {
  if (
    state.pending?.type !== 'building_warehouse_sell' ||
    state.pending.playerId !== playerId
  ) {
    return state;
  }
  const next = clone(state);
  if (colorIndex !== 'skip') {
    const player = getPlayer(next, playerId);
    if (!executeSellGoodsColor(next, player, colorIndex)) return state;
  }
  advancePending(next);
  return next;
}

export function skipCastleFreeAction(state: CobGameState, playerId: string): CobGameState {
  const type = state.pending?.type;
  if (
    (type !== 'castle_free_action' && type !== 'white_die_action') ||
    state.pending?.playerId !== playerId
  ) {
    return state;
  }
  const next = clone(state);
  advancePending(next);
  return next;
}

// === TURN / ROUND / PHASE / ENDGAME PROGRESSION ===
export function canEndPlayerTurn(state: CobGameState, playerId: string): boolean {
  if (state.gameOver || state.pending) return false;
  if (getActivePlayer(state).id !== playerId) return false;
  const player = getPlayer(state, playerId);
  return player.dice.every((d) => d.used);
}

export function endPlayerTurn(
  state: CobGameState,
  playerId: string,
  customRng?: () => number
): CobGameState {
  if (!canEndPlayerTurn(state, playerId)) return state;
  const next = clone(state);
  const rng = customRng ?? (() => nextStateRandom(next));

  // Move to next player in current round
  if (next.currentTurnIndex + 1 < next.turnOrder.length) {
    next.currentTurnIndex += 1;
    return next;
  }

  // Round completed!
  if (next.roundInPhase < 5) {
    next.roundInPhase += 1;
    startNewRound(next, rng);
    return next;
  }

  // End of Phase (after Round 5): Shield tribute comes before the Mines pay out
  const payers = next.turnOrder.filter(
    (id) => Object.keys(getPlayer(next, id).shields ?? {}).length > 0
  );
  if (payers.length > 0) {
    next.phaseEnding = true;
    for (const id of payers) queuePending(next, { type: 'shield_tribute', playerId: id });
    return next;
  }
  completePhase(next, rng);
  return next;
}

function finishTributeIfDone(state: CobGameState, customRng?: () => number): void {
  if (!state.phaseEnding || state.pending) return;
  state.phaseEnding = false;
  completePhase(state, customRng ?? (() => nextStateRandom(state)));
}

function completePhase(next: CobGameState, rng: () => number): void {
  for (const p of next.players) {
    const mines = Object.values(p.estateTiles).filter((t) => t.category === 'mine').length;
    if (mines > 0) {
      const silver = mines * (hasShield(p, 8) ? 2 : 1);
      p.silverlings += silver;
      const bonusWorkers = hasKnowledge(p, 2) ? mines : 0;
      addLog(
        next,
        'bonus',
        `${p.name} got ${silver} silver${bonusWorkers ? ` and ${count(bonusWorkers, 'worker')}` : ''} from ${count(mines, 'mine')}.`,
        { by: p.id, auto: true }
      );
      gainWorkers(next, p, bonusWorkers);
    }
  }

  // Advance to next Phase or finish game
  if (next.phaseIndex + 1 < next.totalPhases) {
    next.phaseIndex += 1;
    next.roundInPhase = 1;
    restockPhaseDepots(next);
    addLog(
      next,
      'system',
      `Phase ${getPhaseLetter(next)} begins: new tiles in every depot. Filling an area now gives ${PHASE_COMPLETION_BONUS[getPhaseLetter(next)]} extra points.`
    );
    startNewRound(next, rng);
  } else {
    finishGame(next);
  }
}

export function computeFinalScoring(state: CobGameState): FinalScoreBreakdown[] {
  return state.players.map((p) => {
    const estate = getEstateMap(p.estateId);
    const placedTiles = Object.values(p.estateTiles);
    const emptyEstateHexes = Math.max(0, estate.hexes.length - placedTiles.length);

    const silverVp = p.silverlings;
    const workerVp = Math.floor(p.workers / 2);
    const unsoldGoodsVp = p.goodsStorage.reduce((sum, s) => sum + s.count, 0);

    let knowledgeVp = 0;
    const knowledgeDetails: string[] = [];

    // The Crane stands in for one building of choice; any building-scoring tile pays the same +4
    let craneFree = placedTiles.some((t) => t.buildingType === 'crane');
    for (const knowledgeId of new Set([...ownKnowledgeIds(p), ...(p.copiedKnowledge ?? [])])) {
      const km = KNOWLEDGE_TILES[knowledgeId];
      if (!km || km.kind !== 'endgame') continue;

      let pts = 0;
      if (km.id === 15) {
        const distinctSold = Object.values(p.soldGoodsByColor).filter((c) => c > 0).length;
        pts = distinctSold * 2;
      } else if (km.buildingTarget) {
        const count = placedTiles.filter(
          (x) => x.category === 'building' && x.buildingType === km.buildingTarget
        ).length;
        pts = (count + (craneFree ? 1 : 0)) * 4;
        craneFree = false;
      } else if (km.id === 24) {
        const species = new Set(
          placedTiles
            .filter((x) => x.category === 'animal' && x.animalType)
            .map((x) => x.animalType)
        );
        pts = species.size * 4;
      } else if (km.id === 25) {
        const totalSold = Object.values(p.soldGoodsByColor).reduce((a, b) => a + b, 0);
        pts = totalSold;
      } else if (km.id === 26) {
        pts = p.claimedBonusTiles.length * 3;
      }

      if (pts > 0) {
        knowledgeVp += pts;
        knowledgeDetails.push(`#${km.id} ${km.name}: +${pts}`);
      }
    }

    const shieldVp = Object.values(p.shields ?? {}).reduce(
      (sum, s) => sum + SHIELD_META[s.kind].endVp,
      0
    );

    return {
      playerId: p.id,
      name: p.name,
      color: p.color,
      inGameVp: p.vp,
      silverVp,
      workerVp,
      unsoldGoodsVp,
      knowledgeVp,
      knowledgeDetails,
      shieldVp,
      totalVp: p.vp + silverVp + workerVp + unsoldGoodsVp + knowledgeVp + shieldVp,
      emptyEstateHexes,
    };
  });
}

function finishGame(state: CobGameState): void {
  const scores = computeFinalScoring(state);
  scores.sort((a, b) => {
    if (b.totalVp !== a.totalVp) return b.totalVp - a.totalVp;
    if (b.emptyEstateHexes !== a.emptyEstateHexes) return b.emptyEstateHexes - a.emptyEstateHexes;
    return state.turnOrder.indexOf(b.playerId) - state.turnOrder.indexOf(a.playerId);
  });

  const best = scores[0];
  const bestTurnIdx = state.turnOrder.indexOf(best.playerId);
  const winners = scores
    .filter(
      (s) =>
        s.totalVp === best.totalVp &&
        s.emptyEstateHexes === best.emptyEstateHexes &&
        state.turnOrder.indexOf(s.playerId) === bestTurnIdx
    )
    .map((s) => s.playerId);

  state.gameOver = true;
  state.finalScores = scores;
  state.winnerIds = winners;
  addLog(state, 'system', `${best.name} ${best.name === 'You' ? 'win' : 'wins'} with ${best.totalVp} points.`);
}

/** What is placed now still counts, and nothing comes after it. */
export function isLastRound(state: CobGameState): boolean {
  return state.phaseIndex === state.totalPhases - 1 && state.roundInPhase === 5;
}

/** The computer decides next: it is its turn, or it has a bonus to use. */
export function isComputersMove(state: CobGameState): boolean {
  if (state.gameOver) return false;
  return (state.pending ? getPlayer(state, state.pending.playerId) : getActivePlayer(state)).isAi;
}

/** Hands a seat to the computer and back. `name`: somebody else plays it from now on. */
export function setStandIn(state: CobGameState, playerId: string, on: boolean, name?: string): CobGameState {
  const seat = state.players.find((p) => p.id === playerId);
  if (!seat || state.gameOver || (name === undefined && (on ? seat.isAi : !seat.standIn))) return state;
  const next = clone(state);
  const player = getPlayer(next, playerId);
  player.isAi = on;
  player.standIn = on || undefined;
  if (name === undefined) {
    addLog(next, 'system', on ? `The computer plays for ${player.name} now.` : `${player.name} took over again.`);
    return next;
  }
  const before = player.name;
  const others = next.players.filter((p) => p !== player).map((p) => p.name);
  player.name = distinctNames([...others, name.trim() || before]).at(-1)!;
  if (player.name !== before) addLog(next, 'system', `${player.name} plays for ${before} now.`);
  return next;
}

// === SMART TACTICAL AI BOT ===
function scoreCandidateTile(player: CobPlayerState, tile: HexTile, phaseIndex: number): number {
  let score = 4;
  if (tile.category === 'inn') {
    // Worth buying only to finish a region that is one space short
    const estate = getEstateMap(player.estateId);
    const finishes = getLegalPlacementHexes(player, tile).some(({ hex }) =>
      estate.hexes.every((h) => h.regionId !== hex.regionId || h.id === hex.id || player.estateTiles[h.id])
    );
    return finishes ? 13 : 2;
  }
  if (tile.category === 'castle') score = 14 - phaseIndex;
  else if (tile.category === 'mine') score = Math.max(3, 12 - phaseIndex * 2);
  else if (tile.category === 'ship') score = 9;
  else if (tile.category === 'animal') score = 6 + (tile.animalCount ?? 2) * 2;
  else if (tile.category === 'knowledge') score = tile.knowledgeId && tile.knowledgeId <= 14 ? 10 : 8;
  else if (tile.category === 'building') {
    if (tile.buildingType === 'watchtower') score = 11;
    else if (tile.buildingType === 'white_castle' || tile.buildingType === 'crane') score = 12;
    else if (tile.buildingType === 'city_hall') score = 12;
    else if (tile.buildingType === 'bank' || tile.buildingType === 'boarding_house') score = 10;
    else score = 9;
  }
  // Prefer tiles we can legally place soon!
  const legal = getLegalPlacementHexes(player, tile);
  if (legal.length > 0) score += 6;
  else score -= 4;
  return score;
}

function pickBestStoragePlacement(
  state: CobGameState,
  player: CobPlayerState
): { slotIndex: number; hexId: string } | null {
  const estate = getEstateMap(player.estateId);
  let best: { slotIndex: number; hexId: string; sc: number } | null = null;
  for (let i = 0; i < player.storage.length; i++) {
    const st = player.storage[i];
    if (!st) continue;
    const tileScore = scoreCandidateTile(player, st, state.phaseIndex);
    const legal = getLegalPlacementHexes(player, st);
    for (const { hex } of legal) {
      const regionHexes = estate.hexes.filter((h) => h.regionId === hex.regionId);
      const filledNow = regionHexes.filter((h) => Boolean(player.estateTiles[h.id])).length;
      const completesRegion = filledNow + 1 === regionHexes.length;
      const sc = tileScore + (completesRegion ? 14 : 0) + regionHexes.length * 0.5;
      if (!best || sc > best.sc) best = { slotIndex: i, hexId: hex.id, sc };
    }
  }
  return best ? { slotIndex: best.slotIndex, hexId: best.hexId } : null;
}

export function runCobAiStep(
  state: CobGameState,
  customRng?: () => number
): CobGameState {
  if (state.gameOver) return state;

  // 1. Resolve pending bonus if owned by an AI
  if (state.pending) {
    const p = getPlayer(state, state.pending.playerId);
    if (!p.isAi) return state;

    const pendingType = state.pending.type;
    if (pendingType === 'choose_start_castle') {
      const castles = getEstateMap(p.estateId).hexes.filter((h) => h.category === 'castle');
      // Start where the most neighbours are, so early tiles have somewhere to go
      const open = (h: EstateHexDef) =>
        getEstateMap(p.estateId).hexes.filter((o) => getNeighborKeys(h.q, h.r).includes(o.id)).length;
      castles.sort((a, b) => open(b) - open(a));
      return chooseStartCastle(state, p.id, castles[0].id);
    }
    if (pendingType === 'shield_tribute') {
      const entries = Object.entries(p.shields ?? {}).sort(
        ([, a], [, b]) => Number(b.kind === 3) - Number(a.kind === 3) || SHIELD_META[b.kind].endVp - SHIELD_META[a.kind].endVp
      );
      const workers = entries.some(([, s]) => s.kind === 3) ? p.workers : 0;
      const keep = entries.slice(0, p.silverlings + workers).map(([id]) => id);
      return resolveShieldTribute(state, p.id, keep, Math.min(workers, keep.length), customRng);
    }
    if (pendingType === 'storage_trim') {
      const worst = p.storage
        .map((t, i) => ({ i, sc: t ? scoreCandidateTile(p, t, state.phaseIndex) : Infinity }))
        .sort((a, b) => a.sc - b.sc)[0];
      return resolveStorageTrim(state, p.id, worst.i, customRng);
    }
    if (pendingType === 'shield_choose_player') {
      const richest = state.players
        .filter((o) => o.id !== p.id)
        .sort((a, b) => ownKnowledgeIds(b).length - ownKnowledgeIds(a).length)[0];
      return chooseShieldPlayer(state, p.id, richest.id);
    }
    if (state.pending.type === 'geese_choose') {
      const best = [...state.pending.options].sort((a, b) => b.vp - a.vp)[0];
      return resolveGeese(state, p.id, best.animalType);
    }
    if (pendingType === 'ship_choose_color') {
      const counts = DEPOTS
        .filter((c) => canStoreGoodsColor(p, c))
        .map((c) => ({
          c,
          n: DEPOTS.reduce(
            (sum, d) => sum + state.depots[d].goods.filter((g) => g.colorIndex === c).length,
            0
          ),
        }))
        .sort((a, b) => b.n - a.n);
      return resolveShipChooseColor(state, p.id, counts[0]?.n ? counts[0].c : 'skip');
    }
    if (pendingType === 'crane_choose') {
      const canPlace = p.storage.some((t) => t && getLegalPlacementHexes(p, t).length > 0);
      const hasRoom = p.storage.some((t) => t === null) || hasShield(p, 4);
      const pick: BuildingType = canPlace
        ? 'city_hall'
        : hasRoom && hasAnyDepotTileOf(state, ['castle', 'mine', 'knowledge'])
        ? 'church'
        : 'watchtower';
      return resolveCrane(state, p.id, pick);
    }
    if (pendingType === 'white_die_action') {
      const plans = planDieActions(state, p, 'white_die', state.whiteDie);
      return plans[0].exec();
    }
    if (state.pending.type === 'storage_replace') {
      const worth = (t: HexTile | null) => (t ? scoreCandidateTile(p, t, state.phaseIndex) : -Infinity);
      const worst = [0, 1, 2].sort((a, b) => worth(p.storage[a]) - worth(p.storage[b]))[0];
      return resolveStorageReplace(state, p.id, worth(state.pending.incomingTile) > worth(p.storage[worst]) ? worst : 'discard_new');
    }
    if (state.pending.type === 'ship_choose_depot') {
      const pending = state.pending;
      const loads = DEPOTS.flatMap((n) => {
        if (pending.firstDepotChosen !== undefined && circularDieDistance(pending.firstDepotChosen, n) !== 1) return [];
        const { goods } = state.depots[n];
        const { fits, newKinds, room } = getShipLoad(p, goods);
        const tilesOf = (c: GoodsColor) => goods.filter((g) => g.colorIndex === c).length;
        const keep = newKinds.length > room ? [...newKinds].sort((a, b) => tilesOf(b) - tilesOf(a)).slice(0, room) : newKinds;
        const taken = fits.filter((c) => !newKinds.includes(c) || keep.includes(c)).reduce((sum, c) => sum + tilesOf(c), 0);
        return taken ? [{ n, keep, taken }] : [];
      });
      if (loads.length === 0) return resolveShipChooseDepot(state, p.id, 'done');
      const best = loads.sort((a, b) => b.taken - a.taken)[0];
      return resolveShipChooseDepot(state, p.id, best.n, best.keep);
    }
    if (state.pending.type === 'building_warehouse_sell') {
      if (p.goodsStorage.length === 0) return resolveWarehouseSell(state, p.id, 'skip');
      const best = [...p.goodsStorage].sort((a, b) => b.count - a.count)[0];
      return resolveWarehouseSell(state, p.id, best.colorIndex);
    }
    if (state.pending.type === 'building_take_tile') {
      let bestChoice: { dep: 1 | 2 | 3 | 4 | 5 | 6; tileId: string; sc: number } | null = null;
      for (const n of DEPOTS) {
        for (const t of state.depots[n].tiles) {
          if (!state.pending.allowedCategories.includes(t.category)) continue;
          const sc = scoreCandidateTile(p, t, state.phaseIndex);
          if (!bestChoice || sc > bestChoice.sc) bestChoice = { dep: n, tileId: t.id, sc };
        }
      }
      if (bestChoice) {
        return resolveBuildingTakeTile(state, p.id, bestChoice.dep, bestChoice.tileId);
      }
      return resolveBuildingTakeTile(state, p.id, 'skip');
    }
    if (state.pending.type === 'building_city_hall_place') {
      const bestPlace = pickBestStoragePlacement(state, p);
      if (bestPlace) {
        return resolveCityHallPlace(state, p.id, bestPlace.slotIndex, bestPlace.hexId);
      }
      return resolveCityHallPlace(state, p.id, 'skip');
    }
    if (state.pending.type === 'castle_free_action') {
      // Try placing best stored tile first, else taking best depot tile, else selling largest goods stack, else workers
      const bestPlace = pickBestStoragePlacement(state, p);
      if (bestPlace) {
        return useDiePlaceTile(state, p.id, 'castle_free', bestPlace.slotIndex, bestPlace.hexId);
      }
      let bestTake: { dep: 1 | 2 | 3 | 4 | 5 | 6; tileId: string; sc: number } | null = null;
      for (const n of DEPOTS) {
        for (const t of state.depots[n].tiles) {
          const sc = scoreCandidateTile(p, t, state.phaseIndex);
          if (!bestTake || sc > bestTake.sc) bestTake = { dep: n, tileId: t.id, sc };
        }
      }
      if (bestTake) {
        return useDieTakeTile(state, p.id, 'castle_free', bestTake.dep, bestTake.tileId);
      }
      if (p.goodsStorage.length > 0) {
        const bestGood = [...p.goodsStorage].sort((a, b) => b.count - a.count)[0];
        return useDieSellGoods(state, p.id, 'castle_free', bestGood.colorIndex);
      }
      return useDieTakeWorkers(state, p.id, 'castle_free');
    }
  }

  // 2. Normal AI Turn
  const active = getActivePlayer(state);
  if (!active.isAi) return state;

  // Optional Black Market buy if >= 2 silverlings and has empty storage slot
  if (
    !active.boughtBlackMarketThisTurn &&
    active.silverlings >= 2 &&
    active.storage.some((s) => s === null) &&
    state.blackDepot.length + (state.innStack?.length ?? 0) > 0
  ) {
    let bestBlack: { tile: HexTile; sc: number } | null = null;
    const topInn = state.innStack?.[state.innStack.length - 1];
    for (const t of topInn ? [...state.blackDepot, topInn] : state.blackDepot) {
      const sc = scoreCandidateTile(active, t, state.phaseIndex);
      if (!bestBlack || sc > bestBlack.sc) bestBlack = { tile: t, sc };
    }
    if (bestBlack && bestBlack.sc >= 11) {
      return buyBlackMarketTile(
        state,
        active.id,
        bestBlack.tile.category === 'inn' ? 'inn' : 'black',
        bestBlack.tile.id
      );
    }
  }

  const unusedDie = active.dice.find((d) => !d.used);
  if (!unusedDie) {
    return endPlayerTurn(state, active.id, customRng);
  }

  // Shields: worth both dice when a Castle is free to hold one and the tribute is affordable
  const freeCastle = Object.entries(active.estateTiles).find(
    ([id, t]) => t.category === 'castle' && !active.shields?.[id]
  );
  if (freeCastle && active.silverlings > Object.keys(active.shields ?? {}).length) {
    for (const n of DEPOTS) {
      const cost = getShieldWorkerCost(state, active.id, n);
      if (cost === null || cost > Math.min(1, active.workers)) continue;
      const best = [...state.depots[n].shields!].sort(
        (a, b) => SHIELD_META[b.kind].endVp - SHIELD_META[a.kind].endVp
      )[0];
      return takeShield(state, active.id, n, best.id, freeCastle[0]);
    }
  }

  if (active.workers === 0 && active.silverlings >= 3 && canBuyWorkers(state, active.id)) {
    return buyWorkers(state, active.id);
  }

  return planDieActions(state, active, unusedDie.id, unusedDie.value)[0].exec();
}

/** Every legal use of one die value, best first. Taking Workers is always legal. */
function planDieActions(
  state: CobGameState,
  active: CobPlayerState,
  dieId: string,
  dieValue: number
): { score: number; exec: () => CobGameState }[] {
  // Score all possible actions for this die
  type ActionPlan = { score: number; exec: () => CobGameState };
  const plans: ActionPlan[] = [];

  // A. Place a stored tile
  for (let i = 0; i < active.storage.length; i++) {
    const tile = active.storage[i];
    if (!tile) continue;
    const legal = getLegalPlacementHexes(active, tile, dieValue);
    for (const { hex, workersNeeded } of legal) {
      const estate = getEstateMap(active.estateId);
      const regionHexes = estate.hexes.filter((h) => h.regionId === hex.regionId);
      const filledNow = regionHexes.filter((h) => Boolean(active.estateTiles[h.id])).length;
      const completesRegion = filledNow + 1 === regionHexes.length;
      const sc =
        16 +
        scoreCandidateTile(active, tile, state.phaseIndex) +
        (completesRegion ? 14 : 0) -
        workersNeeded * 3;
      plans.push({
        score: sc,
        exec: () => useDiePlaceTile(state, active.id, dieId, i, hex.id),
      });
    }
  }

  // B. Take a tile from depot (if storage has room)
  if (active.storage.some((s) => s === null) || hasShield(active, 4)) {
    for (const n of DEPOTS) {
      const wNeeded = getWorkersNeededForDie(active, dieValue, n, 'depot');
      if (wNeeded > active.workers) continue;
      for (const t of state.depots[n].tiles) {
        const sc = 8 + scoreCandidateTile(active, t, state.phaseIndex) - wNeeded * 3;
        plans.push({
          score: sc,
          exec: () => useDieTakeTile(state, active.id, dieId, n, t.id),
        });
      }
    }
  }

  // C. Sell Goods
  for (const g of active.goodsStorage) {
    const wNeeded = getWorkersNeededForDie(active, dieValue, g.colorIndex, 'sell');
    if (wNeeded > active.workers) continue;
    const sc = 7 + g.count * (state.players.length + 2) - wNeeded * 3;
    plans.push({
      score: sc,
      exec: () => useDieSellGoods(state, active.id, dieId, g.colorIndex),
    });
  }

  // D. Take Workers (always legal fallback)
  plans.push({
    score: active.workers <= 1 ? 11 : 5,
    exec: () => useDieTakeWorkers(state, active.id, dieId),
  });

  plans.sort((a, b) => b.score - a.score);
  return plans;
}
