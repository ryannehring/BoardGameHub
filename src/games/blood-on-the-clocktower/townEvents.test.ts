import { describe, expect, it } from 'vitest';
import { SCRIPTS } from './data';
import { aiAnswer, aiVote, moveHand, nextSpeaker, playScriptGame, runScriptAiMove, runScriptPrompts, runSpeaker, skipEarly } from './scriptAi';
import { byId, displayAlive, teamOf, townNow } from './scriptCore';
import { travellersFor } from './scriptData';
import {
  answerEarly,
  answerPrompt,
  countVotes,
  createScriptGame,
  handPassed,
  scriptCanVote,
  scriptDawn,
  scriptEndDay,
  scriptNominate,
  scriptReady,
  scriptTally,
  scriptVote,
  startCount,
  stillAwake,
  stillChoosing,
  wantAgain,
  wantNight,
} from './scriptEngine';
import { GUESS } from './scriptNight';
import type { BotcGameState, BotcSetupConfig, CharacterId, PromptAnswer, ScriptId, ScriptPrompt, StoryEvent } from './types';

const NAMES = 'Ada Ben Cy Dot Eve Fay Gus Hal Ida Jo Kit Lee Max Nell Oz'.split(' ');
const SCRIPT_IDS = Object.keys(SCRIPTS) as ScriptId[];

const table = (scriptId: ScriptId, seed: number, n: number, o: Partial<BotcSetupConfig> & { ai?: boolean; guests?: number } = {}): BotcSetupConfig => ({
  seed,
  storytellerMode: 'auto',
  scriptId,
  ...o,
  seats: [
    ...NAMES.slice(0, n).map((name, i) => ({ id: `p${i}`, name, isAI: o.ai ?? true })),
    ...travellersFor(scriptId).slice(0, o.guests ?? 0).map((travellerId, i) => ({ id: `t${i}`, name: `Guest${i}`, isAI: o.ai ?? true, travellerId })),
  ],
});

const newer = (s: BotcGameState, before: BotcGameState | null): StoryEvent[] =>
  (s.story ?? []).filter((e) => e.id > (before?.story?.at(-1)?.id ?? 0));

/**
 * Always the same wish of the same player for the same question, whatever else is going on. Nobody
 * asks for a player who died earlier tonight, because at the start of the night nobody knows.
 */
