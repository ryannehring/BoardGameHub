import { useLayoutEffect, type RefObject } from 'react';

interface Point {
  x: number;
  y: number;
}

/** Middle line of each printed Whirl tube, traced from the Whirly World board (% of its size). */
const TUBES: Record<string, ReadonlyArray<readonly [number, number]>> = {
  '4-6': [[42.8, 17], [43.1, 25], [45, 33.5], [48.9, 38.8], [52.6, 37.9], [55.3, 30], [57.2, 17]],
  '8-12': [[69.6, 17], [73.7, 10.3], [81.3, 6], [89.5, 10], [94.8, 17]],
  '11-15': [
    [88.3, 17.5], [86.3, 29], [85.8, 41], [86.6, 52.5], [89.3, 59.5], [91.7, 55.5], [91.8, 48],
    [89.8, 45.5], [88, 54], [88.9, 66], [91.3, 76], [94.4, 81.8],
  ],
  '17-22': [[81.8, 78], [78.4, 84.5], [73.7, 90.5], [66.3, 93.3], [58.4, 90.5], [53.7, 84.5], [49.8, 79.5]],
  '20-23': [[63.4, 80], [60.5, 71.6], [56.8, 66.4], [53.7, 65.5], [50, 67.2], [46.3, 74], [43.3, 83]],
  '24-28': [[37.6, 80], [33.7, 72.4], [28.4, 66.4], [22.6, 64.7], [17.4, 68], [13.7, 76], [11.9, 83]],
};

/** Smooth path a racer rides through a tube, both ways. */
export function tubePath(from: number, to: number, start: Point, end: Point): Point[] {
  const traced = TUBES[`${Math.min(from, to)}-${Math.max(from, to)}`] ?? [];
  const middle = traced.slice(1, -1).map(([x, y]) => ({ x, y }));
  const knots = [start, ...(from > to ? middle.reverse() : middle), end];
  const path: Point[] = [start];
  for (let i = 0; i < knots.length - 1; i++) {
    const [a, b, c, d] = [knots[Math.max(0, i - 1)], knots[i], knots[i + 1], knots[Math.min(knots.length - 1, i + 2)]];
    for (let k = 1; k <= 5; k++) {
      const t = k / 5;
      const curve = (p: number, q: number, r: number, s: number) =>
        0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t);
      path.push({ x: curve(a.x, b.x, c.x, d.x), y: curve(a.y, b.y, c.y, d.y) });
    }
  }
  return path;
}

/** Runs an element along a tube at an even speed. `place` turns a board point into its style there. */
export function useTubeRide(
  ref: RefObject<HTMLElement | null>,
  path: Point[] | null,
  ms: number,
  place: (point: Point) => Keyframe
): void {
  const key = path ? JSON.stringify([path[0], path[path.length - 1]]) : null;
  useLayoutEffect(() => {
    if (!path || !ref.current?.animate) return;
    // The board is about 3.3 times as wide as it is tall.
    const lengths = path.map((p, i) => (i === 0 ? 0 : Math.hypot((p.x - path[i - 1].x) * 3.26, p.y - path[i - 1].y)));
    const total = lengths.reduce((sum, n) => sum + n, 0) || 1;
    let run = 0;
    const frames = path.map((p, i) => ({ ...place(p), offset: Math.min(1, (run += lengths[i]) / total) }));
    const ride = ref.current.animate(frames, { duration: ms, easing: 'ease-in-out' });
    return () => ride.cancel();
    // One ride per tube trip: re-renders on the way must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ms]);
}
