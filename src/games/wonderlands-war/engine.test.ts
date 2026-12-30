import { describe, expect, it } from 'vitest';
import { buildRoundDeck, UNLOCKS } from './data';
import {
  actorSeat,
  apply,
  breakdown,
  canVisitHead,
  chipCanBeForged,
  computerStep,
  createGame,
  crossesHead,
  debugBattle,
  forgeChipOptions,
  forgeTracksOpen,
  goesOnAlone,
  hazardCost,
  pastHead,
  publicScore,
  supporterCard,
} from './engine';
import { newsFor, winnersOf } from './tell';
import type { Action, Chip, RegionId, TeaCard, WonderState } from './types';

function plates(n = 1): TeaCard[] {
  return Array.from({ length: 16 }, (_, i) => supporterCard(`p${i}`, n));
}

function seat(name: string, faction: 'alice' | 'hatter' | 'queen' | 'jabberwock' | 'cheshire', ai = false) {
  return { name, faction, ai };
}

/** Everybody draws a first chip, as far as nobody has to choose. */
function dealt(start: WonderState): WonderState {
  let state = start;
  while (state.phase === 'battle' && goesOnAlone(state)) state = apply(state, { type: 'next' });
  return state;
}

const house = (id: string, strength = 1): Chip => ({ id, kind: 'faction', name: 'House chip', strength });
const mad = (id: string): Chip => ({ id, kind: 'madness', name: 'Madness', strength: 0, madness: 1 });

/** Ann and Red meet in one region with these bags. The rest of the war is quiet. */
function battleOf(bags: [Chip[], Chip[]], region: RegionId = 'pool', more: Partial<Parameters<typeof createGame>[0]> = {}): WonderState {
  const state = createGame({ seed: 8, dieQueue: [1], players: [seat('Ann', 'alice'), seat('Red', 'queen')], ...more });
  state.players.forEach((player, i) => {
    player.supporters[region] = 1;
    if (bags[i]) player.bag = bags[i]!;
  });
  return debugBattle(state, region);
}

function drainTea(start: WonderState): WonderState {
  let state = start;
  for (let guard = 0; guard < 50 && (state.phase === 'tea' || state.phase === 'venture'); guard += 1) {
    if (state.pending?.kind === 'supporters') {
      state = apply(state, { type: 'supporters', region: 'pool', count: state.pending.left });
      continue;
    }
    if (state.pending) throw new Error(`unexpected ${state.pending.kind}`);
    if (state.phase === 'venture') {
      state = apply(state, { type: 'leader', region: 'pool' });
      continue;
    }
    const plate = state.plates.findIndex((item, i) => item.card && !pastHead(state, state.players[state.active], i));
    state = apply(state, plate < 0 ? { type: 'head' } : { type: 'take', plate });
  }
  return state;
}

