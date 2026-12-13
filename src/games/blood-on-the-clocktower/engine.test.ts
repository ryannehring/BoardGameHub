import { describe, expect, it } from 'vitest';
import { runSelfPlayMatch } from './ai';
import { CHARACTERS, getDistribution } from './data';
import {
  advanceToDawn,
  canPlayerVote,
  castVote,
  createBotcGame,
  declareSlayerShot,
  endDayToNight,
  openNomination,
  resolveNightActions,
  submitNightAction,
  tallyNominationVote,
} from './engine';
import type { BotcGameState, CharacterId } from './types';

function make7PlayerNames() {
  return ['Clara', 'Marcus', 'Evelyn', 'Arthur', 'Beatrice', 'Julian', 'Helena'];
}

function makeControlledState(roles: CharacterId[], seed = 42): BotcGameState {
  const base = createBotcGame({
    seed,
    storytellerMode: 'auto',
    seats: roles.map((_, i) => ({ id: `p${i + 1}`, name: `Player ${i + 1}`, isAI: false })),
  });
  return {
    ...base,
    players: base.players.map((p, i) => {
      const roleId = roles[i];
      const def = CHARACTERS[roleId];
      return {
        ...p,
        roleId,
        perceivedRoleId: roleId === 'drunk' ? 'empath' : roleId,
        alignment: def.alignment,
        isDrunk: roleId === 'drunk',
        isPoisoned: false,
        isProtectedByMonk: false,
        isRedHerring: false,
        alive: true,
        hasGhostVote: true,
        nightInbox: [],
      };
    }),
  };
}

