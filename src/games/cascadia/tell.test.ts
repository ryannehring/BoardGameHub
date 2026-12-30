import { describe, expect, it } from 'vitest';
import { playComputerStep } from './ai';
import { HABITAT_TILES } from './data';
import { applyCascadiaAction, createCascadiaGame } from './engine';
import { againText, finalRows, newsFor, nowText, tieText } from './tell';
import type { CascadiaState } from './types';

const table = (n: number, isAi: boolean, seed = 4) => createCascadiaGame(
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: ['Ann', 'Bo', 'Cleo', 'Dan'][i], color: '#fff', isAi, aiDifficulty: 'casual' as const })), seed,
);

const turn = (state: CascadiaState): CascadiaState => {
  let st = state;
  while (st.phase === 'playing' && st.activePlayerIndex === state.activePlayerIndex) st = playComputerStep(st);
  return st;
};

describe('The words of Cascadia', () => {
  it.each([1, 2, 3, 4])('counts the final score kind by kind for %i players', (n) => {
    let st = table(n, true);
    while (st.phase === 'playing') st = playComputerStep(st);
    const rows = finalRows(st);
    expect(rows).toHaveLength(8);
    for (const { playerId, total } of st.scores!) expect(rows.reduce((sum, row) => sum + row.points[playerId], 0)).toBe(total);
    if (new Set(st.scores!.map((s) => s.total)).size === n) expect(tieText(st)).toBeUndefined();
  });

  it('tells who won, and only after the count', () => {
    let st = table(3, true);
    while (st.phase === 'playing') st = playComputerStep(st);
    st = { ...st, scores: st.scores!.map((s, i) => ({ ...s, total: [70, 81, 81][i], natureTokens: [0, 2, 2][i] })), winners: ['p1', 'p2'] };
    const says = (meId: string | null, counted = true) => nowText({ state: st, meId, mine: false, counted });
    expect(says('p1', false)).toBe('Now the points are counted.');
    expect(says('p1')).toBe('You and Cleo won with 81 points.');
    expect(says('p0')).toBe('Bo and Cleo won with 81 points, you have 70.');
    expect(says(null)).toBe('Bo and Cleo won with 81 points.');
    expect([[], ['Bo'], ['Bo', 'Cleo']].map(againText)).toEqual(['The game is over.', 'Bo wants to play again.', 'Bo and Cleo want to play again.']);
  });

  it('tells what has happened since the last turn, the newest first', () => {
    const one = turn(table(3, false));
    expect(newsFor(one.log, 'p0', 'p0')).toEqual([expect.stringMatching(/^You (found a home for|gave) /)]);
    const news = newsFor(turn(one).log, 'p0', 'p0');
    expect(news[0]).toMatch(/^Bo (found a home for|gave) /);
    expect(news[1]).toMatch(/^Bo laid a /);
    expect(news).toHaveLength(2);
  });

  it('tells somebody who was away what the computer has done for them', () => {
    const away = applyCascadiaAction(turn(turn(table(2, false))), { type: 'stand-in', playerId: 'p0', on: true });
    const played = turn(away);
    const back = applyCascadiaAction(turn(played), { type: 'stand-in', playerId: 'p0', on: false });
    const news = newsFor(back.log, 'p0', 'p0');
    expect(news[0]).toBe('You came back to the table.');
    expect(news).toContain('You went away. The computer took over.');
    expect(news.some((line) => line.startsWith('The computer (for you) laid a '))).toBe(true);
    expect(newsFor(played.log, 'p1', 'p1').some((line) => line.startsWith('The computer (for Ann) '))).toBe(true);
  });

  it('keeps what a player has to do in one row of a small phone', () => {
    const start = table(2, false);
    const mine = { meId: 'p0', mine: true };
    for (const [chosen, swapping, mixing] of [[false, false, false], [false, true, false], [true, true, false], [false, false, true], [true, false, true]]) {
      expect(nowText({ ...mine, state: { ...start, natureDecoupleActive: mixing }, chosen, swapping }).length).toBeLessThan(33);
    }
    for (const state of [playComputerStep(start), playComputerStep(playComputerStep(start))]) {
      for (const chosen of [false, true]) expect(nowText({ ...mine, state, chosen }).length).toBeLessThan(33);
    }
  });

  it('asks to turn a tile only where that changes something', () => {
    const says = (single: boolean) => nowText({
      state: { ...table(2, false), turnStep: 'place-tile', draftedTileDefId: HABITAT_TILES.find((t) => (new Set(t.edges).size === 1) === single)!.id },
      meId: 'p0', mine: true, chosen: true,
    });
    expect(says(true)).toBe('Tap Place to lay it here.');
    expect(says(false)).toBe('Turn it as you like, then Place.');
  });

  it('keeps what the others do in one row as well', () => {
    const salmon = { ...table(2, true), market: Array.from({ length: 4 }, (_, i) => ({ tileDefId: i, token: 'salmon' as const })) };
    const start = { ...salmon, players: salmon.players.map((p) => ({ ...p, name: 'Rose' })) };
    const taken = playComputerStep(start);
    const texts = [start, taken, playComputerStep(taken)].flatMap((state) => ['p1', 'p0'].map((meId) => nowText({ state, meId, mine: false })));
    expect(texts[0]).toBe('Rose is choosing. You are next.');
    expect(texts[2]).toBe('Rose took a salmon and lays a tile.');
    expect(texts[4]).toBe('Rose is placing the salmon.');
    for (const text of texts) expect(text.length).toBeLessThan(37);
  });

  it('says who is next, but not in the very last turn', () => {
    const second = turn(table(2, true));
    expect(nowText({ state: second, meId: 'p0', mine: false })).toBe('Bo is choosing. You are next.');
    expect(nowText({ state: { ...second, round: second.totalRounds }, meId: 'p0', mine: false })).toBe('Bo is choosing a pair.');
    const away = { ...second, players: second.players.map((p) => ({ ...p, standIn: p.id === 'p1' })) };
    expect(nowText({ state: away, meId: 'p0', mine: false })).toBe('The computer (for Bo) is choosing. You are next.');
    expect(nowText({ state: away, meId: 'p1', mine: false })).toBe('The computer (for you) is choosing a pair.');
    expect(nowText({ state: { ...away, turnStep: 'place-tile', draftedToken: 'fox' }, meId: 'p0', mine: false })).toBe('The computer (for Bo) took a fox and lays a tile.');
  });
});
