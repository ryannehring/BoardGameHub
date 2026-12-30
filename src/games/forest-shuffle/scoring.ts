import { faceOf } from './data';
import type { CardFace, CardSlot, DwellerTag, FaceKey, ForestPlayer, ForestShuffleState, PlantedTree, TreeSymbol } from './types';

export const SIDES: readonly CardSlot[] = ['top', 'bottom', 'left', 'right'];

const BUTTERFLY_SET = [0, 0, 3, 6, 12, 20, 35, 55, 80];
const CHESTNUTS = [0, 1, 4, 9, 16, 25, 36, 49];
const FIREFLIES = [0, 0, 10, 15, 20];
const SALAMANDERS = [0, 5, 15, 25];
const DIGITALIS = [0, 1, 3, 6, 10, 15];
const at = (table: readonly number[], n: number) => table[Math.min(n, table.length - 1)];

/** Kinds of points that people remember when the game is over. */
export type ScoreKind = 'trees' | 'birds' | 'butterflies' | 'roots' | 'small' | 'cave' | 'hoofed' | 'pawed';

export interface ForestScore {
  playerId: string;
  total: number;
  kinds: Record<ScoreKind, number>;
  /** Points of a single tree or card, by its uid. Cards that only count together are not in it. */
  cards: Record<string, number>;
  /** Cards that only count together, by name, and 'Butterfly' for all butterflies. */
  sets: Record<string, number>;
}

export interface Dweller {
  uid: string;
  face: CardFace;
  side: CardSlot;
  tree: PlantedTree;
}

export const isSapling = (tree: PlantedTree): boolean => tree.defId === 'sapling';
export const isShrub = (tree: PlantedTree): boolean => Boolean(faceOf(tree.defId, 'whole')?.tags.includes('Shrub'));
export const treeName = (tree: PlantedTree): string => faceOf(tree.defId, 'whole')?.name ?? 'sapling';

export const dwellersOf = (forest: readonly PlantedTree[]): Dweller[] =>
  forest.flatMap((tree) => SIDES.flatMap((side) => tree[side].flatMap((card) => {
    const face = faceOf(card.defId, side);
    return face ? [{ uid: card.uid, face, side, tree }] : [];
  })));

class Tally<K> extends Map<K, number> {
  add(key: K): void { this.set(key, this.of(key) + 1); }
  of(key: K): number { return this.get(key) ?? 0; }
}

/** Everything in a forest that the points and effects ask for, counted once. */
export function census(player: ForestPlayer) {
  const tags = new Tally<DwellerTag>();
  const names = new Tally<string>();
  const leaves = new Tally<TreeSymbol>();
  const species = new Tally<string>();
  const kinds = new Map<DwellerTag, Set<string>>();
  const dwellers = dwellersOf(player.forest);
  const count = (face: CardFace) => {
    names.add(face.name);
    leaves.add(face.symbol);
    for (const tag of face.tags) {
      tags.add(tag);
      if (!kinds.has(tag)) kinds.set(tag, new Set());
      kinds.get(tag)!.add(face.name);
    }
  };
  let trees = 0;
  let bees = 0;
  let fullTrees = 0;
  let underTrees = 0;
  for (const tree of player.forest) {
    const face = faceOf(tree.defId, 'whole');
    if (face) count(face);
    if (isShrub(tree)) continue;
    trees += 1;
    underTrees += tree.bottom.length;
    if (SIDES.every((side) => tree[side].length > 0)) fullTrees += 1;
    species.add(treeName(tree));
  }
  const treeKinds = species.size - Number(species.has('sapling'));
  for (const { face, tree } of dwellers) {
    count(face);
    if (face.name !== 'Violet Carpenter Bee' || isShrub(tree)) continue;
    bees += 1;
    species.add(treeName(tree));
  }
  return {
    dwellers, trees, treeKinds, fullTrees, underTrees,
    /** For cards that compare how many trees there are: the bees help. */
    treesWithBees: trees + bees,
    /** Trees of one kind, with the bees on them. */
    species: (name: TreeSymbol) => species.of(name),
    tag: (tag: DwellerTag) => tags.of(tag),
    named: (name: string) => names.of(name),
    leaf: (symbol: TreeSymbol) => leaves.of(symbol),
    kinds: (tag: DwellerTag) => kinds.get(tag)?.size ?? 0,
    hares: names.of('European Hare') + names.of('Mountain Hare'),
  };
}
type Census = ReturnType<typeof census>;

