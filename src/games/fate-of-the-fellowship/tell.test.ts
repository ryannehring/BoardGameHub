import { describe, expect, it } from 'vitest';
import { forReader, newsInText, placeInText, symbolsInText } from './tell';

describe('The words of the match', () => {
  it('says "you" to the person it is about, and names the others', () => {
    const names = ['Ida', 'Otto', 'Rose'];
    expect(forReader('{0} gave Shire Provisions to {2}.', names, 2)).toBe('Ida gave Shire Provisions to you.');
    expect(forReader('{0} gave Shire Provisions to {2}.', names, 0)).toBe('You gave Shire Provisions to Rose.');
    expect(forReader('{0} gave Shire Provisions to {2}.', names, null)).toBe('Ida gave Shire Provisions to Rose.');
  });

  it('counts and names things the way people do', () => {
    expect(symbolsInText({ ring: 2, cloak: 1, valor: 2 })).toBe('2 Valor, 1 Cloak and 2 Rings');
    expect(placeInText('the-shire')).toBe('the Shire');
    expect(placeInText('bree')).toBe('Bree');
  });

  it('tells a march, a fight and new enemies', () => {
    const march = { kind: 'card', title: 'Uruk-hai', march: true, from: 'isengard', to: 'fords-of-isen', count: 2, lost: 0 } as const;
    expect(newsInText(march)).toBe('2 enemies marched from Isengard to the Fords of Isen.');
    expect(newsInText({ ...march, count: 1, lost: 1 })).toBe('1 enemy marched from Isengard to the Fords of Isen. In the fight there, 1 enemy and 1 of our troops fell.');
    expect(newsInText({ ...march, to: 'isengard', count: 1 })).toBe('nobody marched, but 1 new enemy came to Isengard.');
    expect(newsInText({ ...march, march: false, to: 'isengard', count: 1, nazgul: { from: 'mordor', to: 'gondor' }, eye: 'rohan' }))
      .toBe('1 new enemy came to Isengard. A Nazgûl flew from Mordor to Gondor. The Eye turned to Rohan.');
  });

  it('says what The Skies Darken cost', () => {
    const darken = { kind: 'darken', region: 'rohan', place: 'isengard', count: 2, found: true, hopeLost: 1, cards: 3, more: true } as const;
    expect(newsInText(darken)).toBe('The Eye and a Nazgûl went to Rohan. 2 new enemies came to Isengard. Frodo and Sam were there: 1 Hope lost.');
    expect(newsInText({ ...darken, shielded: true, hopeLost: 0 })).toContain('they were protected');
  });
});
