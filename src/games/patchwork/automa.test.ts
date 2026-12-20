import { describe, expect, it } from 'vitest';
import { chooseAiAction } from './ai';
import {
  AUTOMA_NORMAL_DECK,
  AUTOMA_TACTICAL_DECK,
  chooseAutomaPatch,
  getAutomaMarkerSpace,
  AUTOMA_CARD_BY_NUMBER,
} from './automa';
import { PATCH_BY_ID, TRACK_LAST_SPACE } from './data';
import {
  applyAction,
  createInitialState,
  getAutomaNextCardButtons,
  getScoreBreakdown,
} from './engine';
import type {
  AutomaDeckKind,
  AutomaLevel,
  PatchworkAction,
  PatchworkState,
} from './types';

function soloState(
  seed = 4242,
  deck: AutomaDeckKind = 'normal',
  level: AutomaLevel = 3
): PatchworkState {
  return createInitialState({
    seed,
    players: [
      { name: 'You', ai: false },
      { name: 'Automa', ai: true },
    ],
    automa: { deck, level },
  });
}

/** Puts the Automa on turn with a chosen card on top and a chosen ring. */
function automaTurnState(opts: {
  card: number;
  ring: string[];
  automaPos?: number;
  humanPos?: number;
  level?: AutomaLevel;
}): PatchworkState {
  const base = soloState(7, opts.card > 12 ? 'tactical' : 'normal', opts.level ?? 3);
  const automa = base.automa!;
  const others = [...automa.drawPile, ...automa.discardPile].filter((n) => n !== opts.card);
  const rest = base.circle.filter((id) => !opts.ring.includes(id));
  const humanPos = opts.humanPos ?? 10;
  const automaPos = opts.automaPos ?? 4;
  return {
    ...base,
    circle: [...opts.ring, ...rest],
    activePlayerId: 'p2',
    players: {
      p1: { ...base.players.p1, timePos: humanPos },
      p2: { ...base.players.p2, timePos: automaPos },
    },
    automa: { ...automa, drawPile: [opts.card, ...others.slice(0, 9)], discardPile: others.slice(9) },
  };
}

function automaTurn(state: PatchworkState): PatchworkState {
  return applyAction(state, { type: 'AUTOMA_TURN', playerId: 'p2' });
}

