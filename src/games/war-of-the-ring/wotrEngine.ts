import { generateCryptoSeed, nextStateRandom, resolveGameSeed, shuffleArray } from '../../hub/random';
import { listNames } from '../../hub/words';
import { EVENT_CARDS } from './cardsData';
import {
  COMPANIONS, INITIAL_ELVEN_RINGS, INITIAL_POLITICS, INITIAL_RESERVES, MINIONS, REGIONS, REGION_BY_ID, STANDARD_HUNT_TILES,
} from './mapData';
import { splitArmy } from './wotrBattle';
import {
  FP_NATIONS, TABLE, activateNation, addLeader, addLog, addUnitsToStack, advanceActionTurn, advanceNationStep, capital, characterName, cloneWotr,
  companionArrives, count, did, drawCard, emptyStack, ensureArmyStack, getArmyUnitCount, getDiceCountForSide, getShortestDistance, getUnusedDice,
  isFree, lift, nationName, nazgulInRegion, onTable, otherSide, placeName, randInt, readyDie, recomputeMilitaryVp, setDown, setNazgul, storyOf,
  takeNazgul, tellStory, tidyRegion, unitWord,
} from './wotrCore';
import { chooseGuide } from './wotrHunt';
import { attackTargets, canMoveArmyBetween, hasLeader, marchArmy, marchWords, openBattle } from './wotrMarch';
import type {
  ActionDie, ActionDieFace, ArmyStack, CompanionId, ElvenRingId, MinionId, NationId, RegionState, Side, WotrConfig, WotrPlayer, WotrState,
} from './types';

/* The match: how it begins, the dice, and every action of a die that is not a card. */

export * from './wotrCore';
export * from './wotrHunt';
export * from './wotrBattle';
export * from './wotrMarch';
export * from './wotrCards';
export * from './combatCards';

const FP_FACES: readonly ActionDieFace[] = ['character', 'character', 'muster', 'muster_army', 'event', 'will_of_the_west'];
const SHADOW_FACES: readonly ActionDieFace[] = ['character', 'army', 'muster', 'event', 'muster_army', 'eye'];

const FELLOWS: readonly CompanionId[] = ['gandalf_grey', 'strider', 'legolas', 'gimli', 'boromir', 'meriadoc', 'peregrin'];

export function createWotrGame(config: WotrConfig): WotrState {
  const seed = config.seed !== undefined ? resolveGameSeed(config.seed) : generateCryptoSeed();
  const region = (id: string): RegionState => {
    const def = REGION_BY_ID[id]!;
    const start = def.startingArmy;
    const army = start ? emptyStack(start.side) : null;
    if (start && army) {
      addUnitsToStack(army, start.nation, start.regular, start.elite);
      addLeader(army, start.nation, start.leader);
    }
    return { id, control: def.nativeSide, army, besiegedArmy: null, freeCompanions: [], loneNazgul: 0, loneMinions: [] };
  };
  const player = (name: string, isAi?: boolean): WotrPlayer =>
    ({ name, isAi: Boolean(isAi), strategyDeck: [], characterDeck: [], discard: [], hand: [], tableCards: [] });

  const state: WotrState = {
    version: 1,
    seed,
    rng: seed >>> 0,
    round: 1,
    phase: 'fellowship_phase',
    activeSide: 'fp',
    players: { fp: player(config.fpName.trim() || 'Free Peoples', config.fpAi), shadow: player(config.shadowName.trim() || 'Shadow', config.shadowAi) },
    fellowship: {
      regionId: 'rivendell', progress: 0, revealed: false, corruption: 0, guideId: 'gandalf_grey', companions: [...FELLOWS],
      mordorStep: null, movedThisRound: false, fpDiceInHuntBox: 0,
    },
    companions: Object.fromEntries((Object.keys(COMPANIONS) as CompanionId[]).map((id) =>
      [id, FELLOWS.includes(id) ? { id, status: 'in_fellowship', regionId: 'rivendell' } : { id, status: 'available', regionId: null }])) as WotrState['companions'],
    minions: Object.fromEntries((Object.keys(MINIONS) as MinionId[]).map((id) => [id, { id, status: 'available', regionId: null }])) as WotrState['minions'],
    politics: structuredClone(INITIAL_POLITICS),
    reserves: structuredClone(INITIAL_RESERVES),
    regions: Object.fromEntries(REGIONS.map((r) => [r.id, region(r.id)])),
    dice: [],
    rings: structuredClone(INITIAL_ELVEN_RINGS),
    ringUsedThisTurn: false,
    huntPool: [],
    huntRemoved: [],
    huntAllocatedThisRound: 0,
    fpMilitaryVp: 0,
    shadowMilitaryVp: 0,
    battle: null,
    pendingHunt: null,
    pendingHandDiscardSide: null,
    gandalfGreyFell: false,
    winner: null,
    victoryKind: null,
    winReason: null,
    log: [],
    nextLogId: 1,
  };

  const shuffle = <T>(list: readonly T[]) => shuffleArray(list, () => nextStateRandom(state));
  const deck = (kind: string) => shuffle(EVENT_CARDS.filter((c) => c.deck === kind).map((c) => c.id));
  state.players.fp.strategyDeck = deck('fp_strategy');
  state.players.fp.characterDeck = deck('fp_character');
  state.players.shadow.strategyDeck = deck('sh_strategy');
  state.players.shadow.characterDeck = deck('sh_character');
  state.huntPool = shuffle(STANDARD_HUNT_TILES);
  for (const side of ['fp', 'shadow'] as const) {
    state.players[side].drawn = (['strategy', 'character'] as const).map((kind) => drawCard(state, side, kind)!);
  }
  recomputeMilitaryVp(state);
  addLog(state, 'system', 'system', 'The Fellowship sets out from Rivendell. Gandalf the Grey guides it.');
  tellStory(state, { kind: 'round', round: 1 });
  return state;
}

