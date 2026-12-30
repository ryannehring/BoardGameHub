import type { GameGuide } from '../../hub/tableCoach';
import { EV_ASSETS } from './assets';

/** The game in a minute, for whoever plays it for the first time. */
export const EVERDELL_GUIDE: GameGuide = {
  name: 'Everdell',
  cards: [
    { title: 'Build the best city', text: 'Play cards into your city: buildings and animals, up to 15. The gold coin on a card shows its points. Most points at the end win.', image: '/assets/everdell/cards/c-10915.webp' },
    { title: 'One thing per turn', text: 'On your turn you send a worker to a place, or you play one card. What glows is possible. Then the next player goes.', image: EV_ASSETS.board },
    { title: 'Workers fetch things', text: 'Tap a place, and a worker goes there. It brings twigs, resin, pebbles, berries or new cards. Many places have room for only one worker.', image: '/assets/everdell/forest/f-15009.webp' },
    { title: 'What a card costs', text: 'The signs on its left side show the price. You can play cards from your hand and from the Meadow: 8 open cards for everybody.', image: '/assets/everdell/cards/c-36500.webp' },
    { title: 'Buildings bring friends', text: 'You have a Farm? Then one Harvester or Gatherer moves in for free. The wooden sign on top of an animal card names its building.', image: '/assets/everdell/cards/c-36600.webp' },
    { title: 'Seasons bring workers', text: 'All workers out? Start the next season on your turn: they come home, and more join them. In spring and autumn your green cards work again. After autumn you are finished.', image: EV_ASSETS.everTreeMeeples },
  ],
};
