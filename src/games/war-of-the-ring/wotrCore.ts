import { nextStateRandom } from '../../hub/random';
import { listNames } from '../../hub/words';
import { COMPANIONS, MINIONS, NATION_META, REGIONS, REGION_BY_ID } from './mapData';
import type {
  ActionDie, ActionDieFace, ArmyStack, CompanionId, FpNationId, MinionId, NationId, RegionState, Side, StoryEvent, WotrLogEntry, WotrState,
} from './types';

/* What the rules of every part of the game share: armies, nations, the log, and whose turn comes next. */

export const FP_NATIONS: readonly FpNationId[] = ['dwarves', 'elves', 'north', 'rohan', 'gondor'];
export const SHADOW_NATIONS: readonly NationId[] = ['sauron', 'isengard', 'southrons'];

/** Cards that stay on the table and change a rule for as long as they lie there. */
export const TABLE = {
  lastBattle: 'fp_strategy_01',
  powerTooGreat: 'fp_strategy_02',
  tomBombadil: 'fp_strategy_03',
  mithrilCoat: 'fp_character_05',
  axeAndBow: 'fp_character_06',
  hornOfGondor: 'fp_character_07',
  staff: 'fp_character_08',
  denethor: 'sh_strategy_03',
  threats: 'sh_strategy_05',
  sorrow: 'sh_character_15',
  crebain: 'sh_character_16',
  balrog: 'sh_character_17',
  palantir: 'sh_character_21',
  wormtongue: 'sh_character_22',
} as const;

export const cloneWotr = (state: WotrState): WotrState => structuredClone(state);
export const otherSide = (side: Side): Side => (side === 'fp' ? 'shadow' : 'fp');

export const randInt = (state: WotrState, min: number, max: number): number => min + Math.floor(nextStateRandom(state) * (max - min + 1));
export const rollD6 = (state: WotrState): number => randInt(state, 1, 6);
export const rollDice = (state: WotrState, n: number): number[] => Array.from({ length: Math.max(0, n) }, () => rollD6(state));

// ---- Words ----

/**
 * Texts are kept with places for the people: "{shadow} [march|marches] to {fp’s} city". Every device then says
 * "You march" or "Max marches".
 */
export function tell(text: string, names: Record<Side, string>, reader: Side | null): string {
  let you = false;
  return text.replace(/\{(fp|shadow)(’s)?\}|\[([^|\]]*)\|([^\]]*)\]/g, (_, side: Side | undefined, own: string | undefined, forYou: string, forName: string, at: number) => {
    if (!side) return you ? forYou : forName;
    you = side === reader;
    if (!you) return names[side] + (own ?? '');
    const word = own ? 'your' : 'you';
    return at === 0 || /[.!?]\s*$/.test(text.slice(0, at)) ? word[0]!.toUpperCase() + word.slice(1) : word;
  });
}

export const namesOf = (state: WotrState): Record<Side, string> => ({ fp: state.players.fp.name, shadow: state.players.shadow.name });

export const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

const WITH_THE = new Set([
  'ash_mountains', 'dead_marshes', 'druadan_forest', 'eastern_brown_lands', 'western_brown_lands', 'ettenmoors', 'fords_of_bruinen',
  'fords_of_isen', 'gap_of_rohan', 'gladden_fields', 'high_pass', 'iron_hills', 'narrows_of_the_forest', 'north_anduin_vale',
  'south_anduin_vale', 'north_downs', 'south_downs', 'old_ford', 'old_forest', 'old_forest_road', 'tower_hills', 'trollshaws',
  'vale_of_the_carnen', 'vale_of_the_celduin', 'weather_hills', 'withered_heath', 'woodland_realm',
]);

/** A place in the middle of a sentence: "the Fords of Isen", "Edoras". */
export function placeName(regionId: string): string {
  const name = REGION_BY_ID[regionId]?.name ?? regionId;
  return WITH_THE.has(regionId) ? `the ${name}` : name.replace(/^The /, 'the ');
}

