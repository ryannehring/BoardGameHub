import type {
  BasicEventDef,
  BasicLocationDef,
  EverdellCardDef,
  ForestLocationDef,
  ResourceBag,
  SpecialEventDef,
} from './types';

const r = (twig = 0, resin = 0, pebble = 0, berry = 0): ResourceBag => ({ twig, resin, pebble, berry });

/** Measured directly from /tmp/bgh-tts-scratch/sheets/ev-board-grid.png */
export const BASIC_LOCATIONS: readonly BasicLocationDef[] = [
  { id: '3-twigs', label: '3 Twigs', shortReward: '+3 Twig', shared: false, reward: { twig: 3 }, xPct: 10.5, yPct: 41 },
  { id: '2-twigs-1-card', label: '2 Twigs + 1 Card', shortReward: '+2 Twig, +1 Card', shared: true, reward: { twig: 2, cards: 1 }, xPct: 22.5, yPct: 45 },
  { id: '2-resin', label: '2 Resin', shortReward: '+2 Resin', shared: false, reward: { resin: 2 }, xPct: 35.5, yPct: 42.5 },
  { id: '1-resin-1-card', label: '1 Resin + 1 Card', shortReward: '+1 Resin, +1 Card', shared: true, reward: { resin: 1, cards: 1 }, xPct: 46, yPct: 45 },
  { id: '2-cards-1-vp', label: '2 Cards + 1 VP', shortReward: '+2 Cards, +1 VP', shared: true, reward: { cards: 2, vp: 1 }, xPct: 54, yPct: 43 },
  { id: '1-pebble', label: '1 Pebble', shortReward: '+1 Pebble', shared: false, reward: { pebble: 1 }, xPct: 66.5, yPct: 43.5 },
  { id: '1-berry-1-card', label: '1 Berry + 1 Card', shortReward: '+1 Berry, +1 Card', shared: true, reward: { berry: 1, cards: 1 }, xPct: 82.5, yPct: 44.5 },
  { id: '1-berry', label: '1 Berry', shortReward: '+1 Berry', shared: false, reward: { berry: 1 }, xPct: 88.5, yPct: 41 },
  { id: 'haven', label: 'Haven', shortReward: 'Discard 2 cards → +1 any', shared: true, reward: {}, haven: true, xPct: 71.5, yPct: 87.5 },
];

export const FOREST_SLOTS = [
  { xPct: 10, yPct: 52 },
  { xPct: 10, yPct: 64.5 },
  { xPct: 89, yPct: 56 },
  { xPct: 88, yPct: 68 },
] as const;

export const JOURNEY_SLOTS = [
  { vp: 2, shared: true, xPct: 20.5, yPct: 86.5 },
  { vp: 3, shared: false, xPct: 24, yPct: 89.5 },
  { vp: 4, shared: false, xPct: 28, yPct: 92.5 },
  { vp: 5, shared: false, xPct: 32.5, yPct: 95.5 },
] as const;

export const BASIC_EVENTS: readonly BasicEventDef[] = [
  { id: 'harvest', name: 'Harvest Festival', image: '/assets/everdell/events/basic-harvest.webp', requires: '4 Green Production cards', vp: 3, xPct: 20, yPct: 24 },
  { id: 'cartographers', name: "Cartographers' Expedition", image: '/assets/everdell/events/basic-cartographers.webp', requires: '3 Tan Traveler cards', vp: 3, xPct: 38, yPct: 24 },
  { id: 'tour', name: 'Grand Tour', image: '/assets/everdell/events/basic-tour.webp', requires: '3 Red Destination cards', vp: 3, xPct: 60, yPct: 24 },
  { id: 'monument', name: 'City Monument', image: '/assets/everdell/events/basic-monument.webp', requires: '3 Blue Governance cards', vp: 3, xPct: 78, yPct: 24 },
];

