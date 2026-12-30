import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { hurryRitual, runSingleAiStep } from './ai';
import { chartTour } from './ChartTour';
import { CREW_AVATARS, getMapNodes } from './data';
import { createFeedTheKrakenGame, getActiveActors, getPlayer } from './engine';
import { nowFor } from './now';
import { applyEvent, bagOrder, captionOf, planScene, recapOf, tapsOf, type Story } from './story';
import { lettersFor, RoleCard } from './Secrets';
import type { FeedTheKrakenState, StoryEvent } from './types';

/** Plays whole matches between computer players and hands over every table on the way. */
function voyages(seeds: number[], onTable: (s: FeedTheKrakenState, before: FeedTheKrakenState | null) => void) {
  for (const seed of seeds) {
    const count = 5 + (seed % 7);
    let s = createFeedTheKrakenGame({
      players: Array.from({ length: count }, (_, i) => ({ id: `p_${i + 1}`, name: `Sailor ${i + 1}`, isAi: true, avatarId: CREW_AVATARS[i].id })),
      journey: count > 7 ? 'long' : 'quick', seed,
    });
    onTable(s, null);
    for (let i = 0; i < 2000 && s.phase !== 'game_over'; i++) {
      const next = runSingleAiStep(s)!.nextState;
      onTable(next, s);
      s = next;
    }
    expect(s.phase).toBe('game_over');
  }
}

const seeds = Array.from({ length: 28 }, (_, i) => i + 1);

