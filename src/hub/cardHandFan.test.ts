import { describe, expect, it } from 'vitest';
import { computeFanCardVars, defaultFanOverlapPx } from './CardHandFan';

describe('CardHandFan math', () => {
  it('centers a single card with zero tilt and drop', () => {
    const vars = computeFanCardVars({ index: 0, count: 1 });
    expect(vars['--hf-angle']).toBe('0deg');
    expect(vars['--hf-drop']).toBe('0px');
    expect(vars['--hf-z']).toBe(1);
  });

  it('produces symmetrical fan angles and parabolic arc drop', () => {
    const left = computeFanCardVars({ index: 0, count: 5 });
    const mid = computeFanCardVars({ index: 2, count: 5 });
    const right = computeFanCardVars({ index: 4, count: 5 });

    expect(mid['--hf-angle']).toBe('0deg');
    expect(mid['--hf-drop']).toBe('0px');
    expect(parseFloat(left['--hf-angle'])).toBeLessThan(0);
    expect(parseFloat(right['--hf-angle'])).toBeCloseTo(-parseFloat(left['--hf-angle']));
    expect(left['--hf-drop']).toBe(right['--hf-drop']);
    expect(parseFloat(left['--hf-drop'])).toBeGreaterThan(0);
  });

  it('caps half-spread and drop for large hands', () => {
    const edge = computeFanCardVars({ index: 11, count: 12, maxHalfSpreadDeg: 10, maxDropPx: 18 });
    expect(parseFloat(edge['--hf-angle'])).toBeLessThanOrEqual(10);
    expect(parseFloat(edge['--hf-drop'])).toBeLessThanOrEqual(18);
  });

  it('flattens cleanly when flat=true', () => {
    const vars = computeFanCardVars({ index: 3, count: 7, flat: true });
    expect(vars['--hf-angle']).toBe('0deg');
    expect(vars['--hf-drop']).toBe('0px');
    expect(vars['--hf-overlap']).toBe('0px');
  });

  it('tightens default overlap smoothly as hand grows', () => {
    expect(defaultFanOverlapPx(2)).toBeGreaterThan(defaultFanOverlapPx(5));
    expect(defaultFanOverlapPx(5)).toBeGreaterThan(defaultFanOverlapPx(8));
    expect(defaultFanOverlapPx(8)).toBeGreaterThan(defaultFanOverlapPx(11));
  });
});
