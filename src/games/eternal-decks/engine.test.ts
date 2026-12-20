import { describe, expect, it } from 'vitest';
import { apply, canPlace, createGame, recipeWorks, takeAiTurn } from './engine';
import type { Card, EternalState } from './types';

const seats = (names: string[], ai = false) => names.map((name) => ({ name, ai }));

function cardId(state: EternalState, seat: number, n: number): string {
  const card = state.players[seat]?.hand.find((item) => item.kind === 'number' && item.n === n);
  if (!card) throw new Error(`missing ${n}`);
  return card.id;
}

function fresh(): EternalState {
  return createGame({
    ordered: true,
    seed: 1,
    players: seats(['Red', 'Blue', 'Green']),
  });
}

describe('Eternal Decks stage A', () => {
  it('deals a private 1–5 deck and covers two jewels at three seats', () => {
    const state = fresh();
    expect(state.players).toHaveLength(3);
    expect(state.players[0]?.hand.map((card) => (card.kind === 'number' ? card.n : 0))).toEqual([1, 2, 3]);
    expect(state.players[0]?.deck).toHaveLength(2);
    expect(state.recipes).not.toContain('any2');
    expect(state.recipes).not.toContain('any3');
    expect(state.rows.top.rule).toBe('mountain');
    expect(state.rows.mid.rule).toBe('cave');
    expect(state.rows.bot.rule).toBe('camp');
    expect(state.sleeping.top).toEqual(['phoenix', 'mermaid', 'king']);
  });

  it('gives a two-player a longer starting deck', () => {
    const state = createGame({ ordered: true, seed: 2, players: seats(['Red', 'Blue']) });
    expect(state.players[0]?.hand).toHaveLength(3);
    expect(state.players[0]?.deck).toHaveLength(4);
    expect(state.players[0]?.deck.some((card) => card.kind === 'number' && card.suit === 'green')).toBe(true);
    expect(state.recipes).toHaveLength(8);
  });

  it('climbs the mountain and refuses a matching color', () => {
    let state = fresh();
    const red1 = state.players[0]!.hand.find((card) => card.kind === 'number' && card.n === 1)!;
    expect(canPlace(state, red1, 'top')).toBe(true);
    state = apply(state, { type: 'field', cardId: red1.id, row: 'top' });
    const red2 = state.players[0]!.hand.find((card) => card.kind === 'number' && card.n === 2)!;
    expect(canPlace(state, red2, 'top')).toBe(false);
    const blue2 = state.players[1]!.hand.find((card) => card.kind === 'number' && card.n === 2)!;
    expect(canPlace(state, blue2, 'top')).toBe(true);
    expect(canPlace(state, blue2, 'mid')).toBe(true);
  });

  it('wakes the phoenix and then blocks ones on the field', () => {
    let state = fresh();
    state = apply(state, { type: 'field', cardId: cardId(state, 0, 1), row: 'top' });
    state = apply(state, { type: 'field', cardId: cardId(state, 1, 2), row: 'top' });
    state = apply(state, { type: 'field', cardId: cardId(state, 2, 3), row: 'top' });
    state = apply(state, { type: 'field', cardId: cardId(state, 0, 4), row: 'top' });
    expect(state.pending?.kind).toBe('revive');
    state = apply(state, { type: 'revive', eternal: 'phoenix' });
    expect(state.rows.top.cards).toHaveLength(0);
    expect(state.revival.map((slot) => slot.eternal)).toEqual(['phoenix']);
    expect(state.players[0]?.deck.some((card) => card.kind === 'ability' && card.eternal === 'phoenix')).toBe(true);
    const seat = state.active;
    const banned: Card = { id: 'ban-1', kind: 'number', suit: 'blue', n: 1 };
    state.players[seat]!.hand.push(banned);
    expect(canPlace(state, banned, 'bot')).toBe(false);
    const next = apply(state, { type: 'river', cardId: 'ban-1' });
    expect(next.river.some((card) => card.id === 'ban-1') || next.discard.some((card) => card.id === 'ban-1')).toBe(true);
  });

  it('pays a rare card on the fifth river card', () => {
    let state = createGame({ ordered: true, seed: 3, players: seats(['Solo']) });
    for (let n = 1; n <= 5; n += 1) {
      state = apply(state, { type: 'river', cardId: cardId(state, 0, n) });
    }
    expect(state.river).toHaveLength(0);
    expect(state.rarePile).toBe(2);
    expect(state.players[0]?.hand.some((card) => card.kind === 'rare')).toBe(true);
  });

  it('ends the stage when the river has no rare left', () => {
    const state = fresh();
    state.rarePile = 0;
    state.river = [1, 2, 3, 4].map((idNum) => ({ id: `pad-${idNum}`, kind: 'rare' as const, idNum }));
    const card = state.players[0]!.hand[0]!;
    const next = apply(state, { type: 'river', cardId: card.id });
    expect(next.outcome).toBe('loss');
    expect(next.reason).toMatch(/river/i);
  });

  it('lets the 1-5-9 jewel win on the same action as an empty river', () => {
    const state = fresh();
    state.stars = ['jewels-3', 'jewels-6', 'nine'];
    state.revival = [{ eternal: 'phoenix', jewel: false }];
    state.recipes = ['one-five-nine', 'pair'];
    state.rarePile = 0;
    state.river = [1, 2, 3, 4].map((idNum) => ({ id: `pad-${idNum}`, kind: 'rare' as const, idNum }));
    state.players[0]!.hand = [
      { id: 'j1', kind: 'number', suit: 'red', n: 1 },
      { id: 'j5', kind: 'number', suit: 'blue', n: 5 },
      { id: 'j9', kind: 'number', suit: 'green', n: 9 },
    ];
    const next = apply(state, { type: 'jewel', recipe: 'one-five-nine', cardIds: ['j1', 'j5', 'j9'], target: 0 });
    expect(next.outcome).toBe('win');
    expect(next.stars).toContain('one-five-nine');
    expect(recipeWorks('one-five-nine', next.players[0]!.hand)).toBe(false);
  });

  it('accepts a 1, 5, and 9, and rejects a repeated number', () => {
    const one: Card = { id: 'a', kind: 'number', suit: 'red', n: 1 };
    const five: Card = { id: 'b', kind: 'number', suit: 'blue', n: 5 };
    const nine: Card = { id: 'c', kind: 'number', suit: 'green', n: 9 };
    const rare: Card = { id: 'd', kind: 'rare', idNum: 1 };
    expect(recipeWorks('one-five-nine', [one, five, nine])).toBe(true);
    expect(recipeWorks('one-five-nine', [one, five, rare])).toBe(true);
    expect(recipeWorks('one-five-nine', [one, one, nine])).toBe(false);
    expect(recipeWorks('pair', [five, rare])).toBe(true);
    expect(recipeWorks('same-color', [one, { id: 'e', kind: 'number', suit: 'red-green', n: 4 }, rare])).toBe(true);
  });

  it('plays a full AI sitting to a result', () => {
    let state = createGame({
      seed: 11,
      players: [
        { name: 'A', ai: true },
        { name: 'B', ai: true },
        { name: 'C', ai: true },
      ],
    });
    for (let step = 0; step < 800 && !state.outcome; step += 1) state = takeAiTurn(state);
    expect(state.outcome === 'win' || state.outcome === 'loss').toBe(true);
  });

  it('enforces official extra Field Card presets (Valley, Riverbank, Desert, Forest, Labyrinth)', () => {
    const valleys = createGame({
      preset: 'valleys',
      ordered: true,
      seed: 4,
      players: seats(['A', 'B']),
    });
    expect(valleys.rows.top.rule).toBe('valley');
    expect(valleys.rows.mid.rule).toBe('riverbank');
    expect(canPlace(valleys, { id: 'e2', kind: 'number', suit: 'red', n: 2 }, 'top')).toBe(true);
    expect(canPlace(valleys, { id: 'o3', kind: 'number', suit: 'red', n: 3 }, 'top')).toBe(false);
    expect(canPlace(valleys, { id: 'o3', kind: 'number', suit: 'red', n: 3 }, 'mid')).toBe(true);
    expect(canPlace(valleys, { id: 'e2', kind: 'number', suit: 'red', n: 2 }, 'mid')).toBe(false);

    const wilds = createGame({
      preset: 'wilds',
      ordered: true,
      seed: 5,
      players: seats(['A', 'B']),
    });
    expect(wilds.rows.top.rule).toBe('desert');
    expect(wilds.rows.mid.rule).toBe('forest');
    const put = (suit: 'red' | 'blue', n: number) => ({ kind: 'card' as const, card: { id: `p${n}`, kind: 'number' as const, suit, n }, left: suit, right: suit, wild: false });
    wilds.rows.top.cards = [put('red', 5)];
    wilds.rows.mid.cards = [put('red', 5)];
    const blue = (n: number): Card => ({ id: `b${n}`, kind: 'number', suit: 'blue', n });
    // Desert: exactly one away. Forest: never one away.
    expect([3, 4, 5, 6, 7].filter((n) => canPlace(wilds, blue(n), 'top'))).toEqual([4, 6]);
    expect([3, 4, 5, 6, 7].filter((n) => canPlace(wilds, blue(n), 'mid'))).toEqual([3, 7]);

    const lab = createGame({
      preset: 'labyrinth',
      ordered: true,
      seed: 6,
      players: seats(['A', 'B']),
    });
    expect(lab.rows.bot.rule).toBe('labyrinth');
    lab.rows.bot.cards = [put('red', 4), put('blue', 7)];
    expect([4, 6, 7].filter((n) => canPlace(lab, { id: `l${n}`, kind: 'number', suit: 'red', n }, 'bot'))).toEqual([7]);
  });

  it('enforces contiguous wild bridging on Mountain and Cave rows ([3, Rare] rejects 2/4 and accepts 5)', () => {
    const state = fresh();
    // top row is 'mountain' (strictly ascending), mid row is 'cave' (strictly descending)
    const three: Card = { id: 'm3', kind: 'number', suit: 'red', n: 3 };
    const rare: Card = { id: 'r1', kind: 'rare', idNum: 1 };
    state.rows.top.cards = [
      { kind: 'card', card: three, left: 'red', right: 'red', wild: false },
      { kind: 'card', card: rare, left: null, right: null, wild: true },
    ];

    // On Mountain [3, Rare], Rare must be at least 4, so next card must be >= 5!
    expect(canPlace(state, { id: 'm2', kind: 'number', suit: 'blue', n: 2 }, 'top')).toBe(false);
    expect(canPlace(state, { id: 'm4', kind: 'number', suit: 'blue', n: 4 }, 'top')).toBe(false);
    expect(canPlace(state, { id: 'm5', kind: 'number', suit: 'blue', n: 5 }, 'top')).toBe(true);

    // On Cave [7, Rare], Rare must be at most 6, so next card must be <= 5!
    const seven: Card = { id: 'c7', kind: 'number', suit: 'green', n: 7 };
    state.rows.mid.cards = [
      { kind: 'card', card: seven, left: 'green', right: 'green', wild: false },
      { kind: 'card', card: rare, left: null, right: null, wild: true },
    ];
    expect(canPlace(state, { id: 'c8', kind: 'number', suit: 'blue', n: 8 }, 'mid')).toBe(false);
    expect(canPlace(state, { id: 'c6', kind: 'number', suit: 'blue', n: 6 }, 'mid')).toBe(false);
    expect(canPlace(state, { id: 'c5', kind: 'number', suit: 'blue', n: 5 }, 'mid')).toBe(true);
  });

  it('prevents AI from crafting a fatal non-winning Jewel that leaves it with 0 hand and 0 deck', () => {
    const state = fresh();
    state.players[0].ai = true;
    state.players[0].deck = [];
    // Two matching cards that COULD craft an 'any2' Jewel (leaving 0 cards!) OR play 1 card legally onto Mountain
    state.players[0].hand = [
      { id: 'c1', kind: 'number', suit: 'red', n: 3 },
      { id: 'c2', kind: 'number', suit: 'blue', n: 7 },
    ];
    state.revival.push({ eternal: 'medusa', jewel: false });
    state.recipes = ['any2'];
    state.active = 0;

    const after = takeAiTurn(state);
    // AI must NOT empty its hand+deck by spending both cards on a Jewel
    expect(after.players[0].hand.length + after.players[0].deck.length).toBeGreaterThan(0);
    expect(after.outcome).toBeNull();
  });
});