// ---- Who has to do something ----

/** The side everybody waits for. In a battle both choose a card at the same time: then it is the one that has not yet. */
export function sideToAct(state: WotrState): Side | null {
  const b = state.battle;
  if (state.winner) return null;
  if (state.pendingHandDiscardSide) return state.pendingHandDiscardSide;
  if (state.pendingChoice) return state.pendingChoice.side;
  if (state.phase === 'fellowship_phase' || state.phase === 'hunt_damage' || state.phase === 'fellowship_found') return 'fp';
  if (state.phase === 'hunt_allocation') return 'shadow';
  if (!b) return state.activeSide;
  if (b.step === 'await_continue_or_retreat') return b.attackerSide;
  if (b.step !== 'choose_cards') return otherSide(b.attackerSide);
  const missing = (side: Side) => (side === 'fp' ? b.fpCardId : b.shadowCardId) === null;
  return missing(b.attackerSide) ? b.attackerSide : otherSide(b.attackerSide);
}

/** Whether this side can answer right now. Both can, while they choose cards for a battle. */
export function canAct(state: WotrState, side: Side): boolean {
  const b = state.battle;
  if (b?.step === 'choose_cards' && !state.pendingChoice && !state.pendingHandDiscardSide) return (side === 'fp' ? b.fpCardId : b.shadowCardId) === null;
  return sideToAct(state) === side;
}

/** The computer plays for somebody who is away, or that person is back. */
export function setStandIn(state: WotrState, side: Side, on: boolean): WotrState {
  const p = state.players[side];
  if (state.winner || (on ? p.isAi : !p.standIn)) return state;
  const next = cloneWotr(state);
  Object.assign(next.players[side], { isAi: on, standIn: on });
  addLog(next, 'system', 'system', on ? `The computer plays for {${side}} now.` : `{${side}} [are|is] back.`);
  return next;
}

/** Somebody takes the seat of a computer player. */
export function takeOver(state: WotrState, side: Side, name: string): WotrState {
  const p = state.players[side];
  if (state.winner || !p.isAi) return state;
  const next = cloneWotr(state);
  Object.assign(next.players[side], { isAi: false, standIn: false, name });
  addLog(next, 'system', 'system', `${name} plays for ${p.name} now.`);
  return next;
}

// ---- The Hunt Box and the roll ----

/** As many dice as there are companions with the Ring, and at least one if the Fellowship moved in the last round. */
export function getHuntAllocationBounds(state: WotrState): { min: number; max: number } {
  const max = Math.min(Math.max(1, state.fellowship.companions.length), getDiceCountForSide(state, 'shadow'));
  return { min: state.fellowship.movedThisRound ? Math.min(1, max) : 0, max };
}

