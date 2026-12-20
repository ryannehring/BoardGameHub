import React from 'react';
import { PanZoomStage, type PanZoomHandle, type PanZoomRect } from '../../hub/PanZoomStage';
import { BRASS_ASSETS } from './assets';
import {
  EDGE_BY_ID,
  INDUSTRY_META,
  LINK_EDGES,
  LOCATION_BY_ID,
  LOCATIONS,
} from './data';
import { isMerchantLocationActive } from './engine';
import type { BrassState, IndustryType, LocationDef, LocationRegionColor } from './types';

export interface LegalSlotHighlight {
  locationId: string;
  slotIndex: number;
  industries: IndustryType[];
  minCost: number;
}

export type MapResourceHighlight = 'coal' | 'iron' | 'beer' | 'network' | null;

export interface BrassBoardProps {
  state: BrassState;
  zoom: number;
  /** Phones: pinch / drag map with larger labels and finger-sized cities. */
  phoneMap?: boolean;
  phoneMapRef?: React.Ref<PanZoomHandle>;
  phoneFocusRect?: PanZoomRect | null;
  actionMode: 'idle' | 'build' | 'network' | 'develop' | 'sell' | 'loan' | 'scout' | 'pass';
  canActLocally: boolean;
  legalBuildSlots: LegalSlotHighlight[];
  legalNetworkEdges: Set<string>;
  selectedNetworkEdges: string[];
  sellableTileKeys: Set<string>;
  selectedSellKeys: Set<string>;
  focusedTargetKey: string | null;
  highlightResource: MapResourceHighlight;
  playerNetworkLocations: Set<string>;
  hoveredCardLocationId: string | null;
  hoveredBuildSlotKeys: Set<string>;
  onClickCityForBuild: (locationId: string) => void;
  onClickSlot: (locationId: string, slotIndex: number) => void;
  onClickEdge: (edgeId: string) => void;
  onInspectLocation: (locationId: string) => void;
}

const RIBBON_STYLE: Record<LocationRegionColor, { fill: string; stroke: string; text: string }> = {
  blue: { fill: '#22476e', stroke: '#7bb1e0', text: '#eef6ff' },
  teal: { fill: '#1e544f', stroke: '#6bc4b6', text: '#e5fbf7' },
  red: { fill: '#72282a', stroke: '#de8273', text: '#ffede8' },
  yellow: { fill: '#7c5918', stroke: '#ecc258', text: '#fff7d9' },
  purple: { fill: '#532d6b', stroke: '#bc8ce0', text: '#f6ebff' },
  merchant: { fill: '#ede3cf', stroke: '#5c4a32', text: '#1d1711' },
};

const INDUSTRY_PILL_COLOR: Record<IndustryType, string> = {
  cotton: '#4a85c9',
  coal: '#58606d',
  iron: '#d96e34',
  manufacturer: '#d6a036',
  pottery: '#9a64c9',
  brewery: '#42a367',
};

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

/**
 * Full-bleed 16:9 viewport (1440 x 810).
 * Keeps all 27 towns & merchants inside x:[212..1235], y:[58..642]
 * so left portrait plaques, bottom-left Market tubes, right Industry Dock,
 * bottom-right ACTION 1/2 arch, AND popped-up card hand stay cleanly clear!
 */
const VIEW_W = 1440;
const VIEW_H = 810;

function mapXY(loc: LocationDef): { x: number; y: number } {
  const x = Math.round(196 + (loc.x / 1200) * 1054);
  const y = Math.round(50 + (loc.y / 675) * 594);
  return { x, y };
}

/** Every town and merchant, with room for their tiles and labels. */
const MAP_BOUNDS: PanZoomRect = { x: 176, y: 54, width: 1070, height: 640 };

