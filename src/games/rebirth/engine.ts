import { createSeededRng, generateCryptoSeed, resolveGameSeed, shuffleArray } from '../../hub/random';
import { distinctNames } from '../../hub/words';
import { CLANS } from './assets';
import { mapById } from './maps';
import {
  IRELAND_MISSIONS,
  SCOTLAND_MISSIONS,
  evaluateIrelandMission,
  evaluateScotlandMission,
  irelandMissionById,
  isSettlementTile,
  scotlandMissionById,
  tileInfluence,
  tileLabel,
} from './missions';
import type {
  ClanId,
  CreateRebirthOptions,
  FinalScoreBreakdown,
  LogEntry,
  MoveRecord,
  PlayerState,
  RebirthAction,
  RebirthState,
  SettlementDef,
  SettlementSize,
  TileKind,
  TowerBonusId,
} from './types';

function seededShuffle<T>(state: RebirthState, items: readonly T[]): T[] {
  const rng = createSeededRng(state.rngSeed);
  const res = shuffleArray([...items], () => rng.next());
  state.rngSeed = rng.getState();
  return res;
}

function pushLog(state: RebirthState, entry: LogEntry): void {
  state.log = [entry, ...state.log].slice(0, 60);
}

export const isMove = (entry: LogEntry): entry is MoveRecord => typeof entry !== 'string';

function buildClanTiles(playerCount: number): TileKind[] {
  const tiles: TileKind[] = [];
  const farms = playerCount === 4 ? 9 : 12;
  for (let i = 0; i < farms; i++) tiles.push('energy', 'food');
  const s1Count = 3;
  const sHighCount = playerCount === 4 ? 2 : 3;
  for (let i = 0; i < s1Count; i++) tiles.push('s1');
  for (let i = 0; i < sHighCount; i++) tiles.push('s2', 's3', 's4');
  return tiles;
}

const IRELAND_TOWER_POOL: TowerBonusId[] = [
  'extra-tile', 'extra-tile', 'extra-tile', 'extra-tile',
  'set13', 'set13', 'set13',
  'draw3', 'draw3',
  'double', 'double',
  'pts3', 'pts3',
  'private-mission',
];

export const TOWER_BONUS_META: Record<TowerBonusId, { name: string; detail: string }> = {
  'extra-tile': { name: 'A second tile', detail: 'Drawn from the set-aside tiles and placed right away. Only once in a turn.' },
  draw3: { name: 'Choose from three', detail: 'Three tiles to choose from in the next turn. The other two go back into the pile.' },
  set13: { name: '13 points together', detail: 'Whoever reaches all three of these towers gets 13 points.' },
  'private-mission': { name: 'Secret mission', detail: 'A mission card that nobody else can complete. It pays its higher number at the end.' },
  double: { name: 'Double a mission', detail: 'Whoever reaches both ×2 towers chooses a public mission that will pay them double.' },
  pts3: { name: '3 points', detail: 'Paid at once.' },
};

