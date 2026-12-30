import React, { useRef } from 'react';
import { PanZoomStage, type PanZoomHandle, type PanZoomRect } from '../../hub/PanZoomStage';
import { useGlide } from '../../hub/useGlide';
import { BRASS_ASSETS } from './assets';
import { INDUSTRY_META, LOCATIONS, ROMAN } from './data';
import { LINK_H, LINK_W, linkPlaces, linksOnMap, mapXY, merchantBox, plateHeight, plateName, plateWidth, plateY, priceSize, SPACE, spaceOffset, VIEW_H, VIEW_W } from './mapLayout';
import type { ActionMode } from './tell';
import type { BrassState, BuiltTile, IndustryType, LocationDef, LocationRegionColor } from './types';

/** A space where the chosen card can build now. */
export interface BuildPlace {
  locationId: string;
  slotIndex: number;
  industries: IndustryType[];
  minCost: number;
}

interface BrassBoardProps {
  state: BrassState;
  /** Small screens: larger letters, and a price takes the whole space. */
  compact: boolean;
  /** The size of the names on the map, in its own units. */
  letters: number;
  mode: ActionMode;
  /** By "town:space". */
  builds: ReadonlyMap<string, BuildPlace>;
  /** What every link that is open now would cost. */
  links: ReadonlyMap<string, number>;
  chosenLinks: readonly string[];
  sales: ReadonlySet<string>;
  chosenSales: ReadonlySet<string>;
  /** Where the arrow keys are: "slot:town:space" or "edge:link". */
  focused: string | null;
  /** The towns where the player has something, if they are shown. */
  mine: ReadonlySet<string> | null;
  beer: boolean;
  /** The town of the chosen card, or of the one under the mouse. */
  cardTown: string | null;
  /** What turned over is shown turning over. */
  lively: boolean;
  /** Something covers the board. */
  hold: boolean;
  mapRef: React.Ref<PanZoomHandle>;
  bounds: PanZoomRect;
  focusRect: PanZoomRect | null;
  onTown: (locationId: string) => void;
  onSpace: (locationId: string, slotIndex: number) => void;
  onLink: (edgeId: string) => void;
}

const PLATE: Record<LocationRegionColor, { fill: string; stroke: string; text: string }> = {
  blue: { fill: '#22476e', stroke: '#7bb1e0', text: '#f4f9ff' },
  teal: { fill: '#1e544f', stroke: '#6bc4b6', text: '#eefdfa' },
  red: { fill: '#72282a', stroke: '#de8273', text: '#fff3ef' },
  yellow: { fill: '#6d4d12', stroke: '#ecc258', text: '#fffaea' },
  purple: { fill: '#532d6b', stroke: '#bc8ce0', text: '#faf3ff' },
  merchant: { fill: '#efe5d0', stroke: '#7a6342', text: '#1d1610' },
};
const FARM_PLATE = { fill: '#4e3c16', stroke: '#ecc258', text: '#fffaea' };

const GREEN = '#52f27a';
const YELLOW = '#fde047';
const HALF = SPACE / 2;

/** Coal, iron and barrels stand on the tile in small heaps. */
const HEAPS: readonly (readonly [number, number][])[] = [
  [],
  [[0, -3]],
  [[-6.5, -3], [6.5, -3]],
  [[-6.5, 0.5], [6.5, 0.5], [0, -8]],
  [[-6.5, -8], [6.5, -8], [-6.5, 1.5], [6.5, 1.5]],
  [[-7.5, -8.5], [7.5, -8.5], [-7.5, 1.5], [7.5, 1.5], [0, -3.5]],
  [[-9, -8.5], [0, -8.5], [9, -8.5], [-9, 1.5], [0, 1.5], [9, 1.5]],
];

const Picture: React.FC<{ href: string; x: number; y: number; size: number; opacity?: number }> = ({ href, x, y, size, opacity }) => (
  <image href={href} x={x - size / 2} y={y - size / 2} width={size} height={size} opacity={opacity} />
);

const Heap: React.FC<{ tile: BuiltTile }> = ({ tile }) => {
  const at = HEAPS[Math.min(6, tile.resources)] ?? [];
  const beer = tile.type === 'brewery';
  const size = beer ? (at.length === 1 ? 19 : 16) : [0, 14, 13, 12, 11.5, 10.5, 10][at.length];
  const href = beer ? BRASS_ASSETS.tokens.beer : tile.type === 'coal' ? BRASS_ASSETS.tokens.coal : BRASS_ASSETS.tokens.iron;
  return (
    <>
      {at.map(([x, y], i) => (
        <g key={i}>
          <ellipse cx={x} cy={y + size * 0.42} rx={size * 0.36} ry={size * 0.16} fill="rgba(0, 0, 0, 0.55)" />
          <Picture href={href} x={x} y={y} size={size} />
        </g>
      ))}
    </>
  );
};

