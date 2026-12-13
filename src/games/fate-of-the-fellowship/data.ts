import type {
  BattleDieFace,
  CharacterDef,
  CharacterId,
  DifficultyId,
  EventCardId,
  LocationDef,
  LocationId,
  ObjectiveDef,
  ObjectiveId,
  PlayerCard,
  RegionDef,
  RegionId,
  SearchDieFace,
  ShadowCard,
  SymbolType,
} from './types';

export const THREAT_TRACK: readonly number[] = [2, 2, 3, 3, 4, 4];

export const HAND_LIMIT = 7;
export const MAX_HOPE = 14;
export const INITIAL_FRIENDLY_SUPPLY = 30;
export const INITIAL_SHADOW_SUPPLY = 36;

export const DIFFICULTY_CONFIG: Record<
  DifficultyId,
  {
    label: string;
    subtitle: string;
    startingHope: number;
    storyObjectivesCount: number;
    skiesDarkenCount: number;
  }
> = {
  introductory: {
    label: 'Introductory',
    subtitle: '3 Story Objectives + Destroy the Ring · 4 Skies Darken · 12 Hope',
    startingHope: 12,
    storyObjectivesCount: 3,
    skiesDarkenCount: 4,
  },
  standard: {
    label: 'Standard',
    subtitle: '3 Story Objectives + Destroy the Ring · 5 Skies Darken · 11 Hope',
    startingHope: 11,
    storyObjectivesCount: 3,
    skiesDarkenCount: 5,
  },
  heroic: {
    label: 'Heroic',
    subtitle: '4 Story Objectives + Destroy the Ring · 6 Skies Darken · 10 Hope',
    startingHope: 10,
    storyObjectivesCount: 4,
    skiesDarkenCount: 6,
  },
};

export const SYMBOL_META: Record<
  SymbolType,
  { label: string; short: string; color: string; bg: string; desc: string }
> = {
  friendship: {
    label: 'Friendship',
    short: 'FRI',
    color: '#fbbf24',
    bg: 'rgba(251, 191, 36, 0.18)',
    desc: 'Fellowship bond used for counsel, healing Hope, and diplomatic objectives.',
  },
  valor: {
    label: 'Valor',
    short: 'VAL',
    color: '#f87171',
    bg: 'rgba(248, 113, 113, 0.18)',
    desc: 'Martial courage: spend in Attack to remove +1 Shadow troop, muster anywhere, or fulfill war objectives.',
  },
  cloak: {
    label: 'Cloak',
    short: 'CLK',
    color: '#34d399',
    bg: 'rgba(52, 211, 153, 0.18)',
    desc: 'Elven stealth: spend to cancel 1 Search die before rolling, slip secret passes, or complete stealth objectives.',
  },
  ring: {
    label: 'Ring',
    short: 'RNG',
    color: '#fcd34d',
    bg: 'rgba(252, 211, 77, 0.22)',
    desc: 'Resistance & will: spend to reroll any Battle or Search die, and required to Destroy the One Ring at Mount Doom.',
  },
};

export const SEARCH_DIE_FACES: readonly SearchDieFace[] = [
  'slip',
  'slip',
  'weary',
  'weary',
  'exposed',
  'recall',
];

export const BATTLE_DIE_FACES: readonly BattleDieFace[] = [
  'rout',
  'rout',
  'exchange',
  'exchange',
  'overrun',
  'nazgul',
];

export const SEARCH_FACE_META: Record<
  SearchDieFace,
  { label: string; badge: string; tone: 'good' | 'bad' | 'info'; desc: string }
> = {
  slip: {
    label: 'Slip By',
    badge: 'SAFE',
    tone: 'good',
    desc: 'Frodo & Sam slip past Sauron’s gaze unseen (no effect).',
  },
  weary: {
    label: 'Weary',
    badge: '-1 HOPE',
    tone: 'bad',
    desc: 'The burden of the Ring weighs heavy: lose 1 Hope.',
  },
  exposed: {
    label: 'Exposed',
    badge: 'EXPOSED',
    tone: 'bad',
    desc: 'Lose 1 Hope unless Frodo & Sam are currently sheltered inside a Friendly Haven.',
  },
  recall: {
    label: 'Recall',
    badge: 'RECALL',
    tone: 'info',
    desc: 'A patrolling Nazgûl is recalled toward Mordor (no effect if already in Mordor).',
  },
};

export const BATTLE_FACE_META: Record<
  BattleDieFace,
  { label: string; badge: string; tone: 'good' | 'bad' | 'mixed'; desc: string }
> = {
  rout: {
    label: 'Rout',
    badge: '-1 SHADOW',
    tone: 'good',
    desc: 'Remove 1 Shadow troop from the battlefield.',
  },
  exchange: {
    label: 'Exchange',
    badge: '-1 BOTH',
    tone: 'mixed',
    desc: 'Fierce clash: remove 1 Shadow troop and 1 Friendly troop.',
  },
  overrun: {
    label: 'Overrun',
    badge: '-1 FRIENDLY',
    tone: 'bad',
    desc: 'Remove 1 Friendly troop unless defending inside a Friendly Haven.',
  },
  nazgul: {
    label: 'Nazgûl Shriek',
    badge: 'TERROR',
    tone: 'bad',
    desc: 'If a Nazgûl patrols this region, lose 2 Friendly troops; otherwise no effect.',
  },
};

