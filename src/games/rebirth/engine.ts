import { createSeededRng, generateCryptoSeed, resolveGameSeed, shuffleArray } from '../../hub/random';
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
  PlayerState,
  RebirthAction,
  RebirthState,
  SettlementDef,
  TileKind,
  TowerBonusId,
} from './types';

function seededShuffle<T>(state: RebirthState, items: readonly T[]): T[] {
  const rng = createSeededRng(state.rngSeed);
  const res = shuffleArray([...items], () => rng.next());
  state.rngSeed = rng.getState();
  return res;
}

function pushLog(state: RebirthState, msg: string): void {
  state.log = [msg, ...state.log].slice(0, 60);
}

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
  'extra-tile': { name: 'Place a 2nd Tile', detail: 'Immediately draw and place 1 of your 4 Clan Board tiles (once per turn).' },
  draw3: { name: 'Draw 3 Choose 1', detail: 'Draw 3 tiles for your next turn, play 1, and shuffle the other 2 back.' },
  set13: { name: '13-Point Trio', detail: 'Visit all three 13-point Round Towers to score +13 VP.' },
  'private-mission': { name: 'Private Mission', detail: 'Draw 1 face-down Ireland Mission Card worth its higher score at game end.' },
  double: { name: '×2 Mission Doubler', detail: 'Visit both ×2 Round Towers to place your Doubling Marker on an incomplete Public Mission.' },
  pts3: { name: '+3 Points', detail: 'Immediately score +3 VP.' },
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

  // Block 2-player yellow hexes with an unused clan's backs
  if (n === 2) {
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

  pushLog(state, `Rebirth (${map.name}) begins! ${state.players[0]!.name} goes first.`);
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

function scoreCompletedSettlement(
  state: RebirthState,
  settlement: SettlementDef,
  completingSeat: number
): void {
  if (state.scoredSettlements.includes(settlement.id)) return;
  if (!settlement.hexIds.every((id) => Boolean(state.board[id]))) return;
  state.scoredSettlements.push(settlement.id);

  // Small settlement: immediate points equal to tile's influence
  if (settlement.size === 'small') {
    const tile = state.board[settlement.hexIds[0]!]!;
    if (tile.owner >= 0) {
      const pts = tileInfluence(tile.kind);
      state.players[tile.owner]!.score += pts;
      pushLog(state, `${state.players[tile.owner]!.name} scored +${pts} VP for Small Settlement.`);
    }
    return;
  }

  // Compute influence per real player in this settlement
  const influence = new Map<number, number>();
  for (const hid of settlement.hexIds) {
    const pt = state.board[hid]!;
    if (pt.owner < 0) continue; // 2P blocked neutral tile has no influence
    influence.set(pt.owner, (influence.get(pt.owner) ?? 0) + tileInfluence(pt.kind));
  }
  if (influence.size === 0) return;

  // Tie-breaker order (rulebook p.3 & p.7):
  // Active player (completingSeat) loses tie; further ties favor players in clockwise order from active player!
  const n = state.players.length;
  const tieRank = (seat: number): number => {
    if (seat === completingSeat) return n + 10; // Loses all ties
    return (seat - completingSeat + n) % n; // 1 = next clockwise (wins tie), 2 = second, etc.
  };

  const ranked = [...influence.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return tieRank(a[0]) - tieRank(b[0]);
  });

  if (settlement.size === 'medium') {
    if (ranked.length === 1) {
      const [s] = ranked[0]!;
      state.players[s]!.score += 8;
      pushLog(state, `${state.players[s]!.name} swept a Medium Settlement for +8 VP!`);
    } else {
      const [s1] = ranked[0]!;
      const [s2] = ranked[1]!;
      state.players[s1]!.score += 5;
      state.players[s2]!.score += 3;
      pushLog(
        state,
        `Medium Settlement completed: ${state.players[s1]!.name} +5 VP, ${state.players[s2]!.name} +3 VP.`
      );
    }
  } else if (settlement.size === 'large') {
    if (ranked.length === 1) {
      const [s] = ranked[0]!;
      state.players[s]!.score += 13;
      pushLog(state, `${state.players[s]!.name} swept a Large Settlement for +13 VP!`);
    } else {
      const [s1] = ranked[0]!;
      const [s2] = ranked[1]!;
      state.players[s1]!.score += 8;
      state.players[s2]!.score += 5;
      pushLog(
        state,
        `Large Settlement completed: ${state.players[s1]!.name} +8 VP, ${state.players[s2]!.name} +5 VP.`
      );
    }
  } else if (settlement.size === 'sprawling') {
    // Official Ireland rulebook p.7: 12 / 8 / 5 / 0
    // 1 player -> 25; 2 players -> 1st gets 12+5=17, 2nd gets 8; 3+ players -> 12, 8, 5!
    if (ranked.length === 1) {
      const [s] = ranked[0]!;
      state.players[s]!.score += 25;
      pushLog(state, `${state.players[s]!.name} swept the Sprawling Settlement for +25 VP!`);
    } else if (ranked.length === 2) {
      const [s1] = ranked[0]!;
      const [s2] = ranked[1]!;
      state.players[s1]!.score += 17;
      state.players[s2]!.score += 8;
      pushLog(
        state,
        `Sprawling Settlement completed: ${state.players[s1]!.name} +17 VP, ${state.players[s2]!.name} +8 VP.`
      );
    } else {
      const [s1] = ranked[0]!;
      const [s2] = ranked[1]!;
      const [s3] = ranked[2]!;
      state.players[s1]!.score += 12;
      state.players[s2]!.score += 8;
      state.players[s3]!.score += 5;
      pushLog(
        state,
        `Sprawling Settlement completed: ${state.players[s1]!.name} +12, ${state.players[s2]!.name} +8, ${state.players[s3]!.name} +5.`
      );
    }
  }
}

