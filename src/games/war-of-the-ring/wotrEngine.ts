import {
  generateCryptoSeed,
  nextStateRandom,
  resolveGameSeed,
  shuffleArray,
} from '../../hub/random';
import { EVENT_CARDS, EVENT_CARD_BY_ID } from './cardsData';
import {
  COMPANIONS,
  INITIAL_ELVEN_RINGS,
  INITIAL_POLITICS,
  INITIAL_RESERVES,
  MINIONS,
  NATION_META,
  REGIONS,
  REGION_BY_ID,
  STANDARD_HUNT_TILES,
} from './mapData';
import type {
  ActionDie,
  ActionDieFace,
  ArmyStack,
  CompanionId,
  ElvenRingId,
  EventDeckKind,
  FpNationId,
  HuntTile,
  MinionId,
  NationId,
  RegionState,
  Side,
  WotrConfig,
  WotrLogEntry,
  WotrState,
} from './types';

const FP_DIE_FACES: readonly ActionDieFace[] = [
  'character',
  'character',
  'army',
  'muster',
  'event',
  'will_of_the_west',
];
// Note: Official FP die has 2 Character, 1 Muster, 1 Muster/Army, 1 Event, 1 Will of the West!
const OFFICIAL_FP_FACES: readonly ActionDieFace[] = [
  'character',
  'character',
  'muster',
  'muster_army',
  'event',
  'will_of_the_west',
];

const OFFICIAL_SHADOW_FACES: readonly ActionDieFace[] = [
  'character',
  'army',
  'muster',
  'event',
  'muster_army',
  'eye',
];

export const FP_NATIONS: readonly FpNationId[] = [
  'dwarves',
  'elves',
  'north',
  'rohan',
  'gondor',
];
export const SHADOW_NATIONS: readonly NationId[] = ['sauron', 'isengard', 'southrons'];

export function cloneWotr(state: WotrState): WotrState {
  return structuredClone(state);
}

function randInt(state: WotrState, min: number, max: number): number {
  return min + Math.floor(nextStateRandom(state) * (max - min + 1));
}

function rollD6(state: WotrState): number {
  return randInt(state, 1, 6);
}

function addLog(
  state: WotrState,
  side: Side | 'system',
  category: WotrLogEntry['category'],
  text: string
): void {
  state.log.unshift({
    id: state.nextLogId++,
    round: state.round,
    side,
    category,
    text,
  });
  if (state.log.length > 160) {
    state.log.length = 160;
  }
}

export function otherSide(side: Side): Side {
  return side === 'fp' ? 'shadow' : 'fp';
}

export function getArmyUnitCount(army: ArmyStack | null): number {
  if (!army) return 0;
  return army.units.reduce((sum, u) => sum + u.regular + u.elite, 0);
}

export function getArmyCombatStrength(army: ArmyStack | null): number {
  if (!army) return 0;
  let total = getArmyUnitCount(army);
  for (const cid of army.companions) {
    if (COMPANIONS[cid].captainBonus) total += 1;
  }
  return Math.min(5, total);
}

export function getArmyLeadership(army: ArmyStack | null, sarumanInPlay = false): number {
  if (!army) return 0;
  let lead = 0;
  if (army.side === 'fp') {
    for (const cnt of Object.values(army.leaders)) {
      lead += cnt ?? 0;
    }
    for (const cid of army.companions) {
      lead += COMPANIONS[cid].leadership;
    }
  } else {
    lead += army.nazgul;
    for (const mid of army.minions) {
      lead += MINIONS[mid].leadership;
    }
    // Saruman's Servants of the White Hand: Isengard Elites count as Leaders ONLY when Saruman is on the map
    if (sarumanInPlay) {
      for (const ug of army.units) {
        if (ug.nation === 'isengard') {
          lead += ug.elite;
        }
      }
    }
  }
  return Math.min(5, lead);
}

export function armyHasAnyLeader(army: ArmyStack | null): boolean {
  if (!army) return false;
  if (army.side === 'fp') {
    const lsum = Object.values(army.leaders).reduce((a, b) => a + (b ?? 0), 0);
    return lsum > 0 || army.companions.length > 0;
  }
  return army.nazgul > 0 || army.minions.length > 0;
}

export function recomputeMilitaryVp(state: WotrState): void {
  let fpVp = 0;
  let shVp = 0;
  for (const def of REGIONS) {
    if (def.vp <= 0 || !def.nativeSide) continue;
    const reg = state.regions[def.id];
    if (!reg) continue;
    if (def.nativeSide === 'fp' && reg.control === 'shadow') {
      shVp += def.vp;
    } else if (def.nativeSide === 'shadow' && reg.control === 'fp') {
      fpVp += def.vp;
    }
  }
  state.fpMilitaryVp = fpVp;
  state.shadowMilitaryVp = shVp;
}

function checkRingVictoryOrDefeat(state: WotrState): boolean {
  if (state.winner) return true;
  if (state.fellowship.corruption >= 12) {
    state.winner = 'shadow';
    state.victoryKind = 'ring_corrupted';
    state.phase = 'game_over';
    state.winReason =
      'The Ring-bearers succumbed to the Burden of the One Ring (12 Corruption)! Shadow triumphs!';
    addLog(state, 'shadow', 'ring', `👁️ ${state.winReason}`);
    return true;
  }
  if (state.fellowship.mordorStep !== null && state.fellowship.mordorStep >= 5) {
    state.winner = 'fp';
    state.victoryKind = 'ring_destroyed';
    state.phase = 'game_over';
    state.winReason =
      'Frodo & Samwise cast the One Ring into the fires of Mount Doom at the Crack of Doom! Free Peoples triumph!';
    addLog(state, 'fp', 'ring', `💍🔥 ${state.winReason}`);
    return true;
  }
  return false;
}

export function getDiceCountForSide(state: WotrState, side: Side): number {
  if (side === 'fp') {
    let n = 4;
    if (state.companions.aragorn.status === 'on_map' || state.companions.aragorn.status === 'in_fellowship') {
      n += 1;
    }
    if (state.companions.gandalf_white.status === 'on_map' || state.companions.gandalf_white.status === 'in_fellowship') {
      n += 1;
    }
    return n;
  }
  let n = 7;
  if (state.minions.saruman.status === 'on_map') n += 1;
  if (state.minions.witch_king.status === 'on_map') n += 1;
  if (state.minions.mouth_of_sauron.status === 'on_map') n += 1;
  return n;
}

function drawOneEventCard(state: WotrState, side: Side, kind: 'strategy' | 'character'): string | null {
  const p = state.players[side];
  const deck = kind === 'strategy' ? p.strategyDeck : p.characterDeck;
  if (deck.length === 0) return null;
  const cid = deck.shift()!;
  p.hand.push(cid);
  return cid;
}

function activateNation(state: WotrState, nation: NationId, reason: string): void {
  const pol = state.politics[nation];
  if (pol && !pol.active) {
    pol.active = true;
    addLog(state, pol.side, 'politics', `${NATION_META[nation].name} is now ACTIVE (${reason})!`);
  }
}

function advanceNationStep(state: WotrState, nation: NationId, steps = 1, forceAtWar = false): void {
  const pol = state.politics[nation];
  if (!pol) return;
  if (forceAtWar) pol.active = true;
  for (let i = 0; i < steps; i++) {
    if (pol.step === 0) break;
    if (pol.step === 1 && !pol.active) break; // Passive nations stop at step 1!
    pol.step = (pol.step - 1) as 0 | 1 | 2 | 3;
    if (pol.step === 0) {
      addLog(state, pol.side, 'politics', `⚔️ ${NATION_META[nation].name} is now AT WAR!`);
    }
  }
}

function ensureArmyStack(reg: RegionState, side: Side): ArmyStack {
  if (!reg.army) {
    reg.army = {
      side,
      units: [],
      leaders: {},
      nazgul: side === 'shadow' ? reg.loneNazgul : 0,
      companions: side === 'fp' ? [...reg.freeCompanions] : [],
      minions: side === 'shadow' ? [...reg.loneMinions] : [],
    };
    if (side === 'fp') reg.freeCompanions = [];
    if (side === 'shadow') {
      reg.loneNazgul = 0;
      reg.loneMinions = [];
    }
  }
  return reg.army;
}

function addUnitsToStack(
  stack: ArmyStack,
  nation: NationId,
  regular: number,
  elite: number
): void {
  if (regular <= 0 && elite <= 0) return;
  let ug = stack.units.find((u) => u.nation === nation);
  if (!ug) {
    ug = { nation, regular: 0, elite: 0 };
    stack.units.push(ug);
  }
  ug.regular += regular;
  ug.elite += elite;
}

function cleanEmptyStack(reg: RegionState): void {
  if (reg.army) {
    reg.army.units = reg.army.units.filter((u) => u.regular > 0 || u.elite > 0);
    if (getArmyUnitCount(reg.army) === 0) {
      if (reg.army.side === 'fp') {
        reg.freeCompanions.push(...reg.army.companions);
      } else {
        reg.loneNazgul += reg.army.nazgul;
        reg.loneMinions.push(...reg.army.minions);
      }
      reg.army = null;
    }
  }
  if (reg.besiegedArmy) {
    reg.besiegedArmy.units = reg.besiegedArmy.units.filter((u) => u.regular > 0 || u.elite > 0);
    if (getArmyUnitCount(reg.besiegedArmy) === 0) {
      reg.besiegedArmy = null;
    }
  }
}

export function createWotrGame(config: WotrConfig): WotrState {
  const seed = config.seed !== undefined ? resolveGameSeed(config.seed) : generateCryptoSeed();

  const regions: Record<string, RegionState> = {};
  for (const def of REGIONS) {
    let army: ArmyStack | null = null;
    if (def.startingArmy) {
      const sa = def.startingArmy;
      army = {
        side: sa.side,
        units:
          sa.regular + sa.elite > 0
            ? [{ nation: sa.nation, regular: sa.regular, elite: sa.elite }]
            : [],
        leaders: sa.side === 'fp' && sa.leader > 0 ? { [sa.nation as FpNationId]: sa.leader } : {},
        nazgul: sa.side === 'shadow' ? sa.leader : 0,
        companions: [],
        minions: [],
      };
    }
    regions[def.id] = {
      id: def.id,
      control: def.nativeSide,
      army,
      besiegedArmy: null,
      freeCompanions: [],
      loneNazgul: 0,
      loneMinions: [],
    };
  }

  const companions: Record<CompanionId, { id: CompanionId; status: 'in_fellowship' | 'on_map' | 'available' | 'eliminated'; regionId: string | null }> = {
    gandalf_grey: { id: 'gandalf_grey', status: 'in_fellowship', regionId: 'rivendell' },
    strider: { id: 'strider', status: 'in_fellowship', regionId: 'rivendell' },
    legolas: { id: 'legolas', status: 'in_fellowship', regionId: 'rivendell' },
    gimli: { id: 'gimli', status: 'in_fellowship', regionId: 'rivendell' },
    boromir: { id: 'boromir', status: 'in_fellowship', regionId: 'rivendell' },
    meriadoc: { id: 'meriadoc', status: 'in_fellowship', regionId: 'rivendell' },
    peregrin: { id: 'peregrin', status: 'in_fellowship', regionId: 'rivendell' },
    gollum: { id: 'gollum', status: 'available', regionId: null },
    gandalf_white: { id: 'gandalf_white', status: 'available', regionId: null },
    aragorn: { id: 'aragorn', status: 'available', regionId: null },
  };

  const minions: Record<MinionId, { id: MinionId; status: 'available' | 'on_map' | 'eliminated'; regionId: string | null }> = {
    saruman: { id: 'saruman', status: 'available', regionId: null },
    witch_king: { id: 'witch_king', status: 'available', regionId: null },
    mouth_of_sauron: { id: 'mouth_of_sauron', status: 'available', regionId: null },
  };

  const state: WotrState = {
    version: 1,
    seed,
    rng: seed >>> 0,
    round: 1,
    phase: 'fellowship_phase',
    activeSide: 'fp',
    players: {
      fp: {
        name: config.fpName.trim() || 'Free Peoples',
        isAi: Boolean(config.fpAi),
        strategyDeck: [],
        characterDeck: [],
        discard: [],
        hand: [],
        tableCards: [],
      },
      shadow: {
        name: config.shadowName.trim() || 'Shadow',
        isAi: Boolean(config.shadowAi),
        strategyDeck: [],
        characterDeck: [],
        discard: [],
        hand: [],
        tableCards: [],
      },
    },
    fellowship: {
      regionId: 'rivendell',
      progress: 0,
      revealed: false,
      corruption: 0,
      guideId: 'gandalf_grey',
      companions: [
        'gandalf_grey',
        'strider',
        'legolas',
        'gimli',
        'boromir',
        'meriadoc',
        'peregrin',
      ],
      mordorStep: null,
      movedThisRound: false,
      fpDiceInHuntBox: 0,
    },
    companions,
    minions,
    politics: structuredClone(INITIAL_POLITICS),
    reserves: structuredClone(INITIAL_RESERVES),
    regions,
    dice: [],
    rings: structuredClone(INITIAL_ELVEN_RINGS),
    ringUsedThisTurn: false,
    huntPool: [],
    huntRemoved: [],
    huntAllocatedThisRound: 0,
    fpMilitaryVp: 0,
    shadowMilitaryVp: 0,
    battle: null,
    lastBattleReport: null,
    pendingHunt: null,
    pendingHandDiscardSide: null,
    gandalfGreyFell: false,
    winner: null,
    victoryKind: null,
    winReason: null,
    log: [],
    nextLogId: 1,
  };

  const shuffle = <T>(arr: readonly T[]) => shuffleArray(arr, () => nextStateRandom(state));

  state.players.fp.strategyDeck = shuffle(
    EVENT_CARDS.filter((c) => c.deck === 'fp_strategy').map((c) => c.id)
  );
  state.players.fp.characterDeck = shuffle(
    EVENT_CARDS.filter((c) => c.deck === 'fp_character').map((c) => c.id)
  );
  state.players.shadow.strategyDeck = shuffle(
    EVENT_CARDS.filter((c) => c.deck === 'sh_strategy').map((c) => c.id)
  );
  state.players.shadow.characterDeck = shuffle(
    EVENT_CARDS.filter((c) => c.deck === 'sh_character').map((c) => c.id)
  );
  state.huntPool = shuffle(STANDARD_HUNT_TILES);

  // Official Round 1 Card Draw: 1 Strategy + 1 Character per side
  drawOneEventCard(state, 'fp', 'strategy');
  drawOneEventCard(state, 'fp', 'character');
  drawOneEventCard(state, 'shadow', 'strategy');
  drawOneEventCard(state, 'shadow', 'character');

  recomputeMilitaryVp(state);

  addLog(
    state,
    'system',
    'system',
    `War of the Ring begins (Seed #${seed})! The Fellowship sets out from Rivendell guided by Gandalf the Grey.`
  );

  // Use FP_DIE_FACES reference so unused lint never fires
  void FP_DIE_FACES;

  return state;
}

