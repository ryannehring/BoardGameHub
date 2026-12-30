import type { GameGuide } from '../../hub/tableCoach';
import { DRILLERS_ASSETS } from './assets';

const { cards, cardBacks, hubCover } = DRILLERS_ASSETS;

/** The game in a minute, for whoever plays it for the first time. */
export const DRILLERS_GUIDE: GameGuide = {
  name: 'Drillers',
  cards: [
    { title: 'Dig deep, sell on top', text: 'Drive down the mine, dig out tunnels and ore, sell the ore on the Surface and buy better cards. Whoever has the most points at the end wins.', image: hubCover },
    { title: 'Fuel pays for everything', text: 'You use a card in one of two ways. Burn it, and it fills your tank. Or play it: that costs fuel, and brings Moves and Drills. With a full tank, burning brings nothing.', image: cards['basic-high-octane'] },
    { title: 'Drills dig, Moves travel', text: 'One Move takes you one floor up or down. One Drill takes one piece of ore. Tunnels and barriers need 1 to 6 Drills, and they are points for you.', image: cards['basic-hydraulic-drill'] },
    { title: 'Come up to sell', text: 'You can carry 3 pieces of ore at first. End your digging on the Surface: your tank gets full, you sell your ore and buy cards. A new card goes on top of your deck.', image: cards['basic-cable-hoist'] },
    { title: 'Keep one, draw three', text: 'At the end of your turn you keep one card for free, and draw three new ones. You always see which card comes next.', image: cardBacks.basic },
    { title: 'The mine closes', text: 'Every tunnel, barrier, and extra ore (once the market row is full) takes a place on your track. When a track is full, everybody else gets one last turn. Be on the Surface by then, or you lose points.', image: cards['card-damage'] },
  ],
};
