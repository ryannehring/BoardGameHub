import { useLayoutEffect, useRef, type RefObject } from 'react';

/*
 * Pieces travel to their new place. Without this a board game on a screen is hard to follow: in the next
 * picture the pieces simply are somewhere else, and nobody has seen who moved what.
 */

/** Slow enough to follow with the eye. A long way takes longer. */
export const glideMs = (px: number): number => Math.min(1600, Math.round(800 + px));
const SET_DOWN_MS = 750;
/** Several new pieces come one after the other. */
const NEXT_MS = 90;
const OWN_MOVES = /^(left|top|right|bottom|inset|transform|translate|x|y|cx|cy)/;

type Piece = HTMLElement | SVGGraphicsElement;
interface Point { x: number; y: number }
/** `way` is in the units in which the piece is moved: the map can be zoomed while it travels. */
interface Ride { piece: Piece; by: Animation; way: Point }
/** As a part of the container, and where it was seen on the screen. */
interface Place { part: Point; seen: Point }

const middle = (r: DOMRect): Point => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
const long = (p: Point) => Math.hypot(p.x, p.y);

let zoomed: boolean | null = null;
/** Safari leaves the zoom of what an SVG sits in out of its matrix. */
function matrixHasZoom(): boolean {
  if (zoomed === null) {
    const box = document.createElement('div');
    box.style.cssText = 'position: absolute; visibility: hidden; transform: scale(2)';
    box.innerHTML = '<svg width="10" height="10"></svg>';
    document.body.append(box);
    zoomed = ((box.firstChild as SVGSVGElement).getScreenCTM()?.a ?? 2) > 1.5;
    box.remove();
  }
  return zoomed;
}

/** What one unit inside this part of an SVG is on the screen right now. */
function svgScale(part: SVGGraphicsElement): DOMMatrix | null {
  const m = part.getScreenCTM?.();
  if (!m || matrixHasZoom()) return m;
  let svg = part.ownerSVGElement ?? (part as SVGSVGElement);
  while (svg.ownerSVGElement) svg = svg.ownerSVGElement;
  const by = svg.clientWidth ? svg.getBoundingClientRect().width / svg.clientWidth : 1;
  return new DOMMatrix([m.a * by, m.b * by, m.c * by, m.d * by, 0, 0]);
}

export interface GlideOptions {
  /** Something covers the board right now. The pieces set off when it is gone. */
  hold?: boolean;
}

/**
 * Give every piece that can move `data-glide="<its own id>"`. When it has a new place inside the container, it
 * glides there. A piece that was not there before comes from the element with `data-glide-spot="<name>"` if it
 * names one in `data-glide-from`, such as a player's supply, and is set down from above if not.
 *
 * Call it in the component that draws the pieces. The container is the map itself, not the frame it is zoomed
 * and dragged in. `board` names what is shown (the match, and whose board): nothing moves when that changes.
 */
export function useGlide(container: RefObject<HTMLElement | SVGSVGElement | null>, board: string | number, { hold = false }: GlideOptions = {}) {
  const known = useRef<{ board: string | number; box: DOMRect; at: Map<string, Place> } | null>(null);
  /** By name, not by element: React may draw a piece anew while it travels. */
  const rides = useRef(new Map<string, Ride>());

  useLayoutEffect(() => {
    const root = container.current;
    const box = root?.getBoundingClientRect();
    if (!root || !box?.width || !box.height || hold) return;
    const last = known.current?.board === board ? known.current : null;
    const before = last?.at;
    // A map that is zoomed keeps its shape, and the parts are right. A row that takes another line does not.
    const reshaped = last !== null && Math.abs(last.box.height * box.width / last.box.width - box.height) > 1;
    if (!before) {
      for (const ride of rides.current.values()) ride.by.cancel();
      rides.current.clear();
    }
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const zoom = root instanceof HTMLElement && root.offsetWidth ? box.width / root.offsetWidth : 1;
    const at = new Map<string, Place>();
    let late = 0;

    /** What one unit of this piece is on the screen right now. */
    const scale = (piece: Piece) => (piece instanceof SVGElement ? svgScale(piece.parentNode as SVGGraphicsElement) : null) ?? new DOMMatrix([zoom, 0, 0, zoom, 0, 0]);
    const turn = (m: DOMMatrix, { x, y }: Point): Point => ({ x: m.a * x + m.c * y, y: m.b * x + m.d * y });
    const send = (id: string, piece: Piece, from: Point, duration: number, delay: number) => {
      const way = turn(scale(piece).inverse(), from);
      const by = piece.animate([{ translate: `${way.x}px ${way.y}px`, zIndex: 30 }, { translate: '0px 0px', zIndex: 30 }], {
        duration, delay, easing: 'cubic-bezier(.45, .05, .25, 1)', fill: 'backwards', composite: 'add',
      });
      rides.current.get(id)?.by.cancel();
      rides.current.set(id, { piece, by, way });
    };

    for (const piece of root.querySelectorAll<Piece>('[data-glide]')) {
      const id = piece.dataset.glide!;
      // A piece with a CSS transition of its own would be measured where it was, and then travel twice.
      for (const own of piece.getAnimations()) if (own instanceof CSSTransition && OWN_MOVES.test(own.transitionProperty)) own.finish();
      const r = piece.getBoundingClientRect();
      if (!r.width) continue;
      // A piece on its way is seen beside its place, unless it has just been drawn anew.
      const ride = rides.current.get(id);
      const left = ride && ride.by.playState !== 'finished' ? 1 - (ride.by.effect?.getComputedTiming().progress ?? 1) : 0;
      const off = left ? turn(scale(piece), { x: ride!.way.x * left, y: ride!.way.y * left }) : { x: 0, y: 0 };
      const anew = left > 0 && ride!.piece !== piece;
      const now = middle(r);
      const place = anew ? now : { x: now.x - off.x, y: now.y - off.y };
      at.set(id, { part: { x: (place.x - box.x) / box.width, y: (place.y - box.y) / box.height }, seen: place });
      if (!before || calm) continue;
      const old = before.get(id);
      if (old) {
        const inside = { x: box.x + old.part.x * box.width - place.x, y: box.y + old.part.y * box.height - place.y };
        const seenAt = { x: old.seen.x - place.x, y: old.seen.y - place.y };
        const by = reshaped && long(seenAt) < long(inside) ? seenAt : inside;
        const from = { x: by.x + off.x, y: by.y + off.y };
        if (anew || long(by) > Math.max(5, Math.min(r.width, r.height) * 0.25)) send(id, piece, from, glideMs(anew ? long(from) : long(by)), 0);
        continue;
      }
      const delay = NEXT_MS * Math.min(late++, 12);
      const spot = piece.dataset.glideFrom ? document.querySelector(`[data-glide-spot="${CSS.escape(piece.dataset.glideFrom)}"]`)?.getBoundingClientRect() : null;
      if (spot?.width) {
        const from = middle(spot);
        const by = { x: from.x - place.x, y: from.y - place.y };
        send(id, piece, by, glideMs(long(by)), delay);
      } else send(id, piece, { x: 0, y: -Math.max(18, r.height * 0.8) }, SET_DOWN_MS, delay);
      piece.animate([{ opacity: 0, offset: 0 }], { duration: 260, delay, fill: 'backwards' });
    }
    known.current = { board, box, at };
  });
}
