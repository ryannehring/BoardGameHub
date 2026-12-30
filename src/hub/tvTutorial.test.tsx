import { describe, expect, it } from 'vitest';
import { HOT_STREAK_TUTORIAL_LEGEND, HOT_STREAK_TUTORIAL_SLIDES } from '../games/foamhead-derby/howto';
import { MAGICAL_ATHLETE_TUTORIAL_LEGEND, MAGICAL_ATHLETE_TUTORIAL_SLIDES } from '../games/magical-athlete/tvTutorial';

describe('Big-screen TV tutorial content', () => {
  it('defines complete Hot Streak tutorial slides and legend items', () => {
    expect(HOT_STREAK_TUTORIAL_SLIDES.length).toBeGreaterThanOrEqual(4);
    for (const slide of HOT_STREAK_TUTORIAL_SLIDES) {
      expect(slide.title.length).toBeGreaterThan(0);
      expect(slide.text.length).toBeGreaterThan(0);
      expect(slide.art).toBeTruthy();
    }
    expect(HOT_STREAK_TUTORIAL_LEGEND.length).toBeGreaterThanOrEqual(4);
  });

  it('defines complete Magical Athlete tutorial slides and legend items', () => {
    expect(MAGICAL_ATHLETE_TUTORIAL_SLIDES.length).toBeGreaterThanOrEqual(4);
    for (const slide of MAGICAL_ATHLETE_TUTORIAL_SLIDES) {
      expect(slide.title.length).toBeGreaterThan(0);
      expect(slide.text.length).toBeGreaterThan(0);
      expect(slide.art).toBeTruthy();
    }
    expect(MAGICAL_ATHLETE_TUTORIAL_LEGEND.length).toBeGreaterThanOrEqual(4);
  });
});
