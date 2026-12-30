import { describe, expect, it } from 'vitest';
import { ideas, runHegemonyAiStep } from './ai';
import { computeTaxMultiplier, getCorporateTax } from './data';
import {
  canStrike,
  continueFromProduction,
  continueFromScoring,
  createHegemonyGame,
  dealClasses,
  endTurn,
  getActiveRole,
  getPopulation,
  getTotalWorkersForClass,
  isCompanyOperational,
  performBasicAction,
  performFreeAction,
  playActionCardEffect,
  setStandIn,
  submitElectionVote,
  takeOver,
} from './engine';
import type { HegemonyCard, HegemonyState, LogEntry, RoleId } from './types';
import { fillNames, ledgerParts, logText } from './words';

describe('Hegemony: Lead Your Class to Victory Engine', () => {
  it('initializes official 2P, 3P, and 4P starting states accurately', () => {
    const g2 = createHegemonyGame({ playerCount: 2, seats: {}, seed: 2026 });
    expect(g2.turnOrder).toEqual(['working', 'capitalist']);
    expect(computeTaxMultiplier(g2.policies)).toBe(5);
    expect(getTotalWorkersForClass(g2, 'working')).toBe(10);
    expect(getPopulation(g2, 'working')).toBe(3);
    expect(g2.players.working.money).toBe(30);
    expect(g2.players.capitalist.revenue).toBe(120);
    expect(g2.players.working.hand).toHaveLength(7);
    expect(g2.players.capitalist.hand).toHaveLength(7);
    expect(g2.votingBag).toEqual({ working: 8, middle: 8, capitalist: 8 });

    const g4 = createHegemonyGame({ playerCount: 4, seats: {}, seed: 2026 });
    expect(g4.turnOrder).toEqual(['working', 'middle', 'capitalist', 'state']);
    expect(getTotalWorkersForClass(g4, 'working')).toBe(10);
    expect(getTotalWorkersForClass(g4, 'middle')).toBe(10);
    expect(g4.players.middle.money).toBe(40);
    expect(g4.players.state.money).toBe(120);
    expect(g4.stateEvents).toHaveLength(2);
    expect(g4.stateAgenda).not.toBeNull();
  });

  it('computes exact official Tax Multiplier and Corporate Tax brackets', () => {
    const base = {
      fiscal: 'C' as const,
      labor: 'B' as const,
      taxation: 'A' as const,
      healthcare: 'B' as const,
      education: 'C' as const,
      foreignTrade: 'B' as const,
      immigration: 'B' as const,
    };
    expect(computeTaxMultiplier(base)).toBe(5); // 3 + 2*(1+0)
    expect(computeTaxMultiplier({ ...base, healthcare: 'A', education: 'A' })).toBe(11); // 3 + 2*(2+2)
    expect(computeTaxMultiplier({ ...base, taxation: 'B', healthcare: 'A', education: 'B' })).toBe(5); // 2 + (2+1)
    expect(computeTaxMultiplier({ ...base, taxation: 'C', healthcare: 'A', education: 'A' })).toBe(1);

    expect(getCorporateTax(81, 'A')).toBe(24);
    expect(getCorporateTax(81, 'B')).toBe(15);
    expect(getCorporateTax(81, 'C')).toBe(7);
  });

  it('supports Free Actions (Prosperity VP) and Immediate Parliamentary Votes', () => {
    let g = createHegemonyGame({
      playerCount: 2,
      seats: {
        working: { name: 'Workers', isAi: false },
        capitalist: { name: 'Capitalists', isAi: false },
      },
      seed: 42,
    });
    // Give Working Class 3 Health to test Use Healthcare Free Action
    g.players.working.goods.health = 3;
    g = performFreeAction(g, 'working', { kind: 'use_healthcare' });
    expect(g.players.working.prosperity).toBe(1);
    expect(g.players.working.vp).toBe(3); // +1 from Prosperity track +2 from Healthcare
    expect(getTotalWorkersForClass(g, 'working')).toBe(11);
    expect(g.players.working.usedFreeActionThisTurn).toBe(true);

    // Propose Fiscal Policy 1C -> 1B with Immediate Vote (spends 1 Influence)
    const cardId = g.players.working.hand[0].id;
    g = performBasicAction(g, 'working', cardId, {
      kind: 'propose_bill',
      policyId: 'fiscal',
      target: 'B',
      immediateVote: true,
    });
    expect(g.activeElection).not.toBeNull();
    expect(g.activeElection!.drawnCubes).toHaveLength(5);

    // Resolve vote with both human stances
    g = submitElectionVote(g, 'working', 'favor', 0);
    g = submitElectionVote(g, 'capitalist', 'against', 0);
    expect(g.activeElection).toBeNull();
    // Turn advances to Capitalist after immediate vote resolves
    expect(g.turnOrder[g.activeRoleIndex]).toBe('capitalist');
  });

  it.each([2, 3, 4] as const)(
    'simulates a complete 5-round %i-player AI match cleanly to Final Scoring',
    (count) => {
      let state: HegemonyState = createHegemonyGame({
        playerCount: count,
        seats: {
          working: { name: 'WC AI', isAi: true },
          middle: { name: 'MC AI', isAi: true },
          capitalist: { name: 'CC AI', isAi: true },
          state: { name: 'State AI', isAi: true },
        },
        seed: 1000 + count,
      });

      let guard = 0;
      while (state.phase !== 'game_over' && guard < 400) {
        const next = runHegemonyAiStep(state);
        expect(next).not.toBe(state);
        state = next;
        guard += 1;
      }

      expect(state.phase).toBe('game_over');
      expect(state.round).toBe(5);
      expect(state.winnerRole).not.toBeNull();
      expect(state.finalBreakdown).not.toBeNull();
      for (const r of state.turnOrder) {
        expect(Number.isFinite(state.players[r].vp)).toBe(true);
        expect(state.players[r].vp).toBeGreaterThanOrEqual(0);
      }
    }
  );

  it('generates deterministic worker IDs across identical seeds without Math.random()', () => {
    const setupOpts = {
      playerCount: 2 as const,
      seats: {
        working: { name: 'Workers', isAi: false },
        capitalist: { name: 'Capitalists', isAi: false },
      },
      seed: 7777,
    };
    let g1 = createHegemonyGame(setupOpts);
    let g2 = createHegemonyGame(setupOpts);

    // Immigration during setup already spawns workers deterministically
    expect(g1.unemployedWorkers.map((w) => w.id)).toEqual(g2.unemployedWorkers.map((w) => w.id));

    // Spawning via Use Healthcare also generates identical deterministic IDs
    g1.players.working.goods.health = 3;
    g2.players.working.goods.health = 3;
    g1 = performFreeAction(g1, 'working', { kind: 'use_healthcare' });
    g2 = performFreeAction(g2, 'working', { kind: 'use_healthcare' });
    expect(g1.unemployedWorkers.map((w) => w.id)).toEqual(g2.unemployedWorkers.map((w) => w.id));
    expect(g1.unemployedWorkers[g1.unemployedWorkers.length - 1].id).toMatch(/^ww_r1_\d+$/);
  });

  it('requires proposer to spend 1 Influence to break a tied Election, else rejects the Bill', () => {
    const makeTiedElectionState = (proposerInfluence: number): HegemonyState => {
      const g = createHegemonyGame({
        playerCount: 2,
        seats: {
          working: { name: 'Workers', isAi: false },
          capitalist: { name: 'Capitalists', isAi: false },
        },
        seed: 123,
      });
      g.players.working.goods.influence = proposerInfluence;
      g.players.capitalist.goods.influence = 0;
      g.activeElection = {
        policyId: 'fiscal',
        fromSection: 'C',
        targetSection: 'B',
        proposer: 'working',
        stances: { working: 'favor', middle: 'against', capitalist: 'against', state: 'against' },
        // 2 working vs 2 capitalist (+ 1 neutral middle in 2P) -> 2-2 tie
        drawnCubes: ['working', 'working', 'capitalist', 'capitalist', 'middle'],
        influenceBids: {},
        confirmedRoles: [],
        immediate: true,
      };
      return g;
    };

    // Case 1: Proposer has 1 Influence -> spends 1 Influence to break tie and PASS bill
    let withInf = makeTiedElectionState(1);
    withInf = submitElectionVote(withInf, 'working', 'favor', 0);
    withInf = submitElectionVote(withInf, 'capitalist', 'against', 0);
    expect(withInf.activeElection).toBeNull();
    expect(withInf.policies.fiscal).toBe('B');
    expect(withInf.players.working.goods.influence).toBe(0);

    // Case 2: Proposer has 0 Influence -> tie CANNOT be broken, bill is REJECTED
    let withoutInf = makeTiedElectionState(0);
    withoutInf = submitElectionVote(withoutInf, 'working', 'favor', 0);
    withoutInf = submitElectionVote(withoutInf, 'capitalist', 'against', 0);
    expect(withoutInf.activeElection).toBeNull();
    expect(withoutInf.policies.fiscal).toBe('C');
    expect(withoutInf.players.working.goods.influence).toBe(0);
  });

  it('keeps the latest scenes, so that two in a row are both seen', () => {
    let g = createHegemonyGame({
      playerCount: 2,
      seats: {
        working: { name: 'Workers', isAi: false },
        capitalist: { name: 'Capitalists', isAi: false },
      },
      seed: 901,
    });
    expect(g.cutscenes ?? []).toEqual([]);

    const strikeCo = g.companies.find(canStrike)!;
    g = performBasicAction(g, 'working', g.players.working.hand[0].id, { kind: 'strike', companyUid: strikeCo.uid });

    g.activeRoleIndex = 0;
    g.players.working.goods.influence = 2;
    g = performBasicAction(g, 'working', g.players.working.hand[0].id, {
      kind: 'propose_bill',
      policyId: 'fiscal',
      target: 'B',
      immediateVote: true,
    });
    g = submitElectionVote(g, 'working', 'favor', 0);
    g = submitElectionVote(g, 'capitalist', 'against', 0);
    expect(g.cutscenes!.map((e) => [e.seq, e.kind, e.role])).toEqual([
      [1, 'strike', 'working'],
      [2, 'election', 'working'],
    ]);
    expect(g.cutscenes![0].companies).toEqual([{ name: strikeCo.name, image: strikeCo.image }]);
  });

  it('returns prevState unchanged for illegal actions (wrong turn, non-adjacent policy, repeated free action)', () => {
    let g = createHegemonyGame({
      playerCount: 2,
      seats: {
        working: { name: 'Workers', isAi: false },
        capitalist: { name: 'Capitalists', isAi: false },
      },
      seed: 902,
    });
    // Capitalist cannot act on Working Class turn
    expect(
      performBasicAction(g, 'capitalist', g.players.capitalist.hand[0].id, {
        kind: 'political_pressure',
      })
    ).toBe(g);

    // Non-adjacent policy shift C -> A rejected
    expect(
      performBasicAction(g, 'working', g.players.working.hand[0].id, {
        kind: 'propose_bill',
        policyId: 'fiscal',
        target: 'A',
      })
    ).toBe(g);

    // Unaffordable immediateVote rejected
    g.players.working.goods.influence = 0;
    expect(
      performBasicAction(g, 'working', g.players.working.hand[0].id, {
        kind: 'propose_bill',
        policyId: 'fiscal',
        target: 'B',
        immediateVote: true,
      })
    ).toBe(g);

    // Second free action in the same turn rejected
    g.players.working.goods.health = 10;
    g = performFreeAction(g, 'working', { kind: 'use_healthcare' });
    expect(g.players.working.usedFreeActionThisTurn).toBe(true);
    expect(performFreeAction(g, 'working', { kind: 'use_healthcare' })).toBe(g);
  });

  it('AI use_education prefers a skill matching an open company slot on the board', () => {
    let g = createHegemonyGame({
      playerCount: 2,
      seats: {
        working: { name: 'WC AI', isAi: true },
        capitalist: { name: 'CC', isAi: false },
      },
      seed: 903,
    });
    g.players.working.goods.health = 0;
    g.players.working.goods.luxury = 0;
    g.players.working.goods.education = getPopulation(g, 'working');
    // Force only one open company slot requiring 'media'
    g.companies = [
      {
        uid: 'test_media_co',
        defId: 'test_media',
        name: 'Daily Press',
        owner: 'capitalist',
        industry: 'media',
        cost: 20,
        produces: 'influence',
        baseOutput: 2,
        machineryBonus: 0,
        automated: false,
        slots: ['media'],
        wages: [10, 15, 20],
        wageLevel: 2,
        workers: [],
        bonusWorker: null,
        strike: false,
        machinery: false,
        active: true,
        image: '',
      },
    ];
    g.unemployedWorkers = [
      { id: 'u1', owner: 'working', skill: 'unskilled', committed: false },
    ];
    const eduIdea = ideas(g, 'working').find((x) => x.action.kind === 'use_education');
    expect(eduIdea?.action.kind === 'use_education' && eduIdea.action.targetSkill).toBe('media');
    const next = performFreeAction(g, 'working', eduIdea!.action as Extract<NonNullable<typeof eduIdea>['action'], { kind: 'use_education' }>);
    const upgraded = next.unemployedWorkers.find((w) => w.id === 'u1')
      ?? next.companies.flatMap((c) => c.workers).find((w) => w.id === 'u1');
    expect(upgraded?.skill).toBe('media');
  });

  it('sells multiple goods in one export action and scores 1 point per kind for the Middle Class', () => {
    let g = people(4, 21);
    const card = g.players.capitalist.hand[0];
    g.activeRoleIndex = g.turnOrder.indexOf('capitalist');
    g.players.capitalist.goods.food = 10;
    g.players.capitalist.goods.luxury = 10;
    const { food, luxury } = g.exportCard.offers;
    const revBefore = g.players.capitalist.revenue;
    g = performBasicAction(g, 'capitalist', card.id, { kind: 'export_goods', good: 'food', more: ['luxury'] });
    expect(g.players.capitalist.goods.food).toBe(10 - food.qty);
    expect(g.players.capitalist.goods.luxury).toBe(10 - luxury.qty);
    expect(g.players.capitalist.revenue).toBe(revBefore + food.payout + luxury.payout);

    // Reject if any selected good is short
    let gShort = people(4, 22);
    gShort.activeRoleIndex = gShort.turnOrder.indexOf('capitalist');
    gShort.players.capitalist.goods.food = 10;
    gShort.players.capitalist.goods.luxury = 0;
    expect(performBasicAction(gShort, 'capitalist', gShort.players.capitalist.hand[0].id, { kind: 'export_goods', good: 'food', more: ['luxury'] })).toBe(gShort);

    // Middle Class gets 1 point per kind sold
    let gm = people(4, 23);
    gm.activeRoleIndex = gm.turnOrder.indexOf('middle');
    gm.players.middle.goods.food = 10;
    gm.players.middle.goods.luxury = 10;
    const vpBefore = gm.players.middle.vp;
    const moneyBefore = gm.players.middle.money;
    gm = performBasicAction(gm, 'middle', gm.players.middle.hand[0].id, { kind: 'export_goods', good: 'food', more: ['luxury'] });
    expect(gm.players.middle.vp).toBe(vpBefore + 2);
    expect(gm.players.middle.money).toBe(moneyBefore + gm.exportCard.offers.food.payout + gm.exportCard.offers.luxury.payout);

    // State can sell both health and education in one trip
    let gs = people(4, 24);
    gs.activeRoleIndex = gs.turnOrder.indexOf('state');
    gs.publicServices.health = 10;
    gs.publicServices.education = 10;
    const stMoneyBefore = gs.players.state.money;
    const { health, education } = gs.exportCard.offers;
    gs = performBasicAction(gs, 'state', gs.players.state.hand[0].id, { kind: 'export_goods', good: 'health', more: ['education'] });
    expect(gs.publicServices.health).toBe(10 - health.qty);
    expect(gs.publicServices.education).toBe(10 - education.qty);
    expect(gs.players.state.money).toBe(stMoneyBefore + health.payout + education.payout);
  });
});

