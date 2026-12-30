import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../hub/random';
import { ABILITY_NAME, ALL_BORDERS, COALITIONS, NEIGHBORS, REGIONS, courtCards, dominanceCards, eventCards } from './data';
import {
  actorSeat,
  aiStep,
  apply,
  armyDestinations,
  battleCap,
  battleSites,
  battleTargets,
  betrayTargets,
  bordersFor,
  buildCost,
  buildLimit,
  buildSpots,
  createGame,
  dominanceLeft,
  giftOptions,
  hostageDue,
  isFavoredCard,
  isPrinted,
  purchaseBlocker,
  purchaseCost,
  rulerOf,
  scoring,
  spyDestinations,
  takeAiTurn,
  taxSources,
} from './engine';
import * as legacy from './legacy/engine';
import { dominantNow, influence } from './rules';
import type { Action, Card, Coalition, CourtCard, HandOver, News, PamirState } from './types';
import { wakhanStep } from './wakhan';
import { read } from './words';

/* ------------------------------------------------------------------ helpers */

const ALL_COURT = courtCards();
const C = (num: number): CourtCard => structuredClone(ALL_COURT.find((card) => card.num === num)!);
const E = (num: number): Card => structuredClone(eventCards().find((card) => card.num === num)!);
const DC = (i = 0): Card => structuredClone(dominanceCards()[i]!);

/** Plain market cards (no abilities) and deck cards that no test below uses. */
const FILL = [9, 12, 13, 18, 19, 22, 26, 29, 31, 33, 35, 36];
const DECK = [37, 38, 39, 40, 44, 45, 46, 47, 48, 49];

/** A quiet table: empty map, empty courts and hands, 10 rupees each, P0 to act. */
function table(n = 2, loyalties: Coalition[] = ['british', 'russian', 'british', 'afghan', 'russian']): PamirState {
  const s = createGame({ players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, ai: false, loyalty: loyalties[i] })), seed: 11 });
  Object.assign(s, { active: 0, actionsTaken: 0, prompt: null, tasks: [], pending: null, placed: [], tainted: [], effects: [], favored: 'political' });
  s.players.forEach((p) => Object.assign(p, { court: [], hand: [], rupees: 10, used: [], marks: [], prizes: [], gifts: 0, giftSpaces: [false, false, false], supply: 10, vp: 0 }));
  for (const r of REGIONS) {
    s.armies[r] = { british: 0, russian: 0, afghan: 0 };
    s.tribes[r] = s.players.map(() => 0);
  }
  for (const b of ALL_BORDERS) s.roads[b] = { british: 0, russian: 0, afghan: 0 };
  s.pool = { british: 12, russian: 12, afghan: 12 };
  s.market = [0, 1].map((row) => [0, 1, 2, 3, 4, 5].map((col) => ({ card: C(FILL[row * 6 + col]!) as Card | null, rupees: 0 })));
  s.deck = DECK.map(C);
  return s;
}

const answer = (s: PamirState, value: string) => apply(s, { type: 'answer', value });
const values = (s: PamirState) => s.prompt!.options.map((o) => o.value);

/* ------------------------------------------------------------------ catalogue and map */

describe('printed catalogue', () => {
  it('has the 100 court cards, 12 events and 4 Dominance Checks, each with its face', () => {
    expect(ALL_COURT).toHaveLength(100);
    expect(eventCards()).toHaveLength(12);
    expect(dominanceCards()).toHaveLength(4);
    const nums = [...ALL_COURT, ...dominanceCards(), ...eventCards()].map((card) => (card as { num: number }).num).sort((a, b) => a - b);
    expect(nums).toEqual(Array.from({ length: 116 }, (_, i) => i + 1));
    for (const n of nums) expect(existsSync(resolve(__dirname, `../../../public/assets/pax-pamir/printed/card-${n}.webp`)), `card-${n}`).toBe(true);
    const perRegion = Object.fromEntries(REGIONS.map((r) => [r, ALL_COURT.filter((c) => c.region === r).length]));
    expect(perRegion).toEqual({ kabul: 17, punjab: 21, kandahar: 15, herat: 14, persia: 17, transcaspia: 16 });
  });

  it('prints every special ability, and a few cards exactly as on their faces', () => {
    const abilities = new Set(ALL_COURT.map((c) => c.ability).filter(Boolean));
    expect([...abilities].sort()).toEqual(Object.keys(ABILITY_NAME).sort());
    expect(C(30)).toMatchObject({ name: 'Sikh Merchants in Lahore', region: 'punjab', suit: 'economic', rank: 1, impacts: ['road', 'spy', 'leverage'], actions: ['tax', 'gift'] });
    expect(C(24)).toMatchObject({ name: 'Ranjit Singh', rank: 2, ability: 'civil-service-reforms', actions: ['betray'] });
    expect(C(3)).toMatchObject({ patriot: true, loyalty: 'afghan', ability: 'insurrection' });
    expect(C(19)).toMatchObject({ patriot: true, loyalty: 'british', prize: true, prizeLoyalty: 'russian' });
  });

  it('builds 6 piles of 5 + players, with 4 checks and 6 events', () => {
    for (const n of [2, 3, 4, 5]) {
      const s = createGame({ players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, ai: true })), seed: n });
      const cards = [...s.deck, ...s.market.flat().map((m) => m.card).filter(Boolean)] as Card[];
      expect(cards.length).toBe(6 * (5 + n) + 10);
      expect(cards.filter((c) => c.kind === 'dominance')).toHaveLength(4);
      expect(cards.filter((c) => c.kind === 'event')).toHaveLength(6);
    }
  });
});

describe('printed map', () => {
  it('joins Persia to Transcaspia and Herat only', () => {
    expect([...NEIGHBORS.persia].sort()).toEqual(['herat', 'transcaspia']);
    expect(NEIGHBORS.kandahar).not.toContain('persia');
    for (const r of REGIONS) for (const o of NEIGHBORS[r]) expect(NEIGHBORS[o]).toContain(r);
    expect(ALL_BORDERS).toHaveLength(9);
    expect(ALL_BORDERS).toContain('persia|transcaspia');
    expect(bordersFor(table())).toEqual(expect.arrayContaining(['persia|transcaspia']));
  });
});

/* ------------------------------------------------------------------ rule areas */

describe('ruling', () => {
  it('needs a tribe and strictly more pieces than any player or lone coalition', () => {
    const s = table();
    s.armies.kabul.british = 2;
    expect(rulerOf(s, 'kabul')).toBe(null);
    s.tribes.kabul[0] = 1;
    expect(rulerOf(s, 'kabul')).toBe(0);
    s.armies.kabul.afghan = 3;
    expect(rulerOf(s, 'kabul')).toBe(null);
    s.armies.kabul.afghan = 0;
    s.tribes.kabul[1] = 3;
    expect(rulerOf(s, 'kabul')).toBe(null);
  });
});

