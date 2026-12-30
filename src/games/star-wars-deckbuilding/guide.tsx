import React from 'react';
import type { GameGuide } from '../../hub/tableCoach';
import { numberWord } from '../../hub/words';
import { SignsKey } from './Cards';
import { baseImageUrl, cardImageUrl, CARDS } from './data';
import { FACTION_STARTING_BASE } from './expansionData';
import { factionPlural, settingsFactions } from './factions';
import { SWDB_CUTOUT_ASSETS } from './swdbCutoutAssets';
import type { CardDef, FactionId, MatchSettings } from './types';

/** The game in a minute, with cards of the two sides that play. */
export function swdbGuide(settings: MatchSettings): GameGuide {
  const { empire: first, rebel: second } = settingsFactions(settings);
  const three = numberWord(settings.basesToWin).toLowerCase();
  const example = (usual: string, side: FactionId, fits: (card: CardDef) => boolean) =>
    cardImageUrl(side === 'empire' ? usual : (CARDS.find((c) => c.affiliation === side && fits(c)) ?? { id: usual }).id);
  return {
    name: 'Star Wars: The Deckbuilding Game',
    cards: [
      {
        title: `Destroy ${three} enemy bases`,
        text: `One of you leads the ${factionPlural(first)}, the other one the ${factionPlural(second)}. Each side guards a base, a planet. Whoever destroys ${three} bases of the other side first wins. After a loss the next base comes.`,
        image: baseImageUrl(FACTION_STARTING_BASE[first]),
      },
      {
        title: 'Play your five cards',
        text: 'On your turn you have five cards. Tap one to play it. The small signs under its price say what it gives you.',
        art: <SignsKey compact />,
      },
      {
        title: 'Buy better cards',
        text: 'Pay with resources for a card in the row: one of your own side, or a gray one. It goes to your discard pile, and later it comes into your hand again and again.',
        image: cardImageUrl(settings.edition === 'cw' ? 'cwn-outer-rim-pilot' : 'neu-outer-rim-pilot'),
      },
      {
        title: 'Choose what to attack',
        text: 'Use your attack on the enemy base. Or beat an enemy card in the row: it takes as much attack as its price, and you get the reward that is printed upside down on it.',
        image: example('emp-tie-bomber', first, (c) => Boolean(c.reward && c.cost > 2)),
      },
      {
        title: 'Big ships guard the base',
        text: 'Big ships stay on the table from turn to turn. While the other side has one, you must destroy it before you can attack the base.',
        image: example('emp-star-destroyer', first, (c) => c.type === 'capital-ship'),
      },
      {
        title: 'The Force helps one side',
        text: 'Some cards pull this marker to your side. Then your cards that say “If the Force is with you” do more. All the way over, it gives you 1 extra resource each turn.',
        image: SWDB_CUTOUT_ASSETS.tokens.forceMarker,
      },
    ],
  };
}
