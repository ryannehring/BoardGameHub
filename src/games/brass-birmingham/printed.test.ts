import { describe, expect, it } from 'vitest';
import { EDGE_BY_ID, INDUSTRY_TILES, LINK_EDGES, LOCATION_BY_ID, MERCHANT_TILES_BY_PLAYER_COUNT, buildDeckForPlayerCount } from './data';
import { applyAction, checkBuildLegality, createInitialState, estimateCurrentEraScoring, getConnectedComponent, getPlayerNetworkLocations, isConnectedToAnyMerchant } from './engine';
import type { BrassState, CardDef } from './types';

const people = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}`, ai: false }));
const joker: CardDef = { id: 'w1', kind: 'wild-location', name: 'Wild Location', minPlayers: 2 };
const built = (state: BrassState, edgeId: string, ownerId: string) => {
  state.links[edgeId] = { edgeId, ownerId, era: state.era };
};

describe('as printed', () => {
  it('has the 39 links of the board', () => {
    expect(LINK_EDGES).toHaveLength(39);
    const only = (mode: 'canal' | 'rail') =>
      LINK_EDGES.filter((e) => e.modes.length === 1 && e.modes[0] === mode).map((e) => e.id).sort();
    expect(only('canal')).toEqual(['e-burton-walsall']);
    expect(only('rail')).toEqual([
      'e-birmingham-redditch', 'e-cannock-burton', 'e-leek-belper', 'e-nuneaton-birmingham',
      'e-nuneaton-coventry', 'e-stone-uttoxeter', 'e-tamworth-walsall', 'e-uttoxeter-derby',
    ].sort());
    expect(EDGE_BY_ID['e-coventry-oxford']).toBeDefined();
  });

  it('has the cards, merchant tiles and breweries of the box', () => {
    const count = (n: 2 | 3 | 4, key: string) => buildDeckForPlayerCount(n).filter((c) => c.id.startsWith(key)).length;
    expect([2, 3, 4].map((n) => buildDeckForPlayerCount(n as 2 | 3 | 4).length)).toEqual([40, 54, 64]);
    expect(([2, 3, 4] as const).map((n) => count(n, 'ind-brewery'))).toEqual([5, 5, 5]);
    expect(([2, 3, 4] as const).map((n) => count(n, 'ind-cotton-mfg'))).toEqual([0, 6, 8]);
    expect(([2, 3, 4] as const).map((n) => count(n, 'loc-uttoxeter'))).toEqual([0, 1, 2]);
    expect(([2, 3, 4] as const).map((n) => MERCHANT_TILES_BY_PLAYER_COUNT[n].filter((m) => m === 'blank').length)).toEqual([2, 3, 3]);
    expect(INDUSTRY_TILES.brewery.map((t) => t.vp)).toEqual([4, 5, 7, 10]);
    expect(LOCATION_BY_ID.stone.slots[1].allowed).toEqual(['manufacturer', 'coal']);
  });

  it('counts two points for a link to any merchant town, and lets it reach the coal market', () => {
    const state = createInitialState(people(2), 'x');
    built(state, 'e-warrington-stoke', 'p1');
    expect(estimateCurrentEraScoring(state).p1.linkVp).toBe(2);
    expect(isConnectedToAnyMerchant(state, 'stoke')).toBe(true);
  });

  it('reaches the farm with the one link between Kidderminster and Worcester', () => {
    const state = createInitialState(people(2), 'x');
    built(state, 'e-kidderminster-worcester', 'p1');
    expect([...getPlayerNetworkLocations(state, 'p1')].sort()).toEqual(['farm-worcester', 'kidderminster', 'worcester']);
    expect(getConnectedComponent(state, 'farm-worcester').get('worcester')).toBe(1);
  });

  it('keeps the joker for cities out of the farms, and fills the space for one building first', () => {
    const state = createInitialState(people(2), 'x');
    state.players[0].money = 99;
    state.ironMarket.cubes = 8;
    expect(checkBuildLegality(state, 'p1', joker, 'farm-cannock', 0, 'brewery').ok).toBe(false);
    const cannock: CardDef = { id: 'c1', kind: 'location', name: 'Cannock', locationId: 'cannock', minPlayers: 2 };
    expect(checkBuildLegality(state, 'p1', cannock, 'cannock', 0, 'coal').ok).toBe(false);
    expect(checkBuildLegality(state, 'p1', cannock, 'cannock', 1, 'coal').ok).toBe(true);
  });

  it('still counts links of matches saved before', () => {
    const state = createInitialState(people(2), 'x');
    built(state, 'e-kidderminster-farm-worcester', 'p1');
    expect(getPlayerNetworkLocations(state, 'p1').has('farm-worcester')).toBe(true);
    expect(() => applyAction(state, { type: 'pass', playerId: state.turnOrder[0], cardId: state.players.find((p) => p.id === state.turnOrder[0])!.hand[0].id })).not.toThrow();
  });
});
