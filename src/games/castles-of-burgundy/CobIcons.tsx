import React, { useId, useState } from 'react';
import { X } from 'lucide-react';
import { useFreshScreen } from '../../hub/partyCoach';
import { RollingDie } from '../../hub/RollingDie';
import {
  COIN_IMAGE_URL,
  getBuildingImageUrl,
  getHexTileImageUrl,
  GOODS_IMAGE_URLS,
  HEX_BACK_BLACK_URL,
  SHIELD_IMAGE_URLS,
  WORKER_IMAGE_URL,
} from './assets';
import { count, describeTile, getEstateMap, getSellSilver, hasKnowledge } from './cobEngine';
import {
  ALL_BUILDINGS,
  AREA_WORDS,
  BUILDING_META,
  CATEGORY_META,
  getColorBonusVp,
  getRegionSizeVp,
  GOODS_META,
  goodsWord,
  KNOWLEDGE_TILES,
  PHASE_COMPLETION_BONUS,
  PHASE_LETTERS,
  SHIELD_META,
} from './data';
import {
  AnimalType,
  BuildingType,
  CobPlayerState,
  HexTile,
  GoodsColor,
  ShieldTile,
  TileCategory,
  TileKind,
} from './types';

/** Pointy-top regular hexagon points centered at (cx, cy) with radius r */
export function hexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = ((60 * i - 30) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`);
  }
  return pts.join(' ');
}

/** DIGIDICED warm sunlit tabletop terrain palette */
export const DIGI_TERRAIN: Record<
  TileKind,
  { fill: string; emptyFill: string; bevel: string; stroke: string }
> = {
  inn: {
    fill: '#e8dc94',
    emptyFill: '#f5edb8',
    bevel: '#fffbeb',
    stroke: '#8a7424',
  },
  castle: {
    fill: '#8f242c',
    emptyFill: '#a6333d',
    bevel: '#fecaca',
    stroke: '#4a0d14',
  },
  mine: {
    fill: '#788794',
    emptyFill: '#98a6b2',
    bevel: '#e2e8f0',
    stroke: '#334155',
  },
  ship: {
    fill: '#1e78c8',
    emptyFill: '#45a1e6',
    bevel: '#bae6fd',
    stroke: '#0f3f72',
  },
  animal: {
    fill: '#7cb332',
    emptyFill: '#92c947',
    bevel: '#d9f99d',
    stroke: '#3b5d12',
  },
  building: {
    fill: '#cfb68a',
    emptyFill: '#dfd0b0',
    bevel: '#faf0d7',
    stroke: '#705531',
  },
  knowledge: {
    fill: '#e3b224',
    emptyFill: '#f1cc51',
    bevel: '#fef9c3',
    stroke: '#7d5608',
  },
};

/** Renders pip dots for values 1..6 centered at (0,0) within half-size s */
export const DiePipsGroup: React.FC<{
  value: 1 | 2 | 3 | 4 | 5 | 6;
  scale?: number;
  color?: string;
}> = ({ value, scale = 1, color = '#24170c' }) => {
  const o = 6.2 * scale;
  const r = 2.15 * scale;
  const coords: Record<number, [number, number][]> = {
    1: [[0, 0]],
    2: [
      [-o, -o],
      [o, o],
    ],
    3: [
      [-o, -o],
      [0, 0],
      [o, o],
    ],
    4: [
      [-o, -o],
      [o, -o],
      [-o, o],
      [o, o],
    ],
    5: [
      [-o, -o],
      [o, -o],
      [0, 0],
      [-o, o],
      [o, o],
    ],
    6: [
      [-o, -o * 1.05],
      [o, -o * 1.05],
      [-o, 0],
      [o, 0],
      [-o, o * 1.05],
      [o, o * 1.05],
    ],
  };

  return (
    <g>
      {coords[value].map(([px, py], i) => (
        <circle key={i} cx={px} cy={py} r={r} fill={color} />
      ))}
    </g>
  );
};

function renderAnimalGlyph(animal: AnimalType): React.ReactNode {
  switch (animal) {
    case 'goose':
    case 'chicken':
      return (
        <g transform="translate(50,49)">
          <ellipse cx="-2" cy="4" rx="14" ry="10" fill="#d9531e" stroke="#431407" strokeWidth="1.8" />
          <circle cx="10" cy="-6" r="7" fill="#ea6a2a" stroke="#431407" strokeWidth="1.6" />
          <path d="M8,-13 L11,-18 L14,-13 L17,-16 L15,-10" fill="#b91c1c" />
          <polygon points="16,-6 23,-4 16,-1" fill="#facc15" stroke="#431407" strokeWidth="1" />
          <path d="M-14,1 Q-22,-9 -12,-10 Q-16,-2 -10,4 Z" fill="#9a3412" />
          <circle cx="12" cy="-7" r="1.4" fill="#1e1b4b" />
        </g>
      );
    case 'sheep':
      return (
        <g transform="translate(50,49)">
          <circle cx="-8" cy="2" r="9" fill="#f8fafc" stroke="#334155" strokeWidth="1.6" />
          <circle cx="2" cy="-2" r="10" fill="#ffffff" stroke="#334155" strokeWidth="1.6" />
          <circle cx="10" cy="3" r="8" fill="#f8fafc" stroke="#334155" strokeWidth="1.6" />
          <circle cx="-1" cy="7" r="8" fill="#f1f5f9" />
          <ellipse cx="15" cy="-3" rx="6" ry="5" fill="#1e293b" />
          <circle cx="17" cy="-4" r="1.2" fill="#f8fafc" />
          <line x1="-6" y1="12" x2="-6" y2="18" stroke="#1e293b" strokeWidth="2.5" />
          <line x1="6" y1="12" x2="6" y2="18" stroke="#1e293b" strokeWidth="2.5" />
        </g>
      );
    case 'pig':
      return (
        <g transform="translate(50,49)">
          <ellipse cx="-1" cy="3" rx="15" ry="11" fill="#f472b6" stroke="#831843" strokeWidth="1.8" />
          <circle cx="13" cy="-1" r="7.5" fill="#f9a8d4" stroke="#831843" strokeWidth="1.6" />
          <ellipse cx="19" cy="1" rx="3.5" ry="2.8" fill="#ec4899" stroke="#831843" strokeWidth="1.2" />
          <polygon points="8,-8 12,-14 15,-7" fill="#f472b6" stroke="#831843" strokeWidth="1.2" />
          <circle cx="13" cy="-3" r="1.4" fill="#1e1b4b" />
          <line x1="-8" y1="12" x2="-8" y2="18" stroke="#831843" strokeWidth="2.6" />
          <line x1="6" y1="12" x2="6" y2="18" stroke="#831843" strokeWidth="2.6" />
        </g>
      );
    case 'cow':
      return (
        <g transform="translate(50,49)">
          <rect x="-15" y="-6" width="24" height="16" rx="6" fill="#fef3c7" stroke="#451a03" strokeWidth="1.8" />
          <ellipse cx="-6" cy="1" rx="6" ry="5" fill="#7c2d12" />
          <ellipse cx="4" cy="-1" rx="4" ry="4" fill="#1f2937" />
          <rect x="7" y="-10" width="12" height="12" rx="4" fill="#7c2d12" stroke="#451a03" strokeWidth="1.6" />
          <path d="M9,-10 L7,-16 M16,-10 L19,-16" stroke="#fef3c7" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="14" cy="-5" r="1.4" fill="#fef3c7" />
          <line x1="-10" y1="10" x2="-10" y2="18" stroke="#451a03" strokeWidth="2.8" />
          <line x1="4" y1="10" x2="4" y2="18" stroke="#451a03" strokeWidth="2.8" />
        </g>
      );
  }
}

function renderBuildingGlyph(bType: BuildingType): React.ReactNode {
  const roof = BUILDING_META[bType].roofColor;
  switch (bType) {
    case 'warehouse':
      return (
        <g transform="translate(50,46)">
          <rect x="-18" y="-4" width="36" height="20" rx="2" fill="#fbf3dc" stroke="#451a03" strokeWidth="1.8" />
          <polygon points="-21,-4 0,-18 21,-4" fill={roof} stroke="#451a03" strokeWidth="1.8" />
          <rect x="-10" y="3" width="8" height="13" fill="#78350f" />
          <rect x="2" y="5" width="9" height="9" fill="#d97706" stroke="#451a03" strokeWidth="1.2" />
        </g>
      );
    case 'workshop':
      return (
        <g transform="translate(50,46)">
          <rect x="-16" y="-2" width="32" height="18" rx="2" fill="#fbf3dc" stroke="#451a03" strokeWidth="1.8" />
          <polygon points="-19,-2 -6,-16 19,-2" fill={roof} stroke="#451a03" strokeWidth="1.8" />
          <path d="M-9,9 L9,-1 M4,11 L11,4" stroke="#78350f" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
    case 'church':
      return (
        <g transform="translate(50,46)">
          <rect x="-15" y="0" width="30" height="16" fill="#fbf3dc" stroke="#3b0764" strokeWidth="1.8" />
          <rect x="-6" y="-12" width="12" height="14" fill="#fbf3dc" stroke="#3b0764" strokeWidth="1.6" />
          <polygon points="-9,-12 0,-25 9,-12" fill={roof} stroke="#3b0764" strokeWidth="1.6" />
          <path d="M0,-29 L0,-22 M-3,-26 L3,-26" stroke="#fef08a" strokeWidth="2" />
          <path d="M-4,16 L-4,7 Q0,3 4,7 L4,16 Z" fill="#581c87" />
        </g>
      );
    case 'market':
      return (
        <g transform="translate(50,46)">
          <rect x="-17" y="-2" width="34" height="18" rx="2" fill="#fbf3dc" stroke="#0c4a6e" strokeWidth="1.8" />
          <path d="M-20,-2 L-14,-14 L14,-14 L20,-2 Z" fill={roof} stroke="#0c4a6e" strokeWidth="1.8" />
          <line x1="-8" y1="-14" x2="-10" y2="-2" stroke="#f8fafc" strokeWidth="2.5" />
          <line x1="0" y1="-14" x2="0" y2="-2" stroke="#f8fafc" strokeWidth="2.5" />
          <line x1="8" y1="-14" x2="10" y2="-2" stroke="#f8fafc" strokeWidth="2.5" />
          <circle cx="-7" cy="8" r="3.5" fill="#ea580c" />
          <circle cx="7" cy="8" r="3.5" fill="#16a34a" />
        </g>
      );
    case 'boarding_house':
      return (
        <g transform="translate(50,46)">
          <rect x="-17" y="-6" width="34" height="22" rx="2" fill="#fbf3dc" stroke="#14532d" strokeWidth="1.8" />
          <polygon points="-20,-6 0,-19 20,-6" fill={roof} stroke="#14532d" strokeWidth="1.8" />
          <rect x="-12" y="-1" width="6" height="6" fill="#0284c7" stroke="#14532d" strokeWidth="1" />
          <rect x="6" y="-1" width="6" height="6" fill="#0284c7" stroke="#14532d" strokeWidth="1" />
          <rect x="-3" y="6" width="6" height="10" fill="#78350f" />
        </g>
      );
    case 'bank':
      return (
        <g transform="translate(50,46)">
          <rect x="-18" y="12" width="36" height="5" fill="#78350f" />
          <rect x="-15" y="-5" width="30" height="17" fill="#fbf3dc" stroke="#713f12" strokeWidth="1.6" />
          <polygon points="-20,-5 0,-19 20,-5" fill={roof} stroke="#713f12" strokeWidth="1.8" />
          <line x1="-9" y1="-4" x2="-9" y2="12" stroke="#a16207" strokeWidth="3" />
          <line x1="0" y1="-4" x2="0" y2="12" stroke="#a16207" strokeWidth="3" />
          <line x1="9" y1="-4" x2="9" y2="12" stroke="#a16207" strokeWidth="3" />
        </g>
      );
    case 'city_hall':
      return (
        <g transform="translate(50,46)">
          <rect x="-18" y="-2" width="36" height="18" fill="#fbf3dc" stroke="#7f1d1d" strokeWidth="1.8" />
          <path d="M-12,-2 Q0,-22 12,-2 Z" fill={roof} stroke="#7f1d1d" strokeWidth="1.8" />
          <circle cx="0" cy="-16" r="2.5" fill="#fde047" />
          <rect x="-4" y="5" width="8" height="11" fill="#7f1d1d" />
          <rect x="-14" y="3" width="5" height="6" fill="#0284c7" />
          <rect x="9" y="3" width="5" height="6" fill="#0284c7" />
        </g>
      );
    case 'white_castle':
    case 'crane':
    case 'watchtower':
      return (
        <g transform="translate(50,46)">
          <rect x="-9" y="-13" width="18" height="30" fill="#e2e8f0" stroke="#134e4a" strokeWidth="1.8" />
          <rect x="-12" y="-19" width="24" height="7" fill={roof} stroke="#134e4a" strokeWidth="1.6" />
          <rect x="-3" y="-6" width="6" height="7" rx="3" fill="#0f172a" />
          <rect x="-3" y="7" width="6" height="10" fill="#78350f" />
        </g>
      );
  }
}

export const HexTileSvg: React.FC<{
  tile: HexTile;
  size?: number;
  selected?: boolean;
  highlight?: boolean;
  /** False where the name of a building stands below the tile, large enough to read. */
  label?: boolean;
}> = ({ tile, size = 56, selected = false, highlight = false, label = true }) => {
  const pal = DIGI_TERRAIN[tile.category];
  const km = tile.knowledgeId ? KNOWLEDGE_TILES[tile.knowledgeId] : undefined;
  const imgUrl = getHexTileImageUrl(tile);
  const [imgFailed, setImgFailed] = useState(false);
  const rawUid = useId();
  const clipId = `cobhex_${rawUid.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const useArt = Boolean(imgUrl && !imgFailed);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      style={{
        display: 'block',
        filter: selected
          ? 'drop-shadow(0 0 7px rgba(250, 204, 21, 1))'
          : highlight
          ? 'drop-shadow(0 0 6px rgba(56, 189, 248, 0.95))'
          : 'drop-shadow(0 3px 3px rgba(28, 15, 6, 0.5))',
      }}
    >
      <defs>
        <clipPath id={clipId}>
          <polygon points={hexPoints(50, 49, 44.5)} />
        </clipPath>
      </defs>

      {/* 3D Tabletop Rim */}
      <polygon
        points={hexPoints(50, 52.5, 45.5)}
        fill="#24150a"
        opacity="0.55"
      />
      {/* Base Hex */}
      <polygon
        points={hexPoints(50, 49, 45.5)}
        fill={tile.isBlackDepot ? '#1f1b18' : pal.fill}
        stroke={selected ? '#fde047' : highlight ? '#38bdf8' : tile.isBlackDepot ? '#181412' : pal.stroke}
        strokeWidth={selected ? 5.2 : 3.2}
      />

      {useArt ? (
        <>
          {/* Official Special Edition High-Res Painted Tile Artwork */}
          <image
            href={imgUrl!}
            x="4.5"
            y="3.5"
            width="91"
            height="91"
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${clipId})`}
            onError={() => setImgFailed(true)}
          />
          {/* Crisp Outer Selection/Bevel Rim */}
          <polygon
            points={hexPoints(50, 49, 44.8)}
            fill="none"
            stroke={selected ? '#fde047' : highlight ? '#38bdf8' : tile.isBlackDepot ? '#090706' : pal.stroke}
            strokeWidth={selected ? 4.2 : 2.2}
          />
          <polygon
            points={hexPoints(50, 49, 42.6)}
            fill="none"
            stroke={pal.bevel}
            strokeWidth="1"
            strokeOpacity="0.45"
          />

          {/* Compact readability overlays for quick tabletop scanning */}
          {tile.category === 'animal' && (
            <>
              <circle cx="74" cy="27" r="11" fill="rgba(34, 19, 9, 0.88)" stroke="#f5d57a" strokeWidth="1.8" />
              <text x="74" y="31.5" textAnchor="middle" fill="#fef08a" fontSize="13.5" fontWeight="900">
                {tile.animalCount ?? 2}
              </text>
            </>
          )}

          {tile.category === 'building' && tile.buildingType && label && size <= 80 && (
            <>
              <rect
                x="10"
                y="59"
                width="80"
                height="18"
                rx="4"
                fill="rgba(34, 18, 8, 0.82)"
                stroke="rgba(245, 213, 122, 0.55)"
                strokeWidth="0.9"
              />
              <text
                x="50"
                y="72.6"
                textAnchor="middle"
                fill="#fde68a"
                fontSize="13"
                fontWeight="700"
                textLength={BUILDING_META[tile.buildingType].shortName.length > 9 ? 73 : undefined}
                lengthAdjust="spacingAndGlyphs"
              >
                {BUILDING_META[tile.buildingType].shortName}
              </text>
            </>
          )}
        </>
      ) : (
        <>
          {/* Fallback Procedural Vector Artwork */}
          <polygon
            points={hexPoints(50, 49, tile.isBlackDepot ? 38.5 : 41.5)}
            fill={tile.isBlackDepot ? pal.fill : 'none'}
            stroke={tile.isBlackDepot ? '#0f0c0a' : pal.bevel}
            strokeWidth={tile.isBlackDepot ? 2 : 1.6}
            strokeOpacity={tile.isBlackDepot ? 1 : 0.65}
          />

          {tile.category === 'castle' && (
            <g transform="translate(50,49)">
              <rect x="-18" y="-6" width="36" height="22" fill="#f3ebd8" stroke="#14441c" strokeWidth="2" />
              <rect x="-21" y="-14" width="11" height="30" fill="#e6dac0" stroke="#14441c" strokeWidth="1.8" />
              <rect x="10" y="-14" width="11" height="30" fill="#e6dac0" stroke="#14441c" strokeWidth="1.8" />
              <polygon points="-22,-14 -15.5,-25 -9,-14" fill="#b91c1c" />
              <polygon points="9,-14 15.5,-25 22,-14" fill="#b91c1c" />
              <rect x="-6" y="-17" width="12" height="14" fill="#faf4e6" stroke="#14441c" strokeWidth="1.6" />
              <polygon points="-7,-17 0,-27 7,-17" fill="#991b1b" />
              <path d="M-5,16 L-5,5 Q0,0 5,5 L5,16 Z" fill="#451a03" />
            </g>
          )}

          {tile.category === 'mine' && (
            <g transform="translate(50,49)">
              <path d="M-24,18 L-14,-16 L0,-22 L16,-14 L24,18 Z" fill="#5b6975" stroke="#1e293b" strokeWidth="2" />
              <path d="M-11,18 L-11,0 Q0,-10 11,0 L11,18 Z" fill="#0f172a" />
              <path d="M-12,18 L-12,0 Q0,-11 12,0 L12,18" fill="none" stroke="#b45309" strokeWidth="3.2" />
              <circle cx="-13" cy="-8" r="2.8" fill="#f1f5f9" />
              <circle cx="13" cy="-6" r="2.8" fill="#f1f5f9" />
              <circle cx="0" cy="-15" r="3" fill="#ffffff" />
            </g>
          )}

          {tile.category === 'ship' && (
            <g transform="translate(50,49)">
              <path d="M-22,6 L22,6 L15,18 L-15,18 Z" fill="#7c3d12" stroke="#1e3a8a" strokeWidth="1.8" />
              <line x1="0" y1="6" x2="0" y2="-22" stroke="#fef3c7" strokeWidth="2.8" />
              <path d="M1,-20 Q20,-10 17,3 L1,3 Z" fill="#ffffff" stroke="#1e3a8a" strokeWidth="1.4" />
              <path d="M-1,-16 Q-14,-8 -12,2 L-1,2 Z" fill="#e0f2fe" stroke="#1e3a8a" strokeWidth="1.2" />
              <path d="M-24,20 Q-12,16 0,20 T24,20" fill="none" stroke="#bae6fd" strokeWidth="2.2" />
            </g>
          )}

          {tile.category === 'animal' && tile.animalType && (
            <>
              {renderAnimalGlyph(tile.animalType)}
              <circle cx="72" cy="27" r="12" fill="#2b180b" stroke="#f5d57a" strokeWidth="2" />
              <text x="72" y="32" textAnchor="middle" fill="#fef08a" fontSize="14" fontWeight="900">
                {tile.animalCount ?? 2}
              </text>
            </>
          )}

          {tile.category === 'building' && tile.buildingType && (
            <>
              {renderBuildingGlyph(tile.buildingType)}
              <rect x="13" y="67" width="74" height="15" rx="4" fill="rgba(44, 24, 11, 0.88)" />
              <text x="50" y="78" textAnchor="middle" fill="#fde68a" fontSize="9.8" fontWeight="800">
                {BUILDING_META[tile.buildingType].shortName}
              </text>
            </>
          )}

          {tile.category === 'knowledge' && km && (
            <g textAnchor="middle" fontWeight="900">
              {km.buildingTarget && (
                <>
                  <clipPath id={`${clipId}_b`}><polygon points={hexPoints(50, 35, 25)} /></clipPath>
                  <image href={getBuildingImageUrl(km.buildingTarget)} x="25" y="10" width="50" height="50" clipPath={`url(#${clipId}_b)`} />
                </>
              )}
              <rect x="19" y="60" width="62" height="17" rx="5" fill="#6d141c" />
              <text x="50" y="73.4" fill="#fde9b2" fontSize="14">{km.buildingTarget ? '+4 each' : km.shortIconText}</text>
            </g>
          )}
        </>
      )}
    </svg>
  );
};

