import { describe, expect, it } from 'vitest';
import { personOf } from '../../hub/words';
import { chooseAiAction, takeAiStep } from './ai';
import { BONUS_GOALS, DIVE_TOKENS, REGULAR_JOURNALS, SETBACKS, SPECIALISTS, specialistById, zoneById } from './data';
import { applyAction, createGame, evaluateCoopGoals, fundingOptions, returnableDiscs } from './engine';
import { newsFor, trackText, winnersOf } from './tell';
import type { ActionChoice, EndeavorState, GameMode, PlayerState, Reward } from './types';

const FACTIONS = ['sharks', 'rangers', 'clearwater', 'octopus'] as const;

function table(players = 2, mode: GameMode = 'competitive', seed = 7): EndeavorState {
  let s = createGame({
    players: FACTIONS.slice(0, players).map((faction, i) => ({ name: `P${i}`, faction, ai: true })),
    mode,
    seed,
  });
  while (s.phase !== 'activation' || s.pending.length > 0) s = takeAiStep(s);
  s.zones.forEach((z) => (z.discs = {}));
  s.activeBonusGoals = [];
  return s;
}

/** Put a zone on the map, in the place of whatever is there */
function putZone(s: EndeavorState, zoneId: string, col: number, tokens: string[] = []) {
  const depth = zoneById(zoneId).depth;
  s.zones = s.zones.filter((z) => z.zoneId !== zoneId && !(z.col === col && z.depth === depth));
  for (const d of [1, 2, 3, 4, 5] as const) s.zoneDecks[d] = s.zoneDecks[d].filter((id) => id !== zoneId);
  s.zones.push({ zoneId, col, depth, diveTokens: tokens, discs: {}, completedLinks: [] });
  return s.zones.at(-1)!;
}

/** Ends the round, so that the next team card is this one */
function nextRoundWith(s: EndeavorState, id: string): EndeavorState {
  s.round = 3;
  s.coopDeck = [{ kind: id.startsWith('bonus') ? 'bonus' : 'setback', id }];
  s.players.forEach((p) => (p.passed = true));
  s.players[s.activePlayer]!.passed = false;
  return applyAction(s, { type: 'pass' });
}

const lastEvents = (s: EndeavorState) => s.events!.map((e) => e.kind);