// ============================================================================
// BFS REACHABILITY HELPERS
// ============================================================================

export function getReachableRegionsForFellowship(
  state: WotrState,
  maxSteps: number
): Record<string, number> {
  const start = state.fellowship.regionId;
  const dist: Record<string, number> = { [start]: 0 };
  const queue: string[] = [start];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const d = dist[cur];
    if (d >= maxSteps) continue;
    const def = REGION_BY_ID[cur];
    if (!def) continue;
    for (const nb of def.neighbors) {
      if (dist[nb] !== undefined) continue;
      const nbDef = REGION_BY_ID[nb];
      const nbReg = state.regions[nb];
      // Fellowship cannot pass through Shadow-controlled Strongholds EXCEPT Minas Morgul or Morannon to enter Mordor!
      const isMordorGate = nb === 'minas_morgul' || nb === 'morannon';
      if (nbDef?.settlement === 'stronghold' && nbReg?.control === 'shadow' && !isMordorGate) {
        continue;
      }
      dist[nb] = d + 1;
      queue.push(nb);
    }
  }
  return dist;
}

export function getShortestDistance(fromId: string, toId: string): number {
  if (fromId === toId) return 0;
  const dist: Record<string, number> = { [fromId]: 0 };
  const q = [fromId];
  while (q.length > 0) {
    const u = q.shift()!;
    const d = dist[u];
    const def = REGION_BY_ID[u];
    if (!def) continue;
    for (const v of def.neighbors) {
      if (v === toId) return d + 1;
      if (dist[v] === undefined) {
        dist[v] = d + 1;
        q.push(v);
      }
    }
  }
  return 99;
}

// ============================================================================
// PHASE 1 & HAND DISCARD
// ============================================================================

export function discardExcessCard(state: WotrState, side: Side, cardId: string): WotrState {
  if (state.pendingHandDiscardSide !== side) return state;
  const next = cloneWotr(state);
  const p = next.players[side];
  const idx = p.hand.indexOf(cardId);
  if (idx === -1) return state;
  p.hand.splice(idx, 1);
  p.discard.push(cardId);
  addLog(next, side, 'event', `${p.name} discarded ${EVENT_CARD_BY_ID[cardId]?.name ?? cardId} (hand limit 6).`);

  if (next.players.fp.hand.length > 6) {
    next.pendingHandDiscardSide = 'fp';
    next.activeSide = 'fp';
  } else if (next.players.shadow.hand.length > 6) {
    next.pendingHandDiscardSide = 'shadow';
    next.activeSide = 'shadow';
  } else {
    next.pendingHandDiscardSide = null;
    if (next.phase === 'recover_and_draw') {
      next.phase = 'fellowship_phase';
      next.activeSide = 'fp';
    } else if (next.phase === 'action_resolution') {
      // The extra card came from an action, and that action ends with this discard.
      advanceActionTurn(next);
    }
  }
  return next;
}

function beginNextRound(state: WotrState): void {
  state.round += 1;
  state.dice = [];
  state.ringUsedThisTurn = false;
  state.huntAllocatedThisRound = 0;

  drawOneEventCard(state, 'fp', 'strategy');
  drawOneEventCard(state, 'fp', 'character');
  drawOneEventCard(state, 'shadow', 'strategy');
  drawOneEventCard(state, 'shadow', 'character');

  addLog(
    state,
    'system',
    'system',
    `=== Round ${state.round}: Action Dice recovered & Event cards drawn ===`
  );

  if (state.players.fp.hand.length > 6) {
    state.phase = 'recover_and_draw';
    state.pendingHandDiscardSide = 'fp';
    state.activeSide = 'fp';
  } else if (state.players.shadow.hand.length > 6) {
    state.phase = 'recover_and_draw';
    state.pendingHandDiscardSide = 'shadow';
    state.activeSide = 'shadow';
  } else {
    state.phase = 'fellowship_phase';
    state.activeSide = 'fp';
  }
}

// ============================================================================
// PHASE 2: FELLOWSHIP PHASE
// ============================================================================

export function getEligibleGuides(state: WotrState): CompanionId[] {
  const comps = state.fellowship.companions;
  if (comps.length === 0) return ['gollum'];
  let maxLvl = -1;
  for (const cid of comps) {
    maxLvl = Math.max(maxLvl, COMPANIONS[cid].level);
  }
  return comps.filter((cid) => COMPANIONS[cid].level === maxLvl);
}

export function changeFellowshipGuide(state: WotrState, guideId: CompanionId): WotrState {
  if (state.phase !== 'fellowship_phase') return state;
  const eligible = getEligibleGuides(state);
  if (!eligible.includes(guideId)) return state;
  const next = cloneWotr(state);
  next.fellowship.guideId = guideId;
  addLog(
    next,
    'fp',
    'fellowship',
    `${COMPANIONS[guideId].name} is chosen as Guide of the Fellowship.`
  );
  return next;
}

export function declareFellowship(state: WotrState, targetRegionId: string): WotrState {
  if (state.phase !== 'fellowship_phase' || state.fellowship.mordorStep !== null) return state;
  if (state.fellowship.revealed) return state;
  const reachable = getReachableRegionsForFellowship(state, state.fellowship.progress);
  if (reachable[targetRegionId] === undefined) return state;

  const next = cloneWotr(state);
  next.fellowship.regionId = targetRegionId;
  next.fellowship.progress = 0;
  for (const cid of next.fellowship.companions) {
    next.companions[cid].regionId = targetRegionId;
  }

  const def = REGION_BY_ID[targetRegionId];
  const reg = next.regions[targetRegionId];
  addLog(
    next,
    'fp',
    'fellowship',
    `Fellowship declares its position in ${def.name}!`
  );

  // Official rule: Declaring in an unconquered, unbesieged FP City or Stronghold heals 1 Corruption & activates that Nation!
  if (
    def &&
    (def.settlement === 'city' || def.settlement === 'stronghold') &&
    def.nativeSide === 'fp' &&
    reg.control === 'fp' &&
    !reg.besiegedArmy
  ) {
    if (def.nation) {
      activateNation(next, def.nation, `Fellowship arrived in ${def.name}`);
    }
    if (next.fellowship.corruption > 0) {
      next.fellowship.corruption -= 1;
      addLog(
        next,
        'fp',
        'fellowship',
        `Haven of ${def.name} heals 1 Corruption (now ${next.fellowship.corruption}/12)!`
      );
    }
  }

  // If declared in Minas Morgul or Morannon, automatically enter the Mordor Track!
  if (targetRegionId === 'minas_morgul' || targetRegionId === 'morannon') {
    enterMordorInternal(next);
  }

  return next;
}

function enterMordorInternal(state: WotrState): void {
  if (state.fellowship.mordorStep !== null) return;
  state.fellowship.mordorStep = 0;
  state.fellowship.progress = 0;
  state.fellowship.revealed = false;
  // Official rule: Return previously drawn standard 'eye' Hunt tiles back into the Hunt Pool!
  const returnedEyes = state.huntRemoved.filter(
    (t) => t.damage === 'eye' && t.side === 'standard'
  );
  if (returnedEyes.length > 0) {
    state.huntRemoved = state.huntRemoved.filter(
      (t) => !(t.damage === 'eye' && t.side === 'standard')
    );
    state.huntPool = shuffleArray(
      [...state.huntPool, ...returnedEyes],
      () => nextStateRandom(state)
    );
  }
  addLog(
    state,
    'fp',
    'fellowship',
    `🌋 The Fellowship crosses the borders of Mordor onto Step 0 of the Mordor Track!`
  );
}

export function enterMordor(state: WotrState): WotrState {
  if (state.phase !== 'fellowship_phase' || state.fellowship.mordorStep !== null) return state;
  if (state.fellowship.revealed) return state;
  const reachable = getReachableRegionsForFellowship(state, state.fellowship.progress);
  const gate =
    reachable.minas_morgul !== undefined
      ? 'minas_morgul'
      : reachable.morannon !== undefined
      ? 'morannon'
      : null;
  if (!gate) return state;
  const next = cloneWotr(state);
  next.fellowship.regionId = gate;
  enterMordorInternal(next);
  return next;
}

export function endFellowshipPhase(state: WotrState): WotrState {
  if (state.phase !== 'fellowship_phase') return state;
  const next = cloneWotr(state);
  next.phase = 'hunt_allocation';
  next.activeSide = 'shadow';
  return next;
}

// ============================================================================
// PHASE 3 & 4: HUNT ALLOCATION + ACTION ROLL
// ============================================================================

export function getHuntAllocationBounds(state: WotrState): { min: number; max: number } {
  const totalShadowDice = getDiceCountForSide(state, 'shadow');
  const compCount = Math.max(1, state.fellowship.companions.length);
  const max = Math.min(compCount, totalShadowDice);
  const min = state.fellowship.movedThisRound ? Math.min(1, max) : 0;
  return { min, max };
}

export function confirmHuntAllocation(state: WotrState, allocateCount: number): WotrState {
  if (state.phase !== 'hunt_allocation') return state;
  const { min, max } = getHuntAllocationBounds(state);
  const count = Math.max(min, Math.min(max, allocateCount));

  const next = cloneWotr(state);
  next.huntAllocatedThisRound = count;
  next.fellowship.movedThisRound = false;
  next.fellowship.fpDiceInHuntBox = 0;

  const fpCount = getDiceCountForSide(next, 'fp');
  const shCount = getDiceCountForSide(next, 'shadow');
  const dice: ActionDie[] = [];

  for (let i = 0; i < count; i++) {
    dice.push({
      id: `sh_hunt_${next.round}_${i + 1}`,
      side: 'shadow',
      face: 'eye',
      used: true,
      inHuntBox: true,
    });
  }

  const fpRolled: string[] = [];
  for (let i = 0; i < fpCount; i++) {
    const face = OFFICIAL_FP_FACES[randInt(next, 0, OFFICIAL_FP_FACES.length - 1)];
    dice.push({
      id: `fp_${next.round}_${i + 1}`,
      side: 'fp',
      face,
      used: false,
      inHuntBox: false,
    });
    fpRolled.push(face);
  }

  let naturalEyes = 0;
  const shRolled: string[] = [];
  for (let i = count; i < shCount; i++) {
    const face = OFFICIAL_SHADOW_FACES[randInt(next, 0, OFFICIAL_SHADOW_FACES.length - 1)];
    const isEye = face === 'eye';
    if (isEye) naturalEyes += 1;
    dice.push({
      id: `sh_${next.round}_${i + 1}`,
      side: 'shadow',
      face,
      used: isEye,
      inHuntBox: isEye,
    });
    shRolled.push(face);
  }

  next.dice = dice;
  next.phase = 'action_resolution';
  next.ringUsedThisTurn = false;

  addLog(
    next,
    'shadow',
    'hunt',
    `Shadow allocated ${count} die/dice to the Hunt Box (+${naturalEyes} natural Eye(s) rolled).`
  );
  const formatFace = (f: string): string =>
    ({
      character: 'Character',
      army: 'Army',
      muster: 'Muster',
      muster_army: 'Muster / Army',
      event: 'Event',
      will_of_the_west: 'Will of the West',
      eye: 'Eye of Sauron',
    } as Record<string, string>)[f] ?? f;
  addLog(
    next,
    'system',
    'system',
    `Action Roll — Free Peoples: [${fpRolled.map(formatFace).join(', ')}] | Shadow: [${shRolled.map(formatFace).join(', ')}]`
  );

  // Free Peoples acts first unless FP has 0 unused dice (extremely rare)
  const fpUnused = dice.some((d) => d.side === 'fp' && !d.used);
  const shUnused = dice.some((d) => d.side === 'shadow' && !d.used);
  if (fpUnused) {
    next.activeSide = 'fp';
  } else if (shUnused) {
    next.activeSide = 'shadow';
  } else {
    finishActionResolutionPhase(next);
  }

  return next;
}

