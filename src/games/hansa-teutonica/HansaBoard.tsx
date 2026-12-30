import React, { memo } from 'react';
import { HANSA_ASSETS } from './assets';
import { ABILITY_META, BONUS_MARKER_META, CITIES, EAST_WEST_BONUSES, PRIVILEGE_META, ROUTES, TARGET_COMPLETED_CITIES, getCityOfficeDefs } from './data';
import { getCityController, getPlayerById, isCityCompleted } from './engine';
import {
  COELLEN, EAST_WEST, FULL_CITIES, MAP, PILL, PLUS, TICKET, coellenSpot, extraOfficeSpot, houseKey, mapShape,
  type House, type MapHit, type Picking, type Spot, type Targets, type Tone,
} from './map';
import type { BonusMarker, HansaPlayer, HansaState, PieceType, PlayerColorId } from './types';

const HOUSE = 'M -12 -3 L 0 -13 L 12 -3 L 12 11 L -12 11 Z';
const HOUSE_COLORS: Record<Tone | 'none', { fill: string; stroke: string }> = {
  none: { fill: '#dfd0b2', stroke: '#573c20' },
  go: { fill: '#d1fae5', stroke: '#059669' },
  gold: { fill: '#fde68a', stroke: '#d97706' },
  push: { fill: '#fecaca', stroke: '#dc2626' },
};

export const pieceImage = (type: PieceType, color: PlayerColorId): string => (type === 'merchant' ? HANSA_ASSETS.discs : HANSA_ASSETS.cubes)[color];

/** A cube or a disc on the map. It keeps its `id` wherever it goes. */
export interface DrawnPiece extends Spot { id: string; image: string; size: number; ownerId: string; /** It waits for a new place. */ waits?: boolean }

/** Every piece on the map, also those that are just between two places. */
export function drawnPieces(state: HansaState): DrawnPiece[] {
  const { roads, cities } = mapShape(state.mapVariant);
  const out: DrawnPiece[] = [];
  const add = (id: string, { x, y }: Spot, size: number, ownerId: string, type: PieceType, waits?: boolean) => {
    out.push({ id, x, y, size, ownerId, image: pieceImage(type, getPlayerById(state, ownerId).colorId), waits });
  };
  for (const { id } of ROUTES) {
    state.routeSpaces[id].forEach((piece, i) => { if (piece) add(piece.id ?? `${id}:${i}`, roads[id].houses[i], 27 * roads[id].scale, piece.ownerId, piece.pieceType); });
  }
  for (const city of CITIES) {
    const shape = cities[city.id];
    state.cityOffices[city.id].forEach((piece, i) => { if (piece) add(piece.id ?? `office-${city.id}:${i}`, shape.offices[i], 24, piece.ownerId, piece.pieceType); });
    state.cityAnnexes[city.id].forEach((piece, i) => add(piece.id ?? `extra-${piece.markerId}`, extraOfficeSpot(city, shape, i), 21, piece.ownerId, piece.pieceType));
  }
  for (const place of state.coellenSlots) if (place.occupantPlayerId) add(place.pieceId ?? `coellen-${place.index}`, coellenSpot(place.index), 29, place.occupantPlayerId, 'merchant');

  const prompt = state.pendingPrompt;
  if (prompt?.kind === 'claim-route-reward') {
    // Until the choice is made, the pieces are still seen on their road.
    const road = roads[prompt.routeId];
    prompt.routePieces.forEach((type, i) => add(prompt.routePieceIds?.[i] ?? `${prompt.routeId}:${i}`, road.houses[i], 27 * road.scale, prompt.playerId, type));
  } else if (prompt?.kind === 'displace-relocate') {
    const road = roads[prompt.originRouteId];
    const house = road.houses[prompt.originSlotIndex ?? 0];
    prompt.remainingPieces.forEach((type, i) => add(prompt.remainingIds?.[i] ?? `waits-${i}`, { x: house.x + (i - (prompt.remainingPieces.length - 1) / 2) * 32, y: house.y - 32 * road.scale }, 32, prompt.displacedPlayerId, type, true));
  }
  return out;
}

/** Something that has just changed, marked for a while in the color of whoever did it. */
export interface Ring extends Spot { key: string; r: number; color: string }

