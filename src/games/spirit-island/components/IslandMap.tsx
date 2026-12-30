import { useId, useMemo, useRef, useState, type Ref } from 'react';
import { PanZoomStage, type PanZoomHandle } from '../../../hub/PanZoomStage';
import { useGlide } from '../../../hub/useGlide';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import { getIslandLayout } from '../engine/boards';
import { buildingCount, canBuild, canRavage, getEffectiveDefend, hasMovableInLand, isSacredSite, landMatchesInvaderCard, pushCounts } from '../engine/coreOps';
import type { BoardId, GameState, LandState } from '../engine/types';
import { TERRAIN_META } from './ElementIcon';
import { landName } from '../tableRules';
import { stepDone } from '../tableTalk';
import { drawIsland, withOceans } from './islandCartography';
import { MapAnnouncement, MapFeedbackLayer, useMapFeedback } from './MapFeedback';
import { arrangePieces, BoardPieces } from './MapPieces';
import { MapTools, TerrainPaint, useTerrainArt } from './MapTerrain';
import { trackPieces } from './pieceTrack';
import './islandTable.css';

interface IslandMapProps {
  state: GameState;
  setupAnim?: SetupChoreographyResult;
  suppressTargetHighlight?: boolean;
  onLandClick: (landId: string) => void;
  /** Phones: the drawing sits in a pinch/drag stage driven by this handle. */
  phoneStage?: Ref<PanZoomHandle>;
  /** The TV: larger pieces, names and marks. */
  fromAfar?: boolean;
}

/** Phone map: CSS pixels per drawing unit at scale 1. */
export const PHONE_MAP_UNIT = 2;

export function targetsFor(state: GameState, suppressed?: boolean) {
  const p = state.pending;
  if (suppressed || !p) return null;
  const mark = (ids: string[], color: string, source?: string) => ({ ids: new Set(ids), color, source });
  switch (p.type) {
    case 'place_presence': return mark(p.validLandIds, '#76f1fc');
    case 'target_power': return p.targetDef.targetType === 'land' ? mark(p.validLandIds, '#ffdc63') : null;
    case 'blight_cascade': return mark(p.validLandIds, '#ff8994', p.sourceLandId);
    case 'destroy_presence': return mark(p.validLandIds, '#ff8994');
    case 'choose_fear_land': return mark(p.validLandIds, '#e6b2ff');
    case 'choose_effect_land': return mark(p.validLandIds, '#ffdc63');
    case 'prussia_land_rush': return mark(p.validLandIds, '#ffce81');
    case 'push_tokens': {
      const source = state.lands[p.sourceLandId];
      if (!source) return null;
      const canMove = pushCounts(source, p).length > 0;
      return mark(canMove ? p.destLandIds ?? source.adjacentLandIds : [], '#76f1fc', p.sourceLandId);
    }
    case 'gather_tokens': {
      const sources = state.lands[p.targetLandId]?.adjacentLandIds.filter(id => {
        const land = state.lands[id];
        return land && hasMovableInLand(land, p.allowedTypes);
      });
      return mark(sources ?? [], '#96f7be', p.targetLandId);
    }
    default: return null;
  }
}

type MarkKind = 'inner' | 'ravage' | 'build' | 'blocked' | 'defend' | 'skip' | 'wilds' | 'disease' | 'beasts' | 'strife';
export interface LandMark { kind: MarkKind; label: string; value?: number }

