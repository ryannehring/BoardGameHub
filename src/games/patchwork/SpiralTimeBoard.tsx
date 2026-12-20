import React, { useMemo } from 'react';
import { PATCHWORK_ASSETS } from './assets';
import {
  BUTTON_INCOME_SPACES,
  LEATHER_PATCH_SPACES,
  TRACK_LAST_SPACE,
} from './data';
import type { MovePreview } from './engine';
import type { PatchworkState, PlayerId } from './types';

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

export interface SpiralTimeBoardProps {
  state: PatchworkState;
  previewMove: MovePreview | null;
  previewActorId: PlayerId | null;
  onInspectSpace?: (space: number) => void;
  /**
   * Phones draw the whole board about 320px wide, where the regular space numbers would be
   * under 5px tall: roughly double them so the track can be read without zooming.
   */
  largeLabels?: boolean;
}

export const SpiralTimeBoard: React.FC<SpiralTimeBoardProps> = ({
  state,
  previewMove,
  previewActorId,
  onInspectSpace,
  largeLabels = false,
}) => {
  const { cells, wallSegments, incomeCrossings } = useMemo(
    () => buildSpiralGeometry(),
    []
  );

  const p1 = state.players.p1;
  const p2 = state.players.p2;
  const sameSpace = p1.timePos === p2.timePos;

  const p1Cell = cells[Math.min(TRACK_LAST_SPACE, p1.timePos)];
  const p2Cell = cells[Math.min(TRACK_LAST_SPACE, p2.timePos)];

  // Determine token draw order so topTokenPlayerId literally renders ON TOP!
  const tokenDrawOrder: PlayerId[] =
    sameSpace && state.topTokenPlayerId === 'p1' ? ['p2', 'p1'] : ['p1', 'p2'];

  const previewPathPoints = useMemo(() => {
    if (!previewMove || previewMove.steps <= 0) return null;
    const pts: string[] = [];
    for (let s = previewMove.fromPos; s <= previewMove.toPos; s++) {
      const c = cells[s];
      if (c) pts.push(`${c.cx},${c.cy}`);
    }
    return pts.join(' ');
  }, [previewMove, cells]);

  const previewTargetCell =
    previewMove && previewMove.toPos <= TRACK_LAST_SPACE
      ? cells[previewMove.toPos]
      : null;

  return (
    <div className="pw-timeboard-wrap">
      <img
        src={PATCHWORK_ASSETS.timeBoardFelt}
        alt="Patchwork felt spiral time board"
        className="pw-timeboard-bg"
        draggable={false}
      />

      <svg
        viewBox="0 0 800 800"
        className="pw-timeboard-svg"
        role="img"
        aria-label={`Time Board: ${p1.name} at space ${p1.timePos}, ${p2.name} at space ${p2.timePos}`}
      >
        <defs>
          <filter id="pw-piece-shadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="4" stdDeviation="3.5" floodColor="#1a1109" floodOpacity="0.58" />
          </filter>
        </defs>

        {/* Outer board stitch frame */}
        <rect
          x="74"
          y="108"
          width="652"
          height="584"
          rx="10"
          fill="rgba(247, 239, 222, 0.22)"
          stroke="#5c4632"
          strokeWidth="3.5"
        />

        {/* Spiral track cells */}
        {cells.map((cell) => {
          const isLeatherSpace = LEATHER_PATCH_SPACES.includes(cell.index);
          const isLeatherUnclaimed =
            isLeatherSpace && !state.claimedLeatherSpaces.includes(cell.index);
          const isPreviewStep =
            previewMove !== null &&
            cell.index > previewMove.fromPos &&
            cell.index <= previewMove.toPos;
          const isPreviewDest =
            previewMove !== null && cell.index === previewMove.toPos;

          let fill =
            cell.index === 0
              ? 'rgba(139, 173, 134, 0.34)'
              : cell.isFinish
              ? 'rgba(209, 166, 78, 0.36)'
              : cell.index % 2 === 0
              ? 'rgba(255, 250, 238, 0.44)'
              : 'rgba(227, 214, 189, 0.42)';

          if (isPreviewStep) {
            fill =
              previewActorId === 'p1'
                ? 'rgba(42, 157, 127, 0.28)'
                : 'rgba(217, 119, 54, 0.28)';
          }
          if (isPreviewDest) {
            fill =
              previewActorId === 'p1'
                ? 'rgba(42, 157, 127, 0.5)'
                : 'rgba(217, 119, 54, 0.5)';
          }

          return (
            <g
              key={cell.index}
              className="pw-track-cell"
              onClick={() => onInspectSpace?.(cell.index)}
              style={{ cursor: onInspectSpace ? 'pointer' : 'default' }}
            >
              <rect
                x={cell.x + 1}
                y={cell.y + 1}
                width={cell.w - 2}
                height={cell.h - 2}
                rx={cell.isFinish ? 10 : 4}
                fill={fill}
                stroke="rgba(105, 81, 56, 0.32)"
                strokeWidth="1.2"
              />

              {/* Subtle space number */}
              <text
                x={cell.isFinish ? cell.cx : cell.x + (largeLabels ? 7 : 8)}
                y={
                  cell.isFinish
                    ? cell.y + (largeLabels ? 31 : 22)
                    : cell.y + (largeLabels ? 26 : 17)
                }
                textAnchor={cell.isFinish ? 'middle' : 'start'}
                fontSize={
                  largeLabels
                    ? cell.index === 0
                      ? 19
                      : 24
                    : cell.isFinish
                    ? 13
                    : 11.5
                }
                fontWeight="800"
                fill={cell.isFinish ? '#5a3610' : 'rgba(72, 52, 34, 0.72)'}
              >
                {cell.index === 0
                  ? 'START'
                  : cell.isFinish
                  ? '53 · FINISH'
                  : cell.index}
              </text>

              {/* Finish center emblem */}
              {cell.isFinish && (
                <g pointerEvents="none">
                  <rect
                    x={cell.x + 8}
                    y={cell.y + 6}
                    width={cell.w - 16}
                    height={cell.h - 12}
                    rx="7"
                    fill="none"
                    stroke="#8f5d1e"
                    strokeWidth="1.6"
                    strokeDasharray="5 4"
                    opacity="0.7"
                  />
                  <text
                    x={cell.cx}
                    y={cell.cy + (largeLabels ? 24 : 16)}
                    textAnchor="middle"
                    fontSize={largeLabels ? 19 : 12}
                    fontWeight="700"
                    fill="#6b4214"
                    opacity="0.88"
                  >
                    Final Button Income
                  </text>
                </g>
              )}

              {/* Leather patch cutout or claimed ghost */}
              {isLeatherSpace && (
                <g pointerEvents="none">
                  {isLeatherUnclaimed ? (
                    <image
                      href={PATCHWORK_ASSETS.tokens.leatherPatch}
                      x={cell.cx - 21}
                      y={cell.cy - 16}
                      width="42"
                      height="42"
                      filter="url(#pw-piece-shadow)"
                    />
                  ) : (
                    <rect
                      x={cell.cx - 17}
                      y={cell.cy - 12}
                      width="34"
                      height="34"
                      rx="5"
                      fill="none"
                      stroke="rgba(107, 63, 34, 0.35)"
                      strokeWidth="1.5"
                      strokeDasharray="3 3"
                    />
                  )}
                </g>
              )}
            </g>
          );
        })}

        {/* Spiral stitched divider walls */}
        <g pointerEvents="none">
          {wallSegments.map((seg, i) => (
            <line
              key={i}
              x1={seg.x1}
              y1={seg.y1}
              x2={seg.x2}
              y2={seg.y2}
              stroke="#4d3724"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
          ))}
        </g>

        {/* 9 Button Income crossing markers */}
        <g pointerEvents="none">
          {incomeCrossings.map((ic) => {
            const highlighted = previewMove?.incomeTriggers.includes(ic.space);
            return (
              <g key={`inc-${ic.space}`}>
                {highlighted && (
                  <circle
                    cx={ic.x}
                    cy={ic.y}
                    r="18"
                    fill="rgba(59, 130, 246, 0.32)"
                    stroke="#60a5fa"
                    strokeWidth="2.5"
                  />
                )}
                <image
                  href={PATCHWORK_ASSETS.tokens.button1}
                  x={ic.x - 14}
                  y={ic.y - 14}
                  width="28"
                  height="28"
                  filter="url(#pw-piece-shadow)"
                />
              </g>
            );
          })}
        </g>

        {/* Automa solo: the 7×7 marker button sits on its level's space until taken or removed */}
        {state.automa && state.automa.bonusMarkerSpace !== null && cells[state.automa.bonusMarkerSpace] && (
          <g pointerEvents="none" className="pw-automa-marker">
            <circle
              cx={cells[state.automa.bonusMarkerSpace].cx + 17}
              cy={cells[state.automa.bonusMarkerSpace].cy - 9}
              r="14"
              fill="rgba(225, 29, 72, 0.22)"
              stroke="#e11d48"
              strokeWidth="2"
            />
            <image
              href={PATCHWORK_ASSETS.tokens.button1}
              x={cells[state.automa.bonusMarkerSpace].cx + 5}
              y={cells[state.automa.bonusMarkerSpace].cy - 21}
              width="24"
              height="24"
              filter="url(#pw-piece-shadow)"
            />
            <text
              x={cells[state.automa.bonusMarkerSpace].cx + 17}
              y={cells[state.automa.bonusMarkerSpace].cy + 16}
              textAnchor="middle"
              fontSize={largeLabels ? 15 : 10}
              fontWeight="800"
              fill="#9f1239"
            >
              7×7
            </text>
          </g>
        )}

        {/* Hovered move preview trail */}
        {previewPathPoints && previewTargetCell && (
          <g pointerEvents="none">
            <polyline
              points={previewPathPoints}
              fill="none"
              stroke={previewActorId === 'p1' ? '#0f766e' : '#c2410c'}
              strokeWidth="4.5"
              strokeDasharray="7 5"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.88"
            />
            <circle
              cx={previewTargetCell.cx}
              cy={previewTargetCell.cy}
              r="24"
              fill="none"
              stroke={previewActorId === 'p1' ? '#10b981' : '#f59e0b'}
              strokeWidth="3.5"
              strokeDasharray="5 3"
            />
          </g>
        )}

        {/* Sculpted 3D Player Time Tokens (pointer-events: none so space clicks pass through) */}
        <g pointerEvents="none">
          {tokenDrawOrder.map((pid) => {
            const cell = pid === 'p1' ? p1Cell : p2Cell;
            const isTop = sameSpace && state.topTokenPlayerId === pid;
            const isActive = state.phase === 'playing' && state.activePlayerId === pid;
            const offsetX = sameSpace ? (isTop ? 7 : -9) : 0;
            const offsetY = sameSpace ? (isTop ? -7 : 7) : 0;
            const cx = cell.cx + offsetX;
            const cy = cell.cy + offsetY;
            const size = isTop ? 46 : 44;

            return (
              <g key={`tok-${pid}`}>
                {isActive && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={size / 2 + 5}
                    fill="none"
                    stroke={pid === 'p1' ? '#10b981' : '#f59e0b'}
                    strokeWidth="3.2"
                    className="pw-token-pulse"
                  />
                )}
                <image
                  href={
                    pid === 'p1'
                      ? PATCHWORK_ASSETS.tokens.tokenP1
                      : PATCHWORK_ASSETS.tokens.tokenP2
                  }
                  x={cx - size / 2}
                  y={cy - size / 2}
                  width={size}
                  height={size}
                  filter="url(#pw-piece-shadow)"
                />
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
};
