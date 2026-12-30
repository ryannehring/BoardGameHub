import { describe, expect, it } from 'vitest';
import { chooseForestAction, playComputer } from './ai';
import { CAVE_DEFS, FOREST_CARDS, facesOf } from './data';
import { NO_EXPANSIONS, activePlayer, applyForestAction, blockedBy, choiceNow, createForestShuffleGame, earnsBonus, fitsStep } from './engine';
import { scoreForest } from './scoring';
import { SPECIES } from './species';
import type { CardSlot, FaceKey, ForestAction, ForestSeatConfig, ForestShuffleState, PlantedTree } from './types';

const seats = (n: number, isAi = false): ForestSeatConfig[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: ['Ann', 'Bo', 'Cleo', 'Dan', 'Eve'][i], color: '#fff', isAi, aiDifficulty: i % 2 ? 'casual' : 'sharp' }));

/** A card with this name on it, and the side it is on. */
function find(name: string, side?: FaceKey): { id: string; key: FaceKey } {
  for (const card of FOREST_CARDS) for (const [key, face] of facesOf(card.id)) if (face.name === name && (!side || key === side)) return { id: card.id, key };
  throw new Error(`No ${name}`);
}
const id = (name: string) => find(name).id;

let made = 0;
/** A tree with these cards around it. They count as played long ago. */
function tree(name: string, around: Partial<Record<CardSlot, string[]>> = {}): PlantedTree {
  const put = (side: CardSlot) => (around[side] ?? []).map((n) => ({ uid: `a${++made / 10000}`, defId: find(n, side).id }));
  return { uid: `t${++made / 10000}`, defId: name === 'sapling' ? name : id(name), top: put('top'), bottom: put('bottom'), left: put('left'), right: put('right') };
}

const PLAIN = 'Horse Chestnut';
function table(setup: { hand?: string[]; forest?: PlantedTree[]; clearing?: string[]; deck?: string[]; cave?: string } = {}): ForestShuffleState {
  const s = createForestShuffleGame(seats(2), 7);
  s.players[0].hand = (setup.hand ?? []).map(id);
  s.players[0].forest = setup.forest ?? [];
  s.players[0].caveId = setup.cave ?? 'standard';
  s.clearing = (setup.clearing ?? []).map(id);
  s.deck = (setup.deck ?? Array(30).fill(PLAIN)).map((c) => (c.startsWith('WINTER') ? c : id(c)));
  return s;
}
const run = (s: ForestShuffleState, ...actions: ForestAction[]) => actions.reduce(applyForestAction, s);
/** Plays a card on the first tree, or as a tree, and pays with what comes after it in the hand. */
function play(s: ForestShuffleState, name: string, more: { bonus?: boolean; tree?: number; pay?: string[] } = {}): ForestShuffleState {
  const { id: card, key } = find(name);
  const face = facesOf(card).find(([k]) => k === key)![1];
  const state = structuredClone(s);
  const pay = more.pay?.map(id) ?? Array<string>(face.cost).fill(more.bonus ? find(face.symbol).id : id(face.symbol === PLAIN ? 'Birch' : PLAIN));
  state.players[0].hand.push(card, ...pay);
  return applyForestAction(state, { type: 'play', card, face: key, tree: key === 'whole' ? undefined : state.players[0].forest[more.tree ?? 0].uid, pay });
}
const free = (s: ForestShuffleState, name: string, at = 0): ForestShuffleState => {
  const { id: card, key } = find(name);
  return applyForestAction(s, { type: 'free-play', card, face: key, tree: key === 'whole' ? undefined : s.players[0].forest[at].uid });
};
const names = (cards: readonly string[]) => cards.map((c) => facesOf(c).map(([, f]) => f.name).join(' / '));
const points = (forest: PlantedTree[], other: PlantedTree[] = [], caveCards = 0) => {
  const s = table({ forest });
  s.players[1].forest = other;
  s.players[0].caveCards = Array(caveCards).fill(id(PLAIN));
  return scoreForest(s)[0].total;
};

