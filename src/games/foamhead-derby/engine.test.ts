import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../hub/random';
import { chooseDerbyAction } from './ai';
import { liveText, whyNothing } from './commentary';
import { HUNCH_PAY, LONG_SHOTS, LONG_SHOT_IDS, LONG_SHOT_RIVALS, MASCOT_IDS, SLIP_TIERS, openingOdds, slipsPerPlayer, tricksToSneak } from './data';
import {
  applyDerby, cheatTally, createDerby, describeFlip, getPlayer, giveAwards, openSlips, secretsSeen, settleSlip, waitingFor, winnings,
} from './engine';
import { playOut, toPercent } from './odds';
import {
  freshFacts, freshRunners, houseCards, isDecided, judgeRace, longShotHits, playCard, stackDeck, startOvertime, trickCards,
} from './race';
import { shotProgress, valueNow } from './tally';
import type { DerbyAction, DerbyState, MascotId, MoveKind, RaceCard, Rumor, Runner, Runners, Slip } from './types';

const seats = (n: number, humans = 0) => Array.from({ length: n }, (_, i) => ({ name: `P${i + 1}`, isAi: i >= humans }));

const field = (changes: Partial<Record<MascotId, Partial<Runner>>>): Runners => {
  const runners = freshRunners();
  for (const id of MASCOT_IDS) Object.assign(runners[id], changes[id]);
  return runners;
};

const never = () => { throw new Error('This card should not need a draw.'); };

const play = (runners: Runners, move: MoveKind, who: MascotId | null = null, steps = 0, random: () => number = never) =>
  playCard(runners, freshFacts(), { move, who, steps }, random);

const kinds = (played: ReturnType<typeof playCard>) => played.beats.map((b) => b.kind);

/** What the table does next. Computer players are always ready, so at a table of them the host moves on. */
const nextMove = (state: DerbyState): DerbyAction | null => {
  const [playerId] = waitingFor(state);
  return playerId ? chooseDerbyAction(state, playerId) : { type: 'NEXT_RACE' };
};

/** Lets the computer play every seat until `until`, one legal move at a time. */
function playUntil(state: DerbyState, until: (s: DerbyState) => boolean, limit = 2000): DerbyState {
  for (let i = 0; i < limit && !until(state); i++) {
    const action = nextMove(state);
    expect(action, `no move in ${state.phase}`).not.toBeNull();
    const next = applyDerby(state, action!);
    expect(next, `illegal move ${JSON.stringify(action)}`).not.toBe(state);
    state = next;
  }
  expect(until(state)).toBe(true);
  return state;
}

