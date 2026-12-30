import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Maximize, Minus, Plus, Search } from 'lucide-react';
import { PanZoomStage, type PanZoomHandle, type PanZoomRect } from '../../hub/PanZoomStage';
import { useGlide } from '../../hub/useGlide';
import { isTypingInInput } from '../../hub/useTabletopPreferences';
import type { Travel } from './story';
import type { CompanionId, MinionId, RegionDef, Side, WotrState } from './types';
import { MAP_HEIGHT, MAP_WIDTH, MORDOR_TRACK, PAINTED_BOARD, REGION_ON_MAP, REGIONS_ON_MAP, type Point, type RegionOnMap } from './wotrCartography';
import { armyHasAnyLeader, count, eliteCount, getArmyUnitCount } from './wotrEngine';
import { Counter, PICTURE, Portrait, unitPicture } from './WotrPieces';

/* The map of Middle-earth: what stands where, the places that can be tapped now, and pieces on their way. */

/** The land itself. The sea in the west holds nothing. */
const LAND: PanZoomRect = { x: 238, y: 12, width: 1324, height: 1096 };

export interface MapMarks {
  targets: ReadonlyMap<string, 'go' | 'fight'>;
  picked: readonly string[];
  /** Where the action starts. */
  from: string | null;
}

/** Places that the map turns to when the key changes. */
export interface MapFocus { key: string; ids: readonly string[]; anchor?: string | null }

// ---- The painted land ----

const Ground: React.FC = memo(() => (
  <>
    <g className="wr-sea" aria-hidden="true">
      <g transform="translate(164 790)">
        <circle r="36" /><circle r="29" />
        <path d="M0 -44 L6.5 -6.5 L44 0 L6.5 6.5 L0 44 L-6.5 6.5 L-44 0 L-6.5 -6.5 Z" />
        <text y="-49">N</text><text y="60">S</text><text x="54" y="4">E</text><text x="-54" y="4">W</text>
      </g>
      <text x="132" y="556" className="wr-sea-name" transform="rotate(-14 132 556)">BELEGAER</text>
    </g>
    <image href={PICTURE.board} {...PAINTED_BOARD} preserveAspectRatio="none" />
  </>
));

const regionTitle = (def: RegionDef): string => `${def.name}${def.settlement ? `, a ${def.settlement}` : ''}${def.vp ? `, ${count(def.vp, 'point')}` : ''}`;

const Regions: React.FC<{ marks: MapMarks; selected: string | null; onRegion: (id: string) => void }> = memo(({ marks, selected, onRegion }) => {
  const { targets, picked, from } = marks;
  return (
    <g>
      {targets.size > 0 && <rect className="wr-veil" width={MAP_WIDTH} height={MAP_HEIGHT} />}
      {REGIONS_ON_MAP.map((r) => {
        const target = targets.get(r.id);
        return (
          <path
            key={r.id} data-region={r.id} d={r.path} onClick={() => onRegion(r.id)}
            className={`wr-region${target ? ` is-${target}` : ''}${picked.includes(r.id) ? ' is-picked' : ''}${selected === r.id || from === r.id ? ' is-from' : ''}`}
          >
            <title>{regionTitle(r.def)}</title>
          </path>
        );
      })}
      {from && !targets.has(from) && [...targets].map(([id, kind]) => {
        const [a, b] = [REGION_ON_MAP[from]!, REGION_ON_MAP[id]!];
        return a.def.neighbors.includes(id) && <line key={id} className={`wr-road is-${kind}`} x1={a.center.x} y1={a.center.y} x2={b.center.x} y2={b.center.y} />;
      })}
    </g>
  );
});

/** How large pieces and names are drawn. Far away there is only room for numbers and the names of the big places. */
interface Sizes { chip: number; name: number; far: boolean }

const isBig = ({ settlement }: RegionDef): boolean => settlement === 'stronghold' || settlement === 'city';

