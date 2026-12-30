import {
  Archetype,
  CommandKind,
  CouncilId,
  FactionCardDef,
  FactionId,
  FactionInfo,
  HqCardDef,
  KingdomCardDef,
  LocationId,
  LocationInfo,
  RegionId,
  RegionInfo,
  SuitId,
  TacticDef,
  Trait,
} from './types';

export const ASSET_BASE = '/assets/old-kings-crown';

export const MAX_HAND_SIZE = 8;
export const MIN_HAND_SIZE = 3;

export const ARCHETYPE_NAMES: Record<Archetype, string> = {
  ruse: 'Ruse',
  trader: 'Trader',
  follower: 'Follower',
  agent: 'Agent',
  cavalry: 'Cavalry',
  war_machine: 'War Machine',
  captain: 'Captain',
  heir: 'Heir',
  champion: 'Champion',
};

/** The words on the cards, in one place: the card view, the hand and the guide all use these. */
export const TRAIT_WORDS: Record<Trait, { word: string; text: string }> = {
  resilient: {
    word: 'Resilient',
    text: 'When it is killed, it goes to your discard pile and comes back later. Other killed cards are lost.',
  },
  invulnerable: { word: 'Invulnerable', text: 'It cannot be killed.' },
  pathfinder: {
    word: 'Pathfinder',
    text: 'After a journey it goes to your discard pile and comes back later. Other cards are lost.',
  },
};

export const COMMAND_WORDS: Record<
  CommandKind,
  { word: string; when: 'In a battle' | 'At night' | 'Autumn'; text: string }
> = {
  ambush: {
    word: 'Ambush',
    when: 'In a battle',
    text: 'Add one more hand card to this battle, face down.',
  },
  retreat: {
    word: 'Retreat',
    when: 'In a battle',
    text: 'Take any of your cards, supporters and your Herald back from this region.',
  },
  flank: {
    word: 'Flank',
    when: 'In a battle',
    text: 'Move this card to a region that has not fought yet.',
  },
  deadly: {
    word: 'Deadly',
    when: 'At night',
    text: 'Before the strength is counted, it kills all rival cards in this battle.',
  },
  rally_self: {
    word: 'Rally',
    when: 'Autumn',
    text: 'Take this card from the map back into your hand.',
  },
  rally_two: {
    word: 'Rally two',
    when: 'Autumn',
    text: 'While this card is on the map: take up to two of your cards on the map back into your hand.',
  },
  deploy_1: {
    word: 'Deploy',
    when: 'Autumn',
    text: 'Lay this card from your hand face up in a region. It stays there and fights next year too.',
  },
};

export const MORE_WORDS: { word: string; text: string }[] = [
  { word: 'Influence', text: 'The gold seals. Whoever has the most at the end wins the crown.' },
  { word: 'Strength', text: 'The big number on a card. The highest sum wins a battle.' },
  { word: 'Votes', text: 'The small hammers on a card: what it counts in a council.' },
  {
    word: 'Lore',
    text: 'The small scrolls on a card: what it brings on a journey. You pay with Lore for the cards of your Site of Power.',
  },
  {
    word: 'Site of Power',
    text: 'Five strong cards and headquarters of your own people. You buy them with Lore in autumn.',
  },
  { word: 'Discard pile', text: 'When your deck runs out, this pile becomes your new deck.' },
  { word: 'Lost pile', text: 'These cards do not come back by themselves. Only a few powers save them.' },
  { word: 'Burned', text: 'Out of the match for good.' },
  {
    word: 'Attrition',
    text: 'Each time your deck runs out, your discard pile becomes the new deck and your hand size is 1 smaller.',
  },
  { word: 'Hand size', text: 'So many cards you hold at the start of a year, 3 to 8.' },
];

/** The words of the game in a text, for whoever does not know them yet. */
export const wordsIn = (text: string): { word: string; text: string }[] => [
  ...[...Object.values(TRAIT_WORDS), ...Object.values(COMMAND_WORDS)].filter(({ word }) => new RegExp(`\\b${word}\\b`).test(text)),
  ...(/\bburn/i.test(text) ? MORE_WORDS.filter(({ word }) => word === 'Burned') : []),
];

/** When a Kingdom card, a Tactic or a headquarters works. */
export const SEASON_WORDS: Record<KingdomCardDef['season'], string> = {
  spring: 'In spring',
  day: 'In a battle',
  night: 'In a battle',
  autumn: 'In autumn',
  winter: 'Every winter',
  passive: 'Always works',
  instant: 'Works at once',
};
/** What happens to the card you bid with when you take a Kingdom card. */
export const ACQUIRE_WORDS: Record<KingdomCardDef['acquireMode'], string> = {
  occupy: 'your bid card stays on it as a guard',
  supply: 'your bid card is discarded, and nobody can steal it',
  region: 'you lay it on a region, and your bid card is discarded',
  location: 'you set it on a place, and your bid card is discarded',
  instant: 'then it is gone',
};

export const FACTIONS: Record<FactionId, FactionInfo> = {
  nobility: {
    id: 'nobility',
    name: 'The Nobility',
    shortName: 'Nobility',
    color: '#2c62b8',
    accent: '#f0c45a',
    tagline:
      'Strong in the councils. Its Royal Seal beats every bid, and its supporters can count double.',
    forNewcomers: 'The easiest people for a first game.',
    favourTitle: 'Regal Guard',
    favourSeason: 'spring',
    favourText:
      'Gain 1 Influence, or make your Heirs Resilient for this year.',
    cardSheet: `${ASSET_BASE}/sliced/nobility_cards`,
    playerBoard: `${ASSET_BASE}/pboard_nobility.webp`,
  },
  uprising: {
    id: 'uprising',
    name: 'The Uprising',
    shortName: 'Uprising',
    color: '#9e262b',
    accent: '#f2b866',
    tagline:
      'Spies and raiders: they look at hidden cards, swap them, and make rivals throw cards away.',
    forNewcomers: 'A little trickier. Good if you like to bluff.',
    favourTitle: 'Spy Network',
    favourSeason: 'spring',
    favourText:
      'Look at all hidden cards in one region. Then you may swap one of your own hidden cards with a hand card or with a card on one of your Kingdom cards.',
    cardSheet: `${ASSET_BASE}/sliced/uprising_cards`,
    playerBoard: `${ASSET_BASE}/pboard_uprising.webp`,
  },
  clans: {
    id: 'clans',
    name: 'The Clans',
    shortName: 'Clans',
    color: '#0f827c',
    accent: '#e8d07a',
    tagline:
      'Always on the move: cards and supporters change to another region in the middle of a battle.',
    forNewcomers: 'Fine for a first game.',
    favourTitle: 'Prophet of the Waves',
    favourSeason: 'day',
    favourText:
      'In a battle: move your Herald to a place in this region, and up to two of your supporters from other regions with it.',
    cardSheet: `${ASSET_BASE}/sliced/clans_cards`,
    playerBoard: `${ASSET_BASE}/pboard_clans.webp`,
  },
  gathering: {
    id: 'gathering',
    name: 'The Gathering',
    shortName: 'Gathering',
    color: '#7a2988',
    accent: '#e6b8f5',
    tagline:
      'Strange rites: lost cards come back, and the weakest side can win a battle.',
    forNewcomers: 'The trickiest people. Better for a second game.',
    favourTitle: 'Herald of the Moon',
    favourSeason: 'autumn',
    favourText:
      'Take one of your cards from the region where your Herald stands back into your hand.',
    cardSheet: `${ASSET_BASE}/sliced/gathering_cards`,
    playerBoard: `${ASSET_BASE}/pboard_gathering.webp`,
  },
};

