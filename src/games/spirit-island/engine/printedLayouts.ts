import type { BoardId } from './types';

type Rotation = 0 | 120 | 180 | 240;
type Point = readonly [number, number];

export interface PrintedBoardPlacement {
  boardId: BoardId;
  offsetX: number;
  offsetY: number;
  rotation: Rotation;
}

type LandLink = [string, string];
type Side = 'bottom' | 'right' | 'top';
type EdgeRun = [land: number, end: number];
type Slot = [x: number, y: number, rotation: Rotation];
type Join = [first: number, firstSide: Side, second: number, secondSide: Side];

// Each printed edge is measured in thousandths along its chord. On the upright
// artwork we walk the lower edge from the coast, then the right and top edges
// back toward the coast. Interlocking boards walk their common edge in opposite
// directions. Even neighboring lands of the same terrain have separate runs.
const printedEdges: Record<BoardId, Record<Side, EdgeRun[]>> = {
  A: {
    bottom: [[3, 447], [4, 747], [5, 866], [7, 1000]],
    right: [[7, 607], [8, 1000]],
    top: [[8, 456], [6, 753], [1, 1000]],
  },
  B: {
    bottom: [[3, 615], [4, 876], [7, 1000]],
    right: [[7, 614], [8, 1000]],
    top: [[8, 455], [6, 879], [1, 1000]],
  },
  C: {
    bottom: [[3, 456], [4, 1000]],
    right: [[4, 197], [7, 445], [8, 1000]],
    top: [[8, 450], [6, 742], [1, 1000]],
  },
  D: {
    bottom: [[3, 319], [4, 750], [6, 1000]],
    right: [[6, 180], [7, 613], [8, 1000]],
    top: [[8, 181], [1, 1000]],
  },
};

// The balanced layouts in the Workshop's global script match the base rulebook
// (pp. 6–7). Their slot order and yaw are preserved. Translations are centered
// and registered to the matching printed edges at 32 units per tabletop unit.
const layouts: { slots: Slot[]; joins: Join[] }[] = [
  { slots: [], joins: [] },
  { slots: [[0, 0, 180]], joins: [] },
  {
    slots: [[-159.34, 279.42, 0], [159.34, -279.42, 180]],
    joins: [[0, 'bottom', 1, 'bottom']],
  },
  {
    slots: [[-323.59, 0.25, 120], [161.58, -280.36, 240], [162.01, 280.11, 0]],
    joins: [[0, 'right', 1, 'bottom'], [1, 'right', 2, 'bottom'], [2, 'right', 0, 'bottom']],
  },
  {
    slots: [[161.65, 282.20, 0], [483.55, -275.27, 0], [-161.65, -282.20, 180], [-483.55, 275.27, 180]],
    joins: [[0, 'bottom', 1, 'top'], [0, 'right', 3, 'right'], [1, 'right', 2, 'right'], [2, 'bottom', 3, 'top']],
  },
];

export function getPrintedLayout(boardIds: readonly BoardId[]) {
  const layout = layouts[boardIds.length];
  if (!layout) throw new RangeError('The base game supports up to four island boards.');
  const placements: PrintedBoardPlacement[] = layout.slots.map(([offsetX, offsetY, rotation], index) => ({
    boardId: boardIds[index], offsetX, offsetY, rotation,
  }));
  const interBoardLinks: LandLink[] = [];
  for (const [first, firstSide, second, secondSide] of layout.joins) {
    const a = boardIds[first], b = boardIds[second];
    let startA = 0;
    for (const [landA, endA] of printedEdges[a][firstSide]) {
      let startB = 0;
      for (const [landB, endB] of printedEdges[b][secondSide]) {
        if (startA <= 1000 - startB && 1000 - endB <= endA) {
          interBoardLinks.push([`${a}-${landA}`, `${b}-${landB}`]);
        }
        startB = endB;
      }
      startA = endA;
    }
  }
  if (boardIds.length === 4) {
    // All four boards meet at the center. The rulebook (p. 13) also counts
    // the two diagonal pairs, each of which shares just that single corner.
    const [a, b, c, d] = boardIds;
    interBoardLinks.push(
      [`${a}-${printedEdges[a].right[0][0]}`, `${c}-${printedEdges[c].right[0][0]}`],
      [`${b}-8`, `${d}-8`],
    );
  }
  return { placements, interBoardLinks };
}

/** The land in the corner where a board's lower and right edges meet. */
export function rightCornerLand(boardId: BoardId): number {
  return printedEdges[boardId].right[0][0];
}

const sixtyDegrees = Math.sqrt(3) / 2;
const bases: Record<Rotation, Point> = {
  0: [1, 0], 120: [-0.5, sixtyDegrees], 180: [-1, 0], 240: [-0.5, -sixtyDegrees],
};

export function transformBoardPoint(placement: PrintedBoardPlacement, [x, y]: Point): [number, number] {
  const [cos, sin] = bases[placement.rotation];
  return [placement.offsetX + cos * x - sin * y, placement.offsetY + sin * x + cos * y];
}