export function confirmHuntAllocation(state: WotrState, wanted: number): WotrState {
  if (state.phase !== 'hunt_allocation') return state;
  const { min, max } = getHuntAllocationBounds(state);
  const placed = Math.max(min, Math.min(max, wanted));
  const next = cloneWotr(state);
  const { round } = next;
  next.huntAllocatedThisRound = placed;
  next.fellowship.movedThisRound = false;
  next.fellowship.fpDiceInHuntBox = 0;
  const roll = (side: Side, n: number) => Array.from({ length: n }, () => (side === 'fp' ? FP_FACES : SHADOW_FACES)[randInt(next, 0, 5)]!);
  const fp = roll('fp', getDiceCountForSide(next, 'fp'));
  const shadow = roll('shadow', getDiceCountForSide(next, 'shadow') - placed);
  const die = (side: Side, face: ActionDieFace, id: string): ActionDie => ({ id, side, face, used: face === 'eye', inHuntBox: face === 'eye' });
  next.dice = [
    ...Array.from({ length: placed }, (_, i) => die('shadow', 'eye', `sh_hunt_${round}_${i + 1}`)),
    ...fp.map((face, i) => die('fp', face, `fp_${round}_${i + 1}`)),
    ...shadow.map((face, i) => die('shadow', face, `sh_${round}_${placed + i + 1}`)),
  ];
  const eyes = shadow.filter((face) => face === 'eye').length;
  addLog(next, 'shadow', 'hunt', `{shadow} [put|puts] ${placed > 0 ? count(placed, 'die', 'dice') : 'no die'} into the Hunt Box and [roll|rolls] ${eyes > 0 ? count(eyes, placed > 0 ? 'more Eye' : 'Eye') : 'no Eye'}.`);
  tellStory(next, { kind: 'dice', round, fp, shadow, placed });
  next.phase = 'action_resolution';
  next.ringUsedThisTurn = false;
  // The Free Peoples begin. If they have no dice, the Shadow does.
  next.activeSide = 'shadow';
  advanceActionTurn(next);
  return next;
}

// ---- Dice without an action ----

/** Whoever has fewer dice left than the other side can wait. */
export const canPassActionTurn = (state: WotrState): boolean => {
  const own = getUnusedDice(state, state.activeSide).length;
  return readyDie(state, getUnusedDice(state, state.activeSide)[0]?.id ?? '', () => true) !== null && own < getUnusedDice(state, otherSide(state.activeSide)).length;
};

export function passActionTurn(state: WotrState): WotrState {
  if (!canPassActionTurn(state)) return state;
  const next = cloneWotr(state);
  did(next, next.activeSide, 'system', `{${next.activeSide}} [wait|waits] and [keep|keeps] ${count(getUnusedDice(next, next.activeSide).length, 'die', 'dice')} for later.`);
  advanceActionTurn(next);
  return next;
}

/** A die can always be laid aside without an effect. */
export function layDieAside(state: WotrState, dieId: string): WotrState {
  const die = readyDie(state, dieId, () => true);
  if (!die) return state;
  const next = cloneWotr(state);
  next.dice.find((d) => d.id === dieId)!.used = true;
  did(next, die.side, 'system', `{${die.side}} [lay|lays] a die aside: ${FACE_NAME[die.face]}.`, { face: die.face });
  advanceActionTurn(next);
  return next;
}

export const FACE_NAME: Record<ActionDieFace, string> = {
  character: 'Character', army: 'Army', muster: 'Muster', event: 'Event', muster_army: 'Muster or Army', will_of_the_west: 'Will of the West', eye: 'Eye',
};

/** One Elven Ring in a turn changes a die. After that its owner still takes an action. */
export function useElvenRing(state: WotrState, ringId: ElvenRingId, dieId: string, face: ActionDieFace): WotrState {
  const side = state.activeSide;
  const die = readyDie(state, dieId, () => true);
  const own = state.rings.find((r) => r.id === ringId && r.owner === side);
  if (!die || !own || state.ringUsedThisTurn || face === 'will_of_the_west' || (side === 'fp' && face === 'eye') || die.face === face) return state;
  const next = cloneWotr(state);
  Object.assign(next.dice.find((d) => d.id === dieId)!, { face, used: face === 'eye', inHuntBox: face === 'eye' });
  next.rings.find((r) => r.id === ringId)!.owner = side === 'fp' ? 'shadow' : 'removed';
  next.ringUsedThisTurn = true;
  did(next, side, 'ring', `{${side}} [use|uses] an Elven Ring: ${FACE_NAME[die.face]} becomes ${FACE_NAME[face]}. ${side === 'fp' ? 'The Shadow can use this Ring once now.' : 'The Ring is out of the game.'}`, { face });
  // The last die went into the Hunt Box: there is no action left.
  if (getUnusedDice(next, side).length === 0) advanceActionTurn(next);
  return next;
}

// ---- Characters ----

const isCharacterDie = (face: ActionDieFace): boolean => face === 'character' || face === 'will_of_the_west';

