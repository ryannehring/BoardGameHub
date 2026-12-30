import type { GameGuide } from '../../hub/tableCoach';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from './spiritIslandCutoutAssets';
import { workshopCardArt, workshopMediaUrl } from './workshopArt';

const { hubCover, tokens } = SPIRIT_ISLAND_DELUXE_ASSETS;

/** The game in a few minutes, for whoever plays it for the first time. */
export const SPIRIT_ISLAND_GUIDE: GameGuide = {
  name: 'Spirit Island',
  cards: [
    { title: 'You are the island', text: 'Everybody plays a spirit of nature. You win or lose together: drive the Invaders off your island before they ruin it. Talk, plan and help each other.', image: hubCover },
    { title: 'Grow, then play cards', text: 'Each turn you pick a way to grow, then pay Energy to play cards. Cards with a red bird work before the Invaders act, cards with a blue turtle after them.', image: workshopCardArt('Flash Floods') },
    { title: 'Your pieces, your friends', text: 'The pieces in your color are your Presence. Your cards reach out from them. If one of you loses the last one, you all lose. The huts are the Dahan, who live here and fight back.', image: tokens.dahan },
    { title: 'What the Invaders do', text: 'Every turn they Ravage (attack), Build, then Explore, in the kinds of land on their cards. On the map, R marks the next attack and B the next building.', image: workshopMediaUrl('b154befd') },
    { title: 'Blight ruins the land', text: '2 or more damage from the Invaders puts Blight on a land, and each spirit there loses 1 Presence. When the Blight supply runs out for good, you all lose.', image: tokens.blight },
    { title: 'Fear wins the game', text: 'Scare the Invaders to earn Fear cards, which help you. At first you must remove all Invaders to win, after 3 Fear cards only the Towns and Cities, after 6 only the Cities.', image: tokens.fear },
  ],
};
