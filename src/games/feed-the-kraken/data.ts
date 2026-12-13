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

export const CREW_AVATARS = [
  { id: 'admiral', label: 'Admiral', emoji: '⚓', color: '#38bdf8' },
  { id: 'corsair', label: 'Corsair', emoji: '🏴‍☠️', color: '#f87171' },
  { id: 'mystic', label: 'Mystic', emoji: '🐙', color: '#facc15' },
  { id: 'boatswain', label: 'Bosun', emoji: '🧭', color: '#34d399' },
  { id: 'gunner', label: 'Gunner', emoji: '🔫', color: '#fb923c' },
  { id: 'quartermaster', label: 'Quartermaster', emoji: '🗝️', color: '#a78bfa' },
  { id: 'cartographer', label: 'Cartographer', emoji: '🗺️', color: '#2dd4bf' },
  { id: 'cook', label: 'Ship Cook', emoji: '🍖', color: '#f472b6' },
  { id: 'lookout', label: 'Lookout', emoji: '🔭', color: '#60a5fa' },
  { id: 'carpenter', label: 'Shipwright', emoji: '🛠️', color: '#fbbf24' },
  { id: 'stowaway', label: 'Stowaway', emoji: '🕯️', color: '#c084fc' },
] as const;

export const DEFAULT_AI_NAMES = [
  'Blackbeard',
  'Anne Bonny',
  'Calico Jack',
  'Ching Shih',
  'Bartholomew',
  'Grace O’Malley',
  'Stede Bonnet',
  'Mary Read',
  'Henry Morgan',
  'Vane',
  'Davy Jones',
];

export const FACTION_META: Record<
  Faction,
  { name: string; plural: string; destination: string; color: string; bg: string; summary: string }
> = {
  sailor: {
    name: 'Sailor',
    plural: 'Loyal Sailors',
    destination: 'Bluewater Bay (East)',
    color: '#38bdf8',
    bg: 'rgba(14, 116, 144, 0.28)',
    summary: 'Steer The Instabil East into Bluewater Bay using Blue navigation cards. Root out Pirates & Cultists!',
  },
  pirate: {
    name: 'Pirate',
    plural: 'Cutthroat Pirates',
    destination: 'Crimson Cove (West)',
    color: '#f87171',
    bg: 'rgba(185, 28, 28, 0.28)',
    summary: 'Coordinate with your fellow Pirates to steer West into Crimson Cove using Red cards. You know your allies!',
  },
  cult: {
    name: 'Cult',
    plural: 'Cult of the Kraken',
    destination: 'The Kraken’s Maw (North) or Sacrifice Cult Leader',
    color: '#facc15',
    bg: 'rgba(161, 98, 7, 0.3)',
    summary: 'Steer North into the Kraken’s Maw — OR trick the Captain into feeding the Cult Leader to the Kraken!',
  },
};