describe('the story every screen tells', () => {
  it('has words for every step of every event, in good English and from every seat', () => {
    const told = new Set<string>();
    const bad = /\b[Yy]ou (is|has|was|gets|loses|stays|chooses|walks|refuses|sees|knows|searches|feeds|picks|crosses|turns|puts|takes|names)\b|(?<!and )\bSailor \d+ (are|have|get|lose|stay|walk|refuse|see|know|search|feed|cross|turn)\b|undefined|null|NaN|\b1 (guns|cards)\b/;
    voyages(seeds, (s, before) => {
      if (!before) return;
      const from = before.story?.at(-1)?.id ?? 0;
      for (const e of (s.story ?? []).filter((x) => x.id > from)) {
        told.add(e.kind);
        for (const meId of [null, 'p_1', 'p_2', 'p_3']) {
          const line = recapOf(e, s, meId);
          if (line === null) continue;
          expect(line).toMatch(/[.!?”]$/);
          expect(line).not.toMatch(bad);
        }
        for (const brisk of [false, true]) {
          const steps = planScene(e, brisk, s.players.length);
          expect(steps.some((step) => step.shows)).toBe(true);
          for (const step of steps) {
            for (const meId of [null, 'p_1', 'p_2', 'p_3']) {
              for (const phones of [false, true]) {
                const words = captionOf(e, step.name, s, meId, phones);
                expect(words.title.length).toBeGreaterThan(3);
                expect(`${words.title} ${words.text ?? ''}`).not.toMatch(bad);
              }
            }
          }
        }
      }
    });
    for (const kind of ['mutiny', 'tie_broken', 'captain_drunk', 'course', 'flogged', 'ritual_done', 'fed', 'overboard', 'victory']) expect(told).toContain(kind);
  }, 90_000);

  it('stays at the old table while a tap is still stuck on the phone', () => {
    let taps = 0;
    voyages([2, 9], (s, before) => {
      if (!before) return;
      taps++;
      const held: Story = { event: null, step: '', busy: true, shown: before, before, held: true, untold: Infinity, skip: () => undefined };
      for (const meId of ['p_1', 'p_2', null]) expect(nowFor(s, held, meId, true)).toEqual(nowFor(before, null, meId, true));
    });
    expect(taps).toBeGreaterThan(50);
  });

  it('ends up at the table the engine has', () => {
    voyages([3, 8, 13], (s, before) => {
      if (!before) return;
      const from = before.story?.at(-1)?.id ?? 0;
      const shown = (s.story ?? []).filter((x) => x.id > from).reduce(applyEvent, before);
      expect(shown.shipNodeId).toBe(s.shipNodeId);
      expect(shown.captainId).toBe(s.captainId);
      // Guns that lie in a bag count as gone until the bags are open.
      if (!['mutiny'].includes(s.phase) && before.phase !== 'mutiny') expect(shown.players.map((p) => p.guns)).toEqual(s.players.map((p) => p.guns));
      expect(shown.players.map((p) => p.overboard)).toEqual(s.players.map((p) => p.overboard));
    });
  });

  it('opens the bags from the emptiest to the fullest', () => {
    const bids = [3, 0, 2, 1, 0].map((guns, i) => ({ playerId: `p_${i}`, name: `Sailor ${i}`, guns, silenced: false }));
    expect(bagOrder(bids).map((b) => b.guns)).toEqual([0, 0, 1, 2, 3]);
    expect(bids[0].guns).toBe(3);
  });

  it('never says who is taking part in a ritual', () => {
    let rituals = 0;
    voyages(seeds, (s) => {
      if (!s.phase.startsWith('ritual_')) return;
      rituals++;
      const words = s.players.map((p) => JSON.stringify(nowFor(s, null, p.id, true)));
      expect(new Set(words).size).toBe(1);
      // No letter may arrive before the ritual is over: only the leader would get one.
      for (const p of s.players) expect(lettersFor(s, p).filter((l) => l.round === s.round && l.title === 'What you found in the cabins')).toEqual([]);
    });
    expect(rituals).toBeGreaterThan(3);
  });

  it('counts the taps in a ritual the same way, whoever leads the cult', () => {
    let table: FeedTheKrakenState | null = null;
    voyages([4], (s) => { if (s.phase.startsWith('ritual_')) table ??= s; });
    const base = table! as FeedTheKrakenState;
    const people = ['p_1', 'p_2', 'p_3'];
    const guessed = (ids: string[]) => ids.map((by) => ({ round: base.round, by, who: 'p_4' }));
    for (const leader of ['p_1', 'p_2', 'p_3', 'p_5']) {
      const at = (phase: FeedTheKrakenState['phase'], tapped: string[]): FeedTheKrakenState => ({
        ...base, phase,
        players: base.players.map((p) => ({ ...p, isAi: !people.includes(p.id), overboard: false, initialRole: p.id === leader ? 'cult_leader' : 'sailor' })),
        guesses: guessed(tapped.filter((id) => id !== leader)),
        // The ritual is over as soon as the leader has tapped. Then it gets into the story, and the next round begins.
        round: phase === base.phase ? base.round : base.round + 1,
        story: phase === base.phase ? base.story : [...(base.story ?? []), { id: 999, round: base.round, kind: 'ritual_done', ritual: 'conversion' } as StoryEvent],
      });
      expect(tapsOf(at(base.phase, []))).toEqual({ done: 0, of: 3 });
      // Two have tapped. Which of the three is still missing could be anybody.
      expect(tapsOf(at(base.phase, people.filter((id) => id !== (leader === 'p_5' ? 'p_3' : leader))))).toEqual({ done: 2, of: 3 });
      expect(tapsOf(at('appoint_team', people))).toEqual({ done: 3, of: 3 });
    }
  });

  it('goes on with a ritual when somebody has left, whoever that was', () => {
    let rituals = 0;
    voyages(seeds.slice(0, 14), (s, before) => {
      if (!s.phase.startsWith('ritual_') || before?.phase === s.phase) return;
      rituals++;
      const leader = getActiveActors(s)[0];
      for (const isPerson of [() => true, (id: string) => id !== leader]) {
        const table = { ...s, players: s.players.map((p) => ({ ...p, isAi: !isPerson(p.id) })) };
        const { of } = tapsOf(table);
        expect(tapsOf(table)).toEqual({ done: 0, of });
        const next = hurryRitual(table);
        expect(next.phase.startsWith('ritual_')).toBe(false);
        expect(tapsOf(next)).toEqual({ done: of, of });
        // The leader has chosen already, and only guesses are missing: then the choice stands.
        const chosen = runSingleAiStep(table, leader)!.nextState;
        expect(hurryRitual(chosen)).toEqual({ ...chosen, hurried: s.round });
      }
    });
    expect(rituals).toBeGreaterThan(5);
  });

  it('shows teammates only to pirates during setup', () => {
    const state = createFeedTheKrakenGame({
      players: Array.from({ length: 11 }, (_, i) => ({
        id: `p_${i + 1}`,
        name: `Crew ${i + 1}`,
        isAi: false,
        avatarId: CREW_AVATARS[i].id,
      })),
      journey: 'long',
      seed: 42,
    });
    expect(state.phase).toBe('role_briefing');

    const pirates = state.players.filter((p) => p.role === 'pirate');
    const cultLeader = state.players.find((p) => p.role === 'cult_leader')!;
    const cultist = state.players.find((p) => p.role === 'cultist')!;
    const sailor = state.players.find((p) => p.role === 'sailor')!;

    for (const p of pirates) {
      const html = renderToStaticMarkup(createElement(RoleCard, { state, me: p }));
      expect(html).toContain('On your team');
      for (const mate of pirates.filter((x) => x.id !== p.id)) {
        expect(html).toContain(`<b>${mate.name}</b>`);
      }
      expect(html).not.toContain(`<b>${sailor.name}</b>`);
    }

    const leaderHtml = renderToStaticMarkup(createElement(RoleCard, { state, me: cultLeader }));
    expect(leaderHtml).not.toContain('On your team');
    expect(leaderHtml).not.toContain(`<b>${cultist.name}</b>`);

    const cultistHtml = renderToStaticMarkup(createElement(RoleCard, { state, me: cultist }));
    expect(cultistHtml).not.toContain('Your cult leader');
    expect(cultistHtml).not.toContain(`<b>${cultLeader.name}</b>`);

    const sailorHtml = renderToStaticMarkup(createElement(RoleCard, { state, me: sailor }));
    expect(sailorHtml).not.toContain('On your team');
    expect(sailorHtml).not.toContain(`<b>${cultLeader.name}</b>`);
  });

  it('never tells a pirate that the cult has recruited the other one', () => {
    let recruited = 0;
    const cards = new Map<string, string>();
    voyages(seeds, (s, before) => {
      if (!before) cards.clear();
      if (s.phase === 'role_briefing') return;
      if (s.players.some((p) => p.initialRole === 'pirate' && p.role !== 'pirate')) recruited++;
      for (const p of s.players.filter((x) => x.role === 'pirate')) {
        const card = renderToStaticMarkup(createElement(RoleCard, { state: s, me: p }));
        expect(card).toBe(cards.get(p.id) ?? card);
        cards.set(p.id, card);
      }
    });
    expect(recruited).toBeGreaterThan(10);
  });

  it('only tells of guns that somebody on board has', () => {
    let changes = 0;
    voyages(seeds, (s, before) => {
      const from = before?.story?.at(-1)?.id ?? 0;
      for (const e of s.story ?? []) {
        if (e.id <= from || e.kind !== 'gun_change') continue;
        changes++;
        expect(getPlayer(before!, e.playerId)!.overboard).toBe(false);
      }
    });
    expect(changes).toBeGreaterThan(20);
  });

  it('sends everybody a letter after a ritual, so that a letter means nothing', () => {
    let seen = 0;
    voyages(seeds, (s, before) => {
      const done = (s.story ?? []).find((e): e is Extract<StoryEvent, { kind: 'ritual_done' }> => e.kind === 'ritual_done' && !(before?.story ?? []).some((b) => b.id === e.id));
      if (!done) return;
      seen++;
      for (const p of s.players) expect(lettersFor(s, p).filter((l) => l.round === done.round).length).toBeGreaterThan(0);
    });
    expect(seen).toBeGreaterThan(3);
  });
});

