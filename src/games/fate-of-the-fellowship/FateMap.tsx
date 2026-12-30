import React, { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Maximize, Minus, Plus } from 'lucide-react';
import { PanZoomStage, type PanZoomHandle, type PanZoomRect } from '../../hub/PanZoomStage';
import { useGlide } from '../../hub/useGlide';
import { FOTF_ASSETS, getFactionMiniAsset } from './assets';
import { CHARACTERS, LOCATION_IDS, LOCATIONS, OBJECTIVES, REGION_ORDER, REGIONS } from './data';
import { andList, enemies, heroInText, troops } from './tell';
import { moveFigures, type Figure } from './troops';
import type { CharacterId, FateGameState, LocationId, RegionId } from './types';

const BOARD = { width: 1440, height: 810 };
/** The part of the painting that holds places. */
const PLACES: PanZoomRect = { x: 265, y: 82, width: 1040, height: 702 };

interface Size { w: number; h: number }

/** The part of the map that shows all these places, with room for their names. Never larger than painted, and no wider out to sea than it must be. */
function rectAround(ids: readonly LocationId[], stage: Size): PanZoomRect {
  const [xs, ys] = [ids.map((id) => LOCATIONS[id].x), ids.map((id) => LOCATIONS[id].y)];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min(1, stage.w / Math.max(420, x1 - x0 + 160), stage.h / Math.max(300, y1 - y0 + 160));
  const [width, height] = [stage.w / scale, stage.h / scale];
  const inside = (middle: number, view: number, from: number, all: number) => (view >= all ? from + (all - view) / 2 : Math.min(from + all, Math.max(from + view, middle + view / 2)) - view);
  return { x: inside((x0 + x1) / 2, width, PLACES.x, PLACES.width), y: inside((y0 + y1) / 2, height, PLACES.y, PLACES.height), width, height };
}

export interface FateMapHandle { goTo: (id: LocationId) => void; zoomBy: (factor: number) => void; showAll: () => void }

const ROADS = LOCATION_IDS.flatMap((from) => LOCATIONS[from].connections.filter((to) => from < to).map((to) => ({
  from: LOCATIONS[from], to: LOCATIONS[to], secret: Boolean(LOCATIONS[from].stealthConnections?.includes(to) || LOCATIONS[to].stealthConnections?.includes(from)),
})));
const MARCHES = LOCATION_IDS.flatMap((id) => {
  const next = LOCATIONS[id].battleLineNext;
  return next ? [{ from: LOCATIONS[id], to: LOCATIONS[next] }] : [];
});

/** Half of a region's name plate, and where the Nazgûl and the Eye stand beside it, also when names are drawn larger. */
const plateHalf = (id: RegionId) => REGIONS[id].name.length * 4.9 + 13;
const besides = (id: RegionId) => plateHalf(id) * 1.4 + 22;

type Spot = readonly [x: number, y: number];
type Side = 'friendlyTroops' | 'shadowTroops';
/**
 * Ours stand to the left of a place, enemies to the right, and its name below. How far each is moved here keeps
 * names and numbers off their neighbors, at every size of the map: the name, ours, theirs.
 */
const AROUND: Record<LocationId, readonly [name: number, ours: Spot, theirs: Spot]> = {
  'the-shire': [-6, [-40, 0], [40, 8]], bree: [0, [-38, 0], [30, 6]], weathertop: [-10, [-36, 0], [38, -2]], rivendell: [20, [-32, 12], [38, 0]],
  'goblin-town': [-26, [-40, 0], [32, 0]], 'woodland-realm': [0, [-34, 0], [36, 0]], erebor: [10, [-36, -8], [38, 0]], 'dol-guldur': [32, [-32, 2], [38, 0]],
  lothlorien: [16, [-36, 8], [32, 0]], moria: [-32, [-40, 0], [32, -8]], dunland: [0, [-39, 2], [40, 10]], isengard: [-7, [-38, 0], [34, 4]],
  fangorn: [28, [-30, -12], [38, 0]], 'fords-of-isen': [-43, [-40, 0], [30, -6]], 'helms-deep': [-10, [-34, 0], [34, 0]], edoras: [0, [-36, -10], [39, 2]],
  'minas-tirith': [-45, [-40, 0], [40, -2]], pelargir: [-11, [-40, 0], [39, 2]], osgiliath: [4, [-42, 10], [38, 0]], 'minas-morgul': [-16, [-40, 0], [40, 6]],
  'black-gate': [0, [-40, 0], [38, 0]], 'cirith-ungol': [46, [-30, -14], [36, 0]], 'barad-dur': [0, [-40, 0], [38, 0]], 'mount-doom': [28, [-39, 2], [38, 0]],
};
const standsAt = (id: LocationId, side: Side): Spot => {
  const [dx, dy] = AROUND[id][side === 'friendlyTroops' ? 1 : 2];
  return [LOCATIONS[id].x + dx, LOCATIONS[id].y + dy];
};
/** The figures of one side stand close together, as on a real table. */
const STAND: readonly Spot[] = [[0, 0], [-12, -6], [11, -8], [-2, -14], [-15, -17], [10, -20]];