export function createGame(options: CreateRebirthOptions): RebirthState {
  const mapId = options.mapId ?? 'scotland';
  const map = mapById(mapId);
  const seed = options.seed != null ? resolveGameSeed(options.seed) : generateCryptoSeed();
  const n = options.players.length;

  const state: RebirthState = {
    mapId,
    players: [],
    activePlayer: 0,
    phase: 'place',
    board: {},
    castleOwners: {},
    cathedralStacks: {},
    towerBonuses: {},
    scoredSettlements: [],
    scotlandDeck: [],
    publicMissions: [],
    irelandPrivateDeck: [],
    usedExtraTileThisTurn: false,
    bonusTileInHand: null,
    pendingDraw3: false,
    lastPlacedHex: null,
    log: [],
    finalScores: [],
    winners: [],
    seed,
    rngSeed: seed,
  };

  pushLog(state, `The match begins. ${options.players[0]!.name.trim() || 'Clan 1'} goes first.`);

  // Block 2-player yellow hexes with an unused clan's backs
  if (n === 2) {
    pushLog(state, 'With two players the covered spaces are out of play.');
    const usedClans = new Set(options.players.map((p) => p.clan));
    const blockerClan: ClanId = CLANS.find((c) => !usedClans.has(c)) ?? 'beige';
    for (const hex of map.hexes) {
      if (hex.blocked2P) {
        state.board[hex.id] = { clan: blockerClan, owner: -1, kind: 'blocked' };
      }
    }
  }

  // Mission Decks & Tower Bonuses
  if (mapId === 'scotland') {
    const deck: string[] = [];
    for (const m of SCOTLAND_MISSIONS) {
      for (let i = 0; i < m.copies; i++) deck.push(m.id);
    }
    state.scotlandDeck = seededShuffle(state, deck);
  } else {
    const allIreland = seededShuffle(state, IRELAND_MISSIONS.map((m) => m.id));
    state.publicMissions = allIreland.slice(0, 8).map((missionId) => ({
      missionId,
      firstWinner: null,
      laterWinners: [],
      doubledBy: [],
    }));
    state.irelandPrivateDeck = allIreland.slice(8);

    const towers = map.hexes.filter((h) => h.terrain === 'tower');
    const shuffledBonuses = seededShuffle(state, IRELAND_TOWER_POOL);
    towers.forEach((t, idx) => {
      state.towerBonuses[t.id] = shuffledBonuses[idx % shuffledBonuses.length]!;
    });
  }

  // Initialize players
  const reserveCount = mapId === 'ireland' ? 4 : 2;
  options.players.forEach((p, idx) => {
    const shuffled = seededShuffle(state, buildClanTiles(n));
    const clanBoardTiles = shuffled.slice(0, reserveCount);
    const hand = [shuffled[reserveCount]!];
    const supply = shuffled.slice(reserveCount + 1);
    const player: PlayerState = {
      id: idx,
      name: p.name.trim() || `Clan ${idx + 1}`,
      clan: p.clan,
      ai: p.ai,
      score: 0,
      hand,
      supply,
      clanBoardTiles,
      privateMissions: [],
      visitedCathedrals: [],
      visitedTowers: [],
      doublingUsed: false,
      scoredSet13: false,
    };
    state.players.push(player);
  });

  return state;
}

/* ==================== LEGAL PLACEMENT ==================== */

export function legalHexesForTile(state: RebirthState, kind: TileKind): string[] {
  const map = mapById(state.mapId);
  const empty = map.hexes.filter((h) => !state.board[h.id]);

  if (isSettlementTile(kind)) {
    return empty.filter((h) => h.terrain === 'settlement').map((h) => h.id);
  }

  if (kind === 'energy') {
    const primary = empty.filter((h) => h.terrain === 'energy' || h.terrain === 'blank');
    if (primary.length > 0) return primary.map((h) => h.id);
    // Official rulebook exception (p.2): if no Energy or Blank spaces left, may place on Food!
    return empty.filter((h) => h.terrain === 'food').map((h) => h.id);
  }

  // kind === 'food'
  const primary = empty.filter((h) => h.terrain === 'food' || h.terrain === 'blank');
  if (primary.length > 0) return primary.map((h) => h.id);
  return empty.filter((h) => h.terrain === 'energy').map((h) => h.id);
}

/* ==================== SCORING HELPERS ==================== */

function scoreFarmCluster(state: RebirthState, seat: number, startHexId: string, kind: 'energy' | 'food'): number {
  const map = mapById(state.mapId);
  const visited = new Set<string>([startHexId]);
  const q = [startHexId];
  while (q.length > 0) {
    const cur = q.shift()!;
    for (const n of map.neighbors[cur] ?? []) {
      const pt = state.board[n];
      if (pt && pt.owner === seat && pt.kind === kind && !visited.has(n)) {
        visited.add(n);
        q.push(n);
      }
    }
  }
  return visited.size;
}

/** For the most houses, the second most and so on. Prizes nobody comes in for go to the winner as well. */
const SETTLEMENT_PRIZES: Record<Exclude<SettlementSize, 'small'>, number[]> = {
  medium: [5, 3],
  large: [8, 5],
  sprawling: [12, 8, 5],
};

