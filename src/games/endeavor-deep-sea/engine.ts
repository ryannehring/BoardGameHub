import { createSeededRng, generateCryptoSeed, resolveGameSeed, shuffleArray } from '../../hub/random';
import {
  ALL_JOURNALS,
  ANCHOR_JOURNALS,
  ATTRIBUTES,
  BONUS_GOALS,
  DIVE_TOKENS,
  REGULAR_JOURNALS,
  SCENARIOS,
  SETBACKS,
  SPECIALISTS,
  ZONES,
  attributeLevel,
  attributeVp,
  diveTokenById,
  journalById,
  scenarioById,
  specialistById,
  zoneById,
} from './data';
import type {
  ActionChoice,
  AttributeId,
  CreateEndeavorOptions,
  EndeavorState,
  FieldSymbol,
  GameAction,
  PlacedZone,
  PlayerState,
  Reward,
  ScoreBreakdown,
  ZoneDef,
} from './types';

function nextRand(state: EndeavorState): number {
  const rng = createSeededRng(state.rngSeed);
  const val = rng.next();
  state.rngSeed = rng.getState();
  return val;
}

function seededShuffle<T>(state: EndeavorState, items: readonly T[]): T[] {
  const rng = createSeededRng(state.rngSeed);
  const res = shuffleArray([...items], () => rng.next());
  state.rngSeed = rng.getState();
  return res;
}

function pushLog(state: EndeavorState, msg: string): void {
  state.log = [msg, ...state.log].slice(0, 60);
}

function allocUid(state: EndeavorState, prefix: string): string {
  state.nextUid += 1;
  return `${prefix}-${state.nextUid}`;
}

export function activeActor(state: EndeavorState): number | null {
  if (state.phase === 'game-over') return null;
  if (state.pending.length > 0) return state.pending[0]!.seat;
  return state.activePlayer;
}

export function drawDiveTokens(state: EndeavorState, count: number): string[] {
  const drawn: string[] = [];
  for (let i = 0; i < count; i++) {
    if (state.diveDeck.length === 0 && state.diveDiscard.length > 0) {
      state.diveDeck = seededShuffle(state, state.diveDiscard);
      state.diveDiscard = [];
    }
    const top = state.diveDeck.shift();
    if (!top) break;
    drawn.push(top);
  }
  return drawn;
}

function createPlacedZone(state: EndeavorState, zoneId: string, col: number, depth: 1 | 2 | 3 | 4 | 5): PlacedZone {
  const def = zoneById(zoneId);
  const diveTokens = def.diveCount ? drawDiveTokens(state, def.diveCount) : [];
  return {
    zoneId,
    col,
    depth,
    diveTokens,
    discs: {},
    completedLinks: [],
  };
}

export function createGame(options: CreateEndeavorOptions): EndeavorState {
  const scenarioId = options.scenarioId ?? 'mission-1';
  const scenario = scenarioById(scenarioId);
  const mode = options.players.length === 1 ? 'solo' : (options.mode ?? 'competitive');
  const maxRounds = mode === 'solo' ? 7 : 6;
  const seed = options.seed != null ? resolveGameSeed(options.seed) : generateCryptoSeed();

  const state: EndeavorState = {
    scenarioId,
    mode,
    coopDifficulty: options.coopDifficulty ?? 5,
    round: 1,
    maxRounds,
    phase: 'recruit',
    wavePlayer: 0,
    activePlayer: 0,
    prepDone: [],
    players: [],
    zones: [],
    zoneDecks: { 1: [], 2: [], 3: [], 4: [], 5: [] },
    diveDeck: [],
    diveDiscard: [],
    specialistSupply: {},
    tier5Pockets: [[], [], []],
    journalDisplay: [],
    journalDeck: [],
    impactOccupancy: {},
    coopDeck: [],
    activeBonusGoals: [],
    triggeredSetbacks: [],
    pending: [],
    turnActivated: false,
    sharedLinksCount: {},
    log: [],
    scores: [],
    seed,
    rngSeed: seed,
    nextUid: 1,
  };

  // Build Dive token deck (3 of each of the 12 types = 36 tokens)
  const rawDive: string[] = [];
  for (const dt of DIVE_TOKENS) {
    rawDive.push(dt.id, dt.id, dt.id);
  }
  state.diveDeck = seededShuffle(state, rawDive);

  // Build Zone decks by depth (excluding missionOnly zones not used in startingZones)
  const usedStart = new Set(
    scenario.startingZones.map((s) => s.zoneId).filter((z) => z !== 'random')
  );
  for (const depth of [1, 2, 3, 4, 5] as const) {
    const pool = ZONES.filter(
      (z) => z.depth === depth && !usedStart.has(z.id) && !z.missionOnly
    ).map((z) => z.id);
    state.zoneDecks[depth] = seededShuffle(state, pool);
  }

  // Place starting Ocean Zones
  for (const sz of scenario.startingZones) {
    let zid = sz.zoneId;
    if (zid === 'random') {
      zid = state.zoneDecks[sz.depth].shift() ?? ZONES.find((z) => z.depth === sz.depth)!.id;
    }
    state.zones.push(createPlacedZone(state, zid, sz.col, sz.depth));
  }

  // Build Specialist Tray
  for (const sp of SPECIALISTS) {
    if (sp.tier === 1) state.specialistSupply[sp.id] = 5;
    else if (sp.tier === 2) state.specialistSupply[sp.id] = 4;
    else if (sp.tier === 3) state.specialistSupply[sp.id] = 3;
    else if (sp.tier === 4) state.specialistSupply[sp.id] = 2;
  }
  const tier5All = seededShuffle(
    state,
    SPECIALISTS.filter((s) => s.tier === 5).map((s) => s.id)
  );
  state.tier5Pockets = [tier5All.slice(0, 3), tier5All.slice(3, 6), tier5All.slice(6, 9)];

  // Build Journals (4 random Anchor Journals in display + shuffled 24 regular deck)
  const anchors = seededShuffle(state, ANCHOR_JOURNALS.map((j) => j.id));
  state.journalDisplay = anchors.slice(0, 4);
  state.journalDeck = seededShuffle(state, REGULAR_JOURNALS.map((j) => j.id));

  // Co-op / Solo deck (3 Bonus Goals on top of 3 or 4 Setbacks)
  if (mode === 'coop' || mode === 'solo') {
    const bGoals = seededShuffle(state, BONUS_GOALS.map((b) => b.id)).slice(0, 3);
    const sBacks = seededShuffle(state, SETBACKS.map((s) => s.id)).slice(0, mode === 'solo' ? 4 : 3);
    state.coopDeck = [
      ...bGoals.map((id) => ({ kind: 'bonus' as const, id })),
      ...sBacks.map((id) => ({ kind: 'setback' as const, id })),
    ];
  }

  // Initialize players
  const launchZoneId =
    scenario.launchZoneId === 'any-depth-1'
      ? state.zones.find((z) => z.depth === 1)?.zoneId ?? 'sea-star'
      : scenario.launchZoneId;

  options.players.forEach((p, idx) => {
    const player: PlayerState = {
      id: idx,
      name: p.name.trim() || `Player ${idx + 1}`,
      faction: p.faction,
      ai: p.ai,
      attributes: { reputation: 0, inspiration: 0, coordination: 0, ingenuity: 0 },
      research: 0,
      stagingDiscs: 0,
      vessels: [{ id: allocUid(state, 'v'), zoneId: launchZoneId }],
      vesselsUnlocked: 1,
      specialists: [
        {
          uid: allocUid(state, 'sp'),
          defId: 'team-leader',
          senior: true,
          occupied: true, // Starts with 1 disc on Team Leader, reclaimed in Round 1c!
        },
      ],
      journals: [],
      storedDiveToken: null,
      pendingDiveTokens: [],
      bonusFields: [],
      passed: false,
    };
    state.players.push(player);
    state.sharedLinksCount[idx] = 0;
  });

  // Apply starting Arrival Bonus of Launch Zone
  const launchDef = zoneById(launchZoneId);
  for (let i = 0; i < state.players.length; i++) {
    grantRewards(state, i, launchDef.arrivalBonus);
  }

  // Reveal Round 1 Co-op Bonus Goal if applicable
  if (mode === 'coop' || mode === 'solo') {
    revealRoundCoopCard(state);
  }

  pushLog(state, `${scenario.name} begins! Round 1/${maxRounds} — Recruitment Phase.`);
  return state;
}