/** Long names of open land take two lines. */
function linesOf(def: RegionDef): string[] {
  const words = def.name.split(' ');
  if (isBig(def) || def.name.length <= 11 || words.length < 2) return [def.name];
  const half = Math.ceil(words.length / 2);
  return [words.slice(0, half).join(' '), words.slice(half).join(' ')];
}

/** The middle, and half of the width and the height. */
interface Box extends Point { w: number; h: number }
const shared = (a: Box, b: Box): number => Math.max(0, a.w + b.w - Math.abs(a.x - b.x)) * Math.max(0, a.h + b.h - Math.abs(a.y - b.y));

interface Name { r: RegionOnMap; size: number; lines: string[]; x: number; y: number }
const BIG_FIRST = [...REGIONS_ON_MAP].sort((a, b) => Number(isBig(b.def)) - Number(isBig(a.def)));

/** Every name finds a spot at its place where pieces and other names cover as little of it as possible. */
function placeNames(view: WotrState, { chip, name, far }: Sizes): Name[] {
  const taken = new Set(REGIONS_ON_MAP.filter((r) => standIn(view, r.id)).map((r) => r.id));
  const full: Box[] = [...taken].map((id) => ({ ...REGION_ON_MAP[id]!.center, w: (far ? 13 : 23) * chip, h: 13 * chip }));
  full.push({ ...ringPlace(view, chip), w: (far ? 14 : 38) * chip, h: 13 * chip });
  return BIG_FIRST.filter((r) => !far || isBig(r.def)).map((r) => {
    const { settlement } = r.def;
    const size = (isBig(r.def) ? 12.8 : 11.6) * name;
    const lines = linesOf(r.def);
    const [w, h] = [0.27 * size * Math.max(...lines.map((line) => line.length)), 0.52 * size * lines.length];
    const { x, y } = taken.has(r.id) ? r.center : r.label;
    const town = settlement === 'stronghold' ? 20 : settlement === 'city' ? 17 : settlement ? 13 : 0;
    const aside = (far ? 13 : 23) * chip + w + 2;
    const steps: [number, number][] = taken.has(r.id)
      ? [[0, 12 * chip + h + 2], [0, -12 * chip - h - 3], [aside, 0], [-aside, 0]]
      : [0, 0.6, -0.6, 1.2, -1.2].map((lines) => [0, town + lines * size]);
    const boxes = steps.map(([right, down]): Box => ({ x: x + right, y: y + down, w, h }));
    const lost = boxes.map((box, i) => full.reduce((sum, other) => sum + shared(box, other), i * size * 2));
    const box = boxes[lost.indexOf(Math.min(...lost))]!;
    full.push(box);
    return { r, size, lines, x: box.x, y: box.y + (0.33 - 0.525 * (lines.length - 1)) * size };
  });
}

const Names: React.FC<{ view: WotrState; marks: MapMarks; selected: string | null; sizes: Sizes; onlyTargets: boolean }> = memo(({ view, marks: { targets, from }, selected, sizes, onlyTargets }) => {
  const names = useMemo(() => placeNames(view, sizes), [view, sizes]);
  return (
    <g className="wr-labels">
      {names.map(({ r, size, lines, x, y }) => {
        const target = targets.get(r.id);
        if (onlyTargets && targets.size > 0 && !target && r.id !== from && r.id !== selected) return null;
        const big = isBig(r.def);
        return (
          <text key={r.id} fontSize={size} transform={`translate(${x} ${y})`} className={`${big ? 'is-big' : ''} ${big || target || r.dark ? 'is-light' : ''} ${target ? `is-${target}` : ''}`}>
            {lines.map((line, i) => <tspan key={line} x="0" dy={i === 0 ? 0 : '1.05em'}>{line}</tspan>)}
          </text>
        );
      })}
    </g>
  );
});

// ---- Pieces ----

/** What stands for a region: its army, or the characters who are alone there. */
interface Stand {
  side: Side;
  n: number;
  picture?: string;
  who?: CompanionId | MinionId;
  /** Somebody leads them. */
  led: boolean;
  /** Units behind the walls. */
  inside: number;
}

