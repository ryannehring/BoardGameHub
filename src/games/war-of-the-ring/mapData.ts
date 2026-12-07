import type { CompanionDef, ElvenRingState, HuntTile, MinionDef, NationId, NationPolitics, RegionDef, ReservePool } from './types';

export const MORDOR_TRACK_COORDS: readonly { step: number; label: string; x: number; y: number }[] = [
  { step: 1, label: 'Mordor I (Cirith Ungol / Gorgoroth)', x: 81.45, y: 67.10 },
  { step: 2, label: 'Mordor II (Plains of Gorgoroth)', x: 82.74, y: 69.41 },
  { step: 3, label: 'Mordor III (Ashen Slopes)', x: 84.92, y: 70.34 },
  { step: 4, label: 'Mordor IV (Sammath Naur)', x: 87.11, y: 70.34 },
  { step: 5, label: 'Crack of Doom!', x: 84.47, y: 66.64 },
];

export const NATION_META: Record<NationId, { name: string; short: string; side: 'fp' | 'shadow'; color: string; tokenImg: string }> = {
  dwarves: { name: 'Dwarves', short: 'DWR', side: 'fp', color: '#b45309', tokenImg: '/assets/wotr/tokens/pol_dwarves.webp' },
  elves: { name: 'Elves', short: 'ELF', side: 'fp', color: '#10b981', tokenImg: '/assets/wotr/tokens/pol_elves.webp' },
  north: { name: 'The North', short: 'NOR', side: 'fp', color: '#38bdf8', tokenImg: '/assets/wotr/tokens/pol_north.webp' },
  rohan: { name: 'Rohan', short: 'ROH', side: 'fp', color: '#22c55e', tokenImg: '/assets/wotr/tokens/pol_rohan.webp' },
  gondor: { name: 'Gondor', short: 'GON', side: 'fp', color: '#60a5fa', tokenImg: '/assets/wotr/tokens/pol_gondor.webp' },
  sauron: { name: 'Sauron', short: 'SAU', side: 'shadow', color: '#ef4444', tokenImg: '/assets/wotr/tokens/pol_sauron.webp' },
  isengard: { name: 'Isengard', short: 'ISE', side: 'shadow', color: '#eab308', tokenImg: '/assets/wotr/tokens/pol_isengard.webp' },
  southrons: { name: 'Southrons & Easterlings', short: 'STH', side: 'shadow', color: '#f97316', tokenImg: '/assets/wotr/tokens/pol_haradrim.webp' },
};

export const INITIAL_POLITICS: Record<NationId, NationPolitics> = {
  dwarves: { nation: 'dwarves', side: 'fp', step: 3, active: false },
  elves: { nation: 'elves', side: 'fp', step: 3, active: true },
  north: { nation: 'north', side: 'fp', step: 3, active: false },
  rohan: { nation: 'rohan', side: 'fp', step: 3, active: false },
  gondor: { nation: 'gondor', side: 'fp', step: 2, active: false },
  sauron: { nation: 'sauron', side: 'shadow', step: 1, active: true },
  isengard: { nation: 'isengard', side: 'shadow', step: 1, active: true },
  southrons: { nation: 'southrons', side: 'shadow', step: 2, active: true },
};

export const INITIAL_RESERVES: Record<NationId, ReservePool> = {
  dwarves: { regular: 2, elite: 3, leader: 3 },
  elves: { regular: 2, elite: 4, leader: 0 },
  north: { regular: 6, elite: 4, leader: 3 },
  rohan: { regular: 6, elite: 4, leader: 3 },
  gondor: { regular: 6, elite: 4, leader: 3 },
  sauron: { regular: 8, elite: 4, leader: 4 },
  isengard: { regular: 6, elite: 5, leader: 0 },
  southrons: { regular: 10, elite: 3, leader: 0 },
};

export const INITIAL_ELVEN_RINGS: ElvenRingState[] = [
  { id: 'vilya', name: 'Vilya (Ring of Air)', keeper: 'Lord Elrond', owner: 'fp' },
  { id: 'nenya', name: 'Nenya (Ring of Adamant)', keeper: 'Lady Galadriel', owner: 'fp' },
  { id: 'narya', name: 'Narya (Ring of Fire)', keeper: 'Gandalf', owner: 'fp' },
];

export const COMPANIONS: Record<CompanionDef['id'], CompanionDef> = {
  gandalf_grey: { id: 'gandalf_grey', name: 'Gandalf the Grey', title: 'The Grey Wanderer', level: 3, leadership: 1, captainBonus: true, spriteIndex: 5, abilitySummary: 'Guide: After playing an Event card with an Event die, draw 1 matching Event card. Captain of the West (+1 Combat die).' },
  gandalf_white: { id: 'gandalf_white', name: 'Gandalf the White', title: 'Emissary from the West', level: 3, leadership: 1, captainBonus: true, spriteIndex: 4, abilitySummary: 'Adds +1 Free Peoples Action Die! Shadowfax (moves 4 regions). White Rider (forfeit leadership to cancel all Nazgûl leadership).' },
  strider: { id: 'strider', name: 'Strider', title: 'Ranger of the North', level: 3, leadership: 1, captainBonus: true, spriteIndex: 24, abilitySummary: 'Guide: Any Action die result may be used to Hide a Revealed Fellowship! Can be crowned Aragorn in Gondor.' },
  aragorn: { id: 'aragorn', name: 'Aragorn', title: 'Heir to Isildur', level: 3, leadership: 2, captainBonus: true, spriteIndex: 0, abilitySummary: 'Adds +1 Free Peoples Action Die! Crowned in Minas Tirith, Dol Amroth, or Pelargir; activates Gondor; Leadership 2.' },
  legolas: { id: 'legolas', name: 'Legolas', title: 'Son of Thranduil', level: 2, leadership: 1, captainBonus: true, spriteIndex: 13, abilitySummary: 'Prince of Mirkwood (advance Elves in an Elven Stronghold) & Captain of the West (+1 Combat Strength).' },
  gimli: { id: 'gimli', name: 'Gimli', title: 'Son of Glóin', level: 2, leadership: 1, captainBonus: true, spriteIndex: 7, abilitySummary: 'Dwarf of Erebor (advance Dwarves in Erebor) & Captain of the West (+1 Combat Strength).' },
  boromir: { id: 'boromir', name: 'Boromir', title: 'Son of Denethor', level: 2, leadership: 1, captainBonus: true, spriteIndex: 1, abilitySummary: 'High Warden of the White Tower (advance Gondor in a Gondor City/Stronghold) & Captain of the West.' },
  meriadoc: { id: 'meriadoc', name: 'Meriadoc Brandybuck', title: 'Hobbit Companion', level: 1, leadership: 1, captainBonus: false, spriteIndex: 15, abilitySummary: 'Guide: Separate from Fellowship to reduce Hunt damage by 1. Take Them Alive! (returns to map if eliminated outside Mordor).' },
  peregrin: { id: 'peregrin', name: 'Peregrin Took', title: 'Hobbit Companion', level: 1, leadership: 1, captainBonus: false, spriteIndex: 19, abilitySummary: 'Guide: Separate from Fellowship to reduce Hunt damage by 1. Take Them Alive! (returns to map if eliminated outside Mordor).' },
  gollum: { id: 'gollum', name: 'Gollum', title: 'Slave of the Ring', level: 0, leadership: 0, captainBonus: false, spriteIndex: 9, abilitySummary: 'Guide when all Companions leave/fall: standard Reveal Hunt tiles do not reveal the Fellowship; may reveal Fellowship to reduce Hunt damage by 1.' },
};

