import { SPECIES } from './species';
import type { CardFace, CaveDef, FaceKey, ForestCardDef, ForestExpansion, TreeSymbol } from './types';

const PICTURES = '/assets/forest-shuffle/cards';

export const WINTER_IMAGES: readonly string[] = [
  `${PICTURES}/base/dk7-08-x.webp`,
  `${PICTURES}/base/dk7-56-x.webp`,
  `${PICTURES}/base/dk7-57-x.webp`,
];

export const CAVE_DEFS: readonly CaveDef[] = [
  { id: 'standard', name: 'Cave', image: `${PICTURES}/caves/dk16-03-cave.webp`, text: '1 point for each card in it.' },
  { id: 'collectors', name: 'Collectors’ Cave', image: `${PICTURES}/caves/dk2662-00-collector-s-cave.webp`, text: '2 points for each card in it.' },
  { id: 'lonely', name: 'Lonely Cave', image: `${PICTURES}/caves/dk2663-01-lonely-cave.webp`, text: '1 point for each card in it, or 5 points if it is empty at the end.' },
  { id: 'smugglers', name: 'Smugglers’ Cave', image: `${PICTURES}/caves/dk2664-02-smuggler-s-cave.webp`, text: '1 point for each card in it. Whenever you get a bonus, one of the cards you paid goes into it.' },
  { id: 'supply', name: 'Supply Cave', image: `${PICTURES}/caves/dk2665-03-supply-cave.webp`, text: '1 point for each card in it. Whenever a card goes into it, you draw one.' },
  { id: 'bat', name: 'Bat Cave', image: `${PICTURES}/caves/dk2666-04-bat-cave.webp`, text: '1 point for each card in it, and 3 points for each bat in your forest.' },
];

/** Trees and shrubs: name, leaf, how many of them there are. */
const WHOLE: readonly [id: string, name: string, leaf: TreeSymbol, count: number, picture: string][] = [
  ['alpine-18-0', 'European Larch', 'European Larch', 7, 'alpine/dk18-00-european-larch'],
  ['alpine-18-1', 'Stone Pine', 'Stone Pine', 7, 'alpine/dk18-01-stone-pine'],
  ['base-3-16', 'Sycamore', 'Sycamore', 6, 'base/dk3-16-sycamore'],
  ['base-3-31', 'Oak', 'Oak', 7, 'base/dk3-31-oak'],
  ['base-3-32', 'Douglas Fir', 'Douglas Fir', 7, 'base/dk3-32-douglas-fir'],
  ['base-3-39', 'Birch', 'Birch', 10, 'base/dk3-39-birch'],
  ['base-3-43', 'Silver Fir', 'Silver Fir', 6, 'base/dk3-43-silver-fir'],
  ['base-3-55', 'Horse Chestnut', 'Horse Chestnut', 11, 'base/dk3-55-horse-chestnut'],
  ['base-4-14', 'Beech', 'Beech', 10, 'base/dk4-14-beech'],
  ['base_linden-12-4', 'Linden', 'Linden', 9, 'base/dk12-04-linden'],
  ['woodland-19-0', 'Elderberry', 'Linden', 1, 'woodland/dk19-00-b01'],
  ['woodland-19-1', 'Elderberry', 'Sycamore', 1, 'woodland/dk19-01-b02'],
  ['woodland-19-2', 'Elderberry', 'Birch', 1, 'woodland/dk19-02-b03'],
  ['woodland-19-3', 'Elderberry', 'Oak', 1, 'woodland/dk19-03-b04'],
  ['woodland-19-4', 'Common Hazel', 'Horse Chestnut', 1, 'woodland/dk19-04-b05'],
  ['woodland-19-5', 'Common Hazel', 'Oak', 1, 'woodland/dk19-05-b06'],
  ['woodland-19-6', 'Common Hazel', 'Beech', 1, 'woodland/dk19-06-b07'],
  ['woodland-19-7', 'Common Hazel', 'Birch', 1, 'woodland/dk19-07-b08'],
  ['woodland-19-8', 'Blackthorn', 'Douglas Fir', 1, 'woodland/dk19-08-b09'],
  ['woodland-19-9', 'Blackthorn', 'Birch', 1, 'woodland/dk19-09-b10'],
  ['woodland-19-10', 'Blackthorn', 'Silver Fir', 1, 'woodland/dk19-10-b11'],
  ['woodland-19-11', 'Blackthorn', 'Sycamore', 1, 'woodland/dk19-11-b12'],
];

