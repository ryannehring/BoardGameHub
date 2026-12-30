import { createSeededRng, shuffleArray } from '../../hub/random';
import { distinctNames } from '../../hub/words';
import { ALL_ANIMALS, ALL_HABITATS, ANIMAL_META, HABITAT_META } from './assets';
import { HABITAT_TILES, HEX_DIRS, STARTER_TILES } from './data';
import type {
  Animal,
  AxialCoord,
  CascadiaAction,
  CascadiaPlayer,
  CascadiaScoringConfig,
  CascadiaSeatConfig,
  CascadiaState,
  CorridorBreakdown,
  Habitat,
  HabitatTileDef,
  HexEdges,
  MarketPair,
  PlacedTile,
  PlayerScoreBreakdown,
  PointKind,
  Points,
  ScoringVariant,
} from './types';

export const TOTAL_TURNS = 20;

export function coordKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function parseCoordKey(key: string): AxialCoord {
  const [q, r] = key.split(',').map(Number);
  return { q, r };
}

export function rotateEdges(edges: HexEdges, rotation: number): HexEdges {
  const rot = ((rotation % 6) + 6) % 6;
  return [
    edges[(0 - rot + 6) % 6],
    edges[(1 - rot + 6) % 6],
    edges[(2 - rot + 6) % 6],
    edges[(3 - rot + 6) % 6],
    edges[(4 - rot + 6) % 6],
    edges[(5 - rot + 6) % 6],
  ];
}

export function getNeighbors(q: number, r: number): AxialCoord[] {
  return HEX_DIRS.map((d) => ({ q: q + d.q, r: r + d.r }));
}

export function getNeighborKeys(key: string): string[] {
  const { q, r } = parseCoordKey(key);
  return HEX_DIRS.map((d) => coordKey(q + d.q, r + d.r));
}

export function getLegalTileCoords(board: Record<string, PlacedTile>): AxialCoord[] {
  const set = new Map<string, AxialCoord>();
  for (const tile of Object.values(board)) {
    for (const n of getNeighbors(tile.q, tile.r)) {
      const k = coordKey(n.q, n.r);
      if (!board[k] && !set.has(k)) {
        set.set(k, n);
      }
    }
  }
  return Array.from(set.values()).sort((a, b) => a.r - b.r || a.q - b.q);
}

export function getLegalTokenCoords(board: Record<string, PlacedTile>, token: Animal): AxialCoord[] {
  const out: AxialCoord[] = [];
  for (const tile of Object.values(board)) {
    if (tile.token === null && tile.animals.includes(token)) {
      out.push({ q: tile.q, r: tile.r });
    }
  }
  return out.sort((a, b) => a.r - b.r || a.q - b.q);
}

/** The board with one more tile on it. */
export function withTile(board: Record<string, PlacedTile>, def: HabitatTileDef, q: number, r: number, rotation: number): Record<string, PlacedTile> {
  const key = coordKey(q, r);
  const turned = ((rotation % 6) + 6) % 6;
  return {
    ...board,
    [key]: {
      key,
      q,
      r,
      tileDefId: def.id,
      isStarter: false,
      rotation: turned,
      edges: rotateEdges(def.edges, turned),
      animals: [...def.animals],
      keystone: def.keystone,
      image: def.image,
      token: null,
    },
  };
}

export const countAnimals = (board: Record<string, PlacedTile>): number => Object.values(board).filter((t) => t.token).length;

/** The board with an animal on one of its tiles. */
export const withAnimal = (board: Record<string, PlacedTile>, key: string, animal: Animal): Record<string, PlacedTile> =>
  ({ ...board, [key]: { ...board[key], token: animal, tokenNo: countAnimals(board) } });

/** "forest-river", "mountain". */
export const tileWords = (def: Pick<HabitatTileDef, 'edges'>): string => [...new Set(def.edges)].map((h) => HABITAT_META[h].one).join('-');

function buildFullTileBag(): number[] {
  const bag: number[] = [];
  for (const def of HABITAT_TILES) {
    for (let i = 0; i < def.count; i++) {
      bag.push(def.id);
    }
  }
  return bag;
}

function buildFullTokenBag(): Animal[] {
  const bag: Animal[] = [];
  for (const animal of ALL_ANIMALS) {
    for (let i = 0; i < 20; i++) {
      bag.push(animal);
    }
  }
  return bag;
}

export function getMarketOverpopulation(market: MarketPair[]): { animal: Animal; count: number; slots: number[] } | null {
  const counts = new Map<Animal, number[]>();
  market.forEach((m, idx) => {
    if (m.token) {
      const arr = counts.get(m.token) ?? [];
      arr.push(idx);
      counts.set(m.token, arr);
    }
  });
  for (const [animal, slots] of counts.entries()) {
    if (slots.length >= 3) {
      return { animal, count: slots.length, slots };
    }
  }
  return null;
}

function pushLog(state: CascadiaState, playerId: string, playerName: string, text: string, seat = false): void {
  const by = seat ? 'seat' : state.players.find((p) => p.id === playerId)?.standIn ? 'computer' : null;
  state.log.push({
    id: state.nextLogId++,
    turn: state.round,
    playerId,
    playerName,
    text,
    ...(by && { by }),
  });
}

function makeStarterBoard(starterId: number): Record<string, PlacedTile> {
  const def = STARTER_TILES[starterId];
  const board: Record<string, PlacedTile> = {};
  def.hexes.forEach((h, idx) => {
    const key = coordKey(h.q, h.r);
    board[key] = {
      key,
      q: h.q,
      r: h.r,
      tileDefId: -100 - starterId * 10 - idx,
      isStarter: true,
      starterId,
      starterHexIdx: idx,
      rotation: 0,
      edges: [...h.edges] as HexEdges,
      animals: [...h.animals],
      keystone: h.keystone,
      image: def.image,
      token: null,
    };
  });
  return board;
}

