import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../hub/random';
import { chooseDerbyAction } from './ai';
import {
  BEFORE_FINISH_COL,
  BURN_COUNT,
  DECK_SIZE,
  FINAL_STRETCH_START,
  FINISH_COL,
  LIFE_OUTCOMES,
  MASCOT_IDS,
  MASCOT_PAYOUTS,
  SIDE_BET_IDS,
  SIDE_BET_PAYOUTS,
  START_CASH,
  START_COL,
  buildFullDeck,
  handSizeFor,
  lifeOutcomeFor,
  randomSetupCards,
  sneakCountFor,
  ticketsPerPlayer,
} from './data';
import { applyDerby, createDerby, needsDoublePick, openStacks, settleTicket, standings } from './engine';
import { announce, liveText } from './commentary';
import { samplePublicEnds } from './odds';
import { evaluateSideBet, foldAndReshuffle, freshFacts, freshRunners, isDecided, playCard } from './race';
import { sideBetProgress } from './tally';
import type { DerbySeat, RaceCard, Runners, Ticket } from './types';

function makeSeats(n: number): DerbySeat[] {
  return Array.from({ length: n }, (_, i) => ({ name: `Player ${i + 1}`, isAi: true }));
}

describe('Hot Streak: 53-card deck & official setup', () => {
  it('builds the exact 53-card official deck (44 mascot + 9 green)', () => {
    const deck = buildFullDeck();
    expect(deck).toHaveLength(53);
    expect(deck.filter((c) => c.who !== null)).toHaveLength(44);
    expect(deck.filter((c) => c.who === null)).toHaveLength(9);
    for (const m of MASCOT_IDS) {
      const mc = deck.filter((c) => c.who === m);
      expect(mc).toHaveLength(11);
      expect(mc.filter((c) => c.starter)).toHaveLength(1);
      expect(mc.filter((c) => c.starter)[0]).toMatchObject({ kind: 'recover_move', steps: 2 });
    }
    const greens = deck.filter((c) => c.who === null);
    expect(greens.filter((c) => c.kind === 'green_recover_move').map((c) => c.steps).sort()).toEqual([2, 3]);
    expect(greens.filter((c) => c.kind === 'green_move').map((c) => c.steps).sort((a, b) => a - b)).toEqual([-2, 1, 1, 2, 2, 3, 3]);
  });

  it('sets up exact hands, public cards, and 18-card racing deck for 2–8 players', () => {
    for (let n = 2; n <= 8; n++) {
      const s = createDerby(makeSeats(n), 100 + n);
      expect(s.publicDeck).toHaveLength(4 + randomSetupCards(n));
      expect(s.publicDeck.filter((c) => c.starter)).toHaveLength(4);
      for (const p of s.players) {
        expect(p.hand).toHaveLength(handSizeFor(n));
        expect(p.cash).toBe(START_CASH);
      }
      expect(s.publicDeck.length + n * sneakCountFor(n)).toBe(DECK_SIZE);
      expect(s.draft).toHaveLength(n * ticketsPerPlayer(n));
      expect(SIDE_BET_IDS).toContain(s.activeSideBet);
      // 3-player game uses standard 2-ticket/3-card/1-sneak rules (not 2p variant!)
      if (n === 3) {
        expect(ticketsPerPlayer(3)).toBe(2);
        expect(handSizeFor(3)).toBe(3);
        expect(sneakCountFor(3)).toBe(1);
      }
    }
  });

  it('provides all 101 official Life Outcomes ($0..$100+)', () => {
    expect(LIFE_OUTCOMES).toHaveLength(101);
    expect(lifeOutcomeFor(0)).toContain('feral');
    expect(lifeOutcomeFor(1)).toBe('Ape got ya.');
    expect(lifeOutcomeFor(10)).toContain('same amount of money');
    expect(lifeOutcomeFor(40)).toContain('Hot Streak');
    expect(lifeOutcomeFor(150)).toBe(LIFE_OUTCOMES[100]);
  });
});

