import React, { useId } from 'react';
import { PATCHWORK_ASSETS } from './assets';
import type { CellCoord, FabricPattern } from './types';

export interface PatchTileArtProps {
  cells: ReadonlyArray<CellCoord>;
  color: string;
  accent: string;
  pattern: FabricPattern;
  buttonIncome?: number;
  isLeather?: boolean;
  cellSize?: number;
  className?: string;
  showButtons?: boolean;
  ghostTone?: 'valid' | 'invalid' | null;
}

/**
 * Renders a polyomino fabric patch with authentic textile pattern SVG fills,
 * perimeter-only dashed embroidery stitches, and sewn button income tokens.
 */
export const PatchTileArt: React.FC<PatchTileArtProps> = ({
  cells,
  color,
  accent,
  pattern,
  buttonIncome = 0,
  isLeather = false,
  cellSize = 24,
  className,
  showButtons = true,
  ghostTone = null,
}) => {
  const uid = useId().replace(/:/g, '');
  if (cells.length === 0) return null;

  const minR = Math.min(...cells.map(([r]) => r));
  const minC = Math.min(...cells.map(([, c]) => c));
  const norm = cells.map(([r, c]): [number, number] => [r - minR, c - minC]);
  const rows = Math.max(...norm.map(([r]) => r)) + 1;
  const cols = Math.max(...norm.map(([, c]) => c)) + 1;

  const pad = 3;
  const w = cols * cellSize + pad * 2;
  const h = rows * cellSize + pad * 2;
  const cellSet = new Set(norm.map(([r, c]) => `${r},${c}`));
  const patId = `pw-pat-${uid}`;

  // Pick button placement cells (centered along the patch)
  const buttonCells =
    showButtons && buttonIncome > 0
      ? Array.from({ length: Math.min(buttonIncome, norm.length) }, (_, i) => {
          const idx = Math.floor(((i + 0.5) * norm.length) / Math.min(buttonIncome, norm.length));
          return norm[idx];
        })
      : [];

  const renderPatternDef = () => {
    const baseColor =
      ghostTone === 'valid'
        ? '#1f8a65'
        : ghostTone === 'invalid'
        ? '#a82c32'
        : color;
    const acc =
      ghostTone === 'valid'
        ? '#bbf7d0'
        : ghostTone === 'invalid'
        ? '#fecaca'
        : accent;

    switch (pattern) {
      case 'gingham':
        return (
          <pattern id={patId} width="12" height="12" patternUnits="userSpaceOnUse">
            <rect width="12" height="12" fill={baseColor} />
            <rect width="6" height="12" fill={acc} fillOpacity="0.22" />
            <rect width="12" height="6" fill={acc} fillOpacity="0.22" />
          </pattern>
        );
      case 'polka':
        return (
          <pattern id={patId} width="12" height="12" patternUnits="userSpaceOnUse">
            <rect width="12" height="12" fill={baseColor} />
            <circle cx="3" cy="3" r="1.7" fill={acc} fillOpacity="0.58" />
            <circle cx="9" cy="9" r="1.7" fill={acc} fillOpacity="0.58" />
          </pattern>
        );
      case 'plaid':
        return (
          <pattern id={patId} width="14" height="14" patternUnits="userSpaceOnUse">
            <rect width="14" height="14" fill={baseColor} />
            <rect x="0" y="3" width="14" height="2.4" fill={acc} fillOpacity="0.34" />
            <rect x="3" y="0" width="2.4" height="14" fill={acc} fillOpacity="0.34" />
            <rect x="0" y="9" width="14" height="1.2" fill="#1b1410" fillOpacity="0.3" />
            <rect x="9" y="0" width="1.2" height="14" fill="#1b1410" fillOpacity="0.3" />
          </pattern>
        );
      case 'stripes':
        return (
          <pattern id={patId} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
            <rect width="10" height="10" fill={baseColor} />
            <rect width="3.5" height="10" fill={acc} fillOpacity="0.32" />
          </pattern>
        );
      case 'herringbone':
        return (
          <pattern id={patId} width="12" height="12" patternUnits="userSpaceOnUse">
            <rect width="12" height="12" fill={baseColor} />
            <path d="M0 6 L6 0 L12 6 M0 12 L6 6 L12 12" fill="none" stroke={acc} strokeWidth="1.4" strokeOpacity="0.38" />
          </pattern>
        );
      case 'sashiko':
        return (
          <pattern id={patId} width="14" height="14" patternUnits="userSpaceOnUse">
            <rect width="14" height="14" fill={baseColor} />
            <path d="M2 7 H12 M7 2 V12" stroke={acc} strokeWidth="1.2" strokeDasharray="3 2" strokeOpacity="0.5" />
          </pattern>
        );
      case 'floral':
        return (
          <pattern id={patId} width="16" height="16" patternUnits="userSpaceOnUse">
            <rect width="16" height="16" fill={baseColor} />
            <circle cx="8" cy="5" r="2" fill={acc} fillOpacity="0.45" />
            <circle cx="8" cy="11" r="2" fill={acc} fillOpacity="0.45" />
            <circle cx="5" cy="8" r="2" fill={acc} fillOpacity="0.45" />
            <circle cx="11" cy="8" r="2" fill={acc} fillOpacity="0.45" />
            <circle cx="8" cy="8" r="1.4" fill="#f7d278" fillOpacity="0.85" />
          </pattern>
        );
      case 'diamond':
        return (
          <pattern id={patId} width="12" height="12" patternUnits="userSpaceOnUse">
            <rect width="12" height="12" fill={baseColor} />
            <path d="M6 1 L11 6 L6 11 L1 6 Z" fill="none" stroke={acc} strokeWidth="1.2" strokeOpacity="0.45" />
          </pattern>
        );
      case 'chevron':
        return (
          <pattern id={patId} width="14" height="10" patternUnits="userSpaceOnUse">
            <rect width="14" height="10" fill={baseColor} />
            <path d="M0 7 L7 2 L14 7" fill="none" stroke={acc} strokeWidth="1.8" strokeOpacity="0.4" />
          </pattern>
        );
      case 'ikat':
        return (
          <pattern id={patId} width="14" height="14" patternUnits="userSpaceOnUse">
            <rect width="14" height="14" fill={baseColor} />
            <polygon points="7,1 11,7 7,13 3,7" fill={acc} fillOpacity="0.28" />
            <line x1="0" y1="7" x2="14" y2="7" stroke={acc} strokeWidth="0.9" strokeOpacity="0.3" />
          </pattern>
        );
      case 'damask':
        return (
          <pattern id={patId} width="16" height="16" patternUnits="userSpaceOnUse">
            <rect width="16" height="16" fill={baseColor} />
            <path d="M8 2 C11 5 11 11 8 14 C5 11 5 5 8 2 Z" fill={acc} fillOpacity="0.28" />
            <circle cx="8" cy="8" r="1.6" fill={acc} fillOpacity="0.55" />
          </pattern>
        );
      case 'tweed':
      default:
        return (
          <pattern id={patId} width="10" height="10" patternUnits="userSpaceOnUse">
            <rect width="10" height="10" fill={baseColor} />
            <line x1="0" y1="3" x2="10" y2="3" stroke={acc} strokeWidth="1" strokeDasharray="2 3" strokeOpacity="0.42" />
            <line x1="3" y1="0" x2="3" y2="10" stroke="#18120c" strokeWidth="1" strokeDasharray="3 2" strokeOpacity="0.25" />
          </pattern>
        );
    }
  };

  // Compute outer boundary stitch segments
  const borderSegments: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  const stitchSegments: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  const inset = Math.max(2.2, cellSize * 0.12);

  for (const [r, c] of norm) {
    const x = pad + c * cellSize;
    const y = pad + r * cellSize;
    const hasTop = cellSet.has(`${r - 1},${c}`);
    const hasBottom = cellSet.has(`${r + 1},${c}`);
    const hasLeft = cellSet.has(`${r},${c - 1}`);
    const hasRight = cellSet.has(`${r},${c + 1}`);

    if (!hasTop) {
      borderSegments.push({ x1: x, y1: y, x2: x + cellSize, y2: y });
      stitchSegments.push({ x1: x + (hasLeft ? 0 : inset), y1: y + inset, x2: x + cellSize - (hasRight ? 0 : inset), y2: y + inset });
    }
    if (!hasBottom) {
      borderSegments.push({ x1: x, y1: y + cellSize, x2: x + cellSize, y2: y + cellSize });
      stitchSegments.push({ x1: x + (hasLeft ? 0 : inset), y1: y + cellSize - inset, x2: x + cellSize - (hasRight ? 0 : inset), y2: y + cellSize - inset });
    }
    if (!hasLeft) {
      borderSegments.push({ x1: x, y1: y, x2: x, y2: y + cellSize });
      stitchSegments.push({ x1: x + inset, y1: y + (hasTop ? 0 : inset), x2: x + inset, y2: y + cellSize - (hasBottom ? 0 : inset) });
    }
    if (!hasRight) {
      borderSegments.push({ x1: x + cellSize, y1: y, x2: x + cellSize, y2: y + cellSize });
      stitchSegments.push({ x1: x + cellSize - inset, y1: y + (hasTop ? 0 : inset), x2: x + cellSize - inset, y2: y + cellSize - (hasBottom ? 0 : inset) });
    }
  }

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={w}
      height={h}
      className={className}
      style={{ display: 'block', maxWidth: '100%', maxHeight: '100%' }}
      aria-hidden="true"
    >
      <defs>{renderPatternDef()}</defs>

      {isLeather && norm.length === 1 ? (
        <image
          href={PATCHWORK_ASSETS.tokens.leatherPatch}
          x={pad}
          y={pad}
          width={cellSize}
          height={cellSize}
        />
      ) : (
        <g opacity={ghostTone ? 0.82 : 1}>
          {norm.map(([r, c]) => (
            <rect
              key={`${r}-${c}`}
              x={pad + c * cellSize}
              y={pad + r * cellSize}
              width={cellSize + 0.4}
              height={cellSize + 0.4}
              fill={`url(#${patId})`}
            />
          ))}

          {/* Subtle internal fabric crease lines */}
          {norm.map(([r, c]) => (
            <rect
              key={`in-${r}-${c}`}
              x={pad + c * cellSize}
              y={pad + r * cellSize}
              width={cellSize}
              height={cellSize}
              fill="none"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="0.6"
            />
          ))}

          {/* Outer contour edge */}
          {borderSegments.map((seg, i) => (
            <line
              key={`b-${i}`}
              x1={seg.x1}
              y1={seg.y1}
              x2={seg.x2}
              y2={seg.y2}
              stroke={ghostTone === 'invalid' ? '#fecaca' : 'rgba(28, 17, 10, 0.72)'}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          ))}

          {/* Hand-stitched inner dashed seam */}
          {stitchSegments.map((seg, i) => (
            <line
              key={`s-${i}`}
              x1={seg.x1}
              y1={seg.y1}
              x2={seg.x2}
              y2={seg.y2}
              stroke={ghostTone === 'invalid' ? '#fee2e2' : accent}
              strokeOpacity={ghostTone ? 0.95 : 0.72}
              strokeWidth="1.15"
              strokeDasharray="3.2 2.4"
              strokeLinecap="round"
            />
          ))}

          {/* Printed button income icons sewn onto the patch */}
          {buttonCells.map(([r, c], idx) => {
            const btnSize = Math.max(10, cellSize * 0.56);
            const cx = pad + c * cellSize + (cellSize - btnSize) / 2;
            const cy = pad + r * cellSize + (cellSize - btnSize) / 2;
            return (
              <image
                key={`btn-${idx}`}
                href={PATCHWORK_ASSETS.tokens.button1}
                x={cx}
                y={cy}
                width={btnSize}
                height={btnSize}
                style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.65))' }}
              />
            );
          })}
        </g>
      )}
    </svg>
  );
};
