import type {
  CharacterDef,
  CultRitualCard,
  Faction,
  JourneyType,
  MapNode,
  NavColor,
  NavEffect,
  NavigationCard,
  RoleId,
} from './types';

export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 11;
export const STARTING_GUNS = 3;

/** Animals only: a flag or a tentacle would look like a hint about somebody's team. */
export const CREW_AVATARS = [
  { id: 'parrot', label: 'Parrot', emoji: '🦜' },
  { id: 'crab', label: 'Crab', emoji: '🦀' },
  { id: 'turtle', label: 'Turtle', emoji: '🐢' },
  { id: 'whale', label: 'Whale', emoji: '🐋' },
  { id: 'penguin', label: 'Penguin', emoji: '🐧' },
  { id: 'cat', label: 'Ship’s cat', emoji: '🐈' },
  { id: 'duck', label: 'Duck', emoji: '🦆' },
  { id: 'shark', label: 'Shark', emoji: '🦈' },
  { id: 'puffer', label: 'Pufferfish', emoji: '🐡' },
  { id: 'flamingo', label: 'Flamingo', emoji: '🦩' },
  { id: 'monkey', label: 'Monkey', emoji: '🐒' },
] as const;

export const DEFAULT_AI_NAMES = [
  'Blackbeard',
  'Anne Bonny',
  'Calico Jack',
  'Ching Shih',
  'Black Bart',
  'Grace O’Malley',
  'Stede Bonnet',
  'Mary Read',
  'Henry Morgan',
  'Vane',
  'Davy Jones',
];

export const FACTION_META: Record<
  Faction,
  { name: string; plural: string; team: string; destination: string; color: string; bg: string; summary: string }
> = {
  sailor: {
    name: 'Sailor',
    plural: 'Sailors',
    team: 'The sailors',
    destination: 'Bluewater Bay',
    color: '#38bdf8',
    bg: 'rgba(14, 116, 144, 0.28)',
    summary: 'Win when the ship reaches Bluewater Bay in the east. They want blue cards, and nobody knows who they are.',
  },
  pirate: {
    name: 'Pirate',
    plural: 'Pirates',
    team: 'The pirates',
    destination: 'Crimson Cove',
    color: '#f87171',
    bg: 'rgba(185, 28, 28, 0.28)',
    summary: 'Win when the ship reaches Crimson Cove in the west. They want red cards, and they know each other.',
  },
  cult: {
    name: 'Cult member',
    plural: 'Cult of the Kraken',
    team: 'The cult',
    destination: 'the Kraken',
    color: '#facc15',
    bg: 'rgba(161, 98, 7, 0.3)',
    summary: 'Wins when the ship reaches the Kraken in the north, or when the cult leader is fed to it. They want yellow cards.',
  },
};

export const ROLE_META: Record<RoleId, { name: string; faction: Faction; description: string }> = {
  sailor: {
    name: 'Sailor',
    faction: 'sailor',
    description: 'Get the ship to Bluewater Bay in the east. You know nobody’s team, so watch what everyone does.',
  },
  pirate: {
    name: 'Pirate',
    faction: 'pirate',
    description: 'Get the ship to Crimson Cove in the west. Pretend to be a sailor.',
  },
  cult_leader: {
    name: 'Cult leader',
    faction: 'cult',
    description: 'You win if the ship reaches the Kraken in the north, and also if a captain feeds YOU to the Kraken. Yellow cards let you do something in secret.',
  },
  cultist: {
    name: 'Cultist',
    faction: 'cult',
    description: 'Get the ship to the Kraken in the north, or talk a captain into feeding your cult leader to it.',
  },
};

/** Official Funtails mutiny gun thresholds by total starting player count. */
export function getMutinyThreshold(playerCount: number): number {
  if (playerCount <= 7) return 3;
  if (playerCount <= 9) return 4;
  return 5;
}

/**
 * Official Funtails role composition for 5–11 players.
 * For 5 players, prepares 3 Sailors + 2 Pirates, removes 1 at random unseen, then adds 1 Cult Leader
 * (yielding either 3S/1P/1CL or 2S/2P/1CL).
 */
