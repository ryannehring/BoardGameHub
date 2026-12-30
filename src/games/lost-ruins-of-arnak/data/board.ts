import type { BirdSpaceId, BoardSide, BonusType, Effect, IdolType, ResBag, ResearchSpaceId, SiteLevel, SnakeSpaceId, TravelIcon } from '../types';

const g = (r: ResBag): Effect => ({ k: 'gain', r });

export interface SiteSlotDef {
  index: number;
  level: SiteLevel;
  /** Travel cost of each archaeologist space. */
  spaces: TravelIcon[][];
  /** Rival tie-break row: 0 = level-0 row (lowest) … 3 = level-2 row (highest). */
  row: number;
  /** Left-to-right order inside its row. */
  col: number;
  /** Level-0 printed effect. */
  effect?: Effect[];
  name?: string;
}

/** Bird Temple main board site slots. */
export const SITE_SLOTS: SiteSlotDef[] = [
  { index: 0, level: 0, row: 0, col: 0, spaces: [['boot'], ['boot', 'boot']], effect: [g({ coin: 2 })], name: 'Base Camp' },
  { index: 1, level: 0, row: 0, col: 1, spaces: [['boot'], ['boot', 'boot']], effect: [g({ compass: 2 })], name: 'Canyon Lookout' },
  { index: 2, level: 0, row: 0, col: 2, spaces: [['boot'], ['boot', 'boot']], effect: [g({ tablet: 2 })], name: 'Sea Tower' },
  { index: 3, level: 0, row: 0, col: 3, spaces: [['boot'], ['boot', 'boot']], effect: [g({ arrowhead: 1 })], name: 'Serpent Crypt' },
  { index: 4, level: 0, row: 0, col: 4, spaces: [['boot'], ['boot', 'boot']], effect: [{ k: 'useUp', then: [g({ jewel: 1 })] }], name: 'Bird Cliffs' },
  { index: 5, level: 1, row: 1, col: 0, spaces: [['car']] },
  { index: 6, level: 1, row: 1, col: 1, spaces: [['car']] },
  { index: 7, level: 1, row: 1, col: 2, spaces: [['ship']] },
  { index: 8, level: 1, row: 1, col: 3, spaces: [['ship']] },
  { index: 9, level: 1, row: 2, col: 0, spaces: [['car']] },
  { index: 10, level: 1, row: 2, col: 1, spaces: [['car']] },
  { index: 11, level: 1, row: 2, col: 2, spaces: [['ship']] },
  { index: 12, level: 1, row: 2, col: 3, spaces: [['ship']] },
  { index: 13, level: 2, row: 3, col: 0, spaces: [['car', 'car']] },
  { index: 14, level: 2, row: 3, col: 1, spaces: [['car', 'car']] },
  { index: 15, level: 2, row: 3, col: 2, spaces: [['ship', 'ship']] },
  { index: 16, level: 2, row: 3, col: 3, spaces: [['ship', 'ship']] },
];

/** Snake Temple main board: the same sites, but four of them have different travel costs. */
const SNAKE_TRAVEL: Record<number, TravelIcon[]> = {
  10: ['boot', 'boot'],
  11: ['plane'],
  14: ['boot', 'plane'],
  15: ['car', 'ship'],
};
export const SNAKE_SITE_SLOTS: SiteSlotDef[] = SITE_SLOTS.map((s) =>
  SNAKE_TRAVEL[s.index] ? { ...s, spaces: [SNAKE_TRAVEL[s.index]] } : s
);

export const DISCOVER_COST: Record<1 | 2, number> = { 1: 3, 2: 6 };

export interface SiteTileDef {
  id: string;
  level: 1 | 2;
  effect: Effect[];
  text: string;
}

