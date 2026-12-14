import React, { useMemo } from 'react';
import { HANSA_ASSETS } from './assets';
import {
  ABILITY_META,
  BONUS_MARKER_META,
  CITIES,
  CITY_BY_ID,
  EAST_WEST_BONUSES,
  PRIVILEGE_META,
  ROUTES,
  TARGET_COMPLETED_CITIES,
  getCityOfficeDefs,
} from './data';
import {
  getCityController,
  getEligibleBonusPlacementRoutes,
  getLargestConnectedNetwork,
  getPlayerById,
  isCityCompleted,
  isRouteCompleteForPlayer,
} from './engine';
import type { HansaState, MovePieceStep, RouteDef } from './types';

export type BoardInteractionMode =
  | 'place'
  | 'displace'
  | 'move'
  | 'claim'
  | 'bonus-extra-post'
  | 'bonus-exchange'
  | 'bonus-move-3'
  | 'inspect';

export interface HansaBoardProps {
  state: HansaState;
  zoom: number;
  mode: BoardInteractionMode;
  canActLocally: boolean;
  localActorId: string | null;
  highlightNetworkPlayerId: string | null;
  /** In 'move' or 'bonus-move-3' mode: currently selected source piece waiting for destination */
  moveSource: { routeId: string; slotIndex: number } | null;
  /** Queued moves in 'move' or 'bonus-move-3' mode */
  stagedMoves: MovePieceStep[];
  onClickRouteSlot: (routeId: string, slotIndex: number) => void;
  onClickClaimRoute: (routeId: string) => void;
  onClickBonusPlacementRoute: (routeId: string) => void;
  onClickCity: (cityId: string) => void;
  onInspectCity: (cityId: string) => void;
}

/** Sample N evenly spaced points along a polyline (with exact per-endpoint city box clearance!) */
function sampleRoutePoints(route: RouteDef, mapVariant: HansaState['mapVariant']): {
  pathD: string;
  slotPoints: Array<{ x: number; y: number }>;
  midPoint: { x: number; y: number };
} {
  const from = CITY_BY_ID[route.from];
  const to = CITY_BY_ID[route.to];
  const pts: Array<[number, number]> = [[from.x, from.y]];
  if (route.waypoints && route.waypoints.length > 0) {
    for (const wp of route.waypoints) pts.push(wp);
  }
  pts.push([to.x, to.y]);

  // Build smooth quadratic/cubic SVG path and dense polyline samples for even spacing
  const dense: Array<{ x: number; y: number }> = [];
  let pathD = '';

  if (pts.length === 2) {
    const [x0, y0] = pts[0];
    const [x1, y1] = pts[1];
    pathD = `M ${x0} ${y0} L ${x1} ${y1}`;
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      dense.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t });
    }
  } else if (pts.length === 3) {
    const [x0, y0] = pts[0];
    const [cx, cy] = pts[1];
    const [x1, y1] = pts[2];
    pathD = `M ${x0} ${y0} Q ${cx} ${cy} ${x1} ${y1}`;
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const mt = 1 - t;
      dense.push({
        x: mt * mt * x0 + 2 * mt * t * cx + t * t * x1,
        y: mt * mt * y0 + 2 * mt * t * cy + t * t * y1,
      });
    }
  } else {
    // 4 points -> cubic bezier
    const [x0, y0] = pts[0];
    const [c1x, c1y] = pts[1];
    const [c2x, c2y] = pts[2];
    const [x1, y1] = pts[3];
    pathD = `M ${x0} ${y0} C ${c1x} ${c1y} ${c2x} ${c2y} ${x1} ${y1}`;
    for (let i = 0; i <= 80; i++) {
      const t = i / 80;
      const mt = 1 - t;
      dense.push({
        x: mt * mt * mt * x0 + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * x1,
        y: mt * mt * mt * y0 + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * y1,
      });
    }
  }

  // Compute cumulative arc length
  const cumLen: number[] = [0];
  for (let i = 1; i < dense.length; i++) {
    const dx = dense[i].x - dense[i - 1].x;
    const dy = dense[i].y - dense[i - 1].y;
    cumLen.push(cumLen[i - 1] + Math.hypot(dx, dy));
  }
  const totalLen = cumLen[cumLen.length - 1] || 1;

  const sampleAtDist = (dist: number) => {
    const target = Math.max(0, Math.min(totalLen, dist));
    for (let i = 1; i < cumLen.length; i++) {
      if (cumLen[i] >= target) {
        const seg = cumLen[i] - cumLen[i - 1] || 1;
        const localT = (target - cumLen[i - 1]) / seg;
        return {
          x: dense[i - 1].x + (dense[i].x - dense[i - 1].x) * localT,
          y: dense[i - 1].y + (dense[i].y - dense[i - 1].y) * localT,
        };
      }
    }
    return dense[dense.length - 1];
  };

  // Directional bounding-box clearance for each endpoint city (+ upgrade scroll on right side!)
  const cityClearance = (city: typeof from, nextPt: { x: number; y: number }) => {
    const defs = getCityOfficeDefs(city, mapVariant);
    const totalSlotsW = defs.length * 24 + Math.max(0, defs.length - 1) * 3;
    const boxW = Math.max(66, totalSlotsW + 14);
    const dx = nextPt.x - city.x;
    const dy = nextPt.y - city.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const rightHalf = boxW / 2 + (city.upgradeTrack ? 34 : 6) + 16;
    const leftHalf = boxW / 2 + 18;
    const topHalf = 42;
    const botHalf = 42;
    const rx = ux >= 0 ? rightHalf : leftHalf;
    const ry = uy >= 0 ? botHalf : topHalf;
    const tx = Math.abs(ux) > 0.01 ? rx / Math.abs(ux) : 999;
    const ty = Math.abs(uy) > 0.01 ? ry / Math.abs(uy) : 999;
    return Math.min(Math.min(tx, ty), totalLen * 0.36);
  };

  const startDist = cityClearance(from, dense[Math.min(8, dense.length - 1)]);
  const endDist = totalLen - cityClearance(to, dense[Math.max(0, dense.length - 9)]);
  const safeStart = Math.min(startDist, totalLen * 0.38);
  const safeEnd = Math.max(endDist, safeStart + 24);

  const slotPoints: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < route.spaces; i++) {
    const dist =
      route.spaces === 1
        ? (safeStart + safeEnd) / 2
        : safeStart + (i / (route.spaces - 1)) * (safeEnd - safeStart);
    slotPoints.push(sampleAtDist(dist));
  }

  return {
    pathD,
    slotPoints,
    midPoint: sampleAtDist((safeStart + safeEnd) / 2),
  };
}

