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
  TacticDef,
  Trait,
} from './types';

export const ASSET_BASE = '/assets/old-kings-crown';

export const FACTIONS: Record<FactionId, FactionInfo> = {
  nobility: {
    id: 'nobility',
    name: 'The Nobility',
    shortName: 'Nobility',
    color: '#2c62b8',
    accent: '#f0c45a',
    tagline: 'Ancient lineage, fortified keeps, and command of the Councils.',
    favourTitle: 'Regal Guard',
    favourSeason: 'spring',
    favourText:
      'Spring: Choose one — Gain 1 Influence, OR for the rest of the Round, your Heirs gain Resilient.',
    cardSheet: `${ASSET_BASE}/sliced/nobility_cards`,
    playerBoard: `${ASSET_BASE}/pboard_nobility.webp`,
  },
  uprising: {
    id: 'uprising',
    name: 'The Uprising',
    shortName: 'Uprising',
    color: '#9e262b',
    accent: '#f2b866',
    tagline: 'Subterfuge, sabotage, black powder ploys, and street ambushes.',
    favourTitle: 'Spy Network',
    favourSeason: 'spring',
    favourText:
      'Spring: Look at all face-down cards in a Region. You may swap one of your face-down Region cards with an Occupying card or a card from your Hand.',
    cardSheet: `${ASSET_BASE}/sliced/uprising_cards`,
    playerBoard: `${ASSET_BASE}/pboard_uprising.webp`,
  },
  clans: {
    id: 'clans',
    name: 'The Clans',
    shortName: 'Clans',
    color: '#0f827c',
    accent: '#e8d07a',
    tagline: 'Swift sea-raiders, Flanking warbands, and sagas of the North Sky.',
    favourTitle: 'Prophet of the Waves',
    favourSeason: 'day',
    favourText:
      'Day: Move your Herald to a Location in the current Region. Move up to two of your Supporters from other Regions to the current Region.',
    cardSheet: `${ASSET_BASE}/sliced/clans_cards`,
    playerBoard: `${ASSET_BASE}/pboard_clans.webp`,
  },
  gathering: {
    id: 'gathering',
    name: 'The Gathering',
    shortName: 'Gathering',
    color: '#7a2988',
    accent: '#e6b8f5',
    tagline: 'Esoteric rites, whispered true names, and power drawn from the Lost.',
    favourTitle: 'Herald of the Moon',
    favourSeason: 'autumn',
    favourText:
      'Autumn: Move one of your Active cards in the Region where your Herald is to your Hand.',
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
      '+1 Influence. Optional: Govern with 1 Active or Hand card; if you do, discard all other cards at that Council.',
  },
  wilderness: {
    id: 'wilderness',
    region: 'highlands',
    name: 'Wilderness',
    baseInfluence: 1,
    rewardText:
      '+1 Influence. Optional: Journey with 1 card that is Active or in your Hand.',
  },
  harvest_field: {
    id: 'harvest_field',
    region: 'plateau',
    name: 'Harvest Field',
    baseInfluence: 1,
    rewardText:
      '+1 Influence & Claim the Kingdom’s Favour (set to III uses).',
  },
  battlefield: {
    id: 'battlefield',
    region: 'plateau',
    name: 'Battlefield',
    baseInfluence: 2,
    rewardText: '+2 Influence.',
  },
  shrine: {
    id: 'shrine',
    region: 'lowlands',
    name: 'Shrine',
    baseInfluence: 1,
    rewardText:
      '+1 Influence. Optional: Move up to 3 Active and/or Hand cards to the bottom of your Deck.',
  },
  necropolis: {
    id: 'necropolis',
    region: 'lowlands',
    name: 'Necropolis',
    baseInfluence: 1,
    rewardText:
      '+1 Influence. Shuffle your Discard Pile into your Deck and draw up to 3 cards (up to Hand Size); you may discard any Hand cards.',
  },
};

export const LOCATION_ORDER: LocationId[] = [
  'castle',
  'wilderness',
  'harvest_field',
  'battlefield',
  'shrine',
  'necropolis',
];

export const COUNCIL_INFO: Record<
  CouncilId,
  { id: CouncilId; name: string; suit: 'coins' | 'books' | 'swords'; season: string; text: string }
