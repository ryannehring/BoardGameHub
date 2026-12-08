import React from 'react';
import {
  Flame,
  Fuel,
  Pickaxe,
  Radio,
  Sparkles,
  Wrench,
  Zap,
  ZoomIn,
} from 'lucide-react';
import { getDrillerCardDef, MINERAL_INFO } from './data';
import type {
  DrillerCardDef,
  DrillerCardInstance,
  MechId,
  MineralType,
} from './types';

/** Bespoke illustrated industrial mining mech SVG (4 player rigs + MAYDAY Corp Bot) */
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

  switch (mechId) {
    case 'titan':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="dr-svg-art">
          <defs>
            <linearGradient id="titan-armor" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="60%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
          </defs>
          {/* Exhaust stacks */}
          <rect x="17" y="10" width="5" height="14" rx="2" fill="#475569" stroke="#cbd5e1" strokeWidth="1.2" />
          <rect x="42" y="10" width="5" height="14" rx="2" fill="#475569" stroke="#cbd5e1" strokeWidth="1.2" />
          {/* Treads */}
          <rect x="10" y="46" width="18" height="12" rx="5" fill="#1e293b" stroke="#94a3b8" strokeWidth="2" />
          <rect x="36" y="46" width="18" height="12" rx="5" fill="#1e293b" stroke="#94a3b8" strokeWidth="2" />
          {/* Chassis */}
          <rect x="15" y="19" width="34" height="29" rx="6" fill="url(#titan-armor)" stroke="#fef3c7" strokeWidth="1.8" />
          {/* Hazard stripes */}
          <path d="M18,41 L24,41 L21,46 L16,46 Z M29,41 L35,41 L32,46 L26,46 Z M40,41 L46,41 L43,46 L37,46 Z" fill="#1c1917" />
          {/* Cockpit dome */}
          <rect x="22" y="24" width="20" height="11" rx="4" fill="#0f172a" stroke="#fde68a" strokeWidth="1.4" />
          <path d="M25,27 L39,27 L37,32 L27,32 Z" fill="#38bdf8" opacity="0.85" />
          {/* Huge spiral bore drill on right arm */}
          <polygon points="49,25 62,33 49,41" fill="#e2e8f0" stroke="#475569" strokeWidth="1.6" />
          <line x1="52" y1="28" x2="52" y2="38" stroke="#64748b" strokeWidth="1.5" />
          <line x1="56" y1="30" x2="56" y2="36" stroke="#64748b" strokeWidth="1.5" />
          {/* Claw arm left */}
          <path d="M15,28 L6,28 L4,34 L9,38 L15,36" fill="none" stroke="#cbd5e1" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'strider':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="dr-svg-art">
          <defs>
            <linearGradient id="strider-armor" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#7dd3fc" />
              <stop offset="55%" stopColor="#0284c7" />
              <stop offset="100%" stopColor="#0c4a6e" />
            </linearGradient>
          </defs>
          {/* Agile articulated legs */}
          <path d="M20,40 L11,48 L15,57" fill="none" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M44,40 L53,48 L49,57" fill="none" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          {/* Jump-jet flames */}
          <polygon points="15,43 11,51 19,48" fill="#fb923c" />
          <polygon points="49,43 53,51 45,48" fill="#fb923c" />
          {/* Sleek jet-pack wings */}
          <polygon points="14,22 6,34 17,36" fill="#0369a1" stroke="#bae6fd" strokeWidth="1.4" />
          <polygon points="50,22 58,34 47,36" fill="#0369a1" stroke="#bae6fd" strokeWidth="1.4" />
          {/* Main pod */}
          <ellipse cx="32" cy="30" rx="16" ry="15" fill="url(#strider-armor)" stroke="#e0f2fe" strokeWidth="1.8" />
          {/* Visor */}
          <path d="M21,26 Q32,19 43,26 Q32,33 21,26 Z" fill="#082f49" stroke="#7dd3fc" strokeWidth="1.4" />
          <circle cx="32" cy="26" r="3" fill="#fef08a" />
          {/* Antenna */}
          <line x1="32" y1="15" x2="32" y2="8" stroke="#bae6fd" strokeWidth="2" />
          <circle cx="32" cy="7" r="2.5" fill="#38bdf8" />
        </svg>
      );

    case 'hauler':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="dr-svg-art">
          <defs>
            <linearGradient id="hauler-armor" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6ee7b7" />
              <stop offset="55%" stopColor="#059669" />
              <stop offset="100%" stopColor="#064e3b" />
            </linearGradient>
          </defs>
          {/* Rear cargo hopper filled with gems */}
          <polygon points="10,20 34,20 32,37 12,37" fill="#1e293b" stroke="#6ee7b7" strokeWidth="1.8" />
          <polygon points="16,19 21,12 26,19" fill="#facc15" />
          <polygon points="23,19 28,13 32,19" fill="#38bdf8" />
          {/* Heavy cab */}
          <rect x="33" y="22" width="21" height="23" rx="4" fill="url(#hauler-armor)" stroke="#d1fae5" strokeWidth="1.8" />
          <rect x="38" y="26" width="12" height="8" rx="2" fill="#0f172a" stroke="#a7f3d0" strokeWidth="1.3" />
          <rect x="40" y="28" width="8" height="4" rx="1" fill="#fde047" opacity="0.85" />
          {/* Bed & bumper */}
          <rect x="8" y="36" width="48" height="10" rx="3" fill="url(#hauler-armor)" stroke="#d1fae5" strokeWidth="1.6" />
          {/* Oversized mining wheels */}
          <circle cx="19" cy="49" r="8" fill="#1e293b" stroke="#94a3b8" strokeWidth="2.5" />
          <circle cx="19" cy="49" r="3" fill="#34d399" />
          <circle cx="45" cy="49" r="8" fill="#1e293b" stroke="#94a3b8" strokeWidth="2.5" />
          <circle cx="45" cy="49" r="3" fill="#34d399" />
        </svg>
      );

    case 'vector':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="dr-svg-art">
          <defs>
            <linearGradient id="vector-armor" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#d8b4fe" />
              <stop offset="55%" stopColor="#9333ea" />
              <stop offset="100%" stopColor="#3b0764" />
            </linearGradient>
          </defs>
          {/* Floating drone satellites */}
          <circle cx="11" cy="18" r="5" fill="#1e1b4b" stroke="#e9d5ff" strokeWidth="1.5" />
          <circle cx="11" cy="18" r="2" fill="#38bdf8" />
          <circle cx="53" cy="18" r="5" fill="#1e1b4b" stroke="#e9d5ff" strokeWidth="1.5" />
          <circle cx="53" cy="18" r="2" fill="#38bdf8" />
          {/* Relay dish */}
          <path d="M24,14 Q32,6 40,14" fill="none" stroke="#e9d5ff" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="32" y1="10" x2="32" y2="20" stroke="#e9d5ff" strokeWidth="2" />
          {/* Hexagonal hover hull */}
          <polygon points="20,20 44,20 51,34 44,46 20,46 13,34" fill="url(#vector-armor)" stroke="#f3e8ff" strokeWidth="1.8" />
          {/* Core lens */}
          <circle cx="32" cy="33" r="8" fill="#0f172a" stroke="#c084fc" strokeWidth="1.8" />
          <circle cx="32" cy="33" r="4" fill="#38bdf8" />
          {/* Repulsor rings */}
          <ellipse cx="32" cy="53" rx="14" ry="3.5" fill="none" stroke="#a855f7" strokeWidth="2" opacity="0.85" />
          <ellipse cx="32" cy="57" rx="9" ry="2" fill="none" stroke="#38bdf8" strokeWidth="1.6" opacity="0.7" />
        </svg>
      );
  }
};

