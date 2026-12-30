import { afterEach, expect, it, vi } from 'vitest';
import { dealAgain, dealAnew, thisDeal } from './saved';

afterEach(() => vi.unstubAllGlobals());

it('tells two matches with the same seed apart, and knows a kept one again', () => {
  const box = new Map<string, string>();
  vi.stubGlobal('window', { localStorage: { getItem: (key: string) => box.get(key) ?? null, setItem: (key: string, value: string) => box.set(key, value) } });
  dealAnew();
  const kept = thisDeal();
  dealAnew();
  const second = thisDeal();
  expect(second).not.toBe(kept);
  dealAgain(kept);
  expect(thisDeal()).toBe(kept);
  // The next one is neither of them.
  dealAnew();
  expect([kept, second]).not.toContain(thisDeal());
});
