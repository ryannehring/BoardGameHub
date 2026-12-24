import { describe, expect, it } from 'vitest';
import { catchUp, goesOn, stepOn, waitSince, type Place } from './resume';

const steps = [{ name: 'hush', ms: 1000 }, { name: 'count', ms: 2000 }, { name: 'end', ms: 3000 }];
const place: Place = { seed: 7, id: 12, moment: { at: 1, since: 50_000 }, left: 51_000 };

describe('A page that is reloaded in the middle of a show', () => {
  it('goes on with the event it was telling', () => {
    expect(goesOn(place, 7, [8, 11, 12], 53_000)).toBe(true);
    // Something else has happened in the meantime: that comes next.
    expect(goesOn(place, 7, [11, 12, 19], 53_000)).toBe(true);
  });

  it('tells what has happened while it was away', () => {
    // It had told everything up to number 11 and was waiting. If nothing came, the table is as it was.
    const idle: Place = { ...place, moment: null };
    expect(goesOn(idle, 7, [8, 11], 53_000)).toBe(false);
    expect(goesOn(idle, 7, [8, 11, 17], 53_000)).toBe(true);
  });

  it('starts from the table as it is if the others are long past that', () => {
    expect(goesOn(null, 7, [12], 53_000)).toBe(false);
    expect(goesOn(place, 8, [12], 53_000)).toBe(false);
    expect(goesOn(place, 7, [12, 13, 14, 15], 53_000)).toBe(false);
    expect(goesOn(place, 7, [12], 51_000 + 61_000)).toBe(false);
  });
});

describe('A clock that everybody watches', () => {
  const wait = { key: 'dusk-3-17', since: 50_000 };

  it('goes on after a reload instead of starting again', () => {
    expect(waitSince(wait, 'dusk-3-17', 18_000, 57_000)).toBe(50_000);
    // It ran out while the page was away, and the others have been waiting ever since.
    expect(waitSince(wait, 'dusk-3-17', 18_000, 70_000)).toBe(50_000);
  });

  it('starts for anything else', () => {
    expect(waitSince(null, 'dusk-3-17', 18_000, 57_000)).toBe(57_000);
    expect(waitSince(wait, 'dusk-3-21', 18_000, 57_000)).toBe(57_000);
    expect(waitSince(wait, 'dusk-3-17', 18_000, 200_000)).toBe(200_000);
  });
});

describe('Shows that play in step on every screen', () => {
  const start = { at: 0, since: 50_000 };

  it('find the step the TV has got to, and when that one began', () => {
    expect(catchUp(steps, start, 50_000)).toEqual(start);
    expect(catchUp(steps, start, 50_999)).toEqual(start);
    expect(catchUp(steps, start, 51_000)).toEqual({ at: 1, since: 51_000 });
    expect(catchUp(steps, start, 52_500)).toEqual({ at: 1, since: 51_000 });
    expect(catchUp(steps, { at: 1, since: 51_000 }, 53_000)).toEqual({ at: 2, since: 53_000 });
    // They end with the last step, however late it is.
    expect(catchUp(steps, start, 150_000)).toEqual({ at: 2, since: 53_000 });
    expect(catchUp(steps, { at: 5, since: 50_000 }, 50_000)).toEqual({ at: 2, since: 50_000 });
  });

  it('go one step on, or as many as a phone has slept through', () => {
    expect(stepOn(steps, start, 51_004)).toEqual({ at: 1, since: 51_000 });
    expect(stepOn(steps, start, 53_500)).toEqual({ at: 2, since: 53_000 });
    // A clock that is a little off never plays the same step twice.
    expect(stepOn(steps, start, 50_998)).toEqual({ at: 1, since: 50_998 });
  });

  it('never get past a step that waits for somebody', () => {
    expect(catchUp(steps, start, 150_000, (step) => step.name === 'hush')).toEqual(start);
    expect(catchUp(steps, start, 150_000, (step, ms) => step.name === 'count' && ms < 500_000)).toEqual({ at: 1, since: 51_000 });
  });
});
