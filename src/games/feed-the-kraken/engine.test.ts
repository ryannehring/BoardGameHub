import { describe, expect, it } from 'vitest';
import { runSingleAiStep } from './ai';
import {
  buildCultRitualDeck,
  buildNavigationDeck,
  DEFAULT_AI_NAMES,
  getMapNode,
  getMutinyThreshold,
} from './data';
import {
  appointEmergencyNavigator,
  appointNavigationTeam,
  beginVoyageNow,
  captainPickNavCard,
  createFeedTheKrakenGame,
  eliminateMutinyTieContender,
  getEligibleConversionTargets,
  getLegalFloggingChoices,
  getPlayer,
  lieutenantPickNavCard,
  navigatorJumpOverboard,
  navigatorPlayNavCard,
  resolveCabinSearch,
  resolveFeedTheKraken,
  resolveFloggingReveal,
  resolveRitualConversion,
  resolveRitualGunsStash,
  selectFloggingTarget,
  submitMutinyBid,
} from './engine';
import type { FeedTheKrakenState } from './types';

function makeCrew(count: number, allAi = false) {
  return Array.from({ length: count }, (_, i) => ({
    id: `p_${i + 1}`,
    name: DEFAULT_AI_NAMES[i],
    isAi: allAi,
  }));
}