/** What is going on at a place, for everybody to look at. */
export interface MapMark { to: LocationId; from?: LocationId; tone: 'bad' | 'good' | 'news' }
export interface PlaceTag { text: string; tone: 'bad' | 'good' }

/** A figure with its place on the painting. `fallen` tips over there, and is gone. */
interface Stood extends Figure { x: number; y: number; fallen?: boolean }

function useFigures(state: FateGameState, side: Side, board: string): Stood[] {
  const last = useRef<{ board: string; figures: Stood[] }>({ board: '', figures: [] });
  const counts = LOCATION_IDS.map((id) => state.locations[id][side]).join();
  const figures = useMemo(() => {
    const before = last.current.board === board ? last.current.figures.filter((f) => !f.fallen) : [];
    const now = moveFigures(
      before, Object.fromEntries(LOCATION_IDS.map((id) => [id, state.locations[id][side]])), side.charAt(0),
      (at) => (side === 'shadowTroops' ? 'shadow' : state.locations[at].friendlyFaction),
    );
    const stood = new Map<LocationId, number>();
    const set = now.map((f): Stood => {
      const nth = stood.get(f.at) ?? 0;
      stood.set(f.at, nth + 1);
      const [x, y] = standsAt(f.at, side);
      const [dx, dy] = STAND[nth % STAND.length];
      return { id: f.id, at: f.at, look: f.look, x: x + dx, y: y + dy };
    });
    const ids = new Set(now.map((f) => f.id));
    return [...set, ...before.filter((f) => !ids.has(f.id)).map((f) => ({ ...f, fallen: true }))].sort((a, b) => a.y - b.y);
  }, [counts, board]);
  useLayoutEffect(() => { last.current = { board, figures }; }, [board, figures]);
  return figures;
}

const Figures: React.FC<{ figures: readonly Stood[] }> = ({ figures }) => figures.map((f) => (
  <g key={f.id} data-glide={f.fallen ? undefined : f.id} transform={`translate(${f.x}, ${f.y})`}>
    <g className={f.fallen ? 'fotf-fallen' : undefined}>
      <circle cy={-4} r={21} fill="url(#fotf-light)" />
      <ellipse className="fotf-base" cy={13} rx={13} ry={5} data-side={f.look === 'shadow' ? 'theirs' : 'ours'} />
      <image href={f.look === 'shadow' ? FOTF_ASSETS.minis.shadow : getFactionMiniAsset(f.look)} x={-20} y={-24} width={40} height={40} />
    </g>
  </g>
));

interface FateMapProps {
  /** The match as far as this screen has told it. */
  state: FateGameState;
  /** Names the match: nothing walks when another one begins. */
  board: string;
  hero: CharacterId | null;
  /** The places to choose from, and the one that is chosen. */
  targets: readonly LocationId[];
  target: LocationId | null;
  tags: Partial<Record<LocationId, PlaceTag>>;
  mark: MapMark | null;
  /** Where something happens. A map that is too large for the screen goes there. */
  focus: readonly LocationId[] | null;
  /** Something covers the map. */
  hold: boolean;
  handle: React.Ref<FateMapHandle>;
  onPlace: (id: LocationId) => void;
  children?: React.ReactNode;
}

