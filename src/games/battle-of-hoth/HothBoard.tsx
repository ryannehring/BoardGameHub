import React, { useMemo } from 'react';
import {
  getHothUnitMiniImage,
  HOTH_BADGE_IMG,
  HOTH_STRUCT_IMG,
  HOTH_TERRAIN_IMG,
} from './hothAssets';
import {
  attacksRemaining,
  canEvacuate,
  canExit,
  canOrderUnit,
  hexKey,
  legalDeployHexes,
  legalTargets,
  reachableHexes,
  sectionsOf,
  UNIT_STATS,
  type FieldUnit,
  type HothState,
  type TerrainKind,
} from './hothEngine';
import type { WorkshopScenario } from './hothScenarios';

export function hexSize(state: { minCol: number; maxCol: number }): number {
  return state.maxCol - state.minCol > 10 ? 24 : 33;
}

export function hexCenter(
  bounds: { minCol: number; maxCol: number; minRow: number },
  col: number,
  row: number
): { x: number; y: number } {
  const size = hexSize(bounds);
  const colIndex = col - bounds.minCol;
  const rowIndex = row - bounds.minRow;
  return {
    x: size * Math.sqrt(3) * (colIndex + 0.5 * (row & 1)) + size + 16,
    y: size * 1.5 * rowIndex + size + 14,
  };
}

