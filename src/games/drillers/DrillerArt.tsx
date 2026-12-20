import React from 'react';
import {
  BatteryCharging,
  Coins,
  Flame,
  Fuel,
  Pickaxe,
  Radio,
  Sparkles,
  Wrench,
  Zap,
  ZoomIn,
} from 'lucide-react';
import { DRILLERS_ASSETS, getDrillerCardArtUrl } from './assets';
import { CGE_RULES, getDrillerCardDef, MECH_BY_ID, MINERAL_INFO } from './data';
import type {
  DrillerCardDef,
  DrillerCardInstance,
  MechId,
  MineralType,
} from './types';
import { useIsTouch } from '../../hub/useViewport';

/** Official Mech token sprite (uses .webp asset; custom SVG for MAYDAY Corp Bot) */
export const MechIllustrationSvg: React.FC<{
  mechId: MechId;
  isCorpBot?: boolean;
  size?: number;
}> = ({ mechId, isCorpBot = false, size = 48 }) => {
  if (isCorpBot) {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="dr-svg-art">
        <defs>
          <linearGradient id="mayday-body" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#991b1b" />
            <stop offset="55%" stopColor="#450a0a" />
            <stop offset="100%" stopColor="#1f2937" />
          </linearGradient>
        </defs>
        {/* Heavy treads */}
        <rect x="10" y="47" width="44" height="11" rx="5" fill="#1e293b" stroke="#64748b" strokeWidth="2" />
        <circle cx="18" cy="52.5" r="3" fill="#94a3b8" />
        <circle cx="32" cy="52.5" r="3" fill="#94a3b8" />
        <circle cx="46" cy="52.5" r="3" fill="#94a3b8" />
        {/* Armored hull */}
        <polygon points="15,47 19,20 45,20 49,47" fill="url(#mayday-body)" stroke="#ef4444" strokeWidth="2" />
        {/* Glowing crimson visor */}
        <rect x="22" y="25" width="20" height="7" rx="3" fill="#090d16" stroke="#fca5a5" strokeWidth="1.2" />
        <rect x="25" y="27" width="14" height="3" rx="1.5" fill="#ef4444" />
        {/* Twin side drills */}
        <polygon points="15,30 4,35 15,40" fill="#cbd5e1" stroke="#475569" strokeWidth="1.4" />
        <polygon points="49,30 60,35 49,40" fill="#cbd5e1" stroke="#475569" strokeWidth="1.4" />
        {/* Beacon */}
        <rect x="28" y="13" width="8" height="7" rx="2" fill="#dc2626" stroke="#fca5a5" strokeWidth="1.2" />
        <circle cx="32" cy="11" r="3" fill="#f87171" />
      </svg>
    );
  }

  const mech = MECH_BY_ID[mechId];
  const src = DRILLERS_ASSETS.mechs[mech.mechColor];
  return (
    <img
      src={src}
      alt={mech.name}
      width={size}
      height={size}
      className="dr-asset-img dr-mech-sprite"
      draggable={false}
    />
  );
};

/** Official Mineral token (.webp asset) */
export const MineralGemSvg: React.FC<{ mineral: MineralType; size?: number }> = ({
  mineral,
  size = 20,
}) => (
  <img
    src={DRILLERS_ASSETS.minerals[mineral]}
    alt={MINERAL_INFO[mineral].name}
    width={size}
    height={size}
    className="dr-asset-img dr-mineral-sprite"
    draggable={false}
  />
);

/** Official Logistics Drone token (.webp asset) */
export const DroneTokenSvg: React.FC<{ ready: boolean; size?: number }> = ({
  ready,
  size = 24,
}) => (
  <img
    src={ready ? DRILLERS_ASSETS.tokens.droneReady : DRILLERS_ASSETS.tokens.droneSpent}
    alt={ready ? 'Ready Drone' : 'Spent Drone'}
    width={size}
    height={size}
    className={`dr-asset-img dr-drone-sprite ${ready ? 'is-ready' : 'is-spent'}`}
    draggable={false}
  />
);

/** Official Credit token (.webp asset) */
export const CreditTokenImg: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <img
    src={DRILLERS_ASSETS.tokens.credit}
    alt="Credits"
    width={size}
    height={size}
    className="dr-asset-img dr-credit-sprite"
    draggable={false}
  />
);

