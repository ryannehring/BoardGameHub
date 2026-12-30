import { PRINTED_MISSIONS } from './printedMissions';
import { PRINTED_SUFFIX, buildPrintedZones } from './printedZones';
import type {
  AttributeId,
  BonusGoalDef,
  DiveTokenDef,
  EndeavorState,
  FactionId,
  FieldSymbol,
  JournalDef,
  Reward,
  ScenarioDef,
  SetbackDef,
  SpecialistDef,
  ZoneDef,
} from './types';

export const FACTIONS: FactionId[] = ['sharks', 'rangers', 'clearwater', 'octopus'];

export const FACTION_META: Record<FactionId, { name: string; color: string }> = {
  sharks: { name: 'Sand Sharks', color: '#f0be35' },
  rangers: { name: 'Reef Rangers', color: '#ef534a' },
  clearwater: { name: 'Clearwater', color: '#d9e6f0' },
  octopus: { name: 'Octopus Inc.', color: '#b474e8' },
};

/** Ocean column letters, up to the 7 columns of mission 5 */
export const COLUMN_LETTERS = 'ABCDEFG';

export const ATTRIBUTES: AttributeId[] = ['reputation', 'inspiration', 'coordination', 'ingenuity'];

export const ATTR_META: Record<AttributeId, { name: string; color: string }> = {
  reputation: { name: 'Reputation', color: '#e58a55' },
  inspiration: { name: 'Inspiration', color: '#69bd69' },
  coordination: { name: 'Coordination', color: '#e6c04c' },
  ingenuity: { name: 'Ingenuity', color: '#56aee0' },
};

export const FIELD_META: Record<FieldSymbol, { name: string; color: string }> = {
  blue: { name: 'Oceanography', color: '#7fb8da' },
  yellow: { name: 'Ecology', color: '#e3bf4f' },
  brown: { name: 'Marine Tech', color: '#c79a7a' },
  green: { name: 'Conservation', color: '#9cbc62' },
};

/** Official level brackets for spaces 0..12 on all 4 tracks */
export const TRACK_LEVEL = [1, 1, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5] as const;

/** Official VP brackets for spaces 0..12 on all 4 tracks */
export const TRACK_VP = [0, 0, 2, 2, 4, 4, 4, 7, 7, 7, 10, 10, 10] as const;

export function attributeLevel(value: number): number {
  const clamped = Math.max(0, Math.min(12, value));
  return TRACK_LEVEL[clamped] ?? 1;
}

export function attributeVp(value: number): number {
  const clamped = Math.max(0, Math.min(12, value));
  return TRACK_VP[clamped] ?? 0;
}

export const DEPTH_NAMES: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'Surface',
  2: 'Sunlight',
  3: 'Twilight',
  4: 'Midnight',
  5: 'Abyss',
};

const a = (attr: AttributeId, n = 1): Reward => ({ kind: 'attr', attr, n });
const res = (n: number): Reward => ({ kind: 'research', n });
const imp = (n = 1): Reward => ({ kind: 'impact', n });
const disc = (n = 1): Reward => ({ kind: 'disc', n });
const promo = (): Reward => ({ kind: 'promote' });

/* ==================== SPECIALISTS (Team Leader + 21 Official Specialists) ==================== */

export const SPECIALISTS: SpecialistDef[] = [
  {
    id: 'team-leader',
    tier: 0,
    juniorName: 'Team Leader',
    seniorName: 'Team Leader',
    juniorRewards: [],
    juniorActions: [{ options: ['travel', 'sonar', 'dive', 'conserve', 'journal'] }],
    seniorRewards: [],
    seniorActions: [{ options: ['travel', 'sonar', 'dive', 'conserve', 'journal'] }],
  },
  // Tier 1 (5 of each)
  {
    id: 'sonar-operator',
    tier: 1,
    juniorName: 'Sonar Operator',
    seniorName: 'Acoustics Engineer',
    juniorRewards: [a('coordination')],
    juniorActions: [{ options: ['sonar'] }],
    seniorRewards: [a('coordination')],
    seniorActions: [{ options: ['travel', 'sonar'] }],
  },
  {
    id: 'reef-diver',
    tier: 1,
    juniorName: 'Reef Diver',
    seniorName: 'Underwater Photographer',
    juniorRewards: [a('reputation')],
    juniorActions: [{ options: ['dive'] }],
    seniorRewards: [a('reputation')],
    seniorActions: [{ options: ['dive', 'journal'] }],
  },
  {
    id: 'pilot',
    tier: 1,
    juniorName: 'Pilot',
    seniorName: 'Skipper',
    juniorRewards: [imp()],
    juniorActions: [{ options: ['travel'] }],
    seniorRewards: [a('inspiration'), a('coordination')],
    seniorActions: [{ options: ['travel'] }],
  },
  // Tier 2 (4 of each)
  {
    id: 'marine-engineer',
    tier: 2,
    juniorName: 'Marine Engineer',
    seniorName: 'Naval Architect',
    juniorRewards: [a('ingenuity', 2)],
    juniorActions: [],
    seniorRewards: [],
    seniorActions: [{ options: ['travel', 'journal'] }],
  },
  {
    id: 'navigator',
    tier: 2,
    juniorName: 'Navigator',
    seniorName: 'Hydrographer',
    juniorRewards: [a('inspiration')],
    juniorActions: [{ options: ['travel', 'sonar'] }],
    seniorRewards: [],
    seniorActions: [{ options: ['sonar'] }, { options: ['dive'] }],
  },
  {
    id: 'ecologist',
    tier: 2,
    juniorName: 'Ecologist',
    seniorName: 'Ecotoxicologist',
    juniorRewards: [],
    juniorActions: [{ options: ['travel', 'conserve'] }],
    seniorRewards: [a('coordination', 2)],
    seniorActions: [{ options: ['dive', 'conserve'] }],
  },
  // Tier 3 (3 of each)
  {
    id: 'field-researcher',
    tier: 3,
    juniorName: 'Field Researcher',
    seniorName: 'Marine Scientist',
    juniorRewards: [],
    juniorActions: [{ options: ['sonar'] }, { options: ['journal'] }],
    seniorRewards: [],
    seniorActions: [{ options: ['travel'] }, { options: ['journal'] }],
  },
  {
    id: 'marine-biologist',
    tier: 3,
    juniorName: 'Marine Biologist',
    seniorName: 'Aquaculturist',
    juniorRewards: [a('inspiration', 2)],
    juniorActions: [{ options: ['conserve', 'journal'] }],
    seniorRewards: [],
    seniorActions: [{ options: ['conserve'] }, { options: ['conserve'] }],
  },
  {
    id: 'rov-operator',
    tier: 3,
    juniorName: 'R.O.V. Operator',
    seniorName: 'Deep-Sea Videographer',
    juniorRewards: [],
    juniorActions: [{ options: ['travel'] }, { options: ['dive'] }],
    seniorRewards: [a('reputation', 2)],
    seniorActions: [{ options: ['dive'] }, { options: ['conserve'] }],
  },
  // Tier 4 (2 of each)
  {
    id: 'vessel-captain',
    tier: 4,
    juniorName: 'Vessel Captain',
    seniorName: 'Expedition Leader',
    juniorRewards: [a('ingenuity')],
    juniorActions: [{ options: ['travel'] }, { options: ['travel'] }],
    seniorRewards: [a('ingenuity')],
    seniorActions: [{ options: ['travel'] }, { options: ['sonar'] }],
  },
  {
    id: 'deep-sea-diver',
    tier: 4,
    juniorName: 'Deep-Sea Diver',
    seniorName: 'Deep-Sea Biologist',
    juniorRewards: [imp()],
    juniorActions: [{ options: ['dive'] }, { options: ['dive'] }],
    seniorRewards: [res(2)],
    seniorActions: [{ options: ['travel'] }, { options: ['conserve'] }],
  },
  {
    id: 'oceanographer',
    tier: 4,
    juniorName: 'Oceanographer',
    seniorName: 'Environmental Ambassador',
    juniorRewards: [a('reputation'), a('inspiration'), a('coordination'), a('ingenuity')],
    juniorActions: [{ options: ['sonar', 'journal'] }],
    seniorRewards: [imp(2)],
    seniorActions: [],
  },
  // Tier 5 (9 Unique — Senior flips to endgame VP scorer!)
  {
    id: 'biotechnologist',
    tier: 5,
    juniorName: 'Biotechnologist',
    seniorName: 'Renowned Biotechnologist',
    juniorRewards: [res(4)],
    juniorActions: [{ options: ['conserve'] }, { options: ['journal'] }],
    seniorRewards: [],
    seniorActions: [],
    seniorScoreKey: 'biotechnologist',
    seniorScoreText: '1 point for each depth where you have a journal disc',
  },
  {
    id: 'ichthyologist',
    tier: 5,
    juniorName: 'Ichthyologist',
    seniorName: 'Renowned Ichthyologist',
    juniorRewards: [a('inspiration')],
    juniorActions: [{ options: ['dive'] }, { options: ['conserve'] }, { options: ['conserve'] }],
    seniorRewards: [],
    seniorActions: [],
    seniorScoreKey: 'ichthyologist',
    seniorScoreText: '1 point for each conserve disc in the zone where you have most',
  },
  {
    id: 'adventurer',
    tier: 5,
    juniorName: 'Adventurer',
    seniorName: 'Renowned Adventurer',
    juniorRewards: [a('inspiration', 3)],
    juniorActions: [{ options: ['sonar'] }, { options: ['sonar'] }],
    seniorRewards: [],
    seniorActions: [],
    seniorScoreKey: 'adventurer',
    seniorScoreText: '1 point for every 3 zones where you have a disc or a submarine',
  },
  {
    id: 'robotics-engineer',
    tier: 5,
    juniorName: 'Robotics Engineer',
    seniorName: 'Renowned Robotics Engineer',
    juniorRewards: [a('inspiration', 2)],
    juniorActions: [{ options: [], copySpecialist: true }],
    seniorRewards: [],
    seniorActions: [],
    seniorScoreKey: 'robotics-engineer',
    seniorScoreText: '4 points',
  },
  {
    id: 'fleet-coordinator',
    tier: 5,
    juniorName: 'Fleet Coordinator',
    seniorName: 'Renowned Fleet Coordinator',
    juniorRewards: [a('ingenuity')],
    juniorActions: [{ options: ['travel'] }, { options: ['travel'] }, { options: ['travel'] }],
    seniorRewards: [],
    seniorActions: [],
    seniorScoreKey: 'fleet-coordinator',
    seniorScoreText: '1 point for every 2 links that you share with somebody else',
  },
  {
    id: 'mentor',
    tier: 5,
    juniorName: 'Mentor',
    seniorName: 'Renowned Mentor',
    juniorRewards: [a('coordination', 2)],
    juniorActions: [{ options: ['journal'], orPromote: true }],
    seniorRewards: [],
    seniorActions: [],
    seniorScoreKey: 'mentor',
    seniorScoreText: '1 point for each other promoted crew member',
  },
  {
    id: 'dive-team-leader',
    tier: 5,
    juniorName: 'Dive Team Leader',
    seniorName: 'Renowned Dive Team Leader',
    juniorRewards: [a('ingenuity', 3)],
    juniorActions: [{ options: ['travel'] }, { options: ['dive'] }],
    seniorRewards: [],
    seniorActions: [],
    seniorScoreKey: 'dive-team-leader',
    seniorScoreText: '1 point for every 2 dive places without a token',
  },
  {
    id: 'ocean-historian',
    tier: 5,
    juniorName: 'Ocean Historian',
    seniorName: 'Renowned Ocean Historian',
    juniorRewards: [a('coordination')],
    juniorActions: [{ options: ['dive'] }, { options: ['dive'] }, { options: ['journal'] }],
    seniorRewards: [],
    seniorActions: [],
    seniorScoreKey: 'ocean-historian',
    seniorScoreText: '3 points for each set of all 4 field symbols',
  },
  {
    id: 'biogeographer',
    tier: 5,
    juniorName: 'Biogeographer',
    seniorName: 'Renowned Biogeographer',
    juniorRewards: [a('ingenuity')],
    juniorActions: [{ options: ['travel'] }, { options: ['dive'] }, { options: ['conserve'] }],
    seniorRewards: [],
    seniorActions: [],
    seniorScoreKey: 'biogeographer',
    seniorScoreText: '1 point for each zone where you have a conserve disc',
  },
];