export const FACTION_LIST: FactionId[] = [
  'nobility',
  'uprising',
  'clans',
  'gathering',
];

export const REGIONS: RegionInfo[] = [
  {
    id: 'highlands',
    name: 'The Highlands',
    subtitle: 'Citadel Peaks & Untamed Crags',
    locations: ['castle', 'wilderness'],
  },
  {
    id: 'plateau',
    name: 'The Plateau',
    subtitle: 'Golden Estates & Bloodied Plains',
    locations: ['harvest_field', 'battlefield'],
  },
  {
    id: 'lowlands',
    name: 'The Lowlands',
    subtitle: 'Sunken Sanctums & Silent Tombs',
    locations: ['shrine', 'necropolis'],
  },
];

export const REGION_IDS: RegionId[] = ['highlands', 'plateau', 'lowlands'];

export const LOCATIONS: Record<LocationId, LocationInfo> = {
  castle: {
    id: 'castle',
    region: 'highlands',
    name: 'Castle',
    baseInfluence: 1,
    rewardText:
      '1 Influence. You may also send a card from your hand or from the map to a council. All other cards there are thrown out.',
  },
  wilderness: {
    id: 'wilderness',
    region: 'highlands',
    name: 'Wilderness',
    baseInfluence: 1,
    rewardText:
      '1 Influence. You may also send a card from your hand or from the map on a journey for its Lore.',
  },
  harvest_field: {
    id: 'harvest_field',
    region: 'plateau',
    name: 'Harvest Field',
    baseInfluence: 1,
    rewardText:
      '1 Influence and the Kingdom’s Favour: the special power of your people, for three uses.',
  },
  battlefield: {
    id: 'battlefield',
    region: 'plateau',
    name: 'Battlefield',
    baseInfluence: 2,
    rewardText: '2 Influence.',
  },
  shrine: {
    id: 'shrine',
    region: 'lowlands',
    name: 'Shrine',
    baseInfluence: 1,
    rewardText:
      '1 Influence. You may also put up to three cards from your hand or from the map under your deck, so that they come back later.',
  },
  necropolis: {
    id: 'necropolis',
    region: 'lowlands',
    name: 'Necropolis',
    baseInfluence: 1,
    rewardText:
      '1 Influence. You may also shuffle your discard pile and draw up to three cards from it. Then you may discard any hand cards.',
  },
};

/** What a place gives besides its Influence, in a few words for the map. */
export const REWARD_SHORT: Record<LocationId, string> = {
  castle: 'a card to a council',
  wilderness: 'a journey',
  harvest_field: 'the Kingdom’s Favour',
  battlefield: '',
  shrine: 'cards under your deck',
  necropolis: 'cards from your discard pile',
};

export const LOCATION_ORDER: LocationId[] = [
  'castle',
  'wilderness',
  'harvest_field',
  'battlefield',
  'shrine',
  'necropolis',
];

export const COUNCIL_IDS: CouncilId[] = ['relics', 'secrets', 'oaths'];

export const COUNCIL_INFO: Record<
  CouncilId,
  { id: CouncilId; name: string; suit: SuitId; season: string; short: string; text: string }
> = {
  relics: {
    id: 'relics',
    name: 'Council of Relics',
    suit: 'coins',
    season: 'When your Herald wins',
    short: 'Influence when your Herald wins',
    text: 'When your Herald brings you Influence, you may give up your cards here: 1 Influence for each of their votes.',
  },
  secrets: {
    id: 'secrets',
    name: 'Council of Secrets',
    suit: 'books',
    season: 'Autumn',
    short: 'Rewards without a battle',
    text: 'Once each autumn: put one marker on a place for each of your votes here. Four markers on one place bring you its reward without a battle, but not its Influence.',
  },
  oaths: {
    id: 'oaths',
    name: 'Council of Oaths',
    suit: 'swords',
    season: 'Autumn',
    short: 'Supporters come back',
    text: 'Once each autumn: one of your supporters comes back for each of your votes here, and one more if you have the most votes.',
  },
};

interface BasicTemplate {
  key: string;
  sheetIndex: number;
  strength: number;
  archetype: Archetype;
  votes: number;
  lore: number;
  traits: Trait[];
  commands: CommandKind[];
  startsInHand?: boolean;
  rulesText?: string;
  titles: Record<FactionId, string>;
}

