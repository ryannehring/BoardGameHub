import { describe, expect, it } from 'vitest';
import { COLOR_ETERNAL, ETERNALS, GHOST_TOWN, PUZZLES, STAGES, layoutFor, modesFor } from './data';
import {
  activeCurses,
  apply,
  canPlace,
  createGame,
  isFinisher,
  legalActions,
  placeProblem,
  riverSets,
  rowNeed,
  takeAiTurn,
} from './engine';
import type { Card, Color, EternalId, EternalState, FieldRule, ModeId, Placed, StageId, Suit } from './types';

const num = (id: string, suit: Suit, n: number): Card => ({ id, kind: 'number', suit, n });
const skull = (id: string, suit: Color | 'white'): Card => ({ id, kind: 'skull', suit });
const rare = (id: string): Card => ({ id, kind: 'rare', idNum: 0 });
const onField = (card: Card): Placed => {
  const color = card.kind === 'number' || (card.kind === 'skull' && card.suit !== 'white') ? (card.suit as Color) : null;
  return { kind: 'card', card, left: color, right: color, wild: card.kind === 'rare' };
};
function table(stage: StageId, mode: ModeId = 'beginner', seats = 4, solo = false): EternalState {
  return createGame({
    stage,
    mode,
    solo,
    ordered: true,
    seed: 5,
    players: Array.from({ length: solo ? 1 : seats }, (_, i) => ({ name: `P${i + 1}`, ai: false })),
  });
}
/** Gives seat 1 these cards and an empty field with the given top Field Card. */
function scene(state: EternalState, hand: Card[], top?: FieldRule, cards: Card[] = []): EternalState {
  state.players[0]!.hand = hand;
  if (top) state.rows.top = { rule: top, base: top, stack: [], cards: cards.map(onField), lap: 0, closed: false };
  return state;
}
const allowed = (state: EternalState, suit: Suit, rule = 'top' as const) =>
  [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => canPlace(state, num(`t${n}`, suit, n), rule));

describe('Eternal Decks components', () => {
  it('prints every Eternal with 8 cards; the E family uses the Random Deck', () => {
    for (const eternal of ETERNALS) {
      if (eternal.family === 'E') expect(eternal.deck).toHaveLength(0);
      else expect(eternal.deck, eternal.id).toHaveLength(8);
    }
    const deck = (id: EternalId) =>
      ETERNALS.find((item) => item.id === id)!.deck.map((spec) => (spec.kind === 'number' ? `${spec.suit} ${spec.n}` : spec.kind)).sort();
    expect(deck('kraken')).toEqual(
      ['ability', 'blue 4', 'blue-yellow 2', 'blue-yellow 5', 'blue-yellow 7', 'blue-yellow 9', 'yellow 5', 'yellow 7'].sort()
    );
    expect(deck('pegasus').filter((kind) => kind === 'skull')).toHaveLength(3);
  });

  it('follows the Stage Setup Table', () => {
    expect(layoutFor('A', 'beginner').rows.top.field).toBeTruthy();
    for (const stage of STAGES) {
      for (const mode of modesFor(stage.id)) {
        const state = table(stage.id, mode);
        expect(Object.values(state.rows).every((row) => !!row.rule && row.lap === 0)).toBe(true);
        expect(state.sleeping.top.length).toBe(stage.id === 'B' ? 4 : 3);
      }
    }
    const ghost = table('B');
    expect([ghost.rows.top.rule, ...ghost.rows.top.stack!].sort()).toEqual([...GHOST_TOWN].sort());
  });

  it('asks for 4, 5, 6 and then 7 cards in a row', () => {
    const state = table('A');
    const sizes = [0, 1, 2, 3].map((lap) => {
      state.rows.bot.lap = lap;
      return rowNeed(state, 'bot');
    });
    expect(sizes).toEqual([4, 5, 6, 7]);
  });
});