export function buildRolePool(playerCount: number, rngNext: () => number): RoleId[] {
  if (playerCount === 5) {
    const bag: RoleId[] = ['sailor', 'sailor', 'sailor', 'pirate', 'pirate'];
    const removeIdx = Math.floor(rngNext() * bag.length);
    bag.splice(removeIdx, 1);
    bag.push('cult_leader');
    return bag;
  }
  const { sailors, pirates, cultists } = CREWS[Math.min(11, Math.max(6, playerCount))];
  const pool: RoleId[] = [];
  for (let i = 0; i < sailors; i++) pool.push('sailor');
  for (let i = 0; i < pirates; i++) pool.push('pirate');
  pool.push('cult_leader');
  for (let i = 0; i < cultists; i++) pool.push('cultist');
  return pool;
}

const CREWS: Record<number, { sailors: number; pirates: number; cultists: number }> = {
  6: { sailors: 3, pirates: 2, cultists: 0 },
  7: { sailors: 4, pirates: 2, cultists: 0 },
  8: { sailors: 4, pirates: 3, cultists: 0 },
  9: { sailors: 5, pirates: 3, cultists: 0 },
  10: { sailors: 5, pirates: 4, cultists: 0 },
  11: { sailors: 5, pirates: 4, cultists: 1 },
};

/** The same as numbers. With five players one of the five team cards stays in the box, and nobody knows which. */
export function crewOf(playerCount: number): Record<Faction, number> {
  if (playerCount === 5) return { sailor: 2.4, pirate: 1.6, cult: 1 };
  const { sailors, pirates, cultists } = CREWS[Math.min(11, Math.max(6, playerCount))];
  return { sailor: sailors, pirate: pirates, cult: 1 + cultists };
}

/** How many of each team are on board. Everybody may know this. */
export function teamCounts(playerCount: number): { sailors: string; pirates: string; cult: string } {
  if (playerCount === 5) return { sailors: '2 or 3 sailors', pirates: '1 or 2 pirates', cult: '1 cult leader' };
  const { sailors, pirates, cultists } = CREWS[Math.min(11, Math.max(6, playerCount))];
  return { sailors: `${sailors} sailors`, pirates: `${pirates} pirates`, cult: cultists ? '1 cult leader and 1 cultist' : '1 cult leader' };
}

/** `brief` finishes the sentence "The card: …". `card` is what stands on the card itself. */
export const NAV_EFFECT_INFO: Record<NavEffect, { title: string; short: string; brief: string; card: string; description: string }> = {
  drunk: {
    title: 'Drunk captain',
    short: 'Drunk',
    brief: 'the captain is drunk and loses the job.',
    card: 'The captain loses the job.',
    description: 'The captain had too much rum. Whoever has finished the fewest rounds as captain takes over. If several are equal, it is the first of them after the old captain in the crew list.',
  },
  disarmed: {
    title: 'Disarmed',
    short: 'Disarmed',
    brief: 'the navigator loses a gun.',
    card: 'The navigator loses a gun.',
    description: 'The navigator loses a gun.',
  },
  armed: {
    title: 'Armed',
    short: 'Armed',
    brief: 'the navigator gets a gun.',
    card: 'The navigator gets a gun.',
    description: 'The navigator gets a gun.',
  },
  mermaid: {
    title: 'Mermaid',
    short: 'Mermaid',
    brief: 'somebody sees which cards were thrown away.',
    card: 'Somebody sees the last cards that were thrown away.',
    description: 'The captain picks another player. They secretly see the last three cards that were thrown away.',
  },
  telescope: {
    title: 'Telescope',
    short: 'Telescope',
    brief: 'somebody sees the next card.',
    card: 'Somebody secretly sees the next card.',
    description: 'The captain picks another player. They secretly see the next card and may throw it away.',
  },
  cult_uprising: {
    title: 'Cult ritual',
    short: 'Ritual',
    brief: 'the cult leader performs a ritual.',
    card: 'The cult leader does something in secret.',
    description: 'The cult leader secretly recruits a player, hides three guns, or finds out the crew’s teams.',
  },
};

