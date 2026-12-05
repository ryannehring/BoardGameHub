import type { PowerCardDef, SpiritDef } from './types';

const art = 'https://sick.oberien.de/imgs/powers';

export const eyesPowers: Record<string, PowerCardDef> = {
  boon_of_watchful_guarding: {
    id: 'boon_of_watchful_guarding',
    name: 'Boon of Watchful Guarding',
    deck: 'unique',
    spiritId: 'eyes',
    imageUrl: art + '/boon_of_watchful_guarding.webp',
    cost: 0,
    speed: 'fast',
    elements: ['earth', 'plant', 'animal'],
    target: { targetType: 'spirit', range: -1, targetDescription: 'Any Spirit' },
    description: 'Defend 4 in one land where the target Spirit has Presence. That Spirit may pay 1 Energy for Defend 8 instead.',
  },
  eerie_noises_and_moving_trees: {
    id: 'eerie_noises_and_moving_trees',
    name: 'Eerie Noises and Moving Trees',
    deck: 'unique',
    spiritId: 'eyes',
    imageUrl: art + '/eerie_noises_and_moving_trees.webp',
    cost: 2,
    speed: 'slow',
    elements: ['moon', 'air', 'plant'],
    target: { targetType: 'land', range: 1, targetDescription: 'Range 1, any land' },
    description: 'Generate 2 Fear. Push up to 2 Explorers or Towns.',
  },
  mysterious_abductions: {
    id: 'mysterious_abductions',
    name: 'Mysterious Abductions',
    deck: 'unique',
    spiritId: 'eyes',
    imageUrl: art + '/mysterious_abductions.webp',
    cost: 1,
    speed: 'fast',
    elements: ['moon', 'fire', 'plant'],
    target: { targetType: 'land', range: 0, targetDescription: 'Range 0, any land' },
    description: 'Generate 1 Fear. Deal 1 Damage.',
  },
  whispered_guidance_through_the_night: {
    id: 'whispered_guidance_through_the_night',
    name: 'Whispered Guidance Through the Night',
    deck: 'unique',
    spiritId: 'eyes',
    imageUrl: art + '/whispered_guidance_through_the_night.webp',
    cost: 0,
    speed: 'slow',
    elements: ['moon', 'air', 'plant'],
    target: { targetType: 'land', range: 1, fromTerrain: 'jungle', targetDescription: 'Range 1 from your Presence in a Jungle, any land' },
    description: 'Gather up to 3 Dahan. Then generate 1 Fear if the land has both Dahan and Invaders.',
  },
};

export const eyes: SpiritDef = {
  id: 'eyes',
  name: 'Eyes Watch from the Trees',
  subtitle: 'A watchful friend of the Dahan',
  color: '#ccbc75',
  accentColor: '#9dc69a',
  complexity: 'Low',
  stats: { offense: 2, control: 3, fear: 4, defense: 5, utility: 1 },
  specialRuleName: 'Dahan Trust the Watchers',
  specialRuleText: 'After one of your Powers adds Defend to a single land, you may Gather 1 Dahan into that land.',
  energyTrack: [
    {value: 1}, {value: 1}, {value: 2}, {value: 2, element: 'plant'}, {value: 3}, {value: 3, element: 'moon'}, {value: 4},
  ],
  playsTrack: [
    {value: 1}, {value: 2}, {value: 2, element: 'air'}, {value: 3}, {value: 3, element: 'plant'}, {value: 4},
  ],
  growthOptions: [
    {
      id: 'eyes_g1', label: 'Reclaim and renew',
      description: 'Reclaim cards · Gain a Power Card · Gain 1 Energy',
      actions: [{type: 'reclaim_all'}, {type: 'gain_power'}, {type: 'gain_energy', amount: 1}],
    },
    {
      id: 'eyes_g2', label: 'Establish a sacred site',
      description: 'Add Presence at range 2 · Add Presence at range 0',
      actions: [{type: 'add_presence', range: 2}, {type: 'add_presence', range: 0}],
    },
    {
      id: 'eyes_g3', label: 'Extend your watch',
      description: 'Gain a Power Card · Add Presence at range 3 · Gain 1 Energy',
      actions: [{type: 'gain_power'}, {type: 'add_presence', range: 3}, {type: 'gain_energy', amount: 1}],
    },
  ],
  innate: {
    id: 'innate_mischief_and_sabotage',
    name: 'Mischief and Sabotage',
    speed: 'fast',
    target: {targetType: 'land', range: 1, fromSacredSite: true, landFilter: 'has_invaders', targetDescription: 'Range 1 from a Sacred Site, land with Invaders'},
    tiers: [
      {tierIndex: 0, elements: {moon: 1, plant: 2}, description: '1 Fear and Defend 2.'},
      {tierIndex: 1, elements: {moon: 2, plant: 3}, description: 'Instead, 1 Fear and Defend 4.'},
      {tierIndex: 2, elements: {moon: 2, air: 2, plant: 4}, description: 'Instead, 3 Fear and Defend 6.'},
      {tierIndex: 3, elements: {moon: 3, air: 3, plant: 5}, description: 'Instead, 5 Fear and Defend 12.'},
    ],
  },
  uniqueCardIds: Object.keys(eyesPowers),
  setupDescription: 'Place 2 Presence in the highest-numbered Jungle on your starting board.',
};

