import React, { useMemo, useState } from 'react';
import { NATION_META } from './mapData';
import type { WotrState } from './types';
import { WOTR_CUTOUT_ASSETS } from './wotrCutoutAssets';
import { armyHasAnyLeader, getArmyUnitCount } from './wotrEngine';
import {
  WOTR_MAP_HEIGHT,
  WOTR_MAP_WIDTH,
  WOTR_PAINTED_BOARD_RECT,
  getWotrCartography,
  projectWotrPoint,
} from './wotrCartography';

export interface WotrMiddleEarthBoardProps {
  state: WotrState;
  selectedRegionId: string | null;
  moveTargets: Set<string>;
  attackTargets: Set<string>;
  fellowshipPos: { x: number; y: number; label: string };
  mapZoom: number;
  showCrispLabels?: boolean;
  boardWaveClass?: string;
  tracksWaveClass?: string;
  /** Phone map: bigger labels and tokens, target beacons, no hover state, no costly filters. */
  phone?: boolean;
  /** Phone: the region(s) chosen but not yet confirmed. */
  pickedRegionIds?: string[];
  onRegionClick: (regionId: string) => void;
}

export const WotrMiddleEarthBoard: React.FC<WotrMiddleEarthBoardProps> = ({
  state,
  selectedRegionId,
  moveTargets,
  attackTargets,
  fellowshipPos,
  mapZoom,
  showCrispLabels = true,
  tracksWaveClass = '',
  phone = false,
  pickedRegionIds,
  onRegionClick,
}) => {
  const carto = useMemo(() => getWotrCartography(), []);
  const [hoveredRegionId, setHoveredRegionId] = useState<string | null>(null);

  const projectedFellowship = useMemo(
    () => projectWotrPoint(fellowshipPos.x, fellowshipPos.y),
    [fellowshipPos.x, fellowshipPos.y]
  );

  // Gentle counter-scaling so army badges stay crisp when zoomed 2x–3x
  const tokenScale = phone
    ? 1.22
    : Number((1 / Math.pow(Math.max(1, mapZoom), 0.48)).toFixed(3));
  const tokenShadow = phone ? undefined : 'url(#wotr-token-shadow)';
  const hasTargets = moveTargets.size + attackTargets.size > 0;
  const selectedRegion = selectedRegionId ? carto.regionById[selectedRegionId] : null;
  // While a phone player is choosing a place, the name tag would cover neighbouring armies.
  const activeTagRegion = phone && hasTargets ? null :
    (hoveredRegionId ? carto.regionById[hoveredRegionId] : null) ?? selectedRegion;

  return (
    <svg
      className="wotr-svg-board"
      viewBox={`0 0 ${WOTR_MAP_WIDTH} ${WOTR_MAP_HEIGHT}`}
      role="img"
      aria-label="War of the Ring Middle-earth Interactive Map"
    >
      <defs>
        {/* Spirit-Island-style soft teal reef glow hugging the real painted coastline alpha */}
        <filter id="wotr-coast-reef-glow" x="-6%" y="-6%" width="112%" height="112%">
          <feMorphology in="SourceAlpha" operator="dilate" radius="3.5" result="dilated" />
          <feGaussianBlur in="dilated" stdDeviation="12" result="blurred" />
          <feFlood floodColor="#3ca4be" floodOpacity="0.46" result="reefColor" />
          <feComposite in="reefColor" in2="blurred" operator="in" result="reefGlow" />
          <feMerge>
            <feMergeNode in="reefGlow" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        {/* Crisp drop shadow for army & fellowship tokens */}
        <filter id="wotr-token-shadow" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="2" stdDeviation="2.4" floodColor="#000000" floodOpacity="0.82" />
        </filter>

        {/* Subtle sea bathymetry radial glow */}
        <radialGradient id="wotr-sea-glow" cx="24%" cy="56%" r="48%">
          <stop offset="0%" stopColor="#266478" stopOpacity="0.26" />
          <stop offset="58%" stopColor="#123444" stopOpacity="0.11" />
          <stop offset="100%" stopColor="#08121c" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* 1. SUBTLE BELEGAER SEA BATHYMETRY & NAUTICAL COMPASS ROSE */}
      <rect x="0" y="0" width={WOTR_MAP_WIDTH} height={WOTR_MAP_HEIGHT} fill="url(#wotr-sea-glow)" />

      <g className="wotr-sea-ornaments" opacity="0.4" pointerEvents="none">
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const cx = 205;
          const cy = 770;
          return (
            <line
              key={deg}
              x1={cx}
              y1={cy}
              x2={cx + Math.cos(rad) * 480}
              y2={cy + Math.sin(rad) * 480}
              stroke="#d4af5f"
              strokeWidth={deg % 90 === 0 ? 0.75 : 0.4}
              strokeDasharray={deg % 90 === 0 ? undefined : '4 6'}
              opacity={deg % 90 === 0 ? 0.45 : 0.25}
            />
          );
        })}

        <g transform="translate(205, 770)">
          <circle r="36" fill="rgba(10, 20, 30, 0.46)" stroke="#d4af5f" strokeWidth="1.2" />
          <circle r="29" fill="none" stroke="#d4af5f" strokeWidth="0.6" strokeDasharray="3 3" />
          <polygon points="0,-44 6.5,-6.5 0,0" fill="#f5d68a" />
          <polygon points="0,-44 -6.5,-6.5 0,0" fill="#9c7a38" />
          <polygon points="0,44 -6.5,6.5 0,0" fill="#f5d68a" />
          <polygon points="0,44 6.5,6.5 0,0" fill="#9c7a38" />
          <polygon points="44,0 6.5,6.5 0,0" fill="#f5d68a" />
          <polygon points="44,0 6.5,-6.5 0,0" fill="#9c7a38" />
          <polygon points="-44,0 -6.5,-6.5 0,0" fill="#f5d68a" />
          <polygon points="-44,0 -6.5,6.5 0,0" fill="#9c7a38" />
          {[45, 135, 225, 315].map((a) => (
            <polygon
              key={a}
              points="0,-26 3.8,-3.8 0,0 -3.8,-3.8"
              fill="#d4af5f"
              opacity="0.72"
              transform={`rotate(${a})`}
            />
          ))}
          <circle r="4.2" fill="#1b1610" stroke="#f5d68a" strokeWidth="1.2" />
          <text y="-49" textAnchor="middle" className="wotr-compass-dir">N</text>
          <text y="58" textAnchor="middle" className="wotr-compass-dir">S</text>
          <text x="52" y="4" textAnchor="middle" className="wotr-compass-dir">E</text>
          <text x="-52" y="4" textAnchor="middle" className="wotr-compass-dir">W</text>
        </g>

        <text x="132" y="556" className="wotr-sea-title" transform="rotate(-14 132 556)">
          BELEGAER
        </text>
        <text x="128" y="576" className="wotr-sea-sub" transform="rotate(-14 128 576)">
          The Sundering Seas
        </text>
      </g>

      {/* 2. HIGH-RESOLUTION HAND-PAINTED MIDDLE-EARTH LANDMASS (Ocean Cutout + Feathered Frontiers + Reef Glow) */}
      <image
        href={WOTR_CUTOUT_ASSETS.paintedBoard}
        x={WOTR_PAINTED_BOARD_RECT.x}
        y={WOTR_PAINTED_BOARD_RECT.y}
        width={WOTR_PAINTED_BOARD_RECT.width}
        height={WOTR_PAINTED_BOARD_RECT.height}
        preserveAspectRatio="none"
        filter={phone ? undefined : 'url(#wotr-coast-reef-glow)'}
        pointerEvents="none"
      />

      {/* 3. TRANSPARENT INTERACTIVE TERRITORY HITBOXES & TACTICAL TARGET HIGHLIGHTS (All 105 Regions) */}
      <g className="wotr-territories-layer">
        {carto.regions.map((r) => {
          const isSel = selectedRegionId === r.id;
          const isMove = moveTargets.has(r.id);
          const isAtk = attackTargets.has(r.id);
          const reg = state.regions[r.id];
          const armyCount = getArmyUnitCount(reg.army);
          const siegeCount = getArmyUnitCount(reg.besiegedArmy);

          return (
            <g
              key={r.id}
              data-region={r.id}
              aria-label={r.def.name}
              className={`wotr-territory ${isSel ? 'is-selected' : ''} ${
                isMove ? 'is-target-move' : ''
              } ${isAtk ? 'is-target-attack' : ''}`}
              onMouseEnter={phone ? undefined : () => setHoveredRegionId(r.id)}
              onMouseLeave={
                phone ? undefined : () => setHoveredRegionId((curr) => (curr === r.id ? null : curr))
              }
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
              {/* Transparent full-territory click surface */}
              <path d={r.pathD} fill="transparent" stroke="none" />
              {/* State-driven translucent highlight wash (hover / move target / attack target) */}
              <path d={r.pathD} className="wotr-territory-overlay" />
            </g>
          );
        })}
      </g>

      {/* 4. SELECTED REGION TACTICAL NEIGHBOR LINKS (Clarifies open mountain passes vs impassable walls) */}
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
                strokeWidth={isAtk || isMove ? 2.8 : 1.7}
                strokeDasharray="5 5"
                opacity={isAtk || isMove ? 0.92 : 0.55}
              />
            );
          })}
          <path
            d={selectedRegion.pathD}
            fill="none"
            stroke="#fde047"
            strokeWidth="2.8"
            strokeLinejoin="round"
            opacity="0.95"
          />
        </g>
      )}

      {/* 4B. PURE RAZOR-SHARP TOLKIEN VECTOR TYPOGRAPHY (Direct on 100% text-free 4K painted art!) */}
      {showCrispLabels && (
        <g className="wotr-crisp-labels-layer" pointerEvents="none">
          {carto.regions.map((r) => {
            if (activeTagRegion && activeTagRegion.id === r.id) return null;
            const isStronghold = r.def.settlement === 'stronghold';
            const isCity = r.def.settlement === 'city';
            const isMajor = isStronghold || isCity;
            const isFortOrTown = r.def.settlement === 'fortification' || r.def.settlement === 'town';
            const isDarkBiome =
              r.biome === 'mordor' ||
              r.biome === 'forest' ||
              r.biome === 'mountains' ||
              r.id === 'dead_marshes' ||
              r.id === 'erech';
            const isTarget = moveTargets.has(r.id) || attackTargets.has(r.id);

            // While choosing a place on a phone, only the legal places keep their names.
            if (phone && hasTargets && !isTarget && r.id !== selectedRegionId) return null;

            const fontSize = phone
              ? isMajor
                ? 12.6
                : 11.6
              : isStronghold
                ? 10.6
                : isCity
                  ? 9.8
                  : isFortOrTown
                    ? 8.6
                    : 8.1;
            const yOff = isStronghold ? 24 : isCity ? 20 : isFortOrTown ? 15 : 2;
            const reg = state.regions[r.id];
            const armyOrHero =
              phone &&
              !isMajor &&
              (getArmyUnitCount(reg.army) > 0 || reg.freeCompanions.length + reg.loneNazgul > 0);
            const lx = r.labelPos.x;
            const ly = r.labelPos.y + yOff;

            // Multi-line wrap for long 2-3 word rural names so they sit neatly inside their borders
            const words = r.def.name.split(' ');
            let lines: string[] = [r.def.name];
            if (!isMajor && r.def.name.length > 13 && words.length >= 2) {
              const mid = Math.ceil(words.length / 2);
              lines = [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
            }

            const fill = isTarget
              ? attackTargets.has(r.id)
                ? '#ffe4e6'
                : '#dcfce7'
              : isMajor || isDarkBiome
              ? '#fef3c7'
              : '#1c140a';
            const stroke = isTarget
              ? 'rgba(10, 14, 18, 0.96)'
              : isMajor || isDarkBiome
              ? 'rgba(14, 10, 6, 0.95)'
              : 'rgba(248, 238, 210, 0.94)';
            const strokeW = isMajor ? 3.2 : 2.8;

            return (
              <g
                key={`clbl_${r.id}`}
                transform={`translate(${lx}, ${ly + (phone ? (armyOrHero || (isTarget && !isMajor) ? 25 : 4) : 0)}) scale(${phone ? 1 : tokenScale})`}
              >
                <text
                  textAnchor="middle"
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={strokeW}
                  strokeLinejoin="round"
                  paintOrder="stroke fill"
                  fontSize={fontSize}
                  fontWeight={isMajor ? 800 : 700}
                  fontStyle={isMajor ? 'normal' : 'italic'}
                  fontFamily="Georgia, 'Palatino Linotype', 'Book Antiqua', serif"
                  letterSpacing={isMajor ? '0.03em' : '0.01em'}
                >
                  {lines.map((line, idx) => (
                    <tspan key={idx} x="0" dy={idx === 0 ? 0 : fontSize * 1.12}>
                      {line}
                    </tspan>
                  ))}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* PHONE: beacons under the pieces, so every legal place is easy to spot and aim at */}
      {phone && (
        <g pointerEvents="none">
          {carto.regions.map((r) => {
            const isPicked = pickedRegionIds?.includes(r.id);
            const isAtk = attackTargets.has(r.id);
            if (!isAtk && !moveTargets.has(r.id)) return null;
            return (
              <g key={`bcn_${r.id}`} className="wotr-ph-beacon" data-beacon={r.id}>
                {isPicked && <path d={r.pathD} className="wotr-ph-picked" />}
                <circle
                  cx={r.center.x}
                  cy={r.center.y}
                  r={isPicked ? 25 : 20}
                  className={`${isAtk ? 'is-attack' : ''}${isPicked ? ' is-picked' : ''}`}
                />
              </g>
            );
          })}
        </g>
      )}

      {/* 5. ACTIVE MORDOR TRACK RING INDICATOR (when Fellowship enters Mordor) */}
      {state.fellowship.mordorStep !== null && state.fellowship.mordorStep >= 1 && (
        <g pointerEvents="none">
          {carto.mordorTrack.map((m) => {
            if (m.step !== state.fellowship.mordorStep) return null;
            return (
              <circle
                key={m.step}
                cx={m.x}
                cy={m.y}
                r="14"
                fill="rgba(234, 88, 12, 0.25)"
                stroke="#fde047"
                strokeWidth="2.5"
              />
            );
          })}
        </g>
      )}

      {/* 6. SCULPTED ARMY, CHARACTER, CAPTURE & FELLOWSHIP TOKENS */}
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

          const pillW =
            26 +
            (armyCount >= 10 ? 7 : 0) +
            (hasLeader ? 9 : 0) +
            (siegeCount > 0 ? 18 : 0) +
            (capturedFlag ? 11 : 0) +
            (phone ? 9 : 0);

          return (
            <g
              key={`tok_${r.id}`}
              className="wotr-svg-token"
              transform={`translate(${r.center.x}, ${r.center.y - 2}) scale(${tokenScale})`}
              filter={tokenShadow}
              pointerEvents="none"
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
                    fontSize={phone ? 11 : 10.5}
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

        {/* FELLOWSHIP RING-BEARERS TOKEN (cleanly elevated above any garrison badge) */}
        <g
          className={`wotr-svg-fellowship ${tracksWaveClass}`}
          transform={`translate(${projectedFellowship.x}, ${
            projectedFellowship.y -
            (state.fellowship.mordorStep === null &&
            getArmyUnitCount(state.regions[state.fellowship.regionId]?.army) > 0
              ? 24
              : 14)
          }) scale(${tokenScale})`}
          filter={tokenShadow}
          pointerEvents="none"
        >
          <rect
            x="-32"
            y="-12"
            width={phone && state.fellowship.revealed ? 92 : 64}
            height="22"
            rx="11"
            fill={state.fellowship.revealed ? '#991b1b' : '#b45309'}
            stroke={state.fellowship.revealed ? '#fde047' : '#fef3c7'}
            strokeWidth="2"
          />
          {phone ? (
            <svg x="-28" y="-9" width="16" height="16" viewBox="6 133 114 114">
              <image href={WOTR_CUTOUT_ASSETS.tokens.fellowship} width="256" height="256" />
            </svg>
          ) : (
            <image
              href={WOTR_CUTOUT_ASSETS.tokens.fellowship}
              x="-28"
              y="-9"
              width="16"
              height="16"
              preserveAspectRatio="xMidYMid slice"
            />
          )}
          <text
            x="-8"
            y="3"
            fill="#fffbeb"
            fontSize={phone ? 11 : 10.5}
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
          >
            {fellowshipPos.label.replace(/^💍\s*/, '')}
          </text>
        </g>

        {/* 7. RAZOR-SHARP VECTOR NAMEPLATE ON HOVERED / SELECTED REGION */}
        {activeTagRegion && (() => {
          const text = `${activeTagRegion.def.name}${
            activeTagRegion.def.vp > 0 ? ` (${activeTagRegion.def.vp} VP)` : ''
          }`;
          const pillW = Math.max(76, text.length * 6.5 + 16);
          return (
            <g
              transform={`translate(${activeTagRegion.center.x}, ${
                activeTagRegion.center.y +
                (phone ? 6 : 0) +
                (activeTagRegion.def.settlement === 'stronghold'
                  ? 28
                  : activeTagRegion.def.settlement === 'city'
                  ? 23
                  : 18)
              }) scale(${tokenScale})`}
              filter={tokenShadow}
              pointerEvents="none"
            >
              <rect
                x={-pillW / 2}
                y="-9.5"
                width={pillW}
                height="18"
                rx="9"
                fill="rgba(12, 16, 25, 0.92)"
                stroke="#f5d68a"
                strokeWidth="1.25"
              />
              <text
                y="3"
                textAnchor="middle"
                fill="#fef3c7"
                fontSize={phone ? 11 : 10}
                fontWeight="800"
                fontFamily="Georgia, 'Palatino Linotype', serif"
              >
                {text}
              </text>
            </g>
          );
        })()}
      </g>
    </svg>
  );
};
