/**
 * Who a Character die can move and where they can go, shared by the phone and desktop screens.
 * One die moves one, some or all of your characters, each once, so the screens build a plan of moves
 * and send it as one `actionMoveCharacters`. Pure and read-only. The engine stays the judge:
 * wotrMovers.test.ts checks that every move and plan offered here is one the engine accepts.
 */
import { COMPANIONS, MINIONS, REGIONS, REGION_BY_ID } from './mapData';
import type { CompanionId, MinionId, Side, WotrState } from './types';
import { companionMoveLimit, type CharacterMove } from './wotrEngine';

export type SummonId = 'aragorn' | 'gandalf_white' | MinionId;
export type MoverId = CompanionId | 'nazgul' | MinionId;

/**
 * Regions between two places: the same count as the engine's `getShortestDistance` (the map never changes),
 * worked out once per starting region so the screens can sort and filter every region cheaply.
 */
const distanceMaps = new Map<string, Map<string, number>>();
function distance(from: string, to: string): number {
  let map = distanceMaps.get(from);
  if (!map) {
    map = new Map([[from, 0]]);
    const queue = [from];
    while (queue.length) {
      const u = queue.shift()!;
      for (const v of REGION_BY_ID[u]?.neighbors ?? []) {
        if (!map.has(v)) {
          map.set(v, map.get(u)! + 1);
          queue.push(v);
        }
      }
    }
    distanceMaps.set(from, map);
  }
  return map.get(to) ?? 99;
}

/** A character a Character die can move: a separated companion, or Nazgûl (one entry per region) and minions. */
export interface Mover {
  id: MoverId;
  from: string;
  count: number;
}

export function getMovers(state: WotrState, side: Side): Mover[] {
  // The engine lifts a character out of the region's field army or from among the characters standing
  // there on their own. One inside a besieged garrison (`besiegedArmy`) can't be moved, so it isn't offered.
  if (side === 'fp') {
    return (Object.keys(COMPANIONS) as CompanionId[])
      .filter((c) => {
        // Level-0 companions (Gollum) can never move with a die; the engine rejects them.
        if (companionMoveLimit(c) <= 0) return false;
        const rid = state.companions[c].status === 'on_map' ? state.companions[c].regionId : null;
        if (!rid) return false;
        const reg = state.regions[rid];
        return Boolean(reg?.army?.companions.includes(c) || reg?.freeCompanions.includes(c));
      })
      .map((c) => ({ id: c, from: state.companions[c].regionId!, count: 1 }));
  }
  const out: Mover[] = [];
  for (const r of REGIONS) {
    const reg = state.regions[r.id];
    const n = reg.loneNazgul + (reg.army?.side === 'shadow' ? reg.army.nazgul : 0);
    if (n > 0) out.push({ id: 'nazgul', from: r.id, count: n });
  }
  for (const m of ['witch_king', 'mouth_of_sauron'] as const) {
    const rt = state.minions[m];
    if (rt.status !== 'on_map' || !rt.regionId) continue;
    const reg = state.regions[rt.regionId];
    if (reg?.army?.minions.includes(m) || reg?.loneMinions.includes(m)) {
      out.push({ id: m, from: rt.regionId, count: 1 });
    }
  }
  return out;
}

/** Legal destinations for one mover, nearest first. */
export function getMoverTargets(state: WotrState, side: Side, m: Mover): string[] {
  if (side === 'fp' && companionMoveLimit(m.id as CompanionId) <= 0) return [];
  return REGIONS.filter((r) => {
    if (r.id === m.from) return false;
    const reg = state.regions[r.id];
    if (side === 'fp') {
      return reg.army?.side !== 'shadow' && distance(m.from, r.id) <= companionMoveLimit(m.id as CompanionId);
    }
    if (
      r.settlement === 'stronghold' &&
      reg.control === 'fp' &&
      !reg.besiegedArmy &&
      reg.army?.side !== 'shadow'
    ) {
      return false;
    }
    return m.id !== 'mouth_of_sauron' || distance(m.from, r.id) <= 3;
  })
    .map((r) => r.id)
    .sort((a, b) => distance(m.from, a) - distance(m.from, b));
}

export const moverName = (m: Mover) =>
  m.id === 'nazgul' ? 'Nazgûl' : m.id in MINIONS ? MINIONS[m.id as MinionId].name : COMPANIONS[m.id as CompanionId].name;

/** The movers still free once the planned moves are taken out: planned characters drop off, Nazgûl counts go down. */
export function remainingMovers(state: WotrState, side: Side, plan: readonly CharacterMove[]): Mover[] {
  return getMovers(state, side)
    .map((m) => ({
      ...m,
      count:
        m.id === 'nazgul'
          ? m.count - plan.filter((p) => p.who === 'nazgul' && p.from === m.from).length
          : plan.some((p) => p.who === m.id)
          ? 0
          : m.count,
    }))
    .filter((m) => m.count > 0);
}

/**
 * Where a mover can go as part of the plan, nearest first: its own reach and, for a companion, any destination
 * another companion from the same region is already heading to (it joins that group and travels as far as the
 * group's highest Level).
 */
export function planTargets(state: WotrState, side: Side, plan: readonly CharacterMove[], m: Mover): string[] {
  const own = getMoverTargets(state, side, m);
  if (side !== 'fp') return own;
  // A Level-0 companion cannot travel even with a faster group member.
  if (companionMoveLimit(m.id as CompanionId) <= 0) return [];
  const seen = new Set(own);
  const joins = plan
    .filter((p) => p.from === m.from && p.who !== m.id && p.to !== m.from && !seen.has(p.to))
    .map((p) => p.to);
  return [...own, ...new Set(joins)].sort((a, b) => distance(m.from, a) - distance(m.from, b));
}

/** The other planned companions a move travels with: same start, same destination. */
export function groupOf(plan: readonly CharacterMove[], move: CharacterMove): CharacterMove[] {
  return plan.filter((p) => p !== move && p.who !== move.who && p.from === move.from && p.to === move.to);
}

/**
 * The planned moves that still hold, in order. A move drops out when its character is no longer free, or when it
 * only reached its destination with a companion whose move was taken back.
 */
export function validPlan(state: WotrState, side: Side, plan: readonly CharacterMove[]): CharacterMove[] {
  const kept: CharacterMove[] = [];
  for (const p of plan) {
    const m = remainingMovers(state, side, kept).find((x) => x.id === p.who && x.from === p.from);
    if (m && planTargets(state, side, kept, m).includes(p.to)) kept.push(p);
  }
  return kept;
}