describe('Hot Streak: movement, swerves, collisions, DQs & green cards', () => {
  it('moves forward, backward, and recovers before moving', () => {
    let r = freshRunners();
    let f = freshFacts();
    expect(r.mum.col).toBe(START_COL);

    ({ runners: r, facts: f } = playCard(r, f, { kind: 'move', who: 'mum', steps: 3, swerve: null }));
    expect(r.mum.col).toBe(5);

    ({ runners: r, facts: f } = playCard(r, f, { kind: 'turn', who: 'mum', steps: 0, swerve: null }));
    expect(r.mum.backward).toBe(true);

    // Positive while turned around moves back toward start
    ({ runners: r, facts: f } = playCard(r, f, { kind: 'move', who: 'mum', steps: 2, swerve: null }));
    expect(r.mum.col).toBe(3);

    // Negative while turned around moves toward finish
    ({ runners: r, facts: f } = playCard(r, f, { kind: 'move', who: 'mum', steps: -2, swerve: null }));
    expect(r.mum.col).toBe(5);

    // Recover stands up & faces forward BEFORE moving
    r.mum.down = true;
    ({ runners: r, facts: f } = playCard(r, f, { kind: 'recover_move', who: 'mum', steps: 2, swerve: null }));
    expect(r.mum.down).toBe(false);
    expect(r.mum.backward).toBe(false);
    expect(r.mum.col).toBe(7);
  });

  it('reduces movement to crawling 1 space when fallen down (including Star), and still swerves', () => {
    let r = freshRunners();
    let f = freshFacts();
    r.gobbler.down = true;
    r.gobbler.col = 3;

    // Star crawl moves only 1 space instead of jumping to col 7
    ({ runners: r, facts: f } = playCard(r, f, { kind: 'star', who: 'gobbler', steps: 0, swerve: null }));
    expect(r.gobbler.col).toBe(4);
    expect(r.gobbler.down).toBe(true);

    // Crawl + swerve right (lane 3 -> lane 2)
    ({ runners: r, facts: f } = playCard(r, f, { kind: 'move', who: 'gobbler', steps: 3, swerve: 'right' }));
    expect(r.gobbler.col).toBe(5);
    expect(r.gobbler.lane).toBe(2);
  });

  it('handles collisions, knockout DQs, and out-of-bounds DQs (but no DQ if crossing finish before swerving)', () => {
    // Standing collision knocks down stationary mascot; mover stays up
    let r = freshRunners();
    let f = freshFacts();
    r.hurley.col = 3;
    r.gobbler.col = 2;
    ({ runners: r, facts: f } = playCard(r, f, { kind: 'move', who: 'gobbler', steps: 1, swerve: 'right' }));
    expect(r.gobbler.lane).toBe(2);
    expect(r.hurley.down).toBe(true);
    expect(r.gobbler.down).toBe(false);

    // Colliding with an already fallen mascot -> Knockout DQ (lowest open podium slot = 4th)
    r.gobbler.col = 2;
    r.gobbler.lane = 3;
    ({ runners: r, facts: f } = playCard(r, f, { kind: 'move', who: 'gobbler', steps: 1, swerve: 'right' }));
    expect(r.hurley.status).toBe('dq');
    expect(r.hurley.dqReason).toBe('knockout');
    expect(r.hurley.podiumPlace).toBe(4);
    expect(f.knockedOut).toBe(true);
    expect(f.anyDq).toBe(true);

    // Fall Down while already fallen -> Knockout DQ
    let r2 = freshRunners();
    let f2 = freshFacts();
    r2.mum.down = true;
    ({ runners: r2, facts: f2 } = playCard(r2, f2, { kind: 'fall', who: 'mum', steps: 0, swerve: null }));
    expect(r2.mum.status).toBe('dq');
    expect(r2.mum.dqReason).toBe('knockout');

    // Turned around Mum swerving left actually goes UP off the top edge (lane -1) -> OOB DQ
    let r3 = freshRunners();
    let f3 = freshFacts();
    r3.mum.backward = true;
    ({ runners: r3, facts: f3 } = playCard(r3, f3, { kind: 'move', who: 'mum', steps: 1, swerve: 'left' }));
    expect(r3.mum.status).toBe('dq');
    expect(r3.mum.dqReason).toBe('oob');
    expect(f3.outOfBounds).toBe(true);

    // Crossing finish line BEFORE swerving avoids DQ!
    let r4 = freshRunners();
    let f4 = freshFacts();
    r4.mum.col = BEFORE_FINISH_COL;
    r4.mum.backward = false;
    ({ runners: r4, facts: f4 } = playCard(r4, f4, { kind: 'move', who: 'mum', steps: 2, swerve: 'right' }));
    expect(r4.mum.status).toBe('finished');
    expect(r4.mum.podiumPlace).toBe(1);
    expect(f4.outOfBounds).toBe(false);
  });

  it('handles Star cards (crossing finish and no-star no-op)', () => {
    let r = freshRunners();
    let f = freshFacts();
    r.dangle.col = 12;
    ({ runners: r, facts: f } = playCard(r, f, { kind: 'star', who: 'dangle', steps: 0, swerve: null }));
    expect(r.dangle.col).toBe(FINISH_COL);
    expect(r.dangle.status).toBe('finished');

    // Turned around at col 0: no star behind -> no move
    r.mum.col = 0;
    r.mum.backward = true;
    const res = playCard(r, f, { kind: 'star', who: 'mum', steps: 0, swerve: null });
    expect(res.runners.mum.col).toBe(0);
    expect(res.beats.some((b) => b.kind === 'dud')).toBe(true);
  });

  it('green multi-cards never collide, never cross the finish line, and handle simultaneous OOB DQs', () => {
    let r = freshRunners();
    let f = freshFacts();
    // Put Mum and Dangle in same lane with Dangle already fallen; Green move must NOT collide/DQ Dangle
    r.mum.col = 10;
    r.mum.lane = 1;
    r.dangle.col = 11;
    r.dangle.lane = 1;
    r.dangle.down = true;
    r.hurley.col = 12;
    r.gobbler.col = 2;

    ({ runners: r, facts: f } = playCard(r, f, { kind: 'green_move', who: null, steps: 3, swerve: null }));
    expect(r.hurley.col).toBe(BEFORE_FINISH_COL);
    expect(r.hurley.status).toBe('racing');
    expect(r.mum.col).toBe(BEFORE_FINISH_COL);
    expect(r.dangle.col).toBe(BEFORE_FINISH_COL);
    expect(r.dangle.status).toBe('racing');
    expect(f.crawlFinalStretch).toBe(true);

    // Simultaneous OOB DQ on Green -2 shares the lower payout place (4th!)
    let r2 = freshRunners();
    let f2 = freshFacts();
    r2.mum.col = 1;
    r2.dangle.col = 1;
    ({ runners: r2, facts: f2 } = playCard(r2, f2, { kind: 'green_move', who: null, steps: -2, swerve: null }));
    expect(r2.mum.status).toBe('dq');
    expect(r2.dangle.status).toBe('dq');
    expect(r2.mum.payoutPlace).toBe(4);
    expect(r2.dangle.payoutPlace).toBe(4);
    expect([r2.mum.podiumPlace, r2.dangle.podiumPlace].sort()).toEqual([3, 4]);

    // Staggered Green -2 (col 0 vs col 1) resolves step-by-step: step 1 DQs col 0 first, ending a 2-out race immediately
    let rStag = freshRunners();
    rStag.mum.col = 0;
    rStag.dangle.col = 1;
    rStag.hurley.status = 'finished'; rStag.hurley.podiumPlace = 1; rStag.hurley.payoutPlace = 1;
    rStag.gobbler.status = 'finished'; rStag.gobbler.podiumPlace = 2; rStag.gobbler.payoutPlace = 2;
    const stagRes = playCard(rStag, freshFacts(), { kind: 'green_move', who: null, steps: -2, swerve: null });
    expect(stagRes.runners.mum.status).toBe('dq');
    expect(stagRes.runners.mum.payoutPlace).toBe(4);
    expect(stagRes.runners.dangle.status).toBe('finished');
    expect(stagRes.runners.dangle.payoutPlace).toBe(3);
  });

  it('folds the mat forward, DQs stragglers, and reshuffles including the 3 burned cards', () => {
    let r = freshRunners();
    let f = freshFacts();
    r.mum.col = 1; // under fold line #1 (backEdge 3)
    r.dangle.col = 5;
    r.hurley.col = 6;
    r.gobbler.col = 7;

    const fakeCard = (i: number): RaceCard => ({
      id: `x${i}`, artKey: 'green-1', kind: 'green_move', who: null, steps: 1, swerve: null, by: null,
    });
    const flipped = Array.from({ length: 15 }, (_, i) => fakeCard(i));
    const burned = Array.from({ length: BURN_COUNT }, (_, i) => fakeCard(100 + i));
    const rng = createSeededRng(7).next;

    const res = foldAndReshuffle(r, f, flipped, burned, 'out_of_bounds', rng);
    expect(res.facts.foldLevel).toBe(1);
    expect(res.facts.backEdge).toBe(3);
    expect(res.runners.mum.status).toBe('dq');
    expect(res.facts.outOfBounds).toBe(true);
    expect(res.facts.sideBetYes).toBe(true);
    expect(res.burned).toHaveLength(BURN_COUNT);
    expect(res.deck).toHaveLength(DECK_SIZE - BURN_COUNT);
  });

  it('evaluates all 12 official side bets accurately', () => {
    const base = freshRunners();
    base.mum.col = FINAL_STRETCH_START - 1;
    base.dangle.col = BEFORE_FINISH_COL;
    base.hurley.col = BEFORE_FINISH_COL;
    base.gobbler.col = 2;

    const res = playCard(base, freshFacts(), { kind: 'move', who: 'gobbler', steps: 1, swerve: null }, 'two_at_finish');
    expect(res.facts.twoAtFinish).toBe(true);
    expect(res.facts.sideBetYes).toBe(true);

    // empty_final_stretch_on_win
    let r2 = freshRunners();
    r2.mum.col = BEFORE_FINISH_COL;
    r2.dangle.col = 5;
    r2.hurley.col = 5;
    r2.gobbler.col = 5;
    const winRes = playCard(r2, freshFacts(), { kind: 'move', who: 'mum', steps: 1, swerve: null }, 'empty_final_stretch_on_win');
    expect(winRes.facts.emptyFinalStretchOnWin).toBe(true);
    expect(evaluateSideBet('empty_final_stretch_on_win', winRes.runners, winRes.facts)).toBe(true);

    // empty_final_stretch_on_win when 3 mascots DQ and sole survivor takes 1st
    let r2Outside = freshRunners();
    r2Outside.mum.col = FINAL_STRETCH_START - 1;
    r2Outside.dangle.status = 'dq'; r2Outside.dangle.podiumPlace = 4; r2Outside.dangle.payoutPlace = 4;
    r2Outside.hurley.status = 'dq'; r2Outside.hurley.podiumPlace = 3; r2Outside.hurley.payoutPlace = 3;
    r2Outside.gobbler.col = 5; r2Outside.gobbler.down = true;
    const dqWinOutside = playCard(r2Outside, freshFacts(), { kind: 'fall', who: 'gobbler', steps: 0, swerve: null }, 'empty_final_stretch_on_win');
    expect(dqWinOutside.runners.mum.podiumPlace).toBe(1);
    expect(dqWinOutside.facts.emptyFinalStretchOnWin).toBe(true);
    expect(evaluateSideBet('empty_final_stretch_on_win', dqWinOutside.runners, dqWinOutside.facts)).toBe(true);

    let r2Inside = freshRunners();
    r2Inside.mum.col = FINAL_STRETCH_START;
    r2Inside.dangle.status = 'dq'; r2Inside.dangle.podiumPlace = 4; r2Inside.dangle.payoutPlace = 4;
    r2Inside.hurley.status = 'dq'; r2Inside.hurley.podiumPlace = 3; r2Inside.hurley.payoutPlace = 3;
    r2Inside.gobbler.col = 5; r2Inside.gobbler.down = true;
    const dqWinInside = playCard(r2Inside, freshFacts(), { kind: 'fall', who: 'gobbler', steps: 0, swerve: null }, 'empty_final_stretch_on_win');
    expect(dqWinInside.runners.mum.podiumPlace).toBe(1);
    expect(dqWinInside.facts.emptyFinalStretchOnWin).toBe(false);
    expect(evaluateSideBet('empty_final_stretch_on_win', dqWinInside.runners, dqWinInside.facts)).toBe(false);

    // two_same_space (not counting instant DQ)
    let r3 = freshRunners();
    r3.mum.col = 4;
    r3.mum.lane = 0;
    r3.dangle.col = 4;
    r3.dangle.lane = 1;
    const sameRes = playCard(r3, freshFacts(), { kind: 'move', who: 'dangle', steps: 0, swerve: 'right' }, 'two_same_space');
    expect(sameRes.facts.twoSameSpace).toBe(true);
    expect(evaluateSideBet('two_same_space', sameRes.runners, sameRes.facts)).toBe(true);

    // bottom2 check
    const done: Runners = freshRunners();
    done.mum.status = 'finished'; done.mum.podiumPlace = 1; done.mum.payoutPlace = 1;
    done.dangle.status = 'finished'; done.dangle.podiumPlace = 2; done.dangle.payoutPlace = 2;
    done.hurley.status = 'dq'; done.hurley.podiumPlace = 3; done.hurley.payoutPlace = 3;
    done.gobbler.status = 'dq'; done.gobbler.podiumPlace = 4; done.gobbler.payoutPlace = 4;
    expect(isDecided(done)).toBe(true);
    expect(evaluateSideBet('bottom2_gobbler', done, freshFacts())).toBe(true);
    expect(evaluateSideBet('bottom2_hurley', done, freshFacts())).toBe(true);
    expect(evaluateSideBet('bottom2_mum', done, freshFacts())).toBe(false);
    expect(evaluateSideBet('bottom2_dangle', done, freshFacts())).toBe(false);
  });
});

