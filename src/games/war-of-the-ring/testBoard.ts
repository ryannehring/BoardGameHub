import { COMPANIONS } from './mapData';
import type { ActionDieFace, ArmyStack, CompanionId, CompanionRuntime, HuntTile, MinionId, MinionRuntime, NationId, Side, WotrState } from './types';
import { confirmHuntAllocation, createWotrGame, emptyStack, endFellowshipPhase, lift, setDown } from './wotrEngine';

/* Situations for the tests, built by hand. */

type Troops = Partial<Record<NationId, [regular: number, elite: number]>>;
interface People { leaders?: ArmyStack['leaders']; nazgul?: number; companions?: CompanionId[]; minions?: MinionId[] }

/** A match in its first action phase, with just these dice. */
export function board(side: Side, faces: ActionDieFace[], other: ActionDieFace[] = ['event', 'event'], seed = 707): WotrState {
  const state = confirmHuntAllocation(endFellowshipPhase(createWotrGame({ fpName: 'Anna', shadowName: 'Max', seed })), 0);
  state.activeSide = side;
  setDice(state, side === 'fp' ? { fp: faces, shadow: other } : { fp: other, shadow: faces });
  return state;
}

export function setDice(state: WotrState, dice: Record<Side, ActionDieFace[]>, eyes = 0): void {
  state.dice = (['fp', 'shadow'] as const).flatMap((s) => dice[s].map((face, i) => ({ id: `${s}_${i}`, side: s, face, used: false, inHuntBox: false })));
  for (let i = 0; i < eyes; i++) state.dice.push({ id: `eye_${i}`, side: 'shadow', face: 'eye', used: true, inHuntBox: true });
}

const stack = (side: Side, troops: Troops, people: People): ArmyStack => ({
  ...emptyStack(side), leaders: { ...people.leaders }, nazgul: people.nazgul ?? 0,
  units: (Object.entries(troops) as [NationId, [number, number]][]).map(([nation, [regular, elite]]) => ({ nation, regular, elite })),
});

/** Puts an army into a region, instead of whoever was there. */
export function army(state: WotrState, regionId: string, side: Side, troops: Troops, people: People = {}, inside = false): void {
  const reg = state.regions[regionId]!;
  reg[inside ? 'besiegedArmy' : 'army'] = stack(side, troops, people);
  for (const who of [...(people.companions ?? []), ...(people.minions ?? [])]) {
    lift(state, who);
    state.fellowship.companions = state.fellowship.companions.filter((c) => c !== who);
    setDown(state, who, regionId, inside);
  }
}

export function empty(state: WotrState, ...regionIds: string[]): void {
  for (const id of regionIds) state.regions[id]!.army = null;
}

/** Somebody stands on the map. */
export function on(state: WotrState, who: CompanionId | MinionId, regionId: string): void {
  if (who in COMPANIONS) state.fellowship.companions = state.fellowship.companions.filter((c) => c !== who);
  setDown(state, who, regionId);
}

export function atWar(state: WotrState, ...nations: NationId[]): void {
  for (const nation of nations) Object.assign(state.politics[nation], { active: true, step: 0 });
}

export const tileOf = (damage: HuntTile['damage'], more: Partial<HuntTile> = {}): HuntTile =>
  ({ id: `t_${String(damage)}_${Object.keys(more).join('')}`, damage, reveal: false, stop: false, side: 'standard', label: String(damage), ...more });

/** Everything on the board that is different now, in short words. */
export function changes(a: WotrState, b: WotrState): string[] {
  const out: string[] = [];
  const add = (n: number, what: string) => {
    if (n !== 0) out.push(`${n > 0 ? '+' : '-'}${Math.abs(n)} ${what}`);
  };
  const armies = (s: WotrState, id: string) => [s.regions[id]!.army, s.regions[id]!.besiegedArmy];
  for (const id of Object.keys(a.regions)) {
    for (const nation of Object.keys(a.politics) as NationId[]) {
      for (const kind of ['regular', 'elite'] as const) {
        const n = (s: WotrState) => armies(s, id).reduce((sum, x) => sum + (x?.units.find((u) => u.nation === nation)?.[kind] ?? 0), 0);
        add(n(b) - n(a), `${nation} ${kind} ${id}`);
      }
      const leaders = (s: WotrState) => armies(s, id).reduce((sum, x) => sum + ((x?.leaders as Record<string, number> | undefined)?.[nation] ?? 0), 0);
      add(leaders(b) - leaders(a), `${nation} leader ${id}`);
    }
    const nazgul = (s: WotrState) => s.regions[id]!.loneNazgul + armies(s, id).reduce((sum, x) => sum + (x?.nazgul ?? 0), 0);
    add(nazgul(b) - nazgul(a), `nazgul ${id}`);
    if (a.regions[id]!.control !== b.regions[id]!.control) out.push(`${id} is ${b.regions[id]!.control}`);
  }
  const earlier: Record<string, CompanionRuntime | MinionRuntime> = { ...a.companions, ...a.minions };
  for (const [who, now] of Object.entries({ ...b.companions, ...b.minions })) {
    const was = earlier[who]!;
    if (now.status !== was.status || (now.status === 'on_map' && now.regionId !== was.regionId)) out.push(`${who} ${now.status === 'on_map' ? now.regionId : now.status}`);
  }
  for (const nation of Object.keys(a.politics) as NationId[]) {
    if (a.politics[nation].step !== b.politics[nation].step) out.push(`${nation} ${b.politics[nation].step}`);
    if (a.politics[nation].active !== b.politics[nation].active) out.push(`${nation} active`);
  }
  add(b.fellowship.corruption - a.fellowship.corruption, 'corruption');
  if (a.fellowship.regionId !== b.fellowship.regionId) out.push(`fellowship ${b.fellowship.regionId}`);
  if (a.fellowship.revealed !== b.fellowship.revealed) out.push(b.fellowship.revealed ? 'found' : 'hidden');
  if (a.fellowship.guideId !== b.fellowship.guideId) out.push(`guide ${b.fellowship.guideId}`);
  for (const t of b.huntAside ?? []) if (!a.huntAside?.some((x) => x.id === t.id)) out.push(`tile ${t.label}`);
  for (const side of ['fp', 'shadow'] as const) {
    for (const id of b.players[side].tableCards) if (!a.players[side].tableCards.includes(id)) out.push(`${id} stays`);
    for (const id of a.players[side].tableCards) if (!b.players[side].tableCards.includes(id)) out.push(`${id} leaves`);
    add(b.players[side].hand.length - a.players[side].hand.length, `cards ${side}`);
  }
  return out.sort();
}
