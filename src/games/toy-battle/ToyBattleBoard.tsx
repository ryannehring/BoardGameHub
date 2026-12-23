import React from 'react';
import {
  getTroopImageUrl,
  HQ_STAR_BLUE_URL,
  HQ_STAR_RED_URL,
  MEDAL_IMAGE_URL,
  TERRAIN_BOARD_URLS,
} from './assets';
import { useIsTouch } from '../../hub/useViewport';
import { TERRAINS, TROOP_DEFS } from './data';
import { getTopTile } from './toyBattleEngine';
import { BaseNodeDef, SpecialBaseKind, ToyBattleState } from './types';

export interface ToyBattleBoardProps {
  state: ToyBattleState;
  deployTargets: Set<string>;
  pendingBaseTargets: Set<string>;
  threatenedHqIds: Set<string>;
  recentDeployBaseId: string | null;
  recentCaptureBaseId: string | null;
  recentClaimedRegionIds: string[];
  /** Leave out on a screen that only shows the board. */
  onBaseClick?: (base: BaseNodeDef) => void;
  /** Turns the board on its side, Blue on the left, for wide spaces. */
  landscape?: boolean;
  /** The target waiting for a confirm button. */
  pickedBaseId?: string | null;
}

/** Medal coin offsets inside a region center so 1, 2, or 3 real gold coins sit cleanly */
function getMedalOffsets(count: number): [number, number][] {
  if (count === 1) return [[0, 0]];
  if (count === 2) return [[0, -14], [0, 14]];
  return [[0, -22], [0, 0], [0, 22]];
}

function getSpecialBadgeMeta(
  special: SpecialBaseKind,
  allowedStrengths?: number[]
): { label: string; bg: string; stroke: string; text: string } {
  switch (special) {
    case 'castle_retreat':
      return { label: '↩', bg: '#0c4a6e', stroke: '#38bdf8', text: '#e0f2fe' };
    case 'clouds_draw':
      return { label: '+1', bg: '#701a75', stroke: '#f472b6', text: '#fdf2f8' };
    case 'volcano_erupt':
      return { label: '▲', bg: '#7c2d12', stroke: '#fb923c', text: '#ffedd5' };
    case 'cemetery_revive':
      return { label: '↻', bg: '#4c1d95', stroke: '#c084fc', text: '#f3e8ff' };
    case 'battlefield_pin':
      return { label: '⌖', bg: '#7f1d1d', stroke: '#f87171', text: '#fee2e2' };
    case 'pool_limit': {
      const text =
        allowedStrengths && allowedStrengths.length > 0
          ? allowedStrengths.length === 3 &&
            allowedStrengths[0] === 3 &&
            allowedStrengths[2] === 5
            ? '3-5'
            : allowedStrengths.length === 4
            ? `${allowedStrengths[0]}-${allowedStrengths[3]}`
            : allowedStrengths.join('/')
          : '!';
      return { label: text, bg: '#0e7490', stroke: '#67e8f9', text: '#ecfeff' };
    }
    case 'metalx_shield':
      return { label: '⊘', bg: '#1e3a8a', stroke: '#38bdf8', text: '#e0f2fe' };
  }
}

