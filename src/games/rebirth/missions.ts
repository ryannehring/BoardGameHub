import { mapById } from './maps';
import type {
  HexDef,
  IrelandMissionDef,
  MapId,
  RebirthState,
  ScotlandMissionDef,
  SettlementSize,
  TileKind,
} from './types';

export const SCOTLAND_MISSIONS: ScotlandMissionDef[] = [
  { id: 'sc-cath-bonus', title: 'Cathedral Bonus', points: 3, description: 'Nothing to do for it: 3 points for you.', copies: 7 },
  { id: 'sc-glasgow-cath', title: 'Glasgow Cathedral', points: 5, description: 'Have the most tiles next to Glasgow Cathedral.', copies: 1 },
  { id: 'sc-edinburgh-castle', title: 'Edinburgh Castle', points: 5, description: 'Have the most tiles next to Edinburgh Castle.', copies: 1 },
  { id: 'sc-aberdeen-castle', title: 'Aberdeen Castle', points: 5, description: 'Have the most tiles next to Aberdeen Castle.', copies: 1 },
  { id: 'sc-perth-cath', title: 'Perth Cathedral', points: 5, description: 'Have the most tiles next to Perth Cathedral.', copies: 1 },
  { id: 'sc-eilean-donan', title: 'Eilean Donan Castle', points: 5, description: 'Have the most tiles next to Eilean Donan Castle.', copies: 1 },
  { id: 'sc-edinburgh-cath', title: 'Edinburgh Cathedral', points: 5, description: 'Have the most tiles next to Edinburgh Cathedral.', copies: 1 },
  { id: 'sc-most-ports', title: 'Most Ports', points: 5, description: 'Have the most tiles on ports, the spaces with +1.', copies: 1 },
  { id: 'sc-english-border', title: 'The English Border', points: 5, description: 'Have the most tiles on the spaces along the border to England.', copies: 1 },
  { id: 'sc-most-castles', title: 'Most Castles', points: 5, description: 'Hold the most castles.', copies: 1 },
  { id: 'sc-blair-castle', title: 'Blair Castle', points: 5, description: 'Have the most tiles next to Blair Castle.', copies: 1 },
  { id: 'sc-dumfries-cath', title: 'Dumfries Cathedral', points: 5, description: 'Have the most tiles next to Dumfries Cathedral.', copies: 1 },
  { id: 'sc-invergarry-castle', title: 'Invergarry Castle', points: 5, description: 'Have the most tiles next to Invergarry Castle.', copies: 1 },
  { id: 'sc-longest-coast', title: 'Longest Coastline', points: 5, description: 'Have the longest row of connected tiles along the coast.', copies: 1 },
  { id: 'sc-medium-presence', title: 'Medium Settlements Presence', points: 5, description: 'Have a tile in the most settlements with two spaces.', copies: 1 },
  { id: 'sc-most-energy', title: 'Most Energy Farms', points: 5, description: 'Have the most groups of 3 or more connected Energy tiles.', copies: 1 },
  { id: 'sc-inveraray-castle', title: 'Inveraray Castle', points: 5, description: 'Have the most tiles next to Inveraray Castle.', copies: 1 },
  { id: 'sc-most-food', title: 'Most Food Farms', points: 5, description: 'Have the most groups of 3 or more connected Food tiles.', copies: 1 },
  { id: 'sc-inverness-cath', title: 'Inverness Cathedral', points: 5, description: 'Have the most tiles next to Inverness Cathedral.', copies: 1 },
  { id: 'sc-small-own', title: 'Small Settlements Ownership', points: 5, description: 'Have the most tiles on single house spaces.', copies: 1 },
  { id: 'sc-largest-energy', title: 'Largest Energy Farm', points: 5, description: 'Have the largest group of connected Energy tiles.', copies: 1 },
  { id: 'sc-large-presence', title: 'Large Settlements Presence', points: 5, description: 'Have a tile in the most settlements with three spaces.', copies: 1 },
  { id: 'sc-most-caths', title: 'Most Cathedrals', points: 5, description: 'Have been at the most cathedrals.', copies: 1 },
  { id: 'sc-oban-cath', title: 'Oban Cathedral', points: 5, description: 'Have the most tiles next to Oban Cathedral.', copies: 1 },
  { id: 'sc-largest-food', title: 'Largest Food Farm', points: 5, description: 'Have the largest group of connected Food tiles.', copies: 1 },
  { id: 'sc-medium-own', title: 'Medium Settlements Ownership', points: 5, description: 'Have the most settlements with two spaces all to yourself.', copies: 1 },
];