describe('specialists as printed', () => {
  const words = (rewards: Reward[]) =>
    rewards.map((r) => (r.kind === 'attr' ? `${r.attr} ${r.n ?? 1}` : 'n' in r ? `${r.kind} ${r.n ?? 1}` : r.kind));
  const steps = (actions: ActionChoice[]) =>
    actions.map((a) => [...a.options, ...(a.orPromote ? ['promote'] : [])].join('/') || 'copy');
  // Read from the pictures in public/assets/endeavor-deep-sea/specialists
  const CARDS: Record<string, [string[], string[], string[], string[]]> = {
    'sonar-operator': [['coordination 1'], ['sonar'], ['coordination 1'], ['travel/sonar']],
    'reef-diver': [['reputation 1'], ['dive'], ['reputation 1'], ['dive/journal']],
    pilot: [['impact 1'], ['travel'], ['inspiration 1', 'coordination 1'], ['travel']],
    'marine-engineer': [['ingenuity 2'], [], [], ['travel/journal']],
    navigator: [['inspiration 1'], ['travel/sonar'], [], ['sonar', 'dive']],
    ecologist: [[], ['travel/conserve'], ['coordination 2'], ['dive/conserve']],
    'field-researcher': [[], ['sonar', 'journal'], [], ['travel', 'journal']],
    'marine-biologist': [['inspiration 2'], ['conserve/journal'], [], ['conserve', 'conserve']],
    'rov-operator': [[], ['travel', 'dive'], ['reputation 2'], ['dive', 'conserve']],
    'vessel-captain': [['ingenuity 1'], ['travel', 'travel'], ['ingenuity 1'], ['travel', 'sonar']],
    'deep-sea-diver': [['impact 1'], ['dive', 'dive'], ['research 2'], ['travel', 'conserve']],
    oceanographer: [
      ['reputation 1', 'inspiration 1', 'coordination 1', 'ingenuity 1'],
      ['sonar/journal'],
      ['impact 2'],
      [],
    ],
    biotechnologist: [['research 4'], ['conserve', 'journal'], [], []],
    ichthyologist: [['inspiration 1'], ['dive', 'conserve', 'conserve'], [], []],
    adventurer: [['inspiration 3'], ['sonar', 'sonar'], [], []],
    'robotics-engineer': [['inspiration 2'], ['copy'], [], []],
    'fleet-coordinator': [['ingenuity 1'], ['travel', 'travel', 'travel'], [], []],
    mentor: [['coordination 2'], ['journal/promote'], [], []],
    'dive-team-leader': [['ingenuity 3'], ['travel', 'dive'], [], []],
    'ocean-historian': [['coordination 1'], ['dive', 'dive', 'journal'], [], []],
    biogeographer: [['ingenuity 1'], ['travel', 'dive', 'conserve'], [], []],
  };

  it.each(SPECIALISTS.filter((sp) => sp.tier > 0).map((sp) => sp.id))('%s', (id) => {
    const sp = specialistById(id);
    expect([words(sp.juniorRewards), steps(sp.juniorActions), words(sp.seniorRewards), steps(sp.seniorActions)]).toEqual(
      CARDS[id]
    );
  });

  it('Mentor: a journal or a promotion, not both', () => {
    const s = table();
    const seat = s.activePlayer;
    const p = s.players[seat]!;
    p.stagingDiscs = 3;
    p.specialists.push(
      { uid: 'mentor', defId: 'mentor', senior: false, occupied: false },
      { uid: 'pilot', defId: 'pilot', senior: false, occupied: false }
    );
    let next = applyAction(s, { type: 'activate-specialist', uid: 'mentor' });
    expect(next.pending).toMatchObject([{ kind: 'action-step', remaining: [{ options: ['journal'], orPromote: true }] }]);
    next = applyAction(next, { type: 'do-promote', stepIndex: 0 });
    expect(next.pending).toEqual([{ kind: 'promote', seat }]);
    next = applyAction(next, { type: 'choose-promote', uid: 'pilot' });
    expect(next.pending).toEqual([]);
    expect(next.players[seat]!.specialists.find((sp) => sp.uid === 'pilot')!.senior).toBe(true);
  });
});

describe('journals and Dive tokens as printed', () => {
  it('has no yellow field where the card shows none', () => {
    const fields = Object.fromEntries(REGULAR_JOURNALS.map((j) => [j.id, j.fields.join(' ')]));
    expect(fields).toMatchObject({
      'journal-3': 'brown green',
      'journal-4': 'brown green',
      'journal-5': 'brown green',
      'journal-6': 'brown green',
      'journal-13': 'blue brown',
      'journal-18': 'brown',
      'journal-19': 'brown',
      'journal-20': 'green',
      'journal-22': 'yellow brown',
    });
  });

  it('gives the research that the token shows', () => {
    const four = DIVE_TOKENS.filter((t) => t.research === 4).map((t) => t.id);
    expect(four).toEqual(['dive-promote', 'dive-any-attr', 'dive-4res']);
    expect(DIVE_TOKENS.filter((t) => t.research === 3)).toHaveLength(9);
  });
});

