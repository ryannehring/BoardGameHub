/** Frozen rules for games saved before the printed deck (states without `version: 2`). Do not change. */
import type {
  ActKind,
  Card,
  Coalition,
  CourtCard,
  EventCard,
  EventEffect,
  Impact,
  RegionId,
  Suit,
} from '../types';

/**
 * Pax Pamir: Second Edition table powered by official 19th-century lithograph art
 * from Steam Workshop 1506351740 (Wehrlegig Games).
 * Court cards, events, and dominance checks use authentic historical figures,
 * regions, suits, loyalties, and balanced 2e actions.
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

/** Each region meets two to four neighbors. Borders are shared by the pair. */
export const NEIGHBORS: Record<RegionId, RegionId[]> = {
  transcaspia: ['herat', 'kabul'],
  kabul: ['transcaspia', 'herat', 'kandahar', 'punjab'],
  punjab: ['kabul', 'kandahar'],
  herat: ['transcaspia', 'kabul', 'kandahar', 'persia'],
  kandahar: ['herat', 'kabul', 'punjab', 'persia'],
  persia: ['herat', 'kandahar'],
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
  'Illustrated with 19th-century lithographs and official player aids from Pax Pamir: Second Edition. Supports 1–5 seats, built-in AI, local pass-and-play, and LAN rooms.';

interface HistoricalMeta {
  name: string;
  flavor: string;
}

/**
 * Exact 1-to-1 historical card catalog matched to the 72 sliced lithograph portraits
 * in public/assets/pax-pamir/cards/court-0.webp .. court-71.webp
 * Ordering: REGIONS (6) × SUITS (4) × COALITIONS (3).
 */
const HISTORICAL_COURT_META: HistoricalMeta[] = [
  // TRANSCASPIA (0..11)
  { name: 'Slave Markets', flavor: 'Overland caravan commerce linking Bukhara, Khiva, and the steppe.' },
  { name: 'Supplies from Orenburg', flavor: 'Fortified Russian supply depot projecting imperial reach across Central Asia.' },
  { name: 'Panjdeh Oasis', flavor: 'Vital caravan crossroads contested by nomadic Lohani traders and khans.' },
  { name: 'European Cannons', flavor: 'Modern artillery shipped to frontier proxies along the steppe.' },
  { name: 'Count Perovsky', flavor: 'Russian expeditionary general who marched from Orenburg toward Khiva.' },
  { name: 'The Ark of Bukhara', flavor: 'Ancient mud-brick citadel guarding the emirate of Bukhara.' },
  { name: 'Allah Quli Bahadur', flavor: 'Khan of Khiva navigating British emissaries and Russian pressure.' },
  { name: 'Nasrullah Khan', flavor: 'Fierce Emir of Bukhara notorious across Europe for his harsh diplomacy.' },
  { name: 'Mir Murad Beg', flavor: 'Ambitious Uzbek ruler of Kunduz expanding influence south to the Hindu Kush.' },
  { name: 'Arthur Conolly', flavor: 'British explorer who coined the phrase "The Great Game" in Central Asia.' },
  { name: 'Jan Prosper Witkiewicz', flavor: 'Enigmatic Russian envoy dispatched on a covert mission to Kabul.' },
  { name: 'Bukharan Jews', flavor: 'Well-connected merchant network trading across Bukhara, Herat, and Kabul.' },

  // KABUL (12..23)
  { name: 'Kabul Bazaar', flavor: 'Seasonal Afghan trade hub connecting the Silk Road to the Punjab.' },
  { name: 'Lapis Lazuli Mine', flavor: 'Prized Badakhshan stone traded across Persia, India, and Europe for millennia.' },
  { name: 'Ghilzai Nomads', flavor: 'Powerful Pashtun tribes controlling migration and commerce around Kabul.' },
  { name: 'Bala Hissar', flavor: 'Ancient royal citadel overlooking Kabul and seat of Durrani power.' },
  { name: 'Citadel of Ghazni', flavor: 'Fortress guarding the vital mountain approaches between Kabul and Kandahar.' },
  { name: 'Durrani Royal Guard', flavor: 'Elite household cavalry sworn to protect the throne of Kabul.' },
  { name: 'Shah Shujah Durrani', flavor: 'Exiled Durrani monarch restored to Kabul with British backing in 1839.' },
  { name: 'Dost Mohammad', flavor: 'Charismatic Barakzai ruler who unified Kabul through diplomacy and grit.' },
  { name: 'Aminullah Khan Logari', flavor: 'Influential Afghan elder and leader of the uprising against foreign garrisons.' },
  { name: 'Charles Stoddart', flavor: 'British officer sent on a perilous diplomatic mission to Bukhara.' },
  { name: 'Mohan Lal', flavor: 'Master intelligence broker and chronicler of the First Anglo-Afghan War.' },
  { name: 'Prince Akbar Khan', flavor: 'Son of Dost Mohammad and celebrated commander of the Afghan resistance.' },

  // PUNJAB (24..35)
  { name: 'Anarkali Bazaar', flavor: 'Historic market of Lahore bustling with silk, spice, and silver.' },
  { name: 'Khyber Pass', flavor: 'Strategic mountain defile linking Peshawar and the Punjab to Kabul.' },
  { name: 'Sikh Merchants in Lahore', flavor: 'Wealthy commercial houses underwriting credit across northern India.' },
  { name: 'Army of the Indus', flavor: 'Expeditionary force assembled by the East India Company to march into Afghanistan.' },
  { name: 'Seaforth Highlanders', flavor: 'Veteran Highland infantry dispatched along the northwest frontier.' },
  { name: 'Hari Singh Nalwa', flavor: 'Fearless Sikh commander who fortified the frontier at Jamrud.' },
  { name: 'Josiah Harlan', flavor: 'American adventurer who served both Ranjit Singh and Dost Mohammad.' },
  { name: 'Paolo Avitabile', flavor: 'Napoleonic veteran turned stern governor of Peshawar for the Sikh Empire.' },
  { name: 'Ranjit Singh', flavor: 'Lion of the Punjab and founder of the centralized Sikh Empire.' },
  { name: 'Alexander Burnes', flavor: 'East India Company envoy famed for his travels up the Indus to Bukhara.' },
  { name: 'Henry Pottinger', flavor: 'Veteran diplomat who mapped Baluchistan and shaped imperial policy.' },
  { name: 'Eldred Pottinger', flavor: 'Young artillery officer who helped rally the defense of besieged Herat.' },

  // PERSIA (36..47)
  { name: 'Anglo-Persian Trade', flavor: 'Commercial treaties binding Qajar Persia to British maritime interests.' },
  { name: 'Russo-Persian Trade', flavor: 'Caspian concessions following the Treaty of Turkmenchay of 1828.' },
  { name: 'Civic Improvements', flavor: 'Qajar roadworks and caravanserais knitting borderlands to Tehran.' },
  { name: 'Persian Army', flavor: 'Modernized Qajar regiments drilled along European lines.' },
  { name: 'Russian Regulars', flavor: 'Imperial infantry stationed along the Caucasus and Caspian frontier.' },
  { name: 'Shah’s Guard', flavor: 'Royal household troops embodying the military prestige of the Qajar court.' },
  { name: 'Abbas Mirza', flavor: 'Reform-minded Persian crown prince and military modernizer.' },
  { name: 'Fath-Ali Shah', flavor: 'Second Qajar Shah balancing Russian pressure and British embassies.' },
  { name: 'Hajj Mirza Aghasi', flavor: 'Sufi mystic and grand vizier steering Persian court politics.' },
  { name: 'Claude Wade', flavor: 'East India Company political agent in Ludhiana watching Persian intrigues.' },
  { name: 'Count Ivan Simonich', flavor: 'Russian minister in Tehran who advised the Persian siege of Herat.' },
  { name: 'Ghaem Magham Farahani', flavor: 'Learned Persian statesman, poet, and architect of Qajar diplomacy.' },

  // HERAT (48..59)
  { name: 'Karakul Sheep', flavor: 'Prized desert flocks supplying wool and trade wealth across western Afghanistan.' },
  { name: 'Qanat System', flavor: 'Subterranean irrigation channels sustaining orchards around Herat.' },
  { name: 'Farah Road', flavor: 'Caravan highway carrying luxury goods between Herat and Kandahar.' },
  { name: 'Tajik Warband', flavor: 'Hardened irregular fighters defending western valleys and citadels.' },
  { name: 'Nomadic Warlord', flavor: 'Mounted raiders taxing caravans along the western frontier.' },
  { name: 'Minaret of Jam', flavor: 'Towering Ghurid watch-landmark along the mountain route east of Herat.' },
  { name: 'Yar Mohammad Alikozai', flavor: 'Wily vizier of Herat playing Persian, British, and Afghan rivals off one another.' },
  { name: 'Exiled Durrani Nobility', flavor: 'Sadozai princes maintaining a rival royal court in western Afghanistan.' },
  { name: 'Ishaqzai Chiefs', flavor: 'Prominent Durrani clan wielding influence across the Herat borderlands.' },
  { name: 'Herati Bandits', flavor: 'Informants and highwaymen extracting tolls along the Silk Road.' },
  { name: 'Baluchi Smugglers', flavor: 'Desert guides moving dispatches and contraband through mountain passes.' },
  { name: 'Hazara Chiefs', flavor: 'Semi-autonomous mountain leaders controlling central Afghan intelligence.' },

  // KANDAHAR (60..71)
  { name: 'Bank', flavor: 'Sarraf money-changers keeping silver rupees circulating across southern cities.' },
  { name: 'Bolan Pass', flavor: 'Steep gorge gateway between the Indus plain and southern Afghanistan.' },
  { name: 'Kandahari Markets', flavor: 'Bustling pomegranates, wool, and spice hub anchoring southern trade.' },
  { name: 'British Regulars', flavor: 'East India Company and Crown infantry marching through the Bolan Pass.' },
  { name: 'Sir John Keane', flavor: 'Commander-in-chief who led the British advance to Kandahar and Ghazni.' },
  { name: 'Jezail Sharpshooters', flavor: 'Long-barreled Afghan marksmen famed for deadly accuracy in mountain ridges.' },
  { name: 'Barakzai Sadars', flavor: 'Brotherhood of Kandahar nobles governing southern Afghanistan.' },
  { name: 'Giljee Nobles', flavor: 'Proud southern Pashtun chiefs quick to resist imperial interference.' },
  { name: 'Baluchi Chiefs', flavor: 'Tribal guardians of the Bolan Pass whose subsidies kept caravans safe.' },
  { name: 'William Hay Macnaghten', flavor: 'Chief British political envoy managing intelligence and subsidies in Kabul.' },
  { name: 'William Moorcroft', flavor: 'Veterinary explorer gathering intelligence across Central Asia in disguise.' },
  { name: 'Charles Masson', flavor: 'Scholar, numismatist, and reluctant informant tracking Bactrian ruins and court plots.' },
];

function actionsFor(suit: Suit, rank: 1 | 2 | 3): ActKind[] {
  if (suit === 'economic') return rank === 1 ? ['tax'] : ['tax', 'gift'];
  if (suit === 'military') return rank === 1 ? ['battle'] : rank === 2 ? ['battle', 'build'] : ['build', 'move'];
  if (suit === 'political') return rank === 1 ? ['build'] : rank === 2 ? ['build', 'tax'] : ['tax', 'gift'];
  return rank === 1 ? ['betray'] : rank === 2 ? ['betray', 'move'] : ['battle', 'betray'];
}

function impactsFor(suit: Suit, rank: 1 | 2 | 3, n: number): Impact[] {
  const impacts: Impact[] = [];
  if (suit === 'economic') impacts.push('leverage');
  if (suit === 'military') impacts.push('army');
  if (suit === 'political') impacts.push('tribe');
  if (suit === 'intelligence') impacts.push('spy');
  if (rank >= 2 && suit === 'military') impacts.push('road');
  if (rank >= 2 && suit === 'political') impacts.push('army');
  if (rank >= 3 && suit === 'intelligence') impacts.push('spy');
  if (n % 5 === 0) impacts.push('favor');
  return impacts;
}

function courtCards(): CourtCard[] {
  const cards: CourtCard[] = [];
  let n = 0;
  for (const region of REGIONS) {
    for (const suit of SUITS) {
      for (const loyalty of COALITIONS) {
        const rank = ((n % 3) + 1) as 1 | 2 | 3;
        const meta = HISTORICAL_COURT_META[n];
        cards.push({
          id: `court-${n}`,
          kind: 'court',
          name: meta?.name ?? `${REGION_NAME[region]} ${SUIT_NAME[suit]}`,
          flavor: meta?.flavor,
          image: `/assets/pax-pamir/cards/court-${n}.webp`,
          suit,
          loyalty,
          region,
          rank,
          patriot: n % 7 === 0,
          prize: n % 11 === 0,
          impacts: impactsFor(suit, rank, n),
          actions: actionsFor(suit, rank),
          spies: [],
        });
        n += 1;
      }
    }
  }
  return cards;
}

function effectCard(
  id: string,
  name: string,
  image: string,
  buy: EventEffect,
  discard: EventEffect,
  buyLine: string,
  discardLine: string
): EventCard {
  return { id, kind: 'event', name, image, buy, discard, buyLine, discardLine };
}

function eventCards(): EventCard[] {
  return [
    effectCard('event-0', 'Backing of Persian Aristocracy', '/assets/pax-pamir/events/ev-8.webp', { kind: 'rupees', n: 2 }, { kind: 'suit', suit: 'economic' }, 'The buyer takes two rupees.', 'Economic cards become favored.'),
    effectCard('event-1', 'New Tactics', '/assets/pax-pamir/events/ev-0.webp', { kind: 'suit', suit: 'military' }, { kind: 'suit', suit: 'political' }, 'Military cards become favored.', 'Political cards become favored.'),
    effectCard('event-2', 'Koh-i-noor Recovered', '/assets/pax-pamir/events/ev-1.webp', { kind: 'rupees', n: 1 }, { kind: 'skim' }, 'The buyer takes one rupee.', 'Each court pays one rupee if it holds any.'),
    effectCard('event-3', 'Rumor in the Bazaar', '/assets/pax-pamir/events/ev-3.webp', { kind: 'suit', suit: 'intelligence' }, { kind: 'trim-army' }, 'Intelligence cards become favored.', 'The largest coalition loses one army.'),
    effectCard('event-4', 'Nation Building', '/assets/pax-pamir/events/ev-7.webp', { kind: 'rupees', n: 3 }, { kind: 'trim-road' }, 'The buyer takes three rupees.', 'The largest coalition loses one road.'),
    effectCard('event-5', 'Courtly Manners', '/assets/pax-pamir/events/ev-2.webp', { kind: 'suit', suit: 'economic' }, { kind: 'suit', suit: 'political' }, 'Economic cards become favored.', 'Political cards become favored.'),
    effectCard('event-6', 'Public Withdrawal', '/assets/pax-pamir/events/ev-6.webp', { kind: 'rupees', n: 2 }, { kind: 'skim' }, 'The buyer takes two rupees.', 'Each court pays one rupee if it holds any.'),
    effectCard('event-7', 'Nationalism', '/assets/pax-pamir/events/ev-5.webp', { kind: 'suit', suit: 'military' }, { kind: 'trim-army' }, 'Military cards become favored.', 'The largest coalition loses one army.'),
    effectCard('event-8', 'Conflict Fatigue', '/assets/pax-pamir/events/ev-4.webp', { kind: 'rupees', n: 1 }, { kind: 'trim-road' }, 'The buyer takes one rupee.', 'The largest coalition loses one road.'),
    effectCard('event-9', 'Other Persuasive Methods', '/assets/pax-pamir/events/ev-9.webp', { kind: 'suit', suit: 'intelligence' }, { kind: 'suit', suit: 'economic' }, 'Intelligence cards become favored.', 'Economic cards become favored.'),
    effectCard('event-10', 'Pashtunwali Values', '/assets/pax-pamir/events/ev-10.webp', { kind: 'skim' }, { kind: 'rupees', n: 1 }, 'Each other court pays one rupee to the buyer when it can.', 'Each court takes one rupee.'),
    effectCard('event-11', 'Rebuke', '/assets/pax-pamir/events/ev-11.webp', { kind: 'trim-road' }, { kind: 'suit', suit: 'military' }, 'The largest coalition loses one road.', 'Military cards become favored.'),
  ];
}

export function buildDeck(playerCount: number, shuffle: <T>(items: T[]) => T[]): Card[] {
  const courts = shuffle(courtCards());
  const events = shuffle(eventCards());
  const pileSize = 5 + playerCount;
  const piles: Card[][] = [];
  for (let i = 0; i < 6; i += 1) piles.push(courts.splice(0, pileSize));
  for (let i = 0; i < 4; i += 1) piles[i + 2]!.push({ id: `dom-${i}`, kind: 'dominance' });
  piles[1]!.push(events[0]!, events[1]!);
  for (let i = 0; i < 4; i += 1) piles[i + 2]!.push(events[i + 2]!);
  for (const pile of piles) {
    const mixed = shuffle(pile);
    pile.splice(0, pile.length, ...mixed);
  }
  return [...piles[0]!, ...piles[1]!, ...piles[2]!, ...piles[3]!, ...piles[4]!, ...piles[5]!];
}

export function isCourt(card: Card | null | undefined): card is CourtCard {
  return !!card && card.kind === 'court';
}
