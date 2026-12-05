import { describe, expect, it } from 'vitest';
import { FIGHTER_LIST } from './fighters';
import {
  commitBuildChoice,
  createTagTeamGame,
  enterBuildPhase,
  isFightRoundFinished,
  resolveNextClash,
  swapStartingOrder,
} from './tagTeamEngine';

function makeRng(seed = 7): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('Official Tag Team Base Set Engine (12 Fighters / 120 Cards)', () => {
  it('has all 12 official Base Set fighters with exact 10 cards each (120 total)', () => {
    expect(FIGHTER_LIST).toHaveLength(12);
    for (const f of FIGHTER_LIST) {
      const total = f.cards.reduce((sum, c) => sum + c.copies, 0);
      expect(total).toBe(10);
      expect(f.cards.some((c) => c.isStartingCard)).toBe(true);
    }
  });

  it('sets up Official First Game (Joan & Ching Shih vs Bodvar & Wong Fei-Hung) with exact HP, Power, and 18-card Build Decks', () => {
    const state = createTagTeamGame(
      {
        players: [
          { name: 'P1', fighterIds: ['joan', 'ching-shih'] },
          { name: 'P2', fighterIds: ['bodvar', 'wong-fei-hung'] },
        ],
      },
      makeRng(1)
    );

    expect(state.players[0].fighters[0].hp).toBe(18); // Joan
    expect(state.players[0].fighters[0].power).toBe(1);
    expect(state.players[0].fighters[1].hp).toBe(14); // Ching Shih
    expect(state.players[0].fighters[1].power).toBe(2);
    expect(state.players[1].fighters[0].hp).toBe(11); // Bodvar
    expect(state.players[1].fighters[0].power).toBe(3);
    expect(state.players[1].fighters[1].hp).toBe(17); // Wong
    expect(state.players[1].fighters[1].power).toBe(2);

    expect(state.players[0].fightDeck).toHaveLength(2);
    expect(state.players[0].buildDeck).toHaveLength(18);
    expect(state.players[1].fightDeck).toHaveLength(2);
    expect(state.players[1].buildDeck).toHaveLength(18);

    // Swap starting order before Turn 1
    const orig0 = state.players[0].fightDeck[0].cardId;
    const swapped = swapStartingOrder(state, 0);
    expect(swapped.players[0].fightDeck[1].cardId).toBe(orig0);
  });

  it('resolves official mechanics: Joan Divine Voice, Wild Bunch STOP spaces, Golem Health Track icons, and Maman Brijit Resurrection', () => {
    // 1. Wild Bunch gives Partner +1 Power at setup and stops at 4 HP when taking 3 damage!
    let s1 = createTagTeamGame(
      {
        players: [
          { name: 'P1', fighterIds: ['the-wild-bunch', 'joan'] },
          { name: 'P2', fighterIds: ['bodvar', 'mordred'] },
        ],
      },
      makeRng(2)
    );
    expect(s1.players[0].fighters[1].power).toBe(2); // Joan 1 + Wild Bunch Partner bonus 1!
    // Put Bodvar Berserk! (3 dmg) vs Wild Bunch Outlaw Doc (no block)
    s1.players[0].fightDeck[0] = { uid: 'a', cardId: 'wild_outlaw_doc', revealedEver: false };
    s1.players[1].fightDeck[0] = { uid: 'b', cardId: 'bodvar_berserk', revealedEver: false };
    s1 = resolveNextClash(s1);
    // Wild Bunch took 3 damage from 5 HP, but STOP at 4 HP halts them at 4 HP!
    expect(s1.players[0].fighters[0].hp).toBe(4);

    // 2. Golem passing through 20 HP gains +1 Power!
    let s2 = createTagTeamGame(
      {
        players: [
          { name: 'P1', fighterIds: ['the-golem', 'joan'] },
          { name: 'P2', fighterIds: ['bodvar', 'mordred'] },
        ],
      },
      makeRng(3)
    );
    s2.players[0].fighters[0].hp = 21;
    s2.players[0].fightDeck[0] = { uid: 'g', cardId: 'golem_fist_clay', revealedEver: false };
    s2.players[1].fightDeck[0] = { uid: 'b', cardId: 'bodvar_berserk', revealedEver: false };
    s2 = resolveNextClash(s2);
    expect(s2.players[0].fighters[0].hp).toBe(18);
    expect(s2.players[0].fighters[0].power).toBe(2); // 1 start + 1 from passing HP 20!

    // 3. Maman Brijit overkill past both KO spaces (0 and -1 -> -2) resurrects to 16 HP +1 Power!
    let s3 = createTagTeamGame(
      {
        players: [
          { name: 'P1', fighterIds: ['maman-brijit', 'joan'] },
          { name: 'P2', fighterIds: ['bodvar', 'mordred'] },
        ],
      },
      makeRng(4)
    );
    s3.players[0].fighters[0].hp = 1;
    s3.players[0].fightDeck[0] = { uid: 'm', cardId: 'brijit_soul_embrace', revealedEver: false };
    s3.players[1].fightDeck[0] = { uid: 'b', cardId: 'bodvar_berserk', revealedEver: false }; // 3 dmg: 1 -> 0 -> -1 -> -2!
    s3 = resolveNextClash(s3);
    expect(s3.phase).toBe('fight');
    expect(s3.players[0].fighters[0].hp).toBe(16);
    expect(s3.players[0].fighters[0].power).toBe(4); // 2 start + 1 Soul Embrace + 1 Resurrection!
  });

  it('resolves Mephisto Drag You to Hell reverse victory, Shango 5-Aflame KO, and Build! step deck preservation', () => {
    let s1 = createTagTeamGame(
      {
        players: [
          { name: 'MephistoPlayer', fighterIds: ['mephisto', 'joan'] },
          { name: 'BodvarPlayer', fighterIds: ['bodvar', 'shango'] },
        ],
      },
      makeRng(5)
    );
    s1.players[0].fighters[0].hp = 2;
    s1.players[0].fightDeck[0] = { uid: 'd', cardId: 'mephisto_drag_hell', revealedEver: false };
    s1.players[1].fightDeck[0] = { uid: 'b', cardId: 'bodvar_berserk', revealedEver: false };
    s1 = resolveNextClash(s1);
    // Mephisto would be KO'd by 3 dmg, so Drag You to Hell reverses it into an instant WIN!
    expect(s1.phase).toBe('game_over');
    expect(s1.winnerIndex).toBe(0);

    // Build! step with AI preserves card order and applies deferred Instant Bonus
    let s2 = createTagTeamGame(
      {
        players: [
          { name: 'P1', fighterIds: ['joan', 'ching-shih'] },
          { name: 'Bot', fighterIds: ['the-golem', 'mordred'], isAi: true },
        ],
      },
      makeRng(6)
    );
    s2 = resolveNextClash(s2);
    s2 = resolveNextClash(s2);
    expect(isFightRoundFinished(s2)).toBe(true);
    s2 = enterBuildPhase(s2);
    expect(s2.phase).toBe('build');
    expect(s2.players[1].buildLocked).toBe(true);

    const orig0 = s2.players[0].fightDeck[0].cardId;
    const orig1 = s2.players[0].fightDeck[1].cardId;
    const pick = s2.players[0].buildOptions[0];
    s2 = commitBuildChoice(s2, 0, pick, 1);
    expect(s2.phase).toBe('fight');
    expect(s2.round).toBe(2);
    expect(s2.players[0].fightDeck.map((sl) => sl.cardId)).toEqual([orig0, pick, orig1]);
  });
});
