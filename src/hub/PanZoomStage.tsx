import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from 'react';

export interface PanZoomRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PanZoomHandle {
  /** Multiply the zoom, keeping the middle of the view still. */
  zoomBy: (factor: number) => void;
  /** Back to the opening view. */
  reset: () => void;
  /** Glide to a rectangle of the content. */
  focus: (rect: PanZoomRect) => void;
}

export interface PanZoomStageProps {
  /** Natural size of the content, in px at scale 1. Every rect below is in this space. */
  contentWidth: number;
  contentHeight: number;
  /** The part of the content that matters; the widest zoom shows all of it. */
  bounds?: PanZoomRect;
  /** Glides here whenever the rectangle's values change. `null` leaves the player's view alone. */
  focusRect?: PanZoomRect | null;
  maxScale?: number;
  className?: string;
  children: React.ReactNode;
}

interface View {
  x: number;
  y: number;
  scale: number;
}

/** A finger may wobble this far (px) and still count as a tap. */
const TAP_SLOP = 9;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * One-finger drag, two-finger pinch over any board (HTML or SVG). Taps pass straight through to the
 * board's own click handlers; a drag or pinch never fires one. The view lives in a ref and is written
 * to the DOM directly, so moving the map does not re-render the board.
 */
export const PanZoomStage = forwardRef<PanZoomHandle, PanZoomStageProps>(function PanZoomStage(
  { contentWidth, contentHeight, bounds, focusRect, maxScale = 2.2, className, children },
  ref
) {
  const stageRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<View | null>(null);
  const sizeRef = useRef({ w: 0, h: 0 });
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const startRef = useRef({ x: 0, y: 0 });
  const movedRef = useRef(false);

  const bx = bounds?.x ?? 0;
  const by = bounds?.y ?? 0;
  const bw = bounds?.width ?? contentWidth;
  const bh = bounds?.height ?? contentHeight;

  const apply = useCallback(
    (next: View, glide: boolean) => {
      const el = contentRef.current;
      const { w, h } = sizeRef.current;
      if (!el || !w || !h) return;
      const scale = clamp(next.scale, Math.min(w / bw, h / bh, maxScale), maxScale);
      // Keep the board covering the view; on an axis where it is smaller than the view, centre it.
      const fitAxis = (pos: number, view: number, content: number) =>
        content <= view ? (view - content) / 2 : clamp(pos, view - content, 0);
      const view = {
        scale,
        x: fitAxis(next.x, w, contentWidth * scale),
        y: fitAxis(next.y, h, contentHeight * scale),
      };
      viewRef.current = view;
      el.classList.toggle('is-gliding', glide);
      el.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
    },
    [bw, bh, contentWidth, contentHeight, maxScale]
  );

  const centreOn = useCallback(
    (cx: number, cy: number, scale: number, glide: boolean) => {
      const { w, h } = sizeRef.current;
      apply({ scale, x: w / 2 - cx * scale, y: h / 2 - cy * scale }, glide);
    },
    [apply]
  );

  const showAt = useCallback(
    (rect: PanZoomRect, glide: boolean) => {
      const { w, h } = sizeRef.current;
      if (!w || !h) return;
      // Widely spread targets stay at the opening zoom: further out they are too small to tap.
      const scale = clamp(Math.min(w / rect.width, h / rect.height), Math.max(w / bw, h / bh), maxScale);
      centreOn(rect.x + rect.width / 2, rect.y + rect.height / 2, scale, glide);
    },
    [centreOn, maxScale, bw, bh]
  );

  /** Opening view: the important area fills the stage, centred, with the overflow a drag away. */
  const openingView = useCallback(
    (glide: boolean) => {
      const { w, h } = sizeRef.current;
      centreOn(bx + bw / 2, by + bh / 2, Math.max(w / bw, h / bh), glide);
    },
    [bx, by, bw, bh, centreOn]
  );

  /** Zoom keeping the content point under (px, py) still. */
  const zoomAround = useCallback(
    (px: number, py: number, scale: number, glide: boolean) => {
      const v = viewRef.current;
      const { w, h } = sizeRef.current;
      if (!v || !w) return;
      const s = clamp(scale, Math.min(w / bw, h / bh, maxScale), maxScale);
      apply({ scale: s, x: px - ((px - v.x) / v.scale) * s, y: py - ((py - v.y) / v.scale) * s }, glide);
    },
    [apply, bw, bh, maxScale]
  );

  useImperativeHandle(
    ref,
    () => ({
      zoomBy: (factor) => {
        const v = viewRef.current;
        if (v) zoomAround(sizeRef.current.w / 2, sizeRef.current.h / 2, v.scale * factor, true);
      },
      reset: () => openingView(true),
      focus: (rect) => showAt(rect, true),
    }),
    [zoomAround, openingView, showAt]
  );

  // First paint, rotation and browser-toolbar resizes: keep looking at the same spot.
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onResize = () => {
      const prev = sizeRef.current;
      const next = { w: el.clientWidth, h: el.clientHeight };
      const v = viewRef.current;
      sizeRef.current = next;
      const turned = prev.w > prev.h !== next.w > next.h;
      if (!v || turned) openingView(false);
      else centreOn((prev.w / 2 - v.x) / v.scale, (prev.h / 2 - v.y) / v.scale, v.scale, false);
    };
    onResize();
    const ro = new ResizeObserver(onResize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [openingView, centreOn]);

  const focusKey = focusRect
    ? [focusRect.x, focusRect.y, focusRect.width, focusRect.height].map(Math.round).join()
    : '';
  useEffect(() => {
    if (focusRect) showAt(focusRect, true);
    // The key carries the rect's values; a new object with the same values must not move the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, showAt]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const pts = pointersRef.current;
    // A lone primary touch means no other finger is down: drop any the browser never released.
    if (e.isPrimary) pts.clear();
    if (pts.size === 0) {
      movedRef.current = false;
      startRef.current = { x: e.clientX, y: e.clientY };
    }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size > 1) movedRef.current = true;
  };

  useEffect(() => {
    const pts = pointersRef.current;
    const onMove = (e: PointerEvent) => {
      const last = pts.get(e.pointerId);
      const v = viewRef.current;
      const stage = stageRef.current;
      if (!last || !v || !stage) return;
      const now = { x: e.clientX, y: e.clientY };

      if (pts.size === 1) {
        if (!movedRef.current) {
          if (Math.hypot(now.x - startRef.current.x, now.y - startRef.current.y) < TAP_SLOP) return;
          movedRef.current = true;
        }
        pts.set(e.pointerId, now);
        apply({ scale: v.scale, x: v.x + now.x - last.x, y: v.y + now.y - last.y }, false);
        return;
      }

      const [a0, b0] = [...pts.values()];
      pts.set(e.pointerId, now);
      const [a1, b1] = [...pts.values()];
      const d0 = Math.hypot(a0.x - b0.x, a0.y - b0.y) || 1;
      const d1 = Math.hypot(a1.x - b1.x, a1.y - b1.y);
      const r = stage.getBoundingClientRect();
      apply(
        { ...v, x: v.x + (a1.x + b1.x - a0.x - b0.x) / 2, y: v.y + (a1.y + b1.y - a0.y - b0.y) / 2 },
        false
      );
      zoomAround((a1.x + b1.x) / 2 - r.left, (a1.y + b1.y) / 2 - r.top, v.scale * (d1 / d0), false);
    };
    const onUp = (e: PointerEvent) => {
      pts.delete(e.pointerId);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [apply, zoomAround]);

  return (
    <div
      ref={stageRef}
      className={`hub-panzoom${className ? ` ${className}` : ''}`}
      onPointerDown={onPointerDown}
      onClickCapture={(e) => {
        if (!movedRef.current) return;
        movedRef.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <div
        ref={contentRef}
        className="hub-panzoom-content"
        style={{ width: contentWidth, height: contentHeight }}
      >
        {children}
      </div>
    </div>
  );
});
