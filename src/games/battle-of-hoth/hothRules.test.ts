import { describe, expect, it } from 'vitest';
import {
  attackUnit,
  canUndoCommand,
  chooseAimTarget,
  computerActs,
  createHothGame,
  discardRidgeCard,
  drawInstead,
  endTurn,
  fireIonCannon,
  goalHexes,
  hexDistance,
  keepRoll,
  legalTargets,
  lockMovement,
  lockOrders,
  logText,
  moveUnit,
  passForAttrition,
  playableCardIds,
  playCampaign,
  playCommand,
  resolveStrike,
  retreatHexes,
  retreatUnit,
  rollAgain,
  SCENARIOS,
  seatToAct,
  setStandIn,
  supportBlock,
  supportUnits,
  takeAiStep,
  takeAiTurn,
  takeDiscard,
  takeOverSeat,
  tell,
  toggleOrder,
  undoCommand,
  type DieFace,
  type FieldUnit,
  type HothState,
  type StepResult,
} from './hothEngine';

function game(scenarioId: HothState['setup']['scenarioId'] = 'scout-mission', seed = 5): HothState {
  return createHothGame({ scenarioId, rebelName: 'Rose', empireName: 'Max', aiSide: 'none', seed });
}

const must = (result: StepResult): HothState => {
  if (!result.ok) throw new Error(result.error);
  return result.state;
};
const why = (result: StepResult): string => (result.ok ? '' : result.error);
const unit = (state: HothState, id: string) => state.units.find((u) => u.id === id);
const lastLine = (state: HothState) => state.log[state.log.length - 1]!.text;

const echo = (id: string, col: number, row: number, figures = 3, more: Partial<FieldUnit> = {}): FieldUnit => ({
  id, side: 'rebel', kind: 'echo', col, row, figures, medalValue: 1, ...more,
});
const snow = (id: string, col: number, row: number, figures = 4, more: Partial<FieldUnit> = {}): FieldUnit => ({
  id, side: 'empire', kind: 'snowtrooper', col, row, figures, medalValue: 1, ...more,
});

/** Open snow, and the active side is about to attack with these units. */
function battle(side: 'rebel' | 'empire', units: FieldUnit[], ordered: string[], dice: DieFace[], support: string[] = []): HothState {
  const state = game();
  state.active = side === 'rebel' ? 0 : 1;
  state.units = units;
  state.terrain = {};
  state.phase = 'battle';
  state.orderedIds = ordered;
  state.diceQueue = [...dice];
  state.players[0].campaign = [];
  state.players[1].campaign = [];
  state.players[state.active].campaign = support.map((id) => `${side}:${id}:0`);
  return state;
}

describe('a card without a fitting unit (rulebook p. 5)', () => {
  const stuck = () => {
    const state = game();
    state.units = [echo('e', 0, 5), snow('s', 0, 0)];
    state.players[0].hand = ['rebel:raid-right:0', 'rebel:assault-right:0'];
    state.players[0].deck = ['rebel:assault-left:0', 'rebel:direct-hq:0'];
    state.players[0].discard = [];
    return state;
  };

  it('is discarded for a new one, and the turn is over', () => {
    const state = stuck();
    expect(playableCardIds(state)).toEqual([]);
    const next = must(playCommand(state, 'rebel:raid-right:0'));
    expect(next.players[0].hand).toEqual(['rebel:assault-right:0', 'rebel:direct-hq:0']);
    expect(next.players[0].discard).toEqual(['rebel:raid-right:0']);
    expect(next.players[0].fresh).toEqual(['rebel:direct-hq:0']);
    expect(next.active).toBe(1);
    expect(next.phase).toBe('play');
    expect(next.log.map((line) => line.text)).toContain('Rose has no unit there and swaps Raid Right for a new card.');
    const line = next.log.find((l) => l.text.includes('swaps'))!;
    expect(logText(next, line, 'rebel')).toBe('You have no unit there and swap Raid Right for a new card.');
  });

  it('still draws two cards for Recon', () => {
    const state = stuck();
    state.players[0].hand = ['rebel:recon-right:0'];
    const next = must(playCommand(state, 'rebel:recon-right:0'));
    expect(next.phase).toBe('pick-recon');
    expect(next.reconChoices).toHaveLength(2);
  });

  it('is what the computer does as well, instead of losing', () => {
    const state = stuck();
    state.players[0].isAi = true;
    const next = takeAiStep(state);
    expect(next.winner).toBeNull();
    expect(next.active).toBe(1);
    expect(next.players[0].hand).toHaveLength(2);
  });

  it('never leaves somebody without a card with nothing to do', () => {
    const state = stuck();
    expect(why(drawInstead(state))).toBe('Play one of your cards.');
    state.players[0].hand = [];
    const next = must(drawInstead(state));
    expect(next.players[0].hand).toHaveLength(1);
    expect(next.active).toBe(1);
  });
});

