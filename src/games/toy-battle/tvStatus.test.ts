import { describe, expect, it } from 'vitest';
import { applyBaseChoice, describeBaseChoice, pendingBaseIds } from './baseChoices';
import { createToyBattleGame, setStandIn } from './toyBattleEngine';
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
    expect(tvPrompt(state).title).toBe('Ana can take back a lost troop');
    expect(seatStatus(state, 0)).toBe('Choosing on their phone');
  });

  it('says when the computer plays', () => {
    const state = game();
    state.pending = { type: 'capn_extra_deploy', playerIndex: 0 };
    state.players[0].isAi = true;
    expect(seatStatus(state, 0)).toBe('Taking a turn');
    expect(seatStatus(setStandIn(game(), 'p_2', true), 1)).toBe('Away. The computer plays for them.');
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
    expect(lines).toEqual(['Covers Ben’s Kwak', 'You draw 2 troops']);
  });

  it('counts the medals a base would win', () => {
    const state = withRacks(game(), 'roxy');
    for (const id of ['b7', 'b12', 'b14']) state.baseStacks[id] = [{ id, kind: 'roxy', ownerIndex: 0 }];
    expect(describeBaseChoice(state, state.players[0].rack[0].id, 'b10').lines).toContain('You win 1 medal');
    state.players[0].medals = 6;
    expect(describeBaseChoice(state, state.players[0].rack[0].id, 'b10').lines[0]).toBe('You win 1 medal and the match!');
  });

  it('says how the match ends once the other player has no troops left', () => {
    const state = withRacks(game(), 'roxy');
    const tile = state.players[0].rack[0].id;
    state.players[0].medals = 3;
    state.players[1] = { ...state.players[1], rack: [], reserve: [], medals: 4 };
    expect(describeBaseChoice(state, tile, 'b14').lines).toContain('Ends the match: you lose 3 to 4');
    expect(tvPrompt(state).text).toBe('Placing a troop, or drawing 2 from the bag. Ben has no troops left, so this is the last turn.');
    state.players[1].medals = 3;
    expect(describeBaseChoice(state, tile, 'b14').lines).toContain('Ends the match 3 to 3, and you win the tie');
  });

  it('does not tell that a hand nobody sees cannot move', () => {
    const state = withRacks(game(), 'roxy');
    const tile = state.players[0].rack[0].id;
    state.players[0].medals = 5;
    // Both ways out of the headquarters of Ben are taken by Roxy, and he has only a Skully left.
    for (const id of ['b1', 'b2']) state.baseStacks[id] = [{ id, kind: 'roxy', ownerIndex: 0 }];
    state.players[1] = { ...state.players[1], rack: [{ id: 'last', kind: 'skully', ownerIndex: 1 }], reserve: [] };
    const { lines } = describeBaseChoice(state, tile, 'b14');
    expect(applyBaseChoice(state, tile, 'b14').winnerIndex).toBe(0);
    expect(lines.join()).not.toMatch(/match/);
  });

  it('says what a choice means for the own headquarters', () => {
    const state = withRacks(game(), 'roxy');
    for (const id of ['b1', 'b3', 'b7', 'b12', 'b14']) state.baseStacks[id] = [{ id, kind: 'skully', ownerIndex: 1 }];
    const tile = state.players[0].rack[0].id;
    expect(describeBaseChoice(state, tile, 'b14').lines).toContain('Keeps Ben out of your headquarters');
    expect(describeBaseChoice(state, tile, 'b15').lines).toContain('Ben can still walk into your headquarters!');
  });

  it('asks a question that fits the choice', () => {
    const state = withRacks(game(), 'roxy');
    state.baseStacks.b14 = [{ id: 'mine', kind: 'capn', ownerIndex: 0 }];
    state.baseStacks.b12 = [{ id: 'theirs', kind: 'star', ownerIndex: 1 }];
    const ask = (pending: ToyBattleState['pending'], base: string) => describeBaseChoice({ ...state, pending }, null, base).question;
    expect(ask({ type: 'castle_retreat', playerIndex: 0, sourceBaseId: 'b10', validTargetBaseIds: ['b14'] }, 'b14')).toBe('Take Cap’n back into your hand?');
    expect(ask({ type: 'jumbo_discard', playerIndex: 0, sourceBaseId: 'b14', validTargetBaseIds: ['b12'] }, 'b12')).toBe('Knock out Star?');
    expect(ask({ type: 'volcano_erupt_pick_enemy', playerIndex: 0, sourceBaseId: 'b14', validEnemyBaseIds: ['b12'] }, 'b12')).toBe('Push Star away?');
    expect(ask({ type: 'volcano_erupt_pick_dest', playerIndex: 0, sourceBaseId: 'b14', enemyBaseId: 'b12', validDestBaseIds: ['b8'] }, 'b8')).toBe('Push Star here?');
    expect(describeBaseChoice(state, state.players[0].rack[0].id, 'b15').question).toBe('Put Roxy here?');
  });

  it('lists places only for effects that need one', () => {
    expect(pendingBaseIds(null)).toEqual([]);
    expect(pendingBaseIds({ type: 'cemetery_revive', playerIndex: 0, sourceBaseId: 'b5' })).toEqual([]);
    expect(pendingBaseIds({ type: 'jumbo_discard', playerIndex: 0, sourceBaseId: 'b5', validTargetBaseIds: ['b3'] })).toEqual(['b3']);
  });
});