const Ticket: React.FC<{ marker: Pick<BonusMarker, 'kind' | 'gold'> }> = ({ marker }) => {
  const [first, second] = BONUS_MARKER_META[marker.kind].title.split(' ');
  return (
    <>
      <rect x={-TICKET.width / 2 + 10} y={-TICKET.height / 2 + 1} width={TICKET.width - 10} height={TICKET.height - 2} rx={7} fill="#241a10" stroke="#d8b062" strokeWidth={1.4} />
      <image href={marker.gold ? HANSA_ASSETS.tokens.bonusGold : HANSA_ASSETS.tokens.bonusNormal} x={-TICKET.width / 2 - 3} y={-18} width={36} height={36} />
      <text className="ht-ticket-text" x={17} y={-2.5} textAnchor="middle">{first}</text>
      <text className="ht-ticket-text" x={17} y={12.5} textAnchor="middle">{second}</text>
    </>
  );
};

export interface HansaBoardProps {
  ref: React.Ref<SVGSVGElement>;
  state: HansaState;
  targets: Targets;
  picking: Picking;
  /** Chosen, and waiting for a yes. */
  picked: MapHit | null;
  /** What would go there. */
  ghost: { type: PieceType; color: PlayerColorId } | null;
  /** Cities whose offices hang together, to show them. */
  network: ReadonlySet<string> | null;
  networkColor: string;
  rings: readonly Ring[];
  /** Pieces that have just left the map. */
  leaving: readonly DrawnPiece[];
  /** Shadows are drawn anew at every step of a zoom, and a phone feels that. */
  shadows: boolean;
  onClick: (e: React.MouseEvent<SVGSVGElement>) => void;
}