function updateAdjacentCastles(state: RebirthState, hexId: string, activeSeat: number): void {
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
        pushLog(state, `${state.players[activeSeat]!.name} claimed ${castle.name}!`);
      }
    } else if (curOwner !== activeSeat) {
      const ownerStat = stats[curOwner]!;
      // Takeover if strictly more total tiles, OR equal total tiles AND strictly more farms (rulebook p.4)
      const beats =
        activeStat.total > ownerStat.total ||
        (activeStat.total === ownerStat.total && activeStat.farms > ownerStat.farms);
      if (beats) {
        state.castleOwners[castle.id] = activeSeat;
        pushLog(
          state,
          `${state.players[activeSeat]!.name} seized ${castle.name} from ${state.players[curOwner]!.name}!`
        );
      }
    }
  }
}

function checkAdjacentCathedrals(state: RebirthState, hexId: string, seat: number): void {
  if (state.mapId !== 'scotland') return;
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
      pushLog(state, `${player.name} visited ${cath.name} and drew a Private Mission Card.`);
    }
  }
}

function checkIrelandPublicMissions(state: RebirthState, seat: number): void {
  if (state.mapId !== 'ireland') return;
  const player = state.players[seat]!;
  for (const pm of state.publicMissions) {
    if (pm.firstWinner === seat || pm.laterWinners.includes(seat)) continue;
    if (!evaluateIrelandMission(state, seat, pm.missionId)) continue;

    const def = irelandMissionById(pm.missionId);
    const mult = pm.doubledBy.includes(seat) ? 2 : 1;
    let pts = 0;
    if (pm.firstWinner === null) {
      pm.firstWinner = seat;
      pts = def.firstPoints * mult;
    } else {
      pm.laterWinners.push(seat);
      pts = def.laterPoints * mult;
    }
    player.score += pts;
    pushLog(
      state,
      `${player.name} completed Public Mission "${def.title}" for +${pts} VP${mult === 2 ? ' (×2 DOUBLED!)' : ''}!`
    );
  }
}

function checkAdjacentTowers(state: RebirthState, hexId: string, seat: number, isBonusPlacement: boolean): boolean {
  if (state.mapId !== 'ireland') return false;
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

    switch (bonus) {
      case 'pts3':
        player.score += 3;
        pushLog(state, `${player.name} activated a Round Tower (+3 VP)!`);
        break;
      case 'draw3':
        state.pendingDraw3 = true;
        pushLog(state, `${player.name} activated Draw-3 Round Tower (draw 3 tiles for next turn)!`);
        break;
      case 'private-mission': {
        const card = state.irelandPrivateDeck.shift();
        if (card) {
          player.privateMissions.push(card);
          pushLog(state, `${player.name} drew a secret Private Mission from a Round Tower!`);
        }
        break;
      }
      case 'set13': {
        if (!player.scoredSet13) {
          const visited13 = player.visitedTowers.filter((tid) => state.towerBonuses[tid] === 'set13').length;
          if (visited13 >= 3) {
            player.scoredSet13 = true;
            player.score += 13;
            pushLog(state, `${player.name} visited all three 13-point Round Towers for +13 VP!`);
          }
        }
        break;
      }
      case 'double': {
        if (!player.doublingUsed) {
          const visitedDbl = player.visitedTowers.filter((tid) => state.towerBonuses[tid] === 'double').length;
          if (visitedDbl >= 2) {
            const hasIncomplete = state.publicMissions.some(
              (pm) => pm.firstWinner !== seat && !pm.laterWinners.includes(seat)
            );
            if (hasIncomplete) {
              state.phase = 'pick-double-mission';
              openedDouble = true;
              pushLog(state, `${player.name} visited both ×2 Towers — choose a Public Mission to double!`);
            }
          }
        }
        break;
      }
      case 'extra-tile': {
        if (!isBonusPlacement && !state.usedExtraTileThisTurn && player.clanBoardTiles.length > 0) {
          state.usedExtraTileThisTurn = true;
          const drawn = player.clanBoardTiles.shift()!;
          if (legalHexesForTile(state, drawn).length > 0) {
            state.bonusTileInHand = drawn;
            pushLog(
              state,
              `${player.name} triggered Place-2nd-Tile Tower! Drew ${tileLabel(drawn)} from Clan Board.`
            );
          } else {
            pushLog(state, `${player.name}'s bonus ${tileLabel(drawn)} has no legal space and is discarded.`);
          }
        }
        break;
      }
    }
  }
  return openedDouble;
}

