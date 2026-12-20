import React, { useState } from 'react';
import {
  Coins,
  Crosshair,
  Heart,
  Shield,
  Sparkles,
  Star,
  Swords,
  Zap,
  ZoomIn,
} from 'lucide-react';
import { getBaseDef, getCardDef } from './data';
import { SWDB_CUTOUT_ASSETS } from './swdbCutoutAssets';

export function damageTokenFor(amount: number): string {
  if (amount >= 5) return SWDB_CUTOUT_ASSETS.tokens.damage5;
  if (amount >= 3) return SWDB_CUTOUT_ASSETS.tokens.damage3;
  return SWDB_CUTOUT_ASSETS.tokens.damage1;
}

export function resourceTokenFor(amount: number): string {
  return amount >= 5 ? SWDB_CUTOUT_ASSETS.tokens.resource5 : SWDB_CUTOUT_ASSETS.tokens.resource1;
}
import type {
  ActiveBaseState,
  BaseDef,
  CardAffiliation,
  CardDef,
  CardInstance,
  Faction,
  FactionId,
} from './types';
import { factionPlural } from './factions';

export const FactionEmblem: React.FC<{ affiliation: CardAffiliation; size?: number }> = ({
  affiliation,
  size = 16,
}) => {
  if (affiliation === 'empire') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="sw-emblem sw-emblem-empire">
        <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="12" cy="12" r="3.2" fill="currentColor" />
        {[0, 60, 120, 180, 240, 300].map((deg) => (
          <line
            key={deg}
            x1="12"
            y1="5.2"
            x2="12"
            y2="8.2"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            transform={`rotate(${deg} 12 12)`}
          />
        ))}
      </svg>
    );
  }
  if (affiliation === 'republic') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="sw-emblem sw-emblem-republic">
        <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="12" cy="12" r="2.6" fill="currentColor" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <path key={deg} d="M11 5.2 L13 5.2 L12.4 9.4 L11.6 9.4 Z" fill="currentColor" transform={`rotate(${deg} 12 12)`} />
        ))}
      </svg>
    );
  }
  if (affiliation === 'separatist') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="sw-emblem sw-emblem-separatist">
        <polygon points="12,2.2 20.5,7.1 20.5,16.9 12,21.8 3.5,16.9 3.5,7.1" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
        {[30, 90, 150, 210, 270, 330].map((deg) => (
          <line key={deg} x1="12" y1="3.6" x2="12" y2="7.6" stroke="currentColor" strokeWidth="1.6" transform={`rotate(${deg} 12 12)`} />
        ))}
      </svg>
    );
  }
  if (affiliation === 'mandalorian') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="sw-emblem sw-emblem-mandalorian">
        <path
          d="M12 2.5C7.4 2.5 5 5.6 5 10v6.2l2.6 3.3h3V14H9.2V9.6h5.6V14h-1.4v5.5h3l2.6-3.3V10c0-4.4-2.4-7.5-7-7.5Z"
          fill="currentColor"
        />
      </svg>
    );
  }
  if (affiliation === 'rebel') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="sw-emblem sw-emblem-rebel">
        <path
          d="M12 3.2L14 8.4L12 7.2L10 8.4L12 3.2Z M5.5 7.5C4.2 10.6 4.6 15.2 8.2 18.2C10.1 19.8 11.4 20.5 12 20.8C12.6 20.5 13.9 19.8 15.8 18.2C19.4 15.2 19.8 10.6 18.5 7.5C17.8 11.2 15.7 13.9 13.3 14.3L12 10.6L10.7 14.3C8.3 13.9 6.2 11.2 5.5 7.5Z"
          fill="currentColor"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="sw-emblem sw-emblem-neutral">
      <polygon
        points="12,2.5 20.5,12 12,21.5 3.5,12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <circle cx="12" cy="12" r="3" fill="currentColor" />
    </svg>
  );
};

