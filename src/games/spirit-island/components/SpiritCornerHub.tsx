import React, { useState } from 'react';
import {
  Bird,
  Check,
  Layers,
  Minus,
  MoveHorizontal,
  RefreshCw,
  Turtle,
  ZoomIn,
} from 'lucide-react';
import {
  cardPlaysUsed, getMaxCardPlays,
  getMaxEnergyPerTurn,
  getPlayerElements,
  meetsElementThreshold,
  unsetAnyElements,
} from '../engine/coreOps';
import { getPowerAvailability } from '../engine/gameEngine';
import { ALL_POWERS } from '../engine/powers';
import { spiritInnates, SPIRITS } from '../engine/spirits';
import { ALL_ELEMENTS, type GameState, type PlayerState } from '../engine/types';
import { powerRangeLabel, powerTargetLabel } from '../powerPresentation';
import { cardAtTable, growthStepLabel } from '../tableRules';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { workshopCardArt } from '../workshopArt';
import { ElementIcon } from './ElementIcon';
import { SpiritCardArt } from './SpiritCardArt';
import { SpiritPortrait } from './SpiritPortrait';

export type CornerPos = 'pos-solo' | 'pos-tl' | 'pos-tr' | 'pos-bl' | 'pos-br';

export function cornerPositionsFor(count: number): CornerPos[] {
  if (count <= 1) return ['pos-solo'];
  if (count === 2) return ['pos-tl', 'pos-br'];
  if (count === 3) return ['pos-tl', 'pos-tr', 'pos-bl'];
  return ['pos-tl', 'pos-tr', 'pos-bl', 'pos-br'];
}

interface SpiritCornerHubProps {
  state: GameState;
  player: PlayerState;
  playerIndex: number;
  position: CornerPos;
  isActive: boolean;
  /** True when this spirit's hand drawer is currently open. */
  handOpen?: boolean;
  readOnly: boolean;
  onOpenSheet: (playerIndex: number) => void;
  onOpenHand: (playerIndex: number) => void;
  onChooseGrowth: (playerId: string, growthId: string) => void;
  onTogglePlayCard: (playerId: string, cardId: string) => void;
  onToggleReady: (playerId: string) => void;
  onBeginUsePower: (playerId: string, kind: 'card' | 'innate', powerId: string) => void;
  onZoomPower: (playerId: string, cardId: string) => void;
  onAnyElement: (playerId: string) => void;
  setupClassName?: string;
  setupStyle?: React.CSSProperties;
}