/* ==================== MAIN ACTION DISPATCHER ==================== */

export function applyAction(prev: RebirthState, action: RebirthAction): RebirthState {
  const state = structuredClone(prev);
  if (state.phase === 'game-over') return state;

  const seat = state.activePlayer;
  const player = state.players[seat]!;

  if (state.phase === 'pick-double-mission') {
    if (action.type !== 'pick-double-mission') throw new Error('Choose a Public Mission to double.');
    player.doublingUsed = true;
    if (action.missionId) {
      const pm = state.publicMissions.find((m) => m.missionId === action.missionId);
      if (pm && pm.firstWinner !== seat && !pm.laterWinners.includes(seat)) {
        pm.doubledBy.push(seat);
        pushLog(state, `${player.name} placed their ×2 Doubling Marker on "${irelandMissionById(pm.missionId).title}"!`);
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

  const map = mapById(state.mapId);
  const hex = map.hexes.find((h) => h.id === action.hexId)!;

  // Immediate scoring
  if (kind === 'energy' || kind === 'food') {
    const pts = scoreFarmCluster(state, seat, hex.id, kind);
    player.score += pts;
    pushLog(state, `${player.name} placed ${tileLabel(kind)} for +${pts} VP.`);
  } else {
    pushLog(state, `${player.name} placed ${tileLabel(kind)}.`);
  }

  // Port (Scotland) or Offshore Farm (Ireland) +1 bonus
  if (hex.port) {
    player.score += 1;
    pushLog(state, `${player.name} gained +1 VP from ${state.mapId === 'ireland' ? 'Offshore Farm' : 'Port'}.`);
  }

  // Settlement completion check
  if (hex.settlementId) {
    const sDef = map.settlements.find((s) => s.id === hex.settlementId);
    if (sDef) scoreCompletedSettlement(state, sDef, seat);
  }

  // Castles, Cathedrals (Scotland), Public Missions & Round Towers (Ireland)
  updateAdjacentCastles(state, hex.id, seat);
  checkAdjacentCathedrals(state, hex.id, seat);
  checkIrelandPublicMissions(state, seat);
  const openedDouble = checkAdjacentTowers(state, hex.id, seat, isBonus);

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
    // Official Tiebreaker #1: Edinburgh Castle (Scotland) / Blarney Castle (Ireland)
    const tb1Hex = map.hexes.find((h) => h.tiebreaker === 1);
    const tb1Owner = tb1Hex ? state.castleOwners[tb1Hex.id] : undefined;
    if (tb1Owner != null && tied.includes(tb1Owner)) {
      winners = [tb1Owner];
    } else {
      // Official Tiebreaker #2: Stirling Castle (Scotland) / most adjacent to Hill of Tara (Ireland) — strictly among tied leaders!
      const tb2Hex = map.hexes.find((h) => h.tiebreaker === 2);
      if (tb2Hex) {
        if (state.mapId === 'scotland') {
          const tb2Owner = state.castleOwners[tb2Hex.id];
          if (tb2Owner != null && tied.includes(tb2Owner)) winners = [tb2Owner];
        } else {
          const adjCounts = state.players.map((_, s) =>
            tied.includes(s)
              ? (map.neighbors[tb2Hex.id] ?? []).filter((n) => state.board[n]?.owner === s).length
              : -1
          );
          const maxAdj = Math.max(...adjCounts);
          if (maxAdj > 0) {
            winners = adjCounts.map((v, s) => (v === maxAdj ? s : -1)).filter((s) => s >= 0);
          }
        }
      }
    }
  }

  return { scores, winners };
}

function finishGame(state: RebirthState): void {
  state.phase = 'game-over';
  const { scores, winners } = computeFinalScores(state);
  state.finalScores = scores;
  state.winners = winners;
  const names = winners.map((s) => state.players[s]!.name).join(' & ');
  pushLog(state, `Final Scoring Complete! ${names} wins Rebirth!`);
}

export function promptLine(state: RebirthState): string {
  if (state.phase === 'game-over') {
    const names = state.winners.map((s) => state.players[s]!.name).join(' & ');
    return `${names} wins Rebirth!`;
  }
  const p = state.players[state.activePlayer]!;
  if (state.phase === 'pick-double-mission') {
    return `${p.name}: Place your ×2 Doubling Marker on an incomplete Public Mission`;
  }
  if (state.phase === 'place-bonus-tile' && state.bonusTileInHand) {
    return `${p.name}: Place your bonus ${tileLabel(state.bonusTileInHand)} from your Clan Board`;
  }
  if (p.hand.length > 1) {
    return `${p.name}: Draw-3 Bonus! Choose 1 of your 3 tiles to place on the map`;
  }
  const tile = p.hand[0];
  return tile ? `${p.name}: Place ${tileLabel(tile)} on a highlighted space` : `${p.name}'s turn`;
}