export const SITE_TILES: SiteTileDef[] = [
  { id: 's1800', level: 1, effect: [{ k: 'draw', n: 1 }, g({ coin: 1, tablet: 1 })], text: 'Draw a card, gain a coin and a tablet.' },
  { id: 's1801', level: 1, effect: [g({ tablet: 1, arrowhead: 1 })], text: 'Gain a tablet and an arrowhead.' },
  { id: 's1802', level: 1, effect: [{ k: 'fear' }, g({ tablet: 1, jewel: 1 })], text: 'Gain a Fear card, a tablet and a jewel.' },
  { id: 's1803', level: 1, effect: [{ k: 'choose', labels: ['2 compasses', 'An item for free'], options: [[g({ compass: 2 })], [{ k: 'gainCard', kind: 'item' }]] }], text: 'Gain 2 compasses, or take an item for free.' },
  { id: 's1804', level: 1, effect: [g({ coin: 1, arrowhead: 1 })], text: 'Gain a coin and an arrowhead.' },
  { id: 's1805', level: 1, effect: [{ k: 'fear' }, g({ compass: 1, jewel: 1 })], text: 'Gain a Fear card, a compass and a jewel.' },
  { id: 's1806', level: 1, effect: [g({ jewel: 1 })], text: 'Gain a jewel.' },
  { id: 's1807', level: 1, effect: [{ k: 'draw', n: 1 }, g({ arrowhead: 1 })], text: 'Draw a card and gain an arrowhead.' },
  { id: 's1808', level: 1, effect: [g({ compass: 1, arrowhead: 1 })], text: 'Gain a compass and an arrowhead.' },
  { id: 's1809', level: 1, effect: [g({ coin: 1, tablet: 2 })], text: 'Gain a coin and 2 tablets.' },
  { id: 's1601', level: 2, effect: [g({ arrowhead: 1, jewel: 1 })], text: 'Gain an arrowhead and a jewel.' },
  { id: 's1602', level: 2, effect: [g({ tablet: 2, jewel: 1 })], text: 'Gain 2 tablets and a jewel.' },
  { id: 's1603', level: 2, effect: [g({ coin: 1, compass: 1, tablet: 1, arrowhead: 1 })], text: 'Gain a coin, a compass, a tablet and an arrowhead.' },
  { id: 's1604', level: 2, effect: [{ k: 'draw', n: 1 }, g({ tablet: 1, jewel: 1 })], text: 'Draw a card, gain a tablet and a jewel.' },
  { id: 's1605', level: 2, effect: [{ k: 'fear' }, g({ tablet: 2, arrowhead: 2 })], text: 'Gain a Fear card, 2 tablets and 2 arrowheads.' },
  { id: 's1606', level: 2, effect: [g({ compass: 2, jewel: 1 })], text: 'Gain 2 compasses and a jewel.' },
];

export interface GuardianDef {
  id: string;
  name: string;
  /** Resources needed to overcome it. */
  cost: ResBag;
  /** Travel icons needed to overcome it (paid like travel costs). */
  travel: TravelIcon[];
  /** "Use up a card" as part of the cost. */
  useUp?: boolean;
  /** The boon: a travel value or a free effect. */
  boonTravel?: TravelIcon;
  boon?: Effect[];
  boonText: string;
}