export function specialistById(id: string): SpecialistDef {
  return SPECIALISTS.find((s) => s.id === id) ?? SPECIALISTS[0]!;
}

/* ==================== DIVE TOKENS (12 Official Types, 3 each = 36 total) ==================== */

export const DIVE_TOKENS: DiveTokenDef[] = [
  { id: 'dive-promote', name: 'Promotion Log', research: 4, effectLabel: 'Promote a crew member', effect: promo() },
  { id: 'dive-impact', name: 'Marine Breakthrough', research: 3, effectLabel: '1 Impact marker', effect: imp() },
  { id: 'dive-sonar', name: 'Echo Ping', research: 3, effectLabel: 'A free Sonar', effect: { kind: 'freeAction', action: 'sonar' } },
  { id: 'dive-any-attr', name: 'Research Specimen', research: 4, effectLabel: '1 step on any track', effect: { kind: 'anyAttr' } },
  { id: 'dive-dive', name: 'Deep Current', research: 3, effectLabel: 'A free Dive', effect: { kind: 'freeAction', action: 'dive' } },
  { id: 'dive-travel', name: 'Slipstream', research: 3, effectLabel: 'A free Travel', effect: { kind: 'freeAction', action: 'travel' } },
  { id: 'dive-journal', name: 'Field Notes', research: 3, effectLabel: 'A free Journal', effect: { kind: 'freeAction', action: 'journal' } },
  { id: 'dive-disc', name: 'Reserve Crew', research: 3, effectLabel: '1 disc', effect: disc() },
  { id: 'dive-4res', name: 'Rich Core Sample', research: 4, effectLabel: '4 research', effect: res(4) },
  {
    id: 'dive-conserve-disc',
    name: 'Habitat Grant',
    research: 3,
    effectLabel: 'A free Conserve, 1 research cheaper',
    effect: { kind: 'freeAction', action: 'conserve', discount: 1 },
  },
  {
    id: 'dive-discard5',
    name: 'Intensive Analysis',
    research: 3,
    effectLabel: 'Pay 1 disc and get 5 research',
    effect: { kind: 'discardDiscFor5Research' },
  },
  { id: 'dive-lowest-attr', name: 'Balanced Training', research: 3, effectLabel: '1 step on your lowest track', effect: { kind: 'lowestAttr' } },
];

export function diveTokenById(id: string): DiveTokenDef {
  return DIVE_TOKENS.find((t) => t.id === id) ?? DIVE_TOKENS[0]!;
}

/* ==================== OCEAN ZONES ==================== */

/**
 * The first zone data of this game. Several boards differ from print (see printedZones.ts) and
 * the Deep Sea Research Rover is not one of the base box boards. Kept only for Missions 1-3 games
 * created before the fix (no dataVersion), so those saves and LAN rooms finish as they began.
 */
