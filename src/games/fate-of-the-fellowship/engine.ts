import { createSeededRng } from '../../hub/random';
import {
  BATTLE_DIE_FACES,
  buildBasePlayerDeck,
  CHARACTERS,
  DIFFICULTY_CONFIG,
  EVENT_CARDS,
  HAND_LIMIT,
  INITIAL_FRIENDLY_SUPPLY,
  INITIAL_SHADOW_SUPPLY,
  LOCATION_IDS,
  LOCATIONS,
  MAX_HOPE,
  OBJECTIVES,
  REGION_ORDER,
  REGIONS,
  SEARCH_DIE_FACES,
  SHADOW_CARD_TEMPLATES,
  STORY_OBJECTIVE_POOL,
  SYMBOL_META,
  THREAT_TRACK,
} from './data';
import type {
  BattleDieFace,
  BattleRollReport,
  CharacterId,
  CharacterState,
  FateAction,
  FateGameState,
  LocationId,
  LocationState,
  LogEntry,
  ObjectiveId,
  PlayerCard,
  PlayerSeat,
  RegionId,
  SearchDieFace,
  SearchRollReport,
  SetupConfig,
  ShadowBanner,
  ShadowCard,
  SymbolType,
  TroopFaction,
} from './types';

function cloneState(state: FateGameState): FateGameState {
  return JSON.parse(JSON.stringify(state)) as FateGameState;
}

function nextFloat(state: FateGameState): number {
  const rng = createSeededRng((state.seed ^ Math.imul(state.rngCalls + 1, 2654435761)) >>> 0);
  state.rngCalls += 1;
  return rng.next();
}

function nextInt(state: FateGameState, maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  return Math.floor(nextFloat(state) * maxExclusive);
}

function shuffleInPlace<T>(state: FateGameState, list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = nextInt(state, i + 1);
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

function allocUid(state: FateGameState, prefix: string): string {
  state.nextUid += 1;
  return `${prefix}-${state.nextUid}`;
}

function addLog(
  state: FateGameState,
  tone: LogEntry['tone'],
  text: string
): void {
  state.log.unshift({
    id: allocUid(state, 'log'),
    round: state.round,
    tone,
    text,
  });
  if (state.log.length > 160) {
    state.log.length = 160;
  }
}

function adjustHope(state: FateGameState, delta: number, reason: string): void {
  if (delta === 0 || state.status !== 'playing') return;
  const before = state.hope;
  state.hope = Math.max(0, Math.min(state.maxHope, state.hope + delta));
  const actual = state.hope - before;
  if (actual !== 0) {
    addLog(
      state,
      'hope',
      `${actual > 0 ? `+${actual}` : `${actual}`} Hope (${state.hope}/${state.maxHope}): ${reason}`
    );
  }
  if (state.hope <= 0) {
    state.status = 'lost';
    state.phase = 'game-over';
    state.pendingPrompt = null;
    state.endReason = `Despair overcame Middle-earth when Hope fell to 0 (${reason}).`;
    addLog(state, 'shadow', `DEFEAT: ${state.endReason}`);
  }
}

export function getThreatRate(state: FateGameState): number {
  return THREAT_TRACK[Math.min(THREAT_TRACK.length - 1, Math.max(0, state.threatStep))];
}

export function getNextShadowBanner(state: FateGameState): ShadowBanner {
  if (state.shadowDeck.length >= 2) {
    return state.shadowDeck[1].backBanner;
  }
  if (state.shadowDeck.length === 1) {
    return state.shadowDeck[0].backBanner;
  }
  return 'march';
}

export function getNazgulCountInRegion(state: FateGameState, region: RegionId): number {
  let c = 0;
  for (const r of state.nazgulRegions) {
    if (r === region) c += 1;
  }
  return c;
}

export function getRegionDistance(a: RegionId, b: RegionId): number {
  const ia = REGION_ORDER.indexOf(a);
  const ib = REGION_ORDER.indexOf(b);
  return Math.abs(ia - ib);
}

export function stepRegionToward(from: RegionId, target: RegionId): RegionId {
  if (from === target) return from;
  const idxFrom = REGION_ORDER.indexOf(from);
  const idxTarget = REGION_ORDER.indexOf(target);
  if (idxTarget > idxFrom) return REGION_ORDER[idxFrom + 1];
  return REGION_ORDER[idxFrom - 1];
}

export function getLocationDistance(from: LocationId, to: LocationId): number {
  if (from === to) return 0;
  const visited = new Set<LocationId>([from]);
  const queue: Array<{ id: LocationId; dist: number }> = [{ id: from, dist: 0 }];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const n of LOCATIONS[curr.id].connections) {
      if (n === to) return curr.dist + 1;
      if (!visited.has(n)) {
        visited.add(n);
        queue.push({ id: n, dist: curr.dist + 1 });
      }
    }
  }
  return 99;
}

export function getShortestNextStep(from: LocationId, to: LocationId): LocationId | null {
  if (from === to) return null;
  let best: LocationId | null = null;
  let bestDist = Infinity;
  for (const n of LOCATIONS[from].connections) {
    const d = getLocationDistance(n, to);
    if (d < bestDist) {
      bestDist = d;
      best = n;
    }
  }
  return best;
}

export function getCharacterRemainingActions(
  state: FateGameState,
  characterId: CharacterId
): number {
  if (state.phase !== 'actions' || state.status !== 'playing') return 0;
  const seat = state.players[state.activePlayerIndex];
  if (!seat || !seat.characterIds.includes(characterId)) return 0;

  if (!state.primaryCharacterId) {
    return 4;
  }
  if (characterId === state.primaryCharacterId) {
    return state.lockedToSecondary ? 0 : state.primaryActionsLeft;
  }
  if (!state.secondaryCharacterId) {
    return state.secondaryActionsLeft;
  }
  if (characterId === state.secondaryCharacterId) {
    return state.secondaryActionsLeft;
  }
  return 0;
}

export function getTotalActionsLeftThisTurn(state: FateGameState): number {
  if (state.phase !== 'actions' || state.status !== 'playing') return 0;
  return (state.lockedToSecondary ? 0 : state.primaryActionsLeft) + state.secondaryActionsLeft;
}

function consumeCharacterAction(state: FateGameState, characterId: CharacterId): boolean {
  const seat = state.players[state.activePlayerIndex];
  if (!seat || !seat.characterIds.includes(characterId)) return false;

  if (!state.primaryCharacterId) {
    state.primaryCharacterId = characterId;
    state.activeTurnCharacterId = characterId;
    state.primaryActionsLeft = 3;
    return true;
  }

  if (characterId === state.primaryCharacterId) {
    if (state.lockedToSecondary || state.primaryActionsLeft <= 0) return false;
    state.primaryActionsLeft -= 1;
    state.activeTurnCharacterId = characterId;
    return true;
  }

  // Secondary character action locks out primary
  if (!state.secondaryCharacterId) {
    if (state.secondaryActionsLeft <= 0) return false;
    state.secondaryCharacterId = characterId;
    state.lockedToSecondary = true;
    state.primaryActionsLeft = 0;
    state.secondaryActionsLeft -= 1;
    state.activeTurnCharacterId = characterId;
    return true;
  }

  if (characterId === state.secondaryCharacterId && state.secondaryActionsLeft > 0) {
    state.secondaryActionsLeft -= 1;
    state.activeTurnCharacterId = characterId;
    return true;
  }

  return false;
}

export function getPlayerSymbolCapacity(
  seat: PlayerSeat
): Record<SymbolType, number> {
  const totals: Record<SymbolType, number> = {
    friendship: seat.tokens.friendship,
    valor: seat.tokens.valor,
    cloak: seat.tokens.cloak,
    ring: seat.tokens.ring,
  };
  for (const c of seat.hand) {
    if (c.kind !== 'region') continue;
    for (const s of c.symbols) {
      totals[s] += 1;
    }
  }
  return totals;
}

