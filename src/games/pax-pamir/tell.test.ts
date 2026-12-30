import { describe, expect, it } from 'vitest';
import { computerStep, personStep, stepOf } from './computer';
import { courtCards, dominanceCards, REGION_NAME } from './data';
import { actorSeat, apply, createGame } from './engine';
import { follow } from './ledger';
import { battleWords, bribeWords, checkSteps, endReason, finalRows, inForce, newsFor, nowText, pauseAfter, personWords, playWords, points, sideChange, verdictText } from './tell';
import type { CourtCard, PamirState } from './types';

const CARDS = courtCards();
const C = (num: number): CourtCard => structuredClone(CARDS.find((card) => card.num === num)!);

/** Rose (British) is at the table with Max (Russian); Rose has the turn. */
function table(): PamirState {
  const s = createGame({ players: [{ name: 'Rose', ai: false, loyalty: 'british' }, { name: 'Max', ai: false, loyalty: 'russian' }], seed: 5 });
  s.active = 0;
  return s;
}

describe('the turn line', () => {
  it('says what can be done, and how many actions are left', () => {
    const s = table();
    const line = (more: object = {}) => nowText({ state: { ...s, ...more }, me: 0, mine: true });
    expect(line()).toBe('Your turn, 2 actions: buy a card from the market. The left column is free.');
    s.players[0]!.hand = [C(7)];
    expect(line()).toBe('Your turn, 2 actions: buy a card or play one from your hand.');
    s.players[0]!.court = [C(1)];
    expect(line()).toBe('Your turn, 2 actions: buy a card, play one from your hand, or use one in front of you.');
    expect(line({ actionsTaken: 1 })).toBe('1 action left: buy, play, or use a card.');
    s.players[0]!.court = [];
    expect(line({ actionsTaken: 2 })).toBe('You are done. Tap End turn.');
  });

  it('names a card that can still act for free', () => {
    const s = table();
    const card = C(CARDS.find((other) => other.actions.includes('gift'))!.num!);
    Object.assign(s.players[0]!, { court: [card], rupees: 9 });
    s.favored = card.suit;
    expect(nowText({ state: { ...s, actionsTaken: 2 }, me: 0, mine: true })).toBe(`No action left, but ${card.name} can act for free. Or end your turn.`);
  });

  it('is not the same for everybody', () => {
    const s = table();
    expect(nowText({ state: s, me: 1, mine: false })).toBe('Rose is playing, 2 actions left. You are next.');
    expect(nowText({ state: s, me: null, mine: false })).toBe('You are watching. Rose is playing, 2 actions left.');
    expect(nowText({ state: s, me: null, mine: false, shared: true })).toBe('Now Rose.');
    expect(nowText({ state: s, me: null, mine: true, shared: true })).toBe('Rose, 2 actions: buy a card from the market. The left column is free.');
    s.players[0]!.ai = true;
    expect(nowText({ state: s, me: 1, mine: false })).toBe('Rose, the computer, is playing. You are next.');
    s.players[0]!.standIn = true;
    expect(nowText({ state: s, me: 0, mine: false })).toBe('The computer plays for you.');
  });
});

describe('what happened', () => {
  it('goes back to one’s own last turn, newest first', () => {
    let s = table();
    s = apply(s, { type: 'purchase', row: 0, col: 0 });
    s = apply(s, { type: 'end' });
    expect(actorSeat(s)).toBe(1);
    s = apply(s, { type: 'purchase', row: 0, col: 0 });
    const names = s.players.map((person) => person.hand[0]?.name);
    expect(newsFor(s, 0, 0, null).slice(0, 2)).toEqual([`Max takes ${names[1]} from the market for free.`, `You take ${names[0]} from the market for free.`]);
    expect(newsFor(s, 1, 1, null)[0]).toContain('You take');
  });

  it('tells a move and what follows from it as one text', () => {
    let s = table();
    const card = C(CARDS.find((other) => !other.patriot && other.impacts.length === 2 && other.impacts.every((impact) => impact === 'tribe'))!.num!);
    const region = REGION_NAME[card.region];
    s.players[0]!.hand = [card];
    s = apply(s, { type: 'play', cardId: card.id, side: 'right' });
    const told = `You play ${card.name} in ${region}: 2 tribes. You rule ${region} now.`;
    expect(newsFor(s, 0, 0, null)[0]).toBe(told);
    // Also when the step after it has nothing to tell.
    expect(newsFor(apply(s, { type: 'end' }), 0, 0, null)[0]).toBe(told);
  });

  it('keeps a line to itself while a scene still tells it', () => {
    let s = table();
    s = apply(s, { type: 'purchase', row: 0, col: 0 });
    const { n } = s.log[0] as { n: number };
    expect(newsFor(s, 0, 0, null)[0]).toContain('You take');
    expect(newsFor(s, 0, 0, n)[0]).toBe('The market is laid out. Political is the favored suit.');
  });
});

