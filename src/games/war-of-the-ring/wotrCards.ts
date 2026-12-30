import { nextStateRandom, shuffleArray } from '../../hub/random';
import { EVENT_CARD_BY_ID } from './cardsData';
import { COMPANIONS, REGIONS, REGION_BY_ID } from './mapData';
import { applyHitsToArmy, join } from './wotrBattle';
import {
  FP_NATIONS, SHADOW_NATIONS, TABLE, activateNation, addLeader, addLog, addUnitsToStack, advanceActionTurn, advanceNationStep, armiesOf, canRecruitIn, canStartAction,
  capital, characterName, cloneWotr, companionArrives, count, did, describeArmy, discardFromTable, distancesFrom, drawCard, eliteCount, ensureArmyStack,
  fall, getArmyUnitCount, getUnusedDice, isFree, lift, nationName, nationUnits, nazgulInRegion, nazgulLeadership, onTable, otherSide, placeName, randInt, readyDie, rollD6,
  rollDice, setDown, setNazgul, storyOf, takeNazgul, tellStory, tidyRegion, unitWord,
} from './wotrCore';
import { answerHuntChoice, chooseGuide, drawTile, reveal, rollSearch, stepFellowship } from './wotrHunt';
import { attackParty, attackTargets, marchArmy, marchWays, marchWords, openBattle } from './wotrMarch';
import type { ActionDie, ArmyStack, CompanionId, FpNationId, HuntTile, MinionId, NationId, Side, StoryEvent, WotrState } from './types';

/*
 * What the 96 event cards do. A card asks its questions first, and only then something happens by chance: so a
 * player can always go back. Each rule reads like the text of the card.
 */

export interface CardOption {
  id: string;
  label: string;
  note?: string;
  regionId?: string;
}

export interface CardQuestion {
  text: string;
  options: CardOption[];
  /** What the computer answers. */
  pick: string;
}

/** Thrown to stop a card at a question that nobody has answered yet. */
class Unanswered {
  constructor(readonly question: CardQuestion) {}
}

interface Play {
  s: WotrState;
  side: Side;
  /** The player’s own places in a text. */
  me: string;
  ask: (text: string, options: CardOption[], pick?: string) => string;
  /** One line about what has changed. */
  say: (text: string, ...at: string[]) => void;
  roll: (n: number, target: number) => number;
  /** A search, a battle or a question of the other side ends the action by itself. */
  handOver: () => void;
}

interface CardRule {
  /** Why it cannot be played now. */
  problem?: (s: WotrState) => string | null;
  /** Stays on the table. */
  stays?: boolean;
  play: (p: Play) => void;
}

// ---- Helpers ----

const units = (n: number) => count(n, 'unit');
const place = (id: string): CardOption => ({ id, label: capital(placeName(id)), regionId: id });
const places = (ids: readonly string[]) => ids.map(place);
const HAS_WALLS = ['city', 'town', 'stronghold'];

/** Asks only if there is something to choose. */
function choose(p: Play, text: string, options: CardOption[], pick?: string): string {
  return options.length === 1 ? options[0]!.id : p.ask(text, options, pick);
}

interface Recruits { unit?: number; regular?: number; elite?: number; leader?: number }

/** Troops of a nation come to a region, as many as there are in the reserve. */
function recruit(p: Play, nation: NationId, regionId: string, { unit = 0, regular = 0, elite = 0, leader = 0 }: Recruits): void {
  const { s } = p;
  const reserve = s.reserves[nation];
  let regulars = regular;
  let elites = elite;
  for (let i = 0; i < unit; i++) {
    const left = { regular: reserve.regular - regulars, elite: reserve.elite - elites };
    const kinds = (['elite', 'regular'] as const).filter((k) => left[k] > 0);
    if (kinds.length === 0) break;
    const kind = choose(p, `Which unit comes to ${placeName(regionId)}?`, kinds.map((k) => ({ id: k, label: `1 ${unitWord(k, nation)}`, note: k === 'elite' ? 'Stands 2 hits.' : 'Stands 1 hit.' })));
    if (kind === 'elite') elites += 1;
    else regulars += 1;
  }
  const reg = s.regions[regionId]!;
  const army = ensureArmyStack(reg, p.side);
  // Behind the walls of a siege there is only room for 5.
  const room = Math.max(0, (army === reg.besiegedArmy ? 5 : 10) - getArmyUnitCount(army));
  elites = Math.min(elites, reserve.elite, room);
  regulars = Math.min(regulars, reserve.regular, room - elites);
  const leaders = Math.min(leader, reserve.leader);
  reserve.elite -= elites;
  reserve.regular -= regulars;
  addUnitsToStack(army, nation, regulars, elites);
  // Leaders of the Free Peoples do not stand anywhere without soldiers.
  const lead = getArmyUnitCount(army) > 0 || p.side === 'shadow' ? leaders : 0;
  reserve.leader -= lead;
  addLeader(army, nation, lead);
  tidyRegion(s, regionId);
  const come = [
    ...(elites ? [`${elites} ${unitWord('elite', nation, elites)}`] : []), ...(regulars ? [`${regulars} ${unitWord('regular', nation, regulars)}`] : []),
    ...(lead ? [`${lead} ${unitWord('leader', nation, lead)}`] : []),
  ];
  p.say(come.length === 0 ? (room === 0 ? `There is no room for more units in ${placeName(regionId)}.` : `Nobody is left in the reserve of ${nationName(nation)}.`) : `${come.join(', ')} of ${nationName(nation)} in ${placeName(regionId)}.`, regionId);
}

function draw(p: Play, n: number): void {
  let drawn = 0;
  for (let i = 0; i < n; i++) if (drawCard(p.s, p.side, 'strategy')) drawn += 1;
  p.say(drawn > 0 ? `{${p.side}} [draw|draws] ${count(drawn, 'Strategy card')}.` : 'The Strategy deck is empty.');
}

/** Troops for fixed places, and maybe cards. A place that the enemy holds gets nobody. */
function recruits(side: Side, nation: NationId, ids: readonly string[], troops: Recruits, cards = 0): CardRule {
  return {
    problem: (s) => (cards > 0 || ids.some((id) => canRecruitIn(s, side, id)) ? null : `${capital(placeName(ids[0]!))} is not free.`),
    play: (p) => {
      for (const id of ids) {
        if (canRecruitIn(p.s, side, id)) recruit(p, nation, id, troops);
        else p.say(`Nobody comes to ${placeName(id)}: it is not free.`);
      }
      if (cards) draw(p, cards);
    },
  };
}

const needsWar = (s: WotrState, nation: NationId) => (s.politics[nation].step === 0 ? null : `${capital(nationName(nation))} must be at war.`);
const needsAllAtWar = (s: WotrState) => (SHADOW_NATIONS.every((n) => s.politics[n].step === 0) ? null : 'All nations of the Shadow must be at war.');
const inPlay = (s: WotrState, who: MinionId) => s.minions[who].status === 'on_map';
const needsMinion = (s: WotrState, who: MinionId) => (inPlay(s, who) ? null : `${capital(characterName(who))} must be in play.`);
const first = (...problems: (string | null)[]) => problems.find((x) => x !== null) ?? null;

/** Every army of a side with the region it stands in. The besieged ones too, if they count. */
function armies(s: WotrState, side: Side, besieged = false): { id: string; army: ArmyStack }[] {
  return REGIONS.flatMap(({ id }) => {
    const reg = s.regions[id]!;
    return [reg.army, besieged ? reg.besiegedArmy : null].flatMap((army) => (army?.side === side && getArmyUnitCount(army) > 0 ? [{ id, army }] : []));
  });
}

const armyOption = ({ id, army }: { id: string; army: ArmyStack }): CardOption => ({ ...place(id), note: capital(describeArmy(army)) });

/** Hits by a card: units fall, and if nobody is left the leaders are gone. */
function strikeAt(p: Play, regionId: string, side: Side, hits: number): void {
  const reg = p.s.regions[regionId]!;
  const army = [reg.army, reg.besiegedArmy].find((a) => a?.side === side)!;
  const lost = applyHitsToArmy(p.s, army, hits);
  const gone = getArmyUnitCount(army) === 0;
  p.say(`${count(hits, 'hit')} on the army in ${placeName(regionId)}${gone ? ': it is gone.' : lost < hits && hits > 0 ? ', and an Elite becomes a Regular.' : '.'}`, regionId);
  tidyRegion(p.s, regionId);
}

// ---- Companions ----

/** The companion with the best level carries the whole group. */
const reachOf = (who: readonly CompanionId[], ride: number): number => Math.max(...who.map((c) => Math.max(COMPANIONS[c].level, c === 'gandalf_white' ? 4 : 0, ride)));

function companionPlaces(s: WotrState, from: string, steps: number, { behindWalls = false } = {}): string[] {
  const dist = distancesFrom(from);
  return REGIONS.map((r) => r.id)
    .filter((id) => dist[id] !== undefined && dist[id]! <= steps && (s.regions[id]!.army?.side !== 'shadow' || (behindWalls && s.regions[id]!.besiegedArmy?.side === 'fp')))
    .sort((a, b) => dist[a]! - dist[b]!);
}

function sendCompanion(p: Play, who: readonly CompanionId[], to: string): void {
  for (const c of who) {
    setDown(p.s, c, to, true);
    p.s.fellowship.companions = p.s.fellowship.companions.filter((x) => x !== c);
  }
  chooseGuide(p.s);
  tidyRegion(p.s, to);
  p.say(`${capital(who.map(characterName).join(' and '))} ${who.length === 1 ? 'goes' : 'go'} to ${placeName(to)}.`, to);
  for (const c of who) companionArrives(p.s, c, to);
}

const COMPANION_MOVES = (s: WotrState): CompanionId[] =>
  (Object.keys(COMPANIONS) as CompanionId[]).filter((c) => s.companions[c].status === 'on_map' && COMPANIONS[c].level > 0);

const besiegedIn = (s: WotrState, who: CompanionId): boolean => {
  const at = s.companions[who].regionId;
  return Boolean(at && s.regions[at]!.besiegedArmy?.companions.includes(who));
};

/** Any or all companions on the map move once each. */
function moveCompanions(p: Play, goals: readonly string[] = []): void {
  const free = new Set(COMPANION_MOVES(p.s).filter((c) => !besiegedIn(p.s, c)));
  while (free.size > 0) {
    const list = [...free];
    const useful = list.find((c) => goals.some((g) => companionPlaces(p.s, p.s.companions[c].regionId!, reachOf([c], 0)).includes(g)) && !goals.includes(p.s.companions[c].regionId!));
    const who = p.ask('Who moves?', [...list.map((c) => ({ id: c, label: COMPANIONS[c].name, note: `In ${placeName(p.s.companions[c].regionId!)}` })), { id: 'done', label: 'Nobody else' }], useful ?? 'done');
    if (who === 'done') return;
    const c = who as CompanionId;
    const from = p.s.companions[c].regionId!;
    const to = companionPlaces(p.s, from, reachOf([c], 0)).filter((id) => id !== from);
    sendCompanion(p, [c], p.ask(`Where does ${characterName(c)} go?`, places(to), to.find((id) => goals.includes(id))));
    free.delete(c);
  }
}