export function canPaySymbols(
  seat: PlayerSeat,
  required: Partial<Record<SymbolType, number>>
): boolean {
  const tokens = { ...seat.tokens };
  const remaining: Partial<Record<SymbolType, number>> = {};

  for (const sym of ['friendship', 'valor', 'cloak', 'ring'] as SymbolType[]) {
    const need = required[sym] ?? 0;
    const useTok = Math.min(tokens[sym], need);
    tokens[sym] -= useTok;
    if (need - useTok > 0) {
      remaining[sym] = need - useTok;
    }
  }

  const regionCards = seat.hand.filter((c) => c.kind === 'region');
  const needsList: SymbolType[] = [];
  for (const sym of ['friendship', 'valor', 'cloak', 'ring'] as SymbolType[]) {
    for (let i = 0; i < (remaining[sym] ?? 0); i += 1) {
      needsList.push(sym);
    }
  }
  if (needsList.length === 0) return true;

  // Greedy + backtracking assignment of cards (a card with 2 matching symbols can cover up to 2 needs!)
  function backtrack(idx: number, usedCardIdx: Set<number>): boolean {
    if (idx >= needsList.length) return true;
    const sym = needsList[idx];
    for (let ci = 0; ci < regionCards.length; ci += 1) {
      if (usedCardIdx.has(ci)) continue;
      const countOnCard = regionCards[ci].symbols.filter((s) => s === sym).length;
      if (countOnCard === 0) continue;
      // Check if this card can also satisfy consecutive matching symbols
      usedCardIdx.add(ci);
      // Count how many of needsList starting at idx (or anywhere) are covered
      let extraUsed = 0;
      const cardSyms = [...regionCards[ci].symbols];
      // Remove first matching sym
      cardSyms.splice(cardSyms.indexOf(sym), 1);
      // If card has another symbol, we still only mark card once; check simple recursive cover
      if (countOnCard >= 2 && idx + 1 < needsList.length && needsList[idx + 1] === sym) {
        extraUsed = 1;
      }
      if (backtrack(idx + 1 + extraUsed, usedCardIdx)) return true;
      usedCardIdx.delete(ci);
    }
    return false;
  }

  return backtrack(0, new Set());
}

function spendSymbols(
  state: FateGameState,
  seat: PlayerSeat,
  required: Partial<Record<SymbolType, number>>
): boolean {
  if (!canPaySymbols(seat, required)) return false;

  const rem: Record<SymbolType, number> = {
    friendship: required.friendship ?? 0,
    valor: required.valor ?? 0,
    cloak: required.cloak ?? 0,
    ring: required.ring ?? 0,
  };

  // Spend tokens first
  for (const sym of ['friendship', 'valor', 'cloak', 'ring'] as SymbolType[]) {
    const useTok = Math.min(seat.tokens[sym], rem[sym]);
    seat.tokens[sym] -= useTok;
    rem[sym] -= useTok;
  }

  // Spend Region cards from hand for any remaining symbol requirements
  for (const sym of ['friendship', 'valor', 'cloak', 'ring'] as SymbolType[]) {
    while (rem[sym] > 0) {
      // Prefer single-symbol matching card first to preserve multi-symbol cards
      let bestIdx = seat.hand.findIndex(
        (c) => c.kind === 'region' && c.symbols.length === 1 && c.symbols[0] === sym
      );
      if (bestIdx === -1) {
        bestIdx = seat.hand.findIndex(
          (c) => c.kind === 'region' && c.symbols.includes(sym)
        );
      }
      if (bestIdx === -1) return false;
      const [card] = seat.hand.splice(bestIdx, 1);
      state.playerDiscard.push(card);
      const matchCount = card.symbols.filter((s) => s === sym).length;
      rem[sym] = Math.max(0, rem[sym] - matchCount);
    }
  }
  return true;
}

export function getObjectiveReadiness(
  state: FateGameState,
  characterId: CharacterId,
  objectiveId: ObjectiveId
): { canComplete: boolean; reason?: string } {
  const prog = state.objectives.find((o) => o.id === objectiveId);
  if (!prog) return { canComplete: false, reason: 'Objective not active in this match.' };
  if (prog.completed) return { canComplete: false, reason: 'Already completed.' };

  const def = OBJECTIVES[objectiveId];
  const charState = state.characters[characterId];
  if (!charState) return { canComplete: false, reason: 'Character unavailable.' };
  const seat = state.players[charState.ownerPlayerIndex];

  if (def.isFinal) {
    const unfinishedOthers = state.objectives.filter((o) => !OBJECTIVES[o.id].isFinal && !o.completed);
    if (unfinishedOthers.length > 0) {
      return {
        canComplete: false,
        reason: `Complete ${unfinishedOthers.length} remaining story objective${unfinishedOthers.length === 1 ? '' : 's'} first.`,
      };
    }
  }

  if (def.requiresRingBearer && characterId !== 'frodo-sam') {
    return { canComplete: false, reason: 'Only Frodo & Sam can Destroy the One Ring.' };
  }

  if (charState.location !== def.location) {
    return { canComplete: false, reason: `Must be at ${LOCATIONS[def.location].name}.` };
  }

  const loc = state.locations[def.location];
  if (def.requiresNoShadowAtLocation && loc.shadowTroops > 0) {
    return { canComplete: false, reason: `Clear ${loc.shadowTroops} Shadow troop${loc.shadowTroops === 1 ? '' : 's'} first.` };
  }

  if (def.requiresMinFriendlyTroops && loc.friendlyTroops < def.requiresMinFriendlyTroops) {
    return {
      canComplete: false,
      reason: `Need at least ${def.requiresMinFriendlyTroops} Friendly troops here (have ${loc.friendlyTroops}).`,
    };
  }

  if (!canPaySymbols(seat, def.requiredSymbols)) {
    const reqText = (Object.entries(def.requiredSymbols) as Array<[SymbolType, number]>)
      .map(([s, n]) => `${n} ${SYMBOL_META[s].label}`)
      .join(' + ');
    return { canComplete: false, reason: `Requires ${reqText} (tokens or cards).` };
  }

  if (getCharacterRemainingActions(state, characterId) <= 0) {
    return { canComplete: false, reason: 'No actions remaining for this character.' };
  }

  return { canComplete: true };
}

export function getFrodoSearchDiceCount(
  state: FateGameState,
  destination: LocationId,
  cloaksToSpend = 0
): number {
  const loc = state.locations[destination];
  const reg = LOCATIONS[destination].region;
  const raw =
    loc.shadowTroops +
    getNazgulCountInRegion(state, reg) +
    (state.eyeRegion === reg ? 1 : 0);
  const capped = Math.min(7, raw);
  return Math.max(0, capped - Math.max(0, cloaksToSpend));
}

function checkHavenCapture(state: FateGameState, locationId: LocationId): void {
  const loc = state.locations[locationId];
  if (loc.hasHaven && loc.shadowTroops > 0 && loc.friendlyTroops === 0) {
    loc.hasHaven = false;
    loc.hasShadowStronghold = true;
    const locName = LOCATIONS[locationId].name;
    addLog(state, 'shadow', `${locName} fell to Shadow forces and became a Shadow Stronghold!`);
    state.lastShadowEvent = {
      id: allocUid(state, 'evt'),
      kind: 'haven-fallen',
      title: `${locName} Has Fallen!`,
      subtitle: 'Undefended Haven captured by Shadow troops — converted into a Shadow Stronghold (-2 Hope).',
      locationId,
      regionId: LOCATIONS[locationId].region,
      hopeDelta: -2,
    };
    adjustHope(state, -2, `${locName} fell to the Shadow`);
  }
}

function spawnShadowTroops(state: FateGameState, locationId: LocationId, count: number): number {
  const loc = state.locations[locationId];
  let placed = 0;
  for (let i = 0; i < count; i += 1) {
    if (state.shadowSupply <= 0) {
      adjustHope(state, -1, 'Shadow troop supply exhausted');
      break;
    }
    state.shadowSupply -= 1;
    if (loc.friendlyTroops > 0) {
      // Immediate skirmish with defending garrison if entering contested ground
      loc.shadowTroops += 1;
    } else {
      loc.shadowTroops += 1;
    }
    placed += 1;
  }
  checkHavenCapture(state, locationId);
  return placed;
}