/** A character in the middle of a sentence. */
export const characterName = (who: CompanionId | MinionId): string => (COMPANIONS[who as CompanionId] ?? MINIONS[who as MinionId]).name.replace(/^The /, 'the ');

const isPlural = (nation: NationId): boolean => nation === 'dwarves' || nation === 'elves' || nation === 'southrons';

/** A nation in the middle of a sentence: "the Dwarves", "Gondor". */
export const nationName = (nation: NationId): string =>
  nation === 'southrons' ? 'the Southrons' : isPlural(nation) ? `the ${NATION_META[nation].name}` : NATION_META[nation].name.replace(/^The /, 'the ');

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export const unitWord = (kind: 'regular' | 'elite' | 'leader', nation: NationId, n = 1): string =>
  kind === 'leader' ? (NATION_META[nation].side === 'fp' ? (n === 1 ? 'Leader' : 'Leaders') : 'Nazgûl') : `${kind === 'elite' ? 'Elite' : 'Regular'}${n === 1 ? '' : 's'}`;

/** "4 Regulars, 1 Elite and Boromir". */
export function describeArmy(army: ArmyStack | null): string {
  if (!army) return 'nobody';
  const sum = (of: 'regular' | 'elite') => army.units.reduce((n, u) => n + u[of], 0);
  const leaders = Object.values(army.leaders).reduce((n, l) => n + (l ?? 0), 0);
  return listNames([
    ...(sum('regular') ? [count(sum('regular'), 'Regular')] : []),
    ...(sum('elite') ? [count(sum('elite'), 'Elite')] : []),
    ...(leaders ? [count(leaders, 'Leader')] : []),
    ...(army.nazgul ? [`${army.nazgul} Nazgûl`] : []),
    ...[...army.companions, ...army.minions].map(characterName),
  ]);
}

// ---- What happened ----

export function addLog(state: WotrState, side: Side | 'system', category: WotrLogEntry['category'], text: string): void {
  state.log.unshift({ id: state.nextLogId++, round: state.round, side, category, text });
  state.log.length = Math.min(state.log.length, 160);
}

type New<E> = E extends { id: number } ? Omit<E, 'id'> : never;

/** Screens that were away for longer start from the table as it is. */
const STORY_KEEPS = 12;

export function tellStory<E extends New<StoryEvent>>(state: WotrState, event: E): number {
  const id = state.nextStoryId ?? 1;
  state.nextStoryId = id + 1;
  state.story = [...(state.story ?? []), { id, ...event } as unknown as StoryEvent].slice(-STORY_KEEPS);
  return id;
}

export function storyOf<K extends StoryEvent['kind']>(state: WotrState, kind: K, id?: number): Extract<StoryEvent, { kind: K }> | undefined {
  const story = state.story ?? [];
  return [...story].reverse().find((e): e is Extract<StoryEvent, { kind: K }> => e.kind === kind && (id === undefined || e.id === id));
}

/** One action of a player: a line for everybody, and the places to look at. */
export function did(
  state: WotrState, side: Side, category: WotrLogEntry['category'], text: string,
  more: { at?: string[]; face?: ActionDieFace; who?: CompanionId | MinionId } = {},
): void {
  addLog(state, side, category, text);
  tellStory(state, { kind: 'act', side, text, ...more });
}

// ---- Armies ----

export const getArmyUnitCount = (army: ArmyStack | null | undefined): number => army?.units.reduce((sum, u) => sum + u.regular + u.elite, 0) ?? 0;

export const nationUnits = (army: ArmyStack | null | undefined, nation: NationId): number =>
  army?.units.reduce((sum, u) => sum + (u.nation === nation ? u.regular + u.elite : 0), 0) ?? 0;

export const eliteCount = (army: ArmyStack | null | undefined, nation?: NationId): number =>
  army?.units.reduce((sum, u) => sum + (!nation || u.nation === nation ? u.elite : 0), 0) ?? 0;

