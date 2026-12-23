import { describe, expect, it } from 'vitest';
import { runSingleAiStep } from '../games/magical-athlete/ai';
import { applyAction, createMagicalAthleteGame } from '../games/magical-athlete/engine';
import { createSeededRng } from './random';
import { applyPatch, diff, fingerprint } from './statePatch';

const json = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const check = (a: unknown, b: unknown) => {
  const before = JSON.stringify(a);
  const patch = json(diff(a, b));
  const out = applyPatch(a, patch);
  expect(out).toEqual(b);
  expect(fingerprint(out)).toBe(fingerprint(b));
  expect(JSON.stringify(a)).toBe(before);
  return JSON.stringify(patch).length;
};

describe('state patches', () => {
  it('handles every kind of change', () => {
    check({ a: 1, b: { c: [1, 2, 3] } }, { b: { c: [1, 3] }, d: null });
    check([1, 2, 3], []);
    check([], [{ a: 1 }]);
    check({ a: [1] }, { a: { 0: 1 } });
    check({ a: null }, { a: {} });
    check({ v: 1, arr: 2 }, { v: 2, o: 1, d: [1] });
    check(JSON.parse('{"__proto__":{"x":1}}'), JSON.parse('{"__proto__":{"x":2},"y":1}'));
    expect(diff({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBeNull();
  });

  it('sends only the new lines of a full log', () => {
    const log = Array.from({ length: 260 }, (_, i) => ({ id: i, text: `Line number ${i} of the race log` }));
    const next = [...log.slice(2), { id: 260, text: 'new' }, { id: 261, text: 'newer' }];
    expect(check({ log }, { log: next })).toBeLessThan(150);
    const newestFirst = [...next].reverse();
    expect(check({ log: newestFirst }, { log: [{ id: 262, text: 'newest' }, ...newestFirst].slice(0, 260) })).toBeLessThan(150);
  });

  it('rebuilds random changes exactly', () => {
    const rng = createSeededRng(11);
    const pick = (n: number) => Math.floor(rng.next() * n);
    const value = (depth: number): unknown => {
      const kind = pick(depth > 0 ? 6 : 4);
      if (kind < 2) return pick(3);
      if (kind === 2) return ['x', '', null, true][pick(4)];
      if (kind === 3) return 'k' + pick(3);
      if (kind === 4) return Array.from({ length: pick(14) }, () => value(depth - 1));
      return Object.fromEntries(Array.from({ length: pick(5) }, () => ['k' + pick(6), value(depth - 1)]));
    };
    for (let i = 0; i < 3000; i++) check(value(3), value(3));
  });

  it('replays a whole tournament at a small fraction of its size', () => {
    let state = createMagicalAthleteGame({ seed: 7, players: ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, isAi: true })) });
    let held = json(state);
    let full = 0;
    let sent = 0;
    for (let i = 0; i < 400 && state.phase !== 'game_over'; i++) {
      state = runSingleAiStep(state)?.nextState ?? applyAction(state, { type: 'START_NEXT_RACE' });
      const next = json(state);
      full += JSON.stringify(next).length;
      sent += check(held, next);
      held = applyPatch(held, diff(held, next)) as typeof held;
    }
    expect(state.phase).toBe('game_over');
    expect(full / sent).toBeGreaterThan(10);
  });
});