function revealRoundCoopCard(state: EndeavorState): void {
  const card = state.coopDeck.shift();
  if (!card) return;
  if (card.kind === 'bonus') {
    state.activeBonusGoals.push(card.id);
    const def = BONUS_GOALS.find((b) => b.id === card.id);
    pushLog(state, `Bonus Goal revealed: ${def?.title ?? card.id} — ${def?.description ?? ''}`);
  } else {
    state.triggeredSetbacks.push(card.id);
    applySetback(state, card.id);
  }
}

function applySetback(state: EndeavorState, id: string): void {
  const def = SETBACKS.find((s) => s.id === id);
  pushLog(state, `Setback triggered: ${def?.title ?? id}! ${def?.description ?? ''}`);
  switch (id) {
    case 'setback-0': // Exhaustion: discard 1 staging disc
      for (const p of state.players) {
        if (p.stagingDiscs > 0) p.stagingDiscs -= 1;
      }
      break;
    case 'setback-1': // Tsunami: push vessels 1 col left if zone exists
      for (const p of state.players) {
        for (const v of p.vessels) {
          const cur = state.zones.find((z) => z.zoneId === v.zoneId);
          if (!cur) continue;
          const left = state.zones.find((z) => z.depth === cur.depth && z.col === cur.col - 1);
          if (left) v.zoneId = left.zoneId;
        }
      }
      break;
    case 'setback-2': // Volcanic Activity: vessels rise 1 depth if zone exists
      for (const p of state.players) {
        for (const v of p.vessels) {
          const cur = state.zones.find((z) => z.zoneId === v.zoneId);
          if (!cur) continue;
          const up = state.zones.find((z) => z.col === cur.col && z.depth === cur.depth - 1);
          if (up) v.zoneId = up.zoneId;
        }
      }
      break;
    case 'setback-3': // Protected Waters: remove 1 dive token from each site
      for (const z of state.zones) {
        const rem = z.diveTokens.shift();
        if (rem) state.diveDiscard.push(rem);
      }
      break;
    case 'setback-4': // Gov Intervention: lose 2 research
      for (const p of state.players) {
        p.research = Math.max(0, p.research - 2);
      }
      break;
    case 'setback-5': // Funding Shortage: reduce lowest non-zero attr by 1
      for (const p of state.players) {
        const nonZero = ATTRIBUTES.filter((attr) => p.attributes[attr] > 0);
        if (nonZero.length > 0) {
          nonZero.sort((x, y) => p.attributes[x] - p.attributes[y]);
          p.attributes[nonZero[0]!] -= 1;
        }
      }
      break;
  }
}

/* ==================== REWARD & ATTRIBUTE ENGINE ==================== */

function advanceAttribute(state: EndeavorState, seat: number, attr: AttributeId, amount = 1): void {
  const player = state.players[seat];
  if (!player) return;
  for (let i = 0; i < amount; i++) {
    const cur = player.attributes[attr];
    if (cur >= 12) {
      // Loop back to 10 and gain Impact!
      player.attributes[attr] = 10;
      grantImpact(state, seat, 1);
    } else {
      player.attributes[attr] = cur + 1;
      if (player.attributes[attr] === 10) {
        grantImpact(state, seat, 1);
      }
    }
    if (attr === 'ingenuity') {
      checkVesselUnlock(state, seat);
    }
  }
}

function checkVesselUnlock(state: EndeavorState, seat: number): void {
  const player = state.players[seat];
  if (!player) return;
  const ing = player.attributes.ingenuity;
  const shouldHave = ing >= 7 ? 3 : ing >= 2 ? 2 : 1;
  while (player.vesselsUnlocked < shouldHave) {
    player.vesselsUnlocked += 1;
    const scenario = scenarioById(state.scenarioId);
    if (scenario.launchZoneId === 'any-depth-1') {
      state.pending.push({ kind: 'pick-launch', seat });
    } else {
      const lz = state.zones.find((z) => z.zoneId === scenario.launchZoneId) ?? state.zones[0]!;
      player.vessels.push({ id: allocUid(state, 'v'), zoneId: lz.zoneId });
      pushLog(state, `${player.name} unlocked Vessel #${player.vesselsUnlocked} at ${zoneById(lz.zoneId).name}!`);
      grantRewards(state, seat, zoneById(lz.zoneId).arrivalBonus);
    }
  }
}

export function availableImpactHexes(state: EndeavorState): string[] {
  const scenario = scenarioById(state.scenarioId);
  const occupied = new Set(
    Object.entries(state.impactOccupancy)
      .filter(([, seats]) => seats.length > 0)
      .map(([hexId]) => hexId)
  );
  const open: string[] = [];
  for (const hex of scenario.impactHexes) {
    const isTaken = occupied.has(hex.id);
    if (isTaken && !hex.infinite) continue;
    const legal = hex.entry || hex.neighbors.some((n) => occupied.has(n));
    if (legal) open.push(hex.id);
  }
  return open;
}

function grantImpact(state: EndeavorState, seat: number, count = 1): void {
  for (let i = 0; i < count; i++) {
    if (availableImpactHexes(state).length > 0) {
      state.pending.push({ kind: 'impact', seat });
    }
  }
}

export function grantRewards(state: EndeavorState, seat: number, rewards: Reward[]): void {
  const player = state.players[seat];
  if (!player) return;
  for (const r of rewards) {
    switch (r.kind) {
      case 'attr':
        advanceAttribute(state, seat, r.attr, r.n ?? 1);
        break;
      case 'anyAttr':
        state.pending.push({ kind: 'any-attr', seat });
        break;
      case 'lowestAttr': {
        const minVal = Math.min(...ATTRIBUTES.map((at) => player.attributes[at]));
        const lowest = ATTRIBUTES.filter((at) => player.attributes[at] === minVal);
        if (lowest.length === 1) {
          advanceAttribute(state, seat, lowest[0]!, 1);
        } else {
          state.pending.push({ kind: 'lowest-attr', seat, options: lowest });
        }
        break;
      }
      case 'research':
        player.research = Math.min(12, player.research + r.n);
        break;
      case 'impact':
        grantImpact(state, seat, r.n ?? 1);
        break;
      case 'disc':
        player.stagingDiscs += r.n ?? 1;
        break;
      case 'promote':
        if (player.specialists.some((s) => !s.senior)) {
          state.pending.push({ kind: 'promote', seat });
        }
        break;
      case 'discover':
        queueDiscover(state, seat, r.minDepth, r.maxDepth);
        break;
      case 'freeAction':
        state.pending.unshift({
          kind: 'action-step',
          seat,
          remaining: [
            {
              options: [r.action],
              discount: r.discount,
              techBonus: r.techBonus,
              extraDive: r.extraDive,
              anySameDepth: r.anySameDepth,
            },
          ],
          sourceLabel: `Bonus ${r.action}`,
        });
        break;
      case 'field':
        player.bonusFields.push(r.field);
        break;
    }
  }
}

/* ==================== DISCOVERY & OCEAN GRID HELPERS ==================== */

