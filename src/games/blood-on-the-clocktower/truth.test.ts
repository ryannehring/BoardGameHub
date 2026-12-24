import { describe, expect, it } from 'vitest';
import { byId, charName } from './scriptCore';
import { lastDeed, recapOf, whyOver } from './story';
import { evening, town } from './testTown';
import { awardsOf, truthOf } from './truth';
import type { BotcGameState, StoryEvent } from './types';

/* What the room reads when everything is over. */

const SCRIPTS = ['trouble-brewing', 'bad-moon-rising', 'sects-and-violets'] as const;
const ends: BotcGameState[] = SCRIPTS.flatMap((script) => [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => evening(town(seed, 4, 4, script)).end));

describe('the end of a match', () => {
  it('thanks whoever found the Demon, in one short line', () => {
    expect(ends.some((s) => lastDeed(s))).toBe(true);
    for (const s of ends) {
      const deed = lastDeed(s);
      const line = whyOver(s, null);
      expect(line.length).toBeGreaterThan(8);
      expect(line.length).toBeLessThan(100);
      if (!deed) continue;
      expect(s.winner).toBe('good');
      expect(line).toContain(byId(s, deed.byId)!.name);
      expect(whyOver(s, deed.byId)).toMatch(/^You/);
      expect(whyOver(s, deed.byId)).not.toContain(byId(s, deed.byId)!.name);
    }
  });

  it('claps for a hero, a detective and a liar who have earned it', () => {
    const titles = new Set<string>();
    // Nobody types anything in these matches, so evil people get their lie here.
    const lying = (s: BotcGameState): BotcGameState => ({ ...s, players: s.players.map((p) => (!p.isAI && p.alignment === 'evil' && p.roleId !== 'chef' ? { ...p, publicClaim: 'chef' } : p)) });
    for (const s of ends.map(lying)) {
      const list = awardsOf(s, null);
      expect(new Set(list.map((a) => a.title)).size).toBe(list.length);
      expect(list.some((a) => a.title === 'Hero of the town')).toBe(Boolean(lastDeed(s)));
      for (const a of list) {
        titles.add(a.title.replace(/s$/, ''));
        const about = s.players.filter((p) => a.text.includes(p.name));
        expect(about.length).toBeGreaterThan(0);
        if (a.title.startsWith('Best detective')) {
          const evil = s.players.filter((p) => p.alignment === 'evil').map((p) => p.id);
          for (const p of about) {
            expect(p.alignment).toBe('good');
            const right = (s.guesses ?? []).filter((g) => g.by === p.id && evil.includes(g.who)).length
              + (s.story ?? []).filter((e) => e.kind === 'counted' && evil.includes(e.whoId) && (e.voters.includes(p.id) || s.story!.some((x) => x.kind === 'nominated' && x.byId === p.id && x.whoId === e.whoId && x.day === e.day))).length;
            expect(a.text).toContain(right === 2 ? ' twice' : ` ${right} times`);
          }
        }
        // Computer players win nothing while people play together. Whoever found the Demon did, though.
        if (a.title !== 'Hero of the town') expect(about.every((p) => !p.isAI)).toBe(true);
        if (a.title === 'Best liar') {
          const liar = s.players.find((p) => a.text.startsWith(p.name))!;
          expect(liar.alignment).toBe('evil');
          expect(liar.publicClaim).not.toBe(liar.roleId);
          expect(a.text).toContain(charName(liar.publicClaim!));
        }
        // The same thing, on the phone of whoever it is about.
        expect(awardsOf(s, about[0].id).some((x) => /\bYou\b/.test(x.text))).toBe(true);
      }
    }
    expect([...titles].sort()).toEqual(['Best detective', 'Best liar', 'First ghost', 'Hero of the town']);
  });

  it('says a choice and what came of it only once', () => {
    let [killed, done] = [0, 0];
    for (const s of ends) {
      for (const { lines } of truthOf(s)) {
        lines.forEach(({ text }, i) => {
          const asked = /^(.+? \(.+?\)) asked about (.+)\.$/.exec(text);
          const next = lines[i + 1]?.text ?? '';
          if (/ killed (.+, the .+|themselves)\.$/.test(text)) killed++;
          if (/\) (poisoned|protected|cursed) /.test(text)) done++;
          // Everybody is told what somebody did, not that they “chose”.
          expect(text).not.toMatch(/ chose (?!the Goon|.+ as their Master)/);
          if (!asked) return;
          expect(next.startsWith(`${asked[1]} learned: `) && next.includes(asked[2])).toBe(false);
        });
      }
    }
    expect(killed).toBeGreaterThan(10);
    expect(done).toBeGreaterThan(10);
  });

  it('tells every night and day in order, in the past tense', () => {
    for (const s of ends) {
      const days = truthOf(s);
      const order = days.map((d) => Number(d.title.split(' ')[1]) * 2 + Number(!d.night));
      expect(order).toEqual([...new Set(order)].sort((a, b) => a - b));
      for (const { text } of days.flatMap((d) => d.lines)) {
        expect(text).not.toMatch(/undefined|null|\bGrimoire\b/);
        // The notes were written to one player. Here everybody reads them.
        expect(text).not.toMatch(/\b[Yy]ou(r|rs|rself)?\b/);
        // What somebody was told or asked stays as it was. Everything else has happened.
        if (!/ (learned: |asked “)/.test(text)) expect(text).not.toMatch(/ (is|are|dies|does|looks|lives|happens|points|swaps|tries) /);
      }
    }
  });
});

describe('what a phone says to whoever was not looking', () => {
  it('does not call somebody “about to die” who no longer is', () => {
    let topped = 0;
    for (const s of ends) {
      const told: readonly StoryEvent[] = s.story ?? [];
      for (const e of told) {
        if (e.kind !== 'counted' || e.result !== 'block') continue;
        const later = told.filter((x) => x.kind === 'counted' && x.id > e.id && x.day === e.day && (x.result === 'block' || x.result === 'tie'));
        const line = recapOf(e, s, null, told)!;
        expect(line.includes('about to die')).toBe(later.length === 0);
        if (later.length) topped++;
        // Before the next vote, it was true.
        expect(recapOf(e, s, null, told.filter((x) => x.id <= e.id))).toContain('about to die');
      }
    }
    expect(topped).toBeGreaterThan(0);
  });
});
