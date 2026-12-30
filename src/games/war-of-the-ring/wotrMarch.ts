import { REGION_BY_ID } from './mapData';
import { join, leaveSaruman, splitArmy, startBattle, type AttackOptions } from './wotrBattle';
import {
  TABLE, armyHasAnyLeader, capital, count, enterRegion, getArmyUnitCount, isOpenForArmy, nationName, onTable, otherSide, placeName, tidyRegion,
} from './wotrCore';
import type { ArmyStack, Side, WotrState } from './types';

/* Armies on the road: where they may go, and what they find there. */

/** Places that a card on the table closes to the Shadow. */
const SHELTER: Record<string, readonly string[]> = {
  [TABLE.powerTooGreat]: ['lorien', 'rivendell', 'grey_havens'],
  [TABLE.tomBombadil]: ['old_forest', 'the_shire', 'buckland'],
};

function shelteredBy(state: WotrState, side: Side, regionId: string): string | null {
  if (side !== 'shadow') return null;
  const card = Object.keys(SHELTER).find((id) => SHELTER[id]!.includes(regionId) && onTable(state, 'fp', id));
  return card ? (card === TABLE.powerTooGreat ? 'A Power too Great protects this place.' : 'Tom Bombadil protects this place.') : null;
}

const atWar = (state: WotrState, army: ArmyStack): boolean => army.units.every((u) => state.politics[u.nation].step === 0);

/** Nations that are not at war stay out of the lands of all others. */
function borderProblem(state: WotrState, army: ArmyStack, toId: string): string | null {
  const land = REGION_BY_ID[toId]!.nation;
  const waiting = army.units.find((u) => state.politics[u.nation].step > 0 && land !== null && u.nation !== land);
  return waiting ? `${capital(nationName(waiting.nation))} cannot enter other lands before the war.` : null;
}

export interface Road {
  canMove: boolean;
  canAttack: boolean;
  reason?: string;
}

/** What an army can do in the next region, as a whole. */
export function canMoveArmyBetween(state: WotrState, side: Side, fromId: string, toId: string, army = state.regions[fromId]?.army ?? null): Road {
  const no = (reason?: string): Road => ({ canMove: false, canAttack: false, reason });
  const to = state.regions[toId];
  if (!to || !REGION_BY_ID[fromId]?.neighbors.includes(toId)) return no();
  if (!army || army.side !== side || getArmyUnitCount(army) === 0) return no();
  const sheltered = shelteredBy(state, side, toId);
  if (sheltered) return no(sheltered);
  if (to.army && to.army.side !== side) {
    return atWar(state, army) ? { canMove: false, canAttack: true } : no('Only units of nations at war can attack.');
  }
  const border = borderProblem(state, army, toId);
  if (border) return no(border);
  if (getArmyUnitCount(to.army) + getArmyUnitCount(army) > 10) return no('More than 10 units do not fit into one region.');
  return { canMove: true, canAttack: false };
}

function attackersIn(state: WotrState, side: Side, regionId: string): ArmyStack | null {
  const reg = state.regions[regionId]!;
  return [reg.besiegedArmy, reg.army].find((a) => a?.side === side) ?? null;
}

/** Like the whole army, but only with the units that may fight. */
export function attackParty(state: WotrState, side: Side, fromId: string, keepOne = false): { going: ArmyStack; staying: ArmyStack | null } | null {
  const army = attackersIn(state, side, fromId);
  if (!army) return null;
  const party = splitArmy(state, army, { keepOne, warOnly: true });
  return getArmyUnitCount(party.going) > 0 ? party : null;
}