/** Official Card Back thumbnail (.webp asset) */
export const CardBackImg: React.FC<{
  tier: 'basic' | 'advanced';
  className?: string;
}> = ({ tier, className = 'dr-card-back-img' }) => (
  <img
    src={DRILLERS_ASSETS.cardBacks[tier]}
    alt={tier === 'advanced' ? 'Advanced Deck Card Back' : 'Basic Deck Card Back'}
    className={className}
    draggable={false}
  />
);

/** Painted CGE-style illustrated card artwork window for every card */
export const CardArtworkSvg: React.FC<{ def: DrillerCardDef }> = ({ def }) => {
  const artUrl = getDrillerCardArtUrl(def.id);
  if (artUrl) {
    return (
      <img
        src={artUrl}
        alt={def.name}
        className="dr-card-art-svg dr-card-art-img"
        draggable={false}
        loading="lazy"
      />
    );
  }

  const id = def.id;

  // Determine thematic palette & illustration
  if (def.kind === 'damage') {
    return (
      <svg viewBox="0 0 140 62" className="dr-card-art-svg" aria-hidden="true">
        <defs>
          <linearGradient id="art-dmg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#450a0a" />
            <stop offset="100%" stopColor="#18080c" />
          </linearGradient>
        </defs>
        <rect width="140" height="62" fill="url(#art-dmg)" />
        {/* Cracked armor plate & warning sparks */}
        <path d="M0,12 L140,12 M0,50 L140,50" stroke="#7f1d1d" strokeWidth="1" strokeDasharray="6 4" />
        <polygon points="70,8 92,50 48,50" fill="#7f1d1d" stroke="#fb7185" strokeWidth="2" />
        <path d="M68,21 L72,21 L71,36 L69,36 Z" fill="#fef08a" />
        <circle cx="70" cy="43" r="2.4" fill="#fef08a" />
        <path d="M22,20 L38,31 L29,44 M118,18 L103,32 L114,47" stroke="#f43f5e" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </svg>
    );
  }

  if (id.includes('drill') || id.includes('auger') || id.includes('bore') || id.includes('excavator') || id.includes('cutter')) {
    const isAdv = def.tier === 'advanced';
    return (
      <svg viewBox="0 0 140 62" className="dr-card-art-svg" aria-hidden="true">
        <defs>
          <linearGradient id={`art-drill-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={isAdv ? '#3b1c47' : '#3b2412'} />
            <stop offset="100%" stopColor="#121622" />
          </linearGradient>
        </defs>
        <rect width="140" height="62" fill={`url(#art-drill-${id})`} />
        {/* Rock face being drilled */}
        <polygon points="96,0 140,0 140,62 90,62 104,31" fill="#292524" stroke="#57534e" strokeWidth="1.5" />
        {/* Glowing drill cone */}
        <rect x="16" y="20" width="34" height="22" rx="4" fill={isAdv ? '#9333ea' : '#d97706'} stroke="#fde68a" strokeWidth="1.5" />
        <polygon points="50,17 104,31 50,45" fill="#e2e8f0" stroke="#475569" strokeWidth="1.5" />
        <path d="M60,20 L60,42 M72,23 L72,39 M84,26 L84,36" stroke={isAdv ? '#c084fc' : '#f59e0b'} strokeWidth="2.2" />
        {/* Sparks */}
        <circle cx="105" cy="24" r="2.2" fill="#fef08a" />
        <circle cx="111" cy="35" r="2.5" fill="#fb923c" />
        <circle cx="101" cy="40" r="1.8" fill="#fef08a" />
      </svg>
    );
  }

  if (id.includes('thruster') || id.includes('hoist') || id.includes('elevator') || id.includes('winch') || id.includes('scan')) {
    return (
      <svg viewBox="0 0 140 62" className="dr-card-art-svg" aria-hidden="true">
        <defs>
          <linearGradient id={`art-move-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0c4a6e" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
        </defs>
        <rect width="140" height="62" fill={`url(#art-move-${id})`} />
        {/* Shaft rails */}
        <line x1="24" y1="0" x2="24" y2="62" stroke="#38bdf8" strokeOpacity="0.3" strokeWidth="2" />
        <line x1="116" y1="0" x2="116" y2="62" stroke="#38bdf8" strokeOpacity="0.3" strokeWidth="2" />
        {/* Rocket thruster / upward chevrons */}
        <path d="M46,44 L70,22 L94,44" fill="none" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M54,54 L70,38 L86,54" fill="none" stroke="#7dd3fc" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
        <circle cx="70" cy="14" r="5" fill="#fef08a" />
      </svg>
    );
  }

  if (id.includes('cell') || id.includes('octane') || id.includes('fusion') || id.includes('cryo')) {
    return (
      <svg viewBox="0 0 140 62" className="dr-card-art-svg" aria-hidden="true">
        <defs>
          <linearGradient id={`art-fuel-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#431407" />
            <stop offset="100%" stopColor="#14131c" />
          </linearGradient>
        </defs>
        <rect width="140" height="62" fill={`url(#art-fuel-${id})`} />
        {/* Glowing fuel canister */}
        <rect x="44" y="13" width="52" height="36" rx="8" fill="#1e293b" stroke="#fb923c" strokeWidth="2" />
        <rect x="52" y="20" width="36" height="22" rx="4" fill="#ea580c" opacity="0.85" />
        <path d="M72,22 L64,33 L71,33 L68,41 L78,30 L71,30 Z" fill="#fef08a" />
        <rect x="36" y="22" width="8" height="18" rx="2" fill="#94a3b8" />
        <rect x="96" y="22" width="8" height="18" rx="2" fill="#94a3b8" />
      </svg>
    );
  }

  if (id.includes('drone') || id.includes('relay') || id.includes('swarm')) {
    return (
      <svg viewBox="0 0 140 62" className="dr-card-art-svg" aria-hidden="true">
        <rect width="140" height="62" fill="#1b1530" />
        {/* Signal arcs */}
        <circle cx="70" cy="31" r="24" fill="none" stroke="#a855f7" strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="4 4" />
        <circle cx="70" cy="31" r="14" fill="none" stroke="#38bdf8" strokeOpacity="0.5" strokeWidth="1.5" />
        {/* Drone silhouette */}
        <rect x="57" y="23" width="26" height="16" rx="6" fill="#312e81" stroke="#c084fc" strokeWidth="1.8" />
        <circle cx="70" cy="31" r="4" fill="#38bdf8" />
        <ellipse cx="42" cy="22" rx="12" ry="3.5" fill="#7dd3fc" opacity="0.7" />
        <ellipse cx="98" cy="22" rx="12" ry="3.5" fill="#7dd3fc" opacity="0.7" />
      </svg>
    );
  }

  // Welder / Refinery / Ore Chute / Actuator default industrial art
  return (
    <svg viewBox="0 0 140 62" className="dr-card-art-svg" aria-hidden="true">
      <rect width="140" height="62" fill="#18242e" />
      <circle cx="54" cy="31" r="15" fill="none" stroke="#34d399" strokeWidth="3.5" strokeDasharray="7 4" />
      <circle cx="54" cy="31" r="6" fill="#10b981" />
      <circle cx="84" cy="35" r="11" fill="none" stroke="#fbbf24" strokeWidth="3" strokeDasharray="6 3" />
      <circle cx="84" cy="35" r="4" fill="#f59e0b" />
    </svg>
  );
};

/** Tactile physical tabletop card inspired by Spirit Island & Castles of Burgundy */
export interface DrillerCardViewProps {
  instance?: DrillerCardInstance;
  def?: DrillerCardDef;
  mode: 'hand' | 'shop' | 'future' | 'repair';
  canBurn?: boolean;
  canPlay?: boolean;
  canBuy?: boolean;
  canSurfaceDiscard?: boolean;
  buyLabel?: string;
  isHeld?: boolean;
  isUpkeepHoldable?: boolean;
  onBurn?: () => void;
  onPlay?: () => void;
  onBuy?: () => void;
  onSurfaceDiscard?: () => void;
  onToggleHold?: () => void;
  onPickRepair?: () => void;
  onInspect?: (def: DrillerCardDef) => void;
}

export const DrillerCardView: React.FC<DrillerCardViewProps> = ({
  instance,
  def: explicitDef,
  mode,
  canBurn = false,
  canPlay = false,
  canBuy = false,
  canSurfaceDiscard = false,
  buyLabel,
  isHeld = false,
  isUpkeepHoldable = false,
  onBurn,
  onPlay,
  onBuy,
  onSurfaceDiscard,
  onToggleHold,
  onPickRepair,
  onInspect,
}) => {
  const isTouch = useIsTouch();
  const def = explicitDef ?? (instance ? getDrillerCardDef(instance.defId) : null);
  if (!def) return null;

  const isClickableRoot =
    (mode === 'hand' && isUpkeepHoldable && Boolean(onToggleHold)) ||
    (mode === 'repair' && Boolean(onPickRepair));

  return (
    <article
      className={`dr-tcard dr-tcard-${mode} kind-${def.kind} tier-${def.tier} ${
        isHeld ? 'is-held' : ''
      } ${isClickableRoot ? 'is-clickable' : ''}`}
      onClick={
        mode === 'hand' && isUpkeepHoldable
          ? onToggleHold
          : mode === 'repair'
          ? onPickRepair
          : undefined
      }
    >
      {/* Card Header */}
      <header className="dr-tcard-header">
        <span className="dr-tcard-title" title={def.name}>
          {def.name}
        </span>
        <div className="dr-tcard-badges">
          {mode === 'shop' && <span className="dr-badge-cost">{def.cost} Cr</span>}
          {mode === 'shop' && def.requiresBattery && (
            <span className="dr-badge-battery" title="Requires flipping 1 charged Battery Progress Tile">
              <BatteryCharging size={10} />
            </span>
          )}
          {def.vp !== 0 && (
            <span className={`dr-badge-vp ${def.vp < 0 ? 'is-neg' : ''}`}>
              {def.vp > 0 ? `+${def.vp}` : def.vp}
            </span>
          )}
        </div>
      </header>

      {/* Illustrated Art Window */}
      <div
        className="dr-tcard-art-frame"
        onClick={(e) => {
          if (onInspect && !isClickableRoot) {
            e.stopPropagation();
            onInspect(def);
          }
        }}
        title={onInspect ? 'Click to inspect card' : undefined}
      >
        <CardArtworkSvg def={def} />
        <span className="dr-tcard-kind-tag">
          {def.kind === 'permanent'
            ? 'PERMANENT RIG'
            : def.kind === 'damage'
            ? 'DAMAGE'
            : def.tier === 'advanced'
            ? 'ADV ACTION'
            : def.tier === 'basic'
            ? 'ACTION'
            : 'STARTER'}
        </span>
        {onInspect && !(isTouch && isClickableRoot) && <ZoomIn size={13} className="dr-tcard-zoom-icon" />}
        {/* Tapping the card itself holds/picks it, so touch gets its own zoom button */}
        {isTouch && isClickableRoot && onInspect && (
          <button
            type="button"
            className="dr-tcard-zoom-btn"
            aria-label={`Enlarge ${def.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onInspect(def);
            }}
          >
            <ZoomIn size={15} />
          </button>
        )}
      </div>

      {/* Stat Icon Strip */}
      <div className="dr-tcard-icons">
        {def.burnFuel > 0 && (
          <span className="dr-icon-chip chip-burn" title={`Burn for +${def.burnFuel} Fuel`}>
            <Flame size={10} /> +{def.burnFuel}F
          </span>
        )}
        {def.fuelCost > 0 && (
          <span className="dr-icon-chip chip-cost" title={`Costs ${def.fuelCost} Fuel to activate`}>
            <Fuel size={10} /> -{def.fuelCost}F
          </span>
        )}
        {def.effect.overflowMineralCost && (
          <span className="dr-icon-chip chip-overflow" title="Costs 1 Storage mineral shunted to Overflow">
            1 Ore→Ov
          </span>
        )}
        {def.effect.drills && (
          <span className="dr-icon-chip chip-drill">
            <Pickaxe size={10} /> +{def.effect.drills}
          </span>
        )}
        {def.effect.moves && (
          <span className="dr-icon-chip chip-move">
            <Zap size={10} /> +{def.effect.moves}M
          </span>
        )}
        {def.effect.repair && (
          <span className="dr-icon-chip chip-repair">
            <Wrench size={10} /> {def.effect.repair}
          </span>
        )}
        {def.effect.rechargeDrone && (
          <span className="dr-icon-chip chip-drone">
            <Radio size={10} /> +1
          </span>
        )}
        {def.kind === 'permanent' && (
          <span className="dr-icon-chip chip-perm">
            <Sparkles size={10} /> Passive
          </span>
        )}
      </div>

      {/* High-contrast Parchment Rules Text Box */}
      <div className="dr-tcard-paper">
        <p>{def.description}</p>
      </div>

      {isHeld && <div className="dr-tcard-held-ribbon">★ HELD FOR NEXT TURN</div>}

      {/* Crisp Footer Actions */}
      {mode === 'hand' && !isUpkeepHoldable && (canBurn || onPlay || canSurfaceDiscard) && (
        <div className="dr-tcard-actions">
          {canSurfaceDiscard && onSurfaceDiscard ? (
            <button
              type="button"
              className="dr-card-btn btn-surface-discard"
              title={`Discard from hand during Surfacing for +${CGE_RULES.surfaceDiscardCardCredits} Credits`}
              onClick={(e) => {
                e.stopPropagation();
                onSurfaceDiscard();
              }}
            >
              <Coins size={11} /> Discard +{CGE_RULES.surfaceDiscardCardCredits} Cr
            </button>
          ) : (
            <>
              {canBurn && onBurn && (
                <button
                  type="button"
                  className="dr-card-btn btn-burn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onBurn();
                  }}
                >
                  <Flame size={11} /> Burn +{def.burnFuel}F
                </button>
              )}
              {onPlay && (
                <button
                  type="button"
                  className="dr-card-btn btn-play"
                  disabled={!canPlay}
                  onClick={(e) => {
                    e.stopPropagation();
                    onPlay();
                  }}
                >
                  <Zap size={11} />{' '}
                  {def.effect.overflowMineralCost
                    ? 'Play (1 Ore→Ov)'
                    : def.fuelCost > 0
                    ? `Play (-${def.fuelCost}F)`
                    : 'Play'}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {mode === 'shop' && onBuy && (
        <div className="dr-tcard-actions">
          <button
            type="button"
            className="dr-card-btn btn-buy"
            disabled={!canBuy}
            onClick={(e) => {
              e.stopPropagation();
              onBuy();
            }}
          >
            {buyLabel ?? `Buy (${def.cost} Cr)`}
          </button>
        </div>
      )}
    </article>
  );
};

export const MineralPricePlaque: React.FC<{
  mineral: MineralType;
  price: number;
  filledCount?: number;
  bonusCredits?: number;
}> = ({ mineral, price, filledCount = 0, bonusCredits = 0 }) => {
  const info = MINERAL_INFO[mineral];
  const isOverflowing = filledCount >= info.marketSlots.length;
  return (
    <div
      className={`dr-price-plaque ${isOverflowing ? 'is-full' : ''}`}
      style={{ '--gem-color': info.color } as React.CSSProperties}
      title={`${info.name}: next sale pays ${price} Cr (${filledCount}/${info.marketSlots.length} Market slots filled; Overflow pays ${info.overflowCredits + bonusCredits} Cr)`}
    >
      <div className="dr-plaque-top">
        <MineralGemSvg mineral={mineral} size={18} />
        <span className="dr-plaque-name">{info.name}</span>
        <strong className="dr-plaque-price">{price} Cr</strong>
      </div>
      <div className="dr-plaque-slots">
        {info.marketSlots.map((slotVal, idx) => (
          <span
            key={idx}
            className={`dr-market-pip ${
              idx < filledCount ? 'is-filled' : idx === filledCount ? 'is-next' : ''
            }`}
          >
            {slotVal + bonusCredits}
          </span>
        ))}
        <span
          className={`dr-market-pip is-ov-pip ${isOverflowing ? 'is-next' : ''}`}
          title="Overflow rate when Market column is full"
        >
          Ov {info.overflowCredits + bonusCredits}
        </span>
      </div>
    </div>
  );
};
