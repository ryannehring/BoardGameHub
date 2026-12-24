import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { chooseDerbyAction } from './ai';
import { MASCOTS, MASCOT_IDS } from './data';
import { applyDerby, createDerby, waitingFor, winnings } from './engine';
import { crowningPlan, finalistsOf, planPayout } from './payout';
import { BRISK_PACE, SHOW_PACE, planFlip, quietBoard, usedCards, type Board, type RaceView } from './playback';
import { RaceStage } from './RaceStage';
import type { Beat, DerbyState, FlipRecord } from './types';

const payouts: DerbyState[] = [];

function flipsOfAGame(seed: number): FlipRecord[] {
  let state = createDerby(Array.from({ length: 5 }, (_, i) => ({ name: `P${i}`, isAi: true })), seed);
  const flips: FlipRecord[] = [];
  while (state.phase !== 'game_over') {
    const [playerId] = waitingFor(state);
    const before = state.flipSeq;
    state = applyDerby(state, playerId ? chooseDerbyAction(state, playerId)! : { type: 'NEXT_RACE' });
    if (state.flipSeq > before) flips.push(state.recent[state.recent.length - 1]);
    if (state.phase === 'payout') payouts.push(state);
  }
  return flips;
}

const flips = [3, 14, 159].flatMap(flipsOfAGame);