/** How far a companion travels on its own. Gandalf the White rides Shadowfax. */
export const companionMoveLimit = (who: CompanionId): number => (who === 'gandalf_white' ? 4 : COMPANIONS[who]?.level ?? 0);

/** Where companions can go when they leave the Fellowship together: its steps, and the best level among them. */
export function separationTargets(state: WotrState, group: readonly CompanionId[]): string[] {
  const { fellowship: f } = state;
  if (group.length === 0 || f.mordorStep !== null || !group.every((c) => f.companions.includes(c))) return [];
  const reach = f.progress + Math.max(...group.map(companionMoveLimit));
  return REGIONS.map((r) => r.id).filter((id) => getShortestDistance(f.regionId, id) <= reach && state.regions[id]!.army?.side !== 'shadow');
}

export function actionSeparateCompanion(state: WotrState, dieId: string, who: CompanionId | readonly CompanionId[], to: string): WotrState {
  const group = typeof who === 'string' ? [who] : [...new Set(who)];
  const die = readyDie(state, dieId, isCharacterDie);
  if (!die || die.side !== 'fp' || !separationTargets(state, group).includes(to)) return state;
  const next = cloneWotr(state);
  next.dice.find((d) => d.id === dieId)!.used = true;
  next.fellowship.companions = next.fellowship.companions.filter((c) => !group.includes(c));
  did(next, 'fp', 'fellowship', `${capital(listNames(group.map(characterName)))} ${group.length === 1 ? 'leaves' : 'leave'} the Fellowship and ${group.length === 1 ? 'goes' : 'go'} to ${placeName(to)}.`, { at: [next.fellowship.regionId, to], who: group[0], face: die.face });
  for (const c of group) setDown(next, c, to);
  chooseGuide(next);
  for (const c of group) companionArrives(next, c, to);
  advanceActionTurn(next);
  return next;
}

/** One character moved with a Character die: a companion, a minion, or one Nazgûl. */
export interface CharacterMove {
  who: CompanionId | 'nazgul' | MinionId;
  from: string;
  to: string;
}

/**
 * A Character die moves one, some or all of your characters on the map, each once.
 * - Companions outside the Fellowship go as far as their level. Those who leave a place together for the same goal
 *   go as far as the best of them. Gollum never moves.
 * - Nazgûl and the Witch-king fly anywhere, but not to a stronghold of the Free Peoples that is not under siege.
 *   The Mouth of Sauron goes up to 3 regions. Saruman never leaves Orthanc.
 * If one of the moves is not allowed, nothing moves.
 */
export function actionMoveCharacters(state: WotrState, dieId: string, moves: readonly CharacterMove[]): WotrState {
  const side = state.activeSide;
  const die = readyDie(state, dieId, isCharacterDie);
  if (!die || moves.length === 0) return state;
  const flown = new Map<string, number>();
  for (const [i, m] of moves.entries()) {
    if (m.from === m.to || !state.regions[m.from] || !state.regions[m.to]) return state;
    if (m.who === 'nazgul') {
      const n = (flown.get(m.from) ?? 0) + 1;
      if (side !== 'shadow' || n > nazgulInRegion(state, m.from)) return state;
      flown.set(m.from, n);
    } else if (moves.some((o, j) => j < i && o.who === m.who)) return state;
  }
  const next = cloneWotr(state);
  for (const m of moves) {
    const group = moves.filter((o) => o.from === m.from && o.to === m.to);
    if (!(side === 'fp' ? companionCanGo(state, m, Math.max(...group.map((o) => companionMoveLimit(o.who as CompanionId)))) : minionCanGo(state, m))) return state;
  }
  next.dice.find((d) => d.id === dieId)!.used = true;
  did(next, side, side === 'fp' ? 'fellowship' : 'military', `${capital(listNames(goings(moves)))}.`, {
    at: [...new Set(moves.flatMap((m) => [m.from, m.to]))], face: die.face, who: moves.map((m) => m.who).find((w) => w !== 'nazgul') as CompanionId | undefined,
  });
  for (const m of moves) {
    if (m.who === 'nazgul') {
      takeNazgul(next, m.from);
      setNazgul(next, m.to);
    } else setDown(next, m.who, m.to);
  }
  if (side === 'fp') for (const m of moves) companionArrives(next, m.who as CompanionId, m.to);
  advanceActionTurn(next);
  return next;
}

