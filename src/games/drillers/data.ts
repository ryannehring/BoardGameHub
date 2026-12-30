import type {
  BarrierTile,
  CorridorTile,
  DrillerCardDef,
  MechDef,
  MechId,
  MilestoneDef,
  MineFloor,
  MineralType,
} from './types';

export interface MineralMarketInfo {
  name: string;
  /** "took a ruby", "3 rubies" */
  one: string;
  many: string;
  credits: number;
  marketSlots: readonly number[];
  overflowCredits: number;
  vp: number;
  color: string;
}

export const MINERAL_INFO: Record<MineralType, MineralMarketInfo> = {
  silver: {
    name: 'Silver',
    one: 'silver',
    many: 'silver',
    credits: 2,
    marketSlots: [2, 3, 3, 4],
    overflowCredits: 1,
    vp: 1,
    color: '#cbd5e1',
  },
  gold: {
    name: 'Gold',
    one: 'gold',
    many: 'gold',
    credits: 3,
    marketSlots: [3, 4, 5, 5],
    overflowCredits: 2,
    vp: 1,
    color: '#facc15',
  },
  sapphire: {
    name: 'Sapphire',
    one: 'a sapphire',
    many: 'sapphires',
    credits: 5,
    marketSlots: [5, 6, 7],
    overflowCredits: 3,
    vp: 2,
    color: '#38bdf8',
  },
  emerald: {
    name: 'Emerald',
    one: 'an emerald',
    many: 'emeralds',
    credits: 7,
    marketSlots: [7, 8, 9],
    overflowCredits: 4,
    vp: 3,
    color: '#34d399',
  },
  ruby: {
    name: 'Ruby',
    one: 'a ruby',
    many: 'rubies',
    credits: 10,
    marketSlots: [10, 12],
    overflowCredits: 5,
    vp: 4,
    color: '#fb7185',
  },
};

export const MINERAL_ORDER: readonly MineralType[] = [
  'silver',
  'gold',
  'sapphire',
  'emerald',
  'ruby',
];

export const FUEL_CAP_LEVELS = [10, 11, 12, 13] as const;
export const CARGO_CAP_LEVELS = [3, 4, 5, 6] as const;
export const UPGRADE_COSTS = [4, 6, 8] as const;
export const UPGRADE_VPS = [0, 1, 3, 6] as const;

export const CGE_RULES = {
  defaultMoveFuelCost: 3,
  defaultDrillFuelCost: 4,
  overdriveFuelGain: 3,
  damageDeckSize: 14,
  surfacePaidRepairCost: 5,
  surfaceDiscardCardCredits: 2,
  unusedShopRefreshVP: 1,
  batteryExhaustVpPenalty: 2,
  creditsPerEndgameVP: 5,
} as const;

export const FLOOR_STRANDED_PENALTY: readonly number[] = [0, -1, -1, -2, -3, -4, -5] as const;

export const MECHS: readonly MechDef[] = [
  {
    id: 'titan', mechColor: 'yellow', name: 'Titan', color: '#f59e0b', startFuelCap: 10, startCargoCap: 3,
    ability: { gain: '+1 Drill', price: '1 fuel', text: 'Once a turn, you get 1 Drill for only 1 fuel.' },
  },
  {
    id: 'strider', mechColor: 'blue', name: 'Strider', color: '#38bdf8', startFuelCap: 10, startCargoCap: 3,
    ability: { gain: '+1 Move', price: '1 fuel', text: 'Once a turn, you get 1 Move for only 1 fuel.' },
  },
  {
    id: 'hauler', mechColor: 'red', name: 'Hauler', color: '#ef4444', startFuelCap: 10, startCargoCap: 3,
    ability: { gain: '+1 credit', price: 'Floor 2+', text: 'Once a turn, you get 1 credit for free on Floor 2 or deeper.' },
  },
  {
    id: 'vector', mechColor: 'purple', name: 'Vector', color: '#c084fc', startFuelCap: 10, startCargoCap: 3,
    ability: { gain: '+1 Drill, +1 Move', price: '2 fuel', text: 'Once a turn, you get 1 Drill and 1 Move for 2 fuel.' },
  },
];