/** Split cards, one of each: the upper or left half with its leaf, then the lower or right half with its leaf. */
const SPLIT: readonly [id: string, sides: 'topBottom' | 'leftRight', name: string, leaf: TreeSymbol, otherName: string, otherLeaf: TreeSymbol, picture: string][] = [
  ['alpine-18-2', 'leftRight', 'Alpine Marmot', 'Beech', 'Chamois', 'Stone Pine', 'alpine/dk18-02-a15'],
  ['alpine-18-3', 'leftRight', 'Alpine Marmot', 'European Larch', 'Capercaillie', 'Douglas Fir', 'alpine/dk18-03-a16'],
  ['alpine-18-4', 'leftRight', 'Mountain Hare', 'Silver Fir', 'Alpine Marmot', 'Stone Pine', 'alpine/dk18-04-a17'],
  ['alpine-18-5', 'leftRight', 'Steinbock', 'European Larch', 'Alpine Marmot', 'Birch', 'alpine/dk18-05-a18'],
  ['alpine-18-6', 'leftRight', 'Chamois', 'European Larch', 'Capercaillie', 'Beech', 'alpine/dk18-06-a19'],
  ['alpine-18-7', 'leftRight', 'Mountain Hare', 'European Larch', 'Chamois', 'Douglas Fir', 'alpine/dk18-07-a20'],
  ['alpine-18-8', 'leftRight', "Savi's Pipistrelle", 'Silver Fir', 'Steinbock', 'Stone Pine', 'alpine/dk18-08-a21'],
  ['alpine-18-9', 'leftRight', 'Capercaillie', 'European Larch', "Savi's Pipistrelle", 'Stone Pine', 'alpine/dk18-09-a22'],
  ['alpine-18-10', 'leftRight', 'Capercaillie', 'Stone Pine', 'Steinbock', 'Douglas Fir', 'alpine/dk18-10-a23'],
  ['alpine-18-11', 'topBottom', 'Phoebus Apollo', 'Stone Pine', 'Black Trumpet', 'European Larch', 'alpine/dk18-11-a24'],
  ['alpine-18-12', 'topBottom', 'Phoebus Apollo', 'Douglas Fir', 'Edelweiss', 'Stone Pine', 'alpine/dk18-12-a25'],
  ['alpine-18-13', 'topBottom', 'Phoebus Apollo', 'European Larch', 'Blueberry', 'Birch', 'alpine/dk18-13-a26'],
  ['alpine-18-14', 'topBottom', 'Phoebus Apollo', 'Silver Fir', 'Alpine Newt', 'Stone Pine', 'alpine/dk18-14-a27'],
  ['alpine-18-15', 'topBottom', 'Golden Eagle', 'Beech', 'Black Trumpet', 'Stone Pine', 'alpine/dk18-15-a28'],
  ['alpine-18-16', 'topBottom', 'Bearded Vulture', 'Silver Fir', 'Gentian', 'European Larch', 'alpine/dk18-16-a29'],
  ['alpine-18-17', 'topBottom', 'Golden Eagle', 'European Larch', 'Alpine Newt', 'Douglas Fir', 'alpine/dk18-17-a30'],
  ['alpine-18-18', 'topBottom', 'Common Raven', 'European Larch', 'Gentian', 'Beech', 'alpine/dk18-18-a31'],
  ['alpine-18-19', 'topBottom', 'Common Raven', 'Douglas Fir', 'Blueberry', 'Stone Pine', 'alpine/dk18-19-a32'],
  ['alpine-18-20', 'topBottom', 'Bearded Vulture', 'European Larch', 'Alpine Newt', 'Silver Fir', 'alpine/dk18-20-a33'],
  ['alpine-18-21', 'topBottom', 'Bearded Vulture', 'Stone Pine', 'Edelweiss', 'European Larch', 'alpine/dk18-21-a34'],
  ['alpine-18-22', 'topBottom', 'Golden Eagle', 'Silver Fir', 'Gentian', 'Stone Pine', 'alpine/dk18-22-a35'],
  ['alpine-18-23', 'leftRight', "Savi's Pipistrelle", 'European Larch', 'Mountain Hare', 'Stone Pine', 'alpine/dk18-23-a36'],
  ['base-2-0', 'topBottom', 'Great Spotted Woodpecker', 'Linden', 'Common Toad', 'Oak', 'base/dk2-00-125'],
  ['base-2-1', 'topBottom', 'Silver-Washed Fritillary', 'Oak', 'Fire Salamander', 'Horse Chestnut', 'base/dk2-01-118'],
  ['base-2-2', 'topBottom', 'Large Tortoiseshell', 'Beech', 'Mole', 'Sycamore', 'base/dk2-02-141'],
  ['base-2-3', 'topBottom', 'Eurasian Jay', 'Horse Chestnut', 'Tree Ferns', 'Silver Fir', 'base/dk2-03-152'],
  ['base-2-4', 'topBottom', 'Tawny Owl', 'Beech', 'Stag Beetle', 'Sycamore', 'base/dk2-04-117'],
  ['base-2-5', 'topBottom', 'Camberwell Beauty', 'Horse Chestnut', 'Chanterelle', 'Birch', 'base/dk2-05-158'],
  ['base-2-6', 'topBottom', 'Goshawk', 'Oak', 'Common Toad', 'Sycamore', 'base/dk2-06-151'],
  ['base-2-7', 'topBottom', 'Eurasian Jay', 'Sycamore', 'Fly Agaric', 'Silver Fir', 'base/dk2-07-144'],
  ['base-2-8', 'topBottom', 'Purple Emperor', 'Linden', 'Fly Agaric', 'Oak', 'base/dk2-08-157'],
  ['base-2-9', 'topBottom', 'Bullfinch', 'Douglas Fir', 'Parasol Mushroom', 'Horse Chestnut', 'base/dk2-09-150'],
  ['base-2-10', 'topBottom', 'Tawny Owl', 'Birch', 'Penny Bun', 'Douglas Fir', 'base/dk2-10-145'],
  ['base-2-11', 'topBottom', 'Silver-Washed Fritillary', 'Beech', 'Moss', 'Linden', 'base/dk2-11-138'],
  ['base-2-12', 'topBottom', 'Large Tortoiseshell', 'Silver Fir', 'Blackberries', 'Birch', 'base/dk2-12-131'],
  ['base-2-13', 'topBottom', 'Goshawk', 'Silver Fir', 'Wood Ant', 'Beech', 'base/dk2-13-124'],
  ['base-2-14', 'topBottom', 'Eurasian Jay', 'Birch', 'Fireflies', 'Douglas Fir', 'base/dk2-14-137'],
  ['base-2-15', 'topBottom', 'Camberwell Beauty', 'Sycamore', 'Fireflies', 'Linden', 'base/dk2-15-130'],
  ['base-2-16', 'topBottom', 'Chaffinch', 'Sycamore', 'Stag Beetle', 'Birch', 'base/dk2-16-123'],
  ['base-2-17', 'topBottom', 'Chaffinch', 'Birch', 'Wood Ant', 'Beech', 'base/dk2-17-116'],
  ['base-2-18', 'topBottom', 'Purple Emperor', 'Horse Chestnut', 'Moss', 'Douglas Fir', 'base/dk2-18-129'],
  ['base-2-19', 'topBottom', 'Bullfinch', 'Douglas Fir', 'Tree Frog', 'Linden', 'base/dk2-19-122'],
  ['base-2-20', 'topBottom', 'Great Spotted Woodpecker', 'Douglas Fir', 'Wild Strawberries', 'Sycamore', 'base/dk2-20-143'],
  ['base-2-21', 'topBottom', 'Chaffinch', 'Beech', 'Common Toad', 'Silver Fir', 'base/dk2-21-136'],
  ['base-2-22', 'topBottom', 'Camberwell Beauty', 'Birch', 'Tree Frog', 'Oak', 'base/dk2-22-149'],
  ['base-2-23', 'topBottom', 'Goshawk', 'Silver Fir', 'Hedgehog', 'Horse Chestnut', 'base/dk2-23-142'],
  ['base-2-24', 'topBottom', 'Red Squirrel', 'Horse Chestnut', 'Fireflies', 'Sycamore', 'base/dk2-24-135'],
  ['base-2-25', 'topBottom', 'Silver-Washed Fritillary', 'Oak', 'Blackberries', 'Silver Fir', 'base/dk2-25-128'],
  ['base-2-26', 'topBottom', 'Large Tortoiseshell', 'Sycamore', 'Mole', 'Oak', 'base/dk2-26-141'],
  ['base-2-27', 'topBottom', 'Red Squirrel', 'Douglas Fir', 'Common Toad', 'Horse Chestnut', 'base/dk2-27-134'],
  ['base-2-28', 'topBottom', 'Tawny Owl', 'Beech', 'Wild Strawberries', 'Sycamore', 'base/dk2-28-127'],
  ['base-2-29', 'topBottom', 'Camberwell Beauty', 'Sycamore', 'Pond Turtle', 'Birch', 'base/dk2-29-120'],
  ['base-2-30', 'topBottom', 'Great Spotted Woodpecker', 'Linden', 'Wood Ant', 'Birch', 'base/dk2-30-115'],
  ['base-2-31', 'topBottom', 'Silver-Washed Fritillary', 'Oak', 'Blackberries', 'Beech', 'base/dk2-31-156'],
  ['base-2-32', 'topBottom', 'Large Tortoiseshell', 'Silver Fir', 'Fire Salamander', 'Douglas Fir', 'base/dk2-32-121'],
  ['base-2-33', 'topBottom', 'Goshawk', 'Douglas Fir', 'Moss', 'Linden', 'base/dk2-33-114'],
  ['base-2-34', 'topBottom', 'Red Squirrel', 'Oak', 'Wild Strawberries', 'Birch', 'base/dk2-34-155'],
  ['base-2-35', 'topBottom', 'Peacock Butterfly', 'Linden', 'Common Toad', 'Beech', 'base/dk2-35-148'],
  ['base-2661-0', 'leftRight', 'European Hare', 'Linden', 'European Badger', 'Douglas Fir', 'base/dk2661-00-070'],
  ['base-2661-1', 'leftRight', 'Brown Long-Eared Bat', 'Sycamore', 'European Badger', 'Douglas Fir', 'base/dk2661-01-077'],
  ['base-2661-3', 'leftRight', 'Violet Carpenter Bee', 'Douglas Fir', 'Lynx', 'Beech', 'base/dk2661-03-091'],
  ['base-2661-5', 'leftRight', 'European Badger', 'Horse Chestnut', 'Gnat', 'Oak', 'base/dk2661-05-085'],
  ['base-2661-6', 'leftRight', 'European Fat Dormouse', 'Beech', 'Barbastelle Bat', 'Oak', 'base/dk2661-06-092'],
  ['base-2661-7', 'leftRight', 'Roe Deer', 'Linden', 'Squeaker', 'Sycamore', 'base/dk2661-07-099'],
  ['base-2661-8', 'leftRight', 'Red Fox', 'Linden', 'Violet Carpenter Bee', 'Douglas Fir', 'base/dk2661-08-086'],
  ['base-2661-9', 'leftRight', 'Greater Horseshoe Bat', 'Beech', 'European Fat Dormouse', 'Douglas Fir', 'base/dk2661-09-093'],
  ['base-2661-11', 'leftRight', 'Squeaker', 'Horse Chestnut', 'Red Deer', 'Oak', 'base/dk2661-11-105'],
  ['base-2661-12', 'leftRight', 'Violet Carpenter Bee', 'Silver Fir', 'European Hare', 'Sycamore', 'base/dk2661-12-112'],
  ['base-2661-13', 'leftRight', 'European Hare', 'Oak', 'Greater Horseshoe Bat', 'Linden', 'base/dk2661-13-071'],
  ['base-2661-14', 'leftRight', 'Red Fox', 'Beech', 'Squeaker', 'Oak', 'base/dk2661-14-106'],
  ['base-2661-15', 'leftRight', 'European Badger', 'Horse Chestnut', 'Fallow Deer', 'Birch', 'base/dk2661-15-113'],
  ['base-2661-16', 'leftRight', 'European Hare', 'Silver Fir', 'Red Fox', 'Oak', 'base/dk2661-16-072'],
  ['base-2661-17', 'leftRight', 'Brown Bear', 'Linden', 'Raccoon', 'Silver Fir', 'base/dk2661-17-079'],
  ['base-2661-18', 'leftRight', 'Raccoon', 'Douglas Fir', 'European Hare', 'Sycamore', 'base/dk2661-18-073'],
  ['base-2661-19', 'leftRight', 'Beech Marten', 'Sycamore', 'Brown Bear', 'Horse Chestnut', 'base/dk2661-19-080'],
  ['base-2661-21', 'leftRight', 'Lynx', 'Douglas Fir', 'Raccoon', 'Birch', 'base/dk2661-21-107'],
  ['base-2661-22', 'leftRight', 'Roe Deer', 'Silver Fir', 'Lynx', 'Linden', 'base/dk2661-22-101'],
  ['base-2661-23', 'leftRight', 'Squeaker', 'Oak', 'Lynx', 'Silver Fir', 'base/dk2661-23-108'],
  ['base-2661-25', 'leftRight', 'Red Deer', 'Linden', 'Brown Bear', 'Beech', 'base/dk2661-25-081'],
  ['base-2661-26', 'leftRight', 'Brown Long-Eared Bat', 'Sycamore', 'European Hare', 'Linden', 'base/dk2661-26-075'],
  ['base-2661-27', 'leftRight', 'Barbastelle Bat', 'Silver Fir', 'Beech Marten', 'Horse Chestnut', 'base/dk2661-27-082'],
  ['base-2661-28', 'leftRight', 'Fallow Deer', 'Linden', 'Roe Deer', 'Birch', 'base/dk2661-28-089'],
  ['base-2661-29', 'leftRight', "Bechstein's Bat", 'Beech', 'European Fat Dormouse', 'Oak', 'base/dk2661-29-096'],
  ['base-2661-33', 'leftRight', 'European Fat Dormouse', 'Silver Fir', 'Brown Long-Eared Bat', 'Beech', 'base/dk2661-33-095'],
  ['base-2661-34', 'leftRight', 'Beech Marten', 'Beech', "Bechstein's Bat", 'Birch', 'base/dk2661-34-102'],
  ['base-2661-35', 'leftRight', 'European Hare', 'Birch', 'Beech Marten', 'Horse Chestnut', 'base/dk2661-35-109'],
  ['base-2661-36', 'leftRight', 'European Hare', 'Beech', 'Red Deer', 'Horse Chestnut', 'base/dk2661-36-103'],
  ['base-2661-37', 'leftRight', 'Lynx', 'Horse Chestnut', 'Red Fox', 'Douglas Fir', 'base/dk2661-37-110'],
  ['base-2661-38', 'leftRight', 'Raccoon', 'Silver Fir', 'Roe Deer', 'Beech', 'base/dk2661-38-076'],
  ['base-2661-39', 'leftRight', 'Lynx', 'Douglas Fir', 'European Hare', 'Birch', 'base/dk2661-39-083'],
  ['base-2661-40', 'leftRight', 'Red Deer', 'Silver Fir', 'Fallow Deer', 'Sycamore', 'base/dk2661-40-090'],
  ['base-2661-41', 'leftRight', 'Gnat', 'Birch', 'Violet Carpenter Bee', 'Douglas Fir', 'base/dk2661-41-097'],
  ['base-2661-43', 'leftRight', 'European Hare', 'Birch', 'Red Deer', 'Horse Chestnut', 'base/dk2661-43-103'],
  ['base-2661-44', 'topBottom', 'Peacock Butterfly', 'Silver Fir', 'Hedgehog', 'Oak', 'base/dk2661-44-133'],
  ['base-2661-45', 'topBottom', 'Eurasian Jay', 'Birch', 'Tree Ferns', 'Horse Chestnut', 'base/dk2661-45-126'],
  ['base-2661-46', 'topBottom', 'Purple Emperor', 'Horse Chestnut', 'Pond Turtle', 'Sycamore', 'base/dk2661-46-119'],
  ['base-2661-47', 'topBottom', 'Chaffinch', 'Sycamore', 'Parasol Mushroom', 'Silver Fir', 'base/dk2661-47-160'],
  ['base-2661-50', 'topBottom', 'Great Spotted Woodpecker', 'Linden', 'Penny Bun', 'Douglas Fir', 'base/dk2661-50-161'],
  ['base-2661-51', 'topBottom', 'Bullfinch', 'Silver Fir', 'Tree Ferns', 'Linden', 'base/dk2661-51-154'],
  ['base-2661-52', 'topBottom', 'Purple Emperor', 'Birch', 'Tree Frog', 'Oak', 'base/dk2661-52-147'],
  ['base-2661-53', 'topBottom', 'Peacock Butterfly', 'Horse Chestnut', 'Fireflies', 'Beech', 'base/dk2661-53-140'],
  ['base-2661-54', 'topBottom', 'Tawny Owl', 'Sycamore', 'Common Toad', 'Douglas Fir', 'base/dk2661-54-153'],
  ['base-2661-55', 'topBottom', 'Red Squirrel', 'Beech', 'Fire Salamander', 'Linden', 'base/dk2661-55-146'],
  ['base-2661-56', 'topBottom', 'Peacock Butterfly', 'Oak', 'Chanterelle', 'Silver Fir', 'base/dk2661-56-139'],
  ['base-2661-57', 'topBottom', 'Bullfinch', 'Douglas Fir', 'Hedgehog', 'Beech', 'base/dk2661-57-132'],
  ['base_boar-20-2', 'leftRight', 'Wild Boar', 'Birch', 'Beech Marten', 'Oak', 'base/dk20-02-084'],
  ['base_boar-20-4', 'leftRight', 'Barbastelle Bat', 'Horse Chestnut', 'Wild Boar', 'Oak', 'base/dk20-04-078'],
  ['base_boar-20-24', 'leftRight', 'Wild Boar', 'Sycamore', 'European Hare', 'Silver Fir', 'base/dk20-24-074'],
  ['base_boar-20-30', 'leftRight', 'Wild Boar', 'Sycamore', 'Roe Deer', 'Horse Chestnut', 'base/dk20-30-087'],
  ['base_boar-20-32', 'leftRight', 'Fallow Deer', 'Linden', 'Wild Boar', 'Douglas Fir', 'base/dk20-32-088'],
  ['base_wolf-20-10', 'leftRight', 'Wolf', 'Douglas Fir', 'Gnat', 'Horse Chestnut', 'base/dk20-10-098'],
  ['base_wolf-20-20', 'leftRight', "Bechstein's Bat", 'Oak', 'Wolf', 'Silver Fir', 'base/dk20-20-100'],
  ['base_wolf-20-31', 'leftRight', 'Red Fox', 'Linden', 'Wolf', 'Silver Fir', 'base/dk20-31-094'],
  ['base_wolf-20-42', 'leftRight', 'Wolf', 'Sycamore', 'Greater Horseshoe Bat', 'Linden', 'base/dk20-42-104'],
  ['woodland-19-12', 'topBottom', 'Map Butterfly', 'Linden', 'Digitalis', 'Douglas Fir', 'woodland/dk19-12-b13'],
  ['woodland-19-13', 'topBottom', 'Map Butterfly', 'Sycamore', 'Stinging Nettle', 'Birch', 'woodland/dk19-13-b14'],
  ['woodland-19-14', 'topBottom', 'Map Butterfly', 'Oak', 'Great Green Bush-Cricket', 'Silver Fir', 'woodland/dk19-14-b15'],
  ['woodland-19-15', 'topBottom', 'Map Butterfly', 'Silver Fir', 'Water Vole', 'Sycamore', 'woodland/dk19-15-b16'],
  ['woodland-19-16', 'topBottom', 'Eurasian Magpie', 'Beech', 'Digitalis', 'Birch', 'woodland/dk19-16-b17'],
  ['woodland-19-17', 'topBottom', 'Eurasian Magpie', 'Silver Fir', 'Stinging Nettle', 'Horse Chestnut', 'woodland/dk19-17-b18'],
  ['woodland-19-18', 'topBottom', 'Eurasian Magpie', 'Birch', 'Great Green Bush-Cricket', 'Beech', 'woodland/dk19-18-b19'],
  ['woodland-19-19', 'topBottom', 'Nightingale', 'Beech', 'Digitalis', 'Sycamore', 'woodland/dk19-19-b20'],
  ['woodland-19-20', 'topBottom', 'Nightingale', 'Oak', 'Stinging Nettle', 'Sycamore', 'woodland/dk19-20-b21'],
  ['woodland-19-21', 'topBottom', 'Nightingale', 'Horse Chestnut', 'Water Vole', 'Beech', 'woodland/dk19-21-b22'],
  ['woodland-19-22', 'topBottom', 'Barn Owl', 'Birch', 'Digitalis', 'Oak', 'woodland/dk19-22-b23'],
  ['woodland-19-23', 'topBottom', 'Barn Owl', 'Sycamore', 'Great Green Bush-Cricket', 'Oak', 'woodland/dk19-23-b24'],
  ['woodland-19-24', 'leftRight', 'Wild Boar (♀)', 'Birch', 'Bee Swarm', 'Sycamore', 'woodland/dk19-24-b25'],
  ['woodland-19-25', 'leftRight', 'European Bison', 'Oak', 'Wild Boar (♀)', 'Sycamore', 'woodland/dk19-25-b26'],
  ['woodland-19-26', 'leftRight', 'Wild Boar (♀)', 'Silver Fir', 'European Wildcat', 'Horse Chestnut', 'woodland/dk19-26-b27'],
  ['woodland-19-27', 'leftRight', 'Common Pipistrelle', 'Linden', 'Squeaker', 'Silver Fir', 'woodland/dk19-27-b28'],
  ['woodland-19-28', 'leftRight', 'Squeaker', 'Horse Chestnut', 'Crane Fly', 'Beech', 'woodland/dk19-28-b29'],
  ['woodland-19-29', 'leftRight', 'European Polecat', 'Silver Fir', 'Squeaker', 'Douglas Fir', 'woodland/dk19-29-b30'],
  ['woodland-19-30', 'leftRight', 'Bee Swarm', 'Beech', 'Common Pipistrelle', 'Sycamore', 'woodland/dk19-30-b31'],
  ['woodland-19-31', 'leftRight', 'European Wildcat', 'Oak', 'Bee Swarm', 'Birch', 'woodland/dk19-31-b32'],
  ['woodland-19-32', 'leftRight', 'Common Pipistrelle', 'Birch', 'European Bison', 'Beech', 'woodland/dk19-32-b33'],
  ['woodland-19-33', 'leftRight', 'European Bison', 'Beech', 'European Polecat', 'Sycamore', 'woodland/dk19-33-b34'],
  ['woodland-19-34', 'leftRight', 'Crane Fly', 'Birch', 'European Polecat', 'Oak', 'woodland/dk19-34-b35'],
  ['woodland-19-35', 'leftRight', 'European Wildcat', 'Sycamore', 'Crane Fly', 'Oak', 'woodland/dk19-35-b36'],
];