/** "Gimli and Legolas go from Rivendell to Lórien", "2 Nazgûl fly from Dol Guldur to Moria". */
function goings(moves: readonly CharacterMove[]): string[] {
  const groups = new Map<string, CharacterMove[]>();
  for (const m of moves) groups.set(`${m.from} ${m.to} ${m.who === 'mouth_of_sauron'}`, [...(groups.get(`${m.from} ${m.to} ${m.who === 'mouth_of_sauron'}`) ?? []), m]);
  return [...groups.values()].map((group) => {
    const { from, to } = group[0]!;
    const nazgul = group.filter((m) => m.who === 'nazgul').length;
    const names = [...(nazgul ? [nazgul === 1 ? 'a Nazgûl' : `${nazgul} Nazgûl`] : []), ...group.filter((m) => m.who !== 'nazgul').map((m) => characterName(m.who as CompanionId))];
    const flies = nazgul > 0 || group.some((m) => m.who === 'witch_king');
    return `${listNames(names)} ${group.length === 1 ? (flies ? 'flies' : 'goes') : flies ? 'fly' : 'go'} from ${placeName(from)} to ${placeName(to)}`;
  });
}

function companionCanGo(state: WotrState, { who, from, to }: CharacterMove, reach: number): boolean {
  const reg = state.regions[from]!;
  return who in COMPANIONS && companionMoveLimit(who as CompanionId) > 0 && getShortestDistance(from, to) <= reach && state.regions[to]!.army?.side !== 'shadow' &&
    Boolean(reg.army?.companions.includes(who as CompanionId) || reg.freeCompanions.includes(who as CompanionId));
}

function minionCanGo(state: WotrState, { who, from, to }: CharacterMove): boolean {
  const reg = state.regions[to]!;
  if (REGION_BY_ID[to]!.settlement === 'stronghold' && reg.control === 'fp' && !reg.besiegedArmy && reg.army?.side !== 'shadow') return false;
  if (who === 'nazgul') return true;
  const start = state.regions[from]!;
  const here = start.army?.minions.includes(who as MinionId) || start.loneMinions.includes(who as MinionId);
  return Boolean(here) && (who === 'witch_king' || (who === 'mouth_of_sauron' && getShortestDistance(from, to) <= 3));
}

type Summoned = 'aragorn' | 'gandalf_white' | MinionId;

/** Who can come into play now, and where. */
export function canSummonCharacter(state: WotrState, who: Summoned): { ok: boolean; validRegionIds: string[] } {
  const { companions, minions, politics, regions } = state;
  const at = (ids: readonly (string | null)[]) => {
    const validRegionIds = ids.filter((id): id is string => id !== null);
    return { ok: validRegionIds.length > 0, validRegionIds };
  };
  if ((companions[who as CompanionId] ?? minions[who as MinionId]).status !== 'available') return at([]);
  switch (who) {
    case 'aragorn': {
      const { status, regionId } = companions.strider;
      return at(status === 'on_map' && ['minas_tirith', 'dol_amroth', 'pelargir'].includes(regionId!) && regions[regionId!]!.control === 'fp' ? [regionId] : []);
    }
    case 'gandalf_white': {
      const grey = companions.gandalf_grey;
      const threatened = Object.values(minions).some((m) => m.status !== 'available');
      if (grey.status === 'in_fellowship' || !threatened) return at([]);
      if (grey.status === 'on_map') return at([grey.regionId]);
      return at(['fangorn', 'rivendell', 'lorien', 'woodland_realm', 'grey_havens'].filter((id) => (id === 'fangorn' ? regions[id]!.army?.side !== 'shadow' : regions[id]!.control === 'fp')));
    }
    case 'saruman':
      return at(politics.isengard.step === 0 && regions.orthanc!.control === 'shadow' && !regions.orthanc!.besiegedArmy ? ['orthanc'] : []);
    case 'witch_king':
      return at(politics.sauron.step === 0 && FP_NATIONS.some((n) => politics[n].step === 0)
        ? REGIONS.map((r) => r.id).filter((id) => regions[id]!.army?.side === 'shadow' && regions[id]!.army!.units.some((u) => u.nation === 'sauron')) : []);
    case 'mouth_of_sauron':
      return at(state.fellowship.mordorStep !== null || FP_NATIONS.every((n) => politics[n].step === 0)
        ? REGIONS.filter((r) => r.nation === 'sauron' && r.settlement === 'stronghold' && isFree(state, 'shadow', r.id) && !regions[r.id]!.besiegedArmy).map((r) => r.id) : []);
  }
}