export const REGIONS: Record<RegionId, RegionDef> = {
  eriador: {
    id: 'eriador',
    name: 'Eriador',
    color: '#4f9a69',
    badgeColor: '#86efac',
    labelX: 430,
    labelY: 138,
  },
  wilderland: {
    id: 'wilderland',
    name: 'Wilderland',
    color: '#2e8b7d',
    badgeColor: '#5eead4',
    labelX: 935,
    labelY: 112,
  },
  borderlands: {
    id: 'borderlands',
    name: 'Misty Mountains',
    color: '#6b7db3',
    badgeColor: '#a5b4fc',
    labelX: 520,
    labelY: 325,
  },
  rohan: {
    id: 'rohan',
    name: 'Rohan',
    color: '#c09032',
    badgeColor: '#fcd34d',
    labelX: 775,
    labelY: 486,
  },
  gondor: {
    id: 'gondor',
    name: 'Gondor',
    color: '#3e7db8',
    badgeColor: '#93c5fd',
    labelX: 785,
    labelY: 745,
  },
  mordor: {
    id: 'mordor',
    name: 'Mordor',
    color: '#b83c2b',
    badgeColor: '#fca5a5',
    darkRegion: true,
    labelX: 1185,
    labelY: 498,
  },
};

export const REGION_ORDER: readonly RegionId[] = [
  'eriador',
  'wilderland',
  'borderlands',
  'rohan',
  'gondor',
  'mordor',
];

/**
 * 24 iconic Middle-earth locations anchored pixel-accurately onto the 1440x810 painted relief map.
 */