describe('Forest Shuffle cards', () => {
  it('has the printed number of cards, and knows every species on them', () => {
    const sum = (exp: string) => FOREST_CARDS.filter((c) => c.expansion === exp).reduce((n, c) => n + c.count, 0);
    expect([sum('base'), sum('alpine'), sum('woodland'), CAVE_DEFS.length]).toEqual([158, 36, 36, 6]);
    const used = new Set(FOREST_CARDS.flatMap((c) => facesOf(c.id).map(([, f]) => f.name)));
    expect([...used].sort()).toEqual(Object.keys(SPECIES).sort());
  });

  it('gives every card of an expansion its symbol, and no bat the symbol of a tree', () => {
    for (const card of FOREST_CARDS) {
      for (const [, face] of facesOf(card.id)) {
        expect(face.tags.includes('Alps')).toBe(card.expansion === 'alpine');
        expect(face.tags.includes('Woodland')).toBe(card.expansion === 'woodland');
        expect(face.tags.includes('Tree')).toBe(card.kind === 'tree');
      }
    }
  });
});

describe('Forest Shuffle setup', () => {
  it('takes out cards by the number of players and expansions, and hides three winter cards in the last third', () => {
    const deck = (n: number, alpine: boolean, woodland: boolean) => createForestShuffleGame(seats(n), 11, { alpine, woodland, collectorsCaves: false }).deck;
    expect([2, 3, 4, 5].map((n) => deck(n, false, false).length)).toEqual([158 - 30 - 12 + 3, 158 - 20 - 18 + 3, 158 - 10 - 24 + 3, 158 - 30 + 3]);
    expect([2, 3, 4, 5].map((n) => deck(n, true, false).length)).toEqual([194 - 55 - 12 + 3, 194 - 40 - 18 + 3, 194 - 25 - 24 + 3, 194 - 10 - 30 + 3]);
    expect([2, 3, 4, 5].map((n) => deck(n, true, true).length)).toEqual([230 - 90 - 12 + 3, 230 - 60 - 18 + 3, 230 - 45 - 24 + 3, 230 - 30 - 30 + 3]);
    const winter = deck(2, false, false).flatMap((c, i) => (c.startsWith('WINTER') ? [i] : []));
    expect(winter).toHaveLength(3);
    expect(Math.max(...winter)).toBe(116 - 2 * 38 + 2);
  });

  it('is the same again with the same seed', () => {
    expect(createForestShuffleGame(seats(3), 42)).toEqual(createForestShuffleGame(seats(3), 42));
  });

  it('gives everybody a cave of their own with the special caves', () => {
    const caves = createForestShuffleGame(seats(5), 3, { ...NO_EXPANSIONS, collectorsCaves: true }).players.map((p) => p.caveId);
    expect(new Set(caves).size).toBe(5);
    expect(caves).not.toContain('standard');
  });
});