/** A building: dark with a colored frame until it turns over, then all in the color of its owner, with its points. */
const TileFace: React.FC<{ tile: BuiltTile; color: string; over: boolean }> = ({ tile, color, over }) => (
  <>
    <rect x={-HALF} y={-HALF} width={SPACE} height={SPACE} rx={4.5} fill={over ? color : '#1c1b19'} stroke={over ? '#fff1b8' : color} strokeWidth={2.4} />
    <Picture href={BRASS_ASSETS.industries[tile.type]} x={0} y={-1.5} size={26} opacity={over ? 1 : tile.resources > 0 ? 0.55 : 0.9} />
    <rect x={-15} y={5} width={30} height={11.5} rx={2.5} fill={over ? 'rgba(16, 12, 8, 0.92)' : color} />
    <text y={14.4} textAnchor="middle" fontSize={10.5} fontWeight={900} fill={over ? YELLOW : '#120d08'}>{over ? `${tile.vp}★` : ROMAN[tile.level]}</text>
    {!over && <Heap tile={tile} />}
  </>
);

/** What a free space takes. With a price, the pictures move up and make room for it. */
const FreeSpace: React.FC<{ allowed: readonly IndustryType[]; price: number | null; compact: boolean }> = ({ allowed, price, compact }) => {
  if (price !== null && compact) {
    return (
      <>
        <rect x={-HALF + 1.5} y={-HALF + 1.5} width={SPACE - 3} height={SPACE - 3} rx={3.5} fill="#15803d" />
        <text y={6} textAnchor="middle" fontSize={price > 9 ? 16 : 18} fontWeight={900} fill="#fff">£{price}</text>
      </>
    );
  }
  const one = allowed.length === 1;
  const faded = price === null ? 0.72 : 1;
  return (
    <>
      {allowed.map((kind, i) => (
        <Picture
          key={kind} href={BRASS_ASSETS.industries[kind]} opacity={faded}
          x={one ? 0 : (i - 0.5) * 16} y={price !== null ? -7.5 : one ? 0 : (i - 0.5) * 16} size={price !== null ? 16.5 : one ? 25 : 16.5}
        />
      ))}
      {price !== null && (
        <>
          <rect x={-15} y={1.5} width={30} height={14} rx={3} fill="#15803d" />
          <text y={12.8} textAnchor="middle" fontSize={12.5} fontWeight={900} fill="#fff">£{price}</text>
        </>
      )}
    </>
  );
};

/** A light around something. Cheaper on a phone than a blur. */
const Glow: React.FC<{ color: string; size?: number }> = ({ color, size = SPACE }) => (
  <rect x={-size / 2 - 3} y={-size / 2 - 3} width={size + 6} height={size + 6} rx={8} fill="none" stroke={color} strokeOpacity={0.45} strokeWidth={5} />
);

const NewRing: React.FC<{ width?: number; height?: number }> = ({ width = SPACE, height = SPACE }) => (
  <rect className="bb-new" x={-width / 2 - 4.5} y={-height / 2 - 4.5} width={width + 9} height={height + 9} rx={height === SPACE ? 9 : height / 2 + 4.5} fill="none" stroke="#fff" strokeWidth={2.6} />
);