export const GUARDIANS: GuardianDef[] = [
  { id: 'g1301', name: 'Scorpion', cost: { compass: 1, arrowhead: 1 }, travel: [], useUp: true, boon: [{ k: 'draw', n: 1 }], boonText: 'Draw a card' },
  { id: 'g1302', name: 'Stone Owl', cost: { tablet: 3 }, travel: [], boonTravel: 'plane', boonText: 'A plane ✈️ for a way' },
  { id: 'g1303', name: 'Ruby Phoenix', cost: { jewel: 1 }, travel: ['boot'], boonTravel: 'plane', boonText: 'A plane ✈️ for a way' },
  { id: 'g1304', name: 'Crimson Panther', cost: { compass: 2, arrowhead: 1 }, travel: [], boonTravel: 'ship', boonText: 'A ship ⛴️ for a way' },
  { id: 'g1305', name: 'Ant Swarm', cost: { compass: 1 }, travel: ['boot', 'boot'], boon: [{ k: 'exile' }], boonText: 'Exile a card' },
  { id: 'g1306', name: 'Feathered Drake', cost: { arrowhead: 1 }, travel: ['plane'], boon: [{ k: 'exile' }], boonText: 'Exile a card' },
  { id: 'g1307', name: 'Web Weaver', cost: { coin: 1, arrowhead: 1 }, travel: [], useUp: true, boon: [{ k: 'exile' }], boonText: 'Exile a card' },
  { id: 'g1308', name: 'Armored Beetle', cost: { coin: 2, arrowhead: 1 }, travel: [], boonTravel: 'car', boonText: 'A car 🚙 for a way' },
  { id: 'g1309', name: 'Horned Lizard', cost: { tablet: 1, arrowhead: 1 }, travel: ['boot'], boon: [{ k: 'exile' }], boonText: 'Exile a card' },
  { id: 'g1310', name: 'Swamp Toad', cost: { arrowhead: 1 }, travel: ['car'], boonTravel: 'ship', boonText: 'A ship ⛴️ for a way' },
  { id: 'g1400', name: 'River Boar', cost: { arrowhead: 1 }, travel: ['ship'], boonTravel: 'car', boonText: 'A car 🚙 for a way' },
  { id: 'g1401', name: 'Maned Tusker', cost: { coin: 1, arrowhead: 1 }, travel: ['boot'], boonTravel: 'car', boonText: 'A car 🚙 for a way' },
  { id: 'g1402', name: 'Crimson Wyvern', cost: { arrowhead: 1 }, travel: ['plane'], boon: [{ k: 'exile' }], boonText: 'Exile a card' },
  { id: 'g1403', name: 'Gilded Fiend', cost: { coin: 4 }, travel: [], boon: [{ k: 'trade' }], boonText: 'Swap a tablet for an arrowhead, or an arrowhead for a jewel' },
  { id: 'g1404', name: 'Jungle Serpent', cost: { compass: 1, coin: 1, arrowhead: 1 }, travel: [], boonTravel: 'ship', boonText: 'A ship ⛴️ for a way' },
];

export const IDOL_REWARD: Record<IdolType, { effect: Effect[] }> = {
  coin: { effect: [g({ coin: 1 })] },
  compass: { effect: [g({ compass: 1 })] },
  tablet: { effect: [g({ tablet: 1 })] },
  exile: { effect: [{ k: 'exile' }] },
  trade: { effect: [{ k: 'trade' }] },
  refresh: { effect: [{ k: 'refresh', n: 1 }] },
};

export const IDOL_POOL: IdolType[] = [
  'coin', 'coin', 'coin', 'compass', 'compass', 'compass', 'tablet', 'tablet', 'tablet',
  'exile', 'exile', 'exile', 'trade', 'trade', 'refresh', 'refresh',
];

/** Idol slot effects printed on the player board, and the points each empty slot scores. */
export const IDOL_SLOT_OPTIONS: { label: string; effect: Effect[] }[] = [
  { label: 'Pay a coin → gain a jewel', effect: [{ k: 'pay', r: { coin: 1 }, then: [g({ jewel: 1 })] }] },
  { label: 'Gain an arrowhead', effect: [g({ arrowhead: 1 })] },
  { label: 'Gain 2 tablets', effect: [g({ tablet: 2 })] },
  { label: 'Gain a coin and a compass', effect: [g({ coin: 1, compass: 1 })] },
  { label: 'Draw a card', effect: [{ k: 'draw', n: 1 }] },
];
export const IDOL_SLOT_POINTS = [1, 2, 3, 4];

export interface AssistantSideDef {
  free: boolean;
  /** Options; more than one = the player chooses. */
  options: Effect[][];
  labels: string[];
}

export interface AssistantDef {
  id: string;
  name: string;
  silver: AssistantSideDef;
  gold: AssistantSideDef;
}

