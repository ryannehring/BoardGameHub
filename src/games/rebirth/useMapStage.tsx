import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PanZoomStage, type PanZoomHandle, type PanZoomRect } from '../../hub/PanZoomStage';
import { mapById } from './maps';
import { RebirthMap, type RebirthMapProps } from './RebirthMap';
import type { HexDef } from './types';

/*
 * The map in its frame. Where the whole island fits with spaces that are easy to hit, it simply stands there.
 * On a phone it is larger than the frame, and goes to where something happens: first the tile of somebody
 * else, and then the spaces for one's own.
 */

/** The board art is 1500 x 2240. Everything on it is laid out 1000 wide, and then scaled. */
const BOARD_W = 1000;
const BOARD_H = (BOARD_W * 2240) / 1500;
/** From the middle of one space to the next. */
const HEX = 78.4;
/** The island without the sea around it. */
const ISLAND: PanZoomRect = { x: 60, y: 76, width: 874, height: 1330 };
/** A space on the screen: easy to hit, still possible to hit, big enough to follow. */
const COMFY_PX = 46;
const TAP_PX = 36;
const SEE_PX = 28;
/** The map goes to a tile that lands out of sight, and only then the tile sets off: both at once would carry it along. As in the CSS. */
export const TRAVEL_MS = 600;
/** Everybody looks at the newest tile this long. */
const LOOK_MS = 2200;
/** Nobody moves the map away from under a finger. */
const HANDS_ON_MS = 4000;
/** The map has come to rest after a move. */
const AT_REST_MS = 380;

const hexX = (h: HexDef) => (h.xPct / 100) * BOARD_W;
const hexY = (h: HexDef) => (h.yPct / 100) * BOARD_H;

/** Views (at a comfortable zoom) that together show all these spaces, fullest first. */
function spaceViews(hexes: readonly HexDef[], w: number, h: number): PanZoomRect[] {
  const width = (w * HEX) / COMFY_PX;
  const height = (h * HEX) / COMFY_PX;
  const views: PanZoomRect[] = [];
  let left = hexes.map((x) => ({ x: hexX(x), y: hexY(x) }));
  while (left.length > 0) {
    let best: typeof left = [];
    for (const a of left) {
      for (const b of left) {
        const inside = left.filter((p) => p.x >= a.x && p.x <= a.x + width - HEX * 1.1 && p.y >= b.y && p.y <= b.y + height - HEX * 1.25);
        if (inside.length > best.length) best = inside;
      }
    }
    if (best.length === 0) best = [left[0]!];
    const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;
    views.push({ x: middle(best.map((p) => p.x)) - width / 2, y: middle(best.map((p) => p.y)) - height / 2, width, height });
    left = left.filter((p) => !best.includes(p));
  }
  return views;
}

export interface MapStage {
  frame: React.ReactNode;
  /** The whole island fits with spaces that are easy to hit, so there is nothing to look for. */
  whole: boolean;
  /** Only a part of the island is in sight right now. */
  zoomed: boolean;
  /** How many views it takes to see all glowing spaces, and the way to the next one. */
  views: number;
  view: number;
  nextView: () => void;
  zoomBy: (factor: number) => void;
  /** Closer, or back to the whole island. */
  toggle: () => void;
  showAll: () => void;
  /** Goes there, unless it is in sight already. */
  show: (hexIds: readonly string[]) => void;
}