describe('Forest Shuffle turns', () => {
  it('draws two cards, from the deck or the clearing, then the next player has the turn', () => {
    let s = run(table({ clearing: ['Lynx', 'Birch'] }), { type: 'draw-clearing', card: id('Birch') });
    expect(s.activePlayerIndex).toBe(0);
    expect(names(s.clearing)).toEqual(names([id('Lynx')]));
    expect(() => run(s, { type: 'sapling', card: id('Birch') })).toThrow('second card');
    s = run(s, { type: 'draw-deck' });
    expect([s.players[0].hand.length, s.activePlayerIndex]).toEqual([2, 1]);
  });

  it('allows ten cards in the hand: with nine, one card is the whole turn', () => {
    const s = run(table({ hand: Array(9).fill('Birch') }), { type: 'draw-deck' });
    expect([s.players[0].hand.length, s.activePlayerIndex]).toEqual([10, 1]);
    s.activePlayerIndex = 0;
    expect(() => run(s, { type: 'draw-deck' })).toThrow('10 cards');
    expect(() => run(s, { type: 'draw-clearing', card: id('Birch') })).toThrow();
  });

  it('takes the exact price, and the bonus needs the right leaf on every paid card', () => {
    const fir = facesOf(id('Silver Fir'))[0][1];
    expect(earnsBonus([id('Silver Fir'), id('Silver Fir')], fir)).toBe(true);
    expect(earnsBonus([id('Silver Fir'), id('Birch')], fir)).toBe(false);
    expect(earnsBonus([id('Silver Fir')], fir)).toBe(false);
    expect(() => play(table(), 'Oak', { pay: ['Birch'] })).toThrow('2 cards');
    expect(() => run(table({ hand: ['Oak', 'Birch'] }), { type: 'play', card: id('Oak'), face: 'whole', pay: [id('Birch'), id('Birch')] })).toThrow();
  });

  it('puts one card from the deck into the clearing for every tree and sapling, but not for a shrub', () => {
    expect(play(table(), 'Linden', { pay: ['Birch'] }).clearing).toHaveLength(2);
    expect(run(table({ hand: ['Lynx'] }), { type: 'sapling', card: id('Lynx') }).clearing).toHaveLength(1);
    expect(play(table(), 'Elderberry').clearing).toHaveLength(2);
    expect(play(table({ forest: [tree('Oak')] }), 'Red Squirrel').clearing).toHaveLength(0);
  });

  it('counts a winter card that comes up for the clearing, and turns over the next card', () => {
    const s = run(table({ hand: ['Birch'], deck: ['Oak', 'Linden', 'WINTER:0'] }), { type: 'sapling', card: id('Birch') });
    expect(s.winterCount).toBe(1);
    expect(names(s.clearing)).toEqual(['Linden']);
    expect(s.log.some((l) => l.event === 'winter' && l.n === 1)).toBe(true);
  });

  it('is over with the third winter card, in the middle of the turn', () => {
    const start = table({ hand: ['Beech'], deck: ['Oak', 'WINTER:2'] });
    start.winterCount = 2;
    const s = run(start, { type: 'sapling', card: id('Beech') });
    expect(s.phase).toBe('finished');
    expect(s.winners).toEqual(['p0', 'p1']);
    expect(s.clearing).toHaveLength(0);
    expect(() => run(s, { type: 'draw-deck' })).toThrow('over');
  });

  it('empties the clearing when it has ten cards at the end of a turn', () => {
    const s = play(table({ clearing: Array(8).fill('Birch') }), 'Linden', { pay: ['Birch'] });
    expect([s.clearing.length, s.removed.length]).toEqual([0, 10]);
    expect(s.log.at(-1)).toMatchObject({ event: 'clearing', n: 10 });
    expect(play(table({ clearing: Array(7).fill('Birch') }), 'Linden', { pay: ['Birch'] }).clearing).toHaveLength(9);
  });

  it('knows why a card cannot be played', () => {
    const player = table({ hand: ['Wolf', 'Birch'] }).players[0];
    const wolf = facesOf(id('Wolf')).find(([, f]) => f.name === 'Wolf')!;
    expect(blockedBy(player, ...wolf)).toBe('You need a tree first');
    player.forest = [tree('Oak')];
    expect(blockedBy(player, ...wolf)).toBe('It costs 3 cards, and you have only 1 more');
    player.forest = [tree('Oak', { left: ['Lynx'], right: ['Lynx'] })];
    expect(blockedBy(player, ...wolf)).toMatch('No tree has room');
  });

  it('lets hares, two toads, and butterflies over a nettle share a place', () => {
    const twice = (name: string, where: PlantedTree) => play({ ...play(table({ forest: [where] }), name), activePlayerIndex: 0, pending: [] }, name);
    expect(twice('European Hare', tree('Oak')).players[0].forest[0].left).toHaveLength(2);
    expect(() => twice('Mountain Hare', tree('Oak'))).toThrow('no room');
    expect(twice('Common Toad', tree('Oak')).players[0].forest[0].bottom).toHaveLength(2);
    expect(() => play(table({ forest: [tree('Oak', { bottom: ['Common Toad', 'Common Toad'] })] }), 'Common Toad')).toThrow('no room');
    expect(twice('Peacock Butterfly', tree('Oak', { bottom: ['Stinging Nettle'] })).players[0].forest[0].top).toHaveLength(2);
    expect(() => twice('Peacock Butterfly', tree('Oak'))).toThrow('no room');
    expect(() => play(table({ forest: [tree('Oak', { bottom: ['Stinging Nettle'], top: ['Goshawk'] })] }), 'Peacock Butterfly')).toThrow('no room');
  });
});