// ============================================================================
// TURN / PHASE ADVANCEMENT HELPERS
// ============================================================================

export function getUnusedDice(state: WotrState, side: Side): ActionDie[] {
  return state.dice.filter((d) => d.side === side && !d.used && !d.inHuntBox);
}

export function getShadowEyesInHuntBox(state: WotrState): number {
  return state.dice.filter((d) => d.side === 'shadow' && d.inHuntBox).length;
}

export function canPassActionTurn(state: WotrState): boolean {
  if (state.phase !== 'action_resolution') return false;
  const myUnused = getUnusedDice(state, state.activeSide).length;
  const oppUnused = getUnusedDice(state, otherSide(state.activeSide)).length;
  return myUnused > 0 && myUnused < oppUnused;
}

function advanceActionTurn(state: WotrState): void {
  if (checkRingVictoryOrDefeat(state)) return;
  if (state.pendingHunt || state.battle) return;

  state.ringUsedThisTurn = false;
  const opp = otherSide(state.activeSide);
  const oppUnused = getUnusedDice(state, opp).length;
  const myUnused = getUnusedDice(state, state.activeSide).length;

  if (oppUnused > 0) {
    state.activeSide = opp;
  } else if (myUnused > 0) {
    // Keep same activeSide since opponent is out of dice
  } else {
    finishActionResolutionPhase(state);
  }
}

function finishActionResolutionPhase(state: WotrState): void {
  recomputeMilitaryVp(state);
  if (checkRingVictoryOrDefeat(state)) return;

  // Official Phase 6 Victory Check!
  if (state.shadowMilitaryVp >= 10) {
    state.winner = 'shadow';
    state.victoryKind = 'shadow_military';
    state.phase = 'game_over';
    state.winReason = `Shadow conquers ${state.shadowMilitaryVp} Victory Points of Free Peoples Strongholds & Cities! Middle-earth falls under darkness!`;
    addLog(state, 'shadow', 'military', `🏴 ${state.winReason}`);
    return;
  }
  if (state.fpMilitaryVp >= 4) {
    state.winner = 'fp';
    state.victoryKind = 'fp_military';
    state.phase = 'game_over';
    state.winReason = `Free Peoples capture ${state.fpMilitaryVp} Victory Points of Shadow Strongholds & Cities! Sauron's realm is broken!`;
    addLog(state, 'fp', 'military', `⚔️👑 ${state.winReason}`);
    return;
  }

  beginNextRound(state);
}

export function passActionTurn(state: WotrState): WotrState {
  if (!canPassActionTurn(state)) return state;
  const next = cloneWotr(state);
  addLog(next, state.activeSide, 'system', `${next.players[state.activeSide].name} passes (fewer Action Dice remaining).`);
  next.activeSide = otherSide(state.activeSide);
  next.ringUsedThisTurn = false;
  return next;
}

export function useElvenRing(
  state: WotrState,
  ringId: ElvenRingId,
  dieId: string,
  newFace: ActionDieFace
): WotrState {
  if (state.phase !== 'action_resolution' || state.ringUsedThisTurn) return state;
  const side = state.activeSide;
  const ring = state.rings.find((r) => r.id === ringId && r.owner === side);
  const die = state.dice.find((d) => d.id === dieId && d.side === side && !d.used && !d.inHuntBox);
  if (!ring || !die) return state;
  if (side === 'fp' && (newFace === 'will_of_the_west' || newFace === 'eye')) return state;
  if (side === 'shadow' && newFace === 'will_of_the_west') return state;

  const next = cloneWotr(state);
  const nRing = next.rings.find((r) => r.id === ringId)!;
  const nDie = next.dice.find((d) => d.id === dieId)!;

  nDie.face = newFace;
  if (side === 'shadow' && newFace === 'eye') {
    nDie.inHuntBox = true;
    nDie.used = true;
  }
  nRing.owner = side === 'fp' ? 'shadow' : 'removed';
  next.ringUsedThisTurn = true;

  addLog(
    next,
    side,
    'ring',
    `${next.players[side].name} uses ${nRing.name} to change a die to [${newFace}]! (${
      nRing.owner === 'shadow' ? 'Ring passes to Shadow' : 'Ring removed from game'
    })`
  );
  // An Eye goes straight to the Hunt Box. If that was the last die, there is no action left to take.
  if (getUnusedDice(next, side).length === 0) advanceActionTurn(next);
  return next;
}

// ============================================================================
// THE HUNT FOR THE RING & HUNT DAMAGE
// ============================================================================

function drawAndQueueHuntTile(state: WotrState, huntHits: number, fromMordor: boolean): void {
  if (state.huntPool.length === 0) {
    // Reshuffle standard non-eye removed tiles if pool ever empties
    const recycle = state.huntRemoved.filter((t) => t.side === 'standard');
    state.huntRemoved = state.huntRemoved.filter((t) => t.side !== 'standard');
    state.huntPool = shuffleArray(recycle, () => nextStateRandom(state));
  }
  const tile = state.huntPool.shift();
  if (!tile) return;
  state.huntRemoved.push(tile);

  let dmg = 0;
  if (tile.damage === 'eye') {
    dmg = fromMordor
      ? getShadowEyesInHuntBox(state) + state.fellowship.fpDiceInHuntBox
      : Math.max(1, huntHits);
  } else if (tile.damage === 'shelob') {
    dmg = rollD6(state);
  } else {
    dmg = tile.damage;
  }

  // Negative FP special tiles (-1 Sméagol, -2 Phial) heal or reduce to 0!
  if (dmg < 0) {
    const healed = Math.min(state.fellowship.corruption, Math.abs(dmg));
    state.fellowship.corruption -= healed;
    addLog(
      state,
      'fp',
      'hunt',
      `✨ Special Hunt Tile [${tile.label}] drawn! Heals ${healed} Corruption (now ${state.fellowship.corruption}/12)!`
    );
    if (!fromMordor) {
      state.fellowship.progress += 1;
    } else {
      state.fellowship.mordorStep = (state.fellowship.mordorStep ?? 0) + 1;
    }
    checkRingVictoryOrDefeat(state);
    return;
  }

  // Gollum Guide rule: Standard numbered tiles with Reveal do NOT reveal the Fellowship!
  const gollumBlocksReveal =
    state.fellowship.guideId === 'gollum' &&
    tile.side === 'standard' &&
    typeof tile.damage === 'number';
  const willReveal = !fromMordor && tile.reveal && !gollumBlocksReveal;
  const willStop = tile.stop;

  addLog(
    state,
    'shadow',
    'hunt',
    `👁️ Hunt Tile drawn: [${tile.label}] → ${dmg} Hunt Damage${willReveal ? ' + REVEAL' : ''}${
      willStop ? ' + STOP' : ''
    }!`
  );

  if (dmg === 0) {
    if (!willStop) {
      if (fromMordor) {
        state.fellowship.mordorStep = (state.fellowship.mordorStep ?? 0) + 1;
      } else {
        state.fellowship.progress += 1;
      }
    }
    if (willReveal) {
      state.fellowship.revealed = true;
      addLog(state, 'shadow', 'hunt', `The Fellowship is REVEALED at Progress ${state.fellowship.progress}!`);
    }
    checkRingVictoryOrDefeat(state);
    return;
  }

  state.pendingHunt = {
    tile,
    totalDamage: dmg,
    remainingDamage: dmg,
    willReveal,
    willStop,
    fromMordor,
  };
  state.phase = 'hunt_damage';
}

export function actionMoveFellowship(state: WotrState, dieId: string): WotrState {
  if (state.phase !== 'action_resolution' || state.activeSide !== 'fp') return state;
  if (state.fellowship.revealed) return state;
  const die = state.dice.find(
    (d) =>
      d.id === dieId &&
      d.side === 'fp' &&
      !d.used &&
      (d.face === 'character' || d.face === 'will_of_the_west')
  );
  if (!die) return state;

  const next = cloneWotr(state);
  const nDie = next.dice.find((d) => d.id === dieId)!;
  nDie.used = true;
  nDie.inHuntBox = true;

  const priorMoves = next.fellowship.fpDiceInHuntBox;
  next.fellowship.fpDiceInHuntBox += 1;
  next.fellowship.movedThisRound = true;

  if (next.fellowship.mordorStep !== null) {
    addLog(
      next,
      'fp',
      'fellowship',
      `Fellowship presses onward in Mordor (Step ${next.fellowship.mordorStep} → ${
        next.fellowship.mordorStep + 1
      }) — drawing Hunt Tile!`
    );
    drawAndQueueHuntTile(next, 0, true);
    if (!next.pendingHunt) {
      advanceActionTurn(next);
    }
    return next;
  }

  // Standard Map Hunt Roll!
  const eyes = Math.min(5, getShadowEyesInHuntBox(next));
  if (eyes === 0) {
    next.fellowship.progress += 1;
    addLog(
      next,
      'fp',
      'fellowship',
      `Fellowship advances safely to Progress ${next.fellowship.progress} (0 Eyes in Hunt Box).`
    );
    advanceActionTurn(next);
    return next;
  }

  const targetNum = Math.max(2, 6 - priorMoves);
  const fReg = next.regions[next.fellowship.regionId];
  const fDef = REGION_BY_ID[next.fellowship.regionId];
  let rerolls = 0;
  if (fDef?.settlement === 'stronghold' && fReg?.control === 'shadow') rerolls += 1;
  if (fReg?.army?.side === 'shadow' && getArmyUnitCount(fReg.army) > 0) rerolls += 1;
  if ((fReg?.army?.side === 'shadow' && fReg.army.nazgul > 0) || (fReg?.loneNazgul ?? 0) > 0) {
    rerolls += 1;
  }

  const rolled: number[] = [];
  let hits = 0;
  let misses = 0;
  for (let i = 0; i < eyes; i++) {
    const r = rollD6(next);
    rolled.push(r);
    if (r >= targetNum) hits += 1;
    else misses += 1;
  }

  const rerolled: number[] = [];
  const rerollCount = Math.min(misses, rerolls);
  for (let i = 0; i < rerollCount; i++) {
    const r = rollD6(next);
    rerolled.push(r);
    if (r >= targetNum) hits += 1;
  }

  addLog(
    next,
    'shadow',
    'hunt',
    `Hunt Roll (${eyes}d6, need ${targetNum}+): [${rolled.join(', ')}]${
      rerolled.length ? ` + re-rolls [${rerolled.join(', ')}]` : ''
    } → ${hits} hit(s)!`
  );

  if (hits === 0) {
    next.fellowship.progress += 1;
    addLog(
      next,
      'fp',
      'fellowship',
      `The Fellowship evades the Eye and reaches Progress ${next.fellowship.progress}!`
    );
    advanceActionTurn(next);
  } else {
    drawAndQueueHuntTile(next, hits, false);
    if (!next.pendingHunt) {
      advanceActionTurn(next);
    }
  }

  return next;
}

function eliminateOrSeparateCompanionFromHunt(state: WotrState, cid: CompanionId): void {
  state.fellowship.companions = state.fellowship.companions.filter((c) => c !== cid);
  // Hobbit 'Take Them Alive!' outside Mordor: separate to Fellowship's last known region instead of dying!
  if ((cid === 'meriadoc' || cid === 'peregrin') && state.fellowship.mordorStep === null) {
    state.companions[cid].status = 'on_map';
    state.companions[cid].regionId = state.fellowship.regionId;
    const reg = state.regions[state.fellowship.regionId];
    if (reg.army?.side === 'fp') {
      reg.army.companions.push(cid);
    } else {
      reg.freeCompanions.push(cid);
    }
    addLog(state, 'fp', 'fellowship', `${COMPANIONS[cid].name} survives via 'Take Them Alive!' in ${REGION_BY_ID[state.fellowship.regionId].name}!`);
  } else {
    state.companions[cid].status = 'eliminated';
    state.companions[cid].regionId = null;
    if (cid === 'gandalf_grey') {
      state.gandalfGreyFell = true;
    }
    addLog(state, 'fp', 'fellowship', `💔 ${COMPANIONS[cid].name} falls protecting the Ring-bearers!`);
  }

  if (state.fellowship.companions.length === 0) {
    state.fellowship.guideId = 'gollum';
    state.companions.gollum.status = 'in_fellowship';
    addLog(state, 'fp', 'fellowship', `Gollum: Slave of the Ring becomes the Guide of the Fellowship!`);
  } else if (!state.fellowship.companions.includes(state.fellowship.guideId)) {
    const eligible = getEligibleGuides(state);
    state.fellowship.guideId = eligible[0];
  }
}

