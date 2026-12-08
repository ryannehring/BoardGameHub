import type React from 'react';
import { isSacredSite } from '../engine/coreOps';
import type { GameState, LandState } from '../engine/types';
import type { MapTone } from './mapChanges';
import type { PaintedLand } from './islandCartography';

// Orthographic renders of the Workshop's local 3D pieces, including its wooden Dahan texture.
const molds = {
  explorer: { image: new URL('./mapPieces/explorer.webp', import.meta.url).href, width: 16, height: 25 },
  town: { image: new URL('./mapPieces/town.webp', import.meta.url).href, width: 24, height: 20 },
  city: { image: new URL('./mapPieces/city.webp', import.meta.url).href, width: 23, height: 29 },
  dahan: { image: new URL('./mapPieces/dahan.webp', import.meta.url).href, width: 17, height: 15 },
  blight: { image: new URL('./mapPieces/blight.webp', import.meta.url).href, width: 19, height: 13 },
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
  if (kind === 'presence') {
    return <g>
      <ellipse cx="1.2" cy=".9" rx="9.2" ry="3.1" fill="#142321" opacity=".36" />
      {sacred && <ellipse cx="0" cy="-2.8" rx="10.4" ry="4.6" fill="none" stroke="#ffe298" strokeWidth="1.4" />}
      <g fill={piece.color ?? '#54b7c2'} stroke="#283132" strokeWidth=".9">
        <path d="M-8.5,-4.8 a8.5,4.1 0 0 1 17,0 v2.6 a8.5,4.1 0 0 1 -17,0 Z" />
        <ellipse cx="0" cy="-4.8" rx="8.5" ry="4.1" />
      </g>
      {sacred && <g fill={piece.color ?? '#54b7c2'} stroke="#283132" strokeWidth=".85">
        <path d="M-8.1,-8.2 a8.1,3.75 0 0 1 16.2,0 v2.5 a8.1,3.75 0 0 1 -16.2,0 Z" />
        <ellipse cx="0" cy="-8.2" rx="8.1" ry="3.75" />
      </g>}
      <g transform={'translate(0,' + (sacred ? -8.3 : -4.9) + ')'} fill="none" stroke="#fff9df" opacity=".88">
        <path d="M-6,-.6 Q-3.9,-3.1 .3,-2.6" strokeWidth=".8" strokeLinecap="round" />
        <path d={sacred ? 'M-3.6,0 Q0,-3.3 3.6,0 Q0,3.3 -3.6,0 Z M0,-1.4 V1.4' : 'M-2.8,.35 Q-.5,-1.9 1.9,-.7 Q2.6,.6 .9,1.1 Q-.4,1.2 -.5,.4'} strokeWidth=".75" />
      </g>
      {(count > 1 || sacred) && <text className="si-piece-count" x="7.4" y=".8">{count}</text>}
    </g>;
  }
  const { image, width, height } = molds[kind];
  const doubled = count > 1;
  return <g>
    <ellipse className="si-mini-shadow" cx={doubled ? 1.8 : .8} cy="-.2" rx={width * (doubled ? .54 : .41)} ry={width * .12}
      fill="#1e2c29" opacity=".32" />
    {piece.protected && <ellipse cy="-.6" rx={width * .62} ry={width * .2} fill="none" stroke="#eed7ff" strokeWidth="1.5" />}
    {doubled && <image className="si-miniature" href={image} x={-width / 2 + 5} y={-height - 2.5} width={width} height={height} />}
    <image className="si-miniature" href={image} x={-width / 2 - (doubled ? 3.2 : 0)} y={-height} width={width} height={height} />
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
