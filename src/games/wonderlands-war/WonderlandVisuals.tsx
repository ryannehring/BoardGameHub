import React, { useEffect, useState } from 'react';
import { BookOpen, Shield, Sparkles, Swords, X, ZoomIn } from 'lucide-react';
import {
  ALLY_CARD_ART,
  CASTLE_TOWER_ART,
  FACTION_BOARD_ART,
  FACTION_CARD_ART,
  MADNESS_SHARD_ART,
  POISON_CUP_ART,
  QUEST_BACK_ART,
  REFERENCE_SHEETS,
  TEA_BACK_ART,
  WONDER_ART,
  WONDER_FIG_ART,
  chipArt,
  rewardIconArt,
} from './assets';
import {
  ALLY_NAME,
  ALLY_RULE,
  FACTION_COLOR,
  FACTION_NAME,
  FACTION_RULE,
  rewardLabel,
} from './data';
import type { AllyType, Chip, FactionId, Player, Reward, TeaCard, WonderCard } from './types';

export interface ZoomItem {
  title: string;
  subtitle?: string;
  image: string;
  secondaryImage?: string;
  accent?: string;
  rules?: string[];
  aspect?: 'card' | 'wide' | 'square';
  galleryId?: string;
}

export const ChipToken: React.FC<{
  chip: Chip;
  players: Player[];
  fallbackFaction?: FactionId;
  size?: 'sm' | 'md' | 'lg';
  selected?: boolean;
  className?: string;
  onClick?: () => void;
}> = ({ chip, players, fallbackFaction, size = 'md', selected, className, onClick }) => {
  const src = chipArt(chip, players, fallbackFaction);
  const badgeText =
    chip.kind === 'madness'
      ? `M${chip.madness ?? 1}`
      : chip.kind === 'poison'
        ? '☠'
        : chip.kind === 'forge'
          ? `${chip.strength}⚒`
          : `${chip.strength}`;
  const isDanger = chip.kind === 'madness' || chip.kind === 'poison';
  const title = `${chip.name}${chip.kind === 'madness' ? ` (Madness ${chip.madness ?? 1})` : chip.kind === 'poison' ? ' (Poison)' : ` · Strength ${chip.strength}`}${onClick ? ' — click to inspect' : ''}`;

  const content = (
    <>
      <img src={src} alt={chip.name} className="ww-tok-img" loading="lazy" />
      <span className={`ww-tok-badge ${isDanger ? 'is-danger' : ''}`}>{badgeText}</span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={`ww-tok ww-tok-${size} ${selected ? 'is-selected' : ''} is-clickable ${className ?? ''}`.trim()}
        onClick={onClick}
        title={title}
      >
        {content}
      </button>
    );
  }

  return (
    <span className={`ww-tok ww-tok-${size} ${className ?? ''}`.trim()} title={title}>
      {content}
    </span>
  );
};

export const WonderCardView: React.FC<{
  wonder: WonderCard;
  selectable?: boolean;
  compact?: boolean;
  onSelect?: () => void;
  onInspect?: () => void;
  onZoom: (item: ZoomItem) => void;
}> = ({ wonder, selectable, compact, onSelect, onInspect, onZoom }) => {
  const art = WONDER_ART[wonder.id];
  const fig = WONDER_FIG_ART[wonder.id];

  const handleZoom = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onInspect) {
      onInspect();
      return;
    }
    onZoom({
      title: wonder.name,
      subtitle:
        wonder.kind === 'figure'
          ? `Wonderlandian Standee · Battle Strength +${wonder.strength}`
          : `Wonderlandian Chips · 2 Chips of Strength ${wonder.strength}`,
      image: art ?? fig,
      secondaryImage: fig,
      accent: '#d7b15e',
      aspect: 'card',
      rules: [
        wonder.blurb,
        wonder.kind === 'figure'
          ? 'Place this standee in any open region; it adds its strength to battles there and triggers its ability.'
          : 'Adds two Wonderlandian chips directly to your bag.',
      ],
    });
  };

  return (
    <div
      className={`ww-wcard ${compact ? 'is-compact' : ''} ${selectable ? 'is-pickable' : ''}`}
      style={selectable ? { position: 'relative' } : undefined}
    >
      {selectable && onSelect ? (
        // Sibling of the inspect button, so the card never nests one control in another.
        <button
          type="button"
          className="ww-wcard-pick"
          aria-label={`Recruit ${wonder.name}`}
          onClick={onSelect}
          style={{ position: 'absolute', inset: 0, zIndex: 2, padding: 0, border: 0, background: 'transparent' }}
        />
      ) : null}
      <div className="ww-wcard-art">
        <img src={art} alt={wonder.name} loading="lazy" />
        <span className="ww-wcard-str" title={`Strength ${wonder.strength}`}>
          {wonder.strength}
        </span>
        <span className="ww-wcard-kind">
          {wonder.kind === 'figure' ? 'Figure' : '2 Chips'}
        </span>
        <button
          type="button"
          className="ww-zoom-fab"
          aria-label={`Inspect ${wonder.name}`}
          title={`Expand ${wonder.name}`}
          style={selectable ? { zIndex: 3 } : undefined}
          onClick={handleZoom}
        >
          <ZoomIn size={13} />
        </button>
      </div>
      <div className="ww-wcard-body">
        <strong>{wonder.name}</strong>
        <p>{wonder.blurb}</p>
      </div>
    </div>
  );
};