function standIn(state: WotrState, id: string): Stand | null {
  const reg = state.regions[id]!;
  const army = reg.army ?? reg.besiegedArmy;
  if (army) {
    return {
      side: army.side, n: getArmyUnitCount(army), picture: unitPicture(eliteCount(army) > 0 ? 'elite' : 'regular', army.side),
      led: armyHasAnyLeader(army, state.minions.saruman.status === 'on_map'), inside: reg.army ? getArmyUnitCount(reg.besiegedArmy) : 0,
    };
  }
  const { freeCompanions, loneNazgul, loneMinions } = reg;
  if (freeCompanions.length > 0) return { side: 'fp', n: freeCompanions.length, who: freeCompanions[0], led: false, inside: 0 };
  const shadow = loneNazgul + loneMinions.length;
  if (shadow === 0) return null;
  return { side: 'shadow', n: shadow, who: loneMinions[0], picture: loneMinions.length > 0 ? undefined : unitPicture('leader', 'shadow'), led: false, inside: 0 };
}

const WALL = 'M-7 6 V-4 H-4.4 V-1.6 H-1.4 V-4 H1.4 V-1.6 H4.4 V-4 H7 V6 Z';
const FLAG = 'M0 0 V-16 L12 -12 L0 -7.5';

const Chip: React.FC<{ stand: Stand; far: boolean }> = ({ stand: { side, n, picture, who, led, inside }, far }) => {
  if (far) {
    return (
      <g className={`wr-chip is-far is-${side}`}>
        {inside > 0 && <circle className={`is-${side === 'fp' ? 'shadow' : 'fp'}`} r="16" />}
        <circle r="12" /><text y="5.4">{n}</text>
      </g>
    );
  }
  const alone = who !== undefined || (picture !== undefined && picture === unitPicture('leader', 'shadow'));
  const width = (alone && n === 1 ? 30 : n > 9 ? 47 : 40) + (led ? 9 : 0);
  return (
    <g className={`wr-chip is-${side}`}>
      <rect x={-width / 2} y="-12" width={width} height="24" rx="12" />
      {who ? <svg x={-width / 2 + 2} y="-13" width="26" height="26"><Portrait who={who} /></svg> : <image href={picture} x={-width / 2 - 2} y="-17" width="30" height="30" />}
      {(!alone || n > 1) && <text x={-width / 2 + 27} y="4.6">{n}</text>}
      {led && <path className="wr-star" transform={`translate(${width / 2 - 9} 0)`} d="M0 -5.6 L1.6 -1.8 L5.6 -1.6 L2.5 1 L3.5 5 L0 2.8 L-3.5 5 L-2.5 1 L-5.6 -1.6 L-1.6 -1.8 Z" />}
      {inside > 0 && (
        <g className={`wr-inside is-${side === 'fp' ? 'shadow' : 'fp'}`} transform="translate(0 20)">
          <rect x="-19" y="-9" width="38" height="18" rx="9" />
          <path d={WALL} transform="translate(-8 0)" />
          <text x="3" y="4.4">{inside}</text>
        </g>
      )}
    </g>
  );
};

const spotOf = (id: string) => `r:${id}`;

interface PiecesProps {
  view: WotrState;
  before: WotrState | null;
  travel: readonly Travel[];
  latest: { at: readonly string[]; side: Side } | null;
  sizes: Sizes;
}

/** The step in Mordor, or above whatever stands in the region where the Fellowship was last seen. */
function ringPlace(state: WotrState, chip: number): Point {
  const { mordorStep, regionId } = state.fellowship;
  const step = MORDOR_TRACK.find((m) => m.step === mordorStep);
  if (step) return step;
  const { x, y } = REGION_ON_MAP[regionId]!.center;
  return { x, y: standIn(state, regionId) ? y - 24 * chip : y };
}