describe('a retreat (rulebook p. 7)', () => {
  it('lets the owner of the unit choose the hex, in the turn of the other player', () => {
    const state = battle('rebel', [echo('e', 4, 5), snow('s', 4, 4)], ['e'], ['retreat', 'miss', 'miss']);
    const shot = must(attackUnit(state, 'e', 's'));
    expect(shot.phase).toBe('retreat');
    expect(shot.active).toBe(0);
    expect(seatToAct(shot)).toBe(1);
    expect(retreatHexes(shot)).toEqual([{ col: 4, row: 3 }, { col: 3, row: 3 }]);
    expect(why(retreatUnit(shot, 5, 4))).toBe('The unit cannot go back there.');
    expect(why(endTurn(shot))).not.toBe('');
    const back = must(retreatUnit(shot, 3, 3));
    expect(unit(back, 's')).toMatchObject({ col: 3, row: 3, figures: 4 });
    expect(back.phase).toBe('battle');
    expect(seatToAct(back)).toBe(0);
  });

  it('asks for every hex of a longer way back', () => {
    const state = battle('rebel', [echo('e', 4, 5), snow('s', 4, 4)], ['e'], ['retreat', 'retreat', 'miss']);
    const shot = must(attackUnit(state, 'e', 's'));
    expect(shot.lastRoll).toMatchObject({ retreats: 2, lostToRetreat: 0, before: 4, after: 4 });
    const one = must(retreatUnit(shot, 3, 3));
    expect(one.phase).toBe('retreat');
    const two = must(retreatUnit(one, 4, 2));
    expect(unit(two, 's')).toMatchObject({ col: 4, row: 2 });
    expect(two.phase).toBe('battle');
  });

  it('does not offer a way that ends too early while a longer one is open', () => {
    const state = battle('rebel', [echo('e', 4, 5), snow('s', 4, 4)], ['e'], ['retreat', 'retreat', 'miss']);
    // Behind (4,3) everything is closed.
    state.terrain = { '4,2': 'serac', '5,2': 'serac' };
    const shot = must(attackUnit(state, 'e', 's'));
    // Only (3,3) leads on to (3,2), so there is nothing to choose.
    expect(unit(shot, 's')).toMatchObject({ col: 3, row: 2, figures: 4 });
    expect(shot.phase).toBe('battle');
  });

  it('costs a figure for each hex that is closed, and the roll says so', () => {
    const state = battle('rebel', [echo('e', 4, 1), snow('s', 4, 0, 3)], ['e'], ['retreat', 'miss', 'miss']);
    const shot = must(attackUnit(state, 'e', 's'));
    expect(unit(shot, 's')).toMatchObject({ col: 4, row: 0, figures: 2 });
    expect(shot.lastRoll).toMatchObject({ hits: 0, retreats: 0, lostToRetreat: 1, before: 3, after: 2, eliminated: false });
    expect(lastLine(shot)).toBe('Rose’s Echo Troopers fire on Max’s Snowtroopers: no way back, 1 figure lost. 2 figures left.');
  });

  it('is done by the computer at once, on the hex it has always taken', () => {
    const state = battle('rebel', [echo('e', 4, 5), snow('s', 4, 4)], ['e'], ['retreat', 'miss', 'miss']);
    state.players[1].isAi = true;
    const shot = must(attackUnit(state, 'e', 's'));
    expect(shot.phase).toBe('battle');
    expect(unit(shot, 's')).toMatchObject({ col: 4, row: 3 });
  });

  it('opens the advance of an assault unit only when the target has gone', () => {
    const state = battle('rebel', [echo('e', 4, 5, 3, { badge: 'shock' }), snow('s', 4, 4)], ['e'], ['retreat', 'miss', 'miss']);
    const shot = must(attackUnit(state, 'e', 's'));
    expect(shot.breakthrough).toBeNull();
    const back = must(retreatUnit(shot, 4, 3));
    expect(back.breakthrough).toEqual({ unitId: 'e', col: 4, row: 4 });
  });
});

