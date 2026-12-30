import { describe, expect, it } from 'vitest';
import { playComputerStep } from './ai';
import { DRILLER_CARDS } from './data';
import { breakBarrier, completeUpkeep, convertFuelToDrill, convertFuelToMove, createDrillersGame, drillCorridor, finishOperations, getActivePlayer, mineMineral, moveMech, setStandIn, takeEmergencyDamage } from './engine';
import { digQuestion, endQuestion, finalRows, logText, momentText, newsFor, nextLabel, nowText, playText, sellQuestion, targetText, tieText, winnersOf } from './tell';
import type { DrillersState } from './types';

const game = (seed = 5, computers = 0, seats = 2) =>
  createDrillersGame({
    players: [
      { id: 'p1', name: 'Harry', mechId: 'titan' as const, isAI: computers > 1 },
      { id: 'p2', name: 'Rose', mechId: 'strider' as const, isAI: computers > 0 },
      { id: 'p3', name: 'Ida', mechId: 'vector' as const },
    ].slice(0, seats),
    seed,
  });
const line = (state: DrillersState, meId: string | null = 'p1') => nowText({ state, meId, mine: getActivePlayer(state).id === meId && !getActivePlayer(state).isAI });
const steps = (state: DrillersState, ...moves: ((s: DrillersState) => DrillersState)[]) => moves.reduce((s, move) => {
  const next = move(s);
  expect(next).not.toBe(s);
  return next;
}, state);
const down = (s: DrillersState) => moveMech(s, 'down');