/** Enemies that the army in this region can attack: next to it, behind the walls it besieges, or before its own walls. */
export function attackTargets(state: WotrState, side: Side, fromId: string): string[] {
  const reg = state.regions[fromId]!;
  if (!attackParty(state, side, fromId)) return [];
  if (reg.besiegedArmy?.side === side) return shelteredBy(state, side, fromId) ? [] : [fromId];
  const here = reg.besiegedArmy && !shelteredBy(state, side, fromId) ? [fromId] : [];
  return [...here, ...REGION_BY_ID[fromId]!.neighbors.filter((id) => state.regions[id]!.army?.side === otherSide(side) && !shelteredBy(state, side, id))];
}

const marchers = (state: WotrState, side: Side, from: string): ArmyStack => {
  const reg = state.regions[from]!;
  return (reg.besiegedArmy?.side === side ? reg.besiegedArmy : reg.army)!;
};

/** "5 units from Umbar to Pelargir, and leaves 1 unit behind", before it happens. */
export function marchWords(state: WotrState, side: Side, path: readonly string[], keepOne = false): string {
  const { going, staying } = splitArmy(state, marchers(state, side, path[0]!), { keepOne });
  return `${count(getArmyUnitCount(going), 'unit')} from ${placeName(path[0]!)} to ${placeName(path[path.length - 1]!)}${
    staying ? `, and [leave|leaves] ${count(getArmyUnitCount(staying), 'unit')} behind` : ''}`;
}

/** An army marches one step or more. It picks up nobody on the way. True if it takes the place where it ends. */
export function marchArmy(state: WotrState, side: Side, path: readonly string[], keepOne = false): boolean {
  const from = path[0]!;
  const to = path[path.length - 1]!;
  const reg = state.regions[from]!;
  const { going, staying } = splitArmy(state, marchers(state, side, from), { keepOne });
  if (reg.besiegedArmy?.side === side) reg.besiegedArmy = staying;
  else reg.army = staying;
  leaveSaruman(state, going, from);
  tidyRegion(state, from);
  // What lies on the way and is not defended is taken.
  for (const id of path.slice(1, -1)) enterRegion(state, side, id);
  join(state, going, to);
  return enterRegion(state, side, to);
}

/** Every region an army reaches in so many steps over open ground, with the way. */
export function marchWays(state: WotrState, side: Side, fromId: string, steps: number): Record<string, string[]> {
  const reg = state.regions[fromId]!;
  const army = reg.army?.side === side ? reg.army : null;
  const ways: Record<string, string[]> = {};
  if (!army) return ways;
  let layer = [[fromId]];
  for (let step = 0; step < steps; step++) {
    const next: string[][] = [];
    for (const path of layer) {
      for (const to of REGION_BY_ID[path[path.length - 1]!]!.neighbors) {
        if (to === fromId || ways[to] || !isOpenForArmy(state, side, to) || shelteredBy(state, side, to) || borderProblem(state, army, to)) continue;
        ways[to] = [...path, to];
        next.push(ways[to]);
      }
    }
    layer = next;
  }
  for (const id of Object.keys(ways)) {
    if (getArmyUnitCount(state.regions[id]!.army) + getArmyUnitCount(army) > 10) delete ways[id];
  }
  return ways;
}

/** Splits off the units that may not or shall not fight, and opens the battle. */
export function openBattle(state: WotrState, side: Side, from: string, target: string, { keepOne, ...options }: AttackOptions & { keepOne?: boolean } = {}): void {
  const { going, staying } = attackParty(state, side, from, keepOne)!;
  const reg = state.regions[from]!;
  if (reg.besiegedArmy?.side === side) reg.besiegedArmy = going;
  else reg.army = going;
  startBattle(state, side, from, target, { ...options, rearguard: staying });
}

/** Whether a Character die can lead this army. Saruman can lead an attack, but he never marches out of Orthanc. */
export function hasLeader(state: WotrState, side: Side, fromId: string, toAttack: boolean): boolean {
  const army = attackersIn(state, side, fromId);
  return armyHasAnyLeader(army && (toAttack ? army : { ...army, minions: army.minions.filter((m) => m !== 'saruman') }), state.minions.saruman.status === 'on_map');
}
