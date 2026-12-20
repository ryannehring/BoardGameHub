import { createSeededRng, generateCryptoSeed, resolveGameSeed, shuffleArray } from '../../hub/random';
import {
  ALL_JOURNALS,
  ANCHOR_JOURNALS,
  ATTRIBUTES,
  BONUS_GOALS,
  COLUMN_LETTERS,
  DATA_VERSION,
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
  scenarioFor,
  specialistById,
  zoneFor,
} from './data';
import type {
  ActionChoice,
  AttributeId,
  CreateEndeavorOptions,
  EndeavorState,
  FieldSymbol,
  GameAction,
  GoalOptionDef,
  GoalRule,
  GoalScoring,
  ImpactHexDef,
  ImpactSource,
  PlacedZone,
  PlayerState,
  Reward,
  ScenarioDef,
  ScenarioGoalDef,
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
  const def = zoneFor(state, zoneId);
  const diveTokens = def.diveCount ? drawDiveTokens(state, def.diveCount) : [];
  return {
    zoneId,
    col,
    depth,
    diveTokens,
    ...(def.diveSites
      ? {
          diveTokenSites: def.diveSites
            .flatMap((site) => Array.from({ length: site.count }, () => site.id))
            .slice(0, diveTokens.length),
        }
      : {}),
    discs: {},
    completedLinks: [],
  };
}

export function createGame(options: CreateEndeavorOptions): EndeavorState {
  const scenarioId = options.scenarioId ?? 'mission-1';
  const scenario = scenarioById(scenarioId);
  const printed = scenario.printed;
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
    dataVersion: DATA_VERSION,
  };

  // Build Dive token deck (3 of each of the 12 types = 36 tokens)
  const rawDive: string[] = [];
  for (const dt of DIVE_TOKENS) {
    rawDive.push(dt.id, dt.id, dt.id);
  }
  state.diveDeck = seededShuffle(state, rawDive);

  // Build Zone decks by depth (excluding missionOnly zones not used in startingZones)
  const usedStart = new Set(
    scenario.startingZones
      .map((s) => s.zoneId)
      .filter((z) => z !== 'random')
  );
  for (const depth of [1, 2, 3, 4, 5] as const) {
    if (printed?.removeDepths?.includes(depth)) continue;
    const pool = ZONES
      .filter((z) => z.depth === depth && !usedStart.has(z.id) && !z.missionOnly)
      .map((z) => z.id);
    state.zoneDecks[depth] = seededShuffle(state, pool);
  }
  if (printed) {
    state.mission = { goalChoices: {}, discoveredBy: {}, milestones: {}, usedZones: [] };
    if (printed.shuffleIn) shuffleZoneIntoStack(state, printed.shuffleIn, options.players.length);
  }
  const startColumns =
    printed?.shuffleStartColumns
      ? seededShuffle(state, scenario.startingZones.map((z) => z.col))
      : scenario.startingZones.map((z) => z.col);

  // Place starting Ocean Zones
  for (const [i, sz] of scenario.startingZones.entries()) {
    let zid = sz.zoneId;
    if (zid === 'random') {
      zid = state.zoneDecks[sz.depth].shift() ?? ZONES.find((z) => z.depth === sz.depth)!.id;
    }
    state.zones.push(createPlacedZone(state, zid, startColumns[i]!, sz.depth));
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
      vessels: printed?.chooseInitialLaunch ? [] : [{ id: allocUid(state, 'v'), zoneId: launchZoneId }],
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
      ...(printed?.cleanup ? { cleanup: 0 } : {}),
    };
    state.players.push(player);
    state.sharedLinksCount[idx] = 0;
  });

  // Apply starting Arrival Bonus of Launch Zone
  const launchDef = zoneFor(state, launchZoneId);
  for (let i = 0; i < state.players.length; i++) {
    if (printed?.chooseInitialLaunch) state.pending.push({ kind: 'pick-launch', seat: i });
    else grantRewards(state, i, launchDef.arrivalBonus, zoneSource(state, launchZoneId, 'zone'));
  }

  // Reveal Round 1 Co-op Bonus Goal if applicable
  if (mode === 'coop' || mode === 'solo') {
    revealRoundCoopCard(state);
  }

  pushLog(state, `${scenario.name} begins! Round 1/${maxRounds} — Recruitment Phase.`);
  return state;
}

/** Mission setup: hide a mission zone in a stack (the whole stack, or its top or bottom four boards). */
function shuffleZoneIntoStack(
  state: EndeavorState,
  rule: NonNullable<NonNullable<ScenarioDef['printed']>['shuffleIn']>,
  playerCount: number
): void {
  const stack = state.zoneDecks[rule.depth];
  const size = rule.where === 'all' ? stack.length : Math.min(4, stack.length);
  const start = rule.where === 'all' || playerCount <= 2 ? 0 : stack.length - size;
  const mixed = seededShuffle(state, [...stack.slice(start, start + size), rule.zoneId]);
  state.zoneDecks[rule.depth] = [...stack.slice(0, start), ...mixed, ...stack.slice(start + size)];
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
          if (left && vesselMayStop(state, left, p, v.id)) v.zoneId = left.zoneId;
        }
      }
      break;
    case 'setback-2': // Volcanic Activity: vessels rise 1 depth if zone exists
      for (const p of state.players) {
        for (const v of p.vessels) {
          const cur = state.zones.find((z) => z.zoneId === v.zoneId);
          if (!cur) continue;
          const up = state.zones.find((z) => z.col === cur.col && z.depth === cur.depth - 1);
          if (up && vesselMayStop(state, up, p, v.id)) v.zoneId = up.zoneId;
        }
      }
      break;
    case 'setback-3': // Protected Waters: remove 1 dive token from each site
      for (const z of state.zones) {
        for (const site of openDiveSites(state, z)) {
          state.diveDiscard.push(...takeDiveTokens(z, site.id, 1));
        }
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
    const scenario = scenarioFor(state);
    if (scenario.launchZoneId === 'any-depth-1' || scenario.printed?.laterLaunchAnywhere) {
      state.pending.push({ kind: 'pick-launch', seat });
    } else {
      const lz = state.zones.find((z) => z.zoneId === scenario.launchZoneId) ?? state.zones[0]!;
      player.vessels.push({ id: allocUid(state, 'v'), zoneId: lz.zoneId });
      pushLog(state, `${player.name} unlocked Vessel #${player.vesselsUnlocked} at ${zoneFor(state, lz.zoneId).name}!`);
      grantRewards(state, seat, zoneFor(state, lz.zoneId).arrivalBonus, zoneSource(state, lz.zoneId, 'zone'));
    }
  }
}

