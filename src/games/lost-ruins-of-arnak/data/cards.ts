import type { CardDef, Effect, ResBag, TravelIcon } from '../types';

const g = (r: ResBag): Effect => ({ k: 'gain', r });
const C = 'car' as TravelIcon;
const S = 'ship' as TravelIcon;
const P = 'plane' as TravelIcon;
const B = 'boot' as TravelIcon;

function item(
  name: string,
  cost: number,
  points: number,
  travel: TravelIcon[],
  text: string,
  effect: Effect[],
  extra: Partial<CardDef> = {}
): CardDef {
  return { id: slug(name), name, kind: 'item', cost, points, travel, free: false, effect, text, ...extra };
}

function artifact(name: string, cost: number, points: number, text: string, effect: Effect[], extra: Partial<CardDef> = {}): CardDef {
  return { id: slug(name), name, kind: 'artifact', cost, points, travel: [P], free: false, effect, text, ...extra };
}

export function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** The 40 base-game items, transcribed from the card faces. */
export const ITEMS: CardDef[] = [
  item('Aeroplane', 4, 3, [P, P], 'Dig or discover with a discount of a plane. If discovering, also a discount of 2 compasses.', [{ k: 'arch', travelDiscount: [P], compassDiscount: 2 }]),
  item('Airdrop', 2, 1, [P], 'Exile this card to gain an item from the card row to your hand.', [{ k: 'gainCard', kind: 'item', dest: 'hand' }], { exileSelf: true }),
  item('Army Knife', 3, 1, [C, S], 'Choose two different options: exile a card, a coin, a compass or a tablet.', [{ k: 'choose', pick: 2, labels: ['Exile a card', '1 coin', '1 compass', '1 tablet'], options: [[{ k: 'exile' }], [g({ coin: 1 })], [g({ compass: 1 })], [g({ tablet: 1 })]] }]),
  item('Automobile', 3, 3, [C, C], 'Free action: gain 2 compasses.', [g({ compass: 2 })], { free: true }),
  item('Axe', 2, 2, [S], 'Exile a card. Gain a compass.', [{ k: 'exile' }, g({ compass: 1 })]),
  item('Bear Trap', 2, 1, [C], 'Exile this card to overcome a guardian on a site not occupied by any other player.', [{ k: 'overcomeFree', notOccupiedByOthers: true }], { exileSelf: true }),
  item('Binoculars', 4, 1, [S], 'Activate any level-1 site.', [{ k: 'activate', levels: [1] }]),
  item('Bow and Arrows', 2, 2, [C], 'Gain a compass for each guardian on sites you occupy and each guardian you have overcome, up to 3.', [{ k: 'perGuardian', max: 3 }]),
  item('Brush', 3, 3, [C], 'Gain a compass for each idol you have, up to 3.', [{ k: 'perIdol', max: 3 }]),
  item('Carrier Pigeon', 2, 1, [S], 'Free action: gain 2 tablets.', [g({ tablet: 2 })], { free: true }),
  item('Chronometer', 3, 2, [S, S], 'Free action: gain a coin and a compass — OR — pass to gain 3 compasses.', [g({ coin: 1, compass: 1 })], { free: true, passAlt: [g({ compass: 3 })] }),
  item('Dog', 3, 1, [C], 'Gain a compass. Activate an unoccupied level-0 site.', [g({ compass: 1 }), { k: 'activate', levels: [0], unoccupied: true }]),
  item('Fishing Rod', 2, 2, [S], 'Buy an item with a discount of 3 coins; include the top card of the item deck.', [{ k: 'buy', kind: 'item', discount: 3, includeTop: true }]),
  item('Flask', 2, 1, [S], 'Exile this card to draw 3 cards.', [{ k: 'draw', n: 3 }], { exileSelf: true }),
  item('Gold Pan', 1, 1, [S, S], 'Free action: gain 2 coins.', [g({ coin: 2 })], { free: true }),
  item('Grappling Hook', 2, 2, [C], 'Use up a card to draw a card and exile a card.', [{ k: 'useUp', then: [{ k: 'draw', n: 1 }, { k: 'exile' }] }]),
  item('Hat', 1, 1, [S], 'Free action: gain a coin and a compass.', [g({ coin: 1, compass: 1 })], { free: true }),
  item('Horse', 4, 1, [C, C], 'Draw a card. Gain a coin and a compass.', [{ k: 'draw', n: 1 }, g({ coin: 1, compass: 1 })]),
  item('Hot Air Balloon', 2, 1, [P], 'Exile this card to dig or discover with a discount of a plane. If discovering, also a discount of 3 compasses.', [{ k: 'arch', travelDiscount: [P], compassDiscount: 3 }], { exileSelf: true }),
  item('Journal', 3, 1, [C, S], 'Exile this card to research with your notebook for free.', [{ k: 'research', token: 'book', free: true }], { exileSelf: true }),
  item('Lantern', 3, 2, [C], 'Activate any level-0 site.', [{ k: 'activate', levels: [0] }]),
  item('Large Backpack', 3, 1, [C], 'Gain a coin. Draw a card from the bottom of your deck.', [g({ coin: 1 }), { k: 'drawBottom', n: 1 }]),
  item('Machete', 4, 1, [C], 'Exile a card. Gain 2 compasses.', [{ k: 'exile' }, g({ compass: 2 })]),
  item('Ostrich', 3, 1, [C, C], 'Draw a card. Dig or discover with a discount of a car.', [{ k: 'draw', n: 1 }, { k: 'arch', travelDiscount: [C] }]),
  item('Pack Donkey', 4, 1, [C, C], 'Draw 2 cards.', [{ k: 'draw', n: 2 }]),
  item('Parrot', 2, 2, [S], 'Use up a card to gain a jewel.', [{ k: 'useUp', then: [g({ jewel: 1 })] }]),
  item('Pickaxe', 1, 1, [C], 'Pay a compass to gain a tablet and an arrowhead.', [{ k: 'pay', r: { compass: 1 }, then: [g({ tablet: 1, arrowhead: 1 })] }]),
  item('Precision Compass', 4, 1, [S], 'Buy an artifact with a discount of 3 compasses; include the top card of the artifact deck.', [{ k: 'buy', kind: 'artifact', discount: 3, includeTop: true }]),
  item('Revolver', 4, 1, [S, S], 'Pay a compass to overcome a guardian (without paying its cost).', [{ k: 'pay', r: { compass: 1 }, then: [{ k: 'overcomeFree' }] }]),
  item('Rope', 2, 1, [S], 'Use up a card to draw 2 cards.', [{ k: 'useUp', then: [{ k: 'draw', n: 2 }] }]),
  item('Rough Map', 1, 1, [S], 'Exile this card to gain 3 compasses.', [g({ compass: 3 })], { exileSelf: true }),
  item('Sea Turtle', 3, 1, [S, S], 'Draw a card. Dig or discover with a discount of a ship.', [{ k: 'draw', n: 1 }, { k: 'arch', travelDiscount: [S] }]),
  item('Steam Boat', 3, 3, [S, S], 'Free action: gain 2 compasses.', [g({ compass: 2 })], { free: true }),
  item('Sturdy Boots', 1, 1, [C, C], 'Gain a compass. Dig or discover with a discount of 2 boots.', [g({ compass: 1 }), { k: 'arch', travelDiscount: [B, B] }]),
  item('Tent', 4, 2, [C], 'Activate a site you occupy. If it is a level-2 site, you must first pay 2 compasses.', [{ k: 'activate', levels: [0, 1, 2], mine: true, l2Surcharge: { compass: 2 } }]),
  item('Theodolite', 3, 1, [S], 'Gain a coin. Gain a compass for each of your archaeologists already placed on the board.', [g({ coin: 1 }), { k: 'perPlacedArch' }]),
  item('Torch', 2, 2, [S], 'Exile a card. Gain a tablet.', [{ k: 'exile' }, g({ tablet: 1 })]),
  item('Trowel', 1, 1, [C], 'Pay a compass to gain a jewel.', [{ k: 'pay', r: { compass: 1 }, then: [g({ jewel: 1 })] }]),
  item('Watch', 1, 1, [S], 'Free action: gain 2 coins — OR — pass to gain 3 coins.', [g({ coin: 2 })], { free: true, passAlt: [g({ coin: 3 })] }),
  item('Whip', 2, 1, [C], 'Exile this card to buy an artifact with a discount of 4 compasses.', [{ k: 'buy', kind: 'artifact', discount: 4 }], { exileSelf: true }),
];

