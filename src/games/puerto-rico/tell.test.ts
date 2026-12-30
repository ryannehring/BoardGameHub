import { describe, expect, it } from 'vitest';
import {
  autoStaffPlayerInMayor, buildCityBuilding, computeScores, confirmMayorPlacement, createPuertoRicoGame, runAiStep, selectRole, setStandIn, takeSettlerTile,
} from './puertoRicoEngine';
import { buildingLack, eventText, fieldText, finalRows, idleHints, isScene, lastRoundText, newsFor, nowText, pickText, pointsSoFar, roleHint, roundText, sceneText, storageText, tieText } from './tell';
import type { PrHappening, PuertoRicoState } from './types';

const NAMES = ['Ann', 'Bo', 'Cleo', 'Dan', 'Eve'];
const table = (n: number, isAi: boolean, seed = 4): PuertoRicoState => createPuertoRicoGame({ players: NAMES.slice(0, n).map((name) => ({ name, isAi })), seed });
const playOut = (state: PuertoRicoState, each?: (st: PuertoRicoState) => void): PuertoRicoState => {
  let st = state;
  for (let i = 0; i < 4000 && st.phase !== 'game_over'; i++) {
    st = runAiStep(st);
    each?.(st);
  }
  return st;
};

describe('The words of Puerto Rico', () => {
  it.each([2, 3, 4, 5])('counts the final score kind by kind for %i players', (n) => {
    for (const seed of [1, 2]) {
      const st = playOut(table(n, true, seed));
      expect(st.phase).toBe('game_over');
      const rows = finalRows(st);
      expect(new Set(rows.map((r) => r.label)).size).toBe(rows.length);
      for (const { playerId, totalVp } of computeScores(st)) expect(rows.reduce((sum, row) => sum + row.points[playerId], 0)).toBe(totalVp);
      expect(nowText({ state: st, seat: 0, mine: false, counted: true })).toMatch(/ won with \d+ points?(, you have \d+)?\.$/);
      expect(nowText({ state: st, seat: 0, mine: false })).toBe('That was the last round. Now the points are counted.');
    }
  });

  it('has a sentence for everything that happens, and keeps the line in one row of a small phone', () => {
    const seen = new Set<string>();
    playOut(table(4, true, 8), (st) => {
      const news = newsFor(st, 1, 'p_2');
      expect(news.length).toBeGreaterThan(0);
      for (const text of news) expect(text).toMatch(/^[A-Z].*\.$/s);
      expect(news.join()).not.toMatch(/undefined|\bBo\b|Doubloon|colonist|VP/);
      // Two rows on a small phone, or the page below would jump
      if (st.events!.at(-1)!.kind !== 'skip' && st.phase !== 'game_over') expect(news[0].length).toBeLessThan(74);
      st.events!.forEach((e) => seen.add(e.kind));
      if (st.phase === 'game_over') return;
      const actor = st.phase === 'select_role' ? st.roleSelectorIndex : st.activePlayerIndex;
      expect(nowText({ state: st, seat: actor, mine: true }).length).toBeLessThan(37);
      expect(nowText({ state: st, seat: (actor + 1) % 4, mine: false }).length).toBeLessThan(44);
    });
    for (const kind of ['round', 'role', 'workers', 'placed', 'worker-ship', 'field', 'build', 'harvest', 'bonus', 'sell', 'ship', 'skip', 'sailed', 'spoiled', 'last-round', 'over']) expect(seen).toContain(kind);
  });

  it('speaks to the person who holds the device', () => {
    const { players } = table(3, false);
    const says = (happening: PrHappening, youId: string | null = 'p_1') => eventText({ ...happening, id: 1, round: 2 }, players, youId);
    expect(says({ kind: 'round', governor: 1 })).toBe('Round 2: Bo is governor now. Roles nobody picked got a coin.');
    expect(says({ kind: 'role', player: 0, role: 'mayor', coins: 2 })).toBe('You picked the Mayor and got 2 coins.');
    expect(says({ kind: 'workers', got: [1, 2, 1] })).toBe('New workers: 1 for you, 2 for Bo and 1 for Cleo.');
    expect(says({ kind: 'placed', player: 1, waiting: 1 })).toBe('Bo has placed the workers, and 1 waits in town.');
    expect(says({ kind: 'field', player: 0, tile: 'indigo', drawn: false, worker: true })).toBe('You took an indigo field, with a worker on it.');
    expect(says({ kind: 'field', player: 1, tile: 'sugar', drawn: true, worker: false })).toBe('Bo drew a sugar field with the Hacienda.');
    expect(says({ kind: 'build', player: 1, building: 'office', cost: 0, worker: false })).toBe('Bo built an Office for free.');
    expect(says({ kind: 'harvest', rows: [{ player: 1, got: { corn: 2, coffee: 1 }, coins: 1, idle: [] }, { player: 2, got: {}, coins: 0, idle: [] }, { player: 0, got: { corn: 1 }, coins: 0, idle: [] }] }))
      .toBe('The harvest: Bo 2 corn, 1 coffee and 1 coin; you 1 corn.');
    expect(says({ kind: 'sell', player: 1, good: 'coffee', coins: 5, extras: ['trader'] }, null)).toBe('Bo sold 1 coffee for 5 coins.');
    expect(says({ kind: 'ship', player: 0, good: 'corn', count: 3, points: 4, ship: 6, extras: ['captain'] })).toBe('You loaded 3 corn for 4 points.');
    expect(says({ kind: 'skip', players: [1, 0], role: 'trader', why: 'nothing' })).toBe('You and Bo have no barrels to sell.');
    expect(says({ kind: 'skip', players: [0], role: 'trader', why: 'full' })).toBe('The trading house is full, so you cannot sell.');
    expect(says({ kind: 'skip', players: [0], role: 'captain', why: 'no-room' })).toBe('No ship has room for your barrels.');
    expect(says({ kind: 'skip', players: [1, 0], role: 'captain', why: 'no-room' })).toBe('No ship has room for your and Bo’s barrels.');
    expect(says({ kind: 'skip', players: [1], role: 'captain', why: 'nothing' })).toBe('Bo has no barrels to load.');
    expect(says({ kind: 'sailed', good: 'sugar', count: 5 })).toBe('The ship with 5 sugar was full and has sailed. It is back empty.');
    expect(says({ kind: 'spoiled', player: 0, lost: { corn: 2 }, kept: { coffee: 1 } })).toBe('You kept 1 coffee, and 2 corn spoiled.');
    expect(says({ kind: 'last-round', why: 'city', player: 0 })).toBe('Your city is full. This is the last round.');
    expect(says({ kind: 'take-over', player: 1, before: 'Carmen' })).toBe('Bo plays for Carmen now.');
  });

  it('tells what has happened since the last move, the newest first', () => {
    let st = selectRole(table(3, false), 0, 'settler');
    st = takeSettlerTile(st, 0, { kind: 'quarry' });
    expect(newsFor(st, 0, 'p_1')).toEqual(['You took a quarry.']);
    st = takeSettlerTile(st, 1, { kind: 'pass' });
    expect(newsFor(st, 0, 'p_1')).toEqual(['Bo took no field.']);
    expect(newsFor(st, 2, 'p_3')).toEqual(['Bo took no field.', 'Ann took a quarry.', 'Ann picked the Settler.', 'Ann is governor and picks first.']);
  });

  it('says what to do, who is next, and for whom the computer plays', () => {
    const start = table(3, false);
    expect(nowText({ state: start, seat: 0, mine: true })).toBe('Your turn: pick a role card.');
    expect(nowText({ state: start, seat: 0, mine: true, shared: true })).toBe('Ann: pick a role card.');
    expect(nowText({ state: start, seat: 1, mine: false, shared: true })).toBe('Now it is Ann’s turn.');
    expect(nowText({ state: start, seat: 1, mine: false })).toBe('Ann is picking a role card.');
    expect(nowText({ state: start, seat: null, mine: false })).toBe('You are watching. Ann is picking a role card.');
    const settler = selectRole(start, 0, 'settler');
    expect(nowText({ state: settler, seat: 0, mine: true })).toBe('Your turn: take a field or a quarry.');
    expect(nowText({ state: settler, seat: 1, mine: false })).toBe('Ann is taking a field. You are next.');
    expect(nowText({ state: takeSettlerTile(settler, 0, { kind: 'pass' }), seat: 1, mine: true })).toBe('Your turn: take a field.');
    const away = setStandIn(settler, 'p_1', true);
    expect(nowText({ state: away, seat: 0, mine: false })).toBe('The computer plays for you.');
    expect(nowText({ state: away, seat: 2, mine: false })).toBe('The computer plays for Ann.');
    const mayor = selectRole(start, 0, 'mayor');
    expect(nowText({ state: mayor, seat: 0, mine: true })).toBe('Your turn: place 1 worker.');
    expect(nowText({ state: autoStaffPlayerInMayor(mayor, 0), seat: 0, mine: true })).toBe('Your turn: tap Confirm.');
    const builder = selectRole(start, 0, 'builder');
    expect(nowText({ state: builder, seat: 0, mine: true })).toBe('Your turn: buy a building.');
  });

  it('explains the round, its end and what spoils', () => {
    const st = table(3, false);
    expect(roundText(st, 'p_1').title).toBe('You are governor!');
    expect(roundText({ ...st, round: 4 }, 'p_2')).toMatchObject({ title: 'Round 4', text: expect.stringMatching(/^Ann is governor now and picks first\./) });
    st.players[0].buildings = Array.from({ length: 11 }, (_, i) => ({ uid: `x${i}`, buildingId: 'hospice' as const, colonists: 0 }));
    const full = buildCityBuilding(selectRole(st, 0, 'builder'), 0, 'small_indigo_plant');
    expect(full.endGameTriggered).toBe(true);
    expect(lastRoundText(full, 'p_1')).toBe('Your city is full. After this round the points are counted.');
    expect(lastRoundText(full, 'p_2')).toBe('Ann’s city is full. After this round the points are counted.');
    const player = { ...st.players[1], goods: { corn: 2, indigo: 0, sugar: 0, tobacco: 0, coffee: 1 } };
    expect(storageText(player)).toBe('Keep 1 coffee. 2 corn spoil');
    expect(storageText(player, { warehouse: [], single: 'corn' })).toBe('Keep 1 corn. 1 corn and 1 coffee spoil');
  });

  it('tells what a role would bring right now', () => {
    const st = table(3, false);
    const hint = (role: Parameters<typeof roleHint>[2], state = st) => roleHint(state, 0, role);
    expect(hint('mayor')).toBe('You would get 2 workers, and you have 1 free place for them.');
    expect(hint('builder')).toBe('You would have 2 coins, enough for one of 7 buildings.');
    expect(hint('craftsman')).toBe('Your fields would give nothing yet.');
    expect(hint('trader')).toBe('You have no barrels to sell.');
    expect(hint('captain')).toBe('You have no barrels to load.');
    const rich = { ...st, roleDoubloons: { ...st.roleDoubloons, builder: 1 }, players: st.players.map((p) => ({ ...p, goods: { ...p.goods, corn: 3, coffee: 1 }, buildings: [{ uid: 'm', buildingId: 'small_market' as const, colonists: 1 }] })) };
    expect(hint('trader', rich)).toBe('You could sell 1 coffee for 6 coins.');
    expect(hint('captain', rich)).toBe('You could load 3 corn for 4 points.');
    expect(hint('builder', rich)).toMatch(/^You would have 3 coins, enough for one of \d+ buildings\.$/);
    expect(pointsSoFar({ ...rich.players[0], vpChips: 4 })).toBe(5);
    // The hint keeps its word
    const sold = runAiStep({ ...selectRole(rich, 0, 'trader'), players: rich.players.map((p) => ({ ...p, isAi: true })) });
    expect(sold.players[0].doubloons).toBe(rich.players[0].doubloons + 6);
    const sale = sold.events!.find((e) => e.kind === 'sell')!;
    expect(isScene(sale) && sceneText(sale, sold.players, 'p_1')).toEqual({
      kicker: 'The Trader', title: 'You sold 1 coffee', text: '+6 coins', why: '4 for the coffee, 1 for picking the Trader and 1 from the Small Market.',
    });
  });

  it('says what a field lacks, and why a building cannot be bought', () => {
    const st = table(3, false);
    const field = (kind: 'corn' | 'indigo' | 'coffee', colonists: 0 | 1, i: number) => ({ uid: `${kind}${i}`, kind, colonists });
    const me = { ...st.players[0], buildings: [], island: [field('corn', 0, 1), field('corn', 1, 2), field('indigo', 0, 1), field('indigo', 0, 2), field('coffee', 1, 1)] };
    expect(idleHints(me)).toEqual(['1 corn field needs a worker', '2 indigo fields need workers and an Indigo Plant', '1 coffee field needs a Coffee Roaster with a worker']);
    const built = { ...me, buildings: [{ uid: 'i', buildingId: 'indigo_plant' as const, colonists: 0 }, { uid: 'c', buildingId: 'coffee_roaster' as const, colonists: 0 }] };
    expect(idleHints(built)).toEqual(['1 corn field needs a worker', '2 indigo fields need workers here and in the Indigo Plant', '1 coffee field needs a worker in the Coffee Roaster']);
    expect(fieldText('coffee')).toBe('With a worker on it and one in a Coffee Roaster, it gives 1 coffee at every harvest. The trading house pays 4 coins for it.');
    expect(pickText('builder')).toBe('If you pick it, you pay 1 coin less.');
    const buying = selectRole({ ...st, players: [{ ...st.players[0], doubloons: 2, buildings: built.buildings }, ...st.players.slice(1)] }, 0, 'builder');
    expect(buildingLack(buying, 0, 'indigo_plant')).toBe('You have this building. Nobody can have the same one twice.');
    expect(buildingLack(buying, 0, 'small_market')).toBeNull();
    expect(buildingLack(buying, 0, 'city_hall')).toMatch(/\d+ coins/);
  });

  it('says why a tie was won', () => {
    let st = playOut(table(2, true));
    expect(tieText(st)).toBeUndefined();
    st = { ...st, players: st.players.map((p, i) => ({ ...p, buildings: [], vpChips: 20, doubloons: i, goods: { corn: 0, indigo: 0, sugar: 0, tobacco: 0, coffee: 0 } })), winnerIndices: [1] };
    expect(tieText(st)).toMatch(/more coins and barrels/);
  });

  it('never leaves the Mayor without a way on', () => {
    let st = selectRole(table(2, false), 0, 'mayor');
    while (st.phase === 'mayor') st = confirmMayorPlacement(autoStaffPlayerInMayor(st, st.activePlayerIndex), st.activePlayerIndex);
    expect(st.phase).toBe('select_role');
  });
});
