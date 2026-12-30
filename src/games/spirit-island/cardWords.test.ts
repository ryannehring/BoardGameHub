import { describe, expect, it } from 'vitest';
import { cardWords } from './cardWords';
import { ALL_POWERS } from './engine/powers';

const words = (id: string) => cardWords(ALL_POWERS[id].description).map(({ word }) => word);

describe('words explained under a card', () => {
  it('picks the words that stand on the card', () => {
    expect(words('wash_away')).toEqual(['Push']);
    expect(words('rivers_bounty')).toEqual(['Gather', 'Dahan']);
    expect(words('flash_floods')).toEqual([]);
  });

  it('keeps it short', () => {
    for (const { description } of Object.values(ALL_POWERS)) expect(cardWords(description).length).toBeLessThanOrEqual(3);
  });
});
