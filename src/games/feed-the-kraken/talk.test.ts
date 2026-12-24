import { describe, expect, it } from 'vitest';
import { runSingleAiStep, standIn, takeBack } from './ai';
import { CREW_AVATARS } from './data';
import { createFeedTheKrakenGame, getActiveActors, getPlayer, wantAgain } from './engine';
import { talkIdeas, truthOf, whatComputersSay } from './talk';
import type { FeedTheKrakenState } from './types';

const PEOPLE = 3;

/** Whole matches with three people at the table, all of them played by the computer. */
function voyage(seed: number, onTable: (s: FeedTheKrakenState) => void = () => {}): FeedTheKrakenState {
  const count = 5 + (seed % 7);
  let s = createFeedTheKrakenGame({
    players: Array.from({ length: count }, (_, i) => ({ id: `p_${i + 1}`, name: `Mate${i + 1}`, isAi: i >= PEOPLE, avatarId: CREW_AVATARS[i].id })),
    journey: count > 7 ? 'long' : 'quick', seed,
  });
  onTable(s);
  for (let i = 0; i < 2000 && s.phase !== 'game_over'; i++) {
    s = runSingleAiStep(s, getActiveActors(s)[0])!.nextState;
    onTable(s);
  }
  expect(s.phase).toBe('game_over');
  return s;
}

const seeds = Array.from({ length: 30 }, (_, i) => i + 1);
const colorsIn = (text: string) => [...new Set(text.toLowerCase().match(/\b(red|yellow|blue)\b/g) ?? [])];

