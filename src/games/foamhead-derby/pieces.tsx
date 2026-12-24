import React from 'react';
import { BrickWall, Camera, Footprints, Hourglass, Layers, Rocket, Snail, Sparkles, Tornado, Zap, createLucideIcon, type LucideIcon } from 'lucide-react';
import { badgeFit } from '../../hub/words';
import { DERBY_ART, mascotArt } from './assets';
import { LONG_SHOTS, MASCOTS, cardFootnote, cardText, cardTitle } from './data';
import type { DerbyPlayer, LongShotId, MascotId, MoveKind, RaceCard, Slip } from './types';

const CROWD_ART: Partial<Record<MoveKind, string>> = {
  wave: '/assets/foamhead-derby/foamhand.webp',
  spill: '/assets/foamhead-derby/nachos.webp',
  pep: '/assets/foamhead-derby/whistle.webp',
  swap: '/assets/foamhead-derby/arrows.webp',
};

export const money = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(n)}`;
export const signedMoney = (n: number) => `${n > 0 ? '+' : ''}${money(n)}`;

/** Three dominoes, the first two on their way down. */
const DominoIcon: LucideIcon = createLucideIcon('dominoes', [
  ['rect', { x: '18.2', y: '6', width: '3.2', height: '14', rx: '0.8', key: 'a' }],
  ['rect', { x: '10.2', y: '6', width: '3.2', height: '14', rx: '0.8', transform: 'rotate(20 13.4 20)', key: 'b' }],
  ['rect', { x: '2.2', y: '6', width: '3.2', height: '14', rx: '0.8', transform: 'rotate(38 5.4 20)', key: 'c' }],
]);
const SHOT_LOOK: Record<LongShotId, readonly [icon: LucideIcon, color: string]> = {
  bonk: [BrickWall, '#ffb48f'], photo: [Camera, '#a9d4ff'], muddy: [Footprints, '#e2bd8a'], clean: [Sparkles, '#fff0a3'],
  pileup: [Layers, '#ffb3c7'], domino: [DominoIcon, '#ffd84d'], blowout: [Rocket, '#ff9f9f'], stuck: [Snail, '#c5e8a0'],
  alldown: [Tornado, '#c9d3e8'], quick: [Zap, '#9ff0e0'], marathon: [Hourglass, '#e3c6ff'],
};

/** What a slip bets on, as a small picture: the mascot, or the sign of the long shot. */
export const SlipPic: React.FC<{ slip: Pick<Slip, 'mascot' | 'longShot'>; alt?: string }> = ({ slip, alt = '' }) => {
  if (slip.mascot) return <img className="fd-pic" src={mascotArt(slip.mascot)} alt={alt} />;
  const [Icon, color] = SHOT_LOOK[slip.longShot!];
  return <i className="fd-pic is-shot" style={{ background: color }} role={alt ? 'img' : undefined} aria-label={alt || undefined}><Icon aria-hidden="true" strokeWidth={2.4} /></i>;
};

type CardLook = Pick<RaceCard, 'move' | 'who' | 'steps'>;

/** The front of a race card. Sizes with its font size, from a phone's hand up to the TV. `does` replaces the general text, on a board where it does something else. */
export const RaceCardFace: React.FC<{ card: CardLook; className?: string; brief?: boolean; does?: string }> = ({ card, className = '', brief, does }) => {
  const mascot = card.who ? MASCOTS[card.who] : null;
  const art = card.who
    ? mascotArt(card.who, card.move === 'slip' ? 'fall' : card.move === 'run' ? 'runa' : card.move === 'shove' ? 'runb' : 'stand')
    : CROWD_ART[card.move];
  const counts = card.move === 'run' || card.move === 'shove';
  const footnote = does ? null : cardFootnote(card);
  return (
    <div
      className={`fd-card ${className}`}
      data-move={card.move}
      style={{ '--card': mascot?.color ?? '#7c3aed', '--card-ink': mascot?.ink ?? '#fff' } as React.CSSProperties}
    >
      <header>{mascot?.name ?? 'Everyone'}</header>
      <div className="fd-card-art">
        <img src={art} alt="" />
        {counts && <b>{card.steps}</b>}
      </div>
      <strong>{counts ? (card.move === 'run' ? 'Run' : 'Barge') : cardTitle(card)}</strong>
      {!brief && <p>{does ?? cardText(card)}</p>}
      {!brief && footnote && <small>{footnote}</small>}
    </div>
  );
};

export const Confetti: React.FC = () => (
  <span className="fd-confetti" aria-hidden="true">
    {Array.from({ length: 34 }, (_, i) => (
      <i key={i} style={{ left: `${(i * 37) % 100}%`, '--turn': `${(i * 83) % 360}deg`, '--late': `${((i * 29) % 12) / 10}s`, '--fall': `${2.2 + ((i * 17) % 14) / 10}s`, '--hue': (i * 67) % 360 } as React.CSSProperties} />
    ))}
  </span>
);

/** A secret card in one line, for lists where the full card would push everything else off the screen. */
export const TrickChip: React.FC<{ card: CardLook }> = ({ card }) => {
  const mascot = card.who ? MASCOTS[card.who] : null;
  const counts = card.move === 'run' || card.move === 'shove';
  return (
    <span className="fd-trick" style={{ '--card': mascot?.color ?? '#7c3aed' } as React.CSSProperties}>
      <img src={card.who ? mascotArt(card.who, card.move === 'slip' ? 'fall' : 'stand') : CROWD_ART[card.move]} alt="" />
      <span><small>{mascot?.name ?? 'Everyone'}</small><b>{counts ? `${card.move === 'run' ? 'Run' : 'Barge'} ${card.steps}` : cardTitle(card)}</b></span>
    </span>
  );
};

export const CardBack: React.FC<{ className?: string }> = ({ className = '' }) => (
  <img className={`fd-cardback ${className}`} src={DERBY_ART.cardBack} alt="" draggable={false} />
);

export const slipTitle = (slip: Pick<Slip, 'mascot' | 'longShot'>) =>
  slip.mascot ? MASCOTS[slip.mascot].name : LONG_SHOTS[slip.longShot!].name;

export const slipColor = (slip: Pick<Slip, 'mascot'>) => (slip.mascot ? MASCOTS[slip.mascot].color : '#a855f7');

/** A betting slip: what it backs and what it pays. `times` is 2 in the Final. `plain` leaves out the name and picture, `brief` what it costs. */
export const SlipTicket: React.FC<{ slip: Slip; times: number; plain?: boolean; brief?: boolean; children?: React.ReactNode }> = ({
  slip, times, plain, brief, children,
}) => (
  <div className="fd-slip" data-plain={plain || undefined} style={{ '--slip': slipColor(slip) } as React.CSSProperties}>
    <span className="fd-slip-stub">
      {!plain && <SlipPic slip={slip} />}
    </span>
    <span className="fd-slip-main">
      {!plain && <strong>{slipTitle(slip)}</strong>}
      {slip.longShot && <em>Pays if {LONG_SHOTS[slip.longShot].when}</em>}
      <span className="fd-slip-pays">
        {slip.longShot
          ? <span><b>{money(slip.first * times)}</b></span>
          : (
            <>
              <span><i>1st</i> <b>{money(slip.first * times)}</b></span>
              <span><i>2nd</i> <b>{money(slip.second * times)}</b></span>
            </>
          )}
        {!brief && <span className="is-loss"><i>{slip.longShot ? 'miss' : 'else'}</i> <b>{money(-slip.lose * times)}</b></span>}
      </span>
      {children}
    </span>
  </div>
);

export const initials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : parts[0]?.[1] ?? '')).toUpperCase();
};

export const PlayerDot: React.FC<{ player: Pick<DerbyPlayer, 'name' | 'color'>; className?: string }> = ({ player, className = '' }) => (
  <i className={`fd-dot ${className}`} style={{ background: player.color }} title={player.name}><span style={badgeFit(initials(player.name))}>{initials(player.name)}</span></i>
);

export const MascotName: React.FC<{ id: MascotId }> = ({ id }) => (
  <b className="fd-mname" style={{ '--slip': MASCOTS[id].color } as React.CSSProperties}>{MASCOTS[id].name}</b>
);