describe('the market', () => {
  it('charges the column, one rupee on each card to its left, and pays out what lay on the card', () => {
    const s = table();
    s.market[0]![3]!.rupees = 2;
    const n = apply(s, { type: 'purchase', row: 0, col: 3 });
    expect(n.players[0]!.rupees).toBe(10 - 3 + 2);
    expect([0, 1, 2].map((c) => n.market[0]![c]!.rupees)).toEqual([1, 1, 1]);
    expect(n.players[0]!.hand.map((c) => c.id)).toEqual([`card-${FILL[3]}`]);
    expect(() => apply(n, { type: 'purchase', row: 0, col: 1 })).toThrow(/placed a rupee/);
  });

  it('pays a vacant space’s share to the other row, doubles under military, and frees column 0', () => {
    const s = table();
    s.market[0]![1]!.card = null;
    const n = apply(s, { type: 'purchase', row: 0, col: 2 });
    expect(n.market[1]![1]!.rupees).toBe(1);
    expect(n.market[0]![0]!.rupees).toBe(1);
    s.favored = 'military';
    expect(purchaseCost(s, 0, 3)).toBe(6);
    expect(purchaseCost(s, 1, 0)).toBe(0);
  });

  it('Herat, Persian and Russian Influence make matching cards free', () => {
    const s = table();
    s.market[0]![3]!.card = Object.assign(C(FILL[3]!), { region: 'herat' });
    s.market[0]![4]!.card = Object.assign(C(FILL[4]!), { region: 'persia' });
    s.market[0]![5]!.card = Object.assign(C(FILL[5]!), { patriot: true, loyalty: 'russian' });
    expect([3, 4, 5].map((c) => purchaseCost(s, 0, c))).toEqual([3, 4, 5]);
    s.players[0]!.court = [C(66), C(68), C(70)];
    expect([3, 4, 5].map((c) => purchaseCost(s, 0, c))).toEqual([0, 0, 0]);
  });

  it('Public Withdrawal cannot be bought and swallows rupees paid onto it', () => {
    const s = table();
    s.market[0]![5]!.card = E(111);
    s.players[0]!.court = [C(4)];
    expect(purchaseBlocker(s, 0, 5)).toMatch(/Nobody can buy/);
    const n = apply(s, { type: 'gift', cardId: 'card-4', space: 0 });
    expect(n.market[0]![5]!.rupees).toBe(0);
    expect(n.market[1]![5]!.rupees).toBe(1);
  });
});

describe('playing cards and bribes', () => {
  // Rulebook example: Sikh Merchants in Lahore while another player rules Punjab with two tribes.
  it('asks a bribe of one rupee per ruling tribe, which the ruler may reduce, then resolves impacts in order', () => {
    let s = table();
    s.tribes.punjab[1] = 2;
    s.players[0]!.hand = [C(30)];
    s = apply(s, { type: 'play', cardId: 'card-30', side: 'right' });
    expect(s.prompt).toMatchObject({ kind: 'bribe', seat: 0, title: 'P1 rules Punjab' });
    expect(values(s)).toEqual(['pay', 'ask', 'cancel']);
    s = answer(s, 'ask');
    expect(s.prompt).toMatchObject({ kind: 'waive', seat: 1 });
    expect(actorSeat(s)).toBe(1);
    expect(values(s)).toEqual(['refuse', '1', 'waive']);
    s = answer(s, '1');
    expect(s.prompt!.options.find((o) => o.value === 'ask')!.disabled).toBeTruthy();
    s = answer(s, 'pay');
    expect(s.players[1]!.rupees).toBe(11);
    expect(s.prompt).toMatchObject({ kind: 'road', seat: 0 });
    expect(values(s).sort()).toEqual(['kabul|punjab', 'kandahar|punjab']);
    s = answer(s, 'kabul|punjab');
    expect(s.roads['kabul|punjab']!.british).toBe(1);
    expect(s.prompt).toMatchObject({ kind: 'spy' });
    s = answer(s, 'card-30');
    expect(s.players[0]!.court[0]!.spies).toEqual([{ seat: 0 }]);
    expect(s.players[0]!.rupees).toBe(10 - 1 + 2);
    expect(s.actionsTaken).toBe(1);
  });

  it('a refused or cancelled bribe costs no action; AI rulers refuse; exemptions skip it', () => {
    let s = table();
    s.tribes.punjab[1] = 2;
    s.players[0]!.hand = [C(30)];
    s.players[1]!.ai = true;
    s = apply(s, { type: 'play', cardId: 'card-30', side: 'left' });
    s = answer(s, 'ask');
    expect(s.prompt).toMatchObject({ kind: 'bribe', seat: 0 });
    s = answer(s, 'cancel');
    expect(s.players[0]!.hand).toHaveLength(1);
    expect(s.actionsTaken).toBe(0);

    const courtly = table();
    courtly.tribes.punjab[1] = 1;
    courtly.players[0]!.hand = [C(30)];
    courtly.players[0]!.marks = ['courtly-manners'];
    expect(values(apply(courtly, { type: 'play', cardId: 'card-30', side: 'left' }))).toContain('skip');

    const charisma = table();
    charisma.tribes.punjab[1] = 1;
    charisma.players[0]!.hand = [C(30)];
    charisma.players[0]!.court = [C(42)];
    expect(apply(charisma, { type: 'play', cardId: 'card-30', side: 'left', roads: ['kabul|punjab'], spies: ['card-30'] }).players[0]!.court).toHaveLength(2);

    const customs = table();
    customs.tribes.punjab[1] = 1;
    customs.players[0]!.hand = [C(30)];
    customs.effects = ['disregard-for-customs'];
    expect(apply(customs, { type: 'play', cardId: 'card-30', side: 'left', roads: ['kabul|punjab'], spies: ['card-30'] }).prompt).toBe(null);
  });

  it('a patriot of another coalition changes loyalty first, discarding old patriots, gifts and prizes', () => {
    let s = table();
    s.players[0]!.court = [C(20)];
    s.players[0]!.gifts = 1;
    s.players[0]!.giftSpaces = [true, false, false];
    s.players[0]!.prizes = [{ loyalty: 'british', name: 'x' }];
    s.players[0]!.hand = [C(6)];
    s = apply(s, { type: 'play', cardId: 'card-6', side: 'right', spies: ['card-6'] });
    const me = s.players[0]!;
    expect(me.loyalty).toBe('afghan');
    expect(me.court.map((c) => c.num)).toEqual([6]);
    expect([me.gifts, me.prizes.length]).toEqual([0, 0]);
    expect(s.armies.kabul.afghan).toBe(1);
  });

  it('takes a piece from play when the supply is empty, never one placed this turn', () => {
    let s = table();
    s.players[0]!.supply = 0;
    s.tribes.kabul[0] = 1;
    s.players[0]!.hand = [C(27)];
    s = apply(s, { type: 'play', cardId: 'card-27', side: 'right' });
    expect(s.prompt).toMatchObject({ kind: 'relocate', seat: 0 });
    expect(values(s)).toEqual(['tribe:kabul']);
    s = answer(s, 'tribe:kabul');
    expect([s.tribes.kabul[0], s.tribes.punjab[0]]).toEqual([0, 1]);

    const fresh = table();
    fresh.players[0]!.supply = 0;
    fresh.tribes.kabul[0] = 1;
    fresh.placed = ['tribe:kabul:0'];
    fresh.players[0]!.hand = [C(27)];
    const n = apply(fresh, { type: 'play', cardId: 'card-27', side: 'right' });
    expect(n.prompt).toBe(null);
    expect(n.log.some((l) => /No piece is free/.test(typeof l === 'string' ? l : l.text))).toBe(true);
  });
});