export function hexPoints(cx: number, cy: number, size: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${(cx + size * Math.cos(angle)).toFixed(1)},${(cy + size * Math.sin(angle)).toFixed(1)}`);
  }
  return pts.join(' ');
}

export function boardSize(bounds: {
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
}): { width: number; height: number } {
  const size = hexSize(bounds);
  const width = hexCenter(bounds, bounds.maxCol, bounds.minRow).x + size * 1.5 + 12;
  const height = hexCenter(bounds, bounds.minCol, bounds.maxRow).y + size + 16;
  return { width, height };
}

export interface HothBoardProps {
  state: HothState;
  selectedId: string | null;
  hoveredHexKey: string | null;
  inspectedHexKey?: string | null;
  /** Synced with the Combat Dice Tray as each die highlights its effect */
  activeRollPulse?: { key: string; outcome: 'hit' | 'retreat' | 'miss' | 'rolling' } | null;
  /** Optional staged tabletop setup wave class & per-unit stagger style for Layer 3 forces/structures */
  unitsWaveClass?: string;
  unitsItemStyle?: (index: number) => React.CSSProperties | undefined;
  onHoverHex: (key: string | null) => void;
  onHex: (col: number, row: number) => void;
  /** Phone table only: larger labels, lighter effects, and highlights for tap-then-confirm play. */
  phone?: HothBoardPhone;
}

export interface HothBoardPhone {
  /** Screen px per board unit at the opening zoom. */
  scale: number;
  /** Units the card being read could order. */
  previewIds: Set<string>;
  /** Legal hexes that cost the unit its attack. */
  rushedKeys: Set<string>;
  /** The target, hex or unit waiting for the confirm button. */
  pickedKey: string | null;
}

/** Smallest board label on a phone, in screen px. */
const PHONE_LABEL_PX = 11.5;

export const HothBoard: React.FC<HothBoardProps> = ({
  state,
  selectedId,
  hoveredHexKey,
  inspectedHexKey,
  activeRollPulse,
  unitsWaveClass,
  unitsItemStyle,
  onHoverHex,
  onHex,
  phone,
}) => {
  const labelSize = phone ? Math.min(hexSize(state) * 0.52, PHONE_LABEL_PX / phone.scale) : 0;
  const moveHexes = useMemo(() => {
    const set = new Set<string>();
    if ((state.phase === 'move' || state.phase === 'relocate') && selectedId) {
      const alreadyMoved =
        state.phase === 'relocate'
          ? state.relocatedIds.includes(selectedId) || !state.attacked.includes(selectedId)
          : Boolean(state.moved[selectedId]);
      if (!alreadyMoved) {
        for (const hex of reachableHexes(state, selectedId)) {
          set.add(hexKey(hex.col, hex.row));
        }
      }
    }
    if (state.phase === 'deploy') {
      for (const hex of legalDeployHexes(state)) {
        set.add(hexKey(hex.col, hex.row));
      }
    }
    return set;
  }, [state, selectedId]);

  const targets = useMemo(() => {
    const set = new Set<string>();
    if (state.phase === 'battle' && selectedId) {
      for (const id of legalTargets(state, selectedId)) set.add(id);
    }
    return set;
  }, [state, selectedId]);

  const unitActionState = useMemo(() => {
    const map = new Map<string, 'ready' | 'moved' | 'exhausted'>();
    if (state.winner !== null) return map;
    const activeSide = state.players[state.active].side;

    if (state.aim === 'reserve') {
      for (const u of state.units) {
        if (u.figures > 0 && u.side === activeSide) map.set(u.id, 'ready');
      }
      return map;
    }
    if (state.aim === 'desperate') {
      const requireOrdered = state.phase === 'move' || state.phase === 'battle';
      for (const u of state.units) {
        if (
          u.figures === 1 &&
          u.side === activeSide &&
          UNIT_STATS[u.kind].unitClass === 'infantry' &&
          (!requireOrdered || state.orderedIds.includes(u.id))
        ) {
          map.set(u.id, 'ready');
        }
      }
      return map;
    }
    if (state.phase === 'strike' && state.strike) {
      for (const u of state.units) {
        if (u.figures > 0 && u.side !== activeSide && !state.strike.struck.includes(u.id)) {
          map.set(u.id, 'ready');
        }
      }
      return map;
    }
    if (state.phase === 'order') {
      for (const u of state.units) {
        if (u.figures > 0 && canOrderUnit(state, u.id)) {
          map.set(u.id, 'ready');
        }
      }
      return map;
    }
    if (state.phase === 'move') {
      for (const id of state.orderedIds) {
        const u = state.units.find((item) => item.id === id && item.figures > 0);
        if (!u) continue;
        const m = state.moved[id];
        if (m) {
          map.set(id, m.rushed ? 'exhausted' : 'moved');
        } else if (
          reachableHexes(state, id).length > 0 ||
          canExit(state, id) ||
          canEvacuate(state, id)
        ) {
          map.set(id, 'ready');
        } else {
          map.set(id, u.pinned ? 'exhausted' : 'moved');
        }
      }
      return map;
    }
    if (state.phase === 'battle') {
      for (const id of state.orderedIds) {
        const u = state.units.find((item) => item.id === id && item.figures > 0);
        if (!u) continue;
        if (attacksRemaining(state, id) > 0 && legalTargets(state, id).length > 0) {
          map.set(id, 'ready');
        } else {
          map.set(id, 'exhausted');
        }
      }
      return map;
    }
    if (state.phase === 'relocate') {
      for (const id of state.orderedIds) {
        const u = state.units.find((item) => item.id === id && item.figures > 0);
        if (!u) continue;
        if (
          state.attacked.includes(id) &&
          !state.relocatedIds.includes(id) &&
          reachableHexes(state, id).length > 0
        ) {
          map.set(id, 'ready');
        } else {
          map.set(id, 'exhausted');
        }
      }
    }
    return map;
  }, [state]);

  const size = hexSize(state);
  const board = boardSize(state);
  const cells: { col: number; row: number }[] = [];
  for (let row = state.minRow; row <= state.maxRow; row += 1) {
    for (let col = state.minCol; col <= state.maxCol; col += 1) {
      cells.push({ col, row });
    }
  }
  const flankCutXs = [2, 6]
    .filter((c) => c >= state.minCol && c <= state.maxCol)
    .map((c) => hexCenter(state, c, 0).x);
  const oddRows: number[] = [];
  for (let row = state.minRow; row <= state.maxRow; row += 1) {
    if ((row & 1) === 1) oddRows.push(row);
  }

  // Compute target line coordinates when aiming at an enemy
  const selectedUnit = selectedId
    ? state.units.find((u) => u.id === selectedId && u.figures > 0) ?? null
    : null;
  const selectedCenter = selectedUnit
    ? hexCenter(state, selectedUnit.col, selectedUnit.row)
    : null;

  // Last shot laser beam visual from attacker -> target!
  const lastShotCoords = useMemo(() => {
    if (!state.lastRoll) return null;
    const atk = state.units.find((u) => u.id === state.lastRoll?.attackerId);
    const tgtU = state.units.find((u) => u.id === state.lastRoll?.targetId);
    const tgtS = state.structures.find((s) => s.id === state.lastRoll?.targetId);
    if (!atk || (!tgtU && !tgtS)) return null;
    const from = hexCenter(state, atk.col, atk.row);
    const to = tgtU
      ? hexCenter(state, tgtU.col, tgtU.row)
      : hexCenter(state, tgtS!.col, tgtS!.row);
    return { from, to, side: atk.side, hits: state.lastRoll.hits };
  }, [state]);

  return (
    <svg
      viewBox={`0 0 ${board.width} ${board.height}`}
      className="hoth-battle-svg"
      role="img"
      aria-label={`Battle of Hoth map: ${state.scenarioName}`}
    >
      <defs>
        <linearGradient id="hothSnowBg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#d8e9f5" />
          <stop offset="50%" stopColor="#c4dced" />
          <stop offset="100%" stopColor="#acc9e0" />
        </linearGradient>
        <radialGradient id="hothGlacierHalo" cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.28" />
          <stop offset="62%" stopColor="#38bdf8" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#082f49" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="hothHitBurst" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff7ed" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#f97316" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
        </radialGradient>
        {/* Per-hex clipPaths for official terrain hex images */}
        {cells.map(({ col, row }) => {
          const { x, y } = hexCenter(state, col, row);
          const k = hexKey(col, row);
          return (
            <clipPath key={`clip_${k}`} id={`hoth-hex-${k}`}>
              <polygon points={hexPoints(x, y, size - 0.8)} />
            </clipPath>
          );
        })}
      </defs>

      {/* Organic Glacial Halo + Feathered Hex-Cluster Snowfield Silhouette (no boxy rectangle!) */}
      <ellipse
        cx={board.width / 2}
        cy={board.height / 2}
        rx={board.width * 0.52}
        ry={board.height * 0.52}
        fill="url(#hothGlacierHalo)"
        style={{ pointerEvents: 'none' }}
      />
      <g style={{ pointerEvents: 'none' }}>
        {cells.map(({ col, row }) => {
          const { x, y } = hexCenter(state, col, row);
          return (
            <polygon
              key={`crust_${col}_${row}`}
              points={hexPoints(x, y, size + 3.2)}
              fill="#7ab3d4"
              stroke="rgba(186, 230, 253, 0.55)"
              strokeWidth="1.5"
            />
          );
        })}
      </g>

      {/* LAYER 1: HEX CELLS (Terrain Art + Tactical Highlights) */}
      {cells.map(({ col, row }) => {
        const { x, y } = hexCenter(state, col, row);
        const key = hexKey(col, row);
        const terrain = state.terrain[key] ?? 'open';
        const terrainImg = HOTH_TERRAIN_IMG[terrain];
        const unit = state.units.find((item) => item.col === col && item.row === row && item.figures > 0);
        const structure = state.structures.find((item) => item.alive && item.col === col && item.row === row);
        const ordered = Boolean(unit && state.orderedIds.includes(unit.id));
        const selected = unit?.id === selectedId;
        const move = moveHexes.has(key);
        const shot = Boolean((unit && targets.has(unit.id)) || (structure && targets.has(structure.id)));
        const isHovered = hoveredHexKey === key;
        const isInspected = inspectedHexKey === key;
        const actionStatus = unit ? unitActionState.get(unit.id) ?? null : null;
        const isReadyUnit =
          actionStatus === 'ready' || Boolean(unit && phone?.previewIds.has(unit.id));
        const rushed = Boolean(phone?.rushedKeys.has(key));
        const picked = phone?.pickedKey === key;
        const isMovedUnit = actionStatus === 'moved';
        const isExhaustedUnit = actionStatus === 'exhausted';
        const isBattleReady = isReadyUnit && state.phase === 'battle';
        const sections = sectionsOf(col, row);

        const baseFill = sections.includes('center')
          ? 'rgba(226, 240, 250, 0.94)'
          : 'rgba(205, 228, 244, 0.89)';

        const strokeColor = selected || picked
          ? phone
            ? '#eab308'
            : '#ffffff'
          : shot
          ? '#ef4444'
          : move
          ? rushed
            ? '#f59e0b'
            : '#10b981'
          : isExhaustedUnit
          ? '#64748b'
          : isMovedUnit
          ? '#64748b'
          : isBattleReady
          ? '#f59e0b'
          : isReadyUnit
          ? '#10b981'
          : ordered
          ? '#eab308'
          : isInspected
          ? '#0ea5e9'
          : isHovered
          ? '#0284c7'
          : 'rgba(51, 95, 130, 0.34)';

        const strokeW = picked
          ? 4.6
          : selected
          ? phone
            ? 4.6
            : 3.4
          : shot || move
          ? 2.8
          : isReadyUnit || ordered
          ? 2.6
          : isExhaustedUnit || isMovedUnit
          ? 2.1
          : isInspected
          ? 2.6
          : isHovered
          ? 2.1
          : 1.1;

        return (
          <g
            key={key}
            onClick={() => onHex(col, row)}
            onMouseEnter={() => onHoverHex(key)}
            onMouseLeave={() => onHoverHex(null)}
            style={{ cursor: 'pointer' }}
          >
            {/* Base snow hex */}
            <polygon points={hexPoints(x, y, size)} fill={baseFill} />

            {/* Official Workshop 3467779810 Terrain Hex Artwork! */}
            {terrainImg && (
              <image
                href={terrainImg}
                x={x - size * 1.04}
                y={y - size * 1.04}
                width={size * 2.08}
                height={size * 2.08}
                preserveAspectRatio="xMidYMid slice"
                clipPath={`url(#hoth-hex-${key})`}
                opacity={unit ? 0.82 : 0.98}
              />
            )}

            {/* Move / Attack / Ready / Exhausted / Ordered Translucent Tactical Overlay */}
            {move && (
              <polygon
                points={hexPoints(x, y, size - 1.5)}
                fill={rushed ? 'rgba(245, 158, 11, 0.32)' : 'rgba(16, 185, 129, 0.28)'}
              />
            )}
            {shot && (
              <polygon
                points={hexPoints(x, y, size - 1.5)}
                fill="rgba(239, 68, 68, 0.28)"
              />
            )}
            {isExhaustedUnit && !selected && !shot && (
              <polygon
                points={hexPoints(x, y, size - 1.8)}
                fill="rgba(51, 65, 85, 0.36)"
              />
            )}
            {isMovedUnit && !selected && !shot && (
              <polygon
                points={hexPoints(x, y, size - 1.8)}
                fill="rgba(71, 85, 105, 0.22)"
              />
            )}
            {isReadyUnit && !selected && !shot && (
              <polygon
                points={hexPoints(x, y, size - 1.8)}
                fill={
                  isBattleReady
                    ? 'rgba(245, 158, 11, 0.24)'
                    : 'rgba(16, 185, 129, 0.2)'
                }
                className={phone ? undefined : 'hoth-ready-pulse'}
              />
            )}
            {ordered && !selected && !isReadyUnit && !isExhaustedUnit && !isMovedUnit && (
              <polygon
                points={hexPoints(x, y, size - 2)}
                fill="rgba(250, 204, 21, 0.18)"
              />
            )}
            {isInspected && !selected && (
              <polygon
                points={hexPoints(x, y, size - 2.2)}
                fill="rgba(56, 189, 248, 0.14)"
                stroke="#38bdf8"
                strokeWidth="1.6"
                strokeDasharray="4 2.5"
                pointerEvents="none"
              />
            )}

            {/* Hex outline */}
            <polygon
              points={hexPoints(x, y, size)}
              fill="none"
              stroke={strokeColor}
              strokeWidth={strokeW}
              strokeDasharray={isExhaustedUnit && !selected && !shot ? '5 3' : undefined}
            />

            {/* Reachable Move Target Dot */}
            {move && !unit && (
              <circle
                cx={x}
                cy={y}
                r={size * 0.22}
                fill={rushed ? '#f59e0b' : '#10b981'}
                stroke="#ecfdf5"
                strokeWidth="1.5"
                opacity="0.9"
              />
            )}
          </g>
        );
      })}

      {/* LAYER 2: FAINT RED SECTOR DIVIDER LINES (~15% OPACITY) */}
      <g pointerEvents="none" opacity={phone ? 0.42 : 0.16}>
        {flankCutXs.map((cutX, idx) => (
          <g key={`flank_cut_${idx}`}>
            {/* Subtle red dashed flank line edge-to-edge */}
            <line
              x1={cutX}
              y1={4}
              x2={cutX}
              y2={board.height - 4}
              stroke="#dc2626"
              strokeWidth="2.2"
              strokeDasharray="8 5"
            />
            {/* Matching subtle red vertical hex edges on odd rows along the flank cut */}
            {oddRows.map((row) => {
              const cy = hexCenter(state, state.minCol, row).y;
              return (
                <line
                  key={`edge_${idx}_${row}`}
                  x1={cutX}
                  y1={cy - size * 0.5}
                  x2={cutX}
                  y2={cy + size * 0.5}
                  stroke="#dc2626"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />
              );
            })}
            {/* Subtle red edge markers at top & bottom board edges */}
            <polygon
              points={`${cutX},3 ${cutX - 4.5},10 ${cutX + 4.5},10`}
              fill="#dc2626"
            />
            <polygon
              points={`${cutX},${board.height - 3} ${cutX - 4.5},${board.height - 10} ${cutX + 4.5},${board.height - 10}`}
              fill="#dc2626"
            />
          </g>
        ))}
      </g>

      {/* LAYER 3: STRUCTURES, OFFICER TOKENS & TABLETOP MINIATURES */}
      {(() => {
        let pieceIdx = 0;
        return cells.map(({ col, row }) => {
          const { x, y } = hexCenter(state, col, row);
          const key = hexKey(col, row);
          const unit = state.units.find((item) => item.col === col && item.row === row && item.figures > 0);
          const structure = state.structures.find((item) => item.alive && item.col === col && item.row === row);
          const officerHere = state.officer?.col === col && state.officer?.row === row;
          if (!unit && !structure && !officerHere) return null;
          const myPieceIdx = pieceIdx;
          pieceIdx += 1;
          const ordered = Boolean(unit && state.orderedIds.includes(unit.id));
          const selected = unit?.id === selectedId;
          const structW = labelSize ? labelSize * (structure?.kind === 'ion' ? 2.6 : 4.6) : 36;
          const structH = labelSize ? labelSize * 1.2 : 11;
          const shot = Boolean((unit && targets.has(unit.id)) || (structure && targets.has(structure.id)));

          return (
            <g
              key={`pieces_${key}`}
              className={unitsWaveClass || undefined}
              onClick={() => onHex(col, row)}
              onMouseEnter={() => onHoverHex(key)}
              onMouseLeave={() => onHoverHex(null)}
              style={
                unitsWaveClass
                  ? {
                      cursor: 'pointer',
                      transformBox: 'fill-box',
                      transformOrigin: 'center',
                      ...unitsItemStyle?.(myPieceIdx),
                    }
                  : { cursor: 'pointer' }
              }
            >
            {/* Official Structure Artwork (Ion Cannon / Shield Generator) */}
            {structure && (
              <g>
                <image
                  href={HOTH_STRUCT_IMG[structure.kind]}
                  x={x - size * 0.72}
                  y={y - size * 0.52}
                  width={size * 1.44}
                  height={size * 1.04}
                  preserveAspectRatio="xMidYMid meet"
                />
                <rect
                  x={x - structW / 2}
                  y={y + size * 0.36}
                  width={structW}
                  height={structH}
                  rx="4"
                  fill="rgba(15, 23, 42, 0.88)"
                  stroke="#f97316"
                  strokeWidth="0.9"
                />
                <text
                  x={x}
                  y={y + size * 0.36 + (labelSize ? labelSize * 0.95 : 8.3)}
                  textAnchor="middle"
                  fill="#fed7aa"
                  fontSize={labelSize || '7.5'}
                  fontWeight="800"
                >
                  {structure.kind === 'ion' ? 'ION' : 'SHIELD'}
                </text>
              </g>
            )}

            {/* Officer Objective Token */}
            {officerHere && (
              <g
                transform={`translate(${x}, ${y - size * 0.56})${labelSize ? ` scale(${labelSize / 8.5})` : ''}`}
              >
                <rect x="-15" y="-6" width="30" height="12" rx="6" fill="#facc15" stroke="#422006" strokeWidth="1" />
                <text x="0" y="3" textAnchor="middle" fill="#422006" fontSize="7.5" fontWeight="900">
                  {phone ? '★' : '★ OFF'}
                </text>
              </g>
            )}

            {/* TABLETOP MEEPLE MINIATURES FOR EVERY UNIT! */}
            {unit && (
              <UnitHexGroup
                unit={unit}
                x={x}
                y={y}
                size={size}
                ordered={ordered}
                selected={selected}
                attackable={shot}
                actionStatus={unitActionState.get(unit.id) ?? null}
                isBattlePhase={state.phase === 'battle'}
                labelSize={labelSize}
                previewed={Boolean(phone?.previewIds.has(unit.id))}
              />
            )}
          </g>
          );
        });
      })()}

      {/* Aiming Sightlines from Selected Unit to Legal Enemy Targets */}
      {selectedCenter &&
        state.phase === 'battle' &&
        Array.from(targets).map((tid) => {
          const u = state.units.find((x) => x.id === tid);
          const s = state.structures.find((x) => x.id === tid);
          const dest = u
            ? hexCenter(state, u.col, u.row)
            : s
            ? hexCenter(state, s.col, s.row)
            : null;
          if (!dest) return null;
          return (
            <g key={`aim_${tid}`} pointerEvents="none">
              <line
                x1={selectedCenter.x}
                y1={selectedCenter.y}
                x2={dest.x}
                y2={dest.y}
                stroke="#f43f5e"
                strokeWidth="2.2"
                strokeDasharray="6 4"
                opacity="0.88"
              />
              <circle
                cx={dest.x}
                cy={dest.y}
                r={size * 0.58}
                fill="none"
                stroke="#f43f5e"
                strokeWidth="2"
                strokeDasharray="5 3"
              />
            </g>
          );
        })}

      {/* Last Combat Laser Streak + Per-Die Synced Hit / Retreat Impact Flash */}
      {lastShotCoords && activeRollPulse && (
        <g
          key={`pulse_${activeRollPulse.key}`}
          pointerEvents="none"
          className="hoth-laser-fx"
        >
          <line
            x1={lastShotCoords.from.x}
            y1={lastShotCoords.from.y}
            x2={lastShotCoords.to.x}
            y2={lastShotCoords.to.y}
            stroke={lastShotCoords.side === 'rebel' ? '#fb7185' : '#4ade80'}
            strokeWidth={activeRollPulse.outcome === 'hit' ? '4.6' : '3.2'}
            strokeLinecap="round"
            opacity={activeRollPulse.outcome === 'miss' ? '0.45' : '0.9'}
          />
          {activeRollPulse.outcome === 'hit' && (
            <>
              <circle
                cx={lastShotCoords.to.x}
                cy={lastShotCoords.to.y}
                r={size * 0.82}
                fill="url(#hothHitBurst)"
              />
              <circle
                cx={lastShotCoords.to.x}
                cy={lastShotCoords.to.y}
                r={size * 0.78}
                fill="none"
                stroke="#fb7185"
                strokeWidth="3"
              />
            </>
          )}
          {activeRollPulse.outcome === 'retreat' && (
            <circle
              cx={lastShotCoords.to.x}
              cy={lastShotCoords.to.y}
              r={size * 0.84}
              fill="rgba(168, 85, 247, 0.24)"
              stroke="#c084fc"
              strokeWidth="3"
              strokeDasharray="6 3"
            />
          )}
        </g>
      )}
    </svg>
  );
};

