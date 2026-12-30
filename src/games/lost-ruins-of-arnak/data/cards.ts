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
  item('Aeroplane', 4, 3, [P, P], 'Send an archaeologist to a site: a plane of the way is already paid. Discovering a new site also costs 2 compasses less.', [{ k: 'arch', travelDiscount: [P], compassDiscount: 2 }]),
  item('Airdrop', 2, 1, [P], 'Take an item from the card row into your hand, for free. This card then leaves the game.', [{ k: 'gainCard', kind: 'item', dest: 'hand' }], { exileSelf: true }),
  item('Army Knife', 3, 1, [C, S], 'Pick two different ones: a coin, a compass, a tablet, or exile a card.', [{ k: 'choose', pick: 2, labels: ['Exile a card', '1 coin', '1 compass', '1 tablet'], options: [[{ k: 'exile' }], [g({ coin: 1 })], [g({ compass: 1 })], [g({ tablet: 1 })]] }]),
  item('Automobile', 3, 3, [C, C], 'Free action: gain 2 compasses.', [g({ compass: 2 })], { free: true }),
  item('Axe', 2, 2, [S], 'Exile a card. Gain a compass.', [{ k: 'exile' }, g({ compass: 1 })]),
  item('Bear Trap', 2, 1, [C], 'Overcome a guardian without paying its price, but not one beside another player. This card then leaves the game.', [{ k: 'overcomeFree', notOccupiedByOthers: true }], { exileSelf: true }),
  item('Binoculars', 4, 1, [S], 'Get the reward of any discovered level-1 site, without going there.', [{ k: 'activate', levels: [1] }]),
  item('Bow and Arrows', 2, 2, [C], 'Gain a compass for each guardian beside you and each one you have overcome, up to 3.', [{ k: 'perGuardian', max: 3 }]),
  item('Brush', 3, 3, [C], 'Gain a compass for each idol you have, up to 3.', [{ k: 'perIdol', max: 3 }]),
  item('Carrier Pigeon', 2, 1, [S], 'Free action: gain 2 tablets.', [g({ tablet: 2 })], { free: true }),
  item('Chronometer', 3, 2, [S, S], 'Free action: gain a coin and a compass. Or pass for this round with it, and gain 3 compasses.', [g({ coin: 1, compass: 1 })], { free: true, passAlt: [g({ compass: 3 })] }),
  item('Dog', 3, 1, [C], 'Gain a compass. Then get the reward of a site in the bottom row where nobody stands.', [g({ compass: 1 }), { k: 'activate', levels: [0], unoccupied: true }]),
  item('Fishing Rod', 2, 2, [S], 'Buy an item for 3 coins less. You may also pick the top card of the item deck.', [{ k: 'buy', kind: 'item', discount: 3, includeTop: true }]),
  item('Flask', 2, 1, [S], 'Draw 3 cards. This card then leaves the game.', [{ k: 'draw', n: 3 }], { exileSelf: true }),
  item('Gold Pan', 1, 1, [S, S], 'Free action: gain 2 coins.', [g({ coin: 2 })], { free: true }),
  item('Grappling Hook', 2, 2, [C], 'Use up another card of your hand. For it you draw a card and may exile one.', [{ k: 'useUp', then: [{ k: 'draw', n: 1 }, { k: 'exile' }] }]),
  item('Hat', 1, 1, [S], 'Free action: gain a coin and a compass.', [g({ coin: 1, compass: 1 })], { free: true }),
  item('Horse', 4, 1, [C, C], 'Draw a card. Gain a coin and a compass.', [{ k: 'draw', n: 1 }, g({ coin: 1, compass: 1 })]),
  item('Hot Air Balloon', 2, 1, [P], 'Send an archaeologist to a site: a plane of the way is already paid. Discovering a new site also costs 3 compasses less. This card then leaves the game.', [{ k: 'arch', travelDiscount: [P], compassDiscount: 3 }], { exileSelf: true }),
  item('Journal', 3, 1, [C, S], 'Move your notebook one row up for free. This card then leaves the game.', [{ k: 'research', token: 'book', free: true }], { exileSelf: true }),
  item('Lantern', 3, 2, [C], 'Get the reward of any site in the bottom row, without going there.', [{ k: 'activate', levels: [0] }]),
  item('Large Backpack', 3, 1, [C], 'Gain a coin. Draw a card from the bottom of your deck, where new items go.', [g({ coin: 1 }), { k: 'drawBottom', n: 1 }]),
  item('Machete', 4, 1, [C], 'Exile a card. Gain 2 compasses.', [{ k: 'exile' }, g({ compass: 2 })]),
  item('Ostrich', 3, 1, [C, C], 'Draw a card. Then send an archaeologist to a site: a car of the way is already paid.', [{ k: 'draw', n: 1 }, { k: 'arch', travelDiscount: [C] }]),
  item('Pack Donkey', 4, 1, [C, C], 'Draw 2 cards.', [{ k: 'draw', n: 2 }]),
  item('Parrot', 2, 2, [S], 'Use up another card of your hand to gain a jewel.', [{ k: 'useUp', then: [g({ jewel: 1 })] }]),
  item('Pickaxe', 1, 1, [C], 'Pay a compass to gain a tablet and an arrowhead.', [{ k: 'pay', r: { compass: 1 }, then: [g({ tablet: 1, arrowhead: 1 })] }]),
  item('Precision Compass', 4, 1, [S], 'Buy an artifact for 3 compasses less. You may also pick the top card of the artifact deck.', [{ k: 'buy', kind: 'artifact', discount: 3, includeTop: true }]),
  item('Revolver', 4, 1, [S, S], 'Pay a compass to overcome a guardian beside you, without paying its price.', [{ k: 'pay', r: { compass: 1 }, then: [{ k: 'overcomeFree' }] }]),
  item('Rope', 2, 1, [S], 'Use up another card of your hand to draw 2 cards.', [{ k: 'useUp', then: [{ k: 'draw', n: 2 }] }]),
  item('Rough Map', 1, 1, [S], 'Gain 3 compasses. This card then leaves the game.', [g({ compass: 3 })], { exileSelf: true }),
  item('Sea Turtle', 3, 1, [S, S], 'Draw a card. Then send an archaeologist to a site: a ship of the way is already paid.', [{ k: 'draw', n: 1 }, { k: 'arch', travelDiscount: [S] }]),
  item('Steam Boat', 3, 3, [S, S], 'Free action: gain 2 compasses.', [g({ compass: 2 })], { free: true }),
  item('Sturdy Boots', 1, 1, [C, C], 'Gain a compass. Then send an archaeologist to a site: 2 boots of the way are already paid.', [g({ compass: 1 }), { k: 'arch', travelDiscount: [B, B] }]),
  item('Tent', 4, 2, [C], 'One of your archaeologists gets the reward of their site once more. On level 2 you pay 2 compasses first.', [{ k: 'activate', levels: [0, 1, 2], mine: true, l2Surcharge: { compass: 2 } }]),
  item('Theodolite', 3, 1, [S], 'Gain a coin, and a compass for each of your archaeologists on a site.', [g({ coin: 1 }), { k: 'perPlacedArch' }]),
  item('Torch', 2, 2, [S], 'Exile a card. Gain a tablet.', [{ k: 'exile' }, g({ tablet: 1 })]),
  item('Trowel', 1, 1, [C], 'Pay a compass to gain a jewel.', [{ k: 'pay', r: { compass: 1 }, then: [g({ jewel: 1 })] }]),
  item('Watch', 1, 1, [S], 'Free action: gain 2 coins. Or pass for this round with it, and gain 3 coins.', [g({ coin: 2 })], { free: true, passAlt: [g({ coin: 3 })] }),
  item('Whip', 2, 1, [C], 'Buy an artifact for 4 compasses less. This card then leaves the game.', [{ k: 'buy', kind: 'artifact', discount: 4 }], { exileSelf: true }),
];

