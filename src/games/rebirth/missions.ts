import { mapById } from './maps';
import type {
  IrelandMissionDef,
  RebirthState,
  ScotlandMissionDef,
  TileKind,
} from './types';

export const SCOTLAND_MISSIONS: ScotlandMissionDef[] = [
  { id: 'sc-cath-bonus', title: 'Cathedral Bonus', points: 3, description: '3 bonus points.', copies: 7 },
  { id: 'sc-glasgow-cath', title: 'Glasgow Cathedral', points: 5, description: 'Occupy the most spaces adjacent to Glasgow Cathedral.', copies: 1 },
  { id: 'sc-edinburgh-castle', title: 'Edinburgh Castle', points: 5, description: 'Occupy the most spaces adjacent to Edinburgh Castle.', copies: 1 },
  { id: 'sc-aberdeen-castle', title: 'Aberdeen Castle', points: 5, description: 'Occupy the most spaces adjacent to Aberdeen Castle.', copies: 1 },
  { id: 'sc-perth-cath', title: 'Perth Cathedral', points: 5, description: 'Occupy the most spaces adjacent to Perth Cathedral.', copies: 1 },
  { id: 'sc-eilean-donan', title: 'Eilean Donan Castle', points: 5, description: 'Occupy the most spaces adjacent to Eilean Donan Castle.', copies: 1 },
  { id: 'sc-edinburgh-cath', title: 'Edinburgh Cathedral', points: 5, description: 'Occupy the most spaces adjacent to Edinburgh Cathedral.', copies: 1 },
  { id: 'sc-most-ports', title: 'Most Ports', points: 5, description: 'Occupy the most Port spaces.', copies: 1 },
  { id: 'sc-english-border', title: 'The English Border', points: 5, description: 'Occupy the most English Border spaces.', copies: 1 },
  { id: 'sc-most-castles', title: 'Most Castles', points: 5, description: 'Control the most Castles on the board.', copies: 1 },
  { id: 'sc-blair-castle', title: 'Blair Castle', points: 5, description: 'Occupy the most spaces adjacent to Blair Castle.', copies: 1 },
  { id: 'sc-dumfries-cath', title: 'Dumfries Cathedral', points: 5, description: 'Occupy the most spaces adjacent to Dumfries Cathedral.', copies: 1 },
  { id: 'sc-invergarry-castle', title: 'Invergarry Castle', points: 5, description: 'Occupy the most spaces adjacent to Invergarry Castle.', copies: 1 },
  { id: 'sc-longest-coast', title: 'Longest Coastline', points: 5, description: 'Occupy the longest sequence of contiguous coastline spaces.', copies: 1 },
  { id: 'sc-medium-presence', title: 'Medium Settlements Presence', points: 5, description: 'Have the most Medium Settlements where you occupy at least 1 space.', copies: 1 },
  { id: 'sc-most-energy', title: 'Most Energy Farms', points: 5, description: 'Have the most Energy Farm clusters of 3 or more Tiles.', copies: 1 },
  { id: 'sc-inveraray-castle', title: 'Inveraray Castle', points: 5, description: 'Occupy the most spaces adjacent to Inveraray Castle.', copies: 1 },
  { id: 'sc-most-food', title: 'Most Food Farms', points: 5, description: 'Have the most Food Farm clusters of 3 or more Tiles.', copies: 1 },
  { id: 'sc-inverness-cath', title: 'Inverness Cathedral', points: 5, description: 'Occupy the most spaces adjacent to Inverness Cathedral.', copies: 1 },
  { id: 'sc-small-own', title: 'Small Settlements Ownership', points: 5, description: 'Occupy the most Small Settlements.', copies: 1 },
  { id: 'sc-largest-energy', title: 'Largest Energy Farm', points: 5, description: 'Have the largest Energy Farm cluster.', copies: 1 },
  { id: 'sc-large-presence', title: 'Large Settlements Presence', points: 5, description: 'Have the most Large Settlements where you occupy at least 1 space.', copies: 1 },
  { id: 'sc-most-caths', title: 'Most Cathedrals', points: 5, description: 'Have the most Cathedrals on the board.', copies: 1 },
  { id: 'sc-oban-cath', title: 'Oban Cathedral', points: 5, description: 'Occupy the most spaces adjacent to Oban Cathedral.', copies: 1 },
  { id: 'sc-largest-food', title: 'Largest Food Farm', points: 5, description: 'Have the largest Food Farm cluster.', copies: 1 },
  { id: 'sc-medium-own', title: 'Medium Settlements Ownership', points: 5, description: 'Fully occupy the most Medium Settlements.', copies: 1 },
];