/** Puts the next animal from the bag next to a tile on offer. */
function drawToken(state: CascadiaState, slot: number): void {
  const token = state.tokenBag.pop() ?? null;
  state.market[slot].token = token;
  if (token) state.market[slot].tokenNo = state.tokensDrawn = (state.tokensDrawn ?? 0) + 1;
}

/** Fills the empty places on offer. Four animals of a kind are swapped at once. */
function refillMarket(state: CascadiaState, rng: () => number): void {
  for (let i = 0; i < 4; i++) {
    if (state.market[i].tileDefId === null && state.tileBag.length > 0) state.market[i].tileDefId = state.tileBag.pop()!;
    if (state.market[i].token === null) drawToken(state, i);
  }
  for (let guard = 0; guard < 12; guard++) {
    const over = getMarketOverpopulation(state.market);
    // With only one kind left in the bag, swapping would go on forever.
    if (!over || over.count < 4 || new Set(state.tokenBag).size <= 1) break;
    for (let i = 0; i < 4; i++) drawToken(state, i);
    for (let i = 0; i < 4; i++) state.tokenBag.push(over.animal);
    state.tokenBag = shuffleArray(state.tokenBag, rng);
    state.lastEvent = { id: state.nextEventId++, kind: 'overpopulation', animal: over.animal };
    pushLog(state, 'system', '', `Four ${ANIMAL_META[over.animal].many} at once: all four were swapped.`);
  }
}

export function resolveScoringConfig(
  mode: CascadiaScoringConfig['mode'],
  custom: Record<Animal, ScoringVariant> | undefined,
  seed: number
): CascadiaScoringConfig {
  if (mode === 'starterA') {
    return { mode, cards: { bear: 'A', elk: 'A', salmon: 'A', hawk: 'A', fox: 'A' } };
  }
  if (mode === 'family') {
    return { mode, cards: { bear: 'family', elk: 'family', salmon: 'family', hawk: 'family', fox: 'family' } };
  }
  if (mode === 'intermediate') {
    return {
      mode,
      cards: { bear: 'intermediate', elk: 'intermediate', salmon: 'intermediate', hawk: 'intermediate', fox: 'intermediate' },
    };
  }
  if (mode === 'custom' && custom) {
    return { mode, cards: { ...custom } };
  }
  const rng = createSeededRng(seed ^ 0x51a7c3).next;
  const pool: ScoringVariant[] = ['A', 'B', 'C', 'D'];
  const pick = (): ScoringVariant => pool[Math.floor(rng() * pool.length)];
  return {
    mode: 'randomABCD',
    cards: { bear: pick(), elk: pick(), salmon: pick(), hawk: pick(), fox: pick() },
  };
}

export function createCascadiaGame(
  seats: CascadiaSeatConfig[],
  seed: number,
  scoringMode: CascadiaScoringConfig['mode'] = 'starterA',
  customCards?: Record<Animal, ScoringVariant>
): CascadiaState {
  if (seats.length < 1 || seats.length > 4) {
    throw new Error('Cascadia supports 1–4 players.');
  }
  const rng = createSeededRng(seed).next;
  const starterOrder = shuffleArray([0, 1, 2, 3, 4], rng);
  const players: CascadiaPlayer[] = seats.map((s, idx) => ({
    id: s.id,
    name: s.name,
    color: s.color,
    isAi: s.isAi,
    aiDifficulty: s.aiDifficulty,
    starterId: starterOrder[idx],
    natureTokens: 0,
    board: makeStarterBoard(starterOrder[idx]),
    lastTileKey: null,
    lastTokenKey: null,
  }));

  const fullTiles = shuffleArray(buildFullTileBag(), rng);
  const tilesNeeded = seats.length * TOTAL_TURNS + 3;
  const tileBag = fullTiles.slice(0, tilesNeeded);
  const tokenBag = shuffleArray(buildFullTokenBag(), rng);

  const scoringConfig = resolveScoringConfig(scoringMode, customCards, seed);

  const state: CascadiaState = {
    seed,
    nextLogId: 1,
    nextEventId: 1,
    scoringConfig,
    players,
    activePlayerIndex: 0,
    round: 1,
    totalRounds: TOTAL_TURNS,
    turnStep: 'draft',
    tileBag,
    tokenBag,
    market: [
      { tileDefId: null, token: null },
      { tileDefId: null, token: null },
      { tileDefId: null, token: null },
      { tileDefId: null, token: null },
    ],
    usedOptionalWipeThisTurn: false,
    natureDecoupleActive: false,
    draftedTileDefId: null,
    draftedToken: null,
    draftedTileSlot: null,
    draftedTokenSlot: null,
    phase: 'playing',
    scores: null,
    winners: [],
    log: [],
    lastEvent: null,
  };

  refillMarket(state, rng);
  pushLog(state, players[0].id, players[0].name, players.length > 1 ? 'got the first turn.' : 'started with three tiles.');
  return state;
}

function emptyHand(state: CascadiaState): void {
  state.draftedTileDefId = null;
  state.draftedToken = null;
  state.draftedTileSlot = null;
  state.draftedTokenSlot = null;
  state.turnStep = 'draft';
}

function advanceTurn(state: CascadiaState): void {
  const rng = createSeededRng((state.seed + state.round * 7919 + state.activePlayerIndex * 104729 + state.nextLogId * 31) | 0).next;
  state.usedOptionalWipeThisTurn = false;
  state.natureDecoupleActive = false;
  emptyHand(state);

  const nextIdx = (state.activePlayerIndex + 1) % state.players.length;
  if (nextIdx === 0) {
    if (state.round >= state.totalRounds) {
      state.phase = 'finished';
      const scores = scoreCascadiaGame(state);
      state.scores = scores;
      const topScore = Math.max(...scores.map((s) => s.total));
      const tied = scores.filter((s) => s.total === topScore);
      const topNature = Math.max(...tied.map((s) => s.natureTokens));
      state.winners = tied.filter((s) => s.natureTokens === topNature).map((s) => s.playerId);
      return;
    }
    state.round += 1;
  }
  state.activePlayerIndex = nextIdx;
  delete state.players[nextIdx].turnPineconeSpent;
  refillMarket(state, rng);
}