/** One companion or a group: out of the Fellowship, or on the map. */
function sendGroup(p: Play, { extra = 0, ride = 0, onMap = false, behindWalls = false, optional = false }: { extra?: number; ride?: number; onMap?: boolean; behindWalls?: boolean; optional?: boolean }): void {
  const f = p.s.fellowship;
  const inside = f.mordorStep === null ? f.companions : [];
  const outside = onMap ? COMPANION_MOVES(p.s) : [];
  if (inside.length + outside.length === 0) return;
  // Merry and Pippin are the least use as guides, and wake up nations as well as anybody.
  const pick = [...inside].sort((a, b) => COMPANIONS[a].level - COMPANIONS[b].level || (a === f.guideId ? 1 : -1))[0] ?? outside[0]!;
  const leader = p.ask(onMap ? 'Who goes?' : 'Who leaves the Fellowship?', [
    ...inside.map((c) => ({ id: c, label: COMPANIONS[c].name, note: onMap ? 'With the Fellowship' : undefined })),
    ...outside.map((c) => ({ id: c, label: COMPANIONS[c].name, note: `In ${placeName(p.s.companions[c].regionId!)}` })),
    ...(optional ? [{ id: 'none', label: 'Nobody' }] : []),
  ], optional && f.companions.length < 3 ? 'none' : pick) as CompanionId | 'none';
  if (leader === 'none') return;
  const group: CompanionId[] = [leader];
  const from = inside.includes(leader) ? null : p.s.companions[leader].regionId!;
  for (;;) {
    const more = (from === null ? inside : outside.filter((c) => p.s.companions[c].regionId === from)).filter((c) => !group.includes(c));
    if (more.length === 0) break;
    const next = p.ask(`Does somebody go with ${characterName(group[0]!)}?`, [{ id: 'done', label: group.length === 1 ? 'No, alone' : 'Nobody else' }, ...more.map((c) => ({ id: c, label: COMPANIONS[c].name }))], 'done');
    if (next === 'done') break;
    group.push(next as CompanionId);
  }
  const start = from ?? f.regionId;
  const steps = reachOf(group, ride) + extra + (from === null ? f.progress : 0);
  const to = companionPlaces(p.s, start, steps, { behindWalls }).filter((id) => id !== start || from === null);
  sendCompanion(p, group, p.ask(`Where ${group.length === 1 ? `does ${characterName(group[0]!)}` : 'do they'} go?`, places(to), bestStop(p.s, to, group)));
}

/** A city or stronghold of a nation that still sleeps, or an army that can use a captain. */
function bestStop(s: WotrState, to: readonly string[], group: readonly CompanionId[]): string {
  const own: Partial<Record<CompanionId, NationId>> = { legolas: 'elves', gimli: 'dwarves', boromir: 'gondor' };
  const wakes = (id: string) => {
    const { nation, settlement } = REGION_BY_ID[id]!;
    return Boolean(nation && !s.politics[nation].active && s.regions[id]!.control === 'fp' && (settlement === 'city' || settlement === 'stronghold') && group.some((c) => !own[c] || own[c] === nation));
  };
  const strong = (id: string) => getArmyUnitCount(s.regions[id]!.army?.side === 'fp' ? s.regions[id]!.army : null);
  return to.find((id) => wakes(id) && REGION_BY_ID[id]!.nation === 'gondor') ?? to.find(wakes) ?? [...to].sort((a, b) => strong(b) - strong(a))[0]!;
}

const heal = (p: Play, n: number): void => {
  const f = p.s.fellowship;
  const less = Math.min(n, f.corruption);
  f.corruption -= less;
  p.say(less > 0 ? `${less} Corruption less: now ${f.corruption}.` : 'There is no Corruption to heal.');
};
const hurt = (p: Play, n: number): void => {
  p.s.fellowship.corruption += n;
  p.say(n > 0 ? `The Fellowship takes ${n} Corruption: ${Math.min(12, p.s.fellowship.corruption)} of 12.` : 'The Fellowship takes no Corruption.');
};
const needsCorruption = (s: WotrState) => (s.fellowship.corruption > 0 ? null : 'The Ring-bearers have no Corruption.');

/** Strider or Aragorn, whoever is on the map. */
const ranger = (s: WotrState): CompanionId | null => (['aragorn', 'strider'] as const).find((c) => s.companions[c].status === 'on_map') ?? null;
const armyAt = (s: WotrState, who: CompanionId): ArmyStack | null => {
  const reg = s.regions[s.companions[who].regionId ?? '']; 
  return [reg?.army, reg?.besiegedArmy].find((a) => a?.companions.includes(who)) ?? null;
};
const landOf = (s: WotrState, who: CompanionId): NationId | null => REGION_BY_ID[s.companions[who].regionId ?? '']?.nation ?? null;

// ---- Tiles ----

const TILES: Record<string, Pick<HuntTile, 'damage' | 'reveal' | 'stop' | 'label'>> = {
  fp_character_01: { damage: 0, reveal: false, stop: false, label: '0' },
  fp_character_02: { damage: 0, reveal: false, stop: false, label: '0' },
  fp_character_03: { damage: -2, reveal: false, stop: false, label: '−2' },
  fp_character_04: { damage: -1, reveal: false, stop: false, label: '−1' },
  sh_character_01: { damage: 'shelob', reveal: false, stop: true, label: 'A die' },
  sh_character_02: { damage: 'eye', reveal: true, stop: true, label: 'Eye' },
  sh_character_03: { damage: 3, reveal: false, stop: true, label: '3' },
  sh_character_04: { damage: 1, reveal: true, stop: true, label: '1' },
};

const tile = (cardId: string): CardRule => ({
  play: ({ s, side, say }) => {
    const special: HuntTile = { id: `sp_${cardId}`, side: side === 'fp' ? 'fp_special' : 'shadow_special', ...TILES[cardId]! };
    if (s.fellowship.mordorStep === null) {
      s.huntAside = [...(s.huntAside ?? []), special];
      say('A special Hunt tile waits for Mordor.');
    } else {
      s.huntPool = shuffleArray([...s.huntPool, special], () => nextStateRandom(s));
      say('A special tile joins the hunt.');
    }
  },
});

// ---- Nazgûl ----

const nestsOf = (s: WotrState): string[] => REGIONS.map((r) => r.id).filter((id) => nazgulInRegion(s, id) > 0);

/** Nazgûl fly anywhere, but not to a stronghold of the Free Peoples that is not under siege. */
const nazgulMayLand = (s: WotrState, id: string): boolean =>
  !(REGION_BY_ID[id]!.settlement === 'stronghold' && s.regions[id]!.control === 'fp' && !s.regions[id]!.besiegedArmy && s.regions[id]!.army?.side !== 'shadow');

function moveNazgul(p: Play, goal?: string): void {
  const { s } = p;
  const gone = new Map<string, number>();
  let king = inPlay(s, 'witch_king');
  const wants = () => goal !== undefined && nazgulMayLand(s, goal) && nazgulInRegion(s, goal) === 0;
  for (;;) {
    const nests = nestsOf(s).filter((id) => nazgulInRegion(s, id) - (gone.get(id) ?? 0) > 0);
    const kingAt = s.minions.witch_king.regionId;
    if (nests.length === 0 && !king) return;
    const far = goal ? nests.filter((id) => id !== goal).sort((a, b) => distancesFrom(goal)[a]! - distancesFrom(goal)[b]!)[0] : undefined;
    const from = p.ask('Which Nazgûl flies?', [
      ...nests.map((id) => ({ id, label: `From ${placeName(id)}`, note: `${nazgulInRegion(s, id) - (gone.get(id) ?? 0)} there`, regionId: id })),
      ...(king && kingAt ? [{ id: 'witch_king', label: 'The Witch-king', note: `In ${placeName(kingAt)}` }] : []),
      { id: 'done', label: 'Nobody else' },
    ], wants() && far ? far : 'done');
    if (from === 'done') return;
    const start = from === 'witch_king' ? kingAt! : from;
    const to = p.ask(`Where does ${from === 'witch_king' ? 'the Witch-king' : 'it'} fly?`, places(REGIONS.map((r) => r.id).filter((id) => id !== start && nazgulMayLand(s, id))), goal);
    if (from === 'witch_king') {
      setDown(s, 'witch_king', to);
      king = false;
    } else {
      takeNazgul(s, from);
      setNazgul(s, to);
      gone.set(to, (gone.get(to) ?? 0) + 1);
    }
    p.say(`${from === 'witch_king' ? 'The Witch-king' : 'A Nazgûl'} flies from ${placeName(start)} to ${placeName(to)}.`, start, to);
  }
}

const hasNazgul = (s: WotrState, id: string): boolean => nazgulInRegion(s, id) > 0 || s.minions.witch_king.regionId === id;
const needsNazgulOnMap = (s: WotrState) => (nestsOf(s).length > 0 || inPlay(s, 'witch_king') ? null : 'You have no Nazgûl on the map.');

// ---- The Fellowship as a target ----

const notSheltered = (s: WotrState) => {
  const def = REGION_BY_ID[s.fellowship.regionId]!;
  const sheltered = s.fellowship.mordorStep === null && def.settlement !== null && HAS_WALLS.includes(def.settlement) && def.nativeSide === 'fp' && s.regions[def.id]!.control === 'fp';
  return sheltered ? `The Fellowship is safe in ${placeName(def.id)}.` : null;
};
const hasMoved = (s: WotrState) => (s.fellowship.mordorStep !== null ? 'The Fellowship is in Mordor.' : s.fellowship.progress > 0 ? null : 'The Fellowship has not moved since it was last seen.');
const isFound = (s: WotrState) => (s.fellowship.revealed ? null : 'The Fellowship is hidden.');

const patrol = (cardId: string, rule: { ringOnly?: boolean; companionFirst?: boolean } = {}): CardRule => ({
  problem: notSheltered,
  play: (p) => {
    p.handOver();
    drawTile(p.s, { why: 'card', cardId, hits: 0, rule });
  },
});

// ---- Armies that march or attack by a card ----

/** An army marches up to so many regions. Returns where it went, or null if the player is done. */
function march(p: Play, { from, steps, to: fits, done, skip }: { from: string[]; steps: number; to?: (id: string, from: string) => boolean; done?: string; skip?: readonly string[] }): string | null {
  const { s, side } = p;
  const open = (id: string) => Object.keys(marchWays(s, side, id, steps)).filter((to) => !skip?.includes(id) && (!fits || fits(to, id)));
  const able = from.filter((id) => s.regions[id]!.army?.side === side && open(id).length > 0);
  if (able.length === 0) return null;
  const goal = (id: string) => bestMarch(s, side, id, open(id));
  const pick = able.map((id) => ({ id, to: goal(id) })).sort((a, b) => b.to.worth - a.to.worth)[0]!;
  const start = able.length === 1 && !done ? able[0]!
    : p.ask('Which army marches?', [...able.map((id) => armyOption({ id, army: s.regions[id]!.army! })), ...(done ? [{ id: 'done', label: done }] : [])], done && pick.to.worth <= 0 ? 'done' : pick.id);
  if (start === 'done') return null;
  const target = choose(p, `Where does the army from ${placeName(start)} go?`, places(open(start)), goal(start).id);
  const way = marchWays(s, side, start, steps)[target]!;
  p.say(`{${side}} [march|marches] with ${marchWords(s, side, way)}.`, start, target);
  marchArmy(s, side, way);
  return target;
}