const people = (playerCount: 2 | 3 | 4, seed = 5): HegemonyState =>
  createHegemonyGame({
    playerCount,
    seats: {
      working: { name: 'Sam', isAi: false },
      middle: { name: 'Max', isAi: false },
      capitalist: { name: 'Rose', isAi: false },
      state: { name: 'Lena', isAi: false },
    },
    seed,
  });

const computers = (playerCount: 2 | 3 | 4, seed: number): HegemonyState => {
  const g = people(playerCount, seed);
  for (const r of g.turnOrder) g.players[r].isAi = true;
  return g;
};

describe('who leads which class', () => {
  const person = (wish?: RoleId) => ({ isAi: false, wish });
  const computer = { isAi: true };

  it('gives people what they wished for and the computers the rest', () => {
    expect(dealClasses([person('capitalist'), person('working'), computer, computer])).toEqual(['capitalist', 'working', 'middle', 'state']);
    expect(dealClasses([person('capitalist'), computer])).toEqual(['capitalist', 'working']);
  });

  it('deals again when a wish is taken or not in play', () => {
    expect(dealClasses([person('working'), person('working')])).toEqual(['working', 'capitalist']);
    expect(dealClasses([person('state'), person('middle')])).toEqual(['working', 'capitalist']);
    expect(dealClasses([person('middle'), person('middle'), person()])).toEqual(['middle', 'working', 'capitalist']);
  });

  it('gives the State to a person before a computer', () => {
    expect(dealClasses([person('working'), person(), computer, computer])).toEqual(['working', 'state', 'middle', 'capitalist']);
  });
});

