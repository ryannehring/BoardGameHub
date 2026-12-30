import { describe, expect, it } from 'vitest';
import { createCobGame, endPlayerTurn, useDieTakeWorkers } from './cobEngine';
import { pointsOf, seatStatus, tvPrompt } from './tvStatus';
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
    expect(next.players.map((p) => seatStatus(next, p))).toEqual(['Done', 'Playing', 'Next']);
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

describe('the end', () => {
  it('names nobody before the points are counted', () => {
    const s = game();
    const [ana, ben] = s.players;
    s.gameOver = true;
    s.winnerIds = [ben.id];
    const score = { color: '', inGameVp: 0, silverVp: 0, workerVp: 0, unsoldGoodsVp: 0, knowledgeVp: 0, knowledgeDetails: [], emptyEstateHexes: 0 };
    s.finalScores = [{ ...score, playerId: ben.id, name: 'Ben', totalVp: 88 }, { ...score, playerId: ana.id, name: 'Ana', totalVp: 70 }];
    expect(tvPrompt(s, false).text).toBe('The points are counted now.');
    expect(seatStatus(s, ben, false)).toBe('');
    expect(pointsOf(s, ben, false)).toBe(0);
    expect(tvPrompt(s, true).text).toBe('Ben wins with 88 points!');
    expect(seatStatus(s, ben, true)).toBe('Winner');
    expect(pointsOf(s, ben, true)).toBe(88);
  });
});
