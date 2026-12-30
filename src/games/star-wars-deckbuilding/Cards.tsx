import React, { useRef, useState } from 'react';
import { Coins, Crosshair, Heart, Play, Shield, Sparkles, Star, Swords, Zap, ZoomIn } from 'lucide-react';
import { useGlide } from '../../hub/useGlide';
import { baseImageUrl, cardImageUrl, getBaseDef, getCardDef } from './data';
import { rewardWords } from './engine';
import { SWDB_CUTOUT_ASSETS } from './swdbCutoutAssets';
import type { ActiveBaseState, BaseDef, CardAffiliation, CardDef, CardInstance, FactionId } from './types';

const TOKENS = SWDB_CUTOUT_ASSETS.tokens;
export const damageTokenFor = (amount: number): string => (amount >= 5 ? TOKENS.damage5 : amount >= 3 ? TOKENS.damage3 : TOKENS.damage1);
export const resourceTokenFor = (amount: number): string => (amount >= 5 ? TOKENS.resource5 : TOKENS.resource1);

const around = (count: number, shape: string) =>
  Array.from({ length: count }, (_, i) => `<g transform="rotate(${(360 / count) * i} 12 12)">${shape}</g>`).join('');

/** The inside of an SVG of 24 by 24. */
const EMBLEM: Record<CardAffiliation, string> = {
  empire: `<circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/>${around(6, '<path d="M12 5.2v3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>')}`,
  rebel: '<path fill="currentColor" d="M12 3.2L14 8.4L12 7.2L10 8.4L12 3.2Z M5.5 7.5C4.2 10.6 4.6 15.2 8.2 18.2C10.1 19.8 11.4 20.5 12 20.8C12.6 20.5 13.9 19.8 15.8 18.2C19.4 15.2 19.8 10.6 18.5 7.5C17.8 11.2 15.7 13.9 13.3 14.3L12 10.6L10.7 14.3C8.3 13.9 6.2 11.2 5.5 7.5Z"/>',
  republic: `<circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>${around(8, '<path fill="currentColor" d="M11 5.2 L13 5.2 L12.4 9.4 L11.6 9.4 Z"/>')}`,
  separatist: `<path d="M12 2.2 20.5 7.1V16.9L12 21.8 3.5 16.9V7.1Z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.6"/><g transform="rotate(30 12 12)">${around(6, '<path d="M12 3.6v4" stroke="currentColor" stroke-width="1.6"/>')}</g>`,
  mandalorian: '<path fill="currentColor" d="M12 2.5C7.4 2.5 5 5.6 5 10v6.2l2.6 3.3h3V14H9.2V9.6h5.6V14h-1.4v5.5h3l2.6-3.3V10c0-4.4-2.4-7.5-7-7.5Z"/>',
  neutral: '<path d="M12 2.5 20.5 12 12 21.5 3.5 12Z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
};