function advanceShadowAlongBattleLine(
  state: FateGameState,
  fromId: LocationId,
  marchCount: number
): string {
  const loc = state.locations[fromId];
  const nextId = LOCATIONS[fromId].battleLineNext;

  // If origin has no Shadow troops, reinforce it first!
  if (loc.shadowTroops === 0) {
    const spawned = spawnShadowTroops(state, fromId, Math.max(1, marchCount));
    return `Shadow host mustered ${spawned} troop${spawned === 1 ? '' : 's'} at ${LOCATIONS[fromId].name}.`;
  }

  if (!nextId) {
    const spawned = spawnShadowTroops(state, fromId, 1);
    return `Shadow garrison reinforced at ${LOCATIONS[fromId].name} (+${spawned}).`;
  }

  const moving = Math.min(loc.shadowTroops, Math.max(1, marchCount));
  loc.shadowTroops -= moving;
  const dest = state.locations[nextId];

  // Clash 1-for-1 if Friendly troops hold the destination
  let clashKilled = 0;
  let arriving = moving;
  if (dest.friendlyTroops > 0) {
    clashKilled = Math.min(dest.friendlyTroops, arriving);
    dest.friendlyTroops -= clashKilled;
    state.friendlySupply += clashKilled;
    arriving -= clashKilled;
    state.shadowSupply += clashKilled;
  }
  if (arriving > 0) {
    dest.shadowTroops += arriving;
  }
  checkHavenCapture(state, nextId);

  if (clashKilled > 0) {
    return `${moving} Shadow troop${moving === 1 ? '' : 's'} marched from ${LOCATIONS[fromId].name} into ${LOCATIONS[nextId].name}, clashing for ${clashKilled} mutual ${clashKilled === 1 ? 'casualty' : 'casualties'}!`;
  }
  return `${moving} Shadow troop${moving === 1 ? '' : 's'} marched from ${LOCATIONS[fromId].name} to ${LOCATIONS[nextId].name}.`;
}