describe('hostages', () => {
  // Rulebook example: Money Lenders held hostage by another player's spies.
  it('charges one rupee per hostage spy, leaving enough for the action itself', () => {
    let s = table();
    s.tribes.kabul[0] = 1;
    const lenders = C(14);
    lenders.spies = [{ seat: 1 }, { seat: 1 }, { seat: 0 }];
    s.players[0]!.court = [lenders];
    expect(hostageDue(s, lenders)).toEqual({ seat: 1, spies: 2, cost: 2 });
    s.players[0]!.rupees = 3;
    let n = apply(s, { type: 'build', cardId: 'card-14', pieces: [{ kind: 'army', region: 'kabul' }] });
    expect(n.prompt!.options.find((o) => o.value === 'pay')!.disabled).toMatch(/4 rupees/);
    s.players[0]!.rupees = 4;
    n = apply(s, { type: 'build', cardId: 'card-14', pieces: [{ kind: 'army', region: 'kabul' }] });
    n = answer(n, 'pay');
    expect([n.players[0]!.rupees, n.players[1]!.rupees, n.armies.kabul.british]).toEqual([0, 12, 1]);
  });

  it('a tie on spies holds nothing hostage, and Civil Service Reforms pays nothing', () => {
    const s = table();
    const lenders = C(14);
    lenders.spies = [{ seat: 1 }, { seat: 0 }];
    s.players[0]!.court = [lenders];
    expect(hostageDue(s, lenders)).toBe(null);
    lenders.spies = [{ seat: 1 }];
    expect(hostageDue(s, lenders)).not.toBe(null);
    s.players[0]!.court.push(C(24));
    expect(hostageDue(s, lenders)).toBe(null);
  });
});

describe('build', () => {
  it('rulebook example: two armies for four rupees, paid to the rightmost market cards', () => {
    const s = table();
    s.tribes.kabul[0] = 1;
    s.players[0]!.court = [C(14)];
    const n = apply(s, { type: 'build', cardId: 'card-14', pieces: [{ kind: 'army', region: 'kabul' }, { kind: 'army', region: 'kabul' }] });
    expect([n.armies.kabul.british, n.players[0]!.rupees]).toEqual([2, 6]);
    expect([n.market[0]![5]!.rupees, n.market[1]![5]!.rupees, n.market[0]![4]!.rupees, n.market[1]![4]!.rupees]).toEqual([1, 1, 1, 1]);
  });

  it('places up to three pieces in ruled regions and their borders, any mix', () => {
    const s = table();
    s.tribes.kabul[0] = 1;
    s.players[0]!.court = [C(14)];
    expect(buildSpots(s).borders.sort()).toEqual(['herat|kabul', 'kabul|kandahar', 'kabul|punjab', 'kabul|transcaspia']);
    const n = apply(s, { type: 'build', cardId: 'card-14', pieces: [{ kind: 'road', border: 'kabul|punjab' }, { kind: 'road', border: 'herat|kabul' }, { kind: 'army', region: 'kabul' }] });
    expect([n.roads['kabul|punjab']!.british, n.roads['herat|kabul']!.british, n.armies.kabul.british]).toEqual([1, 1, 1]);
    const four = Array.from({ length: 4 }, () => ({ kind: 'army' as const, region: 'kabul' as const }));
    expect(() => apply(s, { type: 'build', cardId: 'card-14', pieces: four })).toThrow(/at most 3/);
    expect(() => apply(s, { type: 'build', cardId: 'card-14', pieces: [{ kind: 'army', region: 'punjab' }] })).toThrow(/rule/);
  });

  it('Nation Building places six for the price of three; Infrastructure asks for one free block', () => {
    const s = table();
    s.tribes.kabul[0] = 1;
    s.players[0]!.court = [C(14), C(78)];
    s.players[0]!.marks = ['nation-building'];
    expect([buildLimit(s), buildCost(s, 6), buildCost(s, 3)]).toEqual([6, 6, 4]);
    let n = apply(s, { type: 'build', cardId: 'card-14', pieces: Array.from({ length: 6 }, () => ({ kind: 'army' as const, region: 'kabul' as const })) });
    expect(n.prompt).toMatchObject({ kind: 'infrastructure', seat: 0 });
    n = answer(n, 'road:kabul|punjab');
    expect([n.armies.kabul.british, n.roads['kabul|punjab']!.british, n.players[0]!.rupees]).toEqual([6, 1, 4]);
  });
});