export function resolveHuntDamageChoice(
  state: WotrState,
  choice: 'ring' | 'guide' | 'random_companion' | 'gollum_reveal'
): WotrState {
  if (state.phase !== 'hunt_damage' || !state.pendingHunt) return state;
  const next = cloneWotr(state);
  const ph = next.pendingHunt!;

  if (
    choice === 'gollum_reveal' &&
    next.fellowship.guideId === 'gollum' &&
    !ph.willReveal &&
    !next.fellowship.revealed &&
    next.fellowship.mordorStep === null
  ) {
    ph.willReveal = true;
    ph.remainingDamage = Math.max(0, ph.remainingDamage - 1);
    addLog(next, 'fp', 'hunt', `Gollum reveals the Fellowship to reduce Hunt damage by 1!`);
  } else if (
    choice === 'guide' &&
    next.fellowship.guideId !== 'gollum' &&
    next.fellowship.companions.includes(next.fellowship.guideId)
  ) {
    const gid = next.fellowship.guideId;
    const absorbed = Math.max(1, COMPANIONS[gid].level);
    eliminateOrSeparateCompanionFromHunt(next, gid);
    ph.remainingDamage = Math.max(0, ph.remainingDamage - absorbed);
  } else if (choice === 'random_companion' && next.fellowship.companions.length > 0) {
    const pickIdx = randInt(next, 0, next.fellowship.companions.length - 1);
    const cid = next.fellowship.companions[pickIdx];
    const absorbed = Math.max(1, COMPANIONS[cid].level);
    eliminateOrSeparateCompanionFromHunt(next, cid);
    ph.remainingDamage = Math.max(0, ph.remainingDamage - absorbed);
  } else {
    // Ring-bearers absorb remaining damage as Corruption
    next.fellowship.corruption += ph.remainingDamage;
    addLog(
      next,
      'shadow',
      'hunt',
      `The Ring-bearers take +${ph.remainingDamage} Corruption (total: ${next.fellowship.corruption}/12)!`
    );
    ph.remainingDamage = 0;
  }

  if (ph.remainingDamage <= 0) {
    if (!ph.willStop) {
      if (ph.fromMordor) {
        next.fellowship.mordorStep = (next.fellowship.mordorStep ?? 0) + 1;
      } else {
        next.fellowship.progress += 1;
      }
    }
    if (ph.willReveal && next.fellowship.mordorStep === null) {
      next.fellowship.revealed = true;
      addLog(next, 'shadow', 'hunt', `The Fellowship is REVEALED!`);
    }
    next.pendingHunt = null;
    next.phase = 'action_resolution';
    if (!checkRingVictoryOrDefeat(next)) {
      advanceActionTurn(next);
    }
  }

  return next;
}

// ============================================================================
// OTHER CHARACTER, POLITICS, MUSTER, ARMY, & EVENT ACTIONS
// ============================================================================

export function actionHideFellowship(state: WotrState, dieId: string): WotrState {
  if (state.phase !== 'action_resolution' || state.activeSide !== 'fp') return state;
  if (!state.fellowship.revealed) return state;
  const die = state.dice.find((d) => d.id === dieId && d.side === 'fp' && !d.used && !d.inHuntBox);
  if (!die) return state;
  const striderGuides = state.fellowship.guideId === 'strider';
  if (!striderGuides && die.face !== 'character' && die.face !== 'will_of_the_west') {
    return state;
  }

  const next = cloneWotr(state);
  next.dice.find((d) => d.id === dieId)!.used = true;
  next.fellowship.revealed = false;
  addLog(
    next,
    'fp',
    'fellowship',
    `${striderGuides ? 'Strider guides the Company into cover — ' : ''}The Fellowship is now HIDDEN!`
  );
  advanceActionTurn(next);
  return next;
}

export function actionSeparateCompanion(
  state: WotrState,
  dieId: string,
  companionId: CompanionId,
  targetRegionId: string
): WotrState {
  if (state.phase !== 'action_resolution' || state.activeSide !== 'fp') return state;
  if (state.fellowship.mordorStep !== null) return state;
  if (!state.fellowship.companions.includes(companionId)) return state;
  const die = state.dice.find(
    (d) =>
      d.id === dieId &&
      d.side === 'fp' &&
      !d.used &&
      (d.face === 'character' || d.face === 'will_of_the_west')
  );
  if (!die) return state;

  const maxDist = state.fellowship.progress + COMPANIONS[companionId].level;
  const reachable = getReachableRegionsForFellowship(state, maxDist);
  if (reachable[targetRegionId] === undefined) return state;
  const tReg = state.regions[targetRegionId];
  if (tReg.army?.side === 'shadow') return state;

  const next = cloneWotr(state);
  next.dice.find((d) => d.id === dieId)!.used = true;
  next.fellowship.companions = next.fellowship.companions.filter((c) => c !== companionId);
  next.companions[companionId].status = 'on_map';
  next.companions[companionId].regionId = targetRegionId;

  const nr = next.regions[targetRegionId];
  if (nr.army?.side === 'fp') {
    nr.army.companions.push(companionId);
  } else {
    nr.freeCompanions.push(companionId);
  }

  if (next.fellowship.companions.length === 0) {
    next.fellowship.guideId = 'gollum';
    next.companions.gollum.status = 'in_fellowship';
  } else if (!next.fellowship.companions.includes(next.fellowship.guideId)) {
    next.fellowship.guideId = getEligibleGuides(next)[0];
  }

  const def = REGION_BY_ID[targetRegionId];
  if (def.nation && def.nativeSide === 'fp' && (def.settlement === 'city' || def.settlement === 'stronghold')) {
    activateNation(next, def.nation, `${COMPANIONS[companionId].name} arrived in ${def.name}`);
  }

  addLog(
    next,
    'fp',
    'fellowship',
    `${COMPANIONS[companionId].name} separates from the Fellowship and travels to ${def.name}!`
  );
  advanceActionTurn(next);
  return next;
}

/** One character moved with a Character die: a companion, a minion, or one Nazgûl figure. */
export interface CharacterMove {
  who: CompanionId | 'nazgul' | MinionId;
  from: string;
  to: string;
}

/** How far a companion travels on its own: its Level (Gandalf the White rides Shadowfax, 4 regions). */
export function companionMoveLimit(cid: CompanionId): number {
  return cid === 'gandalf_white' ? 4 : COMPANIONS[cid]?.level ?? 0;
}

/** Nazgûl in a region, alone or with a Shadow army: the ones a Character die can fly from there. */
export function nazgulInRegion(state: WotrState, regionId: string): number {
  const reg = state.regions[regionId];
  if (!reg) return 0;
  return reg.loneNazgul + (reg.army?.side === 'shadow' ? reg.army.nazgul : 0);
}

/**
 * Character die (a Will of the West die can stand in for one): move one, some or all of your characters on the
 * map, each once, as a single action.
 * - Free Peoples: Companions outside the Fellowship, each up to its Level. Companions leaving the same region for
 *   the same destination travel as a group, as far as the highest Level among them. Level 0 never moves.
 * - Shadow: every Nazgûl figure (the Witch-king too) flies anywhere except into an unbesieged Free Peoples
 *   Stronghold; the Mouth of Sauron moves up to 3 regions; Saruman never leaves Orthanc.
 * If any move is illegal, nothing moves and the state comes back unchanged.
 */
export function actionMoveCharacters(state: WotrState, dieId: string, moves: readonly CharacterMove[]): WotrState {
  if (state.phase !== 'action_resolution' || moves.length === 0) return state;
  const side = state.activeSide;
  const die = state.dice.find(
    (d) =>
      d.id === dieId &&
      d.side === side &&
      !d.used &&
      (d.face === 'character' || d.face === 'will_of_the_west')
  );
  if (!die) return state;

  // Each character moves once: a named character appears once, and no more Nazgûl leave a region than stood there.
  const named = new Set<string>();
  const nazgulOut = new Map<string, number>();
  for (const m of moves) {
    if (m.from === m.to || !REGION_BY_ID[m.from] || !REGION_BY_ID[m.to]) return state;
    if (m.who === 'nazgul') {
      if (side !== 'shadow') return state;
      const n = (nazgulOut.get(m.from) ?? 0) + 1;
      if (n > nazgulInRegion(state, m.from)) return state;
      nazgulOut.set(m.from, n);
    } else {
      if (named.has(m.who)) return state;
      named.add(m.who);
    }
  }

  const next = cloneWotr(state);
  for (const m of moves) {
    // A group (same start, same destination) travels as far as its best walker.
    const reach =
      side === 'fp'
        ? Math.max(
            ...moves
              .filter((o) => o.from === m.from && o.to === m.to)
              .map((o) => companionMoveLimit(o.who as CompanionId))
          )
        : 0;
    if (!moveOneCharacter(next, side, m, reach)) return state;
  }
  if (moves.length > 1) {
    // One line for the whole action, after the single moves, so the Chronicle and the opponent see it at once.
    addLog(
      next,
      side,
      side === 'fp' ? 'fellowship' : 'military',
      `One ${die.face === 'will_of_the_west' ? 'Will of the West' : 'Character'} die moves ${describeCharacterMoves(moves)}.`
    );
  }

  next.dice.find((d) => d.id === dieId)!.used = true;
  advanceActionTurn(next);
  return next;
}

/** "Strider, Legolas and Gimli", "3 Nazgûl and the Witch-king" or "a Nazgûl and the Mouth of Sauron". */
function describeCharacterMoves(moves: readonly CharacterMove[]): string {
  const nazgul = moves.filter((m) => m.who === 'nazgul').length;
  const names = [
    ...(nazgul ? [nazgul === 1 ? 'a Nazgûl' : `${nazgul} Nazgûl`] : []),
    ...moves
      .filter((m) => m.who !== 'nazgul')
      .map((m) => (COMPANIONS[m.who as CompanionId] ?? MINIONS[m.who as MinionId]).name.replace(/^The /, 'the ')),
  ];
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
}

/** Moves one character on `next` (already a clone). False when that move is illegal. */
function moveOneCharacter(next: WotrState, side: Side, m: CharacterMove, reach: number): boolean {
  const src = next.regions[m.from];
  const dst = next.regions[m.to];
  const dstDef = REGION_BY_ID[m.to];
  if (!src || !dst || !dstDef) return false;

  if (side === 'fp') {
    const cid = m.who as CompanionId;
    const comp = COMPANIONS[cid];
    if (!comp || companionMoveLimit(cid) <= 0) return false;
    if (getShortestDistance(m.from, m.to) > reach) return false;
    if (dst.army?.side === 'shadow') return false;

    const inArmy = src.army?.companions.includes(cid);
    const inFree = src.freeCompanions.includes(cid);
    if (!inArmy && !inFree) return false;

    if (src.army) src.army.companions = src.army.companions.filter((c) => c !== cid);
    src.freeCompanions = src.freeCompanions.filter((c) => c !== cid);

    if (dst.army?.side === 'fp') dst.army.companions.push(cid);
    else dst.freeCompanions.push(cid);

    next.companions[cid].regionId = m.to;
    if (dstDef.nation && dstDef.nativeSide === 'fp' && (dstDef.settlement === 'city' || dstDef.settlement === 'stronghold')) {
      activateNation(next, dstDef.nation, `${comp.name} entered ${dstDef.name}`);
    }
    addLog(next, 'fp', 'fellowship', `${comp.name} rides from ${REGION_BY_ID[m.from].name} to ${dstDef.name}.`);
    return true;
  }

  // Shadow Nazgûl / Witch-king / Minion movement
  // Official rule: Nazgûl cannot enter an unbesieged FP Stronghold!
  if (dstDef.settlement === 'stronghold' && dst.control === 'fp' && !dst.besiegedArmy && dst.army?.side !== 'shadow') {
    return false;
  }
  if (m.who === 'nazgul') {
    const hasArmyNaz = src.army?.side === 'shadow' && src.army.nazgul > 0;
    if (!hasArmyNaz && src.loneNazgul <= 0) return false;
    if (hasArmyNaz) src.army!.nazgul -= 1;
    else src.loneNazgul -= 1;

    if (dst.army?.side === 'shadow') dst.army.nazgul += 1;
    else dst.loneNazgul += 1;
    addLog(next, 'shadow', 'military', `A Winged Nazgûl flies from ${REGION_BY_ID[m.from].name} to ${dstDef.name}!`);
    return true;
  }
  const mid = m.who as MinionId;
  if (!MINIONS[mid] || mid === 'saruman') return false; // Saruman never leaves Orthanc
  if (mid === 'mouth_of_sauron' && getShortestDistance(m.from, m.to) > 3) return false;
  const inArmy = src.army?.minions.includes(mid);
  const inLone = src.loneMinions.includes(mid);
  if (!inArmy && !inLone) return false;
  if (src.army) src.army.minions = src.army.minions.filter((x) => x !== mid);
  src.loneMinions = src.loneMinions.filter((x) => x !== mid);
  if (dst.army?.side === 'shadow') dst.army.minions.push(mid);
  else dst.loneMinions.push(mid);
  next.minions[mid].regionId = m.to;
  addLog(next, 'shadow', 'military', `${MINIONS[mid].name} moves to ${dstDef.name}!`);
  return true;
}

/** A Character die spent on a single character: the one-move case of actionMoveCharacters. */
export function actionMoveMapCompanionOrNazgul(
  state: WotrState,
  dieId: string,
  fromRegionId: string,
  toRegionId: string,
  characterKind: CompanionId | 'nazgul' | MinionId
): WotrState {
  return actionMoveCharacters(state, dieId, [{ who: characterKind, from: fromRegionId, to: toRegionId }]);
}