const LEGACY_ZONES: ZoneDef[] = [
  // ----- DEPTH 1 (Surface, 8 zones) -----
  {
    id: 'sea-star',
    name: 'The Sea Star',
    depth: 1,
    missionOnly: true,
    discoveryBonus: [disc(2)],
    arrivalBonus: [disc(1)],
    diveCount: 4,
    sonarTracks: [
      {
        id: 'st1',
        spaces: [
          { id: 's1', discover: [1, 2] },
          { id: 's2', discover: [1, 2] },
          { id: 's3', discover: [1, 2] },
        ],
      },
    ],
    conserveSites: [],
    journalSites: [
      { id: 'j1', field: 'yellow' },
      { id: 'j2', field: 'brown' },
    ],
    links: [],
  },
  {
    id: 'volcanic-island',
    name: 'Volcanic Island',
    depth: 1,
    discoveryBonus: [a('inspiration'), disc()],
    arrivalBonus: [a('ingenuity')],
    diveCount: 2,
    sonarTracks: [
      {
        id: 'st1',
        spaces: [
          { id: 's1', discover: [1, 2] },
          { id: 's2', discover: [1, 2] },
        ],
      },
    ],
    conserveSites: [],
    journalSites: [
      { id: 'j1', field: 'green' },
      { id: 'j2', field: 'brown' },
    ],
    links: [],
  },
  {
    id: 'dying-reef',
    name: 'Dying Reef',
    depth: 1,
    discoveryBonus: [a('reputation'), disc()],
    arrivalBonus: [imp()],
    sonarTracks: [],
    conserveSites: [
      { id: 'c1', cost: 1, rewards: [a('reputation')] },
      { id: 'c2', cost: 4, rewards: [a('reputation'), imp()] },
      { id: 'c3', cost: 1, rewards: [a('coordination')] },
      { id: 'c4', cost: 0, rewards: [a('reputation')] },
      { id: 'c5', cost: 1, rewards: [imp()] },
    ],
    journalSites: [{ id: 'j1', field: 'green' }],
    links: [
      { a: 'c1', b: 'c2', rewards: [a('coordination')] },
      { a: 'c1', b: 'c3', rewards: [disc()] },
      { a: 'c2', b: 'c3', rewards: [a('inspiration')] },
      { a: 'c2', b: 'c4', rewards: [disc()] },
      { a: 'c2', b: 'c5', rewards: [a('reputation')] },
    ],
  },
  {
    id: 'kelp-forest',
    name: 'Kelp Forest',
    depth: 1,
    discoveryBonus: [a('reputation'), res(1)],
    arrivalBonus: [a('inspiration')],
    diveCount: 4,
    sonarTracks: [],
    conserveSites: [
      { id: 'c1', cost: 2, rewards: [a('reputation'), a('coordination')] },
      { id: 'c2', cost: 1, rewards: [a('coordination')] },
    ],
    journalSites: [],
    links: [{ a: 'c1', b: 'c2', rewards: [a('coordination')] }],
  },
  {
    id: 'remote-anchorage',
    name: 'Remote Anchorage',
    depth: 1,
    discoveryBonus: [a('ingenuity'), disc()],
    arrivalBonus: [a('ingenuity')],
    sonarTracks: [
      {
        id: 'st1',
        spaces: [
          { id: 's1', discover: [1, 2] },
          { id: 's2', discover: [2, 3] },
          { id: 's3', rewards: [a('ingenuity'), res(1)] },
          { id: 's4', discover: [3, 5] },
        ],
      },
    ],
    conserveSites: [],
    journalSites: [{ id: 'j1', field: 'blue' }],
    links: [],
  },
  {
    id: 'oil-rig',
    name: 'Decommissioned Oil Rig',
    depth: 1,
    discoveryBonus: [a('coordination'), res(1)],
    arrivalBonus: [a('reputation')],
    sonarTracks: [],
    conserveSites: [
      { id: 'c1', cost: 1, rewards: [a('ingenuity')] },
      { id: 'c2', cost: 4, rewards: [a('reputation'), imp()] },
      { id: 'c3', cost: 4, rewards: [a('coordination'), imp()] },
      { id: 'c4', cost: 1, rewards: [a('ingenuity')] },
    ],
    journalSites: [],
    links: [
      { a: 'c1', b: 'c2', rewards: [a('reputation')] },
      { a: 'c2', b: 'c3', rewards: [a('inspiration', 2)] },
      { a: 'c3', b: 'c4', rewards: [a('coordination')] },
    ],
    specialRule: 'When all 4 conserve spaces are taken, everybody with a disc here may promote a crew member.',
  },
  {
    id: 'calm-seas',
    name: 'Calm Seas',
    depth: 1,
    discoveryBonus: [a('ingenuity'), disc()],
    arrivalBonus: [res(1)],
    sonarTracks: [
      {
        id: 'st1',
        spaces: [
          { id: 's1', rewards: [a('inspiration'), res(1)] },
          { id: 's2', discover: [3, 5] },
        ],
      },
      {
        id: 'st2',
        spaces: [
          { id: 's3', discover: [1, 2] },
          { id: 's4', discover: [1, 2] },
        ],
      },
    ],
    conserveSites: [],
    journalSites: [{ id: 'j1', field: 'brown' }],
    links: [],
  },
  {
    id: 'atoll',
    name: 'Atoll',
    depth: 1,
    discoveryBonus: [a('inspiration'), disc(2)],
    arrivalBonus: [a('coordination')],
    diveCount: 4,
    sonarTracks: [
      {
        id: 'st1',
        spaces: [
          { id: 's1', discover: [1, 2] },
          { id: 's2', discover: [1, 2] },
        ],
      },
    ],
    conserveSites: [],
    journalSites: [],
    links: [],
  },

  // ----- DEPTH 2 (Epipelagic, 8 zones) -----
  {
    id: 'looking-glass',
    name: 'The Looking Glass',
    depth: 2,
    missionOnly: true,
    discoveryBonus: [{ kind: 'anyAttr' }, disc(), res(1)],
    arrivalBonus: [a('inspiration')],
    sonarTracks: [
      {
        id: 'st1',
        spaces: [
          { id: 's1', discover: [1, 3] },
          { id: 's2', discover: [1, 3] },
          { id: 's3', discover: [1, 3] },
          { id: 's4', discover: [4, 5] },
        ],
      },
    ],
    conserveSites: [],
    journalSites: [
      { id: 'j1', field: 'yellow' },
      { id: 'j2', field: 'blue' },
    ],
    links: [],
  },
  {
    id: 'dolphin-pods',
    name: 'Dolphin Pods',
    depth: 2,
    discoveryBonus: [a('inspiration'), a('ingenuity')],
    arrivalBonus: [a('inspiration')],
    diveCount: 3,
    sonarTracks: [],
    conserveSites: [
      { id: 'c1', cost: 4, rewards: [a('coordination'), imp()] },
      { id: 'c2', cost: 2, rewards: [a('reputation')] },
      { id: 'c3', cost: 3, rewards: [imp(), a('reputation')] },
      { id: 'c4', cost: 1, rewards: [a('inspiration')] },
    ],
    journalSites: [],
    links: [
      { a: 'c1', b: 'c2', rewards: [imp()] },
      { a: 'c2', b: 'c3', rewards: [a('inspiration')] },
      { a: 'c1', b: 'c4', rewards: [a('reputation')] },
      { a: 'c2', b: 'c4', rewards: [disc()] },
    ],
  },
  {
    id: 'sunken-ruins',
    name: 'Sunken Ruins',
    depth: 2,
    discoveryBonus: [a('reputation'), a('ingenuity')],
    arrivalBonus: [disc()],
    diveCount: 4,
    sonarTracks: [
      {
        id: 'st1',
        spaces: [
          { id: 's1', discover: [2, 3] },
          { id: 's2', discover: [2, 3] },
        ],
      },
    ],
    conserveSites: [],
    journalSites: [],
    links: [],
    specialRule: 'Four Dive tokens lie here.',
  },
  {
    id: 'resupply-modules',
    name: 'Resupply Modules',
    depth: 2,
    discoveryBonus: [a('reputation'), a('coordination')],
    arrivalBonus: [disc()],
    sonarTracks: [
      {
        id: 'st1',
        spaces: [
          { id: 's1', discover: [1, 3] },
          { id: 's2', discover: [1, 3] },
          { id: 's3', rewards: [a('ingenuity', 2)] },
        ],
      },
      {
        id: 'st2',
        spaces: [
          { id: 's4', discover: [3, 5] },
          { id: 's5', discover: [3, 5] },
          { id: 's6', discover: [3, 5] },
        ],
      },
    ],
    conserveSites: [],
    journalSites: [],
    links: [
      { a: 's1', b: 's4', rewards: [disc()] },
      { a: 's2', b: 's5', rewards: [a('reputation')] },
      { a: 's3', b: 's6', rewards: [disc()] },
    ],
  },
  {
    id: 'shipwreck',
    name: 'Shipwreck',
    depth: 2,
    discoveryBonus: [a('ingenuity', 2)],
    arrivalBonus: [a('reputation')],
    diveCount: 6,
    sonarTracks: [
      {
        id: 'st1',
        spaces: [
          { id: 's1', rewards: [a('coordination'), res(1)] },
          { id: 's2', discover: [3, 5] },
        ],
      },
    ],
    conserveSites: [],
    journalSites: [],
    links: [],
    specialRule: 'More Dive tokens than anywhere else.',
  },
  {
    id: 'whale-calving',
    name: 'Whale Calving Grounds',
    depth: 2,
    discoveryBonus: [a('reputation'), a('coordination')],
    arrivalBonus: [res(1)],
    sonarTracks: [],
    conserveSites: [
      { id: 'c1', cost: 1, rewards: [imp()] },
      { id: 'c2', cost: 2, rewards: [a('reputation', 2)] },
      { id: 'c3', cost: 4, rewards: [a('reputation'), imp()] },
      { id: 'c4', cost: 0, rewards: [a('reputation')] },
      { id: 'c5', cost: 2, rewards: [a('coordination'), a('inspiration')] },
      { id: 'c6', cost: 2, rewards: [a('reputation'), a('coordination')] },
    ],
    journalSites: [{ id: 'j1', field: 'green' }],
    links: [
      { a: 'c1', b: 'c2', rewards: [a('reputation')] },
      { a: 'c2', b: 'c4', rewards: [a('coordination')] },
      { a: 'c3', b: 'c4', rewards: [imp()] },
      { a: 'c3', b: 'c5', rewards: [a('inspiration')] },
      { a: 'c5', b: 'c6', rewards: [a('inspiration')] },
    ],
  },
  {
    id: 'ledge-elevator',
    name: 'Ledge Elevator',
    depth: 2,
    discoveryBonus: [a('reputation'), a('coordination')],
    arrivalBonus: [a('ingenuity')],
    diveCount: 3,
    sonarTracks: [
      {
        id: 'st1',
        spaces: [
          { id: 's1', rewards: [a('ingenuity'), res(1)] },
          { id: 's2', discover: [3, 5] },
          { id: 's3', discover: [3, 5] },
        ],
      },
    ],
    conserveSites: [],
    journalSites: [{ id: 'j1', field: 'yellow' }],
    links: [{ a: 's1', b: 's3', rewards: [a('ingenuity')] }],
  },
  {
    id: 'sea-turtle-migration',
    name: 'Sea Turtle Migration',
    depth: 2,
    discoveryBonus: [a('reputation'), a('inspiration')],
    arrivalBonus: [a('coordination')],
    sonarTracks: [],
    conserveSites: [
      { id: 'c1', cost: 2, rewards: [], discover: [1, 3] },
      { id: 'c2', cost: 4, rewards: [a('coordination'), imp()] },
      { id: 'c3', cost: 2, rewards: [], discover: [1, 3] },
    ],
    journalSites: [],
    links: [
      { a: 'c1', b: 'c2', rewards: [imp()] },
      { a: 'c2', b: 'c3', rewards: [imp()] },
    ],
  },

  // ----- DEPTH 3 (Mesopelagic, 7 zones) -----
  {
    id: 'jellyfish-bloom',
    name: 'Jellyfish Bloom',
    depth: 3,
    discoveryBonus: [a('inspiration'), a('coordination')],
    arrivalBonus: [disc()],
    sonarTracks: [],
    conserveSites: [
      { id: 'c1', cost: 5, rewards: [a('inspiration', 2), a('coordination')] },
      { id: 'c2', cost: 5, rewards: [a('reputation', 2), a('coordination')] },
    ],
    journalSites: [{ id: 'j1', field: 'yellow' }],
    links: [
      { a: 'c1', b: 'c2', rewards: [a('inspiration')] },
      { a: 'c1', b: 'j1', rewards: [a('reputation')] },
      { a: 'c2', b: 'j1', rewards: [a('coordination')] },
    ],
    specialRule: 'Conserve and journal spaces that are linked.',
  },
  {
    id: 'vortex',
    name: 'Vortex',
    depth: 3,
    discoveryBonus: [a('ingenuity', 2)],
    arrivalBonus: [a('reputation')],
    sonarTracks: [
      {
        id: 'st1',
        spaces: [{ id: 's1', discover: [3, 3] }],
      },
      {
        id: 'st2',
        spaces: [
          { id: 's2', rewards: [a('coordination'), res(1)] },
          { id: 's3', discover: [1, 4] },
        ],
      },
      {
        id: 'st3',
        spaces: [
          { id: 's4', rewards: [a('inspiration'), res(1)] },
          { id: 's5', discover: [4, 5] },
        ],
      },
    ],
    conserveSites: [],
    journalSites: [],
    links: [],
    leaveTechBonus: 1,
    specialRule: 'From here you can sail 1 place farther and deeper.',
  },
  {
    id: 'thermal-vents',
    name: 'Thermal Vents',
    depth: 3,
    discoveryBonus: [a('ingenuity', 2)],
    arrivalBonus: [a('ingenuity')],
    diveCount: 4,
    diveBonus: [res(1)],
    sonarTracks: [],
    conserveSites: [],
    journalSites: [
      { id: 'j1', field: 'green' },
      { id: 'j2', field: 'blue' },
    ],
    links: [],
    specialRule: 'A dive here also brings 1 research.',
  },
  {
    id: 'deepwater-shark',
    name: 'Deepwater Shark',
    depth: 3,
    discoveryBonus: [a('inspiration'), a('ingenuity')],
    arrivalBonus: [a('coordination')],
    diveCount: 5,
    diveBonus: [a('reputation')],
    sonarTracks: [],
    conserveSites: [],
    journalSites: [],
    links: [],
    specialRule: 'A dive here also brings 1 Reputation.',
  },
  {
    id: 'rift-valley',
    name: 'Rift Valley',
    depth: 3,
    discoveryBonus: [a('reputation'), a('ingenuity')],
    arrivalBonus: [a('coordination')],
    sonarTracks: [
      {
        id: 'st1',
        spaces: [
          { id: 's1', discover: [2, 3] },
          { id: 's2', rewards: [a('reputation'), res(1)] },
          { id: 's3', discover: [3, 5] },
          { id: 's4', rewards: [a('ingenuity'), res(1)] },
          { id: 's5', discover: [3, 5] },
        ],
      },
    ],
    conserveSites: [],
    journalSites: [{ id: 'j1', field: 'blue' }],
    links: [
      { a: 's1', b: 's5', rewards: [res(1)] },
      { a: 's5', b: 'j1', rewards: [a('reputation')] },
    ],
  },
  {
    id: 'research-rover',
    name: 'Deep Sea Research Rover',
    depth: 3,
    discoveryBonus: [a('reputation', 2)],
    arrivalBonus: [res(1)],
    sonarTracks: [
      { id: 'st1', spaces: [{ id: 's1', discover: [3, 5] }] },
      { id: 'st2', spaces: [{ id: 's2', discover: [3, 5] }] },
    ],
    conserveSites: [],
    journalSites: [
      { id: 'j1', field: 'blue' },
      { id: 'j2', field: 'brown' },
      { id: 'j3', field: 'green' },
      { id: 'j4', field: 'yellow' },
    ],
    links: [
      { a: 's1', b: 'j1', rewards: [imp()] },
      { a: 'j1', b: 'j2', rewards: [disc()] },
      { a: 'j2', b: 'j3', rewards: [disc(), res(1)] },
      { a: 'j3', b: 'j4', rewards: [disc()] },
      { a: 'j4', b: 's2', rewards: [imp()] },
    ],
  },
  {
    id: 'coldwater-reef',
    name: 'Coldwater Reef',
    depth: 3,
    discoveryBonus: [a('inspiration', 2)],
    arrivalBonus: [a('reputation')],
    sonarTracks: [],
    conserveSites: [
      { id: 'c1', cost: 1, rewards: [a('reputation')] },
      { id: 'c2', cost: 2, rewards: [a('coordination')] },
      { id: 'c3', cost: 2, rewards: [a('inspiration')] },
      { id: 'c4', cost: 1, rewards: [a('reputation')] },
    ],
    journalSites: [
      { id: 'j1', field: 'yellow' },
      { id: 'j2', field: 'green' },
    ],
    links: [
      { a: 'c1', b: 'j1', rewards: [imp()] },
      { a: 'c1', b: 'c2', rewards: [a('reputation')] },
      { a: 'c2', b: 'j1', rewards: [imp()] },
      { a: 'c2', b: 'c3', rewards: [a('reputation')] },
      { a: 'c3', b: 'j2', rewards: [a('inspiration')] },
      { a: 'c3', b: 'c4', rewards: [a('coordination')] },
      { a: 'c4', b: 'j2', rewards: [a('coordination')] },
    ],
  },

  // ----- DEPTH 4 (Bathypelagic, 6 zones) -----
  {
    id: 'bioluminescent-fauna',
    name: 'Bioluminescent Fauna',
    depth: 4,
    discoveryBonus: [a('inspiration', 2), imp()],
    arrivalBonus: [a('ingenuity')],
    diveCount: 6,
    diveBonus: [res(1)],
    sonarTracks: [],
    conserveSites: [],
    journalSites: [],
    links: [],
    specialRule: 'Six Dive tokens lie here. A dive also brings 1 research.',
  },
  {
    id: 'continental-shelf',
    name: 'Continental Shelf',
    depth: 4,
    discoveryBonus: [a('inspiration'), a('ingenuity'), disc()],
    arrivalBonus: [a('coordination')],
    diveCount: 4,
    sonarTracks: [],
    conserveSites: [],
    journalSites: [
      { id: 'j1', field: 'brown' },
      { id: 'j2', field: 'blue' },
    ],
    links: [{ a: 'j1', b: 'j2', rewards: [imp()] }],
  },
  {
    id: 'colossal-squid',
    name: 'Colossal Squid',
    depth: 4,
    discoveryBonus: [a('reputation', 2), res(1)],
    arrivalBonus: [a('coordination')],
    diveCount: 3,
    sonarTracks: [],
    conserveSites: [
      { id: 'c1', cost: 0, rewards: [] },
      { id: 'c2', cost: 0, rewards: [] },
    ],
    journalSites: [{ id: 'j1', field: 'yellow' }],
    links: [{ a: 'c1', b: 'c2', rewards: [imp(2)] }],
  },
  {
    id: 'brine-pool',
    name: 'Brine Pool',
    depth: 4,
    discoveryBonus: [a('inspiration'), a('ingenuity'), res(1)],
    arrivalBonus: [a('inspiration')],
    diveCount: 4,
    diveBonus: [imp()],
    sonarTracks: [],
    conserveSites: [],
    journalSites: [],
    links: [],
    specialRule: 'A dive here also brings 1 Impact marker.',
  },
  {
    id: 'sponge-gardens',
    name: 'Sponge Gardens',
    depth: 4,
    discoveryBonus: [a('reputation'), a('ingenuity'), res(1)],
    arrivalBonus: [res(2)],
    sonarTracks: [],
    conserveSites: [],
    journalSites: [
      { id: 'j1', field: 'brown' },
      { id: 'j2', field: 'green' },
      { id: 'j3', field: 'blue' },
    ],
    links: [
      { a: 'j1', b: 'j2', rewards: [imp()] },
      { a: 'j2', b: 'j3', rewards: [disc(), res(1)] },
    ],
  },
  {
    id: 'seamount',
    name: 'Seamount',
    depth: 4,
    discoveryBonus: [a('ingenuity'), disc(), res(1)],
    arrivalBonus: [disc()],
    diveCount: 4,
    diveBonus: [{ kind: 'lowestAttr' }],
    sonarTracks: [],
    conserveSites: [
      { id: 'c1', cost: 1, rewards: [a('coordination')] },
      { id: 'c2', cost: 3, rewards: [a('coordination', 2)] },
      { id: 'c3', cost: 1, rewards: [a('coordination')] },
    ],
    journalSites: [],
    links: [
      { a: 'c1', b: 'c2', rewards: [imp()] },
      { a: 'c2', b: 'c3', rewards: [imp()] },
    ],
    specialRule: 'A dive here also brings 1 step on your lowest track.',
  },

  // ----- DEPTH 5 (Abyssopelagic, 6 non-mission zones) -----
  {
    id: 'whale-fall',
    name: 'Whale Fall',
    depth: 5,
    discoveryBonus: [a('inspiration'), a('coordination', 2)],
    arrivalBonus: [a('inspiration')],
    sonarTracks: [],
    conserveSites: [
      { id: 'c1', cost: 2, rewards: [a('coordination'), imp()] },
      { id: 'c2', cost: 4, rewards: [imp(2)] },
      { id: 'c3', cost: 2, rewards: [a('inspiration'), imp()] },
    ],
    journalSites: [
      { id: 'j1', field: 'yellow' },
      { id: 'j2', field: 'brown' },
    ],
    links: [
      { a: 'c1', b: 'j1', rewards: [a('coordination')] },
      { a: 'j1', b: 'c2', rewards: [imp()] },
      { a: 'c2', b: 'j2', rewards: [imp()] },
      { a: 'c3', b: 'j2', rewards: [a('inspiration')] },
    ],
  },
  {
    id: 'abyssal-plain',
    name: 'Abyssal Plain',
    depth: 5,
    discoveryBonus: [a('inspiration'), a('ingenuity'), disc()],
    arrivalBonus: [{ kind: 'anyAttr' }],
    sonarTracks: [
      {
        id: 'st1',
        spaces: [
          { id: 's1', discover: [5, 5] },
          { id: 's2', discover: [5, 5] },
        ],
      },
    ],
    conserveSites: [],
    journalSites: [],
    links: [],
  },
  {
    id: 'scaly-foot-snails',
    name: 'Scaly-Foot Snails',
    depth: 5,
    discoveryBonus: [a('coordination'), a('ingenuity', 2)],
    arrivalBonus: [disc()],
    diveCount: 3,
    diveBonus: [{ kind: 'freeAction', action: 'journal' }],
    sonarTracks: [],
    conserveSites: [],
    journalSites: [
      { id: 'j1', field: 'blue' },
      { id: 'j2', field: 'yellow' },
      { id: 'j3', field: 'brown' },
    ],
    links: [],
    specialRule: 'A dive here also brings a free Journal.',
  },
  {
    id: 'abyssal-trench',
    name: 'Abyssal Trench',
    depth: 5,
    discoveryBonus: [a('inspiration'), a('coordination'), a('ingenuity')],
    arrivalBonus: [{ kind: 'freeAction', action: 'sonar' }],
    sonarTracks: [
      {
        id: 'st1',
        spaces: [
          { id: 's1', rewards: [a('inspiration'), res(1)] },
          { id: 's2', rewards: [a('reputation'), res(1)] },
          { id: 's3', rewards: [a('inspiration'), imp()] },
          { id: 's4', rewards: [a('reputation'), imp()] },
          { id: 's5', rewards: [imp(2)] },
          { id: 's6', rewards: [imp(3)] },
        ],
      },
    ],
    conserveSites: [],
    journalSites: [],
    links: [],
    specialRule: 'Whoever arrives gets a free Sonar.',
  },
  {
    id: 'black-smoker',
    name: 'Black Smoker',
    depth: 5,
    discoveryBonus: [a('reputation', 2), a('ingenuity')],
    arrivalBonus: [disc(), res(1)],
    diveCount: 4,
    diveBonus: [{ kind: 'freeAction', action: 'travel' }],
    sonarTracks: [],
    conserveSites: [],
    journalSites: [
      { id: 'j1', field: 'brown' },
      { id: 'j2', field: 'blue' },
    ],
    links: [],
    specialRule: 'After a dive here you may sail on.',
  },
  {
    id: 'seafloor-restoration',
    name: 'Seafloor Restoration',
    depth: 5,
    discoveryBonus: [a('reputation'), a('coordination'), res(1)],
    arrivalBonus: [{ kind: 'freeAction', action: 'conserve' }],
    sonarTracks: [],
    conserveSites: [
      { id: 'c1', cost: 1, rewards: [a('coordination')] },
      { id: 'c2', cost: 5, rewards: [promo()] },
      { id: 'c3', cost: 1, rewards: [a('reputation')] },
      { id: 'c4', cost: 1, rewards: [a('reputation')] },
      { id: 'c5', cost: 2, rewards: [imp()] },
      { id: 'c6', cost: 1, rewards: [a('coordination')] },
    ],
    journalSites: [],
    links: [
      { a: 'c1', b: 'c2', rewards: [imp()] },
      { a: 'c2', b: 'c3', rewards: [imp()] },
      { a: 'c1', b: 'c4', rewards: [imp()] },
      { a: 'c4', b: 'c5', rewards: [imp()] },
      { a: 'c5', b: 'c6', rewards: [imp()] },
      { a: 'c3', b: 'c6', rewards: [imp()] },
    ],
    specialRule: 'Whoever arrives gets a free Conserve.',
  },
];

