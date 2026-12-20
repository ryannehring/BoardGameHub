import type { Resource } from './types';

export const EV_ASSETS = {
  tabletop: '/assets/everdell/bg-tabletop.webp',
  cover: '/assets/hub/cover-everdell.webp',
  board: '/assets/everdell/base-board.webp',
  everTreeEvents: '/assets/everdell/ever-tree-events.webp',
  everTreeMeeples: '/assets/everdell/ever-tree-meeples.webp',
  cardBack: '/assets/everdell/cards/card-back.webp',
  forestBack: '/assets/everdell/forest/forest-back.webp',
  eventBack: '/assets/everdell/events/event-back.webp',
  tokens: {
    twig: '/assets/everdell/tokens/twig.webp',
    resin: '/assets/everdell/tokens/resin.webp',
    pebble: '/assets/everdell/tokens/pebble.webp',
    berry: '/assets/everdell/tokens/berry.webp',
    vp: '/assets/everdell/tokens/vp.webp',
  } as Record<Resource | 'vp', string>,
};

export const RESOURCE_LIST: readonly Resource[] = ['twig', 'resin', 'pebble', 'berry'];

export const RESOURCE_LABEL: Record<Resource, string> = {
  twig: 'Twig',
  resin: 'Resin',
  pebble: 'Pebble',
  berry: 'Berry',
};

export const EV_CLANS = [
  { name: 'Hedgehogs', color: '#8b5a2b' },
  { name: 'Squirrels', color: '#ea580c' },
  { name: 'Turtles', color: '#16a34a' },
  { name: 'Mice', color: '#64748b' },
] as const;

export const CATEGORY_COLOR = {
  tan: '#c2a67d',
  green: '#22c55e',
  red: '#ef4444',
  blue: '#3b82f6',
  purple: '#a855f7',
} as const;
