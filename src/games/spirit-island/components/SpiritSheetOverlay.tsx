import React from 'react';
import {
  Bird,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Layers,
  RefreshCw,
  Sparkles,
  Turtle,
  X,
  Zap,
} from 'lucide-react';
import {
  cardPlaysUsed, getMaxCardPlays,
  getMaxEnergyPerTurn,
  getPlayerElements,
  hasReclaimOneUnlocked,
  meetsElementThreshold,
} from '../engine/coreOps';
import { getPowerAvailability } from '../engine/gameEngine';
import { spiritInnates, SPIRITS } from '../engine/spirits';
import type { ElementType, GameState, PlayerState } from '../engine/types';
import { ElementIcon } from './ElementIcon';
import { PowerHand } from './PowerHand';
import { SpiritPortrait } from './SpiritPortrait';
import './spiritTableau.css';

interface SpiritSheetOverlayProps {
  state: GameState;
  playerIndex: number;
  controlledPlayerId: string | null;
  onSelectPlayer: (idx: number) => void;
  onChooseGrowth: (playerId: string, growthId: string) => void;
  onSelectPresenceTrack: (track: 'energy' | 'plays') => void;
  onBeginUsePower: (playerId: string, kind: 'card' | 'innate', powerId: string) => void;
  onClose: () => void;
}

