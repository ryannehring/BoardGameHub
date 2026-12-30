import { describe, expect, it } from 'vitest';
import { choicesOf } from './components/ArnakSetup';
import { ASSISTANTS, SITE_TILES } from './data/board';
import { ARTIFACTS, ITEMS } from './data/cards';
import { computerStep } from './engine/ai';
import {
  applyArnakAction,
  createArnakGame,
  digTargets,
  discoverTargets,
  findPayment,
  freeSpaces,
  placedArchaeologists,
  researchOptions,
  type NewPlayerSpec,
} from './engine/arnakEngine';
import { clone } from './engine/core';
import { campHelps, whyCardDoesNothing, whyNothing, whyNotResearch, whyNotTemple } from './engine/hints';
import { actionsNow, targetsOf } from './engine/targets';
import { describeEffects, describeTravel, either } from './engine/words';
import { finalRows } from './finalRows';
import { ARNAK_GUIDE, ARNAK_TV_CARDS } from './guide';
import { newsFor, nowLine, roundText, sceneText, turnStories } from './story';
import type { AnswerValue, ArnakAction, ArnakState, BoardSide, Effect } from './types';

const PEOPLE: NewPlayerSpec[] = [
  { name: 'Ana', color: 'red', isAi: false },
  { name: 'Ben', color: 'blue', isAi: false },
  { name: 'Cleo', color: 'yellow', isAi: false },
  { name: 'Dan', color: 'green', isAi: false },
];

const game = (n = 2, seed = 7, isAi = false, side: BoardSide = 'bird'): ArnakState =>
  createArnakGame({ players: PEOPLE.slice(0, n).map((p) => ({ ...p, isAi })), seed, side, soloDifficulty: 2 });

function act(s: ArnakState, action: ArnakAction): ArnakState {
  const r = applyArnakAction(s, s.turn.player, action);
  expect(r.error).toBeUndefined();
  return r.state;
}
const answer = (s: ArnakState, value: AnswerValue) => act(s, { t: 'answer', value });
const newest = (s: ArnakState, me: number | null) => turnStories(s, me, 1)[0].text;

/** Ana, with the given cards in her hand and plenty of everything. */
function ready(cards: string[] = [], n = 2): ArnakState {
  const s = game(n);
  s.players[0].res = { coin: 9, compass: 9, tablet: 9, arrowhead: 9, jewel: 9 };
  s.players[0].hand = cards.map((id, i) => ({ uid: `x${i}`, id }));
  return s;
}

describe('somebody is away', () => {
  it('lets the computer finish the turn of a person, in the middle of a choice, and gives the seat back', () => {
    let s = act(ready(['axe']), { t: 'playCard', uid: 'x0' });
    expect(s.pending?.type).toBe('selectCard');
    expect(computerStep(s)).toBe(s);
    s = act(s, { t: 'standIn', player: 0, on: true });
    expect(s.players[0]).toMatchObject({ isAi: true, standIn: true });
    expect(s.pending?.type).toBe('selectCard');
    for (let i = 0; i < 40 && s.turn.player === 0; i++) s = computerStep(s);
    expect(s.turn.player).toBe(1);
    // Ana takes over again while it is somebody else's turn.
    s = act(s, { t: 'standIn', player: 0, on: false });
    expect(s.players[0].isAi).toBe(false);
    expect(s.players[0]).not.toHaveProperty('standIn');
  });

  it('refuses what makes no sense', () => {
    const s = game(2);
    s.players[1].isAi = true;
    const refused = (action: ArnakAction, state = s) => applyArnakAction(state, 0, action).error;
    expect(refused({ t: 'standIn', player: 1, on: true })).toBeTruthy();
    expect(refused({ t: 'standIn', player: 1, on: false })).toBeTruthy();
    expect(refused({ t: 'standIn', player: 0, on: false })).toBeTruthy();
    expect(refused({ t: 'standIn', player: 5, on: true })).toBeTruthy();
    expect(refused({ t: 'standIn', player: 0, on: true }, { ...s, gameOver: true })).toBeTruthy();
    expect(refused({ t: 'standIn', player: 0, on: true })).toBeUndefined();
  });

  it('lets somebody who comes late go on for a computer player', () => {
    const s = game(3);
    s.players[1].isAi = true;
    const after = act(s, { t: 'takeOver', player: 1, name: 'ana' });
    // There is an Ana already.
    expect(after.players[1]).toMatchObject({ isAi: false, name: 'ana 2' });
    expect(applyArnakAction(after, 0, { t: 'takeOver', player: 1, name: 'Eve' }).error).toBeTruthy();
    expect(applyArnakAction(after, 0, { t: 'takeOver', player: 2, name: 'Eve' }).error).toBeTruthy();
  });
});

