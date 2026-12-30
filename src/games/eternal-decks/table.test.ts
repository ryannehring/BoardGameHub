import { describe, expect, it } from 'vitest';
import { modeText } from './data';
import { abilityIdle, apply, createGame, foreseeLoss, legalActions, takeAiTurn } from './engine';
import type { Card, EternalState, LogLine } from './types';

const num = (id: string, suit: 'red' | 'blue' | 'green' | 'yellow', n: number): Card => ({ id, kind: 'number', suit, n });
const game = (names = ['Rose', 'Max', 'Ida'], more: Partial<Parameters<typeof createGame>[0]> = {}): EternalState =>
  createGame({ ordered: true, seed: 1, players: names.map((name) => ({ name, ai: false })), ...more });
const newest = (state: EternalState) => state.log[0] as LogLine;
const river = (count: number): Card[] => Array.from({ length: count }, (_, i) => ({ id: `r${i}`, kind: 'rare', idNum: i }));

describe('Who plays a seat', () => {
  it('lets the computer play for somebody who is away, also in the middle of a choice', () => {
    let state = game();
    state.pending = { kind: 'revive', row: 'top', options: [...state.sleeping.top] };
    state = apply(state, { type: 'stand-in', seat: 0, on: true });
    expect(state.players[0]).toMatchObject({ ai: true, standIn: true, name: 'Rose' });
    expect(newest(state).text).toBe('Rose is away. The computer plays on.');
    expect([state.active, state.pending?.kind]).toEqual([0, 'revive']);
    state = takeAiTurn(state);
    expect(state.revival).toHaveLength(1);
    // What the computer did in between is told to Rose as something she did not do.
    expect((state.log as LogLine[]).some((line) => line.seat === 0 && line.standIn && line.you!.startsWith('The computer'))).toBe(true);
    state = apply(state, { type: 'stand-in', seat: 0, on: false });
    expect(state.players[0]!.ai).toBe(false);
    expect(state.players[0]).not.toHaveProperty('standIn');
  });

  it('lets a late guest sit down for a computer player, with a name of their own', () => {
    let state = game(['Rose', 'Nora', 'Theo']);
    state.players[1]!.ai = true;
    expect(apply(state, { type: 'stand-in', seat: 1, on: false }).players[1]!.ai).toBe(true);
    state = apply(state, { type: 'take-over', seat: 1, name: 'Rose' });
    expect(state.players[1]).toMatchObject({ ai: false, name: 'Rose 2' });
    expect(newest(state).text).toBe('Rose 2 plays for Nora now.');
    expect(apply(state, { type: 'take-over', seat: 0, name: 'Bo' }).players[0]!.name).toBe('Rose');
  });

  it('leaves the three Golems to one person', () => {
    const solo = game(['Rose'], { stage: 'A', solo: true });
    expect(() => apply(solo, { type: 'stand-in', seat: 0, on: true })).toThrow();
    expect(() => apply(solo, { type: 'take-over', seat: 1, name: 'Max' })).toThrow();
  });

  it('names the seat owner when a stand-in computer passes a card', () => {
    let state = game(['Max', 'Rose']);
    state = apply(state, { type: 'stand-in', seat: 0, on: true });
    state = apply(state, { type: 'give', cardId: 's0-red-2', to: 1 });
    expect(newest(state).to).toEqual({ seat: 1, text: 'Max (computer) gave you Red 2 (1 Heart).' });
  });
});

describe('What is told', () => {
  it('names the card, the lane and the player, and says "You" to the player', () => {
    const state = apply(game(), { type: 'field', cardId: 's0-red-1', row: 'top' });
    const line = (state.log as LogLine[]).find((item) => item.seat === 0)!;
    expect(line).toMatchObject({ turn: 0, text: 'Rose plays Red 1 on Mountain.', you: 'You play Red 1 on Mountain.' });
    expect(state.last).toEqual({ seat: 0, at: 'top', ids: ['s0-red-1'] });
    expect(state.turn).toBe(1);
  });

  it('tells only the two players which card was passed', () => {
    const state = apply(game(), { type: 'give', cardId: 's0-red-2', to: 1 });
    expect(newest(state)).toMatchObject({
      text: 'Rose passes a card to Max (1 Heart).',
      you: 'You pass Red 2 to Max (1 Heart).',
      to: { seat: 1, text: 'Rose gave you Red 2 (1 Heart).' },
    });
  });

  it('says what a full River gave and how many Rares are left', () => {
    const state = game();
    state.river = river(4);
    const next = apply(state, { type: 'river', cardId: 's0-red-1' });
    expect(next.events!.at(-1)).toMatchObject({ kind: 'flood', seat: 0, bonus: 'rare', left: 2 });
    expect(next.events!.at(-1)!.cards!.map((card) => card.id)).toEqual(['r0', 'r1', 'r2', 'r3', 's0-red-1']);
    expect(next.outcome).toBeNull();
    // With a choice of bonus cards, the River washes away first.
    state.purplePile = [5];
    const choice = apply(state, { type: 'river', cardId: 's0-red-1' });
    expect(choice.pending).toEqual({ kind: 'river-bonus', options: [5, 'rare'] });
    expect(choice.events!.at(-1)).toMatchObject({ kind: 'flood', bonus: undefined, left: 4 });
  });

  it('knows why a match was lost', () => {
    const empty = game(['Rose', 'Max']);
    empty.players[1]!.hand = [];
    const next = apply(empty, { type: 'river', cardId: 's0-red-1' });
    expect(next.end).toEqual({ kind: 'empty', seat: 1 });
    expect(next.reason).toBe('Max had no card left at the start of their turn.');
    const full = game();
    full.rarePile = 0;
    full.river = river(4);
    const lost = apply(full, { type: 'river', cardId: 's0-red-1' });
    expect(lost.end).toEqual({ kind: 'river' });
    expect(lost.events!.at(-1)).toMatchObject({ kind: 'flood', left: 0 });
  });
});