export function marksFor(state: GameState, land: LandState): LandMark[] {
  const marks: LandMark[] = [];
  if (state.innerLandIds?.includes(land.id)) marks.push({ kind: 'inner', label: buildingCount(land) ? 'Inner land, settled' : 'Inner land' });
  if (land.skipInvaderActions) {
    marks.push({ kind: 'skip', label: 'Invader actions skipped' });
  } else {
    if (!stepDone(state, 'ravage') && canRavage(land) && landMatchesInvaderCard(land, state.ravageCard)) marks.push({ kind: 'ravage', label: 'Ravage threatened' });
    if (canBuild(state, land) && ((!stepDone(state, 'build') && landMatchesInvaderCard(land, state.buildCard)) ||
      (!stepDone(state, 'immigration') && landMatchesInvaderCard(land, state.immigrationCard ?? null)))) {
      marks.push(land.disease ? { kind: 'blocked', label: 'Disease will prevent Build' } : { kind: 'build', label: 'Build threatened' });
    }
  }
  const defend = getEffectiveDefend(state, land);
  if (defend > 0) marks.push({ kind: 'defend', label: defend + ' Defend', value: defend });
  if (land.wilds) marks.push({ kind: 'wilds', label: land.wilds + ' Wilds', value: land.wilds });
  if (land.disease) marks.push({ kind: 'disease', label: land.disease + ' Disease', value: land.disease });
  if (land.beasts) marks.push({ kind: 'beasts', label: land.beasts + ' Beasts', value: land.beasts });
  const strife = land.invaders.reduce((sum, unit) => sum + (unit.strife ?? 0), 0);
  if (strife) marks.push({ kind: 'strife', label: strife + ' Strife', value: strife });
  return marks;
}