function shortRewardPill(reward: Reward): { icon: React.ReactNode; text: string; tone?: string } {
  const img = rewardIconArt(reward);
  if (img) {
    if (reward.kind === 'ally') {
      return {
        icon: <img src={img} alt={ALLY_NAME[reward.ally]} className="ww-mini-tok" />,
        text: `${reward.tier === 'strong' ? 'Strong ' : ''}${ALLY_NAME[reward.ally].split(' ').pop()}`,
      };
    }
    if (reward.kind === 'forge') {
      return { icon: <img src={img} alt="Forge" className="ww-mini-tok" />, text: 'Forge' };
    }
    if (reward.kind === 'madness-out') {
      return { icon: <img src={img} alt="Purge madness" className="ww-mini-tok" />, text: '-Mad', tone: 'good' };
    }
    if (reward.kind === 'wonder') {
      return { icon: <img src={img} alt="Wonder" className="ww-mini-card" />, text: 'Wonder' };
    }
    return {
      icon: <img src={img} alt="Quest" className="ww-mini-card" />,
      text: reward.kind === 'quest-pick' ? '2→1 Q' : 'Quest',
    };
  }
  switch (reward.kind) {
    case 'supporters':
      return { icon: <Swords size={11} />, text: `+${reward.n} Sup` };
    case 'shards':
      return {
        icon: <img src={MADNESS_SHARD_ART} alt="" className="ww-mini-tok" />,
        text: 'Shard',
        tone: 'warn',
      };
    case 'castle':
      return {
        icon: <img src={CASTLE_TOWER_ART} alt="" className="ww-mini-tok" />,
        text: 'Castle',
      };
    case 'leader':
      return { icon: <Shield size={11} />, text: 'Ldr +1' };
    case 'unlock':
      return { icon: <Sparkles size={11} />, text: 'Unlock' };
    default:
      return { icon: null, text: 'Reward' };
  }
}