describe('Patchwork Automa — printed cards', () => {
  it('has the two 12-card decks as printed (buttons, filters, income)', () => {
    expect(AUTOMA_NORMAL_DECK.map((c) => c.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(AUTOMA_TACTICAL_DECK.map((c) => c.number)).toEqual(
      [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]
    );
    expect(AUTOMA_NORMAL_DECK.map((c) => c.buttons)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 8, 10, 10, 0]);
    expect(AUTOMA_NORMAL_DECK.map((c) => c.income)).toEqual([4, 4, 3, 1, 1, 0, 0, 0, 0, 0, 0, 5]);
    expect(AUTOMA_TACTICAL_DECK.map((c) => c.buttons)).toEqual([1, 1, 3, 3, 4, 4, 6, 6, 8, 8, 10, 10]);
    expect(AUTOMA_TACTICAL_DECK.map((c) => c.income)).toEqual([5, 4, 4, 3, 1, 1, 0, 0, 0, 0, 0, 0]);
    expect(AUTOMA_CARD_BY_NUMBER[9].filters).toEqual(['buttons', 'time', 'neutral']);
    expect(AUTOMA_CARD_BY_NUMBER[21].filters).toEqual(['size', 'buttons', 'neutral']);
    expect(AUTOMA_CARD_BY_NUMBER[12].filters).toEqual([]);
    // Every card that can afford two patches ends on the neutral-token filter.
    for (const c of [...AUTOMA_NORMAL_DECK, ...AUTOMA_TACTICAL_DECK]) {
      if (c.filters.length) expect(c.filters[2]).toBe('neutral');
    }
  });

  it('only one patch costs 0, so card 12 (no filters) never needs a tie-break', () => {
    expect(Object.values(PATCH_BY_ID).filter((p) => p.buttonCost === 0)).toHaveLength(1);
  });
});

describe('Patchwork Automa — setup', () => {
  it('gives Automa no buttons, deals 10 cards with 2 unseen discards, and you go first', () => {
    const s = soloState(99, 'tactical', 5);
    expect(s.players.p2.buttons).toBe(0);
    expect(s.players.p1.buttons).toBe(5);
    expect(s.activePlayerId).toBe('p1');
    expect(s.topTokenPlayerId).toBe('p1');
    expect(s.automa!.drawPile).toHaveLength(10);
    expect(s.automa!.discardPile).toHaveLength(2);
    expect([...s.automa!.drawPile, ...s.automa!.discardPile].sort((a, b) => a - b)).toEqual(
      AUTOMA_TACTICAL_DECK.map((c) => c.number)
    );
    expect(getAutomaNextCardButtons(s)).toBe(AUTOMA_CARD_BY_NUMBER[s.automa!.drawPile[0]].buttons);
  });

  it('places the 7×7 marker 1 / 9 / 12 / 15 / 18 spaces before the final space', () => {
    expect([1, 2, 3, 4, 5].map((l) => getAutomaMarkerSpace(l as AutomaLevel))).toEqual([
      52, 44, 41, 38, 35,
    ]);
    expect(soloState(1, 'normal', 4).automa!.bonusMarkerSpace).toBe(38);
  });

  it('keeps the same patch ring per seed and leaves two-player states without Automa', () => {
    const two = createInitialState({
      seed: 4242,
      players: [
        { name: 'A', ai: false },
        { name: 'B', ai: true },
      ],
    });
    expect(soloState(4242).circle).toEqual(two.circle);
    expect('automa' in two).toBe(false);
    expect(applyAction(two, { type: 'AUTOMA_TURN', playerId: 'p1' })).toBe(two);
  });
});

describe('Patchwork Automa — choosing a patch (rules cases A, B, C)', () => {
  it('A: cannot afford any → passes in front of you, no buttons for passing', () => {
    // Card 1 = 1 button; ring costs 2, 3, 7.
    const s = automaTurnState({ card: 1, ring: ['patch-04', 'patch-03', 'patch-12'], automaPos: 4, humanPos: 8 });
    const n = automaTurn(s);
    expect(n.players.p2.timePos).toBe(9);
    expect(n.players.p2.buttons).toBe(4); // crossed income space 5: card 1 pays +4
    expect(n.circle.slice(0, 3)).toEqual(['patch-04', 'patch-03', 'patch-12']);
    expect(n.automa!.lastDecision!.outcome).toBe('pass');
    expect(n.automa!.lastDecision!.incomeEarned).toBe(4);
    expect(n.activePlayerId).toBe('p1');
  });

  it('B: exactly one affordable → takes it, spool moves, pile by buttons', () => {
    // Card 3 = 3 buttons; only patch-10 (cost 3, 1 button) affordable.
    const s = automaTurnState({ card: 3, ring: ['patch-12', 'patch-10', 'patch-13'], automaPos: 6, humanPos: 20 });
    const n = automaTurn(s);
    expect(n.automa!.lastDecision!.outcome).toBe('single');
    expect(n.automa!.patchesWithButtons).toEqual(['patch-10']);
    expect(n.circle[0]).toBe('patch-13');
    expect(n.circle[n.circle.length - 1]).toBe('patch-12');
    expect(n.players.p2.timePos).toBe(8);
    expect(n.players.p2.buttons).toBe(0); // Automa never spends or loses buttons
    expect(n.activePlayerId).toBe('p2'); // still behind you
  });

  it('C: time filter keeps only patches that do not overtake you (landing on you is fine)', () => {
    // Card 5 = 5 buttons, filters time / buttons / neutral. Automa 4, you 7.
    // patch-21 (0, time 3 → 7 = your space), patch-25 (1, time 5 → 9), patch-28 (1, time 4 → 8).
    const s = automaTurnState({ card: 5, ring: ['patch-25', 'patch-21', 'patch-28'], automaPos: 4, humanPos: 7 });
    const n = automaTurn(s);
    const d = n.automa!.lastDecision!;
    expect(d.steps[0]).toEqual({ filter: 'time', kept: [1], skipped: false });
    expect(d.chosenPatchId).toBe('patch-21');
    expect(n.players.p2.timePos).toBe(7);
    expect(n.topTokenPlayerId).toBe('p2'); // landed on you, on top → goes again
    expect(n.activePlayerId).toBe('p2');
  });

  it('C: skips a filter that would leave nothing, then most buttons, then furthest from spool', () => {
    // Card 2 = 2 buttons, filters time / buttons / neutral. Automa 4, you 5: everything overtakes.
    // patch-15 (1, 0 buttons), patch-28 (1, 1 button), patch-31 (1, 1 button).
    const s = automaTurnState({ card: 2, ring: ['patch-15', 'patch-28', 'patch-31'], automaPos: 4, humanPos: 5 });
    const d = automaTurn(s).automa!.lastDecision!;
    expect(d.steps).toEqual([
      { filter: 'time', kept: [0, 1, 2], skipped: true },
      { filter: 'buttons', kept: [1, 2], skipped: false },
      { filter: 'neutral', kept: [2], skipped: false },
    ]);
    expect(d.chosenPatchId).toBe('patch-31');
    expect(d.reason).toContain('none, skipped');
  });

  it('C: largest patch filter (card 8: size first)', () => {
    // patch-30 (2, 7 squares), patch-29 (8, 6 squares), patch-06 (3, 4 squares).
    const s = automaTurnState({ card: 8, ring: ['patch-30', 'patch-29', 'patch-06'], automaPos: 4, humanPos: 30 });
    const n = automaTurn(s);
    expect(n.automa!.lastDecision!.chosenPatchId).toBe('patch-30');
    expect(n.automa!.lastDecision!.steps).toHaveLength(1);
    expect(n.automa!.patchesWithoutButtons).toEqual(['patch-30']);
  });

  it('pure chooser stops once one patch remains', () => {
    const r = chooseAutomaPatch({
      nextPatchIds: ['patch-11', 'patch-29', 'patch-02'],
      automaPos: 0,
      opponentPos: 0,
      card: AUTOMA_CARD_BY_NUMBER[10], // 10 buttons: buttons / size / neutral
    });
    // patch-11 and patch-29 both have 3 buttons; size picks patch-29 (6 squares vs 4).
    expect(r.steps.map((st) => st.filter)).toEqual(['buttons', 'size']);
    expect(r.chosenCircleIndex).toBe(1);
  });
});

describe('Patchwork Automa — income, leather, 7×7 tile, deck', () => {
  it('pays the card income for every income space crossed', () => {
    // Card 12: 0 buttons, +5 income. Ring has no 0-cost patch, so it passes from 4 to 18,
    // crossing spaces 5, 11 and 17.
    const s = automaTurnState({ card: 12, ring: ['patch-02', 'patch-03', 'patch-04'], automaPos: 4, humanPos: 17 });
    const n = automaTurn(s);
    expect(n.players.p2.timePos).toBe(18);
    expect(n.players.p2.buttons).toBe(15);
    expect(n.lastEvent?.kind).toBe('income-harvest');
  });

  it('takes the leather patches it passes onto its pile without buttons', () => {
    const s = automaTurnState({ card: 1, ring: ['patch-04', 'patch-03', 'patch-12'], automaPos: 18, humanPos: 27 });
    const n = automaTurn(s);
    expect(n.players.p2.timePos).toBe(28);
    expect(n.claimedLeatherSpaces).toEqual([20, 26]);
    expect(n.automa!.leatherPatches).toBe(2);
    expect(n.pendingPrompt).toBeNull();
    expect(getScoreBreakdown(n, 'p2').finalScore).toBe(n.players.p2.buttons); // level III
  });

  it('claims the 7×7 tile on reaching the marker, and the marker is then removed', () => {
    const s = automaTurnState({ card: 1, ring: ['patch-04', 'patch-03', 'patch-12'], automaPos: 40, humanPos: 44, level: 3 });
    const n = automaTurn(s);
    expect(n.players.p2.timePos).toBe(45);
    expect(n.sevenBySevenClaimedBy).toBe('p2');
    expect(n.players.p2.hasSevenBySeven).toBe(true);
    expect(n.automa!.bonusMarkerSpace).toBeNull();
    expect(n.lastEvent?.kind).toBe('automa-bonus');
  });

  it('your 7×7 square first removes the marker so Automa cannot claim it', () => {
    const s = automaTurnState({ card: 1, ring: ['patch-04', 'patch-03', 'patch-12'], automaPos: 40, humanPos: 44 });
    const claimed: PatchworkState = {
      ...s,
      sevenBySevenClaimedBy: 'p1',
      automa: { ...s.automa!, bonusMarkerSpace: null },
    };
    const n = automaTurn(claimed);
    expect(n.sevenBySevenClaimedBy).toBe('p1');
    expect(n.players.p2.hasSevenBySeven).toBe(false);
  });

  it('reshuffles after the 10th turn with every card including the two setup discards', () => {
    const s = soloState(5);
    const a = s.automa!;
    const almost: PatchworkState = {
      ...s,
      activePlayerId: 'p2',
      players: { ...s.players, p1: { ...s.players.p1, timePos: 30 } },
      automa: { ...a, drawPile: [a.drawPile[0]], discardPile: [...a.drawPile.slice(1), ...a.discardPile] },
    };
    const n = automaTurn(almost);
    expect(n.automa!.drawPile).toHaveLength(12);
    expect(n.automa!.discardPile).toHaveLength(0);
    expect(n.automa!.reshuffles).toBe(1);
  });

  it('scores by level exactly as the scoring table', () => {
    const base = soloState(3);
    const mk = (level: AutomaLevel) =>
      getScoreBreakdown(
        {
          ...base,
          players: { ...base.players, p2: { ...base.players.p2, buttons: 20, hasSevenBySeven: true } },
          automa: {
            ...base.automa!,
            level,
            patchesWithButtons: ['patch-29', 'patch-06'], // 3 + 1 buttons
            patchesWithoutButtons: ['patch-02'],
          },
        },
        'p2'
      ).finalScore;
    expect([1, 2, 3, 4, 5].map((l) => mk(l as AutomaLevel))).toEqual([
      7,
      7 + 20,
      7 + 20 + 2,
      7 + 20 + 4,
      7 + 20 + 2 + 4,
    ]);
  });

  it('rejects tailor actions for the Automa seat and Automa turns for you', () => {
    const s = automaTurnState({ card: 4, ring: ['patch-04', 'patch-03', 'patch-12'] });
    expect(applyAction(s, { type: 'ADVANCE', playerId: 'p2' })).toBe(s);
    const mine = { ...s, activePlayerId: 'p1' as const };
    expect(applyAction(mine, { type: 'AUTOMA_TURN', playerId: 'p1' })).toBe(mine);
  });
});

describe('Patchwork Automa — seeded full games', () => {
  const play = (seed: number, deck: AutomaDeckKind, level: AutomaLevel) => {
    let s = soloState(seed, deck, level);
    let steps = 0;
    let automaTurns = 0;
    while (s.phase === 'playing' && steps < 400) {
      const action = chooseAiAction(s) as PatchworkAction;
      expect(action).toBeTruthy();
      if (action.type === 'AUTOMA_TURN') automaTurns++;
      const next = applyAction(s, action);
      expect(next).not.toBe(s);
      s = JSON.parse(JSON.stringify(next)) as PatchworkState;
      expect(s).toEqual(next);
      steps++;
    }
    return { s, automaTurns };
  };

  for (const deck of ['normal', 'tactical'] as const) {
    for (const level of [1, 2, 3, 4, 5] as const) {
      it(`finishes a ${deck}-deck game at level ${level} deterministically`, () => {
        const { s, automaTurns } = play(1000 + level, deck, level);
        expect(s.phase).toBe('game-over');
        expect(s.players.p1.timePos).toBe(TRACK_LAST_SPACE);
        expect(s.players.p2.timePos).toBe(TRACK_LAST_SPACE);
        expect(automaTurns).toBeGreaterThan(3);
        const a = s.automa!;
        expect(a.drawPile.length + a.discardPile.length).toBe(12);
        // Every patch is accounted for: ring + your quilt + Automa's piles.
        const yours = s.players.p1.placedPatches.filter((p) => !p.isLeather).length;
        expect(s.circle.length + yours + a.patchesWithButtons.length + a.patchesWithoutButtons.length).toBe(33);
        const ev = s.events.find((e) => e.kind === 'game-finished');
        expect(ev && ev.kind === 'game-finished' && ev.scores.p2.automa?.level).toBe(level);
        expect(play(1000 + level, deck, level).s).toEqual(s);
      });
    }
  }
});
