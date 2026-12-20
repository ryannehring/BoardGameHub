import type {
  Ability,
  ActKind,
  Card,
  Coalition,
  CourtCard,
  DiscardCode,
  DominanceCard,
  EventCard,
  EventCode,
  Impact,
  RegionId,
  Suit,
} from './types';
import { PRINTED_COURT_ROWS } from './printedCards';

/**
 * Pax Pamir: Second Edition. The printed deck: 100 court cards, 12 events and 4 Dominance Checks.
 * Card data from the BGA (FransBongers/bga-pax-pamir material.inc.php) and Rally the Troops
 * (cards.js) transcriptions, which agree, checked against the printed card faces.
 * Games saved before the printed deck use `legacy/data.ts`.
 */

export const PAMIR_ASSETS = {
  cover: '/assets/hub/cover-pax-pamir.webp',
  marketBoard: '/assets/pax-pamir/market-board.webp',
  playerBoard: '/assets/pax-pamir/player-board.webp',
  refTurn: '/assets/pax-pamir/ref-turn.webp',
  refCore: '/assets/pax-pamir/ref-core.webp',
  refActions: '/assets/pax-pamir/ref-actions.webp',
  cardBack: '/assets/pax-pamir/card-back.webp',
  rupee: '/assets/pax-pamir/rupee.webp',
  militaryDouble: '/assets/pax-pamir/military-double.webp',
  dominance: '/assets/pax-pamir/dominance.webp',
} as const;

export const COALITIONS: Coalition[] = ['british', 'russian', 'afghan'];
export const SUITS: Suit[] = ['economic', 'military', 'political', 'intelligence'];
export const REGIONS: RegionId[] = ['transcaspia', 'kabul', 'punjab', 'persia', 'herat', 'kandahar'];

export const COALITION_NAME: Record<Coalition, string> = {
  british: 'British',
  russian: 'Russian',
  afghan: 'Afghan',
};

export const COALITION_CREST: Record<Coalition, string> = {
  british: 'East India Lion',
  russian: 'Imperial Bear',
  afghan: 'Durrani Falcon',
};

export const SUIT_NAME: Record<Suit, string> = {
  economic: 'Economic',
  military: 'Military',
  political: 'Political',
  intelligence: 'Intelligence',
};

export const REGION_NAME: Record<RegionId, string> = {
  transcaspia: 'Transcaspia',
  kabul: 'Kabul',
  punjab: 'Punjab',
  persia: 'Persia',
  herat: 'Herat',
  kandahar: 'Kandahar',
};

export const COALITION_HEX: Record<Coalition, string> = {
  british: '#d87093',
  russian: '#e4b73e',
  afghan: '#3f9b63',
};

export const SUIT_HEX: Record<Suit, string> = {
  economic: '#d89b3c',
  military: '#b53b32',
  political: '#86489d',
  intelligence: '#3b73b5',
};

/** The printed map: each region meets two to four neighbours, nine borders in all. */
export const NEIGHBORS: Record<RegionId, RegionId[]> = {
  transcaspia: ['persia', 'herat', 'kabul'],
  kabul: ['transcaspia', 'herat', 'kandahar', 'punjab'],
  punjab: ['kabul', 'kandahar'],
  herat: ['persia', 'transcaspia', 'kabul', 'kandahar'],
  kandahar: ['herat', 'kabul', 'punjab'],
  persia: ['transcaspia', 'herat'],
};

export function borderId(a: RegionId, b: RegionId): string {
  return [a, b].sort().join('|');
}

export function borderEnds(id: string): [RegionId, RegionId] {
  const [a, b] = id.split('|') as [RegionId, RegionId];
  return [a, b];
}

export function bordersOf(region: RegionId): string[] {
  return NEIGHBORS[region].map((other) => borderId(region, other));
}

export const ALL_BORDERS: string[] = Array.from(
  new Set(REGIONS.flatMap((region) => bordersOf(region)))
);

export const GIFT_COST = [2, 4, 6] as const;

export const DECK_NOTE =
  'The printed deck: 100 court cards with their special abilities, 12 events and 4 Dominance Checks. Supports 1–5 seats, built-in AI, the Wakhan opponent, local pass-and-play and LAN rooms.';

export interface PrintedCourtRow {
  num: number;
  name: string;
  region: RegionId;
  suit: Suit;
  rank: 1 | 2 | 3;
  impacts: Impact[];
  actions: ActKind[];
  patriot?: Coalition;
  prize?: Coalition;
  ability?: Ability;
  flavor: string;
}