function scoreCompletedSettlement(state: RebirthState, settlement: SettlementDef, move: MoveRecord): void {
  if (state.scoredSettlements.includes(settlement.id)) return;
  if (!settlement.hexIds.every((id) => Boolean(state.board[id]))) return;
  state.scoredSettlements.push(settlement.id);

  const houses = new Map<number, number>();
  for (const hid of settlement.hexIds) {
    const pt = state.board[hid]!;
    if (pt.owner < 0) continue; // 2P blocked neutral tile has no influence
    houses.set(pt.owner, (houses.get(pt.owner) ?? 0) + tileInfluence(pt.kind));
  }
  if (houses.size === 0) return;

  // Tie-breaker order (rulebook p.3 & p.7):
  // Active player loses tie; further ties favor players in clockwise order from active player!
  const n = state.players.length;
  const tieRank = (seat: number): number => (seat === move.seat ? n : (seat - move.seat + n) % n);
  const ranked = [...houses].sort((a, b) => b[1] - a[1] || tieRank(a[0]) - tieRank(b[0]));

  // A small settlement pays its houses at once.
  const prizes = settlement.size === 'small' ? [ranked[0]![1]] : SETTLEMENT_PRIZES[settlement.size];
  const left = prizes.slice(ranked.length).reduce((sum, pts) => sum + pts, 0);
  const shares = ranked.map(([seat, count], rank) => ({ seat, houses: count, points: (prizes[rank] ?? 0) + (rank === 0 ? left : 0) }));
  for (const share of shares) state.players[share.seat]!.score += share.points;
  move.settlement = { id: settlement.id, shares };
}

function updateAdjacentCastles(state: RebirthState, move: MoveRecord): void {
  const { hexId, seat: activeSeat } = move;
  const map = mapById(state.mapId);
  const hexById = new Map(map.hexes.map((h) => [h.id, h]));

  for (const adjId of map.neighbors[hexId] ?? []) {
    const castle = hexById.get(adjId);
    if (!castle || castle.terrain !== 'castle') continue;

    // Count adjacent tiles & adjacent farms for every player around this castle
    const stats = state.players.map((_, seat) => {
      let total = 0;
      let farms = 0;
      for (const n of map.neighbors[castle.id] ?? []) {
        const pt = state.board[n];
        if (pt && pt.owner === seat) {
          total += 1;
          if (pt.kind === 'energy' || pt.kind === 'food') farms += 1;
        }
      }
      return { seat, total, farms };
    });

    const curOwner = state.castleOwners[castle.id];
    const activeStat = stats[activeSeat]!;

    if (curOwner === undefined) {
      if (activeStat.total > 0) {
        state.castleOwners[castle.id] = activeSeat;
        (move.castles ??= []).push({ hexId: castle.id, from: null });
      }
    } else if (curOwner !== activeSeat) {
      const ownerStat = stats[curOwner]!;
      // Takeover if strictly more total tiles, OR equal total tiles AND strictly more farms (rulebook p.4)
      const beats =
        activeStat.total > ownerStat.total ||
        (activeStat.total === ownerStat.total && activeStat.farms > ownerStat.farms);
      if (beats) {
        state.castleOwners[castle.id] = activeSeat;
        (move.castles ??= []).push({ hexId: castle.id, from: curOwner });
      }
    }
  }
}

function checkAdjacentCathedrals(state: RebirthState, move: MoveRecord): void {
  if (state.mapId !== 'scotland') return;
  const { hexId, seat } = move;
  const map = mapById(state.mapId);
  const hexById = new Map(map.hexes.map((h) => [h.id, h]));
  const player = state.players[seat]!;

  for (const adjId of map.neighbors[hexId] ?? []) {
    const cath = hexById.get(adjId);
    if (!cath || cath.terrain !== 'cathedral') continue;
    if (player.visitedCathedrals.includes(cath.id)) continue;

    player.visitedCathedrals.push(cath.id);
    if (!state.cathedralStacks[cath.id]) state.cathedralStacks[cath.id] = [];
    state.cathedralStacks[cath.id]!.push(seat);

    const drawn = state.scotlandDeck.shift();
    if (drawn) {
      player.privateMissions.push(drawn);
      (move.cathedrals ??= []).push(cath.id);
    }
  }
}

