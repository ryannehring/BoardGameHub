import React, { useId, useState } from 'react';
import { BookOpen, HelpCircle, X } from 'lucide-react';
import { RollingDie } from '../../hub/RollingDie';
import {
  COIN_IMAGE_URL,
  getHexTileImageUrl,
  GOODS_IMAGE_URLS,
  HEX_BACK_BLACK_URL,
  SHIELD_IMAGE_URLS,
  WORKER_IMAGE_URL,
} from './assets';
import { getEstateMap } from './cobEngine';
import {
  ALL_BUILDINGS,
  ANIMAL_META,
  BUILDING_META,
  CATEGORY_META,
  getColorBonusVp,
  getRegionSizeVp,
  GOODS_META,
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
  TileCategory,
  TileKind,
} from './types';

/** Adds a layout box around its children on phones only; on desktop they render exactly where they always did. */
export const PhoneWrap: React.FC<{
  on: boolean;
  className: string;
  innerRef?: React.Ref<HTMLDivElement>;
  children: React.ReactNode;
}> = ({ on, className, innerRef, children }) =>
  on ? (
    <div className={className} ref={innerRef}>
      {children}
    </div>
  ) : (
    <>{children}</>
  );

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
}> = ({ tile, size = 56, selected = false, highlight = false }) => {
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

          {tile.category === 'building' && tile.buildingType && size <= 80 && (
            <>
              <rect
                x="15"
                y="67"
                width="70"
                height="14.5"
                rx="4"
                fill="rgba(34, 18, 8, 0.82)"
                stroke="rgba(245, 213, 122, 0.55)"
                strokeWidth="0.9"
              />
              <text x="50" y="77.5" textAnchor="middle" fill="#fde68a" fontSize="9.2" fontWeight="800">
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
            <g>
              <rect
                x="23"
                y="19"
                width="54"
                height="35"
                rx="6"
                fill="#fef9c3"
                stroke="#713f12"
                strokeWidth="2"
              />
              <text x="50" y="33" textAnchor="middle" fill="#854d0e" fontSize="11" fontWeight="900">
                #{km.id}
              </text>
              <text x="50" y="47.5" textAnchor="middle" fill="#1e293b" fontSize="11" fontWeight="800">
                {km.shortIconText}
              </text>
              <rect
                x="16"
                y="60"
                width="68"
                height="16"
                rx="5"
                fill={km.kind === 'endgame' ? '#6d141c' : '#2e1a0c'}
              />
              <text
                x="50"
                y="71.5"
                textAnchor="middle"
                fill={km.kind === 'endgame' ? '#fde9b2' : '#fde047'}
                fontSize="9.5"
                fontWeight="800"
              >
                {km.kind === 'endgame' ? 'ENDGAME' : 'PASSIVE'}
              </text>
            </g>
          )}
        </>
      )}
    </svg>
  );
};