const BASIC_TEMPLATES: BasicTemplate[] = [
  {
    key: 'ruse',
    sheetIndex: 0,
    strength: 0,
    archetype: 'ruse',
    votes: 0,
    lore: 0,
    traits: ['resilient'],
    commands: ['ambush', 'retreat'],
    rulesText:
      'In a battle it can Ambush or Retreat, not both.',
    titles: {
      nobility: 'Ruse!',
      uprising: 'Ruse!',
      clans: 'Ruse!',
      gathering: 'Ruse!',
    },
  },
  {
    key: 'trader',
    sheetIndex: 1,
    strength: 0,
    archetype: 'trader',
    votes: 2,
    lore: 2,
    traits: [],
    commands: ['rally_two'],
    titles: {
      nobility: 'Guild of Dawn Traders',
      uprising: 'The Fence',
      clans: 'Purser',
      gathering: 'The Nightjar',
    },
  },
  {
    key: 'f1',
    sheetIndex: 2,
    strength: 1,
    archetype: 'follower',
    votes: 0,
    lore: 1,
    traits: ['resilient'],
    commands: [],
    titles: {
      nobility: 'Watchers at the Walls',
      uprising: 'Secret Postal Service',
      clans: 'Snowdrop Scouts',
      gathering: 'Effigies',
    },
  },
  {
    key: 'f2',
    sheetIndex: 3,
    strength: 2,
    archetype: 'follower',
    votes: 0,
    lore: 1,
    traits: ['resilient'],
    commands: [],
    titles: {
      nobility: 'Hunting Parties',
      uprising: 'The Irregulars',
      clans: 'Creel Haulers',
      gathering: 'Speakers of the Wood',
    },
  },
  {
    key: 'f3',
    sheetIndex: 4,
    strength: 3,
    archetype: 'follower',
    votes: 0,
    lore: 1,
    traits: ['resilient'],
    commands: [],
    titles: {
      nobility: 'The Tithe',
      uprising: 'Hawkers',
      clans: 'Priestesses of the Peaks',
      gathering: 'The Wandering Lost',
    },
  },
  {
    key: 'f4',
    sheetIndex: 5,
    strength: 4,
    archetype: 'follower',
    votes: 0,
    lore: 1,
    traits: ['resilient'],
    commands: [],
    titles: {
      nobility: 'Keepers of the Gates',
      uprising: 'The Pickets',
      clans: 'Sea Breakers',
      gathering: 'The Moon-Stung',
    },
  },
  {
    key: 'agent',
    sheetIndex: 6,
    strength: 5,
    archetype: 'agent',
    votes: 2,
    lore: 1,
    traits: [],
    commands: ['deadly'],
    rulesText:
      'A rival Follower in the same battle kills this card.',
    titles: {
      nobility: 'Vial Sect',
      uprising: 'Night Carnival',
      clans: 'Nixing Knife',
      gathering: 'Cult of Dreams',
    },
  },
  {
    key: 'cavalry',
    sheetIndex: 7,
    strength: 5,
    archetype: 'cavalry',
    votes: 1,
    lore: 1,
    traits: ['pathfinder'],
    commands: ['flank'],
    titles: {
      nobility: 'Knights of the Pasture',
      uprising: 'Ornithopter Club',
      clans: 'Shore Runner Sleds',
      gathering: 'The Loping',
    },
  },
  {
    key: 'warmachine',
    sheetIndex: 8,
    strength: 5,
    archetype: 'war_machine',
    votes: 0,
    lore: 0,
    traits: ['resilient'],
    commands: ['deploy_1'],
    titles: {
      nobility: 'Woe',
      uprising: 'Experimental Academies',
      clans: 'Hall Upon the Waves',
      gathering: 'The Burning Wood',
    },
  },
  {
    key: 'cap6',
    sheetIndex: 9,
    strength: 6,
    archetype: 'captain',
    votes: 1,
    lore: 1,
    traits: ['pathfinder'],
    commands: [],
    titles: {
      nobility: 'Master of Records',
      uprising: 'The Librarian',
      clans: 'Shrike of the Steppes',
      gathering: 'The Owl',
    },
  },
  {
    key: 'cap7',
    sheetIndex: 10,
    strength: 7,
    archetype: 'captain',
    votes: 1,
    lore: 1,
    traits: ['pathfinder'],
    commands: [],
    titles: {
      nobility: 'The Count',
      uprising: 'The Deadlifter',
      clans: 'The Branded Seer',
      gathering: 'The Goat',
    },
  },
  {
    key: 'cap8',
    sheetIndex: 11,
    strength: 8,
    archetype: 'captain',
    votes: 1,
    lore: 1,
    traits: ['pathfinder'],
    commands: [],
    titles: {
      nobility: 'The Magistrate',
      uprising: 'Baron Cuttlefish',
      clans: 'Lethe',
      gathering: 'The Fox',
    },
  },
  {
    key: 'cap9',
    sheetIndex: 12,
    strength: 9,
    archetype: 'captain',
    votes: 1,
    lore: 1,
    traits: ['pathfinder'],
    commands: [],
    titles: {
      nobility: 'Master of Arms',
      uprising: 'Captain Mooncurser',
      clans: 'Gall',
      gathering: 'The Stag',
    },
  },
  {
    key: 'heir',
    sheetIndex: 13,
    strength: 10,
    archetype: 'heir',
    votes: 1,
    lore: 1,
    traits: ['pathfinder', 'invulnerable'],
    commands: ['rally_self'],
    startsInHand: true,
    rulesText:
      'It is in your hand from the first year on.',
    titles: {
      nobility: 'Titus of Dawns & Dusks',
      uprising: 'The Secret Society',
      clans: 'Saga the Unifier',
      gathering: 'Petrichor the Unmasked',
    },
  },
];

