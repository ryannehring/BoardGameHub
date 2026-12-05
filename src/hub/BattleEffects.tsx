import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Flame,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Shield,
  SkipForward,
  Skull,
  Sparkles,
  StepForward,
  Swords,
  Zap,
} from 'lucide-react';
import './battleAnimations.css';

export type BattleActionKind =
  | 'reveal'
  | 'attack'
  | 'block'
  | 'direct'
  | 'heal'
  | 'power'
  | 'cancel'
  | 'special'
  | 'ko';

export type CardAnimState =
  | 'idle'
  | 'reveal'
  | 'acting'
  | 'lunge-right'
  | 'lunge-left'
  | 'blocking'
  | 'cancelled'
  | 'buff';

export type TargetVfxState =
  | 'idle'
  | 'hit'
  | 'blocked'
  | 'direct'
  | 'heal'
  | 'power'
  | 'special'
  | 'ko';

export type BattlePlaybackSpeed = 0.7 | 1 | 1.6;

/**
 * Generic step descriptor usable by any game in Board Game Hub
 * (Tag Team, Toy Battle, Spirit Island, Castles of Burgundy, etc.).
 */
export interface BattleStep {
  id: string;
  kind: BattleActionKind;
  /** Which side (0 = left/P1, 1 = right/P2, 'both' = simultaneous) is performing this action */
  actorSide?: 0 | 1 | 'both';
  /** Which side is receiving the effect */
  targetSide?: 0 | 1 | 'both';
  /** Optional game-specific entity IDs (fighterId, unitId, hexId, etc.) */
  actorId?: string;
  targetId?: string;
  /** Short callout pill (e.g. "-4 ATK", "BLOCKED!", "+2 PWR", "+3 HP") */
  badge?: string;
  /** Clear human-readable step explanation shown in the step banner */
  label: string;
  /** Optional numeric magnitude (damage, heal, power, etc.) */
  value?: number;
  /** Base display duration in ms before speed scaling (defaults by kind) */
  durationMs?: number;
}

export const BATTLE_ACTION_THEME: Record<
  BattleActionKind,
  { accent: string; glow: string; bg: string; border: string; label: string }
> = {
  reveal: {
    accent: '#fde047',
    glow: 'rgba(250, 204, 21, 0.55)',
    bg: 'rgba(113, 63, 18, 0.78)',
    border: 'rgba(250, 204, 21, 0.7)',
    label: 'REVEAL',
  },
  attack: {
    accent: '#fb7185',
    glow: 'rgba(244, 63, 94, 0.72)',
    bg: 'rgba(136, 19, 55, 0.86)',
    border: 'rgba(251, 113, 133, 0.85)',
    label: 'ATTACK',
  },
  block: {
    accent: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.72)',
    bg: 'rgba(12, 74, 110, 0.88)',
    border: 'rgba(56, 189, 248, 0.85)',
    label: 'BLOCKED',
  },
  direct: {
    accent: '#f97316',
    glow: 'rgba(249, 115, 22, 0.72)',
    bg: 'rgba(124, 45, 18, 0.88)',
    border: 'rgba(251, 146, 60, 0.85)',
    label: 'DIRECT DMG',
  },
  heal: {
    accent: '#4ade80',
    glow: 'rgba(74, 222, 128, 0.68)',
    bg: 'rgba(20, 83, 45, 0.88)',
    border: 'rgba(74, 222, 128, 0.85)',
    label: 'HEAL',
  },
  power: {
    accent: '#c084fc',
    glow: 'rgba(192, 132, 252, 0.7)',
    bg: 'rgba(88, 28, 135, 0.88)',
    border: 'rgba(192, 132, 252, 0.85)',
    label: 'POWER',
  },
  cancel: {
    accent: '#f43f5e',
    glow: 'rgba(244, 63, 94, 0.72)',
    bg: 'rgba(127, 29, 29, 0.9)',
    border: 'rgba(251, 113, 133, 0.85)',
    label: 'CANCEL',
  },
  special: {
    accent: '#fbbf24',
    glow: 'rgba(251, 191, 36, 0.68)',
    bg: 'rgba(120, 53, 15, 0.88)',
    border: 'rgba(251, 191, 36, 0.85)',
    label: 'EFFECT',
  },
  ko: {
    accent: '#f43f5e',
    glow: 'rgba(225, 29, 72, 0.85)',
    bg: 'rgba(136, 19, 55, 0.95)',
    border: '#fda4af',
    label: 'KNOCKOUT!',
  },
};

