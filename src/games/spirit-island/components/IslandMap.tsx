import { useId, useMemo, useState } from 'react';
import { getIslandLayout } from '../engine/boards';
import { getEffectiveDefend, isSacredSite, landMatchesInvaderCard } from '../engine/coreOps';
import type { BoardId, GameState, LandState } from '../engine/types';
import { TERRAIN_META } from './ElementIcon';
import { drawIsland } from './islandCartography';
import { MapAnnouncement, MapFeedbackLayer, useMapFeedback } from './MapFeedback';
import { arrangePieces, BoardPieces } from './MapPieces';
import { MapTools, TerrainPaint, useTerrainArt } from './MapTerrain';
import './islandTable.css';

interface IslandMapProps {
  state: GameState;
  suppressTargetHighlight?: boolean;
  onLandClick: (landId: string) => void;
}

function targetsFor(state: GameState, suppressed?: boolean) {
  const p = state.pending;
  if (suppressed || !p) return null;
  const mark = (ids: string[], color: string, source?: string) => ({ ids: new Set(ids), color, source });
  switch (p.type) {
    case 'place_presence': return mark(p.validLandIds, '#76f1fc');
    case 'target_power': return p.targetDef.targetType === 'land' ? mark(p.validLandIds, '#ffdc63') : null;
    case 'blight_cascade': return mark(p.validLandIds, '#ff8994', p.sourceLandId);
    case 'destroy_presence': return mark(p.validLandIds, '#ff8994');
    case 'choose_fear_land': return mark(p.validLandIds, '#e6b2ff');
    case 'prussia_land_rush': return mark(p.validLandIds, '#ffce81');
    case 'push_tokens': {
      const source = state.lands[p.sourceLandId];
      if (!source) return null;
      const canMove = p.allowedTypes.some(type => type === 'dahan' ? source.dahan > 0 : source.invaders.some(unit => unit.type === type));
      return mark(canMove ? source.adjacentLandIds : [], '#76f1fc', p.sourceLandId);
    }
    case 'gather_tokens': {
      const sources = state.lands[p.targetLandId]?.adjacentLandIds.filter(id => {
        const land = state.lands[id];
        return land && p.allowedTypes.some(type => type === 'dahan' ? land.dahan > 0 : land.invaders.some(unit => unit.type === type));
      });
      return mark(sources ?? [], '#96f7be', p.targetLandId);
    }
    default: return null;
  }
}

type MarkKind = 'ravage' | 'build' | 'blocked' | 'defend' | 'skip' | 'wilds' | 'disease';
interface LandMark { kind: MarkKind; label: string; value?: number }

function marksFor(state: GameState, land: LandState): LandMark[] {
  const marks: LandMark[] = [];
  if (land.skipInvaderActions) {
    marks.push({ kind: 'skip', label: 'Invader actions skipped' });
  } else if (land.invaders.length) {
    if (landMatchesInvaderCard(land, state.ravageCard)) marks.push({ kind: 'ravage', label: 'Ravage threatened' });
    if (landMatchesInvaderCard(land, state.buildCard)) {
      marks.push(land.disease ? { kind: 'blocked', label: 'Disease will prevent Build' } : { kind: 'build', label: 'Build threatened' });
    }
  }
  const defend = getEffectiveDefend(state, land);
  if (defend > 0) marks.push({ kind: 'defend', label: defend + ' Defend', value: defend });
  if (land.wilds) marks.push({ kind: 'wilds', label: land.wilds + ' Wilds', value: land.wilds });
  if (land.disease) marks.push({ kind: 'disease', label: land.disease + ' Disease', value: land.disease });
  return marks;
}

function LandMarks({ marks, width }: { marks: LandMark[]; width: number }) {
  if (!marks.length) return null;
  const sizes = marks.map(mark => mark.value ? 12.5 + String(mark.value).length * 4.8 : 13.5);
  const total = sizes.reduce((a, b) => a + b, 0);
  const scale = Math.min(1, width / total);
  let x = -total / 2;
  return <g transform={'scale(' + scale + ')'} aria-hidden="true">
    {marks.map((mark, i) => {
      const offset = x + 5.5;
      x += sizes[i];
      return <g className={'si-land-mark si-mark-' + mark.kind} data-island-token={mark.kind}
        key={mark.kind} transform={'translate(' + offset + ',0)'}>
        <title>{mark.label}</title>
        {mark.kind === 'defend' ? <path className="si-mark-face" d="M0,-5.4 5,-3.3 4.3,1.7 Q2.7,4.1 0,5.3 Q-2.7,4.1 -4.3,1.7 L-5,-3.3 Z" /> :
          <circle className="si-mark-face" r="5.1" />}
        {mark.kind === 'wilds' ?
          <path className="si-mark-glyph" d="M-2.6,2.3 Q-3.4,-2.3 2.8,-3 Q3.4,2.3 -2.6,2.3 M-2.7,2.5 1.4,-1.5" /> :
          mark.kind === 'disease' ? <g className="si-mark-spores"><circle cy="-1.9" r="1.4" /><circle cx="-1.8" cy="1.5" r="1.4" /><circle cx="1.8" cy="1.5" r="1.4" /></g> :
          <text className="si-mark-letter" y="2.7">{({ ravage: 'R', build: 'B', blocked: 'B', defend: 'D', skip: '×' })[mark.kind]}</text>}
        {mark.kind === 'blocked' && <path className="si-mark-glyph" d="M-3.5,3.7 3.5,-3.6" />}
        {mark.value && <text x="5.3" y="3.2" className="si-mark-value">{mark.value}</text>}
      </g>;
    })}
  </g>;
}

