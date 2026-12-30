import type { GameState, LandState } from '../engine/types';

/**
 * Which piece on the map is which, so that the one that moved can travel to its new land. The engine names every
 * Invader but only counts Dahan, Blight and Presence. When as many of them are gone in one place as are new in
 * another, they have moved.
 */
export interface PieceTrack {
  /** The pieces of each group, such as "A-1/dahan", the newest last. */
  groups: Record<string, string[]>;
  /** The group in which a piece was one step ago. A new piece has none. */
  from: Record<string, string>;
  made: number;
}

export function trackPieces(last: PieceTrack | null, state: GameState): PieceTrack {
  const lands = Object.values(state.lands);
  const track: PieceTrack = { groups: {}, from: {}, made: last?.made ?? 0 };
  const { groups, from } = track;
  for (const [group, ids] of Object.entries(last?.groups ?? {})) for (const id of ids) from[id] = group;
  for (const land of lands) for (const unit of land.invaders) (groups[`${land.id}/${unit.type}`] ??= []).push(unit.id);

  const counted: [string, (land: LandState) => number][] = [
    ['dahan', land => land.dahan],
    ['blight', land => land.blight],
    ...state.players.map(({ id }): [string, (land: LandState) => number] => [id, land => land.presence[id] ?? 0]),
  ];
  for (const [kind, count] of counted) {
    const gone: string[] = [];
    const missing: LandState[] = [];
    for (const land of lands) {
      const group = `${land.id}/${kind}`;
      const had = last?.groups[group] ?? [];
      const has = count(land);
      if (has) groups[group] = had.slice(0, has);
      gone.push(...had.slice(has));
      for (let n = had.length; n < has; n++) missing.push(land);
    }
    const moved = gone.length === missing.length;
    for (const land of missing) {
      const near = gone.findIndex(id => land.adjacentLandIds.includes(from[id].split('/')[0]));
      groups[`${land.id}/${kind}`].push(moved ? gone.splice(Math.max(0, near), 1)[0] : `${kind}-${++track.made}`);
    }
  }
  return track;
}