function wish(q: Omit<ScriptPrompt, 'id'>, s: BotcGameState): PromptAnswer {
  const day = s.day;
  const raises = q.char === 'professor' || q.char === 'bone_collector';
  const score = (id: string) => {
    let h = 2166136261;
    for (const c of `${day}|${q.to}|${q.key}|${q.char}|${id}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    return Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  };
  const best = (list: { id: string; reason?: string }[], n = 1) =>
    list.filter((o) => !o.reason && !(raises && s.v2!.shown?.[o.id])).map((o) => o.id).sort((a, b) => score(b) - score(a)).slice(0, n);
  if (q.pass && score('pass') % 3 === 0) return { pass: true };
  return {
    ...(q.players && { players: best(q.players.list, q.players.max) }),
    ...(q.characters && { character: best(q.characters.list)[0] as CharacterId }),
    ...(q.options && { option: best(q.options)[0] }),
  };
}

/** Chooses for everybody until the night, or the question of the day, is over. */
function settle(start: BotcGameState): BotcGameState {
  let s = start;
  for (let i = 0; i < 300; i++) {
    const waiting = stillAwake(s)[0];
    const q = s.v2!.prompt;
    if (waiting) s = answerEarly(s, waiting.id, wish(s.v2!.early![waiting.id].prompt, s));
    else if (q) s = answerPrompt(s, q.id, wish(q, s));
    else return s;
  }
  throw new Error('never settles');
}

/** What happens only with the characters of one script. */
const SPECIAL: Record<ScriptId, StoryEvent['kind'][]> = { 'trouble-brewing': ['shot'], 'bad-moon-rising': ['news'], 'sects-and-violets': ['news', 'cursed'] };

describe('what the whole town sees', () => {
  it.each(SCRIPT_IDS)('is told in order in %s, and every event leaves the table as it is', (scriptId) => {
    const told = new Set<string>();
    for (let seed = 1; seed <= 25; seed++) {
      let before: BotcGameState | null = null;
      const end = playScriptGame(table(scriptId, seed, 5 + (seed % 9), { guests: seed % 3 }), (s) => {
        const fresh = newer(s, before);
        fresh.forEach((e, i) => {
          told.add(e.kind);
          expect(e.id).toBeGreaterThan(i ? fresh[i - 1].id : (before?.story?.at(-1)?.id ?? 0));
        });
        const last = s.story!.at(-1)!;
        // Statuses such as a Storyteller’s change may move on later, but a new event always matches the table.
        if (fresh.length && s.phase !== 'game_over') expect({ ...last.after, block: null }).toEqual({ ...townNow(s), block: null });
        before = s;
        return s;
      });
      const kinds = end.story!.map((e) => e.kind);
      expect(kinds[0]).toBe('dusk');
      expect(kinds.at(-1)).toBe('victory');
      expect(kinds.filter((k) => k === 'victory')).toHaveLength(1);
      // Every night begins once, and every morning comes once.
      const nights = end.story!.filter((e) => e.kind === 'dusk').map((e) => e.day);
      expect(nights).toEqual(nights.map((_, i) => i + 1));
      expect(JSON.parse(JSON.stringify(end.story))).toEqual(end.story);
      // Everybody who is dead at the end was seen to die.
      const last = end.story!.at(-1)!;
      expect(last.after.dead).toEqual(end.players.filter((p) => !p.alive).map((p) => p.id));
    }
    for (const kind of ['dusk', 'dawn', 'nominated', 'counted', 'execution', 'no_execution', 'victory', ...SPECIAL[scriptId]]) expect(told).toContain(kind);
  });

  it('shows who died before a win in the middle of the night', () => {
    let nights = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const end = playScriptGame(table('trouble-brewing', seed, 6));
      const [before, win] = end.story!.slice(-2);
      if (win.kind !== 'victory' || end.log.at(-1)!.phase !== 'game_over' || !end.tonightDeaths.length || before.kind !== 'dawn') continue;
      nights++;
      expect(before.died.length).toBeGreaterThan(0);
      expect(before.after.night).toBe(false);
      for (const id of before.died) expect(before.after.dead).toContain(id);
    }
    expect(nights).toBeGreaterThan(5);
  });

  it('never tells a night death early', () => {
    for (let seed = 1; seed <= 12; seed++) {
      playScriptGame(table('bad-moon-rising', seed, 9), (s) => {
        if (s.phase.startsWith('night')) {
          const hidden = s.players.filter((p) => !p.alive && displayAlive(s, p)).map((p) => p.id);
          for (const id of hidden) expect(s.story!.at(-1)!.after.dead).not.toContain(id);
        }
        return s;
      });
    }
  });
});

describe('a night in which everybody chooses at the same time', () => {
  it.each(SCRIPT_IDS)('ends the same as asking one after the other in %s', (scriptId) => {
    let asked = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const n = 7 + (seed % 6);
      const play = (together: boolean) => {
        let s = createScriptGame(table(scriptId, seed, n, { ai: false, together, guests: seed % 3 }));
        for (let night = 0; night < 5 && s.phase !== 'game_over'; night++) {
          s = settle(s);
          if (s.phase === 'game_over') break;
          expect(s.phase).toBe('night_info');
          s = settle(scriptDawn(s));
          if (s.phase === 'day_discussion' && night < 4) s = scriptEndDay(s);
        }
        return s;
      };
      const [one, all] = [play(false), play(true)];
      asked += all.guesses?.length ?? 0;
      const facts = (s: BotcGameState) => ({
        day: s.day, winner: s.winner, reason: s.winReason, rng: s.rngState,
        players: s.players.map((p) => [p.roleId, p.alignment, p.alive, p.nightInbox.map((m) => m.body)]),
      });
      expect(facts(all), `${scriptId} ${seed}`).toEqual(facts(one));
    }
    expect(asked).toBeGreaterThan(50);
  });

  it('gives every person one thing to tap, and nobody a hint who has a choice', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = createScriptGame(table('trouble-brewing', seed, 8, { ai: false, together: true }));
      const early = s.v2!.early!;
      expect(Object.keys(early)).toEqual(s.players.map((p) => p.id));
      expect(stillAwake(s)).toHaveLength(8);
      for (const p of s.players) {
        const q = early[p.id].prompt;
        expect(q.to).toBe(p.id);
        expect(q.key === GUESS).toBe(!['poisoner', 'fortune_teller', 'butler'].includes(p.perceivedRoleId));
        expect(q.players!.list.map((o) => o.id)).toEqual(s.players.map((x) => x.id));
      }
      // The Minions know their Demon before they choose.
      for (const p of s.players.filter((x) => teamOf(x.roleId) === 'minion')) expect(p.nightInbox.map((m) => m.title)).toContain('Minion info');
      const sleeper = s.players.find((p) => early[p.id].prompt.key === GUESS)!;
      const next = answerEarly(s, sleeper.id, { players: [s.players.find((p) => p.id !== sleeper.id)!.id] });
      expect(next.guesses).toHaveLength(1);
      expect(stillAwake(next)).toHaveLength(7);
      // Once chosen, it stays.
      expect(answerEarly(next, sleeper.id, { players: [s.players.find((p) => p.id !== sleeper.id)!.id] })).toBe(next);
      expect(answerEarly(s, sleeper.id, { players: [sleeper.id] })).toBe(s);
      let done = s;
      for (const p of s.players) done = skipEarly(done, p.id);
      expect(stillAwake(done)).toEqual([]);
      expect(settle(done).phase).toBe('night_info');
    }
  });

  it('waits until every person has read their message', () => {
    let s = settle(createScriptGame(table('trouble-brewing', 3, 6, { ai: false, together: true })));
    for (const p of s.players) {
      expect(s.phase).toBe('night_info');
      s = scriptReady(s, p.id);
    }
    expect(s.phase).toBe('day_discussion');
    expect(s.story!.map((e) => e.kind)).toEqual(['dusk', 'dawn']);
  });
});

/** Day 1 of a game in which some of the seats are people. */
function morning(seed: number, n: number, people: string[]): BotcGameState {
  const config = table('trouble-brewing', seed, n, { together: true });
  config.seats.forEach((x) => (x.isAI = !people.includes(x.id!)));
  let s = createScriptGame(config);
  for (let i = 0; i < 60 && s.phase !== 'day_discussion'; i++) {
    const waiting = stillAwake(s)[0];
    s = waiting ? skipEarly(s, waiting.id) : s.v2!.prompt ? answerPrompt(s, s.v2!.prompt.id, aiAnswer(s, s.v2!.prompt)) : s.phase === 'night_info' ? scriptDawn(s) : runScriptPrompts(s);
  }
  expect(s.phase).toBe('day_discussion');
  return s;
}

describe('the hand that counts the votes', () => {
  it('goes from seat to seat and ends like a vote by a show of hands', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const start = scriptNominate(morning(seed, 7 + (seed % 5), ['p0', 'p1']), 'p0', `p${2 + (seed % 4)}`);
      // A Virgin ends the day before anybody votes.
      if (start.phase !== 'day_voting') continue;
      expect(stillChoosing(start).map((p) => p.id)).toEqual(['p0', 'p1']);
      let s = scriptVote(scriptVote(start, 'p0', 'yes'), 'p1', seed % 2 ? 'yes' : 'no');
      expect(stillChoosing(s)).toEqual([]);
      expect(moveHand(s)).toBe(s);
      s = startCount(s);
      expect(startCount(s)).toBe(s);
      const order = s.nomination!.clockOrder;
      expect(order.at(-1)).toBe(s.nomination!.nomineeId);
      const seen: string[] = [];
      for (const id of order) {
        expect(handPassed(s, id)).toBe(false);
        s = moveHand(s);
        seen.push(id);
        expect(handPassed(s, id)).toBe(true);
        expect(s.nomination!.votes[id]).toMatch(/^(yes|no)$/);
        // What the hand has passed stays as it is.
        expect(scriptCanVote(s, byId(s, id)!).allowed).toBe(false);
        expect(scriptVote(s, id, s.nomination!.votes[id] === 'yes' ? 'no' : 'yes')).toBe(s);
      }
      expect(s.phase).toBe('day_voting');
      const votes = countVotes(s);
      const yes = order.filter((id) => s.nomination!.votes[id] === 'yes');
      const byHands = scriptTally(yes.reduce((x, id) => scriptVote(x, id, 'yes'), start));
      s = moveHand(s);
      expect(s.phase).toBe('day_discussion');
      expect(s.onTheBlock).toEqual(byHands.onTheBlock);
      const told = s.story!.at(-1)!;
      expect(told).toMatchObject({ kind: 'counted', votes, whoId: start.nomination!.nomineeId });
      expect(told.kind === 'counted' && told.voters.length).toBe(yes.length);
    }
  });

  it('counts nobody who has not raised a hand', () => {
    let s = startCount(scriptNominate(morning(5, 8, ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']), 'p0', 'p3'));
    for (let i = 0; i < 9; i++) s = moveHand(s);
    expect(s.story!.at(-1)).toMatchObject({ kind: 'counted', votes: 0, voters: [], result: 'safe' });
  });

  it('lets a Butler vote only while the Master’s hand is up', () => {
    const base = scriptNominate(morning(5, 8, NAMES.slice(0, 8).map((_, i) => `p${i}`)), 'p0', 'p7');
    const butler = (masterVote?: 'yes' | 'no', masterAt = 'p5') => {
      let s: BotcGameState = JSON.parse(JSON.stringify(base));
      s.players.forEach((p) => (p.roleId = p.perceivedRoleId = p.id === 'p7' ? 'imp' : 'soldier'));
      const b = byId(s, 'p2')!;
      b.roleId = b.perceivedRoleId = 'butler';
      b.butlerMasterId = masterAt;
      s.v2!.statuses = [];
      s = scriptVote(s, 'p2', 'yes');
      if (masterVote) s = scriptVote(s, masterAt, masterVote);
      return s;
    };
    const count = (s: BotcGameState) => {
      s = startCount(s);
      for (let i = 0; i < 8; i++) s = moveHand(s);
      return s.nomination!.votes.p2;
    };
    expect(count(butler('yes'))).toBe('yes');
    expect(count(butler('no'))).toBe('no');
    expect(count(butler())).toBe('no');
    expect(count(butler('yes', 'p0'))).toBe('yes');
    // The same without the clock hand.
    expect(scriptTally(butler('no')).story!.at(-1)).toMatchObject({ votes: 0 });
    expect(scriptTally(butler('yes')).story!.at(-1)).toMatchObject({ votes: 2 });
  });
});

describe('the day', () => {
  it('has one computer player speak at a time', () => {
    for (let seed = 1; seed <= 12; seed++) {
      let s = morning(seed, 9, ['p0', 'p1']);
      const spoke: string[] = [];
      while (nextSpeaker(s)) {
        const me = nextSpeaker(s)!;
        const next = runSpeaker(s);
        expect(next.speeches).toHaveLength(s.speeches.length + 1);
        expect(next.speeches.at(-1)!.playerId).toBe(me.id);
        expect(byId(next, me.id)!.publicClaim).toBeTruthy();
        spoke.push(me.id);
        s = next;
        expect(s.phase).toBe('day_discussion');
      }
      expect(new Set(spoke).size).toBe(spoke.length);
      expect(spoke).toHaveLength(4);
      expect(s.aiSpokeOnDay).toBe(1);
      expect(runSpeaker(s)).toBe(s);
    }
  });

  it('gives liars a story that reads like a real one', () => {
    const real = new Set<string>();
    const made = new Set<string>();
    const shape = (text: string) => NAMES.reduce((t, n) => t.replaceAll(new RegExp(`\\b${n}\\b`, 'g'), 'N'), text).replace(/is the [A-Z][a-z]+( [A-Z][a-z]+)?/g, 'is the C').replace(/\d/g, '#');
    for (let seed = 1; seed <= 60; seed++) {
      playScriptGame(table('trouble-brewing', seed, 10), (s) => {
        for (const x of s.speeches) {
          const p = byId(s, x.playerId)!;
          if (!/Night \d/.test(x.text)) continue;
          (p.alignment === 'evil' ? made : real).add(shape(x.text));
        }
        return s;
      });
    }
    expect(made.size).toBeGreaterThan(4);
    for (const text of made) {
      const role = /I’m the ([A-Za-z ]+)\./.exec(text)?.[1];
      expect([...real].some((t) => t.includes(`I’m the ${role}.`)), text).toBe(true);
    }
    expect([...real, ...made].join()).not.toMatch(/undefined|null|NaN/);
  });

  it('leaves the vote open when a computer player nominates', () => {
    let seen = 0;
    for (let seed = 1; seed <= 20; seed++) {
      let s = morning(seed, 8, ['p0', 'p1']);
      for (let i = 0; i < 6 && s.phase === 'day_discussion'; i++) {
        const next = runScriptAiMove(s);
        if (next === s) break;
        s = next;
      }
      if (s.phase !== 'day_voting') continue;
      seen++;
      expect(s.nomination!.votes).toEqual({});
      expect(s.story!.at(-1)!.kind).toBe('nominated');
      for (const p of s.players.filter((x) => x.isAI)) expect(aiVote(s, p)).toMatch(/^(yes|no)$/);
    }
    expect(seen).toBeGreaterThan(10);
  });

  it('remembers who is ready for the night until something happens', () => {
    let s = morning(4, 7, ['p0', 'p1', 'p2']);
    s = wantNight(wantNight(s, 'p0'), 'p1');
    expect(s.sleepy).toEqual(['p0', 'p1']);
    expect(wantNight(s, 'p0', false).sleepy).toEqual(['p1']);
    const voting = scriptNominate(s, 'p2', 'p4');
    if (voting.phase === 'day_voting') expect(voting.sleepy).toEqual([]);
    expect(scriptEndDay(s).sleepy).toEqual([]);
    expect(wantAgain(s, 'p0')).toBe(s);
    const over = wantAgain({ ...s, phase: 'game_over' }, 'p0');
    expect(over.again).toEqual(['p0']);
    expect(wantAgain(over, 'p0')).toBe(over);
  });
});