export const SpiritCornerHub: React.FC<SpiritCornerHubProps> = ({
  state,
  player,
  playerIndex,
  position,
  isActive,
  handOpen = false,
  readOnly,
  onOpenSheet,
  onOpenHand,
  onChooseGrowth,
  onTogglePlayCard,
  onToggleReady,
  onBeginUsePower,
  onZoomPower,
  onAnyElement,
  setupClassName,
  setupStyle,
}) => {
  const [growthCollapsed, setGrowthCollapsed] = useState(false);
  const spirit = SPIRITS[player.spiritId];
  const elements = getPlayerElements(player);
  const income = getMaxEnergyPerTurn(player);
  const maxPlays = getMaxCardPlays(player);
  const playsRemaining = Math.max(0, maxPlays - cardPlaysUsed(player));
  const spiritPhase = state.phase === 'spirit_phase';
  const powersPhase = state.phase === 'fast_powers' || state.phase === 'slow_powers';

  const anyElements = unsetAnyElements(player);

  const showGrowthCard =
    spiritPhase && !player.growthDone && !readOnly && !state.pending && !growthCollapsed;

  return (
    <div
      className={`si-corner-hub ${position}${setupClassName ? ` ${setupClassName}` : ''}`}
      style={{ '--spirit-color': player.color, ...setupStyle } as React.CSSProperties}
      aria-label={`${player.name} (${spirit.name})`}
    >
      {/* Circular Spirit Portrait Medallion (clean perimeter with zero icon collisions) */}
      <div className="si-medallion-shell">
        <button
          type="button"
          className={`si-medallion-disc ${isActive ? 'is-active' : ''}`}
          onClick={() => onOpenSheet(playerIndex)}
          title={`${player.name} — ${spirit.name} (click to open Spirit Board & Hand)`}
        >
          <SpiritPortrait id={spirit.id} />
          <span className="si-medallion-name">
            {player.name} · {spirit.id === 'green' ? 'Green' : spirit.name.split(' ')[0]}
          </span>
        </button>

        {/* Energy & Income Coins */}
        <div className="si-coin-stack">
          <span className="si-energy-coin" title={`${player.energy} Energy available`}>
            <img
              src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.energy}
              alt=""
              className="si-energy-coin-art"
            />
            <span>{player.energy}</span>
          </span>
          <span className="si-income-coin" title={`+${income} Energy per turn`}>
            +{income}
          </span>
        </div>

        {/* Plays Left & Cards in Hand Mini Badges */}
        <div className="si-card-counters">
          <span
            className="si-mini-card-pill plays"
            title={`${playsRemaining} of ${maxPlays} card plays remaining`}
          >
            {playsRemaining}
          </span>
          <span
            className="si-mini-card-pill"
            title={`${player.hand.length} cards in hand`}
          >
            {player.hand.length}
          </span>
        </div>

        {/* Mini Presence Track Dots */}
        <div
          className="si-mini-tracks"
          title={`Energy track: ${player.energyTrackRevealed}/${spirit.energyTrack.length} • Plays track: ${player.playsTrackRevealed}/${spirit.playsTrack.length}`}
        >
          <div className="si-mini-track-row">
            {spirit.energyTrack.map((_, i) => (
              <span
                key={`e-${i}`}
                className={`si-mini-dot ${i >= player.energyTrackRevealed ? 'covered' : ''}`}
              />
            ))}
          </div>
          <div className="si-mini-track-row">
            {spirit.playsTrack.map((_, i) => (
              <span
                key={`p-${i}`}
                className={`si-mini-dot ${i >= player.playsTrackRevealed ? 'covered' : ''}`}
              />
            ))}
          </div>
        </div>

        {/* Spirit Phase Ready Chip */}
        {spiritPhase && player.growthDone && (
          <button
            type="button"
            className={`si-ready-chip ${player.readyForNextPhase ? '' : 'pending'}`}
            disabled={readOnly || Boolean(state.pending)}
            onClick={() => !readOnly && onToggleReady(player.id)}
            title={
              player.readyForNextPhase
                ? 'Ready for Fast Powers (click to unready)'
                : 'Click when finished playing cards'
            }
          >
            {player.readyForNextPhase ? '✓ Ready' : 'Playing...'}
          </button>
        )}
      </div>

      {/* Right/Left Body Stack: Clean Aligned 8-Element Strip + Growth / Played Cards / Innate */}
      <div className="si-corner-body">
        <div className="si-element-bar" aria-label={`${player.name} gathered elements`}>
          {ALL_ELEMENTS.map((el) => {
            const count = elements[el];
            return (
              <div
                key={el}
                className={`si-bar-el ${count > 0 ? 'active' : 'inactive'}`}
                title={`${el}: ${count}`}
              >
                <ElementIcon element={el} size={15} />
                {count > 0 && <span className="si-orbit-count">{count}</span>}
              </div>
            );
          })}
        </div>

        {(anyElements > 0 || player.drowned) && (
          <div className="si-corner-extras">
            {anyElements > 0 && !readOnly && (
              <button type="button" className="si-steam-cta emerald" disabled={Boolean(state.pending)} onClick={() => onAnyElement(player.id)}
                title="Your Presence track gives 1 Element of your choice each turn">
                Choose any Element
              </button>
            )}
            {player.drowned ? <span title={`Every ${state.players.length} Health of drowned Invaders gives 1 Energy`}>
              Drowned {player.drowned}/{state.players.length} Health
            </span> : null}
          </div>
        )}

        {/* Floating Tray Beside Medallion: Growth Panel OR Played Cards + Innate Power */}
        <div className="si-corner-tray">
        {/* Spirit Phase: Inline Floating Parchment Growth Picker (si_2.jpg!) */}
        {showGrowthCard && (
          <div className="si-growth-float">
            <div className="si-growth-float-head">
              <span>GROWTH (PICK ONE)</span>
              <button
                type="button"
                className="si-medallion-expand"
                style={{ position: 'static', width: 20, height: 20 }}
                onClick={() => setGrowthCollapsed(true)}
                title="Minimize Growth options"
              >
                <Minus size={12} />
              </button>
            </div>
            <div className="si-growth-float-row" data-options={spirit.growthOptions.length}>
              {spirit.growthOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="si-growth-tile"
                  disabled={Boolean(player.chosenGrowthId || state.pending)}
                  onClick={() => onChooseGrowth(player.id, opt.id)}
                  title={opt.description}
                >
                  <strong>{opt.label}</strong>
                  <div className="si-growth-tile-actions">
                    {opt.actions.map((act, ai) => {
                      if (act.type === 'reclaim_all') {
                        return (
                          <span key={ai} className="si-growth-chip">
                            <RefreshCw size={10} /> Reclaim
                          </span>
                        );
                      }
                      if (act.type === 'gain_power') {
                        return (
                          <span key={ai} className="si-growth-chip">
                            <Layers size={10} /> +1 Power
                          </span>
                        );
                      }
                      if (act.type === 'gain_energy') {
                        return (
                          <span key={ai} className="si-growth-chip">
                            <img src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.energy} alt="" className="si-growth-tok" /> +{act.amount}
                          </span>
                        );
                      }
                      return (
                        <span key={ai} className="si-growth-chip">
                          {act.type === 'reclaim_one'
                            ? <RefreshCw size={10} />
                            : <img src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.presence} alt="" className="si-growth-tok" />}{' '}
                          {act.type === 'add_presence' && !act.into ? `+Pres (R${act.range})` : growthStepLabel(act)}
                        </span>
                      );
                    })}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Collapsed Growth Restore Pill */}
        {spiritPhase && !player.growthDone && !readOnly && growthCollapsed && (
          <button
            type="button"
            className="si-steam-cta secondary"
            onClick={() => setGrowthCollapsed(false)}
          >
            Choose Growth
          </button>
        )}

        {/* Played Power Cards (Visible for ALL Teammates simultaneously — si_0.jpg!) */}
        {!showGrowthCard &&
          player.played.map((cardId) => {
            const card = ALL_POWERS[cardId] && cardAtTable(state, ALL_POWERS[cardId]);
            if (!card) return null;
            const avail = getPowerAvailability(state, player, 'card', cardId);
            const speed = avail.usesSlowAsFast ? 'fast' : card.speed;
            const resolved = player.resolvedPowers.includes(cardId);
            const ready = !readOnly && powersPhase && avail.canUse;
            const canUnplay = !readOnly && spiritPhase && !state.pending && !player.readyForNextPhase;
            const artUrl = workshopCardArt(card.name) ?? card.imageUrl;

            return (
              <div
                key={cardId}
                className={`si-table-power speed-${speed} ${ready ? 'ready' : ''} ${
                  resolved ? 'used' : ''
                } ${powersPhase && !ready && !resolved ? 'off-speed' : ''}`}
              >
                <button
                  type="button"
                  className="si-table-power-hit"
                  onClick={() => {
                    if (ready) onBeginUsePower(player.id, 'card', cardId);
                    else if (canUnplay) onTogglePlayCard(player.id, cardId);
                    else onZoomPower(player.id, cardId);
                  }}
                  title={`${card.name} (${card.cost} Energy, ${speed}) — ${card.description}${
                    ready ? ' — Click to use!' : canUnplay ? ' — Click to return to hand' : ''
                  }`}
                  aria-label={`${card.name} (${card.cost} Energy, ${speed})${
                    ready ? ' — Use power' : canUnplay ? ' — Return to hand' : ' — Inspect'
                  }`}
                >
                  <span className={`si-tp-cost ${speed}`}>{card.cost}</span>
                  <div className="si-tp-head">{card.name}</div>
                  <div className="si-tp-art">
                    {!artUrl && card.spiritId && <SpiritCardArt id={card.spiritId} />}
                    {artUrl && (
                      <svg viewBox="161 148 496 302" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                        <image href={artUrl} width="700" height="980" preserveAspectRatio="none" />
                      </svg>
                    )}
                    <div className="si-tp-elems">
                      {card.elements.map((el, ei) => (
                        <ElementIcon key={`${el}-${ei}`} element={el} size={10} />
                      ))}
                    </div>
                  </div>
                  <div className="si-tp-foot">
                    <span>
                      <MoveHorizontal size={10} style={{ verticalAlign: '-1px' }} />{' '}
                      {powerRangeLabel(card.target)}
                    </span>
                    <span>{resolved ? <Check size={11} color="#2c7a20" /> : powerTargetLabel(card.target)}</span>
                  </div>
                </button>
                <button
                  type="button"
                  className="si-tp-zoom"
                  onClick={(e) => {
                    e.stopPropagation();
                    onZoomPower(player.id, cardId);
                  }}
                  title={`Inspect ${card.name}`}
                  aria-label={`Inspect ${card.name}`}
                >
                  <ZoomIn size={11} />
                </button>
              </div>
            );
          })}

        {/* Circular Innate Power Medallion (Visible for ALL Teammates — si_0.jpg!) */}
        {!showGrowthCard && spiritInnates(player.spiritId).map((innate) => {
          const innateAvail = getPowerAvailability(state, player, 'innate', innate.id);
          const innateReady = !readOnly && innateAvail.canUse;
          const innateSpeed = innateAvail.usesSlowAsFast || state.scenario === 'blitz' ? 'fast' : innate.speed;
          const innateMetCount = innate.tiers.filter((t) => meetsElementThreshold(elements, t.elements)).length;
          return <button
            key={innate.id}
            type="button"
            className={`si-innate-orb speed-${innateSpeed} ${
              innateReady ? 'ready' : innateMetCount === 0 ? 'locked' : ''
            }`}
            onClick={() => {
              // Only the Spirit portrait opens the Spirit Board; the innate orb just uses the power.
              if (innateReady) onBeginUsePower(player.id, 'innate', innate.id);
            }}
            aria-disabled={!innateReady}
            title={`${innate.name} (${innateSpeed}) — ${
              innateReady
                ? 'Threshold met! Click to use innate power.'
                : `${innateMetCount}/${innate.tiers.length} tiers met`
            }`}
          >
            {innateSpeed === 'fast' ? (
              <Bird size={15} color="#c74a22" />
            ) : (
              <Turtle size={15} color="#2869a8" />
            )}
            <span className="si-innate-orb-range">
              {powerRangeLabel(innate.target)} · {powerTargetLabel(innate.target)}
            </span>
            <span className="si-innate-orb-name">{innate.name}</span>
            <div className="si-innate-tier-dots">
              {innate.tiers.map((t) => (
                <span
                  key={t.tierIndex}
                  className={`si-innate-tier-dot ${
                    meetsElementThreshold(elements, t.elements) ? 'met' : ''
                  }`}
                />
              ))}
            </div>
          </button>;
        })}

        {/* Quick Hand Trigger during Spirit Phase after Growth */}
        {spiritPhase && player.growthDone && !readOnly && (
          <button
            type="button"
            className="si-steam-cta secondary"
            onClick={() => onOpenHand(playerIndex)}
            aria-pressed={handOpen}
            title={handOpen ? 'Hide your Power Cards hand (H)' : 'Open your Power Cards hand (H)'}
          >
            <Layers size={13} /> {handOpen ? 'Hide Hand' : `Hand (${player.hand.length})`}
          </button>
        )}
        </div>
      </div>
    </div>
  );
};
