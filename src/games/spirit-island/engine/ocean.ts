import type { PowerCardDef, SpiritDef } from './types';

export const oceanPowers: Record<string, PowerCardDef> = {
  call_of_the_deeps: {
    id: 'call_of_the_deeps',
    name: 'Call of the Deeps',
    deck: 'unique',
    spiritId: 'ocean',
    cost: 0,
    speed: 'fast',
    elements: ['moon', 'air', 'water'],
    target: { targetType: 'land', range: 0, landFilter: 'coastal', targetDescription: 'Range 0, Coastal' },
    description: 'Gather 1 Explorer. If the target is an Ocean, you may Gather 1 more.',
  },
  grasping_tide: {
    id: 'grasping_tide',
    name: 'Grasping Tide',
    deck: 'unique',
    spiritId: 'ocean',
    cost: 1,
    speed: 'fast',
    elements: ['moon', 'water'],
    target: { targetType: 'land', range: 1, landFilter: 'coastal', targetDescription: 'Range 1, Coastal' },
    description: 'Generate 2 Fear. Defend 4.',
  },
  swallow_the_land_dwellers: {
    id: 'swallow_the_land_dwellers',
    name: 'Swallow the Land-Dwellers',
    deck: 'unique',
    spiritId: 'ocean',
    cost: 0,
    speed: 'slow',
    elements: ['water', 'earth'],
    target: { targetType: 'land', range: 0, landFilter: 'coastal', targetDescription: 'Range 0, Coastal' },
    description: 'Drown 1 Explorer, 1 Town and 1 Dahan.',
  },
  tidal_boon: {
    id: 'tidal_boon',
    name: 'Tidal Boon',
    deck: 'unique',
    spiritId: 'ocean',
    cost: 1,
    speed: 'slow',
    elements: ['moon', 'water', 'earth'],
    target: { targetType: 'another_spirit', range: -1, targetDescription: 'Another Spirit' },
    description: 'The target Spirit gains 2 Energy. They may Push 1 Town and up to 2 Dahan out of one of their lands. Dahan Pushed into an Ocean may go to any Coastal land instead of drowning.',
  },
};

export const ocean: SpiritDef = {
  id: 'ocean',
  name: "Ocean's Hungry Grasp",
  subtitle: 'A tide that takes and keeps',
  color: '#3f8fa8',
  accentColor: '#8fdcd8',
  complexity: 'High',
  stats: { offense: 5, control: 3, fear: 3, defense: 2, utility: 1 },
  specialRuleName: 'Ocean in Play and Drowning',
  specialRuleText:
    'Your Presence can enter Oceans but not Inland lands. While you have Presence on a board, its Ocean counts as a Coastal Wetland for Powers and Blight. Invaders and Dahan moved into it drown: they are destroyed, and you gain 1 Energy for every Health of drowned Invaders equal to the number of players.',
  energyTrack: [
    { value: 0 }, { value: 0, element: 'moon' }, { value: 0, element: 'water' }, { value: 1 },
    { value: 1, element: 'earth' }, { value: 1, element: 'water' }, { value: 2 },
  ],
  playsTrack: [{ value: 1 }, { value: 2 }, { value: 2 }, { value: 3 }, { value: 4 }, { value: 5 }],
  growthOptions: [
    {
      id: 'ocean_g1', label: 'Draw back the tide',
      description: 'Reclaim cards · Gain a Power Card · Gather 1 Presence into each Ocean · Gain 2 Energy',
      actions: [{ type: 'reclaim_all' }, { type: 'gain_power' }, { type: 'presence_into_oceans' }, { type: 'gain_energy', amount: 2 }],
    },
    {
      id: 'ocean_g2', label: 'Fill the deep',
      description: 'Add Presence to any Ocean · Add Presence to any Ocean · Gain 1 Energy',
      actions: [{ type: 'add_presence', range: 99, into: 'ocean' }, { type: 'add_presence', range: 99, into: 'ocean' }, { type: 'gain_energy', amount: 1 }],
    },
    {
      id: 'ocean_g3', label: 'Rise over the shore',
      description: 'Gain a Power Card · Push 1 Presence from each Ocean · Add Presence at range 1, Coastal',
      actions: [{ type: 'gain_power' }, { type: 'presence_from_oceans' }, { type: 'add_presence', range: 1, into: 'coastal' }],
    },
  ],
  innate: {
    id: 'innate_pound_ships',
    name: 'Pound Ships to Splinters',
    speed: 'fast',
    target: { targetType: 'land', range: 0, landFilter: 'coastal', targetDescription: 'Range 0, Coastal' },
    tiers: [
      { tierIndex: 0, elements: { moon: 1, air: 1, water: 2 }, description: '1 Fear.' },
      { tierIndex: 1, elements: { moon: 2, air: 1, water: 3 }, description: '+1 Fear.' },
      { tierIndex: 2, elements: { moon: 3, air: 2, water: 4 }, description: '+2 Fear.' },
    ],
  },
  innate2: {
    id: 'innate_breaks_the_shore',
    name: 'Ocean Breaks the Shore',
    speed: 'slow',
    target: { targetType: 'land', range: 0, landFilter: 'coastal', targetDescription: 'Range 0, Coastal' },
    tiers: [
      { tierIndex: 0, elements: { water: 2, earth: 1 }, description: 'Drown 1 Town.' },
      { tierIndex: 1, elements: { water: 3, earth: 2 }, description: 'You may drown 1 City instead.' },
      { tierIndex: 2, elements: { water: 4, earth: 3 }, description: 'Also drown 1 Town or City.' },
    ],
  },
  uniqueCardIds: Object.keys(oceanPowers),
  setupDescription: 'Place 1 Presence in the Ocean of your starting board and 1 in a Coastal land of your choice there.',
};