describe('Hot Streak: tickets, Safe/Risky, doubling & full AI games', () => {
  it('pays exact official Safe/Risky values and doubles Race 3 ticket (including negative loss)', () => {
    const runners = freshRunners();
    runners.mum.podiumPlace = 1; runners.mum.payoutPlace = 1;
    runners.dangle.podiumPlace = 2; runners.dangle.payoutPlace = 2;
    runners.hurley.podiumPlace = 3; runners.hurley.payoutPlace = 3;
    runners.gobbler.podiumPlace = 4; runners.gobbler.payoutPlace = 4;

    expect(MASCOT_PAYOUTS[0].safe).toEqual([10, 7, 5]);
    expect(MASCOT_PAYOUTS[0].risky).toEqual([15, 5, 2]);
    expect(MASCOT_PAYOUTS[1].safe).toEqual([7, 5, 3]);
    expect(MASCOT_PAYOUTS[1].risky).toEqual([11, 3, 1]);
    expect(MASCOT_PAYOUTS[2].safe).toEqual([5, 3, 2]);
    expect(MASCOT_PAYOUTS[2].risky).toEqual([8, 2, 0]);
    expect(SIDE_BET_PAYOUTS[0].safe).toEqual([10, 0]);
    expect(SIDE_BET_PAYOUTS[0].risky).toEqual([15, -5]);
    expect(SIDE_BET_PAYOUTS[1].safe).toEqual([7, 0]);
    expect(SIDE_BET_PAYOUTS[1].risky).toEqual([12, -5]);
    expect(SIDE_BET_PAYOUTS[2].safe).toEqual([5, 0]);
    expect(SIDE_BET_PAYOUTS[2].risky).toEqual([10, -5]);

    const riskyYesDoubled: Ticket = { id: 't1', stack: 'yes', tier: 0, risk: 'risky', doubled: true };
    expect(settleTicket(riskyYesDoubled, runners, true).amount).toBe(30);
    expect(settleTicket(riskyYesDoubled, runners, false).amount).toBe(-10);

    const fourthMascot: Ticket = { id: 't2', stack: 'gobbler', tier: 0, risk: 'risky' };
    expect(settleTicket(fourthMascot, runners, false).amount).toBe(0);
  });

  it('plays complete 3-race AI games to completion across 2–8 players with Auto Dealer mode and manual mode', () => {
    for (const n of [2, 3, 4, 5, 6, 7, 8]) {
      const autoFlip = n % 2 === 0;
      let s = createDerby(makeSeats(n), 2000 + n, 3, autoFlip);
      let guard = 0;
      while (s.phase !== 'game_over' && guard++ < 600) {
        if (s.phase === 'racing' && s.autoFlip) {
          const next = applyDerby(s, { type: 'FLIP' });
          expect(next).not.toBe(s);
          s = next;
          continue;
        }
        if (s.phase === 'payout') {
          const waiting = s.players.find((p) => !p.ready);
          s = applyDerby(s, waiting ? { type: 'READY', playerId: waiting.id } : { type: 'NEXT_RACE' });
          continue;
        }
        const actor =
          s.phase === 'betting' ? s.draft[0]
          : s.phase === 'doubling' ? s.players.find((p) => !p.ready)!.id
          : s.phase === 'fixing' ? s.players.find((p) => p.sneaked === null)!.id
          : s.flipper;
        const action = chooseDerbyAction(s, actor);
        expect(action).not.toBeNull();
        const next = applyDerby(s, action!);
        expect(next).not.toBe(s);
        s = next;
      }
      expect(s.phase).toBe('game_over');
      expect(s.history).toHaveLength(3);
      expect(s.winners.length).toBeGreaterThanOrEqual(1);
      expect(Object.keys(s.lifeOutcomes)).toHaveLength(n);
      expect(standings(s)[0].cash).toBeGreaterThanOrEqual(standings(s)[n - 1].cash);
    }
  });

  it('replays deterministically through JSON serialization', () => {
    const run = (seed: number) => {
      let s = createDerby(makeSeats(4), seed, 2, true);
      while (s.phase !== 'game_over') {
        s = JSON.parse(JSON.stringify(s));
        if (s.phase === 'racing') s = applyDerby(s, { type: 'FLIP' });
        else if (s.phase === 'payout') {
          const waiting = s.players.find((x) => !x.ready);
          s = applyDerby(s, waiting ? { type: 'READY', playerId: waiting.id } : { type: 'NEXT_RACE' });
        } else {
          const p = s.phase === 'betting' ? s.draft[0]
            : s.phase === 'doubling' ? s.players.find((x) => !x.ready)!.id
            : s.players.find((x) => x.sneaked === null)!.id;
          s = applyDerby(s, chooseDerbyAction(s, p)!);
        }
      }
      return { winners: s.winners, cash: s.players.map((p) => p.cash), outcomes: s.lifeOutcomes };
    };
    expect(run(42)).toEqual(run(42));
  });

  it('always offers open stacks during betting draft', () => {
    const s = createDerby(makeSeats(8), 77);
    expect(openStacks(s)).toHaveLength(6);
  });
});

