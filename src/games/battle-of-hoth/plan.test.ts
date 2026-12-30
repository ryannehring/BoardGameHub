import { describe, expect, it } from 'vitest';
import { attackUnit, cardPlayable, createHothGame, lockMovement, lockOrders, moveUnit, playCommand, reachableHexes, toggleOrder, type HothState, type StepResult } from './hothEngine';
import { canGoBack, nobodyFires, previewCard, readyUnits, sectionReach, shotChoices } from './plan';

const done = (result: StepResult): HothState => {
  if (!result.ok) throw new Error(result.error);
  return result.state;
};
const base = (hand?: string[]): HothState => {
  const game = createHothGame({ scenarioId: 'scout-mission', rebelName: 'Ana', empireName: 'Ben', aiSide: 'none', seed: 2, campaignEnabled: false });
  return hand ? { ...game, players: [{ ...game.players[0], hand }, game.players[1]] } : game;
};

describe('what a card would do', () => {
  it('lights up the units it reaches, and does not touch the table', () => {
    const state = base();
    const before = JSON.stringify(state);
    for (const uid of state.players[0].hand) {
      const { units, note } = previewCard(state, uid);
      expect(note.length).toBeGreaterThan(10);
      if (cardPlayable(state, uid)) for (const id of units) expect(state.units.find((u) => u.id === id)?.side).toBe('rebel');
    }
    expect(JSON.stringify(state)).toBe(before);
  });

  it('says that a card without a unit brings a new one', () => {
    const state = base(['rebel:raid-left:0', 'rebel:raid-right:0']);
    const right: HothState = { ...state, units: state.units.map((u) => (u.side === 'rebel' ? { ...u, col: 8 } : u)) };
    expect(previewCard(right, 'rebel:raid-left:0')).toEqual({ units: [], note: expect.stringContaining('Swap it') });
    expect(previewCard(right, 'rebel:raid-right:0').units.length).toBeGreaterThan(0);
    // Special Orders holds the end of the turn open, so it is still the same player's turn.
    const support: HothState = { ...right, players: [{ ...right.players[0], campaign: ['rebel:special-orders:0'], discard: ['rebel:direct-hq:0'] }, right.players[1]] };
    expect(done(playCommand(support, 'rebel:raid-left:0')).phase).toBe('draw');
    expect(previewCard(support, 'rebel:raid-left:0')).toEqual({ units: [], note: expect.stringContaining('Swap it') });
  });
});

describe('a turn on the map', () => {
  const start = base(['rebel:assault-center:0']);
  const near: HothState = {
    ...start, terrain: {},
    units: start.units.map((u) => (u.id === start.units.find((e) => e.side === 'empire')!.id ? { ...u, col: 4, row: 2 } : u)),
  };
  const mine = { ...near.units.find((u) => u.side === 'rebel')!, col: 4, row: 5 };
  const table: HothState = { ...near, units: [mine, ...near.units.filter((u) => u.side === 'empire')] };

  it('counts the units in each part of the map', () => {
    const uid = 'rebel:orders-from-princess:0';
    const state = base([uid]);
    const played = done(playCommand(state, uid));
    if (played.phase === 'choose-section') expect(sectionReach(played).map((p) => p.label)).toEqual(['Left', 'Center', 'Right']);
  });

  it('knows a card that lets nobody fire', () => {
    const uid = 'rebel:pressing-forward:0';
    const order = done(playCommand({ ...table, players: [{ ...table.players[0], hand: [uid] }, table.players[1]] }, uid));
    const moving = done(lockOrders(done(toggleOrder(order, mine.id))));
    expect(nobodyFires(moving)).toBe(true);
    expect(nobodyFires({ ...moving, unbuffedIds: [mine.id] })).toBe(false);
    expect(nobodyFires({ ...moving, unbuffedIds: [mine.id], units: [] })).toBe(true);
    expect(nobodyFires(done(lockOrders(done(toggleOrder(done(playCommand(base(['rebel:direct-hq:0']), 'rebel:direct-hq:0')), table.units[0]!.id)))))).toBe(false);
  });

  it('knows who can still act, and at whom', () => {
    const card = done(playCommand(table, 'rebel:assault-center:0'));
    const ordered = card.phase === 'order' ? done(lockOrders(done(toggleOrder(card, mine.id)))) : card;
    expect(readyUnits(ordered)).toEqual([mine.id]);
    const to = reachableHexes(ordered, mine.id).find((hex) => !hex.rushed && hex.row === 4)!;
    const moved = done(moveUnit(ordered, mine.id, to.col, to.row));
    expect(readyUnits(moved)).toEqual([]);
    const battle = done(lockMovement(moved));
    const [shot] = shotChoices(battle, mine.id);
    expect(shot).toMatchObject({ name: 'Snowtroopers', hexes: 2, detail: '4 figures left' });
    expect(shot!.odds!.dice).toBe(2);
    expect(canGoBack(ordered, moved)).toBe(true);
    expect(canGoBack(table, moved)).toBe(true);
    const fired = done(attackUnit(battle, mine.id, shot!.id));
    expect(canGoBack(moved, fired)).toBe(false);
  });

  it('does not set the table back when somebody else has taken the seat', () => {
    const card = done(playCommand(table, 'rebel:assault-center:0'));
    const taken: HothState = { ...card, players: [{ ...card.players[0], standIn: true, isAi: true }, card.players[1]] };
    expect(canGoBack(table, taken)).toBe(false);
  });
});