it('goes on with a match that was saved before turns were counted', () => {
  let s = JSON.parse(JSON.stringify(game(2, 5, true))) as ArnakState;
  delete s.turnNo;
  s.log = [{ n: 1, player: null, text: 'Round I begins.' }, { n: 2, player: 0, text: 'Ana gains 2 coins.' }];
  s.board.sites[0].spaces[0] = { player: 0 };
  expect(turnStories(s, 0, 2).map((t) => t.text)).toEqual(['Ana gains 2 coins.', 'Round I begins.']);
  for (let i = 0; i < 400 && s.round < 2; i++) s = computerStep(s);
  expect(s.round).toBe(2);
  expect(newest(s, null)).toBeTruthy();
}, 60_000);

describe('what the table is told', () => {
  it('sums up a turn in one line, with "You" for the player', () => {
    let s = ready(['exploration-car', 'gold-pan', 'horse', 'exploration-ship']);
    s = act(s, { t: 'playCard', uid: 'x0' });
    expect(newest(s, null)).toBe('Ana played Exploration and got 1 compass.');
    s = act(s, { t: 'playCard', uid: 'x1' });
    s = act(s, { t: 'dig', site: 2, space: 0, pay: { cards: ['x3'], coinPlanes: 0, pool: [] } });
    expect(newest(s, 1)).toBe('Ana played Exploration (got 1 compass), played the Gold Pan (got 2 coins) and went to the Sea Tower (got 2 tablets).');
    expect(newest(s, 0)).toBe('You played Exploration (got 1 compass), played the Gold Pan (got 2 coins) and went to the Sea Tower (got 2 tablets).');
    expect(newsFor(s, 1, true)[0]).toBe('Ana played Exploration (got 1 compass), played the Gold Pan (got 2 coins) and went to the Sea Tower (got 2 tablets).');
    // Excludes the active player's own in-progress turn from "since your last turn".
    expect(newsFor(s, 0, true)).toEqual(['Round 1 began. You start.']);
    s = act(s, { t: 'endTurn' });
    s = act(s, { t: 'pass' });
    expect(turnStories(s, 0, 2).map((t) => t.text)).toEqual(['Ben passed.', 'You played Exploration (got 1 compass), played the Gold Pan (got 2 coins) and went to the Sea Tower (got 2 tablets).']);
  });

  it('keeps gains with the action that produced them on multi-step turns', () => {
    let s = ready(['exploration-car', 'exploration-ship']);
    s.board.sites[5].idols = ['coin'];
    s.board.siteStacks[1].unshift('s1806');
    s.board.guardianStack.unshift('g1303');
    s = act(s, { t: 'playCard', uid: 'x0' });
    s = act(s, { t: 'playCard', uid: 'x1' });
    s.players[0].res.compass = 3;
    s = act(s, { t: 'discover', site: 5, pay: { cards: [], coinPlanes: 2, pool: [] } });
    expect(newest(s, 1)).toBe('Ana played Exploration twice (got 2 compasses) and discovered a level-1 site (got 1 idol, 1 coin and 1 jewel). The Ruby Phoenix woke up.');

    let t = ready(['funding-car']);
    t.players[0].res.coin = 0;
    t.board.cardRow[2] = 'gold-pan';
    t = act(t, { t: 'playCard', uid: 'x0' });
    t = act(t, { t: 'buy', slot: 2 });
    expect(newest(t, 0)).toBe('You played Funding (got 1 coin) and bought the Gold Pan for 1 coin.');
    expect(newsFor(t, 0, true)).toEqual(['Round 1 began. You start.']);
  });

  it('never tells the seed', () => {
    const s = game(2, 4242);
    expect(JSON.stringify(s.log)).not.toContain('4242');
  });

  it('tells what a discovery brought and woke up', () => {
    let s = ready(['exploration-car']);
    s.board.sites[5].idols = ['coin'];
    s.board.siteStacks[1].unshift('s1806');
    s.board.guardianStack.unshift('g1303');
    s = act(s, { t: 'discover', site: 5, pay: { cards: ['x0'], coinPlanes: 0, pool: [] } });
    expect(s.lastCutscene).toMatchObject({ kind: 'guardian_awaken', player: 0, tile: 's1806', idols: ['coin'], guardianId: 'g1303' });
    expect(newest(s, 1)).toBe('Ana discovered a level-1 site and got 1 idol, 1 coin and 1 jewel. The Ruby Phoenix woke up.');
    const scene = sceneText(s, s.lastCutscene!, 0);
    expect(scene.title).toBe('You discovered a site');
    expect(scene.text).toBe('Idol: 3 points, and 1 coin. Site: 1 jewel. The Ruby Phoenix woke up. Overcome it for 5 points. If you are still beside it when the round ends, you get a Fear card.');
    expect(sceneText(s, s.lastCutscene!, 1).text).toContain('If Ana is still beside it when the round ends, that gives a Fear card.');
  });

  it('shows the arrival at the Lost Temple with its points', () => {
    const s = ready();
    s.players[0].glass = 'r7L';
    s.board.templeArrivals = 1;
    const after = act(s, { t: 'research', token: 'glass', dest: 'temple' });
    expect(after.lastCutscene).toMatchObject({ kind: 'lost_temple', player: 0, place: 1, templePoints: 21 });
    expect(sceneText(after, after.lastCutscene!, 1)).toEqual({ title: 'Ana reached the Lost Temple', text: 'That is worth 21 points. Whoever comes next gets 20.' });
  });

  it('explains what changed with a new round', () => {
    let s = game(3, 21);
    const [artifact, item] = s.board.cardRow;
    Object.assign(s.board.sites[5], { tile: 's1806', guardian: 'g1302' });
    s.board.sites[5].spaces[0] = { player: 1 };
    s = act(act(act(s, { t: 'pass' }), { t: 'pass' }), { t: 'pass' });
    expect(s.roundNote).toEqual({ round: 2, fear: [{ player: 1, guardian: 'g1302' }], gone: [artifact, item], start: 1 });
    expect(roundText(s, 1).title).toBe('Round 2 of 5');
    expect(roundText(s, 1).text).toMatch(/^You stood beside a guardian and got Fear\. .* You start\.$/);
    expect(roundText(s, 0).text).toContain('Ben starts.');
    s.round = 5;
    s = act(act(act(s, { t: 'pass' }), { t: 'pass' }), { t: 'pass' });
    expect(s.gameOver).toBe(true);
    expect(s.roundNote).toMatchObject({ round: 6, gone: [], start: null });
  });

  it('says whose turn it is and what to do', () => {
    let s = game(3);
    expect(nowLine(s, 0, true)).toMatch(/^Your turn: go to a site/);
    expect(nowLine(s, 0, true)).toMatch(/ or pass\.$/);
    expect(nowLine(s, 1, false)).toBe('Ana is choosing an action. You are next.');
    expect(nowLine(s, 2, false)).toBe('Ana is choosing an action.');
    s = act(s, { t: 'pass' });
    expect(nowLine(s, 0, false)).toBe('You are done for this round. Ben is choosing an action.');
  });
});