describe('Field Cards', () => {
  it('keeps Lake and Swamp in colour order', () => {
    const lake = scene(table('A'), [], 'lake', [num('a', 'red', 9)]);
    expect((['red', 'blue', 'green', 'yellow'] as Color[]).filter((suit) => canPlace(lake, num('x', suit, 1), 'top'))).toEqual(['blue']);
    lake.rows.top.rule = 'swamp';
    expect(allowed(lake, 'blue')).toEqual([1, 2, 3, 4, 5]);
  });
  it('keeps Castle and Lost Forest to one colour, with purple free', () => {
    const state = scene(table('B'), [], 'castle', [num('a', 'red', 4)]);
    expect(allowed(state, 'red')).toEqual([5, 6, 7, 8, 9]);
    expect(allowed(state, 'blue')).toEqual([]);
    expect(allowed(state, 'purple')).toEqual([5, 6, 7, 8, 9]);
    state.rows.top.rule = 'lost-forest';
    expect(allowed(state, 'red')).toEqual([1, 7, 8, 9]);
  });
  it('keeps Fog to one number', () => {
    expect(allowed(scene(table('B'), [], 'fog', [num('a', 'red', 4)]), 'blue')).toEqual([4]);
  });
  it('lets the Festival take one or two cards, and two in B+', () => {
    const hand = () => [num('a', 'red', 1), num('b', 'blue', 2), num('c', 'red', 3)];
    let state = scene(table('B'), hand(), 'festival');
    state = apply(state, { type: 'field', cardId: 'a', row: 'top' });
    expect(state.pending).toEqual({ kind: 'second', forced: false });
    expect(apply(state, { type: 'pass' }).active).toBe(1);
    state = apply(state, { type: 'field', cardId: 'b', row: 'top' });
    expect(state.rows.top.cards).toHaveLength(2);
    expect(state.active).toBe(1);

    const plus = apply(scene(table('B', 'advanced'), hand(), 'festival'), { type: 'field', cardId: 'a', row: 'top' });
    expect(plus.pending).toEqual({ kind: 'second', forced: true });
    expect(() => apply(plus, { type: 'pass' })).toThrow(/second/);
  });
});

describe('Stage B: Ghost Town', () => {
  it('gives a Key for each B Eternal and moves the last one to the Revival Area', () => {
    let state = scene(table('B'), [num('z', 'red', 9)], 'mountain', [num('a', 'red', 1), num('b', 'blue', 2), num('c', 'red', 3)]);
    const [first, second] = state.sleeping.top as [EternalId, EternalId];
    state.players[0]!.hand.push(num('d', 'blue', 4));
    state = apply(apply(state, { type: 'field', cardId: 'd', row: 'top' }), { type: 'revive', eternal: first });
    expect(state.keys).toBe(1);
    expect(state.ghost).toEqual({ eternal: first, jewel: false });
    expect(state.revival).toHaveLength(0);
    expect(activeCurses(state).map((slot) => slot.eternal)).toEqual([first]);
    state.active = 0;
    state.pending = { kind: 'revive', row: 'top', options: [second] };
    state = apply(state, { type: 'revive', eternal: second });
    expect(state.keys).toBe(2);
    expect(state.ghost!.eternal).toBe(second);
    expect(state.revival.map((slot) => slot.eternal)).toEqual([first]);
  });
});

describe('Stage C: Labyrinth', () => {
  it('gives a Key for a finished pattern', () => {
    const state = table('C');
    const index = state.puzzles![0][0]!;
    const shape = PUZZLES[index]!;
    expect(shape.level).toBe(1);
    const rows = ['top', 'mid', 'bot'] as const;
    let last: { card: Card; row: 'top' | 'mid' | 'bot' } | null = null;
    rows.forEach((row) => (state.rows[row] = { rule: 'camp', base: 'camp', stack: [], cards: [], lap: 0, closed: false }));
    shape.rows.forEach((line, r) =>
      line.forEach((color, c) => {
        if (!color) return;
        const card = num(`p${r}${c}`, color, r * 3 + c + 1);
        if (last) state.rows[last.row].cards.push(onField(last.card));
        last = { card, row: rows[r]! };
      })
    );
    const end = last!;
    state.players[0]!.hand = [end.card, num('z', 'red', 9)];
    const next = apply(state, { type: 'field', cardId: end.card.id, row: end.row });
    expect(next.keys).toBe(1);
    expect(next.events!.some((event) => event.puzzle === index)).toBe(true);
  });
});

