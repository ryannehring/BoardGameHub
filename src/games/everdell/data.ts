import type {
  BasicEventDef,
  BasicLocationDef,
  EverdellCardDef,
  ForestLocationDef,
  ResourceBag,
  SpecialEventDef,
} from './types';

const r = (twig = 0, resin = 0, pebble = 0, berry = 0): ResourceBag => ({ twig, resin, pebble, berry });

/** Where the paws are printed on base-board.webp. */
export const BASIC_LOCATIONS: readonly BasicLocationDef[] = [
  { id: '3-twigs', label: '3 twigs', shared: false, reward: { twig: 3 }, xPct: 10.9, yPct: 41.0, box: [3.6, 37.0, 14.2, 43.0] },
  { id: '2-twigs-1-card', label: '2 twigs and 1 card', shared: true, reward: { twig: 2, cards: 1 }, xPct: 22.6, yPct: 45.1, box: [14.6, 41.6, 26.8, 47.3] },
  { id: '2-resin', label: '2 resin', shared: false, reward: { resin: 2 }, xPct: 34.6, yPct: 42.5, box: [27.2, 38.6, 37.8, 44.4] },
  { id: '1-resin-1-card', label: '1 resin and 1 card', shared: true, reward: { resin: 1, cards: 1 }, xPct: 45.8, yPct: 45.1, box: [38.2, 41.6, 50.0, 47.3] },
  { id: '2-cards-1-vp', label: '2 cards and 1 point', shared: true, reward: { cards: 2, vp: 1 }, xPct: 54.2, yPct: 43.0, box: [50.2, 39.0, 62.3, 45.4] },
  { id: '1-pebble', label: '1 pebble', shared: false, reward: { pebble: 1 }, xPct: 66.7, yPct: 43.7, box: [63.6, 39.9, 73.2, 45.8] },
  { id: '1-berry-1-card', label: '1 berry and 1 card', shared: true, reward: { berry: 1, cards: 1 }, xPct: 82.4, yPct: 45.0, box: [75.4, 42.1, 86.0, 47.3] },
  { id: '1-berry', label: '1 berry', shared: false, reward: { berry: 1 }, xPct: 89.0, yPct: 40.7, box: [81.4, 37.0, 93.4, 42.0] },
  { id: 'haven', label: 'Haven', shared: true, reward: {}, haven: true, xPct: 71.7, yPct: 88.2, box: [65.0, 83.0, 78.4, 92.2] },
];

export const FOREST_SLOTS = [
  { xPct: 10, yPct: 52 },
  { xPct: 10, yPct: 64.5 },
  { xPct: 89, yPct: 56 },
  { xPct: 88, yPct: 68 },
] as const;

export const JOURNEY_SLOTS = [
  { vp: 2, shared: true, xPct: 21, yPct: 87, box: [16.8, 84.2, 25.6, 88.4] },
  { vp: 3, shared: false, xPct: 24.2, yPct: 90, box: [21.2, 88.4, 28.8, 91.6] },
  { vp: 4, shared: false, xPct: 28.3, yPct: 93, box: [25.2, 91.6, 33, 94.7] },
  { vp: 5, shared: false, xPct: 32.8, yPct: 95.5, box: [29.8, 94.7, 37.4, 98] },
] as const;

export const BASIC_EVENTS: readonly BasicEventDef[] = [
  { id: 'harvest', name: 'Harvest Festival', image: '/assets/everdell/events/basic-harvest.webp', needs: { category: 'green', count: 4 }, requires: '4 green cards', vp: 3, xPct: 20, yPct: 24 },
  { id: 'cartographers', name: "Cartographers' Expedition", image: '/assets/everdell/events/basic-cartographers.webp', needs: { category: 'tan', count: 3 }, requires: '3 brown cards', vp: 3, xPct: 38, yPct: 24 },
  { id: 'tour', name: 'Grand Tour', image: '/assets/everdell/events/basic-tour.webp', needs: { category: 'red', count: 3 }, requires: '3 red cards', vp: 3, xPct: 60, yPct: 24 },
  { id: 'monument', name: 'City Monument', image: '/assets/everdell/events/basic-monument.webp', needs: { category: 'blue', count: 3 }, requires: '3 blue cards', vp: 3, xPct: 78, yPct: 24 },
];

