import React, { useMemo } from 'react';
import { CASCADIA_ASSETS } from './assets';
import { HABITAT_TILES, STARTER_TILES } from './data';
import { coordKey, getLegalTileCoords, getLegalTokenCoords } from './engine';
import type { AxialCoord, CascadiaPlayer, PlacedTile, TurnSubStep } from './types';

export const HEX_R = 64;
export const HEX_W = Math.sqrt(3) * HEX_R;

export function axialToPixel(q: number, r: number): { x: number; y: number } {
  return {
    x: HEX_R * Math.sqrt(3) * (q + r / 2),
    y: HEX_R * 1.5 * r,
  };
}

export function hexPoints(cx: number, cy: number, radius = HEX_R): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 90);
    pts.push(`${(cx + radius * Math.cos(angle)).toFixed(1)},${(cy + radius * Math.sin(angle)).toFixed(1)}`);
  }
  return pts.join(' ');
}

export function getBoardBounds(player: CascadiaPlayer, includeLegal: boolean) {
  const coords: AxialCoord[] = Object.values(player.board).map((t) => ({ q: t.q, r: t.r }));
  if (includeLegal) {
    coords.push(...getLegalTileCoords(player.board));
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const c of coords) {
    const p = axialToPixel(c.q, c.r);
    minX = Math.min(minX, p.x - HEX_W * 0.6);
    maxX = Math.max(maxX, p.x + HEX_W * 0.6);
    minY = Math.min(minY, p.y - HEX_R * 1.12);
    maxY = Math.max(maxY, p.y + HEX_R * 1.12);
  }
  if (!Number.isFinite(minX)) return { x: -240, y: -240, width: 480, height: 480 };
  const pad = 28;
  return {
    x: minX - pad,
    y: minY - pad,
    width: maxX - minX + pad * 2,
    height: maxY - minY + pad * 2,
  };
}

interface CascadiaBoardProps {
  player: CascadiaPlayer;
  interactive: boolean;
  turnStep: TurnSubStep;
  draftedTileDefId: number | null;
  draftedToken: CascadiaPlayer['board'][string]['token'];
  pendingSpot: AxialCoord | null;
  pendingRotation: number;
  focusedKey?: string | null;
  onSelectSpot?: (q: number, r: number) => void;
  onPlaceToken?: (q: number, r: number) => void;
  onInspectTile?: (tile: PlacedTile) => void;
}

