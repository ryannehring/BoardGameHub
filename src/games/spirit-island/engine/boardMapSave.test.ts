import { describe, expect, it } from 'vitest';
import { createGame, restoreBoardMap } from './gameEngine';

describe('resuming games played on the old map', () => {
  it('restores the printed neighbors and unfinished choices while keeping the existing pieces and turn', () => {
    const state = createGame({
      players: [{ name: 'River', spiritId: 'river', boardId: 'A' }],
      useBlightedIslandCard: true,
    });
    delete state.boardMapVersion;
    state.turn = 5;
    state.lands['A-3'].adjacentLandIds = ['A-2', 'A-5', 'A-6'];
    state.lands['A-3'].invaders = [{ id: 'wounded-city', type: 'city', damage: 2 }];
    state.lands['A-3'].dahan = 4;
    for (const land of Object.values(state.lands)) land.presence = {};
    state.lands['A-3'].presence.p_1 = 1;
    state.pending = { type: 'blight_cascade', sourceLandId: 'A-3', validLandIds: ['A-6'], remainingQueue: [] };
    state.pendingQueue = [{
      type: 'place_presence', playerId: 'p_1', selectedTrack: 'energy', range: 1,
      terrainFilter: ['sands'], validLandIds: ['A-7'],
    }];
    const before = structuredClone(state);
    const restored = restoreBoardMap(state);
    expect([...restored.lands['A-3'].adjacentLandIds].sort()).toEqual(['A-2', 'A-4']);
    expect(restored.pending).toMatchObject({ validLandIds: expect.arrayContaining(['A-2','A-4']) });
    expect(restored.pending).not.toMatchObject({ validLandIds: expect.arrayContaining(['A-6']) });
    expect(restored.pendingQueue[0]).toMatchObject({ validLandIds: ['A-4'] });
    expect(restored.lands['A-3']).toMatchObject({ invaders: before.lands['A-3'].invaders, dahan: 4, presence: { p_1: 1 } });
    expect(restored.turn).toBe(5);
    expect(state).toEqual(before);
    expect(restoreBoardMap(restored)).toBe(restored);
  });
});
