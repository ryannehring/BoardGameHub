import { describe, expect, it } from 'vitest';
import { chooseForestAiAction } from './ai';
import { CAVE_DEFS, FOREST_CARDS } from './data';
import {
  applyForestAction,
  createForestShuffleGame,
  isPaymentBonusEarned,
  scoreForestShuffle,
} from './engine';
import type { ForestSeatConfig } from './types';

describe('Forest Shuffle data & engine', () => {
  it('contains exact official card counts for Base, Alpine, Woodland Edge & Caves', () => {
    const sum = (exp: string) => FOREST_CARDS.filter((c) => c.expansion === exp).reduce((s, c) => s + c.count, 0);
    expect(sum('base')).toBe(158);
    expect(sum('alpine')).toBe(36);
    expect(sum('woodland')).toBe(36);
    expect(CAVE_DEFS.length).toBe(6);
  });

  it('replays deterministically from a seed and enforces Winter ending', () => {
    const seats: ForestSeatConfig[] = [
      { id: 'p0', name: 'A', color: '#22c55e', isAi: true, aiDifficulty: 'sharp' },
      { id: 'p1', name: 'B', color: '#f59e0b', isAi: true, aiDifficulty: 'casual' },
    ];
    const s1 = createForestShuffleGame(seats, 4242, { alpine: false, woodland: false, collectorsCaves: false });
    const s2 = createForestShuffleGame(seats, 4242, { alpine: false, woodland: false, collectorsCaves: false });
    expect(JSON.stringify(s1)).toBe(JSON.stringify(s2));
    // 158 - 30 removed (2P) - 12 dealt + 3 winter = 119
    expect(s1.deck.length).toBe(119);
    expect(s1.deck.filter((c) => c.startsWith('WINTER:')).length).toBe(3);
  });

  it('detects Color Bonus matching accurately', () => {
    const oakCard = FOREST_CARDS.find((c) => c.symbol === 'Oak')!;
    const beechOnly = FOREST_CARDS.find((c) => c.kind === 'tree' && c.symbol === 'Beech')!;
    expect(isPaymentBonusEarned([oakCard.id], 'Oak', 1)).toBe(true);
    expect(isPaymentBonusEarned([beechOnly.id], 'Oak', 1)).toBe(false);
    expect(isPaymentBonusEarned([oakCard.id], 'Oak', 2)).toBe(false);
  });

  it('completes full 2–4P AI games (Base & with expansions) ending on Winter 3', () => {
    for (const [count, exp] of [
      [2, { alpine: false, woodland: false, collectorsCaves: false }],
      [3, { alpine: true, woodland: true, collectorsCaves: true }],
      [4, { alpine: true, woodland: false, collectorsCaves: true }],
    ] as const) {
      const seats: ForestSeatConfig[] = Array.from({ length: count }, (_, i) => ({
        id: `p${i}`,
        name: `Bot ${i}`,
        color: '#fff',
        isAi: true,
        aiDifficulty: i % 2 === 0 ? 'sharp' : 'casual',
      }));
      let st = createForestShuffleGame(seats, 777 + count, exp);
      let guard = 0;
      while (st.phase === 'playing' && guard++ < 900) {
        st = applyForestAction(st, chooseForestAiAction(st));
      }
      expect(st.phase).toBe('finished');
      expect(st.winterCount).toBe(3);
      expect(st.scores).toHaveLength(count);
      const totals = scoreForestShuffle(st).map((s) => s.total);
      expect(totals.every((t) => Number.isFinite(t) && t >= 0)).toBe(true);
    }
  });
});