function kindOf({ face, side }: Dweller): ScoreKind {
  if (face.tags.includes('Butterfly')) return 'butterflies';
  if (side === 'bottom') return 'roots';
  if (face.tags.includes('Bird')) return 'birds';
  if (face.tags.includes('Hoof')) return 'hoofed';
  return face.tags.includes('Paw') ? 'pawed' : 'small';
}

function treePoints(tree: PlantedTree, own: Census, mostLindens: number): number {
  switch (treeName(tree)) {
    case 'Beech': return own.species('Beech') >= 4 ? 5 : 0;
    case 'Birch': return 1;
    case 'Douglas Fir': return 5;
    case 'European Larch': return 3;
    case 'Linden': return own.species('Linden') >= mostLindens ? 3 : 1;
    case 'Oak': return own.treeKinds >= 8 ? 10 : 0;
    case 'Silver Fir': return 2 * SIDES.reduce((n, side) => n + tree[side].length, 0);
    case 'Sycamore': return own.trees;
    case 'Stone Pine': return own.tag('Alps');
    default: return 0;
  }
}

function dwellerPoints({ face, side, tree }: Dweller, own: Census, player: ForestPlayer, mostTrees: number): number {
  if (face.tags.includes('Bat')) return own.kinds('Bat') >= 3 ? 5 : 0;
  switch (face.name) {
    case 'Alpine Marmot': return 3 * own.kinds('Plant');
    case 'Alpine Newt': return 2 * own.tag('Insect');
    case 'Barn Owl': return 3 * own.tag('Bat');
    case 'Bearded Vulture': return player.caveCards.length;
    case 'Bee Swarm': return own.tag('Plant');
    case 'Beech Marten': return 5 * own.fullTrees;
    case 'Blackberries': return 2 * own.tag('Plant');
    case 'Blueberry': return 2 * own.kinds('Bird');
    case 'Bullfinch': return 2 * own.tag('Insect');
    case 'Capercaillie': return own.tag('Plant');
    case 'Chaffinch': return treeName(tree) === 'Beech' ? 5 : 0;
    case 'Chamois':
    case 'Roe Deer': return 3 * own.leaf(face.symbol);
    case 'Common Raven': return 5;
    case 'Common Toad': return tree.bottom.length === 2 ? 5 : 0;
    case 'Crane Fly': return own.tag('Bat');
    case 'Digitalis': return at(DIGITALIS, own.kinds('Plant'));
    case 'Edelweiss': return 3;
    case 'Eurasian Jay': return 3;
    case 'Eurasian Magpie': return 3;
    case 'European Badger': return 2;
    case 'European Bison': return 2 * (own.leaf('Beech') + own.leaf('Oak'));
    case 'European Fat Dormouse': return !isShrub(tree) && tree[side === 'left' ? 'right' : 'left'].some((c) => faceOf(c.defId, side === 'left' ? 'right' : 'left')?.tags.includes('Bat')) ? 15 : 0;
    case 'European Hare':
    case 'Mountain Hare': return own.hares;
    case 'European Polecat': return SIDES.reduce((n, s) => n + tree[s].length, 0) === 1 ? 10 : 0;
    case 'European Wildcat': return own.tag('Woodland');
    case 'Fallow Deer': return 3 * own.tag('Hoof');
    case 'Gentian': return 3 * own.tag('Butterfly');
    case 'Gnat': return own.tag('Bat');
    case 'Golden Eagle': return own.tag('Paw') + own.tag('Amphibian');
    case 'Goshawk': return 3 * own.tag('Bird');
    case 'Great Green Bush-Cricket': return own.tag('Insect');
    case 'Great Spotted Woodpecker': return own.treesWithBees >= mostTrees ? 10 : 0;
    case 'Hedgehog': return 2 * own.tag('Butterfly');
    case 'Lynx': return own.named('Roe Deer') > 0 ? 10 : 0;
    case 'Moss': return own.treesWithBees >= 10 ? 10 : 0;
    case 'Nightingale': return isShrub(tree) ? 5 : 0;
    case 'Pond Turtle': return 5;
    case 'Red Deer': return own.trees + own.tag('Plant');
    case 'Red Fox': return 2 * own.hares;
    case 'Red Squirrel': return treeName(tree) === 'Oak' ? 5 : 0;
    case 'Squeaker': return 1;
    case 'Stag Beetle': return own.tag('Paw');
    case 'Steinbock': return 10;
    case 'Stinging Nettle': return 2 * own.tag('Butterfly');
    case 'Tawny Owl': return 5;
    case 'Tree Ferns': return 6 * own.tag('Amphibian');
    case 'Tree Frog': return 5 * own.named('Gnat');
    case 'Wild Boar': return own.named('Squeaker') > 0 ? 10 : 0;
    case 'Wild Boar (♀)': return 10 * own.named('Squeaker');
    case 'Wild Strawberries': return own.treeKinds >= 8 ? 10 : 0;
    case 'Wolf': return 5 * own.tag('Deer');
    case 'Wood Ant': return 2 * own.underTrees;
    default: return 0;
  }
}