export const ABILITY_NAME: Record<Ability, string> = {
  'indispensable-advisors': 'Indispensable Advisors',
  insurrection: 'Insurrection',
  'claim-of-ancient-lineage': 'Claim of Ancient Lineage',
  bodyguards: 'Bodyguards',
  citadel: 'Citadel',
  'strange-bedfellows': 'Strange Bedfellows',
  'civil-service-reforms': 'Civil Service Reforms',
  'safe-house': 'Safe House',
  'charismatic-courtiers': 'Charismatic Courtiers',
  blackmail: 'Blackmail',
  'indian-supplies': 'Indian Supplies',
  'well-connected': 'Well-Connected',
  'herat-influence': 'Herat Influence',
  'persian-influence': 'Persian Influence',
  'russian-influence': 'Russian Influence',
  infrastructure: 'Infrastructure',
  'savvy-operator': 'Savvy Operator',
  irregulars: 'Irregulars',
};

/** The printed ability text. Citadel and Blackmail name the card's own region. */
export function abilityText(card: Pick<CourtCard, 'ability' | 'region'>): string {
  const region = REGION_NAME[card.region];
  switch (card.ability) {
    case 'indispensable-advisors':
      return 'Your spies cannot be removed in battles with other spies.';
    case 'insurrection':
      return 'After resolving a Dominance Check, place two Afghan armies in Kabul.';
    case 'claim-of-ancient-lineage':
      return 'When you take the tax action, act as if you rule every region.';
    case 'bodyguards':
      return 'Your political cards cannot be targets of the betray action.';
    case 'citadel':
      return `Your tribes in ${region} cannot be attacked.`;
    case 'strange-bedfellows':
      return 'For spy travel, you treat cards that share a region as adjacent.';
    case 'civil-service-reforms':
      return 'Do not pay bribes when taking hostage actions.';
    case 'safe-house':
      return 'When another player removes your spy in battle, you may place it on this card instead.';
    case 'charismatic-courtiers':
      return 'You do not pay bribes when playing cards.';
    case 'blackmail':
      return `At the start of your turn, you may place a spy on any ${region} court card without a spy.`;
    case 'indian-supplies':
      return 'Your armies may move without a road.';
    case 'well-connected':
      return 'Your spies may double their distance moved when using a move action.';
    case 'herat-influence':
      return 'You do not pay for Herat cards in the market.';
    case 'persian-influence':
      return 'You do not pay for Persia cards in the market.';
    case 'russian-influence':
      return 'You do not pay for Russian patriots in the market.';
    case 'infrastructure':
      return 'After you take the build action, place one additional block in a legal space.';
    case 'savvy-operator':
    case 'irregulars':
      return 'This card is always treated as if it were in the favored suit.';
    default:
      return '';
  }
}

export function patriotOf(card: CourtCard): Coalition | null {
  return card.patriot ? card.loyalty : null;
}

export function prizeOf(card: CourtCard): Coalition | null {
  return card.prize ? (card.prizeLoyalty ?? card.loyalty) : null;
}

export const PRINTED_IMAGE = (num: number) => `/assets/pax-pamir/printed/card-${num}.webp`;

export function courtCards(): CourtCard[] {
  return PRINTED_COURT_ROWS.map((row) => ({
    id: `card-${row.num}`,
    kind: 'court',
    num: row.num,
    name: row.name,
    flavor: row.flavor,
    image: PRINTED_IMAGE(row.num),
    suit: row.suit,
    // For a card that is no patriot, `loyalty` only colours its prize.
    loyalty: row.patriot ?? row.prize ?? 'afghan',
    region: row.region,
    rank: row.rank,
    patriot: !!row.patriot,
    prize: !!row.prize,
    ...(row.prize ? { prizeLoyalty: row.prize } : {}),
    impacts: [...row.impacts],
    actions: [...row.actions],
    spies: [],
    ...(row.ability ? { ability: row.ability } : {}),
  }));
}

interface EventRow {
  num: number;
  code: EventCode;
  buyTitle: string;
  buyLine: string;
  discardCode: DiscardCode;
  discardTitle: string;
  discardLine: string;
}