describe('move', () => {
  it('armies need a road of their coalition, unless Indian Supplies', () => {
    const s = table();
    s.armies.kabul.british = 1;
    s.roads['kabul|punjab']!.british = 1;
    s.players[0]!.court = [C(13)];
    expect(armyDestinations(s, 0, 'kabul')).toEqual(['punjab']);
    expect(apply(s, { type: 'move', cardId: 'card-13', steps: [{ kind: 'army', from: 'kabul', to: 'punjab' }] }).armies.punjab.british).toBe(1);
    expect(() => apply(s, { type: 'move', cardId: 'card-13', steps: [{ kind: 'army', from: 'kabul', to: 'kandahar' }] })).toThrow(/road/);
    s.players[0]!.court.push(C(51));
    expect(armyDestinations(s, 0, 'kabul').sort()).toEqual([...NEIGHBORS.kabul].sort());
  });

  it('spies step around the ring of courts; Well-Connected doubles it; Strange Bedfellows joins a region', () => {
    const s = table();
    s.players[0]!.court = [C(13), C(21)];
    s.players[1]!.court = [C(11), C(25), C(20)];
    s.players[1]!.court[0]!.spies = [{ seat: 0 }];
    const key = (list: { owner: number; index: number }[]) => list.map((x) => `${x.owner}.${x.index}`).sort();
    expect(key(spyDestinations(s, 0, { owner: 1, index: 0 }))).toEqual(['0.0', '0.1', '1.1']);
    const plain = structuredClone(s);
    delete plain.players[0]!.court[1]!.ability;
    expect(key(spyDestinations(plain, 0, { owner: 1, index: 0 }))).toEqual(['0.1', '1.1']);
    plain.players[0]!.court.push(C(56));
    expect(key(spyDestinations(plain, 0, { owner: 1, index: 0 }))).toEqual(['0.1', '0.2', '1.1', '1.2']);
    const n = apply(s, { type: 'move', cardId: 'card-21', steps: [{ kind: 'spy', owner: 1, index: 0, dir: 1, to: { owner: 0, index: 0 } }] });
    expect(n.players[0]!.court[0]!.spies).toEqual([{ seat: 0 }]);
  });
});

describe('battle', () => {
  function front() {
    const s = table(3);
    s.players[0]!.court = [C(2)];
    s.players[1]!.court = [C(7)];
    s.armies.kabul.british = 2;
    s.armies.kabul.russian = 1;
    s.tribes.kabul[1] = 1;
    s.tribes.kabul[2] = 1;
    s.roads['kabul|punjab']!.russian = 1;
    s.roads['kabul|punjab']!.british = 1;
    return s;
  }

  it('removes enemy pieces up to rank and loyal armies; never own coalition or its loyalists’ tribes', () => {
    const s = front();
    const site = { kind: 'region' as const, region: 'kabul' as const };
    expect(battleCap(s, 0, site, 2)).toBe(2);
    expect(battleTargets(s, 0, site).map((p) => p.kind).sort()).toEqual(['army', 'road', 'tribe']);
    const n = apply(s, { type: 'battle', cardId: 'card-2', site, picks: [{ kind: 'tribe', seat: 1, region: 'kabul' }, { kind: 'army', region: 'kabul', coalition: 'russian' }] });
    expect([n.tribes.kabul[1], n.armies.kabul.russian, n.tribes.kabul[2]]).toEqual([0, 0, 1]);
    // Losing the last tribe overthrows P1's political card of Kabul.
    expect(n.players[1]!.court).toHaveLength(0);
    expect(n.lastBattle).toMatchObject({ seat: 0, where: 'Kabul' });
    const three = [...battleTargets(s, 0, site)];
    expect(() => apply(s, { type: 'battle', cardId: 'card-2', site, picks: three })).toThrow(/at most 2/);
  });

  it('Citadel protects its owner’s tribes in its region', () => {
    const s = front();
    s.players[1]!.court.push(C(17));
    expect(battleTargets(s, 0, { kind: 'region', region: 'kabul' }).some((p) => p.kind === 'tribe')).toBe(false);
  });

  it('spy battles: Indispensable Advisors protects, Safe House saves the spy', () => {
    const s = table();
    s.players[0]!.court = [C(2)];
    s.players[1]!.court = [C(11), C(72)];
    s.players[1]!.court[0]!.spies = [{ seat: 0 }, { seat: 1 }, { seat: 1 }];
    const site = { kind: 'card' as const, owner: 1, index: 0 };
    expect(battleCap(s, 0, site, 2)).toBe(1);
    expect(battleTargets(s, 0, site)).toHaveLength(2);
    let n = apply(s, { type: 'battle', cardId: 'card-2', site, picks: [battleTargets(s, 0, site)[0]!] });
    expect(n.prompt).toMatchObject({ kind: 'safe-house', seat: 1 });
    n = answer(n, 'card-72');
    expect(n.players[1]!.court[1]!.spies).toEqual([{ seat: 1 }]);
    const advised = structuredClone(s);
    advised.players[1]!.court.push(C(1));
    expect(battleTargets(advised, 0, site)).toHaveLength(0);
    expect(battleSites(advised)).toHaveLength(0);
  });

  it('Nationalism lets tribes battle and move as armies', () => {
    const s = table();
    s.tribes.kabul[0] = 2;
    s.armies.kabul.russian = 1;
    s.players[0]!.court = [C(2)];
    const site = { kind: 'region' as const, region: 'kabul' as const };
    expect(battleCap(s, 0, site, 2)).toBe(0);
    s.players[0]!.marks = ['nationalism'];
    expect(battleCap(s, 0, site, 2)).toBe(2);
    s.roads['herat|kabul']!.british = 1;
    const n = apply(s, { type: 'move', cardId: 'card-2', steps: [{ kind: 'tribe', from: 'kabul', to: 'herat' }] });
    expect([n.tribes.kabul[0], n.tribes.herat[0]]).toEqual([1, 1]);
  });
});

describe('betray, prizes, leverage and overthrow', () => {
  it('pays 2, discards the card and offers its prize; another coalition’s prize changes loyalty', () => {
    let s = table();
    s.players[0]!.court = [C(16), C(20)];
    s.players[0]!.gifts = 1;
    s.players[0]!.giftSpaces = [true, false, false];
    s.players[1]!.court = [C(4)];
    s.players[1]!.court[0]!.spies = [{ seat: 0 }];
    s = apply(s, { type: 'betray', cardId: 'card-16', owner: 1, index: 0 });
    expect(s.prompt).toMatchObject({ kind: 'prize', seat: 0 });
    expect(s.prompt!.text).toMatch(/you change sides.*You lose 1 gift and/);
    s = answer(s, 'accept');
    const me = s.players[0]!;
    expect([me.loyalty, me.gifts, me.rupees, me.prizes]).toEqual(['afghan', 0, 8, [{ loyalty: 'afghan', name: 'Charles Stoddart' }]]);
    expect(me.court.map((c) => c.num)).toEqual([16]);
    expect(s.players[1]!.court).toHaveLength(0);
  });

  it('Bodyguards protect political cards', () => {
    const s = table();
    s.players[0]!.court = [C(16)];
    s.players[1]!.court = [C(7), C(15)];
    s.players[1]!.court[0]!.spies = [{ seat: 0 }];
    expect(betrayTargets(s)).toHaveLength(0);
    expect(() => apply(s, { type: 'betray', cardId: 'card-16', owner: 1, index: 0 })).toThrow();
  });

  it('a discarded leverage card costs 2 rupees, then one card per missing rupee', () => {
    let s = table();
    s.active = 1;
    s.players[1]!.court = [C(16)];
    s.players[0]!.court = [C(14)];
    s.players[0]!.court[0]!.spies = [{ seat: 1 }];
    s.players[0]!.rupees = 1;
    s.players[0]!.hand = [C(10)];
    s = apply(s, { type: 'betray', cardId: 'card-16', owner: 0, index: 0 });
    expect(s.prompt).toMatchObject({ kind: 'leverage', seat: 0 });
    expect(values(s)).toEqual(['hand:card-10']);
    s = answer(s, 'hand:card-10');
    expect([s.players[0]!.rupees, s.players[0]!.hand.length]).toEqual([0, 0]);
  });

  it('losing the last political card of a region returns your tribes there', () => {
    const s = table();
    s.active = 1;
    s.players[1]!.court = [C(16)];
    s.players[0]!.court = [C(7)];
    s.players[0]!.court[0]!.spies = [{ seat: 1 }];
    s.tribes.kabul[0] = 2;
    const n = apply(s, { type: 'betray', cardId: 'card-16', owner: 0, index: 0 });
    expect(n.tribes.kabul[0]).toBe(0);
  });
});