/** Faceted 3D-shaded Mineral Gem SVG */
export const MineralGemSvg: React.FC<{ mineral: MineralType; size?: number }> = ({
  mineral,
  size = 20,
}) => {
  const palette: Record<MineralType, { top: string; mid: string; dark: string; rim: string }> = {
    silver: { top: '#f8fafc', mid: '#cbd5e1', dark: '#64748b', rim: '#ffffff' },
    gold: { top: '#fef08a', mid: '#f59e0b', dark: '#92400e', rim: '#fef9c3' },
    sapphire: { top: '#bae6fd', mid: '#0284c7', dark: '#0c4a6e', rim: '#e0f2fe' },
    emerald: { top: '#a7f3d0', mid: '#10b981', dark: '#064e3b', rim: '#d1fae5' },
    ruby: { top: '#fecdd3', mid: '#e11d48', dark: '#881337', rim: '#ffe4e6' },
  };
  const p = palette[mineral];

  if (mineral === 'silver' || mineral === 'gold') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className="dr-svg-art">
        {/* Chunky metallic ore nugget / ingot */}
        <polygon points="7,6 21,6 25,13 20,23 8,23 3,13" fill={p.mid} stroke={p.dark} strokeWidth="1.6" />
        <polygon points="7,6 21,6 18,12 10,12" fill={p.top} />
        <polygon points="10,12 18,12 20,23 8,23" fill={p.mid} />
        <polygon points="21,6 25,13 20,23 18,12" fill={p.dark} opacity="0.55" />
        <line x1="9" y1="8.5" x2="15" y2="8.5" stroke={p.rim} strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className="dr-svg-art">
      {/* Faceted crystal gem */}
      <polygon points="14,2 24,10 20,25 8,25 4,10" fill={p.mid} stroke={p.dark} strokeWidth="1.5" />
      <polygon points="14,2 24,10 14,13 4,10" fill={p.top} />
      <polygon points="14,13 24,10 20,25 14,25" fill={p.dark} opacity="0.5" />
      <polygon points="14,2 18,10 14,13 10,10" fill={p.rim} opacity="0.55" />
    </svg>
  );
};