describe('the roll record', () => {
  it('keeps the second roll against an AT-AT apart and brings the medal', () => {
    const walker: FieldUnit = { id: 'w', side: 'empire', kind: 'atat', col: 4, row: 1, figures: 1, medalValue: 1 };
    const units = [echo('e', 4, 2), walker, snow('s', 0, 0)];
    const down = must(attackUnit(battle('rebel', units, ['e'], ['vehicle', 'blast', 'miss', 'miss', 'blast']), 'e', 'w'));
    expect(down.lastRoll).toMatchObject({ confirmFrom: 3, hits: 1, eliminated: true, medals: 1, targetKind: 'atat' });
    expect(down.lastRoll!.faces).toHaveLength(5);
    expect(down.medalLog).toEqual([{ side: 'rebel', amount: 1, why: 'AT-AT destroyed' }]);
    expect(lastLine(down)).toBe('Rose takes a medal (AT-AT destroyed): 1 of 4.');
    const holds = must(attackUnit(battle('rebel', units, ['e'], ['vehicle', 'miss', 'miss', 'infantry']), 'e', 'w'));
    expect(holds.lastRoll).toMatchObject({ confirmFrom: 3, hits: 0, eliminated: false, after: 1 });
    expect(lastLine(holds)).toContain('its armor holds');
  });

  it('tells each reader about their own units', () => {
    const state = battle('rebel', [echo('e', 4, 5), snow('s', 4, 4)], ['e'], ['infantry', 'miss', 'miss']);
    const shot = must(attackUnit(state, 'e', 's'));
    const line = shot.log[shot.log.length - 1]!;
    expect(logText(shot, line, null)).toBe('Rose’s Echo Troopers fire on Max’s Snowtroopers: 1 hit. 3 figures left.');
    expect(logText(shot, line, 'rebel')).toBe('Your Echo Troopers fire on Max’s Snowtroopers: 1 hit. 3 figures left.');
    expect(logText(shot, line, 'empire')).toBe('Rose’s Echo Troopers fire on your Snowtroopers: 1 hit. 3 figures left.');
    expect(tell('{e} {e:plays|play} a card. {r} {r:waits|wait}.', shot.players, 'rebel')).toBe('Max plays a card. You wait.');
  });
});

describe('Let’s Finish This! (print: after rolling your dice, re-roll any dice, not for confirmation rolls)', () => {
  const start = (dice: DieFace[]) =>
    battle('rebel', [echo('e', 4, 5), snow('s', 4, 4, 3)], ['e'], dice, ['lets-finish-this']);

  it('stops after the roll, and only the chosen dice are rolled again', () => {
    const rolled = must(attackUnit(start(['infantry', 'miss', 'retreat', 'blast', 'infantry']), 'e', 's'));
    expect(rolled.phase).toBe('reroll');
    expect(rolled.lastRoll).toMatchObject({ open: true, faces: ['infantry', 'miss', 'retreat'], after: 3 });
    expect(unit(rolled, 's')?.figures).toBe(3);
    expect(why(rollAgain(rolled, []))).toBe('Tap the dice that you want to roll again.');
    const again = must(rollAgain(rolled, [1, 2]));
    expect(again.lastRoll).toMatchObject({ faces: ['infantry', 'blast', 'infantry'], again: [1, 2], hits: 3, eliminated: true });
    expect(again.players[0].campaign).toEqual([]);
    expect(again.players[0].medals).toBe(1);
  });

  it('can be kept for later, and is not asked again in this turn if the player says so', () => {
    const rolled = must(attackUnit(start(['infantry', 'miss', 'miss']), 'e', 's'));
    const kept = must(keepRoll(rolled));
    expect(kept.phase).toBe('battle');
    expect(kept.lastRoll).toMatchObject({ again: [], hits: 1 });
    expect(kept.players[0].campaign).toEqual(['rebel:lets-finish-this:0']);
    const two = start(['miss', 'miss', 'miss', 'miss', 'miss', 'miss']);
    two.units.push(echo('f', 5, 5));
    two.orderedIds = ['e', 'f'];
    const quiet = must(keepRoll(must(attackUnit(two, 'e', 's')), true));
    expect(must(attackUnit(quiet, 'f', 's')).phase).toBe('battle');
  });

  it('is not offered when it cannot help, and never touches the second roll against an AT-AT', () => {
    const gone = start(['infantry', 'infantry', 'blast']);
    gone.units.push(snow('other', 0, 0));
    expect(must(attackUnit(gone, 'e', 's')).phase).toBe('battle');
    const state = start(['vehicle', 'miss', 'miss', 'vehicle', 'miss', 'blast', 'miss']);
    state.units[1] = { id: 's', side: 'empire', kind: 'atat', col: 4, row: 4, figures: 1, medalValue: 1 };
    const rolled = must(attackUnit(state, 'e', 's'));
    expect(rolled.lastRoll!.faces).toHaveLength(3);
    const again = must(rollAgain(rolled, [1, 2]));
    expect(again.lastRoll).toMatchObject({ faces: ['vehicle', 'vehicle', 'miss', 'blast', 'miss'], confirmFrom: 3, eliminated: true });
  });
});