const Pieces: React.FC<PiecesProps> = ({ view, before, travel, latest, sizes: { chip: size, far } }) => {
  const f = view.fellowship;
  const at = ringPlace(view, size);
  const steps = f.mordorStep !== null ? 'Mordor' : f.revealed ? 'found' : f.progress > 0 ? count(f.progress, 'step') : 'hidden';
  const width = far ? 28 : 34 + steps.length * 7.4;
  /** Who joins others there walks on their own for as long as it takes. */
  const joining = before ? travel.filter((t) => t.from && standIn(before, t.to)) : [];
  return (
    <g>
      {f.mordorStep !== null && MORDOR_TRACK.map((m) => (
        <g key={m.step} className={`wr-doom${m.step === f.mordorStep ? ' is-here' : ''}`} transform={`translate(${m.x} ${m.y})`}><circle r="11" /><text y="4.4">{m.step}</text></g>
      ))}
      {latest?.at.map((id) => <circle key={id} className={`wr-latest is-${latest.side}`} cx={REGION_ON_MAP[id]?.center.x} cy={REGION_ON_MAP[id]?.center.y} r={25 * size} />)}
      {REGIONS_ON_MAP.map((r) => {
        const { x, y } = r.center;
        const waits = joining.some((t) => t.to === r.id);
        const stand = standIn(waits ? before! : view, r.id);
        const { control } = view.regions[r.id]!;
        const captured = r.def.nativeSide && r.def.settlement && control && control !== r.def.nativeSide;
        const comes = travel.filter((t) => t.to === r.id && t.from).sort((a, b) => b.units - a.units)[0];
        return (
          <g key={r.id}>
            <circle cx={x} cy={y} r="2" fill="none" data-glide-spot={spotOf(r.id)} />
            {captured && <path className={`wr-flag is-${control}`} d={FLAG} transform={`translate(${x + (stand ? 14 * size : -3)} ${y - (stand ? 12 * size : -8)}) scale(${size})`} />}
            {stand && (
              <g transform={`translate(${x} ${y}) scale(${size})`} data-glide={`chip:${r.id}`} data-glide-from={comes && !waits ? spotOf(comes.from!) : undefined}><Chip stand={stand} far={far} /></g>
            )}
          </g>
        );
      })}
      {joining.map((t) => {
        const { x, y } = REGION_ON_MAP[t.to]!.center;
        const n = t.units || t.nazgul + t.who.length;
        const stand: Stand = {
          side: t.side, n, led: t.units > 0 && t.nazgul + t.who.length > 0, inside: 0, who: t.units > 0 || t.nazgul > 0 ? undefined : t.who[0],
          picture: unitPicture(t.units > 0 ? 'regular' : 'leader', t.side),
        };
        return (
          <g key={`${t.from} ${t.to} ${t.side}`} transform={`translate(${x} ${y}) scale(${size})`} data-glide={`way:${t.from}:${t.to}:${t.side}`} data-glide-from={spotOf(t.from!)}><Chip stand={stand} far={far} /></g>
        );
      })}
      <g className={`wr-ring${f.revealed ? ' is-found' : ''}`} transform={`translate(${at.x} ${at.y}) scale(${size})`} data-glide="ring">
        <title>{f.revealed ? 'The Fellowship. It has been found.' : `The Fellowship was last seen here${f.progress > 0 ? `, and has moved ${count(f.progress, 'step')} since then` : ''}.`}</title>
        <rect x={-width / 2} y="-12" width={width} height="24" rx="12" />
        <svg x={far ? -10 : -width / 2 + 2} y="-10" width="20" height="20"><Counter src={PICTURE.fellowship} back={f.revealed} /></svg>
        {!far && <text x={-width / 2 + 26} y="4.4">{steps}</text>}
      </g>
    </g>
  );
};

// ---- The frame: drag, pinch, wheel, and the camera ----

const centers = (ids: readonly string[]): Point[] => ids.flatMap((id) => REGION_ON_MAP[id]?.center ?? []);

interface Sight extends Point { scale: number }

