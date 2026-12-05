import { PowerCardDef, SpiritDef, SpiritId } from './types';

export const UNIQUE_POWERS: Record<string, PowerCardDef> = {
  // === LIGHTNING'S SWIFT STRIKE ===
  harbingers_of_the_lightning: {
    id: 'harbingers_of_the_lightning',
    name: 'Harbingers of the Lightning',
    deck: 'unique',
    spiritId: 'lightning',
    cost: 0,
    speed: 'slow',
    elements: ['fire', 'air'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description:
      'Push up to 2 Dahan. 1 Fear if you pushed any Dahan into a land with Invaders.',
  },
  lightnings_boon: {
    id: 'lightnings_boon',
    name: "Lightning's Boon",
    deck: 'unique',
    spiritId: 'lightning',
    cost: 1,
    speed: 'fast',
    elements: ['fire', 'air'],
    target: {
      targetType: 'spirit',
      range: -1,
      targetDescription: 'Any Spirit',
    },
    description:
      'Target Spirit may use up to 2 Slow Powers as if they were Fast this turn.',
  },
  raging_storm: {
    id: 'raging_storm',
    name: 'Raging Storm',
    deck: 'unique',
    spiritId: 'lightning',
    cost: 3,
    speed: 'slow',
    elements: ['fire', 'air', 'water'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description: '1 Damage to each Invader.',
  },
  shatter_homesteads: {
    id: 'shatter_homesteads',
    name: 'Shatter Homesteads',
    deck: 'unique',
    spiritId: 'lightning',
    cost: 2,
    speed: 'slow',
    elements: ['fire', 'air'],
    target: {
      targetType: 'land',
      range: 2,
      fromSacredSite: true,
      landFilter: 'any',
      targetDescription: 'Range 2 from Sacred Site, Any Land',
    },
    description: '1 Fear. Destroy 1 Town.',
  },

  // === RIVER SURGES IN SUNLIGHT ===
  boon_of_vigor: {
    id: 'boon_of_vigor',
    name: 'Boon of Vigor',
    deck: 'unique',
    spiritId: 'river',
    cost: 0,
    speed: 'fast',
    elements: ['sun', 'water', 'plant'],
    target: {
      targetType: 'spirit',
      range: -1,
      targetDescription: 'Any Spirit',
    },
    description:
      'If you target yourself, gain 1 Energy. If you target another Spirit, they gain 1 Energy per Power Card they played this turn.',
  },
  flash_floods: {
    id: 'flash_floods',
    name: 'Flash Floods',
    deck: 'unique',
    spiritId: 'river',
    cost: 2,
    speed: 'fast',
    elements: ['sun', 'water'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description: '1 Damage. If target land is Coastal, +1 Damage.',
  },
  rivers_bounty: {
    id: 'rivers_bounty',
    name: "River's Bounty",
    deck: 'unique',
    spiritId: 'river',
    cost: 0,
    speed: 'slow',
    elements: ['sun', 'water', 'animal'],
    target: {
      targetType: 'land',
      range: 0,
      landFilter: 'any',
      targetDescription: 'Range 0, Any Land',
    },
    description:
      'Gather up to 2 Dahan. If there are now at least 2 Dahan, add 1 Dahan and gain 1 Energy.',
  },
  wash_away: {
    id: 'wash_away',
    name: 'Wash Away',
    deck: 'unique',
    spiritId: 'river',
    cost: 1,
    speed: 'slow',
    elements: ['water', 'earth'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description: 'Push up to 3 Explorers and/or Towns.',
  },

  // === VITAL STRENGTH OF THE EARTH ===
  year_of_perfect_stillness: {
    id: 'year_of_perfect_stillness',
    name: 'A Year of Perfect Stillness',
    deck: 'unique',
    spiritId: 'earth',
    cost: 3,
    speed: 'fast',
    elements: ['sun', 'earth'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description:
      'Invaders skip all Actions (Ravage, Build, Explore) in target land this turn.',
  },
  draw_of_the_fruitful_earth: {
    id: 'draw_of_the_fruitful_earth',
    name: 'Draw of the Fruitful Earth',
    deck: 'unique',
    spiritId: 'earth',
    cost: 1,
    speed: 'slow',
    elements: ['earth', 'plant', 'animal'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description: 'Gather up to 2 Explorers. Gather up to 2 Dahan.',
  },
  guard_the_healing_land: {
    id: 'guard_the_healing_land',
    name: 'Guard the Healing Land',
    deck: 'unique',
    spiritId: 'earth',
    cost: 3,
    speed: 'fast',
    elements: ['water', 'earth', 'plant'],
    target: {
      targetType: 'land',
      range: 1,
      fromSacredSite: true,
      landFilter: 'any',
      targetDescription: 'Range 1 from Sacred Site, Any Land',
    },
    description: 'Remove 1 Blight. Defend 4.',
  },
  rituals_of_destruction: {
    id: 'rituals_of_destruction',
    name: 'Rituals of Destruction',
    deck: 'unique',
    spiritId: 'earth',
    cost: 3,
    speed: 'slow',
    elements: ['sun', 'moon', 'fire', 'earth', 'plant'],
    target: {
      targetType: 'land',
      range: 1,
      fromSacredSite: true,
      landFilter: 'any',
      targetDescription: 'Range 1 from Sacred Site, Any Land',
    },
    description:
      '2 Damage. If target land has at least 3 Dahan, +3 Damage and 2 Fear.',
  },

  // === SHADOWS FLICKER LIKE FLAME ===
  concealing_shadows: {
    id: 'concealing_shadows',
    name: 'Concealing Shadows',
    deck: 'unique',
    spiritId: 'shadows',
    cost: 0,
    speed: 'fast',
    elements: ['moon', 'air'],
    target: {
      targetType: 'land',
      range: 0,
      landFilter: 'any',
      targetDescription: 'Range 0, Any Land',
    },
    description:
      '1 Fear. Dahan take no damage from Ravaging Invaders in target land this turn.',
  },
  crops_wither_and_fade: {
    id: 'crops_wither_and_fade',
    name: 'Crops Wither and Fade',
    deck: 'unique',
    spiritId: 'shadows',
    cost: 1,
    speed: 'slow',
    elements: ['moon', 'fire', 'plant'],
    target: {
      targetType: 'land',
      range: 0,
      landFilter: 'has_town_or_city',
      targetDescription: 'Range 0, Land with Town or City',
    },
    description:
      '2 Fear. Replace 1 City with 1 Town, OR replace 1 Town with 1 Explorer.',
  },
  favors_called_due: {
    id: 'favors_called_due',
    name: 'Favors Called Due',
    deck: 'unique',
    spiritId: 'shadows',
    cost: 1,
    speed: 'slow',
    elements: ['moon', 'air', 'animal'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description:
      'Gather up to 4 Dahan. If Invaders are present and Dahan now outnumber them, 3 Fear.',
  },
  mantle_of_dread: {
    id: 'mantle_of_dread',
    name: 'Mantle of Dread',
    deck: 'unique',
    spiritId: 'shadows',
    cost: 1,
    speed: 'slow',
    elements: ['moon', 'fire', 'air'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description: '2 Fear. Push 1 Explorer and 1 Town.',
  },
};

export const SPIRITS: Record<SpiritId, SpiritDef> = {
  lightning: {
    id: 'lightning',
    name: "Lightning's Swift Strike",
    subtitle: 'Furious Storm of Destruction',
    color: '#ef4444',
    accentColor: '#f59e0b',
    complexity: 'Low',
    stats: { offense: 5, control: 1, fear: 3, defense: 1, utility: 2 },
    specialRuleName: 'Swiftness of Lightning',
    specialRuleText:
      'For each Air element you have, you may use 1 Slow Power as if it were Fast.',
    energyTrack: [
      { value: 1 },
      { value: 1 },
      { value: 2 },
      { value: 2 },
      { value: 3 },
      { value: 4 },
      { value: 4 },
      { value: 5 },
    ],
    playsTrack: [
      { value: 2 },
      { value: 3 },
      { value: 4 },
      { value: 5 },
      { value: 5 },
      { value: 6 },
    ],
    growthOptions: [
      {
        id: 'lightning_g1',
        label: 'Reclaim & Surge',
        description: 'Reclaim Cards • Gain Power Card • +1 Energy',
        actions: [
          { type: 'reclaim_all' },
          { type: 'gain_power' },
          { type: 'gain_energy', amount: 1 },
        ],
      },
      {
        id: 'lightning_g2',
        label: 'Crackling Spread',
        description: 'Add Presence (Range 2) • Add Presence (Range 0)',
        actions: [
          { type: 'add_presence', range: 2 },
          { type: 'add_presence', range: 0 },
        ],
      },
      {
        id: 'lightning_g3',
        label: 'Gathering Storm',
        description: 'Add Presence (Range 1) • +3 Energy',
        actions: [
          { type: 'add_presence', range: 1 },
          { type: 'gain_energy', amount: 3 },
        ],
      },
    ],
    innate: {
      id: 'innate_thundering_destruction',
      name: 'Thundering Destruction',
      speed: 'slow',
      target: {
        targetType: 'land',
        range: 1,
        fromSacredSite: true,
        landFilter: 'any',
        targetDescription: 'Range 1 from Sacred Site',
      },
      tiers: [
        {
          tierIndex: 0,
          elements: { fire: 3, air: 2 },
          description: 'Destroy 1 Town.',
        },
        {
          tierIndex: 1,
          elements: { fire: 4, air: 3 },
          description: 'Instead, Destroy 1 Town or 1 City.',
        },
        {
          tierIndex: 2,
          elements: { fire: 5, air: 4, water: 1 },
          description: 'Also Destroy 1 additional Town or City.',
        },
      ],
    },
    uniqueCardIds: [
      'harbingers_of_the_lightning',
      'lightnings_boon',
      'raging_storm',
      'shatter_homesteads',
    ],
    setupDescription: 'Start with 2 Presence in the highest-numbered Sands.',
  },

  river: {
    id: 'river',
    name: 'River Surges in Sunlight',
    subtitle: 'Flowing Waters of Control & Renewal',
    color: '#0ea5e9',
    accentColor: '#38bdf8',
    complexity: 'Low',
    stats: { offense: 3, control: 5, fear: 1, defense: 1, utility: 3 },
    specialRuleName: "River's Domain",
    specialRuleText:
      'Your Presence in Wetlands counts as Sacred Sites (even with just 1 Presence).',
    energyTrack: [
      { value: 1 },
      { value: 2 },
      { value: 2 },
      { value: 3 },
      { value: 4 },
      { value: 4 },
      { value: 5 },
    ],
    playsTrack: [
      { value: 1 },
      { value: 2 },
      { value: 2 },
      { value: 3 },
      { value: 3, reclaimOne: true, label: 'Reclaim 1' },
      { value: 4 },
      { value: 5 },
    ],
    growthOptions: [
      {
        id: 'river_g1',
        label: 'Renew the Flow',
        description: 'Reclaim Cards • Gain Power Card • +1 Energy',
        actions: [
          { type: 'reclaim_all' },
          { type: 'gain_power' },
          { type: 'gain_energy', amount: 1 },
        ],
      },
      {
        id: 'river_g2',
        label: 'Branching Tributaries',
        description: 'Add Presence (Range 1) • Add Presence (Range 1)',
        actions: [
          { type: 'add_presence', range: 1 },
          { type: 'add_presence', range: 1 },
        ],
      },
      {
        id: 'river_g3',
        label: 'Floodplain Reach',
        description: 'Gain Power Card • Add Presence (Range 2)',
        actions: [
          { type: 'gain_power' },
          { type: 'add_presence', range: 2 },
        ],
      },
    ],
    innate: {
      id: 'innate_massive_flooding',
      name: 'Massive Flooding',
      speed: 'slow',
      target: {
        targetType: 'land',
        range: 1,
        fromSacredSite: true,
        landFilter: 'any',
        targetDescription: 'Range 1 from Sacred Site',
      },
      tiers: [
        {
          tierIndex: 0,
          elements: { sun: 1, water: 2 },
          description: 'Push 1 Explorer or Town.',
        },
        {
          tierIndex: 1,
          elements: { sun: 2, water: 3 },
          description: 'Instead, 2 Damage. Push up to 3 Explorers/Towns.',
        },
        {
          tierIndex: 2,
          elements: { sun: 3, water: 4, earth: 1 },
          description: 'Instead, 2 Damage to each Invader.',
        },
      ],
    },
    uniqueCardIds: [
      'boon_of_vigor',
      'flash_floods',
      'rivers_bounty',
      'wash_away',
    ],
    setupDescription: 'Start with 1 Presence in the highest-numbered Wetlands.',
  },

  earth: {
    id: 'earth',
    name: 'Vital Strength of the Earth',
    subtitle: 'Unshakeable Bulwark of Stone & Soil',
    color: '#22c55e',
    accentColor: '#a16207',
    complexity: 'Low',
    stats: { offense: 2, control: 2, fear: 1, defense: 5, utility: 3 },
    specialRuleName: "Earth's Vitality",
    specialRuleText:
      'Defend 3 in every land where you have a Sacred Site (2+ Presence).',
    energyTrack: [
      { value: 2 },
      { value: 3 },
      { value: 4 },
      { value: 6 },
      { value: 7 },
      { value: 8 },
    ],
    playsTrack: [
      { value: 1 },
      { value: 1 },
      { value: 2 },
      { value: 2 },
      { value: 3 },
      { value: 4 },
    ],
    growthOptions: [
      {
        id: 'earth_g1',
        label: 'Deep Roots',
        description: 'Reclaim Cards • Add Presence (Range 2)',
        actions: [
          { type: 'reclaim_all' },
          { type: 'add_presence', range: 2 },
        ],
      },
      {
        id: 'earth_g2',
        label: 'Ancient Wisdom',
        description: 'Gain Power Card • Add Presence (Range 0)',
        actions: [
          { type: 'gain_power' },
          { type: 'add_presence', range: 0 },
        ],
      },
      {
        id: 'earth_g3',
        label: 'Unyielding Stone',
        description: 'Add Presence (Range 1) • +2 Energy',
        actions: [
          { type: 'add_presence', range: 1 },
          { type: 'gain_energy', amount: 2 },
        ],
      },
    ],
    innate: {
      id: 'innate_gift_of_strength',
      name: 'Gift of Strength',
      speed: 'fast',
      target: {
        targetType: 'spirit',
        range: -1,
        targetDescription: 'Any Spirit',
      },
      tiers: [
        {
          tierIndex: 0,
          elements: { sun: 1, earth: 2, plant: 2 },
          description: 'Target Spirit may Repeat 1 Power Card of cost 2 or less.',
        },
        {
          tierIndex: 1,
          elements: { sun: 2, earth: 3, plant: 2 },
          description: 'Instead, cost 4 or less.',
        },
        {
          tierIndex: 2,
          elements: { sun: 2, earth: 4, plant: 3 },
          description: 'Instead, cost 6 or less.',
        },
      ],
    },
    uniqueCardIds: [
      'year_of_perfect_stillness',
      'draw_of_the_fruitful_earth',
      'guard_the_healing_land',
      'rituals_of_destruction',
    ],
    setupDescription:
      'Start with 2 Presence in highest-numbered Mountain and 1 Presence in highest-numbered Jungle.',
  },

  shadows: {
    id: 'shadows',
    name: 'Shadows Flicker Like Flame',
    subtitle: 'Elusive Terror in the Dark',
    color: '#a855f7',
    accentColor: '#f97316',
    complexity: 'Low',
    stats: { offense: 3, control: 3, fear: 5, defense: 1, utility: 1 },
    specialRuleName: 'Shadows of the Dahan',
    specialRuleText:
      'When using a Power targeting a land, you may pay 1 Energy to ignore Range and target any land with Dahan.',
    energyTrack: [
      { value: 0 },
      { value: 1 },
      { value: 3 },
      { value: 4 },
      { value: 5 },
      { value: 6 },
    ],
    playsTrack: [
      { value: 1 },
      { value: 2 },
      { value: 3 },
      { value: 3 },
      { value: 4 },
      { value: 5 },
    ],
    growthOptions: [
      {
        id: 'shadows_g1',
        label: 'Fade Into Dusk',
        description: 'Reclaim Cards • Gain Power Card',
        actions: [{ type: 'reclaim_all' }, { type: 'gain_power' }],
      },
      {
        id: 'shadows_g2',
        label: 'Creeping Embers',
        description: 'Gain Power Card • Add Presence (Range 1)',
        actions: [
          { type: 'gain_power' },
          { type: 'add_presence', range: 1 },
        ],
      },
      {
        id: 'shadows_g3',
        label: 'Flicker Afar',
        description: 'Add Presence (Range 3) • +3 Energy',
        actions: [
          { type: 'add_presence', range: 3 },
          { type: 'gain_energy', amount: 3 },
        ],
      },
    ],
    innate: {
      id: 'innate_darkness_swallows',
      name: 'Darkness Swallows the Unwary',
      speed: 'fast',
      target: {
        targetType: 'land',
        range: 1,
        landFilter: 'any',
        targetDescription: 'Range 1, Any Land',
      },
      tiers: [
        {
          tierIndex: 0,
          elements: { moon: 2, fire: 1 },
          description: 'Gather 1 Explorer.',
        },
        {
          tierIndex: 1,
          elements: { moon: 3, fire: 2 },
          description: 'Also Destroy up to 2 Explorers. 1 Fear per Explorer destroyed.',
        },
        {
          tierIndex: 2,
          elements: { moon: 4, fire: 3, air: 2 },
          description: 'Also 3 Damage. 1 Fear if you destroy any Invaders.',
        },
      ],
    },
    uniqueCardIds: [
      'concealing_shadows',
      'crops_wither_and_fade',
      'favors_called_due',
      'mantle_of_dread',
    ],
    setupDescription:
      'Start with 2 Presence in highest-numbered Jungle and 1 Presence in Land #5.',
  },
};

export const SPIRIT_LIST: SpiritDef[] = [
  SPIRITS.lightning,
  SPIRITS.river,
  SPIRITS.earth,
  SPIRITS.shadows,
];