export const IRELAND_MISSIONS: IrelandMissionDef[] = [
  { id: 'ir-2-energy3', title: '2 groups of Energy', firstPoints: 8, laterPoints: 5, description: 'Have 2 groups of 3 or more connected Energy tiles.' },
  { id: 'ir-2-food3', title: '2 groups of Food', firstPoints: 8, laterPoints: 5, description: 'Have 2 groups of 3 or more connected Food tiles.' },
  { id: 'ir-3-small', title: '3 single houses', firstPoints: 6, laterPoints: 4, description: 'Have tiles on 3 single house spaces.' },
  { id: 'ir-2-med-full', title: '2 medium settlements to yourself', firstPoints: 8, laterPoints: 5, description: 'Have 2 settlements with two spaces all to yourself.' },
  { id: 'ir-4-coast', title: '4 along the coast', firstPoints: 8, laterPoints: 5, description: 'Have 4 connected tiles along the coast.' },
  { id: 'ir-4-adj-castle', title: '4 around a castle', firstPoints: 8, laterPoints: 5, description: 'Have 4 tiles next to the same castle.' },
  { id: 'ir-3-large-pres', title: 'In 3 large settlements', firstPoints: 8, laterPoints: 5, description: 'Have a tile in 3 settlements with three or more spaces.' },
  { id: 'ir-3-offshore', title: '3 offshore farms', firstPoints: 8, laterPoints: 5, description: 'Have tiles on 3 offshore farms, the spaces with +1.' },
  { id: 'ir-4-adj-tower', title: '4 around a round tower', firstPoints: 8, laterPoints: 5, description: 'Have 4 tiles next to the same round tower.' },
  { id: 'ir-link-4-towers', title: 'Link 4 round towers', firstPoints: 12, laterPoints: 8, description: 'Connect 4 round towers with your tiles.' },
  { id: 'ir-link-4-castles', title: 'Link 4 castles', firstPoints: 12, laterPoints: 8, description: 'Connect 4 castles with your tiles.' },
  { id: 'ir-4-med-pres', title: 'In 4 medium settlements', firstPoints: 8, laterPoints: 5, description: 'Have a tile in 4 settlements with two spaces.' },
];

export function scotlandMissionById(id: string): ScotlandMissionDef {
  return SCOTLAND_MISSIONS.find((m) => m.id === id) ?? SCOTLAND_MISSIONS[0]!;
}

export function irelandMissionById(id: string): IrelandMissionDef {
  return IRELAND_MISSIONS.find((m) => m.id === id) ?? IRELAND_MISSIONS[0]!;
}

/* ==================== GRAPH METRICS FOR MISSIONS ==================== */

export function farmClustersOf(state: RebirthState, seat: number, kind: 'energy' | 'food'): number[] {
  const map = mapById(state.mapId);
  const owned = new Set<string>();
  for (const [hid, pt] of Object.entries(state.board)) {
    if (pt.owner === seat && pt.kind === kind) owned.add(hid);
  }
  const visited = new Set<string>();
  const sizes: number[] = [];
  for (const start of owned) {
    if (visited.has(start)) continue;
    let sz = 0;
    const q = [start];
    visited.add(start);
    while (q.length > 0) {
      const cur = q.shift()!;
      sz += 1;
      for (const n of map.neighbors[cur] ?? []) {
        if (owned.has(n) && !visited.has(n)) {
          visited.add(n);
          q.push(n);
        }
      }
    }
    sizes.push(sz);
  }
  return sizes;
}

export function largestContiguousOwned(
  state: RebirthState,
  seat: number,
  filterFn: (hexId: string) => boolean
): number {
  const map = mapById(state.mapId);
  const owned = new Set<string>();
  for (const [hid, pt] of Object.entries(state.board)) {
    if (pt.owner === seat && filterFn(hid)) owned.add(hid);
  }
  const visited = new Set<string>();
  let best = 0;
  for (const start of owned) {
    if (visited.has(start)) continue;
    let sz = 0;
    const q = [start];
    visited.add(start);
    while (q.length > 0) {
      const cur = q.shift()!;
      sz += 1;
      for (const n of map.neighbors[cur] ?? []) {
        if (owned.has(n) && !visited.has(n)) {
          visited.add(n);
          q.push(n);
        }
      }
    }
    if (sz > best) best = sz;
  }
  return best;
}

