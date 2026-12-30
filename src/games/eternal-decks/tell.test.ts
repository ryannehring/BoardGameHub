import { describe, expect, it } from 'vitest';
import { apply, createGame } from './engine';
import {
  curseLine,
  cursesNow,
  discText,
  emptySeats,
  endText,
  goalCount,
  goalRows,
  lossAheadText,
  newsFor,
  nowText,
  payText,
  reachedText,
  riverText,
  sealText,
  warningsFor,
  waysFor,
} from './tell';
import type { Card, EternalState, LogLine } from './types';

const num = (id: string, suit: 'red' | 'blue' | 'green' | 'yellow', n: number): Card => ({ id, kind: 'number', suit, n });
const makeGame = (names = ['Rose', 'Max', 'Ida'], more: Partial<Parameters<typeof createGame>[0]> = {}): EternalState =>
  createGame({ ordered: true, seed: 1, players: names.map((name) => ({ name, ai: false })), ...more });

describe('nowText', () => {
  it('describes setup, own turn, waiting, watching, and computer turns in plain words', () => {
    const state = makeGame(['Rose', 'Max']);
    state.players[1]!.ai = true;
    expect(nowText({ state, mine: false, setup: true })).toMatch(/Setting up/);
    expect(nowText({ state, mine: true })).toBe('Your turn: play or pass a card.');
    expect(nowText({ state, mine: true, shared: true })).toBe('Rose, your turn: play or pass a card.');
    state.revival = [{ eternal: 'king', jewel: false }];
    state.players[0]!.hand = [num('r1', 'red', 1), num('r2', 'red', 2), num('r3', 'red', 3)];
    expect(nowText({ state, mine: true })).toBe('Your turn: play or pass a card, or make a Jewel.');
    state.revival = [];
    expect(nowText({ state, mine: false })).toBe('Rose is choosing a card.');
    expect(nowText({ state, mine: false, watching: true })).toBe('You are watching. Rose is choosing a card.');

    state.active = 1;
    expect(nowText({ state, mine: false })).toBe('Max (computer) is choosing a card.');
    state.players[1]!.standIn = true;
    expect(nowText({ state, mine: false })).toBe('Max is away. The computer is choosing a card.');
  });

  it('explains picked cards, passing, Jewel steps, and open choices', () => {
    const state = makeGame(['Rose', 'Max']);
    const green2 = num('g2', 'green', 2);
    const dual = { id: 'd5', kind: 'number' as const, suit: 'blue-yellow' as const, n: 5 };
    const medusa = { id: 'm', kind: 'ability' as const, eternal: 'medusa' as const };
    state.players[0]!.hand = [green2, dual, medusa];

    expect(nowText({ state, mine: true, picked: green2 })).toMatch(/Green 2: tap a glowing lane.*River.*Heart/);
    expect(nowText({ state, mine: true, picked: green2, passing: true })).toMatch(/Who gets Green 2\? It costs 1\u00a0Heart, and it is your whole turn\./);
    expect(nowText({ state, mine: true, picked: dual })).toMatch(/which color touches the card on its left/);
    expect(nowText({ state, mine: true, picked: medusa })).toMatch(/Using it is your whole turn\./);

    expect(nowText({ state, mine: true, jewel: { cards: 0, sets: 0, chosen: false } })).toMatch(/What do you pay with/);
    expect(nowText({ state, mine: true, jewel: { cards: 3, sets: 2, chosen: false } })).toMatch(/more than one set/);
    expect(nowText({ state, mine: true, jewel: { cards: 3, sets: 1, chosen: true } })).toMatch(/Which Eternal gets the Jewel/);

    state.revival = [{ eternal: 'kraken', jewel: false }];
    const green8 = num('g8', 'green', 8);
    expect(waysFor(state, green8).lanes).toEqual([]);
    expect(nowText({ state, mine: true, picked: green8 })).toMatch(/Green 8 fits no lane now\..*River/);

    state.pending = { kind: 'revive', row: 'bot', options: ['kraken', 'minotaur', 'mummy'] };
    expect(nowText({ state, mine: true })).toMatch(/Camp is full! Who wakes\? You get its 8 cards, and everybody its curse\./);
    expect(nowText({ state, mine: false })).toMatch(/Rose filled Camp and chooses who wakes\./);

    state.pending = { kind: 'witch' };
    expect(nowText({ state, mine: true })).toMatch(/Witch makes a Jewel without cards/);
  });

  it('tells when no card fits any lane', () => {
    const state = makeGame(['Rose', 'Max']);
    state.players[0]!.hand = [num('g8', 'green', 8)];
    state.revival = [{ eternal: 'kraken', jewel: false }];
    expect(nowText({ state, mine: true })).toMatch(/no card fits a lane\./);
  });
});