const cardIn = (g: HegemonyState, role: RoleId, title: string): HegemonyCard => {
  const p = g.players[role];
  const card = [...p.hand, ...p.deck].find((c) => c.title === title)!;
  p.deck = p.deck.filter((c) => c.id !== card.id);
  if (!p.hand.some((c) => c.id === card.id)) p.hand = [card, ...p.hand];
  return card;
};

describe('Somebody is gone, comes back, or comes late', () => {
  it('lets the computer play a turn for a person, and gives the seat back', () => {
    let g = people(3);
    g = setStandIn(g, 'working', true);
    expect(g.players.working).toMatchObject({ name: 'Sam', isAi: true, standIn: true });
    expect(setStandIn(g, 'working', true)).toBe(g);
    while (getActiveRole(g) === 'working') g = runHegemonyAiStep(g);
    expect(getActiveRole(g)).toBe('middle');
    g = setStandIn(g, 'working', false);
    expect(g.players.working).toMatchObject({ isAi: false, standIn: false });
    expect(setStandIn(g, 'working', false)).toBe(g);
  });

  it('never makes a real computer player a person by mistake', () => {
    const g = computers(2, 5);
    expect(setStandIn(g, 'capitalist', true)).toBe(g);
    expect(setStandIn(g, 'capitalist', false)).toBe(g);
  });

  it('casts the vote the table waits for at once, without spending Influence', () => {
    let g = people(3);
    g.players.capitalist.goods.influence = 4;
    g = performBasicAction(g, 'working', g.players.working.hand[0].id, {
      kind: 'propose_bill',
      policyId: 'labor',
      target: 'A',
      immediateVote: true,
    });
    g = submitElectionVote(g, 'working', 'favor', 0);
    g = submitElectionVote(g, 'middle', 'against', 0);
    expect(g.activeElection).not.toBeNull();
    g = setStandIn(g, 'capitalist', true);
    expect(g.activeElection).toBeNull();
    expect(g.players.capitalist.goods.influence).toBe(4);
    const vote = g.cutscenes!.at(-1)!.vote!;
    expect(vote.stances.capitalist).toBe('against');
    expect(vote.influence.capitalist).toBe(0);
  });

  it('ends the turn of somebody who left after the main action', () => {
    let g = people(2);
    g.activeRoleIndex = 1;
    g = performBasicAction(g, 'capitalist', g.players.capitalist.hand[0].id, { kind: 'lobby' });
    expect(g.mainDone).toBe(true);
    g = setStandIn(g, 'capitalist', true);
    for (let i = 0; i < 2 && g.mainDone; i++) g = runHegemonyAiStep(g);
    expect(getActiveRole(g)).toBe('working');
    expect(g.actionTurn).toBe(2);
  });

  it('gives a computer class to a late friend, under a name nobody else has', () => {
    let g = people(3);
    g.players.middle.isAi = true;
    g = takeOver(g, 'middle', 'Rose');
    expect(g.players.middle).toMatchObject({ name: 'Rose 2', isAi: false });
    expect(takeOver(g, 'middle', 'Ida')).toBe(g);
  });
});

