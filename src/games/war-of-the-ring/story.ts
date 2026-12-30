import type { LobbyMember } from '../../hub/lanSync';
import { listNames, personOf, type Person } from '../../hub/words';
import { EVENT_CARD_BY_ID } from './cardsData';
import { COMPANIONS, REGIONS } from './mapData';
import type { ArmyStack, BattleRecord, BattleRollSummary, CompanionId, HuntRecord, HuntShare, MinionId, Side, StoryEvent, WotrState } from './types';
import {
  capital, characterName, count, eliteCount, getArmyUnitCount, getShortestDistance, getUnusedDice, leaderCount, namesOf, nazgulInRegion, otherSide, placeName, sideToAct,
  storyOf, tell,
} from './wotrEngine';

/* What has happened, in the words of whoever reads it, and who has walked where. */

/** Whom "you" means on this screen. Null: nobody, on a shared device or for somebody who watches. */
export type Reader = Side | null;

export const SIDE_NAME: Record<Side, string> = { fp: 'Free Peoples', shadow: 'Shadow' };
export const AI_NAME = 'Nora';

// ---- The sides in the waiting room ----

/**
 * Two people of a waiting room, the Free Peoples first. Whoever tapped a side last has it, and the other one takes
 * what is left. Without any wish they sit down in the order they came. Works with a computer player in the list.
 */
export function sidesOf<T extends { member?: LobbyMember | null }>(people: readonly T[]): [fp: T | undefined, shadow: T | undefined] {
  const wish = (person: T | undefined): { side: Side; at: number } | null => {
    const side = person?.member?.meta?.side;
    return side === 'fp' || side === 'shadow' ? { side, at: Number(person?.member?.meta?.sideAt) || 0 } : null;
  };
  const [a, b] = people;
  const [mine, theirs] = [wish(a), wish(b)];
  const first: Side = mine && (!theirs || theirs.side !== mine.side || mine.at >= theirs.at) ? mine.side : theirs ? otherSide(theirs.side) : 'fp';
  return first === 'fp' ? [a, b] : [b, a];
}

/** Goes with a tap on a side, so that everybody knows which tap was the last one. */
export const nextWish = (members: readonly LobbyMember[]): string => String(1 + Math.max(0, ...members.map((m) => Number(m.meta?.sideAt) || 0)));

// ---- Words ----

export const personIn = (state: WotrState, side: Side, reader: Reader): Person => personOf(state.players[side].name, side === reader);

export const say = (state: WotrState, text: string, reader: Reader): string => capital(tell(text, namesOf(state), reader));

/** "2 units and Gimli", or "the whole army". Null: nobody was hurt. */
function price(before: ArmyStack, after: ArmyStack | null): string | null {
  if (!after) return 'the whole army';
  const units = getArmyUnitCount(before) - getArmyUnitCount(after);
  const weaker = Math.min(eliteCount(before) - eliteCount(after), getArmyUnitCount(after));
  const nazgul = before.nazgul - after.nazgul;
  const leaders = leaderCount(before) - leaderCount(after);
  const gone = [...before.companions, ...before.minions].filter((who) => who !== 'saruman' && ![...after.companions, ...after.minions].includes(who));
  const lost = [
    ...(units > 0 ? [count(units, 'unit')] : []), ...(leaders > 0 ? [count(leaders, 'Leader')] : []),
    ...(nazgul > 0 ? [nazgul === 1 ? 'a Nazgûl' : `${nazgul} Nazgûl`] : []), ...gone.map((who) => characterName(who)),
  ];
  const steps = weaker > 0 ? count(weaker, 'Elite is a Regular now', 'Elites are Regulars now') : null;
  return lost.length === 0 && !steps ? null : [lost.length > 0 ? listNames(lost) : 'nobody', ...(steps ? [steps] : [])].join(', and ');
}

