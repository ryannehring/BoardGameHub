import { describe, expect, it } from 'vitest';
import { SNAKE_RESEARCH, BOARD_LAYOUTS } from './boardLayout';
import { BOARD_SIDES, type BoardSideDef } from './data/board';
import { createSeededRng } from '../../hub/random';
import { chooseAiAction, quickAnswer } from './engine/ai';
import {
  applyArnakAction,
  createArnakGame,
  digTargets,
  discoverTargets,
  findPayment,
  researchOptions,
  runRivalTurn,
  scorePlayer,
  scoreRival,
  templeTileCost,
} from './engine/arnakEngine';
import { rivalTakeTurn } from './engine/rival';
import type { AnswerValue, ArnakAction, ArnakState, BoardSide, ResearchSpaceId } from './types';

const COLORS = ['red', 'blue', 'yellow', 'green'] as const;

function game(n: number, seed = 7, side: BoardSide = 'snake', ai = false): ArnakState {
  return createArnakGame({
    players: Array.from({ length: n }, (_, i) => ({ name: 'P' + (i + 1), color: COLORS[i], isAi: ai })),
    seed,
    soloDifficulty: 2,
    side,
  });
}

/** Player 1 ready to take a main action with plenty of everything. */
function ready(n = 2, seed = 7): ArnakState {
  const s = game(n, seed);
  s.rivalTurn = false;
  s.turn = { player: 0, mainDone: false, pool: [] };
  s.players[0].res = { coin: 9, compass: 9, tablet: 9, arrowhead: 9, jewel: 9 };
  s.board.researchBonus = {};
  return s;
}

function act(s: ArnakState, a: ArnakAction): ArnakState {
  const r = applyArnakAction(s, s.turn.player, a);
  expect(r.error).toBeUndefined();
  return r.state;
}

describe('Snake Temple setup', () => {
  it('deals one survivor per player (two in solo) and splits the rest 3 / 3 / remainder', () => {
    for (const [n, rescue, last] of [[1, 2, 4], [2, 2, 4], [3, 3, 3], [4, 4, 2]]) {
      const b = game(n).board;
      expect(b.rescueStack).toHaveLength(rescue);
      expect(b.assistantStacks.map((x) => x.length)).toEqual([3, 3, last]);
      expect(new Set([...b.rescueStack!, ...b.assistantStacks.flat()]).size).toBe(12);
    }
  });

  it('deals bonus tiles to the spaces marked for the player count', () => {
    const at2: ResearchSpaceId[] = ['r2L', 'r2R', 'r3L', 'r3R', 'r6L', 'r6R'];
    expect(Object.keys(game(2).board.researchBonus).sort()).toEqual([...at2].sort());
    expect(Object.keys(game(3).board.researchBonus).sort()).toEqual([...at2, 'r2M'].sort());
    expect(Object.keys(game(4).board.researchBonus).sort()).toEqual([...at2, 'r2M', 'r5L', 'r5R'].sort());
    expect(game(2).board.rowBonus!.map(Boolean)).toEqual([true, false, true]);
    expect(game(3).board.rowBonus!.map(Boolean)).toEqual([true, true, true]);
  });

  it('changes travel costs at exactly four sites', () => {
    const s = game(2);
    const costs = Object.fromEntries(discoverTargets(s).map((d) => [d.site, d.cost.join('+')]));
    expect([costs[10], costs[11], costs[14], costs[15]]).toEqual(['boot+boot', 'plane', 'boot+plane', 'car+ship']);
    const bird = game(2, 7, 'bird');
    const differing = discoverTargets(bird).filter((d) => d.cost.join('+') !== costs[d.site]).map((d) => d.site);
    expect(differing).toEqual([10, 11, 14, 15]);
    expect(digTargets(s)).toEqual(digTargets(bird));
  });

  it('leaves Bird Temple games as they were, including saves without a side', () => {
    const bird = game(3, 11, 'bird');
    const noSide = createArnakGame({ players: bird.players.map((p) => ({ name: p.name, color: p.color, isAi: false })), seed: 11, soloDifficulty: 2 });
    expect(bird).toEqual(noSide);
    expect(bird).not.toHaveProperty('boardSide');
    expect(bird.board).not.toHaveProperty('rescueStack');
    expect(bird.board).not.toHaveProperty('rowBonus');
  });
});

