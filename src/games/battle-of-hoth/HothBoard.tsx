import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useGlide } from '../../hub/useGlide';
import { getHothUnitMiniImage, HOTH_BADGE_IMG, HOTH_STRUCT_IMG, HOTH_TERRAIN_IMG, TERRAIN_WORDS } from './hothAssets';
import {
  attacksRemaining, fullFigures, goalHexes, hexKey, legalTargets, SCENARIO_BY_ID, UNIT_STATS,
  type FieldUnit, type GoalHex, type HothState, type Side,
} from './hothEngine';
import { boardSize, hexCenter, hexesOf, hexPoints, hexSize, type Hex } from './hexGrid';
import type { Trail } from './reel';

export const SIDE_COLOR: Record<Side, string> = { rebel: '#fb923c', empire: '#38bdf8' };

/** What the player at this screen may tap, and what they have picked. The others see none of it. */
export interface BoardMarks {
  /** Units that can do something now, or that the card in the hand could order. */
  lit: ReadonlySet<string>;
  /** Units and buildings that can be fired at, in the order of the list beside the map. */
  targets: ReadonlySet<string>;
  /** Hexes to go to. "rush": the unit cannot fire afterwards. */
  hexes: ReadonlyMap<string, 'go' | 'rush'>;
  unitId: string | null;
  /** Waits for the button that confirms it. */
  pickedKey: string | null;
}

/** Ties a target on the map to its line in the list. */
export const targetLetter = (index: number) => String.fromCharCode(65 + index);

export const NO_MARKS: BoardMarks = { lit: new Set(), targets: new Set(), hexes: new Map(), unitId: null, pickedKey: null };

export interface HothBoardProps {
  state: HothState;
  marks: BoardMarks;
  trail: readonly Trail[];
  /** An attack that is on the screen right now. */
  shot: { from: Hex | null; to: Hex; side: Side } | null;
  /** Something covers the map: the units walk when it is gone. */
  hold: boolean;
  /** The hex that the info box is about. */
  infoKey: string | null;
  onHex?: (col: number, row: number) => void;
  /** Smallest text on the map, in px on the screen. */
  minText: number;
  /** Px per unit of the map. Measured if it is not given. */
  scale?: number;
  /** Names of the three parts above the map. */
  parts?: boolean;
  /** Few effects, so that a phone can drag the map smoothly. */
  lite?: boolean;
  /** Units come on the table one after the other. */
  dealt?: { className: string; style: (index: number) => React.CSSProperties | undefined };
}

const PARTS_ROOM = 22;

/** How large one unit of the map is on this screen. */
function useScale(svg: React.RefObject<SVGSVGElement | null>, width: number, height: number, given?: number): number {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = svg.current;
    if (!el || given !== undefined) return;
    const read = () => setScale(Math.min(el.clientWidth / width, el.clientHeight / height) || 1);
    read();
    const watcher = new ResizeObserver(read);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [svg, width, height, given]);
  return given ?? scale;
}

/** Whether a unit with an order has nothing left to do in this part of the turn. */
function isDone(state: HothState, unit: FieldUnit): boolean {
  if (!state.orderedIds.includes(unit.id)) return false;
  if (state.phase === 'move') return Boolean(state.moved[unit.id]);
  if (state.phase === 'relocate') return state.relocatedIds.includes(unit.id) || !state.attacked.includes(unit.id);
  if (state.phase === 'battle') return attacksRemaining(state, unit.id) === 0 || legalTargets(state, unit.id).length === 0;
  return state.phase !== 'order' && attacksRemaining(state, unit.id) === 0;
}

const GoalMark: React.FC<{ goal: GoalHex; x: number; y: number; r: number }> = ({ goal, x, y, r }) => (
  <g className={`hb-goal-mark is-${goal.kind}`} transform={`translate(${x}, ${y}) scale(${r / 10})`}>
    <circle r="10" />
    {goal.kind === 'medal' ? <path d="M0-7 2.1-2.6 7-2 3.4 1.4 4.3 6.3 0 3.9-4.3 6.3-3.4 1.4-7-2-2.1-2.6Z" />
      : goal.kind === 'exit' ? <path d={goal.row <= 0 ? 'M0-7 6 0H2.4V7h-4.8V0H-6Z' : 'M0 7 6 0H2.4V-7h-4.8V0H-6Z'} />
      : <path d="M-4.6-6.4H4.6V6.4H-4.6Z" />}
  </g>
);

