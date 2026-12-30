import { describe, expect, it } from 'vitest';
import {
  ARTHURS_LEGACY_FIGHTER_LIST,
  FIGHTERS,
  FIGHTER_LIST,
  getRosterList,
} from './fighters';
import { legalTreeMoves } from './merlinTree';
import {
  chooseAiBuildChoice,
  chooseFey,
  chooseKnowledgeMove,
  commitBuildChoice,
  createTagTeamGame,
  enterBuildPhase,
  feyOptions,
  greenKnightTempPower,
  isFightRoundFinished,
  resolveNextClash,
} from './tagTeamEngine';
import type { FighterId, TagTeamState } from './types';

function game(
  a: [FighterId, FighterId],
  b: [FighterId, FighterId],
  opts: { aiA?: boolean; aiB?: boolean; seed?: number } = {}
): TagTeamState {
  return createTagTeamGame({
    players: [
      { name: 'P1', fighterIds: a, isAi: opts.aiA },
      { name: 'P2', fighterIds: b, isAi: opts.aiB },
    ],
    seed: opts.seed ?? 11,
    arthursLegacy: true,
  });
}

function setTurn(s: TagTeamState, c0: string, c1: string): void {
  s.players[0].fightDeck[0] = { uid: 'x0', cardId: c0, revealedEver: false };
  s.players[1].fightDeck[0] = { uid: 'x1', cardId: c1, revealedEver: false };
}

/** Plays a whole game; humans pick the first option everywhere. Round-trips JSON after every step. */
function playOut(start: TagTeamState, maxSteps = 4000): { state: TagTeamState; steps: number } {
  let s = start;
  let steps = 0;
  while (s.winnerIndex === null && steps < maxSteps) {
    steps += 1;
    if (s.pendingFey) {
      const { side, fighterIdx } = s.pendingFey;
      s = chooseFey(s, side, feyOptions(s.players[side].fighters[fighterIdx])[0]);
    } else if (s.pendingKnowledge) {
      const side = s.pendingKnowledge.side;
      const m = s.players[side].fighters[s.pendingKnowledge.fighterIdx];
      const opts = legalTreeMoves(m.treeMarkers ?? [], m.treeActive ?? null);
      expect(opts.length).toBeGreaterThan(1);
      s = chooseKnowledgeMove(s, side, opts[opts.length - 1]);
    } else if (s.phase === 'fight') {
      s = isFightRoundFinished(s) ? enterBuildPhase(s) : resolveNextClash(s);
    } else if (s.phase === 'build') {
      const idx = ([0, 1] as const).find(
        (i) => !s.players[i].buildLocked && s.players[i].buildOptions.length > 0
      );
      expect(idx).toBeDefined();
      const pick = chooseAiBuildChoice(s, idx!)!;
      s = commitBuildChoice(s, idx!, pick.cardId, pick.insertIndex);
    } else {
      break;
    }
    s = JSON.parse(JSON.stringify(s)) as TagTeamState;
    for (const p of s.players) for (const f of p.fighters) expect(Number.isFinite(f.hp)).toBe(true);
  }
  return { state: s, steps };
}

