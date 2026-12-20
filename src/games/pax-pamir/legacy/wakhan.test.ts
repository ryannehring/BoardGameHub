/** Frozen rules for games saved before the printed deck (states without `version: 2`). Do not change. */
import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../../hub/random';
import { COALITIONS, REGIONS, bordersOf } from './data';
import { actorSeat, apply, courtLimit, createGame, hostageDue, influenceFor, purchaseCost, rulerOf, takeAiTurn } from './engine';
import type { LegacyAction as Action, Card, Coalition, CourtCard, PamirState, RegionId } from '../types';
import { wakhanStep } from './wakhan';
import {
  WAKHAN_CARDS,
  allCourtCards,
  blackColumn,
  cleanupDiscard,
  drawWakhanCard,
  highestPriority,
  pragmaticLoyalty,
  redArrowSeats,
  redSide,
} from './wakhanCards';

let made = 0;
function court(partial: Partial<CourtCard> = {}): CourtCard {
  made += 1;
  return {
    id: `court-${200 + made}`,
    kind: 'court',
    name: `Card ${made}`,
    suit: 'economic',
    loyalty: 'british',
    region: 'kabul',
    rank: 1,
    patriot: false,
    prize: false,
    impacts: [],
    actions: [],
    spies: [],
    ...partial,
  };
}
const spies = (...seats: number[]) => seats.map((seat) => ({ seat }));

/**
 * Wakhan (last seat) to act with the AI card `front` showing and the back of `back` on the deck.
 * The market is emptied so each test lays out only what it needs.
 */
function table(front: number, back = 22, others: Coalition[] = ['british']): PamirState {
  const state = createGame({
    seed: 5,
    players: [
      ...others.map((loyalty, i) => ({ name: ['Ada', 'Bo'][i]!, ai: false, loyalty })),
      { name: 'Wakhan', ai: true, wakhan: true },
    ],
  });
  const rest = WAKHAN_CARDS.map((card) => card.id).filter((id) => id !== front && id !== back);
  state.wakhan!.discard = [front];
  state.wakhan!.deck = [back, ...rest];
  state.players[others.length]!.loyalty = pragmaticLoyalty(state);
  state.market.flat().forEach((slot) => {
    slot.card = null;
  });
  return state;
}
const me = (state: PamirState) => state.players[state.wakhan!.seat]!;
const put = (state: PamirState, row: number, col: number, card: Card, rupees = 0) => {
  state.market[row]![col] = { card, rupees };
};
const dominance = (): Card => ({ id: 'dom-9', kind: 'dominance' });
const lastDone = (state: PamirState) => state.wakhan!.notes.filter((note) => note.done).at(-1)!;