/** The smallest map rectangle showing all these towns at a comfortable size (null if none). */
export function locationFocusRect(locationIds: string[]): PanZoomRect | null {
  const pts = locationIds.flatMap((id) => (LOCATION_BY_ID[id] ? [mapXY(LOCATION_BY_ID[id])] : []));
  if (pts.length === 0) return null;
  const pad = 85;
  const x0 = Math.min(...pts.map((p) => p.x)) - pad;
  const x1 = Math.max(...pts.map((p) => p.x)) + pad;
  const y0 = Math.min(...pts.map((p) => p.y)) - pad;
  const y1 = Math.max(...pts.map((p) => p.y)) + pad;
  const width = Math.max(x1 - x0, 560);
  const height = Math.max(y1 - y0, 230);
  return { x: (x0 + x1 - width) / 2, y: (y0 + y1 - height) / 2, width, height };
}

export function edgeFocusRect(edgeIds: string[]): PanZoomRect | null {
  return locationFocusRect(
    edgeIds.flatMap((id) => (EDGE_BY_ID[id] ? [EDGE_BY_ID[id].from, EDGE_BY_ID[id].to] : []))
  );
}

function slotOffset(total: number, index: number): { dx: number; dy: number } {
  const step = 36;
  if (total === 1) return { dx: 0, dy: 0 };
  if (total === 2) return { dx: (index - 0.5) * step, dy: 0 };
  if (total === 3) return { dx: (index - 1) * step, dy: 0 };
  const col = index % 2;
  const row = Math.floor(index / 2);
  return { dx: (col - 0.5) * step, dy: (row - 0.5) * 36 };
}

function getCurvedEdgeGeometry(
  edgeId: string,
  from: { x: number; y: number },
  to: { x: number; y: number }
): { d: string; mx: number; my: number; angle: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  let h = 0;
  for (let i = 0; i < edgeId.length; i++) h = (h * 31 + edgeId.charCodeAt(i)) | 0;
  const bend = (h % 2 === 0 ? 1 : -1) * Math.min(22, len * 0.12);
  const nx = -dy / len;
  const ny = dx / len;
  const cx = (from.x + to.x) / 2 + nx * bend;
  const cy = (from.y + to.y) / 2 + ny * bend;

  const mx = 0.25 * from.x + 0.5 * cx + 0.25 * to.x;
  const my = 0.25 * from.y + 0.5 * cy + 0.25 * to.y;
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  const d = `M ${from.x} ${from.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${to.x} ${to.y}`;
  return { d, mx, my, angle };
}

/**
 * Computes physical tabletop coordinates for individual 3D Coal cubes, Iron ingots,
 * or oak Beer casks resting directly on top of a 33x33 industry tile!
 */
function getPhysicalTokenPositions(
  count: number,
  isBarrel: boolean
): Array<{ x: number; y: number; size: number }> {
  const n = Math.max(0, Math.min(6, count));
  if (n === 0) return [];
  if (isBarrel) {
    if (n === 1) return [{ x: 0, y: -3, size: 19 }];
    return [
      { x: -7.5, y: -2, size: 16 },
      { x: 7.5, y: -4, size: 16 },
    ];
  }
  // Physical 3D Coal cubes / Copper Iron ingots arranged in realistic tabletop stacks
  switch (n) {
    case 1:
      return [{ x: 0, y: -3, size: 14 }];
    case 2:
      return [
        { x: -6.5, y: -3, size: 13 },
        { x: 6.5, y: -3, size: 13 },
      ];
    case 3:
      return [
        { x: -6.5, y: 0.5, size: 12 },
        { x: 6.5, y: 0.5, size: 12 },
        { x: 0, y: -8, size: 12 },
      ];
    case 4:
      return [
        { x: -6.5, y: -8, size: 11.5 },
        { x: 6.5, y: -8, size: 11.5 },
        { x: -6.5, y: 1.5, size: 11.5 },
        { x: 6.5, y: 1.5, size: 11.5 },
      ];
    case 5:
      return [
        { x: -7.5, y: -8.5, size: 10.5 },
        { x: 7.5, y: -8.5, size: 10.5 },
        { x: -7.5, y: 1.5, size: 10.5 },
        { x: 7.5, y: 1.5, size: 10.5 },
        { x: 0, y: -3.5, size: 11.5 },
      ];
    default:
      return [
        { x: -9, y: -8.5, size: 10 },
        { x: 0, y: -8.5, size: 10 },
        { x: 9, y: -8.5, size: 10 },
        { x: -9, y: 1.5, size: 10 },
        { x: 0, y: 1.5, size: 10 },
        { x: 9, y: 1.5, size: 10 },
      ];
  }
}

