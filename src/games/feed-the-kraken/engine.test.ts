import { describe, expect, it } from 'vitest';
import { runSingleAiStep } from './ai';
import {
  buildCultRitualDeck,
  buildNavigationDeck,
  DEFAULT_AI_NAMES,
  getMapNode,
  getMapNodes,
  getMutinyThreshold,
} from './data';
import {
  appointEmergencyNavigator,
  appointNavigationTeam,
  beginVoyageNow,
  betOf,
  betOnCourse,
  captainPickNavCard,
  canUseCharacterAbility,
  createFeedTheKrakenGame,
  eliminateMutinyTieContender,
  endsFrom,
  getActiveActors,
  getAlivePlayers,
  getEligibleConversionTargets,
  getEligibleOfficers,
  guessLeader,
  getPlayer,
  lieutenantPickNavCard,
  mayBet,
  mayJump,
  navigatorJumpOverboard,
  navigatorPlayNavCard,
  putTeamCardAway,
  resolveCabinSearch,
  resolveFeedTheKraken,
  resolveRitualConversion,
  useCharacterAbility,
  resolveRitualGunsStash,
  selectFloggingTarget,
  submitMutinyBid,
  teamsWithoutHarbor,
  turnFloggingCard,
  wantAgain,
} from './engine';
import { bestLookout } from './StoryScenes';
import type { FeedTheKrakenState, NavigationCard } from './types';

function makeCrew(count: number, allAi = false) {
  return Array.from({ length: count }, (_, i) => ({
    id: `p_${i + 1}`,
    name: DEFAULT_AI_NAMES[i],
    isAi: allAi,
  }));
}

