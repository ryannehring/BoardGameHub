import React, { useMemo } from 'react';
import {
  getHothUnitMiniImage,
  HOTH_BADGE_IMG,
  HOTH_STRUCT_IMG,
  HOTH_TERRAIN_IMG,
} from './hothAssets';
import {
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
    x: size * Math.sqrt(3) * (colIndex + 0.5 * (row & 1)) + size + 22,
    y: size * 1.5 * rowIndex + size + 28,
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
  const width = hexCenter(bounds, bounds.maxCol, bounds.minRow).x + size * 1.5 + 18;
  const height = hexCenter(bounds, bounds.minCol, bounds.maxRow).y + size + 20;
  return { width, height };
}

export interface HothBoardProps {
  state: HothState;
  selectedId: string | null;
  hoveredHexKey: string | null;
  /** Synced with the Combat Dice Tray as each die highlights its effect */
  activeRollPulse?: { key: string; outcome: 'hit' | 'retreat' | 'miss' | 'rolling' } | null;
  onHoverHex: (key: string | null) => void;
  onHex: (col: number, row: number) => void;
}

export const HothBoard: React.FC<HothBoardProps> = ({
  state,
  selectedId,
  hoveredHexKey,
  activeRollPulse,
  onHoverHex,
  onHex,
}) => {
  const moveHexes = useMemo(() => {
    const set = new Set<string>();
    if ((state.phase === 'move' || state.phase === 'relocate') && selectedId) {
      for (const hex of reachableHexes(state, selectedId)) {
        set.add(hexKey(hex.col, hex.row));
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

  const size = hexSize(state);
  const board = boardSize(state);
  const cells: { col: number; row: number }[] = [];
  for (let row = state.minRow; row <= state.maxRow; row += 1) {
    for (let col = state.minCol; col <= state.maxCol; col += 1) {
      cells.push({ col, row });
    }
  }
  const labelRow = state.minRow;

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

      {/* Glacial Hoth Snowfield Surface */}
      <rect
        x="2"
        y="2"
        width={board.width - 4}
        height={board.height - 4}
        rx="12"
        fill="url(#hothSnowBg)"
        stroke="rgba(125, 211, 252, 0.55)"
        strokeWidth="2"
      />

      {/* Sector Labels (Left / Center / Right) */}
      <text x={hexCenter(state, state.minCol + 1, labelRow).x} y={18} textAnchor="middle" fill="#0369a1" fontSize="11.5" fontWeight="900" letterSpacing="1.2">
        ◀ LEFT FLANK
      </text>
      <text x={hexCenter(state, Math.round((state.minCol + state.maxCol) / 2), labelRow).x} y={18} textAnchor="middle" fill="#b45309" fontSize="11.5" fontWeight="900" letterSpacing="1.2">
        ◆ CENTER ◆
      </text>
      <text x={hexCenter(state, state.maxCol - 1, labelRow).x} y={18} textAnchor="middle" fill="#c2410c" fontSize="11.5" fontWeight="900" letterSpacing="1.2">
        RIGHT FLANK ▶
      </text>

      {/* HEX CELLS: Official Terrain Art + Highlights + Structures + Meeples */}
      {cells.map(({ col, row }) => {
        const { x, y } = hexCenter(state, col, row);
        const key = hexKey(col, row);
        const terrain = state.terrain[key] ?? 'open';
        const terrainImg = HOTH_TERRAIN_IMG[terrain];
        const unit = state.units.find((item) => item.col === col && item.row === row && item.figures > 0);
        const structure = state.structures.find((item) => item.alive && item.col === col && item.row === row);
        const officerHere = state.officer?.col === col && state.officer?.row === row;
        const ordered = Boolean(unit && state.orderedIds.includes(unit.id));
        const selected = unit?.id === selectedId;
        const move = moveHexes.has(key);
        const shot = Boolean((unit && targets.has(unit.id)) || (structure && targets.has(structure.id)));
        const isHovered = hoveredHexKey === key;
        const sections = sectionsOf(col, row);
        const isSectorBorder = sections.length > 1;

        const baseFill = isSectorBorder
          ? 'rgba(186, 218, 240, 0.55)'
          : sections.includes('center')
          ? 'rgba(226, 240, 250, 0.6)'
          : 'rgba(205, 228, 244, 0.55)';

        const strokeColor = selected
          ? '#ffffff'
          : shot
          ? '#ef4444'
          : move
          ? '#10b981'
          : ordered
          ? '#eab308'
          : isHovered
          ? '#0284c7'
          : isSectorBorder
          ? 'rgba(217, 119, 6, 0.55)'
          : 'rgba(51, 95, 130, 0.34)';

        const strokeW = selected ? 3.4 : shot || move ? 2.8 : ordered ? 2.6 : isHovered ? 2 : 1.1;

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

            {/* Move / Attack / Ordered Translucent Tactical Overlay */}
            {move && (
              <polygon
                points={hexPoints(x, y, size - 1.5)}
                fill="rgba(16, 185, 129, 0.28)"
              />
            )}
            {shot && (
              <polygon
                points={hexPoints(x, y, size - 1.5)}
                fill="rgba(239, 68, 68, 0.28)"
              />
            )}
            {ordered && !selected && (
              <polygon
                points={hexPoints(x, y, size - 2)}
                fill="rgba(250, 204, 21, 0.16)"
              />
            )}

            {/* Hex outline */}
            <polygon
              points={hexPoints(x, y, size)}
              fill="none"
              stroke={strokeColor}
              strokeWidth={strokeW}
            />

            {/* Reachable Move Target Dot */}
            {move && !unit && (
              <circle
                cx={x}
                cy={y}
                r={size * 0.22}
                fill="#10b981"
                stroke="#ecfdf5"
                strokeWidth="1.5"
                opacity="0.9"
              />
            )}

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
                  x={x - 18}
                  y={y + size * 0.36}
                  width={36}
                  height={11}
                  rx="4"
                  fill="rgba(15, 23, 42, 0.88)"
                  stroke="#f97316"
                  strokeWidth="0.9"
                />
                <text
                  x={x}
                  y={y + size * 0.36 + 8.3}
                  textAnchor="middle"
                  fill="#fed7aa"
                  fontSize="7.5"
                  fontWeight="800"
                >
                  {structure.kind === 'ion' ? 'ION' : 'SHIELD'}
                </text>
              </g>
            )}

            {/* Officer Objective Token */}
            {officerHere && (
              <g transform={`translate(${x}, ${y - size * 0.56})`}>
                <rect x="-15" y="-6" width="30" height="12" rx="6" fill="#facc15" stroke="#422006" strokeWidth="1" />
                <text x="0" y="3" textAnchor="middle" fill="#422006" fontSize="7.5" fontWeight="900">
                  ★ OFF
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
              />
            )}
          </g>
        );
      })}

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
      {lastShotCoords && (
        <g
          key={activeRollPulse ? `pulse_${activeRollPulse.key}` : `shot_${state.turn}_${state.log.length}`}
          pointerEvents="none"
          className="hoth-laser-fx"
        >
          <line
            x1={lastShotCoords.from.x}
            y1={lastShotCoords.from.y}
            x2={lastShotCoords.to.x}
            y2={lastShotCoords.to.y}
            stroke={lastShotCoords.side === 'rebel' ? '#fb7185' : '#4ade80'}
            strokeWidth={activeRollPulse?.outcome === 'hit' ? '4.6' : '3.2'}
            strokeLinecap="round"
            opacity={activeRollPulse?.outcome === 'miss' ? '0.45' : '0.9'}
          />
          {((activeRollPulse && activeRollPulse.outcome === 'hit') ||
            (!activeRollPulse && lastShotCoords.hits > 0)) && (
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
          {activeRollPulse?.outcome === 'retreat' && (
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
}> = ({ unit, x, y, size, ordered, selected, attackable }) => {
  const isRebel = unit.side === 'rebel';
  const maxFigs = UNIT_STATS[unit.kind].figures;
  const imgHref = getHothUnitMiniImage(unit.kind, unit.figures);

  // Give sculpted miniatures generous tabletop presence overflowing slightly above the hex top (like Spirit Island!)
  const isGiant = unit.kind === 'atat' || unit.kind === 'artillery';
  const spriteW = isGiant ? size * 1.65 : unit.figures >= 3 ? size * 1.72 : size * 1.48;
  const spriteH = isGiant ? size * 1.78 : size * 1.56;
  const spriteY = y - spriteH * 0.57;

  return (
    <g>
      {/* Subtle Faction Under-Ring so Rebel vs Empire is readable at a glance */}
      <ellipse
        cx={x}
        cy={y + size * 0.14}
        rx={size * 0.66}
        ry={size * 0.44}
        fill={isRebel ? 'rgba(234, 88, 12, 0.24)' : 'rgba(14, 116, 144, 0.24)'}
        stroke={
          selected
            ? '#ffffff'
            : attackable
            ? '#f43f5e'
            : ordered
            ? '#facc15'
            : isRebel
            ? 'rgba(251, 146, 60, 0.85)'
            : 'rgba(56, 189, 248, 0.85)'
        }
        strokeWidth={selected || ordered || attackable ? 2.2 : 1.3}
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
          filter: selected
            ? 'drop-shadow(0 0 6px rgba(255,255,255,0.95)) drop-shadow(0 3px 3px rgba(0,0,0,0.55))'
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

      {/* Ordered Gold Command Star */}
      {ordered && (
        <g transform={`translate(${x - size * 0.48}, ${y - size * 0.56})`}>
          <circle r="6.8" fill="#facc15" stroke="#422006" strokeWidth="1.2" />
          <text y="3" textAnchor="middle" fill="#422006" fontSize="9" fontWeight="900">
            ★
          </text>
        </g>
      )}

      {/* Compact Bottom Figure / Medal Counter Pill */}
      <g transform={`translate(${x}, ${y + size * 0.58})`}>
        <rect
          x={-16}
          y={-6}
          width={32}
          height={11.5}
          rx="5.5"
          fill={isRebel ? 'rgba(124, 45, 18, 0.94)' : 'rgba(15, 23, 42, 0.94)'}
          stroke={isRebel ? '#fdba74' : '#7dd3fc'}
          strokeWidth="0.9"
        />
        <text
          x="0"
          y="2.7"
          textAnchor="middle"
          fill="#f8fafc"
          fontSize="8.2"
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
