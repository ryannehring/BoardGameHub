import React from 'react';
import { IDOL_BACK_URL, resourceUrl } from '../assets';
import type { PlayerColor, Res, ResBag, TravelIcon } from '../types';
import { TRAVEL_GLYPH } from './ArnakBoard';

export const RES_ORDER: Res[] = ['coin', 'compass', 'tablet', 'arrowhead', 'jewel'];
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const glyphs = (icons: readonly TravelIcon[]) => icons.map((i) => TRAVEL_GLYPH[i]).join('');

export const TravelChip: React.FC<{ icon: TravelIcon }> = ({ icon }) => (
  <span className={`arnak-travel-icon ${icon}`} role="img" aria-label={icon}>
    {TRAVEL_GLYPH[icon]}
  </span>
);

/** A price in small pictures: "2 [coin] 1 [jewel]". */
export const Cost: React.FC<{ bag: ResBag; idol?: boolean }> = ({ bag, idol }) => {
  const parts = RES_ORDER.filter((k) => (bag[k] ?? 0) > 0);
  if (!parts.length && !idol) return <span className="arnak-cost">nothing</span>;
  return (
    <span className="arnak-cost">
      {idol && (
        <>
          1<img src={IDOL_BACK_URL} alt="idol" />
        </>
      )}
      {parts.map((k) => (
        <React.Fragment key={k}>
          {bag[k]}
          <img src={resourceUrl(k)} alt={k} />
        </React.Fragment>
      ))}
    </span>
  );
};

const TENT_PALETTE: Record<PlayerColor, { main: string; shade: string; light: string }> = {
  red: { main: '#cc3d26', shade: '#7d1e12', light: '#e9674c' },
  blue: { main: '#2c7fc2', shade: '#174875', light: '#58a8e8' },
  green: { main: '#3c9632', shade: '#1e541a', light: '#65be58' },
  yellow: { main: '#d4a622', shade: '#7d5d0a', light: '#f0ca54' },
};

export const ExpeditionTent: React.FC<{ color: PlayerColor; active?: boolean }> = ({
  color,
  active,
}) => {
  const p = TENT_PALETTE[color];
  return (
    <div className="arnak-tent-wrap">
      {active && <div className="arnak-tent-halo" />}
      <svg width="52" height="40" viewBox="0 0 64 48" aria-hidden="true">
        <defs>
          <linearGradient id={`tent-${color}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={p.light} />
            <stop offset="55%" stopColor={p.main} />
            <stop offset="100%" stopColor={p.shade} />
          </linearGradient>
        </defs>
        {/* Tent ridge & sides */}
        <path
          d="M6 42 L24 10 L44 10 L60 42 Z"
          fill={`url(#tent-${color})`}
          stroke="#1b1109"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Shaded front flap */}
        <path
          d="M6 42 L24 10 L36 42 Z"
          fill={p.shade}
          opacity="0.72"
          stroke="#1b1109"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Warm tent doorway */}
        <path d="M16 42 L24 22 L29 42 Z" fill="#23160d" />
        <path d="M20 42 L24 29 L27 42 Z" fill={active ? '#f8ca64' : '#573a1d'} opacity="0.82" />
        {/* Guy ropes & pole tip */}
        <line x1="24" y1="7" x2="24" y2="12" stroke="#f0d39c" strokeWidth="2" />
        <line x1="44" y1="7" x2="44" y2="12" stroke="#f0d39c" strokeWidth="2" />
        <line x1="24" y1="10" x2="44" y2="10" stroke="#ffe5a8" strokeWidth="1.8" />
      </svg>
    </div>
  );
};

/** The compass rings behind every window on a big screen. */
export const AstrolabeRingsSvg: React.FC = () => (
  <svg className="arnak-astrolabe-rings" viewBox="0 0 540 540" aria-hidden="true">
    <defs>
      <radialGradient id="astro-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="rgba(255, 218, 126, 0.28)" />
        <stop offset="55%" stopColor="rgba(231, 184, 92, 0.08)" />
        <stop offset="100%" stopColor="rgba(231, 184, 92, 0)" />
      </radialGradient>
    </defs>
    <circle cx="270" cy="270" r="250" fill="url(#astro-glow)" />
    <circle cx="270" cy="270" r="236" fill="none" stroke="rgba(244, 206, 126, 0.25)" strokeWidth="1" />
    <circle cx="270" cy="270" r="198" fill="none" stroke="rgba(244, 206, 126, 0.55)" strokeWidth="1.4" />
    <circle cx="270" cy="270" r="168" fill="none" stroke="rgba(244, 206, 126, 0.35)" strokeWidth="1" strokeDasharray="6 6" />
    <polygon
      points="270,46 494,270 270,494 46,270"
      fill="none"
      stroke="rgba(244, 206, 126, 0.22)"
      strokeWidth="1"
    />
    {/* Compass diamond nodes */}
    {[0, 90, 180, 270].map((deg) => (
      <g key={deg} transform={`rotate(${deg} 270 270)`}>
        <polygon points="270,64 276,72 270,80 264,72" fill="#ffe49e" opacity="0.85" />
      </g>
    ))}
    {[45, 135, 225, 315].map((deg) => (
      <g key={deg} transform={`rotate(${deg} 270 270)`}>
        <circle cx="270" cy="72" r="3.5" fill="#f2ca78" opacity="0.72" />
      </g>
    ))}
  </svg>
);