describe('a card in words', () => {
  it('tells what happens at once, with the side that is backed after it', () => {
    const s = table();
    expect(playWords(s, C(7), 0)).toEqual(['2 tribes of yours go to Kabul.', '1 British army goes to Kabul.', 'You place 1 spy on a card of Kabul in front of any player.']);
    const patriot = CARDS.find((card) => card.patriot && card.loyalty === 'russian')!;
    s.players[0]!.gifts = 2;
    expect(sideChange(s, patriot, 0)).toMatchObject({ side: 'russian', lost: '2 gifts' });
    expect(sideChange(s, patriot, 1)).toBe(null);
  });

  it('says who gets the bribe', () => {
    const s = table();
    s.tribes.kabul[1] = 2;
    expect(bribeWords(s, C(7), 0)).toBe('Max rules Kabul, so playing it costs you 2 rupees, paid to Max.');
    expect(bribeWords(s, C(7), 1)).toBe(null);
  });
});

describe('a Dominance Check in words', () => {
  it('says how far ahead a side is, and how far it has to be', () => {
    expect(verdictText({ british: 1, russian: 2, afghan: 5 }, null, 4)).toBe('The Afghans are 3 ahead. It takes 4, so no side is dominant.');
    expect(verdictText({ british: 1, russian: 1, afghan: 5 }, 'afghan', 4)).toBe('The Afghans are 4 ahead of both others, so they are dominant.');
    expect(verdictText({ british: 3, russian: 3, afghan: 0 }, null, 4)).toBe('Two sides have the same number, so no side is dominant. It takes a lead of 4.');
    expect(verdictText({ british: 0, russian: 0, afghan: 0 }, null, 4)).toContain('no armies and roads');
  });

  it('gives every row its own time, and the computers wait for all of it', () => {
    let s = table();
    s.tribes.herat[1] = 2;
    s.market[0]![0]!.card = dominanceCards()[0]!;
    s = apply(s, { type: 'purchase', row: 0, col: 0 });
    const steps = checkSteps(s.lastDominance!);
    expect(steps).toHaveLength(3 + 2 + 2 + 1);
    const ms = steps.reduce((sum, step) => sum + step.ms, 0);
    expect(pauseAfter(s, true)).toBeGreaterThan(ms + 4000);
    expect(pauseAfter(s, false)).toBeLessThan(ms);
    const later = apply(s, { type: 'purchase', row: 1, col: 0 });
    expect(pauseAfter(later, true)).toBe(pauseAfter(later, false));
  });

  it('adds up to the final score', () => {
    const s = table();
    s.checks = 2;
    s.players[0]!.vp = 7;
    s.players[1]!.vp = 3;
    const awards = (a: number, b: number) => [a, b].map((vpDelta, seat) => ({ seat, name: s.players[seat]!.name, loyalty: s.players[seat]!.loyalty, vpDelta, vpAfter: 0, basis: 1 }));
    const report = { successful: false, dominantCoalition: null, coalitionBlocks: { british: 0, russian: 0, afghan: 0 }, triggeredBySeat: 0 };
    s.reports = [{ ...report, checkNumber: 1, awards: awards(1, 1) }, { ...report, checkNumber: 2, final: true, awards: awards(5, 0) }];
    const rows = finalRows(s);
    expect(rows.map((row) => row.label)).toEqual(['Points before', 'First check', 'Second check, the last']);
    s.players.forEach((person, seat) => expect(rows.reduce((sum, row) => sum + (row.points[String(seat)] ?? 0), 0)).toBe(person.vp));
  });

  it('gives the reason for a win only when the points do not say it', () => {
    const s = table();
    s.over = true;
    s.winners = [1];
    s.players[0]!.vp = s.players[1]!.vp = 5;
    s.players[1]!.court = [C(CARDS.find((card) => card.suit === 'military')!.num!)];
    expect(endReason(s, 0)).toBe('A tie, but Max has more military stars');
    expect(endReason(s, 1)).toBe('A tie, but you have more military stars');
    s.players[1]!.court = [];
    expect(endReason(s, 1)).toBe('A tie, but you have more rupees');
    s.players[1]!.vp = 6;
    expect(endReason(s, 1)).toBe(undefined);
  });
});