describe('Incursion (print: after attacking, an infantry unit can move and attack again)', () => {
  it('works only for infantry that has fired, and the others keep their shots', () => {
    const units = [snow('a', 4, 4), snow('b', 6, 4), echo('t', 4, 6), echo('u', 6, 6)];
    const state = battle('empire', units, ['a', 'b'], Array<DieFace>(9).fill('miss'), ['incursion']);
    expect(supportBlock(state, 'empire:incursion:0')).toBe('Only after one of your infantry units has fired.');
    const fired = must(attackUnit(state, 'a', 't'));
    expect(supportUnits(fired, 'incursion')).toEqual(['a']);
    const aimed = must(playCampaign(fired, 'empire:incursion:0'));
    expect(why(chooseAimTarget(aimed, 'b'))).not.toBe('');
    const again = must(chooseAimTarget(aimed, 'a'));
    expect(again.phase).toBe('move');
    expect(why(moveUnit(again, 'b', 6, 5))).toBe('That unit has moved already.');
    const moved = must(lockMovement(must(moveUnit(again, 'a', 4, 5))));
    expect(moved.phase).toBe('battle');
    expect(legalTargets(moved, 'a')).toContain('t');
    expect(legalTargets(moved, 'b')).toContain('u');
    const twice = must(attackUnit(moved, 'a', 't'));
    expect(legalTargets(twice, 'a')).toEqual([]);
    expect(legalTargets(twice, 'b')).toContain('u');
    expect(twice.players[1].campaign).toEqual([]);
  });
});

describe('Special Orders (print: at the end of your turn, instead of drawing, take a card from your discard pile)', () => {
  it('cannot be played before the end of the turn, and then replaces the draw', () => {
    const state = game();
    state.active = 1;
    expect(supportBlock(state, 'empire:special-orders:0')).toBe('Only at the end of your turn, instead of drawing a card.');
    const late = battle('empire', [snow('a', 4, 2), echo('t', 4, 6)], ['a'], [], ['special-orders']);
    late.pendingCardId = 'empire:raid-center:0';
    late.players[1].discard = ['empire:assault-left:0'];
    const deck = late.players[1].deck.length;
    const hand = late.players[1].hand.length;
    const pick = must(playCampaign(late, 'empire:special-orders:0'));
    expect(pick.phase).toBe('pick-discard');
    expect(pick.players[1].discard).toEqual(['empire:assault-left:0', 'empire:raid-center:0']);
    const taken = must(takeDiscard(pick, 'empire:assault-left:0'));
    expect(taken.players[1].hand).toHaveLength(hand + 1);
    expect(taken.players[1].deck).toHaveLength(deck);
    expect(taken.active).toBe(0);
  });

  it('is offered when the turn ends by itself, after Orbital Strike or a swapped card', () => {
    const state = battle('empire', [snow('a', 4, 2), echo('t', 4, 6)], [], ['miss'], ['special-orders']);
    state.phase = 'play';
    state.players[1].hand = ['empire:orbital-strike:0', 'empire:raid-right:0'];
    const strike = must(resolveStrike(must(playCommand(state, 'empire:orbital-strike:0')), 't'));
    expect(strike.phase).toBe('draw');
    expect(strike.active).toBe(1);
    const drawn = must(endTurn(strike));
    expect(drawn.active).toBe(0);
    expect(drawn.players[1].campaign).toEqual(['empire:special-orders:0']);
    const swap = must(playCommand(state, 'empire:raid-right:0'));
    expect(swap.phase).toBe('draw');
    expect(must(playCampaign(swap, 'empire:special-orders:0')).phase).toBe('pick-discard');
  });
});

