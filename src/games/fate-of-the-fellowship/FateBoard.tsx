import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { PanZoomStage, type PanZoomHandle, type PanZoomRect } from '../../hub/PanZoomStage';
import { FOTF_ASSETS, getFactionMiniAsset } from './assets';
import {
  CHARACTERS,
  LOCATION_IDS,
  LOCATIONS,
  OBJECTIVES,
  REGION_ORDER,
  REGIONS,
} from './data';
import { getNazgulCountInRegion } from './engine';
import type { CharacterId, FateGameState, LocationId, RegionId } from './types';

export interface FateBoardProps {
  state: FateGameState;
  selectedCharacterId: CharacterId | null;
  highlightLocations: ReadonlySet<LocationId>;
  focusedLocationId: LocationId | null;
  targetingHint: string | null;
  zoom: number;
  onZoomChange: (nextZoom: number) => void;
  onLocationClick: (locationId: LocationId) => void;
  onInspectLocation: (locationId: LocationId) => void;
  /** Phones: pinch / drag map with larger labels and finger-sized places. */
  phoneMap?: boolean;
  phoneMapRef?: React.Ref<PanZoomHandle>;
  phoneFocusRect?: PanZoomRect | null;
}

const BOARD_W = 1440;
const BOARD_H = 810;

/** The part of the painting that holds places; the opening phone view fills the screen with it. */
const PLACES_BOUNDS: PanZoomRect = { x: 265, y: 90, width: 1040, height: 690 };