describe('Stage D: Gate Keeper', () => {
  const battle = (mode: ModeId, hand: Card[], cards: Card[]) => scene(table('D', mode), [...hand, num('z', 'red', 9)], 'camp', cards);

  it('covers a coloured Skull only with its colour and deals the number as damage', () => {
    const state = battle('beginner', [num('r4', 'red', 4), num('b4', 'blue', 4)], [skull('s', 'red')]);
    expect(placeProblem(state, state.players[0]!.hand[1]!, 'top')).toMatch(/Red Skull/);
    const next = apply(state, { type: 'field', cardId: 'r4', row: 'top' });
    expect(next.hp).toBe(16);
    expect(next.rows.top.cards).toHaveLength(1);
    expect((next.rows.top.cards[0] as { under?: Card[] }).under).toHaveLength(1);
    state.hp = 18;
    const key = apply(state, { type: 'field', cardId: 'r4', row: 'top' });
    expect([key.keys, key.hp]).toEqual([1, 20]);
  });
  it('puts a White Skull on a coloured one, so any colour may hit', () => {
    let state = battle('beginner', [skull('w', 'white'), num('b4', 'blue', 4)], [skull('s', 'red')]);
    state = apply(state, { type: 'field', cardId: 'w', row: 'top', index: 0 });
    state.active = 0;
    expect(apply(state, { type: 'field', cardId: 'b4', row: 'top' }).hp).toBe(16);
  });
  it('refuses Skulls in the River', () => {
    const state = battle('beginner', [skull('s1', 'red')], []);
    expect(() => apply(state, { type: 'river', cardId: 's1' })).toThrow();
  });
  it('lets the Gate Keeper act every round, and lose the game for you on an empty deck', () => {
    let state = battle('beginner', [num('a', 'red', 1)], []);
    state.gkTurns = 3;
    state.gkDeck = [{ kind: 'skull', suit: 'green' }];
    state = apply(state, { type: 'river', cardId: 'a' });
    expect(state.rows.top.cards).toHaveLength(1);
    expect(state.events!.at(-1)!.kind).toBe('gk');
    state.gkTurns = 3;
    const card = state.players[1]!.hand[0]!;
    const end = apply(state, { type: 'river', cardId: card.id });
    expect(end.outcome).toBe('loss');
    expect(table('D', 'beginner', 2).gkDeck).toHaveLength(14);
    expect(table('D', 'beginner', 3).gkDeck).toHaveLength(16);
  });
  it('D+: only the Key colour may land the hit, and the last Key needs an exact one', () => {
    const state = battle('advanced', [num('r4', 'red', 4)], [skull('s', 'red')]);
    state.hp = 12;
    expect([0, 1, 2, 3].map((seat) => isFinisher(state, seat))).toEqual([true, false, false, false]);
    const hit = apply(state, { type: 'field', cardId: 'r4', row: 'top' });
    expect(hit.keys).toBe(1);
    expect(hit.discard.length).toBeGreaterThanOrEqual(2);
    expect(hit.events!.some((event) => event.kind === 'attack')).toBe(true);
    state.keys = 1;
    state.hp = 8;
    expect(apply(state, { type: 'field', cardId: 'r4', row: 'top' }).hp).toBe(6);
  });
});

describe('Stage D Eternals', () => {
  it('help while they are awake', () => {
    const state = scene(table('D'), [num('a', 'red', 1), num('b', 'red', 2), num('z', 'blue', 9)], 'camp', [num('f', 'red', 5)]);
    expect(canPlace(state, state.players[0]!.hand[0]!, 'top')).toBe(false);
    state.revival = [{ eternal: 'barong', jewel: false }];
    expect(canPlace(state, state.players[0]!.hand[0]!, 'top')).toBe(true);
    state.revival = [{ eternal: 'kyubi', jewel: false }];
    expect(canPlace(state, num('b5', 'blue', 5), 'top')).toBe(true);
    state.revival = [{ eternal: 'pegasus', jewel: false }];
    expect(apply(state, { type: 'river', cardId: 'a' }).pending?.kind).toBe('second');
    state.revival = [{ eternal: 'jinn', jewel: false }];
    state.players[0]!.deck = [1, 2, 3, 4].map((n) => num(`d${n}`, 'green', n));
    expect(apply(state, { type: 'river', cardId: 'a' }).players[0]!.hand).toHaveLength(4);
  });
});