const ADVANCED_CARDS: FactionCardDef[] = [
  // Nobility (4 Advanced + 1 HQ = 5 Site of Power)
  {
    id: 'nobility_adv_viceroy',
    faction: 'nobility',
    title: 'The Viceroy',
    strength: 11,
    archetype: 'champion',
    votes: 2,
    lore: 0,
    traits: ['invulnerable'],
    commands: [],
    loreCost: 2,
    sheetIndex: 14,
    rulesText:
      'When you bid with it to steal, the card on guard counts 0.',
  },
  {
    id: 'nobility_adv_high_court',
    faction: 'nobility',
    title: 'The High Court',
    strength: 5,
    archetype: 'trader',
    votes: 2,
    lore: 0,
    traits: ['resilient'],
    commands: [],
    loreCost: 3,
    sheetIndex: 15,
    rulesText:
      'Every autumn, while it is in a council: you may move it to another council.',
  },
  {
    id: 'nobility_adv_queen_long_ago',
    faction: 'nobility',
    title: 'The Queen, Long Ago',
    strength: 10,
    archetype: 'heir',
    votes: 1,
    lore: 1,
    traits: ['pathfinder', 'invulnerable'],
    commands: ['rally_self'],
    loreCost: 4,
    sheetIndex: 16,
    rulesText:
      'When you get it: send up to three of your lost or discarded cards to the councils, each to a different one.',
  },
  {
    id: 'nobility_adv_gilded_wall',
    faction: 'nobility',
    title: 'Gilded Wall',
    strength: 3,
    archetype: 'war_machine',
    votes: 0,
    lore: 0,
    traits: ['resilient'],
    commands: ['deploy_1'],
    loreCost: 2,
    sheetIndex: 17,
    rulesText:
      'Every autumn, while it is on the map with two of your supporters in its region: put 1 Influence on it, so that it stays for another year.',
  },

  // Uprising (3 Advanced + 2 HQs = 5 Site of Power)
  {
    id: 'uprising_adv_arch_agitant',
    faction: 'uprising',
    title: 'Arch Agitant',
    strength: 11,
    archetype: 'champion',
    votes: 2,
    lore: 2,
    traits: [],
    commands: [],
    loreCost: 2,
    sheetIndex: 14,
    rulesText:
      'When you bid with it to steal, the card on guard counts 0.',
  },
  {
    id: 'uprising_adv_black_powder',
    faction: 'uprising',
    title: 'Black Powder Ploy',
    strength: 5,
    archetype: 'agent',
    votes: 0,
    lore: 0,
    traits: ['invulnerable'],
    commands: [],
    loreCost: 3,
    sheetIndex: 15,
    rulesText:
      'At night it kills all rival Captains and Heirs that are not protected. If it killed any, you gain 1 Influence or 1 Lore.',
  },
  {
    id: 'uprising_adv_guerrilla',
    faction: 'uprising',
    title: 'Guerrilla Fighters',
    strength: 5,
    archetype: 'agent',
    votes: 0,
    lore: 0,
    traits: ['invulnerable'],
    commands: ['ambush'],
    loreCost: 5,
    sheetIndex: 16,
    rulesText:
      'Rival cards in its region, except Heirs, lose everything that is printed on them but their strength. A rival Heir in the same battle kills this card.',
  },

  // Clans (3 Advanced + 2 HQs = 5 Site of Power)
  {
    id: 'clans_adv_storyteller',
    faction: 'clans',
    title: 'The Storyteller',
    strength: 11,
    archetype: 'champion',
    votes: 0,
    lore: 2,
    traits: ['pathfinder', 'invulnerable'],
    commands: [],
    loreCost: 2,
    sheetIndex: 14,
    rulesText:
      'When you bid with it to steal, the card on guard counts 0.',
  },
  {
    id: 'clans_adv_raid_and_raze',
    faction: 'clans',
    title: 'Raid & Raze',
    strength: 3,
    archetype: 'cavalry',
    votes: 0,
    lore: 0,
    traits: [],
    commands: ['flank', 'deadly'],
    loreCost: 3,
    sheetIndex: 15,
    rulesText:
      'When it moves with Flank, any of your supporters there can go with it.',
  },
  {
    id: 'clans_adv_riders_north_sky',
    faction: 'clans',
    title: 'Riders of the North Sky',
    strength: 11,
    archetype: 'cavalry',
    votes: 0,
    lore: 2,
    traits: ['resilient', 'pathfinder'],
    commands: ['flank'],
    loreCost: 5,
    sheetIndex: 16,
    rulesText:
      'When you win a battle in its region, you gain 1 Influence.',
  },

  // Gathering (4 Advanced + 1 HQ = 5 Site of Power)
  {
    id: 'gathering_adv_mask_maker',
    faction: 'gathering',
    title: 'The Mask Maker',
    strength: 11,
    archetype: 'champion',
    votes: 1,
    lore: 2,
    traits: ['invulnerable'],
    commands: [],
    loreCost: 2,
    sheetIndex: 14,
    rulesText:
      'When you bid with it to steal, the card on guard counts 0.',
  },
  {
    id: 'gathering_adv_bringer_word',
    faction: 'gathering',
    title: 'Bringer of the Word',
    strength: 5,
    archetype: 'captain',
    votes: 1,
    lore: 0,
    traits: ['resilient'],
    commands: [],
    loreCost: 2,
    sheetIndex: 15,
    rulesText:
      'Every autumn, while it is in a council: put a marker on any council. While this card is in a council, each marker is worth 1 vote for you. When it leaves the council, it goes to the lost pile.',
  },
  {
    id: 'gathering_adv_ritual_tooth',
    faction: 'gathering',
    title: 'Ritual of the Tooth',
    strength: 5,
    archetype: 'cavalry',
    votes: 0,
    lore: 0,
    traits: ['invulnerable'],
    commands: [],
    loreCost: 3,
    sheetIndex: 16,
    rulesText:
      'In a battle: burn one of your lost cards. Until the end of the year this card also has its strength, signs and words.',
  },
  {
    id: 'gathering_adv_ritual_eye',
    faction: 'gathering',
    title: 'Ritual of the Eye',
    strength: 3,
    archetype: 'agent',
    votes: 0,
    lore: 0,
    traits: ['invulnerable'],
    commands: [],
    loreCost: 4,
    sheetIndex: 17,
    rulesText:
      'In its battle the lowest strength above 0 wins.',
  },
];

export const FACTION_CARDS: Record<string, FactionCardDef> = {};

for (const fac of FACTION_LIST) {
  for (const tpl of BASIC_TEMPLATES) {
    const id = `${fac}_${tpl.key}`;
    FACTION_CARDS[id] = {
      id,
      faction: fac,
      title: tpl.titles[fac],
      strength: tpl.strength,
      archetype: tpl.archetype,
      votes: tpl.votes,
      lore: tpl.lore,
      traits: [...tpl.traits],
      commands: [...tpl.commands],
      startsInHand: tpl.startsInHand,
      sheetIndex: tpl.sheetIndex,
      rulesText: tpl.rulesText,
    };
  }
}
for (const adv of ADVANCED_CARDS) {
  FACTION_CARDS[adv.id] = adv;
}

export const HQ_CARDS: Record<string, HqCardDef> = {
  hq_royal_bank: {
    id: 'hq_royal_bank',
    faction: 'nobility',
    title: 'Royal Bank',
    loreCost: 3,
    season: 'autumn',
    sheetIndex: 0,
    rulesText:
      'Your cards without votes have 1. Every autumn: take a Captain from your discard pile, or gain 1 Influence. If you are not first in the turn order, you may do both.',
  },
  hq_the_syndicate: {
    id: 'hq_the_syndicate',
    faction: 'uprising',
    title: 'The Syndicate',
    loreCost: 2,
    season: 'passive',
    sheetIndex: 1,
    rulesText:
      'Whenever you get a Kingdom card, you put a marker worth 1 vote on the council of its sign, at most two on each.',
  },
  hq_moonshine_cove: {
    id: 'hq_moonshine_cove',
    faction: 'uprising',
    title: 'Moonshine Cove',
    loreCost: 2,
    season: 'autumn',
    sheetIndex: 2,
    rulesText:
      'One more space for a Kingdom card, and nobody can steal it from there. Every autumn: take a card from the Great Road and put a Captain or Champion from your hand on it.',
  },
  hq_wandering_embassy: {
    id: 'hq_wandering_embassy',
    faction: 'clans',
    title: 'Wandering Embassy',
    loreCost: 2,
    season: 'day',
    sheetIndex: 3,
    rulesText:
      'Your Traders have Flank. Your cards that leave a council come back to your hand. In a battle: send any of your face-up cards with Flank to a council.',
  },
  hq_new_havens_harbour: {
    id: 'hq_new_havens_harbour',
    faction: 'clans',
    title: 'New Havens Harbour',
    loreCost: 2,
    season: 'spring',
    sheetIndex: 4,
    rulesText:
      'None of your cards can be killed. Every spring: up to two of your lost supporters go to a region.',
  },
  hq_door_in_the_night: {
    id: 'hq_door_in_the_night',
    faction: 'gathering',
    title: 'The Door in the Night',
    loreCost: 2,
    season: 'day',
    setupMarkers: 3,
    sheetIndex: 5,
    rulesText:
      'It has three markers. In a battle: give up a marker, and one of your cards can Ambush. With a second marker the extra card may come from your discard pile.',
  },
};

