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
      return 'Your spies cannot be removed in battles on cards.';
    case 'insurrection':
      return 'After each Dominance Check you place 2 Afghan armies in Kabul.';
    case 'claim-of-ancient-lineage':
      return 'When you tax, it is as if you ruled every region.';
    case 'bodyguards':
      return 'Nobody can betray your political cards.';
    case 'citadel':
      return `Your tribes in ${region} cannot be attacked.`;
    case 'strange-bedfellows':
      return 'Your spies may walk from a card to any other card of the same region, as if they lay side by side.';
    case 'civil-service-reforms':
      return 'You use your cards without a bribe, even if somebody else has the most spies on them.';
    case 'safe-house':
      return 'When somebody else removes one of your spies in a battle, you may put it on this card instead.';
    case 'charismatic-courtiers':
      return 'You do not pay bribes when playing cards.';
    case 'blackmail':
      return `At the start of your turn you may put a spy on any ${region} card in play that has no spy on it yet.`;
    case 'indian-supplies':
      return 'Your armies may move without a road.';
    case 'well-connected':
      return 'When you move, each of your spies may walk twice as far.';
    case 'herat-influence':
      return 'Cards of Herat in the market are free for you.';
    case 'persian-influence':
      return 'Cards of Persia in the market are free for you.';
    case 'russian-influence':
      return 'Russian patriots in the market are free for you.';
    case 'infrastructure':
      return 'Each time you build, you place 1 more army or road for free.';
    case 'savvy-operator':
    case 'irregulars':
      return 'This card always acts for free, as if its suit were favored.';
    default:
      return '';
  }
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
  { num: 105, code: 'new-tactics', buyTitle: 'New Tactics', buyLine: 'Your military cards act for free until the next Dominance Check.', discardCode: 'favor-military', discardTitle: 'Military favored', discardLine: 'Military becomes the favored suit, and everything in the market costs double.' },
  { num: 106, code: 'koh-i-noor', buyTitle: 'Koh-i-noor Recovered', buyLine: 'Each of your gifts gives 2 influence at the next Dominance Check.', discardCode: 'embarrassment-of-riches', discardTitle: 'Embarrassment of Riches', discardLine: 'Gifts give no influence at the next Dominance Check.' },
  { num: 107, code: 'courtly-manners', buyTitle: 'Courtly Manners', buyLine: 'You do not have to pay bribes until the next Dominance Check.', discardCode: 'disregard-for-customs', discardTitle: 'Disregard for Customs', discardLine: 'Nobody pays bribes until the next Dominance Check.' },
  { num: 108, code: 'rumor', buyTitle: 'Rumor', buyLine: 'Choose a player: their patriots give no influence at the next Dominance Check.', discardCode: 'failure-to-impress', discardTitle: 'Failure to Impress', discardLine: 'Everybody loses all prizes.' },
  { num: 109, code: 'conflict-fatigue', buyTitle: 'Conflict Fatigue', buyLine: 'At the next Dominance Check a side is dominant with a lead of only 2 armies and roads.', discardCode: 'riots-punjab', discardTitle: 'Riots in Punjab', discardLine: 'All tribes and armies in Punjab are removed.' },
  { num: 110, code: 'nationalism', buyTitle: 'Nationalism', buyLine: 'Your tribes may move and battle like armies until the next Dominance Check.', discardCode: 'riots-herat', discardTitle: 'Riots in Herat', discardLine: 'All tribes and armies in Herat are removed.' },
  { num: 111, code: 'public-withdrawal', buyTitle: 'Public Withdrawal', buyLine: 'Nobody can buy this card, and rupees put on it are gone for good.', discardCode: 'no-effect', discardTitle: 'No effect', discardLine: 'Nothing happens.' },
  { num: 112, code: 'nation-building', buyTitle: 'Nation Building', buyLine: 'Until the next Dominance Check you build twice as much for the same money.', discardCode: 'riots-kabul', discardTitle: 'Riots in Kabul', discardLine: 'All tribes and armies in Kabul are removed.' },
  { num: 113, code: 'persian-aristocracy', buyTitle: 'Backing of Persian Aristocracy', buyLine: 'You get 3 rupees from the bank.', discardCode: 'riots-persia', discardTitle: 'Riots in Persia', discardLine: 'All tribes and armies in Persia are removed.' },
  { num: 114, code: 'persuasive-methods', buyTitle: 'Other Persuasive Methods', buyLine: 'Swap your hand with the hand of another player, even if yours is empty.', discardCode: 'confidence-failure', discardTitle: 'Confidence Failure', discardLine: 'Everybody throws away a card from their hand.' },
  { num: 115, code: 'pashtunwali-values', buyTitle: 'Pashtunwali Values', buyLine: 'Choose the favored suit. It stays until the next Dominance Check.', discardCode: 'favor-intelligence', discardTitle: 'Intelligence favored', discardLine: 'Intelligence becomes the favored suit.' },
  { num: 116, code: 'rebuke', buyTitle: 'Rebuke', buyLine: 'Choose a region: all tribes and armies there are removed.', discardCode: 'favor-political', discardTitle: 'Political favored', discardLine: 'Political becomes the favored suit.' },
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
