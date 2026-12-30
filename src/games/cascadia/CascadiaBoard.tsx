import React, { useId } from 'react';
import { CASCADIA_ASSETS } from './assets';
import { STARTER_TILES } from './data';
import { coordKey, countAnimals, getLegalTileCoords, getLegalTokenCoords } from './engine';
import type { Animal, AxialCoord, CascadiaPlayer, HabitatTileDef, PlacedTile } from './types';

export const HEX_R = 64;
export const HEX_W = Math.sqrt(3) * HEX_R;
const TOKEN = HEX_R * 0.94;

/** What the player at this device has to put on the map, and the place chosen for it. */
export type Placing = { spot: AxialCoord | null } & ({ kind: 'tile'; tile: HabitatTileDef; rotation: number } | { kind: 'animal'; animal: Animal });

function axialToPixel({ q, r }: AxialCoord): { x: number; y: number } {
  return { x: HEX_W * (q + r / 2), y: HEX_R * 1.5 * r };
}

function hexPoints(at: AxialCoord, radius: number): string {
  const { x, y } = axialToPixel(at);
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 180) * (60 * i - 90);
    return `${(x + radius * Math.cos(angle)).toFixed(1)},${(y + radius * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
}

const ARROWS: Record<string, [x: number, y: number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };

/** Where an arrow key leads to: the nearest of these places in its direction. The first press starts at the newest tile, and always finds one. */
export function placeTowards(arrow: string, places: AxialCoord[], spot: AxialCoord | null, newest: AxialCoord): AxialCoord | null {
  const [dx, dy] = ARROWS[arrow];
  const start = axialToPixel(spot ?? newest);
  const near = places.flatMap((at) => {
    const { x, y } = axialToPixel(at);
    const ahead = (x - start.x) * dx + (y - start.y) * dy;
    return ahead > 1 ? [{ at, way: ahead + Math.abs((x - start.x) * dy) + Math.abs((y - start.y) * dx) }] : [];
  });
  return near.sort((a, b) => a.way - b.way)[0]?.at ?? (spot ? null : places[0] ?? null);
}

/** The land with all the free spaces around it. It is the same in every step, so that the map stays where it is. */
export function landBox(board: CascadiaPlayer['board'], spaces = true) {
  const at = [...Object.values(board), ...(spaces ? getLegalTileCoords(board) : [])].map(axialToPixel);
  const [left, right] = [Math.min(...at.map((p) => p.x)) - HEX_W / 2, Math.max(...at.map((p) => p.x)) + HEX_W / 2];
  const [top, bottom] = [Math.min(...at.map((p) => p.y)) - HEX_R, Math.max(...at.map((p) => p.y)) + HEX_R];
  const pad = 8;
  return { x: left - pad, y: top - pad, width: right - left + 2 * pad, height: bottom - top + 2 * pad };
}

interface CascadiaBoardProps {
  player: CascadiaPlayer;
  placing?: Placing | null;
  /** Frames what came last. */
  markLast?: boolean;
  /** A small picture of the land alone. */
  small?: boolean;
  onSpace?: (at: AxialCoord) => void;
  onTile?: (tile: PlacedTile) => void;
  className?: string;
  style?: React.CSSProperties;
}

export const CascadiaBoard = React.forwardRef<SVGSVGElement, CascadiaBoardProps>(function CascadiaBoard(
  { player, placing = null, markLast = false, small = false, onSpace, onTile, className = '', style }, ref,
) {
  const shadow = useId().replace(/:/g, '');
  const box = landBox(player.board, !small);
  const tiles = Object.values(player.board);
  const chosen = placing?.spot ? coordKey(placing.spot.q, placing.spot.r) : null;
  const spaces = placing?.kind === 'tile' ? getLegalTileCoords(player.board) : [];
  const from = small ? undefined : 'hand';
  const homes = placing?.kind === 'animal' ? new Set(getLegalTokenCoords(player.board, placing.animal).map((c) => coordKey(c.q, c.r))) : null;

  /*
   * Pieces are numbered as they come. So the next one keeps its number while its place is being chosen, and
   * travels from one place to another. The inner group alone is turned: a tile can travel and turn at the same time.
   */
  const tilePiece = (at: AxialCoord, no: number, image: string, rotation: number) => {
    const { x, y } = axialToPixel(at);
    return (
      <g key={`tile-${no}`} data-glide={`tile-${no}`} data-glide-from={from}>
        <g transform={`translate(${x} ${y})`} filter={`url(#${shadow}-tile)`}>
          <image
            className="cas-tile-art" style={{ transform: `rotate(${rotation * 60}deg)` }}
            href={image} x={-HEX_W / 2 - 1} y={-HEX_R - 1} width={HEX_W + 2} height={HEX_R * 2 + 2} preserveAspectRatio="xMidYMid slice"
          />
        </g>
      </g>
    );
  };
  /* Its shadow covers the printed pictures: only a free tile shows who may still come. */
  const animalPiece = (at: AxialCoord, no: number | string, animal: Animal) => {
    const { x, y } = axialToPixel(at);
    return (
      <g key={`animal-${no}`} data-glide={`animal-${no}`} data-glide-from={from}>
        <circle cx={x} cy={y} r={HEX_R * 0.64} fill={`url(#${shadow}-animal)`} />
        <image href={CASCADIA_ASSETS.tokens[animal]} x={x - TOKEN / 2} y={y - TOKEN / 2} width={TOKEN} height={TOKEN} />
        <circle cx={x} cy={y} r={TOKEN * 0.436} className="cas-animal-rim" />
      </g>
    );
  };

  return (
    <svg
      ref={ref} className={`cas-board ${className}`.trim()} style={style} viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
      role="img" aria-label={`The land of ${player.name}: ${tiles.length} tiles`}
    >
      <defs>
        <radialGradient id={`${shadow}-animal`}>
          <stop offset="0.78" stopColor="#06100d" stopOpacity="0.76" />
          <stop offset="1" stopColor="#06100d" stopOpacity="0" />
        </radialGradient>
        <filter id={`${shadow}-tile`} x="-15%" y="-15%" width="130%" height="130%">
          <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#000" floodOpacity="0.45" />
        </filter>
      </defs>

      {/* Whoever taps means one of the hexagons, so there is no gap between them. What is drawn is a bit smaller. */}
      {spaces.map((at) => {
        const key = coordKey(at.q, at.r);
        return (
          <g key={key} className="cas-space" data-chosen={key === chosen || undefined} onClick={() => onSpace?.(at)}>
            <polygon points={hexPoints(at, HEX_R)} />
            <polygon points={hexPoints(at, HEX_R - 4)} />
          </g>
        );
      })}

      {/* The first three tiles are one picture. */}
      <image
        href={STARTER_TILES[player.starterId].image} x={-1.5 * HEX_W} y={-2.5 * HEX_R} width={2 * HEX_W} height={3.5 * HEX_R}
        preserveAspectRatio="none" filter={`url(#${shadow}-tile)`}
      />
      {tiles.map((t, i) => !t.isStarter && tilePiece(t, i, t.image, t.rotation))}

      {tiles.map((t) => (
        <g
          key={t.key} onClick={() => onTile?.(t)} className="cas-hex"
          data-home={homes?.has(t.key) || undefined} data-dim={homes && !homes.has(t.key) || undefined} data-chosen={t.key === chosen || undefined}
          data-last={markLast && t.key === player.lastTileKey || undefined}
        >
          <polygon points={hexPoints(t, HEX_R)} />
          <polygon points={hexPoints(t, HEX_R - 3)} />
        </g>
      ))}

      {tiles.map((t) => t.token && animalPiece(t, t.tokenNo ?? t.key, t.token))}
      {markLast && player.lastTokenKey && (
        <circle {...circleAt(player.board[player.lastTokenKey])} r={TOKEN * 0.56} className="cas-last-animal" />
      )}
      {placing?.kind === 'animal' && placing.spot && animalPiece(placing.spot, countAnimals(player.board), placing.animal)}
      {placing?.kind === 'tile' && placing.spot && (
        <>
          {tilePiece(placing.spot, tiles.length, placing.tile.image, placing.rotation)}
          <polygon points={hexPoints(placing.spot, HEX_R - 3)} className="cas-chosen" />
        </>
      )}
    </svg>
  );
});

function circleAt(at: AxialCoord): { cx: number; cy: number } {
  const { x, y } = axialToPixel(at);
  return { cx: x, cy: y };
}