export const PlanetOrb: React.FC<{ base: BaseDef; size?: number }> = ({ base, size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="sw-planet-orb">
    <defs>
      <radialGradient id={`planet-${base.id}`} cx="32%" cy="28%" r="72%">
        <stop offset="0%" stopColor={base.planetSecondary} />
        <stop offset="55%" stopColor={base.planetColor} />
        <stop offset="100%" stopColor="#090d16" />
      </radialGradient>
    </defs>
    <circle cx="24" cy="24" r="20" fill={`url(#planet-${base.id})`} />
    {base.id === 'base-death-star' ? (
      <>
        <line x1="4" y1="24" x2="44" y2="24" stroke="rgba(15,23,42,0.7)" strokeWidth="1.8" />
        <circle cx="18" cy="16" r="5" fill="rgba(15,23,42,0.55)" stroke="#4ade80" strokeWidth="1.1" />
        <circle cx="18" cy="16" r="1.6" fill="#4ade80" />
      </>
    ) : (
      <ellipse
        cx="24"
        cy="25"
        rx="22"
        ry="5.5"
        fill="none"
        stroke={base.planetSecondary}
        strokeOpacity="0.32"
        strokeWidth="1.4"
        transform="rotate(-14 24 25)"
      />
    )}
    <circle cx="24" cy="24" r="20" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
  </svg>
);

export interface ForceTrackBarProps {
  forceTrack: number;
  activeFaction: Faction;
  onInspectForce?: () => void;
  /** Factions played by the first (negative side) and second (positive side) seat */
  leftId?: FactionId;
  rightId?: FactionId;
}

/**
 * Slim Spirit-Island-style inline Force meter embedded inside the Top Flow Bar.
 */
export const CompactForceMeter: React.FC<ForceTrackBarProps> = ({
  forceTrack,
  activeFaction,
  onInspectForce,
  leftId = 'empire',
  rightId = 'rebel',
}) => {
  const nodes = [-3, -2, -1, 0, 1, 2, 3];
  const leftName = factionPlural(leftId);
  const rightName = factionPlural(rightId);
  const ownerShort =
    forceTrack < 0
      ? `${leftName}${forceTrack === -3 ? ' +1' : ''}`
      : forceTrack > 0
      ? `${rightName}${forceTrack === 3 ? ' +1' : ''}`
      : 'Balanced';
  const activeHasForce =
    (activeFaction === 'empire' && forceTrack < 0) ||
    (activeFaction === 'rebel' && forceTrack > 0);

  return (
    <button
      type="button"
      className={`sw-compact-force ${
        forceTrack < 0 ? 'is-empire' : forceTrack > 0 ? 'is-rebel' : 'is-neutral'
      } ${activeHasForce ? 'is-active-holder' : ''}`}
      onClick={onInspectForce}
      title={`Balance of the Force: ${
        forceTrack < 0
          ? `${leftName} (${Math.abs(forceTrack)}/3)${forceTrack === -3 ? ' · +1 Res/turn' : ''}`
          : forceTrack > 0
          ? `${rightName} (${forceTrack}/3)${forceTrack === 3 ? ' · +1 Res/turn' : ''}`
          : 'Balanced (0)'
      } — click for Force rules`}
      aria-label={`Balance of the Force: ${ownerShort}`}
    >
      <span className={`sw-cf-side is-empire ${forceTrack === -3 ? 'is-max' : ''}`}>
        <FactionEmblem affiliation={leftId} size={13} />
      </span>

      <span className="sw-cf-track" aria-hidden="true">
        <span className="sw-cf-rail">
          <span
            className="sw-force-rail-fill-empire"
            style={{ width: `${forceTrack < 0 ? (Math.abs(forceTrack) / 3) * 50 : 0}%` }}
          />
          <span
            className="sw-force-rail-fill-rebel"
            style={{ width: `${forceTrack > 0 ? (forceTrack / 3) * 50 : 0}%` }}
          />
        </span>
        {nodes.map((n) => {
          const isCurrent = forceTrack === n;
          const sideClass = n < 0 ? 'node-empire' : n > 0 ? 'node-rebel' : 'node-neutral';
          return (
            <span
              key={n}
              className={`sw-cf-node ${sideClass} ${isCurrent ? 'node-current' : ''}`}
            >
              {isCurrent ? (
                <img
                  src={SWDB_CUTOUT_ASSETS.tokens.forceMarker}
                  alt=""
                  className="sw-force-marker-sprite"
                />
              ) : n === -3 || n === 3 ? (
                '+1'
              ) : n === 0 ? (
                '0'
              ) : (
                Math.abs(n)
              )}
            </span>
          );
        })}
      </span>

      <span className={`sw-cf-side is-rebel ${forceTrack === 3 ? 'is-max' : ''}`}>
        <FactionEmblem affiliation={rightId} size={13} />
      </span>

      <span
        className={`sw-cf-owner-badge ${
          forceTrack < 0 ? 'is-empire' : forceTrack > 0 ? 'is-rebel' : 'is-neutral'
        }`}
      >
        <Sparkles size={10} />
        {ownerShort}
      </span>
    </button>
  );
};

export const ForceTrackBar: React.FC<ForceTrackBarProps> = ({
  forceTrack,
  activeFaction,
  leftId = 'empire',
  rightId = 'rebel',
}) => {
  const nodes = [-3, -2, -1, 0, 1, 2, 3];
  const leftName = factionPlural(leftId);
  const rightName = factionPlural(rightId);
  const ownerLabel =
    forceTrack < 0
      ? `${leftName} ${leftName.endsWith('s') ? 'hold' : 'holds'} the Force${forceTrack === -3 ? ' (+1 Res/turn)' : ''}`
      : forceTrack > 0
      ? `${rightName} ${rightName.endsWith('s') ? 'hold' : 'holds'} the Force${forceTrack === 3 ? ' (+1 Res/turn)' : ''}`
      : 'Force is Balanced';

  return (
    <div className="sw-force-bar">
      <div className="sw-force-side sw-force-side-empire">
        <FactionEmblem affiliation={leftId} size={16} />
        <span>{leftName.toUpperCase()}</span>
        <span className={`sw-force-bonus-tag ${forceTrack === -3 ? 'active' : ''}`}>+1 RES</span>
      </div>

      <div className="sw-force-track" role="img" aria-label={`Balance of the Force: ${ownerLabel}`}>
        <div className="sw-force-rail">
          <div
            className="sw-force-rail-fill-empire"
            style={{ width: `${forceTrack < 0 ? (Math.abs(forceTrack) / 3) * 50 : 0}%` }}
          />
          <div
            className="sw-force-rail-fill-rebel"
            style={{ width: `${forceTrack > 0 ? (forceTrack / 3) * 50 : 0}%` }}
          />
        </div>
        {nodes.map((n) => {
          const isCurrent = forceTrack === n;
          const sideClass = n < 0 ? 'node-empire' : n > 0 ? 'node-rebel' : 'node-neutral';
          const isEdge = n === -3 || n === 3;
          return (
            <div
              key={n}
              className={`sw-force-node ${sideClass} ${isEdge ? 'node-edge' : ''} ${
                isCurrent ? 'node-current' : ''
              }`}
              title={
                n === -3
                  ? `${leftName} Max Force (+1 Res at start of turn)`
                  : n === 3
                  ? `${rightName} Max Force (+1 Res at start of turn)`
                  : n === 0
                  ? 'Balanced (Neither side holds the Force)'
                  : n < 0
                  ? `${leftName} Force ${Math.abs(n)}`
                  : `${rightName} Force ${n}`
              }
            >
              {isCurrent ? (
                <img
                  src={SWDB_CUTOUT_ASSETS.tokens.forceMarker}
                  alt=""
                  className="sw-force-marker-sprite is-lg"
                />
              ) : isEdge ? (
                '+1'
              ) : n === 0 ? (
                '0'
              ) : (
                Math.abs(n)
              )}
            </div>
          );
        })}
      </div>

      <div className="sw-force-side sw-force-side-rebel">
        <span className={`sw-force-bonus-tag ${forceTrack === 3 ? 'active' : ''}`}>+1 RES</span>
        <span>{rightName.toUpperCase()}</span>
        <FactionEmblem affiliation={rightId} size={16} />
      </div>

      <div
        className={`sw-force-status-pill ${
          forceTrack < 0 ? 'is-empire' : forceTrack > 0 ? 'is-rebel' : 'is-neutral'
        } ${
          (activeFaction === 'empire' && forceTrack < 0) ||
          (activeFaction === 'rebel' && forceTrack > 0)
            ? 'is-active-holder'
            : ''
        }`}
      >
        <Sparkles size={12} />
        <span>{ownerLabel}</span>
      </div>
    </div>
  );
};

export interface DeckCardViewProps {
  def?: CardDef;
  instance?: CardInstance;
  variant: 'galaxy' | 'hand' | 'play' | 'ship' | 'enemy-ship' | 'compact';
  effectiveCost?: number;
  effectiveAttack?: number;
  selected?: boolean;
  sidewaysNeutral?: boolean;
  canBuy?: boolean;
  canAttackRow?: boolean;
  canAttackShip?: boolean;
  attackVerb?: string;
  damagePreview?: string;
  hitFlash?: boolean;
  abilityLabel?: string;
  abilityEnabled?: boolean;
  abilityReason?: string;
  /** Touch screens have no hover tooltip: print why a locked ability is locked under its button. */
  showAbilityReason?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
  onBuy?: () => void;
  onAttackRow?: () => void;
  onActivateAbility?: () => void;
  onInspect?: (def: CardDef, instance?: CardInstance) => void;
  onExpand?: (def: CardDef, instance?: CardInstance) => void;
}

export const DeckCardView: React.FC<DeckCardViewProps> = ({
  def: explicitDef,
  instance,
  variant,
  effectiveCost,
  effectiveAttack,
  selected = false,
  sidewaysNeutral = false,
  canBuy = false,
  canAttackRow = false,
  canAttackShip = false,
  attackVerb = 'Target',
  damagePreview,
  hitFlash = false,
  abilityLabel,
  abilityEnabled = false,
  abilityReason,
  showAbilityReason = false,
  dimmed = false,
  onClick,
  onBuy,
  onAttackRow,
  onActivateAbility,
  onInspect,
  onExpand,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const def = explicitDef ?? (instance ? getCardDef(instance.defId) : null);
  if (!def) return null;

  const displayCost = effectiveCost ?? def.cost;
  const isDiscounted = displayCost < def.cost;
  const displayAttack = effectiveAttack ?? def.attack + (instance?.bonusAttack ?? 0);
  const isBuffed = displayAttack > def.attack;
  const isShip = def.type === 'capital-ship';
  const isSideways = Boolean(sidewaysNeutral && !isShip && def.affiliation === 'neutral');
  const shipHp = def.hp ?? 0;
  const shipDmg = instance?.damage ?? 0;
  const shipRemHp = Math.max(0, shipHp - shipDmg);
  const hasRealImg = Boolean(def.imageUrl && !imgFailed);

  // Direct-click ergonomics: explicit onClick wins; otherwise in Galaxy Row,
  // if uniquely buyable or uniquely attackable, clicking the card executes it; else opens Inspector.
  const rootClick =
    onClick ??
    (variant === 'galaxy' && canBuy && !canAttackRow && onBuy
      ? onBuy
      : variant === 'galaxy' && canAttackRow && !canBuy && onAttackRow
      ? onAttackRow
      : onExpand
      ? () => onExpand(def, instance)
      : undefined);

  const classes = [
    'sw-card',
    `sw-card-${variant}`,
    `sw-aff-${def.affiliation}`,
    isShip ? 'sw-card-is-ship' : '',
    isSideways ? 'sw-card-is-sideways' : '',
    hasRealImg ? 'sw-card-has-img' : '',
    selected ? 'sw-card-selected' : '',
    instance?.attacked ? 'sw-card-exhausted' : '',
    dimmed ? 'sw-card-dimmed' : '',
    rootClick ? 'sw-card-clickable' : '',
    variant === 'galaxy' && canBuy ? 'sw-card-buyable' : '',
    variant === 'galaxy' && canAttackRow ? 'sw-card-sabotage-target' : '',
    canAttackShip ? 'sw-card-targetable' : '',
    hitFlash ? 'sw-hit-flash' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const faceContent = hasRealImg ? (
    <div
      className={`sw-card-img-wrap ${
        isSideways ? 'is-sideways' : isShip ? 'is-landscape' : 'is-portrait'
      }`}
    >
      <img
        src={def.imageUrl}
        alt={def.name}
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => setImgFailed(true)}
        className={`sw-card-face-img ${isSideways ? 'is-rotated-sideways' : ''}`}
      />

      {/* Live dynamic badges over printed card face */}
      <div className="sw-card-live-badges">
        {instance?.exileAtEndOfTurn && (
          <span className="sw-live-pill pill-eot" title="Will be exiled at the end of your turn">
            EXILE EOT
          </span>
        )}
        {isDiscounted && (
          <span className="sw-live-pill pill-discount" title={`Discounted from ${def.cost}`}>
            Cost {displayCost}
          </span>
        )}
        {isBuffed && (
          <span className="sw-live-pill pill-buff" title={`Buffed from ${def.attack} Attack`}>
            <Swords size={10} /> {displayAttack}
          </span>
        )}
        {instance?.attacked && <span className="sw-live-pill pill-spent">ATTACKED</span>}
        {selected && !instance?.attacked && (
          <span className="sw-live-pill pill-selected">COMMITTED</span>
        )}
        {variant === 'galaxy' && canAttackRow && def.reward && (
          <span className="sw-live-pill pill-bounty" title={`Defeat reward: ${def.reward.summary}`}>
            <Crosshair size={10} /> {def.reward.summary}
          </span>
        )}
      </div>

      {/* Direct-click Enemy Capital Ship damage preview banner */}
      {canAttackShip && damagePreview && (
        <div className="sw-target-preview-banner">
          <Crosshair size={11} />
          <span>{damagePreview}</span>
        </div>
      )}

      {/* Live Capital Ship HP bar & Shield Pips overlay */}
      {isShip && instance && (
        <div className="sw-ship-live-hp">
          <div className="sw-ship-hp-row">
            <span className="sw-ship-hp-label">
              <Shield size={10} /> {shipRemHp}/{shipHp}
              {instance.damage > 0 && (
                <span className="sw-dmg-tok-chip" title={`${instance.damage} damage`}>
                  <img src={damageTokenFor(instance.damage)} alt="" className="sw-mini-tok" />
                  −{instance.damage}
                </span>
              )}
            </span>
            <span className="sw-shield-pips" aria-hidden="true">
              {Array.from({ length: Math.min(shipHp, 8) }).map((_, i) => (
                <span
                  key={i}
                  className={`sw-shield-pip ${i < shipRemHp ? 'intact' : 'broken'}`}
                />
              ))}
            </span>
          </div>
          <div className="sw-hp-bar-wrap">
            <div
              className={`sw-hp-bar-fill ${shipRemHp <= Math.ceil(shipHp * 0.35) ? 'critical' : ''}`}
              style={{ width: `${Math.max(0, (shipRemHp / Math.max(1, shipHp)) * 100)}%` }}
            />
          </div>
        </div>
      )}
    </div>
  ) : (
    /* Crisp fallback text card if image fails */
    <div className="sw-card-fallback-body">
      <div className="sw-card-top">
        <div className="sw-card-title-wrap">
          <FactionEmblem affiliation={def.affiliation} size={14} />
          <span className="sw-card-name" title={def.name}>
            {def.unique && <Star size={11} className="sw-unique-star" />}
            {def.name}
          </span>
        </div>
        {def.cost > 0 && (
          <span className={`sw-cost-orb ${isDiscounted ? 'discounted' : ''}`}>
            {displayCost}
          </span>
        )}
      </div>

      <div className="sw-card-subrow">
        <span className="sw-card-type">{isShip ? 'Capital Ship' : def.traits.slice(0, 2).join(' · ')}</span>
        {instance?.attacked && <span className="sw-card-spent-tag">ATTACKED</span>}
        {selected && !instance?.attacked && <span className="sw-card-selected-tag">COMMITTED</span>}
      </div>

      <div className="sw-card-stats">
        {displayAttack > 0 && (
          <span className={`sw-stat sw-stat-atk ${isBuffed ? 'buffed' : ''}`}>
            <Swords size={11} /> {displayAttack}
          </span>
        )}
        {def.resources > 0 && (
          <span className="sw-stat sw-stat-res">
            <Coins size={11} /> {def.resources}
          </span>
        )}
        {def.force > 0 && (
          <span className="sw-stat sw-stat-force">
            <Sparkles size={11} /> {def.force}
          </span>
        )}
        {isShip && (
          <span className="sw-stat sw-stat-hp">
            <Shield size={11} /> {instance ? `${shipRemHp}/${shipHp}` : shipHp}
          </span>
        )}
      </div>

      {canAttackShip && damagePreview && (
        <div className="sw-target-preview-inline">{damagePreview}</div>
      )}

      {variant !== 'compact' && <div className="sw-card-ability">{def.abilityText}</div>}
    </div>
  );

  return (
    <div
      className={classes}
      onMouseEnter={() => onInspect?.(def, instance)}
    >
      {/* Card Face Hit Target (Sibling to Inspect & Footer Actions — Zero Nested Buttons) */}
      {rootClick ? (
        <button
          type="button"
          className="sw-card-hit"
          onClick={rootClick}
          onDoubleClick={onExpand ? () => onExpand(def, instance) : undefined}
          aria-label={def.name}
        >
          {faceContent}
        </button>
      ) : (
        <div
          className="sw-card-hit is-static"
          onDoubleClick={onExpand ? () => onExpand(def, instance) : undefined}
        >
          {faceContent}
        </div>
      )}

      {/* Floating Inspect / Zoom Button */}
      {onExpand && (
        <button
          type="button"
          className="sw-expand-btn"
          title={`Inspect ${def.name}`}
          aria-label={`Inspect ${def.name}`}
          onClick={(e) => {
            e.stopPropagation();
            onExpand(def, instance);
          }}
        >
          <ZoomIn size={13} />
        </button>
      )}

      {(onBuy || onAttackRow || (abilityLabel && onActivateAbility)) && (
        <div className="sw-card-actions">
          {onBuy && (
            <button
              type="button"
              className={`btn btn-sm sw-btn-buy ${canBuy ? 'is-ready' : ''}`}
              disabled={!canBuy}
              onClick={onBuy}
            >
              <Coins size={11} /> Buy ({displayCost})
            </button>
          )}
          {onAttackRow && (
            <button
              type="button"
              className={`btn btn-sm sw-btn-sabotage ${canAttackRow ? 'is-ready' : ''}`}
              disabled={!canAttackRow}
              onClick={onAttackRow}
            >
              <Crosshair size={11} /> {attackVerb} ({def.targetValue ?? def.cost})
            </button>
          )}
          {abilityLabel && onActivateAbility && (
            <button
              type="button"
              className={`btn btn-sm sw-btn-ability ${abilityEnabled ? 'is-ready' : ''}`}
              disabled={!abilityEnabled}
              title={abilityReason ?? abilityLabel}
              onClick={onActivateAbility}
            >
              <Zap size={11} /> {abilityLabel}
            </button>
          )}
          {showAbilityReason &&
            abilityLabel &&
            onActivateAbility &&
            !abilityEnabled &&
            abilityReason &&
            abilityLabel !== 'Used' && <span className="sw-lock-reason">{abilityReason}</span>}
        </div>
      )}
    </div>
  );
};

export interface BaseCardViewProps {
  baseState: ActiveBaseState | null;
  faction: FactionId;
  playerName: string;
  destroyedCount: number;
  basesToWin: number;
  isOpponent: boolean;
  canAttackBase?: boolean;
  attackPreview?: number;
  damagePreviewLabel?: string;
  shipsBlocking?: number;
  hothShieldActive?: boolean;
  hitFlash?: boolean;
  abilityLabel?: string;
  abilityEnabled?: boolean;
  abilityReason?: string;
  /** Touch screens have no hover tooltip: print why a locked ability is locked under its button. */
  showAbilityReason?: boolean;
  onAttackBase?: () => void;
  onActivateBase?: () => void;
  onInspectBase?: (base: BaseDef) => void;
  onExpandBase?: (base: BaseDef) => void;
}

export const BaseCardView: React.FC<BaseCardViewProps> = ({
  baseState,
  faction,
  playerName,
  destroyedCount,
  basesToWin,
  isOpponent,
  canAttackBase = false,
  attackPreview = 0,
  damagePreviewLabel,
  shipsBlocking = 0,
  hothShieldActive = false,
  hitFlash = false,
  abilityLabel,
  abilityEnabled = false,
  abilityReason,
  showAbilityReason = false,
  onAttackBase,
  onActivateBase,
  onInspectBase,
  onExpandBase,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const baseDef = baseState ? getBaseDef(baseState.defId) : null;
  const remHp = baseDef && baseState ? Math.max(0, baseDef.hp - baseState.damage) : 0;
  const hpPct = baseDef ? (remHp / baseDef.hp) * 100 : 0;
  const isDirectAttackTarget = Boolean(isOpponent && canAttackBase && onAttackBase && baseDef);

  const baseInfoContent = (
    <>
      <div className="sw-base-header">
        <div className="sw-base-title-group">
          <FactionEmblem affiliation={faction} size={15} />
          <strong>{baseDef ? baseDef.name : 'Base Destroyed'}</strong>
        </div>
        {baseDef && (
          <div className="sw-base-badges">
            {hothShieldActive && (
              <span className="sw-hoth-shield-badge" title="Hoth Planetary Shield: First base attack reduced by 2">
                <Shield size={10} /> −2
              </span>
            )}
            {baseState && baseState.damage > 0 && (
              <span className="sw-dmg-tok-chip" title={`${baseState.damage} damage on base`}>
                <img src={damageTokenFor(baseState.damage)} alt="" className="sw-mini-tok" />
                −{baseState.damage}
              </span>
            )}
            <span className={`sw-base-hp-badge ${hpPct <= 35 ? 'is-critical' : ''}`}>
              <Heart size={12} /> {remHp}/{baseDef.hp}
            </span>
          </div>
        )}
      </div>
      <div className="sw-base-owner-line">{playerName}</div>

      {baseDef ? (
        <>
          <div className="sw-hp-bar-wrap sw-base-hp-bar">
            <div
              className={`sw-hp-bar-fill ${hpPct <= 35 ? 'critical' : ''}`}
              style={{ width: `${hpPct}%` }}
            />
          </div>
          <p className="sw-base-ability-text">{baseDef.abilityText}</p>
        </>
      ) : (
        <p className="sw-base-ability-text">
          Awaiting next Base deployment at the start of {playerName}&apos;s turn.
        </p>
      )}
    </>
  );

  return (
    <div
      className={`sw-base-card sw-aff-${faction} ${isOpponent ? 'is-opponent' : 'is-self'} ${
        isDirectAttackTarget ? 'can-attack is-direct-target' : ''
      } ${hitFlash ? 'sw-hit-flash' : ''}`}
      onMouseEnter={() => baseDef && onInspectBase?.(baseDef)}
    >
      <div className="sw-base-visual">
        {baseDef && baseDef.imageUrl && !imgFailed ? (
          <div
            className="sw-base-img-frame"
            onClick={() => onExpandBase?.(baseDef)}
            title={`Inspect ${baseDef.name}`}
          >
            <img
              src={baseDef.imageUrl}
              alt={baseDef.name}
              loading="lazy"
              decoding="async"
              onError={() => setImgFailed(true)}
              className="sw-base-face-img"
            />
            {onExpandBase && (
              <button
                type="button"
                className="sw-expand-btn"
                title={`Inspect ${baseDef.name}`}
                aria-label={`Inspect ${baseDef.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onExpandBase(baseDef);
                }}
              >
                <ZoomIn size={13} />
              </button>
            )}
          </div>
        ) : baseDef ? (
          <PlanetOrb base={baseDef} size={52} />
        ) : (
          <div className="sw-base-img-frame" title="Base destroyed — awaiting next Base">
            <img
              src={SWDB_CUTOUT_ASSETS.cardBacks.base}
              alt="Base card back"
              className="sw-base-face-img"
              style={{ opacity: 0.78 }}
            />
          </div>
        )}
        <div className="sw-base-trophies" title={`Bases lost: ${destroyedCount} / ${basesToWin}`}>
          <img
            src={SWDB_CUTOUT_ASSETS.cardBacks.base}
            alt=""
            className="sw-base-back-mini"
          />
          {Array.from({ length: basesToWin }).map((_, i) => (
            <span key={i} className={`sw-trophy-pip ${i < destroyedCount ? 'lost' : ''}`} />
          ))}
          <span className="sw-trophy-text">
            {destroyedCount}/{basesToWin}
          </span>
        </div>
      </div>

      <div className="sw-base-body">
        {isDirectAttackTarget ? (
          <button
            type="button"
            className="sw-base-body-hit"
            onClick={onAttackBase}
            title={`Click to attack ${baseDef?.name} (${damagePreviewLabel ?? `${attackPreview} Atk`})`}
            aria-label={`Attack ${baseDef?.name} (${damagePreviewLabel ?? `${attackPreview} Atk`})`}
          >
            {baseInfoContent}
          </button>
        ) : (
          baseInfoContent
        )}

        <div className="sw-base-actions">
          {isOpponent && onAttackBase && baseDef && (
            <button
              type="button"
              className={`btn btn-sm btn-danger ${canAttackBase ? 'sw-btn-attack-pulse' : ''}`}
              disabled={!canAttackBase}
              onClick={onAttackBase}
            >
              <Swords size={12} />{' '}
              {shipsBlocking > 0
                ? `Blocked by ${shipsBlocking} Ship${shipsBlocking > 1 ? 's' : ''}`
                : canAttackBase && damagePreviewLabel
                ? damagePreviewLabel
                : `Attack Base (${attackPreview} Atk)`}
            </button>
          )}
          {!isOpponent && abilityLabel && onActivateBase && (
            <button
              type="button"
              className={`btn btn-sm sw-btn-ability ${abilityEnabled ? 'is-ready' : ''}`}
              disabled={!abilityEnabled}
              title={abilityReason ?? abilityLabel}
              onClick={onActivateBase}
            >
              <Zap size={12} /> {abilityLabel}
            </button>
          )}
          {showAbilityReason &&
            !isOpponent &&
            abilityLabel &&
            onActivateBase &&
            !abilityEnabled &&
            abilityReason &&
            abilityLabel !== 'Used' && <span className="sw-lock-reason">{abilityReason}</span>}
        </div>
      </div>
    </div>
  );
};