describe('the line of the player whose turn it is', () => {
  it('names only what is possible now', () => {
    const s = ready();
    const p = s.players[0];
    const poor = { coin: 0, compass: 0, tablet: 0, arrowhead: 0, jewel: 0 };
    p.res = { ...poor };
    expect(actionsNow(s)).toEqual([]);
    expect(nowLine(s, 0, true)).toBe('Your turn: nothing is left to do but pass.');
    p.hand = [{ uid: 'f', id: 'fear' }];
    expect(nowLine(s, 0, true)).toBe('Your turn: go to a site or pass.');
    s.board.cardRow[0] = null;
    s.board.cardRow[1] = 'rough-map';
    p.res = { ...poor, coin: 1, jewel: 1 };
    expect(nowLine(s, 0, true)).toBe('Your turn: go to a site, buy a card, research, or pass.');
    s.round = 5;
    expect(nowLine(s, 0, true)).toBe('Last round, your turn: go to a site, buy a card, research, or pass.');
    // The Quartermaster is the one assistant who takes the action.
    s.round = 1;
    p.assistants = [{ id: 'a609', gold: false, exhausted: false }];
    expect(nowLine(s, 0, true)).toBe('Your turn: go to a site, buy a card, research, use your assistant, or pass.');
    s.turn.mainDone = true;
    expect(campHelps(s, 0)).toBe(false);
    expect(nowLine(s, 0, true)).toBe('Action done. Tap End Turn.');
    p.assistants.push({ id: 'a611', gold: false, exhausted: false });
    expect(campHelps(s, 0)).toBe(true);
    expect(nowLine(s, 0, true)).toBe('Action done. What still glows is free to use. Then tap End Turn.');
  });
});

