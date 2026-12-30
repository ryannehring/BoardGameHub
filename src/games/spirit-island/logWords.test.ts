import { describe, expect, it } from 'vitest';
import { playOut, testGame, testRng } from './engine/testPlay';
import { logWords } from './logWords';

describe('the log in plain words', () => {
  it.each([
    ['Ravage in A-2: 8 Attack - 0 Defend = 8 Net Damage.', 'The Invaders attack A2 with 8 damage.'],
    ['Ravage in A-2: 8 Attack - 3 Defend = 5 Net Damage.', 'The Invaders attack A2 with 8 damage. Defend stops 3 of it.'],
    ['Ravage in A-2: 2 Attack - 6 Defend = 0 Net Damage.', 'The Invaders attack A2 with 2 damage. Defend stops all of it.'],
    ['Dahan counterattacked in A-5 for 2 Damage (1 Invader(s) destroyed)!', 'The Dahan in A5 hit back with 2 damage: 1 Invader destroyed.'],
    ['Rose resolves Boon of Vigor on Max.', 'Rose uses Boon of Vigor on Max.'],
    ['Rose resolves Boon of Vigor on Anna Lee (Threshold met!).', 'Rose uses Boon of Vigor on Anna Lee.'],
    ['Rose unleashes Massive Flooding (Tier 2) on B-4!', 'Rose uses Massive Flooding on B4.'],
    ['Max uses Call on Midnight\'s Dream on B-4.', 'Max uses Call on Midnight\'s Dream on B4.'],
    ['Pushed 1 dahan from A-7 -> A-5.', '1 Dahan moves from A7 to A5.'],
    ['Explore (Sands (II), Stage 2): 8 Explorers arrived.', '8 Explorers arrive (Sands II).'],
    ['Build (Sands (II)): Built 1 Town and 1 City.', 'The Invaders build 1 Town and 1 City (Sands II).'],
    ['Build (Wetlands (III)): Built 1 City.', 'The Invaders build 1 City (Wetlands III).'],
    ['Build (Jungle (II)): Built nothing.', 'Nothing is built (Jungle II).'],
    ['High Immigration (Mountain (II)): Built 1 Town.', 'The Invaders build 1 Town (Mountain II).'],
    ['Dahan Raid dealt 1 Damage in B-8, wiping all 1 Invader(s)!', 'Dahan Raid: 1 damage in B8, 1 Invader destroyed.'],
    ['Flash Floods dealt 4 Damage in A-3, wiping all 2 Invaders!', 'Flash Floods: 4 damage in A3, all 2 Invaders destroyed.'],
    ['Something nobody has thought of in A-4.', 'Something nobody has thought of in A4.'],
  ])('%s', (engine, plain) => expect(logWords(engine)).toBe(plain));

  it('leaves none of the engine\'s own words in a whole game', () => {
    for (const seed of [3, 11, 27]) {
      const { log } = playOut(testGame(['river', 'lightning', 'earth'], { seed }), testRng(seed));
      const odd = log.map(entry => logWords(entry.message)).filter(line => /Net Damage|->|\(s\)|---|===|\(Total|Blight Pool|auto-dist|resolves|Growth|reclaimed|counterattacked|Setup/.test(line));
      expect(odd).toEqual([]);
    }
  });
});