/** For the computer: points without a guard, friends to join, and the way to the next stronghold of the enemy. */
export function bestMarch(s: WotrState, side: Side, from: string, to: readonly string[]): { id: string; worth: number } {
  const enemy = otherSide(side);
  const goals = REGIONS.filter((r) => r.vp > 0 && r.nativeSide === enemy && s.regions[r.id]!.control === enemy);
  const near = (id: string) => Math.min(99, ...goals.map((g) => distancesFrom(id)[g.id] ?? 99));
  const worth = (id: string): number => {
    const def = REGION_BY_ID[id]!;
    const reg = s.regions[id]!;
    const taken = def.settlement && def.settlement !== 'fortification' && reg.control === enemy && !reg.besiegedArmy ? 4 + def.vp * 4 : 0;
    return taken + (near(from) - near(id)) * 2 + Math.min(3, getArmyUnitCount(reg.army) / 2);
  };
  return to.map((id) => ({ id, worth: worth(id) })).sort((a, b) => b.worth - a.worth)[0] ?? { id: from, worth: -1 };
}

const targetsOf = (s: WotrState, side: Side, from: readonly string[]) => from.flatMap((id) => attackTargets(s, side, id).map((to) => ({ from: id, to })));
const attackOption = (s: WotrState, side: Side, { from, to }: { from: string; to: string }): CardOption => {
  const reg = s.regions[to]!;
  const enemy = [reg.army, reg.besiegedArmy].find((a) => a?.side === otherSide(side))!;
  return { id: `${from}>${to}`, label: from === to ? `Storm the walls of ${placeName(to)}` : `From ${placeName(from)} to ${placeName(to)}`, note: `Against ${describeArmy(enemy)}`, regionId: to };
};

/** The card opens a battle, and the battle ends the action. */
function attack(p: Play, list: readonly { from: string; to: string }[], options: Parameters<typeof openBattle>[4] = {}): void {
  const [from, to] = choose(p, 'Which attack?', list.map((t) => attackOption(p.s, p.side, t)), bestAttack(p.s, p.side, list)).split('>') as [string, string];
  p.handOver();
  openBattle(p.s, p.side, from, to, options);
}

function bestAttack(s: WotrState, side: Side, list: readonly { from: string; to: string }[]): string {
  const edge = ({ from, to }: { from: string; to: string }) => {
    const reg = s.regions[to]!;
    return getArmyUnitCount(attackParty(s, side, from)!.going) - getArmyUnitCount([reg.army, reg.besiegedArmy].find((a) => a?.side === otherSide(side)));
  };
  const best = [...list].sort((a, b) => edge(b) - edge(a))[0]!;
  return `${best.from}>${best.to}`;
}

/** Saruman’s ram and the Witch-king’s: three rounds at the walls. */
const storm = (who: MinionId, leads: (army: ArmyStack) => boolean, needs: string): CardRule => {
  const list = (s: WotrState) => armiesOf(s, 'shadow').filter((id) => {
    const party = s.regions[id]!.besiegedArmy ? attackParty(s, 'shadow', id) : null;
    return Boolean(party && leads(party.going) && attackTargets(s, 'shadow', id).includes(id));
  }).map((id) => ({ from: id, to: id }));
  return {
    problem: (s) => first(needsMinion(s, who), list(s).length > 0 ? null : needs),
    play: (p) => attack(p, list(p.s), { freeRounds: 2, noFpCard: true }),
  };
};

// ---- Places ----

const COAST = ['north_ered_luin', 'forlindon', 'grey_havens', 'harlindon', 'south_ered_luin', 'minhiriath', 'enedwaith', 'druwaith_iaur', 'andrast', 'anfalas', 'dol_amroth', 'lamedon', 'pelargir', 'west_harondor', 'umbar', 'arnor'];
const GONDOR_COAST = ['anfalas', 'dol_amroth', 'lamedon', 'pelargir'];
const ELVEN_STRONGHOLDS = ['rivendell', 'lorien', 'woodland_realm', 'grey_havens'];
const SAURON_STRONGHOLDS = ['barad_dur', 'dol_guldur', 'minas_morgul', 'morannon', 'moria', 'mount_gundabad'];
const DUNLAND = ['north_dunland', 'south_dunland'];

/** Asks for several different places of a list, and does something in each. */
function several(p: Play, text: string, ids: readonly string[], n: number, act: (id: string) => void): void {
  let left = [...ids];
  for (let i = 0; i < n && left.length > 0; i++) {
    const id = choose(p, `${text} (${i + 1} of ${Math.min(n, ids.length)})`, places(left), [...left].sort((a, b) => getArmyUnitCount(p.s.regions[b]!.army) - getArmyUnitCount(p.s.regions[a]!.army))[0]);
    act(id);
    left = left.filter((x) => x !== id);
  }
}

/** The biggest army is where new units do most. */
const strongest = (s: WotrState, ids: readonly string[]): string =>
  [...ids].filter((id) => getArmyUnitCount(s.regions[id]!.army) < 10).sort((a, b) => getArmyUnitCount(s.regions[b]!.army) - getArmyUnitCount(s.regions[a]!.army))[0] ?? ids[0]!;

const joinsArmy = (nation: 'isengard' | 'sauron'): CardRule => ({
  problem: (s) => first(needsWar(s, nation), armies(s, 'shadow').length > 0 ? null : 'You have no army.'),
  play: (p) => recruit(p, nation, choose(p, 'Which army does it join?', armies(p.s, 'shadow').map(armyOption), strongest(p.s, armiesOf(p.s, 'shadow'))), { unit: 1 }),
});

const protection = (nation: FpNationId): CardRule => ({
  stays: true,
  play: (p) => {
    advanceNationStep(p.s, nation, 1);
    p.say(`${capital(nationName(nation))}: ${warWords(p.s, nation)}. The card stays on the table.`);
  },
});

const warWords = (s: WotrState, nation: NationId): string => (s.politics[nation].step === 0 ? 'at war' : `${count(s.politics[nation].step, 'step')} from war`);

/** Straight to war, whatever stood in the way. */
function goToWar(p: Play, nation: FpNationId): void {
  activateNation(p.s, nation, 'card');
  if (!p.s.politics[nation].active) return p.say(`${capital(nationName(nation))} cannot wake up now.`);
  advanceNationStep(p.s, nation, 3);
  p.say(`${capital(nationName(nation))}: at war now.`);
}

const stands = (s: WotrState, ids: readonly string[], who?: readonly CompanionId[]) =>
  (who ?? COMPANION_MOVES(s)).some((c) => s.companions[c].status === 'on_map' && ids.includes(s.companions[c].regionId ?? ''));

const wakesByVisit = (nation: FpNationId, ids: readonly string[]): CardRule => ({
  problem: (s) => (COMPANION_MOVES(s).length > 0 ? null : 'All companions are with the Fellowship.'),
  play: (p) => {
    moveCompanions(p, ids);
    if (stands(p.s, ids)) goToWar(p, nation);
    else p.say(`Nobody is in ${ids.map(placeName).join(' or ')}, so nothing changes for ${nationName(nation)}.`);
  },
});

const entsAwake: CardRule = {
  problem: (s) => first(
    s.companions.gandalf_white.status === 'on_map' ? null : 'Gandalf the White must be in play.',
    stands(s, ['fangorn']) ? null : 'A companion must be in Fangorn.',
    s.regions.orthanc!.army?.side === 'shadow' || s.minions.saruman.regionId === 'orthanc' ? null : 'There is no enemy in Orthanc.',
  ),
  play: (p) => {
    const { s } = p;
    const reg = s.regions.orthanc!;
    const inside = reg.besiegedArmy?.side === 'shadow' ? reg.besiegedArmy : reg.army?.side === 'shadow' ? reg.army : null;
    if (inside) {
      const { nazgul, minions } = inside;
      const hits = p.roll(3, 4);
      strikeAt(p, 'orthanc', 'shadow', hits);
      if (getArmyUnitCount(inside) === 0) {
        reg.loneNazgul -= nazgul;
        s.reserves.sauron.leader += nazgul;
        for (const m of minions) fall(s, m);
        if (nazgul + minions.length > 0) p.say('Everybody who led it falls too.');
      }
    }
    if (inPlay(s, 'saruman') && s.minions.saruman.regionId === 'orthanc' && reg.loneMinions.includes('saruman')) {
      fall(s, 'saruman');
      p.say('Saruman stands alone in Orthanc: he falls.', 'orthanc');
    }
    if (isFree(s, 'fp', 'orthanc') === false && !reg.army && reg.besiegedArmy === null) tidyRegion(s, 'orthanc');
    const at = s.companions.gandalf_white.regionId;
    if (at && (at === 'fangorn' || REGION_BY_ID[at]!.nation === 'rohan') && s.players.fp.hand.some((id) => id.startsWith('fp_character'))) s.freeCard = true;
  },
};

// ---- The cards ----

