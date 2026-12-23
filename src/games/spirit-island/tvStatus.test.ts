import { describe, expect, it } from 'vitest';
import { togglePlayerReady } from './engine/gameEngine';
import { testGame } from './engine/testPlay';
import type { GameState } from './engine/types';
import { seatStatus, tvPrompt } from './tvStatus';

const twoSpirits = (): GameState => {
  const game = testGame(['lightning', 'river']);
  game.players[0].name = 'Ana';
  game.players[1].name = 'Ben';
  return { ...game, phase: 'spirit_phase', pending: null };
};

describe('TV status', () => {
  it('names everyone who is still planning', () => {
    const game = twoSpirits();
    game.players.forEach(player => { player.growthDone = true; player.readyForNextPhase = false; });
    expect(tvPrompt(game).text).toBe('Waiting for Ana, Ben.');
    const next = togglePlayerReady(game, game.players[0].id);
    expect(tvPrompt(next).text).toBe('Waiting for Ben.');
    expect(seatStatus(next, next.players[0]).tone).toBe('ready');
    expect(seatStatus(next, next.players[1])).toEqual({ text: 'Playing cards', tone: 'busy' });
  });

  it('points at the player whose phone has the choice', () => {
    const game = twoSpirits();
    const [ana, ben] = game.players;
    game.pending = { type: 'place_presence', playerId: ben.id, range: 1, selectedTrack: 'energy', validLandIds: ['A-1'] };
    expect(tvPrompt(game).player?.id).toBe(ben.id);
    expect(seatStatus(game, ben).tone).toBe('busy');
    expect(seatStatus(game, ana).text).toBe('Waiting');
  });

  it('lets anyone answer a choice that belongs to the whole table', () => {
    const game = twoSpirits();
    game.pending = { type: 'blight_cascade', sourceLandId: 'A-1', validLandIds: ['A-2'], remainingQueue: [] };
    expect(tvPrompt(game).player).toBeNull();
    expect(game.players.map(player => seatStatus(game, player).text)).toEqual(['Group choice', 'Group choice']);
  });
});