export function legalColsForDepth(state: EndeavorState, depth: 1 | 2 | 3 | 4 | 5): number[] {
  const scenario = scenarioById(state.scenarioId);
  const cols: number[] = [];
  for (let col = 0; col < scenario.columns; col++) {
    if (state.zones.some((z) => z.col === col && z.depth === depth)) continue;
    if (depth === 1) {
      cols.push(col);
    } else if (state.zones.some((z) => z.col === col && z.depth === depth - 1)) {
      cols.push(col);
    }
  }
  return cols;
}

export function legalDiscoverDepths(
  state: EndeavorState,
  minDepth: number,
  maxDepth: number
): (1 | 2 | 3 | 4 | 5)[] {
  const allDepths: (1 | 2 | 3 | 4 | 5)[] = [1, 2, 3, 4, 5];
  const inRange = allDepths.filter(
    (d) =>
      d >= minDepth &&
      d <= maxDepth &&
      state.zoneDecks[d].length > 0 &&
      legalColsForDepth(state, d).length > 0
  );
  if (inRange.length > 0) return inRange;
  // Rulebook fallback: shallowest legal depth outside range
  const fallback = allDepths.find(
    (d) => state.zoneDecks[d].length > 0 && legalColsForDepth(state, d).length > 0
  );
  return fallback ? [fallback] : [];
}

function queueDiscover(state: EndeavorState, seat: number, minDepth: number, maxDepth: number): void {
  const depths = legalDiscoverDepths(state, minDepth, maxDepth);
  if (depths.length === 0) {
    // Ocean full -> +1 Impact
    pushLog(state, 'Ocean grid is full — gaining +1 Impact instead of Discovery.');
    grantImpact(state, seat, 1);
    return;
  }
  if (depths.length === 1) {
    // Auto-draw up to 2 from the only legal depth!
    const d = depths[0]!;
    const drawn: string[] = [];
    for (let i = 0; i < 2; i++) {
      const top = state.zoneDecks[d].shift();
      if (top) drawn.push(top);
    }
    if (drawn.length > 0) {
      state.pending.unshift({ kind: 'discover-place', seat, drawnIds: drawn });
    }
  } else {
    state.pending.unshift({ kind: 'discover-draw', seat, minDepth, maxDepth });
  }
}

export function reachableZonesForVessel(
  state: EndeavorState,
  player: PlayerState,
  vesselId: string,
  techBonus = 0
): string[] {
  const vessel = player.vessels.find((v) => v.id === vesselId);
  if (!vessel) return [];
  const startZone = state.zones.find((z) => z.zoneId === vessel.zoneId);
  if (!startZone) return [];

  const vortexBonus = startZone.zoneId === 'vortex' ? 1 : 0;
  const maxTech = attributeLevel(player.attributes.ingenuity) + techBonus + vortexBonus;

  const visited = new Map<string, number>();
  visited.set(startZone.zoneId, 0);
  const queue: { zone: PlacedZone; dist: number }[] = [{ zone: startZone, dist: 0 }];
  const reachable: string[] = [];

  while (queue.length > 0) {
    const { zone, dist } = queue.shift()!;
    if (dist > 0 && zone.depth <= maxTech) {
      reachable.push(zone.zoneId);
    }
    if (dist >= maxTech) continue;
    for (const cand of state.zones) {
      if (visited.has(cand.zoneId)) continue;
      const manhattan = Math.abs(cand.col - zone.col) + Math.abs(cand.depth - zone.depth);
      if (manhattan === 1 && cand.depth <= maxTech) {
        visited.set(cand.zoneId, dist + 1);
        queue.push({ zone: cand, dist: dist + 1 });
      }
    }
  }
  return reachable;
}

function checkZoneLinks(state: EndeavorState, placed: PlacedZone, activeSeat: number): void {
  const def = zoneById(placed.zoneId);
  def.links.forEach((link, idx) => {
    if (placed.completedLinks.includes(idx)) return;
    const ownerA = placed.discs[link.a];
    const ownerB = placed.discs[link.b];
    if (ownerA === undefined || ownerB === undefined) return;
    placed.completedLinks.push(idx);
    const recipients = ownerA === ownerB ? [ownerA] : [activeSeat, ownerA === activeSeat ? ownerB : ownerA];
    if (ownerA !== ownerB) {
      state.sharedLinksCount[ownerA] = (state.sharedLinksCount[ownerA] ?? 0) + 1;
      state.sharedLinksCount[ownerB] = (state.sharedLinksCount[ownerB] ?? 0) + 1;
    }
    for (const seat of recipients) {
      pushLog(state, `${state.players[seat]?.name} completed a Link in ${def.name}!`);
      grantRewards(state, seat, link.rewards);
    }
  });
}

function refillTier5Pockets(state: EndeavorState): void {
  for (let i = 0; i < state.tier5Pockets.length; i++) {
    if (state.tier5Pockets[i]!.length === 0) {
      const donor = state.tier5Pockets.find((p) => p.length > 1);
      if (donor) {
        const moved = donor.shift();
        if (moved) state.tier5Pockets[i]!.push(moved);
      }
    }
  }
}

export function availableSpecialistsForPlayer(state: EndeavorState, seat: number): string[] {
  const player = state.players[seat];
  if (!player) return [];
  const maxTier = attributeLevel(player.attributes.reputation);
  const ids: string[] = [];
  for (const sp of SPECIALISTS) {
    if (sp.tier === 0 || sp.tier > maxTier) continue;
    if (sp.tier <= 4 && (state.specialistSupply[sp.id] ?? 0) > 0) {
      ids.push(sp.id);
    }
  }
  if (maxTier >= 5) {
    for (const pocket of state.tier5Pockets) {
      if (pocket.length > 0) ids.push(pocket[0]!);
    }
  }
  return ids;
}

/* ==================== PHASE TRANSITIONS ==================== */

function advancePrepOrActivation(state: EndeavorState): void {
  if (state.pending.length > 0) return;

  if (state.phase === 'recruit') {
    const cur = state.activePlayer;
    if (!state.prepDone.includes(cur)) return;

    // Phase 1b: Effort discs
    const player = state.players[cur]!;
    const effort = attributeLevel(player.attributes.inspiration);
    player.stagingDiscs += effort;
    pushLog(state, `${player.name} gained +${effort} Effort disc(s).`);

    // Phase 1c: Reassignment
    const occupied = player.specialists.filter((s) => s.occupied);
    const coordLevel = attributeLevel(player.attributes.coordination);
    if (occupied.length <= coordLevel) {
      for (const s of occupied) {
        s.occupied = false;
        player.stagingDiscs += 1;
      }
      if (occupied.length > 0) {
        pushLog(state, `${player.name} reassigned all ${occupied.length} Specialist(s).`);
      }
      moveToNextPrepPlayer(state);
    } else {
      state.phase = 'reassign';
      state.pending.unshift({ kind: 'reassign', seat: cur, remaining: coordLevel });
    }
    return;
  }

  if (state.phase === 'reassign') {
    state.phase = 'recruit';
    moveToNextPrepPlayer(state);
  }
}

function moveToNextPrepPlayer(state: EndeavorState): void {
  const n = state.players.length;
  for (let offset = 1; offset <= n; offset++) {
    const cand = (state.wavePlayer + offset - 1) % n;
    if (!state.prepDone.includes(cand)) {
      state.activePlayer = cand;
      return;
    }
  }
  // Everyone finished Preparation -> Start Phase 2: Activation!
  state.phase = 'activation';
  state.activePlayer = state.wavePlayer;
  state.turnActivated = false;
  for (const p of state.players) p.passed = false;
  pushLog(state, `Round ${state.round} — Activation Phase begins with ${state.players[state.wavePlayer]!.name}.`);
}

function advanceActivationTurn(state: EndeavorState): void {
  if (state.pending.length > 0) return;
  const n = state.players.length;
  if (state.players.every((p) => p.passed)) {
    endRound(state);
    return;
  }
  for (let offset = 1; offset <= n; offset++) {
    const nextSeat = (state.activePlayer + offset) % n;
    if (!state.players[nextSeat]!.passed) {
      state.activePlayer = nextSeat;
      state.turnActivated = false;
      return;
    }
  }
}