export const HansaBoard: React.FC<HansaBoardProps> = ({
  state,
  zoom,
  mode,
  canActLocally,
  localActorId,
  highlightNetworkPlayerId,
  moveSource,
  stagedMoves,
  onClickRouteSlot,
  onClickClaimRoute,
  onClickBonusPlacementRoute,
  onClickCity,
  onInspectCity,
}) => {
  const routeGeoms = useMemo(() => {
    const map: Record<string, ReturnType<typeof sampleRoutePoints>> = {};
    for (const r of ROUTES) {
      map[r.id] = sampleRoutePoints(r, state.mapVariant);
    }
    return map;
  }, [state.mapVariant]);

  const networkHighlightSet = useMemo(() => {
    if (!highlightNetworkPlayerId) return null;
    const net = getLargestConnectedNetwork(state, highlightNetworkPlayerId);
    return new Set(net.cityIds);
  }, [state, highlightNetworkPlayerId]);

  const relocatePrompt =
    state.pendingPrompt?.kind === 'displace-relocate' ? state.pendingPrompt : null;
  const bonusPlacePrompt =
    state.pendingPrompt?.kind === 'place-replacement-bonus' ? state.pendingPrompt : null;

  const eligibleBonusRoutes = useMemo(
    () => (bonusPlacePrompt ? new Set(getEligibleBonusPlacementRoutes(state)) : null),
    [state, bonusPlacePrompt]
  );

  const stagedFromKeys = useMemo(
    () => new Set(stagedMoves.map((m) => `${m.fromRouteId}:${m.fromSlotIndex}`)),
    [stagedMoves]
  );
  const stagedToKeys = useMemo(
    () => new Set(stagedMoves.map((m) => `${m.toRouteId}:${m.toSlotIndex}`)),
    [stagedMoves]
  );

  return (
    <div className="ht-board-stage">
      <div
        className="ht-board-zoom-frame"
        style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
      >
        <svg
          className="ht-board-svg"
          viewBox="0 0 1400 933"
          role="img"
          aria-label="Hansa Teutonica Big Box Map of Northern Germany"
        >
          <defs>
            <filter id="ht-piece-3d" x="-35%" y="-35%" width="170%" height="170%">
              <feDropShadow dx="0" dy="2.5" stdDeviation="2.1" floodColor="#140c05" floodOpacity="0.72" />
            </filter>
            <filter id="ht-city-shadow" x="-20%" y="-20%" width="140%" height="145%">
              <feDropShadow dx="0" dy="2" stdDeviation="2.6" floodColor="#1b1106" floodOpacity="0.55" />
            </filter>
            <filter id="ht-glow-emerald" x="-50%" y="-50%" width="200%" height="200%">
              <feDropShadow dx="0" dy="0" stdDeviation="4.5" floodColor="#34d399" floodOpacity="0.96" />
            </filter>
            <filter id="ht-glow-gold" x="-50%" y="-50%" width="200%" height="200%">
              <feDropShadow dx="0" dy="0" stdDeviation="4.5" floodColor="#fbbf24" floodOpacity="0.98" />
            </filter>
            <filter id="ht-glow-crimson" x="-50%" y="-50%" width="200%" height="200%">
              <feDropShadow dx="0" dy="0" stdDeviation="4.5" floodColor="#f87171" floodOpacity="0.95" />
            </filter>
          </defs>

          {/* 1. Authentic 90° flat medieval parchment map of Northern Germany */}
          <image
            href={HANSA_ASSETS.board}
            x={0}
            y={0}
            width={1400}
            height={933}
            preserveAspectRatio="none"
          />

          {/* 2. Integrated Completed Cities Counter Scroll (Top-Left Parchment Banner) */}
          <g className="ht-completed-scroll" transform="translate(86, 56)" filter="url(#ht-city-shadow)">
            <rect
              x={0}
              y={0}
              width={294}
              height={42}
              rx={8}
              fill="#f3e5c7"
              stroke="#6e4b23"
              strokeWidth={2}
            />
            <text x={11} y={15} className="ht-scroll-kicker">
              COMPLETED CITIES ({state.completedCitiesCount}/{TARGET_COMPLETED_CITIES})
            </text>
            {Array.from({ length: 11 }, (_, idx) => {
              const cx = 14 + idx * 25.2;
              const isCurrent = idx === Math.min(state.completedCitiesCount, 10);
              const isDone = idx < state.completedCitiesCount;
              return (
                <g key={idx} transform={`translate(${cx}, 21)`}>
                  <rect
                    x={0}
                    y={0}
                    width={21}
                    height={16}
                    rx={3}
                    fill={
                      idx === 10
                        ? '#231a12'
                        : isCurrent
                        ? '#b83227'
                        : isDone
                        ? '#caa262'
                        : '#e6d3ae'
                    }
                    stroke="#63421e"
                    strokeWidth={1.1}
                  />
                  <text
                    x={10.5}
                    y={11.5}
                    textAnchor="middle"
                    fontSize={9.5}
                    fontWeight={800}
                    fill={idx === 10 || isCurrent ? '#fff7e6' : '#3d2812'}
                  >
                    {idx}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Map Variant Pill beside Completed Cities */}
          <g transform="translate(392, 62)" filter="url(#ht-city-shadow)">
            <rect
              x={0}
              y={0}
              width={116}
              height={30}
              rx={6}
              fill="#f0e1c0"
              stroke="#6e4b23"
              strokeWidth={1.6}
            />
            <text x={58} y={19} textAnchor="middle" fontSize={11} fontWeight={800} fill="#3d2710">
              {state.mapVariant === 'tight-3' ? '3-PLAYER MAP' : '4–5 PLAYER MAP'}
            </text>
          </g>

          {/* 3. East-West Trade Route Plaque (Arnheim <-> Stendal 7 / 4 / 2 PP) */}
          <g transform="translate(238, 434)" filter="url(#ht-city-shadow)">
            <rect
              x={0}
              y={0}
              width={92}
              height={46}
              rx={7}
              fill="#9e2420"
              stroke="#e5bd6c"
              strokeWidth={1.8}
            />
            <text x={46} y={13} textAnchor="middle" fontSize={8.2} fontWeight={900} fill="#fde9b8">
              EAST ↔ WEST
            </text>
            {EAST_WEST_BONUSES.map((pts, idx) => {
              const winnerId = state.eastWestWinners[idx];
              const winner = winnerId ? getPlayerById(state, winnerId) : null;
              const cx = 18 + idx * 28;
              return (
                <g key={pts} transform={`translate(${cx}, 31)`}>
                  <circle
                    cx={0}
                    cy={0}
                    r={10.5}
                    fill={winner ? winner.colorHex : '#f5e6c4'}
                    stroke="#3d1e0e"
                    strokeWidth={1.3}
                  />
                  <text
                    x={0}
                    y={3.5}
                    textAnchor="middle"
                    fontSize={9.5}
                    fontWeight={900}
                    fill={winner ? '#fffdf5' : '#4a2910'}
                  >
                    {pts}
                  </text>
                </g>
              );
            })}
          </g>

          {/* 4. Coellen Special Merchant Scoring Scroll (7 White, 8 Orange, 9 Pink, 11 Black) */}
          <g transform="translate(232, 742)" filter="url(#ht-city-shadow)">
            <rect
              x={0}
              y={0}
              width={220}
              height={62}
              rx={9}
              fill="#f3df9b"
              stroke="#7a4f1b"
              strokeWidth={2}
            />
            <text x={110} y={14} textAnchor="middle" fontSize={8.8} fontWeight={900} fill="#4a2b0d">
              COELLEN MERCHANT BONUS (VIA WARBURG)
            </text>
            {state.coellenSlots.map((cs, idx) => {
              const cx = 30 + idx * 53;
              const pMeta = PRIVILEGE_META[cs.privilege];
              const occ = cs.occupantPlayerId ? getPlayerById(state, cs.occupantPlayerId) : null;
              return (
                <g key={cs.index} transform={`translate(${cx}, 38)`}>
                  <circle
                    cx={0}
                    cy={0}
                    r={17}
                    fill={pMeta.fill}
                    stroke={pMeta.stroke}
                    strokeWidth={2.2}
                  />
                  {occ ? (
                    <image
                      href={HANSA_ASSETS.discs[occ.colorId]}
                      x={-15}
                      y={-15}
                      width={30}
                      height={30}
                      filter="url(#ht-piece-3d)"
                    />
                  ) : (
                    <text
                      x={0}
                      y={4.5}
                      textAnchor="middle"
                      fontSize={12.5}
                      fontWeight={900}
                      fill={pMeta.text}
                    >
                      {cs.vp}
                    </text>
                  )}
                </g>
              );
            })}
          </g>

          {/* 5. Trade Roads (Curved Illuminated Parchment Paths) */}
          <g className="ht-routes-layer">
            {ROUTES.map((route) => {
              const geom = routeGeoms[route.id];
              const isClaimable =
                canActLocally &&
                !state.pendingPrompt &&
                localActorId !== null &&
                isRouteCompleteForPlayer(state, route.id, localActorId);
              const isNetworkEdge =
                networkHighlightSet !== null &&
                networkHighlightSet.has(route.from) &&
                networkHighlightSet.has(route.to);
              const isRelocateAllowed =
                canActLocally &&
                relocatePrompt !== null &&
                relocatePrompt.allowedRouteIds.includes(route.id);
              const isBonusPlacementTarget =
                canActLocally &&
                bonusPlacePrompt !== null &&
                eligibleBonusRoutes?.has(route.id);

              return (
                <g key={route.id}>
                  {/* Outer inked road edge */}
                  <path
                    d={geom.pathD}
                    fill="none"
                    stroke={
                      isClaimable
                        ? '#10b981'
                        : isRelocateAllowed || isBonusPlacementTarget
                        ? '#f59e0b'
                        : isNetworkEdge
                        ? '#fbbf24'
                        : '#4f3820'
                    }
                    strokeWidth={isClaimable || isRelocateAllowed || isBonusPlacementTarget || isNetworkEdge ? 13 : 10}
                    strokeLinecap="round"
                    filter={
                      isClaimable
                        ? 'url(#ht-glow-emerald)'
                        : isRelocateAllowed || isBonusPlacementTarget
                        ? 'url(#ht-glow-gold)'
                        : undefined
                    }
                  />
                  {/* Inner cream road surface */}
                  <path
                    d={geom.pathD}
                    fill="none"
                    stroke={isClaimable ? '#d1fae5' : '#f4e8cd'}
                    strokeWidth={6.2}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}
          </g>

          {/* 7. All 27 Medieval Hanseatic Cities (Offices, Privilege Gates, Upgrade Scrolls, Annexes) */}
          <g className="ht-cities-layer">
            {CITIES.map((city) => {
              const defs = getCityOfficeDefs(city, state.mapVariant);
              const occupants = state.cityOffices[city.id] ?? [];
              const annexes = state.cityAnnexes[city.id] ?? [];
              const controllerId = getCityController(state, city.id);
              const controller = controllerId ? getPlayerById(state, controllerId) : null;
              const completed = isCityCompleted(state, city.id);
              const inHighlightNet = networkHighlightSet?.has(city.id) ?? false;

              const slotW = 24;
              const slotGap = 3;
              const totalSlotsW = defs.length * slotW + Math.max(0, defs.length - 1) * slotGap;
              const boxW = Math.max(66, totalSlotsW + 14);
              const boxH = 44;

              const isBonusCityTarget =
                canActLocally &&
                !state.pendingPrompt &&
                (mode === 'bonus-extra-post' ||
                  (mode === 'bonus-exchange' &&
                    occupants.filter(Boolean).length >= 2 &&
                    occupants.some(
                      (o, i) =>
                        o &&
                        occupants[i + 1] &&
                        (o.ownerId === localActorId || occupants[i + 1]!.ownerId === localActorId)
                    )));

              const bannerFill = city.isEastWest
                ? '#9e2420'
                : city.upgradeTrack || city.isCoellen
                ? '#c99728'
                : '#efe2c5';
              const bannerText =
                city.isEastWest ? '#fff7e6' : city.upgradeTrack || city.isCoellen ? '#261706' : '#2e1d0d';

              return (
                <g
                  key={city.id}
                  transform={`translate(${city.x}, ${city.y})`}
                  className="ht-clickable"
                  onClick={() => {
                    if (isBonusCityTarget) onClickCity(city.id);
                    else onInspectCity(city.id);
                  }}
                >
                  {/* Network highlight halo */}
                  {(inHighlightNet || isBonusCityTarget) && (
                    <rect
                      x={-boxW / 2 - 5}
                      y={-boxH / 2 - 12}
                      width={boxW + 10}
                      height={boxH + 26}
                      rx={10}
                      fill={isBonusCityTarget ? 'rgba(16, 185, 129, 0.22)' : 'rgba(251, 191, 36, 0.22)'}
                      stroke={isBonusCityTarget ? '#34d399' : '#fbbf24'}
                      strokeWidth={2.4}
                      filter={isBonusCityTarget ? 'url(#ht-glow-emerald)' : 'url(#ht-glow-gold)'}
                    />
                  )}

                  {/* Medieval city facade box */}
                  <g filter="url(#ht-city-shadow)">
                    <rect
                      x={-boxW / 2}
                      y={-boxH / 2 - 6}
                      width={boxW}
                      height={boxH}
                      rx={6}
                      fill={completed ? '#d6c198' : '#efe3c8'}
                      stroke={controller ? controller.colorHex : '#573c20'}
                      strokeWidth={controller ? 2.6 : 1.8}
                    />

                    {/* Office Slots (Left -> Right; Square = Trader Cube, Round = Merchant Disc) */}
                    {defs.map((slotDef, idx) => {
                      const sx = -totalSlotsW / 2 + idx * (slotW + slotGap) + slotW / 2;
                      const sy = -7;
                      const pMeta = PRIVILEGE_META[slotDef.privilege];
                      const occ = occupants[idx];
                      const occPlayer = occ ? getPlayerById(state, occ.ownerId) : null;

                      return (
                        <g key={slotDef.slotIndex} transform={`translate(${sx}, ${sy})`}>
                          {slotDef.pieceType === 'merchant' ? (
                            <circle
                              cx={0}
                              cy={0}
                              r={10.5}
                              fill={pMeta.fill}
                              stroke={pMeta.stroke}
                              strokeWidth={1.8}
                            />
                          ) : (
                            <rect
                              x={-10}
                              y={-10}
                              width={20}
                              height={20}
                              rx={2.5}
                              fill={pMeta.fill}
                              stroke={pMeta.stroke}
                              strokeWidth={1.8}
                            />
                          )}

                          {/* Corner City (1) PP bonus badge on empty leftmost slot */}
                          {!occ && slotDef.firstOfficeVp && (
                            <text
                              x={0}
                              y={3.5}
                              textAnchor="middle"
                              fontSize={9.5}
                              fontWeight={900}
                              fill={pMeta.text}
                            >
                              +1
                            </text>
                          )}

                          {/* Physical 3D piece occupying the office */}
                          {occ && occPlayer && (
                            <image
                              href={
                                occ.pieceType === 'merchant'
                                  ? HANSA_ASSETS.discs[occPlayer.colorId]
                                  : HANSA_ASSETS.cubes[occPlayer.colorId]
                              }
                              x={-11.5}
                              y={-11.5}
                              width={23}
                              height={23}
                              filter="url(#ht-piece-3d)"
                              pointerEvents="none"
                            />
                          )}
                        </g>
                      );
                    })}

                    {/* City Name Ribbon */}
                    <rect
                      x={-boxW / 2 - 4}
                      y={10}
                      width={boxW + 8}
                      height={17}
                      rx={4}
                      fill={bannerFill}
                      stroke="#4a2e12"
                      strokeWidth={1.3}
                    />
                    <text
                      x={0}
                      y={21.5}
                      textAnchor="middle"
                      fontSize={9.8}
                      fontWeight={900}
                      fill={bannerText}
                      letterSpacing="0.2px"
                    >
                      {city.name}
                    </text>

                    {/* Controller crest dot on top-left corner */}
                    {controller && (
                      <g transform={`translate(${-boxW / 2 + 2}, ${-boxH / 2 - 6})`} pointerEvents="none">
                        <circle r={6.5} fill={controller.colorHex} stroke="#fff8e7" strokeWidth={1.5} />
                        <text x={0} y={2.8} textAnchor="middle" fontSize={7.5} fontWeight={900} fill="#fff">
                          ★
                        </text>
                      </g>
                    )}

                    {/* Upgrade City Golden Scroll Emblem beside city */}
                    {city.upgradeTrack && (
                      <g
                        transform={`translate(${boxW / 2 + 16}, ${-8})`}
                        pointerEvents="none"
                        filter="url(#ht-city-shadow)"
                      >
                        <rect
                          x={-15}
                          y={-17}
                          width={30}
                          height={34}
                          rx={6}
                          fill="#f6dc8a"
                          stroke="#7b5016"
                          strokeWidth={1.5}
                        />
                        <image
                          href={HANSA_ASSETS.trackIcon(city.upgradeTrack)}
                          x={-11}
                          y={-14}
                          width={22}
                          height={22}
                        />
                        <text
                          x={0}
                          y={14}
                          textAnchor="middle"
                          fontSize={6.4}
                          fontWeight={900}
                          fill="#3e2308"
                        >
                          {ABILITY_META[city.upgradeTrack].shortName.split(' ')[0].toUpperCase()}
                        </text>
                      </g>
                    )}

                    {/* Additional Trading Post Annexes outside the city */}
                    {annexes.length > 0 && (
                      <g transform={`translate(${-boxW / 2 - 14}, ${-8})`} pointerEvents="none">
                        {annexes.map((anx, aIdx) => {
                          const p = getPlayerById(state, anx.ownerId);
                          return (
                            <g key={anx.markerId} transform={`translate(${-aIdx * 16}, 0)`}>
                              <circle r={11} fill="#f3df9b" stroke="#7a4f1b" strokeWidth={1.4} />
                              <image
                                href={
                                  anx.pieceType === 'merchant'
                                    ? HANSA_ASSETS.discs[p.colorId]
                                    : HANSA_ASSETS.cubes[p.colorId]
                                }
                                x={-10}
                                y={-10}
                                width={20}
                                height={20}
                                filter="url(#ht-piece-3d)"
                              />
                            </g>
                          );
                        })}
                      </g>
                    )}
                  </g>
                </g>
              );
            })}
          </g>

          {/* 6. Route Space Houses & 3D Wooden Pieces */}
          <g className="ht-route-slots-layer">
            {ROUTES.map((route) => {
              const geom = routeGeoms[route.id];
              const slots = state.routeSpaces[route.id] ?? [];
              const isRelocateRoute =
                canActLocally &&
                relocatePrompt !== null &&
                relocatePrompt.allowedRouteIds.includes(route.id);
              const isClaimable =
                canActLocally &&
                !state.pendingPrompt &&
                localActorId !== null &&
                isRouteCompleteForPlayer(state, route.id, localActorId);

              return (
                <g key={`slots-${route.id}`}>
                  {geom.slotPoints.map((pt, sIdx) => {
                    const piece = slots[sIdx];
                    const pieceOwner = piece ? getPlayerById(state, piece.ownerId) : null;
                    const slotKey = `${route.id}:${sIdx}`;
                    const isStagedFrom = stagedFromKeys.has(slotKey);
                    const isStagedTo = stagedToKeys.has(slotKey);
                    const isSelectedMoveSrc =
                      moveSource?.routeId === route.id && moveSource?.slotIndex === sIdx;

                    // Determine clickability
                    let highlight: 'none' | 'emerald' | 'gold' | 'crimson' = 'none';
                    let clickable = false;

                    if (canActLocally) {
                      if (relocatePrompt) {
                        if (isRelocateRoute && !piece) {
                          clickable = true;
                          highlight = 'gold';
                        }
                      } else if (bonusPlacePrompt) {
                        clickable = false;
                      } else if (!state.pendingPrompt && localActorId) {
                        if (mode === 'place' && !piece && state.actionsRemaining > 0) {
                          clickable = true;
                          highlight = 'emerald';
                        } else if (
                          mode === 'displace' &&
                          piece &&
                          piece.ownerId !== localActorId &&
                          state.actionsRemaining > 0
                        ) {
                          clickable = true;
                          highlight = 'crimson';
                        } else if (mode === 'move' && state.actionsRemaining > 0) {
                          if (!moveSource) {
                            if (piece && piece.ownerId === localActorId && !isStagedFrom) {
                              clickable = true;
                              highlight = 'gold';
                            }
                          } else {
                            if (!piece && !isStagedTo) {
                              clickable = true;
                              highlight = 'emerald';
                            } else if (isSelectedMoveSrc) {
                              clickable = true;
                              highlight = 'gold';
                            }
                          }
                        } else if (mode === 'bonus-move-3') {
                          if (!moveSource) {
                            if (piece && piece.ownerId !== localActorId && !isStagedFrom) {
                              clickable = true;
                              highlight = 'crimson';
                            }
                          } else {
                            if (!piece && !isStagedTo) {
                              clickable = true;
                              highlight = 'emerald';
                            } else if (isSelectedMoveSrc) {
                              clickable = true;
                              highlight = 'gold';
                            }
                          }
                        } else if (mode === 'claim' && isClaimable) {
                          clickable = true;
                          highlight = 'emerald';
                        }
                      }
                    }

                    const handleClick = () => {
                      if (mode === 'claim' && isClaimable && !state.pendingPrompt) {
                        onClickClaimRoute(route.id);
                      } else if (clickable) {
                        onClickRouteSlot(route.id, sIdx);
                      }
                    };

                    return (
                      <g
                        key={slotKey}
                        transform={`translate(${pt.x}, ${pt.y})`}
                        className={clickable ? 'ht-clickable' : undefined}
                        onClick={clickable ? handleClick : undefined}
                      >
                        {/* Invisible hit circle for easy clicking */}
                        <circle r={17} fill="transparent" />

                        {/* Stone roadside trading house socket */}
                        <path
                          d="M -12 -3 L 0 -13 L 12 -3 L 12 11 L -12 11 Z"
                          fill={
                            isSelectedMoveSrc
                              ? '#fef08a'
                              : isStagedTo
                              ? '#bbf7d0'
                              : highlight === 'gold'
                              ? '#fde68a'
                              : highlight === 'emerald'
                              ? '#d1fae5'
                              : highlight === 'crimson'
                              ? '#fecaca'
                              : '#dfd0b2'
                          }
                          stroke={
                            isSelectedMoveSrc
                              ? '#d97706'
                              : highlight === 'emerald'
                              ? '#059669'
                              : highlight === 'crimson'
                              ? '#dc2626'
                              : highlight === 'gold'
                              ? '#d97706'
                              : '#573c20'
                          }
                          strokeWidth={clickable || isSelectedMoveSrc ? 2.2 : 1.4}
                          filter={
                            highlight === 'emerald'
                              ? 'url(#ht-glow-emerald)'
                              : highlight === 'gold' || isSelectedMoveSrc
                              ? 'url(#ht-glow-gold)'
                              : highlight === 'crimson'
                              ? 'url(#ht-glow-crimson)'
                              : undefined
                          }
                        />

                        {/* Physical 3D Wooden Trader Cube or Merchant Disc */}
                        {piece && pieceOwner && (
                          <g
                            pointerEvents="none"
                            opacity={isStagedFrom ? 0.35 : 1}
                            filter="url(#ht-piece-3d)"
                          >
                            <image
                              href={
                                piece.pieceType === 'merchant'
                                  ? HANSA_ASSETS.discs[pieceOwner.colorId]
                                  : HANSA_ASSETS.cubes[pieceOwner.colorId]
                              }
                              x={-13}
                              y={-13}
                              width={26}
                              height={26}
                            />
                          </g>
                        )}

                        {/* Displace extra cost hint badge */}
                        {mode === 'displace' && clickable && piece && (
                          <g transform="translate(11, -11)" pointerEvents="none">
                            <circle r={7.5} fill="#991b1b" stroke="#fde68a" strokeWidth={1.1} />
                            <text
                              x={0}
                              y={3}
                              textAnchor="middle"
                              fontSize={8.5}
                              fontWeight={900}
                              fill="#fff"
                            >
                              -{piece.pieceType === 'merchant' ? 2 : 1}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}

                  {/* Claim Route pill button directly on completed routes! */}
                  {isClaimable && (
                    <g
                      transform={`translate(${geom.midPoint.x}, ${geom.midPoint.y - 24})`}
                      className="ht-clickable"
                      onClick={() => onClickClaimRoute(route.id)}
                      filter="url(#ht-glow-emerald)"
                    >
                      <rect
                        x={-31}
                        y={-11}
                        width={62}
                        height={21}
                        rx={10}
                        fill="#065f46"
                        stroke="#6ee7b7"
                        strokeWidth={1.7}
                      />
                      <text
                        x={0}
                        y={3.5}
                        textAnchor="middle"
                        fontSize={9.2}
                        fontWeight={900}
                        fill="#ecfdf5"
                      >
                        CLAIM ★
                      </text>
                    </g>
                  )}

                  {/* Replacement Bonus Marker placement target pill */}
                  {canActLocally &&
                    bonusPlacePrompt &&
                    eligibleBonusRoutes?.has(route.id) && (
                      <g
                        transform={`translate(${geom.midPoint.x}, ${geom.midPoint.y - 24})`}
                        className="ht-clickable"
                        onClick={() => onClickBonusPlacementRoute(route.id)}
                        filter="url(#ht-glow-gold)"
                      >
                        <rect
                          x={-38}
                          y={-11}
                          width={76}
                          height={22}
                          rx={11}
                          fill="#92400e"
                          stroke="#fde047"
                          strokeWidth={1.8}
                        />
                        <text
                          x={0}
                          y={3.5}
                          textAnchor="middle"
                          fontSize={8.8}
                          fontWeight={900}
                          fill="#fef9c3"
                        >
                          + BONUS
                        </text>
                      </g>
                    )}

                  {/* Physical Bonus Marker Medallion resting beside route */}
                  {state.routeBonusMarkers[route.id] && (
                    <g
                      transform={`translate(${geom.midPoint.x + 24}, ${geom.midPoint.y - 19})`}
                      pointerEvents="none"
                      filter="url(#ht-piece-3d)"
                    >
                      <image
                        href={
                          state.routeBonusMarkers[route.id]!.gold
                            ? HANSA_ASSETS.tokens.bonusGold
                            : HANSA_ASSETS.tokens.bonusNormal
                        }
                        x={-16}
                        y={-16}
                        width={32}
                        height={32}
                      />
                      <rect
                        x={-30}
                        y={13}
                        width={60}
                        height={13}
                        rx={4}
                        fill="rgba(26, 18, 10, 0.88)"
                        stroke="#d8b062"
                        strokeWidth={0.8}
                      />
                      <text
                        x={0}
                        y={22}
                        textAnchor="middle"
                        fontSize={7.3}
                        fontWeight={800}
                        fill="#fdecc4"
                      >
                        {BONUS_MARKER_META[state.routeBonusMarkers[route.id]!.kind].shortTitle}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>

        </svg>
      </div>
    </div>
  );
};
