import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Anchor, Crosshair, Maximize2, X } from 'lucide-react';
import { TurnCall, useBackToTurn } from '../../hub/partyCoach';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import { FTK_ASSETS, SPACE_ICON } from './assets';
import type { TourSpot } from './ChartTour';
import { getMapNode, getMapNodes, MAP_ACTION_INFO } from './data';
import type { FeedTheKrakenState, MapNode, NavColor } from './types';

/** The lane a card has just chosen. */
export interface Lane {
  from: string;
  to: string;
  color: NavColor;
  /** The ship is on its way, this long. Null while the card is still being read. */
  sailMs: number | null;
  /** It has just dropped anchor. */
  landed?: boolean;
}

interface VoyageBoardProps {
  state: FeedTheKrakenState;
  zoom?: number;
  isTvMode?: boolean;
  lane?: Lane | null;
  /** Only this is lit, and the rest of the chart is dark. */
  tour?: TourSpot;
  onInspectNode?: (node: MapNode) => void;
  /** Cards and captions on top of the chart. */
  children?: React.ReactNode;
}

const WINS_HERE = { pirate: 'Pirates win here', sailor: 'Sailors win here', cult: 'The cult wins here' } as const;

const COLOR_STROKE: Record<NavColor, string> = {
  red: '#f87171',
  yellow: '#facc15',
  blue: '#38bdf8',
};

/**
 * Invisible touch target radius for open-sea / action spaces, in chart units (1000 x 562.5).
 * The two closest spaces on either chart are 56 units apart, so 26-unit targets never overlap.
 */
const TOUCH_HIT_RADIUS = 26;

const COLORS = ['red', 'yellow', 'blue'] as const;