/** Max distinct target landmarks (castles or towers) touched by a single contiguous component of a player's tiles */
function maxLinkedLandmarks(state: RebirthState, seat: number, targetTerrain: 'castle' | 'tower'): number {
  const map = mapById(state.mapId);
  const hexById = new Map(map.hexes.map((h) => [h.id, h]));
  const owned = new Set<string>();
  for (const [hid, pt] of Object.entries(state.board)) {
    if (pt.owner === seat) owned.add(hid);
  }
  const visited = new Set<string>();
  let best = 0;
  for (const start of owned) {
    if (visited.has(start)) continue;
    const landmarks = new Set<string>();
    const q = [start];
    visited.add(start);
    while (q.length > 0) {
      const cur = q.shift()!;
      for (const n of map.neighbors[cur] ?? []) {
        const nh = hexById.get(n);
        if (nh?.terrain === targetTerrain) landmarks.add(n);
        if (owned.has(n) && !visited.has(n)) {
          visited.add(n);
          q.push(n);
        }
      }
    }
    if (landmarks.size > best) best = landmarks.size;
  }
  return best;
}

function adjacentCountToLandmark(state: RebirthState, seat: number, landmarkName: string): number {
  const map = mapById(state.mapId);
  const target = map.hexes.find((h) => h.name === landmarkName);
  if (!target) return 0;
  let count = 0;
  for (const n of map.neighbors[target.id] ?? []) {
    if (state.board[n]?.owner === seat) count += 1;
  }
  return count;
}

const LANDMARK_MISSION_NAMES: Record<string, string> = {
  'sc-glasgow-cath': 'Glasgow Cathedral',
  'sc-edinburgh-castle': 'Edinburgh Castle',
  'sc-aberdeen-castle': 'Aberdeen Castle',
  'sc-perth-cath': 'Perth Cathedral',
  'sc-eilean-donan': 'Eilean Donan Castle',
  'sc-edinburgh-cath': 'Edinburgh Cathedral',
  'sc-blair-castle': 'Blair Castle',
  'sc-dumfries-cath': 'Dumfries Cathedral',
  'sc-invergarry-castle': 'Invergarry Castle',
  'sc-inveraray-castle': 'Inveraray Castle',
  'sc-inverness-cath': 'Inverness Cathedral',
  'sc-oban-cath': 'Oban Cathedral',
};

function scotlandMetric(state: RebirthState, seat: number, missionId: string): number {
  const map = mapById(state.mapId);
  const hexById = new Map(map.hexes.map((h) => [h.id, h]));

  if (LANDMARK_MISSION_NAMES[missionId]) {
    return adjacentCountToLandmark(state, seat, LANDMARK_MISSION_NAMES[missionId]!);
  }
  switch (missionId) {
    case 'sc-most-ports':
      return map.hexes.filter((h) => h.port && state.board[h.id]?.owner === seat).length;
    case 'sc-english-border':
      return map.hexes.filter((h) => h.englishBorder && state.board[h.id]?.owner === seat).length;
    case 'sc-most-castles':
      return Object.values(state.castleOwners).filter((o) => o === seat).length;
    case 'sc-most-caths':
      return state.players[seat]?.visitedCathedrals.length ?? 0;
    case 'sc-longest-coast':
      return largestContiguousOwned(state, seat, (hid) => Boolean(hexById.get(hid)?.coastline));
    case 'sc-most-energy':
      return farmClustersOf(state, seat, 'energy').filter((sz) => sz >= 3).length;
    case 'sc-most-food':
      return farmClustersOf(state, seat, 'food').filter((sz) => sz >= 3).length;
    case 'sc-largest-energy':
      return Math.max(0, ...farmClustersOf(state, seat, 'energy'));
    case 'sc-largest-food':
      return Math.max(0, ...farmClustersOf(state, seat, 'food'));
    case 'sc-small-own':
      return map.settlements.filter(
        (s) => s.size === 'small' && s.hexIds.every((id) => state.board[id]?.owner === seat)
      ).length;
    case 'sc-medium-own':
      return map.settlements.filter(
        (s) => s.size === 'medium' && s.hexIds.every((id) => state.board[id]?.owner === seat)
      ).length;
    case 'sc-medium-presence':
      return map.settlements.filter(
        (s) => s.size === 'medium' && s.hexIds.some((id) => state.board[id]?.owner === seat)
      ).length;
    case 'sc-large-presence':
      return map.settlements.filter(
        (s) => s.size === 'large' && s.hexIds.some((id) => state.board[id]?.owner === seat)
      ).length;
    default:
      return 0;
  }
}

/** How far everybody is with a mission of Scotland, by seat. Null if there is nothing to do for it. */
export const missionStanding = (state: RebirthState, missionId: string): number[] | null =>
  missionId === 'sc-cath-bonus' ? null : state.players.map((_, seat) => scotlandMetric(state, seat, missionId));

export function evaluateScotlandMission(state: RebirthState, seat: number, missionId: string): boolean {
  const standing = missionStanding(state, missionId);
  // "Ties also satisfy this condition" is printed on every card.
  return !standing || (standing[seat]! > 0 && standing[seat] === Math.max(...standing));
}

