import React from 'react';
import { PanZoomStage, type PanZoomHandle, type PanZoomRect } from '../../hub/PanZoomStage';
import { DIU_ASSETS, DIU_CARD_ASSETS, DIU_TOKEN_ASSETS } from './assets';
import {
  BOARD_SPACES,
  BOARD_SPACE_ORDER,
  CONFLICTS,
  FACTION_META,
  OBSERVATION_POSTS,
  OBSERVATION_POST_ORDER,
  SPACE_ICON_META,
} from './data';
import { getPlayer, getPlayerConflictStrength, getSpaceEligibility, getSwordmasterCost } from './engine';
import type { BoardSpaceId, DuneUprisingState, FactionId, ObservationPostId } from './types';

/*
 * Phone version of the Arrakis board: same painted map and space positions as DuneBoard, redrawn with
 * big labels and reward icons so it reads at the zoom a phone can show, and wrapped for pinch / drag.
 */

const BOARD_W = 1600;
const BOARD_H = 900;
/** Empty margin around the map, so edge spaces can be dragged clear of the floating map buttons. */
const MARGIN = { left: 24, top: 104, right: 104, bottom: 24 };

const BOARD_BOUNDS: PanZoomRect = { x: MARGIN.left, y: MARGIN.top, width: BOARD_W, height: BOARD_H };

/** Smallest zoom we ever glide to: labels stay above 11px and spaces above 38px tall. */
const MIN_GLIDE_SCALE = 0.5;
const MAX_GLIDE_SCALE = 0.72;
/** Screen px taken by the floating chip (top) and zoom buttons (right). */
const OVERLAY_TOP = 50;
const OVERLAY_RIGHT = 48;

export function spaceRect(spaceId: BoardSpaceId): PanZoomRect {
  const sp = BOARD_SPACES[spaceId];
  return { x: sp.x, y: sp.y, width: sp.w, height: sp.h };
}

export function postRect(postId: ObservationPostId): PanZoomRect {
  const post = OBSERVATION_POSTS[postId];
  return { x: post.x - 34, y: post.y - 34, width: 68, height: 68 };
}

/**
 * The view that shows the most targets at a readable zoom. When they are spread too far apart for that,
 * it settles on the biggest group; the rest are one tap away in the list under the map.
 */
export function bestViewFor(rects: PanZoomRect[], viewW: number, viewH: number): PanZoomRect | null {
  if (rects.length === 0 || viewW < 1 || viewH < 1) return null;
  const pad = 14;
  const freeW = Math.max(120, viewW - OVERLAY_RIGHT);
  const freeH = Math.max(120, viewH - OVERLAY_TOP);
  const winW = freeW / MIN_GLIDE_SCALE;
  const winH = freeH / MIN_GLIDE_SCALE;

  let group: PanZoomRect[] = [];
  for (const ax of rects) {
    for (const ay of rects) {
      const x0 = ax.x - pad;
      const y0 = ay.y - pad;
      const inside = rects.filter(
        (r) =>
          r.x >= x0 && r.y >= y0 && r.x + r.width + pad <= x0 + winW && r.y + r.height + pad <= y0 + winH
      );
      if (inside.length > group.length) group = inside;
    }
  }
  if (group.length === 0) group = [rects[0]!];

  const left = Math.min(...group.map((r) => r.x)) - pad;
  const top = Math.min(...group.map((r) => r.y)) - pad;
  const right = Math.max(...group.map((r) => r.x + r.width)) + pad;
  const bottom = Math.max(...group.map((r) => r.y + r.height)) + pad;
  const scale = Math.min(
    MAX_GLIDE_SCALE,
    Math.max(MIN_GLIDE_SCALE, Math.min(freeW / (right - left), freeH / (bottom - top)))
  );
  const cx = (left + right) / 2 + OVERLAY_RIGHT / 2 / scale + MARGIN.left;
  const cy = (top + bottom) / 2 - OVERLAY_TOP / 2 / scale + MARGIN.top;
  return { x: cx - viewW / 2 / scale, y: cy - viewH / 2 / scale, width: viewW / scale, height: viewH / scale };
}

// ── Reward icons ────────────────────────────────────────────────────────────

type GlyphKind =
  | 'spice'
  | 'solari'
  | 'water'
  | 'troop'
  | 'spy'
  | 'agent'
  | 'worm'
  | 'hooks'
  | 'card'
  | 'intrigue'
  | 'contract'
  | 'persuasion'
  | 'influence'
  | 'trash'
  | 'or'
  | 'arrow'
  | 'text';