export function canSummonCharacter(
  state: WotrState,
  charId: 'aragorn' | 'gandalf_white' | MinionId
): { ok: boolean; validRegionIds: string[] } {
  if (charId === 'aragorn') {
    if (state.companions.aragorn.status !== 'available') return { ok: false, validRegionIds: [] };
    const sLoc =
      state.companions.strider.status === 'on_map'
        ? state.companions.strider.regionId
        : state.companions.strider.status === 'in_fellowship' && state.fellowship.progress === 0
        ? state.fellowship.regionId
        : null;
    if (sLoc && ['minas_tirith', 'dol_amroth', 'pelargir'].includes(sLoc) && state.regions[sLoc].control === 'fp') {
      return { ok: true, validRegionIds: [sLoc] };
    }
    return { ok: false, validRegionIds: [] };
  }

  if (charId === 'gandalf_white') {
    if (state.companions.gandalf_white.status !== 'available') return { ok: false, validRegionIds: [] };
    const greyOut = state.companions.gandalf_grey.status !== 'in_fellowship';
    if (!greyOut) return { ok: false, validRegionIds: [] };
    const valid = ['fangorn', 'lorien', 'rivendell', 'woodland_realm', 'grey_havens'].filter(
      (rid) => state.regions[rid].army?.side !== 'shadow' && state.regions[rid].control !== 'shadow'
    );
    return { ok: valid.length > 0, validRegionIds: valid };
  }

  if (charId === 'saruman') {
    if (state.minions.saruman.status !== 'available') return { ok: false, validRegionIds: [] };
    if (state.politics.isengard.step === 0 && state.regions.orthanc.control === 'shadow' && !state.regions.orthanc.besiegedArmy) {
      return { ok: true, validRegionIds: ['orthanc'] };
    }
    return { ok: false, validRegionIds: [] };
  }

  if (charId === 'witch_king') {
    if (state.minions.witch_king.status !== 'available') return { ok: false, validRegionIds: [] };
    const anyFpAtWar = FP_NATIONS.some((n) => state.politics[n].step === 0);
    if (state.politics.sauron.step === 0 && anyFpAtWar) {
      const valid = REGIONS.filter((r) => {
        const reg = state.regions[r.id];
        return reg.army?.side === 'shadow' && reg.army.units.some((u) => u.nation === 'sauron' && u.regular + u.elite > 0);
      }).map((r) => r.id);
      return { ok: valid.length > 0, validRegionIds: valid };
    }
    return { ok: false, validRegionIds: [] };
  }

  if (charId === 'mouth_of_sauron') {
    if (state.minions.mouth_of_sauron.status !== 'available') return { ok: false, validRegionIds: [] };
    const allFpAtWar = FP_NATIONS.every((n) => state.politics[n].step === 0);
    if (state.fellowship.mordorStep !== null || allFpAtWar) {
      const valid = ['barad_dur', 'morannon', 'minas_morgul', 'dol_guldur', 'moria', 'mount_gundabad'].filter(
        (rid) => state.regions[rid].control === 'shadow' && !state.regions[rid].besiegedArmy
      );
      return { ok: valid.length > 0, validRegionIds: valid };
    }
    return { ok: false, validRegionIds: [] };
  }

  return { ok: false, validRegionIds: [] };
}

export function actionSummonCharacter(
  state: WotrState,
  dieId: string,
  charId: 'aragorn' | 'gandalf_white' | MinionId,
  regionId: string
): WotrState {
  if (state.phase !== 'action_resolution') return state;
  const check = canSummonCharacter(state, charId);
  if (!check.ok || !check.validRegionIds.includes(regionId)) return state;

  const side: Side = charId === 'aragorn' || charId === 'gandalf_white' ? 'fp' : 'shadow';
  if (state.activeSide !== side) return state;

  const die = state.dice.find((d) => d.id === dieId && d.side === side && !d.used && !d.inHuntBox);
  if (!die) return state;
  if (side === 'fp' && die.face !== 'will_of_the_west') return state;
  if (side === 'shadow' && die.face !== 'muster' && die.face !== 'muster_army') return state;

  const next = cloneWotr(state);
  next.dice.find((d) => d.id === dieId)!.used = true;

  if (charId === 'aragorn') {
    // Replace Strider with Aragorn
    next.fellowship.companions = next.fellowship.companions.filter((c) => c !== 'strider');
    next.companions.strider.status = 'eliminated';
    next.companions.strider.regionId = null;
    for (const r of Object.values(next.regions)) {
      if (r.army) r.army.companions = r.army.companions.filter((c) => c !== 'strider');
      r.freeCompanions = r.freeCompanions.filter((c) => c !== 'strider');
    }
    next.companions.aragorn.status = 'on_map';
    next.companions.aragorn.regionId = regionId;
    const reg = next.regions[regionId];
    if (reg.army?.side === 'fp') reg.army.companions.push('aragorn');
    else reg.freeCompanions.push('aragorn');

    activateNation(next, 'gondor', 'Aragorn crowned Heir to Isildur');
    advanceNationStep(next, 'gondor', 1);
    addLog(next, 'fp', 'fellowship', `👑 Aragorn: Heir to Isildur is crowned in ${REGION_BY_ID[regionId].name} (+1 FP Action Die next round)!`);
  } else if (charId === 'gandalf_white') {
    if (next.companions.gandalf_grey.status === 'on_map') {
      const oldR = next.companions.gandalf_grey.regionId;
      if (oldR) {
        const reg = next.regions[oldR];
        if (reg.army) reg.army.companions = reg.army.companions.filter((c) => c !== 'gandalf_grey');
        reg.freeCompanions = reg.freeCompanions.filter((c) => c !== 'gandalf_grey');
      }
      next.companions.gandalf_grey.status = 'eliminated';
    }
    next.companions.gandalf_white.status = 'on_map';
    next.companions.gandalf_white.regionId = regionId;
    const reg = next.regions[regionId];
    if (reg.army?.side === 'fp') reg.army.companions.push('gandalf_white');
    else reg.freeCompanions.push('gandalf_white');
    addLog(next, 'fp', 'fellowship', `✨ Gandalf the White returns in ${REGION_BY_ID[regionId].name} (+1 FP Action Die next round)!`);
  } else {
    next.minions[charId].status = 'on_map';
    next.minions[charId].regionId = regionId;
    const reg = next.regions[regionId];
    if (reg.army?.side === 'shadow') reg.army.minions.push(charId);
    else reg.loneMinions.push(charId);

    if (charId === 'witch_king') {
      for (const fpn of FP_NATIONS) {
        activateNation(next, fpn, 'The Witch-king entered the war');
      }
    }
    addLog(next, 'shadow', 'military', `🔥 ${MINIONS[charId].name} enters Middle-earth in ${REGION_BY_ID[regionId].name} (+1 Shadow Action Die next round)!`);
  }

  advanceActionTurn(next);
  return next;
}

export function actionAdvancePolitics(
  state: WotrState,
  dieId: string,
  nation: NationId
): WotrState {
  if (state.phase !== 'action_resolution') return state;
  const side = state.activeSide;
  const pol = state.politics[nation];
  if (!pol || pol.side !== side || pol.step === 0) return state;
  if (pol.step === 1 && !pol.active) return state;

  const die = state.dice.find((d) => d.id === dieId && d.side === side && !d.used && !d.inHuntBox);
  if (!die) return state;

  // Companion Herald abilities allow ANY FP die to advance Elves (Legolas), Dwarves (Gimli), or Gondor (Boromir)!
  let companionAllowsAnyDie = false;
  if (side === 'fp') {
    if (
      nation === 'elves' &&
      state.companions.legolas.status === 'on_map' &&
      ['rivendell', 'lorien', 'woodland_realm', 'grey_havens'].includes(state.companions.legolas.regionId ?? '')
    ) {
      companionAllowsAnyDie = true;
    }
    if (nation === 'dwarves' && state.companions.gimli.status === 'on_map' && state.companions.gimli.regionId === 'erebor') {
      companionAllowsAnyDie = true;
    }
    if (
      nation === 'gondor' &&
      state.companions.boromir.status === 'on_map' &&
      ['minas_tirith', 'dol_amroth', 'pelargir'].includes(state.companions.boromir.regionId ?? '')
    ) {
      companionAllowsAnyDie = true;
    }
  }

  if (
    !companionAllowsAnyDie &&
    die.face !== 'muster' &&
    die.face !== 'muster_army' &&
    die.face !== 'will_of_the_west'
  ) {
    return state;
  }

  const next = cloneWotr(state);
  next.dice.find((d) => d.id === dieId)!.used = true;
  advanceNationStep(next, nation, 1);
  if (next.politics[nation].step > 0) {
    addLog(
      next,
      side,
      'politics',
      `${NATION_META[nation].name} advances on the Political Track to Step ${next.politics[nation].step}!`
    );
  }
  advanceActionTurn(next);
  return next;
}

export function getMusterTargetsForNation(state: WotrState, nation: NationId): string[] {
  const pol = state.politics[nation];
  if (!pol || pol.step !== 0) return [];
  return REGIONS.filter((def) => {
    if (def.nation !== nation || !def.settlement || def.settlement === 'fortification') return false;
    const reg = state.regions[def.id];
    if (reg.control !== pol.side || reg.besiegedArmy) return false;
    return getArmyUnitCount(reg.army) < 10;
  }).map((d) => d.id);
}

export function actionMusterUnits(
  state: WotrState,
  dieId: string,
  nation: NationId,
  regionId: string,
  unitType: 'regular' | 'elite' | 'leader',
  secondRegionId?: string
): WotrState {
  if (state.phase !== 'action_resolution') return state;
  const side = state.activeSide;
  const pol = state.politics[nation];
  if (!pol || pol.side !== side || pol.step !== 0) return state;

  const die = state.dice.find(
    (d) =>
      d.id === dieId &&
      d.side === side &&
      !d.used &&
      (d.face === 'muster' || d.face === 'muster_army' || d.face === 'will_of_the_west')
  );
  if (!die) return state;

  const valid = getMusterTargetsForNation(state, nation);
  if (!valid.includes(regionId)) return state;
  const res = state.reserves[nation];

  if (unitType === 'elite' && res.elite <= 0) return state;
  if (unitType === 'regular' && res.regular <= 0) return state;
  if (unitType === 'leader' && res.leader <= 0) return state;
  if (unitType === 'elite') {
    const sett = REGION_BY_ID[regionId].settlement;
    if (sett !== 'stronghold' && sett !== 'city') return state;
  }

  const next = cloneWotr(state);
  next.dice.find((d) => d.id === dieId)!.used = true;
  const nRes = next.reserves[nation];
  const reg1 = next.regions[regionId];
  const stack1 = ensureArmyStack(reg1, side);

  const recruitedNotes: string[] = [];
  if (unitType === 'elite') {
    nRes.elite -= 1;
    addUnitsToStack(stack1, nation, 0, 1);
    recruitedNotes.push(`1 ${NATION_META[nation].name} Elite in ${REGION_BY_ID[regionId].name}`);
  } else if (unitType === 'leader') {
    nRes.leader -= 1;
    if (side === 'fp') {
      stack1.leaders[nation as FpNationId] = (stack1.leaders[nation as FpNationId] ?? 0) + 1;
      recruitedNotes.push(`1 ${NATION_META[nation].name} Leader in ${REGION_BY_ID[regionId].name}`);
    } else {
      stack1.nazgul += 1;
      recruitedNotes.push(`1 Nazgûl in ${REGION_BY_ID[regionId].name}`);
    }
    if (secondRegionId && secondRegionId !== regionId && valid.includes(secondRegionId) && nRes.leader > 0) {
      nRes.leader -= 1;
      const stack2 = ensureArmyStack(next.regions[secondRegionId], side);
      if (side === 'fp') {
        stack2.leaders[nation as FpNationId] = (stack2.leaders[nation as FpNationId] ?? 0) + 1;
      } else {
        stack2.nazgul += 1;
      }
      recruitedNotes.push(`1 ${side === 'fp' ? 'Leader' : 'Nazgûl'} in ${REGION_BY_ID[secondRegionId].name}`);
    }
  } else {
    nRes.regular -= 1;
    addUnitsToStack(stack1, nation, 1, 0);
    recruitedNotes.push(`1 ${NATION_META[nation].name} Regular in ${REGION_BY_ID[regionId].name}`);
    if (secondRegionId && secondRegionId !== regionId && valid.includes(secondRegionId) && nRes.regular > 0) {
      const reg2 = next.regions[secondRegionId];
      if (getArmyUnitCount(reg2.army) < 10) {
        nRes.regular -= 1;
        addUnitsToStack(ensureArmyStack(reg2, side), nation, 1, 0);
        recruitedNotes.push(`1 Regular in ${REGION_BY_ID[secondRegionId].name}`);
      }
    }
  }

  addLog(next, side, 'muster', `Mustered ${recruitedNotes.join(' & ')}.`);
  advanceActionTurn(next);
  return next;
}

// ============================================================================
// ARMY MOVEMENT & COMBAT INITIATION
// ============================================================================

