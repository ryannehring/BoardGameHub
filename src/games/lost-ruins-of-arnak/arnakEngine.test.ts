import { describe, expect, it } from 'vitest';
import { ARTIFACTS, ITEMS, cardDef } from './data/cards';
import { GUARDIANS, IDOL_POOL, SITE_TILES } from './data/board';
import {
  applyArnakAction,
  createArnakGame,
  findPayment,
  runRivalTurn,
  scorePlayer,
  scoreRival,
  travelCovers,
  soloOutcome,
} from './engine/arnakEngine';
import { chooseAiAction } from './engine/ai';
import type { ArnakState, PlayerColor } from './types';

const COLORS: PlayerColor[] = ['red', 'blue', 'yellow', 'green'];

function game(n: number, seed = 7, ai = false): ArnakState {
  return createArnakGame({
    players: Array.from({ length: n }, (_, i) => ({ name: `P${i + 1}`, color: COLORS[i], isAi: ai })),
    seed,
    soloDifficulty: 2,
  });
}

function act(state: ArnakState, action: Parameters<typeof applyArnakAction>[2]): ArnakState {
  const res = applyArnakAction(state, state.turn.player, action);
  if (res.error) throw new Error(res.error);
  return res.state;
}

describe('Arnak data', () => {
  it('has the full base-game component counts', () => {
    expect(ITEMS).toHaveLength(40);
    expect(ARTIFACTS).toHaveLength(35);
    expect(GUARDIANS).toHaveLength(15);
    expect(IDOL_POOL).toHaveLength(16);
    expect(SITE_TILES.filter((s) => s.level === 1)).toHaveLength(10);
    expect(SITE_TILES.filter((s) => s.level === 2)).toHaveLength(6);
  });
});

describe('travel payments', () => {
  it('follows the travel hierarchy', () => {
    expect(travelCovers(['car'], ['boot'])).toBe(true);
    expect(travelCovers(['ship'], ['car'])).toBe(false);
    expect(travelCovers(['plane'], ['ship'])).toBe(true);
    expect(travelCovers(['car', 'car'], ['car', 'car'])).toBe(true);
    expect(travelCovers(['car', 'ship'], ['car', 'car'])).toBe(false);
    expect(travelCovers(['boot', 'car'], ['boot', 'boot'])).toBe(true);
    expect(travelCovers(['car'], ['plane'])).toBe(false);
    expect(travelCovers(['plane', 'ship'], ['car', 'boot'])).toBe(true);
  });
});

describe('setup', () => {
  it('deals hands, card row, idols and blocks spaces by player count', () => {
    const s2 = game(2);
    expect(s2.players.every((p) => p.hand.length === 5 && p.deck.length === 1)).toBe(true);
    expect(s2.board.cardRow.every(Boolean)).toBe(true);
    expect(cardDef(s2.board.cardRow[0]!).kind).toBe('artifact');
    expect(s2.board.cardRow.slice(1).every((id) => cardDef(id!).kind === 'item')).toBe(true);
    expect(s2.board.sites.filter((s) => s.level === 0).every((s) => s.blocked[1])).toBe(true);
    expect(Object.keys(s2.board.researchBonus)).toHaveLength(7);
    expect(s2.board.lostTempleBonus).toHaveLength(2);
    expect(s2.players[0].res).toMatchObject({ coin: 2, compass: 0 });
    expect(s2.players[1].res).toMatchObject({ coin: 1, compass: 1 });

    const s4 = game(4);
    expect(s4.board.sites.filter((s) => s.level === 0).some((s) => s.blocked[1])).toBe(false);
    expect(Object.keys(s4.board.researchBonus)).toHaveLength(11);
    expect(s4.board.fearDeck).toBe(11);
    const idolsOnBoard = s4.board.sites.reduce((n, s) => n + s.idols.length, 0);
    expect(idolsOnBoard).toBe(16);
  });
});

