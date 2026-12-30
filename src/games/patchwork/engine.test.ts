import { describe, expect, it } from 'vitest';
import { chooseAiAction, playComputerStep } from './ai';
import {
  BONUS_7X7_POINTS,
  BUTTON_INCOME_SPACES,
  GRID_SIZE,
  LEATHER_PATCH_SPACES,
  PATCH_BY_ID,
  PATCH_CATALOG,
  STARTING_BUTTONS,
  TRACK_LAST_SPACE,
} from './data';
import {
  applyAction,
  canPlaceCells,
  computeScoreBreakdown,
  createInitialState,
  findSevenBySevenAnchor,
  getUniqueOrientations,
  transformCells,
} from './engine';
import type { PatchworkSetupConfig, PatchworkState } from './types';

function isOrthogonallyConnected(cells: readonly (readonly [number, number])[]): boolean {
  if (cells.length === 0) return false;
  const set = new Set(cells.map(([r, c]) => `${r},${c}`));
  const visited = new Set<string>();
  const queue: Array<[number, number]> = [[cells[0][0], cells[0][1]]];
  visited.add(`${cells[0][0]},${cells[0][1]}`);
  while (queue.length > 0) {
    const [r, c] = queue.shift()!;
    for (const [dr, dc] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]) {
      const k = `${r + dr},${c + dc}`;
      if (set.has(k) && !visited.has(k)) {
        visited.add(k);
        queue.push([r + dr, c + dc]);
      }
    }
  }
  return visited.size === cells.length;
}

describe('Patchwork — Data Integrity', () => {
  it('defines exactly 33 unique orthogonally connected patches with normalized coordinates', () => {
    expect(PATCH_CATALOG).toHaveLength(33);
    const ids = new Set<string>();

    for (const patch of PATCH_CATALOG) {
      expect(ids.has(patch.id)).toBe(false);
      ids.add(patch.id);
      expect(patch.cells.length).toBeGreaterThanOrEqual(2);
      expect(patch.cells.length).toBeLessThanOrEqual(8);
      expect(patch.buttonCost).toBeGreaterThanOrEqual(0);
      expect(patch.timeCost).toBeGreaterThanOrEqual(1);
      expect(patch.buttonIncome).toBeGreaterThanOrEqual(0);
      expect(patch.buttonIncome).toBeLessThanOrEqual(3);

      const minR = Math.min(...patch.cells.map(([r]) => r));
      const minC = Math.min(...patch.cells.map(([, c]) => c));
      expect(minR).toBe(0);
      expect(minC).toBe(0);
      expect(isOrthogonallyConnected(patch.cells)).toBe(true);
    }

    const anchors = PATCH_CATALOG.filter((p) => p.isStarterAnchor);
    expect(anchors).toHaveLength(1);
    expect(anchors[0].cells).toHaveLength(2);
    expect(anchors[0].buttonCost).toBe(2);
    expect(anchors[0].timeCost).toBe(1);
    expect(anchors[0].buttonIncome).toBe(0);
  });

  it('defines exact official 9 button income spaces and 5 leather patch spaces', () => {
    expect(BUTTON_INCOME_SPACES).toEqual([5, 11, 17, 23, 29, 35, 41, 47, 53]);
    expect(LEATHER_PATCH_SPACES).toEqual([20, 26, 32, 44, 50]);
    for (const ls of LEATHER_PATCH_SPACES) {
      expect(BUTTON_INCOME_SPACES.includes(ls)).toBe(false);
    }
  });
});