const side = (labels: string[], options: Effect[][], free = true): AssistantSideDef => ({ free, options, labels });

export const ASSISTANTS: AssistantDef[] = [
  { id: 'a601', name: 'Linguist', silver: side(['Gain a tablet'], [[g({ tablet: 1 })]]), gold: side(['Gain a coin and a tablet'], [[g({ coin: 1, tablet: 1 })]]) },
  { id: 'a602', name: 'Excavator', silver: side(['Pay a boot 🥾 → gain an arrowhead'], [[{ k: 'payTravel', icons: ['boot'], then: [g({ arrowhead: 1 })] }]]), gold: side(['Gain an arrowhead'], [[g({ arrowhead: 1 })]]) },
  { id: 'a603', name: 'Collector', silver: side(['Pay a coin → gain an arrowhead'], [[{ k: 'pay', r: { coin: 1 }, then: [g({ arrowhead: 1 })] }]]), gold: side(['Pay a coin → gain an arrowhead or a jewel'], [[{ k: 'pay', r: { coin: 1 }, then: [{ k: 'choose', labels: ['Arrowhead', 'Jewel'], options: [[g({ arrowhead: 1 })], [g({ jewel: 1 })]] }] }]]) },
  { id: 'a604', name: 'Field Medic', silver: side(['Exile a card'], [[{ k: 'exile' }]]), gold: side(['Gain a compass and exile a card'], [[g({ compass: 1 }), { k: 'exile' }]]) },
  { id: 'a605', name: 'Porter', silver: side(['Draw a card, then use up a card'], [[{ k: 'draw', n: 1 }, { k: 'useUp', then: [], required: true }]]), gold: side(['Draw a card'], [[{ k: 'draw', n: 1 }]]) },
  { id: 'a606', name: 'Pilot', silver: side(['Gain a coin', 'A plane ✈️ for a way'], [[g({ coin: 1 })], [{ k: 'travel', icons: ['plane'] }]]), gold: side(['Gain 2 coins', '2 planes ✈️ for a way'], [[g({ coin: 2 })], [{ k: 'travel', icons: ['plane', 'plane'] }]]) },
  { id: 'a607', name: 'Driver', silver: side(['Gain a compass', 'A car 🚙 for a way'], [[g({ compass: 1 })], [{ k: 'travel', icons: ['car'] }]]), gold: side(['Gain a coin and a compass', '2 cars 🚙 for a way'], [[g({ coin: 1, compass: 1 })], [{ k: 'travel', icons: ['car', 'car'] }]]) },
  { id: 'a608', name: 'Sea Captain', silver: side(['Gain a compass', 'A ship ⛴️ for a way'], [[g({ compass: 1 })], [{ k: 'travel', icons: ['ship'] }]]), gold: side(['Gain a coin and a compass', '2 ships ⛴️ for a way'], [[g({ coin: 1, compass: 1 })], [{ k: 'travel', icons: ['ship', 'ship'] }]]) },
  { id: 'a609', name: 'Quartermaster', silver: side(['Buy a card for 1 less'], [[{ k: 'buy', kind: 'either', discount: 1 }]], false), gold: side(['Buy a card for 2 less'], [[{ k: 'buy', kind: 'either', discount: 2 }]], false) },
  { id: 'a610', name: 'Trader', silver: side(['Swap a tablet for an arrowhead, or an arrowhead for a jewel'], [[{ k: 'trade' }]]), gold: side(['Swap a tablet for an arrowhead or an arrowhead for a jewel, and gain a compass'], [[{ k: 'trade' }, g({ compass: 1 })]]) },
  { id: 'a611', name: 'Scout', silver: side(['Gain a compass'], [[g({ compass: 1 })]]), gold: side(['Gain 2 compasses'], [[g({ compass: 2 })]]) },
  { id: 'a703', name: 'Prospector', silver: side(['Gain a coin, and a boot 🥾 for a way'], [[g({ coin: 1 }), { k: 'travel', icons: ['boot'] }]]), gold: side(['Gain 3 coins'], [[g({ coin: 3 })]]) },
];