const expansionOf = (id: string): ForestExpansion => (id.startsWith('alpine') ? 'alpine' : id.startsWith('woodland') ? 'woodland' : 'base');

function face(id: string, name: string, symbol: TreeSymbol): CardFace {
  const species = SPECIES[name];
  const expansion = expansionOf(id);
  return { ...species, name, symbol, tags: expansion === 'base' ? species.tags : [expansion === 'alpine' ? 'Alps' : 'Woodland', ...species.tags] };
}

export const FOREST_CARDS: readonly ForestCardDef[] = [
  ...WHOLE.map(([id, name, leaf, count, picture]): ForestCardDef => ({
    id, expansion: expansionOf(id), kind: SPECIES[name].tags.includes('Shrub') ? 'shrub' : 'tree', count,
    image: `${PICTURES}/${picture}.webp`, faces: { whole: face(id, name, leaf) },
  })),
  ...SPLIT.map(([id, kind, name, leaf, otherName, otherLeaf, picture]): ForestCardDef => ({
    id, expansion: expansionOf(id), kind, count: 1, image: `${PICTURES}/${picture}.webp`,
    faces: kind === 'topBottom'
      ? { top: face(id, name, leaf), bottom: face(id, otherName, otherLeaf) }
      : { left: face(id, name, leaf), right: face(id, otherName, otherLeaf) },
  })),
];

const BY_ID = new Map(FOREST_CARDS.map((card) => [card.id, card]));

export function cardOf(id: string): ForestCardDef {
  const card = BY_ID.get(id);
  if (!card) throw new Error('There is no such card.');
  return card;
}

/** Null for a sapling, and for a half the card does not have. */
export const faceOf = (id: string, key: FaceKey): CardFace | null => BY_ID.get(id)?.faces[key] ?? null;

export const facesOf = (id: string): [FaceKey, CardFace][] => Object.entries(cardOf(id).faces) as [FaceKey, CardFace][];
