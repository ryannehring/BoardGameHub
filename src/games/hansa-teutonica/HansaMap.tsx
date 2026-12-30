import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PanZoomStage, type PanZoomHandle } from '../../hub/PanZoomStage';
import { useGlide } from '../../hub/useGlide';
import { isTypingInInput } from '../../hub/useTabletopPreferences';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import { ALL_ABILITY_TRACKS, ABILITY_META, ROUTES } from './data';
import { drawnPieces, HansaBoard, type DrawnPiece, type HansaBoardProps, type Ring } from './HansaBoard';
import { CLOSE_WIDTH, frame, grown, hitAt, holds, INSIDE, MAP, mapShape, TICKET, type Box, type MapHit, type Spot } from './map';
import type { HansaState } from './types';

/** What has changed is marked this long, also after something has covered the map. */
const RING_MS = 4500;
const LEAVE_MS = 900;
/** Somebody who has just moved the map looks at something: it does not move by itself then. */
const LOOKING_MS = 8000;
const DRAG_PX = 9;
/** Pixels for each unit of the map: larger than this, the names gain nothing, and the eye loses the way. */
const LARGEST = 0.8;
const SEE_NEWS_MS = 2800;
const MARKER_COLOR = '#f59e0b';

/** Where something is new between two moments of the match, in the color of whoever it belongs to. */
function changesBetween(was: HansaState, now: HansaState): Omit<Ring, 'key'>[] {
  const { roads, cities } = mapShape(now.mapVariant);
  const color = (id: string) => now.players.find((p) => p.id === id)!.colorHex;
  const before = new Map(drawnPieces(was).map((p) => [p.id, p]));
  const markers = new Set(Object.values(was.routeBonusMarkers).map((m) => m?.id));
  return [
    ...drawnPieces(now)
      .filter((p) => !p.waits && (before.get(p.id)?.x !== p.x || before.get(p.id)?.y !== p.y))
      .map((p) => ({ x: p.x, y: p.y, r: p.size / 2 + 8, color: color(p.ownerId) })),
    ...ROUTES.flatMap(({ id }) => {
      const marker = now.routeBonusMarkers[id];
      return marker && !markers.has(marker.id) ? [{ x: roads[id].ticket.x - TICKET.width / 2 + 15, y: roads[id].ticket.y, r: 25, color: MARKER_COLOR }] : [];
    }),
    ...now.players.flatMap((p) => ALL_ABILITY_TRACKS
      .filter((track) => p.desk[track] > (was.players.find((q) => q.id === p.id)?.desk[track] ?? 0))
      .map((track) => ({ ...cities[ABILITY_META[track].cityId].skill!.picture, r: 25, color: p.colorHex }))),
  ];
}

export interface MapFocus {
  /** The map goes there once for each key. */
  key: string;
  /** Null: all of it. */
  box: Box | null;
  /** Once in a turn, and not while somebody looks around. */
  polite?: boolean;
  /** The map stays where it is if at least half of these are in sight. */
  stay?: readonly Spot[];
  /** Only from the whole map: what was chosen there is small. */
  closer?: boolean;
}

export interface MapHandle {
  /** All of the map, or back to where it was. */
  show: (whole: boolean) => void;
  zoom: (by: number) => void;
}

interface HansaMapProps extends Pick<HansaBoardProps, 'state' | 'targets' | 'picking' | 'picked' | 'ghost' | 'network' | 'networkColor'> {
  ref: React.Ref<MapHandle>;
  whole: boolean;
  onWhole: (whole: boolean) => void;
  /** This player has to choose something, so the map does not follow what others do. */
  deciding: boolean;
  focus: MapFocus | null;
  /** Something covers the map: pieces wait with their way. */
  hold: boolean;
  onHit: (hit: MapHit, legal: boolean, finger: boolean) => void;
}