/** Physical Drone Token SVG */
export const DroneTokenSvg: React.FC<{ ready: boolean; size?: number }> = ({ ready, size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="dr-svg-art">
    <line x1="6" y1="10" x2="26" y2="10" stroke={ready ? '#94a3b8' : '#475569'} strokeWidth="2" />
    <ellipse cx="7" cy="9" rx="5" ry="2" fill={ready ? '#7dd3fc' : '#334155'} />
    <ellipse cx="25" cy="9" rx="5" ry="2" fill={ready ? '#7dd3fc' : '#334155'} />
    <rect
      x="10"
      y="12"
      width="12"
      height="10"
      rx="4"
      fill={ready ? '#1e293b' : '#0f172a'}
      stroke={ready ? '#38bdf8' : '#475569'}
      strokeWidth="1.8"
    />
    <circle cx="16" cy="17" r="3" fill={ready ? '#38bdf8' : '#475569'} />
    <path d="M12,22 L10,27 M20,22 L22,27" stroke={ready ? '#94a3b8' : '#475569'} strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

/** Bespoke illustrated card artwork window for every card archetype */
export const CardArtworkSvg: React.FC<{ def: DrillerCardDef }> = ({ def }) => {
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
  buyLabel?: string;
  isHeld?: boolean;
  isUpkeepHoldable?: boolean;
  onBurn?: () => void;
  onPlay?: () => void;
  onBuy?: () => void;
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
  buyLabel,
  isHeld = false,
  isUpkeepHoldable = false,
  onBurn,
  onPlay,
  onBuy,
  onToggleHold,
  onPickRepair,
  onInspect,
}) => {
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
            ? 'HULL DAMAGE'
            : def.tier === 'advanced'
            ? 'ADV ACTION'
            : def.tier === 'basic'
            ? 'ACTION'
            : 'STARTER'}
        </span>
        {onInspect && <ZoomIn size={13} className="dr-tcard-zoom-icon" />}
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
      {mode === 'hand' && !isUpkeepHoldable && (onBurn || onPlay) && (
        <div className="dr-tcard-actions">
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
              <Zap size={11} /> {def.fuelCost > 0 ? `Play (-${def.fuelCost}F)` : 'Play'}
            </button>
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
}> = ({ mineral, price }) => (
  <div
    className="dr-price-plaque"
    style={{ '--gem-color': MINERAL_INFO[mineral].color } as React.CSSProperties}
    title={`${MINERAL_INFO[mineral].name}: sells for ${price} Credits`}
  >
    <MineralGemSvg mineral={mineral} size={18} />
    <span className="dr-plaque-name">{MINERAL_INFO[mineral].name}</span>
    <strong className="dr-plaque-price">{price} Cr</strong>
  </div>
);