describe('Stage E: Silent', () => {
  it('moves the Key for a finished task', () => {
    let state = scene(table('E'), [num('a', 'blue', 7), num('z', 'red', 9)], 'camp');
    state.players[0]!.tasks = ['start', 'play-7'];
    state = apply(state, { type: 'field', cardId: 'a', row: 'top' });
    expect(state.keySteps!.red).toBe(1);
    expect(state.players[0]!.tasks).toEqual(['start']);
    expect(state.outcome).toBeNull();
  });
  it('E+: does the task of the next player', () => {
    const state = scene(table('E', 'advanced'), [num('a', 'blue', 7), num('z', 'red', 9)], 'camp');
    state.players[1]!.tasks = ['start', 'play-7'];
    expect(apply(state, { type: 'field', cardId: 'a', row: 'top' }).keySteps!.blue).toBe(1);
  });
  it('keeps the discs locked until the 1st Star', () => {
    const state = table('E');
    expect(() => apply(state, { type: 'disc', slot: 0, at: 'top' })).toThrow(/1st Star/);
    state.stars = ['jewels-3'];
    expect(apply(state, { type: 'disc', slot: 0, at: 'top' }).players[0]!.discs[0]).toBe('top');
  });
  it('runs the one-time curses', () => {
    const wakeAs = (eternal: EternalId) => {
      const state = table('E');
      state.sleeping.top = [eternal, 'golem'];
      state.randomDecks = { [eternal]: [num('rd', 'red', 2)] };
      state.revival = [{ eternal: 'king', jewel: true }];
      state.rows.bot.cards = [onField(num('x1', 'red', 1)), onField(num('x2', 'blue', 2)), onField(num('x3', 'red', 3))];
      state.pending = { kind: 'revive', row: 'top', options: [eternal] };
      return apply(state, { type: 'revive', eternal });
    };
    expect(wakeAs('yeti').discard.length).toBe(4);
    expect(wakeAs('cyclops').rows.bot.cards).toHaveLength(1);
    expect(wakeAs('kappa').rarePile).toBe(2);
    expect(wakeAs('golem').revival).toEqual([
      { eternal: 'king', jewel: false },
      { eternal: 'golem', jewel: true },
    ]);
  });
});

describe('Stage F: Dragon', () => {
  it('starts each colour with its own D Eternal', () => {
    const state = table('F');
    state.players.forEach((player) => {
      expect(player.personal).toEqual([{ eternal: COLOR_ETERNAL[player.color], jewel: false }]);
      expect(player.hand.length + player.deck.length).toBe(8);
    });
  });
  it('lets a full River be claimed or left, then asks for the Key Bonus', () => {
    const state = table('F');
    state.players[0]!.personal![0]!.jewel = true; // Pegasus off: one card a turn
    state.river = [num('a', 'red', 5), num('b', 'blue', 7), num('c', 'green', 5), num('d', 'yellow', 7)];
    state.players[0]!.hand = [num('e', 'red', 5), num('z', 'red', 9)];
    const full = apply(state, { type: 'river', cardId: 'e' });
    expect(full.pending?.kind).toBe('river-recipe');
    expect(riverSets(full)).toEqual(expect.arrayContaining(['rbgy-any', 'key']));
    expect(apply(full, { type: 'river-recipe', recipe: null }).rarePile).toBe(2);
    const key = apply(full, { type: 'river-recipe', recipe: 'key' });
    expect(key.keys).toBe(1);
    expect(key.pending?.kind).toBe('key-bonus');
    const bonus = apply(key, { type: 'pick', value: 'hearts' });
    expect(bonus.players[0]!.hand.some((card) => card.kind === 'special')).toBe(true);
  });
  it('places a disc for an Eternal in the own area', () => {
    const state = table('F');
    const eternal = state.sleeping.top[0]!;
    state.pending = { kind: 'revive', row: 'top', options: [eternal] };
    const ask = apply(state, { type: 'revive', eternal });
    expect(ask.pending?.kind).toBe('place');
    const own = apply(ask, { type: 'place', own: true });
    expect(own.discSpots).toEqual({ red: 0 });
    expect(own.players[0]!.personal).toHaveLength(2);
    expect(own.players[1]!.personal).toHaveLength(1);
    expect(apply(ask, { type: 'place', own: false }).revival).toHaveLength(1);
  });
  it('hatches the Dragon on the 4th bottom lap', () => {
    const state = table('F');
    state.players[0]!.personal![0]!.jewel = true;
    state.sleeping.bot = [];
    state.rows.bot = { rule: 'camp', base: 'camp', stack: [], lap: 3, closed: false, cards: [1, 2, 3, 4, 5, 6].map((n) => onField(num(`f${n}`, n % 2 ? 'red' : 'blue', n))) };
    state.players[0]!.hand = [num('last', 'red', 7), num('z', 'red', 9)];
    const ask = apply(state, { type: 'field', cardId: 'last', row: 'bot' });
    expect(ask.pending).toMatchObject({ kind: 'gk-card', dragon: true });
    const next = apply(ask, { type: 'pick', value: 0 });
    expect(next.dragon).toBe(true);
    expect(next.stars).toContain('bottom-lap');
    expect(next.sleeping.bot).toHaveLength(4);
    expect(next.rows.bot.cards).toHaveLength(0);
  });
});

