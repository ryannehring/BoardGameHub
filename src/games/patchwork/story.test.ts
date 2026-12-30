import { describe, expect, it } from 'vitest';
import { playComputerStep } from './ai';
import { applyAction, createInitialState } from './engine';
import { beatsOf, storyMs, type Beat } from './story';
import type { PatchworkSetupConfig, PatchworkState, PlayerId } from './types';

type Automa = PatchworkSetupConfig['automa'];

/** The computer plays seat 1 as well, also against the Automa. */
function table(seed: number, automa?: Automa): PatchworkState {
  const state = createInitialState({ seed, automa, players: [{ name: 'Rose', ai: true, aiDifficulty: 'master' }, { name: 'Max', ai: true, aiDifficulty: 'casual' }] });
  return { ...state, players: { ...state.players, p1: { ...state.players.p1, ai: true } } };
}

/** Every step of a match between two computers, with what the table tells about it. */
function match(seed: number, automa?: Automa): Array<{ before: PatchworkState; after: PatchworkState; beats: Beat[] }> {
  const steps = [];
  for (let before = table(seed, automa); before.phase === 'playing';) {
    const after = playComputerStep(before);
    if (after === before) throw new Error('nobody moves');
    steps.push({ before, after, beats: beatsOf(before, after) });
    before = after;
  }
  return steps;
}

const ids: PlayerId[] = ['p1', 'p2'];