export function canMoveArmyBetween(
  state: WotrState,
  side: Side,
  fromId: string,
  toId: string
): { canMove: boolean; canAttack: boolean; reason?: string } {
  const fromDef = REGION_BY_ID[fromId];
  const toDef = REGION_BY_ID[toId];
  const fromReg = state.regions[fromId];
  const toReg = state.regions[toId];
  if (!fromDef || !toDef || !fromReg || !toReg) return { canMove: false, canAttack: false };
  if (!fromDef.neighbors.includes(toId)) return { canMove: false, canAttack: false };
  if (!fromReg.army || fromReg.army.side !== side || getArmyUnitCount(fromReg.army) === 0) {
    return { canMove: false, canAttack: false };
  }

  // Check Nation border rules: if crossing into a region belonging to a DIFFERENT Nation, all moving nations must be At War!
  const crossingIntoForeignNation =
    toDef.nation !== null &&
    fromReg.army.units.some((u) => u.regular + u.elite > 0 && u.nation !== toDef.nation);
  const allMovingAtWar = fromReg.army.units
    .filter((u) => u.regular + u.elite > 0)
    .every((u) => state.politics[u.nation].step === 0);

  if (crossingIntoForeignNation && !allMovingAtWar) {
    return { canMove: false, canAttack: false, reason: 'Nation must be At War to cross foreign borders' };
  }

  const enemySide = otherSide(side);
  const hasEnemyFieldArmy = toReg.army !== null && toReg.army.side === enemySide && getArmyUnitCount(toReg.army) > 0;
  const hasEnemySiegeGarrison =
    toReg.besiegedArmy !== null &&
    toReg.besiegedArmy.side === enemySide &&
    getArmyUnitCount(toReg.besiegedArmy) > 0 &&
    fromId === toId;
  void hasEnemySiegeGarrison;

  if (hasEnemyFieldArmy) {
    if (!allMovingAtWar) {
      return { canMove: false, canAttack: false, reason: 'Attacking units must belong to Nations At War' };
    }
    return { canMove: false, canAttack: true };
  }

  // If destination has enemy Stronghold with no field army, moving in captures it if truly empty!
  const existingFriendlyCount = toReg.army?.side === side ? getArmyUnitCount(toReg.army) : 0;
  if (existingFriendlyCount + getArmyUnitCount(fromReg.army) > 10) {
    return { canMove: false, canAttack: false, reason: '10-unit stacking limit' };
  }

  return { canMove: true, canAttack: false };
}

export function actionMoveArmy(
  state: WotrState,
  dieId: string,
  fromRegionId: string,
  toRegionId: string,
  keepGarrison = false
): WotrState {
  if (state.phase !== 'action_resolution') return state;
  const side = state.activeSide;
  const die = state.dice.find((d) => {
    if (d.id !== dieId || d.side !== side || d.used || d.inHuntBox) return false;
    if (d.face === 'army' || d.face === 'muster_army' || d.face === 'will_of_the_west') return true;
    // Mouth of Sauron: Messenger of the Dark Tower lets 1 Muster die act as an Army die!
    if (side === 'shadow' && d.face === 'muster' && state.minions.mouth_of_sauron.status === 'on_map') return true;
    return false;
  });
  if (!die) return state;

  const check = canMoveArmyBetween(state, side, fromRegionId, toRegionId);
  if (!check.canMove) return state;

  const next = cloneWotr(state);
  next.dice.find((d) => d.id === dieId)!.used = true;

  const src = next.regions[fromRegionId];
  const dst = next.regions[toRegionId];
  const dstDef = REGION_BY_ID[toRegionId];
  const moving = src.army!;
  const totalSrcUnits = getArmyUnitCount(moving);

  let leftGarrisonNote = '';
  if (keepGarrison && totalSrcUnits >= 2) {
    const garrisonNation =
      moving.units.find((u) => u.regular > 0)?.nation ??
      moving.units.find((u) => u.elite > 0)?.nation;
    if (garrisonNation) {
      const grp = moving.units.find((u) => u.nation === garrisonNation)!;
      const keptElite = grp.regular === 0;
      if (keptElite) grp.elite -= 1;
      else grp.regular -= 1;
      moving.units = moving.units.filter((u) => u.regular > 0 || u.elite > 0);
      src.army = {
        side,
        units: [{ nation: garrisonNation, regular: keptElite ? 0 : 1, elite: keptElite ? 1 : 0 }],
        leaders: {},
        nazgul: 0,
        companions: [],
        minions: [],
      };
      leftGarrisonNote = ` (1 ${keptElite ? 'Elite' : 'Regular'} garrisoned in ${REGION_BY_ID[fromRegionId].name})`;
    } else {
      src.army = null;
    }
  } else {
    src.army = null;
  }

  const dstStack = ensureArmyStack(dst, side);
  for (const ug of moving.units) {
    addUnitsToStack(dstStack, ug.nation, ug.regular, ug.elite);
  }
  for (const [lnat, cnt] of Object.entries(moving.leaders)) {
    if (cnt) {
      dstStack.leaders[lnat as FpNationId] = (dstStack.leaders[lnat as FpNationId] ?? 0) + cnt;
    }
  }
  dstStack.nazgul += moving.nazgul;
  for (const cid of moving.companions) {
    if (!dstStack.companions.includes(cid)) dstStack.companions.push(cid);
    next.companions[cid].regionId = toRegionId;
  }
  for (const mid of moving.minions) {
    if (!dstStack.minions.includes(mid)) dstStack.minions.push(mid);
    next.minions[mid].regionId = toRegionId;
  }

  // Official rule: Shadow crossing into a Free Peoples Nation activates that Nation!
  if (side === 'shadow' && dstDef.nation && NATION_META[dstDef.nation].side === 'fp') {
    activateNation(next, dstDef.nation, `Shadow army crossed into ${dstDef.name}`);
  }

  // Capture unguarded settlement (if not besieged)
  if (dstDef.settlement && dstDef.settlement !== 'fortification' && !dst.besiegedArmy && dst.control !== side) {
    const prevCtrl = dst.control;
    dst.control = side;
    if (side === 'shadow' && dstDef.nation && NATION_META[dstDef.nation].side === 'fp') {
      advanceNationStep(next, dstDef.nation, 1, true);
    }
    recomputeMilitaryVp(next);
    addLog(
      next,
      side,
      'military',
      `🏴 ${next.players[side].name} marches into ${dstDef.name} and captures the ${dstDef.settlement}${
        prevCtrl ? ` (${dstDef.vp} VP)` : ''
      }${leftGarrisonNote}!`
    );
  } else {
    addLog(
      next,
      side,
      'military',
      `${next.players[side].name} army (${getArmyUnitCount(moving)} units) marches from ${
        REGION_BY_ID[fromRegionId].name
      } to ${dstDef.name}${leftGarrisonNote}.`
    );
  }

  advanceActionTurn(next);
  return next;
}

export function actionAttack(
  state: WotrState,
  dieId: string,
  fromRegionId: string,
  targetRegionId: string
): WotrState {
  if (state.phase !== 'action_resolution') return state;
  const side = state.activeSide;
  const fromReg = state.regions[fromRegionId];
  const targetReg = state.regions[targetRegionId];
  if (!fromReg?.army || fromReg.army.side !== side) return state;

  // Siege assault within the same region vs Field attack from adjacent region!
  const isSameRegionSiege =
    fromRegionId === targetRegionId &&
    targetReg?.besiegedArmy !== null &&
    targetReg.besiegedArmy.side === otherSide(side);

  if (!isSameRegionSiege) {
    const check = canMoveArmyBetween(state, side, fromRegionId, targetRegionId);
    if (!check.canAttack) return state;
  }

  const die = state.dice.find((d) => {
    if (d.id !== dieId || d.side !== side || d.used || d.inHuntBox) return false;
    if (d.face === 'army' || d.face === 'muster_army' || d.face === 'will_of_the_west') return true;
    if (d.face === 'character' && armyHasAnyLeader(fromReg.army)) return true;
    if (side === 'shadow' && d.face === 'muster' && state.minions.mouth_of_sauron.status === 'on_map') return true;
    return false;
  });
  if (!die) return state;

  const next = cloneWotr(state);
  next.dice.find((d) => d.id === dieId)!.used = true;

  // Official rule: Any Nation whose army is attacked immediately activates & advances to At War!
  const defStack = isSameRegionSiege ? next.regions[targetRegionId].besiegedArmy! : next.regions[targetRegionId].army!;
  for (const ug of defStack.units) {
    if (ug.regular + ug.elite > 0) {
      advanceNationStep(next, ug.nation, 3, true);
    }
  }
  const tDef = REGION_BY_ID[targetRegionId];
  if (tDef.nation && NATION_META[tDef.nation].side === otherSide(side)) {
    activateNation(next, tDef.nation, `Battle in ${tDef.name}`);
  }

  const fortified =
    isSameRegionSiege ||
    tDef.settlement === 'fortification' ||
    (tDef.settlement === 'city' && targetReg.control === otherSide(side));

  next.phase = 'combat';
  next.battle = {
    attackerSide: side,
    fromRegionId,
    targetRegionId,
    round: 1,
    isSiege: isSameRegionSiege,
    fortifiedFirstRound: fortified,
    step: 'choose_cards',
    fpCardId: next.players.fp.hand.length === 0 ? 'none' : null,
    shadowCardId: next.players.shadow.hand.length === 0 ? 'none' : null,
    lastRollSummary: null,
  };

  addLog(
    next,
    side,
    'military',
    `⚔️ ${next.players[side].name} attacks ${tDef.name} from ${REGION_BY_ID[fromRegionId].name}${
      isSameRegionSiege ? ' (Stronghold Siege Assault)' : ''
    }!`
  );

  if (next.battle.fpCardId !== null && next.battle.shadowCardId !== null) {
    resolveCombatRoundInternal(next);
  }
  return next;
}

// ============================================================================
// TACTICAL COMBAT RESOLUTION
// ============================================================================

export function applyHitsToArmy(state: WotrState, army: ArmyStack, hits: number): number {
  let rem = hits;
  let removedUnits = 0;
  // 1. Absorb hits by downgrading Elites -> Regulars (1 hit) or removing Regulars (1 hit); prioritize Regulars first when abundant, or downgrade Elite to preserve dice count!
  while (rem > 0) {
    const regGroup = army.units.find((u) => u.regular > 0);
    const eliteGroup = army.units.find((u) => u.elite > 0);
    if (eliteGroup && getArmyUnitCount(army) <= 5) {
      // Downgrading an Elite to Regular absorbs 1 hit without losing combat dice!
      eliteGroup.elite -= 1;
      eliteGroup.regular += 1;
      if (army.side === 'shadow') {
        state.reserves[eliteGroup.nation].elite += 1;
        state.reserves[eliteGroup.nation].regular = Math.max(0, state.reserves[eliteGroup.nation].regular - 1);
      } else if (state.reserves[eliteGroup.nation].regular > 0) {
        // Official 2E rule: FP Elite is permanently removed; replacement FP Regular is drawn from reserves if available
        state.reserves[eliteGroup.nation].regular -= 1;
      }
      rem -= 1;
    } else if (regGroup) {
      regGroup.regular -= 1;
      if (army.side === 'shadow') {
        state.reserves[regGroup.nation].regular += 1;
      }
      removedUnits += 1;
      rem -= 1;
    } else if (eliteGroup) {
      if (rem >= 2) {
        eliteGroup.elite -= 1;
        if (army.side === 'shadow') {
          state.reserves[eliteGroup.nation].elite += 1;
        }
        removedUnits += 1;
        rem -= 2;
      } else {
        eliteGroup.elite -= 1;
        eliteGroup.regular += 1;
        if (army.side === 'shadow') {
          state.reserves[eliteGroup.nation].elite += 1;
          state.reserves[eliteGroup.nation].regular = Math.max(0, state.reserves[eliteGroup.nation].regular - 1);
        } else if (state.reserves[eliteGroup.nation].regular > 0) {
          // Official 2E rule: FP Elite is permanently removed; replacement FP Regular is drawn from reserves if available
          state.reserves[eliteGroup.nation].regular -= 1;
        }
        rem -= 1;
      }
    } else {
      break;
    }
  }
  return removedUnits;
}