/** Cards 105-116: the upper half resolves when discarded, the lower half when purchased. */
const EVENT_ROWS: EventRow[] = [
  { num: 105, code: 'new-tactics', buyTitle: 'New Tactics', buyLine: 'Your military cards are always considered favored until the next Dominance Check.', discardCode: 'favor-military', discardTitle: 'Military favored', discardLine: 'Military cards become favored.' },
  { num: 106, code: 'koh-i-noor', buyTitle: 'Koh-i-noor Recovered', buyLine: 'Each of your gifts is worth an additional influence point until after the next Dominance Check.', discardCode: 'embarrassment-of-riches', discardTitle: 'Embarrassment of Riches', discardLine: 'Gifts are not worth influence until after the next Dominance Check.' },
  { num: 107, code: 'courtly-manners', buyTitle: 'Courtly Manners', buyLine: 'You may choose not to pay bribes until the next Dominance Check.', discardCode: 'disregard-for-customs', discardTitle: 'Disregard for Customs', discardLine: 'All players ignore all bribes until the next Dominance Check.' },
  { num: 108, code: 'rumor', buyTitle: 'Rumor', buyLine: 'Choose a player. Their patriots do not count for influence until after the next Dominance Check.', discardCode: 'failure-to-impress', discardTitle: 'Failure to Impress', discardLine: 'All players discard all loyalty prizes.' },
  { num: 109, code: 'conflict-fatigue', buyTitle: 'Conflict Fatigue', buyLine: 'Coalitions require only two more blocks in order to be dominant during the next Dominance Check.', discardCode: 'riots-punjab', discardTitle: 'Riots in Punjab', discardLine: 'Remove all tribes and armies in Punjab.' },
  { num: 110, code: 'nationalism', buyTitle: 'Nationalism', buyLine: 'Your tribes may move and battle as if they were armies until the next Dominance Check.', discardCode: 'riots-herat', discardTitle: 'Riots in Herat', discardLine: 'Remove all tribes and armies in Herat.' },
  { num: 111, code: 'public-withdrawal', buyTitle: 'Public Withdrawal', buyLine: 'This card cannot be purchased. Any money placed on this card in the market is instead removed from the game.', discardCode: 'no-effect', discardTitle: 'No effect', discardLine: 'No effect.' },
  { num: 112, code: 'nation-building', buyTitle: 'Nation Building', buyLine: 'Place twice as many blocks when you take the build action until the next Dominance Check.', discardCode: 'riots-kabul', discardTitle: 'Riots in Kabul', discardLine: 'Remove all tribes and armies in Kabul.' },
  { num: 113, code: 'persian-aristocracy', buyTitle: 'Backing of Persian Aristocracy', buyLine: 'Take three rupees from the bank.', discardCode: 'riots-persia', discardTitle: 'Riots in Persia', discardLine: 'Remove all tribes and armies in Persia.' },
  { num: 114, code: 'persuasive-methods', buyTitle: 'Other Persuasive Methods', buyLine: 'Exchange your hand with another player. You may exchange an empty hand.', discardCode: 'confidence-failure', discardTitle: 'Confidence Failure', discardLine: 'All players must immediately discard a card from their hand.' },
  { num: 115, code: 'pashtunwali-values', buyTitle: 'Pashtunwali Values', buyLine: 'Choose a suit to favor. All favored suit change impact icons are ignored until the next Dominance Check.', discardCode: 'favor-intelligence', discardTitle: 'Intelligence favored', discardLine: 'Intelligence cards become favored.' },
  { num: 116, code: 'rebuke', buyTitle: 'Rebuke', buyLine: 'Remove all tribes and armies in a single region.', discardCode: 'favor-political', discardTitle: 'Political favored', discardLine: 'Political cards become favored.' },
];

export function eventCards(): EventCard[] {
  return EVENT_ROWS.map((row) => ({
    id: `card-${row.num}`,
    kind: 'event',
    num: row.num,
    name: row.buyTitle,
    image: PRINTED_IMAGE(row.num),
    buy: { kind: 'printed' },
    discard: { kind: 'printed' },
    buyLine: row.buyLine,
    discardLine: row.discardLine,
    code: row.code,
    discardCode: row.discardCode,
    buyTitle: row.buyTitle,
    discardTitle: row.discardTitle,
  }));
}

export function dominanceCards(): DominanceCard[] {
  return [101, 102, 103, 104].map((num) => ({ id: `card-${num}`, kind: 'dominance', num, image: PRINTED_IMAGE(num) }));
}

/**
 * Setup steps 2-5: six piles of 5 + players court cards; a Dominance Check in each of the four
 * rightmost piles; two events in the second pile and one in each pile to its right; shuffle each
 * pile and stack them, leftmost on top.
 */
export function buildDeck(playerCount: number, shuffle: <T>(items: T[]) => T[]): Card[] {
  const courts = shuffle(courtCards());
  const events = shuffle(eventCards());
  const checks = dominanceCards();
  const pileSize = 5 + playerCount;
  const piles: Card[][] = [];
  for (let i = 0; i < 6; i += 1) piles.push(courts.splice(0, pileSize));
  for (let i = 0; i < 4; i += 1) piles[i + 2]!.push(checks[i]!);
  piles[1]!.push(events[0]!, events[1]!);
  for (let i = 0; i < 4; i += 1) piles[i + 2]!.push(events[i + 2]!);
  for (const pile of piles) {
    const mixed = shuffle(pile);
    pile.splice(0, pile.length, ...mixed);
  }
  return piles.flat();
}

export function isCourt(card: Card | null | undefined): card is CourtCard {
  return !!card && card.kind === 'court';
}