describe('the kept Dive token', () => {
  function withToken(): { s: EndeavorState; p: PlayerState; seat: number } {
    const s = table();
    const seat = s.activePlayer;
    const p = s.players[seat]!;
    p.research = 0;
    p.stagingDiscs = 2;
    p.storedDiveToken = 'dive-disc';
    return { s, p, seat };
  }

  it('may be used before the crew works, and counts as a turn by itself', () => {
    const { s, seat } = withToken();
    expect(() => applyAction(s, { type: 'end-turn' })).toThrow();
    const used = applyAction(s, { type: 'use-stored-dive', mode: 'effect' });
    expect(used.players[seat]!.stagingDiscs).toBe(3);
    const crew = used.players[seat]!.specialists.find((sp) => !sp.occupied)!;
    expect(applyAction(used, { type: 'activate-specialist', uid: crew.uid }).turnActivated).toBe(true);
    const ended = applyAction(used, { type: 'end-turn' });
    expect(ended.activePlayer).not.toBe(seat);
    expect(ended.players[seat]!.passed).toBe(false);
    expect('tokenUsed' in ended).toBe(false);
  });

  it('is one: keeping a second token means using the first one', () => {
    const { s, seat } = withToken();
    s.pending = [{ kind: 'dive-resolve', seat, tokenId: 'dive-sonar' }];
    let next = applyAction(s, { type: 'resolve-dive', mode: 'store' });
    expect(next.players[seat]!.storedDiveToken).toBe('dive-sonar');
    expect(next.pending).toEqual([{ kind: 'dive-resolve', seat, tokenId: 'dive-disc', spend: true }]);
    expect(() => applyAction(next, { type: 'resolve-dive', mode: 'store' })).toThrow();
    next = applyAction(next, { type: 'resolve-dive', mode: 'research' });
    expect(next.players[seat]!.research).toBe(3);
    expect(next.pending).toEqual([]);
  });
});

describe('team goals as printed', () => {
  const progress = (s: EndeavorState, id: string) => {
    s.activeBonusGoals = [id];
    return evaluateCoopGoals(s).details.at(-1)!;
  };

  it('asks for the printed numbers', () => {
    expect(BONUS_GOALS.map((b) => [b.title, ...Object.values(b.thresholds)])).toEqual([
      ['Scholarly', 6, 12, 18, 24],
      ['Thorough', 4, 7, 9, 11],
      ['Esteemed', 22, 40, 56, 70],
      ['Resourceful', 22, 40, 56, 70],
      ['Synergistic', 11, 9, 7, 6],
      ['Dedicated', 5, 9, 13, 16],
    ]);
  });

  it('Scholarly: research left over, on a kept token too', () => {
    const s = table(2, 'coop');
    s.players[0]!.research = 7;
    s.players[0]!.storedDiveToken = null;
    s.players[1]!.research = 2;
    s.players[1]!.storedDiveToken = 'dive-sonar';
    expect(progress(s, 'bonus-0')).toMatchObject({ current: 12, target: 12, met: true });
  });

  it('Thorough: no empty site and no Dive token', () => {
    const s = table(2, 'coop');
    s.zones = [];
    const reef = putZone(s, 'dying-reef', 0);
    const def = zoneById('dying-reef');
    const sites = [
      ...def.sonarTracks.flatMap((t) => t.spaces.map((x) => x.id)),
      ...def.conserveSites.map((c) => c.id),
      ...def.journalSites.map((j) => j.id),
    ];
    reef.discs = Object.fromEntries(sites.map((id) => [id, 0]));
    expect(progress(s, 'bonus-1').current).toBe(1);
    reef.diveTokens = ['dive-disc'];
    expect(progress(s, 'bonus-1').current).toBe(0);
    reef.diveTokens = [];
    delete reef.discs[sites[0]!];
    expect(progress(s, 'bonus-1').current).toBe(0);
  });

  it('Esteemed and Resourceful: the numbers in the track spaces', () => {
    const s = table(2, 'coop');
    s.players[0]!.attributes = { reputation: 12, inspiration: 9, coordination: 3, ingenuity: 1 };
    s.players[1]!.attributes = { reputation: 10, inspiration: 9, coordination: 5, ingenuity: 2 };
    expect(progress(s, 'bonus-2')).toMatchObject({ current: 40, target: 40, met: true });
    expect(progress(s, 'bonus-3')).toMatchObject({ current: 11, met: false });
  });

  it('Synergistic: a disc or a submarine of everybody', () => {
    const s = table(2, 'coop');
    s.zones = [];
    const star = putZone(s, 'sea-star', 2);
    putZone(s, 'calm-seas', 1);
    s.players[0]!.vessels = [{ id: 'a', zoneId: 'sea-star' }];
    s.players[1]!.vessels = [{ id: 'b', zoneId: 'calm-seas' }];
    expect(progress(s, 'bonus-4').current).toBe(0);
    star.discs = { j1: 1 };
    expect(progress(s, 'bonus-4').current).toBe(1);
  });

  it('Dedicated: crew members who are not promoted', () => {
    const s = table(2, 'coop');
    const crew = (n: number, senior: boolean) =>
      Array.from({ length: n }, (_, i) => ({ uid: `${senior}${i}`, defId: 'pilot', senior, occupied: false }));
    s.players[0]!.specialists = [...crew(4, false), ...crew(2, true)];
    s.players[1]!.specialists = crew(5, false);
    expect(progress(s, 'bonus-5')).toMatchObject({ current: 9, target: 9, met: true });
  });
});

