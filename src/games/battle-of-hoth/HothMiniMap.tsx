import React from 'react';
import { goalHexes, hexKey, type TerrainKind } from './hothEngine';
import type { WorkshopScenario } from './hothScenarios';
import { boardSize, hexCenter, hexesOf, hexPoints, hexSize } from './hexGrid';

const GROUND: Record<TerrainKind, string> = {
  open: '#eef6fc',
  ridge: '#8fa3b8',
  rocks: '#a19a93',
  crevasse: '#16233a',
  serac: '#7db8ee',
  trench: '#6f9e7f',
  building: '#b98052',
  wreckage: '#b98052',
};

/** A mission at a glance: the ground, both armies, and a gold ring around every hex that counts. */
export const HothMiniMap: React.FC<{ mission: WorkshopScenario }> = ({ mission }) => {
  const size = hexSize(mission);
  const { width, height } = boardSize(mission);
  const at = (hex: { col: number; row: number }) => hexCenter(mission, hex.col, hex.row);
  const ground = new Map(mission.terrain.map((t) => [hexKey(t.col, t.row), t.kind]));
  return (
    <svg className="hoth-mini" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Map of ${mission.name}. Orange: Rebellion, below. Blue: Empire, above. Gold rings: mission goals.`}>
      {hexesOf(mission).map((hex) => {
        const { x, y } = at(hex);
        return <polygon key={hexKey(hex.col, hex.row)} points={hexPoints(x, y, size)} fill={GROUND[ground.get(hexKey(hex.col, hex.row)) ?? 'open']} stroke="#9dbdd6" strokeWidth="1.4" />;
      })}
      {goalHexes(mission.id).map((goal) => {
        const { x, y } = at(goal);
        return <polygon key={`goal ${hexKey(goal.col, goal.row)}`} points={hexPoints(x, y, size - 3)} fill="rgba(250, 204, 21, 0.34)" stroke="#b45309" strokeWidth="5" />;
      })}
      {mission.structures.map((structure) => {
        const { x, y } = at(structure);
        return <rect key={structure.id} x={x - size * 0.42} y={y - size * 0.42} width={size * 0.84} height={size * 0.84} rx="4" fill="#facc15" stroke="#422006" strokeWidth="3" />;
      })}
      {mission.units.map((unit) => {
        const { x, y } = at(unit);
        const rebel = unit.side === 'rebel';
        return (
          <circle
            key={hexKey(unit.col, unit.row)} cx={x} cy={y} r={size * (unit.kind === 'atat' ? 0.6 : 0.44)}
            fill={rebel ? '#ea580c' : '#0b4a8f'} stroke={rebel ? '#fff1e6' : '#e0f2fe'} strokeWidth="3"
          />
        );
      })}
    </svg>
  );
};