describe('both board sides are complete', () => {
  it.each(Object.values(BOARD_SIDES))('$name: every space leads one row up and is drawn on the track', (side: BoardSideDef) => {
    const drawn = BOARD_LAYOUTS[side.side].trackRows.flatMap((r) => r.spaces.map((id) => [id, r.row] as const));
    expect(drawn).toHaveLength(Object.keys(side.spaces).length - 2);
    for (const [id, row] of drawn) expect(side.spaces[id]!.row).toBe(row);
    for (const sp of Object.values(side.spaces)) {
      for (const next of sp.next) expect(side.spaces[next]!.row).toBe(sp.row + 1);
      if (sp.id !== 'start') expect(Object.values(side.spaces).some((o) => o.next.includes(sp.id))).toBe(true);
    }
  });

  it('snaps every printed bonus frame of the Snake track inside its parchment', () => {
    for (const sp of Object.values(SNAKE_RESEARCH)) {
      for (const f of [sp.bonus, sp.rescue, ...(sp.bonusRow ?? [])]) {
        if (!f) continue;
        expect(f.x).toBeGreaterThan(sp.paper!.x);
        expect(f.y).toBeGreaterThan(sp.paper!.y);
        expect(f.x + f.w).toBeLessThan(sp.paper!.x + sp.paper!.w);
        expect(f.y + f.h).toBeLessThan(sp.paper!.y + sp.paper!.h);
      }
    }
  });
});

