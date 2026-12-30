import { BaseFighterId, FightCardDef, FighterDef, FighterId, SchemeKind } from './types';

const IMG_BASE = '/assets/tag-team';

function slugSafe(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9_-]/g, '');
}

function cardImg(fighterSlug: FighterId, cardSlug: string): string {
  return `${IMG_BASE}/cards/${fighterSlug}_${slugSafe(cardSlug)}.webp`;
}

function profileImg(fighterSlug: FighterId): string {
  return `${IMG_BASE}/portraits/${fighterSlug}.webp`;
}

function boardImg(fighterSlug: FighterId): string {
  return `${IMG_BASE}/boards/${fighterSlug}.webp`;
}

export const MILADY_INITIAL_SCHEMES: SchemeKind[] = [
  'attack_both',
  'partner_power_unleash',
  'partner_heal_6',
  'self_power_2',
  'partner_power_2',
  'poison_halve',
  'poison_halve',
  'poison_halve',
  'direct_4',
  'both_power_1',
  'attack_unleash',
];

/** The three Fey Folk in the order of their board. Whoever comes into the ring gives 1 Power. */
export const FEY_FOLK = [
  { name: 'the Pixie', health: 3, gives: 'partner' },
  { name: 'the Gnome', health: 4, gives: 'partner' },
  { name: 'the Elf', health: 5, gives: 'self' },
] as const;

