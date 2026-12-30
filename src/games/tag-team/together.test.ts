import { describe, expect, it } from 'vitest';
import { FIGHTER_LIST } from './fighters';
import {
  askRematch,
  chooseFey,
  commitBuildChoice,
  createTagTeamGame,
  enterBuildPhase,
  feyOptions,
  fightMoment,
  goOn,
  isFightRoundFinished,
  resolveNextClash,
  seatToChoose,
  setAutoFight,
  setStandIn,
  swapStartingOrder,
  takeOverSeat,
} from './tagTeamEngine';
import type { FighterId, TagTeamState } from './types';

type Team = [FighterId, FighterId];

const game = (a: Team, b: Team, ai: [boolean, boolean] = [false, false], seed = 5): TagTeamState =>
  createTagTeamGame({
    seed,
    players: [
      { name: 'Ann', fighterIds: a, isAi: ai[0] },
      { name: 'Bo', fighterIds: b, isAi: ai[1] },
    ],
  });

const play = (s: TagTeamState, c0: string, c1: string): TagTeamState => {
  const idx = s.fightTurnIndex;
  s.players[0].fightDeck[idx] = { uid: `a${idx}`, cardId: c0, revealedEver: false };
  s.players[1].fightDeck[idx] = { uid: `b${idx}`, cardId: c1, revealedEver: false };
  return resolveNextClash(s);
};

const lastTurn = (s: TagTeamState) => s.roundClashes[s.roundClashes.length - 1];

describe('Tag Team: one tap, one turn', () => {
  const FIRST: [Team, Team] = [['joan', 'ching-shih'], ['bodvar', 'wong-fei-hung']];

  it('waits for both before the first turn, and turns over one pair for each tap after that', () => {
    let s = game(...FIRST);
    const start = fightMoment(s);
    s = goOn(s, [0], start);
    expect(s.roundClashes).toHaveLength(0);
    expect(s.ready).toEqual([true, false]);
    s = goOn(s, [1], start);
    expect(s.roundClashes).toHaveLength(1);
    expect(s.ready).toEqual([false, false]);
    expect(goOn(s, [0], start)).toBe(s); // the second half of a double tap was meant for the first turn
    const second = fightMoment(s);
    s = goOn(s, [0], second);
    expect(s.roundClashes).toHaveLength(2);
    expect(goOn(s, [1], second)).toBe(s); // both tapped at the same moment
  });

  it('waits for both again before the Build step', () => {
    let s = game(...FIRST);
    s = resolveNextClash(resolveNextClash(s));
    expect(isFightRoundFinished(s)).toBe(true);
    s = goOn(s, [1], fightMoment(s));
    expect(s.phase).toBe('fight');
    s = goOn(s, [0], fightMoment(s));
    expect(s.phase).toBe('build');
  });

  it('counts the computer as ready, and two people on one device with one tap', () => {
    const solo = game(...FIRST, [false, true]);
    expect(goOn(solo, [0], fightMoment(solo)).roundClashes).toHaveLength(1);
    const oneDevice = game(...FIRST);
    expect(goOn(oneDevice, [0, 1], fightMoment(oneDevice)).roundClashes).toHaveLength(1);
  });

  it('waits for every device after each turn while the cards turn over by themselves', () => {
    let s = setAutoFight(resolveNextClash(game(...FIRST)), [0, 1], true);
    s = goOn(s, [0], fightMoment(s));
    expect(s.roundClashes).toHaveLength(1);
    s = goOn(s, [1], fightMoment(s));
    expect(s.roundClashes).toHaveLength(2);
  });

  it('keeps the table before a turn for devices that are still telling it, but only for the newest turns', () => {
    let s = game(...FIRST);
    for (let round = 0; round < 3; round++) {
      while (!isFightRoundFinished(s)) s = resolveNextClash(s);
      if (round === 2) break;
      s = enterBuildPhase(s);
      s = commitBuildChoice(s, 0, s.players[0].buildOptions[0], 0);
      s = commitBuildChoice(s, 1, s.players[1].buildOptions[0], 0);
    }
    expect(s.winnerIndex).toBeNull();
    expect(s.roundClashes.map((c) => Boolean(c.before))).toEqual([false, true, true, true]);
    expect(lastTurn(s).before?.turn).toBe(3);
  });
});