export const IRELAND_MISSIONS: IrelandMissionDef[] = [
  { id: 'ir-2-energy3', title: '2 Energy Clusters (3+)', firstPoints: 8, laterPoints: 5, description: 'Have 2 clusters of Energy Farms containing 3 or more Tiles each.' },
  { id: 'ir-2-food3', title: '2 Food Clusters (3+)', firstPoints: 8, laterPoints: 5, description: 'Have 2 clusters of Food Farms containing 3 or more Tiles each.' },
  { id: 'ir-3-small', title: '3 Small Settlements', firstPoints: 6, laterPoints: 4, description: 'Occupy 3 Small Settlements.' },
  { id: 'ir-2-med-full', title: '2 Full Medium Settlements', firstPoints: 8, laterPoints: 5, description: 'Occupy all spaces in 2 Medium Settlements.' },
  { id: 'ir-4-coast', title: '4 Contiguous Coastline', firstPoints: 8, laterPoints: 5, description: 'Occupy 4 contiguous coastline spaces.' },
  { id: 'ir-4-adj-castle', title: '4 Adjacent to 1 Castle', firstPoints: 8, laterPoints: 5, description: 'Occupy 4 spaces adjacent to 1 Castle.' },
  { id: 'ir-3-large-pres', title: 'Presence in 3 Large Settlements', firstPoints: 8, laterPoints: 5, description: 'Occupy at least 1 space in 3 Large (or Sprawling) Settlements.' },
  { id: 'ir-3-offshore', title: '3 Offshore Farms', firstPoints: 8, laterPoints: 5, description: 'Occupy 3 Offshore Farm (+1) spaces.' },
  { id: 'ir-4-adj-tower', title: '4 Adjacent to 1 Tower', firstPoints: 8, laterPoints: 5, description: 'Occupy 4 spaces adjacent to 1 Round Tower.' },
  { id: 'ir-link-4-towers', title: 'Link 4 Round Towers', firstPoints: 12, laterPoints: 8, description: 'Occupy contiguous spaces that link 4 Round Towers.' },
  { id: 'ir-link-4-castles', title: 'Link 4 Castles', firstPoints: 12, laterPoints: 8, description: 'Occupy contiguous spaces that link 4 Castles.' },
  { id: 'ir-4-med-pres', title: 'Presence in 4 Medium Settlements', firstPoints: 8, laterPoints: 5, description: 'Occupy at least 1 space in 4 Medium Settlements.' },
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

export function evaluateScotlandMission(state: RebirthState, seat: number, missionId: string): boolean {
  if (missionId === 'sc-cath-bonus') return true;
  const myVal = scotlandMetric(state, seat, missionId);
  if (myVal <= 0) return false;
  const bestVal = Math.max(...state.players.map((_, s) => scotlandMetric(state, s, missionId)));
  // Ties also satisfy the condition (official rulebook p.4)
  return myVal === bestVal;
}

export function evaluateIrelandMission(state: RebirthState, seat: number, missionId: string): boolean {
  const map = mapById(state.mapId);
  const hexById = new Map(map.hexes.map((h) => [h.id, h]));

  switch (missionId) {
    case 'ir-2-energy3':
      return farmClustersOf(state, seat, 'energy').filter((sz) => sz >= 3).length >= 2;
    case 'ir-2-food3':
      return farmClustersOf(state, seat, 'food').filter((sz) => sz >= 3).length >= 2;
    case 'ir-3-small':
      return (
        map.settlements.filter(
          (s) => s.size === 'small' && s.hexIds.every((id) => state.board[id]?.owner === seat)
        ).length >= 3
      );
    case 'ir-2-med-full':
      return (
        map.settlements.filter(
          (s) => s.size === 'medium' && s.hexIds.every((id) => state.board[id]?.owner === seat)
        ).length >= 2
      );
    case 'ir-4-coast':
      return largestContiguousOwned(state, seat, (hid) => Boolean(hexById.get(hid)?.coastline)) >= 4;
    case 'ir-4-adj-castle':
      return map.hexes.some(
        (h) =>
          h.terrain === 'castle' &&
          (map.neighbors[h.id] ?? []).filter((n) => state.board[n]?.owner === seat).length >= 4
      );
    case 'ir-4-adj-tower':
      return map.hexes.some(
        (h) =>
          h.terrain === 'tower' &&
          (map.neighbors[h.id] ?? []).filter((n) => state.board[n]?.owner === seat).length >= 4
      );
    case 'ir-3-large-pres':
      return (
        map.settlements.filter(
          (s) =>
            (s.size === 'large' || s.size === 'sprawling') &&
            s.hexIds.some((id) => state.board[id]?.owner === seat)
        ).length >= 3
      );
    case 'ir-4-med-pres':
      return (
        map.settlements.filter(
          (s) => s.size === 'medium' && s.hexIds.some((id) => state.board[id]?.owner === seat)
        ).length >= 4
      );
    case 'ir-3-offshore':
      return map.hexes.filter((h) => h.port && state.board[h.id]?.owner === seat).length >= 3;
    case 'ir-link-4-towers':
      return maxLinkedLandmarks(state, seat, 'tower') >= 4;
    case 'ir-link-4-castles':
      return maxLinkedLandmarks(state, seat, 'castle') >= 4;
    default:
      return false;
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
  switch (kind) {
    case 'energy':
      return 'Energy Farm';
    case 'food':
      return 'Food Farm';
    case 's1':
      return 'Settlement (1)';
    case 's2':
      return 'Settlement (2)';
    case 's3':
      return 'Settlement (3)';
    case 's4':
      return 'Settlement (4)';
  }
}