describe('tax and gifts', () => {
  it('splits a tax between market cards and players, sparing sheltered rupees', () => {
    const s = table();
    s.tribes.kabul[0] = 1;
    s.players[0]!.court = [C(8)];
    s.players[1]!.court = [C(11)];
    s.players[1]!.rupees = 5;
    s.market[1]![2]!.rupees = 1;
    expect(taxSources(s)).toEqual([{ kind: 'market', row: 1, col: 2, n: 1 }, { kind: 'player', seat: 1, n: 3 }]);
    const n = apply(s, { type: 'tax', cardId: 'card-8', from: { kind: 'split', takes: [{ kind: 'market', row: 1, col: 2, n: 1 }, { kind: 'player', seat: 1, n: 1 }] } });
    expect([n.players[0]!.rupees, n.players[1]!.rupees, n.market[1]![2]!.rupees]).toEqual([12, 4, 0]);
    expect(() => apply(s, { type: 'tax', cardId: 'card-8', from: { kind: 'split', takes: [{ kind: 'player', seat: 1, n: 3 }] } })).toThrow(/at most 2/);
    s.players[0]!.court[0] = Object.assign(C(8), { rank: 4 });
    expect(() => apply(s, { type: 'tax', cardId: 'card-8', from: { kind: 'split', takes: [{ kind: 'player', seat: 1, n: 4 }] } })).toThrow(/sheltered/);
  });

  it('Claim of Ancient Lineage taxes as if you ruled every region', () => {
    const s = table();
    s.players[0]!.court = [C(8)];
    s.players[1]!.court = [C(11)];
    s.players[1]!.rupees = 5;
    expect(taxSources(s)).toEqual([]);
    s.players[0]!.court.push(C(5));
    expect(taxSources(s)).toEqual([{ kind: 'player', seat: 1, n: 3 }]);
  });

  it('gifts go on a chosen space at 2, 4 or 6 rupees and add influence', () => {
    const s = table();
    s.players[0]!.court = [C(4)];
    const n = apply(s, { type: 'gift', cardId: 'card-4', space: 2 });
    expect([n.players[0]!.giftSpaces, n.players[0]!.rupees, influence(n, n.players[0]!)]).toEqual([[false, false, true], 4, 2]);
    expect(giftOptions(n).map((o) => !!o.disabled)).toEqual([false, false, true]);
  });
});

describe('favored cards and turn start', () => {
  it('Savvy Operator and Irregulars are always favored; New Tactics favors your military cards', () => {
    const s = table();
    s.favored = 'economic';
    expect([isFavoredCard(s, 0, C(91)), isFavoredCard(s, 0, C(99)), isFavoredCard(s, 0, C(33))]).toEqual([true, true, false]);
    s.players[0]!.marks = ['new-tactics'];
    expect(isFavoredCard(s, 0, C(33))).toBe(true);
  });

  it('Blackmail offers a spy on an unspied card of its region at the start of the turn', () => {
    let s = table();
    s.players[1]!.court = [C(43)];
    s.players[0]!.court = [C(41)];
    s = apply(s, { type: 'end' });
    expect(s.active).toBe(1);
    expect(s.prompt).toMatchObject({ kind: 'blackmail', seat: 1 });
    expect(values(s).sort()).toEqual(['card-41', 'card-43', 'pass']);
    s = answer(s, 'card-41');
    expect(s.players[0]!.court[0]!.spies).toEqual([{ seat: 1 }]);
  });
});

/* ------------------------------------------------------------------ events */

describe('events bought', () => {
  const buy = (s: PamirState, num: number) => {
    s.market[0]![1]!.card = E(num);
    return apply(s, { type: 'purchase', row: 0, col: 1 });
  };

  it('mark the buyer until the next check', () => {
    for (const [num, code] of [[105, 'new-tactics'], [106, 'koh-i-noor'], [107, 'courtly-manners'], [109, 'conflict-fatigue'], [110, 'nationalism'], [112, 'nation-building']] as const) {
      expect(buy(table(), num).players[0]!.marks).toEqual([code]);
    }
  });

  it('Koh-i-noor doubles gifts; Conflict Fatigue needs a lead of two', () => {
    const s = buy(table(), 106);
    s.players[0]!.gifts = 1;
    expect(influence(s, s.players[0]!)).toBe(3);
    const f = table();
    f.armies.kabul.british = 2;
    expect(dominantNow(f)).toBe(null);
    expect(dominantNow(buy(f, 109))).toBe('british');
  });

  it('Persian Aristocracy pays three; Persuasive Methods swaps hands', () => {
    expect(buy(table(), 113).players[0]!.rupees).toBe(10 - 1 + 3);
    const s = table();
    s.players[1]!.hand = [C(10)];
    let n = buy(s, 114);
    expect(n.prompt).toMatchObject({ kind: 'persuasive-methods', seat: 0 });
    n = answer(n, '1');
    expect([n.players[0]!.hand.map((c) => c.num), n.players[1]!.hand.length]).toEqual([[10], 0]);
  });

  it('Rumor silences a player’s patriots', () => {
    const s = table();
    s.players[1]!.court = [C(70)];
    expect(influence(s, s.players[1]!)).toBe(2);
    const n = answer(buy(s, 108), '1');
    expect(influence(n, n.players[1]!)).toBe(1);
  });

  it('Pashtunwali Values sets the suit and freezes favor icons', () => {
    let s = answer(buy(table(), 115), 'military');
    expect(s.favored).toBe('military');
    s.players[0]!.hand = [C(8)];
    s = apply(s, { type: 'play', cardId: 'card-8', side: 'right', roads: ['kabul|punjab', 'herat|kabul'], spies: ['card-8'] });
    expect(s.favored).toBe('military');
  });

  it('Rebuke clears a region', () => {
    const s = table();
    s.armies.kabul.russian = 2;
    s.tribes.kabul[1] = 1;
    const n = answer(buy(s, 116), 'kabul');
    expect([n.armies.kabul.russian, n.tribes.kabul[1]]).toEqual([0, 0]);
  });
});