/** Miniature 37-hex preview of any player's estate (matches DIGIDICED's left opponent mini-boards!) */
export const MiniEstateSvg: React.FC<{
  player: CobPlayerState;
  size?: number;
}> = ({ player, size = 56 }) => {
  const estate = getEstateMap(player.estateId);
  const r = 6.2;
  const sqrt3 = Math.sqrt(3);

  return (
    <svg width={size} height={size} viewBox="-50 -46 100 92" style={{ display: 'block', flexShrink: 0 }}>
      <circle cx="0" cy="0" r="44" fill="#2c190d" stroke="#b58947" strokeWidth="2.4" />
      {estate.hexes.map((hex) => {
        const cx = r * sqrt3 * (hex.q + hex.r / 2);
        const cy = r * 1.5 * hex.r;
        const filled = Boolean(player.estateTiles[hex.id]);
        const pal = DIGI_TERRAIN[hex.category];
        return (
          <polygon
            key={hex.id}
            points={hexPoints(cx, cy, r - 0.5)}
            fill={filled ? pal.fill : pal.emptyFill}
            fillOpacity={filled ? 1 : 0.42}
            stroke={filled ? '#fef9c3' : '#1f1208'}
            strokeWidth={filled ? 0.9 : 0.6}
          />
        );
      })}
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
  | { kind: 'goods'; colorIndex: 1 | 2 | 3 | 4 | 5 | 6; count?: number }
  /** Touch only: an empty Estate space, which a mouse explains through its hover title */
  | { kind: 'hex'; category: TileCategory; dieValue: 1 | 2 | 3 | 4 | 5 | 6 };

export const WorkerTokenIcon: React.FC<{
  size?: number;
  title?: string;
  onClick?: (e: React.MouseEvent) => void;
}> = ({ size = 20, title = 'Worker Token (±1 die) — Click to enlarge', onClick }) => (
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
}> = ({ size = 18, title = 'Silverling Coin — Click to enlarge', onClick }) => (
  <img
    src={COIN_IMAGE_URL}
    alt="Silverling"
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
            className="cob-fine"
            style={{
              position: 'absolute',
              top: -5,
              right: -6,
              padding: '1px 4px',
              borderRadius: 99,
              background: '#2b160a',
              border: '1.2px solid #f5d57a',
              color: '#fef08a',
              fontSize: 9.5,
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

// === ENLARGED PIECE, WORKER, SILVERLING, GOODS & BLACK MARKET INSPECTOR ===
export const ResourceInspectorModal: React.FC<{
  target: InspectorTarget | null;
  playerCount?: number;
  onClose: () => void;
  /** Touch: the confirm button for the inspected piece (take / buy / sell), shown under its rules */
  action?: { label: string; onConfirm: () => void } | null;
  /** Touch: why the inspected piece cannot be taken, bought or sold right now */
  note?: string | null;
}> = ({ target, playerCount = 2, onClose, action = null, note = null }) => {
  if (!target) return null;

  let ribbon = 'Inspector';
  let title = '';
  let detail = '';
  let extraNote: string | null = null;
  let artwork: React.ReactNode = null;

  if (target.kind === 'tile') {
    const { tile } = target;
    const cat = CATEGORY_META[tile.category];
    const bldg = tile.buildingType ? BUILDING_META[tile.buildingType] : null;
    const anim = tile.animalType ? ANIMAL_META[tile.animalType] : null;
    const km = tile.knowledgeId ? KNOWLEDGE_TILES[tile.knowledgeId] : null;

    ribbon = `${cat.name}${tile.isBlackDepot ? ' • Black Market' : ''}`;
    title = bldg
      ? bldg.name
      : anim
      ? `${tile.animalCount ?? 2} ${anim.name}`
      : km
      ? `Knowledge #${km.id}: ${km.name}`
      : cat.name;
    detail = bldg ? bldg.summary : km ? km.description : cat.summary;
    if (tile.category === 'building') {
      extraNote =
        'Rule: Max 1 of each Building type per connected city region (unless you own Knowledge #1).';
    }
    artwork = <HexTileSvg tile={tile} size={184} />;
  } else if (target.kind === 'worker') {
    ribbon = 'Resource Token • Die Modifier';
    title = 'Worker Token (±1 Die)';
    detail =
      'Spend 1 Worker token to adjust any rolled die by +1 or -1 when taking from a Depot, placing a hex on your Estate, or selling Goods. Die values wrap circularly between 1 and 6!';
    extraNote =
      'Tips: Spend any die to gain +2 Workers (+4 with Knowledge #14, +1 Silverling with #13). Knowledge #8 makes each Worker shift by ±2! Every 2 leftover Workers score +1 VP at game end.';
    artwork = (
      <img
        src={WORKER_IMAGE_URL}
        alt="Worker Token"
        style={{
          width: 176,
          height: 176,
          objectFit: 'contain',
          filter: 'drop-shadow(0 8px 18px rgba(24, 12, 4, 0.5))',
          display: 'block',
        }}
      />
    );
  } else if (target.kind === 'silverling') {
    ribbon = 'Currency • Black Market';
    title = 'Silverling Coin';
    detail =
      'Once per turn — without spending a die — you may spend 2 Silverlings to purchase any 1 hex tile from the Central Black Market straight into your Tile Storage.';
    extraNote =
      'Income: Earn +1 Silverling per Silver Mine at the end of each Phase (A–E), +1 when selling Goods (+2 with Knowledge #3), or +2 immediately from building a Bank. Leftover Silverlings score +1 VP each at game end.';
    artwork = (
      <img
        src={COIN_IMAGE_URL}
        alt="Silverling Coin"
        style={{
          width: 184,
          height: 184,
          objectFit: 'contain',
          filter: 'drop-shadow(0 8px 18px rgba(24, 12, 4, 0.5))',
          display: 'block',
        }}
      />
    );
  } else if (target.kind === 'black_market') {
    ribbon = 'Central Depot • Bonus Action';
    title = 'The Black Market (2 Silverlings)';
    detail =
      'Once on your turn (as a free extra action requiring no die), spend 2 Silverlings to buy any dark-backed hex tile from the Central Black Market and place it directly into your Tile Storage.';
    extraNote =
      'Fresh Black Market tiles are stocked at the start of each Phase (4 in 2P, 6 in 3P, 8 in 4P). With Knowledge #6 (Open Markets), you can also spend 2 Silverlings to buy from numbered Depots 1–6!';
    artwork = (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <img
            src={COIN_IMAGE_URL}
            alt="Silverling"
            style={{ width: 72, height: 72, objectFit: 'contain', filter: 'drop-shadow(0 4px 10px rgba(24,12,4,0.45))' }}
          />
          <img
            src={COIN_IMAGE_URL}
            alt="Silverling"
            style={{ width: 72, height: 72, objectFit: 'contain', filter: 'drop-shadow(0 4px 10px rgba(24,12,4,0.45))' }}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <img
            src={HEX_BACK_BLACK_URL}
            alt="Black Market hex back"
            style={{ width: 88, height: 88, objectFit: 'contain', filter: 'drop-shadow(0 4px 10px rgba(24,12,4,0.45))' }}
          />
          <HexTileSvg tile={{ id: 'bm_preview', category: 'castle', isBlackDepot: true }} size={108} />
        </div>
      </div>
    );
  } else if (target.kind === 'goods') {
    const gm = GOODS_META[target.colorIndex];
    ribbon = `Trade Goods • Die ${target.colorIndex}`;
    title = `${gm.name}${target.count !== undefined ? ` (×${target.count} Stored)` : ''}`;
    detail = `Spend a die matching ${target.colorIndex} (or adjust with Workers) to sell ALL stored tiles of this Trade Good at once! Each sold tile scores +${playerCount} VP (${playerCount}-player game), plus you earn +1 Silverling (+2 with Knowledge #3).`;
    extraNote =
      'Collect Goods from numbered Depots by placing Ship tiles on your Estate. You can store up to 3 different Goods colors at once. Unsold Goods still score +1 VP each at game end!';
    artwork = (
      <img
        src={GOODS_IMAGE_URLS[target.colorIndex]}
        alt={gm.name}
        style={{
          width: 180,
          height: 180,
          objectFit: 'cover',
          borderRadius: 12,
          border: `3px solid ${gm.stroke}`,
          boxShadow: '0 8px 22px rgba(24, 12, 4, 0.5)',
          display: 'block',
        }}
      />
    );
  } else if (target.kind === 'hex') {
    const cat = CATEGORY_META[target.category];
    const pal = DIGI_TERRAIN[target.category];
    ribbon = `Empty Estate Space • Die ${target.dieValue}`;
    title = `${cat.name} Space [${target.dieValue}]`;
    detail = `Only a ${cat.name} tile fits here. Place it with a die showing ${target.dieValue} (each Worker you spend shifts the die by 1), next to a tile already on the Estate.`;
    extraNote = `${cat.name}: ${cat.summary}`;
    artwork = (
      <svg
        width={150}
        height={150}
        viewBox="-36 -36 72 72"
        style={{ display: 'block' }}
        role="img"
        aria-label={`Empty ${cat.name} space for die ${target.dieValue}`}
      >
        <polygon points={hexPoints(0, 0, 30)} fill={pal.emptyFill} stroke={pal.stroke} strokeWidth="2" />
        <polygon
          points={hexPoints(0, 0, 26.7)}
          fill="none"
          stroke={pal.bevel}
          strokeWidth="1.2"
          strokeOpacity="0.65"
        />
        <rect
          x="-13.5"
          y="-13.5"
          width="27"
          height="27"
          rx="5.5"
          fill="rgba(252, 245, 228, 0.86)"
          stroke="rgba(48, 28, 12, 0.55)"
          strokeWidth="1.2"
        />
        <DiePipsGroup value={target.dieValue} scale={0.96} />
      </svg>
    );
  }

  return (
    <div className="modal-backdrop cob-modal-backdrop" style={{ zIndex: 135 }} onClick={onClose}>
      <div
        className="cob-parchment-panel cob-modal cob-inspector"
        style={{ width: '92%', maxWidth: 540, padding: 20 }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div
          className="cob-burgundy-ribbon"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 14px',
            marginBottom: 16,
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            {ribbon}
          </span>
          <button
            type="button"
            className="cob-btn-wood cob-modal-close"
            style={{ padding: '2px 7px' }}
            onClick={onClose}
            aria-label="Close inspector"
          >
            <X size={15} />
          </button>
        </div>

        <div className="cob-inspector-body" style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap', justifyContent: 'center' }}>
          <div className="cob-inspector-art" style={{ flexShrink: 0 }}>{artwork}</div>
          <div className="cob-inspector-copy" style={{ flex: 1, minWidth: 220 }}>
            <h3 className="font-display" style={{ margin: '0 0 8px', fontSize: 22, color: '#5c1018' }}>
              {title}
            </h3>
            <p style={{ margin: 0, fontSize: 14, color: '#2c1b0e', lineHeight: 1.55, fontWeight: 500 }}>
              {detail}
            </p>
            {extraNote && (
              <p style={{ margin: '10px 0 0', fontSize: 12, color: '#6b4a2b', lineHeight: 1.45 }}>
                {extraNote}
              </p>
            )}
          </div>
        </div>

        {/* Touch: confirm the take / buy / sale here, or read why it is not possible yet */}
        {(action || note) && (
          <div className="cob-inspector-cta">
            {note && <p className="cob-inspector-note">{note}</p>}
            {action && (
              <button type="button" className="cob-btn-burgundy cob-inspector-confirm" onClick={action.onConfirm}>
                {action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// Backwards-compatible wrapper for tile-only callers
export const TileInspectorModal: React.FC<{
  tile: HexTile | null;
  onClose: () => void;
}> = ({ tile, onClose }) => (
  <ResourceInspectorModal
    target={tile ? { kind: 'tile', tile } : null}
    onClose={onClose}
  />
);

// === FULL VISUAL ICON & RULES HELP GUIDE MODAL (PARCHMENT & BURGUNDY STYLE) ===
export const IconHelpModal: React.FC<{
  open: boolean;
  playerCount: number;
  onClose: () => void;
}> = ({ open, playerCount, onClose }) => {
  const [tab, setTab] = useState<'terrains' | 'buildings' | 'knowledge' | 'shields' | 'scoring'>('terrains');

  if (!open) return null;

  const sampleTiles: { cat: TileKind; tile: HexTile }[] = [
    { cat: 'castle', tile: { id: 'help_c', category: 'castle' } },
    { cat: 'mine', tile: { id: 'help_m', category: 'mine' } },
    { cat: 'ship', tile: { id: 'help_s', category: 'ship' } },
    { cat: 'animal', tile: { id: 'help_a', category: 'animal', animalType: 'cow', animalCount: 4 } },
    { cat: 'building', tile: { id: 'help_b', category: 'building', buildingType: 'city_hall' } },
    { cat: 'knowledge', tile: { id: 'help_k', category: 'knowledge', knowledgeId: 8 } },
    { cat: 'inn', tile: { id: 'help_i', category: 'inn', isBlackDepot: true } },
  ];

  return (
    <div className="modal-backdrop cob-modal-backdrop" style={{ zIndex: 120 }} onClick={onClose}>
      <div
        className="cob-parchment-panel cob-modal cob-help"
        style={{
          width: '94%',
          maxWidth: 880,
          maxHeight: '88dvh',
          display: 'flex',
          flexDirection: 'column',
          padding: 18,
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Piece and Icon Guide"
      >
        <div
          className="cob-burgundy-ribbon cob-help-head"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 16px',
            marginBottom: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <HelpCircle className="cob-help-icon" size={20} color="#fde047" />
            <h2 className="font-display cob-help-title" style={{ margin: 0, fontSize: 20, color: '#fde9b2' }}>
              The Castles of Burgundy — Piece &amp; Icon Guide
            </h2>
          </div>
          <button type="button" className="cob-btn-wood cob-modal-close" onClick={onClose} aria-label="Close guide">
            <X size={14} /> Close
          </button>
        </div>

        {/* Tab Bar */}
        <div className="cob-help-tabs" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          {(
            [
              ['terrains', 'Terrains & Die Actions'],
              ['buildings', 'Buildings'],
              ['knowledge', 'Knowledge Tiles'],
              ['shields', 'Shields & Expansions'],
              ['scoring', 'Scoring & Phases'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={tab === id ? 'cob-btn-burgundy' : 'cob-btn-parchment'}
              style={{ fontSize: 12.5, padding: '6px 12px' }}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div style={{ overflowY: 'auto', flex: 1, paddingRight: 4 }}>
          {tab === 'terrains' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div
                className="cob-parchment-inset"
                style={{
                  padding: 12,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <DieFaceSvg value={4} color="#2563eb" size={36} />
                  <div style={{ fontSize: 12 }}>
                    <strong style={{ color: '#5c1018' }}>Your 2 Dice</strong>
                    <div style={{ color: '#452b15' }}>
                      Spend each die for 1 action: Take a Hex from a matching Depot, Place a stored Hex onto a matching Estate pip, Sell matching Goods, or Take +2 Workers.
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <img
                    src={WORKER_IMAGE_URL}
                    alt="Worker token"
                    style={{
                      width: 38,
                      height: 38,
                      objectFit: 'contain',
                      filter: 'drop-shadow(0 2px 3px rgba(24,12,4,0.45))',
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ fontSize: 12 }}>
                    <strong style={{ color: '#5c1018' }}>Workers (±1 Die)</strong>
                    <div style={{ color: '#452b15' }}>
                      Automatically spend 1 Worker per ±1 die shift (wraps <strong>1 ↔ 6</strong>!). With Knowledge #8, each Worker shifts by ±2!
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <img
                    src={COIN_IMAGE_URL}
                    alt="Silverling coin"
                    style={{
                      width: 38,
                      height: 38,
                      objectFit: 'contain',
                      filter: 'drop-shadow(0 2px 3px rgba(24,12,4,0.45))',
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ fontSize: 12 }}>
                    <strong style={{ color: '#5c1018' }}>Silverlings (Black Market)</strong>
                    <div style={{ color: '#452b15' }}>
                      Once per turn (no die needed!), spend <strong>2 Silverlings</strong> to buy any hex from the Central Black Depot straight into storage.
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(340px, 100%), 1fr))', gap: 9 }}>
                {sampleTiles.map(({ cat, tile }) => {
                  const m = CATEGORY_META[cat];
                  return (
                    <div
                      key={cat}
                      className="cob-parchment-inset"
                      style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 10 }}
                    >
                      <div style={{ flexShrink: 0 }}>
                        <HexTileSvg tile={tile} size={62} />
                      </div>
                      <div>
                        <div style={{ fontWeight: 800, color: '#5c1018', fontSize: 14 }}>
                          {m.name}
                        </div>
                        <div style={{ fontSize: 12, color: '#3b2412', lineHeight: 1.4 }}>
                          {m.summary}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="cob-parchment-inset" style={{ padding: 12 }}>
                <div style={{ fontWeight: 800, fontSize: 12.5, color: '#5c1018', marginBottom: 8 }}>
                  GOODS CRATES (Match Die 1–6 to Sell for {playerCount} VP each + 1 Silverling)
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {([1, 2, 3, 4, 5, 6] as const).map((c) => (
                    <span key={c} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600 }}>
                      <GoodsCrateBadge colorIndex={c} size={24} />
                      <span>{GOODS_META[c].name}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'buildings' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(340px, 100%), 1fr))', gap: 9 }}>
              {[...ALL_BUILDINGS, 'white_castle' as const, 'crane' as const].map((bt) => {
                const m = BUILDING_META[bt];
                return (
                  <div
                    key={bt}
                    className="cob-parchment-inset"
                    style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 10 }}
                  >
                    <div style={{ flexShrink: 0 }}>
                      <HexTileSvg tile={{ id: `help_${bt}`, category: 'building', buildingType: bt, isBlackDepot: bt === 'crane' }} size={64} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: 14, color: '#5c1018' }}>{m.name}</div>
                      <div style={{ fontSize: 12, color: '#3b2412', lineHeight: 1.4 }}>{m.summary}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'knowledge' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))', gap: 8 }}>
              {Object.values(KNOWLEDGE_TILES).map((km) => (
                <div
                  key={km.id}
                  className="cob-parchment-inset"
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 8 }}
                >
                  <div style={{ flexShrink: 0 }}>
                    <HexTileSvg tile={{ id: `hk_${km.id}`, category: 'knowledge', knowledgeId: km.id }} size={54} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 12.5, color: km.kind === 'endgame' ? '#6d141c' : '#3b2412' }}>
                      #{km.id} {km.name}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#4c321a', lineHeight: 1.35 }}>
                      {km.description}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'shields' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="cob-parchment-inset" style={{ padding: 12, fontSize: 12.5, color: '#3b2412', lineHeight: 1.5 }}>
                <strong style={{ color: '#5c1018' }}>The Shields.</strong> With both dice unspent, turn them into a pair
                (Workers may help) and take a Shield from that Depot instead of your 2 actions. Place it on one of your
                Castles, replacing any Shield there. At the end of every phase, before Mines pay out, each Shield costs
                1 Silverling or leaves the game. A Shield overrides a Knowledge tile with the same effect.
                <br />
                <strong style={{ color: '#5c1018' }}>The Inns.</strong> One Inn joins the stack beside the Black Market
                each phase and costs 2 Silverlings, using your one purchase for the turn.
                <br />
                <strong style={{ color: '#5c1018' }}>The Border Posts.</strong> On Estate #11, connecting 2 posts scores
                the current phase bonus. The 3rd post scores it again, plus the large bonus for the first player and the
                small bonus for the second.
                <br />
                <strong style={{ color: '#5c1018' }}>Geese.</strong> They score 2 VP plus one other livestock type in the
                pasture, and 2 VP again whenever you add livestock there. They count as a species for #24.
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: 8 }}>
                {Object.values(SHIELD_META).map((s) => (
                  <div key={s.kind} className="cob-parchment-inset" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 10 }}>
                    <img src={SHIELD_IMAGE_URLS[s.kind]} alt="" width={50} height={57} />
                    <div style={{ fontSize: 12, color: '#3b2412', lineHeight: 1.4 }}>
                      <strong style={{ color: '#5c1018', fontSize: 13 }}>
                        {s.name} (+{s.endVp} VP)
                      </strong>
                      <div>{s.description}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'scoring' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="cob-parchment-inset" style={{ padding: 12 }}>
                <div style={{ fontWeight: 800, color: '#5c1018', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <BookOpen size={14} /> Completing a Connected Color Region
                </div>
                <p style={{ margin: '0 0 8px', fontSize: 12.5, color: '#3b2412' }}>
                  Filling the last empty hex of any connected same-color region immediately scores <strong>Region Size VP + Current Phase Bonus VP</strong>!
                </p>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((sz) => (
                    <span
                      key={sz}
                      style={{
                        padding: '3px 8px',
                        borderRadius: 6,
                        background: '#3d2211',
                        color: '#fde9b2',
                        fontSize: 11.5,
                        fontWeight: 700,
                      }}
                    >
                      {sz} Hex{sz > 1 ? 'es' : ''}: +{getRegionSizeVp(sz)} VP
                    </span>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {PHASE_LETTERS.map((ph) => (
                    <span
                      key={ph}
                      style={{
                        padding: '3px 8px',
                        borderRadius: 6,
                        background: '#6d141c',
                        color: '#fde9b2',
                        fontSize: 11.5,
                        fontWeight: 700,
                      }}
                    >
                      Phase {ph}: +{PHASE_COMPLETION_BONUS[ph]} VP
                    </span>
                  ))}
                </div>
              </div>

              <div className="cob-parchment-inset" style={{ padding: 12 }}>
                <div style={{ fontWeight: 800, color: '#5c1018', marginBottom: 6 }}>
                  Color Completion Bonus Tiles ({playerCount} Players)
                </div>
                <p style={{ margin: 0, fontSize: 12.5, color: '#3b2412' }}>
                  1st player to fill ALL spaces of a single color claims the{' '}
                  <strong>Large Bonus (+{getColorBonusVp(playerCount, 'large')} VP)</strong>.
                  2nd player claims the{' '}
                  <strong>Small Bonus (+{getColorBonusVp(playerCount, 'small')} VP)</strong>.
                </p>
              </div>

              <div className="cob-parchment-inset" style={{ padding: 12 }}>
                <div style={{ fontWeight: 800, color: '#5c1018', marginBottom: 6 }}>
                  End-of-Game Final Scoring
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: '#3b2412', lineHeight: 1.6 }}>
                  <li><strong>Unsold Goods:</strong> +1 VP each</li>
                  <li><strong>Leftover Silverlings:</strong> +1 VP each</li>
                  <li><strong>Leftover Workers:</strong> +1 VP per 2 Workers</li>
                  <li><strong>Yellow Endgame Knowledge Tiles (#15–#26, #29):</strong> Scored per tile condition</li>
                  <li><strong>Tie-breaker:</strong> Fewest empty spaces remaining on your Estate!</li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