describe('Tag Team: what each step shows', () => {
  it('never shows a fighter without health who fights on, and ends with the real numbers', () => {
    const ids = FIGHTER_LIST.map((f) => f.id);
    const wrong: string[] = [];
    let turns = 0;
    for (let g = 0; g < 16; g++) {
      const four = [g, g + 1 + (g % 3), g + 5, g + 8].map((n) => ids[n % 12]);
      if (new Set(four).size < 4) continue;
      let s = game([four[0], four[1]], [four[2], four[3]], [true, true], 40 + g);
      while (s.winnerIndex === null && turns < 4000) {
        if (isFightRoundFinished(s)) {
          s = enterBuildPhase(s);
          continue;
        }
        s = resolveNextClash(s);
        turns += 1;
        const steps = lastTurn(s).steps ?? [];
        const last = steps[steps.length - 1];
        s.players.forEach((p, side) =>
          p.fighters.forEach((f, i) => {
            if (last.hp?.[side][i] !== Math.max(0, f.hp) || last.power?.[side][i] !== f.power) wrong.push(`the end of: ${last.label}`);
            if (f.hp <= 0 || f.fighterId === 'maman-brijit') return;
            wrong.push(...steps.filter((step) => !(step.hp![side][i] > 0)).map((step) => step.label));
          })
        );
      }
      expect(s.winnerIndex).not.toBeNull();
    }
    expect(wrong).toEqual([]);
    expect(turns).toBeGreaterThan(150);
  });

  it('counts losses and heals of one turn together', () => {
    const s = game(['joan', 'ching-shih'], ['bodvar', 'mordred']);
    s.players[0].fighters[0].hp = 3;
    s.players[0].fighters[0].power = 3;
    s.players[1].fighters[0].power = 5;
    const r = play(s, 'joan_sword_michael', 'bodvar_berserk');
    expect(r.winnerIndex).toBeNull();
    expect(r.players[0].fighters[0].hp).toBe(1);
    const steps = lastTurn(r).steps ?? [];
    expect(steps.every((step) => step.hp![0][0] >= 1)).toBe(true);
    expect(steps.some((step) => step.label.includes('Together: 3 − 5 + 3 = 1.'))).toBe(true);
  });

  it('says so when health is full and a heal cannot do more', () => {
    const healing = (hp: number): string | undefined => {
      const s = game(['joan', 'ching-shih'], ['bodvar', 'mordred']);
      Object.assign(s.players[0].fighters[0], { hp, power: 2 });
      return lastTurn(play(s, 'joan_sword_michael', 'bodvar_enrage')).steps?.find((step) => step.kind === 'heal')?.label;
    };
    expect(healing(18)).toMatch(/Joan has full health already\.$/);
    expect(healing(17)).toMatch(/Joan has full health again\.$/);
    expect(healing(10)).not.toMatch(/full health/);
  });
});

