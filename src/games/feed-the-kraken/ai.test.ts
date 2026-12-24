import { describe, expect, it } from 'vitest';
import { runSingleAiStep } from './ai';
import { CREW_AVATARS } from './data';
import { createFeedTheKrakenGame, decideTelescopeCard, getActiveActors, getPlayer } from './engine';
import type { FeedTheKrakenState } from './types';

/** A whole voyage, everybody played by the computer. The first `people` count as persons all the same. */
function voyage(count: number, seed: number, { people = 0, onTable }: { people?: number; onTable?: (s: FeedTheKrakenState) => void } = {}): FeedTheKrakenState {
  let s = createFeedTheKrakenGame({
    players: Array.from({ length: count }, (_, i) => ({ id: `p_${i + 1}`, name: `Mate${i + 1}`, isAi: i >= people, avatarId: CREW_AVATARS[i].id })),
    journey: count > 7 ? 'long' : 'quick', seed,
  });
  for (let i = 0; i < 3000 && s.phase !== 'game_over'; i++) {
    onTable?.(s);
    s = runSingleAiStep(s, getActiveActors(s)[0])!.nextState;
  }
  expect(s.phase).toBe('game_over');
  return s;
}

const CREWS = [5, 6, 7, 8, 9, 10, 11];
/** With fewer games, pure luck would now and then look like an unfair team. */
const GAMES = 60;

describe('the computer players', () => {
  const wins = { sailor: 0, pirate: 0, cult: 0 };

  it.each(CREWS)('give every team a fair chance in a crew of %i, and keep the votes exciting', (count) => {
    const here = { sailor: 0, pirate: 0, cult: 0 };
    let mutinies = 0;
    for (let seed = 1; seed <= GAMES; seed++) {
      const s = voyage(count, seed);
      here[s.winnerFaction!]++;
      mutinies += (s.votes ?? []).filter((v) => v.won).length;
      // One navigator who refuses to steer is a hero. Three in a row are a joke.
      const jumps = (s.truths ?? []).filter((t) => !t.played).map((t) => t.round);
      expect(new Set(jumps).size).toBe(jumps.length);
    }
    for (const team of ['sailor', 'pirate', 'cult'] as const) {
      expect({ team, share: here[team] / GAMES > 0.06 && here[team] / GAMES < 0.68 }).toEqual({ team, share: true });
      wins[team] += here[team];
    }
    expect(mutinies / GAMES).toBeGreaterThan(0.25);
    expect(mutinies / GAMES).toBeLessThan(3);
  }, 90_000);

  it('let nobody run away with it over all crews together', () => {
    const games = wins.sailor + wins.pirate + wins.cult;
    expect(games).toBe(GAMES * CREWS.length);
    for (const n of Object.values(wins)) {
      expect(n / games).toBeGreaterThan(0.2);
      expect(n / games).toBeLessThan(0.48);
    }
  });

  it('see the very next card in the telescope, also when the deck is nearly empty', () => {
    let kept = 0;
    for (let seed = 1; seed <= 40; seed++) {
      let s = createFeedTheKrakenGame({
        players: Array.from({ length: 6 }, (_, i) => ({ id: `p_${i + 1}`, name: `Mate${i + 1}`, isAi: true, avatarId: CREW_AVATARS[i].id })), seed,
      });
      let next: string | null = null;
      for (let i = 0; i < 3000 && s.phase !== 'game_over'; i++) {
        // Two cards are left, and the captain hands over the telescope: before the next draw the deck is shuffled anew.
        if (s.phase === 'nav_telescope_target') s = { ...s, navDeck: s.navDeck.slice(0, 2), navDiscard: [...s.navDiscard, ...s.navDeck.slice(2)] };
        if (s.phase === 'nav_telescope_decide') {
          next = s.telescopeCard!.id;
          expect(s.navDeck[0].id).toBe(next);
          s = decideTelescopeCard(s, true);
        } else s = runSingleAiStep(s)!.nextState;
        if (!next || !s.pendingNav?.captainDraw.length) continue;
        expect(s.pendingNav.captainDraw[0].id).toBe(next);
        next = null;
        kept++;
      }
    }
    expect(kept).toBeGreaterThan(10);
  });

  it('give the people at the table something to do', () => {
    let rounds = 0;
    let idle = 0;
    for (const count of [6, 8, 11]) {
      for (let seed = 1; seed <= 25; seed++) {
        for (const h of voyage(count, seed, { people: 3 }).playedNavHistory) {
          rounds++;
          if (![h.captainId, h.lieutenantId, h.navigatorId].some((id) => ['p_1', 'p_2', 'p_3'].includes(id ?? ''))) idle++;
        }
      }
    }
    expect(idle / rounds).toBeLessThan(0.05);
  });

  it('never peek: two others swap their teams, and a sailor who can’t know it decides just the same', () => {
    const decision = (s: FeedTheKrakenState) => {
      const me = getActiveActors(s)[0];
      const next = runSingleAiStep(s, me)!.nextState;
      // Whether the cult wins by it is another matter.
      if (s.phase === 'map_feed_kraken') return next.players.find((p) => p.overboard && !getPlayer(s, p.id)!.overboard)!.id;
      return JSON.stringify([
        next.captainId, next.lieutenantId, next.navigatorId, next.mutinyBids, next.pendingActorId, next.pendingNav?.captainChosen?.id, next.pendingNav?.lieutenantChosen?.id,
        next.shipNodeId, next.players.map((p) => [p.overboard, p.silenced, p.immuneToConversion]), next.privateIntel[me]?.map((x) => x.targetPlayerId),
      ]);
    };
    const phases = new Set<string>();
    let swaps = 0;
    for (const count of [6, 8, 9]) {
      for (let seed = 1; seed <= 12; seed++) {
        voyage(count, seed, {
          onTable: (s) => {
            const me = getPlayer(s, getActiveActors(s)[0])!;
            if (me.faction !== 'sailor' || s.phase === 'role_briefing') return;
            const seen = new Set((s.privateIntel[me.id] ?? []).map((x) => x.targetPlayerId));
            const strangers = s.players.filter((p) => p.id !== me.id && !seen.has(p.id) && !p.floggedNotFaction && p.role === p.initialRole);
            const a = strangers[0];
            const b = strangers.find((p) => p.faction !== a.faction);
            if (!a || !b) return;
            const as = (p: typeof a, q: typeof a) => ({ ...p, role: q.role, initialRole: q.initialRole, faction: q.faction });
            const swapped = { ...s, players: s.players.map((p) => (p.id === a.id ? as(a, b) : p.id === b.id ? as(b, a) : p)) };
            phases.add(s.phase);
            swaps++;
            expect({ seed, phase: s.phase, same: decision(swapped) === decision(s) }).toEqual({ seed, phase: s.phase, same: true });
          },
        });
      }
    }
    expect(swaps).toBeGreaterThan(400);
    for (const phase of ['appoint_team', 'mutiny', 'nav_captain', 'nav_navigator', 'map_cabin_search', 'map_flogging_target', 'map_feed_kraken']) expect([...phases]).toContain(phase);
  });
});