/** ": +3 points", or nothing when nothing has changed. */
function pointsText(before: Points, after: Points): string {
  const n = sumPoints(after) - sumPoints(before);
  return n === 0 ? '' : `: ${n > 0 ? '+' : '−'}${Math.abs(n)} ${Math.abs(n) === 1 ? 'point' : 'points'}`;
}

/** New animals for some of the places on offer. The old ones go into the bag after that. */
function swapAnimals(state: CascadiaState, slots: number[], rng: () => number): void {
  const old = slots.map((slot) => state.market[slot].token!);
  for (const slot of slots) drawToken(state, slot);
  state.tokenBag = shuffleArray([...state.tokenBag, ...old], rng);
}

/** Who plays a seat: a person, or the computer. Nothing changes when it is so already. */
function changeSeat(prev: CascadiaState, action: Extract<CascadiaAction, { type: 'stand-in' | 'take-over' }>): CascadiaState {
  const state: CascadiaState = JSON.parse(JSON.stringify(prev));
  const seat = state.players.find((p) => p.id === action.playerId);
  if (action.type === 'take-over') {
    if (!seat?.isAi) return prev;
    const before = seat.name;
    const others = state.players.filter((p) => p !== seat).map((p) => p.name);
    seat.name = distinctNames([...others, action.name.trim() || before]).pop()!;
    seat.isAi = false;
    seat.standIn = undefined;
    pushLog(state, seat.id, seat.name, `took over from ${before}.`, true);
    return state;
  }
  if (!seat || (action.on ? seat.isAi : !seat.standIn)) return prev;
  seat.isAi = action.on;
  seat.standIn = action.on || undefined;
  pushLog(state, seat.id, seat.name, action.on ? 'went away. The computer took over.' : 'came back to the table.', true);
  return state;
}

export function applyCascadiaAction(prev: CascadiaState, action: CascadiaAction): CascadiaState {
  if (prev.phase !== 'playing') {
    throw new Error('The game has already ended.');
  }
  if (action.type === 'stand-in' || action.type === 'take-over') return changeSeat(prev, action);
  const state: CascadiaState = JSON.parse(JSON.stringify(prev));
  const player = state.players[state.activePlayerIndex];
  const { cards } = state.scoringConfig;
  const rng = createSeededRng((state.seed + state.nextLogId * 9973 + state.round * 131 + state.activePlayerIndex * 17) | 0).next;

  if (action.type === 'wipe-overpopulation') {
    if (state.turnStep !== 'draft') throw new Error('Animals can only be swapped before you take a pair.');
    if (state.usedOptionalWipeThisTurn) throw new Error('You have swapped three of a kind already this turn.');
    const over = getMarketOverpopulation(state.market);
    if (!over || over.count !== 3) throw new Error('There are no three animals of a kind on offer.');
    swapAnimals(state, over.slots, rng);
    state.usedOptionalWipeThisTurn = true;
    pushLog(state, player.id, player.name, `swapped the three ${ANIMAL_META[over.animal].many} on offer.`);
    refillMarket(state, rng);
    return state;
  }

  if (action.type === 'use-nature-wipe') {
    if (state.turnStep !== 'draft') throw new Error('Animals can only be swapped before you take a pair.');
    if (player.natureTokens < 1) throw new Error('You have no pinecone.');
    const slots = Array.from(new Set(action.slots)).filter((s) => s >= 0 && s < 4 && state.market[s].token !== null);
    if (slots.length === 0) throw new Error('Choose at least one animal to swap.');
    player.natureTokens -= 1;
    player.turnPineconeSpent = (player.turnPineconeSpent ?? 0) + 1;
    swapAnimals(state, slots, rng);
    pushLog(state, player.id, player.name, `paid a pinecone and swapped ${['one animal', 'two animals', 'three animals', 'four animals'][slots.length - 1]}.`);
    refillMarket(state, rng);
    return state;
  }

  if (action.type === 'use-nature-decouple') {
    if (state.turnStep !== 'draft') throw new Error('A pinecone can only be spent before you take a pair.');
    if (player.natureTokens < 1) throw new Error('You have no pinecone.');
    if (state.natureDecoupleActive) return state;
    player.natureTokens -= 1;
    player.turnPineconeSpent = (player.turnPineconeSpent ?? 0) + 1;
    state.natureDecoupleActive = true;
    return state;
  }

  if (action.type === 'cancel-nature-decouple') {
    if (state.turnStep !== 'draft' || !state.natureDecoupleActive) return state;
    player.natureTokens += 1;
    const spent = Math.max(0, (player.turnPineconeSpent ?? 0) - 1);
    if (spent) player.turnPineconeSpent = spent;
    else delete player.turnPineconeSpent;
    state.natureDecoupleActive = false;
    return state;
  }

  if (action.type === 'draft-pair') {
    if (state.turnStep !== 'draft') throw new Error('You have taken a pair already this turn.');
    const { tileSlot, tokenSlot } = action;
    if (tileSlot < 0 || tileSlot > 3 || tokenSlot < 0 || tokenSlot > 3) throw new Error('There is no such pair.');
    if (!state.natureDecoupleActive && tileSlot !== tokenSlot) {
      throw new Error('Mixing a tile with another animal costs a pinecone.');
    }
    const tileId = state.market[tileSlot].tileDefId;
    const tok = state.market[tokenSlot].token;
    if (tileId === null || tok === null) throw new Error('Nothing is on offer there.');
    if (state.natureDecoupleActive && tileSlot === tokenSlot) {
      // They lie together anyway: that costs nothing.
      player.natureTokens += 1;
      const spent = Math.max(0, (player.turnPineconeSpent ?? 0) - 1);
      if (spent) player.turnPineconeSpent = spent;
      else delete player.turnPineconeSpent;
      state.natureDecoupleActive = false;
    }
    state.draftedTileDefId = tileId;
    state.draftedToken = tok;
    state.draftedTileSlot = tileSlot;
    state.draftedTokenSlot = tokenSlot;
    state.market[tileSlot].tileDefId = null;
    state.market[tokenSlot].token = null;
    state.turnStep = 'place-tile';
    return state;
  }

  if (action.type === 'undo-draft') {
    if (state.turnStep !== 'place-tile') throw new Error('The pair can only go back before you lay the tile.');
    // New pairs come at the end of a turn, so nobody has seen anything new yet.
    state.market[state.draftedTileSlot!].tileDefId = state.draftedTileDefId;
    state.market[state.draftedTokenSlot!].token = state.draftedToken;
    emptyHand(state);
    return state;
  }

  if (action.type === 'place-tile') {
    if (state.turnStep !== 'place-tile' || state.draftedTileDefId === null) {
      throw new Error('Take a pair before you lay a tile.');
    }
    const key = coordKey(action.q, action.r);
    if (player.board[key]) throw new Error('There is a tile already.');
    if (!getNeighborKeys(key).some((n) => player.board[n])) throw new Error('A tile must lie next to your land.');
    const def = HABITAT_TILES[state.draftedTileDefId];
    const before = landPoints(player, cards);
    player.board = withTile(player.board, def, action.q, action.r, action.rotation);
    player.lastTileKey = key;
    player.lastTokenKey = null;
    const spent = player.turnPineconeSpent ?? 0;
    if (spent) player.lastPineconeSpent = spent;
    else delete player.lastPineconeSpent;
    delete player.turnPineconeSpent;
    state.turnStep = 'place-token';
    pushLog(state, player.id, player.name, `${state.natureDecoupleActive ? 'paid a pinecone and ' : ''}laid a ${tileWords(def)} tile${pointsText(before, landPoints(player, cards))}.`);
    return state;
  }

  if (action.type === 'place-token') {
    if (state.turnStep !== 'place-token' || !state.draftedToken) {
      throw new Error('Lay your tile before the animal moves in.');
    }
    const key = coordKey(action.q, action.r);
    const tile = player.board[key];
    const { a } = ANIMAL_META[state.draftedToken];
    if (!tile) throw new Error('Choose a tile of your land.');
    if (tile.token !== null) throw new Error('Another animal lives there already.');
    if (!tile.animals.includes(state.draftedToken)) throw new Error(`This tile is no home for ${a}.`);
    const before = landPoints(player, cards);
    player.board = withAnimal(player.board, key, state.draftedToken);
    player.lastTokenKey = key;
    const brought = pointsText(before, landPoints(player, cards));
    const cone = !tile.keystone ? '' : brought ? ' and a pinecone' : ' and got a pinecone';
    if (tile.keystone) {
      player.natureTokens += 1;
      state.lastEvent = { id: state.nextEventId++, kind: 'keystone', animal: state.draftedToken, playerId: player.id };
    }
    pushLog(state, player.id, player.name, `found a home for ${a}${brought}${cone}.`);
    advanceTurn(state);
    return state;
  }

  if (action.type === 'discard-token') {
    if (state.turnStep !== 'place-token' || !state.draftedToken) {
      throw new Error('You have no animal to give back.');
    }
    state.tokenBag.push(state.draftedToken);
    state.tokenBag = shuffleArray(state.tokenBag, rng);
    pushLog(state, player.id, player.name, `gave ${ANIMAL_META[state.draftedToken].a} back.`);
    advanceTurn(state);
    return state;
  }

  return state;
}

