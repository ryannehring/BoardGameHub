import type {
  AttributeId,
  CoopCheck,
  FieldSymbol,
  GoalRule,
  ImpactHexDef,
  Reward,
  ScenarioDef,
  ScenarioGoalDef,
} from './types';

/* Missions 4-10, read from the printed English mission sheets. */

const ATTR: Record<string, AttributeId> = { R: 'reputation', I: 'inspiration', C: 'coordination', N: 'ingenuity' };
const FIELD: Record<string, FieldSymbol> = { b: 'blue', y: 'yellow', o: 'brown', g: 'green' };

/**
 * Reward code: R/I/C/N attribute, A any attribute, L lowest attribute, S research, D disc,
 * P promote, Fb/Fy/Fo/Fg field symbol.
 */
function rewards(code: string): Reward[] {
  if (code.startsWith('F')) return [{ kind: 'field', field: FIELD[code[1]!]! }];
  const out: Reward[] = [];
  for (const ch of code) {
    const last = out[out.length - 1];
    if (ch === 'S') {
      if (last?.kind === 'research') last.n += 1;
      else out.push({ kind: 'research', n: 1 });
    } else if (ch === 'D') out.push({ kind: 'disc' });
    else if (ch === 'P') out.push({ kind: 'promote' });
    else if (ch === 'A') out.push({ kind: 'anyAttr' });
    else if (ch === 'L') out.push({ kind: 'lowestAttr' });
    else if (last?.kind === 'attr' && last.attr === ATTR[ch]) last.n = (last.n ?? 1) + 1;
    else out.push({ kind: 'attr', attr: ATTR[ch]!, n: 1 });
  }
  return out;
}

/** x / y are % of the cropped Impact board picture. Neighbours are the hexes you can come from. */
function hex(
  id: string,
  x: number,
  y: number,
  vp: number,
  code: string,
  neighbors: string[],
  more: Partial<ImpactHexDef> = {}
): ImpactHexDef {
  return { id, x, y, neighbors, vp, rewards: rewards(code), ...more };
}

const IMPACT_4: ImpactHexDef[] = [
  hex('m4-0', 21.76, 9.57, 2, 'I', ['m4-3', 'm4-4']),
  hex('m4-1', 48.83, 15.06, 2, '', ['m4-2', 'm4-6', 'm4-7']),
  hex('m4-2', 57.86, 16.89, 2, '', ['m4-1', 'm4-7', 'm4-8']),
  hex('m4-3', 16.12, 19.53, 2, '', ['m4-0', 'm4-4', 'm4-9']),
  hex('m4-4', 25.14, 21.35, 2, '', ['m4-0', 'm4-3', 'm4-5', 'm4-9', 'm4-10']),
  hex('m4-5', 34.17, 23.18, 1, 'C', ['m4-4', 'm4-6', 'm4-10', 'm4-11']),
  hex('m4-6', 43.19, 25.0, 1, 'C', ['m4-1', 'm4-5', 'm4-7', 'm4-11', 'm4-12']),
  hex('m4-7', 52.21, 26.83, 1, 'D', ['m4-1', 'm4-2', 'm4-6', 'm4-8', 'm4-12', 'm4-13']),
  hex('m4-8', 61.24, 28.65, 2, '', ['m4-2', 'm4-7', 'm4-13']),
  hex('m4-9', 19.49, 31.31, 2, '', ['m4-3', 'm4-4', 'm4-10', 'm4-14', 'm4-15']),
  hex('m4-10', 28.51, 33.13, 1, 'SS', ['m4-4', 'm4-5', 'm4-9', 'm4-11', 'm4-15', 'm4-16']),
  hex('m4-11', 37.53, 34.96, 0, 'R', ['m4-5', 'm4-6', 'm4-10', 'm4-12', 'm4-16', 'm4-17']),
  hex('m4-12', 46.56, 36.79, 0, 'R', ['m4-6', 'm4-7', 'm4-11', 'm4-13', 'm4-17', 'm4-18']),
  hex('m4-13', 55.58, 38.61, 1, 'D', ['m4-7', 'm4-8', 'm4-12', 'm4-18', 'm4-19']),
  hex('m4-14', 13.84, 41.25, 0, 'A', ['m4-9', 'm4-15', 'm4-22'], { entry: true }),
  hex('m4-15', 22.87, 43.08, 0, 'A', ['m4-9', 'm4-10', 'm4-14', 'm4-16', 'm4-22', 'm4-23']),
  hex('m4-16', 31.89, 44.9, 0, 'N', ['m4-10', 'm4-11', 'm4-15', 'm4-17', 'm4-23', 'm4-24']),
  hex('m4-17', 40.91, 46.73, 0, 'N', ['m4-11', 'm4-12', 'm4-16', 'm4-18', 'm4-24', 'm4-25']),
  hex('m4-18', 49.94, 48.57, 0, 'N', ['m4-12', 'm4-13', 'm4-17', 'm4-19', 'm4-25', 'm4-26']),
  hex('m4-19', 58.96, 50.39, 0, 'A', ['m4-13', 'm4-18', 'm4-20', 'm4-26']),
  hex('m4-20', 67.98, 52.22, 1, '', ['m4-19', 'm4-21']),
  hex('m4-21', 77.01, 54.05, 2, '', ['m4-20'], { infinite: true }),
  hex('m4-22', 17.21, 53.04, 2, '', ['m4-14', 'm4-15', 'm4-23', 'm4-27', 'm4-28']),
  hex('m4-23', 26.23, 54.86, 1, 'SS', ['m4-15', 'm4-16', 'm4-22', 'm4-24', 'm4-28', 'm4-29']),
  hex('m4-24', 35.26, 56.69, 0, 'R', ['m4-16', 'm4-17', 'm4-23', 'm4-25', 'm4-29', 'm4-30']),
  hex('m4-25', 44.28, 58.51, 0, 'R', ['m4-17', 'm4-18', 'm4-24', 'm4-26', 'm4-30', 'm4-31']),
  hex('m4-26', 53.3, 60.34, 1, 'D', ['m4-18', 'm4-19', 'm4-25', 'm4-31', 'm4-32']),
  hex('m4-27', 11.57, 62.98, 2, '', ['m4-22', 'm4-28', 'm4-33']),
  hex('m4-28', 20.59, 64.82, 2, '', ['m4-22', 'm4-23', 'm4-27', 'm4-29', 'm4-33']),
  hex('m4-29', 29.61, 66.64, 1, 'C', ['m4-23', 'm4-24', 'm4-28', 'm4-30']),
  hex('m4-30', 38.64, 68.47, 1, 'C', ['m4-24', 'm4-25', 'm4-29', 'm4-31', 'm4-34']),
  hex('m4-31', 47.66, 70.29, 1, 'D', ['m4-25', 'm4-26', 'm4-30', 'm4-32', 'm4-34', 'm4-35']),
  hex('m4-32', 56.68, 72.12, 2, '', ['m4-26', 'm4-31', 'm4-35']),
  hex('m4-33', 14.95, 74.76, 2, 'I', ['m4-27', 'm4-28']),
  hex('m4-34', 42.0, 80.24, 2, '', ['m4-30', 'm4-31', 'm4-35']),
  hex('m4-35', 51.03, 82.08, 2, '', ['m4-31', 'm4-32', 'm4-34']),
  hex('m4-36', 89.92, 77.75, 3, '', [], { infinite: true, directConserve: 'once-per-zone' }),
];