export function useMapStage(props: Omit<RebirthMapProps, 'canvasRef' | 'className' | 'style'> & {
  /** Names the tile this device has to place now, or null. */
  turn: string | null;
  /** The newest tile. */
  newest: { n: number; hexId: string; mine: boolean } | null;
  /** False while another page is open. */
  visible: boolean;
  /** Hears when the map sets off to a tile, and when the tile itself does. */
  onTheWay: (on: boolean) => void;
}): MapStage {
  const { turn, newest, visible, onTheWay, ...map } = props;
  const { hexes } = mapById(map.game.mapId);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  /** What the map shows: the newest tile only once the map is there. */
  const [drawn, setDrawn] = useState(map.game);
  const stage = useRef<PanZoomHandle>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const touched = useRef(0);
  const seen = useRef(newest?.n ?? 0);
  const picked = useRef(map.pick);
  picked.current = map.pick;
  const { w, h } = size;

  const zoom = useRef((_factor: number) => {});
  useLayoutEffect(() => {
    if (!box) return;
    const read = () => setSize((old) => (old.w === box.clientWidth && old.h === box.clientHeight ? old : { w: box.clientWidth, h: box.clientHeight }));
    read();
    const watch = new ResizeObserver(read);
    watch.observe(box);
    // The browser zooms the page with these otherwise.
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoom.current(Math.exp(-e.deltaY / 300));
    };
    box.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      watch.disconnect();
      box.removeEventListener('wheel', onWheel);
    };
  }, [box]);

  const fit = w && h ? Math.min(w / ISLAND.width, h / ISLAND.height) : 1;
  const measure = useCallback(() => setZoomed((canvas.current?.getBoundingClientRect().width ?? 0) > BOARD_W * fit * 1.08), [fit]);
  /** Everything that moves the map goes through here. `travels`: to another place, so slowly that the eye goes along. */
  const move = useCallback((how: (at: PanZoomHandle) => void, travels = false) => {
    box?.toggleAttribute('data-travels', travels);
    if (stage.current) how(stage.current);
    window.setTimeout(measure, AT_REST_MS);
  }, [box, measure]);
  const whole = HEX * fit >= TAP_PX;
  zoom.current = (factor) => move((at) => at.zoomBy(factor));
  /** The island in the middle of a rectangle as wide and high as the frame. */
  const bounds = useMemo((): PanZoomRect => ({
    x: ISLAND.x + ISLAND.width / 2 - (w || 1) / fit / 2, y: ISLAND.y + ISLAND.height / 2 - (h || 1) / fit / 2, width: (w || 1) / fit, height: (h || 1) / fit,
  }), [w, h, fit]);

  const legalKey = [...map.legal].join(' ');
  const views = useMemo(() => (whole || !w || !h ? [] : spaceViews(hexes.filter((x) => map.legal.has(x.id)), w, h)), [legalKey, hexes, whole, w, h]);

  /** How many of these can be seen, and are this large. */
  const inSight = useCallback((ids: readonly string[], px: number) => {
    const el = canvas.current?.getBoundingClientRect();
    const frame = box?.getBoundingClientRect();
    if (!el || !frame) return 0;
    if ((el.width / BOARD_W) * HEX < px) return 0;
    const half = (el.width / BOARD_W) * (HEX / 2);
    return hexes.filter((x) => ids.includes(x.id)).filter((x) => {
      const at = { x: el.x + (x.xPct / 100) * el.width, y: el.y + (x.yPct / 100) * el.height };
      return at.x - half >= frame.left - 2 && at.x + half <= frame.right + 2 && at.y - half >= frame.top - 2 && at.y + half <= frame.bottom + 2;
    }).length;
  }, [box, hexes]);

  const show = useCallback((ids: readonly string[]) => {
    const all = hexes.filter((x) => ids.includes(x.id));
    if (all.length === 0 || !w || !h || inSight(ids, SEE_PX) === all.length) return;
    if (whole) return move((at) => at.reset(), true);
    const xs = all.map(hexX);
    const ys = all.map(hexY);
    const width = Math.max((w * HEX) / COMFY_PX, Math.max(...xs) - Math.min(...xs) + HEX * 1.6);
    const height = Math.max((h * HEX) / COMFY_PX, Math.max(...ys) - Math.min(...ys) + HEX * 1.8);
    move((at) => at.focus({ x: (Math.min(...xs) + Math.max(...xs)) / 2 - width / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 - height / 2, width, height }), true);
  }, [hexes, whole, w, h, inSight, move]);

  const showLegal = () => {
    if (inSight([...map.legal], TAP_PX) >= Math.min(3, map.legal.size)) return;
    if (whole) return move((at) => at.reset(), true);
    setView(0);
    if (views[0]) move((at) => at.focus(views[0]!), true);
  };

  // A frame of another shape: the whole island again, where it fits.
  useEffect(() => { if (whole) move((at) => at.reset()); }, [whole, w, h]);

  const free = w > 0 && visible && !map.hold && !map.setup.isAnimating;
  const upright = h > w;
  const behind = drawn !== map.game;
  /** Where somebody else has just placed a tile, unless there is a finger on the map. */
  const news = () => (newest && !newest.mine && newest.n > seen.current && map.spots.length === 0 && Date.now() - touched.current > HANDS_ON_MS ? [newest.hexId] : []);
  useEffect(() => { box?.removeAttribute('data-moved'); }, [box, turn]);
  useLayoutEffect(() => {
    if (!free || !behind) return;
    let waiting = true;
    const draw = () => { if (waiting) setDrawn(map.game); };
    const place = news();
    if (inSight(place, SEE_PX) === place.length) return draw();
    onTheWay(true);
    // The texts around the map have changed just now, and in a frame that gets another size it jumps instead of traveling.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (box?.clientWidth !== w || box.clientHeight !== h) {
          onTheWay(false);
          draw();
          return;
        }
        show(place);
        const travel = canvas.current?.parentElement?.getAnimations()[0];
        // Also when a finger stops it.
        if (travel) travel.finished.then(draw, draw);
        else draw();
      });
    });
    return () => {
      waiting = false;
      cancelAnimationFrame(frame);
      onTheWay(false);
    };
  }, [free, behind, map.game, w, h]);
  useEffect(() => {
    if (!free || behind || map.spots.length > 0) return;
    show(news());
    const look = newest && newest.n > seen.current ? LOOK_MS : 0;
    // The finger that chose the space for one's own tile is gone again.
    if (look && newest?.mine) touched.current = 0;
    seen.current = newest?.n ?? 0;
    if (!turn) return;
    let timer = window.setTimeout(function go() {
      const handsOn = look && touched.current + HANDS_ON_MS - Date.now();
      if (handsOn > 0) timer = window.setTimeout(go, handsOn);
      else if (!picked.current) showLegal();
    }, look);
    return () => window.clearTimeout(timer);
  }, [free, behind, turn, newest?.n, legalKey, upright, whole, map.spots.length]);

  const spots = map.spots.join(' ');
  useEffect(() => { if (spots && w > 0) show(spots.split(' ')); }, [spots, w > 0]);

  return {
    whole, zoomed, view, views: views.length, show,
    nextView: () => {
      const next = (view + 1) % Math.max(1, views.length);
      setView(next);
      if (views[next]) move((at) => at.focus(views[next]!), true);
    },
    zoomBy: (factor) => move((at) => at.zoomBy(factor)),
    toggle: () => move((at) => (zoomed ? at.reset() : at.zoomBy(COMFY_PX / (HEX * fit)))),
    showAll: () => move((at) => at.reset()),
    frame: (
      <div
        ref={setBox} className="rb-map"
        onPointerMove={(e) => { if (e.pointerType === 'mouse' && (e.movementX !== 0 || e.movementY !== 0) && !e.currentTarget.hasAttribute('data-moved')) e.currentTarget.setAttribute('data-moved', ''); }}
        onPointerLeave={(e) => { e.currentTarget.removeAttribute('data-moved'); }}
        onPointerDownCapture={() => { touched.current = Date.now(); }} onPointerUp={() => move(() => {})} onTransitionEnd={measure}
      >
        {w > 0 && (
          <PanZoomStage ref={stage} contentWidth={BOARD_W} contentHeight={BOARD_H} bounds={bounds} maxScale={1.5}>
            <RebirthMap {...map} game={drawn} names={map.names && (whole || zoomed)} canvasRef={canvas} />
          </PanZoomStage>
        )}
      </div>
    ),
  };
}
