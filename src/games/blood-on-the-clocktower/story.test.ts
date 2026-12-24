import { describe, expect, it } from 'vitest';
import { boardOf, revealOrder } from './board';
import { SCRIPTS } from './data';
import { nowFor } from './now';
import { byId, isNightPhase, isTraveller, townNow } from './scriptCore';
import { travellersFor } from './scriptData';
import { handPassed, stillAwake } from './scriptEngine';
import { GUESS } from './scriptNight';
import { applyEvent, captionOf, planScene, type Story } from './story';
import { talkIdeas } from './talk';
import { evening, town } from './testTown';
import type { BotcGameState, ScriptId, ScriptPrompt, StatusType, StoryEvent } from './types';

const SCRIPT_IDS = Object.keys(SCRIPTS) as ScriptId[];
/** Rooms of all sizes, with people, computer players and Travellers. */
const evenings = (seeds: readonly number[], onTable: (s: BotcGameState, before: BotcGameState | null) => void, more: Parameters<typeof town>[4] = {}, scripts = SCRIPT_IDS) => {
  for (const script of scripts) {
    for (const seed of seeds) {
      const start = town(seed, 4 + (seed % 5), seed % 4, script, more);
      const guests = travellersFor(script).slice(0, seed % 3);
      const seats = [...start.players.map((p) => ({ name: p.name, isAI: p.isAI })), ...guests.map((travellerId, i) => ({ name: `Guest${i + 1}`, isAI: i > 0, travellerId }))];
      evening(town(seed, 2, 0, script, { ...more, seats }), { onTable });
    }
  }
};
const fresh = (s: BotcGameState, before: BotcGameState | null): StoryEvent[] => (before ? (s.story ?? []).filter((e) => e.id > (before.story?.at(-1)?.id ?? 0)) : []);

/** What a screen has in its hands while this step plays. */
const during = (e: StoryEvent, step: { name: string; shows?: boolean }, before: BotcGameState): Story => ({
  event: e, step: step.name, busy: true, before, shown: step.shows ? applyEvent(before, e) : before, held: false, untold: e.id, skip: () => {},
});