/** How far a player is with a mission of Ireland. */
export function irelandProgress(state: RebirthState, seat: number, missionId: string): { have: number; need: number } {
  const map = mapById(state.mapId);
  const mine = (id: string) => state.board[id]?.owner === seat;
  const settlements = (sizes: readonly string[], all: boolean) =>
    map.settlements.filter((s) => sizes.includes(s.size) && (all ? s.hexIds.every(mine) : s.hexIds.some(mine))).length;
  const around = (terrain: 'castle' | 'tower') =>
    Math.max(...map.hexes.filter((h) => h.terrain === terrain).map((h) => map.neighbors[h.id]!.filter(mine).length));

  switch (missionId) {
    case 'ir-2-energy3':
      return { have: farmClustersOf(state, seat, 'energy').filter((size) => size >= 3).length, need: 2 };
    case 'ir-2-food3':
      return { have: farmClustersOf(state, seat, 'food').filter((size) => size >= 3).length, need: 2 };
    case 'ir-3-small':
      return { have: settlements(['small'], true), need: 3 };
    case 'ir-2-med-full':
      return { have: settlements(['medium'], true), need: 2 };
    case 'ir-4-coast': {
      const coast = new Set(map.hexes.filter((h) => h.coastline).map((h) => h.id));
      return { have: largestContiguousOwned(state, seat, (id) => coast.has(id)), need: 4 };
    }
    case 'ir-4-adj-castle':
      return { have: around('castle'), need: 4 };
    case 'ir-4-adj-tower':
      return { have: around('tower'), need: 4 };
    case 'ir-3-large-pres':
      return { have: settlements(['large', 'sprawling'], false), need: 3 };
    case 'ir-4-med-pres':
      return { have: settlements(['medium'], false), need: 4 };
    case 'ir-3-offshore':
      return { have: map.hexes.filter((h) => h.port && mine(h.id)).length, need: 3 };
    case 'ir-link-4-towers':
      return { have: maxLinkedLandmarks(state, seat, 'tower'), need: 4 };
    case 'ir-link-4-castles':
      return { have: maxLinkedLandmarks(state, seat, 'castle'), need: 4 };
    default:
      return { have: 0, need: 1 };
  }
}

export function evaluateIrelandMission(state: RebirthState, seat: number, missionId: string): boolean {
  const { have, need } = irelandProgress(state, seat, missionId);
  return have >= need;
}

/** The spaces a mission is about, to show them on the map. Empty if it can be done anywhere. */
export function missionSpots(mapId: MapId, missionId: string): string[] {
  const map = mapById(mapId);
  const hexes = (fits: (hex: HexDef) => unknown) => map.hexes.filter(fits).map((h) => h.id);
  const settlements = (...sizes: SettlementSize[]) => map.settlements.filter((s) => sizes.includes(s.size)).flatMap((s) => s.hexIds);
  const landmark = LANDMARK_MISSION_NAMES[missionId];
  if (landmark) return hexes((h) => h.name === landmark);
  switch (missionId) {
    case 'sc-most-ports':
    case 'ir-3-offshore':
      return hexes((h) => h.port);
    case 'sc-english-border':
      return hexes((h) => h.englishBorder);
    case 'sc-longest-coast':
    case 'ir-4-coast':
      return hexes((h) => h.coastline && ['energy', 'food', 'blank', 'settlement'].includes(h.terrain));
    case 'sc-most-castles':
    case 'ir-4-adj-castle':
    case 'ir-link-4-castles':
      return hexes((h) => h.terrain === 'castle');
    case 'sc-most-caths':
      return hexes((h) => h.terrain === 'cathedral');
    case 'ir-4-adj-tower':
    case 'ir-link-4-towers':
      return hexes((h) => h.terrain === 'tower');
    case 'sc-small-own':
    case 'ir-3-small':
      return settlements('small');
    case 'sc-medium-own':
    case 'sc-medium-presence':
    case 'ir-2-med-full':
    case 'ir-4-med-pres':
      return settlements('medium');
    case 'sc-large-presence':
    case 'ir-3-large-pres':
      return settlements('large', 'sprawling');
    default:
      return [];
  }
}

export function tileInfluence(kind: TileKind | 'blocked'): number {
  if (kind === 's1') return 1;
  if (kind === 's2') return 2;
  if (kind === 's3') return 3;
  if (kind === 's4') return 4;
  return 0;
}

export function isSettlementTile(kind: TileKind | 'blocked'): boolean {
  return kind === 's1' || kind === 's2' || kind === 's3' || kind === 's4';
}

export function tileLabel(kind: TileKind): string {
  if (kind === 'energy') return 'Energy tile';
  if (kind === 'food') return 'Food tile';
  const houses = tileInfluence(kind);
  return `Tile with ${houses} house${houses === 1 ? '' : 's'}`;
}
