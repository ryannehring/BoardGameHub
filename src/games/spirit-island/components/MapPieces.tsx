import { useId } from 'react';
import type React from 'react';
import { isSacredSite } from '../engine/coreOps';
import type { GameState, LandState } from '../engine/types';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import type { MapTone } from './mapChanges';
import type { PaintedLand } from './islandCartography';

// Sculpted 3D cutouts for Invaders, Dahan, Blight, and Presence.
const molds = {
  explorer: { image: SPIRIT_ISLAND_DELUXE_ASSETS.tokens.explorer, width: 23, height: 23 },
  town: { image: SPIRIT_ISLAND_DELUXE_ASSETS.tokens.town, width: 25, height: 25 },
  city: { image: SPIRIT_ISLAND_DELUXE_ASSETS.tokens.city, width: 29, height: 29 },
  dahan: { image: SPIRIT_ISLAND_DELUXE_ASSETS.tokens.dahan, width: 20, height: 20 },
  blight: { image: SPIRIT_ISLAND_DELUXE_ASSETS.tokens.blight, width: 21, height: 21 },
};
export type PieceKind = keyof typeof molds | 'presence';
export interface MapPiece {
  kind: PieceKind;
  key: string;
  count: number;
  wounded?: boolean;
  protected?: boolean;
  sacred?: boolean;
  color?: string;
}
interface PieceSlot {
  piece: MapPiece;
  x: number;
  y: number;
}
export interface PieceLayout {
  slots: PieceSlot[];
  scale: number;
  anchors: Partial<Record<MapTone, [number, number]>>;
}

export function PieceFigure({ piece }: { piece: MapPiece }) {
  const { kind, count, sacred } = piece;
  const rawFilterId = useId();
  if (kind === 'presence') {
    const tint = piece.color ?? '#54b7c2';
    const filterId = 'si-pres-' + rawFilterId.replace(/[^a-zA-Z0-9_-]/g, '');
    return <g>
      <defs>
        <filter id={filterId} colorInterpolationFilters="sRGB">
          <feColorMatrix
            type="matrix"
            values="0.45 0.45 0.45 0 0.14  0.45 0.45 0.45 0 0.14  0.45 0.45 0.45 0 0.14  0 0 0 1 0"
            result="mono"
          />
          <feFlood floodColor={tint} floodOpacity="0.92" result="tintFill" />
          <feComposite in="tintFill" in2="SourceAlpha" operator="in" result="coloredMask" />
          <feBlend in="coloredMask" in2="mono" mode="multiply" result="tintedDisc" />
          <feComposite in="tintedDisc" in2="SourceAlpha" operator="in" />
        </filter>
      </defs>
      <ellipse cx="1.2" cy=".9" rx="9.4" ry="3.3" fill="#142321" opacity=".4" />
      {sacred && <ellipse cx="0" cy="-2.8" rx="11.2" ry="5.1" fill="none" stroke="#ffe298" strokeWidth="1.5" />}
      <ellipse cx="0" cy="-4.2" rx="9.3" ry="4.7" fill={tint} opacity=".45" />
      <image
        href={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.presence}
        x="-10.5"
        y="-14.5"
        width="21"
        height="16.5"
        preserveAspectRatio="xMidYMid meet"
        style={{ filter: `url(#${filterId}) drop-shadow(.45px .75px .55px #18231e99)` }}
      />
      {sacred && (
        <image
          href={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.presence}
          x="-10"
          y="-18.8"
          width="20"
          height="15.8"
          preserveAspectRatio="xMidYMid meet"
          style={{ filter: `url(#${filterId}) drop-shadow(.45px .75px .55px #18231e99)` }}
        />
      )}
      {(count > 1 || sacred) && <text className="si-piece-count" x="7.8" y=".8">{count}</text>}
    </g>;
  }
  const { image, width, height } = molds[kind];
  const doubled = count > 1;
  return <g>
    <ellipse className="si-mini-shadow" cx={doubled ? 1.8 : .8} cy="-.4" rx={width * (doubled ? .5 : .38)} ry={width * .12}
      fill="#1e2c29" opacity=".34" />
    {piece.protected && <ellipse cy="-.6" rx={width * .56} ry={width * .19} fill="none" stroke="#eed7ff" strokeWidth="1.5" />}
    {doubled && <image className="si-miniature" href={image} x={-width / 2 + 5} y={-height - 2.5} width={width} height={height} preserveAspectRatio="xMidYMid meet" />}
    <image className="si-miniature" href={image} x={-width / 2 - (doubled ? 3.2 : 0)} y={-height} width={width} height={height} preserveAspectRatio="xMidYMid meet" />
    {piece.wounded && <path d={'M' + (-width * .38) + ',-2 l3.4,-5 m-.4,6 l3.2,-4.4'}
      fill="none" stroke="#8c3032" strokeWidth="1.7" strokeLinecap="round" />}
    {doubled && <text className="si-piece-count" x={width / 2 + 1} y=".9">{count}</text>}
  </g>;
}