interface Glyph {
  k: GlyphKind;
  n?: number | string;
}

const REWARDS: Record<BoardSpaceId, Glyph[]> = {
  sardaukar: [{ k: 'influence' }, { k: 'troop', n: 4 }, { k: 'intrigue', n: 1 }],
  'dutiful-service': [{ k: 'influence' }, { k: 'contract' }, { k: 'or' }, { k: 'solari', n: 2 }],
  heighliner: [{ k: 'influence' }, { k: 'troop', n: 5 }],
  'deliver-supplies': [{ k: 'influence' }, { k: 'water', n: 1 }],
  espionage: [{ k: 'influence' }, { k: 'card', n: 1 }, { k: 'spy' }],
  secrets: [{ k: 'influence' }, { k: 'intrigue', n: '1+' }],
  'desert-tactics': [{ k: 'influence' }, { k: 'troop', n: 1 }, { k: 'trash' }],
  fremkit: [{ k: 'influence' }, { k: 'card', n: 1 }],
  'high-council': [{ k: 'persuasion', n: '+2' }, { k: 'text', n: 'each round' }],
  swordmaster: [{ k: 'agent', n: '+1' }, { k: 'text', n: 'forever' }],
  'assembly-hall': [{ k: 'intrigue', n: 1 }, { k: 'persuasion', n: '+1' }],
  'gather-support': [{ k: 'troop', n: 2 }, { k: 'text', n: '(' }, { k: 'solari', n: 2 }, { k: 'arrow' }, { k: 'water', n: 1 }, { k: 'text', n: ')' }],
  'accept-contract': [{ k: 'solari', n: 2 }, { k: 'contract' }],
  arrakeen: [{ k: 'troop', n: 1 }, { k: 'card', n: 1 }],
  'spice-refinery': [{ k: 'solari', n: 2 }, { k: 'or' }, { k: 'spice', n: 1 }, { k: 'arrow' }, { k: 'solari', n: 4 }],
  'research-station': [{ k: 'card', n: 2 }, { k: 'troop', n: 2 }],
  'sietch-tabr': [{ k: 'hooks' }, { k: 'water', n: 1 }, { k: 'or' }, { k: 'text', n: 'Wall ✕' }],
  'imperial-basin': [{ k: 'spice', n: 1 }, { k: 'text', n: '+ pile' }],
  'hagga-basin': [{ k: 'spice', n: 2 }, { k: 'or' }, { k: 'worm', n: 1 }],
  'deep-desert': [{ k: 'spice', n: 4 }, { k: 'or' }, { k: 'worm', n: 2 }],
  'habanya-erg': [{ k: 'troop', n: 1 }, { k: 'water', n: 1 }, { k: 'card', n: 1 }],
  'windswept-dunes': [{ k: 'water', n: 1 }, { k: 'spy' }],
};

export function spaceCost(state: DuneUprisingState, spaceId: BoardSpaceId): Glyph[] {
  const { cost } = BOARD_SPACES[spaceId];
  const solari = spaceId === 'swordmaster' ? getSwordmasterCost(state) : (cost.solari ?? 0);
  const out: Glyph[] = [];
  if (solari) out.push({ k: 'solari', n: solari });
  if (cost.spice) out.push({ k: 'spice', n: cost.spice });
  if (cost.water) out.push({ k: 'water', n: cost.water });
  return out;
}

const TOKEN_SRC: Partial<Record<GlyphKind, string>> = {
  spice: DIU_TOKEN_ASSETS.spice,
  solari: DIU_TOKEN_ASSETS.solari,
  water: DIU_TOKEN_ASSETS.water,
  troop: DIU_TOKEN_ASSETS.troop,
  spy: DIU_TOKEN_ASSETS.spy,
  agent: DIU_TOKEN_ASSETS.agent,
  worm: DIU_TOKEN_ASSETS.sandworm,
  hooks: DIU_TOKEN_ASSETS.makerHooks,
};

const CHAR_W = 12.6;

function glyphWidth(g: Glyph): number {
  const label = g.n === undefined ? 0 : String(g.n).length * CHAR_W;
  if (g.k === 'or') return 13;
  if (g.k === 'arrow') return 20;
  if (g.k === 'text') return String(g.n).length * 10.6 + 3;
  if (g.k === 'influence') return 33;
  return label + 29;
}

