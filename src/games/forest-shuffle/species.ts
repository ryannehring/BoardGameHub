import type { DwellerTag, ForestStep, Species } from './types';

/*
 * What each kind of card costs, does and scores, as printed. The leaf is not here: it differs from card to
 * card. The symbol of an expansion is not here either: every card of an expansion has it (data.ts).
 */

const draw = (n: number): ForestStep => ({ kind: 'draw', n });
const free = (filterTag: DwellerTag, remaining = 1): ForestStep => ({ kind: 'free-play', filterTag, remaining });
const TURN: ForestStep = { kind: 'another-turn' };
export const ANY_NUMBER = 99;

const BUTTERFLY: Species = {
  cost: 0,
  tags: ['Insect', 'Butterfly'],
  score: 'Different butterflies make a set: 0, 3, 6, 12, 20, 35, 55 or 80 points for 1 to 8 kinds.',
};
const BAT: Species = { cost: 1, tags: ['Bat'], score: '5 points, once you have 3 different kinds of bats.' };

export const SPECIES: Readonly<Record<string, Species>> = {
  // Trees
  Beech: { cost: 1, tags: ['Tree'], effect: [draw(1)], score: '5 points, once you have at least 4 Beeches.' },
  Birch: { cost: 0, tags: ['Tree'], effect: [draw(1)], score: '1 point.' },
  'Douglas Fir': { cost: 2, tags: ['Tree'], bonus: [TURN], score: '5 points.' },
  'Horse Chestnut': { cost: 1, tags: ['Tree'], score: 'All your Horse Chestnuts together: 1, 4, 9, 16, 25, 36 or 49 points for 1 to 7 of them.' },
  Linden: { cost: 1, tags: ['Tree'], score: '1 point, or 3 points if nobody has more Lindens than you.' },
  Oak: { cost: 2, tags: ['Tree'], bonus: [TURN], score: '10 points, once you have 8 different kinds of trees.' },
  'Silver Fir': { cost: 2, tags: ['Tree'], bonus: [free('Paw')], score: '2 points for each card around this tree.' },
  Sycamore: { cost: 2, tags: ['Tree'], score: '1 point for each of your trees, saplings and this one too.' },
  'European Larch': { cost: 1, tags: ['Tree'], bonus: [free('Alps')], score: '3 points.' },
  'Stone Pine': { cost: 2, tags: ['Tree'], effect: [draw(1)], bonus: [draw(1)], score: '1 point for each of your cards from the Alps, this one too.' },

  // Shrubs
  Elderberry: { cost: 2, tags: ['Shrub'], drawsOn: 'Plant', bonus: [free('Plant')], score: 'No points. It has four places for other cards, like a tree.' },
  'Common Hazel': { cost: 2, tags: ['Shrub'], drawsOn: 'Bat', bonus: [free('Bat')], score: 'No points. It has four places for other cards, like a tree.' },
  Blackthorn: { cost: 2, tags: ['Shrub'], drawsOn: 'Butterfly', bonus: [free('Butterfly')], score: 'No points. It has four places for other cards, like a tree.' },

  // On top
  Bullfinch: { cost: 1, tags: ['Bird'], score: '2 points for each of your insects.' },
  Chaffinch: { cost: 1, tags: ['Bird'], score: '5 points on top of a Beech, none on other trees.' },
  'Eurasian Jay': { cost: 1, tags: ['Bird'], effect: [TURN], score: '3 points.' },
  Goshawk: { cost: 2, tags: ['Bird'], score: '3 points for each of your birds, this one too.' },
  'Great Spotted Woodpecker': { cost: 1, tags: ['Bird'], effect: [draw(1)], score: '10 points if nobody has more trees than you.' },
  'Red Squirrel': { cost: 0, tags: ['Paw'], score: '5 points on top of an Oak, none on other trees.' },
  'Tawny Owl': { cost: 2, tags: ['Bird'], effect: [draw(1)], bonus: [draw(2)], score: '5 points.' },
  'Bearded Vulture': { cost: 1, tags: ['Bird'], effect: [{ kind: 'take-clearing-to-cave', remaining: 2 }], score: '1 point for each card in your cave.' },
  'Common Raven': { cost: 1, tags: ['Bird'], effect: [draw(1)], score: '5 points.' },
  'Golden Eagle': { cost: 1, tags: ['Bird'], score: '1 point for each of your pawed animals and amphibians.' },
  'Barn Owl': { cost: 2, tags: ['Bird'], effect: [{ kind: 'another-turn', withBat: true }], score: '3 points for each of your bats.' },
  'Eurasian Magpie': { cost: 1, tags: ['Bird'], effect: [{ kind: 'take-clearing-to-hand', remaining: 1 }], bonus: [{ kind: 'take-clearing-to-cave', remaining: 2 }], score: '3 points.' },
  Nightingale: { cost: 1, tags: ['Bird'], bonus: [TURN], score: '5 points on top of a shrub, none on trees.' },
  'Large Tortoiseshell': BUTTERFLY,
  'Camberwell Beauty': BUTTERFLY,
  'Peacock Butterfly': BUTTERFLY,
  'Purple Emperor': BUTTERFLY,
  'Silver-Washed Fritillary': BUTTERFLY,
  'Phoebus Apollo': BUTTERFLY,
  'Map Butterfly': BUTTERFLY,

  // Under a tree
  Blackberries: { cost: 0, tags: ['Plant'], score: '2 points for each of your plants, this one too.' },
  'Common Toad': { cost: 0, tags: ['Amphibian'], note: '2 Common Toads may share one place.', score: '5 points for each of 2 Common Toads that share a place. One alone scores nothing.' },
  'Fire Salamander': { cost: 1, tags: ['Amphibian'], bonus: [free('Paw')], score: 'All your Fire Salamanders together: 5, 15 or 25 points for 1, 2 or 3 of them.' },
  Fireflies: { cost: 0, tags: ['Insect'], score: 'All your Fireflies together: 0, 10, 15 or 20 points for 1, 2, 3 or 4 of them.' },
  Hedgehog: { cost: 1, tags: ['Paw'], bonus: [draw(1)], score: '2 points for each of your butterflies.' },
  Mole: { cost: 2, tags: ['Paw'], effect: [{ kind: 'mole-play' }], score: 'No points.' },
  Moss: { cost: 0, tags: ['Plant'], score: '10 points, once you have at least 10 trees. Saplings count.' },
  'Pond Turtle': { cost: 2, tags: ['Amphibian'], effect: [draw(1)], score: '5 points.' },
  'Stag Beetle': { cost: 2, tags: ['Insect'], bonus: [free('Bird')], score: '1 point for each of your pawed animals.' },
  'Tree Ferns': { cost: 1, tags: ['Plant'], effect: [draw(1)], score: '6 points for each of your amphibians.' },
  'Tree Frog': { cost: 0, tags: ['Amphibian'], score: '5 points for each of your Gnats.' },
  'Wild Strawberries': { cost: 0, tags: ['Plant'], score: '10 points, once you have 8 different kinds of trees.' },
  'Wood Ant': { cost: 1, tags: ['Insect'], score: '2 points for each of your cards under a tree, this one too.' },
  Chanterelle: { cost: 2, tags: ['Mushroom'], drawsOn: 'Tree', score: 'No points.' },
  'Fly Agaric': { cost: 2, tags: ['Mushroom'], drawsOn: 'Paw', score: 'No points.' },
  'Parasol Mushroom': { cost: 2, tags: ['Mushroom'], drawsOn: 'bottom', score: 'No points.' },
  'Penny Bun': { cost: 2, tags: ['Mushroom'], drawsOn: 'top', score: 'No points.' },
  'Alpine Newt': { cost: 1, tags: ['Amphibian'], bonus: [free('Alps'), free('Insect')], score: '2 points for each of your insects.' },
  'Black Trumpet': { cost: 2, tags: ['Mushroom'], drawsOn: 'Alps', score: 'No points.' },
  Blueberry: { cost: 1, tags: ['Plant'], effect: [free('Amphibian')], score: '2 points for each different kind of bird you have.' },
  Edelweiss: { cost: 1, tags: ['Plant'], effect: [draw(1)], bonus: [draw(1)], score: '3 points.' },
  Gentian: { cost: 0, tags: ['Plant'], effect: [free('Butterfly')], score: '3 points for each of your butterflies.' },
  Digitalis: { cost: 0, tags: ['Plant'], score: '1, 3, 6, 10 or 15 points for 1 to 5 different kinds of plants you have.' },
  'Great Green Bush-Cricket': { cost: 1, tags: ['Insect'], effect: [free('Bird')], score: '1 point for each of your insects, this one too.' },
  'Stinging Nettle': { cost: 0, tags: ['Plant'], note: 'Any number of butterflies may share the place on top of this tree.', score: '2 points for each of your butterflies.' },
  'Water Vole': { cost: 2, tags: ['Paw'], effect: [{ kind: 'play-saplings' }], bonus: [TURN], score: 'No points.' },

  // At the sides
  'Barbastelle Bat': BAT,
  "Bechstein's Bat": BAT,
  'Brown Long-Eared Bat': BAT,
  'Common Pipistrelle': BAT,
  'Greater Horseshoe Bat': BAT,
  "Savi's Pipistrelle": BAT,
  'Beech Marten': { cost: 1, tags: ['Paw'], effect: [draw(1)], score: '5 points for each of your trees with a card on all four sides.' },
  'Brown Bear': { cost: 3, tags: ['Paw'], effect: [{ kind: 'clearing-to-cave' }], bonus: [draw(1), TURN], score: 'No points.' },
  'European Badger': { cost: 1, tags: ['Paw'], bonus: [free('Paw')], score: '2 points.' },
  'European Fat Dormouse': { cost: 1, tags: ['Paw'], score: '15 points if there is a bat on the other side of its tree.' },
  'European Hare': { cost: 0, tags: ['Paw'], note: 'Any number of European Hares may share one place.', score: '1 point for each of your hares, this one too.' },
  'Fallow Deer': { cost: 2, tags: ['Hoof', 'Deer'], bonus: [draw(2)], score: '3 points for each of your hoofed animals, this one too.' },
  Gnat: { cost: 0, tags: ['Insect'], effect: [free('Bat', ANY_NUMBER)], score: '1 point for each of your bats.' },
  Lynx: { cost: 1, tags: ['Paw'], score: '10 points, once you have a Roe Deer.' },
  Raccoon: { cost: 1, tags: ['Paw'], effect: [{ kind: 'tuck-hand-to-cave' }], score: 'No points.' },
  'Red Deer': { cost: 2, tags: ['Hoof', 'Deer'], bonus: [free('Deer')], score: '1 point for each of your trees and plants. Saplings count.' },
  'Red Fox': { cost: 2, tags: ['Paw'], effect: [{ kind: 'draw-per', per: 'Hare' }], score: '2 points for each of your hares.' },
  'Roe Deer': { cost: 2, tags: ['Hoof', 'Deer'], bonus: [draw(1)], score: '3 points for each of your cards with the same leaf, this one too.' },
  Squeaker: { cost: 0, tags: ['Hoof'], score: '1 point.' },
  'Violet Carpenter Bee': { cost: 1, tags: ['Insect'], score: 'No points, but it counts as one more tree of the kind it sits on.' },
  'Wild Boar': { cost: 2, tags: ['Hoof'], score: '10 points, once you have a Squeaker.' },
  Wolf: { cost: 3, tags: ['Paw'], effect: [{ kind: 'draw-per', per: 'Deer' }], bonus: [TURN], score: '5 points for each of your deer.' },
  'Alpine Marmot': { cost: 1, tags: ['Paw'], score: '3 points for each different kind of plant you have.' },
  Capercaillie: { cost: 1, tags: ['Bird'], effect: [free('Plant')], score: '1 point for each of your plants.' },
  Chamois: { cost: 1, tags: ['Hoof'], score: '3 points for each of your cards with the same leaf, this one too.' },
  'Mountain Hare': { cost: 0, tags: ['Paw'], note: 'It counts as a European Hare, but shares its place with nobody.', score: '1 point for each of your hares, this one too.' },
  Steinbock: { cost: 3, tags: ['Hoof'], effect: [TURN], score: '10 points.' },
  'Bee Swarm': { cost: 1, tags: ['Insect'], effect: [{ kind: 'clearing-to-cave', tags: ['Plant', 'Shrub', 'Tree'] }], score: '1 point for each of your plants.' },
  'Crane Fly': { cost: 1, tags: ['Insect'], effect: [free('Bat', ANY_NUMBER)], bonus: [{ kind: 'bats-to-hand' }], score: '1 point for each of your bats.' },
  'European Bison': { cost: 3, tags: ['Hoof'], effect: [TURN], score: '2 points for each of your cards with a Beech or Oak leaf, this one too.' },
  'European Polecat': { cost: 2, tags: ['Paw'], bonus: [TURN], score: '10 points if it is the only card around its tree or shrub.' },
  'European Wildcat': { cost: 1, tags: ['Paw'], effect: [{ kind: 'take-clearing-to-hand', remaining: 1 }], score: '1 point for each of your Woodland Edge cards, this one too.' },
  'Wild Boar (♀)': { cost: 2, tags: ['Hoof'], effect: [{ kind: 'empty-clearing' }], bonus: [{ kind: 'free-play', squeaker: true, remaining: 1 }], score: '10 points for each of your Squeakers.' },
};