/** Dice in a battle: one for each unit and for each Captain of the West, at most 5. */
export const getArmyCombatStrength = (army: ArmyStack | null): number =>
  army ? Math.min(5, getArmyUnitCount(army) + army.companions.filter((c) => COMPANIONS[c].captainBonus).length) : 0;

export const leaderCount = (army: ArmyStack | null | undefined): number => Object.values(army?.leaders ?? {}).reduce((sum, n) => sum + (n ?? 0), 0);

/** Leadership of the Nazgûl alone, with the Witch-king. */
export const nazgulLeadership = (army: ArmyStack | null | undefined): number =>
  army ? army.nazgul + (army.minions.includes('witch_king') ? MINIONS.witch_king.leadership : 0) : 0;

/** Without the limit of 5. */
export function fullLeadership(army: ArmyStack | null, sarumanInPlay = false): number {
  if (!army) return 0;
  if (army.side === 'fp') return leaderCount(army) + army.companions.reduce((sum, c) => sum + COMPANIONS[c].leadership, 0);
  return army.nazgul + army.minions.reduce((sum, m) => sum + MINIONS[m].leadership, 0) + (sarumanInPlay ? eliteCount(army, 'isengard') : 0);
}

/** Second tries in a battle, at most 5. */
export const getArmyLeadership = (army: ArmyStack | null, sarumanInPlay = false): number => Math.min(5, fullLeadership(army, sarumanInPlay));

/** With Saruman in play every Elite of Isengard is a leader as well. */
export const armyHasAnyLeader = (army: ArmyStack | null, sarumanInPlay = false): boolean =>
  Boolean(army && (leaderCount(army) + army.companions.length + army.nazgul + army.minions.length > 0 || (sarumanInPlay && eliteCount(army, 'isengard') > 0)));

export const emptyStack = (side: Side): ArmyStack => ({ side, units: [], leaders: {}, nazgul: 0, companions: [], minions: [] });

/** The army in a region. If there is none, one begins with the characters who stand there. */
export function ensureArmyStack(reg: RegionState, side: Side): ArmyStack {
  if (reg.besiegedArmy?.side === side) return reg.besiegedArmy;
  if (!reg.army) {
    reg.army = { ...emptyStack(side), ...(side === 'fp' ? { companions: reg.freeCompanions } : { nazgul: reg.loneNazgul, minions: reg.loneMinions }) };
    if (side === 'fp') reg.freeCompanions = [];
    else {
      reg.loneNazgul = 0;
      reg.loneMinions = [];
    }
  }
  return reg.army;
}

export function addUnitsToStack(stack: ArmyStack, nation: NationId, regular: number, elite: number): void {
  if (regular <= 0 && elite <= 0) return;
  let group = stack.units.find((u) => u.nation === nation);
  if (!group) stack.units.push(group = { nation, regular: 0, elite: 0 });
  group.regular += regular;
  group.elite += elite;
}

/** Leaders of a nation of the Free Peoples, or Nazgûl. */
export function addLeader(stack: ArmyStack, nation: NationId, n = 1): void {
  if (stack.side === 'shadow') stack.nazgul += n;
  else if (n > 0) stack.leaders[nation as FpNationId] = (stack.leaders[nation as FpNationId] ?? 0) + n;
}

export function mergeInto(into: ArmyStack, from: ArmyStack): void {
  for (const u of from.units) addUnitsToStack(into, u.nation, u.regular, u.elite);
  for (const [nation, n] of Object.entries(from.leaders) as [FpNationId, number][]) into.leaders[nation] = (into.leaders[nation] ?? 0) + n;
  into.nazgul += from.nazgul;
  into.companions.push(...from.companions.filter((c) => !into.companions.includes(c)));
  into.minions.push(...from.minions.filter((m) => !into.minions.includes(m)));
}