const glyphsWidth = (gs: Glyph[]) => gs.reduce((w, g) => w + glyphWidth(g), 0);

/** One row of icons, 26 units tall, drawn from (0, 0). */
const GlyphRow: React.FC<{ glyphs: Glyph[]; faction?: FactionId }> = ({ glyphs, faction }) => {
  let x = 0;
  return (
    <g fontSize={22} fontWeight={800} fill="#fff7e2">
      {glyphs.map((g, i) => {
        const at = x;
        x += glyphWidth(g);
        const label = g.n === undefined ? '' : String(g.n);
        const ix = at + (g.k === 'text' ? 0 : label.length * CHAR_W);
        const src = TOKEN_SRC[g.k];
        return (
          <g key={i}>
            {label && (
              <text x={at} y={21} fontSize={g.k === 'text' ? 20 : 22}>
                {label}
              </text>
            )}
            {src && <image href={src} x={ix + 1} y={1} width={25} height={25} />}
            {g.k === 'card' && (
              <g>
                <rect x={ix + 8} y={2} width={15} height={21} rx={2.5} fill="#b08a4e" stroke="#2a1c0e" />
                <rect x={ix + 3} y={4} width={15} height={21} rx={2.5} fill="#f5e5c0" stroke="#2a1c0e" strokeWidth={1.4} />
              </g>
            )}
            {g.k === 'intrigue' && (
              <g>
                <rect x={ix + 4} y={2} width={17} height={23} rx={2.5} fill="#7e22ce" stroke="#f3e8ff" strokeWidth={1.4} />
                <text x={ix + 12.5} y={19} textAnchor="middle" fontSize={15}>✦</text>
              </g>
            )}
            {g.k === 'contract' && (
              <g>
                <rect x={ix + 3} y={2} width={19} height={23} rx={2} fill="#e7cf9a" stroke="#2a1c0e" strokeWidth={1.4} />
                <path d={`M${ix + 7} 9h11M${ix + 7} 14h11M${ix + 7} 19h7`} stroke="#7c4a14" strokeWidth={2} />
              </g>
            )}
            {g.k === 'persuasion' && (
              <g>
                <path d={`M${ix + 13} 1l12 12.5l-12 12.5l-12-12.5z`} fill="#0369a1" stroke="#bae6fd" strokeWidth={1.5} />
              </g>
            )}
            {g.k === 'trash' && (
              <g>
                <rect x={ix + 4} y={2} width={17} height={23} rx={2.5} fill="#f5e5c0" stroke="#2a1c0e" />
                <path d={`M${ix + 6} 6l13 15M${ix + 19} 6l-13 15`} stroke="#b91c1c" strokeWidth={3.5} />
              </g>
            )}
            {g.k === 'influence' && (
              <g>
                <circle cx={ix + 14} cy={13.5} r={13} fill={faction ? FACTION_META[faction].color : '#888'} stroke="#fff7e2" strokeWidth={1.2} />
                <text x={ix + 13.5} y={20} textAnchor="middle" fontSize={18} fill="#14100d">+1</text>
              </g>
            )}
            {g.k === 'or' && <text x={at + 1} y={21}>/</text>}
            {g.k === 'arrow' && <path d={`M${at + 1} 13.5h10m-5-6l7 6l-7 6`} stroke="#fff7e2" strokeWidth={2.6} fill="none" />}
          </g>
        );
      })}
    </g>
  );
};

/** The same icons as an inline image, for the chips and the confirm panel. */
export const SpaceGlyphs: React.FC<{ glyphs: Glyph[]; faction?: FactionId; height?: number }> = ({
  glyphs,
  faction,
  height = 18,
}) => {
  const w = Math.max(1, glyphsWidth(glyphs));
  return (
    <svg
      className="diu-ph-glyphs"
      viewBox={`0 0 ${w} 27`}
      width={(w * height) / 27}
      height={height}
      aria-hidden="true"
    >
      <GlyphRow glyphs={glyphs} faction={faction} />
    </svg>
  );
};

export const spaceRewards = (spaceId: BoardSpaceId): Glyph[] => REWARDS[spaceId];

// ── Board ───────────────────────────────────────────────────────────────────

const TRACKS: Array<{ faction: FactionId; y: number }> = [
  { faction: 'emperor', y: 44 },
  { faction: 'guild', y: 252 },
  { faction: 'bene-gesserit', y: 460 },
  { faction: 'fremen', y: 666 },
];