/** Exact 11 Base Forest Locations (Deck 150) */
export const FOREST_LOCATIONS: readonly ForestLocationDef[] = [
  { id: 'f-15000', name: '2 cards and 1 of your choice', image: '/assets/everdell/forest/f-15000.webp', text: 'Draw 2 cards and take 1 resource of your choice.', maxWorkersAt4P: 2 },
  { id: 'f-15001', name: '2 resin and 1 twig', image: '/assets/everdell/forest/f-15001.webp', maxWorkersAt4P: 2 },
  { id: 'f-15002', name: '2 berries and 1 card', image: '/assets/everdell/forest/f-15002.webp', maxWorkersAt4P: 2 },
  { id: 'f-15003', name: '2 of your choice', image: '/assets/everdell/forest/f-15003.webp', text: 'Take 2 resources of your choice.', maxWorkersAt4P: 2 },
  { id: 'f-15004', name: '2 Meadow cards, 1 played cheaper', image: '/assets/everdell/forest/f-15004.webp', text: 'Take 2 cards from the Meadow into your hand. You may play 1 of them right away for 1 resource less.', maxWorkersAt4P: 2 },
  { id: 'f-15005', name: 'Copy a valley place, and 1 card', image: '/assets/everdell/forest/f-15005.webp', text: 'Use any place in the valley, even a taken one, and draw 1 card.', maxWorkersAt4P: 2 },
  { id: 'f-15006', name: '3 berries', image: '/assets/everdell/forest/f-15006.webp', maxWorkersAt4P: 2 },
  { id: 'f-15007', name: '2 new cards for each old one', image: '/assets/everdell/forest/f-15007.webp', text: 'Discard as many cards as you like. Each one brings you 2 new ones.', maxWorkersAt4P: 2 },
  { id: 'f-15008', name: 'Resources for up to 3 cards', image: '/assets/everdell/forest/f-15008.webp', text: 'Discard up to 3 cards. Each one brings you 1 resource of your choice.', maxWorkersAt4P: 2 },
  { id: 'f-15009', name: '1 twig, 1 resin and 1 berry', image: '/assets/everdell/forest/f-15009.webp', maxWorkersAt4P: 2 },
  { id: 'f-15010', name: '3 cards and 1 pebble', image: '/assets/everdell/forest/f-15010.webp', maxWorkersAt4P: 2 },
];