export const LOCATIONS: Record<LocationId, LocationDef> = {
  'the-shire': {
    id: 'the-shire',
    name: 'The Shire',
    region: 'eriador',
    x: 350,
    y: 256,
    connections: ['bree', 'dunland'],
    startsAsHaven: true,
    havenFaction: 'elf',
    flavor: 'Peaceful green hills of Hobbiton, where the Ring-bearer’s quest begins.',
  },
  bree: {
    id: 'bree',
    name: 'Bree',
    region: 'eriador',
    x: 472,
    y: 236,
    connections: ['the-shire', 'weathertop', 'dunland'],
    startsAsHaven: true,
    havenFaction: 'gondor',
    flavor: 'Crossroads town of Men and Hobbits watched over by the Rangers of the North.',
  },
  weathertop: {
    id: 'weathertop',
    name: 'Weathertop',
    region: 'eriador',
    x: 582,
    y: 214,
    connections: ['bree', 'rivendell', 'goblin-town'],
    battleLineNext: 'bree',
    flavor: 'Wind-scoured watchtower of Amon Sûl where the Nine first struck.',
  },
  rivendell: {
    id: 'rivendell',
    name: 'Rivendell',
    region: 'eriador',
    x: 682,
    y: 244,
    connections: ['weathertop', 'goblin-town', 'moria'],
    startsAsHaven: true,
    havenFaction: 'elf',
    flavor: 'Elrond’s hidden valley sanctuary beneath the western eaves of the Misty Mountains.',
  },
  'goblin-town': {
    id: 'goblin-town',
    name: 'Goblin-town',
    region: 'wilderland',
    x: 760,
    y: 174,
    connections: ['weathertop', 'rivendell', 'woodland-realm', 'lothlorien'],
    startsAsShadowStronghold: true,
    battleLineNext: 'rivendell',
    flavor: 'High mountain tunnels teeming with Orcs raiding east and west of the pass.',
  },
  'woodland-realm': {
    id: 'woodland-realm',
    name: 'Woodland Realm',
    region: 'wilderland',
    x: 882,
    y: 188,
    connections: ['goblin-town', 'erebor', 'dol-guldur'],
    startsAsHaven: true,
    havenFaction: 'elf',
    flavor: 'Thranduil’s subterranean halls beneath the shadowed canopy of northern Mirkwood.',
  },
  erebor: {
    id: 'erebor',
    name: 'Erebor',
    region: 'wilderland',
    x: 1002,
    y: 170,
    connections: ['woodland-realm', 'dol-guldur'],
    startsAsHaven: true,
    havenFaction: 'dwarf',
    flavor: 'The Lonely Mountain, steadfast fortress of Durin’s folk in the northeast.',
  },
  'dol-guldur': {
    id: 'dol-guldur',
    name: 'Dol Guldur',
    region: 'wilderland',
    x: 896,
    y: 356,
    connections: ['woodland-realm', 'erebor', 'lothlorien', 'black-gate'],
    startsAsShadowStronghold: true,
    battleLineNext: 'lothlorien',
    flavor: 'Sauron’s ancient necromantic hill-fortress poisoning southern Mirkwood.',
  },
  lothlorien: {
    id: 'lothlorien',
    name: 'Lothlórien',
    region: 'wilderland',
    x: 774,
    y: 364,
    connections: ['goblin-town', 'dol-guldur', 'moria', 'fangorn'],
    startsAsHaven: true,
    havenFaction: 'elf',
    flavor: 'Golden Mallorn wood protected by Galadriel’s ring Nenya.',
  },
  moria: {
    id: 'moria',
    name: 'Mines of Moria',
    region: 'borderlands',
    x: 668,
    y: 352,
    connections: ['rivendell', 'lothlorien', 'dunland', 'isengard'],
    stealthConnections: ['rivendell', 'lothlorien'],
    startsAsShadowStronghold: true,
    battleLineNext: 'lothlorien',
    flavor: 'Khazad-dûm’s dark vaulted halls—short road beneath the mountains, steeped in shadow.',
  },
  dunland: {
    id: 'dunland',
    name: 'Dunland',
    region: 'borderlands',
    x: 525,
    y: 404,
    connections: ['the-shire', 'bree', 'moria', 'isengard', 'fords-of-isen'],
    battleLineNext: 'fords-of-isen',
    flavor: 'Rugged western hill country stirred into hostility by Saruman’s emissaries.',
  },
  isengard: {
    id: 'isengard',
    name: 'Isengard',
    region: 'rohan',
    x: 632,
    y: 458,
    connections: ['moria', 'dunland', 'fangorn', 'fords-of-isen'],
    startsAsShadowStronghold: true,
    battleLineNext: 'fords-of-isen',
    flavor: 'Ring of black stone and smoking war-forges surrounding the tower of Orthanc.',
  },
  fangorn: {
    id: 'fangorn',
    name: 'Fangorn Forest',
    region: 'rohan',
    x: 734,
    y: 446,
    connections: ['lothlorien', 'isengard', 'edoras', 'black-gate'],
    battleLineNext: 'edoras',
    flavor: 'Ancient tangled eaves where the Ents wake to march against Saruman.',
  },
  'fords-of-isen': {
    id: 'fords-of-isen',
    name: 'Fords of Isen',
    region: 'rohan',
    x: 562,
    y: 540,
    connections: ['dunland', 'isengard', 'helms-deep'],
    battleLineNext: 'helms-deep',
    flavor: 'Contested river crossing guarding the Westfold of Rohan.',
  },
  'helms-deep': {
    id: 'helms-deep',
    name: "Helm's Deep",
    region: 'rohan',
    x: 668,
    y: 562,
    connections: ['fords-of-isen', 'edoras', 'pelargir'],
    startsAsHaven: true,
    havenFaction: 'rohan',
    flavor: 'The Hornburg fortress carved into the White Mountains—Rohan’s last refuge.',
  },
  edoras: {
    id: 'edoras',
    name: 'Edoras',
    region: 'rohan',
    x: 782,
    y: 546,
    connections: ['fangorn', 'helms-deep', 'minas-tirith'],
    startsAsHaven: true,
    havenFaction: 'rohan',
    flavor: 'Golden Hall of Meduseld overlooking the sweeping plains of the Riddermark.',
  },
  'minas-tirith': {
    id: 'minas-tirith',
    name: 'Minas Tirith',
    region: 'gondor',
    x: 874,
    y: 604,
    connections: ['edoras', 'pelargir', 'osgiliath'],
    startsAsHaven: true,
    havenFaction: 'gondor',
    flavor: 'The White City of seven tiers standing resolute against the armies of Mordor.',
  },
  pelargir: {
    id: 'pelargir',
    name: 'Pelargir',
    region: 'gondor',
    x: 822,
    y: 696,
    connections: ['helms-deep', 'minas-tirith', 'osgiliath'],
    startsAsHaven: true,
    havenFaction: 'gondor',
    flavor: 'Great southern river haven of Gondor threatened by Corsairs and Shadow hosts.',
  },
  osgiliath: {
    id: 'osgiliath',
    name: 'Osgiliath',
    region: 'gondor',
    x: 954,
    y: 626,
    connections: ['minas-tirith', 'pelargir', 'minas-morgul', 'black-gate'],
    battleLineNext: 'minas-tirith',
    flavor: 'Ruined river capital spanning the Anduin—frontline bulwark of Gondor.',
  },
  'minas-morgul': {
    id: 'minas-morgul',
    name: 'Minas Morgul',
    region: 'gondor',
    x: 1004,
    y: 702,
    connections: ['osgiliath', 'cirith-ungol'],
    stealthConnections: ['cirith-ungol'],
    startsAsShadowStronghold: true,
    battleLineNext: 'osgiliath',
    flavor: 'Pale poisoned fortress of the Witch-king guarding the secret stair into Mordor.',
  },
  'black-gate': {
    id: 'black-gate',
    name: 'The Black Gate',
    region: 'mordor',
    x: 1008,
    y: 536,
    connections: ['dol-guldur', 'fangorn', 'osgiliath', 'barad-dur', 'mount-doom'],
    startsAsShadowStronghold: true,
    battleLineNext: 'osgiliath',
    flavor: 'The Morannon—iron teeth of Mordor where armies gather to distract Sauron’s Eye.',
  },
  'cirith-ungol': {
    id: 'cirith-ungol',
    name: 'Cirith Ungol',
    region: 'mordor',
    x: 1068,
    y: 676,
    connections: ['minas-morgul', 'mount-doom'],
    stealthConnections: ['minas-morgul', 'mount-doom'],
    battleLineNext: 'minas-morgul',
    flavor: 'Spider-haunted cleft high above the Morgul Vale—a perilous secret way to Mount Doom.',
  },
  'barad-dur': {
    id: 'barad-dur',
    name: 'Barad-dûr',
    region: 'mordor',
    x: 1218,
    y: 556,
    connections: ['black-gate', 'mount-doom'],
    startsAsShadowStronghold: true,
    battleLineNext: 'black-gate',
    flavor: 'The Dark Tower where the lidless Eye of Sauron scans all Middle-earth.',
  },
  'mount-doom': {
    id: 'mount-doom',
    name: 'Mount Doom',
    region: 'mordor',
    x: 1143,
    y: 627,
    connections: ['black-gate', 'cirith-ungol', 'barad-dur'],
    stealthConnections: ['cirith-ungol'],
    battleLineNext: 'black-gate',
    flavor: 'Orodruin—the Crack of Doom where the One Ring was forged and alone can be unmade.',
  },
};

