import React from 'react';
import type { HowToCard } from '../../hub/partyCoach';
import { FTK_ASSETS } from './assets';
import { Bag, CourseBack } from './pieces';

const { cards, pieces } = FTK_ASSETS;

/** The whole game in four cards, for someone who scanned the code a minute ago. */
export const HOW_TO_PLAY: readonly HowToCard[] = [
  {
    title: 'Three teams, one ship',
    text: 'Sailors want to go east, pirates west. The cult wants to find the Kraken, a giant sea monster. Only your phone knows your team.',
    art: <span className="ftk-howto"><img src={cards.pirate} alt="" /><img src={cards.cultLeader} alt="" /><img src={cards.sailor} alt="" /></span>,
  },
  {
    title: 'Who can be trusted?',
    text: 'Each round a captain picks a lieutenant and a navigator. Argue about it! You may lie as much as you like.',
    art: <span className="ftk-howto is-round"><img src={pieces.captain} alt="" /><img src={pieces.lieutenant} alt="" /><img src={pieces.navigator} alt="" /></span>,
  },
  {
    title: 'Mutiny!',
    text: 'Everyone else secretly puts guns in a bag. With 3 guns in all (4 or 5 in a big group), somebody else becomes captain. But then those guns are gone.',
    art: <span className="ftk-howto is-round"><Bag /><img src={pieces.gun} alt="" /><Bag /></span>,
  },
  {
    title: 'Secret steering',
    text: 'Captain and lieutenant each put one card in the logbook. The navigator plays one of the two. Then everybody blames everybody.',
    art: <span className="ftk-howto"><img src={cards.navRed} alt="" /><CourseBack /><img src={cards.navBlue} alt="" /></span>,
  },
];
