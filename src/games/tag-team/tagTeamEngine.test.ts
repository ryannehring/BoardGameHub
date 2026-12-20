import { describe, expect, it } from 'vitest';
import { FIGHTER_LIST } from './fighters';
import {
  commitBuildChoice,
  createTagTeamGame,
  enterBuildPhase,
  getAutoFightStatus,
  isFightRoundFinished,
  resolveNextClash,
  swapStartingOrder,
  toggleAutoFightReady,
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

  it('matches official Fighter Guide rules: Bodvar Bear HP, Golem Token 1-use shield, Shango exclusive Aflame, Milady Schemes/Poison, Fey Folk sprites, and Wild Bunch Keys', () => {
    // 1. Bodvar reaching 8 Rage ignores HP damage on transform turn & enters Bear with HP = min(15, Power + 3)
    let sb = createTagTeamGame(
      {
        players: [
          { name: 'P1', fighterIds: ['bodvar', 'joan'] },
          { name: 'P2', fighterIds: ['mordred', 'ching-shih'] },
        ],
      },
      makeRng(10)
    );
    sb.players[0].fighters[0].rage = 7;
    sb.players[0].fighters[0].hp = 3;
    sb.players[0].fighters[0].power = 4;
    sb.players[1].fighters[0].power = 6; // would normally KO 3-HP Bodvar!
    sb.players[0].fightDeck[0] = { uid: 'b1', cardId: 'bodvar_enrage', revealedEver: false };
    sb.players[1].fightDeck[0] = { uid: 'm1', cardId: 'mordred_hidden_dagger', revealedEver: false };
    sb = resolveNextClash(sb);
    expect(sb.phase).toBe('fight'); // Immune to HP loss on transform turn!
    expect(sb.players[0].fighters[0].isBear).toBe(true);
    expect(sb.players[0].fighters[0].power).toBe(7); // 4 + 3
    expect(sb.players[0].fighters[0].hp).toBe(7); // HP = min(15, Power)

    // 2. Golem Token on Partner absorbs 1 unblocked Attack (0 dmg to both!) and returns to Golem
    let sg = createTagTeamGame(
      {
        players: [
          { name: 'P1', fighterIds: ['the-golem', 'joan'] },
          { name: 'P2', fighterIds: ['bodvar', 'mordred'] },
        ],
      },
      makeRng(11)
    );
    sg.players[0].fighters[0].hasGolemToken = false;
    sg.players[0].fighters[1].hasGolemToken = true; // Joan starts turn shielded
    sg.players[0].fightDeck[0] = { uid: 'j1', cardId: 'joan_dieu', revealedEver: false };
    sg.players[1].fightDeck[0] = { uid: 'b1', cardId: 'bodvar_berserk', revealedEver: false };
    sg = resolveNextClash(sg);
    expect(sg.players[0].fighters[1].hp).toBe(18); // Joan took 0 Attack damage!
    expect(sg.players[0].fighters[0].hp).toBe(25); // Golem took 0 Attack damage!
    expect(sg.players[0].fighters[0].hasGolemToken).toBe(true); // Token returned to Golem!
    expect(sg.players[0].fighters[1].hasGolemToken).toBe(false);

    // 3. Shango Aflame! clears opponent Partner's flames when lighting an unlit Opponent
    let ss = createTagTeamGame(
      {
        players: [
          { name: 'P1', fighterIds: ['shango', 'joan'] },
          { name: 'P2', fighterIds: ['bodvar', 'mordred'] },
        ],
      },
      makeRng(12)
    );
    ss.players[1].fighters[1].aflameTokens = 3; // Mordred had 3 flames
    ss.players[0].shangoSupplyAflame = 2;
    ss.players[0].fightDeck[0] = { uid: 's1', cardId: 'shango_aflame', revealedEver: false };
    ss.players[1].fightDeck[0] = { uid: 'b1', cardId: 'bodvar_enrage', revealedEver: false }; // Bodvar active (0 flames)
    ss = resolveNextClash(ss);
    expect(ss.players[1].fighters[0].aflameTokens).toBe(1); // Bodvar now lit
    expect(ss.players[1].fighters[1].aflameTokens).toBe(0); // Mordred's 3 flames returned!
    expect(ss.players[0].shangoSupplyAflame).toBe(4); // 2 + 3 - 1 = 4

    // 4. Milady Scheme #11 (direct_4) hits ALL 4 fighters for 1 Direct Damage & Poison cannot KO at 1 HP
    let sm = createTagTeamGame(
      {
        players: [
          { name: 'P1', fighterIds: ['milady', 'joan'] },
          { name: 'P2', fighterIds: ['bodvar', 'mordred'] },
        ],
      },
      makeRng(13)
    );
    sm.players[0].fighters[0].plantedSchemes = ['poison_halve', 'direct_4'];
    sm.players[1].fighters[0].hp = 2; // After -1 from direct_4 -> 1 HP; then Poison floor(1/2)=0 cannot KO!
    sm.players[0].fightDeck[0] = { uid: 'm1', cardId: 'milady_checkmate', revealedEver: false };
    sm.players[1].fightDeck[0] = { uid: 'b1', cardId: 'bodvar_enrage', revealedEver: false };
    sm = resolveNextClash(sm);
    expect(sm.players[0].fighters[0].hp).toBe(15); // Milady took 1 Direct Dmg
    expect(sm.players[0].fighters[1].hp).toBe(17); // Joan took 1 Direct Dmg
    expect(sm.players[1].fighters[0].hp).toBe(1); // Bodvar took 1 Direct Dmg -> 1 HP
    expect(sm.players[1].fighters[1].hp).toBe(18); // Mordred took 1 Direct Dmg
    // Next turn unleash Poison at 1 HP -> cannot KO!
    sm.players[0].fightDeck[1] = { uid: 'm2', cardId: 'milady_checkmate', revealedEver: false };
    sm.players[1].fightDeck[1] = { uid: 'b2', cardId: 'bodvar_enrage', revealedEver: false };
    sm = resolveNextClash(sm);
    expect(sm.players[1].fighters[0].hp).toBe(1);
    expect(sm.phase).toBe('fight');

    // 5. Wild Bunch Keys to the Armory: printed "THEN give the token to your Opponent" (the Wild Bunch player's Opponent)
    let sw = createTagTeamGame(
      {
        players: [
          { name: 'P1', fighterIds: ['the-wild-bunch', 'joan'] },
          { name: 'P2', fighterIds: ['bodvar', 'mordred'] },
        ],
      },
      makeRng(14)
    );
    sw.players[0].fighters[0].hasSheriffToken = false;
    sw.players[1].fighters[0].hasSheriffToken = true; // Bodvar holds Sheriff token
    sw.players[0].fightDeck[0] = { uid: 'w1', cardId: 'wild_keys_armory', revealedEver: false };
    sw.players[1].fightDeck[0] = { uid: 'b1', cardId: 'bodvar_enrage', revealedEver: false };
    sw = resolveNextClash(sw);
    expect(sw.players[1].fighters[0].power).toBe(5); // Bodvar 3 + 2 from Keys
    expect(sw.players[1].fighters[0].hasSheriffToken).toBe(true); // Stays with the Wild Bunch's Opponent
    expect(sw.players[0].fighters[0].hasSheriffToken).toBeFalsy();

    // 6. Fey Folk starts with Sprite #1 (+1 Partner Power at setup); Sprite #3 entering grants Fey Folk +1 Self Power!
    let sf = createTagTeamGame(
      {
        players: [
          { name: 'P1', fighterIds: ['the-fey-folk', 'joan'] },
          { name: 'P2', fighterIds: ['bodvar', 'mordred'] },
        ],
      },
      makeRng(15)
    );
    expect(sf.players[0].fighters[1].power).toBe(2); // Joan 1 + Fey Sprite #1 bonus 1!
    sf.players[0].fighters[0].feySprites = [0, 4, 5]; // Sprite #2 currently active
    sf.players[0].fighters[0].feySpirits = 2;
    sf.players[1].fighters[0].power = 5;
    sf.players[0].fightDeck[0] = { uid: 'f1', cardId: 'fey_legends', revealedEver: false };
    sf.players[1].fightDeck[0] = { uid: 'b1', cardId: 'bodvar_berserk', revealedEver: false }; // Kills Sprite #2 -> Sprite #3 enters!
    sf = resolveNextClash(sf);
    expect(sf.players[0].fighters[0].feySpirits).toBe(3);
    expect(sf.players[0].fighters[0].power).toBe(1); // Sprite #3 gives Fey Folk +1 SELF Power!
  });

  it('emits structured chronological ClashSteps for animated step-by-step playback (reveal, attack, block, bonuses, KO)', () => {
    // 1. Attack + Attack Success (Joan Sword of St. Michael vs Bodvar Enrage)
    let st = createTagTeamGame(
      {
        players: [
          { name: 'P1', fighterIds: ['joan', 'ching-shih'] },
          { name: 'P2', fighterIds: ['bodvar', 'wong-fei-hung'] },
        ],
      },
      makeRng(21)
    );
    st.players[0].fighters[0].power = 3;
    st.players[0].fighters[0].hp = 15;
    st.players[0].fightDeck[0] = { uid: 'j1', cardId: 'joan_sword_michael', revealedEver: false };
    st.players[1].fightDeck[0] = { uid: 'b1', cardId: 'bodvar_enrage', revealedEver: false };
    st = resolveNextClash(st);

    expect(st.lastClash?.preHp).toEqual([[15, 14], [11, 17]]);
    expect(st.lastClash?.prePower).toEqual([[3, 2], [3, 2]]);
    const kinds1 = st.lastClash?.steps?.map((s) => s.kind) ?? [];
    expect(kinds1[0]).toBe('reveal');
    expect(kinds1).toContain('special'); // Bodvar +1 Rage
    expect(kinds1).toContain('attack'); // Joan hits Bodvar for 3
    expect(kinds1).toContain('heal'); // Sword of St. Michael heals Joan

    // 2. Block + Block Success (Joan Holy Shield blocks Bodvar Berserk)
    st.players[0].fightDeck[1] = { uid: 'j2', cardId: 'joan_holy_shield', revealedEver: false };
    st.players[1].fightDeck[1] = { uid: 'b2', cardId: 'bodvar_berserk', revealedEver: false };
    st = resolveNextClash(st);
    const kinds2 = st.lastClash?.steps?.map((s) => s.kind) ?? [];
    expect(kinds2[0]).toBe('reveal');
    expect(kinds2).toContain('block');
    expect(kinds2).toContain('special'); // Divine Voice block success!

    // 3. Killing blow emits a final KO step
    let koState = createTagTeamGame(
      {
        players: [
          { name: 'P1', fighterIds: ['bodvar', 'mordred'] },
          { name: 'P2', fighterIds: ['joan', 'ching-shih'] },
        ],
      },
      makeRng(22)
    );
    koState.players[0].fighters[0].power = 5;
    koState.players[1].fighters[0].hp = 3;
    koState.players[0].fightDeck[0] = { uid: 'k1', cardId: 'bodvar_berserk', revealedEver: false };
    koState.players[1].fightDeck[0] = { uid: 'k2', cardId: 'joan_sword_michael', revealedEver: false };
    koState = resolveNextClash(koState);
    const koSteps = koState.lastClash?.steps ?? [];
    expect(koSteps[koSteps.length - 1]?.kind).toBe('ko');
  });

  it('absorbs Maman Brijit You Are Mine deflected Attack with Partner’s Golem Presence Token and returns it to The Golem', () => {
    let state = createTagTeamGame(
      {
        players: [
          { name: 'BrijitPlayer', fighterIds: ['maman-brijit', 'mordred'] },
          { name: 'GolemPlayer', fighterIds: ['the-golem', 'joan'] },
        ],
      },
      makeRng(31)
    );

    // P2: The Golem (active attacker) has passed Golem Token to Partner Joan before the turn starts
    state.players[1].fighters[0].power = 4;
    state.players[1].fighters[0].hasGolemToken = false;
    state.players[1].fighters[1].hasGolemToken = true;
    const joanStartHp = state.players[1].fighters[1].hp;
    const golemStartHp = state.players[1].fighters[0].hp;

    // P1 plays Maman Brijit's You Are Mine (deflects Attack onto Opponent's Partner Joan)
    // P2 plays The Golem's Fist of Clay (Attack for 4)
    state.players[0].fightDeck[0] = { uid: 'mb_ym', cardId: 'brijit_you_are_mine', revealedEver: false };
    state.players[1].fightDeck[0] = { uid: 'gl_fc', cardId: 'golem_fist_clay', revealedEver: false };

    state = resolveNextClash(state);

    // Deflected Attack damage is absorbed by Joan's Golem Token; token returns to The Golem!
    expect(state.players[1].fighters[1].hp).toBe(joanStartHp);
    expect(state.players[1].fighters[0].hp).toBe(golemStartHp);
    expect(state.players[1].fighters[1].hasGolemToken).toBe(false);
    expect(state.players[1].fighters[0].hasGolemToken).toBe(true);
    expect(state.lastClash?.steps?.some((s) => s.badge === '🛡️ GOLEM SHIELD!')).toBe(true);
  });

  it('requires all non-AI players to opt into Auto-Fight and persists consensus across Build -> Fight', () => {
    // 1) Solo vs AI: single human opting in immediately activates Auto-Fight and persists across Build!
    let solo = createTagTeamGame({
      players: [
        { name: 'Player 1', fighterIds: ['joan', 'ching-shih'], isAi: false },
        { name: 'Arena Bot', fighterIds: ['bodvar', 'wong-fei-hung'], isAi: true },
      ],
      seed: 101,
    });
    expect(getAutoFightStatus(solo)).toMatchObject({
      readyCount: 0,
      requiredCount: 1,
      agreed: false,
    });
    solo = toggleAutoFightReady(solo, 0);
    expect(getAutoFightStatus(solo)).toMatchObject({
      readyCount: 1,
      requiredCount: 1,
      agreed: true,
    });
    // Complete Round 1 fight + Build! -> Round 2 enters 'fight' with Auto-Fight still agreed!
    while (!isFightRoundFinished(solo) && solo.winnerIndex === null) {
      solo = resolveNextClash(solo);
    }
    solo = enterBuildPhase(solo);
    expect(solo.phase).toBe('build');
    expect(getAutoFightStatus(solo).agreed).toBe(true);
    solo = commitBuildChoice(solo, 0, solo.players[0].buildOptions[0], 0);
    expect(solo.phase).toBe('fight');
    expect(solo.round).toBe(2);
    expect(getAutoFightStatus(solo).agreed).toBe(true);

    // 2) Two Human (non-AI) players: BOTH must toggle Auto-Fight ON before agreed === true
    let pvp = createTagTeamGame({
      players: [
        { name: 'Alice', fighterIds: ['joan', 'ching-shih'], isAi: false },
        { name: 'Bob', fighterIds: ['bodvar', 'wong-fei-hung'], isAi: false },
      ],
      seed: 202,
    });
    expect(getAutoFightStatus(pvp)).toMatchObject({
      readyCount: 0,
      requiredCount: 2,
      agreed: false,
    });
    pvp = toggleAutoFightReady(pvp, 0);
    expect(getAutoFightStatus(pvp)).toMatchObject({
      readyCount: 1,
      requiredCount: 2,
      agreed: false,
    });
    pvp = toggleAutoFightReady(pvp, 1);
    expect(getAutoFightStatus(pvp)).toMatchObject({
      readyCount: 2,
      requiredCount: 2,
      agreed: true,
    });
    // Persists through Build! into Round 2 Fight!
    while (!isFightRoundFinished(pvp) && pvp.winnerIndex === null) {
      pvp = resolveNextClash(pvp);
    }
    pvp = enterBuildPhase(pvp);
    pvp = commitBuildChoice(pvp, 0, pvp.players[0].buildOptions[0], 0);
    pvp = commitBuildChoice(pvp, 1, pvp.players[1].buildOptions[0], 0);
    expect(pvp.phase).toBe('fight');
    expect(pvp.round).toBe(2);
    expect(getAutoFightStatus(pvp).agreed).toBe(true);
    // Turning OFF for one human immediately cancels consensus
    pvp = toggleAutoFightReady(pvp, 1);
    expect(getAutoFightStatus(pvp)).toMatchObject({
      readyCount: 1,
      requiredCount: 2,
      agreed: false,
    });
  });
});