describe('Patchwork — Core Engine Rules', () => {
  it('creates deterministic initial state with starter patch at tail of ring and 5 starting buttons', () => {
    const s1 = createInitialState({
      seed: 4242,
      players: [
        { name: 'Alice', ai: false },
        { name: 'Bob', ai: true },
      ],
    });
    const s2 = createInitialState({
      seed: 4242,
      players: [
        { name: 'Alice', ai: false },
        { name: 'Bob', ai: true },
      ],
    });

    expect(s1.circle).toEqual(s2.circle);
    expect(s1.circle).toHaveLength(33);
    expect(s1.circle[32]).toBe('patch-01');
    expect(s1.players.p1.buttons).toBe(STARTING_BUTTONS);
    expect(s1.players.p2.buttons).toBe(STARTING_BUTTONS);
    expect(s1.players.p1.timePos).toBe(0);
    expect(s1.players.p2.timePos).toBe(0);
    expect(s1.activePlayerId).toBe('p1');
    expect(s1.topTokenPlayerId).toBe('p1');
  });

  it('advances ahead of opponent and grants 1 button per space moved', () => {
    let state = createInitialState({
      seed: 100,
      players: [
        { name: 'P1', ai: false },
        { name: 'P2', ai: false },
      ],
    });

    // P1 advances from 0 -> 1 (1 space in front of P2 at 0)
    state = applyAction(state, { type: 'ADVANCE', playerId: 'p1' });
    expect(state.players.p1.timePos).toBe(1);
    expect(state.players.p1.buttons).toBe(6);
    expect(state.activePlayerId).toBe('p2');

    // P2 advances from 0 -> 2 (1 space in front of P1 at 1)
    state = applyAction(state, { type: 'ADVANCE', playerId: 'p2' });
    expect(state.players.p2.timePos).toBe(2);
    expect(state.players.p2.buttons).toBe(7);
    expect(state.activePlayerId).toBe('p1');
  });

  it('awards extra turn when landing on the exact same space as opponent (on top rule)', () => {
    let state = createInitialState({
      seed: 77,
      players: [
        { name: 'P1', ai: false },
        { name: 'P2', ai: false },
      ],
    });

    // Force known cheap patch with timeCost 2 at circle[0]
    state = {
      ...state,
      circle: ['patch-04', ...state.circle.filter((id) => id !== 'patch-04')],
      players: {
        ...state.players,
        p1: { ...state.players.p1, timePos: 0, buttons: 10 },
        p2: { ...state.players.p2, timePos: 2, buttons: 10 },
      },
      activePlayerId: 'p1',
    };

    // P1 buys patch-04 (timeCost 2) -> lands on space 2, ON TOP of P2!
    state = applyAction(state, {
      type: 'BUY_PATCH',
      playerId: 'p1',
      circleIndex: 0,
      rotation: 0,
      flipped: false,
      row: 0,
      col: 0,
    });

    expect(state.players.p1.timePos).toBe(2);
    expect(state.topTokenPlayerId).toBe('p1');
    expect(state.activePlayerId).toBe('p1'); // P1 goes again!
  });

  it('counts newly placed patch button income when crossing a button income marker', () => {
    let state = createInitialState({
      seed: 123,
      players: [
        { name: 'P1', ai: false },
        { name: 'P2', ai: false },
      ],
    });

    // patch-06: buttonCost 3, timeCost 3, buttonIncome 1
    state = {
      ...state,
      circle: ['patch-06', ...state.circle.filter((id) => id !== 'patch-06')],
      players: {
        ...state.players,
        p1: { ...state.players.p1, timePos: 3, buttons: 5, buttonIncome: 0 },
        p2: { ...state.players.p2, timePos: 4, buttons: 5 },
      },
      activePlayerId: 'p1',
    };

    // P1 pays 3 (left with 2), places patch-06 (+1 income), moves 3 -> 6 crossing Space 5 -> collects +1!
    state = applyAction(state, {
      type: 'BUY_PATCH',
      playerId: 'p1',
      circleIndex: 0,
      rotation: 0,
      flipped: false,
      row: 0,
      col: 0,
    });

    expect(state.players.p1.timePos).toBe(6);
    expect(state.players.p1.buttonIncome).toBe(1);
    expect(state.players.p1.buttons).toBe(3); // 5 - 3 + 1 income
    expect(state.lastEvent?.kind).toBe('income-harvest');
  });

  it('triggers explicit place-leather prompt when crossing space 20 and does not auto-place', () => {
    let state = createInitialState({
      seed: 55,
      players: [
        { name: 'P1', ai: false },
        { name: 'P2', ai: false },
      ],
    });

    state = {
      ...state,
      players: {
        ...state.players,
        p1: { ...state.players.p1, timePos: 18, buttons: 10 },
        p2: { ...state.players.p2, timePos: 21, buttons: 10 },
      },
      activePlayerId: 'p1',
    };

    // P1 advances 18 -> 22, crossing Leather Patch at 20
    state = applyAction(state, { type: 'ADVANCE', playerId: 'p1' });
    expect(state.pendingPrompt).toEqual({
      kind: 'place-leather',
      playerId: 'p1',
      trackSpace: 20,
      remainingSpaces: [],
    });
    expect(state.claimedLeatherSpaces).toContain(20);
    // Cannot advance again while prompt is open
    const blocked = applyAction(state, { type: 'ADVANCE', playerId: 'p1' });
    expect(blocked).toBe(state);

    // Explicitly place leather patch at (4, 4)
    state = applyAction(state, {
      type: 'PLACE_LEATHER',
      playerId: 'p1',
      row: 4,
      col: 4,
    });
    expect(state.pendingPrompt).toBeNull();
    expect(state.players.p1.grid[4][4]).not.toBeNull();
    expect(state.players.p1.leatherPatchesTaken).toBe(1);
    expect(state.activePlayerId).toBe('p2');
  });

  it('awards the +7 Special Bonus Tile to the first player completing a 7x7 square (including via leather patch)', () => {
    let state = createInitialState({
      seed: 88,
      players: [
        { name: 'P1', ai: false },
        { name: 'P2', ai: false },
      ],
    });

    // Fill 48 of 49 cells in [1..7][1..7], leaving (4, 4) empty
    const grid = state.players.p1.grid.map((row) => [...row]);
    for (let r = 1; r <= 7; r++) {
      for (let c = 1; c <= 7; c++) {
        if (r === 4 && c === 4) continue;
        grid[r][c] = 'pre-filled';
      }
    }

    state = {
      ...state,
      players: {
        ...state.players,
        p1: { ...state.players.p1, grid, timePos: 19 },
        p2: { ...state.players.p2, timePos: 21 },
      },
      pendingPrompt: {
        kind: 'place-leather',
        playerId: 'p1',
        trackSpace: 20,
        remainingSpaces: [],
      },
    };

    expect(findSevenBySevenAnchor(state.players.p1.grid)).toBeNull();

    state = applyAction(state, {
      type: 'PLACE_LEATHER',
      playerId: 'p1',
      row: 4,
      col: 4,
    });

    expect(state.sevenBySevenClaimedBy).toBe('p1');
    expect(state.players.p1.hasSevenBySeven).toBe(true);
    expect(state.players.p1.sevenBySevenAnchor).toEqual({ row: 1, col: 1 });
    expect(computeScoreBreakdown(state.players.p1).sevenBySevenBonus).toBe(
      BONUS_7X7_POINTS
    );
    expect(state.lastEvent?.kind).toBe('seven-by-seven');
  });

  it('uses first-to-finish tiebreaker when final scores are equal', () => {
    let state = createInitialState({
      seed: 99,
      players: [
        { name: 'P1', ai: false },
        { name: 'P2', ai: false },
      ],
    });

    // Put P1 at 53 already (firstToFinishId = 'p1'), P2 at 52 with 9 buttons so advancing 1 space gives P2 10 buttons (matching P1's 10 buttons & equal empty squares!)
    state = {
      ...state,
      firstToFinishId: 'p1',
      players: {
        ...state.players,
        p1: { ...state.players.p1, timePos: TRACK_LAST_SPACE, buttons: 10 },
        p2: { ...state.players.p2, timePos: 52, buttons: 9 },
      },
      activePlayerId: 'p2',
    };

    state = applyAction(state, { type: 'ADVANCE', playerId: 'p2' });
    expect(state.phase).toBe('game-over');
    expect(state.tiebreakerUsed).toBe(true);
    expect(state.winnerId).toBe('p1');
  });

  it('transforms polyomino orientations and validates placement cleanly', () => {
    const patch = PATCH_BY_ID['patch-07']; // L-tetromino
    const orients = getUniqueOrientations(patch);
    expect(orients).toHaveLength(8);
    const rot1 = transformCells(patch.cells, 1, false);
    const grid = Array.from({ length: GRID_SIZE }, () =>
      Array.from({ length: GRID_SIZE }, () => null as string | null)
    );
    expect(canPlaceCells(grid, rot1, 0, 0)).toBe(true);
    expect(canPlaceCells(grid, rot1, 8, 8)).toBe(false);
  });
});