describe('One free action, before or after the main action (printed player aids)', () => {
  it('keeps the turn open after the main action while a free action is possible', () => {
    let g = people(2);
    g.activeRoleIndex = 1;
    g = performBasicAction(g, 'capitalist', g.players.capitalist.hand[0].id, { kind: 'lobby' });
    expect(getActiveRole(g)).toBe('capitalist');
    // One main action only
    expect(performBasicAction(g, 'capitalist', g.players.capitalist.hand[0].id, { kind: 'lobby' })).toBe(g);
    expect(playActionCardEffect(g, 'capitalist', g.players.capitalist.hand[0].id)).toBe(g);

    const priced = performFreeAction(g, 'capitalist', { kind: 'adjust_price', good: 'food', price: 15 });
    expect(priced.players.capitalist.prices.food).toBe(15);
    expect(getActiveRole(priced)).toBe('working');
    expect(priced.mainDone).toBe(false);

    const ended = endTurn(g, 'capitalist');
    expect(ended.players.capitalist.prices.food).toBe(12);
    expect(getActiveRole(ended)).toBe('working');
    expect(endTurn(ended, 'working')).toBe(ended);
  });

  it('goes on at once when there is none, when it was taken before, and for a computer', () => {
    let g = people(2);
    g = performBasicAction(g, 'working', g.players.working.hand[0].id, { kind: 'political_pressure' });
    expect(getActiveRole(g)).toBe('capitalist');
    g = performFreeAction(g, 'capitalist', { kind: 'adjust_price', good: 'food', price: 15 });
    expect(getActiveRole(g)).toBe('capitalist');
    g = performBasicAction(g, 'capitalist', g.players.capitalist.hand[0].id, { kind: 'lobby' });
    expect(getActiveRole(g)).toBe('working');

    let c = people(2);
    c.activeRoleIndex = 1;
    c.players.capitalist.isAi = true;
    c = performBasicAction(c, 'capitalist', c.players.capitalist.hand[0].id, { kind: 'lobby' });
    expect(getActiveRole(c)).toBe('working');
  });

  it('stays open after a vote held at once', () => {
    let g = people(2);
    g.activeRoleIndex = 1;
    g = performBasicAction(g, 'capitalist', g.players.capitalist.hand[0].id, {
      kind: 'propose_bill',
      policyId: 'labor',
      target: 'C',
      immediateVote: true,
    });
    g = submitElectionVote(g, 'capitalist', 'favor', 0);
    g = submitElectionVote(g, 'working', 'against', 0);
    expect(g.activeElection).toBeNull();
    expect([getActiveRole(g), g.mainDone]).toEqual(['capitalist', true]);
  });
});