describe('what the table talks about', () => {
  it('lets computers answer for their cards and their mutinies: sailors truthfully, one voice each, never twice the same words', () => {
    let honest = 0;
    let lies = 0;
    let reasons = 0;
    for (const seed of seeds) {
      voyage(seed, (s) => {
        const claims = whatComputersSay(s);
        expect(claims.length).toBeLessThanOrEqual(3);
        expect(new Set(claims.map((c) => c.id)).size).toBe(claims.length);
        expect(new Set(claims.map((c) => c.text)).size).toBe(claims.length);
        if (s.phase !== 'appoint_team') expect(claims).toEqual([]);
        const vote = s.votes?.at(-1);
        if (vote?.won && vote.round === s.round) {
          // Right after a mutiny, only the rebels explain themselves, and only with what everybody has seen.
          for (const { id, text } of claims) {
            expect(vote.guns[id]).toBeGreaterThan(0);
            expect(getPlayer(s, id)).toMatchObject({ isAi: true, overboard: false, silenced: false });
            expect(text).not.toMatch(/undefined|null/);
            const steered = s.playedNavHistory.filter((h) => h.navigatorId === vote.navigatorId || h.captainId === vote.captainId).map((h) => h.card.color as string);
            expect(colorsIn(text).filter((c) => !steered.includes(c))).toEqual([]);
            if (/captain|steered|together/.test(text)) reasons++;
          }
          return;
        }
        const truth = (s.truths ?? []).filter((t) => t.round === s.round - 1 && t.played).at(-1);
        for (const { id, text } of claims) {
          const p = getPlayer(s, id)!;
          expect(p.isAi && !p.overboard && !p.silenced).toBe(true);
          expect(text).not.toMatch(/undefined|null/);
          if (/cabin/.test(text)) {
            const seen = s.privateIntel[id].find((x) => x.kind === 'cabin_search' && x.round === s.round - 1)!;
            const told = /sailor/i.test(text) ? 'sailor' : /pirate/i.test(text) ? 'pirate' : 'cult';
            if (p.faction === 'sailor') expect(told).toBe(seen.revealedFaction);
            continue;
          }
          const cards = id === truth!.captainId ? truth!.captain : id === truth!.lieutenantId ? truth!.lieutenant : [truth!.captain[0], truth!.lieutenant[0], truth!.played!];
          const had = cards.filter(Boolean).map((c) => c.color);
          if (p.faction === 'sailor') {
            honest++;
            expect(colorsIn(text).filter((c) => !(had as string[]).includes(c) && !(c === 'blue' && /no blue|seen a blue/.test(text)))).toEqual([]);
          } else if (colorsIn(text).some((c) => !(had as string[]).includes(c)) || /Mine was blue|a blue one in/.test(text)) lies++;
        }
      });
    }
    expect(honest).toBeGreaterThan(30);
    expect(lies).toBeGreaterThan(0);
    expect(reasons).toBeGreaterThan(5);
  });

  it('gives shy players something to say, and only to somebody who can answer', () => {
    for (const seed of seeds.slice(0, 14)) {
      voyage(seed, (s) => {
        if (s.phase === 'game_over') return;
        for (const me of s.players.slice(0, PEOPLE)) {
          const ideas = talkIdeas(s, me);
          expect(ideas.length).toBeGreaterThan(2);
          expect(new Set(ideas).size).toBe(ideas.length);
          for (const idea of ideas) {
            expect(idea).not.toMatch(/undefined|null/);
            const asked = s.players.find((p) => idea.startsWith(`${p.name}, `));
            if (asked) expect({ idea, ai: asked.isAi, silenced: asked.silenced, me: asked.id === me.id }).toEqual({ idea, ai: false, silenced: false, me: false });
          }
        }
      });
    }
  });

  it('tells the whole truth at the end: every card that was played, and what was done in secret', () => {
    const notes = new Set<string>();
    for (const seed of seeds) {
      const s = voyage(seed);
      const rounds = truthOf(s, 'p_1');
      const played = rounds.flatMap((r) => r.turns).flatMap((t) => (t.played ? [t.played.color] : []));
      expect(played).toEqual(s.playedNavHistory.map((h) => h.card.color));
      for (const r of rounds) {
        for (const t of r.turns) if (t.played) expect([...t.captain.slice(0, 1), ...t.lieutenant.slice(0, 1)].map((c) => c.color)).toContain(t.played.color);
        for (const n of r.notes) {
          expect(n).not.toMatch(/undefined|null|You (was|is|has)|you was/);
          notes.add(n.replace(/Mate\d+|You|you/g, 'X'));
        }
      }
      const converted = s.players.filter((p) => p.role !== p.initialRole).length;
      expect(rounds.flatMap((r) => r.notes).filter((n) => /joined the cult/.test(n))).toHaveLength(converted);
    }
    expect([...notes].some((n) => /found out that/.test(n))).toBe(true);
    expect([...notes].some((n) => /telescope/.test(n))).toBe(true);
  });

  it('counts who wants another voyage once each, and only when this one is over', () => {
    const running = createFeedTheKrakenGame({ players: Array.from({ length: 5 }, (_, i) => ({ id: `p_${i + 1}`, name: `Mate${i + 1}`, isAi: i > 1, avatarId: CREW_AVATARS[i].id })), journey: 'quick', seed: 4 });
    expect(wantAgain(running, 'p_1').again ?? []).toEqual([]);
    const over = wantAgain(voyage(9), 'p_1');
    expect(over.again).toEqual(['p_1']);
    expect(wantAgain(over, 'p_1').again).toEqual(['p_1']);
    expect(wantAgain(over, 'p_2').again).toEqual(['p_1', 'p_2']);
  });
});

describe('somebody who has left', () => {
  it('is played by the computer until they are back, and nobody puts words into their mouth', () => {
    let spoke = 0;
    for (const seed of seeds.slice(0, 12)) {
      let s = createFeedTheKrakenGame({
        players: Array.from({ length: 6 }, (_, i) => ({ id: `p_${i + 1}`, name: `Mate${i + 1}`, isAi: i > 0, avatarId: CREW_AVATARS[i].id })), journey: 'quick', seed,
      });
      expect(standIn(s, 'p_2')).toBe(s);
      expect(takeBack(s, 'p_1')).toBe(s);
      s = standIn(s, 'p_1');
      expect(getPlayer(s, 'p_1')).toMatchObject({ isAi: true, sub: true });
      for (let i = 0; i < 2000 && s.phase !== 'game_over'; i++) {
        s = runSingleAiStep(s)!.nextState;
        expect(whatComputersSay(s).some((c) => c.id === 'p_1')).toBe(false);
        spoke += whatComputersSay(s).length;
      }
      expect(s.phase).toBe('game_over');
      expect(standIn(takeBack(s, 'p_1'), 'p_1').players[0].isAi).toBe(false);
      expect(takeBack(s, 'p_1').players[0]).toMatchObject({ isAi: false, sub: undefined });
    }
    expect(spoke).toBeGreaterThan(20);
  });
});