export const TeaPlateCard: React.FC<{
  card: TeaCard | null;
  round: number;
  poison: boolean;
  picked: boolean;
  crosses: boolean;
  locked: boolean;
  legal?: boolean;
  poisonMode?: boolean;
  /** Phone: a cup that cannot be taken right now, or is already selected, opens its card when tapped. */
  tapInspect?: boolean;
  style: React.CSSProperties;
  onPick: () => void;
  onZoom: (item: ZoomItem) => void;
}> = ({ card, round, poison, picked, crosses, locked, legal, poisonMode, tapInspect, style, onPick, onZoom }) => {
  const safeRound: 1 | 2 | 3 = round === 1 ? 1 : round === 2 ? 2 : 3;

  if (!card) {
    return (
      <div className="ww-plate is-empty" style={style} aria-label="Empty plate">
        <span>Empty</span>
      </div>
    );
  }

  const primaryArt =
    card.fixed.map(rewardIconArt).find(Boolean) ??
    card.choice?.[0]?.map(rewardIconArt).find(Boolean) ??
    card.corrupt?.map(rewardIconArt).find(Boolean) ??
    null;

  const pills = card.fixed.slice(0, 2).map(shortRewardPill);
  const hasExtra = Boolean(card.choice || card.corrupt);

  const handleZoom = (e: React.MouseEvent) => {
    e.stopPropagation();
    const rules: string[] = card.fixed.map(rewardLabel);
    if (card.choice) {
      rules.push(
        `Choose one: (${card.choice[0].map(rewardLabel).join(' + ')}) OR (${card.choice[1].map(rewardLabel).join(' + ')})`
      );
    }
    if (card.corrupt) {
      rules.push(`Corrupted Bonus (roll shards): ${card.corrupt.map(rewardLabel).join(' + ')}`);
    }
    if (poison) {
      rules.push('POISONED by Jabberwock: taking this cup adds a Poison chip to your bag!');
    }
    if (crosses) {
      rules.push('Past the Head of Table: taking this cup refills empty plates and rolls the Shard Die.');
    }
    onZoom({
      title: card.label,
      subtitle: `Round ${safeRound} Tea Party Card${card.corrupt ? ' · Corrupted' : card.choice ? ' · Split Choice' : ''}`,
      image: TEA_BACK_ART[safeRound],
      secondaryImage: primaryArt ?? undefined,
      accent: safeRound === 1 ? '#4d8dd6' : safeRound === 2 ? '#59a64c' : '#c64646',
      aspect: 'card',
      rules,
    });
  };

  return (
    <div className="ww-plate-slot" style={style}>
      <button
        type="button"
        className={[
          'ww-plate',
          `is-r${safeRound}`,
          card.corrupt ? 'is-corrupt' : '',
          poison ? 'is-poison' : '',
          picked ? 'is-on' : '',
          crosses ? 'is-cross' : '',
          locked ? 'is-locked' : '',
          legal && !locked ? 'is-legal-target' : '',
          poisonMode && legal && !locked ? 'is-poison-target' : '',
        ].filter(Boolean).join(' ')}
        disabled={locked && !tapInspect}
        onClick={(e) => {
          if (tapInspect && (locked || picked)) handleZoom(e);
          else if (!locked) onPick();
        }}
        title={`${card.label} — ${card.fixed.map(rewardLabel).join(', ')}`}
      >
        <div className="ww-plate-top">
          <span className="ww-plate-round">{safeRound === 1 ? 'I' : safeRound === 2 ? 'II' : 'III'}</span>
          {crosses ? <span className="ww-plate-warn" title="Crosses Head of Table (Shard Roll)">Head!</span> : null}
        </div>
        <strong className="ww-plate-title">{card.label}</strong>
        <div className="ww-plate-pills">
          {pills.map((p, idx) => (
            <span key={idx} className={`ww-plate-pill ${p.tone ? `is-${p.tone}` : ''}`}>
              {p.icon}
              <span>{p.text}</span>
            </span>
          ))}
          {hasExtra ? (
            <span className="ww-plate-pill is-special">
              {card.choice ? 'OR Choice' : '☠ Shard+'}
            </span>
          ) : null}
        </div>
        {poison ? (
          <img src={POISON_CUP_ART} alt="Poisoned" className="ww-plate-poison-chip" title="Poisoned cup!" />
        ) : null}
      </button>
      <button
        type="button"
        className="ww-plate-zoom"
        aria-label={`Inspect ${card.label}`}
        title={`Expand ${card.label}`}
        onClick={handleZoom}
      >
        <ZoomIn size={11} />
      </button>
    </div>
  );
};

