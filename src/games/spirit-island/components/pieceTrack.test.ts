import { describe, expect, it } from 'vitest';
import { createGame } from '../engine/gameEngine';
import { trackPieces } from './pieceTrack';

const start = () => createGame({
  players: [{ name: 'Ann', spiritId: 'river', boardId: 'A' }, { name: 'Ben', spiritId: 'lightning', boardId: 'B' }],
  useBlightedIslandCard: true,
}, () => 0.33);

describe('pieces on the map keep their names', () => {
  it('names every piece once and changes nothing while nothing moves', () => {
    const state = start();
    const track = trackPieces(null, state);
    const ids = Object.values(track.groups).flat();
    expect(new Set(ids).size).toBe(ids.length);
    for (const land of Object.values(state.lands)) {
      expect(track.groups[`${land.id}/dahan`]?.length ?? 0).toBe(land.dahan);
      expect(track.groups[`${land.id}/blight`]?.length ?? 0).toBe(land.blight);
    }
    expect(trackPieces(track, structuredClone(state)).groups).toEqual(track.groups);
  });

  it('follows Dahan, Presence and Invaders into another land', () => {
    const before = start();
    const me = before.players[0].id;
    Object.assign(before.lands['A-5'], { dahan: 2, presence: { [me]: 1 } });
    before.lands['A-5'].invaders = [{ id: 'e1', type: 'explorer', damage: 0 }];
    Object.assign(before.lands['A-4'], { dahan: 0, presence: {} });
    before.lands['A-4'].invaders = [];
    const first = trackPieces(null, before);
    const after = structuredClone(before);
    after.lands['A-5'].dahan = 1;
    after.lands['A-4'].dahan = 1;
    after.lands['A-5'].presence = {};
    after.lands['A-4'].presence = { [me]: 1 };
    after.lands['A-4'].invaders.push(after.lands['A-5'].invaders.pop()!);
    const { groups, from } = trackPieces(first, after);
    expect(groups['A-4/dahan']).toEqual([first.groups['A-5/dahan'][1]]);
    expect(groups[`A-4/${me}`]).toEqual(first.groups[`A-5/${me}`]);
    expect(groups['A-4/explorer']).toEqual(['e1']);
    expect(from[groups['A-4/dahan'][0]]).toBe('A-5/dahan');
    expect(from.e1).toBe('A-5/explorer');
  });

  it('gives a new piece a new name, also when others are lost at the same time', () => {
    const before = start();
    Object.assign(before.lands['A-5'], { dahan: 3, blight: 0 });
    Object.assign(before.lands['A-4'], { dahan: 0, blight: 1 });
    const first = trackPieces(null, before);
    const after = structuredClone(before);
    after.lands['A-5'].dahan = 1;
    after.lands['A-4'].dahan = 1;
    after.lands['A-5'].blight = 1;
    const { groups, from } = trackPieces(first, after);
    expect(groups['A-5/dahan']).toEqual(first.groups['A-5/dahan'].slice(0, 1));
    expect(from[groups['A-4/dahan'][0]]).toBeUndefined();
    expect(from[groups['A-5/blight'][0]]).toBeUndefined();
    expect(groups['A-4/blight']).toEqual(first.groups['A-4/blight']);
  });

  it('prefers the neighbor when several pieces move at once', () => {
    const before = start();
    for (const land of Object.values(before.lands)) land.dahan = 0;
    before.lands['A-1'].dahan = 1;
    const far = before.lands['A-1'].adjacentLandIds;
    const [other] = Object.values(before.lands).filter(land => land.id !== 'A-1' && !far.includes(land.id) && !land.adjacentLandIds.some(id => far.includes(id)));
    other.dahan = 1;
    const first = trackPieces(null, before);
    const after = structuredClone(before);
    after.lands['A-1'].dahan = 0;
    after.lands[other.id].dahan = 0;
    after.lands[other.adjacentLandIds[0]].dahan = 1;
    after.lands[far[0]].dahan = 1;
    const { groups } = trackPieces(first, after);
    expect(groups[`${far[0]}/dahan`]).toEqual(first.groups['A-1/dahan']);
    expect(groups[`${other.adjacentLandIds[0]}/dahan`]).toEqual(first.groups[`${other.id}/dahan`]);
  });
});
