/**
 * Deployments taken from the local Tabletop Simulator workshop save
 * "Star Wars Battle of Hoth". Coordinates are the mod's piece positions
 * snapped onto the 10 by 7 snowfield. The epic mission uses the wider map.
 * Briefings say in plain words who begins and how each side wins. No workshop art.
 */

export type TerrainKind =
  | 'open'
  | 'ridge'
  | 'rocks'
  | 'crevasse'
  | 'serac'
  | 'trench'
  | 'building'
  | 'wreckage';

export type Badge = 'shock' | 'eweb' | 'scout' | 'elite';

export type ScenarioId =
  | 'scout-mission'
  | 'speeder-counter'
  | 'enemy-spotted'
  | 'successful-landings'
  | 'hill-alpha'
  | 'retrieve-data'
  | 'outpost-attack'
  | 'medevac'
  | 'securing-positions'
  | 'shield-generators'
  | 'rebel-breakout'
  | 'under-siege'
  | 'enter-echo-base'
  | 'protect-transports'
  | 'south-gate'
  | 'echo-evacuation'
  | 'last-stand'
  | 'assault-on-hoth';

export interface MapHex {
  col: number;
  row: number;
}

export interface ScenarioUnit {
  side: 'rebel' | 'empire';
  kind: 'snowtrooper' | 'probe' | 'atat' | 'echo' | 'speeder' | 'artillery';
  col: number;
  row: number;
  figures: number;
  medalValue: number;
  badge?: Badge;
  /** Elite speeder that must leave a building before it can attack. */
  pinned?: boolean;
}

export interface HoldRule {
  side: 'rebel' | 'empire';
  hexes: MapHex[];
  medals: number;
  perHex: boolean;
  cap: number | null;
  permanent: boolean;
  infantryOnly: boolean;
  /** Win immediately when every listed hex is occupied by this side. */
  suddenAll?: boolean;
}

export interface ExitRule {
  side: 'rebel' | 'empire';
  hexes: MapHex[] | 'enemy-baseline';
  infantryOnly: boolean;
  medals: number;
  sudden: number | null;
}

export interface KillSudden {
  side: 'rebel' | 'empire';
  kind: ScenarioUnit['kind'];
  count: number;
}

export interface StructureScore {
  medals: number;
  suddenAll: boolean;
  suddenEach: boolean;
  side: 'rebel' | 'empire';
}

export interface WorkshopScenario {
  id: ScenarioId;
  name: string;
  briefing: string;
  rebelHand: number;
  empireHand: number;
  rebelGoal: number;
  empireGoal: number;
  first: 'rebel' | 'empire';
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
  terrain: { col: number; row: number; kind: TerrainKind }[];
  units: ScenarioUnit[];
  structures: { id: string; kind: 'shield' | 'ion'; col: number; row: number }[];
  noKill: ('rebel' | 'empire')[];
  hold: HoldRule | null;
  exits: ExitRule | null;
  killSudden: KillSudden | null;
  structuresScore: StructureScore | null;
  ion: { need: number; medals: number } | null;
  steepRidges: boolean;
  retreatFromAttacker: boolean;
  pinEliteSpeeders: boolean;
}