const IMPACT_5: ImpactHexDef[] = [
  hex('m5-0', 34.74, 8.82, 0, 'P', ['m5-1', 'm5-2'], { group: 'upper' }),
  hex('m5-1', 30.13, 20.04, 0, 'I', ['m5-0', 'm5-2', 'm5-5', 'm5-6'], { group: 'upper' }),
  hex('m5-2', 39.34, 20.04, 0, 'R', ['m5-0', 'm5-1', 'm5-3', 'm5-6', 'm5-7'], { group: 'upper' }),
  hex('m5-3', 48.53, 20.04, 0, 'C', ['m5-2', 'm5-4', 'm5-7', 'm5-8'], { group: 'upper' }),
  hex('m5-4', 57.73, 20.04, 0, 'CD', ['m5-3', 'm5-8', 'm5-9'], { group: 'upper' }),
  hex('m5-5', 25.53, 31.26, 0, 'ID', ['m5-1', 'm5-6', 'm5-10', 'm5-11'], { group: 'upper' }),
  hex('m5-6', 34.74, 31.26, 1, 'SS', ['m5-1', 'm5-2', 'm5-5', 'm5-7', 'm5-11'], { group: 'upper' }),
  hex('m5-7', 43.93, 31.26, 1, 'SS', ['m5-2', 'm5-3', 'm5-6', 'm5-8', 'm5-12'], { group: 'upper' }),
  hex('m5-8', 53.14, 31.26, 1, 'SS', ['m5-3', 'm5-4', 'm5-7', 'm5-9', 'm5-12'], { group: 'upper' }),
  hex('m5-9', 62.33, 31.26, 1, 'AD', ['m5-4', 'm5-8'], { group: 'upper' }),
  hex('m5-10', 20.94, 42.49, 0, 'A', ['m5-5', 'm5-11', 'm5-14'], { group: 'upper' }),
  hex('m5-11', 30.13, 42.49, 0, 'RD', ['m5-5', 'm5-6', 'm5-10'], { group: 'upper' }),
  hex('m5-12', 48.53, 42.49, 0, 'AA', ['m5-7', 'm5-8'], { group: 'upper' }),
  hex('m5-13', 7.14, 53.7, 0, 'RD', ['m5-14', 'm5-15'], { entry: true, group: 'upper' }),
  hex('m5-14', 16.34, 53.7, 0, 'A', ['m5-10', 'm5-13', 'm5-15'], { group: 'upper' }),
  hex('m5-15', 11.73, 64.91, 0, 'CD', ['m5-13', 'm5-14'], { entry: true, group: 'upper' }),
  hex('m5-16', 81.3, 40.47, 1, '', ['m5-9'], { infinite: true, group: 'upper' }),
  hex('m5-17', 62.33, 53.7, 2, '', ['m5-21', 'm5-22'], { group: 'lower' }),
  hex('m5-18', 89.93, 53.7, 2, '', ['m5-23', 'm5-24'], { entry: true, group: 'lower' }),
  hex('m5-19', 39.34, 64.91, 2, '', ['m5-20', 'm5-25'], { group: 'lower' }),
  hex('m5-20', 48.53, 64.91, 2, '', ['m5-19', 'm5-21', 'm5-25', 'm5-26'], { group: 'lower' }),
  hex('m5-21', 57.73, 64.91, 2, '', ['m5-17', 'm5-20', 'm5-22', 'm5-26', 'm5-27'], { group: 'lower' }),
  hex('m5-22', 66.92, 64.91, 2, '', ['m5-17', 'm5-21', 'm5-27', 'm5-28'], { group: 'lower' }),
  hex('m5-23', 85.32, 64.91, 2, '', ['m5-18', 'm5-24', 'm5-29'], { group: 'lower' }),
  hex('m5-24', 94.52, 64.91, 2, '', ['m5-18', 'm5-23'], { entry: true, group: 'lower' }),
  hex('m5-25', 43.93, 76.14, 1, 'D', ['m5-19', 'm5-20', 'm5-26'], { group: 'lower' }),
  hex('m5-26', 53.14, 76.14, 1, 'D', ['m5-20', 'm5-21', 'm5-25', 'm5-27', 'm5-30'], { group: 'lower' }),
  hex('m5-27', 62.33, 76.14, 1, 'D', ['m5-21', 'm5-22', 'm5-26', 'm5-28', 'm5-30'], { group: 'lower' }),
  hex('m5-28', 71.53, 76.14, 2, '', ['m5-22', 'm5-27', 'm5-29'], { group: 'lower' }),
  hex('m5-29', 80.72, 76.14, 2, '', ['m5-23', 'm5-28'], { group: 'lower' }),
  hex('m5-30', 57.73, 87.35, 2, '', ['m5-26', 'm5-27'], { group: 'lower' }),
  hex('m5-31', 24.71, 77.48, 2, '', ['m5-19'], { infinite: true, group: 'lower' }),
];