const Unit: React.FC<{ state: HothState; unit: FieldUnit; text: number; size: number; targeted: boolean; lit: boolean; chosen: boolean }> = ({
  state, unit, text, size, targeted, lit, chosen,
}) => {
  const { x, y } = hexCenter(state, unit.col, unit.row);
  const stats = UNIT_STATS[unit.kind];
  const giant = unit.kind === 'atat' || unit.kind === 'artillery';
  const width = size * (giant ? 1.65 : unit.figures >= 3 ? 1.72 : 1.48);
  const height = size * (giant ? 1.78 : 1.56);
  const ordered = state.orderedIds.includes(unit.id);
  const done = isDone(state, unit);
  const officer = state.officerCarrier === unit.id;
  const label = `${unit.figures}/${fullFigures(unit)}${unit.medalValue > 1 ? ` ★${unit.medalValue}` : ''}`;
  const pill = text * (0.62 * label.length + 0.7);
  const mark = Math.max(size * 0.2, text * 0.72);
  return (
    <g className={`hb-unit is-${unit.side}${done ? ' is-done' : ''}${lit ? ' is-lit' : ''}${targeted ? ' is-target' : ''}${chosen ? ' is-chosen' : ''}`}>
      <ellipse className="hb-foot" cx={x} cy={y + size * 0.14} rx={size * 0.66} ry={size * 0.44} />
      <image href={getHothUnitMiniImage(unit.kind, unit.figures)} x={x - width / 2} y={y - height * 0.57} width={width} height={height} preserveAspectRatio="xMidYMax meet">
        <title>{stats.name}</title>
      </image>
      {unit.badge && <image href={HOTH_BADGE_IMG[unit.badge]} x={x + size * 0.28} y={y - size * 0.78} width={size * 0.52} height={size * 0.58} />}
      {officer && <text className="hb-officer" x={x + size * 0.56} y={y + size * 0.2} fontSize={text * 1.5} textAnchor="middle">★</text>}
      {ordered && (
        <g className="hb-order" transform={`translate(${x - size * 0.5}, ${y - size * 0.52}) scale(${mark / 7})`}>
          <circle r="7" />
          {done ? <path d="M-3.2.2-.9 2.6 3.4-2.4" className="is-check" /> : <path d="M0-4.8 1.5-1.6 4.9-1.2 2.4 1.2 3 4.6 0 2.9-3 4.6-2.4 1.2-4.9-1.2-1.5-1.6Z" />}
        </g>
      )}
      <g className="hb-count" transform={`translate(${x}, ${y + size * 0.58})`}>
        <rect x={-pill / 2} y={-text * 0.72} width={pill} height={text * 1.3} rx={text * 0.5} />
        <text y={text * 0.3} fontSize={text} textAnchor="middle">{label}</text>
      </g>
    </g>
  );
};

