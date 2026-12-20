import { InnatePowerDef, PowerCardDef, SpiritDef, SpiritId } from './types';
import { bringer, bringerPowers } from './bringer';
import { eyes, eyesPowers } from './eyes';
import { ocean, oceanPowers } from './ocean';

const SICK_POWER = 'https://sick.oberien.de/imgs/powers';

export const UNIQUE_POWERS: Record<string, PowerCardDef> = {
  ...eyesPowers,
  ...oceanPowers,
  ...bringerPowers,
  // === LIGHTNING'S SWIFT STRIKE ===
  harbingers_of_the_lightning: {
    id: 'harbingers_of_the_lightning',
    name: 'Harbingers of the Lightning',
    deck: 'unique',
    spiritId: 'lightning',
    imageUrl: `${SICK_POWER}/harbingers_of_the_lightning.webp`,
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
      'Push up to 2 Dahan. 1 Fear if you pushed any Dahan into a land with Town or City.',
  },
  lightnings_boon: {
    id: 'lightnings_boon',
    name: "Lightning's Boon",
    deck: 'unique',
    spiritId: 'lightning',
    imageUrl: `${SICK_POWER}/lightnings_boon.webp`,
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
    imageUrl: `${SICK_POWER}/raging_storm.webp`,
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
    imageUrl: `${SICK_POWER}/shatter_homesteads.webp`,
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
    imageUrl: `${SICK_POWER}/boon_of_vigor.webp`,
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
    imageUrl: `${SICK_POWER}/flash_floods.webp`,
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
    imageUrl: `${SICK_POWER}/rivers_bounty.webp`,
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
    imageUrl: `${SICK_POWER}/wash_away.webp`,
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
    imageUrl: `${SICK_POWER}/a_year_of_perfect_stillness.webp`,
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
    imageUrl: `${SICK_POWER}/draw_of_the_fruitful_earth.webp`,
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
    imageUrl: `${SICK_POWER}/guard_the_healing_land.webp`,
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
    imageUrl: `${SICK_POWER}/rituals_of_destruction.webp`,
    cost: 3,
    speed: 'slow',
    elements: ['sun', 'moon', 'fire', 'earth', 'plant'],
    target: {
      targetType: 'land',
      range: 1,
      fromSacredSite: true,
      landFilter: 'has_dahan',
      targetDescription: 'Range 1 from Sacred Site, Land with Dahan',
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
    imageUrl: `${SICK_POWER}/concealing_shadows.webp`,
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
      '1 Fear. Dahan take no damage from Ravaging Invaders this turn.',
  },
  crops_wither_and_fade: {
    id: 'crops_wither_and_fade',
    name: 'Crops Wither and Fade',
    deck: 'unique',
    spiritId: 'shadows',
    imageUrl: `${SICK_POWER}/crops_wither_and_fade.webp`,
    cost: 1,
    speed: 'slow',
    elements: ['moon', 'fire', 'plant'],
    target: {
      targetType: 'land',
      range: 0,
      landFilter: 'any',
      targetDescription: 'Range 0, Any Land',
    },
    description:
      '2 Fear. Replace 1 Town with 1 Explorer, OR replace 1 City with 1 Town.',
  },
  favors_called_due: {
    id: 'favors_called_due',
    name: 'Favors Called Due',
    deck: 'unique',
    spiritId: 'shadows',
    imageUrl: `${SICK_POWER}/favors_called_due.webp`,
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
    imageUrl: `${SICK_POWER}/mantle_of_dread.webp`,
    cost: 1,
    speed: 'slow',
    elements: ['moon', 'fire', 'air'],
    target: {
      targetType: 'spirit',
      range: -1,
      targetDescription: 'Any Spirit',
    },
    description:
      '2 Fear. Target Spirit may Push 1 Explorer and 1 Town from a land where it has Presence.',
  },

  // === THUNDERSPEAKER ===
  manifestation_of_power_and_glory: {
    id: 'manifestation_of_power_and_glory',
    name: 'Manifestation of Power and Glory',
    deck: 'unique',
    spiritId: 'thunderspeaker',
    imageUrl: `${SICK_POWER}/manifestation_of_power_and_glory.webp`,
    cost: 3,
    speed: 'slow',
    elements: ['sun', 'fire', 'air'],
    target: {
      targetType: 'land',
      range: 0,
      landFilter: 'has_dahan',
      targetDescription: 'Range 0, Land with Dahan',
    },
    description:
      '1 Fear. Each Dahan deals damage equal to the number of your Presence in target land.',
  },
  words_of_warning: {
    id: 'words_of_warning',
    name: 'Words of Warning',
    deck: 'unique',
    spiritId: 'thunderspeaker',
    imageUrl: `${SICK_POWER}/words_of_warning.webp`,
    cost: 1,
    speed: 'fast',
    elements: ['sun', 'air', 'animal'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'has_dahan',
      targetDescription: 'Range 1, Land with Dahan',
    },
    description:
      'Defend 3. During Ravage, Dahan in target land deal damage simultaneously with Invaders.',
  },
  sudden_ambush: {
    id: 'sudden_ambush',
    name: 'Sudden Ambush',
    deck: 'unique',
    spiritId: 'thunderspeaker',
    imageUrl: `${SICK_POWER}/sudden_ambush.webp`,
    cost: 2,
    speed: 'fast',
    elements: ['fire', 'air', 'animal'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description:
      'You may Gather 1 Dahan. Each Dahan destroys 1 Explorer.',
  },
  voice_of_thunder: {
    id: 'voice_of_thunder',
    name: 'Voice of Thunder',
    deck: 'unique',
    spiritId: 'thunderspeaker',
    imageUrl: `${SICK_POWER}/voice_of_thunder.webp`,
    cost: 0,
    speed: 'slow',
    elements: ['sun', 'air'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description: 'Push up to 4 Dahan, OR if Invaders are present, 2 Fear.',
  },

  // === A SPREAD OF RAMPANT GREEN ===
  overgrow_in_a_night: {
    id: 'overgrow_in_a_night',
    name: 'Overgrow in a Night',
    deck: 'unique',
    spiritId: 'green',
    imageUrl: `${SICK_POWER}/overgrow_in_a_night.webp`,
    cost: 2,
    speed: 'fast',
    elements: ['moon', 'plant'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description:
      'Add 1 Presence to target land, OR if target land has your Presence and Invaders, 3 Fear.',
  },
  gift_of_proliferation: {
    id: 'gift_of_proliferation',
    name: 'Gift of Proliferation',
    deck: 'unique',
    spiritId: 'green',
    imageUrl: `${SICK_POWER}/gift_of_proliferation.webp`,
    cost: 1,
    speed: 'fast',
    elements: ['moon', 'plant'],
    target: {
      targetType: 'another_spirit',
      range: -1,
      targetDescription: 'Another Spirit',
    },
    description:
      'Target Spirit adds 1 Presence up to 1 Range from their Presence.',
  },
  fields_choked_with_growth: {
    id: 'fields_choked_with_growth',
    name: 'Fields Choked with Growth',
    deck: 'unique',
    spiritId: 'green',
    imageUrl: `${SICK_POWER}/fields_choked_with_growth.webp`,
    cost: 0,
    speed: 'slow',
    elements: ['sun', 'water', 'plant'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description:
      'Push 1 Town, OR Push 3 Dahan.',
  },
  stem_the_flow_of_fresh_water: {
    id: 'stem_the_flow_of_fresh_water',
    name: 'Stem the Flow of Fresh Water',
    deck: 'unique',
    spiritId: 'green',
    imageUrl: `${SICK_POWER}/stem_the_flow_of_fresh_water.webp`,
    cost: 0,
    speed: 'slow',
    elements: ['water', 'plant'],
    target: {
      targetType: 'land',
      range: 1,
      fromSacredSite: true,
      landFilter: 'any',
      targetDescription: 'Range 1 from Sacred Site, Any Land',
    },
    description:
      '1 Damage to 1 Town/City. If target land is Mountain or Sands, instead 1 Damage to each Town/City.',
  },
};

export const SPIRITS: Record<SpiritId, SpiritDef> = {
  eyes,
  ocean,
  bringer,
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
          description: 'You may instead Destroy 1 City.',
        },
        {
          tierIndex: 2,
          elements: { fire: 5, air: 4, water: 1 },
          description: 'Also, Destroy 1 Town or City.',
        },
        {
          tierIndex: 3,
          elements: { fire: 5, air: 5, water: 2 },
          description: 'Also, Destroy 1 Town or City.',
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
          description: 'Once this turn, target Spirit may Repeat 1 Power Card with Energy cost of 1 or less.',
        },
        {
          tierIndex: 1,
          elements: { sun: 2, earth: 3, plant: 2 },
          description: 'Instead, the Energy cost limit is 3.',
        },
        {
          tierIndex: 2,
          elements: { sun: 2, earth: 4, plant: 3 },
          description: 'Instead, the Energy cost limit is 6.',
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
        fromSacredSite: true,
        landFilter: 'any',
        targetDescription: 'Range 1 from Sacred Site, Any Land',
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
          description: 'Destroy up to 2 Explorers. 1 Fear per Explorer destroyed.',
        },
        {
          tierIndex: 2,
          elements: { moon: 4, fire: 3, air: 2 },
          description: '3 Damage. 1 Fear per Invader destroyed by this Damage.',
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

  thunderspeaker: {
    id: 'thunderspeaker',
    name: 'Thunderspeaker',
    subtitle: 'Warrior Voice of the Dahan',
    color: '#f97316',
    accentColor: '#facc15',
    complexity: 'Moderate',
    stats: { offense: 5, control: 4, fear: 2, defense: 2, utility: 2 },
    specialRuleName: 'Ally of the Dahan · Sworn to Victory',
    specialRuleText:
      'Ally of the Dahan: Your Presence may move with Dahan. (Whenever a Dahan moves from 1 of your lands to another land, you may move 1 Presence along with it.) Sworn to Victory: For each Dahan destroyed by Invaders Ravaging a land, destroy 1 of your Presence within 1. (After losing Presence to Blight, if relevant.)',
    energyTrack: [
      { value: 1 },
      { value: 1, element: 'air' },
      { value: 2 },
      { value: 2, element: 'fire' },
      { value: 2, element: 'sun' },
      { value: 3 },
    ],
    playsTrack: [
      { value: 1 },
      { value: 2 },
      { value: 2 },
      { value: 3 },
      { value: 3, reclaimOne: true, label: 'Reclaim 1' },
      { value: 3 },
      { value: 4 },
    ],
    growthOptions: [
      {
        id: 'thunder_g1',
        label: 'War Council',
        description: 'Reclaim Cards • Gain Power Card • Gain Power Card',
        actions: [
          { type: 'reclaim_all' },
          { type: 'gain_power' },
          { type: 'gain_power' },
        ],
      },
      {
        id: 'thunder_g2',
        label: 'March with the Clans',
        description: 'Add Presence (Range 2, land with Dahan) • Add Presence (Range 1, land with Dahan)',
        actions: [
          { type: 'add_presence', range: 2, into: 'dahan' },
          { type: 'add_presence', range: 1, into: 'dahan' },
        ],
      },
      {
        id: 'thunder_g3',
        label: 'Call to Arms',
        description: 'Add Presence (Range 1) • +4 Energy',
        actions: [
          { type: 'add_presence', range: 1 },
          { type: 'gain_energy', amount: 4 },
        ],
      },
    ],
    innate: {
      id: 'innate_lead_furious_assault',
      name: 'Lead the Furious Assault',
      speed: 'slow',
      fastWith: { air: 4 },
      target: {
        targetType: 'land',
        range: 0,
        landFilter: 'any',
        targetDescription: 'Range 0, Any Land',
      },
      tiers: [
        {
          tierIndex: 0,
          elements: { sun: 2, fire: 1 },
          description: 'Destroy 1 Town for every 2 Dahan in target land.',
        },
        {
          tierIndex: 1,
          elements: { sun: 4, fire: 3 },
          description: 'Destroy 1 City for every 3 Dahan in target land.',
        },
      ],
    },
    innate2: {
      id: 'innate_gather_the_warriors',
      name: 'Gather the Warriors',
      speed: 'slow',
      fastWith: { air: 4 },
      target: {
        targetType: 'land',
        range: 1,
        landFilter: 'any',
        targetDescription: 'Range 1, Any Land',
      },
      tiers: [
        {
          tierIndex: 0,
          elements: { animal: 1 },
          description: 'Gather up to 1 Dahan per Air you have. Push up to 1 Dahan per Sun you have.',
        },
      ],
    },
    uniqueCardIds: [
      'manifestation_of_power_and_glory',
      'words_of_warning',
      'sudden_ambush',
      'voice_of_thunder',
    ],
    setupDescription:
      'Put 2 Presence on your starting board: 1 in each of the 2 lands with the most Dahan.',
  },

  green: {
    id: 'green',
    name: 'A Spread of Rampant Green',
    subtitle: 'Relentless Overgrowth of the Wilds',
    color: '#10b981',
    accentColor: '#34d399',
    complexity: 'Moderate',
    stats: { offense: 2, control: 3, fear: 1, defense: 5, utility: 4 },
    specialRuleName: 'Choke the Land with Green · Steady Regeneration',
    specialRuleText:
      'Choke the Land with Green: Whenever Invaders would Ravage or Build in a land with your Sacred Site, you may prevent it by destroying one of your Presence in that land. Steady Regeneration: When adding Presence to the board via Growth, you may optionally use your destroyed Presence. If the island is Healthy, do so freely. If the island is Blighted, doing so costs 1 Energy per destroyed Presence you add.',
    energyTrack: [
      { value: 0 },
      { value: 1 },
      { value: 1, element: 'plant' },
      { value: 2 },
      { value: 2 },
      { value: 2, element: 'plant' },
      { value: 3 },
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
      // Always: Add a Presence (Range 2, Wetland/Jungle). Then pick one of the three.
      {
        id: 'green_g1',
        label: 'Reclaim & Bloom',
        description: 'Always: Add Presence (Range 2, Jungle/Wetlands) • Reclaim Cards • Gain Power Card',
        actions: [
          { type: 'add_presence', range: 2, terrainFilter: ['jungle', 'wetlands'] },
          { type: 'reclaim_all' },
          { type: 'gain_power' },
        ],
      },
      {
        id: 'green_g2',
        label: 'Sprawling Canopy',
        description: 'Always: Add Presence (Range 2, Jungle/Wetlands) • Add Presence (Range 1) • +1 Card Play this turn',
        actions: [
          { type: 'add_presence', range: 2, terrainFilter: ['jungle', 'wetlands'] },
          { type: 'add_presence', range: 1 },
          { type: 'extra_card_play' },
        ],
      },
      {
        id: 'green_g3',
        label: 'Lush Expansion',
        description: 'Always: Add Presence (Range 2, Jungle/Wetlands) • Gain Power Card • +3 Energy',
        actions: [
          { type: 'add_presence', range: 2, terrainFilter: ['jungle', 'wetlands'] },
          { type: 'gain_power' },
          { type: 'gain_energy', amount: 3 },
        ],
      },
    ],
    innate: {
      id: 'innate_creepers_tear',
      name: 'Creepers Tear into Mortar',
      speed: 'slow',
      target: {
        targetType: 'land',
        range: 0,
        landFilter: 'any',
        targetDescription: 'Range 0, Any Land',
      },
      tiers: [
        {
          tierIndex: 0,
          elements: { moon: 1, plant: 2 },
          description: '1 Damage to 1 Town or City.',
        },
        {
          tierIndex: 1,
          elements: { moon: 2, plant: 3 },
          description: 'Repeat this Power.',
        },
        {
          tierIndex: 2,
          elements: { moon: 3, plant: 4 },
          description: 'Repeat this Power again.',
        },
      ],
    },
    innate2: {
      id: 'innate_all_enveloping_green',
      name: 'All-Enveloping Green',
      speed: 'fast',
      target: {
        targetType: 'land',
        range: 1,
        fromSacredSite: true,
        landFilter: 'any',
        targetDescription: 'Range 1 from Sacred Site, Any Land',
      },
      tiers: [
        {
          tierIndex: 0,
          elements: { water: 1, plant: 3 },
          description: 'Defend 2.',
        },
        {
          tierIndex: 1,
          elements: { water: 2, plant: 4 },
          description: 'Instead, Defend 4.',
        },
        {
          tierIndex: 2,
          elements: { water: 3, earth: 1, plant: 5 },
          description: 'Also, remove 1 Blight.',
        },
      ],
    },
    uniqueCardIds: [
      'overgrow_in_a_night',
      'gift_of_proliferation',
      'fields_choked_with_growth',
      'stem_the_flow_of_fresh_water',
    ],
    setupDescription:
      'Put 2 Presence on your starting board: 1 in the highest-numbered Wetland and 1 in the Jungle without any Dahan.',
  },
};

export const SPIRIT_LIST: SpiritDef[] = [
  SPIRITS.lightning,
  SPIRITS.river,
  SPIRITS.earth,
  SPIRITS.shadows,
  SPIRITS.thunderspeaker,
  SPIRITS.green,
  SPIRITS.eyes,
  SPIRITS.ocean,
  SPIRITS.bringer,
];

/** A Spirit's Innate Powers, in panel order. */
export function spiritInnates(spiritId: SpiritId): InnatePowerDef[] {
  const { innate, innate2 } = SPIRITS[spiritId];
  return innate2 ? [innate, innate2] : [innate];
}
