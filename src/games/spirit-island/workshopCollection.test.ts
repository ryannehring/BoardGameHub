import { describe, expect, it } from 'vitest';
import { workshopCardArt, workshopMediaUrl, workshopSpiritBoard } from './workshopArt';
import { filterWorkshopItems, type WorkshopItem } from './workshopCollection';

describe('the Workshop collection', () => {
  it('resolves the game titles even when their labels differ in the Workshop', () => {
    expect(workshopCardArt('Shadows of the Burning Forest')).toBe(workshopMediaUrl('57037943'));
    expect(workshopCardArt('Overseas Trade Seems Safer')).toBe(workshopMediaUrl('9bd983f2'));
    expect(workshopCardArt('Brandenburg–Prussia')).toBe(workshopMediaUrl('30621f95'));
    expect(workshopCardArt('A card not in the collection')).toBeUndefined();
    expect(workshopCardArt('constructor')).toBeUndefined();
  });

  it('uses separate assets for both sides of a spirit panel', () => {
    expect(workshopSpiritBoard('Eyes Watch From the Trees')).toBe(workshopMediaUrl('5b673702'));
    expect(workshopSpiritBoard('Eyes Watch From the Trees', 'back')).toBe(workshopMediaUrl('96132d40'));
    expect(workshopSpiritBoard('Unknown spirit')).toBeUndefined();
  });

  it('combines category and set with a search for an object that uses the file', () => {
    const item: WorkshopItem = {
      id: 'a', name: 'Lightning’s Boon', kind: 'Card front', category: 'Cards', format: 'webp',
      sets: ['Base Game'], related: ["Lightning's Swift Strike"],
    };
    expect(filterWorkshopItems([item], 'lightnings swift boon', 'Cards', 'Base Game')).toEqual([item]);
    expect(filterWorkshopItems([item], 'lightning', 'Models', '')).toEqual([]);
    expect(filterWorkshopItems([item], '', '', 'Jagged Earth')).toEqual([]);
    expect(filterWorkshopItems([{ ...item, sets: ['Branch & Claw'] }], 'branch and claw', '', '')).toHaveLength(1);
  });
});