/** A small picture of an estate. Without `tiles` it is the bare map, to choose from. */
export const MiniEstateSvg: React.FC<{
  estateId: string;
  tiles?: Record<string, HexTile>;
  shields?: Record<string, ShieldTile>;
  size?: number;
  /** Drawn on top and larger, so that a move of somebody else is not missed. */
  newestTileId?: string | null;
  /** Tiles travel here. Off while the same estate is on the screen in large. */
  glide?: boolean;
}> = ({ estateId, tiles, shields = {}, size = 56, newestTileId, glide = false }) => {
  const estate = getEstateMap(estateId);
  const r = 6.2;
  const sqrt3 = Math.sqrt(3);
  const isNewest = (hexId: string) => Boolean(newestTileId) && tiles?.[hexId]?.id === newestTileId;

  return (
    <svg width={size} height={size} viewBox="-50 -46 100 92" style={{ display: 'block', flexShrink: 0 }} aria-hidden="true">
      <circle cx="0" cy="0" r="44" fill="#2c190d" stroke="#b58947" strokeWidth="2.4" />
      {[...estate.hexes].sort((a, b) => Number(isNewest(a.id)) - Number(isNewest(b.id))).map((hex) => {
        const cx = r * sqrt3 * (hex.q + hex.r / 2);
        const cy = r * 1.5 * hex.r;
        const filled = tiles ? Boolean(tiles[hex.id]) : hex.isStartCastle;
        const pal = DIGI_TERRAIN[hex.category];
        const newest = isNewest(hex.id);
        return (
          <polygon
            key={hex.id}
            data-glide={glide ? tiles?.[hex.id]?.id : undefined}
            points={hexPoints(cx, cy, newest ? r + 1 : r - 0.5)}
            fill={filled ? pal.fill : pal.emptyFill}
            fillOpacity={filled || !tiles ? 1 : 0.42}
            stroke={newest ? '#fde047' : filled ? '#fef9c3' : '#1f1208'}
            strokeWidth={newest ? 2.4 : filled ? 0.9 : 0.6}
          />
        );
      })}
      {estate.hexes.filter((hex) => shields[hex.id]).map((hex) => (
        <g key={hex.id} transform={`translate(${r * sqrt3 * (hex.q + hex.r / 2)} ${r * 1.5 * hex.r})`}>
          <path data-glide={glide ? shields[hex.id].id : undefined} d="M-3.4,-4H3.4V.6Q3.4,3.4 0,4.6Q-3.4,3.4 -3.4,.6Z" fill="#f0dcb4" stroke="#2c190d" strokeWidth="1" />
        </g>
      ))}
    </svg>
  );
};