export const WORKSHOP_SCENARIOS: readonly WorkshopScenario[] = [
  {
    id: "scout-mission",
    name: "Imperial Scout Mission",
    briefing: "The Rebellion begins. 4 medals win. A destroyed unit of Probe Droids brings the Rebellion 2 medals.",
    rebelHand: 4,
    empireHand: 3,
    rebelGoal: 4,
    empireGoal: 4,
    first: "rebel",
    minCol: 0,
    maxCol: 9,
    minRow: 0,
    maxRow: 6,
    terrain: [
      {
        col: 2,
        row: 2,
        kind: "serac"
      },
      {
        col: 3,
        row: 1,
        kind: "serac"
      },
      {
        col: 3,
        row: 2,
        kind: "serac"
      },
      {
        col: 5,
        row: 1,
        kind: "crevasse"
      },
      {
        col: 6,
        row: 2,
        kind: "crevasse"
      },
      {
        col: 6,
        row: 4,
        kind: "crevasse"
      },
      {
        col: 6,
        row: 5,
        kind: "crevasse"
      },
      {
        col: 7,
        row: 4,
        kind: "serac"
      }
    ],
    units: [
      {
        side: "empire",
        kind: "snowtrooper",
        col: 0,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 0,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 1,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 1,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "probe",
        col: 2,
        row: 0,
        figures: 2,
        medalValue: 2
      },
      {
        side: "rebel",
        kind: "echo",
        col: 2,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 3,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 4,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "probe",
        col: 6,
        row: 1,
        figures: 2,
        medalValue: 2
      },
      {
        side: "rebel",
        kind: "echo",
        col: 6,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 7,
        row: 2,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 7,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 8,
        row: 2,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 8,
        row: 6,
        figures: 3,
        medalValue: 1
      }
    ],
    structures: [],
    noKill: [],
    hold: null,
    exits: null,
    killSudden: null,
    structuresScore: null,
    ion: null,
    steepRidges: false,
    retreatFromAttacker: false,
    pinEliteSpeeders: false
  },
  {
    id: "speeder-counter",
    name: "Snowspeeder Counter-Attack",
    briefing: "The Rebellion begins. 4 medals win.",
    rebelHand: 4,
    empireHand: 4,
    rebelGoal: 4,
    empireGoal: 4,
    first: "rebel",
    minCol: 0,
    maxCol: 9,
    minRow: 0,
    maxRow: 6,
    terrain: [
      {
        col: 2,
        row: 2,
        kind: "ridge"
      },
      {
        col: 3,
        row: 2,
        kind: "ridge"
      },
      {
        col: 4,
        row: 4,
        kind: "ridge"
      },
      {
        col: 6,
        row: 2,
        kind: "ridge"
      },
      {
        col: 6,
        row: 4,
        kind: "crevasse"
      },
      {
        col: 7,
        row: 2,
        kind: "ridge"
      },
      {
        col: 7,
        row: 4,
        kind: "crevasse"
      },
      {
        col: 8,
        row: 4,
        kind: "crevasse"
      }
    ],
    units: [
      {
        side: "rebel",
        kind: "speeder",
        col: 0,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 1,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 1,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "probe",
        col: 2,
        row: 1,
        figures: 2,
        medalValue: 0
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 3,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 3,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 4,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 5,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 6,
        row: 1,
        figures: 1,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 6,
        row: 2,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 6,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 7,
        row: 2,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 7,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 8,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 8,
        row: 6,
        figures: 3,
        medalValue: 1
      }
    ],
    structures: [],
    noKill: [],
    hold: null,
    exits: null,
    killSudden: null,
    structuresScore: null,
    ion: null,
    steepRidges: false,
    retreatFromAttacker: false,
    pinEliteSpeeders: false
  },
  {
    id: "enemy-spotted",
    name: "Enemy Spotted",
    briefing: "The Empire begins. 5 medals win. The AT-AT brings the Rebellion 2 medals.",
    rebelHand: 4,
    empireHand: 4,
    rebelGoal: 5,
    empireGoal: 5,
    first: "empire",
    minCol: 0,
    maxCol: 9,
    minRow: 0,
    maxRow: 6,
    terrain: [
      {
        col: 2,
        row: 3,
        kind: "rocks"
      },
      {
        col: 2,
        row: 4,
        kind: "rocks"
      },
      {
        col: 3,
        row: 2,
        kind: "rocks"
      },
      {
        col: 3,
        row: 3,
        kind: "serac"
      },
      {
        col: 3,
        row: 4,
        kind: "rocks"
      },
      {
        col: 4,
        row: 4,
        kind: "serac"
      },
      {
        col: 6,
        row: 1,
        kind: "rocks"
      },
      {
        col: 6,
        row: 2,
        kind: "rocks"
      },
      {
        col: 6,
        row: 3,
        kind: "rocks"
      },
      {
        col: 7,
        row: 1,
        kind: "rocks"
      },
      {
        col: 7,
        row: 2,
        kind: "rocks"
      },
      {
        col: 7,
        row: 5,
        kind: "ridge"
      },
      {
        col: 8,
        row: 4,
        kind: "ridge"
      }
    ],
    units: [
      {
        side: "empire",
        kind: "snowtrooper",
        col: 0,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 1,
        row: 0,
        figures: 1,
        medalValue: 2
      },
      {
        side: "rebel",
        kind: "echo",
        col: 1,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 2,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 2,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 2,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "probe",
        col: 3,
        row: 2,
        figures: 2,
        medalValue: 0
      },
      {
        side: "rebel",
        kind: "echo",
        col: 3,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 4,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 6,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 6,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 7,
        row: 2,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 7,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 8,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 8,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 8,
        row: 6,
        figures: 3,
        medalValue: 1
      }
    ],
    structures: [],
    noKill: [],
    hold: null,
    exits: null,
    killSudden: null,
    structuresScore: null,
    ion: null,
    steepRidges: false,
    retreatFromAttacker: false,
    pinEliteSpeeders: false
  },
  {
    id: "successful-landings",
    name: "Successful Landings",
    briefing: "The Empire begins. 4 medals win. The Rebellion has 1 medal as long as one of its units stands on the marked building.",
    rebelHand: 4,
    empireHand: 4,
    rebelGoal: 4,
    empireGoal: 4,
    first: "empire",
    minCol: 0,
    maxCol: 9,
    minRow: 0,
    maxRow: 6,
    terrain: [
      {
        col: 1,
        row: 2,
        kind: "serac"
      },
      {
        col: 1,
        row: 4,
        kind: "rocks"
      },
      {
        col: 2,
        row: 4,
        kind: "rocks"
      },
      {
        col: 5,
        row: 4,
        kind: "ridge"
      },
      {
        col: 5,
        row: 5,
        kind: "building"
      },
      {
        col: 6,
        row: 5,
        kind: "ridge"
      },
      {
        col: 7,
        row: 2,
        kind: "ridge"
      },
      {
        col: 7,
        row: 4,
        kind: "ridge"
      },
      {
        col: 7,
        row: 5,
        kind: "ridge"
      }
    ],
    units: [
      {
        side: "empire",
        kind: "atat",
        col: 0,
        row: 0,
        figures: 1,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 1,
        row: 4,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 1,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 2,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 2,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 3,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 4,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 5,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 6,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 6,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 7,
        row: 1,
        figures: 1,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 7,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 7,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 8,
        row: 1,
        figures: 4,
        medalValue: 1
      }
    ],
    structures: [],
    noKill: [],
    hold: {
      side: "rebel",
      hexes: [
        {
          col: 5,
          row: 5
        }
      ],
      medals: 1,
      perHex: false,
      cap: null,
      permanent: false,
      infantryOnly: false
    },
    exits: null,
    killSudden: null,
    structuresScore: null,
    ion: null,
    steepRidges: false,
    retreatFromAttacker: false,
    pinEliteSpeeders: false
  },
  {
    id: "hill-alpha",
    name: "Hill Alpha Defense",
    briefing: "The Empire begins. 5 medals win. The Rebellion has 2 medals as long as one of its units stands on the marked wreckage.",
    rebelHand: 5,
    empireHand: 5,
    rebelGoal: 5,
    empireGoal: 5,
    first: "empire",
    minCol: 0,
    maxCol: 9,
    minRow: 0,
    maxRow: 6,
    terrain: [
      {
        col: 1,
        row: 5,
        kind: "ridge"
      },
      {
        col: 1,
        row: 6,
        kind: "ridge"
      },
      {
        col: 2,
        row: 2,
        kind: "rocks"
      },
      {
        col: 2,
        row: 3,
        kind: "rocks"
      },
      {
        col: 2,
        row: 4,
        kind: "rocks"
      },
      {
        col: 4,
        row: 3,
        kind: "wreckage"
      },
      {
        col: 6,
        row: 1,
        kind: "ridge"
      },
      {
        col: 6,
        row: 2,
        kind: "rocks"
      },
      {
        col: 6,
        row: 3,
        kind: "rocks"
      },
      {
        col: 6,
        row: 6,
        kind: "building"
      },
      {
        col: 7,
        row: 2,
        kind: "rocks"
      },
      {
        col: 8,
        row: 2,
        kind: "ridge"
      }
    ],
    units: [
      {
        side: "empire",
        kind: "probe",
        col: 0,
        row: 2,
        figures: 2,
        medalValue: 0
      },
      {
        side: "rebel",
        kind: "echo",
        col: 1,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 2,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 2,
        row: 2,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 2,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "probe",
        col: 4,
        row: 0,
        figures: 2,
        medalValue: 0
      },
      {
        side: "rebel",
        kind: "artillery",
        col: 4,
        row: 3,
        figures: 1,
        medalValue: 0
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 6,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "artillery",
        col: 6,
        row: 6,
        figures: 1,
        medalValue: 0
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 7,
        row: 2,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 7,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 8,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 8,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 9,
        row: 4,
        figures: 3,
        medalValue: 1
      }
    ],
    structures: [],
    noKill: [],
    hold: {
      side: "rebel",
      hexes: [
        {
          col: 4,
          row: 3
        }
      ],
      medals: 2,
      perHex: false,
      cap: null,
      permanent: false,
      infantryOnly: false
    },
    exits: null,
    killSudden: null,
    structuresScore: null,
    ion: null,
    steepRidges: false,
    retreatFromAttacker: false,
    pinEliteSpeeders: false
  },
  {
    id: "retrieve-data",
    name: "Retrieve Imperial Data",
    briefing: "The Rebellion begins. 5 medals win. Does Rebel infantry stand on the marked shuttle wreck when a Rebel turn begins? Then the Rebellion wins 1 medal, every time. Destroyed Snowtroopers come back at the top edge of the map, at the end of the next Imperial turn.",
    rebelHand: 4,
    empireHand: 4,
    rebelGoal: 5,
    empireGoal: 5,
    first: "rebel",
    minCol: 0,
    maxCol: 9,
    minRow: 0,
    maxRow: 6,
    terrain: [
      {
        col: 0,
        row: 0,
        kind: "rocks"
      },
      {
        col: 0,
        row: 3,
        kind: "ridge"
      },
      {
        col: 1,
        row: 1,
        kind: "rocks"
      },
      {
        col: 2,
        row: 0,
        kind: "ridge"
      },
      {
        col: 2,
        row: 1,
        kind: "ridge"
      },
      {
        col: 2,
        row: 3,
        kind: "wreckage"
      },
      {
        col: 2,
        row: 5,
        kind: "trench"
      },
      {
        col: 3,
        row: 5,
        kind: "trench"
      },
      {
        col: 3,
        row: 6,
        kind: "wreckage"
      },
      {
        col: 4,
        row: 5,
        kind: "trench"
      },
      {
        col: 5,
        row: 3,
        kind: "ridge"
      },
      {
        col: 6,
        row: 0,
        kind: "crevasse"
      },
      {
        col: 6,
        row: 1,
        kind: "crevasse"
      },
      {
        col: 7,
        row: 3,
        kind: "ridge"
      },
      {
        col: 8,
        row: 3,
        kind: "ridge"
      }
    ],
    units: [
      {
        side: "empire",
        kind: "snowtrooper",
        col: 0,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 1,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 1,
        row: 6,
        figures: 3,
        medalValue: 1,
        badge: "scout"
      },
      {
        side: "empire",
        kind: "probe",
        col: 2,
        row: 3,
        figures: 2,
        medalValue: 0
      },
      {
        side: "rebel",
        kind: "echo",
        col: 2,
        row: 5,
        figures: 3,
        medalValue: 1,
        badge: "shock"
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 3,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 4,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 4,
        row: 5,
        figures: 3,
        medalValue: 1,
        badge: "shock"
      },
      {
        side: "rebel",
        kind: "echo",
        col: 5,
        row: 6,
        figures: 3,
        medalValue: 1,
        badge: "scout"
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 6,
        row: 3,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 7,
        row: 1,
        figures: 1,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 7,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 8,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 9,
        row: 6,
        figures: 3,
        medalValue: 1,
        badge: "shock"
      }
    ],
    structures: [],
    noKill: [],
    hold: null,
    exits: null,
    killSudden: null,
    structuresScore: null,
    ion: null,
    steepRidges: false,
    retreatFromAttacker: false,
    pinEliteSpeeders: false
  },
  {
    id: "outpost-attack",
    name: "Outpost Attack",
    briefing: "The Empire begins. 5 medals win. The first Imperial unit that enters the marked outpost wins 1 medal, for good. After 5 Rebel turns the Rebellion may once bring in two units of Snowspeeders instead of playing a card.",
    rebelHand: 4,
    empireHand: 4,
    rebelGoal: 5,
    empireGoal: 5,
    first: "empire",
    minCol: 0,
    maxCol: 9,
    minRow: 0,
    maxRow: 6,
    terrain: [
      {
        col: 0,
        row: 4,
        kind: "rocks"
      },
      {
        col: 1,
        row: 3,
        kind: "ridge"
      },
      {
        col: 2,
        row: 2,
        kind: "rocks"
      },
      {
        col: 2,
        row: 3,
        kind: "rocks"
      },
      {
        col: 2,
        row: 5,
        kind: "trench"
      },
      {
        col: 3,
        row: 5,
        kind: "trench"
      },
      {
        col: 4,
        row: 3,
        kind: "ridge"
      },
      {
        col: 4,
        row: 4,
        kind: "ridge"
      },
      {
        col: 5,
        row: 2,
        kind: "ridge"
      },
      {
        col: 5,
        row: 3,
        kind: "ridge"
      },
      {
        col: 5,
        row: 4,
        kind: "building"
      },
      {
        col: 5,
        row: 5,
        kind: "ridge"
      },
      {
        col: 6,
        row: 3,
        kind: "crevasse"
      },
      {
        col: 6,
        row: 5,
        kind: "ridge"
      },
      {
        col: 7,
        row: 1,
        kind: "rocks"
      },
      {
        col: 7,
        row: 4,
        kind: "crevasse"
      },
      {
        col: 7,
        row: 5,
        kind: "ridge"
      },
      {
        col: 8,
        row: 5,
        kind: "ridge"
      },
      {
        col: 9,
        row: 2,
        kind: "rocks"
      }
    ],
    units: [
      {
        side: "empire",
        kind: "atat",
        col: 0,
        row: 0,
        figures: 1,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 0,
        row: 2,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 0,
        row: 6,
        figures: 3,
        medalValue: 1,
        badge: "elite"
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 1,
        row: 0,
        figures: 4,
        medalValue: 1,
        badge: "eweb"
      },
      {
        side: "empire",
        kind: "probe",
        col: 1,
        row: 2,
        figures: 2,
        medalValue: 0
      },
      {
        side: "rebel",
        kind: "echo",
        col: 2,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 3,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "probe",
        col: 4,
        row: 0,
        figures: 2,
        medalValue: 0
      },
      {
        side: "rebel",
        kind: "echo",
        col: 4,
        row: 4,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 5,
        row: 4,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "artillery",
        col: 5,
        row: 5,
        figures: 1,
        medalValue: 0
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 6,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 6,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 7,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 7,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 9,
        row: 0,
        figures: 1,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 9,
        row: 2,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 9,
        row: 6,
        figures: 3,
        medalValue: 1,
        badge: "elite"
      }
    ],
    structures: [],
    noKill: [],
    hold: {
      side: "empire",
      hexes: [
        {
          col: 5,
          row: 4
        }
      ],
      medals: 1,
      perHex: false,
      cap: null,
      permanent: true,
      infantryOnly: false
    },
    exits: null,
    killSudden: null,
    structuresScore: null,
    ion: null,
    steepRidges: false,
    retreatFromAttacker: false,
    pinEliteSpeeders: false
  },
  {
    id: "medevac",
    name: "Medevac",
    briefing: "The Empire begins. 5 medals win. A Rebel officer waits for help (the gold star). A Rebel unit on his hex carries him along. If it leaves the map at a marked hex, the Rebellion wins at once. If an Imperial unit reaches him while he is alone, the Empire wins at once. A purple arrow pushes units away from the attacker in this mission.",
    rebelHand: 4,
    empireHand: 4,
    rebelGoal: 5,
    empireGoal: 5,
    first: "empire",
    minCol: 0,
    maxCol: 9,
    minRow: 0,
    maxRow: 6,
    terrain: [
      {
        col: 1,
        row: 3,
        kind: "serac"
      },
      {
        col: 1,
        row: 5,
        kind: "rocks"
      },
      {
        col: 2,
        row: 4,
        kind: "serac"
      },
      {
        col: 2,
        row: 5,
        kind: "rocks"
      },
      {
        col: 2,
        row: 6,
        kind: "rocks"
      },
      {
        col: 3,
        row: 4,
        kind: "rocks"
      },
      {
        col: 3,
        row: 6,
        kind: "serac"
      },
      {
        col: 5,
        row: 3,
        kind: "trench"
      },
      {
        col: 6,
        row: 2,
        kind: "trench"
      },
      {
        col: 6,
        row: 4,
        kind: "crevasse"
      },
      {
        col: 7,
        row: 2,
        kind: "rocks"
      },
      {
        col: 7,
        row: 3,
        kind: "trench"
      },
      {
        col: 7,
        row: 4,
        kind: "trench"
      },
      {
        col: 8,
        row: 4,
        kind: "rocks"
      }
    ],
    units: [
      {
        side: "empire",
        kind: "snowtrooper",
        col: 0,
        row: 2,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 0,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 1,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 2,
        row: 0,
        figures: 1,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 3,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 3,
        row: 3,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 5,
        row: 3,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 6,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 6,
        row: 2,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 6,
        row: 6,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 7,
        row: 3,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 7,
        row: 4,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 8,
        row: 3,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 8,
        row: 5,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 9,
        row: 0,
        figures: 4,
        medalValue: 1
      }
    ],
    structures: [],
    noKill: [],
    hold: null,
    exits: null,
    killSudden: null,
    structuresScore: null,
    ion: null,
    steepRidges: false,
    retreatFromAttacker: true,
    pinEliteSpeeders: false
  },
  {
    id: "securing-positions",
    name: "Securing Defensive Positions",
    briefing: "The Rebellion begins. 4 medals win. The Rebellion also wins at once when its units stand on all three marked hexes at the same time.",
    rebelHand: 4,
    empireHand: 4,
    rebelGoal: 4,
    empireGoal: 4,
    first: "rebel",
    minCol: 0,
    maxCol: 9,
    minRow: 0,
    maxRow: 6,
    terrain: [
      {
        col: 0,
        row: 2,
        kind: "crevasse"
      },
      {
        col: 0,
        row: 3,
        kind: "ridge"
      },
      {
        col: 1,
        row: 3,
        kind: "crevasse"
      },
      {
        col: 3,
        row: 4,
        kind: "ridge"
      },
      {
        col: 4,
        row: 1,
        kind: "rocks"
      },
      {
        col: 4,
        row: 2,
        kind: "rocks"
      },
      {
        col: 4,
        row: 3,
        kind: "rocks"
      },
      {
        col: 5,
        row: 1,
        kind: "rocks"
      },
      {
        col: 5,
        row: 2,
        kind: "ridge"
      },
      {
        col: 5,
        row: 3,
        kind: "rocks"
      },
      {
        col: 6,
        row: 2,
        kind: "rocks"
      },
      {
        col: 6,
        row: 3,
        kind: "ridge"
      },
      {
        col: 6,
        row: 5,
        kind: "rocks"
      },
      {
        col: 7,
        row: 3,
        kind: "rocks"
      },
      {
        col: 8,
        row: 2,
        kind: "trench"
      },
      {
        col: 8,
        row: 3,
        kind: "wreckage"
      },
      {
        col: 9,
        row: 2,
        kind: "rocks"
      },
      {
        col: 9,
        row: 4,
        kind: "rocks"
      }
    ],
    units: [
      {
        side: "empire",
        kind: "snowtrooper",
        col: 0,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 1,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 1,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 2,
        row: 6,
        figures: 3,
        medalValue: 1,
        badge: "shock"
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 3,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 3,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 4,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 5,
        row: 0,
        figures: 4,
        medalValue: 1,
        badge: "eweb"
      },
      {
        side: "rebel",
        kind: "echo",
        col: 5,
        row: 6,
        figures: 3,
        medalValue: 1,
        badge: "scout"
      },
      {
        side: "rebel",
        kind: "echo",
        col: 6,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 7,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 7,
        row: 6,
        figures: 3,
        medalValue: 1,
        badge: "shock"
      },
      {
        side: "rebel",
        kind: "echo",
        col: 8,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 9,
        row: 0,
        figures: 4,
        medalValue: 1
      }
    ],
    structures: [],
    noKill: [],
    hold: {
      side: "rebel",
      hexes: [
        {
          col: 8,
          row: 3
        },
        {
          col: 5,
          row: 2
        },
        {
          col: 0,
          row: 3
        }
      ],
      medals: 0,
      perHex: true,
      cap: null,
      permanent: false,
      infantryOnly: false,
      suddenAll: true
    },
    exits: null,
    killSudden: null,
    structuresScore: null,
    ion: null,
    steepRidges: false,
    retreatFromAttacker: false,
    pinEliteSpeeders: false
  },
  {
    id: "shield-generators",
    name: "Shield Generators",
    briefing: "The Empire begins. The Rebellion wins with 5 medals. The Empire wins when both shield generators are destroyed, and only a blast does that. It gets no medals for destroyed units.",
    rebelHand: 4,
    empireHand: 4,
    rebelGoal: 5,
    empireGoal: 99,
    first: "empire",
    minCol: 0,
    maxCol: 9,
    minRow: 0,
    maxRow: 6,
    terrain: [
      {
        col: 0,
        row: 3,
        kind: "ridge"
      },
      {
        col: 0,
        row: 5,
        kind: "trench"
      },
      {
        col: 1,
        row: 5,
        kind: "trench"
      },
      {
        col: 3,
        row: 2,
        kind: "ridge"
      },
      {
        col: 3,
        row: 5,
        kind: "trench"
      },
      {
        col: 5,
        row: 1,
        kind: "wreckage"
      },
      {
        col: 5,
        row: 4,
        kind: "rocks"
      },
      {
        col: 7,
        row: 2,
        kind: "ridge"
      },
      {
        col: 7,
        row: 5,
        kind: "trench"
      },
      {
        col: 8,
        row: 5,
        kind: "trench"
      },
      {
        col: 9,
        row: 2,
        kind: "wreckage"
      }
    ],
    units: [
      {
        side: "empire",
        kind: "snowtrooper",
        col: 0,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 0,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 1,
        row: 0,
        figures: 1,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 1,
        row: 1,
        figures: 4,
        medalValue: 1,
        badge: "eweb"
      },
      {
        side: "rebel",
        kind: "echo",
        col: 1,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 2,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "artillery",
        col: 2,
        row: 5,
        figures: 1,
        medalValue: 0
      },
      {
        side: "rebel",
        kind: "echo",
        col: 3,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 4,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 5,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 5,
        row: 4,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 6,
        row: 0,
        figures: 1,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 6,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "artillery",
        col: 6,
        row: 5,
        figures: 1,
        medalValue: 0
      },
      {
        side: "rebel",
        kind: "echo",
        col: 7,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 7,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 8,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 9,
        row: 0,
        figures: 1,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 9,
        row: 2,
        figures: 4,
        medalValue: 1,
        badge: "shock"
      }
    ],
    structures: [
      {
        kind: "shield",
        col: 1,
        row: 6,
        id: "s1"
      },
      {
        kind: "shield",
        col: 8,
        row: 6,
        id: "s2"
      }
    ],
    noKill: [
      "empire"
    ],
    hold: null,
    exits: null,
    killSudden: null,
    structuresScore: {
      medals: 0,
      suddenAll: true,
      suddenEach: false,
      side: "empire"
    },
    ion: null,
    steepRidges: false,
    retreatFromAttacker: false,
    pinEliteSpeeders: false
  },
  {
    id: "rebel-breakout",
    name: "Rebel Breakout",
    briefing: "The Rebellion begins. 5 medals win. A Rebel unit that leaves the map at the top edge wins 1 medal. A destroyed unit of Probe Droids brings the Rebellion 1 medal. The ridges are steep: a step up costs 2 hexes, but not from one ridge to the next.",
    rebelHand: 3,
    empireHand: 4,
    rebelGoal: 5,
    empireGoal: 5,
    first: "rebel",
    minCol: 0,
    maxCol: 9,
    minRow: 0,
    maxRow: 6,
    terrain: [
      {
        col: 0,
        row: 1,
        kind: "rocks"
      },
      {
        col: 0,
        row: 3,
        kind: "ridge"
      },
      {
        col: 1,
        row: 3,
        kind: "ridge"
      },
      {
        col: 2,
        row: 3,
        kind: "ridge"
      },
      {
        col: 2,
        row: 6,
        kind: "rocks"
      },
      {
        col: 3,
        row: 0,
        kind: "rocks"
      },
      {
        col: 3,
        row: 2,
        kind: "ridge"
      },
      {
        col: 3,
        row: 3,
        kind: "crevasse"
      },
      {
        col: 3,
        row: 4,
        kind: "ridge"
      },
      {
        col: 3,
        row: 6,
        kind: "wreckage"
      },
      {
        col: 4,
        row: 3,
        kind: "ridge"
      },
      {
        col: 5,
        row: 3,
        kind: "ridge"
      },
      {
        col: 6,
        row: 0,
        kind: "rocks"
      },
      {
        col: 8,
        row: 5,
        kind: "ridge"
      },
      {
        col: 8,
        row: 6,
        kind: "rocks"
      },
      {
        col: 9,
        row: 2,
        kind: "rocks"
      },
      {
        col: 9,
        row: 6,
        kind: "rocks"
      }
    ],
    units: [
      {
        side: "empire",
        kind: "snowtrooper",
        col: 1,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 1,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 1,
        row: 6,
        figures: 3,
        medalValue: 1,
        badge: "scout"
      },
      {
        side: "rebel",
        kind: "echo",
        col: 2,
        row: 6,
        figures: 3,
        medalValue: 1,
        badge: "shock"
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 3,
        row: 0,
        figures: 4,
        medalValue: 1,
        badge: "eweb"
      },
      {
        side: "rebel",
        kind: "echo",
        col: 3,
        row: 6,
        figures: 3,
        medalValue: 1,
        badge: "shock"
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 4,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 4,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 4,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 6,
        row: 6,
        figures: 3,
        medalValue: 1,
        badge: "shock"
      },
      {
        side: "empire",
        kind: "probe",
        col: 7,
        row: 0,
        figures: 2,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 7,
        row: 6,
        figures: 3,
        medalValue: 1,
        badge: "shock"
      },
      {
        side: "rebel",
        kind: "echo",
        col: 8,
        row: 5,
        figures: 3,
        medalValue: 1,
        badge: "elite"
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 9,
        row: 2,
        figures: 4,
        medalValue: 1
      }
    ],
    structures: [],
    noKill: [],
    hold: null,
    exits: {
      side: "rebel",
      hexes: "enemy-baseline",
      infantryOnly: false,
      medals: 1,
      sudden: null
    },
    killSudden: null,
    structuresScore: null,
    ion: null,
    steepRidges: true,
    retreatFromAttacker: false,
    pinEliteSpeeders: false
  },
  {
    id: "under-siege",
    name: "Under Siege",
    briefing: "The Empire begins. 4 medals win. The Empire has 1 medal as long as one of its infantry units stands on a marked hex of the base. A purple arrow pushes units away from the attacker in this mission. Instead of playing a card, both sides may pass: all their cards go, and one fewer comes in.",
    rebelHand: 5,
    empireHand: 5,
    rebelGoal: 4,
    empireGoal: 4,
    first: "empire",
    minCol: 0,
    maxCol: 9,
    minRow: 0,
    maxRow: 6,
    terrain: [
      {
        col: 1,
        row: 1,
        kind: "ridge"
      },
      {
        col: 1,
        row: 4,
        kind: "wreckage"
      },
      {
        col: 2,
        row: 4,
        kind: "building"
      },
      {
        col: 2,
        row: 5,
        kind: "building"
      },
      {
        col: 3,
        row: 1,
        kind: "ridge"
      },
      {
        col: 4,
        row: 2,
        kind: "ridge"
      },
      {
        col: 5,
        row: 5,
        kind: "ridge"
      },
      {
        col: 6,
        row: 4,
        kind: "wreckage"
      },
      {
        col: 7,
        row: 2,
        kind: "ridge"
      }
    ],
    units: [
      {
        side: "rebel",
        kind: "speeder",
        col: 0,
        row: 5,
        figures: 4,
        medalValue: 1,
        badge: "elite"
      },
      {
        side: "rebel",
        kind: "echo",
        col: 1,
        row: 4,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 1,
        row: 6,
        figures: 4,
        medalValue: 1,
        badge: "elite"
      },
      {
        side: "rebel",
        kind: "artillery",
        col: 2,
        row: 4,
        figures: 1,
        medalValue: 0
      },
      {
        side: "rebel",
        kind: "artillery",
        col: 2,
        row: 5,
        figures: 1,
        medalValue: 0
      },
      {
        side: "rebel",
        kind: "echo",
        col: 2,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 3,
        row: 3,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 3,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 4,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 5,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 6,
        row: 0,
        figures: 1,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 6,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 8,
        row: 2,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 8,
        row: 3,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 8,
        row: 4,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 8,
        row: 5,
        figures: 1,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 8,
        row: 6,
        figures: 4,
        medalValue: 1
      }
    ],
    structures: [],
    noKill: [],
    hold: {
      side: "empire",
      hexes: [
        {
          col: 2,
          row: 6
        },
        {
          col: 1,
          row: 5
        },
        {
          col: 1,
          row: 6
        },
        {
          col: 0,
          row: 5
        },
        {
          col: 0,
          row: 6
        }
      ],
      medals: 1,
      perHex: true,
      cap: 1,
      permanent: false,
      infantryOnly: true
    },
    exits: null,
    killSudden: null,
    structuresScore: null,
    ion: null,
    steepRidges: false,
    retreatFromAttacker: true,
    pinEliteSpeeders: false
  },
  {
    id: "enter-echo-base",
    name: "Enter Echo Base",
    briefing: "The Empire begins. The Rebellion wins with 5 medals, or when every AT-AT is destroyed. The Empire wins when 3 of its infantry units have left the map at the marked hexes. It gets no medals for destroyed units. At the end of each Imperial turn, new Snowtroopers may land next to an AT-AT.",
    rebelHand: 4,
    empireHand: 4,
    rebelGoal: 5,
    empireGoal: 99,
    first: "empire",
    minCol: 0,
    maxCol: 9,
    minRow: 0,
    maxRow: 6,
    terrain: [
      {
        col: 1,
        row: 4,
        kind: "trench"
      },
      {
        col: 2,
        row: 4,
        kind: "trench"
      },
      {
        col: 2,
        row: 6,
        kind: "building"
      },
      {
        col: 3,
        row: 5,
        kind: "ridge"
      },
      {
        col: 4,
        row: 5,
        kind: "ridge"
      },
      {
        col: 5,
        row: 2,
        kind: "ridge"
      },
      {
        col: 5,
        row: 5,
        kind: "trench"
      },
      {
        col: 7,
        row: 4,
        kind: "trench"
      },
      {
        col: 7,
        row: 6,
        kind: "building"
      },
      {
        col: 8,
        row: 4,
        kind: "trench"
      }
    ],
    units: [
      {
        side: "empire",
        kind: "snowtrooper",
        col: 0,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 0,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 1,
        row: 0,
        figures: 1,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 2,
        row: 4,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 2,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "artillery",
        col: 3,
        row: 5,
        figures: 1,
        medalValue: 0
      },
      {
        side: "empire",
        kind: "atat",
        col: 4,
        row: 0,
        figures: 1,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 5,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 6,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 7,
        row: 0,
        figures: 1,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 7,
        row: 4,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 7,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 9,
        row: 6,
        figures: 3,
        medalValue: 1
      }
    ],
    structures: [],
    noKill: [
      "empire"
    ],
    hold: null,
    exits: {
      side: "empire",
      hexes: [
        {
          col: 7,
          row: 6
        },
        {
          col: 2,
          row: 6
        }
      ],
      infantryOnly: true,
      medals: 0,
      sudden: 3
    },
    killSudden: {
      side: "rebel",
      kind: "atat",
      count: 3
    },
    structuresScore: null,
    ion: null,
    steepRidges: false,
    retreatFromAttacker: false,
    pinEliteSpeeders: false
  },
  {
    id: "protect-transports",
    name: "Protect Rebel Transports",
    briefing: "The Empire begins. The Rebellion wins with 3 medals from the ion cannon. The cannon charges at the end of each Rebel turn. With 3 charges the Rebellion may fire it instead of playing a card, for 1 medal. The Empire wins when it destroys the cannon, and only a blast does that. Destroyed units bring no medals here.",
    rebelHand: 4,
    empireHand: 4,
    rebelGoal: 3,
    empireGoal: 99,
    first: "empire",
    minCol: 0,
    maxCol: 9,
    minRow: 0,
    maxRow: 6,
    terrain: [
      {
        col: 0,
        row: 4,
        kind: "ridge"
      },
      {
        col: 0,
        row: 5,
        kind: "rocks"
      },
      {
        col: 1,
        row: 4,
        kind: "trench"
      },
      {
        col: 2,
        row: 4,
        kind: "trench"
      },
      {
        col: 2,
        row: 5,
        kind: "ridge"
      },
      {
        col: 3,
        row: 5,
        kind: "ridge"
      },
      {
        col: 3,
        row: 6,
        kind: "ridge"
      },
      {
        col: 4,
        row: 1,
        kind: "crevasse"
      },
      {
        col: 4,
        row: 2,
        kind: "crevasse"
      },
      {
        col: 4,
        row: 5,
        kind: "ridge"
      },
      {
        col: 4,
        row: 6,
        kind: "ridge"
      },
      {
        col: 5,
        row: 2,
        kind: "ridge"
      },
      {
        col: 6,
        row: 3,
        kind: "crevasse"
      },
      {
        col: 6,
        row: 5,
        kind: "trench"
      },
      {
        col: 7,
        row: 2,
        kind: "crevasse"
      },
      {
        col: 7,
        row: 5,
        kind: "trench"
      }
    ],
    units: [
      {
        side: "rebel",
        kind: "echo",
        col: 0,
        row: 4,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 1,
        row: 0,
        figures: 4,
        medalValue: 1,
        badge: "elite"
      },
      {
        side: "rebel",
        kind: "echo",
        col: 1,
        row: 4,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 2,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 2,
        row: 4,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "artillery",
        col: 2,
        row: 5,
        figures: 1,
        medalValue: 0
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 3,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 3,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 4,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 5,
        row: 0,
        figures: 1,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 6,
        row: 0,
        figures: 4,
        medalValue: 1,
        badge: "shock"
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 6,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 6,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 7,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 7,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 8,
        row: 1,
        figures: 4,
        medalValue: 1
      }
    ],
    structures: [
      {
        kind: "ion",
        col: 3,
        row: 6,
        id: "s1"
      }
    ],
    noKill: [
      "rebel",
      "empire"
    ],
    hold: null,
    exits: null,
    killSudden: null,
    structuresScore: {
      medals: 0,
      suddenAll: false,
      suddenEach: true,
      side: "empire"
    },
    ion: {
      need: 3,
      medals: 1
    },
    steepRidges: false,
    retreatFromAttacker: false,
    pinEliteSpeeders: false
  },
  {
    id: "south-gate",
    name: "South Gate Retreat",
    briefing: "The Rebellion begins. It wins with 5 medals. Each Rebel infantry unit that leaves the map at a marked hex brings 1. The Empire wins when it has destroyed 4 units of Echo Troopers. Destroyed Imperial units bring no medals here.",
    rebelHand: 5,
    empireHand: 4,
    rebelGoal: 5,
    empireGoal: 99,
    first: "rebel",
    minCol: 0,
    maxCol: 9,
    minRow: 0,
    maxRow: 6,
    terrain: [
      {
        col: 1,
        row: 5,
        kind: "rocks"
      },
      {
        col: 2,
        row: 3,
        kind: "rocks"
      },
      {
        col: 2,
        row: 4,
        kind: "rocks"
      },
      {
        col: 3,
        row: 4,
        kind: "serac"
      },
      {
        col: 4,
        row: 4,
        kind: "serac"
      },
      {
        col: 4,
        row: 6,
        kind: "building"
      },
      {
        col: 5,
        row: 4,
        kind: "crevasse"
      },
      {
        col: 5,
        row: 6,
        kind: "building"
      },
      {
        col: 6,
        row: 1,
        kind: "crevasse"
      },
      {
        col: 6,
        row: 3,
        kind: "trench"
      },
      {
        col: 6,
        row: 4,
        kind: "serac"
      },
      {
        col: 6,
        row: 5,
        kind: "rocks"
      },
      {
        col: 7,
        row: 2,
        kind: "crevasse"
      }
    ],
    units: [
      {
        side: "rebel",
        kind: "echo",
        col: 0,
        row: 3,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 0,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 1,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 1,
        row: 3,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 2,
        row: 0,
        figures: 1,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 2,
        row: 3,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 3,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 3,
        row: 3,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 5,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 5,
        row: 3,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 6,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 6,
        row: 3,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 7,
        row: 3,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 8,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 8,
        row: 4,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 9,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "artillery",
        col: 9,
        row: 4,
        figures: 1,
        medalValue: 0
      }
    ],
    structures: [],
    noKill: [
      "rebel"
    ],
    hold: null,
    exits: {
      side: "rebel",
      hexes: [
        {
          col: 4,
          row: 6
        },
        {
          col: 5,
          row: 6
        }
      ],
      infantryOnly: true,
      medals: 1,
      sudden: null
    },
    killSudden: {
      side: "empire",
      kind: "echo",
      count: 4
    },
    structuresScore: null,
    ion: null,
    steepRidges: false,
    retreatFromAttacker: false,
    pinEliteSpeeders: false
  },
  {
    id: "echo-evacuation",
    name: "Echo Base Evacuation",
    briefing: "The Rebellion begins. 5 medals win. A Rebel unit that leaves the map at the top edge wins 1 medal. The side on the marked ridge draws 1 more card at the end of its turn. If it loses the ridge, it gives 1 card away.",
    rebelHand: 4,
    empireHand: 4,
    rebelGoal: 5,
    empireGoal: 5,
    first: "rebel",
    minCol: 0,
    maxCol: 9,
    minRow: 0,
    maxRow: 6,
    terrain: [
      {
        col: 0,
        row: 2,
        kind: "rocks"
      },
      {
        col: 0,
        row: 4,
        kind: "rocks"
      },
      {
        col: 1,
        row: 3,
        kind: "rocks"
      },
      {
        col: 2,
        row: 2,
        kind: "rocks"
      },
      {
        col: 2,
        row: 3,
        kind: "ridge"
      },
      {
        col: 2,
        row: 4,
        kind: "rocks"
      },
      {
        col: 3,
        row: 3,
        kind: "rocks"
      },
      {
        col: 3,
        row: 4,
        kind: "rocks"
      },
      {
        col: 4,
        row: 2,
        kind: "ridge"
      },
      {
        col: 5,
        row: 2,
        kind: "rocks"
      },
      {
        col: 5,
        row: 5,
        kind: "crevasse"
      },
      {
        col: 6,
        row: 3,
        kind: "ridge"
      },
      {
        col: 6,
        row: 4,
        kind: "crevasse"
      },
      {
        col: 7,
        row: 2,
        kind: "crevasse"
      },
      {
        col: 8,
        row: 4,
        kind: "rocks"
      }
    ],
    units: [
      {
        side: "empire",
        kind: "snowtrooper",
        col: 0,
        row: 2,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 0,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 1,
        row: 3,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 2,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 2,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 2,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 4,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 4,
        row: 4,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 4,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 5,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 5,
        row: 6,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 6,
        row: 1,
        figures: 1,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 6,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 8,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 8,
        row: 4,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 8,
        row: 5,
        figures: 3,
        medalValue: 1
      }
    ],
    structures: [],
    noKill: [],
    hold: null,
    exits: {
      side: "rebel",
      hexes: "enemy-baseline",
      infantryOnly: false,
      medals: 1,
      sudden: null
    },
    killSudden: null,
    structuresScore: null,
    ion: null,
    steepRidges: false,
    retreatFromAttacker: false,
    pinEliteSpeeders: false
  },
  {
    id: "last-stand",
    name: "Last Stand",
    briefing: "The Rebellion begins. 5 medals win. The first Imperial unit on the marked ridge wins 2 medals, for good. A Rebel unit that leaves the map at the marked hex on the edge wins 1 medal. A purple arrow pushes units away from the attacker in this mission. Instead of playing a card, both sides may pass: all their cards go, and one fewer comes in.",
    rebelHand: 5,
    empireHand: 5,
    rebelGoal: 5,
    empireGoal: 5,
    first: "rebel",
    minCol: 0,
    maxCol: 9,
    minRow: 0,
    maxRow: 6,
    terrain: [
      {
        col: 1,
        row: 3,
        kind: "ridge"
      },
      {
        col: 1,
        row: 5,
        kind: "wreckage"
      },
      {
        col: 2,
        row: 2,
        kind: "ridge"
      },
      {
        col: 2,
        row: 3,
        kind: "rocks"
      },
      {
        col: 3,
        row: 2,
        kind: "crevasse"
      },
      {
        col: 4,
        row: 2,
        kind: "trench"
      },
      {
        col: 4,
        row: 3,
        kind: "ridge"
      },
      {
        col: 4,
        row: 4,
        kind: "trench"
      },
      {
        col: 5,
        row: 3,
        kind: "trench"
      },
      {
        col: 5,
        row: 4,
        kind: "ridge"
      },
      {
        col: 6,
        row: 1,
        kind: "ridge"
      },
      {
        col: 6,
        row: 2,
        kind: "wreckage"
      },
      {
        col: 6,
        row: 4,
        kind: "rocks"
      },
      {
        col: 7,
        row: 1,
        kind: "ridge"
      },
      {
        col: 7,
        row: 4,
        kind: "ridge"
      },
      {
        col: 7,
        row: 5,
        kind: "ridge"
      },
      {
        col: 7,
        row: 6,
        kind: "ridge"
      },
      {
        col: 8,
        row: 2,
        kind: "serac"
      },
      {
        col: 8,
        row: 4,
        kind: "serac"
      }
    ],
    units: [
      {
        side: "empire",
        kind: "atat",
        col: 0,
        row: 0,
        figures: 1,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 0,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 1,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 1,
        row: 5,
        figures: 3,
        medalValue: 1,
        badge: "eweb"
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 2,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 4,
        row: 2,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "artillery",
        col: 4,
        row: 3,
        figures: 1,
        medalValue: 0
      },
      {
        side: "rebel",
        kind: "echo",
        col: 4,
        row: 4,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 5,
        row: 2,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 5,
        row: 3,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 5,
        row: 4,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 6,
        row: 2,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 8,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 8,
        row: 5,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 9,
        row: 0,
        figures: 1,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 9,
        row: 6,
        figures: 4,
        medalValue: 1
      }
    ],
    structures: [],
    noKill: [],
    hold: {
      side: "empire",
      hexes: [
        {
          col: 4,
          row: 3
        }
      ],
      medals: 2,
      perHex: false,
      cap: null,
      permanent: true,
      infantryOnly: false
    },
    exits: {
      side: "rebel",
      hexes: [
        {
          col: 0,
          row: 6
        }
      ],
      infantryOnly: false,
      medals: 1,
      sudden: null
    },
    killSudden: null,
    structuresScore: null,
    ion: null,
    steepRidges: false,
    retreatFromAttacker: true,
    pinEliteSpeeders: false
  },
  {
    id: "assault-on-hoth",
    name: "Assault on Hoth",
    briefing: "The big battle, for a long evening. The Empire begins. 10 medals win. Each shield generator and the ion cannon bring the Empire 2 medals, and only a blast destroys them. The ion cannon charges at the end of each Rebel turn. With 4 charges the Rebellion may fire it instead of playing a card, for 1 medal. Snowspeeders that start inside a building must move out before they can fire.",
    rebelHand: 6,
    empireHand: 6,
    rebelGoal: 10,
    empireGoal: 10,
    first: "empire",
    minCol: -3,
    maxCol: 11,
    minRow: -1,
    maxRow: 7,
    terrain: [
      {
        col: -3,
        row: 1,
        kind: "rocks"
      },
      {
        col: -2,
        row: 1,
        kind: "ridge"
      },
      {
        col: -2,
        row: 4,
        kind: "trench"
      },
      {
        col: -2,
        row: 6,
        kind: "ridge"
      },
      {
        col: -2,
        row: 7,
        kind: "ridge"
      },
      {
        col: -1,
        row: 1,
        kind: "rocks"
      },
      {
        col: -1,
        row: 4,
        kind: "trench"
      },
      {
        col: -1,
        row: 6,
        kind: "ridge"
      },
      {
        col: 0,
        row: 2,
        kind: "rocks"
      },
      {
        col: 0,
        row: 3,
        kind: "crevasse"
      },
      {
        col: 0,
        row: 6,
        kind: "ridge"
      },
      {
        col: 1,
        row: 2,
        kind: "crevasse"
      },
      {
        col: 1,
        row: 5,
        kind: "trench"
      },
      {
        col: 2,
        row: 5,
        kind: "trench"
      },
      {
        col: 3,
        row: 2,
        kind: "rocks"
      },
      {
        col: 3,
        row: 3,
        kind: "crevasse"
      },
      {
        col: 4,
        row: 1,
        kind: "ridge"
      },
      {
        col: 4,
        row: 3,
        kind: "rocks"
      },
      {
        col: 4,
        row: 4,
        kind: "crevasse"
      },
      {
        col: 4,
        row: 5,
        kind: "trench"
      },
      {
        col: 5,
        row: 5,
        kind: "trench"
      },
      {
        col: 5,
        row: 7,
        kind: "building"
      },
      {
        col: 6,
        row: 3,
        kind: "trench"
      },
      {
        col: 6,
        row: 5,
        kind: "trench"
      },
      {
        col: 6,
        row: 6,
        kind: "building"
      },
      {
        col: 6,
        row: 7,
        kind: "building"
      },
      {
        col: 7,
        row: 3,
        kind: "trench"
      },
      {
        col: 7,
        row: 6,
        kind: "building"
      },
      {
        col: 7,
        row: 7,
        kind: "building"
      },
      {
        col: 8,
        row: 3,
        kind: "crevasse"
      },
      {
        col: 9,
        row: 1,
        kind: "ridge"
      },
      {
        col: 9,
        row: 3,
        kind: "crevasse"
      },
      {
        col: 9,
        row: 5,
        kind: "trench"
      },
      {
        col: 10,
        row: 5,
        kind: "trench"
      },
      {
        col: 11,
        row: 3,
        kind: "rocks"
      },
      {
        col: 11,
        row: 6,
        kind: "ridge"
      }
    ],
    units: [
      {
        side: "empire",
        kind: "snowtrooper",
        col: -3,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: -2,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: -2,
        row: 4,
        figures: 3,
        medalValue: 1,
        badge: "shock"
      },
      {
        side: "rebel",
        kind: "echo",
        col: -2,
        row: 6,
        figures: 3,
        medalValue: 1,
        badge: "shock"
      },
      {
        side: "empire",
        kind: "atat",
        col: -1,
        row: -1,
        figures: 1,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "probe",
        col: -1,
        row: 1,
        figures: 2,
        medalValue: 0
      },
      {
        side: "rebel",
        kind: "echo",
        col: -1,
        row: 4,
        figures: 3,
        medalValue: 1,
        badge: "shock"
      },
      {
        side: "rebel",
        kind: "speeder",
        col: -1,
        row: 7,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 0,
        row: -1,
        figures: 1,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 0,
        row: 0,
        figures: 4,
        medalValue: 1,
        badge: "eweb"
      },
      {
        side: "rebel",
        kind: "artillery",
        col: 0,
        row: 6,
        figures: 1,
        medalValue: 0
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 1,
        row: -1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 1,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 1,
        row: 7,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 2,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 2,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 3,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "artillery",
        col: 3,
        row: 5,
        figures: 1,
        medalValue: 0
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 4,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 4,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 4,
        row: 7,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 5,
        row: -1,
        figures: 1,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 5,
        row: 0,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 5,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 6,
        row: -1,
        figures: 4,
        medalValue: 1,
        badge: "elite"
      },
      {
        side: "rebel",
        kind: "echo",
        col: 6,
        row: 3,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 6,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "atat",
        col: 7,
        row: -1,
        figures: 1,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 7,
        row: 0,
        figures: 4,
        medalValue: 1,
        badge: "elite"
      },
      {
        side: "rebel",
        kind: "echo",
        col: 7,
        row: 3,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 7,
        row: 6,
        figures: 4,
        medalValue: 1,
        badge: "elite",
        pinned: true
      },
      {
        side: "rebel",
        kind: "speeder",
        col: 7,
        row: 7,
        figures: 4,
        medalValue: 1,
        badge: "elite",
        pinned: true
      },
      {
        side: "rebel",
        kind: "artillery",
        col: 8,
        row: 5,
        figures: 1,
        medalValue: 0
      },
      {
        side: "empire",
        kind: "atat",
        col: 9,
        row: -1,
        figures: 1,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "probe",
        col: 9,
        row: 0,
        figures: 2,
        medalValue: 0
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 9,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 9,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 9,
        row: 7,
        figures: 3,
        medalValue: 1,
        badge: "scout"
      },
      {
        side: "empire",
        kind: "probe",
        col: 10,
        row: 0,
        figures: 2,
        medalValue: 0
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 10,
        row: 1,
        figures: 4,
        medalValue: 1
      },
      {
        side: "rebel",
        kind: "echo",
        col: 10,
        row: 5,
        figures: 3,
        medalValue: 1
      },
      {
        side: "empire",
        kind: "snowtrooper",
        col: 11,
        row: 1,
        figures: 4,
        medalValue: 1,
        badge: "eweb"
      }
    ],
    structures: [
      {
        kind: "ion",
        col: -2,
        row: 7,
        id: "s1"
      },
      {
        kind: "shield",
        col: 3,
        row: 7,
        id: "s2"
      },
      {
        kind: "shield",
        col: 10,
        row: 7,
        id: "s3"
      }
    ],
    noKill: [],
    hold: null,
    exits: null,
    killSudden: null,
    structuresScore: {
      medals: 2,
      suddenAll: false,
      suddenEach: false,
      side: "empire"
    },
    ion: {
      need: 4,
      medals: 1
    },
    steepRidges: false,
    retreatFromAttacker: false,
    pinEliteSpeeders: true
  }
];

export const SCENARIO_BY_ID: Record<ScenarioId, WorkshopScenario> = Object.fromEntries(
  WORKSHOP_SCENARIOS.map((scenario) => [scenario.id, scenario])
) as Record<ScenarioId, WorkshopScenario>;