/** What is in sight: the stage writes it into the style of its content. */
function sight(stage: HTMLElement): Sight | null {
  const found = /translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\(([\d.]+)\)/.exec(stage.querySelector<HTMLElement>('.hub-panzoom-content')?.style.transform ?? '');
  return found && { x: Number(found[1]), y: Number(found[2]), scale: Number(found[3]) };
}

/** Below this nobody can read the names of open land. */
const FAR = 0.5;

/** The scale of the whole map in this box, and whether it is shown from far away. */
function useSight(box: RefObject<HTMLDivElement | null>, stage: RefObject<PanZoomHandle | null>): { opening: number; far: boolean } {
  const [opening, setOpening] = useState(1);
  const [far, setFar] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    const content = el?.querySelector('.hub-panzoom-content');
    if (!el || !content) return;
    let last: { w: number; h: number; at: Sight | null } = { w: 0, h: 0, at: null };
    const look = () => {
      const at = sight(el);
      if (at) setFar(at.scale < FAR);
      if (el.clientWidth === last.w && el.clientHeight === last.h) last.at = at;
    };
    const measure = () => {
      const [w, h] = [el.clientWidth, el.clientHeight];
      setOpening(Math.max(w / LAND.width, h / LAND.height) || 1);
      const { at } = last;
      // The stage starts again with the whole map when its box turns from upright to wide. On a phone that is only
      // the dock that needs more room, and everybody goes on looking at the same place.
      if (at && last.w === w && last.w > last.h !== w > h) {
        const [width, height] = [w / at.scale, h / at.scale];
        stage.current?.focus({ x: (w / 2 - at.x) / at.scale - width / 2, y: (last.h / 2 - at.y) / at.scale - height / 2, width, height });
      }
      last = { w, h, at: sight(el) };
      look();
    };
    measure();
    const size = new ResizeObserver(measure);
    size.observe(el);
    const moves = new MutationObserver(look);
    moves.observe(content, { attributes: true, attributeFilter: ['style'] });
    return () => { size.disconnect(); moves.disconnect(); };
  }, [box, stage]);
  return { opening, far };
}

interface WotrMapProps extends Omit<PiecesProps, 'sizes'> {
  marks: MapMarks;
  selected: string | null;
  focus: MapFocus | null;
  phone: boolean;
  /** A window covers the map: pieces set off when it is gone. */
  hold: boolean;
  /** At the start the pieces come onto the map with this. */
  dealt: string;
  onRegion: (id: string) => void;
  onFind: () => void;
}

const MAX_SCALE = 2.2;
const PAD = 66;