/** Where the characters of an army are now. */
export function noteWhere(state: WotrState, army: ArmyStack | null, regionId: string): void {
  for (const c of army?.companions ?? []) state.companions[c].regionId = regionId;
  for (const m of army?.minions ?? []) state.minions[m].regionId = regionId;
}

/** After losses and marches: no empty armies, and no siege without besiegers. */
export function tidyRegion(state: WotrState, regionId: string): void {
  const reg = state.regions[regionId]!;
  for (const key of ['army', 'besiegedArmy'] as const) {
    const stack = reg[key];
    if (!stack) continue;
    stack.units = stack.units.filter((u) => u.regular + u.elite > 0);
    if (stack.units.length > 0) continue;
    // Leaders do not stay without soldiers. Everybody with a name does.
    reg.freeCompanions.push(...stack.companions);
    reg.loneNazgul += stack.nazgul;
    reg.loneMinions.push(...stack.minions);
    reg[key] = null;
  }
  const inside = reg.besiegedArmy;
  if (inside && (!reg.army || reg.army.side === inside.side)) {
    reg.besiegedArmy = null;
    if (reg.army) mergeInto(reg.army, inside);
    else reg.army = inside;
    dropAboveTen(state, reg.army);
  }
  // Whoever stands beside an army of the same side is part of it.
  if (reg.army?.side === 'fp') {
    reg.army.companions.push(...reg.freeCompanions);
    reg.freeCompanions = [];
  } else if (reg.army) {
    reg.army.nazgul += reg.loneNazgul;
    reg.army.minions.push(...reg.loneMinions);
    reg.loneNazgul = 0;
    reg.loneMinions = [];
  }
}

/** Not more than 10 units in a region. The others may come back later. */
export function dropAboveTen(state: WotrState, army: ArmyStack, limit = 10): number {
  let dropped = 0;
  while (getArmyUnitCount(army) > limit) {
    const group = army.units.find((u) => u.regular > 0) ?? army.units.find((u) => u.elite > 0)!;
    const kind = group.regular > 0 ? 'regular' : 'elite';
    group[kind] -= 1;
    state.reserves[group.nation][kind] += 1;
    dropped += 1;
  }
  army.units = army.units.filter((u) => u.regular + u.elite > 0);
  return dropped;
}

/** Everybody in this army is lost, characters too. Shadow units and Nazgûl can be recruited again. */
export function wipeOut(state: WotrState, army: ArmyStack): void {
  if (army.side === 'shadow') state.reserves.sauron.leader += army.nazgul;
  for (const who of [...army.companions, ...army.minions]) fall(state, who);
  Object.assign(army, emptyStack(army.side));
}

/** Takes a character off the map, out of whatever army it is in. */
export function lift(state: WotrState, who: CompanionId | MinionId): void {
  for (const reg of Object.values(state.regions)) {
    for (const army of [reg.army, reg.besiegedArmy]) {
      if (!army) continue;
      army.companions = army.companions.filter((c) => c !== who);
      army.minions = army.minions.filter((m) => m !== who);
    }
    reg.freeCompanions = reg.freeCompanions.filter((c) => c !== who);
    reg.loneMinions = reg.loneMinions.filter((m) => m !== who);
  }
}

/** A character is out of the game. */
export function fall(state: WotrState, who: CompanionId | MinionId): void {
  lift(state, who);
  const now = state.companions[who as CompanionId] ?? state.minions[who as MinionId];
  now.status = 'eliminated';
  now.regionId = null;
  if (who === 'gandalf_grey') state.gandalfGreyFell = true;
}