describe('Drillers in plain words', () => {
  it('says whose turn it is and what to do now', () => {
    let state = game();
    expect(line(state)).toBe('Your turn! Get a Move from a card or for 3 fuel, and drive down.');
    expect(line(state, 'p2')).toBe('Harry’s turn, on the Surface.');
    expect(line(game(5, 0, 3), 'p2')).toBe('Harry’s turn, on the Surface. You are next.');
    expect(line(game(5, 0, 3), 'p3')).toBe('Harry’s turn, on the Surface.');
    expect(line(state, null)).toBe('You are watching. Harry’s turn, on the Surface.');
    expect(nowText({ state: game(5, 2), meId: null, mine: false, shared: true })).toBe('Harry’s turn, on the Surface.');
    expect(nowText({ state, meId: 'p1', mine: true, shared: true })).toMatch(/^Harry, your turn!/);
    state = steps(state, convertFuelToMove);
    expect(line(state)).toBe('1 Move: tap Down to drive into the mine.');
    state = steps(state, down, convertFuelToDrill);
    expect(line(state)).toBe('1 Drill: tap ore or a tunnel.');
    state = steps(state, (s) => drillCorridor(s, 1, 'c1-a'));
    expect(line(state)).toBe('Floor 1: play a card, or pay fuel for a Drill or a Move.');
    expect(nextLabel(state, state.players[0])).toBe('End turn');
    state = steps(state, finishOperations);
    expect(line(state)).toBe('Tap the cards you want to keep: 1 is free, each more costs 1 fuel.');
    expect(nextLabel(state, state.players[0])).toBe('Keep 1, draw 3');
  });

  it('asks before Drills, a chance or a turn are lost, and not in a normal turn', () => {
    let state = game();
    expect(endQuestion(state, state.players[0])?.yes).toBe('Go shopping');
    state = steps(state, convertFuelToMove, down, convertFuelToDrill);
    expect(endQuestion(state, state.players[0])?.title).toBe('You still have 1 Drill');
    state = steps(state, (s) => mineMineral(s, 1, 0));
    expect(endQuestion(state, state.players[0])).toBeNull();
    state.endgameTriggeredBy = 'p2';
    expect(endQuestion(state, state.players[0])?.text).toContain('1 point.');
    expect(line(state)).toBe('Get up if you can: Floor 1 costs 1 point.');
    state.players[0].fuel = 10;
    state = steps(state, convertFuelToDrill);
    const lastTurnWithDrills = endQuestion(state, state.players[0]);
    expect(lastTurnWithDrills?.title).toBe('Stay on Floor 1?');
    expect(lastTurnWithDrills?.text).toContain('1 point.');
    expect(lastTurnWithDrills?.text).toContain('1 Drill');
  });

  it('matches ore chip pricing to the Surface chart, caps Overdrive log fuel, and summarizes milestones cleanly', () => {
    let state = game();
    const harry = state.players[0];
    harry.cargo = ['silver'];
    expect(targetText(state, harry, harry, { kind: 'ore', floor: 1, mineral: 'silver' })).toContain('2 credits');
    harry.fuel = 9;
    state = takeEmergencyDamage(state);
    expect(state.log[0].text).toBe('used Overdrive: +1 fuel for a Damage card.');

    let burst = game();
    const p1 = burst.players[0];
    burst.floors[2].revealed = false;
    burst.floors[3].revealed = false;
    p1.floor = 3;
    p1.progressTiles = Array.from({ length: 9 }, (_, i) => ({ id: `x${i}`, name: 'Tunnel', kind: 'corridor' as const, floor: 1, vp: 2 }));
    burst.pool.drills = 3;
    burst = breakBarrier(burst, 4);
    expect(newsFor(burst, 'p2', 'p2').some((l) => l.includes('broke the Titan Blast Door'))).toBe(true);
    burst = steps(burst, finishOperations, (s) => completeUpkeep(s));
    expect(newsFor(burst, 'p2', 'p2')).toEqual([
      'Harry broke the Titan Blast Door, was first to 3, 5, 7 and 9 places on the track and is on Floor 4 now. That started the last round.',
    ]);
  });

  it('warns before the last place on the track is taken', () => {
    const state = game();
    const harry = state.players[0];
    expect(digQuestion(state, harry)).toBeNull();
    harry.progressTiles = Array.from({ length: 9 }, (_, i) => ({ id: `t${i}`, name: 'Tunnel', kind: 'corridor' as const, floor: 1, vp: 2 }));
    expect(digQuestion(state, harry)?.title).toBe('Fill your track?');
    expect(sellQuestion(state, harry, ['ruby'])).toBeNull();
    harry.market.ruby = 2;
    expect(sellQuestion(state, harry, ['ruby'])?.text).toContain('one piece');
  });

  it('tells a whole turn in one sentence, and what one has done oneself at once', () => {
    let state = steps(game(), convertFuelToMove, down, convertFuelToDrill, (s) => drillCorridor(s, 1, 'c1-a'));
    expect(newsFor(state, 'p1', 'p1')).toEqual(['You dug the Old Vent Tunnel: +2 points and 1 credit. 2 silver can be taken there now.']);
    expect(newsFor(state, 'p2', 'p2')[0]).toMatch(/^Harry dug the Old Vent Tunnel/);
    state = steps(state, finishOperations, (s) => completeUpkeep(s));
    expect(newsFor(state, 'p2', 'p2')).toEqual(['Harry dug the Old Vent Tunnel and is on Floor 1 now.']);
    expect(newsFor(state, 'p1', 'p1')).toEqual(['You dug the Old Vent Tunnel and are on Floor 1 now.']);
    state = steps(setStandIn(state, 'p2', true), playComputerStep);
    expect(logText(state.log[0], 'p2')).toMatch(/^The computer \(for you\) /);
    expect(line(state, 'p2')).toMatch(/^The computer plays for you/);
  });

  it('has words for every card and every big moment', () => {
    for (const def of DRILLER_CARDS) expect(playText(def), def.id).not.toBe('');
    const state = game();
    const [harry] = state.players;
    expect(momentText({ kind: 'tunnel', tileId: 'c1-b' }, state, harry, 'p1')).toMatchObject({ title: 'You dug the Silver Seam!', text: '2 points and 1 fuel for you, and new ore on Floor 1.' });
    expect(momentText({ kind: 'barrier', tileId: 'b-4' }, state, harry, 'p2').text).toBe('4 points, a battery and 2 credits for Harry. Everybody can dig in the Deep Vaults now. And the advanced shop shows 5 cards.');
    expect(momentText({ kind: 'milestone', milestoneId: 'ms-deep-pioneer' }, state, harry, 'p2').text).toBe('3 points for Harry. You get 2 credits.');
    expect(momentText({ kind: 'last-round', allDug: false }, state, harry, null).text).toMatch(/^Harry’s track is full\. Everybody else gets one more turn\./);
  });

  it('counts exactly the final scores, and shares only a complete tie', () => {
    for (let seed = 1; seed <= 4; seed++) {
      let state = game(seed, 2);
      for (let i = 0; i < 3000 && !state.finished; i++) state = playComputerStep(state);
      expect(state.finished).toBe(true);
      const rows = finalRows(state);
      for (const s of state.scores) expect(rows.reduce((n, r) => n + r.points[s.playerId], 0)).toBe(s.totalVP);
      expect(winnersOf(state)).toContain(state.winnerId);
      expect(line(state)).toBe('That was the last turn. Now the points are counted.');
      const [first, second] = state.scores;
      Object.assign(second, { totalVP: first.totalVP, remainingCredits: first.remainingCredits - 1 });
      expect(tieText(state)).toBe('A tie, and more credits left decide it');
      Object.assign(second, { remainingCredits: first.remainingCredits, remainingFuel: first.remainingFuel });
      expect(winnersOf(state)).toHaveLength(2);
      expect(tieText(state)).toBeUndefined();
    }
  });
});