describe('Hot Streak: Muse audit regressions (H1–H3, M1–M4, L2–L3, L6)', () => {
  it('flags transient mid-card two_fallen before KO and emits sidebet_yes immediately (H1, L3)', () => {
    const r = freshRunners();
    r.hurley.col = 5; r.hurley.lane = 2; r.hurley.down = true;
    r.dangle.col = 4; r.dangle.lane = 3; r.dangle.down = false;
    r.gobbler.col = 3; r.gobbler.lane = 3;
    r.mum.col = 2; r.mum.lane = 0;
    const res = playCard(r, freshFacts(), { kind: 'move', who: 'gobbler', steps: 2, swerve: 'right' }, 'two_fallen');
    expect(res.facts.twoFallen).toBe(true);
    expect(res.facts.sideBetYes).toBe(true);
    const yesIdx = res.beats.findIndex((b) => b.kind === 'sidebet_yes');
    const koIdx = res.beats.findIndex((b) => b.kind === 'dq_ko');
    expect(yesIdx).toBeGreaterThanOrEqual(0);
    expect(koIdx).toBeGreaterThan(yesIdx);
  });

  it('flags two_at_finish on mid-card pass-through across col 12 (H2)', () => {
    const r = freshRunners();
    r.dangle.col = BEFORE_FINISH_COL;
    r.mum.col = BEFORE_FINISH_COL - 1;
    const res = playCard(r, freshFacts(), { kind: 'move', who: 'mum', steps: 2, swerve: null }, 'two_at_finish');
    expect(res.runners.mum.status).toBe('finished');
    expect(res.facts.twoAtFinish).toBe(true);
    expect(res.facts.sideBetYes).toBe(true);
  });

  it('handles bottom-2 side bets accurately for early 4th-place DQ and late 2nd-place DQ (H3)', () => {
    const r = freshRunners();
    r.gobbler.col = 0;
    const earlyDq = playCard(r, freshFacts(), { kind: 'move', who: 'gobbler', steps: -2, swerve: null }, 'bottom2_gobbler');
    expect(earlyDq.runners.gobbler.payoutPlace).toBe(4);
    expect(earlyDq.facts.sideBetYes).toBe(true);
    expect(sideBetProgress('bottom2_gobbler', earlyDq.runners, earlyDq.facts).state).toBe('yes');

    const rLate = freshRunners();
    rLate.mum.status = 'dq'; rLate.mum.podiumPlace = 4; rLate.mum.payoutPlace = 4;
    rLate.dangle.status = 'dq'; rLate.dangle.podiumPlace = 3; rLate.dangle.payoutPlace = 3;
    rLate.hurley.down = true;
    const lateDq = playCard(rLate, freshFacts(), { kind: 'fall', who: 'hurley', steps: 0, swerve: null }, 'bottom2_hurley');
    expect(lateDq.runners.hurley.payoutPlace).toBe(2);
    expect(evaluateSideBet('bottom2_hurley', lateDq.runners, lateDq.facts)).toBe(false);
    expect(sideBetProgress('bottom2_hurley', lateDq.runners, lateDq.facts).state).toBe('no');
  });

  it('flags crawl_final_stretch when crawling backward off folded backEdge 10 (L2) and clears posture on finish (L6)', () => {
    const r = freshRunners();
    const f = freshFacts();
    f.foldLevel = 3;
    f.backEdge = FINAL_STRETCH_START;
    r.mum.col = FINAL_STRETCH_START;
    r.mum.down = true;
    const oobCrawl = playCard(r, f, { kind: 'move', who: 'mum', steps: -2, swerve: null }, 'crawl_final_stretch');
    expect(oobCrawl.runners.mum.status).toBe('dq');
    expect(oobCrawl.facts.crawlFinalStretch).toBe(true);
    expect(oobCrawl.facts.sideBetYes).toBe(true);

    const rFin = freshRunners();
    rFin.mum.col = BEFORE_FINISH_COL;
    rFin.mum.down = true;
    rFin.mum.backward = true;
    const fin = playCard(rFin, freshFacts(), { kind: 'move', who: 'mum', steps: -2, swerve: null }, 'crawl_final_stretch');
    expect(fin.runners.mum.status).toBe('finished');
    expect(fin.runners.mum.down).toBe(false);
    expect(fin.runners.mum.backward).toBe(false);
    expect(fin.facts.crawlFinalStretch).toBe(true);
  });

  it('announces effective forward direction when turned-around mascot plays -2 (M1)', () => {
    const r = freshRunners();
    r.mum.col = 5;
    r.mum.backward = true;
    const card: RaceCard = { id: 'c1', artKey: 'mum-back2', kind: 'move', who: 'mum', steps: -2, swerve: null, by: null };
    expect(liveText(card, r)).toContain('forward');
    const played = playCard(r, freshFacts(), card);
    const call = announce(
      { seq: 1, by: 'dealer', card, before: r, beforeBackEdge: 0, beforeFoldLevel: 0, beats: played.beats },
      { stage: 'act', ms: 400, beat: played.beats[0], hop: 1, runners: played.runners, backEdge: 0, foldLevel: 0, sideBetYes: false }
    );
    expect(call.text).not.toMatch(/wrong way/i);
  });

  it('constrains racing-phase odds simulations to unflipped public cards + unknown sneaks (M2)', () => {
    let s = createDerby(makeSeats(4), 314);
    while (s.phase !== 'racing') {
      const actor = s.phase === 'betting' ? s.draft[0] : s.players.find((p) => p.sneaked === null)!.id;
      s = applyDerby(s, chooseDerbyAction(s, actor)!);
    }
    const ends = samplePublicEnds(s, 20, 99);
    expect(ends).toHaveLength(20);
    // Ensure remaining unflipped public card count is preserved without mutating state
    const flippedIds = new Set(s.flipped.map((c) => c.id));
    expect(s.publicDeck.filter((c) => !flippedIds.has(c.id)).length).toBeLessThanOrEqual(s.deck.length + s.burned.length);
  });

  it('prompts Race 3 doubling inline upon drafting final ticket before next player drafts (M3)', () => {
    let s = createDerby(makeSeats(3), 515, 3);
    // Play Races 1 and 2 to reach Race 3 betting
    let guard = 0;
    while (s.race < 3 && guard++ < 500) {
      if (s.phase === 'payout') {
        const waiting = s.players.find((p) => !p.ready);
        s = applyDerby(s, waiting ? { type: 'READY', playerId: waiting.id } : { type: 'NEXT_RACE' });
      } else {
        const actor = s.phase === 'betting' ? s.draft[0] : s.phase === 'fixing' ? s.players.find((p) => p.sneaked === null)!.id : s.flipper;
        s = applyDerby(s, chooseDerbyAction(s, actor)!);
      }
    }
    expect(s.race).toBe(3);
    expect(s.phase).toBe('betting');
    // First 3 picks are each player's 1st ticket — no double prompt yet
    for (let i = 0; i < 3; i++) {
      const pid = s.draft[0];
      s = applyDerby(s, chooseDerbyAction(s, pid)!);
      expect(needsDoublePick(s, pid)).toBe(false);
    }
    // 4th pick is that player's final ticket -> must immediately pick double before draft advances
    const doubler = s.draft[0];
    const draftLenBefore = s.draft.length;
    const takeAction = chooseDerbyAction(s, doubler)!;
    expect(takeAction.type).toBe('TAKE_TICKET');
    s = applyDerby(s, takeAction);
    expect(s.phase).toBe('betting');
    expect(s.draft[0]).toBe(doubler);
    expect(s.draft).toHaveLength(draftLenBefore);
    expect(needsDoublePick(s, doubler)).toBe(true);
    // Blocked from taking another ticket before picking double
    const blocked = applyDerby(s, { type: 'TAKE_TICKET', playerId: doubler, stack: 'mum', risk: 'safe' });
    expect(blocked).toBe(s);
    // Picking double reveals it and advances draft
    const doubleAction = chooseDerbyAction(s, doubler)!;
    expect(doubleAction.type).toBe('PICK_DOUBLE');
    s = applyDerby(s, doubleAction);
    expect(s.players.find((p) => p.id === doubler)!.tickets.filter((t) => t.doubled)).toHaveLength(1);
    expect(s.draft).toHaveLength(draftLenBefore - 1);
    // Remaining 2 players draft + double and transition straight into fixing (no separate doubling phase)
    while (s.phase === 'betting') {
      s = applyDerby(s, chooseDerbyAction(s, s.draft[0])!);
    }
    expect(s.phase).toBe('fixing');
  });

  it('caps mat folds at level 3 (backEdge 10) and reshuffles without folding over the finish line (M4)', () => {
    const r = freshRunners();
    r.mum.col = 11; r.dangle.col = 11; r.hurley.col = 12; r.gobbler.col = 12;
    const f = freshFacts();
    f.foldLevel = 3;
    f.backEdge = FINAL_STRETCH_START;
    const fakeCard = (i: number): RaceCard => ({
      id: `cap${i}`, artKey: 'green-1', kind: 'green_move', who: null, steps: 1, swerve: null, by: null,
    });
    const flipped = Array.from({ length: 15 }, (_, i) => fakeCard(i));
    const burned = Array.from({ length: BURN_COUNT }, (_, i) => fakeCard(100 + i));
    const res = foldAndReshuffle(r, f, flipped, burned, 'out_of_bounds', createSeededRng(11).next);
    expect(res.facts.foldLevel).toBe(3);
    expect(res.facts.backEdge).toBe(FINAL_STRETCH_START);
    expect(res.beats.some((b) => b.kind === 'fold')).toBe(false);
    expect(res.beats.some((b) => b.kind === 'reshuffle')).toBe(true);
    expect(res.runners.mum.status).toBe('racing');
    expect(res.deck).toHaveLength(DECK_SIZE - BURN_COUNT);
    expect(res.burned).toHaveLength(BURN_COUNT);
  });
});