const BASE_FIGHTERS: Record<BaseFighterId, FighterDef> = {
  bodvar: {
    id: 'bodvar',
    name: 'Bödvar',
    nickname: 'The Bearserker',
    complexity: 2,
    roleTags: ['High Damage', 'Transformation'],
    color: '#ef4444',
    maxHp: 11,
    startingPower: 3,
    plain: 'Hits hard from the start. After 7 Rage he turns into a bear and hits even harder.',
    specialSummary:
      'Some cards give him Rage. The seventh Rage turns him into the Berserker Bear: 3 Power more, and his health becomes as high as his Power, 15 at most. In that turn nothing else changes his health. Space 6 of his health track gives 1 Power.',
    portraitUrl: profileImg('bodvar'),
    boardUrl: boardImg('bodvar'),
    healthTrackIcons: { 6: 'power_1' },
    cards: [
      {
        id: 'bodvar_enrage',
        fighterId: 'bodvar',
        name: 'Enrage',
        copies: 1,
        isStartingCard: true,
        imageUrl: cardImg('bodvar', 'enrage'),
        tags: ['attack', 'special'],
        description: 'As a man: 1 Rage. As the bear: attack.',
      },
      {
        id: 'bodvar_berserk',
        fighterId: 'bodvar',
        name: 'Berserk!',
        copies: 2,
        imageUrl: cardImg('bodvar', 'berserk!'),
        tags: ['attack'],
        description: 'As a man: attack. As the bear: attack both fighters of the other team.',
      },
      {
        id: 'bodvar_blood_ties',
        fighterId: 'bodvar',
        name: 'Blood Ties',
        copies: 2,
        imageUrl: cardImg('bodvar', 'blood-ties'),
        tags: ['heal', 'attack'],
        description: 'As a man: his partner heals 2. As the bear: attack.',
      },
      {
        id: 'bodvar_rune_strength',
        fighterId: 'bodvar',
        name: 'Rune of Strength',
        copies: 2,
        imageUrl: cardImg('bodvar', 'rune-of-strength'),
        tags: ['block', 'power'],
        description: 'Blocks all attacks of this turn. If it blocks one: 1 Power.',
      },
      {
        id: 'bodvar_rune_transformation',
        fighterId: 'bodvar',
        name: 'Rune of Transformation',
        copies: 2,
        imageUrl: cardImg('bodvar', 'rune-of-transformation'),
        tags: ['block', 'special'],
        description: 'Blocks all attacks of this turn. If it blocks one: 1 Rage.',
      },
      {
        id: 'bodvar_spirit_trance',
        fighterId: 'bodvar',
        name: 'Spirit Trance',
        copies: 1,
        imageUrl: cardImg('bodvar', 'spirit-trance'),
        tags: ['power'],
        description:
          '2 Power. If somebody attacks him in this turn, he loses 2 more health.',
      },
    ],
  },

  'ching-shih': {
    id: 'ching-shih',
    name: 'Ching Shih',
    nickname: 'The Pirate Queen',
    complexity: 3,
    roleTags: ['Escalation', 'Versatile'],
    color: '#10b981',
    maxHp: 14,
    startingPower: 2,
    plain: 'Collects ships: the more she has, the better her cards get.',
    specialSummary:
      'Her fleet grows up to 20 ships. Her cards do different things with 0 to 7 ships, with 8 to 15, and with 20.',
    portraitUrl: profileImg('ching-shih'),
    boardUrl: boardImg('ching-shih'),
    healthTrackIcons: {},
    cards: [
      {
        id: 'ching_terror',
        fighterId: 'ching-shih',
        name: 'Terror of the Seas',
        copies: 1,
        isStartingCard: true,
        imageUrl: cardImg('ching-shih', 'terror-of-the-seas'),
        tags: ['attack', 'heal', 'direct', 'special'],
        description:
          'With 0 to 7 ships: attack. With 8 to 15: heal 2. With 20: both fighters of the other team go down to 1 health, and the ships start again from 0. Then 1 more ship.',
      },
      {
        id: 'ching_gunpowder_wine',
        fighterId: 'ching-shih',
        name: 'Gunpowder Wine',
        copies: 1,
        imageUrl: cardImg('ching-shih', 'gunpowder-wine'),
        tags: ['heal'],
        description:
          'Heal 3. With 8 to 15 ships her partner heals 3 as well.',
      },
      {
        id: 'ching_join_fleet',
        fighterId: 'ching-shih',
        name: 'Join the Fleet!',
        copies: 1,
        imageUrl: cardImg('ching-shih', 'join-the-fleet!'),
        tags: ['special'],
        description: '2 more ships.',
      },
      {
        id: 'ching_outmaneuvered',
        fighterId: 'ching-shih',
        name: 'Outmaneuvered',
        copies: 2,
        imageUrl: cardImg('ching-shih', 'outmaneuvered'),
        tags: ['attack', 'special'],
        description: 'Attack. 1 more ship.',
      },
      {
        id: 'ching_raiding_party',
        fighterId: 'ching-shih',
        name: 'Raiding Party',
        copies: 1,
        imageUrl: cardImg('ching-shih', 'raiding-party'),
        tags: ['power'],
        description: 'With 0 to 7 ships: her partner gets 1 Power.',
      },
      {
        id: 'ching_revenge',
        fighterId: 'ching-shih',
        name: 'Revenge of the Red Flag Fleet',
        copies: 1,
        imageUrl: cardImg('ching-shih', 'revenge-of-the-red-flag-fleet'),
        tags: ['attack'],
        description:
          'Attack. With 8 to 15 ships her partner attacks as well.',
      },
      {
        id: 'ching_secret_harbor',
        fighterId: 'ching-shih',
        name: 'Secret Harbor',
        copies: 2,
        imageUrl: cardImg('ching-shih', 'secret-harbor'),
        tags: ['block', 'special'],
        description: 'Blocks all attacks of this turn. If it blocks one: 3 more ships.',
      },
      {
        id: 'ching_spirited_defense',
        fighterId: 'ching-shih',
        name: 'Spirited Defense',
        copies: 1,
        imageUrl: cardImg('ching-shih', 'spirited-defense'),
        tags: ['block', 'power'],
        description: 'Blocks all attacks of this turn. If it blocks one: 1 Power.',
      },
    ],
  },

  joan: {
    id: 'joan',
    name: 'Joan',
    nickname: 'The Divine Shield',
    complexity: 1,
    roleTags: ['Support', 'Versatile'],
    color: '#3b82f6',
    maxHp: 18,
    startingPower: 1,
    plain: 'Shields, heals, and slowly makes both of your fighters stronger.',
    specialSummary:
      'Each Divine Voice moves her marker one step: a halo, 1 Power for Joan, a halo, 1 Power for her partner, and around again. The halos do nothing.',
    portraitUrl: profileImg('joan'),
    boardUrl: boardImg('joan'),
    healthTrackIcons: {},
    cards: [
      {
        id: 'joan_dieu',
        fighterId: 'joan',
        name: 'Dieu Premier Servi',
        copies: 1,
        isStartingCard: true,
        imageUrl: cardImg('joan', 'dieu-premier-servi'),
        tags: ['special', 'power'],
        description: '1 Divine Voice: her marker moves one step.',
      },
      {
        id: 'joan_divine_vision',
        fighterId: 'joan',
        name: 'Divine Vision',
        copies: 2,
        imageUrl: cardImg('joan', 'divine-vision'),
        tags: ['heal'],
        description: 'Joan and her partner heal 2 each.',
      },
      {
        id: 'joan_hand_righteous',
        fighterId: 'joan',
        name: 'Hand of the Righteous',
        copies: 2,
        imageUrl: cardImg('joan', 'hand-of-the-righteous'),
        tags: ['attack', 'special'],
        description: 'Attack. 1 Divine Voice.',
      },
      {
        id: 'joan_holy_shield',
        fighterId: 'joan',
        name: 'Holy Shield',
        copies: 3,
        imageUrl: cardImg('joan', 'holy-shield'),
        tags: ['block', 'special'],
        description: 'Blocks all attacks of this turn. If it blocks one: 1 Divine Voice.',
      },
      {
        id: 'joan_sword_michael',
        fighterId: 'joan',
        name: 'Sword of St Michael',
        copies: 2,
        imageUrl: cardImg('joan', 'sword-of-st-michael'),
        tags: ['attack', 'heal'],
        description:
          'Attack. If nobody blocks it, Joan heals as much as she has Power.',
      },
    ],
  },

  'maman-brijit': {
    id: 'maman-brijit',
    name: 'Maman Brijit',
    nickname: 'The Immortal Sorceress',
    complexity: 4,
    roleTags: ['Control', 'Immortal'],
    color: '#c026d3',
    maxHp: 16,
    startingPower: 2,
    plain: 'Cancels cards, steals healing, and comes back to life when she is hit hard enough.',
    specialSummary:
      'Two spaces below 1 knock her out. A blow that carries her past both of them brings her back at the end of the turn, with 4 health and 1 Power more.',
    portraitUrl: profileImg('maman-brijit'),
    boardUrl: boardImg('maman-brijit'),
    healthTrackIcons: {},
    cards: [
      {
        id: 'brijit_chili_rum',
        fighterId: 'maman-brijit',
        name: 'Chili Pepper Rum',
        copies: 2,
        isStartingCard: true,
        imageUrl: cardImg('maman-brijit', 'chili-pepper-rum'),
        tags: ['attack', 'direct'],
        description: 'She loses 1 health. Attack.',
      },
      {
        id: 'brijit_eternal_youth',
        fighterId: 'maman-brijit',
        name: 'Eternal Youth',
        copies: 1,
        imageUrl: cardImg('maman-brijit', 'eternal-youth'),
        tags: ['heal', 'power', 'cancel'],
        description:
          'If the other team heals in this turn, she gets all of that health instead, and 2 Power.',
      },
      {
        id: 'brijit_sacrifice',
        fighterId: 'maman-brijit',
        name: 'Sacrifice of Love',
        copies: 1,
        imageUrl: cardImg('maman-brijit', 'sacrifice-of-love'),
        tags: ['heal', 'direct'],
        description: 'Her partner loses 1 health. She heals 4.',
      },
      {
        id: 'brijit_soul_embrace',
        fighterId: 'maman-brijit',
        name: 'Soul Embrace',
        copies: 2,
        imageUrl: cardImg('maman-brijit', 'soul-embrace'),
        tags: ['power', 'direct'],
        description: 'Her partner loses 1 health. She gets 1 Power.',
      },
      {
        id: 'brijit_black_rooster',
        fighterId: 'maman-brijit',
        name: 'The Black Rooster',
        copies: 2,
        imageUrl: cardImg('maman-brijit', 'the-black-rooster'),
        tags: ['cancel'],
        description: 'Cancels the other card: it does nothing.',
      },
      {
        id: 'brijit_you_are_mine',
        fighterId: 'maman-brijit',
        name: 'You Are Mine',
        copies: 2,
        imageUrl: cardImg('maman-brijit', 'you-are-mine'),
        tags: ['block', 'special'],
        description:
          'Blocks all attacks of this turn. Every blocked attack hits the partner of the attacker instead.',
      },
    ],
  },

  mephisto: {
    id: 'mephisto',
    name: 'Mephisto',
    nickname: 'The Agent of Darkness',
    complexity: 3,
    roleTags: ['Aggressive', 'Self-Sufficient'],
    color: '#7c3aed',
    maxHp: 13,
    startingPower: 1,
    plain: 'His token has two sides, and they change what his cards do. One card can turn a defeat into a win.',
    specialSummary:
      'The Serpent token starts on a random side. White heals or gives Power, black attacks. Space 8 of his health track turns it over.',
    portraitUrl: profileImg('mephisto'),
    boardUrl: boardImg('mephisto'),
    healthTrackIcons: { 8: 'flip_serpent' },
    cards: [
      {
        id: 'mephisto_twin_serpents',
        fighterId: 'mephisto',
        name: 'Twin Serpents',
        copies: 3,
        isStartingCard: true,
        imageUrl: cardImg('mephisto', 'twin-serpents'),
        tags: ['attack', 'power', 'special'],
        description:
          'Black serpent: attack. White serpent: 1 Power. Then the token turns over.',
      },
      {
        id: 'mephisto_drag_hell',
        fighterId: 'mephisto',
        name: 'Drag You to Hell',
        copies: 1,
        imageUrl: cardImg('mephisto', 'drag-you-to-hell'),
        tags: ['special'],
        description:
          'If your team would lose in this turn, for any reason, you win.',
      },
      {
        id: 'mephisto_fury_damned',
        fighterId: 'mephisto',
        name: 'Fury of the Damned',
        copies: 1,
        imageUrl: cardImg('mephisto', 'fury-of-the-damned'),
        tags: ['direct'],
        description:
          'If the other card is a starting card (with a star): that fighter loses 4 health.',
      },
      {
        id: 'mephisto_serpent_pit',
        fighterId: 'mephisto',
        name: 'Serpent of the Pit',
        copies: 2,
        imageUrl: cardImg('mephisto', 'serpent-of-the-pit'),
        tags: ['attack', 'direct'],
        description:
          'Black serpent: attack. White serpent: he loses 1 health.',
      },
      {
        id: 'mephisto_serpent_void',
        fighterId: 'mephisto',
        name: 'Serpent of the Void',
        copies: 2,
        imageUrl: cardImg('mephisto', 'serpent-of-the-void'),
        tags: ['heal'],
        description:
          'White serpent: heal 3. Black serpent: heal 1.',
      },
      {
        id: 'mephisto_soul_siphon',
        fighterId: 'mephisto',
        name: 'Soul Siphon',
        copies: 1,
        imageUrl: cardImg('mephisto', 'soul-siphon'),
        tags: ['block', 'heal'],
        description:
          'Blocks all attacks of this turn. If it blocks one, he heals as much as the attack would have taken.',
      },
    ],
  },

  milady: {
    id: 'milady',
    name: 'Milady',
    nickname: 'The Cloak and Dagger',
    complexity: 2,
    roleTags: ['Unpredictable', 'Riposte'],
    color: '#e11d48',
    maxHp: 16,
    startingPower: 1,
    plain: 'Hides secret Schemes and plays them later. Nobody knows which one comes next.',
    specialSummary:
      'She hides Schemes face down and plays them later. There are 11, and three of them are poison. Spaces 12, 8 and 2 of her health track play one too. At 1 health there is a Stop.',
    portraitUrl: profileImg('milady'),
    boardUrl: boardImg('milady'),
    healthTrackIcons: {
      12: 'unleash_scheme',
      8: 'unleash_scheme',
      2: 'unleash_scheme',
      1: 'stop',
    },
    cards: [
      {
        id: 'milady_dressed',
        fighterId: 'milady',
        name: 'Dressed to Kill',
        copies: 1,
        isStartingCard: true,
        imageUrl: cardImg('milady', 'dressed-to-kill'),
        tags: ['special'],
        description: 'Hides a Scheme.',
      },
      {
        id: 'milady_checkmate',
        fighterId: 'milady',
        name: 'Checkmate',
        copies: 2,
        imageUrl: cardImg('milady', 'checkmate'),
        tags: ['special'],
        description: 'Plays a hidden Scheme.',
      },
      {
        id: 'milady_friends_close',
        fighterId: 'milady',
        name: 'I Keep My Friends Close',
        copies: 1,
        imageUrl: cardImg('milady', 'i-keep-my-friends-close'),
        tags: ['heal'],
        description: 'Her partner heals as much as Milady has Power.',
      },
      {
        id: 'milady_licking_wounds',
        fighterId: 'milady',
        name: 'Licking My Wounds',
        copies: 2,
        imageUrl: cardImg('milady', 'licking-my-wounds'),
        tags: ['heal', 'special'],
        description: 'Heal 2. Then, if she is at 16 health: hides a Scheme.',
      },
      {
        id: 'milady_so_predictable',
        fighterId: 'milady',
        name: 'So Predictable',
        copies: 2,
        imageUrl: cardImg('milady', 'so-predictable'),
        tags: ['block', 'special'],
        description: 'Blocks all attacks of this turn. If it blocks one: plays a hidden Scheme.',
      },
      {
        id: 'milady_stronger',
        fighterId: 'milady',
        name: 'What Doesn’t Kill You Makes Me Stronger',
        copies: 1,
        imageUrl: cardImg('milady', 'what-doesnt-kill-you-makes-me-stronger'),
        tags: ['attack', 'power'],
        description: 'Attack. If somebody blocks it: 1 Power.',
      },
      {
        id: 'milady_stab_smile',
        fighterId: 'milady',
        name: 'With a Stab and a Smile',
        copies: 1,
        imageUrl: cardImg('milady', 'with-a-stab-and-a-smile'),
        tags: ['attack', 'special'],
        description: 'Attack. If somebody attacks her in this turn: plays a hidden Scheme.',
      },
    ],
  },

  mordred: {
    id: 'mordred',
    name: 'Mordred',
    nickname: 'The Black Knight',
    complexity: 2,
    roleTags: ['Power Build', 'Riposte'],
    color: '#6366f1',
    maxHp: 19,
    startingPower: 0,
    plain: 'Starts weak and grows. Whoever has 4 health or less has to fear him.',
    specialSummary:
      'He starts with 0 Power. From 8 Power on, his card Dark Power attacks as well. Execution takes everything from a fighter with 4 health or less.',
    portraitUrl: profileImg('mordred'),
    boardUrl: boardImg('mordred'),
    healthTrackIcons: {},
    cards: [
      {
        id: 'mordred_dark_power',
        fighterId: 'mordred',
        name: 'Dark Power',
        copies: 1,
        isStartingCard: true,
        imageUrl: cardImg('mordred', 'dark-power'),
        tags: ['power', 'attack'],
        description:
          'With 8 Power or more: attack. Always: 1 Power.',
      },
      {
        id: 'mordred_cloak',
        fighterId: 'mordred',
        name: 'Cloak of Shadow',
        copies: 3,
        imageUrl: cardImg('mordred', 'cloak-of-shadow'),
        tags: ['block', 'heal'],
        description: 'Blocks all attacks of this turn. If it blocks one: heal 3.',
      },
      {
        id: 'mordred_execution',
        fighterId: 'mordred',
        name: 'Execution',
        copies: 1,
        imageUrl: cardImg('mordred', 'execution'),
        tags: ['direct'],
        description:
          'At the end of the turn, if the other fighter has 4 health or less, it loses all of it.',
      },
      {
        id: 'mordred_hidden_dagger',
        fighterId: 'mordred',
        name: 'Hidden Dagger',
        copies: 3,
        imageUrl: cardImg('mordred', 'hidden-dagger'),
        tags: ['attack'],
        description: 'If nobody of the other team attacks in this turn: attack.',
      },
      {
        id: 'mordred_vicious_riposte',
        fighterId: 'mordred',
        name: 'Vicious Riposte',
        copies: 2,
        imageUrl: cardImg('mordred', 'vicious-riposte'),
        tags: ['block', 'attack'],
        description: 'Blocks all attacks of this turn. If it blocks one: attack.',
      },
    ],
  },

  shango: {
    id: 'shango',
    name: 'Shango',
    nickname: 'The Keeper of Fire and Thunder',
    complexity: 5,
    roleTags: ['Aggressive', 'Escalation'],
    color: '#f97316',
    maxHp: 15,
    startingPower: 0,
    plain: 'Sets the other team on fire. Whoever has five Aflame! tokens loses at once.',
    specialSummary:
      'His attacks count his Power plus the Aflame! tokens on the one he hits. Only one fighter of the other team can burn at a time: if he lights the second, the fire on the first goes out. Five tokens on one fighter win the match, even if somebody else is knocked out in the same turn.',
    portraitUrl: profileImg('shango'),
    boardUrl: boardImg('shango'),
    healthTrackIcons: {},
    cards: [
      {
        id: 'shango_aflame',
        fighterId: 'shango',
        name: 'Aflame!',
        copies: 1,
        isStartingCard: true,
        imageUrl: cardImg('shango', 'aflame!'),
        tags: ['special'],
        description: '1 Aflame! token on the other fighter.',
      },
      {
        id: 'shango_breath_fire',
        fighterId: 'shango',
        name: 'Breath of Fire',
        copies: 3,
        imageUrl: cardImg('shango', 'breath-of-fire'),
        tags: ['attack', 'special'],
        description:
          'Attack with 1 more for each Aflame! token on the other fighter. If nobody blocks it: 1 more token.',
      },
      {
        id: 'shango_cauterize',
        fighterId: 'shango',
        name: 'Cauterize',
        copies: 1,
        imageUrl: cardImg('shango', 'cauterize'),
        tags: ['heal'],
        description: 'His partner heals 3.',
      },
      {
        id: 'shango_lightning_strike',
        fighterId: 'shango',
        name: 'Lightning Strike',
        copies: 2,
        imageUrl: cardImg('shango', 'lightning-strike'),
        tags: ['attack'],
        description:
          'Attacks all other fighters, also his own partner, with 1 more for each Aflame! token on them.',
      },
      {
        id: 'shango_thunder_stone',
        fighterId: 'shango',
        name: 'Thunder Stone',
        copies: 1,
        imageUrl: cardImg('shango', 'thunder-stone'),
        tags: ['power'],
        description: 'Takes 1 Power from his partner.',
      },
      {
        id: 'shango_wall_flame',
        fighterId: 'shango',
        name: 'Wall of Flame',
        copies: 2,
        imageUrl: cardImg('shango', 'wall-of-flame'),
        tags: ['block', 'power'],
        description:
          'Blocks all attacks of this turn. If it blocks one: 1 Power each for him and his partner.',
      },
    ],
  },

  'the-fey-folk': {
    id: 'the-fey-folk',
    name: 'The Fey Folk',
    nickname: 'The People of the Forest',
    complexity: 4,
    roleTags: ['Support', 'Elusive'],
    color: '#22c55e',
    maxHp: 12, // 3 + 4 + 5 across 3 sub-sprites!
    startingPower: 0,
    plain: 'Three in one: when one falls, the next comes in, and the fallen ones make your cards stronger.',
    specialSummary:
      'The Pixie has 3 health, the Gnome 4 and the Elf 5. You choose who comes first and who comes next. The Pixie and the Gnome give your other fighter 1 Power, the Elf gives it to the Fey Folk. A hit never carries over to the next one. They are only out if all three are Spirits when All Legends Must Pass is turned over.',
    portraitUrl: profileImg('the-fey-folk'),
    boardUrl: boardImg('the-fey-folk'),
    healthTrackIcons: {},
    cards: [
      {
        id: 'fey_legends',
        fighterId: 'the-fey-folk',
        name: 'All Legends Must Pass',
        copies: 1,
        isStartingCard: true,
        imageUrl: cardImg('the-fey-folk', 'all-legends-must-pass'),
        tags: ['special'],
        description:
          'If all three of the Fey Folk are Spirits when this card is turned over, they are knocked out.',
      },
      {
        id: 'fey_entanglement',
        fighterId: 'the-fey-folk',
        name: 'Entanglement',
        copies: 2,
        imageUrl: cardImg('the-fey-folk', 'entanglement'),
        tags: ['cancel'],
        description: 'Cancels the other card: it does nothing.',
      },
      {
        id: 'fey_fairy_ring',
        fighterId: 'the-fey-folk',
        name: 'Fairy Ring',
        copies: 2,
        imageUrl: cardImg('the-fey-folk', 'fairy-ring'),
        tags: ['heal'],
        description: 'Their partner heals 2 for each Spirit.',
      },
      {
        id: 'fey_spirit_storm',
        fighterId: 'the-fey-folk',
        name: 'Spirit Storm',
        copies: 2,
        imageUrl: cardImg('the-fey-folk', 'spirit-storm'),
        tags: ['attack'],
        description: 'Attack with 1 more for each Spirit.',
      },
      {
        id: 'fey_leshi',
        fighterId: 'the-fey-folk',
        name: 'Summoning Leshi',
        copies: 1,
        imageUrl: cardImg('the-fey-folk', 'summoning-leshi'),
        tags: ['block', 'power'],
        description:
          'Blocks all attacks of this turn. If it blocks one, turn this card upside down. From the next time on: 1 Power each for the Fey Folk and their partner.',
        flippedDescription: 'Upside down: 1 Power each for the Fey Folk and their partner.',
      },
      {
        id: 'fey_redcap',
        fighterId: 'the-fey-folk',
        name: 'Summoning Redcap',
        copies: 1,
        imageUrl: cardImg('the-fey-folk', 'summoning-redcap'),
        tags: ['block', 'attack'],
        description:
          'Blocks all attacks of this turn. If it blocks one, turn this card upside down. From the next time on: the Fey Folk and their partner both attack.',
        flippedDescription: 'Upside down: the Fey Folk and their partner both attack.',
      },
      {
        id: 'fey_green_man',
        fighterId: 'the-fey-folk',
        name: 'Summoning The Green Man',
        copies: 1,
        imageUrl: cardImg('the-fey-folk', 'summoning-the-green-man'),
        tags: ['block', 'heal'],
        description:
          'Blocks all attacks of this turn. If it blocks one, turn this card upside down. From the next time on: the Fey Folk and their partner heal 3 each.',
        flippedDescription:
          'Upside down: the Fey Folk and their partner heal 3 each.',
      },
    ],
  },

  'the-golem': {
    id: 'the-golem',
    name: 'The Golem',
    nickname: 'The Colossal Protector',
    complexity: 1,
    roleTags: ['Protector', 'Tank'],
    color: '#d97706',
    maxHp: 25,
    startingPower: 1,
    plain: 'Has the most health, gets stronger when it is hurt, and protects its partner.',
    specialSummary:
      'Each time its health passes 20, 15 or 10, up or down, it gets 1 Power. While its partner has the Golem token, the next attack on the partner does nothing.',
    portraitUrl: profileImg('the-golem'),
    boardUrl: boardImg('the-golem'),
    healthTrackIcons: { 20: 'power_1', 15: 'power_1', 10: 'power_1' },
    cards: [
      {
        id: 'golem_protect',
        fighterId: 'the-golem',
        name: 'Protect the Innocent',
        copies: 2,
        isStartingCard: true,
        imageUrl: cardImg('the-golem', 'protect-the-innocent'),
        tags: ['special', 'attack', 'direct'],
        description:
          'Gives the Golem token to its partner and loses 3 health. If the partner has it already: attack.',
      },
      {
        id: 'golem_fist_clay',
        fighterId: 'the-golem',
        name: 'Fist of Clay',
        copies: 3,
        imageUrl: cardImg('the-golem', 'fist-of-clay'),
        tags: ['attack'],
        description: 'Attack.',
      },
      {
        id: 'golem_heal_wounded',
        fighterId: 'the-golem',
        name: 'Heal the Wounded',
        copies: 2,
        imageUrl: cardImg('the-golem', 'heal-the-wounded'),
        tags: ['heal'],
        description: 'Its partner heals 1.',
        instantBonus: {
          label: 'At once: the Golem heals 3.',
          healSelf: 3,
        },
      },
      {
        id: 'golem_reanimation',
        fighterId: 'the-golem',
        name: 'Reanimation',
        copies: 1,
        imageUrl: cardImg('the-golem', 'reanimation'),
        tags: ['special'],
        description:
          'Your next card in this round counts twice.',
      },
      {
        id: 'golem_self_sacrifice',
        fighterId: 'the-golem',
        name: 'Self Sacrifice',
        copies: 2,
        imageUrl: cardImg('the-golem', 'self-sacrifice'),
        tags: ['power'],
        description: 'Moves 1 Power to its partner.',
      },
    ],
  },

  'the-wild-bunch': {
    id: 'the-wild-bunch',
    name: 'The Wild Bunch',
    nickname: 'The Band of Outlaws',
    complexity: 5,
    roleTags: ['Precise Timing', 'Resilient'],
    color: '#eab308',
    maxHp: 5,
    startingPower: 1,
    partnerStartingPowerBonus: 1,
    plain: 'Only 5 health, but they never lose more than 1 at a time.',
    specialSummary:
      'Every space of their health track is a Stop: their health moves only one space at a time. They start with the Sheriff token, which changes what their cards do. Their partner starts with 1 Power more.',
    portraitUrl: profileImg('the-wild-bunch'),
    boardUrl: boardImg('the-wild-bunch'),
    healthTrackIcons: { 4: 'stop', 3: 'stop', 2: 'stop', 1: 'stop' },
    cards: [
      {
        id: 'wild_corrupted_lawman',
        fighterId: 'the-wild-bunch',
        name: 'Corrupted Lawman',
        copies: 1,
        isStartingCard: true,
        imageUrl: cardImg('the-wild-bunch', 'corrupted-lawman'),
        tags: ['attack', 'power', 'special'],
        description:
          'If they have the Sheriff token: give it to the other fighter and attack. If the other team has it: that fighter gets 1 Power, the Wild Bunch take the token back and get 1 Power.',
      },
      {
        id: 'wild_hideout',
        fighterId: 'the-wild-bunch',
        name: 'Back to the Hideout',
        copies: 1,
        imageUrl: cardImg('the-wild-bunch', 'back-to-the-hideout'),
        tags: ['heal'],
        description: 'The Wild Bunch and their partner heal 1 each.',
        instantBonus: {
          label: 'At once: the Wild Bunch heal 1.',
          healSelf: 1,
        },
      },
      {
        id: 'wild_bribe',
        fighterId: 'the-wild-bunch',
        name: 'Bribe',
        copies: 2,
        imageUrl: cardImg('the-wild-bunch', 'bribe'),
        tags: ['block', 'special'],
        description:
          'Blocks all attacks of this turn. If it blocks one: take the Sheriff token.',
      },
      {
        id: 'wild_keys_armory',
        fighterId: 'the-wild-bunch',
        name: 'Keys to the Armory',
        copies: 1,
        imageUrl: cardImg('the-wild-bunch', 'keys-to-the-armory'),
        tags: ['power', 'special'],
        description:
          'Whoever has the Sheriff token gets 2 Power. Then the token goes to the other fighter.',
      },
      {
        id: 'wild_outlaw_doc',
        fighterId: 'the-wild-bunch',
        name: 'Outlaw Doc',
        copies: 2,
        imageUrl: cardImg('the-wild-bunch', 'outlaw-doc'),
        tags: ['heal'],
        description: 'Their partner heals 3.',
        instantBonus: {
          label: 'At once: the Wild Bunch heal 1.',
          healSelf: 1,
        },
      },
      {
        id: 'wild_gatling',
        fighterId: 'the-wild-bunch',
        name: 'Sheriff’s Personal Gatling Gun',
        copies: 1,
        imageUrl: cardImg('the-wild-bunch', 'sheriffs-personal-gatling-gun'),
        tags: ['attack', 'direct'],
        description:
          'With the Sheriff token: attack both fighters of the other team. If nobody blocks it, they lose 1 health themselves.',
      },
      {
        id: 'wild_aint_talk',
        fighterId: 'the-wild-bunch',
        name: 'We Ain’t Here to Talk',
        copies: 2,
        imageUrl: cardImg('the-wild-bunch', 'we-aint-here-to-talk'),
        tags: ['attack'],
        description: 'Attacks the partner of the other fighter.',
      },
    ],
  },

  'wong-fei-hung': {
    id: 'wong-fei-hung',
    name: 'Wong Fei-Hung',
    nickname: 'The Old Master',
    complexity: 4,
    roleTags: ['Power Manipulation', 'Control'],
    color: '#0ea5e9',
    maxHp: 17,
    startingPower: 2,
    plain: 'Uses the other team’s own Power against them and can remove their cards for good.',
    specialSummary:
      'He puts a Concentration token on a fighter. The next time, he attacks that fighter with their own Power. Crippling Touch takes the other card out of the match for good.',
    portraitUrl: profileImg('wong-fei-hung'),
    boardUrl: boardImg('wong-fei-hung'),
    healthTrackIcons: {},
    cards: [
      {
        id: 'wong_harder_fall',
        fighterId: 'wong-fei-hung',
        name: 'The Harder They Fall',
        copies: 2,
        isStartingCard: true,
        imageUrl: cardImg('wong-fei-hung', 'the-harder-they-fall'),
        tags: ['attack', 'special'],
        description:
          'Puts a Concentration token on the other fighter. If it is there already: takes it back and attacks with that fighter’s own Power.',
      },
      {
        id: 'wong_chi_focus',
        fighterId: 'wong-fei-hung',
        name: 'Chi Focus',
        copies: 1,
        imageUrl: cardImg('wong-fei-hung', 'chi-focus'),
        tags: ['power', 'heal'],
        description: '1 Power. His partner heals 2.',
      },
      {
        id: 'wong_crippling_touch',
        fighterId: 'wong-fei-hung',
        name: 'Crippling Touch',
        copies: 2,
        imageUrl: cardImg('wong-fei-hung', 'crippling-touch'),
        tags: ['special'],
        description:
          'At the end of the turn, the other card and this one leave the match for good.',
      },
      {
        id: 'wong_ging_balance',
        fighterId: 'wong-fei-hung',
        name: 'Ging Balance',
        copies: 2,
        imageUrl: cardImg('wong-fei-hung', 'ging-balance'),
        tags: ['block', 'power'],
        description:
          'Blocks all attacks of this turn. If it blocks one: he gets as much Power as his partner has.',
      },
      {
        id: 'wong_ging_bridge',
        fighterId: 'wong-fei-hung',
        name: 'Ging Bridge',
        copies: 1,
        imageUrl: cardImg('wong-fei-hung', 'ging-bridge'),
        tags: ['power'],
        description: 'Moves 2 Power to his partner.',
      },
      {
        id: 'wong_tiger_fist',
        fighterId: 'wong-fei-hung',
        name: 'Tiger Fist',
        copies: 2,
        imageUrl: cardImg('wong-fei-hung', 'tiger-fist'),
        tags: ['attack', 'power'],
        description:
          'Attack. If nobody blocks it, he moves 1 Power to his partner.',
      },
    ],
  },
};