export const LOCATION_IDS: readonly LocationId[] = Object.keys(LOCATIONS) as LocationId[];

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  'frodo-sam': {
    id: 'frodo-sam',
    name: 'Frodo & Sam',
    title: 'The Ring-Bearers',
    startLocation: 'the-shire',
    accentColor: '#f59e0b',
    isRingBearer: true,
    abilityName: "Sam's Aid",
    abilitySummary: 'Once per turn, reroll 1 Search die for free (or spend 1 Cloak token to gain +1 Cloak at a Haven).',
    passiveSummary: 'Carries the One Ring. May Put on the Ring (-1 Hope) to cancel a Search Roll.',
  },
  gandalf: {
    id: 'gandalf',
    name: 'Gandalf',
    title: 'The White Rider',
    startLocation: 'bree',
    accentColor: '#e2e8f0',
    abilityName: 'Shadowfax & Counsel',
    abilitySummary: 'Once per turn, ride directly to any Friendly Haven in Middle-earth for 0 actions.',
    passiveSummary: 'May Share cards with any player whose character is in the same Region.',
  },
  aragorn: {
    id: 'aragorn',
    name: 'Aragorn',
    title: 'Heir of Isildur',
    startLocation: 'bree',
    accentColor: '#38bdf8',
    abilityName: 'Andúril Strike',
    abilitySummary: 'Once per turn, eliminate 1 Shadow troop in his location without rolling Battle Dice.',
    passiveSummary: 'Leads up to 3 Friendly troops on Travel; +1 extra Shadow troop removed on any Rout.',
  },
  legolas: {
    id: 'legolas',
    name: 'Legolas',
    title: 'Prince of Mirkwood',
    startLocation: 'woodland-realm',
    accentColor: '#34d399',
    abilityName: 'Elven Longbow',
    abilitySummary: 'Once per turn, shoot and remove 1 Shadow troop in his location or an adjacent location.',
    passiveSummary: 'Gains +1 bonus Cloak token whenever he takes the Prepare action.',
  },
  gimli: {
    id: 'gimli',
    name: 'Gimli',
    title: 'Son of Glóin',
    startLocation: 'erebor',
    accentColor: '#f97316',
    abilityName: 'Dwarven Cleave',
    abilitySummary: 'Once per turn, muster 2 Dwarven troops at his current location (even outside a Haven).',
    passiveSummary: 'Ignores 1 Overrun friendly loss in every battle he fights.',
  },
  boromir: {
    id: 'boromir',
    name: 'Boromir',
    title: 'Captain of Gondor',
    startLocation: 'minas-tirith',
    accentColor: '#ef4444',
    abilityName: 'Horn of Gondor',
    abilitySummary: 'Once per turn, muster 2 Gondor troops in his location and gain 1 Valor token.',
    passiveSummary: 'Ignores 1 Friendly casualty during battle in Gondor.',
  },
  'merry-pippin': {
    id: 'merry-pippin',
    name: 'Merry & Pippin',
    title: 'Bounders of the Shire',
    startLocation: 'the-shire',
    accentColor: '#a3e635',
    abilityName: 'Decoy & Song',
    abilitySummary: 'Once per turn, lure 1 Nazgûl away from Frodo’s region to their own region and gain 1 Friendship token.',
    passiveSummary: 'May tag along for free when another hero leaves their location.',
  },
  arwen: {
    id: 'arwen',
    name: 'Arwen',
    title: 'Evenstar of Rivendell',
    startLocation: 'rivendell',
    accentColor: '#c084fc',
    abilityName: 'Grace of the Eldar',
    abilitySummary: 'Once per turn, restore +1 Hope (up to 14) and gain 1 Friendship token.',
    passiveSummary: 'Prepare actions at Elven Havens grant 2 matching tokens.',
  },
  faramir: {
    id: 'faramir',
    name: 'Faramir',
    title: 'Captain of Ithilien',
    startLocation: 'osgiliath',
    accentColor: '#84cc16',
    abilityName: 'Ithilien Ambush',
    abilitySummary: 'Once per turn, remove 1 Shadow troop in his location and gain 1 Cloak token.',
    passiveSummary: 'Ignores Overrun losses when attacking without a Nazgûl in his region.',
  },
  galadriel: {
    id: 'galadriel',
    name: 'Galadriel',
    title: 'Lady of Lórien',
    startLocation: 'lothlorien',
    accentColor: '#67e8f9',
    abilityName: 'Mirror of Galadriel',
    abilitySummary: 'Once per turn, inspect and reorder the top 3 cards of the Shadow Deck.',
    passiveSummary: 'Grants +1 Ring token when Preparing in Lothlórien or Rivendell.',
  },
  eomer: {
    id: 'eomer',
    name: 'Éomer',
    title: 'Marshal of the Mark',
    startLocation: 'edoras',
    accentColor: '#eab308',
    abilityName: 'Ride of the Rohirrim',
    abilitySummary: 'Once per turn, travel 1 step with up to 3 troops and remove 1 Shadow troop on arrival.',
    passiveSummary: 'Leads up to 3 Friendly troops on every Travel action.',
  },
  eowyn: {
    id: 'eowyn',
    name: 'Éowyn',
    title: 'Shieldmaiden of Rohan',
    startLocation: 'helms-deep',
    accentColor: '#fb7185',
    abilityName: 'Bane of the Witch-king',
    abilitySummary: 'Once per turn, banish 1 Nazgûl in her region back to Mordor and gain 1 Valor token.',
    passiveSummary: 'Immune to Nazgûl Shriek combat dice results.',
  },
  elrond: {
    id: 'elrond',
    name: 'Elrond',
    title: 'Lord of Rivendell',
    startLocation: 'rivendell',
    accentColor: '#818cf8',
    abilityName: 'Council Lore',
    abilitySummary: 'Once per turn, recover the top Region card from the Player Discard into your hand.',
    passiveSummary: 'Prepare at Rivendell also restores +1 Hope if Hope is below 10.',
  },
};

