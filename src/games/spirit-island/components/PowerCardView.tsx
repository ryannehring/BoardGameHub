import { useId, useState } from 'react';
import {
  ArrowRight, Bird, Check, Crosshair, Layers, LockKeyhole,
  Mountain, MoveHorizontal, Repeat2, Sun, Trees, Turtle, Undo2, UsersRound, Waves, ZoomIn,
} from 'lucide-react';
import type { ElementType, PowerCardDef } from '../engine/types';
import { powerRangeLabel, powerTargetLabel } from '../powerPresentation';
import { workshopCardArt } from '../workshopArt';
import { ElementIcon } from './ElementIcon';
import { SpiritCardArt } from './SpiritCardArt';
import './powerCard.css';

export type PowerHandVisualState = 'playable' | 'selected' | 'ready' | 'dimmed' | 'resolved' | 'discard';

interface PowerCardViewProps {
  card: PowerCardDef;
  isPlayed?: boolean;
  isResolved?: boolean;
  canUseNow?: boolean;
  usesSlowAsFast?: boolean;
  isRepeat?: boolean;
  thresholdMet?: boolean;
  disabled?: boolean;
  unaffordable?: boolean;
  handState?: PowerHandVisualState;
  actionLabel?: string;
  /** Picked in a choice that still has to be confirmed. */
  chosen?: boolean;
  onClick?: () => void;
  onZoom?: () => void;
  compact?: boolean;
}

export function PowerCardView({
  card, isPlayed, isResolved, canUseNow, usesSlowAsFast, isRepeat, thresholdMet,
  disabled, unaffordable, handState, actionLabel, chosen, onClick, onZoom, compact = false,
}: PowerCardViewProps) {
  const [failedArt, setFailedArt] = useState<string>();
  const rulesId = useId();
  const imageUrl = workshopCardArt(card.name) ?? card.imageUrl;
  const speed = usesSlowAsFast ? 'fast' : card.speed;
  const SpeedIcon = speed === 'fast' ? Bird : Turtle;
  const TargetIcon = card.target.targetType === 'land' ? Crosshair : UsersRound;
  const OriginIcon = card.target.fromTerrain && { jungle: Trees, mountain: Mountain, sands: Sun, wetlands: Waves }[card.target.fromTerrain];
  const actionable = Boolean(onClick && !disabled);
  const ActionIcon = chosen ? Check : !actionable ? (isResolved ? Check : LockKeyhole)
    : isRepeat ? Repeat2 : isPlayed && !canUseNow ? Undo2 : ArrowRight;

  const face = (
    <>
      <span className="si-power-heading">
        <span className="si-power-cost" data-speed={card.speed} title={`${card.cost} Energy`}>
          {card.cost}
        </span>
        <span className="si-power-name">{card.name}</span>
      </span>
      <span className="si-power-painting">
        <span className="si-power-elements" aria-hidden="true">
          {card.elements.map((element, index) => (
            <ElementIcon key={`${element}-${index}`} element={element} size={16} />
          ))}
        </span>
        <span className="si-power-illustration">
          {imageUrl && failedArt !== imageUrl ? (
            // Workshop fronts share this illustration window inside their printed borders.
            <svg className="si-power-art-crop" viewBox="161 148 496 302" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
              <image href={imageUrl} width="700" height="980" preserveAspectRatio="none" onError={() => setFailedArt(imageUrl)} />
            </svg>
          ) : card.spiritId ? <SpiritCardArt className="si-power-art-crop" id={card.spiritId} /> : (
            <Layers size={32} aria-hidden="true" />
          )}
          {onZoom && <ZoomIn className="si-power-zoom" size={16} aria-hidden="true" />}
          {card.deck === 'major' && <span className="si-power-deck">Major</span>}
        </span>
      </span>
      <span className="si-power-targeting" title={card.target.targetDescription}>
        <span className="si-power-speed" data-speed={speed} title={usesSlowAsFast ? 'Slow Power used as Fast' : undefined}>
          <SpeedIcon size={14} aria-hidden="true" />{speed === 'fast' ? 'Fast' : 'Slow'}{usesSlowAsFast && '*'}
        </span>
        <span className="si-power-range">
          {card.target.fromSacredSite && <span className="si-power-site" role="img" aria-label="From a Sacred Site" />}
          {OriginIcon && <OriginIcon size={12} aria-label={`From ${card.target.fromTerrain} Presence`} />}
          <MoveHorizontal size={13} aria-hidden="true" />{powerRangeLabel(card.target)}
        </span>
        <span className="si-power-target"><TargetIcon size={12} aria-hidden="true" />{powerTargetLabel(card.target)}</span>
      </span>
      <span className="si-power-paper">
        <span className="si-power-text">{card.description}</span>
        {card.threshold && (!compact || thresholdMet) && (
          <span className="si-power-threshold" data-met={Boolean(thresholdMet)}>
            <span className="si-power-threshold-elements">
              {thresholdMet && <Check size={12} />}
              {Object.entries(card.threshold.elements).map(([element, count]) => (
                <ElementIcon key={element} element={element as ElementType} size={12} count={count} />
              ))}
              {thresholdMet && 'You have these'}
            </span>
            {!compact && card.threshold.description}
          </span>
        )}
      </span>
    </>
  );

  return (
    <article
      className="si-power-card"
      data-compact={compact}
      data-available={actionable}
      data-played={Boolean(isPlayed)}
      data-resolved={Boolean(isResolved)}
      data-can-use={Boolean(canUseNow)}
      data-unaffordable={unaffordable || undefined}
      data-hand-state={handState}
      data-speed={speed}
      data-deck={card.deck}
      data-card-id={card.id}
      data-chosen={chosen || undefined}
    >
      {onZoom ? (
        <button type="button" className="si-power-face" aria-label={`Read ${card.name}`} aria-describedby={rulesId} onClick={onZoom}>
          {face}
        </button>
      ) : <div className="si-power-face">{face}</div>}
      <span className="si-tableau-sr" id={rulesId}>
        {card.cost} Energy. {speed} Power. Elements {card.elements.join(', ')}. {card.target.targetDescription}.
        {' '}{card.description} {card.threshold?.description}
      </span>
      {actionLabel && (
        <button type="button" className="si-power-action" disabled={!actionable} onClick={onClick}
          aria-label={`${actionLabel} · ${card.name}`} aria-pressed={chosen}>
          <ActionIcon size={13} aria-hidden="true" />{actionLabel}
        </button>
      )}
    </article>
  );
}