// Arthur's Legacy Fighters are merged in below (Object.assign).
export const FIGHTERS = BASE_FIGHTERS as Record<FighterId, FighterDef>;

export const FIGHTER_LIST: FighterDef[] = [
  FIGHTERS.joan,
  FIGHTERS['ching-shih'],
  FIGHTERS.bodvar,
  FIGHTERS['wong-fei-hung'],
  FIGHTERS['the-golem'],
  FIGHTERS.mordred,
  FIGHTERS.shango,
  FIGHTERS.milady,
  FIGHTERS.mephisto,
  FIGHTERS['maman-brijit'],
  FIGHTERS['the-wild-bunch'],
  FIGHTERS['the-fey-folk'],
];

// =====================================================================
// TAG TEAM: ARTHUR'S LEGACY (Le Scorpion Masqué, 2026) — 6 Fighters, 60 cards.
// Card text, counts, Health Tracks and Base Power read from the official
// English card faces and Fighter boards; rules from the Arthur's Legacy
// rulebook and Fighters' Guide.
// =====================================================================

const ALC = (
  fighterId: FighterId,
  id: string,
  name: string,
  slug: string,
  copies: number,
  tags: FightCardDef['tags'],
  description: string,
  isStartingCard = false
): FightCardDef => ({
  id,
  fighterId,
  name,
  copies,
  ...(isStartingCard ? { isStartingCard: true } : {}),
  imageUrl: cardImg(fighterId, slug),
  tags,
  description,
});

