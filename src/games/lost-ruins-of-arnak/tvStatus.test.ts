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
    expect(tvPrompt(state)).toMatchObject({ title: "Ben's turn", player: 1 });
    expect(seatStatus(state, 0)).toBe('Waiting');
    expect(seatStatus(state, 1)).toBe('Choosing an action');
    state.turn.mainDone = true;
    expect(seatStatus(state, 1)).toBe('Free actions left');
    state.players[0].passed = true;
    expect(seatStatus(state, 0)).toBe('Passed this round');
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

  it('names the winner at the end', () => {
    const state = game();
    state.gameOver = true;
    state.winners = [0];
    expect(tvPrompt(state).title).toBe('Ana wins');
    expect(seatStatus(state, 0)).toBe('Winner');
    state.winners = [0, 1];
    expect(tvPrompt(state)).toMatchObject({ title: 'Tie: Ana and Ben', player: null });
  });
});
