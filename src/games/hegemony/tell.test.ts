import { describe, expect, it } from 'vitest';
import { runHegemonyAiStep } from './ai';
import { createHegemonyGame, performBasicAction, submitElectionVote } from './engine';
import { finalRows, ledgerNotes, newsFor, nowText, roundMoment, scoreNotes, tieReason, voteParts } from './tell';
import type { HegemonyState } from './types';

const game = (playerCount: 2 | 3 | 4 = 2, seed = 77): HegemonyState =>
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

describe('plain-word table lines (tell.ts)', () => {
  it('tells who acts, who watches, and who comes next', () => {
    const g = game(2);
    expect(nowText(g, { me: 'working' })).toMatch(/^Your turn:/);
    expect(nowText(g, { me: 'capitalist' })).toBe('Sam (Working Class) is choosing a card. You are next.');
    expect(nowText(g, { me: null })).toBe('You are watching. Sam (Working Class) is choosing a card.');
    expect(nowText(g, { me: 'working', shared: true })).toMatch(/^Sam, it is your turn:/);
  });

  it('tracks what happened since this player moved, and shows the own move right after', () => {
    let g = game(2);
    g = performBasicAction(g, 'working', g.players.working.hand[0].id, { kind: 'political_pressure' });
    expect(newsFor(g, { me: 'working' })[0]).toMatch(/^You /);
    expect(newsFor(g, { me: 'capitalist' })[0]).toMatch(/^Sam /);
  });

  it('explains votes without leaking others before the count and keeps ignored cubes in 2P', () => {
    let g = game(2);
    g.players.working.goods.influence = 2;
    g = performBasicAction(g, 'working', g.players.working.hand[0].id, {
      kind: 'propose_bill',
      policyId: 'taxation',
      target: 'B',
      immediateVote: true,
    });
    expect(nowText(g, { me: 'working' })).toMatch(/Your own proposal/);
    expect(nowText(g, { me: 'capitalist' })).toMatch(/Sam wants a vote right now/);
    g = submitElectionVote(g, 'working', 'favor', 1);
    expect(nowText(g, { me: 'working' })).toBe('You voted for it with 1 Influence. Waiting for Rose.');
    expect(nowText(g, { me: 'working', shared: true })).toBe('You voted for it. Waiting for Rose.');
    g = submitElectionVote(g, 'capitalist', 'against', 0);
    const vote = g.cutscenes?.find((c) => c.vote)?.vote;
    expect(vote).toBeDefined();
    const parts = voteParts(vote!, 2);
    expect(parts.filter((p) => p.cube)).toHaveLength(5);
    expect(parts.filter((p) => p.votes === 0).every((p) => p.role === 'middle')).toBe(true);
  });

  it('sums finalRows exactly to each player final score and explains ties', () => {
    let g = game(3, 9);
    for (const r of g.turnOrder) g.players[r].isAi = true;
    while (g.phase !== 'game_over') g = runHegemonyAiStep(g);
    const rows = finalRows(g);
    for (const r of g.turnOrder) {
      const sum = rows.reduce((n, row) => n + row.points[r], 0);
      expect(sum).toBe(g.finalBreakdown![r].total);
    }
    const prod = g.cutscenes?.find((c) => c.kind === 'production');
    const score = g.cutscenes?.find((c) => c.kind === 'scoring');
    expect(prod?.ledger?.working).toBeDefined();
    expect(score?.scores?.working).toBeDefined();
    expect(ledgerNotes('working', prod!.ledger!.working!, true).length).toBeGreaterThan(0);
    expect(scoreNotes(score!.scores!.working!).length).toBeGreaterThan(0);
    // Force a tie to check tieReason wording
    const tied: HegemonyState = {
      ...g,
      winnerRole: g.turnOrder[0],
      players: {
        ...g.players,
        [g.turnOrder[0]]: { ...g.players[g.turnOrder[0]], vp: 999 },
        [g.turnOrder[1]]: { ...g.players[g.turnOrder[1]], vp: 999 },
      },
    };
    expect(tieReason(tied)).toMatch(/tie/i);
    expect(nowText(g, { me: 'working', counted: false })).toBe('Counting the final points…');
    expect(nowText(g, { me: null, counted: false })).toBe('You are watching. Counting the final points…');
  });

  it('announces new rounds, loans, and the last round plainly', () => {
    const g = game(2);
    g.round = 2;
    g.players.working.loans = 1;
    expect(roundMoment(g, 'working').title).toBe('Round 2 of 5');
    expect(roundMoment(g, 'working').text).toMatch(/loan cost 5/);
    g.round = 5;
    expect(roundMoment(g, 'working').title).toBe('The last round');
  });
});