const IMPACT_6: ImpactHexDef[] = [
  hex('m6-0', 8.06, 22.46, 0, 'D', ['m6-5', 'm6-9'], { entry: true }),
  hex('m6-1', 24.29, 22.46, 0, 'D', ['m6-5', 'm6-6', 'm6-9', 'm6-10'], { entry: true }),
  hex('m6-2', 40.54, 22.46, 0, 'D', ['m6-6', 'm6-7', 'm6-10', 'm6-11'], { entry: true }),
  hex('m6-3', 56.77, 22.46, 0, 'D', ['m6-7', 'm6-8', 'm6-11', 'm6-12'], { entry: true }),
  hex('m6-4', 73.0, 22.46, 0, 'D', ['m6-8', 'm6-12'], { entry: true }),
  hex('m6-5', 16.18, 14.29, 0, 'R', ['m6-0', 'm6-1', 'm6-9']),
  hex('m6-6', 32.41, 14.29, 0, 'I', ['m6-1', 'm6-2', 'm6-10']),
  hex('m6-7', 48.65, 14.29, 0, 'C', ['m6-2', 'm6-3', 'm6-11']),
  hex('m6-8', 64.88, 14.29, 0, 'N', ['m6-3', 'm6-4', 'm6-12']),
  hex('m6-9', 16.18, 30.63, 0, 'C', ['m6-0', 'm6-1', 'm6-5', 'm6-13']),
  hex('m6-10', 32.41, 30.63, 0, 'N', ['m6-1', 'm6-2', 'm6-6', 'm6-14']),
  hex('m6-11', 48.65, 30.63, 0, 'R', ['m6-2', 'm6-3', 'm6-7', 'm6-15']),
  hex('m6-12', 64.88, 30.63, 0, 'I', ['m6-3', 'm6-4', 'm6-8', 'm6-16']),
  hex('m6-13', 16.18, 46.98, 0, 'S', ['m6-9', 'm6-17', 'm6-25', 'm6-28']),
  hex('m6-14', 32.41, 46.98, 0, 'S', ['m6-10', 'm6-18', 'm6-28', 'm6-31']),
  hex('m6-15', 48.65, 46.98, 0, 'S', ['m6-11', 'm6-19', 'm6-31', 'm6-34']),
  hex('m6-16', 64.88, 46.98, 0, 'S', ['m6-12', 'm6-20', 'm6-34', 'm6-37']),
  hex('m6-17', 16.18, 63.34, 0, 'S', ['m6-13', 'm6-21', 'm6-25', 'm6-26', 'm6-28', 'm6-29']),
  hex('m6-18', 32.41, 63.34, 0, 'S', ['m6-14', 'm6-22', 'm6-28', 'm6-29', 'm6-31', 'm6-32']),
  hex('m6-19', 48.65, 63.34, 0, 'S', ['m6-15', 'm6-23', 'm6-31', 'm6-32', 'm6-34', 'm6-35']),
  hex('m6-20', 64.88, 63.34, 0, 'S', ['m6-16', 'm6-24', 'm6-34', 'm6-35', 'm6-37', 'm6-38']),
  hex('m6-21', 16.18, 79.68, 0, 'L', ['m6-17', 'm6-26', 'm6-27', 'm6-29', 'm6-30']),
  hex('m6-22', 32.41, 79.68, 0, 'L', ['m6-18', 'm6-29', 'm6-30', 'm6-32', 'm6-33']),
  hex('m6-23', 48.65, 79.68, 0, 'L', ['m6-19', 'm6-32', 'm6-33', 'm6-35', 'm6-36']),
  hex('m6-24', 64.88, 79.68, 0, 'L', ['m6-20', 'm6-35', 'm6-36', 'm6-38', 'm6-39']),
  hex('m6-25', 8.06, 55.15, 2, '', ['m6-13', 'm6-17', 'm6-26'], { column: 0, opensWithZone: 'fallen-star' }),
  hex('m6-26', 8.06, 71.51, 4, '', ['m6-17', 'm6-21', 'm6-25', 'm6-27'], { column: 0, opensWithZone: 'fallen-star' }),
  hex('m6-27', 8.06, 87.85, 6, '', ['m6-21', 'm6-26'], { column: 0, opensWithZone: 'fallen-star' }),
  hex('m6-28', 24.29, 55.15, 2, '', ['m6-13', 'm6-14', 'm6-17', 'm6-18', 'm6-29'], { column: 1, opensWithZone: 'fallen-star' }),
  hex('m6-29', 24.29, 71.51, 4, '', ['m6-17', 'm6-18', 'm6-21', 'm6-22', 'm6-28', 'm6-30'], { column: 1, opensWithZone: 'fallen-star' }),
  hex('m6-30', 24.29, 87.85, 6, '', ['m6-21', 'm6-22', 'm6-29'], { column: 1, opensWithZone: 'fallen-star' }),
  hex('m6-31', 40.54, 55.15, 2, '', ['m6-14', 'm6-15', 'm6-18', 'm6-19', 'm6-32'], { column: 2, opensWithZone: 'fallen-star' }),
  hex('m6-32', 40.54, 71.51, 4, '', ['m6-18', 'm6-19', 'm6-22', 'm6-23', 'm6-31', 'm6-33'], { column: 2, opensWithZone: 'fallen-star' }),
  hex('m6-33', 40.54, 87.85, 6, '', ['m6-22', 'm6-23', 'm6-32'], { column: 2, opensWithZone: 'fallen-star' }),
  hex('m6-34', 56.77, 55.15, 2, '', ['m6-15', 'm6-16', 'm6-19', 'm6-20', 'm6-35'], { column: 3, opensWithZone: 'fallen-star' }),
  hex('m6-35', 56.77, 71.51, 4, '', ['m6-19', 'm6-20', 'm6-23', 'm6-24', 'm6-34', 'm6-36'], { column: 3, opensWithZone: 'fallen-star' }),
  hex('m6-36', 56.77, 87.85, 6, '', ['m6-23', 'm6-24', 'm6-35'], { column: 3, opensWithZone: 'fallen-star' }),
  hex('m6-37', 73.0, 55.15, 2, '', ['m6-16', 'm6-20', 'm6-38'], { column: 4, opensWithZone: 'fallen-star' }),
  hex('m6-38', 73.0, 71.51, 4, '', ['m6-20', 'm6-24', 'm6-37', 'm6-39'], { column: 4, opensWithZone: 'fallen-star' }),
  hex('m6-39', 73.0, 87.85, 6, '', ['m6-24', 'm6-38'], { column: 4, opensWithZone: 'fallen-star' }),
];

const IMPACT_7: ImpactHexDef[] = [
  hex('m7-0', 31.56, 8.73, 0, 'N', ['m7-1', 'm7-2', 'm7-3']),
  hex('m7-1', 42.02, 8.73, 0, 'N', ['m7-0', 'm7-3', 'm7-4']),
  hex('m7-2', 26.34, 19.73, 0, 'N', ['m7-0', 'm7-3', 'm7-7', 'm7-8']),
  hex('m7-3', 36.78, 19.73, 0, 'CD', ['m7-0', 'm7-1', 'm7-2', 'm7-4', 'm7-8']),
  hex('m7-4', 47.24, 19.73, 0, 'N', ['m7-1', 'm7-3', 'm7-5', 'm7-9']),
  hex('m7-5', 57.69, 19.73, 0, 'CD', ['m7-4', 'm7-6', 'm7-9', 'm7-10']),
  hex('m7-6', 68.15, 19.73, 0, 'R', ['m7-5', 'm7-10', 'm7-11']),
  hex('m7-7', 21.1, 30.71, 0, 'R', ['m7-2', 'm7-8', 'm7-17']),
  hex('m7-8', 31.56, 30.71, 0, 'R', ['m7-2', 'm7-3', 'm7-7', 'm7-12']),
  hex('m7-9', 52.46, 30.71, 0, 'N', ['m7-4', 'm7-5', 'm7-10', 'm7-13', 'm7-14']),
  hex('m7-10', 62.92, 30.71, 0, 'N', ['m7-5', 'm7-6', 'm7-9', 'm7-11', 'm7-14', 'm7-15']),
  hex('m7-11', 73.37, 30.71, 0, 'N', ['m7-6', 'm7-10', 'm7-15', 'm7-16']),
  hex('m7-12', 36.78, 41.7, 0, 'IS', ['m7-8', 'm7-13']),
  hex('m7-13', 47.24, 41.7, 0, 'R', ['m7-9', 'm7-12', 'm7-14']),
  hex('m7-14', 57.69, 41.7, 0, 'IS', ['m7-9', 'm7-10', 'm7-13', 'm7-15']),
  hex('m7-15', 68.15, 41.7, 0, 'R', ['m7-10', 'm7-11', 'm7-14', 'm7-16']),
  hex('m7-16', 78.59, 41.7, 0, 'N', ['m7-11', 'm7-15'], { entry: true }),
  hex('m7-17', 15.88, 41.7, 1, 'S', ['m7-7', 'm7-18']),
  hex('m7-18', 21.1, 52.69, 1, 'S', ['m7-17', 'm7-19']),
  hex('m7-19', 15.88, 63.67, 2, '', ['m7-18'], { infinite: true }),
  hex('m7-20', 35.39, 66.07, 1, 'L', ['m7-21', 'm7-22'], { group: 'rescue', onlyFromZone: 'fallen-star' }),
  hex('m7-21', 45.72, 66.07, 1, 'L', ['m7-20', 'm7-23'], { group: 'rescue', onlyFromZone: 'fallen-star' }),
  hex('m7-22', 30.23, 76.92, 1, 'L', ['m7-20', 'm7-25', 'm7-26'], { group: 'rescue', onlyFromZone: 'fallen-star' }),
  hex('m7-23', 50.88, 76.92, 1, 'L', ['m7-21', 'm7-27', 'm7-30'], { group: 'rescue', onlyFromZone: 'fallen-star' }),
  hex('m7-24', 14.74, 87.93, 2, 'S', ['m7-25'], { group: 'rescue', onlyFromZone: 'fallen-star' }),
  hex('m7-25', 25.06, 87.93, 1, 'L', ['m7-22', 'm7-24', 'm7-26'], { group: 'rescue', onlyFromZone: 'fallen-star' }),
  hex('m7-26', 35.39, 87.93, 1, 'L', ['m7-22', 'm7-25'], { group: 'rescue', onlyFromZone: 'fallen-star' }),
  hex('m7-27', 61.33, 76.92, 3, '', ['m7-23', 'm7-28', 'm7-30', 'm7-31'], { group: 'rescue', onlyFromZone: 'fallen-star' }),
  hex('m7-28', 71.66, 76.92, 3, '', ['m7-27', 'm7-29', 'm7-31'], { group: 'rescue', onlyFromZone: 'fallen-star' }),
  hex('m7-29', 76.82, 66.07, 3, '', ['m7-28'], { entry: true, group: 'rescue', onlyFromZone: 'fallen-star' }),
  hex('m7-30', 56.04, 87.93, 2, 'S', ['m7-23', 'm7-27', 'm7-31'], { group: 'rescue', onlyFromZone: 'fallen-star' }),
  hex('m7-31', 66.37, 87.93, 2, 'S', ['m7-27', 'm7-28', 'm7-30'], { group: 'rescue', onlyFromZone: 'fallen-star' }),
];