// ============================================================================
// SCORING ENGINE — ALL 20 A/B/C/D + FAMILY + INTERMEDIATE + CORRIDORS
// ============================================================================

function connectedComponents(board: Record<string, PlacedTile>, animal: Animal): string[][] {
  const visited = new Set<string>();
  const groups: string[][] = [];
  for (const tile of Object.values(board)) {
    if (tile.token !== animal || visited.has(tile.key)) continue;
    const queue = [tile.key];
    visited.add(tile.key);
    const comp: string[] = [];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      comp.push(cur);
      for (const nk of getNeighborKeys(cur)) {
        if (!visited.has(nk) && board[nk]?.token === animal) {
          visited.add(nk);
          queue.push(nk);
        }
      }
    }
    groups.push(comp);
  }
  return groups;
}

function tableScore(table: number[], n: number): number {
  if (n <= 0) return 0;
  return table[Math.min(n, table.length - 1)];
}

export function scoreBear(board: Record<string, PlacedTile>, variant: ScoringVariant): number {
  const groups = connectedComponents(board, 'bear');
  if (variant === 'family') {
    return groups.reduce((sum, g) => sum + (g.length === 1 ? 2 : g.length === 2 ? 5 : 9), 0);
  }
  if (variant === 'A') {
    const pairs = groups.filter((g) => g.length === 2).length;
    return tableScore([0, 4, 11, 19, 27], pairs);
  }
  if (variant === 'B') {
    return groups.filter((g) => g.length === 3).length * 10;
  }
  if (variant === 'C') {
    let s = 0;
    const seen = new Set<number>();
    for (const g of groups) {
      if (g.length === 1) { s += 2; seen.add(1); }
      else if (g.length === 2) { s += 5; seen.add(2); }
      else if (g.length === 3) { s += 8; seen.add(3); }
    }
    return s + (seen.size === 3 ? 3 : 0);
  }
  if (variant === 'D') {
    let s = 0;
    for (const g of groups) {
      if (g.length === 2) s += 5;
      else if (g.length === 3) s += 8;
      else if (g.length === 4) s += 13;
    }
    return s;
  }
  // Intermediate: Equal Groups — choose best single isolated group size (1..4)
  const pts = [0, 2, 5, 9, 13];
  let best = 0;
  for (let size = 1; size <= 4; size++) {
    const cnt = groups.filter((g) => g.length === size).length;
    best = Math.max(best, cnt * pts[size]);
  }
  return best;
}

