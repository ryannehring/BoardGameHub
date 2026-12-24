import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../hub/random';
import { SCRIPTS } from './data';
import { aiAnswer, playScriptGame } from './scriptAi';
import { byId, evalStatement, impairment, teamOf, works } from './scriptCore';
import { travellersFor, TRAVELLER_LIST } from './scriptData';
import {
  advance,
  answerEarly,
  answerPrompt,
  callExile,
  countVotes,
  createScriptGame,
  dayAbilities,
  endDayBlock,
  executeForMadness,
  nominationBlock,
  scriptArtist,
  scriptCanVote,
  scriptDawn,
  scriptEndDay,
  scriptGiveToken,
  scriptGossip,
  scriptJudge,
  scriptJuggle,
  scriptMatron,
  scriptNominate,
  scriptReady,
  scriptSavant,
  scriptSpeech,
  scriptTally,
  scriptVote,
  storytellerNominate,
  storytellerOverride,
} from './scriptEngine';
import { advanceToDawn, createBotcGame, declareSlayerShot } from './engine';
import type {
  BotcGameState,
  BotcSetupConfig,
  CharacterId,
  PromptAnswer,
  ScriptId,
  ScriptPrompt,
  StorytellerMode,
} from './types';

const NAMES = 'Ada Ben Cy Dot Eve Fay Gus Hal Ida Jo Kit Lee Max Nell Oz'.split(' ');

const table = (
  scriptId: ScriptId,
  seed: number,
  n: number,
  guests: number,
  storytellerMode: StorytellerMode = 'auto'
): BotcSetupConfig => {
  const own = travellersFor(scriptId);
  const all = [...own, ...TRAVELLER_LIST.map((c) => c.id).filter((c) => !own.includes(c))];
  return {
    seed,
    storytellerMode,
    scriptId,
    seats: [
      ...NAMES.slice(0, n).map((name, i) => ({ id: `p${i}`, name, isAI: true })),
      ...Array.from({ length: guests }, (_, i) => ({
        id: `t${i}`,
        name: `Guest ${i}`,
        isAI: true,
        travellerId: all[(i + seed) % all.length],
      })),
    ],
  };
};

/** A table with chosen characters, standing at the start of night `day`. Seat i is player `p{i}`. */
function setup(
  scriptId: ScriptId,
  roles: CharacterId[],
  o: { day?: number; mode?: StorytellerMode; seed?: number; phase?: 'night_actions' | 'day_discussion' } = {}
): BotcGameState {
  const s = createScriptGame(table(scriptId, o.seed ?? 7, Math.max(5, roles.length), 0));
  s.storytellerMode = o.mode ?? 'auto';
  s.players = s.players.slice(0, roles.length);
  s.players.forEach((p, i) => {
    p.roleId = p.perceivedRoleId = roles[i];
    p.alignment = ['minion', 'demon'].includes(teamOf(roles[i])) ? 'evil' : 'good';
    p.nightInbox = [];
    p.publicClaim = null;
    p.isRedHerring = false;
    p.v = { gained: null, inert: false, uses: {}, mem: {}, secretAlive: false, tokens: 0, known: [], pendingFirst: (o.day ?? 2) === 1, gainedDay: 1 };
  });
  s.log = [];
  s.day = o.day ?? 2;
  s.phase = o.phase ?? 'night_actions';
  Object.assign(s.v2!, {
    tasks: s.phase === 'night_actions' ? [{ k: 'night' }] : [],
    answers: {}, prompt: null, statuses: [], step: 0, woke: [], abnormal: [], lunaticNote: null, haircut: false, ready: true,
    shown: s.phase === 'night_actions' ? Object.fromEntries(s.players.map((p) => [p.id, true])) : null,
  });
  return s;
}

type Choice = PromptAnswer | ((q: ScriptPrompt) => PromptAnswer);
const at = (...ids: number[]): PromptAnswer => ({ players: ids.map((i) => `p${i}`) });

/** Answers prompts until none is left. `plan` is keyed by character or prompt key. */
function run(start: BotcGameState, plan: Record<string, Choice> = {}): BotcGameState {
  let s = advance(start);
  for (let i = 0; i < 200 && s.v2!.prompt; i++) {
    const q = s.v2!.prompt;
    const c = plan[q.char ?? ''] ?? plan[q.key];
    const next = answerPrompt(s, q.id, c ? (typeof c === 'function' ? c(q) : c) : aiAnswer(s, q));
    if (next === s) throw new Error(`Refused answer to ${q.key} (${q.char})`);
    s = next;
  }
  return s;
}
const nextNight = (s: BotcGameState, plan: Record<string, Choice> = {}) =>
  run(scriptEndDay(s.phase === 'night_info' ? run(scriptDawn(s), plan) : s), plan);
const P = (s: BotcGameState, i: number) => byId(s, `p${i}`)!;
const alive = (s: BotcGameState) => s.players.map((p) => (p.alive ? 1 : 0)).join('');
const told = (s: BotcGameState, i: number, title: string) =>
  P(s, i).nightInbox.filter((m) => m.title === title).map((m) => m.body);
function block(s: BotcGameState, i: number): BotcGameState {
  return { ...s, onTheBlock: { playerId: `p${i}`, votes: 5 }, v2: { ...s.v2!, highVotes: 5 } };
}
const S = 'sects-and-violets' as const;
const B = 'bad-moon-rising' as const;
const T = 'trouble-brewing' as const;

