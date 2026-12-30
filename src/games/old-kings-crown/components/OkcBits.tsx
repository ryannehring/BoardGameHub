import React from 'react';
import { Gavel, ScrollText, Search } from 'lucide-react';
import { ALL_KINGDOM_CARDS, ARCHETYPE_NAMES, ASSET_BASE, COMMAND_WORDS, FACTION_CARDS, FACTIONS, HQ_CARDS, TACTICS, TRAIT_WORDS } from '../data';
import { OKC_CUTOUT_ASSETS } from '../okcCutoutAssets';
import { getEffectiveCardDef } from '../rules';
import type { FactionId } from '../types';

export const TOKENS = OKC_CUTOUT_ASSETS.tokens;

export interface Faced { defId: string; copiedDefId?: string }

export const cardImage = (defId: string) => `${ASSET_BASE}/sliced/${FACTION_CARDS[defId].faction}_cards/${FACTION_CARDS[defId].sheetIndex}.webp`;
export const backImage = (people: FactionId) => `${ASSET_BASE}/sliced/${people}_cards/19.webp`;
export const kingdomImage = (id: string) =>
  `${ASSET_BASE}/sliced/${ALL_KINGDOM_CARDS[id].expansion === 'wild' ? 'wild_kingdom_cards' : 'kingdom_cards'}/${ALL_KINGDOM_CARDS[id].sheetIndex}.webp`;
export const hqImage = (id: string) => `${ASSET_BASE}/sliced/hq_cards/${HQ_CARDS[id].sheetIndex}.webp`;
export const tacticImage = (id: string) => `${ASSET_BASE}/sliced/tactics/${TACTICS[id].sheetIndex}.webp`;

/** For everything that belongs to a player: their color as --c. */
export const colorOf = (people: FactionId) => ({ '--c': FACTIONS[people].color, '--a': FACTIONS[people].accent }) as React.CSSProperties;

/** A card of a people: its picture, and its strength large enough to read. */
export const CardPic: React.FC<{ card: Faced; hidden?: boolean }> = ({ card, hidden }) => (
  <span className="okc-card" data-hidden={hidden || undefined}>
    <img src={hidden ? backImage(FACTION_CARDS[card.defId].faction) : cardImage(card.defId)} alt="" draggable={false} />
    {!hidden && <b>{getEffectiveCardDef(card).strength}</b>}
  </span>
);

/** Votes and Lore, the two numbers that matter in autumn. */
export const CardNumbers: React.FC<{ card: Faced; words?: boolean }> = ({ card, words }) => {
  const { votes, lore } = getEffectiveCardDef(card);
  return (
    <span className="okc-numbers">
      {(votes > 0 || words) && <span title="Votes in a council"><Gavel size={13} aria-hidden="true" />{votes}{words && (votes === 1 ? ' vote' : ' votes')}</span>}
      {(lore > 0 || words) && <span title="Lore from a journey"><ScrollText size={13} aria-hidden="true" />{lore}{words && ' Lore'}</span>}
    </span>
  );
};

/** "Captain · Deadly · Resilient" */
export const cardWords = (card: Faced): string => {
  const def = getEffectiveCardDef(card);
  return [ARCHETYPE_NAMES[def.archetype], ...def.commands.map((c) => COMMAND_WORDS[c].word), ...def.traits.map((t) => TRAIT_WORDS[t].word)].join(' · ');
};

export const Seal: React.FC<{ n: number | string }> = ({ n }) => (
  <span className="okc-seal" title="Influence"><img src={TOKENS.influence} alt="Influence" draggable={false} />{n}</span>
);
export const LoreMark: React.FC<{ n: number | string }> = ({ n }) => (
  <span className="okc-seal" title="Lore"><img src={TOKENS.lore} alt="Lore" draggable={false} />{n}</span>
);

export const Badge: React.FC<{ letters: string; people: FactionId }> = ({ letters, people }) => (
  <span className="okc-badge" style={colorOf(people)} aria-hidden="true">{letters}</span>
);

/** Circular SVG data-URL badge so shared views like FinalCount keep distinct letters (MX / MR). */
export const badgeImage = (letters: string, color: string): string => {
  const safe = letters.replace(/[^A-Z0-9?]/gi, '').slice(0, 2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="${color}"/><text x="32" y="34" text-anchor="middle" dominant-baseline="middle" fill="#fff" font-family="Inter,system-ui,sans-serif" font-size="25" font-weight="800">${safe}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

/** Brings something into sight. */
export function showIt(element: Element | null | undefined, block: ScrollLogicalPosition = 'nearest') {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  element?.scrollIntoView({ block, behavior: calm ? 'auto' : 'smooth' });
}

/** For useGlide in each panel: what is shown there, and whether something covers it now. */
export interface Travel { board: string; hold: boolean }

export type InspectTarget =
  | { kind: 'card'; card: Faced & { uid?: string }; note?: string }
  | { kind: 'kingdom' | 'tactic' | 'hq'; id: string; note?: string }
  | { kind: 'favour'; people: FactionId; note?: string };

/** One thing on the table with everything there is to read about it: a Kingdom card, a Tactic, a headquarters. */
export const Thing: React.FC<{
  image: string;
  shape?: 'wide' | 'tall';
  title: string;
  kicker?: React.ReactNode;
  text?: string;
  dim?: boolean;
  glide?: string;
  onLook: () => void;
  children?: React.ReactNode;
}> = ({ image, shape = 'wide', title, kicker, text, dim, glide, onLook, children }) => (
  <li className="okc-thing" data-shape={shape} data-dim={dim || undefined}>
    <button type="button" className="okc-thing-pic" onClick={onLook} aria-label={`Show ${title} large`} data-glide={glide} data-glide-from="road">
      <img src={image} alt="" draggable={false} />
      <Search size={15} aria-hidden="true" />
    </button>
    <div>
      <strong>{title}</strong>
      {kicker && <small>{kicker}</small>}
      {text && <p>{text}</p>}
      {children}
    </div>
  </li>
);