describe('Snake Temple research', () => {
  it('follows the printed branches', () => {
    const s = ready();
    const p = s.players[0];
    const from = (id: ResearchSpaceId) => {
      p.glass = id;
      return researchOptions(s, p, 'glass').map((o) => o.dest);
    };
    expect(from('start')).toEqual(['r1L', 'r1R']);
    expect(from('r1L')).toEqual(['r2L', 'r2M']);
    expect(from('r1R')).toEqual(['r2M', 'r2R']);
    expect(from('r2M')).toEqual(['r3L', 'r3R']);
    expect(from('r3R')).toEqual(['r4']);
    expect(from('r4')).toEqual(['r5L', 'r5R']);
    expect(from('r5L')).toEqual(['r6L', 'r6R']);
    expect(from('r5R')).toEqual(['r6R']);
    expect(from('r7')).toEqual(['temple']);
  });

  it('charges the bridge and gives the row effect', () => {
    let s = act(ready(), { t: 'research', token: 'glass', dest: 'r1L' });
    expect(s.players[0].res).toMatchObject({ compass: 8, tablet: 7, coin: 10 });
    s.players[0].glass = 'r5R';
    s.turn.mainDone = false;
    const fears = s.board.fearDeck;
    s = act(s, { t: 'research', token: 'glass', dest: 'r6R' });
    expect(s.players[0].res).toMatchObject({ compass: 7, tablet: 4 });
    expect(s.board.fearDeck).toBe(fears - 1);
  });

  it('the rescue bridge takes an idol from the crates, never from a slot', () => {
    const s = ready();
    const p = s.players[0];
    p.glass = 'r3L';
    p.idolSlots[0] = true;
    expect(applyArnakAction(s, 0, { t: 'research', token: 'glass', dest: 'r4' }).error).toMatch(/idol/);
    p.idols = 1;
    const done = act(s, { t: 'research', token: 'glass', dest: 'r4' });
    expect(done.players[0].idols).toBe(0);
    expect(done.players[0].idolSlots[0]).toBe(true);
    expect(done.players[0].res).toEqual(p.res);
  });

  it('lets the glass rescue any survivor, exhausted, and keeps the others in order', () => {
    let s = ready(3);
    s.players[0].glass = 'r3L';
    s.players[0].idols = 1;
    const [a, b, c] = s.board.rescueStack!;
    s = act(s, { t: 'research', token: 'glass', dest: 'r4' });
    expect(s.pending?.type).toBe('rescueAssistant');
    expect(applyArnakAction(s, 0, { t: 'answer', value: { kind: 'skip' } }).error).toBeTruthy();
    expect(applyArnakAction(s, 0, { t: 'answer', value: { kind: 'assistant', index: 3 } }).error).toBeTruthy();
    s = act(s, { t: 'answer', value: { kind: 'assistant', index: 1 } });
    expect(s.players[0].assistants).toEqual([{ id: b, gold: false, exhausted: true }]);
    expect(s.board.rescueStack).toEqual([a, c]);
    // Upgrading with the glass on the next row refreshes them.
    s.turn.mainDone = false;
    s = act(s, { t: 'research', token: 'glass', dest: 'r5L' });
    expect(s.players[0].assistants[0]).toEqual({ id: b, gold: true, exhausted: false });
  });

  it('the notebook also pays an idol there and gains an artifact instead', () => {
    let s = ready();
    Object.assign(s.players[0], { glass: 'r4', book: 'r3R', idols: 1 });
    s = act(s, { t: 'research', token: 'book', dest: 'r4' });
    expect(s.players[0].idols).toBe(0);
    expect(s.board.rescueStack).toHaveLength(2);
    expect(s.pending).toMatchObject({ type: 'buy', kind: 'artifact', free: true });
  });

  it('a free notebook move (Journal) waives the idol', () => {
    const s = ready();
    Object.assign(s.players[0], { glass: 'r4', book: 'r3R', idols: 0 });
    s.pending = { type: 'research', discounts: [], token: 'book', free: true };
    expect(act(s, { t: 'answer', value: { kind: 'research', token: 'book', dest: 'r4' } }).players[0].book).toBe('r4');
  });

  it('a resource discount does not replace the idol', () => {
    const s = ready();
    s.players[0].glass = 'r3L';
    s.pending = { type: 'research', discounts: [{ jewel: 1 }], free: false };
    const r = applyArnakAction(s, 0, { t: 'answer', value: { kind: 'research', token: 'glass', dest: 'r4', discount: 0 } });
    expect(r.error).toMatch(/idol/);
    expect(r.state.pending?.type).toBe('research');
  });

  it('each arrival in row 7 chooses one bonus tile and leaves the rest', () => {
    let s = ready(3);
    s.board.rowBonus = ['coin', 'compass', 'tablet'];
    s.players[0].glass = 'r6L';
    s.players[0].book = 'r6L';
    s = act(s, { t: 'research', token: 'glass', dest: 'r7' });
    expect(s.pending).toEqual({ type: 'researchBonusChoice', space: 'r7' });
    s = act(s, { t: 'answer', value: { kind: 'bonus', index: 1 } });
    expect(s.board.rowBonus).toEqual(['coin', null, 'tablet']);
    expect(s.players[0].res.compass).toBe(10);
    s.turn.mainDone = false;
    s = act(s, { t: 'research', token: 'book', dest: 'r7' });
    expect(applyArnakAction(s, 0, { t: 'answer', value: { kind: 'bonus', index: 1 } }).error).toBeTruthy();
    s = act(s, { t: 'answer', value: { kind: 'bonus', index: 0 } });
    // Paid coin, tablet, arrowhead twice; gained the coin tile and the row's jewel.
    expect(s.players[0].res).toMatchObject({ coin: 8, jewel: 10 });
    expect(s.board.rowBonus).toEqual([null, null, 'tablet']);
  });

  it('draws the bonus card before the notebook row exiles one', () => {
    let s = ready();
    Object.assign(s.players[0], { glass: 'r2L', book: 'r1L' });
    s.board.researchBonus = { r2L: 'draw' };
    const hand = s.players[0].hand.length;
    s = act(s, { t: 'research', token: 'book', dest: 'r2L' });
    expect(s.players[0].hand).toHaveLength(hand + 1);
    expect(s.pending).toMatchObject({ type: 'selectCard', purpose: 'exile' });
  });

  it('scores the printed row values and temple costs', () => {
    const s = game(2);
    const rows: [ResearchSpaceId, number, number][] = [
      ['r1R', 1, 0], ['r2M', 2, 3], ['r3L', 3, 4], ['r4', 4, 5], ['r5R', 5, 8], ['r6L', 10, 12], ['r7', 15, 15],
    ];
    for (const [id, glass, book] of rows) {
      Object.assign(s.players[0], { glass: id, book: id });
      expect(scorePlayer(s.players[0], s).research).toBe(glass + book);
    }
    Object.assign(s.players[0], { glass: 'temple', templeOrder: 1 });
    expect(scorePlayer(s.players[0], s).research).toBe(21 + 15);
    expect(templeTileCost(3, s)).toEqual({ compass: 1, tablet: 2 });
    expect(templeTileCost(0, s)).toEqual({ coin: 1, compass: 1, tablet: 2, arrowhead: 1, jewel: 1 });
    expect(templeTileCost(3, game(2, 7, 'bird'))).toEqual({ coin: 1, tablet: 2 });
  });
});