const CARDS: Record<string, CardRule> = {
  // Free Peoples, Strategy
  fp_strategy_01: {
    stays: true,
    problem: (s) => {
      const land = s.companions.aragorn.status === 'on_map' ? landOf(s, 'aragorn') : undefined;
      return land !== undefined && armyAt(s, 'aragorn') && !(FP_NATIONS as readonly (NationId | null)[]).includes(land) ? null : 'Aragorn must be with an army outside the lands of the Free Peoples.';
    },
    play: (p) => p.say('Dice that move the Fellowship stay out of the Hunt Box now.'),
  },
  fp_strategy_02: protection('elves'),
  fp_strategy_03: protection('north'),
  fp_strategy_04: wakesByVisit('dwarves', ['erebor', 'ered_luin']),
  fp_strategy_05: {
    problem: (s) => (armies(s, 'shadow').some(({ army }) => army.units.length > 1) ? null : 'No Shadow army has units of 2 nations.'),
    play: (p) => {
      const list = armies(p.s, 'shadow').filter(({ army }) => army.units.length > 1);
      const at = choose(p, 'Which army?', list.map(armyOption), [...list].sort((a, b) => getArmyUnitCount(b.army) - getArmyUnitCount(a.army))[0]!.id);
      strikeAt(p, at, 'shadow', p.roll(5, 5));
    },
  },
  fp_strategy_06: {
    problem: (s) => (armies(s, 'shadow').some(({ id }) => RANGERS.includes(id)) || s.regions.osgiliath!.army?.side === 'fp' ? null : 'No army stands in Osgiliath or Ithilien.'),
    play: (p) => {
      const list = armies(p.s, 'shadow').filter(({ id }) => RANGERS.includes(id));
      const at = list.length > 0 ? choose(p, 'Which army?', list.map(armyOption)) : null;
      if (p.s.regions.osgiliath!.army?.side === 'fp') recruit(p, 'gondor', 'osgiliath', { unit: 1, leader: 1 });
      if (at) strikeAt(p, at, 'shadow', p.roll(3, 5));
    },
  },
  fp_strategy_07: wakesByVisit('north', ['the_shire', 'bree']),
  fp_strategy_08: {
    problem: (s) => (FP_NATIONS.some((n) => s.politics[n].step > 0) ? null : 'All nations are at war already.'),
    play: (p) => {
      const list = FP_NATIONS.filter((n) => p.s.politics[n].step > 0);
      const pick = [...list].sort((a, b) => Number(p.s.politics[a].active) - Number(p.s.politics[b].active) || (a === 'gondor' ? -1 : 0))[0];
      const nation = choose(p, 'Which nation?', list.map((n) => ({ id: n, label: capital(nationName(n)), note: `${p.s.politics[n].active ? 'Active' : 'Not active'}, ${warWords(p.s, n)}` })), pick) as FpNationId;
      activateNation(p.s, nation, 'card');
      advanceNationStep(p.s, nation, 1);
      p.say(`${capital(nationName(nation))}: ${p.s.politics[nation].active ? 'active' : 'not active'}, ${warWords(p.s, nation)}.`);
    },
  },
  fp_strategy_09: {
    problem: (s) => (s.politics.gondor.active ? null : 'Gondor must be active.'),
    play: (p) => {
      advanceNationStep(p.s, 'rohan', 1);
      p.say(`Rohan: ${warWords(p.s, 'rohan')}.`);
      if (canRecruitIn(p.s, 'fp', 'edoras')) recruit(p, 'rohan', 'edoras', { unit: 1, leader: 1 });
      else p.say('Nobody comes to Edoras: it is not free.');
    },
  },
  fp_strategy_10: {
    problem: (s) => (relief(s).length > 0 ? null : 'No army of yours at war stands next to a stronghold under siege.'),
    play: (p) => {
      const list = relief(p.s);
      const pair = choose(p, 'Which attack?', list.map((t) => attackOption(p.s, 'fp', t)), bestAttack(p.s, 'fp', list));
      const [from, to] = pair.split('>') as [string, string];
      p.handOver();
      openBattle(p.s, 'fp', from, to, { fewerShadowDice: getArmyUnitCount(p.s.regions[to]!.besiegedArmy) });
    },
  },
  fp_strategy_11: {
    problem: (s) => first(needsWar(s, 'rohan'), rohirrim(s).length > 0 ? null : 'You have no army in Rohan.', wosesGoal(s).length > 0 ? null : 'There is no free way to Minas Tirith.'),
    play: (p) => {
      const list = rohirrim(p.s);
      const from = choose(p, 'Which army goes?', list.map(armyOption), [...list].sort((a, b) => getArmyUnitCount(b.army) - getArmyUnitCount(a.army))[0]!.id);
      const to = choose(p, 'Where does it go?', places(wosesGoal(p.s)));
      p.say(`{fp} [send|sends] ${marchWords(p.s, 'fp', [from, to])}.`, from, to);
      marchArmy(p.s, 'fp', [from, to]);
    },
  },
  fp_strategy_12: {
    problem: (s) => (withCompanion(s).some((id) => Object.keys(marchWays(s, 'fp', id, 2)).length > 0) ? null : 'No army with a companion can march.'),
    play: (p) => void march(p, { from: withCompanion(p.s), steps: 2 }),
  },
  fp_strategy_13: {
    problem: (s) => first(needsWar(s, 'elves'), harbors(s).length > 0 ? null : 'You have no army on a coast.'),
    play: (p) => recruit(p, 'elves', choose(p, 'Where do they land?', places(harbors(p.s)), strongest(p.s, harbors(p.s))), { unit: 2 }),
  },
  fp_strategy_14: recruits('fp', 'gondor', ['minas_tirith'], { unit: 1, leader: 1 }),
  fp_strategy_15: recruits('fp', 'elves', ['lorien'], { unit: 1 }, 1),
  fp_strategy_16: {
    problem: (s) => (riders(s).length > 0 ? null : 'Edoras is not free, and no companion is in Rohan.'),
    play: (p) => recruit(p, 'rohan', choose(p, 'Where do they come?', places(riders(p.s)), strongest(p.s, riders(p.s))), { unit: 1, leader: 1 }),
  },
  fp_strategy_17: recruits('fp', 'north', ['carrock'], { unit: 1, leader: 1 }),
  fp_strategy_18: recruits('fp', 'gondor', ['dol_amroth'], { unit: 1, leader: 1 }),
  fp_strategy_19: recruits('fp', 'north', ['dale'], { regular: 2 }, 1),
  fp_strategy_20: {
    play: (p) => {
      for (const [nation, id] of [['north', 'the_shire'], ['dwarves', 'ered_luin']] as const) {
        if (canRecruitIn(p.s, 'fp', id)) recruit(p, nation, id, { unit: 1 });
        else p.say(`Nobody comes to ${placeName(id)}: it is not free.`);
      }
      draw(p, 1);
    },
  },
  fp_strategy_21: recruits('fp', 'elves', ['rivendell'], { unit: 1 }, 1),
  fp_strategy_22: recruits('fp', 'dwarves', ['erebor'], { unit: 1, leader: 1 }),
  fp_strategy_23: {
    problem: (s) => (settlements(s, 'fp', 'rohan').length > 0 ? null : 'No city, town or stronghold of Rohan is free.'),
    play: (p) => recruit(p, 'rohan', choose(p, 'Where do they come?', places(settlements(p.s, 'fp', 'rohan')), strongest(p.s, settlements(p.s, 'fp', 'rohan'))), { unit: 1, leader: 1 }),
  },
  fp_strategy_24: recruits('fp', 'elves', ['woodland_realm'], { unit: 1 }, 1),

  // Free Peoples, Character
  fp_character_01: tile('fp_character_01'),
  fp_character_02: tile('fp_character_02'),
  fp_character_03: tile('fp_character_03'),
  fp_character_04: tile('fp_character_04'),
  fp_character_05: { stays: true, play: (p) => p.say('It waits on the table for a Hunt tile.') },
  fp_character_06: {
    stays: true, problem: (s) => (s.fellowship.companions.some((c) => c === 'gimli' || c === 'legolas') ? null : 'Gimli or Legolas must be with the Fellowship.'),
    play: (p) => p.say('It waits on the table to take 1 damage away.'),
  },
  fp_character_07: {
    stays: true, problem: (s) => (s.fellowship.companions.includes('boromir') ? null : 'Boromir must be with the Fellowship.'),
    play: (p) => p.say('It waits on the table to take 1 damage away.'),
  },
  fp_character_08: {
    stays: true, problem: (s) => (s.fellowship.companions.includes('gandalf_grey') ? null : 'Gandalf the Grey must be with the Fellowship.'),
    play: (p) => p.say('It waits on the table to stop a Hunt tile.'),
  },
  fp_character_09: { problem: needsCorruption, play: (p) => heal(p, p.roll(3, p.s.fellowship.guideId === 'strider' ? 3 : 5)) },
  fp_character_10: {
    problem: (s) => (s.fellowship.guideId === 'gollum' ? null : needsCorruption(s)),
    play: (p) => {
      heal(p, 1);
      const f = p.s.fellowship;
      if (f.guideId !== 'gollum') return;
      const what = p.ask(f.revealed ? 'Gollum can hide the Fellowship.' : 'Gollum can lead the Fellowship on.', [f.revealed ? { id: 'hide', label: 'Hide it' } : { id: 'move', label: 'Move it one step', note: 'With the usual search' }, { id: 'none', label: 'Not now' }]);
      if (what === 'hide') {
        f.revealed = false;
        f.triedIn = p.s.round;
        p.say('The Fellowship is hidden again.');
      } else if (what === 'move') {
        p.handOver();
        stepFellowship(p.s, f.fpDiceInHuntBox);
      }
    },
  },
  fp_character_11: {
    problem: (s) => (s.fellowship.companions.length === 0 ? 'No companion is with the Fellowship.' : s.fellowship.mordorStep !== null ? 'Nobody can leave in Mordor.' : null),
    play: (p) => {
      sendGroup(p, { extra: 1 });
      heal(p, 1);
    },
  },
  fp_character_12: { problem: needsCorruption, play: (p) => heal(p, p.s.fellowship.guideId === 'gollum' ? 2 : 1) },
  fp_character_13: {
    problem: (s) => (getUnusedDice(s, 'fp').some((d) => d.face === 'character') ? null : 'You need another unused Character die.'),
    play: (p) => {
      const die = getUnusedDice(p.s, 'fp').find((d) => d.face === 'character');
      if (die) die.face = 'will_of_the_west';
      p.say(die ? 'A Character die is a Will of the West now.' : 'No Character die is left to change.');
      const f = p.s.fellowship;
      if (f.mordorStep === null && f.regionId === 'lorien' && p.s.regions.lorien!.control === 'fp') heal(p, 1);
    },
  },
  fp_character_14: {
    problem: (s) => {
      const who = ranger(s);
      return who && armyAt(s, who) && ['gondor', 'rohan'].includes(landOf(s, who) ?? '') ? null : 'Strider or Aragorn must be with an army in Gondor or Rohan.';
    },
    play: (p) => {
      const { s } = p;
      const drawn = s.huntPool.splice(0, 3);
      const eyes = drawn.filter((t) => t.damage === 'eye');
      const back = eyes.length === 3 ? drawn : drawn.filter((t) => t.damage !== 'eye');
      s.huntPool = shuffleArray([...s.huntPool, ...back], () => nextStateRandom(s));
      if (eyes.length === 3) {
        const who = ranger(s)!;
        fall(s, who);
        p.say(`Three Eyes: ${characterName(who)} dies.`);
      } else p.say(eyes.length > 0 ? `${count(eyes.length, 'Eye')} ${eyes.length === 1 ? 'is' : 'are'} out of the game.` : 'No Eye was drawn. All tiles go back.');
    },
  },
  fp_character_15: { problem: someCompanion, play: (p) => sendGroup(p, { ride: 4, onMap: true, behindWalls: true }) },
  fp_character_16: { problem: someCompanion, play: (p) => sendGroup(p, { extra: 2, onMap: true, behindWalls: true }) },
  fp_character_17: {
    problem: (s) => (stands(s, NORTHEAST, ['gimli', 'legolas']) || (s.fellowship.companions.length > 0 && s.fellowship.mordorStep === null) ? null : 'Nobody can leave the Fellowship, and neither Gimli nor Legolas is in Dale, Erebor or the Woodland Realm.'),
    play: (p) => {
      sendGroup(p, { extra: 1, optional: true });
      if (!stands(p.s, NORTHEAST, ['gimli', 'legolas'])) return p.say('Neither Gimli nor Legolas is in Dale, Erebor or the Woodland Realm.');
      for (const n of ['dwarves', 'north'] as const) activateNation(p.s, n, 'card');
      for (const n of ['dwarves', 'elves', 'north'] as const) {
        advanceNationStep(p.s, n, 1);
        p.say(`${capital(nationName(n))}: ${warWords(p.s, n)}.`);
      }
    },
  },
  fp_character_18: {
    problem: (s) => (eagles(s).length > 0 ? null : 'No army of yours with a companion stands next to Nazgûl with an army.'),
    play: (p) => {
      const list = eagles(p.s);
      const at = choose(p, 'Which army?', list.map((id) => ({ ...place(id), note: `${nazgulInRegion(p.s, id)} Nazgûl` })), [...list].sort((a, b) => nazgulInRegion(p.s, b) - nazgulInRegion(p.s, a))[0]);
      const homes = SAURON_STRONGHOLDS.filter((id) => p.s.regions[id]!.control === 'shadow');
      const home = homes.length > 0 ? choose(p, 'Where do the others flee?', places(homes), [...homes].sort((a, b) => distancesFrom(at)[b]! - distancesFrom(at)[a]!)[0]) : null;
      const n = nazgulInRegion(p.s, at);
      const fallen = Math.min(n, p.roll(Math.min(5, n), 5));
      takeNazgul(p.s, at, n);
      p.s.reserves.sauron.leader += home ? fallen : n;
      if (home) setNazgul(p.s, home, n - fallen);
      p.say(`${fallen === 0 ? 'No Nazgûl falls' : `${fallen} Nazgûl ${fallen === 1 ? 'falls' : 'fall'}`}${home && n > fallen ? `, ${n - fallen} ${n - fallen === 1 ? 'flees' : 'flee'} to ${placeName(home)}` : ''}.`, at, ...(home ? [home] : []));
    },
  },
  fp_character_19: entsAwake,
  fp_character_20: entsAwake,
  fp_character_21: entsAwake,
  fp_character_22: {
    problem: (s) => {
      const who = ranger(s);
      return who && landOf(s, who) === 'rohan' ? null : 'Strider or Aragorn must be in Rohan.';
    },
    play: (p) => {
      const { s } = p;
      const who = ranger(s)!;
      const from = s.companions[who].regionId!;
      const shadowIn = (id: string) => (s.regions[id]!.army?.side === 'shadow' && !s.regions[id]!.besiegedArmy ? s.regions[id]!.army : null);
      const to = choose(p, `Where does ${characterName(who)} go?`, ['erech', 'lamedon', 'pelargir'].map((id) => ({ ...place(id), note: shadowIn(id) ? `Against ${describeArmy(shadowIn(id))}` : undefined })), ['pelargir', 'lamedon', 'erech'].find((id) => shadowIn(id)) ?? 'pelargir');
      const group: CompanionId[] = [who];
      for (;;) {
        const more = COMPANION_MOVES(s).filter((c) => s.companions[c].regionId === from && !group.includes(c));
        if (more.length === 0) break;
        const next = p.ask(`Does somebody go with ${characterName(who)}?`, [{ id: 'done', label: 'Nobody else' }, ...more.map((c) => ({ id: c, label: COMPANIONS[c].name }))], 'done');
        if (next === 'done') break;
        group.push(next as CompanionId);
      }
      const enemy = shadowIn(to);
      if (enemy) {
        strikeAt(p, to, 'shadow', p.roll(1, 0));
        retreatFrom(p, to);
      }
      sendCompanion(p, group, to);
      recruit(p, 'gondor', to, { regular: 3 });
      const reg = s.regions[to]!;
      if (reg.army?.side === 'fp' && reg.control === 'shadow') {
        reg.control = 'fp';
        p.say(`${capital(placeName(to))} is yours again.`.replace('yours', 'free'), to);
      }
      tidyRegion(s, to);
    },
  },
  fp_character_23: {
    problem: (s) => (s.companions.boromir.status === 'on_map' && landOf(s, 'boromir') === 'gondor' ? null : 'Boromir must be in Gondor.'),
    play: (p) => {
      const at = p.s.companions.boromir.regionId!;
      if (canRecruitIn(p.s, 'fp', at)) recruit(p, 'gondor', at, { unit: 1 });
      else p.say(`Nobody comes to ${placeName(at)}: it is not free.`);
      draw(p, 2);
    },
  },
  fp_character_24: {
    problem: (s) => (ranger(s) && armyAt(s, ranger(s)!) ? null : 'Strider or Aragorn must be with an army.'),
    play: (p) => {
      const army = armyAt(p.s, ranger(p.s)!)!;
      const list = army.units.filter((u) => u.regular > 0 && p.s.reserves[u.nation].elite > 0);
      if (list.length > 0) {
        const nation = choose(p, 'Which Regular becomes an Elite?', list.map((u) => ({ id: u.nation, label: capital(nationName(u.nation)) })));
        const group = army.units.find((u) => u.nation === nation)!;
        group.regular -= 1;
        group.elite += 1;
        p.s.reserves[group.nation].regular += 1;
        p.s.reserves[group.nation].elite -= 1;
        p.say(`A Regular of ${nationName(group.nation)} becomes an Elite.`, p.s.companions[ranger(p.s)!].regionId!);
      } else p.say('No Regular there can become an Elite.');
      draw(p, 2);
    },
  },

  // Shadow, Strategy
  sh_strategy_01: {
    problem: (s) => first(ELVEN_STRONGHOLDS.some((id) => s.regions[id]!.control === 'shadow') ? null : 'You hold no stronghold of the Elves.', valinor(s).length > 0 ? null : 'There is no other stronghold with units of the Elves.'),
    play: (p) => {
      for (const id of valinor(p.s)) strikeAt(p, id, 'fp', p.roll(Math.min(5, nationUnits(p.s.regions[id]!.army, 'elves')), 6));
    },
  },
  sh_strategy_02: storm('saruman', (army) => nationUnits(army, 'isengard') > 0, 'No army with a unit of Isengard at war besieges a stronghold.'),
  sh_strategy_03: {
    stays: true, problem: (s) => (s.regions.minas_tirith!.besiegedArmy?.side === 'fp' ? null : 'Minas Tirith is not under siege.'),
    play: (p) => {
      const { leaders } = p.s.regions.minas_tirith!.besiegedArmy!;
      const nation = (Object.keys(leaders) as FpNationId[]).find((n) => leaders[n]! > 0);
      if (nation) leaders[nation]! -= 1;
      p.say(nation ? 'A Leader in Minas Tirith is lost.' : 'There is no Leader in Minas Tirith.', 'minas_tirith');
    },
  },
  sh_strategy_04: {
    problem: (s) => first(needsAllAtWar(s), willDice(s).length > 0 ? null : 'The Free Peoples have no unused Will of the West.'),
    play: (p) => {
      const dice = willDice(p.s);
      for (const d of dice) d.used = true;
      p.say(`The Free Peoples lose ${count(dice.length, 'die', 'dice')}.`);
    },
  },
  sh_strategy_05: { stays: true, play: (p) => p.say('Nations that are not active cannot be moved with a Muster die now.') },
  sh_strategy_06: {
    problem: (s) => (stormcrowNations(s).length > 0 ? null : 'Neither the Fellowship nor a companion is in a nation that is not at war.'),
    play: (p) => {
      const list = stormcrowNations(p.s);
      const nation = choose(p, 'Which nation?', list.map((n) => ({ id: n, label: capital(nationName(n)), note: capital(warWords(p.s, n)) }))) as FpNationId;
      const pol = p.s.politics[nation];
      pol.step = Math.min(3, pol.step + 1) as 1 | 2 | 3;
      p.say(`${capital(nationName(nation))}: ${warWords(p.s, nation)}.`);
      const options = REGIONS.flatMap(({ id }): CardOption[] => {
        const reg = p.s.regions[id]!;
        return [reg.army, reg.besiegedArmy].flatMap((a) => {
          const u = a?.side === 'fp' ? a.units.find((x) => x.nation === nation) : undefined;
          return [
            ...(u?.regular ? [{ ...place(id), id: `${id}:regular`, note: '1 Regular' }] : []), ...(u?.elite ? [{ ...place(id), id: `${id}:elite`, note: '1 Elite' }] : []),
            ...(a?.leaders[nation] ? [{ ...place(id), id: `${id}:leader`, note: '1 Leader' }] : []),
          ];
        });
      });
      if (options.length > 0) p.s.pendingChoice = { side: 'fp', cardId: 'sh_strategy_06', memo: { nation }, text: `Stormcrow: ${nationName(nation)} loses heart. What do you give up?`.replace(': the', ': the'), options };
    },
  },
  sh_strategy_07: {
    problem: (s) => (gathers(s, 3).length > 0 ? null : 'No army can reach another one in 3 regions.'),
    play: (p) => void march(p, { from: gathers(p.s, 3), steps: 3, to: (id) => joinsFriends(p.s, id) }),
  },
  sh_strategy_08: {
    problem: (s) => (gathers(s, 2).length > 0 ? null : 'No army can reach another one in 2 regions.'),
    play: (p) => {
      const went = march(p, { from: gathers(p.s, 2), steps: 2, to: (id) => joinsFriends(p.s, id) });
      if (went) march(p, { from: gathers(p.s, 2), steps: 2, to: (id) => joinsFriends(p.s, id), skip: [went], done: 'No second army' });
    },
  },
  sh_strategy_09: {
    problem: needsAllAtWar,
    play: (p) => {
      const went: string[] = [];
      for (let i = 0; i < 4; i++) {
        const to = march(p, { from: armiesOf(p.s, 'shadow'), steps: 1, skip: went, done: i > 0 ? 'No more armies' : undefined });
        if (!to) return;
        went.push(to);
      }
    },
  },
  sh_strategy_10: {
    problem: (s) => first(needsWar(s, 'southrons'), s.regions.umbar!.army?.side === 'shadow' ? null : 'You have no army in Umbar.', corsairs(s).length > 0 ? null : 'There is no room on the coast.'),
    play: (p) => {
      const { s } = p;
      const strong = (id: string) => (s.regions[id]!.army?.side === 'fp' ? getArmyUnitCount(s.regions[id]!.army) : 0);
      const to = choose(p, 'Where does the fleet land?', corsairs(s).map((id) => ({ ...place(id), note: strong(id) ? `Against ${describeArmy(s.regions[id]!.army)}` : s.regions[id]!.besiegedArmy ? 'Joins the siege' : 'Nobody defends it' })),
        [...corsairs(s)].sort((a, b) => REGION_BY_ID[b]!.vp * 3 - strong(b) - (REGION_BY_ID[a]!.vp * 3 - strong(a)))[0]);
      if (strong(to) > 0) {
        p.say(`The fleet of Umbar lands in ${placeName(to)}.`, 'umbar', to);
        p.handOver();
        openBattle(s, 'shadow', 'umbar', to, { noWayBack: true });
      } else {
        p.say(`{shadow} [sail|sails] with ${marchWords(s, 'shadow', ['umbar', to])}.`, 'umbar', to);
        marchArmy(s, 'shadow', ['umbar', to]);
      }
    },
  },
  sh_strategy_11: {
    problem: (s) => first(needsWar(s, 'isengard'), dunland(s).length > 0 ? null : 'No region next to Dunland is free.'),
    play: (p) => {
      const { s } = p;
      const at = choose(p, 'Where do they go?', places(dunland(s)), bestMarch(s, 'shadow', 'south_dunland', dunland(s)).id);
      const here = DUNLAND.filter((id) => id !== at && nationUnits(s.regions[id]!.army?.side === 'shadow' ? s.regions[id]!.army : null, 'isengard') > 0);
      const roomNow = Math.max(0, 10 - getArmyUnitCount(s.regions[at]!.army));
      const roomAfter = Math.max(0, roomNow - Math.min(2, roomNow, s.reserves.isengard.regular));
      const canJoin = Math.min(4, roomAfter);
      const maxWord = canJoin === 1 ? '1 unit' : `${canJoin} units`;
      const more = here.length > 0 && canJoin > 0 ? p.ask('Do units from Dunland join them?', [
        ...(here.length > 1 ? [{ id: 'both', label: `From both, up to ${maxWord}` }] : []), ...here.map((id) => ({ ...place(id), label: `From ${placeName(id)}, up to ${maxWord}` })), { id: 'none', label: 'No' },
      ]) : 'none';
      recruit(p, 'isengard', at, { regular: 2 });
      let left = Math.min(4, Math.max(0, 10 - getArmyUnitCount(s.regions[at]!.army)));
      for (const id of more === 'both' ? here : here.filter((x) => x === more)) {
        if (left <= 0) break;
        const group = s.regions[id]!.army!.units.find((u) => u.nation === 'isengard')!;
        const elite = Math.min(left, group.elite);
        const regular = Math.min(left - elite, group.regular);
        const moved = elite + regular;
        if (moved <= 0) continue;
        left -= moved;
        group.elite -= elite;
        group.regular -= regular;
        const party: ArmyStack = { side: 'shadow', units: [{ nation: 'isengard', regular, elite }], leaders: {}, nazgul: 0, companions: [], minions: [] };
        join(s, party, at);
        tidyRegion(s, id);
        p.say(`${units(moved)} from ${placeName(id)} ${moved === 1 ? 'joins' : 'join'} them.`, id);
      }
      if (REGION_BY_ID[at]!.nation === 'rohan') activateNation(s, 'rohan', 'entered', at);
    },
  },
  sh_strategy_12: {
    problem: (s) => needsMinion(s, 'witch_king'),
    play: (p) => {
      setDown(p.s, 'witch_king', 'angmar');
      p.say('The Witch-king goes to Angmar.', 'angmar');
      if (canRecruitIn(p.s, 'shadow', 'angmar')) recruit(p, 'sauron', 'angmar', { regular: 2, elite: 1 });
      else p.say('Nobody comes to Angmar: it is not free.');
    },
  },
  sh_strategy_13: joinsArmy('isengard'),
  sh_strategy_14: joinsArmy('sauron'),
  sh_strategy_15: {
    problem: (s) => first(needsWar(s, 'sauron'), trolls(s).length > 0 ? null : 'There are no Regulars of Sauron on the map.', s.reserves.sauron.elite > 0 ? null : 'There are no more Elites of Sauron.'),
    play: (p) => {
      for (let i = 0; i < 2 && p.s.reserves.sauron.elite > 0 && trolls(p.s).length > 0; i++) {
        const at = choose(p, `Where does a Regular become an Elite? (${i + 1} of 2)`, trolls(p.s).map((id) => armyOption({ id, army: p.s.regions[id]!.army! })), strongest(p.s, trolls(p.s)));
        const group = p.s.regions[at]!.army!.units.find((u) => u.nation === 'sauron')!;
        group.regular -= 1;
        group.elite += 1;
        p.s.reserves.sauron.regular += 1;
        p.s.reserves.sauron.elite -= 1;
        p.say(`A Regular in ${placeName(at)} becomes an Elite.`, at);
      }
    },
  },
  sh_strategy_16: {
    problem: (s) => needsMinion(s, 'saruman'),
    play: (p) => {
      for (const id of [...DUNLAND, 'orthanc']) {
        if (canRecruitIn(p.s, 'shadow', id)) recruit(p, 'isengard', id, id === 'orthanc' ? { unit: 2 } : { regular: 2 });
        else p.say(`Nobody comes to ${placeName(id)}: it is not free.`);
      }
    },
  },
  sh_strategy_17: {
    problem: (s) => (settlements(s, 'shadow', 'southrons').length > 0 ? null : 'No place of the Southrons is free.'),
    play: (p) => several(p, 'Where do 2 Regulars come?', settlements(p.s, 'shadow', 'southrons'), 3, (id) => recruit(p, 'southrons', id, { regular: 2 })),
  },
  sh_strategy_18: {
    problem: (s) => first(s.companions.aragorn.status === 'on_map' ? null : 'Aragorn must be in play.', canRecruitIn(s, 'shadow', 'minas_morgul') ? null : 'Minas Morgul is not free.'),
    play: (p) => recruit(p, 'sauron', 'minas_morgul', { regular: 5, leader: 1 }),
  },
  sh_strategy_19: {
    problem: (s) => (misty(s).length > 0 ? null : 'Neither Mount Gram nor Moria is free.'),
    play: (p) => recruit(p, 'sauron', choose(p, 'Where do they come?', places(misty(p.s)), 'moria'), { unit: 2, leader: 1 }),
  },
  sh_strategy_20: recruits('shadow', 'sauron', ['dol_guldur', 'mount_gundabad'], { regular: 3 }),
  sh_strategy_21: {
    problem: (s) => first(needsWar(s, 'southrons'), horde(s).length > 0 ? null : 'No region at the eastern edge is free.'),
    play: (p) => recruit(p, 'southrons', choose(p, 'Where do they come?', places(horde(p.s)), strongest(p.s, horde(p.s))), { regular: 5 }),
  },
  sh_strategy_22: {
    problem: (s) => (MONSTERS.some((id) => canRecruitIn(s, 'shadow', id)) ? null : 'None of these regions is free.'),
    play: (p) => {
      for (const id of MONSTERS) {
        if (canRecruitIn(p.s, 'shadow', id)) recruit(p, 'sauron', id, id === 'trollshaws' ? { elite: 1 } : { regular: 1 });
        else p.say(`Nobody comes to ${placeName(id)}: it is not free.`);
      }
    },
  },
  sh_strategy_23: {
    problem: needsAllAtWar,
    play: (p) => {
      for (const [nation, id] of [['southrons', 'gorgoroth'], ['sauron', 'nurn']] as const) {
        if (canRecruitIn(p.s, 'shadow', id)) recruit(p, nation, id, { regular: 5 });
        else p.say(`Nobody comes to ${placeName(id)}: it is not free.`);
      }
    },
  },
  sh_strategy_24: {
    problem: (s) => first(needsWar(s, 'sauron'), pits(s).length > 0 ? null : 'No stronghold of Sauron is free.'),
    play: (p) => several(p, 'Where do 2 Regulars come?', pits(p.s), 3, (id) => recruit(p, 'sauron', id, { regular: 2 })),
  },

  // Shadow, Character
  sh_character_01: tile('sh_character_01'),
  sh_character_02: tile('sh_character_02'),
  sh_character_03: tile('sh_character_03'),
  sh_character_04: tile('sh_character_04'),
  sh_character_05: patrol('sh_character_05'),
  sh_character_06: patrol('sh_character_06', { ringOnly: true }),
  sh_character_07: patrol('sh_character_07', { companionFirst: true }),
  sh_character_08: {
    problem: (s) => first(hasMoved(s), needsNazgulOnMap(s)),
    play: (p) => {
      const { s } = p;
      const at = s.fellowship.regionId;
      moveNazgul(p, at);
      if (!hasNazgul(s, at)) return p.say('No Nazgûl is where the Fellowship was last seen.');
      const cards = s.players.fp.tableCards.filter((id) => id.startsWith('fp_character'));
      const what = choose(p, 'What do they do?', [{ id: 'search', label: 'Search for the Fellowship' }, ...cards.map((id) => ({ id, label: `Remove “${EVENT_CARD_BY_ID[id]!.name}”` }))]);
      if (what !== 'search') {
        discardFromTable(s, 'fp', what);
        return p.say(`The Free Peoples lose “${EVENT_CARD_BY_ID[what]!.name}”.`);
      }
      p.handOver();
      rollSearch(s, { why: 'card', cardId: 'sh_character_08', earlier: s.fellowship.fpDiceInHuntBox });
    },
  },
  sh_character_09: { problem: notSheltered, play: (p) => hurt(p, p.roll(3, p.s.fellowship.guideId === 'gollum' ? 6 : 4)) },
  sh_character_10: {
    problem: (s) => first(hasMoved(s), s.fellowship.revealed ? 'The Fellowship is found already.' : null, needsNazgulOnMap(s)),
    play: (p) => {
      const at = p.s.fellowship.regionId;
      moveNazgul(p, at);
      if (!hasNazgul(p.s, at)) return p.say('No Nazgûl is where the Fellowship was last seen.');
      p.say('The Fellowship is found.');
      p.handOver();
      reveal(p.s);
    },
  },
  sh_character_11: {
    problem: hasMoved,
    play: (p) => {
      const f = p.s.fellowship;
      const to = REGION_BY_ID[f.regionId]!.neighbors;
      // Away from the gates of Mordor.
      const away = (id: string) => Math.min(distancesFrom(id).morannon!, distancesFrom(id).minas_morgul!);
      const id = p.ask('Where does the storm drive the Fellowship?', places(to), [...to].sort((a, b) => away(b) - away(a))[0]);
      f.regionId = id;
      for (const c of f.companions) p.s.companions[c].regionId = id;
      p.say(`The figure of the Fellowship goes to ${placeName(id)}.`, id);
    },
  },
  sh_character_12: { problem: isFound, play: (p) => hurt(p, p.s.fellowship.corruption <= 3 ? 2 : 1) },
  sh_character_13: {
    problem: isFound,
    play: (p) => {
      const f = p.s.fellowship;
      if (f.companions.length === 0) return hurt(p, 1);
      const who = f.companions[randInt(p.s, 0, f.companions.length - 1)]!;
      const { name, level } = COMPANIONS[who];
      p.say(`${name} feels the lure of the Ring.`);
      p.s.pendingChoice = {
        side: 'fp', cardId: 'sh_character_13', memo: { who }, text: `${name} is drawn to the Ring. What do you choose?`,
        options: [{ id: 'bear', label: `Take ${level} Corruption`, note: `Then it is ${Math.min(12, f.corruption + level)} of 12.` }, { id: 'die', label: `${name} dies` }],
      };
    },
  },
  sh_character_14: {
    problem: isFound,
    play: (p) => {
      const { s } = p;
      const f = s.fellowship;
      if (f.companions.length === 0) return hurt(p, 1);
      const t = s.huntPool.shift();
      if (!t) return p.say('There is no Hunt tile left.');
      s.huntRemoved.push(t);
      if (t.damage === 'eye' || t.side === 'fp_special') return p.say('The tile does nothing.');
      const n = Math.min(f.companions.length, t.damage === 'shelob' ? rollD6(s) : t.damage);
      p.say(n === 0 ? 'The tile shows a 0: nobody leaves.' : `The tile shows ${n}: ${count(n, 'companion')} ${n === 1 ? 'leaves' : 'leave'} the Fellowship.`);
      if (n > 0) s.pendingChoice = breaking(s, n);
    },
  },
  sh_character_15: { stays: true, play: (p) => p.say('Every companion who gives himself up costs a card now.') },
  sh_character_16: { stays: true, play: (p) => p.say('It waits on the table for a search.') },
  sh_character_17: { stays: true, play: (p) => p.say('The Balrog waits in Moria.', 'moria') },
  sh_character_18: {
    problem: (s) => (getUnusedDice(s, 'shadow').length > 1 ? null : 'You need another unused die.'),
    play: (p) => {
      const dice = getUnusedDice(p.s, 'shadow');
      const most = Math.min(3, dice.length);
      if (most === 0) return p.say('No die is left for the Hunt Box.');
      const n = Number(choose(p, 'How many of your dice become Eyes?', Array.from({ length: most }, (_, i) => ({ id: String(i + 1), label: count(i + 1, 'die', 'dice') })), '1'));
      // Those that can do least first.
      const worth: Record<string, number> = { event: 0, character: 1, army: 2, muster: 2, muster_army: 3 };
      for (const d of [...dice].sort((a, b) => (worth[a.face] ?? 0) - (worth[b.face] ?? 0)).slice(0, n)) Object.assign(d, { face: 'eye', used: true, inHuntBox: true });
      p.say(`${count(n, 'die becomes an Eye', 'dice become Eyes')} in the Hunt Box.`);
    },
  },
  sh_character_19: {
    problem: (s) => (spells(s).length > 0 ? null : 'No army with Nazgûl stands next to an army of the Free Peoples.'),
    play: (p) => {
      const list = spells(p.s);
      const [from, to] = choose(p, 'Which army?', list.map((t) => ({ id: `${t.from}>${t.to}`, regionId: t.to, label: capital(placeName(t.to)), note: `${count(t.dice, 'die', 'dice')} from ${placeName(t.from)}` })),
        [...list].sort((a, b) => b.dice - a.dice).map((t) => `${t.from}>${t.to}`)[0]).split('>') as [string, string];
      strikeAt(p, to, 'fp', p.roll(list.find((t) => t.from === from && t.to === to)!.dice, 5));
    },
  },
  sh_character_20: storm('witch_king', (army) => army.minions.includes('witch_king'), 'The Witch-king must be with an army that besieges a stronghold.'),
  sh_character_21: { stays: true, problem: (s) => needsMinion(s, 'saruman'), play: (p) => p.say('Each card played with an Event die brings a new one now.') },
  sh_character_22: {
    stays: true, problem: (s) => first(needsMinion(s, 'saruman'), s.politics.rohan.active ? 'Rohan is active already.' : null),
    play: (p) => p.say('Rohan is hard to wake up now.'),
  },
  sh_character_23: {
    problem: needsNazgulOnMap,
    play: (p) => {
      moveNazgul(p);
      const ridden = () => armiesOf(p.s, 'shadow').filter((id) => hasNazgul(p.s, id));
      const canMarch = ridden().some((id) => Object.keys(marchWays(p.s, 'shadow', id, 1)).length > 0);
      const list = targetsOf(p.s, 'shadow', ridden());
      const what = p.ask('What do the armies with a Nazgûl do?', [
        ...(canMarch ? [{ id: 'march', label: 'Up to 2 of them march' }] : []), ...(list.length > 0 ? [{ id: 'attack', label: 'One of them attacks' }] : []), { id: 'none', label: 'Nothing' },
      ], list.length > 0 && edgeOf(p.s, list) > 1 ? 'attack' : undefined);
      if (what === 'attack') return attack(p, list);
      if (what !== 'march') return;
      const went = march(p, { from: ridden(), steps: 1 });
      if (went) march(p, { from: ridden(), steps: 1, skip: [went], done: 'No second army' });
    },
  },
  sh_character_24: {
    problem: (s) => needsMinion(s, 'witch_king'),
    play: (p) => {
      const { s } = p;
      const reserve = s.reserves.sauron;
      const what = reserve.leader > 0 ? p.ask('What do the Nazgûl do?', [{ id: 'recruit', label: `${Math.min(2, reserve.leader)} Nazgûl join the Witch-king` }, { id: 'move', label: 'Move any of your Nazgûl' }]) : 'move';
      if (what === 'recruit') {
        const n = Math.min(2, reserve.leader);
        reserve.leader -= n;
        setNazgul(s, s.minions.witch_king.regionId!, n);
        p.say(`${n} Nazgûl join the Witch-king in ${placeName(s.minions.witch_king.regionId!)}.`, s.minions.witch_king.regionId!);
      } else moveNazgul(p);
      const at = s.minions.witch_king.regionId!;
      if (!s.regions[at]!.army?.minions.includes('witch_king')) return;
      const canMarch = Object.keys(marchWays(s, 'shadow', at, 1)).length > 0;
      const list = targetsOf(s, 'shadow', [at]);
      if (!canMarch && list.length === 0) return;
      const next = p.ask('And his army?', [...(canMarch ? [{ id: 'march', label: 'It marches' }] : []), ...(list.length > 0 ? [{ id: 'attack', label: 'It attacks' }] : []), { id: 'none', label: 'It stays' }],
        list.length > 0 && edgeOf(s, list) > 1 ? 'attack' : canMarch && bestMarch(s, 'shadow', at, Object.keys(marchWays(s, 'shadow', at, 1))).worth > 0 ? 'march' : 'none');
      if (next === 'march') march(p, { from: [at], steps: 1 });
      if (next === 'attack') attack(p, list);
    },
  },
};

