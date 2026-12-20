import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { PaintedLand } from './islandCartography';
import type { PieceLayout } from './MapPieces';
import type { GameState } from '../engine/types';
import { landName, shortLandName } from '../tableRules';
import { collectMapChanges } from './mapChanges';
import type { MapChanges, MapTone } from './mapChanges';
import './mapFeedback.css';

interface FeedbackBatch extends MapChanges {
  sequence: number;
}

export function useMapFeedback(state: GameState) {
  const previous = useRef(state);
  const sequence = useRef(0);
  const timers = useRef(new Set<number>());
  const [batches, setBatches] = useState<FeedbackBatch[]>([]);

  useEffect(() => {
    const active = timers.current;
    return () => { for (const timer of active) window.clearTimeout(timer); };
  }, []);

  useEffect(() => {
    const prior = previous.current;
    previous.current = state;
    const changes = collectMapChanges(prior, state);
    if (!changes.lands.length && !changes.moves.length) return;

    const batch = { ...changes, sequence: ++sequence.current };
    setBatches(current => [...current, batch]);
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      setBatches(current => current.filter(entry => entry.sequence !== batch.sequence));
    }, 2400);
    timers.current.add(timer);
  }, [state]);

  return batches;
}

const anchors: Record<MapTone, [number, number]> = {
  blight: [0, 4],
  dahan: [0, 4],
  defend: [0, 23],
  presence: [0, 6],
  damage: [0, 1],
  invader: [0, 1],
  wilds: [0, 23],
  disease: [0, 23],
  beasts: [0, 23],
  strife: [0, 23],
};

function PieceEffect({ tone }: { tone: MapTone }) {
  if (tone === 'damage') {
    return <path className="si-hit-rays" d="M-8,-8 l-5,-5 M0,-11 v-7 M8,-8 l5,-5 M11,0 h7 M-11,0 h-7" />;
  }
  if (tone === 'blight') {
    return <path className="si-piece-ring" d="M0,-12 11,-4 7,10 -7,10 -11,-4 Z" />;
  }
  if (tone === 'defend') {
    return <path className="si-piece-ring" d="M0,-13 11,-9 10,1 Q8,9 0,13 Q-8,9 -10,1 L-11,-9 Z" />;
  }
  return <circle className="si-piece-ring" r={12} />;
}

export function MapFeedbackLayer({ batches, geometry, pieces }: {
  batches: FeedbackBatch[];
  geometry: Record<string, PaintedLand>;
  pieces: Record<string, PieceLayout>;
}) {
  const arrowId = useId();
  if (!batches.length) return null;

  // Only replace cues for lands touched again. Unrelated arrivals, clicks or
  // packets keep the original keys and animation clocks.
  const lands = new Map<string, { entry: MapChanges['lands'][number]; sequence: number }>();
  const moves = new Map<string, { move: MapChanges['moves'][number]; sequence: number }>();
  for (const batch of batches) {
    for (const entry of batch.lands) lands.set(entry.id, { entry, sequence: batch.sequence });
    for (const move of batch.moves) moves.set(move.from + '/' + move.to, { move, sequence: batch.sequence });
  }

  return (
    <g className="si-map-feedback" aria-hidden="true" pointerEvents="none">
      <defs>
        <marker id={arrowId} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="4" markerHeight="4" orient="auto">
          <path d="M0,0 8,4 0,8 2,4 Z" fill="#ffedbf" />
        </marker>
      </defs>
      {Array.from(moves.values(), ({ move, sequence }) => {
        const a = geometry[move.from]?.center;
        const b = geometry[move.to]?.center;
        if (!a || !b) return null;
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const length = Math.hypot(dx, dy);
        if (!length) return null;
        const inset = Math.min(23, length / 4);
        const gapX = dx * inset / length, gapY = dy * inset / length;
        const x = dx - 2 * gapX, y = dy - 2 * gapY;
        const line = 'M0,0 L' + x + ',' + y;
        return (
          <g key={sequence + '/' + move.from + '/' + move.to} className="si-map-route"
            transform={'translate(' + (a[0] + gapX) + ',' + (a[1] + gapY) + ')'}
            style={{ '--travel-x': x + 'px', '--travel-y': y + 'px' } as CSSProperties}>
            <path d={line} className="si-route-shadow" />
            <path d={line} className="si-route-line" pathLength="1" markerEnd={'url(#' + arrowId + ')'} />
            <circle r="4.5" className="si-route-piece" fill={move.pieces.includes('Dahan') ? '#e5b271' : '#f1f5f9'} />
          </g>
        );
      })}
      {Array.from(lands.values(), ({ entry, sequence }) => {
        const geom = geometry[entry.id];
        if (!geom) return null;
        const [cx, cy] = geom.center;
        const [first, second] = entry.changes;
        const remaining = entry.changes.length - 2;
        const secondLine = second ? second.label + (remaining > 0 ? '  +' + remaining : '') : '';
        const width = Math.max(first.label.length, secondLine.length) * 5.1 + 14;
        const marks = Array.from(new Set(entry.changes.map(change => change.tone))).slice(0, 2);
        return (
          <g key={sequence + '/' + entry.id} className={'si-land-cue si-tone-' + first.tone} data-land-cue={entry.id}>
            <path className="si-land-wash" d={geom.path} />
            {marks.map(tone => {
              const [x, y] = pieces[entry.id]?.anchors[tone] ?? anchors[tone];
              return <g key={tone} className={'si-tone-' + tone} transform={'translate(' + (cx + x) + ',' + (cy + y) + ')'}>
                <PieceEffect tone={tone} />
              </g>;
            })}
            <g transform={'translate(' + cx + ',' + (cy - 25) + ')'}>
              <g className="si-change-label">
                <rect x={-width / 2} y={-10} width={width} height={second ? 27 : 17} rx={5} />
                <text textAnchor="middle" y="1">{first.label}</text>
                {second && <text className="si-change-secondary" textAnchor="middle" y="12">{secondLine}</text>}
              </g>
            </g>
          </g>
        );
      })}
    </g>
  );
}

export function MapAnnouncement({ batches }: { batches: FeedbackBatch[] }) {
  const latest = batches.at(-1);
  return (
    <span className="si-map-announcement" role="status" aria-live="polite" aria-atomic="true">
      {latest && <span key={latest.sequence}>{latest.lands.map(({ id, changes }) =>
        shortLandName(id) + ', ' + changes.map(c => c.detail ? c.label + ' (' + c.detail + ')' : c.label).join(', ') + '. '
      )}{latest.moves.map(move => move.pieces.join(' and ') + ' moved from ' + landName(move.from) + ' to ' + landName(move.to) + '. ')}</span>}
    </span>
  );
}