describe('Wakhan setup and AI deck', () => {
  it('holds 24 distinct, well-formed cards whose own arrow pairs with the printed column wheel', () => {
    expect(WAKHAN_CARDS.map((card) => card.id)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    for (const card of WAKHAN_CARDS) {
      expect([...card.loyalties].sort()).toEqual([...COALITIONS].sort());
      expect([...card.regions].sort()).toEqual([...REGIONS].sort());
      expect([...card.columns].sort()).toEqual([0, 1, 2, 3, 4, 5]);
      expect([...card.sides].sort()).toEqual(['bottom', 'top']);
      expect(card.actions).toHaveLength(3);
      expect(card.actions[2]).toBe('radicalize');
    }
    expect(new Set(WAKHAN_CARDS.map((card) => card.regions.join())).size).toBe(24);
    // Each loyalty order is printed on four cards.
    for (const card of WAKHAN_CARDS) {
      expect(WAKHAN_CARDS.filter((other) => other.loyalties.join() === card.loyalties.join())).toHaveLength(4);
    }
  });

  it('counts Wakhan for deck size, seats her last and gives her the first turn', () => {
    for (const humans of [1, 2]) {
      const players = Array.from({ length: humans }, (_, i) => ({ name: `P${i}`, ai: false }));
      const state = createGame({ seed: 3, players: [...players, { name: 'Wakhan', ai: true, wakhan: true }] });
      const piles = 6 * (5 + humans + 1) + 4 + 6;
      expect(state.deck.length + 12).toBe(piles);
      expect(state.active).toBe(humans);
      expect(state.wakhan!.discard).toHaveLength(1);
      expect(state.wakhan!.deck).toHaveLength(23);
      expect(me(state).rupees).toBe(4);
    }
    const seat = { name: 'x', ai: false };
    const wakhan = { name: 'Wakhan', ai: true, wakhan: true };
    expect(() => createGame({ players: [seat, seat, seat, wakhan] })).toThrow(/one or two/);
    expect(() => createGame({ players: [wakhan, seat] })).toThrow(/last seat/);
  });

  it('leaves games without her untouched', () => {
    const state = createGame({ seed: 3, players: [{ name: 'a', ai: false }, { name: 'b', ai: true }] });
    expect(state.wakhan).toBeUndefined();
    expect(state.players.every((person) => !('wakhan' in person))).toBe(true);
    expect(wakhanStep(state)).toBe(state);
  });

  it('reshuffles the whole discard pile, the drawn card included, when no back is left to show', () => {
    const state = table(1);
    state.wakhan!.deck = [7];
    state.wakhan!.discard = WAKHAN_CARDS.map((card) => card.id).filter((id) => id !== 7);
    drawWakhanCard(state);
    expect(state.wakhan!.discard).toHaveLength(1);
    expect(state.wakhan!.deck).toHaveLength(23);
    expect(new Set([...state.wakhan!.deck, ...state.wakhan!.discard]).size).toBe(24);
  });

  it('reads the front’s arrows against the neighbouring back', () => {
    // Card 1: black arrow third, red arrow lower. Back of card 2: 4 5 0 1 2 3, Bottom over Top.
    const state = table(1, 2);
    expect(blackColumn(state.wakhan!)).toBe(0);
    expect(redSide(state.wakhan!)).toBe('top');
    const flipped = table(1, 3);
    expect(blackColumn(flipped.wakhan!)).toBe(4);
    expect(redSide(flipped.wakhan!)).toBe('bottom');
  });
});

describe('Wakhan loyalty, ruling and influence', () => {
  it('takes the leftmost loyalty no other player shares, and follows a change at once', () => {
    // Card 1 reads Russian, Afghan, British.
    expect(me(table(1, 22, ['british'])).loyalty).toBe('russian');
    expect(me(table(1, 22, ['russian'])).loyalty).toBe('afghan');
    expect(me(table(1, 22, ['russian', 'afghan'])).loyalty).toBe('british');
    const state = table(1, 22, ['british']);
    state.active = 0;
    state.players[0]!.hand = [court({ patriot: true, loyalty: 'russian' })];
    const next = apply(state, { type: 'play', cardId: state.players[0]!.hand[0]!.id, side: 'left' });
    expect(next.players[0]!.loyalty).toBe('russian');
    expect(me(next).loyalty).toBe('afghan');
  });

  it('rules with her tribes plus the largest single coalition, not her pragmatic loyalty', () => {
    const state = table(1);
    state.tribes.kabul[1] = 1;
    state.armies.kabul = { british: 2, russian: 1, afghan: 0 };
    expect(rulerOf(state, 'kabul')).toBe(1);
    state.tribes.kabul[0] = 1;
    expect(rulerOf(state, 'kabul')).toBeNull();
    state.tribes.kabul[1] = 0;
    expect(rulerOf(state, 'kabul')).toBe(0);
  });

  it('keeps patriots, prizes and gifts of every coalition, and counts each where it belongs', () => {
    const state = table(1);
    const person = me(state);
    person.court = [court({ patriot: true, loyalty: 'afghan' }), court({ patriot: true, loyalty: 'russian' })];
    person.prizes = [{ loyalty: 'afghan', name: 'x' }];
    person.gifts = 2;
    expect(influenceFor(person, 'afghan')).toBe(5);
    expect(influenceFor(person, 'russian')).toBe(4);
    expect(influenceFor(person, 'british')).toBe(3);
    // Scores a successful check for a coalition she is not pragmatically loyal to.
    state.armies.kabul.british = 5;
    put(state, 0, 0, dominance());
    const next = wakhanStep(state);
    expect(next.lastDominance!.awards[1]).toMatchObject({ basis: 3, vpDelta: 5 });
    expect(next.lastDominance!.awards[0]).toMatchObject({ basis: 1, vpDelta: 3 });
  });

  it('does not lose other cards when she cannot repay a leveraged one', () => {
    const state = table(8);
    const person = me(state);
    person.rupees = 1;
    person.court = [court({ impacts: ['leverage'] }), court(), court(), court()];
    state.pending = { kind: 'cleanup', pile: 'court' };
    const next = apply(state, { type: 'discard', pile: 'court', index: 0 });
    expect(next.players[1]!.rupees).toBe(0);
    expect(next.players[1]!.court).toHaveLength(3);
  });
});

describe('Wakhan card priority', () => {
  const pick = (state: PamirState) => highestPriority(state, allCourtCards(state))!;

  it('follows the book’s betray example: opponent first, then favored suit, then dominant patriots', () => {
    const state = table(8);
    const own = court({ prize: true, suit: 'political', spies: spies(1), rank: 3 });
    const plain = court({ prize: true, spies: spies(1), rank: 3 });
    const favored = court({ prize: true, suit: 'political', spies: spies(1) });
    const noSpy = court({ prize: true, suit: 'political', patriot: true, loyalty: 'afghan', rank: 3 });
    const dominant = court({ prize: true, suit: 'political', patriot: true, loyalty: 'afghan', spies: spies(1) });
    me(state).court = [court({ actions: ['betray'], region: 'herat' }), own];
    state.tribes.kabul = [1, 1]; // so nobody's political cards are overthrown
    state.players[0]!.court = [plain, favored, noSpy];
    const betray = (s: PamirState) => {
      s.wakhan!.line = 1;
      return wakhanStep(s);
    };
    let next = betray(structuredClone(state));
    expect(next.players[0]!.court.map((card) => card.id)).toEqual([plain.id, noSpy.id]);
    expect(me(next).prizes).toHaveLength(1);
    state.armies.punjab.afghan = 4;
    state.players[0]!.court.push(dominant);
    next = betray(structuredClone(state));
    expect(next.players[0]!.court.some((card) => card.id === dominant.id)).toBe(false);
    state.players[0]!.court = [];
    next = betray(structuredClone(state));
    expect(me(next).court.some((card) => card.id === own.id)).toBe(false);
  });

  it('settles each lower step in the printed order', () => {
    const state = table(8);
    state.favored = 'military';
    state.armies.punjab.russian = 4;
    const steps: { card: CourtCard; why: string }[] = [
      { card: court({ id: 'court-1' }), why: '' },
      { card: court({ id: 'court-2' }), why: 'highest card number' },
      { card: court({ id: 'court-0', rank: 2 }), why: 'highest rank' },
      { card: court({ id: 'court-3', impacts: ['leverage'] }), why: 'leveraged' },
      { card: court({ id: 'court-4', patriot: true }), why: 'patriot' },
      { card: court({ id: 'court-5', prize: true, loyalty: 'russian' }), why: 'prize of the dominant coalition' },
      { card: court({ id: 'court-6', patriot: true, loyalty: 'russian' }), why: 'patriot of the dominant coalition' },
      { card: court({ id: 'court-7', suit: 'military' }), why: 'matches the favored suit' },
    ];
    for (const step of steps) {
      me(state).court.push(step.card);
      expect(pick(state).spot.card.id).toBe(step.card.id);
      if (step.why) expect(pick(state).why).toBe(step.why);
    }
    const theirs = court({ id: 'court-8' });
    state.players[0]!.court = [theirs];
    expect(pick(state).spot.card.id).toBe('court-8');
  });

  it('settles cleanup discards in the printed order', () => {
    const state = table(8);
    // Each card added is a better discard than all before it.
    const steps = [
      court({ id: 'court-9', suit: 'political' }),
      court({ id: 'court-10', patriot: true }),
      court({ id: 'court-11', impacts: ['leverage'] }),
      court({ id: 'court-30', suit: 'military', rank: 2, spies: spies(1) }),
      court({ id: 'court-31', suit: 'military', rank: 2 }),
      court({ id: 'court-32', suit: 'military' }),
      court({ id: 'court-33' }),
      court({ id: 'court-29' }),
      court({ id: 'court-34', rank: 3, spies: spies(0, 0, 1) }),
      court({ id: 'court-35', rank: 3, spies: spies(0, 0) }),
    ];
    state.favored = 'military';
    for (const card of steps) {
      me(state).court.push(card);
      expect(cleanupDiscard(state)!.spot.card.id).toBe(card.id);
    }
  });
});

describe('Wakhan radicalize', () => {
  it('buys at the arrows, plays at once for one action, and puts the card on the arrow’s side', () => {
    // Card 1 with back 2: column 0, top row, so left side.
    const state = table(1, 2);
    const held = court();
    me(state).court = [held];
    const card = court({ region: 'persia', impacts: ['army', 'tribe'], loyalty: 'british', patriot: true });
    put(state, 0, 0, card);
    put(state, 1, 0, court());
    let next = wakhanStep(state);
    expect(next.wakhan!.playing).toBe(card.id);
    next = wakhanStep(next);
    expect(next.actionsTaken).toBe(1);
    expect(me(next).court.map((item) => item.id)).toEqual([card.id, held.id]);
    // Pragmatic loyalty places the block; the patriot’s colour does not, and loyalty does not switch.
    expect(next.armies.persia).toEqual({ british: 0, russian: 1, afghan: 0 });
    expect(next.tribes.persia[1]).toBe(1);
    expect(me(next).loyalty).toBe('russian');
  });

  it('falls back to the left, then to the same column of the other row, skipping paid and dear cards', () => {
    // Back 3 with card 1: column 4, bottom row.
    const base = table(1, 3);
    const right = court();
    const near = court();
    put(base, 1, 5, right);
    put(base, 1, 3, near);
    expect(lastDone(wakhanStep(structuredClone(base))).text).toContain(near.name!);
    const poor = structuredClone(base);
    const cheap = court();
    put(poor, 1, 1, cheap);
    me(poor).rupees = 2;
    expect(lastDone(wakhanStep(poor)).text).toContain(cheap.name!);
    const other = structuredClone(base);
    const above = court();
    other.market[1]![3]!.card = null;
    other.market[1]![5]!.card = null;
    put(other, 0, 4, above);
    expect(lastDone(wakhanStep(other)).text).toContain(above.name!);
    const paid = structuredClone(other);
    paid.tainted = [above.id];
    expect(wakhanStep(paid).wakhan!.notes.every((note) => !note.done)).toBe(true);
  });

  it('with a Dominance Check out: dominant patriot, else most blocks, else most spies and tribes', () => {
    const base = table(8); // Tax and Betray cannot be taken, so line 3 decides.
    put(base, 0, 5, dominance());
    const patriot = court({ patriot: true, loyalty: 'british' });
    const blocks = court({ impacts: ['army', 'road'] });
    const tribes = court({ impacts: ['tribe', 'spy'] });
    const late = court({ impacts: ['tribe', 'spy'] });
    put(base, 0, 0, blocks);
    put(base, 1, 0, tribes);
    put(base, 1, 1, patriot);
    put(base, 0, 1, late);
    expect(lastDone(wakhanStep(structuredClone(base))).text).toContain(tribes.name!);
    const dominant = structuredClone(base);
    dominant.armies.punjab.british = 4;
    dominant.players[0]!.gifts = 3; // so her Ambition does not fire
    expect(lastDone(wakhanStep(structuredClone(dominant))).text).toContain(patriot.name!);
    dominant.market[1]![1]!.card = null;
    expect(lastDone(wakhanStep(dominant)).text).toContain(blocks.name!);
  });

  it('ignores rupees lying on a card when looking for the cheapest, and breaks ties by card number', () => {
    const state = table(8);
    put(state, 0, 5, dominance());
    const rich = court({ impacts: ['tribe'] });
    const low = court({ impacts: ['tribe'] });
    const high = court({ impacts: ['tribe'] });
    put(state, 0, 1, rich, 5);
    put(state, 1, 0, high);
    put(state, 0, 0, low);
    expect(lastDone(wakhanStep(state)).text).toContain(high.name!);
  });

  it('buys the Dominance Check only when she scores the most from it or wins', () => {
    const state = table(8);
    put(state, 0, 1, dominance());
    put(state, 1, 0, court());
    state.tribes.kabul = [1, 1];
    let next = wakhanStep(structuredClone(state));
    expect(next.checks).toBe(0);
    state.tribes.kabul = [1, 2];
    next = wakhanStep(structuredClone(state));
    expect(next.checks).toBe(1);
    expect(next.actionsTaken).toBe(1);
    expect(lastDone(next).at).toBe('ambition');
    // Scores less, but still wins on the last check.
    state.tribes.kabul = [2, 1];
    state.checks = 3;
    me(state).vp = 9;
    next = wakhanStep(structuredClone(state));
    expect(next.over).toBe(true);
    expect(next.winners).toEqual([1]);
    me(state).rupees = 0;
    expect(wakhanStep(structuredClone(state)).over).toBe(false);
  });

  it('follows each specific instruction, or skips it with a reason', () => {
    const lay = (front: number) => {
      const state = table(front);
      const cards = {
        eco: court({ suit: 'economic', rank: 2, impacts: ['leverage'] }),
        mil: court({ suit: 'military', rank: 3, impacts: ['army', 'road'], actions: ['move'] }),
        pol: court({ suit: 'political', rank: 3, impacts: ['tribe'], region: 'herat', patriot: true, loyalty: 'afghan' }),
        intel: court({ suit: 'intelligence', rank: 1, impacts: ['spy'] }),
        spymaster: court({ suit: 'intelligence', rank: 3, impacts: ['spy', 'spy'] }),
      };
      put(state, 0, 0, cards.intel);
      put(state, 1, 0, cards.eco);
      put(state, 0, 1, cards.pol);
      put(state, 1, 1, cards.mil);
      put(state, 0, 2, cards.spymaster);
      return { state, cards };
    };
    const first = (state: PamirState) => {
      const next = wakhanStep(state);
      return { text: lastDone(next).text, line: lastDone(next).line, skipped: next.wakhan!.notes.filter((note) => !note.done) };
    };
    const expectBuys = (front: number, key: 'eco' | 'mil' | 'pol' | 'intel' | 'spymaster', line: number, tweak?: (s: PamirState) => void) => {
      const { state, cards } = lay(front);
      tweak?.(state);
      const got = first(state);
      expect(got.text, `card ${front}`).toContain(cards[key].name!);
      expect(got.line, `card ${front}`).toBe(line);
    };
    expectBuys(2, 'eco', 0);
    expectBuys(2, 'pol', 1, (s) => (s.favored = 'economic'));
    expectBuys(1, 'mil', 1, (s) => (s.favored = 'military'));
    expectBuys(3, 'spymaster', 1);
    expectBuys(6, 'intel', 0);
    expectBuys(4, 'eco', 0, (s) => (me(s).rupees = 1));
    expectBuys(5, 'pol', 0);
    expectBuys(9, 'mil', 0);
    expectBuys(9, 'spymaster', 1, (s) => {
      s.wakhan!.line = 1;
    });
    expectBuys(10, 'mil', 0);
    expectBuys(11, 'spymaster', 0);
    expectBuys(13, 'pol', 0, (s) => (s.armies.punjab.afghan = 4));
    expectBuys(13, 'spymaster', 1);
    expectBuys(17, 'pol', 0, (s) => (me(s).court = [court(), court(), court()]));
    expectBuys(23, 'pol', 0);
    expectBuys(24, 'spymaster', 0, (s) => (s.players[0]!.court = [court({ spies: spies(0) })]));
    const { state } = lay(17);
    expect(first(state).skipped.map((note) => note.text)).toEqual([
      'her court is below its limit (0/3)',
      'no court card with tax',
    ]);
    const rich = lay(4).state;
    expect(first(rich).skipped[0]!.text).toBe('she has 4 ₹');
  });

  it('places spies one by one where she lacks the most, and roads round the region order twice', () => {
    const state = table(23, 22); // political first; region order herat, punjab, transcaspia, kabul...
    const card = court({ suit: 'political', region: 'punjab', impacts: ['spy', 'spy', 'spy', 'road', 'road', 'road'] });
    const low = court({ id: 'court-1', region: 'punjab', spies: spies(1) });
    const contested = court({ id: 'court-2', region: 'punjab', spies: spies(0, 1) });
    state.players[0]!.court = [low, contested, court({ region: 'herat' })];
    state.tribes.punjab[1] = 1; // keeps the political card
    put(state, 0, 0, card);
    const next = wakhanStep(wakhanStep(state));
    const on = (id: string) => allCourtCards(next).find((spot) => spot.card.id === id)!.card.spies.filter((s) => s.seat === 1).length;
    expect(on(card.id)).toBe(1); // her own card, once the rival's contested card is hers
    expect(on('court-1')).toBe(1); // already hers
    expect(on('court-2')).toBe(3); // tied, so first; she then leads everywhere and the last icon returns here
    expect(allCourtCards(next).flatMap((spot) => spot.card.spies).filter((s) => s.seat === 1)).toHaveLength(5);
    expect(next.roads['kabul|punjab']![me(next).loyalty]).toBe(2);
    expect(next.roads['kandahar|punjab']![me(next).loyalty]).toBe(1);
  });
});

describe('Wakhan card-based actions', () => {
  it('taxes players before the market, richest first, respecting shelter, then the leftmost cards', () => {
    const state = table(8, 22, ['british', 'russian']); // red arrow lower on back 22 = top
    const lead = court({ actions: ['tax'], rank: 3, region: 'herat' });
    me(state).court = [lead];
    state.tribes.kabul[2] = 1;
    state.players[0]!.court = [court({ rank: 2 })];
    state.players[0]!.rupees = 3;
    state.players[1]!.court = [court({ suit: 'military' })];
    state.players[1]!.rupees = 2;
    let next = wakhanStep(structuredClone(state));
    expect(next.players.map((person) => person.rupees)).toEqual([2, 0, 7]);
    state.players[1]!.rupees = 3; // tie on rupees: the red arrow decides
    const [target] = redArrowSeats(state);
    expect(target).toBe(0);
    me(state).court[0]!.rank = 1;
    next = wakhanStep(structuredClone(state));
    expect(next.players[target!]!.rupees).toBe(2);
    state.tribes.kabul[2] = 0;
    me(state).court[0]!.rank = 2;
    put(state, 0, 1, court(), 1);
    put(state, 1, 1, court(), 1);
    put(state, 1, 4, court(), 3);
    next = wakhanStep(structuredClone(state));
    expect(next.market.flat().map((slot) => slot.rupees).reduce((a, b) => a + b)).toBe(3);
    expect(next.market[1]![4]!.rupees).toBe(3);
  });

  it('builds as many armies as she can pay for in the leftmost region she rules', () => {
    const state = table(19); // kandahar, herat, punjab, ...
    me(state).court = [court({ actions: ['build'], suit: 'military' })];
    me(state).rupees = 5;
    state.tribes.punjab[1] = 1;
    state.tribes.herat[1] = 1;
    put(state, 0, 0, court());
    const next = wakhanStep(state);
    expect(next.armies.herat[me(next).loyalty]).toBe(2);
    expect(me(next).rupees).toBe(1);
    me(state).rupees = 9;
    expect(wakhanStep(state).armies.herat[me(state).loyalty]).toBe(3);
  });

  it('moves armies without roads toward player tribes, never giving up a ruler token', () => {
    const state = table(12); // kandahar, herat, persia, kabul, transcaspia, punjab
    me(state).court = [court({ actions: ['move'], suit: 'military', rank: 3 })];
    const mine = me(state).loyalty;
    state.armies.kabul[mine] = 3;
    state.tribes.herat[0] = 2;
    let next = wakhanStep(structuredClone(state));
    expect(next.armies.herat[mine]).toBe(2);
    expect(next.armies.kabul[mine]).toBe(1);
    state.tribes.kabul = [2, 1]; // 1 + 3 armies beats 2; the second move would end that
    next = wakhanStep(structuredClone(state));
    expect(next.armies.kabul[mine]).toBe(2);
    expect(rulerOf(next, 'kabul')).toBe(1);
    state.tribes.herat[0] = 0;
    state.tribes.kabul = [0, 0];
    expect(wakhanStep(state).wakhan!.notes[0]).toMatchObject({ done: false, line: 0 });
  });

  it('battles tribes, then loyal armies, then roads, in the leftmost region with her army', () => {
    const state = table(15, 22, ['afghan']); // transcaspia, kabul, punjab, ...; Russian
    state.wakhan!.line = 1;
    me(state).court = [court({ actions: ['battle'], suit: 'military', rank: 3 })];
    state.armies.transcaspia.british = 2; // nobody is loyal to the British: not a target
    state.armies.transcaspia.russian = 1;
    state.armies.kabul = { british: 1, russian: 3, afghan: 1 };
    state.tribes.kabul[0] = 1;
    state.players[0]!.supply = 9;
    state.roads['herat|kabul']!.afghan = 1;
    const next = wakhanStep(structuredClone(state));
    expect(next.tribes.kabul[0]).toBe(0);
    expect(next.armies.kabul).toEqual({ british: 1, russian: 3, afghan: 0 });
    expect(next.roads['herat|kabul']!.afghan).toBe(0);
    expect(next.armies.transcaspia.british).toBe(2);
    // Only as many pieces as she has armies there.
    state.armies.kabul.russian = 1;
    expect(wakhanStep(state).armies.kabul.afghan).toBe(1);
  });

  it('battles spies when no region qualifies, and on the fullest card when told to', () => {
    const state = table(14);
    me(state).court = [court({ actions: ['battle'], suit: 'military', rank: 2 })];
    const favored = court({ suit: 'political', spies: spies(0, 1) });
    const full = court({ spies: spies(0, 0, 1) });
    state.players[0]!.court = [favored, full];
    state.tribes.kabul[0] = 1; // keeps the political card
    let next = wakhanStep(structuredClone(state));
    expect(next.players[0]!.court[1]!.spies).toEqual(spies(0, 1)); // one of hers, so one removed
    state.wakhan!.line = 1;
    next = wakhanStep(structuredClone(state));
    expect(next.players[0]!.court[0]!.spies).toEqual(spies(1));
  });

  it('spends two actions, then makes one bonus pass left to right with the first action that works', () => {
    const state = table(8);
    me(state).court = [
      court({ suit: 'political', actions: ['betray', 'gift'] }),
      court({ suit: 'economic', actions: ['gift'] }),
      court({ suit: 'political', actions: ['gift'] }),
    ];
    me(state).rupees = 20;
    state.actionsTaken = 2;
    let next = wakhanStep(state);
    expect(me(next).gifts).toBe(1);
    expect(me(next).rupees).toBe(18);
    expect(lastDone(next).at).toBe('bonus');
    next = wakhanStep(next);
    expect(me(next).gifts).toBe(2);
    expect(me(next).rupees).toBe(14);
    next = wakhanStep(next);
    expect(next.active).toBe(0);
    expect(me(next).gifts).toBe(2);
  });

  it('does not count AI card actions taken with a favored card toward her two', () => {
    const state = table(8);
    me(state).court = [court({ suit: 'political', actions: ['tax'] })];
    put(state, 0, 1, court(), 2);
    const next = wakhanStep(state);
    expect(next.actionsTaken).toBe(0);
    expect(next.wakhan!.line).toBe(1);
  });
});

describe('Bribes between Wakhan and people', () => {
  function ruled(): { state: PamirState; card: CourtCard } {
    const state = table(1, 2);
    const card = court({ impacts: ['tribe'] });
    put(state, 0, 0, card);
    state.tribes.kabul[0] = 3;
    return { state, card };
  }

  it('asks the human ruler, who may take all, part or none of it', () => {
    const { state, card } = ruled();
    const asked = wakhanStep(state);
    expect(asked.wakhan!.ask).toMatchObject({ kind: 'play', seat: 0, amount: 3, purse: 4 });
    expect(actorSeat(asked)).toBe(0);
    expect(wakhanStep(asked)).toBe(asked);
    expect(() => apply(asked, { type: 'end' })).toThrow(/waiting/);
    expect(() => apply(asked, { type: 'answer-bribe', pay: 4 })).toThrow(/no more/);
    expect(() => apply(asked, { type: 'answer-bribe', pay: null })).toThrow(/cannot refuse/);
    for (const pay of [0, 1, 3]) {
      const next = wakhanStep(apply(asked, { type: 'answer-bribe', pay }));
      expect(next.players.map((person) => person.rupees)).toEqual([4 + pay, 4 - pay]);
      expect(me(next).court.map((item) => item.id)).toEqual([card.id]);
      expect(next.actionsTaken).toBe(1);
    }
  });

  it('discards the card when she cannot pay and the ruler refuses', () => {
    const { state } = ruled();
    me(state).rupees = 2;
    const asked = wakhanStep(state);
    const refused = apply(asked, { type: 'answer-bribe', pay: null });
    expect(me(refused)).toMatchObject({ rupees: 2, hand: [], court: [] });
    expect(refused.actionsTaken).toBe(1);
    expect(me(wakhanStep(apply(asked, { type: 'answer-bribe', pay: 1 }))).court).toHaveLength(1);
  });

  it('asks a human hostage holder, at one rupee per spy', () => {
    const state = table(8);
    const held = court({ actions: ['tax'], spies: spies(0, 0) });
    me(state).court = [held];
    put(state, 0, 1, court(), 3);
    const asked = wakhanStep(state);
    expect(asked.wakhan!.ask).toMatchObject({ kind: 'hostage', seat: 0, amount: 2, act: 'tax' });
    expect(() => apply(asked, { type: 'answer-bribe', pay: null })).toThrow();
    const next = wakhanStep(apply(asked, { type: 'answer-bribe', pay: 1 }));
    expect(next.players.map((person) => person.rupees)).toEqual([5, 4]);
    expect(next.wakhan!.agreed).toBeNull();
    me(state).rupees = 1;
    expect(wakhanStep(state).wakhan!.ask).toBeNull();
  });

  it('never lets a human waive a bribe owed to Wakhan', () => {
    const state = table(1);
    state.active = 0;
    state.tribes.kabul[1] = 2;
    const card = court();
    state.players[0]!.hand = [card];
    expect(() => apply(state, { type: 'play', cardId: card.id, side: 'left', waive: true })).toThrow(/never waives/);
    const next = apply(state, { type: 'play', cardId: card.id, side: 'left' });
    expect(next.players.map((person) => person.rupees)).toEqual([2, 6]);
  });
});

/** Every action the table UI could offer a person, for random play. */
function legalActions(state: PamirState): Action[] {
  const seat = actorSeat(state)!;
  const ask = state.wakhan?.ask;
  if (ask) {
    const top = Math.min(ask.amount, ask.purse);
    const pays: (number | null)[] = Array.from({ length: top + 1 }, (_, i) => i);
    if (ask.kind === 'play' && ask.purse < ask.amount) pays.push(null);
    return pays.map((pay) => ({ type: 'answer-bribe', pay }));
  }
  const person = state.players[seat]!;
  if (state.pending) {
    const pile = state.pending.pile;
    return person[pile].map((_card, index) => ({ type: 'discard', pile, index }));
  }
  const out: Action[] = [{ type: 'end' }];
  if (state.actionsTaken < 2) {
    for (const row of [0, 1] as const) {
      for (let col = 0; col < 6; col += 1) {
        const card = state.market[row]![col]!.card;
        if (card && !state.tainted.includes(card.id) && purchaseCost(state, row, col) <= person.rupees) out.push({ type: 'purchase', row, col });
      }
    }
    for (const card of person.hand) {
      const roads = card.impacts.filter((impact) => impact === 'road').map(() => bordersOf(card.region)[0]!);
      const host = allCourtCards(state).find((spot) => spot.card.region === card.region)?.card.id ?? card.id;
      out.push({ type: 'play', cardId: card.id, side: 'left', roads, spies: card.impacts.filter((i) => i === 'spy').map(() => host) });
    }
  }
  for (const card of person.court) {
    if (person.used.includes(card.id)) continue;
    out.push({ type: 'tax', cardId: card.id, from: { kind: 'market' } }, { type: 'gift', cardId: card.id });
    for (const region of REGIONS as RegionId[]) {
      out.push({ type: 'build', cardId: card.id, region, armies: 1 });
      const coalition = COALITIONS.find((item) => item !== person.loyalty && state.armies[region][item] > 0);
      if (coalition) out.push({ type: 'battle', cardId: card.id, site: { kind: 'region', region }, picks: [{ kind: 'army', region, coalition }] });
    }
    for (const spot of allCourtCards(state)) {
      out.push({ type: 'betray', cardId: card.id, owner: spot.owner, index: spot.index, takePrize: true });
    }
  }
  return out;
}

function checkSane(state: PamirState, herTurnEnded: boolean) {
  const seat = state.wakhan!.seat;
  const others = state.players.filter((person) => !person.wakhan).map((person) => person.loyalty);
  expect(others).not.toContain(me(state).loyalty);
  expect(state.wakhan!.deck.length + state.wakhan!.discard.length).toBe(24);
  expect(state.wakhan!.deck.length).toBeGreaterThan(0);
  for (const person of state.players) {
    expect(person.rupees).toBeGreaterThanOrEqual(0);
    expect(person.supply).toBeGreaterThanOrEqual(0);
    const placed =
      REGIONS.reduce((sum, region) => sum + (state.tribes[region][person.id] ?? 0), 0) +
      allCourtCards(state).reduce((sum, spot) => sum + spot.card.spies.filter((spy) => spy.seat === person.id).length, 0);
    expect(placed + person.supply + person.gifts).toBe(10);
  }
  if (state.active !== seat) expect(me(state).hand).toHaveLength(0);
  if (herTurnEnded) {
    expect(me(state).court.length).toBeLessThanOrEqual(courtLimit(me(state)));
  }
}

describe('full games against Wakhan', () => {
  it.each([
    ['random', 1],
    ['random', 2],
    ['hub AI', 1],
    ['hub AI', 2],
  ] as const)('plays to the end against %s ×%i with a JSON round trip each step', (kind, humans) => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 4; seed += 1) {
      const rng = createSeededRng(seed * 97);
      let state = createGame({
        seed,
        players: [
          ...Array.from({ length: humans }, (_, i) => ({ name: `P${i}`, ai: kind === 'hub AI', loyalty: COALITIONS[(i + seed) % 3] })),
          { name: 'Wakhan', ai: true, wakhan: true },
        ],
      });
      let steps = 0;
      while (!state.over && steps < 3000) {
        steps += 1;
        const before = state.active;
        const seat = actorSeat(state)!;
        if (state.players[seat]!.wakhan) {
          const next = wakhanStep(state);
          expect(next).not.toBe(state);
          state = next;
        } else if (kind === 'hub AI') {
          state = takeAiTurn(state);
        } else {
          const options = legalActions(state);
          for (;;) {
            const pick = options.splice(Math.floor(rng.next() * options.length), 1)[0]!;
            try {
              state = apply(state, pick);
              break;
            } catch {
              // Not affordable or not allowed; try another.
            }
          }
        }
        const copy = JSON.parse(JSON.stringify(state)) as PamirState;
        expect(copy).toEqual(state);
        state = copy;
        state.wakhan!.notes.filter((note) => note.done).forEach((note) => kinds.add(note.text.split(/[ :]/)[0]!));
        checkSane(state, before === state.wakhan!.seat && state.active !== before && !state.over);
      }
      expect(state.over).toBe(true);
      expect(state.winners.length).toBeGreaterThan(0);
    }
    expect(kinds.has('Radicalize')).toBe(true);
    expect(kinds.size).toBeGreaterThan(4);
  });
});
