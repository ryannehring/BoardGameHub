import type { Animal, Habitat } from './types';

export const CASCADIA_ASSETS = {
  tabletop: '/assets/cascadia/bg-tabletop.webp',
  cover: '/assets/hub/cover-cascadia.webp',
  scorepad: '/assets/cascadia/scorepad.webp',
  tokens: {
    bear: '/assets/cascadia/tokens/bear.webp',
    elk: '/assets/cascadia/tokens/elk.webp',
    salmon: '/assets/cascadia/tokens/salmon.webp',
    hawk: '/assets/cascadia/tokens/hawk.webp',
    fox: '/assets/cascadia/tokens/fox.webp',
    nature: '/assets/cascadia/tokens/nature.webp',
  } as Record<Animal | 'nature', string>,
  backs: {
    bear: '/assets/cascadia/cards/back-8.webp',
    elk: '/assets/cascadia/cards/back-9.webp',
    salmon: '/assets/cascadia/cards/back-15.webp',
    fox: '/assets/cascadia/cards/back-16.webp',
    hawk: '/assets/cascadia/cards/back-17.webp',
  } as Record<Animal, string>,
};

export const HABITAT_META: Record<Habitat, { label: string; color: string; bg: string; short: string }> = {
  mountain: { label: 'Mountain', color: '#e2e8f0', bg: '#475569', short: 'Mtn' },
  forest: { label: 'Forest', color: '#86efac', bg: '#166534', short: 'For' },
  prairie: { label: 'Prairie', color: '#fde047', bg: '#a16207', short: 'Pra' },
  wetland: { label: 'Wetland', color: '#bef264', bg: '#3f6212', short: 'Wet' },
  river: { label: 'River', color: '#7dd3fc', bg: '#0369a1', short: 'Riv' },
};

export const ANIMAL_META: Record<Animal, { label: string; color: string; bg: string }> = {
  bear: { label: 'Bear', color: '#d6b497', bg: '#5c3b23' },
  elk: { label: 'Elk', color: '#f1deb1', bg: '#8a7241' },
  salmon: { label: 'Salmon', color: '#fda4af', bg: '#be264c' },
  hawk: { label: 'Hawk', color: '#bae6fd', bg: '#0284c7' },
  fox: { label: 'Fox', color: '#fdba74', bg: '#c2590a' },
};

export const ALL_HABITATS: readonly Habitat[] = ['mountain', 'forest', 'prairie', 'wetland', 'river'];
export const ALL_ANIMALS: readonly Animal[] = ['bear', 'elk', 'salmon', 'hawk', 'fox'];