describe('Feed the Kraken — official rules engine', () => {
  it('tells two players with the same name apart, so a pirate knows who the other one is', () => {
    const players = ['Anna', 'Ben', 'Cy', 'Anna', ''].map((name, i) => ({ id: `p_${i + 1}`, name, isAi: false }));
    expect(createFeedTheKrakenGame({ players, seed: 1 }).players.map((p) => p.name)).toEqual(['Anna', 'Ben', 'Cy', 'Anna 2', 'Sailor 5']);
  });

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

  it('lets the captain turn over one of two cards after a flogging, and neither can lie', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const st = beginVoyageNow(createFeedTheKrakenGame({ players: makeCrew(6), seed }));
      for (const target of st.players.filter((p) => p.id !== st.captainId)) {
        const atTheMast = selectFloggingTarget({ ...st, phase: 'map_flogging_target' }, target.id);
        expect(getActiveActors(atTheMast)).toEqual([target.id]);
        // Only the card of their own team can be put away.
        for (const team of ['sailor', 'pirate', 'cult'] as const) if (team !== target.faction) expect(putTeamCardAway(atTheMast, team)).toBe(atTheMast);
        const twoLeft = putTeamCardAway(atTheMast, target.faction);
        expect(getActiveActors(twoLeft)).toEqual([st.captainId]);
        expect([...twoLeft.floggingCards!, target.faction].sort()).toEqual(['cult', 'pirate', 'sailor']);
        expect(turnFloggingCard(twoLeft, 2)).toBe(twoLeft);
        for (const at of [0, 1]) {
          const after = turnFloggingCard(twoLeft, at);
          const told = getPlayer(after, target.id)!;
          expect(told.floggedNotFaction).toBe(twoLeft.floggingCards![at]);
          expect(told.floggedNotFaction).not.toBe(target.faction);
          expect(told.immuneToConversion).toBe(true);
          expect(after.floggingCards).toBeUndefined();
          expect(after.story!.find((e) => e.kind === 'flogged')).toMatchObject({ playerId: target.id, captainId: st.captainId, at });
          seen.add(`${target.faction} ${at} ${told.floggedNotFaction}`);
        }
      }
    }
    // Which card lies where is up to chance: every team, on either side, showed both others.
    expect(seen.size).toBe(12);
  });

  it('feeds the Kraken where the printed charts do: twice on the short one, three times on the long one, far in the north', () => {
    for (const [journey, times] of [['quick', 2], ['long', 3]] as const) {
      const spots = getMapNodes(journey).filter((n) => n.action === 'feed_the_kraken');
      expect(spots).toHaveLength(times);
      for (const n of spots) expect(Object.values(n.edges).some((id) => getMapNode(journey, id!).harborWinner)).toBe(true);
    }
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

describe('rest, ties and votes', () => {
  const begin = (count: number, seed = 42) => beginVoyageNow(createFeedTheKrakenGame({ players: makeCrew(count), seed }));
  const disarm: NavigationCard = { id: 'x', color: 'blue', effect: 'disarmed', title: '', description: '' };
  /** One quiet voyage with this crew: nobody votes against it, and a harmless card is played. */
  const sail = (s: FeedTheKrakenState, lt: string, nav: string, card = disarm) => {
    let st = appointNavigationTeam(s, lt, nav);
    for (const id of getActiveActors(st)) st = submitMutinyBid(st, id, 0);
    st = captainPickNavCard(st, st.pendingNav!.captainDraw[0].id);
    st = lieutenantPickNavCard(st, st.pendingNav!.lieutenantDraw[0].id);
    const options = [card, st.pendingNav!.navigatorOptions[1]];
    return navigatorPlayNavCard({ ...st, consumedActionNodes: [...getMapNodes('quick'), ...getMapNodes('long')].map((n) => n.id), pendingNav: { ...st.pendingNav!, navigatorOptions: options } }, card.id);
  };
  const resting = (s: FeedTheKrakenState) => s.players.filter((p) => p.offDuty).map((p) => p.id).sort();

  it('lets only the last crew rest: one player, from seven on two, from nine on three', () => {
    for (const [count, tired] of [[5, 1], [6, 1], [7, 2], [8, 2], [9, 3], [11, 3]]) {
      let s = begin(count);
      const captain = s.captainId;
      const [a, b, c, d] = s.players.filter((p) => p.id !== captain).map((p) => p.id);
      s = sail(s, a, b);
      expect(resting(s)).toEqual([b, a, captain].slice(0, tired).sort());
      expect(getEligibleOfficers(s).map((p) => p.id)).not.toContain(b);
      expect(getEligibleOfficers(s)).toHaveLength(count - 1 - Math.min(2, tired));
      // One voyage later it is somebody else's turn to rest.
      s = sail(s, c, d);
      expect(resting(s)).toEqual([d, c, captain].slice(0, tired).sort());
    }
  });

  it('lets a mutiny change the captain, but not who is resting', () => {
    let s = begin(7);
    const [a, b, c, d] = s.players.filter((p) => p.id !== s.captainId).map((p) => p.id);
    s = sail(s, a, b);
    s = appointNavigationTeam(s, c, d);
    for (const id of getActiveActors(s)) s = submitMutinyBid(s, id, id === b ? 2 : id === c ? 1 : 0);
    expect(s.captainId).toBe(b);
    expect(resting(s)).toEqual([a, b].sort());
    expect(getEligibleOfficers(s).map((p) => p.id)).toContain(s.players.find((p) => ![a, b].includes(p.id))!.id);
  });

  it('ignores the signs when too few people are left', () => {
    let s = begin(5);
    const [a, b, c, d] = s.players.filter((p) => p.id !== s.captainId).map((p) => p.id);
    s = { ...s, players: s.players.map((p) => ({ ...p, overboard: [c, d].includes(p.id) })) };
    s = sail(s, a, b);
    expect(resting(s)).toEqual([]);
    expect(getEligibleOfficers(s)).toHaveLength(2);
  });

  it('lets whoever was turned down pick the next one', () => {
    let s = begin(7);
    const old = s.captainId;
    const [a, b, c] = s.players.filter((p) => p.id !== old).map((p) => p.id);
    s = appointNavigationTeam(s, a, b);
    for (const id of getActiveActors(s)) s = submitMutinyBid(s, id, [a, b, c].includes(id) ? 2 : 0);
    expect(s.phase).toBe('mutiny_tiebreak');
    expect(getActiveActors(s)).toEqual([old]);
    s = eliminateMutinyTieContender(s, c);
    expect(s.captainId).toBe(old);
    expect(getActiveActors(s)).toEqual([c]);
    s = eliminateMutinyTieContender(s, a);
    expect(s.captainId).toBe(b);
    expect(s.phase).toBe('appoint_team');
    expect(s.story!.slice(-2).map((e) => e.kind === 'tie_broken' && [e.byId, e.droppedId, e.newCaptainId])).toEqual([[old, c, null], [c, a, b]]);
  });

  it('does not wait for empty bags', () => {
    const s = begin(6);
    const [a, b, c] = s.players.filter((p) => p.id !== s.captainId).map((p) => p.id);
    const poor = { ...s, players: s.players.map((p) => (p.id === c ? { ...p, guns: 0 } : p)) };
    const vote = appointNavigationTeam(poor, a, b);
    expect(vote.phase).toBe('mutiny');
    expect(vote.mutinyBids).toEqual({ [c]: 0 });
    expect(getActiveActors(vote)).not.toContain(c);
  });

  it('skips a vote nobody can win, and says so', () => {
    const s = begin(6);
    const [a, b] = s.players.filter((p) => p.id !== s.captainId).map((p) => p.id);
    // The captain's own guns don't count: the captain has no vote.
    const poor = { ...s, players: s.players.map((p) => ({ ...p, guns: p.id === a ? 2 : p.id === s.captainId ? 3 : 0 })) };
    const next = appointNavigationTeam(poor, a, b);
    expect(next.phase).toBe('nav_captain');
    expect(next.story!.at(-1)).toMatchObject({ kind: 'no_vote', guns: 2, threshold: 3 });
    expect(getPlayer(next, a)!.guns).toBe(2);
  });

  it('never makes a silenced player captain', () => {
    const s = begin(7);
    const [a, b, c] = s.players.filter((p) => p.id !== s.captainId).map((p) => p.id);
    let st: FeedTheKrakenState = { ...s, players: s.players.map((p) => (p.id === a ? { ...p, silenced: true } : p)) };
    st = appointNavigationTeam(st, b, c);
    for (const id of getActiveActors(st)) st = submitMutinyBid(st, id, id === a ? 3 : id === b ? 1 : 0);
    expect(st.captainId).toBe(b);
    expect(st.log.map((l) => l.text).join(' ')).toContain('put in more, but a silenced player can’t be captain');
  });

  it('remembers every draw for the end, chosen card first', () => {
    let s = begin(6);
    const [a, b] = s.players.filter((p) => p.id !== s.captainId).map((p) => p.id);
    s = appointNavigationTeam(s, a, b);
    for (const id of getActiveActors(s)) s = submitMutinyBid(s, id, 0);
    const [first, second] = s.pendingNav!.captainDraw;
    s = captainPickNavCard(s, second.id);
    const [left] = s.pendingNav!.lieutenantDraw;
    s = lieutenantPickNavCard(s, left.id);
    const play = s.pendingNav!.navigatorOptions[0];
    s = navigatorPlayNavCard(s, play.id);
    const key = ({ color, effect }: NavigationCard) => ({ color, effect });
    expect(s.truths).toHaveLength(1);
    expect(s.truths![0]).toMatchObject({ round: 1, captain: [key(second), key(first)], lieutenantId: a, navigatorId: b, played: key(play) });
    expect(s.truths![0].lieutenant[0]).toEqual(key(left));
  });

  it('also remembers the cards that went overboard with the navigator', () => {
    let s = begin(6);
    const [a, b] = s.players.filter((p) => p.id !== s.captainId).map((p) => p.id);
    s = appointNavigationTeam(s, a, b);
    for (const id of getActiveActors(s)) s = submitMutinyBid(s, id, 0);
    s = captainPickNavCard(s, s.pendingNav!.captainDraw[0].id);
    s = lieutenantPickNavCard(s, s.pendingNav!.lieutenantDraw[0].id);
    s = navigatorJumpOverboard(s);
    expect(s.truths).toEqual([expect.objectContaining({ navigatorId: b, played: null })]);
  });

  it('warns everybody when the next card can end the voyage', () => {
    const quiet = begin(6);
    expect(endsFrom(quiet)).toEqual({});
    expect(teamsWithoutHarbor(quiet)).toEqual([]);
    const [a, b] = quiet.players.filter((p) => p.id !== quiet.captainId).map((p) => p.id);
    const s = { ...sail({ ...quiet, shipNodeId: 'q_2w' }, a, b), consumedActionNodes: [] };
    // Blue from Corsair Current leads to the open middle, red to the pirates' doorstep.
    expect(s.shipNodeId).toBe('q_3c');
    expect(endsFrom({ ...s, shipNodeId: 'q_3ww' })).toEqual({ red: 'pirate' });
    expect(endsFrom({ ...s, shipNodeId: 'q_4w' })).toEqual({ red: 'pirate', yellow: 'cult', blue: 'cult' });
    expect(teamsWithoutHarbor({ ...s, shipNodeId: 'q_4w' })).toEqual(['sailor']);
    expect(teamsWithoutHarbor({ ...s, shipNodeId: 'q_4e' })).toEqual(['pirate']);
  });

  it('waits for the end before anybody can ask for another voyage', () => {
    const s = begin(6);
    expect(wantAgain(s, 'p_1')).toBe(s);
    const over: FeedTheKrakenState = { ...s, phase: 'game_over', winnerFaction: 'cult' };
    const once = wantAgain(over, 'p_1');
    expect(once.again).toEqual(['p_1']);
    expect(wantAgain(once, 'p_1')).toBe(once);
  });
});

describe('bets on the next color', () => {
  const steer = () => {
    let s = beginVoyageNow(createFeedTheKrakenGame({ players: makeCrew(7), seed: 5 }));
    const [a, b, ...rest] = s.players.filter((p) => p.id !== s.captainId).map((p) => p.id);
    s = appointNavigationTeam(s, a, b);
    return { voting: s, crew: [s.captainId, a, b], rest };
  };
  const vote = (s: FeedTheKrakenState) => getActiveActors(s).reduce((at, id) => submitMutinyBid(at, id, 0), s);

  it('are for everybody without a hand in the cards, even overboard, until the card lies on the table', () => {
    const { voting, crew, rest } = steer();
    expect(rest.some((id) => mayBet(voting, id))).toBe(false);
    let s = vote(voting);
    s = { ...s, players: s.players.map((p) => (p.id === rest[0] ? { ...p, overboard: true } : p)) };
    for (const id of crew) {
      expect(mayBet(s, id)).toBe(false);
      expect(betOnCourse(s, id, 'red')).toBe(s);
    }
    s = betOnCourse(betOnCourse(betOnCourse(s, rest[0], 'red'), rest[1], 'blue'), rest[0], 'yellow');
    expect([betOf(s, rest[0]), betOf(s, rest[1]), betOf(s, rest[2])]).toEqual(['yellow', 'blue', undefined]);
    expect(s.bets).toHaveLength(2);
    s = lieutenantPickNavCard(captainPickNavCard(s, s.pendingNav!.captainDraw[0].id), s.pendingNav!.lieutenantDraw[0]?.id ?? '');
    if (s.phase === 'nav_lieutenant') s = lieutenantPickNavCard(s, s.pendingNav!.lieutenantDraw[0].id);
    const card = s.pendingNav!.navigatorOptions[0];
    s = navigatorPlayNavCard(s, card.id);
    expect(s.story!.find((e) => e.kind === 'course')).toMatchObject({ bets: { [rest[0]]: 'yellow', [rest[1]]: 'blue' } });
    expect(mayBet(s, rest[1])).toBe(false);
  });

  it('find the best lookout, and nobody if nobody was right', () => {
    const { voting, rest } = steer();
    const card = (color: NavigationCard['color']): NavigationCard => ({ id: color, color, effect: 'drunk', title: '', description: '' });
    const history = (['red', 'blue', 'red'] as const).map((c, i) => ({ round: i + 1, card: card(c), captainId: voting.captainId, navigatorId: rest[2] }));
    const bets = [[1, 0, 'red'], [2, 0, 'yellow'], [3, 0, 'red'], [1, 1, 'red'], [2, 1, 'yellow']].map(([round, who, color]) => ({ round: round as number, by: rest[who as number], color: color as NavigationCard['color'] }));
    expect(bestLookout({ ...voting, playedNavHistory: history, bets })).toEqual({ names: [getPlayer(voting, rest[0])!.name], right: 2 });
    expect(bestLookout({ ...voting, playedNavHistory: history, bets: bets.filter((b) => b.color === 'yellow') })).toBeNull();
  });
});

describe('what the crew remembers about the votes', () => {
  it('writes down who put in how many guns, whether it worked or not', () => {
    let s = beginVoyageNow(createFeedTheKrakenGame({ players: makeCrew(6), seed: 42 }));
    const old = s.captainId;
    const [a, b, c, d] = s.players.filter((p) => p.id !== old).map((p) => p.id);
    s = appointNavigationTeam(s, a, b);
    for (const id of getActiveActors(s)) s = submitMutinyBid(s, id, id === c ? 1 : 0);
    expect(s.votes).toEqual([{ round: 1, captainId: old, lieutenantId: a, navigatorId: b, guns: { [c]: 1 }, won: false }]);
    let t = beginVoyageNow(createFeedTheKrakenGame({ players: makeCrew(6), seed: 42 }));
    t = appointNavigationTeam(t, a, b);
    for (const id of getActiveActors(t)) t = submitMutinyBid(t, id, id === c ? 2 : id === d ? 1 : 0);
    expect(t.votes).toEqual([{ round: 1, captainId: old, lieutenantId: a, navigatorId: b, guns: { [c]: 2, [d]: 1 }, won: true }]);
    expect(t.captainId).toBe(c);
  });
});

describe('what the table gets to see, in order', () => {
  const start = (seed = 42, count = 6) => beginVoyageNow(createFeedTheKrakenGame({ players: makeCrew(count), seed }));
  const card = (color: NavigationCard['color'], effect: NavigationCard['effect']): NavigationCard => ({
    id: `test_${color}_${effect}`, color, effect, title: 'Test', description: '',
  });
  /** A voyage whose navigator holds exactly this card and is about to play it. */
  const steering = (c: NavigationCard, over: Partial<FeedTheKrakenState> = {}): FeedTheKrakenState => {
    const st = start();
    const [lt, nav] = st.players.filter((p) => p.id !== st.captainId);
    return {
      ...st, phase: 'nav_navigator', lieutenantId: lt.id, navigatorId: nav.id,
      pendingNav: {
        captainDraw: [], captainChosen: null, lieutenantDraw: [], lieutenantChosen: null,
        navigatorOptions: [c, card('blue', 'disarmed')], playedCard: null, isEmergency: false,
      },
      ...over,
    };
  };
  const kinds = (s: FeedTheKrakenState) => (s.story ?? []).map((e) => e.kind);

  it('tells the course before the drunk captain, and each change comes with its own event', () => {
    const before = steering(card('red', 'drunk'));
    const after = navigatorPlayNavCard(before, 'test_red_drunk');
    expect(kinds(after)).toEqual(['course', 'captain_drunk']);
    const [course, drunk] = after.story!;
    expect(course.after).toEqual({ shipNodeId: after.shipNodeId });
    expect(drunk.after).toEqual({ captainId: after.captainId });
    expect(after.captainId).not.toBe(before.captainId);
    expect(drunk.id).toBeGreaterThan(course.id);
  });

  it('shows the last course before the team that wins by it', () => {
    const after = navigatorPlayNavCard(steering(card('red', 'drunk'), { shipNodeId: 'q_3ww' }), 'test_red_drunk');
    expect(after.phase).toBe('game_over');
    expect(kinds(after)).toEqual(['course', 'victory']);
    expect(after.story![1]).toMatchObject({ kind: 'victory', winner: 'pirate' });
  });

  it('shows the sacrifice before the cult wins by it, and says nothing about anybody else’s team', () => {
    const st = start(12);
    const leader = st.players.find((p) => p.initialRole === 'cult_leader')!;
    const other = st.players.find((p) => p.id !== leader.id && p.id !== st.captainId)!;
    expect(kinds(resolveFeedTheKraken({ ...st, phase: 'map_feed_kraken' }, leader.id))).toEqual(['fed', 'victory']);
    const quiet = resolveFeedTheKraken({ ...st, phase: 'map_feed_kraken' }, other.id);
    expect(quiet.story).toEqual([expect.objectContaining({ kind: 'fed', playerId: other.id, wasLeader: false })]);
  });

  it('says that there is no gun to lose, but not about a navigator who has just been fed to the Kraken', () => {
    const st = start(12);
    const [nav, food] = st.players.filter((p) => p.initialRole !== 'cult_leader' && p.id !== st.captainId);
    const broke = {
      ...st, phase: 'map_feed_kraken' as const, navigatorId: nav.id, pendingNavEffectAfterMap: 'disarmed' as const,
      players: st.players.map((p) => (p.id === nav.id ? { ...p, guns: 0 } : p)),
    };
    expect(resolveFeedTheKraken(broke, food.id).story!.slice(0, 2)).toMatchObject([{ kind: 'fed', playerId: food.id }, { kind: 'gun_change', playerId: nav.id, change: 0 }]);
    expect(kinds(resolveFeedTheKraken(broke, nav.id))).not.toContain('gun_change');
  });

  it('keeps the last one on board at the wheel, however many have jumped', () => {
    let st = steering(card('blue', 'drunk'));
    for (let i = 0; i < 80 && getAlivePlayers(st).length > 1; i++) {
      if (st.phase === 'nav_navigator') st = navigatorJumpOverboard(st);
      else if (st.phase === 'emergency_navigator') st = appointEmergencyNavigator(st, getAlivePlayers(st).find((p) => p.id !== st.captainId && p.id !== st.lieutenantId)!.id);
      else if (st.phase === 'nav_captain') st = captainPickNavCard(st, st.pendingNav!.captainDraw[0].id);
      else st = lieutenantPickNavCard(st, st.pendingNav!.lieutenantDraw[0].id);
    }
    expect(getAlivePlayers(st).map((p) => p.id)).toEqual([st.captainId]);
    st = captainPickNavCard(st, st.pendingNav!.captainDraw[0].id);
    expect([st.phase, st.navigatorId]).toEqual(['nav_navigator', st.captainId]);
    expect(mayJump(st)).toBe(false);
    expect(navigatorJumpOverboard(st)).toBe(st);
    const from = st.shipNodeId;
    expect(navigatorPlayNavCard(st, st.pendingNav!.navigatorOptions[0].id).shipNodeId).not.toBe(from);
  });

  it('never lets a captain feed themselves to the Kraken, least of all the cult leader', () => {
    const st = { ...start(12), phase: 'map_feed_kraken' as const };
    for (const p of st.players) {
      const asCaptain = { ...st, captainId: p.id };
      expect(resolveFeedTheKraken(asCaptain, p.id)).toBe(asCaptain);
    }
    // A computer in that seat finds somebody else.
    const leader = st.players.find((p) => p.initialRole === 'cult_leader')!;
    const crew = { ...st, captainId: leader.id, players: st.players.map((p) => ({ ...p, isAi: true })) };
    const after = runSingleAiStep(crew)!.nextState;
    expect(after.winnerFaction).toBeFalsy();
    expect(after.players.filter((p) => p.overboard)).toHaveLength(1);
    expect(getPlayer(after, leader.id)!.overboard).toBe(false);
  });

  it('gives and takes guns where everyone can see it', () => {
    const armed = navigatorPlayNavCard(steering(card('red', 'armed')), 'test_red_armed');
    const event = armed.story!.at(-1)!;
    expect(event).toMatchObject({ kind: 'gun_change', change: 1 });
    expect(Object.values(event.after!.guns!)).toEqual([4]);
  });

  it('counts a mutiny with every bag, and only spends guns that worked', () => {
    let st = start();
    const crew = st.players.filter((p) => p.id !== st.captainId);
    const old = st.captainId;
    st = appointNavigationTeam(st, crew[0].id, crew[1].id);
    [2, 1, 0, 0, 0].forEach((n, i) => { st = submitMutinyBid(st, crew[i].id, n); });
    expect(st.story!.at(-1)).toMatchObject({
      kind: 'mutiny', captainId: old, threshold: 3, newCaptainId: crew[0].id, tied: [],
      after: { captainId: crew[0].id, guns: { [crew[0].id]: 1, [crew[1].id]: 2 } },
    });
  });

  it('takes one guess per player and ritual, even a moment after the ritual', () => {
    const st = { ...start(), phase: 'ritual_conversion' as const };
    const [a, b, c] = st.players;
    const once = guessLeader(st, a.id, b.id);
    expect(once.guesses).toEqual([{ round: 1, by: a.id, who: b.id }]);
    expect(guessLeader(once, a.id, c.id)).toBe(once);
    expect(guessLeader(once, b.id, b.id)).toBe(once);
    const leader = st.players.find((p) => p.initialRole === 'cult_leader')!;
    const done = resolveRitualConversion(once, st.players.find((p) => p.id !== leader.id && p.faction !== 'cult')!.id);
    expect(guessLeader(done, b.id, a.id).guesses).toHaveLength(2);
    expect(guessLeader(start(), a.id, b.id).guesses).toEqual([]);
  });

  it('keeps the list short and in order through whole voyages', () => {
    for (const seed of [1001, 2002, 3003]) {
      let s = createFeedTheKrakenGame({ players: makeCrew(8, true), seed });
      for (let i = 0; i < 600 && s.phase !== 'game_over'; i++) s = runSingleAiStep(s)!.nextState;
      const ids = s.story!.map((e) => e.id);
      expect(ids.length).toBeLessThanOrEqual(8);
      expect(ids).toEqual([...ids].sort((x, y) => x - y));
      expect(s.story!.at(-1)!.kind).toBe('victory');
    }
  });
});

describe('character ability cards', () => {
  function setupWithChars() {
    let s = createFeedTheKrakenGame({
      players: makeCrew(6, false),
      journey: 'quick',
      useCharacters: true,
      seed: 99,
    });
    s = beginVoyageNow(s);
    const ids = ['bosun', 'archivist', 'chief_cook', 'quartermaster', 'lookout', 'agitator'] as const;
    s.players.forEach((p, i) => {
      p.characterId = ids[i];
      p.characterUsed = false;
    });
    return s;
  }

  it('supports Quartermaster (+1 gun) and Lookout (peek top nav card) during appoint_team, once per voyage', () => {
    let s = setupWithChars();
    const qm = s.players.find((p) => p.characterId === 'quartermaster')!;
    const lookout = s.players.find((p) => p.characterId === 'lookout')!;
    const startGuns = qm.guns;
    const topCard = s.navDeck[0];

    expect(canUseCharacterAbility(s, qm.id).allowed).toBe(true);
    s = useCharacterAbility(s, qm.id);
    expect(getPlayer(s, qm.id)!.guns).toBe(startGuns + 1);
    expect(getPlayer(s, qm.id)!.characterUsed).toBe(true);
    expect(canUseCharacterAbility(s, qm.id).allowed).toBe(false);

    expect(canUseCharacterAbility(s, lookout.id).allowed).toBe(true);
    s = useCharacterAbility(s, lookout.id);
    expect(getPlayer(s, lookout.id)!.characterUsed).toBe(true);
    const intel = s.privateIntel[lookout.id].find((x) => x.kind === 'telescope');
    expect(intel?.cards?.[0].id).toBe(topCard.id);
  });

  it('supports Bosun (swap officers), Agitator (-1 mutiny threshold), and Chief Cook (force captain step down) during mutiny', () => {
    let s = setupWithChars();
    const cap = s.captainId;
    const [lt, nav] = getEligibleOfficers(s, false);
    const bosun = s.players.find((p) => p.characterId === 'bosun')!;
    const agitator = s.players.find((p) => p.characterId === 'agitator')!;
    const cook = s.players.find((p) => p.characterId === 'chief_cook')!;

    expect(canUseCharacterAbility(s, bosun.id).allowed).toBe(false);
    s = appointNavigationTeam(s, lt.id, nav.id);
    expect(s.phase).toBe('mutiny');

    // Bosun swaps Lt & Nav
    s = useCharacterAbility(s, bosun.id);
    expect(s.lieutenantId).toBe(nav.id);
    expect(s.navigatorId).toBe(lt.id);

    // Agitator lowers mutiny threshold by 1
    s = useCharacterAbility(s, agitator.id);
    expect(s.mutinyThresholdBonus).toBe(-1);

    // Chief Cook forces captain to step down and returns to appoint_team
    s = useCharacterAbility(s, cook.id);
    expect(s.captainId).not.toBe(cap);
    expect(s.phase).toBe('appoint_team');
    expect(s.mutinyThresholdBonus).toBe(0);
  });

  it('supports Archivist redrawing 2 navigation cards on their navigation draw', () => {
    let s = setupWithChars();
    const cap = getPlayer(s, s.captainId)!;
    cap.characterId = 'archivist';
    cap.characterUsed = false;
    const [lt, nav] = getEligibleOfficers(s, false);
    s = appointNavigationTeam(s, lt.id, nav.id);
    // Pass mutiny with 0 guns
    for (const p of s.players.filter((x) => x.id !== s.captainId && !(x.id in s.mutinyBids))) {
      s = submitMutinyBid(s, p.id, 0);
    }
    expect(s.phase).toBe('nav_captain');
    const oldIds = s.pendingNav!.captainDraw.map((c) => c.id);
    s = useCharacterAbility(s, cap.id);
    const newIds = s.pendingNav!.captainDraw.map((c) => c.id);
    expect(newIds).toHaveLength(2);
    expect(newIds).not.toEqual(oldIds);
    expect(getPlayer(s, cap.id)!.characterUsed).toBe(true);
  });
});