function endRound(state: EndeavorState): void {
  if (state.round >= state.maxRounds) {
    finishGame(state);
    return;
  }
  state.round += 1;
  state.wavePlayer = (state.wavePlayer + 1) % state.players.length;
  state.activePlayer = state.wavePlayer;
  state.phase = 'recruit';
  state.prepDone = [];
  state.turnActivated = false;
  for (const p of state.players) p.passed = false;

  pushLog(state, `=== Round ${state.round}/${state.maxRounds} === Wave passes to ${state.players[state.wavePlayer]!.name}.`);
  if (state.mode === 'coop' || state.mode === 'solo') {
    revealRoundCoopCard(state);
  }
}

/* ==================== MAIN ACTION DISPATCHER ==================== */

export function applyAction(prev: EndeavorState, action: GameAction): EndeavorState {
  const state = structuredClone(prev);
  const topPending = state.pending[0];

  // ----- PENDING PROMPTS FIRST -----
  if (topPending) {
    const seat = topPending.seat;
    const player = state.players[seat]!;

    if (topPending.kind === 'any-attr' || topPending.kind === 'lowest-attr') {
      if (action.type !== 'choose-attr') throw new Error('Choose an attribute to advance.');
      if (topPending.kind === 'lowest-attr' && !topPending.options.includes(action.attr)) {
        throw new Error('Must choose among your lowest attributes.');
      }
      state.pending.shift();
      advanceAttribute(state, seat, action.attr, 1);
      pushLog(state, `${player.name} advanced ${action.attr} +1.`);
      postPromptCleanup(state);
      return state;
    }

    if (topPending.kind === 'promote') {
      if (action.type !== 'choose-promote') throw new Error('Choose a Junior Specialist to promote.');
      state.pending.shift();
      if (action.uid) {
        const sp = player.specialists.find((s) => s.uid === action.uid && !s.senior);
        if (!sp) throw new Error('Invalid Junior Specialist.');
        sp.senior = true;
        if (sp.occupied) {
          // Rulebook p.13: disc on Junior activation circle is returned to supply
          sp.occupied = false;
        }
        const def = specialistById(sp.defId);
        pushLog(state, `${player.name} promoted ${def.juniorName} → ${def.seniorName}!`);
        grantRewards(state, seat, def.seniorRewards);
      }
      postPromptCleanup(state);
      return state;
    }

    if (topPending.kind === 'impact') {
      if (action.type !== 'choose-impact') throw new Error('Choose a hex on the Impact Board.');
      const legal = availableImpactHexes(state);
      if (!legal.includes(action.hexId)) throw new Error('That Impact hex is not available.');
      state.pending.shift();
      const scenario = scenarioById(state.scenarioId);
      const hex = scenario.impactHexes.find((h) => h.id === action.hexId)!;
      if (!state.impactOccupancy[hex.id]) state.impactOccupancy[hex.id] = [];
      state.impactOccupancy[hex.id]!.push(seat);
      const rewardTags: string[] = [];
      if (hex.vp) rewardTags.push(`${hex.vp} VP`);
      for (const r of hex.rewards) {
        if (r.kind === 'attr') rewardTags.push(`+${r.n ?? 1} ${r.attr.slice(0, 4).toUpperCase()}`);
        else if (r.kind === 'anyAttr') rewardTags.push('+1 Any Attr');
        else if (r.kind === 'lowestAttr') rewardTags.push('+1 Lowest Attr');
        else if (r.kind === 'research') rewardTags.push(`+${r.n} Res`);
        else if (r.kind === 'disc') rewardTags.push(`+${r.n ?? 1} Disc`);
        else if (r.kind === 'promote') rewardTags.push('Promote');
        else if (r.kind === 'impact') rewardTags.push('+1 Impact');
      }
      pushLog(
        state,
        `${player.name} placed an Impact marker${rewardTags.length ? ` (${rewardTags.join(', ')})` : ''} on the Impact Board.`
      );
      grantRewards(state, seat, hex.rewards);
      postPromptCleanup(state);
      return state;
    }

    if (topPending.kind === 'pick-launch') {
      if (action.type !== 'choose-launch') throw new Error('Choose a Depth-1 Launch Zone.');
      const z = state.zones.find((item) => item.zoneId === action.zoneId && item.depth === 1);
      if (!z) throw new Error('Must choose a Depth-1 zone.');
      state.pending.shift();
      player.vessels.push({ id: allocUid(state, 'v'), zoneId: z.zoneId });
      pushLog(state, `${player.name} launched a new Vessel at ${zoneById(z.zoneId).name}!`);
      grantRewards(state, seat, zoneById(z.zoneId).arrivalBonus);
      postPromptCleanup(state);
      return state;
    }

    if (topPending.kind === 'discover-draw') {
      if (action.type !== 'discover-draw') throw new Error('Choose depths to draw Ocean Zones from.');
      const legalDepths = legalDiscoverDepths(state, topPending.minDepth, topPending.maxDepth);
      const drawn: string[] = [];
      for (const d of action.depths) {
        if (!legalDepths.includes(d)) throw new Error(`Depth ${d} is not legal for this discovery.`);
        const top = state.zoneDecks[d].shift();
        if (top) drawn.push(top);
      }
      if (drawn.length === 0) throw new Error('No Ocean Zones available to draw.');
      state.pending.shift();
      state.pending.unshift({ kind: 'discover-place', seat, drawnIds: drawn });
      return state;
    }

    if (topPending.kind === 'discover-place') {
      if (action.type !== 'discover-place') throw new Error('Choose which Ocean Zone to place and where.');
      if (!topPending.drawnIds.includes(action.zoneId)) throw new Error('Choose one of the drawn Ocean Zones.');
      const def = zoneById(action.zoneId);
      const cols = legalColsForDepth(state, def.depth);
      if (!cols.includes(action.col)) throw new Error('Cannot place that Ocean Zone in that column.');
      state.pending.shift();
      // Return unchosen zone(s) to bottom of their deck
      for (const otherId of topPending.drawnIds) {
        if (otherId !== action.zoneId) {
          const oDef = zoneById(otherId);
          state.zoneDecks[oDef.depth].push(otherId);
        }
      }
      const placed = createPlacedZone(state, action.zoneId, action.col, def.depth);
      state.zones.push(placed);
      pushLog(
        state,
        `${player.name} discovered ${def.name} (Depth ${def.depth}, Col ${'ABCDE'[action.col]})!`
      );
      grantRewards(state, seat, def.discoveryBonus);
      postPromptCleanup(state);
      return state;
    }

    if (topPending.kind === 'reassign') {
      if (action.type === 'reassign-pick') {
        const sp = player.specialists.find((s) => s.uid === action.uid && s.occupied);
        if (!sp) throw new Error('Specialist is not occupied.');
        sp.occupied = false;
        player.stagingDiscs += 1;
        topPending.remaining -= 1;
        const spDef = specialistById(sp.defId);
        pushLog(
          state,
          `${player.name} reassigned ${sp.senior ? spDef.seniorName : spDef.juniorName} (+1 Staging disc).`
        );
        const moreOccupied = player.specialists.some((s) => s.occupied);
        if (topPending.remaining <= 0 || !moreOccupied) {
          state.pending.shift();
          advancePrepOrActivation(state);
        }
        return state;
      }
      if (action.type === 'reassign-done') {
        state.pending.shift();
        advancePrepOrActivation(state);
        return state;
      }
      throw new Error('Choose Specialists to reassign.');
    }

    if (topPending.kind === 'dive-resolve') {
      if (action.type !== 'resolve-dive') throw new Error('Resolve your drawn Dive Token.');
      const token = diveTokenById(topPending.tokenId);
      state.pending.shift();
      if (action.mode === 'research') {
        player.research = Math.min(12, player.research + token.research);
        state.diveDiscard.push(token.id);
        pushLog(state, `${player.name} spent ${token.name} for +${token.research} Research.`);
      } else if (action.mode === 'store') {
        if (player.storedDiveToken) {
          // Convert previous stored token to its research so nothing is wasted
          const prevTok = diveTokenById(player.storedDiveToken);
          player.research = Math.min(12, player.research + prevTok.research);
          state.diveDiscard.push(prevTok.id);
        }
        player.storedDiveToken = token.id;
        pushLog(state, `${player.name} stored Dive Token (${token.name}) on their mat.`);
      } else {
        state.diveDiscard.push(token.id);
        applyDiveEffect(state, seat, token.id);
      }
      postPromptCleanup(state);
      return state;
    }

    if (topPending.kind === 'copy-specialist') {
      if (action.type !== 'choose-copy') throw new Error('Choose another Specialist to copy.');
      const target = player.specialists.find((s) => s.uid === action.uid);
      if (!target) throw new Error('Invalid specialist.');
      const def = specialistById(target.defId);
      const actions = target.senior ? def.seniorActions : def.juniorActions;
      state.pending.shift();
      if (actions.length > 0) {
        state.pending.unshift({
          kind: 'action-step',
          seat,
          remaining: structuredClone(actions),
          sourceLabel: `Robotics Copy (${target.senior ? def.seniorName : def.juniorName})`,
        });
      }
      return state;
    }

    if (topPending.kind === 'action-step') {
      // Allow spending stored Dive token right in the middle of a Specialist's actions (rulebook p.11!)
      if (action.type === 'use-stored-dive') {
        return handleUseStoredDive(state, seat, action.mode);
      }
      if (action.type === 'skip-action-step') {
        if (action.stepIndex != null && topPending.remaining.length > 1) {
          topPending.remaining.splice(action.stepIndex, 1);
          if (topPending.remaining.length === 0) state.pending.shift();
        } else {
          state.pending.shift();
        }
        return state;
      }
      return handleActionStep(state, topPending, action);
    }
  }

  // ----- PHASE 1a: RECRUITMENT -----
  if (state.phase === 'recruit') {
    if (action.type !== 'recruit') throw new Error('Recruit a Specialist from the tray.');
    const seat = state.activePlayer;
    const player = state.players[seat]!;
    const legalIds = availableSpecialistsForPlayer(state, seat);
    if (!legalIds.includes(action.defId)) {
      throw new Error('Cannot recruit that Specialist at your current Reputation level.');
    }
    const def = specialistById(action.defId);
    if (def.tier <= 4) {
      state.specialistSupply[def.id] = Math.max(0, (state.specialistSupply[def.id] ?? 1) - 1);
    } else {
      const pocket = state.tier5Pockets.find((p) => p[0] === def.id);
      if (pocket) pocket.shift();
      refillTier5Pockets(state);
    }
    player.specialists.push({
      uid: allocUid(state, 'sp'),
      defId: def.id,
      senior: false,
      occupied: false,
    });
    state.prepDone.push(seat);
    pushLog(state, `${player.name} recruited ${def.juniorName} (Tier ${def.tier}).`);
    grantRewards(state, seat, def.juniorRewards);
    advancePrepOrActivation(state);
    return state;
  }

  // ----- PHASE 2: ACTIVATION -----
  if (state.phase === 'activation') {
    const seat = state.activePlayer;
    const player = state.players[seat]!;

    if (action.type === 'use-stored-dive') {
      return handleUseStoredDive(state, seat, action.mode);
    }

    if (action.type === 'activate-specialist') {
      if (state.turnActivated) throw new Error('You already activated a Specialist this turn. End turn or use a Dive token.');
      if (player.stagingDiscs < 1) throw new Error('You need a disc in your Staging Area to activate a Specialist.');
      const sp = player.specialists.find((s) => s.uid === action.uid);
      if (!sp || sp.occupied) throw new Error('That Specialist is not ready.');
      const def = specialistById(sp.defId);
      const actions = sp.senior ? def.seniorActions : def.juniorActions;

      player.stagingDiscs -= 1;
      sp.occupied = true;
      state.turnActivated = true;
      const label = sp.senior ? def.seniorName : def.juniorName;
      pushLog(state, `${player.name} activated ${label}.`);

      if (actions.some((a) => a.copySpecialist)) {
        state.pending.unshift({ kind: 'copy-specialist', seat });
      } else {
        const normalActions: ActionChoice[] = [];
        for (const a of actions) {
          if (a.promoteOnly) {
            if (player.specialists.some((s) => !s.senior)) {
              state.pending.push({ kind: 'promote', seat });
            }
          } else {
            normalActions.push(structuredClone(a));
          }
        }
        if (normalActions.length > 0) {
          state.pending.unshift({
            kind: 'action-step',
            seat,
            remaining: normalActions,
            sourceLabel: label,
          });
        }
      }
      return state;
    }

    if (action.type === 'activate-journal') {
      if (state.turnActivated) throw new Error('You already took your main activation this turn.');
      if (player.stagingDiscs < 1) throw new Error('You need a Staging disc to activate a Journal.');
      const owned = player.journals.find((j) => j.defId === action.journalId);
      if (!owned || owned.usedSlots[action.slotIndex]) throw new Error('Journal action slot is unavailable.');
      const jDef = journalById(owned.defId);
      const slot = jDef.actionSlots?.[action.slotIndex];
      if (!slot) throw new Error('No action slot at that index.');

      player.stagingDiscs -= 1;
      owned.usedSlots[action.slotIndex] = true; // Disc stays permanently!
      state.turnActivated = true;
      pushLog(state, `${player.name} activated Journal: ${jDef.title}.`);

      if (slot.promoteOnly) {
        if (player.specialists.some((s) => !s.senior)) {
          state.pending.unshift({ kind: 'promote', seat });
        }
      } else if (slot.sonarDiscover) {
        queueDiscover(state, seat, slot.sonarDiscover[0], slot.sonarDiscover[1]);
      } else {
        state.pending.unshift({
          kind: 'action-step',
          seat,
          remaining: [structuredClone(slot)],
          sourceLabel: jDef.title,
        });
      }
      return state;
    }

    if (action.type === 'end-turn') {
      if (!state.turnActivated) {
        throw new Error('Activate a Specialist/Journal, use a Dive Token, or Pass.');
      }
      advanceActivationTurn(state);
      return state;
    }

    if (action.type === 'pass') {
      if (state.turnActivated) {
        advanceActivationTurn(state);
        return state;
      }
      player.passed = true;
      pushLog(state, `${player.name} passed for Round ${state.round}.`);
      advanceActivationTurn(state);
      return state;
    }
  }

  throw new Error(`Invalid action ${action.type} in phase ${state.phase}`);
}