export function actionSummonCharacter(state: WotrState, dieId: string, who: Summoned, regionId: string): WotrState {
  const side: Side = who in COMPANIONS ? 'fp' : 'shadow';
  const die = readyDie(state, dieId, (face) => (side === 'fp' ? face === 'will_of_the_west' : face === 'muster' || face === 'muster_army'));
  if (!die || die.side !== side || !canSummonCharacter(state, who).validRegionIds.includes(regionId)) return state;
  const next = cloneWotr(state);
  next.dice.find((d) => d.id === dieId)!.used = true;
  const before = who === 'aragorn' ? 'strider' : who === 'gandalf_white' && next.companions.gandalf_grey.status === 'on_map' ? 'gandalf_grey' : null;
  if (before) {
    lift(next, before);
    Object.assign(next.companions[before], { status: 'eliminated', regionId: null });
  }
  setDown(next, who, regionId, true);
  did(next, side, side === 'fp' ? 'fellowship' : 'military', `${who === 'aragorn' ? 'Strider is Aragorn now' : `${capital(characterName(who))} comes into play`} in ${placeName(regionId)}. From the next round on {${side}} [have|has] 1 die more.`, { at: [regionId], who, face: die.face });
  if (who === 'witch_king') for (const nation of FP_NATIONS) activateNation(next, nation, 'card');
  if (side === 'fp') companionArrives(next, who as CompanionId, regionId);
  advanceActionTurn(next);
  return next;
}

// ---- Nations ----

const isMusterDie = (face: ActionDieFace): boolean => face === 'muster' || face === 'muster_army' || face === 'will_of_the_west';

/** Legolas, Gimli and Boromir can use any die for their own nation, if they stand in the right place at home. */
function envoy(state: WotrState, nation: NationId): CompanionId | null {
  const who = ({ elves: 'legolas', dwarves: 'gimli', gondor: 'boromir' } as Partial<Record<NationId, CompanionId>>)[nation];
  const at = who && state.companions[who].status === 'on_map' ? state.companions[who].regionId! : null;
  if (!who || !at || state.regions[at]!.control !== 'fp') return null;
  const { settlement, nation: land } = REGION_BY_ID[at]!;
  return who === 'gimli' ? (at === 'erebor' ? who : null) : land === nation && (settlement === 'stronghold' || settlement === 'city') ? who : null;
}

/** Why this die cannot move the nation closer to war. Null: it can. */
export function politicsProblem(state: WotrState, nation: NationId, face: ActionDieFace): string | null {
  const pol = state.politics[nation];
  if (pol.step === 0) return 'At war already.';
  if (pol.step === 1 && !pol.active) return 'It is not active yet: it takes its last step only after an attack or a visit.';
  if (envoy(state, nation)) return null;
  if (!isMusterDie(face)) return 'Needs a Muster die.';
  if (pol.side === 'fp' && !pol.active && onTable(state, 'shadow', TABLE.threats)) return 'Threats and Promises holds back every nation that is not active.';
  return null;
}

export function actionAdvancePolitics(state: WotrState, dieId: string, nation: NationId): WotrState {
  const die = readyDie(state, dieId, (face) => politicsProblem(state, nation, face) === null);
  if (!die || state.politics[nation].side !== die.side) return state;
  const next = cloneWotr(state);
  next.dice.find((d) => d.id === dieId)!.used = true;
  advanceNationStep(next, nation, 1, 'die');
  // The line about the nation says it all.
  tellStory(next, { kind: 'act', side: die.side, text: `{${die.side}} [move|moves] ${nationName(nation)} closer to war: ${next.politics[nation].step === 0 ? 'at war now' : `${count(next.politics[nation].step, 'step')} to go`}.`, face: die.face });
  advanceActionTurn(next);
  return next;
}

// ---- New troops ----

export interface Recruit {
  nation: NationId;
  kind: 'regular' | 'elite' | 'leader';
  regionId: string;
}

/** Where a nation at war can recruit: its own free cities, towns and strongholds. Nazgûl come only to strongholds. */
export function getMusterTargetsForNation(state: WotrState, nation: NationId, kind: Recruit['kind'] = 'regular'): string[] {
  const { step, side } = state.politics[nation];
  if (step !== 0 || state.reserves[nation][kind] <= 0) return [];
  return REGIONS.filter((r) => {
    const reg = state.regions[r.id]!;
    if (r.nation !== nation || !r.settlement || r.settlement === 'fortification' || reg.besiegedArmy || !isFree(state, side, r.id)) return false;
    if (kind === 'leader') return side === 'shadow' ? r.settlement === 'stronghold' : getArmyUnitCount(reg.army) > 0;
    return getArmyUnitCount(reg.army) < 10;
  }).map((r) => r.id);
}