describe('Patchwork — Deterministic AI Self-Play', () => {
  function runSelfPlay(seed: number, diff1: 'casual' | 'master', diff2: 'casual' | 'master'): PatchworkState {
    let state = createInitialState({
      seed,
      players: [
        { name: 'Bot 1', ai: true, aiDifficulty: diff1 },
        { name: 'Bot 2', ai: true, aiDifficulty: diff2 },
      ],
    });

    let steps = 0;
    const maxSteps = 220;
    while (state.phase === 'playing' && steps < maxSteps) {
      const action = chooseAiAction(state);
      expect(action).not.toBeNull();
      const next = applyAction(state, action!);
      expect(next).not.toBe(state);
      state = next;
      steps++;
    }
    expect(state.phase).toBe('game-over');
    expect(state.winnerId).not.toBeNull();
    expect(state.players.p1.timePos).toBe(TRACK_LAST_SPACE);
    expect(state.players.p2.timePos).toBe(TRACK_LAST_SPACE);
    return state;
  }

  it('completes a full Master vs Master AI match deterministically with sensible quilts', () => {
    const finalA = runSelfPlay(202601, 'master', 'master');
    const finalB = runSelfPlay(202601, 'master', 'master');

    expect(finalA.winnerId).toBe(finalB.winnerId);
    expect(finalA.players.p1.buttons).toBe(finalB.players.p1.buttons);
    expect(finalA.players.p2.buttons).toBe(finalB.players.p2.buttons);

    // Master AI should actually stitch substantial quilts, not just spam Advance
    expect(finalA.players.p1.patchesTaken).toBeGreaterThanOrEqual(7);
    expect(finalA.players.p2.patchesTaken).toBeGreaterThanOrEqual(7);
    expect(finalA.claimedLeatherSpaces.length).toBe(5);
  });

  it('completes Casual vs Master AI matches cleanly across multiple seeds', () => {
    for (const seed of [101, 202, 303]) {
      const finalState = runSelfPlay(seed, 'casual', 'master');
      const s1 = computeScoreBreakdown(finalState.players.p1);
      const s2 = computeScoreBreakdown(finalState.players.p2);
      expect(s1.filledSpaces).toBeGreaterThan(25);
      expect(s2.filledSpaces).toBeGreaterThan(25);
    }
  });

  it('AI prefers plugging an isolated 1x1 hole when placing a leather patch', () => {
    let state = createInitialState({
      seed: 12,
      players: [
        { name: 'AI', ai: true, aiDifficulty: 'master' },
        { name: 'Human', ai: false },
      ],
    });

    // Surround (3, 3) on all 4 sides to create a single isolated 1x1 hole
    const grid = state.players.p1.grid.map((row) => [...row]);
    grid[2][3] = 'x';
    grid[4][3] = 'x';
    grid[3][2] = 'x';
    grid[3][4] = 'x';

    state = {
      ...state,
      players: {
        ...state.players,
        p1: { ...state.players.p1, grid },
      },
      pendingPrompt: {
        kind: 'place-leather',
        playerId: 'p1',
        trackSpace: 20,
        remainingSpaces: [],
      },
    };

    const action = chooseAiAction(state);
    expect(action).toEqual({
      type: 'PLACE_LEATHER',
      playerId: 'p1',
      row: 3,
      col: 3,
    });
  });
});

