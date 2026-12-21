import { describe, expect, it } from 'vitest';
import { runHegemonyAiStep } from './ai';
import { computeTaxMultiplier, getCorporateTax } from './data';
import {
  createHegemonyGame,
  getPopulation,
  getTotalWorkersForClass,
  performBasicAction,
  performFreeAction,
  submitElectionVote,
} from './engine';
import type { HegemonyState } from './types';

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

  it('emits structured lastCutscene events with monotonic seq on elections, strikes, and demonstrations', () => {
    let g = createHegemonyGame({
      playerCount: 2,
      seats: {
        working: { name: 'Workers', isAi: false },
        capitalist: { name: 'Capitalists', isAi: false },
      },
      seed: 901,
    });
    expect(g.lastCutscene ?? null).toBeNull();

    // Strike cutscene
    const strikeCo = g.companies.find(
      (c) => !c.automated && c.active && c.wageLevel <= 2 && c.workers.some((w) => w.owner === 'working' && !w.committed)
    );
    expect(strikeCo).toBeDefined();
    g = performBasicAction(g, 'working', g.players.working.hand[0].id, {
      kind: 'strike',
      companyUid: strikeCo!.uid,
    });
    expect(g.lastCutscene?.kind).toBe('strike');
    expect(g.lastCutscene?.role).toBe('working');
    const strikeSeq = g.lastCutscene!.seq;

    // Immediate vote cutscene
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
    expect(g.lastCutscene?.kind).toBe('election');
    expect(g.lastCutscene!.seq).toBeGreaterThan(strikeSeq);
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
    const next = runHegemonyAiStep(g);
    const upgraded = next.unemployedWorkers.find((w) => w.id === 'u1')
      ?? next.companies.flatMap((c) => c.workers).find((w) => w.id === 'u1');
    expect(upgraded?.skill).toBe('media');
  });
});