/** The map to push and pinch. On a phone it goes by itself to where something happens. */
export const HansaMap: React.FC<HansaMapProps> = ({ ref, state, targets, picking, picked, ghost, network, networkColor, whole, onWhole, deciding, focus, hold, onHit }) => {
  const stage = useRef<HTMLDivElement>(null);
  const board = useRef<SVGSVGElement>(null);
  const zoom = useRef<PanZoomHandle>(null);
  const isPhone = useIsPhone();
  const touch = useIsTouch() || isPhone;
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const looked = useRef({ from: null as Spot | null, at: 0, width: 0 });
  /** So much of the map somebody has chosen to see, with two fingers. */
  const liked = useRef(CLOSE_WIDTH);

  useLayoutEffect(() => {
    const el = stage.current!;
    const measure = () => setSize((now) => (now?.w === el.clientWidth && now.h === el.clientHeight ? now : { w: el.clientWidth, h: el.clientHeight }));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // A larger screen shows all of the map. In the shape of the stage, filling means fitting.
  const bounds = useMemo((): Box => {
    if (isPhone || !size?.h) return INSIDE;
    const width = Math.max(INSIDE.width, (INSIDE.height * size.w) / size.h);
    const height = (width * size.h) / size.w;
    return { x: INSIDE.x + (INSIDE.width - width) / 2, y: INSIDE.y + (INSIDE.height - height) / 2, width, height };
  }, [isPhone, size]);
  const boundsKey = isPhone ? '' : [bounds.width, bounds.height].map(Math.round).join();
  const opened = useRef(false);
  useLayoutEffect(() => {
    // The stage opens with this view by itself, and would only fly there from its corner.
    if (opened.current && boundsKey) zoom.current?.reset();
    opened.current = size !== null;
  }, [boundsKey, size !== null]);

  useGlide(board, state.seed, { hold });

  // ---- What has just changed ----
  const before = useRef(state);
  const count = useRef(0);
  const changed = useRef(0);
  const [rings, setRings] = useState<(Ring & { until: number })[]>([]);
  const [leaving, setLeaving] = useState<DrawnPiece[]>([]);
  const [news, setNews] = useState<Spot[]>([]);
  useEffect(() => {
    const was = before.current;
    before.current = state;
    if (was === state || was.seed !== state.seed) return;
    const until = Date.now() + RING_MS;
    const changes = changesBetween(was, state);
    if (changes.length) {
      setRings((now) => [...now, ...changes.map((c) => ({ ...c, key: `ring-${count.current++}`, until }))]);
      setNews(changes);
      changed.current = Date.now();
    }
    const here = new Set(drawnPieces(state).map((p) => p.id));
    const left = drawnPieces(was).filter((p) => !here.has(p.id));
    if (left.length) setLeaving(left);
  }, [state]);
  useEffect(() => {
    if (leaving.length === 0) return;
    const timer = window.setTimeout(() => setLeaving([]), LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);
  useEffect(() => { if (!hold) setRings((now) => (now.length ? now.map((r) => ({ ...r, until: Date.now() + RING_MS })) : now)); }, [hold]);
  useEffect(() => {
    if (hold || rings.length === 0) return;
    const next = Math.min(...rings.map((r) => r.until));
    const timer = window.setTimeout(() => setRings((now) => now.filter((r) => r.until > next)), Math.max(0, next - Date.now()));
    return () => window.clearTimeout(timer);
  }, [rings, hold]);

  // ---- Where the map goes by itself ----
  const busy = () => looked.current.from !== null || Date.now() - looked.current.at < LOOKING_MS;
  const last = useRef<Box | null>(null);
  const go = (box: Box | null) => {
    onWhole(box === null);
    if (box && size) {
      last.current = box;
      return zoom.current?.focus(grown(box, size.w / LARGEST, size.h / LARGEST));
    }
    // From the middle, or one side would be cut off.
    zoom.current?.reset();
    zoom.current?.zoomBy(0.01);
  };
  /** The part of the map that is in sight, in its own units. */
  const inSight = (): Box | null => {
    const [frameBox, map] = [stage.current?.getBoundingClientRect(), board.current?.getBoundingClientRect()];
    if (!frameBox?.width || !map?.width) return null;
    const k = map.width / MAP.width;
    return { x: (frameBox.left - map.left) / k, y: (frameBox.top - map.top) / k, width: frameBox.width / k, height: frameBox.height / k };
  };
  useImperativeHandle(ref, () => ({
    show: (all) => {
      looked.current.at = Date.now();
      go(all ? null : last.current ?? INSIDE);
    },
    zoom: (by) => zoom.current?.zoomBy(by),
  }));
  const began = useRef(0);
  const turns = useRef(new Set<string>());
  useEffect(() => {
    if (!isPhone || news.length === 0 || busy() || (deciding && Date.now() - began.current > 1000)) return;
    const seen = inSight();
    if (!seen) return;
    const need = frame(news, 34);
    if (need.x >= seen.x && need.y >= seen.y && need.x + need.width <= seen.x + seen.width && need.y + need.height <= seen.y + seen.height) return;
    go(grown(need, liked.current, 0));
  }, [news]);
  useEffect(() => {
    if (!isPhone || !focus || !size) return;
    if (!focus.polite) {
      const seen = inSight();
      if ((focus.closer && !whole) || (seen && focus.stay && focus.stay.filter((spot) => holds(seen, spot, -12)).length >= focus.stay.length / 2)) return;
      return go(focus.box);
    }
    if (turns.current.has(focus.key)) return;
    // The turn begins with what the others have just done.
    began.current = Date.now();
    const timer = window.setTimeout(() => {
      turns.current.add(focus.key);
      if (!busy()) go(focus.box);
    }, Date.now() - changed.current < 1000 ? SEE_NEWS_MS : 0);
    return () => window.clearTimeout(timer);
  }, [focus?.key, isPhone, size !== null]);

  // ---- Taps and keys ----
  const tapped = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const k = r.width / MAP.width;
    const finger = touch || (e.nativeEvent as PointerEvent).pointerType === 'touch';
    const found = hitAt(state, targets, { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }, k, finger);
    if (found) onHit(found.hit, found.legal, finger);
  };
  const latest = useRef(tapped);
  latest.current = tapped;
  const onClick = useCallback((e: React.MouseEvent<SVGSVGElement>) => latest.current(e), []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[aria-modal="true"], dialog[open]')) return;
      if (e.key === '+' || e.key === '=') zoom.current?.zoomBy(1.25);
      else if (e.key === '-') zoom.current?.zoomBy(0.8);
      else if (e.key === '0') zoom.current?.reset();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  const pressed = (e: React.PointerEvent) => {
    if (e.isPrimary) Object.assign(looked.current, { from: { x: e.clientX, y: e.clientY }, width: inSight()?.width ?? 0 });
  };
  const dragged = ({ clientX, clientY }: React.PointerEvent) => {
    const { from } = looked.current;
    if (from && Math.hypot(clientX - from.x, clientY - from.y) > DRAG_PX) looked.current.at = Date.now();
  };
  const released = () => {
    looked.current.from = null;
    const width = inSight()?.width ?? 0;
    if (!isPhone || Math.abs(width - looked.current.width) < 5) return;
    const all = width > INSIDE.width * 0.94;
    if (!all) liked.current = width;
    onWhole(all);
  };

  return (
    <main className="ht-map" data-held={hold || undefined}>
      <div ref={stage} className="ht-map-frame" onPointerDown={pressed} onPointerMove={dragged} onPointerUp={released} onPointerCancel={released}>
        {size && (
          <PanZoomStage ref={zoom} className="ht-map-stage" contentWidth={MAP.width} contentHeight={MAP.height} bounds={bounds} maxScale={2.4}>
            <HansaBoard
              ref={board} state={state} targets={targets} picking={picking} picked={picked} ghost={ghost} network={network} networkColor={networkColor}
              rings={rings} leaving={leaving} shadows={!touch} onClick={onClick}
            />
          </PanZoomStage>
        )}
      </div>
    </main>
  );
};