function advanceNearestNazgulTowardFrodo(state: FateGameState): string {
  const frodoLoc = state.characters['frodo-sam']?.location ?? 'the-shire';
  const frodoRegion = LOCATIONS[frodoLoc].region;
  if (state.nazgulRegions.length === 0) return 'No Nazgûl on the wing.';

  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < state.nazgulRegions.length; i += 1) {
    const d = getRegionDistance(state.nazgulRegions[i], frodoRegion);
    if (d > 0 && d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  const fromReg = state.nazgulRegions[bestIdx];
  const nextReg = stepRegionToward(fromReg, frodoRegion);
  state.nazgulRegions[bestIdx] = nextReg;
  if (fromReg === nextReg) {
    return `A Nazgûl circles relentlessly over ${REGIONS[nextReg].name}, hunting the Ring-bearer!`;
  }
  return `A Nazgûl flew from ${REGIONS[fromReg].name} into ${REGIONS[nextReg].name}, closing on Frodo & Sam.`;
}

function computeBattlePreview(
  state: FateGameState,
  battle: BattleRollReport
): { shadowRemoved: number; friendlyRemoved: number; nazgulPushed: boolean } {
  const charId = battle.characterId;
  const locDef = LOCATIONS[battle.locationId];
  let shadowRemoved = battle.valorBonusSpent;
  let friendlyRemoved = 0;
  let overrunCount = 0;
  let hasRoutOrExchange = false;
  let hasRout = false;

  for (const face of battle.diceFaces) {
    if (face === 'rout') {
      shadowRemoved += 1;
      hasRoutOrExchange = true;
      hasRout = true;
    } else if (face === 'exchange') {
      shadowRemoved += 1;
      friendlyRemoved += 1;
      hasRoutOrExchange = true;
    } else if (face === 'overrun') {
      if (!battle.inHaven) {
        overrunCount += 1;
        friendlyRemoved += 1;
      }
    } else if (face === 'nazgul') {
      if (battle.nazgulPresent && charId !== 'eowyn') {
        friendlyRemoved += 2;
      }
    }
  }

  // Character passive combat bonuses
  if (charId === 'aragorn' && hasRoutOrExchange) {
    shadowRemoved += 1;
  }
  if (charId === 'gimli' && overrunCount > 0) {
    friendlyRemoved = Math.max(0, friendlyRemoved - 1);
  }
  if (charId === 'boromir' && locDef.region === 'gondor' && friendlyRemoved > 0) {
    friendlyRemoved = Math.max(0, friendlyRemoved - 1);
  }
  if (charId === 'faramir' && !battle.nazgulPresent && overrunCount > 0) {
    friendlyRemoved = Math.max(0, friendlyRemoved - 1);
  }

  const nazgulPushed = charId === 'eowyn' && battle.nazgulPresent && hasRout;

  const loc = state.locations[battle.locationId];
  return {
    shadowRemoved: Math.min(loc.shadowTroops, shadowRemoved),
    friendlyRemoved: Math.min(loc.friendlyTroops, friendlyRemoved),
    nazgulPushed,
  };
}

function computeSearchPreview(
  state: FateGameState,
  search: SearchRollReport
): { hopeLost: number; nazgulRecalled: boolean } {
  if (search.usedOneRing || state.ignoreNextSearchDamage) {
    return { hopeLost: 0, nazgulRecalled: false };
  }
  const inHaven = state.locations[search.locationId].hasHaven;
  let hopeLost = 0;
  let nazgulRecalled = false;

  for (const face of search.diceFaces) {
    if (face === 'weary') {
      hopeLost += 1;
    } else if (face === 'exposed') {
      if (!inHaven) hopeLost += 1;
    } else if (face === 'recall') {
      if (search.regionId !== 'mordor' && getNazgulCountInRegion(state, search.regionId) > 0) {
        nazgulRecalled = true;
      }
    }
  }
  return { hopeLost, nazgulRecalled };
}

export function createInitialGame(config: SetupConfig): FateGameState {
  const diff = DIFFICULTY_CONFIG[config.difficulty];
  const state: FateGameState = {
    seed: config.seed,
    rngCalls: 0,
    nextUid: 1,
    mode: config.mode,
    difficulty: config.difficulty,
    round: 1,
    phase: 'actions',
    status: 'playing',
    endReason: null,
    hope: diff.startingHope,
    maxHope: MAX_HOPE,
    threatStep: 0,
    eyeRegion: 'mordor',
    nazgulRegions: ['mordor', 'gondor', 'wilderland', 'eriador'],
    locations: {} as Record<LocationId, LocationState>,
    characters: {} as Record<CharacterId, CharacterState>,
    activeCharacterOrder: [],
    players: [],
    activePlayerIndex: 0,
    primaryCharacterId: null,
    secondaryCharacterId: null,
    primaryActionsLeft: 4,
    secondaryActionsLeft: 1,
    activeTurnCharacterId: null,
    lockedToSecondary: false,
    objectives: [],
    playerDeck: [],
    playerDiscard: [],
    shadowDeck: [],
    shadowDiscard: [],
    shadowCardsRemainingToDraw: 0,
    friendlySupply: INITIAL_FRIENDLY_SUPPLY,
    shadowSupply: INITIAL_SHADOW_SUPPLY,
    pendingPrompt: null,
    lastBattleReport: null,
    lastSearchReport: null,
    lastShadowEvent: null,
    ignoreNextSearchDamage: false,
    protectedRegionThisRound: null,
    log: [],
  };

  // Initialize locations
  for (const id of LOCATION_IDS) {
    const def = LOCATIONS[id];
    const faction: TroopFaction = def.havenFaction ?? (
      def.region === 'rohan' ? 'rohan' :
      def.region === 'gondor' ? 'gondor' :
      def.region === 'wilderland' ? 'elf' : 'gondor'
    );
    state.locations[id] = {
      id,
      friendlyTroops: 0,
      friendlyFaction: faction,
      shadowTroops: 0,
      hasHaven: Boolean(def.startsAsHaven),
      hasShadowStronghold: Boolean(def.startsAsShadowStronghold),
    };
  }

  // Starting Free Peoples garrisons
  const initialFriendly: Array<[LocationId, number]> = [
    ['rivendell', 2],
    ['lothlorien', 2],
    ['woodland-realm', 2],
    ['erebor', 2],
    ['helms-deep', 2],
    ['edoras', 2],
    ['minas-tirith', 3],
    ['osgiliath', 1],
    ['bree', 1],
  ];
  for (const [locId, count] of initialFriendly) {
    state.locations[locId].friendlyTroops = count;
    state.friendlySupply -= count;
  }

  // Starting Shadow forces
  const initialShadow: Array<[LocationId, number]> = [
    ['isengard', 2],
    ['fords-of-isen', 1],
    ['moria', 2],
    ['goblin-town', 2],
    ['dol-guldur', 2],
    ['minas-morgul', 2],
    ['black-gate', 2],
    ['barad-dur', 2],
    ['weathertop', 1],
  ];
  for (const [locId, count] of initialShadow) {
    state.locations[locId].shadowTroops = count;
    state.shadowSupply -= count;
  }

  // Initialize player seats & characters
  const seats = config.seats.map((s, idx) => {
    const seat: PlayerSeat = {
      index: idx,
      name: s.name,
      isAi: s.isAi,
      characterIds: [...s.characterIds],
      hand: [],
      tokens: {
        friendship: 1,
        valor: 1,
        cloak: 1,
        ring: idx === 0 ? 1 : 0,
      },
    };
    for (const cid of s.characterIds) {
      state.characters[cid] = {
        id: cid,
        location: CHARACTERS[cid].startLocation,
        ownerPlayerIndex: idx,
        abilityUsedThisTurn: false,
      };
      state.activeCharacterOrder.push(cid);
    }
    return seat;
  });
  state.players = seats;
  state.activeTurnCharacterId = seats[0]?.characterIds[0] ?? null;

  // Select Objectives: N random story objectives + mandatory Destroy the One Ring
  const pool = [...STORY_OBJECTIVE_POOL];
  shuffleInPlace(state, pool);
  const chosenStory = pool.slice(0, diff.storyObjectivesCount);
  state.objectives = [
    ...chosenStory.map((id) => ({ id, completed: false })),
    { id: 'destroy-the-ring', completed: false },
  ];

  // Build Player Deck, deal opening hands BEFORE inserting Skies Darken cards!
  const baseDeck = buildBasePlayerDeck(() => allocUid(state, 'pc'));
  shuffleInPlace(state, baseDeck);

  const openingHandSize = config.mode === 'solo' ? 5 : seats.length <= 2 ? 4 : 3;
  for (const seat of state.players) {
    for (let i = 0; i < openingHandSize; i += 1) {
      const card = baseDeck.pop();
      if (card) seat.hand.push(card);
    }
  }

  // Partition remaining deck into `skiesDarkenCount` piles, insert 1 Skies Darken in each, shuffle, stack
  const piles: PlayerCard[][] = Array.from({ length: diff.skiesDarkenCount }, () => []);
  baseDeck.forEach((c, idx) => {
    piles[idx % diff.skiesDarkenCount].push(c);
  });
  const stackedDeck: PlayerCard[] = [];
  for (let p = 0; p < piles.length; p += 1) {
    piles[p].push({
      uid: allocUid(state, 'skies'),
      kind: 'skies-darken',
      symbols: [],
      title: 'The Skies Darken',
      description: 'Threat escalates, Sauron’s Eye shifts, Shadow forces muster, and the Shadow discard reshuffles onto the deck!',
    });
    shuffleInPlace(state, piles[p]);
    stackedDeck.push(...piles[p]);
  }
  state.playerDeck = stackedDeck;

  // Build & shuffle Shadow Deck
  const sDeck: ShadowCard[] = SHADOW_CARD_TEMPLATES.map((tpl) => ({
    ...tpl,
    uid: allocUid(state, 'sc'),
  }));
  shuffleInPlace(state, sDeck);
  state.shadowDeck = sDeck;

  addLog(
    state,
    'info',
    `The Fellowship departs (${diff.label}, Hope ${state.hope}/${state.maxHope}). Complete ${diff.storyObjectivesCount} Story Objectives and Destroy the One Ring at Mount Doom!`
  );

  return state;
}

function advanceTurnToNextPlayer(state: FateGameState): void {
  if (state.status !== 'playing') return;

  // Reset per-turn character abilities
  for (const cid of state.activeCharacterOrder) {
    state.characters[cid].abilityUsedThisTurn = false;
  }

  const nextIdx = (state.activePlayerIndex + 1) % state.players.length;
  if (nextIdx === 0) {
    state.round += 1;
    state.protectedRegionThisRound = null;
  }

  state.activePlayerIndex = nextIdx;
  state.phase = 'actions';
  state.primaryCharacterId = null;
  state.secondaryCharacterId = null;
  state.primaryActionsLeft = 4;
  state.secondaryActionsLeft = 1;
  state.lockedToSecondary = false;
  state.activeTurnCharacterId = state.players[nextIdx].characterIds[0] ?? null;

  addLog(
    state,
    'info',
    `Round ${state.round} — ${state.players[nextIdx].name}'s turn (4 Primary + 1 Secondary action).`
  );
}

function resolveSkiesDarken(state: FateGameState): void {
  state.threatStep = Math.min(THREAT_TRACK.length - 1, state.threatStep + 1);
  const bottomCard = state.shadowDeck.pop();
  let subtitle = `Threat increased to ${getThreatRate(state)} Shadow cards/turn.`;

  if (bottomCard) {
    state.eyeRegion = bottomCard.region;
    const spawned = spawnShadowTroops(state, bottomCard.targetLocation, 2);
    // Move one Nazgûl to this region
    if (state.nazgulRegions.length > 0) {
      state.nazgulRegions[0] = bottomCard.region;
    }
    state.shadowDiscard.push(bottomCard);
    subtitle = `Sauron’s Eye turns to ${REGIONS[bottomCard.region].name}! +${spawned} Shadow troops at ${LOCATIONS[bottomCard.targetLocation].name} & Shadow discard reshuffled on top.`;

    // Check if Frodo & Sam are caught beneath the Eye!
    const frodoLoc = state.characters['frodo-sam']?.location;
    if (frodoLoc && LOCATIONS[frodoLoc].region === bottomCard.region) {
      if (state.ignoreNextSearchDamage) {
        state.ignoreNextSearchDamage = false;
        addLog(state, 'hope', 'Frodo & Sam were shielded from the Eye of Sauron by their Elven relic!');
      } else {
        adjustHope(state, -1, `Eye of Sauron swept over Frodo & Sam in ${REGIONS[bottomCard.region].name}`);
      }
    }
  }

  // Classic Pandemic escalation: shuffle Shadow discard and place ON TOP of Shadow deck
  if (state.shadowDiscard.length > 0) {
    shuffleInPlace(state, state.shadowDiscard);
    state.shadowDeck = [...state.shadowDiscard, ...state.shadowDeck];
    state.shadowDiscard = [];
  }

  addLog(state, 'shadow', `THE SKIES DARKEN! ${subtitle}`);
  state.lastShadowEvent = {
    id: allocUid(state, 'evt'),
    kind: 'skies-darken',
    title: 'The Skies Darken!',
    subtitle,
    locationId: bottomCard?.targetLocation,
    regionId: bottomCard?.region,
  };
}

function startShadowPhase(state: FateGameState): void {
  if (state.status !== 'playing') return;
  state.phase = 'shadow';
  state.shadowCardsRemainingToDraw = getThreatRate(state);
  addLog(
    state,
    'shadow',
    `Shadow Phase begins: draw ${state.shadowCardsRemainingToDraw} Shadow cards (Threat ${getThreatRate(state)}).`
  );
}

export function applyAction(prevState: FateGameState, action: FateAction): FateGameState {
  if (prevState.status !== 'playing') return prevState;
  const state = cloneState(prevState);

  if (action.type === 'DISMISS_CUTSCENE') {
    state.lastBattleReport = null;
    state.lastSearchReport = null;
    state.lastShadowEvent = null;
    return state;
  }

  // Pending Prompt handlers
  if (state.pendingPrompt) {
    const prompt = state.pendingPrompt;

    if (prompt.kind === 'battle-mitigate') {
      const battle = prompt.battle;
      const seat = state.players[battle.actorPlayerIndex];

      if (action.type === 'BATTLE_REROLL') {
        if (seat.tokens.ring <= 0) return prevState;
        if (action.dieIndex < 0 || action.dieIndex >= battle.diceFaces.length) return prevState;
        seat.tokens.ring -= 1;
        battle.rerollsSpent += 1;
        battle.diceFaces[action.dieIndex] =
          BATTLE_DIE_FACES[nextInt(state, BATTLE_DIE_FACES.length)];
        const preview = computeBattlePreview(state, battle);
        battle.shadowRemoved = preview.shadowRemoved;
        battle.friendlyRemoved = preview.friendlyRemoved;
        battle.nazgulPushed = preview.nazgulPushed;
        addLog(
          state,
          'combat',
          `${seat.name} spent 1 Ring token to reroll Battle Die #${action.dieIndex + 1} → ${battle.diceFaces[action.dieIndex].toUpperCase()}.`
        );
        return state;
      }

      if (action.type === 'BATTLE_SPEND_VALOR') {
        if (seat.tokens.valor <= 0) return prevState;
        const loc = state.locations[battle.locationId];
        if (battle.shadowRemoved >= loc.shadowTroops) return prevState;
        seat.tokens.valor -= 1;
        battle.valorBonusSpent += 1;
        const preview = computeBattlePreview(state, battle);
        battle.shadowRemoved = preview.shadowRemoved;
        battle.friendlyRemoved = preview.friendlyRemoved;
        battle.nazgulPushed = preview.nazgulPushed;
        addLog(state, 'combat', `${seat.name} spent 1 Valor token (+1 Shadow troop struck).`);
        return state;
      }

      if (action.type === 'BATTLE_CONFIRM') {
        const preview = computeBattlePreview(state, battle);
        const loc = state.locations[battle.locationId];
        loc.shadowTroops = Math.max(0, loc.shadowTroops - preview.shadowRemoved);
        state.shadowSupply += preview.shadowRemoved;
        loc.friendlyTroops = Math.max(0, loc.friendlyTroops - preview.friendlyRemoved);
        state.friendlySupply += preview.friendlyRemoved;

        if (preview.nazgulPushed) {
          const reg = LOCATIONS[battle.locationId].region;
          const nIdx = state.nazgulRegions.indexOf(reg);
          if (nIdx !== -1) state.nazgulRegions[nIdx] = 'mordor';
        }

        battle.shadowRemoved = preview.shadowRemoved;
        battle.friendlyRemoved = preview.friendlyRemoved;
        battle.nazgulPushed = preview.nazgulPushed;
        battle.resolved = true;
        battle.summary = `Removed ${preview.shadowRemoved} Shadow & lost ${preview.friendlyRemoved} Friendly at ${LOCATIONS[battle.locationId].name}${preview.nazgulPushed ? ' (Éowyn banished a Nazgûl!)' : ''}.`;

        addLog(state, 'combat', `Battle at ${LOCATIONS[battle.locationId].name}: ${battle.summary}`);
        state.lastBattleReport = { ...battle };
        state.pendingPrompt = null;
        checkHavenCapture(state, battle.locationId);
        return state;
      }
      return prevState;
    }

    if (prompt.kind === 'search-mitigate') {
      const search = prompt.search;
      const seat = state.players[search.actorPlayerIndex];
      const frodoChar = state.characters['frodo-sam'];

      if (action.type === 'SEARCH_REROLL') {
        if (action.dieIndex < 0 || action.dieIndex >= search.diceFaces.length) return prevState;
        if (action.useSamAid) {
          if (frodoChar.abilityUsedThisTurn) return prevState;
          frodoChar.abilityUsedThisTurn = true;
          search.samAidUsed = true;
        } else {
          if (seat.tokens.ring <= 0) return prevState;
          seat.tokens.ring -= 1;
          search.rerollsSpent += 1;
        }
        search.diceFaces[action.dieIndex] =
          SEARCH_DIE_FACES[nextInt(state, SEARCH_DIE_FACES.length)];
        const preview = computeSearchPreview(state, search);
        search.hopeLost = preview.hopeLost;
        search.nazgulRecalled = preview.nazgulRecalled;
        addLog(
          state,
          'action',
          `${action.useSamAid ? "Sam's Aid" : `${seat.name} (1 Ring token)`} rerolled Search Die #${action.dieIndex + 1} → ${search.diceFaces[action.dieIndex].toUpperCase()}.`
        );
        return state;
      }

      if (action.type === 'SEARCH_USE_RING') {
        if (search.usedOneRing || state.hope <= 1) return prevState;
        search.usedOneRing = true;
        search.hopeLost = 0;
        addLog(state, 'hope', 'Frodo Put on the One Ring! (-1 Hope, canceling all Search dice penalties.)');
        adjustHope(state, -1, 'Frodo Put on the One Ring');
        if (state.status !== 'playing') return state;
        return state;
      }

      if (action.type === 'SEARCH_CONFIRM') {
        const preview = computeSearchPreview(state, search);
        if (state.ignoreNextSearchDamage) {
          state.ignoreNextSearchDamage = false;
        }
        if (preview.nazgulRecalled) {
          const nIdx = state.nazgulRegions.indexOf(search.regionId);
          if (nIdx !== -1) {
            state.nazgulRegions[nIdx] = stepRegionToward(search.regionId, 'mordor');
          }
        }
        search.hopeLost = preview.hopeLost;
        search.nazgulRecalled = preview.nazgulRecalled;
        search.resolved = true;
        search.summary = search.usedOneRing
          ? `Frodo slipped away wearing the One Ring at ${LOCATIONS[search.locationId].name}.`
          : preview.hopeLost > 0
            ? `Search at ${LOCATIONS[search.locationId].name} cost ${preview.hopeLost} Hope.`
            : `Frodo & Sam slipped past unseen at ${LOCATIONS[search.locationId].name}!`;

        state.lastSearchReport = { ...search };
        state.pendingPrompt = null;
        if (preview.hopeLost > 0) {
          adjustHope(state, -preview.hopeLost, `Search roll at ${LOCATIONS[search.locationId].name}`);
        } else {
          addLog(state, 'action', search.summary);
        }
        return state;
      }
      return prevState;
    }

    if (prompt.kind === 'discard-to-limit') {
      if (action.type !== 'DISCARD_HAND_CARD') return prevState;
      if (action.playerIndex !== prompt.playerIndex) return prevState;
      const seat = state.players[action.playerIndex];
      const cIdx = seat.hand.findIndex((c) => c.uid === action.cardUid);
      if (cIdx === -1) return prevState;
      const [discarded] = seat.hand.splice(cIdx, 1);
      state.playerDiscard.push(discarded);
      addLog(state, 'info', `${seat.name} discarded ${discarded.title} to meet the 7-card hand limit.`);
      if (seat.hand.length <= HAND_LIMIT) {
        state.pendingPrompt = null;
        startShadowPhase(state);
      } else {
        prompt.mustDiscard = seat.hand.length - HAND_LIMIT;
      }
      return state;
    }

    if (prompt.kind === 'mirror-reorder') {
      if (action.type !== 'REORDER_SHADOW_TOP') return prevState;
      const topN = Math.min(3, state.shadowDeck.length);
      const topSlice = state.shadowDeck.slice(0, topN);
      const map = new Map(topSlice.map((c) => [c.uid, c]));
      if (action.orderedUids.length !== topN || !action.orderedUids.every((u) => map.has(u))) {
        return prevState;
      }
      const reordered = action.orderedUids.map((u) => map.get(u)!);
      state.shadowDeck = [...reordered, ...state.shadowDeck.slice(topN)];
      state.pendingPrompt = null;
      addLog(state, 'action', `Galadriel gazed into her Mirror and reordered the top ${topN} Shadow cards.`);
      return state;
    }

    return prevState;
  }

  // Free Event Card play (allowed during actions phase at 0 action cost!)
  if (action.type === 'PLAY_EVENT') {
    const seat = state.players[action.playerIndex];
    if (!seat) return prevState;
    const cIdx = seat.hand.findIndex((c) => c.uid === action.cardUid && c.kind === 'event');
    if (cIdx === -1) return prevState;
    const card = seat.hand[cIdx];
    const evId = card.eventId!;
    const activeCharId = state.activeTurnCharacterId ?? seat.characterIds[0];

    switch (evId) {
      case 'eagles-of-the-misty-mountains': {
        const dest = action.targetLocation;
        if (!dest || !state.locations[dest].hasHaven) return prevState;
        const charId = action.targetCharacterId ?? activeCharId;
        state.characters[charId].location = dest;
        addLog(state, 'action', `Event — Eagles of the Misty Mountains: ${CHARACTERS[charId].name} soared to ${LOCATIONS[dest].name}!`);
        break;
      }
      case 'anduril-reforged': {
        const target = action.targetLocation;
        if (!target || state.locations[target].shadowTroops <= 0) return prevState;
        const removed = Math.min(2, state.locations[target].shadowTroops);
        state.locations[target].shadowTroops -= removed;
        state.shadowSupply += removed;
        addLog(state, 'combat', `Event — Andúril Reforged: struck down ${removed} Shadow troop${removed === 1 ? '' : 's'} at ${LOCATIONS[target].name}!`);
        break;
      }
      case 'lembas-bread': {
        seat.tokens.cloak += 1;
        adjustHope(state, 2, 'Event — Lembas Waybread (+1 Cloak token)');
        break;
      }
      case 'lighting-the-beacons': {
        const dest = action.targetLocation;
        if (!dest || !state.locations[dest].hasHaven) return prevState;
        const placed = Math.min(2, state.friendlySupply);
        state.locations[dest].friendlyTroops += placed;
        state.friendlySupply -= placed;
        addLog(state, 'action', `Event — Lighting the Beacons: +${placed} Friendly troops mustered at ${LOCATIONS[dest].name}!`);
        break;
      }
      case 'phial-of-galadriel': {
        const nIdx = state.nazgulRegions.findIndex((r) => r !== 'mordor');
        if (nIdx !== -1) state.nazgulRegions[nIdx] = 'mordor';
        state.ignoreNextSearchDamage = true;
        addLog(state, 'hope', 'Event — Phial of Galadriel: banished a Nazgûl to Mordor & shielded the next Search roll!');
        break;
      }
      case 'horn-of-the-mark': {
        if (state.phase !== 'actions') return prevState;
        if (state.lockedToSecondary) {
          state.secondaryActionsLeft += 2;
        } else {
          state.primaryActionsLeft += 2;
        }
        addLog(state, 'action', `Event — Horn of the Mark: ${seat.name} gained +2 actions this turn!`);
        break;
      }
      case 'shadowfax-ride': {
        seat.tokens.friendship += 1;
        seat.tokens.ring += 1;
        addLog(state, 'action', `Event — Swift Ride of Shadowfax: ${seat.name} gained +1 Friendship & +1 Ring token!`);
        break;
      }
      case 'mithril-coat': {
        state.ignoreNextSearchDamage = true;
        adjustHope(state, 1, 'Event — Mithril Coat (next Search damage ignored)');
        break;
      }
    }

    seat.hand.splice(cIdx, 1);
    state.playerDiscard.push(card);
    return state;
  }

  // Phase: ACTIONS
  if (state.phase === 'actions') {
    const activeSeat = state.players[state.activePlayerIndex];

    if (action.type === 'SELECT_ACTIVE_CHARACTER') {
      if (!activeSeat.characterIds.includes(action.characterId)) return prevState;
      if (getCharacterRemainingActions(state, action.characterId) <= 0) return prevState;
      state.activeTurnCharacterId = action.characterId;
      return state;
    }

    if (action.type === 'END_ACTIONS') {
      state.phase = 'draw';
      return state;
    }

    if (action.type === 'TRAVEL') {
      const charState = state.characters[action.characterId];
      if (!charState || charState.ownerPlayerIndex !== state.activePlayerIndex) return prevState;
      const originId = charState.location;
      const originDef = LOCATIONS[originId];
      if (!originDef.connections.includes(action.destination)) return prevState;

      const maxCarry =
        action.characterId === 'aragorn' || action.characterId === 'eomer' ? 3 : 2;
      const carry = Math.max(
        0,
        Math.min(maxCarry, action.bringTroops, state.locations[originId].friendlyTroops)
      );

      if (!consumeCharacterAction(state, action.characterId)) return prevState;

      // Move character & troops
      charState.location = action.destination;
      if (carry > 0) {
        state.locations[originId].friendlyTroops -= carry;
        state.locations[action.destination].friendlyTroops += carry;
      }

      // Merry & Pippin free tag-along
      let tagAlongText = '';
      if (
        action.bringCompanionId === 'merry-pippin' &&
        action.characterId !== 'merry-pippin' &&
        state.characters['merry-pippin']?.location === originId
      ) {
        state.characters['merry-pippin'].location = action.destination;
        tagAlongText = ' (with Merry & Pippin tagging along)';
      }

      addLog(
        state,
        'action',
        `${CHARACTERS[action.characterId].name} traveled from ${LOCATIONS[originId].name} to ${LOCATIONS[action.destination].name}${carry > 0 ? ` leading ${carry} troop${carry === 1 ? '' : 's'}` : ''}${tagAlongText}.`
      );

      // If Frodo & Sam travel, resolve Search Roll if danger > 0!
      if (action.characterId === 'frodo-sam') {
        const cloaks = Math.min(activeSeat.tokens.cloak, Math.max(0, action.cloaksToSpend ?? 0));
        if (cloaks > 0) {
          activeSeat.tokens.cloak -= cloaks;
        }
        const diceCount = getFrodoSearchDiceCount(state, action.destination, cloaks);
        if (action.useOneRing && diceCount > 0 && state.hope > 1) {
          adjustHope(state, -1, `Frodo Put on the One Ring entering ${LOCATIONS[action.destination].name}`);
          return state;
        }
        if (diceCount > 0) {
          const faces: SearchDieFace[] = [];
          for (let i = 0; i < diceCount; i += 1) {
            faces.push(SEARCH_DIE_FACES[nextInt(state, SEARCH_DIE_FACES.length)]);
          }
          const report: SearchRollReport = {
            id: allocUid(state, 'search'),
            locationId: action.destination,
            regionId: LOCATIONS[action.destination].region,
            actorPlayerIndex: state.activePlayerIndex,
            diceCount,
            cloaksSpent: cloaks,
            usedOneRing: false,
            diceFaces: faces,
            rerollsSpent: 0,
            samAidUsed: false,
            hopeLost: 0,
            nazgulRecalled: false,
            resolved: false,
            summary: '',
          };
          const preview = computeSearchPreview(state, report);
          report.hopeLost = preview.hopeLost;
          report.nazgulRecalled = preview.nazgulRecalled;
          state.pendingPrompt = { kind: 'search-mitigate', search: report };
        }
      }

      return state;
    }

    if (action.type === 'PREPARE') {
      const charState = state.characters[action.characterId];
      if (!charState || charState.ownerPlayerIndex !== state.activePlayerIndex) return prevState;
      const loc = state.locations[charState.location];
      if (!loc.hasHaven) return prevState;
      if (!consumeCharacterAction(state, action.characterId)) return prevState;

      const gained: SymbolType[] = [];
      if (action.cardUid) {
        const cIdx = activeSeat.hand.findIndex(
          (c) => c.uid === action.cardUid && c.kind === 'region'
        );
        if (cIdx !== -1) {
          const [card] = activeSeat.hand.splice(cIdx, 1);
          state.playerDiscard.push(card);
          for (const s of card.symbols) {
            activeSeat.tokens[s] += 1;
            gained.push(s);
          }
          // Bonus token when matching current region!
          if (card.region === LOCATIONS[charState.location].region) {
            const bonusSym = card.symbols[0] ?? 'friendship';
            activeSeat.tokens[bonusSym] += 1;
            gained.push(bonusSym);
          }
        }
      } else {
        const chosen: SymbolType = action.chosenSymbol ?? 'cloak';
        activeSeat.tokens[chosen] += 1;
        gained.push(chosen);
      }

      // Passive character Prepare bonuses
      if (action.characterId === 'legolas') {
        activeSeat.tokens.cloak += 1;
        gained.push('cloak');
      }
      if (action.characterId === 'arwen' && loc.friendlyFaction === 'elf') {
        const extra = gained[0] ?? 'friendship';
        activeSeat.tokens[extra] += 1;
        gained.push(extra);
      }
      if (
        action.characterId === 'galadriel' &&
        (charState.location === 'lothlorien' || charState.location === 'rivendell')
      ) {
        activeSeat.tokens.ring += 1;
        gained.push('ring');
      }
      if (action.characterId === 'elrond' && charState.location === 'rivendell' && state.hope < 10) {
        adjustHope(state, 1, 'Elrond’s counsel at Rivendell');
      }

      addLog(
        state,
        'action',
        `${CHARACTERS[action.characterId].name} Prepared at ${LOCATIONS[charState.location].name} (+${gained.map((s) => SYMBOL_META[s].label).join(', ')}).`
      );
      return state;
    }

    if (action.type === 'MUSTER') {
      const charState = state.characters[action.characterId];
      if (!charState || charState.ownerPlayerIndex !== state.activePlayerIndex) return prevState;
      const loc = state.locations[charState.location];
      const outsideHaven = !loc.hasHaven;

      if (outsideHaven) {
        if (!action.spendValorToken || activeSeat.tokens.valor <= 0) return prevState;
      }
      if (state.friendlySupply <= 0) return prevState;
      if (!consumeCharacterAction(state, action.characterId)) return prevState;

      let amount = outsideHaven ? 1 : 2;
      if (outsideHaven) {
        activeSeat.tokens.valor -= 1;
      }
      if (action.characterId === 'gimli' && loc.friendlyFaction === 'dwarf') {
        amount += 1;
      }
      const placed = Math.min(amount, state.friendlySupply);
      loc.friendlyTroops += placed;
      state.friendlySupply -= placed;

      addLog(
        state,
        'action',
        `${CHARACTERS[action.characterId].name} Mustered ${placed} Friendly troop${placed === 1 ? '' : 's'} at ${LOCATIONS[charState.location].name}.`
      );
      return state;
    }

    if (action.type === 'ATTACK') {
      const charState = state.characters[action.characterId];
      if (!charState || charState.ownerPlayerIndex !== state.activePlayerIndex) return prevState;
      const loc = state.locations[charState.location];
      if (loc.friendlyTroops <= 0 || loc.shadowTroops <= 0) return prevState;
      const maxDice = Math.min(3, loc.friendlyTroops);
      const diceCount = Math.max(1, Math.min(maxDice, action.diceCount));
      if (!consumeCharacterAction(state, action.characterId)) return prevState;

      const faces: BattleDieFace[] = [];
      for (let i = 0; i < diceCount; i += 1) {
        faces.push(BATTLE_DIE_FACES[nextInt(state, BATTLE_DIE_FACES.length)]);
      }

      const reg = LOCATIONS[charState.location].region;
      const battle: BattleRollReport = {
        id: allocUid(state, 'battle'),
        locationId: charState.location,
        characterId: action.characterId,
        actorPlayerIndex: state.activePlayerIndex,
        diceCount,
        diceFaces: faces,
        rerollsSpent: 0,
        valorBonusSpent: 0,
        nazgulPresent: getNazgulCountInRegion(state, reg) > 0,
        inHaven: loc.hasHaven,
        friendlyBefore: loc.friendlyTroops,
        shadowBefore: loc.shadowTroops,
        shadowRemoved: 0,
        friendlyRemoved: 0,
        nazgulPushed: false,
        resolved: false,
        summary: '',
      };
      const preview = computeBattlePreview(state, battle);
      battle.shadowRemoved = preview.shadowRemoved;
      battle.friendlyRemoved = preview.friendlyRemoved;
      battle.nazgulPushed = preview.nazgulPushed;

      state.pendingPrompt = { kind: 'battle-mitigate', battle };
      return state;
    }

    if (action.type === 'CAPTURE') {
      const charState = state.characters[action.characterId];
      if (!charState || charState.ownerPlayerIndex !== state.activePlayerIndex) return prevState;
      const loc = state.locations[charState.location];
      if (!loc.hasShadowStronghold || loc.shadowTroops > 0) return prevState;
      if (loc.friendlyTroops <= 0 && activeSeat.tokens.valor <= 0) return prevState;
      if (!consumeCharacterAction(state, action.characterId)) return prevState;

      if (loc.friendlyTroops === 0) {
        activeSeat.tokens.valor -= 1;
      }
      loc.hasShadowStronghold = false;
      loc.hasHaven = true;
      const locName = LOCATIONS[charState.location].name;
      addLog(state, 'objective', `${CHARACTERS[action.characterId].name} Captured & liberated ${locName}! (+1 Hope)`);
      state.lastShadowEvent = {
        id: allocUid(state, 'evt'),
        kind: 'stronghold-captured',
        title: `${locName} Liberated!`,
        subtitle: `${CHARACTERS[action.characterId].name} cast down the Shadow Stronghold and restored a Haven (+1 Hope).`,
        locationId: charState.location,
        hopeDelta: 1,
      };
      adjustHope(state, 1, `${locName} liberated from Shadow`);
      return state;
    }

    if (action.type === 'SHARE_CARD') {
      if (action.fromPlayerIndex === action.toPlayerIndex) return prevState;
      if (
        action.fromPlayerIndex !== state.activePlayerIndex &&
        action.toPlayerIndex !== state.activePlayerIndex
      ) {
        return prevState;
      }
      const fromSeat = state.players[action.fromPlayerIndex];
      const toSeat = state.players[action.toPlayerIndex];
      if (!fromSeat || !toSeat) return prevState;

      // Verify characters share a location (or same Region if Gandalf is one of them)
      const activeChar = state.activeTurnCharacterId ?? activeSeat.characterIds[0];
      const activeLoc = state.characters[activeChar].location;
      const activeReg = LOCATIONS[activeLoc].region;
      const otherSeat = action.fromPlayerIndex === state.activePlayerIndex ? toSeat : fromSeat;
      const canShare = otherSeat.characterIds.some((cid) => {
        const loc = state.characters[cid].location;
        if (loc === activeLoc) return true;
        if (
          (activeChar === 'gandalf' || cid === 'gandalf') &&
          LOCATIONS[loc].region === activeReg
        ) {
          return true;
        }
        return false;
      });
      if (!canShare) return prevState;

      const cIdx = fromSeat.hand.findIndex((c) => c.uid === action.cardUid);
      if (cIdx === -1) return prevState;
      if (!consumeCharacterAction(state, activeChar)) return prevState;

      const [card] = fromSeat.hand.splice(cIdx, 1);
      toSeat.hand.push(card);
      addLog(state, 'action', `${fromSeat.name} shared ${card.title} with ${toSeat.name}.`);
      return state;
    }

    if (action.type === 'COMPLETE_OBJECTIVE') {
      const readiness = getObjectiveReadiness(state, action.characterId, action.objectiveId);
      if (!readiness.canComplete) return prevState;
      const charState = state.characters[action.characterId];
      if (charState.ownerPlayerIndex !== state.activePlayerIndex) return prevState;
      if (!consumeCharacterAction(state, action.characterId)) return prevState;

      const def = OBJECTIVES[action.objectiveId];
      if (!spendSymbols(state, activeSeat, def.requiredSymbols)) return prevState;

      const prog = state.objectives.find((o) => o.id === action.objectiveId)!;
      prog.completed = true;
      prog.completedRound = state.round;
      if (def.tokenReward) {
        activeSeat.tokens[def.tokenReward] += 1;
      }

      addLog(
        state,
        'objective',
        `OBJECTIVE COMPLETED — ${def.title} by ${CHARACTERS[action.characterId].name}! (+${def.hopeReward} Hope${def.tokenReward ? `, +1 ${SYMBOL_META[def.tokenReward].label}` : ''})`
      );
      adjustHope(state, def.hopeReward, `Completed ${def.title}`);

      state.lastShadowEvent = {
        id: allocUid(state, 'evt'),
        kind: 'objective-complete',
        title: `Objective Complete: ${def.title}`,
        subtitle: def.flavor,
        locationId: def.location,
        hopeDelta: def.hopeReward,
      };

      if (def.isFinal) {
        state.status = 'won';
        state.phase = 'game-over';
        state.pendingPrompt = null;
        state.endReason = 'The One Ring is unmade in the fires of Mount Doom! Barad-dûr crumbles and Middle-earth is saved!';
        addLog(state, 'objective', `VICTORY! ${state.endReason}`);
      }
      return state;
    }

    if (action.type === 'USE_CHARACTER_ABILITY') {
      const charState = state.characters[action.characterId];
      if (!charState || charState.ownerPlayerIndex !== state.activePlayerIndex) return prevState;
      if (charState.abilityUsedThisTurn) return prevState;
      const loc = state.locations[charState.location];

      switch (action.characterId) {
        case 'frodo-sam': {
          if (!loc.hasHaven) return prevState;
          activeSeat.tokens.cloak += 1;
          charState.abilityUsedThisTurn = true;
          addLog(state, 'action', "Sam's Aid: prepared 1 extra Cloak token at the Haven.");
          return state;
        }
        case 'gandalf': {
          const dest = action.targetLocation;
          if (!dest || !state.locations[dest].hasHaven || dest === charState.location) return prevState;
          charState.location = dest;
          charState.abilityUsedThisTurn = true;
          addLog(state, 'action', `Gandalf rode Shadowfax directly to ${LOCATIONS[dest].name}!`);
          return state;
        }
        case 'aragorn': {
          if (loc.shadowTroops <= 0) return prevState;
          loc.shadowTroops -= 1;
          state.shadowSupply += 1;
          charState.abilityUsedThisTurn = true;
          addLog(state, 'combat', `Aragorn’s Andúril Strike felled 1 Shadow troop at ${LOCATIONS[charState.location].name}!`);
          return state;
        }
        case 'legolas': {
          const target = action.targetLocation ?? charState.location;
          const allowed =
            target === charState.location ||
            LOCATIONS[charState.location].connections.includes(target);
          if (!allowed || state.locations[target].shadowTroops <= 0) return prevState;
          state.locations[target].shadowTroops -= 1;
          state.shadowSupply += 1;
          charState.abilityUsedThisTurn = true;
          addLog(state, 'combat', `Legolas loosed an Elven arrow into ${LOCATIONS[target].name}, removing 1 Shadow troop!`);
          return state;
        }
        case 'gimli': {
          const placed = Math.min(2, state.friendlySupply);
          if (placed <= 0) return prevState;
          loc.friendlyTroops += placed;
          state.friendlySupply -= placed;
          charState.abilityUsedThisTurn = true;
          addLog(state, 'action', `Gimli rallied ${placed} Dwarven troops at ${LOCATIONS[charState.location].name}!`);
          return state;
        }
        case 'boromir': {
          const placed = Math.min(2, state.friendlySupply);
          loc.friendlyTroops += placed;
          state.friendlySupply -= placed;
          activeSeat.tokens.valor += 1;
          charState.abilityUsedThisTurn = true;
          addLog(state, 'action', `Boromir blew the Horn of Gondor (+${placed} troops, +1 Valor token)!`);
          return state;
        }
        case 'merry-pippin': {
          const frodoReg = LOCATIONS[state.characters['frodo-sam'].location].region;
          const mpReg = LOCATIONS[charState.location].region;
          const nIdx = state.nazgulRegions.indexOf(frodoReg);
          if (nIdx !== -1 && frodoReg !== mpReg) {
            state.nazgulRegions[nIdx] = mpReg;
          }
          activeSeat.tokens.friendship += 1;
          charState.abilityUsedThisTurn = true;
          addLog(state, 'action', `Merry & Pippin created a decoy in ${REGIONS[mpReg].name} (+1 Friendship token)!`);
          return state;
        }
        case 'arwen': {
          activeSeat.tokens.friendship += 1;
          charState.abilityUsedThisTurn = true;
          adjustHope(state, 1, 'Arwen’s Grace of the Eldar (+1 Friendship token)');
          return state;
        }
        case 'faramir': {
          if (loc.shadowTroops <= 0) return prevState;
          loc.shadowTroops -= 1;
          state.shadowSupply += 1;
          activeSeat.tokens.cloak += 1;
          charState.abilityUsedThisTurn = true;
          addLog(state, 'combat', `Faramir’s Ithilien Ambush eliminated 1 Shadow troop & gained +1 Cloak token!`);
          return state;
        }
        case 'galadriel': {
          if (state.shadowDeck.length === 0) return prevState;
          charState.abilityUsedThisTurn = true;
          const topUids = state.shadowDeck.slice(0, 3).map((c) => c.uid);
          state.pendingPrompt = {
            kind: 'mirror-reorder',
            playerIndex: state.activePlayerIndex,
            cardUids: topUids,
          };
          return state;
        }
        case 'eomer': {
          const dest = action.targetLocation;
          if (!dest || !LOCATIONS[charState.location].connections.includes(dest)) return prevState;
          const carry = Math.min(3, loc.friendlyTroops);
          loc.friendlyTroops -= carry;
          state.locations[dest].friendlyTroops += carry;
          charState.location = dest;
          if (state.locations[dest].shadowTroops > 0) {
            state.locations[dest].shadowTroops -= 1;
            state.shadowSupply += 1;
          }
          charState.abilityUsedThisTurn = true;
          addLog(state, 'combat', `Éomer led a Ride of the Rohirrim into ${LOCATIONS[dest].name} (${carry} troops, -1 Shadow)!`);
          return state;
        }
        case 'eowyn': {
          const reg = LOCATIONS[charState.location].region;
          const nIdx = state.nazgulRegions.indexOf(reg);
          if (nIdx !== -1 && reg !== 'mordor') {
            state.nazgulRegions[nIdx] = 'mordor';
          }
          activeSeat.tokens.valor += 1;
          charState.abilityUsedThisTurn = true;
          addLog(state, 'combat', `Éowyn defied the Shadow in ${REGIONS[reg].name} (+1 Valor token${nIdx !== -1 ? ', Nazgûl banished!' : ''})!`);
          return state;
        }
        case 'elrond': {
          const rIdx = [...state.playerDiscard].reverse().findIndex((c) => c.kind === 'region');
          if (rIdx === -1) return prevState;
          const actualIdx = state.playerDiscard.length - 1 - rIdx;
          const [recovered] = state.playerDiscard.splice(actualIdx, 1);
          activeSeat.hand.push(recovered);
          charState.abilityUsedThisTurn = true;
          addLog(state, 'action', `Elrond’s Council Lore recovered ${recovered.title} from the discard pile!`);
          return state;
        }
      }
    }

    return prevState;
  }

  // Phase: DRAW 2 PLAYER CARDS
  if (state.phase === 'draw') {
    if (action.type !== 'DRAW_PLAYER_CARDS') return prevState;
    const seat = state.players[state.activePlayerIndex];

    for (let i = 0; i < 2; i += 1) {
      if (state.status !== 'playing') return state;
      const drawn = state.playerDeck.shift();
      if (!drawn) {
        state.status = 'lost';
        state.phase = 'game-over';
        state.endReason = 'Time ran out — the Player Deck was exhausted before the Ring could be destroyed.';
        addLog(state, 'shadow', `DEFEAT: ${state.endReason}`);
        return state;
      }

      if (drawn.kind === 'skies-darken') {
        state.playerDiscard.push(drawn);
        resolveSkiesDarken(state);
      } else {
        seat.hand.push(drawn);
        addLog(state, 'info', `${seat.name} drew ${drawn.title}.`);
      }
    }

    if (state.status !== 'playing') return state;

    if (seat.hand.length > HAND_LIMIT) {
      state.pendingPrompt = {
        kind: 'discard-to-limit',
        playerIndex: state.activePlayerIndex,
        mustDiscard: seat.hand.length - HAND_LIMIT,
      };
      return state;
    }

    startShadowPhase(state);
    return state;
  }

  // Phase: SHADOW PHASE (Draw N Shadow Cards)
  if (state.phase === 'shadow') {
    if (action.type !== 'DRAW_NEXT_SHADOW_CARD') return prevState;
    if (state.shadowCardsRemainingToDraw <= 0) {
      advanceTurnToNextPlayer(state);
      return state;
    }

    if (state.shadowDeck.length === 0) {
      if (state.shadowDiscard.length > 0) {
        state.shadowDeck = [...state.shadowDiscard];
        state.shadowDiscard = [];
        shuffleInPlace(state, state.shadowDeck);
      } else {
        state.shadowCardsRemainingToDraw = 0;
        advanceTurnToNextPlayer(state);
        return state;
      }
    }

    // Authentic Dual-Banner Mechanic: the card back NOW on top of the deck determines Top (march) vs Bottom (hunt)
    const activeBanner = getNextShadowBanner(state);
    const drawn = state.shadowDeck.shift()!;
    state.shadowDiscard.push(drawn);
    state.shadowCardsRemainingToDraw -= 1;

    let summary = '';
    if (activeBanner === 'march') {
      summary = advanceShadowAlongBattleLine(state, drawn.targetLocation, drawn.marchCount);
      if (drawn.eyeMovesHere) {
        state.eyeRegion = drawn.region;
      }
    } else {
      const spawned = spawnShadowTroops(state, drawn.targetLocation, drawn.spawnCount);
      const nazgulText = drawn.moveNazgul ? ` ${advanceNearestNazgulTowardFrodo(state)}` : '';
      if (drawn.eyeMovesHere) {
        state.eyeRegion = drawn.region;
      }
      summary = `Shadow mustered +${spawned} troop${spawned === 1 ? '' : 's'} at ${LOCATIONS[drawn.targetLocation].name}.${nazgulText}`;
    }

    addLog(
      state,
      'shadow',
      `Shadow Card [${activeBanner === 'march' ? 'CRIMSON MARCH' : 'OBSIDIAN HUNT'}] — ${drawn.title}: ${summary}`
    );

    if (state.lastShadowEvent?.kind !== 'haven-fallen') {
      state.lastShadowEvent = {
        id: allocUid(state, 'evt'),
        kind: 'shadow-card',
        title: drawn.title,
        subtitle: summary,
        locationId: drawn.targetLocation,
        regionId: drawn.region,
        banner: activeBanner,
      };
    }

    if (state.status === 'playing' && state.shadowCardsRemainingToDraw <= 0) {
      advanceTurnToNextPlayer(state);
    }
    return state;
  }

  return prevState;
}