export function defaultStepDurationMs(kind: BattleActionKind): number {
  switch (kind) {
    case 'reveal':
      return 820;
    case 'attack':
      return 1080;
    case 'block':
      return 1080;
    case 'direct':
      return 1020;
    case 'heal':
      return 960;
    case 'power':
      return 920;
    case 'cancel':
      return 1120;
    case 'ko':
      return 1350;
    case 'special':
    default:
      return 980;
  }
}

export function renderActionIcon(kind: BattleActionKind, size = 14): React.ReactNode {
  switch (kind) {
    case 'attack':
      return <Swords size={size} />;
    case 'block':
      return <Shield size={size} />;
    case 'direct':
      return <Flame size={size} />;
    case 'heal':
      return <Heart size={size} />;
    case 'power':
      return <Zap size={size} />;
    case 'cancel':
      return <Ban size={size} />;
    case 'ko':
      return <Skull size={size} />;
    case 'reveal':
    case 'special':
    default:
      return <Sparkles size={size} />;
  }
}

// ============================================================================
// 1. AnimatedActionCard — wrap ANY card / tile / token to shake, lunge, guard
// ============================================================================
export interface AnimatedActionCardProps {
  animState?: CardAnimState;
  /** Change this key on every step so consecutive shakes/lunges replay cleanly */
  animKey?: string | number;
  accentColor?: string;
  glowColor?: string;
  activeBadge?: string | null;
  dimmed?: boolean;
  children: React.ReactNode;
}

export const AnimatedActionCard: React.FC<AnimatedActionCardProps> = ({
  animState = 'idle',
  animKey,
  accentColor,
  glowColor,
  activeBadge,
  dimmed = false,
  children,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const animClass = animState !== 'idle' ? ` anim-${animState}` : '';

  // Restart CSS keyframe cleanly on consecutive steps without unmounting children (zero img flicker!)
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el || animState === 'idle') return;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
  }, [animKey, animState]);

  const badgeStyle = useMemo(() => {
    const bg =
      animState === 'lunge-left' || animState === 'lunge-right'
        ? 'linear-gradient(135deg, #be123c, #e11d48)'
        : animState === 'blocking'
        ? 'linear-gradient(135deg, #0369a1, #0ea5e9)'
        : animState === 'cancelled'
        ? 'linear-gradient(135deg, #7f1d1d, #dc2626)'
        : animState === 'buff'
        ? 'linear-gradient(135deg, #047857, #10b981)'
        : 'linear-gradient(135deg, #b45309, #f59e0b)';
    return {
      background: bg,
      color: '#fff',
      border: '1px solid rgba(255,255,255,0.4)',
    };
  }, [animState]);

  return (
    <div
      ref={cardRef}
      className={`hub-fx-card${animClass}${dimmed ? ' is-dimmed' : ''}`}
      style={
        {
          '--hub-fx-accent': accentColor ?? '#facc15',
          '--hub-fx-glow': glowColor ?? 'rgba(250, 204, 21, 0.6)',
        } as React.CSSProperties
      }
    >
      {activeBadge && (
        <div
          key={`${animKey ?? ''}_${activeBadge}`}
          className="hub-fx-card-badge"
          style={badgeStyle}
        >
          {activeBadge}
        </div>
      )}
      {children}
    </div>
  );
};

// ============================================================================
// 1b. AnimatedBattleTarget — wrap ANY fighter/unit/tile to shake + show VFX
// ============================================================================
export interface AnimatedBattleTargetProps {
  effect?: TargetVfxState;
  effectKey?: string | number;
  floatingText?: string | null;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
  children: React.ReactNode;
}

export const AnimatedBattleTarget: React.FC<AnimatedBattleTargetProps> = ({
  effect = 'idle',
  effectKey,
  floatingText,
  className,
  style,
  title,
  children,
}) => {
  const targetRef = useRef<HTMLDivElement>(null);
  const vfxClass = effect !== 'idle' ? ` vfx-${effect}` : '';

  useLayoutEffect(() => {
    const el = targetRef.current;
    if (!el || effect === 'idle') return;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
  }, [effectKey, effect]);

  return (
    <div
      ref={targetRef}
      title={title}
      className={`hub-fx-target${vfxClass}${className ? ` ${className}` : ''}`}
      style={style}
    >
      <BattleVfxOverlay
        effect={effect}
        effectKey={effectKey}
        floatingText={floatingText}
      />
      {children}
    </div>
  );
};