/** A Muster die brings one Elite, or two of Regulars and Leaders to two different places. */
export function actionMusterUnits(state: WotrState, dieId: string, recruits: readonly Recruit[]): WotrState {
  const die = readyDie(state, dieId, isMusterDie);
  const [a, b] = recruits;
  if (!die || !a || recruits.length > (a.kind === 'elite' ? 1 : 2) || b?.kind === 'elite' || a.regionId === b?.regionId) return state;
  if (recruits.some((r) => state.politics[r.nation].side !== die.side || !getMusterTargetsForNation(state, r.nation, r.kind).includes(r.regionId))) return state;
  const together = recruits.filter((r) => r.nation === a.nation && r.kind === a.kind).length;
  if (state.reserves[a.nation][a.kind] < together) return state;
  const next = cloneWotr(state);
  next.dice.find((d) => d.id === dieId)!.used = true;
  const words = recruits.map((r) => `1 ${unitWord(r.kind, r.nation)} of ${nationName(r.nation)} in ${placeName(r.regionId)}`);
  did(next, die.side, 'muster', `{${die.side}} [recruit|recruits] ${words.join(' and ')}.`, { at: recruits.map((r) => r.regionId), face: die.face });
  for (const r of recruits) enlist(next, r);
  advanceActionTurn(next);
  return next;
}

function enlist(state: WotrState, { nation, kind, regionId }: Recruit): void {
  state.reserves[nation][kind] -= 1;
  if (kind === 'leader' && nation === 'sauron') setNazgul(state, regionId);
  else {
    const army = ensureArmyStack(state.regions[regionId]!, state.politics[nation].side);
    if (kind === 'leader') addLeader(army, nation);
    else addUnitsToStack(army, nation, Number(kind === 'regular'), Number(kind === 'elite'));
  }
  tidyRegion(state, regionId);
}

const ISENGARD_TOWNS = REGIONS.filter((r) => r.nation === 'isengard' && r.settlement && r.settlement !== 'fortification').map((r) => r.id);

/** The Voice of Saruman: what a Muster die can do in Isengard while he rules in Orthanc. */
export function voiceOfSaruman(state: WotrState): { recruit: string[]; upgrade: number } {
  const orthanc = state.regions.orthanc!;
  if (state.minions.saruman.status !== 'on_map' || orthanc.control !== 'shadow' || orthanc.besiegedArmy) return { recruit: [], upgrade: 0 };
  const { regular, elite } = state.reserves.isengard;
  const there = orthanc.army?.units.find((u) => u.nation === 'isengard')?.regular ?? 0;
  return {
    recruit: ISENGARD_TOWNS.filter((id) => isFree(state, 'shadow', id) && getArmyUnitCount(state.regions[id]!.army) < 10).slice(0, regular),
    upgrade: Math.min(2, there, elite),
  };
}

export function actionVoiceOfSaruman(state: WotrState, dieId: string, what: 'recruit' | 'upgrade'): WotrState {
  const die = readyDie(state, dieId, (face) => face === 'muster' || face === 'muster_army');
  const { recruit, upgrade } = voiceOfSaruman(state);
  if (!die || die.side !== 'shadow' || (what === 'recruit' ? recruit.length : upgrade) === 0) return state;
  const next = cloneWotr(state);
  next.dice.find((d) => d.id === dieId)!.used = true;
  if (what === 'recruit') {
    did(next, 'shadow', 'muster', `The Voice of Saruman: 1 Regular of Isengard in ${listNames(recruit.map(placeName))}.`, { at: recruit, face: die.face, who: 'saruman' });
    for (const regionId of recruit) enlist(next, { nation: 'isengard', kind: 'regular', regionId });
  } else {
    did(next, 'shadow', 'muster', `The Voice of Saruman: ${count(upgrade, 'Regular becomes an Elite', 'Regulars become Elites')} in Orthanc.`, { at: ['orthanc'], face: die.face, who: 'saruman' });
    const group = next.regions.orthanc!.army!.units.find((u) => u.nation === 'isengard')!;
    group.regular -= upgrade;
    group.elite += upgrade;
    next.reserves.isengard.regular += upgrade;
    next.reserves.isengard.elite -= upgrade;
  }
  advanceActionTurn(next);
  return next;
}

// ---- Armies ----

/** The Mouth of Sauron turns one Muster die in each round into an Army die. */
const messenger = (state: WotrState, face: ActionDieFace): boolean =>
  face === 'muster' && state.activeSide === 'shadow' && state.minions.mouth_of_sauron.status === 'on_map' && state.messengerIn !== state.round;

