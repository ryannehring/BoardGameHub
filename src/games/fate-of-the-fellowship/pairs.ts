import { HERO_PAIRS } from './data';

export type HeroPair = (typeof HERO_PAIRS)[number];

const share = (a: HeroPair, b: HeroPair) => a.heroes.some((h) => b.heroes.includes(h));
export const freePairs = (taken: readonly HeroPair[]): HeroPair[] => HERO_PAIRS.filter((p) => !taken.some((t) => share(t, p)));
export const hasFrodo = (pairs: readonly HeroPair[]): boolean => pairs.some((p) => p.heroes.includes('frodo-sam'));

/**
 * Who leads whom. Everybody gets the pair they have asked for, unless somebody before them has one of its heroes.
 * The others take what is left, and Frodo and Sam go first.
 */
export function dealPairs(wanted: readonly unknown[], computers = 0): HeroPair[] {
  const taken: HeroPair[] = [];
  const take = (pair: HeroPair | undefined) => {
    if (pair) taken.push(pair);
    return pair;
  };
  const asked = wanted.map((id) => take(freePairs(taken).find((p) => p.id === id)));
  return [...asked, ...Array<undefined>(computers)].map((pair) => pair ?? take(freePairs(taken)[0])!);
}