const UnitHexGroup: React.FC<{
  unit: FieldUnit;
  x: number;
  y: number;
  size: number;
  ordered: boolean;
  selected: boolean;
  attackable: boolean;
  actionStatus: 'ready' | 'moved' | 'exhausted' | null;
  isBattlePhase: boolean;
  /** Phone label size in board units; 0 keeps the desktop labels. */
  labelSize: number;
  previewed: boolean;
}> = ({ unit, x, y, size, ordered, selected, attackable, actionStatus, isBattlePhase, labelSize, previewed }) => {
  const isRebel = unit.side === 'rebel';
  const maxFigs = UNIT_STATS[unit.kind].figures;
  const imgHref = getHothUnitMiniImage(unit.kind, unit.figures);
  const isReady = actionStatus === 'ready' || previewed;
  const isMoved = actionStatus === 'moved';
  const isExhausted = actionStatus === 'exhausted';
  const pillW = labelSize ? labelSize * (unit.medalValue > 1 ? 3.5 : 2.1) + (unit.pinned ? labelSize : 0) : 32;
  const badgeScale = labelSize ? labelSize / 8.6 : 1;

  // Give sculpted miniatures generous tabletop presence overflowing slightly above the hex top (like Spirit Island!)
  const isGiant = unit.kind === 'atat' || unit.kind === 'artillery';
  const spriteW = isGiant ? size * 1.65 : unit.figures >= 3 ? size * 1.72 : size * 1.48;
  const spriteH = isGiant ? size * 1.78 : size * 1.56;
  const spriteY = y - spriteH * 0.57;

  return (
    <g>
      {/* Subtle Faction Under-Ring so Rebel vs Empire + Ready / Exhausted is readable at a glance */}
      <ellipse
        cx={x}
        cy={y + size * 0.14}
        rx={size * 0.66}
        ry={size * 0.44}
        fill={
          isExhausted
            ? 'rgba(51, 65, 85, 0.42)'
            : isRebel
            ? 'rgba(234, 88, 12, 0.24)'
            : 'rgba(14, 116, 144, 0.24)'
        }
        stroke={
          selected
            ? '#ffffff'
            : attackable
            ? '#f43f5e'
            : isExhausted
            ? '#64748b'
            : isMoved
            ? '#94a3b8'
            : isReady
            ? isBattlePhase
              ? '#fbbf24'
              : '#34d399'
            : ordered
            ? '#facc15'
            : isRebel
            ? 'rgba(251, 146, 60, 0.85)'
            : 'rgba(56, 189, 248, 0.85)'
        }
        strokeWidth={selected || ordered || attackable || isReady ? 2.3 : 1.3}
        strokeDasharray={isExhausted && !selected && !attackable ? '3 2.5' : undefined}
      />

      {/* Actual 3D-Rendered Workshop 3467779810 Painted Miniature Squad */}
      <image
        href={imgHref}
        x={x - spriteW / 2}
        y={spriteY}
        width={spriteW}
        height={spriteH}
        preserveAspectRatio="xMidYMax meet"
        style={{
          // SVG shadows on every unit make dragging the map stutter on a phone.
          filter: labelSize && !selected && !isExhausted
            ? undefined
            : selected
            ? 'drop-shadow(0 0 6px rgba(255,255,255,0.95)) drop-shadow(0 3px 3px rgba(0,0,0,0.55))'
            : isExhausted
            ? 'grayscale(0.82) brightness(0.68) contrast(0.92) drop-shadow(0 2px 2px rgba(2,10,20,0.45))'
            : isMoved
            ? 'saturate(0.72) brightness(0.86) drop-shadow(0 2px 2px rgba(2,10,20,0.45))'
            : isReady
            ? isBattlePhase
              ? 'drop-shadow(0 0 6px rgba(251,191,36,0.9)) drop-shadow(0 3px 3px rgba(0,0,0,0.52))'
              : 'drop-shadow(0 0 6px rgba(52,211,153,0.9)) drop-shadow(0 3px 3px rgba(0,0,0,0.52))'
            : ordered
            ? 'drop-shadow(0 0 5px rgba(250,204,21,0.85)) drop-shadow(0 3px 3px rgba(0,0,0,0.5))'
            : 'drop-shadow(0 3px 3px rgba(2,10,20,0.52))',
        }}
      />

      {/* Official Unit Badge Icon (Scout / Elite / Shock / E-Web) */}
      {unit.badge && (
        <image
          href={HOTH_BADGE_IMG[unit.badge]}
          x={x + size * 0.28}
          y={y - size * 0.78}
          width={size * 0.52}
          height={size * 0.58}
        />
      )}

      {/* Status Badge: Exhausted (EXH) / Moved (✓) / Active Ordered Star (★) */}
      {ordered && isExhausted && labelSize ? (
        <g transform={`translate(${x - size * 0.5}, ${y - size * 0.5}) scale(${badgeScale})`}>
          <circle r="6.8" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.1" />
          <text y="3" textAnchor="middle" fill="#cbd5e1" fontSize="8.5" fontWeight="900">
            ✕
          </text>
        </g>
      ) : ordered && isExhausted ? (
        <g transform={`translate(${x - size * 0.44}, ${y - size * 0.56})`}>
          <rect
            x="-12"
            y="-6.2"
            width="24"
            height="12.4"
            rx="6"
            fill="#1e293b"
            stroke="#94a3b8"
            strokeWidth="1.1"
          />
          <text y="3" textAnchor="middle" fill="#cbd5e1" fontSize="6.8" fontWeight="900" letterSpacing="0.4">
            EXH
          </text>
        </g>
      ) : ordered && isMoved ? (
        <g transform={`translate(${x - size * 0.48}, ${y - size * 0.56})${labelSize ? ` scale(${badgeScale})` : ''}`}>
          <circle r="6.8" fill="#334155" stroke="#94a3b8" strokeWidth="1.1" />
          <text y="3" textAnchor="middle" fill="#e2e8f0" fontSize="8.5" fontWeight="900">
            ✓
          </text>
        </g>
      ) : ordered ? (
        <g transform={`translate(${x - size * 0.48}, ${y - size * 0.56})${labelSize ? ` scale(${badgeScale})` : ''}`}>
          <circle r="6.8" fill="#facc15" stroke="#422006" strokeWidth="1.2" />
          <text y="3" textAnchor="middle" fill="#422006" fontSize="9" fontWeight="900">
            ★
          </text>
        </g>
      ) : null}

      {/* Compact Bottom Figure / Medal Counter Pill */}
      <g transform={`translate(${x}, ${y + size * 0.58})`}>
        <rect
          x={-pillW / 2}
          y={labelSize ? -labelSize * 0.72 : -6}
          width={pillW}
          height={labelSize ? labelSize * 1.2 : 11.5}
          rx={labelSize ? labelSize * 0.5 : '5.5'}
          fill={isRebel ? 'rgba(124, 45, 18, 0.94)' : 'rgba(15, 23, 42, 0.94)'}
          stroke={isRebel ? '#fdba74' : '#7dd3fc'}
          strokeWidth="0.9"
        />
        <text
          x="0"
          y={labelSize ? labelSize * 0.24 : '2.7'}
          textAnchor="middle"
          fill="#f8fafc"
          fontSize={labelSize || '8.2'}
          fontWeight="900"
        >
          {unit.figures}/{maxFigs}
          {unit.medalValue > 1 ? ` ★${unit.medalValue}` : ''}
          {unit.pinned ? ' 🔒' : ''}
        </text>
      </g>
    </g>
  );
};