describe('Actions with two targets (printed player aids)', () => {
  it('buys up to the population from each of two sellers', () => {
    const g = people(3);
    const pop = getPopulation(g, 'working');
    g.players.working.money = 200;
    g.players.capitalist.goods.health = 5;
    const card = g.players.working.hand[0].id;
    const both = performBasicAction(g, 'working', card, {
      kind: 'buy_goods',
      good: 'health',
      source: 'public',
      qty: pop,
      second: { source: 'capitalist', qty: pop },
    });
    expect(both.players.working.goods.health).toBe(2 * pop);
    expect(both.players.working.money).toBe(200 - pop * 5 - pop * 8);
    expect(both.players.capitalist.revenue).toBe(g.players.capitalist.revenue + pop * 8);

    const buy = (second: { source: 'public' | 'capitalist'; qty: number }) =>
      performBasicAction(g, 'working', card, { kind: 'buy_goods', good: 'health', source: 'public', qty: pop, second });
    expect(buy({ source: 'public', qty: 1 })).toBe(g);
    g.players.working.money = pop * 5 + 7;
    expect(buy({ source: 'capitalist', qty: 1 })).toBe(g);
  });

  it('strikes at up to two companies of others, never at its own farm', () => {
    let g = people(3);
    const [a, b] = g.companies.filter(canStrike);
    const card = g.players.working.hand[0].id;
    const struck = performBasicAction(g, 'working', card, { kind: 'strike', companyUid: a.uid, secondUid: b.uid });
    expect(struck.companies.filter((c) => c.strike).map((c) => c.uid)).toEqual([a.uid, b.uid]);
    expect(performBasicAction(g, 'working', card, { kind: 'strike', companyUid: a.uid, secondUid: a.uid })).toBe(g);

    g = playActionCardEffect(g, 'working', cardIn(g, 'working', 'Cooperative Farm Initiative').id);
    g.activeRoleIndex = 0;
    g.mainDone = false;
    const farm = g.companies.find((c) => c.owner === 'working')!;
    for (const w of farm.workers) w.committed = false;
    expect(farm.workers.length).toBeGreaterThan(0);
    expect(performBasicAction(g, 'working', g.players.working.hand[0].id, { kind: 'strike', companyUid: farm.uid })).toBe(g);
  });
});