/* ==================== IMPACT BOARD ==================== */

/** Where an Impact was gained, for missions whose Impact board cares about it */
function zoneSource(
  state: EndeavorState,
  zoneId: string,
  direct?: ImpactSource['direct']
): ImpactSource | undefined {
  if (!scenarioFor(state).printed) return undefined;
  const depth = state.zones.find((z) => z.zoneId === zoneId)?.depth ?? zoneFor(state, zoneId).depth;
  return direct ? { zoneId, depth, direct } : { zoneId, depth };
}

export interface ImpactMove {
  hexId: string;
  /** Set when the Impact moves a marker instead of adding one */
  fromHexId?: string;
}

function hexSeats(state: EndeavorState, hexId: string): number[] {
  return state.impactOccupancy[hexId] ?? [];
}

/** Why an Impact cannot go in this hex, apart from adjacency. Null when nothing blocks it. */
export function impactHexBlock(
  state: EndeavorState,
  hex: ImpactHexDef,
  seat: number,
  source?: ImpactSource
): string | null {
  const scenario = scenarioFor(state);
  const hexes = scenario.impactHexes;
  const player = state.players[seat];
  const taken = (id: string) => hexSeats(state, id).length > 0;
  if (taken(hex.id) && !hex.infinite) return 'Already taken';
  if (scenario.printed?.oneGroupPerPlayer) {
    const own = hexes.find((h) => hexSeats(state, h.id).includes(seat));
    if (own && own.group !== hex.group) return 'Your markers are on the other dolphin';
  }
  if (hex.onlyFromZone && !(source?.direct && source.zoneId === hex.onlyFromZone)) {
    return `Only for Impact gained directly from the ${zoneFor(state, hex.onlyFromZone).name} zone`;
  }
  if (hex.opensWithZone && !state.zones.some((z) => z.zoneId === hex.opensWithZone)) {
    return `Closed until the ${zoneFor(state, hex.opensWithZone).name} is discovered`;
  }
  if (hex.depths) {
    const depths = source
      ? [source.depth]
      : (player?.vessels ?? []).map((v) => state.zones.find((z) => z.zoneId === v.zoneId)?.depth ?? 0);
    if (!hex.depths.some((d) => depths.includes(d))) {
      return source ? `This Impact goes in the row of depth ${source.depth}` : 'You have no Vessel at this depth';
    }
  }
  if (hex.onlyWhenFull && hexes.some((o) => !o.infinite && !taken(o.id))) return 'Opens once every other hex is taken';
  return null;
}

/** Every legal way to use one Impact. `seat` and `source` matter only in printed missions. */
export function legalImpactMoves(state: EndeavorState, seat = 0, source?: ImpactSource): ImpactMove[] {
  const scenario = scenarioFor(state);
  const printed = scenario.printed;
  const hexes = scenario.impactHexes;
  const taken = (id: string) => hexSeats(state, id).length > 0;
  if (!printed) {
    return hexes
      .filter((h) => (!taken(h.id) || h.infinite) && (h.entry || h.neighbors.some(taken)))
      .map((h) => ({ hexId: h.id }));
  }

  const mine = hexes.filter((h) => hexSeats(state, h.id).includes(seat));
  const open = (h: ImpactHexDef) => impactHexBlock(state, h, seat, source) === null;

  if (printed.movingMarkers) {
    const moves: ImpactMove[] = [];
    let allDone = true;
    for (const from of mine) {
      const steps = hexes.filter((h) => h.neighbors.includes(from.id) && open(h));
      moves.push(...steps.map((h) => ({ hexId: h.id, fromHexId: from.id })));
      const deeper = hexes.some(
        (h) => from.column != null && h.column === from.column && h.vp > from.vp && !taken(h.id)
      );
      if (steps.length > 0 && (from.column == null || deeper)) allDone = false;
    }
    if (allDone) moves.push(...hexes.filter((h) => h.entry && open(h)).map((h) => ({ hexId: h.id })));
    return moves;
  }

  return hexes
    .filter((h) => {
      if (!open(h)) return false;
      if (h.entry || h.onlyWhenFull || h.neighbors.some(taken)) return true;
      if (!h.directConserve || source?.direct !== 'conserve') return false;
      return h.directConserve === 'always' || !state.mission?.usedZones.includes(source.zoneId);
    })
    .map((h) => ({ hexId: h.id }));
}

export function availableImpactHexes(state: EndeavorState, seat = 0, source?: ImpactSource): string[] {
  return [...new Set(legalImpactMoves(state, seat, source).map((m) => m.hexId))];
}

/** VP a marker of this player is worth in this hex right now */
export function impactHexVp(state: EndeavorState, hex: ImpactHexDef, seat: number): number {
  if (hex.cleanAt != null && (state.players[seat]?.cleanup ?? 0) >= hex.cleanAt) return 0;
  const bonus = scenarioFor(state).printed?.columnBonus;
  if (bonus && hex.column != null && state.zones.some((z) => z.zoneId === bonus.zoneId && z.col === hex.column)) {
    return hex.vp + bonus.vp;
  }
  return hex.vp;
}

/** Sizes of the player's groups of adjacent Impact markers, largest first (infinite hexes do not count) */
export function impactClusters(state: EndeavorState, seat: number): number[] {
  const hexes = scenarioFor(state).impactHexes.filter(
    (h) => !h.infinite && hexSeats(state, h.id).includes(seat)
  );
  const todo = new Set(hexes.map((h) => h.id));
  const sizes: number[] = [];
  for (const start of hexes) {
    if (!todo.delete(start.id)) continue;
    const queue = [start];
    let size = 0;
    while (queue.length > 0) {
      const cur = queue.pop()!;
      size += 1;
      for (const h of hexes) {
        if (todo.has(h.id) && (h.neighbors.includes(cur.id) || cur.neighbors.includes(h.id))) {
          todo.delete(h.id);
          queue.push(h);
        }
      }
    }
    sizes.push(size);
  }
  return sizes.sort((x, y) => y - x);
}