describe('script setup', () => {
  it('tells two players with the same name apart', () => {
    const seats = ['Anna', 'Ben', 'Cy', 'Anna', 'Dee'].map((name) => ({ name, isAI: false }));
    expect(createBotcGame({ seed: 1, seats, storytellerMode: 'auto' }).players.map((p) => p.name)).toEqual(['Anna', 'Ben', 'Cy', 'Anna 2', 'Dee']);
  });

  it('has 25 characters per edition and 15 Travellers, and runs every new game, plain Trouble Brewing too', () => {
    expect(SCRIPTS[S].characters).toHaveLength(25);
    expect(SCRIPTS[B].characters).toHaveLength(25);
    expect(TRAVELLER_LIST).toHaveLength(15);
    const seats = NAMES.slice(0, 7).map((name) => ({ name, isAI: true }));
    const plain = createBotcGame({ seed: 5, storytellerMode: 'auto', seats });
    expect(plain.v2).toBeDefined();
    expect(plain.scriptId).toBe(T);
    expect(createBotcGame({ seed: 5, storytellerMode: 'auto', seats, scriptId: T })).toEqual(plain);
    expect(createBotcGame({ seed: 5, storytellerMode: 'auto', seats, scriptId: S }).v2).toBeDefined();
  });

  it('deals by the table, changed only by the characters that say so', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const n = 5 + (seed % 11);
      const s = createScriptGame(table(seed % 2 ? S : B, seed, n, 2));
      const count = (t: string) => s.players.filter((p) => teamOf(p.roleId) === t).length;
      const has = (c: CharacterId) => s.players.some((p) => p.roleId === c);
      const base = (n < 7 ? n - 5 : (n - 7) % 3);
      const change = count('outsider') - base;
      expect(count('demon')).toBe(1);
      expect(count('minion')).toBe(n < 10 ? 1 : n < 13 ? 2 : 3);
      if (has('fang_gu')) expect(change).toBe(1);
      else if (has('vigormortis')) expect(change).toBe(base ? -1 : 0);
      else if (has('godfather')) expect(Math.abs(change)).toBe(1);
      else expect(change).toBe(0);
      expect(count('traveller')).toBe(2);
      expect(new Set(s.players.map((p) => p.roleId)).size).toBe(s.players.length);
      for (const c of s.demonBluffs) expect(has(c)).toBe(false);
    }
  });

  it('asks a human Storyteller for every secret setup choice', () => {
    let s = createScriptGame({ ...table(S, 3, 8, 1, 'human') });
    expect(s.v2!.prompt).toMatchObject({ to: 'st', key: 'align:t0' });
    expect(answerPrompt(s, 'wrong', { option: 'evil' })).toBe(s);
    s = answerPrompt(s, s.v2!.prompt!.id, { option: 'evil' });
    while (!s.v2!.ready) s = answerPrompt(s, s.v2!.prompt!.id, aiAnswer(s, s.v2!.prompt!));
    const guest = byId(s, 't0')!;
    expect(guest.alignment).toBe('evil');
    expect(guest.nightInbox[0].body).toContain('is the Demon');
  });
});