export const ZoomReaderModal: React.FC<{
  item: ZoomItem | null;
  onClose: () => void;
}> = ({ item, onClose }) => {
  const [showOverlay, setShowOverlay] = useState(true);
  const [galleryTab, setGalleryTab] = useState<string>('board');

  useEffect(() => {
    if (!item) return;
    setShowOverlay(Boolean(item.rules && item.rules.length > 0));
    if (item.galleryId) setGalleryTab(item.galleryId);
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  const isReferenceGallery = Boolean(item.galleryId);
  const factions: FactionId[] = ['alice', 'hatter', 'queen', 'jabberwock', 'cheshire'];
  const allies: AllyType[] = ['soldier', 'flamingo', 'rose', 'rook', 'creature'];

  let activeTitle = item.title;
  let activeSubtitle = item.subtitle;
  let activeImage = item.image;
  let activeRules = item.rules;

  if (isReferenceGallery) {
    const sheet = REFERENCE_SHEETS.find((s) => s.id === galleryTab);
    if (sheet) {
      activeTitle = sheet.title;
      activeSubtitle = sheet.subtitle;
      activeImage = sheet.image;
      activeRules = undefined;
    } else if (galleryTab.startsWith('faction-')) {
      const fid = galleryTab.replace('faction-', '') as FactionId;
      activeTitle = `${FACTION_NAME[fid]} — Faction Board`;
      activeSubtitle = FACTION_RULE[fid];
      activeImage = FACTION_BOARD_ART[fid];
      activeRules = undefined;
    } else if (galleryTab.startsWith('ally-')) {
      const aid = galleryTab.replace('ally-', '') as AllyType;
      activeTitle = `${ALLY_NAME[aid]} (Set A)`;
      activeSubtitle = ALLY_RULE[aid];
      activeImage = ALLY_CARD_ART[aid];
      activeRules = undefined;
    }
  }

  return (
    <div className="ww-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={activeTitle}>
      <div className="ww-modal-card" onClick={(e) => e.stopPropagation()}>
        <header className="ww-modal-head">
          <div>
            <h3>{activeTitle}</h3>
            {activeSubtitle ? <p>{activeSubtitle}</p> : null}
          </div>
          <div className="ww-modal-head-actions">
            {activeRules && activeRules.length > 0 ? (
              <button
                type="button"
                className="ww-btn ww-btn-sm"
                onClick={() => setShowOverlay((v) => !v)}
              >
                <BookOpen size={14} /> {showOverlay ? 'Art Only' : 'Show Rules'}
              </button>
            ) : null}
            <button type="button" className="ww-modal-close" onClick={onClose} aria-label="Close viewer">
              <X size={18} />
            </button>
          </div>
        </header>

        {isReferenceGallery ? (
          <div className="ww-ref-tabs">
            {REFERENCE_SHEETS.map((sheet) => (
              <button
                key={sheet.id}
                type="button"
                className={galleryTab === sheet.id ? 'ww-ref-tab is-on' : 'ww-ref-tab'}
                onClick={() => setGalleryTab(sheet.id)}
              >
                {sheet.title.replace('Quick Reference — ', 'Ref: ')}
              </button>
            ))}
            {factions.map((fid) => (
              <button
                key={fid}
                type="button"
                className={galleryTab === `faction-${fid}` ? 'ww-ref-tab is-on' : 'ww-ref-tab'}
                style={{ borderColor: FACTION_COLOR[fid] }}
                onClick={() => setGalleryTab(`faction-${fid}`)}
              >
                {FACTION_NAME[fid]}
              </button>
            ))}
            {allies.map((aid) => (
              <button
                key={aid}
                type="button"
                className={galleryTab === `ally-${aid}` ? 'ww-ref-tab is-on' : 'ww-ref-tab'}
                onClick={() => setGalleryTab(`ally-${aid}`)}
              >
                {ALLY_NAME[aid]}
              </button>
            ))}
          </div>
        ) : null}

        <div className={`ww-modal-body ${activeRules && showOverlay ? 'has-rules' : ''}`}>
          <div className="ww-modal-img-wrap">
            <img src={activeImage} alt={activeTitle} className="ww-modal-img" />
            {item.secondaryImage && !isReferenceGallery ? (
              <img src={item.secondaryImage} alt="" className="ww-modal-secondary" />
            ) : null}
          </div>
          {activeRules && activeRules.length > 0 && showOverlay ? (
            <div className="ww-modal-rules">
              <h4>Table Rules</h4>
              <ul>
                {activeRules.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export function factionZoomItem(faction: FactionId): ZoomItem {
  return {
    title: `${FACTION_NAME[faction]} — Faction Board`,
    subtitle: FACTION_RULE[faction],
    image: FACTION_BOARD_ART[faction],
    secondaryImage: FACTION_CARD_ART[faction],
    accent: FACTION_COLOR[faction],
    aspect: 'wide',
  };
}

export function questZoomItem(title: string, feat: string, objective: string, done: boolean): ZoomItem {
  return {
    title,
    subtitle: done ? 'Quest Card · Feat Completed!' : 'Quest Card · Secret Objective',
    image: QUEST_BACK_ART,
    aspect: 'card',
    rules: [`Battle Feat (3 VP): ${feat}`, `End-Game Objective (3 VP): ${objective}`, 'Completing both earns +3 Bonus VP!'],
  };
}