const IMPACT_8: ImpactHexDef[] = [
  hex('m8-0', 11.81, 9.0, 1, '', ['m8-1', 'm8-8'], { choosesGoal: 'm8-g3' }),
  hex('m8-1', 20.99, 9.0, 1, '', ['m8-0', 'm8-2', 'm8-8', 'm8-9']),
  hex('m8-2', 30.17, 9.0, 1, '', ['m8-1', 'm8-3', 'm8-9', 'm8-10']),
  hex('m8-3', 39.35, 9.0, 1, 'Fo', ['m8-2', 'm8-4', 'm8-10']),
  hex('m8-4', 48.54, 9.0, 1, '', ['m8-3', 'm8-5']),
  hex('m8-5', 57.71, 9.0, 1, 'Fb', ['m8-4', 'm8-6', 'm8-11']),
  hex('m8-6', 66.9, 9.0, 1, 'S', ['m8-5', 'm8-7', 'm8-11', 'm8-12']),
  hex('m8-7', 76.08, 9.0, 1, 'Fo', ['m8-6', 'm8-12', 'm8-13']),
  hex('m8-8', 16.4, 20.08, 1, '', ['m8-0', 'm8-1', 'm8-9', 'm8-14']),
  hex('m8-9', 25.57, 20.08, 1, 'Fg', ['m8-1', 'm8-2', 'm8-8', 'm8-10', 'm8-15']),
  hex('m8-10', 34.76, 20.08, 1, 'D', ['m8-2', 'm8-3', 'm8-9', 'm8-15', 'm8-16']),
  hex('m8-11', 62.3, 20.08, 1, '', ['m8-5', 'm8-6', 'm8-12', 'm8-18']),
  hex('m8-12', 71.49, 20.08, 1, 'D', ['m8-6', 'm8-7', 'm8-11', 'm8-13', 'm8-18', 'm8-19']),
  hex('m8-13', 80.68, 20.08, 1, 'S', ['m8-7', 'm8-12', 'm8-19']),
  hex('m8-14', 11.81, 31.14, 1, 'Fo', ['m8-8', 'm8-20', 'm8-21']),
  hex('m8-15', 30.17, 31.14, 1, '', ['m8-9', 'm8-10', 'm8-16', 'm8-22', 'm8-23']),
  hex('m8-16', 39.35, 31.14, 1, '', ['m8-10', 'm8-15', 'm8-17', 'm8-23', 'm8-24']),
  hex('m8-17', 48.54, 31.14, 1, '', ['m8-16', 'm8-24', 'm8-25']),
  hex('m8-18', 66.9, 31.14, 1, 'Fy', ['m8-11', 'm8-12', 'm8-19', 'm8-26', 'm8-27']),
  hex('m8-19', 76.08, 31.14, 1, '', ['m8-12', 'm8-13', 'm8-18', 'm8-27', 'm8-28']),
  hex('m8-20', 7.21, 42.22, 1, 'S', ['m8-14', 'm8-21', 'm8-29']),
  hex('m8-21', 16.4, 42.22, 1, '', ['m8-14', 'm8-20', 'm8-22', 'm8-29']),
  hex('m8-22', 25.57, 42.22, 1, 'D', ['m8-15', 'm8-21', 'm8-23', 'm8-30']),
  hex('m8-23', 34.76, 42.22, 1, '', ['m8-15', 'm8-16', 'm8-22', 'm8-24', 'm8-30', 'm8-31']),
  hex('m8-24', 43.94, 42.22, 1, 'I', ['m8-16', 'm8-17', 'm8-23', 'm8-25', 'm8-31'], { entry: true }),
  hex('m8-25', 53.13, 42.22, 1, 'C', ['m8-17', 'm8-24', 'm8-26', 'm8-32'], { entry: true }),
  hex('m8-26', 62.3, 42.22, 1, '', ['m8-18', 'm8-25', 'm8-27', 'm8-32', 'm8-33']),
  hex('m8-27', 71.49, 42.22, 1, '', ['m8-18', 'm8-19', 'm8-26', 'm8-28', 'm8-33', 'm8-34']),
  hex('m8-28', 80.68, 42.22, 1, 'Fg', ['m8-19', 'm8-27', 'm8-34']),
  hex('m8-29', 11.81, 53.28, 1, 'Fy', ['m8-20', 'm8-21', 'm8-35']),
  hex('m8-30', 30.17, 53.28, 1, '', ['m8-22', 'm8-23', 'm8-31', 'm8-36', 'm8-37']),
  hex('m8-31', 39.35, 53.28, 1, 'I', ['m8-23', 'm8-24', 'm8-30', 'm8-37', 'm8-38'], { entry: true }),
  hex('m8-32', 57.71, 53.28, 1, 'C', ['m8-25', 'm8-26', 'm8-33', 'm8-39', 'm8-40'], { entry: true }),
  hex('m8-33', 66.9, 53.28, 1, '', ['m8-26', 'm8-27', 'm8-32', 'm8-34', 'm8-40', 'm8-41']),
  hex('m8-34', 76.08, 53.28, 1, 'Fb', ['m8-27', 'm8-28', 'm8-33', 'm8-41', 'm8-42']),
  hex('m8-35', 16.4, 64.35, 1, 'Fg', ['m8-29', 'm8-36', 'm8-43']),
  hex('m8-36', 25.57, 64.35, 1, '', ['m8-30', 'm8-35', 'm8-37', 'm8-43', 'm8-44']),
  hex('m8-37', 34.76, 64.35, 1, '', ['m8-30', 'm8-31', 'm8-36', 'm8-38', 'm8-44', 'm8-45']),
  hex('m8-38', 43.94, 64.35, 1, 'R', ['m8-31', 'm8-37', 'm8-39', 'm8-45', 'm8-46'], { entry: true }),
  hex('m8-39', 53.13, 64.35, 1, 'R', ['m8-32', 'm8-38', 'm8-40', 'm8-46'], { entry: true }),
  hex('m8-40', 62.3, 64.35, 1, '', ['m8-32', 'm8-33', 'm8-39', 'm8-41']),
  hex('m8-41', 71.49, 64.35, 1, 'D', ['m8-33', 'm8-34', 'm8-40', 'm8-42', 'm8-47']),
  hex('m8-42', 80.68, 64.35, 1, '', ['m8-34', 'm8-41', 'm8-47']),
  hex('m8-43', 20.99, 75.42, 1, '', ['m8-35', 'm8-36', 'm8-44', 'm8-49', 'm8-50']),
  hex('m8-44', 30.17, 75.42, 1, 'D', ['m8-36', 'm8-37', 'm8-43', 'm8-45', 'm8-50', 'm8-51']),
  hex('m8-45', 39.35, 75.42, 1, '', ['m8-37', 'm8-38', 'm8-44', 'm8-46', 'm8-51', 'm8-52']),
  hex('m8-46', 48.54, 75.42, 1, '', ['m8-38', 'm8-39', 'm8-45', 'm8-52', 'm8-53']),
  hex('m8-47', 76.08, 75.42, 1, '', ['m8-41', 'm8-42', 'm8-55']),
  hex('m8-48', 7.21, 86.49, 1, '', ['m8-49'], { choosesGoal: 'm8-g1' }),
  hex('m8-49', 16.4, 86.49, 1, '', ['m8-43', 'm8-48', 'm8-50']),
  hex('m8-50', 25.57, 86.49, 1, '', ['m8-43', 'm8-44', 'm8-49', 'm8-51']),
  hex('m8-51', 34.76, 86.49, 1, 'Fy', ['m8-44', 'm8-45', 'm8-50', 'm8-52']),
  hex('m8-52', 43.94, 86.49, 1, '', ['m8-45', 'm8-46', 'm8-51', 'm8-53']),
  hex('m8-53', 53.13, 86.49, 1, 'Fb', ['m8-46', 'm8-52', 'm8-54']),
  hex('m8-54', 62.3, 86.49, 1, '', ['m8-53', 'm8-55']),
  hex('m8-55', 71.49, 86.49, 1, '', ['m8-47', 'm8-54'], { choosesGoal: 'm8-g2' }),
  hex('m8-56', 92.25, 74.38, 1, '', [], { infinite: true, onlyWhenFull: true }),
];

