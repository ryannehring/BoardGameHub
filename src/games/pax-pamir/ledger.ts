import { COALITIONS, REGIONS } from './data';
import type { PamirState } from './types';

/*
 * The game only counts its pieces. So that the eye can follow them, every piece on the table gets an id of its
 * own here, and keeps it when it goes somewhere else.
 */

export interface TablePiece {
  id: string;
  /** Which change brought it here; 0 for what was there when this page opened. */
  since: number;
}

export interface Ledger {
  /** By place: `army:persia:british`, `road:herat|persia:russian`, `tribe:persia:2`, `spy:card-7:2`. The newest is last. */
  at: Readonly<Record<string, readonly TablePiece[]>>;
  /** How often pieces have come, gone or moved so far. */
  changes: number;
  made: number;
}

/** Everything on the map and on cards: where, whose supply it comes from, and how many. */
function places(state: PamirState): { place: string; from: string; n: number }[] {
  return [
    ...REGIONS.flatMap((region) => COALITIONS.map((side) => ({ place: `army:${region}:${side}`, from: side as string, n: state.armies[region][side] }))),
    ...Object.entries(state.roads).flatMap(([border, roads]) => COALITIONS.map((side) => ({ place: `road:${border}:${side}`, from: side as string, n: roads[side] }))),
    ...REGIONS.flatMap((region) => state.players.map((_person, seat) => ({ place: `tribe:${region}:${seat}`, from: String(seat), n: state.tribes[region][seat] ?? 0 }))),
    ...state.players.flatMap(({ court }) => court.flatMap((card) => state.players.map((_person, seat) => (
      { place: `spy:${card.id}:${seat}`, from: String(seat), n: card.spies.filter((spy) => spy.seat === seat).length }
    )))),
  ];
}

export function follow(last: Ledger | null, state: PamirState): Ledger {
  const now = places(state).filter(({ place, n }) => n > 0 || last?.at[place]);
  if (last && now.length === Object.keys(last.at).length && now.every(({ place, n }) => last.at[place]?.length === n)) return last;
  const changes = last ? last.changes + 1 : 0;
  let made = last?.made ?? 0;
  const at: Record<string, TablePiece[]> = {};
  const left = new Map<string, TablePiece[]>();
  for (const { place, from, n } of now) {
    const here = last?.at[place] ?? [];
    at[place] = here.slice(0, n);
    left.set(from, [...(left.get(from) ?? []), ...here.slice(n)]);
  }
  for (const { place, from, n } of now) {
    while (at[place]!.length < n) at[place]!.push({ id: left.get(from)!.shift()?.id ?? `${from}-${++made}`, since: changes });
  }
  return { at, changes, made };
}