export const CHARACTER_IDS: readonly CharacterId[] = Object.keys(CHARACTERS) as CharacterId[];

export const OBJECTIVES: Record<ObjectiveId, ObjectiveDef> = {
  'destroy-the-ring': {
    id: 'destroy-the-ring',
    title: 'Destroy the One Ring',
    isFinal: true,
    location: 'mount-doom',
    requiredSymbols: { ring: 2, cloak: 1 },
    requiresRingBearer: true,
    hopeReward: 2,
    summary: 'Complete all other Objectives first, then bring Frodo & Sam to Mount Doom and spend 2 Ring + 1 Cloak (tokens or cards).',
    flavor: 'Cast the Ring back into the fires of Orodruin to shatter Sauron’s dominion forever.',
  },
  'council-of-elrond': {
    id: 'council-of-elrond',
    title: 'Council of Elrond',
    location: 'rivendell',
    requiredSymbols: { friendship: 2, ring: 1 },
    hopeReward: 1,
    tokenReward: 'cloak',
    summary: 'Any character at Rivendell spends 2 Friendship + 1 Ring (tokens or cards).',
    flavor: 'Wise lords of Elves, Dwarves, and Men pledge their strength to the Ring-bearer.',
  },
  'blessing-of-lorien': {
    id: 'blessing-of-lorien',
    title: 'Gifts of Galadriel',
    location: 'lothlorien',
    requiredSymbols: { cloak: 2, friendship: 1 },
    hopeReward: 1,
    tokenReward: 'ring',
    summary: 'Any character at Lothlórien spends 2 Cloak + 1 Friendship (tokens or cards).',
    flavor: 'Elven cloaks, Lembas bread, and the star-glass prepare the company for Mordor.',
  },
  'defend-helms-deep': {
    id: 'defend-helms-deep',
    title: "Defend Helm's Deep",
    location: 'helms-deep',
    requiredSymbols: { valor: 2 },
    requiresNoShadowAtLocation: true,
    requiresMinFriendlyTroops: 3,
    hopeReward: 1,
    tokenReward: 'valor',
    summary: "At Helm's Deep with 3+ Friendly troops and 0 Shadow troops, spend 2 Valor.",
    flavor: 'The Horn of Helm Hammerhand shall sound in the deep one last time.',
  },
  'march-of-the-ents': {
    id: 'march-of-the-ents',
    title: 'March of the Ents',
    location: 'isengard',
    requiredSymbols: { friendship: 1, valor: 1 },
    requiresNoShadowAtLocation: true,
    hopeReward: 2,
    tokenReward: 'friendship',
    summary: 'Clear Isengard of Shadow troops and spend 1 Friendship + 1 Valor there.',
    flavor: 'Treebeard and the shepherds of Fangorn tear down Saruman’s iron works.',
  },
  'paths-of-the-dead': {
    id: 'paths-of-the-dead',
    title: 'Paths of the Dead',
    location: 'pelargir',
    requiredSymbols: { valor: 2, cloak: 1 },
    requiresNoShadowAtLocation: true,
    hopeReward: 1,
    tokenReward: 'valor',
    summary: 'Clear Pelargir of Shadow troops and spend 2 Valor + 1 Cloak there.',
    flavor: 'The Heir of Isildur summons the Oathbreakers to seize the Corsair fleet.',
  },
  'siege-of-minas-tirith': {
    id: 'siege-of-minas-tirith',
    title: 'Defense of the White City',
    location: 'minas-tirith',
    requiredSymbols: { valor: 2, friendship: 1 },
    requiresNoShadowAtLocation: true,
    requiresMinFriendlyTroops: 3,
    hopeReward: 2,
    tokenReward: 'ring',
    summary: 'Hold Minas Tirith with 3+ Friendly troops and 0 Shadow troops, spending 2 Valor + 1 Friendship.',
    flavor: 'Dawn breaks over the Pelennor Fields as the White City stands unbroken.',
  },
  'reclaim-moria': {
    id: 'reclaim-moria',
    title: 'Light in Khazad-dûm',
    location: 'moria',
    requiredSymbols: { valor: 1, cloak: 2 },
    requiresNoShadowAtLocation: true,
    hopeReward: 1,
    tokenReward: 'cloak',
    summary: 'Clear Mines of Moria of Shadow troops and spend 1 Valor + 2 Cloak there.',
    flavor: 'Carve a safe passage beneath the Misty Mountains for the Fellowship.',
  },
  'stand-at-black-gate': {
    id: 'stand-at-black-gate',
    title: 'Stand at the Black Gate',
    location: 'black-gate',
    requiredSymbols: { valor: 3 },
    requiresMinFriendlyTroops: 2,
    hopeReward: 2,
    tokenReward: 'ring',
    summary: 'Lead 2+ Friendly troops to The Black Gate and spend 3 Valor to draw Sauron’s gaze.',
    flavor: 'For Frodo—challenge the Dark Lord at the Morannon so the plains of Gorgoroth empty.',
  },
};