/** `brief` is what happens on that space. `tiny` has to fit on one line, big enough to read from the sofa. */
export const MAP_ACTION_INFO = {
  none: {
    title: 'Open sea',
    short: 'Open sea',
    brief: 'Nothing happens here.',
    tiny: 'Nothing happens there',
    description: 'Nothing happens here.',
  },
  cabin_search: {
    title: 'Cabin search',
    short: 'Cabin search',
    brief: 'The captain secretly sees one player’s team.',
    tiny: 'The captain sees one team',
    description: 'The captain secretly sees one player’s team. The cult can’t recruit that player any more.',
  },
  flogging: {
    title: 'Flogging',
    short: 'Flogging',
    brief: 'Everybody learns one team that a player is NOT on.',
    tiny: 'Shows who somebody is NOT',
    description: 'The captain picks a player and blindly turns over one of two cards. It shows a team that player is NOT on, and it is always true. The cult can’t recruit them any more.',
  },
  off_with_tongue: {
    title: 'Silence',
    short: 'Silence',
    brief: 'The captain silences one player.',
    tiny: 'One player must be silent',
    description: 'The captain picks a player, who may not talk any more and can never be captain again. Hands and faces are allowed, and they still vote and steer.',
  },
  feed_the_kraken: {
    title: 'Feed the Kraken',
    short: 'Feed the Kraken',
    brief: 'The captain throws somebody to the Kraken.',
    tiny: 'It eats one player',
    description: 'The captain has to throw another player to the Kraken. If it is the cult leader, the cult wins at once.',
  },
} as const;

/**
 * Official 23-card Navigation Deck (Long Journey) and 19-card Quick Journey Deck.
 * Quick Journey removes: 1 Yellow Cult Uprising, 1 Blue Drunk, 2 Red Armed.
 */
export function buildNavigationDeck(journey: JourneyType): NavigationCard[] {
  const specs: Array<{ color: NavColor; effect: NavEffect; count: number }> = [
    { color: 'blue', effect: 'drunk', count: journey === 'quick' ? 3 : 4 },
    { color: 'blue', effect: 'disarmed', count: 2 },
    { color: 'yellow', effect: 'cult_uprising', count: journey === 'quick' ? 5 : 6 },
    { color: 'red', effect: 'drunk', count: 5 },
    { color: 'red', effect: 'mermaid', count: 2 },
    { color: 'red', effect: 'telescope', count: 2 },
    { color: 'red', effect: 'armed', count: journey === 'quick' ? 0 : 2 },
  ];

  const cards: NavigationCard[] = [];
  let seq = 1;
  for (const spec of specs) {
    const info = NAV_EFFECT_INFO[spec.effect];
    for (let i = 0; i < spec.count; i++) {
      cards.push({
        id: `nav_${spec.color}_${spec.effect}_${seq++}`,
        color: spec.color,
        effect: spec.effect,
        title: `${spec.color === 'blue' ? 'Blue' : spec.color === 'red' ? 'Red' : 'Yellow'}: ${info.short.toLowerCase()}`,
        description: info.description,
      });
    }
  }
  return cards;
}

/** Official 5-card Cult Ritual Deck: 3x Conversion, 1x Cult's Guns Stash, 1x Cult Cabin Search. */
export function buildCultRitualDeck(): CultRitualCard[] {
  return [
    {
      id: 'ritual_conv_1',
      type: 'conversion',
      title: 'A new follower',
      description: 'The cult leader secretly recruits one player.',
    },
    {
      id: 'ritual_conv_2',
      type: 'conversion',
      title: 'A new follower',
      description: 'The cult leader secretly recruits one player.',
    },
    {
      id: 'ritual_conv_3',
      type: 'conversion',
      title: 'A new follower',
      description: 'The cult leader secretly recruits one player.',
    },
    {
      id: 'ritual_guns',
      type: 'guns_stash',
      title: 'Hidden guns',
      description: 'The cult leader secretly hands out three guns.',
    },
    {
      id: 'ritual_search',
      type: 'cult_cabin_search',
      title: 'The cult searches',
      description: 'The cult leader secretly sees the teams of the captain, the lieutenant and the navigator.',
    },
  ];
}

export const CHARACTER_CATALOG: readonly CharacterDef[] = [
  {
    id: 'bosun',
    name: 'Bosun',
    title: 'Swap Officers',
    timing: 'Before Navigation Draw (during Mutiny)',
    description: 'Once per voyage, swap the Lieutenant and Navigator badges before the crew sails.',
  },
  {
    id: 'archivist',
    name: 'Archivist',
    title: 'Fresh Charts',
    timing: 'During Navigation Draft',
    description: 'Once per voyage, discard your 2 drawn navigation cards and draw 2 fresh ones.',
  },
  {
    id: 'chief_cook',
    name: 'Chief Cook',
    title: 'Spiced Rum',
    timing: 'During Mutiny',
    description: 'Once per voyage, force the current Captain to step down clockwise as if Drunk!',
  },
  {
    id: 'quartermaster',
    name: 'Quartermaster',
    title: 'Hidden Pistol',
    timing: 'Anytime before Mutiny',
    description: 'Once per voyage, claim +1 hidden Gun from your private locker.',
  },
  {
    id: 'lookout',
    name: 'Lookout',
    title: 'Crow’s Nest',
    timing: 'During Team Appointment',
    description: 'Once per voyage, secretly peek at the top card of the Navigation Deck.',
  },
  {
    id: 'agitator',
    name: 'Agitator',
    title: 'Rally Crew',
    timing: 'During Mutiny',
    description: 'Once per voyage, rally the crew: lower the Mutiny threshold by 1 gun this round!',
  },
];

