import type { AttributeId, Reward, ZoneDef } from './types';

/*
 * Ocean Zones as printed on the 37 boards of the base box (checked against the retail TTS mod
 * scans and the official "Ocean Board Special Rule Clarifications" sheet).
 * They are built from the first data set of this game (now LEGACY_ZONES in data.ts, still used by
 * Missions 1-3 games created before the fix) plus the corrections below.
 */

const a = (attr: AttributeId, n = 1): Reward => ({ kind: 'attr', attr, n });
const res = (n: number): Reward => ({ kind: 'research', n });
const imp = (n = 1): Reward => ({ kind: 'impact', n });
const disc = (n = 1): Reward => ({ kind: 'disc', n });

/** Saves of Missions 4-10 from before the fix name corrected zones "<id>-printed" */
export const PRINTED_SUFFIX = '-printed';

/** Changes on top of the legacy zone with the same id */
const PRINTED_CHANGES: Record<string, (base: ZoneDef) => Partial<ZoneDef>> = {
  atoll: () => ({ discoveryBonus: [a('inspiration'), disc()] }),
  'dolphin-pods': () => ({
    conserveSites: [
      { id: 'c1', cost: 4, rewards: [a('coordination'), imp()] },
      { id: 'c2', cost: 2, rewards: [a('inspiration')] },
      { id: 'c3', cost: 3, rewards: [imp(), a('inspiration')] },
      { id: 'c4', cost: 1, rewards: [a('inspiration')] },
    ],
  }),
  'sunken-ruins': () => ({
    travelWhenDiveEmpty: true,
    specialRule: 'When the last Dive token is taken, each player with a Vessel here may Travel from here.',
  }),
  'resupply-modules': () => ({ discoveryBonus: [a('coordination'), a('ingenuity')] }),
  shipwreck: () => ({
    discoveryBonus: [a('inspiration'), a('ingenuity')],
    diveCount: 8,
    diveKeepOneOfTwo: true,
    specialRule: 'A Dive here reveals two Dive tokens. Keep one and discard the other.',
  }),
  'whale-calving': () => ({
    links: [
      { a: 'c1', b: 'c2', rewards: [a('reputation')] },
      { a: 'c3', b: 'c4', rewards: [imp()] },
      { a: 'c5', b: 'c6', rewards: [a('inspiration')] },
    ],
    conserveAgainWithDiscIn: 'j1',
    specialRule: 'With your disc in the Journal site, each time you Conserve here you may Conserve here once more.',
  }),
  'ledge-elevator': () => ({ links: [{ a: 's2', b: 's3', rewards: [a('ingenuity')] }] }),
  'sea-turtle-migration': () => ({
    travelAfterConserve: true,
    specialRule: 'After you Conserve here, you may Travel from this zone.',
  }),
  'jellyfish-bloom': () => ({
    discoveryBonus: [a('coordination', 2)],
    leaveBonus: { discIn: ['c1', 'c2', 'j1'], rewards: [imp()] },
    specialRule: 'With your disc in any site here, you gain 1 Impact each time you Travel from here.',
  }),
  vortex: (base) => ({
    sonarTracks: base.sonarTracks.map((t) =>
      t.id === 'st1' ? { ...t, spaces: [{ id: 's1', discover: [3, 3], ignoreAbove: true }] } : t
    ),
    specialRule:
      'The depth-3 Sonar may place a zone without a depth-2 zone above it. Travel from here counts your Tech level as 1 higher.',
  }),
  'thermal-vents': () => ({
    diveBonus: [],
    diveResearchPerDiscIn: ['j1', 'j2'],
    specialRule: 'A Dive here gives 1 Research for each of your discs in the two Journal sites.',
  }),
  'rift-valley': () => ({
    discoveryBonus: [a('coordination'), a('ingenuity')],
    links: [
      { a: 's2', b: 's4', rewards: [res(1)] },
      { a: 's5', b: 'j1', rewards: [a('reputation')] },
    ],
  }),
  'bioluminescent-fauna': () => ({
    diveBonus: [],
    diveSites: [
      { id: 'd1', count: 3, bonus: [res(1)] },
      { id: 'd2', count: 3, bonus: [disc()] },
    ],
    specialRule: 'Two dive sites with 3 tokens each. One also gives 1 Research, the other 1 Staging disc.',
  }),
  seamount: () => ({
    diveBonusNeedsDiscIn: ['c1', 'c2', 'c3'],
    specialRule: 'With your disc in any Conservation site here, a Dive also advances your lowest attribute by 1.',
  }),
  'abyssal-plain': () => ({
    sonarTracks: [
      {
        id: 'st1',
        spaces: [
          { id: 's1', discover: [5, 5], ignoreAbove: true },
          { id: 's2', discover: [5, 5], ignoreAbove: true },
        ],
      },
    ],
    specialRule: 'Sonar here may place a depth-5 zone without a depth-4 zone above it.',
  }),
  'scaly-foot-snails': () => ({
    diveBonus: [{ kind: 'freeAction', action: 'journal', here: true }],
    specialRule: 'A Dive here also gives a free Journal action in this zone.',
  }),
  'abyssal-trench': () => ({
    arrivalBonus: [{ kind: 'freeAction', action: 'sonar', here: true }],
    oneVesselPerPlayer: true,
    specialRule: 'Arriving gives a free Sonar action in this zone. Each player may have only one Vessel here.',
  }),
  'black-smoker': () => ({
    discoveryBonus: [a('reputation'), a('ingenuity', 2)],
    diveBonus: [{ kind: 'freeAction', action: 'travel', here: true, notToDepth: 5 }],
    specialRule: 'A Dive here also lets you Travel from here, but not to a depth-5 zone.',
  }),
  'seafloor-restoration': () => ({
    arrivalBonus: [{ kind: 'freeAction', action: 'conserve', here: true }],
    specialRule: 'Arriving gives a free Conserve action in this zone.',
  }),
};