export const MECH_BY_ID: Record<MechId, MechDef> = Object.fromEntries(
  MECHS.map((m) => [m.id, m])
) as Record<MechId, MechDef>;

export const MILESTONES: readonly MilestoneDef[] = [
  { id: 'ms-deep-pioneer', vp: 3, progressThreshold: 3, otherPlayersCredits: 2 },
  { id: 'ms-barrier-breaker', vp: 4, progressThreshold: 5, otherPlayersCredits: 2 },
  { id: 'ms-gem-baron', vp: 5, progressThreshold: 7, otherPlayersCredits: 3 },
  { id: 'ms-max-rig', vp: 6, progressThreshold: 9, otherPlayersCredits: 3 },
];

export const MILESTONE_BY_ID: Record<string, MilestoneDef> = Object.fromEntries(MILESTONES.map((m) => [m.id, m]));

export const DRILLER_CARDS: readonly DrillerCardDef[] = [
  {
    id: 'start-torso',
    name: 'Mech Torso',
    kind: 'starter',
    tier: 'none',
    cost: 0,
    burnFuel: 2,
    fuelCost: 2,
    vp: 0,
    effect: { moves: 1, drills: 1 },
    copiesInShop: 0,
  },
  {
    id: 'start-thruster',
    name: 'Spider Leg',
    kind: 'starter',
    tier: 'none',
    cost: 0,
    burnFuel: 2,
    fuelCost: 2,
    vp: -1,
    effect: { moves: 2 },
    copiesInShop: 0,
  },
  {
    id: 'start-auger',
    name: 'Grabber',
    kind: 'starter',
    tier: 'none',
    cost: 0,
    burnFuel: 2,
    fuelCost: 4,
    vp: -1,
    effect: { drills: 2 },
    copiesInShop: 0,
  },
  {
    id: 'start-cell',
    name: 'Vintage Drill',
    kind: 'starter',
    tier: 'none',
    cost: 0,
    burnFuel: 3,
    fuelCost: 2,
    vp: -1,
    effect: { drills: 1 },
    copiesInShop: 0,
  },
  {
    id: 'start-clunker',
    name: 'Worn Actuator',
    kind: 'starter',
    tier: 'none',
    cost: 0,
    burnFuel: 1,
    fuelCost: 3,
    vp: -1,
    effect: { moves: 1, drills: 1 },
    copiesInShop: 0,
  },
  {
    id: 'card-damage',
    name: 'Damage',
    kind: 'damage',
    tier: 'none',
    cost: 0,
    burnFuel: 1,
    fuelCost: 1,
    vp: -2,
    effect: { draw: 1 },
    copiesInShop: 0,
  },
  {
    id: 'basic-hydraulic-drill',
    name: 'Hydraulic Drill',
    kind: 'action',
    tier: 'basic',
    cost: 3,
    burnFuel: 2,
    fuelCost: 2,
    vp: 1,
    effect: { drills: 2 },
    copiesInShop: 3,
  },
  {
    id: 'basic-cable-hoist',
    name: 'Cable Hoist',
    kind: 'action',
    tier: 'basic',
    cost: 3,
    burnFuel: 2,
    fuelCost: 2,
    vp: 1,
    effect: { moves: 2 },
    copiesInShop: 3,
  },
  {
    id: 'basic-high-octane',
    name: 'High-Octane Canister',
    kind: 'action',
    tier: 'basic',
    cost: 3,
    burnFuel: 4,
    fuelCost: 0,
    vp: 1,
    effect: { fuelGain: 4 },
    copiesInShop: 3,
  },
  {
    id: 'basic-field-welder',
    name: 'Field Welder',
    kind: 'action',
    tier: 'basic',
    cost: 4,
    burnFuel: 2,
    fuelCost: 2,
    vp: 1,
    effect: { repair: 1, drills: 1 },
    copiesInShop: 2,
  },
  {
    id: 'basic-seismic-scan',
    name: 'Seismic Scanner',
    kind: 'action',
    tier: 'basic',
    cost: 4,
    burnFuel: 2,
    fuelCost: 2,
    vp: 1,
    effect: { draw: 2, moves: 1 },
    copiesInShop: 2,
  },
  {
    id: 'basic-ore-chute',
    name: 'Pneumatic Ore Chute',
    kind: 'action',
    tier: 'basic',
    cost: 4,
    burnFuel: 2,
    fuelCost: 1,
    vp: 1,
    effect: { remoteSell: true, credits: 1 },
    copiesInShop: 2,
  },
  {
    id: 'basic-perm-refinery',
    name: 'Auto-Refinery',
    kind: 'permanent',
    tier: 'basic',
    cost: 5,
    burnFuel: 0,
    fuelCost: 0,
    vp: 2,
    effect: { passiveTag: 'sell-bonus-1' },
    copiesInShop: 2,
  },
  {
    id: 'basic-perm-cryo',
    name: 'Cryo Stasis Rack',
    kind: 'permanent',
    tier: 'basic',
    cost: 5,
    burnFuel: 0,
    fuelCost: 0,
    vp: 2,
    effect: { passiveTag: 'cheap-hold' },
    copiesInShop: 2,
  },
  {
    id: 'adv-zero-cost-overclock',
    name: 'Battery Overclock',
    kind: 'action',
    tier: 'advanced',
    cost: 0,
    requiresBattery: true,
    burnFuel: 3,
    fuelCost: 1,
    vp: 2,
    effect: { drills: 2, moves: 1 },
    copiesInShop: 2,
  },
  {
    id: 'adv-plasma-bore',
    name: 'Plasma Core Bore',
    kind: 'action',
    tier: 'advanced',
    cost: 5,
    requiresBattery: true,
    burnFuel: 3,
    fuelCost: 3,
    vp: 2,
    effect: { drills: 4 },
    copiesInShop: 3,
  },
  {
    id: 'adv-grav-elevator',
    name: 'Grav-Lift Thruster',
    kind: 'action',
    tier: 'advanced',
    cost: 5,
    requiresBattery: true,
    burnFuel: 3,
    fuelCost: 2,
    vp: 2,
    effect: { moves: 3, draw: 1 },
    copiesInShop: 2,
  },
  {
    id: 'adv-overflow-converter',
    name: 'Slag Reactor',
    kind: 'action',
    tier: 'advanced',
    cost: 4,
    requiresBattery: true,
    burnFuel: 3,
    fuelCost: 0,
    vp: 2,
    effect: { overflowMineralCost: true, drills: 3, moves: 1 },
    copiesInShop: 2,
  },
  {
    id: 'adv-fusion-core',
    name: 'Fusion Core',
    kind: 'action',
    tier: 'advanced',
    cost: 5,
    requiresBattery: true,
    burnFuel: 5,
    fuelCost: 0,
    vp: 2,
    effect: { fuelGain: 5, draw: 1 },
    copiesInShop: 2,
  },
  {
    id: 'adv-swarm-dock',
    name: 'Drone Swarm Dock',
    kind: 'action',
    tier: 'advanced',
    cost: 6,
    requiresBattery: true,
    burnFuel: 3,
    fuelCost: 2,
    vp: 3,
    effect: { rechargeDrone: true, drills: 2, moves: 1 },
    copiesInShop: 2,
  },
  {
    id: 'adv-nanite-bay',
    name: 'Nanite Overhaul',
    kind: 'action',
    tier: 'advanced',
    cost: 6,
    requiresBattery: true,
    burnFuel: 3,
    fuelCost: 2,
    vp: 3,
    effect: { repair: 2, credits: 2 },
    copiesInShop: 2,
  },
  {
    id: 'adv-quantum-excavator',
    name: 'Quantum Excavator',
    kind: 'action',
    tier: 'advanced',
    cost: 8,
    requiresBattery: true,
    burnFuel: 4,
    fuelCost: 3,
    vp: 4,
    effect: { drills: 3, moves: 2, draw: 1 },
    copiesInShop: 2,
  },
  {
    id: 'adv-perm-deep-cutter',
    name: 'Thermal Lance Rig',
    kind: 'permanent',
    tier: 'advanced',
    cost: 7,
    requiresBattery: true,
    burnFuel: 0,
    fuelCost: 0,
    vp: 3,
    effect: { passiveTag: 'extra-drill-deep' },
    copiesInShop: 2,
  },
  {
    id: 'adv-perm-winch',
    name: 'Mag-Lev Ascent Winch',
    kind: 'permanent',
    tier: 'advanced',
    cost: 7,
    requiresBattery: true,
    burnFuel: 0,
    fuelCost: 0,
    vp: 3,
    effect: { passiveTag: 'free-move-up' },
    copiesInShop: 2,
  },
  {
    id: 'adv-perm-welder',
    name: 'Surface Maintenance Bay',
    kind: 'permanent',
    tier: 'advanced',
    cost: 6,
    requiresBattery: true,
    burnFuel: 0,
    fuelCost: 0,
    vp: 3,
    effect: { passiveTag: 'surface-repair-free' },
    copiesInShop: 2,
  },
  {
    id: 'adv-perm-relay',
    name: 'Drone Fuel Siphon',
    kind: 'permanent',
    tier: 'advanced',
    cost: 6,
    requiresBattery: true,
    burnFuel: 0,
    fuelCost: 0,
    vp: 3,
    effect: { passiveTag: 'drone-fuel-1' },
    copiesInShop: 2,
  },
];