/**
 * QUICK JOURNEY MAP (Recommended for 5–7 players)
 * Coordinates are percentage (0..100) aligned directly over board-voyage-hd.webp:
 * - South Starting Bay: (50, 82)
 * - West Crimson Cove (Pirates): (15, 49)
 * - North Kraken's Maw (Cult): (50, 17)
 * - East Bluewater Bay (Sailors): (85, 49)
 */
export const QUICK_JOURNEY_NODES: readonly MapNode[] = [
  {
    id: 'q_start',
    name: 'South Bay Anchorage',
    x: 50,
    y: 82,
    row: 0,
    action: 'none',
    edges: { red: 'q_1w', yellow: 'q_1c', blue: 'q_1e' },
  },
  // Row 1
  {
    id: 'q_1w',
    name: 'Port Shallows',
    x: 37,
    y: 70,
    row: 1,
    action: 'none',
    edges: { red: 'q_2ww', yellow: 'q_2w', blue: 'q_2c' },
  },
  {
    id: 'q_1c',
    name: 'Smuggler’s Drift',
    x: 50,
    y: 69,
    row: 1,
    action: 'cabin_search',
    edges: { red: 'q_2w', yellow: 'q_2c', blue: 'q_2e' },
  },
  {
    id: 'q_1e',
    name: 'Starboard Tradewinds',
    x: 63,
    y: 70,
    row: 1,
    action: 'none',
    edges: { red: 'q_2c', yellow: 'q_2e', blue: 'q_2ee' },
  },
  // Row 2
  {
    id: 'q_2ww',
    name: 'Red Reef',
    x: 26,
    y: 58,
    row: 2,
    action: 'flogging',
    edges: { red: 'q_3ww', yellow: 'q_3ww', blue: 'q_3w' },
  },
  {
    id: 'q_2w',
    name: 'Corsair Current',
    x: 38,
    y: 56,
    row: 2,
    action: 'cabin_search',
    edges: { red: 'q_3ww', yellow: 'q_3w', blue: 'q_3c' },
  },
  {
    id: 'q_2c',
    name: 'Whale Crossing',
    x: 50,
    y: 55,
    row: 2,
    action: 'flogging',
    edges: { red: 'q_3w', yellow: 'q_3c', blue: 'q_3e' },
  },
  {
    id: 'q_2e',
    name: 'Merchant Channel',
    x: 62,
    y: 56,
    row: 2,
    action: 'cabin_search',
    edges: { red: 'q_3c', yellow: 'q_3e', blue: 'q_3ee' },
  },
  {
    id: 'q_2ee',
    name: 'Beacon Shoals',
    x: 74,
    y: 58,
    row: 2,
    action: 'flogging',
    edges: { red: 'q_3e', yellow: 'q_3ee', blue: 'q_3ee' },
  },
  // Row 3
  {
    id: 'q_3ww',
    name: 'Skull Gate',
    x: 26,
    y: 43,
    row: 3,
    action: 'off_with_tongue',
    edges: { red: 'q_pirate_win', yellow: 'q_4w', blue: 'q_4w' },
  },
  {
    id: 'q_3w',
    name: 'Devil’s Reach',
    x: 38,
    y: 41,
    row: 3,
    action: 'cabin_search',
    edges: { red: 'q_pirate_win', yellow: 'q_4w', blue: 'q_4c' },
  },
  {
    id: 'q_3c',
    name: 'Hollow Deep',
    x: 50,
    y: 40,
    row: 3,
    action: 'off_with_tongue',
    edges: { red: 'q_4w', yellow: 'q_4c', blue: 'q_4e' },
  },
  {
    id: 'q_3e',
    name: 'Crown’s Sound',
    x: 62,
    y: 41,
    row: 3,
    action: 'flogging',
    edges: { red: 'q_4c', yellow: 'q_4e', blue: 'q_sailor_win' },
  },
  {
    id: 'q_3ee',
    name: 'Harbor Bar',
    x: 74,
    y: 43,
    row: 3,
    action: 'cabin_search',
    edges: { red: 'q_4e', yellow: 'q_4e', blue: 'q_sailor_win' },
  },
  // Row 4 (Final Approaches)
  {
    id: 'q_4w',
    name: 'Abyssal West',
    x: 37,
    y: 29,
    row: 4,
    action: 'feed_the_kraken',
    edges: { red: 'q_pirate_win', yellow: 'q_kraken_win', blue: 'q_kraken_win' },
  },
  {
    id: 'q_4c',
    name: 'Maelstrom Rim',
    x: 50,
    y: 28,
    row: 4,
    action: 'flogging',
    edges: { red: 'q_pirate_win', yellow: 'q_kraken_win', blue: 'q_sailor_win' },
  },
  {
    id: 'q_4e',
    name: 'Abyssal East',
    x: 63,
    y: 29,
    row: 4,
    action: 'feed_the_kraken',
    edges: { red: 'q_kraken_win', yellow: 'q_kraken_win', blue: 'q_sailor_win' },
  },
  // Victory Harbors
  {
    id: 'q_pirate_win',
    name: 'Crimson Cove',
    x: 15,
    y: 49,
    row: 5,
    action: 'none',
    harborWinner: 'pirate',
    edges: { red: null, yellow: null, blue: null },
  },
  {
    id: 'q_kraken_win',
    name: 'The Kraken’s Maw',
    x: 50,
    y: 17,
    row: 5,
    action: 'none',
    harborWinner: 'cult',
    edges: { red: null, yellow: null, blue: null },
  },
  {
    id: 'q_sailor_win',
    name: 'Bluewater Bay',
    x: 85,
    y: 49,
    row: 5,
    action: 'none',
    harborWinner: 'sailor',
    edges: { red: null, yellow: null, blue: null },
  },
];