/** The 37 Ocean Zone boards of the base box, as printed */
export const ZONES: ZoneDef[] = buildPrintedZones(LEGACY_ZONES);

const ZONE_MAP = new Map(ZONES.map((z) => [z.id, z]));
const LEGACY_ZONE_MAP = new Map(LEGACY_ZONES.map((z) => [z.id, z]));
const aliasCache = new Map<string, ZoneDef>();

/** A zone as printed. Old Missions 4-10 saves use "<id>-printed" ids for the same boards. */
export function zoneById(id: string): ZoneDef {
  const def = ZONE_MAP.get(id);
  if (def) return def;
  if (id.endsWith(PRINTED_SUFFIX)) {
    const base = ZONE_MAP.get(id.slice(0, -PRINTED_SUFFIX.length));
    if (base) {
      let alias = aliasCache.get(id);
      if (!alias) aliasCache.set(id, (alias = { ...base, id }));
      return alias;
    }
  }
  return LEGACY_ZONE_MAP.get(id) ?? ZONES[0]!;
}

/** Current data version of new games. Missions 1-3 states without it use the legacy data. */
export const DATA_VERSION = 2;

const LEGACY_SCENARIO_IDS = new Set<string>(['mission-1', 'mission-2', 'mission-3']);

/** A Missions 1-3 game created before the printed data was fixed */
export function isLegacyState(state: Pick<EndeavorState, 'scenarioId' | 'dataVersion'>): boolean {
  return state.dataVersion == null && LEGACY_SCENARIO_IDS.has(state.scenarioId);
}

