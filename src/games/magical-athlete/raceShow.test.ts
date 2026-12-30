import { describe, expect, it } from 'vitest';
import { applyAction, getRacer, moveRacer } from './engine';
import { makeRacingSandbox, plain, racer, rig } from './testRace';
import type { CutsceneEvent, MagicalAthleteState } from './types';
import { queueUp, scenesToPlay, tableBefore, type Step } from './useRaceShow';

const every = () => true;
const kinds = (scenes: CutsceneEvent[]) => scenes.map((c) => c.kind);

/** Duelist wins its duel against b, on the space where they stand. */
function duel(space: number): { seen: MagicalAthleteState; now: MagicalAthleteState } {
  const s = makeRacingSandbox([racer('d', 'duelist', 'p_1', space - 2), plain('b', 'p_2', space), plain('c', 'p_3', 4)]);
  moveRacer(s, getRacer(s, 'd')!, 2, { cause: 'power' });
  rig(s, 6, 1);
  return { seen: s, now: applyAction(s, { type: 'REACTION_DECIDE', playerId: 'p_1', accept: true, targetInstanceId: 'b' }) };
}

describe('the table behind a pop-up', () => {
  it('waits with the walk, and with the words about it, until the pop-up is over', () => {
    const { seen, now } = duel(10);
    const scene = now.lastCutscene!;
    const table = tableBefore(seen, now, scene);
    expect(getRacer(table, 'd')!.space).toBe(10);
    expect(getRacer(now, 'd')!.space).toBe(12);
    expect(table.log.some((e) => e.text.startsWith('DUEL!'))).toBe(false);
    expect(table.moveTrail!.length).toBe(now.moveTrail!.length - 1);
  });

  it('keeps a racer on the track that the pop-up is about to throw out', () => {
    const seen = makeRacingSandbox([racer('m', 'mouth', 'p_1', 3), plain('b', 'p_2', 5), plain('c', 'p_3', 20)]);
    const now = structuredClone(seen);
    moveRacer(now, getRacer(now, 'm')!, 2, { cause: 'main' });
    expect(getRacer(tableBefore(seen, now, now.lastCutscene!), 'b')).toMatchObject({ space: 5, eliminated: false });
    expect(getRacer(now, 'b')!.eliminated).toBe(true);
  });

  it('changes nothing for a pop-up without places, and for matches from before', () => {
    const { seen, now } = duel(10);
    expect(tableBefore(seen, now, { ...now.lastCutscene!, before: undefined })).toBe(seen);
  });
});

describe('the pop-ups that a device still has to play', () => {
  const scene = (id: number, kind: CutsceneEvent['kind']) => ({ id, kind, title: '', subtitle: '', accentColor: '' }) as CutsceneEvent;
  const table = (...recentCutscenes: CutsceneEvent[]) => ({ ...makeRacingSandbox([plain('a', 'p_1', 0), plain('b', 'p_2', 0)]), recentCutscenes });

  it('shows the duel that ends a race, and then the result', () => {
    const { now } = duel(29);
    const s = structuredClone(now);
    moveRacer(s, getRacer(s, 'b')!, 1, { cause: 'main' });
    expect(kinds(scenesToPlay(s, 0, every))).toEqual(['duel', 'podium']);
  });

  it('plays none of them twice, and none of the last race when the next one has begun', () => {
    const s = table(scene(1, 'lineup'), scene(2, 'elimination'), scene(3, 'podium'), scene(4, 'lineup'), scene(5, 'duel'));
    expect(scenesToPlay(s, 0, every).map((c) => c.id)).toEqual([4, 5]);
    expect(scenesToPlay(s, 4, every).map((c) => c.id)).toEqual([5]);
    expect(scenesToPlay(s, 5, every)).toEqual([]);
  });

  it('tells only the newest result, and leaves out what this device does not play', () => {
    const s = table(scene(2, 'podium'), scene(3, 'duel'), scene(4, 'podium'));
    expect(scenesToPlay(s, 0, every).map((c) => c.id)).toEqual([3, 4]);
    expect(scenesToPlay(s, 0, (c) => c.kind !== 'podium').map((c) => c.id)).toEqual([3]);
  });

  it('knows the end of a match that was saved before the final count was there', () => {
    expect(scenesToPlay(table(scene(8, 'podium'), scene(9, 'victory')), 7, every).map((c) => c.id)).toEqual([8]);
  });
});

describe('a device that is behind', () => {
  const start = makeRacingSandbox([plain('a', 'p_1', 0), plain('b', 'p_2', 0)]);
  /** The table after so many moves of racer a, each with a pop-up. */
  const after = (moves: number): MagicalAthleteState => ({
    ...start, nextEventId: start.nextEventId + moves, activeRacers: start.activeRacers.map((r) => (r.instanceId === 'a' ? { ...r, space: moves } : r)),
    lastCutscene: moves ? { id: moves, kind: 'duel', title: '', subtitle: '', accentColor: '' } : null,
  });
  const line = (steps: readonly Step[]) => steps.map(({ table, after: scene }) => [getRacer(table, 'a')!.space, scene]);
  const first: Step[] = [{ table: after(0), after: 0 }];

  it('shows one step after the other, each with its own pop-ups', () => {
    expect(line(queueUp(queueUp(first, after(1)), after(2)))).toEqual([[0, 0], [1, 0], [2, 1]]);
  });

  it('does not wait for a table without anything new to watch', () => {
    const chosen = { ...after(1), promptQueue: [], nextEventId: 99 };
    const steps = queueUp(queueUp(first, after(1)), chosen);
    expect(line(steps)).toEqual([[0, 0], [1, 0]]);
    expect(steps[1].table).toBe(chosen);
  });

  it('forgets a move that the room has refused', () => {
    expect(line(queueUp(queueUp(first, after(2)), after(1)))).toEqual([[0, 0], [1, 0]]);
  });

  it('leaves out the oldest steps when too many wait, and never the one on the screen', () => {
    expect(line([1, 2, 3, 4, 5].reduce<Step[]>((steps, n) => queueUp(steps, after(n)), first))).toEqual([[0, 0], [3, 2], [4, 3], [5, 4]]);
  });
});
