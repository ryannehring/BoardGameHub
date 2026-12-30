import { describe, expect, it } from 'vitest';
import { attackUnit, createHothGame, type HothState, type UnitKind } from './hothEngine';
import { shotOdds } from './hothOdds';

/** A close-range duel on open snow. */
function duel(attacker: UnitKind, target: UnitKind, figures: number, badge?: 'eweb'): HothState {
  const base = createHothGame({
    scenarioId: 'scout-mission',
    rebelName: 'R',
    empireName: 'E',
    rebelLeader: 'leia',
    empireLeader: 'veers',
    aiSide: 'none',
    seed: 1,
  });
  const side = attacker === 'echo' || attacker === 'speeder' ? 'rebel' : 'empire';
  return {
    ...base,
    // Nobody is asked to roll again here.
    players: base.players.map((player) => ({ ...player, campaign: [] as string[] })) as HothState['players'],
    active: side === 'rebel' ? 0 : 1,
    phase: 'battle',
    terrain: {},
    structures: [],
    units: [
      { id: 'a', side, kind: attacker, col: 4, row: 3, figures: 2, medalValue: 1, badge },
      { id: 't', side: side === 'rebel' ? 'empire' : 'rebel', kind: target, col: 5, row: 3, figures, medalValue: 1 },
      { id: 'spare', side: side === 'rebel' ? 'empire' : 'rebel', kind: 'echo', col: 0, row: 0, figures: 3, medalValue: 1 },
    ],
    orderedIds: ['a'],
  };
}

describe('shotOdds', () => {
  it.each([
    ['echo', 'snowtrooper', 2, undefined],
    ['speeder', 'atat', 1, undefined],
    ['snowtrooper', 'echo', 2, 'eweb'],
    ['echo', 'probe', 1, undefined],
  ] as const)('%s on %s matches rolled results', (attacker, target, figures, badge) => {
    const state = duel(attacker, target, figures, badge);
    const odds = shotOdds(state, 'a', 't')!;
    const runs = 6000;
    let hit = 0;
    let destroy = 0;
    for (let i = 0; i < runs; i += 1) {
      const res = attackUnit({ ...state, rngSeed: (i + 1) * 7919 }, 'a', 't');
      if (!res.ok) throw new Error(res.error);
      if (res.state.lastRoll!.hits > 0) hit += 1;
      if (res.state.lastRoll!.hits >= figures) destroy += 1;
    }
    expect(Math.abs(hit / runs - odds.hit)).toBeLessThan(0.03);
    expect(Math.abs(destroy / runs - odds.destroy)).toBeLessThan(0.03);
  });

  it('counts range and cover dice and leaves the state alone', () => {
    const state = duel('echo', 'snowtrooper', 4);
    const before = JSON.stringify(state);
    expect(shotOdds(state, 'a', 't')!.dice).toBe(3);
    expect(shotOdds({ ...state, terrain: { '5,3': 'ridge' } }, 'a', 't')!.dice).toBe(2);
    expect(JSON.stringify(state)).toBe(before);
  });
});