export interface ResearchSpaceDef {
  id: ResearchSpaceId;
  row: number;
  /** Cost to move into this space. */
  cost: ResBag;
  next: ResearchSpaceId[];
  /** Crossing this bridge also costs an idol from the supply crates. */
  idol?: boolean;
  /** Which player counts get a bonus tile here: 'all' | '3+' | '4'. */
  bonus?: BonusSlot;
  /** Several bonus tiles share this space and each arrival chooses one (left to right). */
  bonusRow?: BonusSlot[];
}
export type BonusSlot = 'all' | '3+' | '4';

export const RESEARCH_SPACES: Record<BirdSpaceId, ResearchSpaceDef> = {
  start: { id: 'start', row: 0, cost: {}, next: ['r1L', 'r1R'] },
  r1L: { id: 'r1L', row: 1, cost: { compass: 1, arrowhead: 1 }, next: ['r2L', 'r2R'] },
  r1R: { id: 'r1R', row: 1, cost: { jewel: 1 }, next: ['r2R'] },
  r2L: { id: 'r2L', row: 2, cost: { jewel: 1 }, next: ['r3'], bonus: 'all' },
  r2R: { id: 'r2R', row: 2, cost: { tablet: 1, arrowhead: 1 }, next: ['r3'], bonus: 'all' },
  r3: { id: 'r3', row: 3, cost: { tablet: 2, arrowhead: 1 }, next: ['r4L', 'r4M', 'r4R'], bonus: '4' },
  r4L: { id: 'r4L', row: 4, cost: { coin: 1, tablet: 1, arrowhead: 1 }, next: ['r5'], bonus: 'all' },
  r4M: { id: 'r4M', row: 4, cost: { tablet: 1, jewel: 1 }, next: ['r5'], bonus: 'all' },
  r4R: { id: 'r4R', row: 4, cost: { arrowhead: 2 }, next: ['r5'], bonus: 'all' },
  r5: { id: 'r5', row: 5, cost: { coin: 1, jewel: 1 }, next: ['r6L', 'r6R'], bonus: '4' },
  r6L: { id: 'r6L', row: 6, cost: { compass: 1, jewel: 1 }, next: ['r7L'], bonus: 'all' },
  r6R: { id: 'r6R', row: 6, cost: { tablet: 2, arrowhead: 1 }, next: ['r7L', 'r7R'], bonus: 'all' },
  r7L: { id: 'r7L', row: 7, cost: { coin: 1, tablet: 1, arrowhead: 1 }, next: ['temple'], bonus: '3+' },
  r7R: { id: 'r7R', row: 7, cost: { tablet: 1, jewel: 1 }, next: ['temple'], bonus: '3+' },
  temple: { id: 'temple', row: 8, cost: { coin: 1, compass: 1, jewel: 1 }, next: [] },
};

