import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Anchor, Crosshair, Maximize2, X } from 'lucide-react';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import { FTK_ASSETS } from './assets';
import { getMapNode, getMapNodes, MAP_ACTION_INFO } from './data';
import type { FeedTheKrakenState, MapNode, NavColor } from './types';

interface VoyageBoardProps {
  state: FeedTheKrakenState;
  zoom?: number;
  isTvMode?: boolean;
  onInspectNode?: (node: MapNode) => void;
}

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

function actionIconFor(action: MapNode['action']): string | null {
  switch (action) {
    case 'cabin_search':
      return FTK_ASSETS.pieces.cabinSearch;
    case 'flogging':
      return FTK_ASSETS.pieces.flogging;
    case 'feed_the_kraken':
      return FTK_ASSETS.pieces.kraken;
    case 'off_with_tongue':
      return FTK_ASSETS.pieces.offDuty;
    default:
      return null;
  }
}

export const VoyageBoard: React.FC<VoyageBoardProps> = ({
  state,
  zoom = 1,
  isTvMode = false,
  onInspectNode,
}) => {
  const nodes = getMapNodes(state.journey);
  const currentNode = getMapNode(state.journey, state.shipNodeId);

  // Phones show the whole chart as one tap target; tapping it opens a full-screen chart that pans by drag
  // and is large enough to read the labels and tap a single space.
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const [enlarged, setEnlarged] = useState(false);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const focusRef = useRef<{ x: number; y: number } | null>(null);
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
    const focus = focusRef.current ?? { x: shipX, y: shipY };
    focusRef.current = null;
    centerChartOn(focus.x, focus.y);
    // Only when the enlarged chart opens: later ship moves must not yank a chart the player is panning.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showEnlarged]);

  useEffect(() => {
    if (!showEnlarged) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // An inspector or cutscene opened on top of the chart closes first.
      if (document.querySelector('.ftk-modal-backdrop, .ftk-drawer-backdrop, .bgh-cs-backdrop, .bgh-cs-peek-bar')) return;
      e.preventDefault();
      e.stopPropagation();
      setEnlarged(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [showEnlarged]);

  const nextTargets = new Set<string>(
    [currentNode.edges.red, currentNode.edges.yellow, currentNode.edges.blue].filter(
      (id): id is string => Boolean(id)
    )
  );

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
    (['red', 'yellow', 'blue'] as NavColor[]).forEach((color) => {
      const targetId = node.edges[color];
      if (!targetId) return;
      const target = getMapNode(state.journey, targetId);
      edges.push({
        key: `${node.id}->${targetId}:${color}`,
        x1: toX(node.x),
        y1: toY(node.y),
        x2: toX(target.x),
        y2: toY(target.y),
        color,
        active: node.id === currentNode.id,
      });
    });
  }

  // Wake polyline for shipHistory
  const wakePoints = state.shipHistory
    .map((id) => {
      const n = getMapNode(state.journey, id);
      return `${toX(n.x)},${toY(n.y)}`;
    })
    .join(' ');

  const legend = (
    <div className="ftk-board-legend">
      <span className="ftk-legend-chip">
        <i className="ftk-legend-dot" style={{ background: '#f87171' }} /> Red → West (Pirates)
      </span>
      <span className="ftk-legend-chip">
        <i className="ftk-legend-dot" style={{ background: '#facc15' }} /> Yellow → North (Cult)
      </span>
      <span className="ftk-legend-chip">
        <i className="ftk-legend-dot" style={{ background: '#38bdf8' }} /> Blue → East (Sailors)
      </span>
    </div>
  );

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
            <span>VOYAGE CHART</span>
            <strong>
              <em>The Instabil</em> at {currentNode.name}
            </strong>
          </div>
          <button
            type="button"
            className="ftk-btn is-sm"
            onClick={() => centerChartOn(shipX, shipY)}
            aria-label="Centre the chart on the ship"
          >
            <Crosshair size={15} /> Ship
          </button>
          <button
            type="button"
            className="ftk-btn is-sm"
            onClick={() => setEnlarged(false)}
            aria-label="Close enlarged chart"
          >
            <X size={15} /> Close
          </button>
        </div>
      )}

      <div className="ftk-board-viewport" ref={scrollerRef}>
        <div className="ftk-board-canvas" style={{ transform: `scale(${zoom})` }}>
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

            {/* Sea routes */}
            {edges.map((e) => (
              <line
                key={e.key}
                x1={e.x1}
                y1={e.y1}
                x2={e.x2}
                y2={e.y2}
                stroke={COLOR_STROKE[e.color]}
                strokeWidth={e.active ? 4.2 : 1.7}
                strokeOpacity={e.active ? 0.94 : 0.34}
                strokeDasharray={e.active ? 'none' : '5 5'}
                strokeLinecap="round"
                filter={e.active ? 'url(#ftkGlow)' : undefined}
              />
            ))}

            {/* Ship history wake trail */}
            {state.shipHistory.length > 1 && (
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

            {/* Nodes */}
            {nodes.map((node) => {
              const cx = toX(node.x);
              const cy = toY(node.y);
              const isCurrent = node.id === currentNode.id;
              const isNext = nextTargets.has(node.id);
              const consumed = state.consumedActionNodes.includes(node.id);
              const icon = actionIconFor(node.action);
              const isHarbor = Boolean(node.harborWinner);

              const ringColor = node.harborWinner
                ? node.harborWinner === 'pirate'
                  ? '#f87171'
                  : node.harborWinner === 'sailor'
                  ? '#38bdf8'
                  : '#facc15'
                : isCurrent
                ? '#fde68a'
                : isNext
                ? '#f4d38c'
                : 'rgba(244, 211, 140, 0.55)';

              const r = isHarbor ? 25 : node.action !== 'none' ? 18 : 13;

              return (
                <g
                  key={node.id}
                  className="ftk-node-btn"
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
                  {isNext && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r + 6}
                      fill="none"
                      stroke={ringColor}
                      strokeWidth={2.4}
                      strokeDasharray="4 4"
                      opacity={0.9}
                    />
                  )}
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
                      <rect
                        x={cx - 64}
                        y={cy + 29}
                        width={128}
                        height={20}
                        rx={6}
                        fill="rgba(8, 13, 21, 0.9)"
                        stroke={ringColor}
                        strokeWidth={1.2}
                      />
                      <text
                        x={cx}
                        y={cy + 43}
                        textAnchor="middle"
                        fill={ringColor}
                        fontSize="11.5"
                        fontWeight="800"
                        letterSpacing="0.04em"
                      >
                        {node.name.toUpperCase()}
                      </text>
                    </g>
                  )}

                  {/* Short label on action spaces */}
                  {!isHarbor && node.action !== 'none' && !consumed && (
                    <text
                      x={cx}
                      y={cy + 29}
                      textAnchor="middle"
                      fill="#f5ecd8"
                      fontSize="9.5"
                      fontWeight="700"
                      stroke="#080d14"
                      strokeWidth="2.8"
                      paintOrder="stroke"
                      style={{ pointerEvents: 'none' }}
                    >
                      {MAP_ACTION_INFO[node.action].short}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {/* 3D Sculpted Wooden Ship Miniature ("The Instabil") */}
          <div
            className="ftk-ship-piece"
            style={{
              left: `${currentNode.x}%`,
              top: `${currentNode.y}%`,
            }}
            aria-label={`The Instabil at ${currentNode.name}`}
          >
            <img src={FTK_ASSETS.pieces.ship} alt="The Instabil ship miniature" draggable={false} />
          </div>

          {/* Subtle Corner Course Legend (phones show it under the chart so it never covers a space) */}
          {!isPhone && legend}
        </div>

        {/* Phone overview: the whole chart is one target that opens the enlarged, pannable chart */}
        {isPhone && !enlarged && (
          <button
            type="button"
            className="ftk-board-enlarge"
            aria-label="Enlarge the voyage chart"
            onClick={(ev) => {
              const rect = ev.currentTarget.getBoundingClientRect();
              focusRef.current =
                ev.detail > 0 && rect.width > 0 && rect.height > 0
                  ? {
                      x: ((ev.clientX - rect.left) / rect.width) * 100,
                      y: ((ev.clientY - rect.top) / rect.height) * 100,
                    }
                  : null;
              setEnlarged(true);
            }}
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

      {isPhone && legend}
      {showEnlarged && (
        <div className="ftk-chart-viewer-hint">Drag to pan the chart • tap a space to inspect it</div>
      )}
    </div>
  );
};