export const DieFaceSvg: React.FC<{
  value: 1 | 2 | 3 | 4 | 5 | 6;
  color?: string;
  size?: number;
  used?: boolean;
  selected?: boolean;
  rollKey?: string | number | null;
  durationMs?: number;
  delayMs?: number;
  forceRolling?: boolean;
  onRollEnd?: () => void;
}> = ({
  value,
  color = '#f8fafc',
  size = 34,
  used = false,
  selected = false,
  rollKey,
  durationMs,
  delayMs,
  forceRolling,
  onRollEnd,
}) => (
  <RollingDie
    value={value}
    color={color}
    size={size}
    used={used}
    selected={selected}
    rollKey={rollKey}
    durationMs={durationMs}
    delayMs={delayMs}
    forceRolling={forceRolling}
    onRollEnd={onRollEnd}
  />
);

export type InspectorTarget =
  | { kind: 'tile'; tile: HexTile }
  | { kind: 'worker' }
  | { kind: 'silverling' }
  | { kind: 'black_market' }
  | { kind: 'goods'; colorIndex: GoodsColor; count?: number }
  /** An empty space of an estate */
  | { kind: 'hex'; category: TileCategory; dieValue: 1 | 2 | 3 | 4 | 5 | 6 }
  /** The die that brings the goods */
  | { kind: 'white_die'; value: 1 | 2 | 3 | 4 | 5 | 6 }
  /** One of the own dice */
  | { kind: 'die'; value: 1 | 2 | 3 | 4 | 5 | 6; color: string }
  /** The track of the ships */
  | { kind: 'order' };