// ============================================================================
// 2. BattleVfxOverlay — reusable Attack Slash / Block Shield / Heal / Buff VFX
// ============================================================================
export interface BattleVfxOverlayProps {
  effect?: TargetVfxState;
  /** Change this key whenever a new hit/block/buff triggers on this target */
  effectKey?: string | number;
  /** Floating text pill (e.g. "-4 ATK", "🛡️ BLOCKED!", "+3 HP", "+1 PWR") */
  floatingText?: string | null;
}

export const BattleVfxOverlay: React.FC<BattleVfxOverlayProps> = ({
  effect = 'idle',
  effectKey,
  floatingText,
}) => {
  if (effect === 'idle' && !floatingText) return null;

  const pillColors: Record<TargetVfxState, { bg: string; border: string; color: string }> = {
    idle: { bg: '#1e293b', border: '#94a3b8', color: '#fff' },
    hit: { bg: 'linear-gradient(135deg, #9f1239, #e11d48)', border: '#fda4af', color: '#fff' },
    blocked: { bg: 'linear-gradient(135deg, #075985, #0284c7)', border: '#7dd3fc', color: '#f0f9ff' },
    direct: { bg: 'linear-gradient(135deg, #9a3412, #ea580c)', border: '#fdba74', color: '#fff7ed' },
    heal: { bg: 'linear-gradient(135deg, #166534, #16a34a)', border: '#86efac', color: '#f0fdf4' },
    power: { bg: 'linear-gradient(135deg, #581c87, #9333ea)', border: '#e9d5ff', color: '#faf5ff' },
    special: { bg: 'linear-gradient(135deg, #92400e, #d97706)', border: '#fde68a', color: '#fffbeb' },
    ko: { bg: 'linear-gradient(135deg, #4c0519, #be123c)', border: '#fda4af', color: '#fff' },
  };
  const pill = pillColors[effect];

  return (
    <div key={`${effectKey ?? ''}_${effect}`} className="hub-fx-vfx-layer">
      {/* ATTACK HIT: Crimson impact flash + animated dual sword slash arcs */}
      {(effect === 'hit' || effect === 'ko') && (
        <>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: 'inherit',
              background:
                effect === 'ko'
                  ? 'radial-gradient(circle, rgba(244,63,94,0.68) 0%, rgba(136,19,55,0.45) 75%)'
                  : 'radial-gradient(circle, rgba(251,113,133,0.48) 0%, rgba(190,18,60,0.12) 80%)',
              animation: 'hubFxImpactFlash 560ms ease-out forwards',
            }}
          />
          <svg
            viewBox="0 0 160 100"
            preserveAspectRatio="none"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
          >
            <defs>
              <linearGradient id="hubSlashGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fff1f2" />
                <stop offset="45%" stopColor="#fb7185" />
                <stop offset="100%" stopColor="#be123c" />
              </linearGradient>
            </defs>
            <path
              d="M 18 84 Q 78 46 144 12"
              fill="none"
              stroke="url(#hubSlashGrad)"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray="180"
              style={{
                filter: 'drop-shadow(0 0 7px rgba(244,63,94,0.95))',
                animation: 'hubFxSlashSweep 520ms cubic-bezier(0.2, 0.85, 0.35, 1) forwards',
              }}
            />
            <path
              d="M 32 90 Q 86 58 148 28"
              fill="none"
              stroke="#ffe4e6"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray="180"
              style={{
                animation: 'hubFxSlashSweep 520ms 70ms cubic-bezier(0.2, 0.85, 0.35, 1) forwards',
              }}
            />
          </svg>
        </>
      )}

      {/* BLOCKED: Glowing cyan shield dome + radial deflection sparks */}
      {effect === 'blocked' && (
        <>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: 'inherit',
              background: 'radial-gradient(circle, rgba(56,189,248,0.45) 0%, rgba(14,165,233,0.06) 75%)',
              border: '2px solid rgba(125,211,252,0.85)',
              animation: 'hubFxShieldDome 680ms ease-out forwards',
            }}
          />
          <svg
            viewBox="0 0 120 100"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              overflow: 'visible',
            }}
          >
            <g
              style={{
                transformOrigin: '60px 50px',
                animation: 'hubFxShieldDome 680ms ease-out forwards',
              }}
            >
              <path
                d="M60 12 L92 24 L88 58 Q78 80 60 90 Q42 80 32 58 L28 24 Z"
                fill="rgba(56, 189, 248, 0.25)"
                stroke="#7dd3fc"
                strokeWidth="3.5"
                style={{ filter: 'drop-shadow(0 0 8px rgba(56,189,248,0.95))' }}
              />
            </g>
            <g
              stroke="#fde047"
              strokeWidth="2.8"
              strokeLinecap="round"
              style={{
                transformOrigin: '60px 50px',
                animation: 'hubFxSparkBurst 560ms ease-out forwards',
              }}
            >
              <line x1="60" y1="6" x2="60" y2="17" />
              <line x1="98" y1="22" x2="88" y2="30" />
              <line x1="104" y1="54" x2="92" y2="54" />
              <line x1="22" y1="22" x2="32" y2="30" />
              <line x1="16" y1="54" x2="28" y2="54" />
              <line x1="86" y1="84" x2="77" y2="75" />
              <line x1="34" y1="84" x2="43" y2="75" />
            </g>
          </svg>
        </>
      )}

      {/* DIRECT DAMAGE / FIRE / POISON: Jagged amber-orange piercing bolt */}
      {effect === 'direct' && (
        <>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: 'inherit',
              background: 'radial-gradient(circle, rgba(249,115,22,0.45) 0%, rgba(154,52,18,0.08) 78%)',
              animation: 'hubFxImpactFlash 560ms ease-out forwards',
            }}
          />
          <svg
            viewBox="0 0 140 100"
            preserveAspectRatio="none"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
          >
            <polyline
              points="76,4 52,44 74,48 56,94"
              fill="none"
              stroke="#fed7aa"
              strokeWidth="5.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              strokeDasharray="180"
              style={{
                filter: 'drop-shadow(0 0 8px rgba(249,115,22,0.95))',
                animation: 'hubFxSlashSweep 520ms ease-out forwards',
              }}
            />
          </svg>
        </>
      )}

      {/* HEAL: Rising emerald sparkles & soft green aura */}
      {effect === 'heal' && (
        <>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: 'inherit',
              background: 'radial-gradient(circle, rgba(74,222,128,0.34) 0%, transparent 78%)',
              border: '1.5px solid rgba(74,222,128,0.65)',
              animation: 'hubFxImpactFlash 680ms ease-out forwards',
            }}
          />
          <svg
            viewBox="0 0 140 100"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
          >
            {[
              [34, 62, 0],
              [70, 50, 90],
              [106, 64, 150],
            ].map(([cx, cy, delay], idx) => (
              <g
                key={idx}
                stroke="#86efac"
                strokeWidth="3.2"
                strokeLinecap="round"
                style={{
                  animation: `hubFxHealRise 760ms ${delay}ms ease-out forwards`,
                  filter: 'drop-shadow(0 0 5px rgba(34,197,94,0.9))',
                }}
              >
                <line x1={cx - 7} y1={cy} x2={cx + 7} y2={cy} />
                <line x1={cx} y1={cy - 7} x2={cx} y2={cy + 7} />
              </g>
            ))}
          </svg>
        </>
      )}

      {/* POWER BUFF: Violet surge chevrons */}
      {effect === 'power' && (
        <>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: 'inherit',
              background: 'radial-gradient(circle, rgba(192,132,252,0.38) 0%, transparent 78%)',
              border: '1.5px solid rgba(216,180,254,0.75)',
              animation: 'hubFxImpactFlash 680ms ease-out forwards',
            }}
          />
          <svg
            viewBox="0 0 140 100"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
          >
            {[0, 1].map((idx) => (
              <polyline
                key={idx}
                points="46,66 70,44 94,66"
                fill="none"
                stroke="#e9d5ff"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{
                  transform: `translateY(${idx * 16}px)`,
                  filter: 'drop-shadow(0 0 7px rgba(168,85,247,0.95))',
                  animation: `hubFxPowerSurge 720ms ${idx * 100}ms ease-out forwards`,
                }}
              />
            ))}
          </svg>
        </>
      )}

      {/* SPECIAL: Golden aura burst */}
      {effect === 'special' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: 'inherit',
            background: 'radial-gradient(circle, rgba(250,204,21,0.38) 0%, transparent 78%)',
            border: '1.5px solid rgba(253,224,71,0.8)',
            animation: 'hubFxImpactFlash 680ms ease-out forwards',
          }}
        />
      )}

      {/* Floating Combat Number / Callout Pill */}
      {floatingText && (
        <div
          className="hub-fx-float-pill"
          style={{
            background: pill.bg,
            border: `1.5px solid ${pill.border}`,
            color: pill.color,
          }}
        >
          {floatingText}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 3. BattleProjectileLane — Center Clash FX between left & right cards/sides
// ============================================================================
export interface BattleProjectileLaneProps {
  activeStep: BattleStep | null;
  stepKey: string | number;
}

export const BattleProjectileLane: React.FC<BattleProjectileLaneProps> = ({
  activeStep,
  stepKey,
}) => {
  if (!activeStep || activeStep.kind === 'reveal') {
    return (
      <div
        className="font-display"
        style={{
          fontSize: 26,
          fontWeight: 800,
          color: '#facc15',
          textShadow: '0 0 18px rgba(250,204,21,0.5)',
          lineHeight: 1,
          minHeight: 34,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        VS
      </div>
    );
  }

  const theme = BATTLE_ACTION_THEME[activeStep.kind];
  const dirLR = activeStep.actorSide === 0 && activeStep.targetSide === 1;
  const dirRL = activeStep.actorSide === 1 && activeStep.targetSide === 0;
  const isCrossStrike =
    (activeStep.kind === 'attack' || activeStep.kind === 'direct') && (dirLR || dirRL);
  const isBlockClash = activeStep.kind === 'block';
  const isCancel = activeStep.kind === 'cancel';

  return (
    <div
      key={`${stepKey}_${activeStep.id}`}
      style={{
        minHeight: 38,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        overflow: 'visible',
      }}
    >
      {isCrossStrike ? (
        <div
          className={dirLR ? 'hub-fx-projectile-lr' : 'hub-fx-projectile-rl'}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 12px',
            borderRadius: 999,
            background: theme.bg,
            border: `1.5px solid ${theme.border}`,
            color: '#fff',
            fontWeight: 900,
            fontSize: 12.5,
            boxShadow: `0 0 20px ${theme.glow}`,
          }}
        >
          {dirRL && <span>◀</span>}
          {renderActionIcon(activeStep.kind, 15)}
          <span>{activeStep.badge || theme.label}</span>
          {dirLR && <span>▶</span>}
        </div>
      ) : isBlockClash ? (
        <div
          className="hub-fx-banner-pop"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 14px',
            borderRadius: 999,
            background: 'linear-gradient(135deg, #075985, #0284c7)',
            border: '1.5px solid #7dd3fc',
            color: '#f0f9ff',
            fontWeight: 900,
            fontSize: 12.5,
            boxShadow: '0 0 22px rgba(56, 189, 248, 0.75)',
          }}
        >
          <Shield size={15} />
          <span>{activeStep.badge || 'BLOCKED!'}</span>
        </div>
      ) : isCancel ? (
        <div
          className="hub-fx-banner-pop"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 14px',
            borderRadius: 999,
            background: 'linear-gradient(135deg, #7f1d1d, #dc2626)',
            border: '1.5px solid #fda4af',
            color: '#fff',
            fontWeight: 900,
            fontSize: 12.5,
            boxShadow: '0 0 22px rgba(244, 63, 94, 0.75)',
          }}
        >
          <Ban size={15} />
          <span>{activeStep.badge || 'CANCELLED!'}</span>
        </div>
      ) : (
        <div
          className="hub-fx-banner-pop"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 13px',
            borderRadius: 999,
            background: theme.bg,
            border: `1.5px solid ${theme.border}`,
            color: '#fff',
            fontWeight: 800,
            fontSize: 12,
            boxShadow: `0 0 18px ${theme.glow}`,
          }}
        >
          {renderActionIcon(activeStep.kind, 14)}
          <span>{activeStep.badge || theme.label}</span>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 4. BattleStepBanner — Step-by-step narrator + Play/Pause/Step/Speed controls