describe('Foamhead Derby: how cards move mascots', () => {
  it('runs one space at a time so every screen can follow it', () => {
    const played = play(field({ lefty: { space: 2 } }), 'run', 'lefty', 3);
    expect(kinds(played)).toEqual(['hop', 'hop', 'hop']);
    expect(played.beats.map((b) => b.after.lefty?.space)).toEqual([3, 4, 5]);
    expect(played.runners.lefty.space).toBe(5);
    expect(played.runners.conrad.space).toBe(0);
  });

  it('spends a run on getting up when the mascot is on the ground', () => {
    const played = play(field({ fern: { space: 4, down: true, falls: 1 } }), 'run', 'fern', 7);
    expect(kinds(played)).toEqual(['rise']);
    expect(played.runners.fern).toMatchObject({ space: 4, down: false });
  });

  it('slips once, then flops along the ground, even over the line', () => {
    const fell = play(field({ lefty: { space: 9 } }), 'slip', 'lefty');
    expect(kinds(fell)).toEqual(['fall']);
    expect(fell.runners.lefty).toMatchObject({ down: true, falls: 1, space: 9 });
    const flop = play(fell.runners, 'slip', 'lefty');
    expect(kinds(flop)).toEqual(['flop', 'finish']);
    expect(flop.runners.lefty).toMatchObject({ place: 1, falls: 1 });
  });

  it('sends a dizzy mascot the wrong way for exactly one run', () => {
    const dizzy = play(field({ dolores: { space: 6 } }), 'spin', 'dolores');
    expect(dizzy.runners.dolores.backward).toBe(true);
    const wrong = play(dizzy.runners, 'run', 'dolores', 2);
    expect(kinds(wrong)).toEqual(['hop', 'hop', 'recover']);
    expect(wrong.runners.dolores).toMatchObject({ space: 4, backward: false });
    expect(play(dizzy.runners, 'spin', 'dolores').runners.dolores.backward).toBe(false);
  });

  it('bonks into the back wall instead of leaving the track', () => {
    const played = play(field({ dolores: { space: 1, backward: true } }), 'run', 'dolores', 4);
    expect(kinds(played)).toEqual(['hop', 'bonk']);
    expect(played.runners.dolores).toMatchObject({ space: 0, down: true, backward: false, falls: 1 });
    expect(played.facts.bonk).toBe(true);
  });

  it('barges over everyone level on the way, but not on the ground already', () => {
    const start = field({ conrad: { space: 2 }, lefty: { space: 3 }, fern: { space: 4 }, dolores: { space: 4, down: true } });
    const played = play(start, 'shove', 'conrad', 2);
    expect(kinds(played)).toEqual(['hop', 'fall', 'hop', 'fall']);
    expect(played.runners.lefty.down && played.runners.fern.down).toBe(true);
    expect(played.runners.dolores.falls).toBe(0);
    expect(played.facts).toMatchObject({ domino: true, pileup: true });
  });

  it('moves everyone standing on a wave, each the way they face', () => {
    const played = play(field({
      lefty: { space: 3 }, conrad: { space: 3, down: true }, dolores: { space: 5, backward: true }, fern: { space: 0 },
    }), 'wave');
    expect(MASCOT_IDS.map((id) => played.runners[id].space)).toEqual([4, 3, 4, 1]);
    expect(played.runners.dolores.backward).toBe(false);
  });

  it('spills nachos under every leader when they are tied', () => {
    const played = play(field({ lefty: { space: 7 }, fern: { space: 7, down: true } }), 'spill');
    expect(played.runners.lefty).toMatchObject({ down: true, space: 7 });
    expect(played.runners.fern.space).toBe(8);
  });

  it('gives last place a pep talk: up, turned round and 3 spaces on', () => {
    const played = play(field({
      lefty: { space: 5 }, conrad: { space: 1, down: true, backward: true }, dolores: { space: 4 }, fern: { space: 3 },
    }), 'pep', null, 3);
    expect(played.runners.conrad).toMatchObject({ space: 4, down: false, backward: false });
  });

  it('swaps first and last only when there is one of each', () => {
    const played = play(field({ lefty: { space: 8 }, conrad: { space: 1 }, dolores: { space: 4 }, fern: { space: 5 } }), 'swap');
    expect([played.runners.lefty.space, played.runners.conrad.space]).toEqual([1, 8]);
    expect(kinds(play(field({}), 'swap'))).toEqual(['dud']);
  });

  it('says why a card does nothing, and never says so about one that does something', () => {
    expect(whyNothing({ move: 'swap' }, field({}))).toBe('everybody is level');
    expect(whyNothing({ move: 'swap' }, field({ lefty: { space: 5 }, fern: { space: 5 } }))).toBe('Lefty and Fern share the lead');
    expect(whyNothing({ move: 'swap' }, field({ lefty: { space: 5 }, fern: { space: 2 } }))).toBe('Conrad and Dolores share last place');
    const down = Object.fromEntries(MASCOT_IDS.map((id) => [id, { down: true }]));
    expect(whyNothing({ move: 'wave' }, field(down))).toBe('nobody is standing');
    for (const [move, runners] of [['swap', field({})], ['wave', field(down)], ['wave', field({})], ['spill', field(down)], ['pep', field(down)]] as const) {
      expect(kinds(play(runners, move, null, 1)).includes('dud')).toBe(whyNothing({ move }, runners) !== null);
    }
  });

  it('says what a card does on the board it is about to change', () => {
    const say = (runners: Runners, move: MoveKind, who: MascotId | null = null, steps = 0, sprint = 0) => liveText({ move, who, steps }, runners, sprint);
    expect(say(field({}), 'run', 'lefty', 4)).toBe('Lefty runs 4 spaces.');
    expect(say(field({}), 'run', 'fern', 1, 1)).toBe('Fern runs 2 spaces.');
    expect(say(field({ dolores: { space: 9, down: true, backward: true } }), 'run', 'dolores', 5)).toBe('Dolores is on the ground, and only gets up.');
    expect(say(field({ dolores: { space: 3, backward: true } }), 'shove', 'dolores', 2)).toBe('Dolores is dizzy, and runs 2 spaces the wrong way!');
    expect(say(field({ lefty: { space: 3, down: true } }), 'slip', 'lefty')).toBe('Lefty is down already, and slides 1 space.');
    expect(say(field({ dolores: { backward: true } }), 'spin', 'dolores')).toBe('Dolores was dizzy, and faces the right way again.');
    expect(say(field({ dolores: { backward: true } }), 'wave')).toBe('Everyone moves 1 space. Dolores is dizzy and goes the wrong way!');
    expect(say(field({ lefty: { down: true } }), 'wave')).toBe('Everyone standing moves 1 space.');
    expect(say(field({ lefty: { space: 4 }, fern: { space: 4 } }), 'spill')).toBe('Lefty and Fern share the lead, so both fall over!');
    expect(say(field({ lefty: { space: 4 }, fern: { space: 4, down: true } }), 'spill')).toBe('Lefty and Fern share the lead: Lefty falls over, Fern slides 1 space.');
    expect(say(field({ lefty: { space: 4, down: true } }), 'spill')).toBe('Lefty is in front, down already, and slides 1 space.');
    expect(say(field({ lefty: { space: 4 }, fern: { space: 4 }, conrad: { space: 2 }, dolores: { space: 1, down: true } }), 'pep', null, 3)).toBe('Dolores is last, gets up and runs 3 spaces.');
    expect(say(field({}), 'pep', null, 3)).toBe('Nobody is behind, so all four run 3 spaces!');
    expect(say(field({ lefty: { space: 4 }, fern: { space: 3 }, conrad: { space: 2 } }), 'swap')).toBe('Lefty and Dolores trade places!');
    expect(say(field({}), 'swap')).toBe('Nothing happens: everybody is level.');
  });

  it('stops at the line, and settles a tie on it with a photo', () => {
    const solo = play(field({ lefty: { space: 9 }, fern: { space: 8 } }), 'run', 'lefty', 5);
    expect(kinds(solo)).toEqual(['hop', 'finish']);
    expect(solo.facts.lead).toBe(2);
    const tie = play(field({ lefty: { space: 9 }, fern: { space: 9 }, conrad: { space: 2 } }), 'wave', null, 0, createSeededRng(3).next);
    expect(kinds(tie)).toEqual(['hop', 'photo', 'finish', 'finish']);
    expect([tie.runners.lefty.place, tie.runners.fern.place].sort()).toEqual([1, 2]);
    expect(isDecided(tie.runners)).toBe(true);
    expect(longShotHits(tie.runners, tie.facts, 9)).toContain('photo');
  });

  it('gets everyone up for overtime, and lets the judges end a stuck race', () => {
    const over = startOvertime(field({ lefty: { space: 4, down: true }, fern: { space: 2, backward: true } }), freshFacts());
    expect(over.runners.lefty.down || over.runners.fern.backward).toBe(false);
    const judged = judgeRace(field({ lefty: { space: 4 }, fern: { space: 7 }, conrad: { space: 5 } }), freshFacts(), createSeededRng(1).next);
    expect([judged.runners.fern.place, judged.runners.conrad.place, judged.runners.lefty.place]).toEqual([1, 2, null]);
  });

  it('puts every sneaked card in the first part of the deck', () => {
    const house = Array.from({ length: 26 }, (_, i) => `h${i}`);
    const deck = stackDeck(house, ['x', 'y', 'z'], createSeededRng(8).next);
    expect([...deck].sort()).toEqual([...house, 'x', 'y', 'z'].sort());
    expect(Math.max(...['x', 'y', 'z'].map((c) => deck.indexOf(c)))).toBeLessThan(15);
  });
});