function checkIrelandPublicMissions(state: RebirthState, move: MoveRecord): void {
  if (state.mapId !== 'ireland') return;
  const { seat } = move;
  const player = state.players[seat]!;
  for (const pm of state.publicMissions) {
    if (pm.firstWinner === seat || pm.laterWinners.includes(seat)) continue;
    if (!evaluateIrelandMission(state, seat, pm.missionId)) continue;

    const def = irelandMissionById(pm.missionId);
    const doubled = pm.doubledBy.includes(seat);
    const first = pm.firstWinner === null;
    if (first) pm.firstWinner = seat;
    else pm.laterWinners.push(seat);
    const points = (first ? def.firstPoints : def.laterPoints) * (doubled ? 2 : 1);
    player.score += points;
    (move.missions ??= []).push({ id: pm.missionId, points, first, doubled });
  }
}

function checkAdjacentTowers(state: RebirthState, move: MoveRecord): boolean {
  if (state.mapId !== 'ireland') return false;
  const { hexId, seat } = move;
  const map = mapById(state.mapId);
  const hexById = new Map(map.hexes.map((h) => [h.id, h]));
  const player = state.players[seat]!;
  let openedDouble = false;

  for (const adjId of map.neighbors[hexId] ?? []) {
    const tower = hexById.get(adjId);
    if (!tower || tower.terrain !== 'tower') continue;
    if (player.visitedTowers.includes(tower.id)) continue;

    player.visitedTowers.push(tower.id);
    const bonus = state.towerBonuses[tower.id];
    if (!bonus) continue;

    const reached: NonNullable<MoveRecord['towers']>[number] = { hexId: tower.id };
    (move.towers ??= []).push(reached);
    const ofKind = () => player.visitedTowers.filter((tid) => state.towerBonuses[tid] === bonus).length;

    switch (bonus) {
      case 'pts3':
        reached.points = 3;
        break;
      case 'draw3':
        state.pendingDraw3 = true;
        break;
      case 'private-mission': {
        const card = state.irelandPrivateDeck.shift();
        if (card) player.privateMissions.push(card);
        break;
      }
      case 'set13':
        reached.count = ofKind();
        if (!player.scoredSet13 && reached.count >= 3) {
          player.scoredSet13 = true;
          reached.points = 13;
        }
        break;
      case 'double':
        reached.count = ofKind();
        if (
          !player.doublingUsed && reached.count >= 2 &&
          state.publicMissions.some((pm) => pm.firstWinner !== seat && !pm.laterWinners.includes(seat))
        ) {
          state.phase = 'pick-double-mission';
          openedDouble = true;
        }
        break;
      case 'extra-tile':
        if (move.second || state.usedExtraTileThisTurn) {
          reached.idle = true;
        } else if (player.clanBoardTiles.length > 0) {
          state.usedExtraTileThisTurn = true;
          const drawn = player.clanBoardTiles.shift()!;
          if (legalHexesForTile(state, drawn).length > 0) state.bonusTileInHand = drawn;
          else pushLog(state, `${player.name} has no space left for the second tile.`);
        }
        break;
    }
    player.score += reached.points ?? 0;
  }
  return openedDouble;
}

/* ==================== MAIN ACTION DISPATCHER ==================== */

/** Who plays a seat: its person, or the computer for them. */
function changeSeat(state: RebirthState, action: Extract<RebirthAction, { type: 'stand-in' | 'take-over' }>): RebirthState {
  const player = state.players[action.seat];
  if (!player) throw new Error('There is no such seat.');
  const before = player.name;
  if (action.type === 'stand-in' && action.on) {
    if (player.ai) throw new Error('The computer plays this seat already.');
    player.ai = true;
    player.standIn = true;
    pushLog(state, `${before} is away. The computer plays for ${before}.`);
    return state;
  }
  if (!player.ai || (action.type === 'stand-in' && !player.standIn)) throw new Error('Nobody is away here.');
  player.ai = false;
  delete player.standIn;
  if (action.type === 'take-over') {
    const others = state.players.filter((p) => p !== player).map((p) => p.name);
    player.name = distinctNames([...others, action.name.trim() || before]).pop()!;
    pushLog(state, `${player.name} plays for ${before} now.`);
  } else pushLog(state, `${before} is back.`);
  return state;
}

