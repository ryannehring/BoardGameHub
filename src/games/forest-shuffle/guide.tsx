import type { GameGuide } from '../../hub/tableCoach';
import { FS_ASSETS } from './assets';
import { WINTER_IMAGES } from './data';
import { CardLegend } from './pieces';

/** The game in a minute, for whoever plays it for the first time. */
export const FOREST_GUIDE: GameGuide = {
  name: 'Forest Shuffle',
  cards: [
    { title: 'Grow your own forest', text: 'Plant trees, and give animals and plants a home around them. Every card has its own way to bring points. When winter comes, the most points win.', image: FS_ASSETS.cover },
    { title: 'One thing in a turn', text: 'Either take two cards, or play one. You take them from the deck, or from the open cards in the clearing. Your hand can hold 10.', image: FS_ASSETS.cardBack },
    { title: 'What a card shows', text: '1 price, 2 leaf, 3 kind of animal, 4 what happens when you play it, 5 its bonus, 6 its points at the end.', art: <CardLegend /> },
    { title: 'Cards are your money', text: 'Pay the price with other cards from your hand. They go to the clearing, and anybody may take them. If all of them have the leaf of the card you play, you get its bonus too.', image: '/assets/forest-shuffle/cards/base/dk4-14-beech.webp' },
    { title: 'A home at a tree', text: 'Most cards show two animals or plants. You play one of the two: on top of a tree, under it, or at its left or right. No tree yet? Any card can be a sapling, for free.', image: '/assets/forest-shuffle/cards/base/dk2661-07-099.webp' },
    { title: 'Winter ends the game', text: 'Three winter cards lie in the last third of the deck. When the third one comes up, the game is over at once, and the points are counted.', image: WINTER_IMAGES[0] },
  ],
};