describe('Bad Moon Rising', () => {
  it('Tea Lady, Sailor, Innkeeper and Fool stop deaths; the Assassin gets through', () => {
    const roles: CharacterId[] = ['tea_lady', 'fool', 'gambler', 'po', 'assassin', 'sailor', 'professor'];
    const calm: Record<string, Choice> = { gambler: { players: ['p2'], character: 'gambler' }, sailor: at(5), professor: { pass: true } };
    let s = run(setup(B, roles), { ...calm, po: at(1), assassin: { pass: true } });
    expect(alive(s)).toBe('1111111'); // p1 neighbours the Tea Lady, but p6 does too and both are good
    expect(P(s, 1).v!.uses.fool).toBeUndefined();
    s = run(setup(B, roles), { ...calm, po: at(1), assassin: at(1) });
    expect(P(s, 1).alive).toBe(false);
    const fool: CharacterId[] = ['fool', 'po', 'assassin', 'gambler', 'pacifist', 'minstrel'];
    s = run(setup(B, fool), { gambler: { players: ['p3'], character: 'gambler' }, po: at(0), assassin: { pass: true } });
    expect(P(s, 0).alive).toBe(true);
    s = nextNight(s, { gambler: { players: ['p3'], character: 'gambler' }, po: at(0), assassin: { pass: true } });
    expect(P(s, 0).alive).toBe(false);
  });

  it('Innkeeper protects two and makes one drunk, until dusk', () => {
    const s = run(setup(B, ['innkeeper', 'gossip', 'po', 'mastermind', 'fool', 'minstrel']), { innkeeper: at(1, 4), po: at(1) });
    expect(P(s, 1).alive).toBe(true);
    expect(s.players.filter((p) => p.isDrunk)).toHaveLength(1);
    const day = run(scriptDawn(s));
    expect(day.players.filter((p) => p.isDrunk)).toHaveLength(1);
    expect(day.v2!.statuses.some((x) => x.type === 'safe')).toBe(false);
  });

  it('Po charges by choosing nobody, then kills three', () => {
    const roles: CharacterId[] = ['po', 'minstrel', 'pacifist', 'tinker', 'mastermind', 'gossip', 'chambermaid', 'goon'];
    const cm = { chambermaid: at(1, 2) };
    let s = run(setup(B, roles), { ...cm, po: { pass: true } });
    expect(alive(s)).toBe('11111111');
    s = nextNight(s, { chambermaid: at(3, 4), po: (q) => (expect(q.players!.max).toBe(3), at(1, 2, 5)) });
    expect([1, 2, 5].map((i) => P(s, i).alive)).toEqual([false, false, false]);
  });

  it('Pukka poisons now and kills later; Exorcist keeps the Demon asleep', () => {
    const roles: CharacterId[] = ['pukka', 'exorcist', 'gossip', 'mastermind', 'minstrel', 'pacifist', 'fool'];
    let s = run(setup(B, roles, { day: 1 }), { pukka: at(2) });
    expect(P(s, 2)).toMatchObject({ alive: true, isPoisoned: true });
    s = nextNight(s, { exorcist: at(0), pukka: () => { throw new Error('woke'); } });
    expect(P(s, 2).alive).toBe(false);
    expect(told(s, 0, 'The Exorcist chose you')).toHaveLength(1);
    s = nextNight(s, { exorcist: (q) => (expect(q.players!.list[0].reason).toBe('Chosen last night'), at(3)), pukka: at(5) });
    expect(P(s, 5).isPoisoned).toBe(true);
  });

  it('Shabaloth may bring back one of its victims', () => {
    const roles: CharacterId[] = ['shabaloth', 'minstrel', 'pacifist', 'mastermind', 'gossip', 'goon', 'fool', 'tinker'];
    let s = setup(B, roles, { mode: 'human' });
    s = run(s, { shabaloth: at(1, 2), tinker: { option: 'no' } });
    expect(alive(s)).toBe('10011111');
    s = nextNight(s, { shabaloth: at(4, 5), tinker: { option: 'no' }, regurgitate: { option: 'p1' }, gossip: { option: 'no' } });
    expect(P(s, 1).alive).toBe(true);
    s = run(scriptDawn(s));
    expect(s.dawnAnnouncement).toContain('Ben is alive again');
  });

  it('Zombuul falls once, still lives and kills only after a quiet day', () => {
    const roles: CharacterId[] = ['zombuul', 'minstrel', 'fool', 'gossip', 'goon', 'sailor'];
    let s = setup(B, roles, { phase: 'day_discussion' });
    s = run(scriptEndDay(block(s, 0)), { sailor: at(5) });
    expect(s.phase).not.toBe('game_over');
    expect(P(s, 0)).toMatchObject({ alive: false, v: { secretAlive: true } });
    s = nextNight(s, { zombuul: at(1), sailor: at(5) });
    expect(P(s, 1).alive).toBe(false);
    s = run(scriptDawn(s));
    s = run(scriptEndDay(block(s, 0)), { sailor: at(5) });
    expect(s.winner).toBe('good');
  });

  it('tells a Zombuul that fell, in secret, that it lives on, and a ghost that it does not', () => {
    const s = setup(B, ['zombuul', 'minstrel', 'fool', 'gossip', 'goon', 'sailor'], { phase: 'day_discussion' });
    s.together = true;
    for (const p of s.players) p.isAI = false;
    P(s, 3).alive = false;
    const night = scriptEndDay(block(s, 0));
    const asked = (i: number) => night.v2!.early![`p${i}`].prompt;
    expect(asked(0)).toMatchObject({ key: 'guess', title: 'You only look dead' });
    expect(asked(3)).toMatchObject({ key: 'guess', title: 'You are a ghost' });
    expect(asked(1)).toMatchObject({ key: 'guess', title: 'You sleep tonight' });
  });

  it('Professor, Gossip, Gambler, Godfather and Moonchild', () => {
    let s = setup(B, ['po', 'professor', 'gossip', 'godfather', 'moonchild', 'gambler', 'minstrel'], { phase: 'day_discussion' });
    s = run(scriptGossip(s, 'p2', { t: 'team', a: 'p0', team: 'demon' }));
    expect(dayAbilities(s, P(s, 2)).find((a) => a.id === 'gossip')!.reason).toBe('Once a day');
    const keep: Record<string, Choice> = { professor: { pass: true }, po: { pass: true }, gambler: { players: ['p5'], character: 'po' } };
    s = run(scriptEndDay(block(s, 4)), { ...keep, 'mourn:p4:0': at(6), godfather: at(6), moonchild: at(6) });
    expect(P(s, 4).alive).toBe(false);
    expect(P(s, 5).alive).toBe(false); // Gambler guessed wrong
    expect(P(s, 6).alive).toBe(false);
    expect(s.players.filter((p) => !p.alive).length + Number(s.phase === 'game_over')).toBeGreaterThanOrEqual(4); // and the Gossip's victim
    s = run(setup(B, ['po', 'professor', 'minstrel', 'mastermind', 'fool', 'sailor', 'goon']), { po: at(2), professor: { pass: true }, sailor: at(5) });
    expect(P(s, 2).alive).toBe(false);
    s = nextNight(s, { po: { pass: true }, professor: at(2), sailor: at(5) });
    expect(P(s, 2).alive).toBe(true);
  });

  it('Devil’s Advocate, Minstrel and Mastermind change executions', () => {
    const roles: CharacterId[] = ['po', 'devils_advocate', 'minstrel', 'mastermind', 'fool', 'pacifist', 'goon'];
    let s = run(setup(B, roles), { devils_advocate: at(0), po: { pass: true } });
    s = run(scriptEndDay(block(run(scriptDawn(s)), 0)), { devils_advocate: at(3), po: at(0, 0, 0) && at(1, 2, 4) });
    expect(s.log.some((l) => l.public && l.text === 'Ada was executed but did not die.')).toBe(true);

    s = setup(B, roles, { phase: 'day_discussion' });
    s = scriptEndDay(block(s, 1));
    expect(s.players.filter((p) => p.isDrunk).map((p) => p.id)).toEqual(['p0', 'p1', 'p3', 'p4', 'p5', 'p6']);

    const last = () => run(scriptEndDay(block(setup(B, roles, { phase: 'day_discussion' }), 0)));
    s = run(scriptDawn(last()));
    expect(s).toMatchObject({ phase: 'day_discussion', day: 3 });
    expect(run(scriptEndDay(s)).winner).toBe('good');
    expect(run(scriptEndDay(block(s, 2))).winner).toBe('evil');
    expect(run(scriptEndDay(block(s, 3))).winner).toBe('good');
  });

  it('Goon turns and makes the first chooser drunk; Courtier; Grandmother', () => {
    let s = run(setup(B, ['po', 'goon', 'minstrel', 'mastermind', 'fool', 'tinker']), { po: at(1) });
    expect(P(s, 1)).toMatchObject({ alive: true, alignment: 'evil' });
    expect(P(s, 0).isDrunk).toBe(true);
    s = run(setup(B, ['po', 'courtier', 'minstrel', 'mastermind', 'fool', 'pacifist']), { courtier: { character: 'po' }, po: at(2) });
    expect(P(s, 2).alive).toBe(true);
    expect(P(s, 0).isDrunk).toBe(true);
    s = run(setup(B, ['po', 'grandmother', 'minstrel', 'mastermind', 'fool', 'pacifist'], { day: 1 }));
    const child = P(s, 1).v!.mem.grandchild!;
    expect(told(s, 1, 'Grandmother')[0]).toContain(byId(s, child)!.name);
    s.players.find((p) => p.id === child)!.v!.uses.fool = 1;
    s = nextNight(s, { po: { players: [child] } });
    expect(P(s, 1).alive).toBe(false);
  });

  it('Lunatic thinks they are the Demon and the Demon learns their choice', () => {
    const s0 = setup(B, ['po', 'lunatic', 'minstrel', 'mastermind', 'fool', 'pacifist', 'goon']);
    P(s0, 1).perceivedRoleId = 'shabaloth';
    const s = run(s0, { shabaloth: at(2, 5), po: { pass: true } });
    expect(alive(s)).toBe('1111111');
    expect(told(s, 0, 'The Lunatic chose')[0]).toContain('Cy and Fay');
  });

  it('asks a Lunatic in the first night together with everybody else, like the real Demon', () => {
    const s0 = setup(B, ['po', 'lunatic', 'minstrel', 'mastermind', 'fool', 'pacifist', 'gossip'], { day: 1 });
    P(s0, 1).perceivedRoleId = 'pukka';
    s0.together = true;
    for (const p of s0.players) p.isAI = false;
    let s = advance(s0);
    expect(s.v2!.prompt).toBeNull();
    expect(s.v2!.early!.p1.prompt).toMatchObject({ char: 'pukka' });
    for (const p of s0.players) s = answerEarly(s, p.id, p.id === 'p1' ? at(4) : at(p.id === 'p0' ? 1 : 0));
    expect(s.v2!.prompt?.to).not.toBe('p1');
    s = run(s);
    expect(told(s, 0, 'Lunatic')[0]).toBe('Ben is the Lunatic and thinks they are the Demon.');
    expect(told(s, 0, 'The Lunatic chose')).toEqual(['The Lunatic (Ben) chose Eve.']);
    expect(told(s, 1, 'The Lunatic chose')).toEqual([]);
  });

  it('Chambermaid counts who woke', () => {
    const s = run(setup(B, ['po', 'chambermaid', 'sailor', 'mastermind', 'fool', 'pacifist']), { sailor: at(2), chambermaid: at(0, 2), po: { pass: true } });
    expect(told(s, 1, 'Chambermaid')).toEqual(['2 of Ada and Cy woke tonight.']);
  });
});