describe('Warnings', () => {
  it('sees a loss that every player at the table can see', () => {
    const state = game(['Rose', 'Max']);
    state.players[1]!.hand = [];
    expect(foreseeLoss(state, { type: 'river', cardId: 's0-red-1' })).toEqual({ kind: 'empty', seat: 1 });
    expect(foreseeLoss(state, { type: 'give', cardId: 's0-red-1', to: 1 })).toBeNull();
    state.players[1]!.hand = [num('m', 'blue', 1)];
    state.rarePile = 0;
    state.river = river(4);
    expect(foreseeLoss(state, { type: 'river', cardId: 's0-red-1' })).toEqual({ kind: 'river' });
    expect(foreseeLoss(state, { type: 'field', cardId: 's0-red-1', row: 'top' })).toBeNull();
  });

  it('looks past the choices a move opens', () => {
    const state = game(['Rose', 'Max']);
    state.players[1]!.hand = [];
    state.rows.top.cards = [1, 2, 3].map((n) => ({ kind: 'card', card: num(`f${n}`, n % 2 ? 'blue' : 'yellow', n), left: n % 2 ? 'blue' : 'yellow', right: n % 2 ? 'blue' : 'yellow', wild: false }));
    state.players[0]!.hand = [num('last', 'red', 9)];
    const move = { type: 'field', cardId: 'last', row: 'top' } as const;
    expect(apply(state, move).pending?.kind).toBe('revive');
    expect(foreseeLoss(state, move)).toEqual({ kind: 'empty', seat: 1 });
  });

  it('gives no secret away', () => {
    // Max holds only a Skull that fits nowhere: Rose cannot know that.
    const state = game(['Rose', 'Max']);
    state.hearts = 0;
    state.players[1]!.hand = [{ id: 'sk', kind: 'skull', suit: 'red' }];
    for (const row of Object.values(state.rows)) row.closed = true;
    const move = { type: 'river', cardId: 's0-red-1' } as const;
    expect(apply(state, move).end?.kind).toBe('stuck');
    expect(foreseeLoss(state, move)).toBeNull();
  });

  it('says when a power would do nothing', () => {
    const state = game();
    const power = (eternal: 'witch' | 'fairy' | 'medusa' | 'kraken' | 'minotaur' | 'mummy'): Card => ({ id: eternal, kind: 'ability', eternal });
    expect(abilityIdle(state, power('witch'))).toMatch(/No Eternal/);
    expect(abilityIdle(state, power('medusa'))).toMatch(/No Rare/);
    const pro = createGame({ stage: 'A', mode: 'pro', ordered: true, seed: 2, players: [{ name: 'Rose', ai: false }, { name: 'Max', ai: false }] });
    expect(abilityIdle(pro, power('medusa'))).toMatch(/No Rare or purple card/);
    expect(modeText('A', 'beginner')).toMatch(/Normal, Hard and Very hard/);
    expect(abilityIdle(state, power('kraken'))).toMatch(/River/);
    expect(abilityIdle(state, power('minotaur'))).toMatch(/lanes/);
    expect(abilityIdle(state, power('mummy'))).toBeNull();
    state.revival = [{ eternal: 'king', jewel: false }];
    state.river = river(1);
    expect(abilityIdle(state, power('witch'))).toBeNull();
    expect(abilityIdle(state, power('kraken'))).toBeNull();
  });
});

describe('The Witch in Stage F', () => {
  it('still makes a River Jewel when no other Jewel is open', () => {
    const state = createGame({ stage: 'F', ordered: true, seed: 5, players: [{ name: 'Rose', ai: false }, { name: 'Max', ai: false }] });
    state.players[0]!.hand = [{ id: 'w', kind: 'ability', eternal: 'witch' }, num('z', 'red', 9)];
    state.recipes = ['one-five-nine'];
    state.revival = [{ eternal: 'king', jewel: false }];
    const ask = apply(state, { type: 'ability', cardId: 'w' });
    expect(ask.pending?.kind).toBe('witch');
    const answers = legalActions(ask);
    expect(answers.length).toBeGreaterThan(0);
    const done = apply(ask, answers[0]!);
    expect(done.riverRecipes!.length).toBe(state.riverRecipes!.length - 1);
  });
});