export const STORY_OBJECTIVE_POOL: readonly ObjectiveId[] = [
  'council-of-elrond',
  'blessing-of-lorien',
  'defend-helms-deep',
  'march-of-the-ents',
  'paths-of-the-dead',
  'siege-of-minas-tirith',
  'reclaim-moria',
  'stand-at-black-gate',
];

export const EVENT_CARDS: Record<
  EventCardId,
  { id: EventCardId; title: string; symbol: SymbolType; description: string; needsLocation?: boolean }
> = {
  'eagles-of-the-misty-mountains': {
    id: 'eagles-of-the-misty-mountains',
    title: 'Eagles of the Misty Mountains',
    symbol: 'cloak',
    description: 'Free Event: Fly the active character to any Friendly Haven immediately (no Search roll).',
    needsLocation: true,
  },
  'anduril-reforged': {
    id: 'anduril-reforged',
    title: 'Andúril Reforged',
    symbol: 'valor',
    description: 'Free Event: Remove up to 2 Shadow troops from any one location on the board.',
    needsLocation: true,
  },
  'lembas-bread': {
    id: 'lembas-bread',
    title: 'Lembas Waybread',
    symbol: 'friendship',
    description: 'Free Event: Restore +2 Hope and grant +1 Cloak token to the active player.',
  },
  'lighting-the-beacons': {
    id: 'lighting-the-beacons',
    title: 'Lighting the Beacons',
    symbol: 'valor',
    description: 'Free Event: Place 2 Friendly troops at any Friendly Haven.',
    needsLocation: true,
  },
  'phial-of-galadriel': {
    id: 'phial-of-galadriel',
    title: 'Phial of Galadriel',
    symbol: 'ring',
    description: 'Free Event: Banish 1 Nazgûl back to Mordor and ignore Hope loss from the next Search roll.',
  },
  'horn-of-the-mark': {
    id: 'horn-of-the-mark',
    title: 'Horn of the Mark',
    symbol: 'valor',
    description: 'Free Event: Active player gains +2 extra actions with their current character this turn.',
  },
  'shadowfax-ride': {
    id: 'shadowfax-ride',
    title: 'Swift Ride of Shadowfax',
    symbol: 'friendship',
    description: 'Free Event: Grant +1 Friendship and +1 Ring token to the active player.',
  },
  'mithril-coat': {
    id: 'mithril-coat',
    title: 'Mithril Coat',
    symbol: 'cloak',
    description: 'Free Event: Shield Frodo & Sam—ignore Hope loss from the next Search roll and gain +1 Hope.',
  },
};