describe('Desperate Stand (print: after ordering an infantry unit, one with only one miniature attacks with 2 more dice)', () => {
  it('needs an ordered infantry unit with 1 figure', () => {
    const units = [echo('one', 4, 5, 1), echo('two', 6, 5, 2), echo('idle', 0, 5, 1), snow('s', 4, 4)];
    const state = battle('rebel', units, ['one', 'two'], Array<DieFace>(5).fill('miss'), ['desperate-stand']);
    expect(supportUnits(state, 'desperate')).toEqual(['one']);
    const before = { ...state, phase: 'play' as const, orderedIds: [] };
    expect(supportBlock(before, 'rebel:desperate-stand:0')).toContain('Only after your orders');
    const armed = must(chooseAimTarget(must(playCampaign(state, 'rebel:desperate-stand:0')), 'one'));
    expect(must(attackUnit(armed, 'one', 's')).lastRoll!.faces).toHaveLength(5);
  });
});

describe('Rout (print: before rolling, one unit ignores terrain protections)', () => {
  it('is offered only for a protected target, and only an attack that it helps uses it up', () => {
    const units = [snow('a', 4, 4), snow('b', 6, 4), echo('open', 4, 6), echo('safe', 6, 6)];
    const bare = battle('empire', units, ['a', 'b'], [], ['rout']);
    expect(supportBlock(bare, 'empire:rout:0')).toContain('Only while you attack');
    const state = battle('empire', units, ['a', 'b'], Array<DieFace>(9).fill('miss'), ['rout']);
    state.terrain = { '6,6': 'rocks' };
    const armed = must(playCampaign(state, 'empire:rout:0'));
    const first = must(attackUnit(armed, 'a', 'open'));
    expect(first.routArmed).toBe(true);
    const second = must(attackUnit(first, 'b', 'safe'));
    expect(second.lastRoll!.faces).toHaveLength(2);
    expect(second.routArmed).toBe(false);
    const wasted = must(endTurn(first));
    expect(wasted.players[1].campaign).toEqual(['empire:rout:0']);
  });
});

