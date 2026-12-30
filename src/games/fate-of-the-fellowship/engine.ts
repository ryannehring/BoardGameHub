import { createSeededRng } from '../../hub/random';
import { note } from './story';
import { andList, countOf, dice, enemies, heroInText, newsInText, placeInText, regionInText, symbolsInText, troops } from './tell';
import {
  BATTLE_DIE_FACES,
  buildBasePlayerDeck,
  CHARACTERS,
  DIFFICULTY_CONFIG,
  HAND_LIMIT,
  INITIAL_FRIENDLY_SUPPLY,
  INITIAL_SHADOW_SUPPLY,
  LOCATION_IDS,
  LOCATIONS,
  MAX_HOPE,
  OBJECTIVES,
  REGION_ORDER,
  SEARCH_DIE_FACES,
  SHADOW_CARD_TEMPLATES,
  STORY_OBJECTIVE_POOL,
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
  StoryNews,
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

/** Everybody reads their own seat as "you". */
const person = (seat: number): string => `{${seat}}`;

function addLog(state: FateGameState, tone: LogEntry['tone'], text: string, at?: LocationId): void {
  state.log.unshift({
    id: allocUid(state, 'log'),
    round: state.round,
    tone,
    text: text.charAt(0).toUpperCase() + text.slice(1),
    seat: state.activePlayerIndex,
    ...(at && { at }),
  });
  if (state.log.length > 160) {
    state.log.length = 160;
  }
}

/** Somebody went or came back. That is not part of anybody's turn. */
function logPerson(state: FateGameState, text: string): void {
  addLog(state, 'info', text);
  delete state.log[0].seat;
}

/** Hope cannot rise above its limit. */
const hopeWon = (state: FateGameState, n: number): number => Math.min(n, state.maxHope - state.hope);

/** Hope after the last thing that was written down. `why` ends the sentence "Hope is gone: …". Returns the real change. */
function adjustHope(state: FateGameState, delta: number, why: string): number {
  if (delta === 0 || state.status !== 'playing') return 0;
  const before = state.hope;
  state.hope = Math.max(0, Math.min(state.maxHope, state.hope + delta));
  if (state.hope !== before) state.log[0].hope = state.hope;
  if (state.hope <= 0) {
    state.status = 'lost';
    state.phase = 'game-over';
    state.pendingPrompt = null;
    state.endReason = `Hope is gone: ${why}.`;
    addLog(state, 'shadow', state.endReason);
  }
  return state.hope - before;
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

  if (!state.primaryCharacterId || characterId === state.primaryCharacterId) {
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
    state.primaryActionsLeft -= 1;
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

const PAY_ORDER: readonly SymbolType[] = ['friendship', 'valor', 'cloak', 'ring'];

/** What the tokens of this seat leave to be paid, one entry for each symbol. */
function openSymbols(seat: PlayerSeat, required: Partial<Record<SymbolType, number>>): SymbolType[] {
  return PAY_ORDER.flatMap((sym) => Array<SymbolType>(Math.max(0, (required[sym] ?? 0) - seat.tokens[sym])).fill(sym));
}

/**
 * The places in the hand of the cards that pay what the tokens do not, or null if they cannot. A card pays one
 * symbol, or two of a kind if it shows the same one twice. Of all the ways to pay it takes the one with the
 * fewest cards, and then the one that gives away the fewest symbols.
 */
export function findPayment(seat: PlayerSeat, required: Partial<Record<SymbolType, number>>): number[] | null {
  const needs = openSymbols(seat, required);
  let best: number[] | null = null;
  let bestSymbols = Infinity;
  const pay = (at: number, used: number[], symbols: number) => {
    if (at >= needs.length) {
      if (!best || used.length < best.length || (used.length === best.length && symbols < bestSymbols)) {
        best = [...used];
        bestSymbols = symbols;
      }
      return;
    }
    if (best && used.length >= best.length) return;
    seat.hand.forEach((card, i) => {
      if (card.kind !== 'region' || used.includes(i)) return;
      const shown = card.symbols.filter((sym) => sym === needs[at]).length;
      if (shown) pay(at + (shown > 1 && needs[at + 1] === needs[at] ? 2 : 1), [...used, i], symbols + card.symbols.length);
    });
  };
  pay(0, [], 0);
  return best;
}

export const canPaySymbols = (seat: PlayerSeat, required: Partial<Record<SymbolType, number>>): boolean =>
  findPayment(seat, required) !== null;

function spendSymbols(state: FateGameState, seat: PlayerSeat, required: Partial<Record<SymbolType, number>>): void {
  const cards = findPayment(seat, required) ?? [];
  for (const sym of PAY_ORDER) seat.tokens[sym] -= Math.min(seat.tokens[sym], required[sym] ?? 0);
  state.playerDiscard.push(...cards.map((i) => seat.hand[i]));
  seat.hand = seat.hand.filter((_, i) => !cards.includes(i));
}

export function getObjectiveReadiness(
  state: FateGameState,
  characterId: CharacterId,
  objectiveId: ObjectiveId
): { canComplete: boolean; reason?: string } {
  const prog = state.objectives.find((o) => o.id === objectiveId);
  if (!prog) return { canComplete: false, reason: 'Not a quest of this match' };
  if (prog.completed) return { canComplete: false, reason: 'Done' };

  const def = OBJECTIVES[objectiveId];
  const charState = state.characters[characterId];
  if (!charState) return { canComplete: false, reason: 'This hero is not here' };
  const seat = state.players[charState.ownerPlayerIndex];

  if (def.isFinal) {
    const unfinishedOthers = state.objectives.filter((o) => !OBJECTIVES[o.id].isFinal && !o.completed);
    if (unfinishedOthers.length > 0) {
      return {
        canComplete: false,
        reason: unfinishedOthers.length === 1 ? '1 more quest first' : `${unfinishedOthers.length} more quests first`,
      };
    }
  }

  if (def.requiresRingBearer && characterId !== 'frodo-sam') {
    return { canComplete: false, reason: 'Only Frodo and Sam can do this' };
  }

  if (charState.location !== def.location) {
    return { canComplete: false, reason: `Go to ${placeInText(def.location)} first` };
  }

  const loc = state.locations[def.location];
  if (def.requiresNoShadowAtLocation && loc.shadowTroops > 0) {
    return { canComplete: false, reason: `Beat the ${enemies(loc.shadowTroops)} there first` };
  }

  if (def.requiresMinFriendlyTroops && loc.friendlyTroops < def.requiresMinFriendlyTroops) {
    return {
      canComplete: false,
      reason: `Needs ${def.requiresMinFriendlyTroops} of our troops there, ${loc.friendlyTroops} now`,
    };
  }

  if (!canPaySymbols(seat, def.requiredSymbols)) {
    return { canComplete: false, reason: `Costs ${symbolsInText(def.requiredSymbols)}` };
  }

  if (getCharacterRemainingActions(state, characterId) <= 0) {
    return { canComplete: false, reason: 'No action left' };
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

/** A Haven with enemies and none of our troops falls. */
function fallIfUndefended(state: FateGameState, locationId: LocationId): void {
  const loc = state.locations[locationId];
  if (state.status !== 'playing' || !loc.hasHaven || loc.shadowTroops === 0 || loc.friendlyTroops > 0) return;
  loc.hasHaven = false;
  loc.hasShadowStronghold = true;
  state.fallen = [...(state.fallen ?? []), locationId];
  const news: StoryNews = { kind: 'fallen', place: locationId };
  addLog(state, 'shadow', newsInText(news), locationId);
  // The defeat is the last thing that is written down, but the map shows it with this event.
  const why = `${placeInText(locationId)} fell to the enemy`;
  adjustHope(state, -2, why);
  note(state, news);
}

/** Returns how many came, and the Hope it cost when no piece was left for the next one. */
function spawnShadowTroops(state: FateGameState, locationId: LocationId, count: number): { came: number; hopeLost: number } {
  const came = Math.min(count, state.shadowSupply);
  state.shadowSupply -= came;
  state.locations[locationId].shadowTroops += came;
  return { came, hopeLost: came < count ? 1 : 0 };
}

interface Advance { to: LocationId; count: number; lost: number; hopeLost: number }

function advanceShadowAlongBattleLine(state: FateGameState, fromId: LocationId, marchCount: number): Advance {
  const loc = state.locations[fromId];
  const nextId = LOCATIONS[fromId].battleLineNext;

  // Nobody is there who could march, or there is no way on: new enemies come instead.
  if (loc.shadowTroops === 0 || !nextId) {
    const { came, hopeLost } = spawnShadowTroops(state, fromId, loc.shadowTroops === 0 ? Math.max(1, marchCount) : 1);
    return { to: fromId, count: came, lost: 0, hopeLost };
  }

  const count = Math.min(loc.shadowTroops, Math.max(1, marchCount));
  loc.shadowTroops -= count;
  const dest = state.locations[nextId];
  // They clash one for one with our troops there.
  const lost = Math.min(dest.friendlyTroops, count);
  dest.friendlyTroops -= lost;
  state.friendlySupply += lost;
  state.shadowSupply += lost;
  dest.shadowTroops += count - lost;
  return { to: nextId, count, lost, hopeLost: 0 };
}

function advanceNearestNazgulTowardFrodo(state: FateGameState): { from: RegionId; to: RegionId } | undefined {
  const frodoRegion = LOCATIONS[state.characters['frodo-sam']?.location ?? 'the-shire'].region;
  if (state.nazgulRegions.length === 0) return undefined;

  let bestIdx = 0;
  let bestDist = Infinity;
  state.nazgulRegions.forEach((region, i) => {
    const d = getRegionDistance(region, frodoRegion);
    if (d > 0 && d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  });
  const from = state.nazgulRegions[bestIdx];
  const to = stepRegionToward(from, frodoRegion);
  state.nazgulRegions[bestIdx] = to;
  return { from, to };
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

/** The One Ring, the Mithril Coat or the Phial: whatever the dice say, nothing happens. */
export const isSearchHarmless = (state: FateGameState, search: SearchRollReport): boolean =>
  search.usedOneRing || state.ignoreNextSearchDamage;

function computeSearchPreview(
  state: FateGameState,
  search: SearchRollReport
): { hopeLost: number; nazgulRecalled: boolean } {
  if (isSearchHarmless(state, search)) {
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
    ignoreNextSearchDamage: false,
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

  logPerson(state, `${diff.storyObjectivesCount} quests to do, then the Ring must go to Mount Doom.`);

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
  }

  state.activePlayerIndex = nextIdx;
  state.phase = 'actions';
  state.primaryCharacterId = null;
  state.secondaryCharacterId = null;
  state.primaryActionsLeft = 4;
  state.secondaryActionsLeft = 1;
  state.lockedToSecondary = false;
  state.activeTurnCharacterId = state.players[nextIdx].characterIds[0] ?? null;
}

function shuffleShadowDiscardIn(state: FateGameState): void {
  state.shadowDeck = [...shuffleInPlace(state, state.shadowDiscard), ...state.shadowDeck];
  state.shadowDiscard = [];
}

function resolveSkiesDarken(state: FateGameState): void {
  const cardsBefore = getThreatRate(state);
  state.threatStep = Math.min(THREAT_TRACK.length - 1, state.threatStep + 1);
  const cards = getThreatRate(state);

  if (state.shadowDeck.length === 0) shuffleShadowDiscardIn(state);
  const { region, targetLocation: place } = state.shadowDeck[state.shadowDeck.length - 1];
  state.shadowDiscard.push(state.shadowDeck.pop()!);

  state.eyeRegion = region;
  const { came, hopeLost } = spawnShadowTroops(state, place, 2);
  if (state.nazgulRegions.length > 0) state.nazgulRegions[0] = region;

  const frodoAt = state.characters['frodo-sam']?.location;
  const found = Boolean(frodoAt) && LOCATIONS[frodoAt!].region === region;
  const shielded = found && state.ignoreNextSearchDamage;
  if (shielded) state.ignoreNextSearchDamage = false;

  // As in Pandemic: what came up before comes up again.
  shuffleShadowDiscardIn(state);

  const news: StoryNews = {
    kind: 'darken', region, place, count: came, found, ...(shielded && { shielded }),
    hopeLost: hopeLost + (found && !shielded ? 1 : 0), cards, more: cards > cardsBefore,
  };
  addLog(state, 'shadow', `The Skies Darken: ${newsInText(news)}`, place);
  adjustHope(state, -news.hopeLost, found && !shielded ? `the Eye found Frodo and Sam in ${regionInText(region)}` : 'there were too many enemies');
  note(state, news);
  fallIfUndefended(state, place);
}

function startShadowPhase(state: FateGameState): void {
  if (state.status !== 'playing') return;
  state.phase = 'shadow';
  state.shadowCardsRemainingToDraw = getThreatRate(state);
}

/** The seat that has to do something now: whoever a question is for, or else whoever is on turn. */
export function getActingSeat(state: FateGameState): number {
  const prompt = state.pendingPrompt;
  if (prompt?.kind === 'battle-mitigate') return prompt.battle.actorPlayerIndex;
  if (prompt?.kind === 'search-mitigate') return prompt.search.actorPlayerIndex;
  return prompt ? prompt.playerIndex : state.activePlayerIndex;
}

/** Whether this hero of the person on turn is close enough to one of the other seat's heroes to hand over a card. */
export function canShareWith(state: FateGameState, characterId: CharacterId, otherSeat: number): boolean {
  const here = state.characters[characterId].location;
  return state.players[otherSeat].characterIds.some((cid) => {
    const there = state.characters[cid].location;
    return there === here
      || ((characterId === 'gandalf' || cid === 'gandalf') && LOCATIONS[there].region === LOCATIONS[here].region);
  });
}

export function applyAction(prevState: FateGameState, action: FateAction): FateGameState {
  if (prevState.status !== 'playing') return prevState;
  const state = cloneState(prevState);

  // Somebody goes or comes back. That may happen at any time, also while a question is open.
  if (action.type === 'STAND_IN') {
    const seat = state.players[action.seat];
    if (!seat || (action.on ? seat.isAi : !seat.standIn)) return prevState;
    seat.isAi = action.on;
    if (action.on) seat.standIn = true;
    else delete seat.standIn;
    logPerson(state, action.on ? `The computer plays for ${person(action.seat)} now.` : `${person(action.seat)} came back.`);
    return state;
  }
  if (action.type === 'TAKE_OVER') {
    const seat = state.players[action.seat];
    const name = action.name.trim();
    if (!seat?.isAi || seat.standIn || !name) return prevState;
    const before = seat.name;
    const taken = state.players.filter((p) => p !== seat).map((p) => p.name);
    let nth = 1;
    while (taken.includes(nth > 1 ? `${name} ${nth}` : name)) nth += 1;
    seat.name = nth > 1 ? `${name} ${nth}` : name;
    seat.isAi = false;
    logPerson(state, `${person(action.seat)} took over from ${before}.`);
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
        battle.rolls = battle.diceFaces.map((_, i) => (battle.rolls?.[i] ?? 0) + (i === action.dieIndex ? 1 : 0));
        battle.diceFaces[action.dieIndex] =
          BATTLE_DIE_FACES[nextInt(state, BATTLE_DIE_FACES.length)];
        const preview = computeBattlePreview(state, battle);
        battle.shadowRemoved = preview.shadowRemoved;
        battle.friendlyRemoved = preview.friendlyRemoved;
        battle.nazgulPushed = preview.nazgulPushed;
        addLog(state, 'combat', `${person(seat.index)} paid 1 Ring to roll a die again.`, battle.locationId);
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
        addLog(state, 'combat', `${person(seat.index)} paid 1 Valor for one more hit.`, battle.locationId);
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
        state.pendingPrompt = null;
        const news: StoryNews = { kind: 'battle', battle };
        addLog(state, 'combat', newsInText(news), battle.locationId);
        note(state, news);
        fallIfUndefended(state, battle.locationId);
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
        // Nothing can happen any more, so a new roll would only waste a Ring.
        if (isSearchHarmless(state, search)) return prevState;
        if (action.useSamAid) {
          if (frodoChar.abilityUsedThisTurn) return prevState;
          frodoChar.abilityUsedThisTurn = true;
          search.samAidUsed = true;
        } else {
          if (seat.tokens.ring <= 0) return prevState;
          seat.tokens.ring -= 1;
          search.rerollsSpent += 1;
        }
        search.rolls = search.diceFaces.map((_, i) => (search.rolls?.[i] ?? 0) + (i === action.dieIndex ? 1 : 0));
        search.diceFaces[action.dieIndex] =
          SEARCH_DIE_FACES[nextInt(state, SEARCH_DIE_FACES.length)];
        const preview = computeSearchPreview(state, search);
        search.hopeLost = preview.hopeLost;
        search.nazgulRecalled = preview.nazgulRecalled;
        addLog(
          state, 'action',
          action.useSamAid ? 'Sam helped: a die was rolled again.' : `${person(seat.index)} paid 1 Ring to roll a die again.`,
          search.locationId
        );
        return state;
      }

      if (action.type === 'SEARCH_USE_RING') {
        if (search.usedOneRing || state.hope <= 1) return prevState;
        search.usedOneRing = true;
        search.hopeLost = 0;
        search.nazgulRecalled = false;
        addLog(state, 'hope', 'Frodo put on the Ring: 1 Hope lost, but no die can hurt him.', search.locationId);
        adjustHope(state, -1, 'Frodo put on the Ring');
        return state;
      }

      if (action.type === 'SEARCH_CONFIRM') {
        const preview = computeSearchPreview(state, search);
        if (state.ignoreNextSearchDamage) {
          state.ignoreNextSearchDamage = false;
          search.shielded = true;
        }
        if (preview.nazgulRecalled) {
          const nIdx = state.nazgulRegions.indexOf(search.regionId);
          if (nIdx !== -1) {
            state.nazgulRegions[nIdx] = stepRegionToward(search.regionId, 'mordor');
          }
        }
        search.hopeLost = preview.hopeLost;
        search.nazgulRecalled = preview.nazgulRecalled;
        state.pendingPrompt = null;
        const news: StoryNews = { kind: 'search', search };
        addLog(state, preview.hopeLost > 0 ? 'hope' : 'action', newsInText(news), search.locationId);
        adjustHope(state, -preview.hopeLost, `the Eye found Frodo and Sam at ${placeInText(search.locationId)}`);
        note(state, news);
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
      addLog(state, 'info', `${person(seat.index)} put away ${discarded.title}.`);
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
      addLog(state, 'action', `Galadriel looked into her Mirror and sorted the next ${topN} Shadow cards.`);
      return state;
    }

    return prevState;
  }

  // Free Event Card play (allowed during actions phase at 0 action cost!)
  if (action.type === 'PLAY_EVENT') {
    if (action.playerIndex !== state.activePlayerIndex) return prevState;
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
        addLog(state, 'action', `The Eagles carried ${heroInText(charId)} to ${placeInText(dest)}.`, dest);
        break;
      }
      case 'anduril-reforged': {
        const target = action.targetLocation;
        if (!target || state.locations[target].shadowTroops <= 0) return prevState;
        const removed = Math.min(2, state.locations[target].shadowTroops);
        state.locations[target].shadowTroops -= removed;
        state.shadowSupply += removed;
        addLog(state, 'combat', `Andúril struck down ${enemies(removed)} at ${placeInText(target)}.`, target);
        break;
      }
      case 'lembas-bread': {
        seat.tokens.cloak += 1;
        addLog(state, 'hope', `Lembas gave ${andList([...(hopeWon(state, 2) ? [`${hopeWon(state, 2)} Hope`] : []), '1 Cloak'])}.`);
        adjustHope(state, 2, '');
        break;
      }
      case 'lighting-the-beacons': {
        const dest = action.targetLocation;
        if (!dest || !state.locations[dest].hasHaven) return prevState;
        const placed = Math.min(2, state.friendlySupply);
        state.locations[dest].friendlyTroops += placed;
        state.friendlySupply -= placed;
        addLog(state, 'action', `The beacons called ${troops(placed)} to ${placeInText(dest)}.`, dest);
        break;
      }
      case 'phial-of-galadriel': {
        const nIdx = state.nazgulRegions.findIndex((r) => r !== 'mordor');
        if (nIdx !== -1) state.nazgulRegions[nIdx] = 'mordor';
        state.ignoreNextSearchDamage = true;
        addLog(state, 'hope', `The Phial of Galadriel ${nIdx !== -1 ? 'drove a Nazgûl back to Mordor and ' : ''}protects Frodo and Sam from the next search.`);
        break;
      }
      case 'horn-of-the-mark': {
        if (state.phase !== 'actions') return prevState;
        if (state.lockedToSecondary) {
          state.secondaryActionsLeft += 2;
        } else {
          state.primaryActionsLeft += 2;
        }
        addLog(state, 'action', `The Horn of the Mark gave ${person(state.activePlayerIndex)} 2 more actions.`);
        break;
      }
      case 'shadowfax-ride': {
        seat.tokens.friendship += 1;
        seat.tokens.ring += 1;
        addLog(state, 'action', `Shadowfax brought ${person(seat.index)} 1 Friendship and 1 Ring.`);
        break;
      }
      case 'mithril-coat': {
        state.ignoreNextSearchDamage = true;
        addLog(state, 'hope', `The Mithril Coat ${hopeWon(state, 1) ? 'gave 1 Hope and ' : ''}protects Frodo and Sam from the next search.`);
        adjustHope(state, 1, '');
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

      // Merry & Pippin may tag along for free
      let tagAlongText = '';
      if (
        action.bringCompanionId === 'merry-pippin' &&
        action.characterId !== 'merry-pippin' &&
        state.characters['merry-pippin']?.location === originId
      ) {
        state.characters['merry-pippin'].location = action.destination;
        tagAlongText = ' Merry and Pippin came along.';
      }

      const cloaks = action.characterId === 'frodo-sam' ? Math.min(activeSeat.tokens.cloak, Math.max(0, action.cloaksToSpend ?? 0)) : 0;
      addLog(
        state, 'action',
        `${heroInText(action.characterId)} went from ${placeInText(originId)} to ${placeInText(action.destination)}${carry > 0 ? ` with ${troops(carry)}` : ''}${cloaks > 0 ? `, hidden by ${symbolsInText({ cloak: cloaks })}` : ''}.${tagAlongText}`,
        action.destination
      );

      // Frodo & Sam are searched for wherever there is danger.
      if (action.characterId === 'frodo-sam') {
        activeSeat.tokens.cloak -= cloaks;
        const diceCount = getFrodoSearchDiceCount(state, action.destination, cloaks);
        if (action.useOneRing && diceCount > 0 && state.hope > 1) {
          addLog(state, 'hope', 'Frodo put on the Ring: 1 Hope lost, but nobody found him.', action.destination);
          adjustHope(state, -1, 'Frodo put on the Ring');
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
      let traded = '';
      if (action.cardUid) {
        const cIdx = activeSeat.hand.findIndex(
          (c) => c.uid === action.cardUid && c.kind === 'region'
        );
        if (cIdx !== -1) {
          const [card] = activeSeat.hand.splice(cIdx, 1);
          state.playerDiscard.push(card);
          traded = ` for ${card.title}`;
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
      const counsel = action.characterId === 'elrond' && charState.location === 'rivendell' && state.hope < 10;
      addLog(
        state, 'action',
        `${heroInText(action.characterId)} got ${symbolsInText(countOf(gained))} at ${placeInText(charState.location)}${traded}${counsel ? ', and 1 Hope' : ''}.`,
        charState.location
      );
      if (counsel) adjustHope(state, 1, '');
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

      addLog(state, 'action', `${heroInText(action.characterId)} called ${troops(placed)} to ${placeInText(charState.location)}.`, charState.location);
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
      };
      const preview = computeBattlePreview(state, battle);
      battle.shadowRemoved = preview.shadowRemoved;
      battle.friendlyRemoved = preview.friendlyRemoved;
      battle.nazgulPushed = preview.nazgulPushed;

      state.pendingPrompt = { kind: 'battle-mitigate', battle };
      addLog(state, 'combat', `${heroInText(action.characterId)} attacked at ${placeInText(charState.location)} with ${dice(diceCount)}.`, charState.location);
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
      const news: StoryNews = { kind: 'freed', place: charState.location, hero: action.characterId, seat: state.activePlayerIndex, hope: hopeWon(state, 1) };
      addLog(state, 'objective', newsInText(news), charState.location);
      adjustHope(state, 1, '');
      note(state, news);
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

      const activeChar = action.characterId ?? state.activeTurnCharacterId ?? activeSeat.characterIds[0];
      if (!activeSeat.characterIds.includes(activeChar)) return prevState;
      const otherSeat = action.fromPlayerIndex === state.activePlayerIndex ? toSeat : fromSeat;
      if (!canShareWith(state, activeChar, otherSeat.index)) return prevState;

      const cIdx = fromSeat.hand.findIndex((c) => c.uid === action.cardUid);
      if (cIdx === -1) return prevState;
      if (!consumeCharacterAction(state, activeChar)) return prevState;

      const [card] = fromSeat.hand.splice(cIdx, 1);
      toSeat.hand.push(card);
      addLog(state, 'action', `${person(fromSeat.index)} gave ${card.title} to ${person(toSeat.index)}.`, state.characters[activeChar].location);
      return state;
    }

    if (action.type === 'COMPLETE_OBJECTIVE') {
      const readiness = getObjectiveReadiness(state, action.characterId, action.objectiveId);
      if (!readiness.canComplete) return prevState;
      const charState = state.characters[action.characterId];
      if (charState.ownerPlayerIndex !== state.activePlayerIndex) return prevState;
      if (!consumeCharacterAction(state, action.characterId)) return prevState;

      const def = OBJECTIVES[action.objectiveId];
      spendSymbols(state, activeSeat, def.requiredSymbols);

      const prog = state.objectives.find((o) => o.id === action.objectiveId)!;
      prog.completed = true;
      prog.completedRound = state.round;
      prog.doneBy = { hero: action.characterId, seat: state.activePlayerIndex };
      if (def.tokenReward) {
        activeSeat.tokens[def.tokenReward] += 1;
      }

      const news: StoryNews = {
        kind: 'quest', quest: def.id, hero: action.characterId, seat: state.activePlayerIndex,
        hope: hopeWon(state, def.hopeReward), ...(def.tokenReward && { token: def.tokenReward }),
        left: state.objectives.filter((o) => !o.completed && !OBJECTIVES[o.id].isFinal).length,
      };
      addLog(state, 'objective', newsInText(news), def.location);
      adjustHope(state, def.hopeReward, '');
      note(state, news);

      if (def.isFinal) {
        state.status = 'won';
        state.phase = 'game-over';
        state.pendingPrompt = null;
        state.endReason = 'The Ring is destroyed.';
        addLog(state, 'objective', state.endReason, def.location);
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
          addLog(state, 'action', `Sam got 1 more Cloak at ${placeInText(charState.location)}.`, charState.location);
          return state;
        }
        case 'gandalf': {
          const dest = action.targetLocation;
          if (!dest || !state.locations[dest].hasHaven || dest === charState.location) return prevState;
          charState.location = dest;
          charState.abilityUsedThisTurn = true;
          addLog(state, 'action', `Gandalf rode Shadowfax to ${placeInText(dest)}.`, dest);
          return state;
        }
        case 'aragorn': {
          if (loc.shadowTroops <= 0) return prevState;
          loc.shadowTroops -= 1;
          state.shadowSupply += 1;
          charState.abilityUsedThisTurn = true;
          addLog(state, 'combat', `Aragorn struck down 1 enemy at ${placeInText(charState.location)}.`, charState.location);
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
          addLog(state, 'combat', `Legolas shot 1 enemy at ${placeInText(target)}.`, target);
          return state;
        }
        case 'gimli': {
          const placed = Math.min(2, state.friendlySupply);
          if (placed <= 0) return prevState;
          loc.friendlyTroops += placed;
          state.friendlySupply -= placed;
          charState.abilityUsedThisTurn = true;
          addLog(state, 'action', `Gimli called ${troops(placed)} to ${placeInText(charState.location)}.`, charState.location);
          return state;
        }
        case 'boromir': {
          const placed = Math.min(2, state.friendlySupply);
          loc.friendlyTroops += placed;
          state.friendlySupply -= placed;
          activeSeat.tokens.valor += 1;
          charState.abilityUsedThisTurn = true;
          addLog(state, 'action', `Boromir blew his horn at ${placeInText(charState.location)}: ${placed ? `${troops(placed)} and ` : ''}1 Valor.`, charState.location);
          return state;
        }
        case 'merry-pippin': {
          const frodoReg = LOCATIONS[state.characters['frodo-sam'].location].region;
          const mpReg = LOCATIONS[charState.location].region;
          const nIdx = state.nazgulRegions.indexOf(frodoReg);
          const lured = nIdx !== -1 && frodoReg !== mpReg;
          if (lured) state.nazgulRegions[nIdx] = mpReg;
          activeSeat.tokens.friendship += 1;
          charState.abilityUsedThisTurn = true;
          addLog(
            state, 'action',
            `Merry and Pippin ${lured ? `lured a Nazgûl from ${regionInText(frodoReg)} to ${regionInText(mpReg)} and got` : 'sang and got'} 1 Friendship.`,
            charState.location
          );
          return state;
        }
        case 'arwen': {
          activeSeat.tokens.friendship += 1;
          charState.abilityUsedThisTurn = true;
          addLog(state, 'hope', `Arwen gave ${andList([...(hopeWon(state, 1) ? ['1 Hope'] : []), '1 Friendship'])}.`, charState.location);
          adjustHope(state, 1, '');
          return state;
        }
        case 'faramir': {
          if (loc.shadowTroops <= 0) return prevState;
          loc.shadowTroops -= 1;
          state.shadowSupply += 1;
          activeSeat.tokens.cloak += 1;
          charState.abilityUsedThisTurn = true;
          addLog(state, 'combat', `Faramir beat 1 enemy at ${placeInText(charState.location)} and got 1 Cloak.`, charState.location);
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
          const hit = state.locations[dest].shadowTroops > 0;
          if (hit) {
            state.locations[dest].shadowTroops -= 1;
            state.shadowSupply += 1;
          }
          charState.abilityUsedThisTurn = true;
          addLog(state, 'combat', `Éomer rode to ${placeInText(dest)}${carry ? ` with ${troops(carry)}` : ''}${hit ? ' and beat 1 enemy' : ''}.`, dest);
          return state;
        }
        case 'eowyn': {
          const reg = LOCATIONS[charState.location].region;
          const nIdx = reg === 'mordor' ? -1 : state.nazgulRegions.indexOf(reg);
          if (nIdx !== -1) state.nazgulRegions[nIdx] = 'mordor';
          activeSeat.tokens.valor += 1;
          charState.abilityUsedThisTurn = true;
          addLog(state, 'combat', `Éowyn ${nIdx !== -1 ? `drove a Nazgûl from ${regionInText(reg)} back to Mordor and ` : ''}got 1 Valor.`, charState.location);
          return state;
        }
        case 'elrond': {
          const rIdx = [...state.playerDiscard].reverse().findIndex((c) => c.kind === 'region');
          if (rIdx === -1) return prevState;
          const actualIdx = state.playerDiscard.length - 1 - rIdx;
          const [recovered] = state.playerDiscard.splice(actualIdx, 1);
          activeSeat.hand.push(recovered);
          charState.abilityUsedThisTurn = true;
          addLog(state, 'action', `Elrond took ${recovered.title} back from the used cards.`, charState.location);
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
    const titles: string[] = [];
    const tellDrawn = () => {
      if (titles.length) addLog(state, 'info', `${person(seat.index)} drew ${andList(titles.splice(0))}.`);
    };

    for (let i = 0; i < 2; i += 1) {
      if (state.status !== 'playing') return state;
      const drawn = state.playerDeck.shift();
      if (!drawn) {
        tellDrawn();
        state.status = 'lost';
        state.phase = 'game-over';
        state.endReason = 'Time ran out: there was no card left to draw.';
        addLog(state, 'shadow', state.endReason);
        return state;
      }

      if (drawn.kind === 'skies-darken') {
        tellDrawn();
        state.playerDiscard.push(drawn);
        resolveSkiesDarken(state);
      } else {
        seat.hand.push(drawn);
        titles.push(drawn.title);
      }
    }
    tellDrawn();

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

    if (state.shadowDeck.length === 0) shuffleShadowDiscardIn(state);

    // The back of the card that is on top now decides whether enemies march or new ones come.
    const march = getNextShadowBanner(state) === 'march';
    const drawn = state.shadowDeck.shift()!;
    state.shadowDiscard.push(drawn);
    state.shadowCardsRemainingToDraw -= 1;

    const from = drawn.targetLocation;
    let went: Advance;
    if (march) {
      went = advanceShadowAlongBattleLine(state, from, drawn.marchCount);
    } else {
      const { came, hopeLost } = spawnShadowTroops(state, from, drawn.spawnCount);
      went = { to: from, count: came, lost: 0, hopeLost };
    }
    const nazgul = !march && drawn.moveNazgul ? advanceNearestNazgulTowardFrodo(state) : undefined;
    const eye = drawn.eyeMovesHere && state.eyeRegion !== drawn.region ? drawn.region : undefined;
    if (eye) state.eyeRegion = eye;

    const news: StoryNews = {
      kind: 'card', title: drawn.title, march, from, to: went.to, count: went.count, lost: went.lost,
      ...(nazgul && { nazgul }), ...(eye && { eye }), ...(went.hopeLost && { hopeLost: went.hopeLost }),
    };
    addLog(state, 'shadow', `${drawn.title}: ${newsInText(news)}`, went.to);
    adjustHope(state, -went.hopeLost, 'there were too many enemies');
    note(state, news);
    fallIfUndefended(state, went.to);

    if (state.status === 'playing' && state.shadowCardsRemainingToDraw <= 0) {
      advanceTurnToNextPlayer(state);
    }
    return state;
  }

  return prevState;
}