> = {
  relics: {
    id: 'relics',
    name: 'Council of Relics',
    suit: 'coins',
    season: 'Summer (Herald)',
    text: 'When resolving your Herald Reward, for each Vote card you discard from here, gain +1 Influence per Vote on it.',
  },
  secrets: {
    id: 'secrets',
    name: 'Council of Secrets',
    suit: 'books',
    season: 'Autumn Action',
    text: 'Autumn: Place Faction Markers on Locations equal to your Votes here. If a Location reaches 4+ of your markers, remove 4 to claim its non-Influence Location Reward.',
  },
  oaths: {
    id: 'oaths',
    name: 'Council of Oaths',
    suit: 'swords',
    season: 'Autumn Action',
    text: 'Autumn: Move 1 Supporter per Vote here from the Map and/or Lost Pile to your Player Board (+1 extra if you have the most Votes here).',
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
    rulesText: 'Day: Choose Ambush OR Retreat.',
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
    votes: 1,
    lore: 2,
    traits: [],
    commands: ['rally_two'],
    rulesText: 'Autumn: Rally (any two Active cards to your Hand).',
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
    votes: 1,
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
    votes: 1,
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
    votes: 1,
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
    votes: 1,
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
      'Night: Deadly. If there are any Active opponent Followers in the Clash, Eliminate this card.',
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
    traits: [],
    commands: ['flank'],
    rulesText: 'Day: Flank (move to another unresolved Region).',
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
    votes: 2,
    lore: 0,
    traits: ['resilient'],
    commands: ['deploy_1'],
    rulesText:
      'Autumn: Deploy (1) — Place 1 Influence from Reserve here to keep this card Active next Round.',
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
    votes: 2,
    lore: 0,
    traits: ['pathfinder', 'invulnerable'],
    commands: ['rally_self'],
    startsInHand: true,
    rulesText: 'Starts in Hand. Invulnerable, Pathfinder. Autumn: Rally (self).',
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
    lore: 1,
    traits: ['invulnerable'],
    commands: [],
    loreCost: 2,
    sheetIndex: 14,
    rulesText:
      'When this card is used to steal a Kingdom Card, treat the Occupying card as if its Strength is 0.',
  },
  {
    id: 'nobility_adv_high_court',
    faction: 'nobility',
    title: 'The High Court',
    strength: 5,
    archetype: 'trader',
    votes: 2,
    lore: 1,
    traits: ['resilient'],
    commands: [],
    loreCost: 3,
    sheetIndex: 15,
    rulesText: 'Autumn: If this card is in a Council, move it to another Council (+1 Influence if 3+ Votes there).',
  },
  {
    id: 'nobility_adv_queen_long_ago',
    faction: 'nobility',
    title: 'The Queen, Long Ago',
    strength: 10,
    archetype: 'heir',
    votes: 2,
    lore: 1,
    traits: ['pathfinder', 'invulnerable'],
    commands: ['rally_self'],
    loreCost: 4,
    sheetIndex: 16,
    rulesText:
      'When you acquire this card, Govern with up to three of your cards from the Lost Pile and/or Discard Pile into different Councils.',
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
      'Autumn: Deploy (1). If you have two or more Supporters in this card’s Region, place 1 Influence on this card (and gain 1 Influence when resolved).',
  },

  // Uprising (3 Advanced + 2 HQs = 5 Site of Power)
  {
    id: 'uprising_adv_arch_agitant',
    faction: 'uprising',
    title: 'Arch Agitant',
    strength: 11,
    archetype: 'champion',
    votes: 1,
    lore: 2,
    traits: ['invulnerable'],
    commands: [],
    loreCost: 2,
    sheetIndex: 14,
    rulesText:
      'When this card is used to steal a Kingdom Card, treat the Occupying card as if its Strength is 0.',
  },
  {
    id: 'uprising_adv_black_powder',
    faction: 'uprising',
    title: 'Black Powder Ploy',
    strength: 5,
    archetype: 'agent',
    votes: 0,
    lore: 0,
    traits: ['resilient'],
    commands: [],
    loreCost: 3,
    sheetIndex: 15,
    rulesText:
      'Night: Eliminate all opponent Heirs and Captains in the current Clash (even Invulnerable Heirs? Respects Invulnerable on non-Captains; Captains are Eliminated!). If at least one card was Eliminated, gain 1 Influence or 1 Lore.',
  },
  {
    id: 'uprising_adv_guerrilla',
    faction: 'uprising',
    title: 'Guerrilla Fighters',
    strength: 5,
    archetype: 'agent',
    votes: 1,
    lore: 0,
    traits: ['invulnerable'],
    commands: ['ambush'],
    loreCost: 5,
    sheetIndex: 16,
    rulesText:
      'Day: Ambush. While Active in a Clash, opponents’ non-Heir Faction Cards in the Region treat printed text/Traits/Commands as blank. Night: If an opponent Heir is Active here, Eliminate this card.',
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
      'When this card is used to steal a Kingdom Card, treat the Occupying card as if its Strength is 0.',
  },
  {
    id: 'clans_adv_raid_and_raze',
    faction: 'clans',
    title: 'Raid & Raze',
    strength: 3,
    archetype: 'cavalry',
    votes: 1,
    lore: 1,
    traits: ['resilient'],
    commands: ['flank', 'deadly'],
    loreCost: 3,
    sheetIndex: 15,
    rulesText:
      'Day: Flank; when this card Flanks, you may move any number of your Supporters from its current Region to the new Region. Night: Deadly.',
  },
  {
    id: 'clans_adv_riders_north_sky',
    faction: 'clans',
    title: 'Riders of the North Sky',
    strength: 11,
    archetype: 'cavalry',
    votes: 1,
    lore: 1,
    traits: [],
    commands: ['flank'],
    loreCost: 5,
    sheetIndex: 16,
    rulesText:
      'Day: Flank. When you win a Clash in a Region where this card is Active, before claiming rewards, gain +1 Influence.',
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
      'When this card is used to steal a Kingdom Card, treat the Occupying card as if its Strength is 0.',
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
      'Autumn: If this card is in a Council, place a Faction Marker on any Council (+1 Vote per marker). When removed from a Council, may go to Lost Pile.',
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
      'Day: Burn one of your cards in the Lost Pile to add its printed Strength, Traits, and Commands to this card until end of Round.',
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
      'If Active in the current Clash, the player with the lowest total Strength above 0 wins the Clash instead of the highest.',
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
      'Passive: Your Faction Cards with 0 printed Votes gain +1 Vote. Autumn: Move 1 Captain from Discard to Hand OR gain 1 Influence (do both if not 1st on Order Track).',
  },
  hq_the_syndicate: {
    id: 'hq_the_syndicate',
    faction: 'uprising',
    title: 'The Syndicate',
    loreCost: 2,
    season: 'passive',
    sheetIndex: 1,
    rulesText:
      'Passive: Whenever you acquire a Kingdom Card, place a Faction Marker (+1 Vote, max 2 per Council) on the Council matching its Suit.',
  },
  hq_moonshine_cove: {
    id: 'hq_moonshine_cove',
    faction: 'uprising',
    title: 'Moonshine Cove',
    loreCost: 2,
    season: 'autumn',
    sheetIndex: 2,
    rulesText:
      'Extra Kingdom Card slot. Autumn: Acquire a face-up Kingdom Card from the Great Road and Occupy it here with a Captain or Champion from Hand.',
  },
  hq_wandering_embassy: {
    id: 'hq_wandering_embassy',
    faction: 'clans',
    title: 'Wandering Embassy',
    loreCost: 2,
    season: 'day',
    sheetIndex: 3,
    rulesText:
      'Passive: Your Traders gain Flank; your cards removed from Councils may return to Hand. Day: Move an Active card with Flank into a Council.',
  },
  hq_new_havens_harbour: {
    id: 'hq_new_havens_harbour',
    faction: 'clans',
    title: 'New Havens Harbour',
    loreCost: 2,
    season: 'spring',
    sheetIndex: 4,
    rulesText:
      'Passive: All your cards gain Invulnerable. Spring: Move up to 2 of your Supporters from the Lost Pile to a Region.',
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
      'Enters with 3 markers. Day: Remove 1 marker to give an Active card in the Clash Ambush (remove a 2nd marker to Ambush from Discard Pile).',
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
      '2 uses. Spring: Remove 1 marker & choose a Region where you have a card/War Machine; opponents cannot add, swap, or move cards into it during its first Clash this Round.',
  },
  tac_witch_trial: {
    id: 'tac_witch_trial',
    faction: 'nobility',
    title: 'Witch Trial',
    season: 'autumn',
    sheetIndex: 1,
    rulesText:
      'Autumn: Choose a Council and discard all opponents’ cards there. Move any of your Council cards to the top of your Deck (+1 Lore each).',
  },
  tac_royal_seal: {
    id: 'tac_royal_seal',
    faction: 'nobility',
    title: 'Royal Seal',
    season: 'spring',
    sheetIndex: 2,
    rulesText:
      'Spring Bids: When Bids are revealed, immediately set all opponents’ Bidding Strength this Round to 0.',
  },
  tac_school_of_stones: {
    id: 'tac_school_of_stones',
    faction: 'nobility',
    title: 'School of the Stones',
    season: 'spring',
    sheetIndex: 3,
    rulesText:
      'Spring: This Round, each of your Supporters adds an extra +1 Strength, and your Supporters remain on their Regions in Winter instead of going to Lost.',
  },

  // Row 1: Uprising (4..7)
  tac_school_of_streets: {
    id: 'tac_school_of_streets',
    faction: 'uprising',
    title: 'School of the Streets',
    season: 'spring',
    sheetIndex: 4,
    rulesText:
      'Spring: Your Heirs gain Deadly this Round. Whenever any of your cards Eliminate 1+ cards this Round, gain +1 Influence and +1 Lore.',
  },
  tac_night_raids: {
    id: 'tac_night_raids',
    faction: 'uprising',
    title: 'Night Raids',
    season: 'spring',
    sheetIndex: 5,
    rulesText:
      'Spring: Each opponent discards a card from their Hand for each Kingdom Card you currently Occupy.',
  },
  tac_safehouses: {
    id: 'tac_safehouses',
    faction: 'uprising',
    title: 'Safehouses',
    season: 'day',
    setupMarkers: 3,
    sheetIndex: 6,
    rulesText:
      '3 uses. Day: Remove 1 marker to give one of your Active cards in the current Clash Retreat until end of Clash.',
  },
  tac_false_orders: {
    id: 'tac_false_orders',
    faction: 'uprising',
    title: 'False Orders',
    season: 'spring',
    sheetIndex: 7,
    rulesText:
      'Spring: For any opponent(s), swap the positions of two of their face-down Faction Cards next to Regions.',
  },

  // Row 2: Clans (8..11)
  tac_school_of_storms: {
    id: 'tac_school_of_storms',
    faction: 'clans',
    title: 'School of the Storms',
    season: 'spring',
    sheetIndex: 8,
    rulesText:
      'Spring: You place the Clash Markers this Round. When each Region resolves, gain +1 Influence if you have the most Supporters there and +1 Lore if you have the most Active cards there.',
  },
  tac_sea_lanes: {
    id: 'tac_sea_lanes',
    faction: 'clans',
    title: 'Sea Lanes',
    season: 'day',
    setupMarkers: 3,
    sheetIndex: 9,
    rulesText:
      '3 uses. Day: Remove 1 marker to give one of your Active Heirs, Captains, or War Machines in the current Region Flank for the Round.',
  },
  tac_river_runners: {
    id: 'tac_river_runners',
    faction: 'clans',
    title: 'River Runners',
    season: 'autumn',
    sheetIndex: 10,
    rulesText:
      'Autumn: Move an opponent’s Occupied Kingdom Card to your Player Board and Occupy it with a card from your Hand.',
  },
  tac_salt_toughness: {
    id: 'tac_salt_toughness',
    faction: 'clans',
    title: 'Salt Toughness',
    season: 'autumn',
    sheetIndex: 11,
    rulesText:
      'Autumn: Move any number of your Active and/or Discard Pile Faction Cards into your Hand (up to Hand Size).',
  },

  // Row 3: Gathering (12..15)
  tac_ritual_sacrifice: {
    id: 'tac_ritual_sacrifice',
    faction: 'gathering',
    title: 'Ritual Sacrifice',
    season: 'autumn',
    sheetIndex: 12,
    rulesText:
      'Autumn: Move up to 3 of your Active and/or Discard Pile cards to the Lost Pile (+1 Lore each). Then you may return 1 Discard card to Hand.',
  },
  tac_moonlit_foragers: {
    id: 'tac_moonlit_foragers',
    faction: 'gathering',
    title: 'Moonlit Foragers',
    season: 'spring',
    sheetIndex: 13,
    rulesText:
      'Spring: Look at up to 5 random cards from the Kingdom Discard (or Deck bottom if empty) and acquire 1 of them, Occupying it with a Hand card.',
  },
  tac_out_beyond_lights: {
    id: 'tac_out_beyond_lights',
    faction: 'gathering',
    title: 'Out Beyond the Lights',
    season: 'day',
    sheetIndex: 14,
    rulesText:
      'Day: Swap the positions of two of your Active (or placed Region) Faction Cards.',
  },
  tac_school_of_stars: {
    id: 'tac_school_of_stars',
    faction: 'gathering',
    title: 'School of the Stars',
    season: 'day',
    sheetIndex: 15,
    rulesText:
      'Day: Move 2 of your Supporters from the current Region to the Lost Pile to deploy 1 card from your Lost Pile directly into the current Clash!',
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
      'All your cards gain Pathfinder. Your Active cards may also be used to Journey as if in Hand.',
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
      'Spring: Gain 1 Influence if you have a card in any Council (+2 additional Influence and discard this card if you have a card in all 3 Councils).',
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
      'Your Followers gain +1 Vote if you are 1st on the Order Track, or +2 Votes if you are not 1st.',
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
      'Discard Bidding card; place in Supply. Next time you suffer Attrition, discard this instead of reducing Hand Size.',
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
      '+5 Strength to your Bidding and Occupying cards. Gain +1 Influence when resolving 1st Bid. You cannot steal Kingdom Cards.',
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
      'Spring: Burn one of your Tactics to gain 1 Lore (+2 additional Lore if it was Unexhausted).',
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
      'Instant on Bid: Discard your Bidding card and this card to acquire the lowest-cost card on your Site of Power for free!',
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
      'Your Faction Cards with exactly 1 printed Lore gain +1 additional Lore when Journeying.',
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
      '+3 Strength when attempting to steal Kingdom Cards. Gain +1 Influence whenever any Kingdom Card is stolen.',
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
      'Place on a Region (discard Bid card). Autumn: Govern with one of your Active cards in this Region.',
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
      'Place on a Location (discard Bid card). Whenever any player claims this Location Reward, you gain +1 Influence.',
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
      'Whenever you Journey with a Pathfinder card, gain +1 Influence and +1 additional Lore.',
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
      'Spring: If you have 0 Lore in Supply, gain +1 Influence; otherwise gain +1 Lore.',
  },
  {
    id: 'kg_forged_royal_pardons',
    title: 'Forged Royal Pardons',
    suit: 'coins',
    expansion: 'base',
    sheetIndex: 13,
    acquireMode: 'occupy',
    season: 'spring',
    rulesText: 'Spring: Move any 1 card from your Discard Pile to your Hand.',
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
      'You may activate your Kingdom’s Favour once per Round even without holding it (or twice if you do hold it).',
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
      'Autumn: Discard one of your cards from a Council to permanently increase your Hand Size by +1; then discard this card.',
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
      '+1 Hand Size while Occupied. Whenever you win a Clash in a Region where you have an Active Heir, gain +1 Influence.',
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
      'Cards removed from Councils return to your Hand. Cards you Journey with go to the bottom of your Deck instead of Lost.',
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
      'Spring: Cycle your Hand to the bottom of your Deck and draw the same number of fresh cards.',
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
      'Spring & Autumn: Swap a card in your Hand with one of your cards in a Council or Occupying a Kingdom Card.',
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
      'Day: Reveal your Hand; return all opponents’ cards in the current Clash matching any Strength or Archetype in your Hand to their Hands, then discard this card.',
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
      'Day: Move any of your Supporters in the current Region to another unresolved Region or back to your Player Board.',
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
      'Spring: Inspect face-down cards in a Region and optionally swap two of your face-down Region cards.',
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
      'Autumn: Move one of your Active cards into a Council and discard any opponent cards there; then discard this card.',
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
      'Spring: Swap a card in your Hand with one of your cards in the Lost Pile.',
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
      'Spring: Burn this card to acquire up to 2 face-up cards from the Great Road, Occupying them from Hand.',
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
      'At Start of the Year when adjusting the Order Track, you always take 1st position regardless of Influence.',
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
      'Once per Round, copy an opponent’s Kingdom’s Favour bonus (+1 Influence or free Supporter reposition).',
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
      'Day: One of your Active cards in the current Clash copies the Traits & Commands of a card in the Lost Pile for this Round.',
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
      'Spring: Choose a Location and move all Heralds on the Map to that Location; then discard this card.',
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
      'Autumn: Move all your cards from the Lost Pile to the top of your Deck; then discard this card.',
  },
  {
    id: 'kg_unearthed_iron_gear',
    title: 'Unearthed Iron Gear',
    suit: 'books',
    expansion: 'base',
    sheetIndex: 31,
    acquireMode: 'occupy',
    season: 'autumn',
    rulesText: 'Autumn: Move one of your Active cards to your Hand.',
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
      'Whenever one of your cards is Eliminated, move it to your Hand instead of Lost/Discard.',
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
      'Discard Bid card; place in Supply (+1 Lore on acquire). Grants foresight of top Kingdom Deck cards.',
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
      'Your Heirs gain Deadly & Retreat (+1 Influence when Eliminating). Night: If an opponent Follower is Active in the Clash, Eliminate your Heir.',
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
      'Your Followers & Cavalry gain Deploy (1). Autumn: Return 1 Follower from your Discard Pile to Hand.',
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
      'Autumn: Place 1 extra Influence on one of your Active cards with Deploy (and gain +1 Influence).',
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
      'Spring: Hold a Tourney comparing highest Hand cards; unique highest Strength claims +2 Influence! Discard this card.',
  },
  {
    id: 'kg_the_great_wing',
    title: 'The Great Wing',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 38,
    acquireMode: 'occupy',
    season: 'passive',
    rulesText: 'Your Heirs gain Flank.',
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
      'Day: Swap one of your Active cards in the current Clash with one of your cards in a Council or Occupying a Kingdom Card.',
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
      'Your Heirs gain Deploy (1). If your Heir is Eliminated, return it to Hand and discard this card.',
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
      'Autumn: Move up to 2 of your Supporters from the Map and/or Lost Pile to your Player Board.',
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
      'Place on a Region (discard Bid card). All opponents’ total Strength in this Region is halved (rounded up) this Round; discard in Winter.',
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
      'Day: Give one of your Active cards in the current Clash Retreat; when it Retreats, you may immediately Journey with it!',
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
      'Day: Choose one of your Active cards in the current Clash; it gains Ambush until end of Clash.',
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
      'Day: Gain +5 Strength in the current Clash; then discard this card and its Occupying card.',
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
      'Spring: Move this card onto a Region (discard Occupying card) to skip Day & Night Steps in that Region this Round!',
  },
  {
    id: 'kg_curious_ring',
    title: 'Curious Ring',
    suit: 'swords',
    expansion: 'base',
    sheetIndex: 47,
    acquireMode: 'occupy',
    season: 'spring',
    rulesText:
      'Spring: Unexhaust one of your Exhausted Tactics (resetting its setup markers); discard this card and its Occupying card.',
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
      'Place on a Region (discard Bid card). Opponents’ cards in this Region treat printed Traits, Commands & text as blank this Round.',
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
      'Day: Give one of your Active cards in the current Clash Deadly; discard this card and its Occupying card.',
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
      'Day: Give one of your Active cards in the current Clash Invulnerable; discard this card.',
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
      'End of Game: Gain +3 Influence before final tally, and automatically win any tie for highest Influence!',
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
      'Instant on Bid: Burn your Bidding card to permanently increase your Hand Size by +2! Discard this card.',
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
      'Place on a Location (discard Bid card). Gain +2 Influence when you claim it (then it Travels to next Location); opponents claiming it gain +1 Influence.',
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
      'Winter: Burn all cards in your Lost Pile; if at least 1 card was Burned, gain +2 Lore (else discard this card).',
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
      'Instant on Bid: Burn your Bidding card to immediately gain (7 minus current Round) Influence! Discard this card.',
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
      'Place in Supply (discard Bid card). You may hold extra Occupied Kingdom Cards protected at Strength 10!',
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
      'Spring: This Round, no Herald Rewards may be claimed, and all other Influence gained is DOUBLED! Discard this card.',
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
      'Spring: Move all opponent Council cards out of your best Council into another Council.',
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
      'You may spend Lore to buy Advanced Faction Cards from opponents’ Sites of Power as permanent Allies!',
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
      'Autumn: Claim any 1 card from your Lost Pile directly into your Hand.',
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
      'Your Herald adds +5 Strength to the first Clash in its Region! Winter: Burn your Supporters remaining on the Map.',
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
      'Whenever 1 or more cards are Eliminated in a Clash, gain +1 Influence and +1 Lore.',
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
      'Spring: For the rest of the Round, all printed and gained Resilient Traits are blanked.',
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
      'Place on a Region (discard Bid card). Location Rewards in this Region are blanked during Summer; in Autumn you claim a Location Reward here!',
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
      'Autumn: Pay 1 Influence and 1 Lore to an opponent to steal one of their Exhausted Tactics and Unexhaust it!',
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