describe('Feed the Kraken — official rules engine', () => {
  it('deals official role compositions for 5 to 11 players', () => {
    // 5 players: either 3S/1P/1CL or 2S/2P/1CL across seeds
    let saw3S1P = false;
    let saw2S2P = false;
    for (let seed = 1; seed <= 40; seed++) {
      const st = createFeedTheKrakenGame({ players: makeCrew(5), seed });
      const s = st.players.filter((p) => p.role === 'sailor').length;
      const pi = st.players.filter((p) => p.role === 'pirate').length;
      const cl = st.players.filter((p) => p.role === 'cult_leader').length;
      expect(cl).toBe(1);
      expect(s + pi).toBe(4);
      expect([2, 3]).toContain(s);
      if (s === 3 && pi === 1) saw3S1P = true;
      if (s === 2 && pi === 2) saw2S2P = true;
    }
    expect(saw3S1P).toBe(true);
    expect(saw2S2P).toBe(true);

    const expected: Record<number, [number, number, number, number]> = {
      6: [3, 2, 1, 0],
      7: [4, 2, 1, 0],
      8: [4, 3, 1, 0],
      9: [5, 3, 1, 0],
      10: [5, 4, 1, 0],
      11: [5, 4, 1, 1],
    };
    for (const [countStr, [s, pi, cl, cu]] of Object.entries(expected)) {
      const st = createFeedTheKrakenGame({ players: makeCrew(Number(countStr)), seed: 101 });
      expect(st.players.filter((p) => p.role === 'sailor').length).toBe(s);
      expect(st.players.filter((p) => p.role === 'pirate').length).toBe(pi);
      expect(st.players.filter((p) => p.role === 'cult_leader').length).toBe(cl);
      expect(st.players.filter((p) => p.role === 'cultist').length).toBe(cu);
    }
  });

  it('builds exact 19-card Quick Journey and 23-card Long Journey navigation decks + 5 cult rituals', () => {
    const quick = buildNavigationDeck('quick');
    const long = buildNavigationDeck('long');
    const rituals = buildCultRitualDeck();

    expect(quick).toHaveLength(19);
    expect(long).toHaveLength(23);
    expect(quick.filter((c) => c.effect === 'armed')).toHaveLength(0);
    expect(long.filter((c) => c.effect === 'armed')).toHaveLength(2);
    expect(long.filter((c) => c.color === 'yellow')).toHaveLength(6);
    expect(quick.filter((c) => c.color === 'yellow')).toHaveLength(5);

    expect(rituals).toHaveLength(5);
    expect(rituals.filter((r) => r.type === 'conversion')).toHaveLength(3);
    expect(rituals.filter((r) => r.type === 'guns_stash')).toHaveLength(1);
    expect(rituals.filter((r) => r.type === 'cult_cabin_search')).toHaveLength(1);

    expect(getMutinyThreshold(5)).toBe(3);
    expect(getMutinyThreshold(7)).toBe(3);
    expect(getMutinyThreshold(8)).toBe(4);
    expect(getMutinyThreshold(9)).toBe(4);
    expect(getMutinyThreshold(10)).toBe(5);
    expect(getMutinyThreshold(11)).toBe(5);
  });

  it('keeps guns on failed mutiny and discards guns + resolves ties on successful mutiny', () => {
    let st = beginVoyageNow(createFeedTheKrakenGame({ players: makeCrew(6), seed: 42 }));
    const others = st.players.filter((p) => p.id !== st.captainId);
    st = appointNavigationTeam(st, others[0].id, others[1].id);
    expect(st.phase).toBe('mutiny');

    // Failed mutiny: 2 guns total (< 3)
    st = submitMutinyBid(st, others[0].id, 1);
    st = submitMutinyBid(st, others[1].id, 1);
    st = submitMutinyBid(st, others[2].id, 0);
    st = submitMutinyBid(st, others[3].id, 0);
    st = submitMutinyBid(st, others[4].id, 0);
    expect(st.phase).toBe('nav_captain');
    expect(getPlayer(st, others[0].id)!.guns).toBe(3); // Kept!
    expect(getPlayer(st, others[1].id)!.guns).toBe(3);

    // Successful mutiny with a 2-way tie (2 guns each -> total 4 >= 3)
    let st2 = beginVoyageNow(createFeedTheKrakenGame({ players: makeCrew(6), seed: 42 }));
    const o2 = st2.players.filter((p) => p.id !== st2.captainId);
    st2 = appointNavigationTeam(st2, o2[0].id, o2[1].id);
    st2 = submitMutinyBid(st2, o2[0].id, 2);
    st2 = submitMutinyBid(st2, o2[1].id, 2);
    st2 = submitMutinyBid(st2, o2[2].id, 0);
    st2 = submitMutinyBid(st2, o2[3].id, 0);
    st2 = submitMutinyBid(st2, o2[4].id, 0);

    expect(st2.phase).toBe('mutiny_tiebreak');
    expect(st2.mutinyTiedIds).toEqual([o2[0].id, o2[1].id]);
    expect(getPlayer(st2, o2[0].id)!.guns).toBe(1); // 2 spent!
    expect(getPlayer(st2, o2[1].id)!.guns).toBe(1);

    st2 = eliminateMutinyTieContender(st2, o2[0].id);
    expect(st2.phase).toBe('appoint_team');
    expect(st2.captainId).toBe(o2[1].id);
  });

  it('handles Navigator Jump Overboard -> Emergency Navigation without Cult Leader win', () => {
    let st = beginVoyageNow(createFeedTheKrakenGame({ players: makeCrew(6), seed: 77 }));
    const leader = st.players.find((p) => p.initialRole === 'cult_leader')!;
    // Make sure leader is not Captain so they can be Navigator
    if (st.captainId === leader.id) {
      st = { ...st, captainId: st.players.find((p) => p.id !== leader.id)!.id };
    }
    const lt = st.players.find((p) => p.id !== st.captainId && p.id !== leader.id)!;
    st = appointNavigationTeam(st, lt.id, leader.id);
    for (const p of st.players.filter((x) => x.id !== st.captainId)) {
      st = submitMutinyBid(st, p.id, 0);
    }
    st = captainPickNavCard(st, st.pendingNav!.captainDraw[0].id);
    st = lieutenantPickNavCard(st, st.pendingNav!.lieutenantDraw[0].id);
    expect(st.phase).toBe('nav_navigator');

    // Cult Leader jumps overboard -> does NOT win, triggers emergency_navigator
    st = navigatorJumpOverboard(st);
    expect(st.winnerFaction).toBeNull();
    expect(st.phase).toBe('emergency_navigator');
    expect(getPlayer(st, leader.id)!.overboard).toBe(true);

    const emergency = st.players.find(
      (p) => !p.overboard && p.id !== st.captainId && p.id !== st.lieutenantId
    )!;
    st = appointEmergencyNavigator(st, emergency.id);
    expect(st.phase).toBe('nav_captain');
    expect(st.navigatorId).toBe(emergency.id);
  });

  it('enforces Cabin Search / Flogging immunity and Cult Leader Kraken sacrifice victory', () => {
    let st = beginVoyageNow(createFeedTheKrakenGame({ players: makeCrew(6), seed: 12 }));
    const nonCult = st.players.find((p) => p.faction !== 'cult' && p.id !== st.captainId)!;

    // Cabin Search makes target immune to Cult Conversion
    const afterSearch = resolveCabinSearch({ ...st, phase: 'map_cabin_search' }, nonCult.id);
    expect(getPlayer(afterSearch, nonCult.id)!.immuneToConversion).toBe(true);
    expect(getEligibleConversionTargets(afterSearch).some((p) => p.id === nonCult.id)).toBe(false);

    // Flogging requires truthful reveal
    const floggedTarget = st.players.find((p) => p.id !== st.captainId && p.id !== nonCult.id)!;
    const legalFlogs = getLegalFloggingChoices(floggedTarget);
    expect(legalFlogs).not.toContain(floggedTarget.faction);
    let flogState = selectFloggingTarget({ ...st, phase: 'map_flogging_target' }, floggedTarget.id);
    // Rejects lying
    const rejected = resolveFloggingReveal(flogState, floggedTarget.faction);
    expect(rejected.phase).toBe('map_flogging_reveal');
    flogState = resolveFloggingReveal(flogState, legalFlogs[0]);
    expect(getPlayer(flogState, floggedTarget.id)!.floggedNotFaction).toBe(legalFlogs[0]);
    expect(getPlayer(flogState, floggedTarget.id)!.immuneToConversion).toBe(true);

    // Cult Ritual Conversion converts eligible player; Cult Guns Stash gives +3 guns
    const convTarget = getEligibleConversionTargets(st)[0];
    const afterConv = resolveRitualConversion({ ...st, phase: 'ritual_conversion' }, convTarget.id);
    expect(getPlayer(afterConv, convTarget.id)!.faction).toBe('cult');
    expect(getPlayer(afterConv, convTarget.id)!.role).toBe('cultist');

    const gunsBefore = getPlayer(st, convTarget.id)!.guns;
    const afterStash = resolveRitualGunsStash(
      { ...st, phase: 'ritual_guns_stash' },
      { [convTarget.id]: 3 }
    );
    expect(getPlayer(afterStash, convTarget.id)!.guns).toBe(gunsBefore + 3);

    // Feed the Kraken on Cult Leader -> instant Cult Victory!
    const leader = st.players.find((p) => p.initialRole === 'cult_leader')!;
    const afterSacrifice = resolveFeedTheKraken({ ...st, phase: 'map_feed_kraken' }, leader.id);
    expect(afterSacrifice.phase).toBe('game_over');
    expect(afterSacrifice.winnerFaction).toBe('cult');
  });

  it('completes deterministic multi-AI self-play across 5p, 6p, 7p, 8p, 10p, and 11p without stalling', () => {
    const configs: Array<{ count: number; journey: 'quick' | 'long'; seed: number }> = [
      { count: 5, journey: 'quick', seed: 1001 },
      { count: 6, journey: 'quick', seed: 2002 },
      { count: 7, journey: 'long', seed: 3003 },
      { count: 8, journey: 'long', seed: 4004 },
      { count: 10, journey: 'long', seed: 5005 },
      { count: 11, journey: 'long', seed: 6006 },
    ];

    for (const cfg of configs) {
      let state: FeedTheKrakenState = createFeedTheKrakenGame({
        players: makeCrew(cfg.count, true),
        journey: cfg.journey,
        seed: cfg.seed,
      });

      let steps = 0;
      while (state.phase !== 'game_over' && steps < 600) {
        const res = runSingleAiStep(state);
        expect(res, `AI stalled in ${cfg.count}p ${cfg.journey} at phase ${state.phase}`).not.toBeNull();
        state = res!.nextState;
        steps++;
      }

      expect(state.phase).toBe('game_over');
      expect(['sailor', 'pirate', 'cult']).toContain(state.winnerFaction);
      const endNode = getMapNode(state.journey, state.shipNodeId);
      expect(endNode).toBeTruthy();

      // Verify exact seed replay determinism
      let replay = createFeedTheKrakenGame({
        players: makeCrew(cfg.count, true),
        journey: cfg.journey,
        seed: cfg.seed,
      });
      for (let i = 0; i < steps; i++) {
        replay = runSingleAiStep(replay)!.nextState;
      }
      expect(replay.winnerFaction).toBe(state.winnerFaction);
      expect(replay.shipNodeId).toBe(state.shipNodeId);
      expect(replay.round).toBe(state.round);
    }
  });

  it('rejects illegal appointments (self-appointment, duplicate LT/NAV, off-phase bid)', () => {
    const st = beginVoyageNow(createFeedTheKrakenGame({ players: makeCrew(6), seed: 77 }));
    const others = st.players.filter((p) => p.id !== st.captainId);

    // Captain cannot appoint self or same player twice
    expect(appointNavigationTeam(st, st.captainId, others[0].id)).toBe(st);
    expect(appointNavigationTeam(st, others[0].id, others[0].id)).toBe(st);
    // Cannot submit mutiny bid during team selection phase
    expect(submitMutinyBid(st, others[0].id, 1)).toBe(st);
  });

  it('clamps/rejects mutiny bids above available guns or from non-eligible players', () => {
    let st = beginVoyageNow(createFeedTheKrakenGame({ players: makeCrew(6), seed: 88 }));
    const others = st.players.filter((p) => p.id !== st.captainId);
    st = appointNavigationTeam(st, others[0].id, others[1].id);
    expect(st.phase).toBe('mutiny');

    // Captain cannot bid in mutiny
    expect(submitMutinyBid(st, st.captainId, 1)).toBe(st);
    // Out-of-range bid (more guns than player holds) is clamped to held guns
    const before = getPlayer(st, others[0].id)!.guns;
    const afterClamped = submitMutinyBid(st, others[0].id, before + 5);
    expect(getPlayer(afterClamped, others[0].id)!.guns).toBe(before);
    expect(afterClamped.mutinyBids[others[0].id]).toBe(before);
  });

  it('produces identical initial setups and role assignments for identical seeds', () => {
    const a = createFeedTheKrakenGame({ players: makeCrew(8), journey: 'long', seed: 12345 });
    const b = createFeedTheKrakenGame({ players: makeCrew(8), journey: 'long', seed: 12345 });
    expect(a.players.map((p) => ({ id: p.id, role: p.role, characterId: p.characterId }))).toEqual(
      b.players.map((p) => ({ id: p.id, role: p.role, characterId: p.characterId }))
    );
    expect(a.navDeck.map((c) => c.id)).toEqual(b.navDeck.map((c) => c.id));
    expect(a.ritualDeck.map((r) => r.id)).toEqual(b.ritualDeck.map((r) => r.id));
  });
});
