import { describe, expect, it } from 'vitest';
import { createGame } from '../engine/gameEngine';
import { collectMapChanges } from './mapChanges';

const start = () => createGame({
  players: [{ name: 'River', spiritId: 'river', boardId: 'A' }],
  useBlightedIslandCard: true,
}, () => 0.33);

describe('Spirit Island map feedback', () => {
  it('keeps a newly opened board, selection and identical room snapshots quiet', () => {
    const state = start();
    const snapshot = structuredClone(state);
    snapshot.selectedLandId = 'A-1';
    snapshot.players[0].energy += 2;
    expect(collectMapChanges(null, state)).toEqual({ lands: [], moves: [] });
    expect(collectMapChanges(state, snapshot)).toEqual({ lands: [], moves: [] });
  });

  it('describes simultaneous land effects and damage to surviving pieces', () => {
    const before = start();
    const previous = before.lands['A-1'];
    previous.invaders = [{ id: 'test-town', type: 'town', damage: 0 }];
    previous.dahan = 2;
    const after = structuredClone(before);
    const next = after.lands['A-1'];
    next.presence.p_1 = 1;
    next.dahan = 1;
    next.dahanDamage = 1;
    next.invaders[0].damage++;
    next.blight++;
    next.defend += 3;
    const { lands, moves } = collectMapChanges(before, after);
    expect(moves).toEqual([]);
    expect(lands.map(land => land.id)).toEqual(['A-1']);
    expect(lands[0].changes.map(change => change.label)).toEqual(expect.arrayContaining(
      ['+1 Presence', '−1 Dahan', '1 Dahan damage', '1 Invader damage', '+1 Blight', '+3 Defend'],
    ));
  });

  it('connects a moved invader by ID and keeps a simultaneous new explorer as an arrival', () => {
    const before = start();
    before.lands['A-1'].invaders = [{ id: 'travel', type: 'explorer', damage: 0 }];
    before.lands['A-2'].invaders = [];
    const after = structuredClone(before);
    after.lands['A-2'].invaders.push(after.lands['A-1'].invaders.pop()!);
    after.lands['A-1'].invaders.push({ id: 'arrives', type: 'explorer', damage: 0 });
    const { lands, moves } = collectMapChanges(before, after);
    expect(moves).toEqual([{ from: 'A-1', to: 'A-2', pieces: ['Explorer'] }]);
    expect(lands.find(l => l.id === 'A-1')?.changes.map(c => c.label)).toContain('+1 Explorer');
    expect(lands.find(l => l.id === 'A-2')?.changes.map(c => c.label)).toContain('Explorer moved in');
  });

  it('recognizes Dahan in a directed push and avoids guessing moves during unrelated effects', () => {
    const before = start();
    before.lands['A-1'].dahan = 1;
    before.pending = { type: 'push_tokens', playerId: 'p_1', sourceLandId: 'A-1', allowedTypes: ['dahan'], maxCount: 1, movedCount: 0, title: 'Push Dahan' };
    const after = structuredClone(before);
    after.pending = null;
    after.lands['A-1'].dahan--;
    after.lands['A-2'].dahan++;
    expect(collectMapChanges(before, after).moves).toEqual([{ from: 'A-1', to: 'A-2', pieces: ['Dahan'] }]);
    before.pending = null;
    expect(collectMapChanges(before, after).moves).toEqual([]);
  });

  it('does not turn an end-of-turn wound reset into damage on the board', () => {
    const before = start();
    before.lands['A-1'].invaders = [{ id: 'city', type: 'city', damage: 2 }];
    before.lands['A-1'].dahanDamage = 1;
    const after = structuredClone(before);
    after.lands['A-1'].invaders[0].damage = 0;
    after.lands['A-1'].dahanDamage = 0;
    after.turn++;
    expect(collectMapChanges(before, after)).toEqual({ lands: [], moves: [] });
  });

  it('shows a fully defended Ravage even when every piece stays in place', () => {
    const before = start();
    before.phase = 'invader_phase';
    before.invaderSubPhase = 'ravage';
    before.ravageCard = { id: 'r', stage: 1, terrain: 'mountain', label: 'Mountain' };
    before.lands['A-1'].invaders = [{ id: 't', type: 'town', damage: 0 }];
    before.lands['A-1'].defend = 2;
    const after = structuredClone(before);
    after.invaderSubPhase = 'build';
    expect(collectMapChanges(before, after).lands.find(land => land.id === 'A-1')?.changes)
      .toContainEqual({ tone: 'defend', label: 'Ravage defended' });
  });

  it('shows the Wilds and Disease counts when a power adds tokens to a legacy land', () => {
    const before = start();
    const after = structuredClone(before);
    after.lands['A-1'].wilds = 1;
    after.lands['A-1'].disease = 2;
    expect(collectMapChanges(before, after).lands[0]?.changes.map(change => change.label))
      .toEqual(expect.arrayContaining(['+1 Wilds', '+2 Disease']));
  });

  it('calls out an actual skipped Build when its Disease is consumed', () => {
    const before = start();
    before.phase = 'invader_phase';
    before.invaderSubPhase = 'build';
    before.buildCard = { id: 'mountain', stage: 1, terrain: 'mountain', label: 'Mountain' };
    before.lands['A-1'].invaders.push({ id: 'test-explorer', type: 'explorer', damage: 0 });
    before.lands['A-1'].disease = 1;
    const after = structuredClone(before);
    after.lands['A-1'].disease = 0;
    after.invaderSubPhase = 'explore';
    expect(collectMapChanges(before, after).lands[0]?.changes.map(change => change.label))
      .toEqual(expect.arrayContaining(['Build prevented', '−1 Disease']));
    before.buildCard.terrain = 'wetlands';
    expect(collectMapChanges(before, after).lands[0]?.changes.map(change => change.label))
      .toEqual(['−1 Disease']);
  });
});