function getAllLineGroups(comp: string[]): { keys: string[]; pts: number }[] {
  const set = new Set(comp);
  const res: { keys: string[]; pts: number }[] = [];
  const linePts = [0, 2, 5, 9, 13];
  // singletons
  for (const k of comp) res.push({ keys: [k], pts: 2 });
  // 3 undirected axes: E (dir 1), SE (dir 2), SW (dir 3)
  for (const k of comp) {
    const { q, r } = parseCoordKey(k);
    for (let d = 0; d < 3; d++) {
      const dir = HEX_DIRS[d];
      const line: string[] = [k];
      for (let len = 2; len <= 4; len++) {
        const nk = coordKey(q + dir.q * (len - 1), r + dir.r * (len - 1));
        if (!set.has(nk)) break;
        line.push(nk);
        res.push({ keys: [...line], pts: linePts[len] });
      }
    }
  }
  return res;
}

function getAllFormationGroups(comp: string[]): { keys: string[]; pts: number }[] {
  const set = new Set(comp);
  const shapes: { keys: string[]; pts: number }[] = [];
  for (const k of comp) {
    shapes.push({ keys: [k], pts: 2 });
    const { q, r } = parseCoordKey(k);
    // Pairs (3 axes)
    for (let d = 0; d < 3; d++) {
      const k2 = coordKey(q + HEX_DIRS[d].q, r + HEX_DIRS[d].r);
      if (set.has(k2)) shapes.push({ keys: [k, k2], pts: 5 });
    }
    // Triangles of 3 (each corner k + consecutive neighbor pair d, d+1)
    for (let d = 0; d < 6; d++) {
      const n1 = coordKey(q + HEX_DIRS[d].q, r + HEX_DIRS[d].r);
      const n2 = coordKey(q + HEX_DIRS[(d + 1) % 6].q, r + HEX_DIRS[(d + 1) % 6].r);
      if (set.has(n1) && set.has(n2)) {
        shapes.push({ keys: [k, n1, n2].sort(), pts: 9 });
      }
    }
    // Diamonds of 4 (two adjacent triangles sharing k..n2) + 4-fans (k + 3 consecutive neighbors)
    for (let d = 0; d < 6; d++) {
      const d1 = HEX_DIRS[d];
      const d2 = HEX_DIRS[(d + 1) % 6];
      const d3 = HEX_DIRS[(d + 2) % 6];
      const n1 = coordKey(q + d1.q, r + d1.r);
      const n2 = coordKey(q + d2.q, r + d2.r);
      const far = coordKey(q + d1.q + d2.q, r + d1.r + d2.r);
      if (set.has(n1) && set.has(n2) && set.has(far)) {
        shapes.push({ keys: [k, n1, n2, far].sort(), pts: 13 });
      }
      const n3 = coordKey(q + d3.q, r + d3.r);
      if (set.has(n1) && set.has(n2) && set.has(n3)) {
        shapes.push({ keys: [k, n1, n2, n3].sort(), pts: 13 });
      }
    }
  }
  // deduplicate
  const uniq = new Map<string, { keys: string[]; pts: number }>();
  for (const sh of shapes) {
    const sig = sh.keys.join('|');
    const prev = uniq.get(sig);
    if (!prev || sh.pts > prev.pts) uniq.set(sig, sh);
  }
  return Array.from(uniq.values());
}

function getAllRingGroups(comp: string[]): { keys: string[]; pts: number }[] {
  const set = new Set(comp);
  const ringPts = [0, 2, 5, 8, 12, 16, 21];
  const uniq = new Map<string, { keys: string[]; pts: number }>();
  // Every elk as singleton
  for (const k of comp) uniq.set(k, { keys: [k], pts: 2 });
  // Check every center hex adjacent to at least 2 elk in comp
  const centers = new Set<string>();
  for (const k of comp) {
    for (const nk of getNeighborKeys(k)) centers.add(nk);
  }
  for (const c of centers) {
    const ring = getNeighborKeys(c).map((nk) => set.has(nk));
    for (let len = 2; len <= 6; len++) {
      for (let start = 0; start < 6; start++) {
        if (len === 6 && start > 0) break;
        const keys: string[] = [];
        let ok = true;
        const nks = getNeighborKeys(c);
        for (let i = 0; i < len; i++) {
          const nk = nks[(start + i) % 6];
          if (!ring[(start + i) % 6]) { ok = false; break; }
          keys.push(nk);
        }
        if (ok) {
          const sorted = [...keys].sort();
          uniq.set(sorted.join('|'), { keys: sorted, pts: ringPts[len] });
        }
      }
    }
  }
  return Array.from(uniq.values());
}

/**
 * The most points from groups that share no animal. Bring a candidate for every animal that may stay alone.
 * It tries everything: a land holds 20 animals at most.
 */
function solveSetPacking(comp: string[], candidates: { keys: string[]; pts: number }[]): number {
  const n = comp.length;
  if (n === 0) return 0;
  const idxMap = new Map<string, number>();
  comp.forEach((k, i) => idxMap.set(k, i));

  const byFirst: { mask: number; pts: number }[][] = Array.from({ length: n }, () => []);
  for (const c of candidates) {
    let mask = 0;
    for (const k of c.keys) mask |= 1 << idxMap.get(k)!;
    const first = c.keys.reduce((m, k) => Math.min(m, idxMap.get(k)!), n);
    byFirst[first].push({ mask, pts: c.pts });
  }
  // Sort descending by pts for better pruning
  for (const arr of byFirst) arr.sort((a, b) => b.pts - a.pts);

  const memo = new Map<number, number>();
  const dfs = (usedMask: number): number => {
    const cached = memo.get(usedMask);
    if (cached !== undefined) return cached;
    // Find lowest unused bit
    let first = -1;
    for (let i = 0; i < n; i++) {
      if ((usedMask & (1 << i)) === 0) { first = i; break; }
    }
    if (first === -1) return 0;
    let best = 0;
    for (const opt of byFirst[first]) {
      if ((usedMask & opt.mask) === 0) {
        best = Math.max(best, opt.pts + dfs(usedMask | opt.mask));
      }
    }
    memo.set(usedMask, best);
    return best;
  };
  return dfs(0);
}