describe('Foamhead Derby: betting, sneaking and payouts', () => {
  it('tells two players with the same name apart', () => {
    expect(createDerby(['Anna', 'Ben', 'Anna'].map((name) => ({ name, isAi: false })), 1).players.map((p) => p.name)).toEqual(['Anna', 'Ben', 'Anna 2']);
  });

  it.each([2, 3, 4, 5, 6, 7, 8])('drafts there and back again with %i players', (n) => {
    const state = createDerby(seats(n), 40 + n);
    const rounds = slipsPerPlayer(n);
    expect(state.draft).toHaveLength(n * rounds);
    expect(state.draft.slice(n, 2 * n)).toEqual([...state.draft.slice(0, n)].reverse());
    for (const p of state.players) expect(state.draft.filter((id) => id === p.id)).toHaveLength(rounds);
    expect(new Set(state.players.flatMap((p) => p.hand.map((c) => c.id))).size).toBe(n * (n <= 3 ? 4 : 3));
  });

  it('offers only the best slip left on each mascot', () => {
    let state = createDerby(seats(4), 5);
    const [first] = state.draft;
    const [top, next] = state.slips.fern;
    expect(openSlips(state).filter((s) => s.mascot === 'fern')).toEqual([top]);
    expect(applyDerby(state, { type: 'TAKE_SLIP', playerId: first, slipId: next.id })).toBe(state);
    expect(applyDerby(state, { type: 'TAKE_SLIP', playerId: state.draft[1] === first ? 'nobody' : state.draft[1], slipId: top.id })).toBe(state);
    state = applyDerby(state, { type: 'TAKE_SLIP', playerId: first, slipId: top.id });
    expect(getPlayer(state, first)?.slips).toEqual([top]);
    expect(openSlips(state).find((s) => s.mascot === 'fern')).toEqual(next);
  });

  it('never offers two long shots that rule each other out', () => {
    for (let seed = 1; seed < 80; seed++) {
      const ids = createDerby(seats(8), seed).longShots.map((s) => s.longShot!);
      expect(ids).toHaveLength(3);
      for (const pair of LONG_SHOT_RIVALS) expect(pair.filter((id) => ids.includes(id)).length).toBeLessThan(2);
    }
  });

  it('keeps envelopes changeable until the last one is in', () => {
    let state = playUntil(createDerby(seats(4), 9), (s) => s.phase === 'fixing');
    const p = state.players[0];
    expect(applyDerby(state, { type: 'SNEAK', playerId: p.id, cardIds: [] })).toBe(state);
    expect(applyDerby(state, { type: 'SNEAK', playerId: p.id, cardIds: p.hand.map((c) => c.id) })).toBe(state);
    expect(applyDerby(state, { type: 'SNEAK', playerId: p.id, cardIds: [state.players[1].hand[0].id] })).toBe(state);
    state = applyDerby(state, { type: 'SNEAK', playerId: p.id, cardIds: [p.hand[1].id] });
    expect(state.phase).toBe('fixing');
    expect(state.players[0].sneaked).toEqual([p.hand[1]]);
    state = applyDerby(state, { type: 'TAKE_BACK', playerId: p.id });
    expect(state.players[0].sneaked).toBeNull();
    expect(state.players[0].hand).toHaveLength(3);
    state = playUntil(state, (s) => s.phase === 'racing');
    expect(state.deck).toHaveLength(houseCards(state.news).length + 4 * tricksToSneak(4));
  });

  it('lets a player peek once per race, then bury the card or flip it', () => {
    const state = playUntil(createDerby(seats(4), 9), (s) => s.phase === 'racing');
    const me = state.flipper;
    const other = state.players.find((p) => p.id !== me)!.id;
    expect(applyDerby(state, { type: 'PEEK', playerId: other })).toBe(state);
    expect(applyDerby(state, { type: 'BURY', playerId: me })).toBe(state);
    const peeked = applyDerby(state, { type: 'PEEK', playerId: me });
    expect(peeked.peeking).toBe(true);
    expect(applyDerby(peeked, { type: 'PEEK', playerId: me })).toBe(peeked);
    const buried = applyDerby(peeked, { type: 'BURY', playerId: me });
    expect(buried.deck[buried.deck.length - 1]).toEqual(state.deck[0]);
    expect(buried.deck[0]).toEqual(state.deck[1]);
    expect(buried.flipper).toBe(me);
    expect(applyDerby(buried, { type: 'PEEK', playerId: me })).toBe(buried);
    const flipped = applyDerby(buried, { type: 'FLIP', playerId: me });
    expect(flipped.recent[0]).toMatchObject({ card: state.deck[1], peeked: false });
    expect(flipped.flipper).not.toBe(me);
    expect(applyDerby(peeked, { type: 'FLIP', playerId: me }).recent[0]).toMatchObject({ card: state.deck[0], peeked: true });
  });

  it('spreads one good and one bad rumor a race, and backs each with an extra card', () => {
    let state = createDerby(seats(4), 21);
    for (let race = 1; race < 3; race++) {
      const { news } = state;
      expect(news.map((r) => r.good)).toEqual([true, false]);
      state = playUntil(state, (s) => s.phase === 'racing');
      const extra = (rumor: Rumor) => state.deck.filter((c) => !c.by && c.who === rumor.mascot && c.move === (rumor.good ? 'run' : 'slip')).length
        - houseCards().filter((c) => c.who === rumor.mascot && c.move === (rumor.good ? 'run' : 'slip')).length;
      expect(news.map(extra)).toEqual([1, 1]);
      state = playUntil(state, (s) => s.race === race + 1);
      expect(new Set([...news, ...state.news].map((r) => r.mascot)).size).toBe(4);
    }
  });

  it('pays first, second and long shots, and charges for the rest', () => {
    const slip = (mascot: MascotId): Slip => ({ id: mascot, mascot, longShot: null, first: 10, second: 5, lose: 2 });
    expect(MASCOT_IDS.map((m) => settleSlip(slip(m), 'fern', 'lefty', [], 1).amount)).toEqual([5, -2, -2, 10]);
    expect(settleSlip(slip('fern'), 'fern', 'lefty', [], 2).amount).toBe(20);
    const shot: Slip = { id: 'x', mascot: null, longShot: 'bonk', first: 10, second: 0, lose: 2 };
    expect(settleSlip(shot, 'fern', 'lefty', ['bonk'], 1)).toMatchObject({ hit: true, amount: 10 });
    expect(settleSlip(shot, 'fern', 'lefty', [], 2)).toMatchObject({ hit: false, amount: -4 });
  });

  it('shows what a set of slips is worth right now', () => {
    const slips: Slip[] = [
      { id: 'a', mascot: 'fern', longShot: null, first: 10, second: 5, lose: 2 },
      { id: 'b', mascot: 'lefty', longShot: null, first: 8, second: 4, lose: 2 },
    ];
    const now = (runners: Runners, times = 1, extra: Slip[] = []) => valueNow([...slips, ...extra], runners, freshFacts(), 6, times);
    expect(now(field({}))).toBeNull();
    expect(now(field({ fern: { space: 5 }, lefty: { space: 3 } }))).toBe(14);
    expect(now(field({ conrad: { space: 6 }, dolores: { space: 5 }, fern: { space: 4 } }), 2)).toBe(-8);
    expect(now(field({ fern: { space: 5 }, lefty: { space: 5 } }))).toBe('close');
    const clean: Slip = { id: 'c', mascot: null, longShot: 'clean', first: 5, second: 0, lose: 2 };
    expect(now(field({ fern: { space: 5 }, lefty: { space: 3 } }), 1, [clean])).toBe(19);
    expect(now(field({ fern: { space: 5, falls: 1 }, lefty: { space: 3 } }), 1, [clean])).toBe(12);
  });

  it('says how each long shot is doing, and settles it the way the bookies do', () => {
    const facts = freshFacts();
    expect(shotProgress('pileup', field({ lefty: { down: true }, fern: { down: true } }), facts, 5)).toEqual({ state: 'open', text: '2 of 3 are down' });
    expect(shotProgress('quick', field({}), facts, 14).state).toBe('lost');
    expect(shotProgress('marathon', field({}), facts, 25).state).toBe('won');
    for (const seed of [4, 5, 6]) {
      const end = playUntil(createDerby(seats(6), seed), (s) => s.phase === 'payout');
      const [{ runners, facts: known, flips, hits }] = end.history;
      for (const id of LONG_SHOT_IDS) expect([id, shotProgress(id, runners, known, flips).state]).toEqual([id, hits.includes(id) ? 'won' : 'lost']);
    }
  });
});