describe('Snake Temple rival', () => {
  const withRival = (tile: string, arrow: 'left' | 'right') => {
    const s = game(1);
    s.rival!.stack = [tile, 'r59200'];
    s.rival!.used = [];
    s.rival!.arrows.r59200 = arrow;
    s.rivalTurn = true;
    return s;
  };

  it('rescues the top survivor as well as taking a supply assistant, without an idol', () => {
    const s = withRival('r5602', 'left');
    s.rival!.glass = 'r3L';
    const [, below] = s.board.rescueStack!;
    rivalTakeTurn(s);
    expect(s.rival!.glass).toBe('r4');
    expect(s.board.rescueStack).toEqual([below]);
    expect(s.board.assistantStacks.flat()).toHaveLength(9);
    expect(scoreRival(s)!.research).toBe(4);
  });

  it('still rescues when a Guardian tile turns into research', () => {
    const s = withRival('r5603', 'left');
    s.rival!.glass = 'r3R';
    rivalTakeTurn(s);
    expect(s.board.rescueStack).toHaveLength(1);
    expect(s.board.assistantStacks.flat()).toHaveLength(10);
  });

  it('follows the decision arrow for branches and for the row 7 tile', () => {
    for (const [arrow, space, left] of [['left', 'r3L', [false, false, true]], ['right', 'r3R', [true, false, false]]] as const) {
      const s = withRival('r5602', arrow);
      s.rival!.glass = 'r2M';
      rivalTakeTurn(s);
      expect(s.rival!.glass).toBe(space);
      const top = withRival('r5602', arrow);
      top.rival!.glass = 'r6L';
      rivalTakeTurn(top);
      expect(top.board.rowBonus!.map(Boolean)).toEqual(left);
    }
  });
});

describe('Snake Temple full games', () => {
  /** Play on, checking state after every step, until the game ends. */
  function playOut(start: ArnakState, choose: (s: ArnakState) => ArnakAction): ArnakState {
    let s = start;
    let steps = 0;
    while (!s.gameOver && steps++ < 3000) {
      if (s.rivalTurn) s = runRivalTurn(s);
      else s = act(s, choose(s));
      const copy = JSON.parse(JSON.stringify(s)) as ArnakState;
      expect(copy).toEqual(s);
      s = copy;
      for (const p of s.players) {
        expect(Math.min(...Object.values(p.res), p.idols)).toBeGreaterThanOrEqual(0);
        expect(p.assistants.length).toBeLessThanOrEqual(2);
      }
    }
    expect(s.gameOver).toBe(true);
    const held = s.players.flatMap((p) => p.assistants.map((a) => a.id));
    const left = [...s.board.rescueStack!, ...s.board.assistantStacks.flat(), ...held];
    expect(left.length + (s.rival?.assistantsTaken ?? 0)).toBe(12);
    return s;
  }

  it.each([1, 2])('AI plays a %i-player game to the end', (n) => {
    playOut(game(n, 20 + n, 'snake', true), chooseAiAction);
  });

  it.each([1, 3, 4])('random legal choices finish a rich %i-player game at the Lost Temple', (n) => {
    const start = game(n, 40 + n);
    for (const p of start.players) {
      p.res = { coin: 40, compass: 60, tablet: 40, arrowhead: 40, jewel: 40 };
    }
    const rng = createSeededRng(n);
    const pick = <T,>(xs: T[]): T => xs[Math.floor(rng.next() * xs.length)];
    const seen = new Set<string>();
    const end = playOut(start, (s) => {
      const me = s.turn.player;
      const p = s.players[me];
      const legal = (actions: ArnakAction[]) => actions.filter((a) => !applyArnakAction(s, me, a).error);
      if (s.pending) {
        seen.add(s.pending.type);
        const uids = [...p.hand, ...p.play, ...(s.pending.type === 'selectCard' ? s.pending.drawn ?? [] : [])];
        const values: AnswerValue[] = [
          quickAnswer(s),
          { kind: 'skip' },
          ...[0, 1, 2, 3].flatMap((index): AnswerValue[] => [
            { kind: 'option', index },
            { kind: 'bonus', index },
            { kind: 'assistant', index },
          ]),
          ...uids.map((c): AnswerValue => ({ kind: 'card', uid: c.uid })),
        ];
        return pick(legal(values.map((value) => ({ t: 'answer', value }))));
      }
      if (s.turn.mainDone) return { t: 'endTurn' };
      const research = legal([
        ...researchOptions(s, p).map((o): ArnakAction => ({ t: 'research', token: o.token, dest: o.dest })),
        ...[0, 1, 2].map((stack): ArnakAction => ({ t: 'templeTile', stack })),
      ]);
      if (research.length) return pick(research);
      const sites = [
        ...discoverTargets(s).map((d) => ({ t: 'discover' as const, site: d.site, pay: findPayment(s, p, d.cost) })),
        ...digTargets(s).map((d) => ({ t: 'dig' as const, site: d.site, space: d.space, pay: findPayment(s, p, d.cost) })),
      ].flatMap((a): ArnakAction[] => (a.pay ? [{ ...a, pay: a.pay } as ArnakAction] : []));
      const found = legal(sites);
      return found.length ? found[0] : { t: 'pass' };
    });
    expect(seen).toContain('rescueAssistant');
    expect(end.players.some((p) => p.glass === 'temple')).toBe(true);
    if (n > 1) expect(seen).toContain('researchBonusChoice');
  });
});
