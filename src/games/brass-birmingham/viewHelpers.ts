import React from 'react';
import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import { BRASS_ASSETS } from './assets';
import { LOCATION_BY_ID, marketNextBuyPrice } from './data';
import type { CardDef, IndustryType, PlayerSetupConfig } from './types';

export type ActionMode = 'idle' | 'build' | 'network' | 'develop' | 'sell' | 'loan' | 'scout' | 'pass';

export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

export const HOTKEY_SPECS: HotkeySpec[] = [
  { keys: ['H'], label: 'Pop up / Pin Hand of illustrated cards (or hover bottom edge)' },
  { keys: ['1–8'], label: 'Select card in hand (pops hand up cleanly)' },
  { keys: ['B'], label: 'Build industry mode (click any glowing city)' },
  { keys: ['N'], label: 'Network mode (click glowing green track ovals)' },
  { keys: ['D'], label: 'Develop 1–2 tiles from your Industries mat' },
  { keys: ['S'], label: 'Sell goods to connected Merchants' },
  { keys: ['O'], label: 'Take £30 Loan (-3 Income levels)' },
  { keys: ['C'], label: 'Scout (discard 3 cards for 2 Wilds)' },
  { keys: ['X'], label: 'Pass action (discard selected card)' },
  { keys: ['M'], label: 'Open Illustrated Courtyard Industries Mat' },
  { keys: ['T'], label: 'Open Income Track & Standings overview' },
  { keys: ['L'], label: 'Toggle Game Log Chronicle drawer' },
  { keys: ['G'], label: 'Open Rules & 45-Tile Compendium' },
  { keys: ['← / → / Tab'], label: 'Cycle legal board targets' },
  { keys: ['Enter'], label: 'Confirm focused target or action' },
  { keys: ['P'], label: 'Peek Board during Cutscene or Choice modal' },
  { keys: ['Esc'], label: 'Cancel mode / Close modal / Un-peek' },
  { keys: ['+ / - / 0'], label: 'Zoom map In / Out / Reset' },
  { keys: ['?'], label: 'Open Keyboard Hotkeys guide' },
];

export const DEFAULT_SEATS: PlayerSetupConfig[] = [
  { id: 'p1', name: 'Eleanor Coade', ai: false },
  { id: 'p2', name: 'Brunel AI', ai: true },
  { id: 'p3', name: 'Wedgwood AI', ai: true },
  { id: 'p4', name: 'Arkwright AI', ai: true },
];

export const DOCK_INDUSTRY_ORDER: readonly IndustryType[] = [
  'brewery',
  'coal',
  'iron',
  'cotton',
  'manufacturer',
  'pottery',
];

export function shortCardBannerTitle(card: CardDef): string {
  if (card.kind === 'wild-location') return 'WILD CITY';
  if (card.kind === 'wild-industry') return 'WILD IND.';
  if (card.industryMatch === 'cotton-manufacturer') return 'COTTON/MFG';
  if (card.industryMatch === 'iron') return 'IRON WORKS';
  if (card.industryMatch === 'coal') return 'COAL MINE';
  if (card.industryMatch === 'brewery') return 'BREWERY';
  if (card.industryMatch === 'pottery') return 'POTTERY';
  if (card.name === 'Stoke-on-Trent') return 'STOKE';
  if (card.name === 'Burton-on-Trent') return 'BURTON';
  if (card.name === 'Wolverhampton') return 'WOLVERH.';
  if (card.name === 'Coalbrookdale') return 'COALBRK.';
  if (card.name === 'Kidderminster') return 'KIDDERM.';
  return card.name.toUpperCase();
}

export function getCardArtUrl(card: CardDef): string {
  if (card.kind === 'wild-location') return BRASS_ASSETS.cards.wildLocation;
  if (card.kind === 'wild-industry') return BRASS_ASSETS.cards.wildIndustry;
  if (card.kind === 'location' && card.locationId) {
    const loc = LOCATION_BY_ID[card.locationId];
    if (loc) return BRASS_ASSETS.cards.region[loc.region];
  }
  // Industry cards use authentic industrial art
  if (card.industryMatch === 'coal') return BRASS_ASSETS.cards.region.teal;
  if (card.industryMatch === 'iron') return BRASS_ASSETS.cards.region.red;
  if (card.industryMatch === 'brewery') return BRASS_ASSETS.cards.region.yellow;
  if (card.industryMatch === 'pottery') return BRASS_ASSETS.cards.region.blue;
  return BRASS_ASSETS.cards.region.purple;
}

export function getCardBannerColor(card: CardDef): string {
  if (card.kind === 'wild-location' || card.kind === 'wild-industry') return '#7d5a17';
  if (card.kind === 'location' && card.locationId) {
    const r = LOCATION_BY_ID[card.locationId]?.region;
    if (r === 'blue') return '#22476e';
    if (r === 'teal') return '#1e544f';
    if (r === 'red') return '#72282a';
    if (r === 'yellow') return '#7c5918';
    return '#532d6b';
  }
  return '#2d261e';
}

export function renderMarketTube(
  label: string,
  cubes: number,
  maxCubes: number,
  overflowPrice: number,
  iconUrl: string,
  tone: 'coal' | 'iron'
) {
  const tiers = maxCubes / 2;
  const buyNow = marketNextBuyPrice(cubes, maxCubes, overflowPrice);
  const rows: Array<{ price: number; filled: number }> = [];
  for (let price = tiers; price >= 1; price--) {
    const cubesNeeded = (tiers - price) * 2;
    const filled = Math.max(0, Math.min(2, cubes - cubesNeeded));
    rows.push({ price, filled });
  }

  return React.createElement(
    'div',
    { className: 'bb-tube', title: `${label} Market · Next buy: £${buyNow} · ${cubes}/${maxCubes} cubes` },
    React.createElement('div', { className: `bb-tube-cap${cubes === 0 ? ' is-active' : ''}` }, React.createElement('span', null, overflowPrice)),
    React.createElement(
      'div',
      { className: 'bb-tube-body' },
      rows.map((r) =>
        React.createElement(
          'div',
          { key: r.price, className: `bb-tube-row${buyNow === r.price ? ' is-next' : ''}` },
          React.createElement('span', { className: 'bb-tube-price' }, r.price),
          React.createElement(
            'span',
            { className: 'bb-tube-sockets' },
            [0, 1].map((idx) =>
              React.createElement(
                'span',
                { key: idx, className: `bb-tube-socket tone-${tone}${idx < r.filled ? ' is-filled' : ''}` },
                idx < r.filled
                  ? React.createElement('img', { src: iconUrl, alt: '', className: 'bb-tube-cube-img', draggable: false })
                  : null
              )
            )
          )
        )
      )
    ),
    React.createElement('div', { className: 'bb-tube-label' }, label)
  );
}
