/** Positions on the six-player board scan, in pixels of a 1932 × 1930 image. */
import type { BoardTrack, ControlSpace, PostId, Seat, SpaceId } from './types';

export const BOARD_W = 1932;
export const BOARD_H = 1930;
/** Left, top, right, bottom. */
export type Box = [number, number, number, number];

export const SPACE_BOX: Partial<Record<SpaceId, Box>> = {
  militarySupport: [245, 100, 500, 272], economicSupport: [245, 296, 500, 470],
  heighliner: [245, 574, 500, 746], deliverSupplies: [245, 769, 500, 940],
  espionage: [245, 1047, 500, 1220], secrets: [245, 1242, 500, 1414],
  controversialTechnology: [247, 1521, 502, 1694], expedition: [247, 1717, 502, 1890],
  highCouncil: [580, 42, 1213, 193], imperialPrivilege: [580, 211, 864, 386], swordmaster: [972, 231, 1214, 385],
  assemblyHall: [1252, 40, 1518, 193], gatherSupport: [1252, 231, 1552, 385],
  shipping: [1626, 40, 1882, 214], acceptContract: [1626, 230, 1882, 385],
  carthag: [788, 593, 1065, 751], spiceRefinery: [1165, 549, 1426, 703], arrakeen: [1474, 540, 1750, 694],
  researchStation: [914, 788, 1192, 946], sietchTabr: [562, 823, 885, 997], imperialBasin: [1420, 778, 1738, 932],
  deepDesert: [600, 1049, 928, 1207], habbanyaErg: [1014, 1007, 1333, 1164], haggaBasin: [1397, 1045, 1724, 1203],
};
/** Centre of the picture where an Agent stands. */
export const SPACE_ART: Partial<Record<SpaceId, [number, number]>> = {
  militarySupport: [335, 203], economicSupport: [335, 397], heighliner: [335, 676], deliverSupplies: [335, 870],
  espionage: [335, 1148], secrets: [335, 1342], controversialTechnology: [337, 1622], expedition: [337, 1817],
  highCouncil: [668, 130], imperialPrivilege: [668, 325], swordmaster: [1060, 322], assemblyHall: [1340, 128], gatherSupport: [1340, 322],
  shipping: [1716, 153], acceptContract: [1716, 322], carthag: [874, 684], spiceRefinery: [1250, 640], arrakeen: [1560, 630],
  researchStation: [1002, 878], sietchTabr: [650, 935], imperialBasin: [1510, 868], deepDesert: [688, 1140], habbanyaErg: [1104, 1100], haggaBasin: [1486, 1136],
};
export const POST_AT: Record<PostId, [number, number]> = {
  greatHouses: [478, 297], guild: [478, 770], bg: [479, 1243], fringe: [480, 1717], landsraad1: [912, 243], landsraad2: [1498, 219],
  choam: [1849, 232], carthag: [1028, 584], refineryArrakeen: [1449, 522], researchRefinery: [1103, 743], sietchResearch: [833, 811],
  imperialBasin: [1661, 769], deepDesert: [838, 1040], habbanyaErg: [1256, 998], haggaBasin: [1640, 1038],
};
export const BONUS_AT: Partial<Record<SpaceId, [number, number]>> = {
  imperialBasin: [1697, 868], deepDesert: [838, 1168], habbanyaErg: [1288, 1068], haggaBasin: [1641, 1164],
};
export const CONTROL_AT: Record<ControlSpace, [number, number]> = { spiceRefinery: [1210, 734], arrakeen: [1517, 722], imperialBasin: [1467, 956] };
export const COUNCIL_AT: [number, number][] = [[807, 110], [868, 110], [929, 110], [1056, 110], [1117, 110], [1178, 110]];
export const CONTRACT_BOX: Box[] = [[560, 426, 758, 551], [776, 426, 974, 551]];
export const CONFLICT_BOX: Box = [560, 1244, 723, 1492];
export const CONFLICT_DECK_BOX: Box = [560, 1530, 723, 1778];
export const WALL_AT: [number, number] = [1318, 858];
export const ALLIANCE_AT: Record<BoardTrack, [number, number]> = { greatHouses: [140, 112], guild: [140, 588], bg: [142, 1062], fringe: [142, 1534] };

/** Columns for the four Allies' cubes, in seat order 1, 2, 4, 5. */
export const CUBE_X: Record<Seat, number> = { 1: 85, 2: 122, 4: 159, 5: 197 };
const TRACK_BASE: Record<BoardTrack, number> = { greatHouses: 457, guild: 930, bg: 1403, fringe: 1878 };
const STEP = [0, 66, 142, 211, 274, 332, 386];
export const cubeY = (track: BoardTrack, level: number) => TRACK_BASE[track] - STEP[level]!;

export const scoreAt = (vp: number): [number, number] => [1858, vp > 12 ? 530 : 1829 - Math.max(0, vp) * 101.7];
/** Marker on the 1–20 combat track. Higher totals go round again. */
export function combatAt(n: number): [number, number] {
  if (n <= 0) return [836, 1822];
  const v = ((n - 1) % 20) + 1;
  return v <= 10 ? [977 + (v - 1) * 84, 1770] : [977 + (v - 11) * 84, 1858];
}

/** Allies sit around the board clockwise from Muad'Dib at the bottom. */
export const GARRISON_AT: Record<Seat, [number, number]> = { 1: [855, 1612], 2: [855, 1358], 4: [1655, 1358], 5: [1655, 1612] };
export const CONFLICT_AT: Record<Seat, [number, number]> = { 1: [1105, 1580], 2: [1105, 1390], 4: [1405, 1390], 5: [1405, 1580] };
export const BONUS_TOKEN_AT: Record<Seat, [number, number]> = { 0: [1255, 1681], 3: [1255, 1286], 1: [941, 1681], 2: [941, 1286], 4: [1566, 1286], 5: [1566, 1681] };
export const HOOKS_AT: Record<Seat, [number, number]> = { 2: [785, 1300], 4: [1727, 1300] };

/** The Commanders' personal boards, in pixels of a 900 × 839 scan. */
export const PERSONAL_W = 900;
export const PERSONAL_H = 839;
export const PERSONAL_BOX: Partial<Record<SpaceId, Box>> = {
  sardaukar: [385, 160, 815, 445], vastWealth: [385, 486, 815, 775], hardyWarriors: [385, 162, 815, 447], desertMastery: [385, 488, 815, 777],
};
export const PERSONAL_ART: Partial<Record<SpaceId, [number, number]>> = {
  sardaukar: [530, 325], vastWealth: [530, 655], hardyWarriors: [530, 330], desertMastery: [530, 655],
};
export const PERSONAL_CUBE_Y = [751, 660, 540, 400, 292, 195, 100];
