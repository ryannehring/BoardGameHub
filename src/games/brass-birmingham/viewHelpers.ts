import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import { BRASS_ASSETS } from './assets';
import { LOCATION_BY_ID } from './data';
import type { CardDef, IndustryType } from './types';

export const HOTKEYS: HotkeySpec[] = [
  { keys: ['1–8'], label: 'Choose a card' },
  { keys: ['B'], label: 'Build' },
  { keys: ['N'], label: 'Link: a canal or a railway' },
  { keys: ['D'], label: 'Develop' },
  { keys: ['S'], label: 'Sell' },
  { keys: ['O'], label: 'Loan' },
  { keys: ['C'], label: 'Scout' },
  { keys: ['X'], label: 'Pass' },
  { keys: ['←', '→', 'Tab'], label: 'Go from one possible place to the next' },
  { keys: ['Enter'], label: 'Choose this place, or confirm' },
  { keys: ['Esc'], label: 'Close, or go back' },
  { keys: ['H'], label: 'Put your cards away, or show them' },
  { keys: ['M'], label: 'Your tiles' },
  { keys: ['T'], label: 'Standings' },
  { keys: ['L'], label: 'What happened' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['P'], label: 'Look at the board while a window is open' },
  { keys: ['+', '-', '0'], label: 'Make the map larger or smaller, or show all of it' },
  { keys: ['?'], label: 'This list' },
];

/** Where a long name may break on a small card. */
const BREAKS: Record<string, string> = {
  Wolverhampton: 'Wolver\u00adhampton', Kidderminster: 'Kidder\u00adminster', Coalbrookdale: 'Coalbrook\u00addale', Birmingham: 'Birming\u00adham', manufacturer: 'manu\u00adfacturer',
};
export const breakable = (name: string): string => BREAKS[name] ?? name;

export const INDUSTRY_ORDER: readonly IndustryType[] = ['cotton', 'manufacturer', 'pottery', 'coal', 'iron', 'brewery'];

const REGION_COLOR = { blue: '#22476e', teal: '#1e544f', red: '#72282a', yellow: '#6d4d12', purple: '#532d6b', merchant: '#5c4a32' } as const;

export const cardColor = (card: CardDef): string =>
  card.kind === 'location' ? REGION_COLOR[LOCATION_BY_ID[card.locationId ?? '']?.region ?? 'purple'] : card.kind === 'industry' ? '#2d261e' : '#7d5a17';

export function cardArt(card: CardDef): string {
  const { wildLocation, wildIndustry, region } = BRASS_ASSETS.cards;
  if (card.kind === 'wild-location') return wildLocation;
  if (card.kind === 'wild-industry') return wildIndustry;
  if (card.kind === 'location') return region[LOCATION_BY_ID[card.locationId ?? '']?.region ?? 'purple'];
  return card.industryMatch === 'coal' ? region.teal : card.industryMatch === 'iron' ? region.red : card.industryMatch === 'brewery' ? region.yellow : card.industryMatch === 'pottery' ? region.blue : region.purple;
}

/** What the card can build: everything that fits into the city, or its own building. */
export function cardKinds(card: CardDef): IndustryType[] {
  if (card.kind === 'location') return [...new Set(LOCATION_BY_ID[card.locationId ?? '']?.slots.flatMap((s) => s.allowed))];
  if (card.industryMatch === 'cotton-manufacturer') return ['cotton', 'manufacturer'];
  return card.industryMatch ? [card.industryMatch] : [];
}