describe('Tag Team: rules from the Fighters’ Guide', () => {
  it('Joan starts in the middle: the first Divine Voice is a halo, the second gives her 1 Power (p.2)', () => {
    let s = game(['joan', 'ching-shih'], ['bodvar', 'mordred']);
    s = play(s, 'joan_dieu', 'bodvar_enrage');
    expect(s.players[0].fighters[0].power).toBe(1);
    s = play(s, 'joan_dieu', 'bodvar_enrage');
    expect(s.players[0].fighters[0].power).toBe(2);
    s.fightTurnIndex = 0;
    s = play(s, 'joan_dieu', 'bodvar_enrage');
    s = play(s, 'joan_dieu', 'bodvar_enrage');
    expect(s.players[0].fighters.map((f) => f.power)).toEqual([2, 3]); // now her partner
  });

  it('five Aflame! tokens decide even a double knockout: that team loses (p.4)', () => {
    const s = game(['shango', 'joan'], ['bodvar', 'mordred']);
    s.players[0].fighters[0].hp = 1;
    s.players[1].fighters[0].aflameTokens = 4;
    s.players[0].shangoSupplyAflame = 1;
    const r = play(s, 'shango_aflame', 'bodvar_berserk');
    expect(r.players[0].fighters[0].hp).toBe(0);
    expect(r.winnerIndex).toBe(0);
    expect(r.outcome?.fallen[0]).toEqual({ side: 1, fighterId: 'bodvar', how: 'burned' });
  });

  it('Maman Brijit loses nothing more in the turn she goes past the end (p.5)', () => {
    const s = game(['maman-brijit', 'joan'], ['bodvar', 'mordred']);
    s.players[0].fighters[0].hp = 1;
    s.players[1].fighters[0].power = 12;
    const r = play(s, 'brijit_chili_rum', 'bodvar_berserk');
    expect(r.winnerIndex).toBeNull();
    expect(r.players[0].fighters[0].hp).toBe(4);
    expect(r.players[0].fighters[0].power).toBe(3);
  });

  it('nothing touches Bödvar in the turn he becomes the bear, not even an Execution (p.3)', () => {
    const s = game(['bodvar', 'joan'], ['mordred', 'ching-shih']);
    s.players[0].fighters[0].rage = 6;
    s.players[0].fighters[0].power = 0;
    const r = play(s, 'bodvar_enrage', 'mordred_execution');
    expect(r.winnerIndex).toBeNull();
    expect(r.players[0].fighters[0]).toMatchObject({ isBear: true, hp: 3, power: 3 });
  });

  it('the Fey Folk: their player chooses who comes next, and nobody is hit twice in one turn (p.6, 7)', () => {
    let s = game(['the-fey-folk', 'joan'], ['shango', 'the-golem']);
    expect(seatToChoose(s)).toBe(0);
    expect(goOn(s, [0, 1], fightMoment(s))).toBe(s);
    s = chooseFey(s, 0, 2);
    expect(s.players[0].fighters[0]).toMatchObject({ feyActive: 2, power: 1 });
    s.players[1].doubleNextTurn = true; // Reanimation: the attack counts twice
    s.players[1].fighters[1].power = 5;
    s = play(s, 'fey_legends', 'golem_fist_clay');
    expect(s.players[0].fighters[0]).toMatchObject({ feySprites: [3, 4, 0], feySpirits: 2, feyActive: null });
    expect(seatToChoose(s)).toBe(0);
    expect(feyOptions(s.players[0].fighters[0])).toEqual([0, 1]);
    expect(chooseFey(s, 1, 0)).toBe(s);
    s = chooseFey(s, 0, 1);
    expect(s.players[0].fighters[1].power).toBe(2);
    expect(seatToChoose(s)).toBeNull();
  });

  it('Poison takes half of the health of the one in the ring, not of all three (p.6, 9)', () => {
    let s = game(['milady', 'joan'], ['the-fey-folk', 'mordred']);
    s = chooseFey(s, 1, 1);
    s.players[0].fighters[0].plantedSchemes = ['poison_halve'];
    s = play(s, 'milady_checkmate', 'fey_legends');
    expect(s.players[1].fighters[0].feySprites).toEqual([3, 2, 5]);
  });

  it('a Scheme on Milady’s health track is played after an Execution, too (p.7, 8)', () => {
    const s = game(['mordred', 'joan'], ['milady', 'the-golem']);
    s.players[1].fighters[0].hp = 3;
    s.players[1].fighters[0].plantedSchemes = ['partner_power_2'];
    const power = s.players[1].fighters[1].power;
    const r = play(s, 'mordred_execution', 'milady_dressed');
    expect(r.players[1].fighters[1].power).toBeGreaterThan(power);
  });
});

