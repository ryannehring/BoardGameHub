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

export const SCHEME_LABELS: Record<SchemeKind, string> = {
  attack_both: 'Attack both Opponents',
  partner_power_unleash: 'Partner +1 Power & Unleash another Scheme',
  partner_heal_6: 'Partner Heals 6 HP',
  self_power_2: 'Milady +2 Power',
  partner_power_2: 'Partner +2 Power',
  poison_halve: 'Poison! Halve Opponent’s HP (rounded down; cannot KO)',
  direct_4: 'ALL 4 Fighters take 1 Direct Damage',
  both_power_1: 'Milady & Partner each gain +1 Power',
  attack_unleash: 'Attack & Unleash another Scheme',
};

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
    bio: 'Fuelled by fury, Bödvar transforms into the Berserker Bear at 8 Rage (+3 Power, ignores HP changes that turn, Bear starts with HP = Power up to 15)!',
    specialSummary:
      'HP 6: +1 Power. Rage Track (0–8): At 8 Rage, +3 Power & transform into Berserker Bear (max 15 HP; starts at HP = Power, ignores HP changes that turn)!',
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
        description: 'If Bödvar: Gain 1 Rage. If Bear: Attack.',
      },
      {
        id: 'bodvar_berserk',
        fighterId: 'bodvar',
        name: 'Berserk!',
        copies: 2,
        imageUrl: cardImg('bodvar', 'berserk!'),
        tags: ['attack'],
        description: 'If Bödvar: Attack. If Bear: Attack both Opponents.',
      },
      {
        id: 'bodvar_blood_ties',
        fighterId: 'bodvar',
        name: 'Blood Ties',
        copies: 2,
        imageUrl: cardImg('bodvar', 'blood-ties'),
        tags: ['heal', 'attack'],
        description: 'If Bödvar: Your Partner Heals 2 HP. If Bear: Attack.',
      },
      {
        id: 'bodvar_rune_strength',
        fighterId: 'bodvar',
        name: 'Rune of Strength',
        copies: 2,
        imageUrl: cardImg('bodvar', 'rune-of-strength'),
        tags: ['block', 'power'],
        description: 'Block your Opponents’ Attacks. Success: Gain 1 Power.',
      },
      {
        id: 'bodvar_rune_transformation',
        fighterId: 'bodvar',
        name: 'Rune of Transformation',
        copies: 2,
        imageUrl: cardImg('bodvar', 'rune-of-transformation'),
        tags: ['block', 'special'],
        description: 'Block your Opponents’ Attacks. Success: Gain 1 Rage.',
      },
      {
        id: 'bodvar_spirit_trance',
        fighterId: 'bodvar',
        name: 'Spirit Trance',
        copies: 1,
        imageUrl: cardImg('bodvar', 'spirit-trance'),
        tags: ['power'],
        description:
          'Gain 2 Power. If you are Attacked, you take 2 additional Direct Damage.',
      },
    ],
  },

  'ching-shih': {
    id: 'ching-shih',
    name: 'Ching Shih',
    nickname: 'The Pirate Queen',
    complexity: 2,
    roleTags: ['Escalation', 'Versatile'],
    color: '#10b981',
    maxHp: 14,
    startingPower: 2,
    bio: 'Commands the Red Flag Fleet! Build Ships (0–20) to unlock fleet synergies—at 20 Ships, Terror of the Seas drops both Opponents to 1 HP!',
    specialSummary:
      'Ship Track (0–20): Different bonuses at 0–7 Ships, 8–15 Ships, and devastating 20-Ship broadside!',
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
          '0–7 Ships: Attack. 8–15 Ships: Heal 2 HP. 20 Ships: Direct Damage to both Opponents equal to remaining HP minus 1 (ignore other HP changes) & reset to 0 Ships. THEN Gain 1 Ship.',
      },
      {
        id: 'ching_gunpowder_wine',
        fighterId: 'ching-shih',
        name: 'Gunpowder Wine',
        copies: 1,
        imageUrl: cardImg('ching-shih', 'gunpowder-wine'),
        tags: ['heal'],
        description:
          'Heal 3 HP. If you have 8 to 15 Ships, your Partner also Heals 3 HP.',
      },
      {
        id: 'ching_join_fleet',
        fighterId: 'ching-shih',
        name: 'Join the Fleet!',
        copies: 1,
        imageUrl: cardImg('ching-shih', 'join-the-fleet!'),
        tags: ['special'],
        description: 'Gain 2 Ships.',
      },
      {
        id: 'ching_outmaneuvered',
        fighterId: 'ching-shih',
        name: 'Outmaneuvered',
        copies: 2,
        imageUrl: cardImg('ching-shih', 'outmaneuvered'),
        tags: ['attack', 'special'],
        description: 'Attack. Gain 1 Ship.',
      },
      {
        id: 'ching_raiding_party',
        fighterId: 'ching-shih',
        name: 'Raiding Party',
        copies: 1,
        imageUrl: cardImg('ching-shih', 'raiding-party'),
        tags: ['power'],
        description: 'If you have 0 to 7 Ships, your Partner gains 1 Power.',
      },
      {
        id: 'ching_revenge',
        fighterId: 'ching-shih',
        name: 'Revenge of the Red Flag Fleet',
        copies: 1,
        imageUrl: cardImg('ching-shih', 'revenge-of-the-red-flag-fleet'),
        tags: ['attack'],
        description:
          'Attack. If you have 8 to 15 Ships, your Partner Attacks too.',
      },
      {
        id: 'ching_secret_harbor',
        fighterId: 'ching-shih',
        name: 'Secret Harbor',
        copies: 2,
        imageUrl: cardImg('ching-shih', 'secret-harbor'),
        tags: ['block', 'special'],
        description: 'Block your Opponents’ Attacks. Success: Gain 3 Ships.',
      },
      {
        id: 'ching_spirited_defense',
        fighterId: 'ching-shih',
        name: 'Spirited Defense',
        copies: 1,
        imageUrl: cardImg('ching-shih', 'spirited-defense'),
        tags: ['block', 'power'],
        description: 'Block your Opponents’ Attacks. Success: Gain 1 Power.',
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
    bio: 'Noble Paladin who advances her Divine Voice cycle to steadily empower both herself and her Partner with balanced Blocks, Heals, and Attacks.',
    specialSummary:
      'Divine Voice Loop (4 steps): Step 1 -> Joan +1 Power; Step 2 -> Halo; Step 3 -> Partner +1 Power; Step 4 -> Halo.',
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
        description: 'Gain 1 Divine Voice.',
      },
      {
        id: 'joan_divine_vision',
        fighterId: 'joan',
        name: 'Divine Vision',
        copies: 2,
        imageUrl: cardImg('joan', 'divine-vision'),
        tags: ['heal'],
        description: 'You and your Partner Heal 2 HP.',
      },
      {
        id: 'joan_hand_righteous',
        fighterId: 'joan',
        name: 'Hand of the Righteous',
        copies: 2,
        imageUrl: cardImg('joan', 'hand-of-the-righteous'),
        tags: ['attack', 'special'],
        description: 'Attack. Gain 1 Divine Voice.',
      },
      {
        id: 'joan_holy_shield',
        fighterId: 'joan',
        name: 'Holy Shield',
        copies: 3,
        imageUrl: cardImg('joan', 'holy-shield'),
        tags: ['block', 'special'],
        description: 'Block your Opponents’ Attacks. Success: Gain 1 Divine Voice.',
      },
      {
        id: 'joan_sword_michael',
        fighterId: 'joan',
        name: 'Sword of St Michael',
        copies: 2,
        imageUrl: cardImg('joan', 'sword-of-st-michael'),
        tags: ['attack', 'heal'],
        description:
          'Attack. Success (not Blocked): Heal as many HP as you have Power.',
      },
    ],
  },

  'maman-brijit': {
    id: 'maman-brijit',
    name: 'Maman Brijit',
    nickname: 'The Immortal Sorceress',
    complexity: 3,
    roleTags: ['Control', 'Immortal'],
    color: '#c026d3',
    maxHp: 16,
    startingPower: 2,
    bio: 'Vodou sorceress who cancels cards, steals enemy heals, redirects attacks onto the enemy Partner, and resurrects stronger if overkilled past both KO spaces!',
    specialSummary:
      'Immortal Track: Landing on KO (0 or -1) KOs her—but overkilling past both KO spaces (-2 or lower) resurrects her to 16 HP with +1 Power!',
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
        description: 'Take 1 Direct Damage. Attack.',
      },
      {
        id: 'brijit_eternal_youth',
        fighterId: 'maman-brijit',
        name: 'Eternal Youth',
        copies: 1,
        imageUrl: cardImg('maman-brijit', 'eternal-youth'),
        tags: ['heal', 'power', 'cancel'],
        description:
          'If one of your Opponents (or both) Heals, it is cancelled, and Maman Brijit Heals herself for that total amount and gains 2 Power.',
      },
      {
        id: 'brijit_sacrifice',
        fighterId: 'maman-brijit',
        name: 'Sacrifice of Love',
        copies: 1,
        imageUrl: cardImg('maman-brijit', 'sacrifice-of-love'),
        tags: ['heal', 'direct'],
        description: 'Your Partner takes 1 Direct Damage, heal 4 HP.',
      },
      {
        id: 'brijit_soul_embrace',
        fighterId: 'maman-brijit',
        name: 'Soul Embrace',
        copies: 2,
        imageUrl: cardImg('maman-brijit', 'soul-embrace'),
        tags: ['power', 'direct'],
        description: 'Your Partner takes 1 Direct Damage, gain 1 Power.',
      },
      {
        id: 'brijit_black_rooster',
        fighterId: 'maman-brijit',
        name: 'The Black Rooster',
        copies: 2,
        imageUrl: cardImg('maman-brijit', 'the-black-rooster'),
        tags: ['cancel'],
        description: 'Cancel your Opponent’s card.',
      },
      {
        id: 'brijit_you_are_mine',
        fighterId: 'maman-brijit',
        name: 'You Are Mine',
        copies: 2,
        imageUrl: cardImg('maman-brijit', 'you-are-mine'),
        tags: ['block', 'special'],
        description:
          'Block your Opponents’ Attacks. Success: All Attacks against you and/or your Partner target your Opponent’s Partner instead.',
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
    bio: 'Controls the double-sided Serpent Token (White = Power/Heal, Black = Attack) and can even reverse a loss into an instant win with Drag You to Hell!',
    specialSummary:
      'Serpent Token starts on a random side (White or Black). HP 8 flips the Serpent Token. Drag You to Hell turns defeat into instant victory!',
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
          'If Black Serpent: Attack. If White Serpent: +1 Power. THEN flip Serpent Token.',
      },
      {
        id: 'mephisto_drag_hell',
        fighterId: 'mephisto',
        name: 'Drag You to Hell',
        copies: 1,
        imageUrl: cardImg('mephisto', 'drag-you-to-hell'),
        tags: ['special'],
        description:
          'If your Team was to lose this Turn, for any reason, you instantly win the Fight.',
      },
      {
        id: 'mephisto_fury_damned',
        fighterId: 'mephisto',
        name: 'Fury of the Damned',
        copies: 1,
        imageUrl: cardImg('mephisto', 'fury-of-the-damned'),
        tags: ['direct'],
        description:
          'If your Opponent plays their Starting card: Deal 4 Direct Damage to them.',
      },
      {
        id: 'mephisto_serpent_pit',
        fighterId: 'mephisto',
        name: 'Serpent of the Pit',
        copies: 2,
        imageUrl: cardImg('mephisto', 'serpent-of-the-pit'),
        tags: ['attack', 'direct'],
        description:
          'If Black Serpent: Attack. If White Serpent: Take 1 Direct Damage. Do not flip Serpent Token.',
      },
      {
        id: 'mephisto_serpent_void',
        fighterId: 'mephisto',
        name: 'Serpent of the Void',
        copies: 2,
        imageUrl: cardImg('mephisto', 'serpent-of-the-void'),
        tags: ['heal'],
        description:
          'If White Serpent: Heal 3 HP. If Black Serpent: Heal 1 HP. Do not flip Serpent Token.',
      },
      {
        id: 'mephisto_soul_siphon',
        fighterId: 'mephisto',
        name: 'Soul Siphon',
        copies: 1,
        imageUrl: cardImg('mephisto', 'soul-siphon'),
        tags: ['block', 'heal'],
        description:
          'Block your Opponents’ Attacks. Success: Heal as many HP as your Attacking Opponents have Power.',
      },
    ],
  },

  milady: {
    id: 'milady',
    name: 'Milady',
    nickname: 'The Cloak and Dagger',
    complexity: 3,
    roleTags: ['Unpredictable', 'Riposte'],
    color: '#e11d48',
    maxHp: 16,
    startingPower: 1,
    bio: 'Plants secret Scheme tokens from her 11-token pool and unleashes devastating traps, Poison (halves enemy HP!), Power bursts, and chain Schemes!',
    specialSummary:
      '11 Scheme Tokens! HP 12, 8, 2 Unleash a Scheme. HP 1 is a STOP space.',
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
        description: 'Plant a Scheme.',
      },
      {
        id: 'milady_checkmate',
        fighterId: 'milady',
        name: 'Checkmate',
        copies: 2,
        imageUrl: cardImg('milady', 'checkmate'),
        tags: ['special'],
        description: 'Unleash a Scheme.',
      },
      {
        id: 'milady_friends_close',
        fighterId: 'milady',
        name: 'I Keep My Friends Close',
        copies: 1,
        imageUrl: cardImg('milady', 'i-keep-my-friends-close'),
        tags: ['heal'],
        description: 'Your Partner Heals as many HP as you have Power.',
      },
      {
        id: 'milady_licking_wounds',
        fighterId: 'milady',
        name: 'Licking My Wounds',
        copies: 2,
        imageUrl: cardImg('milady', 'licking-my-wounds'),
        tags: ['heal', 'special'],
        description: 'Heal 2 HP. THEN if you have 16 HP: Plant a Scheme.',
      },
      {
        id: 'milady_so_predictable',
        fighterId: 'milady',
        name: 'So Predictable',
        copies: 2,
        imageUrl: cardImg('milady', 'so-predictable'),
        tags: ['block', 'special'],
        description: 'Block your Opponents’ Attacks. Success: Unleash a Scheme.',
      },
      {
        id: 'milady_stronger',
        fighterId: 'milady',
        name: 'What Doesnt Kill You Makes Me Stronger',
        copies: 1,
        imageUrl: cardImg('milady', 'what-doesnt-kill-you-makes-me-stronger'),
        tags: ['attack', 'power'],
        description: 'Attack. If the Attack is Blocked: Gain 1 Power.',
      },
      {
        id: 'milady_stab_smile',
        fighterId: 'milady',
        name: 'With a Stab and a Smile',
        copies: 1,
        imageUrl: cardImg('milady', 'with-a-stab-and-a-smile'),
        tags: ['attack', 'special'],
        description: 'Attack. If you are Attacked, Unleash a Scheme.',
      },
    ],
  },

  mordred: {
    id: 'mordred',
    name: 'Mordred',
    nickname: 'The Black Knight',
    complexity: 1,
    roleTags: ['Power Build', 'Riposte'],
    color: '#6366f1',
    maxHp: 19,
    startingPower: 0,
    bio: 'Starts at 0 Power with a massive 19 HP pool—builds unstoppable Dark Power, punishes passive turns with Hidden Dagger, and finishes wounded foes with Execution!',
    specialSummary:
      '19 HP juggernaut. Dark Power grows every round; Execution instantly KOs any Opponent at <= 4 HP!',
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
          'If you have at least 8 Power when you play this card, Attack. Gain 1 Power.',
      },
      {
        id: 'mordred_cloak',
        fighterId: 'mordred',
        name: 'Cloak of Shadow',
        copies: 3,
        imageUrl: cardImg('mordred', 'cloak-of-shadow'),
        tags: ['block', 'heal'],
        description: 'Block your Opponents’ Attacks. Success: Heal 3 HP.',
      },
      {
        id: 'mordred_execution',
        fighterId: 'mordred',
        name: 'Execution',
        copies: 1,
        imageUrl: cardImg('mordred', 'execution'),
        tags: ['direct'],
        description:
          'After your Opponent’s card is resolved, if that Fighter has 4 HP or fewer, do as much Direct Damage as they have HP remaining.',
      },
      {
        id: 'mordred_hidden_dagger',
        fighterId: 'mordred',
        name: 'Hidden Dagger',
        copies: 3,
        imageUrl: cardImg('mordred', 'hidden-dagger'),
        tags: ['attack'],
        description: 'If neither of your Opponents Attack: Attack.',
      },
      {
        id: 'mordred_vicious_riposte',
        fighterId: 'mordred',
        name: 'Vicious Riposte',
        copies: 2,
        imageUrl: cardImg('mordred', 'vicious-riposte'),
        tags: ['block', 'attack'],
        description: 'Block your Opponents’ Attacks. Success: Attack.',
      },
    ],
  },

  shango: {
    id: 'shango',
    name: 'Shango',
    nickname: 'The Keeper of Fire and Thunder',
    complexity: 2,
    roleTags: ['Aggressive', 'Escalation'],
    color: '#f97316',
    maxHp: 15,
    startingPower: 0,
    bio: 'Stacks Aflame! tokens onto Opponents to fuel Flamepower Attacks—and if an Opponent ever reaches 5 Aflame! tokens, they are incinerated instantly!',
    specialSummary:
      '5 Aflame! tokens (only 1 Opponent on fire at a time — lighting the other returns Partner’s tokens!). Flamepower = Power + Aflame! on target. 5 Aflame! = Instant KO!',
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
        description: 'Place 1 Aflame! token on your Opponent.',
      },
      {
        id: 'shango_breath_fire',
        fighterId: 'shango',
        name: 'Breath of Fire',
        copies: 3,
        imageUrl: cardImg('shango', 'breath-of-fire'),
        tags: ['attack', 'special'],
        description:
          'Attack using Flamepower (Power + Aflame! on target). Success (not Blocked): Place 1 Aflame! token.',
      },
      {
        id: 'shango_cauterize',
        fighterId: 'shango',
        name: 'Cauterize',
        copies: 1,
        imageUrl: cardImg('shango', 'cauterize'),
        tags: ['heal'],
        description: 'Your Partner Heals 3 HP.',
      },
      {
        id: 'shango_lightning_strike',
        fighterId: 'shango',
        name: 'Lightning Strike',
        copies: 2,
        imageUrl: cardImg('shango', 'lightning-strike'),
        tags: ['attack'],
        description:
          'Attack ALL other Fighters (both Opponents AND your Partner!) using Flamepower.',
      },
      {
        id: 'shango_thunder_stone',
        fighterId: 'shango',
        name: 'Thunder Stone',
        copies: 1,
        imageUrl: cardImg('shango', 'thunder-stone'),
        tags: ['power'],
        description: 'Your Partner Transfers 1 Power to you.',
      },
      {
        id: 'shango_wall_flame',
        fighterId: 'shango',
        name: 'Wall of Flame',
        copies: 2,
        imageUrl: cardImg('shango', 'wall-of-flame'),
        tags: ['block', 'power'],
        description:
          'Block your Opponents’ Attacks. Success: You and your Partner gain 1 Power.',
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
    bio: 'Three forest sprites (3, 4, and 5 HP) who become Spirits when felled, powering up Fairy Ring & Spirit Storm—and their 3 Summonings flip permanently once triggered!',
    specialSummary:
      '3 Sprites (3/4/5 HP; excess dmg doesn’t spill!). Sprites 1 & 2 grant Partner +1 Power at full HP; Sprite 3 grants Fey Folk +1 Power. KO only if 4 Spirits at start of All Legends Must Pass!',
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
          'If all the Fey Folk are SPIRITS (4 Spirits) at the start of this turn, they are KO.',
      },
      {
        id: 'fey_entanglement',
        fighterId: 'the-fey-folk',
        name: 'Entanglement',
        copies: 2,
        imageUrl: cardImg('the-fey-folk', 'entanglement'),
        tags: ['cancel'],
        description: 'Cancel your Opponent’s card.',
      },
      {
        id: 'fey_fairy_ring',
        fighterId: 'the-fey-folk',
        name: 'Fairy Ring',
        copies: 2,
        imageUrl: cardImg('the-fey-folk', 'fairy-ring'),
        tags: ['heal'],
        description: 'Your Partner Heals 2 HP per Spirit.',
      },
      {
        id: 'fey_spirit_storm',
        fighterId: 'the-fey-folk',
        name: 'Spirit Storm',
        copies: 2,
        imageUrl: cardImg('the-fey-folk', 'spirit-storm'),
        tags: ['attack'],
        description: 'Attack. Your Attack’s Power is increased by 1 per Spirit.',
      },
      {
        id: 'fey_leshi',
        fighterId: 'the-fey-folk',
        name: 'Summoning Leshi',
        copies: 1,
        imageUrl: cardImg('the-fey-folk', 'summoning-leshi'),
        tags: ['block', 'power'],
        description:
          'Block your Opponents’ Attacks. Success: Turn this card upside down for the rest of the Fight.',
        flippedDescription: 'FLIPPED (Leshi): You and your Partner gain 1 Power.',
      },
      {
        id: 'fey_redcap',
        fighterId: 'the-fey-folk',
        name: 'Summoning Redcap',
        copies: 1,
        imageUrl: cardImg('the-fey-folk', 'summoning-redcap'),
        tags: ['block', 'attack'],
        description:
          'Block your Opponents’ Attacks. Success: Turn this card upside down for the rest of the Fight.',
        flippedDescription: 'FLIPPED (Redcap): You and your Partner Attack.',
      },
      {
        id: 'fey_green_man',
        fighterId: 'the-fey-folk',
        name: 'Summoning The Green Man',
        copies: 1,
        imageUrl: cardImg('the-fey-folk', 'summoning-the-green-man'),
        tags: ['block', 'heal'],
        description:
          'Block your Opponents’ Attacks. Success: Turn this card upside down for the rest of the Fight.',
        flippedDescription:
          'FLIPPED (The Green Man): You and your Partner Heal 3 HP.',
      },
    ],
  },

  'the-golem': {
    id: 'the-golem',
    name: 'The Golem',
    nickname: 'The Colossal Protector',
    complexity: 2,
    roleTags: ['Protector', 'Tank'],
    color: '#d97706',
    maxHp: 25,
    startingPower: 1,
    bio: 'Massive 25-HP clay tank! Gains Power whenever HP crosses 20, 15, or 10 (up OR down!), shields its Partner from 1 Attack with the Golem Token, and doubles your next card with Reanimation!',
    specialSummary:
      '25 HP! HP 20, 15, 10 -> +1 Power (up OR down!). Golem Token on Partner negates 1 unblocked Attack (0 dmg) then returns to Golem.',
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
          'Give the Golem token to your Partner and take 3 Direct Damage. If they already have it, Attack instead.',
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
        description: 'Your Partner Heals 1 HP.',
        instantBonus: {
          label: 'Instant: The Golem Heals 3 HP!',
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
          'Apply the effects of the card drawn on your next turn twice.',
      },
      {
        id: 'golem_self_sacrifice',
        fighterId: 'the-golem',
        name: 'Self Sacrifice',
        copies: 2,
        imageUrl: cardImg('the-golem', 'self-sacrifice'),
        tags: ['power'],
        description: 'Transfer 1 Power to your Partner.',
      },
    ],
  },

  'the-wild-bunch': {
    id: 'the-wild-bunch',
    name: 'The Wild Bunch',
    nickname: 'The Band of Outlaws',
    complexity: 3,
    roleTags: ['Precise Timing', 'Resilient'],
    color: '#eab308',
    maxHp: 5,
    startingPower: 1,
    partnerStartingPowerBonus: 1,
    bio: 'Only 5 HP, but EVERY space (4, 3, 2, 1) is a STOP space—they can never lose more than 1 HP per turn! Manipulate the corrupt Sheriff token for explosive Gatling Gun volleys.',
    specialSummary:
      'Partner starts +1 Power! HP 4, 3, 2, 1 are ALL STOP spaces (max 1 HP lost/healed per turn). Starts with Sheriff token.',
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
          'If you have the Sheriff token, give it to your Opponent and Attack. If an Opponent has the token, they gain 1 Power; take back the token and gain 1 Power.',
      },
      {
        id: 'wild_hideout',
        fighterId: 'the-wild-bunch',
        name: 'Back to the Hideout',
        copies: 1,
        imageUrl: cardImg('the-wild-bunch', 'back-to-the-hideout'),
        tags: ['heal'],
        description: 'You and your Partner Heal 1 HP.',
        instantBonus: {
          label: 'Instant: The Wild Bunch Heals 1 HP!',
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
          'Block your Opponents’ Attacks. Success: Take the Sheriff token.',
      },
      {
        id: 'wild_keys_armory',
        fighterId: 'the-wild-bunch',
        name: 'Keys to the Armory',
        copies: 1,
        imageUrl: cardImg('the-wild-bunch', 'keys-to-the-armory'),
        tags: ['power', 'special'],
        description:
          'The Fighter who has the Sheriff token gains 2 Power. THEN give the token to your Opponent.',
      },
      {
        id: 'wild_outlaw_doc',
        fighterId: 'the-wild-bunch',
        name: 'Outlaw Doc',
        copies: 2,
        imageUrl: cardImg('the-wild-bunch', 'outlaw-doc'),
        tags: ['heal'],
        description: 'Your Partner Heals 3 HP.',
        instantBonus: {
          label: 'Instant: The Wild Bunch Heals 1 HP!',
          healSelf: 1,
        },
      },
      {
        id: 'wild_gatling',
        fighterId: 'the-wild-bunch',
        name: 'Sheriffs Personal Gatling Gun',
        copies: 1,
        imageUrl: cardImg('the-wild-bunch', 'sheriffs-personal-gatling-gun'),
        tags: ['attack', 'direct'],
        description:
          'If you have the Sheriff token: Attack both Opponents. Success (not Blocked): Take 1 Direct Damage.',
      },
      {
        id: 'wild_aint_talk',
        fighterId: 'the-wild-bunch',
        name: 'We Aint Here to Talk',
        copies: 2,
        imageUrl: cardImg('the-wild-bunch', 'we-aint-here-to-talk'),
        tags: ['attack'],
        description: 'Attack your Opponent’s Partner.',
      },
    ],
  },

  'wong-fei-hung': {
    id: 'wong-fei-hung',
    name: 'Wong Fei-Hung',
    nickname: 'The Old Master',
    complexity: 2,
    roleTags: ['Power Manipulation', 'Control'],
    color: '#0ea5e9',
    maxHp: 17,
    startingPower: 2,
    bio: 'Martial arts grandmaster who places Concentration tokens to turn enemy Power against them, shifts Power smoothly to his Partner, and permanently deletes enemy cards with Crippling Touch!',
    specialSummary:
      '2 Concentration Tokens: ...The Harder They Fall uses your Opponent’s own Power! Crippling Touch permanently removes an Opponent’s card from play!',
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
          'Place a Concentration token on your Opponent. If they already have one, Attack with your Opponent’s Power, then take back the Concentration token.',
      },
      {
        id: 'wong_chi_focus',
        fighterId: 'wong-fei-hung',
        name: 'Chi Focus',
        copies: 1,
        imageUrl: cardImg('wong-fei-hung', 'chi-focus'),
        tags: ['power', 'heal'],
        description: 'Gain 1 Power. Your Partner Heals 2 HP.',
      },
      {
        id: 'wong_crippling_touch',
        fighterId: 'wong-fei-hung',
        name: 'Crippling Touch',
        copies: 2,
        imageUrl: cardImg('wong-fei-hung', 'crippling-touch'),
        tags: ['special'],
        description:
          'After your Opponent’s card is resolved, permanently remove it from play. THEN remove this card from play.',
      },
      {
        id: 'wong_ging_balance',
        fighterId: 'wong-fei-hung',
        name: 'Ging Balance',
        copies: 2,
        imageUrl: cardImg('wong-fei-hung', 'ging-balance'),
        tags: ['block', 'power'],
        description:
          'Block your Opponents’ Attacks. Success: Make your Power equal to your Partner’s.',
      },
      {
        id: 'wong_ging_bridge',
        fighterId: 'wong-fei-hung',
        name: 'Ging Bridge',
        copies: 1,
        imageUrl: cardImg('wong-fei-hung', 'ging-bridge'),
        tags: ['power'],
        description: 'Transfer 2 Power to your Partner.',
      },
      {
        id: 'wong_tiger_fist',
        fighterId: 'wong-fei-hung',
        name: 'Tiger Fist',
        copies: 2,
        imageUrl: cardImg('wong-fei-hung', 'tiger-fist'),
        tags: ['attack', 'power'],
        description:
          'Attack. Success (not Blocked): Transfer 1 Power to your Partner.',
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
    bio: 'The Sword of Destiny cannot be KO’d. When its Health reaches the last space it breaks: flip to The Broken Blade, which ignores all HP changes and unleashes every ‘When Broken’ effect.',
    specialSummary:
      '7 HP. Reaching the last space Breaks Excalibur instead of a KO. Broken: no HP gain or loss, and every card’s ‘When Broken’ effect also applies.',
    portraitUrl: profileImg('excalibur'),
    boardUrl: boardImg('excalibur'),
    boardBackUrl: `${IMG_BASE}/boards/excalibur_board-back.webp`,
    boardBackName: 'The Broken Blade',
    healthTrackIcons: {},
    cards: [
      ALC('excalibur', 'exc_sword_destiny', 'Sword of Destiny', 'sword-of-destiny', 1, ['power'],
        'Transfer 1 Power to your Partner. If you cannot: Gain 1 Power. When Broken: Your Partner also takes 3 Direct Damage.', true),
      ALC('excalibur', 'exc_enchanted_scabbard', 'Enchanted Scabbard', 'enchanted-scabbard', 1, ['block'],
        'Deflect your Opponents’ attacks. When Broken: Your Partner also takes 2 Direct Damage.'),
      ALC('excalibur', 'exc_pendragons_wrath', 'Pendragon’s Wrath', 'pendragons-wrath', 2, ['attack'],
        'Your Partner Attacks. When Broken: Your Partner also takes 2 Direct Damage.'),
      ALC('excalibur', 'exc_steel_on_steel', 'Steel on Steel', 'steel-on-steel', 2, ['block', 'power'],
        'Block your Opponents’ Attacks. Success: Gain 1 Power. When Broken: Your Partner also takes 2 Direct Damage.'),
      ALC('excalibur', 'exc_unleashed', 'Unleashed!', 'unleashed', 1, ['direct', 'attack'],
        'Your Partner takes 2 Direct Damage. When Broken: Your Partner also performs an Unblockable Attack.'),
      ALC('excalibur', 'exc_unstable_aura', 'Unstable Aura', 'unstable-aura', 2, ['heal'],
        'Your Partner Heals 3 HP. When Broken: You also Deflect any Attack onto your Partner.'),
      ALC('excalibur', 'exc_what_should_not', '“What Should Not Have Been Broken…”', 'what-should-not-have-been-broken', 1, ['heal', 'direct'],
        'Heal 1 HP. When Broken: All other Fighters take 2 Direct Damage.'),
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
    bio: 'Merlin learns spells on the Tree board. Gaining Ancient Knowledge advances a Special marker along a Branch; Activating the Trees performs every Action under his markers.',
    specialSummary:
      '14 HP, STOP at 7. Tree board: Gain Ancient Knowledge moves the marker 1 space (you pick the Branch). At a Branch end: +1 Power and the next of 3 Pool markers starts. Activate the Trees: do every marked Action.',
    portraitUrl: profileImg('merlin'),
    boardUrl: boardImg('merlin'),
    boardBackUrl: `${IMG_BASE}/boards/merlin_tree.webp`,
    boardBackName: 'Tree Board',
    healthTrackIcons: { 7: 'stop' },
    cards: [
      ALC('merlin', 'merlin_master', 'Master of Order and Chaos', 'master-of-order-and-chaos', 1, ['special'],
        'Activate the Trees. THEN gain 1 Ancient Knowledge.', true),
      ALC('merlin', 'merlin_dark_ritual', 'Dark Ritual', 'dark-ritual', 2, ['power', 'direct'],
        'Take 1 Direct Damage (SELF). Gain 1 Power.'),
      ALC('merlin', 'merlin_student', 'Student of the Ancient Knowledge', 'student-of-the-ancient-knowledge', 3, ['special'],
        'Lose 1 Power. Success: Gain 1 Ancient Knowledge.'),
      ALC('merlin', 'merlin_standing_stones', 'The Standing Stones', 'the-standing-stones', 2, ['special'],
        'Your Partner Loses 1 Power. Success: Activate the Trees.'),
      ALC('merlin', 'merlin_word_tongue', 'Word in the Forgotten Tongue', 'word-in-the-forgotten-tongue', 2, ['special'],
        'Lose 1 Power. Success: Activate the Trees.'),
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
    bio: 'Morgan’s Crow’s Eye sees which card her Opponent adds every Build! step before she draws her own. Her spells mirror enemy Power, steal enemy Heals and turn Opponents on each other.',
    specialSummary:
      '15 HP. Crow’s Eye: during every Build! step the other player picks and shows their card first; only then does Morgan’s player draw 3 cards.',
    portraitUrl: profileImg('morgan'),
    boardUrl: boardImg('morgan'),
    healthTrackIcons: {},
    cards: [
      ALC('morgan', 'morgan_eyes_see_all', 'My Eyes See All', 'my-eyes-see-all', 1, ['power'],
        'If your Opponent plays their Starting card: Gain 1 Power.', true),
      ALC('morgan', 'morgan_channel_power', 'Channel Power', 'channel-power', 2, ['block', 'power'],
        'Block your Opponents’ Attacks. Success: Your Partner gains 1 Power.'),
      ALC('morgan', 'morgan_crowsclaw', 'Crowsclaw Charm', 'crowsclaw-charm', 1, ['block', 'heal'],
        'Block your Opponents’ Attacks. Success: Your Partner Heals 2 HP.'),
      ALC('morgan', 'morgan_deadly_diversion', 'Deadly Diversion', 'deadly-diversion', 1, ['attack', 'cancel'],
        'Attack. Success: Cancel your Opponent’s card.'),
      ALC('morgan', 'morgan_magical_mirror', 'Magical Mirror', 'magical-mirror', 2, ['power', 'attack'],
        'If your Opponents gain Power: You also gain that much Power and Attack with your new Power.'),
      ALC('morgan', 'morgan_spiral_life', 'Spiral of Life', 'spiral-of-life', 2, ['heal'],
        'If your Opponents Heal, you Heal yourself and your Partner for that amount instead.'),
      ALC('morgan', 'morgan_enchantress', 'The Enchantress', 'the-enchantress', 1, ['block', 'special'],
        'Block your Opponents’ Attacks. Success: Your Opponents Attack each other. Failure: You take 3 Direct Damage.'),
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
    bio: 'The Knight Errant hits harder the more of his cards have been played this Round: his Attack Power is his Power plus the number of Perceval cards played so far this Round.',
    specialSummary:
      '15 HP. Knight Errant: Attack Power = Power + Perceval cards played this Round (including this one). Quest for the Holy Grail counts as 2.',
    portraitUrl: profileImg('perceval'),
    boardUrl: boardImg('perceval'),
    healthTrackIcons: {},
    cards: [
      ALC('perceval', 'perceval_questing_knight', 'The Questing Knight', 'the-questing-knight', 1, ['attack', 'block'],
        'Attack and Block your Opponents’ Attacks.', true),
      ALC('perceval', 'perceval_chivalry', 'Act of Chivalry', 'act-of-chivalry', 2, ['block', 'heal'],
        'Block your Opponents’ Attacks. Success: You and your Partner Heal as many HP as the number of Perceval cards played so far this Round.'),
      ALC('perceval', 'perceval_coup_de_grace', 'Coup de Grâce', 'coup-de-grace', 2, ['attack'],
        'If the 2 previous cards were your Partner’s: Attack your Opponent with the lowest HP.'),
      ALC('perceval', 'perceval_holy_grail', 'Quest for the Holy Grail', 'quest-for-the-holy-grail', 1, ['special'],
        'Counts as 2 Perceval cards.'),
      ALC('perceval', 'perceval_bleeding_lance', 'The Bleeding Lance', 'the-bleeding-lance', 1, ['attack'],
        'Attack.'),
      ALC('perceval', 'perceval_quest_begins', 'The Quest Begins', 'the-quest-begins', 2, ['attack', 'heal'],
        'If this is the first Perceval card played this Round, Attack. If not, Heal 2 HP.'),
      ALC('perceval', 'perceval_vision_grail', 'Vision of the Grail', 'vision-of-the-grail', 1, ['power'],
        'All Fighters gain 1 Power.'),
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
    bio: 'The Dragon’s Scales (up to 5) each soak 1 HP of Attack damage, then fall off. Dragonfire burns all of them for a huge Attack.',
    specialSummary:
      '20 HP, up to 5 Scales. Each Scale at the start of the turn reduces Attack HP loss by 1 and is discarded when used. Scales are not a Block and never stop Direct Damage.',
    portraitUrl: profileImg('the-dragon'),
    boardUrl: boardImg('the-dragon'),
    healthTrackIcons: {},
    cards: [
      ALC('the-dragon', 'dragon_hide_iron', 'Hide of Iron', 'hide-of-iron', 1, ['special'],
        'Gain 1 Scale.', true),
      ALC('the-dragon', 'dragon_dragonfire', 'Dragonfire', 'dragonfire', 2, ['attack'],
        'Attack. Your Attack’s Power is increased by 1 per Scale. THEN Discard All Scales.'),
      ALC('the-dragon', 'dragon_heart_mountain', 'In the Heart of the Mountain', 'in-the-heart-of-the-mountain', 2, ['block', 'special'],
        'Block your Opponents’ Attacks. Success: Gain 1 Scale.'),
      ALC('the-dragon', 'dragon_soul_wyrm', 'Soul of the Wyrm', 'soul-of-the-wyrm', 2, ['power'],
        'If you have 0 Scales: You gain 1 Power. If you have 1–5 Scales: Your Partner gains 1 Power.'),
      ALC('the-dragon', 'dragon_tail_slash', 'Tail Slash', 'tail-slash', 2, ['attack', 'special'],
        'Attack. Success: Gain 1 Scale.'),
      ALC('the-dragon', 'dragon_under_wing', 'Under my Wing', 'under-my-wing', 1, ['heal'],
        'Heal your Partner the amount of Scales you had at the beginning of the Turn.'),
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
    bio: 'The lower his Health, the harder he hits: his Attacks add the Temporary Power printed beside his Health marker. The Greenwood Mask marks his Max HP and creeps down the track.',
    specialSummary:
      '14 HP, STOP at 1. Temporary Power by Health: 12–10 +1, 9–7 +2, 6–4 +3, 3–2 +4, 1 +8. The Greenwood Mask sets his Max HP and only moves down.',
    portraitUrl: profileImg('the-green-knight'),
    boardUrl: boardImg('the-green-knight'),
    healthTrackIcons: { 1: 'stop' },
    tempPowerTrack: GREEN_KNIGHT_TEMP_POWER,
    cards: [
      ALC('the-green-knight', 'gk_greenwood_sap', 'The Greenwood Sap', 'the-greenwood-sap', 1, ['heal', 'special'],
        'Ignore ALL HP loss to you this Turn. Move the Greenwood Mask down one space. THEN move your Health marker to your new Max HP.', true),
      ALC('the-green-knight', 'gk_blow_for_blow', 'A Blow For a Blow', 'a-blow-for-a-blow', 2, ['attack'],
        'If your Opponent Attacked: Resolve their card, lose the HP and Attack with your Health marker in its new space.'),
      ALC('the-green-knight', 'gk_donning_mask', 'Donning the Greenwood Mask', 'donning-the-greenwood-mask', 2, ['power'],
        'Move the Greenwood Mask down one space. You and your Partner gain 1 Power.'),
      ALC('the-green-knight', 'gk_green_chapel', 'The Green Chapel', 'the-green-chapel', 2, ['heal'],
        'If none of your Opponents Attack: Your Partner Heals 4 HP.'),
      ALC('the-green-knight', 'gk_might_greenwood', 'The Might of the Greenwood', 'the-might-of-the-greenwood', 1, ['attack'],
        'Attack. Success: Move the Greenwood Mask down one space.'),
      ALC('the-green-knight', 'gk_mighty_battleaxe', 'The Mighty Battleaxe', 'the-mighty-battleaxe', 2, ['attack', 'direct'],
        'You take 2 Direct Damage plus any other HP lost this Turn. Attack with your Health marker in its new space.'),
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