function LandMarks({ marks, width }: { marks: LandMark[]; width: number }) {
  if (!marks.length) return null;
  // A full row would run past the edge of a narrow land, so it wraps onto a second.
  if (marks.length > 3) {
    const half = Math.ceil(marks.length / 2);
    return <g>
      <LandMarks marks={marks.slice(0, half)} width={width} />
      <g transform="translate(0,11.5)"><LandMarks marks={marks.slice(half)} width={width} /></g>
    </g>;
  }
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
          mark.kind === 'beasts' ? <g className="si-mark-spores"><ellipse cy="1.5" rx="2" ry="1.6" /><circle cx="-2.6" cy="-.6" r=".85" /><circle cx="-.95" cy="-2.2" r=".85" /><circle cx=".95" cy="-2.2" r=".85" /><circle cx="2.6" cy="-.6" r=".85" /></g> :
          mark.kind === 'inner' ? <path className="si-mark-glyph" d="M0,3 C-5,-1 -2.4,-4 0,-1.4 C2.4,-4 5,-1 0,3 Z" /> :
          mark.kind === 'strife' ? <path className="si-mark-glyph" d="M1,-3.4 -1.6,.2 1.6,-.2 -1,3.4" /> :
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

/** During rendering, so that every piece has its name before it is drawn. */
function usePieceTrack(state: GameState) {
  const [kept, keep] = useState(() => ({ state, track: trackPieces(null, state) }));
  if (kept.state === state) return kept.track;
  const track = trackPieces(kept.track, state);
  keep({ state, track });
  return track;
}

export function IslandMap({ state, setupAnim, suppressTargetHighlight, onLandClick, phoneStage, fromAfar }: IslandMapProps) {
  const prefix = useId();
  const { illustrated, toggle } = useTerrainArt();
  const feedback = useMapFeedback(state);
  const [boardView, setBoardView] = useState<BoardId | ''>('');
  const focusBoard = boardView && state.boards.includes(boardView) ? boardView : '';
  const oceansInPlay = Boolean(state.lands[state.boards[0] + '-0']);
  const drawing = useMemo(() => {
    const island = drawIsland(getIslandLayout(state.boards), focusBoard || undefined, fromAfar ? .38 : undefined);
    return oceansInPlay ? withOceans(island) : island;
  }, [state.boards, focusBoard, oceansInPlay, fromAfar]);
  const [inspected, setInspected] = useState<string | null>(null);
  const targets = useMemo(() => {
    const p = state.pending;
    // The damage itself is dealt in a window on a phone. The TV shows everybody where.
    if (fromAfar && p?.type === 'assign_damage') return { ids: new Set([p.landId]), color: '#ffdc63', source: undefined };
    return targetsFor(state, suppressTargetHighlight);
  }, [state, suppressTargetHighlight, fromAfar]);
  const pieces = useMemo(() => Object.fromEntries(Object.entries(drawing.lands)
    .filter(([id]) => state.lands[id]).map(([id, geom]) => [id, arrangePieces(state, state.lands[id], geom)])), [state, drawing]);
  const track = usePieceTrack(state);
  const island = useRef<SVGSVGElement>(null);
  useGlide(island, [state.seed, ...state.boards, focusBoard].join(), { hold: setupAnim?.isAnimating });
  const setupOrder = (land: LandState) => (land.landNumber - 1 + Math.max(0, state.boards.indexOf(land.boardId)) * 2) % 8;
  const view = drawing.bounds;
  const activeLand = inspected ?? state.selectedLandId;
  const ink = illustrated ? '#443d2c' : '#142e33';

  const svg = (
    <svg ref={island} className="island-svg si-island-drawing" role="group" aria-label="Island map"
      viewBox={[view.x, view.y, view.width, view.height].join(' ')} preserveAspectRatio="xMidYMid meet">
      <defs>{illustrated && <TerrainPaint prefix={prefix} />}</defs>
      <g aria-hidden="true" pointerEvents="none" strokeLinejoin="round" strokeLinecap="round">
        {drawing.oceans.map(ocean => <path key={ocean.boardId} className="si-printed-ocean"
          data-ocean-surface={ocean.boardId} d={ocean.path} />)}
        {illustrated && <>
          <path d={drawing.silhouette} className="si-reef-shadow" transform="translate(1 5)" />
          <path d={drawing.shoreline} fill="none" stroke="#78d3ca" strokeWidth="13" opacity=".18" />
          <path d={drawing.shoreline} fill="none" stroke="#a3d5bf" strokeWidth="9.5" opacity=".33" />
          <path d={drawing.shoreline} fill="none" stroke={'url(#' + prefix + '-ocean)'} strokeWidth="6" opacity=".65" />
        </>}
        <path d={drawing.breakers} className="si-ocean-breakers" fill="none" strokeDasharray="6 4 13 5" />
        <path d={drawing.silhouette} fill="#494332" stroke="#253c3b" strokeWidth="2.7" transform="translate(.7 2.3)" />
        <path d={drawing.silhouette} fill={ink} stroke="#bfa679" strokeWidth="2.2" transform="translate(0 .9)" />
        <path d={drawing.silhouette} fill="none" stroke={ink} strokeWidth="1.6" />
        <path d={drawing.shoreline} className="si-ocean-shore" fill="none" />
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
        const [left, right] = geom.labelSpan;
        const letter = fromAfar ? .74 : 1; // On the TV the name of the terrain is set smaller, and tightly.
        const idWidth = (land.isCoastal ? 35 : 23) * letter;
        const nameWidth = idWidth + (4 + terrain.label.length * 5.8) * letter;
        const fullLabel = right - left >= nameWidth;
        const halfLabel = Math.min(fullLabel ? nameWidth : idWidth, Math.max(0, right - left)) / 2;
        const labelX = Math.min(right - halfLabel, Math.max(left + halfLabel, 0));
        const closed = land.isOcean && !land.adjacentLandIds.length;
        const name = (land.isOcean ? landName(id) + (closed ? ', no Presence here yet' : ', Coastal Wetland for Powers') :
          land.boardId + land.landNumber + ', ' + terrain.label + ', ' + (land.isCoastal ? 'coastal' : 'inland')) +
          (available ? ', available target' : '') + (source ? ', source land' : '');
        const description = describeLand(land, state, marks);
        const marksSetupClass = setupAnim ? setupAnim.waveClass('invaders', 'drop') : '';
        const marksSetupStyle = setupAnim ? setupAnim.itemStyle('invaders', setupOrder(land), 32) : undefined;
        return <g key={id} className="si-map-land" data-land-id={id} role="button" tabIndex={0}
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
          <path className={land.isOcean ? 'si-terrain si-ocean-land' : 'si-terrain'} d={geom.path} fill={land.isOcean ? 'transparent' : illustrated ? 'url(#' + prefix + '-' + land.terrain + ')' : terrain.fill}
            stroke={ink} strokeWidth="1.05" strokeLinejoin="round" />
          {illustrated && !land.isOcean && <path d={geom.path} fill={'url(#' + prefix + '-shade)'} pointerEvents="none" />}
          <path className="si-terrain-hover" d={geom.path} pointerEvents="none" />
          {targets && targets.ids.size > 0 && !available && !source && <path d={geom.path} className="si-land-unavailable" pointerEvents="none" />}
          <g transform={'translate(' + cx + ' ' + cy + ')'} pointerEvents="none" aria-hidden="true">
            {!land.isOcean && <text className="si-land-lettering" textAnchor="middle" x={labelX} y={pieces[id].scale < .8 ? -18 : -16}>
              <tspan className="si-land-board-letter">{land.boardId}</tspan><tspan className="si-land-number">{land.landNumber}</tspan>
              {fullLabel && <tspan dx="3.3" className="si-land-terrain-name">{terrain.label}</tspan>}
              {land.isCoastal && <tspan className="si-coastal-glyph" dx="2">≈</tspan>}
            </text>}
            <g transform="translate(0 23)">
              <g className={marksSetupClass ? `si-piece-setup ${marksSetupClass}` : undefined} style={marksSetupStyle}>
                <LandMarks marks={marks} width={geom.pieceWidth} />
              </g>
            </g>
          </g>
          <path className="si-land-focus" d={geom.path} pointerEvents="none" />
        </g>;
      })}
      <g fill="none" pointerEvents="none" aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">
        <path d={drawing.boardEdges} className="si-board-edge" />
        {activeLand && state.lands[activeLand]?.adjacentLandIds.filter(id => id[0] !== activeLand[0] && drawing.lands[id]).map(id =>
          <path key={id} d={drawing.lands[id].path} stroke="#f7ecc1" strokeWidth="1.8" strokeDasharray="4 3" />)}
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
      {/* Above all lands, so that a piece on its way is never behind one. */}
      <g aria-hidden="true" pointerEvents="none">
        {Object.entries(drawing.lands).map(([id, { center }]) => {
          const land = state.lands[id];
          return land && <g key={id} data-pieces-of={id} transform={'translate(' + center[0] + ' ' + center[1] + ')'}>
            <BoardPieces landId={id} layout={pieces[id]} track={track} getPieceSetup={setupAnim && ((piece, index) => {
              const wave = piece.kind === 'presence' ? 'presence' : piece.kind === 'dahan' || piece.kind === 'blight' ? 'dahan' : 'invaders';
              const className = setupAnim.waveClass(wave, 'drop');
              return className ? { className, style: setupAnim.itemStyle(wave, (setupOrder(land) + index) % 8, 32) } : undefined;
            })} />
          </g>;
        })}
      </g>
      {drawing.oceans.map(({ boardId, label }) => <g key={boardId} data-ocean-label={boardId}
        className="si-ocean-emblem" transform={oceansInPlay ? 'translate(' + drawing.lands[boardId + '-0'].center[0] + ' ' + (drawing.lands[boardId + '-0'].center[1] - 12) + ') scale(.9)'
          : 'translate(' + label.join(' ') + ')'} role="img" pointerEvents="none"
        aria-label={`Board ${boardId} Ocean. Coastal lands ${boardId}1, ${boardId}2 and ${boardId}3.`}>
        <title>Ocean · Board {boardId}</title>
        <path d="M-16,3 C-9,4 -10,-8 -2,-10 C5,-13 12,-8 13,-2 C10,-5 7,-5 5,-3 C3,0 7,3 12,3 C9,8 4,10 -2,10 C-8,10 -12,8 -15,7 C-12,7 -10,6 -9,5 C-12,6 -15,5 -16,3 Z" />
        <text x="-.5" y="4.6" textAnchor="middle" aria-hidden="true">{boardId}</text>
      </g>)}
      <MapFeedbackLayer batches={feedback} geometry={drawing.lands} pieces={pieces} />
    </svg>
  );

  return <div className={'si-island-table' + (illustrated ? '' : ' si-plain-terrain')} data-multi-board={state.boards.length > 1 || undefined}
    data-overview={!focusBoard && state.boards.length > 1 ? state.boards.length : undefined}>
    <MapTools illustrated={illustrated} toggle={toggle} boards={state.boards} tokenPowers={Boolean(state.useBranchAndClawPowers)} oceans={oceansInPlay} innerLands={Boolean(state.innerLandIds?.length)} boardView={focusBoard} onBoardView={setBoardView} />
    {phoneStage ? (
      <PanZoomStage ref={phoneStage} className="si-ph-stage" maxScale={1.7}
        contentWidth={view.width * PHONE_MAP_UNIT} contentHeight={view.height * PHONE_MAP_UNIT}>{svg}</PanZoomStage>
    ) : svg}
    <MapAnnouncement batches={feedback} />
  </div>;
}
