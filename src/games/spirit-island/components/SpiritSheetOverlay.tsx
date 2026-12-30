import React from 'react';
import {
  Bird,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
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
import { spiritInnates, SPIRITS } from '../engine/spirits';
import type { ElementType, GameState, PlayerState } from '../engine/types';
import { innateCommand, rangeOrigin } from '../powerPresentation';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { count } from '../tableTalk';
import { ElementIcon } from './ElementIcon';
import { GrowthPicker } from './GrowthPicker';
import { PowerHand } from './PowerHand';
import { trackBenefit } from './SpiritBoardDetails';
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
  onOpenHand: () => void;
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
  onOpenHand,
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
            aria-label="Previous spirit"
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
            aria-label="Next spirit"
          >
            <ChevronRight size={22} />
          </button>
        </>
      )}

      <div className="si-sheet-card" role="dialog" aria-label={`Spirit board of ${player.name}`} onClick={(e) => e.stopPropagation()}>
        <div className="si-sheet-left">
          <div className="si-sheet-portrait">
            <SpiritPortrait id={spirit.id} />
          </div>
          <div className="si-sheet-titlebar">
            <span>{spirit.name}</span>
            <small>{player.name}</small>
          </div>
          <div className="si-sheet-rules">
            <h4>Special rule: {spirit.specialRuleName}</h4>
            <p>{spirit.specialRuleText}</p>
          </div>
        </div>

        {/* Right: how to grow, the two rows of Presence, the innate powers */}
        <div className="si-sheet-right">
          <div className="si-sheet-readout">
            <span><img src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.energy} alt="" />{player.energy} Energy, {getMaxEnergyPerTurn(player)} more each turn</span>
            <span><Layers size={15} />{cardPlaysUsed(player)} of {count(getMaxCardPlays(player), 'card')} played</span>
            {readOnly && <em>Only {player.name} chooses here.</em>}
            <button type="button" className="si-steam-cta secondary" onClick={onOpenHand}>Cards ({player.hand.length + player.played.length}) <kbd className="si-kbd">H</kbd></button>
            <button type="button" className="is-close" onClick={onClose} aria-label="Close spirit board"><X size={18} /></button>
          </div>

          <div>
            <div className="si-sheet-section-title">
              <span>How to grow</span>
              {player.growthDone && <span className="is-done"><Check size={14} />Done this turn</span>}
            </div>
            <GrowthPicker state={state} player={player} readOnly={readOnly} onChoose={(id) => { onClose(); onChooseGrowth(player.id, id); }} />
          </div>

          <div>
            <div className="si-sheet-section-title">
              <span>Your Presence</span>
              {placement && !readOnly && <span className="is-call">Pick the row it comes from</span>}
            </div>
            <p className="si-sheet-note">Each piece that goes to the island uncovers the next number of its row. The last number you uncovered counts.</p>
            <div className="si-sheet-tracks">
              {(['energy', 'plays'] as const).map((track) => {
                const isEnergy = track === 'energy';
                const spaces = isEnergy ? spirit.energyTrack : spirit.playsTrack;
                const revealed = isEnergy ? player.energyTrackRevealed : player.playsTrackRevealed;
                const selected = placement?.selectedTrack === track;
                return (
                  <div key={track} className="si-sheet-track-row">
                    <span className="si-sheet-track-label">
                      {isEnergy ? <Zap size={14} /> : <Layers size={14} />}{' '}
                      {isEnergy ? 'Energy each turn' : 'Cards each turn'}
                    </span>
                    {spaces.map((sp, i) => (
                      <div
                        key={i}
                        className={`si-sheet-space ${i >= revealed ? 'covered' : ''}`}
                        title={`${trackBenefit(sp, track)}${i < revealed ? '' : ', still covered'}`}
                      >
                        <span>{sp.value}</span>
                        {sp.element && <ElementIcon element={sp.element} size={13} />}
                        {sp.anyElement && <Sparkles size={13} aria-label="any element" />}
                        {sp.reclaimOne && <RefreshCw size={12} aria-label="take back 1 card" />}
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
                        {selected && <Check size={14} />} Take it from this row
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {spiritInnates(player.spiritId).map((innate) => {
            const { canUse, label, speed } = innateCommand(state, player, innate, readOnly);
            return <div key={innate.id}>
              <div className="si-sheet-section-title">
                <span>
                  {speed === 'fast' ? <Bird size={16} color="#c74a22" /> : <Turtle size={16} color="#2869a8" />}
                  Innate power: {innate.name}
                </span>
                <small>{speed === 'fast' ? 'Fast' : 'Slow'}. {innate.target.targetDescription}</small>
              </div>
              {rangeOrigin(innate.target, player.spiritId) && <p className="si-sheet-note">{rangeOrigin(innate.target, player.spiritId)}</p>}
              <ol className="si-sheet-innate-tiers">
                {innate.tiers.map((tier) => {
                  const met = meetsElementThreshold(elements, tier.elements);
                  return (
                    <li key={tier.tierIndex} className={met ? 'met' : ''}>
                      <span className="is-cost">
                        {Object.entries(tier.elements).map(([el, cnt]) => (
                          <ElementIcon key={el} element={el as ElementType} size={17} count={cnt} />
                        ))}
                      </span>
                      <span>{tier.description}</span>
                      {met && <Check size={16} color="#2d7220" aria-label="You have them" />}
                    </li>
                  );
                })}
              </ol>
              {!readOnly && <button type="button" className={`si-steam-cta ${canUse ? 'emerald' : 'secondary'}`} disabled={!canUse}
                onClick={() => { onClose(); onBeginUsePower(player.id, 'innate', innate.id); }}>
                {label}
              </button>}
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
  const readOnly = controlledPlayerId !== null && controlledPlayerId !== player.id;
  const readyInnates = readOnly ? [] : spiritInnates(player.spiritId).filter((innate) => innateCommand(state, player, innate, false).canUse);
  const canReclaim =
    !readOnly &&
    state.phase === 'spirit_phase' &&
    !state.pending &&
    hasReclaimOneUnlocked(player) &&
    !player.reclaimOneUsedThisTurn &&
    player.discard.length > 0;

  return (
    <div className="si-hand-drawer" role="region" aria-label={`Cards of ${player.name}`}>
      <button type="button" className="si-hand-drawer-tab" onClick={onClose}>
        <ChevronDown size={16} /> Hide cards
      </button>

      <div className="si-hand-drawer-body">
        <div className="si-hand-drawer-header">
          <div className="si-hand-drawer-seats">
            {state.players.length > 1 && state.players.map((p, idx) => (
              <button key={p.id} type="button" aria-pressed={idx === state.activePlayerIndex} onClick={() => onSelectPlayer(idx)}>
                <i style={{ background: p.color }} />{p.name}
              </button>
            ))}
          </div>
          <span className="si-hand-drawer-readout">
            <img src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.energy} alt="" />{player.energy} Energy
            <Layers size={15} />{cardPlaysUsed(player)} of {count(getMaxCardPlays(player), 'card')} played
          </span>
          {canReclaim && (
            <button type="button" className="si-steam-cta secondary emerald" onClick={() => onReclaimOne(player.id)}>
              <RefreshCw size={14} /> Take back 1 used card
            </button>
          )}
          <button type="button" className="si-steam-cta secondary" onClick={() => onOpenSheet(state.activePlayerIndex)}>
            Spirit board <kbd className="si-kbd">B</kbd>
          </button>
        </div>

        <PowerHand
          state={state}
          player={player}
          readOnly={readOnly}
          onUseInnate={readyInnates.length === 1 ? () => onBeginUsePower(player.id, 'innate', readyInnates[0].id) : undefined}
          onToggle={(cid) => onTogglePlayCard(player.id, cid)}
          onResolve={(cid) => onBeginUsePower(player.id, 'card', cid)}
          onZoomCard={onZoomCard}
        />
      </div>
    </div>
  );
};
