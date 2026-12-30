import { getScoringCard, HABITAT_TILES } from './data';
import type { Animal, CascadiaScoringConfig, Habitat } from './types';

export const CASCADIA_ASSETS = {
  tabletop: '/assets/cascadia/bg-tabletop.webp',
  cover: '/assets/hub/cover-cascadia.webp',
  tokens: {
    bear: '/assets/cascadia/tokens/bear.webp',
    elk: '/assets/cascadia/tokens/elk.webp',
    salmon: '/assets/cascadia/tokens/salmon.webp',
    hawk: '/assets/cascadia/tokens/hawk.webp',
    fox: '/assets/cascadia/tokens/fox.webp',
    nature: '/assets/cascadia/tokens/nature.webp',
  } as Record<Animal | 'nature', string>,
};

/** The five lands: their name in a list, and the word for a single one. `image` is a tile that shows nothing else. */
export const HABITAT_META: Record<Habitat, { label: string; one: string; bg: string; image: string }> = {
  mountain: { label: 'Mountains', one: 'mountain', bg: '#475569', image: '/assets/cascadia/tiles/tile-11.webp' },
  forest: { label: 'Forest', one: 'forest', bg: '#166534', image: '/assets/cascadia/tiles/tile-57.webp' },
  prairie: { label: 'Prairie', one: 'prairie', bg: '#a16207', image: '/assets/cascadia/tiles/tile-55.webp' },
  wetland: { label: 'Wetland', one: 'wetland', bg: '#3f6212', image: '/assets/cascadia/tiles/tile-59.webp' },
  river: { label: 'River', one: 'river', bg: '#0369a1', image: '/assets/cascadia/tiles/tile-60.webp' },
};

export const ANIMAL_META: Record<Animal, { label: string; one: string; many: string; a: string; bg: string }> = {
  bear: { label: 'Bears', one: 'bear', many: 'bears', a: 'a bear', bg: '#5c3b23' },
  elk: { label: 'Elk', one: 'elk', many: 'elk', a: 'an elk', bg: '#8a7241' },
  salmon: { label: 'Salmon', one: 'salmon', many: 'salmon', a: 'a salmon', bg: '#be264c' },
  hawk: { label: 'Hawks', one: 'hawk', many: 'hawks', a: 'a hawk', bg: '#0284c7' },
  fox: { label: 'Foxes', one: 'fox', many: 'foxes', a: 'a fox', bg: '#c2590a' },
};

export const ALL_HABITATS: readonly Habitat[] = ['mountain', 'forest', 'prairie', 'wetland', 'river'];
export const ALL_ANIMALS: readonly Animal[] = ['bear', 'elk', 'salmon', 'hawk', 'fox'];

let held: HTMLImageElement[] = [];
/**
 * Loads the pictures of a match and holds on to them. So no tile comes out of the bag blank, and none stays
 * broken because it was first needed while a phone had no signal.
 */
export function holdPictures(cards: CascadiaScoringConfig['cards']): void {
  held = [
    ...Object.values(CASCADIA_ASSETS.tokens),
    ...HABITAT_TILES.map((tile) => tile.image),
    ...ALL_ANIMALS.map((animal) => getScoringCard(animal, cards[animal]).image),
  ].map((src) => Object.assign(new Image(), { fetchPriority: 'low', src }));
}