/** Exact 11 Base Forest Locations (Deck 150) */
export const FOREST_LOCATIONS: readonly ForestLocationDef[] = [
  { id: 'f-15000', name: '2 Cards & 1 Any', image: '/assets/everdell/forest/f-15000.webp', text: 'Draw 2 cards and gain 1 resource of your choice.', maxWorkersAt4P: 2 },
  { id: 'f-15001', name: '2 Resin & 1 Twig', image: '/assets/everdell/forest/f-15001.webp', text: 'Gain 2 Resin and 1 Twig.', maxWorkersAt4P: 2 },
  { id: 'f-15002', name: '2 Berries & 1 Card', image: '/assets/everdell/forest/f-15002.webp', text: 'Gain 2 Berries and draw 1 card.', maxWorkersAt4P: 2 },
  { id: 'f-15003', name: '2 Any Resources', image: '/assets/everdell/forest/f-15003.webp', text: 'Gain 2 resources of your choice.', maxWorkersAt4P: 2 },
  { id: 'f-15004', name: 'Draw 2 & Play -1', image: '/assets/everdell/forest/f-15004.webp', text: 'Draw 2 cards (up to limit) and gain 1 any resource.', maxWorkersAt4P: 2 },
  { id: 'f-15005', name: 'Copy Basic & Draw', image: '/assets/everdell/forest/f-15005.webp', text: 'Copy any Basic Location and draw 1 card.', maxWorkersAt4P: 2 },
  { id: 'f-15006', name: '3 Berries', image: '/assets/everdell/forest/f-15006.webp', text: 'Gain 3 Berries.', maxWorkersAt4P: 2 },
  { id: 'f-15007', name: 'Cycle Cards (2×)', image: '/assets/everdell/forest/f-15007.webp', text: 'Discard any cards, then draw 2 for each discarded.', maxWorkersAt4P: 2 },
  { id: 'f-15008', name: 'Discard up to 3 → Any', image: '/assets/everdell/forest/f-15008.webp', text: 'Discard up to 3 cards and gain 1 resource of your choice for each.', maxWorkersAt4P: 2 },
  { id: 'f-15009', name: '1 Twig, 1 Resin, 1 Berry', image: '/assets/everdell/forest/f-15009.webp', text: 'Gain 1 Twig, 1 Resin, and 1 Berry.', maxWorkersAt4P: 2 },
  { id: 'f-15010', name: '3 Cards & 1 Pebble', image: '/assets/everdell/forest/f-15010.webp', text: 'Draw 3 cards and gain 1 Pebble.', maxWorkersAt4P: 2 },
];

/** Exact 16 Base Special Events (Deck 149 + 43000) */
export const SPECIAL_EVENTS: readonly SpecialEventDef[] = [
  { id: 'e-14900', name: 'The Everdell Games', image: '/assets/everdell/events/e-14900.webp', requires: '2 of each card color', text: '9 VP.' },
  { id: 'e-14901', name: 'Tax Relief', image: '/assets/everdell/events/e-14901.webp', requires: 'Judge + Queen', text: 'Activate Green Production; 3 VP.' },
  { id: 'e-14902', name: 'Remembering the Fallen', image: '/assets/everdell/events/e-14902.webp', requires: 'Cemetery + Shepherd', text: '3 VP per buried worker.' },
  { id: 'e-14903', name: 'Evening of Fireworks', image: '/assets/everdell/events/e-14903.webp', requires: 'Lookout + Miner Mole', text: '6 VP.' },
  { id: 'e-14904', name: 'Ministering to Miscreants', image: '/assets/everdell/events/e-14904.webp', requires: 'Monk + Dungeon', text: '3 VP per prisoner in Dungeon (min 3).' },
  { id: 'e-14906', name: 'Pristine Chapel Ceiling', image: '/assets/everdell/events/e-14906.webp', requires: 'Woodcarver + Chapel', text: 'Draw 1 card, gain 1 any per VP on Chapel; 2 VP per VP on Chapel.' },
  { id: 'e-14907', name: 'Capture of Acorn Thieves', image: '/assets/everdell/events/e-14907.webp', requires: 'Courthouse + Ranger', text: '6 VP.' },
  { id: 'e-14908', name: 'Brilliant Marketing Plan', image: '/assets/everdell/events/e-14908.webp', requires: 'Shopkeeper + Post Office', text: '6 VP.' },
  { id: 'e-14909', name: 'Ancient Scrolls Discovered', image: '/assets/everdell/events/e-14909.webp', requires: 'Historian + Ruins', text: '5 VP.' },
  { id: 'e-14910', name: 'A Well Run City', image: '/assets/everdell/events/e-14910.webp', requires: 'Chip Sweep + Clock Tower', text: 'Bring back 1 deployed worker; 4 VP.' },
  { id: 'e-14911', name: 'Croak Wart Cure', image: '/assets/everdell/events/e-14911.webp', requires: 'Undertaker + Barge Toad', text: 'Pay 2 Berries; 6 VP.' },
  { id: 'e-14912', name: 'Under New Management', image: '/assets/everdell/events/e-14912.webp', requires: 'Peddler + General Store', text: '5 VP.' },
  { id: 'e-14913', name: 'Performer in Residence', image: '/assets/everdell/events/e-14913.webp', requires: 'Inn + Bard', text: '6 VP.' },
  { id: 'e-14914', name: 'Graduation of Scholars', image: '/assets/everdell/events/e-14914.webp', requires: 'Teacher + University', text: '6 VP.' },
  { id: 'e-14915', name: 'Path of the Pilgrims', image: '/assets/everdell/events/e-14915.webp', requires: 'Monastery + Wanderer', text: '3 VP per worker in Monastery.' },
  { id: 'e-43000', name: 'Flying Doctor Service', image: '/assets/everdell/events/e-43000.webp', requires: 'Doctor + Postal Pigeon', text: '3 VP per Harvester/Gatherer pair in every City.' },
];