describe('Cards that work at one company', () => {
  it('puts the machine where the player wants it, and refuses a company that cannot take one', () => {
    const g = people(2);
    g.activeRoleIndex = 1;
    const card = cardIn(g, 'capitalist', 'Industrial Automation').id;
    const mall = g.companies.find((c) => c.defId === 'cap_start_mall')!;
    const after = playActionCardEffect(g, 'capitalist', card, mall.uid);
    expect(after.companies.filter((c) => c.machinery).map((c) => c.uid)).toEqual([mall.uid]);
    const pub = g.companies.find((c) => c.owner === 'state')!;
    expect(playActionCardEffect(g, 'capitalist', card, pub.uid)).toBe(g);
    // Without a choice the first one that fits
    expect(playActionCardEffect(g, 'capitalist', card).companies.find((c) => c.machinery)?.defId).toBe('cap_start_supermarket');
  });

  it('sends unskilled workers to the farm first', () => {
    const g = people(2);
    g.unemployedWorkers = [
      { id: 'a', owner: 'working', skill: 'media', committed: false },
      { id: 'b', owner: 'working', skill: 'unskilled', committed: false },
      { id: 'c', owner: 'working', skill: 'unskilled', committed: false },
      { id: 'd', owner: 'working', skill: 'unskilled', committed: false },
    ];
    const after = playActionCardEffect(g, 'working', cardIn(g, 'working', 'Cooperative Farm Initiative').id);
    expect(after.companies.find((c) => c.owner === 'working')!.workers.map((w) => w.id)).toEqual(['b', 'c', 'd']);
    expect(after.unemployedWorkers.map((w) => w.id)).toEqual(['a']);
  });
});