/**
 * Compact visual mini-map preview for the revamped Scenario Select screen!
 */
export const ScenarioMiniMap: React.FC<{ scenario: WorkshopScenario }> = ({ scenario }) => {
  const bounds = {
    minCol: scenario.minCol,
    maxCol: scenario.maxCol,
    minRow: scenario.minRow,
    maxRow: scenario.maxRow,
  };
  const s = bounds.maxCol - bounds.minCol > 10 ? 10 : 14;
  const center = (col: number, row: number) => ({
    x: s * Math.sqrt(3) * (col - bounds.minCol + 0.5 * (row & 1)) + s + 10,
    y: s * 1.5 * (row - bounds.minRow) + s + 10,
  });
  const w = center(bounds.maxCol, bounds.minRow).x + s * 1.5 + 8;
  const h = center(bounds.minCol, bounds.maxRow).y + s + 10;

  const terrainMap: Record<string, TerrainKind> = {};
  for (const t of scenario.terrain) {
    terrainMap[`${t.col},${t.row}`] = t.kind;
  }

  const cells: { col: number; row: number }[] = [];
  for (let row = bounds.minRow; row <= bounds.maxRow; row++) {
    for (let col = bounds.minCol; col <= bounds.maxCol; col++) {
      cells.push({ col, row });
    }
  }

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      style={{
        width: '100%',
        maxHeight: 220,
        display: 'block',
        borderRadius: 10,
        background: 'linear-gradient(155deg, #d8eaf6 0%, #a9cae2 100%)',
        border: '1.5px solid rgba(125, 211, 252, 0.55)',
      }}
    >
      {cells.map(({ col, row }) => {
        const { x, y } = center(col, row);
        const t = terrainMap[`${col},${row}`] ?? 'open';
        const fill =
          t === 'crevasse'
            ? '#0f172a'
            : t === 'serac'
            ? '#60a5fa'
            : t === 'ridge'
            ? '#64748b'
            : t === 'rocks'
            ? '#78716c'
            : t === 'trench'
            ? '#166534'
            : t === 'building' || t === 'wreckage'
            ? '#92400e'
            : 'rgba(241, 248, 255, 0.58)';
        return (
          <polygon
            key={`${col},${row}`}
            points={hexPoints(x, y, s)}
            fill={fill}
            stroke="rgba(30, 64, 95, 0.35)"
            strokeWidth="0.8"
          />
        );
      })}
      {(scenario.structures ?? []).map((st) => {
        const { x, y } = center(st.col, st.row);
        return (
          <rect
            key={st.id}
            x={x - 5}
            y={y - 5}
            width={10}
            height={10}
            rx="2"
            fill="#facc15"
            stroke="#422006"
            strokeWidth="1"
          />
        );
      })}
      {scenario.units.map((u, idx) => {
        const { x, y } = center(u.col, u.row);
        return (
          <circle
            key={idx}
            cx={x}
            cy={y}
            r={u.kind === 'atat' ? s * 0.58 : s * 0.42}
            fill={u.side === 'rebel' ? '#ea580c' : '#0f172a'}
            stroke={u.side === 'rebel' ? '#fed7aa' : '#38bdf8'}
            strokeWidth="1.4"
          />
        );
      })}
    </svg>
  );
};