export const SNAKE_RESEARCH_SPACES: Record<SnakeSpaceId, ResearchSpaceDef> = {
  start: { id: 'start', row: 0, cost: {}, next: ['r1L', 'r1R'] },
  r1L: { id: 'r1L', row: 1, cost: { compass: 1, tablet: 2 }, next: ['r2L', 'r2M'] },
  r1R: { id: 'r1R', row: 1, cost: { jewel: 1 }, next: ['r2M', 'r2R'] },
  r2L: { id: 'r2L', row: 2, cost: { coin: 1, compass: 1, arrowhead: 1 }, next: ['r3L'], bonus: 'all' },
  r2M: { id: 'r2M', row: 2, cost: { tablet: 1, jewel: 1 }, next: ['r3L', 'r3R'], bonus: '3+' },
  r2R: { id: 'r2R', row: 2, cost: { arrowhead: 2 }, next: ['r3R'], bonus: 'all' },
  r3L: { id: 'r3L', row: 3, cost: { tablet: 2, arrowhead: 1 }, next: ['r4'], bonus: 'all' },
  r3R: { id: 'r3R', row: 3, cost: { coin: 1, jewel: 1 }, next: ['r4'], bonus: 'all' },
  r4: { id: 'r4', row: 4, cost: {}, idol: true, next: ['r5L', 'r5R'] },
  r5L: { id: 'r5L', row: 5, cost: { arrowhead: 2 }, next: ['r6L', 'r6R'], bonus: '4' },
  r5R: { id: 'r5R', row: 5, cost: { tablet: 1, jewel: 1 }, next: ['r6R'], bonus: '4' },
  r6L: { id: 'r6L', row: 6, cost: { tablet: 1, jewel: 1 }, next: ['r7'], bonus: 'all' },
  r6R: { id: 'r6R', row: 6, cost: { compass: 1, tablet: 3 }, next: ['r7'], bonus: 'all' },
  r7: { id: 'r7', row: 7, cost: { coin: 1, tablet: 1, arrowhead: 1 }, next: ['temple'], bonusRow: ['all', '3+', 'all'] },
  temple: { id: 'temple', row: 8, cost: { compass: 1, arrowhead: 1, jewel: 1 }, next: [] },
};

export interface ResearchRowDef {
  row: number;
  glassPoints: number;
  bookPoints: number;
  glass: Effect[];
  book: Effect[];
  glassText: string;
  bookText: string;
}

export const RESEARCH_ROWS: ResearchRowDef[] = [
  { row: 0, glassPoints: 0, bookPoints: 0, glass: [], book: [], glassText: '', bookText: '' },
  { row: 1, glassPoints: 1, bookPoints: 0, glass: [g({ coin: 1 })], book: [{ k: 'gainAssistant' }], glassText: 'Gain a coin', bookText: 'Gain an assistant' },
  { row: 2, glassPoints: 2, bookPoints: 1, glass: [g({ compass: 1 })], book: [{ k: 'gainAssistant' }], glassText: 'Gain a compass', bookText: 'Gain an assistant' },
  { row: 3, glassPoints: 4, bookPoints: 2, glass: [g({ compass: 1 })], book: [{ k: 'upgradeAssistant' }], glassText: 'Gain a compass', bookText: 'Turn an assistant to gold: stronger, and ready again' },
  { row: 4, glassPoints: 6, bookPoints: 4, glass: [g({ compass: 1 })], book: [{ k: 'upgradeAssistant' }], glassText: 'Gain a compass', bookText: 'Turn an assistant to gold: stronger, and ready again' },
  { row: 5, glassPoints: 9, bookPoints: 6, glass: [g({ compass: 1 })], book: [g({ compass: 3 })], glassText: 'Gain a compass', bookText: 'Gain 3 compasses' },
  { row: 6, glassPoints: 12, bookPoints: 8, glass: [{ k: 'draw', n: 1 }], book: [{ k: 'gainCard', kind: 'artifact' }], glassText: 'Draw a card', bookText: 'Take an artifact for free' },
  { row: 7, glassPoints: 16, bookPoints: 10, glass: [g({ compass: 1 })], book: [{ k: 'overcomeFree' }], glassText: 'Gain a compass', bookText: 'Overcome a guardian beside you for free' },
];

