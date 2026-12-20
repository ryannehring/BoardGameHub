import type { PowerCardDef, SpiritDef } from './types';

export const bringerPowers: Record<string, PowerCardDef> = {
  call_on_midnights_dream: {
    id: 'call_on_midnights_dream',
    name: "Call on Midnight's Dream",
    deck: 'unique',
    spiritId: 'bringer',
    cost: 0,
    speed: 'fast',
    elements: ['moon', 'animal'],
    target: { targetType: 'land', range: 0, landFilter: 'any', targetDescription: 'Range 0, any land' },
    description: 'Choose one. With Dahan: gain a Major Power, and if you Forget this card for it, gain 1 Energy per Dahan and you may play the Major now by paying its cost. Or with Invaders: 2 Fear.',
  },
  dread_apparitions: {
    id: 'dread_apparitions',
    name: 'Dread Apparitions',
    deck: 'unique',
    spiritId: 'bringer',
    cost: 2,
    speed: 'fast',
    elements: ['moon', 'air'],
    target: { targetType: 'land', range: 1, landFilter: 'has_invaders', targetDescription: 'Range 1, land with Invaders' },
    description: 'This turn, every Fear that a Power generates in the target land also adds Defend 1 there. Fear from destroying Towns and Cities does not count. Generate 1 Fear.',
  },
  dreams_of_the_dahan: {
    id: 'dreams_of_the_dahan',
    name: 'Dreams of the Dahan',
    deck: 'unique',
    spiritId: 'bringer',
    cost: 0,
    speed: 'fast',
    elements: ['moon', 'air'],
    target: { targetType: 'land', range: 2, landFilter: 'any', targetDescription: 'Range 2, any land' },
    description: 'Choose one. Gather up to 2 Dahan. Or, with a Town or City: 1 Fear per Dahan, up to 3.',
  },
  predatory_nightmares: {
    id: 'predatory_nightmares',
    name: 'Predatory Nightmares',
    deck: 'unique',
    spiritId: 'bringer',
    cost: 2,
    speed: 'slow',
    elements: ['moon', 'fire', 'earth', 'animal'],
    target: { targetType: 'land', range: 1, fromSacredSite: true, landFilter: 'has_invaders', targetDescription: 'Range 1 from a Sacred Site, land with Invaders' },
    description: '2 Damage. Push up to 2 Dahan. Your Damage only frightens, as your special rule describes.',
  },
};

export const bringer: SpiritDef = {
  id: 'bringer',
  name: 'Bringer of Dreams and Nightmares',
  subtitle: 'A whisper behind sleeping eyes',
  color: '#8e7cc3',
  accentColor: '#d9b8f0',
  complexity: 'High',
  stats: { offense: 1, control: 2, fear: 5, defense: 2, utility: 2 },
  specialRuleName: 'To Dream a Thousand Deaths',
  specialRuleText:
    'Your Powers never deal Damage or destroy anything except your own Presence. When one would destroy an Explorer, Town or City, generate 0, 2 or 5 Fear instead and Push that Explorer or Town. One Power can do this to each Invader only once.',
  energyTrack: [
    { value: 2 }, { value: 2, element: 'air' }, { value: 3 }, { value: 3, element: 'moon' },
    { value: 4 }, { value: 4, anyElement: true }, { value: 5 },
  ],
  playsTrack: [{ value: 2 }, { value: 2 }, { value: 2 }, { value: 3 }, { value: 3 }, { value: 3, anyElement: true }],
  growthOptions: [
    {
      id: 'bringer_g1', label: 'Gather every dream',
      description: 'Reclaim cards · Gain a Power Card',
      actions: [{ type: 'reclaim_all' }, { type: 'gain_power' }],
    },
    {
      id: 'bringer_g2', label: 'Dwell on one dream',
      description: 'Reclaim 1 card · Add Presence at range 0',
      actions: [{ type: 'reclaim_one' }, { type: 'add_presence', range: 0 }],
    },
    {
      id: 'bringer_g3', label: 'Spread the nightmare',
      description: 'Gain a Power Card · Add Presence at range 1',
      actions: [{ type: 'gain_power' }, { type: 'add_presence', range: 1 }],
    },
    {
      id: 'bringer_g4', label: 'Find a sleeper',
      description: 'Add Presence at range 4, land with Dahan or Invaders · Gain 2 Energy',
      actions: [{ type: 'add_presence', range: 4, into: 'dahan_or_invaders' }, { type: 'gain_energy', amount: 2 }],
    },
  ],
  innate: {
    id: 'innate_spirits_may_yet_dream',
    name: 'Spirits May Yet Dream',
    speed: 'fast',
    target: { targetType: 'spirit', range: -1, targetDescription: 'Any Spirit' },
    tiers: [
      { tierIndex: 0, elements: { moon: 2, air: 2 }, description: 'Turn 1 face-down Fear Card face up.' },
      { tierIndex: 1, elements: { moon: 3 }, description: 'The target Spirit gains 1 Element they already have.' },
    ],
  },
  innate2: {
    id: 'innate_night_terrors',
    name: 'Night Terrors',
    speed: 'fast',
    target: { targetType: 'land', range: 0, landFilter: 'has_invaders', targetDescription: 'Range 0, land with Invaders' },
    tiers: [
      { tierIndex: 0, elements: { moon: 1, air: 1 }, description: '1 Fear.' },
      { tierIndex: 1, elements: { moon: 2, air: 1, animal: 1 }, description: '+1 Fear.' },
      { tierIndex: 2, elements: { moon: 3, air: 2, animal: 1 }, description: '+1 Fear.' },
    ],
  },
  uniqueCardIds: Object.keys(bringerPowers),
  setupDescription: 'Place 2 Presence in the highest-numbered Sands on your starting board.',
};