describe('events discarded from the leftmost column', () => {
  const discard = (s: PamirState, card: Card) => {
    s.market[0]![0]!.card = card;
    return apply(s, { type: 'end' });
  };

  it('change the favored suit, unless Pashtunwali Values holds', () => {
    expect(discard(table(), E(105)).favored).toBe('military');
    expect(discard(table(), E(115)).favored).toBe('intelligence');
    const e = table();
    e.favored = 'economic';
    expect(discard(e, E(116)).favored).toBe('political');
    const held = table();
    held.players[1]!.marks = ['pashtunwali-values'];
    expect(discard(held, E(105)).favored).toBe('political');
  });

  it('Embarrassment of Riches, Disregard for Customs and Failure to Impress', () => {
    const r = discard(table(), E(106));
    r.players[0]!.gifts = 2;
    expect(influence(r, r.players[0]!)).toBe(1);
    const d = discard(table(), E(107));
    expect(d.effects).toEqual(['disregard-for-customs']);
    const lenders = C(14);
    lenders.spies = [{ seat: 0 }];
    d.players[1]!.court = [lenders];
    expect(hostageDue(d, lenders)).toBe(null);
    const f = table();
    f.players[0]!.prizes = [{ loyalty: 'british', name: 'x' }];
    expect(discard(f, E(108)).players[0]!.prizes).toEqual([]);
  });

  it('Riots clear their region and overthrow political cards that lose their tribes', () => {
    for (const [num, region] of [[109, 'punjab'], [110, 'herat'], [112, 'kabul'], [113, 'persia']] as const) {
      const s = table();
      s.armies[region].british = 2;
      s.tribes[region][0] = 1;
      const n = discard(s, E(num));
      expect([n.armies[region].british, n.tribes[region][0]]).toEqual([0, 0]);
    }
    const s = table();
    s.tribes.kabul[0] = 1;
    s.players[0]!.court = [C(7)];
    expect(discard(s, E(112)).players[0]!.court).toHaveLength(0);
  });

  it('Confidence Failure makes each player discard from hand, in turn order', () => {
    const s = table();
    s.players[0]!.hand = [C(10)];
    s.players[1]!.hand = [C(23)];
    let n = discard(s, E(114));
    expect(n.prompt).toMatchObject({ kind: 'confidence-failure', seat: 0 });
    n = answer(n, 'card-10');
    expect(n.prompt).toMatchObject({ kind: 'confidence-failure', seat: 1 });
    n = answer(n, 'card-23');
    expect([n.players[0]!.hand.length, n.players[1]!.hand.length, n.active]).toEqual([0, 0, 1]);
  });

  it('Public Withdrawal does nothing; a Dominance Check resolves', () => {
    const quiet = discard(table(), E(111));
    expect(quiet.checks).toBe(0);
    const s = table();
    s.deck.push(DC(1));
    expect(discard(s, DC(0)).checks).toBe(1);
  });

  it('Instability: a second check drawn resolves one and discards both', () => {
    const s = table();
    s.market[0]![0]!.card = null;
    s.market[1]![3]!.card = DC(0);
    s.deck = [DC(1), ...DECK.map(C)];
    const n = apply(s, { type: 'end' });
    expect(n.checks).toBe(1);
    expect(n.market.flat().some((m) => m.card?.kind === 'dominance')).toBe(false);
    expect(n.deck.some((c) => c.kind === 'dominance')).toBe(false);
  });
});

/* ------------------------------------------------------------------ Dominance Checks */

describe('dominance checks', () => {
  const check = (s: PamirState, final = false) => {
    s.market[0]![0]!.card = DC(0);
    if (!final) s.deck.push(DC(1));
    return apply(s, { type: 'purchase', row: 0, col: 0 });
  };

  // Rulebook example: a successful check, two loyalists score 5 and 3.
  it('a dominant coalition’s loyalists score 5/3/1 by influence, then blocks leave the map', () => {
    const s = table(3, ['british', 'british', 'russian']);
    s.armies.kabul.british = 4;
    s.players[0]!.gifts = 2;
    s.players[0]!.giftSpaces = [true, true, false];
    s.players[1]!.prizes = [{ loyalty: 'british', name: 'x' }];
    const n = check(s);
    expect(n.players.map((p) => p.vp)).toEqual([5, 3, 0]);
    expect(n.lastDominance).toMatchObject({ successful: true, dominantCoalition: 'british', final: false });
    expect([n.armies.kabul.british, n.pool.british]).toEqual([0, 12]);
  });

  it('ties share the points, rounded down', () => {
    const s = table(3, ['british', 'british', 'russian']);
    s.armies.kabul.british = 4;
    expect(check(s).players.map((p) => p.vp)).toEqual([4, 4, 0]);
  });

  // Rulebook example: the final check is unsuccessful; first scores 6, two tied for second take 1 each.
  it('the final check scores double and ends the game', () => {
    const s = table(3);
    s.tribes.herat[0] = 3;
    s.tribes.punjab[1] = 1;
    s.tribes.persia[2] = 1;
    const n = check(s, true);
    expect(n.players.map((p) => p.vp)).toEqual([6, 1, 1]);
    expect(n.over).toBe(true);
    expect(n.winners).toEqual([0]);
    expect(n.lastDominance!.final).toBe(true);
  });

  it('ties at the end go to military stars, then rupees', () => {
    const s = table(3);
    s.players[1]!.court = [C(33)];
    const n = check(s, true);
    expect(n.players.map((p) => p.vp)).toEqual([2, 2, 2]);
    expect(n.winners).toEqual([1]);
  });

  it('a lead of four victory points ends the game at once', () => {
    const s = table(3);
    s.players[0]!.vp = 3;
    s.tribes.kabul[0] = 2;
    const n = check(s);
    expect(n.over).toBe(true);
    expect(n.reason).toMatch(/lead of four/);
  });

  it('afterwards clears event marks and effects, then Insurrection places two Afghan armies in Kabul', () => {
    const s = table();
    s.players[1]!.court = [C(3)];
    s.players[0]!.marks = ['nationalism'];
    s.effects = ['embarrassment-of-riches'];
    const n = check(s);
    expect([n.players[0]!.marks, n.effects, n.armies.kabul.afghan]).toEqual([[], [], 2]);
  });
});