/** The snowfield. Taps go to the hexes; the pieces on them let every tap through. */
export const HothBoard: React.FC<HothBoardProps> = ({ state, marks, trail, shot, hold, infoKey, onHex, minText, scale: given, parts, lite, dealt }) => {
  const svg = useRef<SVGSVGElement>(null);
  const size = hexSize(state);
  const { width, height } = boardSize(state);
  const top = parts ? PARTS_ROOM : 0;
  const scale = useScale(svg, width, height + top, given);
  const text = Math.min(size * 0.54, Math.max(size * 0.25, minText / scale));
  useGlide(svg, String(state.seed), { hold });

  const { setup, minCol, maxCol, minRow, maxRow } = state;
  const goals = useMemo(() => new Map(goalHexes(setup.scenarioId).map((goal) => [hexKey(goal.col, goal.row), goal])), [setup.scenarioId]);
  const cells = useMemo(
    () => hexesOf({ minCol, maxCol, minRow, maxRow }).map((hex) => ({ ...hex, key: hexKey(hex.col, hex.row), ...hexCenter({ minCol, maxCol, minRow }, hex.col, hex.row) })),
    [minCol, maxCol, minRow, maxRow]
  );
  const mission = SCENARIO_BY_ID[setup.scenarioId];
  const goalAt = (key: string) => {
    const goal = goals.get(key);
    // Some goals can be reached only once.
    return goal && !(goal.kind === 'medal' && mission.hold?.permanent && state.holdClaimed) ? goal : undefined;
  };
  const unitAt = new Map(state.units.map((unit) => [hexKey(unit.col, unit.row), unit]));
  const structureAt = new Map(state.structures.filter((s) => s.alive).map((s) => [hexKey(s.col, s.row), s]));
  const at = (hex: Hex) => hexCenter(state, hex.col, hex.row);
  const cuts = [2, 6].filter((col) => col >= minCol && col <= maxCol).map((col) => hexCenter(state, col, 0).x);
  const chosen = marks.unitId ? state.units.find((u) => u.id === marks.unitId) : undefined;

  const hexState = ({ key }: { key: string }) => {
    const unit = unitAt.get(key);
    const structure = structureAt.get(key);
    const target = Boolean((unit && marks.targets.has(unit.id)) || (structure && marks.targets.has(structure.id)));
    const lit = Boolean(unit && marks.lit.has(unit.id));
    const way = marks.hexes.get(key);
    const mine = Boolean(unit && unit.id === marks.unitId);
    const picked = marks.pickedKey === key;
    return { unit, structure, target, lit, way, mine, picked, tappable: target || lit || Boolean(way) || mine };
  };
  const say = (key: string, { unit, structure, target, way }: ReturnType<typeof hexState>) => {
    const who = unit ? `${UNIT_STATS[unit.kind].name}, ${unit.figures} left` : structure ? (structure.kind === 'ion' ? 'the ion cannon' : 'the shield generator') : '';
    const place = `column ${Number(key.split(',')[0]) - minCol + 1}, row ${Number(key.split(',')[1]) - minRow + 1}`;
    if (target) return `Target: ${who}, ${place}`;
    if (way) return `${way === 'rush' ? 'Go here without firing' : 'Go here'}: ${TERRAIN_WORDS[state.terrain[key] ?? 'open'].name}, ${place}`;
    return `${who}, ${place}`;
  };

  return (
    <svg ref={svg} viewBox={`0 ${-top} ${width} ${height + top}`} className={`hb${lite ? ' is-lite' : ''}`} role="group" aria-label={`Map: ${state.scenarioName}`}>
      <defs>
        <radialGradient id="hb-halo" cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.28" />
          <stop offset="62%" stopColor="#38bdf8" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#082f49" stopOpacity="0" />
        </radialGradient>
        {cells.map(({ key, x, y }) => (
          <clipPath key={key} id={`hb-clip-${key}`}><polygon points={hexPoints(x, y, size - 0.8)} /></clipPath>
        ))}
      </defs>

      <ellipse cx={width / 2} cy={height / 2} rx={width * 0.52} ry={height * 0.52} fill="url(#hb-halo)" pointerEvents="none" />
      <g pointerEvents="none">
        {cells.map(({ key, x, y }) => <polygon key={key} points={hexPoints(x, y, size + 3.2)} fill="#7ab3d4" stroke="rgba(186, 230, 253, 0.55)" strokeWidth="1.5" />)}
      </g>

      {cells.map(({ key, col, row, x, y }) => {
        const now = hexState({ key });
        const art = HOTH_TERRAIN_IMG[state.terrain[key] ?? 'open'];
        const tap = onHex && (() => onHex(col, row));
        return (
          <g
            key={key} className={`hb-hex${now.tappable && tap ? ' is-tappable' : ''}`} onClick={tap}
            {...(now.tappable && tap ? {
              role: 'button', tabIndex: 0, 'aria-label': say(key, now), 'aria-pressed': now.mine || now.picked || undefined,
              onKeyDown: (e: React.KeyboardEvent) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                e.stopPropagation();
                tap();
              },
            } : {})}
          >
            <polygon className="hb-snow" points={hexPoints(x, y, size)} />
            {art && (
              <image
                href={art} x={x - size * 1.04} y={y - size * 1.04} width={size * 2.08} height={size * 2.08} preserveAspectRatio="xMidYMid slice"
                clipPath={`url(#hb-clip-${key})`} opacity={now.unit ? 0.82 : 0.98}
              />
            )}
          </g>
        );
      })}

      <g className="hb-cuts" pointerEvents="none">
        {cuts.map((x) => <line key={x} x1={x} y1={2} x2={x} y2={height - 4} />)}
        {parts && ['Left', 'Center', 'Right'].map((name, i) => (
          <text key={name} x={(i === 0 ? cuts[0]! : i === 1 ? cuts[0]! + cuts[1]! : cuts[1]! + width) / 2} y={-3} fontSize={Math.max(text, 11)} textAnchor="middle">{name}</text>
        ))}
      </g>

      {/* Rings: what a hex is worth, and what can be done with it. */}
      <g pointerEvents="none">
        {cells.map((cell) => {
          const { key, x, y } = cell;
          const { unit, structure, target, lit, way, mine, picked } = hexState(cell);
          const goal = goalAt(key);
          const look = picked ? 'is-picked' : mine ? 'is-mine' : target ? 'is-target' : way ? `is-${way}` : lit ? 'is-lit' : null;
          if (!goal && !look && infoKey !== key) return null;
          const empty = !unit && !structure && !state.terrain[key];
          return (
            <g key={key}>
              {goal && <polygon className="hb-goal" points={hexPoints(x, y, size - 3.4)} />}
              {look && <polygon className={`hb-ring ${look}`} points={hexPoints(x, y, size - 1)} />}
              {infoKey === key && !look && <polygon className="hb-info" points={hexPoints(x, y, size - 1.6)} />}
              {goal && <GoalMark goal={goal} x={empty ? x : x - size * 0.6} y={empty ? y : y + size * 0.42} r={size * (empty ? 0.34 : 0.22)} />}
              {way && !unit && <circle className={`hb-dot is-${way}`} cx={x} cy={goal && empty ? y - size * 0.56 : y} r={size * 0.2} />}
            </g>
          );
        })}
      </g>

      <g pointerEvents="none">
        {trail.map(({ id, from, to, fallen }) => {
          const a = at(from);
          if (!to) {
            return (
              <g key={id} className={`hb-gone${fallen ? ' is-fallen' : ''}`}>
                <circle cx={a.x} cy={a.y} r={size * 0.5} />
                {fallen && <path d={`M${a.x - size * 0.22} ${a.y - size * 0.22}l${size * 0.44} ${size * 0.44}m0 ${-size * 0.44}l${-size * 0.44} ${size * 0.44}`} />}
              </g>
            );
          }
          const b = at(to);
          return (
            <g key={id} className="hb-trail">
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
              <circle cx={a.x} cy={a.y} r={size * 0.12} />
            </g>
          );
        })}
      </g>

      {/* Below the pieces, so that their numbers can still be read. */}
      {shot && (() => {
        const [a, b] = [shot.from ? at(shot.from) : null, at(shot.to)];
        const ring = size * 0.84;
        const near = a ? ring / Math.hypot(b.x - a.x, b.y - a.y) : 0;
        return (
          <g className={`hb-shot is-${shot.side}`} pointerEvents="none">
            {a && <line x1={a.x} y1={a.y} x2={b.x - (b.x - a.x) * near} y2={b.y - (b.y - a.y) * near} />}
            <circle cx={b.x} cy={b.y} r={ring} />
          </g>
        );
      })()}

      <g pointerEvents="none">
        {state.structures.filter((s) => s.alive).map((structure) => {
          const { x, y } = at(structure);
          const label = structure.kind === 'shield' ? 'Shield' : mission.ion ? `Ion ${state.ionCharge}/${mission.ion.need}` : 'Ion';
          const box = text * (0.6 * label.length + 0.8);
          return (
            <g key={structure.id} className="hb-building">
              <image href={HOTH_STRUCT_IMG[structure.kind]} x={x - size * 0.72} y={y - size * 0.62} width={size * 1.44} height={size * 1.04} preserveAspectRatio="xMidYMid meet" />
              <rect x={x - box / 2} y={y + size * 0.58 - text * 0.72} width={box} height={text * 1.3} rx={text * 0.4} />
              <text x={x} y={y + size * 0.58 + text * 0.3} fontSize={text} textAnchor="middle">{label}</text>
            </g>
          );
        })}
        {[...state.units].sort((a, b) => a.row - b.row || a.col - b.col).map((unit, i) => (
          <g key={unit.id} data-glide={unit.id}>
            <g className={dealt?.className || undefined} style={dealt?.className ? { transformBox: 'fill-box', transformOrigin: 'center', ...dealt.style(i) } : undefined}>
              <Unit state={state} unit={unit} text={text} size={size} targeted={marks.targets.has(unit.id)} lit={marks.lit.has(unit.id)} chosen={unit.id === marks.unitId} />
            </g>
          </g>
        ))}
        {state.officer && !state.officerCarrier && (() => {
          const { x, y } = at(state.officer);
          const box = text * 5.2;
          return (
            <g className="hb-officer-token" data-glide="officer">
              <rect x={x - box / 2} y={y - text * 0.75} width={box} height={text * 1.5} rx={text * 0.7} />
              <text x={x} y={y + text * 0.32} fontSize={text} textAnchor="middle">Officer</text>
            </g>
          );
        })()}
      </g>

      <g pointerEvents="none">
        {chosen && [...state.units, ...state.structures].filter((spot) => marks.targets.has(spot.id)).map((spot) => {
          const [a, b] = [at(chosen), at(spot)];
          return <line key={spot.id} className={`hb-aim${marks.pickedKey === hexKey(spot.col, spot.row) ? ' is-picked' : ''}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
        })}
        {marks.targets.size > 1 && [...marks.targets].map((id, i) => {
          const spot = state.units.find((u) => u.id === id) ?? state.structures.find((s) => s.id === id);
          if (!spot) return null;
          const { x, y } = at(spot);
          return (
            <g key={id} className="hb-letter" transform={`translate(${x - size * 0.52}, ${y - size * 0.5})`}>
              <circle r={text * 0.82} />
              <text y={text * 0.36} fontSize={text} textAnchor="middle">{targetLetter(i)}</text>
            </g>
          );
        })}
      </g>
    </svg>
  );
};