describe('the other support cards', () => {
  it('Scout adds one infantry unit without a bonus, also after a card that orders everybody', () => {
    const state = battle('empire', [snow('a', 0, 2), snow('far', 8, 2), echo('t', 4, 6)], [], [], ['field-scout']);
    state.phase = 'play';
    state.players[1].hand = ['empire:assault-left:0'];
    const played = must(playCommand(state, 'empire:assault-left:0'));
    expect(played.phase).toBe('move');
    const more = must(chooseAimTarget(must(playCampaign(played, 'empire:field-scout:0')), 'far'));
    expect(more.orderedIds).toEqual(['a', 'far']);
    expect(more.unbuffedIds).toEqual(['far']);
    const undone = must(undoCommand(more));
    expect(undone.players[1].campaign).toEqual(['empire:field-scout:0']);
    expect(undone.players[1].hand).toEqual(['empire:assault-left:0']);
  });

  it('Final Assault follows only a retreat of an enemy in the same turn', () => {
    const state = battle('empire', [snow('a', 4, 4), echo('t', 4, 5)], ['a'], ['retreat', 'miss', 'miss', 'infantry', 'retreat'], [
      'final-assault',
    ]);
    const back = must(retreatUnit(must(attackUnit(state, 'a', 't')), 4, 6));
    expect(supportBlock(back, 'empire:final-assault:0')).toBeNull();
    const shot = must(playCampaign(back, 'empire:final-assault:0'));
    expect(shot.lastRoll).toMatchObject({ side: 'empire', card: 'empire:final-assault:0', hits: 1, retreats: 0 });
    expect(unit(shot, 't')).toMatchObject({ col: 4, row: 6, figures: 2 });
    const later = { ...back, turn: back.turn + 2 };
    expect(supportBlock(later, 'empire:final-assault:0')).toBe('Only right after an enemy unit had to go back.');
  });

  it('Air Support can be taken back until its dice, without touching the command card', () => {
    const state = battle('rebel', [echo('e', 4, 5), snow('s', 0, 0)], ['e'], ['infantry', 'miss'], ['air-support']);
    state.pendingCardId = 'rebel:raid-center:0';
    state.moved = { e: { steps: 1, rushed: false } };
    const aiming = must(playCampaign(state, 'rebel:air-support:0'));
    expect(canUndoCommand(aiming)).toBe(true);
    const back = must(undoCommand(aiming));
    expect(back).toMatchObject({ phase: 'battle', pendingCardId: 'rebel:raid-center:0' });
    expect(back.players[0].campaign).toEqual(['rebel:air-support:0']);
    expect(back.players[0].hand).not.toContain('rebel:raid-center:0');
    const hit = must(resolveStrike(aiming, 's'));
    expect(hit.phase).toBe('battle');
    expect(hit.lastRoll).toMatchObject({ attackerName: 'Air Support', card: 'rebel:air-support:0', side: 'rebel' });
    expect(lastLine(hit)).toBe('Rose’s Air Support strikes Max’s Snowtroopers: 1 hit. 3 figures left.');
  });

  it('Air Support works in choose-section, order, relocate, draw, and fleet and resumes the phase', () => {
    for (const phase of ['choose-section', 'order', 'relocate', 'draw', 'fleet'] as const) {
      const state = battle('rebel', [echo('e', 4, 5), snow('s', 0, 0)], ['e'], ['infantry', 'miss'], ['air-support']);
      state.phase = phase;
      state.pendingCardId = phase === 'fleet' ? 'empire:deploy-the-fleet:0' : 'rebel:raid-center:0';
      expect(supportBlock(state, 'rebel:air-support:0')).toBeNull();
      const aiming = must(playCampaign(state, 'rebel:air-support:0'));
      expect(aiming.phase).toBe('strike');
      expect(must(undoCommand(aiming)).phase).toBe(phase);
      const hit = must(resolveStrike(aiming, 's'));
      expect(hit.phase).toBe(phase);
      expect(hit.pendingCardId).toBe(state.pendingCardId);
    }
    const blocked = battle('rebel', [echo('e', 4, 5), snow('s', 0, 0)], ['e'], [], ['air-support']);
    blocked.phase = 'battle';
    blocked.breakthrough = { unitId: 'e', col: 4, row: 4 };
    expect(supportBlock(blocked, 'rebel:air-support:0')).toBe('Finish the step you are in first.');
  });

  it('Reserve Forces brings an elite snowspeeder unit back to 4 figures', () => {
    const elite: FieldUnit = { id: 'v', side: 'rebel', kind: 'speeder', col: 4, row: 6, figures: 1, medalValue: 1, badge: 'elite' };
    const state = battle('rebel', [elite, snow('s', 0, 0)], [], [], ['reserve-forces']);
    state.phase = 'play';
    const healed = must(chooseAimTarget(must(playCampaign(state, 'rebel:reserve-forces:0')), 'v'));
    expect(unit(healed, 'v')?.figures).toBe(4);
    expect(healed.news).toMatchObject({ kind: 'support', side: 'rebel', card: 'rebel:reserve-forces:0' });
  });
});

describe('the ridge in the evacuation mission', () => {
  it('still asks for a card when it is lost to the last strike of a card', () => {
    const state = game('echo-evacuation');
    state.active = 0;
    state.players[0].campaign = ['rebel:air-support:0'];
    const guard = state.units.find((u) => u.side === 'empire' && u.col === 1 && u.row === 3)!;
    guard.figures = 1;
    state.diceQueue = ['blast', 'miss'];
    const hit = must(resolveStrike(must(playCampaign(state, 'rebel:air-support:0')), guard.id));
    expect(hit.phase).toBe('ridge-discard');
    expect(seatToAct(hit)).toBe(1);
    const paid = must(discardRidgeCard(hit, hit.players[1].hand[0]!));
    expect(paid.phase).toBe('play');
    expect(paid.active).toBe(0);
  });
});

