/** Where the hexes are drawn. One unit is one px at scale 1. */

export interface Bounds {
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
}

export interface Hex {
  col: number;
  row: number;
}

/** The big mission has 15 columns, all the others have 10. */
export const hexSize = ({ minCol, maxCol }: Pick<Bounds, 'minCol' | 'maxCol'>): number => (maxCol - minCol > 10 ? 24 : 33);

export function hexCenter(bounds: Pick<Bounds, 'minCol' | 'maxCol' | 'minRow'>, col: number, row: number): { x: number; y: number } {
  const size = hexSize(bounds);
  return {
    x: size * Math.sqrt(3) * (col - bounds.minCol + 0.5 * (row & 1)) + size + 16,
    y: size * 1.5 * (row - bounds.minRow) + size + 14,
  };
}

export function hexPoints(cx: number, cy: number, size: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 180) * (60 * i - 30);
    return `${(cx + size * Math.cos(angle)).toFixed(1)},${(cy + size * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
}

export function boardSize(bounds: Bounds): { width: number; height: number } {
  const size = hexSize(bounds);
  return {
    width: hexCenter(bounds, bounds.maxCol, bounds.minRow).x + size * 1.5 + 12,
    height: hexCenter(bounds, bounds.minCol, bounds.maxRow).y + size + 16,
  };
}

export function hexesOf({ minCol, maxCol, minRow, maxRow }: Bounds): Hex[] {
  const cells: Hex[] = [];
  for (let row = minRow; row <= maxRow; row += 1) {
    for (let col = minCol; col <= maxCol; col += 1) cells.push({ col, row });
  }
  return cells;
}
