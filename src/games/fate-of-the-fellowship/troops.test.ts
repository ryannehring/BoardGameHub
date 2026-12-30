import { describe, expect, it } from 'vitest';
import { moveFigures, type Figure } from './troops';

const start = moveFigures([], { moria: 2, bree: 1 }, 'e', () => 'shadow');
const at = (figures: readonly Figure[]) => Object.fromEntries(figures.map((f) => [f.id, f.at]));

describe('figures on the map', () => {
  it('sets down one for each troop', () => {
    expect(at(start)).toEqual({ e1: 'moria', e2: 'moria', e3: 'bree' });
  });

  it('lets those walk who left one place and came to another', () => {
    expect(at(moveFigures(start, { moria: 1, lothlorien: 1, bree: 1 }, 'e', () => 'shadow'))).toEqual({ e1: 'moria', e2: 'lothlorien', e3: 'bree' });
  });

  it('takes away who has fallen, and never gives their name to a new one', () => {
    const less = moveFigures(start, { moria: 2 }, 'e', () => 'shadow');
    expect(at(less)).toEqual({ e1: 'moria', e2: 'moria' });
    expect(new Set(moveFigures(start, { moria: 2, bree: 3 }, 'e', () => 'shadow').map((f) => f.id)).size).toBe(5);
  });
});