/** Map rectangle that shows every given place with room for its label, portraits and troops. */
export function fateLocationsRect(ids: readonly LocationId[], minW = 420, minH = 300): PanZoomRect {
  const xs = ids.map((id) => LOCATIONS[id].x);
  const ys = ids.map((id) => LOCATIONS[id].y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const width = Math.max(minW, x1 - x0 + 150);
  const height = Math.max(minH, y1 - y0 + 140);
  return { x: (x0 + x1) / 2 - width / 2, y: (y0 + y1) / 2 - height / 2, width, height };
}

/** Finger-sized radius for a legal target that never reaches into its nearest neighbour. */
function targetHitRadius(id: LocationId, targets: ReadonlySet<LocationId>): number {
  let r = 46;
  for (const other of targets) {
    if (other === id) continue;
    r = Math.min(r, Math.hypot(LOCATIONS[id].x - LOCATIONS[other].x, LOCATIONS[id].y - LOCATIONS[other].y) / 2);
  }
  return r;
}

export const FateBoard: React.FC<FateBoardProps> = ({
  state,
  selectedCharacterId,
  highlightLocations,
  focusedLocationId,
  targetingHint,
  zoom,
  onZoomChange,
  onLocationClick,
  onInspectLocation,
  phoneMap = false,
  phoneMapRef,
  phoneFocusRect = null,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);

  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const handleResetCamera = useCallback(() => {
    onZoomChange(1);
    setPan({ x: 0, y: 0 });
  }, [onZoomChange]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('[data-node-hit="true"]')) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPan({
      x: Math.max(-460, Math.min(460, dragRef.current.origX + dx)),
      y: Math.max(-280, Math.min(280, dragRef.current.origY + dy)),
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && Math.abs(e.deltaY) < 4) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    onZoomChange(Math.max(0.85, Math.min(2.1, Number((zoom + delta).toFixed(2)))));
  };

  // Deduplicated undirected roads + directional Battle Lines
  const edges = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ from: LocationId; to: LocationId; stealth: boolean }> = [];
    for (const id of LOCATION_IDS) {
      const def = LOCATIONS[id];
      for (const n of def.connections) {
        const key = id < n ? `${id}__${n}` : `${n}__${id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const stealth =
          Boolean(def.stealthConnections?.includes(n)) ||
          Boolean(LOCATIONS[n].stealthConnections?.includes(id));
        list.push({ from: id, to: n, stealth });
      }
    }
    return list;
  }, []);

  const battleLines = useMemo(() => {
    const lines: Array<{ from: LocationId; to: LocationId }> = [];
    for (const id of LOCATION_IDS) {
      const next = LOCATIONS[id].battleLineNext;
      if (next) lines.push({ from: id, to: next });
    }
    return lines;
  }, []);

  const charsByLocation = useMemo(() => {
    const map: Partial<Record<LocationId, CharacterId[]>> = {};
    for (const cid of state.activeCharacterOrder) {
      const loc = state.characters[cid].location;
      if (!map[loc]) map[loc] = [];
      map[loc]!.push(cid);
    }
    return map;
  }, [state.activeCharacterOrder, state.characters]);

  const activeObjectiveLocations = useMemo(() => {
    const map = new Map<LocationId, { title: string; isFinal: boolean }>();
    for (const obj of state.objectives) {
      if (obj.completed) continue;
      const def = OBJECTIVES[obj.id];
      map.set(def.location, { title: def.title, isFinal: Boolean(def.isFinal) });
    }
    return map;
  }, [state.objectives]);

  // Phones: names counter-scale against the map zoom so they stay readable when it is zoomed out.
  useEffect(() => {
    const svg = svgRef.current;
    const content = phoneMap ? svg?.closest<HTMLElement>('.hub-panzoom-content') : null;
    if (!svg || !content) return;
    const sync = () => {
      const scale = Number(/scale\(([\d.]+)\)/.exec(content.style.transform)?.[1] ?? 1);
      const fit = (max: number) => String(Math.round(Math.min(max, Math.max(1, 1.12 / scale)) * 20) / 20);
      svg.style.setProperty('--fotf-name-k', fit(1.5));
      svg.style.setProperty('--fotf-target-k', fit(2.4));
    };
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(content, { attributes: true, attributeFilter: ['style'] });
    return () => mo.disconnect();
  }, [phoneMap]);

  // On phones legal targets paint last, so their larger hit areas win over their neighbours.
  const drawOrder = phoneMap
    ? [...LOCATION_IDS].sort((a, b) => Number(highlightLocations.has(a)) - Number(highlightLocations.has(b)))
    : LOCATION_IDS;
  const pieceScale = phoneMap ? ' scale(1.15)' : '';
  const badgeFont = phoneMap ? 12.5 : 10;

  const map = (
    <svg
      ref={svgRef}
      className="fotf-board-svg"
      viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}
      role="img"
      aria-label="Middle-earth Map — The Lord of the Rings: Fate of the Fellowship"
    >
      <defs>
        <filter id="fotf-piece-shadow" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="3" stdDeviation="2.8" floodColor="#000000" floodOpacity="0.68" />
        </filter>
        <filter id="fotf-glow-gold" x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#fbbf24" floodOpacity="0.92" />
        </filter>
        <filter id="fotf-glow-crimson" x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#ef4444" floodOpacity="0.9" />
        </filter>
        <marker
          id="fotf-battle-arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="5.5"
          markerHeight="5.5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(220, 38, 38, 0.85)" />
        </marker>
        {state.activeCharacterOrder.map((cid) => (
          <clipPath key={cid} id={`fotf-clip-${cid}`}>
            <circle cx="0" cy="0" r="17" />
          </clipPath>
        ))}
      </defs>

      {/* Painted 90-degree flat relief map of Middle-earth */}
      <image
        href={FOTF_ASSETS.board}
        x={0}
        y={0}
        width={BOARD_W}
        height={BOARD_H}
        preserveAspectRatio="xMidYMid slice"
      />

      {/* Road & Secret Pass Network */}
      <g className="fotf-roads" style={{ pointerEvents: 'none' }}>
        {edges.map(({ from, to, stealth }) => {
          const a = LOCATIONS[from];
          const b = LOCATIONS[to];
          return (
            <g key={`${from}-${to}`}>
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="rgba(22, 16, 10, 0.55)"
                strokeWidth={stealth ? 5.5 : 5}
                strokeLinecap="round"
              />
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={stealth ? '#34d399' : '#f3e1b6'}
                strokeWidth={stealth ? 2.6 : 2.3}
                strokeDasharray={stealth ? '6 5' : 'none'}
                strokeOpacity={stealth ? 0.92 : 0.84}
                strokeLinecap="round"
              />
            </g>
          );
        })}

        {/* Shadow Battle Line directional march arrows */}
        {battleLines.map(({ from, to }) => {
          const a = LOCATIONS[from];
          const b = LOCATIONS[to];
          const mx = a.x + (b.x - a.x) * 0.56;
          const my = a.y + (b.y - a.y) * 0.56;
          const sx = a.x + (b.x - a.x) * 0.36;
          const sy = a.y + (b.y - a.y) * 0.36;
          return (
            <line
              key={`bl-${from}-${to}`}
              x1={sx}
              y1={sy}
              x2={mx}
              y2={my}
              stroke="rgba(239, 68, 68, 0.82)"
              strokeWidth={2.5}
              markerEnd="url(#fotf-battle-arrow)"
            />
          );
        })}
      </g>

      {/* Region Banners + Patrolling Nazgûl & Eye of Sauron */}
      <g className="fotf-regions" style={{ pointerEvents: 'none' }}>
        {REGION_ORDER.map((regId: RegionId) => {
          const reg = REGIONS[regId];
          const nazgulCount = getNazgulCountInRegion(state, regId);
          const hasEye = state.eyeRegion === regId;
          return (
            <g key={regId} transform={`translate(${reg.labelX}, ${reg.labelY})${phoneMap ? ' scale(1.2)' : ''}`}>
              <rect
                x={-68}
                y={-15}
                width={136}
                height={24}
                rx={12}
                fill="rgba(16, 13, 10, 0.72)"
                stroke={hasEye ? '#ef4444' : reg.color}
                strokeWidth={hasEye ? 2 : 1.2}
              />
              <text
                x={0}
                y={1}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fotf-region-label"
                fill={reg.badgeColor}
              >
                {reg.name.toUpperCase()}
              </text>

              {/* Eye of Sauron floating marker */}
              {hasEye && (
                <g transform="translate(80, -2)" filter="url(#fotf-glow-crimson)">
                  <image
                    href={FOTF_ASSETS.minis.eye}
                    x={-20}
                    y={-20}
                    width={40}
                    height={40}
                  />
                </g>
              )}

              {/* Patrolling Nazgûl winged miniatures */}
              {nazgulCount > 0 && (
                <g
                  transform={`translate(${hasEye ? -82 : 82}, -2)`}
                  filter="url(#fotf-piece-shadow)"
                >
                  <image
                    href={FOTF_ASSETS.minis.nazgul}
                    x={-20}
                    y={-20}
                    width={40}
                    height={40}
                  />
                  {nazgulCount > 1 && (
                    <>
                      <circle cx={14} cy={12} r={9} fill="#991b1b" stroke="#fecaca" strokeWidth={1.3} />
                      <text
                        x={14}
                        y={13}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fill="#fff"
                        fontSize={badgeFont}
                        fontWeight={800}
                      >
                        {nazgulCount}
                      </text>
                    </>
                  )}
                </g>
              )}
            </g>
          );
        })}
      </g>

      {/* 24 Interactive Locations with 3D Cutout Miniatures & Hero Portraits */}
      <g className="fotf-locations">
        {drawOrder.map((locId) => {
          const def = LOCATIONS[locId];
          const loc = state.locations[locId];
          const isHighlighted = highlightLocations.has(locId);
          const isFocused = focusedLocationId === locId;
          const isMountDoom = locId === 'mount-doom';
          const objHere = activeObjectiveLocations.get(locId);
          const charsHere = charsByLocation[locId] ?? [];

          return (
            <g
              key={locId}
              transform={`translate(${def.x}, ${def.y})`}
              data-node-hit="true"
              className={`fotf-loc-node${isHighlighted ? ' is-target' : ''}${isFocused ? ' is-focused' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onLocationClick(locId);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onInspectLocation(locId);
              }}
              style={{ cursor: 'pointer' }}
            >
              {phoneMap && (
                <circle
                  className="fotf-loc-hit"
                  cx={0}
                  cy={0}
                  r={isHighlighted ? targetHitRadius(locId, highlightLocations) : 34}
                  fill="transparent"
                />
              )}

              {/* Keyboard focus / Legal target halo */}
              {(isHighlighted || isFocused) && (
                <circle
                  cx={0}
                  cy={0}
                  r={isFocused ? 31 : 27}
                  fill={isHighlighted ? 'rgba(52, 211, 153, 0.22)' : 'rgba(251, 191, 36, 0.16)'}
                  stroke={isFocused ? '#fbbf24' : '#34d399'}
                  strokeWidth={isFocused ? 3.2 : 2.6}
                  strokeDasharray={isHighlighted && !isFocused ? '6 4' : 'none'}
                  filter="url(#fotf-glow-gold)"
                />
              )}

              {/* Base stone medallion */}
              <circle
                cx={0}
                cy={0}
                r={isMountDoom ? 21 : loc.hasHaven || loc.hasShadowStronghold ? 19 : 14}
                fill={
                  isMountDoom
                    ? '#2b0d0a'
                    : loc.hasShadowStronghold
                      ? '#231015'
                      : loc.hasHaven
                        ? '#10242c'
                        : '#261e15'
                }
                stroke={
                  isMountDoom
                    ? '#f97316'
                    : loc.hasShadowStronghold
                      ? '#ef4444'
                      : loc.hasHaven
                        ? '#5eead4'
                        : '#d4b47c'
                }
                strokeWidth={2.2}
                filter="url(#fotf-piece-shadow)"
              />

              {/* Haven Shield / Shadow Stronghold / Mount Doom One Ring emblem */}
              {isMountDoom ? (
                <image
                  href={FOTF_ASSETS.minis.oneRing}
                  x={-16}
                  y={-16}
                  width={32}
                  height={32}
                  style={{ pointerEvents: 'none' }}
                />
              ) : loc.hasHaven ? (
                <image
                  href={FOTF_ASSETS.minis.haven}
                  x={-16}
                  y={-16}
                  width={32}
                  height={32}
                  style={{ pointerEvents: 'none' }}
                />
              ) : loc.hasShadowStronghold ? (
                <image
                  href={FOTF_ASSETS.minis.stronghold}
                  x={-17}
                  y={-17}
                  width={34}
                  height={34}
                  style={{ pointerEvents: 'none' }}
                />
              ) : (
                <circle cx={0} cy={0} r={5} fill="#e8d4a7" style={{ pointerEvents: 'none' }} />
              )}

              {/* Active Objective Golden Star */}
              {objHere && (
                <g transform="translate(17, -18)" style={{ pointerEvents: 'none' }} filter="url(#fotf-glow-gold)">
                  <circle cx={0} cy={0} r={10} fill="#78350f" stroke="#fde047" strokeWidth={1.6} />
                  <text
                    x={0}
                    y={1}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill="#fef08a"
                    fontSize={12}
                    fontWeight={900}
                  >
                    ★
                  </text>
                </g>
              )}

              {/* Location Title Plaque below medallion */}
              <g transform="translate(0, 29)" style={{ pointerEvents: 'none' }}>
                <g className="fotf-loc-plaque">
                  <rect
                    x={-(def.name.length * 3.7 + 10)}
                    y={-9}
                    width={def.name.length * 7.4 + 20}
                    height={17}
                    rx={5}
                    fill="rgba(16, 13, 10, 0.84)"
                    stroke="rgba(214, 179, 108, 0.48)"
                    strokeWidth={0.9}
                  />
                  <text
                    x={0}
                    y={0.5}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="fotf-loc-name"
                  >
                    {def.name}
                  </text>
                </g>
              </g>

              {/* Sculpted 3D Troop Miniatures Cluster (pointer-events: none so clicks hit the location cleanly!) */}
              <g style={{ pointerEvents: 'none' }} filter="url(#fotf-piece-shadow)">
                {loc.friendlyTroops > 0 && (
                  <g transform={`translate(${phoneMap ? -35 : -31}, 4)${pieceScale}`}>
                    <image
                      href={getFactionMiniAsset(loc.friendlyFaction)}
                      x={-16}
                      y={-18}
                      width={32}
                      height={32}
                    />
                    <circle cx={11} cy={9} r={8.5} fill="#0f766e" stroke="#ccfbf1" strokeWidth={1.4} />
                    <text
                      x={11}
                      y={10}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="#fff"
                      fontSize={badgeFont}
                      fontWeight={800}
                    >
                      {loc.friendlyTroops}
                    </text>
                  </g>
                )}

                {loc.shadowTroops > 0 && (
                  <g transform={`translate(${phoneMap ? 35 : 31}, 4)${pieceScale}`}>
                    <image
                      href={FOTF_ASSETS.minis.shadow}
                      x={-16}
                      y={-18}
                      width={32}
                      height={32}
                    />
                    <circle cx={11} cy={9} r={8.5} fill="#991b1b" stroke="#fecaca" strokeWidth={1.4} />
                    <text
                      x={11}
                      y={10}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="#fff"
                      fontSize={badgeFont}
                      fontWeight={800}
                    >
                      {loc.shadowTroops}
                    </text>
                  </g>
                )}
              </g>

              {/* Character Portrait Medallions standing at this location */}
              {charsHere.length > 0 && (
                <g style={{ pointerEvents: 'none' }} filter="url(#fotf-piece-shadow)">
                  {charsHere.map((cid, idx) => {
                    const spread = (idx - (charsHere.length - 1) / 2) * 32;
                    const isSelected = cid === selectedCharacterId;
                    const cDef = CHARACTERS[cid];
                    return (
                      <g
                        key={cid}
                        transform={`translate(${spread}, -34)`}
                        filter={isSelected ? 'url(#fotf-glow-gold)' : undefined}
                      >
                        <circle
                          cx={0}
                          cy={0}
                          r={isSelected ? 19.5 : 17.5}
                          fill="#14100c"
                          stroke={isSelected ? '#fde047' : cDef.accentColor}
                          strokeWidth={isSelected ? 3.2 : 2.2}
                        />
                        <image
                          href={FOTF_ASSETS.portraits[cid]}
                          x={-17}
                          y={-17}
                          width={34}
                          height={34}
                          preserveAspectRatio="xMidYMin slice"
                          clipPath={`url(#fotf-clip-${cid})`}
                        />
                        {cDef.isRingBearer && (
                          <image
                            href={FOTF_ASSETS.minis.oneRing}
                            x={6}
                            y={6}
                            width={16}
                            height={16}
                          />
                        )}
                      </g>
                    );
                  })}
                </g>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );

  if (phoneMap) {
    return (
      <PanZoomStage
        ref={phoneMapRef}
        className="fotf-ph-map"
        contentWidth={BOARD_W}
        contentHeight={BOARD_H}
        bounds={PLACES_BOUNDS}
        focusRect={phoneFocusRect}
        maxScale={2}
      >
        {map}
      </PanZoomStage>
    );
  }

  return (
    <div
      className="fotf-board-viewport"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onWheel={handleWheel}
    >
      {targetingHint && (
        <div className="fotf-board-target-banner" role="status">
          {targetingHint}
        </div>
      )}

      <div className="fotf-camera-controls">
        <button
          type="button"
          className="fotf-cam-btn"
          onClick={() => onZoomChange(Math.min(2.1, Number((zoom + 0.15).toFixed(2))))}
          aria-label="Zoom in map"
          title="Zoom In (+)"
        >
          <Plus size={14} />
        </button>
        <button
          type="button"
          className="fotf-cam-btn"
          onClick={() => onZoomChange(Math.max(0.85, Number((zoom - 0.15).toFixed(2))))}
          aria-label="Zoom out map"
          title="Zoom Out (-)"
        >
          <Minus size={14} />
        </button>
        <button
          type="button"
          className="fotf-cam-btn"
          onClick={handleResetCamera}
          aria-label="Reset camera"
          title="Reset Camera (0)"
        >
          <RotateCcw size={13} />
        </button>
      </div>

      <div
        className="fotf-board-canvas-wrap"
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
        }}
      >
        {map}
      </div>
    </div>
  );
};
