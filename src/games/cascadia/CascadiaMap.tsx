import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Maximize } from 'lucide-react';
import { PanZoomStage, type PanZoomHandle } from '../../hub/PanZoomStage';
import { useGlide } from '../../hub/useGlide';
import { isTypingInInput } from '../../hub/useTabletopPreferences';
import { CascadiaBoard, HEX_R, HEX_W, landBox, type Placing } from './CascadiaBoard';
import type { AxialCoord, CascadiaPlayer, PlacedTile } from './types';

/** Room for 20 tiles in any direction. It never changes, so every tile stays where it is while the land grows. */
const FIELD = { width: 48 * HEX_W, height: 72 * HEX_R };
/** The first tiles are not drawn larger than this. */
const LEAST = { width: 5 * HEX_W, height: 7.5 * HEX_R };
const LOST_PX = 40;

interface CascadiaMapProps {
  /** Names what is shown: the match, and whose land. */
  board: string;
  player: CascadiaPlayer;
  placing: Placing | null;
  markLast: boolean;
  /** Something covers the map: pieces wait with their way. */
  hold: boolean;
  onSpace: (at: AxialCoord) => void;
  onTile: (tile: PlacedTile) => void;
  /** Under the map: what is in the hand, or what the land is worth. */
  children: React.ReactNode;
}

/** A land to push and pinch. It always opens with every free space in sight. */
export const CascadiaMap: React.FC<CascadiaMapProps> = ({ board, player, placing, markLast, hold, onSpace, onTile, children }) => {
  const frame = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const land = useRef<SVGSVGElement>(null);
  const zoom = useRef<PanZoomHandle>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useLayoutEffect(() => {
    const el = frame.current!;
    const measure = () => setSize((now) => (now?.w === el.clientWidth && now.h === el.clientHeight ? now : { w: el.clientWidth, h: el.clientHeight }));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const box = useMemo(() => landBox(player.board), [player.board]);
  // The stage opens so that this fills it. In the shape of the stage, filling means fitting.
  const view = useMemo(() => {
    if (!size?.w || !size.h) return null;
    const need = { width: Math.max(box.width, LEAST.width), height: Math.max(box.height, LEAST.height) };
    const width = Math.max(need.width, (need.height * size.w) / size.h);
    const height = (width * size.h) / size.w;
    return {
      x: FIELD.width / 2 + box.x + (box.width - width) / 2,
      y: FIELD.height / 2 + box.y + (box.height - height) / 2,
      width, height,
    };
  }, [box, size]);

  useGlide(field, board, { hold });

  const viewKey = view && [view.x, view.y, view.width, view.height].map(Math.round).join();
  useLayoutEffect(() => zoom.current?.reset(), [viewKey, board, placing?.kind]);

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

  /** Pushed out of sight, the land comes back by itself. */
  const comeBack = () => requestAnimationFrame(() => {
    const [a, b] = [frame.current?.getBoundingClientRect(), land.current?.getBoundingClientRect()];
    if (a && b && (b.right < a.left + LOST_PX || b.left > a.right - LOST_PX || b.bottom < a.top + LOST_PX || b.top > a.bottom - LOST_PX)) zoom.current?.reset();
  });

  return (
    <div className="cas-map">
      <div ref={frame} className="cas-map-frame" onPointerUp={comeBack}>
        {view && (
          <PanZoomStage ref={zoom} className="cas-map-stage" contentWidth={FIELD.width} contentHeight={FIELD.height} bounds={view} maxScale={1.7}>
            <div ref={field} style={{ position: 'relative', ...FIELD }}>
              <CascadiaBoard
                ref={land} player={player} placing={placing} markLast={markLast} onSpace={onSpace} onTile={onTile}
                style={{ left: FIELD.width / 2 + box.x, top: FIELD.height / 2 + box.y, width: box.width, height: box.height }}
              />
            </div>
          </PanZoomStage>
        )}
        <button type="button" className="cas-icon-btn cas-map-all" onClick={() => zoom.current?.reset()} aria-label="Show the whole land" title="Show the whole land"><Maximize size={18} /></button>
      </div>
      {children}
    </div>
  );
};