const IMPACT_9: ImpactHexDef[] = [
  hex('m9-0', 16.04, 32.76, -2, 'A', ['m9-1'], { cleanAt: 2 }),
  hex('m9-1', 24.0, 40.03, -2, 'A', ['m9-0', 'm9-2', 'm9-5', 'm9-6'], { cleanAt: 2 }),
  hex('m9-2', 24.0, 54.58, -2, 'RI', ['m9-1', 'm9-3', 'm9-6'], { cleanAt: 2 }),
  hex('m9-3', 24.0, 69.11, 1, 'N', ['m9-2', 'm9-4']),
  hex('m9-4', 24.0, 83.65, 1, 'R', ['m9-3']),
  hex('m9-5', 31.96, 32.76, -2, 'A', ['m9-1', 'm9-6', 'm9-7'], { cleanAt: 2 }),
  hex('m9-6', 31.96, 47.3, -2, 'A', ['m9-1', 'm9-2', 'm9-5', 'm9-7', 'm9-8'], { cleanAt: 2 }),
  hex('m9-7', 39.94, 40.03, -2, 'A', ['m9-5', 'm9-6', 'm9-8', 'm9-11'], { cleanAt: 4 }),
  hex('m9-8', 39.94, 54.58, -2, 'RC', ['m9-6', 'm9-7', 'm9-9'], { cleanAt: 4 }),
  hex('m9-9', 39.94, 69.11, 1, 'I', ['m9-8', 'm9-10']),
  hex('m9-10', 39.94, 83.65, 1, 'R', ['m9-9']),
  hex('m9-11', 47.9, 32.76, -2, 'LL', ['m9-7', 'm9-12'], { cleanAt: 4 }),
  hex('m9-12', 55.86, 40.03, -2, 'RR', ['m9-11', 'm9-13', 'm9-16', 'm9-17'], { cleanAt: 6 }),
  hex('m9-13', 55.86, 54.58, -2, 'NN', ['m9-12', 'm9-14', 'm9-17'], { cleanAt: 6 }),
  hex('m9-14', 55.86, 69.11, 1, 'C', ['m9-13', 'm9-15']),
  hex('m9-15', 55.86, 83.65, 1, 'R', ['m9-14']),
  hex('m9-16', 63.82, 32.76, -2, 'LL', ['m9-12', 'm9-17', 'm9-18'], { cleanAt: 6 }),
  hex('m9-17', 63.82, 47.3, -2, 'A', ['m9-12', 'm9-13', 'm9-16', 'm9-18', 'm9-19'], { cleanAt: 6 }),
  hex('m9-18', 71.8, 40.03, -2, 'II', ['m9-16', 'm9-17', 'm9-19', 'm9-22', 'm9-23'], { cleanAt: 8 }),
  hex('m9-19', 71.8, 54.58, -2, 'CC', ['m9-17', 'm9-18', 'm9-20', 'm9-23'], { cleanAt: 8 }),
  hex('m9-20', 71.8, 69.11, 1, 'N', ['m9-19', 'm9-21']),
  hex('m9-21', 71.8, 83.65, 1, 'N', ['m9-20']),
  hex('m9-22', 79.76, 32.76, -2, 'AA', ['m9-18', 'm9-23'], { entry: true, cleanAt: 8 }),
  hex('m9-23', 79.76, 47.3, -2, 'IC', ['m9-18', 'm9-19', 'm9-22'], { cleanAt: 8 }),
  hex('m9-24', 10.2, 58.74, 2, '', ['m9-0'], { infinite: true, directConserve: 'always' }),
];

