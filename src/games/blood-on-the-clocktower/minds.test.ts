import { describe, expect, it } from 'vitest';
import { CHARACTERS } from './data';
import { myAbility } from './help';
import { nightEnds, whileAway } from './now';
import { nextStep, standIn } from './run';
import { aiVote, runScriptAiMove, suspicion } from './scriptAi';
import { byId, isTraveller } from './scriptCore';
import { scriptCanVote } from './scriptEngine';
import { atStake, FEW, itTakes, planScene, stillHere } from './story';
import { evening, NOBODY, people, town } from './testTown';
import { truthOf } from './truth';
import type { BotcGameState, CharacterId } from './types';

/* How computer players make up their minds, and what the town reads when it gets tight. */

const SCRIPTS = ['trouble-brewing', 'bad-moon-rising', 'sects-and-violets'] as const;
/** Every table of a few evenings, each with the one before it */
const tables: [BotcGameState, BotcGameState | null][] = [];
const ends = SCRIPTS.flatMap((script) => [21, 22, 23, 24, 25].map((seed) => evening(town(seed, 4, 4, script), { onTable: (s, before) => tables.push([s, before]) }).end));

/** A computer player who has learned that one of two others is the Chef, and somebody else who claims to be. */
function rivals(seed: number, claim: CharacterId): { s: BotcGameState; me: string; liar: string } {
  let s = town(seed, 3, 5);
  while (s.phase !== 'day_discussion' || s.aiSpokeOnDay < s.day) s = (nextStep(s, NOBODY)?.run(s) ?? people(s))!;
  const me = s.players.find((p) => p.isAI && p.alive && !isTraveller(p))!.id;
  const [liar, a, b] = s.players.filter((p) => p.id !== me && p.alive).map((p) => p.id);
  return {
    me, liar,
    s: {
      ...s,
      players: s.players.map((p) => ({
        ...p,
        publicClaim: p.id === liar ? claim : p.publicClaim === 'chef' ? null : p.publicClaim,
        ...(p.id === me && {
          roleId: 'washerwoman' as const, perceivedRoleId: 'washerwoman' as const, alignment: 'good' as const, publicClaim: 'washerwoman' as const,
          nightInbox: [{ id: 'm1', night: 1, title: 'Washerwoman', body: `${byId(s, a)!.name} or ${byId(s, b)!.name} is the Chef.`, highlightPlayerIds: [a, b], revealCharacterIds: ['chef' as const] }],
        }),
      })),
    },
  };
}

describe('computer players', () => {
  it('only accuse when they can vote, and then they mean it', () => {
    let accused = 0;
    for (const [s, before] of tables) {
      const nom = s.nomination;
      const by = byId(s, nom?.nominatorId);
      if (!nom || nom.exile || !by?.isAI || before?.nomination?.nomineeId === nom.nomineeId) continue;
      accused++;
      expect(by.butlerMasterId ?? null).toBeNull();
      if (scriptCanVote(s, by).allowed && nom.nomineeId !== by.id) expect(aiVote(s, by)).toBe('yes');
    }
    expect(accused).toBeGreaterThan(10);
  });

  it('notice when a claim does not go with what they have learned', () => {
    let caught = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { s, me, liar } = rivals(seed, 'chef');
      const other = rivals(seed, 'monk');
      const view = (t: BotcGameState) => suspicion(t, byId(t, me)!)[liar];
      expect(view(s)).toBeGreaterThan(view(other.s) + 15);
      const after = runScriptAiMove(s);
      const words = after.speeches.slice(s.speeches.length).map((x) => x.text).join(' ');
      if (after.nomination?.nominatorId !== me || after.nomination.nomineeId !== liar) continue;
      caught++;
      expect(words).toContain(`${byId(s, liar)!.name} can’t be the Chef! I learned in night 1: `);
      expect(after.nomination.reasoned).toBe(true);
    }
    expect(caught).toBeGreaterThan(0);
  });

  it('tell the town who they are at the latest when it wants them dead', () => {
    let first = 0;
    // Only four of them speak each day, so in a large town some are accused before they have said a word.
    const large: typeof tables = [];
    for (let seed = 41; seed <= 58; seed++) evening(town(seed, 3, 9), { onTable: (s, before) => large.push([s, before]) });
    for (const [s, before] of [...tables, ...large]) {
      if (!s.nomination?.defended || before?.nomination?.defended || s.nomination.exile) continue;
      const p = byId(s, s.nomination.nomineeId)!;
      expect(p.sub || isTraveller(p) || p.publicClaim).toBeTruthy();
      if (!byId(before!, p.id)!.publicClaim) first++;
    }
    expect(first).toBeGreaterThan(0);
  });
});