/* ------------------------------------------------------------------ the log */

/** New lines since `told`, oldest first, as seat `me` reads them. */
const lines = (s: PamirState, me: number | null = null, told = 0) =>
  s.log.flatMap((l) => (typeof l !== 'string' && l.n > told ? [read(l.text, s.players.map((p) => p.name), me)] : [])).reverse();

describe('the log', () => {
  it('names seats, and says "you" for the one who reads', () => {
    const names = ['Rose', 'Max'];
    const text = "{0 plays} it. {1 has} {0's} card, {1:is} next and {1 passes} it to {0}. {0's} turn.";
    expect(read(text, names, 0)).toBe('You play it. Max has your card, is next and Max passes it to you. Your turn.');
    expect(read(text, names, 1)).toBe('Rose plays it. You have Rose’s card, are next and you pass it to Rose. Rose’s turn.');
    expect(read(text, names, null)).toContain('Rose plays it. Max has Rose’s card');
  });

  it('tells a card in one line that grows with every symbol, then who rules', () => {
    let s = table();
    s.rulers = REGIONS.map(() => null);
    s.players[1]!.court = [C(11)];
    s.players[0]!.hand = [C(6)];
    s = apply(s, { type: 'play', cardId: 'card-6', side: 'right' });
    expect(s.prompt).toMatchObject({ kind: 'spy', seat: 0 });
    const first = s.prompt!.n;
    s = answer(s, 'card-6');
    if (s.prompt) {
      expect(s.prompt.n).not.toBe(first);
      s = answer(s, 'card-11');
    }
    const said = lines(s, null, table().told);
    expect(said.filter((l) => l.startsWith('P0 plays'))).toHaveLength(1);
    expect(said.find((l) => l.startsWith('P0 plays'))).toMatch(/in Kabul: .*1 Afghan army/);
    expect(s.telling).toBe(null);
  });

  it('tells what changing sides costs, to everybody', () => {
    const s = table();
    const george = C(20);
    Object.assign(s.players[0]!, { court: [george], gifts: 2, giftSpaces: [true, true, false], hand: [C(6)] });
    const n = apply(s, { type: 'play', cardId: 'card-6', side: 'right', spies: ['card-6', 'card-6'] });
    const news = n.log.find((l) => typeof l !== 'string' && l.moment === 'side') as News;
    expect(read(news.text, ['Rose', 'Max'], 1)).toBe(`Rose backs the Afghans now and loses 2 gifts and the patriot ${george.name}.`);
  });

  it('says who lost what in a battle, and what else went with it', () => {
    const s = table();
    s.players[0]!.court = [C(2)];
    s.players[1]!.court = [C(7)];
    s.armies.kabul.british = 1;
    s.tribes.kabul[1] = 1;
    s.rulers = REGIONS.map(() => null);
    const n = apply(s, { type: 'battle', cardId: 'card-2', site: { kind: 'region', region: 'kabul' }, picks: [{ kind: 'tribe', seat: 1, region: 'kabul' }] });
    expect(n.lastBattle).toMatchObject({ hits: [{ kind: 'tribe', seat: 1 }] });
    expect(n.lastBattle!.after!.map((l) => read(l, ['Rose', 'Max'], 1))).toEqual([`Your last tribe in Kabul is gone, so ${C(7).name} leaves your court.`]);
  });

  it('announces a red card that comes into the market, and keeps every check', () => {
    const s = table();
    s.market[0]![0]!.card = null;
    s.deck = [DC(0), ...DECK.map(C), DC(1)];
    let n = apply(s, { type: 'end' });
    expect(n.log.some((l) => typeof l !== 'string' && l.moment === 'red')).toBe(true);
    expect(dominanceLeft(n)).toBe(2);
    n.tribes.herat[1] = 2;
    const now = scoring(n, false);
    const at = [0, 1].flatMap((row) => n.market[row]!.map((m, col) => ({ row, col, m }))).find((x) => x.m.card?.kind === 'dominance')!;
    n = apply(n, { type: 'purchase', row: at.row as 0 | 1, col: at.col });
    expect(n.players.map((p) => p.vp)).toEqual(now.points);
    expect(n.reports).toHaveLength(1);
    expect(n.reports![0]).toMatchObject({ needed: 4, coalitionBlocks: { british: 0, russian: 0, afghan: 0 } });
  });
});

/* ------------------------------------------------------------------ who plays a seat */

describe('the computer steps in', () => {
  const standIn = (s: PamirState, seat: number, on = true) => apply(s, { type: 'stand-in', seat, on } as HandOver);

  it('plays for somebody who is away, also in the middle of a question, and gives the seat back', () => {
    let s = table();
    s.tribes.punjab[1] = 1;
    s.players[0]!.hand = [C(30)];
    s = apply(s, { type: 'play', cardId: 'card-30', side: 'right' });
    s = answer(s, 'ask');
    expect(actorSeat(s)).toBe(1);
    expect(aiStep(s)).toBe(s);
    s = standIn(s, 1);
    expect(s.players[1]).toMatchObject({ ai: true, standIn: true });
    expect(() => standIn(s, 1)).toThrow();
    s = aiStep(s);
    expect(s.prompt).toMatchObject({ kind: 'bribe', seat: 0 });
    s = standIn(s, 1, false);
    expect(s.players[1]).toMatchObject({ ai: false, standIn: false });
    expect(lines(s, 1).at(-1)).toBe('You are back and play again.');
  });

  it('answers a bribe of Wakhan for somebody who is away, but never plays for Wakhan', () => {
    const s = createGame({ players: [{ name: 'Rose', ai: false }, { name: 'Wakhan', ai: true, wakhan: true }], seed: 5 });
    s.wakhan!.ask = { kind: 'hostage', seat: 0, cardId: 'x', amount: 3, purse: 2 };
    const n = aiStep(standIn(s, 0));
    expect(n.wakhan!.ask).toBe(null);
    expect(n.wakhan!.agreed).toEqual({ cardId: 'x', pay: 2 });
    expect(() => standIn(s, 1)).toThrow();
    expect(() => apply(s, { type: 'take-over', seat: 1, name: 'Ida' })).toThrow();
  });

  it('lets a late friend play on for a computer player, under a name of their own', () => {
    const s = createGame({ players: [{ name: 'Rose', ai: false }, { name: 'Theo', ai: true }], seed: 5 });
    expect(() => apply(s, { type: 'take-over', seat: 1, name: 'Rose' })).toThrow();
    expect(() => apply(s, { type: 'take-over', seat: 0, name: 'Ida' })).toThrow();
    const n = apply(s, { type: 'take-over', seat: 1, name: ' Ida ' });
    expect(n.players[1]).toMatchObject({ name: 'Ida', ai: false });
    expect(lines(n).at(-1)).toBe('Ida plays for Theo now.');
  });

  it('works in matches under the old rules as well', () => {
    const old = legacy.createGame({ players: [{ name: 'A', ai: false }, { name: 'B', ai: false }], seed: 4 });
    const seat = actorSeat(old)!;
    const n = aiStep(standIn(old, seat));
    expect(n.active).not.toBe(old.active);
  });

  it('takes one action in every step', () => {
    let s = createGame({ players: [{ name: 'Rose', ai: false }, { name: 'Theo', ai: true }], seed: 5 });
    let steps = 0;
    while (s.active === 1 && steps < 30) {
      const next = aiStep(s);
      expect(next.told! - s.told!).toBeLessThan(6);
      expect(next.actionsTaken - s.actionsTaken).toBeLessThan(2);
      s = next;
      steps += 1;
    }
    expect(steps).toBeGreaterThan(2);
  });
});