describe('Forest Shuffle effects', () => {
  const oak = () => [tree('Oak')];
  const cards = (s: ForestShuffleState) => s.players[0].hand.length;
  const again = (s: ForestShuffleState) => s.activePlayerIndex === 0 && Boolean(s.again) && s.pending.length === 0;

  it('draws as printed: Birch 1, Stone Pine 1 and 1, Tawny Owl 1 and 2, Fallow Deer 2 for the bonus', () => {
    expect(cards(play(table(), 'Birch'))).toBe(1);
    expect(cards(play(table(), 'Stone Pine'))).toBe(1);
    expect(cards(play(table(), 'Stone Pine', { bonus: true }))).toBe(2);
    expect(cards(play(table({ forest: oak() }), 'Tawny Owl', { bonus: true }))).toBe(3);
    expect(cards(play(table({ forest: oak() }), 'Fallow Deer'))).toBe(0);
    expect(cards(play(table({ forest: oak() }), 'Fallow Deer', { bonus: true }))).toBe(2);
  });

  it('draws for hares and deer, and never more than ten cards', () => {
    const hares = tree('Oak', { left: ['European Hare', 'European Hare'], right: ['European Hare'] });
    expect(cards(play(table({ forest: [hares, tree('Oak')] }), 'Red Fox', { tree: 1 }))).toBe(3);
    expect(cards(play(table({ forest: [tree('Oak', { left: ['Roe Deer'], right: ['Red Deer'] }), tree('Oak')] }), 'Wolf', { tree: 1 }))).toBe(2);
    const s = table({ hand: Array(9).fill('Birch'), forest: oak() });
    const after = play(s, 'Tawny Owl', { bonus: true });
    expect(cards(after)).toBe(10);
    expect(after.clearing).toHaveLength(2);
  });

  it('gives another turn: Oak and Douglas Fir for the bonus, the Jay always, the Barn Owl with a bat', () => {
    expect(again(play(table(), 'Oak'))).toBe(false);
    expect(again(play(table(), 'Oak', { bonus: true }))).toBe(true);
    const fir = play(table(), 'Douglas Fir', { bonus: true });
    expect([again(fir), cards(fir)]).toEqual([true, 0]);
    expect(again(play(table({ forest: oak() }), 'Eurasian Jay'))).toBe(true);
    expect(again(play(table({ forest: oak() }), 'Barn Owl', { bonus: true }))).toBe(false);
    expect(again(play(table({ forest: [tree('Oak', { left: ['Barbastelle Bat'] })] }), 'Barn Owl'))).toBe(true);
  });

  it('plays a card for free, without its own effect, bonus or price', () => {
    const s = play(table({ hand: ['Wolf', 'Lynx', 'Birch'], forest: oak() }), 'Silver Fir', { bonus: true });
    expect(choiceNow(s)).toMatchObject({ kind: 'free-play', filterTag: 'Paw', from: 'Silver Fir' });
    expect(() => run(s, { type: 'draw-deck' })).toThrow('last card');
    const after = free(s, 'Wolf');
    expect(names(after.players[0].hand)).toHaveLength(2);
    expect([after.activePlayerIndex, after.extraTurns]).toEqual([1, 0]);
    expect(run(s, { type: 'done' }).activePlayerIndex).toBe(1);
  });

  it('refuses a free card of another sort, and goes on by itself when there is none', () => {
    const s = play(table({ hand: ['Wolf', 'Roe Deer'], forest: oak() }), 'Red Deer', { bonus: true });
    expect(() => free(s, 'Wolf')).toThrow('deer');
    const none = play(table({ hand: ['Birch'], forest: oak() }), 'Red Deer', { bonus: true });
    expect(none.activePlayerIndex).toBe(1);
    expect(none.log.map((l) => l.text).join()).toContain('could not use the Red Deer: no deer in the hand');
  });

  it('a free tree still brings a card for the clearing', () => {
    const s = free(play(table({ hand: ['Stone Pine'] }), 'European Larch', { bonus: true }), 'Stone Pine');
    expect(s.clearing).toHaveLength(3);
    expect(cards(s)).toBe(0);
  });

  it.each([
    ['Alpine Newt', true, ['Alps', 'Insect']], ['Blueberry', false, ['Amphibian']], ['Gentian', false, ['Butterfly']], ['Great Green Bush-Cricket', false, ['Bird']],
    ['Stag Beetle', true, ['Bird']], ['Elderberry', true, ['Plant']], ['Common Hazel', true, ['Bat']], ['Blackthorn', true, ['Butterfly']], ['Capercaillie', false, ['Plant']],
  ] as const)('%s lets the player play free cards as printed', (name, bonus, tags) => {
    const some: Record<string, string> = { Alps: 'Edelweiss', Insect: 'Fireflies', Amphibian: 'Tree Frog', Butterfly: 'Peacock Butterfly', Bird: 'Goshawk', Plant: 'Moss', Bat: 'Barbastelle Bat' };
    let s = play(table({ hand: tags.map((t) => some[t]), forest: [tree('Oak'), tree('Oak'), tree('Oak')] }), name, { bonus });
    tags.forEach((filterTag, i) => {
      expect(choiceNow(s)).toMatchObject({ kind: 'free-play', filterTag });
      s = free(s, some[filterTag], i + 1);
    });
    expect(s.pending).toHaveLength(0);
    expect(play(table({ hand: tags.map((t) => some[t]), forest: [tree('Oak'), tree('Oak')] }), name).pending).toHaveLength(bonus ? 0 : tags.length);
  });

  it('Gnat plays any number of bats, and the hazel draws after the last one', () => {
    let s = play(table({ hand: ['Barbastelle Bat', 'Barbastelle Bat', 'Birch'], forest: [tree('Oak'), tree('Oak'), tree('Common Hazel')] }), 'Gnat');
    s = free(s, 'Barbastelle Bat', 1);
    expect([cards(s), choiceNow(s)?.kind]).toEqual([2, 'free-play']);
    s = free(s, 'Barbastelle Bat', 2);
    expect([cards(s), s.activePlayerIndex]).toEqual([3, 1]);
  });

  it('Crane Fly plays bats, and for the bonus it takes those in the clearing after that', () => {
    const start = table({ hand: ['Barbastelle Bat'], forest: [tree('Oak'), tree('Oak')], clearing: ['Greater Horseshoe Bat', 'Birch'] });
    let s = play(start, 'Crane Fly', { bonus: true });
    expect(choiceNow(s)?.kind).toBe('free-play');
    s = run(s, { type: 'done' });
    expect(cards(s)).toBe(2);
    expect(s.clearing).toHaveLength(2);
    expect(play(start, 'Crane Fly').pending).toHaveLength(1);
  });

  it('mushrooms draw from the next turn on, shrubs at once, and none of them for itself', () => {
    const under = [tree('Oak', { bottom: ['Parasol Mushroom'] }), tree('Oak')];
    expect(cards(play(table({ forest: under }), 'Parasol Mushroom', { tree: 1 }))).toBe(1);
    expect(cards(play(table({ forest: oak() }), 'Parasol Mushroom'))).toBe(0);
    expect(cards(play(table({ forest: [tree('Elderberry', { bottom: ['Parasol Mushroom'] }), tree('Blackthorn')] }), 'Tree Frog', { tree: 1 }))).toBe(0);
    expect(cards(play(table({ forest: [tree('Oak', { bottom: ['Chanterelle'] })] }), 'Elderberry'))).toBe(0);
    expect(cards(run(table({ hand: ['Lynx'], forest: [tree('Oak', { bottom: ['Chanterelle'] })] }), { type: 'sapling', card: id('Lynx') }))).toBe(1);
    expect(cards(play(table({ forest: [tree('Oak', { bottom: ['Penny Bun'] })] }), 'Red Squirrel'))).toBe(1);
    expect(cards(play(table({ forest: [tree('Oak', { bottom: ['Fly Agaric'] })] }), 'European Hare'))).toBe(1);
    expect(cards(play(table({ forest: [tree('Elderberry')] }), 'Moss'))).toBe(1);
    expect(cards(play(table({ forest: [tree('Oak', { bottom: ['Black Trumpet'] })] }), 'Mountain Hare'))).toBe(1);
    const shrub = play(table({ hand: ['Moss'], forest: oak() }), 'Elderberry', { bonus: true });
    expect(cards(free(shrub, 'Moss'))).toBe(1);
  });

  it('Raccoon puts cards into the cave first and then draws as many', () => {
    const s = play(table({ hand: ['Birch', 'Lynx', 'Oak'], forest: oak() }), 'Raccoon');
    expect(choiceNow(s)?.kind).toBe('tuck-hand-to-cave');
    const after = run(s, { type: 'to-cave', cards: [id('Birch'), id('Oak')] });
    expect([after.players[0].caveCards.length, cards(after), after.activePlayerIndex]).toEqual([2, 3, 1]);
    expect(run(s, { type: 'to-cave', cards: [] }).activePlayerIndex).toBe(1);
  });

  it('Mole plays cards at their price, and what they bring comes after the last one', () => {
    let s = play(table({ hand: ['Birch', 'Beech', 'Linden'], forest: oak() }), 'Mole');
    expect(choiceNow(s)?.kind).toBe('mole-play');
    s = run(s, { type: 'play', card: id('Beech'), face: 'whole', pay: [id('Linden')] });
    expect([cards(s), s.clearing.length, s.activePlayerIndex]).toEqual([1, 3, 0]);
    s = run(s, { type: 'play', card: id('Birch'), face: 'whole', pay: [] });
    expect([cards(s), s.players[0].forest.length, s.activePlayerIndex, s.clearing.length]).toEqual([2, 3, 1, 5]);
  });

  it('Water Vole plants any number of saplings, then the cards for the clearing come', () => {
    let s = play(table({ hand: ['Lynx', 'Oak', 'Birch'], forest: oak() }), 'Water Vole', { bonus: true });
    s = run(s, { type: 'saplings', cards: [id('Lynx'), id('Oak')] });
    expect([s.players[0].forest.length, s.clearing.length, cards(s), again(s)]).toEqual([3, 4, 1, true]);
  });

  it('Magpie takes a card, and for the bonus puts two into the cave', () => {
    const start = table({ forest: oak(), clearing: ['Birch', 'Lynx'] });
    expect(run(play(start, 'Eurasian Magpie'), { type: 'take', card: id('Birch') }).activePlayerIndex).toBe(1);
    let s = run(play(start, 'Eurasian Magpie', { bonus: true }), { type: 'take', card: id('Birch') });
    expect([cards(s), choiceNow(s)?.kind]).toEqual([1, 'take-clearing-to-cave']);
    s = run(s, { type: 'take', card: id('Lynx') }, { type: 'take', card: s.clearing[1] });
    expect([s.players[0].caveCards.length, s.activePlayerIndex]).toEqual([2, 1]);
  });

  it('Magpie does not wait for cards that are not there', () => {
    const s = run(play(table({ forest: oak() }), 'Eurasian Magpie', { bonus: true }), { type: 'take', card: find(facesOf(id('Eurasian Magpie'))[0][1].symbol).id });
    expect([s.clearing.length, s.pending.length, s.activePlayerIndex]).toEqual([0, 0, 1]);
  });

  it('sweeps the clearing: Brown Bear and Bee Swarm into the cave, the female Wild Boar out of the game', () => {
    const start = table({ forest: oak(), clearing: ['Birch', 'Lynx', 'Moss'] });
    expect(play(start, 'Brown Bear').players[0].caveCards).toHaveLength(6);
    expect(play(start, 'Bee Swarm', { pay: ['Lynx'] }).clearing).toHaveLength(2);
    const boar = play({ ...start, players: start.players.map((p) => ({ ...p, hand: p.id === 'p0' ? [id('Squeaker')] : p.hand })) }, 'Wild Boar (♀)', { bonus: true });
    expect([boar.clearing.length, boar.removed.length, choiceNow(boar)?.kind]).toEqual([0, 5, 'free-play']);
    expect(() => free(boar, 'Lynx')).toThrow();
  });

  it('caves: the smuggler keeps a paid card for a bonus, the supply cave draws', () => {
    expect(play(table({ cave: 'smugglers' }), 'Oak', { bonus: true }).players[0].caveCards).toHaveLength(1);
    expect(play(table({ cave: 'smugglers' }), 'Oak').players[0].caveCards).toHaveLength(0);
    const s = run(play(table({ cave: 'supply', forest: oak(), clearing: ['Lynx'] }), 'Bearded Vulture'), { type: 'take', card: id('Lynx') });
    expect(cards(s)).toBe(1);
  });

  it('every species can be finished, by the player with Done and by the computer', () => {
    for (const name of Object.keys(SPECIES)) {
      for (const bonus of [true, false]) {
        for (const hand of [[], ['Lynx', 'Moss', 'Peacock Butterfly', 'Barbastelle Bat', 'Goshawk', 'Squeaker', 'Birch']]) {
          for (const clearing of [[], ['Barbastelle Bat', 'Birch', 'Oak']]) {
            const start = table({ hand, clearing, forest: [tree('Oak'), tree('Oak', { left: ['Barbastelle Bat'] })] });
            const played = play(start, name, { bonus });
            let byHand = played;
            let byComputer = played;
            for (let i = 0; i < 12 && choiceNow(byHand); i += 1) byHand = applyForestAction(byHand, { type: 'done' });
            for (let i = 0; i < 12 && choiceNow(byComputer); i += 1) byComputer = applyForestAction(byComputer, chooseForestAction(byComputer));
            for (const s of [byHand, byComputer]) expect([name, s.pending.length, s.activePlayerIndex === 1 || s.again]).toEqual([name, 0, true]);
          }
        }
      }
    }
  });
});

