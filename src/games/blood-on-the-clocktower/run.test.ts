import { describe, expect, it } from 'vitest';
import { act, chooseFor, HURRY_MS, LAST_CALL_MS, needsTeller, nextStep, seatMs, SECOND_CALL_MS, standIn, SUNRISE_MS, takeBack, tellAgain, tellByItself, tired, wantsToAct } from './run';
import { SCRIPTS } from './data';
import { createBotcGame } from './engine';
import { nowFor } from './now';
import { byId, teamOf } from './scriptCore';
import { hurryVote, scriptNominate, scriptReady, scriptVote, stillAwake, stillChoosing, wantNight } from './scriptEngine';
import { evening, NOBODY, people, town } from './testTown';
import type { BotcGameState } from './types';

describe('the town runs by itself', () => {
  it.each([[5, 0], [8, 0], [3, 4], [1, 7], [6, 6]])('gets to the end of every match with %i people and %i computer players', (persons, bots) => {
    const all = new Set<string>();
    for (const seed of [1, 2, 3]) {
      for (const script of ['trouble-brewing', 'bad-moon-rising', 'sects-and-violets'] as const) {
        const { end, did } = evening(town(seed, persons, bots, script));
        expect(end.phase).toBe('game_over');
        did.forEach((what) => all.add(what));
      }
    }
    expect([...all].sort()).toEqual(bots ? ['choose', 'count', 'dusk', 'hand', 'move', 'speak'] : ['count', 'dusk', 'hand']);
  });

  it('counts one seat at a time, and all of them', () => {
    let s = town(4, 7, 0);
    while (s.phase !== 'day_voting') s = nextStep(s, NOBODY)?.run(s) ?? people(s)!;
    for (const p of stillChoosing(s)) s = scriptVote(s, p.id, 'yes');
    expect(nextStep(s, NOBODY)?.what).toBe('count');
    s = nextStep(s, NOBODY)!.run(s);
    for (let i = 0; i < 7; i++) {
      expect(s.nomination?.counted).toBe(i);
      s = nextStep(s, NOBODY)!.run(s);
    }
    expect(s.nomination?.counted).toBe(7);
    s = nextStep(s, NOBODY)!.run(s);
    expect(s.nomination).toBeNull();
    expect(s.story?.at(-1)?.kind).toBe('counted');
  });

  it('waits for more than half of the people who are here before night falls', () => {
    let s = town(5, 6, 0);
    while (s.phase !== 'day_discussion') s = nextStep(s, NOBODY)?.run(s) ?? people(s)!;
    expect(nextStep(s, NOBODY)).toBeNull();
    for (const id of ['p1', 'p2', 'p3']) s = wantNight(s, id);
    expect(tired(s, NOBODY)).toEqual({ yes: 3, of: 6, enough: false });
    expect(nextStep(s, NOBODY)?.what).not.toBe('dusk');
    // Somebody has gone to bed for real.
    expect(nextStep(s, new Set(['p6']))?.what).toBe('dusk');
    s = wantNight(s, 'p4');
    expect(nextStep(s, NOBODY)?.what).toBe('dusk');
    // A nomination wakes the town up again, and their phones remember that they were ready.
    s = scriptNominate(s, 'p1', 'p2');
    expect(s.sleepy).toEqual([]);
    expect([...s.roused!].sort()).toEqual(['p1', 'p2', 'p3', 'p4']);
    expect(nextStep(s, NOBODY)?.what).not.toBe('dusk');
    s = wantNight(s, 'p3');
    expect(s.roused).not.toContain('p3');
  });

  it('still counts somebody who is ready and has put the phone away', () => {
    let s = morning(5, 3, 3);
    s = wantNight(wantNight(s, 'p1'), 'p2');
    expect(tired(s, NOBODY)).toEqual({ yes: 2, of: 3, enough: true });
    expect(tired(s, new Set(['p2']))).toEqual({ yes: 2, of: 3, enough: true });
    // Somebody who sleeps without a word does not hold up the others.
    expect(tired(s, new Set(['p2', 'p3']))).toEqual({ yes: 2, of: 2, enough: true });
    expect(tired(wantNight(s, 'p2', false), new Set(['p1']))).toEqual({ yes: 1, of: 3, enough: false });
  });

  /** The first day, with everybody done talking. */
  const morning = (seed: number, some: number, bots: number) => {
    let s = town(seed, some, bots);
    while (s.phase !== 'day_discussion') s = nextStep(s, NOBODY)?.run(s) ?? people(s)!;
    while (nextStep(s, NOBODY)?.what === 'speak') s = nextStep(s, NOBODY)!.run(s);
    return s;
  };

  it('gives the last voters a little more time, once somebody wants to go on', () => {
    let s = scriptNominate(morning(6, 7, 0), 'p1', 'p2');
    for (const id of ['p1', 'p2', 'p3', 'p4', 'p5']) s = scriptVote(s, id, 'no');
    expect(nextStep(s, NOBODY)).toBeNull();
    s = hurryVote(s, 'p3');
    expect(s.nomination?.hurry).toBe('p3');
    expect(hurryVote(s, 'p4')).toBe(s);
    const step = nextStep(s, NOBODY)!;
    expect([step.what, step.wait]).toEqual(['count', HURRY_MS]);
    // One of them makes it in time, and the clock goes on.
    s = scriptVote(s, 'p6', 'yes');
    expect(nextStep(s, NOBODY)?.key).toBe(step.key);
    s = nextStep(s, NOBODY)!.run(s);
    expect([s.nomination?.counted, s.nomination?.late]).toEqual([0, ['p7']]);
    while (s.nomination) s = nextStep(s, NOBODY)!.run(s);
    expect(s.story?.at(-1)).toMatchObject({ kind: 'counted', voters: ['p6'] });
  });

  it('gives a person who is the Butcher the time to nominate once more after the execution', () => {
    const seats = ['Rose', 'Max', 'Priya', 'Sam', 'Clara', 'Marcus', 'Evelyn'].map((name) => ({ name, isAI: false }));
    let s = createBotcGame({ seed: 5, scriptId: 'sects-and-violets', storytellerMode: 'auto', together: true, seats: [...seats, { name: 'Bea', isAI: false, travellerId: 'butcher' }] });
    const bea = s.players.find((p) => p.roleId === 'butcher')!.id;
    const all = s.players.map((p) => p.id);
    const others = s.players.filter((p) => p.id !== bea && teamOf(p.roleId) === 'townsfolk').map((p) => p.id);
    while (s.phase !== 'day_discussion') s = nextStep(s, NOBODY)?.run(s) ?? people(s)!;
    s = scriptNominate(s, others[0], others[1]);
    for (const id of all) s = scriptVote(s, id, 'yes');
    while (s.nomination) s = nextStep(s, NOBODY)!.run(s);
    const night = (at: BotcGameState) => { const next = all.reduce((x, id) => wantNight(x, id), at); expect(nextStep(next, NOBODY)?.what).toBe('dusk'); return nextStep(next, NOBODY)!.run(next); };
    s = night(s);
    expect([s.phase, s.executionOccurredToday, s.sleepy]).toEqual(['day_discussion', true, []]);
    expect(s.story?.at(-1)).toMatchObject({ kind: 'news', whoId: bea });
    // Nothing goes on by itself, and everybody can read why.
    expect(nextStep(s, NOBODY)).toBeNull();
    expect(nowFor(s, null, bea, true)).toMatchObject({ mine: true, title: 'You may nominate once more' });
    expect(nowFor(s, null, others[0], true)).toMatchObject({ mine: false, title: 'Bea may nominate once more' });
    expect(nowFor(s, null, null, true).title).toBe('Bea may nominate once more');
    expect(scriptNominate(s, others[2], others[3])).toBe(s);
    expect(scriptNominate(s, bea, others[2]).phase).toBe('day_voting');
    // Whoever does not want to says good night like the others.
    expect(nowFor(wantNight(s, bea), null, bea, true).title).toBe('The day is over');
    s = night(s);
    expect([s.phase, s.day]).toEqual(['night_actions', 2]);
  });

  it('hears a computer player who is accused before it counts', () => {
    let s = morning(6, 3, 4);
    const said = s.speeches.length;
    s = scriptNominate(s, 'p1', 'p5');
    for (const id of ['p1', 'p2', 'p3']) s = scriptVote(s, id, 'yes');
    expect(nextStep(s, NOBODY)?.what).toBe('speak');
    s = nextStep(s, NOBODY)!.run(s);
    expect(s.speeches.slice(said).map((x) => x.playerId)).toEqual(['p5']);
    expect(nextStep(s, NOBODY)?.what).toBe('count');
    // Nobody speaks for a person.
    let own = scriptNominate(morning(6, 3, 4), 'p1', 'p2');
    for (const id of ['p1', 'p2', 'p3']) own = scriptVote(own, id, 'no');
    expect(nextStep(own, NOBODY)?.what).toBe('count');
  });

  it('lets the sun rise although some phones are asleep, and keeps their message', () => {
    let s = town(5, 6, 0);
    while (s.phase !== 'night_info') s = people(s)!;
    const gone = new Set(['p2', 'p6']);
    for (const id of ['p1', 'p3', 'p4']) s = scriptReady(s, id);
    expect(nextStep(s, gone)).toBeNull(); // p5 is still reading.
    s = scriptReady(s, 'p5');
    const before = s.players.map((p) => p.nightInbox);
    expect(before.some((inbox) => inbox.length)).toBe(true);
    s = nextStep(s, gone)!.run(s);
    expect(s.phase).toBe('day_discussion');
    expect(s.players.map((p) => p.nightInbox)).toEqual(before);
  });

  it('does not let a whole town wait for the last reader, who finds the message in the morning, too', () => {
    let s = town(5, 6, 0);
    while (s.phase !== 'night_info') s = people(s)!;
    for (const id of ['p1', 'p2', 'p3']) s = scriptReady(s, id);
    expect(nextStep(s, NOBODY)).toBeNull();
    s = scriptReady(s, 'p4');
    const step = nextStep(s, NOBODY)!;
    expect([step.what, step.wait]).toEqual(['dawn', SUNRISE_MS]);
    // One more makes no difference to the clock.
    expect(nextStep(scriptReady(s, 'p5'), NOBODY)?.key).toBe(step.key);
    expect(step.run(scriptReady(s, 'p5')).phase).toBe('day_discussion');
  });

  it('keeps people ready for the night when only a computer player has accused somebody, and gives them time to answer', () => {
    let tried = 0;
    for (let seed = 1; seed <= 12; seed++) {
      let s = morning(seed, 4, 5);
      for (const id of ['p1', 'p2', 'p3']) s = wantNight(s, id);
      expect(nextStep(s, NOBODY)).toMatchObject(wantsToAct(s) ? { what: 'move' } : { what: 'dusk', wait: LAST_CALL_MS });
      if (!wantsToAct(s)) continue;
      s = act(s);
      if (!s.nomination) continue;
      tried++;
      expect(byId(s, s.nomination.nominatorId)?.isAI).toBe(true);
      expect(s.sleepy).toEqual(['p1', 'p2', 'p3']);
      for (const p of stillChoosing(s)) s = scriptVote(s, p.id, 'no');
      while (s.nomination) s = nextStep(s, NOBODY)!.run(s);
      // Once a day is enough.
      expect(wantsToAct(s)).toBe(false);
      expect(nextStep(s, NOBODY)).toMatchObject({ what: 'dusk', wait: SECOND_CALL_MS });
    }
    expect(tried).toBeGreaterThan(4);
  });

  it('gets to the end without somebody who left, as long as the others say so', () => {
    for (const script of ['trouble-brewing', 'bad-moon-rising', 'sects-and-violets'] as const) {
      for (const seed of [7, 8]) expect(evening(town(seed, 7, 0, script), { gone: new Set(['p2', 'p5']) }).stoodIn).toBeGreaterThan(0);
    }
  });

  it('gets through the night without a guest who has gone home, although some guests choose before everybody else', () => {
    const asked = new Set<string>();
    for (const script of ['trouble-brewing', 'bad-moon-rising', 'sects-and-violets'] as const) {
      for (const travellerId of SCRIPTS[script].travellers) {
        const seats = ['Anna', 'Ben', 'Cleo', 'Dan', 'Eva', 'Hana'].map((name, i) => ({ id: `p${i + 1}`, name, isAI: false, ...(i === 5 && { travellerId }) }));
        const start = town(3, 0, 0, script, { together: true, seats });
        if (start.v2!.prompt?.to === 'p6') asked.add(travellerId);
        // "Play again" after they have left, and the moment they are asked something on a later night.
        const tables = [start];
        evening(start, { onTable: (s) => { if (s.v2!.prompt?.to === 'p6') tables.push(s); } });
        for (const s of tables.slice(0, 4)) {
          const on = standIn(s, 'p6');
          expect(stillAwake(on).map((p) => p.id)).not.toContain('p6');
          expect(evening(on, { gone: new Set(['p6']) }).end.phase).toBe('game_over');
        }
      }
    }
    expect(asked.size).toBeGreaterThan(1);
  });

  it('plays for somebody who left until they are back, and starts nothing in their name', () => {
    let s = scriptNominate(morning(9, 6, 0), 'p1', 'p2');
    // Just this once.
    const once = chooseFor(s, 'p4');
    expect(once.nomination?.votes.p4).toBeDefined();
    expect(byId(once, 'p4')?.isAI).toBe(false);
    s = standIn(s, 'p4');
    expect(s.nomination?.votes.p4).toBeDefined();
    // But never with the one vote a dead person has left.
    const ghost = { ...s, players: s.players.map((p) => (p.id === 'p5' ? { ...p, alive: false } : p)) };
    for (const by of ['p1', 'p3']) expect(standIn({ ...ghost, nomination: { ...ghost.nomination!, nominatorId: by } }, 'p5').nomination?.votes.p5).toBe('no');
    expect(byId(s, 'p4')).toMatchObject({ isAI: true, sub: true });
    expect(standIn(s, 'p4')).toBe(s);
    for (const id of ['p1', 'p2', 'p3', 'p5', 'p6']) s = scriptVote(s, id, 'no');
    while (s.nomination) s = nextStep(s, NOBODY)!.run(s);
    // Everybody else is a person, so nobody accuses anybody, however long it stays quiet.
    expect(wantsToAct(s)).toBe(false);
    expect(nextStep(s, NOBODY)).toBeNull();
    // The town does not wait for them.
    expect(tired(s, NOBODY).of).toBe(5);
    const back = takeBack(s, 'p4');
    expect(byId(back, 'p4')?.isAI).toBe(false);
    expect(byId(back, 'p4')?.sub).toBeUndefined();
    expect(tired(back, NOBODY).of).toBe(6);
    expect(takeBack(back, 'p4')).toBe(back);
  });

  it('lets the app take over from a Storyteller who went home, whenever that is', () => {
    const waited = new Set<string>();
    for (const script of ['trouble-brewing', 'bad-moon-rising', 'sects-and-violets'] as const) {
      const start = town(11, 6, 1, script, { storytellerMode: 'human', storytellerClientId: 'st' });
      expect(needsTeller(start, NOBODY)).toBe(true);
      const tables: BotcGameState[] = [];
      evening(start, { onTable: (s) => { tables.push(s); } });
      for (let i = 0; i < tables.length - 1; i += 9) {
        const s = tables[i];
        if (needsTeller(s, NOBODY)) waited.add(s.v2!.ready ? s.phase : 'setup');
        const on = tellByItself(s);
        expect(on.storytellerMode).toBe('auto');
        expect(on.v2!.prompt?.to).not.toBe('st');
        const { end } = evening(on);
        // And back, a little later.
        const later = [on];
        evening(on, { onTable: (x) => { later.push(x); } });
        const back = tellAgain(later[Math.min(later.length - 2, 6)], 'new phone');
        expect(back).toMatchObject({ storytellerMode: 'human', storytellerClientId: 'new phone' });
        expect(evening(back).end.phase).toBe('game_over');
        expect(tellAgain(end, 'st')).toBe(end);
      }
    }
    expect(waited).toContain('setup');
  });

  it('never needs more than a quarter of a minute for a whole table', () => {
    for (let n = 5; n <= 16; n++) expect(seatMs(n) * n).toBeLessThanOrEqual(15_000);
    expect(seatMs(20) * 20).toBe(18_000);
    expect(seatMs(5)).toBe(1500);
  });
});