const IMPACT_10: ImpactHexDef[] = [
  hex('m10-0', 20.76, 16.52, 0, 'S', ['m10-1'], { entry: true, depths: [1] }),
  hex('m10-1', 30.05, 16.52, 0, 'S', ['m10-0', 'm10-2'], { depths: [1] }),
  hex('m10-2', 39.42, 16.52, 0, 'N', ['m10-1', 'm10-3'], { depths: [1] }),
  hex('m10-3', 48.62, 16.52, 0, 'N', ['m10-2', 'm10-4'], { depths: [1] }),
  hex('m10-4', 57.82, 16.52, 0, 'N', ['m10-3', 'm10-5'], { depths: [1] }),
  hex('m10-5', 67.19, 16.52, 0, 'A', ['m10-4'], { depths: [1] }),
  hex('m10-6', 20.76, 34.6, 0, 'A', ['m10-7'], { entry: true, depths: [2] }),
  hex('m10-7', 30.05, 34.6, 0, 'I', ['m10-6', 'm10-8'], { depths: [2] }),
  hex('m10-8', 39.42, 34.6, 0, 'C', ['m10-7', 'm10-9'], { depths: [2] }),
  hex('m10-9', 48.62, 34.6, 1, 'D', ['m10-8', 'm10-10'], { depths: [2] }),
  hex('m10-10', 57.82, 34.6, 1, 'D', ['m10-9'], { depths: [2] }),
  hex('m10-11', 20.76, 52.68, 0, 'A', ['m10-12'], { entry: true, depths: [3] }),
  hex('m10-12', 30.05, 52.68, 0, 'R', ['m10-11', 'm10-13'], { depths: [3] }),
  hex('m10-13', 39.42, 52.68, 1, 'S', ['m10-12', 'm10-14'], { depths: [3] }),
  hex('m10-14', 48.62, 52.68, 1, 'S', ['m10-13', 'm10-15'], { depths: [3] }),
  hex('m10-15', 57.82, 52.68, 1, 'S', ['m10-14', 'm10-16'], { depths: [3] }),
  hex('m10-16', 67.19, 52.68, 1, 'S', ['m10-15'], { depths: [3] }),
  hex('m10-17', 20.76, 70.77, 3, '', ['m10-18'], { entry: true, depths: [4] }),
  hex('m10-18', 30.05, 70.77, 2, '', ['m10-17', 'm10-19'], { depths: [4] }),
  hex('m10-19', 39.42, 70.77, 1, 'S', ['m10-18', 'm10-20'], { depths: [4] }),
  hex('m10-20', 48.62, 70.77, 1, 'S', ['m10-19', 'm10-21'], { depths: [4] }),
  hex('m10-21', 57.82, 70.77, 1, 'S', ['m10-20'], { depths: [4] }),
  hex('m10-22', 20.76, 87.64, 3, '', ['m10-23'], { entry: true, depths: [5] }),
  hex('m10-23', 30.05, 87.64, 3, '', ['m10-22', 'm10-24'], { depths: [5] }),
  hex('m10-24', 39.42, 87.64, 3, '', ['m10-23', 'm10-25'], { depths: [5] }),
  hex('m10-25', 48.62, 87.64, 2, '', ['m10-24', 'm10-26'], { depths: [5] }),
  hex('m10-26', 57.82, 87.64, 2, '', ['m10-25', 'm10-27'], { depths: [5] }),
  hex('m10-27', 67.19, 87.64, 2, '', ['m10-26'], { depths: [5] }),
  hex('m10-28', 78.59, 27.92, 1, '', ['m10-5', 'm10-10', 'm10-16'], { infinite: true, depths: [1, 2, 3] }),
  hex('m10-29', 82.24, 83.9, 2, '', ['m10-21', 'm10-27'], { infinite: true, depths: [4, 5] }),
];

type Four = [number, number, number, number];
const four = (v: Four): Record<1 | 2 | 3 | 4, number> => ({ 1: v[0], 2: v[1], 3: v[2], 4: v[3] });

function goal(
  id: string,
  title: string,
  description: string,
  lead: [number, number],
  coop: Four,
  rule: GoalRule,
  more: { vpPer?: number; coopCheck?: CoopCheck; coopMilestone?: string } & Partial<ScenarioGoalDef> = {}
): ScenarioGoalDef {
  const { vpPer, coopCheck, coopMilestone, ...rest } = more;
  const thresholds = four(coop);
  return {
    id,
    title,
    description,
    metric: 'rule',
    firstBonus: lead[0],
    secondBonus: lead[1],
    coopThresholds: thresholds,
    scoring: { rule, vpPer, coopCheck, coopMilestone, coopThresholds: thresholds },
    ...rest,
  };
}

const IMPACT_HEX_WIDTH = 8.4;