/** The 35 base-game artifacts. Playing one from hand costs 1 tablet; buying it lets you use it for free. */
export const ARTIFACTS: CardDef[] = [
  artifact('Ancient Wine', 3, 1, 'Gain a coin. Use the gold-side effect of one assistant on the supply board.', [g({ coin: 1 }), { k: 'assistantSide', side: 'gold' }]),
  artifact('Ceremonial Rattle', 3, 2, 'Refresh one of your assistants.', [{ k: 'refresh', n: 1 }]),
  artifact('Cleansing Cauldron', 3, 1, 'Draw a card, then exile a card.', [{ k: 'draw', n: 1 }, { k: 'exile' }]),
  artifact('Coconut Flask', 3, 2, 'Gain 2 coins. Use the silver-side effect of one assistant on the supply board.', [g({ coin: 2 }), { k: 'assistantSide', side: 'silver' }]),
  artifact('Crystal Earring', 4, 2, 'Draw up to 3 cards and keep 1. You may return 1 of them to the top of your deck. Use up the rest.', [{ k: 'drawKeep', n: 3 }]),
  artifact('Decorated Horn', 2, 1, 'Exchange one of your assistants with one available on the supply board. The new one is the same level and refreshed.', [{ k: 'swapAssistant' }]),
  artifact("Guardian's Crown", 4, 2, 'Move a guardian from a site you occupy to an unoccupied level-0 or level-1 site with no guardian. Activate that site.', [{ k: 'moveGuardian' }]),
  artifact("Guardian's Ocarina", 4, 2, 'Return a placed archaeologist to your board. Each of your travel icons counts as a plane this round.', [{ k: 'ocarina' }], { travel: [P, P] }),
  artifact('Guiding Skull', 4, 1, 'Pay a compass to reveal the top tile of the level-2 site stack, activate it, then put it on the bottom.', [{ k: 'pay', r: { compass: 1 }, then: [{ k: 'revealSite', level: 2 }] }]),
  artifact('Guiding Stone', 3, 1, 'Reveal the top tile of the level-1 site stack, activate it, then put it on the bottom.', [{ k: 'revealSite', level: 1 }]),
  artifact('Hunting Arrows', 4, 1, 'Gain a Fear card and 2 arrowheads.', [{ k: 'fear' }, g({ arrowhead: 2 })]),
  artifact('Idol of Ara-Anu', 3, 1, 'Research with a discount of a jewel.', [{ k: 'research', discounts: [{ jewel: 1 }] }]),
  artifact('Inscribed Blade', 2, 1, 'Research with a discount of either an arrowhead or 2 tablets.', [{ k: 'research', discounts: [{ arrowhead: 1 }, { tablet: 2 }] }]),
  artifact('Monkey Medallion', 4, 2, 'Gain an item and place it on the top of your deck.', [{ k: 'gainCard', kind: 'item', dest: 'top' }]),
  artifact('Mortar', 3, 1, 'Exile a card. Gain 2 coins.', [{ k: 'exile' }, g({ coin: 2 })]),
  artifact('Obsidian Earring', 4, 2, 'Draw up to 2 cards from the bottom of your deck. Keep 1, use up the other.', [{ k: 'bottomKeep', n: 2 }]),
  artifact('Ornate Hammer', 4, 2, 'Exile the rightmost item in the card row. Gain any item from exile to the bottom of your deck.', [{ k: 'hammer' }]),
  artifact('Passage Shell', 3, 1, 'Send an archaeologist onto a level-0 site for free. You may activate it twice instead of once.', [{ k: 'freeDigL0', times: 2 }]),
  artifact("Pathfinder's Sandals", 3, 1, 'Relocate a placed archaeologist to a level-0 site and activate it.', [{ k: 'relocate', levels: [0] }]),
  artifact("Pathfinder's Staff", 4, 1, 'Relocate a placed archaeologist to a level-0 or level-1 site and activate it.', [{ k: 'relocate', levels: [0, 1] }]),
  artifact('Ritual Dagger', 4, 2, 'Exile a card. Gain an arrowhead.', [{ k: 'exile' }, g({ arrowhead: 1 })]),
  artifact('Runes of the Dead', 4, 1, 'Gain a Fear card, a coin and 3 tablets.', [{ k: 'fear' }, g({ coin: 1, tablet: 3 })]),
  artifact('Sacred Drum', 4, 1, 'Use up a card to refresh 2 of your assistants.', [{ k: 'useUp', then: [{ k: 'refresh', n: 2 }] }]),
  artifact('Serpent Idol', 2, 1, 'Gain a Fear card and a jewel.', [{ k: 'fear' }, g({ jewel: 1 })]),
  artifact("Serpent's Gold", 3, 2, 'Gain a Fear card and 4 coins.', [{ k: 'fear' }, g({ coin: 4 })]),
  artifact('Star Charts', 4, 2, 'Pay a coin to activate any 2 different level-0 sites.', [{ k: 'pay', r: { coin: 1 }, then: [{ k: 'activate', levels: [0], count: 2 }] }]),
  artifact('Stone Jar', 2, 1, 'Draw a card.', [{ k: 'draw', n: 1 }]),
  artifact('Stone Key', 4, 2, 'Move one idol on your player board from a slot back to your supply crates.', [{ k: 'stoneKey' }]),
  artifact('Sundial', 2, 1, 'Gain 2 tablets — OR — pass to gain a jewel.', [g({ tablet: 2 })], { passAlt: [g({ jewel: 1 })] }),
  artifact('Tigerclaw Hairpin', 4, 2, 'Exile a card. Activate an unoccupied level-0 site.', [{ k: 'exile' }, { k: 'activate', levels: [0], unoccupied: true }]),
  artifact("Trader's Coins", 3, 1, 'Make a trade (tablet → arrowhead or arrowhead → jewel). Gain 2 coins.', [{ k: 'trade' }, g({ coin: 2 })]),
  artifact("Trader's Scales", 4, 2, 'Make a trade (tablet → arrowhead or arrowhead → jewel). Gain 3 coins.', [{ k: 'trade' }, g({ coin: 3 })]),
  artifact('Treasure Chest', 4, 3, 'Draw a card. Gain a coin.', [{ k: 'draw', n: 1 }, g({ coin: 1 })]),
  artifact('War Club', 4, 1, 'Overcome a guardian (without paying its cost).', [{ k: 'overcomeFree' }]),
  artifact('War Mask', 3, 1, "Gain an arrowhead. Don't gain Fear from guardians this round.", [g({ arrowhead: 1 }), { k: 'noGuardianFear' }]),
];