/** The zone data this game uses */
export function zoneFor(state: Pick<EndeavorState, 'scenarioId' | 'dataVersion'> | null | undefined, id: string): ZoneDef {
  if (state && isLegacyState(state)) return LEGACY_ZONE_MAP.get(id) ?? zoneById(id);
  return zoneById(id);
}

/** Every zone a game can meet, for galleries */
export function zonesFor(state: Pick<EndeavorState, 'scenarioId' | 'dataVersion'> | null | undefined): ZoneDef[] {
  return state && isLegacyState(state) ? LEGACY_ZONES : ZONES;
}

/* ==================== JOURNALS (8 Anchor + 24 Regular Official Cards) ==================== */

export const ANCHOR_JOURNALS: JournalDef[] = [
  {
    id: 'anchor-0',
    title: 'Organic Casing for Deep-Sea Exploration',
    anchor: true,
    cost: 2,
    vp: 0,
    fields: ['brown'],
    youRewards: [a('ingenuity', 2), promo()],
    otherRewards: [a('ingenuity')],
  },
  {
    id: 'anchor-1',
    title: 'Uncharted Deep-Sea Organic Life',
    anchor: true,
    cost: 0,
    vp: 1,
    fields: ['blue', 'brown'],
    youRewards: [promo()],
    otherRewards: [a('ingenuity')],
  },
  {
    id: 'anchor-2',
    title: 'Optimizing Multi-Team Discovery Announcements',
    anchor: true,
    cost: 2,
    vp: 0,
    fields: ['brown'],
    youRewards: [a('reputation', 2), promo()],
    otherRewards: [a('reputation')],
  },
  {
    id: 'anchor-3',
    title: 'Effective Communication of Ecosystemic Risk',
    anchor: true,
    cost: 3,
    vp: 0,
    fields: ['yellow', 'brown'],
    youRewards: [a('inspiration', 2), promo()],
    otherRewards: [disc()],
  },
  {
    id: 'anchor-4',
    title: 'Extending Conservation Area of Effectiveness',
    anchor: true,
    cost: 1,
    vp: 0,
    fields: ['green'],
    youRewards: [promo()],
    otherRewards: [],
    actionSlots: [{ options: ['conserve'], anySameDepth: true }],
  },
  {
    id: 'anchor-5',
    title: 'Mobile Techniques for Underwater Exploration',
    anchor: true,
    cost: 3,
    vp: 0,
    fields: ['yellow', 'green'],
    youRewards: [a('coordination'), promo()],
    otherRewards: [],
    actionSlots: [{ options: ['travel'], techBonus: 1 }],
  },
  {
    id: 'anchor-6',
    title: 'Understanding Oceanic Shifts',
    anchor: true,
    cost: 2,
    vp: 0,
    fields: ['yellow'],
    youRewards: [a('coordination'), promo()],
    otherRewards: [],
  },
  {
    id: 'anchor-7',
    title: 'Reef Photography with Swarm Camera Systems',
    anchor: true,
    cost: 2,
    vp: 0,
    fields: ['yellow'],
    youRewards: [a('reputation'), promo()],
    otherRewards: [],
  },
];

