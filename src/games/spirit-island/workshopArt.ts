/// <reference types="vite/client" />
import type { InvaderCard, InvaderCardTerrain } from './engine/types';
import art from './workshopArtData.json';

const workshopRoot = import.meta.env.BASE_URL + 'assets/spirit-island/workshop/';
const cardFronts: Record<string, string> = art.cardFronts;
const spiritPanels: Record<string, { front: string; back: string }> = art.spiritPanels;

function titleKey(title: string): string {
  return title.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function workshopMediaUrl(id: string, extension = 'webp'): string {
  return workshopRoot + id + '.' + extension;
}

export function workshopCardArt(title: string): string | undefined {
  const key = titleKey(title);
  return Object.hasOwn(cardFronts, key) ? workshopMediaUrl(cardFronts[key]) : undefined;
}

export function workshopSpiritBoard(title: string, side: 'front' | 'back' = 'front'): string | undefined {
  const id = spiritPanels[titleKey(title)]?.[side];
  return id ? workshopMediaUrl(id) : undefined;
}

const INVADER_FRONT: Record<InvaderCardTerrain, string> = {
  jungle: '7e4d76fa',
  mountain: '629b5a0f',
  sands: 'b8182b66',
  wetlands: 'f8f7fea2',
  coastal: 'e8c6bc47',
  jungle_mountain: '34c1b033',
  jungle_sands: 'e8a6abb2',
  jungle_wetlands: 'ecf83849',
  mountain_sands: 'ebc13f22',
  mountain_wetlands: 'ef86b6a6',
  sands_wetlands: 'ea303f34',
};
const INVADER_ESCALATION: Partial<Record<InvaderCardTerrain, string>> = {
  jungle: 'e1b819eb',
  mountain: 'd923c722',
  sands: 'ebc99ecc',
  wetlands: '725819d7',
};
const INVADER_BACK = { 1: 'b154befd', 2: 'c6ff3381', 3: '1ed9753b' } as const;

/** A small picture of an Invader card, or of the back of the next one. */
export function invaderCardThumb(card: InvaderCard | null, nextStage?: InvaderCard['stage']): string | null {
  const id = card
    ? (card.hasEscalation && INVADER_ESCALATION[card.terrain]) || INVADER_FRONT[card.terrain]
    : nextStage && INVADER_BACK[nextStage];
  return id ? workshopMediaUrl('thumbs/' + id) : null;
}