export const SNAKE_RESEARCH_ROWS: ResearchRowDef[] = [
  { row: 0, glassPoints: 0, bookPoints: 0, glass: [], book: [], glassText: '', bookText: '' },
  { row: 1, glassPoints: 1, bookPoints: 0, glass: [g({ coin: 1 })], book: [{ k: 'gainAssistant' }], glassText: 'Gain a coin', bookText: 'Gain an assistant' },
  { row: 2, glassPoints: 2, bookPoints: 3, glass: [g({ coin: 2 })], book: [{ k: 'exile' }], glassText: 'Gain 2 coins', bookText: 'Exile a card' },
  { row: 3, glassPoints: 3, bookPoints: 4, glass: [{ k: 'draw', n: 1 }], book: [{ k: 'upgradeAssistant' }], glassText: 'Draw a card', bookText: 'Turn an assistant to gold: stronger, and ready again' },
  { row: 4, glassPoints: 4, bookPoints: 5, glass: [{ k: 'rescueAssistant' }], book: [{ k: 'gainCard', kind: 'artifact' }], glassText: 'Rescue an assistant, who can help from the next round on', bookText: 'Take an artifact for free' },
  { row: 5, glassPoints: 5, bookPoints: 8, glass: [{ k: 'upgradeAssistant' }], book: [{ k: 'refresh', n: 1 }], glassText: 'Turn an assistant to gold: stronger, and ready again', bookText: 'Make a used assistant ready again' },
  { row: 6, glassPoints: 10, bookPoints: 12, glass: [{ k: 'fear' }], book: [{ k: 'draw', n: 1 }], glassText: 'Gain a Fear card', bookText: 'Draw a card' },
  { row: 7, glassPoints: 15, bookPoints: 15, glass: [{ k: 'fear' }], book: [g({ jewel: 1 })], glassText: 'Gain a Fear card', bookText: 'Gain a jewel' },
];

export const TEMPLE_POINTS = [23, 21, 20, 19];

export const BONUS_POOL: BonusType[] = ([] as BonusType[]).concat(
  ...(['draw', 'compass', 'trade', 'tablet', 'exile', 'coin'] as BonusType[]).map((b) => [b, b, b])
);

export const BONUS_EFFECT: Record<BonusType, { effect: Effect[]; text: string }> = {
  draw: { effect: [{ k: 'draw', n: 1 }], text: 'Draw a card' },
  compass: { effect: [g({ compass: 1 })], text: 'Gain a compass' },
  trade: { effect: [{ k: 'trade' }], text: 'Swap a tablet for an arrowhead, or an arrowhead for a jewel' },
  tablet: { effect: [g({ tablet: 1 })], text: 'Gain a tablet' },
  exile: { effect: [{ k: 'exile' }], text: 'Exile a card' },
  coin: { effect: [g({ coin: 1 })], text: 'Gain a coin' },
};

/** Temple tile stacks: points and the cost groups needed. Cost groups: A = coin + 2 tablets, B = jewel, C = compass + arrowhead. */
export const TEMPLE_COST_GROUPS: ResBag[] = [{ coin: 1, tablet: 2 }, { jewel: 1 }, { compass: 1, arrowhead: 1 }];
/** Snake Temple: coin and compass swap places on the outer two costs. */
export const SNAKE_TEMPLE_COST_GROUPS: ResBag[] = [{ compass: 1, tablet: 2 }, { jewel: 1 }, { coin: 1, arrowhead: 1 }];
export const TEMPLE_STACKS: { points: number; groups: number[] }[] = [
  { points: 11, groups: [0, 1, 2] },
  { points: 6, groups: [0, 1] },
  { points: 6, groups: [1, 2] },
  { points: 2, groups: [0] },
  { points: 2, groups: [1] },
  { points: 2, groups: [2] },
];

/** Everything printed differently on the two sides of the main board. */
export interface BoardSideDef {
  side: BoardSide;
  name: string;
  sites: SiteSlotDef[];
  spaces: Partial<Record<ResearchSpaceId, ResearchSpaceDef>>;
  rows: ResearchRowDef[];
  templeCosts: ResBag[];
  /** The side has the assistant rescue space. */
  rescue: boolean;
}

export const BOARD_SIDES: Record<BoardSide, BoardSideDef> = {
  bird: { side: 'bird', name: 'Bird Temple', sites: SITE_SLOTS, spaces: RESEARCH_SPACES, rows: RESEARCH_ROWS, templeCosts: TEMPLE_COST_GROUPS, rescue: false },
  snake: { side: 'snake', name: 'Snake Temple', sites: SNAKE_SITE_SLOTS, spaces: SNAKE_RESEARCH_SPACES, rows: SNAKE_RESEARCH_ROWS, templeCosts: SNAKE_TEMPLE_COST_GROUPS, rescue: true },
};

