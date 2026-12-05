import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Eye,
  Lock,
  RefreshCw,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  getMaxCardPlays,
  getMaxEnergyPerTurn,
  getPlayerElements,
  getTotalSlowAsFastAllowance,
  hasReclaimOneUnlocked,
  meetsElementThreshold,
} from '../engine/coreOps';
import { getPowerAvailability } from '../engine/gameEngine';
import { ALL_POWERS } from '../engine/powers';
import { SPIRITS } from '../engine/spirits';
import { ALL_ELEMENTS, ElementType, GameState, PlayerState } from '../engine/types';
import { ElementIcon } from './ElementIcon';
import { PowerCardView } from './PowerCardView';

interface SpiritPanelProps {
  state: GameState;
  controlledPlayerId: string | null; // null = local hot-seat controls all; string = LAN locked to this Spirit
  onSelectPlayer: (index: number) => void;
  onChooseGrowth: (playerId: string, growthId: string) => void;
  onSelectPresenceTrack: (track: 'energy' | 'plays') => void;
  onReclaimOne: (playerId: string) => void;
  onTogglePlayCard: (playerId: string, cardId: string) => void;
  onToggleReady: (playerId: string) => void;
  onBeginUsePower: (
    playerId: string,
    sourceKind: 'card' | 'innate',
    powerId: string
  ) => void;
  onZoomCard?: (cardId: string) => void;
}