describe('Votes', () => {
  const open = () =>
    performBasicAction(people(3), 'working', people(3).players.working.hand[0].id, {
      kind: 'propose_bill',
      policyId: 'taxation',
      target: 'B',
      immediateVote: true,
    });

  it('counts every class once, in any order, and only when all have voted', () => {
    let g = open();
    g = submitElectionVote(g, 'capitalist', 'favor', 1);
    expect(submitElectionVote(g, 'capitalist', 'against', 0)).toBe(g);
    expect(submitElectionVote(g, 'state', 'against', 0)).toBe(g);
    g = submitElectionVote(g, 'working', 'favor', 0);
    expect(g.activeElection).not.toBeNull();
    g = submitElectionVote(g, 'middle', 'favor', 0);
    expect(g.activeElection).toBeNull();
    const scene = g.cutscenes!.at(-1)!;
    expect(scene.vote).toMatchObject({ policyId: 'taxation', from: 'A', to: 'B', favor: 6, against: 0, passed: true });
    expect(scene.vote!.points.working).toBe(3);
    expect(g.policies.taxation).toBe('B');
    expect(g.players.working.vp).toBe(3);
  });

  it('lets a computer spend Influence against a law as well, but not on a vote that is as good as decided', () => {
    const bids = new Set<string>();
    for (let seed = 1; seed < 60; seed++) {
      let g = people(3, seed);
      g.players.capitalist.isAi = true;
      g.players.capitalist.goods.influence = 5;
      g = performBasicAction(g, 'working', g.players.working.hand[0].id, {
        kind: 'propose_bill',
        policyId: 'labor',
        target: 'A',
        immediateVote: true,
      });
      const el = g.activeElection!;
      expect(el.stances.capitalist).toBe('against');
      const favor = el.drawnCubes.filter((c) => el.stances[c] === 'favor').length;
      bids.add(`${Math.max(favor, 5 - favor)}:${el.influenceBids.capitalist}`);
    }
    expect([...bids].sort()).toEqual(['3:2', '4:0', '5:0']);
  });
});

describe('The end of a round in numbers', () => {
  it('adds up for every class in every round, at every table size', () => {
    for (const count of [2, 3, 4] as const) {
      let g = computers(count, 40 + count);
      for (let i = 0; i < 600 && g.phase !== 'game_over'; i++) {
        const seen = g.cutsceneSeq ?? 0;
        const vpBefore = Object.fromEntries(g.turnOrder.map((r) => [r, g.players[r].vp]));
        g = runHegemonyAiStep(g);
        for (const e of (g.cutscenes ?? []).filter((x) => x.seq > seen)) {
          for (const r of g.turnOrder) {
            const l = e.ledger?.[r];
            if (l) expect(l.before + ledgerParts(r, l).reduce((n, p) => n + p.amount, 0)).toBe(l.after);
            const s = e.scores?.[r];
            if (s && e.kind === 'scoring') expect(s.gained).toBeGreaterThanOrEqual(0);
          }
        }
        if (g.phase === 'scoring') {
          const scores = g.cutscenes!.filter((e) => e.kind === 'scoring').at(-1)!.scores!;
          for (const r of g.turnOrder) expect(scores[r]!.total).toBe(g.players[r].vp);
        }
        expect(vpBefore).toBeDefined();
      }
      expect(g.phase).toBe('game_over');
      for (const r of g.turnOrder) {
        const f = g.finalBreakdown![r];
        expect(f.assetVp).toBe(f.goodsVp! + f.moneyVp!);
        expect(f.total).toBe(Math.max(0, f.baseVp + f.policyVp + f.assetVp - f.loanPenalty));
      }
    }
  });

  it('takes no employment tax for a company on strike', () => {
    const taxes = (strike: boolean) => {
      const g = people(2);
      g.actionTurn = 5;
      g.activeRoleIndex = 1;
      g.players.capitalist.usedFreeActionThisTurn = true;
      const mall = g.companies.find((c) => c.defId === 'cap_start_mall')!;
      mall.strike = strike;
      // The same income with and without the strike
      mall.wages = [0, 0, 0];
      const running = g.companies.filter((c) => c.owner === 'capitalist' && isCompanyOperational(c)).length;
      const end = performBasicAction(g, 'capitalist', g.players.capitalist.hand[0].id, { kind: 'political_pressure' });
      expect(end.phase).toBe('production');
      expect(end.companies.some((c) => c.strike)).toBe(false);
      const ledger = end.cutscenes!.at(-1)!.ledger!.capitalist!;
      expect(ledger.onStrike).toEqual(strike ? ['Shopping Mall'] : []);
      return { running, paid: ledger.taxes };
    };
    const normal = taxes(false);
    const struck = taxes(true);
    expect(struck.running).toBe(normal.running - 1);
    expect(normal.paid - struck.paid).toBe(5);
  });

  it('charges Middle Class income tax only for external companies that actually run', () => {
    const mcTaxes = (strike: boolean, missingWorker = false) => {
      const g = people(3);
      g.actionTurn = 5;
      g.activeRoleIndex = 2;
      g.players.capitalist.usedFreeActionThisTurn = true;
      const ext = g.companies.find((c) => c.owner !== 'middle' && c.workers.some((w) => w.owner === 'middle'))
        ?? (() => {
          const c = g.companies.find((co) => co.owner === 'capitalist' && !co.automated && co.workers.length > 0)!;
          c.workers[0] = { ...c.workers[0], owner: 'middle' };
          return c;
        })();
      ext.strike = strike;
      if (missingWorker && ext.workers.length > 0) ext.workers.pop();
      const end = performBasicAction(g, 'capitalist', g.players.capitalist.hand[0].id, { kind: 'political_pressure' });
      expect(end.phase).toBe('production');
      return end.cutscenes!.at(-1)!.ledger!.middle!.taxes;
    };
    const running = mcTaxes(false);
    expect(mcTaxes(true)).toBeLessThan(running);
    expect(mcTaxes(false, true)).toBeLessThan(running);
  });
});