export function boardSide(state: { boardSide?: BoardSide }): BoardSideDef {
  return BOARD_SIDES[state.boardSide ?? 'bird'];
}

export function researchSpace(side: BoardSideDef, id: ResearchSpaceId): ResearchSpaceDef {
  const def = side.spaces[id];
  if (!def) throw new Error(`No research space ${id} on the ${side.name} side`);
  return def;
}

export const STARTING_RESOURCES: ResBag[] = [
  { coin: 2 },
  { coin: 1, compass: 1 },
  { coin: 2, compass: 1 },
  { coin: 1, compass: 2 },
];

/** Solo rival action tiles (base game). */
export interface RivalTileDef {
  id: string;
  color: 'arch' | 'green' | 'red';
  action: 'dig' | 'discover' | 'item' | 'artifact' | 'research' | 'guardian';
  resource?: 'coin' | 'compass' | 'tablet' | 'arrowhead' | 'jewel';
  /** Discover: per-round level (0 = nothing) and whether a guardian appears. */
  discover?: { level: 0 | 1 | 2; guardian: boolean }[];
  text: string;
}

export const RIVAL_TILES: RivalTileDef[] = [
  { id: 'r59200', color: 'arch', action: 'dig', resource: 'coin', text: 'It goes to a site that brings coins.' },
  { id: 'r59201', color: 'arch', action: 'dig', resource: 'tablet', text: 'It goes to a site that brings tablets.' },
  { id: 'r59202', color: 'arch', action: 'dig', resource: 'jewel', text: 'It goes to a site that brings jewels.' },
  { id: 'r59300', color: 'arch', action: 'dig', resource: 'compass', text: 'It goes to a site that brings compasses.' },
  { id: 'r59301', color: 'arch', action: 'dig', resource: 'arrowhead', text: 'It goes to a site that brings arrowheads.' },
  {
    id: 'r5503', color: 'green', action: 'discover', text: 'It discovers a site: on level 1 in rounds 1 to 3, on level 2 in round 4. In rounds 1 and 3 a guardian wakes up. In round 5 it does nothing.',
    discover: [{ level: 1, guardian: true }, { level: 1, guardian: false }, { level: 1, guardian: true }, { level: 2, guardian: false }, { level: 0, guardian: false }],
  },
  {
    id: 'r5504', color: 'red', action: 'discover', text: 'It discovers a site: on level 1 in rounds 1 to 3, on level 2 later. In rounds 2 and 4 a guardian wakes up.',
    discover: [{ level: 1, guardian: false }, { level: 1, guardian: true }, { level: 1, guardian: false }, { level: 2, guardian: true }, { level: 2, guardian: false }],
  },
  { id: 'r5507', color: 'green', action: 'item', text: 'It takes the item with the fewest points.' },
  { id: 'r5505', color: 'red', action: 'item', text: 'It takes the item with the most points.' },
  { id: 'r5510', color: 'green', action: 'artifact', text: 'It takes the artifact with the fewest points.' },
  { id: 'r5506', color: 'red', action: 'artifact', text: 'It takes the artifact with the most points.' },
  { id: 'r5509', color: 'green', action: 'research', text: 'It researches, and takes an assistant out of the offer. In round 5 it does nothing.' },
  { id: 'r5602', color: 'red', action: 'research', text: 'It researches, and takes an assistant out of the offer.' },
  { id: 'r5604', color: 'green', action: 'guardian', text: 'It overcomes a guardian beside it. With none there, it researches. In round 5 it does nothing.' },
  { id: 'r5603', color: 'red', action: 'guardian', text: 'It overcomes a guardian beside it. With none there, it researches.' },
];

export function rivalTile(id: string): RivalTileDef {
  const t = RIVAL_TILES.find((r) => r.id === id);
  if (!t) throw new Error('Unknown rival tile ' + id);
  return t;
}