export const ROLE_META: Record<RoleId, { name: string; faction: Faction; description: string }> = {
  sailor: {
    name: 'Loyal Sailor',
    faction: 'sailor',
    description: 'You serve the Crown. Sail East to Bluewater Bay and stop the Pirates and Cult.',
  },
  pirate: {
    name: 'Pirate',
    faction: 'pirate',
    description: 'You know who your fellow Pirates are. Hijack command and steer West to Crimson Cove.',
  },
  cult_leader: {
    name: 'Cult Leader',
    faction: 'cult',
    description:
      'Convert crewmates during Cult Rituals. Win if the ship reaches the Kraken OR if YOU are fed to the Kraken!',
  },
  cultist: {
    name: 'Cultist',
    faction: 'cult',
    description:
      'Sworn to the Deep. Help the Cult Leader reach the Kraken’s Maw — or get the Cult Leader sacrificed on a Kraken space!',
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
  const table: Record<number, { sailors: number; pirates: number; cultLeaders: number; cultists: number }> = {
    6: { sailors: 3, pirates: 2, cultLeaders: 1, cultists: 0 },
    7: { sailors: 4, pirates: 2, cultLeaders: 1, cultists: 0 },
    8: { sailors: 4, pirates: 3, cultLeaders: 1, cultists: 0 },
    9: { sailors: 5, pirates: 3, cultLeaders: 1, cultists: 0 },
    10: { sailors: 5, pirates: 4, cultLeaders: 1, cultists: 0 },
    11: { sailors: 5, pirates: 4, cultLeaders: 1, cultists: 1 },
  };
  const cfg = table[Math.min(11, Math.max(6, playerCount))];
  const pool: RoleId[] = [];
  for (let i = 0; i < cfg.sailors; i++) pool.push('sailor');
  for (let i = 0; i < cfg.pirates; i++) pool.push('pirate');
  for (let i = 0; i < cfg.cultLeaders; i++) pool.push('cult_leader');
  for (let i = 0; i < cfg.cultists; i++) pool.push('cultist');
  return pool;
}

export const NAV_EFFECT_INFO: Record<NavEffect, { title: string; short: string; description: string }> = {
  drunk: {
    title: 'Drunk Captain',
    short: 'Drunk',
    description:
      'The Captain drinks too much rum and loses office! Captaincy passes clockwise to the next eligible crewmate with the fewest résumés.',
  },
  disarmed: {
    title: 'Disarmed',
    short: 'Disarmed',
    description: 'The Navigator drops 1 Gun overboard into the Deep Sea (if they have any).',
  },
  armed: {
    title: 'Armed',
    short: 'Armed',
    description: 'The Navigator claims +1 Gun from the ship’s armory!',
  },
  mermaid: {
    title: 'Mermaid',
    short: 'Mermaid',
    description:
      'The Captain chooses another player to secretly inspect up to 3 discarded navigation cards from the Deep Sea.',
  },
  telescope: {
    title: 'Telescope',
    short: 'Telescope',
    description:
      'The Captain chooses another player to secretly peek at the top navigation card and keep it or discard it.',
  },
  cult_uprising: {
    title: 'Cult Uprising',
    short: 'Cult Ritual',
    description:
      'Dark waters stir! Draw the top Cult Ritual card: the Cult Leader secretly converts a crewmate, distributes 3 guns, or searches the bridge.',
  },
};

export const MAP_ACTION_INFO = {
  none: {
    title: 'Open Sea',
    short: 'Open Sea',
    description: 'Calm sailing waters. No special map action triggers here.',
  },
  cabin_search: {
    title: 'Cabin Search',
    short: 'Cabin Search',
    description:
      'The Captain secretly inspects another player’s faction. That player becomes immune to future Cult Conversion.',
  },
  flogging: {
    title: 'Flogging',
    short: 'Flogging',
    description:
      'The Captain chooses a player to flog. That player publicly proves ONE faction they do NOT belong to (and becomes immune to Cult Conversion).',
  },
  off_with_tongue: {
    title: 'Off with the Tongue',
    short: 'Silence',
    description:
      'The Captain silences another player for the rest of the voyage! They can no longer become Captain (and cannot speak aloud).',
  },
  feed_the_kraken: {
    title: 'Feed the Kraken',
    short: 'Feed Kraken',
    description:
      'The Captain must sacrifice ANY alive player (even themselves!) to the Kraken. If the Cult Leader is sacrificed, the Cult WINS instantly!',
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
        title: `${spec.color === 'blue' ? 'Blue' : spec.color === 'red' ? 'Red' : 'Yellow'} • ${info.short}`,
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
      title: 'Conversion to the Cult',
      description: 'The Cult Leader secretly converts 1 eligible crewmate into a devoted Cultist.',
    },
    {
      id: 'ritual_conv_2',
      type: 'conversion',
      title: 'Conversion to the Cult',
      description: 'The Cult Leader secretly converts 1 eligible crewmate into a devoted Cultist.',
    },
    {
      id: 'ritual_conv_3',
      type: 'conversion',
      title: 'Conversion to the Cult',
      description: 'The Cult Leader secretly converts 1 eligible crewmate into a devoted Cultist.',
    },
    {
      id: 'ritual_guns',
      type: 'guns_stash',
      title: 'The Cult’s Guns Stash',
      description: 'The Cult Leader secretly distributes 3 bonus Guns from the hidden cache among the crew.',
    },
    {
      id: 'ritual_search',
      type: 'cult_cabin_search',
      title: 'Cult Cabin Search',
      description: 'The Cult Leader secretly inspects the loyalties of the current Captain, Lieutenant, and Navigator.',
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
    action: 'flogging',
    edges: { red: 'q_3ww', yellow: 'q_3w', blue: 'q_3c' },
  },
  {
    id: 'q_2c',
    name: 'Kraken’s Crossing',
    x: 50,
    y: 55,
    row: 2,
    action: 'feed_the_kraken',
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
    name: 'Silent Deep',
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
    action: 'feed_the_kraken',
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
    name: 'Kraken’s Crossing',
    x: 50,
    y: 49,
    row: 3,
    action: 'feed_the_kraken',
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
    name: 'Silent Deep',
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