/** The Green Knight's Temporary Power printed beside his Health Track. */
export const GREEN_KNIGHT_TEMP_POWER: Record<number, number> = {
  12: 1,
  11: 1,
  10: 1,
  9: 2,
  8: 2,
  7: 2,
  6: 3,
  5: 3,
  4: 3,
  3: 4,
  2: 4,
  1: 8,
};

export const DRAGON_MAX_SCALES = 5;

export const ARTHURS_LEGACY_FIGHTERS: Record<
  'excalibur' | 'merlin' | 'morgan' | 'perceval' | 'the-dragon' | 'the-green-knight',
  FighterDef
> = {
  excalibur: {
    id: 'excalibur',
    name: 'Excalibur',
    nickname: 'The Sword of Destiny',
    complexity: 4,
    roleTags: ['Immortal', 'Support'],
    color: '#38bdf8',
    maxHp: 7,
    startingPower: 0,
    box: 'arthurs-legacy',
    plain: 'A sword that cannot be knocked out: it breaks and fights on, but then it also hurts its partner.',
    specialSummary:
      'At 0 health it breaks instead of being knocked out. From then on its health never changes, and every “When Broken” line on its cards counts too.',
    portraitUrl: profileImg('excalibur'),
    boardUrl: boardImg('excalibur'),
    boardBackUrl: `${IMG_BASE}/boards/excalibur_board-back.webp`,
    boardBackName: 'The Broken Blade',
    healthTrackIcons: {},
    cards: [
      ALC('excalibur', 'exc_sword_destiny', 'Sword of Destiny', 'sword-of-destiny', 1, ['power'],
        'Moves 1 Power to its partner. If it has none: 1 Power for Excalibur. When Broken: its partner also loses 3 health.', true),
      ALC('excalibur', 'exc_enchanted_scabbard', 'Enchanted Scabbard', 'enchanted-scabbard', 1, ['block'],
        'Sends all attacks of this turn back to the attacker. When Broken: its partner also loses 2 health.'),
      ALC('excalibur', 'exc_pendragons_wrath', 'Pendragon’s Wrath', 'pendragons-wrath', 2, ['attack'],
        'Its partner attacks. When Broken: its partner also loses 2 health.'),
      ALC('excalibur', 'exc_steel_on_steel', 'Steel on Steel', 'steel-on-steel', 2, ['block', 'power'],
        'Blocks all attacks of this turn. If it blocks one: 1 Power. When Broken: its partner also loses 2 health.'),
      ALC('excalibur', 'exc_unleashed', 'Unleashed!', 'unleashed', 1, ['direct', 'attack'],
        'Its partner loses 2 health. When Broken: its partner also attacks, and nobody can block that.'),
      ALC('excalibur', 'exc_unstable_aura', 'Unstable Aura', 'unstable-aura', 2, ['heal'],
        'Its partner heals 3. When Broken: attacks on Excalibur or its partner hit the partner.'),
      ALC('excalibur', 'exc_what_should_not', '“What Should Not Have Been Broken…”', 'what-should-not-have-been-broken', 1, ['heal', 'direct'],
        'Heal 1. When Broken: all other fighters lose 2 health.'),
    ],
  },

  merlin: {
    id: 'merlin',
    name: 'Merlin',
    nickname: 'The Child of the Ancients',
    complexity: 5,
    roleTags: ['Skill Tree', 'Action Build'],
    color: '#a3e635',
    maxHp: 14,
    startingPower: 2,
    box: 'arthurs-legacy',
    plain: 'Learns spells on a tree and uses all of them at once.',
    specialSummary:
      'His marker walks along a tree, and you choose the branch. “Activate the Trees” does everything his markers stand on. At the end of a branch he gets 1 Power and the next marker starts, four in all. At 7 health there is a Stop.',
    portraitUrl: profileImg('merlin'),
    boardUrl: boardImg('merlin'),
    boardBackUrl: `${IMG_BASE}/boards/merlin_tree.webp`,
    boardBackName: 'Tree Board',
    healthTrackIcons: { 7: 'stop' },
    cards: [
      ALC('merlin', 'merlin_master', 'Master of Order and Chaos', 'master-of-order-and-chaos', 1, ['special'],
        'Activates the Trees: does everything his markers stand on. Then his marker moves one step.', true),
      ALC('merlin', 'merlin_dark_ritual', 'Dark Ritual', 'dark-ritual', 2, ['power', 'direct'],
        'He loses 1 health and gets 1 Power.'),
      ALC('merlin', 'merlin_student', 'Student of the Ancient Knowledge', 'student-of-the-ancient-knowledge', 3, ['special'],
        'He loses 1 Power. If he could: his marker moves one step.'),
      ALC('merlin', 'merlin_standing_stones', 'The Standing Stones', 'the-standing-stones', 2, ['special'],
        'His partner loses 1 Power. If that worked: activates the Trees.'),
      ALC('merlin', 'merlin_word_tongue', 'Word in the Forgotten Tongue', 'word-in-the-forgotten-tongue', 2, ['special'],
        'He loses 1 Power. If he could: activates the Trees.'),
    ],
  },

  morgan: {
    id: 'morgan',
    name: 'Morgan',
    nickname: 'The Enchantress',
    complexity: 3,
    roleTags: ['Foresight', 'Control'],
    color: '#a855f7',
    maxHp: 15,
    startingPower: 1,
    box: 'arthurs-legacy',
    plain: 'Sees which card the other team adds before you draw your own.',
    specialSummary:
      'Whenever new cards are added, the other player picks first and shows you the card. Only then do you draw your three.',
    portraitUrl: profileImg('morgan'),
    boardUrl: boardImg('morgan'),
    healthTrackIcons: {},
    cards: [
      ALC('morgan', 'morgan_eyes_see_all', 'My Eyes See All', 'my-eyes-see-all', 1, ['power'],
        'If the other card is a starting card (with a star): 1 Power.', true),
      ALC('morgan', 'morgan_channel_power', 'Channel Power', 'channel-power', 2, ['block', 'power'],
        'Blocks all attacks of this turn. If it blocks one: her partner gets 1 Power.'),
      ALC('morgan', 'morgan_crowsclaw', 'Crowsclaw Charm', 'crowsclaw-charm', 1, ['block', 'heal'],
        'Blocks all attacks of this turn. If it blocks one: her partner heals 2.'),
      ALC('morgan', 'morgan_deadly_diversion', 'Deadly Diversion', 'deadly-diversion', 1, ['attack', 'cancel'],
        'Attack. If nobody blocks it, the other card is canceled.'),
      ALC('morgan', 'morgan_magical_mirror', 'Magical Mirror', 'magical-mirror', 2, ['power', 'attack'],
        'If the other team gets Power in this turn: she gets just as much and attacks with it.'),
      ALC('morgan', 'morgan_spiral_life', 'Spiral of Life', 'spiral-of-life', 2, ['heal'],
        'If the other team heals in this turn, she and her partner get that health instead.'),
      ALC('morgan', 'morgan_enchantress', 'The Enchantress', 'the-enchantress', 1, ['block', 'special'],
        'Blocks all attacks of this turn. If it blocks one, the two fighters of the other team attack each other. If not, she loses 3 health.'),
    ],
  },

  perceval: {
    id: 'perceval',
    name: 'Perceval',
    nickname: 'The Grail Knight',
    complexity: 2,
    roleTags: ['Card Count', 'Aggressive'],
    color: '#f59e0b',
    maxHp: 15,
    startingPower: 0,
    box: 'arthurs-legacy',
    plain: 'Hits harder the more of his cards you have played in this round.',
    specialSummary:
      'His attacks count his Power plus the Perceval cards played in this round, this one included. Quest for the Holy Grail counts as two.',
    portraitUrl: profileImg('perceval'),
    boardUrl: boardImg('perceval'),
    healthTrackIcons: {},
    cards: [
      ALC('perceval', 'perceval_questing_knight', 'The Questing Knight', 'the-questing-knight', 1, ['attack', 'block'],
        'Attack, and block all attacks of this turn.', true),
      ALC('perceval', 'perceval_chivalry', 'Act of Chivalry', 'act-of-chivalry', 2, ['block', 'heal'],
        'Blocks all attacks of this turn. If it blocks one: he and his partner heal 1 each for every Perceval card played in this round.'),
      ALC('perceval', 'perceval_coup_de_grace', 'Coup de Grâce', 'coup-de-grace', 2, ['attack'],
        'If your last 2 cards were his partner’s: attacks the fighter of the other team with the least health.'),
      ALC('perceval', 'perceval_holy_grail', 'Quest for the Holy Grail', 'quest-for-the-holy-grail', 1, ['special'],
        'Counts as 2 Perceval cards.'),
      ALC('perceval', 'perceval_bleeding_lance', 'The Bleeding Lance', 'the-bleeding-lance', 1, ['attack'],
        'Attack.'),
      ALC('perceval', 'perceval_quest_begins', 'The Quest Begins', 'the-quest-begins', 2, ['attack', 'heal'],
        'First Perceval card of the round: attack. Otherwise: heal 2.'),
      ALC('perceval', 'perceval_vision_grail', 'Vision of the Grail', 'vision-of-the-grail', 1, ['power'],
        'All four fighters get 1 Power.'),
    ],
  },

  'the-dragon': {
    id: 'the-dragon',
    name: 'The Dragon',
    nickname: 'The Fiery Beast',
    complexity: 1,
    roleTags: ['Tank', 'Power Surge'],
    color: '#ef4444',
    maxHp: 20,
    startingPower: 2,
    box: 'arthurs-legacy',
    plain: 'Grows scales that soften attacks, or burns them all in one big attack.',
    specialSummary:
      'It can have 5 scales. Each scale takes 1 health of an attack for the Dragon and is gone then. Scales do not help against direct damage.',
    portraitUrl: profileImg('the-dragon'),
    boardUrl: boardImg('the-dragon'),
    healthTrackIcons: {},
    cards: [
      ALC('the-dragon', 'dragon_hide_iron', 'Hide of Iron', 'hide-of-iron', 1, ['special'],
        '1 scale.', true),
      ALC('the-dragon', 'dragon_dragonfire', 'Dragonfire', 'dragonfire', 2, ['attack'],
        'Attack with 1 more for each scale. Then all scales are gone.'),
      ALC('the-dragon', 'dragon_heart_mountain', 'In the Heart of the Mountain', 'in-the-heart-of-the-mountain', 2, ['block', 'special'],
        'Blocks all attacks of this turn. If it blocks one: 1 scale.'),
      ALC('the-dragon', 'dragon_soul_wyrm', 'Soul of the Wyrm', 'soul-of-the-wyrm', 2, ['power'],
        'Without scales: 1 Power. With scales: its partner gets 1 Power.'),
      ALC('the-dragon', 'dragon_tail_slash', 'Tail Slash', 'tail-slash', 2, ['attack', 'special'],
        'Attack. If nobody blocks it: 1 scale.'),
      ALC('the-dragon', 'dragon_under_wing', 'Under my Wing', 'under-my-wing', 1, ['heal'],
        'Its partner heals as much as the Dragon had scales at the start of the turn.'),
    ],
  },

  'the-green-knight': {
    id: 'the-green-knight',
    name: 'The Green Knight',
    nickname: 'The Champion’s Bane',
    complexity: 3,
    roleTags: ['Risk/Reward', 'Regeneration'],
    color: '#22c55e',
    maxHp: 14,
    startingPower: 1,
    box: 'arthurs-legacy',
    plain: 'The less health he has, the harder he hits.',
    specialSummary:
      'The lower his health, the more Power his attacks get: 1 more from 12 health down, 8 more at 1 health. The Greenwood Mask marks the most health he can have, and it only moves down. At 1 health there is a Stop.',
    portraitUrl: profileImg('the-green-knight'),
    boardUrl: boardImg('the-green-knight'),
    healthTrackIcons: { 1: 'stop' },
    tempPowerTrack: GREEN_KNIGHT_TEMP_POWER,
    cards: [
      ALC('the-green-knight', 'gk_greenwood_sap', 'The Greenwood Sap', 'the-greenwood-sap', 1, ['heal', 'special'],
        'He loses no health in this turn. The Mask moves down one space, then he heals up to it.', true),
      ALC('the-green-knight', 'gk_blow_for_blow', 'A Blow For a Blow', 'a-blow-for-a-blow', 2, ['attack'],
        'If the other fighter attacks: he takes the hit first, then attacks with the Power of his new health.'),
      ALC('the-green-knight', 'gk_donning_mask', 'Donning the Greenwood Mask', 'donning-the-greenwood-mask', 2, ['power'],
        'The Mask moves down one space. He and his partner get 1 Power each.'),
      ALC('the-green-knight', 'gk_green_chapel', 'The Green Chapel', 'the-green-chapel', 2, ['heal'],
        'If nobody of the other team attacks in this turn: his partner heals 4.'),
      ALC('the-green-knight', 'gk_might_greenwood', 'The Might of the Greenwood', 'the-might-of-the-greenwood', 1, ['attack'],
        'Attack. If nobody blocks it, the Mask moves down one space.'),
      ALC('the-green-knight', 'gk_mighty_battleaxe', 'The Mighty Battleaxe', 'the-mighty-battleaxe', 2, ['attack', 'direct'],
        'He loses 2 health first, then attacks with the Power of his new health.'),
    ],
  },
};

Object.assign(FIGHTERS, ARTHURS_LEGACY_FIGHTERS);

export const ARTHURS_LEGACY_FIGHTER_LIST: FighterDef[] = [
  FIGHTERS.excalibur,
  FIGHTERS['the-green-knight'],
  FIGHTERS.perceval,
  FIGHTERS['the-dragon'],
  FIGHTERS.morgan,
  FIGHTERS.merlin,
];

export function isArthursLegacyFighter(id: FighterId): boolean {
  return FIGHTERS[id]?.box === 'arthurs-legacy';
}

/** Setup roster: the base 12, plus the 6 Arthur's Legacy Fighters when opted in. */
export function getRosterList(arthursLegacy: boolean): FighterDef[] {
  return arthursLegacy ? [...FIGHTER_LIST, ...ARTHURS_LEGACY_FIGHTER_LIST] : FIGHTER_LIST;
}

export const ALL_FIGHT_CARDS: Record<string, FightCardDef> = {};
for (const fighter of [...FIGHTER_LIST, ...ARTHURS_LEGACY_FIGHTER_LIST]) {
  for (const card of fighter.cards) {
    ALL_FIGHT_CARDS[card.id] = card;
  }
}