function resolveCombatRoundInternal(state: WotrState): void {
  const b = state.battle;
  if (!b) return;

  const atkReg = state.regions[b.fromRegionId];
  const defReg = state.regions[b.targetRegionId];
  const atkStack = atkReg.army;
  const defStack = b.isSiege ? defReg.besiegedArmy : defReg.army;

  if (!atkStack || !defStack) {
    state.battle = null;
    state.phase = 'action_resolution';
    advanceActionTurn(state);
    return;
  }

  // Snapshot both armies right before combat damage (for visual miniature arena & casualty choreography)
  const cloneArmy = (stack: ArmyStack): ArmyStack => ({
    side: stack.side,
    units: stack.units.map((u) => ({ ...u })),
    leaders: { ...stack.leaders },
    nazgul: stack.nazgul,
    companions: [...stack.companions],
    minions: [...stack.minions],
  });
  const attackerBefore = cloneArmy(atkStack);
  const defenderBefore = cloneArmy(defStack);

  const fpCard = b.fpCardId && b.fpCardId !== 'none' ? EVENT_CARD_BY_ID[b.fpCardId] : null;
  const shCard = b.shadowCardId && b.shadowCardId !== 'none' ? EVENT_CARD_BY_ID[b.shadowCardId] : null;

  if (fpCard) {
    state.players.fp.hand = state.players.fp.hand.filter((id) => id !== fpCard.id);
    state.players.fp.discard.push(fpCard.id);
  }
  if (shCard) {
    state.players.shadow.hand = state.players.shadow.hand.filter((id) => id !== shCard.id);
    state.players.shadow.discard.push(shCard.id);
  }

  const atkCard = b.attackerSide === 'fp' ? fpCard : shCard;
  const defCard = b.attackerSide === 'fp' ? shCard : fpCard;
  const notes: string[] = [];

  if (atkCard) notes.push(`Attacker plays ${atkCard.name} (${atkCard.combatName})`);
  if (defCard) notes.push(`Defender plays ${defCard.name} (${defCard.combatName})`);

  // Witch-king Sorcerer ability: Round 1 combat card play draws replacement!
  if (
    b.round === 1 &&
    shCard &&
    (atkStack.minions.includes('witch_king') || defStack.minions.includes('witch_king'))
  ) {
    const kind = shCard.deck === 'sh_strategy' ? 'strategy' : 'character';
    drawOneEventCard(state, 'shadow', kind);
    notes.push('The Witch-king (Sorcerer) draws a replacement Event card!');
  }

  // Pre-battle strike dice (Initiative 1-2 cards)
  for (const [card, hitterStack, targetStack, label] of [
    [atkCard, atkStack, defStack, 'Attacker'],
    [defCard, defStack, atkStack, 'Defender'],
  ] as const) {
    if (card?.combatEffect === 'pre_strike_2' && getArmyUnitCount(hitterStack) > 0) {
      const s1 = rollD6(state);
      const s2 = rollD6(state);
      const pHits = (s1 >= 5 ? 1 : 0) + (s2 >= 5 ? 1 : 0);
      if (pHits > 0) {
        applyHitsToArmy(state, targetStack, pHits);
        notes.push(`${label} ${card.combatName} deals ${pHits} pre-battle hit(s) [${s1}, ${s2}]!`);
      }
    }
  }

  let atkDiceCount = getArmyCombatStrength(atkStack);
  let defDiceCount = getArmyCombatStrength(defStack);
  if (atkCard?.combatEffect === 'bonus_dice_2') atkDiceCount = Math.min(5, atkDiceCount + 2);
  if (defCard?.combatEffect === 'bonus_dice_2') defDiceCount = Math.min(5, defDiceCount + 2);
  if (defCard?.combatEffect === 'cap_enemy_dice_3') atkDiceCount = Math.min(3, atkDiceCount);
  if (atkCard?.combatEffect === 'cap_enemy_dice_3') defDiceCount = Math.min(3, defDiceCount);

  const sarumanInPlay = state.minions.saruman.status === 'on_map';
  let atkLead = getArmyLeadership(atkStack, sarumanInPlay);
  let defLead = getArmyLeadership(defStack, sarumanInPlay);
  if (defCard?.combatEffect === 'cancel_enemy_leaders') atkLead = 0;
  if (atkCard?.combatEffect === 'cancel_enemy_leaders') defLead = 0;

  let atkTarget = b.round === 1 && b.fortifiedFirstRound ? 6 : 5;
  let defTarget = 5;
  if (atkCard?.combatEffect === 'siege_relief') atkTarget = 5;
  if (defCard?.combatEffect === 'siege_relief') atkTarget = 6;
  if (atkCard?.combatEffect === 'attacker_plus_1_hit') atkTarget = Math.max(4, atkTarget - 1);
  if (defCard?.combatEffect === 'attacker_plus_1_hit') defTarget = 4;

  const atkRolls: number[] = [];
  const atkRerolls: number[] = [];
  let atkHits = 0;
  let atkMisses = 0;
  for (let i = 0; i < atkDiceCount; i++) {
    const r = rollD6(state);
    atkRolls.push(r);
    if (r >= atkTarget) atkHits += 1;
    else atkMisses += 1;
  }
  const atkReCnt = atkCard?.combatEffect === 'reroll_misses' ? atkMisses : Math.min(atkMisses, atkLead);
  for (let i = 0; i < atkReCnt; i++) {
    const r = rollD6(state);
    atkRerolls.push(r);
    if (r >= atkTarget) atkHits += 1;
  }

  const defRolls: number[] = [];
  const defRerolls: number[] = [];
  let defHits = 0;
  let defMisses = 0;
  for (let i = 0; i < defDiceCount; i++) {
    const r = rollD6(state);
    defRolls.push(r);
    if (r >= defTarget) defHits += 1;
    else defMisses += 1;
  }
  const defReCnt = defCard?.combatEffect === 'reroll_misses' ? defMisses : Math.min(defMisses, defLead);
  for (let i = 0; i < defReCnt; i++) {
    const r = rollD6(state);
    defRerolls.push(r);
    if (r >= defTarget) defHits += 1;
  }

  if (defCard?.combatEffect === 'defender_plus_1_shield' || defCard?.combatEffect === 'heal_casualty_1') {
    atkHits = Math.max(0, atkHits - 1);
  }
  if (atkCard?.combatEffect === 'defender_plus_1_shield' || atkCard?.combatEffect === 'heal_casualty_1') {
    defHits = Math.max(0, defHits - 1);
  }

  applyHitsToArmy(state, defStack, atkHits);
  applyHitsToArmy(state, atkStack, defHits);

  const atkAlive = getArmyUnitCount(atkStack) > 0;
  const defAlive = getArmyUnitCount(defStack) > 0;
  const attackerAfter = atkAlive ? cloneArmy(atkStack) : null;
  const defenderAfter = defAlive ? cloneArmy(defStack) : null;

  const rollSummary = {
    round: b.round,
    attackerDice: atkRolls,
    attackerRerolls: atkRerolls,
    attackerHits: atkHits,
    attackerTarget: atkTarget,
    defenderDice: defRolls,
    defenderRerolls: defRerolls,
    defenderHits: defHits,
    defenderTarget: defTarget,
    attackerCardId: atkCard?.id ?? null,
    defenderCardId: defCard?.id ?? null,
    attackerBefore,
    defenderBefore,
    attackerAfter,
    defenderAfter,
    attackerCasualties: defHits,
    defenderCasualties: atkHits,
    notes,
  };
  b.lastRollSummary = rollSummary;

  addLog(
    state,
    b.attackerSide,
    'military',
    `Combat Rd ${b.round} in ${REGION_BY_ID[b.targetRegionId].name}: Attacker ${atkHits} hit(s) [${atkRolls.join(',')}] vs Defender ${defHits} hit(s) [${defRolls.join(',')}]!`
  );

  cleanEmptyStack(atkReg);
  cleanEmptyStack(defReg);

  const reportBase = {
    id: state.nextLogId,
    attackerSide: b.attackerSide,
    fromRegionId: b.fromRegionId,
    targetRegionId: b.targetRegionId,
    round: b.round,
    isSiege: b.isSiege,
    fortifiedFirstRound: b.fortifiedFirstRound,
    roll: rollSummary,
  };

  if (!defAlive && atkAlive) {
    // Attacker wins the battle!
    const tDef = REGION_BY_ID[b.targetRegionId];
    if (b.fromRegionId !== b.targetRegionId && atkReg.army) {
      const winnerArmy = atkReg.army;
      atkReg.army = null;
      defReg.army = winnerArmy;
      for (const cid of winnerArmy.companions) state.companions[cid].regionId = b.targetRegionId;
      for (const mid of winnerArmy.minions) state.minions[mid].regionId = b.targetRegionId;
    }
    let conqueredSettlement = false;
    if (tDef.settlement && tDef.settlement !== 'fortification' && !defReg.besiegedArmy) {
      defReg.control = b.attackerSide;
      conqueredSettlement = true;
      recomputeMilitaryVp(state);
      addLog(
        state,
        b.attackerSide,
        'military',
        `🏆 ${state.players[b.attackerSide].name} wins the battle and conquers ${tDef.name} (${tDef.vp} VP)!`
      );
    } else {
      addLog(state, b.attackerSide, 'military', `🏆 ${state.players[b.attackerSide].name} clears ${tDef.name}!`);
    }
    if (shCard?.combatEffect === 'extra_corruption_on_win' && b.attackerSide === 'shadow') {
      state.fellowship.corruption += 1;
      addLog(state, 'shadow', 'hunt', `${shCard.name} inflicts +1 despair Corruption!`);
    }
    state.lastBattleReport = {
      ...reportBase,
      outcome: 'attacker_won',
      conqueredSettlement,
    };
    state.battle = null;
    state.phase = 'action_resolution';
    if (!checkRingVictoryOrDefeat(state)) {
      advanceActionTurn(state);
    }
    return;
  }

  if (!atkAlive) {
    state.lastBattleReport = {
      ...reportBase,
      outcome: !defAlive ? 'mutual' : 'defender_won',
      conqueredSettlement: false,
    };
    addLog(
      state,
      otherSide(b.attackerSide),
      'military',
      !defAlive
        ? `💥 Both armies are annihilated in ${REGION_BY_ID[b.targetRegionId].name}!`
        : `🛡️ Defender repels the assault on ${REGION_BY_ID[b.targetRegionId].name}!`
    );
    state.battle = null;
    state.phase = 'action_resolution';
    advanceActionTurn(state);
    return;
  }

  state.lastBattleReport = {
    ...reportBase,
    outcome: 'ongoing',
    conqueredSettlement: false,
  };
  b.step = 'await_continue_or_retreat';
}

export function submitCombatCard(
  state: WotrState,
  side: Side,
  cardId: string | 'none'
): WotrState {
  if (state.phase !== 'combat' || !state.battle || state.battle.step !== 'choose_cards') {
    return state;
  }
  if (cardId !== 'none' && !state.players[side].hand.includes(cardId)) return state;

  const next = cloneWotr(state);
  if (side === 'fp') next.battle!.fpCardId = cardId;
  else next.battle!.shadowCardId = cardId;

  if (next.battle!.fpCardId !== null && next.battle!.shadowCardId !== null) {
    resolveCombatRoundInternal(next);
  }
  return next;
}

export function continueOrEndBattle(
  state: WotrState,
  decision: 'press' | 'cease' | 'retreat_into_stronghold'
): WotrState {
  if (state.phase !== 'combat' || !state.battle || state.battle.step !== 'await_continue_or_retreat') {
    return state;
  }
  const next = cloneWotr(state);
  const b = next.battle!;
  const atkReg = next.regions[b.fromRegionId];
  const defReg = next.regions[b.targetRegionId];
  const tDef = REGION_BY_ID[b.targetRegionId];

  if (decision === 'retreat_into_stronghold') {
    if (
      b.isSiege ||
      tDef.settlement !== 'stronghold' ||
      defReg.control !== otherSide(b.attackerSide) ||
      !defReg.army
    ) {
      return state;
    }
    // Trim excess regulars over 5 if retreating into stronghold siege
    while (getArmyUnitCount(defReg.army) > 5) {
      const rg = defReg.army.units.find((u) => u.regular > 0) ?? defReg.army.units.find((u) => u.elite > 0);
      if (!rg) break;
      if (rg.regular > 0) rg.regular -= 1;
      else rg.elite -= 1;
    }
    defReg.besiegedArmy = defReg.army;
    defReg.army = atkReg.army;
    if (b.fromRegionId !== b.targetRegionId) atkReg.army = null;
    addLog(
      next,
      otherSide(b.attackerSide),
      'military',
      `🏰 Defenders withdraw inside the Stronghold walls of ${tDef.name} (Under Siege)!`
    );
    next.battle = null;
    next.phase = 'action_resolution';
    advanceActionTurn(next);
    return next;
  }

  if (decision === 'cease') {
    addLog(next, b.attackerSide, 'military', `${next.players[b.attackerSide].name} calls off the attack on ${tDef.name}.`);
    next.battle = null;
    next.phase = 'action_resolution';
    advanceActionTurn(next);
    return next;
  }

  // Press attack! In a Siege, attacker must downgrade 1 Elite -> Regular to continue beyond Round 1!
  if (b.isSiege && atkReg.army) {
    const eliteUg = atkReg.army.units.find((u) => u.elite > 0);
    if (!eliteUg) {
      // Cannot continue siege without an Elite to downgrade!
      next.battle = null;
      next.phase = 'action_resolution';
      advanceActionTurn(next);
      return next;
    }
    eliteUg.elite -= 1;
    eliteUg.regular += 1;
    if (b.attackerSide === 'shadow') {
      next.reserves[eliteUg.nation].elite += 1;
      next.reserves[eliteUg.nation].regular = Math.max(0, next.reserves[eliteUg.nation].regular - 1);
    } else if (next.reserves[eliteUg.nation].regular > 0) {
      next.reserves[eliteUg.nation].regular -= 1;
    }
    addLog(
      next,
      b.attackerSide,
      'military',
      `${next.players[b.attackerSide].name} downgrades 1 ${NATION_META[eliteUg.nation].name} Elite to press the Siege into Round ${b.round + 1}!`
    );
  }

  b.round += 1;
  b.step = 'choose_cards';
  b.fpCardId = next.players.fp.hand.length === 0 ? 'none' : null;
  b.shadowCardId = next.players.shadow.hand.length === 0 ? 'none' : null;
  if (b.fpCardId !== null && b.shadowCardId !== null) {
    resolveCombatRoundInternal(next);
  }
  return next;
}

// ============================================================================
// EVENT CARD ACTIONS (DRAW & PLAY)
// ============================================================================