export const REGULAR_JOURNALS: JournalDef[] = [
  {
    id: 'journal-0',
    title: 'Improving Working Environments for Marine Studies',
    anchor: false,
    cost: 3,
    vp: 0,
    fields: ['yellow'],
    youRewards: [a('inspiration'), imp(), promo()],
    otherRewards: [],
  },
  {
    id: 'journal-1',
    title: 'Protecting Threatened Marine Habitats',
    anchor: false,
    cost: 4,
    vp: 0,
    fields: ['yellow', 'green'],
    youRewards: [a('reputation', 2), promo()],
    otherRewards: [],
    actionSlots: [
      { options: ['conserve'], anySameDepth: true },
      { options: ['conserve'], anySameDepth: true },
    ],
  },
  {
    id: 'journal-2',
    title: 'Advanced Sonar Communication Techniques',
    anchor: false,
    cost: 2,
    vp: 0,
    fields: ['yellow', 'brown'],
    youRewards: [a('coordination'), a('ingenuity'), promo()],
    otherRewards: [a('coordination')],
  },
  {
    id: 'journal-3',
    title: 'Publication Guide for Undersea Research',
    anchor: false,
    cost: 3,
    vp: 0,
    fields: ['brown', 'green'],
    youRewards: [a('reputation'), promo()],
    otherRewards: [res(2)],
    actionSlots: [{ options: [], promoteOnly: true }],
  },
  {
    id: 'journal-4',
    title: 'The Rising Tide of Achievement',
    anchor: false,
    cost: 2,
    vp: 0,
    fields: ['brown', 'green'],
    youRewards: [promo()],
    otherRewards: [a('inspiration')],
    actionSlots: [
      { options: ['travel'], techBonus: 1 },
      { options: ['travel'], techBonus: 1 },
    ],
  },
  {
    id: 'journal-5',
    title: 'Enhancing Research Productivity',
    anchor: false,
    cost: 3,
    vp: 0,
    fields: ['brown', 'green'],
    youRewards: [a('inspiration', 2), promo()],
    otherRewards: [a('coordination')],
    actionSlots: [{ options: ['dive'], extraDive: true }],
  },
  {
    id: 'journal-6',
    title: 'The Interlinked Ecosystem',
    anchor: false,
    cost: 3,
    vp: 0,
    fields: ['brown', 'green'],
    youRewards: [imp(), promo()],
    otherRewards: [res(2)],
    actionSlots: [
      { options: ['conserve'], anySameDepth: true },
      { options: ['conserve'], anySameDepth: true },
    ],
  },
  {
    id: 'journal-7',
    title: 'Advanced Pressure-Venting Technology',
    anchor: false,
    cost: 2,
    vp: 2,
    fields: ['blue', 'yellow'],
    youRewards: [a('ingenuity', 2)],
    otherRewards: [],
  },
  {
    id: 'journal-8',
    title: 'AI Models for Deep-Sea Research',
    anchor: false,
    cost: 3,
    vp: 2,
    fields: ['blue', 'yellow'],
    youRewards: [a('coordination'), promo()],
    otherRewards: [],
  },
  {
    id: 'journal-9',
    title: "Publicity's Role in Scientific Advancement",
    anchor: false,
    cost: 3,
    vp: 2,
    fields: ['blue', 'yellow'],
    youRewards: [a('reputation'), promo()],
    otherRewards: [],
  },
  {
    id: 'journal-10',
    title: 'Understanding Life in the Deepest Sea',
    anchor: false,
    cost: 3,
    vp: 0,
    fields: ['yellow', 'green'],
    youRewards: [a('coordination'), promo()],
    otherRewards: [],
    actionSlots: [{ options: ['dive'], extraDive: true }],
  },
  {
    id: 'journal-11',
    title: 'Deepwater Satellite Imaging',
    anchor: false,
    cost: 3,
    vp: 3,
    fields: ['blue', 'green'],
    youRewards: [],
    otherRewards: [],
    actionSlots: [{ options: ['sonar'], sonarDiscover: [3, 5] }],
  },
  {
    id: 'journal-12',
    title: 'The Nautical Journals',
    anchor: false,
    cost: 4,
    vp: 2,
    fields: ['blue', 'green'],
    youRewards: [],
    otherRewards: [],
    actionSlots: [
      { options: [], promoteOnly: true },
      { options: [], promoteOnly: true },
    ],
  },
  {
    id: 'journal-13',
    title: 'Volunteer Model for Underwater Conservation',
    anchor: false,
    cost: 4,
    vp: 2,
    fields: ['blue', 'brown'],
    youRewards: [a('reputation'), a('inspiration'), a('coordination')],
    otherRewards: [disc()],
  },
  {
    id: 'journal-14',
    title: 'Feasibility Report: Aquadome Permanent Lab',
    anchor: false,
    cost: 2,
    vp: 4,
    fields: ['blue'],
    youRewards: [],
    otherRewards: [],
  },
  {
    id: 'journal-15',
    title: 'Fluorescence-Detecting Optical Systems',
    anchor: false,
    cost: 0,
    vp: 3,
    fields: ['blue', 'brown'],
    youRewards: [],
    otherRewards: [a('ingenuity')],
  },
  {
    id: 'journal-16',
    title: 'Holographic Ocean Floor Visualization',
    anchor: false,
    cost: 0,
    vp: 2,
    fields: ['blue'],
    youRewards: [],
    otherRewards: [],
  },
  {
    id: 'journal-17',
    title: 'Autonomous Microplastic Reclamation Filters',
    anchor: false,
    cost: 4,
    vp: 2,
    fields: ['blue', 'yellow'],
    youRewards: [imp(2), a('ingenuity')],
    otherRewards: [],
  },
  {
    id: 'journal-18',
    title: 'Networking for Underwater Communication',
    anchor: false,
    cost: 2,
    vp: 0,
    fields: ['brown'],
    youRewards: [a('coordination', 2), promo()],
    otherRewards: [a('coordination')],
  },
  {
    id: 'journal-19',
    title: 'Benefits of Inter-Team Data-Sharing',
    anchor: false,
    cost: 2,
    vp: 0,
    fields: ['brown'],
    youRewards: [a('inspiration', 2), promo()],
    otherRewards: [a('inspiration')],
  },
  {
    id: 'journal-20',
    title: 'Review of Current Oceanography Research',
    anchor: false,
    cost: 3,
    vp: 0,
    fields: ['green'],
    youRewards: [promo()],
    otherRewards: [],
    actionSlots: [{ options: ['sonar'], sonarDiscover: [3, 5] }],
  },
  {
    id: 'journal-21',
    title: 'Safe Movement Procedures',
    anchor: false,
    cost: 1,
    vp: 0,
    fields: ['green'],
    youRewards: [promo()],
    otherRewards: [],
    actionSlots: [{ options: ['travel'], techBonus: 1 }],
  },
  {
    id: 'journal-22',
    title: 'Documentation of New Life',
    anchor: false,
    cost: 4,
    vp: 0,
    fields: ['yellow', 'brown'],
    youRewards: [a('reputation', 2), imp(), promo()],
    otherRewards: [{ kind: 'lowestAttr' }],
  },
  {
    id: 'journal-23',
    title: 'Social Structures of Marine Mammals',
    anchor: false,
    cost: 3,
    vp: 0,
    fields: ['yellow'],
    youRewards: [a('ingenuity'), imp(), promo()],
    otherRewards: [],
  },
];

export const ALL_JOURNALS: JournalDef[] = [...ANCHOR_JOURNALS, ...REGULAR_JOURNALS];

export function journalById(id: string): JournalDef {
  return ALL_JOURNALS.find((j) => j.id === id) ?? ALL_JOURNALS[0]!;
}

/* ==================== CO-OP BONUS GOALS & SETBACKS ==================== */

export const BONUS_GOALS: BonusGoalDef[] = [
  {
    id: 'bonus-0',
    title: 'Scholarly',
    description: 'Research left over, on kept Dive tokens too',
    metric: 'leftover-research',
    thresholds: { 1: 6, 2: 12, 3: 18, 4: 24 },
  },
  {
    id: 'bonus-1',
    title: 'Thorough',
    description: 'Zones with no free space and no Dive token left',
    metric: 'full-zones',
    thresholds: { 1: 4, 2: 7, 3: 9, 4: 11 },
  },
  {
    id: 'bonus-2',
    title: 'Esteemed',
    description: 'Steps on the Reputation and Inspiration tracks',
    metric: 'rep-insp',
    thresholds: { 1: 22, 2: 40, 3: 56, 4: 70 },
  },
  {
    id: 'bonus-3',
    title: 'Resourceful',
    description: 'Steps on the Coordination and Ingenuity tracks',
    metric: 'coord-ing',
    thresholds: { 1: 22, 2: 40, 3: 56, 4: 70 },
  },
  {
    id: 'bonus-4',
    title: 'Synergistic',
    description: 'Zones where every player has a disc or a submarine',
    metric: 'all-players-zones',
    thresholds: { 1: 11, 2: 9, 3: 7, 4: 6 },
  },
  {
    id: 'bonus-5',
    title: 'Dedicated',
    description: 'Crew members who are not promoted',
    metric: 'junior-specs',
    thresholds: { 1: 5, 2: 9, 3: 13, 4: 16 },
  },
];

export const SETBACKS: SetbackDef[] = [
  {
    id: 'setback-0',
    title: 'Exhaustion',
    description: 'Everybody takes one disc back from a protected space. The space is free again.',
  },
  {
    id: 'setback-1',
    title: 'Tsunami',
    description: 'All submarines are pushed two zones to the left, or as far as they can go.',
  },
  {
    id: 'setback-2',
    title: 'Volcanic Activity',
    description: 'All submarines rise two zones, or as far as they can go.',
  },
  {
    id: 'setback-3',
    title: 'Protected Waters',
    description: 'The depth-3 zone with the most discs is closed. Its discs go back, and a new zone takes its place.',
  },
  {
    id: 'setback-4',
    title: 'Government Intervention',
    description: 'Everybody gives up one of their discs at depth 1 or 2.',
  },
  {
    id: 'setback-5',
    title: 'Funding Shortage',
    description: 'Everybody lowers their lowest track by two, or turns a promoted specialist back.',
  },
];

/* ==================== 3 OFFICIAL SCENARIOS ==================== */

/**
 * Missions 1-3 as first built (approximate Impact boards and goals). Kept only for games created
 * before the fix; new games use the printed missions in printedMissions.ts.
 */
