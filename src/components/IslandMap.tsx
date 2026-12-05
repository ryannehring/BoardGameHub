import React, { useMemo, useState } from 'react';
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  getIslandLayout,
  getTransformedLandGeometry,
} from '../engine/boards';
import {
  getEffectiveDefend,
  isSacredSite,
  landMatchesInvaderCard,
} from '../engine/coreOps';
import { GameState, LandState } from '../engine/types';
import { TERRAIN_META } from './ElementIcon';

interface IslandMapProps {
  state: GameState;
  suppressTargetHighlight?: boolean;
  onLandClick: (landId: string) => void;
}

export const IslandMap: React.FC<IslandMapProps> = ({
  state,
  suppressTargetHighlight,
  onLandClick,
}) => {
  const [hoveredLandId, setHoveredLandId] = useState<string | null>(null);

  const layout = useMemo(() => getIslandLayout(state.boards), [state.boards]);

  // Compute valid interactive target lands if pending requires clicking a land
  const { validLandSet, highlightColor, sourceHighlightLandId } = useMemo(() => {
    const p = suppressTargetHighlight ? null : state.pending;
    if (!p) {
      return {
        validLandSet: new Set<string>(),
        highlightColor: '#facc15',
        sourceHighlightLandId: null as string | null,
      };
    }
    if (p.type === 'place_presence') {
      return {
        validLandSet: new Set(p.validLandIds),
        highlightColor: '#38bdf8',
        sourceHighlightLandId: null,
      };
    }
    if (p.type === 'target_power' && p.targetDef.targetType === 'land') {
      return {
        validLandSet: new Set(p.validLandIds),
        highlightColor: '#facc15',
        sourceHighlightLandId: null,
      };
    }
    if (p.type === 'blight_cascade') {
      return {
        validLandSet: new Set(p.validLandIds),
        highlightColor: '#f43f5e',
        sourceHighlightLandId: p.sourceLandId,
      };
    }
    if (p.type === 'destroy_presence') {
      return {
        validLandSet: new Set(p.validLandIds),
        highlightColor: '#f43f5e',
        sourceHighlightLandId: null,
      };
    }
    if (p.type === 'choose_fear_land') {
      return {
        validLandSet: new Set(p.validLandIds),
        highlightColor: '#c084fc',
        sourceHighlightLandId: null,
      };
    }
    if (p.type === 'push_tokens') {
      const src = state.lands[p.sourceLandId];
      return {
        validLandSet: new Set(src ? src.adjacentLandIds : []),
        highlightColor: '#38bdf8',
        sourceHighlightLandId: p.sourceLandId,
      };
    }
    if (p.type === 'gather_tokens') {
      const tgt = state.lands[p.targetLandId];
      return {
        validLandSet: new Set(tgt ? tgt.adjacentLandIds : []),
        highlightColor: '#34d399',
        sourceHighlightLandId: p.targetLandId,
      };
    }
    return {
      validLandSet: new Set<string>(),
      highlightColor: '#facc15',
      sourceHighlightLandId: null,
    };
  }, [state.pending, state.lands, suppressTargetHighlight]);

  // Precompute centers for adjacency bridge drawing
  const landCenters = useMemo(() => {
    const map: Record<string, [number, number]> = {};
    for (const placement of layout.placements) {
      for (let num = 1; num <= 8; num++) {
        const geom = getTransformedLandGeometry(num, placement);
        map[`${placement.boardId}-${num}`] = geom.center;
      }
    }
    return map;
  }, [layout]);

  const activeInspectId = hoveredLandId ?? state.selectedLandId;

  const renderTerrainWatermark = (
    terrain: LandState['terrain'],
    cx: number,
    cy: number
  ) => {
    switch (terrain) {
      case 'mountain':
        return (
          <path
            d={`M${cx - 22},${cy + 14} L${cx - 6},${cy - 14} L${cx + 4},${cy + 2} L${cx + 12},${cy - 9} L${cx + 24},${cy + 14} Z`}
            fill="rgba(255,255,255,0.08)"
          />
        );
      case 'jungle':
        return (
          <g fill="rgba(255,255,255,0.08)">
            <circle cx={cx - 10} cy={cy - 4} r={11} />
            <circle cx={cx + 8} cy={cy - 6} r={13} />
            <circle cx={cx} cy={cy + 6} r={10} />
          </g>
        );
      case 'sands':
        return (
          <path
            d={`M${cx - 26},${cy + 8} Q${cx - 10},${cy - 8} ${cx + 4},${cy + 4} T${cx + 26},${cy + 6} L${cx + 26},${cy + 16} L${cx - 26},${cy + 16} Z`}
            fill="rgba(255,255,255,0.09)"
          />
        );
      case 'wetlands':
        return (
          <g stroke="rgba(255,255,255,0.12)" strokeWidth="2" fill="none">
            <path d={`M${cx - 20},${cy - 2} Q${cx - 10},${cy - 8} ${cx},${cy - 2} T${cx + 20},${cy - 2}`} />
            <path d={`M${cx - 16},${cy + 8} Q${cx - 6},${cy + 2} ${cx + 4},${cy + 8} T${cx + 18},${cy + 8}`} />
          </g>
        );
    }
  };

  const renderLandTokens = (land: LandState, cx: number, cy: number) => {
    const cities = land.invaders.filter((u) => u.type === 'city');
    const towns = land.invaders.filter((u) => u.type === 'town');
    const explorers = land.invaders.filter((u) => u.type === 'explorer');
    const totalWounded = land.invaders.filter((u) => u.damage > 0).length;
    const defend = getEffectiveDefend(state, land);

    const presenceEntries = state.players
      .map((p) => ({
        player: p,
        count: land.presence[p.id] ?? 0,
        sacred: isSacredSite(p, land),
      }))
      .filter((e) => e.count > 0);

    return (
      <g pointerEvents="none">
        {/* Invaders row (slightly above center) */}
        {(cities.length > 0 || towns.length > 0 || explorers.length > 0) && (
          <g transform={`translate(${cx}, ${cy - 10})`}>
            {/* Pill background for invaders */}
            <rect
              x={-36}
              y={-12}
              width={72}
              height={22}
              rx={7}
              fill="rgba(9, 15, 24, 0.78)"
              stroke={totalWounded > 0 ? '#f87171' : 'rgba(255,255,255,0.28)'}
              strokeWidth={1}
            />
            <g transform="translate(-28, 0)">
              {/* City */}
              {cities.length > 0 && (
                <g transform="translate(0, 0)">
                  <path
                    d="M0,6 L0,-5 L4,-5 L4,-8 L9,-8 L9,6 Z"
                    fill="#f8fafc"
                  />
                  <text
                    x={11}
                    y={4}
                    fill="#fde68a"
                    fontSize="10.5"
                    fontWeight="800"
                  >
                    {cities.length}
                  </text>
                </g>
              )}
              {/* Town */}
              {towns.length > 0 && (
                <g transform={`translate(${cities.length > 0 ? 20 : 2}, 0)`}>
                  <path
                    d="M0,6 L0,-1 L4.5,-6 L9,-1 L9,6 Z"
                    fill="#e2e8f0"
                  />
                  <text
                    x={10.5}
                    y={4}
                    fill="#f8fafc"
                    fontSize="10.5"
                    fontWeight="800"
                  >
                    {towns.length}
                  </text>
                </g>
              )}
              {/* Explorer */}
              {explorers.length > 0 && (
                <g
                  transform={`translate(${
                    (cities.length > 0 ? 20 : 0) + (towns.length > 0 ? 20 : 2)
                  }, 0)`}
                >
                  <circle cx={4} cy={-4} r={2.6} fill="#cbd5e1" />
                  <path d="M1,6 L4,-1 L7,6 Z" fill="#cbd5e1" />
                  <text
                    x={9}
                    y={4}
                    fill="#cbd5e1"
                    fontSize="10.5"
                    fontWeight="800"
                  >
                    {explorers.length}
                  </text>
                </g>
              )}
            </g>
          </g>
        )}

        {/* Dahan (bottom-left of center) */}
        {land.dahan > 0 && (
          <g transform={`translate(${cx - 24}, ${cy + 17})`}>
            <circle
              r={11}
              fill="rgba(78, 45, 16, 0.9)"
              stroke={land.dahanInvulnerable ? '#c084fc' : '#e5b271'}
              strokeWidth={1.5}
            />
            <path
              d="M-6,4 Q-6,-5 0,-6 Q6,-5 6,4 Z"
              fill="#e5b271"
              opacity={0.9}
            />
            <text
              x={0}
              y={4.5}
              textAnchor="middle"
              fill="#1c1106"
              fontSize="10"
              fontWeight="900"
            >
              {land.dahan}
            </text>
          </g>
        )}

        {/* Blight (top-right of center) */}
        {land.blight > 0 && (
          <g transform={`translate(${cx + 28}, ${cy - 22})`}>
            <polygon
              points="0,-10 9,-3 6,8 -6,8 -9,-3"
              fill="#4c0519"
              stroke="#fb7185"
              strokeWidth={1.5}
            />
            <text
              x={0}
              y={3.5}
              textAnchor="middle"
              fill="#fecdd3"
              fontSize="10"
              fontWeight="900"
            >
              {land.blight}
            </text>
          </g>
        )}

        {/* Presence Discs (bottom-right of center) */}
        {presenceEntries.length > 0 && (
          <g transform={`translate(${cx + 12}, ${cy + 17})`}>
            {presenceEntries.map((entry, idx) => {
              const ox = idx * 17;
              return (
                <g key={entry.player.id} transform={`translate(${ox}, 0)`}>
                  {entry.sacred && (
                    <circle
                      r={11.5}
                      fill="none"
                      stroke="#fde047"
                      strokeWidth={1.7}
                      strokeDasharray="3 1.5"
                    />
                  )}
                  <circle
                    r={8.5}
                    fill={entry.player.color}
                    stroke="#ffffff"
                    strokeWidth={1.4}
                  />
                  <text
                    x={0}
                    y={3.5}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="10"
                    fontWeight="800"
                  >
                    {entry.count}
                  </text>
                </g>
              );
            })}
          </g>
        )}

        {/* Defend / Skip badges */}
        {(defend > 0 || land.skipInvaderActions) && (
          <g transform={`translate(${cx}, ${cy + 33})`}>
            {defend > 0 && (
              <g transform={land.skipInvaderActions ? 'translate(-18,0)' : ''}>
                <rect
                  x={-22}
                  y={-8}
                  width={44}
                  height={15}
                  rx={4}
                  fill="rgba(14, 116, 144, 0.92)"
                  stroke="#67e8f9"
                  strokeWidth={1}
                />
                <text
                  x={0}
                  y={3}
                  textAnchor="middle"
                  fill="#ecfeff"
                  fontSize="9"
                  fontWeight="800"
                >
                  DEF {defend}
                </text>
              </g>
            )}
            {land.skipInvaderActions && (
              <g transform={defend > 0 ? 'translate(22,0)' : ''}>
                <rect
                  x={-17}
                  y={-8}
                  width={34}
                  height={15}
                  rx={4}
                  fill="rgba(126, 34, 206, 0.92)"
                  stroke="#e9d5ff"
                  strokeWidth={1}
                />
                <text
                  x={0}
                  y={3}
                  textAnchor="middle"
                  fill="#faf5ff"
                  fontSize="9"
                  fontWeight="800"
                >
                  SKIP
                </text>
              </g>
            )}
          </g>
        )}
      </g>
    );
  };

  return (
    <svg
      className="island-svg"
      viewBox={`0 0 ${layout.viewBoxWidth} ${layout.viewBoxHeight}`}
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <pattern
          id="ocean-waves"
          width="36"
          height="18"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M0 9 Q9 3 18 9 T36 9"
            fill="none"
            stroke="rgba(56, 189, 248, 0.14)"
            strokeWidth="1.4"
          />
        </pattern>
      </defs>

      {/* Ocean Wave Texture */}
      <rect
        x={0}
        y={0}
        width={layout.viewBoxWidth}
        height={layout.viewBoxHeight}
        fill="url(#ocean-waves)"
      />

      {/* Modular Boards */}
      {layout.placements.map((placement) => {
        const oceanY = placement.flipY
          ? placement.offsetY + 2
          : placement.offsetY + BOARD_HEIGHT - 46;

        return (
          <g key={placement.boardId}>
            {/* Ocean Coast strip */}
            <rect
              x={placement.offsetX + 14}
              y={oceanY}
              width={BOARD_WIDTH - 28}
              height={42}
              rx={12}
              fill="rgba(14, 65, 102, 0.55)"
              stroke="rgba(56, 189, 248, 0.25)"
              strokeWidth={1}
            />
            <text
              x={placement.offsetX + BOARD_WIDTH / 2}
              y={oceanY + 26}
              textAnchor="middle"
              fill="rgba(125, 211, 252, 0.45)"
              fontSize="11"
              fontWeight="700"
              letterSpacing="0.32em"
            >
              OCEAN • BOARD {placement.boardId}
            </text>

            {/* 8 Lands on this Board */}
            {[1, 2, 3, 4, 5, 6, 7, 8].map((num) => {
              const landId = `${placement.boardId}-${num}`;
              const land = state.lands[landId];
              if (!land) return null;

              const geom = getTransformedLandGeometry(num, placement);
              const pts = geom.points.map(([x, y]) => `${x},${y}`).join(' ');
              const meta = TERRAIN_META[land.terrain];

              const isValidTarget = validLandSet.has(landId);
              const isSelected = state.selectedLandId === landId;
              const isHovered = hoveredLandId === landId;
              const isSourceHighlight = sourceHighlightLandId === landId;

              const isRavageThreat =
                !land.skipInvaderActions &&
                land.invaders.length > 0 &&
                landMatchesInvaderCard(land, state.ravageCard);
              const isBuildThreat =
                !land.skipInvaderActions &&
                land.invaders.length > 0 &&
                landMatchesInvaderCard(land, state.buildCard);

              const [cx, cy] = geom.center;
              const [lx, ly] = geom.labelPos;

              return (
                <g
                  key={landId}
                  onClick={() => onLandClick(landId)}
                  onMouseEnter={() => setHoveredLandId(landId)}
                  onMouseLeave={() => setHoveredLandId(null)}
                  style={{ cursor: 'pointer' }}
                >
                  <polygon
                    points={pts}
                    fill={isHovered ? meta.fillHover : meta.fill}
                    stroke={
                      isSourceHighlight
                        ? '#f43f5e'
                        : isValidTarget
                        ? highlightColor
                        : isSelected
                        ? '#fde68a'
                        : meta.stroke
                    }
                    strokeWidth={
                      isValidTarget || isSourceHighlight
                        ? 3.4
                        : isSelected
                        ? 2.8
                        : 1.8
                    }
                    className={isValidTarget ? 'land-valid-target' : undefined}
                  />

                  {/* Subtle terrain icon watermark */}
                  {renderTerrainWatermark(land.terrain, cx, cy)}

                  {/* Dim non-valid lands slightly when waiting for target */}
                  {validLandSet.size > 0 && !isValidTarget && !isSourceHighlight && (
                    <polygon
                      points={pts}
                      fill="rgba(5, 10, 18, 0.42)"
                      pointerEvents="none"
                    />
                  )}

                  {/* Land ID + Coastal dot */}
                  <g pointerEvents="none">
                    <text
                      x={lx}
                      y={ly}
                      textAnchor="middle"
                      fill="rgba(255,255,255,0.85)"
                      fontSize="10.5"
                      fontWeight="800"
                      style={{ textShadow: '0 1px 3px rgba(0,0,0,0.85)' }}
                    >
                      {land.boardId}
                      {land.landNumber}
                    </text>
                    {land.isCoastal && (
                      <circle
                        cx={lx + 13}
                        cy={ly - 4}
                        r={2.8}
                        fill="#38bdf8"
                        opacity={0.9}
                      />
                    )}
                  </g>

                  {/* Ravage / Build warning pills */}
                  {(isRavageThreat || isBuildThreat) && (
                    <g
                      transform={`translate(${cx - 26}, ${cy - 27})`}
                      pointerEvents="none"
                    >
                      {isRavageThreat && (
                        <g>
                          <rect
                            x={-14}
                            y={-7}
                            width={28}
                            height={13}
                            rx={3}
                            fill="#dc2626"
                            stroke="#fecaca"
                            strokeWidth={0.8}
                          />
                          <text
                            x={0}
                            y={2.5}
                            textAnchor="middle"
                            fill="#fff"
                            fontSize="8"
                            fontWeight="800"
                          >
                            RAV
                          </text>
                        </g>
                      )}
                      {isBuildThreat && (
                        <g transform={isRavageThreat ? 'translate(31, 0)' : ''}>
                          <rect
                            x={-14}
                            y={-7}
                            width={28}
                            height={13}
                            rx={3}
                            fill="#d97706"
                            stroke="#fef3c7"
                            strokeWidth={0.8}
                          />
                          <text
                            x={0}
                            y={2.5}
                            textAnchor="middle"
                            fill="#fff"
                            fontSize="8"
                            fontWeight="800"
                          >
                            BLD
                          </text>
                        </g>
                      )}
                    </g>
                  )}

                  {/* Tokens */}
                  {renderLandTokens(land, cx, cy)}
                </g>
              );
            })}
          </g>
        );
      })}

      {/* Inter-board adjacency visual bridge hints */}
      {layout.interBoardLinks.map(([a, b]) => {
        const ca = landCenters[a];
        const cb = landCenters[b];
        if (!ca || !cb) return null;
        const emphasized = activeInspectId === a || activeInspectId === b;
        return (
          <line
            key={`${a}_${b}`}
            x1={ca[0]}
            y1={ca[1]}
            x2={cb[0]}
            y2={cb[1]}
            stroke={emphasized ? '#facc15' : 'rgba(255,255,255,0.18)'}
            strokeWidth={emphasized ? 2.4 : 1.2}
            strokeDasharray="4 4"
            pointerEvents="none"
          />
        );
      })}
    </svg>
  );
};