export const MINIONS: Record<MinionDef['id'], MinionDef> = {
  saruman: { id: 'saruman', name: 'Saruman', title: 'Corrupted Wizard', level: 3, leadership: 1, bonusActionDie: true, spriteIndex: 21, summonRequirement: 'Isengard At War & Orthanc unconquered', abilitySummary: 'Adds +1 Shadow Action Die! Voice of Saruman (recruit in every Isengard settlement or upgrade 2 Regulars in Orthanc to Elites). Isengard Elites count as Leaders.' },
  witch_king: { id: 'witch_king', name: 'The Witch-king', title: 'The Black Captain', level: 5, leadership: 2, bonusActionDie: true, spriteIndex: 28, summonRequirement: 'Sauron + at least 1 Free Peoples Nation At War', abilitySummary: 'Adds +1 Shadow Action Die! Flying Movement, Leadership 2, activates all FP Nations on arrival, Sorcerer (draw replacement Combat card in Round 1).' },
  mouth_of_sauron: { id: 'mouth_of_sauron', name: 'The Mouth of Sauron', title: 'Lieutenant of Barad-dûr', level: 3, leadership: 2, bonusActionDie: true, spriteIndex: 17, summonRequirement: 'Fellowship on Mordor Track OR all Free Peoples Nations At War', abilitySummary: 'Adds +1 Shadow Action Die! Leadership 2; Messenger of the Dark Tower (use Muster die as Army die).' },
};

export const STANDARD_HUNT_TILES: readonly HuntTile[] = [
  { id: 'ht_0r_1', damage: 0, reveal: true, stop: false, side: 'standard', label: '0 + Reveal' },
  { id: 'ht_0r_2', damage: 0, reveal: true, stop: false, side: 'standard', label: '0 + Reveal' },
  { id: 'ht_1_1', damage: 1, reveal: false, stop: false, side: 'standard', label: '1 Corruption' },
  { id: 'ht_1_2', damage: 1, reveal: false, stop: false, side: 'standard', label: '1 Corruption' },
  { id: 'ht_1r_1', damage: 1, reveal: true, stop: false, side: 'standard', label: '1 + Reveal' },
  { id: 'ht_1r_2', damage: 1, reveal: true, stop: false, side: 'standard', label: '1 + Reveal' },
  { id: 'ht_1r_3', damage: 1, reveal: true, stop: false, side: 'standard', label: '1 + Reveal' },
  { id: 'ht_2_1', damage: 2, reveal: false, stop: false, side: 'standard', label: '2 Corruption' },
  { id: 'ht_2_2', damage: 2, reveal: false, stop: false, side: 'standard', label: '2 Corruption' },
  { id: 'ht_2r_1', damage: 2, reveal: true, stop: false, side: 'standard', label: '2 + Reveal' },
  { id: 'ht_3_1', damage: 3, reveal: false, stop: false, side: 'standard', label: '3 Corruption' },
  { id: 'ht_3_2', damage: 3, reveal: false, stop: false, side: 'standard', label: '3 Corruption' },
  { id: 'ht_3_3', damage: 3, reveal: false, stop: false, side: 'standard', label: '3 Corruption' },
  { id: 'ht_eye_1', damage: 'eye', reveal: true, stop: false, side: 'standard', label: 'Eye + Reveal' },
  { id: 'ht_eye_2', damage: 'eye', reveal: true, stop: false, side: 'standard', label: 'Eye + Reveal' },
  { id: 'ht_eye_3', damage: 'eye', reveal: true, stop: false, side: 'standard', label: 'Eye + Reveal' },
];