/** Sets a character down, with the army of its side if there is one. `inside` is for a stronghold under siege. */
export function setDown(state: WotrState, who: CompanionId | MinionId, regionId: string, inside = false): void {
  lift(state, who);
  const reg = state.regions[regionId]!;
  const companion = who in COMPANIONS;
  const side: Side = companion ? 'fp' : 'shadow';
  const army = inside && reg.besiegedArmy?.side === side ? reg.besiegedArmy : reg.army?.side === side ? reg.army : null;
  if (companion) (army ? army.companions : reg.freeCompanions).push(who as CompanionId);
  else (army ? army.minions : reg.loneMinions).push(who as MinionId);
  const now = state.companions[who as CompanionId] ?? state.minions[who as MinionId];
  now.status = 'on_map';
  now.regionId = regionId;
}

/** Nazgûl without a name, in a region: alone or with an army. */
export function nazgulInRegion(state: WotrState, regionId: string): number {
  const reg = state.regions[regionId];
  if (!reg) return 0;
  return reg.loneNazgul + (reg.army?.side === 'shadow' ? reg.army.nazgul : 0) + (reg.besiegedArmy?.side === 'shadow' ? reg.besiegedArmy.nazgul : 0);
}

export function takeNazgul(state: WotrState, regionId: string, n = 1): void {
  const reg = state.regions[regionId]!;
  for (let i = 0; i < n; i++) {
    if (reg.loneNazgul > 0) reg.loneNazgul -= 1;
    else {
      const army = [reg.army, reg.besiegedArmy].find((a) => a?.side === 'shadow' && a.nazgul > 0);
      if (army) army.nazgul -= 1;
    }
  }
}

export function setNazgul(state: WotrState, regionId: string, n = 1): void {
  const reg = state.regions[regionId]!;
  if (reg.army?.side === 'shadow') reg.army.nazgul += n;
  else if (reg.besiegedArmy?.side === 'shadow') reg.besiegedArmy.nazgul += n;
  else reg.loneNazgul += n;
}

/** All regions with an army of this side that is not locked in by a siege. */
export const armiesOf = (state: WotrState, side: Side): string[] =>
  REGIONS.filter((r) => state.regions[r.id]!.army?.side === side).map((r) => r.id);

/** No enemy units, and no city, town or stronghold in enemy hands. */
export function isFree(state: WotrState, side: Side, regionId: string): boolean {
  const reg = state.regions[regionId]!;
  const def = REGION_BY_ID[regionId]!;
  if (reg.army && reg.army.side !== side) return false;
  if (reg.besiegedArmy && reg.besiegedArmy.side !== side) return true;
  return !def.settlement || def.settlement === 'fortification' || reg.control === side;
}

/** An army may march in: free, or a settlement of the enemy without any units. */
export function isOpenForArmy(state: WotrState, side: Side, regionId: string): boolean {
  const reg = state.regions[regionId]!;
  return !(reg.army && reg.army.side !== side);
}

/** A card can recruit here: also behind the walls of a stronghold under siege, but never where the enemy rules. */
export function canRecruitIn(state: WotrState, side: Side, regionId: string): boolean {
  const reg = state.regions[regionId]!;
  return isFree(state, side, regionId) || reg.besiegedArmy?.side === side;
}

/** Steps from one region to another over open borders. */
export function getShortestDistance(fromId: string, toId: string): number {
  return distancesFrom(fromId)[toId] ?? 99;
}

const distances = new Map<string, Record<string, number>>();
export function distancesFrom(fromId: string): Record<string, number> {
  const known = distances.get(fromId);
  if (known) return known;
  const dist: Record<string, number> = { [fromId]: 0 };
  const queue = [fromId];
  for (let at = queue.shift(); at; at = queue.shift()) {
    for (const next of REGION_BY_ID[at]?.neighbors ?? []) {
      if (dist[next] !== undefined) continue;
      dist[next] = dist[at]! + 1;
      queue.push(next);
    }
  }
  distances.set(fromId, dist);
  return dist;
}

// ---- Nations ----

type Why = 'companion' | 'declared' | 'attack' | 'entered' | 'card';

export const onTable = (state: WotrState, side: Side, cardId: string): boolean => state.players[side].tableCards.includes(cardId);