export const VoyageBoard: React.FC<VoyageBoardProps> = ({
  state,
  zoom = 1,
  isTvMode = false,
  lane = null,
  tour,
  onInspectNode,
  children,
}) => {
  const nodes = getMapNodes(state.journey);
  const currentNode = getMapNode(state.journey, state.shipNodeId);

  // Phones show the whole chart as one tap target; tapping it opens a full-screen chart that pans by drag
  // and is large enough to read the labels and tap a single space.
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const [enlarged, setEnlarged] = useState(false);
  useBackToTurn(() => setEnlarged(false));
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const showEnlarged = isPhone && enlarged;
  const nodesInteractive = !isPhone || enlarged;
  const shipX = currentNode.x;
  const shipY = currentNode.y;

  const centerChartOn = (xPct: number, yPct: number) => {
    const scroller = scrollerRef.current;
    const canvas = scroller?.firstElementChild;
    if (!scroller || !(canvas instanceof HTMLElement)) return;
    scroller.scrollLeft = (canvas.offsetWidth * xPct) / 100 - scroller.clientWidth / 2;
    scroller.scrollTop = (canvas.offsetHeight * yPct) / 100 - scroller.clientHeight / 2;
  };

  useLayoutEffect(() => {
    if (!showEnlarged) return;
    centerChartOn(shipX, shipY);
    // Only when the enlarged chart opens: later ship moves must not yank a chart the player is panning.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showEnlarged]);

  useEffect(() => {
    if (!showEnlarged) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // An inspector or cutscene opened on top of the chart closes first.
      if (document.querySelector('dialog[open], .bgh-cs-backdrop, .bgh-cs-peek-bar')) return;
      e.preventDefault();
      e.stopPropagation();
      setEnlarged(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [showEnlarged]);

  // Build SVG edge segments (in 1000 x 562.5 coordinate space matching 16:9)
  const toX = (pct: number) => pct * 10;
  const toY = (pct: number) => pct * 5.625;

  const edges: Array<{
    key: string;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    color: NavColor;
    active: boolean;
  }> = [];

  for (const node of nodes) {
    COLORS.forEach((color) => {
      const targetId = node.edges[color];
      if (!targetId) return;
      const target = getMapNode(state.journey, targetId);
      const active = lane ? node.id === lane.from && targetId === lane.to && color === lane.color : node.id === currentNode.id;
      // Two colors may lead to the same space. Their lanes run side by side, so both can be seen.
      const twins = COLORS.filter((c) => node.edges[c] === targetId);
      const [dx, dy] = [toX(target.x - node.x), toY(target.y - node.y)];
      const aside = ((twins.indexOf(color) - (twins.length - 1) / 2) * (active && !lane ? 8 : 4)) / Math.hypot(dx, dy);
      edges.push({
        key: `${node.id}->${targetId}:${color}`,
        x1: toX(node.x) - dy * aside,
        y1: toY(node.y) + dx * aside,
        x2: toX(target.x) - dy * aside,
        y2: toY(target.y) + dx * aside,
        color,
        active,
      });
    });
  }

  // The wake follows the ship: its newest stretch draws itself while the ship is sailing.
  const sailing = lane?.sailMs ?? null;
  const visited = state.shipHistory.map((id) => getMapNode(state.journey, id));
  const [before, here] = visited.slice(-2);
  const trail = sailing !== null ? visited.slice(0, -1) : visited;
  const wakePoints = trail.map((n) => `${toX(n.x)},${toY(n.y)}`).join(' ');
  const turned = [...visited].reverse().find((n, i, list) => list[i + 1] && list[i + 1].x !== n.x);
  const westward = turned ? visited[visited.lastIndexOf(turned) - 1].x > turned.x : false;

  return (
    <div
      className={`ftk-board-frame${isTvMode ? ' is-tv' : ''}${isPhone ? ' is-phone' : ''}${
        showEnlarged ? ' is-enlarged' : ''
      }`}
      {...(showEnlarged
        ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'Enlarged voyage chart' }
        : {})}
    >
      {showEnlarged && (
        <div className="ftk-chart-viewer-head">
          <div className="ftk-chart-viewer-title">
            <span>Sea chart</span>
            <strong>The ship is at {currentNode.name}</strong>
          </div>
          <button
            type="button"
            className="ftk-soft"
            onClick={() => centerChartOn(shipX, shipY)}
            aria-label="Center the chart on the ship"
          >
            <Crosshair size={15} /> Ship
          </button>
          <button
            type="button"
            className="ftk-soft"
            onClick={() => setEnlarged(false)}
            aria-label="Close enlarged chart"
          >
            <X size={15} /> Close
          </button>
        </div>
      )}
      {showEnlarged && <TurnCall />}

      <div className="ftk-board-viewport" ref={scrollerRef} data-zoomed={zoom > 1 || undefined}>
        <div className="ftk-board-canvas" data-tour={tour} style={{ transform: `scale(${zoom})` }}>
          <img
            src={FTK_ASSETS.boardHd}
            alt="Feed the Kraken painted antique nautical chart"
            className="ftk-board-bg"
            draggable={false}
          />

          <svg
            className="ftk-board-svg"
            viewBox="0 0 1000 562.5"
            preserveAspectRatio="xMidYMid meet"
            aria-label="Voyage chart routes and spaces"
          >
            <defs>
              <filter id="ftkGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="3.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <filter id="ftkDrop" x="-30%" y="-30%" width="160%" height="160%">
                <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#000" floodOpacity="0.72" />
              </filter>
            </defs>

            {/* A dark edge under the lanes from here: yellow would vanish on parchment. */}
            {edges.filter((e) => e.active).map((e) => (
              <line key={e.key} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke="#0b1826" strokeWidth={lane ? 11 : 8} strokeOpacity={0.72} strokeLinecap="round" />
            ))}

            {/* Sea routes */}
            {edges.map((e) => (
              <line
                key={e.key}
                x1={e.x1}
                y1={e.y1}
                x2={e.x2}
                y2={e.y2}
                stroke={COLOR_STROKE[e.color]}
                className={e.active && lane ? 'ftk-lane-now' : undefined}
                data-color={e.color} data-active={e.active || undefined}
                strokeWidth={e.active ? (lane ? 7 : 4.2) : 1.7}
                strokeOpacity={e.active ? 1 : 0.34}
                strokeDasharray={e.active ? 'none' : '5 5'}
                strokeLinecap="round"
                filter={e.active && lane ? 'url(#ftkGlow)' : undefined}
              />
            ))}

            {/* Ship history wake trail */}
            {trail.length > 1 && (
              <polyline
                points={wakePoints}
                fill="none"
                stroke="#fde68a"
                strokeWidth={3.4}
                strokeOpacity={0.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="8 6"
              />
            )}
            {sailing !== null && before && here && (
              <line
                key={visited.length}
                className="ftk-wake-new"
                style={{ animationDuration: `${sailing}ms` }}
                pathLength={1}
                x1={toX(before.x)} y1={toY(before.y)} x2={toX(here.x)} y2={toY(here.y)}
                stroke="#fff6d5" strokeWidth={4} strokeLinecap="round" strokeDasharray={1}
              />
            )}

            {lane?.landed && here && <circle className="ftk-land" cx={toX(here.x)} cy={toY(here.y)} r={34} fill="none" stroke="#fde68a" strokeWidth={5} />}

            {/* Nodes */}
            {nodes.map((node) => {
              const cx = toX(node.x);
              const cy = toY(node.y);
              const isCurrent = node.id === currentNode.id;
              /** The colors that lead here from the ship. */
              const reach = lane ? [] : COLORS.filter((c) => currentNode.edges[c] === node.id);
              const consumed = state.consumedActionNodes.includes(node.id);
              const icon = node.action !== 'none' && SPACE_ICON[node.action];
              const isHarbor = Boolean(node.harborWinner);

              const ringColor = node.harborWinner
                ? node.harborWinner === 'pirate'
                  ? '#f87171'
                  : node.harborWinner === 'sailor'
                  ? '#38bdf8'
                  : '#facc15'
                : isCurrent
                ? '#fde68a'
                : 'rgba(244, 211, 140, 0.55)';

              const r = isHarbor ? 25 : node.action !== 'none' ? 18 : 13;
              // The harbor signs keep clear of the spaces next to them.
              const signX = cx + (node.harborWinner === 'pirate' ? -27 : node.harborWinner === 'sailor' ? 27 : 0);
              const signY = node.harborWinner === 'cult' ? cy - 67 : cy + 28;
              // The name goes above its space, where the ship doesn't cover it. If another space is there, it goes to the side.
              const crowded = nodes.some((n) => n !== node && Math.abs(toX(n.x) - cx) < 70 && cy - toY(n.y) > 0 && cy - toY(n.y) < 66);
              const label = MAP_ACTION_INFO[node.action].short;
              const cut = label.lastIndexOf(' ');
              const lines = crowded && cut > 0 ? [label.slice(0, cut), label.slice(cut + 1)] : [label];
              const nameX = crowded ? cx + r + (reach.length ? 14 : 6) : cx;
              const nameY = crowded ? cy + 4 - (lines.length - 1) * 6.5 : cy - 24 - (reach.length ? 7 : 0);
              const ring = 2 * Math.PI * (r + 6);

              return (
                <g
                  key={node.id}
                  className="ftk-node-btn"
                  data-spot={node.harborWinner ?? (node.action !== 'none' && !consumed ? 'stops' : undefined)}
                  {...(nodesInteractive
                    ? {
                        role: 'button',
                        tabIndex: 0,
                        'aria-label': `${node.name}: ${
                          node.harborWinner
                            ? `${node.harborWinner} victory destination`
                            : MAP_ACTION_INFO[node.action].title
                        }`,
                        onClick: () => onInspectNode?.(node),
                        onKeyDown: (ev: React.KeyboardEvent<SVGGElement>) => {
                          if (ev.key === 'Enter' || ev.key === ' ') {
                            ev.preventDefault();
                            onInspectNode?.(node);
                          }
                        },
                      }
                    : {})}
                >
                  {/* Finger-sized invisible target around small spaces (touch only) */}
                  {(isTouch || isPhone) && !isHarbor && (
                    <circle cx={cx} cy={cy} r={TOUCH_HIT_RADIUS} fill="transparent" />
                  )}
                  {reach.length > 0 && <circle cx={cx} cy={cy} r={r + 6} fill="none" stroke="#0b1826" strokeWidth={8.5} opacity={0.72} />}
                  {reach.map((c, i) => (
                    <circle
                      key={c} cx={cx} cy={cy} r={r + 6} fill="none" stroke={COLOR_STROKE[c]} strokeWidth={5}
                      strokeDasharray={`${ring / reach.length} ${ring}`} transform={`rotate(${90 + (i * 360) / reach.length} ${cx} ${cy})`}
                    />
                  ))}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill={
                      isHarbor
                        ? 'rgba(10, 17, 26, 0.86)'
                        : consumed
                        ? 'rgba(15, 24, 34, 0.56)'
                        : 'rgba(10, 20, 31, 0.82)'
                    }
                    stroke={ringColor}
                    strokeWidth={isCurrent || isHarbor ? 3 : 1.8}
                    filter="url(#ftkDrop)"
                  />

                  {/* Map action cutout sprite */}
                  {icon && !isHarbor && (
                    <image
                      href={icon}
                      x={cx - 13}
                      y={cy - 13}
                      width={26}
                      height={26}
                      opacity={consumed ? 0.28 : 0.96}
                      style={{ pointerEvents: 'none' }}
                    />
                  )}

                  {/* Harbor icon */}
                  {isHarbor && (
                    <image
                      href={
                        node.harborWinner === 'cult'
                          ? FTK_ASSETS.pieces.kraken
                          : node.harborWinner === 'pirate'
                          ? FTK_ASSETS.pieces.gun
                          : FTK_ASSETS.pieces.navigator
                      }
                      x={cx - 16}
                      y={cy - 16}
                      width={32}
                      height={32}
                      style={{ pointerEvents: 'none' }}
                    />
                  )}

                  {/* Consumed checkmark */}
                  {consumed && node.action !== 'none' && (
                    <text
                      x={cx}
                      y={cy + 4}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="12"
                      fontWeight="800"
                      style={{ pointerEvents: 'none' }}
                    >
                      ✓
                    </text>
                  )}

                  {/* Harbor Banner Label */}
                  {isHarbor && (
                    <g style={{ pointerEvents: 'none' }}>
                      <rect x={signX - 83} y={signY} width={166} height={39} rx={8} fill="rgba(8, 13, 21, 0.92)" stroke={ringColor} strokeWidth={1.6} />
                      <text x={signX} y={signY + 17} textAnchor="middle" fill={ringColor} fontSize="15.5" fontWeight="800">{node.name}</text>
                      <text x={signX} y={signY + 32.5} textAnchor="middle" fill="#f5ecd8" fontSize="12.5" fontWeight="700">{WINS_HERE[node.harborWinner!]}</text>
                    </g>
                  )}

                  {/* Short label on action spaces */}
                  {!isHarbor && node.action !== 'none' && !consumed && (
                    <text
                      textAnchor={crowded ? 'start' : 'middle'}
                      fill="#f5ecd8"
                      fontSize="12"
                      fontWeight="800"
                      stroke="#080d14"
                      strokeWidth="3.6"
                      paintOrder="stroke"
                      style={{ pointerEvents: 'none' }}
                    >
                      {lines.map((line, i) => <tspan key={line} x={nameX} y={nameY + i * 13}>{line}</tspan>)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {/* 3D Sculpted Wooden Ship Miniature ("The Instabil") */}
          <div
            className="ftk-ship-piece"
            data-sailing={sailing !== null || undefined}
            style={{
              left: `${currentNode.x}%`,
              top: `${currentNode.y}%`,
              '--sail': `${sailing ?? 900}ms`,
              '--face': westward ? -1 : 1,
            } as React.CSSProperties}
          >
            <img src={FTK_ASSETS.pieces.ship} alt={`The ship, at ${currentNode.name}`} draggable={false} />
          </div>
          {isTvMode && (
            <svg className="ftk-gull" viewBox="0 0 60 30" aria-hidden="true">
              <g><path d="M30 18C24 6 12 3 2 10c10-1 18 3 24 11Z" fill="#fbfaf5" /><path d="M30 18C36 6 48 3 58 10c-10-1-18 3-24 11Z" fill="#e6e8ea" /></g>
              <ellipse cx="30" cy="20" rx="7" ry="3.600" fill="#fff" /><path d="M36 19l5 1.500-5 1.500Z" fill="#f0a43a" />
            </svg>
          )}
        </div>

        {/* Phone overview: the whole chart is one target that opens the enlarged, pannable chart */}
        {isPhone && !enlarged && (
          <button
            type="button"
            className="ftk-board-enlarge"
            aria-label="Enlarge the voyage chart"
            onClick={() => setEnlarged(true)}
          >
            <span className="ftk-board-enlarge-chip">
              <Maximize2 size={12} /> Tap to enlarge
            </span>
            <span className="ftk-board-where-chip">
              <Anchor size={12} /> {currentNode.name}
            </span>
          </button>
        )}
      </div>

      {children}
      {showEnlarged && (
        <div className="ftk-chart-viewer-hint">Drag to look around. Tap a space to see what happens there.</div>
      )}
    </div>
  );
};
