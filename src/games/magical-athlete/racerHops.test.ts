import { describe, expect, it } from 'vitest';
import { createMagicalAthleteGame } from './engine';
import { hopLeadInMs, hopPath, hopStepMs, hopTravelMs, planHops, ROLL_HOLD_MS, ROLL_TUMBLE_MS } from './racerHops';
import { describeLatestRoll } from './RollSpotlight';
import type { ActiveRacer } from './types';

describe('racer hops', () => {
  it('lands on every space in order, forwards or backwards', () => {
    expect(hopPath(3, 7)).toEqual([4, 5, 6, 7]);
    expect(hopPath(30, 26)).toEqual([29, 28, 27, 26]);
    expect(hopPath(5, 5)).toEqual([]);
  });

  it('stops on every space of a normal roll and speeds up long moves', () => {
    expect(hopStepMs(0)).toBe(0);
    expect(hopStepMs(1)).toBe(400);
    expect(hopStepMs(6)).toBe(400);
    expect(hopStepMs(10)).toBe(260);
    expect(hopStepMs(30)).toBe(110);
    // Part of every hop is spent standing on the space.
    expect(hopTravelMs(400)).toBe(272);
  });

  it('waits a beat after the die lands before the first hop', () => {
    const readyAt = 5000 + ROLL_HOLD_MS;
    expect(ROLL_HOLD_MS - ROLL_TUMBLE_MS).toBe(900);
    expect(hopLeadInMs(5000, readyAt, false, 200)).toBe(ROLL_HOLD_MS);
    // The same state arriving again part-way (LAN echo) does not cut the pause short.
    expect(hopLeadInMs(5300, readyAt, true, 200)).toBe(ROLL_HOLD_MS - 300);
    // Long after the roll, moves start right away.
    expect(hopLeadInMs(60000, readyAt, false, 200)).toBe(40);
  });

  it('plans hops only for racers that moved and are still racing', () => {
    const drawn = new Map([
      ['a', 0],
      ['b', 5],
      ['c', 9],
    ]);
    const paths = planHops(drawn, [
      { instanceId: 'a', space: 4, eliminated: false },
      { instanceId: 'b', space: 5, eliminated: false },
      { instanceId: 'c', space: 2, eliminated: true },
      { instanceId: 'd', space: 1, eliminated: false }, // joined mid-race: drawn where it is
    ]);
    expect(paths).toEqual({ a: [1, 2, 3, 4] });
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
      { instanceId: 'r_1', racerId: 'legs', ownerId: 'p_2', isWeremouth: false, space: 4, eliminated: false } as ActiveRacer,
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