/** Exact 48 unique Base Cards totaling 128 cards */
export const EVERDELL_CARDS: readonly EverdellCardDef[] = [
  // Constructions (64 cards)
  { id: 'theater', name: 'Theater', kind: 'construction', category: 'purple', unique: true, cost: r(3, 1, 1), baseVp: 3, count: 2, image: '/assets/everdell/cards/c-10900.webp', pairedWith: ['bard'], text: 'Worth +1 VP for each Unique Critter in your city.' },
  { id: 'storehouse', name: 'Storehouse', kind: 'construction', category: 'green', unique: false, cost: r(1, 1, 1), baseVp: 2, count: 3, image: '/assets/everdell/cards/c-10901.webp', pairedWith: ['woodcarver'], text: 'Production: Gain 3 Twigs, 2 Resin, 1 Pebble, or 2 Berries (auto 2 Resin/3 Twigs).' },
  { id: 'university', name: 'University', kind: 'construction', category: 'red', unique: true, cost: r(0, 1, 2), baseVp: 3, count: 2, image: '/assets/everdell/cards/c-10902.webp', pairedWith: ['doctor'], text: 'Discard 1 card from your city: gain its cost + 1 any resource + 1 VP.' },
  { id: 'twig-barge', name: 'Twig Barge', kind: 'construction', category: 'green', unique: false, cost: r(1, 1, 0), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-10903.webp', pairedWith: ['barge-toad'], text: 'Production: Gain 2 Twigs.' },
  { id: 'dungeon', name: 'Dungeon', kind: 'construction', category: 'blue', unique: true, cost: r(2, 1, 2), baseVp: 0, count: 2, image: '/assets/everdell/cards/c-10904.webp', pairedWith: ['ranger'], text: 'Up to twice: sacrifice a Critter from your city when playing a card to reduce cost by 3.' },
  { id: 'courthouse', name: 'Courthouse', kind: 'construction', category: 'blue', unique: true, cost: r(1, 1, 2), baseVp: 2, count: 2, image: '/assets/everdell/cards/c-10905.webp', pairedWith: ['judge'], text: 'After you play a Construction, gain 1 Twig, Resin, or Pebble.' },
  { id: 'inn', name: 'Inn', kind: 'construction', category: 'red', unique: false, cost: r(2, 1, 0), baseVp: 2, count: 3, image: '/assets/everdell/cards/c-10906.webp', pairedWith: ['innkeeper'], openDestination: true, text: 'OPEN: Draw a card & gain 1 resource (owner gains +1 VP when rival visits).' },
  { id: 'ever-tree', name: 'Ever Tree', kind: 'construction', category: 'purple', unique: true, cost: r(3, 3, 3), baseVp: 5, count: 2, image: '/assets/everdell/cards/c-10908.webp', pairedWith: ['*'], text: 'Worth +1 VP for each Purple Prosperity card in your city. Grants 1 free Critter!' },
  { id: 'school', name: 'School', kind: 'construction', category: 'purple', unique: true, cost: r(2, 2, 0), baseVp: 2, count: 2, image: '/assets/everdell/cards/c-10909.webp', pairedWith: ['teacher'], text: 'Worth +1 VP for each Common Critter in your city.' },
  { id: 'monastery', name: 'Monastery', kind: 'construction', category: 'red', unique: true, cost: r(1, 1, 1), baseVp: 1, count: 2, image: '/assets/everdell/cards/c-10910.webp', pairedWith: ['monk'], permanentWorker: true, text: 'Worker stays permanently: give 2 resources to an opponent (or supply) and gain 4 VP.' },
  { id: 'cemetery', name: 'Cemetery', kind: 'construction', category: 'red', unique: true, cost: r(0, 0, 2), baseVp: 0, count: 2, image: '/assets/everdell/cards/c-10911.webp', pairedWith: ['undertaker'], permanentWorker: true, text: 'Worker stays permanently: reveal 4 cards and play 1 for free.' },
  { id: 'clock-tower', name: 'Clock Tower', kind: 'construction', category: 'blue', unique: true, cost: r(3, 0, 1), baseVp: 0, count: 3, image: '/assets/everdell/cards/c-10912.webp', pairedWith: ['historian'], text: 'Starts with 3 VP tokens. Preparing for Season: spend 1 token to gain 1 card & 1 resource.' },
  { id: 'general-store', name: 'General Store', kind: 'construction', category: 'green', unique: false, cost: r(0, 1, 1), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-10913.webp', pairedWith: ['shopkeeper'], text: 'Production: Gain 1 Berry (+1 additional Berry if you have a Farm).' },
  { id: 'mine', name: 'Mine', kind: 'construction', category: 'green', unique: false, cost: r(1, 1, 1), baseVp: 2, count: 3, image: '/assets/everdell/cards/c-10914.webp', pairedWith: ['miner-mole'], text: 'Production: Gain 1 Pebble.' },
  { id: 'castle', name: 'Castle', kind: 'construction', category: 'purple', unique: true, cost: r(2, 3, 3), baseVp: 4, count: 2, image: '/assets/everdell/cards/c-10915.webp', pairedWith: ['king'], text: 'Worth +1 VP for each Common Construction in your city.' },
  { id: 'crane', name: 'Crane', kind: 'construction', category: 'blue', unique: true, cost: r(0, 0, 1), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-10916.webp', pairedWith: ['architect'], text: 'May discard this Crane when playing a Construction to reduce its cost by 3.' },
  { id: 'post-office', name: 'Post Office', kind: 'construction', category: 'red', unique: false, cost: r(1, 2, 0), baseVp: 2, count: 3, image: '/assets/everdell/cards/c-10917.webp', pairedWith: ['postal-pigeon'], openDestination: true, text: 'OPEN: Give opponent 2 cards, discard any & refill hand to 8.' },
  { id: 'resin-refinery', name: 'Resin Refinery', kind: 'construction', category: 'green', unique: false, cost: r(0, 1, 1), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-10918.webp', pairedWith: ['chip-sweep'], text: 'Production: Gain 1 Resin.' },
  { id: 'chapel', name: 'Chapel', kind: 'construction', category: 'red', unique: true, cost: r(2, 1, 1), baseVp: 2, count: 2, image: '/assets/everdell/cards/c-10920.webp', pairedWith: ['shepherd'], text: 'Place 1 VP token on Chapel and draw 2 cards per VP token on it.' },
  { id: 'palace', name: 'Palace', kind: 'construction', category: 'purple', unique: true, cost: r(2, 3, 3), baseVp: 4, count: 2, image: '/assets/everdell/cards/c-10921.webp', pairedWith: ['queen'], text: 'Worth +1 VP for each Unique Construction in your city.' },
  { id: 'lookout', name: 'Lookout', kind: 'construction', category: 'red', unique: true, cost: r(1, 1, 1), baseVp: 2, count: 2, image: '/assets/everdell/cards/c-10922.webp', pairedWith: ['wanderer'], text: 'Copy any Basic or Forest Location.' },
  { id: 'fairgrounds', name: 'Fairgrounds', kind: 'construction', category: 'tan', unique: true, cost: r(1, 2, 1), baseVp: 3, count: 3, image: '/assets/everdell/cards/c-10923.webp', pairedWith: ['fool'], text: 'Draw 2 cards immediately.' },
  { id: 'ruins', name: 'Ruins', kind: 'construction', category: 'tan', unique: false, cost: r(0, 0, 0), baseVp: 0, count: 3, image: '/assets/everdell/cards/c-10924.webp', pairedWith: ['peddler'], text: 'Discard a Construction from your city: gain its cost in resources and draw 2 cards.' },
  { id: 'farm', name: 'Farm', kind: 'construction', category: 'green', unique: false, cost: r(2, 1, 0), baseVp: 1, count: 8, image: '/assets/everdell/cards/c-36500.webp', pairedWith: ['harvester', 'gatherer'], text: 'Production: Gain 1 Berry.' },

  // Critters (64 cards)
  { id: 'innkeeper', name: 'Innkeeper', kind: 'critter', category: 'blue', unique: true, cost: r(0, 0, 0, 1), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-12701.webp', pairedWith: ['inn'], text: 'May discard this Innkeeper when playing a Critter to reduce its cost by 3 Berries.' },
  { id: 'woodcarver', name: 'Woodcarver', kind: 'critter', category: 'green', unique: false, cost: r(0, 0, 0, 2), baseVp: 2, count: 3, image: '/assets/everdell/cards/c-12702.webp', pairedWith: ['storehouse'], text: 'Production: May pay up to 3 Twigs to gain 1 VP each.' },
  { id: 'shopkeeper', name: 'Shopkeeper', kind: 'critter', category: 'blue', unique: true, cost: r(0, 0, 0, 2), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-12703.webp', pairedWith: ['general-store'], text: 'Gain 1 Berry after you play a Critter.' },
  { id: 'queen', name: 'Queen', kind: 'critter', category: 'red', unique: true, cost: r(0, 0, 0, 5), baseVp: 4, count: 2, image: '/assets/everdell/cards/c-12704.webp', pairedWith: ['palace'], text: 'Place a worker here: gain 2 cards & 1 any resource (representing playing a 3-VP card free).' },
  { id: 'postal-pigeon', name: 'Postal Pigeon', kind: 'critter', category: 'tan', unique: false, cost: r(0, 0, 0, 2), baseVp: 0, count: 3, image: '/assets/everdell/cards/c-12705.webp', pairedWith: ['post-office'], text: 'Reveal 2 cards; you may play 1 worth ≤3 VP for free.' },
  { id: 'monk', name: 'Monk', kind: 'critter', category: 'green', unique: true, cost: r(0, 0, 0, 1), baseVp: 0, count: 2, image: '/assets/everdell/cards/c-12706.webp', pairedWith: ['monastery'], text: 'Production: May give up to 2 Berries to gain 2 VP each.' },
  { id: 'bard', name: 'Bard', kind: 'critter', category: 'tan', unique: true, cost: r(0, 0, 0, 3), baseVp: 0, count: 2, image: '/assets/everdell/cards/c-12707.webp', pairedWith: ['theater'], text: 'May discard up to 5 cards from hand to gain 1 VP each.' },
  { id: 'fool', name: 'Fool', kind: 'critter', category: 'tan', unique: true, cost: r(0, 0, 0, 3), baseVp: -2, count: 2, image: '/assets/everdell/cards/c-12708.webp', pairedWith: ['fairgrounds'], text: 'Play this Fool into an empty space in an opponent’s city (-2 VP to them!).' },
  { id: 'peddler', name: 'Peddler', kind: 'critter', category: 'green', unique: false, cost: r(0, 0, 0, 2), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-12709.webp', pairedWith: ['ruins'], text: 'Production: Gain 1 resource of your choice.' },
  { id: 'wanderer', name: 'Wanderer', kind: 'critter', category: 'tan', unique: false, cost: r(0, 0, 0, 2), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-12710.webp', pairedWith: ['lookout'], doesNotTakeSpace: true, text: 'Does not take up a space in your city. Draw 3 cards.' },
  { id: 'doctor', name: 'Doctor', kind: 'critter', category: 'green', unique: true, cost: r(0, 0, 0, 4), baseVp: 4, count: 2, image: '/assets/everdell/cards/c-12711.webp', pairedWith: ['university'], text: 'Production: May pay up to 3 Berries to gain 1 VP each.' },
  { id: 'barge-toad', name: 'Barge Toad', kind: 'critter', category: 'green', unique: false, cost: r(0, 0, 0, 2), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-12712.webp', pairedWith: ['twig-barge'], text: 'Production: Gain 2 Twigs for each Farm in your city.' },
  { id: 'architect', name: 'Architect', kind: 'critter', category: 'purple', unique: true, cost: r(0, 0, 0, 4), baseVp: 2, count: 2, image: '/assets/everdell/cards/c-12713.webp', pairedWith: ['crane'], text: 'Worth +1 VP for each unused Resin and Pebble (max 6).' },
  { id: 'miner-mole', name: 'Miner Mole', kind: 'critter', category: 'green', unique: false, cost: r(0, 0, 0, 3), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-12714.webp', pairedWith: ['mine'], text: 'Production: Copy 1 Green Production card in an opponent’s city.' },
  { id: 'historian', name: 'Historian', kind: 'critter', category: 'blue', unique: true, cost: r(0, 0, 0, 2), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-12715.webp', pairedWith: ['clock-tower'], text: 'Draw 1 card after you play a Critter or Construction.' },
  { id: 'shepherd', name: 'Shepherd', kind: 'critter', category: 'tan', unique: true, cost: r(0, 0, 0, 3), baseVp: 1, count: 2, image: '/assets/everdell/cards/c-12716.webp', pairedWith: ['chapel'], text: 'Gain 3 Berries, then gain 1 VP for each VP token on your Chapel.' },
  { id: 'teacher', name: 'Teacher', kind: 'critter', category: 'green', unique: false, cost: r(0, 0, 0, 2), baseVp: 2, count: 3, image: '/assets/everdell/cards/c-12717.webp', pairedWith: ['school'], text: 'Production: Draw 2 cards, keep 1, and give 1 to an opponent.' },
  { id: 'judge', name: 'Judge', kind: 'critter', category: 'blue', unique: true, cost: r(0, 0, 0, 3), baseVp: 2, count: 2, image: '/assets/everdell/cards/c-12718.webp', pairedWith: ['courthouse'], text: 'When playing a card, may swap 1 resource for any other.' },
  { id: 'chip-sweep', name: 'Chip Sweep', kind: 'critter', category: 'green', unique: false, cost: r(0, 0, 0, 3), baseVp: 2, count: 3, image: '/assets/everdell/cards/c-12719.webp', pairedWith: ['resin-refinery'], text: 'Production: Activate 1 Green Production card in your city.' },
  { id: 'king', name: 'King', kind: 'critter', category: 'purple', unique: true, cost: r(0, 0, 0, 6), baseVp: 4, count: 2, image: '/assets/everdell/cards/c-12721.webp', pairedWith: ['castle'], text: 'Worth +1 VP per Basic Event and +2 VP per Special Event achieved.' },
  { id: 'ranger', name: 'Ranger', kind: 'critter', category: 'tan', unique: true, cost: r(0, 0, 0, 2), baseVp: 1, count: 2, image: '/assets/everdell/cards/c-12722.webp', pairedWith: ['dungeon'], text: 'Gain 1 resource of your choice (represents relocating a worker).' },
  { id: 'undertaker', name: 'Undertaker', kind: 'critter', category: 'tan', unique: true, cost: r(0, 0, 0, 2), baseVp: 1, count: 2, image: '/assets/everdell/cards/c-12723.webp', pairedWith: ['cemetery'], text: 'Refresh 3 Meadow cards and draw 1 card.' },
  { id: 'gatherer', name: 'Gatherer', kind: 'critter', category: 'purple', unique: false, cost: r(0, 0, 0, 2), baseVp: 2, count: 4, image: '/assets/everdell/cards/c-36400.webp', pairedWith: ['farm'], text: 'May share a space with a Harvester. Worth +3 VP if paired with a Harvester.' },
  { id: 'harvester', name: 'Harvester', kind: 'critter', category: 'green', unique: false, cost: r(0, 0, 0, 3), baseVp: 2, count: 4, image: '/assets/everdell/cards/c-36600.webp', pairedWith: ['farm'], text: 'May share a space with a Gatherer. Production: gain 1 any resource if you have a Farm.' },
];

export const EVERDELL_CARD_MAP: Record<string, EverdellCardDef> = Object.fromEntries(
  EVERDELL_CARDS.map((c) => [c.id, c])
);
export const FOREST_LOC_MAP: Record<string, ForestLocationDef> = Object.fromEntries(
  FOREST_LOCATIONS.map((f) => [f.id, f])
);
export const SPECIAL_EVENT_MAP: Record<string, SpecialEventDef> = Object.fromEntries(
  SPECIAL_EVENTS.map((e) => [e.id, e])
);
