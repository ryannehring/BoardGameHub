import React from 'react';
import { CHARACTER_SHEET_URL, DECK_SHEET_URLS, EVENT_CARD_BY_ID } from './cardsData';
import { COMPANIONS, MINIONS } from './mapData';
import type { ActionDieFace, CompanionId, EventDeckKind, EventDieIcon, MinionId, Side } from './types';
import { WOTR_CUTOUT_ASSETS } from './wotrCutoutAssets';

export const EVENT_DIE_META: Record<EventDieIcon, { glyph: string; short: string; label: string }> = {
  character: { glyph: '🗡️', short: 'CHR', label: 'Character Die' },
  army: { glyph: '🚩', short: 'ARM', label: 'Army Die' },
  muster: { glyph: '📯', short: 'MST', label: 'Muster Die' },
  event: { glyph: '📜', short: 'EVT', label: 'Event Die' },
};

export function isCharacterDeck(deck: EventDeckKind): boolean {
  return deck === 'fp_character' || deck === 'sh_character';
}

export function spriteBgStyle(sheetUrl: string, spriteIndex: number): React.CSSProperties {
  const base = sheetUrl.endsWith('.webp')
    ? `/assets/wotr/cards/sliced/${sheetUrl.split('/').pop()!.replace(/\.webp$/, '')}`
    : sheetUrl;
  return {
    backgroundImage: `url('${base}/${spriteIndex}.webp')`,
    backgroundSize: '100% 100%',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
  };
}

export const EventCardArtLayer: React.FC<{
  cardId: string;
  className?: string;
}> = ({ cardId, className = '' }) => {
  const def = EVENT_CARD_BY_ID[cardId];
  if (!def) return null;
  const sheetUrl = DECK_SHEET_URLS[def.deck as EventDeckKind].face;
  return (
    <div
      aria-hidden="true"
      className={`wotr-fan-card-art ${className}`}
      style={spriteBgStyle(sheetUrl, def.spriteIndex)}
    />
  );
};

export const EventCardSprite: React.FC<{
  cardId: string;
  width?: number;
  className?: string;
  onClick?: () => void;
  highlighted?: boolean;
}> = ({ cardId, width = 128, className = '', onClick, highlighted = false }) => {
  const def = EVENT_CARD_BY_ID[cardId];
  if (!def) return null;
  const height = Math.round(width * 1.78);
  const sheetUrl = DECK_SHEET_URLS[def.deck as EventDeckKind].face;

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      className={`wotr-card-sprite ${def.side === 'fp' ? 'is-fp' : 'is-shadow'} ${
        highlighted ? 'is-highlighted' : ''
      } ${className}`}
      style={{
        width,
        height,
        ...spriteBgStyle(sheetUrl, def.spriteIndex),
      }}
      title={`${def.name} — Event (${def.eventIcon.toUpperCase()}): ${def.eventSummary} | Combat [${def.initiative}] ${def.combatName}: ${def.combatSummary}`}
    />
  );
};

export const CharacterCardSprite: React.FC<{
  kind: 'companion' | 'minion' | 'ring_bearers';
  id?: CompanionId | MinionId;
  width?: number;
  onClick?: () => void;
}> = ({ kind, id, width = 118, onClick }) => {
  let spriteIndex = 20; // The Ring-bearers
  let label = 'The Ring-bearers (Frodo & Samwise)';
  let isShadow = false;
  if (kind === 'companion' && id && id in COMPANIONS) {
    const c = COMPANIONS[id as CompanionId];
    spriteIndex = c.spriteIndex;
    label = `${c.name}: ${c.title}`;
  } else if (kind === 'minion' && id && id in MINIONS) {
    const m = MINIONS[id as MinionId];
    spriteIndex = m.spriteIndex;
    label = `${m.name}: ${m.title}`;
    isShadow = true;
  }
  const height = Math.round(width * 1.78);
  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      className={`wotr-card-sprite ${isShadow ? 'is-shadow' : 'is-fp'}`}
      style={{
        width,
        height,
        ...spriteBgStyle(CHARACTER_SHEET_URL, spriteIndex),
      }}
      title={label}
    />
  );
};

export const DIE_FACE_META: Record<
  ActionDieFace,
  { short: string; glyph: string; label: string }
> = {
  character: { short: 'CHR', glyph: '🗡️', label: 'Character' },
  army: { short: 'ARM', glyph: '🚩', label: 'Army' },
  muster: { short: 'MST', glyph: '📯', label: 'Muster' },
  muster_army: { short: 'M/A', glyph: '📯🚩', label: 'Muster / Army' },
  event: { short: 'EVT', glyph: '📜', label: 'Palantír Event' },
  will_of_the_west: { short: 'WILL', glyph: '🌟', label: 'Will of the West' },
  eye: { short: 'EYE', glyph: '👁️', label: 'Eye of Sauron' },
};

export const ActionDieView: React.FC<{
  side: Side;
  face: ActionDieFace;
  selected?: boolean;
  used?: boolean;
  inHuntBox?: boolean;
  onClick?: () => void;
  size?: 'sm' | 'md';
}> = ({
  side,
  face,
  selected = false,
  used = false,
  inHuntBox = false,
  onClick,
  size = 'md',
}) => {
  const meta = DIE_FACE_META[face];
  const dieSprites: Partial<Record<ActionDieFace, string>> =
    side === 'fp' ? WOTR_CUTOUT_ASSETS.fpDice : WOTR_CUTOUT_ASSETS.shadowDice;
  const spriteUrl = dieSprites[face];
  return (
    <button
      type="button"
      disabled={!onClick}
      onClick={onClick}
      title={`${side === 'fp' ? 'Free Peoples' : 'Shadow'} Action Die: ${meta.label}${
        inHuntBox ? ' (In Hunt Box)' : used ? ' (Used)' : ''
      }`}
      className={`wotr-die is-${side} face-${face} size-${size} ${selected ? 'is-selected' : ''} ${
        used ? 'is-used' : ''
      } ${inHuntBox ? 'is-hunt' : ''}`}
    >
      {spriteUrl ? (
        <img src={spriteUrl} alt={meta.label} className="wotr-die-sprite" draggable={false} />
      ) : (
        <span className="wotr-die-glyph">{meta.glyph}</span>
      )}
      <span className="wotr-die-short">{meta.short}</span>
    </button>
  );
};
