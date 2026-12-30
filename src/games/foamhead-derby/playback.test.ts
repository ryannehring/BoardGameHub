import { describe, expect, it } from 'vitest';
import { announce, liveText } from './commentary';
import { applyDerby, createDerby } from './engine';
import { planFlip, SHOW_PACE } from './playback';
import { sideBetProgress } from './tally';
import { practiceTable } from './PracticeRace';

describe('Hot Streak: playback, commentary & side bet progress', () => {
  it('plans smooth animated steps for every card in the practice race', () => {
    let table = practiceTable(11);
    let sawDq = false;
    let sawSwerve = false;
    let sawCollide = false;
    let sawTurn = false;

    for (let i = 0; i < 6 && table.phase === 'racing'; i++) {
      table = applyDerby(table, { type: 'FLIP', playerId: table.flipper });
      const flip = table.recent[table.recent.length - 1];
      const steps = planFlip(flip, SHOW_PACE);
      expect(steps.length).toBeGreaterThanOrEqual(4);
      expect(steps[0].stage).toBe('rise');
      expect(steps[steps.length - 1].stage).toBe('settle');
      for (const s of steps) {
        if (s.beat?.kind === 'dq_ko' || s.beat?.kind === 'dq_oob') sawDq = true;
        if (s.beat?.kind === 'swerve') sawSwerve = true;
        if (s.beat?.kind === 'collide') sawCollide = true;
        if (s.beat?.kind === 'turn') sawTurn = true;
        if (s.beat) {
          const call = announce(flip, s);
          expect(call.text.length).toBeGreaterThan(0);
        }
      }
      expect(liveText(flip.card, flip.before).length).toBeGreaterThan(0);
    }

    expect(sawSwerve).toBe(true);
    expect(sawCollide).toBe(true);
    expect(sawDq).toBe(true);
    expect(sawTurn).toBe(true);
  });

  it('tracks live side bet progress cleanly', () => {
    const table = createDerby(
      [
        { name: 'A', isAi: false },
        { name: 'B', isAi: true },
        { name: 'C', isAi: true },
      ],
      9
    );
    const status = sideBetProgress(table.activeSideBet, table.runners, table.facts);
    expect(['open', 'yes', 'no']).toContain(status.state);
    expect(status.text.length).toBeGreaterThan(0);
  });
});