export const TACTICS: Record<string, TacticDef> = {
  // Row 0: Nobility (0..3)
  tac_martial_law: {
    id: 'tac_martial_law',
    faction: 'nobility',
    title: 'Martial Law',
    season: 'spring',
    setupMarkers: 2,
    sheetIndex: 0,
    rulesText:
      'Two uses. Choose a region where one of your War Machines stands face up (put there with Deploy). Until the first battle there is over, no rival can add, swap or move cards into it.',
  },
  tac_witch_trial: {
    id: 'tac_witch_trial',
    faction: 'nobility',
    title: 'Witch Trial',
    season: 'autumn',
    sheetIndex: 1,
    rulesText:
      'Choose a council: all rival cards there are thrown out. Then you may put any of your own council cards on top of your deck, for 1 Lore each.',
  },
  tac_royal_seal: {
    id: 'tac_royal_seal',
    faction: 'nobility',
    title: 'Royal Seal',
    season: 'spring',
    sheetIndex: 2,
    rulesText:
      'When the bids are turned over: all other bids count 0.',
  },
  tac_school_of_stones: {
    id: 'tac_school_of_stones',
    faction: 'nobility',
    title: 'School of the Stones',
    season: 'spring',
    sheetIndex: 3,
    rulesText:
      'This year each of your supporters counts 1 more, and they stay on the map in winter.',
  },

  // Row 1: Uprising (4..7)
  tac_school_of_streets: {
    id: 'tac_school_of_streets',
    faction: 'uprising',
    title: 'School of the Streets',
    season: 'spring',
    sheetIndex: 4,
    rulesText:
      'This year your Heirs are Deadly. Whenever your cards kill in a battle, you gain 1 Influence and 1 Lore.',
  },
  tac_night_raids: {
    id: 'tac_night_raids',
    faction: 'uprising',
    title: 'Night Raids',
    season: 'spring',
    sheetIndex: 5,
    rulesText:
      'Every rival discards one hand card for each Kingdom card you hold.',
  },
  tac_safehouses: {
    id: 'tac_safehouses',
    faction: 'uprising',
    title: 'Safehouses',
    season: 'day',
    setupMarkers: 3,
    sheetIndex: 6,
    rulesText:
      'Three uses. One of your cards in this battle can Retreat.',
  },
  tac_false_orders: {
    id: 'tac_false_orders',
    faction: 'uprising',
    title: 'False Orders',
    season: 'spring',
    sheetIndex: 7,
    rulesText:
      'Choose a rival and swap two of their hidden cards. You may do the same with other rivals.',
  },

  // Row 2: Clans (8..11)
  tac_school_of_storms: {
    id: 'tac_school_of_storms',
    faction: 'clans',
    title: 'School of the Storms',
    season: 'spring',
    sheetIndex: 8,
    rulesText:
      'You decide the order of this year’s battles. In every region you gain 1 Influence for the most supporters and 1 Lore for the most cards.',
  },
  tac_sea_lanes: {
    id: 'tac_sea_lanes',
    faction: 'clans',
    title: 'Sea Lanes',
    season: 'day',
    setupMarkers: 3,
    sheetIndex: 9,
    rulesText:
      'Three uses. One of your Heirs, Captains or War Machines in this battle has Flank until the end of the year.',
  },
  tac_river_runners: {
    id: 'tac_river_runners',
    faction: 'clans',
    title: 'River Runners',
    season: 'autumn',
    sheetIndex: 10,
    rulesText:
      'Take a Kingdom card from a rival and put a hand card on it.',
  },
  tac_salt_toughness: {
    id: 'tac_salt_toughness',
    faction: 'clans',
    title: 'Salt Toughness',
    season: 'autumn',
    sheetIndex: 11,
    rulesText:
      'Take any of your cards from the map and from your discard pile, up to your hand size.',
  },

  // Row 3: Gathering (12..15)
  tac_ritual_sacrifice: {
    id: 'tac_ritual_sacrifice',
    faction: 'gathering',
    title: 'Ritual Sacrifice',
    season: 'autumn',
    sheetIndex: 12,
    rulesText:
      'Up to three of your cards on the map or in your discard pile are lost, for 1 Lore each. Then you may take one card from your discard pile.',
  },
  tac_moonlit_foragers: {
    id: 'tac_moonlit_foragers',
    faction: 'gathering',
    title: 'Moonlit Foragers',
    season: 'spring',
    sheetIndex: 13,
    rulesText:
      'Look at five random cards of the Kingdom discard pile. Take one of them and put a hand card on it.',
  },
  tac_out_beyond_lights: {
    id: 'tac_out_beyond_lights',
    faction: 'gathering',
    title: 'Out Beyond the Lights',
    season: 'day',
    sheetIndex: 14,
    rulesText:
      'Swap two of your face-up cards that stand in different regions.',
  },
  tac_school_of_stars: {
    id: 'tac_school_of_stars',
    faction: 'gathering',
    title: 'School of the Stars',
    season: 'day',
    sheetIndex: 15,
    rulesText:
      'Two of your supporters in this battle are lost. Then one of your lost cards joins the battle.',
  },
};