describe('when only a few are left', () => {
  it('the morning says so once, and never when the game is over anyway', () => {
    let mornings = 0;
    for (const s of ends) {
      const told = (s.story ?? []).filter((e) => e.kind === 'dawn' && planScene(e, s).some((x) => x.name === 'few'));
      const left = told.map((e) => stillHere(s, e.after.dead));
      mornings += left.length;
      expect(left.every((n) => n > 2 && n <= FEW)).toBe(true);
      expect(new Set(left).size).toBe(left.length);
    }
    expect(mornings).toBeGreaterThan(0);
  });

  it('everybody can read what is at stake', () => {
    const seen = new Set<number>();
    for (const [s] of tables) {
      const stake = atStake(s);
      const left = stillHere(s);
      expect(Boolean(stake)).toBe(left === 3 || left === 4);
      if (!stake) continue;
      seen.add(left);
      expect(stake.title).toBe(`Only ${left === 3 ? 'three' : 'four'} are left!`);
    }
    expect([...seen].sort()).toEqual([3, 4]);
  });

  it('a second nominee has to beat the first, and the town is told why', () => {
    const s = { ...tables[0][0], onTheBlock: { playerId: tables[0][0].players[1].id, votes: 4 } } as BotcGameState;
    const [me, whom] = s.players;
    expect(itTakes(s, 5, null)).toBe(`It takes 5 votes to beat ${whom.name}’s 4.`);
    expect(itTakes(s, 5, whom.id)).toBe('It takes 5 votes to beat your 4.');
    expect(itTakes({ ...s, onTheBlock: null }, 4, me.id)).toBe('It takes 4 votes.');
    expect(itTakes({ ...s, onTheBlock: null }, 1, me.id)).toBe('It takes 1 vote.');
  });
});

describe('late phones', () => {
  it('hear that the sun is about to rise, and the others hear for whom they wait', () => {
    const [s] = tables.find(([t]) => t.phase === 'night_info' && t.players.filter((p) => !p.isAI && !p.nightReady).length === 1)!;
    const late = s.players.find((p) => !p.isAI && !p.nightReady)!;
    const other = s.players.find((p) => !p.isAI && p.nightReady)!;
    expect(nightEnds(s, late.id, null)).toBeNull();
    expect(nightEnds(s, late.id, 20)).toMatchObject({ mine: true, text: expect.stringContaining('in 20') });
    for (const id of [other.id, null]) expect(nightEnds(s, id, 20)).toMatchObject({ mine: false, title: 'The sun rises in 20', text: expect.stringMatching(new RegExp(`^${late.name}, read your message!`)) });
  });

  it('read what the computer did for them', () => {
    let lines = 0;
    for (const seed of [31, 32, 33, 34]) {
      const start = town(seed, 4, 4);
      const gone = start.players.find((p) => !p.isAI)!.id;
      const { end } = evening(start, { gone: new Set([gone]) });
      const me = byId(end, gone)!;
      if (!me.sub) continue;
      const told = whileAway(end, me);
      lines += told.length;
      for (const x of told) expect(x).not.toMatch(/undefined|null|\bme\b/);
      expect(told.some((x) => x.includes('You have died'))).toBe((end.story ?? []).some((e) => e.id >= me.subSince! && e.after.dead.includes(gone)) && !(end.story ?? []).filter((e) => e.id < me.subSince!).at(-1)?.after.dead.includes(gone));
    }
    expect(lines).toBeGreaterThan(0);
    // Somebody who is here has nothing to catch up on.
    expect(whileAway(ends[0], ends[0].players.find((p) => !p.isAI)!)).toEqual([]);
    expect(standIn(ends[0], ends[0].players[0].id).phase).toBe('game_over');
  });
});

describe('the end story', () => {
  it('knows whose choice came to nothing', () => {
    const lost = ends.flatMap((s) => (s.chosen ?? []).filter((x) => x.lost).map((x) => ({ s, x })));
    expect(lost.length).toBeGreaterThan(0);
    for (const { s, x } of lost) {
      expect(byId(s, x.by)).toBeTruthy();
      expect(truthOf(s).some((d) => d.night && d.title === `Night ${x.day}`)).toBe(true);
    }
  });
});

describe('what somebody says who claims to be a character', () => {
  it('speaks of themselves', () => {
    for (const c of Object.keys(CHARACTERS) as CharacterId[]) {
      const said = myAbility(c);
      expect(said, c).not.toMatch(/\b[Yy]ou(r|rs|rself)?\b/);
      expect(said, c).not.toMatch(/\bI (is|are|has|was not|does)\b/);
      expect(said, c).not.toMatch(/(^|[.!?] )i\b/);
    }
  });
});
