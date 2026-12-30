import { describe, expect, it } from 'vitest';
import { runSingleAiStep } from './ai';
import { applyAction, createMagicalAthleteGame, getActiveActors, getPlayer } from './engine';
import type { EditionMode, MagicalAthleteState } from './types';

type Outcome = { state: MagicalAthleteState; error: string | null; stalled: boolean };

/** Plays an all-AI tournament the way the app's AI runner does, one step at a time. */
function playAllAi(edition: EditionMode, players: number, seed: number, maxSteps = 8000): Outcome {
  let s = createMagicalAthleteGame({
    players: Array.from({ length: players }, (_, i) => ({ id: `p_${i + 1}`, name: `Bot ${i + 1}`, isAi: true, colorId: 'red' })),
    edition,
    seed: seed * 7919 + players,
  });
  for (let i = 0; i < maxSteps && s.phase !== 'game_over'; i += 1) {
    if (s.phase === 'race_summary') {
      s = applyAction(s, { type: 'START_NEXT_RACE' });
      continue;
    }
    let next: ReturnType<typeof runSingleAiStep>;
    try {
      next = runSingleAiStep(s);
    } catch (e) {
      return { state: s, error: (e as Error).message, stalled: false };
    }
    if (!next) {
      // The app would wait forever if an AI seat owes a decision but cannot act.
      const stalled = getActiveActors(s).some((id) => getPlayer(s, id)?.isAi);
      return { state: s, error: null, stalled };
    }
    s = next;
  }
  return { state: s, error: null, stalled: false };
}

describe('Magical Athlete all-AI self-play', () => {
  // Each seed used to throw mid-turn (the AI runner then never moved again) or loop forever.
  it.each([
    ['combined', 3, 6, 'a Party Pooper step finished the race before the reroll'],
    ['combined', 5, 1, 'a Lackey step finished the race in the middle of a main move'],
    ['combined', 5, 92, "a Scoocher hop off Diva's swap finished the race during start-of-turn"],
    ['combined', 4, 25, 'M.O.U.T.H. chomped the Cheerleader during Rah Rah, leaving a stale pre-roll prompt'],
    ['original', 3, 17, 'Flip Flop and Copy Cat traded places forever'],
    ['second_wind', 5, 24, 'Switcharoo swaps kept pushing back Stunner’s turn, so racers stuck at the 4↔6 Whirl never escaped'],
  ] as const)('%s, %i players, seed %i finishes (%s)', (edition, players, seed, _cause) => {
    const out = playAllAi(edition, players, seed);
    expect(out.error).toBeNull();
    expect(out.stalled).toBe(false);
    expect(out.state.phase).toBe('game_over');
  });

  it.each(
    (['combined', 'original', 'second_wind'] as EditionMode[]).flatMap((edition) => [2, 3, 4, 5, 6].map((players) => [edition, players] as const))
  )('%s with %i players: six tournaments finish without an error or a computer player that stands still', (edition, players) => {
    for (let seed = 1; seed <= 6; seed += 1) {
      const out = playAllAi(edition, players, seed);
      expect({ seed, error: out.error, stalled: out.stalled, phase: out.state.phase }).toEqual({ seed, error: null, stalled: false, phase: 'game_over' });
    }
  }, 60000);
});