describe('wonderland table', () => {
  it('seats three factions with madness in the bags and closes the Meadow', () => {
    const state = createGame({
      seed: 4,
      dieQueue: [1],
      players: [seat('Ann', 'alice'), seat('Hat', 'hatter'), seat('Red', 'queen')],
    });
    expect(new Set(state.players.map((player) => player.faction)).size).toBe(3);
    expect(state.closed).toBe('meadow');
    for (const player of state.players) {
      expect(player.bag.some((chip) => chip.kind === 'madness')).toBe(true);
      expect(player.bag.some((chip) => chip.kind === 'faction')).toBe(true);
    }
    expect(state.players.find((player) => player.faction === 'jabberwock')).toBeUndefined();
  });

  it('moves Alice counter-clockwise and charges shards for passing the head', () => {
    expect(crossesHead(5, 3, -1, 16)).toBe(false);
    expect(crossesHead(2, 14, -1, 16)).toBe(true);
    expect(crossesHead(2, 4, 1, 16)).toBe(false);
    expect(crossesHead(14, 1, 1, 16)).toBe(true);
    expect(crossesHead(-1, 4, -1, 16)).toBe(false);

    let state = createGame({
      seed: 2,
      dieQueue: [1, 3],
      debugPlates: plates(1),
      players: [seat('Ann', 'alice'), seat('Red', 'queen')],
    });
    state.players[0].pos = 2;
    expect(() => apply(state, { type: 'take', plate: 14 })).toThrow('Head of the table');
    state = apply(state, { type: 'head' });
    expect(state.players[0]).toMatchObject({ pos: -1, shards: 3 });
    expect(state.lastRoll).toMatchObject({ seat: 0, n: 3 });
    expect(() => apply(state, { type: 'head' })).toThrow();
    state = apply(state, { type: 'take', plate: 14 });
    expect(state.players[0]).toMatchObject({ pos: 14, shards: 3 });
  });

  it('fills the table at the Head before the choice, but not under a leader', () => {
    let state = createGame({
      seed: 2,
      dieQueue: [1, 1],
      debugPlates: plates(1),
      debugTray: [supporterCard('new-a', 2), supporterCard('new-b', 2), supporterCard('new-c', 2)],
      players: [seat('Ann', 'alice'), seat('Red', 'queen')],
    });
    state.players[0].pos = 5;
    state.players[1].pos = 9;
    for (const i of [5, 7, 9]) state.plates[i].card = null;
    state = apply(state, { type: 'head' });
    // Ann has left her place, Red still stands on hers.
    expect([5, 7, 9].map((i) => state.plates[i].card?.id)).toEqual(['new-a', 'new-b', undefined]);
    expect(state.tray).toHaveLength(1);
    state = apply(state, { type: 'take', plate: 7 });
    expect(state.pending).toMatchObject({ kind: 'supporters', left: 2 });
  });

  it('forces a leader after four cards and ends the tea when every leader is placed', () => {
    const state = drainTea(
      createGame({
        seed: 5,
        dieQueue: [1],
        debugPlates: plates(1),
        players: [seat('Ann', 'alice'), seat('Red', 'queen')],
      })
    );
    expect(state.players.every((player) => player.ventured)).toBe(true);
    expect(state.phase === 'tea' || state.phase === 'venture').toBe(false);
  });

  it('lets the Red Queen split supporters', () => {
    let state = createGame({
      seed: 6,
      dieQueue: [1],
      debugPlates: plates(2),
      players: [seat('Red', 'queen'), seat('Ann', 'alice')],
    });
    state = apply(state, { type: 'take', plate: 0 });
    expect(state.pending?.kind).toBe('supporters');
    if (state.pending?.kind !== 'supporters') throw new Error('expected supporters');
    expect(state.pending.split).toBe(true);
    state = apply(state, { type: 'supporters', region: 'pool', count: 1 });
    expect(state.pending?.kind).toBe('supporters');
    state = apply(state, { type: 'supporters', region: 'tulgey', count: 1 });
    expect(state.players[0].supporters.pool).toBe(1);
    expect(state.players[0].supporters.tulgey).toBe(1);
  });

  it('refills for the Hatter only once', () => {
    let state = createGame({
      seed: 7,
      dieQueue: [1],
      debugPlates: plates(1),
      debugTray: [supporterCard('tray', 1)],
      players: [seat('Hat', 'hatter'), seat('Ann', 'alice')],
    });
    state.players[0].pos = 9;
    state.plates[0].card = null;
    state = apply(state, { type: 'hatter' });
    expect(state.plates[0].card?.id).toBe('tray');
    expect(() => apply(state, { type: 'hatter' })).toThrow();
    // Now he takes any cup, also one behind the Head, and does not walk.
    expect(canVisitHead(state)).toBe(false);
    expect(pastHead(state, state.players[0], 0)).toBe(false);
    state = apply(state, { type: 'take', plate: 0 });
    expect(state.players[0]).toMatchObject({ pos: 9, shards: 0 });
    expect(pastHead(state, state.players[0], 1)).toBe(true);
  });

  it('busts on madness and gives the winner points and a castle', () => {
    let state = createGame({
      seed: 8,
      dieQueue: [1],
      players: [seat('Ann', 'alice'), seat('Red', 'queen')],
    });
    const tile = state.tiles.pool?.[0] ?? 0;
    state.players[0].bag = [mad('m1')];
    state.players[1].bag = [house('h1')];
    state.players[0].supporters.pool = 1;
    state.players[1].supporters.pool = 1;
    state = dealt(debugBattle(state, 'pool'));
    expect(state.pending?.kind).toBe('shield');
    state = dealt(apply(state, { type: 'shield', use: false }));
    expect(state.players[0].supporters.pool).toBe(0);
    expect(state.players[1].vp).toBe(tile);
    expect(state.players[1].castles).toContain('pool');
  });

  it('scores a Tulgey feat when the last chip is printed 1', () => {
    let state = createGame({
      seed: 9,
      dieQueue: [1],
      players: [seat('Ann', 'alice'), seat('Red', 'queen')],
    });
    state.players[0].bag = [{ id: 'f1', kind: 'faction', name: 'House chip', strength: 1 }];
    state.players[0].supporters.tulgey = 1;
    state.players[0].quests = [{ id: 'quiet-cup', feat: false }];
    state.players[1].bag = [];
    state = dealt(debugBattle(state, 'tulgey'));
    expect(state.pending?.kind).toBe('award');
    state = apply(state, { type: 'award', choice: 'vp' });
    expect(state.players[0].quests[0]?.feat).toBe(true);
  });

  it('subtracts shards and pays 9 for a finished quest pair', () => {
    const state = createGame({
      seed: 10,
      dieQueue: [1],
      players: [seat('Ann', 'alice'), seat('Red', 'queen')],
    });
    const player = state.players[0];
    player.vp = 10;
    player.shards = 4;
    player.castles = ['pool'];
    player.castleValue = 3;
    player.quests = [{ id: 'quiet-cup', feat: true }];
    player.bag = [1, 2, 3, 4].map((n) => ({
      id: `a${n}`,
      kind: 'ally' as const,
      ally: 'rose' as const,
      tier: 'weak' as const,
      name: 'Rose',
      strength: 1,
    }));
    expect(breakdown(state, 0)).toMatchObject({ total: 10 + 3 + 9 - 4 });
  });

  it('doubles a soldier after a flamingo and leaves a rook alone', () => {
    const flamingo: Chip = { id: 'fl', kind: 'ally', ally: 'flamingo', tier: 'weak', name: 'Weak flamingo', strength: 1 };
    const soldier: Chip = { id: 'so', kind: 'ally', ally: 'soldier', tier: 'weak', name: 'Weak card soldier', strength: 1 };
    const rook: Chip = { id: 'rk', kind: 'ally', ally: 'rook', tier: 'weak', name: 'Weak red rook', strength: 3 };

    let doubled = createGame({
      seed: 12,
      dieQueue: [1],
      drawScript: { 0: ['fl', 'so'], 1: ['h1'] },
      players: [seat('Ann', 'alice'), seat('Red', 'queen')],
    });
    doubled.players[0].bag = [flamingo, soldier];
    doubled.players[1].bag = [house('h1')];
    doubled.players[0].supporters.pool = 1;
    doubled.players[1].supporters.pool = 1;
    doubled = dealt(debugBattle(doubled, 'pool'));
    expect(doubled.phase).toBe('battle');
    doubled = apply(doubled, { type: 'draw' });
    expect(doubled.pending?.kind).toBe('soldier');
    doubled = apply(doubled, { type: 'soldier', mode: 'double' });
    expect(doubled.battle?.strength[0]).toBe(5);
    expect(doubled.players[0].active.map((chip) => chip.counted)).toEqual([1, 4]);

    let plain = createGame({
      seed: 13,
      dieQueue: [1],
      drawScript: { 0: ['fl', 'rk'], 1: ['h1'] },
      players: [seat('Ann', 'alice'), seat('Red', 'queen')],
    });
    plain.players[0].bag = [flamingo, { ...rook }];
    plain.players[1].bag = [house('h1')];
    plain.players[0].supporters.pool = 1;
    plain.players[1].supporters.pool = 1;
    plain = dealt(debugBattle(plain, 'pool'));
    plain = apply(plain, { type: 'draw' });
    expect(plain.pending).toBeNull();
    expect(plain.battle?.strength[0]).toBe(4);
    expect(chipCanBeForged(rook, 'chip')).toBe(false);
    expect(chipCanBeForged(rook, 'track')).toBe(true);
  });

  it('replays identically from the stored seed when no seed was given', () => {
    const players = [seat('Ann', 'alice'), seat('Red', 'queen')] as const;
    const original = createGame({ players: [...players] });
    // The stored seed must be the seed the shuffles actually used.
    expect(original.seed).toBeDefined();
    const replay = createGame({ seed: original.seed, players: [...players] });
    expect(replay.players.map((p) => p.bag.map((c) => c.id))).toEqual(
      original.players.map((p) => p.bag.map((c) => c.id))
    );
    expect(replay.market).toEqual(original.market);
    expect(replay.questDeck).toEqual(original.questDeck);
    expect(replay.tiles).toEqual(original.tiles);
  });

  it('plays two computer players through to the score', () => {
    let state = createGame({
      seed: 21,
      players: [seat('Ann', 'alice', true), seat('Hat', 'hatter', true)],
    });
    for (let step = 0; step < 2500 && state.phase !== 'game-over'; step += 1) state = computerStep(state);
    expect(state.phase).toBe('game-over');
    expect(state.ranking.length).toBe(2);
    expect(state.ranking[0].total).toBeGreaterThanOrEqual(state.ranking[1].total);
  });

  it('plays five computer players through to the score', () => {
    let state = createGame({
      seed: 33,
      players: [
        seat('Ann', 'alice', true),
        seat('Hat', 'hatter', true),
        seat('Red', 'queen', true),
        seat('Jab', 'jabberwock', true),
        seat('Cat', 'cheshire', true),
      ],
    });
    expect(state.closed).toBeNull();
    for (let step = 0; step < 4000 && state.phase !== 'game-over'; step += 1) {
      state = computerStep(state);
    }
    expect(state.phase).toBe('game-over');
    expect(state.ranking).toHaveLength(5);
  });

  it('breaks a final tie by fewer shards, then more castles, then the seat', () => {
    const base = createGame({
      seed: 44,
      dieQueue: [1],
      players: [seat('Seat0', 'alice'), seat('Seat1', 'hatter'), seat('Seat2', 'queen')],
    });
    base.round = 3;

    // Clear all units/quests so debugBattle('pool') transitions directly into endWar()
    for (const p of base.players) {
      p.supporters = { 'red-keep': 0, tulgey: 0, meadow: 0, pool: 0, witzend: 0 };
      p.leaderRegion = null;
      p.wonders = [];
      p.quests = [];
      p.castleValue = 2;
    }

    // All three finish with 20 points:
    // Seat 0: 24 points + 1 castle (2) - 6 shards = 20 (6 shards, 1 castle) -> 3rd
    // Seat 1: 20 points + 1 castle (2) - 2 shards = 20 (2 shards, 1 castle) -> 2nd
    // Seat 2: 16 points + 3 castles (6) - 2 shards = 20 (2 shards, 3 castles) -> 1st!
    base.players[0].vp = 24;
    base.players[0].castles = ['pool'];
    base.players[0].shards = 6;

    base.players[1].vp = 20;
    base.players[1].castles = ['pool'];
    base.players[1].shards = 2;

    base.players[2].vp = 16;
    base.players[2].castles = ['pool', 'tulgey', 'witzend'];
    base.players[2].shards = 2;

    const finished = debugBattle(base, 'pool');
    expect(finished.ranking).toHaveLength(3);
    expect(finished.phase).toBe('game-over');
    expect(finished.ranking.map((r) => r.total)).toEqual([20, 20, 20]);
    // Seat 2 beats Seat 1 via most Castles (3 > 1); both beat Seat 0 via fewest Shards (2 < 6)
    expect(finished.ranking.map((r) => r.seat)).toEqual([2, 1, 0]);
  });

  it('measures the supply again before the second part of a cup', () => {
    let state = createGame({
      seed: 6,
      dieQueue: [1],
      debugPlates: [buildRoundDeck(3).find((card) => card.label === 'Split service')!, ...plates(1)],
      players: [seat('Ann', 'alice'), seat('Red', 'queen')],
    });
    state.players[0].supporterSupply = 2;
    state = apply(state, { type: 'take', plate: 0, half: 1 });
    state = apply(state, { type: 'supporters', region: 'pool', count: 1 });
    expect(state.pending).toMatchObject({ kind: 'supporters', left: 1 });
    state = apply(state, { type: 'supporters', region: 'pool', count: 1 });
    expect(state.pending).toBeNull();
    expect(state.active).toBe(1);
  });

  it('frees a saved match that asks for supporters nobody has', () => {
    let state = createGame({ seed: 6, dieQueue: [1], debugPlates: plates(1), players: [seat('Ann', 'alice'), seat('Red', 'queen')] });
    state.players[0].supporterSupply = 0;
    state.pending = { kind: 'supporters', seat: 0, left: 2, split: false };
    state.afterPlace = 'end-turn';
    state = apply(state, { type: 'supporters', region: 'pool', count: 2 });
    expect(state.pending).toBeNull();
    expect(state.active).toBe(1);
    expect(state.players[0].supporters.pool).toBe(0);
  });

  it('makes the war harder at the end of the tea party', () => {
    let state = createGame({ seed: 5, dieQueue: [1], players: [seat('Ann', 'alice'), seat('Red', 'queen')] });
    const madness = () => state.players.map((player) => [...player.bag, ...(state.battle?.queue ?? []).filter((item) => item.seat === player.id).map((item) => item.chip)].filter((chip) => chip.kind === 'madness').length);
    state.players[0].shards = 5;
    state.players[1].shards = 1;
    state.players[1].ventured = true;
    state.players[1].leaderRegion = 'pool';
    state.phase = 'venture';
    state = apply(state, { type: 'leader', region: 'pool' });
    expect(state.mostShards).toEqual([0]);
    expect(state.players.map((player) => player.shards)).toEqual([2, 1]);
    expect(madness()).toEqual([4, 3]);
  });

  it('deals the first chips one after the other', () => {
    let state = battleOf([[house('a')], [house('b')]]);
    expect(state.battle?.queue).toHaveLength(2);
    expect(actorSeat(state)).toBeNull();
    expect(() => apply(state, { type: 'draw' })).toThrow();
    state = apply(state, { type: 'next' });
    expect(state.players.map((player) => player.active.length)).toEqual([1, 0]);
    state = apply(state, { type: 'next' });
    expect(state.battle).toMatchObject({ opening: false, pulse: 0 });
    expect(() => apply(state, { type: 'next' })).toThrow();
  });

  it('goes on after 20 chips while two still want to draw', () => {
    let state = dealt(battleOf([Array.from({ length: 13 }, (_, i) => house(`a${i}`, 0)), Array.from({ length: 13 }, (_, i) => house(`b${i}`, 0))]));
    while (state.battle!.draws < 24) state = apply(state, { type: 'draw' });
    expect(state.battle).toMatchObject({ done: false, halted: [] });
  });

  it('reports a battle with its bets, and waits until it has been read', () => {
    const state = createGame({ seed: 8, dieQueue: [1], players: [seat('Ann', 'alice'), seat('Red', 'queen'), seat('Hat', 'hatter'), seat('Cat', 'cheshire')] });
    const value = state.tiles.pool![0];
    state.players[0].supporters.pool = 1;
    state.players[1].supporters.pool = 1;
    state.players[0].leaderRegion = 'pool';
    state.players[0].bag = [];
    state.players[1].bag = [];
    let now = debugBattle(state, 'pool');
    expect(now.phase).toBe('wager');
    now = apply(now, { type: 'wager', pick: 0 });
    now = apply(now, { type: 'wager', pick: null });
    expect(now.phase).toBe('report');
    expect(now.report).toMatchObject({ winner: 0, bets: [{ seat: 2, pick: 0, right: true }] });
    expect(now.report!.rows).toMatchObject([{ seat: 0, strength: 2, points: value, castle: true }, { seat: 1, strength: 0, points: Math.ceil(value / 2), castle: false }]);
    expect(now.report!.after).toEqual(now.players.map(publicScore));
    expect(now.report!.before).toEqual([0, 0, 0, 0]);
    expect(now.players.map((player) => player.shards)).toEqual([0, 0, 0, 0]);
    expect(now.battle?.region).toBe('pool');
    now = apply(now, { type: 'next' });
    expect(now.battle?.region).not.toBe('pool');
    expect(now.report?.region).toBe('pool');
  });

  it('begins a round with the lowest public score', () => {
    const state = createGame({ seed: 8, dieQueue: [1], players: [seat('Ann', 'alice'), seat('Red', 'queen'), seat('Hat', 'hatter')] });
    state.players.forEach((player, i) => { player.vp = [9, 4, 6][i]!; });
    // Red would have more with the goal of a quest that nobody knows.
    state.players[1].quests = [{ id: 'shield-rest', feat: false }];
    expect(breakdown(state, 1).total).toBe(7);
    expect(publicScore(state.players[1])).toBe(4);
    const next = debugBattle(state, 'pool');
    expect(next).toMatchObject({ round: 2, phase: 'tea', active: 1 });
  });

  it('deals the Meadow quest only when the Meadow is open', () => {
    const table = (n: number) => createGame({ seed: 3, players: (['alice', 'hatter', 'queen', 'jabberwock', 'cheshire'] as const).slice(0, n).map((faction) => seat(faction, faction)) });
    expect(table(4).questDeck).not.toContain('flower-count');
    expect(table(5).questDeck).toContain('flower-count');
  });

  it('lets the computer stand in, also in the middle of a question', () => {
    let state = dealt(battleOf([[mad('m')], [house('b')]]));
    expect(state.pending).toMatchObject({ kind: 'shield', seat: 0 });
    state = apply(state, { type: 'stand-in', seat: 0, on: true });
    expect(state.pending?.kind).toBe('shield');
    expect(state.players[0]).toMatchObject({ ai: true, standIn: true });
    state = apply(state, { type: 'stand-in', seat: 0, on: false });
    expect(state.players[0].ai).toBe(false);
    expect(state.players[0].standIn).toBeUndefined();
    // Nothing happens to somebody who plays, nor to a computer player.
    expect(apply(state, { type: 'stand-in', seat: 0, on: false }).log).toEqual(state.log);
  });

  it('gives the seat of a computer player to somebody who comes late', () => {
    let state = createGame({ seed: 3, players: [seat('Ann', 'alice'), seat('Mad Hatter', 'hatter', true)] });
    state = apply(state, { type: 'take-over', seat: 1, name: 'Ann' });
    expect(state.players[1]).toMatchObject({ name: 'Ann 2', ai: false });
    expect(state.log[0]).toContain('for Mad Hatter now');
    expect(() => apply(state, { type: 'take-over', seat: 1, name: 'Ida' })).toThrow();
  });

  it('brings all lost Wonderlandians back before the Jabberwock poisons a cup', () => {
    let state = createGame({ seed: 5, players: [seat('Jab', 'jabberwock'), seat('Ann', 'alice')] });
    expect(state.pending?.kind).toBe('poison');
    state.players[0].wonderReserve = ['walrus', 'dodo'];
    state.pending = { kind: 'figure', seat: 0, wonderId: 'walrus' };
    state = apply(state, { type: 'figure', region: 'pool' });
    expect(state.pending).toMatchObject({ kind: 'figure', wonderId: 'dodo' });
    state = apply(state, { type: 'figure', region: 'witzend' });
    expect(state.pending?.kind).toBe('poison');
    state = apply(state, { type: 'poison', plate: 3 });
    expect(state).toMatchObject({ pending: null, phase: 'tea', active: 0 });
  });

  it('knows which points did not come from a region', () => {
    let state = battleOf([[{ id: 'r', kind: 'ally', ally: 'rose', tier: 'weak', name: 'Weak rose', strength: 2 }], [house('b')]]);
    const value = state.tiles.pool![0];
    state = apply(apply(dealt(state), { type: 'halt' }), { type: 'halt' });
    expect(state.phase).toBe('report');
    state = apply(state, { type: 'next' });
    // 2 strength is a gold space: Ann may forge.
    expect(state.pending?.kind).toBe('forge');
    state = apply(state, { type: 'forge', chipId: 'r', track: 'star' });
    expect(state.players[0]).toMatchObject({ vp: value + 1 + 4 + 2, earned: { gifts: 1, forge: 6 } });
    expect(state.players[1].earned).toBeUndefined();
  });

  it('plays random matches of every size to the end, and every row adds up', () => {
    let rs = 7;
    const pick = <T,>(items: T[]): T => {
      rs = (rs * 1103515245 + 12345) & 0x7fffffff;
      return items[rs % items.length]!;
    };
    const steps = (state: WonderState): Action[] => {
      const { pending } = state;
      const open = (Object.keys(state.tiles) as RegionId[]).filter((region) => region !== state.closed);
      const player = state.players[state.active];
      switch (pending?.kind) {
        case 'poison': return state.plates.flatMap((plate, i) => (plate.card ? [{ type: 'poison', plate: i }] : []));
        case 'supporters': return open.map((region) => ({ type: 'supporters', region, count: pending.left }));
        case 'figure': return open.map((region) => ({ type: 'figure', region }));
        case 'castle': return open.filter((region) => !state.players[pending.seat].castles.includes(region)).map((region) => ({ type: 'castle', region }));
        case 'unlock': return UNLOCKS.filter(({ id }) => !state.players[pending.seat].unlocks.includes(id)).map(({ id }) => ({ type: 'unlock', id }));
        case 'wonder': return state.market.map(({ id }) => ({ type: 'wonder', id }));
        case 'quest': return pending.options.map((id) => ({ type: 'quest', id }));
        case 'ally': return pending.options.map((ally) => ({ type: 'ally', ally }));
        case 'cheshire': return [null, state.players.find((other) => other.id !== pending.seat)!.id].map((target) => ({ type: 'cheshire', target }));
        case 'shield': return [true, false].map((use) => ({ type: 'shield', use }));
        case 'soldier': return [{ type: 'soldier', mode: 'double' }, ...(state.players[pending.seat].exhausted.length ? [{ type: 'soldier', mode: 'return' } as const] : [])];
        case 'award': return pending.options.map((choice) => ({ type: 'award', choice }));
        case 'forge': return [{ type: 'forge-skip' }, ...forgeChipOptions(state).flatMap((chip) => forgeTracksOpen(state, pending.seat).map((track): Action => ({ type: 'forge', chipId: chip.id, track })))];
      }
      if (goesOnAlone(state)) return [{ type: 'next' }];
      if (state.phase === 'venture') return open.map((region) => ({ type: 'leader', region }));
      if (state.phase === 'wager') return [null, ...state.battle!.participants].map((who) => ({ type: 'wager', pick: who }));
      if (state.phase === 'battle') return [{ type: 'draw' }, { type: 'draw' }, { type: 'draw' }, { type: 'halt' }];
      return [
        ...(canVisitHead(state) ? [{ type: 'head' } as const] : []),
        ...state.plates.flatMap((plate, i): Action[] => (plate.card && !pastHead(state, player, i) ? [{ type: 'take', plate: i, half: 1, corrupt: true }] : [])),
      ];
    };
    const leaders = ['queen', 'cheshire', 'jabberwock', 'hatter', 'alice'] as const;
    for (let match = 0; match < 8; match += 1) {
      let state = createGame({ seed: 100 + match, players: leaders.slice(0, 2 + (match % 4)).map((faction) => seat(faction, faction)) });
      for (let guard = 0; state.phase !== 'game-over'; guard += 1) {
        if (guard > 1500) throw new Error(`no end in ${state.phase}`);
        state = apply(state, pick(steps(state)));
        for (const id of state.battle?.participants ?? []) {
          const { active } = state.players[id];
          if (state.phase !== 'battle' || state.battle!.busted.includes(id)) continue;
          const { leader, wonders, castle } = state.battle!.start![id];
          expect(leader + wonders + castle + active.reduce((sum, chip) => sum + chip.counted!, 0)).toBe(state.battle!.strength[id]);
        }
      }
      expect(state.ranking).toHaveLength(state.players.length);
    }
  }, 60000);

  it('explains tie-breaks, watcher news, and the fourth Madness chip cost accurately', () => {
    const state = createGame({
      seed: 9,
      dieQueue: [1],
      players: [seat('Ann', 'alice'), seat('Ben', 'hatter'), seat('Cat', 'queen')],
    });
    // Fourth Madness chip costs 4 units before refreshing used chips.
    state.players[0].madnessTrack = [mad('m1'), mad('m2'), mad('m3')];
    expect(hazardCost(state.players[0], { kind: 'madness', madness: 1 })).toBe(4);

    // 3-way tie at 40: Ann(2,2) and Ben(2,2) beat Cat(4,2) on fewer shards only.
    state.players[0].shards = 2; state.players[0].castles = ['pool', 'witzend'];
    state.players[1].shards = 2; state.players[1].castles = ['pool', 'witzend'];
    state.players[2].shards = 4; state.players[2].castles = ['pool', 'witzend'];
    state.ranking = [
      { seat: 0, total: 40 },
      { seat: 1, total: 40 },
      { seat: 2, total: 40 },
    ];
    expect(winnersOf(state)).toEqual({ winners: ['0', '1'], reason: 'A tie, and fewer shards decide it' });

    // Fewer shards eliminates Cat(4), then more castles breaks Ann(2,3) vs Ben(2,2).
    state.players[0].castles = ['pool', 'witzend', 'tulgey'];
    expect(winnersOf(state)).toEqual({ winners: ['0'], reason: 'A tie, and fewer shards and more castles decide it' });

    // Same shards, castles decide it.
    state.players[2].shards = 2;
    expect(winnersOf(state)).toEqual({ winners: ['0'], reason: 'A tie, and more castles decide it' });

    // Exact tie on points, shards, and castles.
    state.players[1].castles = ['pool', 'witzend', 'tulgey'];
    state.ranking = [
      { seat: 0, total: 40 },
      { seat: 1, total: 40 },
    ];
    expect(winnersOf(state)).toEqual({ winners: ['0', '1'], reason: undefined });

    // Watcher gets only the single newest log line so TurnLine does not say "since your last turn".
    state.log = ['{0} took a cup.', '{1} took a cup.', '{2} took a cup.'];
    expect(newsFor({ game: state, me: null, shared: false })).toEqual(['Ann took a cup.']);
  });
});