export const ToyBattleBoard: React.FC<ToyBattleBoardProps> = ({
  state,
  deployTargets,
  pendingBaseTargets,
  threatenedHqIds,
  recentDeployBaseId,
  recentCaptureBaseId,
  recentClaimedRegionIds,
  onBaseClick,
  landscape = false,
  pickedBaseId = null,
}) => {
  // Bases sit at least 122 board units apart on every terrain, so a 58-unit touch radius
  // gives fingers a ~40px target on a phone-sized board without neighbours overlapping.
  const isTouch = useIsTouch();
  const baseHitRadius = isTouch ? 58 : 42;
  const terrain = TERRAINS[state.terrainId];
  const claimedSet = new Set(recentClaimedRegionIds);
  const place = (x: number, y: number): [number, number] => (landscape ? [1000 - y, x] : [x, y]);

  return (
    <div className={`tb-board-frame${landscape ? ' is-landscape' : ''}`}>
      <svg
        viewBox={landscape ? '0 0 1000 600' : '0 0 600 1000'}
        className="tb-board-svg"
        role="img"
        aria-label={`Toy Battle — ${terrain.name}`}
      >
        <defs>
          <filter id="tbGlowGold" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="tbGlowRed" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="tbTileShadow" x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#000000" floodOpacity="0.65" />
          </filter>
        </defs>

        {/* Official Full-Color Illustrated Board Artwork */}
        <image
          href={TERRAIN_BOARD_URLS[terrain.id]}
          x="0"
          y="0"
          width="600"
          height="1000"
          preserveAspectRatio="none"
          transform={landscape ? 'translate(1000 0) rotate(90)' : undefined}
        />

        {/* Official Region Gold Medal Coins & Claimed Banners */}
        {terrain.regions.map((reg) => {
          const claimedBy = state.claimedRegions[reg.id];
          const offsets = getMedalOffsets(reg.medals);
          const justClaimed = claimedSet.has(reg.id);

          return (
            <g key={reg.id} pointerEvents="none">
              {claimedBy === undefined ? (
                offsets.map(([dx, dy], idx) => {
                  const [mx, my] = place(reg.centerX + dx, reg.centerY + dy);
                  return (
                    <image
                      key={idx}
                      href={MEDAL_IMAGE_URL}
                      x={mx - 17}
                      y={my - 17}
                      width={34}
                      height={34}
                      preserveAspectRatio="xMidYMid meet"
                      style={{ filter: 'drop-shadow(0 3px 5px rgba(0,0,0,0.68))' }}
                    />
                  );
                })
              ) : (
                <g transform={`translate(${place(reg.centerX, reg.centerY).join()})`}>
                  {justClaimed && (
                    <circle
                      cx="0"
                      cy="0"
                      r="34"
                      fill="none"
                      stroke="#fde047"
                      strokeWidth="5"
                      className="tb-region-burst"
                    />
                  )}
                  <g className={justClaimed ? 'tb-region-badge-pop' : undefined}>
                    <rect
                      x="-28"
                      y="-14"
                      width="56"
                      height="28"
                      rx="14"
                      fill={
                        claimedBy === 0
                          ? 'rgba(2, 132, 199, 0.94)'
                          : 'rgba(225, 29, 72, 0.94)'
                      }
                      stroke="#fef08a"
                      strokeWidth="2.2"
                    />
                    <text
                      x="0"
                      y="5"
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="12.5"
                      fontWeight="900"
                    >
                      ★{reg.medals} ✓
                    </text>
                  </g>
                </g>
              )}
            </g>
          );
        })}

        {/* Interactive Bases, Glowing Direct-Click Targets & Official Illustrated Troop Tiles */}
        {terrain.bases.map((base) => {
          const stack = state.baseStacks[base.id] || [];
          const top = getTopTile(state, base.id);
          const isDeployTarget = deployTargets.has(base.id);
          const isPendingTarget = pendingBaseTargets.has(base.id);
          const isClickable =
            onBaseClick !== undefined &&
            (isDeployTarget ||
              isPendingTarget ||
              stack.length > 0 ||
              Boolean(base.special) ||
              base.hqOwner !== undefined);

          const justDeployed = recentDeployBaseId === base.id;
          const justCaptured = recentCaptureBaseId === base.id;
          const isHqThreatened = threatenedHqIds.has(base.id) && !isDeployTarget;

          // Distinguish green/gold deploy vs red attack/override vs pending colors
          const isAttackOverride =
            isDeployTarget &&
            (base.hqOwner !== undefined ||
              (top !== null && top.ownerIndex !== state.currentPlayerIndex));

          const targetMode:
            | 'attack'
            | 'deploy'
            | 'retreat'
            | 'volcano_enemy'
            | 'volcano_dest'
            | 'jumbo'
            | null = isPendingTarget
            ? state.pending?.type === 'castle_retreat'
              ? 'retreat'
              : state.pending?.type === 'volcano_erupt_pick_enemy'
              ? 'volcano_enemy'
              : state.pending?.type === 'volcano_erupt_pick_dest'
              ? 'volcano_dest'
              : 'jumbo'
            : isDeployTarget
            ? isAttackOverride
              ? 'attack'
              : 'deploy'
            : null;

          const ringColor =
            targetMode === 'attack'
              ? '#f43f5e'
              : targetMode === 'deploy'
              ? '#4ade80'
              : targetMode === 'retreat'
              ? '#38bdf8'
              : targetMode === 'volcano_enemy'
              ? '#fb923c'
              : targetMode === 'volcano_dest'
              ? '#facc15'
              : targetMode === 'jumbo'
              ? '#f43f5e'
              : null;

          const specialMeta =
            base.special && state.specialBasesEnabled
              ? getSpecialBadgeMeta(base.special, base.allowedStrengths)
              : null;

          const ariaLabel = `${base.label}${
            top
              ? `, occupied by ${top.ownerIndex === 0 ? 'Blue' : 'Red'} ${
                  TROOP_DEFS[top.kind].name
                } (${TROOP_DEFS[top.kind].badge})${
                  stack.length > 1 ? `, stack of ${stack.length}` : ''
                }`
              : ', empty'
          }${pickedBaseId === base.id ? ', picked' : ''}${
            targetMode === 'attack'
              ? ', legal attack target'
              : targetMode === 'deploy'
              ? ', legal deploy base'
              : isPendingTarget
              ? ', legal ability target'
              : ''
          }`;

          return (
            <g
              key={base.id}
              transform={`translate(${place(base.x, base.y).join()})`}
              className={`tb-base-node${isClickable ? ' is-clickable' : ''}${
                targetMode ? ` is-target-${targetMode}` : ''
              }`}
              role={isClickable ? 'button' : undefined}
              tabIndex={isClickable ? 0 : undefined}
              aria-label={ariaLabel}
              onClick={() => onBaseClick?.(base)}
              onKeyDown={(e) => {
                if (isClickable && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onBaseClick?.(base);
                }
              }}
            >
              <title>
                {base.label}
                {top
                  ? ` — ${TROOP_DEFS[top.kind].name} (${TROOP_DEFS[top.kind].badge})`
                  : ' — Empty'}
                {stack.length > 1 ? ` [Stack ×${stack.length}]` : ''}
                {base.special && state.specialBasesEnabled
                  ? ` • ${base.specialTitle ?? terrain.specialTitle}`
                  : ''}
              </title>

              {/* Generous invisible hit circle */}
              <circle cx="0" cy="0" r={baseHitRadius} fill="transparent" />

              {/* HQ Threat Warning Halo (when opponent supply line reaches HQ) */}
              {isHqThreatened && (
                <circle
                  cx="0"
                  cy="0"
                  r="42"
                  fill="rgba(239, 68, 68, 0.14)"
                  stroke="#ef4444"
                  strokeWidth="3"
                  strokeDasharray="7 5"
                  className="tb-hq-threat-ring"
                />
              )}

              {/* Capture / Override Shockwave Burst */}
              {justCaptured && (
                <circle
                  cx="0"
                  cy="0"
                  r="34"
                  fill="none"
                  stroke="#fb7185"
                  strokeWidth="5"
                  className="tb-capture-ring"
                />
              )}

              {/* Glowing Direct-Click Legal Target Beacon / Reticle */}
              {ringColor && (
                <g
                  filter={
                    targetMode === 'attack' || targetMode === 'jumbo'
                      ? 'url(#tbGlowRed)'
                      : 'url(#tbGlowGold)'
                  }
                >
                  <circle
                    cx="0"
                    cy="0"
                    r="38"
                    fill={ringColor}
                    fillOpacity={targetMode === 'attack' ? '0.26' : '0.22'}
                    stroke={ringColor}
                    strokeWidth="4.5"
                    className="tb-target-ring"
                  />

                  {/* Secondary crisp outer ring & halo for occupied targets (attack, jumbo, retreat, volcano) */}
                  {(targetMode === 'attack' ||
                    targetMode === 'jumbo' ||
                    targetMode === 'retreat' ||
                    targetMode === 'volcano_enemy') && (
                    <>
                      <rect
                        x="-40"
                        y="-52"
                        width="80"
                        height="104"
                        rx="13"
                        fill={ringColor}
                        fillOpacity="0.18"
                        stroke={ringColor}
                        strokeWidth="4.5"
                        className="tb-target-ring"
                      />
                      <circle
                        cx="0"
                        cy="0"
                        r="48"
                        fill="none"
                        stroke={targetMode === 'retreat' ? '#7dd3fc' : '#fef08a'}
                        strokeWidth="2.4"
                        strokeDasharray="8 6"
                        className="tb-reticle-spin"
                      />
                    </>
                  )}

                  {/* Glowing center deploy beacon dot on empty bases */}
                  {!top && (
                    <>
                      <circle
                        cx="0"
                        cy="0"
                        r="14"
                        fill={ringColor}
                        fillOpacity="0.35"
                      />
                      <circle
                        cx="0"
                        cy="0"
                        r="8.5"
                        fill={targetMode === 'deploy' ? '#fef08a' : ringColor}
                        stroke="#0f172a"
                        strokeWidth="2"
                      />
                    </>
                  )}
                </g>
              )}

              {/* Tactile Stacked Backing Edges (when 2+ troops stacked on base) */}
              {stack.length > 1 && (
                <g pointerEvents="none">
                  {stack.length >= 3 && (
                    <rect
                      x="-32"
                      y="-41"
                      width="64"
                      height="88"
                      rx="10"
                      fill="#1e293b"
                      stroke="rgba(250, 204, 21, 0.55)"
                      strokeWidth="1.5"
                      transform="translate(-4, 6)"
                    />
                  )}
                  <rect
                    x="-33"
                    y="-43"
                    width="66"
                    height="90"
                    rx="10"
                    fill="#0f172a"
                    stroke="rgba(250, 204, 21, 0.72)"
                    strokeWidth="1.6"
                    transform="translate(-2, 3)"
                  />
                </g>
              )}

              {/* Uncaptured HQ Faction Star Marker */}
              {!top && base.hqOwner !== undefined && (
                <image
                  href={base.hqOwner === 0 ? HQ_STAR_BLUE_URL : HQ_STAR_RED_URL}
                  x="-24"
                  y="-24"
                  width="48"
                  height="48"
                  preserveAspectRatio="xMidYMid meet"
                  pointerEvents="none"
                  opacity={0.92}
                  style={{ filter: 'drop-shadow(0 2px 6px rgba(0, 0, 0, 0.65))' }}
                />
              )}

              {/* Official Illustrated Troop Tile */}
              {top && (
                <g className={justDeployed ? 'tb-tile-just-placed' : undefined}>
                  <image
                    href={getTroopImageUrl(top.ownerIndex, top.kind)}
                    x="-38"
                    y="-51"
                    width="76"
                    height="102"
                    filter="url(#tbTileShadow)"
                  />

                  {/* Clean Stack Count Pip Badge */}
                  {stack.length > 1 && (
                    <g transform="translate(27, -36)">
                      <rect
                        x="-14"
                        y="-12"
                        width="28"
                        height="22"
                        rx="11"
                        fill="#0f172a"
                        stroke="#facc15"
                        strokeWidth="2"
                      />
                      <text
                        x="0"
                        y="3.5"
                        textAnchor="middle"
                        fill="#fde047"
                        fontSize="11.5"
                        fontWeight="900"
                      >
                        ×{stack.length}
                      </text>
                    </g>
                  )}
                </g>
              )}

              {/* Special Base Micro-Badge (always legible even when occupied) */}
              {specialMeta && (
                <g transform={top ? 'translate(-27, -36)' : 'translate(25, -26)'} pointerEvents="none">
                  <rect
                    x={specialMeta.label.length > 2 ? '-17' : '-13'}
                    y="-11"
                    width={specialMeta.label.length > 2 ? '34' : '26'}
                    height="22"
                    rx="11"
                    fill={specialMeta.bg}
                    stroke={specialMeta.stroke}
                    strokeWidth="1.8"
                  />
                  <text
                    x="0"
                    y="4"
                    textAnchor="middle"
                    fill={specialMeta.text}
                    fontSize={specialMeta.label.length > 2 ? '10' : '11.5'}
                    fontWeight="900"
                  >
                    {specialMeta.label}
                  </text>
                </g>
              )}

              {pickedBaseId === base.id && (
                <rect
                  x="-46"
                  y="-58"
                  width="92"
                  height="116"
                  rx="17"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="8"
                  pointerEvents="none"
                />
              )}

              {/* Attack / HQ Capture Micro-Tag when legal enemy target */}
              {targetMode === 'attack' && (
                <g transform="translate(0, 42)" pointerEvents="none">
                  <rect
                    x="-26"
                    y="-9"
                    width="52"
                    height="18"
                    rx="9"
                    fill="#be123c"
                    stroke="#fef08a"
                    strokeWidth="1.5"
                  />
                  <text
                    x="0"
                    y="4"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="9.5"
                    fontWeight="900"
                    letterSpacing="0.06em"
                  >
                    {base.hqOwner !== undefined ? 'WIN HQ!' : 'ATTACK'}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};
