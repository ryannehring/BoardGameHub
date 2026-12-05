import { describe, expect, it } from 'vitest';
import { getPrintedLayout, transformBoardPoint } from './printedLayouts';
import type { BoardId } from './types';

function links(boards: BoardId[]) {
  return getPrintedLayout(boards).interBoardLinks.map(([a, b]) => [a, b].sort().join(' ')).sort();
}

describe('base game island layouts', () => {
  it('joins the five pairs on the two-board A/C diagram on rulebook page 6', () => {
    expect(links(['C', 'A'])).toEqual([
      'A-3 C-4', 'A-4 C-3', 'A-4 C-4', 'A-5 C-3', 'A-7 C-3',
    ]);
  });

  it('changes the land contacts when B replaces C along that same edge', () => {
    expect(links(['B', 'A'])).toEqual([
      'A-3 B-3', 'A-3 B-4', 'A-3 B-7', 'A-4 B-3', 'A-5 B-3', 'A-7 B-3',
    ]);
  });

  it('joins all three sides of the three-board B/C/D diagram on page 6', () => {
    expect(links(['B', 'C', 'D'])).toEqual([
      'B-3 D-7', 'B-3 D-8', 'B-4 D-6', 'B-4 D-7',
      'B-7 C-3', 'B-7 C-4', 'B-7 D-6', 'B-8 C-3',
      'C-4 D-6', 'C-7 D-4', 'C-7 D-6', 'C-8 D-3', 'C-8 D-4',
    ]);
  });

  it('connects both pairs that meet only at the center of the four-board setup on page 7', () => {
    const joined = links(['C', 'D', 'A', 'B']);
    expect(joined.filter(pair => pair.startsWith('A-') && pair.includes(' C-'))).toEqual(['A-7 C-4']);
    expect(joined.filter(pair => pair.startsWith('B-') && pair.includes(' D-'))).toEqual(['B-8 D-8']);
  });

  it('keeps the board scale and handedness through each printed rotation', () => {
    for (const ids of [['A'], ['A', 'B', 'C']] satisfies BoardId[][]) {
      for (const slot of getPrintedLayout(ids).placements) {
        const [x, y] = transformBoardPoint(slot, [0, 0]);
        const [ux, uy] = transformBoardPoint(slot, [1, 0]);
        const [vx, vy] = transformBoardPoint(slot, [0, 1]);
        expect(Math.hypot(ux - x, uy - y)).toBeCloseTo(1);
        expect(Math.hypot(vx - x, vy - y)).toBeCloseTo(1);
        expect((ux - x) * (vy - y) - (uy - y) * (vx - x)).toBeCloseTo(1);
      }
    }
  });
});