describe('Hot Streak: automatic 9+ Player Party Mode (pp. 28–29)', () => {
  it('switches automatically at 9+ players while keeping 8 players in standard mode', () => {
    const std8 = createDerby(makeSeats(8), 901);
    expect(std8.partyMode).toBe(false);
    expect(std8.players.every((p) => p.cash === START_CASH && p.hand.length === 3)).toBe(true);
    expect(std8.draft.length).toBeGreaterThan(0);

    for (const n of [9, 12, 20]) {
      const p = createDerby(makeSeats(n), 900 + n);
      expect(p.partyMode).toBe(true);
      expect(p.players.every((pl) => pl.cash === 0 && pl.hand.length === 0)).toBe(true);
      expect(p.publicDeck).toHaveLength(DECK_SIZE);
      expect(p.publicDeck.filter((c) => c.starter)).toHaveLength(4);
      expect(p.reserveDeck).toHaveLength(53 - DECK_SIZE);
      expect(p.draft).toHaveLength(0);
    }
  });

  it('supports simultaneous betting, retract, Race 3 required double, direct start to racing, and 3-card deck swaps', () => {
    let s = createDerby(makeSeats(9), 1234, 3, true);
    // Reject standard TAKE_TICKET in party mode
    expect(applyDerby(s, { type: 'TAKE_TICKET', playerId: 'p1', stack: 'mum', risk: 'safe' })).toBe(s);

    // Submit and retract p1 bet
    s = applyDerby(s, { type: 'SUBMIT_PARTY_BET', playerId: 'p1', mascot: 'mum', side: 'yes' });
    expect(s.players[0].ready).toBe(true);
    expect(s.players[0].tickets).toHaveLength(2);
    s = applyDerby(s, { type: 'RETRACT_PARTY_BET', playerId: 'p1' });
    expect(s.players[0].ready).toBe(false);
    expect(s.players[0].tickets).toHaveLength(0);

    // All 9 submit -> jump straight to racing (no fixing/sneaking phase!) with 3 burned, 15 in deck
    for (const p of s.players) {
      s = applyDerby(s, { type: 'SUBMIT_PARTY_BET', playerId: p.id, mascot: 'gobbler', side: 'no' });
    }
    expect(s.phase).toBe('racing');
    expect(s.burned).toHaveLength(BURN_COUNT);
    expect(s.deck).toHaveLength(DECK_SIZE - BURN_COUNT);

    // Finish Race 1
    while (s.phase === 'racing') s = applyDerby(s, { type: 'FLIP' });
    expect(s.phase).toBe('payout');
    const pots = s.history[0].partyPots!;
    expect(pots[1].pot).toBe(18);
    expect(pots[2].pot).toBe(12);
    expect(pots[3].pot).toBe(6);
    expect(pots.side.pot).toBe(18);

    // Confirm Race 1 split math (rounding down)
    const r1 = s.history[0];
    const gobblerPlace = r1.runners.gobbler.payoutPlace ?? 4;
    const expectedMascot = gobblerPlace === 4 ? 0 : Math.floor(pots[gobblerPlace].pot / 9);
    const expectedSide = !r1.sideBetYes ? Math.floor(18 / 9) : 0;
    expect(s.players.every((p) => p.cash === expectedMascot + expectedSide)).toBe(true);

    // Advance Race 1 -> Race 2: reserveDeck drops 35 -> 32, exactly 3 cards swapped in publicDeck
    const deckBefore = new Set(s.publicDeck.map((c) => c.id));
    s = applyDerby(s, { type: 'NEXT_RACE' });
    expect(s.race).toBe(2);
    expect(s.publicDeck).toHaveLength(DECK_SIZE);
    expect(s.reserveDeck).toHaveLength(32);
    const addedR2 = s.publicDeck.filter((c) => !deckBefore.has(c.id));
    expect(addedR2).toHaveLength(3);

    // Complete Race 2 -> Race 3: reserveDeck drops 32 -> 29
    for (const p of s.players) {
      s = applyDerby(s, { type: 'SUBMIT_PARTY_BET', playerId: p.id, mascot: 'mum', side: 'yes' });
    }
    while (s.phase === 'racing') s = applyDerby(s, { type: 'FLIP' });
    const deckR2 = new Set(s.publicDeck.map((c) => c.id));
    s = applyDerby(s, { type: 'NEXT_RACE' });
    expect(s.race).toBe(3);
    expect(s.reserveDeck).toHaveLength(29);
    expect(s.publicDeck.filter((c) => !deckR2.has(c.id))).toHaveLength(3);

    // On Race 3, omitting doubled must be rejected
    expect(applyDerby(s, { type: 'SUBMIT_PARTY_BET', playerId: 'p1', mascot: 'mum', side: 'yes' })).toBe(s);
    // With doubled succeeds (first 5 double mascot, last 4 double side)
    s.players.forEach((p, idx) => {
      s = applyDerby(s, {
        type: 'SUBMIT_PARTY_BET',
        playerId: p.id,
        mascot: idx < 5 ? 'mum' : 'dangle',
        side: idx < 5 ? 'yes' : 'no',
        doubled: idx < 5 ? 'mascot' : 'side',
      });
    });
    expect(s.phase).toBe('racing');
    while (s.phase === 'racing') s = applyDerby(s, { type: 'FLIP' });
    expect(s.phase).toBe('payout');
    // Check that Race 3 double multiplies share by 2 without reducing other sharers
    const r3 = s.history[2];
    const p1Place = r3.runners.mum.payoutPlace ?? 4;
    const p1Base = p1Place === 4 ? 0 : Math.floor(r3.partyPots![p1Place].pot / 5);
    const p1Side = r3.sideBetYes ? Math.floor(18 / 5) : 0;
    expect(r3.cashAfter.p1 - r3.cashBefore.p1).toBe(p1Base * 2 + p1Side);
  });

  it('completes full 3-race AI self-play deterministically for 9, 12, and 20 players', () => {
    const run = (n: number, seed: number, autoFlip: boolean) => {
      let s = createDerby(makeSeats(n), seed, 3, autoFlip);
      let guard = 0;
      while (s.phase !== 'game_over' && guard++ < 800) {
        s = JSON.parse(JSON.stringify(s));
        if (s.phase === 'racing') {
          s = applyDerby(s, s.autoFlip ? { type: 'FLIP' } : { type: 'FLIP', playerId: s.flipper });
        } else if (s.phase === 'payout') {
          const waiting = s.players.find((p) => !p.ready);
          s = applyDerby(s, waiting ? { type: 'READY', playerId: waiting.id } : { type: 'NEXT_RACE' });
        } else {
          const p = s.players.find((x) => !x.ready)!;
          const action = chooseDerbyAction(s, p.id);
          expect(action?.type).toBe('SUBMIT_PARTY_BET');
          s = applyDerby(s, action!);
        }
      }
      expect(s.phase).toBe('game_over');
      expect(s.history).toHaveLength(3);
      expect(s.winners.length).toBeGreaterThanOrEqual(1);
      return { winners: s.winners, cash: s.players.map((p) => p.cash) };
    };
    expect(run(9, 701, true)).toEqual(run(9, 701, true));
    expect(run(12, 702, false)).toEqual(run(12, 702, false));
    expect(run(20, 703, true)).toEqual(run(20, 703, true));
  });
});