/** The map of northern Germany, with everything that is on it. */
export const HansaBoard = memo(function HansaBoard({ ref, state, targets, picking, picked, ghost, network, networkColor, rings, leaving, shadows, onClick }: HansaBoardProps) {
  const shape = mapShape(state.mapVariant);
  const prompt = state.pendingPrompt;
  const player = (id: string): HansaPlayer => getPlayerById(state, id);
  const flat = shadows ? 'url(#ht-shadow)' : undefined;
  const lifted = shadows ? 'url(#ht-piece-shadow)' : undefined;
  const pickedRoad = picked?.kind === 'house' || picked?.kind === 'road' ? picked.routeId : null;
  const stagedTo = new Map(picking.moves.map((m) => [houseKey({ routeId: m.toRouteId, slotIndex: m.toSlotIndex }), state.routeSpaces[m.fromRouteId][m.fromSlotIndex]]));
  const stagedFrom = new Set(picking.moves.map((m) => houseKey({ routeId: m.fromRouteId, slotIndex: m.fromSlotIndex })));
  const heldKey = picking.held && houseKey(picking.held);
  const dim = new Set([...stagedFrom].flatMap((key) => {
    const [routeId, i] = key.split(':');
    return [state.routeSpaces[routeId][Number(i)]?.id ?? key];
  }));

  const roadLook = (routeId: string, from: string, to: string): { edge: string; width: number; inner: string; glows?: boolean } => {
    const target = targets.roads.get(routeId);
    if (target === 'claim') return { edge: '#10b981', width: 14, inner: '#d1fae5', glows: true };
    if (target) return { edge: '#f59e0b', width: 14, inner: '#fef3c7', glows: true };
    if (prompt?.kind === 'claim-route-reward' && prompt.routeId === routeId) return { edge: player(prompt.playerId).colorHex, width: 15, inner: '#fff7e0' };
    if (network?.has(from) && network.has(to)) return { edge: networkColor, width: 13, inner: '#fff7e0' };
    return { edge: '#4f3820', width: 10, inner: '#f4e8cd' };
  };

  return (
    <svg ref={ref} className="ht-board" viewBox={`0 0 ${MAP.width} ${MAP.height}`} width={MAP.width} height={MAP.height} role="img" aria-label="The map of northern Germany: cities, and roads with little houses" onClick={onClick}>
      <defs>
        <filter id="ht-piece-shadow" x="-35%" y="-35%" width="170%" height="170%"><feDropShadow dx="0" dy="2.5" stdDeviation="2.1" floodColor="#140c05" floodOpacity="0.72" /></filter>
        <filter id="ht-shadow" x="-20%" y="-20%" width="140%" height="145%"><feDropShadow dx="0" dy="2" stdDeviation="2.6" floodColor="#1b1106" floodOpacity="0.55" /></filter>
      </defs>
      <image href={HANSA_ASSETS.board} width={MAP.width} height={MAP.height} preserveAspectRatio="none" />

      {/* Full cities */}
      <g data-sign transform={`translate(${FULL_CITIES.x}, ${FULL_CITIES.y})`} filter={flat}>
        <rect width={FULL_CITIES.width} height={FULL_CITIES.height} rx={8} fill="#f3e5c7" stroke="#6e4b23" strokeWidth={2} />
        <text className="ht-plate-text" x={12} y={18}>Full cities: at {TARGET_COMPLETED_CITIES}, the game ends</text>
        {Array.from({ length: TARGET_COMPLETED_CITIES }, (_, i) => (
          <g key={i} transform={`translate(${13 + i * 27.6}, 25)`}>
            <rect width={24} height={19} rx={3} fill={i < state.completedCitiesCount ? '#b83227' : '#e6d3ae'} stroke="#63421e" strokeWidth={1.1} />
            <text x={12} y={14} textAnchor="middle" fontSize={13} fontWeight={800} fill={i < state.completedCitiesCount ? '#fff7e6' : '#3d2812'}>{i + 1}</text>
          </g>
        ))}
      </g>

      {/* From west to east */}
      <g data-sign transform={`translate(${EAST_WEST.x}, ${EAST_WEST.y})`} filter={flat}>
        <rect width={EAST_WEST.width} height={EAST_WEST.height} rx={8} fill="#a92b22" stroke="#4a120d" strokeWidth={2} />
        <text className="ht-plate-text is-light" x={EAST_WEST.width / 2} y={17} textAnchor="middle">Arnheim–Stendal</text>
        {EAST_WEST_BONUSES.map((n, i) => {
          const winner = state.eastWestWinners[i] ? player(state.eastWestWinners[i]) : null;
          return (
            <g key={n} transform={`translate(${26 + i * 35}, 35)`}>
              <circle r={12} fill={winner ? winner.colorHex : '#f5e6c4'} stroke="#3d1e0e" strokeWidth={1.4} />
              <text y={5} textAnchor="middle" fontSize={14} fontWeight={900} fill={winner ? '#fffdf5' : '#4a2910'}>{n}</text>
            </g>
          );
        })}
      </g>

      {/* Coellen */}
      <g data-sign filter={flat}>
        <rect x={COELLEN.x} y={COELLEN.y} width={COELLEN.width} height={COELLEN.height} rx={9} fill="#f3df9b" stroke="#7a4f1b" strokeWidth={2} />
        <text className="ht-plate-text" x={COELLEN.x + COELLEN.width / 2} y={COELLEN.y + 16} textAnchor="middle">Coellen: points for discs</text>
        {state.coellenSlots.map((place) => {
          const { x, y } = coellenSpot(place.index);
          const { fill, stroke, text } = PRIVILEGE_META[place.privilege];
          return (
            <g key={place.index} transform={`translate(${x}, ${y})`}>
              <circle r={15.5} fill={fill} stroke={stroke} strokeWidth={2.2} />
              <text y={5.5} textAnchor="middle" fontSize={16} fontWeight={900} fill={text}>{place.vp}</text>
            </g>
          );
        })}
      </g>

      {/* Roads */}
      {ROUTES.map(({ id, from, to }) => {
        const look = roadLook(id, from, to);
        const { path } = shape.roads[id];
        return (
          <g key={id}>
            {pickedRoad === id && <path d={path} fill="none" stroke="#1d4ed8" strokeWidth={22} strokeLinecap="round" opacity={0.75} />}
            <path className={look.glows ? 'ht-glows' : undefined} d={path} fill="none" stroke={look.edge} strokeWidth={look.width} strokeLinecap="round" />
            <path d={path} fill="none" stroke={look.inner} strokeWidth={6.2} strokeLinecap="round" />
          </g>
        );
      })}

      {/* Cities */}
      {CITIES.map((city) => {
        const { width, plate, offices, skill } = shape.cities[city.id];
        const ruler = getCityController(state, city.id);
        const legal = targets.cities.has(city.id);
        const marked = legal || network?.has(city.id) || (picked?.kind === 'city' && picked.cityId === city.id);
        const banner = city.isEastWest ? ['#9e2420', '#fff7e6'] : skill || city.isCoellen ? ['#c99728', '#261706'] : ['#efe2c5', '#2e1d0d'];
        const top = -28;
        return (
          <g key={city.id} data-city={city.id} data-legal={legal || undefined} transform={`translate(${city.x}, ${city.y})`}>
            {marked && <rect className={legal ? 'ht-glows' : undefined} x={-plate / 2 - 7} y={top - 7} width={plate + 14} height={75} rx={12} fill={legal ? '#10b98150' : '#fbbf2440'} stroke={legal ? '#34d399' : '#fbbf24'} strokeWidth={4} />}
            <g filter={flat}>
              <rect x={-width / 2} y={top} width={width} height={44} rx={6} fill={isCityCompleted(state, city.id) ? '#d6c198' : '#efe3c8'} stroke={ruler ? player(ruler).colorHex : '#573c20'} strokeWidth={ruler ? 3.4 : 1.8} />
              {getCityOfficeDefs(city, state.mapVariant).map(({ privilege, pieceType, firstOfficeVp }, i) => {
                const { fill, stroke, text } = PRIVILEGE_META[privilege];
                const [x, y] = [offices[i].x - city.x, offices[i].y - city.y];
                return (
                  <g key={i} transform={`translate(${x}, ${y})`}>
                    {pieceType === 'merchant' ? <circle r={11} fill={fill} stroke={stroke} strokeWidth={1.8} /> : <rect x={-10.5} y={-10.5} width={21} height={21} rx={2.5} fill={fill} stroke={stroke} strokeWidth={1.8} />}
                    {firstOfficeVp && !state.cityOffices[city.id][i] && <text y={4.5} textAnchor="middle" fontSize={12.5} fontWeight={900} fill={text}>+{firstOfficeVp}</text>}
                  </g>
                );
              })}
              <rect x={-plate / 2} y={10} width={plate} height={22} rx={5} fill={banner[0]} stroke="#4a2e12" strokeWidth={1.3} />
              <text className="ht-city-name" y={26.8} textAnchor="middle" fill={banner[1]}>{city.name}</text>
              {skill && (
                <>
                  <rect x={width / 2 + 1} y={-25} width={31} height={34} rx={6} fill="#f6dc8a" stroke="#7b5016" strokeWidth={1.5} />
                  <image href={HANSA_ASSETS.trackIcon(city.upgradeTrack!)} x={width / 2 + 2.5} y={-22} width={28} height={28} />
                  <rect x={-skill.width / 2} y={skill.name.y - city.y - 9} width={skill.width} height={18} rx={5} fill="#f6dc8a" stroke="#7b5016" strokeWidth={1.3} />
                  <text className="ht-plate-text" y={skill.name.y - city.y + 4.7} textAnchor="middle">{ABILITY_META[city.upgradeTrack!].name}</text>
                </>
              )}
              {ruler && (
                <g transform={`translate(${-width / 2 + 1}, ${top + 1})`}>
                  <circle r={8} fill={player(ruler).colorHex} stroke="#fff8e7" strokeWidth={1.7} />
                  <text y={3.8} textAnchor="middle" fontSize={10.5} fill="#fff">★</text>
                </g>
              )}
            </g>
            {state.cityAnnexes[city.id].map((extra, i) => {
              const at = extraOfficeSpot(city, shape.cities[city.id], i);
              return <circle key={extra.markerId} cx={at.x - city.x} cy={at.y - city.y} r={12} fill="#f3df9b" stroke="#7a4f1b" strokeWidth={1.4} />;
            })}
          </g>
        );
      })}

      {/* Houses */}
      {ROUTES.map(({ id: routeId }) => shape.roads[routeId].houses.map((at, slotIndex) => {
        const house: House = { routeId, slotIndex };
        const key = houseKey(house);
        const tone = targets.houses.get(key);
        const chosen = key === heldKey || (picked?.kind === 'house' && houseKey(picked) === key);
        return (
          <g key={key} data-slot={key} data-legal={tone !== undefined || targets.roads.has(routeId) || undefined} transform={`translate(${at.x}, ${at.y}) scale(${shape.roads[routeId].scale})`}>
            {tone && state.routeSpaces[routeId][slotIndex] && <circle r={17} {...HOUSE_COLORS[tone]} strokeWidth={3.5} />}
            {chosen && <circle r={18} fill="#fff7d6" stroke="#1d4ed8" strokeWidth={4} />}
            <path d={HOUSE} {...HOUSE_COLORS[tone ?? 'none']} strokeWidth={tone ? 2.4 : 1.4} />
          </g>
        );
      }))}

      {/* Markers beside the roads */}
      {ROUTES.map(({ id }) => {
        const marker = state.routeBonusMarkers[id];
        const { ticket, tie } = shape.roads[id];
        const target = targets.roads.get(id) === 'marker';
        const next = target && pickedRoad === id && prompt?.kind === 'place-replacement-bonus' ? prompt.markersToPlace[0] : null;
        if (!marker && !target) return null;
        return (
          <g key={id}>
            {(marker || next) && <path d={`M ${ticket.x} ${ticket.y} L ${tie.x} ${tie.y}`} stroke="#d8b062" strokeWidth={3} />}
            {target && !next && (
              <g data-legal transform={`translate(${ticket.x}, ${ticket.y})`}>
                <circle className="ht-glows" r={PLUS.width / 2} fill="#92400e" stroke="#fde047" strokeWidth={2.4} />
                <text y={8} textAnchor="middle" fontSize={24} fontWeight={900} fill="#fef9c3">+</text>
              </g>
            )}
            {marker && <g data-glide={marker.id} data-glide-from="marker-pile" data-marker={id} transform={`translate(${ticket.x}, ${ticket.y})`} filter={lifted}><Ticket marker={marker} /></g>}
            {next && <g transform={`translate(${ticket.x}, ${ticket.y})`} opacity={0.8}><Ticket marker={next} /></g>}
          </g>
        );
      })}

      {/* Pieces */}
      {leaving.map((p) => <image key={`left-${p.id}`} className="ht-leaving" href={p.image} x={p.x - p.size / 2} y={p.y - p.size / 2} width={p.size} height={p.size} />)}
      {drawnPieces(state).map((p) => (
        <g key={p.id} data-glide={p.id} data-glide-from={`supply-${p.ownerId}`} className={p.waits ? 'ht-waits' : undefined} opacity={dim.has(p.id) ? 0.35 : undefined}>
          {p.waits && <circle cx={p.x} cy={p.y} r={p.size / 2 + 3} fill="#fff7d6" stroke="#d97706" strokeWidth={2.5} />}
          <image href={p.image} x={p.x - p.size / 2} y={p.y - p.size / 2} width={p.size} height={p.size} filter={lifted} />
        </g>
      ))}
      {prompt?.kind === 'displace-relocate' && prompt.remainingPieces.length > 0 && (() => {
        const road = shape.roads[prompt.originRouteId];
        const house = road.houses[prompt.originSlotIndex ?? 0];
        const count = prompt.remainingPieces.length;
        const label = count === 1 ? 'To place' : `${count} to place`;
        const w = count === 1 ? 66 : 80;
        const cx = Math.min(MAP.width - w / 2 - 8, Math.max(w / 2 + 8, house.x));
        const cy = house.y - 32 * road.scale;
        const ty = cy < 95 ? cy + 31 : cy - 31;
        return (
          <g className="ht-waits-label" transform={`translate(${cx}, ${ty})`} pointerEvents="none">
            <rect x={-w / 2} y={-10.5} width={w} height={21} rx={10.5} fill="#78350f" stroke="#fde68a" strokeWidth={1.6} />
            <text y={4.5} textAnchor="middle" fontSize={12.5} fontWeight={800} fill="#fef3c7">{label}</text>
          </g>
        );
      })()}
      {[...stagedTo].map(([key, piece]) => {
        const [routeId, i] = key.split(':');
        const { houses, scale } = shape.roads[routeId];
        const at = houses[Number(i)];
        const size = 27 * scale;
        return piece && <image key={key} href={pieceImage(piece.pieceType, player(piece.ownerId).colorId)} x={at.x - size / 2} y={at.y - size / 2} width={size} height={size} opacity={0.8} />;
      })}
      {ghost && picked?.kind === 'house' && (() => {
        const { houses, scale } = shape.roads[picked.routeId];
        const size = 27 * scale;
        const { x, y } = houses[picked.slotIndex];
        return <image href={pieceImage(ghost.type, ghost.color)} x={x - size / 2} y={y - size / 2} width={size} height={size} opacity={0.72} />;
      })()}

      {/* Full roads of your own */}
      {ROUTES.filter(({ id }) => targets.roads.get(id) === 'claim').map(({ id }) => {
        const { pill } = shape.roads[id];
        return (
          <g key={id} data-legal data-claim={id} transform={`translate(${pill.x}, ${pill.y})`}>
            <rect className="ht-glows" x={-PILL.width / 2} y={-PILL.height / 2} width={PILL.width} height={PILL.height} rx={PILL.height / 2} fill="#065f46" stroke="#6ee7b7" strokeWidth={2.4} />
            <text y={6} textAnchor="middle" fontSize={17} fontWeight={900} fill="#ecfdf5">Claim</text>
          </g>
        );
      })}

      {rings.map(({ key, x, y, r, color }) => (
        <g key={key} className="ht-ring" style={{ color, transformOrigin: `${x}px ${y}px` }}>
          <circle cx={x} cy={y} r={r} fill="none" stroke="#fff" strokeWidth={7} />
          <circle cx={x} cy={y} r={r} fill="none" stroke="currentColor" strokeWidth={4} />
        </g>
      ))}
    </svg>
  );
});