describe('people and events in words', () => {
  it('explains influence and pieces in play', () => {
    const s = table();
    Object.assign(s.players[0]!, { gifts: 1, supply: 7, court: [C(20)] });
    s.tribes.persia[0] = 2;
    const words = personWords(s, 0, 0);
    expect(words.influence).toBe('You back the British with 3 influence: 1 to begin with, 1 gift and 1 patriot. It counts at a Dominance Check when the British are dominant.');
    expect(words.pieces).toBe('You have 3 pieces in play: 2 tribes and 1 gift. They count at a Dominance Check when no side is dominant.');
    expect(points(0)).toBe('no points');
  });

  it('lists what is in force', () => {
    const s = table();
    s.effects = ['embarrassment-of-riches'];
    s.players[1]!.marks = ['new-tactics'];
    expect(inForce(s, 0).map((item) => item.text)).toEqual(['Gifts give no influence at the next Dominance Check.', 'Max’s military cards act for free until the next Dominance Check.']);
  });
});

describe('the computers', () => {
  it('move only when it is their turn, and say how much they told', () => {
    const s = createGame({ players: [{ name: 'Rose', ai: false }, { name: 'Nora', ai: true }], seed: 3 });
    expect(actorSeat(s)).toBe(1);
    const after = computerStep(s);
    expect(after).not.toBe(s);
    expect(after.fresh).toBe((after.told ?? 0) - (s.told ?? 0));
    expect(pauseAfter(after, true)).toBeGreaterThanOrEqual(1500);
    s.players[1]!.ai = false;
    expect(computerStep(s)).toBe(s);
  });

  it('a move that comes too late changes nothing', () => {
    const s = table();
    const bought = personStep(s, 0, { type: 'purchase', row: 0, col: 0 });
    expect(bought.actionsTaken).toBe(1);
    expect(stepOf(bought)).not.toBe(stepOf(s));
    // Somebody else has the turn, nobody sits here, or the computer plays for this seat meanwhile.
    expect(personStep(s, 1, { type: 'end' })).toBe(s);
    expect(personStep(s, null, { type: 'end' })).toBe(s);
    const away = apply(s, { type: 'stand-in', seat: 0, on: true });
    expect(personStep(away, 0, { type: 'end' })).toBe(away);
  });
});

describe('pieces on the map', () => {
  it('keep their id when they go somewhere else', () => {
    const s = table();
    s.armies.kabul.british = 2;
    const first = follow(null, s);
    expect(first.at['army:kabul:british']!.map((piece) => piece.since)).toEqual([0, 0]);
    const moved = structuredClone(s);
    moved.armies.kabul.british = 1;
    moved.armies.punjab.british = 1;
    moved.tribes.punjab[1] = 1;
    const second = follow(first, moved);
    expect(second.at['army:punjab:british']![0]!.id).toBe(first.at['army:kabul:british']![1]!.id);
    expect(second.at['tribe:punjab:1']![0]).toEqual({ id: '1-3', since: 1 });
    expect(follow(second, structuredClone(moved))).toBe(second);
  });

  it('spies are pieces as well, from card to card', () => {
    const s = table();
    s.players[0]!.court = [{ ...C(1), spies: [{ seat: 1 }] }];
    s.players[1]!.court = [C(7)];
    const first = follow(null, s);
    const moved = structuredClone(s);
    moved.players[0]!.court[0]!.spies = [];
    moved.players[1]!.court[0]!.spies = [{ seat: 1 }];
    const second = follow(first, moved);
    expect(second.at['spy:card-7:1']).toEqual([{ id: first.at['spy:card-1:1']![0]!.id, since: 1 }]);
    // The card leaves the table together with its spy.
    moved.players[1]!.court = [];
    expect(follow(second, moved).at['spy:card-7:1']).toBeUndefined();
  });
});

describe('a battle in words', () => {
  it('tells it from the point of view of whoever reads', () => {
    let s = table();
    s.players[0]!.court = [C(2)];
    s.players[1]!.court = [C(7)];
    s.armies.kabul.british = 1;
    s.tribes.kabul[1] = 1;
    s = apply(s, { type: 'battle', cardId: 'card-2', site: { kind: 'region', region: 'kabul' }, picks: [{ kind: 'tribe', seat: 1, region: 'kabul' }] });
    const words = battleWords(s, s.lastBattle!, 1);
    expect(words.title).toBe('Battle: Kabul');
    expect(words.text).toContain('your tribe is removed');
    expect(words.after[0]).toContain('Your last tribe in Kabul is gone');
    expect(pauseAfter(s, true)).toBeGreaterThan(pauseAfter(s, false) + 3000);
  });
});
