import type { GameGuide } from '../../hub/tableCoach';
import { CASCADIA_ASSETS } from './assets';

/** The game in a minute, for whoever plays it for the first time. */
export const CASCADIA_GUIDE: GameGuide = {
  name: 'Cascadia',
  cards: [
    { title: 'Build your own land', text: 'Everybody builds a land of their own, with forests, rivers and animals. After 20 turns each, the most points win.', image: '/assets/cascadia/starters/starter-4.webp' },
    { title: 'Take a pair', text: 'On your turn, four pairs are on offer. Each is a tile and an animal. Take one pair, and you get both.', image: '/assets/cascadia/tiles/tile-17.webp' },
    { title: 'Lay the tile', text: 'Put it next to your land, and turn it so that the same lands touch. For every kind of land, each tile of your biggest one is a point.', image: '/assets/cascadia/tiles/tile-20.webp' },
    { title: 'The animal moves in', text: 'It goes on any free tile of yours that shows its picture. If there is none, it goes back into the bag.', image: CASCADIA_ASSETS.tokens.fox },
    { title: 'Every animal wants something', text: 'Each animal has a goal card. It may say that bears want to live in pairs, or that hawks want to be alone. These cards bring most of the points.', image: '/assets/cascadia/cards/card-00.webp' },
    { title: 'Pinecones help you', text: 'An animal on a tile with a pinecone earns you one. Before you take a pair, you can spend it to mix any tile with any animal. Each one you keep is a point.', image: CASCADIA_ASSETS.tokens.nature },
  ],
};