/** A die that moves two armies, or attacks with one, without a leader. */
export const isArmyDie = (state: WotrState, face: ActionDieFace): boolean =>
  face === 'army' || face === 'muster_army' || face === 'will_of_the_west' || messenger(state, face);

const useArmyDie = (state: WotrState, die: ActionDie): void => {
  state.dice.find((d) => d.id === die.id)!.used = true;
  if (die.face === 'muster') state.messengerIn = state.round;
};

const armyOf = (state: WotrState, side: Side, regionId: string): ArmyStack | null => {
  const army = state.regions[regionId]?.army ?? null;
  return army?.side === side ? army : null;
};

/** What the army of a region can do in the next one, with a die that shows this. */
export function canMarch(state: WotrState, from: string, to: string, face: ActionDieFace, keepOne = false): boolean {
  const side = state.activeSide;
  const army = armyOf(state, side, from);
  if (!army || (state.secondMarch ? from === state.secondMarch.to : !isArmyDie(state, face) && !(face === 'character' && hasLeader(state, side, from, false)))) return false;
  return canMoveArmyBetween(state, side, from, to, splitArmy(state, army, { keepOne }).going).canMove;
}

/** An army marches into the next region. An Army die moves a second army after that. */
export function actionMoveArmy(state: WotrState, dieId: string, from: string, to: string, keepOne = false): WotrState {
  const second = state.secondMarch;
  const die = second ? (second.dieId === dieId ? state.dice.find((d) => d.id === dieId)! : null) : readyDie(state, dieId, () => true);
  if (!die || !canMarch(state, from, to, die.face, keepOne)) return state;
  const next = cloneWotr(state);
  const { side } = die;
  const twice = !second && isArmyDie(state, die.face);
  if (!second) useArmyDie(next, die);
  next.secondMarch = null;
  did(next, side, 'military', `{${side}} [march|marches] with ${marchWords(next, side, [from, to], keepOne)}.`, { at: [from, to], face: die.face });
  if (marchArmy(next, side, [from, to], keepOne)) {
    const told = storyOf(next, 'act')!;
    const { vp, nativeSide } = REGION_BY_ID[to]!;
    told.text = told.text.replace(/\.$/, `, and [take|takes] the place${vp && nativeSide !== side ? `: ${count(vp, 'point')}` : ''}.`);
  }
  if (twice) {
    next.secondMarch = { dieId, from, to };
    // Only if another army has somewhere to go.
    const more = REGIONS.some((r) => r.id !== to && REGION_BY_ID[r.id]!.neighbors.some((n) => canMarch(next, r.id, n, die.face) || canMarch(next, r.id, n, die.face, true)));
    if (more) return next;
    next.secondMarch = null;
  }
  advanceActionTurn(next);
  return next;
}

/** No second army marches. */
export function endMarch(state: WotrState): WotrState {
  if (!state.secondMarch) return state;
  const next = cloneWotr(state);
  next.secondMarch = null;
  advanceActionTurn(next);
  return next;
}

/** Whether a die that shows this can send the army of a region into an attack. */
export const canAttackWith = (state: WotrState, from: string, face: ActionDieFace): boolean =>
  isArmyDie(state, face) || (face === 'character' && hasLeader(state, state.activeSide, from, true));

/** `from` and `target` are the same for a storm on the walls, or for a way out of a siege. */
export function actionAttack(state: WotrState, dieId: string, from: string, target: string, keepOne = false): WotrState {
  const side = state.activeSide;
  const die = readyDie(state, dieId, (face) => canAttackWith(state, from, face));
  if (!die || !attackTargets(state, side, from).includes(target)) return state;
  const next = cloneWotr(state);
  useArmyDie(next, die);
  openBattle(next, side, from, target, { keepOne });
  return next;
}

// ---- Cards from the decks ----

export function actionDrawEventCard(state: WotrState, dieId: string, kind: 'strategy' | 'character'): WotrState {
  const die = readyDie(state, dieId, (face) => face === 'event' || face === 'will_of_the_west');
  if (!die || state.players[die.side][`${kind}Deck`].length === 0) return state;
  const next = cloneWotr(state);
  next.dice.find((d) => d.id === dieId)!.used = true;
  const card = drawCard(next, die.side, kind)!;
  next.players[die.side].drawn = [card];
  did(next, die.side, 'event', `{${die.side}} [draw|draws] a ${kind === 'strategy' ? 'Strategy' : 'Character'} card.`, { face: die.face });
  advanceActionTurn(next);
  return next;
}