describe('The story of a move', () => {
  it.each([1, 2, 3, 4, 5])('walks space by space and ends where the engine is (match %i)', (seed) => {
    for (const { before, after, beats } of match(seed)) {
      expect(beats.length).toBeGreaterThan(0);
      for (const id of ids) {
        const own = beats.filter((b) => b.id === id);
        if (!own.length) {
          expect(after.players[id].timePos).toBe(before.players[id].timePos);
          continue;
        }
        expect(own[0].at).toBe(before.players[id].timePos);
        own.forEach((b, i) => { if (i) expect(b.at - own[i - 1].at).toBeGreaterThanOrEqual(0); });
        own.forEach((b, i) => { if (i) expect(b.at - own[i - 1].at).toBeLessThanOrEqual(1); });
        expect(own[own.length - 1]).toMatchObject({ at: after.players[id].timePos, purse: after.players[id].buttons });
        expect(own.every((b) => b.purse >= 0 && b.say?.name)).toBe(true);
      }
    }
  });

  it.each([1, 3, 5] as const)('tells what the Automa does in the same way (level %i)', (level) => {
    for (const { after, beats } of match(7, { deck: 'normal', level })) {
      const { id } = beats[0];
      expect(beats[beats.length - 1]).toMatchObject({ at: after.players[id].timePos, purse: after.players[id].buttons });
    }
  });

  it('stops where a blue button pays and says how much', () => {
    const steps = match(3);
    const paid = steps.flatMap(({ beats }) => beats.filter((b) => b.bubble?.startsWith('+')));
    expect(paid.length).toBeGreaterThanOrEqual(18);
    expect(paid.some((b) => b.bubble === '+1' && b.say?.text === 'got 1 button at the blue button.')).toBe(true);
    for (const { before, after, beats } of steps) {
      const gained = beats.reduce((sum, b) => sum + (b.bubble?.startsWith('+') ? Number(b.bubble) : 0), 0);
      const mover = after.players[beats[0].id];
      expect(gained).toBe(mover.totalIncomeEarned - before.players[mover.id].totalIncomeEarned);
    }
  });

  it('says at the blue button that nothing is sewn on yet', () => {
    const start = table(1);
    const before: PatchworkState = { ...start, players: { ...start.players, p1: { ...start.players.p1, timePos: 4 }, p2: { ...start.players.p2, timePos: 5 } } };
    const beats = beatsOf(before, applyAction(before, { type: 'ADVANCE', playerId: 'p1' }));
    expect(beats.map(({ at, purse, bubble }) => [at, purse, bubble])).toEqual([[4, 5, undefined], [5, 6, undefined], [5, 6, '+0'], [6, 7, undefined]]);
    expect(beats[2].say?.text).toBe('passed a blue button with no buttons sewn on yet.');
  });

  it('shows a pop-up for the first income of each player, and tells every free patch', () => {
    const steps = match(3);
    for (const id of ids) {
      const incomes = steps.filter(({ after, before }) => after.players[id].totalIncomeEarned > before.players[id].totalIncomeEarned);
      expect(incomes[0].beats.some((b) => b.scene?.kind === 'income-harvest')).toBe(true);
    }
    expect(steps.flatMap(({ beats }) => beats.filter((b) => b.bubble === 'Free patch'))).toHaveLength(5);
  });

  it('keeps later pop-ups for the big incomes of one’s own', () => {
    let later = 0;
    for (const { before, after } of match(3)) {
      for (const meId of ids) {
        for (const { id, scene } of beatsOf(before, after, meId)) {
          if (scene?.kind !== 'income-harvest' || !before.players[id].totalIncomeEarned) continue;
          later += 1;
          expect(id).toBe(meId);
          expect(scene.incomeEarned).toBeGreaterThanOrEqual(3);
        }
      }
    }
    expect(later).toBeGreaterThan(0);
  });

  it('knows which patch a move has brought, and where it lay, only on the first beat', () => {
    for (const { before, after, beats } of [...match(6), ...match(6, { deck: 'normal', level: 2 })]) {
      const [{ id, bought }, ...rest] = beats;
      expect(Boolean(bought)).toBe(after.players[id].patchesTaken > before.players[id].patchesTaken);
      if (bought) expect(before.circle[bought.slot]).toBe(bought.id);
      expect(rest.every((b) => !b.bought)).toBe(true);
    }
  });

  it('gives the 7 by 7 and the income of one move a pop-up each, one after the other', () => {
    const start = table(1);
    const full = start.players.p1.grid.map((row, r) => row.map((_, c) => (r < 7 && c < 7 && !(r === 6 && c > 4) ? 'x' : null)));
    const before: PatchworkState = {
      ...start,
      circle: ['patch-01', ...start.circle.filter((id) => id !== 'patch-01')],
      players: { ...start.players, p1: { ...start.players.p1, grid: full, timePos: 4, buttonIncome: 6 }, p2: { ...start.players.p2, timePos: 30 } },
    };
    const after = applyAction(before, { type: 'BUY_PATCH', playerId: 'p1', circleIndex: 0, row: 6, col: 5, rotation: 0, flipped: false });
    expect(after.sevenBySevenClaimedBy).toBe('p1');
    const scenes = beatsOf(before, after).filter((b) => b.scene);
    expect(scenes.map((b) => b.scene?.kind)).toEqual(['seven-by-seven', 'income-harvest']);
    expect(scenes.every((b) => b.ms >= 3000)).toBe(true);
  });

  it('only walks when a phone was asleep for several moves, and is silent about seats', () => {
    const steps = match(9);
    const beats = beatsOf(steps[0].before, steps[6].after);
    expect(beats.length).toBeGreaterThan(1);
    expect(beats.every((b) => !b.scene && !b.bubble && !b.say)).toBe(true);
    const start = createInitialState({ seed: 1, players: [{ name: 'Rose', ai: false }, { name: 'Max', ai: true }] });
    expect(beatsOf(start, applyAction(start, { type: 'STAND_IN', playerId: 'p1', on: true }))).toEqual([]);
  });

  it('takes its time', () => {
    for (const { before, after, beats } of match(4)) {
      const steps = ids.reduce((sum, id) => sum + after.players[id].timePos - before.players[id].timePos, 0);
      expect(storyMs(beats)).toBeGreaterThanOrEqual(600 + 300 * steps);
    }
  });
});
