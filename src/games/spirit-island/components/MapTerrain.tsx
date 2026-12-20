import { useRef, useState } from 'react';
import { BookOpen, ChevronDown, Layers } from 'lucide-react';
import type { BoardId, TerrainType } from '../engine/types';
import { TERRAIN_META } from './ElementIcon';
import { PieceFigure, type MapPiece } from './MapPieces';

// Unmarked mountain ranges, canopy, dunes and river channels sampled from the Workshop's
// painted thematic maps (NE, NW, W, SE and E). The balanced-board ocean supplies the surf ink.
const textures: Record<TerrainType | 'ocean', string> = {
  jungle: new URL('./mapTerrain/jungle.webp', import.meta.url).href,
  mountain: new URL('./mapTerrain/mountain.webp', import.meta.url).href,
  sands: new URL('./mapTerrain/sands.webp', import.meta.url).href,
  wetlands: new URL('./mapTerrain/wetlands.webp', import.meta.url).href,
  ocean: new URL('./mapTerrain/ocean.webp', import.meta.url).href,
};

const preference = 'spirit-island-map-art';

export function useTerrainArt() {
  const [illustrated, setIllustrated] = useState(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = window.localStorage.getItem(preference);
      if (saved) return saved === 'illustrated';
    } catch { /* Private sessions can disable storage. */ }
    return !window.matchMedia?.('(prefers-contrast: more)').matches;
  });
  const toggle = () => {
    const next = !illustrated;
    setIllustrated(next);
    try { window.localStorage.setItem(preference, next ? 'illustrated' : 'plain'); }
    catch { /* Keep the preference for this session. */ }
  };
  return { illustrated, toggle };
}

export function TerrainPaint({ prefix }: { prefix: string }) {
  return <>
    <linearGradient id={prefix + '-shade'} x1="0%" y1="0%" x2="45%" y2="100%">
      <stop stopColor="#fff3cf" stopOpacity=".14" />
      <stop offset=".4" stopColor="#e9ddb0" stopOpacity=".02" />
      <stop offset="1" stopColor="#273828" stopOpacity=".18" />
    </linearGradient>
    {(Object.keys(TERRAIN_META) as TerrainType[]).map(terrain => (
      <pattern key={terrain} className="si-terrain-print" id={prefix + '-' + terrain}
        patternUnits="userSpaceOnUse" width="196" height="115">
        <rect width="196" height="115" fill={TERRAIN_META[terrain].fill} />
        <image href={textures[terrain]} width="196" height="115" preserveAspectRatio="none" />
      </pattern>
    ))}
    <pattern id={prefix + '-ocean'} patternUnits="userSpaceOnUse" width="35" height="25">
      <rect width="35" height="25" fill="#458f9c" />
      <image href={textures.ocean} width="35" height="25" preserveAspectRatio="none" opacity=".6" />
    </pattern>
  </>;
}

const figureKey: { piece: MapPiece['kind']; label: string; sacred?: boolean }[] = [
  { piece: 'explorer', label: 'Explorer' }, { piece: 'dahan', label: 'Dahan' },
  { piece: 'town', label: 'Town' }, { piece: 'presence', label: 'Presence' },
  { piece: 'city', label: 'City' }, { piece: 'presence', label: 'Sacred Site', sacred: true },
  { piece: 'blight', label: 'Blight' },
];