describe('an archaeologist that moves', () => {
  it('stays the same piece', () => {
    let s = ready(['pathfinder-s-sandals', 'exploration-car', 'exploration-ship']);
    s = act(s, { t: 'dig', site: 0, space: 0, pay: { cards: ['x1'], coinPlanes: 0, pool: [] } });
    s.turn.mainDone = false;
    s = act(s, { t: 'dig', site: 1, space: 0, pay: { cards: ['x2'], coinPlanes: 0, pool: [] } });
    expect(s.board.sites[1].spaces[0]).toEqual({ player: 0, n: 2 });
    s.turn.mainDone = false;
    s = act(s, { t: 'playCard', uid: 'x0' });
    s = answer(s, { kind: 'relocate', fromSite: 0, fromSpace: 0, toSite: 3, toSpace: 0 });
    expect(s.board.sites[3].spaces[0]).toEqual({ player: 0, n: 1 });
    expect(s.board.sites[0].spaces[0]).toBeNull();
  });
});

describe('effects in words', () => {
  it('reads like the second half of a sentence', () => {
    expect(describeEffects([{ k: 'gain', r: { coin: 1 } }, { k: 'draw', n: 1 }, { k: 'gain', r: { coin: 1, tablet: 2 } }])).toBe('draw 1 card and gain 2 coins and 2 tablets');
    expect(describeEffects([{ k: 'fear' }, { k: 'gain', r: { tablet: 1, jewel: 1 } }])).toBe('gain a Fear card, 1 tablet and 1 jewel');
    expect(describeTravel(['car', 'car', 'plane'])).toBe('2 cars and a plane');
  });

  it('joins the choices of an assistant to one sentence', () => {
    expect(either(['Gain a coin', 'A plane for a way'])).toBe('Gain a coin or a plane for a way');
    for (const a of ASSISTANTS) for (const side of [a.silver, a.gold]) expect(either(side.labels)).not.toMatch(/ or [A-Z]/);
  });

  it('has words for every reward and for all that a price can buy', () => {
    const bought = (effects: Effect[]): Effect[][] => effects.flatMap((e) =>
      e.k === 'pay' || e.k === 'payTravel' || (e.k === 'useUp' && e.then.length) ? [e.then, ...bought(e.then)] : e.k === 'choose' ? e.options.flatMap(bought) : []);
    const all = [...SITE_TILES.map((t) => t.effect), ...[...ITEMS, ...ARTIFACTS].flatMap((c) => bought(c.effect))];
    for (const effects of all) for (const e of effects) expect(describeEffects([e]), JSON.stringify(e)).toMatch(/^[a-z]+ .+[a-z]$/);
  });
});