export function discardFromTable(state: WotrState, side: Side, cardId: string, why?: string): void {
  const p = state.players[side];
  if (!p.tableCards.includes(cardId)) return;
  p.tableCards = p.tableCards.filter((id) => id !== cardId);
  p.discard.push(cardId);
  if (why) addLog(state, side, 'event', why);
}

/** The nation joins the fight. Without this it never goes to war. */
export function activateNation(state: WotrState, nation: NationId, why: Why, regionId?: string): boolean {
  const pol = state.politics[nation];
  if (pol.active) return false;
  if (nation === 'rohan' && onTable(state, 'shadow', TABLE.wormtongue)) {
    const throne = regionId === 'edoras' || regionId === 'helms_deep';
    if (!(why === 'companion' || ((why === 'declared' || why === 'attack') && throne))) return false;
  }
  pol.active = true;
  addLog(state, pol.side, 'politics', `${capital(nationName(nation))} ${isPlural(nation) ? 'are' : 'is'} active now and can go to war.`);
  if (nation === 'rohan') discardFromTable(state, 'shadow', TABLE.wormtongue, 'Rohan is awake: Wormtongue leaves the table.');
  return true;
}

/** Closer to war. A nation that is not active stops one step before it. */
export function advanceNationStep(state: WotrState, nation: NationId, steps = 1, why: Why | 'die' = 'card'): number {
  const pol = state.politics[nation];
  let done = 0;
  while (done < steps && pol.step > 0 && !(pol.step === 1 && !pol.active)) {
    pol.step = (pol.step - 1) as 0 | 1 | 2 | 3;
    done += 1;
  }
  if (done === 0) return 0;
  addLog(state, pol.side, 'politics', pol.step === 0
    ? `${capital(nationName(nation))} ${isPlural(nation) ? 'are at war now: they' : 'is at war now: it'} can attack and recruit.`
    : `${capital(nationName(nation))} ${isPlural(nation) ? 'move' : 'moves'} closer to war: ${count(pol.step, 'step')} to go.`);
  if (pol.side === 'fp' && (why === 'attack' || why === 'companion')) {
    discardFromTable(state, 'shadow', TABLE.threats, 'Threats and Promises leaves the table: a nation has seen through it.');
  }
  return done;
}

/** A companion who wakes up a nation has arrived in one of its cities or strongholds. */
export function companionArrives(state: WotrState, who: CompanionId, regionId: string): void {
  const def = REGION_BY_ID[regionId]!;
  if (!def.nation || NATION_META[def.nation].side !== 'fp' || (def.settlement !== 'city' && def.settlement !== 'stronghold')) return;
  if (state.regions[regionId]!.control !== 'fp') return;
  const own: Partial<Record<CompanionId, NationId>> = { legolas: 'elves', gimli: 'dwarves', boromir: 'gondor' };
  if (own[who] && own[who] !== def.nation) return;
  activateNation(state, def.nation, 'companion', regionId);
}

export function recomputeMilitaryVp(state: WotrState): void {
  const points = (side: Side) =>
    REGIONS.reduce((sum, r) => sum + (r.vp > 0 && r.nativeSide === otherSide(side) && state.regions[r.id]?.control === side ? r.vp : 0), 0);
  state.fpMilitaryVp = points('fp');
  state.shadowMilitaryVp = points('shadow');
}

/** An army has come into this region: it wakes up the nation, and takes a settlement that nobody defends. */
export function enterRegion(state: WotrState, side: Side, regionId: string): boolean {
  const def = REGION_BY_ID[regionId]!;
  tidyRegion(state, regionId);
  const reg = state.regions[regionId]!;
  const foreign = def.nation !== null && NATION_META[def.nation].side !== side;
  if (foreign) activateNation(state, def.nation!, 'entered', regionId);
  if (!def.settlement || def.settlement === 'fortification' || reg.besiegedArmy || reg.control === side) return false;
  reg.control = side;
  recomputeMilitaryVp(state);
  addLog(state, side, 'military', `{${side}} [take|takes] ${placeName(regionId)}${def.vp && def.nativeSide !== side ? `: ${count(def.vp, 'point')}` : ''}.`);
  if (foreign) advanceNationStep(state, def.nation!, 1, 'entered');
  return true;
}