const TOGETHER: Readonly<Record<string, { table: readonly number[]; kind: ScoreKind }>> = {
  'Horse Chestnut': { table: CHESTNUTS, kind: 'trees' },
  Fireflies: { table: FIREFLIES, kind: 'roots' },
  'Fire Salamander': { table: SALAMANDERS, kind: 'roots' },
};

/** Every butterfly belongs to one set of different ones. */
function butterflyPoints(own: Census): number {
  const kinds = new Map<string, number>();
  for (const { face } of own.dwellers) if (face.tags.includes('Butterfly')) kinds.set(face.name, (kinds.get(face.name) ?? 0) + 1);
  let points = 0;
  for (let set = 1; ; set += 1) {
    const size = [...kinds.values()].filter((n) => n >= set).length;
    if (size === 0) return points;
    points += at(BUTTERFLY_SET, size);
  }
}

function cavePoints(player: ForestPlayer, own: Census): number {
  const n = player.caveCards.length;
  if (player.caveId === 'collectors') return 2 * n;
  if (player.caveId === 'lonely') return n === 0 ? 5 : n;
  return player.caveId === 'bat' ? n + 3 * own.tag('Bat') : n;
}

/** What the others have, for the cards that compare. */
export interface Rivals { trees: number; lindens: number }

export function rivalsOf(state: Pick<ForestShuffleState, 'players'>, playerId: string): Rivals {
  const others = state.players.filter((p) => p.id !== playerId).map(census);
  return { trees: Math.max(0, ...others.map((o) => o.treesWithBees)), lindens: Math.max(0, ...others.map((o) => o.species('Linden'))) };
}

export function scorePlayer(player: ForestPlayer, rivals: Rivals): ForestScore {
  const own = census(player);
  const kinds: Record<ScoreKind, number> = { trees: 0, birds: 0, butterflies: butterflyPoints(own), roots: 0, small: 0, cave: cavePoints(player, own), hoofed: 0, pawed: 0 };
  const cards: Record<string, number> = {};
  const sets: Record<string, number> = { Butterfly: kinds.butterflies };
  for (const [name, { table, kind }] of Object.entries(TOGETHER)) {
    sets[name] = at(table, name === 'Horse Chestnut' ? own.species(name) : own.named(name));
    kinds[kind] += sets[name];
  }
  for (const tree of player.forest) {
    if (treeName(tree) in TOGETHER) continue;
    kinds.trees += cards[tree.uid] = treePoints(tree, own, Math.max(rivals.lindens, own.species('Linden')));
  }
  for (const dweller of own.dwellers) {
    if (dweller.face.name in TOGETHER || dweller.face.tags.includes('Butterfly')) continue;
    kinds[kindOf(dweller)] += cards[dweller.uid] = dwellerPoints(dweller, own, player, Math.max(rivals.trees, own.treesWithBees));
  }
  return { playerId: player.id, total: Object.values(kinds).reduce((a, b) => a + b, 0), kinds, cards, sets };
}

/** The same player with one more card in the forest, to see what it would bring. */
export const withCard = (player: ForestPlayer, card: string, key: FaceKey, tree?: PlantedTree): ForestPlayer => ({
  ...player,
  forest: key === 'whole' || !tree
    ? [...player.forest, { uid: 't0', defId: card, top: [], bottom: [], left: [], right: [] }]
    : player.forest.map((t) => (t === tree ? { ...t, [key]: [...t[key], { uid: 'a0', defId: card }] } : t)),
});

/** How many points this card would bring right now, at this tree. */
export function gainOf(state: Pick<ForestShuffleState, 'players'>, player: ForestPlayer, card: string, key: FaceKey, tree?: PlantedTree): number {
  const rivals = rivalsOf(state, player.id);
  return scorePlayer(withCard(player, card, key, tree), rivals).total - scorePlayer(player, rivals).total;
}

export const scoreForest = (state: Pick<ForestShuffleState, 'players'>): ForestScore[] =>
  state.players.map((player) => scorePlayer(player, rivalsOf(state, player.id)));
