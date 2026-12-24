import { describe, expect, it } from 'vitest';
import { runScriptAiMove } from './scriptAi';
import { byId, isNightPhase, isTraveller } from './scriptCore';
import { listeners, scriptWhisper, WHISPER_LENGTH, whisperBlock, WHISPERS_A_DAY, whispersLeft } from './scriptEngine';
import { whisperIdeas } from './talk';
import { evening, people, town } from './testTown';
import { nextStep } from './run';
import { truthOf } from './truth';
import type { BotcGameState } from './types';

/* Secret messages from phone to phone. */

/** Plays until this is true. */
function until(start: BotcGameState, ok: (s: BotcGameState) => boolean): BotcGameState {
  let s = start;
  for (let i = 0; i < 2000 && !ok(s); i++) {
    const step = nextStep(s, new Set());
    s = (step && step.wait < 45_000 ? step.run(s) : null) ?? people(s) ?? s;
  }
  if (!ok(s)) throw new Error('It never comes to that');
  return s;
}
/** All computer players have had their say. */
const quiet = (s: BotcGameState) => s.phase === 'day_discussion' && s.aiSpokeOnDay >= s.day;
const firstDay = until(town(5, 4, 4), quiet);
const [rose, max] = firstDay.players.filter((p) => !p.isAI).map((p) => p.id);
const bot = firstDay.players.find((p) => p.isAI)!.id;

describe('whispers', () => {
  it('go to one other person, a few times a day, and the town only sees that somebody whispers', () => {
    const s = scriptWhisper(firstDay, rose, max, `  ${'Trust me! '.repeat(40)}`);
    const [letter] = s.whispers!;
    expect(letter).toMatchObject({ from: rose, to: max, day: 1 });
    expect(letter.text.length).toBeLessThanOrEqual(WHISPER_LENGTH);
    expect(letter.text).toMatch(/^Trust me!/);
    const line = s.log.at(-1)!;
    expect(line).toMatchObject({ public: true, text: `${byId(s, rose)!.name} whispered something to ${byId(s, max)!.name}.` });
    expect(s.log.some((l) => l.text.includes('Trust me'))).toBe(false);
    // Nothing else about the table has changed.
    expect({ ...s, whispers: undefined, log: firstDay.log, nextId: firstDay.nextId }).toEqual({ ...firstDay, whispers: undefined });

    let all = firstDay;
    for (let i = 0; i < WHISPERS_A_DAY; i++) {
      expect(whispersLeft(all, rose)).toBe(WHISPERS_A_DAY - i);
      all = scriptWhisper(all, rose, max, `Number ${i}`);
    }
    expect(whisperBlock(all, rose)).toBe('No more today');
    expect(scriptWhisper(all, rose, max, 'One more')).toBe(all);
    expect(whisperBlock(all, max)).toBeNull();
    const next = until(all, (x) => x.phase === 'day_discussion' && x.day === 2);
    expect(whispersLeft(next, rose)).toBe(WHISPERS_A_DAY);
  });

  it('never reach a computer player, the sender, or anybody at night', () => {
    expect(listeners(firstDay, rose).some((p) => p.isAI || p.id === rose)).toBe(false);
    for (const to of [bot, rose, 'nobody']) expect(scriptWhisper(firstDay, rose, to, 'Hello')).toBe(firstDay);
    expect(scriptWhisper(firstDay, rose, max, '   ')).toBe(firstDay);
    const night = until(firstDay, (s) => isNightPhase(s));
    expect(whisperBlock(night, rose)).toBe('Not now');
    expect(scriptWhisper(night, rose, max, 'Hello')).toBe(night);
    // Somebody has been accused while the letter was on its way.
    const vote = until(firstDay, (s) => s.phase === 'day_voting');
    expect(scriptWhisper(vote, rose, max, 'Hello').whispers).toHaveLength(1);
  });

  it('are read out to everybody when the game is over', () => {
    const s = scriptWhisper(scriptWhisper(firstDay, rose, max, 'Who are you really?'), max, rose, 'The Chef.');
    const { end } = evening(s);
    const day = truthOf(end).find((d) => !d.night && d.title.endsWith('1'))!;
    const lines = day.lines.map((l) => l.text);
    expect(lines).toEqual(expect.arrayContaining([
      `${byId(s, rose)!.name} whispered to ${byId(s, max)!.name}: “Who are you really?”`,
      `${byId(s, max)!.name} whispered to ${byId(s, rose)!.name}: “The Chef.”`,
    ]));
    expect(day.lines.map((l) => l.id)).toEqual([...day.lines.map((l) => l.id)].sort((a, b) => a - b));
  });

  it('come with ideas that fit into a letter, and a neighbor catches nothing at a glance', () => {
    let mates = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = until(town(seed, 7, 0), (x) => x.phase === 'day_discussion');
      for (const me of s.players) {
        for (const to of listeners(s, me.id)) {
          const ideas = whisperIdeas(s, me, to);
          expect(ideas.length).toBeGreaterThan(2);
          for (const x of ideas) {
            expect(x.length).toBeLessThanOrEqual(WHISPER_LENGTH);
            expect(x).not.toMatch(/\bevil\b|\bDemon\b|Minion|\bteam\b|undefined|null/);
          }
          const both = !isTraveller(me) && me.alignment === 'evil' && to.alignment === 'evil';
          if (both) mates++;
          // Only those who know each other plan their lies together.
          expect(ideas.includes('Act as if you don’t trust me.')).toBe(both);
        }
      }
    }
    expect(mates).toBeGreaterThan(0);
  });

  it('make computer players curious', () => {
    let asked = 0;
    for (let seed = 1; seed <= 30; seed++) {
      let s = until(town(seed, 3, 5), quiet);
      const [a, b, c] = s.players.filter((p) => !p.isAI).map((p) => p.id);
      for (const [from, to] of [[a, b], [b, c], [c, a]]) s = scriptWhisper(s, from, to, 'Psst!');
      const after = runScriptAiMove(s);
      const words = after.speeches.slice(s.speeches.length).map((x) => x.text).join(' ');
      if (!/whispering/.test(words)) continue;
      asked++;
      expect(words).toContain(byId(after, after.nomination!.nomineeId)!.name);
      expect(byId(after, after.nomination!.nomineeId)!.isAI).toBe(false);
    }
    expect(asked).toBeGreaterThan(0);
  });
});