describe('the tour of the chart', () => {
  it('tells the truth about both charts', () => {
    for (const journey of ['quick', 'long'] as const) {
      const state = createFeedTheKrakenGame({
        players: CREW_AVATARS.slice(0, 5).map((a, i) => ({ id: `p_${i + 1}`, name: `Sailor ${i + 1}`, isAi: true, avatarId: a.id })),
        journey, seed: 3,
      });
      const stops = chartTour(state);
      expect(stops.map((s) => s.spot)).toEqual(['ship', 'sailor', 'pirate', 'cult', 'stops']);
      for (const stop of stops) {
        expect(`${stop.title} ${stop.text}`).not.toMatch(/undefined|null/);
        expect(stop.art).toMatch(/\.webp$/);
      }
      const nodes = getMapNodes(journey);
      const [start, sailor, pirate, cult] = [nodes.find((n) => n.id === state.shipNodeId)!, ...(['sailor', 'pirate', 'cult'] as const).map((w) => nodes.find((n) => n.harborWinner === w)!)];
      expect(sailor.x).toBeGreaterThan(start.x);
      expect(pirate.x).toBeLessThan(start.x);
      expect(cult.y).toBeLessThan(start.y);
      expect(stops[1].text).toContain(sailor.name);
      expect(stops[2].text).toContain(pirate.name);
      expect(nodes.some((n) => n.action === 'cabin_search')).toBe(true);
      expect(nodes.some((n) => n.action === 'feed_the_kraken')).toBe(true);
    }
  });
});
