import { generateCryptoSeed, nextStateRandom, resolveGameSeed, shuffleArray } from '../../hub/random';
import {
  ANIMAL_META,
  BUILDING_META,
  CATEGORY_META,
  createSupplyBags,
  DEPOT_CATEGORY_RECIPES,
  ESTATE_MAPS,
  getColorBonusVp,
  getNeighborKeys,
  getRegionSizeVp,
  GOODS_META,
  KNOWLEDGE_TILES,
  PHASE_COMPLETION_BONUS,
  PHASE_LETTERS,
  PLAYER_COLORS,
} from './data';
import {
  CobConfig,
  CobGameState,
  CobLogEntry,
  CobPendingAction,
  CobPlayerState,
  DepotState,
  EstateHexDef,
  EstateMapDef,
  FinalScoreBreakdown,
  HexTile,
  PhaseLetter,
  TileCategory,
} from './types';

function clone<T>(v: T): T {
  return structuredClone(v);
}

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
  return Object.values(player.estateTiles).some(
    (t) => t.category === 'knowledge' && t.knowledgeId === knowledgeId
  );
}

export function circularDieDistance(from: number, to: number): number {
  const diff = Math.abs(from - to);
  return Math.min(diff, 6 - diff);
}

export function getWorkersNeededForDie(
  player: CobPlayerState,
  dieValue: number,
  targetValue: number,
  context: 'depot' | 'place_building' | 'place_ship_animal' | 'place_cmk' | 'sell'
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

export function getPlaceContext(cat: TileCategory): 'place_building' | 'place_ship_animal' | 'place_cmk' {
  if (cat === 'building') return 'place_building';
  if (cat === 'ship' || cat === 'animal') return 'place_ship_animal';
  return 'place_cmk';
}

export function describeTile(tile: HexTile): string {
  if (tile.category === 'castle') return 'Castle';
  if (tile.category === 'mine') return 'Silver Mine';
  if (tile.category === 'ship') return 'Ship';
  if (tile.category === 'animal' && tile.animalType) {
    return `${tile.animalCount ?? 2} ${ANIMAL_META[tile.animalType].name}`;
  }
  if (tile.category === 'building' && tile.buildingType) {
    return BUILDING_META[tile.buildingType].name;
  }
  if (tile.category === 'knowledge' && tile.knowledgeId) {
    return `Knowledge #${tile.knowledgeId} (${KNOWLEDGE_TILES[tile.knowledgeId]?.name ?? ''})`;
  }
  return CATEGORY_META[tile.category].name;
}

function addLog(
  state: CobGameState,
  category: CobLogEntry['category'],
  message: string
): void {
  state.seq += 1;
  state.log.unshift({
    id: `cob_log_${state.seq}`,
    phase: getPhaseLetter(state),
    round: state.roundInPhase,
    category,
    message,
  });
  if (state.log.length > 180) state.log.length = 180;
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
      return b.shipStackOrder - a.shipStackOrder;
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

  for (const num of [1, 2, 3, 4, 5, 6] as const) {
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
    `Phase ${getPhaseLetter(state)} • Round ${state.roundInPhase}/5 — White Die rolled [${state.whiteDie}]${
      nextGood ? ` (${GOODS_META[nextGood.colorIndex].name} added to Depot ${state.whiteDie})` : ''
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
  const { tileBags, blackTileBag, goodsBag } = createSupplyBags(rng);
  const numPlayers = Math.max(2, Math.min(4, config.players.length));
  const totalPhases: 3 | 5 = config.totalPhases ?? 5;

  const players: CobPlayerState[] = config.players.slice(0, numPlayers).map((cfg, idx) => {
    const estate = getEstateMap(cfg.estateId);
    const startHex = estate.hexes.find((h) => h.isStartCastle) ?? estate.hexes[0];

    // Starting goods: 3 random Goods tiles per player (official setup!)
    const initialGoodsSlots: { colorIndex: 1 | 2 | 3 | 4 | 5 | 6; count: number }[] = [];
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

    const estateTiles: Record<string, HexTile> = {
      [startHex.id]: startCastleTile,
    };

    // Note: starting castle is a size-1 region in Estate #1, mark its region completed without awarding phase bonus at setup (official rule!)
    const startRegionHexes = estate.hexes.filter((h) => h.regionId === startHex.regionId);
    const completedRegions = startRegionHexes.length === 1 ? [startHex.regionId] : [];

    return {
      id: `cob_p_${idx + 1}`,
      name: cfg.name.trim() || `Player ${idx + 1}`,
      color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
      isAi: Boolean(cfg.isAi),
      estateId: estate.id,
      vp: 0,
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
  };

  const stateRng = customRng ?? (() => nextStateRandom(state));
  restockPhaseDepots(state);
  addLog(
    state,
    'system',
    `The Castles of Burgundy begins (${totalPhases} Phases • Seed #${seed})! Players: ${players
      .map((p) => p.name)
      .join(', ')}.`
  );
  startNewRound(state, stateRng);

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
    if (hex.category !== tile.category) continue;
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

function addTileToStorageOrPrompt(
  state: CobGameState,
  player: CobPlayerState,
  tile: HexTile,
  sourceLabel: string
): void {
  const emptyIdx = player.storage.findIndex((s) => s === null);
  if (emptyIdx !== -1) {
    player.storage[emptyIdx] = tile;
    addLog(state, 'action', `${player.name} stored ${describeTile(tile)} (${sourceLabel}).`);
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

function canStoreGoodsColor(
  player: CobPlayerState,
  colorIndex: 1 | 2 | 3 | 4 | 5 | 6
): boolean {
  return (
    player.goodsStorage.some((s) => s.colorIndex === colorIndex) ||
    player.goodsStorage.length < 3
  );
}

function addGoodsToPlayer(
  player: CobPlayerState,
  colorIndex: 1 | 2 | 3 | 4 | 5 | 6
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

function executeSellGoodsColor(
  state: CobGameState,
  player: CobPlayerState,
  colorIndex: 1 | 2 | 3 | 4 | 5 | 6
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
  const silverGain = hasKnowledge(player, 3) ? 2 : 1;
  const workerGain = hasKnowledge(player, 4) ? 1 : 0;

  player.vp += vpGain;
  player.silverlings += silverGain;
  player.workers += workerGain;

  addLog(
    state,
    'score',
    `${player.name} sold ${slot.count}× ${GOODS_META[colorIndex].name} for +${vpGain} VP, +${silverGain} Silverling${
      silverGain > 1 ? 's' : ''
    }${workerGain ? ', +1 Worker' : ''}!`
  );
  return true;
}

function placeTileAndTriggerEffects(
  state: CobGameState,
  player: CobPlayerState,
  tile: HexTile,
  hexId: string
): void {
  const estate = getEstateMap(player.estateId);
  const hex = estate.hexes.find((h) => h.id === hexId);
  if (!hex) return;

  player.estateTiles[hexId] = tile;
  addLog(state, 'action', `${player.name} built ${describeTile(tile)} on [${hex.dieValue}].`);

  // 1. Tile-specific immediate effect
  if (tile.category === 'animal' && tile.animalType && tile.animalCount) {
    let matchingCount = 0;
    let scoringTileCount = 0;
    for (const h of estate.hexes) {
      if (h.regionId !== hex.regionId) continue;
      const placed = player.estateTiles[h.id];
      if (placed?.category === 'animal' && placed.animalType === tile.animalType) {
        matchingCount += placed.animalCount ?? 0;
        scoringTileCount += 1;
      }
    }
    const k7Bonus = hasKnowledge(player, 7) ? scoringTileCount : 0;
    const totalAnimVp = matchingCount + k7Bonus;
    player.vp += totalAnimVp;
    addLog(
      state,
      'score',
      `${player.name === 'You' ? 'Your' : `${player.name}'s`} Pasture scored +${totalAnimVp} VP (${matchingCount} ${ANIMAL_META[tile.animalType].name}${
        k7Bonus ? ` + ${k7Bonus} Husbandry` : ''
      })!`
    );
  } else if (tile.category === 'ship') {
    const maxStack = Math.max(0, ...state.players.map((p) => p.shipStackOrder));
    player.shipTrackPos += 1;
    player.shipStackOrder = maxStack + 1;
    addLog(
      state,
      'bonus',
      `${player.name} sailed forward on Turn Order (pos ${player.shipTrackPos})!`
    );
    const anyGoodsOnBoard = ([1, 2, 3, 4, 5, 6] as const).some(
      (n) => state.depots[n].goods.length > 0
    );
    if (anyGoodsOnBoard) {
      queuePending(state, {
        type: 'ship_choose_depot',
        playerId: player.id,
        canTakeAdjacent: hasKnowledge(player, 5),
      });
    }
  } else if (tile.category === 'castle') {
    addLog(state, 'bonus', `${player.name === 'You' ? 'Your' : `${player.name}'s`} Castle grants 1 FREE bonus action (any die value)!`);
    queuePending(state, {
      type: 'castle_free_action',
      playerId: player.id,
    });
  } else if (tile.category === 'building' && tile.buildingType) {
    switch (tile.buildingType) {
      case 'boarding_house':
        player.workers += 4;
        addLog(state, 'bonus', `Boarding House: ${player.name} gained +4 Workers!`);
        break;
      case 'bank':
        player.silverlings += 2;
        addLog(state, 'bonus', `Bank: ${player.name} gained +2 Silverlings!`);
        break;
      case 'watchtower':
        player.vp += 4;
        addLog(state, 'score', `Watchtower: ${player.name} scored +4 VP!`);
        break;
      case 'warehouse':
        if (player.goodsStorage.length > 0) {
          queuePending(state, {
            type: 'building_warehouse_sell',
            playerId: player.id,
          });
        }
        break;
      case 'workshop': {
        const cats: TileCategory[] = ['building'];
        if (hasAnyDepotTileOf(state, cats)) {
          queuePending(state, {
            type: 'building_take_tile',
            playerId: player.id,
            buildingType: 'workshop',
            allowedCategories: cats,
          });
        }
        break;
      }
      case 'church': {
        const cats: TileCategory[] = ['mine', 'knowledge', 'castle'];
        if (hasAnyDepotTileOf(state, cats)) {
          queuePending(state, {
            type: 'building_take_tile',
            playerId: player.id,
            buildingType: 'church',
            allowedCategories: cats,
          });
        }
        break;
      }
      case 'market': {
        const cats: TileCategory[] = ['ship', 'animal'];
        if (hasAnyDepotTileOf(state, cats)) {
          queuePending(state, {
            type: 'building_take_tile',
            playerId: player.id,
            buildingType: 'market',
            allowedCategories: cats,
          });
        }
        break;
      }
      case 'city_hall': {
        const canPlaceAny = player.storage.some(
          (st) => st !== null && getLegalPlacementHexes(player, st).length > 0
        );
        if (canPlaceAny) {
          queuePending(state, {
            type: 'building_city_hall_place',
            playerId: player.id,
          });
        }
        break;
      }
    }
  } else if (tile.category === 'knowledge' && tile.knowledgeId) {
    const km = KNOWLEDGE_TILES[tile.knowledgeId];
    if (km) {
      addLog(state, 'bonus', `${player.name} unlocked Knowledge #${km.id}: ${km.name} — ${km.description}`);
    }
  }

  // 2. Check Region Completion
  if (!player.completedRegions.includes(hex.regionId)) {
    const regionHexes = estate.hexes.filter((h) => h.regionId === hex.regionId);
    const allFilled = regionHexes.every((h) => Boolean(player.estateTiles[h.id]));
    if (allFilled) {
      player.completedRegions.push(hex.regionId);
      const sizeVp = getRegionSizeVp(regionHexes.length);
      const phaseVp = PHASE_COMPLETION_BONUS[getPhaseLetter(state)];
      const total = sizeVp + phaseVp;
      player.vp += total;
      addLog(
        state,
        'score',
        `Region Complete! ${player.name} finished a ${regionHexes.length}-hex ${CATEGORY_META[hex.category].shortName} region: +${sizeVp} (size) + ${phaseVp} (Phase ${getPhaseLetter(state)}) = +${total} VP!`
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
    if (avail.large) {
      avail.large = false;
      const vp = getColorBonusVp(state.players.length, 'large');
      player.vp += vp;
      player.claimedBonusTiles.push({ category: hex.category, size: 'large', vp });
      addLog(
        state,
        'score',
        `LARGE BONUS TILE! ${player.name} filled every ${CATEGORY_META[hex.category].name} hex first (+${vp} VP)!`
      );
    } else if (avail.small) {
      avail.small = false;
      const vp = getColorBonusVp(state.players.length, 'small');
      player.vp += vp;
      player.claimedBonusTiles.push({ category: hex.category, size: 'small', vp });
      addLog(
        state,
        'score',
        `Small Bonus Tile! ${player.name} filled every ${CATEGORY_META[hex.category].name} hex second (+${vp} VP)!`
      );
    }
  }
}

function hasAnyDepotTileOf(state: CobGameState, cats: TileCategory[]): boolean {
  return ([1, 2, 3, 4, 5, 6] as const).some((n) =>
    state.depots[n].tiles.some((t) => cats.includes(t.category))
  );
}

// === MAIN PLAYER ACTIONS ===
function consumeDieIfPresent(
  player: CobPlayerState,
  dieId: string | 'castle_free',
  workersCost: number
): boolean {
  if (player.workers < workersCost) return false;
  if (dieId === 'castle_free') return true;
  const die = player.dice.find((d) => d.id === dieId && !d.used);
  if (!die) return false;
  die.used = true;
  player.workers -= workersCost;
  return true;
}

export function useDieTakeTile(
  state: CobGameState,
  playerId: string,
  dieId: string | 'castle_free',
  depotNumber: 1 | 2 | 3 | 4 | 5 | 6,
  tileId: string
): CobGameState {
  if (state.gameOver) return state;
  const isCastleFree = dieId === 'castle_free';
  if (isCastleFree) {
    if (state.pending?.type !== 'castle_free_action' || state.pending.playerId !== playerId) {
      return state;
    }
  } else {
    if (state.pending || getActivePlayer(state).id !== playerId) return state;
  }

  const next = clone(state);
  const player = getPlayer(next, playerId);
  const depot = next.depots[depotNumber];
  const tileIdx = depot.tiles.findIndex((t) => t.id === tileId);
  if (tileIdx === -1) return state;

  let workersCost = 0;
  if (!isCastleFree) {
    const die = player.dice.find((d) => d.id === dieId && !d.used);
    if (!die) return state;
    workersCost = getWorkersNeededForDie(player, die.value, depotNumber, 'depot');
    if (player.workers < workersCost) return state;
  }

  if (!consumeDieIfPresent(player, dieId, workersCost)) return state;
  if (isCastleFree) advancePending(next);

  const [tile] = depot.tiles.splice(tileIdx, 1);
  const label = isCastleFree
    ? `Castle Free Action • Depot ${depotNumber}`
    : `Depot ${depotNumber}${workersCost > 0 ? `, -${workersCost}W` : ''}`;
  addTileToStorageOrPrompt(next, player, tile, label);
  return next;
}

export function useDiePlaceTile(
  state: CobGameState,
  playerId: string,
  dieId: string | 'castle_free',
  storageIndex: number,
  hexId: string
): CobGameState {
  if (state.gameOver) return state;
  const isCastleFree = dieId === 'castle_free';
  if (isCastleFree) {
    if (state.pending?.type !== 'castle_free_action' || state.pending.playerId !== playerId) {
      return state;
    }
  } else {
    if (state.pending || getActivePlayer(state).id !== playerId) return state;
  }

  const next = clone(state);
  const player = getPlayer(next, playerId);
  const tile = player.storage[storageIndex];
  if (!tile) return state;

  const dieObj = isCastleFree
    ? undefined
    : player.dice.find((d) => d.id === dieId && !d.used);
  if (!isCastleFree && !dieObj) return state;

  const legal = getLegalPlacementHexes(player, tile, dieObj?.value);
  const match = legal.find((m) => m.hex.id === hexId);
  if (!match) return state;

  if (!consumeDieIfPresent(player, dieId, match.workersNeeded)) return state;
  if (isCastleFree) advancePending(next);

  player.storage[storageIndex] = null;
  placeTileAndTriggerEffects(next, player, tile, hexId);
  return next;
}

export function useDieSellGoods(
  state: CobGameState,
  playerId: string,
  dieId: string | 'castle_free',
  colorIndex: 1 | 2 | 3 | 4 | 5 | 6
): CobGameState {
  if (state.gameOver) return state;
  const isCastleFree = dieId === 'castle_free';
  if (isCastleFree) {
    if (state.pending?.type !== 'castle_free_action' || state.pending.playerId !== playerId) {
      return state;
    }
  } else {
    if (state.pending || getActivePlayer(state).id !== playerId) return state;
  }

  const next = clone(state);
  const player = getPlayer(next, playerId);
  if (!player.goodsStorage.some((s) => s.colorIndex === colorIndex)) return state;

  let workersCost = 0;
  if (!isCastleFree) {
    const die = player.dice.find((d) => d.id === dieId && !d.used);
    if (!die) return state;
    workersCost = getWorkersNeededForDie(player, die.value, colorIndex, 'sell');
    if (player.workers < workersCost) return state;
  }

  if (!consumeDieIfPresent(player, dieId, workersCost)) return state;
  if (isCastleFree) advancePending(next);

  executeSellGoodsColor(next, player, colorIndex);
  return next;
}

export function useDieTakeWorkers(
  state: CobGameState,
  playerId: string,
  dieId: string | 'castle_free'
): CobGameState {
  if (state.gameOver) return state;
  const isCastleFree = dieId === 'castle_free';
  if (isCastleFree) {
    if (state.pending?.type !== 'castle_free_action' || state.pending.playerId !== playerId) {
      return state;
    }
  } else {
    if (state.pending || getActivePlayer(state).id !== playerId) return state;
  }

  const next = clone(state);
  const player = getPlayer(next, playerId);
  if (!consumeDieIfPresent(player, dieId, 0)) return state;
  if (isCastleFree) advancePending(next);

  const wGain = hasKnowledge(player, 14) ? 4 : 2;
  const sGain = hasKnowledge(player, 13) ? 1 : 0;
  player.workers += wGain;
  player.silverlings += sGain;
  addLog(
    next,
    'action',
    `${player.name} took +${wGain} Workers${sGain ? ' & +1 Silverling' : ''}.`
  );
  return next;
}

export function buyBlackMarketTile(
  state: CobGameState,
  playerId: string,
  source: 'black' | 1 | 2 | 3 | 4 | 5 | 6,
  tileId: string
): CobGameState {
  if (state.gameOver || state.pending) return state;
  if (getActivePlayer(state).id !== playerId) return state;

  const next = clone(state);
  const player = getPlayer(next, playerId);
  if (player.boughtBlackMarketThisTurn || player.silverlings < 2) return state;

  if (source !== 'black' && !hasKnowledge(player, 6)) return state;

  const list = source === 'black' ? next.blackDepot : next.depots[source].tiles;
  const idx = list.findIndex((t) => t.id === tileId);
  if (idx === -1) return state;

  player.silverlings -= 2;
  player.boughtBlackMarketThisTurn = true;
  const [tile] = list.splice(idx, 1);

  addTileToStorageOrPrompt(
    next,
    player,
    tile,
    source === 'black' ? 'Black Market • -2 Silverlings' : `Open Markets • Depot ${source} • -2 Silverlings`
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
    addLog(next, 'action', `${player.name} discarded incoming ${describeTile(pending.incomingTile)}.`);
  } else if (slotIndex >= 0 && slotIndex < 3) {
    const old = player.storage[slotIndex];
    player.storage[slotIndex] = pending.incomingTile;
    addLog(
      next,
      'action',
      `${player.name} replaced ${old ? describeTile(old) : 'empty slot'} with ${describeTile(pending.incomingTile)}.`
    );
  } else {
    return state;
  }

  advancePending(next);
  return next;
}

export function resolveShipChooseDepot(
  state: CobGameState,
  playerId: string,
  depotNumber: 1 | 2 | 3 | 4 | 5 | 6 | 'done'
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
  // Official rule: take all goods that fit into your 3 color slots; any goods that don't fit stay on the depot!
  const leftBehind = [];
  let takenCount = 0;
  for (const g of depot.goods) {
    if (addGoodsToPlayer(player, g.colorIndex)) {
      takenCount += 1;
    } else {
      leftBehind.push(g);
    }
  }
  depot.goods = leftBehind;

  if (takenCount > 0) {
    addLog(
      next,
      'bonus',
      `${player.name} loaded ${takenCount} Goods ${takenCount === 1 ? 'tile' : 'tiles'} from Depot ${depotNumber}${
        leftBehind.length > 0 ? ` (${leftBehind.length} left on Depot — storage full)` : ''
      }.`
    );
  } else if (leftBehind.length > 0) {
    addLog(
      next,
      'bonus',
      `${player.name === 'You' ? 'Your' : `${player.name}'s`} Goods storage is full — all ${leftBehind.length} ${leftBehind.length === 1 ? 'tile' : 'tiles'} remained on Depot ${depotNumber}.`
    );
  }

  if (pending.canTakeAdjacent && pending.firstDepotChosen === undefined) {
    const adjNums = ([1, 2, 3, 4, 5, 6] as const).filter(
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
    `${BUILDING_META[pending.buildingType].name} Bonus`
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
  player.storage[storageIndex] = null;
  placeTileAndTriggerEffects(next, player, tile, hexId);
  return next;
}

export function resolveWarehouseSell(
  state: CobGameState,
  playerId: string,
  colorIndex: 1 | 2 | 3 | 4 | 5 | 6 | 'skip'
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
  if (state.pending?.type !== 'castle_free_action' || state.pending.playerId !== playerId) {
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

  // End of Phase (after Round 5): Mines pay out!
  const phaseLetter = getPhaseLetter(next);
  for (const p of next.players) {
    const mines = Object.values(p.estateTiles).filter((t) => t.category === 'mine').length;
    if (mines > 0) {
      p.silverlings += mines;
      const bonusWorkers = hasKnowledge(p, 2) ? mines : 0;
      p.workers += bonusWorkers;
      addLog(
        next,
        'bonus',
        `End of Phase ${phaseLetter} Mines: ${p.name} earned +${mines} ${mines === 1 ? 'Silverling' : 'Silverlings'}${
          bonusWorkers ? ` & +${bonusWorkers} Worker(s)` : ''
        }.`
      );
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
      `=== Phase ${getPhaseLetter(next)} Begins! Depots & Black Market restocked. ===`
    );
    startNewRound(next, rng);
  } else {
    finishGame(next);
  }

  return next;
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

    for (const t of placedTiles) {
      if (t.category !== 'knowledge' || !t.knowledgeId) continue;
      const km = KNOWLEDGE_TILES[t.knowledgeId];
      if (!km || km.kind !== 'endgame') continue;

      let pts = 0;
      if (km.id === 15) {
        const distinctSold = Object.values(p.soldGoodsByColor).filter((c) => c > 0).length;
        pts = distinctSold * 3;
      } else if (km.buildingTarget) {
        const count = placedTiles.filter(
          (x) => x.category === 'building' && x.buildingType === km.buildingTarget
        ).length;
        pts = count * 4;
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
        pts = p.claimedBonusTiles.length * 2;
      }

      if (pts > 0) {
        knowledgeVp += pts;
        knowledgeDetails.push(`#${km.id} ${km.name}: +${pts}`);
      }
    }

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
      totalVp: p.vp + silverVp + workerVp + unsoldGoodsVp + knowledgeVp,
      emptyEstateHexes,
    };
  });
}

function finishGame(state: CobGameState): void {
  const scores = computeFinalScoring(state);
  scores.sort((a, b) => {
    if (b.totalVp !== a.totalVp) return b.totalVp - a.totalVp;
    if (a.emptyEstateHexes !== b.emptyEstateHexes) return a.emptyEstateHexes - b.emptyEstateHexes;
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
  addLog(
    state,
    'system',
    `Game Over! ${winners
      .map((id) => getPlayer(state, id).name)
      .join(' & ')} wins with ${best.totalVp} Victory Points!`
  );
}

// === SMART TACTICAL AI BOT ===
function scoreCandidateTile(player: CobPlayerState, tile: HexTile, phaseIndex: number): number {
  let score = 4;
  if (tile.category === 'castle') score = 14 - phaseIndex;
  else if (tile.category === 'mine') score = Math.max(3, 12 - phaseIndex * 2);
  else if (tile.category === 'ship') score = 9;
  else if (tile.category === 'animal') score = 6 + (tile.animalCount ?? 2) * 2;
  else if (tile.category === 'knowledge') score = tile.knowledgeId && tile.knowledgeId <= 14 ? 10 : 8;
  else if (tile.category === 'building') {
    if (tile.buildingType === 'watchtower') score = 11;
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

export function runCobAiStep(
  state: CobGameState,
  customRng?: () => number
): CobGameState {
  if (state.gameOver) return state;

  // 1. Resolve pending bonus if owned by an AI
  if (state.pending) {
    const p = getPlayer(state, state.pending.playerId);
    if (!p.isAi) return state;

    if (state.pending.type === 'storage_replace') {
      return resolveStorageReplace(state, p.id, 0);
    }
    if (state.pending.type === 'ship_choose_depot') {
      const pending = state.pending;
      const candidates = ([1, 2, 3, 4, 5, 6] as const).filter((n) => {
        if (state.depots[n].goods.length === 0) return false;
        if (pending.firstDepotChosen !== undefined) {
          return circularDieDistance(pending.firstDepotChosen, n) === 1;
        }
        return true;
      });
      if (candidates.length === 0) return resolveShipChooseDepot(state, p.id, 'done');
      candidates.sort((a, b) => state.depots[b].goods.length - state.depots[a].goods.length);
      return resolveShipChooseDepot(state, p.id, candidates[0]);
    }
    if (state.pending.type === 'building_warehouse_sell') {
      if (p.goodsStorage.length === 0) return resolveWarehouseSell(state, p.id, 'skip');
      const best = [...p.goodsStorage].sort((a, b) => b.count - a.count)[0];
      return resolveWarehouseSell(state, p.id, best.colorIndex);
    }
    if (state.pending.type === 'building_take_tile') {
      let bestChoice: { dep: 1 | 2 | 3 | 4 | 5 | 6; tileId: string; sc: number } | null = null;
      for (const n of [1, 2, 3, 4, 5, 6] as const) {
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
      for (let i = 0; i < 3; i++) {
        const st = p.storage[i];
        if (!st) continue;
        const legal = getLegalPlacementHexes(p, st);
        if (legal.length > 0) {
          return resolveCityHallPlace(state, p.id, i, legal[0].hex.id);
        }
      }
      return resolveCityHallPlace(state, p.id, 'skip');
    }
    if (state.pending.type === 'castle_free_action') {
      // Try placing from storage first, else taking best depot tile, else selling goods, else workers
      for (let i = 0; i < 3; i++) {
        const st = p.storage[i];
        if (!st) continue;
        const legal = getLegalPlacementHexes(p, st);
        if (legal.length > 0) {
          return useDiePlaceTile(state, p.id, 'castle_free', i, legal[0].hex.id);
        }
      }
      let bestTake: { dep: 1 | 2 | 3 | 4 | 5 | 6; tileId: string; sc: number } | null = null;
      for (const n of [1, 2, 3, 4, 5, 6] as const) {
        for (const t of state.depots[n].tiles) {
          const sc = scoreCandidateTile(p, t, state.phaseIndex);
          if (!bestTake || sc > bestTake.sc) bestTake = { dep: n, tileId: t.id, sc };
        }
      }
      if (bestTake) {
        return useDieTakeTile(state, p.id, 'castle_free', bestTake.dep, bestTake.tileId);
      }
      if (p.goodsStorage.length > 0) {
        return useDieSellGoods(state, p.id, 'castle_free', p.goodsStorage[0].colorIndex);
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
    state.blackDepot.length > 0
  ) {
    let bestBlack: { tile: HexTile; sc: number } | null = null;
    for (const t of state.blackDepot) {
      const sc = scoreCandidateTile(active, t, state.phaseIndex);
      if (!bestBlack || sc > bestBlack.sc) bestBlack = { tile: t, sc };
    }
    if (bestBlack && bestBlack.sc >= 11) {
      return buyBlackMarketTile(state, active.id, 'black', bestBlack.tile.id);
    }
  }

  const unusedDie = active.dice.find((d) => !d.used);
  if (!unusedDie) {
    return endPlayerTurn(state, active.id, customRng);
  }

  // Score all possible actions for this die
  type ActionPlan = { score: number; exec: () => CobGameState };
  const plans: ActionPlan[] = [];

  // A. Place a stored tile
  for (let i = 0; i < 3; i++) {
    const tile = active.storage[i];
    if (!tile) continue;
    const legal = getLegalPlacementHexes(active, tile, unusedDie.value);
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
        exec: () => useDiePlaceTile(state, active.id, unusedDie.id, i, hex.id),
      });
    }
  }

  // B. Take a tile from depot (if storage has room)
  if (active.storage.some((s) => s === null)) {
    for (const n of [1, 2, 3, 4, 5, 6] as const) {
      const wNeeded = getWorkersNeededForDie(active, unusedDie.value, n, 'depot');
      if (wNeeded > active.workers) continue;
      for (const t of state.depots[n].tiles) {
        const sc = 8 + scoreCandidateTile(active, t, state.phaseIndex) - wNeeded * 3;
        plans.push({
          score: sc,
          exec: () => useDieTakeTile(state, active.id, unusedDie.id, n, t.id),
        });
      }
    }
  }

  // C. Sell Goods
  for (const g of active.goodsStorage) {
    const wNeeded = getWorkersNeededForDie(active, unusedDie.value, g.colorIndex, 'sell');
    if (wNeeded > active.workers) continue;
    const sc = 7 + g.count * (state.players.length + 2) - wNeeded * 3;
    plans.push({
      score: sc,
      exec: () => useDieSellGoods(state, active.id, unusedDie.id, g.colorIndex),
    });
  }

  // D. Take Workers (always legal fallback)
  plans.push({
    score: active.workers <= 1 ? 11 : 5,
    exec: () => useDieTakeWorkers(state, active.id, unusedDie.id),
  });

  plans.sort((a, b) => b.score - a.score);
  return plans[0].exec();
}