/** One round of a battle once the dice lie still: "You score 2 hits. Max loses 1 unit." */
export function roundWords(state: WotrState, battle: BattleRecord, round: BattleRollSummary, reader: Reader): string[] {
  const line = (side: Side, attacks: boolean) => {
    const [who, other] = [personIn(state, side, reader), personIn(state, otherSide(side), reader)];
    const extra = (round.extra ?? []).filter((e) => e.side === side).reduce((n, e) => n + e.hits, 0);
    const hits = extra + (attacks ? round.attackerHits : round.defenderHits);
    const cost = attacks ? price(round.defenderBefore, round.defenderAfter) : price(round.attackerBefore, round.attackerAfter);
    return `${who.name} score${who.s} ${hits > 0 ? count(hits, 'hit') : 'no hit'}.${cost ? ` ${other.name} lose${other.s} ${cost}.` : ''}`;
  };
  return [line(battle.attackerSide, true), line(otherSide(battle.attackerSide), false), ...round.notes.map((note) => say(state, note, reader))];
}

/** The end of a battle: "Rose holds Osgiliath." and what it cost both. */
export function battleWords(state: WotrState, battle: BattleRecord, reader: Reader): { title: string; text: string } {
  const last = battle.rounds.at(-1);
  const cost = (side: Side, attacks: boolean) => {
    const before = attacks ? battle.attacker : battle.defender;
    return `${personIn(state, side, reader).name} lost ${(last && price(before, attacks ? last.attackerAfter : last.defenderAfter)) ?? 'nobody'}.`;
  };
  return {
    title: say(state, battle.end ?? 'The battle is over.', reader),
    text: last ? `${cost(battle.attackerSide, true)} ${cost(otherSide(battle.attackerSide), false)}` : 'Nobody was hurt.',
  };
}

/** "Max attacks Osgiliath", for as long as it goes on. */
export function battleTitle(state: WotrState, battle: BattleRecord, reader: Reader): string {
  const { name, s } = personIn(state, battle.attackerSide, reader);
  const place = placeName(battle.targetRegionId);
  if (battle.isSiege) return `${name} storm${s} the walls of ${place}`;
  return battle.fromRegionId === battle.targetRegionId ? `${name} break${s} out of ${place}` : `${name} attack${s} ${place}`;
}

export function shareWords(share: HuntShare): string {
  const who = share.companionId && COMPANIONS[share.companionId].name;
  switch (share.by) {
    case 'ring': return `The Ring-bearers take ${share.takes} Corruption.`;
    case 'gollum': return 'Gollum shows the way to the Eye: 1 damage less.';
    case 'card': return share.takes > 0 ? `${EVENT_CARD_BY_ID[share.cardId!]!.name} takes ${share.takes} of it away.` : `${EVENT_CARD_BY_ID[share.cardId!]!.name}: this tile does not count.`;
    default: return `${who} ${share.survives ? 'leads the hunters away and leaves the Fellowship' : 'dies for the Ring-bearers'}: ${share.takes} damage less.`;
  }
}

/** A search for the Fellowship, as far as it has come. */
export function huntWords(hunt: HuntRecord): { title: string; lines: string[] } {
  const lines = hunt.borne.map(shareWords);
  if (hunt.healed) lines.push(`${hunt.healed} Corruption less.`);
  if (hunt.revealed) lines.push(hunt.foundIn ? `The Fellowship was found in ${placeName(hunt.foundIn)}. It has to hide before it can go on.` : 'The Fellowship is found. It has to hide before it can go on.');
  const title = !hunt.tile ? (hunt.borne.length > 0 ? 'No tile is drawn' : 'Nobody finds the Fellowship')
    : hunt.damage > 0 ? `The Hunt does ${hunt.damage} damage`
    : hunt.healed ? 'Help for the Fellowship'
    : hunt.revealed ? 'The Fellowship is found'
    : 'The Hunt does no damage';
  return { title, lines };
}