describe('main actions', () => {
  it('digs at a level-0 site by spending a travel card', () => {
    let s = game(2, 11);
    const p = s.players[0];
    const pay = findPayment(s, p, ['boot'])!;
    expect(pay).toBeTruthy();
    s = act(s, { t: 'dig', site: 0, space: 0, pay });
    expect(s.players[0].res.coin).toBe(4);
    expect(s.players[0].hand).toHaveLength(4);
    expect(s.board.sites[0].spaces[0]).toEqual({ player: 0 });
    expect(() => act(s, { t: 'research', token: 'glass', dest: 'r1L' })).toThrow(/main action/);
    s = act(s, { t: 'endTurn' });
    expect(s.turn.player).toBe(1);
  });

  it('discovers a level-1 site: idol, site tile, guardian', () => {
    let s = game(2, 3);
    s.players[0].res.compass = 5;
    s.players[0].hand = [{ uid: 'x1', id: 'exploration-car' }];
    const before = s.board.guardianStack.length;
    s = act(s, { t: 'discover', site: 5, pay: { cards: ['x1'], coinPlanes: 0, pool: [] } });
    // compass reward idols or exile prompts might still be pending
    while (s.pending) s = act(s, { t: 'answer', value: { kind: 'skip' } });
    expect(s.players[0].idols).toBe(1);
    expect(s.board.sites[5].tile).toBeTruthy();
    expect(s.board.sites[5].guardian).toBeTruthy();
    expect(s.board.guardianStack.length).toBe(before - 1);
    expect(s.players[0].res.compass).toBeGreaterThanOrEqual(2);
  });

  it('researches, gains bonuses and recruits an assistant with the notebook', () => {
    let s = game(2, 5);
    const p = s.players[0];
    p.res = { coin: 5, compass: 5, tablet: 5, arrowhead: 5, jewel: 5 };
    s = act(s, { t: 'research', token: 'glass', dest: 'r1L' });
    expect(s.players[0].glass).toBe('r1L');
    expect(s.players[0].res.coin).toBe(6); // row reward
    s = act(s, { t: 'endTurn' });
    s = act(s, { t: 'pass' });
    expect(() => act(s, { t: 'research', token: 'book', dest: 'r2L' })).toThrow();
    s = act(s, { t: 'research', token: 'book', dest: 'r1L' });
    expect(s.pending?.type).toBe('pickAssistant');
    s = act(s, { t: 'answer', value: { kind: 'assistant', index: 0 } });
    expect(s.players[0].assistants).toHaveLength(1);
  });

  it('buys items to the bottom of the deck and artifacts into play', () => {
    let s = game(2, 9);
    s.players[0].res.coin = 10;
    s.players[0].res.compass = 10;
    const itemId = s.board.cardRow[1]!;
    s = act(s, { t: 'buy', slot: 1 });
    expect(s.players[0].deck[s.players[0].deck.length - 1].id).toBe(itemId);
    expect(s.board.cardRow[1]).toBeNull();
    s = act(s, { t: 'endTurn' });
    expect(s.board.cardRow[1]).toBeTruthy();
    s = act(s, { t: 'pass' });
    s.players[0].res.compass = 10;
    const artId = s.board.cardRow[0]!;
    s = act(s, { t: 'buy', slot: 0 });
    expect(s.players[0].play.some((c) => c.id === artId)).toBe(true);
    expect(s.pending?.type).toBe('artifactEffect');
  });

  it('ends the round: fear from guardians, card row advances, start player rotates', () => {
    let s = game(2, 21);
    s.board.sites[5].tile = 's1806';
    s.board.sites[5].guardian = 'g1302';
    s.board.sites[5].spaces[0] = { player: 0 };
    const countFear = (q: ArnakState) => [...q.players[0].deck, ...q.players[0].hand, ...q.players[0].play].filter((c) => c.id === 'fear').length;
    const fearBefore = countFear(s);
    s = act(s, { t: 'pass' });
    s = act(s, { t: 'pass' });
    expect(s.round).toBe(2);
    expect(s.turn.player).toBe(1);
    const fearAfter = countFear(s);
    expect(fearAfter).toBe(fearBefore + 1);
    expect(cardDef(s.board.cardRow[1]!).kind).toBe('artifact');
    expect(s.players.every((p) => p.hand.length >= 5)).toBe(true);
  });

  it('scores idols, guardians, cards and fear', () => {
    const s = game(2, 1);
    const p = s.players[0];
    p.idols = 2;
    p.idolSlots = [true, false, false, false];
    p.guardians = [{ id: 'g1301', boonUsed: true }];
    const sc = scorePlayer(p, s);
    expect(sc.idols).toBe(3 * 3 + 2 + 3 + 4);
    expect(sc.guardians).toBe(5);
    expect(sc.fear).toBe(-2);
  });

  it('breaks Solo Rival VP ties by Lost Temple arrival order (Rival wins if neither reached it)', () => {
    const setupSoloTie = (humanOrder: number | null, rivalOrder: number | null) => {
      const s = game(1, 31);
      s.round = 5;
      s.rivalTurn = false;
      s.rival!.stack = [];
      s.players[0].hand = [];
      s.players[0].deck = [];
      s.players[0].play = [];
      s.players[0].idolSlots = [true, true, true, true]; // 0 empty-slot VP
      s.players[0].idols = 0;
      s.players[0].guardians = [];
      s.players[0].templeTiles = [];
      s.players[0].fearTiles = 0;
      s.players[0].book = 'start';
      s.players[0].glass = humanOrder !== null ? 'temple' : 'start';
      s.players[0].templeOrder = humanOrder;

      s.rival!.cards = [];
      s.rival!.guardians = [];
      s.rival!.idolsUnique = [];
      s.rival!.idolsDupes = 0;
      s.rival!.templeTiles = [];
      s.rival!.glass = rivalOrder !== null ? 'temple' : 'start';
      s.rival!.templeOrder = rivalOrder;

      // Equalize total VP using templeTiles so total scores match cleanly
      const hBase = scorePlayer(s.players[0], s).total;
      const rBase = scoreRival(s)!.total;
      if (hBase < rBase) s.players[0].templeTiles.push(rBase - hBase);
      else if (rBase < hBase) s.rival!.templeTiles.push(hBase - rBase);
      expect(scorePlayer(s.players[0], s).total).toBe(scoreRival(s)!.total);

      return act(s, { t: 'pass' });
    };

    // Case 1: Neither reached the Lost Temple -> higher research score wins; equal research stays a tie (you share the win)
    const neither = setupSoloTie(null, null);
    expect(neither.gameOver).toBe(true);
    expect(neither.finalScores![0].total).toBe(neither.rivalScore!.total);
    const research = neither.finalScores![0].research - neither.rivalScore!.research;
    expect(neither.winners).toEqual(research < 0 ? [] : [0]);

    // Case 2: Human reached Lost Temple earlier (order 0 vs 1) -> Human wins tie
    const humanFirst = setupSoloTie(0, 1);
    expect(humanFirst.gameOver).toBe(true);
    expect(humanFirst.finalScores![0].total).toBe(humanFirst.rivalScore!.total);
    expect(humanFirst.winners).toEqual([0]);

    // Case 3: Rival reached Lost Temple earlier (order 0 vs 1) -> Rival wins tie
    const rivalFirst = setupSoloTie(1, 0);
    expect(rivalFirst.gameOver).toBe(true);
    expect(rivalFirst.finalScores![0].total).toBe(rivalFirst.rivalScore!.total);
    expect(rivalFirst.winners).toEqual([]);
  });
});