describe('Foamhead Derby: whose card was that?', () => {
  const start = playUntil(createDerby(seats(4), 9), (s) => s.phase === 'racing' && secretsSeen(s).length > 0);
  const [{ card, owner }] = secretsSeen(start);
  const [cheat, guesser, other] = [owner, ...start.players.map((p) => p.id).filter((id) => id !== owner)];
  const point = (state: DerbyState, playerId: string, suspect: string, cardId = card.id, done?: boolean) =>
    applyDerby(state, { type: 'ACCUSE', playerId, hunches: { [cardId]: suspect }, done });

  it('lets everyone but the owner point at somebody else, and change their mind', () => {
    expect(point(start, cheat, guesser)).toBe(start);
    expect(point(start, guesser, guesser)).toBe(start);
    expect(point(start, guesser, 'nobody')).toBe(start);
    expect(point(start, guesser, cheat, start.deck[0].id)).toBe(start);
    expect(point(start, guesser, cheat, card.id, true)).toBe(start);
    const second = point(point(start, guesser, other), guesser, cheat);
    expect(second.hunches[card.id]).toEqual({ [guesser]: cheat });
  });

  it('lets nobody be behind more cards than they sneaked in', () => {
    // Four players sneak in one card each: whoever is pinned on a second card was not behind the first.
    const more = playUntil(createDerby(seats(4), 9), (s) => s.phase === 'racing' && secretsSeen(s).filter((x) => x.owner !== guesser).length > 1);
    const [a, b] = secretsSeen(more).filter((x) => x.owner !== guesser).map((x) => x.card.id);
    const pinned = (s: DerbyState) => [s.hunches[a]?.[guesser], s.hunches[b]?.[guesser]];
    const first = point(more, guesser, other, a);
    expect(pinned(first)).toEqual([other, undefined]);
    expect(pinned(point(first, guesser, other, b))).toEqual([undefined, other]);
    expect(pinned(point(first, guesser, cheat, b))).toEqual([other, cheat]);
  });

  it('pays every right guess, and the cheat for everybody else', () => {
    const settle = (hunches: [string, string][]) => {
      const pointed = hunches.reduce((s, [by, at]) => point(s, by, at), start);
      let state = playUntil(pointed, (s) => s.phase === 'accusing');
      state = { ...state, hunches: { [card.id]: state.hunches[card.id] ?? {} } };
      for (const p of state.players) state = applyDerby(state, { type: 'ACCUSE', playerId: p.id, hunches: {}, done: true });
      expect(state.phase).toBe('payout');
      return state.history[0];
    };
    const caught = settle([[guesser, cheat], [other, guesser]]);
    expect(caught.sneaks.find((s) => s.card.id === card.id)).toMatchObject({ caughtBy: [guesser], fooled: 2 });
    // Nobody was asked about the other cards here, so each one that came up has fooled all three.
    const rest = (id: string) => caught.sneaks.filter((s) => s.seen && s.playerId === id && s.card.id !== card.id).length * 3 * HUNCH_PAY;
    expect(caught.hunchPay).toMatchObject({ [guesser]: HUNCH_PAY + rest(guesser), [cheat]: 2 * HUNCH_PAY + rest(cheat) });
    expect(settle([[other, guesser]]).hunchPay[cheat]).toBe(3 * HUNCH_PAY + rest(cheat));
    // A card that never came up is worth nothing, to anybody.
    for (const s of caught.sneaks.filter((x) => !x.seen)) expect(s).toMatchObject({ caughtBy: [], fooled: 0 });
  });

  it('goes straight to the money when two play, as there is only one suspect', () => {
    const state = playUntil(createDerby(seats(2), 3), (s) => s.phase === 'accusing' || s.phase === 'payout');
    expect(state.phase).toBe('payout');
    expect(Object.values(state.history[0].hunchPay)).toEqual([0, 0]);
  });
});