/** One line for an event. Null: it has nothing to say to anybody. */
export function lineOf(state: WotrState, event: StoryEvent, reader: Reader): string {
  switch (event.kind) {
    case 'act': return say(state, event.text, reader);
    case 'round': return `Round ${event.round} begins. Both sides draw 2 cards.`;
    case 'dice': return 'Both sides have rolled their dice.';
    case 'hunt': {
      const { title, lines } = huntWords(event.hunt);
      return `${title}. ${lines.join(' ')}`.trim();
    }
    case 'battle': {
      if (event.battle.outcome === 'ongoing') return `${battleTitle(state, event.battle, reader)}.`;
      const { title, text } = battleWords(state, event.battle, reader);
      return `${title} ${text}`;
    }
    case 'card': return [say(state, `{${event.side}} [play|plays] “${EVENT_CARD_BY_ID[event.cardId]?.name}”.`, reader), ...event.lines.map((line) => say(state, line, reader))].join(' ');
  }
}

/** What has happened since this player did something, the newest first. Else the last thing at all. */
export function newsSince(state: WotrState, reader: Reader): string[] {
  const own = reader ? state.log.findIndex((e) => e.side === reader && e.category !== 'hunt') : -1;
  const news = state.log.slice(0, own < 0 ? 6 : own).filter((e) => !(e.category === 'system' && /begins/.test(e.text)));
  return (news.length > 0 ? news.slice(0, 12) : state.log.slice(0, 1)).map((e) => say(state, e.text, reader));
}

/** What the player everybody waits for does now. */
export function doing(state: WotrState): string {
  const side = sideToAct(state);
  if (!side) return '';
  const { name } = state.players[side];
  const b = state.battle;
  if (state.pendingHandDiscardSide) return `${name} holds more than 6 cards and puts some away.`;
  if (state.pendingChoice) return `${name} decides about “${EVENT_CARD_BY_ID[state.pendingChoice.cardId]?.name}”.`;
  if (state.phase === 'fellowship_phase') return state.fellowship.progress > 0 ? `${name} decides whether the Fellowship shows itself.` : `${name} looks after the Fellowship before the dice roll.`;
  if (state.phase === 'hunt_allocation') return `${name} decides how many dice search for the Ring.`;
  if (state.phase === 'hunt_damage') return state.pendingTile ? `${name} can stop the Hunt tile.` : `${name} decides who bears the Hunt.`;
  if (state.phase === 'fellowship_found') return `${name} says where the Fellowship was found.`;
  if (b?.step === 'choose_cards') return `${name} can use a card in this battle.`;
  if (b?.step === 'await_continue_or_retreat') return `${name} decides whether to attack again.`;
  if (b?.step === 'defender_choice') return `${name} decides: fight in the open, or behind the walls.`;
  if (b) return `${name} decides: stay and fight, or fall back.`;
  if (state.secondMarch) return `${name} can march with a second army.`;
  if (state.freeCard) return `${name} can play one more Character card.`;
  return `${name} is choosing an action, with ${count(getUnusedDice(state, side).length, 'die', 'dice')} left.`;
}

export function outcome(state: WotrState, reader: Reader): { title: string; reason: string } {
  const who = personIn(state, state.winner!, reader);
  return { title: `${who.name} win${who.s}!`, reason: state.winReason ?? '' };
}

/** How close somebody is to winning, once it gets close. */
export function tension(state: WotrState, reader: Reader): string | null {
  const [fp, shadow] = [personIn(state, 'fp', reader), personIn(state, 'shadow', reader)];
  const { corruption, mordorStep } = state.fellowship;
  const wins = (left: string, who: Person) => `${left}, and ${who.low} win${who.s}!`;
  if (mordorStep === 4) return wins('One more step', fp);
  if (corruption === 10 || corruption === 11) return wins(`${12 - corruption} more Corruption`, shadow);
  if (state.shadowMilitaryVp === 8 || state.shadowMilitaryVp === 9) return wins(count(10 - state.shadowMilitaryVp, 'more point'), shadow);
  if (state.fpMilitaryVp === 3) return wins('1 more point', fp);
  return null;
}