const RANGERS = ['osgiliath', 'north_ithilien', 'south_ithilien'];
const NORTHEAST = ['dale', 'erebor', 'woodland_realm'];
const MONSTERS = ['angmar', 'ettenmoors', 'weather_hills', 'trollshaws'];

function someCompanion(s: WotrState): string | null {
  return COMPANION_MOVES(s).length > 0 || (s.fellowship.companions.length > 0 && s.fellowship.mordorStep === null) ? null : 'No companion can go anywhere.';
}

/** Free Peoples armies next to a siege that may fight there. */
const relief = (s: WotrState) => targetsOf(s, 'fp', armiesOf(s, 'fp')).filter(({ from, to }) => from !== to && s.regions[to]!.besiegedArmy?.side === 'fp');
const rohirrim = (s: WotrState) => armies(s, 'fp', true).filter(({ id }) => REGION_BY_ID[id]!.nation === 'rohan');
const wosesGoal = (s: WotrState): string[] => {
  const free = (id: string) => isFree(s, 'fp', id) && s.regions[id]!.besiegedArmy === null;
  return free('minas_tirith') ? ['minas_tirith'] : REGION_BY_ID.minas_tirith!.neighbors.filter(free);
};
const withCompanion = (s: WotrState) => armies(s, 'fp').filter(({ army }) => army.companions.length > 0).map(({ id }) => id);
const harbors = (s: WotrState) => armies(s, 'fp', true).filter(({ id }) => COAST.includes(id)).map(({ id }) => id);
const riders = (s: WotrState) => {
  const visited = REGIONS.filter((r) => r.nation === 'rohan' && stands(s, [r.id])).map((r) => r.id);
  return ['edoras', ...visited.filter((id) => id !== 'edoras')].filter((id) => canRecruitIn(s, 'fp', id));
};
const settlements = (s: WotrState, side: Side, nation: NationId) =>
  REGIONS.filter((r) => r.nation === nation && r.settlement && HAS_WALLS.includes(r.settlement) && canRecruitIn(s, side, r.id)).map((r) => r.id);