interface DunePhoneBoardProps {
  state: DuneUprisingState;
  mapRef: React.Ref<PanZoomHandle>;
  humanActorId: string | null;
  selectedCardUid: string | null;
  /** Spaces to light up: legal for the picked card, or reachable by any card. */
  legalSpaces: BoardSpaceId[];
  selectedSpaceId: BoardSpaceId | null;
  spyTargets: ObservationPostId[] | null;
  selectedPostId: ObservationPostId | null;
  onTapSpace: (spaceId: BoardSpaceId) => void;
  onTapPost: (postId: ObservationPostId) => void;
  onTapConflict: () => void;
  onTapTrack: () => void;
}

export const DunePhoneBoard: React.FC<DunePhoneBoardProps> = ({
  state,
  mapRef,
  humanActorId,
  selectedCardUid,
  legalSpaces,
  selectedSpaceId,
  spyTargets,
  selectedPostId,
  onTapSpace,
  onTapPost,
  onTapConflict,
  onTapTrack,
}) => {
  const conflict = state.activeConflictId ? CONFLICTS[state.activeConflictId] : null;
  const ranked = [...state.players]
    .map((p) => ({ p, str: getPlayerConflictStrength(p) }))
    .sort((a, b) => b.str - a.str);
  const narrowing = (Boolean(selectedCardUid) && legalSpaces.length > 0) || Boolean(spyTargets);

  return (
    <PanZoomStage
      ref={mapRef}
      className="diu-ph-map"
      contentWidth={BOARD_W + MARGIN.left + MARGIN.right}
      contentHeight={BOARD_H + MARGIN.top + MARGIN.bottom}
      bounds={BOARD_BOUNDS}
      maxScale={1.7}
    >
      <div className="diu-ph-board" style={{ left: MARGIN.left, top: MARGIN.top, width: BOARD_W, height: BOARD_H }}>
        <img src={DIU_ASSETS.boardArrakis} alt="Arrakis Strategy Board" draggable={false} />
        <svg viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} role="region" aria-label="Arrakis Interactive Tabletop Board">
          {/* Influence: one line per house */}
          {TRACKS.map(({ faction, y }) => {
            const meta = FACTION_META[faction];
            return (
              <g key={faction} transform={`translate(42, ${y})`} onClick={onTapTrack}>
                <rect width={120} height={190} rx={10} fill="rgba(14,12,10,.84)" stroke={meta.color} strokeWidth={2.5} />
                <text x={60} y={28} textAnchor="middle" fill={meta.color} fontSize={22} fontWeight={900}>
                  {meta.short}
                </text>
                {state.players.map((p, i) => (
                  <g key={p.id} transform={`translate(0, ${40 + i * 37})`}>
                    <circle cx={26} cy={16} r={13} fill={p.color} stroke="#fef3c7" strokeWidth={2} />
                    <text x={50} y={25} fill="#f8fafc" fontSize={26} fontWeight={800}>
                      {p.influence[faction]}
                    </text>
                    {state.alliances[faction] === p.id && (
                      <text x={76} y={25} fill={meta.color} fontSize={26}>♛</text>
                    )}
                  </g>
                ))}
              </g>
            );
          })}

          {/* Spy links */}
          <g pointerEvents="none" opacity={0.75}>
            {OBSERVATION_POST_ORDER.map((postId) => {
              const post = OBSERVATION_POSTS[postId];
              const ownerId = state.observationPosts[postId];
              const lit = selectedPostId === postId;
              return post.linkedSpaces.map((spId) => {
                const sp = BOARD_SPACES[spId];
                return (
                  <line
                    key={`${postId}-${spId}`}
                    x1={post.x}
                    y1={post.y}
                    x2={sp.x + sp.w / 2}
                    y2={sp.y + sp.h / 2}
                    stroke={lit ? '#38bdf8' : ownerId ? getPlayer(state, ownerId).color : '#5b3d16'}
                    strokeWidth={lit ? 7 : ownerId ? 4 : 2.5}
                    strokeDasharray="8 6"
                  />
                );
              });
            })}
          </g>

          {/* Shield Wall */}
          <g transform="translate(1000, 300)" pointerEvents="none">
            <rect
              width={232}
              height={44}
              rx={10}
              fill={state.shieldWallIntact ? 'rgba(30,22,16,.92)' : 'rgba(127,29,29,.94)'}
              stroke={state.shieldWallIntact ? '#f5b942' : '#f87171'}
              strokeWidth={2.5}
            />
            <text x={116} y={30} textAnchor="middle" fill="#fde68a" fontSize={22} fontWeight={800}>
              {state.shieldWallIntact ? 'Shield Wall up' : 'Wall breached'}
            </text>
          </g>

          {/* Conflict */}
          {conflict && (
            <g transform="translate(1268, 44)" onClick={onTapConflict}>
              <rect width={292} height={210} rx={12} fill="rgba(16,12,10,.94)" stroke="#f97316" strokeWidth={3} />
              <clipPath id="diuPhConflictClip">
                <rect x={8} y={8} width={84} height={76} rx={7} />
              </clipPath>
              <image
                href={DIU_CARD_ASSETS[conflict.artKey]}
                x={8}
                y={8}
                width={84}
                height={76}
                preserveAspectRatio="xMidYMid slice"
                clipPath="url(#diuPhConflictClip)"
              />
              <text x={102} y={32} fill="#fb923c" fontSize={21} fontWeight={800}>
                Conflict {conflict.stage}
              </text>
              <FitText x={102} y={62} max={182} size={22} fill="#fff7ed">
                {conflict.name}
              </FitText>
              {ranked.map(({ p, str }, i) => (
                <g key={p.id} transform={`translate(${14 + (i % 2) * 138}, ${96 + Math.floor(i / 2) * 54})`}>
                  <rect width={130} height={46} rx={8} fill="rgba(255,255,255,.08)" stroke={p.color} strokeWidth={2} />
                  <circle cx={22} cy={23} r={12} fill={p.color} stroke="#fef3c7" strokeWidth={2} />
                  <text x={44} y={32} fill="#fde68a" fontSize={26} fontWeight={800}>
                    ⚔ {str}
                  </text>
                </g>
              ))}
            </g>
          )}

          {/* Spaces */}
          {BOARD_SPACE_ORDER.map((spaceId) => {
            const sp = BOARD_SPACES[spaceId];
            const icon = SPACE_ICON_META[sp.icon];
            const legal = legalSpaces.includes(spaceId);
            const picked = selectedSpaceId === spaceId;
            const infiltrate =
              legal && selectedCardUid && humanActorId
                ? getSpaceEligibility(state, humanActorId, selectedCardUid, spaceId).requiresInfiltrate
                : false;
            const occupants = state.occupiedSpaces[spaceId] ?? [];
            const maker =
              spaceId === 'imperial-basin' || spaceId === 'hagga-basin' || spaceId === 'deep-desert'
                ? state.makerSpice[spaceId]
                : 0;
            const controllerId =
              spaceId === 'arrakeen' || spaceId === 'spice-refinery' || spaceId === 'imperial-basin'
                ? state.controlMarkers[spaceId]
                : null;
            const cost = spaceCost(state, spaceId);
            const costW = cost.length ? glyphsWidth(cost) + 12 : 0;
            const rowW = costW + glyphsWidth(REWARDS[spaceId]);
            const squeeze = Math.min(1, (sp.w - 16) / rowW);

            return (
              <g
                key={spaceId}
                transform={`translate(${sp.x}, ${sp.y})`}
                className="diu-ph-space"
                data-space={spaceId}
                data-legal={legal ? 'true' : undefined}
                opacity={narrowing && !legal && !picked ? 0.5 : 1}
                onClick={() => onTapSpace(spaceId)}
              >
                <rect y={4} width={sp.w} height={sp.h} rx={10} fill="rgba(0,0,0,.5)" />
                <rect
                  width={sp.w}
                  height={sp.h}
                  rx={10}
                  fill={picked ? '#5a3508' : legal && narrowing ? '#3b260b' : 'rgba(20,16,13,.93)'}
                  stroke={picked ? '#ffffff' : legal ? (infiltrate ? '#38bdf8' : '#fbbf24') : icon.color}
                  strokeWidth={picked ? 7 : legal ? (narrowing ? 6 : 4) : 2}
                />
                <path
                  d={`M2 34V12a10 10 0 0 1 10-10h${sp.w - 24}a10 10 0 0 1 10 10v22z`}
                  fill={sp.isCombat ? 'rgba(153,27,27,.62)' : 'rgba(255,255,255,.1)'}
                />
                <circle cx={18} cy={18} r={11.5} fill={icon.color} />
                <text x={18} y={24} textAnchor="middle" fill="#0f172a" fontSize={15} fontWeight={900}>
                  {icon.symbol}
                </text>
                <FitText x={35} y={26} max={sp.w - 43} size={23} fill="#fef3c7">
                  {sp.name}
                </FitText>

                <g transform={`translate(8, ${sp.h > 80 ? 43 : 41}) scale(${squeeze})`}>
                  {cost.length > 0 && (
                    <>
                      <rect x={-3} y={-2} width={costW - 6} height={31} rx={7} fill="rgba(185,28,28,.55)" stroke="#fca5a5" strokeWidth={1.2} />
                      <GlyphRow glyphs={cost} />
                    </>
                  )}
                  <g transform={`translate(${costW}, 0)`}>
                    <GlyphRow glyphs={REWARDS[spaceId]} faction={sp.faction} />
                  </g>
                </g>

                {maker > 0 && (
                  <g transform={`translate(${sp.w - 66}, ${sp.h - 34})`}>
                    <rect width={62} height={30} rx={15} fill="#c2410c" stroke="#fdba74" strokeWidth={2} />
                    <text x={9} y={23} fill="#fff7ed" fontSize={22} fontWeight={900}>+{maker}</text>
                    <image href={DIU_TOKEN_ASSETS.spice} x={35} y={3} width={24} height={24} />
                  </g>
                )}
                {controllerId && (
                  <g transform={`translate(${sp.w - 30}, -14)`}>
                    <path d="M4 0v34" stroke="#fef3c7" strokeWidth={4} />
                    <path d="M5 1h24l-7 9l7 9h-24z" fill={getPlayer(state, controllerId).color} stroke="#fef3c7" strokeWidth={2} />
                  </g>
                )}
                {occupants.map((pid, i) => (
                  <g key={`${pid}-${i}`} transform={`translate(${sp.w - 50 - i * 36}, ${sp.h - 54})`}>
                    <ellipse cx={24} cy={51} rx={21} ry={8} fill={getPlayer(state, pid).color} stroke="#fef3c7" strokeWidth={2.5} />
                    <image href={DIU_TOKEN_ASSETS.agent} width={48} height={54} />
                  </g>
                ))}
              </g>
            );
          })}

          {/* Observation posts */}
          {OBSERVATION_POST_ORDER.map((postId) => {
            const post = OBSERVATION_POSTS[postId];
            const ownerId = state.observationPosts[postId];
            const owner = ownerId ? getPlayer(state, ownerId) : null;
            const target = Boolean(spyTargets?.includes(postId));
            const picked = selectedPostId === postId;
            return (
              <g
                key={postId}
                transform={`translate(${post.x}, ${post.y})`}
                data-post={postId}
                data-legal={target ? 'true' : undefined}
                pointerEvents={target ? 'auto' : 'none'}
                onClick={() => onTapPost(postId)}
              >
                <circle
                  r={target ? 33 : 21}
                  fill={picked ? '#0369a1' : target ? 'rgba(14,116,144,.95)' : 'rgba(20,17,15,.9)'}
                  stroke={picked ? '#ffffff' : target ? '#38bdf8' : (owner?.color ?? '#d4a359')}
                  strokeWidth={target ? 5 : 3}
                />
                {owner ? (
                  <>
                    <image href={DIU_TOKEN_ASSETS.spy} x={-19} y={-22} width={38} height={40} />
                    <circle cx={14} cy={14} r={8} fill={owner.color} stroke="#fef3c7" strokeWidth={2} />
                  </>
                ) : (
                  <text y={target ? 12 : 7} textAnchor="middle" fill={target ? '#e0f2fe' : '#fde68a'} fontSize={target ? 36 : 20} fontWeight={800}>
                    {target ? '+' : '◎'}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </PanZoomStage>
  );
};

/** Text that condenses instead of spilling out of its box. */
const FitText: React.FC<{
  x: number;
  y: number;
  max: number;
  size: number;
  fill: string;
  children: string;
}> = ({ x, y, max, size, fill, children }) => (
  <text
    x={x}
    y={y}
    fill={fill}
    fontSize={size}
    fontWeight={800}
    {...(children.length * size * 0.58 > max ? { textLength: max, lengthAdjust: 'spacingAndGlyphs' } : {})}
  >
    {children}
  </text>
);