export const SpiritPanel: React.FC<SpiritPanelProps> = ({
  state,
  controlledPlayerId,
  onSelectPlayer,
  onChooseGrowth,
  onSelectPresenceTrack,
  onReclaimOne,
  onTogglePlayCard,
  onToggleReady,
  onBeginUsePower,
  onZoomCard,
}) => {
  const [cardTab, setCardTab] = useState<'hand' | 'played' | 'discard'>('hand');

  useEffect(() => {
    if (state.phase === 'spirit_phase') setCardTab('hand');
    else if (state.phase === 'fast_powers' || state.phase === 'slow_powers') {
      setCardTab('played');
    }
  }, [state.phase, state.activePlayerIndex]);

  const activePlayer: PlayerState | undefined =
    state.players[state.activePlayerIndex];
  if (!activePlayer) return null;

  const isReadOnly =
    controlledPlayerId !== null && activePlayer.id !== controlledPlayerId;
  const myPlayerIndex = controlledPlayerId
    ? state.players.findIndex((p) => p.id === controlledPlayerId)
    : -1;

  const spirit = SPIRITS[activePlayer.spiritId];
  const elements = getPlayerElements(activePlayer);
  const maxPlays = getMaxCardPlays(activePlayer);
  const energyIncome = getMaxEnergyPerTurn(activePlayer);
  const slowAsFastLeft = Math.max(
    0,
    getTotalSlowAsFastAllowance(activePlayer) - activePlayer.slowAsFastUsed
  );

  const countUsableNow = (p: PlayerState) => {
    if (state.phase !== 'fast_powers' && state.phase !== 'slow_powers') return 0;
    let count = 0;
    for (const cid of p.played) {
      if (getPowerAvailability(state, p, 'card', cid).canUse) count++;
    }
    const sp = SPIRITS[p.spiritId];
    if (getPowerAvailability(state, p, 'innate', sp.innate.id).canUse) count++;
    return count;
  };

  const innateAvail = getPowerAvailability(
    state,
    activePlayer,
    'innate',
    spirit.innate.id
  );
  const innateAlreadyResolved = activePlayer.resolvedPowers.includes(
    spirit.innate.id
  );

  const isPlacingPresenceHere =
    !isReadOnly &&
    state.pending?.type === 'place_presence' &&
    state.pending.playerId === activePlayer.id;

  const canReclaimOneNow =
    !isReadOnly &&
    state.phase === 'spirit_phase' &&
    !state.pending &&
    hasReclaimOneUnlocked(activePlayer) &&
    !activePlayer.reclaimOneUsedThisTurn &&
    activePlayer.discard.length > 0;

  return (
    <section className="spirit-dock">
      {/* Player Tabs */}
      <div className="player-tabs-bar">
        <div className="player-tabs-list">
          {state.players.map((p, idx) => {
            const sp = SPIRITS[p.spiritId];
            const isActive = idx === state.activePlayerIndex;
            const isMine = controlledPlayerId === p.id;
            const usable = countUsableNow(p);

            return (
              <button
                key={p.id}
                type="button"
                className={`player-tab ${isActive ? 'active' : ''}`}
                onClick={() => onSelectPlayer(idx)}
              >
                <span
                  className="spirit-dot"
                  style={{ background: p.color, color: p.color }}
                />
                <strong>{p.name}</strong>
                {isMine && (
                  <span
                    style={{
                      fontSize: 9.5,
                      padding: '1px 5px',
                      borderRadius: 4,
                      background: 'rgba(232, 193, 112, 0.25)',
                      color: '#fde68a',
                      fontWeight: 800,
                      letterSpacing: '0.05em',
                    }}
                  >
                    YOU
                  </span>
                )}
                <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                  {sp.id === 'green' ? 'Green' : sp.name.split(' ')[0]}
                </span>
                <span
                  style={{
                    color: '#fde68a',
                    fontWeight: 700,
                    fontSize: 11,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 2,
                  }}
                >
                  <Zap size={11} />
                  {p.energy}
                </span>
                {state.phase === 'spirit_phase' && (
                  <span
                    style={{
                      fontSize: 10.5,
                      padding: '1px 6px',
                      borderRadius: 99,
                      background: p.readyForNextPhase
                        ? 'rgba(52, 211, 153, 0.22)'
                        : p.growthDone
                        ? 'rgba(56, 189, 248, 0.2)'
                        : 'rgba(251, 146, 60, 0.2)',
                      color: p.readyForNextPhase
                        ? '#6ee7b7'
                        : p.growthDone
                        ? '#7dd3fc'
                        : '#fdba74',
                      fontWeight: 700,
                    }}
                  >
                    {p.readyForNextPhase
                      ? 'Ready ✓'
                      : p.growthDone
                      ? `${p.played.length}/${getMaxCardPlays(p)} Played`
                      : 'Grow'}
                  </span>
                )}
                {(state.phase === 'fast_powers' ||
                  state.phase === 'slow_powers') &&
                  usable > 0 && (
                    <span
                      style={{
                        fontSize: 10.5,
                        padding: '1px 6px',
                        borderRadius: 99,
                        background:
                          state.phase === 'fast_powers'
                            ? 'rgba(56, 189, 248, 0.22)'
                            : 'rgba(251, 146, 60, 0.22)',
                        color:
                          state.phase === 'fast_powers' ? '#7dd3fc' : '#fdba74',
                        fontWeight: 700,
                      }}
                    >
                      {usable} Ready
                    </span>
                  )}
              </button>
            );
          })}
        </div>

        {/* Right Side: Read-only spectate badge OR active player's Ready CTA */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {isReadOnly ? (
            <>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 11.5,
                  color: '#cbd5e1',
                  background: 'rgba(100, 116, 139, 0.25)',
                  border: '1px solid rgba(148, 163, 184, 0.35)',
                  padding: '3px 9px',
                  borderRadius: 99,
                  fontWeight: 600,
                }}
              >
                <Eye size={12} /> Viewing {activePlayer.name} (Read-Only)
              </span>
              {myPlayerIndex !== -1 && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onSelectPlayer(myPlayerIndex)}
                >
                  Back to My Spirit
                </button>
              )}
            </>
          ) : (
            <>
              {activePlayer.bonusRange > 0 && (
                <span
                  style={{
                    fontSize: 11.5,
                    color: '#7dd3fc',
                    background: 'rgba(56, 189, 248, 0.16)',
                    border: '1px solid rgba(56, 189, 248, 0.4)',
                    padding: '3px 8px',
                    borderRadius: 99,
                    fontWeight: 600,
                  }}
                >
                  +{activePlayer.bonusRange} Range
                </span>
              )}

              {state.phase === 'fast_powers' && slowAsFastLeft > 0 && (
                <span
                  style={{
                    fontSize: 11.5,
                    color: '#fde047',
                    background: 'rgba(250, 204, 21, 0.14)',
                    border: '1px solid rgba(250, 204, 21, 0.35)',
                    padding: '3px 8px',
                    borderRadius: 99,
                    fontWeight: 600,
                  }}
                >
                  ⚡ {slowAsFastLeft} Slow-as-Fast left
                </span>
              )}

              {state.phase === 'spirit_phase' && (
                <button
                  type="button"
                  className={`btn btn-sm ${
                    activePlayer.readyForNextPhase ? 'btn-ghost' : 'btn-success'
                  }`}
                  disabled={!activePlayer.growthDone || Boolean(state.pending)}
                  onClick={() => onToggleReady(activePlayer.id)}
                >
                  <CheckCircle2 size={14} />
                  {activePlayer.readyForNextPhase
                    ? 'Unready'
                    : state.players.length > 1
                    ? `${activePlayer.name}: Ready`
                    : 'Proceed to Fast Powers'}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Dashboard 3-Column Body */}
      <div className="spirit-dashboard" style={isReadOnly ? { opacity: 0.9 } : undefined}>
        {/* Column 1: Growth, Presence Tracks, Special Rule */}
        <div className="dash-col" style={{ gap: 7 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div
                className="font-display"
                style={{ fontSize: 13.5, fontWeight: 700, color: spirit.color, display: 'flex', alignItems: 'center', gap: 6 }}
              >
                {spirit.name}
                {isReadOnly && <Lock size={12} color="#94a3b8" />}
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                <strong>{spirit.specialRuleName}:</strong> {spirit.specialRuleText}
              </div>
            </div>
          </div>

          {/* Presence Tracks */}
          <div className="dash-card-panel">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 10.5,
                color: 'var(--gold)',
                fontWeight: 700,
                marginBottom: 4,
              }}
            >
              <span>
                PRESENCE TRACKS (Income: {energyIncome} ⚡ • Plays: {maxPlays})
              </span>
              {canReclaimOneNow && (
                <button
                  type="button"
                  className="btn btn-accent btn-sm"
                  style={{ padding: '2px 7px', fontSize: 10.5 }}
                  onClick={() => onReclaimOne(activePlayer.id)}
                >
                  <RefreshCw size={10} /> Reclaim 1
                </button>
              )}
            </div>

            <div
              className="track-row"
              onClick={() =>
                isPlacingPresenceHere && onSelectPresenceTrack('energy')
              }
              style={{
                cursor: isPlacingPresenceHere ? 'pointer' : 'default',
                padding: '2px 4px',
                borderRadius: 6,
                background:
                  isPlacingPresenceHere &&
                  state.pending?.type === 'place_presence' &&
                  state.pending.selectedTrack === 'energy'
                    ? 'rgba(56, 189, 248, 0.16)'
                    : 'transparent',
              }}
            >
              <span className="track-label">ENERGY</span>
              {spirit.energyTrack.map((sp, i) => {
                const revealed = i < activePlayer.energyTrackRevealed;
                const isNext = i === activePlayer.energyTrackRevealed;
                return (
                  <div
                    key={i}
                    className={`track-cell ${revealed ? 'revealed' : 'covered'} ${
                      isPlacingPresenceHere &&
                      state.pending?.type === 'place_presence' &&
                      state.pending.selectedTrack === 'energy' &&
                      isNext
                        ? 'next-pick'
                        : ''
                    }`}
                    title={
                      sp.element
                        ? `Energy/Turn: ${sp.value} + ${sp.element.toUpperCase()} Element`
                        : `Energy/Turn: ${sp.value}`
                    }
                  >
                    {revealed ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
                        <span>{sp.value}</span>
                        {sp.element && <ElementIcon element={sp.element} size={10} />}
                      </span>
                    ) : (
                      <span
                        className="track-disc"
                        style={{ background: activePlayer.color }}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <div
              className="track-row"
              onClick={() =>
                isPlacingPresenceHere && onSelectPresenceTrack('plays')
              }
              style={{
                cursor: isPlacingPresenceHere ? 'pointer' : 'default',
                padding: '2px 4px',
                borderRadius: 6,
                background:
                  isPlacingPresenceHere &&
                  state.pending?.type === 'place_presence' &&
                  state.pending.selectedTrack === 'plays'
                    ? 'rgba(56, 189, 248, 0.16)'
                    : 'transparent',
              }}
            >
              <span className="track-label">PLAYS</span>
              {spirit.playsTrack.map((sp, i) => {
                const revealed = i < activePlayer.playsTrackRevealed;
                const isNext = i === activePlayer.playsTrackRevealed;
                return (
                  <div
                    key={i}
                    className={`track-cell ${revealed ? 'revealed' : 'covered'} ${
                      isPlacingPresenceHere &&
                      state.pending?.type === 'place_presence' &&
                      state.pending.selectedTrack === 'plays' &&
                      isNext
                        ? 'next-pick'
                        : ''
                    }`}
                    title={
                      sp.reclaimOne
                        ? `Card Plays: ${sp.value} + Reclaim 1`
                        : sp.element
                        ? `Card Plays: ${sp.value} + ${sp.element.toUpperCase()} Element`
                        : `Card Plays: ${sp.value}`
                    }
                  >
                    {revealed ? (
                      <span
                        style={{
                          fontSize: sp.reclaimOne ? 9.5 : 11.5,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 1,
                        }}
                      >
                        <span>
                          {sp.value}
                          {sp.reclaimOne ? '+R' : ''}
                        </span>
                        {sp.element && <ElementIcon element={sp.element} size={10} />}
                      </span>
                    ) : (
                      <span
                        className="track-disc"
                        style={{ background: activePlayer.color }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Growth Options (during Spirit Phase) */}
          {state.phase === 'spirit_phase' && (
            <div className="dash-card-panel">
              <div
                style={{
                  fontSize: 10.5,
                  color: 'var(--gold)',
                  fontWeight: 700,
                  marginBottom: 5,
                }}
              >
                {isReadOnly
                  ? `${activePlayer.name.toUpperCase()}'S GROWTH`
                  : activePlayer.growthDone
                  ? 'GROWTH COMPLETE ✓ (Select cards to play ->)'
                  : 'STEP 1: CHOOSE GROWTH OPTION'}
              </div>
              {spirit.growthOptions.map((opt) => {
                const chosen = activePlayer.chosenGrowthId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={`growth-btn ${chosen ? 'chosen' : ''}`}
                    disabled={
                      isReadOnly ||
                      activePlayer.growthDone ||
                      Boolean(activePlayer.chosenGrowthId) ||
                      Boolean(state.pending)
                    }
                    onClick={() => onChooseGrowth(activePlayer.id, opt.id)}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: 11.5,
                        fontWeight: 700,
                      }}
                    >
                      <span>{opt.label}</span>
                      {chosen && <Check size={13} color="#34d399" />}
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                      {opt.description}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Column 2: Active Elements & Innate Power */}
        <div className="dash-col" style={{ gap: 7 }}>
          <div className="dash-card-panel">
            <div
              style={{
                fontSize: 10.5,
                color: 'var(--gold)',
                fontWeight: 700,
                marginBottom: 5,
              }}
            >
              ACTIVE ELEMENTS
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {ALL_ELEMENTS.map((el) => {
                const cnt = elements[el];
                return (
                  <div key={el} style={{ opacity: cnt > 0 ? 1 : 0.28 }}>
                    <ElementIcon element={el} size={13} count={cnt} />
                  </div>
                );
              })}
            </div>
          </div>

          <div
            className="dash-card-panel"
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              borderColor:
                !isReadOnly && innateAvail.canUse
                  ? innateAvail.usesSlowAsFast || spirit.innate.speed === 'fast'
                    ? 'rgba(56, 189, 248, 0.7)'
                    : 'rgba(251, 146, 60, 0.7)'
                  : undefined,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 6,
                marginBottom: 4,
              }}
            >
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: 'var(--gold-bright)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Sparkles size={12} /> {spirit.innate.name}
              </span>
              <span className={`speed-badge ${spirit.innate.speed}`}>
                {innateAvail.usesSlowAsFast ? 'Fast*' : spirit.innate.speed}
              </span>
            </div>

            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 5 }}>
              {spirit.innate.target.targetDescription}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
              {spirit.innate.tiers.map((tier) => {
                const met = meetsElementThreshold(elements, tier.elements);
                return (
                  <div
                    key={tier.tierIndex}
                    style={{
                      padding: '4px 6px',
                      borderRadius: 5,
                      background: met
                        ? 'rgba(52, 211, 153, 0.14)'
                        : 'rgba(9, 15, 24, 0.5)',
                      border: `1px solid ${
                        met
                          ? 'rgba(52, 211, 153, 0.45)'
                          : 'rgba(148, 179, 209, 0.12)'
                      }`,
                      fontSize: 10.5,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 3, marginBottom: 2, flexWrap: 'wrap' }}>
                      {(
                        Object.entries(tier.elements) as [ElementType, number][]
                      ).map(([el, c]) => (
                        <ElementIcon key={el} element={el} size={11} count={c} />
                      ))}
                    </div>
                    <div
                      style={{
                        color: met ? '#a7f3d0' : 'var(--text-muted)',
                        lineHeight: 1.25,
                      }}
                    >
                      {tier.description}
                    </div>
                  </div>
                );
              })}
            </div>

            {(state.phase === 'fast_powers' || state.phase === 'slow_powers') && (
              <button
                type="button"
                className={`btn btn-sm ${
                  !isReadOnly && innateAvail.canUse ? 'btn-primary' : 'btn-ghost'
                }`}
                style={{ marginTop: 6, width: '100%' }}
                disabled={isReadOnly || !innateAvail.canUse}
                onClick={() =>
                  onBeginUsePower(activePlayer.id, 'innate', spirit.innate.id)
                }
              >
                {isReadOnly
                  ? `Controlled by ${activePlayer.name}`
                  : innateAlreadyResolved
                  ? 'Resolved ✓'
                  : innateAvail.canUse
                  ? innateAvail.usesSlowAsFast
                    ? 'Use Innate (as Fast!)'
                    : 'Use Innate Power'
                  : innateAvail.reason}
              </button>
            )}
          </div>
        </div>

        {/* Column 3: Hand / Played / Discard Power Cards */}
        <div
          className="dash-col"
          style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column' }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 6,
            }}
          >
            <div style={{ display: 'flex', gap: 5 }}>
              <button
                type="button"
                className={`btn btn-sm ${
                  cardTab === 'hand' ? 'btn-primary' : 'btn-ghost'
                }`}
                onClick={() => setCardTab('hand')}
              >
                Hand ({activePlayer.hand.length})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${
                  cardTab === 'played' ? 'btn-accent' : 'btn-ghost'
                }`}
                onClick={() => setCardTab('played')}
              >
                Played ({activePlayer.played.length}/{maxPlays})
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                style={
                  cardTab === 'discard'
                    ? { borderColor: 'var(--gold)', color: 'var(--gold-bright)' }
                    : undefined
                }
                onClick={() => setCardTab('discard')}
              >
                Discard ({activePlayer.discard.length})
              </button>
            </div>

            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              Energy:{' '}
              <strong style={{ color: '#fde68a' }}>{activePlayer.energy}</strong>
              {!isReadOnly && state.phase === 'spirit_phase' && !activePlayer.growthDone && (
                <span style={{ color: '#fdba74', marginLeft: 8 }}>
                  Finish Growth to play cards
                </span>
              )}
            </div>
          </div>

          <div className="cards-scroll">
            {cardTab === 'hand' &&
              (activePlayer.hand.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: 12, padding: 12 }}>
                  No cards in Hand.
                </div>
              ) : (
                activePlayer.hand.map((cid) => {
                  const card = ALL_POWERS[cid];
                  if (!card) return null;
                  const canPlay =
                    !isReadOnly &&
                    state.phase === 'spirit_phase' &&
                    activePlayer.growthDone &&
                    !activePlayer.readyForNextPhase &&
                    !state.pending &&
                    activePlayer.played.length < maxPlays &&
                    activePlayer.energy >= card.cost;

                  return (
                    <PowerCardView
                      key={cid}
                      card={card}
                      disabled={!canPlay}
                      actionLabel={
                        isReadOnly
                          ? `${activePlayer.name}'s Card`
                          : state.phase === 'spirit_phase'
                          ? !activePlayer.growthDone
                            ? 'Grow First'
                            : activePlayer.readyForNextPhase
                            ? 'Unready to Edit'
                            : activePlayer.played.length >= maxPlays
                            ? 'Card Plays Full'
                            : activePlayer.energy < card.cost
                            ? 'Not Enough Energy'
                            : 'Click to Play'
                          : 'In Hand'
                      }
                      onClick={
                        canPlay
                          ? () => onTogglePlayCard(activePlayer.id, cid)
                          : undefined
                      }
                      onZoom={onZoomCard ? () => onZoomCard(cid) : undefined}
                    />
                  );
                })
              ))}

            {cardTab === 'played' &&
              (activePlayer.played.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: 12, padding: 12 }}>
                  No cards played this turn yet.
                </div>
              ) : (
                activePlayer.played.map((cid) => {
                  const card = ALL_POWERS[cid];
                  if (!card) return null;
                  const thresholdMet = card.threshold
                    ? meetsElementThreshold(elements, card.threshold.elements)
                    : false;

                  if (state.phase === 'spirit_phase') {
                    const canUnplay =
                      !isReadOnly &&
                      !activePlayer.readyForNextPhase &&
                      !state.pending;
                    return (
                      <PowerCardView
                        key={cid}
                        card={card}
                        isPlayed
                        thresholdMet={thresholdMet}
                        disabled={!canUnplay}
                        actionLabel={
                          isReadOnly
                            ? `Played by ${activePlayer.name}`
                            : canUnplay
                            ? 'Click to Return to Hand'
                            : 'Locked Ready'
                        }
                        onClick={
                          canUnplay
                            ? () => onTogglePlayCard(activePlayer.id, cid)
                            : undefined
                        }
                        onZoom={onZoomCard ? () => onZoomCard(cid) : undefined}
                      />
                    );
                  }

                  const avail = getPowerAvailability(
                    state,
                    activePlayer,
                    'card',
                    cid
                  );
                  const isResolved = activePlayer.resolvedPowers.includes(cid);
                  const clickableNow = !isReadOnly && avail.canUse;

                  return (
                    <PowerCardView
                      key={cid}
                      card={card}
                      isPlayed
                      isResolved={isResolved}
                      canUseNow={clickableNow}
                      usesSlowAsFast={avail.usesSlowAsFast}
                      isRepeat={avail.isRepeat}
                      thresholdMet={thresholdMet}
                      disabled={!clickableNow}
                      actionLabel={
                        isReadOnly
                          ? isResolved
                            ? 'Resolved ✓'
                            : `Controlled by ${activePlayer.name}`
                          : avail.canUse
                          ? avail.isRepeat
                            ? 'Click to REPEAT!'
                            : avail.usesSlowAsFast
                            ? 'Cast as FAST!'
                            : 'Click to Resolve'
                          : isResolved
                          ? 'Resolved ✓'
                          : avail.reason
                      }
                      onClick={
                        clickableNow
                          ? () => onBeginUsePower(activePlayer.id, 'card', cid)
                          : undefined
                      }
                      onZoom={onZoomCard ? () => onZoomCard(cid) : undefined}
                    />
                  );
                })
              ))}

            {cardTab === 'discard' &&
              (activePlayer.discard.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: 12, padding: 12 }}>
                  Discard pile is empty.
                </div>
              ) : (
                activePlayer.discard.map((cid) => {
                  const card = ALL_POWERS[cid];
                  if (!card) return null;
                  return (
                    <PowerCardView
                      key={cid}
                      card={card}
                      isResolved
                      disabled
                      actionLabel="In Discard"
                      onZoom={onZoomCard ? () => onZoomCard(cid) : undefined}
                    />
                  );
                })
              ))}
          </div>
        </div>
      </div>
    </section>
  );
};
