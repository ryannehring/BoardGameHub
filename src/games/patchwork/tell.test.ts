import { describe, expect, it } from 'vitest';
import { personOf } from '../../hub/words';
import { playComputerStep } from './ai';
import { applyAction, createInitialState, getAdvancePreview, getScoreBreakdown } from './engine';
import { advanceNote, finalRows, freeNote, logText, newsFor, nowText, sceneText, tieText, whyAgain, type Table } from './tell';
import type { PatchworkSetupConfig, PatchworkState, PlayerId } from './types';

type Automa = PatchworkSetupConfig['automa'];

const table = (ai: [boolean, boolean] = [false, false], automa?: Automa, seed = 4) =>
  createInitialState({ seed, automa, players: [{ name: 'Rose', ai: ai[0] }, { name: 'Max', ai: ai[1] }] });
const finished = (automa?: Automa, seed = 4) => {
  let st = table([true, true], automa, seed);
  st = { ...st, players: { ...st.players, p1: { ...st.players.p1, ai: true } } };
  for (let i = 0; i < 300 && st.phase === 'playing'; i++) st = playComputerStep(st);
  return st;
};
const says = (state: PatchworkState, meId: PlayerId | null = 'p1', more: Partial<Table> = {}) => nowText({ state, meId, ...more });
const at = (state: PatchworkState, spaces: Record<PlayerId, number>): PatchworkState => ({
  ...state,
  players: { p1: { ...state.players.p1, timePos: spaces.p1 }, p2: { ...state.players.p2, timePos: spaces.p2 } },
});