function describeLand(land: LandState, state: GameState, marks: LandMark[]) {
  return [
    ...(['explorer', 'town', 'city'] as const).map(type => {
      const units = land.invaders.filter(u => u.type === type);
      return units.length ? units.length + ' ' + (units.length === 1 ? type : type === 'city' ? 'cities' : type + 's') : '';
    }),
    land.invaders.some(u => u.damage) && 'Wounded Invaders',
    land.dahan + ' Dahan', land.dahanDamage > 0 && 'Wounded Dahan', land.dahanInvulnerable && 'Protected Dahan',
    ...state.players.filter(player => land.presence[player.id] > 0).map(player =>
      player.name + ' Presence ' + land.presence[player.id] + (isSacredSite(player, land) ? ', Sacred Site' : '')),
    land.blight && land.blight + ' Blight', ...marks.map(mark => mark.label),
  ].filter(Boolean).join(', ');
}

export function IslandMap({ state, suppressTargetHighlight, onLandClick }: IslandMapProps) {
  const prefix = useId();
  const { illustrated, toggle } = useTerrainArt();
  const feedback = useMapFeedback(state);
  const drawing = useMemo(() => drawIsland(getIslandLayout(state.boards)), [state.boards]);
  const [boardView, setBoardView] = useState<BoardId | ''>('');
  const [inspected, setInspected] = useState<string | null>(null);
  const targets = useMemo(() => targetsFor(state, suppressTargetHighlight), [state, suppressTargetHighlight]);
  const pieces = useMemo(() => Object.fromEntries(Object.entries(drawing.lands)
    .filter(([id]) => state.lands[id]).map(([id, geom]) => [id, arrangePieces(state, state.lands[id], geom)])), [state, drawing]);
  const focusBoard = boardView && drawing.boards[boardView] ? boardView : '';
  const overview = !focusBoard && state.boards.length > 1;
  const view = (focusBoard && drawing.boards[focusBoard]) || drawing.bounds;
  const activeLand = inspected ?? state.selectedLandId;
  const ink = illustrated ? '#443d2c' : '#142e33';

  return <div className={'si-island-table' + (illustrated ? '' : ' si-plain-terrain')} data-multi-board={state.boards.length > 1 || undefined}
    data-overview={overview ? (state.boards.length > 2 ? 'stacked' : 'side-by-side') : undefined}>
    <MapTools illustrated={illustrated} toggle={toggle} boards={state.boards} tokenPowers={Boolean(state.useBranchAndClawPowers)} boardView={focusBoard} onBoardView={setBoardView} />
    <svg className="island-svg si-island-drawing" role="group" aria-label="Island map"
      viewBox={[view.x, view.y, view.width, view.height].join(' ')} preserveAspectRatio="xMidYMid meet">
      <defs>
        {illustrated && <TerrainPaint prefix={prefix} />}
        <linearGradient id={prefix + '-water'} x2="0" y2="1">
          <stop stopColor="#61bcba" /><stop offset=".52" stopColor="#2d8e9c" /><stop offset="1" stopColor="#175974" />
        </linearGradient>
        <linearGradient id={prefix + '-water-top'} href={'#' + prefix + '-water'} y1="1" y2="0" />
      </defs>
      <g aria-hidden="true" pointerEvents="none" strokeLinejoin="round" strokeLinecap="round">
        {drawing.oceans.map(ocean => {
          const gradient = prefix + (ocean.flipY ? '-water-top' : '-water');
          return <g key={ocean.boardId} data-ocean-surface={ocean.boardId}>
            <path d={ocean.path} fill={illustrated ? 'url(#' + gradient + ')' : '#236f87'} />
            {illustrated && <path d={ocean.path} fill={'url(#' + prefix + '-sea-surface)'} />}
          </g>;
        })}
        {illustrated && <>
          <path d={drawing.silhouette} className="si-reef-shadow" transform="translate(1 5)" />
          <path d={drawing.shoreline} fill="none" stroke="#78d3ca" strokeWidth="16" opacity=".18" />
          <path d={drawing.shoreline} fill="none" stroke="#a3d5bf" strokeWidth="9.5" opacity=".33" />
          <path d={drawing.shoreline} fill="none" stroke={'url(#' + prefix + '-ocean)'} strokeWidth="6" opacity=".65" />
        </>}
        <path d={drawing.breakers} className="si-ocean-breakers" fill="none" vectorEffect="non-scaling-stroke" />
        <path d={drawing.silhouette} fill="#494332" stroke="#253c3b" strokeWidth="2.7" transform="translate(.7 2.3)" />
        <path d={drawing.silhouette} fill={ink} stroke="#bfa679" strokeWidth="2.2" transform="translate(0 .9)" />
        <path d={drawing.silhouette} fill="none" stroke={ink} strokeWidth="1.6" />
        <path d={drawing.shoreline} className="si-ocean-shore" fill="none" vectorEffect="non-scaling-stroke" />
      </g>
      {Object.entries(drawing.lands).map(([id, geom]) => {
        const land = state.lands[id];
        if (!land) return null;
        const terrain = TERRAIN_META[land.terrain];
        const [cx, cy] = geom.center;
        const available = Boolean(targets?.ids.has(id));
        const source = targets?.source === id;
        const selected = state.selectedLandId === id;
        const marks = marksFor(state, land);
        const name = land.boardId + land.landNumber + ', ' + terrain.label + ', ' + (land.isCoastal ? 'coastal' : 'inland') +
          (available ? ', available target' : '') + (source ? ', source land' : '');
        const description = describeLand(land, state, marks);
        return <g key={id} className="si-map-land" data-land-id={id} role="button" tabIndex={!focusBoard || land.boardId === focusBoard ? 0 : -1}
          aria-label={name} aria-description={description} aria-pressed={selected} onClick={() => onLandClick(id)}
          onFocus={() => setInspected(id)} onBlur={() => setInspected(null)}
          onMouseEnter={() => setInspected(id)} onMouseLeave={() => setInspected(null)}
          onKeyDown={event => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              if (!event.repeat) onLandClick(id);
            }
          }}>
          <title>{name + '. ' + description}</title>
          <path className="si-terrain" d={geom.path} fill={illustrated ? 'url(#' + prefix + '-' + land.terrain + ')' : terrain.fill}
            stroke={ink} strokeWidth="1.05" strokeLinejoin="round" />
          {illustrated && <path d={geom.path} fill={'url(#' + prefix + '-shade)'} pointerEvents="none" />}
          <path className="si-terrain-hover" d={geom.path} pointerEvents="none" />
          {targets && targets.ids.size > 0 && !available && !source && <path d={geom.path} className="si-land-unavailable" pointerEvents="none" />}
          <g transform={'translate(' + cx + ' ' + cy + ')'} pointerEvents="none" aria-hidden="true">
            <text className="si-land-lettering" textAnchor="middle" y={pieces[id].scale < .8 ? -18 : -16}>
              <tspan className="si-land-board-letter">{land.boardId}</tspan><tspan className="si-land-number">{land.landNumber}</tspan>
              <tspan dx="3.3" className="si-land-terrain-name">{terrain.label}</tspan>
              {land.isCoastal && <tspan className="si-coastal-glyph" dx="2">≈</tspan>}
            </text>
            <BoardPieces layout={pieces[id]} />
            <g transform="translate(0 23)"><LandMarks marks={marks} width={geom.pieceWidth} /></g>
          </g>
          <path className="si-land-focus" d={geom.path} pointerEvents="none" />
        </g>;
      })}
      <g fill="none" pointerEvents="none" aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">
        {drawing.boundaries.filter(edge => edge.lands[0][0] !== edge.lands[1][0] && edge.lands.includes(activeLand ?? '')).map(edge =>
          <path key={edge.lands.join('/')} d={edge.path} stroke="#f7ecc1" strokeWidth="2" strokeDasharray="3 2.5" />)}
        {Object.entries(drawing.lands).map(([id, geom]) => {
          const source = targets?.source === id, available = targets?.ids.has(id), selected = state.selectedLandId === id;
          if (!source && !available && !selected) return null;
          const color = source ? '#ff8d84' : available ? targets!.color : '#ffe4a0';
          return <g key={id}>
            <path d={geom.path} stroke="#283d3c" strokeWidth={source ? 4.2 : 3.6} opacity=".84" />
            <path d={geom.path} stroke={color} strokeWidth={source ? 2.7 : 2.3}
              strokeDasharray={available && !selected ? '5.5 2' : undefined} className={available ? 'land-valid-target' : undefined} />
          </g>;
        })}
      </g>
      {drawing.oceans.filter(ocean => !focusBoard || ocean.boardId === focusBoard).map(ocean => {
        const lands = ocean.landIds.map(id => id.replace('-', ''));
        return <g key={ocean.boardId} data-ocean-label={ocean.boardId} role="img" pointerEvents="none"
          aria-label={`Ocean on the ${ocean.flipY ? 'upper' : 'lower'} edge of board ${ocean.boardId}. Coastal lands ${lands.join(', ')}.`}>
          <text className="si-ocean-label" x={ocean.label[0]} y={ocean.label[1]} textAnchor="middle" dominantBaseline="central" aria-hidden="true">
            Ocean<tspan className="si-ocean-lands">{' · ' + lands[0] + '–' + lands[lands.length - 1]}</tspan>
          </text>
        </g>;
      })}
      <MapFeedbackLayer batches={feedback} geometry={drawing.lands} pieces={pieces} />
    </svg>
    <MapAnnouncement batches={feedback} />
  </div>;
}