/** Exact 16 Base Special Events (Deck 149 + 43000) */
export const SPECIAL_EVENTS: readonly SpecialEventDef[] = [
  { id: 'e-14900', name: 'The Everdell Games', image: '/assets/everdell/events/e-14900.webp', needs: [], requires: '2 cards of every color', text: '9 points.' },
  { id: 'e-14901', name: 'Tax Relief', image: '/assets/everdell/events/e-14901.webp', needs: ['judge', 'queen'], requires: 'Judge and Queen', text: 'All your green cards work once more. 3 points.' },
  { id: 'e-14902', name: 'Remembering the Fallen', image: '/assets/everdell/events/e-14902.webp', needs: ['cemetery', 'shepherd'], requires: 'Cemetery and Shepherd', text: '3 points for each worker in your Cemetery.' },
  { id: 'e-14903', name: 'An Evening of Fireworks', image: '/assets/everdell/events/e-14903.webp', needs: ['lookout', 'miner-mole'], requires: 'Lookout and Miner Mole', text: 'Lay down up to 3 twigs: 2 points for each.' },
  { id: 'e-14904', name: 'Ministering to Miscreants', image: '/assets/everdell/events/e-14904.webp', needs: ['monk', 'dungeon'], requires: 'Monk and Dungeon', text: '3 points for each animal in your Dungeon.' },
  { id: 'e-14906', name: 'Pristine Chapel Ceiling', image: '/assets/everdell/events/e-14906.webp', needs: ['woodcarver', 'chapel'], requires: 'Woodcarver and Chapel', text: 'For each point on your Chapel: 1 card and 1 resource of your choice now, and 2 points at the end.' },
  { id: 'e-14907', name: 'Capture of the Acorn Thieves', image: '/assets/everdell/events/e-14907.webp', needs: ['courthouse', 'ranger'], requires: 'Courthouse and Ranger', text: 'Lay up to 2 animals from your city beneath it: 3 points for each.' },
  { id: 'e-14908', name: 'A Brilliant Marketing Plan', image: '/assets/everdell/events/e-14908.webp', needs: ['shopkeeper', 'post-office'], requires: 'Shopkeeper and Post Office', text: 'Give other players up to 3 resources: 2 points for each.' },
  { id: 'e-14909', name: 'Ancient Scrolls Discovered', image: '/assets/everdell/events/e-14909.webp', needs: ['historian', 'ruins'], requires: 'Historian and Ruins', text: 'Look at 5 cards. Take any of them into your hand. The others stay beneath it: 1 point for each.' },
  { id: 'e-14910', name: 'A Well Run City', image: '/assets/everdell/events/e-14910.webp', needs: ['chip-sweep', 'clock-tower'], requires: 'Chip Sweep and Clock Tower', text: 'One of your workers comes home at once. 4 points.' },
  { id: 'e-14911', name: 'Croak Wart Cure', image: '/assets/everdell/events/e-14911.webp', needs: ['undertaker', 'barge-toad'], requires: 'Undertaker, Barge Toad and 2 berries', text: 'Pay 2 berries and discard 2 cards from your city. 6 points.' },
  { id: 'e-14912', name: 'Under New Management', image: '/assets/everdell/events/e-14912.webp', needs: ['peddler', 'general-store'], requires: 'Peddler and General Store', text: 'Lay down up to 3 resources: 1 point for each berry or twig, 2 points for each resin or pebble.' },
  { id: 'e-14913', name: 'Performer in Residence', image: '/assets/everdell/events/e-14913.webp', needs: ['inn', 'bard'], requires: 'Inn and Bard', text: 'Lay down up to 3 berries: 2 points for each.' },
  { id: 'e-14914', name: 'Graduation of Scholars', image: '/assets/everdell/events/e-14914.webp', needs: ['teacher', 'university'], requires: 'Teacher and University', text: 'Lay up to 3 animals from your hand beneath it: 2 points for each.' },
  { id: 'e-14915', name: 'Path of the Pilgrims', image: '/assets/everdell/events/e-14915.webp', needs: ['monastery', 'wanderer'], requires: 'Monastery and Wanderer', text: '3 points for each worker in your Monastery.' },
  { id: 'e-43000', name: 'Flying Doctor Service', image: '/assets/everdell/events/e-43000.webp', needs: ['doctor', 'postal-pigeon'], requires: 'Doctor and Postal Pigeon', text: '3 points for each pair of Harvester and Gatherer, in all cities together.' },
];