describe('Forest Shuffle points', () => {
  it('counts trees', () => {
    expect(points(Array.from({ length: 3 }, () => tree('Beech')))).toBe(0);
    expect(points(Array.from({ length: 4 }, () => tree('Beech')))).toBe(20);
    expect(points([tree('Beech', { left: ['Violet Carpenter Bee'] }), tree('Beech'), tree('Beech')])).toBe(15);
    expect(points([tree('Horse Chestnut', { left: ['Violet Carpenter Bee'] }), tree('Horse Chestnut')])).toBe(9);
    expect(points([tree('Linden'), tree('Linden')], [tree('Linden')])).toBe(6);
    expect(points([tree('Linden')], [tree('Linden'), tree('Linden')])).toBe(1);
    expect(points([tree('Sycamore'), tree('sapling'), tree('sapling')])).toBe(3);
    expect(points([tree('Silver Fir', { left: ['European Hare', 'European Hare'] })])).toBe(4 + 4);
  });

  it('takes any 8 kinds of trees for Oak and Wild Strawberries, also those from the Alps', () => {
    const kinds = ['Beech', 'Birch', 'Horse Chestnut', 'Linden', 'Silver Fir', 'European Larch', 'Stone Pine'];
    const all = points([...kinds.map((k) => tree(k)), tree('Oak')]);
    const less = points([...kinds.slice(0, 6).map((k) => tree(k)), tree('Oak')]);
    expect(all - less).toBe(10 + 2);
  });

  it('counts sets: butterflies, fireflies, salamanders, hares', () => {
    const top = (names: string[]) => names.map((n) => tree('sapling', { top: [n] }));
    const two = ['Peacock Butterfly', 'Purple Emperor'];
    expect(points(top([...two, 'Large Tortoiseshell', ...two]))).toBe(6 + 3);
    const bottom = (name: string, n: number) => Array.from({ length: n }, () => tree('sapling', { bottom: [name] }));
    expect([1, 2, 3, 4].map((n) => points(bottom('Fireflies', n)))).toEqual([0, 10, 15, 20]);
    expect([1, 2, 3].map((n) => points(bottom('Fire Salamander', n)))).toEqual([5, 15, 25]);
    expect(points([tree('sapling', { left: ['European Hare', 'European Hare'] }), tree('sapling', { left: ['Mountain Hare'] })])).toBe(9);
  });

  it('counts bats only with three kinds, and Bechstein’s Bat is one of them', () => {
    const side = (names: string[]) => names.map((n) => tree('sapling', { left: [n] }));
    expect(points(side(['Barbastelle Bat', 'Brown Long-Eared Bat', 'Barbastelle Bat']))).toBe(0);
    expect(points(side(['Barbastelle Bat', 'Brown Long-Eared Bat', "Bechstein's Bat", 'Barbastelle Bat']))).toBe(20);
  });

  it('keeps shrubs out of everything that is about trees', () => {
    expect(points([tree('Elderberry', { bottom: ['Wood Ant'] })])).toBe(0);
    expect(points([tree('sapling', { bottom: ['Wood Ant'] })])).toBe(2);
    expect(points([tree('Elderberry', { left: ['Barbastelle Bat'], right: ['European Fat Dormouse'] })])).toBe(0);
    expect(points([tree('sapling', { left: ['Barbastelle Bat'], right: [] })])).toBe(0);
    expect(points([tree('Elderberry', { top: ['Nightingale'] })])).toBe(5);
    expect(points([tree('sapling', { top: ['Nightingale'] })])).toBe(0);
  });

  it('lets the bees help the woodpecker and the moss', () => {
    const others = [tree('Birch'), tree('Birch')];
    expect(points([tree('sapling', { top: ['Great Spotted Woodpecker'] })], others)).toBe(0);
    expect(points([tree('sapling', { top: ['Great Spotted Woodpecker'], left: ['Violet Carpenter Bee'] })], others)).toBe(10);
    expect(points([tree('sapling', { bottom: ['Moss'], left: ['Violet Carpenter Bee'] }), ...Array.from({ length: 8 }, () => tree('sapling'))])).toBe(10);
  });

  it('counts the cave, and every kind adds up to the total', () => {
    expect(points([], [], 3)).toBe(3);
    const s = table({ cave: 'lonely' });
    expect(scoreForest(s)[0].total).toBe(5);
    const all = Object.keys(SPECIES).map((name) => find(name)).filter((c) => c.key !== 'whole');
    const big = table({ forest: all.map(({ id: card, key }, i) => ({ ...tree(i % 3 ? 'Oak' : 'Elderberry'), [key]: [{ uid: `x${i}`, defId: card }] })) });
    const [score] = scoreForest(big);
    expect(Object.values(score.kinds).reduce((a, b) => a + b, 0)).toBe(score.total);
    const together = Object.values(score.sets).reduce((a, b) => a + b, 0);
    expect(Object.values(score.cards).reduce((a, b) => a + b, 0) + together + score.kinds.cave).toBe(score.total);
  });
});