function handleUseStoredDive(
  state: EndeavorState,
  seat: number,
  mode: 'research' | 'effect'
): EndeavorState {
  const player = state.players[seat]!;
  if (!player.storedDiveToken) throw new Error('No stored Dive Token.');
  const token = diveTokenById(player.storedDiveToken);
  player.storedDiveToken = null;
  state.diveDiscard.push(token.id);
  // Rulebook p.11: Spending a Dive token may also count as taking a turn!
  if (state.phase === 'activation' && seat === state.activePlayer) {
    state.turnActivated = true;
  }
  if (mode === 'research') {
    player.research = Math.min(12, player.research + token.research);
    pushLog(state, `${player.name} spent stored ${token.name} for +${token.research} Research.`);
  } else {
    applyDiveEffect(state, seat, token.id);
  }
  return state;
}

function applyDiveEffect(state: EndeavorState, seat: number, tokenId: string): void {
  const player = state.players[seat]!;
  const token = diveTokenById(tokenId);
  if (token.effect.kind === 'discardDiscFor5Research') {
    if (player.stagingDiscs < 1) {
      // Fallback to regular research if no staging disc
      player.research = Math.min(12, player.research + token.research);
      pushLog(state, `${player.name} took +${token.research} Research from ${token.name}.`);
    } else {
      player.stagingDiscs -= 1;
      player.research = Math.min(12, player.research + 5);
      pushLog(state, `${player.name} discarded 1 Staging disc via ${token.name} for +5 Research!`);
    }
  } else {
    pushLog(state, `${player.name} triggered ${token.name}: ${token.effectLabel}.`);
    grantRewards(state, seat, [token.effect]);
  }
}