export const PRINTED_MISSIONS: ScenarioDef[] = [
  {
    id: 'mission-4',
    number: 4,
    name: 'Mission 4: Better Than You Found It',
    subtitle: 'Protect habitats at every depth and on both edges of the ocean.',
    columns: 5,
    startingZones: [
      { col: 1, depth: 1, zoneId: 'random' },
      { col: 2, depth: 1, zoneId: 'sea-star' },
      { col: 3, depth: 1, zoneId: 'dying-reef' },
      { col: 2, depth: 2, zoneId: 'looking-glass' },
    ],
    launchZoneId: 'sea-star',
    coopImpactThresholds: four([20, 35, 50, 70]),
    impactHexes: IMPACT_4,
    goals: [
      goal('m4-g1', 'Goal 1: Protected Habitats', '1 VP per Conservation disc at depths 1/2/3 (+6 / +3 leader)', [6, 3], [7, 11, 15, 18], {
        kind: 'count', per: 'disc', sites: ['conserve'], depths: [1, 2, 3],
      }),
      goal('m4-g2', 'Goal 2: Broaden Your Horizons', '1 VP per disc or Vessel in columns A and E (+7 / +4 leader)', [7, 4], [10, 14, 18, 22], {
        kind: 'count', per: 'disc', vessels: true, cols: [0, 4],
      }),
      goal('m4-g3', 'Goal 3: Discover the Ocean Floor', '1 VP per disc at depths 4/5 (+4 / +2 leader)', [4, 2], [5, 9, 12, 14], {
        kind: 'count', per: 'disc', depths: [4, 5],
      }),
    ],
    printed: {
      rules: [
        'Once per zone (for all players together), an Impact gained directly from a Conserve there may go in the pink 3 VP hex.',
      ],
      impactBoard: { aspect: 1.3904, hexWidth: IMPACT_HEX_WIDTH },
    },
  },
  {
    id: 'mission-5',
    number: 5,
    name: 'Mission 5: Fallen Star',
    subtitle: 'A wide, shallow ocean: seven columns, three depths.',
    columns: 7,
    startingZones: [
      { col: 0, depth: 1, zoneId: 'atoll' },
      { col: 1, depth: 1, zoneId: 'calm-seas' },
      { col: 2, depth: 1, zoneId: 'random' },
      { col: 3, depth: 1, zoneId: 'random' },
      { col: 0, depth: 2, zoneId: 'ledge-elevator' },
    ],
    launchZoneId: 'any-depth-1',
    coopImpactThresholds: four([15, 30, 45, 60]),
    impactHexes: IMPACT_5,
    goals: [
      goal('m5-g1', 'Goal 1: Search the Near Shallows', '1 VP per Sonar disc or Vessel in columns A and B (+2 / +1 leader)', [2, 1], [7, 11, 14, 16], {
        kind: 'count', per: 'disc', sites: ['sonar'], vessels: true, cols: [0, 1],
      }),
      goal('m5-g2', 'Goal 2: Journal the Distant Shoals', '1 VP per Journal disc or Vessel in columns E, F and G (+2 / +1 leader)', [2, 1], [6, 11, 15, 18], {
        kind: 'count', per: 'disc', sites: ['journal'], vessels: true, cols: [4, 5, 6],
      }),
      goal('m5-g3', 'Goal 3: Restore Habitats', '1 VP per Conservation disc at depths 2/3 (+4 / +2 leader)', [4, 2], [8, 13, 16, 18], {
        kind: 'count', per: 'disc', sites: ['conserve'], depths: [2, 3],
      }),
    ],
    printed: {
      rules: [
        'Seven columns. Depths 4 and 5 are not used.',
        'Every Vessel may launch at any depth-1 zone. Pick your first Launch zone in turn order.',
        'The Impact board is two dolphins. All your markers go on one of them: your first marker decides which.',
      ],
      impactBoard: { aspect: 1.4084, hexWidth: IMPACT_HEX_WIDTH },
      removeDepths: [4, 5],
      chooseInitialLaunch: true,
      laterLaunchAnywhere: true,
      oneGroupPerPlayer: true,
    },
  },
  {
    id: 'mission-6',
    number: 6,
    name: 'Mission 6: Star Search',
    subtitle: 'Search the whole ocean and find the Fallen Star.',
    columns: 5,
    startingZones: [
      { col: 0, depth: 1, zoneId: 'atoll' },
      { col: 2, depth: 1, zoneId: 'remote-anchorage' },
      { col: 4, depth: 1, zoneId: 'calm-seas' },
      { col: 0, depth: 2, zoneId: 'ledge-elevator' },
      { col: 2, depth: 2, zoneId: 'resupply-modules' },
      { col: 4, depth: 2, zoneId: 'shipwreck' },
    ],
    launchZoneId: 'any-depth-1',
    coopImpactThresholds: four([15, 25, 35, 45]),
    impactHexes: IMPACT_6,
    goals: [
      goal('m6-g1', 'Goal 1: Investigate the Ocean', '1 VP per zone at depths 2/3/4 where you have a disc (+4 / +2 leader)', [4, 2], [8, 10, 11, 12], {
        kind: 'count', per: 'zone', depths: [2, 3, 4],
      }, { coopCheck: 'distinct-zones' }),
      goal('m6-g2', 'Goal 2: Scour Every Sector', '1 VP per zone you discovered; +2 VP each for most in depth 3, depth 4, depth 5, column B and column D', [0, 0], [17, 19, 22, 24], {
        kind: 'discovered',
      }, {
        coopCheck: 'ocean-zones',
        majorities: [
          { depth: 3, vp: 2 },
          { depth: 4, vp: 2 },
          { depth: 5, vp: 2 },
          { col: 1, vp: 2 },
          { col: 3, vp: 2 },
        ],
      }),
      goal('m6-g3', 'Goal 3: Find the Fallen Star', 'The player who discovers the Fallen Star gains 3 VP and picks Conservation or Journal: 1 VP per disc of that type for everyone', [0, 0], [5, 5, 4, 4], {
        kind: 'milestone', key: 'discover-zone:fallen-star',
      }, {
        coopCheck: 'by-round',
        coopMilestone: 'discover-zone:fallen-star',
        chooserVp: 3,
        options: [
          {
            id: 'conserve',
            label: 'Conservation',
            description: '1 VP per Conservation disc',
            rule: { kind: 'count', per: 'disc', sites: ['conserve'] },
            coopThresholds: four([5, 5, 4, 4]),
            coopCheck: 'by-round',
            coopMilestone: 'discover-zone:fallen-star',
          },
          {
            id: 'journal',
            label: 'Journal',
            description: '1 VP per Journal disc',
            rule: { kind: 'count', per: 'disc', sites: ['journal'] },
            coopThresholds: four([5, 5, 4, 4]),
            coopCheck: 'by-round',
            coopMilestone: 'discover-zone:fallen-star',
          },
        ],
      }),
    ],
    printed: {
      rules: [
        'Every Vessel may launch at any depth-1 zone. Pick your first Launch zone in turn order.',
        'Once you have an Impact marker, each Impact moves one of your markers to an adjacent empty hex and gives that hex’s reward.',
        'Scoring hexes are closed until the Fallen Star is discovered. A marker in the same column as the Fallen Star is worth 2 VP more.',
        'You may start a new marker only if each of yours has no legal move or is in the deepest empty scoring hex of its column.',
      ],
      impactBoard: { aspect: 1.7441, hexWidth: IMPACT_HEX_WIDTH },
      shuffleIn: { zoneId: 'fallen-star', depth: 5, where: 'top4-for-1-2p' },
      chooseInitialLaunch: true,
      laterLaunchAnywhere: true,
      movingMarkers: true,
      columnBonus: { zoneId: 'fallen-star', vp: 2 },
      markDiscoveries: true,
      discovererChoosesGoal: { zoneId: 'fallen-star', goalId: 'm6-g3' },
    },
  },
  {
    id: 'mission-7',
    number: 7,
    name: 'Mission 7: Recover the Fallen Star',
    subtitle: 'Build a chain down column C and bring the Fallen Star home.',
    columns: 5,
    startingZones: [
      { col: 2, depth: 1, zoneId: 'remote-anchorage' },
      { col: 2, depth: 2, zoneId: 'resupply-modules' },
      { col: 2, depth: 3, zoneId: 'random' },
      { col: 2, depth: 4, zoneId: 'random' },
      { col: 2, depth: 5, zoneId: 'fallen-star' },
    ],
    launchZoneId: 'remote-anchorage',
    coopImpactThresholds: four([40, 45, 55, 70]),
    impactHexes: IMPACT_7,
    goals: [
      goal('m7-g1', 'Goal 1: The Chain', '2 VP per zone in column C with your disc or Vessel (+2 / +1 leader)', [2, 1], [5, 5, 5, 5], {
        kind: 'count', per: 'zone', vessels: true, cols: [2],
      }, { vpPer: 2, coopCheck: 'shared-zones' }),
      goal('m7-g2', 'Goal 2: The Impact', '1 VP per Conservation or Journal disc in columns A, B, D and E (+6 / +3 leader)', [6, 3], [8, 13, 17, 20], {
        kind: 'count', per: 'disc', sites: ['conserve', 'journal'], cols: [0, 1, 3, 4],
      }),
      goal('m7-g3', 'Goal 3: The Recovery', '4 VP for the most markers in the Rescue Grid, 2 VP for second', [4, 2], [6, 6, 5, 4], {
        kind: 'impact-group', group: 'rescue',
      }, { vpPer: 0, coopCheck: 'by-round', coopMilestone: 'group-full:rescue' }),
    ],
    printed: {
      rules: [
        'Later Vessels may launch at any depth-1 zone.',
        'Only Impact gained directly from the Fallen Star zone may go in the Rescue Grid. It may also go in the main grid.',
      ],
      impactBoard: { aspect: 1.2136, hexWidth: 9.4 },
      laterLaunchAnywhere: true,
    },
  },
  {
    id: 'mission-8',
    number: 8,
    name: 'Mission 8: New Horizons',
    subtitle: 'Decide during play what this mission is about.',
    columns: 5,
    startingZones: [
      { col: 0, depth: 1, zoneId: 'sea-star' },
      { col: 1, depth: 1, zoneId: 'random' },
      { col: 2, depth: 1, zoneId: 'random' },
      { col: 3, depth: 1, zoneId: 'random' },
      { col: 4, depth: 1, zoneId: 'random' },
    ],
    launchZoneId: 'sea-star',
    coopImpactThresholds: four([25, 40, 55, 70]),
    impactHexes: IMPACT_8,
    goals: [
      goal('m8-g1', 'Goal 1: Near or Far', 'Near or Far is chosen at the Goal 1 hex. No marker there, no scoring. (+2 / +1 leader)', [2, 1], [8, 10, 12, 13], {
        kind: 'count', per: 'zone',
      }, {
        options: [
          {
            id: 'near',
            label: 'Near',
            description: '1 VP per zone with your discs in the Sea Star’s column and leftward',
            rule: { kind: 'count', per: 'zone', fromZone: { zoneId: 'sea-star', side: 'left' } },
            coopThresholds: four([8, 10, 12, 13]),
            coopCheck: 'distinct-zones',
          },
          {
            id: 'far',
            label: 'Far',
            description: '1 VP per zone with your discs in the Sea Star’s column and rightward',
            rule: { kind: 'count', per: 'zone', fromZone: { zoneId: 'sea-star', side: 'right' } },
            coopThresholds: four([8, 10, 12, 13]),
            coopCheck: 'distinct-zones',
          },
        ],
      }),
      goal('m8-g2', 'Goal 2: Shallow or Deep', 'Shallow or Deep is chosen at the Goal 2 hex. No marker there, no scoring. (+2 / +1 leader)', [2, 1], [12, 14, 17, 20], {
        kind: 'count', per: 'disc',
      }, {
        options: [
          {
            id: 'shallow',
            label: 'Shallow',
            description: '1 VP per disc at depths 2/3',
            rule: { kind: 'count', per: 'disc', depths: [2, 3] },
            coopThresholds: four([12, 14, 17, 20]),
          },
          {
            id: 'deep',
            label: 'Deep',
            description: '1 VP per disc at depths 4/5',
            rule: { kind: 'count', per: 'disc', depths: [4, 5] },
            coopThresholds: four([5, 9, 12, 14]),
          },
        ],
      }),
      goal('m8-g3', 'Goal 3: Narrow or Broad', 'Narrow or Broad is chosen at the Goal 3 hex. No marker there, no scoring. (+2 / +1 leader)', [2, 1], [6, 5, 5, 4], {
        kind: 'best-field',
      }, {
        options: [
          {
            id: 'narrow',
            label: 'Narrow',
            description: '1 VP per Field symbol of your most-owned type',
            rule: { kind: 'best-field' },
            coopThresholds: four([6, 5, 5, 4]),
            coopCheck: 'each-player',
          },
          {
            id: 'broad',
            label: 'Broad',
            description: '3 VP per set of all four Field symbols',
            rule: { kind: 'field-sets' },
            vpPer: 3,
            coopThresholds: four([2, 3, 5, 7]),
          },
        ],
      }),
    ],
    printed: {
      rules: [
        'A marker in a Goal hex picks how that goal scores, for all players. A goal with an empty hex does not score.',
        'Each marker in your second-largest cluster is worth 1 VP more.',
        'The infinite hex opens once every other hex is taken. It is never part of a cluster.',
        'Field hexes count as Field symbols you own.',
        'If the Looking Glass is discovered, it goes directly below the Sea Star. A zone already there is moved first.',
      ],
      impactBoard: { aspect: 1.392, hexWidth: IMPACT_HEX_WIDTH },
      shuffleStartColumns: true,
      shuffleIn: { zoneId: 'looking-glass', depth: 2, where: 'all' },
      placeBelow: { zoneId: 'looking-glass', below: 'sea-star' },
      secondClusterVp: 1,
    },
  },
  {
    id: 'mission-9',
    number: 9,
    name: 'Mission 9: The Spill',
    subtitle: 'Lead the cleanup before the oil spreads.',
    columns: 6,
    startingZones: [
      { col: 2, depth: 1, zoneId: 'oil-rig' },
      { col: 3, depth: 1, zoneId: 'sea-star' },
      { col: 2, depth: 2, zoneId: 'whale-calving' },
      { col: 3, depth: 2, zoneId: 'looking-glass' },
    ],
    launchZoneId: 'sea-star',
    coopImpactThresholds: four([20, 30, 45, 60]),
    impactHexes: IMPACT_9,
    goals: [
      goal('m9-g1', 'Goal 1: Lead the Recovery Effort', 'VP equal to your Cleanup progress (+2 / +1 leader)', [2, 1], [6, 11, 15, 18], {
        kind: 'cleanup',
      }),
      goal('m9-g2', 'Goal 2: Contain the Spill', '1 VP per disc or Vessel at depth 1 (+5 / +3 leader)', [5, 3], [14, 18, 22, 26], {
        kind: 'count', per: 'disc', vessels: true, depths: [1],
      }),
      goal('m9-g3', 'Goal 3: Protect Habitats', '1 VP per Conservation disc at depths 2/3/4 (+4 / +2 leader)', [4, 2], [9, 12, 14, 16], {
        kind: 'count', per: 'disc', sites: ['conserve'], depths: [2, 3, 4],
      }),
    ],
    printed: {
      rules: [
        'Six columns. Depth 5 is not used.',
        'Your first Conserve in each zone uses an Impact marker, not a Staging disc, and moves you 1 step on the Cleanup track.',
        'Depth 3 opens when any player reaches Cleanup 2, depth 4 at Cleanup 5.',
        'Polluted hexes are worth −2 VP. They are worth 0 for you once your Cleanup reaches the check mark of their column.',
        'Impact gained directly from a Conserve may go straight to the infinite hex.',
      ],
      impactBoard: { aspect: 1.581, hexWidth: IMPACT_HEX_WIDTH },
      removeDepths: [5],
      discoverLocks: [
        { depth: 3, cleanup: 2 },
        { depth: 4, cleanup: 5 },
      ],
      cleanup: {
        max: 8,
        spots: [16.2, 24.15, 32.09, 40.02, 47.97, 55.9, 63.84, 71.78, 79.72].map((x) => ({ x, y: 7.14 })),
      },
    },
  },
  {
    id: 'mission-10',
    number: 10,
    name: 'Mission 10: The Deepest Sea',
    subtitle: 'Race to the bottom: deeper work makes deeper impact.',
    columns: 5,
    startingZones: [
      { col: 1, depth: 1, zoneId: 'random' },
      { col: 2, depth: 1, zoneId: 'sea-star' },
      { col: 3, depth: 1, zoneId: 'random' },
      { col: 2, depth: 2, zoneId: 'looking-glass' },
    ],
    launchZoneId: 'sea-star',
    coopImpactThresholds: four([30, 45, 60, 75]),
    impactHexes: IMPACT_10,
    goals: [
      goal('m10-g1', 'Goal 1: Discover the Bottom', '4 VP for the first player to discover a depth-5 zone, 2 VP for the second player', [4, 2], [4, 4, 4, 4], {
        kind: 'milestone', key: 'discover-depth:5',
      }, { vpPer: 0, coopCheck: 'by-round', coopMilestone: 'discover-depth:5' }),
      goal('m10-g2', 'Goal 2: Reach the Floor', '4 VP for the first player to Travel to depth 5, 3 VP for the second player', [4, 3], [5, 5, 4, 4], {
        kind: 'milestone', key: 'travel-depth:5',
      }, { vpPer: 0, coopCheck: 'by-round', coopMilestone: 'travel-depth:5' }),
      goal('m10-g3', 'Goal 3: Journal the Abyss', '1 VP per Journal disc at depths 4/5 (+7 / +4 leader)', [7, 4], [6, 8, 9, 10], {
        kind: 'count', per: 'disc', sites: ['journal'], depths: [4, 5],
      }),
    ],
    printed: {
      rules: [
        'The Impact board has one row per depth. An Impact goes in the row of the depth of the zone where you gained it.',
        'An Impact that does not come from a zone goes in the row of any depth where you have a Vessel.',
      ],
      impactBoard: { aspect: 1.3761, hexWidth: IMPACT_HEX_WIDTH },
    },
  },
];