export function actionDrawEventCard(
  state: WotrState,
  dieId: string,
  deckKind: 'strategy' | 'character'
): WotrState {
  if (state.phase !== 'action_resolution') return state;
  const side = state.activeSide;
  const die = state.dice.find(
    (d) =>
      d.id === dieId &&
      d.side === side &&
      !d.used &&
      (d.face === 'event' || d.face === 'will_of_the_west')
  );
  if (!die) return state;

  const next = cloneWotr(state);
  next.dice.find((d) => d.id === dieId)!.used = true;
  const drawn = drawOneEventCard(next, side, deckKind);
  if (drawn) {
    addLog(next, side, 'event', `${next.players[side].name} draws a ${deckKind} Event card.`);
  }
  if (next.players[side].hand.length > 6) {
    next.pendingHandDiscardSide = side;
  } else {
    advanceActionTurn(next);
  }
  return next;
}

export function getEventCardPlayability(
  state: WotrState,
  cardId: string
): { playable: boolean; reason?: string } {
  const def = EVENT_CARD_BY_ID[cardId];
  if (!def) return { playable: false, reason: 'Unknown card' };

  if (def.effectType === 'summon_ent_attack') {
    const gwInPlay = state.companions.gandalf_white?.status === 'on_map';
    const fangornOrRohan = new Set(['fangorn', 'edoras', 'helms_deep', 'fords_of_isen', 'westemnet', 'eastemnet']);
    const compNearFangorn = Object.values(state.companions).some(
      (c) => c.status === 'on_map' && c.regionId && fangornOrRohan.has(c.regionId)
    );
    if (!gwInPlay && !compNearFangorn) {
      return { playable: false, reason: 'Requires Gandalf the White in play or a Companion in Fangorn/Rohan' };
    }
  }

  if (def.name === 'The Red Arrow' && !state.politics.gondor.active && state.politics.gondor.step > 0) {
    return { playable: false, reason: 'Requires Gondor to be Active' };
  }

  if (def.name === 'Foul Thing from the Deep') {
    const moriaArea = new Set(['moria', 'hollin', 'dimrill_dale', 'caradhras', 'lorien']);
    if (!state.fellowship.revealed && !moriaArea.has(state.fellowship.regionId) && state.fellowship.progress < 3) {
      return { playable: false, reason: 'Requires Fellowship near Moria (Progress 3+) or Revealed' };
    }
  }

  if (def.effectType === 'hide_fellowship' && !state.fellowship.revealed) {
    return { playable: false, reason: 'Fellowship is already hidden' };
  }

  if (def.effectType === 'heal_corruption' && state.fellowship.corruption === 0) {
    if (def.name !== 'There is Another Way' || !state.fellowship.revealed) {
      return { playable: false, reason: 'Fellowship has 0 Corruption' };
    }
  }

  return { playable: true };
}

export function canPlayEventCardWithDie(
  state: WotrState,
  die: ActionDie,
  cardId: string
): boolean {
  const def = EVENT_CARD_BY_ID[cardId];
  if (!def || def.side !== state.activeSide || die.side !== state.activeSide || die.used || die.inHuntBox) {
    return false;
  }
  if (!getEventCardPlayability(state, cardId).playable) {
    return false;
  }
  if (die.face === 'event' || die.face === 'will_of_the_west') return true;
  if (die.face === def.eventIcon) return true;
  if (die.face === 'muster_army' && (def.eventIcon === 'muster' || def.eventIcon === 'army')) return true;
  return false;
}

export function actionPlayEventCard(
  state: WotrState,
  dieId: string,
  cardId: string
): WotrState {
  if (state.phase !== 'action_resolution') return state;
  const side = state.activeSide;
  const die = state.dice.find((d) => d.id === dieId);
  if (!die || !canPlayEventCardWithDie(state, die, cardId)) return state;
  if (!state.players[side].hand.includes(cardId)) return state;

  const next = cloneWotr(state);
  const usedDie = next.dice.find((d) => d.id === dieId)!;
  usedDie.used = true;
  const card = EVENT_CARD_BY_ID[cardId]!;
  next.players[side].hand = next.players[side].hand.filter((id) => id !== cardId);
  next.players[side].discard.push(cardId);

  addLog(next, side, 'event', `📜 ${next.players[side].name} plays "${card.name}" — ${card.eventSummary}`);

  // Execute card's thematic Event effect!
  switch (card.effectType) {
    case 'add_hunt_tile': {
      let specialTile: HuntTile;
      if (card.name === 'Elven Cloaks') {
        specialTile = { id: `sp_${card.id}`, damage: 0, reveal: false, stop: false, side: 'fp_special', label: '0 (Elven Cloaks)' };
      } else if (card.name === 'Elven Rope') {
        specialTile = { id: `sp_${card.id}`, damage: 0, reveal: false, stop: false, side: 'fp_special', label: '0 (Elven Rope)' };
      } else if (card.name === 'Phial of Galadriel') {
        specialTile = { id: `sp_${card.id}`, damage: -2, reveal: false, stop: false, side: 'fp_special', label: '-2 (Phial of Galadriel)' };
      } else if (card.name === 'Smeagol Helps Nice Master') {
        specialTile = { id: `sp_${card.id}`, damage: -1, reveal: false, stop: false, side: 'fp_special', label: '-1 (Sméagol)' };
      } else if (card.name === "Shelob's Lair") {
        specialTile = { id: `sp_${card.id}`, damage: 'shelob', reveal: true, stop: true, side: 'shadow_special', label: "Shelob's Lair (1d6 + Stop)" };
      } else {
        specialTile = { id: `sp_${card.id}`, damage: 'eye', reveal: true, stop: true, side: 'shadow_special', label: 'The Ring is Mine! (Eye + Stop)' };
      }
      next.huntPool = shuffleArray([...next.huntPool, specialTile], () => nextStateRandom(next));
      break;
    }
    case 'heal_corruption': {
      const amt = card.name === 'Mithril Coat and Sting' || card.name === "Bilbo's Song" || card.name === 'Athelas' ? 2 : 1;
      const healed = Math.min(next.fellowship.corruption, amt);
      next.fellowship.corruption -= healed;
      if (card.name === 'There is Another Way') next.fellowship.revealed = false;
      addLog(next, 'fp', 'fellowship', `"${card.name}" heals ${healed} Corruption (now ${next.fellowship.corruption}/12)!`);
      break;
    }
    case 'hide_fellowship': {
      next.fellowship.revealed = false;
      break;
    }
    case 'move_fellowship': {
      if (!next.fellowship.revealed) {
        if (next.fellowship.mordorStep !== null) {
          next.fellowship.mordorStep += 1;
        } else {
          next.fellowship.progress += 1;
        }
      }
      break;
    }
    case 'advance_politics': {
      if (card.side === 'fp') {
        const targetNat =
          card.effectTargetNation ??
          FP_NATIONS.find((n) => next.politics[n].step > 0) ??
          'gondor';
        activateNation(next, targetNat, card.name);
        advanceNationStep(next, targetNat, 1);
      } else if (card.name === 'Wormtongue') {
        if (next.politics.rohan.step > 0 && next.politics.rohan.step < 3) {
          next.politics.rohan.step = (next.politics.rohan.step + 1) as 1 | 2 | 3;
        }
        drawOneEventCard(next, 'shadow', 'character');
      } else {
        for (const sn of SHADOW_NATIONS) {
          advanceNationStep(next, sn, 1);
        }
      }
      break;
    }
    case 'muster_units': {
      const nat = card.effectTargetNation ?? (side === 'fp' ? 'gondor' : 'sauron');
      if (side === 'fp') activateNation(next, nat, card.name);
      else advanceNationStep(next, nat, 1);
      const candidates = (card.effectRegionIds ?? REGIONS.filter((r) => r.nation === nat).map((r) => r.id)).filter(
        (rid) => next.regions[rid] && next.regions[rid].control === side && !next.regions[rid].besiegedArmy
      );
      if (candidates.length > 0) {
        const res = next.reserves[nat];
        if (card.name === 'Orcs Multiplying Again') {
          let placed = 0;
          for (let i = 0; i < 3 && res.regular > 0; i++) {
            const rid = candidates[i % candidates.length]!;
            const stack = ensureArmyStack(next.regions[rid], side);
            if (getArmyUnitCount(stack) < 10) {
              res.regular -= 1;
              addUnitsToStack(stack, nat, 1, 0);
              placed += 1;
            }
          }
          if (placed > 0) {
            addLog(next, side, 'military', `Recruited ${placed} Sauron Regular(s) across Sauron Strongholds.`);
          }
        } else {
          const rid = candidates[0]!;
          const stack = ensureArmyStack(next.regions[rid], side);
          let added = 0;
          if (res.elite > 0 && getArmyUnitCount(stack) < 10) {
            res.elite -= 1;
            addUnitsToStack(stack, nat, 0, 1);
            added += 1;
          }
          while (added < 2 && res.regular > 0 && getArmyUnitCount(stack) < 10) {
            res.regular -= 1;
            addUnitsToStack(stack, nat, 1, 0);
            added += 1;
          }
          if (res.leader > 0 && side === 'fp') {
            res.leader -= 1;
            stack.leaders[nat as FpNationId] = (stack.leaders[nat as FpNationId] ?? 0) + 1;
          } else if (res.leader > 0 && nat === 'sauron') {
            res.leader -= 1;
            stack.nazgul += 1;
          }
        }
      }
      if (card.name === "Celeborn's Galadhrim" || card.name === "Thranduil's Archers") {
        drawOneEventCard(next, 'fp', 'strategy');
      } else if (card.name === 'Kindred of Glorfindel') {
        drawOneEventCard(next, 'fp', 'character');
      }
      break;
    }
    case 'summon_ent_attack': {
      const orth = next.regions.orthanc;
      if (orth.army?.side === 'shadow') {
        applyHitsToArmy(next, orth.army, 2);
        cleanEmptyStack(orth);
        if (!orth.army && orth.loneMinions.includes('saruman')) {
          orth.loneMinions = orth.loneMinions.filter((m) => m !== 'saruman');
          next.minions.saruman.status = 'eliminated';
          next.minions.saruman.regionId = null;
          addLog(next, 'fp', 'military', `🌳 The Ents storm Orthanc and overthrow Saruman!`);
        }
      }
      break;
    }
    case 'damage_army': {
      const enemy = otherSide(side);
      const targets = (card.effectRegionIds ?? REGIONS.map((r) => r.id)).filter(
        (rid) => next.regions[rid]?.army?.side === enemy && getArmyUnitCount(next.regions[rid].army) > 0
      );
      if (targets.length > 0) {
        const tReg = next.regions[targets[0]];
        applyHitsToArmy(next, tReg.army!, 2);
        cleanEmptyStack(tReg);
        addLog(next, side, 'military', `"${card.name}" strikes enemy forces in ${REGION_BY_ID[targets[0]].name}!`);
      }
      break;
    }
    case 'corruption_attack': {
      const bonus = card.name === 'Morgul Wound' && next.fellowship.revealed ? 2 : 1;
      next.fellowship.corruption += bonus;
      addLog(next, 'shadow', 'hunt', `"${card.name}" inflicts +${bonus} Corruption (now ${next.fellowship.corruption}/12)!`);
      break;
    }
    case 'reveal_fellowship': {
      if (side === 'fp') {
        // Challenge of the King
        next.fellowship.corruption = Math.max(0, next.fellowship.corruption - 1);
        drawOneEventCard(next, 'fp', 'strategy');
        drawOneEventCard(next, 'fp', 'character');
      } else {
        if (card.name === 'The Lidless Eye') {
          let converted = 0;
          for (const d of next.dice) {
            if (d.side === 'shadow' && !d.used && !d.inHuntBox && converted < 2) {
              d.face = 'eye';
              d.used = true;
              d.inHuntBox = true;
              converted += 1;
            }
          }
        } else {
          if (next.fellowship.mordorStep === null) {
            next.fellowship.revealed = true;
          }
          const fReg = next.regions[next.fellowship.regionId];
          if (card.effectTargetNation === 'sauron' && next.reserves.sauron.leader > 0) {
            next.reserves.sauron.leader -= 1;
            if (fReg.army?.side === 'shadow') fReg.army.nazgul += 1;
            else fReg.loneNazgul += 1;
          }
        }
      }
      break;
    }
    case 'draw_cards': {
      drawOneEventCard(next, side, 'strategy');
      drawOneEventCard(next, side, 'character');
      break;
    }
    case 'move_army_bonus':
    case 'table_buff': {
      next.players[side].tableCards.push(cardId);
      drawOneEventCard(next, side, card.deck.endsWith('strategy') ? 'strategy' : 'character');
      break;
    }
  }

  // Gandalf the Grey Guide bonus: after playing an Event card using an Event die face, draw 1 matching Event card!
  if (
    side === 'fp' &&
    usedDie.face === 'event' &&
    next.fellowship.guideId === 'gandalf_grey' &&
    next.companions.gandalf_grey.status === 'in_fellowship'
  ) {
    const kind = card.deck === 'fp_strategy' ? 'strategy' : 'character';
    if (drawOneEventCard(next, 'fp', kind)) {
      addLog(next, 'fp', 'fellowship', `Gandalf the Grey (Guide) draws 1 ${kind} Event card!`);
    }
  }

  if (checkRingVictoryOrDefeat(next)) return next;

  if (next.players[side].hand.length > 6) {
    next.pendingHandDiscardSide = side;
  } else {
    advanceActionTurn(next);
  }
  return next;
}