describe('The words of Patchwork', () => {
  it.each([1, 2, 3, 4, 5, 6])('counts the final score kind by kind (match %i)', (seed) => {
    const st = finished(undefined, seed);
    const rows = finalRows(st);
    for (const id of ['p1', 'p2'] as const) expect(rows.reduce((sum, row) => sum + row.points[id], 0)).toBe(getScoreBreakdown(st, id).finalScore);
  });

  it.each([1, 2, 3, 4, 5] as const)('counts what the Automa gets at level %i', (level) => {
    const st = finished({ deck: 'normal', level });
    const rows = finalRows(st);
    for (const id of ['p1', 'p2'] as const) expect(rows.reduce((sum, row) => sum + row.points[id], 0)).toBe(getScoreBreakdown(st, id).finalScore);
  });

  it('names the winner only after the count', () => {
    const st = finished();
    const winner = st.winnerId!;
    const loser = winner === 'p1' ? 'p2' : 'p1';
    expect(says(st, winner)).toBe('That was the last move. Now the points are counted.');
    expect(says(st, winner, { counted: true })).toMatch(/^The game is over: you won with \d+ points?, (Rose|Max) has -?\d+\.$/);
    expect(says(st, loser, { counted: true })).toMatch(/^The game is over: (Rose|Max) won with \d+ points?, you have -?\d+\.$/);
    expect(says(st, null, { counted: true })).toMatch(/^The game is over: (Rose|Max) won with/);
    const tie = { ...st, tiebreakerUsed: true, winnerId: 'p2' as const };
    expect(tieText({ ...st, tiebreakerUsed: false }, 'p1')).toBeUndefined();
    expect(tieText(tie, 'p1')).toBe('A tie, and Max got to the last space first');
    expect(tieText(tie, 'p2')).toBe('A tie, and you got to the last space first');
    expect(says(tie, 'p2', { counted: true })).toMatch(/^The game is over: -?\d+ points? each, and you got to the last space first\.$/);
  });

  it('says what you do on your turn', () => {
    const start = table();
    expect(says(start)).toBe('Your turn. Buy a patch, or Advance.');
    expect(says(start, 'p1', { shared: true })).toBe('Rose’s turn. Buy a patch, or Advance.');
    const poor = { ...start, players: { ...start.players, p1: { ...start.players.p1, buttons: -9 } } };
    expect(says(poor)).toBe('Your turn. You can only Advance.');
    const full = { ...start, players: { ...start.players, p1: { ...start.players.p1, grid: start.players.p1.grid.map((row) => row.map(() => 'x')) } } };
    expect(says(full)).toBe('Your turn. You can only Advance.');
    expect(says({ ...start, circle: [] })).toBe('Your turn. You can only Advance.');
  });

  it('says why it is somebody’s turn again', () => {
    const start = table();
    const again = (p1: number, p2: number) => at({ ...start, turn: 2 }, { p1, p2 });
    expect(whyAgain(start, 'p1')).toBeNull();
    expect(says(again(3, 9))).toBe('You go again. Buy a patch, or Advance.');
    expect(says(again(3, 9), 'p1', { shared: true })).toBe('Rose goes again. Buy a patch, or Advance.');
    expect(says(again(3, 9), 'p2')).toBe('Rose goes again, still behind you.');
    expect(says(again(9, 9), 'p2')).toBe('Rose goes again: the token on top plays.');
    expect(says(again(3, 53), 'p2')).toBe('Rose plays on until the last space.');
    expect(whyAgain(again(3, 9), 'p1')).toBe('You are still behind Max on the track.');
    expect(whyAgain(again(3, 9), null)).toBe('Rose is still behind Max on the track.');
    expect(whyAgain(again(9, 9), 'p1')).toBe('On the same space as Max, but your token is on top.');
    expect(whyAgain(again(9, 53), 'p1')).toBe('Max is at the end already.');
    const max = { ...again(9, 3), activePlayerId: 'p2' as const };
    expect(whyAgain(max, 'p1')).toBeNull();
  });

  it('says on the Advance button what the move brings besides the buttons', () => {
    const start = table();
    const note = (spaces: Record<PlayerId, number>, claimed: number[] = []) =>
      advanceNote(getAdvancePreview({ ...at(start, spaces), claimedLeatherSpaces: claimed, players: { p1: { ...at(start, spaces).players.p1, buttonIncome: 2 }, p2: at(start, spaces).players.p2 } }, 'p1'), 'Max');
    expect(note({ p1: 0, p2: 0 })).toBe('To the space after Max');
    expect(note({ p1: 2, p2: 6 })).toBe('Plus 2 at the blue button');
    expect(note({ p1: 18, p2: 19 })).toBe('Plus a free patch');
    expect(note({ p1: 18, p2: 19 }, [20])).toBe('To the space after Max');
    expect(note({ p1: 21, p2: 30 })).toBe('Plus 4 buttons and a free patch');
    expect(note({ p1: 19, p2: 30 })).toBe('Plus 4 buttons and 2 free patches');
    expect(note({ p1: 52, p2: 53 }, [20, 26, 32, 44, 50])).toMatch(/^(To the last space|Plus 2 at the blue button)$/);
  });

  it('says who is next on a device that is passed around', () => {
    const next = { ...table(), turn: 5, activePlayerId: 'p2' as const };
    expect(says(next, 'p1', { shared: true })).toBe('Max is next.');
    expect(says(next, 'p2', { shared: true })).toBe('Max’s turn. Buy a patch, or Advance.');
  });

  it('says what the other one is doing', () => {
    const start = { ...table([false, true]), turn: 5, activePlayerId: 'p2' as const };
    expect(says(start)).toBe('Max is choosing.');
    expect(says(start, null)).toBe('You are watching. Max is choosing.');
    expect(says(at(start, { p1: 53, p2: 40 }))).toBe('Max plays on until the last space.');
    const prompt = { ...start, pendingPrompt: { kind: 'place-leather' as const, playerId: 'p2' as const, trackSpace: 20, remainingSpaces: [] } };
    expect(says(prompt)).toBe('Max is placing a free patch.');
    const away = applyAction(table(), { type: 'STAND_IN', playerId: 'p1', on: true });
    expect(says(away, 'p2')).toBe('The computer (for Rose) is choosing.');
    expect(says(away, 'p1')).toBe('The computer (for you) is choosing.');
  });

  it('helps with a patch that is on its way to the cloth', () => {
    const start = table();
    const placing = { free: false, fits: true, short: 0, anywhere: true };
    expect(says(start, 'p1', { placing })).toBe('Drag it where you want it, then tap Stitch.');
    expect(says(start, 'p2', { placing })).toBe('Try it out. You can buy it when it is your turn.');
    expect(says(start, 'p1', { placing: { ...placing, fits: false } })).toBe('It does not fit there. Move it, Rotate or Flip.');
    expect(says(start, 'p1', { placing: { ...placing, short: 1 } })).toBe('1 button short. You can try it out, but not buy it yet.');
    expect(says(start, 'p1', { placing: { ...placing, fits: false, anywhere: false } })).toBe('This one fits nowhere on your cloth any more.');
    expect(says(start, 'p1', { placing: { ...placing, free: true, fits: null } })).toBe('A free patch! Tap an empty square.');
    const won = (remainingSpaces: number[]) => ({ ...start, pendingPrompt: { kind: 'place-leather' as const, playerId: 'p1' as const, trackSpace: 20, remainingSpaces } });
    expect(freeNote(won([]))).toBe('It covers one square, and that saves 2 points.');
    expect(freeNote(won([26]))).toMatch(/Then comes another one\.$/);
    expect(says(start, 'p1', { placing: { ...placing, free: true } })).toBe('Is this the right square? Then tap Stitch.');
    expect(says(start, 'p1', { placing: { ...placing, free: true, fits: false } })).toBe('This square is covered. Tap an empty one.');
  });

  it('tells what the other one has done since your last move, the newest first', () => {
    let st = applyAction(table([false, true]), { type: 'ADVANCE', playerId: 'p1' });
    expect(newsFor(st.log, 'p1', 'p1')[0]).toBe('You advanced 1 space and got 1 button.');
    for (let i = 0; i < 20 && st.activePlayerId === 'p2'; i++) st = playComputerStep(st);
    const news = newsFor(st.log, 'p1', 'p1');
    expect(news[news.length - 1]).toMatch(/^Max (bought .+ for .+|advanced) /);
    expect(news.every((line) => line.startsWith('Max '))).toBe(true);
    expect(newsFor(st.log, null, null).length).toBeGreaterThan(news.length);
  });

  it('tells somebody who was away what the computer has done for them', () => {
    const away = applyAction(table(), { type: 'STAND_IN', playerId: 'p1', on: true });
    const back = applyAction(playComputerStep(away), { type: 'STAND_IN', playerId: 'p1', on: false });
    const news = newsFor(back.log, 'p1', 'p1');
    expect(news[0]).toBe('You came back to the table.');
    expect(news.some((line) => line.startsWith('The computer (for you) '))).toBe(true);
    expect(newsFor(back.log, 'p2', 'p2').some((line) => line.startsWith('The computer (for Rose) '))).toBe(true);
  });

  it('keeps old log lines as they are', () => {
    expect(logText({ id: 1, turn: 1, actorId: null, text: 'Quilting begins!' }, 'p1')).toBe('Quilting begins!');
  });

  it('speaks to the player in pop-ups', () => {
    const income = { id: 1, kind: 'income-harvest' as const, playerId: 'p1' as const, incomeEarned: 1, triggersCrossed: 1, totalButtons: 4, turn: 3 };
    expect(sceneText(income, personOf('Rose', true))?.title).toBe('You get 1 button!');
    expect(sceneText(income, personOf('Rose', false))?.title).toBe('Rose gets 1 button!');
    expect(sceneText(income, personOf('Rose', false))?.text).toContain('every button sewn on the cloth pays 1');
    expect(sceneText(income, personOf('Automa', false), true)?.text).toBe('The token passed a blue button. Its card tells how many it gets.');
  });
});