describe('the computer player', () => {
  it('takes one visible step at a time', () => {
    const state = createHothGame({ scenarioId: 'scout-mission', rebelName: 'Rose', empireName: 'Max', aiSide: 'rebel', seed: 11 });
    state.players[1].isAi = true;
    const steps: string[] = [];
    let now = state;
    for (let i = 0; i < 60 && now.active === 0 && now.winner === null; i += 1) {
      const next = takeAiStep(now);
      expect(next).not.toBe(now);
      const moved = next.units.filter((u) => {
        const old = unit(now, u.id);
        return old && old.side === 'rebel' && (old.col !== u.col || old.row !== u.row);
      }).length;
      const rolled = (next.lastRoll?.rollId ?? 0) - (now.lastRoll?.rollId ?? 0);
      expect(moved).toBeLessThanOrEqual(1);
      expect(rolled).toBeLessThanOrEqual(1);
      expect(moved + rolled).toBeLessThanOrEqual(1);
      steps.push(`${now.phase}>${next.phase}`);
      now = next;
    }
    expect(now.active).toBe(1);
    expect(steps[0]).toMatch(/^play>/);
    expect(steps.length).toBeGreaterThan(2);
    expect(takeAiTurn(state).turn).toBe(2);
  });

  it('answers prompts that come up in the other player’s turn', () => {
    const state = battle('rebel', [echo('e', 4, 5), snow('s', 4, 4)], ['e'], ['retreat', 'miss', 'miss']);
    const shot = must(attackUnit(state, 'e', 's'));
    expect(computerActs(shot)).toBe(false);
    const away = must(setStandIn(shot, 'p_2', true));
    expect(computerActs(away)).toBe(true);
    const back = takeAiStep(away);
    expect(unit(back, 's')).toMatchObject({ col: 4, row: 3 });
    expect(computerActs(back)).toBe(false);
  });

  it('stops where a person has to decide', () => {
    const state = battle('rebel', [echo('e', 4, 5), snow('s', 4, 4)], ['e'], ['retreat', 'miss', 'miss']);
    state.players[0].isAi = true;
    expect(takeAiTurn(state).phase).toBe('retreat');
  });
});

describe('somebody is gone', () => {
  it('lets the computer finish a half-made choice, and gives the seat back', () => {
    const state = game();
    state.players[0].hand = ['rebel:direct-hq:0'];
    const ordering = must(toggleOrder(must(playCommand(state, 'rebel:direct-hq:0')), state.units.find((u) => u.side === 'rebel')!.id));
    const away = must(setStandIn(ordering, 'p_1', true));
    expect(away.players[0]).toMatchObject({ isAi: true, standIn: true, name: 'Rose' });
    expect(lastLine(away)).toBe('The computer plays for Rose now.');
    expect(logText(away, away.log.at(-1)!, 'rebel')).toBe('The computer plays for you now.');
    const moved = takeAiStep(away);
    expect(moved.phase).toBe('move');
    const back = must(setStandIn(moved, 'p_1', false));
    expect(back.players[0]).toMatchObject({ isAi: false, standIn: false });
    expect(back.phase).toBe('move');
    expect(logText(back, back.log.at(-1)!, 'rebel')).toBe('You are back.');
    expect(must(setStandIn(back, 'p_1', false))).toBe(back);
  });

  it('answers an open reroll, a support card without a unit and a lost ridge', () => {
    const roll = battle('rebel', [echo('e', 4, 5), snow('s', 4, 4)], ['e'], ['miss', 'miss', 'miss'], ['lets-finish-this']);
    const open = must(setStandIn(must(attackUnit(roll, 'e', 's')), 'p_1', true));
    expect(takeAiStep(open).phase).toBe('battle');
    const hurt = battle('rebel', [echo('e', 4, 5, 1), snow('s', 4, 4)], [], [], ['reserve-forces']);
    hurt.phase = 'play';
    const aiming = must(setStandIn(must(playCampaign(hurt, 'rebel:reserve-forces:0')), 'p_1', true));
    expect(aiming.aim).toBeNull();
    const ridge: HothState = { ...game('echo-evacuation'), phase: 'ridge-discard', ridgeDiscardSide: 'empire', resumePhase: 'battle' };
    const paid = takeAiStep(must(setStandIn(ridge, 'p_2', true)));
    expect(paid.phase).toBe('battle');
    expect(paid.players[1].hand).toHaveLength(3);
  });

  it('gives a computer seat to a person with a name of their own', () => {
    const state = createHothGame({ scenarioId: 'scout-mission', rebelName: 'Rose', empireName: 'Bo', aiSide: 'empire', seed: 3 });
    const taken = must(takeOverSeat(state, 'p_2', 'Ida'));
    expect(taken.players[1]).toMatchObject({ name: 'Ida', isAi: false });
    expect(lastLine(taken)).toBe('Ida plays for Bo now.');
    expect(must(takeOverSeat(state, 'p_2', 'rose')).players[1].name).toBe('rose 2');
    expect(takeOverSeat(state, 'p_1', 'Ida').ok).toBe(false);
  });
});

