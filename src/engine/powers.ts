import { UNIQUE_POWERS } from './spirits';
import {
  BlightCardDef,
  FearCardDef,
  InvaderCard,
  PowerCardDef,
} from './types';

export const MINOR_POWERS: Record<string, PowerCardDef> = {
  call_to_migrate: {
    id: 'call_to_migrate',
    name: 'Call to Migrate',
    deck: 'minor',
    cost: 1,
    speed: 'slow',
    elements: ['fire', 'air', 'animal'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description: 'Gather up to 3 Dahan. Then Push up to 3 Dahan.',
  },
  call_to_tend: {
    id: 'call_to_tend',
    name: 'Call to Tend',
    deck: 'minor',
    cost: 1,
    speed: 'slow',
    elements: ['water', 'plant', 'animal'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'has_dahan',
      targetDescription: 'Range 1, Land with Dahan',
    },
    description: 'Remove 1 Blight, OR Push up to 3 Dahan.',
  },
  delusions_of_danger: {
    id: 'delusions_of_danger',
    name: 'Delusions of Danger',
    deck: 'minor',
    cost: 1,
    speed: 'fast',
    elements: ['sun', 'moon', 'air'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description: 'Push 1 Explorer, OR 2 Fear.',
  },
  devouring_ants: {
    id: 'devouring_ants',
    name: 'Devouring Ants',
    deck: 'minor',
    cost: 1,
    speed: 'slow',
    elements: ['sun', 'earth', 'animal'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description:
      '1 Fear. 1 Damage. If target land is Jungle or Sands, +1 Damage.',
  },
  drift_down_into_slumber: {
    id: 'drift_down_into_slumber',
    name: 'Drift Down into Slumber',
    deck: 'minor',
    cost: 0,
    speed: 'fast',
    elements: ['air', 'earth', 'plant'],
    target: {
      targetType: 'land',
      range: 2,
      landFilter: 'any',
      targetDescription: 'Range 2, Any Land',
    },
    description: 'Defend 1. If target land is Jungle or Sands, instead Defend 4.',
  },
  drought: {
    id: 'drought',
    name: 'Drought',
    deck: 'minor',
    cost: 1,
    speed: 'slow',
    elements: ['sun', 'fire', 'earth'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description:
      '3 Fear. Destroy up to 3 Towns. 1 Damage to each remaining Town and City. Add 1 Blight.',
  },
  elemental_boon: {
    id: 'elemental_boon',
    name: 'Elemental Boon',
    deck: 'minor',
    cost: 1,
    speed: 'fast',
    elements: [],
    target: {
      targetType: 'spirit',
      range: -1,
      targetDescription: 'Any Spirit',
    },
    description: 'Target Spirit gains 3 different Elements of your choice for this turn.',
  },
  encompassing_ward: {
    id: 'encompassing_ward',
    name: 'Encompassing Ward',
    deck: 'minor',
    cost: 1,
    speed: 'fast',
    elements: ['sun', 'water', 'earth'],
    target: {
      targetType: 'spirit',
      range: -1,
      targetDescription: 'Any Spirit',
    },
    description:
      'Defend 2 in every land where target Spirit has Presence this turn.',
  },
  gift_of_constancy: {
    id: 'gift_of_constancy',
    name: 'Gift of Constancy',
    deck: 'minor',
    cost: 0,
    speed: 'fast',
    elements: ['sun', 'earth'],
    target: {
      targetType: 'spirit',
      range: -1,
      targetDescription: 'Any Spirit',
    },
    description:
      'Target Spirit gains 2 Energy. At the end of turn, they may Reclaim 1 played Power Card.',
  },
  land_of_haunts_and_embers: {
    id: 'land_of_haunts_and_embers',
    name: 'Land of Haunts and Embers',
    deck: 'minor',
    cost: 0,
    speed: 'fast',
    elements: ['moon', 'fire', 'air'],
    target: {
      targetType: 'land',
      range: 2,
      landFilter: 'any',
      targetDescription: 'Range 2, Any Land',
    },
    description:
      '2 Fear. Push up to 2 Explorers/Towns. If Blight is already present, +2 Fear and Push up to 2 more. Add 1 Blight.',
  },
  lure_of_the_unknown: {
    id: 'lure_of_the_unknown',
    name: 'Lure of the Unknown',
    deck: 'minor',
    cost: 0,
    speed: 'fast',
    elements: ['moon', 'fire', 'air', 'plant'],
    target: {
      targetType: 'land',
      range: 2,
      landFilter: 'any',
      targetDescription: 'Range 2, Any Land',
    },
    description: 'Gather 1 Explorer or Town.',
  },
  natures_resilience: {
    id: 'natures_resilience',
    name: "Nature's Resilience",
    deck: 'minor',
    cost: 1,
    speed: 'fast',
    elements: ['earth', 'plant', 'animal'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description: 'Defend 6. If you have 2 Water, you may also Remove 1 Blight.',
    threshold: {
      elements: { water: 2 },
      description: 'Remove 1 Blight.',
    },
  },
  pull_beneath_the_earth: {
    id: 'pull_beneath_the_earth',
    name: 'Pull Beneath the Hungry Earth',
    deck: 'minor',
    cost: 1,
    speed: 'slow',
    elements: ['moon', 'water', 'earth'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description:
      '1 Fear. 1 Damage. If target land is Sands or Wetlands, +1 Damage and 1 Fear.',
  },
  purifying_flame: {
    id: 'purifying_flame',
    name: 'Purifying Flame',
    deck: 'minor',
    cost: 1,
    speed: 'slow',
    elements: ['sun', 'fire', 'earth', 'plant'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description:
      '1 Fear. 1 Damage. If target land has Blight, +1 Damage and Remove 1 Blight.',
  },
  quicken_the_earths_struggles: {
    id: 'quicken_the_earths_struggles',
    name: "Quicken the Earth's Struggles",
    deck: 'minor',
    cost: 1,
    speed: 'fast',
    elements: ['moon', 'fire', 'earth', 'animal'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description: '1 Damage to each Invader. If Dahan are present, Defend 2.',
  },
  rain_of_blood: {
    id: 'rain_of_blood',
    name: 'Rain of Blood',
    deck: 'minor',
    cost: 0,
    speed: 'slow',
    elements: ['air', 'water', 'animal'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'has_invaders',
      targetDescription: 'Range 1, Land with Invaders',
    },
    description: '2 Fear. If target land has a Town or City, +1 Fear.',
  },
  sap_the_strength: {
    id: 'sap_the_strength',
    name: 'Sap the Strength of Multitudes',
    deck: 'minor',
    cost: 0,
    speed: 'fast',
    elements: ['water', 'animal'],
    target: {
      targetType: 'land',
      range: 0,
      landFilter: 'any',
      targetDescription: 'Range 0, Any Land',
    },
    description: 'Defend 5.',
  },
  shadows_of_the_burning_forest: {
    id: 'shadows_of_the_burning_forest',
    name: 'Shadows of the Burning Forest',
    deck: 'minor',
    cost: 0,
    speed: 'slow',
    elements: ['moon', 'fire', 'plant'],
    target: {
      targetType: 'land',
      range: 0,
      landFilter: 'any',
      targetDescription: 'Range 0, Any Land',
    },
    description: '2 Fear. Push 1 Explorer and 1 Town.',
  },
  steam_vents: {
    id: 'steam_vents',
    name: 'Steam Vents',
    deck: 'minor',
    cost: 1,
    speed: 'fast',
    elements: ['fire', 'air', 'water', 'earth'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description: '1 Fear. Destroy 1 Explorer.',
  },
  visions_of_fiery_doom: {
    id: 'visions_of_fiery_doom',
    name: 'Visions of Fiery Doom',
    deck: 'minor',
    cost: 1,
    speed: 'fast',
    elements: ['moon', 'fire'],
    target: {
      targetType: 'land',
      range: 0,
      landFilter: 'any',
      targetDescription: 'Range 0, Any Land',
    },
    description: '1 Fear. Push 1 Explorer or Town. If you have 2 Fire, +1 Fear.',
    threshold: {
      elements: { fire: 2 },
      description: '+1 Fear.',
    },
  },
};

export const MAJOR_POWERS: Record<string, PowerCardDef> = {
  cleansing_floods: {
    id: 'cleansing_floods',
    name: 'Cleansing Floods',
    deck: 'major',
    cost: 5,
    speed: 'slow',
    elements: ['sun', 'water'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description: '4 Damage. Remove 1 Blight.',
    threshold: {
      elements: { water: 4 },
      description: '+10 Damage.',
    },
  },
  dissolve_the_bonds: {
    id: 'dissolve_the_bonds',
    name: 'Dissolve the Bonds of Kinship',
    deck: 'major',
    cost: 4,
    speed: 'slow',
    elements: ['fire', 'water', 'animal'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description:
      'Replace 1 City with 2 Explorers. Replace 1 Town with 1 Explorer. Replace 1 Town with 1 Dahan.',
    threshold: {
      elements: { fire: 2, water: 2, animal: 3 },
      description: 'Push up to 3 Explorers/Towns.',
    },
  },
  manifest_incarnation: {
    id: 'manifest_incarnation',
    name: 'Manifest Incarnation',
    deck: 'major',
    cost: 6,
    speed: 'slow',
    elements: ['sun', 'moon'],
    target: {
      targetType: 'land',
      range: 0,
      fromSacredSite: true,
      landFilter: 'any',
      targetDescription: 'Range 0 from Sacred Site',
    },
    description:
      '6 Fear. Destroy 1 City and 1 Town. 1 Damage to each remaining Invader.',
    threshold: {
      elements: { sun: 3, moon: 3 },
      description: '+4 Fear and +2 Damage to each remaining Invader.',
    },
  },
  paralyzing_fright: {
    id: 'paralyzing_fright',
    name: 'Paralyzing Fright',
    deck: 'major',
    cost: 4,
    speed: 'fast',
    elements: ['air', 'earth'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description: '4 Fear. Invaders skip all Actions in target land this turn.',
    threshold: {
      elements: { air: 2, earth: 3 },
      description: '+4 Fear.',
    },
  },
  pillar_of_living_flame: {
    id: 'pillar_of_living_flame',
    name: 'Pillar of Living Flame',
    deck: 'major',
    cost: 5,
    speed: 'slow',
    elements: ['fire'],
    target: {
      targetType: 'land',
      range: 2,
      fromSacredSite: true,
      landFilter: 'any',
      targetDescription: 'Range 2 from Sacred Site',
    },
    description:
      '3 Fear. 5 Damage. If target land is Jungle or Wetlands, Add 1 Blight.',
    threshold: {
      elements: { fire: 4 },
      description: '+2 Fear and +5 Damage.',
    },
  },
  poisoned_land: {
    id: 'poisoned_land',
    name: 'Poisoned Land',
    deck: 'major',
    cost: 3,
    speed: 'slow',
    elements: ['earth', 'plant', 'animal'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description: '1 Fear. 7 Damage. Add 1 Blight and destroy all Dahan.',
    threshold: {
      elements: { earth: 3, plant: 2, animal: 2 },
      description: 'For each Blight then present, +4 Damage and +1 Fear.',
    },
  },
  powerstorm: {
    id: 'powerstorm',
    name: 'Powerstorm',
    deck: 'major',
    cost: 3,
    speed: 'fast',
    elements: ['sun', 'fire', 'air'],
    target: {
      targetType: 'spirit',
      range: -1,
      targetDescription: 'Any Spirit',
    },
    description:
      'Target Spirit gains 3 Energy and may Repeat up to 2 Power Cards this turn.',
    threshold: {
      elements: { sun: 2, fire: 2, air: 3 },
      description: 'Target Spirit gains +3 more Energy and may Repeat a 3rd Power Card.',
    },
  },
  talons_of_lightning: {
    id: 'talons_of_lightning',
    name: 'Talons of Lightning',
    deck: 'major',
    cost: 6,
    speed: 'fast',
    elements: ['fire', 'air'],
    target: {
      targetType: 'land',
      range: 1,
      landFilter: 'any',
      targetDescription: 'Range 1, Any Land',
    },
    description: '3 Fear. 5 Damage.',
    threshold: {
      elements: { fire: 3, air: 3 },
      description: 'Destroy 1 Town in each adjacent land and +2 Fear.',
    },
  },
  terrifying_nightmares: {
    id: 'terrifying_nightmares',
    name: 'Terrifying Nightmares',
    deck: 'major',
    cost: 4,
    speed: 'fast',
    elements: ['moon', 'air'],
    target: {
      targetType: 'land',
      range: 2,
      landFilter: 'any',
      targetDescription: 'Range 2, Any Land',
    },
    description: '2 Fear. Push up to 4 Explorers/Towns.',
    threshold: {
      elements: { moon: 4 },
      description: '+4 Fear.',
    },
  },
  tsunami: {
    id: 'tsunami',
    name: 'Tsunami',
    deck: 'major',
    cost: 6,
    speed: 'slow',
    elements: ['water', 'earth'],
    target: {
      targetType: 'land',
      range: 2,
      landFilter: 'coastal',
      targetDescription: 'Range 2, Coastal Land',
    },
    description: '2 Fear. 8 Damage. Destroy 2 Dahan.',
    threshold: {
      elements: { water: 3, earth: 2 },
      description:
        'In each other Coastal land on the same board: 1 Fear, 4 Damage, Destroy 1 Dahan.',
    },
  },
  vengeance_of_the_dead: {
    id: 'vengeance_of_the_dead',
    name: 'Vengeance of the Dead',
    deck: 'major',
    cost: 3,
    speed: 'fast',
    elements: ['moon', 'fire', 'animal'],
    target: {
      targetType: 'land',
      range: 2,
      landFilter: 'any',
      targetDescription: 'Range 2, Any Land',
    },
    description:
      '3 Fear. Deal 2 Damage for each Dahan and each Blight in target land.',
    threshold: {
      elements: { animal: 3 },
      description: '+3 Damage and +2 Fear.',
    },
  },
  vigor_of_the_breaking_dawn: {
    id: 'vigor_of_the_breaking_dawn',
    name: 'Vigor of the Breaking Dawn',
    deck: 'major',
    cost: 3,
    speed: 'fast',
    elements: ['sun', 'animal'],
    target: {
      targetType: 'land',
      range: 2,
      landFilter: 'has_dahan',
      targetDescription: 'Range 2, Land with Dahan',
    },
    description: '2 Damage per Dahan in target land. Push up to 2 Dahan.',
    threshold: {
      elements: { sun: 3, animal: 2 },
      description: 'Defend 4 in target land and +2 Damage.',
    },
  },
};

export const ALL_POWERS: Record<string, PowerCardDef> = {
  ...UNIQUE_POWERS,
  ...MINOR_POWERS,
  ...MAJOR_POWERS,
};

export const FEAR_CARDS: Record<string, FearCardDef> = {
  avoid_the_dahan: {
    id: 'avoid_the_dahan',
    name: 'Avoid the Dahan',
    terror1: 'Invaders do not Explore into lands with at least 2 Dahan this turn.',
    terror2: 'Defend 3 in all lands with at least 2 Dahan.',
    terror3: 'Remove 1 Explorer from each land with at least 2 Dahan.',
  },
  belief_takes_root: {
    id: 'belief_takes_root',
    name: 'Belief Takes Root',
    terror1: 'Defend 2 in all lands with Presence.',
    terror2: 'Defend 3 in all lands with Presence.',
    terror3: 'Defend 4 in all lands with Presence and remove 1 Explorer from 1 land with Presence.',
  },
  dahan_on_their_guard: {
    id: 'dahan_on_their_guard',
    name: 'Dahan on Their Guard',
    terror1: 'In every land, Defend 1 per Dahan.',
    terror2: 'In every land, Defend 2 per Dahan.',
    terror3: 'In every land, Defend 2 per Dahan. Each Dahan deals 1 Damage to Invaders in its land.',
  },
  dahan_raid: {
    id: 'dahan_raid',
    name: 'Dahan Raid',
    terror1: 'Choose a land with Dahan: 1 Damage.',
    terror2: 'Choose a land with Dahan: 1 Damage per Dahan.',
    terror3: 'Choose a land with Dahan: 2 Damage per Dahan.',
  },
  emigration_accelerates: {
    id: 'emigration_accelerates',
    name: 'Emigration Accelerates',
    terror1: 'Choose a Coastal land: Remove 1 Explorer.',
    terror2: 'Choose a Coastal land: Remove 1 Town or Explorer.',
    terror3: 'Choose a Coastal land: Remove 1 Town and 1 Explorer.',
  },
  fear_of_the_unseen: {
    id: 'fear_of_the_unseen',
    name: 'Fear of the Unseen',
    terror1: 'Choose a land with Sacred Site: Remove 1 Explorer.',
    terror2: 'Choose a land with Presence: Remove 1 Town or Explorer.',
    terror3: 'Choose a land with Presence: Remove 1 City, Town, or Explorer.',
  },
  isolation: {
    id: 'isolation',
    name: 'Isolation',
    terror1: 'Choose a land: Invaders skip Build there this turn (Defend 2).',
    terror2: 'Choose a land: Invaders skip all Actions there this turn.',
    terror3: 'Choose a land: Invaders skip all Actions there and Remove 1 Explorer.',
  },
  overseas_trade_seems_safer: {
    id: 'overseas_trade_seems_safer',
    name: 'Overseas Trade Seems Safer',
    terror1: 'Defend 3 in all Coastal lands.',
    terror2: 'Defend 6 in all Coastal lands.',
    terror3: 'Defend 9 in all Coastal lands and Remove 1 Explorer from each Coastal land.',
  },
  retreat: {
    id: 'retreat',
    name: 'Retreat!',
    terror1: 'Choose a land: Remove 1 Explorer.',
    terror2: 'Choose a land: Remove up to 2 Explorers.',
    terror3: 'Choose a land: Remove 1 Town and 1 Explorer.',
  },
  scapegoats: {
    id: 'scapegoats',
    name: 'Scapegoats',
    terror1: 'Choose a land with a Town: Destroy 1 Explorer there.',
    terror2: 'Choose a land with a City or Town: Destroy 1 Town there.',
    terror3: 'Choose a land with a City: Destroy 1 City or 2 Towns there.',
  },
  seek_safety: {
    id: 'seek_safety',
    name: 'Seek Safety',
    terror1: 'Defend 2 in all Inland lands.',
    terror2: 'Defend 4 in all Inland lands.',
    terror3: 'Defend 4 in all Inland lands and Remove 1 Explorer from a chosen Inland land.',
  },
  tall_tales_of_savagery: {
    id: 'tall_tales_of_savagery',
    name: 'Tall Tales of Savagery',
    terror1: 'Each Spirit gains 1 Energy. Defend 2 in lands with 2+ Dahan.',
    terror2: 'Each Spirit gains 2 Energy. Remove 1 Explorer from a chosen land with Dahan.',
    terror3: 'Each Spirit gains 2 Energy. Remove 1 Town from a chosen land with Dahan.',
  },
};

export const BLIGHT_CARDS: Record<string, BlightCardDef> = {
  tipping_point: {
    id: 'tipping_point',
    name: 'Tipping Point',
    blightPerPlayer: 2,
    immediateText: 'Immediately: Each Spirit destroys 1 of their Presence.',
    ongoingText: 'Blighted Island: No ongoing penalty, only 2 Blight per player remain.',
  },
  memory_fades_to_dust: {
    id: 'memory_fades_to_dust',
    name: 'Memory Fades to Dust',
    blightPerPlayer: 2,
    immediateText: 'Island is now Blighted! 2 Blight per player added to pool.',
    ongoingText: 'Each Invader Phase: Each Spirit loses 1 Energy (if able).',
  },
  aid_from_lesser_spirits: {
    id: 'aid_from_lesser_spirits',
    name: 'Aid from Lesser Spirits',
    blightPerPlayer: 2,
    immediateText: 'Island is now Blighted! 2 Blight per player added to pool.',
    ongoingText: 'Each Invader Phase: Each Spirit gains 1 Energy, but 1 Explorer is added to the lowest-numbered land with Blight.',
  },
};

export function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildInvaderDeck(rng: () => number = Math.random): InvaderCard[] {
  const stage1Pool: InvaderCard[] = [
    { id: 's1_jungle', stage: 1, terrain: 'jungle', label: 'Jungle' },
    { id: 's1_mountain', stage: 1, terrain: 'mountain', label: 'Mountain' },
    { id: 's1_sands', stage: 1, terrain: 'sands', label: 'Sands' },
    { id: 's1_wetlands', stage: 1, terrain: 'wetlands', label: 'Wetlands' },
  ];

  const stage2Pool: InvaderCard[] = [
    { id: 's2_jungle', stage: 2, terrain: 'jungle', label: 'Jungle (II)', hasEscalation: true },
    { id: 's2_mountain', stage: 2, terrain: 'mountain', label: 'Mountain (II)', hasEscalation: true },
    { id: 's2_sands', stage: 2, terrain: 'sands', label: 'Sands (II)', hasEscalation: true },
    { id: 's2_wetlands', stage: 2, terrain: 'wetlands', label: 'Wetlands (II)', hasEscalation: true },
    { id: 's2_coastal', stage: 2, terrain: 'coastal', label: 'Coastal Lands' },
  ];

  const stage3Pool: InvaderCard[] = [
    { id: 's3_jm', stage: 3, terrain: 'jungle_mountain', label: 'Jungle + Mountain' },
    { id: 's3_js', stage: 3, terrain: 'jungle_sands', label: 'Jungle + Sands' },
    { id: 's3_jw', stage: 3, terrain: 'jungle_wetlands', label: 'Jungle + Wetlands' },
    { id: 's3_ms', stage: 3, terrain: 'mountain_sands', label: 'Mountain + Sands' },
    { id: 's3_mw', stage: 3, terrain: 'mountain_wetlands', label: 'Mountain + Wetlands' },
    { id: 's3_sw', stage: 3, terrain: 'sands_wetlands', label: 'Sands + Wetlands' },
  ];

  // Official Spirit Island base setup: 3 Stage I, 4 Stage II, 5 Stage III (12 cards total)
  const s1 = shuffleArray(stage1Pool, rng).slice(0, 3);
  const s2 = shuffleArray(stage2Pool, rng).slice(0, 4);
  const s3 = shuffleArray(stage3Pool, rng).slice(0, 5);

  return [...s1, ...s2, ...s3];
}