export function scoreElk(board: Record<string, PlacedTile>, variant: ScoringVariant): number {
  const groups = connectedComponents(board, 'elk');
  if (variant === 'family') {
    return groups.reduce((sum, g) => sum + (g.length === 1 ? 2 : g.length === 2 ? 5 : 9), 0);
  }
  if (variant === 'C') {
    const pts = [0, 2, 4, 7, 10, 14, 18, 23, 28];
    return groups.reduce((sum, g) => sum + tableScore(pts, g.length), 0);
  }
  if (variant === 'A') {
    return groups.reduce((sum, g) => sum + solveSetPacking(g, getAllLineGroups(g)), 0);
  }
  if (variant === 'B') {
    return groups.reduce((sum, g) => sum + solveSetPacking(g, getAllFormationGroups(g)), 0);
  }
  if (variant === 'D') {
    return groups.reduce((sum, g) => sum + solveSetPacking(g, getAllRingGroups(g)), 0);
  }
  // Intermediate: Oriented Pairs — max disjoint pairs all sharing one of the 3 hex axes
  let best = 0;
  const allElk = Object.values(board).filter((t) => t.token === 'elk').map((t) => t.key);
  const elkSet = new Set(allElk);
  const pairPts = [0, 5, 12, 20, 29];
  for (let d = 0; d < 3; d++) {
    const dir = HEX_DIRS[d];
    const used = new Set<string>();
    let pairs = 0;
    // Traverse lines along axis d so greedy optimal matching on paths gives exact max matching!
    const sorted = [...allElk].sort((a, b) => {
      const ca = parseCoordKey(a);
      const cb = parseCoordKey(b);
      return ca.q - cb.q || ca.r - cb.r;
    });
    for (const k of sorted) {
      if (used.has(k)) continue;
      const { q, r } = parseCoordKey(k);
      const nk = coordKey(q + dir.q, r + dir.r);
      if (elkSet.has(nk) && !used.has(nk)) {
        used.add(k);
        used.add(nk);
        pairs += 1;
      }
    }
    best = Math.max(best, tableScore(pairPts, pairs));
  }
  return best;
}

export function scoreSalmon(board: Record<string, PlacedTile>, variant: ScoringVariant): number {
  const groups = connectedComponents(board, 'salmon');
  if (variant === 'family') {
    return groups.reduce((sum, g) => sum + (g.length === 1 ? 2 : g.length === 2 ? 5 : 9), 0);
  }
  let total = 0;
  for (const g of groups) {
    // A run: no salmon touches more than two others. Three in a triangle are one as well (rulebook, page 11).
    const isRun = g.every((k) => getNeighborKeys(k).filter((nk) => board[nk]?.token === 'salmon').length <= 2);
    if (!isRun) continue;

    if (variant === 'A') {
      total += tableScore([0, 2, 5, 8, 12, 16, 20, 25], g.length);
    } else if (variant === 'B') {
      total += tableScore([0, 2, 4, 9, 11, 17], g.length);
    } else if (variant === 'C') {
      if (g.length === 3) total += 10;
      else if (g.length === 4) total += 12;
      else if (g.length >= 5) total += 15;
    } else if (variant === 'D') {
      if (g.length >= 3) {
        const adjAnimals = new Set<string>();
        for (const k of g) {
          for (const nk of getNeighborKeys(k)) {
            const nt = board[nk]?.token;
            if (nt && nt !== 'salmon') adjAnimals.add(nk);
          }
        }
        total += g.length + adjAnimals.size;
      }
    } else if (variant === 'intermediate') {
      // Gathering: every group of other animals beside a run of 3 or more, by its size
      if (g.length >= 3) {
        const beside = new Set(g.flatMap(getNeighborKeys));
        for (const animal of ALL_ANIMALS) {
          if (animal === 'salmon') continue;
          for (const group of connectedComponents(board, animal)) {
            if (group.some((k) => beside.has(k))) total += tableScore([0, 1, 3, 5], group.length);
          }
        }
      }
    }
  }
  return total;
}

