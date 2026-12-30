/** Who sits where and plays which leader, in a room and on one device. */
import { distinctNames } from '../../hub/words';
import { LEADER_ORDER } from './std/data';
import { createStdGame } from './std/engine';
import { createSixGame } from './six/engine';
import type { LeaderId } from './six/types';
import { SHORT_NAMES, type AnyState, type Mode, type Seat } from './table/facts';

/** What somebody has chosen before the match. */
export interface Wish { name: string; human: boolean; leader?: unknown; place?: unknown }
export interface Chair { seat: Seat; name: string; human: boolean; leader: LeaderId }

export const MOST: Record<Mode, number> = { std: 4, six: 6 };
/** The host leads the first team. The other Commander comes last, because an Ally is easier in a first game. */
const PLACES: Seat[] = [0, 5, 2, 1, 4, 3];
const COMMANDERS: Partial<Record<Seat, LeaderId>> = { 0: 'muaddib', 3: 'shaddam' };
/** The Allies as the rules recommend them for each side, the simple ones first. */
const ALLIES: LeaderId[][] = [['gurney', 'amber', 'staban', 'jessica'], ['margot', 'feyd', 'irulan']];

/** Simple abilities, so that a newcomer can think about the rest of the game. */
export const EASY: readonly LeaderId[] = ['gurney', 'muaddib', 'amber'];

/** Who can be played at a place, the best choice for a first game first. */
export function leadersFor(mode: Mode, choam: boolean, seat: Seat): LeaderId[] {
  if (mode === 'std') return [...EASY, ...LEADER_ORDER.filter((l) => !EASY.includes(l) && (choam || l !== 'shaddam'))];
  const own = COMMANDERS[seat];
  return own ? [own] : [...ALLIES[seat % 2]!, ...ALLIES[1 - (seat % 2)]!];
}
/** Where a leader usually sits in the game of two teams. */
export const placeOf = (leader: LeaderId): Seat => (leader === 'muaddib' ? 0 : leader === 'shaddam' ? 3 : ALLIES[0]!.includes(leader) ? 2 : 5);

/** Everybody gets what they asked for, unless somebody was quicker, and the others the first one that is free. */
function share<T>(wishes: readonly unknown[], listFor: (i: number) => readonly T[]): T[] {
  const given = wishes.map((w, i) => (wishes.indexOf(w) === i ? listFor(i).find((x) => x === w) : undefined));
  return given.map((x, i) => x ?? (given[i] = listFor(i).find((y) => !given.includes(y))!));
}

/** One chair for each wish, in the same order. In the game of two teams the computer takes the rest. */
export function chairsFor(mode: Mode, choam: boolean, asked: readonly Wish[]): Chair[] {
  const wishes = mode === 'six' ? [...asked, ...Array.from({ length: 6 - asked.length }, (): Wish => ({ name: '', human: false }))] : asked;
  const seats = mode === 'six' ? share(wishes.map((w) => w.place), () => PLACES) : wishes.map((_, i) => i);
  const leaders = share(wishes.map((w) => w.leader), (i) => leadersFor(mode, choam, seats[i]!));
  // A person keeps their name, also when a computer player has the same one.
  const order = wishes.map((_, i) => i).sort((a, b) => Number(wishes[b]!.human) - Number(wishes[a]!.human));
  const names = distinctNames(order.map((i) => (wishes[i]!.human ? wishes[i]!.name.trim() || `Player ${i + 1}` : SHORT_NAMES[leaders[i]!])));
  return wishes.map((w, i) => ({ seat: seats[i]!, name: names[order.indexOf(i)]!, human: w.human, leader: leaders[i]! }));
}

export function newMatch(mode: Mode, choam: boolean, seed: number, chairs: readonly Chair[]): AnyState {
  const seats = [...chairs].sort((a, b) => a.seat - b.seat).map(({ name, human, leader }) => ({ name, human, leader }));
  return mode === 'six' ? createSixGame({ seed, seats }) : createStdGame({ seed, choam, seats });
}