describe('a tap that would give nothing', () => {
  it('is explained for the cards that beginners waste', () => {
    const why = (id: string, change: (s: ArnakState) => void = () => {}) => {
      const s = ready([id]);
      change(s);
      return whyCardDoesNothing(s, 0, 'x0');
    };
    expect(why('trowel')).toBeNull();
    expect(why('trowel', (s) => (s.players[0].res.compass = 0))).toBe('You need 1 compass for this.');
    expect(why('bear-trap')).toBe('There is no guardian you can reach.');
    expect(why('revolver')).toBe('There is no guardian beside your archaeologists.');
    expect(why('parrot')).toBe('You have no other card in your hand to use up.');
    expect(why('brush')).toBe('You have no idol yet.');
    // The tablet pays for the artifact, so it is not there to be swapped.
    expect(why('trader-s-coins', (s) => (s.players[0].res = { coin: 0, compass: 0, tablet: 1, arrowhead: 0, jewel: 0 }))).toBeNull();
    expect(why('stone-key')).toBe('You have no idol in a slot yet.');
  });

  it('knows when travel is no use any more', () => {
    const s = ready();
    const plane: Effect[] = [{ k: 'travel', icons: ['plane'] }];
    expect(whyNothing(s, 0, plane)).toBeNull();
    s.turn.mainDone = true;
    expect(whyNothing(s, 0, plane)).toMatch(/no way left to pay/);
    s.players[0].assistants = [{ id: 'a602', gold: false, exhausted: false }];
    expect(whyNothing(s, 0, plane)).toBeNull();

    const out = ready();
    out.board.sites[0].spaces[0] = { player: 0, n: 1 };
    out.board.sites[1].spaces[0] = { player: 0, n: 1 };
    expect(whyNothing(out, 0, plane)).toBe('Both of your archaeologists are out already, so there is no way left to pay.');
    // It still pays to overcome a guardian beside one of them.
    out.board.sites[1].guardian = 'g1306';
    expect(whyNothing(out, 0, plane)).toBeNull();
  });

  /** Tries every answer to see whether anything comes of it. */
  function helps(s: ArnakState, me: number, told: number): boolean {
    if ((s.log[s.log.length - 1]?.n ?? 0) > told) return true;
    const pend = s.pending;
    if (!pend || s.turn.player !== me) return false;
    const p = s.players[me];
    const pays = (cost: Parameters<typeof findPayment>[2], off: Parameters<typeof findPayment>[3] = []) => findPayment(s, p, cost, off);
    const off = pend.type === 'arch' ? pend.travelDiscount : [];
    const sites = [
      ...digTargets(s).map((d) => ({ site: d.site, space: d.space, pay: pays(d.cost, off) })),
      ...discoverTargets(s).map((d) => ({ site: d.site, pay: pays(d.cost, off) })),
    ].flatMap((x): AnswerValue[] => (x.pay ? [{ kind: 'site', ...x, pay: x.pay }] : []));
    const answers: AnswerValue[] = [
      ...Array.from({ length: 8 }, (_, index) => index).flatMap((index): AnswerValue[] => [
        { kind: 'option', index },
        { kind: 'assistant', index },
        { kind: 'buy', slot: index },
        ...[0, 1].map((discount): AnswerValue => ({ kind: 'temple', stack: index, discount })),
      ]),
      { kind: 'buy', slot: 'top' },
      ...[...p.hand, ...p.play, ...(pend.type === 'selectCard' ? pend.drawn ?? [] : [])].map((c): AnswerValue => ({ kind: 'card', uid: c.uid })),
      ...s.board.sites.map((x): AnswerValue => ({ kind: 'site', site: x.index })),
      ...sites,
      ...researchOptions(s, p).flatMap((o) => [0, 1].map((discount): AnswerValue => ({ kind: 'research', token: o.token, dest: o.dest, discount }))),
      ...placedArchaeologists(s, me).flatMap((a) => s.board.sites.flatMap((x): AnswerValue[] => [
        { kind: 'moveGuardian', fromSite: a.site, toSite: x.index },
        ...freeSpaces(x).map((toSpace): AnswerValue => ({ kind: 'relocate', fromSite: a.site, fromSpace: a.space, toSite: x.index, toSpace })),
      ])),
    ];
    if (pend.type === 'payTravel') { const pay = pays(pend.icons); if (pay) answers.push({ kind: 'pay', pay }); }
    return answers.some((value) => {
      const r = applyArnakAction(s, me, { t: 'answer', value });
      return !r.error && helps(r.state, me, told);
    });
  }

  it.each(['bird', 'snake'] as const)('says so exactly when nothing can come of a card (%s)', (side) => {
    const seen = { useful: 0, useless: 0 };
    const all = [...ITEMS, ...ARTIFACTS];
    let s = game(2, 3, true, side);
    for (let i = 0; !s.gameOver && i < 400; i++) {
      if (!s.pending && i % 3 === 0) {
        const me = s.turn.player;
        // Any card could be in the hand by now.
        for (const def of [i * 7, i * 7 + 19, i * 7 + 38].map((k) => all[k % all.length])) {
          const t = JSON.parse(JSON.stringify(s)) as ArnakState;
          t.players[me].hand.push({ uid: 'try', id: def.id });
          t.turn.mainDone = t.turn.mainDone && def.free;
          const r = applyArnakAction(t, me, { t: 'playCard', uid: 'try' });
          if (r.error) continue;
          const why = whyCardDoesNothing(t, me, 'try');
          const useful = helps(r.state, me, t.log[t.log.length - 1].n + 1);
          expect(why === null, `${def.name}: ${why} (step ${i})`).toBe(useful);
          seen[useful ? 'useful' : 'useless']++;
        }
      }
      s = computerStep(s);
    }
    expect(seen.useful).toBeGreaterThan(20);
    expect(seen.useless).toBeGreaterThan(5);
  }, 120_000);
});