export function MapTools({ illustrated, toggle, boards, boardView, onBoardView, tokenPowers, oceans, innerLands }: {
  illustrated: boolean;
  toggle: () => void;
  boards: BoardId[];
  tokenPowers: boolean;
  oceans?: boolean;
  innerLands?: boolean;
  boardView: BoardId | '';
  onBoardView: (value: BoardId | '') => void;
}) {
  const keyRef = useRef<HTMLDetailsElement>(null);
  return <div className="si-map-tools">
    <details ref={keyRef} className="si-map-key" onKeyDown={event => {
      if (event.key === 'Escape' && keyRef.current?.open) {
        event.stopPropagation();
        keyRef.current.open = false;
        keyRef.current.querySelector('summary')?.focus();
      }
    }} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null) && keyRef.current) keyRef.current.open = false;
    }}>
      <summary><BookOpen size={14} aria-hidden="true" />Map key<ChevronDown size={12} aria-hidden="true" /></summary>
      <div className="si-map-key-sheet">
        <ul className="si-map-figure-key">
          {figureKey.map(({ piece, label, sacred }) => <li key={label}>
            <svg viewBox="-15 -29 30 32" aria-hidden="true">
              <PieceFigure piece={{ kind: piece, key: piece, count: sacred ? 2 : 1, sacred, color: '#8b64ba' }} />
            </svg>
            {label}
          </li>)}
          <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2,12 Q6,8 10,12 T18,12 M5,16 Q9,12 13,16 T21,16" fill="none" stroke="#96e4e2" strokeWidth="1.8" /></svg>Coastal land</li>
        </ul>
        <p className="si-key-ocean">{oceans ? 'Each board’s Ocean touches its lands 1, 2, and 3. Powers can reach an Ocean while Ocean’s Hungry Grasp has Presence on its board.'
          : 'The letter inside the wave marks each board’s Ocean. Lands 1, 2, and 3 touch it.'}</p>
        <div className="si-map-mark-key">
          <span><b className="si-key-ravage">R</b>Ravage</span>
          <span><b className="si-key-build">B</b>Build</span>
          <span><b className="si-key-defend">D</b>Defend</span>
          <span><b className="si-key-skip">×</b>Skip Invaders</span>
          {innerLands && <span><b className="si-key-inner">♥</b>Inner land</span>}
          {tokenPowers && <>
            <span><b className="si-key-wilds" aria-hidden="true"><svg viewBox="0 0 12 12"><path d="M2.5,9 Q1.2,2.5 9,2 Q10,8 2.5,9 M3,8.5 7.5,4" fill="none" stroke="currentColor" strokeWidth="1.1" /></svg></b>Wilds</span>
            <span><b className="si-key-disease" aria-hidden="true"><svg viewBox="0 0 12 12" fill="currentColor"><circle cx="6" cy="3" r="1.8" /><circle cx="3.5" cy="7.6" r="1.8" /><circle cx="8.5" cy="7.6" r="1.8" /></svg></b>Disease</span>
            <span><b className="si-key-beasts" aria-hidden="true"><svg viewBox="0 0 12 12" fill="currentColor"><ellipse cx="6" cy="8" rx="2.5" ry="2" /><circle cx="2.6" cy="5.4" r="1.1" /><circle cx="4.8" cy="3.3" r="1.1" /><circle cx="7.2" cy="3.3" r="1.1" /><circle cx="9.4" cy="5.4" r="1.1" /></svg></b>Beasts</span>
            <span><b className="si-key-strife" aria-hidden="true"><svg viewBox="0 0 12 12"><path d="M7.2,1.8 4,6.2 8,5.8 4.8,10.2" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg></b>Strife</span>
          </>}
        </div>
        <button type="button" className="si-terrain-switch" aria-pressed={illustrated} onClick={toggle}>
          <Layers size={15} aria-hidden="true" /> Illustrated terrain
          <span className="si-switch-track" aria-hidden="true"><span /></span>
        </button>
      </div>
    </details>
    {boards.length > 1 && <div className="si-map-view" role="group" aria-label="Map view">
      <button type="button" aria-pressed={boardView === ''} onClick={() => onBoardView('')}>Whole island</button>
      {boards.map(id => <button type="button" key={id} aria-pressed={boardView === id}
        title={'Zoom to Board ' + id} aria-label={'Board ' + id} onClick={() => onBoardView(id)}><span className="si-map-view-word">Board </span>{id}</button>)}
    </div>}
  </div>;
}
