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
    let step: ReturnType<typeof runSingleAiStep>;
    try {
      step = runSingleAiStep(s);
    } catch (e) {
      return { state: s, error: (e as Error).message, stalled: false };
    }
    if (!step) {
      // The app's runner would wait forever if an AI seat owes a decision but cannot act.
      const stalled = getActiveActors(s).some((id) => getPlayer(s, id)?.isAi);
      return { state: s, error: null, stalled };
    }
    s = step.nextState;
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
  ] as const)('%s, %i players, seed %i finishes (%s)', (edition, players, seed, _cause) => {
    const out = playAllAi(edition, players, seed);
    expect(out.error).toBeNull();
    expect(out.stalled).toBe(false);
    expect(out.state.phase).toBe('game_over');
  });

  it('plays 90 tournaments across editions and table sizes without throwing or stalling', () => {
    const problems: string[] = [];
    for (const edition of ['combined', 'original', 'second_wind'] as EditionMode[]) {
      for (let players = 2; players <= 6; players += 1) {
        for (let seed = 1; seed <= 6; seed += 1) {
          const out = playAllAi(edition, players, seed);
          const tag = `${edition} ${players}p seed ${seed}`;
          if (out.error) problems.push(`${tag}: threw ${out.error}`);
          else if (out.stalled) problems.push(`${tag}: AI stalled`);
          // Known printed-rules corner: under "Randomness Has Randomly Ceased" every die is fixed,
          // and some racer mixes repeat the same moves forever. Anything else must finish.
          else if (out.state.phase !== 'game_over' && !out.state.activeTwists.includes('randomness_ceased')) {
            problems.push(`${tag}: never finished (race ${out.state.raceNumber})`);
          }
        }
      }
    }
    expect(problems).toEqual([]);
  }, 120000);
});
