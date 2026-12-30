import { describe, expect, it } from 'vitest';
import { playComputerStep } from './ai';
import { placeTowards } from './CascadiaBoard';
import { coordKey, createCascadiaGame, getLegalTileCoords, getLegalTokenCoords } from './engine';
import type { AxialCoord } from './types';

const ARROWS = ['arrowleft', 'arrowright', 'arrowup', 'arrowdown'];

describe('choosing a place with the arrow keys', () => {
  it('starts with any arrow and reaches every space and every home, at every size of the land', () => {
    let state = createCascadiaGame([{ id: 'p0', name: 'Nora', color: '#f472b6', isAi: true, aiDifficulty: 'sharp' }], 7);
    while (state.phase === 'playing') {
      const { board, lastTileKey } = state.players[0];
      const places = state.turnStep === 'place-token' ? getLegalTokenCoords(board, state.draftedToken!) : getLegalTileCoords(board);
      const newest = board[lastTileKey ?? ''] ?? Object.values(board)[0];
      const reached = new Set<string>();
      const open: (AxialCoord | null)[] = [null];
      while (open.length) {
        const spot = open.pop()!;
        for (const arrow of ARROWS) {
          const at = placeTowards(arrow, places, spot, newest);
          if (!spot && places.length) expect(at).not.toBeNull();
          if (!at || reached.has(coordKey(at.q, at.r))) continue;
          reached.add(coordKey(at.q, at.r));
          open.push(at);
        }
      }
      expect(reached.size).toBe(places.length);
      state = playComputerStep(state);
    }
  });
});