const eagles = (s: WotrState) =>
  armies(s, 'shadow').filter(({ id, army }) => army.nazgul > 0 && [id, ...REGION_BY_ID[id]!.neighbors].some((at) => armies(s, 'fp', true).some((a) => a.id === at && a.army.companions.length > 0))).map(({ id }) => id);
const valinor = (s: WotrState) => ELVEN_STRONGHOLDS.filter((id) => s.regions[id]!.army?.side === 'fp' && nationUnits(s.regions[id]!.army, 'elves') > 0);
const willDice = (s: WotrState): ActionDie[] => getUnusedDice(s, 'fp').filter((d) => d.face === 'will_of_the_west');
const stormcrowNations = (s: WotrState): FpNationId[] => {
  const at = [...(s.fellowship.mordorStep === null ? [s.fellowship.regionId] : []), ...COMPANION_MOVES(s).map((c) => s.companions[c].regionId!)];
  return FP_NATIONS.filter((n) => s.politics[n].step > 0 && at.some((id) => REGION_BY_ID[id]?.nation === n));
};
const joinsFriends = (s: WotrState, id: string) => s.regions[id]!.army?.side === 'shadow' && getArmyUnitCount(s.regions[id]!.army) > 0;
const gathers = (s: WotrState, steps: number) => armiesOf(s, 'shadow').filter((id) => Object.keys(marchWays(s, 'shadow', id, steps)).some((to) => joinsFriends(s, to)));
const corsairs = (s: WotrState) => {
  const fleet = getArmyUnitCount(s.regions.umbar!.army);
  return GONDOR_COAST.filter((id) => s.regions[id]!.army?.side !== 'shadow' || getArmyUnitCount(s.regions[id]!.army) + fleet <= 10);
};
const dunland = (s: WotrState) => [...new Set(DUNLAND.flatMap((id) => REGION_BY_ID[id]!.neighbors))].filter((id) => isFree(s, 'shadow', id));
const trolls = (s: WotrState) => armies(s, 'shadow').filter(({ army }) => army.units.some((u) => u.nation === 'sauron' && u.regular > 0)).map(({ id }) => id);
const misty = (s: WotrState) => ['mount_gram', 'moria'].filter((id) => canRecruitIn(s, 'shadow', id));
const horde = (s: WotrState) => ['east_rhun', 'south_rhun', 'khand', 'far_harad'].filter((id) => canRecruitIn(s, 'shadow', id));
const pits = (s: WotrState) => SAURON_STRONGHOLDS.filter((id) => canRecruitIn(s, 'shadow', id));
const spells = (s: WotrState) => armiesOf(s, 'shadow').flatMap((from) => {
  const army = s.regions[from]!.army!;
  const dice = Math.min(5, army.nazgul + (army.minions.includes('witch_king') ? 1 : 0));
  return dice === 0 ? [] : [from, ...REGION_BY_ID[from]!.neighbors]
    .filter((to) => [s.regions[to]!.army, s.regions[to]!.besiegedArmy].some((a) => a?.side === 'fp'))
    .map((to) => ({ from, to, dice }));
});
const edgeOf = (s: WotrState, list: readonly { from: string; to: string }[]) => Math.max(...list.map(({ from, to }) => {
  const reg = s.regions[to]!;
  const enemy = [reg.army, reg.besiegedArmy].find((a) => a?.side === 'fp');
  return getArmyUnitCount(attackParty(s, 'shadow', from)!.going) - getArmyUnitCount(enemy) - (from === to ? 3 : 0);
}));