// All 51 Base Kingdom Cards (9x6 kingdom_cards.webp indices 0..50)
export const BASE_KINGDOM_CARDS: KingdomCardDef[] = [
  // Row 0 (0..8)
  {
    id: 'kg_adventuring_party',
    title: 'Adventuring Party',
    suit: 'coins',
    expansion: 'base',
    sheetIndex: 0,
    acquireMode: 'occupy',
    season: 'passive',
    rulesText:
      'All your cards are Pathfinders: after a journey they go to your discard pile and come back later. Your cards on the map can go on a journey too.',
  },
  {
    id: 'kg_monument_builders',
    title: 'Monument Builders',
    suit: 'coins',
    expansion: 'base',
    sheetIndex: 1,
    acquireMode: 'occupy',
    season: 'spring',
    rulesText:
      '1 Influence if you have a card in a council. With a card in all three councils you may give this card up for 2 more.',
  },
  {
    id: 'kg_tin_crowns',
    title: 'Tin Crowns',
    suit: 'coins',
    expansion: 'base',
    sheetIndex: 2,
    acquireMode: 'occupy',
    season: 'passive',
    rulesText:
      'Your Followers have 1 more vote if you are first in the turn order, and 2 more if you are not.',
  },
  {
    id: 'kg_mysterious_benefactor',
    title: 'Mysterious Benefactor',
    suit: 'coins',
    expansion: 'base',
    sheetIndex: 3,
    acquireMode: 'supply',
    season: 'passive',
    rulesText:
      'The next time your deck runs out, this card is given up instead of 1 of your hand size.',
  },
  {
    id: 'kg_white_watchtowers',
    title: 'White Watchtowers',
    suit: 'coins',
    expansion: 'base',
    sheetIndex: 4,
    acquireMode: 'occupy',
    season: 'passive',
    rulesText:
      'Your bids and your cards on Kingdom cards count 5 more. When your bid chooses first, you gain 1 Influence. But you cannot steal Kingdom cards.',
  },
  {
    id: 'kg_forgotten_palace',
    title: 'Forgotten Palace',
    suit: 'coins',
    expansion: 'base',
    sheetIndex: 5,
    acquireMode: 'occupy',
    season: 'spring',
    rulesText:
      'Burn one of your Tactics: 1 Lore for it, or 3 Lore if you have not used it up yet.',
  },
  {
    id: 'kg_the_beacon',
    title: 'The Beacon',
    suit: 'coins',
    expansion: 'base',
    sheetIndex: 6,
    acquireMode: 'instant',
    season: 'instant',
    rulesText:
      'Take the cheapest card of your Site of Power for free. Your bid card goes to your discard pile.',
  },
  {
    id: 'kg_endless_library',
    title: 'Endless Library',
    suit: 'coins',
    expansion: 'base',
    sheetIndex: 7,
    acquireMode: 'occupy',
    season: 'passive',
    rulesText:
      'Your cards that show exactly 1 Lore bring 2 on a journey.',
  },
  {
    id: 'kg_emboldened_brigands',
    title: 'Emboldened Brigands',
    suit: 'coins',
    expansion: 'base',
    sheetIndex: 8,
    acquireMode: 'occupy',
    season: 'passive',
    rulesText:
      'Your bid counts 3 more when you steal. Whenever anybody steals a Kingdom card, you gain 1 Influence.',
  },

  // Row 1 (9..17)
  {
    id: 'kg_midnight_court',
    title: 'Midnight Court',
    suit: 'coins',
    expansion: 'base',
    sheetIndex: 9,
    acquireMode: 'region',
    season: 'autumn',
    rulesText:
      'It lies on a region. Every autumn you may send one of your cards there to a council, besides your usual one.',
  },
  {
    id: 'kg_merchants_guild',
    title: 'Merchants’ Guild',
    suit: 'coins',
    expansion: 'base',
    sheetIndex: 10,
    acquireMode: 'location',
    season: 'passive',
    rulesText:
      'It stands on a place. Whenever anybody takes the reward of that place, you gain 1 Influence.',
  },
  {
    id: 'kg_glittering_caves',
    title: 'Glittering Caves',
    suit: 'coins',
    expansion: 'base',
    sheetIndex: 11,
    acquireMode: 'occupy',
    season: 'passive',
    rulesText:
      'A journey with a Pathfinder brings you 1 Influence and 1 more Lore.',
  },
  {
    id: 'kg_remote_bothies',
    title: 'Remote Bothies',
    suit: 'coins',
    expansion: 'base',
    sheetIndex: 12,
    acquireMode: 'occupy',
    season: 'spring',
    rulesText:
      'Gain 1 Lore. If you have no Lore at all, gain 1 Influence instead.',
  },
  {
    id: 'kg_forged_royal_pardons',
    title: 'Forged Royal Pardons',
    suit: 'coins',
    expansion: 'base',
    sheetIndex: 13,
    acquireMode: 'occupy',
    season: 'spring',
    rulesText:
      'Take any card from your discard pile into your hand.',
  },
  {
    id: 'kg_splendid_guard',
    title: 'Splendid Guard',
    suit: 'coins',
    expansion: 'base',
    sheetIndex: 14,
    acquireMode: 'occupy',
    season: 'passive',
    rulesText:
      'You can use the Kingdom’s Favour of your people once a year without holding it, and twice a year if you do hold it.',
  },
  {
    id: 'kg_abandoned_estate',
    title: 'Abandoned Estate',
    suit: 'coins',
    expansion: 'base',
    sheetIndex: 15,
    acquireMode: 'occupy',
    season: 'autumn',
    rulesText:
      'Take one of your cards out of a council: your hand size is 1 bigger for good. Then this card is gone.',
  },
  {
    id: 'kg_old_kings_signet',
    title: 'Old King’s Signet',
    suit: 'coins',
    expansion: 'base',
    sheetIndex: 16,
    acquireMode: 'occupy',
    season: 'passive',
    rulesText:
      'Your hand size is 1 bigger while you have it. When you win a battle in a region where your Heir stands, you gain 1 Influence.',
  },
  {
    id: 'kg_airship_docks',
    title: 'Airship Docks',
    suit: 'books',
    expansion: 'base',
    sheetIndex: 17,
    acquireMode: 'occupy',
    season: 'passive',
    rulesText:
      'Your cards that leave a council come back to your hand. Cards you send on a journey go under your deck.',
  },

  // Row 2 (18..26)
  {
    id: 'kg_rumours_in_dark',
    title: 'Rumours in the Dark',
    suit: 'books',
    expansion: 'base',
    sheetIndex: 18,
    acquireMode: 'occupy',
    season: 'spring',
    rulesText:
      'Choose any players, also yourself. Each of them puts the whole hand under the deck and draws as many new cards.',
  },
  {
    id: 'kg_clockwork_messengers',
    title: 'Clockwork Messengers',
    suit: 'books',
    expansion: 'base',
    sheetIndex: 19,
    acquireMode: 'occupy',
    season: 'spring',
    rulesText:
      'In spring and again in autumn: swap a hand card with one of your cards in a council or on a Kingdom card.',
  },
  {
    id: 'kg_book_true_names',
    title: 'Book of True Names',
    suit: 'books',
    expansion: 'base',
    sheetIndex: 20,
    acquireMode: 'occupy',
    season: 'day',
    rulesText:
      'Show everybody your hand. Rival cards in this battle with the same strength or of the same kind as one of your hand cards go back to their hands. Then this card is gone.',
  },
  {
    id: 'kg_old_kings_lantern',
    title: 'Old King’s Lantern',
    suit: 'books',
    expansion: 'base',
    sheetIndex: 21,
    acquireMode: 'occupy',
    season: 'day',
    rulesText:
      'Move any of your supporters from this battle to a region that has not fought yet, or take them back.',
  },
  {
    id: 'kg_the_innkeeper',
    title: 'The Innkeeper',
    suit: 'books',
    expansion: 'base',
    sheetIndex: 22,
    acquireMode: 'occupy',
    season: 'spring',
    rulesText:
      'Look at all hidden cards in one region. Then you may swap two of your own hidden cards.',
  },
  {
    id: 'kg_courtiers_diary',
    title: 'Courtier’s Diary',
    suit: 'books',
    expansion: 'base',
    sheetIndex: 23,
    acquireMode: 'occupy',
    season: 'autumn',
    rulesText:
      'Send one of your cards on the map to a council and throw out any cards there. Then this card is gone.',
  },
  {
    id: 'kg_the_boatman',
    title: 'The Boatman',
    suit: 'books',
    expansion: 'base',
    sheetIndex: 24,
    acquireMode: 'occupy',
    season: 'spring',
    rulesText:
      'Swap a hand card with one of your lost cards.',
  },
  {
    id: 'kg_old_enchantress',
    title: 'Old Enchantress',
    suit: 'books',
    expansion: 'base',
    sheetIndex: 25,
    acquireMode: 'occupy',
    season: 'spring',
    rulesText:
      'Burn this card: take up to two cards from the Great Road, each with a hand card on it.',
  },
  {
    id: 'kg_propaganda_advisor',
    title: 'Propaganda Advisor',
    suit: 'books',
    expansion: 'base',
    sheetIndex: 26,
    acquireMode: 'occupy',
    season: 'passive',
    rulesText:
      'At the start of every year you decide the whole turn order.',
  },

  // Row 3 (27..35)
  {
    id: 'kg_prototype_simulacrum',
    title: 'Prototype Simulacrum',
    suit: 'books',
    expansion: 'base',
    sheetIndex: 27,
    acquireMode: 'occupy',
    season: 'spring',
    rulesText:
      'Once a year you can use the Kingdom’s Favour of a rival people, in its season.',
  },
  {
    id: 'kg_shapeshifters_mirror',
    title: 'Shapeshifter’s Mirror',
    suit: 'books',
    expansion: 'base',
    sheetIndex: 28,
    acquireMode: 'occupy',
    season: 'day',
    rulesText:
      'One of your cards in this battle becomes a copy of any lost card until the end of the year. It keeps its own strength.',
  },
  {
    id: 'kg_sirens_pool',
    title: 'The Siren’s Pool',
    suit: 'books',
    expansion: 'base',
    sheetIndex: 29,
    acquireMode: 'occupy',
    season: 'spring',
    rulesText:
      'Choose a place and move any Heralds there. Then this card is gone.',
  },
  {
    id: 'kg_blue_hour_bell',
    title: 'Blue Hour Bell',
    suit: 'books',
    expansion: 'base',
    sheetIndex: 30,
    acquireMode: 'occupy',
    season: 'autumn',
    rulesText:
      'All your lost cards go on top of your deck or under it. Then this card is gone.',
  },
  {
    id: 'kg_unearthed_iron_gear',
    title: 'Unearthed Iron Gear',
    suit: 'books',
    expansion: 'base',
    sheetIndex: 31,
    acquireMode: 'occupy',
    season: 'autumn',
    rulesText:
      'Take one of your cards on the map back into your hand.',
  },
  {
    id: 'kg_old_kings_helm',
    title: 'Old King’s Helm',
    suit: 'books',
    expansion: 'base',
    sheetIndex: 32,
    acquireMode: 'occupy',
    season: 'passive',
    rulesText:
      'Your cards that are killed come back to your hand.',
  },
  {
    id: 'kg_old_kings_eye',
    title: 'Old King’s Eye',
    suit: 'books',
    expansion: 'base',
    sheetIndex: 33,
    acquireMode: 'supply',
    season: 'passive',
    rulesText:
      'When you take a card from the Great Road, you can also look at the next two cards of the Kingdom deck and take one of them.',
  },
  {
    id: 'kg_assassins_guild',
    title: 'Assassins’ Guild',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 34,
    acquireMode: 'occupy',
    season: 'passive',
    rulesText:
      'Your Heirs are Deadly and can Retreat, and you gain 1 Influence when one of them kills. But a rival Follower in the same battle kills your Heir.',
  },
  {
    id: 'kg_countryside_reservists',
    title: 'Countryside Reservists',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 35,
    acquireMode: 'occupy',
    season: 'autumn',
    rulesText:
      'Your Followers and Cavalry have Deploy. Every autumn: take a Follower from your discard pile into your hand.',
  },

  // Row 4 (36..44)
  {
    id: 'kg_engineers_workshop',
    title: 'Engineers’ Workshop',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 36,
    acquireMode: 'occupy',
    season: 'autumn',
    rulesText:
      'Your cards with Deploy can use it in spring too. Every autumn: put 1 Influence on one of your cards with Deploy on the map, so that it stays for another year.',
  },
  {
    id: 'kg_grand_tourney',
    title: 'Grand Tourney',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 37,
    acquireMode: 'occupy',
    season: 'spring',
    rulesText:
      'Everybody chooses a hand card secretly. Equal strengths are discarded. Of the others the strongest wins: it takes the reward of any place. Then this card is gone.',
  },
  {
    id: 'kg_the_great_wing',
    title: 'The Great Wing',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 38,
    acquireMode: 'occupy',
    season: 'passive',
    rulesText:
      'Your Heirs have Flank.',
  },
  {
    id: 'kg_hidden_lanes',
    title: 'Hidden Lanes',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 39,
    acquireMode: 'occupy',
    season: 'day',
    rulesText:
      'Swap one of your cards in this battle with one of your cards in a council or on a Kingdom card.',
  },
  {
    id: 'kg_siege_commander',
    title: 'Siege Commander',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 40,
    acquireMode: 'occupy',
    season: 'passive',
    rulesText:
      'Your Heirs have Deploy. When one of them is killed, it comes back to your hand and this card is gone.',
  },
  {
    id: 'kg_mustering_banner',
    title: 'Mustering Banner',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 41,
    acquireMode: 'occupy',
    season: 'autumn',
    rulesText:
      'Up to two of your supporters come back to you, from the map or from the lost pile.',
  },
  {
    id: 'kg_ruined_citadel',
    title: 'Ruined Citadel',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 42,
    acquireMode: 'region',
    season: 'passive',
    rulesText:
      'It lies on a region for this year. The strength of your rivals there counts only half, rounded up.',
  },
  {
    id: 'kg_smugglers_pass',
    title: 'Smuggler’s Pass',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 43,
    acquireMode: 'occupy',
    season: 'day',
    rulesText:
      'One of your cards in this battle can Retreat. When it does, you may send it on a journey at once.',
  },
  {
    id: 'kg_swansong_horn',
    title: 'Swansong Horn',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 44,
    acquireMode: 'occupy',
    season: 'day',
    rulesText:
      'One of your cards in this battle can Ambush.',
  },

  // Row 5 (45..50)
  {
    id: 'kg_sword_that_slept',
    title: 'The Sword That Slept',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 45,
    acquireMode: 'occupy',
    season: 'day',
    rulesText:
      '5 more strength for you in this battle. Then this card is gone, and your card on it goes to your discard pile.',
  },
  {
    id: 'kg_cracked_sundial',
    title: 'Cracked Sundial',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 46,
    acquireMode: 'occupy',
    season: 'spring',
    rulesText:
      'Put it on a region: this year the battles there have no Day and no Night, only the strength counts. Your card on it goes to your discard pile.',
  },
  {
    id: 'kg_curious_ring',
    title: 'Curious Ring',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 47,
    acquireMode: 'occupy',
    season: 'autumn',
    rulesText:
      'One of your used-up Tactics is fresh again. Then this card is gone, and your card on it goes to your discard pile.',
  },
  {
    id: 'kg_poisoners_ball',
    title: 'Poisoner’s Ball',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 48,
    acquireMode: 'region',
    season: 'passive',
    rulesText:
      'It lies on a region for this year. The cards of your rivals there lose everything that is printed on them except strength and kind.',
  },
  {
    id: 'kg_old_kings_spear',
    title: 'Old King’s Spear',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 49,
    acquireMode: 'occupy',
    season: 'day',
    rulesText:
      'One of your cards in this battle is Deadly. Then this card is gone, and your card on it goes to your discard pile.',
  },
  {
    id: 'kg_old_kings_shield',
    title: 'Old King’s Shield',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 50,
    acquireMode: 'occupy',
    season: 'day',
    rulesText:
      'One of your cards in this battle is Resilient until the battle is over. Then this card is gone.',
  },
];