/** The 35 base-game artifacts. Playing one from hand costs 1 tablet; buying it lets you use it for free. */
export const ARTIFACTS: CardDef[] = [
  artifact('Ancient Wine', 3, 1, 'Gain a coin. Then use one of the assistants on offer once, with the gold side.', [g({ coin: 1 }), { k: 'assistantSide', side: 'gold' }]),
  artifact('Ceremonial Rattle', 3, 2, 'One of your used assistants is ready again.', [{ k: 'refresh', n: 1 }]),
  artifact('Cleansing Cauldron', 3, 1, 'Draw a card, then exile a card.', [{ k: 'draw', n: 1 }, { k: 'exile' }]),
  artifact('Coconut Flask', 3, 2, 'Gain 2 coins. Then use one of the assistants on offer once, with the silver side.', [g({ coin: 2 }), { k: 'assistantSide', side: 'silver' }]),
  artifact('Crystal Earring', 4, 2, 'Draw up to 3 cards and keep one. You may put one back on top of your deck. The rest is used up.', [{ k: 'drawKeep', n: 3 }]),
  artifact('Decorated Horn', 2, 1, 'Swap one of your assistants for one on offer. The new one is ready to use, and gold if the old one was gold.', [{ k: 'swapAssistant' }]),
  artifact("Guardian's Crown", 4, 2, 'Send a guardian beside you to an empty site on level 0 or 1, and get the reward of that site.', [{ k: 'moveGuardian' }]),
  artifact("Guardian's Ocarina", 4, 2, 'Take one of your archaeologists back, to send out again. And in this round every symbol on your cards pays a plane.', [{ k: 'ocarina' }], { travel: [P, P] }),
  artifact('Guiding Skull', 4, 1, 'Pay a compass to get the reward of a level-2 site that is still hidden in the stack.', [{ k: 'pay', r: { compass: 1 }, then: [{ k: 'revealSite', level: 2 }] }]),
  artifact('Guiding Stone', 3, 1, 'Get the reward of a level-1 site that is still hidden in the stack.', [{ k: 'revealSite', level: 1 }]),
  artifact('Hunting Arrows', 4, 1, 'Gain a Fear card and 2 arrowheads.', [{ k: 'fear' }, g({ arrowhead: 2 })]),
  artifact('Idol of Ara-Anu', 3, 1, 'Move one step up the research track, and pay a jewel less.', [{ k: 'research', discounts: [{ jewel: 1 }] }]),
  artifact('Inscribed Blade', 2, 1, 'Move one step up the research track, and pay an arrowhead less or 2 tablets less.', [{ k: 'research', discounts: [{ arrowhead: 1 }, { tablet: 2 }] }]),
  artifact('Monkey Medallion', 4, 2, 'Take an item from the card row for free. It goes on top of your deck, so you draw it next.', [{ k: 'gainCard', kind: 'item', dest: 'top' }]),
  artifact('Mortar', 3, 1, 'Exile a card. Gain 2 coins.', [{ k: 'exile' }, g({ coin: 2 })]),
  artifact('Obsidian Earring', 4, 2, 'Draw up to 2 cards from the bottom of your deck. Keep one, the other is used up.', [{ k: 'bottomKeep', n: 2 }]),
  artifact('Ornate Hammer', 4, 2, 'The last item of the card row leaves the game. Then take any item that has left the game: it goes under your deck.', [{ k: 'hammer' }]),
  artifact('Passage Shell', 3, 1, 'Send an archaeologist to a site in the bottom row for free. You may take its reward twice.', [{ k: 'freeDigL0', times: 2 }]),
  artifact("Pathfinder's Sandals", 3, 1, 'Move one of your archaeologists to a different site in the bottom row, and get its reward.', [{ k: 'relocate', levels: [0] }]),
  artifact("Pathfinder's Staff", 4, 1, 'Move one of your archaeologists to a different site on level 0 or 1, and get its reward.', [{ k: 'relocate', levels: [0, 1] }]),
  artifact('Ritual Dagger', 4, 2, 'Exile a card. Gain an arrowhead.', [{ k: 'exile' }, g({ arrowhead: 1 })]),
  artifact('Runes of the Dead', 4, 1, 'Gain a Fear card, a coin and 3 tablets.', [{ k: 'fear' }, g({ coin: 1, tablet: 3 })]),
  artifact('Sacred Drum', 4, 1, 'Use up another card of your hand. For it 2 of your used assistants are ready again.', [{ k: 'useUp', then: [{ k: 'refresh', n: 2 }] }]),
  artifact('Serpent Idol', 2, 1, 'Gain a Fear card and a jewel.', [{ k: 'fear' }, g({ jewel: 1 })]),
  artifact("Serpent's Gold", 3, 2, 'Gain a Fear card and 4 coins.', [{ k: 'fear' }, g({ coin: 4 })]),
  artifact('Star Charts', 4, 2, 'Pay a coin to get the rewards of 2 different sites in the bottom row.', [{ k: 'pay', r: { coin: 1 }, then: [{ k: 'activate', levels: [0], count: 2 }] }]),
  artifact('Stone Jar', 2, 1, 'Draw a card.', [{ k: 'draw', n: 1 }]),
  artifact('Stone Key', 4, 2, 'Take an idol back out of its slot. The points of the slot count again, and you can use the idol once more.', [{ k: 'stoneKey' }]),
  artifact('Sundial', 2, 1, 'Gain 2 tablets. Or pass for this round with it, and gain a jewel.', [g({ tablet: 2 })], { passAlt: [g({ jewel: 1 })] }),
  artifact('Tigerclaw Hairpin', 4, 2, 'Exile a card. Then get the reward of a site in the bottom row where nobody stands.', [{ k: 'exile' }, { k: 'activate', levels: [0], unoccupied: true }]),
  artifact("Trader's Coins", 3, 1, 'Swap a tablet for an arrowhead, or an arrowhead for a jewel. Gain 2 coins.', [{ k: 'trade' }, g({ coin: 2 })]),
  artifact("Trader's Scales", 4, 2, 'Swap a tablet for an arrowhead, or an arrowhead for a jewel. Gain 3 coins.', [{ k: 'trade' }, g({ coin: 3 })]),
  artifact('Treasure Chest', 4, 3, 'Draw a card. Gain a coin.', [{ k: 'draw', n: 1 }, g({ coin: 1 })]),
  artifact('War Club', 4, 1, 'Overcome a guardian beside you, without paying its price.', [{ k: 'overcomeFree' }]),
  artifact('War Mask', 3, 1, 'Gain an arrowhead. In this round guardians bring you no Fear.', [g({ arrowhead: 1 }), { k: 'noGuardianFear' }]),
];

export const FEAR: CardDef = { id: 'fear', name: 'Fear', kind: 'fear', cost: 0, points: -1, travel: [B], free: false, effect: [], text: 'It does nothing when you play it. Use it to pay a boot 🥾, or exile it to get rid of it.' };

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