describe('Foamhead Derby: whole games', () => {
  it.each([2, 3, 4, 5, 6, 7, 8])('plays %i computer players to the end with legal moves only', (n) => {
    for (const seed of [n, n * 101]) {
      const end = playUntil(createDerby(seats(n), seed), (s) => s.phase === 'game_over');
      expect(end.history).toHaveLength(3);
      expect(end.history.map((h) => h.double)).toEqual([false, false, true]);
      for (const h of end.history) {
        expect(h.first && h.second && h.first !== h.second).toBeTruthy();
        expect(h.sneaks).toHaveLength(n * tricksToSneak(n));
        for (const p of end.players) {
          expect(h.cashAfter[p.id]).toBe(Math.max(0, h.cashBefore[p.id] + winnings(h, p.id)));
        }
      }
      const top = Math.max(...end.players.map((p) => p.cash));
      expect(end.winners).toEqual(end.players.filter((p) => p.cash === top).map((p) => p.id));
      for (const p of end.players) {
        const mine = end.awards.filter((a) => a.playerId === p.id).length;
        expect(mine === 1 || mine === 2).toBe(true);
      }
      // A prize for a record goes to whoever holds it.
      for (const [id, score] of [['detective', 'caught'], ['pokerface', 'fooled']] as const) {
        const tally = (playerId: string) => cheatTally(end.history, playerId)[score];
        const award = end.awards.find((a) => a.id === id);
        if (award) expect(tally(award.playerId)).toBe(Math.max(...end.players.map((p) => tally(p.id))));
      }
      expect(giveAwards(end)).toEqual(end.awards);
    }
  });

  it('replays the same game from the same seed, through JSON', () => {
    const run = (viaJson: boolean) => {
      let state = createDerby(seats(5), 777);
      const moves: DerbyAction[] = [];
      while (state.phase !== 'game_over') {
        const action = nextMove(state)!;
        moves.push(action);
        state = applyDerby(viaJson ? JSON.parse(JSON.stringify(state)) : state, action);
      }
      return { state, moves };
    };
    expect(run(true)).toEqual(run(false));
  });

  it('records beats that end on the board they led to', () => {
    let state = playUntil(createDerby(seats(6), 31), (s) => s.phase === 'racing');
    while (state.phase === 'racing') {
      state = applyDerby(state, { type: 'FLIP', playerId: state.flipper });
      const flip = state.recent[state.recent.length - 1];
      const shown = flip.beats.reduce((board, beat) => ({ ...board, ...beat.after }), flip.before);
      expect(shown).toEqual(state.runners);
      expect(describeFlip(flip)).not.toMatch(/undefined|: \.|runs 0 /);
      expect(state.recent.length).toBeLessThanOrEqual(4);
    }
    expect(state.phase).toBe('accusing');
  });

  it('plays for somebody who has left until they are back', () => {
    const start = createDerby(seats(4, 2), 15);
    let state = applyDerby(start, { type: 'STAND_IN', playerId: 'p1' });
    expect(getPlayer(state, 'p1')).toMatchObject({ isAi: true, sub: true, cash: getPlayer(start, 'p1')!.cash });
    expect(applyDerby(state, { type: 'STAND_IN', playerId: 'p1' })).toBe(state);
    expect(applyDerby(state, { type: 'STAND_IN', playerId: 'p3' })).toBe(state);
    expect(applyDerby(state, { type: 'BACK', playerId: 'p2' })).toBe(state);
    // Nobody waits for them, not even for the next race.
    state = playUntil(state, (s) => s.phase === 'payout');
    expect(waitingFor(state)).toEqual(['p2']);
    expect(state.log.some((l) => l.text.startsWith('The computer, playing for P1, bets on '))).toBe(true);
    const back = applyDerby(state, { type: 'BACK', playerId: 'p1' });
    expect(getPlayer(back, 'p1')).toMatchObject({ isAi: false, cash: getPlayer(state, 'p1')!.cash });
    expect('sub' in getPlayer(back, 'p1')!).toBe(false);
    const next = applyDerby(back, { type: 'READY', playerId: 'p2' });
    expect(next).toMatchObject({ phase: 'betting', race: 2 });
    expect(waitingFor(playUntil(next, (s) => s.phase === 'payout'))).toEqual(['p1', 'p2']);
  });

  it('does not hold up the money when the last one everybody waits for has left', () => {
    const state = playUntil(createDerby(seats(4, 2), 12), (s) => s.phase === 'payout');
    const one = applyDerby(state, { type: 'READY', playerId: 'p1' });
    expect(applyDerby(one, { type: 'STAND_IN', playerId: 'p2' })).toMatchObject({ phase: 'betting', race: 2 });
  });

  it('counts a vote for another match as being back', () => {
    let state = applyDerby(createDerby(seats(4, 2), 12), { type: 'STAND_IN', playerId: 'p1' });
    while (state.phase !== 'game_over') state = applyDerby(state, state.phase === 'payout' ? { type: 'NEXT_RACE' } : nextMove(state)!);
    expect(state.players.map((p) => p.ready)).toEqual([true, false, true, true]);
    const again = applyDerby(state, { type: 'AGAIN', playerId: 'p1' });
    expect(getPlayer(again, 'p1')).toMatchObject({ isAi: false, ready: true });
    expect(applyDerby(again, { type: 'AGAIN', playerId: 'p1' })).toBe(again);
  });

  it('waits for every person before the next race, and the host can move on', () => {
    const state = playUntil(createDerby(seats(4, 2), 12), (s) => s.phase === 'payout');
    expect(waitingFor(state)).toEqual(['p1', 'p2']);
    const one = applyDerby(state, { type: 'READY', playerId: 'p1' });
    expect(one.phase).toBe('payout');
    expect(applyDerby(one, { type: 'READY', playerId: 'p2' })).toMatchObject({ phase: 'betting', race: 2 });
    expect(applyDerby(state, { type: 'NEXT_RACE' })).toMatchObject({ phase: 'betting', race: 2 });
  });

  it('asks every person after the last race whether they want another game', () => {
    const early = playUntil(createDerby(seats(4, 2), 12), (s) => s.phase === 'payout');
    expect(applyDerby(early, { type: 'AGAIN', playerId: 'p1' })).toBe(early);
    let state = createDerby(seats(4, 2), 12);
    while (state.phase !== 'game_over') state = applyDerby(state, state.phase === 'payout' ? { type: 'NEXT_RACE' } : nextMove(state)!);
    expect(state.players.map((p) => p.ready)).toEqual([false, false, true, true]);
    const one = applyDerby(state, { type: 'AGAIN', playerId: 'p1' });
    expect(one.players.map((p) => p.ready)).toEqual([true, false, true, true]);
    expect(applyDerby(one, { type: 'AGAIN', playerId: 'p1' })).toBe(one);
    expect(one).toMatchObject({ phase: 'game_over', winners: state.winners });
  });
});