export const FateMap: React.FC<FateMapProps> = ({ state, board, hero, targets, target, tags, mark, focus, hold, handle, onPlace, children }) => {
  const frame = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const stage = useRef<PanZoomHandle>(null);
  const [size, setSize] = useState<Size | null>(null);
  useLayoutEffect(() => {
    const el = frame.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  // A big screen shows all places at once, whatever its shape is. On a small one nobody could read them:
  // there the map is dragged and pinched, and goes by itself to where something happens.
  const shape = size && size.h > 0 ? size.w / size.h : 1.5;
  const close = size !== null && Math.min(size.w / PLACES.width, size.h / PLACES.height) < 0.62;
  const bounds = useMemo<PanZoomRect>(() => {
    if (close) return PLACES;
    const width = Math.max(PLACES.width, PLACES.height * shape);
    const height = Math.max(PLACES.height, PLACES.width / shape);
    return { x: PLACES.x + (PLACES.width - width) / 2, y: PLACES.y + (PLACES.height - height) / 2, width, height };
  }, [close, shape]);
  const there = close && focus ? rectAround(focus, size) : null;
  /** Back to the middle first, and from there as far out as it goes. */
  const showAll = () => {
    stage.current?.reset();
    stage.current?.zoomBy(0.01);
  };
  useImperativeHandle(handle, () => ({
    goTo: (id) => { if (close) stage.current?.focus(rectAround([id], size)); },
    zoomBy: (factor) => stage.current?.zoomBy(factor),
    showAll,
  }), [close, size]);

  // Names and numbers grow as the map gets smaller, so that they can be read at any zoom.
  useEffect(() => {
    const content = svg.current?.closest<HTMLElement>('.hub-panzoom-content');
    if (!content) return;
    const fit = () => {
      const scale = Number(/scale\(([\d.]+)\)/.exec(content.style.transform)?.[1] ?? 1);
      svg.current?.style.setProperty('--k', String(Math.round(Math.min(1.7, Math.max(1, 1.04 / scale)) * 20) / 20));
    };
    fit();
    const watch = new MutationObserver(fit);
    watch.observe(content, { attributes: true, attributeFilter: ['style'] });
    return () => watch.disconnect();
  }, [size === null, close, Math.round(shape * 12)]);

  const friends = useFigures(state, 'friendlyTroops', board);
  const foes = useFigures(state, 'shadowTroops', board);
  useGlide(svg, board, { hold });

  const quests = useMemo(() => new Set(state.objectives.filter((o) => !o.completed).map((o) => OBJECTIVES[o.id].location)), [state.objectives]);
  const heroesAt = (id: LocationId) => state.activeCharacterOrder.filter((h) => state.characters[h].location === id);
  const seatOf = (h: CharacterId) => state.players[state.characters[h].ownerPlayerIndex];
  const targetSet = new Set(targets);
  /** As big as a finger, but never into the next one. */
  const reach = (id: LocationId) => targets.reduce((r, other) => (other === id ? r : Math.min(r, Math.hypot(LOCATIONS[id].x - LOCATIONS[other].x, LOCATIONS[id].y - LOCATIONS[other].y) / 2)), 48);
  const describe = (id: LocationId) => {
    const { hasHaven, hasShadowStronghold, friendlyTroops, shadowTroops } = state.locations[id];
    const told = [
      LOCATIONS[id].name, ...(hasHaven ? ['Haven'] : hasShadowStronghold ? ['enemy stronghold'] : []), ...(quests.has(id) ? ['quest'] : []),
      ...(friendlyTroops ? [`${troops(friendlyTroops)} of ours`] : []), ...(shadowTroops ? [enemies(shadowTroops)] : []), ...(heroesAt(id).length ? [andList(heroesAt(id).map(heroInText))] : []),
    ];
    const tag = tags[id]?.text;
    return [...told, ...(tag && !told.includes(tag) ? [tag] : [])].join(', ');
  };
  const from = mark?.from && LOCATIONS[mark.from];
  const to = mark && LOCATIONS[mark.to];

  return (
    <div className="fotf-map" ref={frame} onWheel={(e) => { if (Math.abs(e.deltaY) > 3) stage.current?.zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12); }}>
      {size && size.w > 0 && (
        <PanZoomStage
          key={close ? 'close' : Math.round(shape * 12)} ref={stage} className="fotf-map-stage" contentWidth={BOARD.width} contentHeight={BOARD.height}
          bounds={bounds} focusRect={there} maxScale={2.2}
        >
          <svg ref={svg} viewBox={`0 0 ${BOARD.width} ${BOARD.height}`} role="group" aria-label="The map of Middle-earth">
            <defs>
              <marker id="fotf-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#dc2626d9" /></marker>
              <marker id="fotf-arrow-now" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#ef4444" /></marker>
              <clipPath id="fotf-face"><circle r="17" /></clipPath>
              <radialGradient id="fotf-light"><stop offset="0.35" stopColor="#fdf3d6" stopOpacity="0.85" /><stop offset="1" stopColor="#fdf3d6" stopOpacity="0" /></radialGradient>
            </defs>
            <image href={FOTF_ASSETS.board} width={BOARD.width} height={BOARD.height} preserveAspectRatio="xMidYMid slice" />

            <g className="fotf-roads">
              {ROADS.map(({ from: a, to: b, secret }) => (
                <g key={`${a.id}-${b.id}`} data-secret={secret || undefined}>
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
                </g>
              ))}
              {MARCHES.map(({ from: a, to: b }) => (
                <line key={a.id} className="fotf-march" x1={a.x + (b.x - a.x) * 0.36} y1={a.y + (b.y - a.y) * 0.36} x2={a.x + (b.x - a.x) * 0.56} y2={a.y + (b.y - a.y) * 0.56} markerEnd="url(#fotf-arrow)" />
              ))}
            </g>

            {REGION_ORDER.map((id) => {
              const { labelX, labelY, name, color, badgeColor } = REGIONS[id];
              return (
                <g key={id} className="fotf-region" transform={`translate(${labelX}, ${labelY})`} data-eye={state.eyeRegion === id || undefined}>
                  <g>
                    <rect x={-plateHalf(id)} y={-13} width={2 * plateHalf(id)} height={26} rx={13} stroke={color} />
                    <text fill={badgeColor}>{name.toUpperCase()}</text>
                  </g>
                </g>
              );
            })}

            {LOCATION_IDS.map((id) => {
              const { x, y } = LOCATIONS[id];
              const { hasHaven, hasShadowStronghold } = state.locations[id];
              const kind = id === 'mount-doom' ? 'doom' : hasHaven ? 'haven' : hasShadowStronghold ? 'enemy' : 'open';
              const image = { doom: FOTF_ASSETS.minis.oneRing, haven: FOTF_ASSETS.minis.haven, enemy: FOTF_ASSETS.minis.stronghold, open: null }[kind];
              return (
                <g key={id} className="fotf-place" transform={`translate(${x}, ${y})`} data-kind={kind}>
                  <circle cy={3} r={kind === 'open' ? 15 : 21} fill="#0006" />
                  <circle className="fotf-stone" r={kind === 'open' ? 14 : 20} />
                  {image ? <image href={image} x={-17} y={-17} width={34} height={34} /> : <circle r={5} fill="#e8d4a7" />}
                </g>
              );
            })}
            {mark && to && <circle key={`mark-${mark.to}`} className="fotf-mark" data-tone={mark.tone} cx={to.x} cy={to.y} r={44} />}
            {LOCATION_IDS.map((id) => {
              const { x, y, name } = LOCATIONS[id];
              const [dx] = AROUND[id];
              const quest = quests.has(id);
              const width = name.length * 7.1 + 14 + (quest ? 16 : 0);
              return (
                <g key={id} className="fotf-plate" transform={`translate(${x}, ${y + 21})`} data-quest={quest || undefined}>
                  <g>
                    <rect x={dx - width / 2} width={width} height={20} rx={6} />
                    <text x={dx} y={10.5}>{quest && <tspan className="fotf-star">★ </tspan>}{name}</text>
                  </g>
                </g>
              );
            })}

            {targets.map((id) => <circle key={id} className="fotf-halo" cx={LOCATIONS[id].x} cy={LOCATIONS[id].y} r={29} data-chosen={target === id || undefined} />)}

            {from && to && mark.from !== mark.to && (
              <line
                key={`${mark.from}-${mark.to}`} className="fotf-goes" x1={from.x + (to.x - from.x) * 0.2} y1={from.y + (to.y - from.y) * 0.2}
                x2={from.x + (to.x - from.x) * 0.72} y2={from.y + (to.y - from.y) * 0.72} markerEnd="url(#fotf-arrow-now)"
              />
            )}

            <g className="fotf-pieces">
              <Figures figures={friends} />
              <Figures figures={foes} />
              {LOCATION_IDS.map((id) => {
                const { friendlyTroops, shadowTroops } = state.locations[id];
                return ([[friendlyTroops, 'friendlyTroops', -15], [shadowTroops, 'shadowTroops', 15]] as const).map(([n, side, aside]) => {
                  const [x, y] = standsAt(id, side);
                  return n > 0 && (
                    <g key={side} className="fotf-count" data-side={side === 'shadowTroops' ? 'theirs' : 'ours'} transform={`translate(${x + aside}, ${y + 13})`}>
                      <g><circle r={9.5} /><text>{n}</text></g>
                    </g>
                  );
                });
              })}
              {state.activeCharacterOrder.map((id) => {
                const at = state.characters[id].location;
                const here = heroesAt(at);
                const x = LOCATIONS[at].x + (here.indexOf(id) - (here.length - 1) / 2) * 33;
                return (
                  <g key={id} data-glide={id} className="fotf-hero" transform={`translate(${x}, ${LOCATIONS[at].y - 35})`} data-on={hero === id || undefined}>
                    <title>{`${CHARACTERS[id].name} (${seatOf(id).name})`}</title>
                    <circle cy={3} r={19} fill="#0007" />
                    <circle className="fotf-hero-ring" r={hero === id ? 20.5 : 18.5} stroke={hero === id ? undefined : CHARACTERS[id].accentColor} />
                    <image href={FOTF_ASSETS.portraits[id]} x={-17} y={-17} width={34} height={38.9} preserveAspectRatio="xMidYMin slice" clipPath="url(#fotf-face)" />
                    {CHARACTERS[id].isRingBearer && <image href={FOTF_ASSETS.minis.oneRing} x={5} y={4} width={17} height={17} />}
                  </g>
                );
              })}
              {state.nazgulRegions.map((region, i) => {
                const nth = state.nazgulRegions.slice(0, i).filter((r) => r === region).length;
                return (
                  <g key={i} data-glide={`nazgul-${i}`} transform={`translate(${REGIONS[region].labelX + besides(region) + (nth % 3) * 22}, ${REGIONS[region].labelY - 3 + Math.floor(nth / 3) * 24})`}>
                    <ellipse cx={0} cy={16} rx={13} ry={4} fill="#0006" />
                    <image href={FOTF_ASSETS.minis.nazgul} x={-21} y={-21} width={42} height={42} />
                  </g>
                );
              })}
              <g data-glide="eye" transform={`translate(${REGIONS[state.eyeRegion].labelX - besides(state.eyeRegion)}, ${REGIONS[state.eyeRegion].labelY - 1})`}>
                <circle className="fotf-eye-glow" r={21} />
                <image href={FOTF_ASSETS.minis.eye} x={-20} y={-20} width={40} height={40} />
              </g>
            </g>

            {targets.map((id) => tags[id] && (
              <g key={id} className="fotf-tag" data-tone={tags[id].tone} transform={`translate(${LOCATIONS[id].x}, ${LOCATIONS[id].y - (heroesAt(id).length ? 62 : 32)})`}>
                <g><rect x={-tags[id].text.length * 3.7 - 9} y={-11} width={tags[id].text.length * 7.4 + 18} height={22} rx={11} /><text>{tags[id].text}</text></g>
              </g>
            ))}

            {[...LOCATION_IDS].sort((a, b) => Number(targetSet.has(a)) - Number(targetSet.has(b))).map((id) => (
              <circle
                key={id} className="fotf-hit" role="button" aria-label={describe(id)} cx={LOCATIONS[id].x} cy={LOCATIONS[id].y} r={targetSet.has(id) ? reach(id) : 32}
                onClick={() => onPlace(id)}
              />
            ))}
          </svg>
        </PanZoomStage>
      )}
      {children}
      <div className="fotf-zoom">
        <button type="button" aria-label="Make the map larger" onClick={() => stage.current?.zoomBy(1.3)}><Plus size={18} /></button>
        <button type="button" aria-label="Make the map smaller" onClick={() => stage.current?.zoomBy(1 / 1.3)}><Minus size={18} /></button>
        <button type="button" aria-label="Show the whole map" onClick={showAll}><Maximize size={17} /></button>
      </div>
    </div>
  );
};