describe('newsFor', () => {
  it('collects moves since this player’s last turn, newest first, with "You" and private passes', () => {
    let state = makeGame(['Rose', 'Max', 'Ida']);
    state = apply(state, { type: 'field', cardId: 's0-red-1', row: 'top' });
    state = apply(state, { type: 'give', cardId: 's1-blue-1', to: 0 });
    expect(newsFor(state, 0)[0]).toBe('Max gave you Blue 1 (1 Heart).');
    expect(newsFor(state, 2)[0]).toBe('Max passes a card to Rose (1 Heart).');
    expect(newsFor(state, 1)[0]).toBe('You pass Blue 1 to Rose (1 Heart).');
  });

  it('keeps the ending reason out of the news line while the match is over', () => {
    const state = makeGame(['Rose', 'Max']);
    state.players[1]!.hand = [];
    const lost = apply(state, { type: 'river', cardId: 's0-red-1' });
    expect(newsFor(lost, 0).every((line) => line !== lost.reason)).toBe(true);
    expect((lost.log[0] as LogLine).text).toBe(lost.reason);
  });

  it('omits the setup line, avoids own-turn multi-move counts, and gives watchers one line', () => {
    let state = makeGame(['Max', 'Rose']);
    expect(newsFor(state, 0)).toEqual([]);
    expect(newsFor(state, 1)).toEqual([]);
    expect(newsFor(state, null, null)).toEqual([]);

    state = apply(state, { type: 'disc', slot: 0, at: 'bot' });
    expect(newsFor(state, 0)).toEqual([]);
    expect(newsFor(state, 1)).toEqual(['Max points at Camp.']);
    expect(newsFor(state, null, null)).toEqual(['Max points at Camp.']);

    state = apply(state, { type: 'field', cardId: 's0-red-1', row: 'top' });
    expect(newsFor(state, 0)).toEqual(['You play Red 1 on Mountain.']);
    expect(newsFor(state, 1)).toEqual(['Max plays Red 1 on Mountain.', 'Max points at Camp.']);
    expect(newsFor(state, null, 1)).toEqual(['Max plays Red 1 on Mountain.', 'Max points at Camp.']);
    expect(newsFor(state, null, null)).toEqual(['Max plays Red 1 on Mountain.']);
  });
});

describe('warnings and foreseeable losses', () => {
  it('warns about empty hands and low card counts without leaking on your own turn', () => {
    const state = makeGame(['Rose', 'Max', 'Ida']);
    state.players[1]!.hand = [];
    expect(emptySeats(state)).toEqual([1]);
    expect(warningsFor(state, 0, true)[0]).toEqual({
      tone: 'danger',
      text: 'Max has no card left and plays next. Pass Max a card now (1\u00a0Heart), or everybody loses.',
    });
    expect(warningsFor(state, 1, false)[0]!.text).toMatch(/You have no card left\./);

    state.hearts = 0;
    expect(warningsFor(state, 0, true)[0]!.text).toMatch(/without a Heart nobody can pass one/);

    state.hearts = 3;
    state.players[1]!.hand = [num('m1', 'blue', 1)];
    state.players[1]!.deck = [];
    expect(warningsFor(state, 0, true)[0]).toEqual({ tone: 'quiet', text: 'Max has 1 card left. Nobody may run out!' });
    expect(warningsFor(state, 1, false)[0]).toEqual({ tone: 'quiet', text: 'Your last card! A full lane brings 8.' });
  });

  it('explains foreseeable losses and River math in plain words', () => {
    const state = makeGame(['Rose', 'Max']);
    expect(lossAheadText(state, { kind: 'empty', seat: 1 })).toMatch(/Max has no card left and plays next.*Pass Max a card instead/);
    expect(lossAheadText(state, { kind: 'river' })).toMatch(/no Rare is left/);

    state.river = [num('r1', 'red', 1), num('r2', 'blue', 2)];
    expect(payText(state, 3)).toMatchObject({ tone: 'quiet', text: expect.stringMatching(/2 \+ 3 = 5.*using up 1 of 3 Rares left/) });
    state.rarePile = 0;
    expect(payText(state, 3)).toMatchObject({ tone: 'danger', text: expect.stringMatching(/everybody loses/) });
    expect(riverText(state)).toMatch(/No Rare is left/);
  });
});

describe('curses, goals, discs, and end text', () => {
  it('lists working curses first and names what a Jewel frees', () => {
    const state = makeGame(['Rose', 'Max']);
    expect(curseLine(state)).toBe('No curses yet. A full lane wakes an Eternal.');
    state.revival = [{ eternal: 'kraken', jewel: false }, { eternal: 'king', jewel: true }];
    expect(cursesNow(state)).toEqual(['No green']);
    expect(curseLine(state)).toBe('Curses now: no green');
    expect(sealText('kraken')).toBe('Green is free again');
    expect(sealText('fairy')).toBe('9s are free again');
  });

  it('reports goal progress, discs, and plain end summaries', () => {
    const state = makeGame(['Rose', 'Max']);
    expect(goalCount(state)).toEqual({ what: 'Stars', now: 0, text: '0 of 4 Stars' });
    state.stars = ['bottom-lap'];
    expect(goalCount(state, 1)).toEqual({ what: 'Stars', now: 0, text: '0 of 4 Stars' });
    expect(goalRows(state).find((row) => row.id === 'bottom-lap')).toMatchObject({ done: true, progress: 'lit' });

    expect(discText(state, 'top', 'Max')).toBe('Max: something good for Mountain');
    expect(discText(state, 'river', 'You')).toBe('You: something for the River');

    state.outcome = 'loss';
    state.end = { kind: 'empty', seat: 1 };
    state.reason = 'Max had no card left at the start of their turn.';
    expect(endText(state, 1).why).toBe('You had no card left at the start of your turn.');
    expect(endText(state, 0).why).toBe('Max had no card left at the start of their turn.');
    expect(reachedText(state)).toBe('You had 1 of 4 Stars.');

    state.outcome = 'win';
    state.end = { kind: 'stars' };
    expect(endText(state, 0)).toEqual({ title: 'You did it together!', why: 'Four Stars are lit.', tip: null });
  });
});
