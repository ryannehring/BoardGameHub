import { createSeededRng, shuffleArray } from '../../hub/random';
import { ALL_ANIMALS, ALL_HABITATS } from './assets';
import { HABITAT_TILES, HEX_DIRS, STARTER_TILES, getScoringCard } from './data';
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
  HexEdges,
  MarketPair,
  PlacedTile,
  PlayerScoreBreakdown,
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

function pushLog(state: CascadiaState, playerId: string, playerName: string, text: string): void {
  state.log.push({
    id: state.nextLogId++,
    turn: state.round,
    playerId,
    playerName,
    text,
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

/** Draw tokens into empty market slots and automatically clear 4-of-a-kind overpopulations safely. */
function refillMarket(state: CascadiaState, rng: () => number, allowAutoWipe = true): void {
  for (let i = 0; i < 4; i++) {
    if (state.market[i].tileDefId === null && state.tileBag.length > 0) {
      state.market[i].tileDefId = state.tileBag.pop()!;
    }
    if (state.market[i].token === null && state.tokenBag.length > 0) {
      state.market[i].token = state.tokenBag.pop()!;
    }
  }
  if (!allowAutoWipe) return;
  let guard = 0;
  while (guard++ < 12) {
    const over = getMarketOverpopulation(state.market);
    if (!over || over.count < 4) break;
    // Check that bag has enough tokens to avoid infinite loop when bag is mostly one species
    const remaining = new Set(state.tokenBag);
    if (remaining.size <= 1) break;
    const removed = over.animal;
    for (let i = 0; i < 4; i++) {
      state.market[i].token = null;
    }
    // Draw 4 replacements first, then return the 4 wiped tokens to the bag and reshuffle
    const nextTokens: Animal[] = [];
    for (let i = 0; i < 4; i++) {
      if (state.tokenBag.length > 0) {
        nextTokens.push(state.tokenBag.pop()!);
      }
    }
    for (let i = 0; i < 4; i++) {
      state.market[i].token = nextTokens[i] ?? null;
    }
    for (let i = 0; i < 4; i++) {
      state.tokenBag.push(removed);
    }
    state.tokenBag = shuffleArray(state.tokenBag, rng);
    state.lastEvent = {
      id: state.nextEventId++,
      kind: 'overpopulation',
      title: 'Overpopulation of 4!',
      summary: `Four ${removed[0].toUpperCase() + removed.slice(1)} tokens appeared in the market and were replaced automatically.`,
      animal: removed,
    };
    pushLog(state, 'system', 'Market', `Overpopulation of 4 ${removed} tokens — all 4 replaced and returned to the bag.`);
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

  refillMarket(state, rng, true);
  pushLog(
    state,
    'system',
    'Setup',
    `Dealt ${seats.length} starter habitat${seats.length === 1 ? '' : 's'} and ${tilesNeeded} tiles (${scoringMode === 'family' ? 'Family Variant' : scoringMode === 'intermediate' ? 'Intermediate Cards' : Object.values(scoringConfig.cards).join('/')}).`
  );
  return state;
}

function advanceTurn(state: CascadiaState): void {
  const rng = createSeededRng((state.seed + state.round * 7919 + state.activePlayerIndex * 104729 + state.nextLogId * 31) | 0).next;
  state.usedOptionalWipeThisTurn = false;
  state.natureDecoupleActive = false;
  state.draftedTileDefId = null;
  state.draftedToken = null;
  state.draftedTileSlot = null;
  state.draftedTokenSlot = null;
  state.turnStep = 'draft';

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
      const winNames = state.winners
        .map((id) => state.players.find((p) => p.id === id)?.name ?? id)
        .join(' & ');
      state.lastEvent = {
        id: state.nextEventId++,
        kind: 'game-over',
        title: 'Final Harmony Scored!',
        summary: `${winNames} won with ${topScore} points!`,
      };
      pushLog(state, 'system', 'End', `Final scoring complete — ${winNames} win${state.winners.length === 1 ? 's' : ''} with ${topScore} pts!`);
      return;
    }
    state.round += 1;
  }
  state.activePlayerIndex = nextIdx;
  refillMarket(state, rng, true);
}

export function applyCascadiaAction(prev: CascadiaState, action: CascadiaAction): CascadiaState {
  if (prev.phase !== 'playing') {
    throw new Error('The game has already ended.');
  }
  const state: CascadiaState = JSON.parse(JSON.stringify(prev));
  const player = state.players[state.activePlayerIndex];
  const rng = createSeededRng((state.seed + state.nextLogId * 9973 + state.round * 131 + state.activePlayerIndex * 17) | 0).next;

  if (action.type === 'wipe-overpopulation') {
    if (state.turnStep !== 'draft') throw new Error('You can only clear overpopulation before drafting.');
    if (state.usedOptionalWipeThisTurn) throw new Error('You already cleared a 3-of-a-kind overpopulation this turn.');
    const over = getMarketOverpopulation(state.market);
    if (!over || over.count !== 3) throw new Error('There is no 3-of-a-kind overpopulation to clear.');
    const oldTokens = over.slots.map((i) => state.market[i].token!);
    const drawn: Animal[] = [];
    for (let i = 0; i < over.slots.length; i++) {
      if (state.tokenBag.length > 0) drawn.push(state.tokenBag.pop()!);
    }
    over.slots.forEach((slotIdx, i) => {
      state.market[slotIdx].token = drawn[i] ?? null;
    });
    for (const t of oldTokens) state.tokenBag.push(t);
    state.tokenBag = shuffleArray(state.tokenBag, rng);
    state.usedOptionalWipeThisTurn = true;
    pushLog(state, player.id, player.name, `cleared the 3 ${over.animal} overpopulation and drew replacements.`);
    // Check if wiping created a 4-of-a-kind
    refillMarket(state, rng, true);
    return state;
  }

  if (action.type === 'use-nature-wipe') {
    if (state.turnStep !== 'draft') throw new Error('You can only spend a Nature Token to replace wildlife before drafting.');
    if (player.natureTokens < 1) throw new Error('No Nature Tokens available.');
    const uniqueSlots = Array.from(new Set(action.slots)).filter((s) => s >= 0 && s < 4 && state.market[s].token !== null);
    if (uniqueSlots.length === 0) throw new Error('Select at least one wildlife token to replace.');
    player.natureTokens -= 1;
    const returned: Animal[] = [];
    for (const slot of uniqueSlots) {
      returned.push(state.market[slot].token!);
      state.market[slot].token = state.tokenBag.length > 0 ? state.tokenBag.pop()! : null;
    }
    for (const t of returned) state.tokenBag.push(t);
    state.tokenBag = shuffleArray(state.tokenBag, rng);
    pushLog(state, player.id, player.name, `spent 1 Nature Token to replace ${uniqueSlots.length} wildlife token${uniqueSlots.length === 1 ? '' : 's'}.`);
    refillMarket(state, rng, true);
    return state;
  }

  if (action.type === 'use-nature-decouple') {
    if (state.turnStep !== 'draft') throw new Error('You can only decouple a pair before drafting.');
    if (player.natureTokens < 1) throw new Error('No Nature Tokens available.');
    if (state.natureDecoupleActive) return state;
    player.natureTokens -= 1;
    state.natureDecoupleActive = true;
    pushLog(state, player.id, player.name, 'spent 1 Nature Token to pick any tile and any wildlife token.');
    return state;
  }

  if (action.type === 'cancel-nature-decouple') {
    if (state.turnStep !== 'draft' || !state.natureDecoupleActive) return state;
    player.natureTokens += 1;
    state.natureDecoupleActive = false;
    return state;
  }

  if (action.type === 'draft-pair') {
    if (state.turnStep !== 'draft') throw new Error('A pair has already been drafted this turn.');
    const { tileSlot, tokenSlot } = action;
    if (tileSlot < 0 || tileSlot > 3 || tokenSlot < 0 || tokenSlot > 3) throw new Error('Invalid market slot.');
    if (!state.natureDecoupleActive && tileSlot !== tokenSlot) {
      throw new Error('Spend a Nature Token to take a tile and wildlife token from different columns.');
    }
    const tileId = state.market[tileSlot].tileDefId;
    const tok = state.market[tokenSlot].token;
    if (tileId === null || tok === null) throw new Error('That market slot is empty.');
    state.draftedTileDefId = tileId;
    state.draftedToken = tok;
    state.draftedTileSlot = tileSlot;
    state.draftedTokenSlot = tokenSlot;
    state.market[tileSlot].tileDefId = null;
    state.market[tokenSlot].token = null;
    state.turnStep = 'place-tile';
    pushLog(state, player.id, player.name, `drafted tile #${tileId} and a ${tok} token${tileSlot !== tokenSlot ? ' (decoupled)' : ''}.`);
    return state;
  }

  if (action.type === 'place-tile') {
    if (state.turnStep !== 'place-tile' || state.draftedTileDefId === null) {
      throw new Error('Draft a tile before placing it.');
    }
    const key = coordKey(action.q, action.r);
    if (player.board[key]) throw new Error('That hex is already occupied.');
    const adjacent = getNeighbors(action.q, action.r).some((n) => Boolean(player.board[coordKey(n.q, n.r)]));
    if (!adjacent) throw new Error('New tiles must be placed adjacent to an existing tile.');
    const def = HABITAT_TILES[state.draftedTileDefId];
    const rot = ((action.rotation % 6) + 6) % 6;
    player.board[key] = {
      key,
      q: action.q,
      r: action.r,
      tileDefId: def.id,
      isStarter: false,
      rotation: rot,
      edges: rotateEdges(def.edges, rot),
      animals: [...def.animals],
      keystone: def.keystone,
      image: def.image,
      token: null,
    };
    player.lastTileKey = key;
    state.turnStep = 'place-token';
    pushLog(state, player.id, player.name, `placed tile #${def.id} at (${action.q}, ${action.r}).`);
    return state;
  }

  if (action.type === 'place-token') {
    if (state.turnStep !== 'place-token' || !state.draftedToken) {
      throw new Error('Place your drafted tile before placing the wildlife token.');
    }
    const key = coordKey(action.q, action.r);
    const tile = player.board[key];
    if (!tile) throw new Error('Select a tile on your map.');
    if (tile.token !== null) throw new Error('That tile already holds a wildlife token.');
    if (!tile.animals.includes(state.draftedToken)) {
      throw new Error(`That tile cannot host a ${state.draftedToken}.`);
    }
    tile.token = state.draftedToken;
    player.lastTokenKey = key;
    if (tile.keystone) {
      player.natureTokens += 1;
      state.lastEvent = {
        id: state.nextEventId++,
        kind: 'keystone',
        title: 'Keystone Nature Token!',
        summary: `${player.name} placed a ${state.draftedToken} on a Keystone tile and gained +1 Nature Token.`,
        animal: state.draftedToken,
        playerId: player.id,
      };
      pushLog(state, player.id, player.name, `placed ${state.draftedToken} on a Keystone tile at (${action.q}, ${action.r}) — gained +1 Nature Token!`);
    } else {
      pushLog(state, player.id, player.name, `placed ${state.draftedToken} at (${action.q}, ${action.r}).`);
    }
    advanceTurn(state);
    return state;
  }

  if (action.type === 'discard-token') {
    if (state.turnStep !== 'place-token' || !state.draftedToken) {
      throw new Error('No wildlife token to return.');
    }
    const tok = state.draftedToken;
    state.tokenBag.push(tok);
    state.tokenBag = shuffleArray(state.tokenBag, rng);
    pushLog(state, player.id, player.name, `returned the ${tok} token to the bag.`);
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

/** Exact DP/backtracking packing over a connected Elk component to maximize non-overlapping formations. */
function maxElkComponentScore(
  comp: string[],
  scorer: (compSet: Set<string>, remaining: Set<string>) => number
): number {
  const set = new Set(comp);
  return scorer(set, new Set(comp));
}

function getAllLineGroups(comp: string[], board: Record<string, PlacedTile>): { keys: string[]; pts: number }[] {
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
  void board;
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

function solveSetPacking(comp: string[], candidates: { keys: string[]; pts: number }[]): number {
  const n = comp.length;
  if (n === 0) return 0;
  if (n === 1) return 2;
  const idxMap = new Map<string, number>();
  comp.forEach((k, i) => idxMap.set(k, i));

  // For larger components (> 16), use fast greedy-with-restarts fallback (rare in 20-turn game)
  if (n > 16) {
    const sorted = [...candidates].sort((a, b) => b.pts / b.keys.length - a.pts / a.keys.length || b.pts - a.pts);
    const used = new Set<string>();
    let total = 0;
    for (const c of sorted) {
      if (c.keys.every((k) => !used.has(k))) {
        total += c.pts;
        c.keys.forEach((k) => used.add(k));
      }
    }
    return total;
  }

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
    return groups.reduce((sum, g) => sum + solveSetPacking(g, getAllLineGroups(g, board)), 0);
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
  void maxElkComponentScore;
  return best;
}

export function scoreSalmon(board: Record<string, PlacedTile>, variant: ScoringVariant): number {
  const groups = connectedComponents(board, 'salmon');
  if (variant === 'family') {
    return groups.reduce((sum, g) => sum + (g.length === 1 ? 2 : g.length === 2 ? 5 : 9), 0);
  }
  let total = 0;
  for (const g of groups) {
    // Valid run: NO salmon in the component has >2 salmon neighbors (so it's a path, not branching/cluster)
    const isValidRun = g.every((k) => {
      const sn = getNeighborKeys(k).filter((nk) => board[nk]?.token === 'salmon').length;
      return sn <= 2;
    });
    // Also a ring of 3+ salmon has every degree == 2, still invalid in Cascadia (must be a non-loop run? Wait: official rule says each salmon touches at most 2, so actually loop is disallowed too since it's not a run — check edges == len - 1)
    const edgeSum = g.reduce(
      (s, k) => s + getNeighborKeys(k).filter((nk) => board[nk]?.token === 'salmon').length,
      0
    );
    const isPath = isValidRun && edgeSum === (g.length - 1) * 2;
    if (!isPath) continue;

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
      // Gathering: for each run of 3+, count each non-salmon animal type adjacent to the run
      if (g.length >= 3) {
        const counts = new Map<Animal, Set<string>>();
        for (const k of g) {
          for (const nk of getNeighborKeys(k)) {
            const nt = board[nk]?.token;
            if (nt && nt !== 'salmon') {
              const s = counts.get(nt) ?? new Set<string>();
              s.add(nk);
              counts.set(nt, s);
            }
          }
        }
        for (const set of counts.values()) {
          total += set.size === 1 ? 1 : set.size === 2 ? 3 : 5;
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
    // Dynamic Duos: score per pair of adjacent foxes (each fox in at most 1 pair? Count connected pairs greedily or max packing)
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
    return solveSetPacking(foxKeys, pairList);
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
    return solveSetPacking(hawkKeys, pairs);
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
      // 3-4 players: 1st = 3, 2nd = 1; tie for 1st = 2 each (0 for 2nd); tie for 2nd = 0 each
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
        for (const f of firsts) bases[f.idx].habitats[h].majorityBonus = 2;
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

export function describeScoringConfig(cfg: CascadiaScoringConfig): string {
  if (cfg.mode === 'family') return 'Family Variant (all animals score connected groups)';
  if (cfg.mode === 'intermediate') return 'Intermediate Set (Equal / Oriented / Gathering / Edge / Diversity)';
  return ALL_ANIMALS.map((a) => `${a[0].toUpperCase() + a.slice(1)} ${getScoringCard(a, cfg.cards[a]).variant}`).join(' · ');
}
