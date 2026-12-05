/**
 * Deployments taken from the local Tabletop Simulator workshop save
 * "Star Wars Battle of Hoth". Coordinates are the mod's piece positions
 * snapped onto the 10 by 7 snowfield. The epic mission uses the wider map.
 * Briefings are short restatements of the setup numbers. No workshop art.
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
    briefing: "Rebels open with 4 orders, the Empire with 3. The Rebellion moves first. First to 4 medals. A destroyed probe droid is worth 2 medals to the Rebellion.",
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
    briefing: "Both sides draw 4 orders. The Rebellion moves first. First to 4 medals.",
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
    briefing: "Both sides draw 4 orders. The Empire moves first. First to 5 medals. Destroying the AT-AT is worth 2 medals to the Rebellion.",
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
    briefing: "Both sides draw 4 orders. The Empire moves first. First to 4 medals. The building the Rebels already hold is worth 1 medal while a Rebel unit stays on it.",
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
    briefing: "Both sides draw 5 orders. The Empire moves first. First to 5 medals. The wreckage the Rebels already hold is worth 2 medals while a Rebel unit stays on it.",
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
    briefing: "Both sides draw 4 orders. The Rebellion moves first. First to 5 medals. Rebel infantry on the shuttle wreck score 1 medal at the start of each Rebel turn they still hold it. Each Imperial infantry unit removed from the field returns on the Empire baseline at the end of the Empire's next turn.",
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
    briefing: "Both sides draw 4 orders. The Empire moves first. First to 5 medals. The outpost building becomes a permanent Imperial medal the moment an Imperial unit enters it. The Rebellion starts with 5 air tokens. After the last token is spent, they may once deploy two snowspeeders on their baseline instead of playing an order.",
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
    briefing: "Both sides draw 4 orders. The Empire moves first. First to 5 medals. Retreats in this battle step away from the attacker. A Rebel unit may carry the officer medal. The Empire wins by moving onto that medal, and the Rebellion wins by carrying it off the left edge.",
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
    briefing: "Both sides draw 4 orders. The Rebellion moves first. First to 4 medals. The Rebellion also wins at once when Rebel units stand on all three marked hexes together.",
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
    briefing: "Both sides draw 4 orders. The Empire moves first. The Rebellion needs 5 medals. The Empire wins at once when both shield generators are destroyed. Only a blast symbol destroys a generator. Imperial eliminations do not score medals.",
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
    briefing: "Rebels open with 3 orders, the Empire with 4. The Rebellion moves first. First to 5 medals. A Rebel unit that leaves through the Imperial baseline scores 1 medal. A destroyed probe droid is worth 1 medal. Ridges are steep: stepping onto one costs 2 hexes unless the unit is already on a ridge.",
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
    briefing: "Both sides draw 5 orders. The Empire moves first. First to 4 medals. One Imperial infantry unit on a marked base hex is worth 1 medal while it stays there. Retreats step away from the attacker. Either side may pass, discard its hand, and draw one fewer order.",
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
    briefing: "Both sides draw 4 orders. The Empire moves first. The Rebellion needs 5 medals and also wins by destroying every AT-AT. The Empire wins by walking 3 infantry off the marked base hexes, and does not score medals for Rebel losses. At the end of each Imperial turn, the Empire may deploy one snowtrooper beside a living AT-AT.",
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
    briefing: "Both sides draw 4 orders. The Empire moves first. The Rebellion needs 3 medals and does not score for Imperial losses. The ion cannon gains 1 charge at the end of each Rebel turn, up to 3. With 3 charges the Rebellion may skip the order, score 1 medal, and clear the charges. The Empire wins at once if a blast destroys the cannon, and does not score for Rebel losses.",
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
    briefing: "Rebels open with 5 orders, the Empire with 4. The Rebellion moves first and needs 5 medals. Rebel infantry may leave through the two marked exit hexes for 1 medal each. Imperial losses do not score. The Empire wins at once after eliminating 4 Rebel infantry units.",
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
    briefing: "Both sides draw 4 orders. The Rebellion moves first. First to 5 medals. A Rebel unit that leaves through the Imperial baseline scores 1 medal. The side that holds the marked ridge draws one extra order at the end of its turn. Losing that ridge discards one order.",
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
    briefing: "Both sides draw 5 orders. The Rebellion moves first. First to 5 medals. An Imperial unit that enters the marked ridge keeps 2 medals. A Rebel unit on the marked edge hex may leave the board for 1 medal. Retreats step away from the attacker. Either side may pass, discard its hand, and draw one fewer order.",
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
    briefing: "Epic map. Both sides draw 6 orders. The Empire moves first. First to 10 medals. A blast destroys a shield generator or the ion cannon and scores 2 medals for the Empire. The ion cannon gains 1 charge at the end of each Rebel turn, up to 4. With 4 charges the Rebellion may skip the order, score 1 medal, and clear the charges. Elite snowspeeders that begin inside buildings cannot attack until they move out.",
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