const BAD = /\b[Yy]ou (is|has|was|gets|dies|drops|points|aims|nominates|wants|takes|does)\b|undefined|null|NaN|\[object|\b1 (votes|players)\b|\b(?<twice>\w+) \k<twice>\b/;
const words = (...x: (string | undefined)[]) => x.filter(Boolean).join(' | ');

describe('the story every screen tells', () => {
  it.each(SCRIPT_IDS)('has words and a clock face for every step of every event in %s, from every seat', (script) => {
    const told = new Set<string>();
    evenings([1, 2, 3, 4, 5], (s, before) => {
      let table = before!;
      for (const e of fresh(s, before)) {
        told.add(e.kind);
        for (const brisk of [false, true]) {
          const steps = planScene(e, s, brisk);
          expect(steps.some((step) => step.shows)).toBe(true);
          for (const step of steps) {
            for (const meId of [null, 'p1', 'p2']) {
              const story = during(e, step, table);
              const { title, text } = captionOf(e, step.name, s, meId, Boolean(meId));
              expect(title.length).toBeGreaterThan(3);
              expect(words(title, text)).not.toMatch(BAD);
              const { face, seats } = boardOf(s, story, meId);
              expect(words(face.big, face.small)).toMatch(/\S/);
              expect(words(face.big, face.small)).not.toMatch(BAD);
              expect(seats).toHaveLength(s.players.length);
            }
          }
        }
        table = planScene(e, s).some((x) => x.shows) ? applyEvent(table, e) : table;
      }
    }, {}, [script]);
    for (const kind of ['dusk', 'dawn', 'nominated', 'counted', 'execution', 'no_execution', script === 'trouble-brewing' ? 'shot' : 'news', 'victory']) expect(told).toContain(kind);
  });

  it('says what is going on at every other moment, too', () => {
    evenings([6, 7, 8], (s) => {
      for (const meId of [null, 'p1', 'p3']) {
        const now = nowFor(s, null, meId, true);
        expect(now.title.length).toBeGreaterThan(3);
        expect(words(now.title, now.text)).not.toMatch(BAD);
        expect(words(boardOf(s, null, meId).face.big)).toMatch(/\S/);
      }
    });
  });

  it('ends up at the table the engine has', () => {
    evenings([1, 2, 3, 4], (s, before) => {
      const events = fresh(s, before);
      if (!events.length || s.phase === 'game_over') return;
      const shown = events.reduce(applyEvent, before!);
      const [a, b] = [townNow(shown), townNow(s)];
      expect({ dead: a.dead, ghosts: a.ghosts, day: a.day, night: a.night }).toEqual({ dead: b.dead, ghosts: b.ghosts, day: b.day, night: b.night });
    });
  });

  it('opens the characters one by one at the end, and the Demon last', () => {
    let ends = 0;
    evenings([1, 2, 3], (s, before) => {
      const e = fresh(s, before).find((x) => x.kind === 'victory');
      if (!e) return;
      ends++;
      const open = (step: string) => boardOf(s, during(e, { name: step, shows: true }, before!), null).seats.filter((x) => x.open).map((x) => x.player.id);
      expect(open('hush')).toEqual([]);
      expect(open('winner')).toEqual([]);
      const order = revealOrder(s).map((p) => p.id);
      for (let i = 0; i < order.length; i++) expect(open(`role-${i}`).sort()).toEqual(order.slice(0, i + 1).sort());
      expect(open('done')).toHaveLength(s.players.length);
      expect(boardOf(s, during(e, { name: 'hush', shows: true }, before!), null).seats.filter((x) => x.role?.real).every((x) => isTraveller(x.player))).toBe(true);
    });
    expect(ends).toBeGreaterThan(5);
  });
});

describe('what the room can overhear', () => {
  it('looks the same on every phone while everybody chooses at the same time', () => {
    let nights = 0;
    let guesses = 0;
    evenings([1, 2, 3, 4], (s) => {
      if (!s.v2!.early) return;
      nights++;
      const people = s.players.filter((p) => !p.isAI && p.id !== s.v2!.prompt?.to);
      const choosing = stillAwake(s);
      for (const group of [people.filter((p) => choosing.includes(p)), people.filter((p) => !choosing.includes(p))]) {
        // Only the names of those who are still missing are allowed to differ.
        const says = group.map((p) => JSON.stringify(nowFor(s, null, p.id, true)).replace(/Waiting for .*?\./, ''));
        expect(new Set(says).size).toBeLessThanOrEqual(1);
      }
      // Every phone shows a list to tap on, also for those who only guess.
      for (const p of choosing) {
        const q = s.v2!.early[p.id].prompt;
        if (q.key === GUESS) guesses++;
        expect((q.players ?? q.characters)?.list.length ?? q.options?.length).toBeGreaterThan(1);
      }
    });
    expect(nights).toBeGreaterThan(20);
    expect(guesses).toBeGreaterThan(5);
  });

  it('never says who is awake alone', () => {
    let alone = 0;
    evenings([1, 2, 3, 4, 5, 6], (s) => {
      const q = s.v2!.prompt;
      if (!q || q.to === 'st' || q.public || !isNightPhase(s)) return;
      alone++;
      const { name } = byId(s, q.to)!;
      for (const meId of [null, ...s.players.filter((p) => p.id !== q.to).map((p) => p.id)]) {
        const now = nowFor(s, null, meId, true);
        expect(words(now.title, now.text)).not.toContain(name);
      }
    });
    expect(alone).toBeGreaterThan(10);
  });
});

describe('a hand that does not count as one', () => {
  const ODD: [StatusType[], number, string][] = [
    [['votes3'], 3, 'The Bureaucrat made WHOSE vote count as 3.'],
    [['negative'], -1, 'The Thief made WHOSE vote count as −1.'],
    [['votes3', 'negative'], -3, 'The Thief and the Bureaucrat made WHOSE vote count as −3.'],
  ];

  it('is explained as soon as the clock hand has passed it', () => {
    let hands = 0;
    evenings([1, 2, 3], (s) => {
      const nom = s.nomination;
      if (s.phase !== 'day_voting' || nom?.counted === undefined || nom.exile) return;
      for (const p of s.players.filter((x) => nom.votes[x.id] === 'yes')) {
        for (const [types, weight, sentence] of ODD) {
          const odd: BotcGameState = { ...s, v2: { ...s.v2!, statuses: types.map((type, i) => ({ id: `x${i}`, type, playerId: p.id, sourceId: null, sourceChar: null, until: null, tied: false })) } };
          const seat = boardOf(odd, null, null).seats.find((x) => x.player.id === p.id)!;
          const said = nowFor(odd, null, null, true).text ?? '';
          if (handPassed(s, p.id)) {
            hands++;
            expect(seat.weight).toBe(weight);
            expect(said).toContain(sentence.replace('WHOSE', `${p.name}’s`));
          } else {
            // Nobody hears about it too early.
            expect(seat.weight).toBe(1);
            expect(said).not.toContain('count as');
          }
        }
      }
    });
    expect(hands).toBeGreaterThan(20);
  });
});

describe('questions', () => {
  it.each(SCRIPT_IDS)('are asked in full sentences in %s, with a suggestion the rules allow', (script) => {
    const asked = new Map<string, Omit<ScriptPrompt, 'id'>>();
    const look = (s: BotcGameState) => {
      const all = [s.v2!.prompt, ...Object.values(s.v2!.early ?? {}).map((x) => x.prompt)];
      for (const q of all) if (q) asked.set(`${q.to === 'st' ? 'st' : 'p'}|${q.title}`, q);
    };
    evenings([1, 2, 3, 4, 5, 6], look, {}, [script]);
    evenings([1, 2, 3, 4, 5, 6], look, { storytellerMode: 'human', storytellerClientId: 'st' }, [script]);
    expect(asked.size).toBeGreaterThan(24);
    for (const q of asked.values()) {
      expect(words(q.title, q.text)).not.toMatch(BAD);
      expect(q.title.length).toBeGreaterThan(1);
      expect(q.text).toMatch(/[.!?:]”?( \(\d of \d\))?$/);
      // Whoever tells the story never has to choose from scratch.
      if (q.to === 'st') expect(q.suggestion ?? null).not.toBeNull();
    }
  });
});

describe('what shy people could say', () => {
  it.each(SCRIPT_IDS)('fits the moment in %s and gives nothing away', (script) => {
    evenings([1, 2, 3], (s) => {
      if (isNightPhase(s) || s.phase === 'game_over') return;
      for (const me of s.players.filter((p) => !p.isAI)) {
        const ideas = talkIdeas(s, me);
        expect(ideas.length).toBeGreaterThan(2);
        expect(new Set(ideas).size).toBe(ideas.length);
        // The same words for everybody in the same place: they come from what the whole town knows.
        if (isTraveller(me)) continue;
        const twin = { ...me, roleId: 'imp' as const, perceivedRoleId: 'imp' as const, alignment: 'evil' as const };
        expect(talkIdeas({ ...s, players: s.players.map((p) => (p.id === me.id ? twin : p)) }, twin)).toEqual(ideas);
        for (const idea of ideas) {
          expect(idea).not.toMatch(BAD);
          const to = s.players.find((p) => idea.startsWith(`${p.name}, `));
          if (to) expect(to.isAI || to.id === me.id).toBe(false);
        }
      }
    }, {}, [script]);
  });
});