export function scoreFox(board: Record<string, PlacedTile>, variant: ScoringVariant): number {
  if (variant === 'family') {
    return connectedComponents(board, 'fox').reduce(
      (sum, g) => sum + (g.length === 1 ? 2 : g.length === 2 ? 5 : 9),
      0
    );
  }
  const foxes = Object.values(board).filter((t) => t.token === 'fox');
  if (variant === 'D') {
    // Dynamic Duos: pairs of adjacent foxes, each fox in one pair at most
    const foxKeys = foxes.map((f) => f.key);
    const foxSet = new Set(foxKeys);
    const pairList: { keys: [string, string]; pts: number }[] = [];
    for (const fk of foxKeys) {
      for (const nk of getNeighborKeys(fk)) {
        if (foxSet.has(nk) && fk < nk) {
          const counts = new Map<Animal, number>();
          const seenTiles = new Set<string>();
          for (const side of [fk, nk]) {
            for (const adj of getNeighborKeys(side)) {
              if (seenTiles.has(adj)) continue;
              seenTiles.add(adj);
              const t = board[adj]?.token;
              if (t && t !== 'fox') counts.set(t, (counts.get(t) ?? 0) + 1);
            }
          }
          let pairs = 0;
          for (const c of counts.values()) if (c >= 2) pairs += 1;
          pairList.push({ keys: [fk, nk], pts: tableScore([0, 5, 7, 9, 11], pairs) });
        }
      }
    }
    return solveSetPacking(foxKeys, [...pairList, ...foxKeys.map((k) => ({ keys: [k], pts: 0 }))]);
  }

  let total = 0;
  for (const f of foxes) {
    const counts = new Map<Animal, number>();
    for (const nk of getNeighborKeys(f.key)) {
      const t = board[nk]?.token;
      if (t) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    if (variant === 'A') {
      total += counts.size; // Foxes count!
    } else if (variant === 'B') {
      let pairs = 0;
      for (const [an, cnt] of counts.entries()) {
        if (an !== 'fox' && cnt >= 2) pairs += 1;
      }
      total += tableScore([0, 3, 5, 7], pairs);
    } else if (variant === 'C') {
      let best = 0;
      for (const [an, cnt] of counts.entries()) {
        if (an !== 'fox') best = Math.max(best, cnt);
      }
      total += best;
    } else if (variant === 'intermediate') {
      // Nearby Diversity: 1 pt per single, 2 pts per pair, 2 pts per triple+ of unique non-Fox species
      for (const [an, cnt] of counts.entries()) {
        if (an !== 'fox') total += cnt >= 2 ? 2 : 1;
      }
    }
  }
  return total;
}

function hasLineOfSight(board: Record<string, PlacedTile>, fromKey: string, dirIdx: number): string | null {
  const { q, r } = parseCoordKey(fromKey);
  const d = HEX_DIRS[dirIdx];
  // Nobody sees past a hawk that sits right there.
  if (board[coordKey(q + d.q, r + d.r)]?.token === 'hawk') return null;
  for (let step = 2; step <= 25; step++) {
    const k = coordKey(q + d.q * step, r + d.r * step);
    const tile = board[k];
    if (!tile) {
      // Check if we passed beyond the map completely
      let anyFurther = false;
      for (let s2 = step + 1; s2 <= step + 8; s2++) {
        if (board[coordKey(q + d.q * s2, r + d.r * s2)]) { anyFurther = true; break; }
      }
      if (!anyFurther) return null;
      continue;
    }
    if (tile.token === 'hawk') {
      // Must be unobstructed (no hawk strictly between) — we return first hawk encountered
      return k;
    }
  }
  return null;
}

export function scoreHawk(board: Record<string, PlacedTile>, variant: ScoringVariant): number {
  if (variant === 'family') {
    return connectedComponents(board, 'hawk').reduce(
      (sum, g) => sum + (g.length === 1 ? 2 : g.length === 2 ? 5 : 9),
      0
    );
  }
  const hawks = Object.values(board).filter((t) => t.token === 'hawk');
  const isolated = hawks.filter((h) => !getNeighborKeys(h.key).some((nk) => board[nk]?.token === 'hawk'));

  if (variant === 'A') {
    return tableScore([0, 2, 5, 8, 11, 14, 18, 22, 26], isolated.length);
  }
  if (variant === 'B') {
    const connected = isolated.filter((h) =>
      HEX_DIRS.some((_, d) => hasLineOfSight(board, h.key, d) !== null)
    ).length;
    return tableScore([0, 0, 5, 9, 12, 16, 20, 24, 28], connected);
  }
  if (variant === 'C') {
    let lines = 0;
    for (const h of hawks) {
      // Only check first 3 directions so each line is counted once
      for (let d = 0; d < 3; d++) {
        if (hasLineOfSight(board, h.key, d) !== null) lines += 1;
      }
    }
    return lines * 3;
  }
  if (variant === 'D') {
    // Territorial: match pairs of non-adjacent hawks along a line of sight; score unique animals strictly between
    const hawkKeys = hawks.map((h) => h.key);
    const pairs: { keys: [string, string]; pts: number }[] = [];
    for (const h of hawks) {
      const { q, r } = parseCoordKey(h.key);
      for (let d = 0; d < 3; d++) {
        const target = hasLineOfSight(board, h.key, d);
        if (!target) continue;
        const species = new Set<Animal>();
        const tc = parseCoordKey(target);
        const steps = Math.max(Math.abs(tc.q - q), Math.abs(tc.r - r));
        for (let i = 1; i < steps; i++) {
          const mid = board[coordKey(q + HEX_DIRS[d].q * i, r + HEX_DIRS[d].r * i)];
          if (mid?.token) species.add(mid.token);
        }
        pairs.push({ keys: [h.key, target], pts: tableScore([0, 4, 7, 9], species.size) });
      }
    }
    return solveSetPacking(hawkKeys, [...pairs, ...hawkKeys.map((k) => ({ keys: [k], pts: 0 }))]);
  }
  // Intermediate: On the Edge — total unique unoccupied spaces (no tile) adjacent to all hawks
  const emptyAdj = new Set<string>();
  for (const h of hawks) {
    for (const nk of getNeighborKeys(h.key)) {
      if (!board[nk]) emptyAdj.add(nk);
    }
  }
  const c = emptyAdj.size;
  if (c >= 30) return 27;
  if (c >= 25) return 22;
  if (c >= 20) return 18;
  if (c >= 16) return 14;
  if (c >= 12) return 10;
  if (c >= 9) return 7;
  if (c >= 6) return 4;
  if (c >= 3) return 2;
  return 0;
}

export function scoreAnimal(board: Record<string, PlacedTile>, animal: Animal, variant: ScoringVariant): number {
  switch (animal) {
    case 'bear': return scoreBear(board, variant);
    case 'elk': return scoreElk(board, variant);
    case 'salmon': return scoreSalmon(board, variant);
    case 'fox': return scoreFox(board, variant);
    case 'hawk': return scoreHawk(board, variant);
  }
}

/** Largest contiguous habitat corridor by matching edge-to-edge touching hexes. */
export function largestHabitatCorridor(board: Record<string, PlacedTile>, habitat: Habitat): number {
  const tiles = Object.values(board).filter((t) => t.edges.includes(habitat));
  const visited = new Set<string>();
  let best = 0;

  for (const start of tiles) {
    if (visited.has(start.key)) continue;
    const q = [start.key];
    visited.add(start.key);
    let size = 0;
    while (q.length > 0) {
      const curKey = q.shift()!;
      const cur = board[curKey];
      size += 1;
      for (let d = 0; d < 6; d++) {
        if (cur.edges[d] !== habitat) continue;
        const nk = coordKey(cur.q + HEX_DIRS[d].q, cur.r + HEX_DIRS[d].r);
        const nb = board[nk];
        if (!nb || visited.has(nk)) continue;
        const opp = (d + 3) % 6;
        if (nb.edges[opp] === habitat) {
          visited.add(nk);
          q.push(nk);
        }
      }
    }
    if (size > best) best = size;
  }
  return best;
}

/** Every point a land is worth right now, kind by kind. Only the bonus for the biggest lands is missing. */
export function landPoints({ board, natureTokens }: Pick<CascadiaPlayer, 'board' | 'natureTokens'>, cards: Record<Animal, ScoringVariant>): Points {
  const points = { pinecone: natureTokens } as Points;
  for (const animal of ALL_ANIMALS) points[animal] = scoreAnimal(board, animal, cards[animal]);
  for (const habitat of ALL_HABITATS) points[habitat] = largestHabitatCorridor(board, habitat);
  return points;
}

/** The same after the final scoring, with that bonus. */
export function finalPoints({ animals, habitats, natureTokens }: PlayerScoreBreakdown): Points {
  const points = { ...animals, pinecone: natureTokens } as Points;
  for (const habitat of ALL_HABITATS) points[habitat] = habitats[habitat].size + habitats[habitat].majorityBonus;
  return points;
}

export const sumPoints = (points: Partial<Points>): number => Object.values(points).reduce((sum, n) => sum + n, 0);

/** The kinds of points that are not the same as before, and by how much. */
export function pointChanges(before: Points, after: Points): Partial<Points> {
  const changes: Partial<Points> = {};
  for (const kind of Object.keys(after) as PointKind[]) {
    if (after[kind] !== before[kind]) changes[kind] = after[kind] - before[kind];
  }
  return changes;
}

/** What the last turn of a player has brought, or null before the first one. */
export function lastTurnChanges(player: CascadiaPlayer, cards: Record<Animal, ScoringVariant>): Partial<Points> | null {
  const { board, natureTokens, lastTileKey, lastTokenKey, lastPineconeSpent = 0 } = player;
  if (!lastTileKey || !board[lastTileKey]) return null;
  const before = { ...board };
  if (lastTokenKey && before[lastTokenKey]) before[lastTokenKey] = { ...before[lastTokenKey], token: null };
  delete before[lastTileKey];
  const cone = (lastTokenKey && board[lastTokenKey]?.keystone ? 1 : 0) - lastPineconeSpent;
  return pointChanges(landPoints({ board: before, natureTokens: natureTokens - cone }, cards), landPoints(player, cards));
}

export function scoreCascadiaGame(state: CascadiaState): PlayerScoreBreakdown[] {
  const playerCount = state.players.length;
  const bases = state.players.map((p) => {
    const animals: Record<Animal, number> = {
      bear: scoreAnimal(p.board, 'bear', state.scoringConfig.cards.bear),
      elk: scoreAnimal(p.board, 'elk', state.scoringConfig.cards.elk),
      salmon: scoreAnimal(p.board, 'salmon', state.scoringConfig.cards.salmon),
      hawk: scoreAnimal(p.board, 'hawk', state.scoringConfig.cards.hawk),
      fox: scoreAnimal(p.board, 'fox', state.scoringConfig.cards.fox),
    };
    const habitats = {} as Record<Habitat, CorridorBreakdown>;
    for (const h of ALL_HABITATS) {
      habitats[h] = { habitat: h, size: largestHabitatCorridor(p.board, h), majorityBonus: 0 };
    }
    return { p, animals, habitats };
  });

  // Compute habitat corridor majority bonuses
  for (const h of ALL_HABITATS) {
    const sizes = bases.map((b, idx) => ({ idx, size: b.habitats[h].size })).sort((a, b) => b.size - a.size);
    if (playerCount === 1) {
      if (sizes[0].size >= 7) bases[0].habitats[h].majorityBonus = 2;
    } else if (playerCount === 2) {
      const top = sizes[0].size;
      if (top === 0) continue;
      const firsts = sizes.filter((x) => x.size === top);
      if (firsts.length === 1) {
        bases[firsts[0].idx].habitats[h].majorityBonus = 2;
      } else {
        for (const f of firsts) bases[f.idx].habitats[h].majorityBonus = 1;
      }
    } else {
      // 3-4 players: 1st = 3, 2nd = 1. Two share the 1st place: 2 each, three or four: 1 each, and nothing for the 2nd.
      const top = sizes[0].size;
      if (top === 0) continue;
      const firsts = sizes.filter((x) => x.size === top);
      if (firsts.length === 1) {
        bases[firsts[0].idx].habitats[h].majorityBonus = 3;
        const rest = sizes.slice(1);
        const sec = rest[0]?.size ?? 0;
        if (sec > 0) {
          const seconds = rest.filter((x) => x.size === sec);
          if (seconds.length === 1) {
            bases[seconds[0].idx].habitats[h].majorityBonus = 1;
          }
        }
      } else {
        for (const f of firsts) bases[f.idx].habitats[h].majorityBonus = firsts.length === 2 ? 2 : 1;
      }
    }
  }

  return bases.map(({ p, animals, habitats }) => {
    const animalTotal = ALL_ANIMALS.reduce((s, a) => s + animals[a], 0);
    const habitatBaseTotal = ALL_HABITATS.reduce((s, h) => s + habitats[h].size, 0);
    const habitatBonusTotal = ALL_HABITATS.reduce((s, h) => s + habitats[h].majorityBonus, 0);
    return {
      playerId: p.id,
      name: p.name,
      animals,
      animalTotal,
      habitats,
      habitatBaseTotal,
      habitatBonusTotal,
      natureTokens: p.natureTokens,
      total: animalTotal + habitatBaseTotal + habitatBonusTotal + p.natureTokens,
    };
  });
}
