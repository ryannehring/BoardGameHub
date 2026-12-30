import React, { useState } from 'react';
import {
  Bird,
  Check,
  ChevronUp,
  Layers,
  MoveHorizontal,
  Play,
  Sprout,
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
import { ALL_POWERS } from '../engine/powers';
import { spiritInnates, SPIRITS } from '../engine/spirits';
import { ALL_ELEMENTS, type GameState, type PlayerState } from '../engine/types';
import { handCardCommand, innateCommand, powerRangeLabel, powerTargetLabel } from '../powerPresentation';
import { cardAtTable } from '../tableRules';
import { count } from '../tableTalk';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { workshopCardArt } from '../workshopArt';
import { ElementIcon } from './ElementIcon';
import { GrowthPicker } from './GrowthPicker';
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
  /** The ways to grow lie open. On a shared device only for one spirit at a time. */
  mayGrow: boolean;
  readOnly: boolean;
  onActivate: (playerIndex: number) => void;
  onOpenSheet: (playerIndex: number) => void;
  onOpenHand: (playerIndex: number) => void;
  onChooseGrowth: (playerId: string, growthId: string) => void;
  onTogglePlayCard: (playerId: string, cardId: string) => void;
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
  mayGrow,
  readOnly,
  onActivate,
  onOpenSheet,
  onOpenHand,
  onChooseGrowth,
  onTogglePlayCard,
  onBeginUsePower,
  onZoomPower,
  onAnyElement,
  setupClassName,
  setupStyle,
}) => {
  const [growthCollapsed, setGrowthCollapsed] = useState(false);
  const spirit = SPIRITS[player.spiritId];
  const elements = getPlayerElements(player);
  const shownElements = ALL_ELEMENTS.filter((el) => elements[el] > 0);
  const income = getMaxEnergyPerTurn(player);
  const maxPlays = getMaxCardPlays(player);
  const playsRemaining = Math.max(0, maxPlays - cardPlaysUsed(player));
  const spiritPhase = state.phase === 'spirit_phase';
  const anyElements = unsetAnyElements(player);
  const growing = spiritPhase && !player.growthDone && !readOnly;
  const showGrowthCard = growing && mayGrow && !growthCollapsed;

  return (
    <div
      className={`si-corner-hub ${position}${setupClassName ? ` ${setupClassName}` : ''}`}
      style={{ '--spirit-color': player.color, ...setupStyle } as React.CSSProperties}
      aria-label={`${player.name} (${spirit.name})`}
    >
      <div className="si-medallion-shell">
        <button
          type="button"
          className={`si-medallion-disc ${isActive ? 'is-active' : ''}`}
          onClick={() => onOpenSheet(playerIndex)}
          title={`${player.name}: ${spirit.name}. Click for the spirit board and the cards.`}
        >
          <SpiritPortrait id={spirit.id} />
          <span className="si-medallion-name">
            {player.name}<small>{spirit.id}</small>
          </span>
        </button>

        {/* Energy & Income Coins */}
        <div className="si-coin-stack">
          <span className="si-energy-coin" title={`${player.energy} Energy to pay for cards`}>
            <img
              src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.energy}
              alt=""
              className="si-energy-coin-art"
            />
            <span>{player.energy}</span>
          </span>
          <span className="si-income-coin" title={`${income} more Energy each turn`}>
            +{income}
          </span>
        </div>

        {/* Cards still to play, and cards in hand */}
        <div className="si-card-counters">
          <span
            className="si-mini-card-pill plays"
            title={`${count(playsRemaining, 'card')} still to play this turn, of ${maxPlays}`}
          >
            <Play size={10} />{playsRemaining}
          </span>
          <span
            className="si-mini-card-pill"
            title={`${count(player.hand.length, 'card')} in hand`}
          >
            <Layers size={10} />{player.hand.length}
          </span>
        </div>

        <div
          className="si-mini-tracks"
          title={`Presence that waits on the spirit board: ${spirit.energyTrack.length - player.energyTrackRevealed} in the row for Energy, ${spirit.playsTrack.length - player.playsTrackRevealed} in the row for cards`}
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

        {spiritPhase && (
          <span className={`si-ready-chip ${player.readyForNextPhase ? '' : 'pending'}`}>
            {player.readyForNextPhase ? <><Check size={12} /> Ready</> : player.growthDone ? 'Playing cards' : 'Growing'}
          </span>
        )}
      </div>

      <div className="si-corner-body">
        {shownElements.length > 0 && <div className="si-element-bar" aria-label={`Elements of ${player.name}`}>
          {shownElements.map((el) => (
            <div key={el} className="si-bar-el" title={`${elements[el]} ${el}`}>
              <ElementIcon element={el} size={18} />
              <span className="si-orbit-count">{elements[el]}</span>
            </div>
          ))}
        </div>}

        {(anyElements > 0 || player.drowned) && (
          <div className="si-corner-extras">
            {anyElements > 0 && !readOnly && (
              <button type="button" className="si-steam-cta emerald" disabled={Boolean(state.pending)} onClick={() => onAnyElement(player.id)}
                title="Your spirit board gives you 1 element of your choice each turn">
                Choose an element
              </button>
            )}
            {player.drowned ? <span title={`Every ${state.players.length} health of drowned Invaders gives 1 Energy`}>
              Drowned: {player.drowned} of {state.players.length} health
            </span> : null}
          </div>
        )}

        {/* Beside the medallion: the ways to grow, or the played cards and the innate powers */}
        <div className="si-corner-tray">
        {showGrowthCard && (
          <div className="si-growth-float">
            <GrowthPicker state={state} player={player} readOnly={readOnly} onChoose={id => onChooseGrowth(player.id, id)} title="Choose how to grow">
              <button type="button" className="is-fold" onClick={() => setGrowthCollapsed(true)} aria-label="Hide the ways to grow" title="Hide this, to see more of the island">
                <ChevronUp size={18} />
              </button>
            </GrowthPicker>
          </div>
        )}
        {growing && !showGrowthCard && (
          <button type="button" className="si-steam-cta secondary" onClick={() => { setGrowthCollapsed(false); onActivate(playerIndex); }}>
            <Sprout size={14} /> Choose how to grow
          </button>
        )}

        {/* Played cards, also those of the others */}
        {!showGrowthCard &&
          player.played.map((cardId) => {
            const card = ALL_POWERS[cardId] && cardAtTable(state, ALL_POWERS[cardId]);
            if (!card) return null;
            const command = handCardCommand(state, player, card, readOnly);
            const speed = command.usesSlowAsFast ? 'fast' : card.speed;
            const resolved = player.resolvedPowers.includes(cardId);
            const artUrl = workshopCardArt(card.name) ?? card.imageUrl;

            return (
              <div
                key={cardId}
                className={`si-table-power speed-${speed} ${command.kind === 'resolve' ? 'ready' : ''} ${resolved && !command.kind ? 'used' : ''}`}
              >
                <button
                  type="button"
                  className="si-table-power-hit"
                  onClick={() => {
                    if (command.kind === 'resolve') onBeginUsePower(player.id, 'card', cardId);
                    else if (command.kind) onTogglePlayCard(player.id, cardId);
                    else onZoomPower(player.id, cardId);
                  }}
                  title={card.description}
                  aria-label={`${command.kind ? command.label : 'Read'}: ${card.name}, ${card.cost} Energy, ${speed}`}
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
                        <ElementIcon key={`${el}-${ei}`} element={el} size={12} />
                      ))}
                    </div>
                  </div>
                  <div className="si-tp-foot" data-kind={command.kind}>
                    {readOnly
                      ? resolved ? <><Check size={12} />Used</> : <><MoveHorizontal size={11} />{powerRangeLabel(card.target)}<span>{powerTargetLabel(card.target)}</span></>
                      : command.label}
                  </div>
                </button>
                <button
                  type="button"
                  className="si-tp-zoom"
                  onClick={() => onZoomPower(player.id, cardId)}
                  title={`Read ${card.name}`}
                  aria-label={`Read ${card.name}`}
                >
                  <ZoomIn size={13} />
                </button>
              </div>
            );
          })}

        {/* Innate powers. Only the portrait opens the spirit board: this button uses the power, or says why it cannot. */}
        {!showGrowthCard && spiritInnates(player.spiritId).map((innate) => {
          const { canUse, label, speed } = innateCommand(state, player, innate, readOnly);
          const met = innate.tiers.filter((tier) => meetsElementThreshold(elements, tier.elements)).length;
          // The island needs the room, so what the others cannot use yet stays on their spirit boards.
          if (!met && !isActive) return null;
          return <button
            key={innate.id}
            type="button"
            className={`si-innate-orb speed-${speed} ${canUse ? 'ready' : met === 0 ? 'locked' : ''}`}
            onClick={() => { if (canUse) onBeginUsePower(player.id, 'innate', innate.id); }}
            aria-disabled={!canUse}
            title={`${innate.name}: ${met} of ${innate.tiers.length} lines work with these elements. The spirit board shows them all.`}
          >
            {speed === 'fast' ? <Bird size={16} color="#c74a22" /> : <Turtle size={16} color="#2869a8" />}
            <span className="si-innate-orb-name">{innate.name}</span>
            <span className="si-innate-tier-dots">
              {innate.tiers.map((tier) => (
                <span key={tier.tierIndex} className={`si-innate-tier-dot ${meetsElementThreshold(elements, tier.elements) ? 'met' : ''}`} />
              ))}
            </span>
            {!readOnly && <span className="si-innate-orb-say">{label}</span>}
          </button>;
        })}

        {spiritPhase && player.growthDone && !readOnly && !handOpen && (
          <button
            type="button"
            className="si-steam-cta secondary"
            onClick={() => onOpenHand(playerIndex)}
            title="Show the cards in hand. Shortcut: H"
          >
            <Layers size={14} /> Cards ({player.hand.length})
          </button>
        )}
        </div>
      </div>
    </div>
  );
};