export const FEAR: CardDef = { id: 'fear', name: 'Fear', kind: 'fear', cost: 0, points: -1, travel: [B], free: false, effect: [], text: 'No effect. Use it for its travel value (boot). −1 point at the end of the game.' };

export const BASIC_CARDS: CardDef[] = [
  { id: 'funding-car', name: 'Funding', kind: 'funding', cost: 0, points: 0, travel: [C], free: true, effect: [g({ coin: 1 })], text: 'Free action: gain a coin.' },
  { id: 'funding-ship', name: 'Funding', kind: 'funding', cost: 0, points: 0, travel: [S], free: true, effect: [g({ coin: 1 })], text: 'Free action: gain a coin.' },
  { id: 'exploration-car', name: 'Exploration', kind: 'exploration', cost: 0, points: 0, travel: [C], free: true, effect: [g({ compass: 1 })], text: 'Free action: gain a compass.' },
  { id: 'exploration-ship', name: 'Exploration', kind: 'exploration', cost: 0, points: 0, travel: [S], free: true, effect: [g({ compass: 1 })], text: 'Free action: gain a compass.' },
];

const ALL: CardDef[] = [...ITEMS, ...ARTIFACTS, FEAR, ...BASIC_CARDS];
const BY_ID = new Map(ALL.map((c) => [c.id, c]));

export function cardDef(id: string): CardDef {
  const def = BY_ID.get(id);
  if (!def) throw new Error(`Unknown Arnak card: ${id}`);
  return def;
}

export function isArtifactId(id: string): boolean {
  return BY_ID.get(id)?.kind === 'artifact';
}