// ---- The end, and whose turn it is ----

function win(state: WotrState, side: Side, kind: NonNullable<WotrState['victoryKind']>, reason: string): void {
  state.winner = side;
  state.victoryKind = kind;
  state.phase = 'game_over';
  state.winReason = reason;
  addLog(state, side, 'ring', `{${side}} [win|wins]. ${reason}`);
}

export function checkRingVictoryOrDefeat(state: WotrState): boolean {
  if (state.winner) return true;
  const { corruption, mordorStep } = state.fellowship;
  if (corruption >= 12) win(state, 'shadow', 'ring_corrupted', 'The Ring-bearers have 12 Corruption. They cannot resist the Ring any more.');
  else if (mordorStep !== null && mordorStep >= 5) win(state, 'fp', 'ring_destroyed', 'The Ring falls into the fire of Mount Doom.');
  return state.winner !== null;
}

/** 4 dice, and one more for each of Aragorn and Gandalf the White. The Shadow has 7, and one more for each minion. */
export function getDiceCountForSide(state: WotrState, side: Side): number {
  const inPlay = side === 'fp'
    ? [state.companions.aragorn, state.companions.gandalf_white]
    : [state.minions.saruman, state.minions.witch_king, state.minions.mouth_of_sauron];
  return (side === 'fp' ? 4 : 7) + inPlay.filter((c) => c.status === 'on_map').length;
}

export const getUnusedDice = (state: WotrState, side: Side) => state.dice.filter((d) => d.side === side && !d.used && !d.inHuntBox);

/** Nothing else is open, so the side whose turn it is can use a die. */
export const canStartAction = (state: WotrState): boolean =>
  state.phase === 'action_resolution' && !state.secondMarch && !state.pendingChoice && !state.freeCard && !state.pendingHandDiscardSide;

/** The die, if its owner can use it now. */
export function readyDie(state: WotrState, dieId: string, fits: (face: ActionDieFace) => boolean): ActionDie | null {
  if (!canStartAction(state)) return null;
  const die = getUnusedDice(state, state.activeSide).find((d) => d.id === dieId);
  return die && fits(die.face) ? die : null;
}

export function drawCard(state: WotrState, side: Side, kind: 'strategy' | 'character'): string | null {
  const p = state.players[side];
  const id = (kind === 'strategy' ? p.strategyDeck : p.characterDeck).shift();
  if (!id) return null;
  p.hand.push(id);
  return id;
}

/** Cards on the table whose reason is gone. */
function clearTable(state: WotrState): void {
  const { companions } = state.fellowship;
  const gone = (side: Side, id: string, isGone: boolean, why: string) => {
    if (isGone && onTable(state, side, id)) discardFromTable(state, side, id, why);
  };
  gone('fp', TABLE.axeAndBow, !companions.includes('gimli') && !companions.includes('legolas'), 'Axe and Bow leaves the table: Gimli and Legolas are not with the Fellowship any more.');
  gone('fp', TABLE.hornOfGondor, !companions.includes('boromir'), 'Horn of Gondor leaves the table: Boromir is not with the Fellowship any more.');
  gone('fp', TABLE.staff, !companions.includes('gandalf_grey'), 'Wizard’s Staff leaves the table: Gandalf the Grey is not with the Fellowship any more.');
  gone('shadow', TABLE.denethor, state.regions.minas_tirith!.besiegedArmy?.side !== 'fp', 'Denethor’s Folly leaves the table: Minas Tirith is not under siege any more.');
  const sarumanFell = state.minions.saruman.status === 'eliminated';
  gone('shadow', TABLE.palantir, sarumanFell, 'The Palantír of Orthanc leaves the table with Saruman.');
  gone('shadow', TABLE.wormtongue, sarumanFell, 'Wormtongue leaves the table with Saruman.');
}

