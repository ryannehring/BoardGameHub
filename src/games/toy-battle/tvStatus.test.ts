import { describe, expect, it } from 'vitest';
import { describeBaseChoice, pendingBaseIds } from './baseChoices';
import { createToyBattleGame } from './toyBattleEngine';
import { seatStatus, tvPrompt } from './tvStatus';
import type { ToyBattleState, TroopKind } from './types';

const game = (): ToyBattleState =>
  createToyBattleGame({
    terrainId: 'castle',
    players: [{ name: 'Ana' }, { name: 'Ben' }],
    startingPlayerIndex: 0,
    seed: 7,
  });

const withRacks = (state: ToyBattleState, kind: TroopKind): ToyBattleState => {
  const next = structuredClone(state);
  next.players.forEach((p) => p.rack.forEach((t) => { t.kind = kind; }));
  return next;
};

describe('TV status', () => {
  it('says whose turn it is', () => {
    const state = game();
    expect(tvPrompt(state)).toMatchObject({ title: 'Ana’s turn', playerIndex: 0 });
    expect(seatStatus(state, 0)).toBe('Taking a turn');
    expect(seatStatus(state, 1)).toBe('Waiting');
  });

  it('points at the player whose phone has the choice', () => {
    const state = game();
    state.pending = { type: 'cemetery_revive', playerIndex: 0, sourceBaseId: 'b5' };
    expect(tvPrompt(state).title).toBe('Ana can revive a troop');
    expect(seatStatus(state, 0)).toBe('Choosing on their phone');
  });

  it('does not change with what is hidden in the racks', () => {
    const pendings: ToyBattleState['pending'][] = [
      null,
      { type: 'capn_extra_deploy', playerIndex: 0 },
      { type: 'castle_retreat', playerIndex: 0, sourceBaseId: 'b5', validTargetBaseIds: ['b3'] },
    ];
    for (const pending of pendings) {
      const state = { ...game(), pending };
      const texts = (['roxy', 'skully', 'kwak'] as const).map((kind) => {
        const shown = withRacks(state, kind);
        return JSON.stringify([tvPrompt(shown), seatStatus(shown, 0), seatStatus(shown, 1)]);
      });
      expect(new Set(texts).size).toBe(1);
    }
  });
});

describe('phone confirm step', () => {
  it('says what a troop does on a base without naming drawn troops', () => {
    const state = withRacks(game(), 'skully');
    state.players[0].reserve.forEach((t) => { t.kind = 'roxy'; });
    state.baseStacks.b14 = [{ id: 'x', kind: 'kwak', ownerIndex: 1 }];
    const { action, lines } = describeBaseChoice(state, state.players[0].rack[0].id, 'b14');
    expect(action).toBe('Place Skully (1)');
    expect(lines).toEqual(['Covers enemy Kwak (★)', 'Draws 2 troops']);
  });

  it('counts the medals a base would win', () => {
    const state = withRacks(game(), 'roxy');
    for (const id of ['b7', 'b12', 'b14']) state.baseStacks[id] = [{ id, kind: 'roxy', ownerIndex: 0 }];
    expect(describeBaseChoice(state, state.players[0].rack[0].id, 'b10').lines).toContain('You win 1 medal');
  });

  it('lists places only for effects that need one', () => {
    expect(pendingBaseIds(null)).toEqual([]);
    expect(pendingBaseIds({ type: 'cemetery_revive', playerIndex: 0, sourceBaseId: 'b5' })).toEqual([]);
    expect(pendingBaseIds({ type: 'jumbo_discard', playerIndex: 0, sourceBaseId: 'b5', validTargetBaseIds: ['b3'] })).toEqual(['b3']);
  });
});