export const SpiritSheetOverlay: React.FC<SpiritSheetOverlayProps> = ({
  state,
  playerIndex,
  controlledPlayerId,
  onSelectPlayer,
  onChooseGrowth,
  onSelectPresenceTrack,
  onBeginUsePower,
  onClose,
}) => {
  const player = state.players[playerIndex] ?? state.players[0];
  if (!player) return null;

  const spirit = SPIRITS[player.spiritId];
  const readOnly = controlledPlayerId !== null && controlledPlayerId !== player.id;
  const elements = getPlayerElements(player);
  const placement =
    state.pending?.type === 'place_presence' && state.pending.playerId === player.id
      ? state.pending
      : null;
  const growthLocked =
    readOnly ||
    state.phase !== 'spirit_phase' ||
    player.growthDone ||
    Boolean(player.chosenGrowthId || state.pending);

  const cycle = (delta: number) => {
    const next = (playerIndex + delta + state.players.length) % state.players.length;
    onSelectPlayer(next);
  };

  return (
    <div
      className="si-sheet-backdrop"
      onClick={onClose}
      style={{ '--spirit-color': player.color } as React.CSSProperties}
    >
      {state.players.length > 1 && (
        <>
          <button
            type="button"
            className="si-sheet-nav-arrow prev"
            onClick={(e) => {
              e.stopPropagation();
              cycle(-1);
            }}
            aria-label="Previous teammate spirit"
          >
            <ChevronLeft size={22} />
          </button>
          <button
            type="button"
            className="si-sheet-nav-arrow next"
            onClick={(e) => {
              e.stopPropagation();
              cycle(1);
            }}
            aria-label="Next teammate spirit"
          >
            <ChevronRight size={22} />
          </button>
        </>
      )}

      <div className="si-sheet-card" onClick={(e) => e.stopPropagation()}>
        {/* Left: Portrait + Name + Special Rule */}
        <div className="si-sheet-left">
          <div className="si-sheet-portrait">
            <SpiritPortrait id={spirit.id} />
          </div>
          <div className="si-sheet-titlebar">
            <span>{spirit.name}</span>
            <span style={{ fontSize: 11, opacity: 0.85, fontFamily: 'var(--si-ui)' }}>
              {player.name}
            </span>
          </div>
          <div className="si-sheet-rules">
            <h4>Special Rule · {spirit.specialRuleName}</h4>
            <p style={{ margin: 0 }}>{spirit.specialRuleText}</p>
          </div>
        </div>

        {/* Right: Growth + Presence Tracks + Innate Power */}
        <div className="si-sheet-right">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, fontWeight: 800 }}>
              <span>⚡ {player.energy} Energy (+{getMaxEnergyPerTurn(player)}/turn)</span>
              <span>🃏 {cardPlaysUsed(player)}/{getMaxCardPlays(player)} Plays</span>
              {readOnly && <span style={{ color: '#8a3d1c' }}>(Teammate · View Only)</span>}
            </div>
            <button
              type="button"
              className="si-medallion-expand"
              style={{ position: 'static', width: 28, height: 28 }}
              onClick={onClose}
              aria-label="Close spirit board"
            >
              <X size={16} />
            </button>
          </div>

          {/* Growth Section */}
          <div>
            <div className="si-sheet-section-title">
              <span>Growth (Pick One)</span>
              {player.growthDone && <span style={{ color: '#2f7222' }}>✓ Complete</span>}
            </div>
            <div className="si-growth-float-row" style={{ flexWrap: 'wrap' }}>
              {spirit.growthOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="si-growth-tile"
                  style={{ minWidth: 165 }}
                  disabled={growthLocked}
                  onClick={() => {
                    onClose();
                    onChooseGrowth(player.id, opt.id);
                  }}
                >
                  <strong>
                    {opt.label}
                    {player.chosenGrowthId === opt.id ? ' ✓' : ''}
                  </strong>
                  <span style={{ fontSize: 11, lineHeight: 1.3 }}>{opt.description}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Presence Tracks */}
          <div>
            <div className="si-sheet-section-title">
              <span>Presence Tracks</span>
              {placement && <span style={{ color: '#1b6d7c' }}>Select track to place from</span>}
            </div>
            <div className="si-sheet-tracks">
              {(['energy', 'plays'] as const).map((track) => {
                const isEnergy = track === 'energy';
                const spaces = isEnergy ? spirit.energyTrack : spirit.playsTrack;
                const revealed = isEnergy ? player.energyTrackRevealed : player.playsTrackRevealed;
                const selected = placement?.selectedTrack === track;
                return (
                  <div key={track} className="si-sheet-track-row">
                    <span className="si-sheet-track-label">
                      {isEnergy ? <Zap size={12} /> : <Layers size={12} />}{' '}
                      {isEnergy ? 'Energy/Turn' : 'Card Plays'}
                    </span>
                    {spaces.map((sp, i) => (
                      <div
                        key={i}
                        className={`si-sheet-space ${i >= revealed ? 'covered' : ''}`}
                        title={`${i < revealed ? 'Revealed' : 'Covered'}: ${sp.value}${
                          sp.element ? ` + ${sp.element}` : sp.anyElement ? ' + any Element' : ''
                        }${sp.reclaimOne ? ' + Reclaim 1' : ''}`}
                      >
                        <span>{sp.value}</span>
                        {sp.element && <ElementIcon element={sp.element} size={11} />}
                        {sp.anyElement && <Sparkles size={11} aria-label="Any Element" />}
                        {sp.reclaimOne && <RefreshCw size={10} />}
                      </div>
                    ))}
                    {placement && !readOnly && spaces[revealed] && (
                      <button
                        type="button"
                        className={`si-steam-cta secondary ${selected ? 'emerald' : ''}`}
                        onClick={() => {
                          onSelectPresenceTrack(track);
                          onClose();
                        }}
                      >
                        {selected && <Check size={12} />} Place Here
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Innate Powers */}
          {spiritInnates(player.spiritId).map((innate) => {
          const innateAvail = getPowerAvailability(state, player, 'innate', innate.id);
          const canUseInnate = !readOnly && innateAvail.canUse;
          return <div key={innate.id}>
            <div className="si-sheet-section-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {innate.speed === 'fast' || state.scenario === 'blitz' ? (
                  <Bird size={15} color="#c74a22" />
                ) : (
                  <Turtle size={15} color="#2869a8" />
                )}
                Innate Power · {innate.name}
              </span>
              <span style={{ fontSize: 11, fontWeight: 700 }}>{innate.target.targetDescription}</span>
            </div>

            <ol className="si-sheet-innate-tiers">
              {innate.tiers.map((tier) => {
                const met = meetsElementThreshold(elements, tier.elements);
                return (
                  <li key={tier.tierIndex} className={met ? 'met' : ''}>
                    <span style={{ display: 'inline-flex', gap: 4, flex: '0 0 auto' }}>
                      {Object.entries(tier.elements).map(([el, cnt]) => (
                        <ElementIcon key={el} element={el as ElementType} size={15} count={cnt} />
                      ))}
                    </span>
                    <span style={{ flex: 1 }}>{tier.description}</span>
                    {met && <Check size={15} color="#2d7220" />}
                  </li>
                );
              })}
            </ol>

            {canUseInnate && (
              <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="si-steam-cta emerald"
                  onClick={() => {
                    onClose();
                    onBeginUsePower(player.id, 'innate', innate.id);
                  }}
                >
                  <Sparkles size={15} />{' '}
                  {innateAvail.usesSlowAsFast ? 'Use Innate as Fast' : 'Use Innate Power'}
                </button>
              </div>
            )}
          </div>;
          })}
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- Toggleable Bottom Fanned Hand Drawer

interface SteamHandDrawerProps {
  state: GameState;
  player: PlayerState;
  controlledPlayerId: string | null;
  onSelectPlayer: (idx: number) => void;
  onTogglePlayCard: (playerId: string, cardId: string) => void;
  onBeginUsePower: (playerId: string, kind: 'card' | 'innate', powerId: string) => void;
  onReclaimOne: (playerId: string) => void;
  onZoomCard: (cardId: string) => void;
  onOpenSheet: (idx: number) => void;
  onClose: () => void;
}

export const SteamHandDrawer: React.FC<SteamHandDrawerProps> = ({
  state,
  player,
  controlledPlayerId,
  onSelectPlayer,
  onTogglePlayCard,
  onBeginUsePower,
  onReclaimOne,
  onZoomCard,
  onOpenSheet,
  onClose,
}) => {
  const spirit = SPIRITS[player.spiritId];
  const readOnly = controlledPlayerId !== null && controlledPlayerId !== player.id;
  const readyInnates = readOnly ? [] :
    spiritInnates(player.spiritId).filter((innate) => getPowerAvailability(state, player, 'innate', innate.id).canUse);
  const canReclaim =
    !readOnly &&
    state.phase === 'spirit_phase' &&
    !state.pending &&
    hasReclaimOneUnlocked(player) &&
    !player.reclaimOneUsedThisTurn &&
    player.discard.length > 0;

  return (
    <div className="si-hand-drawer" aria-label="Spirit power cards drawer">
      <button type="button" className="si-hand-drawer-tab" onClick={onClose}>
        <ChevronDown size={14} /> Hide {player.name}'s Hand ({player.hand.length})
      </button>

      <div className="si-hand-drawer-body">
        <div className="si-hand-drawer-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {state.players.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                className={`btn btn-sm ${idx === state.activePlayerIndex ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => onSelectPlayer(idx)}
              >
                <CircleDot size={11} color={p.color} /> {p.name} ({p.hand.length})
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: '#f5dba5' }}>
              ⚡ {player.energy} Energy · 🃏 {cardPlaysUsed(player)}/{getMaxCardPlays(player)} Plays
            </span>
            {canReclaim && (
              <button
                type="button"
                className="btn btn-sm btn-accent"
                onClick={() => onReclaimOne(player.id)}
              >
                <RefreshCw size={12} /> Reclaim 1
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => onOpenSheet(state.activePlayerIndex)}
            >
              Spirit Board
            </button>
          </div>
        </div>

        <PowerHand
          state={state}
          player={player}
          readOnly={readOnly}
          innateReady={readyInnates.length > 0}
          onOpenBoard={() => onOpenSheet(state.activePlayerIndex)}
          onUseInnate={readyInnates.length === 1 ? () => onBeginUsePower(player.id, 'innate', readyInnates[0].id) : undefined}
          onToggle={(cid) => onTogglePlayCard(player.id, cid)}
          onResolve={(cid) => onBeginUsePower(player.id, 'card', cid)}
          onZoomCard={onZoomCard}
        />
      </div>
    </div>
  );
};