function handleActionStep(
  state: EndeavorState,
  prompt: Extract<EndeavorState['pending'][number], { kind: 'action-step' }>,
  action: GameAction
): EndeavorState {
  const seat = prompt.seat;
  const player = state.players[seat]!;
  const stepIndex = 'stepIndex' in action && typeof action.stepIndex === 'number' ? action.stepIndex : 0;
  const choice = prompt.remaining[stepIndex];
  if (!choice) throw new Error('Invalid action step.');

  if (action.type === 'do-travel') {
    if (!choice.options.includes('travel')) throw new Error('Travel is not available on this action.');
    const reachable = reachableZonesForVessel(state, player, action.vesselId, choice.techBonus ?? 0);
    if (!reachable.includes(action.targetZoneId)) throw new Error('Vessel cannot reach that Ocean Zone.');
    const vessel = player.vessels.find((v) => v.id === action.vesselId)!;
    vessel.zoneId = action.targetZoneId;
    const destDef = zoneById(action.targetZoneId);
    consumeStep(state, prompt, stepIndex);
    pushLog(state, `${player.name} traveled to ${destDef.name} (Depth ${destDef.depth}).`);
    grantRewards(state, seat, destDef.arrivalBonus);
    return state;
  }

  if (action.type === 'do-sonar') {
    if (!choice.options.includes('sonar')) throw new Error('Sonar is not available on this action.');
    if (player.stagingDiscs < 1) throw new Error('Sonar requires 1 Staging disc.');
    const placed = state.zones.find((z) => z.zoneId === action.zoneId);
    if (!placed || !player.vessels.some((v) => v.zoneId === placed.zoneId)) {
      throw new Error('You must have a Vessel in that zone to Sonar.');
    }
    const def = zoneById(placed.zoneId);
    const track = def.sonarTracks.find((t) => t.id === action.trackId);
    if (!track) throw new Error('Invalid Sonar track.');
    const nextSpace = track.spaces.find((sp) => placed.discs[sp.id] === undefined);
    if (!nextSpace) throw new Error('That Sonar track is already full.');

    player.stagingDiscs -= 1;
    placed.discs[nextSpace.id] = seat;
    consumeStep(state, prompt, stepIndex);
    pushLog(state, `${player.name} performed Sonar in ${def.name}.`);
    if (nextSpace.rewards) grantRewards(state, seat, nextSpace.rewards);
    if (nextSpace.discover) queueDiscover(state, seat, nextSpace.discover[0], nextSpace.discover[1]);
    checkZoneLinks(state, placed, seat);
    return state;
  }

  if (action.type === 'do-dive') {
    if (!choice.options.includes('dive')) throw new Error('Dive is not available on this action.');
    const placed = state.zones.find((z) => z.zoneId === action.zoneId);
    if (!placed || !player.vessels.some((v) => v.zoneId === placed.zoneId)) {
      throw new Error('You must have a Vessel in that zone to Dive.');
    }
    if (placed.diveTokens.length === 0) throw new Error('No Dive tokens remain in this zone.');
    const def = zoneById(placed.zoneId);
    const count = choice.extraDive ? Math.min(2, placed.diveTokens.length) : 1;
    const drawn: string[] = [];
    for (let i = 0; i < count; i++) {
      const tok = placed.diveTokens.shift();
      if (tok) drawn.push(tok);
    }
    consumeStep(state, prompt, stepIndex);
    pushLog(state, `${player.name} dived in ${def.name} (${drawn.length} token${drawn.length > 1 ? 's' : ''}).`);
    if (def.diveBonus) grantRewards(state, seat, def.diveBonus);
    for (const tokId of drawn) {
      state.pending.unshift({ kind: 'dive-resolve', seat, tokenId: tokId });
    }
    return state;
  }

  if (action.type === 'do-conserve') {
    if (!choice.options.includes('conserve')) throw new Error('Conserve is not available on this action.');
    if (player.stagingDiscs < 1) throw new Error('Conserve requires 1 Staging disc.');
    const placed = state.zones.find((z) => z.zoneId === action.zoneId);
    if (!placed) throw new Error('Zone not found.');
    const hasVessel = player.vessels.some((v) => {
      if (v.zoneId === placed.zoneId) return true;
      if (choice.anySameDepth) {
        const vz = state.zones.find((z) => z.zoneId === v.zoneId);
        return vz?.depth === placed.depth;
      }
      return false;
    });
    if (!hasVessel) throw new Error('You need a Vessel in that zone to Conserve.');
    const def = zoneById(placed.zoneId);
    const site = def.conserveSites.find((c) => c.id === action.siteId);
    if (!site || placed.discs[site.id] !== undefined) throw new Error('Conservation site is unavailable.');
    const cost = Math.max(0, site.cost - (choice.discount ?? 0));
    if (player.research < cost) throw new Error(`Requires ${cost} Research (you have ${player.research}).`);

    player.research -= cost;
    player.stagingDiscs -= 1;
    placed.discs[site.id] = seat;
    consumeStep(state, prompt, stepIndex);
    pushLog(state, `${player.name} conserved in ${def.name} (cost ${cost} Research).`);
    grantRewards(state, seat, site.rewards);
    if (site.discover) queueDiscover(state, seat, site.discover[0], site.discover[1]);
    checkZoneLinks(state, placed, seat);

    // Oil Rig special rule: when all 4 conservation sites filled, every player with a disc promotes 1!
    if (def.id === 'oil-rig' && def.conserveSites.every((c) => placed.discs[c.id] !== undefined)) {
      const present = new Set(Object.values(placed.discs));
      for (let off = 0; off < state.players.length; off++) {
        const s = (seat + off) % state.players.length;
        if (present.has(s) && state.players[s]!.specialists.some((sp) => !sp.senior)) {
          state.pending.push({ kind: 'promote', seat: s });
        }
      }
      pushLog(state, 'Decommissioned Oil Rig fully restored — all participants may Promote a Specialist!');
    }
    return state;
  }

  if (action.type === 'do-journal') {
    if (!choice.options.includes('journal')) throw new Error('Journal is not available on this action.');
    if (player.stagingDiscs < 1) throw new Error('Publishing a Journal requires 1 Staging disc.');
    const placed = state.zones.find((z) => z.zoneId === action.zoneId);
    if (!placed || !player.vessels.some((v) => v.zoneId === placed.zoneId)) {
      throw new Error('You need a Vessel in that zone to Journal.');
    }
    const def = zoneById(placed.zoneId);
    const site = def.journalSites.find((j) => j.id === action.siteId);
    if (!site || placed.discs[site.id] !== undefined) throw new Error('Journal site is unavailable.');
    const dispIdx = state.journalDisplay.indexOf(action.journalId);
    if (dispIdx < 0) throw new Error('That Journal is not in the display.');
    const jDef = journalById(action.journalId);
    if (!jDef.fields.includes(site.field)) {
      throw new Error('Journal does not match that site’s Field symbol.');
    }
    if (player.research < jDef.cost) {
      throw new Error(`Requires ${jDef.cost} Research (you have ${player.research}).`);
    }

    player.research -= jDef.cost;
    player.stagingDiscs -= 1;
    placed.discs[site.id] = seat;
    player.journals.push({
      defId: jDef.id,
      usedSlots: (jDef.actionSlots ?? []).map(() => false),
    });
    // Refill display
    const replacement = state.journalDeck.shift();
    if (replacement) state.journalDisplay.splice(dispIdx, 1, replacement);
    else state.journalDisplay.splice(dispIdx, 1);

    consumeStep(state, prompt, stepIndex);
    pushLog(state, `${player.name} published "${jDef.title}" in ${def.name}!`);
    grantRewards(state, seat, jDef.youRewards);
    if (jDef.otherRewards.length > 0) {
      for (let off = 1; off < state.players.length; off++) {
        const other = (seat + off) % state.players.length;
        grantRewards(state, other, jDef.otherRewards);
      }
    }
    checkZoneLinks(state, placed, seat);
    return state;
  }

  throw new Error('Perform one of your active Specialist actions or skip remaining.');
}

