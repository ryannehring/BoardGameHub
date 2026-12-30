import { describe, expect, it } from 'vitest';
import { scenesFrom, untilTold } from './scenes';
import { createToyBattleGame, deployTroop, drawTwoTroops, rivalOf, takeAiTurn } from './toyBattleEngine';
import type { ToyBattleState, TroopKind } from './types';

const match = (hand: TroopKind[], board: [0 | 1, TroopKind, string][] = []): ToyBattleState => {
  const state = createToyBattleGame({ terrainId: 'castle', players: [{ name: 'Ana' }, { name: 'Ben' }], startingPlayerIndex: 0, seed: 9 });
  state.players[0].rack = hand.map((kind, i) => ({ id: `a${i}`, kind, ownerIndex: 0 }));
  for (const [ownerIndex, kind, base] of board) state.baseStacks[base].push({ id: `${ownerIndex}${kind}-${base}`, kind, ownerIndex });
  return state;
};

describe('scenes of a move', () => {
  it('shows a covered troop together with the medals it opens, then the troop that was shot', () => {
    const state = deployTroop(match(['xb42'], [[0, 'star', 'b14'], [0, 'star', 'b12'], [0, 'star', 'b7'], [1, 'hook', 'b10']]), 'a0', 'b10');
    expect(scenesFrom(state.events!)).toMatchObject([
      { kind: 'clash', id: 2, medals: 1, covered: { kind: 'hook' } },
      { kind: 'shot', id: 3, by: 0 },
    ]);
  });

  it('has no scene for a troop on an empty base, for a draw, or for covering an own troop', () => {
    const placed = deployTroop(match(['roxy'], [[0, 'star', 'b14']]), 'a0', 'b14');
    expect(scenesFrom(drawTwoTroops(placed).events!)).toEqual([]);
  });

  it('plays the last medals as their own scene, and the headquarters', () => {
    const medals = match(['roxy'], [[0, 'star', 'b14'], [0, 'star', 'b12'], [0, 'star', 'b7']]);
    medals.players[0].medals = 6;
    const won = deployTroop(medals, 'a0', 'b10');
    expect(won.winnerIndex).toBe(0);
    expect(scenesFrom(won.events!)).toMatchObject([{ kind: 'medals', owner: 0, medals: 1, id: won.events!.at(-1)!.id }]);

    const line = ['b14', 'b12', 'b7', 'b3', 'b1'].map((id): [0, TroopKind, string] => [0, 'star', id]);
    expect(scenesFrom(deployTroop(match(['skully'], line), 'a0', 'hq_r').events!)).toMatchObject([{ kind: 'hq', tile: { kind: 'skully' } }]);
  });
});

describe('what a screen shows before the scene', () => {
  it('keeps medals, a lost troop and the winner back, but not the new troop', () => {
    const start = match(['xb42'], [[0, 'star', 'b14'], [0, 'star', 'b12'], [0, 'star', 'b7'], [1, 'hook', 'b10']]);
    const state = deployTroop(start, 'a0', 'b10');
    const shown = untilTold(state, 0);
    expect(shown.players[0].medals).toBe(0);
    expect(shown.claimedRegions).toEqual({});
    expect(shown.players[1].rack).toEqual(start.players[1].rack);
    expect(shown.players[1].discard).toHaveLength(0);
    expect(shown.events).toEqual([]);
    expect(shown.currentPlayerIndex).toBe(0);
    expect(shown.baseStacks.b10).toHaveLength(2);
    // The medals are told, the shot is still to come.
    expect(untilTold(state, 2).players[0].medals).toBe(1);
    expect(untilTold(state, 2).players[1].discard).toHaveLength(0);
    expect(untilTold(state, 3)).toBe(state);
  });

  it('is the state before the move in everything that a scene tells, over whole matches', () => {
    for (let seed = 1; seed < 8; seed++) {
      let state = createToyBattleGame({ terrainId: 'croisette', players: [{ name: 'A', isAi: true }, { name: 'B', isAi: true }], seed });
      while (state.winnerIndex === null) {
        const next = takeAiTurn(state);
        const shown = untilTold(next, state.events!.at(-1)?.id ?? 0);
        expect(shown.winnerIndex).toBeNull();
        expect(shown.players.map((p) => p.medals)).toEqual(state.players.map((p) => p.medals));
        expect(shown.claimedRegions).toEqual(state.claimedRegions);
        const other = rivalOf(state.currentPlayerIndex);
        expect(shown.players[other].rack).toEqual(state.players[other].rack);
        state = next;
      }
    }
  });
});