describe('the final count', () => {
  it('adds up to the score of everybody, and names the winner', () => {
    let s = game(2, 11, true);
    for (let i = 0; i < 3000 && !s.gameOver; i++) s = computerStep(s);
    expect(s.gameOver).toBe(true);
    const { players, rows, winners } = finalRows(s, 0);
    players.forEach((p, i) => expect(rows.reduce((sum, r) => sum + r.points[p.id], 0)).toBe(s.finalScores![i].total));
    expect(winners).toEqual(s.winners.map((i) => s.players[i].id));
    const most = Math.max(...s.finalScores!.map((f) => f.total));
    for (const i of s.winners) expect(s.finalScores![i].total).toBe(most);
  }, 120_000);

  it('says why somebody wins with as many points as another', () => {
    const s = game(2);
    const score = { research: 10, temple: 0, idols: 9, guardians: 5, cards: 6, fear: 0, total: 30 };
    s.gameOver = true;
    s.finalScores = [score, score];
    s.winners = [1];
    s.players[1].templeOrder = 0;
    expect(finalRows(s, null).reason).toBe('Ana has as many, but Ben reached the Lost Temple first');
    expect(finalRows(s, 0).reason).toBe('You have as many, but Ben reached the Lost Temple first');
    expect(finalRows(s, 1).reason).toBe('Ana has as many, but you reached the Lost Temple first');
    s.players[1].templeOrder = null;
    s.finalScores = [{ ...score, research: 9, idols: 10 }, score];
    expect(finalRows(s, null).reason).toBe('Ana has as many, but Ben got more points for research');
    s.finalScores = [{ ...score, total: 20 }, score];
    expect(finalRows(s, null).reason).toBeUndefined();
  });

  it('reports exact counts when a player stands beside multiple guardians at the end of round 5', () => {
    const s = game(2);
    s.gameOver = true;
    s.roundNote = { round: 6, fear: [{ player: 0, guardian: 'g1302' }, { player: 0, guardian: 'g1303' }], gone: [], start: null };
    expect(finalRows(s, 0).rows.find((r) => r.label === 'Fear')?.note).toContain('You got 2 just now, beside a guardian');
    s.roundNote = { round: 6, fear: [{ player: 0, guardian: 'g1302' }, { player: 0, guardian: 'g1303' }, { player: 1, guardian: 'g1304' }], gone: [], start: null };
    expect(finalRows(s, 0).rows.find((r) => r.label === 'Fear')?.note).toContain('You (2) and Ben (1) got Fear just now, beside a guardian');
  });
});