export const CascadiaBoard: React.FC<CascadiaBoardProps> = ({
  player,
  interactive,
  turnStep,
  draftedTileDefId,
  draftedToken,
  pendingSpot,
  pendingRotation,
  focusedKey,
  onSelectSpot,
  onPlaceToken,
  onInspectTile,
}) => {
  const showLegalTiles = interactive && turnStep === 'place-tile' && draftedTileDefId !== null;
  const showLegalTokens = interactive && turnStep === 'place-token' && draftedToken !== null;

  const legalTileSpots = useMemo(
    () => (showLegalTiles ? getLegalTileCoords(player.board) : []),
    [player.board, showLegalTiles]
  );
  const legalTokenSet = useMemo(() => {
    if (!showLegalTokens || !draftedToken) return new Set<string>();
    return new Set(getLegalTokenCoords(player.board, draftedToken).map((c) => coordKey(c.q, c.r)));
  }, [player.board, showLegalTokens, draftedToken]);

  const bounds = useMemo(() => getBoardBounds(player, showLegalTiles), [player, showLegalTiles]);

  // Starter tile drawn once as a seamless 3-hex unit
  const starterDef = STARTER_TILES[player.starterId];
  const nonStarterTiles = useMemo(
    () => Object.values(player.board).filter((t) => !t.isStarter),
    [player.board]
  );
  const starterHexes = useMemo(
    () => Object.values(player.board).filter((t) => t.isStarter),
    [player.board]
  );

  const previewDef = draftedTileDefId !== null ? HABITAT_TILES[draftedTileDefId] : null;
  const tokenSize = HEX_R * 0.94;

  return (
    <svg
      className="cas-board-svg"
      viewBox={`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={`${player.name}'s Cascadia habitat map`}
    >
      <defs>
        <filter id="cas-tok-shadow" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="3" stdDeviation="2.5" floodColor="#000" floodOpacity="0.6" />
        </filter>
        <filter id="cas-tile-shadow" x="-15%" y="-15%" width="130%" height="130%">
          <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#000" floodOpacity="0.45" />
        </filter>
      </defs>

      {/* Starter 3-hex real illustration */}
      <g filter="url(#cas-tile-shadow)">
        <image
          href={starterDef.image}
          x={-1.5 * HEX_W}
          y={-2.5 * HEX_R}
          width={2 * HEX_W}
          height={3.5 * HEX_R}
          preserveAspectRatio="none"
        />
      </g>

      {/* Placed habitat tiles (real transparent RGBA WebPs rotated clockwise!) */}
      {nonStarterTiles.map((tile) => {
        const { x, y } = axialToPixel(tile.q, tile.r);
        const isLast = player.lastTileKey === tile.key;
        const isLegalTok = legalTokenSet.has(tile.key);
        const isFocused = focusedKey === tile.key;
        return (
          <g key={tile.key} className="cas-placed-hex">
            <g
              transform={`translate(${x}, ${y}) rotate(${tile.rotation * 60})`}
              filter="url(#cas-tile-shadow)"
            >
              <image
                href={tile.image}
                x={-HEX_W / 2 - 1}
                y={-HEX_R - 1}
                width={HEX_W + 2}
                height={HEX_R * 2 + 2}
                preserveAspectRatio="xMidYMid slice"
              />
            </g>
            {/* Interactive polygon overlay */}
            <polygon
              points={hexPoints(x, y, HEX_R - 1.5)}
              className={[
                'cas-hex-hit',
                isLast ? 'is-last' : '',
                isLegalTok ? 'is-legal-token' : '',
                isFocused ? 'is-focused' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => {
                if (isLegalTok && onPlaceToken) {
                  onPlaceToken(tile.q, tile.r);
                } else if (onInspectTile) {
                  onInspectTile(tile);
                }
              }}
            />
          </g>
        );
      })}

      {/* Interactive hit targets on the 3 starter hexes */}
      {starterHexes.map((tile) => {
        const { x, y } = axialToPixel(tile.q, tile.r);
        const isLegalTok = legalTokenSet.has(tile.key);
        const isFocused = focusedKey === tile.key;
        return (
          <polygon
            key={tile.key}
            points={hexPoints(x, y, HEX_R - 1.5)}
            className={[
              'cas-hex-hit',
              isLegalTok ? 'is-legal-token' : '',
              isFocused ? 'is-focused' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={() => {
              if (isLegalTok && onPlaceToken) {
                onPlaceToken(tile.q, tile.r);
              } else if (onInspectTile) {
                onInspectTile(tile);
              }
            }}
          />
        );
      })}

      {/* Glowing legal empty tile slots during place-tile step */}
      {showLegalTiles &&
        legalTileSpots.map((spot) => {
          const { x, y } = axialToPixel(spot.q, spot.r);
          const key = coordKey(spot.q, spot.r);
          const isSelected = pendingSpot?.q === spot.q && pendingSpot?.r === spot.r;
          const isFocused = focusedKey === key;
          return (
            <g key={key}>
              {isSelected && previewDef && (
                <g
                  transform={`translate(${x}, ${y}) rotate(${pendingRotation * 60})`}
                  opacity="0.96"
                  style={{ pointerEvents: 'none' }}
                >
                  <image
                    href={previewDef.image}
                    x={-HEX_W / 2 - 1}
                    y={-HEX_R - 1}
                    width={HEX_W + 2}
                    height={HEX_R * 2 + 2}
                    preserveAspectRatio="xMidYMid slice"
                  />
                </g>
              )}
              <polygon
                points={hexPoints(x, y, HEX_R - 2)}
                className={[
                  'cas-hex-slot',
                  isSelected ? 'is-selected' : '',
                  isFocused ? 'is-focused' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => onSelectSpot?.(spot.q, spot.r)}
              />
            </g>
          );
        })}

      {/* Placed real wooden wildlife tokens (pointer-events: none so clicks reach hex below) */}
      {Object.values(player.board).map((tile) => {
        if (!tile.token) return null;
        const { x, y } = axialToPixel(tile.q, tile.r);
        const isLastTok = player.lastTokenKey === tile.key;
        return (
          <g
            key={`tok-${tile.key}`}
            style={{ pointerEvents: 'none' }}
            filter="url(#cas-tok-shadow)"
          >
            {isLastTok && (
              <circle
                cx={x}
                cy={y}
                r={tokenSize * 0.56}
                fill="none"
                stroke="#fde047"
                strokeWidth="3.5"
                opacity="0.92"
              />
            )}
            <image
              href={CASCADIA_ASSETS.tokens[tile.token]}
              x={x - tokenSize / 2}
              y={y - tokenSize / 2}
              width={tokenSize}
              height={tokenSize}
              preserveAspectRatio="xMidYMid meet"
            />
          </g>
        );
      })}
    </svg>
  );
};