/** What is left of a Shadow army has to leave a region. If it cannot, it is gone, and everybody who led it. */
function retreatFrom(p: Play, id: string): void {
  const { s } = p;
  const reg = s.regions[id]!;
  const army = reg.army?.side === 'shadow' ? reg.army : null;
  if (!army) {
    s.reserves.sauron.leader += reg.loneNazgul;
    reg.loneNazgul = 0;
    for (const m of [...reg.loneMinions]) fall(s, m);
    return;
  }
  const to = REGION_BY_ID[id]!.neighbors.filter((n) => isFree(s, 'shadow', n) && getArmyUnitCount(s.regions[n]!.army) + getArmyUnitCount(army) <= 10);
  reg.army = null;
  if (to.length > 0) {
    const best = [...to].sort((a, b) => getArmyUnitCount(s.regions[b]!.army) - getArmyUnitCount(s.regions[a]!.army))[0]!;
    join(s, army, best);
    tidyRegion(s, best);
    return p.say(`The rest retreats to ${placeName(best)}.`, best);
  }
  for (const u of army.units) {
    s.reserves[u.nation].regular += u.regular;
    s.reserves[u.nation].elite += u.elite;
  }
  s.reserves.sauron.leader += army.nazgul;
  for (const m of army.minions) fall(s, m);
  p.say('The rest cannot go anywhere: it is gone.');
}

const breaking = (s: WotrState, left: number): NonNullable<WotrState['pendingChoice']> => ({
  side: 'fp', cardId: 'sh_character_14', memo: { left }, text: left === 1 ? 'The Fellowship breaks. Who leaves it?' : `The Fellowship breaks. ${left} companions leave it. Who is next?`,
  options: s.fellowship.companions.map((c) => ({ id: c, label: COMPANIONS[c].name, note: s.fellowship.mordorStep === null ? `Stays in ${placeName(s.fellowship.regionId)}` : 'Is lost in Mordor' })),
});

// ---- Playing a card ----

export function getEventCardPlayability(state: WotrState, cardId: string): { playable: boolean; reason?: string } {
  const reason = CARDS[cardId] ? CARDS[cardId].problem?.(state) ?? null : 'There is no such card.';
  return reason ? { playable: false, reason } : { playable: true };
}