const NEW_ZONES: ZoneDef[] = [
  {
    id: 'cave-system',
    name: 'Submerged Cave System',
    depth: 2,
    discoveryBonus: [a('coordination'), a('ingenuity')],
    arrivalBonus: [],
    diveCount: 4,
    noVessels: true,
    siteSides: { d1: 'up', j1: 'up', d2: 'left', c1: 'left', j2: 'right', d3: 'right' },
    diveSites: [
      { id: 'd1', count: 2 },
      { id: 'd2', count: 1 },
      { id: 'd3', count: 1 },
    ],
    sonarTracks: [],
    conserveSites: [{ id: 'c1', cost: 2, rewards: [a('ingenuity')] }],
    journalSites: [
      { id: 'j1', field: 'blue' },
      { id: 'j2', field: 'green' },
    ],
    links: [
      { a: 'c1', b: 'j1', rewards: [a('reputation')] },
      { a: 'j1', b: 'j2', rewards: [a('ingenuity')] },
      { a: 'c1', b: 'j2', rewards: [a('inspiration')] },
    ],
    specialRule:
      'Vessels cannot enter or cross the caves. Use the upper cave with a Vessel in the zone above, the left cave from the zone to the left and the right cave from the zone to the right.',
  },
  {
    id: 'carbonate-spires',
    name: 'Carbonate Spires',
    depth: 3,
    discoveryBonus: [a('reputation', 2)],
    arrivalBonus: [res(1)],
    sonarTracks: [
      {
        id: 'st1',
        spaces: [
          { id: 's1', discover: [3, 5] },
          { id: 's2', discover: [3, 5] },
        ],
      },
    ],
    conserveSites: [],
    journalSites: [
      { id: 'j1', field: 'blue' },
      { id: 'j2', field: 'brown' },
      { id: 'j3', field: 'green' },
      { id: 'j4', field: 'yellow' },
    ],
    links: [
      { a: 'j1', b: 'j2', rewards: [a('reputation')] },
      { a: 'j2', b: 'j3', rewards: [a('reputation')] },
      { a: 'j3', b: 'j4', rewards: [a('reputation')] },
      { a: 'j1', b: 's1', rewards: [res(1)] },
      { a: 's2', b: 'j4', rewards: [res(1)] },
    ],
  },
  {
    id: 'fallen-star',
    name: 'Fallen Star',
    depth: 5,
    missionOnly: true,
    discoveryBonus: [a('reputation'), a('ingenuity'), imp()],
    arrivalBonus: [res(2)],
    diveCount: 4,
    diveBonus: [imp()],
    sonarTracks: [
      {
        id: 'st1',
        spaces: [
          { id: 's1', rewards: [a('inspiration'), imp()] },
          { id: 's2', rewards: [a('inspiration'), imp()] },
        ],
      },
    ],
    conserveSites: [
      { id: 'c1', cost: 6, rewards: [a('reputation'), imp(2)] },
      { id: 'c2', cost: 6, rewards: [a('coordination'), imp(2)] },
    ],
    journalSites: [
      { id: 'j1', field: 'green', rewards: [imp()] },
      { id: 'j2', field: 'brown', rewards: [imp()] },
    ],
    links: [
      { a: 'c1', b: 'j1', rewards: [a('reputation')] },
      { a: 'c1', b: 'c2', rewards: [a('inspiration')] },
      { a: 'c2', b: 'j1', rewards: [a('coordination')] },
      { a: 's2', b: 'j2', rewards: [disc()] },
    ],
    specialRule: 'Each Dive here also gives 1 Impact. Each Journal published here also gives 1 Impact.',
  },
];

/** Boards that are not among the 37 zones of the base box */
const NOT_IN_BASE_BOX = new Set(['research-rover']);

/** All zones of the base box as printed, under their plain ids */
export function buildPrintedZones(legacy: ZoneDef[]): ZoneDef[] {
  const all = legacy
    .filter((z) => !NOT_IN_BASE_BOX.has(z.id))
    .map((z) => {
      const change = PRINTED_CHANGES[z.id];
      return change ? { ...z, ...change(z) } : z;
    });
  return [...all, ...NEW_ZONES];
}

/** Ids of the zones whose printed data differs from the legacy data */
export const CORRECTED_ZONE_IDS: ReadonlySet<string> = new Set(Object.keys(PRINTED_CHANGES));