export const WorkerTokenIcon: React.FC<{
  size?: number;
  title?: string;
  onClick?: (e: React.MouseEvent) => void;
}> = ({ size = 20, title = 'Workers', onClick }) => (
  <img
    src={WORKER_IMAGE_URL}
    alt="Worker"
    title={title}
    onClick={onClick}
    style={{
      width: size,
      height: size,
      objectFit: 'contain',
      filter: 'drop-shadow(0 1px 2px rgba(24, 12, 4, 0.55))',
      display: 'inline-block',
      verticalAlign: 'middle',
      flexShrink: 0,
      cursor: onClick ? 'zoom-in' : undefined,
    }}
  />
);

export const SilverlingTokenIcon: React.FC<{
  size?: number;
  title?: string;
  onClick?: (e: React.MouseEvent) => void;
}> = ({ size = 18, title = 'Silver', onClick }) => (
  <img
    src={COIN_IMAGE_URL}
    alt="Silver"
    title={title}
    onClick={onClick}
    style={{
      width: size,
      height: size,
      objectFit: 'contain',
      filter: 'drop-shadow(0 1px 2px rgba(24, 12, 4, 0.55))',
      display: 'inline-block',
      verticalAlign: 'middle',
      flexShrink: 0,
      cursor: onClick ? 'zoom-in' : undefined,
    }}
  />
);

