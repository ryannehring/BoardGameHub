/** A place on the picture of a zone, in percent of its width and height */
export type Spot = readonly [number, number];

/** Where the printed circles are, by zone and space. `dive` is the pile of Dive tokens. */
const SPOTS: Record<string, Record<string, Spot>> = {
  'sea-star': { s1: [21.5, 86.5], s2: [35.6, 86.5], s3: [49.8, 86.5], j1: [23.2, 32.4], j2: [79.5, 40.3], dive: [81.8, 80.9] },
  'volcanic-island': { s1: [33.2, 81.6], s2: [47.4, 81.6], j1: [17.9, 52.7], j2: [47.3, 46.2], dive: [71.8, 80] },
  'dying-reef': { c1: [16, 40.6], c2: [42.9, 47.3], c3: [16, 81.4], c4: [47.7, 84.6], c5: [73.2, 81.4], j1: [83.2, 42.4] },
  'kelp-forest': { c1: [16.9, 41.7], c2: [34.5, 68.8], dive: [57.7, 70.2] },
  'remote-anchorage': { s1: [43.5, 78.6], s2: [57.7, 78.6], s3: [71.8, 78.6], s4: [86, 78.6], j1: [16.3, 69.5] },
  'oil-rig': { c1: [12.9, 77.6], c2: [40.5, 86.9], c3: [75.8, 86.9], c4: [88.5, 59] },
  'calm-seas': { s1: [26.3, 68.8], s2: [40.5, 68.8], s3: [67.1, 83.7], s4: [81.3, 83.7], j1: [81.3, 47.8] },
  atoll: { s1: [55.6, 76.5], s2: [69.7, 76.5], dive: [18.2, 73.2] },
  'looking-glass': { s1: [48.1, 84.1], s2: [62.1, 84.1], s3: [76.3, 84.1], s4: [90.3, 84.1], j1: [47.4, 39.2], j2: [14.5, 71.8] },
  'dolphin-pods': { c1: [15.8, 38.5], c2: [43.2, 45], c3: [74.4, 44.1], c4: [33.5, 86], dive: [64.4, 80.2] },
  'sunken-ruins': { s1: [70.3, 41.3], s2: [84.5, 41.3], dive: [36.3, 62.9] },
  'resupply-modules': { s1: [22.6, 40.8], s2: [36.8, 40.8], s3: [51, 40.8], s4: [38.2, 71.6], s5: [52.3, 71.6], s6: [66.5, 71.6] },
  shipwreck: { s1: [18.7, 41.5], s2: [32.7, 41.5], dive: [63.7, 76.5] },
  'whale-calving': { c1: [11.6, 35.7], c2: [29, 57.1], c3: [51, 43.8], c4: [55.8, 83.7], c5: [80.2, 85.8], c6: [89.5, 46.2], j1: [12.6, 83.4] },
  'ledge-elevator': { s1: [17.1, 71.1], s2: [31.1, 71.1], s3: [45.3, 71.1], j1: [22.4, 35.7], dive: [86.6, 77.6] },
  'sea-turtle-migration': { c1: [17.9, 47.8], c2: [51.5, 63.9], c3: [86, 76] },
  'jellyfish-bloom': { c1: [47.7, 42], c2: [29.5, 77.6], j1: [63.1, 80.2] },
  vortex: { s1: [19.4, 35], s2: [30.6, 76.7], s3: [44.8, 76.7], s4: [69.7, 84.8], s5: [83.9, 84.8] },
  'thermal-vents': { j1: [18.5, 72.3], j2: [66, 74.6], dive: [42.7, 68.3] },
  'deepwater-shark': { dive: [60.6, 73.9] },
  'rift-valley': { s1: [19.5, 71.6], s2: [33.5, 71.3], s3: [47.7, 71.3], s4: [61.8, 71.3], s5: [76, 71.6], j1: [58.5, 43.1] },
  'coldwater-reef': { c1: [12.1, 50.6], c2: [21.1, 84.8], c3: [52.4, 86.9], c4: [85, 83], j1: [46.3, 41], j2: [67.3, 40.8] },
  'bioluminescent-fauna': { d1: [22.1, 62], d2: [70.2, 59.4] },
  'continental-shelf': { j1: [12.7, 70.9], j2: [47.1, 77.2], dive: [80.5, 80] },
  'colossal-squid': { c1: [64.7, 43.8], c2: [88.5, 80.2], j1: [18.4, 38], dive: [24.8, 77.9] },
  'brine-pool': { dive: [50, 57.6] },
  'sponge-gardens': { j1: [16.5, 45.5], j2: [42.4, 55], j3: [83.5, 42.9] },
  seamount: { c1: [14.2, 49], c2: [38.9, 44.1], c3: [36.1, 81.8], dive: [78.2, 55] },
  'whale-fall': { c1: [11.6, 54.8], c2: [48.2, 52.9], c3: [90.3, 44.8], j1: [28.7, 39.2], j2: [74, 65.5] },
  'abyssal-plain': { s1: [19.7, 80], s2: [33.7, 80] },
  'scaly-foot-snails': { j1: [19.2, 48], j2: [65.5, 69], j3: [80.2, 51.7], dive: [43.1, 73.4] },
  'abyssal-trench': { s1: [19.4, 41.5], s2: [33.4, 41.5], s3: [47.6, 41.5], s4: [61.8, 41.7], s5: [75.8, 41.5], s6: [90, 41.7] },
  'black-smoker': { j1: [70, 41], j2: [83.9, 72.5], dive: [20.2, 55.2] },
  'seafloor-restoration': { c1: [13.4, 55.5], c2: [47.9, 49.7], c3: [84, 54.1], c4: [22.4, 85.8], c5: [51.1, 86.2], c6: [79.2, 85.5] },
  'cave-system': { c1: [23.4, 81.6], j1: [50.2, 24], j2: [66, 54.8], d1: [76.6, 19.6], d2: [13.4, 47.8], d3: [86.6, 76.7] },
  'carbonate-spires': { s1: [39.5, 85.5], s2: [53.5, 85.5], j1: [27.1, 49.4], j2: [55, 38.7], j3: [81.6, 42], j4: [80.2, 85.5] },
  'fallen-star': { s1: [75.6, 38.5], s2: [89.8, 38.5], c1: [9.8, 37.1], c2: [12.3, 76], j1: [27.4, 45.2], j2: [87.7, 69], dive: [54.7, 57.6] },
};

/** Matches from before the printed zones have a few spaces that the pictures do not show: those go along the bottom. */
export function spotOf(zoneId: string, siteId: string, index = 0): Spot {
  return SPOTS[zoneId.replace(/-printed$/, '')]?.[siteId] ?? [12 + (index % 6) * 15, 90];
}

/** The submarines lie in the printed dock, side by side, and closer together when there are many. On a small map they are drawn larger, in rows of three from `firstRow` on. */
export function dockSpots(count: number, firstRow?: number): Spot[] {
  if (firstRow !== undefined) return Array.from({ length: count }, (_, i) => [((i % 3) + 0.5) * (100 / Math.min(3, count)), firstRow + 30 * Math.floor(i / 3)] as const);
  const step = Math.min(15, 43 / Math.max(1, count - 1));
  return Array.from({ length: count }, (_, i) => [48 + i * step, 18.5] as const);
}