export const BrassBoard: React.FC<BrassBoardProps> = ({
  state, compact, letters, mode, builds, links, chosenLinks, sales, chosenSales, focused, mine, beer, cardTown, lively, hold, mapRef, bounds, focusRect, onTown, onSpace, onLink,
}) => {
  const svg = useRef<SVGSVGElement>(null);
  useGlide(svg, state.seed, { hold });
  const colorOf = (id: string) => state.players.find((p) => p.id === id)?.color ?? '#e0a938';
  const { tiles: newTiles = [], links: newLinks = [], flipped = [] } = state.lastMove ?? {};
  const places = linkPlaces(letters);
  const canals = state.era === 'canal';

  const way = (id: string) => {
    const { edge, path, branch } = places.get(id)!;
    const open = edge.modes.includes(state.era);
    return [path, branch].filter(Boolean).map((d, i) => (
      <g key={`${id}-${i}`} fill="none" strokeLinecap="round" opacity={open ? 0.95 : 0.3}>
        <path d={d} stroke="rgba(12, 10, 8, 0.84)" strokeWidth={open ? 8.5 : 4.2} />
        {canals && open ? <path d={d} stroke="#5aa9cf" strokeWidth={3.4} /> : (
          <>
            <path d={d} stroke="#8c7a62" strokeWidth={6} strokeDasharray="2 5" />
            <path d={d} stroke="#cfc2a8" strokeWidth={1.6} />
          </>
        )}
      </g>
    ));
  };

  const boat = (id: string) => {
    const { x, y, angle } = places.get(id)!;
    const { ownerId, era } = state.links[id];
    return (
      <g key={id} transform={`translate(${x}, ${y}) rotate(${angle})`} pointerEvents="none">
        <g data-glide={`link-${id}-${era}`} data-glide-from={`seat-${ownerId}`}>
          <rect x={-LINK_W / 2} y={-LINK_H / 2 + 2.5} width={LINK_W} height={LINK_H} rx={LINK_H / 2} fill="rgba(0, 0, 0, 0.6)" />
          <rect x={-LINK_W / 2} y={-LINK_H / 2} width={LINK_W} height={LINK_H} rx={LINK_H / 2} fill={colorOf(ownerId)} stroke="#1c1610" strokeWidth={2} />
          <rect x={-22} y={-8.8} width={44} height={17.6} rx={8.8} fill="rgba(18, 14, 10, 0.34)" stroke="rgba(255, 245, 220, 0.55)" />
          <image href={era === 'canal' ? BRASS_ASSETS.tokens.canalBarge : BRASS_ASSETS.tokens.locomotive} x={-16} y={-11} width={32} height={22} />
          {newLinks.includes(id) && <NewRing width={LINK_W} height={LINK_H} />}
        </g>
      </g>
    );
  };

  const merchant = (loc: LocationDef) => {
    const { x, y } = mapXY(loc);
    const { width: w, top, plate, note, bottom } = merchantBox(loc, letters);
    const slots = state.merchants[loc.id] ?? [];
    const buyers = slots.some((s) => s.demand !== 'blank');
    const barrel = slots.some((s) => s.beerAvailable);
    const gift = loc.merchantBonusLabel ?? '';
    return (
      <g key={loc.id} transform={`translate(${x}, ${y})`} onClick={() => onTown(loc.id)} className="bb-tap">
        <rect x={-w / 2} y={top + plate / 2 + 2.5} width={w} height={bottom - top - plate / 2} rx={8} fill="rgba(0, 0, 0, 0.6)" />
        <rect
          x={-w / 2} y={top + plate / 2} width={w} height={bottom - top - plate / 2} rx={8} fill="rgba(24, 19, 15, 0.96)"
          stroke={mine?.has(loc.id) ? GREEN : beer && barrel ? YELLOW : '#c9a66b'} strokeWidth={mine?.has(loc.id) || (beer && barrel) ? 3 : 1.6}
        />
        <rect x={-w / 2 - 4} y={top} width={w + 8} height={plate} rx={4} fill={PLATE.merchant.fill} stroke={PLATE.merchant.stroke} strokeWidth={1.3} />
        <text y={top + plate / 2 + letters * 0.36} textAnchor="middle" fill={PLATE.merchant.text} fontSize={letters} fontWeight={800}>{loc.name}</text>
        {buyers ? slots.map((slot, i) => (
          <g key={slot.slotIndex} transform={`translate(${(i - (slots.length - 1) / 2) * 46}, 0)`}>
            <rect
              x={-19} y={-15} width={38} height={33} rx={5} fill={slot.demand === 'blank' ? 'none' : '#3d2d1d'} stroke={slot.demand === 'blank' ? '#6e6255' : '#d8b46e'} strokeWidth={1.3}
              strokeDasharray={slot.demand === 'blank' ? '3 3' : undefined}
            />
            {slot.demand === 'blank' ? <text textAnchor="middle" fontSize={11} fontWeight={700} fill="#b8a992" aria-label="No buyer"><tspan x={0} y={-0.5}>No</tspan>{' '}<tspan x={0} y={11}>buyer</tspan></text>
              : slot.demand === 'wild' ? <text y={6.5} textAnchor="middle" fontSize={14} fontWeight={900} fill={YELLOW}>All</text>
              : <Picture href={BRASS_ASSETS.industries[slot.demand]} x={0} y={1.5} size={28} />}
            {slot.beerAvailable && (
              <g transform="translate(14, -13)">
                <ellipse cy={8} rx={7} ry={2.8} fill="rgba(0, 0, 0, 0.58)" />
                <Picture href={BRASS_ASSETS.tokens.beer} x={0} y={-1} size={21} />
              </g>
            )}
          </g>
        )) : <text y={6} textAnchor="middle" fontSize={note + 1} fontWeight={700} fill="#cbbca3">No buyers</text>}
        <g textAnchor="middle" fontSize={note} fontWeight={800} fill="#f8dc9e">
          <text y={22 + note}>Links: +2 points</text>
          {barrel && <text y={22 + note * 2.15}>Beer: {gift[0] === '+' ? gift : `${gift[0].toLowerCase()}${gift.slice(1)}`}</text>}
        </g>
      </g>
    );
  };

  const space = (loc: LocationDef, slotIndex: number) => {
    const { x, y } = spaceOffset(loc.slots.length, slotIndex);
    const key = `${loc.id}:${slotIndex}`;
    const tile = state.boardTiles[loc.id]?.[slotIndex];
    const build = builds.get(key);
    const chosen = chosenSales.has(key);
    const forSale = sales.has(key);
    const here = focused === `slot:${key}`;
    const hasBeer = beer && tile?.type === 'brewery' && tile.resources > 0;
    const light = chosen || build ? GREEN : forSale || here || hasBeer ? YELLOW : null;
    const turning = tile && lively && tile.flipped ? flipped.indexOf(tile.uid) : -1;
    return (
      <g key={slotIndex} transform={`translate(${x}, ${y})`} className="bb-tap" onClick={(e) => { e.stopPropagation(); onSpace(loc.id, slotIndex); }}>
        {light && <Glow color={here ? YELLOW : light} />}
        <rect
          x={-HALF} y={-HALF} width={SPACE} height={SPACE} rx={4.5} fill="rgba(20, 17, 14, 0.92)"
          stroke={light ?? 'rgba(206, 184, 146, 0.6)'} strokeWidth={light ? 2.8 : 1.3}
        />
        {tile ? (
          <g data-glide={tile.uid} data-glide-from={`seat-${tile.ownerId}`}>
            {turning >= 0 ? (
              <g style={{ '--i': turning } as React.CSSProperties}>
                <g className="bb-face-out"><TileFace tile={{ ...tile, resources: 0 }} color={colorOf(tile.ownerId)} over={false} /></g>
                <g className="bb-face-in"><TileFace tile={tile} color={colorOf(tile.ownerId)} over /></g>
              </g>
            ) : <TileFace tile={tile} color={colorOf(tile.ownerId)} over={tile.flipped} />}
            {(newTiles.includes(tile.uid) || flipped.includes(tile.uid)) && <NewRing />}
          </g>
        ) : <FreeSpace allowed={loc.slots[slotIndex].allowed} price={build?.minCost ?? null} compact={compact} />}
        {light && tile && <rect x={-HALF} y={-HALF} width={SPACE} height={SPACE} rx={4.5} fill="none" stroke={light} strokeWidth={3.2} />}
        {tile && build && (
          <>
            <rect x={-18} y={-HALF - 13} width={36} height={18} rx={4} fill="#15803d" stroke="#bbf7d0" />
            <text y={-HALF + 1.3} textAnchor="middle" fontSize={14.5} fontWeight={900} fill="#fff">£{build.minCost}</text>
          </>
        )}
        {chosen && <text y={-6} x={11} textAnchor="middle" fontSize={17} fontWeight={900} fill={GREEN} stroke="#0b2413" strokeWidth={3} paintOrder="stroke">✓</text>}
      </g>
    );
  };

  const town = (loc: LocationDef) => {
    const { x, y } = mapXY(loc);
    const four = loc.slots.length === 4;
    const name = plateName(loc, letters);
    const w = plateWidth(name, letters);
    const h = plateHeight(letters);
    const plate = loc.isFarmBrewery ? FARM_PLATE : PLATE[loc.region];
    const wanted = cardTown === loc.id;
    const light = wanted ? YELLOW : mine?.has(loc.id) ? GREEN : null;
    const reach = loc.slots.length === 3 ? 62 : 46;
    return (
      <g key={loc.id} transform={`translate(${x}, ${y})`} className="bb-tap" onClick={() => onTown(loc.id)}>
        {/* The finger gets more room than the eye. */}
        <rect x={-reach} y={four ? -40 : -24} width={reach * 2} height={(four ? 40 : 24) + plateY(loc, letters) + h / 2 + 5} fill="transparent" />
        {light && (
          <rect
            x={-reach} y={four ? -44 : -27} width={reach * 2} height={(four ? 44 : 27) + plateY(loc, letters)} rx={16}
            fill={light} fillOpacity={0.16} stroke={light} strokeWidth={2.6}
          />
        )}
        {loc.slots.map((s) => space(loc, s.slotIndex))}
        <g transform={`translate(0, ${plateY(loc, letters)})`}>
          <path
            d={`M ${-w / 2 - 5} ${-h / 2} L ${w / 2 + 5} ${-h / 2} L ${w / 2} 0 L ${w / 2 + 5} ${h / 2} L ${-w / 2 - 5} ${h / 2} L ${-w / 2} 0 Z`}
            fill={plate.fill} stroke={wanted ? YELLOW : plate.stroke} strokeWidth={wanted ? 2.2 : 1.1}
          />
          <text y={letters * 0.36} textAnchor="middle" fill={plate.text} fontSize={letters} fontWeight={700}>{name}</text>
        </g>
      </g>
    );
  };

  const openLinks = mode === 'network' ? [...links.keys()] : [];
  const pill = priceSize(letters);
  const linkPrice = (id: string) => {
    const { x, y } = places.get(id)!.price;
    const nth = chosenLinks.indexOf(id);
    const here = focused === `edge:${id}`;
    const chosen = nth >= 0;
    const text = chosen ? (canals ? '✓' : `${nth + 1}`) : `${chosenLinks.length && !canals ? '+' : ''}£${links.get(id)}`;
    return (
      <g key={id} transform={`translate(${x}, ${y})`} className="bb-tap" onClick={(e) => { e.stopPropagation(); onLink(id); }}>
        <rect x={-pill.w / 2 - 3} y={-pill.h / 2 - 5} width={pill.w + 6} height={pill.h + 10} fill="transparent" />
        <rect
          x={-pill.w / 2} y={-pill.h / 2} width={pill.w} height={pill.h} rx={pill.h / 2} fill={chosen ? '#facc15' : '#14532d'} stroke={here && !chosen ? YELLOW : chosen ? '#fff8d0' : GREEN}
          strokeWidth={here ? 4.5 : 2.6}
        />
        <text y={pill.h * 0.22} textAnchor="middle" fontSize={pill.h * (text.length > 3 ? 0.54 : 0.64)} fontWeight={900} fill={chosen ? '#1a1408' : '#fff'}>{text}</text>
      </g>
    );
  };

  const onMap = linksOnMap(state.links);
  return (
    <PanZoomStage ref={mapRef} className="bb-map" contentWidth={VIEW_W} contentHeight={VIEW_H} bounds={bounds} focusRect={focusRect} maxScale={2.6}>
      <img src={BRASS_ASSETS.boardMidlands} alt="" className="bb-map-art" draggable={false} />
      <svg
        ref={svg} className="bb-map-svg" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} role="img" data-hold={hold || undefined}
        aria-label={`The map: ${LOCATIONS.length} towns with their buildings, and the ${canals ? 'canals' : 'railways'} between them`}
      >
        {onMap.map(way)}
        {openLinks.map((id) => {
          const { path, branch } = places.get(id)!;
          return <path key={id} d={`${path} ${branch ?? ''}`} fill="none" stroke={chosenLinks.includes(id) ? YELLOW : GREEN} strokeOpacity={0.85} strokeWidth={6} strokeLinecap="round" />;
        })}
        {onMap.filter((id) => state.links[id]).map(boat)}
        {LOCATIONS.map((loc) => (loc.isMerchant ? merchant(loc) : town(loc)))}
        {/* First everything that a finger can touch along the way, then the prices: a price that is seen is the one that is tapped. */}
        {openLinks.map((id) => {
          const { path, branch } = places.get(id)!;
          return <path key={id} d={`${path} ${branch ?? ''}`} fill="none" stroke="transparent" strokeWidth={compact ? 34 : 20} className="bb-tap" onClick={(e) => { e.stopPropagation(); onLink(id); }} />;
        })}
        {openLinks.map((id) => {
          const { x, y, of } = places.get(id)!.price;
          return <line key={id} x1={of.x} y1={of.y} x2={x} y2={y} stroke={chosenLinks.includes(id) ? YELLOW : GREEN} strokeWidth={2.4} pointerEvents="none" />;
        })}
        {openLinks.map(linkPrice)}
      </svg>
    </PanZoomStage>
  );
};

/** For lists beside the map: what a building looks like. */
export const TilePicture: React.FC<{ type: IndustryType; level: number; color: string; size?: number }> = ({ type, level, color, size = 52 }) => (
  <span className="bb-tile" style={{ '--p': color, '--s': `${size}px` } as React.CSSProperties}>
    <img src={BRASS_ASSETS.industries[type]} alt={INDUSTRY_META[type].label} draggable={false} />
    <b>{ROMAN[level]}</b>
  </span>
);