describe('Foamhead Derby: what every screen shows', () => {
  it('moves mascots one space at a time, except when a card trades their places', () => {
    for (const flip of flips) {
      let shown = flip.before;
      for (const step of planFlip(flip, SHOW_PACE)) {
        for (const id of MASCOT_IDS) {
          const jump = Math.abs(step.runners[id].space - shown[id].space);
          if (step.beat?.kind !== 'swap') expect(jump).toBeLessThanOrEqual(1);
        }
        shown = step.runners;
      }
    }
  });

  it('keeps the outcome hidden until the card has been turned and read', () => {
    for (const flip of flips) {
      const steps = planFlip(flip, SHOW_PACE);
      const act = steps.findIndex((s) => s.stage === 'act');
      expect(steps.slice(0, act).map((s) => s.stage)).toEqual(['rise', 'hold', 'turn', 'read']);
      for (const step of steps.slice(0, act)) expect(step.runners).toEqual(flip.before);
    }
  });

  it('does not give a flip away on a page that is reloaded in the middle of it', () => {
    let before = createDerby(Array.from({ length: 4 }, (_, i) => ({ name: `P${i}`, isAi: true })), 26);
    let checked = 0;
    while (before.phase !== 'game_over') {
      const [playerId] = waitingFor(before);
      const state = applyDerby(before, playerId ? chooseDerbyAction(before, playerId)! : { type: 'NEXT_RACE' });
      if (state.flipSeq > before.flipSeq) {
        checked++;
        const flip = state.recent.at(-1)!;
        const old = quietBoard(before, null, null, null);
        // For a moment the page takes the board as it is. Then it knows that this flip has not been shown yet.
        const spoiler = quietBoard(state, null, null, null);
        expect(quietBoard(state, flip, spoiler, old)).toBe(old);
        expect(quietBoard(state, flip, old, null)).toBe(old);
        // Nothing was saved, or only something from another race.
        for (const saved of [null, { ...old, race: 'another', used: [], flips: 99 } as Board]) {
          expect(quietBoard(state, flip, spoiler, saved)).toMatchObject({ runners: flip.before, used: old.used, flips: old.flips });
        }
        const showing = (stage: RaceView['stage']): RaceView => ({ runners: flip.before, flip, stage, step: null, busy: true, seenSeq: flip.seq - 1 });
        expect(usedCards(showing('hold'), old)).toEqual(before.flipped);
        expect(usedCards(showing('read'), old)).toEqual([...before.flipped, flip.card]);
      }
      before = state;
    }
    expect(checked).toBeGreaterThan(20);
  });

  it('celebrates first and second place only, because the third one over the line pays nobody', () => {
    const state = createDerby([{ name: 'Ann', isAi: false }, { name: 'Bot', isAi: true }], 1);
    const id = MASCOT_IDS[0];
    const board = (place: number) => {
      const beat = { kind: 'finish', who: [id], after: { [id]: { ...state.runners[id], place } } } as unknown as Beat;
      const flip = { ...flips[0], beats: [beat] };
      const step = { stage: 'act' as const, ms: 1, runners: state.runners, beat, hop: 0 };
      return renderToStaticMarkup(createElement(RaceStage, {
        state, view: { runners: state.runners, flip, stage: 'act', step, busy: true, seenSeq: 0 }, size: 'tv', holder: null, cheers: [], cheered: {},
        mine: new Set([id]), meId: null, onInspect: () => {},
      } as unknown as React.ComponentProps<typeof RaceStage>));
    };
    expect(board(1)).toContain(`<strong>${MASCOTS[id].name} wins!</strong><span>`);
    expect(board(2)).toContain(`<strong>${MASCOTS[id].name} takes second!</strong><span>`);
    expect(board(3)).not.toContain('fd-banner');
    expect(board(3)).toContain(`${MASCOTS[id].name} takes third!`);
  });

  it('gives every move enough time to follow, at either pace', () => {
    for (const [pace, least] of [[SHOW_PACE, 400], [BRISK_PACE, 280]] as const) {
      for (const flip of flips) {
        for (const step of planFlip(flip, pace).filter((s) => s.stage === 'act')) expect(step.ms).toBeGreaterThanOrEqual(least);
      }
    }
  });

  it('slows down near the line, and waits longer to turn the card when it matters', () => {
    const nearLine = flips.find((f) => f.beats.some((b) => b.kind === 'hop' && b.who.some((id) => b.after[id]!.space === 10)))!;
    const hops = planFlip(nearLine, SHOW_PACE).filter((s) => s.beat?.kind === 'hop');
    expect(hops[hops.length - 1].ms).toBe(SHOW_PACE.lastHops);
    const calm = flips.find((f) => MASCOT_IDS.every((id) => f.before[id].space < 5))!;
    const tense = flips.find((f) => MASCOT_IDS.some((id) => f.before[id].place === null && f.before[id].space >= 8))!;
    expect(planFlip(tense, SHOW_PACE)[1].ms).toBeGreaterThan(planFlip(calm, SHOW_PACE)[1].ms);
  });

  it('goes straight to the turn when the card was already up for a drumroll', () => {
    expect(planFlip(flips[0], SHOW_PACE, true).slice(0, 3).map((s) => s.stage)).toEqual(['hold', 'turn', 'read']);
  });

  it('pays out one reveal at a time: the question before every answer, then the money from the worst day to the best', () => {
    expect(payouts).toHaveLength(9);
    for (const state of payouts) {
      const result = state.history[state.history.length - 1];
      const steps = planPayout(result, state.players);
      expect(steps[0].kind).toBe('podium');
      expect(steps[steps.length - 1].kind).toBe('done');
      const seen = result.sneaks.filter((s) => s.seen).map((s) => s.card.id);
      expect(steps.filter((s) => s.cardId).map((s) => [s.kind, s.cardId])).toEqual(seen.flatMap((id) => [['ask', id], ['secret', id]]));
      expect(steps.filter((s) => s.kind === 'unseen')).toHaveLength(seen.length < result.sneaks.length ? 1 : 0);
      const won = steps.flatMap((s) => (s.playerId ? [winnings(result, s.playerId)] : []));
      expect(won).toEqual([...won].sort((a, b) => a - b));
      expect(won).toHaveLength(state.players.length);
    }
  });

  it('keeps the winner and second place a secret together until the very end', () => {
    const over = (...cash: number[]) => {
      const state = createDerby(cash.map((_, i) => ({ name: `P${i}`, isAi: true })), 1);
      const best = Math.max(...cash);
      return { ...state, players: state.players.map((p, i) => ({ ...p, cash: cash[i] })), winners: state.players.filter((_, i) => cash[i] === best).map((p) => p.id) };
    };
    // In the order they sit, not by money.
    expect(finalistsOf(over(20, 54, 31, 75))).toEqual(['p2', 'p4']);
    expect(finalistsOf(over(75, 12))).toEqual(['p1', 'p2']);
    // Nobody can tell a shared win, or a shared second place, from the way it is read out.
    expect(finalistsOf(over(40, 75, 75, 10))).toEqual(['p2', 'p3']);
    expect(finalistsOf(over(40, 75, 40, 10))).toEqual(['p1', 'p2', 'p3']);
    expect(finalistsOf(over(9, 9, 9))).toEqual(['p1', 'p2', 'p3']);
    // One beat for every place that is read out, and the longest one for the last two.
    const plan = crowningPlan(5, 2);
    expect(plan).toHaveLength(5);
    expect(Math.max(...plan)).toBe(plan[plan.length - 1]);
  });
});
