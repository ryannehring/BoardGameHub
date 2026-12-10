import React, { useMemo } from 'react';
import { NATION_META } from './mapData';
import type { NationId, WotrState } from './types';
import { WOTR_CUTOUT_ASSETS } from './wotrCutoutAssets';
import { armyHasAnyLeader, getArmyUnitCount } from './wotrEngine';
import {
  WOTR_MAP_HEIGHT,
  WOTR_MAP_WIDTH,
  getWotrCartography,
  projectWotrPoint,
  type RegionPolygonData,
} from './wotrCartography';

export interface WotrMiddleEarthBoardProps {
  state: WotrState;
  selectedRegionId: string | null;
  moveTargets: Set<string>;
  attackTargets: Set<string>;
  fellowshipPos: { x: number; y: number; label: string };
  mapZoom: number;
  boardWaveClass?: string;
  tracksWaveClass?: string;
  onRegionClick: (regionId: string) => void;
}

const NATION_FILL: Record<NationId, string> = {
  elves: '#87b08e',
  gondor: '#aebec9',
  rohan: '#bec786',
  north: '#cdc49d',
  dwarves: '#bfa484',
  isengard: '#a69670',
  sauron: '#724d47',
  southrons: '#caa374',
};

const NATION_BORDER_COLOR: Record<NationId, string> = {
  elves: '#059669',
  gondor: '#2563eb',
  rohan: '#15803d',
  north: '#0284c7',
  dwarves: '#b45309',
  isengard: '#ca8a04',
  sauron: '#dc2626',
  southrons: '#ea580c',
};

function getRegionFill(r: RegionPolygonData): string {
  if (r.def.nation) {
    if (r.def.nation === 'sauron' && r.biome === 'mordor') return '#5c3c3a';
    return NATION_FILL[r.def.nation];
  }
  switch (r.biome) {
    case 'mordor':
      return '#755c52';
    case 'forest':
      return '#9db184';
    case 'mountains':
      return '#b4a992';
    case 'desert':
      return '#cfb186';
    case 'coastal':
      return '#cfc5a4';
    case 'plains':
      return '#cec49a';
    default:
      return '#cfc09b';
  }
}

function splitLabelLines(name: string): string[] {
  if (name.length <= 13) return [name];
  const words = name.split(' ');
  if (words.length <= 1) return [name];
  const mid = Math.ceil(name.length / 2);
  let bestSplit = 1;
  let bestDiff = Infinity;
  let acc = 0;
  for (let i = 0; i < words.length - 1; i++) {
    acc += words[i].length + (i > 0 ? 1 : 0);
    const diff = Math.abs(acc - mid);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestSplit = i + 1;
    }
  }
  return [words.slice(0, bestSplit).join(' '), words.slice(bestSplit).join(' ')];
}

