import React from 'react';
import { PATCHWORK_ASSETS } from './assets';
import { BUTTON_INCOME_SPACES, LEATHER_PATCH_SPACES } from './data';
import type { TrackProps } from './track';

interface TrackCellGeom {
  index: number;
  row: number;
  col: number;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  isFinish?: boolean;
}

/**
 * Generates exact 54-space (0..53) winding clockwise spiral inside an 8x7 grid:
 * Ring 0: 26 spaces (0..25)
 * Ring 1: 18 spaces (26..43)
 * Ring 2: 9 spaces (44..52) + Center 3-wide Finish Banner (Space 53)
 * Snugly aligned to the inner cream-parchment bounds of time-board-felt.webp!
 */
function buildSpiralGeometry(): {
  cells: TrackCellGeom[];
  wallSegments: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  incomeCrossings: Array<{
    space: number;
    x: number;
    y: number;
  }>;
} {
  const COLS = 8;
  const ROWS = 7;
  // Inner parchment bounds on 800x800 canvas (matching measured 7.7%..92% of time-board-felt.webp)
  const marginX = 76;
  const marginY = 110;
  const cellW = (800 - marginX * 2) / COLS; // 81px
  const cellH = (800 - marginY * 2) / ROWS; // 82.86px

  const pathCoords: Array<[number, number]> = [];
  // Ring 0 (outermost): 26 spaces
  for (let c = 0; c <= 7; c++) pathCoords.push([6, c]); // 0..7 bottom L->R
  for (let r = 5; r >= 0; r--) pathCoords.push([r, 7]); // 8..13 right B->T
  for (let c = 6; c >= 0; c--) pathCoords.push([0, c]); // 14..20 top R->L
  for (let r = 1; r <= 5; r++) pathCoords.push([r, 0]); // 21..25 left T->B

  // Ring 1: 18 spaces
  for (let c = 1; c <= 6; c++) pathCoords.push([5, c]); // 26..31 bottom L->R
  for (let r = 4; r >= 1; r--) pathCoords.push([r, 6]); // 32..35 right B->T
  for (let c = 5; c >= 1; c--) pathCoords.push([1, c]); // 36..40 top R->L
  for (let r = 2; r <= 4; r++) pathCoords.push([r, 1]); // 41..43 left T->B

  // Ring 2: 9 spaces (44..52)
  for (let c = 2; c <= 5; c++) pathCoords.push([4, c]); // 44..47 bottom L->R
  for (let r = 3; r >= 2; r--) pathCoords.push([r, 5]); // 48..49 right B->T
  for (let c = 4; c >= 2; c--) pathCoords.push([2, c]); // 50..52 top R->L

  // Map (row,col) -> track index (including center Finish 53 spanning [3,2],[3,3],[3,4])
  const gridIndex = new Map<string, number>();
  const cells: TrackCellGeom[] = pathCoords.map(([row, col], index) => {
    gridIndex.set(`${row},${col}`, index);
    const x = marginX + col * cellW;
    const y = marginY + row * cellH;
    return {
      index,
      row,
      col,
      x,
      y,
      w: cellW,
      h: cellH,
      cx: x + cellW / 2,
      cy: y + cellH / 2,
    };
  });

  // Space 53: Center Finish Medallion spanning (3,2), (3,3), (3,4)
  gridIndex.set('3,2', 53);
  gridIndex.set('3,3', 53);
  gridIndex.set('3,4', 53);
  const fx = marginX + 2 * cellW;
  const fy = marginY + 3 * cellH;
  cells.push({
    index: 53,
    row: 3,
    col: 2,
    x: fx,
    y: fy,
    w: cellW * 3,
    h: cellH,
    cx: fx + (cellW * 3) / 2,
    cy: fy + cellH / 2,
    isFinish: true,
  });

  // Build stitched spiral walls between any two orthogonally adjacent cells that are NOT consecutive in path
  const wallSegments: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const idx = gridIndex.get(`${r},${c}`);
      if (idx === undefined) continue;
      // Right neighbor
      if (c + 1 < COLS) {
        const rIdx = gridIndex.get(`${r},${c + 1}`);
        if (rIdx !== undefined && rIdx !== idx && Math.abs(rIdx - idx) !== 1) {
          const x = marginX + (c + 1) * cellW;
          const y1 = marginY + r * cellH;
          wallSegments.push({ x1: x, y1, x2: x, y2: y1 + cellH });
        }
      }
      // Bottom neighbor
      if (r + 1 < ROWS) {
        const bIdx = gridIndex.get(`${r + 1},${c}`);
        if (bIdx !== undefined && bIdx !== idx && Math.abs(bIdx - idx) !== 1) {
          const y = marginY + (r + 1) * cellH;
          const x1 = marginX + c * cellW;
          wallSegments.push({ x1, y1: y, x2: x1 + cellW, y2: y });
        }
      }
    }
  }

  // Exact crossing border midpoints for the 9 Button Income markers (between space-1 and space)
  const incomeCrossings = BUTTON_INCOME_SPACES.map((space) => {
    const prev = cells[space - 1];
    const curr = cells[space];
    if (space === 53) {
      // Between (2,2) [52] and (3,2) [53]
      return {
        space,
        x: prev.cx,
        y: prev.y + prev.h,
      };
    }
    return {
      space,
      x: (prev.cx + curr.cx) / 2,
      y: (prev.cy + curr.cy) / 2,
    };
  });

  return { cells, wallSegments, incomeCrossings };
}

