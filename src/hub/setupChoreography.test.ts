import { describe, expect, it } from 'vitest';
import {
  computeItemStaggerMs,
  computeRevealedWaveIndex,
  type SetupWave,
} from './useSetupChoreography';

const SAMPLE_WAVES: SetupWave[] = [
  { id: 'board', label: 'Preparing table', delayMs: 0 },
  { id: 'bases', label: 'Deploying bases', delayMs: 240 },
  { id: 'force', label: 'Setting Force track', delayMs: 600 },
  { id: 'galaxy', label: 'Dealing Galaxy Row', delayMs: 960 },
  { id: 'hand', label: 'Drawing opening hand', delayMs: 1520 },
];

describe('setupChoreography helpers', () => {
  it('reveals waves progressively according to elapsed milliseconds', () => {
    expect(computeRevealedWaveIndex(SAMPLE_WAVES, 0)).toBe(0);
    expect(computeRevealedWaveIndex(SAMPLE_WAVES, 239)).toBe(0);
    expect(computeRevealedWaveIndex(SAMPLE_WAVES, 240)).toBe(1);
    expect(computeRevealedWaveIndex(SAMPLE_WAVES, 650)).toBe(2);
    expect(computeRevealedWaveIndex(SAMPLE_WAVES, 960)).toBe(3);
    expect(computeRevealedWaveIndex(SAMPLE_WAVES, 2000)).toBe(4);
  });

  it('computes non-negative item stagger delays', () => {
    expect(computeItemStaggerMs(0, 75)).toBe(0);
    expect(computeItemStaggerMs(3, 75)).toBe(225);
    expect(computeItemStaggerMs(-2, 75)).toBe(0);
  });
});