function grantImpact(state: EndeavorState, seat: number, count = 1, source?: ImpactSource): void {
  const printed = Boolean(scenarioFor(state).printed);
  for (let i = 0; i < count; i++) {
    // In printed missions an Impact without a legal hex is dropped when its turn comes
    if (printed) state.pending.push({ kind: 'impact', seat, ...(source ? { source } : {}) });
    else if (availableImpactHexes(state).length > 0) state.pending.push({ kind: 'impact', seat });
  }
}

function addMilestone(state: EndeavorState, key: string, seat: number): void {
  if (!state.mission) return;
  const list = (state.mission.milestones[key] ??= []);
  if (!list.some((m) => m.seat === seat)) list.push({ seat, round: state.round });
}

export function grantRewards(
  state: EndeavorState,
  seat: number,
  rewards: Reward[],
  source?: ImpactSource
): void {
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
        grantImpact(state, seat, r.n ?? 1, source);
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
        queueDiscover(state, seat, r.minDepth, r.maxDepth, source);
        break;
      case 'freeAction':
        state.pending.unshift({
          kind: 'action-step',
          seat,
          remaining: [
            {
              options: [r.action],
              // Only set keys, so the state survives a JSON round trip unchanged
              ...(r.discount != null ? { discount: r.discount } : {}),
              ...(r.techBonus != null ? { techBonus: r.techBonus } : {}),
              ...(r.extraDive != null ? { extraDive: r.extraDive } : {}),
              ...(r.anySameDepth != null ? { anySameDepth: r.anySameDepth } : {}),
              ...(r.here && source
                ? r.action === 'travel'
                  ? { fromZone: source.zoneId }
                  : { onlyZone: source.zoneId }
                : {}),
              ...(r.notToDepth ? { notToDepth: r.notToDepth } : {}),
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

/** Cleanup progress that still has to be reached before this depth can be discovered, or null */
export function discoverLock(state: EndeavorState, depth: number): number | null {
  const lock = scenarioFor(state).printed?.discoverLocks?.find((l) => l.depth === depth);
  if (!lock || state.players.some((p) => (p.cleanup ?? 0) >= lock.cleanup)) return null;
  return lock.cleanup;
}

/** Columns where this drawn Ocean Zone may be placed */
export function legalColsForZone(state: EndeavorState, zoneId: string, ignoreAbove = false): number[] {
  const below = scenarioFor(state).printed?.placeBelow;
  if (below?.zoneId === zoneId) {
    const anchor = state.zones.find((z) => z.zoneId === below.below);
    if (anchor) return [anchor.col];
  }
  return legalColsForDepth(state, zoneFor(state, zoneId).depth, ignoreAbove);
}

export function legalColsForDepth(
  state: EndeavorState,
  depth: 1 | 2 | 3 | 4 | 5,
  ignoreAbove = false
): number[] {
  const scenario = scenarioFor(state);
  const cols: number[] = [];
  for (let col = 0; col < scenario.columns; col++) {
    if (state.zones.some((z) => z.col === col && z.depth === depth)) continue;
    if (depth === 1 || ignoreAbove) {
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
  maxDepth: number,
  ignoreAbove = false
): (1 | 2 | 3 | 4 | 5)[] {
  const allDepths: (1 | 2 | 3 | 4 | 5)[] = [1, 2, 3, 4, 5];
  const inRange = allDepths.filter(
    (d) =>
      d >= minDepth &&
      d <= maxDepth &&
      state.zoneDecks[d].length > 0 &&
      discoverLock(state, d) == null &&
      legalColsForDepth(state, d, ignoreAbove).length > 0
  );
  if (inRange.length > 0) return inRange;
  // Rulebook fallback: shallowest legal depth outside range
  const fallback = allDepths.find(
    (d) =>
      state.zoneDecks[d].length > 0 && discoverLock(state, d) == null && legalColsForDepth(state, d).length > 0
  );
  return fallback ? [fallback] : [];
}

function queueDiscover(
  state: EndeavorState,
  seat: number,
  minDepth: number,
  maxDepth: number,
  source?: ImpactSource,
  ignoreAbove = false
): void {
  const depths = legalDiscoverDepths(state, minDepth, maxDepth, ignoreAbove);
  const free = ignoreAbove ? { ignoreAbove } : {};
  if (depths.length === 0) {
    // Ocean full -> +1 Impact
    pushLog(state, 'Ocean grid is full — gaining +1 Impact instead of Discovery.');
    grantImpact(state, seat, 1, source && { zoneId: source.zoneId, depth: source.depth });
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
      state.pending.unshift({ kind: 'discover-place', seat, drawnIds: drawn, ...free });
    }
  } else {
    state.pending.unshift({ kind: 'discover-draw', seat, minDepth, maxDepth, ...free });
  }
}

/** May this Vessel end its move in the zone? (printed limits on the zone itself) */
export function vesselMayStop(state: EndeavorState, placed: PlacedZone, player: PlayerState, vesselId: string): boolean {
  const def = zoneFor(state, placed.zoneId);
  if (def.noVessels) return false;
  return !(
    def.oneVesselPerPlayer && player.vessels.some((v) => v.id !== vesselId && v.zoneId === placed.zoneId)
  );
}

/** Dive sites with tokens left. Zones with one dive site have no site id. */
export function openDiveSites(state: EndeavorState, placed: PlacedZone): { id?: string; tokens: number; bonus: Reward[] }[] {
  const def = zoneFor(state, placed.zoneId);
  if (!def.diveSites) {
    return placed.diveTokens.length > 0
      ? [{ tokens: placed.diveTokens.length, bonus: def.diveBonus ?? [] }]
      : [];
  }
  return def.diveSites
    .map((site) => ({
      id: site.id,
      tokens: (placed.diveTokenSites ?? []).filter((t) => t === site.id).length,
      bonus: site.bonus ?? [],
    }))
    .filter((site) => site.tokens > 0);
}

function takeDiveTokens(placed: PlacedZone, siteId: string | undefined, count: number): string[] {
  const out: string[] = [];
  while (out.length < count) {
    const idx = siteId == null ? 0 : (placed.diveTokenSites ?? []).indexOf(siteId);
    const token = idx < 0 ? undefined : placed.diveTokens.splice(idx, 1)[0];
    if (!token) break;
    placed.diveTokenSites?.splice(idx, 1);
    out.push(token);
  }
  return out;
}

/** Does the player have a Vessel where this site needs it? */
export function canReachSite(
  state: EndeavorState,
  player: PlayerState,
  placed: PlacedZone,
  siteId: string | undefined,
  choice: ActionChoice,
  action: 'sonar' | 'dive' | 'conserve' | 'journal'
): boolean {
  if (choice.onlyZone && choice.onlyZone !== placed.zoneId) return false;
  const at = player.vessels
    .map((v) => state.zones.find((z) => z.zoneId === v.zoneId))
    .filter((z): z is PlacedZone => Boolean(z));
  if (at.some((z) => z.zoneId === placed.zoneId)) return true;
  if (action === 'conserve' && choice.anySameDepth && at.some((z) => z.depth === placed.depth)) return true;
  const side = siteId ? zoneFor(state, placed.zoneId).siteSides?.[siteId] : undefined;
  if (!side) return false;
  return at.some((z) =>
    side === 'up'
      ? z.col === placed.col && z.depth === placed.depth - 1
      : z.depth === placed.depth && z.col === placed.col + (side === 'left' ? -1 : 1)
  );
}

/** Staging discs this Conserve needs: 0 when the mission uses an Impact marker instead */
export function conserveDiscCost(state: EndeavorState, seat: number, placed: PlacedZone): 0 | 1 {
  if (!scenarioFor(state).printed?.cleanup) return 1;
  const def = zoneFor(state, placed.zoneId);
  return def.conserveSites.some((c) => placed.discs[c.id] === seat) ? 1 : 0;
}

export function reachableZonesForVessel(
  state: EndeavorState,
  player: PlayerState,
  vesselId: string,
  techBonus = 0,
  limits: Pick<ActionChoice, 'fromZone' | 'notToDepth'> = {}
): string[] {
  const vessel = player.vessels.find((v) => v.id === vesselId);
  if (!vessel) return [];
  const startZone = state.zones.find((z) => z.zoneId === vessel.zoneId);
  if (!startZone) return [];
  if (limits.fromZone && limits.fromZone !== startZone.zoneId) return [];

  const leaveBonus = zoneFor(state, startZone.zoneId).leaveTechBonus ?? 0;
  const maxTech = attributeLevel(player.attributes.ingenuity) + techBonus + leaveBonus;

  const visited = new Map<string, number>();
  visited.set(startZone.zoneId, 0);
  const queue: { zone: PlacedZone; dist: number }[] = [{ zone: startZone, dist: 0 }];
  const reachable: string[] = [];

  while (queue.length > 0) {
    const { zone, dist } = queue.shift()!;
    if (
      dist > 0 &&
      zone.depth <= maxTech &&
      zone.depth !== limits.notToDepth &&
      vesselMayStop(state, zone, player, vesselId)
    ) {
      reachable.push(zone.zoneId);
    }
    if (dist >= maxTech) continue;
    for (const cand of state.zones) {
      if (visited.has(cand.zoneId)) continue;
      const manhattan = Math.abs(cand.col - zone.col) + Math.abs(cand.depth - zone.depth);
      if (manhattan === 1 && cand.depth <= maxTech && !zoneFor(state, cand.zoneId).noVessels) {
        visited.set(cand.zoneId, dist + 1);
        queue.push({ zone: cand, dist: dist + 1 });
      }
    }
  }
  return reachable;
}

function checkZoneLinks(
  state: EndeavorState,
  placed: PlacedZone,
  activeSeat: number,
  via: ImpactSource['direct'] = 'zone'
): void {
  const def = zoneFor(state, placed.zoneId);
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
      grantRewards(
        state,
        seat,
        link.rewards,
        zoneSource(state, placed.zoneId, seat === activeSeat ? via : 'zone')
      );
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
  const state = performAction(structuredClone(prev), action);
  if (scenarioFor(state).printed) dropUnusableImpact(state);
  skipEmptyRecruit(state);
  return state;
}

/** When no Specialist is left at a player's Reputation level, the round goes on without a recruit. */
function skipEmptyRecruit(state: EndeavorState): void {
  while (
    state.phase === 'recruit' &&
    state.pending.length === 0 &&
    !state.prepDone.includes(state.activePlayer) &&
    availableSpecialistsForPlayer(state, state.activePlayer).length === 0
  ) {
    state.prepDone.push(state.activePlayer);
    pushLog(state, `${state.players[state.activePlayer]!.name} has no Specialist to recruit.`);
    advancePrepOrActivation(state);
  }
}

/** Printed missions: an Impact at the front of the queue that has no legal hex is lost. */
function dropUnusableImpact(state: EndeavorState): void {
  for (;;) {
    const top = state.pending[0];
    if (top?.kind !== 'impact' || legalImpactMoves(state, top.seat, top.source).length > 0) return;
    state.pending.shift();
    pushLog(state, `${state.players[top.seat]!.name} has no legal Impact hex and loses 1 Impact.`);
    postPromptCleanup(state);
  }
}

function performAction(state: EndeavorState, action: GameAction): EndeavorState {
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
      const scenario = scenarioFor(state);
      if (action.hexId === null) {
        if (!scenario.printed || scenario.printed.mustPlaceImpact) throw new Error('Choose a hex on the Impact Board.');
        state.pending.shift();
        pushLog(state, `${player.name} skipped 1 Impact.`);
        postPromptCleanup(state);
        return state;
      }
      const hexId = action.hexId;
      const moves = legalImpactMoves(state, seat, topPending.source).filter((m) => m.hexId === hexId);
      if (moves.length === 0) throw new Error('That Impact hex is not available.');
      const move =
        moves.length === 1 && action.fromHexId == null
          ? moves[0]!
          : moves.find((m) => m.fromHexId === action.fromHexId);
      if (!move) throw new Error('Choose which of your Impact markers to move.');
      state.pending.shift();
      const hex = scenario.impactHexes.find((h) => h.id === hexId)!;
      // A 3 VP "once per zone" hex uses up the zone for everyone
      if (hex.directConserve === 'once-per-zone' && topPending.source) {
        state.mission!.usedZones.push(topPending.source.zoneId);
      }
      if (move.fromHexId) {
        const left = hexSeats(state, move.fromHexId);
        left.splice(left.indexOf(seat), 1);
      }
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
        `${player.name} ${move.fromHexId ? 'moved' : 'placed'} an Impact marker${rewardTags.length ? ` (${rewardTags.join(', ')})` : ''} on the Impact Board.`
      );
      grantRewards(state, seat, hex.rewards);
      if (hex.choosesGoal) state.pending.unshift({ kind: 'goal-option', seat, goalId: hex.choosesGoal });
      if (
        hex.group &&
        scenario.impactHexes.every((h) => h.group !== hex.group || hexSeats(state, h.id).length > 0)
      ) {
        addMilestone(state, `group-full:${hex.group}`, seat);
      }
      postPromptCleanup(state);
      return state;
    }

    if (topPending.kind === 'goal-option') {
      if (action.type !== 'choose-goal-option') throw new Error('Choose how this goal scores.');
      const goal = scenarioFor(state).goals.find((g) => g.id === topPending.goalId);
      const option = goal?.options?.find((o) => o.id === action.optionId);
      if (!goal || !option) throw new Error('That is not an option of this goal.');
      state.pending.shift();
      state.mission!.goalChoices[goal.id] = { optionId: option.id, seat };
      pushLog(state, `${player.name} chose ${option.label} for ${goal.title}: ${option.description}.`);
      postPromptCleanup(state);
      return state;
    }

    if (topPending.kind === 'dive-keep') {
      if (action.type !== 'keep-dive') throw new Error('Choose which Dive token to keep.');
      const kept = topPending.tokenIds[action.index];
      if (!kept) throw new Error('Choose one of the revealed Dive tokens.');
      state.pending.shift();
      topPending.tokenIds.forEach((id, i) => {
        if (i !== action.index) state.diveDiscard.push(id);
      });
      state.pending.unshift({ kind: 'dive-resolve', seat, tokenId: kept });
      pushLog(state, `${player.name} kept ${diveTokenById(kept).name}.`);
      return state;
    }

    if (topPending.kind === 'move-zone') {
      if (action.type !== 'move-zone') throw new Error('Choose a new place for the zone.');
      const moving = state.zones.find((z) => z.zoneId === topPending.zoneId)!;
      if (!legalColsForDepth(state, moving.depth).includes(action.col)) {
        throw new Error('That zone cannot move to that column.');
      }
      const col = moving.col;
      state.pending.shift();
      moving.col = action.col;
      pushLog(state, `${player.name} moved ${zoneFor(state, moving.zoneId).name} to column ${COLUMN_LETTERS[action.col]}.`);
      placeDiscoveredZone(state, seat, topPending.placing, col);
      postPromptCleanup(state);
      return state;
    }

    if (topPending.kind === 'pick-launch') {
      if (action.type !== 'choose-launch') throw new Error('Choose a Depth-1 Launch Zone.');
      const z = state.zones.find((item) => item.zoneId === action.zoneId && item.depth === 1);
      if (!z) throw new Error('Must choose a Depth-1 zone.');
      state.pending.shift();
      player.vessels.push({ id: allocUid(state, 'v'), zoneId: z.zoneId });
      pushLog(state, `${player.name} launched a new Vessel at ${zoneFor(state, z.zoneId).name}!`);
      grantRewards(state, seat, zoneFor(state, z.zoneId).arrivalBonus, zoneSource(state, z.zoneId, 'zone'));
      postPromptCleanup(state);
      return state;
    }

    if (topPending.kind === 'discover-draw') {
      if (action.type !== 'discover-draw') throw new Error('Choose depths to draw Ocean Zones from.');
      const legalDepths = legalDiscoverDepths(
        state,
        topPending.minDepth,
        topPending.maxDepth,
        topPending.ignoreAbove
      );
      const drawn: string[] = [];
      for (const d of action.depths) {
        if (!legalDepths.includes(d)) throw new Error(`Depth ${d} is not legal for this discovery.`);
        const top = state.zoneDecks[d].shift();
        if (top) drawn.push(top);
      }
      if (drawn.length === 0) throw new Error('No Ocean Zones available to draw.');
      state.pending.shift();
      state.pending.unshift({
        kind: 'discover-place',
        seat,
        drawnIds: drawn,
        ...(topPending.ignoreAbove ? { ignoreAbove: true } : {}),
      });
      return state;
    }

    if (topPending.kind === 'discover-place') {
      if (action.type !== 'discover-place') throw new Error('Choose which Ocean Zone to place and where.');
      if (!topPending.drawnIds.includes(action.zoneId)) throw new Error('Choose one of the drawn Ocean Zones.');
      const def = zoneFor(state, action.zoneId);
      const cols = legalColsForZone(state, action.zoneId, topPending.ignoreAbove);
      if (!cols.includes(action.col)) throw new Error('Cannot place that Ocean Zone in that column.');
      state.pending.shift();
      // Return unchosen zone(s) to bottom of their deck
      for (const otherId of topPending.drawnIds) {
        if (otherId !== action.zoneId) {
          const oDef = zoneFor(state, otherId);
          state.zoneDecks[oDef.depth].push(otherId);
        }
      }
      const inTheWay = state.zones.find((z) => z.col === action.col && z.depth === def.depth);
      if (inTheWay) {
        state.pending.unshift({ kind: 'move-zone', seat, zoneId: inTheWay.zoneId, placing: def.id });
        return state;
      }
      placeDiscoveredZone(state, seat, def.id, action.col);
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

function placeDiscoveredZone(state: EndeavorState, seat: number, zoneId: string, col: number): void {
  const def = zoneFor(state, zoneId);
  state.zones.push(createPlacedZone(state, zoneId, col, def.depth));
  pushLog(
    state,
    `${state.players[seat]!.name} discovered ${def.name} (Depth ${def.depth}, Col ${COLUMN_LETTERS[col]})!`
  );
  if (state.mission) {
    const printed = scenarioFor(state).printed!;
    state.mission.discoveredBy[zoneId] = seat;
    addMilestone(state, `discover-depth:${def.depth}`, seat);
    addMilestone(state, `discover-zone:${zoneId}`, seat);
    if (printed.discovererChoosesGoal?.zoneId === zoneId) {
      state.pending.unshift({ kind: 'goal-option', seat, goalId: printed.discovererChoosesGoal.goalId });
    }
  }
  grantRewards(state, seat, def.discoveryBonus, zoneSource(state, zoneId, 'zone'));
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
    const reachable = reachableZonesForVessel(state, player, action.vesselId, choice.techBonus ?? 0, choice);
    if (!reachable.includes(action.targetZoneId)) throw new Error('Vessel cannot reach that Ocean Zone.');
    const vessel = player.vessels.find((v) => v.id === action.vesselId)!;
    const leftZone = state.zones.find((z) => z.zoneId === vessel.zoneId);
    vessel.zoneId = action.targetZoneId;
    const destDef = zoneFor(state, action.targetZoneId);
    consumeStep(state, prompt, stepIndex);
    pushLog(state, `${player.name} traveled to ${destDef.name} (Depth ${destDef.depth}).`);
    addMilestone(state, `travel-depth:${destDef.depth}`, seat);
    const leave = leftZone && zoneFor(state, leftZone.zoneId).leaveBonus;
    if (leave && leave.discIn.some((id) => leftZone.discs[id] === seat)) {
      grantRewards(state, seat, leave.rewards, zoneSource(state, leftZone.zoneId, 'zone'));
    }
    grantRewards(state, seat, destDef.arrivalBonus, zoneSource(state, destDef.id, 'zone'));
    return state;
  }

  if (action.type === 'do-sonar') {
    if (!choice.options.includes('sonar')) throw new Error('Sonar is not available on this action.');
    if (player.stagingDiscs < 1) throw new Error('Sonar requires 1 Staging disc.');
    const placed = state.zones.find((z) => z.zoneId === action.zoneId);
    if (!placed || !canReachSite(state, player, placed, undefined, choice, 'sonar')) {
      throw new Error('You must have a Vessel in that zone to Sonar.');
    }
    const def = zoneFor(state, placed.zoneId);
    const track = def.sonarTracks.find((t) => t.id === action.trackId);
    if (!track) throw new Error('Invalid Sonar track.');
    const nextSpace = track.spaces.find((sp) => placed.discs[sp.id] === undefined);
    if (!nextSpace) throw new Error('That Sonar track is already full.');

    player.stagingDiscs -= 1;
    placed.discs[nextSpace.id] = seat;
    consumeStep(state, prompt, stepIndex);
    pushLog(state, `${player.name} performed Sonar in ${def.name}.`);
    const source = zoneSource(state, placed.zoneId, 'zone');
    if (nextSpace.rewards) grantRewards(state, seat, nextSpace.rewards, source);
    if (nextSpace.discover) {
      queueDiscover(state, seat, nextSpace.discover[0], nextSpace.discover[1], source, nextSpace.ignoreAbove);
    }
    checkZoneLinks(state, placed, seat);
    return state;
  }

  if (action.type === 'do-dive') {
    if (!choice.options.includes('dive')) throw new Error('Dive is not available on this action.');
    const placed = state.zones.find((z) => z.zoneId === action.zoneId);
    if (!placed) throw new Error('Zone not found.');
    const sites = openDiveSites(state, placed);
    const site = action.siteId == null ? sites[0] : sites.find((d) => d.id === action.siteId);
    if (action.siteId == null && sites.length > 1) throw new Error('Choose a Dive site.');
    if (!canReachSite(state, player, placed, action.siteId ?? site?.id, choice, 'dive')) {
      throw new Error('You must have a Vessel in that zone to Dive.');
    }
    if (!site) throw new Error('No Dive tokens remain in this zone.');
    const def = zoneFor(state, placed.zoneId);
    const dives = choice.extraDive ? 2 : 1;
    const drawn: string[][] = [];
    for (let i = 0; i < dives; i++) {
      const tokens = takeDiveTokens(placed, site.id, def.diveKeepOneOfTwo ? 2 : 1);
      if (tokens.length > 0) drawn.push(tokens);
    }
    consumeStep(state, prompt, stepIndex);
    pushLog(state, `${player.name} dived in ${def.name} (${drawn.length} token${drawn.length > 1 ? 's' : ''}).`);
    if (site.bonus.length > 0 && (def.diveBonusNeedsDiscIn?.some((id) => placed.discs[id] === seat) ?? true)) {
      grantRewards(state, seat, site.bonus, zoneSource(state, placed.zoneId, 'zone'));
    }
    const perDisc = (def.diveResearchPerDiscIn ?? []).filter((id) => placed.discs[id] === seat).length;
    if (perDisc > 0) grantRewards(state, seat, [{ kind: 'research', n: perDisc }]);
    for (const tokens of drawn) {
      if (tokens.length > 1) state.pending.unshift({ kind: 'dive-keep', seat, tokenIds: tokens });
      else state.pending.unshift({ kind: 'dive-resolve', seat, tokenId: tokens[0]! });
    }
    if (def.travelWhenDiveEmpty && placed.diveTokens.length === 0) {
      for (let off = 0; off < state.players.length; off++) {
        const s = (seat + off) % state.players.length;
        if (state.players[s]!.vessels.some((v) => v.zoneId === placed.zoneId)) {
          offerTravelFrom(state, s, placed.zoneId);
        }
      }
    }
    return state;
  }

  if (action.type === 'do-conserve') {
    if (!choice.options.includes('conserve')) throw new Error('Conserve is not available on this action.');
    const placed = state.zones.find((z) => z.zoneId === action.zoneId);
    if (!placed) throw new Error('Zone not found.');
    const discCost = conserveDiscCost(state, seat, placed);
    if (player.stagingDiscs < discCost) throw new Error('Conserve requires 1 Staging disc.');
    if (!canReachSite(state, player, placed, action.siteId, choice, 'conserve')) {
      throw new Error('You need a Vessel in that zone to Conserve.');
    }
    const def = zoneFor(state, placed.zoneId);
    const site = def.conserveSites.find((c) => c.id === action.siteId);
    if (!site || placed.discs[site.id] !== undefined) throw new Error('Conservation site is unavailable.');
    const cost = Math.max(0, site.cost - (choice.discount ?? 0));
    if (player.research < cost) throw new Error(`Requires ${cost} Research (you have ${player.research}).`);

    player.research -= cost;
    player.stagingDiscs -= discCost;
    placed.discs[site.id] = seat;
    consumeStep(state, prompt, stepIndex);
    pushLog(state, `${player.name} conserved in ${def.name} (cost ${cost} Research).`);
    const track = scenarioFor(state).printed?.cleanup;
    if (track && discCost === 0 && (player.cleanup ?? 0) < track.max) {
      player.cleanup = (player.cleanup ?? 0) + 1;
      pushLog(state, `${player.name} moved to Cleanup ${player.cleanup}.`);
    }
    const source = zoneSource(state, placed.zoneId, 'conserve');
    grantRewards(state, seat, site.rewards, source);
    if (site.discover) queueDiscover(state, seat, site.discover[0], site.discover[1], source);
    checkZoneLinks(state, placed, seat, 'conserve');
    if (
      def.conserveAgainWithDiscIn &&
      placed.discs[def.conserveAgainWithDiscIn] === seat &&
      !choice.isRepeat &&
      def.conserveSites.some((c) => placed.discs[c.id] === undefined)
    ) {
      state.pending.push({
        kind: 'action-step',
        seat,
        remaining: [{ options: ['conserve'], onlyZone: placed.zoneId, isRepeat: true }],
        sourceLabel: def.name,
      });
    }
    if (def.travelAfterConserve && player.vessels.some((v) => v.zoneId === placed.zoneId)) {
      offerTravelFrom(state, seat, placed.zoneId);
    }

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
    if (!placed || !canReachSite(state, player, placed, action.siteId, choice, 'journal')) {
      throw new Error('You need a Vessel in that zone to Journal.');
    }
    const def = zoneFor(state, placed.zoneId);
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
    if (site.rewards) grantRewards(state, seat, site.rewards, zoneSource(state, placed.zoneId, 'zone'));
    grantRewards(state, seat, jDef.youRewards, zoneSource(state, placed.zoneId));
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

function offerTravelFrom(state: EndeavorState, seat: number, zoneId: string): void {
  state.pending.push({
    kind: 'action-step',
    seat,
    remaining: [{ options: ['travel'], fromZone: zoneId }],
    sourceLabel: zoneFor(state, zoneId).name,
  });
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
    const def = zoneFor(state, z.zoneId);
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

/** Zones that count for a goal rule, for one player */
function zonesForRule(state: EndeavorState, seat: number, rule: Extract<GoalRule, { kind: 'count' }>): { placed: PlacedZone; discs: number; vessels: number }[] {
  const player = state.players[seat];
  if (!player) return [];
  const anchor = rule.fromZone && state.zones.find((z) => z.zoneId === rule.fromZone!.zoneId);
  return state.zones
    .filter((z) => {
      if (rule.cols && !rule.cols.includes(z.col)) return false;
      if (rule.depths && !rule.depths.includes(z.depth)) return false;
      if (rule.fromZone) {
        if (!anchor) return false;
        return rule.fromZone.side === 'left' ? z.col <= anchor.col : z.col >= anchor.col;
      }
      return true;
    })
    .map((placed) => {
      const def = zoneFor(state, placed.zoneId);
      const discs = Object.entries(placed.discs).filter(([siteId, owner]) => {
        if (owner !== seat) return false;
        const kind = siteKindOf(def, siteId);
        return kind != null && (!rule.sites || rule.sites.includes(kind));
      }).length;
      const vessels = rule.vessels ? player.vessels.filter((v) => v.zoneId === placed.zoneId).length : 0;
      return { placed, discs, vessels };
    })
    .filter((z) => z.discs + z.vessels > 0);
}

function ruleValue(state: EndeavorState, seat: number, rule: GoalRule): number {
  switch (rule.kind) {
    case 'count': {
      const zones = zonesForRule(state, seat, rule);
      return rule.per === 'zone' ? zones.length : zones.reduce((n, z) => n + z.discs + z.vessels, 0);
    }
    case 'discovered':
      return Object.values(state.mission?.discoveredBy ?? {}).filter((s) => s === seat).length;
    case 'cleanup':
      return state.players[seat]?.cleanup ?? 0;
    case 'impact-group':
      return scenarioFor(state)
        .impactHexes.filter((h) => h.group === rule.group)
        .reduce((n, h) => n + hexSeats(state, h.id).filter((s) => s === seat).length, 0);
    case 'milestone':
      return (state.mission?.milestones[rule.key] ?? []).some((m) => m.seat === seat) ? 1 : 0;
    case 'best-field':
      return Math.max(...Object.values(playerFieldCounts(state, seat)));
    case 'field-sets':
      return Math.min(...Object.values(playerFieldCounts(state, seat)));
  }
}

/** How a goal scores right now. Null while nobody has picked its scoring option. */
export function activeGoalScoring(
  state: EndeavorState,
  goal: ScenarioGoalDef
): GoalScoring | GoalOptionDef | null {
  if (goal.options) {
    const choice = state.mission?.goalChoices[goal.id];
    return goal.options.find((o) => o.id === choice?.optionId) ?? null;
  }
  return goal.scoring ?? null;
}

/** The number a player has for a goal: discs, zones, steps, ... (before VP and leader bonuses) */
export function goalValueForPlayer(state: EndeavorState, seat: number, goal: ScenarioGoalDef): number {
  if (!goal.scoring) return goalMetricForPlayer(state, seat, goal.metric);
  const scoring = activeGoalScoring(state, goal);
  return scoring ? ruleValue(state, seat, scoring.rule) : 0;
}

/** Leader bonuses for most / second most. A tie for most gives every tied player the first bonus. */
function addLeaderBonuses(vals: number[], first: number, second: number, add: (seat: number, vp: number) => void): void {
  const ranked = [...new Set(vals.filter((v) => v > 0))].sort((x, y) => y - x);
  if (ranked[0] == null) return;
  const leaders = vals.filter((v) => v === ranked[0]).length;
  vals.forEach((v, seat) => {
    if (v === ranked[0]) add(seat, first);
    else if (leaders === 1 && v === ranked[1]) add(seat, second);
  });
}

function printedGoalPoints(state: EndeavorState, goal: ScenarioGoalDef): number[] {
  const scoring = activeGoalScoring(state, goal);
  const vals = state.players.map((_, seat) => goalValueForPlayer(state, seat, goal));
  const points = vals.map((v) => v * (scoring?.vpPer ?? 1));
  const add = (seat: number, vp: number) => {
    points[seat]! += vp;
  };
  const chooser = state.mission?.goalChoices[goal.id]?.seat;
  if (goal.chooserVp && chooser != null) add(chooser, goal.chooserVp);
  if (state.mode !== 'competitive' || !scoring) return points;
  if (scoring.rule.kind === 'milestone') {
    const order = state.mission?.milestones[scoring.rule.key] ?? [];
    if (order[0]) add(order[0].seat, goal.firstBonus);
    if (order[1]) add(order[1].seat, goal.secondBonus);
  } else if (goal.fieldMajorityBonus) {
    // Mission 3 Goal 3: the most of each Field symbol (ties all score)
    for (const f of ['blue', 'yellow', 'brown', 'green'] as const) {
      const counts = state.players.map((_, seat) => playerFieldCounts(state, seat)[f]);
      addLeaderBonuses(counts, goal.fieldMajorityBonus, 0, add);
    }
  } else {
    addLeaderBonuses(vals, goal.firstBonus, goal.secondBonus, add);
  }
  for (const m of goal.majorities ?? []) {
    const counts = state.players.map(
      (_, seat) =>
        state.zones.filter(
          (z) =>
            state.mission?.discoveredBy[z.zoneId] === seat &&
            (m.depth == null || z.depth === m.depth) &&
            (m.col == null || z.col === m.col)
        ).length
    );
    addLeaderBonuses(counts, m.vp, 0, add);
  }
  return points;
}

/** Team progress on a printed mission goal */
function printedCoopGoal(
  state: EndeavorState,
  goal: ScenarioGoalDef
): { met: boolean; current: number; target: number; note?: string } {
  const scoring =
    activeGoalScoring(state, goal) ?? (goal.scoring?.coopCheck === 'by-round' ? goal.scoring : null);
  const pCount = Math.min(4, Math.max(1, state.players.length)) as 1 | 2 | 3 | 4;
  const target = (scoring ?? goal).coopThresholds[pCount];
  if (!scoring) {
    return { met: false, current: 0, target, note: 'No scoring option chosen' };
  }
  const seats = state.players.map((_, seat) => seat);
  if (scoring.coopCheck === 'by-round') {
    const done = state.mission?.milestones[scoring.coopMilestone ?? '']?.[0]?.round;
    return {
      met: done != null && done <= target,
      current: done ?? 0,
      target,
      note: done == null ? `Not done (needed by round ${target})` : `Done in round ${done} (needed by round ${target})`,
    };
  }
  let current: number;
  const rule = scoring.rule;
  if (scoring.coopCheck === 'ocean-zones') current = state.zones.length;
  else if (scoring.coopCheck === 'each-player') current = Math.min(...seats.map((s) => ruleValue(state, s, rule)));
  else if (rule.kind === 'count' && scoring.coopCheck === 'distinct-zones') {
    current = new Set(seats.flatMap((s) => zonesForRule(state, s, rule).map((z) => z.placed.zoneId))).size;
  } else if (rule.kind === 'count' && scoring.coopCheck === 'shared-zones') {
    const per = seats.map((s) => new Set(zonesForRule(state, s, rule).map((z) => z.placed.zoneId)));
    current = state.zones.filter((z) => per.every((set) => set.has(z.zoneId))).length;
  } else current = seats.reduce((n, s) => n + ruleValue(state, s, rule), 0);
  return { met: current >= target, current, target };
}

/** Team progress on any mission goal */
export function coopGoalProgress(
  state: EndeavorState,
  goal: ScenarioGoalDef
): { met: boolean; current: number; target: number; note?: string } {
  if (goal.scoring) return printedCoopGoal(state, goal);
  const pCount = Math.min(4, Math.max(1, state.players.length)) as 1 | 2 | 3 | 4;
  const current = state.players.reduce((sum, _, seat) => sum + goalMetricForPlayer(state, seat, goal.metric), 0);
  return { met: current >= goal.coopThresholds[pCount], current, target: goal.coopThresholds[pCount] };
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
          const zDef = zoneFor(state, z.zoneId);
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
          const zDef = zoneFor(state, z.zoneId);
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
        const emptyDiveSites = state.zones.reduce((n, z) => {
          const zDef = zoneFor(state, z.zoneId);
          const sites = zDef.diveSites?.length ?? ((zDef.diveCount ?? 0) > 0 ? 1 : 0);
          return n + sites - openDiveSites(state, z).length;
        }, 0);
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
          const zDef = zoneFor(state, z.zoneId);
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
  const scenario = scenarioFor(state);
  const n = state.players.length;

  // Precompute goal points with exact 1st/2nd leader tie rules (rulebook p.15)
  const goalPoints: number[][] = Array.from({ length: n }, () => scenario.goals.map(() => 0));

  scenario.goals.forEach((goal, gIdx) => {
    if (goal.scoring) {
      printedGoalPoints(state, goal).forEach((vp, seat) => {
        goalPoints[seat]![gIdx] = vp;
      });
      return;
    }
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
      impact += occ.filter((s) => s === seat).length * impactHexVp(state, hex, seat);
    }
    if (scenario.printed?.secondClusterVp) {
      impact += (impactClusters(state, seat)[1] ?? 0) * scenario.printed.secondClusterVp;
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
  const scenario = scenarioFor(state);
  const pCount = Math.min(4, Math.max(1, state.players.length)) as 1 | 2 | 3 | 4;
  const scores = computeAllScores(state);
  const details: NonNullable<EndeavorState['coopResult']>['details'] = [];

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
    details.push({ title: g.title, ...coopGoalProgress(state, g) });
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
        const d = zoneFor(state, z.zoneId);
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
        return scenarioFor(state).printed?.movingMarkers
          ? `${p.name}: Move or place an Impact marker on the Impact Board`
          : `${p.name}: Place an Impact marker on the Impact Board`;
      case 'discover-draw':
        return `${p.name}: Pick 2 depth stacks to draw Ocean Zones from`;
      case 'discover-place':
        return `${p.name}: Choose 1 Ocean Zone and a column to place it`;
      case 'move-zone':
        return `${p.name}: Choose where ${zoneFor(state, top.zoneId).name} moves`;
      case 'dive-keep':
        return `${p.name}: Keep one of the revealed Dive tokens`;
      case 'goal-option':
        return `${p.name}: Choose how ${
          scenarioFor(state).goals.find((g) => g.id === top.goalId)?.title ?? 'the goal'
        } scores`;
      case 'reassign':
        return `${p.name}: Reassign ${top.remaining} more Specialist(s) to Staging`;
      case 'dive-resolve':
        return `${p.name}: Resolve Dive Token (${diveTokenById(top.tokenId).name})`;
      case 'action-step':
        return `${p.name}: Perform action from ${top.sourceLabel}`;
      case 'copy-specialist':
        return `${p.name}: Choose another Specialist to copy`;
      case 'pick-launch':
        return `${p.name}: Choose a Depth-1 zone to launch your ${p.vessels.length === 0 ? 'first' : 'new'} Vessel`;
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