const LEGACY_SCENARIOS: ScenarioDef[] = [
  {
    id: 'mission-1',
    number: 1,
    name: 'Mission 1: The Call of the Ocean',
    subtitle: 'Right for a first evening: every kind of action counts.',
    columns: 5,
    startingZones: [
      { col: 1, depth: 1, zoneId: 'volcanic-island' },
      { col: 2, depth: 1, zoneId: 'sea-star' },
      { col: 3, depth: 1, zoneId: 'random' },
      { col: 2, depth: 2, zoneId: 'looking-glass' },
    ],
    launchZoneId: 'sea-star',
    coopImpactThresholds: { 1: 20, 2: 30, 3: 45, 4: 65 },
    impactHexes: [
      // Left 4 entry columns + inner cluster (0 VP)
      { id: 'h-r1', x: 11, y: 18, entry: true, neighbors: ['h-r2', 'h-ri'], vp: 0, rewards: [a('reputation')] },
      { id: 'h-r2', x: 22, y: 18, neighbors: ['h-r1', 'h-ri', 'h-t1'], vp: 0, rewards: [a('reputation')] },
      { id: 'h-ri', x: 16, y: 31, neighbors: ['h-r1', 'h-r2', 'h-i1', 'h-i2'], vp: 0, rewards: [a('reputation')] },
      { id: 'h-i1', x: 11, y: 44, entry: true, neighbors: ['h-ri', 'h-i2'], vp: 0, rewards: [a('inspiration')] },
      { id: 'h-i2', x: 22, y: 44, neighbors: ['h-ri', 'h-i1', 'h-t1'], vp: 0, rewards: [a('inspiration')] },
      { id: 'h-c1', x: 11, y: 63, entry: true, neighbors: ['h-c2', 'h-cg'], vp: 0, rewards: [a('coordination')] },
      { id: 'h-c2', x: 22, y: 63, neighbors: ['h-c1', 'h-cg', 'h-b1'], vp: 0, rewards: [a('coordination')] },
      { id: 'h-cg', x: 16, y: 76, neighbors: ['h-c1', 'h-c2', 'h-g1', 'h-g2'], vp: 0, rewards: [a('ingenuity')] },
      { id: 'h-g1', x: 11, y: 88, entry: true, neighbors: ['h-cg', 'h-g2'], vp: 0, rewards: [a('ingenuity')] },
      { id: 'h-g2', x: 22, y: 88, neighbors: ['h-cg', 'h-g1', 'h-b1'], vp: 0, rewards: [a('ingenuity')] },
      // Top arm (1 VP yellow -> 2 VP orange)
      { id: 'h-t1', x: 34, y: 18, neighbors: ['h-r2', 'h-i2', 'h-t2'], vp: 1, rewards: [res(1)] },
      { id: 'h-t2', x: 45, y: 18, neighbors: ['h-t1', 'h-t3'], vp: 1, rewards: [res(1)] },
      { id: 'h-t3', x: 56, y: 18, neighbors: ['h-t2', 'h-t4'], vp: 1, rewards: [res(1)] },
      { id: 'h-t4', x: 67, y: 18, neighbors: ['h-t3', 'h-t5'], vp: 1, rewards: [disc()] },
      { id: 'h-t5', x: 78, y: 18, neighbors: ['h-t4', 'h-e1'], vp: 2, rewards: [] },
      // Bottom arm (1 VP yellow -> 2 VP orange)
      { id: 'h-b1', x: 34, y: 88, neighbors: ['h-c2', 'h-g2', 'h-b2'], vp: 1, rewards: [disc()] },
      { id: 'h-b2', x: 45, y: 88, neighbors: ['h-b1', 'h-b3'], vp: 1, rewards: [res(1)] },
      { id: 'h-b3', x: 56, y: 88, neighbors: ['h-b2', 'h-b4'], vp: 1, rewards: [res(1)] },
      { id: 'h-b4', x: 67, y: 88, neighbors: ['h-b3', 'h-b5'], vp: 1, rewards: [res(1)] },
      { id: 'h-b5', x: 78, y: 88, neighbors: ['h-b4', 'h-e4'], vp: 2, rewards: [] },
      // Right bend & central convergence into Infinity 2VP hex
      { id: 'h-e1', x: 84, y: 31, neighbors: ['h-t5', 'h-e2', 'h-m1'], vp: 2, rewards: [] },
      { id: 'h-m1', x: 78, y: 44, neighbors: ['h-e1', 'h-e2', 'h-m2'], vp: 1, rewards: [res(1)] },
      { id: 'h-e2', x: 89, y: 44, neighbors: ['h-e1', 'h-m1', 'h-e3'], vp: 2, rewards: [] },
      { id: 'h-e3', x: 84, y: 56, neighbors: ['h-e2', 'h-m2', 'h-e4'], vp: 1, rewards: [disc()] },
      { id: 'h-m2', x: 73, y: 56, neighbors: ['h-m1', 'h-e3', 'h-m3', 'h-m4'], vp: 1, rewards: [disc()] },
      { id: 'h-m4', x: 78, y: 69, neighbors: ['h-m2', 'h-e4'], vp: 1, rewards: [res(1)] },
      { id: 'h-e4', x: 89, y: 69, neighbors: ['h-e3', 'h-m4', 'h-b5'], vp: 2, rewards: [] },
      { id: 'h-m3', x: 61, y: 56, neighbors: ['h-m2', 'h-inf'], vp: 1, rewards: [res(1)] },
      { id: 'h-inf', x: 49, y: 56, neighbors: ['h-m3'], vp: 2, infinite: true, rewards: [] },
    ],
    goals: [
      {
        id: 'm1-g1',
        title: 'Goal 1: Discover',
        description: '1 point for each of your sonar discs',
        metric: 'sonar-all',
        firstBonus: 5,
        secondBonus: 3,
        coopThresholds: { 1: 8, 2: 12, 3: 15, 4: 18 },
      },
      {
        id: 'm1-g2',
        title: 'Goal 2: Journal',
        description: '1 point for each of your journal discs',
        metric: 'journal-all',
        firstBonus: 3,
        secondBonus: 1,
        coopThresholds: { 1: 5, 2: 8, 3: 11, 4: 13 },
      },
      {
        id: 'm1-g3',
        title: 'Goal 3: Conserve',
        description: '1 point for each of your conserve discs',
        metric: 'conserve-all',
        firstBonus: 7,
        secondBonus: 4,
        coopThresholds: { 1: 6, 2: 10, 3: 14, 4: 17 },
      },
    ],
  },
  {
    id: 'mission-2',
    number: 2,
    name: 'Mission 2: Maps and Charts',
    subtitle: 'Explore the ocean to the east, and chart its depths.',
    columns: 5,
    startingZones: [
      { col: 0, depth: 1, zoneId: 'sea-star' },
      { col: 1, depth: 1, zoneId: 'calm-seas' },
      { col: 2, depth: 1, zoneId: 'remote-anchorage' },
      { col: 0, depth: 2, zoneId: 'looking-glass' },
    ],
    launchZoneId: 'sea-star',
    coopImpactThresholds: { 1: 20, 2: 30, 3: 40, 4: 50 },
    impactHexes: [
      { id: 'm2-1', x: 16, y: 18, entry: true, neighbors: ['m2-2', 'm2-4', 'm2-5'], vp: 0, rewards: [a('inspiration')] },
      { id: 'm2-2', x: 10, y: 31, entry: true, neighbors: ['m2-1', 'm2-3', 'm2-4'], vp: 0, rewards: [res(2)] },
      { id: 'm2-3', x: 10, y: 46, entry: true, neighbors: ['m2-2', 'm2-4', 'm2-8'], vp: 0, rewards: [a('coordination')] },
      { id: 'm2-4', x: 22, y: 36, neighbors: ['m2-1', 'm2-2', 'm2-3', 'm2-9'], vp: 0, rewards: [res(2)] },
      { id: 'm2-5', x: 31, y: 18, neighbors: ['m2-1', 'm2-6', 'm2-9'], vp: 2, rewards: [] },
      { id: 'm2-6', x: 46, y: 18, neighbors: ['m2-5', 'm2-7', 'm2-10'], vp: 2, rewards: [] },
      { id: 'm2-7', x: 61, y: 18, neighbors: ['m2-6', 'm2-11', 'm2-12'], vp: 2, rewards: [] },
      { id: 'm2-8', x: 10, y: 62, neighbors: ['m2-3', 'm2-14'], vp: 0, rewards: [a('coordination')] },
      { id: 'm2-9', x: 31, y: 46, neighbors: ['m2-4', 'm2-5', 'm2-15'], vp: 0, rewards: [a('inspiration')] },
      { id: 'm2-10', x: 46, y: 46, neighbors: ['m2-6', 'm2-16'], vp: 0, rewards: [a('ingenuity')] },
      { id: 'm2-11', x: 61, y: 36, neighbors: ['m2-7', 'm2-12', 'm2-17'], vp: 1, rewards: [a('coordination')] },
      { id: 'm2-12', x: 76, y: 24, neighbors: ['m2-7', 'm2-11', 'm2-13'], vp: 2, rewards: [] },
      { id: 'm2-13', x: 84, y: 44, neighbors: ['m2-12', 'm2-18'], vp: 2, rewards: [] },
      { id: 'm2-14', x: 10, y: 78, neighbors: ['m2-8', 'm2-19'], vp: 1, rewards: [res(1)] },
      { id: 'm2-15', x: 31, y: 64, neighbors: ['m2-9', 'm2-19', 'm2-20'], vp: 0, rewards: [a('reputation')] },
      { id: 'm2-16', x: 46, y: 64, neighbors: ['m2-10', 'm2-20', 'm2-21'], vp: 0, rewards: [a('reputation')] },
      { id: 'm2-17', x: 61, y: 62, neighbors: ['m2-11', 'm2-21', 'm2-22'], vp: 0, rewards: [a('coordination')] },
      { id: 'm2-18', x: 84, y: 62, neighbors: ['m2-13', 'm2-23'], vp: 1, rewards: [disc()] },
      { id: 'm2-19', x: 22, y: 84, neighbors: ['m2-14', 'm2-15', 'm2-20'], vp: 1, rewards: [disc()] },
      { id: 'm2-20', x: 38, y: 82, neighbors: ['m2-15', 'm2-16', 'm2-19', 'm2-21'], vp: 1, rewards: [res(1)] },
      { id: 'm2-21', x: 54, y: 82, neighbors: ['m2-16', 'm2-17', 'm2-20', 'm2-22'], vp: 1, rewards: [res(1)] },
      { id: 'm2-22', x: 69, y: 82, neighbors: ['m2-17', 'm2-21', 'm2-23'], vp: 1, rewards: [disc()] },
      { id: 'm2-23', x: 84, y: 82, neighbors: ['m2-18', 'm2-22'], vp: 2, infinite: true, rewards: [] },
    ],
    goals: [
      {
        id: 'm2-g1',
        title: 'Goal 1: Map the Ocean Currents',
        description: '1 point for each of your sonar discs in columns B and C',
        metric: 'sonar-bc',
        firstBonus: 4,
        secondBonus: 2,
        coopThresholds: { 1: 7, 2: 11, 3: 14, 4: 17 },
      },
      {
        id: 'm2-g2',
        title: 'Goal 2: Explore the Far Reaches',
        description: '1 point for each of your discs and submarines in columns D and E',
        metric: 'presence-de',
        firstBonus: 7,
        secondBonus: 4,
        coopThresholds: { 1: 10, 2: 14, 3: 18, 4: 22 },
      },
      {
        id: 'm2-g3',
        title: 'Goal 3: Chart the Ocean Topography',
        description: '1 point for each zone at depth 2, 3 or 4 where you have a disc',
        metric: 'zones-d234',
        firstBonus: 2,
        secondBonus: 1,
        coopThresholds: { 1: 8, 2: 10, 3: 11, 4: 12 },
      },
    ],
  },
  {
    id: 'mission-3',
    number: 3,
    name: 'Mission 3: The Oceanic Journal',
    subtitle: 'Publish as many journals as you can.',
    columns: 5,
    startingZones: [
      { col: 2, depth: 1, zoneId: 'sea-star' },
      { col: 3, depth: 1, zoneId: 'random' },
      { col: 2, depth: 2, zoneId: 'looking-glass' },
      { col: 2, depth: 3, zoneId: 'random' },
    ],
    launchZoneId: 'any-depth-1',
    coopImpactThresholds: { 1: 15, 2: 30, 3: 45, 4: 60 },
    impactHexes: [
      // Center entry hub (3 immediate entry neighbors radiating outward)
      { id: 'm3-e1', x: 52, y: 40, entry: true, neighbors: ['m3-c1', 'm3-c2', 'm3-f4'], vp: 0, rewards: [a('ingenuity')] },
      { id: 'm3-e2', x: 64, y: 52, entry: true, neighbors: ['m3-c2', 'm3-r1', 'm3-r2'], vp: 0, rewards: [a('reputation')] },
      { id: 'm3-e3', x: 52, y: 66, entry: true, neighbors: ['m3-b1', 'm3-b2', 'm3-b3'], vp: 0, rewards: [a('reputation')] },
      // Upper-right & Promotion branch
      { id: 'm3-c1', x: 43, y: 27, neighbors: ['m3-e1', 'm3-f3', 'm3-top1'], vp: 0, rewards: [a('ingenuity')] },
      { id: 'm3-c2', x: 58, y: 27, neighbors: ['m3-e1', 'm3-e2', 'm3-top2'], vp: 0, rewards: [a('reputation')] },
      { id: 'm3-top1', x: 35, y: 15, neighbors: ['m3-c1', 'm3-f1', 'm3-f2'], vp: 2, rewards: [] },
      { id: 'm3-top2', x: 70, y: 15, neighbors: ['m3-c2', 'm3-r1', 'm3-promo1'], vp: 2, rewards: [] },
      { id: 'm3-promo1', x: 84, y: 15, neighbors: ['m3-top2', 'm3-r1'], vp: 0, rewards: [promo()] },
      // Right branch
      { id: 'm3-r1', x: 76, y: 36, neighbors: ['m3-e2', 'm3-top2', 'm3-promo1', 'm3-r2'], vp: 0, rewards: [a('reputation')] },
      { id: 'm3-r2', x: 76, y: 52, neighbors: ['m3-e2', 'm3-r1', 'm3-r3'], vp: 0, rewards: [a('coordination')] },
      { id: 'm3-r3', x: 76, y: 68, neighbors: ['m3-r2', 'm3-b4', 'm3-promo2'], vp: 1, rewards: [res(1)] },
      { id: 'm3-promo2', x: 88, y: 84, neighbors: ['m3-r3', 'm3-b5'], vp: 0, rewards: [promo()] },
      // Left Field Symbol cluster (1 VP yellow hexes granting bonus Field symbols!)
      { id: 'm3-f1', x: 12, y: 15, neighbors: ['m3-f2', 'm3-f3'], vp: 1, rewards: [{ kind: 'field', field: 'yellow' }] },
      { id: 'm3-f2', x: 24, y: 15, neighbors: ['m3-f1', 'm3-top1', 'm3-f3', 'm3-f4'], vp: 1, rewards: [{ kind: 'field', field: 'green' }] },
      { id: 'm3-f3', x: 18, y: 30, neighbors: ['m3-f1', 'm3-f2', 'm3-f4', 'm3-f5', 'm3-c1'], vp: 1, rewards: [{ kind: 'field', field: 'green' }] },
      { id: 'm3-f4', x: 30, y: 30, neighbors: ['m3-f2', 'm3-f3', 'm3-f6', 'm3-e1'], vp: 1, rewards: [{ kind: 'field', field: 'brown' }] },
      { id: 'm3-f5', x: 12, y: 46, neighbors: ['m3-f3', 'm3-f6', 'm3-f7'], vp: 1, rewards: [{ kind: 'field', field: 'blue' }] },
      { id: 'm3-f6', x: 24, y: 46, neighbors: ['m3-f4', 'm3-f5', 'm3-f7'], vp: 1, rewards: [{ kind: 'field', field: 'yellow' }] },
      { id: 'm3-f7', x: 18, y: 62, neighbors: ['m3-f5', 'm3-f6', 'm3-f8'], vp: 1, rewards: [{ kind: 'field', field: 'brown' }] },
      { id: 'm3-f8', x: 12, y: 76, neighbors: ['m3-f7'], vp: 1, rewards: [{ kind: 'field', field: 'blue' }] },
      // Bottom corridor into Infinity 2VP hex
      { id: 'm3-b1', x: 40, y: 66, neighbors: ['m3-e3', 'm3-b2'], vp: 0, rewards: [a('inspiration')] },
      { id: 'm3-b2', x: 46, y: 84, neighbors: ['m3-e3', 'm3-b1', 'm3-b3', 'm3-b0'], vp: 1, rewards: [res(1)] },
      { id: 'm3-b3', x: 58, y: 84, neighbors: ['m3-e3', 'm3-b2', 'm3-b4'], vp: 1, rewards: [disc()] },
      { id: 'm3-b4', x: 69, y: 84, neighbors: ['m3-b3', 'm3-r3', 'm3-b5'], vp: 1, rewards: [res(1)] },
      { id: 'm3-b5', x: 79, y: 84, neighbors: ['m3-b4', 'm3-promo2'], vp: 0, rewards: [a('reputation')] },
      { id: 'm3-b0', x: 34, y: 84, neighbors: ['m3-b2', 'm3-inf'], vp: 1, rewards: [disc()] },
      { id: 'm3-inf', x: 22, y: 84, neighbors: ['m3-b0'], vp: 2, infinite: true, rewards: [] },
    ],
    goals: [
      {
        id: 'm3-g1',
        title: 'Goal 1: Survey the Shallows',
        description: '1 point for each of your sonar discs at depth 1 or 2',
        metric: 'sonar-d12',
        firstBonus: 6,
        secondBonus: 3,
        coopThresholds: { 1: 7, 2: 11, 3: 14, 4: 17 },
      },
      {
        id: 'm3-g2',
        title: 'Goal 2: Journal the Depths',
        description: '1 point for each of your journal discs and submarines at depth 3, 4 or 5',
        metric: 'journal-vessel-d345',
        firstBonus: 4,
        secondBonus: 2,
        coopThresholds: { 1: 7, 2: 13, 3: 18, 4: 22 },
      },
      {
        id: 'm3-g3',
        title: 'Goal 3: Dedicated Research',
        description: '1 point for each field symbol of the kind you have most of. Whoever has the most of a kind gets 2 more',
        metric: 'best-field',
        firstBonus: 2,
        secondBonus: 0,
        fieldMajorityBonus: 2,
        coopThresholds: { 1: 7, 2: 12, 3: 15, 4: 16 },
      },
    ],
  },
];

export const SCENARIOS: ScenarioDef[] = PRINTED_MISSIONS;

export function scenarioById(id: ScenarioDef['id']): ScenarioDef {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0]!;
}

/** The mission data this game uses */
export function scenarioFor(state: Pick<EndeavorState, 'scenarioId' | 'dataVersion'>): ScenarioDef {
  if (isLegacyState(state)) return LEGACY_SCENARIOS.find((s) => s.id === state.scenarioId)!;
  return scenarioById(state.scenarioId);
}