/** Whether the sign of a die fits a card: an Event die and a Will of the West fit every one. */
export const dieFitsCard = (face: string, cardId: string): boolean => {
  const icon = EVENT_CARD_BY_ID[cardId]?.eventIcon;
  return face === 'event' || face === 'will_of_the_west' || face === icon || (face === 'muster_army' && (icon === 'muster' || icon === 'army'));
};

export function canPlayEventCardWithDie(state: WotrState, die: ActionDie, cardId: string): boolean {
  const def = EVENT_CARD_BY_ID[cardId];
  return Boolean(def) && def!.side === state.activeSide && die.side === state.activeSide && !die.used && !die.inHuntBox && dieFitsCard(die.face, cardId) &&
    getEventCardPlayability(state, cardId).playable;
}

/** After the Ents one more Character card can be played without a die. */
export const FREE = 'free';

function begin(state: WotrState, dieId: string, cardId: string): { s: WotrState; face: string } | null {
  if (!state.players[state.activeSide].hand.includes(cardId)) return null;
  const die = readyDie(state, dieId, () => true);
  const free = Boolean(state.freeCard) && dieId === FREE && cardId.startsWith('fp_character') && getEventCardPlayability(state, cardId).playable;
  if (!free && !(die && canPlayEventCardWithDie(state, die, cardId))) return null;
  const s = cloneWotr(state);
  const p = s.players[s.activeSide];
  p.hand = p.hand.filter((id) => id !== cardId);
  (CARDS[cardId]!.stays ? p.tableCards : p.discard).push(cardId);
  s.freeCard = false;
  const used = s.dice.find((d) => d.id === dieId);
  if (used) used.used = true;
  return { s, face: used?.face ?? FREE };
}

/** Plays the card on `s` as far as the answers go. Returns the question that is still open. */
function run(s: WotrState, cardId: string, face: string, answers: readonly string[]): CardQuestion | null {
  const side = s.activeSide;
  const card = EVENT_CARD_BY_ID[cardId]!;
  addLog(s, side, 'event', `{${side}} [play|plays] “${card.name}”.`);
  tellStory(s, { kind: 'card', side, cardId, lines: [], at: [], dice: [] });
  // By number: later steps of the card tell their own stories.
  const event = storyOf(s, 'card') as Extract<StoryEvent, { kind: 'card' }>;
  let next = 0;
  let over = false;
  const play: Play = {
    s, side, me: `{${side}}`,
    ask: (text, options, pick) => {
      const answer = answers[next++];
      if (answer === undefined || !options.some((o) => o.id === answer)) throw new Unanswered({ text, options, pick: options.some((o) => o.id === pick) ? pick! : options[0]!.id });
      return answer;
    },
    say: (text, ...at) => {
      event.lines.push(text);
      event.at!.push(...at.filter((id) => !event.at!.includes(id)));
      addLog(s, side, 'event', text);
    },
    roll: (n, target) => {
      const dice = rollDice(s, n);
      const hits = dice.filter((d) => d >= target).length;
      event.dice!.push({ side, name: card.name, dice, target, hits: target === 0 ? dice.reduce((a, b) => a + b, 0) : hits });
      return target === 0 ? dice.reduce((a, b) => a + b, 0) : hits;
    },
    handOver: () => { over = true; },
  };
  try {
    if (face === 'event' && cardId !== TABLE.palantir) drawForEventDie(play, card.deck.endsWith('strategy') ? 'strategy' : 'character');
    CARDS[cardId]!.play(play);
  } catch (question) {
    if (question instanceof Unanswered) return question.question;
    throw question;
  }
  if (!over) advanceActionTurn(s);
  return null;
}

/** Gandalf the Grey as the guide, and the Palantír, bring a new card for one that an Event die has played. */
function drawForEventDie(p: Play, kind: 'strategy' | 'character'): void {
  const { s, side } = p;
  if (side === 'fp' && s.fellowship.guideId === 'gandalf_grey') {
    if (drawCard(s, 'fp', kind)) p.say(`Gandalf the Grey guides the Fellowship: {fp} [draw|draws] a ${kind === 'strategy' ? 'Strategy' : 'Character'} card.`);
  }
  if (side === 'shadow' && onTable(s, 'shadow', TABLE.palantir)) {
    const deck = p.ask('The Palantír shows you another card. From which deck?', [{ id: 'strategy', label: 'Strategy deck' }, { id: 'character', label: 'Character deck' }]) as 'strategy' | 'character';
    if (drawCard(s, 'shadow', deck)) p.say(`The Palantír: {shadow} [draw|draws] a ${deck === 'strategy' ? 'Strategy' : 'Character'} card.`);
  }
}

/** What the card wants to know next. Null: nothing more, or it cannot be played. */
export function cardQuestion(state: WotrState, dieId: string, cardId: string, answers: readonly string[]): CardQuestion | null {
  const begun = begin(state, dieId, cardId);
  return begun && run(begun.s, cardId, begun.face, answers);
}

/** Plays the card with all of its answers. If one is missing, nothing happens. */
export function actionPlayEventCard(state: WotrState, dieId: string, cardId: string, answers: readonly string[] = []): WotrState {
  const begun = begin(state, dieId, cardId);
  return !begun || run(begun.s, cardId, begun.face, answers) ? state : begun.s;
}

/** The answers that the computer gives. */
export function answersFor(state: WotrState, dieId: string, cardId: string): string[] {
  const answers: string[] = [];
  for (let i = 0; i < 40; i++) {
    const question = cardQuestion(state, dieId, cardId, answers);
    if (!question) break;
    answers.push(question.pick);
  }
  return answers;
}

/** No more cards after the Ents. */
export function endFreeCard(state: WotrState): WotrState {
  if (!state.freeCard) return state;
  const next = cloneWotr(state);
  next.freeCard = false;
  advanceActionTurn(next);
  return next;
}

// ---- What a card makes the other side decide ----

export function answerChoice(state: WotrState, answer: string): WotrState {
  const choice = state.pendingChoice;
  if (!choice?.options.some((o) => o.id === answer)) return state;
  const s = cloneWotr(state);
  const { cardId, memo = {} } = choice;
  s.pendingChoice = null;
  // An event of its own: the other screen has closed the card by now.
  const note = (text: string) => did(s, choice.side, 'event', text);
  if (cardId === 'sh_strategy_06') {
    const [id, kind] = answer.split(':') as [string, 'regular' | 'elite' | 'leader'];
    const nation = memo.nation as FpNationId;
    const reg = s.regions[id]!;
    const army = [reg.army, reg.besiegedArmy].find((a) => a?.side === 'fp')!;
    if (kind === 'leader') army.leaders[nation]! -= 1;
    else army.units.find((u) => u.nation === nation)![kind] -= 1;
    tidyRegion(s, id);
    note(`{fp} [give|gives] up 1 ${unitWord(kind, nation)} in ${placeName(id)}.`);
  } else if (cardId === 'sh_character_13') {
    const who = memo.who as CompanionId;
    if (answer === 'bear') {
      s.fellowship.corruption += COMPANIONS[who].level;
      note(`The Fellowship takes ${COMPANIONS[who].level} Corruption: ${Math.min(12, s.fellowship.corruption)} of 12.`);
    } else {
      leaveFellowship(s, who, true);
      note(`${COMPANIONS[who].name} dies.`);
    }
  } else if (cardId === 'sh_character_14') {
    const who = answer as CompanionId;
    const lost = s.fellowship.mordorStep !== null;
    leaveFellowship(s, who, lost);
    note(lost ? `${COMPANIONS[who].name} is lost in Mordor.` : `${COMPANIONS[who].name} leaves the Fellowship.`);
    const left = Number(memo.left) - 1;
    if (left > 0 && s.fellowship.companions.length > 0) {
      s.pendingChoice = breaking(s, left);
      return s;
    }
  } else {
    answerHuntChoice(s, cardId, answer, memo);
    return s;
  }
  advanceActionTurn(s);
  return s;
}

function leaveFellowship(s: WotrState, who: CompanionId, dies: boolean): void {
  const f = s.fellowship;
  f.companions = f.companions.filter((c) => c !== who);
  if (dies) fall(s, who);
  else {
    setDown(s, who, f.regionId);
    tidyRegion(s, f.regionId);
  }
  chooseGuide(s);
}

// ---- Cards on the table that the enemy wants to get rid of ----

export interface Removal {
  cardId: string;
  dieIds: string[];
  /** Cards that have to go as well: one for each list. */
  cards: string[][];
  ring: boolean;
  text: string;
}

/** Every card on the enemy’s table that this side can pay to remove right now. */
export function removals(state: WotrState, side: Side): Removal[] {
  if (!canStartAction(state) || state.activeSide !== side) return [];
  const dice = getUnusedDice(state, side);
  const all = dice.map((d) => d.id);
  const will = dice.filter((d) => d.face === 'will_of_the_west').map((d) => d.id);
  const list: Removal[] = [];
  if (side === 'shadow') {
    const by = (icon: string) => state.players.shadow.hand.filter((id) => EVENT_CARD_BY_ID[id]!.eventIcon === icon);
    for (const cardId of [TABLE.powerTooGreat, TABLE.tomBombadil]) {
      if (onTable(state, 'fp', cardId) && by('army').length > 0 && by('character').length > 0 && all.length > 0) {
        list.push({ cardId, dieIds: all, cards: [by('army'), by('character')], ring: false, text: 'Any die and two cards: one with the Army sign, one with the Character sign.' });
      }
    }
    return list;
  }
  if (onTable(state, 'shadow', TABLE.denethor)) {
    const there = state.regions.minas_tirith!.besiegedArmy?.companions.some((c) => c.startsWith('gandalf') || c === 'aragorn');
    const dieIds = there ? all : will;
    if (dieIds.length > 0) list.push({ cardId: TABLE.denethor, dieIds, cards: [], ring: false, text: there ? 'Any die.' : 'A Will of the West die.' });
  }
  if (onTable(state, 'shadow', TABLE.palantir)) {
    const ring = will.length === 0;
    const dieIds = ring ? (state.rings.some((r) => r.owner === 'fp') && !state.ringUsedThisTurn ? all : []) : will;
    if (dieIds.length > 0) list.push({ cardId: TABLE.palantir, dieIds, cards: [], ring, text: ring ? 'Any die and an Elven Ring.' : 'A Will of the West die.' });
  }
  return list;
}

export function actionRemoveTableCard(state: WotrState, dieId: string, cardId: string, paid: readonly string[] = []): WotrState {
  const side = state.activeSide;
  const offer = removals(state, side).find((r) => r.cardId === cardId);
  if (!offer?.dieIds.includes(dieId) || offer.cards.some((list, i) => !list.includes(paid[i] ?? ''))) return state;
  const s = cloneWotr(state);
  s.dice.find((d) => d.id === dieId)!.used = true;
  const p = s.players[side];
  p.hand = p.hand.filter((id) => !paid.includes(id));
  p.discard.push(...paid);
  if (offer.ring) s.rings.find((r) => r.owner === 'fp')!.owner = 'shadow';
  discardFromTable(s, otherSide(side), cardId);
  const text = `{${side}} [remove|removes] “${EVENT_CARD_BY_ID[cardId]!.name}” from the table.`;
  addLog(s, side, 'event', text);
  tellStory(s, { kind: 'act', side, text });
  advanceActionTurn(s);
  return s;
}

/** For the tests: every card has a rule. */
export const hasRule = (cardId: string): boolean => Boolean(CARDS[cardId]);