describe('Blood on the Clocktower — Trouble Brewing Engine', () => {
  it('deals deterministic official role distributions (including Baron +2 Outsiders and Drunk perceived Townsfolk)', () => {
    const names = make7PlayerNames();
    const s1 = createBotcGame({
      seed: 1337,
      storytellerMode: 'auto',
      seats: names.map((name) => ({ name, isAI: false })),
    });
    const s2 = createBotcGame({
      seed: 1337,
      storytellerMode: 'auto',
      seats: names.map((name) => ({ name, isAI: false })),
    });

    expect(s1.players.map((p) => p.roleId)).toEqual(s2.players.map((p) => p.roleId));
    expect(s1.demonBluffs).toEqual(s2.demonBluffs);
    expect(s1.players.filter((p) => p.roleId === 'imp')).toHaveLength(1);
    expect(s1.demonBluffs).toHaveLength(3);

    // Verify Baron modifier across multiple seeds
    let foundBaron = false;
    let foundDrunk = false;
    for (let seed = 1; seed <= 40; seed++) {
      const g = createBotcGame({
        seed,
        storytellerMode: 'auto',
        seats: names.map((name) => ({ name, isAI: false })),
      });
      const dist = getDistribution(7);
      const hasBaron = g.players.some((p) => p.roleId === 'baron');
      const outsiders = g.players.filter((p) => CHARACTERS[p.roleId].team === 'outsider').length;
      if (hasBaron) {
        foundBaron = true;
        expect(outsiders).toBe(dist.outsiders + 2);
      } else {
        expect(outsiders).toBe(dist.outsiders);
      }
      const drunk = g.players.find((p) => p.roleId === 'drunk');
      if (drunk) {
        foundDrunk = true;
        expect(drunk.isDrunk).toBe(true);
        expect(CHARACTERS[drunk.perceivedRoleId].team).toBe('townsfolk');
        expect(g.demonBluffs).not.toContain(drunk.perceivedRoleId);
      }
    }
    expect(foundBaron).toBe(true);
    expect(foundDrunk).toBe(true);
  });

  it('delivers accurate Night 1 Evil Team & Info roles, and respects Poisoner impairment', () => {
    let state = makeControlledState([
      'empath',
      'imp',
      'poisoner',
      'chef',
      'washerwoman',
      'fortune_teller',
      'soldier',
    ]);
    // Put Red Herring on Soldier (p7)
    state.players[6].isRedHerring = true;

    // Poisoner poisons Chef (p4); Fortune Teller checks p2 (Imp) & p5 (Washerwoman)
    state = submitNightAction(state, 'p3', ['p4']);
    state = submitNightAction(state, 'p6', ['p2', 'p5']);
    for (const pid of ['p1', 'p2', 'p4', 'p5', 'p7']) {
      state = submitNightAction(state, pid, []);
    }

    expect(state.phase).toBe('night_info');

    // Imp (p2) & Poisoner (p3) receive Night 1 team briefings
    expect(state.players[1].nightInbox.some((m) => m.title.includes('Demon'))).toBe(true);
    expect(state.players[2].nightInbox.some((m) => m.title.includes('Minion'))).toBe(true);

    // Empath (p1) sits between p7 (Soldier, good) and p2 (Imp, evil) -> exactly 1 evil neighbor
    const empathMsg = state.players[0].nightInbox.find((m) => m.title.includes('Empath'));
    expect(empathMsg?.body).toContain('1 of your alive neighbors');

    // Fortune Teller (p6) checked Imp -> YES
    const ftMsg = state.players[5].nightInbox.find((m) => m.title.includes('Fortune Teller'));
    expect(ftMsg?.body).toContain('YES');

    // Chef (p4) was poisoned by Poisoner! Real adjacent evil pairs = 1 (p2 & p3), so poisoned Chef gets altered count (!== 1)
    expect(state.players[3].isPoisoned).toBe(true);
    const chefMsg = state.players[3].nightInbox.find((m) => m.title.includes('Chef'));
    expect(chefMsg?.body).not.toContain('is 1 pair');
  });

  it('protects players with Monk and Soldier, and triggers Imp Starpass to Minion on self-kill', () => {
    let state = makeControlledState([
      'monk',
      'imp',
      'scarlet_woman',
      'soldier',
      'empath',
      'slayer',
      'undertaker',
    ]);
    state.day = 2;
    state.phase = 'night_actions';

    // Night 2: Monk protects Empath (p5); Imp attacks Empath (p5) -> blocked!
    state = submitNightAction(state, 'p1', ['p5']);
    state = submitNightAction(state, 'p2', ['p5']);
    for (const pid of ['p3', 'p4', 'p5', 'p6', 'p7']) {
      state = submitNightAction(state, pid, []);
    }
    expect(state.tonightDeaths).toEqual([]);
    expect(state.players[4].alive).toBe(true);

    // Night 3: Imp kills themselves -> Starpass promotes Scarlet Woman (p3) to Imp!
    state = advanceToDawn(state);
    state = endDayToNight(state);
    expect(state.day).toBe(3);
    state = submitNightAction(state, 'p1', ['p4']);
    state = submitNightAction(state, 'p2', ['p2']); // Self-kill!
    for (const pid of ['p3', 'p4', 'p5', 'p6', 'p7']) {
      state = submitNightAction(state, pid, []);
    }
    expect(state.players[1].alive).toBe(false);
    expect(state.players[2].roleId).toBe('imp');
    expect(state.players[2].perceivedRoleId).toBe('imp');
  });

  it('handles Virgin trigger, Slayer shot, Ghost Votes, Ties clearing the Block, and Saint execution loss', () => {
    // 1. Virgin immediate execution when nominated by Townsfolk
    let sVirgin = makeControlledState(['virgin', 'chef', 'imp', 'poisoner', 'saint', 'slayer', 'empath']);
    sVirgin.phase = 'day_discussion';
    sVirgin = openNomination(sVirgin, 'p2', 'p1');
    expect(sVirgin.players[1].alive).toBe(false);
    expect(sVirgin.executionOccurredToday).toBe(true);
    expect(sVirgin.lastCutscene?.kind).toBe('virgin_trigger');

    // 2. Slayer kills Imp directly -> Good wins (no Scarlet Woman)
    let sSlayer = makeControlledState(['slayer', 'imp', 'baron', 'chef', 'empath', 'monk', 'soldier']);
    sSlayer.phase = 'day_discussion';
    sSlayer = declareSlayerShot(sSlayer, 'p1', 'p2');
    expect(sSlayer.phase).toBe('game_over');
    expect(sSlayer.winner).toBe('good');

    // 3. Dead Ghost Vote spends on YES, and tied nominations clear On The Block
    let sVote = makeControlledState(['chef', 'empath', 'saint', 'imp', 'baron', 'monk', 'soldier']);
    sVote.phase = 'day_discussion';
    sVote.players[6].alive = false; // p7 dead with 1 ghost vote (6 alive -> 3 votes needed)
    sVote = openNomination(sVote, 'p1', 'p2');
    expect(canPlayerVote(sVote, sVote.players[6])).toEqual({ allowed: true, isGhostVote: true });
    sVote = castVote(sVote, 'p1', 'yes');
    sVote = castVote(sVote, 'p4', 'yes');
    sVote = castVote(sVote, 'p7', 'yes'); // Uses ghost vote!
    sVote = tallyNominationVote(sVote);
    expect(sVote.onTheBlock).toEqual({ playerId: 'p2', votes: 3 });
    expect(sVote.players[6].hasGhostVote).toBe(false);
    expect(canPlayerVote(sVote, sVote.players[6]).allowed).toBe(false);

    // Second nomination ties at 3 votes -> clears the block!
    sVote = openNomination(sVote, 'p4', 'p3'); // Nominate Saint
    sVote = castVote(sVote, 'p4', 'yes');
    sVote = castVote(sVote, 'p5', 'yes');
    sVote = castVote(sVote, 'p1', 'yes');
    sVote = tallyNominationVote(sVote);
    expect(sVote.onTheBlock).toBeNull();

    // 4. Executing Saint loses immediately for Good!
    sVote = openNomination(sVote, 'p5', 'p3');
    // Reset wasNominatedToday for clean Saint execution test
    sVote.players[2].wasNominatedToday = false;
    sVote = openNomination(sVote, 'p5', 'p3');
    sVote = castVote(sVote, 'p4', 'yes');
    sVote = castVote(sVote, 'p5', 'yes');
    sVote = castVote(sVote, 'p1', 'yes');
    sVote = tallyNominationVote(sVote);
    expect(sVote.onTheBlock?.playerId).toBe('p3');
    sVote = endDayToNight(sVote);
    expect(sVote.phase).toBe('game_over');
    expect(sVote.winner).toBe('evil');
  });

  it('triggers Mayor 3-alive victory when Dusk falls with no execution', () => {
    let state = makeControlledState(['mayor', 'imp', 'chef', 'empath', 'baron']);
    state.phase = 'day_discussion';
    state.players[3].alive = false;
    state.players[4].alive = false;
    // Exactly 3 alive: Mayor, Imp, Chef; no one on the block
    state = endDayToNight(state);
    expect(state.phase).toBe('game_over');
    expect(state.winner).toBe('good');
    expect(state.winReason).toContain('Mayor');
  });

  it('enforces Scarlet Woman ascension when Demon is executed with 5+ players alive', () => {
    let state = makeControlledState(['imp', 'scarlet_woman', 'chef', 'empath', 'monk', 'soldier']);
    state.phase = 'day_discussion';
    state.onTheBlock = { playerId: 'p1', votes: 4 };
    state = endDayToNight(state);
    // 6 were alive before execution -> Scarlet Woman (p2) becomes the new Imp, game continues!
    expect(state.phase).toBe('night_actions');
    expect(state.players[0].alive).toBe(false);
    expect(state.players[1].roleId).toBe('imp');
    expect(state.winner).toBeNull();
  });

  it('completes deterministic multi-AI self-play matches cleanly across 5–12 players without stalling', () => {
    for (const [seed, count] of [
      [101, 5],
      [202, 7],
      [303, 9],
      [404, 12],
    ]) {
      const result = runSelfPlayMatch(seed, count);
      expect(result.phase).toBe('game_over');
      expect(result.winner === 'good' || result.winner === 'evil').toBe(true);
      // Determinism check
      const replay = runSelfPlayMatch(seed, count);
      expect(replay.winner).toBe(result.winner);
      expect(replay.day).toBe(result.day);
    }
  });
});
