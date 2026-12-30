import React from 'react';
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
import {
  getLegalCardsForSpace,
  getPlayer,
  getPlayerConflictStrength,
  getSpaceEligibility,
  getSwordmasterCost,
} from './engine';
import type { BoardSpaceId, DuneUprisingState, FactionId, ObservationPostId } from './types';

interface DuneBoardProps {
  state: DuneUprisingState;
  humanActorId: string | null;
  selectedCardUid: string | null;
  selectedSpaceId: BoardSpaceId | null;
  focusedSpaceId: BoardSpaceId | null;
  activeSpyPromptPosts: ObservationPostId[] | null;
  zoom: number;
  waveClass: (waveId: string, motion?: 'deal' | 'drop' | 'slide') => string;
  onSelectSpace: (spaceId: BoardSpaceId) => void;
  onInspectSpace: (spaceId: BoardSpaceId) => void;
  onSelectObservationPost: (postId: ObservationPostId) => void;
  onInspectConflict: (conflictId: string) => void;
}

function shortHouseName(name: string, maxLen = 9): string {
  const first = name.trim().split(/\s+/)[0] ?? name;
  if (first.length <= maxLen) return first;
  return `${first.slice(0, maxLen - 1)}…`;
}

const FACTION_TRACK_ROWS: Array<{ faction: FactionId; y: number }> = [
  { faction: 'emperor', y: 44 },
  { faction: 'guild', y: 252 },
  { faction: 'bene-gesserit', y: 460 },
  { faction: 'fremen', y: 666 },
];

