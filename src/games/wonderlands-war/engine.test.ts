import { describe, expect, it } from 'vitest';
import {
  apply,
  breakdown,
  chipCanBeForged,
  createGame,
  crossesHead,
  debugBattle,
  supporterCard,
  takeAiTurn,
} from './engine';
import type { Chip, TeaCard, WonderState } from './types';

function plates(n = 1): TeaCard[] {
  return Array.from({ length: 16 }, (_, i) => supporterCard(`p${i}`, n));
}

function seat(name: string, faction: 'alice' | 'hatter' | 'queen' | 'jabberwock' | 'cheshire', ai = false) {
  return { name, faction, ai };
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
    const plate = state.plates.findIndex((item) => item.card);
    if (plate < 0) throw new Error('no cup');
    state = apply(state, { type: 'take', plate });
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
    state.players[0].shards = 0;
    state = apply(state, { type: 'take', plate: 14 });
    expect(state.players[0].shards).toBe(3);
    expect(state.players[0].pos).toBe(14);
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
    state.plates[0].card = null;
    const tray = state.tray.length;
    state = apply(state, { type: 'hatter', plate: 1 });
    expect(state.players[0].hatterRefilled).toBe(true);
    expect(state.tray.length).toBeLessThan(tray);
    expect(state.plates[0].card).not.toBeNull();
    expect(() => apply(state, { type: 'hatter', plate: 2 })).toThrow();
  });

  it('busts on madness and gives the winner points and a castle', () => {
    let state = createGame({
      seed: 8,
      dieQueue: [1],
      players: [seat('Ann', 'alice'), seat('Red', 'queen')],
    });
    const tile = state.tiles.pool?.[0] ?? 0;
    const madness: Chip = { id: 'm1', kind: 'madness', name: 'Madness', strength: 0, madness: 1 };
    const house: Chip = { id: 'h1', kind: 'faction', name: 'House chip', strength: 1 };
    state.players[0].bag = [madness];
    state.players[1].bag = [house];
    state.players[0].supporters.pool = 1;
    state.players[1].supporters.pool = 1;
    state = debugBattle(state, 'pool');
    expect(state.pending?.kind).toBe('shield');
    state = apply(state, { type: 'shield', use: false });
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
    state = debugBattle(state, 'tulgey');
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
    const rook: Chip = { id: 'rk', kind: 'ally', ally: 'rook', tier: 'weak', name: 'Weak red rook', strength: 2 };
    const house: Chip = { id: 'h1', kind: 'faction', name: 'House chip', strength: 1 };

    let doubled = createGame({
      seed: 12,
      dieQueue: [1],
      drawScript: { 0: ['fl', 'so'], 1: ['h1'] },
      players: [seat('Ann', 'alice'), seat('Red', 'queen')],
    });
    doubled.players[0].bag = [flamingo, soldier];
    doubled.players[1].bag = [house];
    doubled.players[0].supporters.pool = 1;
    doubled.players[1].supporters.pool = 1;
    doubled = debugBattle(doubled, 'pool');
    expect(doubled.phase).toBe('battle');
    doubled = apply(doubled, { type: 'draw' });
    expect(doubled.pending?.kind).toBe('soldier');
    doubled = apply(doubled, { type: 'soldier', mode: 'double' });
    expect(doubled.battle?.strength[0]).toBe(5);

    let plain = createGame({
      seed: 13,
      dieQueue: [1],
      drawScript: { 0: ['fl', 'rk'], 1: ['h1'] },
      players: [seat('Ann', 'alice'), seat('Red', 'queen')],
    });
    plain.players[0].bag = [flamingo, { ...rook }];
    plain.players[1].bag = [{ ...house }];
    plain.players[0].supporters.pool = 1;
    plain.players[1].supporters.pool = 1;
    plain = debugBattle(plain, 'pool');
    plain = apply(plain, { type: 'draw' });
    expect(plain.pending).toBeNull();
    expect(plain.battle?.strength[0]).toBe(3);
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

  it('plays a two-player AI game through to the score', () => {
    let state = createGame({
      seed: 21,
      players: [seat('Ann', 'alice', true), seat('Hat', 'hatter', true)],
    });
    for (let step = 0; step < 2500 && state.phase !== 'game-over'; step += 1) state = takeAiTurn(state);
    expect(state.phase).toBe('game-over');
    expect(state.ranking.length).toBe(2);
    expect(state.ranking[0].total).toBeGreaterThanOrEqual(state.ranking[1].total);
  });

  it('plays a five-player AI game through to the score', () => {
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
      state = takeAiTurn(state);
    }
    expect(state.phase).toBe('game-over');
    expect(state.ranking).toHaveLength(5);
  });

  it('breaks final VP ties by fewest Madness Shards, then most Castles before seat index', () => {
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

    // All three finish with 20 total VP:
    // Seat 0: 24 VP + 1 castle (2) - 6 shards = 20 VP  (6 shards, 1 castle) -> 3rd
    // Seat 1: 20 VP + 1 castle (2) - 2 shards = 20 VP  (2 shards, 1 castle) -> 2nd
    // Seat 2: 16 VP + 3 castles (6) - 2 shards = 20 VP (2 shards, 3 castles) -> 1st!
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
    expect(finished.phase).toBe('game-over');
    expect(finished.ranking.map((r) => r.total)).toEqual([20, 20, 20]);
    // Seat 2 beats Seat 1 via most Castles (3 > 1); both beat Seat 0 via fewest Shards (2 < 6)
    expect(finished.ranking.map((r) => r.seat)).toEqual([2, 1, 0]);
  });
});