describe('The story of the match', () => {
  it('has a name or "you" in every line, and no codes', () => {
    for (const count of [2, 3, 4] as const) {
      let g = computers(count, 70 + count);
      g.players.working.name = 'Sam';
      const seen = new Set<string>();
      for (let i = 0; i < 600 && g.phase !== 'game_over'; i++) {
        g = runHegemonyAiStep(g);
        for (const line of g.log.slice(0, 12)) {
          seen.add(logText(line, g.players, 'working'));
          seen.add(logText(line, g.players, null));
        }
        for (const e of g.cutscenes ?? []) seen.add(fillNames(e.summary, g.players, 'capitalist'));
      }
      for (const text of seen) expect(text).not.toMatch(/[{}₻]|undefined|NaN|\bVP\b|\bL[123]\b/);
      expect([...seen].some((t) => t.startsWith('You sent '))).toBe(true);
      expect([...seen].some((t) => t.startsWith('Sam sent '))).toBe(true);
    }
  });

  it('writes computers with a small "the" in the middle of a sentence', () => {
    const g = createHegemonyGame({ playerCount: 2, seats: {}, seed: 1 });
    expect(fillNames('{capitalist} built it. {working} paid {capitalist}, not {capitalist\'s} bank.', g.players, 'working')).toBe(
      "The Capitalists built it. You paid the Capitalists, not the Capitalists' bank."
    );
    expect(fillNames("{working's} money", g.players, 'working')).toBe('Your money');
  });
});

describe('A match saved before scenes, stand-ins and the new story lines', () => {
  it('goes on to the end', () => {
    let g = computers(4, 91);
    g.log = ['R1 · Hegemony started (4P).'];
    for (const key of ['mainDone', 'cutscenes', 'cutsceneSeq'] as const) delete g[key];
    g = JSON.parse(JSON.stringify(g)) as HegemonyState;
    for (let i = 0; i < 600 && g.phase !== 'game_over'; i++) {
      const next = runHegemonyAiStep(g);
      expect(next).not.toBe(g);
      g = next;
    }
    expect(g.phase).toBe('game_over');
    expect((g.log[0] as LogEntry).id).toBeGreaterThan(50);
  });

  it('goes on from the pages at the end of a round', () => {
    let g = computers(2, 92);
    while (g.phase === 'action') g = runHegemonyAiStep(g);
    delete g.cutscenes;
    g = continueFromProduction(g);
    expect(g.phase).toBe('scoring');
    g = continueFromScoring(g);
    expect([g.phase, g.round]).toEqual(['action', 2]);
  });
});
