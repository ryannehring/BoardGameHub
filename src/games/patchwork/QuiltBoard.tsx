import React, { useMemo } from 'react';
import { PATCHWORK_ASSETS } from './assets';
import { GRID_SIZE } from './data';
import { canPlaceCells } from './engine';
import { PatchTileArt } from './PatchTileArt';
import type { PatchDef, PlayerState } from './types';

export interface QuiltBoardProps {
  player: PlayerState;
  interactive: boolean;
  compact?: boolean;
  selectedPatch?: PatchDef | null;
  transformedCells?: Array<[number, number]> | null;
  placingLeather?: boolean;
  hoverCell?: { row: number; col: number } | null;
  onHoverCell?: (cell: { row: number; col: number } | null) => void;
  onClickCell?: (row: number, col: number) => void;
  onRightClickRotate?: () => void;
}

const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];

export const QuiltBoard: React.FC<QuiltBoardProps> = ({
  player,
  interactive,
  compact = false,
  selectedPatch = null,
  transformedCells = null,
  placingLeather = false,
  hoverCell = null,
  onHoverCell,
  onClickCell,
  onRightClickRotate,
}) => {
  const previewValid = useMemo(() => {
    if (!interactive || !hoverCell) return false;
    if (placingLeather) {
      return player.grid[hoverCell.row]?.[hoverCell.col] === null;
    }
    if (selectedPatch && transformedCells) {
      return canPlaceCells(player.grid, transformedCells, hoverCell.row, hoverCell.col);
    }
    return false;
  }, [interactive, hoverCell, placingLeather, player.grid, selectedPatch, transformedCells]);

  const previewCellsSet = useMemo(() => {
    const set = new Set<string>();
    if (!interactive || !hoverCell) return set;
    if (placingLeather) {
      set.add(`${hoverCell.row},${hoverCell.col}`);
    } else if (transformedCells) {
      for (const [dr, dc] of transformedCells) {
        const nr = hoverCell.row + dr;
        const nc = hoverCell.col + dc;
        if (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE) {
          set.add(`${nr},${nc}`);
        }
      }
    }
    return set;
  }, [interactive, hoverCell, placingLeather, transformedCells]);

  // Compute rendered SVG bounding box for each placed patch so each tile renders as ONE cohesive stitched piece
  const placedLayers = useMemo(() => {
    return player.placedPatches.map((pp) => {
      const minR = Math.min(...pp.cells.map(([r]) => r));
      const maxR = Math.max(...pp.cells.map(([r]) => r));
      const minC = Math.min(...pp.cells.map(([, c]) => c));
      const maxC = Math.max(...pp.cells.map(([, c]) => c));
      const rel = pp.cells.map(([r, c]): [number, number] => [r - minR, c - minC]);
      return {
        ...pp,
        minR,
        minC,
        rows: maxR - minR + 1,
        cols: maxC - minC + 1,
        rel,
      };
    });
  }, [player.placedPatches]);

  const ghostLayer = useMemo(() => {
    if (!interactive || !hoverCell) return null;
    if (placingLeather) {
      return {
        minR: hoverCell.row,
        minC: hoverCell.col,
        rows: 1,
        cols: 1,
        rel: [[0, 0]] as Array<[number, number]>,
        color: '#6b3f22',
        accent: '#e9c388',
        pattern: 'sashiko' as const,
        buttonIncome: 0,
        isLeather: true,
      };
    }
    if (!selectedPatch || !transformedCells || transformedCells.length === 0) return null;
    const rows = Math.max(...transformedCells.map(([r]) => r)) + 1;
    const cols = Math.max(...transformedCells.map(([, c]) => c)) + 1;
    return {
      minR: hoverCell.row,
      minC: hoverCell.col,
      rows,
      cols,
      rel: transformedCells,
      color: selectedPatch.color,
      accent: selectedPatch.accent,
      pattern: selectedPatch.pattern,
      buttonIncome: selectedPatch.buttonIncome,
      isLeather: false,
    };
  }, [interactive, hoverCell, placingLeather, selectedPatch, transformedCells]);

  return (
    <div
      className={`pw-quilt-board ${compact ? 'is-compact' : ''} ${
        interactive && (selectedPatch || placingLeather) ? 'is-placing' : ''
      }`}
      onMouseLeave={() => onHoverCell?.(null)}
      onContextMenu={(e) => {
        if (interactive && selectedPatch && onRightClickRotate) {
          e.preventDefault();
          onRightClickRotate();
        }
      }}
    >
      <img
        src={PATCHWORK_ASSETS.quiltBoardLinen}
        alt={`${player.name}'s 9x9 linen quilt board`}
        className="pw-quilt-bg"
        draggable={false}
      />

      {/* Inner 9x9 stitched quilt area aligned to measured 3.6%..96.5% linen bounds */}
      <div className="pw-quilt-inner">
        {!compact && (
          <div className="pw-quilt-col-labels" aria-hidden="true">
            {COL_LABELS.map((lbl) => (
              <span key={lbl}>{lbl}</span>
            ))}
          </div>
        )}

        <div className="pw-quilt-grid-stage">
          {/* Interactive 9x9 cell hit grid */}
          <div
            className="pw-quilt-cells"
            role="grid"
            aria-label={`${player.name}'s 9 by 9 quilt`}
          >
            {Array.from({ length: GRID_SIZE }, (_, r) =>
              Array.from({ length: GRID_SIZE }, (_, c) => {
                const filled = player.grid[r][c] !== null;
                const inPreview = previewCellsSet.has(`${r},${c}`);
                const leatherTarget = interactive && placingLeather && !filled;
                const cellCoord = `${COL_LABELS[c]}${r + 1}`;
                const canClick =
                  interactive &&
                  ((placingLeather && !filled) || Boolean(selectedPatch));

                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    disabled={!canClick}
                    className={`pw-cell ${filled ? 'is-filled' : 'is-empty'} ${
                      leatherTarget ? 'is-leather-target' : ''
                    } ${
                      inPreview
                        ? previewValid
                          ? 'is-preview-valid'
                          : 'is-preview-invalid'
                        : ''
                    }`}
                    aria-label={`Quilt square ${cellCoord}${filled ? ', stitched' : ', empty'}`}
                    onMouseEnter={() => {
                      if (interactive) onHoverCell?.({ row: r, col: c });
                    }}
                    onFocus={() => {
                      if (interactive) onHoverCell?.({ row: r, col: c });
                    }}
                    onClick={() => {
                      if (canClick) onClickCell?.(r, c);
                    }}
                  />
                );
              })
            )}
          </div>

          {/* Stitched Fabric Patches Layer (pointer-events: none so grid cells stay clickable) */}
          <div className="pw-quilt-patches-layer" aria-hidden="true">
            {placedLayers.map((pp) => (
              <div
                key={pp.instanceId}
                className="pw-placed-patch"
                style={{
                  left: `${(pp.minC / GRID_SIZE) * 100}%`,
                  top: `${(pp.minR / GRID_SIZE) * 100}%`,
                  width: `${(pp.cols / GRID_SIZE) * 100}%`,
                  height: `${(pp.rows / GRID_SIZE) * 100}%`,
                }}
              >
                <PatchTileArt
                  cells={pp.rel}
                  color={pp.color}
                  accent={pp.accent}
                  pattern={pp.pattern}
                  buttonIncome={pp.buttonIncome}
                  isLeather={pp.isLeather}
                  cellSize={compact ? 26 : 44}
                  showButtons
                  className="pw-placed-patch-svg"
                />
              </div>
            ))}

            {/* 7x7 Golden Embroidered Completion Highlight */}
            {player.hasSevenBySeven && player.sevenBySevenAnchor && (
              <div
                className="pw-seven-frame"
                style={{
                  left: `${(player.sevenBySevenAnchor.col / GRID_SIZE) * 100}%`,
                  top: `${(player.sevenBySevenAnchor.row / GRID_SIZE) * 100}%`,
                  width: `${(7 / GRID_SIZE) * 100}%`,
                  height: `${(7 / GRID_SIZE) * 100}%`,
                }}
              >
                <span className="pw-seven-tag">7×7 BONUS (+7)</span>
              </div>
            )}

            {/* Live Placement Ghost Preview */}
            {ghostLayer && (
              <div
                className={`pw-ghost-patch ${previewValid ? 'is-valid' : 'is-invalid'}`}
                style={{
                  left: `${(ghostLayer.minC / GRID_SIZE) * 100}%`,
                  top: `${(ghostLayer.minR / GRID_SIZE) * 100}%`,
                  width: `${(ghostLayer.cols / GRID_SIZE) * 100}%`,
                  height: `${(ghostLayer.rows / GRID_SIZE) * 100}%`,
                }}
              >
                <PatchTileArt
                  cells={ghostLayer.rel}
                  color={ghostLayer.color}
                  accent={ghostLayer.accent}
                  pattern={ghostLayer.pattern}
                  buttonIncome={ghostLayer.buttonIncome}
                  isLeather={ghostLayer.isLeather}
                  cellSize={compact ? 26 : 44}
                  showButtons={!ghostLayer.isLeather}
                  ghostTone={previewValid ? 'valid' : 'invalid'}
                  className="pw-placed-patch-svg"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