/** Somebody still has to decide something before the action is over. */
const isOpen = (state: WotrState): boolean =>
  Boolean(state.pendingHunt || state.pendingTile || state.battle || state.pendingChoice || state.secondMarch || state.freeCard || state.phase === 'fellowship_found');

/** More than 6 cards: the oldest rule of the hand comes before anything else. */
function askToDiscard(state: WotrState): boolean {
  const side = (['fp', 'shadow'] as const).find((s) => state.players[s].hand.length > 6);
  state.pendingHandDiscardSide = side ?? null;
  if (side) state.activeSide = side;
  return Boolean(side);
}

/** The action is over: the other side is next, or whoever still has dice. */
export function advanceActionTurn(state: WotrState): void {
  clearTable(state);
  if (checkRingVictoryOrDefeat(state) || isOpen(state)) return;
  state.phase = 'action_resolution';
  const mover = state.activeSide;
  if (askToDiscard(state)) {
    state.actionBy = mover;
    return;
  }
  const by = state.actionBy ?? mover;
  state.actionBy = null;
  state.ringUsedThisTurn = false;
  const other = otherSide(by);
  if (getUnusedDice(state, other).length > 0) state.activeSide = other;
  else if (getUnusedDice(state, by).length > 0) state.activeSide = by;
  else finishActionResolutionPhase(state);
}

function finishActionResolutionPhase(state: WotrState): void {
  const f = state.fellowship;
  if (f.mordorStep !== null && f.triedIn !== state.round) {
    f.corruption += 1;
    did(state, 'shadow', 'hunt', `The Fellowship waited in Mordor for a whole round. That is 1 Corruption: ${f.corruption} of 12.`);
    if (checkRingVictoryOrDefeat(state)) return;
  }
  recomputeMilitaryVp(state);
  if (state.shadowMilitaryVp >= 10) {
    win(state, 'shadow', 'shadow_military', `The Shadow holds cities and strongholds worth ${state.shadowMilitaryVp} points. 10 are enough.`);
  } else if (state.fpMilitaryVp >= 4) {
    win(state, 'fp', 'fp_military', `The Free Peoples hold cities and strongholds of the Shadow worth ${state.fpMilitaryVp} points. 4 are enough.`);
  } else beginNextRound(state);
}

function beginNextRound(state: WotrState): void {
  state.round += 1;
  state.dice = [];
  state.ringUsedThisTurn = false;
  state.huntAllocatedThisRound = 0;
  for (const side of ['fp', 'shadow'] as const) {
    state.players[side].drawn = (['strategy', 'character'] as const).map((kind) => drawCard(state, side, kind)).filter((id) => id !== null);
  }
  addLog(state, 'system', 'system', `Round ${state.round} begins. Both sides draw 2 cards.`);
  tellStory(state, { kind: 'round', round: state.round });
  state.phase = 'recover_and_draw';
  if (askToDiscard(state)) return;
  state.phase = 'fellowship_phase';
  state.activeSide = 'fp';
}

/** Puts a card out of the hand away, because there are more than 6. */
export function discardExcessCard(state: WotrState, side: Side, cardId: string): WotrState {
  if (state.pendingHandDiscardSide !== side || !state.players[side].hand.includes(cardId)) return state;
  const next = cloneWotr(state);
  const p = next.players[side];
  p.hand = p.hand.filter((id) => id !== cardId);
  p.discard.push(cardId);
  addLog(next, side, 'event', `{${side}} [put|puts] a card away, because 6 are the limit.`);
  if (askToDiscard(next)) return next;
  if (next.phase === 'recover_and_draw') {
    next.phase = 'fellowship_phase';
    next.activeSide = 'fp';
  } else advanceActionTurn(next);
  return next;
}
