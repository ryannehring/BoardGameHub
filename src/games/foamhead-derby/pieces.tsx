import React from 'react';
import { Check, X } from 'lucide-react';
import { badgeFit } from '../../hub/words';
import { DERBY_ART, cardArt, mascotArt } from './assets';
import {
  MASCOTS,
  MASCOT_PAYOUTS,
  SIDE_BETS,
  SIDE_BET_PAYOUTS,
  TIER_NAMES,
  cardTitle,
} from './data';
import { money } from './payout';
import type { DerbyPlayer, MascotId, RaceCard, SideBetId, Ticket, TicketRisk, TicketStack, TicketTier } from './types';

export { money, signedMoney } from './payout';

/** Small icon/avatar for a betting stack (mascot portrait or YES/NO badge). */
export const StackPic: React.FC<{ stack: TicketStack; alt?: string }> = ({ stack, alt = '' }) => {
  if (stack === 'yes') {
    return (
      <i className="fd-pic is-yes" role={alt ? 'img' : undefined} aria-label={alt || undefined}>
        <Check strokeWidth={3} aria-hidden="true" />
      </i>
    );
  }
  if (stack === 'no') {
    return (
      <i className="fd-pic is-no" role={alt ? 'img' : undefined} aria-label={alt || undefined}>
        <X strokeWidth={3} aria-hidden="true" />
      </i>
    );
  }
  return <img className="fd-pic" src={mascotArt(stack)} alt={alt} draggable={false} />;
};

/** Official Hot Streak racing card scan. */
export const RaceCardFace: React.FC<{
  card: Pick<RaceCard, 'artKey' | 'kind' | 'who' | 'steps' | 'swerve'>;
  className?: string;
  brief?: boolean;
}> = ({ card, className = '', brief }) => {
  const title = card.who ? `${MASCOTS[card.who].name}: ${cardTitle(card)}` : cardTitle(card);
  return (
    <div className={`fd-card-img ${className}`} data-brief={brief || undefined} title={title}>
      <img src={cardArt(card.artKey)} alt={title} draggable={false} />
    </div>
  );
};

export const CardBack: React.FC<{ className?: string }> = ({ className = '' }) => (
  <img className={`fd-cardback ${className}`} src={DERBY_ART.cardBack} alt="" draggable={false} />
);

/** Crisp upright YES/NO Side Bet card matching the exact official wording. */
export const SideBetCard: React.FC<{
  id: SideBetId;
  yes: boolean;
  compact?: boolean;
  className?: string;
}> = ({ id, yes, compact, className = '' }) => {
  const def = SIDE_BETS[id];
  return (
    <div className={`fd-sidebet ${className}`} data-yes={yes || undefined} data-compact={compact || undefined}>
      <span className="fd-sidebet-tag">{yes ? 'SIDE BET · YES!' : 'SIDE BET'}</span>
      <strong>{compact ? def.short : def.question}</strong>
      {!compact && def.note && <small>{def.note}</small>}
      <span className="fd-sidebet-state">{yes ? '✓ YES — CONDITION MET' : 'NO (flips to YES if met)'}</span>
    </div>
  );
};

export const Confetti: React.FC = () => (
  <span className="fd-confetti" aria-hidden="true">
    {Array.from({ length: 34 }, (_, i) => (
      <i
        key={i}
        style={
          {
            left: `${(i * 37) % 100}%`,
            '--turn': `${(i * 83) % 360}deg`,
            '--late': `${((i * 29) % 12) / 10}s`,
            '--fall': `${2.2 + ((i * 17) % 14) / 10}s`,
            '--hue': (i * 67) % 360,
          } as React.CSSProperties
        }
      />
    ))}
  </span>
);

/** Compact betting ticket chip displaying exact Safe/Risky payouts and Final double badge. */
export const TicketBadge: React.FC<{
  ticket: Pick<Ticket, 'stack' | 'tier' | 'risk' | 'doubled'>;
  partyMode?: boolean;
  children?: React.ReactNode;
}> = ({ ticket, partyMode, children }) => {
  const mult = ticket.doubled ? 2 : 1;
  const isSide = ticket.stack === 'yes' || ticket.stack === 'no';
  const accent = isSide ? (ticket.stack === 'yes' ? '#16a34a' : '#dc2626') : MASCOTS[ticket.stack as MascotId].color;
  const label = isSide ? ticket.stack.toUpperCase() : MASCOTS[ticket.stack as MascotId].name;

  return (
    <div
      className="fd-ticket"
      data-risk={partyMode ? 'party' : ticket.risk}
      data-doubled={ticket.doubled || undefined}
      style={{ '--slip': accent } as React.CSSProperties}
    >
      <StackPic stack={ticket.stack} />
      <div className="fd-ticket-info">
        <div className="fd-ticket-top">
          <strong>{label}</strong>
          <em>{partyMode ? 'Party Bet' : TIER_NAMES[ticket.tier].replace(' Bet', '')}</em>
          {!partyMode && (
            <span className="fd-risk-pill" data-risk={ticket.risk}>
              {ticket.risk === 'risky' ? 'RISKY' : 'SAFE'}
            </span>
          )}
          {ticket.doubled && <span className="fd-double-pill">×2</span>}
        </div>
        <div className="fd-ticket-pays">
          {partyMode ? (
            isSide ? (
              <span>Split <b>$18</b> pot{ticket.doubled ? ' (your share ×2)' : ''}</span>
            ) : (
              <span>Split <b>$18</b> / <b>$12</b> / <b>$6</b>{ticket.doubled ? ' (your share ×2)' : ''}</span>
            )
          ) : isSide ? (
            <>
              <span>✓ <b>{money(SIDE_BET_PAYOUTS[ticket.tier][ticket.risk][0] * mult)}</b></span>
              <span>✗ <b>{money(SIDE_BET_PAYOUTS[ticket.tier][ticket.risk][1] * mult)}</b></span>
            </>
          ) : (
            <>
              <span>1st <b>{money(MASCOT_PAYOUTS[ticket.tier][ticket.risk][0] * mult)}</b></span>
              <span>2nd <b>{money(MASCOT_PAYOUTS[ticket.tier][ticket.risk][1] * mult)}</b></span>
              <span>3rd <b>{money(MASCOT_PAYOUTS[ticket.tier][ticket.risk][2] * mult)}</b></span>
            </>
          )}
        </div>
        {children}
      </div>
    </div>
  );
};

export function payoutLine(stack: TicketStack, tier: TicketTier, risk: TicketRisk): string {
  if (stack === 'yes' || stack === 'no') {
    const [ok, bad] = SIDE_BET_PAYOUTS[tier][risk];
    return `${money(ok)} if right · ${money(bad)} if wrong`;
  }
  const [p1, p2, p3] = MASCOT_PAYOUTS[tier][risk];
  return `1st ${money(p1)} · 2nd ${money(p2)} · 3rd ${money(p3)}`;
}

export const initials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : parts[0]?.[1] ?? '')).toUpperCase();
};

export const PlayerDot: React.FC<{ player: Pick<DerbyPlayer, 'name' | 'color'>; className?: string }> = ({
  player,
  className = '',
}) => (
  <i className={`fd-dot ${className}`} style={{ background: player.color }} title={player.name}>
    <span style={badgeFit(initials(player.name))}>{initials(player.name)}</span>
  </i>
);

export const MascotName: React.FC<{ id: MascotId }> = ({ id }) => (
  <b className="fd-mname" style={{ '--slip': MASCOTS[id].color } as React.CSSProperties}>
    {MASCOTS[id].name}
  </b>
);