export const WotrMiddleEarthBoard: React.FC<WotrMiddleEarthBoardProps> = ({
  state,
  selectedRegionId,
  moveTargets,
  attackTargets,
  fellowshipPos,
  mapZoom,
  tracksWaveClass = '',
  onRegionClick,
}) => {
  const carto = useMemo(() => getWotrCartography(), []);
  const projectedFellowship = useMemo(
    () => projectWotrPoint(fellowshipPos.x, fellowshipPos.y),
    [fellowshipPos.x, fellowshipPos.y]
  );

  // Gentle counter-scaling so tokens stay crisp when zoomed 2x–3x
  const tokenScale = Number((1 / Math.pow(Math.max(1, mapZoom), 0.48)).toFixed(3));
  const selectedRegion = selectedRegionId ? carto.regionById[selectedRegionId] : null;

  return (
    <svg
      className="wotr-svg-board"
      viewBox={`0 0 ${WOTR_MAP_WIDTH} ${WOTR_MAP_HEIGHT}`}
      role="img"
      aria-label="War of the Ring Middle-earth Interactive Map"
    >
      <defs>
        {/* Subtle parchment vellum noise grain */}
        <filter id="wotr-parchment-grain" x="0%" y="0%" width="100%" height="100%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.65"
            numOctaves="3"
            seed="19"
            result="noise"
          />
          <feColorMatrix
            type="matrix"
            values="0.33 0.33 0.33 0 0  0.30 0.30 0.30 0 0  0.24 0.24 0.24 0 0  0 0 0 0.085 0"
          />
        </filter>

        {/* Soft Spirit-Island-style coastal reef blur */}
        <filter id="wotr-reef-blur" x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="11" />
        </filter>

        {/* Subtle drop shadow for tokens */}
        <filter id="wotr-token-shadow" x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="2" stdDeviation="2.2" floodColor="#000000" floodOpacity="0.72" />
        </filter>

        {/* Feathered edge gradients for North / East / South frontier integration */}
        <linearGradient id="wotr-fade-north" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#000" />
          <stop offset="5.5%" stopColor="#fff" />
          <stop offset="94.5%" stopColor="#fff" />
          <stop offset="100%" stopColor="#000" />
        </linearGradient>

        <linearGradient id="wotr-fade-east" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#fff" />
          <stop offset="90%" stopColor="#fff" />
          <stop offset="97.5%" stopColor="#000" />
          <stop offset="100%" stopColor="#000" />
        </linearGradient>

        {/* Capped + Feathered Continent Boundary Mask (Spirit Island style!) */}
        <mask id="wotr-continent-feather-mask">
          <rect x="0" y="0" width={WOTR_MAP_WIDTH} height={WOTR_MAP_HEIGHT} fill="black" />
          <path d={carto.continentPathD} fill="white" />
          {/* Soft dark feather strips along the uncapped Northern, Eastern & Southern frontiers */}
          <rect x="0" y="0" width={WOTR_MAP_WIDTH} height="86" fill="url(#wotr-feather-top)" />
          <rect x="1350" y="0" width="250" height={WOTR_MAP_HEIGHT} fill="url(#wotr-feather-right)" />
          <rect x="0" y="1038" width={WOTR_MAP_WIDTH} height="82" fill="url(#wotr-feather-bottom)" />
        </mask>

        <linearGradient id="wotr-feather-top" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#000" stopOpacity="1" />
          <stop offset="44%" stopColor="#000" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#000" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="wotr-feather-right" x1="1" y1="0" x2="0" y2="0">
          <stop offset="0%" stopColor="#000" stopOpacity="1" />
          <stop offset="48%" stopColor="#000" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#000" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="wotr-feather-bottom" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#000" stopOpacity="1" />
          <stop offset="50%" stopColor="#000" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#000" stopOpacity="0" />
        </linearGradient>

        <clipPath id="wotr-continent-clip">
          <path d={carto.continentPathD} />
        </clipPath>

        {/* Warm Mordor volcanic glow */}
        <radialGradient id="wotr-mordor-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#dc2626" stopOpacity="0.32" />
          <stop offset="55%" stopColor="#7f1d1d" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#450a0a" stopOpacity="0" />
        </radialGradient>

        {/* Subtle sea bathymetry radial glow */}
        <radialGradient id="wotr-sea-glow" cx="30%" cy="56%" r="48%">
          <stop offset="0%" stopColor="#2c6f82" stopOpacity="0.28" />
          <stop offset="60%" stopColor="#143c4c" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#0a1622" stopOpacity="0" />
        </radialGradient>

        {/* Inland Sea gradient */}
        <linearGradient id="wotr-inland-water" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#35687a" />
          <stop offset="100%" stopColor="#1c4152" />
        </linearGradient>
      </defs>

      {/* 1. SUBTLE BELEGAER SEA BATHYMETRY & NAUTICAL RHUMB LINES */}
      <rect x="0" y="0" width={WOTR_MAP_WIDTH} height={WOTR_MAP_HEIGHT} fill="url(#wotr-sea-glow)" />

      <g className="wotr-sea-ornaments" opacity="0.42" pointerEvents="none">
        {/* Subtle nautical rhumb lines radiating from Belegaer Compass Rose */}
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const cx = 215;
          const cy = 735;
          return (
            <line
              key={deg}
              x1={cx}
              y1={cy}
              x2={cx + Math.cos(rad) * 520}
              y2={cy + Math.sin(rad) * 520}
              stroke="#d4af5f"
              strokeWidth={deg % 90 === 0 ? 0.75 : 0.4}
              strokeDasharray={deg % 90 === 0 ? undefined : '4 6'}
              opacity={deg % 90 === 0 ? 0.45 : 0.28}
            />
          );
        })}

        {/* Classic Cartographic Compass Rose in Belegaer Ocean */}
        <g transform="translate(215, 735)">
          <circle r="38" fill="rgba(10, 22, 34, 0.45)" stroke="#d4af5f" strokeWidth="1.2" />
          <circle r="31" fill="none" stroke="#d4af5f" strokeWidth="0.6" strokeDasharray="3 3" />
          {/* 4 Major Cardinal Points */}
          <polygon points="0,-46 7,-7 0,0" fill="#f5d68a" />
          <polygon points="0,-46 -7,-7 0,0" fill="#9c7a38" />
          <polygon points="0,46 -7,7 0,0" fill="#f5d68a" />
          <polygon points="0,46 7,7 0,0" fill="#9c7a38" />
          <polygon points="46,0 7,7 0,0" fill="#f5d68a" />
          <polygon points="46,0 7,-7 0,0" fill="#9c7a38" />
          <polygon points="-46,0 -7,-7 0,0" fill="#f5d68a" />
          <polygon points="-46,0 -7,7 0,0" fill="#9c7a38" />
          {/* Minor Intercardinal Points */}
          {[45, 135, 225, 315].map((a) => (
            <polygon
              key={a}
              points="0,-28 4,-4 0,0 -4,-4"
              fill="#d4af5f"
              opacity="0.72"
              transform={`rotate(${a})`}
            />
          ))}
          <circle r="4.5" fill="#1b1610" stroke="#f5d68a" strokeWidth="1.2" />
          <text y="-51" textAnchor="middle" className="wotr-compass-dir">N</text>
          <text y="60" textAnchor="middle" className="wotr-compass-dir">S</text>
          <text x="54" y="4" textAnchor="middle" className="wotr-compass-dir">E</text>
          <text x="-54" y="4" textAnchor="middle" className="wotr-compass-dir">W</text>
        </g>

        {/* Sea Cartography Labels */}
        <text x="152" y="542" className="wotr-sea-title" transform="rotate(-14 152 542)">
          BELEGAER
        </text>
        <text x="148" y="562" className="wotr-sea-sub" transform="rotate(-14 148 562)">
          The Sundering Seas
        </text>
        <text x="530" y="968" className="wotr-sea-sub" transform="rotate(14 530 968)">
          Bay of Belfalas
        </text>
      </g>

      {/* 2. SPIRIT-ISLAND-STYLE COASTAL REEF HALO (Under landmass) */}
      <path
        d={carto.continentPathD}
        fill="#194d5c"
        stroke="#27798d"
        strokeWidth="18"
        opacity="0.52"
        filter="url(#wotr-reef-blur)"
      />
      <path
        d={carto.westernCoastPathD}
        fill="none"
        stroke="#86c5d4"
        strokeWidth="6"
        strokeLinecap="round"
        opacity="0.26"
      />

      {/* 3. FEATHERED & CAPPED MIDDLE-EARTH LANDMASS */}
      <g mask="url(#wotr-continent-feather-mask)">
        <g clipPath="url(#wotr-continent-clip)">
          {/* Warm aged parchment base */}
          <path d={carto.continentPathD} fill="#c8b891" />

          {/* 3A. ALL 105 INTERACTIVE REGION TERRITORIES */}
          {carto.regions.map((r) => {
            const isSel = selectedRegionId === r.id;
            const isMove = moveTargets.has(r.id);
            const isAtk = attackTargets.has(r.id);
            const reg = state.regions[r.id];
            const armyCount = getArmyUnitCount(reg.army);
            const siegeCount = getArmyUnitCount(reg.besiegedArmy);
            const fill = getRegionFill(r);

            return (
              <g
                key={r.id}
                data-region={r.id}
                aria-label={r.def.name}
                className={`wotr-territory ${isSel ? 'is-selected' : ''} ${
                  isMove ? 'is-target-move' : ''
                } ${isAtk ? 'is-target-attack' : ''}`}
                onClick={() => onRegionClick(r.id)}
              >
                <title>
                  {`${r.def.name}${r.def.settlement ? ` (${r.def.settlement}, ${r.def.vp} VP)` : ''}${
                    r.def.nation ? ` • ${NATION_META[r.def.nation].name}` : ''
                  }${
                    armyCount > 0
                      ? ` — ${reg.army!.side === 'fp' ? 'FP' : 'Shadow'} Army: ${armyCount}`
                      : ''
                  }${siegeCount > 0 ? ` [Besieged: ${siegeCount}]` : ''}`}
                </title>
                <path
                  d={r.pathD}
                  fill={fill}
                  stroke="rgba(56, 40, 22, 0.34)"
                  strokeWidth="1.05"
                  strokeLinejoin="round"
                />
                {/* Interactive state wash (hover / move target / attack target / selected) */}
                <path d={r.pathD} className="wotr-territory-overlay" />
              </g>
            );
          })}

          {/* Mordor volcanic atmospheric aura */}
          <ellipse
            cx={projectWotrPoint(84.5, 67.5).x}
            cy={projectWotrPoint(84.5, 67.5).y}
            rx="165"
            ry="135"
            fill="url(#wotr-mordor-glow)"
            pointerEvents="none"
          />

          {/* Tactile parchment grain overlay */}
          <rect
            x="0"
            y="0"
            width={WOTR_MAP_WIDTH}
            height={WOTR_MAP_HEIGHT}
            filter="url(#wotr-parchment-grain)"
            pointerEvents="none"
          />

          {/* 3B. SUBTLE TOLKIEN FOREST CLUSTERS */}
          <g className="wotr-forests" pointerEvents="none" opacity="0.45">
            {carto.forestClusters.map((tr) => (
              <g
                key={tr.id}
                transform={`translate(${tr.x}, ${tr.y}) scale(${tr.scale})`}
              >
                <circle cx="-4" cy="1" r="4.5" fill="#2f5233" />
                <circle cx="4" cy="1.5" r="4.2" fill="#3a633d" />
                <circle cx="0" cy="-3" r="5" fill="#467547" />
              </g>
            ))}
          </g>

          {/* 3C. NATION REALM BORDERS & IMPASSABLE MOUNTAIN WALLS */}
          <g pointerEvents="none">
            {carto.borders
              .filter((b) => b.isNationBorder && !b.isImpassable)
              .map((b) => {
                const color =
                  (b.nationA && NATION_BORDER_COLOR[b.nationA]) ||
                  (b.nationB && NATION_BORDER_COLOR[b.nationB]) ||
                  '#5c4730';
                return (
                  <path
                    key={b.id}
                    d={b.d}
                    fill="none"
                    stroke={color}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity="0.72"
                  />
                );
              })}

            {carto.borders
              .filter((b) => b.isImpassable)
              .map((b) => (
                <path
                  key={b.id}
                  d={b.d}
                  fill="none"
                  stroke="#261c15"
                  strokeWidth="3.6"
                  strokeLinecap="round"
                  opacity="0.82"
                />
              ))}

            {/* Hand-inked Tolkien Mountain Peak Chevrons along impassable ridges */}
            {carto.mountainPeaks.map((mt) => (
              <g
                key={mt.id}
                transform={`translate(${mt.x}, ${mt.y}) scale(${mt.scale})`}
              >
                <path
                  d="M -9 5 L 0 -7 L 9 5 Z"
                  fill={mt.volcanic ? '#3a2523' : '#6e5c47'}
                  stroke={mt.volcanic ? '#1a0d0d' : '#2f2419'}
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
                <path
                  d="M 0 -7 L 3 5 L 9 5 Z"
                  fill={mt.volcanic ? '#241413' : '#4a3d2e'}
                  opacity="0.65"
                />
                {!mt.volcanic && (
                  <path d="M -2.6 -3.4 L 0 -7 L 2.4 -3.4 L 0.5 -2.4 L -1.2 -3.1 Z" fill="#efe6d2" opacity="0.6" />
                )}
              </g>
            ))}
          </g>

          {/* 3D. GREAT RIVERS & INLAND SEAS (rendered cleanly above Voronoi borders) */}
          <g className="wotr-waters" pointerEvents="none">
            {carto.rivers.map((rv) => (
              <g key={rv.id}>
                <path
                  d={rv.d}
                  fill="none"
                  stroke="#e7dab8"
                  strokeWidth={rv.width + 2.2}
                  strokeLinecap="round"
                  opacity="0.45"
                />
                <path
                  d={rv.d}
                  fill="none"
                  stroke="#2f667a"
                  strokeWidth={rv.width}
                  strokeLinecap="round"
                  opacity="0.88"
                />
              </g>
            ))}
            <path
              d={carto.seaOfRhunPathD}
              fill="url(#wotr-inland-water)"
              stroke="#dfcfab"
              strokeWidth="2.2"
            />
            <text
              x={projectWotrPoint(86.6, 37.3).x}
              y={projectWotrPoint(86.6, 37.3).y}
              textAnchor="middle"
              className="wotr-inland-sea-label"
            >
              Sea of Rhûn
            </text>
            <path
              d={carto.seaOfNurnenPathD}
              fill="#243a44"
              stroke="#6b5248"
              strokeWidth="1.8"
            />
          </g>

          {/* 3E. MORDOR TRACK (Steps 1..5 -> Crack of Doom) */}
          <g className="wotr-mordor-track" pointerEvents="none">
            <polyline
              points={carto.mordorTrack.map((m) => `${m.x},${m.y}`).join(' ')}
              fill="none"
              stroke="#f97316"
              strokeWidth="2.2"
              strokeDasharray="4 4"
              opacity="0.72"
            />
            {carto.mordorTrack.map((m) => {
              const isCurrent = state.fellowship.mordorStep === m.step;
              const isCrack = m.step === 5;
              return (
                <g key={m.step} transform={`translate(${m.x}, ${m.y})`}>
                  <circle
                    r={isCrack ? 9.5 : 7.2}
                    fill={isCrack ? '#991b1b' : isCurrent ? '#ea580c' : '#261414'}
                    stroke={isCrack ? '#fde047' : '#fb923c'}
                    strokeWidth={isCurrent ? 2.2 : 1.4}
                  />
                  <text
                    y="3.3"
                    textAnchor="middle"
                    fill="#fef08a"
                    fontSize="8.5"
                    fontWeight="900"
                    fontFamily="Georgia, serif"
                  >
                    {isCrack ? '🔥' : m.step}
                  </text>
                </g>
              );
            })}
          </g>
        </g>

        {/* Crisp Double-Inked Western Ocean Shoreline (Spirit Island style!) */}
        <path
          d={carto.westernCoastPathD}
          fill="none"
          stroke="#f0deb7"
          strokeWidth="3.6"
          strokeLinecap="round"
          pointerEvents="none"
        />
        <path
          d={carto.westernCoastPathD}
          fill="none"
          stroke="#59462d"
          strokeWidth="1.4"
          strokeLinecap="round"
          pointerEvents="none"
        />
      </g>

      {/* 4. SELECTED REGION TACTICAL NEIGHBOR LINKS (Shows legal movement passes cleanly!) */}
      {selectedRegion && (
        <g className="wotr-neighbor-links" pointerEvents="none">
          {selectedRegion.def.neighbors.map((nid) => {
            const nb = carto.regionById[nid];
            if (!nb) return null;
            const isAtk = attackTargets.has(nid);
            const isMove = moveTargets.has(nid);
            return (
              <line
                key={`${selectedRegion.id}_${nid}`}
                x1={selectedRegion.center.x}
                y1={selectedRegion.center.y}
                x2={nb.center.x}
                y2={nb.center.y}
                stroke={isAtk ? '#fb7185' : isMove ? '#4ade80' : '#fde047'}
                strokeWidth={isAtk || isMove ? 2.8 : 1.6}
                strokeDasharray="5 5"
                opacity={isAtk || isMove ? 0.9 : 0.45}
              />
            );
          })}
          <path
            d={selectedRegion.pathD}
            fill="none"
            stroke="#fde047"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* 5. RAZOR-SHARP VECTOR SETTLEMENT EMBLEMS & ALL 105 REGION LABELS */}
      <g className="wotr-labels-layer" pointerEvents="none">
        {carto.regions.map((r) => {
          const isMajor = r.def.settlement === 'stronghold' || r.def.settlement === 'city';
          const isDarkBiome = r.biome === 'mordor';
          const hasArmy = getArmyUnitCount(state.regions[r.id].army) > 0;
          const lines = splitLabelLines(r.def.name);
          const dxNudge =
            r.id === 'goblins_gate' ? -13 : r.id === 'old_ford' ? 13 : 0;
          const lx = r.labelPos.x + dxNudge;
          const ly = r.labelPos.y + (hasArmy ? 17 : 13);

          return (
            <g key={`lbl_${r.id}`}>
              {/* Crisp Settlement Emblem right at region center */}
              {r.def.settlement === 'stronghold' && (
                <g transform={`translate(${r.center.x}, ${r.center.y})`}>
                  <path
                    d="M -7 4 L -7 -4 L -4.5 -4 L -4.5 -1.5 L -2 -1.5 L -2 -5.5 L 2 -5.5 L 2 -1.5 L 4.5 -1.5 L 4.5 -4 L 7 -4 L 7 4 Z"
                    fill={r.def.nativeSide === 'shadow' ? '#3b1515' : '#1e3a5f'}
                    stroke="#f5d68a"
                    strokeWidth="1.2"
                    strokeLinejoin="round"
                  />
                </g>
              )}
              {r.def.settlement === 'city' && (
                <g transform={`translate(${r.center.x}, ${r.center.y})`}>
                  <path
                    d="M -5 4 L -5 -3 L -1.5 -3 L 0 -6 L 1.5 -3 L 5 -3 L 5 4 Z"
                    fill={r.def.nativeSide === 'shadow' ? '#4a1c1c' : '#254b72'}
                    stroke="#e2d4ae"
                    strokeWidth="1.1"
                  />
                </g>
              )}
              {r.def.settlement === 'fortification' && (
                <g transform={`translate(${r.center.x}, ${r.center.y})`}>
                  <rect
                    x="-5.5"
                    y="-3.5"
                    width="11"
                    height="7"
                    rx="1.5"
                    fill="#475569"
                    stroke="#f5d68a"
                    strokeWidth="1.1"
                  />
                </g>
              )}
              {r.def.settlement === 'town' && (
                <circle
                  cx={r.center.x}
                  cy={r.center.y}
                  r="3.2"
                  fill={r.def.nation ? NATION_BORDER_COLOR[r.def.nation] : '#475569'}
                  stroke="#f8efd6"
                  strokeWidth="1.1"
                />
              )}

              {/* Crisp Vector Region Name */}
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                className={`wotr-region-label ${isMajor ? 'is-major' : ''} ${
                  isDarkBiome ? 'is-dark-land' : ''
                }`}
              >
                {lines.map((line, idx) => (
                  <tspan key={idx} x={lx} dy={idx === 0 ? 0 : isMajor ? 10.5 : 9.2}>
                    {line}
                  </tspan>
                ))}
              </text>

              {/* Subtle VP badge positioned cleanly clear of army pills */}
              {r.def.vp > 0 && (
                <g
                  transform={`translate(${r.center.x + (hasArmy ? 24 : 11.5)}, ${
                    r.center.y - (hasArmy ? 14 : 6.5)
                  })`}
                >
                  <circle r="5.5" fill="#18120c" stroke="#f5d68a" strokeWidth="1" />
                  <text
                    y="2.7"
                    textAnchor="middle"
                    fill="#fde68a"
                    fontSize="7.2"
                    fontWeight="900"
                    fontFamily="system-ui, sans-serif"
                  >
                    {r.def.vp}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </g>

      {/* 6. INTERACTIVE ARMY, CHARACTER & CAPTURE TOKENS */}
      <g className="wotr-tokens-layer">
        {carto.regions.map((r) => {
          const reg = state.regions[r.id];
          const armyCount = getArmyUnitCount(reg.army);
          const siegeCount = getArmyUnitCount(reg.besiegedArmy);
          const hasFreeChars =
            reg.freeCompanions.length > 0 || reg.loneNazgul > 0 || reg.loneMinions.length > 0;
          const capturedFlag =
            r.def.vp > 0 && r.def.nativeSide && reg.control && reg.control !== r.def.nativeSide;

          if (armyCount === 0 && siegeCount === 0 && !hasFreeChars && !capturedFlag) {
            return null;
          }

          const isFp = reg.army?.side === 'fp';
          const hasLeader = Boolean(reg.army && armyHasAnyLeader(reg.army));
          const spriteHref = reg.army
            ? isFp
              ? reg.army.units.some((u) => u.elite > 0)
                ? WOTR_CUTOUT_ASSETS.units.fpElite
                : WOTR_CUTOUT_ASSETS.units.fpRegular
              : reg.army.units.some((u) => u.elite > 0)
              ? WOTR_CUTOUT_ASSETS.units.shadowElite
              : WOTR_CUTOUT_ASSETS.units.shadowRegular
            : null;

          // Position army pill slightly above region center so region label below stays 100% legible!
          const pillW =
            26 +
            (armyCount >= 10 ? 7 : 0) +
            (hasLeader ? 9 : 0) +
            (siegeCount > 0 ? 18 : 0) +
            (capturedFlag ? 11 : 0);

          return (
            <g
              key={`tok_${r.id}`}
              className="wotr-svg-token"
              transform={`translate(${r.center.x}, ${r.center.y - 5}) scale(${tokenScale})`}
              filter="url(#wotr-token-shadow)"
              onClick={() => onRegionClick(r.id)}
              style={{ cursor: 'pointer' }}
            >
              {armyCount > 0 && reg.army && spriteHref ? (
                <>
                  <rect
                    x={-pillW / 2}
                    y={-11}
                    width={pillW}
                    height={21}
                    rx="10.5"
                    fill={isFp ? '#132a57' : '#581214'}
                    stroke={isFp ? '#93c5fd' : '#fca5a5'}
                    strokeWidth="1.8"
                  />
                  <image
                    href={spriteHref}
                    x={-pillW / 2 + 3.5}
                    y={-8.5}
                    width="15"
                    height="15"
                    preserveAspectRatio="xMidYMid meet"
                  />
                  <text
                    x={-pillW / 2 + 21}
                    y="3.5"
                    fill="#ffffff"
                    fontSize="11.5"
                    fontWeight="900"
                    fontFamily="system-ui, sans-serif"
                  >
                    {armyCount}
                    {hasLeader ? '★' : ''}
                    {siegeCount > 0 ? ` 🏰${siegeCount}` : ''}
                    {capturedFlag ? (reg.control === 'shadow' ? '🏴' : '🏳') : ''}
                  </text>
                </>
              ) : (
                <>
                  <rect
                    x="-17"
                    y="-10"
                    width="34"
                    height="19"
                    rx="9.5"
                    fill="rgba(15, 23, 42, 0.9)"
                    stroke="#f5d68a"
                    strokeWidth="1.4"
                  />
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fill="#fde68a"
                    fontSize="10.5"
                    fontWeight="900"
                    fontFamily="system-ui, sans-serif"
                  >
                    {siegeCount > 0
                      ? `🏰${siegeCount}`
                      : reg.freeCompanions.length > 0
                      ? `🧙${reg.freeCompanions.length}`
                      : reg.loneNazgul + reg.loneMinions.length > 0
                      ? `👁${reg.loneNazgul + reg.loneMinions.length}`
                      : reg.control === 'shadow'
                      ? '🏴'
                      : '🏳'}
                  </text>
                </>
              )}
            </g>
          );
        })}

        {/* 7. FELLOWSHIP RING-BEARERS TOKEN (offset cleanly above any garrison badge) */}
        <g
          className={`wotr-svg-fellowship ${tracksWaveClass}`}
          transform={`translate(${projectedFellowship.x}, ${
            projectedFellowship.y -
            (state.fellowship.mordorStep === null &&
            getArmyUnitCount(state.regions[state.fellowship.regionId]?.army) > 0
              ? 24
              : 16)
          }) scale(${tokenScale})`}
          filter="url(#wotr-token-shadow)"
          pointerEvents="none"
        >
          <rect
            x="-32"
            y="-12"
            width="64"
            height="22"
            rx="11"
            fill={state.fellowship.revealed ? '#991b1b' : '#b45309'}
            stroke={state.fellowship.revealed ? '#fde047' : '#fef3c7'}
            strokeWidth="2"
          />
          <image
            href={WOTR_CUTOUT_ASSETS.tokens.fellowship}
            x="-28"
            y="-9"
            width="16"
            height="16"
            preserveAspectRatio="xMidYMid slice"
          />
          <text
            x="-8"
            y="3"
            fill="#fffbeb"
            fontSize="10.5"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
          >
            {fellowshipPos.label.replace(/^💍\s*/, '')}
          </text>
        </g>
      </g>
    </svg>
  );
};