describe('Forest Shuffle seats', () => {
  it('lets the computer stand in at any moment, and hands the seat back', () => {
    let s = play(table({ hand: ['Lynx'], forest: [tree('Oak')] }), 'Raccoon');
    s = run(s, { type: 'stand-in', playerId: 'p0', on: true });
    expect(s.players[0]).toMatchObject({ isAi: true, standIn: true });
    expect(choiceNow(s)?.kind).toBe('tuck-hand-to-cave');
    s = playComputer(s);
    expect(s.activePlayerIndex).toBe(1);
    s = run(s, { type: 'stand-in', playerId: 'p0', on: false });
    expect(s.players[0].isAi).toBe(false);
    expect(s.log.at(-1)?.text).toBe('Ann plays again');
  });

  it('lets a friend take over from a computer player, with a name of their own', () => {
    const start = createForestShuffleGame([...seats(1), { ...seats(2, true)[1] }], 5);
    const s = run(start, { type: 'take-over', playerId: 'p1', name: 'Ann' });
    expect(s.players[1].isAi).toBe(false);
    expect(s.players[1].name).not.toBe('Ann');
    expect(() => run(s, { type: 'take-over', playerId: 'p1', name: 'Max' })).toThrow();
  });
});

describe('Forest Shuffle computer', () => {
  it.each([[2, false], [3, true], [4, false], [5, true]] as const)('plays a whole match with %i seats', (n, extras) => {
    const expansions = { alpine: extras, woodland: extras, collectorsCaves: extras };
    const match = () => {
      let s = createForestShuffleGame(seats(n, true), 900 + n, expansions);
      for (let i = 0; i < 1500 && s.phase === 'playing'; i += 1) s = applyForestAction(s, chooseForestAction(s));
      return s;
    };
    const s = match();
    expect([s.phase, s.winterCount]).toEqual(['finished', 3]);
    expect(s.players.every((p) => p.hand.length <= 10)).toBe(true);
    const best = Math.max(...scoreForest(s).map((x) => x.total));
    expect(scoreForest(s).filter((x) => x.total === best).map((x) => x.playerId)).toEqual(s.winners);
    if (n === 2) expect(match()).toEqual(s);
  });
});