export function applyAction(prev: RebirthState, action: RebirthAction): RebirthState {
  // What is in the log never changes, so it needs no copy.
  const { log, ...rest } = prev;
  const state: RebirthState = { ...structuredClone(rest), log };
  if (state.phase === 'game-over') return state;
  if (action.type === 'stand-in' || action.type === 'take-over') return changeSeat(state, action);

  const seat = state.activePlayer;
  const player = state.players[seat]!;

  if (state.phase === 'pick-double-mission') {
    if (action.type !== 'pick-double-mission') throw new Error('Choose a Public Mission to double.');
    player.doublingUsed = true;
    if (action.missionId) {
      const pm = state.publicMissions.find((m) => m.missionId === action.missionId);
      if (pm && pm.firstWinner !== seat && !pm.laterWinners.includes(seat)) {
        pm.doubledBy.push(seat);
        const move = state.log.find(isMove);
        if (move?.seat === seat) state.log = state.log.map((entry) => (entry === move ? { ...move, doubled: pm.missionId } : entry));
      }
    }
    if (state.bonusTileInHand) {
      state.phase = 'place-bonus-tile';
    } else {
      concludeTurn(state);
    }
    return state;
  }

  if (action.type !== 'place-tile') throw new Error('Place your tile on a highlighted hex.');

  const isBonus = state.phase === 'place-bonus-tile';
  let kind: TileKind;
  if (isBonus) {
    if (!state.bonusTileInHand) throw new Error('No bonus tile to place.');
    kind = state.bonusTileInHand;
  } else {
    const idx = action.handIndex ?? 0;
    const chosen = player.hand[idx];
    if (!chosen) throw new Error('Invalid tile in hand.');
    kind = chosen;
  }

  const legal = legalHexesForTile(state, kind);
  if (!legal.includes(action.hexId)) {
    throw new Error(`Cannot place ${tileLabel(kind)} on that space.`);
  }

  // Consume tile (and if Draw-3 hand had 3 tiles, return other 2 to shuffled supply!)
  if (isBonus) {
    state.bonusTileInHand = null;
  } else {
    const idx = action.handIndex ?? 0;
    const remaining = player.hand.filter((_, i) => i !== idx);
    player.hand = [];
    if (remaining.length > 0) {
      player.supply = seededShuffle(state, [...player.supply, ...remaining]);
    }
  }

  // Place tile on board
  state.board[action.hexId] = { clan: player.clan, owner: seat, kind };
  state.lastPlacedHex = action.hexId;
  const move: MoveRecord = { n: (state.log.find(isMove)?.n ?? 0) + 1, seat, hexId: action.hexId, kind };
  if (isBonus) move.second = true;
  pushLog(state, move);

  const map = mapById(state.mapId);
  const hex = map.hexes.find((h) => h.id === action.hexId)!;

  // Immediate scoring
  if (kind === 'energy' || kind === 'food') {
    move.farm = scoreFarmCluster(state, seat, hex.id, kind);
    player.score += move.farm;
  }

  // Port (Scotland) or Offshore Farm (Ireland) +1 bonus
  if (hex.port) {
    player.score += 1;
    move.port = true;
  }

  // Settlement completion check
  if (hex.settlementId) {
    const sDef = map.settlements.find((s) => s.id === hex.settlementId);
    if (sDef) scoreCompletedSettlement(state, sDef, move);
  }

  // Castles, Cathedrals (Scotland), Public Missions & Round Towers (Ireland)
  updateAdjacentCastles(state, move);
  checkAdjacentCathedrals(state, move);
  checkIrelandPublicMissions(state, move);
  const openedDouble = checkAdjacentTowers(state, move);

  // If a Round Tower opened a Doubling Marker choice, pause before finishing turn
  if (openedDouble) {
    return state;
  }

  // If a Place-2nd-Tile Tower granted a bonus tile, prompt placement now
  if (state.bonusTileInHand) {
    state.phase = 'place-bonus-tile';
    return state;
  }

  concludeTurn(state);
  return state;
}

