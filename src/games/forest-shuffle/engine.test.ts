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

  it('Mole lets you keep playing paid cards until you stop', () => {
    const seats: ForestSeatConfig[] = [
      { id: 'p0', name: 'A', color: '#22c55e', isAi: false, aiDifficulty: 'sharp' },
      { id: 'p1', name: 'B', color: '#f59e0b', isAi: true, aiDifficulty: 'casual' },
    ];
    const s = createForestShuffleGame(seats, 11, { alpine: false, woodland: false, collectorsCaves: false });
    const p0 = s.players[0];
    const moleId = FOREST_CARDS.find((c) => c.bottom?.name === 'Mole')!.id;
    const freeTree = FOREST_CARDS.find((c) => c.kind === 'tree' && (c.cost ?? 9) === 0)!;
    const fillers = FOREST_CARDS.filter((c) => c.kind === 'tree').slice(0, 3).map((c) => c.id);
    p0.forest = [{
      uid: 'tree-1', defId: 'sapling', isSapling: true, isShrub: false,
      name: 'Sapling', symbol: null, tags: ['Tree'], top: [], bottom: [], left: [], right: [],
    }];
    p0.hand = [moleId, fillers[0], fillers[1], freeTree.id, fillers[2]];
    // Play Mole (bottom, cost 2) onto the sapling.
    let st = applyForestAction(s, {
      type: 'play-dweller', handIndex: 0, side: 'bottom', targetTreeUid: 'tree-1', paymentIndices: [1, 2],
    });
    expect(st.activePlayerIndex).toBe(0);
    expect(st.pending[0]).toMatchObject({ kind: 'mole-play' });
    // AI must answer with a paid play or Done — never a draw.
    const aiMove = chooseForestAiAction({ ...st, players: st.players.map((p) => ({ ...p })) });
    expect(['play-tree', 'play-dweller', 'skip-pending']).toContain(aiMove.type);
    // Play the free tree as a Mole play; the turn continues.
    const treeIdx = st.players[0].hand.indexOf(freeTree.id);
    expect(treeIdx).toBeGreaterThanOrEqual(0);
    st = applyForestAction(st, { type: 'play-tree', handIndex: treeIdx, paymentIndices: [] });
    expect(st.players[0].forest.length).toBe(2);
    expect(st.activePlayerIndex).toBe(0);
    expect(st.pending[0]).toMatchObject({ kind: 'mole-play' });
    // Done ends the turn.
    st = applyForestAction(st, { type: 'skip-pending' });
    expect(st.pending).toHaveLength(0);
    expect(st.activePlayerIndex).toBe(1);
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

  it('rejects illegal payment counts and enforces the 10-card hand limit on draw', () => {
    const seats: ForestSeatConfig[] = [
      { id: 'p0', name: 'A', color: '#22c55e', isAi: false, aiDifficulty: 'sharp' },
      { id: 'p1', name: 'B', color: '#f59e0b', isAi: false, aiDifficulty: 'casual' },
    ];
    const st = createForestShuffleGame(seats, 818, { alpine: false, woodland: false, collectorsCaves: false });
    const priceyTree = FOREST_CARDS.find((c) => c.kind === 'tree' && (c.cost ?? 0) >= 2)!;
    st.players[0].hand = [priceyTree.id];
    expect(() => applyForestAction(st, { type: 'play-tree', handIndex: 0, paymentIndices: [] })).toThrow();

    // Hand of 10 cards cannot draw more cards
    st.players[0].hand = FOREST_CARDS.slice(0, 10).map((c) => c.id);
    expect(() => applyForestAction(st, { type: 'draw-deck' })).toThrow();
  });

  it('draws from clearing or deck accurately and replays full match scores deterministically', () => {
    const seats: ForestSeatConfig[] = [
      { id: 'p0', name: 'A', color: '#22c55e', isAi: true, aiDifficulty: 'sharp' },
      { id: 'p1', name: 'B', color: '#f59e0b', isAi: true, aiDifficulty: 'casual' },
    ];
    const st = createForestShuffleGame(seats, 819, { alpine: false, woodland: false, collectorsCaves: false });
    st.clearing = [FOREST_CARDS[0].id, FOREST_CARDS[1].id];
    const handBefore = st.players[0].hand.length;
    let after = applyForestAction(st, { type: 'draw-clearing', index: 0 });
    after = applyForestAction(after, { type: 'draw-deck' });
    expect(after.players[0].hand.length).toBe(handBefore + 2);
    expect(after.clearing).toEqual([FOREST_CARDS[1].id]);
    expect(after.activePlayerIndex).toBe(1);

    const run = () => {
      let s = createForestShuffleGame(seats, 919, { alpine: false, woodland: false, collectorsCaves: false });
      let g = 0;
      while (s.phase === 'playing' && g++ < 900) s = applyForestAction(s, chooseForestAiAction(s));
      return s.scores;
    };
    expect(run()).toEqual(run());
  });

  it('scales official base deck removals for 3P (20) and 4P (10) plus 3 Winter cards', () => {
    const mk = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: `p${i}`, name: `P${i}`, color: '#22c55e', isAi: false, aiDifficulty: 'casual' as const,
      }));
    const s3 = createForestShuffleGame(mk(3), 101, { alpine: false, woodland: false, collectorsCaves: false });
    const s4 = createForestShuffleGame(mk(4), 102, { alpine: false, woodland: false, collectorsCaves: false });
    // 158 - 20 - 18 + 3 = 123; 158 - 10 - 24 + 3 = 127
    expect(s3.deck.length).toBe(123);
    expect(s3.deck.filter((c) => c.startsWith('WINTER:')).length).toBe(3);
    expect(s4.deck.length).toBe(127);
    expect(s4.deck.filter((c) => c.startsWith('WINTER:')).length).toBe(3);
  });

  it('flushes the entire Clearing when it reaches 10 cards at end of turn', () => {
    const seats: ForestSeatConfig[] = [
      { id: 'p0', name: 'A', color: '#22c55e', isAi: false, aiDifficulty: 'sharp' },
      { id: 'p1', name: 'B', color: '#f59e0b', isAi: false, aiDifficulty: 'casual' },
    ];
    let st = createForestShuffleGame(seats, 202, { alpine: false, woodland: false, collectorsCaves: false });
    const filler = FOREST_CARDS.filter((c) => c.kind === 'tree')[0]!;
    // Pre-fill clearing with 9 cards and hand with a 2-cost tree paid with 2 cards -> 11 cards (>= 10 flush!)
    st.clearing = Array.from({ length: 9 }, () => filler.id);
    const pricey = FOREST_CARDS.find((c) => c.kind === 'tree' && (c.cost ?? 0) === 2)!;
    st.players[0].hand = [pricey.id, filler.id, filler.id];
    st = applyForestAction(st, { type: 'play-tree', handIndex: 0, paymentIndices: [1, 2] });
    expect(st.clearing).toHaveLength(0);
    expect(st.removed.length).toBeGreaterThanOrEqual(10);
    expect(st.lastEvent?.kind).toBe('clearing-flush');
  });

  it('scores standard Cave cards at +1 VP each', () => {
    const seats: ForestSeatConfig[] = [
      { id: 'p0', name: 'A', color: '#22c55e', isAi: false, aiDifficulty: 'sharp' },
      { id: 'p1', name: 'B', color: '#f59e0b', isAi: false, aiDifficulty: 'casual' },
    ];
    const st = createForestShuffleGame(seats, 303, { alpine: false, woodland: false, collectorsCaves: false });
    const baseTotal = scoreForestShuffle(st)[0].total;
    st.players[0].caveCards = [FOREST_CARDS[0].id, FOREST_CARDS[1].id, FOREST_CARDS[2].id];
    const withCave = scoreForestShuffle(st)[0];
    expect(withCave.cave).toBe(3);
    expect(withCave.total).toBe(baseTotal + 3);
  });
});