export const REGION_CARD_TEMPLATES: Array<{
  region: RegionId;
  title: string;
  symbols: SymbolType[];
  description: string;
}> = [
  // Eriador (6 cards)
  { region: 'eriador', title: 'Shire Provisions', symbols: ['friendship', 'cloak'], description: 'Eriador card · Prepare at a Haven or spend Friendship / Cloak.' },
  { region: 'eriador', title: 'Rangers of the North', symbols: ['valor', 'cloak'], description: 'Eriador card · Prepare at a Haven or spend Valor / Cloak.' },
  { region: 'eriador', title: 'Council of the Wise', symbols: ['friendship', 'ring'], description: 'Eriador card · Prepare at a Haven or spend Friendship / Ring.' },
  { region: 'eriador', title: 'Elven Starlight', symbols: ['cloak', 'ring'], description: 'Eriador card · Prepare at a Haven or spend Cloak / Ring.' },
  { region: 'eriador', title: 'Bree-land Watch', symbols: ['friendship'], description: 'Eriador card · Spend for Friendship or Prepare at a Haven.' },
  { region: 'eriador', title: 'Amon Sûl Lookout', symbols: ['cloak'], description: 'Eriador card · Spend for Cloak or Prepare at a Haven.' },

  // Wilderland (6 cards)
  { region: 'wilderland', title: 'Mallorn Canopy', symbols: ['cloak', 'friendship'], description: 'Wilderland card · Spend Cloak / Friendship or Prepare.' },
  { region: 'wilderland', title: 'Dwarves of Erebor', symbols: ['valor', 'friendship'], description: 'Wilderland card · Spend Valor / Friendship or Prepare.' },
  { region: 'wilderland', title: 'Mirkwood Archers', symbols: ['valor', 'cloak'], description: 'Wilderland card · Spend Valor / Cloak or Prepare.' },
  { region: 'wilderland', title: 'Water of Nenya', symbols: ['ring', 'friendship'], description: 'Wilderland card · Spend Ring / Friendship or Prepare.' },
  { region: 'wilderland', title: 'Beorning Scouts', symbols: ['cloak'], description: 'Wilderland card · Spend for Cloak or Prepare.' },
  { region: 'wilderland', title: 'Iron Hills Forge', symbols: ['valor'], description: 'Wilderland card · Spend for Valor or Prepare.' },

  // Borderlands (5 cards)
  { region: 'borderlands', title: 'West-gate of Moria', symbols: ['cloak', 'ring'], description: 'Misty Mountains card · Spend Cloak / Ring or Prepare.' },
  { region: 'borderlands', title: 'High Pass Guides', symbols: ['cloak', 'friendship'], description: 'Misty Mountains card · Spend Cloak / Friendship or Prepare.' },
  { region: 'borderlands', title: 'Durin’s Banner', symbols: ['valor'], description: 'Misty Mountains card · Spend for Valor or Prepare.' },
  { region: 'borderlands', title: 'Secret Stair', symbols: ['cloak'], description: 'Misty Mountains card · Spend for Cloak or Prepare.' },
  { region: 'borderlands', title: 'Mountain Oath', symbols: ['friendship'], description: 'Misty Mountains card · Spend for Friendship or Prepare.' },

  // Rohan (6 cards)
  { region: 'rohan', title: 'Riders of the Mark', symbols: ['valor', 'friendship'], description: 'Rohan card · Spend Valor / Friendship or Prepare.' },
  { region: 'rohan', title: 'Hornburg Ramparts', symbols: ['valor', 'valor'], description: 'Rohan card · Double Valor for battles and defenses.' },
  { region: 'rohan', title: 'Entmoot Awakening', symbols: ['friendship', 'cloak'], description: 'Rohan card · Spend Friendship / Cloak or Prepare.' },
  { region: 'rohan', title: 'Mearas Steeds', symbols: ['cloak', 'valor'], description: 'Rohan card · Spend Cloak / Valor or Prepare.' },
  { region: 'rohan', title: 'Golden Hall Pledge', symbols: ['friendship'], description: 'Rohan card · Spend for Friendship or Prepare.' },
  { region: 'rohan', title: 'Westfold Spears', symbols: ['valor'], description: 'Rohan card · Spend for Valor or Prepare.' },

  // Gondor (6 cards)
  { region: 'gondor', title: 'White Tree Guard', symbols: ['valor', 'friendship'], description: 'Gondor card · Spend Valor / Friendship or Prepare.' },
  { region: 'gondor', title: 'Ithilien Rangers', symbols: ['cloak', 'valor'], description: 'Gondor card · Spend Cloak / Valor or Prepare.' },
  { region: 'gondor', title: 'Swan Knights of Dol Amroth', symbols: ['valor', 'ring'], description: 'Gondor card · Spend Valor / Ring or Prepare.' },
  { region: 'gondor', title: 'Citadel Lore', symbols: ['friendship', 'ring'], description: 'Gondor card · Spend Friendship / Ring or Prepare.' },
  { region: 'gondor', title: 'Pelargir Mariners', symbols: ['friendship'], description: 'Gondor card · Spend for Friendship or Prepare.' },
  { region: 'gondor', title: 'Osgiliath Garrison', symbols: ['valor'], description: 'Gondor card · Spend for Valor or Prepare.' },

  // Mordor (5 cards)
  { region: 'mordor', title: 'Elven Cloak of Ash', symbols: ['cloak', 'ring'], description: 'Mordor card · Precious Cloak & Ring resistance for Mount Doom.' },
  { region: 'mordor', title: 'Stairs of Cirith Ungol', symbols: ['cloak', 'cloak'], description: 'Mordor card · Double Cloak stealth for Mordor crossings.' },
  { region: 'mordor', title: 'Will of the Ring-bearer', symbols: ['ring', 'ring'], description: 'Mordor card · Double Ring resistance for Orodruin.' },
  { region: 'mordor', title: 'Samwise the Brave', symbols: ['friendship', 'ring'], description: 'Mordor card · Friendship & Ring resistance.' },
  { region: 'mordor', title: 'Last Stand of the West', symbols: ['valor', 'ring'], description: 'Mordor card · Valor & Ring resistance.' },
];

