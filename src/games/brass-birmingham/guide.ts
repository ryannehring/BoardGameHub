import type { GameGuide } from '../../hub/tableCoach';
import { BRASS_ASSETS } from './assets';

/** The game in a minute, for whoever plays it for the first time. */
export const BRASS_GUIDE: GameGuide = {
  name: 'Brass: Birmingham',
  cards: [
    { title: 'Most points win', text: 'You own factories around Birmingham, 200 years ago. Your buildings and the canals and railways between them bring points. They are counted twice: halfway, and at the end.', image: BRASS_ASSETS.cover },
    { title: 'Every action costs a card', text: 'On your turn you do two things: build, link, sell, develop, take a loan or scout. Each costs a card from your hand. Then you draw new ones.', image: BRASS_ASSETS.cards.cardBack },
    { title: 'Where you may build', text: 'A card with a city lets you build in that city. A card with a building lets you build it where you have a building or a link already. At the very start, that is anywhere.', image: BRASS_ASSETS.cards.region.red },
    { title: 'Coal, iron and beer', text: 'Many buildings need coal or iron: from mines and iron works on the map, or from the market. Coal has to come along canals or railways. To sell something you mostly need beer.', image: BRASS_ASSETS.tokens.beer },
    { title: 'A building pays when it turns over', text: 'Then you earn more every round, and it brings points. Mills, manufacturers and potteries turn over when you sell to a merchant town. Mines, iron works and breweries turn over when they are empty.', image: BRASS_ASSETS.industries.cotton },
    { title: 'First canals, then railways', text: 'Halfway, all canals and all level I buildings are counted and leave the map. Then you build railways, and every one needs coal.', image: BRASS_ASSETS.tokens.locomotive },
  ],
};
