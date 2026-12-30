import { describe, expect, it } from 'vitest';
import { CITIES, CITY_BY_ID, PLAYER_COLOR_ORDER, ROUTES } from './data';
import { applyAction, createInitialState } from './engine';
import {
  around, COELLEN, EAST_WEST, FULL_CITIES, hitAt, houseKey, INSIDE, mapShape, neighbor, PILL, targetsFor, TICKET,
  type Box, type MapHit, type Picking,
} from './map';
import type { HansaState } from './types';

const PLACE: Picking = { mode: 'place', held: null, moves: [] };
const meets = (a: Box, b: Box, room = 0) => a.x < b.x + b.width - room && b.x < a.x + a.width - room && a.y < b.y + b.height - room && b.y < a.y + a.height - room;
const newMatch = (): HansaState => createInitialState({ playerCount: 3, seed: 5, seats: ['Ann', 'Ben', 'Cleo'].map((name, i) => ({ name, ai: false, colorId: PLAYER_COLOR_ORDER[i] })) });

describe.each(['standard-4-5', 'tight-3'] as const)('Hansa Teutonica: the map (%s)', (variant) => {
  const { roads, cities } = mapShape(variant);
  const plaques = [COELLEN, EAST_WEST, FULL_CITIES];
  const houses = ROUTES.flatMap(({ id }) => roads[id].houses.map((at, i) => ({ name: `${id} ${i}`, at, box: around(at, { width: 24 * roads[id].scale, height: 24 * roads[id].scale }) })));
  const parts = CITIES.flatMap(({ id }) => cities[id].parts.map((box) => ({ name: id, box })));
  const tickets = ROUTES.map(({ id }) => ({ name: `marker ${id}`, box: around(roads[id].ticket, TICKET) }));
  const pills = ROUTES.map(({ id }) => ({ name: `claim ${id}`, box: around(roads[id].pill, PILL) }));
  const others = plaques.map((box, i) => ({ name: `plaque ${i}`, box }));

  it('keeps every house large enough, and clear of the other houses, the cities and the plaques', () => {
    for (const { id } of ROUTES) expect(roads[id].scale, id).toBeGreaterThanOrEqual(1);
    for (const [i, a] of houses.entries()) {
      for (const b of houses.slice(i + 1)) expect(Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y), `${a.name} – ${b.name}`).toBeGreaterThan(30);
      expect([...parts, ...others].filter((o) => meets(a.box, o.box)).map((o) => o.name), a.name).toEqual([]);
    }
  });

  it('puts markers and claim buttons where they cover nothing', () => {
    const things = [...houses, ...parts, ...others];
    const wrong = [...tickets, ...pills].flatMap((t, i, all) => [...things, ...all.slice(i + 1).filter((o) => !(t.name.startsWith('claim') && o.name.startsWith('claim')))]
      .filter((o) => meets(t.box, o.box, 1)).map((o) => `${t.name} – ${o.name}`));
    expect(wrong).toEqual([]);
    for (const { name, box } of [...houses, ...tickets, ...pills]) {
      expect(box.x >= INSIDE.x && box.y >= INSIDE.y && box.x + box.width <= INSIDE.x + INSIDE.width && box.y + box.height <= INSIDE.y + INSIDE.height, name).toBe(true);
    }
  });
});

describe('Hansa Teutonica: a tap on the map', () => {
  it('means the house under a mouse, and the closest free house around a finger', () => {
    let state = newMatch();
    const first = { routeId: 'emden-stade', slotIndex: 1 };
    state = applyAction(state, { type: 'place-tradesman', playerId: 'p1', ...first, pieceType: 'trader' });
    const { houses } = mapShape(state.mapVariant).roads['emden-stade'];
    const targets = targetsFor(state, PLACE);
    expect(targets.houses.has(houseKey(first))).toBe(false);
    expect(hitAt(state, targets, houses[0], 0.8, false)).toEqual({ hit: { kind: 'house', routeId: 'emden-stade', slotIndex: 0 }, legal: true });
    expect(hitAt(state, targets, houses[1], 0.8, false)).toEqual({ hit: { kind: 'house', ...first }, legal: false });
    const beside = { x: houses[2].x + 6, y: houses[2].y + 24 };
    expect(hitAt(state, targets, beside, 0.8, true)).toEqual({ hit: { kind: 'house', routeId: 'emden-stade', slotIndex: 2 }, legal: true });
  });

  it('means the road, when all its houses are yours', () => {
    let state = newMatch();
    state.routeSpaces['kampen-osnabruck'] = [{ ownerId: 'p1', pieceType: 'trader' }, { ownerId: 'p1', pieceType: 'trader' }];
    const targets = targetsFor(state, PLACE);
    const { houses, pill } = mapShape(state.mapVariant).roads['kampen-osnabruck'];
    expect(hitAt(state, targets, houses[0], 0.8, true)).toEqual({ hit: { kind: 'road', routeId: 'kampen-osnabruck' }, legal: true });
    expect(hitAt(state, targets, pill, 0.8, false)).toEqual({ hit: { kind: 'road', routeId: 'kampen-osnabruck', button: true }, legal: true });
  });

  it('shows the city that was tapped', () => {
    const state = newMatch();
    for (const { id } of CITIES) expect(hitAt(state, targetsFor(state, PLACE), CITY_BY_ID[id], 0.8, true)?.hit, id).toEqual({ kind: 'city', cityId: id });
  });

  it('tells more about a sign that was tapped, but not when a finger means the house beside it', () => {
    const state = newMatch();
    const targets = targetsFor(state, PLACE);
    const middle = ({ x, y, width, height }: Box) => ({ x: x + width / 2, y: y + height / 2 });
    for (const [box, hit] of [[FULL_CITIES, { kind: 'end' }], [EAST_WEST, { kind: 'city', cityId: 'arnheim' }], [COELLEN, { kind: 'city', cityId: 'coellen' }]] as const) {
      for (const finger of [true, false]) expect(hitAt(state, targets, middle(box), 0.66, finger)).toEqual({ hit, legal: false });
    }
    const house = mapShape(state.mapVariant).roads['arnheim-munster'].houses[1];
    expect(hitAt(state, targets, { x: house.x, y: EAST_WEST.y + EAST_WEST.height - 3 }, 0.66, true)?.hit).toEqual({ kind: 'house', routeId: 'arnheim-munster', slotIndex: 1 });
  });

  it('reaches every house with the arrow keys', () => {
    const state = newMatch();
    const targets = targetsFor(state, PLACE);
    const name = (hit: MapHit) => (hit.kind === 'house' ? houseKey(hit) : '');
    const start = neighbor(state, targets, null, [1, 0])!;
    const seen = new Set([name(start)]);
    const open = [start];
    for (let from = open.pop(); from; from = open.pop()) {
      for (const way of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const next = neighbor(state, targets, from, way)!;
        if (!seen.has(name(next))) { seen.add(name(next)); open.push(next); }
      }
    }
    expect(seen.size).toBe(targets.houses.size);
  });
});
