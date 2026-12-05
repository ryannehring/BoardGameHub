/// <reference types="vite/client" />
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