export const SHADOW_CARD_TEMPLATES: Array<Omit<ShadowCard, 'uid'>> = [
  { id: 'sc-isengard-1', title: 'Uruk-hai of Orthanc', region: 'rohan', targetLocation: 'isengard', backBanner: 'march', marchCount: 2, spawnCount: 2, moveNazgul: false, eyeMovesHere: false },
  { id: 'sc-isengard-2', title: 'Warg Riders of Isen', region: 'rohan', targetLocation: 'fords-of-isen', backBanner: 'hunt', marchCount: 2, spawnCount: 1, moveNazgul: true, eyeMovesHere: true },
  { id: 'sc-moria-1', title: 'Drums in the Deep', region: 'borderlands', targetLocation: 'moria', backBanner: 'march', marchCount: 2, spawnCount: 2, moveNazgul: false, eyeMovesHere: false },
  { id: 'sc-dunland-1', title: 'Wild Men of Dunland', region: 'borderlands', targetLocation: 'dunland', backBanner: 'hunt', marchCount: 1, spawnCount: 2, moveNazgul: false, eyeMovesHere: false },
  { id: 'sc-goblin-1', title: 'Goblins of the High Pass', region: 'wilderland', targetLocation: 'goblin-town', backBanner: 'march', marchCount: 2, spawnCount: 2, moveNazgul: false, eyeMovesHere: false },
  { id: 'sc-dol-guldur-1', title: 'Shadow over Mirkwood', region: 'wilderland', targetLocation: 'dol-guldur', backBanner: 'hunt', marchCount: 2, spawnCount: 2, moveNazgul: true, eyeMovesHere: true },
  { id: 'sc-dol-guldur-2', title: 'Khamûl’s Host', region: 'wilderland', targetLocation: 'dol-guldur', backBanner: 'march', marchCount: 2, spawnCount: 1, moveNazgul: true, eyeMovesHere: false },
  { id: 'sc-morgul-1', title: 'Witch-king’s Vanguard', region: 'gondor', targetLocation: 'minas-morgul', backBanner: 'march', marchCount: 2, spawnCount: 2, moveNazgul: true, eyeMovesHere: true },
  { id: 'sc-osgiliath-1', title: 'Assault on Osgiliath', region: 'gondor', targetLocation: 'osgiliath', backBanner: 'hunt', marchCount: 2, spawnCount: 2, moveNazgul: true, eyeMovesHere: false },
  { id: 'sc-morgul-2', title: 'Corsairs on the Anduin', region: 'gondor', targetLocation: 'minas-morgul', backBanner: 'march', marchCount: 2, spawnCount: 1, moveNazgul: false, eyeMovesHere: false },
  { id: 'sc-blackgate-1', title: 'Legions of the Morannon', region: 'mordor', targetLocation: 'black-gate', backBanner: 'hunt', marchCount: 2, spawnCount: 2, moveNazgul: true, eyeMovesHere: true },
  { id: 'sc-baraddur-1', title: 'The Lidless Eye', region: 'mordor', targetLocation: 'barad-dur', backBanner: 'march', marchCount: 2, spawnCount: 2, moveNazgul: true, eyeMovesHere: true },
  { id: 'sc-cirith-1', title: 'Watchers of Cirith Ungol', region: 'mordor', targetLocation: 'cirith-ungol', backBanner: 'hunt', marchCount: 1, spawnCount: 2, moveNazgul: true, eyeMovesHere: false },
  { id: 'sc-weathertop-1', title: 'Black Riders on the Road', region: 'eriador', targetLocation: 'weathertop', backBanner: 'hunt', marchCount: 2, spawnCount: 2, moveNazgul: true, eyeMovesHere: true },
  { id: 'sc-eriador-2', title: 'Spies in the Wild', region: 'eriador', targetLocation: 'weathertop', backBanner: 'march', marchCount: 1, spawnCount: 1, moveNazgul: true, eyeMovesHere: false },
  { id: 'sc-fangorn-1', title: 'Orc Raiders of the Plains', region: 'rohan', targetLocation: 'isengard', backBanner: 'march', marchCount: 2, spawnCount: 2, moveNazgul: false, eyeMovesHere: false },
];

export function buildBasePlayerDeck(nextUid: () => string): PlayerCard[] {
  const cards: PlayerCard[] = [];
  for (const tpl of REGION_CARD_TEMPLATES) {
    cards.push({
      uid: nextUid(),
      kind: 'region',
      region: tpl.region,
      symbols: [...tpl.symbols],
      title: tpl.title,
      description: tpl.description,
    });
  }
  for (const ev of Object.values(EVENT_CARDS)) {
    cards.push({
      uid: nextUid(),
      kind: 'event',
      eventId: ev.id,
      symbols: [ev.symbol],
      title: ev.title,
      description: ev.description,
    });
  }
  return cards;
}

export function getPresetFellowship(playerCount: number): CharacterId[][] {
  if (playerCount <= 1) {
    return [['frodo-sam', 'aragorn', 'gandalf', 'eowyn']];
  }
  if (playerCount === 2) {
    return [
      ['frodo-sam', 'aragorn'],
      ['gandalf', 'eowyn'],
    ];
  }
  if (playerCount === 3) {
    return [
      ['frodo-sam', 'aragorn'],
      ['gandalf', 'legolas'],
      ['eowyn', 'boromir'],
    ];
  }
  return [
    ['frodo-sam', 'merry-pippin'],
    ['aragorn', 'boromir'],
    ['gandalf', 'galadriel'],
    ['legolas', 'eowyn'],
  ];
}