export const BrassBoard: React.FC<BrassBoardProps> = ({
  state,
  zoom,
  phoneMap = false,
  phoneMapRef,
  phoneFocusRect = null,
  actionMode,
  canActLocally,
  legalBuildSlots,
  legalNetworkEdges,
  selectedNetworkEdges,
  sellableTileKeys,
  selectedSellKeys,
  focusedTargetKey,
  highlightResource,
  playerNetworkLocations,
  hoveredCardLocationId,
  hoveredBuildSlotKeys,
  onClickCityForBuild,
  onClickSlot,
  onClickEdge,
  onInspectLocation,
}) => {
  const buildMap = new Map<string, LegalSlotHighlight>();
  const buildableCityIds = new Set<string>();
  for (const item of legalBuildSlots) {
    buildMap.set(`${item.locationId}:${item.slotIndex}`, item);
    buildableCityIds.add(item.locationId);
  }

  const playerColorById = new Map(state.players.map((p) => [p.id, p.color]));

  // Precompute edge geometries so tracks sit beneath cities while active Link targets float ON TOP!
  const edgeGeoms = LINK_EDGES.map((edge) => {
    const fromLoc = LOCATION_BY_ID[edge.from];
    const toLoc = LOCATION_BY_ID[edge.to];
    if (!fromLoc || !toLoc) return null;
    const pFrom = mapXY(fromLoc);
    const pTo = mapXY(toLoc);
    const geom = getCurvedEdgeGeometry(edge.id, pFrom, pTo);
    const pillAngle = geom.angle > 90 ? geom.angle - 180 : geom.angle < -90 ? geom.angle + 180 : geom.angle;
    return { edge, geom, pillAngle };
  }).filter((x): x is NonNullable<typeof x> => x !== null);

  const board = (
    <>
        <img
          src={BRASS_ASSETS.boardMidlands}
          alt="Victorian West Midlands Map"
          className="bb-steam-board-img"
          draggable={false}
        />

        <svg
          className="bb-steam-board-svg"
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio="xMidYMid slice"
          role="img"
          aria-label="Brass: Birmingham full-bleed interactive West Midlands map"
        >
          <defs>
            <filter id="bb-shadow" x="-35%" y="-35%" width="170%" height="170%">
              <feDropShadow dx="0" dy="2.8" stdDeviation="2.2" floodColor="#050403" floodOpacity="0.88" />
            </filter>
            <filter id="bb-piece-3d" x="-40%" y="-40%" width="180%" height="180%">
              <feDropShadow dx="0.8" dy="2.2" stdDeviation="1.6" floodColor="#040302" floodOpacity="0.92" />
            </filter>
            <filter id="bb-green-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#4ade80" floodOpacity="0.98" />
            </filter>
            <filter id="bb-gold-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#fde047" floodOpacity="0.98" />
            </filter>
          </defs>

          {/* 1. Base Curved Canal Waterways & Iron Railroad Tracks */}
          <g className="bb-edges-layer">
            {edgeGeoms.map(({ edge, geom, pillAngle }) => {
              const supportsCurrentEra = edge.modes.includes(state.era);
              const isCanalOnly = edge.modes.length === 1 && edge.modes[0] === 'canal';
              const placed = state.links[edge.id];
              const ownerColor = placed ? (playerColorById.get(placed.ownerId) ?? '#e0a938') : null;

              return (
                <g key={edge.id}>
                  <path
                    d={geom.d}
                    fill="none"
                    stroke="rgba(12, 10, 8, 0.84)"
                    strokeWidth={supportsCurrentEra ? 8.5 : 4.2}
                    strokeLinecap="round"
                    opacity={supportsCurrentEra ? 0.92 : 0.34}
                  />
                  {state.era === 'canal' && supportsCurrentEra ? (
                    <path
                      d={geom.d}
                      fill="none"
                      stroke={isCanalOnly ? '#5bb6df' : '#5897b8'}
                      strokeWidth={3.2}
                      strokeDasharray={isCanalOnly ? '4 5' : undefined}
                      strokeLinecap="round"
                      opacity={0.85}
                    />
                  ) : (
                    <>
                      <path
                        d={geom.d}
                        fill="none"
                        stroke="#8c7a62"
                        strokeWidth={6}
                        strokeDasharray="2 5"
                        opacity={supportsCurrentEra ? 0.78 : 0.25}
                      />
                      <path
                        d={geom.d}
                        fill="none"
                        stroke="#cfc2a8"
                        strokeWidth={1.6}
                        opacity={supportsCurrentEra ? 0.65 : 0.22}
                      />
                    </>
                  )}

                  {/* Placed Colored Oval Link Token with 3D Canal Barge / Steam Locomotive */}
                  {placed && (
                    <g
                      transform={`translate(${geom.mx}, ${geom.my}) rotate(${pillAngle})`}
                      filter="url(#bb-shadow)"
                      pointerEvents="none"
                    >
                      <rect
                        x={-25}
                        y={-11.5}
                        width={50}
                        height={23}
                        rx={11.5}
                        fill={ownerColor!}
                        stroke="#1c1610"
                        strokeWidth={2}
                      />
                      <rect
                        x={-22.5}
                        y={-9}
                        width={45}
                        height={18}
                        rx={9}
                        fill="rgba(18, 14, 10, 0.38)"
                        stroke="rgba(255, 245, 220, 0.55)"
                        strokeWidth={1}
                      />
                      <image
                        href={
                          placed.era === 'canal'
                            ? BRASS_ASSETS.tokens.canalBarge
                            : BRASS_ASSETS.tokens.locomotive
                        }
                        x={-16}
                        y={-11}
                        width={32}
                        height={22}
                      />
                    </g>
                  )}
                </g>
              );
            })}
          </g>

          {/* 2. Perimeter Merchant Towns with Physical 3D Oak Beer Casks */}
          <g className="bb-merchants-layer">
            {LOCATIONS.filter((l) => l.isMerchant).map((loc) => {
              const pos = mapXY(loc);
              const active = isMerchantLocationActive(state, loc.id);
              const mSlots = state.merchants[loc.id] ?? [];
              const isFocused = focusedTargetKey === `loc:${loc.id}`;
              const isInNetwork = highlightResource === 'network' && playerNetworkLocations.has(loc.id);
              const hasHighlightedBeer =
                highlightResource === 'beer' && mSlots.some((m) => m.beerAvailable);
              const w = Math.max(108, mSlots.length * 48 + 24);

              return (
                <g
                  key={loc.id}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  onClick={() => onInspectLocation(loc.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    x={-w / 2}
                    y={-28}
                    width={w}
                    height={64}
                    rx={8}
                    fill={active ? 'rgba(24, 19, 15, 0.94)' : 'rgba(22, 19, 17, 0.68)'}
                    stroke={
                      isInNetwork
                        ? '#4ade80'
                        : isFocused || hasHighlightedBeer
                        ? '#fde047'
                        : active
                        ? '#c9a66b'
                        : '#574e44'
                    }
                    strokeWidth={isInNetwork || isFocused || hasHighlightedBeer ? 2.6 : 1.6}
                    filter={isInNetwork ? 'url(#bb-green-glow)' : 'url(#bb-shadow)'}
                  />

                  <rect
                    x={-w / 2 - 4}
                    y={-36}
                    width={w + 8}
                    height={19}
                    rx={4}
                    fill={active ? '#efe5d0' : '#423b34'}
                    stroke={active ? '#7a6342' : '#5e554b'}
                    strokeWidth={1.3}
                  />
                  <text
                    x={0}
                    y={-23}
                    textAnchor="middle"
                    fill={active ? '#1d1610' : '#9c9082'}
                    fontSize="10.5"
                    fontWeight="900"
                    letterSpacing="0.8"
                  >
                    {loc.name.toUpperCase()}
                  </text>

                  {active ? (
                    <>
                      <g transform="translate(0, 6)">
                        {mSlots.map((ms, idx) => {
                          const ox = (idx - (mSlots.length - 1) / 2) * 46;
                          return (
                            <g key={ms.slotIndex} transform={`translate(${ox}, 0)`}>
                              <rect
                                x={-18}
                                y={-16}
                                width={36}
                                height={32}
                                rx={5}
                                fill={ms.demand === 'blank' ? 'rgba(30, 26, 22, 0.8)' : '#3d2d1d'}
                                stroke={
                                  hasHighlightedBeer && ms.beerAvailable
                                    ? '#fde047'
                                    : ms.demand === 'blank'
                                    ? '#5c5248'
                                    : '#d8b46e'
                                }
                                strokeWidth={hasHighlightedBeer && ms.beerAvailable ? 2.4 : 1.3}
                              />
                              {ms.demand !== 'blank' && ms.demand !== 'wild' ? (
                                <image
                                  href={BRASS_ASSETS.industries[ms.demand]}
                                  x={-13}
                                  y={-13}
                                  width={26}
                                  height={26}
                                  pointerEvents="none"
                                />
                              ) : (
                                <text
                                  x={0}
                                  y={4}
                                  textAnchor="middle"
                                  fontSize="10"
                                  fontWeight="900"
                                  fill={ms.demand === 'wild' ? '#fde047' : '#85796c'}
                                >
                                  {ms.demand === 'wild' ? 'ANY' : '—'}
                                </text>
                              )}

                              {/* Real Upright 3D Oak Beer Cask resting directly on Merchant slot (no notification bubble!) */}
                              {ms.beerAvailable && (
                                <g
                                  transform="translate(12, -13)"
                                  pointerEvents="none"
                                  filter={hasHighlightedBeer ? 'url(#bb-gold-glow)' : 'url(#bb-piece-3d)'}
                                >
                                  <ellipse cx={0} cy={8} rx={7} ry={2.8} fill="rgba(0,0,0,0.58)" />
                                  <image
                                    href={BRASS_ASSETS.tokens.beer}
                                    x={-10}
                                    y={-11}
                                    width={20}
                                    height={20}
                                  />
                                </g>
                              )}
                            </g>
                          );
                        })}
                      </g>
                      <text
                        x={0}
                        y={32}
                        textAnchor="middle"
                        fill="#f4cf80"
                        fontSize="8.8"
                        fontWeight="800"
                      >
                        2★ Link · Beer: {loc.merchantBonusLabel}
                      </text>
                    </>
                  ) : (
                    <text x={0} y={8} textAnchor="middle" fill="#8b7f71" fontSize="9.8" fontWeight="700">
                      {loc.merchantMinPlayers}P+ Market
                    </text>
                  )}
                </g>
              );
            })}
          </g>

          {/* 3. Victorian West Midlands Cities with Physical 3D Coal Cubes, Iron Ingots & Beer Casks */}
          <g className="bb-cities-layer">
            {LOCATIONS.filter((l) => !l.isMerchant).map((loc) => {
              const pos = mapXY(loc);
              const ribbon = RIBBON_STYLE[loc.region];
              const tiles = state.boardTiles[loc.id] ?? [];
              const isFourSlot = loc.slots.length === 4;
              const isCityBuildable = canActLocally && buildableCityIds.has(loc.id);
              const isCardHoveredLoc = hoveredCardLocationId === loc.id;
              const isInNetwork = highlightResource === 'network' && playerNetworkLocations.has(loc.id);
              const isFocusedLoc = focusedTargetKey === `loc:${loc.id}`;
              const labelW = Math.max(76, loc.name.length * 6.8 + 20);
              const ribbonY = isFourSlot ? 44 : 26;

              return (
                <g key={loc.id} transform={`translate(${pos.x}, ${pos.y})`} className="bb-city-node">
                  {phoneMap && (
                    <rect
                      x={-58}
                      y={isFourSlot ? -44 : -34}
                      width={116}
                      height={isFourSlot ? 108 : 78}
                      fill="transparent"
                      onClick={() => {
                        if (actionMode === 'build' || (actionMode === 'idle' && isCityBuildable)) {
                          onClickCityForBuild(loc.id);
                        } else {
                          onInspectLocation(loc.id);
                        }
                      }}
                    />
                  )}
                  {(isCardHoveredLoc || isInNetwork) && (
                    <circle
                      cx={0}
                      cy={0}
                      r={isFourSlot ? 54 : 44}
                      fill={isCardHoveredLoc ? 'rgba(253, 224, 71, 0.14)' : 'rgba(74, 222, 128, 0.13)'}
                      stroke={isCardHoveredLoc ? '#fde047' : '#4ade80'}
                      strokeWidth={2.4}
                      filter={isCardHoveredLoc ? 'url(#bb-gold-glow)' : 'url(#bb-green-glow)'}
                      pointerEvents="none"
                    />
                  )}

                  {loc.slots.map((slotDef) => {
                    const { dx, dy } = slotOffset(loc.slots.length, slotDef.slotIndex);
                    const slotKey = `${loc.id}:${slotDef.slotIndex}`;
                    const tile = tiles[slotDef.slotIndex];
                    const legalBuild = buildMap.get(slotKey);
                    const isExplicitBuild = actionMode === 'build' && Boolean(legalBuild);
                    const isPassiveBuild = canActLocally && actionMode === 'idle' && Boolean(legalBuild);
                    const isHoverBuild = hoveredBuildSlotKeys.has(slotKey);
                    const isSellable = actionMode === 'sell' && sellableTileKeys.has(slotKey);
                    const isSelectedSell = selectedSellKeys.has(slotKey);
                    const isFocused = focusedTargetKey === `slot:${slotKey}`;
                    const ownerColor = tile ? (playerColorById.get(tile.ownerId) ?? '#e0a938') : null;

                    const matchesHighlight =
                      Boolean(tile && tile.resources > 0) &&
                      ((highlightResource === 'coal' && tile!.type === 'coal') ||
                        (highlightResource === 'iron' && tile!.type === 'iron') ||
                        (highlightResource === 'beer' && tile!.type === 'brewery'));

                    const physicalPieces =
                      tile && tile.resources > 0
                        ? getPhysicalTokenPositions(tile.resources, tile.type === 'brewery')
                        : [];

                    const pieceSprite =
                      tile?.type === 'coal'
                        ? BRASS_ASSETS.tokens.coal
                        : tile?.type === 'iron'
                        ? BRASS_ASSETS.tokens.iron
                        : BRASS_ASSETS.tokens.beer;

                    return (
                      <g
                        key={slotDef.slotIndex}
                        transform={`translate(${dx}, ${dy})`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (actionMode === 'sell' && isSellable) {
                            onClickSlot(loc.id, slotDef.slotIndex);
                          } else if (actionMode === 'build' || (actionMode === 'idle' && isCityBuildable)) {
                            onClickCityForBuild(loc.id);
                          } else {
                            onInspectLocation(loc.id);
                          }
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        <rect
                          x={-16.5}
                          y={-16.5}
                          width={33}
                          height={33}
                          rx={4.5}
                          fill={
                            tile
                              ? tile.flipped
                                ? ownerColor!
                                : '#1c1b19'
                              : isExplicitBuild || isHoverBuild
                              ? 'rgba(74, 222, 128, 0.24)'
                              : 'rgba(20, 17, 14, 0.90)'
                          }
                          stroke={
                            isSelectedSell || isExplicitBuild || isHoverBuild
                              ? '#52f27a'
                              : isFocused || matchesHighlight || isSellable
                              ? '#fde047'
                              : isPassiveBuild
                              ? '#4ade80'
                              : tile
                              ? tile.flipped
                                ? '#fef08a'
                                : ownerColor!
                              : 'rgba(186, 165, 130, 0.52)'
                          }
                          strokeWidth={
                            isSelectedSell || isExplicitBuild || isHoverBuild || isFocused || matchesHighlight
                              ? 2.8
                              : isPassiveBuild
                              ? 2.1
                              : tile
                              ? 2.2
                              : 1.2
                          }
                          filter={
                            isExplicitBuild || isHoverBuild || isSelectedSell
                              ? 'url(#bb-green-glow)'
                              : isSellable || isFocused || matchesHighlight
                              ? 'url(#bb-gold-glow)'
                              : 'url(#bb-shadow)'
                          }
                        />

                        {tile ? (
                          <g pointerEvents="none">
                            {!tile.flipped && (
                              <rect
                                x={-15.5}
                                y={7}
                                width={31}
                                height={8.5}
                                rx={2}
                                fill={ownerColor!}
                              />
                            )}
                            <image
                              href={BRASS_ASSETS.industries[tile.type]}
                              x={-13}
                              y={-14}
                              width={26}
                              height={26}
                              opacity={tile.flipped ? 1 : tile.resources > 0 ? 0.55 : 0.88}
                            />
                            <rect
                              x={-15}
                              y={6.5}
                              width={30}
                              height={9.5}
                              rx={2.5}
                              fill={tile.flipped ? 'rgba(16, 12, 8, 0.88)' : ownerColor!}
                            />
                            <text
                              x={0}
                              y={13.8}
                              textAnchor="middle"
                              fontSize="8.2"
                              fontWeight="900"
                              fill={tile.flipped ? '#fde047' : '#120d08'}
                            >
                              {tile.flipped ? `${tile.vp}★` : ROMAN[tile.level] || `L${tile.level}`}
                            </text>

                            {/* Physical 3D Coal Cubes, Copper Iron Ingots, or Oak Beer Casks sitting directly on tile! */}
                            {physicalPieces.length > 0 && (
                              <g
                                className="bb-physical-pieces"
                                filter={matchesHighlight ? 'url(#bb-gold-glow)' : 'url(#bb-piece-3d)'}
                              >
                                {physicalPieces.map((pt, pIdx) => (
                                  <g key={pIdx} transform={`translate(${pt.x}, ${pt.y})`}>
                                    <ellipse
                                      cx={0}
                                      cy={pt.size * 0.42}
                                      rx={pt.size * 0.36}
                                      ry={pt.size * 0.16}
                                      fill="rgba(0, 0, 0, 0.55)"
                                    />
                                    <image
                                      href={pieceSprite}
                                      x={-pt.size / 2}
                                      y={-pt.size / 2}
                                      width={pt.size}
                                      height={pt.size}
                                    />
                                  </g>
                                ))}
                              </g>
                            )}
                          </g>
                        ) : (
                          <g pointerEvents="none">
                            {slotDef.allowed.length === 1 ? (
                              <image
                                href={BRASS_ASSETS.industries[slotDef.allowed[0]]}
                                x={-11.5}
                                y={-11.5}
                                width={23}
                                height={23}
                                opacity={isExplicitBuild || isPassiveBuild ? 0.96 : 0.65}
                              />
                            ) : (
                              <>
                                <circle
                                  cx={-6.5}
                                  cy={-5}
                                  r={6.4}
                                  fill={INDUSTRY_PILL_COLOR[slotDef.allowed[0]]}
                                  opacity={isExplicitBuild || isPassiveBuild ? 1 : 0.8}
                                />
                                <text x={-6.5} y={-2.2} textAnchor="middle" fontSize="7.4" fontWeight="900" fill="#ffffff">
                                  {INDUSTRY_META[slotDef.allowed[0]].shortLabel[0]}
                                </text>
                                <circle
                                  cx={6.5}
                                  cy={5.5}
                                  r={6.4}
                                  fill={INDUSTRY_PILL_COLOR[slotDef.allowed[1]]}
                                  opacity={isExplicitBuild || isPassiveBuild ? 1 : 0.8}
                                />
                                <text x={6.5} y={8.3} textAnchor="middle" fontSize="7.4" fontWeight="900" fill="#ffffff">
                                  {INDUSTRY_META[slotDef.allowed[1]].shortLabel[0]}
                                </text>
                              </>
                            )}
                            {legalBuild && (isExplicitBuild || isPassiveBuild || isHoverBuild) && (
                              <g transform="translate(0, 12.5)">
                                <rect x={-13} y={-6} width={26} height={11.5} rx={3} fill="#15803d" stroke="#86efac" strokeWidth={0.8} />
                                <text x={0} y={2.5} textAnchor="middle" fontSize="8" fontWeight="900" fill="#ffffff">
                                  £{legalBuild.minCost}
                                </text>
                              </g>
                            )}
                          </g>
                        )}
                      </g>
                    );
                  })}

                  {/* Region-Colored Dovetail City Ribbon Banner */}
                  <g
                    transform={`translate(0, ${ribbonY + (phoneMap ? 3 : 0)})${phoneMap ? ` scale(${loc.isFarmBrewery ? 1.05 : 1.3})` : ''}`}
                    onClick={() => {
                      if (actionMode === 'build' || (actionMode === 'idle' && isCityBuildable)) {
                        onClickCityForBuild(loc.id);
                      } else {
                        onInspectLocation(loc.id);
                      }
                    }}
                    style={{ cursor: 'pointer' }}
                    filter="url(#bb-shadow)"
                  >
                    <path
                      d={`M ${-labelW / 2 - 5} -8 L ${labelW / 2 + 5} -8 L ${labelW / 2} 0 L ${labelW / 2 + 5} 8 L ${-labelW / 2 - 5} 8 L ${-labelW / 2} 0 Z`}
                      fill={loc.isFarmBrewery ? '#4e3c16' : ribbon.fill}
                      stroke={isFocusedLoc || isCardHoveredLoc ? '#fde047' : ribbon.stroke}
                      strokeWidth={1.1}
                    />
                    <text
                      x={0}
                      y={3}
                      textAnchor="middle"
                      fill={ribbon.text}
                      fontSize="9.2"
                      fontWeight="800"
                      letterSpacing="0.55"
                    >
                      {loc.name.toUpperCase()}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>

          {/* 4. TOP-MOST Active Glowing Link Targets Layer (100% Unobstructed in Network Mode!) */}
          {actionMode === 'network' && (
            <g className="bb-active-link-targets-layer">
              {edgeGeoms.map(({ edge, geom, pillAngle }) => {
                const placed = state.links[edge.id];
                if (placed) return null;
                const isLegal = legalNetworkEdges.has(edge.id);
                const isSelected = selectedNetworkEdges.includes(edge.id);
                if (!isLegal && !isSelected) return null;
                const isFocused = focusedTargetKey === `edge:${edge.id}`;

                return (
                  <g
                    key={`target-${edge.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onClickEdge(edge.id);
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <path d={geom.d} fill="none" stroke="transparent" strokeWidth={phoneMap ? 46 : 24} />
                    <g
                      transform={`translate(${geom.mx}, ${geom.my}) rotate(${pillAngle})`}
                      filter={isSelected || isFocused ? 'url(#bb-gold-glow)' : 'url(#bb-green-glow)'}
                    >
                      <rect
                        x={-27}
                        y={-12.5}
                        width={54}
                        height={25}
                        rx={12.5}
                        fill={isSelected ? 'rgba(250, 204, 21, 0.36)' : 'rgba(20, 83, 45, 0.62)'}
                        stroke={isSelected ? '#fde047' : '#52f27a'}
                        strokeWidth={isSelected ? 3.2 : 2.8}
                      />
                      <text
                        x={0}
                        y={3.8}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="900"
                        fill={isSelected ? '#fef08a' : '#dcfce7'}
                        transform={`rotate(${-pillAngle})`}
                      >
                        {isSelected ? (state.era === 'canal' ? '✓' : `#${selectedNetworkEdges.indexOf(edge.id) + 1}`) : state.era === 'canal' ? '£3' : 'RAIL'}
                      </text>
                    </g>
                  </g>
                );
              })}
            </g>
          )}
        </svg>
    </>
  );

  if (phoneMap) {
    return (
      <PanZoomStage
        ref={phoneMapRef}
        className="bb-phone-map"
        contentWidth={VIEW_W}
        contentHeight={VIEW_H}
        bounds={MAP_BOUNDS}
        focusRect={phoneFocusRect}
      >
        {board}
      </PanZoomStage>
    );
  }

  return (
    <div className="bb-steam-board-stage">
      <div
        className="bb-steam-board-canvas"
        style={{
          transform: `scale(${zoom})`,
          transformOrigin: 'center center',
        }}
      >
        {board}
      </div>
    </div>
  );
};
