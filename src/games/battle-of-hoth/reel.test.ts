import { describe, expect, it } from 'vitest';
import { attackUnit, createHothGame, lockOrders, moveUnit, playCommand, reachableHexes, toggleOrder, type HothState, type StepResult } from './hothEngine';
import { arrive, closeBeat, isSettled, rested, startReel, type ReelRules } from './reel';

const done = (result: StepResult): HothState => {
  if (!result.ok) throw new Error(result.error);
  return result.state;
};
const watching: ReelRules = { scenes: true, mine: () => false };
const playing: ReelRules = { scenes: true, mine: (s) => s.active === 0 };

/** A Rebel card, an order, a move and an attack, one table after the other. */
function turn(): HothState[] {
  const base = createHothGame({ scenarioId: 'scout-mission', rebelName: 'Ana', empireName: 'Ben', aiSide: 'none', seed: 2, campaignEnabled: false });
  const me = { ...base.units.find((u) => u.kind === 'echo')!, col: 4, row: 5 };
  const foe = { ...base.units.find((u) => u.kind === 'snowtrooper')!, col: 4, row: 2, figures: 4 };
  const start: HothState = {
    ...base, terrain: {}, units: [me, foe], diceQueue: ['blast', 'miss', 'miss', 'miss'],
    players: [{ ...base.players[0], hand: ['rebel:assault-center:0'] }, base.players[1]],
  };
  const card = done(playCommand(start, start.players[0].hand[0]!));
  const picked = card.phase === 'order' ? done(toggleOrder(card, me.id)) : card;
  const ordered = picked.phase === 'order' ? done(lockOrders(picked)) : picked;
  const to = reachableHexes(ordered, me.id).find((hex) => !hex.rushed && hex.row === 4)!;
  const moved = done(moveUnit(ordered, me.id, to.col, to.row));
  const shot = done(attackUnit({ ...moved, phase: 'battle' }, me.id, foe.id));
  return [start, card, ordered, moved, shot];
}

describe('what a screen shows', () => {
  it('starts with the newest table, and tells nothing again after a reload', () => {
    const [, , , , shot] = turn();
    expect(isSettled(startReel(shot!))).toBe(true);
    expect(startReel(shot!).beats).toEqual([]);
  });

  it('shows the others a card before anything lights up', () => {
    const [start, card] = turn();
    const reel = arrive(startReel(start!), card!, watching);
    expect(reel.beats.map((b) => b.kind)).toEqual(['news']);
    expect(reel.view).toBe(start);
    expect(closeBeat(reel, watching).view).toBe(card);
  });

  it('shows the player no pop-up for their own card', () => {
    const [start, card] = turn();
    const reel = arrive(startReel(start!), card!, playing);
    expect(reel.beats).toEqual([]);
    expect(reel.view).toBe(card);
  });

  it('lets others follow one step after the other, and does not hold up whoever moves', () => {
    const [, , ordered, moved, shot] = turn();
    const watched = arrive(startReel(ordered!), moved!, watching);
    expect([watched.view, watched.resting]).toEqual([moved, true]);
    expect(watched.trail).toHaveLength(1);
    const more = arrive(watched, shot!, watching);
    expect(more.beats).toEqual([]);
    expect(rested(more, watching).beats.map((b) => b.kind)).toEqual(['roll']);
    const own = arrive(startReel(ordered!), moved!, playing);
    expect([own.view, own.resting]).toEqual([moved, false]);
  });

  it('keeps the losses to itself until the dice have been told', () => {
    const [, , , moved, shot] = turn();
    const reel = arrive(startReel(moved!), shot!, playing);
    expect(reel.beats.map((b) => b.kind)).toEqual(['roll']);
    expect(reel.view.units).toBe(moved!.units);
    const after = closeBeat(reel, playing);
    expect(after.view).toBe(shot);
    expect(isSettled(after)).toBe(true);
  });

  it('goes straight on without pop-ups', () => {
    const [, , , moved, shot] = turn();
    expect(arrive(startReel(moved!), shot!, { ...playing, scenes: false }).view).toBe(shot);
  });

  it('puts dice that may be rolled again on the table at once', () => {
    const [, , , moved, shot] = turn();
    const open: HothState = { ...shot!, phase: 'reroll', lastRoll: { ...shot!.lastRoll!, open: true } };
    const reel = arrive(startReel(moved!), open, playing);
    expect([reel.view, reel.beats]).toEqual([open, []]);
    const again: HothState = { ...shot!, news: { id: 9, side: 'rebel', kind: 'support', told: '' }, lastRoll: { ...shot!.lastRoll!, rollId: 2, again: [1] } };
    expect(arrive(reel, again, watching).beats.map((b) => b.kind)).toEqual(['roll']);
  });

  it('jumps when nobody looks, and when a step is taken back', () => {
    const [start, card, ordered] = turn();
    expect(isSettled(arrive(startReel(start!), card!, { ...watching, hurry: true }))).toBe(true);
    const back = arrive(arrive(startReel(card!), ordered!, playing), card!, playing);
    expect(back.view).toBe(card);
    const other = { ...start!, seed: 99 };
    expect(arrive(startReel(ordered!), other, watching).view).toBe(other);
  });
});
