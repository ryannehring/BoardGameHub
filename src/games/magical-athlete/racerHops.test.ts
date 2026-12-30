import { describe, expect, it } from 'vitest';
import { createMagicalAthleteGame } from './engine';
import { hopLeadInMs, hopPath, hopStepMs, hopTravelMs, planHops, ROLL_TIMING } from './racerHops';
import { describeLatestRoll } from './RollSpotlight';
import { makeRacer } from './testRace';
import type { ActiveRacer } from './types';

describe('racer hops', () => {
  it('lands on every space in order, forwards or backwards', () => {
    expect(hopPath(3, 7)).toEqual([4, 5, 6, 7]);
    expect(hopPath(30, 26)).toEqual([29, 28, 27, 26]);
    expect(hopPath(5, 5)).toEqual([]);
  });

  it('stops on every space of a normal roll and speeds up long moves', () => {
    const { full, fast } = ROLL_TIMING;
    expect(hopStepMs(0, full)).toBe(0);
    expect(hopStepMs(1, full)).toBe(400);
    expect(hopStepMs(6, full)).toBe(400);
    expect(hopStepMs(10, full)).toBe(260);
    expect(hopStepMs(30, full)).toBe(110);
    expect(hopStepMs(6, fast)).toBeLessThanOrEqual(130);
    expect(hopStepMs(30, fast)).toBe(45);
    // Part of every hop is spent standing on the space.
    expect(hopTravelMs(400)).toBe(272);
  });

  it('waits a beat after the die lands before the first hop', () => {
    const { holdMs, tumbleMs } = ROLL_TIMING.full;
    const readyAt = 5000 + holdMs;
    expect(holdMs - tumbleMs).toBe(900);
    expect(ROLL_TIMING.fast.holdMs).toBeGreaterThan(ROLL_TIMING.fast.tumbleMs);
    expect(hopLeadInMs(5000, readyAt, false, 200)).toBe(holdMs);
    // The same state arriving again part-way (LAN echo) does not cut the pause short.
    expect(hopLeadInMs(5300, readyAt, true, 200)).toBe(holdMs - 300);
    // Long after the roll, moves start right away.
    expect(hopLeadInMs(60000, readyAt, false, 200)).toBe(40);
  });

  it('plans hops only for racers that moved and are still racing', () => {
    const drawn = new Map([
      ['a', 0],
      ['b', 5],
      ['c', 9],
    ]);
    const steps = planHops(drawn, [
      { instanceId: 'a', space: 4, eliminated: false },
      { instanceId: 'b', space: 5, eliminated: false },
      { instanceId: 'c', space: 2, eliminated: true },
      { instanceId: 'd', space: 1, eliminated: false }, // joined mid-race: drawn where it is
    ]);
    expect(steps).toEqual([1, 2, 3, 4].map((space) => ({ instanceId: 'a', space, kind: 'hop' })));
  });

  it('replays multiple racers in chronological leg order with a short pause between movements', () => {
    const drawn = new Map([
      ['lackey', 3],
      ['centaur', 2],
    ]);
    const racers = [
      { instanceId: 'lackey', space: 3, eliminated: false },
      { instanceId: 'centaur', space: 6, eliminated: false },
    ];
    const legs = [
      { id: 1, instanceId: 'lackey', from: 3, to: 5 },
      { id: 2, instanceId: 'centaur', from: 2, to: 6 },
      { id: 3, instanceId: 'lackey', from: 5, to: 3 },
    ];
    expect(planHops(drawn, racers, legs)).toEqual([
      { instanceId: 'lackey', space: 4, kind: 'hop' },
      { instanceId: 'lackey', space: 5, kind: 'hop' },
      { kind: 'pause' },
      { instanceId: 'centaur', space: 3, kind: 'hop' },
      { instanceId: 'centaur', space: 4, kind: 'hop' },
      { instanceId: 'centaur', space: 5, kind: 'hop' },
      { instanceId: 'centaur', space: 6, kind: 'hop' },
      { kind: 'pause' },
      { instanceId: 'lackey', space: 4, kind: 'hop' },
      { instanceId: 'lackey', space: 3, kind: 'hop' },
    ]);
    expect(ROLL_TIMING.full.betweenMs).toBeGreaterThan(ROLL_TIMING.fast.betweenMs);
    expect(ROLL_TIMING.fast.betweenMs).toBeGreaterThan(0);
  });

  it('lets a racer that is thrown out at the finish walk there first', () => {
    const out = { instanceId: 'a', space: 30, eliminated: true };
    const legs = [{ id: 1, instanceId: 'a', from: 28, to: 30 }];
    const steps = planHops(new Map([['a', 28]]), [out], legs);
    expect(steps).toEqual([
      { instanceId: 'a', space: 29, kind: 'hop' },
      { instanceId: 'a', space: 30, kind: 'hop' },
    ]);
    // The state arrives again on the way: the rest is still walked.
    expect(planHops(new Map([['a', 29]]), [out], [], steps.slice(1))).toEqual(steps.slice(1));
  });

  it('stops on a Whirl, then rides the tube without an extra pause, even if the state arrives again on the way', () => {
    const racer = { instanceId: 'a', space: 6, eliminated: false };
    const legs = [
      { id: 1, instanceId: 'a', from: 2, to: 4 },
      { id: 2, instanceId: 'a', from: 4, to: 6, tube: true },
    ];
    const steps = planHops(new Map([['a', 2]]), [racer], legs);
    expect(steps).toEqual([
      { instanceId: 'a', space: 3, kind: 'hop' },
      { instanceId: 'a', space: 4, kind: 'hop' },
      { instanceId: 'a', space: 4, kind: 'rest' },
      { instanceId: 'a', space: 6, kind: 'tube' },
    ]);
    expect(planHops(new Map([['a', 4]]), [racer], [], steps.slice(2))).toEqual(steps.slice(2));
  });
});

describe('roll pop-up', () => {
  const game = () => {
    const s = createMagicalAthleteGame({
      players: [
        { id: 'p_1', name: 'You', isAi: false, colorId: 'red' },
        { id: 'p_2', name: 'Fizzwick', isAi: true, colorId: 'blue' },
      ],
      edition: 'combined',
      seed: 42,
    });
    s.activeRacers = [
      makeRacer({ instanceId: 'r_1', racerId: 'legs', ownerId: 'p_2', isWeremouth: false, space: 4, eliminated: false }),
    ];
    return s;
  };

  it('names the racer and owner who rolled', () => {
    const s = game();
    s.lastDie = { seq: 3, value: 5, rollerName: 'Legs', label: 'Rolled 5', tone: 'good' };
    expect(describeLatestRoll(s)).toMatchObject({
      key: '42:3',
      value: 5,
      label: 'Rolled 5',
      tone: 'good',
      racerId: 'legs',
      ownerName: 'Fizzwick',
    });
  });

  it('still shows a roll whose racer has left the track, without a portrait', () => {
    const s = game();
    s.lastDie = { seq: 4, value: 2, rollerName: 'Somebody Gone', label: 'Rolled 2', tone: 'normal' };
    expect(describeLatestRoll(s)).toMatchObject({ value: 2, racerId: null, ownerName: null });
  });

  it('shows nothing before the first roll', () => {
    const s = game();
    s.lastDie = null;
    expect(describeLatestRoll(s)).toBeNull();
  });
});