describe('pending research discounts', () => {
  it('only glows affordable research steps and temple tiles and explains the closest discount shortfall', () => {
    const s = ready();
    const p = s.players[0];
    p.res = { coin: 0, compass: 0, tablet: 0, arrowhead: 0, jewel: 0 };
    s.pending = { type: 'research', discounts: [{ arrowhead: 1 }, { tablet: 2 }], free: false };
    expect(targetsOf(s).research).toEqual([]);
    // r1L costs 1 compass + 1 arrowhead: -1 arrowhead leaves only 1 compass (only glass can move ahead from start).
    expect(whyNotResearch(s, 'r1L')).toBe('You still need 1 compass.');
    p.res.compass = 1;
    expect(targetsOf(s).research?.map((o) => o.dest)).toEqual(['r1L']);
    expect(whyNotResearch(s, 'r1L')).toBeNull();
    // On Snake Temple, r1L costs 1 compass + 2 tablets: must choose secondary discount (-2 tablets) over -1 arrowhead.
    const snake = game(2, 7, false, 'snake');
    snake.players[0].res = { coin: 0, compass: 0, tablet: 0, arrowhead: 0, jewel: 0 };
    snake.pending = { type: 'research', discounts: [{ arrowhead: 1 }, { tablet: 2 }], free: false };
    expect(whyNotResearch(snake, 'r1L')).toBe('You still need 1 compass.');
    // Temple stack 3 on Bird costs 1 coin + 2 tablets: filter by discount affordability and report closest shortfall.
    p.glass = 'temple';
    p.res = { coin: 0, compass: 0, tablet: 0, arrowhead: 0, jewel: 0 };
    expect(targetsOf(s).temple).toEqual([]);
    expect(whyNotTemple(s, 3)).toBe('You still need 1 coin.');
    p.res.coin = 1;
    expect(targetsOf(s).temple).toEqual([3]);
    expect(whyNotTemple(s, 3)).toBeNull();
  });
});

describe('the next match on this device', () => {
  it('starts with the choices of the last one', () => {
    const shared = createArnakGame({ players: [PEOPLE[3], PEOPLE[1]], seed: 3, side: 'snake', soloDifficulty: 2 });
    expect(choicesOf(shared)).toMatchObject({ way: 'device', side: 'snake', count: 2 });
    // Everybody keeps the color, and the two empty places get what is left.
    expect(choicesOf(shared).people!.map((p) => [p.name, p.color])).toEqual([['Dan', 'green'], ['Ben', 'blue'], ['', 'red'], ['', 'yellow']]);
    const computers = createArnakGame({ players: [PEOPLE[2], { ...PEOPLE[0], isAi: true }, { ...PEOPLE[1], isAi: true }], seed: 3, side: 'bird', soloDifficulty: 2 });
    expect(choicesOf(computers)).toEqual({ way: 'computer', side: 'bird', color: 'yellow', opponents: 2 });
    const alone = createArnakGame({ players: [PEOPLE[0]], seed: 3, side: 'bird', soloDifficulty: 4 });
    expect(choicesOf(alone)).toEqual({ way: 'alone', side: 'bird', color: 'red', redTiles: 4 });
  });
});

it('explains the game on the TV with the same cards, in fewer words', () => {
  ARNAK_TV_CARDS.forEach((card, i) => {
    expect(card.title).toBe(ARNAK_GUIDE.cards[i].title);
    expect(card.text.length).toBeLessThan(ARNAK_GUIDE.cards[i].text.length);
  });
});

it('copies a match so that nothing is shared with the old one', () => {
  const s = game(4, 5, true, 'snake');
  const copy = clone(s);
  expect(copy).toEqual(s);
  expect(computerStep(copy)).toEqual(computerStep(s));
  copy.players[0].hand.pop();
  copy.board.sites[0].spaces[0] = { player: 1, n: 1 };
  expect(s.players[0].hand).toHaveLength(5);
  expect(s.board.sites[0].spaces[0]).toBeNull();
});