describe('Foamhead Derby: fair odds', () => {
  const RACES = 4000;
  const { next } = createSeededRng(2024);
  const pick = <T,>(from: readonly T[]) => from[Math.floor(next() * from.length)];
  const tricks = trickCards();
  const ends = Array.from({ length: RACES }, () => {
    const good = pick(MASCOT_IDS);
    const bad = pick(MASCOT_IDS.filter((id) => id !== good));
    const house = houseCards([{ mascot: good, good: true, line: 0 }, { mascot: bad, good: false, line: 0 }]);
    const sneaked = Array.from({ length: 6 }, () => pick(tricks));
    const end = playOut({ runners: freshRunners(), facts: freshFacts(), flips: 0 }, stackDeck<Pick<RaceCard, 'move' | 'who' | 'steps'>>(house, sneaked, next), [], next);
    return { ...end, good, bad };
  });
  const share = (from: typeof ends, test: (e: (typeof ends)[number]) => boolean) => from.filter(test).length / from.length;

  it.each([...MASCOT_IDS])('gives %s a real chance, and no mascot a sure thing', (id) => {
    const wins = share(ends, (e) => e.first === id);
    const seconds = share(ends, (e) => e.second === id);
    expect(wins).toBeGreaterThan(0.18);
    expect(wins).toBeLessThan(0.32);
    const [first, second] = SLIP_TIERS[0];
    const best = wins * first + seconds * second - (1 - wins - seconds) * 2;
    expect(best).toBeGreaterThan(1.5);
    expect(best).toBeLessThan(4);
  });

  it.each([...MASCOT_IDS])('makes a rumor about %s worth listening to, and never the whole story', (id) => {
    const [up, down] = [share(ends.filter((e) => e.good === id), (e) => e.first === id), share(ends.filter((e) => e.bad === id), (e) => e.first === id)];
    expect(up).toBeGreaterThan(down + 0.05);
    expect(up).toBeLessThan(0.42);
    expect(down).toBeGreaterThan(0.13);
  });

  it.each(LONG_SHOT_IDS)('prices the %s long shot as a bet worth taking, and tells the truth about its odds', (id) => {
    const chance = share(ends, (e) => e.hits.includes(id));
    const { pays } = LONG_SHOTS[id];
    const value = chance * pays - (1 - chance) * 2;
    expect(value).toBeGreaterThan(0.4);
    expect(value).toBeLessThan(3);
    expect(Math.abs(100 * chance - LONG_SHOTS[id].chance)).toBeLessThan(5);
  });

  it('tells the truth about the chances on the betting slips', () => {
    for (const good of MASCOT_IDS) {
      for (const bad of MASCOT_IDS.filter((id) => id !== good)) {
        const news: Rumor[] = [{ mascot: good, good: true, line: 0 }, { mascot: bad, good: false, line: 0 }];
        const firsts = Array.from({ length: 2500 }, () => playOut(
          { runners: freshRunners(), facts: freshFacts(), flips: 0 },
          stackDeck<Pick<RaceCard, 'move' | 'who' | 'steps'>>(houseCards(news), Array.from({ length: 5 }, () => pick(tricks)), next), [], next,
        ).first);
        const told = openingOdds(news);
        for (const id of MASCOT_IDS) {
          expect(Math.abs(told[id]! - (100 * firsts.filter((f) => f === id).length) / firsts.length), `${id} with good news about ${good}, bad news about ${bad}`).toBeLessThan(5);
        }
        expect(MASCOT_IDS.reduce((sum, id) => sum + told[id]!, 0)).toBe(100);
      }
    }
    expect(openingOdds([])).toEqual({});
  });

  it('shows whole percentages that always add up to 100', () => {
    expect(toPercent([1, 1, 1])).toEqual([34, 33, 33]);
    expect(toPercent([0, 0, 0, 0])).toEqual([0, 0, 0, 0]);
    for (let i = 0; i < 200; i++) expect(toPercent([next(), next(), next(), next()]).reduce((a, b) => a + b, 0)).toBe(100);
  });
});