// All 15 Wild Kingdom Expansion Cards (4x4 wild_kingdom_cards.webp indices 0..14)
export const WILD_KINGDOM_CARDS: KingdomCardDef[] = [
  {
    id: 'wkg_once_crown_found',
    title: 'The Once Crown, Found',
    suit: 'coins',
    expansion: 'wild',
    sheetIndex: 0,
    acquireMode: 'occupy',
    season: 'passive',
    rulesText:
      'At the end of the game it is worth 3 Influence, and you win a tie for the crown.',
  },
  {
    id: 'wkg_a_last_gift',
    title: 'A Last Gift',
    suit: 'coins',
    expansion: 'wild',
    sheetIndex: 1,
    acquireMode: 'instant',
    season: 'instant',
    rulesText:
      'Your hand size is 2 bigger for good. Your bid card is burned: it never comes back.',
  },
  {
    id: 'wkg_golden_caravan',
    title: 'The Golden Caravan',
    suit: 'coins',
    expansion: 'wild',
    sheetIndex: 2,
    acquireMode: 'location',
    season: 'passive',
    rulesText:
      'It stands on a place. When you take the reward there, you gain 2 more Influence and the caravan moves on to the next place. A rival who takes it gains 1 more.',
  },
  {
    id: 'wkg_a_dread_deal',
    title: 'A Dread Deal',
    suit: 'coins',
    expansion: 'wild',
    sheetIndex: 3,
    acquireMode: 'occupy',
    season: 'winter',
    rulesText:
      'Every winter your lost cards are burned for good and you gain 2 Lore. If you have no lost card, this card is gone.',
  },
  {
    id: 'wkg_the_sun_vault',
    title: 'The Sun Vault',
    suit: 'coins',
    expansion: 'wild',
    sheetIndex: 4,
    acquireMode: 'instant',
    season: 'instant',
    rulesText:
      'Gain 7 Influence minus the number of this year. Your bid card is burned: it never comes back.',
  },
  {
    id: 'wkg_islands_in_sky',
    title: 'Islands in the Sky',
    suit: 'books',
    expansion: 'wild',
    sheetIndex: 5,
    acquireMode: 'supply',
    season: 'passive',
    rulesText:
      'You can hold any number of Kingdom cards. Those beyond your usual spaces need no card on them, and they are guarded with strength 10.',
  },
  {
    id: 'wkg_unnatural_abundance',
    title: 'Unnatural Abundance',
    suit: 'books',
    expansion: 'wild',
    sheetIndex: 6,
    acquireMode: 'occupy',
    season: 'spring',
    rulesText:
      'This year no Herald brings Influence, but all other Influence is doubled. Then this card is gone.',
  },
  {
    id: 'wkg_odd_arrivals',
    title: 'Odd Arrivals at Court',
    suit: 'books',
    expansion: 'wild',
    sheetIndex: 7,
    acquireMode: 'occupy',
    season: 'spring',
    rulesText:
      'Move any cards and markers in the councils to other councils, also those of your rivals.',
  },
  {
    id: 'wkg_binding_stone',
    title: 'Binding Stone',
    suit: 'books',
    expansion: 'wild',
    sheetIndex: 8,
    acquireMode: 'occupy',
    season: 'passive',
    rulesText:
      'You can also buy cards from the Sites of Power of your rivals. They fight for you from then on.',
  },
  {
    id: 'wkg_the_laboratory',
    title: 'The Laboratory',
    suit: 'books',
    expansion: 'wild',
    sheetIndex: 9,
    acquireMode: 'occupy',
    season: 'autumn',
    rulesText:
      'Take any lost card into your hand, also one of a rival. It is yours for the rest of the game.',
  },
  {
    id: 'wkg_the_wyrm',
    title: 'The Wyrm',
    suit: 'swords',
    expansion: 'wild',
    sheetIndex: 10,
    acquireMode: 'occupy',
    season: 'winter',
    rulesText:
      'Your Herald adds 5 strength to the first battle in its region. But every winter your supporters on the map are burned: they never come back.',
  },
  {
    id: 'wkg_blood_seeking_box',
    title: 'Blood Seeking Box',
    suit: 'swords',
    expansion: 'wild',
    sheetIndex: 11,
    acquireMode: 'occupy',
    season: 'passive',
    rulesText:
      'Whenever cards are killed in a battle, you gain 1 Influence and 1 Lore.',
  },
  {
    id: 'wkg_arrows_bright_true',
    title: 'Arrows, Bright & True',
    suit: 'swords',
    expansion: 'wild',
    sheetIndex: 12,
    acquireMode: 'occupy',
    season: 'spring',
    rulesText:
      'This year no card is Resilient: killed cards are lost.',
  },
  {
    id: 'wkg_sudden_eclipse',
    title: 'Sudden Eclipse',
    suit: 'swords',
    expansion: 'wild',
    sheetIndex: 13,
    acquireMode: 'region',
    season: 'autumn',
    rulesText:
      'It lies on a region for this year. In summer the places there bring no reward. In autumn you take the reward of one of them.',
  },
  {
    id: 'wkg_velvet_auction_room',
    title: 'Velvet Auction Room',
    suit: 'swords',
    expansion: 'wild',
    sheetIndex: 14,
    acquireMode: 'occupy',
    season: 'autumn',
    rulesText:
      'Give a rival 1 Influence and 1 Lore and take one of their used-up Tactics. It is fresh again, and it is yours.',
  },
];

export const ALL_KINGDOM_CARDS: Record<string, KingdomCardDef> = {};
for (const c of [...BASE_KINGDOM_CARDS, ...WILD_KINGDOM_CARDS]) {
  ALL_KINGDOM_CARDS[c.id] = c;
}

export function getFactionBasicDeckIds(faction: FactionId): {
  heirId: string;
  deckIds: string[];
  siteCardIds: string[];
  siteHqIds: string[];
  tacticIds: string[];
} {
  const allFac = Object.values(FACTION_CARDS).filter(
    (c) => c.faction === faction,
  );
  const heir = allFac.find((c) => c.startsInHand)!;
  const deckIds = allFac
    .filter((c) => !c.startsInHand && !c.loreCost)
    .map((c) => c.id);
  const siteCardIds = allFac.filter((c) => !!c.loreCost).map((c) => c.id);
  const siteHqIds = Object.values(HQ_CARDS)
    .filter((h) => h.faction === faction)
    .map((h) => h.id);
  const tacticIds = Object.values(TACTICS)
    .filter((t) => t.faction === faction)
    .map((t) => t.id);
  return {
    heirId: heir.id,
    deckIds,
    siteCardIds,
    siteHqIds,
    tacticIds,
  };
}