describe('goals', () => {
  it('names the hexes that count, on the map of each mission', () => {
    const count = (id: HothState['setup']['scenarioId']) => goalHexes(id).length;
    expect(count('scout-mission')).toBe(0);
    expect(count('successful-landings')).toBe(1);
    expect(count('retrieve-data')).toBe(1);
    expect(count('medevac')).toBe(2);
    expect(count('securing-positions')).toBe(3);
    expect(count('rebel-breakout')).toBe(10);
    expect(count('under-siege')).toBe(5);
    expect(count('enter-echo-base')).toBe(2);
    expect(count('last-stand')).toBe(2);
    expect(count('echo-evacuation')).toBe(11);
    for (const scenario of SCENARIOS) {
      for (const hex of goalHexes(scenario.id)) {
        expect(hex.col >= scenario.minCol && hex.col <= scenario.maxCol).toBe(true);
        expect(hex.row >= scenario.minRow && hex.row <= scenario.maxRow).toBe(true);
        expect(hex.text).toMatch(/\.$/);
      }
    }
  });

  it('writes down what each medal was for', () => {
    const state = game('successful-landings');
    expect(state.medalLog).toEqual([{ side: 'rebel', amount: 1, why: 'marked hex held' }]);
    const ion = game('protect-transports');
    ion.active = 0;
    ion.ionCharge = 3;
    const fired = must(fireIonCannon(ion));
    expect(fired.medalLog).toEqual([{ side: 'rebel', amount: 1, why: 'ion cannon fired' }]);
    expect(fired.news).toMatchObject({ kind: 'ion', side: 'rebel' });
  });

  it('tells what a pass costs', () => {
    const passed = must(passForAttrition(game('last-stand')));
    expect(passed.log.map((line) => line.text)).toContain('Rose passes: 5 cards out, 4 new in.');
  });
});

describe('a fallback order', () => {
  it('needs only one unit', () => {
    const state = battle('rebel', [echo('e', 4, 5), snow('s', 4, 0)], [], []);
    state.phase = 'play';
    state.players[0].hand = ['rebel:artillery-barrage:0'];
    const played = must(playCommand(state, 'rebel:artillery-barrage:0'));
    expect(must(lockOrders(must(toggleOrder(played, 'e')))).phase).toBe('move');
  });
});

describe('shield generators and the ion cannon', () => {
  const atCannon = (): HothState => {
    const state = createHothGame({ scenarioId: 'protect-transports', rebelName: 'Rose', empireName: 'Max', aiSide: 'none', seed: 5 });
    const cannon = state.structures.find((item) => item.kind === 'ion')!;
    state.terrain = {};
    state.units = [
      echo('e', cannon.col - 2, cannon.row),
      snow('s', cannon.col - 1, cannon.row),
      snow('t', cannon.col - 1, cannon.row - 1),
    ];
    state.phase = 'battle';
    return state;
  };

  it('belong to the Rebellion: only the Empire can fire at them', () => {
    const state = atCannon();
    const cannon = state.structures.find((item) => item.kind === 'ion')!;
    state.units[0] = echo('e', cannon.col, cannon.row - 1);
    state.orderedIds = ['e'];
    expect(legalTargets(state, 'e')).not.toContain(cannon.id);
    expect(why(attackUnit(state, 'e', cannon.id))).not.toBe('');
    state.active = 1;
    state.orderedIds = ['s'];
    expect(legalTargets(state, 's')).toContain(cannon.id);
    state.diceQueue = ['blast', 'miss', 'miss'];
    const shot = must(attackUnit(state, 's', cannon.id));
    expect(shot.winner).toBe(1);
    expect(shot.winReason).toMatch(/ion cannon/);
  });

  it('are what the computer of the Empire goes for', () => {
    let state = createHothGame({ scenarioId: 'protect-transports', rebelName: 'Rose', empireName: 'Max', aiSide: 'empire', seed: 5 });
    const cannon = state.structures.find((item) => item.kind === 'ion')!;
    state.terrain = {};
    state.units = [echo('e', 0, 6), snow('s', cannon.col, cannon.row - 4)];
    state.active = 1;
    state.phase = 'move';
    state.pendingCardId = 'empire:direct-hq:0';
    state.orderedIds = ['s'];
    const far = hexDistance(unit(state, 's')!, cannon);
    state = takeAiStep(state);
    expect(hexDistance(unit(state, 's')!, cannon)).toBeLessThan(far);
  });
});