export const DRILLER_CARD_BY_ID: Record<string, DrillerCardDef> = Object.fromEntries(
  DRILLER_CARDS.map((c) => [c.id, c])
);

export function getDrillerCardDef(defId: string): DrillerCardDef {
  const def = DRILLER_CARD_BY_ID[defId];
  if (!def) throw new Error(`Unknown Drillers card: ${defId}`);
  return def;
}

export function buildMineFloors(): MineFloor[] {
  const mkCorridor = (
    id: string,
    name: string,
    floor: number,
    drillCost: number,
    vp: number,
    spawnsMinerals: MineralType[],
    extra?: Partial<CorridorTile>
  ): CorridorTile => ({
    id,
    name,
    floor,
    drillCost,
    vp,
    hasBattery: floor >= 2,
    spawnsMinerals,
    excavated: false,
    ...extra,
  });

  const mkBarrier = (
    id: string,
    name: string,
    floor: number,
    drillCost: number,
    vp: number,
    extra?: Partial<BarrierTile>
  ): BarrierTile => ({
    id,
    name,
    floor,
    drillCost,
    vp,
    hasBattery: true,
    broken: false,
    ...extra,
  });

  return [
    {
      level: 1,
      name: 'Upper Shafts',
      revealed: true,
      barrier: null,
      endgameFloorPenalty: -1,
      minerals: ['silver', 'silver', 'gold'],
      corridors: [
        mkCorridor('c1-a', 'Old Vent Tunnel', 1, 1, 2, ['silver', 'silver'], { hasBattery: true, bonusCredits: 1 }),
        mkCorridor('c1-b', 'Silver Seam', 1, 2, 2, ['silver', 'gold'], { bonusFuel: 1 }),
        mkCorridor('c1-c', 'Supply Cache', 1, 2, 3, ['gold'], { hasBattery: true, bonusCredits: 2 }),
      ],
    },
    {
      level: 2,
      name: 'Granite Galleries',
      revealed: true,
      barrier: null,
      endgameFloorPenalty: -1,
      minerals: ['silver', 'gold', 'gold'],
      corridors: [
        mkCorridor('c2-a', 'Gilded Drift', 2, 2, 3, ['gold', 'gold'], { hasBattery: true, bonusFuel: 1 }),
        mkCorridor('c2-b', 'Blue Vein Pocket', 2, 3, 3, ['gold', 'sapphire'], { hasBattery: true }),
        mkCorridor('c2-c', 'Abandoned Workshop', 2, 3, 3, ['silver', 'sapphire'], { bonusRepair: 1 }),
      ],
    },
    {
      level: 3,
      name: 'Crystal Caverns',
      revealed: false,
      endgameFloorPenalty: -2,
      barrier: mkBarrier(
        'b-3',
        'Reinforced Bulkhead',
        3,
        2,
        3,
        { bonusCredits: 2 }
      ),
      minerals: ['gold', 'sapphire', 'sapphire'],
      corridors: [
        mkCorridor('c3-a', 'Azure Fault', 3, 3, 4, ['sapphire', 'sapphire'], { bonusFuel: 1 }),
        mkCorridor('c3-b', 'Emerald Geode', 3, 3, 4, ['sapphire', 'emerald']),
        mkCorridor('c3-c', 'Sub-Level Depot', 3, 4, 4, ['gold', 'emerald'], { bonusDraw: 1 }),
      ],
    },
    {
      level: 4,
      name: 'Deep Vaults',
      revealed: false,
      endgameFloorPenalty: -3,
      barrier: mkBarrier(
        'b-4',
        'Titan Blast Door',
        4,
        3,
        4,
        { expandsAdvancedShop: true, bonusCredits: 2 }
      ),
      minerals: ['sapphire', 'emerald', 'emerald'],
      corridors: [
        mkCorridor('c4-a', 'Jade Fissure', 4, 3, 4, ['emerald', 'emerald'], { bonusFuel: 2 }),
        mkCorridor('c4-b', 'Crimson Trace', 4, 4, 5, ['sapphire', 'ruby']),
        mkCorridor('c4-c', 'Corporate Vault', 4, 4, 5, ['emerald', 'emerald'], { bonusCredits: 3 }),
      ],
    },
    {
      level: 5,
      name: 'Magma Conduits',
      revealed: false,
      endgameFloorPenalty: -4,
      barrier: mkBarrier(
        'b-5',
        'Basalt Crust',
        5,
        4,
        5,
        { bonusCredits: 3 }
      ),
      minerals: ['emerald', 'emerald', 'ruby'],
      corridors: [
        mkCorridor('c5-a', 'Ruby Chimney', 5, 4, 5, ['emerald', 'ruby']),
        mkCorridor('c5-b', 'Thermal Chamber', 5, 4, 6, ['ruby', 'ruby'], { bonusFuel: 2 }),
        mkCorridor('c5-c', 'Core Refinery', 5, 5, 6, ['emerald', 'ruby'], { bonusRepair: 1 }),
      ],
    },
    {
      level: 6,
      name: 'The Motherlode',
      revealed: false,
      endgameFloorPenalty: -5,
      barrier: mkBarrier(
        'b-6',
        'Obsidian Mantle',
        6,
        5,
        7,
        { bonusCredits: 4 }
      ),
      minerals: ['emerald', 'ruby', 'ruby'],
      corridors: [
        mkCorridor('c6-a', 'Heart of the Vein', 6, 5, 7, ['ruby', 'ruby']),
        mkCorridor('c6-b', 'Primordial Core', 6, 5, 8, ['ruby', 'ruby'], { bonusCredits: 3 }),
        mkCorridor('c6-c', 'Mythic Cavity', 6, 6, 9, ['ruby', 'ruby', 'emerald']),
      ],
    },
  ];
}
