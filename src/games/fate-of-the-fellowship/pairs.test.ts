import { describe, expect, it } from 'vitest';
import { HERO_PAIRS } from './data';
import { dealPairs, hasFrodo } from './pairs';

const ids = (wanted: readonly (string | undefined)[], computers = 0) => dealPairs(wanted, computers).map((p) => p.id);

describe('pairs of heroes', () => {
  it('gives everybody what they asked for, and the rest to the computer', () => {
    expect(ids(['bow', undefined], 1)).toEqual(['bow', 'ring', 'white']);
    expect(ids([undefined, 'ring'])).toEqual(['white', 'ring']);
  });

  it('never deals a hero twice', () => {
    expect(ids(['ring', 'hobbits', 'ring'])).toEqual(['ring', 'white', 'bow']);
    for (const a of HERO_PAIRS) for (const b of HERO_PAIRS) {
      const heroes = dealPairs([a.id, b.id], 2).flatMap((p) => p.heroes);
      expect(new Set(heroes).size).toBe(8);
    }
  });

  it('leaves Frodo and Sam to a computer, but not at home', () => {
    expect(hasFrodo(dealPairs(['bow', 'star'], 1))).toBe(true);
    expect(hasFrodo(dealPairs(['bow', 'star']))).toBe(false);
  });
});