/* ------------------------------------------------------------------ whole games */

function invariants(s: PamirState) {
  if (!isPrinted(s)) return;
  for (const c of COALITIONS) {
    const inPlay = REGIONS.reduce((a, r) => a + s.armies[r][c], 0) + ALL_BORDERS.reduce((a, b) => a + (s.roads[b]?.[c] ?? 0), 0);
    expect(inPlay + s.pool[c], `${c} blocks`).toBe(12);
  }
  s.players.forEach((p, seat) => {
    const tribes = REGIONS.reduce((a, r) => a + (s.tribes[r][seat] ?? 0), 0);
    const spies = s.players.reduce((a, o) => a + o.court.reduce((b, c) => b + c.spies.filter((x) => x.seat === seat).length, 0), 0);
    expect(tribes + spies + p.gifts + p.supply, `cylinders of ${seat}`).toBe(10);
    expect(p.rupees).toBeGreaterThanOrEqual(0);
  });
}

function aiGame(seed: number, n: number, wakhan: boolean, make = createGame) {
  const players = Array.from({ length: n }, (_, i) => ({ name: `P${i}`, ai: true, ...(wakhan && i === n - 1 ? { wakhan: true } : {}) }));
  let s: PamirState = make({ players, seed });
  for (let step = 0; step < 4000 && !s.over; step += 1) {
    const seat = actorSeat(s)!;
    const next = s.players[seat]!.wakhan ? wakhanStep(s) : takeAiTurn(s);
    expect(JSON.stringify(next), `stuck at step ${step}`).not.toBe(JSON.stringify(s));
    s = JSON.parse(JSON.stringify(next));
    invariants(s);
  }
  return s;
}

describe('whole games', () => {
  it('AI and Wakhan finish printed games, round-tripping JSON every step', () => {
    for (const [seed, n, w] of [[3, 2, false], [4, 3, false], [5, 5, false], [6, 2, true], [7, 3, true]] as const) {
      const s = aiGame(seed, n, w);
      expect(s.over, `seed ${seed}`).toBe(true);
      expect(s.version).toBe(2);
      expect(s.winners.length).toBeGreaterThan(0);
    }
  });

  it('random legal choices by human seats finish printed games', () => {
    for (let g = 0; g < 6; g += 1) {
      const rng = createSeededRng(500 + g);
      const rnd = () => rng.next();
      const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)]!;
      const n = 2 + (g % 3);
      let s = createGame({ players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, ai: false })), seed: 90 + g });
      for (let step = 0; step < 3000 && !s.over; step += 1) {
        const me = s.players[s.active]!;
        let tries: Action[];
        if (s.prompt) tries = [{ type: 'answer', value: pick(s.prompt.options.filter((o) => !o.disabled)).value }];
        else if (s.pending) tries = [{ type: 'discard', pile: s.pending.pile, index: 0 }];
        else {
          tries = [];
          for (let r = 0; r < 2; r += 1) for (let c = 0; c < 6; c += 1) tries.push({ type: 'purchase', row: r as 0 | 1, col: c });
          for (const card of me.hand) tries.push({ type: 'play', cardId: card.id, side: rnd() < 0.5 ? 'left' : 'right' });
          for (const card of me.court) {
            if (card.actions.includes('gift')) tries.push({ type: 'gift', cardId: card.id, space: Math.floor(rnd() * 3) });
            if (card.actions.includes('tax') && taxSources(s).length) tries.push({ type: 'tax', cardId: card.id, from: { kind: 'split', takes: [{ ...taxSources(s)[0]!, n: 1 }] } });
            const spots = buildSpots(s);
            if (card.actions.includes('build') && spots.regions.length) tries.push({ type: 'build', cardId: card.id, pieces: [{ kind: 'army', region: pick(spots.regions) }] });
            const sites = battleSites(s);
            if (card.actions.includes('battle') && sites.length) {
              const site = pick(sites);
              tries.push({ type: 'battle', cardId: card.id, site, picks: battleTargets(s, me.id, site).slice(0, 1) });
            }
            const targets = betrayTargets(s);
            if (card.actions.includes('betray') && targets.length) tries.push({ type: 'betray', cardId: card.id, owner: targets[0]!.owner, index: targets[0]!.index });
          }
          tries.sort(() => rnd() - 0.5);
          if (rnd() < 0.2) tries.unshift({ type: 'end' });
          tries.push({ type: 'end' });
        }
        for (const action of tries) {
          try {
            s = JSON.parse(JSON.stringify(apply(s, action)));
            break;
          } catch {
            /* illegal: try the next one */
          }
        }
        invariants(s);
      }
      expect(s.over, `game ${g}`).toBe(true);
    }
  });

  it('old saves keep the old 72-card rules and still finish, with and without Wakhan', () => {
    for (const [seed, n, w] of [[8, 2, false], [9, 3, true]] as const) {
      const s = aiGame(seed, n, w, legacy.createGame);
      expect(isPrinted(s)).toBe(false);
      expect(s.over).toBe(true);
    }
    const old = legacy.createGame({ players: [{ name: 'A', ai: false }, { name: 'B', ai: true }], seed: 4 });
    expect(old.version).toBeUndefined();
    expect(bordersFor(old)).toContain('kandahar|persia');
    const firstCourt = [...old.deck, ...old.market.flat().map((m) => m.card)].find((c) => c?.kind === 'court') as CourtCard;
    expect(firstCourt.id).toMatch(/^court-/);
  });
});