describe('setbacks as printed', () => {
  it('Exhaustion: everybody takes one disc back from a protected place', () => {
    let s = table(2, 'coop');
    const reef = putZone(s, 'dying-reef', 0);
    const [c1, c2] = zoneById('dying-reef').conserveSites.map((c) => c.id);
    reef.discs = { [c1!]: 0, [c2!]: 0 };
    s = nextRoundWith(s, 'setback-0');
    // The other player has no disc on a protected place and is not asked
    expect(s.pending).toEqual([{ kind: 'return-disc', seat: 0, from: 'conserve' }]);
    const discs = s.players[0]!.stagingDiscs;
    s = applyAction(s, { type: 'return-disc', zoneId: 'dying-reef', siteId: c2! });
    expect(s.players[0]!.stagingDiscs).toBe(discs + 1);
    expect(s.zones.find((z) => z.zoneId === 'dying-reef')!.discs).toEqual({ [c1!]: 0 });
    expect(s.phase).toBe('recruit');
  });

  it('Tsunami and Volcanic Activity: two zones, or as far as they can go', () => {
    const start = table(2, 'coop');
    start.zones = [];
    putZone(start, 'atoll', 1);
    putZone(start, 'sea-star', 2);
    putZone(start, 'calm-seas', 3);
    putZone(start, 'looking-glass', 2);
    putZone(start, 'carbonate-spires', 2);
    start.players[0]!.vessels = [{ id: 'a', zoneId: 'calm-seas' }, { id: 'b', zoneId: 'atoll' }];
    start.players[1]!.vessels = [{ id: 'c', zoneId: 'sea-star' }, { id: 'd', zoneId: 'carbonate-spires' }];
    const at = (s: EndeavorState) => s.players.flatMap((p) => p.vessels.map((v) => v.zoneId));
    const before = start.players.map((p) => ({ ...p.attributes }));

    const left = nextRoundWith(structuredClone(start), 'setback-1');
    expect(at(left)).toEqual(['atoll', 'atoll', 'atoll', 'carbonate-spires']);
    expect(left.events!.filter((e) => e.kind === 'drift')).toHaveLength(2);
    // No arrival bonus
    expect(left.players.map((p) => p.attributes)).toEqual(before);

    const up = nextRoundWith(structuredClone(start), 'setback-2');
    expect(at(up)).toEqual(['calm-seas', 'atoll', 'sea-star', 'sea-star']);
  });

  it('Protected Waters: the fullest depth-3 zone is replaced, submarines stay in place', () => {
    const s = table(2, 'coop');
    const spires = putZone(s, 'carbonate-spires', 2, ['dive-disc']);
    const other = putZone(s, s.zoneDecks[3][0]!, 1);
    const site = zoneById('carbonate-spires').sonarTracks[0]?.spaces[0]?.id ?? 'j1';
    spires.discs = { [site]: 1 };
    s.players[0]!.vessels = [{ id: 'a', zoneId: 'carbonate-spires' }];
    const discs = s.players[1]!.stagingDiscs;
    const top = s.zoneDecks[3][0]!;

    const next = nextRoundWith(structuredClone(s), 'setback-3');
    expect(next.pending).toEqual([]);
    expect(next.zones.some((z) => z.zoneId === 'carbonate-spires')).toBe(false);
    expect(next.zones.find((z) => z.zoneId === top)).toMatchObject({ col: 2, depth: 3, discs: {} });
    expect(next.players[0]!.vessels[0]!.zoneId).toBe(top);
    expect(next.players[1]!.stagingDiscs).toBe(discs + 1);
    expect(next.diveDiscard).toContain('dive-disc');

    // A tie: the player who starts the round chooses
    spires.discs = {};
    const tie = nextRoundWith(structuredClone(s), 'setback-3');
    expect(tie.pending).toEqual([
      { kind: 'close-zone', seat: tie.wavePlayer, options: ['carbonate-spires', other.zoneId] },
    ]);
    const chosen = applyAction(tie, { type: 'close-zone', zoneId: other.zoneId });
    expect(chosen.zones.some((z) => z.zoneId === other.zoneId)).toBe(false);
    expect(chosen.zones.some((z) => z.zoneId === 'carbonate-spires')).toBe(true);
  });

  it('Government Intervention: a disc at depth 1 or 2 goes to the supply', () => {
    let s = table(2, 'coop');
    putZone(s, 'carbonate-spires', 2).discs = { j1: 1 };
    putZone(s, 'sea-star', 2).discs = { j1: 1 };
    expect(returnableDiscs(s, 1, 'shallow')).toEqual([{ zoneId: 'sea-star', siteId: 'j1' }]);
    s = nextRoundWith(s, 'setback-4');
    expect(s.pending).toEqual([{ kind: 'return-disc', seat: 1, from: 'shallow' }]);
    const discs = s.players[1]!.stagingDiscs;
    expect(() => applyAction(s, { type: 'return-disc', zoneId: 'carbonate-spires', siteId: 'j1' })).toThrow();
    s = applyAction(s, { type: 'return-disc', zoneId: 'sea-star', siteId: 'j1' });
    expect(s.players[1]!.stagingDiscs).toBe(discs);
    expect(s.pending).toEqual([]);
  });

  it('Funding Shortage: the lowest track by two, or a promoted specialist back', () => {
    let s = table(2, 'coop');
    s.players[0]!.attributes = { reputation: 3, inspiration: 3, coordination: 5, ingenuity: 4 };
    s.players[0]!.specialists = [
      { uid: 'leader', defId: 'team-leader', senior: true, occupied: false },
      { uid: 'pilot', defId: 'pilot', senior: true, occupied: true },
    ];
    s.players[1]!.attributes = { reputation: 0, inspiration: 3, coordination: 5, ingenuity: 4 };
    s = nextRoundWith(s, 'setback-5');
    // The other player's lowest track is at 0 already: nothing to lose, no question
    expect(s.pending).toEqual([{ kind: 'funding', seat: 0 }]);
    expect(fundingOptions(s, 0)).toMatchObject({ attrs: ['reputation', 'inspiration'], crew: [{ uid: 'pilot' }] });
    expect(() => applyAction(s, { type: 'cut-track', attr: 'coordination' })).toThrow();
    expect(() => applyAction(s, { type: 'demote', uid: 'leader' })).toThrow();
    expect(applyAction(s, { type: 'cut-track', attr: 'inspiration' }).players[0]!.attributes.inspiration).toBe(1);

    const discs = s.players[0]!.stagingDiscs;
    const back = applyAction(s, { type: 'demote', uid: 'pilot' });
    expect(back.players[0]!.specialists[1]).toMatchObject({ senior: false, occupied: false });
    expect(back.players[0]!.stagingDiscs).toBe(discs);
    expect(back.players[0]!.attributes).toEqual(s.players[0]!.attributes);
  });

  it.each(SETBACKS.map((sb) => [sb.title, sb.id]))('%s: the computer answers it', (_, id) => {
    for (let seed = 1; seed <= 6; seed++) {
      let s = createGame({
        players: FACTIONS.slice(0, 3).map((faction, i) => ({ name: `P${i}`, faction, ai: true })),
        mode: 'coop',
        seed,
      });
      while (s.round < 3 || s.phase !== 'activation' || s.pending.length > 0) s = applyAction(s, chooseAiAction(s));
      s = nextRoundWith(s, id);
      let steps = 0;
      while (s.pending.length > 0 && ++steps < 20) s = applyAction(s, chooseAiAction(s));
      expect(s.pending).toEqual([]);
      expect(lastEvents(s)).toContain('setback');
    }
  });
});