export const WotrMap: React.FC<WotrMapProps> = ({ view, before, travel, latest, marks, selected, focus, phone, hold, dealt, onRegion, onFind }) => {
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<PanZoomHandle>(null);
  const svg = useRef<SVGSVGElement>(null);
  const { opening, far } = useSight(box, stage);
  useGlide(svg, view.seed, { hold });

  // Pieces and names keep about the same size on the screen, whatever part of the map a screen opens with.
  const sizes = useMemo((): Sizes => (far ? { chip: Math.min(2.3, 0.69 / opening), name: Math.min(2.4, 0.69 / opening), far }
    : phone ? { chip: 1.22, name: 1, far }
    : { chip: Math.min(1.6, Math.max(1.2, 1.18 / opening)), name: Math.min(1.25, Math.max(1, 0.98 / opening)), far }), [far, phone, opening]);

  /** Below this, neighbors are hard to tell apart and to tap. */
  const near = phone ? 0.96 : 0.72;
  useEffect(() => {
    if (!focus || focus.ids.length === 0) return;
    // One frame later: the dock may have changed its height with the same step.
    const frame = requestAnimationFrame(() => {
      const el = box.current;
      const now = el && sight(el);
      if (!el || !now) return;
      const places = centers(focus.ids);
      const anchor = focus.anchor ? centers([focus.anchor])[0] : undefined;
      const all = anchor ? [...places, anchor] : places;
      const inside = all.every(({ x, y }) => {
        const [px, py] = [now.x + x * now.scale, now.y + y * now.scale];
        return px > 24 && px < el.clientWidth - 24 && py > 24 && py < el.clientHeight - 24;
      });
      if (inside && now.scale >= near) return;
      const [mostW, mostH] = [el.clientWidth / near, el.clientHeight / near];
      const [xs, ys] = [all.map((p) => p.x), all.map((p) => p.y)];
      let rect = { x: Math.min(...xs) - PAD, y: Math.min(...ys) - PAD, width: Math.max(...xs) - Math.min(...xs) + 2 * PAD, height: Math.max(...ys) - Math.min(...ys) + 2 * PAD };
      if (rect.width > mostW || rect.height > mostH) {
        // Too far apart for one look: where most of them are. The list beside the map has them all.
        const close = (p: { x: number; y: number }) => places.filter((q) => Math.abs(q.x - p.x) < mostW / 2 - 40 && Math.abs(q.y - p.y) < mostH / 2 - 40).length;
        const best = anchor ?? places.reduce((a, b) => (close(b) > close(a) ? b : a));
        rect = { x: best.x - mostW / 2, y: best.y - mostH / 2, width: mostW, height: mostH };
      }
      // Never closer than it takes to see what is around.
      const [w, h] = [Math.max(rect.width, el.clientWidth / 1.35), Math.max(rect.height, el.clientHeight / 1.35)];
      stage.current?.focus({ x: rect.x - (w - rect.width) / 2, y: rect.y - (h - rect.height) / 2, width: w, height: h });
    });
    return () => cancelAnimationFrame(frame);
    // The key says when there is something new to look at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.key, near]);

  // The wheel zooms where the mouse is. React listens too late to keep the page from scrolling.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const now = sight(el);
      if (!now) return;
      const to = Math.min(MAX_SCALE, now.scale * Math.exp(-e.deltaY * 0.0016));
      const { left, top, width, height } = el.getBoundingClientRect();
      if (to <= opening) return stage.current?.zoomBy(to / now.scale);
      const [px, py] = [e.clientX - left, e.clientY - top];
      stage.current?.focus({ x: (px - now.x) / now.scale - px / to, y: (py - now.y) / now.scale - py / to, width: width / to, height: height / to });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [opening]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      if (e.key === '+' || e.key === '=') stage.current?.zoomBy(1.45);
      else if (e.key === '-') stage.current?.zoomBy(1 / 1.45);
      else if (e.key === '0') stage.current?.reset();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const latestTap = useRef(onRegion);
  latestTap.current = onRegion;
  const tap = useCallback((id: string) => latestTap.current(id), []);
  const ground = useMemo(() => <Ground />, []);

  return (
    <div className="wr-map" ref={box}>
      <PanZoomStage ref={stage} contentWidth={MAP_WIDTH} contentHeight={MAP_HEIGHT} bounds={LAND} maxScale={MAX_SCALE} className="wr-stage">
        <svg ref={svg} className="wr-board" viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} role="group" aria-label="Map of Middle-earth">
          {ground}
          <Regions marks={marks} selected={selected} onRegion={tap} />
          <Names view={view} marks={marks} selected={selected} sizes={sizes} onlyTargets={phone} />
          <g pointerEvents="none" className={dealt}><Pieces view={view} before={before} travel={travel} latest={latest} sizes={sizes} /></g>
        </svg>
      </PanZoomStage>
      <div className="wr-zoom">
        <button type="button" onClick={() => stage.current?.zoomBy(1.45)} aria-label="Closer"><Plus size={20} /></button>
        <button type="button" onClick={() => stage.current?.zoomBy(1 / 1.45)} aria-label="Farther away"><Minus size={20} /></button>
        <button type="button" onClick={() => stage.current?.reset()} aria-label="The whole map"><Maximize size={18} /></button>
        <button type="button" onClick={onFind} aria-label="Find a place"><Search size={18} /></button>
      </div>
    </div>
  );
};