/**
 * LONG JOURNEY MAP (Recommended for 7–11 players — 6 steps to Kraken, 5 steps to Harbors)
 */
export const LONG_JOURNEY_NODES: readonly MapNode[] = [
  {
    id: 'l_start',
    name: 'South Bay Anchorage',
    x: 50,
    y: 84,
    row: 0,
    action: 'none',
    edges: { red: 'l_1w', yellow: 'l_1c', blue: 'l_1e' },
  },
  // Row 1
  {
    id: 'l_1w',
    name: 'Westward Swell',
    x: 39,
    y: 74,
    row: 1,
    action: 'none',
    edges: { red: 'l_2ww', yellow: 'l_2w', blue: 'l_2c' },
  },
  {
    id: 'l_1c',
    name: 'Calm Latitude',
    x: 50,
    y: 73,
    row: 1,
    action: 'none',
    edges: { red: 'l_2w', yellow: 'l_2c', blue: 'l_2e' },
  },
  {
    id: 'l_1e',
    name: 'Eastward Swell',
    x: 61,
    y: 74,
    row: 1,
    action: 'none',
    edges: { red: 'l_2c', yellow: 'l_2e', blue: 'l_2ee' },
  },
  // Row 2
  {
    id: 'l_2ww',
    name: 'Wreckage Shoals',
    x: 28,
    y: 63,
    row: 2,
    action: 'cabin_search',
    edges: { red: 'l_3ww', yellow: 'l_3w', blue: 'l_3w' },
  },
  {
    id: 'l_2w',
    name: 'Privateer’s Wake',
    x: 39,
    y: 62,
    row: 2,
    action: 'flogging',
    edges: { red: 'l_3ww', yellow: 'l_3w', blue: 'l_3c' },
  },
  {
    id: 'l_2c',
    name: 'Drowned Bell',
    x: 50,
    y: 61,
    row: 2,
    action: 'cabin_search',
    edges: { red: 'l_3w', yellow: 'l_3c', blue: 'l_3e' },
  },
  {
    id: 'l_2e',
    name: 'Admiral’s Lane',
    x: 61,
    y: 62,
    row: 2,
    action: 'flogging',
    edges: { red: 'l_3c', yellow: 'l_3e', blue: 'l_3ee' },
  },
  {
    id: 'l_2ee',
    name: 'Gilded Reef',
    x: 72,
    y: 63,
    row: 2,
    action: 'cabin_search',
    edges: { red: 'l_3e', yellow: 'l_3e', blue: 'l_3ee' },
  },
  // Row 3
  {
    id: 'l_3ww',
    name: 'Bloodtide Rocks',
    x: 24,
    y: 51,
    row: 3,
    action: 'flogging',
    edges: { red: 'l_4ww', yellow: 'l_4ww', blue: 'l_4w' },
  },
  {
    id: 'l_3w',
    name: 'Mutineer’s Trench',
    x: 37,
    y: 50,
    row: 3,
    action: 'cabin_search',
    edges: { red: 'l_4ww', yellow: 'l_4w', blue: 'l_4c' },
  },
  {
    id: 'l_3c',
    name: 'Whale Crossing',
    x: 50,
    y: 49,
    row: 3,
    action: 'flogging',
    edges: { red: 'l_4w', yellow: 'l_4c', blue: 'l_4e' },
  },
  {
    id: 'l_3e',
    name: 'Sovereign Sound',
    x: 63,
    y: 50,
    row: 3,
    action: 'cabin_search',
    edges: { red: 'l_4c', yellow: 'l_4e', blue: 'l_4ee' },
  },
  {
    id: 'l_3ee',
    name: 'Lighthouse Narrows',
    x: 76,
    y: 51,
    row: 3,
    action: 'flogging',
    edges: { red: 'l_4e', yellow: 'l_4ee', blue: 'l_4ee' },
  },
  // Row 4
  {
    id: 'l_4ww',
    name: 'Skull Gate',
    x: 26,
    y: 39,
    row: 4,
    action: 'off_with_tongue',
    edges: { red: 'l_pirate_win', yellow: 'l_5w', blue: 'l_5w' },
  },
  {
    id: 'l_4w',
    name: 'Gallows Point',
    x: 38,
    y: 38,
    row: 4,
    action: 'flogging',
    edges: { red: 'l_pirate_win', yellow: 'l_5w', blue: 'l_5c' },
  },
  {
    id: 'l_4c',
    name: 'Hollow Deep',
    x: 50,
    y: 37,
    row: 4,
    action: 'off_with_tongue',
    edges: { red: 'l_5w', yellow: 'l_5c', blue: 'l_5e' },
  },
  {
    id: 'l_4e',
    name: 'Crown’s Bastion',
    x: 62,
    y: 38,
    row: 4,
    action: 'flogging',
    edges: { red: 'l_5c', yellow: 'l_5e', blue: 'l_sailor_win' },
  },
  {
    id: 'l_4ee',
    name: 'Harbor Bar',
    x: 74,
    y: 39,
    row: 4,
    action: 'cabin_search',
    edges: { red: 'l_5e', yellow: 'l_5e', blue: 'l_sailor_win' },
  },
  // Row 5 (Final Approaches)
  {
    id: 'l_5w',
    name: 'Abyssal West',
    x: 37,
    y: 27,
    row: 5,
    action: 'feed_the_kraken',
    edges: { red: 'l_pirate_win', yellow: 'l_kraken_win', blue: 'l_kraken_win' },
  },
  {
    id: 'l_5c',
    name: 'Maelstrom Rim',
    x: 50,
    y: 26,
    row: 5,
    action: 'feed_the_kraken',
    edges: { red: 'l_pirate_win', yellow: 'l_kraken_win', blue: 'l_sailor_win' },
  },
  {
    id: 'l_5e',
    name: 'Abyssal East',
    x: 63,
    y: 27,
    row: 5,
    action: 'feed_the_kraken',
    edges: { red: 'l_kraken_win', yellow: 'l_kraken_win', blue: 'l_sailor_win' },
  },
  // Victory Harbors
  {
    id: 'l_pirate_win',
    name: 'Crimson Cove',
    x: 15,
    y: 49,
    row: 6,
    action: 'none',
    harborWinner: 'pirate',
    edges: { red: null, yellow: null, blue: null },
  },
  {
    id: 'l_kraken_win',
    name: 'The Kraken’s Maw',
    x: 50,
    y: 16,
    row: 6,
    action: 'none',
    harborWinner: 'cult',
    edges: { red: null, yellow: null, blue: null },
  },
  {
    id: 'l_sailor_win',
    name: 'Bluewater Bay',
    x: 85,
    y: 49,
    row: 6,
    action: 'none',
    harborWinner: 'sailor',
    edges: { red: null, yellow: null, blue: null },
  },
];

export function getMapNodes(journey: JourneyType): readonly MapNode[] {
  return journey === 'quick' ? QUICK_JOURNEY_NODES : LONG_JOURNEY_NODES;
}

export function getMapNode(journey: JourneyType, nodeId: string): MapNode {
  const nodes = getMapNodes(journey);
  return nodes.find((n) => n.id === nodeId) ?? nodes[0];
}
