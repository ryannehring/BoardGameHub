import React from 'react';
import { BatteryCharging, Star, ZoomIn } from 'lucide-react';
import { DRILLERS_ASSETS } from './assets';
import { MECH_BY_ID } from './data';
import { amount } from './engine';
import { canBeBurned, playText, priceText, shortText, signed } from './tell';
import type { DrillerCardDef, MechId, MineralType } from './types';

const Mayday: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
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

/** A digger. MAYDAY, the robot, has a picture of its own. */
export const DiggerImg: React.FC<{ mechId: MechId; robot?: boolean; size?: number }> = ({ mechId, robot = false, size = 48 }) => (
  robot ? <Mayday size={size} /> : <img src={DRILLERS_ASSETS.mechs[MECH_BY_ID[mechId].mechColor]} alt="" width={size} height={size} draggable={false} />
);

export const OreImg: React.FC<{ mineral: MineralType; size?: number }> = ({ mineral, size = 20 }) => (
  <img src={DRILLERS_ASSETS.minerals[mineral]} alt="" width={size} height={size} draggable={false} />
);

export const DroneImg: React.FC<{ ready: boolean; size?: number }> = ({ ready, size = 22 }) => (
  <img src={ready ? DRILLERS_ASSETS.tokens.droneReady : DRILLERS_ASSETS.tokens.droneSpent} alt="" width={size} height={size} data-used={!ready || undefined} draggable={false} />
);

export const CreditImg: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <img src={DRILLERS_ASSETS.tokens.credit} alt="" width={size} height={size} draggable={false} />
);

/** Points at the end of the game: the star with a number is the same everywhere. */
export const Points: React.FC<{ n: number }> = ({ n }) => (
  <span className="dr-points" data-less={n < 0 || undefined} role="img" aria-label={amount(n, 'point')}><Star size={11} fill="currentColor" aria-hidden="true" />{signed(n)}</span>
);

/** Comes with most tunnels and every barrier. An advanced card needs one. */
export const Battery: React.FC = () => <span className="dr-battery" role="img" aria-label="with a battery"><BatteryCharging size={14} aria-hidden="true" /></span>;

interface DrillerCardProps {
  def: DrillerCardDef;
  /** Without the buttons to burn and to play it, the card says what they would bring. */
  full?: boolean;
  /** Kept, or chosen. */
  marked?: boolean;
  onRead?: (def: DrillerCardDef) => void;
  /** The buttons at the bottom. */
  children?: React.ReactNode;
}

export const DrillerCard: React.FC<DrillerCardProps> = ({ def, full = false, marked = false, onRead, children }) => {
  const price = priceText(def);
  const top = (
    <>
      <b>{def.name}</b>
      <span className="dr-card-art">
        <img src={DRILLERS_ASSETS.cards[def.id]} alt="" draggable={false} />
        {def.vp !== 0 && <Points n={def.vp} />}
        {onRead && <ZoomIn size={15} aria-hidden="true" />}
      </span>
    </>
  );
  return (
    <article className="dr-card" data-kind={def.kind} data-tier={def.tier} data-marked={marked || undefined}>
      {onRead ? <button type="button" className="dr-card-top" onClick={() => onRead(def)} aria-label={`Show ${def.name} larger`}>{top}</button> : <div className="dr-card-top">{top}</div>}
      <div className="dr-card-text">
        {full && canBeBurned(def) && <p><b>Burn:</b> {amount(def.burnFuel, 'fuel')}</p>}
        <p>{full && def.kind !== 'permanent' && <b>Play{price && ` for ${price}`}: </b>}{full ? playText(def) : shortText(def)}</p>
      </div>
      {children && <footer>{children}</footer>}
    </article>
  );
};
