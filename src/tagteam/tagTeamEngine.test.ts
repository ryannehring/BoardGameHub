import { describe, expect, it } from 'vitest';
import {
  commitBuildChoice,
  createTagTeamGame,
  enterBuildPhase,
  isFightRoundFinished,
  resolveNextClash,
} from './tagTeamEngine';

function makeRng(seed = 7): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('Tag Team Board Game Engine', () => {
  it('initializes 2-fighter teams with 2-card Fight Decks and 18-card Build Decks', () => {
    const state = createTagTeamGame(
      {
        players: [
          { name: 'Ryan', fighterIds: ['joan', 'bodvar'] },
          { name: 'Friend', fighterIds: ['wong', 'chingshih'] },
        ],
      },
      makeRng(1)
    );

    expect(state.round).toBe(1);
    expect(state.phase).toBe('fight');
    expect(state.players[0].fightDeck).toHaveLength(2);
    expect(state.players[0].buildDeck).toHaveLength(18);
    expect(state.players[1].fightDeck).toHaveLength(2);
    expect(state.players[1].buildDeck).toHaveLength(18);
    expect(state.players[0].fighters[0].hp).toBe(12); // Joan
    expect(state.players[0].fighters[1].power).toBe(3); // Bodvar
  });

  it('resolves simultaneous clash with Block + Counter vs Attack accurately', () => {
    let state = createTagTeamGame(
      {
        players: [
          { name: 'P1', fighterIds: ['joan', 'bodvar'] },
          { name: 'P2', fighterIds: ['wong', 'chingshih'] },
        ],
      },
      makeRng(2)
    );

    // Turn 1: Joan (Banner of Courage: Attack Power 2) vs Wong (Tiger-Crane Stance: Block + Counter 2 Direct Dmg vs Attack!)
    state = resolveNextClash(state);
    // Wong blocked Joan's attack -> Wong still full HP (11), Joan took 2 Counter Direct Damage -> 10 HP!
    expect(state.players[1].fighters[0].hp).toBe(11);
    expect(state.players[0].fighters[0].hp).toBe(10);
    expect(state.fightTurnIndex).toBe(1);

    // Turn 2: Bodvar (Axe Cleave: Attack Power 3) vs Ching-Shih (Cutlass & Pistol: Attack Power 2 + 1 Direct Dmg)
    state = resolveNextClash(state);
    expect(state.players[1].fighters[1].hp).toBe(11 - 3); // Ching-Shih took 3
    expect(state.players[0].fighters[1].hp).toBe(13 - 3); // Bodvar took 2 Atk + 1 Direct = 3
    expect(isFightRoundFinished(state)).toBe(true);
  });

  it('executes Build! step inserting cards at exact slots without reordering and advances to Round 2', () => {
    let state = createTagTeamGame(
      {
        players: [
          { name: 'P1', fighterIds: ['joan', 'bodvar'] },
          { name: 'Bot', fighterIds: ['golem', 'milady'], isAi: true },
        ],
      },
      makeRng(3)
    );

    state = resolveNextClash(state);
    state = resolveNextClash(state);
    state = enterBuildPhase(state);

    expect(state.phase).toBe('build');
    expect(state.players[0].buildOptions).toHaveLength(3);
    // AI opponent automatically locked its secret Build choice!
    expect(state.players[1].buildLocked).toBe(true);
    expect(state.players[1].fightDeck).toHaveLength(3);

    const origFirst = state.players[0].fightDeck[0].cardId;
    const origSecond = state.players[0].fightDeck[1].cardId;
    const pickedCard = state.players[0].buildOptions[0];

    // Insert pickedCard BETWEEN origFirst and origSecond (index 1)
    state = commitBuildChoice(state, 0, pickedCard, 1);

    expect(state.phase).toBe('fight');
    expect(state.round).toBe(2);
    expect(state.players[0].fightDeck.map((s) => s.cardId)).toEqual([
      origFirst,
      pickedCard,
      origSecond,
    ]);
    // 18 - 3 drawn + 2 returned to bottom = 17 remaining in buildDeck
    expect(state.players[0].buildDeck).toHaveLength(17);
  });

  it('detects KO victory when a fighter drops to 0 HP', () => {
    let state = createTagTeamGame(
      {
        players: [
          { name: 'P1', fighterIds: ['bodvar', 'mephisto'] },
          { name: 'P2', fighterIds: ['milady', 'shango'] },
        ],
      },
      makeRng(4)
    );

    // Lower Milady to 2 HP so Bodvar's 3-Power Axe Cleave KOs her on Turn 1
    state.players[1].fighters[0].hp = 2;
    state = resolveNextClash(state);
    expect(state.phase).toBe('game_over');
    expect(state.winnerIndex).toBe(0);
    expect(state.winReason).toContain('KNOCKOUT');
  });
});
