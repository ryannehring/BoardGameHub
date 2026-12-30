import { describe, expect, it } from 'vitest';
import { playComputer } from './ai';
import { FOREST_CARDS, facesOf } from './data';
import { activePlayer, applyForestAction, createForestShuffleGame } from './engine';
import { scoreForest } from './scoring';
import { POINT_KINDS, bigNews, effectText, finalRows, homeText, logText, newsFor, nowText, stepsText, type Draft } from './tell';
import type { ChoiceStep, FaceKey, ForestAction, ForestLogEntry, ForestShuffleState } from './types';

/** Ann and Bo, with Ann to move. */
const match = (isAi = false): ForestShuffleState =>
  createForestShuffleGame(['Ann', 'Bo'].map((name, i) => ({ id: `p${i}`, name, color: '#fff', isAi, aiDifficulty: 'casual' })), 7);
const find = (name: string): { id: string; face: FaceKey } => {
  for (const { id } of FOREST_CARDS) for (const [face, f] of facesOf(id)) if (f.name === name) return { id, face };
  throw new Error(`No ${name}`);
};
const id = (name: string) => find(name).id;
const run = (s: ForestShuffleState, ...actions: ForestAction[]) => actions.reduce(applyForestAction, s);

describe('the line that says what is happening', () => {
  const mine = (state: ForestShuffleState, draft?: Draft) => nowText({ state, meId: 'p0', mine: true, draft });

  it('tells the player what can be done now', () => {
    const s = match();
    expect(mine(s)).toBe('Your turn: take two cards, or play one.');
    expect(mine({ ...s, drawsThisTurn: 1 })).toBe('Now take your second card.');
    expect(mine({ ...s, again: true })).toBe('Another turn: take two cards, or play one.');
    s.players[0].hand = Array(9).fill(id('Beech'));
    expect(mine(s)).toBe('Your turn: take a card, or play one.');
    s.players[0].hand.push(id('Beech'));
    expect(mine(s)).toBe('Your turn: your hand is full, so play a card.');
    s.players[0].hand = [];
    expect(mine(s)).toBe('Your turn: take two cards.');
  });

  it('leads through paying and planting', () => {
    const wolf = { ...find('Wolf'), free: false };
    expect(mine(match(), { play: wolf, marked: 0 })).toBe('Pay 3 cards for the Wolf.');
    expect(mine(match(), { play: wolf, marked: 2 })).toBe('Pay 1 more for the Wolf.');
    expect(mine(match(), { play: wolf, marked: 3 })).toBe('Now choose a tree for the Wolf.');
    expect(mine(match(), { play: { ...wolf, free: true }, marked: 0 })).toBe('Now choose a tree for the Wolf.');
    expect(mine(match(), { play: { ...find('Beech'), free: false }, marked: 1 })).toBe('Paid. Now plant the Beech.');
  });

  it('has a sentence for everything a card lets somebody do', () => {
    const steps: ChoiceStep[] = [
      { kind: 'tuck-hand-to-cave' }, { kind: 'take-clearing-to-hand', remaining: 1 }, { kind: 'take-clearing-to-cave', remaining: 2 },
      { kind: 'free-play', filterTag: 'Bat', remaining: 99 }, { kind: 'free-play', filterTag: 'Insect', remaining: 1 }, { kind: 'free-play', squeaker: true, remaining: 1 },
      { kind: 'play-saplings' }, { kind: 'mole-play' },
    ];
    const said = steps.map((step) => mine({ ...match(), clearing: [id('Oak')], pending: [{ ...step, from: 'Raccoon' }] }));
    expect(said).toEqual([
      'Raccoon: which cards go into your cave? You draw as many.',
      'Raccoon: take a card from the clearing.',
      'Raccoon: put 1 card from the clearing into your cave.',
      'Raccoon: play as many bats as you like, for free.',
      'Raccoon: play an insect for free.',
      'Raccoon: play a Squeaker for free.',
      'Raccoon: which cards do you plant as saplings?',
      'Raccoon: play more cards, as many as you can pay for.',
    ]);
  });

  it('names whoever plays, and never calls two people at one device "you"', () => {
    const s = match();
    expect(nowText({ state: s, meId: 'p1', mine: false })).toBe('Ann is playing.');
    expect(nowText({ state: { ...s, drawsThisTurn: 1 }, meId: 'p1', mine: false })).toBe('Ann takes a second card.');
    expect(nowText({ state: { ...s, pending: [{ kind: 'mole-play', from: 'Mole' }] }, meId: 'p1', mine: false })).toBe('Ann uses the Mole.');
    expect(nowText({ state: s, meId: null, mine: false })).toBe('You are watching. Ann is playing.');
    expect(nowText({ state: s, meId: 'p0', mine: true, shared: true })).toBe('Ann: take two cards, or play one.');
    expect(nowText({ state: s, meId: 'p1', mine: false, shared: true })).toBe('Now it is Ann’s turn.');
    s.players[0].isAi = s.players[0].standIn = true;
    expect(nowText({ state: s, meId: 'p0', mine: false })).toBe('The computer is playing for you.');
    expect(nowText({ state: s, meId: 'p1', mine: false })).toBe('The computer is playing for Ann.');
  });

  it('keeps the result until the points are counted', () => {
    const s: ForestShuffleState = { ...match(), phase: 'finished', winners: ['p1'] };
    s.players[1].caveCards = [id('Oak'), id('Oak')];
    expect(nowText({ state: s, meId: 'p0', mine: false })).not.toContain('Bo');
    expect(nowText({ state: s, meId: 'p0', mine: false, counted: true })).toBe('Bo won with 2 points, you have 0.');
    expect(nowText({ state: s, meId: 'p1', mine: false, counted: true })).toBe('You won with 2 points.');
  });
});