describe("Tag Team: Arthur's Legacy expansion", () => {
  it('ships 6 fighters with 10 cards each and keeps the base roster unchanged', () => {
    expect(FIGHTER_LIST).toHaveLength(12);
    expect(ARTHURS_LEGACY_FIGHTER_LIST).toHaveLength(6);
    expect(getRosterList(false)).toHaveLength(12);
    expect(getRosterList(true)).toHaveLength(18);
    const printed: Record<string, [number, number]> = {
      excalibur: [7, 0],
      merlin: [14, 2],
      morgan: [15, 1],
      perceval: [15, 0],
      'the-dragon': [20, 2],
      'the-green-knight': [14, 1],
    };
    for (const f of ARTHURS_LEGACY_FIGHTER_LIST) {
      expect(f.cards.reduce((n, c) => n + c.copies, 0)).toBe(10);
      expect(f.cards.filter((c) => c.isStartingCard)).toHaveLength(1);
      expect([f.maxHp, f.startingPower]).toEqual(printed[f.id]);
    }
  });

  it('old saves without the expansion flag still play to the end', () => {
    const s = createTagTeamGame({
      players: [
        { name: 'A', fighterIds: ['joan', 'mordred'], isAi: true },
        { name: 'B', fighterIds: ['the-golem', 'shango'], isAi: true },
      ],
      seed: 5,
    });
    expect(s.arthursLegacy).toBeUndefined();
    const legacy = JSON.parse(JSON.stringify(s)) as TagTeamState;
    delete (legacy as Partial<TagTeamState>).pendingKnowledge;
    const { state } = playOut(legacy);
    expect(state.winnerIndex).not.toBeNull();
  });

  it('Excalibur becomes The Broken Blade instead of being KO’d, then ignores HP changes and adds When Broken effects', () => {
    const s = game(['excalibur', 'perceval'], ['bodvar', 'mordred']);
    s.players[0].fighters[0].hp = 2;
    setTurn(s, 'exc_unleashed', 'bodvar_berserk'); // Bödvar 3 Power Attack, no Block
    let r = resolveNextClash(s);
    expect(r.players[0].fighters[0].isBroken).toBe(true);
    expect(r.winnerIndex).toBeNull();
    // Broken: no HP loss from an Attack; "What Should Not Have Been Broken" hits all 3 other Fighters for 2
    r = JSON.parse(JSON.stringify(r));
    r.fightTurnIndex = 0;
    setTurn(r, 'exc_what_should_not', 'bodvar_berserk');
    const hp = r.players[0].fighters.map((f) => f.hp);
    const opp = r.players[1].fighters.map((f) => f.hp);
    const r2 = resolveNextClash(r);
    expect(r2.players[0].fighters[0].hp).toBe(hp[0]);
    expect(r2.players[0].fighters[1].hp).toBe(hp[1] - 2);
    expect(r2.players[1].fighters.map((f) => f.hp)).toEqual([opp[0] - 2, opp[1] - 2]);
  });

  it('Deflect sends the Attack back onto the attacker', () => {
    const s = game(['excalibur', 'perceval'], ['bodvar', 'mordred']);
    setTurn(s, 'exc_enchanted_scabbard', 'bodvar_berserk');
    const r = resolveNextClash(s);
    expect(r.players[0].fighters[0].hp).toBe(7);
    expect(r.players[1].fighters[0].hp).toBe(11 - 3);
  });

  it('Dragon Scales absorb Attack HP loss, Dragonfire adds them to its Power and discards them', () => {
    const s = game(['the-dragon', 'joan'], ['bodvar', 'mordred']);
    s.players[0].fighters[0].scales = 2;
    setTurn(s, 'dragon_soul_wyrm', 'bodvar_berserk');
    const r = resolveNextClash(s);
    expect(r.players[0].fighters[0].hp).toBe(20 - 1);
    expect(r.players[0].fighters[0].scales).toBe(0);

    const t = game(['the-dragon', 'joan'], ['bodvar', 'mordred']);
    t.players[0].fighters[0].scales = 3;
    setTurn(t, 'dragon_dragonfire', 'bodvar_enrage');
    const r2 = resolveNextClash(t);
    expect(r2.players[1].fighters[0].hp).toBe(11 - (2 + 3));
    expect(r2.players[0].fighters[0].scales).toBe(0);

    const u = game(['the-dragon', 'joan'], ['bodvar', 'mordred']);
    u.players[0].fighters[0].scales = 5;
    setTurn(u, 'dragon_hide_iron', 'bodvar_enrage');
    expect(resolveNextClash(u).players[0].fighters[0].scales).toBe(5);
  });

  it('Perceval’s Knight Errant adds the Perceval cards played this Round to his Attack', () => {
    const s = game(['perceval', 'joan'], ['bodvar', 'mordred']);
    setTurn(s, 'perceval_bleeding_lance', 'bodvar_enrage');
    const r = resolveNextClash(s);
    expect(r.players[1].fighters[0].hp).toBe(11 - 1); // 0 Power + 1 Perceval card
  });

  it('Green Knight attacks with temporary Power from his new Health space; the Sap resets him to the lowered Max HP', () => {
    const s = game(['the-green-knight', 'joan'], ['bodvar', 'mordred']);
    s.players[0].fighters[0].hp = 7;
    setTurn(s, 'gk_mighty_battleaxe', 'bodvar_enrage');
    const r = resolveNextClash(s);
    expect(r.players[0].fighters[0].hp).toBe(5);
    expect(r.players[1].fighters[0].hp).toBe(11 - (1 + greenKnightTempPower(5)));

    const t = game(['the-green-knight', 'joan'], ['bodvar', 'mordred']);
    t.players[0].fighters[0].hp = 6;
    setTurn(t, 'gk_greenwood_sap', 'bodvar_berserk');
    const gk = resolveNextClash(t).players[0].fighters[0];
    expect(gk.maxHp).toBeLessThan(14);
    expect(gk.hp).toBe(gk.maxHp);
  });

  it('Morgan: Magical Mirror copies Power gains, Spiral of Life steals Heals', () => {
    const s = game(['morgan', 'joan'], ['wong-fei-hung', 'mordred']);
    setTurn(s, 'morgan_magical_mirror', 'wong_chi_focus');
    const r = resolveNextClash(s);
    expect(r.players[0].fighters[0].power).toBe(2);
    expect(r.players[1].fighters[0].hp).toBe(17 - 2);

    const t = game(['morgan', 'joan'], ['wong-fei-hung', 'mordred']);
    t.players[0].fighters[0].hp = 10;
    t.players[0].fighters[1].hp = 10;
    setTurn(t, 'morgan_spiral_life', 'wong_chi_focus'); // Wong's Partner would Heal 2
    const r2 = resolveNextClash(t);
    expect(r2.players[0].fighters[0].hp).toBe(12);
    expect(r2.players[0].fighters[1].hp).toBe(12);
  });

  it('Green Knight temporary Power follows the printed track', () => {
    expect(greenKnightTempPower(14)).toBe(0);
    expect(greenKnightTempPower(12)).toBe(1);
    expect(greenKnightTempPower(7)).toBe(2);
    expect(greenKnightTempPower(4)).toBe(3);
    expect(greenKnightTempPower(2)).toBe(4);
    expect(greenKnightTempPower(1)).toBe(8);
    expect(greenKnightTempPower(0)).toBe(0);
  });

  it('Merlin’s Tree: a fork waits for the human, illegal picks are ignored, AI picks at once', () => {
    expect(legalTreeMoves(['root'], 0).sort()).toEqual(['down', 'up']);
    const s = game(['merlin', 'joan'], ['bodvar', 'mordred']);
    setTurn(s, 'merlin_master', 'bodvar_enrage');
    const r = resolveNextClash(s);
    expect(r.pendingKnowledge).toMatchObject({ side: 0, remaining: 1 });
    expect(resolveNextClash(r)).toBe(r); // Fight paused
    expect(enterBuildPhase(r)).toBe(r);
    expect(chooseKnowledgeMove(r, 1, 'up')).toBe(r); // not this player's choice
    expect(chooseKnowledgeMove(r, 0, 'h1')).toBe(r); // not adjacent
    const ok = chooseKnowledgeMove(r, 0, 'down');
    expect(ok.players[0].fighters[0].treeMarkers).toEqual(['down']);
    expect(ok.pendingKnowledge).toBeNull();

    const a = game(['merlin', 'joan'], ['bodvar', 'mordred'], { aiA: true });
    setTurn(a, 'merlin_master', 'bodvar_enrage');
    const ra = resolveNextClash(a);
    expect(ra.pendingKnowledge ?? null).toBeNull();
    expect(ra.players[0].fighters[0].treeMarkers?.[0]).not.toBe('root');
  });

  it('Merlin: finishing a Branch gives +1 Power and starts the next Pool marker; Activate the Trees uses every marker', () => {
    const s = game(['merlin', 'joan'], ['bodvar', 'mordred']);
    const m = s.players[0].fighters[0];
    m.treeMarkers = ['a1'];
    m.treeActive = 0;
    setTurn(s, 'merlin_master', 'bodvar_enrage');
    // a1 has no Action; Gain Ancient Knowledge forks between a1e (Branch end) and a2
    const r = resolveNextClash(s);
    expect(r.pendingKnowledge).toBeTruthy();
    const ok = chooseKnowledgeMove(r, 0, 'a1e');
    const mm = ok.players[0].fighters[0];
    expect(mm.treeMarkers).toEqual(['a1e', 'root']);
    expect(mm.treePool).toBe(2);
    expect(mm.power).toBe(3);
    // Next Activation includes the a1e Attack (Merlin 3 Power)
    ok.fightTurnIndex = 0;
    setTurn(ok, 'merlin_master', 'bodvar_enrage');
    const hp = ok.players[1].fighters[0].hp;
    const r2 = resolveNextClash(ok);
    expect(r2.players[1].fighters[0].hp).toBe(hp - 3);
  });

  it('Morgan’s Crow’s Eye: her player draws only after seeing the opponent’s pick', () => {
    let s = game(['morgan', 'joan'], ['bodvar', 'mordred']);
    s = resolveNextClash(resolveNextClash(s));
    s = enterBuildPhase(s);
    expect(s.players[0].crowWaiting).toBe(true);
    expect(s.players[0].buildOptions).toHaveLength(0);
    expect(commitBuildChoice(s, 0, 'anything', 0)).toBe(s);
    const pick = s.players[1].buildOptions[0];
    s = commitBuildChoice(s, 1, pick, 0);
    expect(s.players[0].crowWaiting).toBe(false);
    expect(s.players[0].crowSeenCardId).toBe(pick);
    expect(s.players[0].buildOptions).toHaveLength(3);
    s = commitBuildChoice(s, 0, s.players[0].buildOptions[0], 0);
    expect(s.phase).toBe('fight');
    expect(s.players[0].crowSeenCardId).toBeNull();
  });

  it('AI Morgan picks after a human opponent; AI opponent unblocks a human Morgan', () => {
    let a = game(['morgan', 'joan'], ['bodvar', 'mordred'], { aiA: true });
    a = enterBuildPhase(resolveNextClash(resolveNextClash(a)));
    a = commitBuildChoice(a, 1, a.players[1].buildOptions[0], 0);
    expect(a.phase).toBe('fight');
    let b = game(['morgan', 'joan'], ['bodvar', 'mordred'], { aiB: true });
    b = enterBuildPhase(resolveNextClash(resolveNextClash(b)));
    expect(b.players[1].buildLocked).toBe(true);
    expect(b.players[0].buildOptions).toHaveLength(3);
  });

  it('Keys to the Armory always passes the Sheriff token to the Wild Bunch’s opponent', () => {
    const s = game(['the-wild-bunch', 'joan'], ['bodvar', 'mordred']);
    setTurn(s, 'wild_keys_armory', 'bodvar_berserk');
    const r = resolveNextClash(s);
    expect(r.players[1].fighters[0].hasSheriffToken).toBe(true);
    expect(r.players[0].fighters.some((f) => f.hasSheriffToken)).toBe(false);
  });

  it('seeded AI games with every expansion fighter finish, JSON round-tripping each step', () => {
    const ids = ARTHURS_LEGACY_FIGHTER_LIST.map((f) => f.id);
    const base = FIGHTER_LIST.map((f) => f.id);
    const pairs: [FighterId, FighterId][] = [];
    for (let i = 0; i < ids.length; i++) pairs.push([ids[i], ids[(i + 1) % ids.length]]);
    let finished = 0;
    for (let g = 0; g < 18; g++) {
      const a = pairs[g % pairs.length];
      const b: [FighterId, FighterId] =
        g % 3 === 0 ? pairs[(g + 3) % pairs.length] : [base[g % 12], base[(g + 5) % 12]];
      if (a.some((x) => b.includes(x))) continue;
      const human = g % 2 === 0; // half the games: seat 0 is a "human" making explicit choices
      const s = game(a, b, { aiA: !human, aiB: true, seed: 1000 + g });
      const { state } = playOut(s);
      expect(state.winnerIndex, `${a.join('+')} vs ${b.join('+')}`).not.toBeNull();
      finished += 1;
    }
    expect(finished).toBeGreaterThan(10);
  });

  it('fighters keep printed defs', () => {
    expect(FIGHTERS.merlin.healthTrackIcons[7]).toBe('stop');
    expect(FIGHTERS['the-green-knight'].healthTrackIcons[1]).toBe('stop');
  });
});
