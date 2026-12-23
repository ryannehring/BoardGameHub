import { describe, expect, it } from 'vitest';
import { createCobGame, endPlayerTurn, useDieTakeTile, useDieTakeWorkers } from './cobEngine';
import { phoneViewAfter, seatStatus, tvPrompt } from './tvStatus';
import type { CobGameState } from './types';

const game = (): CobGameState =>
  createCobGame({ players: ['Ana', 'Ben', 'Cam'].map((name) => ({ name, estateId: 'estate_1' })), seed: 7 });

const useDie = (s: CobGameState, i: number) => {
  const p = s.players[0];
  return useDieTakeWorkers(s, p.id, p.dice[i].id);
};

describe('TV status', () => {
  it('says whose turn it is and which dice are left', () => {
    const s = game();
    const [a, b] = s.players[0].dice.map((d) => d.value);
    expect(tvPrompt(s)).toMatchObject({ title: "Ana's turn", text: `Dice to use: ${a} and ${b}.` });
    expect(tvPrompt(useDie(s, 0)).text).toBe(`One die left: ${b}.`);
    expect(s.players.map((p) => seatStatus(s, p))).toEqual(['Playing', 'Next', 'Waiting']);
    const next = endPlayerTurn(useDie(useDie(s, 0), 1), s.players[0].id);
    expect(tvPrompt(next).player?.name).toBe('Ben');
    expect(next.players.map((p) => seatStatus(next, p))).toEqual(['Done this round', 'Playing', 'Next']);
  });

  it('points at the player whose phone has the choice', () => {
    const s = game();
    s.pending = { type: 'ship_choose_depot', playerId: s.players[1].id, canTakeAdjacent: false };
    expect(tvPrompt(s).player?.name).toBe('Ben');
    expect(seatStatus(s, s.players[1])).toBe('Choosing');
    expect(seatStatus(s, s.players[0])).toBe('Waiting');
  });

  it('never depends on the face-down supplies, the dice to come or sold Goods', () => {
    const s = game();
    const secret = structuredClone(s);
    secret.goodsBag.reverse();
    secret.blackTileBag.reverse();
    Object.values(secret.tileBags).forEach((bag) => bag.reverse());
    secret.roundGoodsQueue = [];
    secret.seed = 1;
    secret.rng = 1;
    secret.players[1].soldGoodsByColor = { 4: 3 };
    expect(tvPrompt(secret).text).toBe(tvPrompt(s).text);
    expect(secret.players.map((p) => seatStatus(secret, p))).toEqual(s.players.map((p) => seatStatus(s, p)));
  });
});

describe('phone view in a TV room', () => {
  it('opens the Depots for a choice made there and closes them after the move', () => {
    const s = game();
    const [ana, ben] = s.players;
    const ship: CobGameState = {
      ...s, pending: { type: 'ship_choose_depot', playerId: ana.id, canTakeAdjacent: true },
    };
    expect(phoneViewAfter(s, ship, ana.id)).toBe('market');
    expect(phoneViewAfter(s, ship, ben.id)).toBeNull();
    const twin: CobGameState = {
      ...s, pending: { type: 'ship_choose_depot', playerId: ana.id, canTakeAdjacent: true, firstDepotChosen: 2 },
    };
    expect(phoneViewAfter(ship, twin, ana.id)).toBe('market');
    expect(phoneViewAfter(twin, { ...s, pending: null }, ana.id)).toBe('estate');
  });

  it('closes after taking a tile, and leaves other phones alone', () => {
    const s = game();
    const [ana, ben] = s.players;
    ana.workers = 9;
    const next = useDieTakeTile(s, ana.id, ana.dice[0].id, 1, s.depots[1].tiles[0].id);
    expect(phoneViewAfter(s, next, ana.id)).toBe('estate');
    expect(phoneViewAfter(s, next, ben.id)).toBeNull();
    expect(phoneViewAfter(next, structuredClone(next), ana.id)).toBeNull();
    expect(phoneViewAfter(null, next, ben.id)).toBe('estate');
  });
});