// ============================================================================
export interface BattleStepPlayerControls {
  activeIndex: number;
  totalSteps: number;
  activeStep: BattleStep | null;
  isPlaying: boolean;
  isPaused: boolean;
  isFinished: boolean;
  speed: BattlePlaybackSpeed;
  setSpeed: (s: BattlePlaybackSpeed) => void;
  togglePause: () => void;
  stepNext: () => void;
  replay: () => void;
  skipToEnd: () => void;
}

export interface BattleStepBannerProps {
  player: BattleStepPlayerControls;
  compact?: boolean;
}

export const BattleStepBanner: React.FC<BattleStepBannerProps> = ({
  player,
  compact = false,
}) => {
  const { activeStep, activeIndex, totalSteps, isPaused, isFinished, speed } = player;
  if (totalSteps === 0) return null;

  const shownStep = activeStep;
  const theme = shownStep
    ? BATTLE_ACTION_THEME[shownStep.kind]
    : BATTLE_ACTION_THEME.special;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 7,
        background: 'rgba(8, 15, 24, 0.84)',
        border: `1.5px solid ${shownStep && !isFinished ? theme.border : 'var(--border-subtle)'}`,
        boxShadow: shownStep && !isFinished ? `0 0 18px ${theme.glow}` : undefined,
        borderRadius: 10,
        padding: compact ? '8px 10px' : '10px 12px',
        transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
      }}
    >
      {/* Top row: Step indicator + playback controls */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 10.5,
              fontWeight: 800,
              padding: '2px 7px',
              borderRadius: 999,
              background: theme.bg,
              border: `1px solid ${theme.border}`,
              color: '#fff',
            }}
          >
            {shownStep ? renderActionIcon(shownStep.kind, 11) : <Sparkles size={11} />}
            {isFinished
              ? `DONE (${totalSteps}/${totalSteps})`
              : `STEP ${Math.min(activeIndex + 1, totalSteps)} / ${totalSteps}`}
          </span>

          {/* Progress Dots */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
            {Array.from({ length: totalSteps }).map((_, i) => {
              const isCur = !isFinished && i === activeIndex;
              const isPast = isFinished || i < activeIndex;
              return (
                <span
                  key={i}
                  style={{
                    width: isCur ? 14 : 6,
                    height: 6,
                    borderRadius: 999,
                    background: isCur
                      ? theme.accent
                      : isPast
                      ? 'rgba(250, 204, 21, 0.65)'
                      : 'rgba(148, 163, 184, 0.28)',
                    transition: 'width 0.18s ease, background 0.18s ease',
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* Playback Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {!isFinished && (
            <>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: '2px 6px', fontSize: 10.5 }}
                onClick={player.togglePause}
                title={isPaused ? 'Resume stepping' : 'Pause stepping'}
              >
                {isPaused ? <Play size={11} /> : <Pause size={11} />}
                {isPaused ? 'Play' : 'Pause'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: '2px 6px', fontSize: 10.5 }}
                onClick={player.stepNext}
                title="Step to next effect"
              >
                <StepForward size={11} /> Step
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: '2px 6px', fontSize: 10.5 }}
                onClick={player.skipToEnd}
                title="Skip to end of clash"
              >
                <SkipForward size={11} />
              </button>
            </>
          )}
          {isFinished && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ padding: '2px 7px', fontSize: 10.5 }}
              onClick={player.replay}
              title="Replay this clash step-by-step"
            >
              <RotateCcw size={11} /> Replay
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{
              padding: '2px 6px',
              fontSize: 10,
              color: 'var(--gold)',
              minWidth: 34,
            }}
            onClick={() =>
              player.setSpeed(speed === 1 ? 1.6 : speed === 1.6 ? 0.7 : 1)
            }
            title="Cycle animation speed (0.7× Slow / 1× Normal / 1.6× Fast)"
          >
            {speed === 0.7 ? '0.7×' : speed === 1.6 ? '1.6×' : '1×'}
          </button>
        </div>
      </div>

      {/* Active Step Callout Text */}
      {shownStep && (
        <div
          key={shownStep.id}
          className="hub-fx-banner-pop"
          style={{
            fontSize: 12.5,
            fontWeight: 700,
            color: '#f8fafc',
            lineHeight: 1.38,
            textAlign: 'left',
          }}
        >
          {shownStep.label}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 5. useBattleStepPlayer — Reusable Step-by-Step Sequencer Hook for ANY Game
// ============================================================================
export interface UseBattleStepPlayerOptions {
  /** Change this key whenever a new clash / combat sequence begins */
  sequenceKey: string | null;
  /** Steps to animate in chronological order */
  steps: BattleStep[];
  /** Default speed multiplier (0.7 = Slow, 1 = Normal, 1.6 = Fast) */
  initialSpeed?: BattlePlaybackSpeed;
  /** Start paused for manual stepping instead of auto-stepping through effects */
  startPaused?: boolean;
}

export function useBattleStepPlayer<T extends BattleStep = BattleStep>({
  sequenceKey,
  steps,
  initialSpeed = 1,
  startPaused = false,
}: {
  sequenceKey: string | null;
  steps: T[];
  initialSpeed?: BattlePlaybackSpeed;
  startPaused?: boolean;
}): BattleStepPlayerControls & {
  activeStep: T | null;
  revealedSteps: T[];
} {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isFinished, setIsFinished] = useState<boolean>(true);
  const [isPaused, setIsPaused] = useState<boolean>(startPaused);
  const [speed, setSpeed] = useState<BattlePlaybackSpeed>(initialSpeed);
  const [replayNonce, setReplayNonce] = useState<number>(0);

  const lastSeqKeyRef = useRef<string | null>(null);
  const startPausedRef = useRef<boolean>(startPaused);
  startPausedRef.current = startPaused;

  // Reset & start playing whenever a new sequence arrives (or replay is requested)
  useEffect(() => {
    const fullKey = sequenceKey ? `${sequenceKey}#${replayNonce}` : null;
    if (!sequenceKey || steps.length === 0) {
      lastSeqKeyRef.current = null;
      setActiveIndex(0);
      setIsFinished(true);
      return;
    }
    if (lastSeqKeyRef.current === fullKey) return;
    lastSeqKeyRef.current = fullKey;
    setActiveIndex(0);
    setIsFinished(false);
    setIsPaused(startPausedRef.current);
  }, [sequenceKey, steps.length, replayNonce]);

  // Auto-advance timer when playing & not paused
  useEffect(() => {
    if (isFinished || isPaused || steps.length === 0) return;
    const step = steps[activeIndex];
    if (!step) {
      setIsFinished(true);
      return;
    }
    const baseMs = step.durationMs ?? defaultStepDurationMs(step.kind);
    const delayMs = Math.max(260, Math.round(baseMs / speed));

    const timer = setTimeout(() => {
      if (activeIndex + 1 < steps.length) {
        setActiveIndex((prev) => prev + 1);
      } else {
        setIsFinished(true);
      }
    }, delayMs);

    return () => clearTimeout(timer);
  }, [activeIndex, isFinished, isPaused, speed, steps]);

  const togglePause = useCallback(() => {
    if (isFinished) return;
    setIsPaused((p) => !p);
  }, [isFinished]);

  const stepNext = useCallback(() => {
    if (steps.length === 0) return;
    setIsPaused(true);
    setActiveIndex((prev) => {
      if (prev + 1 < steps.length) return prev + 1;
      setIsFinished(true);
      return prev;
    });
  }, [steps.length]);

  const skipToEnd = useCallback(() => {
    if (steps.length === 0) return;
    setActiveIndex(Math.max(0, steps.length - 1));
    setIsFinished(true);
    setIsPaused(false);
  }, [steps.length]);

  const replay = useCallback(() => {
    if (!sequenceKey || steps.length === 0) return;
    setIsPaused(false);
    setReplayNonce((n) => n + 1);
  }, [sequenceKey, steps.length]);

  const activeStep =
    steps.length > 0
      ? steps[Math.min(activeIndex, steps.length - 1)] ?? null
      : null;

  const revealedSteps = useMemo(() => {
    if (steps.length === 0) return [];
    if (isFinished) return steps;
    return steps.slice(0, activeIndex + 1);
  }, [steps, activeIndex, isFinished]);

  return {
    activeIndex,
    totalSteps: steps.length,
    activeStep,
    revealedSteps,
    isPlaying: !isFinished && steps.length > 0,
    isPaused,
    isFinished,
    speed,
    setSpeed,
    togglePause,
    stepNext,
    replay,
    skipToEnd,
  };
}
