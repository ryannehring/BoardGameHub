import { describe, expect, it } from 'vitest';
import { cardDef } from './data/cards';
import { createArnakGame } from './engine/arnakEngine';
import { seatStatus, tvPrompt } from './tvStatus';
import type { ArnakState, Pending } from './types';

const game = (): ArnakState =>
  createArnakGame({
    players: [
      { name: 'Ana', color: 'red', isAi: false },
      { name: 'Ben', color: 'blue', isAi: false },
    ],
    seed: 7,
  });

describe('TV status', () => {
  it('names whose turn it is and who waits', () => {
    const state = game();
    state.turn.player = 1;
    expect(tvPrompt(state)).toMatchObject({ title: 'Ben’s turn', player: 1 });
    expect(seatStatus(state, 0)).toBe('Waiting');
    expect(seatStatus(state, 1)).toBe('Choosing an action');
    state.turn.mainDone = true;
    expect(seatStatus(state, 1)).toBe('Finishing the turn');
    state.players[0].passed = true;
    expect(seatStatus(state, 0)).toBe('Passed this round');
  });

  it('points to a phone only when a person plays', () => {
    const state = game();
    expect(tvPrompt(state).text).toContain('on the phone');
    state.players[state.turn.player].isAi = true;
    expect(tvPrompt(state).text).toBe('The computer is choosing an action.');
    state.turn.mainDone = true;
    expect(tvPrompt(state).text).toBe('The computer is finishing the turn.');
  });

  it('says what kind of choice is open', () => {
    const state = game();
    state.pending = { type: 'relocate', levels: [0, 1] };
    expect(tvPrompt(state).text).toBe('Moving an archaeologist.');
    state.pending = { type: 'selectCard', prompt: '', purpose: 'exile', from: ['hand'], optional: true };
    expect(tvPrompt(state).text).toBe('Choosing a card to exile.');
    expect(seatStatus(state, state.turn.player)).toBe('Making a choice');
  });

  it('never shows cards from a hand, a deck or a private draw', () => {
    const state = game();
    const me = state.players[state.turn.player];
    const top = state.board.itemDeck[0];
    const secret = [...me.hand, ...me.deck].map((c) => cardDef(c.id).name).concat(cardDef(top).name);
    const choices: Pending[] = [
      { type: 'selectCard', prompt: `Keep ${secret[0]}`, purpose: 'keep', from: ['drawn'], optional: false, drawn: me.deck },
      { type: 'option', prompt: `Play ${secret[0]}`, options: secret.map((label) => ({ label, effects: [] })), pick: 1, skippable: false },
      { type: 'buy', kind: 'item', discount: 1, topCard: top, free: false },
      { type: 'artifactEffect', card: me.hand[0] },
    ];
    for (const pending of choices) {
      state.pending = pending;
      const shown = [tvPrompt(state).title, tvPrompt(state).text, ...state.players.map((_, i) => seatStatus(state, i))].join(' ');
      for (const name of secret) expect(shown).not.toContain(name);
    }
  });

  it('leaves the winner to the final count', () => {
    const state = game();
    state.gameOver = true;
    state.winners = [0];
    const shown = [tvPrompt(state).title, tvPrompt(state).text, seatStatus(state, 0), seatStatus(state, 1)].join(' ');
    expect(shown).not.toMatch(/Ana|Ben|win/i);
    expect(seatStatus(state, 0)).toBe(seatStatus(state, 1));
  });
});
