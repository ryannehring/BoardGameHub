import React, { useMemo, useRef } from 'react';
import { useGlide } from '../../hub/useGlide';
import { PATCHWORK_ASSETS } from './assets';
import { GRID_SIZE } from './data';
import { PatchTileArt } from './PatchTileArt';
import type { Spot } from './placing';
import type { CellCoord, PatchDef, PlacedPatch, PlayerState } from './types';

/** A patch that lies on the cloth to try it out. `row` and `col` are its top left square. */
export interface Ghost extends Spot {
  patch: Pick<PatchDef, 'color' | 'accent' | 'pattern' | 'buttonIncome'>;
  cells: readonly CellCoord[];
  leather: boolean;
  fits: boolean;
}

export interface QuiltBoardProps {
  /** Names what is shown. Patches travel only while it stays the same. */
  board: string;
  player: PlayerState;
  label: string;
  ghost?: Ghost | null;
  /** A free patch waits for one of the empty squares. */
  choosing?: boolean;
  /** Somebody else sews here: their patches come from the three on offer. */
  others?: boolean;
  hold?: boolean;
  /** The ghost was dragged to this place. */
  onDrag?: (spot: Spot) => void;
  onSquare?: (spot: Spot) => void;
  onRightClick?: () => void;
}

const SQUARES = Array.from({ length: GRID_SIZE + 1 }, (_, i) => `M0 ${i}H${GRID_SIZE}M${i} 0V${GRID_SIZE}`).join('');
const part = (squares: number) => `${(squares / GRID_SIZE) * 100}%`;

function boxOf(cells: readonly CellCoord[]) {
  const rows = cells.map(([r]) => r);
  const cols = cells.map(([, c]) => c);
  const [row, col] = [Math.min(...rows), Math.min(...cols)];
  return { row, col, style: { left: part(col), top: part(row), width: part(Math.max(...cols) - col + 1), height: part(Math.max(...rows) - row + 1) } };
}

const Sewn: React.FC<{ patch: PlacedPatch; from?: string; newest: boolean }> = ({ patch, from, newest }) => (
  <div className="pw-sewn" style={boxOf(patch.cells).style} data-glide={patch.instanceId} data-glide-from={from} data-new={newest || undefined}>
    <PatchTileArt cells={patch.cells} color={patch.color} accent={patch.accent} pattern={patch.pattern} buttonIncome={patch.buttonIncome} isLeather={patch.isLeather} cellSize={44} pad={0} />
  </div>
);

export const QuiltBoard = React.memo<QuiltBoardProps>(({
  board, player, label, ghost = null, choosing = false, others = false, hold = false, onDrag, onSquare, onRightClick,
}) => {
  const stage = useRef<HTMLDivElement>(null);
  useGlide(stage, board, { hold });
  const drag = useRef<{ x: number; y: number; from: Spot; square: number; moved: boolean } | null>(null);

  const squareAt = (e: React.PointerEvent): Spot => {
    const box = stage.current!.getBoundingClientRect();
    const at = (px: number, of: number) => Math.max(0, Math.min(GRID_SIZE - 1, Math.floor((px / of) * GRID_SIZE)));
    return { row: at(e.clientY - box.y, box.height), col: at(e.clientX - box.x, box.width) };
  };
  const down = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    stage.current!.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, from: ghost ?? squareAt(e), square: stage.current!.getBoundingClientRect().width / GRID_SIZE, moved: false };
  };
  // The patch moves as far as the finger does, wherever the finger is: so the finger never hides it.
  const move = (e: React.PointerEvent) => {
    const now = drag.current;
    if (!now || !onDrag || !(ghost || choosing)) return;
    const row = now.from.row + Math.round((e.clientY - now.y) / now.square);
    const col = now.from.col + Math.round((e.clientX - now.x) / now.square);
    if (!now.moved && row === now.from.row && col === now.from.col) return;
    now.moved = true;
    if (row !== ghost?.row || col !== ghost.col) onDrag({ row, col });
  };
  const up = (e: React.PointerEvent) => {
    if (drag.current && !drag.current.moved) onSquare?.(squareAt(e));
    drag.current = null;
  };

  const seven = player.hasSevenBySeven ? player.sevenBySevenAnchor : null;
  const sewn = useMemo(() => player.placedPatches.map((patch, i, all) => (
    <Sewn
      key={patch.instanceId} patch={patch} newest={others && i === all.length - 1}
      from={patch.isLeather ? `space-${patch.slot}` : others ? `slot-${patch.slot}` : undefined}
    />
  )), [player.placedPatches, others]);

  return (
    <div className="pw-quilt" data-placing={ghost || choosing ? true : undefined}>
      <img src={PATCHWORK_ASSETS.quiltBoardLinen} alt="" draggable={false} />
      <div
        ref={stage} className="pw-squares" role={onSquare ? 'application' : 'img'} aria-label={label}
        onPointerDown={onSquare && down} onPointerMove={onSquare && move} onPointerUp={onSquare && up} onPointerCancel={() => { drag.current = null; }}
        onContextMenu={(e) => {
          if (!ghost && !choosing) return;
          e.preventDefault();
          // A long press on a phone asks for this menu as well, and must not turn the patch.
          if ((e.nativeEvent as PointerEvent).pointerType !== 'touch') onRightClick?.();
        }}
      >
        <svg viewBox={`0 0 ${GRID_SIZE} ${GRID_SIZE}`} aria-hidden="true">
          <path d={SQUARES} />
          {choosing && player.grid.map((line, r) => line.map((square, c) => square === null && <rect key={`${r}-${c}`} x={c + 0.08} y={r + 0.08} width={0.84} height={0.84} rx={0.12} />))}
        </svg>
        {sewn}
        {seven && <div className="pw-seven" style={{ left: part(seven.col), top: part(seven.row), width: part(7), height: part(7) }}><img src={PATCHWORK_ASSETS.tokens.bonus7x7} alt="7 by 7" /></div>}
        {ghost && (
          <div className="pw-ghost" data-fits={ghost.fits} style={boxOf(ghost.cells.map(([r, c]) => [r + ghost.row, c + ghost.col])).style}>
            <PatchTileArt
              cells={ghost.cells} color={ghost.patch.color} accent={ghost.patch.accent} pattern={ghost.patch.pattern} buttonIncome={ghost.patch.buttonIncome}
              isLeather={ghost.leather} cellSize={44} pad={0} misfit={!ghost.fits}
            />
          </div>
        )}
      </div>
    </div>
  );
});
