import { describe, expect, it } from 'vitest';
import { chooseEverdellAiAction } from './ai';
import { EVERDELL_CARDS, FOREST_LOCATIONS, SPECIAL_EVENTS } from './data';
import {
  applyEverdellAction,
  canPlayCard,
  citySpacesUsed,
  createEverdellGame,
  emptyBag,
  scoreEverdellGame,
} from './engine';
import type { EverdellSeatConfig } from './types';

describe('Everdell data & rules', () => {
  it('contains exact 128 base cards (48 unique), 11 forest locations & 16 special events', () => {
    expect(EVERDELL_CARDS).toHaveLength(48);
    expect(EVERDELL_CARDS.reduce((s, c) => s + c.count, 0)).toBe(128);
    expect(FOREST_LOCATIONS).toHaveLength(11);
    expect(SPECIAL_EVENTS).toHaveLength(16);
  });

  it('replays deterministically and enforces Occupied-Token free Critter play', () => {
    const seats: EverdellSeatConfig[] = [
      { id: 'p0', name: 'A', color: '#8b5a2b', clan: 'Hedgehogs', isAi: false, aiDifficulty: 'sharp' },
      { id: 'p1', name: 'B', color: '#ea580c', clan: 'Squirrels', isAi: false, aiDifficulty: 'casual' },
    ];
    const s1 = createEverdellGame(seats, 9001);
    const s2 = createEverdellGame(seats, 9001);
    expect(JSON.stringify(s1)).toBe(JSON.stringify(s2));
    expect(s1.forestIds).toHaveLength(3); // 2P deals 3 forest locations

    // Build a Farm, then play Gatherer for FREE via Occupied Token!
    s1.players[0].city.push({ uid: 'f1', defId: 'farm', occupied: false, resources: emptyBag(), vpTokens: 0, tuckedCount: 0, workers: [] });
    s1.players[0].hand = ['gatherer', 'wanderer', 'harvester'];
    s1.players[0].resources = emptyBag();
    const check = canPlayCard(s1, s1.players[0], 'hand', 0);
    expect(check.ok).toBe(true);
    expect(check.freeVia).toBe('Farm');
    const after = applyEverdellAction(s1, { type: 'play-card', source: 'hand', index: 0 });
    expect(after.players[0].city.find((c) => c.uid === 'f1')?.occupied).toBe(true);
    expect(after.players[0].city.some((c) => c.defId === 'gatherer')).toBe(true);

    // Wanderer takes 0 space; Harvester + Gatherer share 1 space!
    const city = after.players[0].city;
    city.push({ uid: 'h1', defId: 'harvester', occupied: false, resources: emptyBag(), vpTokens: 0, tuckedCount: 0, workers: [] });
    city.push({ uid: 'w1', defId: 'wanderer', occupied: false, resources: emptyBag(), vpTokens: 0, tuckedCount: 0, workers: [] });
    expect(citySpacesUsed(city)).toBe(2); // 1 (Farm) + 1 (Gatherer/Harvester shared) + 0 (Wanderer)
  });

  it('completes full 2–4P AI games across all 4 seasons with zero stalls', () => {
    for (const count of [2, 3, 4]) {
      const seats: EverdellSeatConfig[] = Array.from({ length: count }, (_, i) => ({
        id: `p${i}`,
        name: `Clan ${i}`,
        color: '#fff',
        clan: 'Hedgehogs',
        isAi: true,
        aiDifficulty: i % 2 === 0 ? 'sharp' : 'casual',
      }));
      let st = createEverdellGame(seats, 200 + count);
      let guard = 0;
      while (st.phase === 'playing' && guard++ < 1500) {
        st = applyEverdellAction(st, chooseEverdellAiAction(st));
      }
      expect(st.phase).toBe('finished');
      expect(st.players.every((p) => p.season === 'finished')).toBe(true);
      const scores = scoreEverdellGame(st);
      expect(scores).toHaveLength(count);
      expect(scores.every((s) => s.total >= 0 && Number.isFinite(s.total))).toBe(true);
    }
  });
});