export const DuneBoard: React.FC<DuneBoardProps> = ({
  state,
  humanActorId,
  selectedCardUid,
  selectedSpaceId,
  focusedSpaceId,
  activeSpyPromptPosts,
  zoom,
  waveClass,
  onSelectSpace,
  onInspectSpace,
  onSelectObservationPost,
  onInspectConflict,
}) => {
  const activeConflict = state.activeConflictId ? CONFLICTS[state.activeConflictId] : null;
  const swordCost = getSwordmasterCost(state);

  // Live Conflict Rankings (Dire Wolf digital style projection!)
  const rankedConflictPlayers = [...state.players]
    .map((p) => ({ player: p, str: getPlayerConflictStrength(p) }))
    .sort((a, b) => b.str - a.str);

  const topStr = rankedConflictPlayers[0]?.str ?? 0;
  const isTiedForFirst =
    topStr > 0 && rankedConflictPlayers.filter((x) => x.str === topStr).length > 1;

  return (
    <div className="diu-board-viewport">
      <div
        className={`diu-board-canvas ${waveClass('board', 'drop')}`}
        style={{ transform: zoom === 1 ? undefined : `scale(${zoom})` }}
      >
        <img
          src={DIU_ASSETS.boardArrakis}
          alt="Arrakis Strategy Board"
          className="diu-board-bg-img"
          draggable={false}
        />

        {/* Interactive SVG Overlay aligned 1:1 with the 1600×900 painted Arrakis board */}
        <svg
          viewBox="0 0 1600 900"
          className="diu-board-svg"
          role="region"
          aria-label="Arrakis Interactive Tabletop Board"
        >
          <defs>
            <filter id="diuPieceShadow" x="-25%" y="-25%" width="150%" height="150%">
              <feDropShadow dx="0" dy="4" stdDeviation="3.5" floodColor="#000000" floodOpacity="0.65" />
            </filter>
            <filter id="diuGoldGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#fbbf24" floodOpacity="0.95" />
            </filter>
            <filter id="diuCyanGlow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="0" stdDeviation="7" floodColor="#38bdf8" floodOpacity="0.95" />
            </filter>
          </defs>

          {/* 1. LEFT MARGIN FACTION INFLUENCE TRACKS */}
          <g className={waveClass('tracks', 'slide')}>
            {FACTION_TRACK_ROWS.map(({ faction, y }) => {
              const meta = FACTION_META[faction];
              const allianceOwner = state.alliances[faction]
                ? getPlayer(state, state.alliances[faction]!)
                : null;
              return (
                <g key={faction} transform={`translate(42, ${y})`}>
                  <rect
                    x={0}
                    y={0}
                    width={120}
                    height={190}
                    rx={10}
                    fill="rgba(14, 12, 10, 0.78)"
                    stroke={meta.color}
                    strokeWidth={1.8}
                    strokeOpacity={0.85}
                  />
                  <text
                    x={60}
                    y={19}
                    textAnchor="middle"
                    fill={meta.color}
                    fontSize={12}
                    fontWeight={800}
                    letterSpacing="0.06em"
                  >
                    {meta.short} TRACK
                  </text>

                  {[6, 5, 4, 3, 2, 1].map((step, i) => {
                    const rowY = 30 + i * 24;
                    const playersHere = state.players.filter((p) => p.influence[faction] === step);
                    return (
                      <g key={step} transform={`translate(8, ${rowY})`}>
                        <rect
                          x={0}
                          y={0}
                          width={104}
                          height={20}
                          rx={5}
                          fill={
                            step === 4
                              ? 'rgba(245, 185, 66, 0.24)'
                              : step === 2
                                ? 'rgba(255, 255, 255, 0.11)'
                                : 'rgba(255, 255, 255, 0.04)'
                          }
                          stroke={step === 4 || step === 2 ? meta.color : 'rgba(255,255,255,0.14)'}
                          strokeWidth={step === 4 ? 1.4 : 0.7}
                        />
                        <text x={7} y={14} fill="#f8fafc" fontSize={11} fontWeight={700}>
                          {step}
                        </text>
                        {step === 2 && (
                          <text x={22} y={14} fill="#fde68a" fontSize={9.5} fontWeight={700}>
                            ★ +1 point
                          </text>
                        )}
                        {step === 4 && (
                          <text x={22} y={14} fill={meta.color} fontSize={9} fontWeight={800}>
                            {allianceOwner ? `♛ ${shortHouseName(allianceOwner.name, 7)}` : '♛ ALLY'}
                          </text>
                        )}

                        <g style={{ pointerEvents: 'none' }}>
                          {playersHere.map((p, pIdx) => (
                            <circle
                              key={p.id}
                              cx={94 - pIdx * 14}
                              cy={10}
                              r={6.5}
                              fill={p.color}
                              stroke="#fef3c7"
                              strokeWidth={1.6}
                            />
                          ))}
                        </g>
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </g>

          {/* 2. DASHED SPY LINKS BETWEEN OBSERVATION POSTS AND SPACES */}
          <g className={waveClass('pieces', 'deal')} opacity={0.62} style={{ pointerEvents: 'none' }}>
            {OBSERVATION_POST_ORDER.map((postId) => {
              const post = OBSERVATION_POSTS[postId];
              const ownerId = state.observationPosts[postId];
              const stroke = ownerId ? getPlayer(state, ownerId).color : 'rgba(253, 230, 138, 0.45)';
              return post.linkedSpaces.map((spId) => {
                const sp = BOARD_SPACES[spId];
                return (
                  <line
                    key={`${postId}-${spId}`}
                    x1={post.x}
                    y1={post.y}
                    x2={sp.x + sp.w / 2}
                    y2={sp.y + sp.h / 2}
                    stroke={stroke}
                    strokeWidth={ownerId ? 2.6 : 1.3}
                    strokeDasharray="5 4"
                  />
                );
              });
            })}
          </g>

          {/* 3. SHIELD WALL RIDGE MARKER */}
          <g className={waveClass('landmarks', 'drop')} transform="translate(1008, 304)">
            <rect
              x={0}
              y={0}
              width={216}
              height={46}
              rx={10}
              fill={state.shieldWallIntact ? 'rgba(30, 22, 16, 0.9)' : 'rgba(127, 29, 29, 0.9)'}
              stroke={state.shieldWallIntact ? '#f5b942' : '#f87171'}
              strokeWidth={2}
              filter="url(#diuPieceShadow)"
            />
            <text
              x={108}
              y={19}
              textAnchor="middle"
              fill={state.shieldWallIntact ? '#fde68a' : '#fecaca'}
              fontSize={12.5}
              fontWeight={800}
              letterSpacing="0.06em"
            >
              {state.shieldWallIntact ? '⛰ SHIELD WALL INTACT' : '💥 SHIELD WALL BREACHED!'}
            </text>
            <text x={108} y={36} textAnchor="middle" fill="#e2e8f0" fontSize={9.5} fontWeight={600}>
              {state.shieldWallIntact
                ? 'Blocks Sandworms at Arrakeen / Refinery / Basin'
                : 'Sandworms can storm ALL Conflicts!'}
            </text>
          </g>

          {/* 4. LIVE DIGITAL CONFLICT ARENA PANEL (with 1st/2nd/3rd strength projection!) */}
          {activeConflict && (
            <g
              className={`diu-svg-clickable ${waveClass('landmarks', 'drop')}`}
              transform="translate(1268, 44)"
              onClick={() => onInspectConflict(activeConflict.id)}
              role="button"
              tabIndex={0}
              aria-label={`Inspect Conflict: ${activeConflict.name}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onInspectConflict(activeConflict.id);
                }
              }}
            >
              <rect
                x={0}
                y={0}
                width={292}
                height={196}
                rx={12}
                fill="rgba(16, 12, 10, 0.92)"
                stroke="#f97316"
                strokeWidth={2.2}
                filter="url(#diuPieceShadow)"
              />
              <clipPath id="diuConflictClip">
                <rect x={8} y={8} width={96} height={84} rx={7} />
              </clipPath>
              <image
                href={DIU_CARD_ASSETS[activeConflict.artKey]}
                x={8}
                y={8}
                width={96}
                height={84}
                preserveAspectRatio="xMidYMid slice"
                clipPath="url(#diuConflictClip)"
              />
              <text x={114} y={24} fill="#fb923c" fontSize={10.5} fontWeight={800} letterSpacing="0.08em">
                CONFLICT STAGE {activeConflict.stage}
              </text>
              <text x={114} y={42} fill="#fff7ed" fontSize={13.5} fontWeight={800}>
                {activeConflict.name.length > 20
                  ? `${activeConflict.name.slice(0, 19)}…`
                  : activeConflict.name}
              </text>
              <text x={114} y={59} fill="#fde68a" fontSize={10} fontWeight={700}>
                🥇 {activeConflict.first.label.slice(0, 24)}
              </text>
              <text x={114} y={74} fill="#cbd5e1" fontSize={9.5}>
                🥈 {activeConflict.second.label.slice(0, 24)}
              </text>
              {activeConflict.shieldWallProtected && (
                <text
                  x={114}
                  y={90}
                  fill={state.shieldWallIntact ? '#fcd34d' : '#fca5a5'}
                  fontSize={9}
                  fontWeight={700}
                >
                  {state.shieldWallIntact ? '⛰ Shield Wall Protected' : '💥 Wall Breached — 2× Worms!'}
                </text>
              )}

              <line x1={10} y1={100} x2={282} y2={100} stroke="rgba(255,255,255,0.16)" />
              <text x={12} y={116} fill="#94a3b8" fontSize={9.5} fontWeight={800}>
                LIVE CONFLICT STANDINGS
              </text>
              {isTiedForFirst && (
                <text x={280} y={116} textAnchor="end" fill="#fbbf24" fontSize={9} fontWeight={800}>
                  ⚠ TIED (drops tier)
                </text>
              )}

              {rankedConflictPlayers.map(({ player: p, str }, idx) => {
                const col = idx % 2;
                const row = Math.floor(idx / 2);
                const px = 12 + col * 136;
                const py = 125 + row * 31;
                const tiedWithSame = rankedConflictPlayers.filter((x) => x.str === str).length > 1;
                const higherCount = rankedConflictPlayers.filter((x) => x.str > str).length;
                const effectiveRank = higherCount + 1 + (tiedWithSame ? 1 : 0);
                const maxAwardTier = state.players.length >= 3 ? 3 : 2;
                const medal =
                  str <= 0 || effectiveRank > maxAwardTier
                    ? '—'
                    : effectiveRank === 1
                      ? '🥇'
                      : effectiveRank === 2
                        ? '🥈'
                        : '🥉';
                const fillPct = topStr > 0 ? Math.min(100, (str / Math.max(topStr, 1)) * 100) : 0;
                return (
                  <g key={p.id} transform={`translate(${px}, ${py})`}>
                    <rect
                      x={0}
                      y={0}
                      width={130}
                      height={26}
                      rx={6}
                      fill="rgba(255,255,255,0.06)"
                      stroke={str > 0 ? p.color : 'rgba(255,255,255,0.12)'}
                      strokeWidth={str > 0 ? 1.6 : 0.8}
                    />
                    {fillPct > 0 && (
                      <rect
                        x={1}
                        y={21}
                        width={Math.max(4, (128 * fillPct) / 100)}
                        height={4}
                        rx={2}
                        fill={p.color}
                        fillOpacity={0.85}
                      />
                    )}
                    <text x={6} y={15} fill="#fde68a" fontSize={10}>
                      {medal}
                    </text>
                    <text x={22} y={15} fill="#f8fafc" fontSize={10} fontWeight={700}>
                      {shortHouseName(p.name, 8)}
                    </text>
                    <text x={123} y={15} textAnchor="end" fill="#fde68a" fontSize={11} fontWeight={800}>
                      ⚔ {str}
                      {p.conflictSandworms > 0 ? ` 🪱×${p.conflictSandworms}` : ''}
                    </text>
                  </g>
                );
              })}
            </g>
          )}

          {/* 5. ALL 22 INTERACTIVE BOARD SPACES (Bidirectional Card-First OR Space-First!) */}
          <g className={waveClass('pieces', 'deal')}>
            {BOARD_SPACE_ORDER.map((spaceId) => {
              const sp = BOARD_SPACES[spaceId];
              const icon = SPACE_ICON_META[sp.icon];
              const elig =
                humanActorId && selectedCardUid
                  ? getSpaceEligibility(state, humanActorId, selectedCardUid, spaceId)
                  : null;
              const reachableCards =
                humanActorId && !selectedCardUid
                  ? getLegalCardsForSpace(state, humanActorId, spaceId)
                  : [];

              const isLegalForCard = Boolean(elig?.legal);
              const isReachableAny = reachableCards.length > 0;
              const isSpacePicked = selectedSpaceId === spaceId;
              const isFocused = focusedSpaceId === spaceId;
              const isDimmed = Boolean(selectedCardUid && !isLegalForCard);

              const occupants = state.occupiedSpaces[spaceId] ?? [];
              const makerBonus =
                spaceId === 'imperial-basin' || spaceId === 'hagga-basin' || spaceId === 'deep-desert'
                  ? state.makerSpice[spaceId]
                  : 0;
              const controllerId =
                spaceId === 'arrakeen' || spaceId === 'spice-refinery' || spaceId === 'imperial-basin'
                  ? state.controlMarkers[spaceId]
                  : null;
              const controller = controllerId ? getPlayer(state, controllerId) : null;
              const solCost = spaceId === 'swordmaster' ? swordCost : (sp.cost.solari ?? 0);

              const borderCol =
                isFocused || isSpacePicked
                  ? '#ffffff'
                  : isLegalForCard
                    ? elig?.requiresInfiltrate
                      ? '#38bdf8'
                      : '#fbbf24'
                    : isReachableAny
                      ? '#f5b942'
                      : icon.color;

              return (
                <g
                  key={spaceId}
                  transform={`translate(${sp.x}, ${sp.y})`}
                  className={`diu-space-group ${isLegalForCard ? 'is-legal' : ''} ${
                    isReachableAny ? 'is-reachable' : ''
                  } ${isDimmed ? 'is-dimmed' : ''}`}
                  onClick={() => {
                    if (isLegalForCard || isReachableAny) {
                      onSelectSpace(spaceId);
                    } else {
                      onInspectSpace(spaceId);
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onInspectSpace(spaceId);
                  }}
                >
                  <rect
                    x={0}
                    y={0}
                    width={sp.w}
                    height={sp.h}
                    rx={10}
                    fill={
                      isLegalForCard || isSpacePicked
                        ? 'rgba(38, 26, 12, 0.94)'
                        : isDimmed
                          ? 'rgba(14, 12, 10, 0.56)'
                          : 'rgba(20, 16, 13, 0.86)'
                    }
                    stroke={borderCol}
                    strokeWidth={
                      isFocused || isSpacePicked
                        ? 3.2
                        : isLegalForCard
                          ? 2.6
                          : isReachableAny
                            ? 1.9
                            : 1.2
                    }
                    filter={isLegalForCard || isSpacePicked ? 'url(#diuGoldGlow)' : 'url(#diuPieceShadow)'}
                  />

                  {/* Top Icon Header Band */}
                  <rect
                    x={1}
                    y={1}
                    width={sp.w - 2}
                    height={23}
                    rx={9}
                    fill={sp.isCombat ? 'rgba(153, 27, 27, 0.54)' : 'rgba(255, 255, 255, 0.08)'}
                  />
                  <circle cx={14} cy={12.5} r={8.5} fill={icon.color} />
                  <text
                    x={14}
                    y={16.5}
                    textAnchor="middle"
                    fill="#0f172a"
                    fontSize={11}
                    fontWeight={900}
                  >
                    {icon.symbol}
                  </text>
                  <text x={27} y={16.5} fill="#fef3c7" fontSize={12.2} fontWeight={800}>
                    {sp.name}
                  </text>

                  {/* Cost Badges (Top-Right) */}
                  <g transform={`translate(${sp.w - 8}, 4)`} style={{ pointerEvents: 'none' }}>
                    {solCost > 0 && (
                      <g transform="translate(-38, 0)">
                        <image href={DIU_TOKEN_ASSETS.solari} width={16} height={16} />
                        <text x={18} y={12.5} fill="#fde68a" fontSize={11.5} fontWeight={900}>
                          {solCost}
                        </text>
                      </g>
                    )}
                    {sp.cost.spice && (
                      <g transform="translate(-38, 0)">
                        <image href={DIU_TOKEN_ASSETS.spice} width={16} height={16} />
                        <text x={18} y={12.5} fill="#fb923c" fontSize={11.5} fontWeight={900}>
                          {sp.cost.spice}
                        </text>
                      </g>
                    )}
                    {sp.cost.water && (
                      <g transform="translate(-38, 0)">
                        <image href={DIU_TOKEN_ASSETS.water} width={16} height={16} />
                        <text x={18} y={12.5} fill="#38bdf8" fontSize={11.5} fontWeight={900}>
                          {sp.cost.water}
                        </text>
                      </g>
                    )}
                  </g>

                  {/* Reward Summary */}
                  <text
                    x={10}
                    y={41}
                    fill="#f1f5f9"
                    fontSize={10.5}
                    fontWeight={600}
                    style={{ pointerEvents: 'none' }}
                  >
                    {sp.rewardSummary.length > 34
                      ? `${sp.rewardSummary.slice(0, 33)}…`
                      : sp.rewardSummary}
                  </text>

                  {/* Maker Spice Pile */}
                  {makerBonus > 0 && (
                    <g transform={`translate(${sp.w - 60}, ${sp.h - 28})`} style={{ pointerEvents: 'none' }}>
                      <rect
                        x={0}
                        y={0}
                        width={54}
                        height={22}
                        rx={11}
                        fill="rgba(194, 65, 12, 0.94)"
                        stroke="#fdba74"
                        strokeWidth={1.2}
                      />
                      <image href={DIU_TOKEN_ASSETS.spice} x={4} y={2} width={18} height={18} />
                      <text x={25} y={15} fill="#fff7ed" fontSize={11.5} fontWeight={900}>
                        +{makerBonus}
                      </text>
                    </g>
                  )}

                  {/* Control Banner */}
                  {controller && (
                    <g transform={`translate(8, ${sp.h - 22})`} style={{ pointerEvents: 'none' }}>
                      <rect
                        x={0}
                        y={0}
                        width={88}
                        height={17}
                        rx={5}
                        fill={controller.color}
                        fillOpacity={0.92}
                      />
                      <text x={44} y={12} textAnchor="middle" fill="#fff" fontSize={9.5} fontWeight={800}>
                        ⚑ {shortHouseName(controller.name, 9)}
                      </text>
                    </g>
                  )}

                  {/* Action Pill (Card Selected -> Send Agent; No Card Selected -> Reachable Count) */}
                  {isLegalForCard && (
                    <g transform={`translate(8, ${sp.h - 23})`} style={{ pointerEvents: 'none' }}>
                      <rect
                        x={0}
                        y={0}
                        width={elig?.requiresInfiltrate ? 106 : elig?.gatherIntelPostId ? 114 : 88}
                        height={18}
                        rx={6}
                        fill={elig?.requiresInfiltrate ? '#0284c7' : '#d97706'}
                      />
                      <text
                        x={elig?.requiresInfiltrate ? 53 : elig?.gatherIntelPostId ? 57 : 44}
                        y={12.5}
                        textAnchor="middle"
                        fill="#fffbeb"
                        fontSize={9.5}
                        fontWeight={900}
                      >
                        {elig?.requiresInfiltrate
                          ? '🕵 INFILTRATE'
                          : elig?.gatherIntelPostId
                            ? '🕵 INTEL +1 CARD'
                            : '▸ SEND AGENT'}
                      </text>
                    </g>
                  )}

                  {!isLegalForCard && isReachableAny && !controller && (
                    <g transform={`translate(8, ${sp.h - 22})`} style={{ pointerEvents: 'none' }}>
                      <rect
                        x={0}
                        y={0}
                        width={82}
                        height={16}
                        rx={5}
                        fill="rgba(217, 119, 6, 0.28)"
                        stroke="rgba(251, 191, 36, 0.55)"
                        strokeWidth={0.9}
                      />
                      <text x={41} y={11.5} textAnchor="middle" fill="#fde68a" fontSize={9} fontWeight={800}>
                        {reachableCards.length} {reachableCards.length === 1 ? 'CARD' : 'CARDS'} READY
                      </text>
                    </g>
                  )}

                  {/* Sculpted 3D Agent Miniatures on Space (pointer-events: none!) */}
                  {occupants.length > 0 && (
                    <g
                      transform={`translate(${sp.w - 36}, ${sp.h - 46})`}
                      style={{ pointerEvents: 'none' }}
                      filter="url(#diuPieceShadow)"
                    >
                      {occupants.map((pid, idx) => {
                        const occPlayer = getPlayer(state, pid);
                        return (
                          <g key={`${pid}-${idx}`} transform={`translate(${-idx * 26}, 0)`}>
                            <ellipse
                              cx={18}
                              cy={38}
                              rx={15}
                              ry={6}
                              fill={occPlayer.color}
                              stroke="#fef3c7"
                              strokeWidth={1.6}
                            />
                            <image href={DIU_TOKEN_ASSETS.agent} x={0} y={0} width={36} height={40} />
                          </g>
                        );
                      })}
                    </g>
                  )}
                </g>
              );
            })}
          </g>

          {/* 6. 12 SPY OBSERVATION POSTS */}
          <g className={waveClass('pieces', 'deal')}>
            {OBSERVATION_POST_ORDER.map((postId) => {
              const post = OBSERVATION_POSTS[postId];
              const spyOwnerId = state.observationPosts[postId];
              const spyOwner = spyOwnerId ? getPlayer(state, spyOwnerId) : null;
              const isSpyTarget = Boolean(activeSpyPromptPosts?.includes(postId));

              return (
                <g
                  key={postId}
                  transform={`translate(${post.x}, ${post.y})`}
                  className={isSpyTarget ? 'diu-spy-post is-target' : 'diu-spy-post'}
                  onClick={() => {
                    if (isSpyTarget) {
                      onSelectObservationPost(postId);
                    }
                  }}
                >
                  <circle
                    cx={0}
                    cy={0}
                    r={isSpyTarget ? 21 : 17}
                    fill={
                      spyOwner
                        ? 'rgba(15, 23, 42, 0.94)'
                        : isSpyTarget
                          ? 'rgba(14, 116, 144, 0.92)'
                          : 'rgba(20, 17, 15, 0.85)'
                    }
                    stroke={spyOwner ? spyOwner.color : isSpyTarget ? '#38bdf8' : '#d4a359'}
                    strokeWidth={isSpyTarget ? 3 : 2}
                    filter={isSpyTarget ? 'url(#diuCyanGlow)' : 'url(#diuPieceShadow)'}
                  />
                  {spyOwner ? (
                    <g style={{ pointerEvents: 'none' }}>
                      <image
                        href={DIU_TOKEN_ASSETS.spy}
                        x={-16}
                        y={-18}
                        width={32}
                        height={34}
                      />
                      <circle cx={12} cy={12} r={7.5} fill={spyOwner.color} stroke="#fef3c7" strokeWidth={1.3} />
                      <text x={12} y={15.2} textAnchor="middle" fill="#fff" fontSize={8.5} fontWeight={900}>
                        {spyOwner.name.charAt(0).toUpperCase()}
                      </text>
                    </g>
                  ) : (
                    <text
                      x={0}
                      y={4}
                      textAnchor="middle"
                      fill={isSpyTarget ? '#e0f2fe' : '#fde68a'}
                      fontSize={isSpyTarget ? 13 : 10}
                      fontWeight={800}
                      style={{ pointerEvents: 'none' }}
                    >
                      {isSpyTarget ? '+' : '◎'}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      </div>
    </div>
  );
};