export const FactionEmblem: React.FC<{ affiliation: CardAffiliation; size?: number }> = ({ affiliation, size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={`sw-emblem sw-emblem-${affiliation}`} dangerouslySetInnerHTML={{ __html: EMBLEM[affiliation] }} />
);

/** The same as a picture, for the shared waiting room. */
export const emblemUrl = (faction: FactionId): string =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 32 32" style="color:#fff">${EMBLEM[faction]}</svg>`)}`;

export const PlanetOrb: React.FC<{ base: BaseDef; size?: number }> = ({ base, size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="sw-planet-orb">
    <defs>
      <radialGradient id={`planet-${base.id}`} cx="32%" cy="28%" r="72%">
        <stop offset="0%" stopColor={base.planetSecondary} />
        <stop offset="55%" stopColor={base.planetColor} />
        <stop offset="100%" stopColor="#090d16" />
      </radialGradient>
    </defs>
    <circle cx="24" cy="24" r="20" fill={`url(#planet-${base.id})`} stroke="rgba(255,255,255,0.22)" />
    <ellipse cx="24" cy="25" rx="22" ry="5.5" fill="none" stroke={base.planetSecondary} strokeOpacity="0.32" strokeWidth="1.4" transform="rotate(-14 24 25)" />
  </svg>
);

/** The four signs in the corner of a card, taken from one card that has them all. */
const SIGN_CROPS = [
  { label: 'the price', bg: '-18px -11px' },
  { label: 'attack', bg: '-18px -40px' },
  { label: 'resources', bg: '-18px -62px' },
  { label: 'the Force', bg: '-18px -85px' },
] as const;

export const SignsKey: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const url = `url(${cardImageUrl('neu-jabba')})`;
  if (compact) {
    return (
      <span className="sw-signs is-compact">
        {SIGN_CROPS.map((s) => (
          <span key={s.label}>
            <i style={{ backgroundImage: url, backgroundPosition: s.bg }} aria-hidden="true" />
            <b>{s.label}</b>
          </span>
        ))}
      </span>
    );
  }
  return (
    <span className="sw-signs">
      <i style={{ backgroundImage: url }} aria-hidden="true" />
      <span><b>the price</b><b>attack</b><b>resources</b><b>the Force</b></span>
    </span>
  );
};

interface ForceMeterProps {
  forceTrack: number;
  /** The sides played by the first (negative end) and the second seat (positive end). */
  leftId: FactionId;
  rightId: FactionId;
  /** Who has it, in words: "with you", "with Ben". Null while it is in the middle. */
  holder: string | null;
  hold: boolean;
  onExplain: () => void;
}

/** Seven steps between the two sides, with the marker of the Force on one of them. */
export const ForceMeter: React.FC<ForceMeterProps> = ({ forceTrack, leftId, rightId, holder, hold, onExplain }) => {
  const track = useRef<HTMLSpanElement>(null);
  useGlide(track, `${leftId} ${rightId}`, { hold });
  const side = forceTrack < 0 ? 'is-empire' : forceTrack > 0 ? 'is-rebel' : 'is-neutral';
  return (
    <button type="button" className={`sw-compact-force ${side}`} onClick={onExplain} title="What is the Force?" aria-label={`The Force is ${holder ?? 'with nobody'}. What is it?`}>
      <span className="sw-cf-word">Force</span>
      <span className="sw-cf-side"><FactionEmblem affiliation={leftId} size={13} /></span>
      <span ref={track} className="sw-cf-track" aria-hidden="true">
        <span className="sw-cf-rail">
          <span className="sw-force-rail-fill-empire" style={{ width: `${forceTrack < 0 ? (-forceTrack / 3) * 50 : 0}%` }} />
          <span className="sw-force-rail-fill-rebel" style={{ width: `${forceTrack > 0 ? (forceTrack / 3) * 50 : 0}%` }} />
        </span>
        {[-3, -2, -1, 0, 1, 2, 3].map((n) => (
          <span key={n} className={`sw-cf-node ${n < 0 ? 'node-empire' : n > 0 ? 'node-rebel' : 'node-neutral'} ${forceTrack === n ? 'node-current' : ''}`}>
            {forceTrack === n ? <img data-glide="force" src={TOKENS.forceMarker} alt="" className="sw-force-marker-sprite" /> : Math.abs(n) === 3 && '+1'}
          </span>
        ))}
      </span>
      <span className="sw-cf-side"><FactionEmblem affiliation={rightId} size={13} /></span>
      <span className={`sw-cf-owner-badge ${side}`}>{holder ?? 'with nobody'}</span>
    </button>
  );
};

/** One thing that can be done with a card. The table and the reading view show the same buttons. */
export interface CardAction {
  id: string;
  tone: 'buy' | 'attack' | 'ability' | 'play';
  label: string;
  /** Where there is more room: "Attack with 2: you get 1 Force". */
  long?: string;
  /** Why it cannot be done now. */
  off?: string | null;
  run: () => void;
}

const TONE = { buy: 'sw-btn-buy', attack: 'sw-btn-sabotage', ability: 'sw-btn-ability', play: 'btn-primary' } as const;
const TONE_ICON = { buy: Coins, attack: Crosshair, ability: Zap, play: Play } as const;

export const ActionButton: React.FC<{ action: CardAction; long?: boolean; className?: string }> = ({ action, long, className = 'btn-sm' }) => {
  const Icon = TONE_ICON[action.tone];
  return (
    <button type="button" className={`btn ${className} ${TONE[action.tone]} ${action.off ? '' : 'is-ready'}`} disabled={Boolean(action.off)} title={action.off ?? undefined} onClick={action.run}>
      <Icon size={11} aria-hidden="true" /> {long ? action.long ?? action.label : action.label}
    </button>
  );
};

/** What the marks on a base and a ship say: "5/8", and red when it is about to fall. */
const HitPoints: React.FC<{ left: number; of: number }> = ({ left, of }) => (
  <span className="sw-hp-bar-wrap">
    <span className={`sw-hp-bar-fill ${left <= of * 0.35 ? 'critical' : ''}`} style={{ width: `${(left / Math.max(1, of)) * 100}%` }} />
  </span>
);

export interface DeckCardViewProps {
  def?: CardDef;
  instance?: CardInstance;
  variant: 'galaxy' | 'hand' | 'play' | 'ship' | 'enemy-ship' | 'compact';
  /** What it costs and attacks with right now, and how much a ship can take. */
  cost?: number;
  attack?: number;
  hp?: number;
  selected?: boolean;
  dimmed?: boolean;
  /** It has just come into the row. */
  fresh?: boolean;
  /** One button for each. */
  actions?: readonly CardAction[];
  /** Print under the button why it is locked. */
  sayWhy?: boolean;
  /** A tap on the picture. Without it the card opens to be read. */
  onClick?: () => void;
  onExpand?: (def: CardDef, instance?: CardInstance) => void;
}

export const DeckCardView: React.FC<DeckCardViewProps> = ({
  def: shown, instance, variant, cost, attack, hp, selected = false, dimmed = false, fresh = false, actions = [], sayWhy = false, onClick, onExpand,
}) => {
  const [noImage, setNoImage] = useState(false);
  const def = shown ?? (instance ? getCardDef(instance.defId) : null);
  if (!def) return null;

  const costNow = cost ?? def.cost;
  const attackNow = attack ?? def.attack + (instance?.bonusAttack ?? 0);
  const isShip = def.type === 'capital-ship';
  const hpFull = hp ?? def.hp ?? 0;
  const hpLeft = Math.max(0, hpFull - (instance?.damage ?? 0));
  const hasImage = Boolean(def.imageUrl && !noImage);
  const onTable = variant === 'play' || variant === 'ship';
  const ready = (tone: CardAction['tone']) => actions.some((a) => a.tone === tone && !a.off);
  const prey = variant === 'galaxy' && ready('attack');
  const act = onClick ?? (onExpand && (() => onExpand(def, instance)));

  const marks = (
    <>
      {fresh && <span className="sw-live-pill pill-new">New</span>}
      {instance?.exileAtEndOfTurn && <span className="sw-live-pill pill-eot">Gone after this turn</span>}
      {costNow < def.cost && <span className="sw-live-pill pill-discount">Costs {costNow} now</span>}
      {attackNow > def.attack && <span className="sw-live-pill pill-buff"><Swords size={10} aria-hidden="true" /> {attackNow} attack</span>}
      {onTable && instance?.attacked && <span className="sw-live-pill pill-spent">Has attacked</span>}
      {selected && !instance?.attacked && <span className="sw-live-pill pill-selected">{onTable ? 'Attacks' : 'Chosen'}</span>}
      {prey && def.reward && <span className="sw-live-pill pill-bounty">Reward: {rewardWords(def.reward)}</span>}
    </>
  );

  const face = hasImage ? (
    <span className={`sw-card-img-wrap ${isShip ? 'is-landscape' : 'is-portrait'}`}>
      <img src={def.imageUrl} alt={def.name} loading="lazy" decoding="async" draggable={false} onError={() => setNoImage(true)} className="sw-card-face-img" />
      <span className="sw-card-live-badges">{marks}</span>
      {isShip && instance && (
        <span className="sw-ship-live-hp">
          <span className="sw-ship-hp-row">
            <span className="sw-ship-hp-label"><Shield size={10} aria-hidden="true" /> {hpLeft}/{hpFull}</span>
            {instance.damage > 0 && <img src={damageTokenFor(instance.damage)} alt="" className="sw-mini-tok" />}
          </span>
          <HitPoints left={hpLeft} of={hpFull} />
        </span>
      )}
    </span>
  ) : (
    <span className="sw-card-fallback-body">
      <span className="sw-card-top">
        <span className="sw-card-title-wrap"><FactionEmblem affiliation={def.affiliation} size={14} /><span className="sw-card-name">{def.unique && <Star size={11} className="sw-unique-star" />}{def.name}</span></span>
        {def.cost > 0 && <span className="sw-cost-orb">{costNow}</span>}
      </span>
      <span className="sw-card-stats">
        {attackNow > 0 && <span className="sw-stat sw-stat-atk"><Swords size={11} aria-hidden="true" /> {attackNow}</span>}
        {def.resources > 0 && <span className="sw-stat sw-stat-res"><Coins size={11} aria-hidden="true" /> {def.resources}</span>}
        {def.force > 0 && <span className="sw-stat sw-stat-force"><Sparkles size={11} aria-hidden="true" /> {def.force}</span>}
        {isShip && <span className="sw-stat sw-stat-hp"><Shield size={11} aria-hidden="true" /> {hpLeft}/{hpFull}</span>}
      </span>
      {marks}
      <span className="sw-card-ability">{def.abilityText}</span>
    </span>
  );

  const classes = [
    'sw-card', `sw-card-${variant}`, `sw-aff-${def.affiliation}`, isShip && 'sw-card-is-ship', hasImage && 'sw-card-has-img',
    selected && 'sw-card-selected', onTable && instance?.attacked && 'sw-card-exhausted', dimmed && 'sw-card-dimmed', act && 'sw-card-clickable',
    ready('buy') && 'sw-card-buyable', prey && 'sw-card-sabotage-target', variant === 'enemy-ship' && ready('attack') && 'sw-card-targetable', fresh && 'is-fresh',
  ].filter(Boolean).join(' ');
  const locked = sayWhy ? actions.find((a) => a.off) : undefined;

  return (
    <div className={classes}>
      {act ? <button type="button" className="sw-card-hit" onClick={act} aria-label={def.name}>{face}</button> : <div className="sw-card-hit is-static">{face}</div>}
      {onExpand && (
        <button type="button" className="sw-expand-btn" title={`Read ${def.name}`} aria-label={`Read ${def.name}`} onClick={() => onExpand(def, instance)}><ZoomIn size={13} /></button>
      )}
      {actions.length > 0 && (
        <div className="sw-card-actions">
          {actions.map((a) => <ActionButton key={a.id} action={a} />)}
          {locked && locked.label !== 'Used' && <span className="sw-lock-reason">{locked.off}</span>}
        </div>
      )}
    </div>
  );
};

interface BaseCardViewProps {
  base: ActiveBaseState | null;
  faction: FactionId;
  /** "Your base", "Ben’s base" */
  owner: string;
  /** Bases of this side that have fallen, and how many end the match. */
  lost: number;
  basesToWin: number;
  isOpponent: boolean;
  /** Damage that the shield of Hoth still stops. */
  shield: number;
  action?: CardAction | null;
  sayWhy?: boolean;
  onExpand: (base: BaseDef) => void;
}

export const BaseCardView: React.FC<BaseCardViewProps> = ({ base, faction, owner, lost, basesToWin, isOpponent, shield, action, sayWhy = false, onExpand }) => {
  const def = base && getBaseDef(base.defId);
  const left = def ? Math.max(0, def.hp - base.damage) : 0;
  const isTarget = isOpponent && action && !action.off;
  return (
    <div className={`sw-base-card sw-aff-${faction} ${isOpponent ? 'is-opponent' : 'is-self'} ${isTarget ? 'can-attack is-direct-target' : ''}`}>
      <div className="sw-base-visual">
        {def ? (
          <button type="button" className="sw-base-img-frame" onClick={() => onExpand(def)} title={`Read ${def.name}`} aria-label={`Read ${def.name}`}>
            <img src={baseImageUrl(def.id)} alt="" loading="lazy" decoding="async" className="sw-base-face-img" />
            <span className="sw-expand-btn" aria-hidden="true"><ZoomIn size={13} /></span>
          </button>
        ) : (
          <div className="sw-base-img-frame"><img src={SWDB_CUTOUT_ASSETS.cardBacks.base} alt="" className="sw-base-face-img is-back" /></div>
        )}
        <div className="sw-base-trophies" aria-hidden="true">
          {Array.from({ length: basesToWin }, (_, i) => <span key={i} className={`sw-trophy-pip ${i < lost ? 'lost' : ''}`} />)}
        </div>
      </div>

      <div className="sw-base-body">
        <div className="sw-base-header">
          <div className="sw-base-title-group"><FactionEmblem affiliation={faction} size={15} /><strong>{def ? def.name : 'Destroyed'}</strong></div>
          {def && (
            <div className="sw-base-badges">
              {shield > 0 && <span className="sw-hoth-shield-badge" title={`The shield stops the next ${shield} damage of this turn`}><Shield size={10} aria-hidden="true" /> {shield}</span>}
              {base.damage > 0 && <img src={damageTokenFor(base.damage)} alt="" className="sw-mini-tok" />}
              <span className={`sw-base-hp-badge ${left <= def.hp * 0.35 ? 'is-critical' : ''}`} title={`${left} of ${def.hp} hit points left`}><Heart size={12} aria-hidden="true" /> {left}/{def.hp}</span>
            </div>
          )}
        </div>
        <div className="sw-base-owner-line">{owner}, {lost} of {basesToWin} lost</div>
        {def && <div className="sw-base-hp-bar"><HitPoints left={left} of={def.hp} /></div>}
        <p className="sw-base-ability-text">{def ? def.abilityText : lost >= basesToWin ? 'That was the last one.' : 'The next base comes at the start of the next turn.'}</p>
        <div className="sw-base-actions">
          {action && <ActionButton action={action} className={`btn-sm ${isOpponent ? 'btn-danger' : ''}`} />}
          {sayWhy && !isOpponent && action?.off && action.label !== 'Used' && <span className="sw-lock-reason">{action.off}</span>}
        </div>
      </div>
    </div>
  );
};

/** A pile: a stack of backs or the card on top, and how many there are. */
export const pileClass = (count: number): string => (count === 0 ? 'is-empty' : count > 4 ? 'is-thick' : count > 1 ? 'is-layered' : '');