export const GoodsCrateBadge: React.FC<{
  colorIndex: 1 | 2 | 3 | 4 | 5 | 6;
  count?: number;
  size?: number;
  onClick?: (e: React.MouseEvent) => void;
}> = ({ colorIndex, count, size = 28, onClick }) => {
  const gm = GOODS_META[colorIndex];
  const [imgFailed, setImgFailed] = useState(false);

  if (!imgFailed) {
    return (
      <span
        title={`${gm.name}${count !== undefined ? ` ×${count}` : ''}${onClick ? ' — Click to enlarge' : ''}`}
        onClick={onClick}
        style={{
          position: 'relative',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: size,
          height: size,
          borderRadius: 6,
          overflow: 'visible',
          flexShrink: 0,
          cursor: onClick ? 'zoom-in' : undefined,
        }}
      >
        <img
          src={GOODS_IMAGE_URLS[colorIndex]}
          alt={gm.name}
          onError={() => setImgFailed(true)}
          style={{
            width: size,
            height: size,
            objectFit: 'cover',
            borderRadius: 5,
            border: `1.5px solid ${gm.stroke}`,
            boxShadow: '0 2px 5px rgba(24,12,4,0.48)',
            display: 'block',
          }}
        />
        {count !== undefined && (
          <span
            style={{
              position: 'absolute',
              top: -6,
              right: -8,
              padding: '1px 5px',
              borderRadius: 99,
              background: '#2b160a',
              border: '1.2px solid #f5d57a',
              color: '#fef08a',
              fontSize: size < 30 ? 11.5 : 13,
              fontWeight: 900,
              lineHeight: 1.1,
              boxShadow: '0 1px 3px rgba(0,0,0,0.55)',
            }}
          >
            ×{count}
          </span>
        )}
      </span>
    );
  }

  return (
    <span
      title={`${gm.name}${count !== undefined ? ` ×${count}` : ''}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
        minWidth: size,
        height: size,
        padding: count !== undefined ? '0 6px' : '0 4px',
        borderRadius: 6,
        background: gm.fill,
        border: `1.8px solid ${gm.stroke}`,
        color: '#ffffff',
        fontWeight: 900,
        fontSize: Math.max(10, Math.round(size * 0.45)),
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35), 0 2px 4px rgba(30,15,5,0.4)',
        lineHeight: 1,
      }}
    >
      <span>{colorIndex}</span>
      {count !== undefined && <span style={{ fontSize: 10, opacity: 0.95 }}>×{count}</span>}
    </span>
  );
};

// === THE CARD OF A PIECE: WHAT IT IS, AND THE BUTTON THAT TAKES IT ===
const CardArt: React.FC<{ src: string; alt: string }> = ({ src, alt }) => (
  <img src={src} alt={alt} width={176} height={176} style={{ objectFit: 'contain', filter: 'drop-shadow(0 8px 18px rgba(24, 12, 4, 0.5))' }} />
);

/** What the card says. The yellow tiles of `me`, who reads it, change some of the numbers. */
function describePiece(target: InspectorTarget, playerCount: number, me: CobPlayerState | null): { ribbon: string; title: string; detail: string; more?: string; art: React.ReactNode } {
  const has = (id: number) => me !== null && hasKnowledge(me, id);
  const step = has(8) ? 'up to 2' : '1, up or down';
  switch (target.kind) {
    case 'tile': {
      const { tile } = target;
      const km = tile.knowledgeId ? KNOWLEDGE_TILES[tile.knowledgeId] : null;
      return {
        ribbon: `For ${tile.category === 'inn' ? 'any' : `a ${AREA_WORDS[tile.category].color}`} space${tile.isBlackDepot ? ' · Black Market' : ''}`,
        title: describeTile(tile),
        detail: tile.buildingType ? BUILDING_META[tile.buildingType].summary : km ? km.description : CATEGORY_META[tile.category].summary,
        more: tile.category !== 'building' ? undefined : has(1) ? 'With your Master Builders, equal buildings may stand in the same town.' : 'Two equal buildings cannot stand in the same town.',
        art: <HexTileSvg tile={tile} size={184} />,
      };
    }
    case 'worker':
      return {
        ribbon: 'They change your dice',
        title: 'Workers',
        detail: `Each worker you pay changes a die by ${step}. 6 and 1 are neighbors.`,
        more: `Any die can also bring you ${has(14) ? 4 : 2} workers. At the end, every 2 workers you still have are 1 point.`,
        art: <CardArt src={WORKER_IMAGE_URL} alt="Worker" />,
      };
    case 'silverling':
      return {
        ribbon: 'For the Black Market',
        title: 'Silver',
        detail: `Once per turn, 2 silver buy a tile from the Black Market${has(6) ? ' or from any depot' : ''}. You need no die for it.`,
        more: 'You get silver from your mines after each phase, whenever you sell goods, and from a Bank. At the end, each silver you still have is 1 point.',
        art: <CardArt src={COIN_IMAGE_URL} alt="Silver" />,
      };
    case 'black_market':
      return {
        ribbon: '2 silver, no die',
        title: 'Black Market',
        detail: 'Once per turn you may buy one of these tiles for 2 silver. It goes to your storage, and you place it with a die.',
        more: 'New tiles come with every phase.',
        art: <CardArt src={HEX_BACK_BLACK_URL} alt="" />,
      };
    case 'goods': {
      const { colorIndex, count } = target;
      return {
        ribbon: `Goods for a ${colorIndex}`,
        title: count === undefined ? GOODS_META[colorIndex].name : goodsWord(colorIndex, count),
        detail: `A die with a ${colorIndex} sells all your ${goodsWord(colorIndex)} at once: ${playerCount} points for each piece, and ${me ? getSellSilver(me, count ?? 1) : 1} silver.`,
        more: 'Ships bring goods from the depots. You can store 3 kinds. Goods you still have at the end are 1 point each.',
        art: (
          <img src={GOODS_IMAGE_URLS[colorIndex]} alt="" width={176} height={176}
            style={{ objectFit: 'cover', borderRadius: 12, border: `3px solid ${GOODS_META[colorIndex].stroke}`, boxShadow: '0 8px 22px rgba(24, 12, 4, 0.5)' }} />
        ),
      };
    }
    case 'die': {
      const { value, color } = target;
      return {
        ribbon: 'One die, one action',
        title: `Your ${value}`,
        detail: `It takes a tile from depot ${value}, places a stored tile on a space with a ${value}, sells your ${goodsWord(value)}, or gets you workers.`,
        more: `Each worker you pay changes the number by ${step}. 6 and 1 are neighbors.`,
        art: <DieFaceSvg value={value} color={color} size={116} />,
      };
    }
    case 'white_die':
      return {
        ribbon: 'New goods in every round',
        title: `The white die: ${target.value}`,
        detail: `It is rolled at the start of every round, and says which depot gets new goods. Now it is depot ${target.value}.`,
        more: 'A ship brings you the goods of a depot when you place it.',
        art: <DieFaceSvg value={target.value} color="#fbf3dc" size={116} />,
      };
    case 'order':
      return {
        ribbon: 'The blue track',
        title: 'Who goes first?',
        detail: 'Every ship you place takes you one step ahead. In each round, whoever is ahead the most goes first.',
        more: 'On the same step, the one who came last goes first.',
        art: <HexTileSvg tile={{ id: 'order', category: 'ship' }} size={176} />,
      };
    case 'hex': {
      const { category, dieValue } = target;
      const pal = DIGI_TERRAIN[category];
      return {
        ribbon: 'Empty space',
        title: `For ${AREA_WORDS[category].tile}, with a ${dieValue}`,
        detail: `Place ${AREA_WORDS[category].tile} here with a die that shows ${dieValue}, next to a tile you have. Each worker you pay changes the die by ${has(8) ? 'up to 2' : '1'}.`,
        more: CATEGORY_META[category].summary,
        art: (
          <svg width={150} height={150} viewBox="-36 -36 72 72" aria-hidden="true">
            <polygon points={hexPoints(0, 0, 30)} fill={pal.emptyFill} stroke={pal.stroke} strokeWidth="2" />
            <polygon points={hexPoints(0, 0, 26.7)} fill="none" stroke={pal.bevel} strokeWidth="1.2" strokeOpacity="0.65" />
            <rect x="-13.5" y="-13.5" width="27" height="27" rx="5.5" fill="rgba(252, 245, 228, 0.86)" stroke="rgba(48, 28, 12, 0.55)" strokeWidth="1.2" />
            <DiePipsGroup value={dieValue} scale={0.96} />
          </svg>
        ),
      };
    }
  }
}

/** Something that can be done with the piece on the card, and what it costs. */
export interface PieceOffer { label: string; onConfirm: () => void }

export const ResourceInspectorModal: React.FC<{
  target: InspectorTarget | null;
  playerCount?: number;
  me?: CobPlayerState | null;
  onClose: () => void;
  offers?: readonly PieceOffer[];
  /** What comes of it, or why nothing can be done with the piece right now. */
  note?: string | null;
}> = ({ target, playerCount = 2, me = null, onClose, offers = [], note = null }) => {
  // The tap that opened the card must not press its button, too.
  const fresh = useFreshScreen(target ? JSON.stringify(target) : 'closed', 600);
  if (!target) return null;
  const { ribbon, title, detail, more, art } = describePiece(target, playerCount, me);
  return (
    <div className="modal-backdrop cob-modal-backdrop" style={{ zIndex: 135 }} onClick={onClose}>
      <div className="cob-parchment-panel cob-modal cob-inspector" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="cob-burgundy-ribbon cob-modal-head">
          <span>{ribbon}</span>
          <button type="button" className="cob-btn-wood cob-modal-close" onClick={onClose} aria-label={`Close: ${title}`}><X size={18} /></button>
        </div>
        <div className="cob-inspector-body">
          <div className="cob-inspector-art">{art}</div>
          <div className="cob-inspector-copy">
            <h3 className="font-display">{title}</h3>
            <p>{detail}</p>
            {more && <p className="is-more">{more}</p>}
          </div>
        </div>
        {(offers.length > 0 || note) && (
          <div className="cob-inspector-cta" {...fresh}>
            {note && <p>{note}</p>}
            {offers.map((o, i) => (
              <button key={o.label} type="button" autoFocus={i === 0} className="cob-btn-burgundy" onClick={o.onConfirm}>{o.label}</button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// === ALL THE RULES ===
const HelpBox: React.FC<{ art?: React.ReactNode; title: string; children: React.ReactNode }> = ({ art, title, children }) => (
  <div className="cob-parchment-inset cob-help-box">
    {art && <div>{art}</div>}
    <div>
      <strong>{title}</strong>
      {children}
    </div>
  </div>
);

const HELP_TABS = [
  ['tiles', 'Dice and tiles'],
  ['buildings', 'Buildings'],
  ['yellow', 'Yellow tiles'],
  ['points', 'Points'],
  ['expansions', 'Expansions'],
] as const;

const SAMPLE_TILES: HexTile[] = [
  { id: 'help_a', category: 'animal', animalType: 'cow', animalCount: 4 },
  { id: 'help_s', category: 'ship' },
  { id: 'help_c', category: 'castle' },
  { id: 'help_m', category: 'mine' },
  { id: 'help_b', category: 'building', buildingType: 'city_hall' },
  { id: 'help_k', category: 'knowledge', knowledgeId: 8 },
];

export const IconHelpModal: React.FC<{
  open: boolean;
  playerCount: number;
  onClose: () => void;
}> = ({ open, playerCount, onClose }) => {
  const [tab, setTab] = useState<(typeof HELP_TABS)[number][0]>('tiles');
  if (!open) return null;
  const token = (src: string) => <img src={src} alt="" width={44} height={44} style={{ objectFit: 'contain' }} />;

  return (
    <div className="modal-backdrop cob-modal-backdrop" style={{ zIndex: 135 }} onClick={onClose}>
      <div className="cob-parchment-panel cob-modal cob-help" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="All the rules">
        <div className="cob-burgundy-ribbon cob-modal-head">
          <h2 className="font-display">All the rules</h2>
          <button type="button" className="cob-btn-wood cob-modal-close" onClick={onClose} aria-label="Close: All the rules"><X size={18} /></button>
        </div>

        <div className="cob-help-tabs" role="tablist" aria-label="Rules">
          {HELP_TABS.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'cob-btn-burgundy' : 'cob-btn-parchment'} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>

        <div className="cob-help-body" key={tab}>
          {tab === 'tiles' && (
            <>
              <HelpBox title="Your two dice" art={<DieFaceSvg value={4} color="#2563eb" size={42} />}>
                Each die does one thing: take a tile from the depot with its number, place a stored tile on a space with its number, sell the goods with its number, or get 2 workers.
              </HelpBox>
              <HelpBox title="Workers" art={token(WORKER_IMAGE_URL)}>Each worker you pay changes a die by 1, up or down. 6 and 1 are neighbors.</HelpBox>
              <HelpBox title="Silver" art={token(COIN_IMAGE_URL)}>Once per turn, 2 silver buy a tile from the Black Market. You need no die for it.</HelpBox>
              <HelpBox title="Where a tile may go" art={token(HEX_BACK_BLACK_URL)}>
                A new tile waits in your storage, which holds 3. It goes on an empty space of its color, next to a tile you have.
              </HelpBox>
              <HelpBox title="Goods" art={<GoodsCrateBadge colorIndex={3} size={42} />}>
                Ships bring them. A die sells all goods with its number at once: {playerCount} points for each piece, and 1 silver.
              </HelpBox>
              <HelpBox title="Who goes first" art={<span className="cob-turn-chip">1st</span>}>
                Whoever has moved ahead the most with ships. On the same step, the one who came last goes first.
              </HelpBox>
              {SAMPLE_TILES.map((tile) => (
                <HelpBox key={tile.id} title={CATEGORY_META[tile.category].name} art={<HexTileSvg tile={tile} size={62} />}>{CATEGORY_META[tile.category].summary}</HelpBox>
              ))}
            </>
          )}

          {tab === 'buildings' && [...ALL_BUILDINGS, 'white_castle' as const, 'crane' as const].map((bt) => (
            <HelpBox key={bt} title={BUILDING_META[bt].name} art={<HexTileSvg tile={{ id: `help_${bt}`, category: 'building', buildingType: bt, isBlackDepot: bt === 'crane' }} size={64} />}>
              {BUILDING_META[bt].summary}
            </HelpBox>
          ))}

          {tab === 'yellow' && Object.values(KNOWLEDGE_TILES).map((km) => (
            <HelpBox key={km.id} title={km.name} art={<HexTileSvg tile={{ id: `hk_${km.id}`, category: 'knowledge', knowledgeId: km.id }} size={62} />}>{km.description}</HelpBox>
          ))}

          {tab === 'points' && (
            <>
              <HelpBox title="Fill an area">
                When you fill the last space of an area, you get points for its size, and extra points for the phase.
                <ul className="cob-help-chips">{[1, 2, 3, 4, 5, 6, 7, 8].map((size) => <li key={size}>{count(size, 'space')}: {getRegionSizeVp(size)}</li>)}</ul>
                <ul className="cob-help-chips">{PHASE_LETTERS.map((phase) => <li key={phase} className="is-phase">Phase {phase}: {PHASE_COMPLETION_BONUS[phase]}</li>)}</ul>
              </HelpBox>
              <HelpBox title="Fill a color">
                The first player to fill all spaces of a color gets {getColorBonusVp(playerCount, 'large')} points, the second one {getColorBonusVp(playerCount, 'small')}.
              </HelpBox>
              <HelpBox title="At the end">
                1 point for each silver, for each piece of goods and for every 2 workers you still have, and the points of your yellow tiles and shields.
              </HelpBox>
              <HelpBox title="With equal points">Whoever has more empty spaces wins. If that is equal, too, whoever is later in the turn order.</HelpBox>
            </>
          )}

          {tab === 'expansions' && (
            <>
              <HelpBox title="Shields">
                Before you use a die, both dice together can take a shield from a depot. Both must show its number, and workers can change them. It goes on one of your
                castles. After every phase each shield costs 1 silver, or it is gone. A shield and a yellow tile that do the same do not add up.
              </HelpBox>
              <HelpBox title="Inns" art={<HexTileSvg tile={{ id: 'help_i', category: 'inn', isBlackDepot: true }} size={62} />}>
                Each phase one more inn lies next to the Black Market. It costs 2 silver, like the other tiles there. {CATEGORY_META.inn.summary}
              </HelpBox>
              <HelpBox title="Border Posts">
                On this map, connecting 2 posts gives you the extra points of the phase. The third one gives them again, and a bonus for the first two players who have all three.
              </HelpBox>
              <HelpBox title="Geese" art={<HexTileSvg tile={{ id: 'help_g', category: 'animal', animalType: 'goose', animalCount: 2, isBlackDepot: true }} size={62} />}>
                They give 2 points, and one other kind of animal in the pasture scores once more. They give 2 points again whenever you add animals there.
              </HelpBox>
              {Object.values(SHIELD_META).map((s) => (
                <HelpBox key={s.kind} title={`${s.name}: ${s.endVp} points`} art={<img src={SHIELD_IMAGE_URLS[s.kind]} alt="" width={50} height={57} />}>{s.description}</HelpBox>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