/** Exact 48 unique Base Cards totaling 128 cards */
export const EVERDELL_CARDS: readonly EverdellCardDef[] = [
  // Constructions (64 cards)
  { id: 'theater', name: 'Theater', kind: 'construction', category: 'purple', unique: true, cost: r(3, 1, 1), baseVp: 3, count: 2, image: '/assets/everdell/cards/c-10900.webp', pairedWith: ['bard'], text: 'At the end: 1 point for each Unique animal in your city.' },
  { id: 'storehouse', name: 'Storehouse', kind: 'construction', category: 'green', unique: false, cost: r(1, 1, 1), baseVp: 2, count: 3, image: '/assets/everdell/cards/c-10901.webp', pairedWith: ['woodcarver'], text: 'Each time it works, put 3 twigs, 2 resin, 1 pebble or 2 berries on it. Send a worker here to take everything that lies on it.' },
  { id: 'university', name: 'University', kind: 'construction', category: 'red', unique: true, cost: r(0, 1, 2), baseVp: 3, count: 2, image: '/assets/everdell/cards/c-10902.webp', pairedWith: ['doctor'], text: 'Send a worker here: discard a card from your city. You get back what it cost, and 1 resource of your choice and 1 point on top.' },
  { id: 'twig-barge', name: 'Twig Barge', kind: 'construction', category: 'green', unique: false, cost: r(1, 0, 1), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-10903.webp', pairedWith: ['barge-toad'], text: 'Brings you 2 twigs.' },
  { id: 'dungeon', name: 'Dungeon', kind: 'construction', category: 'blue', unique: true, cost: r(0, 1, 2), baseVp: 0, count: 2, image: '/assets/everdell/cards/c-10904.webp', pairedWith: ['ranger'], text: 'When you play a card, you may lock up an animal from your city here: the card costs 3 less. There is room for 1, or for 2 if you have the Ranger.' },
  { id: 'courthouse', name: 'Courthouse', kind: 'construction', category: 'blue', unique: true, cost: r(1, 1, 2), baseVp: 2, count: 2, image: '/assets/everdell/cards/c-10905.webp', pairedWith: ['judge'], text: 'After you play a building, take 1 twig, 1 resin or 1 pebble.' },
  { id: 'inn', name: 'Inn', kind: 'construction', category: 'red', unique: false, cost: r(2, 1, 0), baseVp: 2, count: 3, image: '/assets/everdell/cards/c-10906.webp', pairedWith: ['innkeeper'], openDestination: true, text: 'Send a worker here: play a card from the Meadow for 3 less. Others may visit, too: each of their visits brings the owner 1 point.' },
  { id: 'ever-tree', name: 'Ever Tree', kind: 'construction', category: 'purple', unique: true, cost: r(3, 3, 3), baseVp: 5, count: 2, image: '/assets/everdell/cards/c-10908.webp', pairedWith: ['*'], text: 'At the end: 1 point for each purple card in your city. Any one animal may move in here for free.' },
  { id: 'school', name: 'School', kind: 'construction', category: 'purple', unique: true, cost: r(2, 2, 0), baseVp: 2, count: 2, image: '/assets/everdell/cards/c-10909.webp', pairedWith: ['teacher'], text: 'At the end: 1 point for each Common animal in your city.' },
  { id: 'monastery', name: 'Monastery', kind: 'construction', category: 'red', unique: true, cost: r(1, 1, 1), baseVp: 1, count: 2, image: '/assets/everdell/cards/c-10910.webp', pairedWith: ['monk'], permanentWorker: true, text: 'Send a worker here: give another player 2 resources and get 4 points. The worker stays for good. With the Monk there is room for 2.' },
  { id: 'cemetery', name: 'Cemetery', kind: 'construction', category: 'red', unique: true, cost: r(0, 0, 2), baseVp: 0, count: 2, image: '/assets/everdell/cards/c-10911.webp', pairedWith: ['undertaker'], permanentWorker: true, text: 'Send a worker here: look at 4 cards and play 1 of them for free. The worker stays for good. With the Undertaker there is room for 2.' },
  { id: 'clock-tower', name: 'Clock Tower', kind: 'construction', category: 'blue', unique: true, cost: r(3, 0, 1), baseVp: 0, count: 3, image: '/assets/everdell/cards/c-10912.webp', pairedWith: ['historian'], text: 'Comes with 3 points. Before you start a new season, you may pay 1 of them to use a place once more where a worker of yours stands.' },
  { id: 'general-store', name: 'General Store', kind: 'construction', category: 'green', unique: false, cost: r(0, 1, 1), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-10913.webp', pairedWith: ['shopkeeper'], text: 'Brings you 1 berry, or 2 if you have a Farm.' },
  { id: 'mine', name: 'Mine', kind: 'construction', category: 'green', unique: false, cost: r(1, 1, 1), baseVp: 2, count: 3, image: '/assets/everdell/cards/c-10914.webp', pairedWith: ['miner-mole'], text: 'Brings you 1 pebble.' },
  { id: 'castle', name: 'Castle', kind: 'construction', category: 'purple', unique: true, cost: r(2, 3, 3), baseVp: 4, count: 2, image: '/assets/everdell/cards/c-10915.webp', pairedWith: ['king'], text: 'At the end: 1 point for each Common building in your city.' },
  { id: 'crane', name: 'Crane', kind: 'construction', category: 'blue', unique: true, cost: r(0, 0, 1), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-10916.webp', pairedWith: ['architect'], text: 'When you play a building, you may discard this Crane: the building costs 3 less.' },
  { id: 'post-office', name: 'Post Office', kind: 'construction', category: 'red', unique: false, cost: r(1, 2, 0), baseVp: 2, count: 3, image: '/assets/everdell/cards/c-10917.webp', pairedWith: ['postal-pigeon'], openDestination: true, text: 'Send a worker here: give another player 2 cards, discard as many as you like, and fill up your hand to 8. Others may visit, too: each of their visits brings the owner 1 point.' },
  { id: 'resin-refinery', name: 'Resin Refinery', kind: 'construction', category: 'green', unique: false, cost: r(0, 1, 1), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-10918.webp', pairedWith: ['chip-sweep'], text: 'Brings you 1 resin.' },
  { id: 'chapel', name: 'Chapel', kind: 'construction', category: 'red', unique: true, cost: r(2, 1, 1), baseVp: 2, count: 2, image: '/assets/everdell/cards/c-10920.webp', pairedWith: ['shepherd'], text: 'Send a worker here: put 1 point on the Chapel, then draw 2 cards for each point on it.' },
  { id: 'palace', name: 'Palace', kind: 'construction', category: 'purple', unique: true, cost: r(2, 3, 3), baseVp: 4, count: 2, image: '/assets/everdell/cards/c-10921.webp', pairedWith: ['queen'], text: 'At the end: 1 point for each Unique building in your city.' },
  { id: 'lookout', name: 'Lookout', kind: 'construction', category: 'red', unique: true, cost: r(1, 1, 1), baseVp: 2, count: 2, image: '/assets/everdell/cards/c-10922.webp', pairedWith: ['wanderer'], text: 'Send a worker here: use any place in the valley or in the forest, even a taken one.' },
  { id: 'fairgrounds', name: 'Fairgrounds', kind: 'construction', category: 'green', unique: true, cost: r(1, 2, 1), baseVp: 3, count: 3, image: '/assets/everdell/cards/c-10923.webp', pairedWith: ['fool'], text: 'Draw 2 cards.' },
  { id: 'ruins', name: 'Ruins', kind: 'construction', category: 'tan', unique: false, cost: r(0, 0, 0), baseVp: 0, count: 3, image: '/assets/everdell/cards/c-10924.webp', pairedWith: ['peddler'], text: 'Tear down one of your buildings, and the Ruins take its place. You get back what it cost, and 2 cards.' },
  { id: 'farm', name: 'Farm', kind: 'construction', category: 'green', unique: false, cost: r(2, 1, 0), baseVp: 1, count: 8, image: '/assets/everdell/cards/c-36500.webp', pairedWith: ['harvester', 'gatherer'], text: 'Brings you 1 berry.' },

  // Critters (64 cards)
  { id: 'innkeeper', name: 'Innkeeper', kind: 'critter', category: 'blue', unique: true, cost: r(0, 0, 0, 1), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-12701.webp', pairedWith: ['inn'], text: 'When you play an animal, you may discard this Innkeeper: the animal costs 3 berries less.' },
  { id: 'woodcarver', name: 'Woodcarver', kind: 'critter', category: 'green', unique: false, cost: r(0, 0, 0, 2), baseVp: 2, count: 3, image: '/assets/everdell/cards/c-12702.webp', pairedWith: ['storehouse'], text: 'You may pay up to 3 twigs: 1 point for each.' },
  { id: 'shopkeeper', name: 'Shopkeeper', kind: 'critter', category: 'blue', unique: true, cost: r(0, 0, 0, 2), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-12703.webp', pairedWith: ['general-store'], text: 'After you play an animal, take 1 berry.' },
  { id: 'queen', name: 'Queen', kind: 'critter', category: 'red', unique: true, cost: r(0, 0, 0, 5), baseVp: 4, count: 2, image: '/assets/everdell/cards/c-12704.webp', pairedWith: ['palace'], text: 'Send a worker here: play a card worth up to 3 points for free, from your hand or from the Meadow.' },
  { id: 'postal-pigeon', name: 'Postal Pigeon', kind: 'critter', category: 'tan', unique: false, cost: r(0, 0, 0, 2), baseVp: 0, count: 3, image: '/assets/everdell/cards/c-12705.webp', pairedWith: ['post-office'], text: 'Look at 2 cards. You may play 1 of them for free, if it is worth up to 3 points.' },
  { id: 'monk', name: 'Monk', kind: 'critter', category: 'green', unique: true, cost: r(0, 0, 0, 1), baseVp: 0, count: 2, image: '/assets/everdell/cards/c-12706.webp', pairedWith: ['monastery'], text: 'You may give another player up to 2 berries: 2 points for each. Makes room for a second worker in the Monastery.' },
  { id: 'bard', name: 'Bard', kind: 'critter', category: 'tan', unique: true, cost: r(0, 0, 0, 3), baseVp: 0, count: 2, image: '/assets/everdell/cards/c-12707.webp', pairedWith: ['theater'], text: 'You may discard up to 5 cards from your hand: 1 point for each.' },
  { id: 'fool', name: 'Fool', kind: 'critter', category: 'tan', unique: true, cost: r(0, 0, 0, 3), baseVp: -2, count: 2, image: '/assets/everdell/cards/c-12708.webp', pairedWith: ['fairgrounds'], text: 'Goes into the city of another player, takes a space there and costs them 2 points.' },
  { id: 'peddler', name: 'Peddler', kind: 'critter', category: 'green', unique: false, cost: r(0, 0, 0, 2), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-12709.webp', pairedWith: ['ruins'], text: 'You may swap up to 2 of your resources for others.' },
  { id: 'wanderer', name: 'Wanderer', kind: 'critter', category: 'tan', unique: false, cost: r(0, 0, 0, 2), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-12710.webp', pairedWith: ['lookout'], doesNotTakeSpace: true, text: 'Draw 3 cards. Takes no space in your city.' },
  { id: 'doctor', name: 'Doctor', kind: 'critter', category: 'green', unique: true, cost: r(0, 0, 0, 4), baseVp: 4, count: 2, image: '/assets/everdell/cards/c-12711.webp', pairedWith: ['university'], text: 'You may pay up to 3 berries: 1 point for each.' },
  { id: 'barge-toad', name: 'Barge Toad', kind: 'critter', category: 'green', unique: false, cost: r(0, 0, 0, 2), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-12712.webp', pairedWith: ['twig-barge'], text: 'Brings you 2 twigs for each Farm in your city.' },
  { id: 'architect', name: 'Architect', kind: 'critter', category: 'purple', unique: true, cost: r(0, 0, 0, 4), baseVp: 2, count: 2, image: '/assets/everdell/cards/c-12713.webp', pairedWith: ['crane'], text: 'At the end: 1 point for each resin and each pebble you have left, up to 6.' },
  { id: 'miner-mole', name: 'Miner Mole', kind: 'critter', category: 'green', unique: false, cost: r(0, 0, 0, 3), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-12714.webp', pairedWith: ['mine'], text: 'Choose a green card in the city of another player: it works once for you.' },
  { id: 'historian', name: 'Historian', kind: 'critter', category: 'blue', unique: true, cost: r(0, 0, 0, 2), baseVp: 1, count: 3, image: '/assets/everdell/cards/c-12715.webp', pairedWith: ['clock-tower'], text: 'After you play a card, draw 1 card.' },
  { id: 'shepherd', name: 'Shepherd', kind: 'critter', category: 'tan', unique: true, cost: r(0, 0, 0, 3), baseVp: 1, count: 2, image: '/assets/everdell/cards/c-12716.webp', pairedWith: ['chapel'], text: 'You pay the 3 berries to another player. Then take 3 berries, and 1 point for each point on your Chapel.' },
  { id: 'teacher', name: 'Teacher', kind: 'critter', category: 'green', unique: false, cost: r(0, 0, 0, 2), baseVp: 2, count: 3, image: '/assets/everdell/cards/c-12717.webp', pairedWith: ['school'], text: 'Draw 2 cards, keep 1 and give the other to another player.' },
  { id: 'judge', name: 'Judge', kind: 'critter', category: 'blue', unique: true, cost: r(0, 0, 0, 3), baseVp: 2, count: 2, image: '/assets/everdell/cards/c-12718.webp', pairedWith: ['courthouse'], text: 'When you play a card, you may pay 1 resource of its price with another one.' },
  { id: 'chip-sweep', name: 'Chip Sweep', kind: 'critter', category: 'green', unique: false, cost: r(0, 0, 0, 3), baseVp: 2, count: 3, image: '/assets/everdell/cards/c-12719.webp', pairedWith: ['resin-refinery'], text: 'Choose another green card in your city: it works once more.' },
  { id: 'king', name: 'King', kind: 'critter', category: 'purple', unique: true, cost: r(0, 0, 0, 6), baseVp: 4, count: 2, image: '/assets/everdell/cards/c-12721.webp', pairedWith: ['castle'], text: 'At the end: 1 point for each basic event you have reached, and 2 for each special event.' },
  { id: 'ranger', name: 'Ranger', kind: 'critter', category: 'tan', unique: true, cost: r(0, 0, 0, 2), baseVp: 1, count: 2, image: '/assets/everdell/cards/c-12722.webp', pairedWith: ['dungeon'], text: 'Move one of your workers to another place. Makes room for a second animal in the Dungeon.' },
  { id: 'undertaker', name: 'Undertaker', kind: 'critter', category: 'tan', unique: true, cost: r(0, 0, 0, 2), baseVp: 1, count: 2, image: '/assets/everdell/cards/c-12723.webp', pairedWith: ['cemetery'], text: 'Discard 3 cards from the Meadow. New ones come, and you take 1 into your hand. Makes room for a second worker in the Cemetery.' },
  { id: 'gatherer', name: 'Gatherer', kind: 'critter', category: 'purple', unique: false, cost: r(0, 0, 0, 2), baseVp: 2, count: 4, image: '/assets/everdell/cards/c-36400.webp', pairedWith: ['farm'], text: 'Shares a space with a Harvester. At the end: 3 points for such a pair.' },
  { id: 'harvester', name: 'Harvester', kind: 'critter', category: 'green', unique: false, cost: r(0, 0, 0, 3), baseVp: 2, count: 4, image: '/assets/everdell/cards/c-36600.webp', pairedWith: ['farm'], text: 'Shares a space with a Gatherer. As a pair, and with a Farm in your city: 1 resource of your choice.' },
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
