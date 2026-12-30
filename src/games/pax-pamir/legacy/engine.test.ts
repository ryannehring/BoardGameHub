/** Frozen rules for games saved before the printed deck (states without `version: 2`). Do not change. */
import { describe, expect, it } from 'vitest';
import { apply, createGame, purchaseCost, rulerOf, takeAiTurn } from './engine';
import type { CourtCard, PamirState } from '../types';

const pair = [
  { name: 'Ada', ai: false, loyalty: 'british' as const },
  { name: 'Bo', ai: false, loyalty: 'russian' as const },
];

function open(): PamirState {
  return createGame({ ordered: true, seed: 1, players: pair });
}

function court(partial: Pick<CourtCard, 'id' | 'suit' | 'actions' | 'region'> & Partial<CourtCard>): CourtCard {
  return {
    kind: 'court',
    loyalty: 'british',
    rank: 1,
    patriot: false,
    prize: false,
    impacts: [],
    spies: [],
    ...partial,
  };
}

describe('Pax Pamir table', () => {
  it('opens a two-player court with a political market and the last seat to move', () => {
    const state = open();
    expect(state.players).toHaveLength(2);
    expect(state.players[0]?.rupees).toBe(4);
    expect(state.favored).toBe('political');
    expect(state.active).toBe(1);
    expect(state.market[0]?.[0]?.card).toMatchObject({
      id: 'court-0',
      kind: 'court',
      region: 'transcaspia',
      suit: 'economic',
      loyalty: 'british',
      rank: 1,
      patriot: true,
      prize: true,
    });
    expect(state.market.flat().filter((slot) => slot.card)).toHaveLength(12);
    expect(state.market.flat().every((slot) => slot.card?.kind === 'court')).toBe(true);
    expect(state.deck).toHaveLength(40);
  });

  it('refuses a table outside 1 to 5 seats', () => {
    expect(() => createGame({ players: [] })).toThrow(/1 to 5/);
    expect(() => createGame({ players: Array.from({ length: 6 }, () => ({ name: 'X', ai: false })) })).toThrow(/1 to 5/);
  });

  it('buys the free column and taints a card that just received a rupee', () => {
    let state = open();
    expect(purchaseCost(state, 0, 0)).toBe(0);
    expect(purchaseCost(state, 0, 1)).toBe(1);
    state = apply(state, { type: 'purchase', row: 0, col: 1 });
    expect(state.players[1]?.rupees).toBe(3);
    expect(state.players[1]?.hand.map((card) => card.id)).toEqual(['court-2']);
    expect(state.market[0]?.[0]?.rupees).toBe(1);
    expect(state.tainted).toContain('court-0');
    expect(() => apply(state, { type: 'purchase', row: 0, col: 0 })).toThrow(/paid that card/i);
  });

  it('plays a leveraged card, then a tribe that rules Transcaspia', () => {
    let state = open();
    state.active = 0;
    state = apply(state, { type: 'purchase', row: 0, col: 0 });
    state = apply(state, { type: 'play', cardId: 'court-0', side: 'right' });
    expect(state.players[0]?.rupees).toBe(6);
    expect(state.favored).toBe('economic');
    expect(state.actionsTaken).toBe(2);
    state = apply(state, { type: 'tax', cardId: 'court-0', from: { kind: 'market' } });
    expect(state.actionsTaken).toBe(2);
    expect(state.players[0]?.used).toContain('court-0');

    state = open();
    state.active = 0;
    state = apply(state, { type: 'purchase', row: 0, col: 3 });
    expect(state.players[0]?.hand[0]?.id).toBe('court-6');
    state = apply(state, { type: 'play', cardId: 'court-6', side: 'left' });
    expect(state.tribes.transcaspia[0]).toBe(1);
    expect(state.players[0]?.supply).toBe(9);
    expect(rulerOf(state, 'transcaspia')).toBe(0);
  });

  it('removes an enemy army and leaves loyal armies standing', () => {
    let state = open();
    state.active = 0;
    state.players[0]!.court.push(
      court({ id: 'battle-card', suit: 'military', actions: ['battle'], region: 'kabul', loyalty: 'british' })
    );
    state.armies.kabul.british = 2;
    state.armies.kabul.russian = 1;
    state.pool.british = 10;
    state.pool.russian = 11;
    state = apply(state, {
      type: 'battle',
      cardId: 'battle-card',
      site: { kind: 'region', region: 'kabul' },
      picks: [{ kind: 'army', region: 'kabul', coalition: 'russian' }],
    });
    expect(state.armies.kabul.russian).toBe(0);
    expect(state.armies.kabul.british).toBe(2);
    expect(state.pool.russian).toBe(12);
    expect(() =>
      apply(state, {
        type: 'battle',
        cardId: 'battle-card',
        site: { kind: 'region', region: 'kabul' },
        picks: [{ kind: 'army', region: 'kabul', coalition: 'british' }],
      })
    ).toThrow(/cannot be removed|already acted/i);
  });

  it('pays the spy-holder before a court card can act', () => {
    let state = open();
    state.active = 0;
    const held = court({ id: 'held', suit: 'economic', actions: ['tax'], region: 'herat' });
    held.spies = [{ seat: 1 }, { seat: 1 }];
    state.players[0]!.court.push(held);
    state.favored = 'economic';
    state = apply(state, { type: 'tax', cardId: 'held', from: { kind: 'market' } });
    expect(state.players[0]?.rupees).toBe(0);
    expect(state.players[1]?.rupees).toBe(8);
  });

  it('scores a successful check, clears blocks, and ends on a four-point lead', () => {
    let state = open();
    state.active = 0;
    state.market[0]![0] = { card: { id: 'dom-x', kind: 'dominance' }, rupees: 0 };
    state.armies.kabul.british = 5;
    state.pool.british = 7;
    state = apply(state, { type: 'purchase', row: 0, col: 0 });
    expect(state.checks).toBe(1);
    expect(state.players[0]?.vp).toBe(5);
    expect(state.players[1]?.vp).toBe(0);
    expect(state.armies.kabul.british).toBe(0);
    expect(state.pool.british).toBe(12);
    expect(state.over).toBe(true);
    expect(state.reason).toBe('Ada leads by four.');
  });

  it('scores cylinders when no coalition is dominant and awards 0 to players with no cylinders in play', () => {
    let emptyCheck = open();
    emptyCheck.active = 0;
    emptyCheck.market[0]![0] = { card: { id: 'dom-empty', kind: 'dominance' }, rupees: 0 };
    emptyCheck = apply(emptyCheck, { type: 'purchase', row: 0, col: 0 });
    expect(emptyCheck.checks).toBe(1);
    expect(emptyCheck.players[0]?.vp).toBe(0);
    expect(emptyCheck.players[1]?.vp).toBe(0);
    expect(emptyCheck.over).toBe(false);
    expect(emptyCheck.log[0]).toMatch(/check fails/i);

    let state = open();
    state.active = 0;
    state.tribes.kabul[0] = 1;
    state.players[0]!.supply = 9;
    state.tribes.herat[1] = 1;
    state.players[1]!.supply = 9;
    state.market[0]![0] = { card: { id: 'dom-y', kind: 'dominance' }, rupees: 0 };
    state = apply(state, { type: 'purchase', row: 0, col: 0 });
    expect(state.checks).toBe(1);
    expect(state.players[0]?.vp).toBe(2);
    expect(state.players[1]?.vp).toBe(2);
    expect(state.over).toBe(false);
    expect(state.log[0]).toMatch(/check fails/i);
  });

  it('holds the turn while the court is over the limit', () => {
    let state = open();
    state.active = 0;
    for (let index = 0; index < 4; index += 1) {
      state.players[0]!.court.push(
        court({ id: `extra-${index}`, suit: 'economic', actions: ['tax'], region: 'persia' })
      );
    }
    state = apply(state, { type: 'end' });
    expect(state.pending).toEqual({ kind: 'cleanup', pile: 'court' });
    expect(state.active).toBe(0);
    state = apply(state, { type: 'discard', pile: 'court', index: 3 });
    expect(state.pending).toBeNull();
    expect(state.players[0]?.court).toHaveLength(3);
    expect(state.active).toBe(1);
  });

  it('lets the seated opponent finish a turn', () => {
    const state = createGame({
      ordered: true,
      seed: 9,
      players: [
        { name: 'Ada', ai: false, loyalty: 'british' },
        { name: 'Table', ai: true, loyalty: 'afghan' },
      ],
    });
    expect(state.active).toBe(1);
    const next = takeAiTurn(state);
    expect(next.active).toBe(0);
    expect(next.over).toBe(false);
    const held = next.players[1]!;
    expect(held.hand.length + held.court.length).toBeGreaterThan(0);
  });

  it('plays a full 4-player all-AI match where AIs build Courts, place pieces, and finish cleanly', () => {
    for (const seed of [11, 27]) {
      let state = createGame({
        seed,
        players: [
          { name: 'AI Brit', ai: true, loyalty: 'british' },
          { name: 'AI Russ', ai: true, loyalty: 'russian' },
          { name: 'AI Afgh', ai: true, loyalty: 'afghan' },
          { name: 'AI Envoy', ai: true, loyalty: 'british' },
        ],
      });
      let maxCourtSize = 0;
      let totalCourtsSeen = new Set<number>();
      let turns = 0;
      while (!state.over && turns < 240) {
        state = takeAiTurn(state);
        turns += 1;
        state.players.forEach((p, idx) => {
          if (p.court.length > maxCourtSize) maxCourtSize = p.court.length;
          if (p.court.length > 0) totalCourtsSeen.add(idx);
        });
      }
      expect(state.over).toBe(true);
      expect(state.winners.length).toBeGreaterThan(0);
      expect(maxCourtSize).toBeGreaterThanOrEqual(2);
      expect(totalCourtsSeen.size).toBe(4);
      expect(state.checks).toBeGreaterThanOrEqual(1);
      expect(state.lastDominance).not.toBeNull();
      expect(state.lastDominance?.checkNumber).toBe(state.checks);
      expect(state.lastDominance?.awards).toHaveLength(4);
    }
  });

  it('prevents AI from buying a Dominance Check when it would not score', () => {
    let state = open();
    state.players[1]!.ai = true;
    state.active = 1;
    // British has 5 blocks (dominant), AI is Russian loyalist — AI must NOT buy Dominance!
    state.armies.kabul.british = 5;
    state.pool.british = 7;
    // Put Dominance Check in Col 1 (affordable at 1 ₹, won't be auto-discarded at cleanup)
    state.market[0]![1] = { card: { id: 'dom-trap', kind: 'dominance' }, rupees: 0 };
    const next = takeAiTurn(state);
    expect(next.checks).toBe(0);
    expect(next.players[0]?.vp).toBe(0);
  });

  it('logs favored-suit events once with proper capitalization', () => {
    let state = open();
    state.active = 0;
    state.market[0]![0] = {
      card: {
        id: 'evt-suit-test',
        kind: 'event',
        name: 'Conflict Looms',
        buy: { kind: 'suit', suit: 'military' },
        discard: { kind: 'suit', suit: 'economic' },
        buyLine: 'Military becomes the favored suit.',
        discardLine: 'Economic becomes the favored suit.',
      },
      rupees: 0,
    };
    const beforeLen = state.log.length;
    state = apply(state, { type: 'purchase', row: 0, col: 0 });
    const added = state.log.slice(0, state.log.length - beforeLen);
    const suitLines = added.filter((line) => /favored/i.test(String(line)));
    expect(suitLines).toHaveLength(1);
    expect(suitLines[0]).toContain('Military');
  });
});