// ---- Who has walked where ----

export interface Travel {
  /** Null: they are new on the map. */
  from: string | null;
  to: string;
  side: Side;
  units: number;
  nazgul: number;
  who: (CompanionId | MinionId)[];
}

/** More than this is not one action: the screen has been away. */
const TOO_MANY = 14;

/** Compares two tables and says who has gone from where to where, so that the pieces can be seen on their way. */
export function travels(before: WotrState, after: WotrState): Travel[] {
  const ways = new Map<string, Travel>();
  const way = (from: string | null, to: string, side: Side): Travel => {
    const key = `${from} ${to} ${side}`;
    if (!ways.has(key)) ways.set(key, { from, to, side, units: 0, nazgul: 0, who: [] });
    return ways.get(key)!;
  };
  /** Every gain comes from the nearest place that has lost something. The rest is new. */
  const match = (side: Side, kind: 'units' | 'nazgul', of: (state: WotrState, id: string) => number) => {
    const diff = new Map(REGIONS.map((r) => [r.id, of(after, r.id) - of(before, r.id)]).filter(([, n]) => n !== 0) as [string, number][]);
    const gains = [...diff].filter(([, n]) => n > 0);
    const pairs = gains.flatMap(([to]) => [...diff].filter(([, n]) => n < 0).map(([from]) => ({ from, to, far: getShortestDistance(from, to) }))).sort((x, y) => x.far - y.far);
    for (const { from, to } of pairs) {
      const n = Math.min(-diff.get(from)!, diff.get(to)!);
      if (n <= 0) continue;
      way(from, to, side)[kind] += n;
      diff.set(from, diff.get(from)! + n);
      diff.set(to, diff.get(to)! - n);
    }
    for (const [to] of gains) if (diff.get(to)! > 0) way(null, to, side)[kind] += diff.get(to)!;
  };
  for (const side of ['fp', 'shadow'] as const) {
    match(side, 'units', (s, id) => [s.regions[id]!.army, s.regions[id]!.besiegedArmy].reduce((n, a) => n + (a?.side === side ? getArmyUnitCount(a) : 0), 0));
  }
  match('shadow', 'nazgul', nazgulInRegion);
  const people = [
    ...(Object.keys(after.companions) as CompanionId[]).map((who) => ({ who, side: 'fp' as const, was: before.companions[who], now: after.companions[who] })),
    ...(Object.keys(after.minions) as MinionId[]).map((who) => ({ who, side: 'shadow' as const, was: before.minions[who], now: after.minions[who] })),
  ];
  for (const { who, side, was, now } of people) {
    if (now.status !== 'on_map' || !now.regionId || (was.status === 'on_map' && was.regionId === now.regionId)) continue;
    const from = was.status === 'in_fellowship' ? before.fellowship.regionId : was.status === 'on_map' ? was.regionId : null;
    way(from === now.regionId ? null : from, now.regionId, side).who.push(who);
  }
  return ways.size > TOO_MANY ? [] : [...ways.values()];
}

/** Where the map has to look to show the Fellowship. */
export const ringPlaces = ({ fellowship: f }: WotrState): string[] => (f.mordorStep === null ? [f.regionId] : ['minas_morgul', 'gorgoroth']);

/** The places the others touched last. Null: nobody has to look there. */
export function lastPlaces(state: WotrState, reader: Reader): { at: string[]; side: Side } | null {
  const act = storyOf(state, 'act');
  const card = storyOf(state, 'card');
  const battle = storyOf(state, 'battle');
  const newest = [act, card, battle].filter((e) => e !== undefined).sort((a, b) => b.id - a.id)[0];
  if (!newest) return null;
  const side = newest.kind === 'battle' ? newest.battle.attackerSide : newest.side;
  const at = newest.kind === 'battle' ? [newest.battle.targetRegionId] : newest.at ?? [];
  return side === reader || at.length === 0 ? null : { at, side };
}