describe('what the others did', () => {
  it('tells a move and what came of it in one sentence', () => {
    const s = match();
    s.players[0].hand = [id('Beech'), id('Oak')];
    const next = run(s, { type: 'play', card: id('Beech'), face: 'whole', pay: [id('Oak')] });
    expect(newsFor(next.log, 'p1')[0]).toBe('Ann planted a Beech and drew 1 card.');
    expect(newsFor(next.log, 'p0')).toEqual(['You planted a Beech and drew 1 card.']);
    const later = run(next, { type: 'draw-deck' }, { type: 'draw-deck' });
    expect(newsFor(later.log, 'p0')).toEqual(['Bo drew two cards.']);
    const open = { ...next, clearing: [id('Oak'), id('Wolf')] };
    const taken = run(open, { type: 'draw-clearing', card: id('Oak') }, { type: 'draw-clearing', card: id('Wolf') });
    expect(newsFor(taken.log, 'p0')[0]).toMatch(/^Bo took an Oak and a .*Wolf.* card from the clearing\.$/);
    const twins = run({ ...open, clearing: [id('Oak'), id('Oak')] }, { type: 'draw-clearing', card: id('Oak') }, { type: 'draw-clearing', card: id('Oak') });
    expect(newsFor(twins.log, 'p0')[0]).toBe('Bo took 2 Oak cards from the clearing.');
    s.players[0].hand = [id('Capercaillie'), id('Oak'), id('Oak'), id('Oak')].slice(0, 1 + facesOf(id('Capercaillie')).find(([, f]) => f.name === 'Capercaillie')![1].cost);
    s.players[0].forest = [{ uid: 't1', defId: id('Birch'), top: [], bottom: [], left: [], right: [] }];
    const useless = run(s, { type: 'play', card: id('Capercaillie'), face: find('Capercaillie').face, tree: 't1', pay: s.players[0].hand.slice(1) });
    expect(newsFor(useless.log, 'p0')).toEqual(['You played a Capercaillie to the right of the Birch and could not use it: no plant in the hand that fits.']);
    // On one device nobody is "you", and Ann still hears only what is new.
    expect(newsFor(later.log, 'p1', null)).toEqual(['Bo drew two cards.']);
  });

  it('starts anew after another turn, and leaves out cards that only came into the clearing', () => {
    const entry = (n: number, text: string, more: Partial<ForestLogEntry> = {}): ForestLogEntry => ({ id: n, turn: 1, playerId: 'p0', playerName: 'Ann', text, ...more });
    const jay = find('Eurasian Jay');
    const log = [
      entry(1, 'played a Eurasian Jay on top of the Birch and got its bonus', { cards: [jay.id], face: jay.face }),
      entry(2, 'Wolf came from the deck into the clearing', { playerId: 'system', playerName: '', cards: [id('Wolf')] }),
      entry(3, 'got another turn'),
      entry(4, 'drew a card'),
    ];
    expect(newsFor(log, 'p1')).toEqual(['Ann drew a card.', 'Ann played a Eurasian Jay on top of the Birch, got its bonus and got another turn.']);
    expect(bigNews(log, 'p0')).toMatchObject({ id: 3, title: 'You get another turn!' });
    expect(bigNews(log, 'p1')).toMatchObject({ id: 3, title: 'Ann gets another turn' });
  });

  it('excludes system deal and winter announcements from move counts and avoids double punctuation on old saves', () => {
    const log: ForestLogEntry[] = [
      { id: 1, turn: 1, playerId: 'system', playerName: '', text: 'Everybody got 6 cards' },
      { id: 2, turn: 1, playerId: 'p0', playerName: 'Ann', text: 'planted Beech.' },
      { id: 3, turn: 2, playerId: 'system', playerName: '', text: 'The second winter card came up.', event: 'winter', n: 2 },
      { id: 4, turn: 2, playerId: 'p1', playerName: 'Bo', text: 'takes an extra turn!' },
    ];
    expect(newsFor(log, 'p0')).toEqual(['Bo takes an extra turn!']);
    expect(newsFor(log.slice(0, 3), 'p1')).toEqual(['Ann planted Beech.']);
    expect(newsFor(log.slice(0, 1), 'p1')).toEqual([]);
    expect(logText(log[1], 'p1')).toBe('Ann planted Beech.');
    expect(logText(log[3], 'p0')).toBe('Bo takes an extra turn!');
  });
});

describe('the words on the cards', () => {
  it('are there for every card', () => {
    for (const { id: card } of FOREST_CARDS) {
      for (const [, face] of facesOf(card)) {
        const words = [effectText(face), face.bonus && stepsText(face.bonus), homeText(face), face.score].filter(Boolean).join(' ');
        expect(words, face.name).not.toMatch(/undefined|NaN|\b1 cards|\ba (?!eu)[aeio]|\ban [^aeio]/i);
        expect(Boolean(effectText(face)), face.name).toBe(Boolean(face.effect ?? face.drawsOn));
      }
    }
  });
});

describe('the final count', () => {
  it('adds up to exactly the points of the engine', () => {
    let s = match(true);
    for (let i = 0; i < 2000 && s.phase === 'playing'; i++) s = playComputer(s);
    expect(s.phase).toBe('finished');
    const rows = finalRows(s);
    expect(rows).toHaveLength(POINT_KINDS.length);
    for (const { playerId, total } of scoreForest(s)) {
      expect(total).toBeGreaterThan(0);
      expect(rows.reduce((sum, row) => sum + (row.points[playerId] ?? 0), 0)).toBe(total);
    }
    expect(activePlayer(s)).toBeDefined();
  });
});
