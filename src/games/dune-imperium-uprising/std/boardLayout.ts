/** Positions on the standard (1–4 player) board scan, in pixels of the 2000 × 1998 image. */
import type { ControlSpace, FactionIcon, PostId } from '../six/types';
import type { StdSpaceId } from './types';

export const BOARD_W = 2000;
export const BOARD_H = 1998;
/** Left, top, right, bottom. */
export type Box = [number, number, number, number];

export const SPACE_BOX: Record<StdSpaceId, Box> = {
  sardaukar: [255, 95, 525, 290], dutifulService: [255, 298, 525, 470],
  heighliner: [255, 588, 525, 762], deliverSupplies: [255, 790, 525, 962],
  espionage: [255, 1078, 525, 1248], secrets: [255, 1280, 525, 1448],
  desertTactics: [255, 1568, 525, 1738], fremkit: [255, 1770, 525, 1938],
  highCouncil: [600, 30, 1250, 196], imperialPrivilege: [600, 205, 930, 395], swordmaster: [1005, 230, 1250, 388],
  assemblyHall: [1300, 30, 1580, 192], gatherSupport: [1300, 230, 1612, 388],
  shipping: [1688, 30, 1952, 212], acceptContract: [1688, 230, 1952, 388],
  researchStation: [785, 640, 1070, 802], sietchTabr: [585, 865, 918, 1055],
  spiceRefinery: [1210, 590, 1500, 755], arrakeen: [1530, 545, 1812, 702], imperialBasin: [1475, 870, 1802, 1032],
  haggaBasin: [990, 985, 1336, 1130], deepDesert: [625, 1110, 976, 1276],
};
/** Centre of the picture where an Agent stands. */
export const SPACE_ART: Record<StdSpaceId, [number, number]> = {
  sardaukar: [345, 200], dutifulService: [345, 400], heighliner: [345, 690], deliverSupplies: [345, 890],
  espionage: [345, 1180], secrets: [345, 1380], desertTactics: [345, 1670], fremkit: [345, 1870],
  highCouncil: [690, 130], imperialPrivilege: [690, 330], swordmaster: [1095, 322], assemblyHall: [1390, 122], gatherSupport: [1385, 322],
  shipping: [1780, 140], acceptContract: [1780, 322], researchStation: [870, 720], sietchTabr: [665, 965],
  spiceRefinery: [1300, 680], arrakeen: [1615, 630], imperialBasin: [1560, 960], haggaBasin: [1075, 1060], deepDesert: [710, 1205],
};
export const POST_AT: Partial<Record<PostId, [number, number]>> = {
  greatHouses: [500, 297], guild: [500, 788], bg: [500, 1275], fringe: [500, 1768],
  landsraad1: [948, 240], landsraad2: [1555, 215], choam: [1920, 232],
  sietchResearch: [765, 855], researchRefinery: [1095, 625], refineryArrakeen: [1505, 535],
  imperialBasin: [1725, 858], haggaBasin: [1238, 955], deepDesert: [870, 1100],
};
/** The Maker icon where bonus spice collects. */
export const BONUS_AT: Partial<Record<StdSpaceId, [number, number]>> = { imperialBasin: [1760, 965], haggaBasin: [1240, 1085], deepDesert: [870, 1240] };
export const CONTROL_AT: Record<ControlSpace, [number, number]> = { spiceRefinery: [1260, 800], arrakeen: [1575, 740], imperialBasin: [1520, 1052] };
export const COUNCIL_AT: [number, number][] = [[843, 104], [920, 104], [996, 104], [1072, 104]];
export const CONTRACT_BOX: Box[] = [[585, 425, 785, 560], [805, 425, 1005, 560]];
export const WALL_AT: [number, number] = [1318, 846];
export const ALLIANCE_AT: Record<FactionIcon, [number, number]> = { E: [150, 95], G: [150, 588], B: [150, 1072], F: [150, 1568] };

/** The four cube columns at the foot of each Influence track. */
export const CUBE_X = [92, 133, 174, 215];
const TRACK_BASE: Record<FactionIcon, number> = { E: 462, G: 955, B: 1438, F: 1932 };
const STEP = [0, 84, 150, 217, 284, 347, 402];
export const cubeY = (f: FactionIcon, level: number) => TRACK_BASE[f] - STEP[Math.max(0, Math.min(6, level))]!;

/** Score track down the right edge; 13 and more share the planet at the top. */
export const scoreAt = (vp: number): [number, number] => [1928, vp > 12 ? 545 : 1885 - Math.max(0, vp) * 104.6];
/** Marker on the 1–20 combat track. Higher totals go round again. */
export function combatAt(n: number): [number, number] {
  if (n <= 0) return [870, 1870];
  const v = ((n - 1) % 20) + 1;
  return v <= 10 ? [1013 + (v - 1) * 87, 1828] : [1013 + (v - 11) * 87, 1925];
}

/** Garrisons in the four corners of the Conflict area, and the units each player sends in. */
export const GARRISON_AT: [number, number][] = [[888, 1430], [1712, 1430], [1712, 1660], [888, 1660]];
export const CONFLICT_AT: [number, number][] = [[1110, 1455], [1490, 1455], [1490, 1640], [1110, 1640]];
export const HOOKS_AT: [number, number][] = [[800, 1340], [1800, 1340], [1800, 1750], [800, 1750]];