describe('Sects & Violets', () => {
  const base: CharacterId[] = ['vortox', 'witch', 'flowergirl', 'town_crier', 'oracle', 'clockmaker', 'mathematician', 'seamstress'];
  it('Vortox makes Townsfolk information false and wins without an execution', () => {
    for (let seed = 1; seed < 6; seed++) {
      let s = setup(S, base, { day: 1, seed });
      s = run(s, { witch: at(4) });
      expect(told(s, 5, 'Clockmaker')[0]).not.toContain('is 1 step');
      s = run(scriptDawn(s));
      s = run(scriptSavant(setup(S, ['vortox', 'savant', 'witch', 'artist', 'mutant'], { phase: 'day_discussion', seed }), 'p1'));
      expect(told(s, 1, 'Savant')).toHaveLength(1);
      s = run(scriptArtist(s, 'p3', { t: 'team', a: 'p0', team: 'demon' }));
      expect(told(s, 3, 'Artist')[0]).toContain('answer is no');
      expect(run(scriptEndDay(s)).winner).toBe('evil');
    }
  });

  it('No Dashii poisons both nearest Townsfolk; Philosopher makes the original drunk', () => {
    const s = setup(S, ['no_dashii', 'witch', 'oracle', 'sage', 'mutant', 'artist'], { phase: 'day_discussion' });
    expect([2, 3, 5].map((i) => impairment(s, P(s, i)))).toEqual(['poisoned', null, 'poisoned']);
    const n = run(setup(S, ['fang_gu', 'philosopher', 'oracle', 'witch', 'klutz', 'sage']), {
      philosopher: { character: 'oracle' }, fang_gu: at(5), witch: at(0),
    });
    expect(impairment(n, P(n, 2))).toBe('drunk');
    expect(told(n, 1, 'Oracle')).toHaveLength(1);
  });

  it('Fang Gu jumps to the first Outsider only', () => {
    const roles: CharacterId[] = ['fang_gu', 'mutant', 'klutz', 'witch', 'sage', 'artist', 'savant', 'flowergirl'];
    let s = run(setup(S, roles), { fang_gu: at(1), witch: at(0) });
    expect(P(s, 1)).toMatchObject({ roleId: 'fang_gu', alignment: 'evil', alive: true });
    expect(P(s, 0).alive).toBe(false);
    s = run(nextNight(s, { fang_gu: at(2), witch: at(0) }));
    expect(P(s, 2)).toMatchObject({ roleId: 'klutz', alive: false });
  });

  it('Vigormortis keeps a dead Minion working and poisons a neighbour', () => {
    const s = run(setup(S, ['vigormortis', 'sage', 'witch', 'artist', 'klutz', 'mutant', 'savant']), { vigormortis: at(2), witch: at(3) });
    expect(P(s, 2).alive).toBe(false);
    expect(works(s, P(s, 2), 'witch')).toBe(true);
    expect([1, 3].filter((i) => impairment(s, P(s, i)) === 'poisoned')).toHaveLength(1);
  });

  it('Snake Charmer swaps with the Demon; Pit-Hag changes characters; Barber swaps two', () => {
    let s = run(setup(S, ['fang_gu', 'snake_charmer', 'witch', 'artist', 'sage', 'mutant']), { snake_charmer: at(0), fang_gu: at(3), witch: at(4) });
    expect(P(s, 1)).toMatchObject({ roleId: 'fang_gu', alignment: 'evil' });
    expect(P(s, 0)).toMatchObject({ roleId: 'snake_charmer', alignment: 'good', isPoisoned: true });
    expect(P(s, 3).alive).toBe(false);
    s = run(setup(S, ['fang_gu', 'pit_hag', 'sage', 'artist', 'mutant', 'savant']), { pit_hag: { players: ['p2'], character: 'juggler' }, fang_gu: at(3) });
    expect(P(s, 2)).toMatchObject({ roleId: 'juggler', alignment: 'good' });
    s = run(setup(S, ['fang_gu', 'barber', 'sage', 'artist', 'witch', 'savant', 'klutz']), {
      fang_gu: at(0), witch: at(0),
    }); // the Demon died by its own hand, so nobody is left to cut hair
    expect(s.winner).toBe('good');
    s = setup(S, ['no_dashii', 'barber', 'sage', 'artist', 'witch', 'savant', 'klutz']);
    s = run(s, { no_dashii: at(1), witch: at(6), barber: at(3, 4) });
    expect([P(s, 3).roleId, P(s, 4).roleId]).toEqual(['witch', 'artist']);
    expect([P(s, 3).alignment, P(s, 4).alignment]).toEqual(['good', 'evil']);
  });

  it('Evil Twin blocks a good win and loses it if the good twin is executed', () => {
    const start = () => {
      const s = setup(S, ['no_dashii', 'evil_twin', 'sage', 'artist', 'klutz', 'savant'], { phase: 'day_discussion' });
      P(s, 1).v!.mem.twin = 'p4';
      return s;
    };
    const s = run(scriptEndDay(block(start(), 0)));
    expect(s.winner).toBeNull();
    expect(run(scriptEndDay(block(run(scriptDawn(s)), 1))).winner).toBe('good');
    expect(run(scriptEndDay(block(start(), 4))).winner).toBe('evil');
  });

  it('Witch, Klutz and Sweetheart', () => {
    let s = run(setup(S, ['fang_gu', 'witch', 'klutz', 'sweetheart', 'sage', 'artist']), { witch: at(4), fang_gu: at(5) });
    s = scriptNominate(run(scriptDawn(s)), 'p4', 'p0');
    expect(P(s, 4).alive).toBe(false);
    expect(s.phase).toBe('day_voting');
    s = run(setup(S, ['no_dashii', 'witch', 'klutz', 'sweetheart', 'sage', 'artist'], { phase: 'day_discussion' }));
    expect(run(scriptEndDay(block(s, 2)), { klutz: at(0) }).winner).toBe('evil');
    const after = run(scriptEndDay(block(s, 3)), { no_dashii: at(0) });
    expect(after.v2!.statuses.some((x) => x.sourceChar === 'sweetheart' && !x.until)).toBe(true);
  });

  it('madness: the automatic Storyteller listens to the feed, a human one decides', () => {
    const roles: CharacterId[] = ['fang_gu', 'cerenovus', 'sage', 'artist', 'mutant', 'savant', 'oracle'];
    const day = run(scriptDawn(run(setup(S, roles), { cerenovus: { players: ['p2'], character: 'clockmaker' }, fang_gu: at(3) })));
    expect(P(run(scriptEndDay(day)), 2).alive).toBe(false);
    const said = scriptSpeech(day, 'p2', 'I am the Clockmaker.', 'clockmaker');
    expect(P(run(scriptEndDay(said), { fang_gu: at(6) }), 2).alive).toBe(true);
    expect(P(scriptSpeech(day, 'p4', 'I am the Mutant', 'mutant'), 4).alive).toBe(false);
    const human = { ...day, storytellerMode: 'human' as const };
    expect(P(scriptSpeech(human, 'p4', 'I am the Mutant', 'mutant'), 4).alive).toBe(true);
    expect(P(executeForMadness(human, 'p4'), 4).alive).toBe(false);
  });

  it('Juggler, Flowergirl, Town Crier, Oracle, Seamstress, Dreamer and Sage tell the truth', () => {
    const roles: CharacterId[] = ['fang_gu', 'witch', 'flowergirl', 'town_crier', 'oracle', 'seamstress', 'juggler', 'dreamer', 'sage'];
    let s = setup(S, roles, { phase: 'day_discussion', day: 1 });
    s = scriptJuggle(s, 'p6', [{ id: 'p0', c: 'fang_gu' }, { id: 'p1', c: 'sage' }, { id: 'p8', c: 'sage' }]);
    s = scriptNominate(s, 'p1', 'p4');
    for (const p of s.players) s = scriptVote(s, p.id, p.id === 'p0' ? 'yes' : 'no');
    s = run(scriptEndDay(scriptTally(s)), { witch: at(7), seamstress: at(0, 1), dreamer: at(0), fang_gu: at(8) });
    expect(told(s, 6, 'Juggler')).toEqual(['2 of your guesses were right.']);
    expect(told(s, 2, 'Flowergirl')[0]).toMatch(/^Yes/);
    expect(told(s, 3, 'Town Crier')[0]).toMatch(/^Yes/);
    expect(told(s, 4, 'Oracle')[0]).toBe('0 dead players are evil.');
    expect(told(s, 5, 'Seamstress')[0]).toContain('same alignment');
    expect(told(s, 7, 'Dreamer')[0]).toContain('Fang Gu');
    expect(told(s, 8, 'Sage')[0]).toContain('Ada');
  });

  it('Savant hears one true and one false statement', () => {
    for (let seed = 1; seed < 12; seed++) {
      const s = run(scriptSavant(setup(S, ['fang_gu', 'savant', 'witch', 'artist', 'mutant'], { phase: 'day_discussion', seed }), 'p1'));
      expect(told(s, 1, 'Savant')[0]).toMatch(/^1\) .+ 2\) .+$/);
      expect(scriptSavant(s, 'p1')).toBe(s);
    }
    expect(evalStatement(setup(S, ['fang_gu', 'klutz', 'mutant', 'sage', 'witch']), { t: 'outsiders', n: 2 })).toBe(true);
  });
});