describe('Patchwork — Who plays a seat', () => {
  const table = (ai: [boolean, boolean] = [false, false], automa?: PatchworkSetupConfig['automa']) =>
    createInitialState({ seed: 11, players: [{ name: 'Rose', ai: ai[0] }, { name: 'Max', ai: ai[1] }], automa });
  const last = (state: PatchworkState) => state.log[state.log.length - 1];

  it('lets the computer play on for somebody who is away, and gives the seat back', () => {
    const start = table();
    const away = applyAction(start, { type: 'STAND_IN', playerId: 'p1', on: true });
    expect(away.players.p1).toMatchObject({ name: 'Rose', ai: true, standIn: true });
    expect(last(away)).toMatchObject({ actorId: 'p1', name: 'Rose', by: 'seat', text: 'went away, so the computer plays on.' });
    expect(away.activePlayerId).toBe('p1');
    expect(applyAction(away, { type: 'STAND_IN', playerId: 'p1', on: true })).toBe(away);

    const played = playComputerStep(away);
    expect(played.players.p1.timePos).toBeGreaterThan(0);
    expect(played.log.filter((e) => e.id >= away.nextLogId).every((e) => e.by === 'computer' && e.name === 'Rose')).toBe(true);

    const back = applyAction(played, { type: 'STAND_IN', playerId: 'p1', on: false });
    expect(back.players.p1.ai).toBe(false);
    expect(back.players.p1.standIn).toBeUndefined();
    expect(last(back).text).toBe('came back to the table.');
    expect(applyAction(back, { type: 'STAND_IN', playerId: 'p1', on: false })).toBe(back);
  });

  it('changes a seat in the middle of a free patch, and the computer finishes it', () => {
    const start = table();
    const prompt: PatchworkState = { ...start, pendingPrompt: { kind: 'place-leather', playerId: 'p2', trackSpace: 20, remainingSpaces: [] } };
    const away = applyAction(prompt, { type: 'STAND_IN', playerId: 'p2', on: true });
    expect(away.pendingPrompt).toEqual(prompt.pendingPrompt);
    const played = playComputerStep(away);
    expect(played.pendingPrompt).toBeNull();
    expect(played.players.p2.leatherPatchesTaken).toBe(1);
  });

  it('gives a friend who comes late the seat of a computer player, under a name of its own', () => {
    const start = table([false, true]);
    const joined = applyAction(start, { type: 'TAKE_OVER', playerId: 'p2', name: '  Ida ' });
    expect(joined.players.p2).toMatchObject({ name: 'Ida', ai: false });
    expect(last(joined)).toMatchObject({ actorId: 'p2', name: 'Ida', text: 'took over from Max.' });
    const renamed = applyAction(start, { type: 'TAKE_OVER', playerId: 'p2', name: 'Rose' });
    expect(renamed.players.p2.name).not.toBe('Rose');
    expect(last(renamed)).toMatchObject({ actorId: 'p2', name: renamed.players.p2.name, text: `took over from Max as ${renamed.players.p2.name}.` });
    expect(applyAction(start, { type: 'TAKE_OVER', playerId: 'p1', name: 'Ida' })).toBe(start);
  });

  it('never lets anybody play for the Automa', () => {
    const solo = table([false, true], { deck: 'normal', level: 3 });
    expect(applyAction(solo, { type: 'TAKE_OVER', playerId: 'p2', name: 'Ida' })).toBe(solo);
    expect(applyAction(solo, { type: 'STAND_IN', playerId: 'p2', on: false })).toBe(solo);
  });

  it('loads a match from before these steps', () => {
    const { log, ...old } = table([false, true]);
    const state = { ...old, log: [{ id: 1, turn: 1, actorId: null, text: 'Quilting begins!' }], lastActionSummary: '', lastActorId: null } as PatchworkState;
    const next = applyAction(state, { type: 'ADVANCE', playerId: 'p1' });
    expect(log).toHaveLength(1);
    expect(playComputerStep(next).turn).toBe(3);
  });
});

describe('Patchwork — The computer player', () => {
  it('leaves the table alone when a person has to act', () => {
    const start = createInitialState({ seed: 5, players: [{ name: 'Rose', ai: false }, { name: 'Max', ai: true }] });
    expect(playComputerStep(start)).toBe(start);
    const over: PatchworkState = { ...start, phase: 'game-over' };
    expect(playComputerStep(over)).toBe(over);
  });

  it('remembers which of the three patches somebody bought', () => {
    let state = createInitialState({ seed: 5, players: [{ name: 'Rose', ai: true }, { name: 'Max', ai: true }] });
    for (let i = 0; i < 12; i++) {
      const offers = state.circle.slice(0, 3);
      const next = playComputerStep(state);
      for (const id of ['p1', 'p2'] as const) {
        const patch = next.players[id].placedPatches[state.players[id].placedPatches.length];
        if (patch && !patch.isLeather) expect(offers[patch.slot!]).toBe(patch.patchId);
      }
      state = next;
    }
  });
});