function concludeTurn(state: RebirthState): void {
  const seat = state.activePlayer;
  const player = state.players[seat]!;

  // Step 3: Draw tile(s) from supply to hand
  const drawCount = state.pendingDraw3 ? Math.min(3, player.supply.length) : Math.min(1, player.supply.length);
  for (let i = 0; i < drawCount; i++) {
    const t = player.supply.shift();
    if (t) player.hand.push(t);
  }

  state.phase = 'place';
  state.usedExtraTileThisTurn = false;
  state.pendingDraw3 = false;
  state.bonusTileInHand = null;

  // Advance clockwise to next player who has a tile with at least 1 legal space
  const n = state.players.length;
  for (let off = 1; off <= n; off++) {
    const cand = (seat + off) % n;
    const p = state.players[cand]!;
    if (p.hand.length > 0 && p.hand.some((t) => legalHexesForTile(state, t).length > 0)) {
      state.activePlayer = cand;
      return;
    }
    const out = `${p.name} has no space left for a tile and sits out.`;
    if (p.hand.length > 0 && !state.log.includes(out)) pushLog(state, out);
  }

  // All players have placed all playable tiles -> Final Scoring!
  finishGame(state);
}

/* ==================== FINAL SCORING & TIEBREAKERS ==================== */

export function computeFinalScores(state: RebirthState): {
  scores: FinalScoreBreakdown[];
  winners: number[];
} {
  const map = mapById(state.mapId);

  // 1. Incomplete settlements: score each tile as a Small Settlement (its influence)
  const incompleteBySeat = state.players.map(() => 0);
  for (const s of map.settlements) {
    if (state.scoredSettlements.includes(s.id)) continue;
    for (const hid of s.hexIds) {
      const pt = state.board[hid];
      if (pt && pt.owner >= 0) {
        incompleteBySeat[pt.owner]! += tileInfluence(pt.kind);
      }
    }
  }

  // 2. Castles: +5 VP each
  const castlesBySeat = state.players.map(() => 0);
  for (const owner of Object.values(state.castleOwners)) {
    castlesBySeat[owner]! += 5;
  }

  // 3. Private Missions
  const scores: FinalScoreBreakdown[] = state.players.map((p, seat) => {
    const missionDetails: FinalScoreBreakdown['missionDetails'] = [];
    let missions = 0;
    for (const mid of p.privateMissions) {
      if (state.mapId === 'scotland') {
        const def = scotlandMissionById(mid);
        const ok = evaluateScotlandMission(state, seat, mid);
        const pts = ok ? def.points : 0;
        missions += pts;
        missionDetails.push({ id: mid, title: def.title, points: pts, completed: ok });
      } else {
        const def = irelandMissionById(mid);
        const ok = evaluateIrelandMission(state, seat, mid);
        const pts = ok ? def.firstPoints : 0;
        missions += pts;
        missionDetails.push({ id: mid, title: def.title, points: pts, completed: ok });
      }
    }
    const duringGame = p.score;
    const incompleteSettlements = incompleteBySeat[seat]!;
    const castles = castlesBySeat[seat]!;
    const total = duringGame + incompleteSettlements + castles + missions;
    return { seat, duringGame, incompleteSettlements, castles, missions, total, missionDetails };
  });

  scores.sort((a, b) => b.total - a.total);
  const topScore = scores[0]!.total;
  const tied = scores.filter((s) => s.total === topScore).map((s) => s.seat);

  let winners = tied;
  if (tied.length > 1) {
    // Printed on the "Resolving ties" card. The second tie-break is open to everybody, "even if not tied for first place".
    const hex = (rank: 1 | 2) => map.hexes.find((h) => h.tiebreaker === rank)!.id;
    const first = state.castleOwners[hex(1)];
    const stirling = state.castleOwners[hex(2)];
    if (first !== undefined && tied.includes(first)) {
      winners = [first];
    } else if (state.mapId === 'ireland') {
      const atTara = state.players.map((_, s) => map.neighbors[hex(2)]!.filter((n) => state.board[n]?.owner === s).length);
      const most = Math.max(...atTara);
      if (most > 0) winners = atTara.flatMap((count, s) => (count === most ? [s] : []));
    } else if (stirling !== undefined) {
      winners = [stirling];
    }
  }

  return { scores, winners };
}

function finishGame(state: RebirthState): void {
  state.phase = 'game-over';
  const { scores, winners } = computeFinalScores(state);
  state.finalScores = scores;
  state.winners = winners;
  // Who has won is told by the final count, and not before.
  pushLog(state, 'All tiles are placed.');
}