describe('Forest Shuffle matches from before', () => {
  it('go on: trees with old extra fields, and an effect that waited', () => {
    const s = table({ hand: ['Lynx', 'Birch'], clearing: [] });
    const old = JSON.parse(JSON.stringify(s));
    old.turnUid = undefined;
    old.nextUid = 3;
    old.lastEvent = null;
    old.players[0].forest = [{
      uid: 't1', defId: id('Oak'), isSapling: false, isShrub: false, name: 'Oak', symbol: 'Oak', tags: ['Tree'], top: [], left: [], right: [],
      bottom: [{ uid: 'a2', defId: id('Fly Agaric'), side: 'bottom', name: 'Fly Agaric', symbol: 'Oak', tags: ['Mushroom'] }],
    }];
    old.pending = [{ kind: 'take-clearing-to-cave', remaining: 2, reason: 'Eurasian Magpie' }];
    const after = run(old, { type: 'done' });
    expect([after.pending.length, activePlayer(after).id]).toEqual([0, 'p1']);
    after.activePlayerIndex = 0;
    expect(play(after, 'European Hare').players[0].hand).toHaveLength(3);
  });

  it('keeps legacy filterKind restrictions on pending free-play steps', () => {
    const oak = facesOf(id('Oak'))[0][1];
    const hare = facesOf(id('European Hare')).find(([, f]) => f.name === 'European Hare')![1];
    expect(fitsStep({ kind: 'free-play', filterKind: 'tree', remaining: 1 }, oak)).toBe(true);
    expect(fitsStep({ kind: 'free-play', filterKind: 'tree', remaining: 1 }, hare)).toBe(false);
    expect(fitsStep({ kind: 'free-play', filterKind: 'dweller', remaining: 1 }, hare)).toBe(true);
    expect(fitsStep({ kind: 'free-play', filterKind: 'dweller', remaining: 1 }, oak)).toBe(false);
  });
});