describe('who sits in a seat', () => {
  it('lets the computer stand in at any moment, and the person come back', () => {
    let s = createGame({
      players: [
        { name: 'Rose', faction: 'sharks', ai: false },
        { name: 'Max', faction: 'rangers', ai: false },
      ],
      scenarioId: 'mission-3',
      seed: 5,
    });
    // In the middle of a question
    expect(s.pending[0]!.kind).toBe('pick-launch');
    s = applyAction(s, { type: 'stand-in', seat: 0, on: true });
    expect(s.players[0]).toMatchObject({ ai: true, standIn: true });
    expect(s.pending[0]!.kind).toBe('pick-launch');
    s = applyAction(s, { type: 'stand-in', seat: 0, on: false });
    expect(s.players[0]!.ai).toBe(false);
    expect('standIn' in s.players[0]!).toBe(false);
    expect(() => applyAction(s, { type: 'stand-in', seat: 0, on: false })).toThrow();
    expect(lastEvents(s).slice(-2)).toEqual(['away', 'back']);
  });

  it('lets a friend take over from a computer player, with a name of their own', () => {
    const s = createGame({
      players: [
        { name: 'Rose', faction: 'sharks', ai: false },
        { name: 'Nora', faction: 'rangers', ai: true },
      ],
      seed: 5,
    });
    expect(() => applyAction(s, { type: 'take-over', seat: 0, name: 'Ida' })).toThrow();
    expect(() => applyAction(s, { type: 'take-over', seat: 1, name: 'Rose' })).toThrow();
    expect(() => applyAction(s, { type: 'take-over', seat: 1, name: '  rose  ' })).toThrow();
    const next = applyAction(s, { type: 'take-over', seat: 1, name: 'Ida' });
    expect(next.players[1]).toMatchObject({ name: 'Ida', ai: false });
    expect(next.events!.at(-1)).toMatchObject({ kind: 'take-over', seat: 1, name: 'Nora' });
  });

  it('phrases tracks for the viewed player, keeps own in-progress actions out of newsFor, and shows tie-break marker counts', () => {
    const rose = personOf('Rose', false);
    expect(trackText('reputation', 2, rose)).toBe('Rose can hire specialists up to level 2.');
    expect(trackText('inspiration', 1, rose)).toBe('Rose gets 1 new disc every round.');
    expect(trackText('coordination', 2, rose)).toBe('Every round Rose takes back 2 discs from the crew.');
    expect(trackText('ingenuity', 2, rose)).toBe('Rose can sail 2 zones far, down to depth 2.');
    expect(trackText('coordination', 1)).toBe('Every round you take back 1 disc from your crew.');

    let s = createGame({
      players: [
        { name: 'Rose', faction: 'sharks', ai: false },
        { name: 'Max', faction: 'rangers', ai: false },
      ],
      seed: 9,
    });
    s = applyAction(s, { type: 'recruit', defId: 'sonar-operator' });
    s = applyAction(s, { type: 'recruit', defId: 'reef-diver' });
    // Now activation starts on Rose's turn.
    const before = newsFor(s, 0, 0);
    expect(before.length).toBeGreaterThan(0);
    const sonarUid = s.players[0]!.specialists.find((sp) => sp.defId === 'sonar-operator')!.uid;
    s = applyAction(s, { type: 'activate-specialist', uid: sonarUid });
    expect(newsFor(s, 0, 0)).toEqual(before);

    // End the match with equal points and 3 vs 1 Impact markers.
    s.round = s.maxRounds;
    s.phase = 'activation';
    s.pending = [];
    s.turnActivated = false;
    s.players[0]!.attributes.reputation = 2;
    s.players[1]!.attributes.reputation = 2;
    s.players[0]!.stagingDiscs = 0;
    s.players[1]!.stagingDiscs = 0;
    s.players[0]!.research = 0;
    s.players[1]!.research = 0;
    s.impactOccupancy = { 'm1-0': [0], 'm1-10': [0], 'm1-18': [0], 'm1-19': [1] };
    s.players[0]!.passed = true;
    s.players[1]!.passed = false;
    s.activePlayer = 1;
    const end = applyAction(s, { type: 'pass' });
    expect(end.phase).toBe('game-over');
    const tie = winnersOf(end, 0);
    expect(tie.seats).toEqual([0]);
    expect(tie.reason).toContain('(3 to 1)');
  });
});