describe('Tag Team: seats', () => {
  it('the computer stands in at any time and catches up at once', () => {
    let s = resolveNextClash(resolveNextClash(game(['joan', 'ching-shih'], ['bodvar', 'mordred'])));
    s = enterBuildPhase(s);
    s = commitBuildChoice(s, 0, s.players[0].buildOptions[0], 0);
    expect(s.phase).toBe('build');
    s = setStandIn(s, 1, true); // in the middle of the Build step
    expect(s.phase).toBe('fight');
    expect(s.round).toBe(2);
    s = goOn(s, [0], fightMoment(s)); // nobody waits for the seat of the computer
    expect(s.roundClashes).toHaveLength(1);
    s = setStandIn(s, 1, false);
    expect(s.players[1]).toMatchObject({ isAi: false, name: 'Bo' });
    expect(s.players[1].standIn).toBeUndefined();
    expect(setStandIn(s, 1, false)).toBe(s);
  });

  it('a stand-in chooses for the Fey Folk and starts the turn the other one waits for', () => {
    let s = game(['joan', 'ching-shih'], ['the-fey-folk', 'mordred']);
    s = setStandIn(s, 1, true);
    expect(seatToChoose(s)).toBeNull();
    expect(s.roundClashes).toHaveLength(0); // it does not start by itself
    let t = game(['joan', 'ching-shih'], ['bodvar', 'mordred']);
    t = goOn(t, [0], fightMoment(t));
    t = setStandIn(t, 1, true);
    expect(t.roundClashes).toHaveLength(1);
  });

  it('a friend takes over the seat of the computer under an own name', () => {
    let s = game(['joan', 'ching-shih'], ['bodvar', 'mordred'], [false, true]);
    s = takeOverSeat(s, 1, 'Ann');
    expect(s.players[1].isAi).toBe(false);
    expect(s.players[1].name).toBe('Ann 2');
    expect(s.log[0].message).toBe('Ann 2 plays for Bo now.');
  });

  it('the same fighters start again once everybody wants it', () => {
    const s = game(['bodvar', 'mordred'], ['joan', 'ching-shih']);
    s.players[0].fighters[0].power = 9;
    s.players[1].fighters[0].hp = 2;
    let r = play(s, 'bodvar_berserk', 'joan_dieu');
    expect(r.winnerIndex).toBe(0);
    expect(r.outcome).toEqual({ fallen: [{ side: 1, fighterId: 'joan', how: 'ko' }], by: { side: 0, fighterId: 'bodvar' } });
    expect(goOn(r, [0, 1], fightMoment(r))).toBe(r);
    r = askRematch(r, [0], 77);
    expect(r.winnerIndex).toBe(0);
    r = askRematch(r, [1], 78);
    expect(r).toMatchObject({ winnerIndex: null, round: 1, seed: 78 });
    expect(r.players.map((p) => p.fighters.map((f) => f.fighterId))).toEqual([['bodvar', 'mordred'], ['joan', 'ching-shih']]);
    expect(r.players.map((p) => p.name)).toEqual(['Ann', 'Bo']);
  });

  it('goes on with a match that was saved before these fields existed', () => {
    const s = JSON.parse(JSON.stringify(game(['the-fey-folk', 'joan'], ['bodvar', 'mordred'], [true, true]))) as TagTeamState;
    for (const key of ['clashCount', 'ready', 'pendingFey', 'roundNews', 'outcome'] as const) delete s[key];
    delete s.players[0].fighters[0].feyActive;
    let r = play(s, 'fey_legends', 'bodvar_berserk');
    expect(r.players[0].fighters[0].feySprites).toEqual([0, 4, 5]);
    expect(r.players[0].fighters[0].feyActive).toBe(1);
    while (r.winnerIndex === null) r = isFightRoundFinished(r) ? enterBuildPhase(r) : resolveNextClash(r);
    expect(r.phase).toBe('game_over');
  });

  it('notes start-of-turn Power when a fighter gains Power before attacking, and says moves for transfers', () => {
    const s = game(['joan', 'ching-shih'], ['wong-fei-hung', 'bodvar']);
    s.players[0].fighters[0].divineVoice = 0; // next Divine Voice grants +1 Power
    const r = play(s, 'joan_hand_righteous', 'wong_tiger_fist');
    const steps = lastTurn(r).steps ?? [];
    const joanAtk = steps.find((step) => step.kind === 'attack' && step.actorFighterId === 'joan');
    expect(joanAtk?.label).toBe('Joan attacks Wong Fei-Hung with 1 Power (at the start of the turn).');
    const transfer = steps.find((step) => step.kind === 'power' && step.actorFighterId === 'wong-fei-hung');
    expect(transfer?.label).toBe('Wong Fei-Hung moves 1 Power to Bödvar.');
  });

  it('refuses swapStartingOrder once fightTurnIndex has advanced on a pre-change save', () => {
    const s = JSON.parse(JSON.stringify(game(['joan', 'ching-shih'], ['bodvar', 'wong-fei-hung']))) as TagTeamState;
    delete s.clashCount;
    s.fightTurnIndex = 1;
    expect(swapStartingOrder(s, 0)).toBe(s);
  });
});