describe('Seats, solo and old saves', () => {
  it('deals two random second-colour cards under each two-player deck, and can swap the colours', () => {
    const seconds = (swapSecond: boolean) =>
      createGame({ stage: 'A', seed: 9, swapSecond, players: [{ name: 'A', ai: false }, { name: 'B', ai: false }] }).players.map((p) => {
        const under = p.deck.slice(-2).map((card) => (card.kind === 'number' ? card.suit : card.kind));
        return [...new Set(under)];
      });
    expect(seconds(false)).toEqual([['green'], ['yellow']]);
    expect(seconds(true)).toEqual([['yellow'], ['green']]);
  });
  it('plays solo with three Golems and draw discs', () => {
    const state = table('A', 'beginner', 1, true);
    expect(state.players.map((player) => player.hand.length)).toEqual([3, 2, 2]);
    let next = apply(state, { type: 'solo-draw', seat: 1 });
    expect(next.players[1]!.hand).toHaveLength(3);
    next = apply(next, { type: 'solo-draw', seat: 1 });
    expect(() => apply(next, { type: 'solo-draw', seat: 1 })).toThrow();
  });
  it('plays an old save by its old rules', () => {
    const old = createGame({ preset: 'wilds', ordered: true, seed: 5, players: [{ name: 'A', ai: true }, { name: 'B', ai: true }] });
    for (const key of ['rules', 'todo', 'events', 'eventSeq'] as const) delete old[key];
    for (const row of Object.values(old.rows)) {
      delete row.base;
      delete row.stack;
    }
    old.rows.mid.lap = 2;
    expect(rowNeed(old, 'mid')).toBe(4);
    expect(allowed({ ...old, rows: { ...old.rows, top: old.rows.mid } }, 'red')).toEqual([1, 2, 4, 6, 7, 8, 9]);
    let state = old;
    for (let step = 0; step < 600 && !state.outcome; step += 1) state = takeAiTurn(state, { rollouts: 0 });
    expect(state.outcome).not.toBeNull();
  });
});

describe('Full games', () => {
  const tables = STAGES.flatMap((stage) =>
    modesFor(stage.id).flatMap((mode) => [2, 3, 4, 0].map((seats) => ({ stage: stage.id, mode, seats })))
  );
  it('ends every stage, mode and seat count with random legal choices and a JSON round trip each step', () => {
    for (const { stage, mode, seats } of tables) {
      for (let seed = 1; seed <= 1; seed += 1) {
        let state = createGame({ stage, mode, seed, solo: !seats, players: Array.from({ length: seats }, (_, i) => ({ name: `P${i}`, ai: true })) });
        let x = seed * 7919;
        for (let step = 0; step < 1500 && !state.outcome; step += 1) {
          const actions = legalActions(state);
          expect(actions.length).toBeGreaterThan(0);
          x = (x * 1103515245 + 12345) & 0x7fffffff;
          state = JSON.parse(JSON.stringify(apply(state, actions[(x >> 8) % actions.length]!)));
        }
        expect(state.outcome, `${stage} ${mode} ${seats} seed ${seed}`).not.toBeNull();
      }
    }
  });
  it('lets the AI finish every stage', () => {
    for (const [i, { id: stage }] of STAGES.entries()) {
      const seats = [2, 3, 4, 0][i % 4]!;
      const mode = i % 2 ? 'advanced' : 'beginner';
      let state = createGame({ stage, mode, seed: 3, solo: !seats, players: Array.from({ length: seats }, (_, i) => ({ name: `P${i}`, ai: true })) });
      for (let step = 0; step < 1500 && !state.outcome; step += 1) state = JSON.parse(JSON.stringify(takeAiTurn(state, { rollouts: 0 })));
      expect(state.outcome, `${stage} ${mode} ${seats}`).not.toBeNull();
    }
  });
});