describe('Travellers', () => {
  const add = (s: BotcGameState, role: CharacterId, align: 'good' | 'evil' = 'good') => {
    s.players.push({ ...structuredClone(s.players[0]), id: role, name: role, seatIndex: s.players.length, roleId: role, perceivedRoleId: role, alignment: align });
    return s;
  };
  const day = (role: CharacterId, align: 'good' | 'evil' = 'good') =>
    add(setup(T, ['imp', 'baron', 'chef', 'empath', 'soldier', 'saint', 'monk'], { phase: 'day_discussion' }), role, align);
  const vote = (s: BotcGameState, yes: string[]) =>
    scriptTally(s.players.reduce((x, p) => scriptVote(x, p.id, yes.includes(p.id) ? 'yes' : 'no'), s));

  it('exile needs half of everyone, counts the dead and costs no vote', () => {
    let s = day('thief');
    P(s, 2).alive = false;
    s = callExile(s, 'p2', 'thief');
    expect(s.nomination).toMatchObject({ exile: true, votesRequired: 4 });
    expect(vote(s, ['p0', 'p1', 'p2']).players[7].alive).toBe(true);
    s = vote(s, ['p0', 'p1', 'p2', 'p3']);
    expect(s.players[7].alive).toBe(false);
    expect(P(s, 2).hasGhostVote).toBe(true);
    expect(s.executionOccurredToday).toBe(false);
    expect(callExile(s, 'p2', 'thief')).toBe(s);
    expect(scriptNominate(day('thief'), 'p0', 'thief').nomination).toBeNull();
  });

  it('do not count when only two players are left', () => {
    const s = day('thief');
    for (const i of [1, 2, 3, 4]) P(s, i).alive = false;
    const end = run(scriptEndDay(block(s, 6)));
    expect(end.winner).toBe('evil');
    expect(end.winReason).toContain('Travellers');
  });

  it('Bureaucrat, Thief and Beggar votes', () => {
    let s = day('beggar');
    s.v2!.statuses.push(
      { id: 'a', type: 'votes3', playerId: 'p2', sourceId: null, sourceChar: null, until: null, tied: false },
      { id: 'b', type: 'negative', playerId: 'p3', sourceId: null, sourceChar: null, until: null, tied: false }
    );
    P(s, 4).alive = false;
    s = scriptGiveToken(s, 'p4');
    expect(P(s, 4).hasGhostVote).toBe(false);
    expect(s.players[7].nightInbox.at(-1)!.body).toBe('Eve is good.');
    s = scriptNominate(s, 'p2', 'p0');
    s = ['p2', 'p3', 'beggar'].reduce((x, id) => scriptVote(x, id, 'yes'), s);
    expect(countVotes(s)).toBe(3);
    s = scriptTally(s);
    expect(s.players[7].v!.tokens).toBe(0);
    s = scriptNominate(s, 'p3', 'p1');
    expect(scriptCanVote(s, s.players[7]).allowed).toBe(false);
  });

  it('Voudon lets only the dead and the Voudon vote', () => {
    let s = day('voudon');
    P(s, 4).alive = false;
    P(s, 4).hasGhostVote = false;
    s = scriptNominate(s, 'p2', 'p0');
    expect(s.nomination!.votesRequired).toBe(1);
    expect([scriptCanVote(s, P(s, 2)), scriptCanVote(s, P(s, 4)), scriptCanVote(s, s.players[7])].map((x) => x.allowed)).toEqual([false, true, true]);
    s = vote(s, ['p4']);
    expect(s.onTheBlock).toEqual({ playerId: 'p0', votes: 1 });
  });

  it('Judge, Gunslinger, Butcher, Scapegoat and Matron', () => {
    let s = scriptNominate(day('judge'), 'p2', 'p0');
    expect(scriptJudge(s, 'judge', true).winner).toBe('good');
    s = vote(s, ['p1', 'p2', 'p3', 'p4']);
    expect(s.onTheBlock).not.toBeNull();
    expect(scriptJudge(s, 'judge', false).onTheBlock).toBeNull();

    s = vote(scriptNominate(day('gunslinger'), 'p2', 'p0'), ['p1']);
    expect(s.v2!.prompt).toMatchObject({ to: 'gunslinger', public: true });
    s = run(s, { gunslinger: at(1) });
    expect(P(s, 1).alive).toBe(false);

    s = run(scriptEndDay(block(day('butcher'), 2)));
    expect(s).toMatchObject({ phase: 'day_discussion', executionOccurredToday: true });
    expect(nominationBlock(s, P(s, 3))).not.toBeNull();
    s = vote(scriptNominate(s, 'butcher', 'p2'), []);
    s = run(scriptEndDay(s));
    expect(s.day).toBe(3);

    s = day('scapegoat', 'evil');
    s = run(scriptEndDay(block(s, 0)));
    expect(s.winner).toBeNull();
    expect(s.players[7].alive).toBe(false);

    s = scriptMatron(day('matron'), 'matron', [['p0', 'p3']]);
    expect(s.players.slice(0, 4).map((p) => p.id)).toEqual(['p3', 'p1', 'p2', 'p0']);
    expect(s.players.map((p) => p.seatIndex)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('Bishop hands nominations to the Storyteller', () => {
    let s = day('bishop');
    s.v2!.bishopNeeds = 'evil';
    expect(scriptNominate(s, 'p2', 'p0')).toBe(s);
    s.storytellerMode = 'human';
    expect(endDayBlock(s)).toContain('an evil');
    s = storytellerNominate(s, 'p0');
    expect(s.nomination).toMatchObject({ nominatorId: '', nomineeId: 'p0' });
    expect(s.v2!.bishopNeeds).toBeNull();
  });

  it('Harlot, Barista, Bone Collector, Apprentice and Deviant', () => {
    const night = (role: CharacterId, mode: StorytellerMode, d = 2) =>
      add(setup(T, ['imp', 'baron', 'chef', 'empath', 'soldier', 'saint', 'virgin'], { mode, day: d }), role);
    let s = run(night('harlot', 'human'), { harlot: (q) => (q.options ? { option: 'yes' } : at(2)), both: { option: 'yes' }, imp: at(4) });
    expect(s.players[7].nightInbox[0].body).toBe('Cy is the Chef.');
    expect([P(s, 2).alive, s.players[7].alive]).toEqual([false, false]);
    s = run(night('barista', 'human'), { who: { option: 'p3' }, how: { option: 'twice' }, imp: at(4) });
    expect(told(s, 3, 'Empath')).toHaveLength(2);
    const n = night('bone_collector', 'auto');
    P(n, 3).alive = false;
    n.v2!.shown!.p3 = false;
    s = run(n, { bone_collector: at(3), imp: at(4) });
    expect(told(s, 3, 'Empath')).toHaveLength(1);
    s = run(night('apprentice', 'auto', 1));
    expect(teamOf(s.players[7].v!.gained!)).toBe('townsfolk');
    s = { ...day('deviant'), storytellerMode: 'human' };
    s = vote(callExile(s, 'p1', 'deviant'), ['p0', 'p1', 'p2', 'p3']);
    expect(s.v2!.prompt!.key).toBe('funny');
    expect(run(s, { funny: { option: 'yes' } }).players[7].alive).toBe(true);
  });
});

describe('a Deviant without a Storyteller', () => {
  it.each([true, false])('survives the exile about every other time (computer: %s)', (isAI) => {
    let lived = 0;
    for (let seed = 1; seed <= 40; seed++) {
      let s = setup(T, ['imp', 'baron', 'chef', 'empath', 'soldier', 'saint', 'monk'], { phase: 'day_discussion', seed });
      s.players.push({ ...structuredClone(s.players[2]), id: 'guest', name: 'Guest', seatIndex: 7, roleId: 'deviant', perceivedRoleId: 'deviant', isAI });
      s = scriptSpeech(callExile(s, 'p1', 'guest'), 'guest', 'Look at my hat!');
      s = run(scriptTally(s.players.reduce((x, p) => scriptVote(x, p.id, 'yes'), s)));
      lived += Number(byId(s, 'guest')!.alive);
    }
    expect(lived).toBeGreaterThan(8);
    expect(lived).toBeLessThan(32);
  });
});

describe('Storyteller and voting', () => {
  it('a tie clears the block and the next nominee must beat it', () => {
    let s = setup(S, ['fang_gu', 'witch', 'klutz', 'sage', 'artist', 'oracle'], { phase: 'day_discussion' });
    const go = (who: string, whom: string, yes: string[]) => {
      s = scriptNominate(s, who, whom);
      const need = s.nomination!.votesRequired;
      for (const id of yes) s = scriptVote(s, id, 'yes');
      s = scriptTally(s);
      return need;
    };
    expect(go('p2', 'p0', ['p2', 'p3', 'p4'])).toBe(3);
    expect(go('p3', 'p1', ['p2', 'p3', 'p4'])).toBe(4);
    expect(s.onTheBlock).toBeNull();
    go('p4', 'p5', ['p2', 'p3', 'p4']);
    expect(s.onTheBlock).toBeNull();
  });

  it('a later nominee must beat even a nominee who fell short of half', () => {
    let s: BotcGameState = {
      ...setup(S, ['fang_gu', 'witch', 'klutz', 'sage', 'artist', 'oracle', 'savant', 'dreamer'], { phase: 'day_discussion' }),
      storytellerMode: 'human',
    };
    s = scriptNominate(s, 'p2', 'p0');
    for (const id of ['p2', 'p3', 'p4']) s = scriptVote(s, id, 'yes');
    s = scriptTally(s);
    expect(s.onTheBlock).toBeNull(); // 3 of the 4 needed
    // Two players die by day, so half of those alive is now 3.
    s = storytellerOverride(storytellerOverride(s, { k: 'alive', p: 'p6' }), { k: 'alive', p: 'p7' });
    s = scriptNominate(s, 'p3', 'p1');
    expect(s.nomination!.votesRequired).toBe(4);
    for (const id of ['p2', 'p3', 'p4']) s = scriptVote(s, id, 'yes');
    s = scriptTally(s);
    expect(s.onTheBlock).toBeNull();
  });

  it('a human Storyteller can overrule anything, and nobody else can', () => {
    const s = setup(S, ['fang_gu', 'witch', 'klutz', 'sage', 'artist'], { phase: 'day_discussion' });
    expect(storytellerOverride(s, { k: 'alive', p: 'p2' })).toBe(s);
    let h: BotcGameState = { ...s, storytellerMode: 'human' };
    h = storytellerOverride(h, { k: 'alive', p: 'p2' });
    h = storytellerOverride(h, { k: 'drunk', p: 'p3' });
    h = storytellerOverride(h, { k: 'character', p: 'p4', c: 'oracle' });
    h = storytellerOverride(h, { k: 'alignment', p: 'p4' });
    expect(P(h, 2).alive).toBe(false);
    expect(P(h, 3).isDrunk).toBe(true);
    expect(P(h, 4)).toMatchObject({ roleId: 'oracle', alignment: 'evil' });
    expect(P(storytellerOverride(h, { k: 'drunk', p: 'p3' }), 3).isDrunk).toBe(false);
    expect(storytellerOverride(h, { k: 'win', align: 'good' }).winner).toBe('good');
  });

  it('free-text claims go to the human Storyteller only', () => {
    const s = setup(B, ['po', 'gossip', 'minstrel', 'fool', 'mastermind'], { phase: 'day_discussion' });
    expect(scriptGossip(s, 'p1', { t: 'free', text: 'It rained' })).toBe(s);
    const h = scriptGossip({ ...s, storytellerMode: 'human' }, 'p1', { t: 'free', text: 'It rained' });
    expect(h.v2!.prompt).toMatchObject({ to: 'st', key: 'truth' });
    expect(P(run(h, { truth: { option: 'yes' } }), 1).v!.mem.gossip!.true).toBe(true);
  });

  it('waits for people to read the night before dawn', () => {
    const s0 = setup(S, ['fang_gu', 'witch', 'klutz', 'sage', 'artist', 'oracle']);
    s0.players[0].isAI = false;
    const s = run(s0, { fang_gu: at(5) });
    expect(s.phase).toBe('night_info');
    expect(scriptReady(s, 'p0').phase).toBe('day_discussion');
    expect(advanceToDawn(s).phase).toBe('day_discussion');
  });
});

/** One random legal move by anybody at the table. */
function randomMove(s: BotcGameState, rnd: () => number): BotcGameState {
  const any = <X,>(xs: readonly X[]): X => xs[Math.floor(rnd() * xs.length)];
  const q = s.v2!.prompt;
  if (q) {
    if (q.pass && rnd() < 0.3) return answerPrompt(s, q.id, { pass: true });
    const a: PromptAnswer = {};
    const open = (o: { id: string; reason?: string }[]) => o.filter((x) => !x.reason).map((x) => x.id);
    if (q.players) {
      const ids = open(q.players.list);
      a.players = [];
      while (a.players.length < q.players.max) a.players.push(ids.splice(Math.floor(rnd() * ids.length), 1)[0]);
    }
    if (q.characters) a.character = any(open(q.characters.list)) as CharacterId;
    if (q.options) a.option = any(open(q.options));
    if (q.texts) a.texts = q.texts.map(() => 'Something');
    const next = answerPrompt(s, q.id, a);
    expect(next).not.toBe(s);
    return next;
  }
  if (s.phase === 'night_info') return scriptDawn(s);
  if (s.phase === 'day_voting') {
    for (const p of s.players) s = scriptVote(s, p.id, rnd() < 0.6 ? 'yes' : 'no');
    return scriptTally(s);
  }
  const me = any(s.players).id;
  const other = any(s.players).id;
  const c = any(SCRIPTS[s.scriptId].characters).id;
  switch (Math.floor(rnd() * 14)) {
    case 0: return scriptGossip(s, me, { t: 'character', a: other, c });
    case 1: return scriptJuggle(s, me, [{ id: other, c }]);
    case 2: return scriptArtist(s, me, { t: 'same', a: me, b: other });
    case 3: return scriptSavant(s, me);
    case 4: return scriptGiveToken(s, me);
    case 5: return scriptMatron(s, me, [[me, other]]);
    case 6: return scriptJudge(s, me, rnd() < 0.5);
    case 7: return callExile(s, me, other);
    case 8: return scriptSpeech(s, me, 'Hello', c);
    case 9: return declareSlayerShot(s, me, other);
    case 10: return storytellerNominate(s, other);
    case 11: return endDayBlock(s) ? storytellerNominate(s) : scriptEndDay(s);
    default: return scriptNominate(s, me, other);
  }
}

// One script at a time, so that a busy computer has room to finish each of them.
describe.each([B, S, T])('full games of %s', (script) => {
  it('survive random legal choices by everybody', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rnd = createSeededRng(seed * 77).next;
      let s = createScriptGame(table(script, seed, 5 + (seed % 11), 1 + (seed % 5), seed % 2 ? 'auto' : 'human'));
      for (let i = 0; i < 3000 && s.phase !== 'game_over'; i++) s = randomMove(s, rnd);
      expect(s.phase, `${script} ${seed}`).toBe('game_over');
      expect(JSON.parse(JSON.stringify(s)).winner).toBe(s.winner);
    }
  }, 30000);

  it('run to the end with AI in every seat, a JSON round trip at each step, and replay the same', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const config = table(script, seed, 5 + ((seed * 5) % 11), script === T ? 1 + (seed % 5) : seed % 6, seed % 2 ? 'auto' : 'human');
      const end = playScriptGame(config, (s) => JSON.parse(JSON.stringify(s)));
      expect(end.phase, `${script} ${seed}`).toBe('game_over');
      if (seed === 1) expect(playScriptGame(config)).toEqual(end);
    }
  }, 30000);
});