function slotWidth(piece: MapPiece) {
  const width = piece.kind === 'presence' ? 20 : molds[piece.kind].width;
  return width + (piece.count > 1 ? 7 : 2);
}

export function arrangePieces(state: GameState, land: LandState, geometry: PaintedLand): PieceLayout {
  const pieces: MapPiece[] = [];
  for (const kind of ['city', 'town', 'explorer'] as const) {
    const units = land.invaders.filter(unit => unit.type === kind);
    if (units.length) pieces.push({ kind, key: kind, count: units.length, wounded: units.some(unit => unit.damage > 0) });
  }
  if (land.dahan) pieces.push({ kind: 'dahan', key: 'dahan', count: land.dahan, wounded: land.dahanDamage > 0, protected: land.dahanInvulnerable });
  for (const player of state.players) {
    const count = land.presence[player.id] ?? 0;
    if (count) pieces.push({ kind: 'presence', key: player.id, count, sacred: isSacredSite(player, land), color: player.color });
  }
  if (land.blight) pieces.push({ kind: 'blight', key: 'blight', count: land.blight });

  const slotWidths = pieces.map(slotWidth);
  const totalWidth = slotWidths.reduce((a, b) => a + b, 0);
  let rows = [pieces];
  if (pieces.length > 2 && totalWidth > geometry.pieceWidth * 1.18) {
    let cut = 1;
    let before = slotWidths[0];
    while (cut < pieces.length - 1 && Math.abs(before + slotWidths[cut] - totalWidth / 2) < Math.abs(before - totalWidth / 2)) {
      before += slotWidths[cut++];
    }
    rows = [pieces.slice(0, cut), pieces.slice(cut)];
  }
  const widths = rows.map(row => row.reduce((sum, piece) => sum + slotWidth(piece), 0));
  const scale = Math.min(rows.length > 1 ? .76 : 1, geometry.pieceWidth / Math.max(1, ...widths));
  const slots: PieceSlot[] = [];
  const anchors: PieceLayout['anchors'] = {};
  rows.forEach((row, index) => {
    let x = -widths[index] / 2;
    for (const [n, piece] of row.entries()) {
      const width = slotWidth(piece);
      const px = (x + width / 2) * scale;
      const py = (rows.length === 1 ? 14 : index ? 16 : 1.8) + (n % 2 ? -1.3 : .9);
      slots.push({ piece, x: px, y: py });
      const tone = piece.kind === 'city' || piece.kind === 'town' || piece.kind === 'explorer' ? 'invader' : piece.kind;
      anchors[tone] ??= [px, py - 8 * scale];
      x += width;
    }
  });
  if (anchors.invader) anchors.damage = anchors.invader;
  return { slots, scale, anchors };
}

export function BoardPieces({
  layout,
  getPieceSetup,
}: {
  layout: PieceLayout;
  getPieceSetup?: (
    piece: MapPiece,
    index: number
  ) => { className?: string; style?: React.CSSProperties } | undefined;
}) {
  return <g aria-hidden="true" pointerEvents="none">
    {layout.slots.map(({ piece, x, y }, index) => {
      const setup = getPieceSetup?.(piece, index);
      return (
        <g key={piece.key} transform={'translate(' + x + ' ' + y + ') scale(' + layout.scale + ')'} data-map-piece={piece.kind}>
          {setup?.className ? (
            <g className={`si-piece-setup ${setup.className}`} style={setup.style}>
              <PieceFigure piece={piece} />
            </g>
          ) : (
            <PieceFigure piece={piece} />
          )}
        </g>
      );
    })}
  </g>;
}