function consumeStep(
  state: EndeavorState,
  prompt: Extract<EndeavorState['pending'][number], { kind: 'action-step' }>,
  stepIndex: number
): void {
  prompt.remaining.splice(stepIndex, 1);
  if (prompt.remaining.length === 0) {
    const idx = state.pending.indexOf(prompt);
    if (idx >= 0) state.pending.splice(idx, 1);
  }
}

function postPromptCleanup(state: EndeavorState): void {
  if (state.pending.length === 0 && (state.phase === 'recruit' || state.phase === 'reassign')) {
    advancePrepOrActivation(state);
  }
}

/* ==================== SCORING & CO-OP EVALUATION ==================== */

export function playerFieldCounts(state: EndeavorState, seat: number): Record<FieldSymbol, number> {
  const counts: Record<FieldSymbol, number> = { blue: 0, yellow: 0, brown: 0, green: 0 };
  const player = state.players[seat];
  if (!player) return counts;
  for (const j of player.journals) {
    for (const f of journalById(j.defId).fields) counts[f] += 1;
  }
  for (const f of player.bonusFields) counts[f] += 1;
  return counts;
}

function siteKindOf(zoneDef: ZoneDef, siteId: string): 'sonar' | 'conserve' | 'journal' | null {
  if (zoneDef.sonarTracks.some((t) => t.spaces.some((s) => s.id === siteId))) return 'sonar';
  if (zoneDef.conserveSites.some((c) => c.id === siteId)) return 'conserve';
  if (zoneDef.journalSites.some((j) => j.id === siteId)) return 'journal';
  return null;
}

export function goalMetricForPlayer(state: EndeavorState, seat: number, metric: string): number {
  const player = state.players[seat];
  if (!player) return 0;

  let count = 0;
  for (const z of state.zones) {
    const def = zoneById(z.zoneId);
    for (const [siteId, owner] of Object.entries(z.discs)) {
      if (owner !== seat) continue;
      const kind = siteKindOf(def, siteId);
      if (metric === 'sonar-all' && kind === 'sonar') count += 1;
      if (metric === 'journal-all' && kind === 'journal') count += 1;
      if (metric === 'conserve-all' && kind === 'conserve') count += 1;
      if (metric === 'sonar-bc' && kind === 'sonar' && (z.col === 1 || z.col === 2)) count += 1;
      if (metric === 'presence-de' && (z.col === 3 || z.col === 4)) count += 1;
      if (metric === 'sonar-d12' && kind === 'sonar' && (z.depth === 1 || z.depth === 2)) count += 1;
      if (metric === 'journal-vessel-d345' && kind === 'journal' && z.depth >= 3) count += 1;
    }
  }

  if (metric === 'presence-de') {
    for (const v of player.vessels) {
      const z = state.zones.find((item) => item.zoneId === v.zoneId);
      if (z && (z.col === 3 || z.col === 4)) count += 1;
    }
  } else if (metric === 'zones-d234') {
    for (const z of state.zones) {
      if (z.depth >= 2 && z.depth <= 4 && Object.values(z.discs).includes(seat)) count += 1;
    }
  } else if (metric === 'journal-vessel-d345') {
    for (const v of player.vessels) {
      const z = state.zones.find((item) => item.zoneId === v.zoneId);
      if (z && z.depth >= 3) count += 1;
    }
  } else if (metric === 'best-field') {
    const fc = playerFieldCounts(state, seat);
    return Math.max(fc.blue, fc.yellow, fc.brown, fc.green);
  }
  return count;
}

function tier5ScoreForPlayer(state: EndeavorState, seat: number): number {
  const player = state.players[seat];
  if (!player) return 0;
  let total = 0;

  for (const sp of player.specialists) {
    if (!sp.senior) continue;
    const def = specialistById(sp.defId);
    if (!def.seniorScoreKey) continue;
    switch (def.seniorScoreKey) {
      case 'biotechnologist': {
        const depths = new Set<number>();
        for (const z of state.zones) {
          const zDef = zoneById(z.zoneId);
          for (const [sid, owner] of Object.entries(z.discs)) {
            if (owner === seat && siteKindOf(zDef, sid) === 'journal') depths.add(z.depth);
          }
        }
        total += depths.size;
        break;
      }
      case 'ichthyologist': {
        let best = 0;
        for (const z of state.zones) {
          const zDef = zoneById(z.zoneId);
          let c = 0;
          for (const [sid, owner] of Object.entries(z.discs)) {
            if (owner === seat && siteKindOf(zDef, sid) === 'conserve') c += 1;
          }
          if (c > best) best = c;
        }
        total += best;
        break;
      }
      case 'adventurer': {
        let zonesPresent = 0;
        for (const z of state.zones) {
          if (
            Object.values(z.discs).includes(seat) ||
            player.vessels.some((v) => v.zoneId === z.zoneId)
          ) {
            zonesPresent += 1;
          }
        }
        total += Math.floor(zonesPresent / 3);
        break;
      }
      case 'robotics-engineer':
        total += 4;
        break;
      case 'fleet-coordinator':
        total += Math.floor((state.sharedLinksCount[seat] ?? 0) / 2);
        break;
      case 'mentor':
        total += player.specialists.filter((o) => o.senior && o.uid !== sp.uid).length;
        break;
      case 'dive-team-leader': {
        const emptyDiveSites = state.zones.filter(
          (z) => (zoneById(z.zoneId).diveCount ?? 0) > 0 && z.diveTokens.length === 0
        ).length;
        total += Math.floor(emptyDiveSites / 2);
        break;
      }
      case 'ocean-historian': {
        const fc = playerFieldCounts(state, seat);
        total += Math.min(fc.blue, fc.yellow, fc.brown, fc.green) * 3;
        break;
      }
      case 'biogeographer': {
        let cZones = 0;
        for (const z of state.zones) {
          const zDef = zoneById(z.zoneId);
          if (
            Object.entries(z.discs).some(
              ([sid, owner]) => owner === seat && siteKindOf(zDef, sid) === 'conserve'
            )
          ) {
            cZones += 1;
          }
        }
        total += cZones;
        break;
      }
    }
  }
  return total;
}

