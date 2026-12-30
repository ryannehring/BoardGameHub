import type { GameGuide } from '../../hub/tableCoach';
import { ED_ASSETS, stageById } from './data';
import type { StageId } from './types';

const FIRST_STAGE: GameGuide = {
  name: 'Eternal Decks',
  cards: [
    {
      title: 'One team, four Stars',
      text: 'You all win or lose together. Light 4 of the 6 Stars, and you have won. Each Star has its own task, such as filling the bottom lane four times.',
      image: ED_ASSETS.tokens.star,
    },
    {
      title: 'One thing each turn',
      text: 'Usually you play a card on a lane. Two cards side by side never share a color or a number, and each lane has a rule: on Mountain the numbers climb.',
      image: ED_ASSETS.field('mountain'),
    },
    {
      title: 'Full lanes wake Eternals',
      text: 'Fill a lane and wake an Eternal. You get its 8 cards, but its curse starts for everybody, such as no more 9s on the lanes.',
      image: ED_ASSETS.eternal('fairy'),
    },
    {
      title: 'Never run out of cards',
      text: 'Whoever starts a turn without a card loses the match for everybody. Fill lanes to get new cards, or pass a friend one of yours for a Heart.',
      image: ED_ASSETS.tokens.heart,
    },
    {
      title: 'Jewels and the River',
      text: 'A set, such as three cards of one color, makes a Jewel and ends a curse. Its cards go into the River. Five cards there use up a Rare, and without Rares you lose.',
      image: ED_ASSETS.tokens.jewel,
    },
    {
      title: 'Point, do not tell',
      text: 'Never say which numbers you hold. On your turn you may put your two discs on the lanes that you have something good for.',
      image: ED_ASSETS.tokens.disc.red,
    },
  ],
};

/** What somebody needs to know who has never played. The later stages have another goal. */
export function guideFor(stage: StageId): GameGuide {
  if (stage === 'A') return FIRST_STAGE;
  const goal = { title: 'One team, four Keys', text: `You all win or lose together. ${stageById(stage).goal}`, image: ED_ASSETS.tokens.key('yellow') };
  return { ...FIRST_STAGE, cards: [goal, ...FIRST_STAGE.cards.slice(1)] };
}