const { cells: CELLS, wallSegments: WALLS, incomeCrossings: CROSSINGS } = buildSpiralGeometry();
const COLOR = { p1: '#0f766e', p2: '#c2410c' };
const { tokens } = PATCHWORK_ASSETS;

/** Everything that lies still. Only this part is drawn again when a path is shown. */
const Track: React.FC<{ claimed: readonly number[]; from: number; to: number; by: 'p1' | 'p2'; marker: number | null }> = React.memo(({ claimed, from, to, by, marker }) => (
  <>
    <rect x="74" y="108" width="652" height="584" rx="10" fill="rgba(247, 239, 222, 0.22)" stroke="#5c4632" strokeWidth="3.5" />
    {CELLS.map(({ index, x, y, w, h, cx, cy, isFinish }) => (
      <g key={index}>
        <rect
          x={x + 1} y={y + 1} width={w - 2} height={h - 2} rx={isFinish ? 10 : 4} stroke="rgba(105, 81, 56, 0.32)" strokeWidth="1.2"
          fill={index === 0 ? 'rgba(139, 173, 134, 0.34)' : isFinish ? 'rgba(209, 166, 78, 0.36)' : index % 2 ? 'rgba(227, 214, 189, 0.42)' : 'rgba(255, 250, 238, 0.44)'}
        />
        {index > from && index <= to && <rect x={x + 1} y={y + 1} width={w - 2} height={h - 2} rx={4} fill={COLOR[by]} opacity={index === to ? 0.45 : 0.25} />}
        <text
          x={isFinish ? cx : x + 7} y={isFinish ? cy + 12 : y + 26} textAnchor={isFinish ? 'middle' : 'start'}
          fontSize={isFinish ? 34 : index === 0 ? 21 : 24} fontWeight="800" fill={isFinish ? '#5a3610' : 'rgba(72, 52, 34, 0.78)'}
        >
          {index === 0 ? 'Start' : isFinish ? 'The end' : index}
        </text>
        {LEATHER_PATCH_SPACES.includes(index) && (
          <g data-glide-spot={`space-${index}`}>
            {claimed.includes(index)
              ? <rect x={cx - 19} y={cy - 12} width="38" height="38" rx="5" fill="none" stroke="rgba(107, 63, 34, 0.35)" strokeWidth="1.5" strokeDasharray="3 3" />
              : <image href={tokens.leatherPatch} x={cx - 24} y={cy - 17} width="48" height="48" className="pw-lies" />}
          </g>
        )}
      </g>
    ))}
    {WALLS.map((wall, i) => <line key={i} {...wall} stroke="#4d3724" strokeWidth="4.2" strokeLinecap="round" />)}
    {to > from && (
      <>
        <polyline
          points={CELLS.slice(from, to + 1).map(({ cx, cy }) => `${cx},${cy}`).join(' ')}
          fill="none" stroke={COLOR[by]} strokeWidth="5" strokeDasharray="8 6" strokeLinecap="round" strokeLinejoin="round"
        />
        <circle cx={CELLS[to].cx} cy={CELLS[to].cy} r="30" fill="none" stroke={COLOR[by]} strokeWidth="5" />
      </>
    )}
    {CROSSINGS.map(({ space, x, y }) => <image key={space} href={tokens.button1} x={x - 17} y={y - 17} width="34" height="34" className="pw-lies" />)}
    {marker !== null && <image href={tokens.bonus7x7} x={CELLS[marker].cx - 8} y={CELLS[marker].cy - 38} width="44" height="44" className="pw-lies" />}
  </>
));

/** The whole time track. */
export const SpiralTimeBoard: React.FC<TrackProps & { label: string }> = ({ at, walker, top, claimed, marker, bubble, path, label }) => {
  const front = walker ?? top;
  const place = walker ? CELLS[at[walker]] : null;
  const wide = bubble ? 34 + bubble.length * 17 : 0;
  return (
    <div className="pw-track">
      <img src={PATCHWORK_ASSETS.timeBoardFelt} alt="" draggable={false} />
      <svg viewBox="0 0 800 800" role="img" aria-label={label}>
        <Track claimed={claimed} from={path?.move.fromPos ?? 0} to={path?.move.toPos ?? 0} by={path?.by ?? 'p1'} marker={marker} />
        {[front === 'p1' ? 'p2' as const : 'p1' as const, front].map((id) => {
          const { cx, cy } = CELLS[at[id]];
          const aside = at.p1 === at.p2 ? (id === front ? 9 : -9) : 0;
          return (
            <g key={id} className="pw-token" style={{ transform: `translate(${cx + aside}px, ${cy - aside}px)` }}>
              <image key={at[id]} className={walker === id ? 'pw-hop' : undefined} href={id === 'p1' ? tokens.tokenP1 : tokens.tokenP2} x={-28} y={-28} width={56} height={56} />
            </g>
          );
        })}
        {bubble && place && (
          <g className="pw-say" key={`${at[walker!]} ${bubble}`} transform={`translate(${Math.max(70 + wide / 2, Math.min(730 - wide / 2, place.cx))} ${place.cy - 58})`}>
            <rect x={-wide / 2} y={-26} width={wide} height={48} rx={24} />
            <text y={9} textAnchor="middle">{bubble}</text>
          </g>
        )}
      </svg>
    </div>
  );
};
