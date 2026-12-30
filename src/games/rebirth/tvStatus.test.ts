import { describe, expect, it } from 'vitest';
import { applyAction, createGame, legalHexesForTile } from './engine';
import { IRELAND_MISSIONS, SCOTLAND_MISSIONS, tileLabel } from './missions';
import { publicLogLine } from './story';
import { lastMove, seatStatus, tvPrompt } from './tvStatus';
import type { MapId } from './types';

const newGame = (mapId: MapId) =>
  createGame({
    mapId,
    seed: 11,
    players: [
      { name: 'Ana', clan: 'orange', ai: false },
      { name: 'Ben', clan: 'blue', ai: false },
    ],
  });

describe('Rebirth TV status', () => {
  it('says whose turn it is and moves on after a tile', () => {
    const game = newGame('scotland');
    const [first, second] = game.activePlayer === 0 ? ['Ana', 'Ben'] : ['Ben', 'Ana'];
    expect(tvPrompt(game).title).toBe(`${first} is placing a tile`);
    expect(lastMove(game)).toBeNull();
    const kind = game.players[game.activePlayer]!.hand[0]!;
    const next = applyAction(game, { type: 'place-tile', hexId: legalHexesForTile(game, kind)[0]! });
    expect(tvPrompt(next).player?.name).toBe(second);
    expect(next.players.map((p) => seatStatus(next, p)).sort()).toEqual(['Placing a tile', 'Waiting']);
    expect(lastMove(next)).toMatchObject({ kind, title: tileLabel(kind), player: { name: first } });
  });

  it('never names a tile in hand, a set-aside tile or a secret mission', () => {
    for (const mapId of ['scotland', 'ireland'] as const) {
      const base = newGame(mapId);
      const missions = mapId === 'scotland' ? SCOTLAND_MISSIONS : IRELAND_MISSIONS;
      base.players.forEach((p, i) => {
        p.hand = ['energy', 'food', 's4'];
        p.privateMissions = [missions[i]!.id];
      });
      for (const phase of ['place', 'place-bonus-tile', 'pick-double-mission'] as const) {
        const game = { ...base, phase, bonusTileInHand: 's3' as const };
        const shown = JSON.stringify([
          tvPrompt(game).title, tvPrompt(game).text, lastMove(game), game.players.map((p) => seatStatus(game, p)),
        ]);
        for (const kind of ['energy', 'food', 's1', 's2', 's3', 's4'] as const) expect(shown).not.toContain(tileLabel(kind));
        for (const mission of missions) expect(shown).not.toContain(mission.title);
      }
    }
    expect(publicLogLine('Ana triggered Place-2nd-Tile Tower! Drew Energy Farm from Clan Board.')).not.toContain('Energy');
  });

  it('leaves the winner to the final count', () => {
    const game = { ...newGame('scotland'), phase: 'game-over' as const, winners: [0] };
    expect(JSON.stringify([tvPrompt(game), game.players.map((p) => seatStatus(game, p))])).not.toMatch(/Ana|win/i);
  });
});