export const REGIONS: readonly RegionDef[] = [
  {
    "id": "andrast",
    "name": "Andrast",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 34.64,
    "y": 73.79,
    "neighbors": [
      "anfalas",
      "druwaith_iaur"
    ],
    "startingArmy": null
  },
  {
    "id": "anfalas",
    "name": "Anfalas",
    "nation": "gondor",
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 43.52,
    "y": 72.32,
    "neighbors": [
      "andrast",
      "dol_amroth",
      "druwaith_iaur",
      "erech"
    ],
    "startingArmy": null
  },
  {
    "id": "angmar",
    "name": "Angmar",
    "nation": "sauron",
    "settlement": "city",
    "vp": 1,
    "nativeSide": "shadow",
    "x": 37.88,
    "y": 3.7,
    "neighbors": [
      "arnor",
      "ettenmoors",
      "mount_gram"
    ],
    "startingArmy": null
  },
  {
    "id": "arnor",
    "name": "Arnor",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 33.02,
    "y": 6.61,
    "neighbors": [
      "angmar",
      "ettenmoors",
      "evendim",
      "north_downs"
    ],
    "startingArmy": null
  },
  {
    "id": "ash_mountains",
    "name": "Ash Mountains",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 83.83,
    "y": 52.43,
    "neighbors": [
      "dagorlad",
      "noman_lands",
      "south_rhun",
      "southern_dorwinion"
    ],
    "startingArmy": null
  },
  {
    "id": "barad_dur",
    "name": "Barad-d\u00fbr",
    "nation": "sauron",
    "settlement": "stronghold",
    "vp": 2,
    "nativeSide": "shadow",
    "x": 86.74,
    "y": 59.81,
    "neighbors": [
      "gorgoroth",
      "morannon"
    ],
    "startingArmy": {
      "side": "shadow",
      "nation": "sauron",
      "regular": 4,
      "elite": 1,
      "leader": 1
    }
  },
  {
    "id": "bree",
    "name": "Bree",
    "nation": "north",
    "settlement": "town",
    "vp": 0,
    "nativeSide": "fp",
    "x": 38.95,
    "y": 17.57,
    "neighbors": [
      "buckland",
      "north_downs",
      "south_downs",
      "weather_hills"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "north",
      "regular": 1,
      "elite": 0,
      "leader": 0
    }
  },
  {
    "id": "buckland",
    "name": "Buckland",
    "nation": "north",
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 36.06,
    "y": 21.27,
    "neighbors": [
      "bree",
      "cardolan",
      "evendim",
      "north_downs",
      "old_forest",
      "south_downs",
      "the_shire"
    ],
    "startingArmy": null
  },
  {
    "id": "cardolan",
    "name": "Cardolan",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 37.56,
    "y": 33.74,
    "neighbors": [
      "buckland",
      "minhiriath",
      "north_dunland",
      "old_forest",
      "south_downs",
      "south_ered_luin",
      "tharbad"
    ],
    "startingArmy": null
  },
  {
    "id": "carrock",
    "name": "Carrock",
    "nation": "north",
    "settlement": "town",
    "vp": 0,
    "nativeSide": "fp",
    "x": 60.61,
    "y": 14.65,
    "neighbors": [
      "eagles_eyrie",
      "mount_gundabad",
      "northern_mirkwood",
      "old_ford",
      "old_forest_road",
      "rhosgobel",
      "western_mirkwood"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "north",
      "regular": 1,
      "elite": 0,
      "leader": 0
    }
  },
  {
    "id": "dagorlad",
    "name": "Dagorlad",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 79.07,
    "y": 53.6,
    "neighbors": [
      "ash_mountains",
      "eastern_emyn_muil",
      "morannon",
      "noman_lands",
      "north_ithilien"
    ],
    "startingArmy": null
  },
  {
    "id": "dale",
    "name": "Dale",
    "nation": "north",
    "settlement": "city",
    "vp": 1,
    "nativeSide": "fp",
    "x": 73.94,
    "y": 20.08,
    "neighbors": [
      "erebor",
      "iron_hills",
      "northern_rhovanion",
      "old_forest_road",
      "vale_of_the_carnen",
      "woodland_realm"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "north",
      "regular": 1,
      "elite": 0,
      "leader": 1
    }
  },
  {
    "id": "dead_marshes",
    "name": "Dead Marshes",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 69.59,
    "y": 57.57,
    "neighbors": [
      "eastern_emyn_muil",
      "north_ithilien",
      "western_emyn_muil"
    ],
    "startingArmy": null
  },
  {
    "id": "dimrill_dale",
    "name": "Dimrill Dale",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 58.41,
    "y": 33.02,
    "neighbors": [
      "gladden_fields",
      "lorien",
      "moria",
      "north_anduin_vale",
      "parth_celebrant",
      "south_anduin_vale"
    ],
    "startingArmy": null
  },
  {
    "id": "dol_amroth",
    "name": "Dol Amroth",
    "nation": "gondor",
    "settlement": "stronghold",
    "vp": 2,
    "nativeSide": "fp",
    "x": 53.85,
    "y": 76.28,
    "neighbors": [
      "anfalas",
      "erech",
      "lamedon"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "gondor",
      "regular": 3,
      "elite": 0,
      "leader": 0
    }
  },
  {
    "id": "dol_guldur",
    "name": "Dol Guldur",
    "nation": "sauron",
    "settlement": "stronghold",
    "vp": 2,
    "nativeSide": "shadow",
    "x": 66.13,
    "y": 36.47,
    "neighbors": [
      "eastern_brown_lands",
      "eastern_mirkwood",
      "narrows_of_the_forest",
      "north_anduin_vale",
      "south_anduin_vale",
      "southern_mirkwood",
      "western_brown_lands"
    ],
    "startingArmy": {
      "side": "shadow",
      "nation": "sauron",
      "regular": 5,
      "elite": 1,
      "leader": 1
    }
  },
  {
    "id": "druadan_forest",
    "name": "Dr\u00faadan Forest",
    "nation": "gondor",
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 64.65,
    "y": 61.89,
    "neighbors": [
      "eastemnet",
      "folde",
      "lamedon",
      "minas_tirith",
      "western_emyn_muil"
    ],
    "startingArmy": null
  },
  {
    "id": "druwaith_iaur",
    "name": "Dr\u00fawaith Iaur",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 38.21,
    "y": 62.08,
    "neighbors": [
      "andrast",
      "anfalas",
      "enedwaith",
      "fords_of_isen",
      "gap_of_rohan"
    ],
    "startingArmy": null
  },
  {
    "id": "eagles_eyrie",
    "name": "Eagles' Eyrie",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 55.95,
    "y": 12.88,
    "neighbors": [
      "carrock",
      "goblins_gate",
      "mount_gundabad",
      "old_ford"
    ],
    "startingArmy": null
  },
  {
    "id": "east_harondor",
    "name": "East Harondor",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 72.8,
    "y": 84.79,
    "neighbors": [
      "khand",
      "near_harad",
      "nurn",
      "south_ithilien",
      "west_harondor"
    ],
    "startingArmy": null
  },
  {
    "id": "east_rhun",
    "name": "East Rh\u00fbn",
    "nation": "southrons",
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 92.78,
    "y": 27.15,
    "neighbors": [
      "iron_hills",
      "north_rhun",
      "south_rhun",
      "vale_of_the_carnen"
    ],
    "startingArmy": null
  },
  {
    "id": "eastemnet",
    "name": "Eastemnet",
    "nation": "rohan",
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 60.68,
    "y": 50.41,
    "neighbors": [
      "druadan_forest",
      "fangorn",
      "folde",
      "parth_celebrant",
      "westemnet",
      "western_brown_lands"
    ],
    "startingArmy": null
  },
  {
    "id": "eastern_brown_lands",
    "name": "Eastern Brown Lands",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 71.57,
    "y": 43.48,
    "neighbors": [
      "dol_guldur",
      "eastern_emyn_muil",
      "noman_lands",
      "southern_mirkwood",
      "southern_rhovanion",
      "western_brown_lands"
    ],
    "startingArmy": null
  },
  {
    "id": "eastern_emyn_muil",
    "name": "Eastern Emyn Muil",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 72.46,
    "y": 50.02,
    "neighbors": [
      "dagorlad",
      "dead_marshes",
      "eastern_brown_lands",
      "noman_lands",
      "north_ithilien",
      "western_emyn_muil"
    ],
    "startingArmy": null
  },
  {
    "id": "eastern_mirkwood",
    "name": "Eastern Mirkwood",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 69.52,
    "y": 29.1,
    "neighbors": [
      "dol_guldur",
      "narrows_of_the_forest",
      "northern_rhovanion",
      "old_forest_road",
      "southern_mirkwood"
    ],
    "startingArmy": null
  },
  {
    "id": "edoras",
    "name": "Edoras",
    "nation": "rohan",
    "settlement": "city",
    "vp": 1,
    "nativeSide": "fp",
    "x": 57.58,
    "y": 61.38,
    "neighbors": [
      "folde",
      "westemnet"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "rohan",
      "regular": 1,
      "elite": 1,
      "leader": 0
    }
  },
  {
    "id": "enedwaith",
    "name": "Enedwaith",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 35.96,
    "y": 53.32,
    "neighbors": [
      "druwaith_iaur",
      "gap_of_rohan",
      "minhiriath",
      "south_dunland",
      "tharbad"
    ],
    "startingArmy": null
  },
  {
    "id": "erebor",
    "name": "Erebor",
    "nation": "dwarves",
    "settlement": "stronghold",
    "vp": 2,
    "nativeSide": "fp",
    "x": 73.67,
    "y": 10.38,
    "neighbors": [
      "dale",
      "iron_hills",
      "withered_heath"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "dwarves",
      "regular": 1,
      "elite": 2,
      "leader": 1
    }
  },
  {
    "id": "erech",
    "name": "Erech",
    "nation": "gondor",
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 51.79,
    "y": 67.46,
    "neighbors": [
      "anfalas",
      "dol_amroth",
      "lamedon",
      "westemnet"
    ],
    "startingArmy": null
  },
  {
    "id": "ered_luin",
    "name": "Ered Luin",
    "nation": "dwarves",
    "settlement": "town",
    "vp": 0,
    "nativeSide": "fp",
    "x": 23.85,
    "y": 17.72,
    "neighbors": [
      "forlindon",
      "grey_havens",
      "north_ered_luin",
      "tower_hills"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "dwarves",
      "regular": 1,
      "elite": 0,
      "leader": 0
    }
  },
  {
    "id": "ettenmoors",
    "name": "Ettenmoors",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 42.07,
    "y": 11.48,
    "neighbors": [
      "angmar",
      "arnor",
      "mount_gram",
      "north_downs",
      "trollshaws",
      "weather_hills"
    ],
    "startingArmy": null
  },
  {
    "id": "evendim",
    "name": "Evendim",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 30.4,
    "y": 14.29,
    "neighbors": [
      "arnor",
      "buckland",
      "north_downs",
      "north_ered_luin",
      "the_shire",
      "tower_hills"
    ],
    "startingArmy": null
  },
  {
    "id": "fangorn",
    "name": "Fangorn",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 53.36,
    "y": 46.15,
    "neighbors": [
      "eastemnet",
      "fords_of_isen",
      "orthanc",
      "parth_celebrant",
      "westemnet"
    ],
    "startingArmy": null
  },
  {
    "id": "far_harad",
    "name": "Far Harad",
    "nation": "southrons",
    "settlement": "city",
    "vp": 1,
    "nativeSide": "shadow",
    "x": 81.88,
    "y": 89.34,
    "neighbors": [
      "khand",
      "near_harad"
    ],
    "startingArmy": {
      "side": "shadow",
      "nation": "southrons",
      "regular": 3,
      "elite": 1,
      "leader": 0
    }
  },
  {
    "id": "folde",
    "name": "Folde",
    "nation": "rohan",
    "settlement": "town",
    "vp": 0,
    "nativeSide": "fp",
    "x": 61.23,
    "y": 59.55,
    "neighbors": [
      "druadan_forest",
      "eastemnet",
      "edoras",
      "westemnet"
    ],
    "startingArmy": null
  },
  {
    "id": "fords_of_bruinen",
    "name": "Fords of Bruinen",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 49.22,
    "y": 24.41,
    "neighbors": [
      "high_pass",
      "hollin",
      "rivendell",
      "trollshaws"
    ],
    "startingArmy": null
  },
  {
    "id": "fords_of_isen",
    "name": "Fords of Isen",
    "nation": "rohan",
    "settlement": "fortification",
    "vp": 0,
    "nativeSide": "fp",
    "x": 49.06,
    "y": 57.34,
    "neighbors": [
      "druwaith_iaur",
      "fangorn",
      "gap_of_rohan",
      "helms_deep",
      "orthanc",
      "westemnet"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "rohan",
      "regular": 2,
      "elite": 0,
      "leader": 1
    }
  },
  {
    "id": "forlindon",
    "name": "Forlindon",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 18.33,
    "y": 18.8,
    "neighbors": [
      "ered_luin",
      "grey_havens",
      "north_ered_luin"
    ],
    "startingArmy": null
  },
  {
    "id": "gap_of_rohan",
    "name": "Gap of Rohan",
    "nation": "isengard",
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 42.06,
    "y": 54.39,
    "neighbors": [
      "druwaith_iaur",
      "enedwaith",
      "fords_of_isen",
      "orthanc",
      "south_dunland"
    ],
    "startingArmy": null
  },
  {
    "id": "gladden_fields",
    "name": "Gladden Fields",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 57.58,
    "y": 25.79,
    "neighbors": [
      "dimrill_dale",
      "goblins_gate",
      "old_ford",
      "rhosgobel"
    ],
    "startingArmy": null
  },
  {
    "id": "goblins_gate",
    "name": "Goblin's Gate",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 55.4,
    "y": 19.93,
    "neighbors": [
      "eagles_eyrie",
      "gladden_fields",
      "high_pass",
      "old_ford"
    ],
    "startingArmy": null
  },
  {
    "id": "gorgoroth",
    "name": "Gorgoroth",
    "nation": "sauron",
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 90.69,
    "y": 69.48,
    "neighbors": [
      "barad_dur",
      "minas_morgul",
      "morannon",
      "nurn"
    ],
    "startingArmy": {
      "side": "shadow",
      "nation": "sauron",
      "regular": 3,
      "elite": 0,
      "leader": 0
    }
  },
  {
    "id": "grey_havens",
    "name": "Grey Havens",
    "nation": "elves",
    "settlement": "stronghold",
    "vp": 2,
    "nativeSide": "fp",
    "x": 22.23,
    "y": 24.7,
    "neighbors": [
      "ered_luin",
      "forlindon",
      "harlindon",
      "tower_hills"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "elves",
      "regular": 1,
      "elite": 1,
      "leader": 1
    }
  },
  {
    "id": "harlindon",
    "name": "Harlindon",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 19.13,
    "y": 34.37,
    "neighbors": [
      "grey_havens",
      "south_ered_luin",
      "tower_hills"
    ],
    "startingArmy": null
  },
  {
    "id": "helms_deep",
    "name": "Helm's Deep",
    "nation": "rohan",
    "settlement": "stronghold",
    "vp": 2,
    "nativeSide": "fp",
    "x": 50.07,
    "y": 60.71,
    "neighbors": [
      "fords_of_isen",
      "westemnet"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "rohan",
      "regular": 1,
      "elite": 0,
      "leader": 0
    }
  },
  {
    "id": "high_pass",
    "name": "High Pass",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 51.88,
    "y": 22.66,
    "neighbors": [
      "fords_of_bruinen",
      "goblins_gate",
      "rivendell"
    ],
    "startingArmy": null
  },
  {
    "id": "hollin",
    "name": "Hollin",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 47.36,
    "y": 32.31,
    "neighbors": [
      "fords_of_bruinen",
      "moria",
      "north_dunland",
      "south_downs",
      "tharbad",
      "trollshaws"
    ],
    "startingArmy": null
  },
  {
    "id": "iron_hills",
    "name": "Iron Hills",
    "nation": "dwarves",
    "settlement": "town",
    "vp": 0,
    "nativeSide": "fp",
    "x": 82.22,
    "y": 10.29,
    "neighbors": [
      "dale",
      "east_rhun",
      "erebor",
      "vale_of_the_carnen"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "dwarves",
      "regular": 1,
      "elite": 0,
      "leader": 0
    }
  },
  {
    "id": "khand",
    "name": "Khand",
    "nation": "southrons",
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 84.29,
    "y": 82.72,
    "neighbors": [
      "east_harondor",
      "far_harad",
      "near_harad",
      "nurn"
    ],
    "startingArmy": null
  },
  {
    "id": "lamedon",
    "name": "Lamedon",
    "nation": "gondor",
    "settlement": "town",
    "vp": 0,
    "nativeSide": "fp",
    "x": 58.66,
    "y": 70.94,
    "neighbors": [
      "dol_amroth",
      "druadan_forest",
      "erech",
      "lossarnach",
      "minas_tirith",
      "pelargir"
    ],
    "startingArmy": null
  },
  {
    "id": "lorien",
    "name": "L\u00f3rien",
    "nation": "elves",
    "settlement": "stronghold",
    "vp": 2,
    "nativeSide": "fp",
    "x": 55.14,
    "y": 35.35,
    "neighbors": [
      "dimrill_dale",
      "parth_celebrant",
      "south_anduin_vale"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "elves",
      "regular": 1,
      "elite": 2,
      "leader": 1
    }
  },
  {
    "id": "lossarnach",
    "name": "Lossarnach",
    "nation": "gondor",
    "settlement": "town",
    "vp": 0,
    "nativeSide": "fp",
    "x": 63.75,
    "y": 73.51,
    "neighbors": [
      "lamedon",
      "minas_tirith",
      "osgiliath",
      "pelargir"
    ],
    "startingArmy": null
  },
  {
    "id": "minas_morgul",
    "name": "Minas Morgul",
    "nation": "sauron",
    "settlement": "stronghold",
    "vp": 2,
    "nativeSide": "shadow",
    "x": 77.93,
    "y": 68.45,
    "neighbors": [
      "gorgoroth",
      "morannon",
      "north_ithilien",
      "south_ithilien"
    ],
    "startingArmy": {
      "side": "shadow",
      "nation": "sauron",
      "regular": 5,
      "elite": 0,
      "leader": 1
    }
  },
  {
    "id": "minas_tirith",
    "name": "Minas Tirith",
    "nation": "gondor",
    "settlement": "stronghold",
    "vp": 2,
    "nativeSide": "fp",
    "x": 66.14,
    "y": 68.15,
    "neighbors": [
      "druadan_forest",
      "lamedon",
      "lossarnach",
      "osgiliath"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "gondor",
      "regular": 3,
      "elite": 1,
      "leader": 1
    }
  },
  {
    "id": "minhiriath",
    "name": "Minhiriath",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 30.82,
    "y": 43.21,
    "neighbors": [
      "cardolan",
      "enedwaith",
      "south_ered_luin",
      "tharbad"
    ],
    "startingArmy": null
  },
  {
    "id": "morannon",
    "name": "Morannon",
    "nation": "sauron",
    "settlement": "stronghold",
    "vp": 2,
    "nativeSide": "shadow",
    "x": 78.97,
    "y": 59.99,
    "neighbors": [
      "barad_dur",
      "dagorlad",
      "gorgoroth",
      "minas_morgul",
      "north_ithilien"
    ],
    "startingArmy": {
      "side": "shadow",
      "nation": "sauron",
      "regular": 5,
      "elite": 0,
      "leader": 1
    }
  },
  {
    "id": "moria",
    "name": "Moria",
    "nation": "sauron",
    "settlement": "stronghold",
    "vp": 2,
    "nativeSide": "shadow",
    "x": 53.31,
    "y": 28.57,
    "neighbors": [
      "dimrill_dale",
      "hollin"
    ],
    "startingArmy": {
      "side": "shadow",
      "nation": "sauron",
      "regular": 2,
      "elite": 0,
      "leader": 0
    }
  },
  {
    "id": "mount_gram",
    "name": "Mount Gram",
    "nation": "sauron",
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 43.98,
    "y": 5.44,
    "neighbors": [
      "angmar",
      "ettenmoors",
      "mount_gundabad"
    ],
    "startingArmy": null
  },
  {
    "id": "mount_gundabad",
    "name": "Mount Gundabad",
    "nation": "sauron",
    "settlement": "stronghold",
    "vp": 2,
    "nativeSide": "shadow",
    "x": 51.68,
    "y": 5.06,
    "neighbors": [
      "carrock",
      "eagles_eyrie",
      "mount_gram",
      "trollshaws"
    ],
    "startingArmy": {
      "side": "shadow",
      "nation": "sauron",
      "regular": 2,
      "elite": 0,
      "leader": 0
    }
  },
  {
    "id": "narrows_of_the_forest",
    "name": "Narrows of the Forest",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 66.38,
    "y": 28.25,
    "neighbors": [
      "dol_guldur",
      "eastern_mirkwood",
      "north_anduin_vale",
      "old_forest_road",
      "rhosgobel"
    ],
    "startingArmy": null
  },
  {
    "id": "near_harad",
    "name": "Near Harad",
    "nation": "southrons",
    "settlement": "town",
    "vp": 0,
    "nativeSide": "shadow",
    "x": 71.36,
    "y": 93.46,
    "neighbors": [
      "east_harondor",
      "far_harad",
      "khand",
      "umbar",
      "west_harondor"
    ],
    "startingArmy": {
      "side": "shadow",
      "nation": "southrons",
      "regular": 3,
      "elite": 1,
      "leader": 0
    }
  },
  {
    "id": "noman_lands",
    "name": "Noman-Lands",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 77.18,
    "y": 44.89,
    "neighbors": [
      "ash_mountains",
      "dagorlad",
      "eastern_brown_lands",
      "eastern_emyn_muil",
      "southern_dorwinion",
      "southern_rhovanion"
    ],
    "startingArmy": null
  },
  {
    "id": "north_anduin_vale",
    "name": "North Anduin Vale",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 62.59,
    "y": 30.64,
    "neighbors": [
      "dimrill_dale",
      "dol_guldur",
      "narrows_of_the_forest",
      "old_ford",
      "rhosgobel",
      "south_anduin_vale"
    ],
    "startingArmy": null
  },
  {
    "id": "north_downs",
    "name": "North Downs",
    "nation": "north",
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 36.22,
    "y": 14.5,
    "neighbors": [
      "arnor",
      "bree",
      "buckland",
      "ettenmoors",
      "evendim",
      "weather_hills"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "north",
      "regular": 0,
      "elite": 1,
      "leader": 0
    }
  },
  {
    "id": "north_dunland",
    "name": "North Dunland",
    "nation": "isengard",
    "settlement": "town",
    "vp": 0,
    "nativeSide": "shadow",
    "x": 46.51,
    "y": 38.65,
    "neighbors": [
      "cardolan",
      "hollin",
      "south_downs",
      "south_dunland",
      "tharbad"
    ],
    "startingArmy": {
      "side": "shadow",
      "nation": "isengard",
      "regular": 1,
      "elite": 0,
      "leader": 0
    }
  },
  {
    "id": "north_ered_luin",
    "name": "North Ered Luin",
    "nation": "dwarves",
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 25.74,
    "y": 11.85,
    "neighbors": [
      "ered_luin",
      "evendim",
      "forlindon"
    ],
    "startingArmy": null
  },
  {
    "id": "north_ithilien",
    "name": "North Ithilien",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 73.6,
    "y": 60.71,
    "neighbors": [
      "dagorlad",
      "dead_marshes",
      "eastern_emyn_muil",
      "minas_morgul",
      "morannon",
      "osgiliath",
      "south_ithilien"
    ],
    "startingArmy": null
  },
  {
    "id": "north_rhun",
    "name": "North Rh\u00fbn",
    "nation": "southrons",
    "settlement": "town",
    "vp": 0,
    "nativeSide": "shadow",
    "x": 85.42,
    "y": 27.92,
    "neighbors": [
      "east_rhun",
      "northern_dorwinion",
      "vale_of_the_carnen",
      "vale_of_the_celduin"
    ],
    "startingArmy": {
      "side": "shadow",
      "nation": "southrons",
      "regular": 2,
      "elite": 0,
      "leader": 0
    }
  },
  {
    "id": "northern_dorwinion",
    "name": "Northern Dorwinion",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 81.51,
    "y": 34.88,
    "neighbors": [
      "north_rhun",
      "southern_dorwinion",
      "southern_rhovanion",
      "vale_of_the_celduin"
    ],
    "startingArmy": null
  },
  {
    "id": "northern_mirkwood",
    "name": "Northern Mirkwood",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 64.5,
    "y": 11.34,
    "neighbors": [
      "carrock",
      "western_mirkwood",
      "withered_heath",
      "woodland_realm"
    ],
    "startingArmy": null
  },
  {
    "id": "northern_rhovanion",
    "name": "Northern Rhovanion",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 73.21,
    "y": 28.96,
    "neighbors": [
      "dale",
      "eastern_mirkwood",
      "old_forest_road",
      "southern_mirkwood",
      "southern_rhovanion",
      "vale_of_the_carnen",
      "vale_of_the_celduin"
    ],
    "startingArmy": null
  },
  {
    "id": "nurn",
    "name": "Nurn",
    "nation": "sauron",
    "settlement": "town",
    "vp": 0,
    "nativeSide": "shadow",
    "x": 81.44,
    "y": 79.44,
    "neighbors": [
      "east_harondor",
      "gorgoroth",
      "khand"
    ],
    "startingArmy": {
      "side": "shadow",
      "nation": "sauron",
      "regular": 2,
      "elite": 0,
      "leader": 0
    }
  },
  {
    "id": "old_ford",
    "name": "Old Ford",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 57.98,
    "y": 19.85,
    "neighbors": [
      "carrock",
      "eagles_eyrie",
      "gladden_fields",
      "goblins_gate",
      "north_anduin_vale",
      "rhosgobel"
    ],
    "startingArmy": null
  },
  {
    "id": "old_forest",
    "name": "Old Forest",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 36.11,
    "y": 27.96,
    "neighbors": [
      "buckland",
      "cardolan",
      "south_ered_luin",
      "the_shire"
    ],
    "startingArmy": null
  },
  {
    "id": "old_forest_road",
    "name": "Old Forest Road",
    "nation": "north",
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 67.55,
    "y": 23.36,
    "neighbors": [
      "carrock",
      "dale",
      "eastern_mirkwood",
      "narrows_of_the_forest",
      "northern_rhovanion",
      "rhosgobel",
      "western_mirkwood",
      "woodland_realm"
    ],
    "startingArmy": null
  },
  {
    "id": "orthanc",
    "name": "Orthanc",
    "nation": "isengard",
    "settlement": "stronghold",
    "vp": 2,
    "nativeSide": "shadow",
    "x": 47.91,
    "y": 51.8,
    "neighbors": [
      "fangorn",
      "fords_of_isen",
      "gap_of_rohan",
      "south_dunland"
    ],
    "startingArmy": {
      "side": "shadow",
      "nation": "isengard",
      "regular": 4,
      "elite": 1,
      "leader": 0
    }
  },
  {
    "id": "osgiliath",
    "name": "Osgiliath",
    "nation": null,
    "settlement": "fortification",
    "vp": 0,
    "nativeSide": "fp",
    "x": 69.12,
    "y": 71.42,
    "neighbors": [
      "lossarnach",
      "minas_tirith",
      "north_ithilien",
      "pelargir",
      "south_ithilien"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "gondor",
      "regular": 2,
      "elite": 0,
      "leader": 0
    }
  },
  {
    "id": "parth_celebrant",
    "name": "Parth Celebrant",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 58.03,
    "y": 42.93,
    "neighbors": [
      "dimrill_dale",
      "eastemnet",
      "fangorn",
      "lorien",
      "south_anduin_vale"
    ],
    "startingArmy": null
  },
  {
    "id": "pelargir",
    "name": "Pelargir",
    "nation": "gondor",
    "settlement": "city",
    "vp": 1,
    "nativeSide": "fp",
    "x": 61.56,
    "y": 79.84,
    "neighbors": [
      "lamedon",
      "lossarnach",
      "osgiliath",
      "west_harondor"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "gondor",
      "regular": 1,
      "elite": 0,
      "leader": 0
    }
  },
  {
    "id": "rhosgobel",
    "name": "Rhosgobel",
    "nation": "north",
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 62.25,
    "y": 24.4,
    "neighbors": [
      "carrock",
      "gladden_fields",
      "narrows_of_the_forest",
      "north_anduin_vale",
      "old_ford",
      "old_forest_road"
    ],
    "startingArmy": null
  },
  {
    "id": "rivendell",
    "name": "Rivendell",
    "nation": "elves",
    "settlement": "stronghold",
    "vp": 2,
    "nativeSide": "fp",
    "x": 50.51,
    "y": 14.89,
    "neighbors": [
      "fords_of_bruinen",
      "high_pass",
      "trollshaws"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "elves",
      "regular": 0,
      "elite": 2,
      "leader": 1
    }
  },
  {
    "id": "south_anduin_vale",
    "name": "South Anduin Vale",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 61.4,
    "y": 38.23,
    "neighbors": [
      "dimrill_dale",
      "dol_guldur",
      "lorien",
      "north_anduin_vale",
      "parth_celebrant",
      "western_brown_lands"
    ],
    "startingArmy": null
  },
  {
    "id": "south_downs",
    "name": "South Downs",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 42.69,
    "y": 27.7,
    "neighbors": [
      "bree",
      "buckland",
      "cardolan",
      "hollin",
      "north_dunland",
      "trollshaws",
      "weather_hills"
    ],
    "startingArmy": null
  },
  {
    "id": "south_dunland",
    "name": "South Dunland",
    "nation": "isengard",
    "settlement": "town",
    "vp": 0,
    "nativeSide": "shadow",
    "x": 45.38,
    "y": 45.67,
    "neighbors": [
      "enedwaith",
      "gap_of_rohan",
      "north_dunland",
      "orthanc",
      "tharbad"
    ],
    "startingArmy": {
      "side": "shadow",
      "nation": "isengard",
      "regular": 1,
      "elite": 0,
      "leader": 0
    }
  },
  {
    "id": "south_ered_luin",
    "name": "South Ered Luin",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 27.87,
    "y": 34.88,
    "neighbors": [
      "cardolan",
      "harlindon",
      "minhiriath",
      "old_forest",
      "the_shire",
      "tower_hills"
    ],
    "startingArmy": null
  },
  {
    "id": "south_ithilien",
    "name": "South Ithilien",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 73.05,
    "y": 75.88,
    "neighbors": [
      "east_harondor",
      "minas_morgul",
      "north_ithilien",
      "osgiliath",
      "west_harondor"
    ],
    "startingArmy": null
  },
  {
    "id": "south_rhun",
    "name": "South Rh\u00fbn",
    "nation": "southrons",
    "settlement": "town",
    "vp": 0,
    "nativeSide": "shadow",
    "x": 89.72,
    "y": 47.76,
    "neighbors": [
      "ash_mountains",
      "east_rhun",
      "southern_dorwinion"
    ],
    "startingArmy": {
      "side": "shadow",
      "nation": "southrons",
      "regular": 3,
      "elite": 1,
      "leader": 0
    }
  },
  {
    "id": "southern_dorwinion",
    "name": "Southern Dorwinion",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 81.57,
    "y": 43.27,
    "neighbors": [
      "ash_mountains",
      "noman_lands",
      "northern_dorwinion",
      "south_rhun",
      "southern_rhovanion"
    ],
    "startingArmy": null
  },
  {
    "id": "southern_mirkwood",
    "name": "Southern Mirkwood",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 70.05,
    "y": 36.33,
    "neighbors": [
      "dol_guldur",
      "eastern_brown_lands",
      "eastern_mirkwood",
      "northern_rhovanion",
      "southern_rhovanion"
    ],
    "startingArmy": null
  },
  {
    "id": "southern_rhovanion",
    "name": "Southern Rhovanion",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 75.44,
    "y": 35.99,
    "neighbors": [
      "eastern_brown_lands",
      "noman_lands",
      "northern_dorwinion",
      "northern_rhovanion",
      "southern_dorwinion",
      "southern_mirkwood",
      "vale_of_the_celduin"
    ],
    "startingArmy": null
  },
  {
    "id": "tharbad",
    "name": "Tharbad",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 39.57,
    "y": 43.63,
    "neighbors": [
      "cardolan",
      "enedwaith",
      "hollin",
      "minhiriath",
      "north_dunland",
      "south_dunland"
    ],
    "startingArmy": null
  },
  {
    "id": "the_shire",
    "name": "The Shire",
    "nation": "north",
    "settlement": "city",
    "vp": 1,
    "nativeSide": "fp",
    "x": 30.84,
    "y": 22.89,
    "neighbors": [
      "buckland",
      "evendim",
      "old_forest",
      "south_ered_luin",
      "tower_hills"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "north",
      "regular": 1,
      "elite": 0,
      "leader": 0
    }
  },
  {
    "id": "tower_hills",
    "name": "Tower Hills",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 26.31,
    "y": 28.21,
    "neighbors": [
      "ered_luin",
      "evendim",
      "grey_havens",
      "harlindon",
      "south_ered_luin",
      "the_shire"
    ],
    "startingArmy": null
  },
  {
    "id": "trollshaws",
    "name": "Trollshaws",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 46.96,
    "y": 18.96,
    "neighbors": [
      "ettenmoors",
      "fords_of_bruinen",
      "hollin",
      "mount_gundabad",
      "rivendell",
      "south_downs",
      "weather_hills"
    ],
    "startingArmy": null
  },
  {
    "id": "umbar",
    "name": "Umbar",
    "nation": "southrons",
    "settlement": "stronghold",
    "vp": 2,
    "nativeSide": "shadow",
    "x": 60.17,
    "y": 94.4,
    "neighbors": [
      "near_harad",
      "west_harondor"
    ],
    "startingArmy": {
      "side": "shadow",
      "nation": "southrons",
      "regular": 3,
      "elite": 0,
      "leader": 0
    }
  },
  {
    "id": "vale_of_the_carnen",
    "name": "Vale of the Carnen",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 79.21,
    "y": 22.96,
    "neighbors": [
      "dale",
      "east_rhun",
      "iron_hills",
      "north_rhun",
      "northern_rhovanion",
      "vale_of_the_celduin"
    ],
    "startingArmy": null
  },
  {
    "id": "vale_of_the_celduin",
    "name": "Vale of the Celduin",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 79.09,
    "y": 29.26,
    "neighbors": [
      "north_rhun",
      "northern_dorwinion",
      "northern_rhovanion",
      "southern_rhovanion",
      "vale_of_the_carnen"
    ],
    "startingArmy": null
  },
  {
    "id": "weather_hills",
    "name": "Weather Hills",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 43.09,
    "y": 18.22,
    "neighbors": [
      "bree",
      "ettenmoors",
      "north_downs",
      "south_downs",
      "trollshaws"
    ],
    "startingArmy": null
  },
  {
    "id": "west_harondor",
    "name": "West Harondor",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 65.08,
    "y": 87.5,
    "neighbors": [
      "east_harondor",
      "near_harad",
      "pelargir",
      "south_ithilien",
      "umbar"
    ],
    "startingArmy": null
  },
  {
    "id": "westemnet",
    "name": "Westemnet",
    "nation": "rohan",
    "settlement": "town",
    "vp": 0,
    "nativeSide": "fp",
    "x": 56.5,
    "y": 55.64,
    "neighbors": [
      "eastemnet",
      "edoras",
      "erech",
      "fangorn",
      "folde",
      "fords_of_isen",
      "helms_deep"
    ],
    "startingArmy": null
  },
  {
    "id": "western_brown_lands",
    "name": "Western Brown Lands",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 65.82,
    "y": 44.72,
    "neighbors": [
      "dol_guldur",
      "eastemnet",
      "eastern_brown_lands",
      "south_anduin_vale",
      "western_emyn_muil"
    ],
    "startingArmy": null
  },
  {
    "id": "western_emyn_muil",
    "name": "Western Emyn Muil",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 66.39,
    "y": 52.16,
    "neighbors": [
      "dead_marshes",
      "druadan_forest",
      "eastern_emyn_muil",
      "western_brown_lands"
    ],
    "startingArmy": null
  },
  {
    "id": "western_mirkwood",
    "name": "Western Mirkwood",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 64.26,
    "y": 17.08,
    "neighbors": [
      "carrock",
      "northern_mirkwood",
      "old_forest_road",
      "woodland_realm"
    ],
    "startingArmy": null
  },
  {
    "id": "withered_heath",
    "name": "Withered Heath",
    "nation": null,
    "settlement": null,
    "vp": 0,
    "nativeSide": null,
    "x": 69.65,
    "y": 12.52,
    "neighbors": [
      "erebor",
      "northern_mirkwood",
      "woodland_realm"
    ],
    "startingArmy": null
  },
  {
    "id": "woodland_realm",
    "name": "Woodland Realm",
    "nation": "elves",
    "settlement": "stronghold",
    "vp": 2,
    "nativeSide": "fp",
    "x": 68.19,
    "y": 18.17,
    "neighbors": [
      "dale",
      "northern_mirkwood",
      "old_forest_road",
      "western_mirkwood",
      "withered_heath"
    ],
    "startingArmy": {
      "side": "fp",
      "nation": "elves",
      "regular": 1,
      "elite": 1,
      "leader": 1
    }
  }
];

export const REGION_BY_ID: Record<string, RegionDef> = Object.fromEntries(REGIONS.map((r) => [r.id, r]));