export function computeAllScores(state: EndeavorState): ScoreBreakdown[] {
  const scenario = scenarioById(state.scenarioId);
  const n = state.players.length;

  // Precompute goal points with exact 1st/2nd leader tie rules (rulebook p.15)
  const goalPoints: number[][] = Array.from({ length: n }, () => scenario.goals.map(() => 0));

  scenario.goals.forEach((goal, gIdx) => {
    const vals = state.players.map((_, seat) => goalMetricForPlayer(state, seat, goal.metric));
    for (let seat = 0; seat < n; seat++) {
      goalPoints[seat]![gIdx] = vals[seat]!;
    }
    if (state.mode === 'competitive') {
      if (goal.fieldMajorityBonus) {
        // Mission 3 Goal 3: +2 VP for majority in each of the 4 fields
        for (const f of ['blue', 'yellow', 'brown', 'green'] as const) {
          const fVals = state.players.map((_, s) => playerFieldCounts(state, s)[f]);
          const maxF = Math.max(...fVals);
          if (maxF > 0) {
            fVals.forEach((v, s) => {
              if (v === maxF) goalPoints[s]![gIdx]! += goal.fieldMajorityBonus!;
            });
          }
        }
      } else {
        const sortedUnique = [...new Set(vals.filter((v) => v > 0))].sort((a, b) => b - a);
        const firstVal = sortedUnique[0];
        if (firstVal != null) {
          const firstSeats = vals.map((v, s) => (v === firstVal ? s : -1)).filter((s) => s >= 0);
          for (const s of firstSeats) goalPoints[s]![gIdx]! += goal.firstBonus;
          if (firstSeats.length === 1 && sortedUnique[1] != null) {
            const secondVal = sortedUnique[1]!;
            vals.forEach((v, s) => {
              if (v === secondVal) goalPoints[s]![gIdx]! += goal.secondBonus;
            });
          }
        }
      }
    }
  });

  return state.players.map((player, seat) => {
    const attributes = ATTRIBUTES.reduce((sum, attr) => sum + attributeVp(player.attributes[attr]), 0);
    let impact = 0;
    for (const hex of scenario.impactHexes) {
      const occ = state.impactOccupancy[hex.id] ?? [];
      impact += occ.filter((s) => s === seat).length * hex.vp;
    }
    const journals = player.journals.reduce((sum, j) => sum + journalById(j.defId).vp, 0);
    const tier5 = tier5ScoreForPlayer(state, seat);
    const storedRes = player.storedDiveToken ? diveTokenById(player.storedDiveToken).research : 0;
    const leftovers = Math.floor((player.research + storedRes + player.stagingDiscs) / 3);
    const goals = goalPoints[seat]!;
    const total = attributes + impact + journals + tier5 + goals.reduce((a, b) => a + b, 0) + leftovers;
    return { seat, attributes, impact, journals, tier5, goals, leftovers, total };
  });
}

export function evaluateCoopGoals(state: EndeavorState): NonNullable<EndeavorState['coopResult']> {
  const scenario = scenarioById(state.scenarioId);
  const pCount = Math.min(4, Math.max(1, state.players.length)) as 1 | 2 | 3 | 4;
  const scores = computeAllScores(state);
  const details: { title: string; met: boolean; current: number; target: number }[] = [];

  // 1. Impact + Journals + Tier 5 combined score goal
  const impactBundle = scores.reduce((sum, s) => sum + s.impact + s.journals + s.tier5, 0);
  const impTarget = scenario.coopImpactThresholds[pCount];
  details.push({
    title: 'Impact Board, Journals & Tier-5 Score',
    met: impactBundle >= impTarget,
    current: impactBundle,
    target: impTarget,
  });

  // 2. Three Mission Co-op Goals
  for (const g of scenario.goals) {
    const totalVal = state.players.reduce((sum, _, seat) => sum + goalMetricForPlayer(state, seat, g.metric), 0);
    const target = g.coopThresholds[pCount];
    details.push({ title: g.title, met: totalVal >= target, current: totalVal, target });
  }

  // 3. Active Bonus Goals
  for (const bgId of state.activeBonusGoals) {
    const bg = BONUS_GOALS.find((b) => b.id === bgId);
    if (!bg) continue;
    let cur = 0;
    if (bg.metric === 'leftover-research') {
      cur = state.players.reduce(
        (s, p) => s + p.research + (p.storedDiveToken ? diveTokenById(p.storedDiveToken).research : 0),
        0
      );
    } else if (bg.metric === 'full-zones') {
      cur = state.zones.filter((z) => {
        const d = zoneById(z.zoneId);
        const totalSites =
          d.sonarTracks.reduce((a, t) => a + t.spaces.length, 0) +
          d.conserveSites.length +
          d.journalSites.length;
        return totalSites > 0 && Object.keys(z.discs).length >= totalSites;
      }).length;
    } else if (bg.metric === 'rep-insp') {
      cur = state.players.reduce((s, p) => s + p.attributes.reputation + p.attributes.inspiration, 0);
    } else if (bg.metric === 'coord-ing') {
      cur = state.players.reduce((s, p) => s + p.attributes.coordination + p.attributes.ingenuity, 0);
    } else if (bg.metric === 'all-players-zones') {
      cur = state.zones.filter((z) =>
        state.players.every((_, seat) => Object.values(z.discs).includes(seat))
      ).length;
    } else if (bg.metric === 'junior-specs') {
      cur = state.players.reduce((s, p) => s + p.specialists.filter((sp) => sp.senior).length, 0);
    }
    const target = bg.thresholds[pCount];
    details.push({ title: `Bonus: ${bg.title}`, met: cur >= target, current: cur, target });
  }

  const achieved = details.filter((d) => d.met).length;
  return {
    won: achieved >= state.coopDifficulty,
    achieved,
    needed: state.coopDifficulty,
    details,
  };
}

function finishGame(state: EndeavorState): void {
  state.phase = 'game-over';
  state.pending = [];
  const impactCount = (seat: number) =>
    Object.values(state.impactOccupancy).reduce((n, occ) => n + occ.filter((s) => s === seat).length, 0);
  state.scores = computeAllScores(state).sort(
    (a, b) => b.total - a.total || impactCount(b.seat) - impactCount(a.seat)
  );
  if (state.mode === 'coop' || state.mode === 'solo') {
    state.coopResult = evaluateCoopGoals(state);
    pushLog(
      state,
      state.coopResult.won
        ? `Mission Accomplished! Achieved ${state.coopResult.achieved}/${state.coopResult.details.length} goals!`
        : `Mission Incomplete (${state.coopResult.achieved}/${state.coopResult.needed} goals).`
    );
  } else {
    const winner = state.players[state.scores[0]!.seat];
    pushLog(state, `Expedition Complete! ${winner?.name} wins with ${state.scores[0]!.total} VP!`);
  }
}

export function promptSummary(state: EndeavorState): string {
  if (state.phase === 'game-over') return 'Expedition Complete — Final Scores';
  const top = state.pending[0];
  if (top) {
    const p = state.players[top.seat]!;
    switch (top.kind) {
      case 'any-attr':
        return `${p.name}: Choose any Attribute track to advance +1`;
      case 'lowest-attr':
        return `${p.name}: Advance one of your lowest Attribute tracks +1`;
      case 'promote':
        return `${p.name}: Choose a Junior Specialist to Promote to Senior`;
      case 'impact':
        return `${p.name}: Place an Impact marker on the Impact Board`;
      case 'discover-draw':
        return `${p.name}: Pick 2 depth stacks to draw Ocean Zones from`;
      case 'discover-place':
        return `${p.name}: Choose 1 Ocean Zone and a column to place it`;
      case 'reassign':
        return `${p.name}: Reassign ${top.remaining} more Specialist(s) to Staging`;
      case 'dive-resolve':
        return `${p.name}: Resolve Dive Token (${diveTokenById(top.tokenId).name})`;
      case 'action-step':
        return `${p.name}: Perform action from ${top.sourceLabel}`;
      case 'copy-specialist':
        return `${p.name}: Choose another Specialist to copy`;
      case 'pick-launch':
        return `${p.name}: Choose a Depth-1 zone to launch your new Vessel`;
    }
  }
  const active = state.players[state.activePlayer]!;
  if (state.phase === 'recruit') {
    return `${active.name}: Recruit a Specialist (up to Tier ${attributeLevel(active.attributes.reputation)})`;
  }
  if (state.phase === 'activation') {
    return state.turnActivated
      ? `${active.name}: Use a Dive Token or End Turn`
      : `${active.name}: Activate a Specialist, Journal, Dive Token, or Pass`;
  }
  return `${active.name}'s turn`;
}

// Keep unused helper referenced cleanly if needed later
export const _internal = { nextRand, ALL_JOURNALS, SCENARIOS };