describe('solo tiebreak (rulebook: Lost Temple first, then research, else tied)', () => {
  const side = (total: number, research: number, templeOrder: number | null) => ({ total, research, templeOrder });
  it('more points wins outright', () => {
    expect(soloOutcome(side(40, 0, null), side(39, 30, 0))).toBe('won');
    expect(soloOutcome(side(39, 30, 0), side(40, 0, null))).toBe('lost');
  });
  it('a tie goes to whoever reached the Lost Temple first', () => {
    expect(soloOutcome(side(40, 0, 1), side(40, 30, 2))).toBe('won');
    expect(soloOutcome(side(40, 30, null), side(40, 0, 3))).toBe('lost');
  });
  it('without the Lost Temple, the higher research score wins the tie', () => {
    expect(soloOutcome(side(40, 12, null), side(40, 9, null))).toBe('won');
    expect(soloOutcome(side(40, 9, null), side(40, 12, null))).toBe('lost');
  });
  it('otherwise it stays a tie', () => {
    expect(soloOutcome(side(40, 9, null), side(40, 9, null))).toBe('tie');
  });
});

function playOut(state: ArnakState, maxSteps = 6000): ArnakState {
  let s = state;
  for (let step = 0; step < maxSteps && !s.gameOver; step++) {
    if (s.rivalTurn) {
      s = runRivalTurn(s);
      continue;
    }
    const a = chooseAiAction(s);
    const res = applyArnakAction(s, s.turn.player, a);
    if (res.error) {
      // Fall back to safe moves so a bad AI choice never stalls the game.
      const fb = s.pending
        ? applyArnakAction(s, s.turn.player, { t: 'answer', value: { kind: 'skip' } })
        : applyArnakAction(s, s.turn.player, s.turn.mainDone ? { t: 'endTurn' } : { t: 'pass' });
      if (fb.error) throw new Error(`AI stuck: ${res.error} / ${fb.error} (${JSON.stringify(a)})`);
      s = fb.state;
    } else s = res.state;
  }
  return s;
}

describe('AI self-play', () => {
  for (const n of [1, 2, 3, 4]) {
    it(`finishes a ${n}-player game`, () => {
      const end = playOut(game(n, 100 + n, true));
      expect(end.gameOver).toBe(true);
      expect(end.round).toBe(5);
      expect(end.finalScores).toHaveLength(n);
      for (const sc of end.finalScores!) expect(sc.total).toBeGreaterThan(5);
      if (n === 1) expect(end.rivalScore).toBeTruthy();
    }, 60000);
  }
});

describe('UI render smoke test', () => {
  it('renders setup screen and active match board without hook order errors', async () => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'sessionStorage', {
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
      configurable: true,
    });
    const React = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { LostRuinsOfArnakApp } = await import('./LostRuinsOfArnakApp');
    const { ArnakBoard } = await import('./components/ArnakBoard');
    const setupHtml = renderToStaticMarkup(
      React.createElement(LostRuinsOfArnakApp, {
        initialRoomCode: null,
        onBackHome: () => {},
      })
    );
    expect(setupHtml).toContain('Lost Ruins of Arnak');
    expect(setupHtml).toContain('Start Expedition');

    const boardHtml = renderToStaticMarkup(
      React.createElement(ArnakBoard, {
        state: game(2),
        targets: {},
        handlers: {},
      })
    );
    expect(boardHtml).toContain('arnak-board');
  });
});
