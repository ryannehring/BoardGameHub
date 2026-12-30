import type { GameGuide } from '../../hub/tableCoach';
import { PAMIR_ASSETS, PRINTED_IMAGE } from './data';
import { PAX_PAMIR_CUTOUT_ASSETS } from './paxPamirCutoutAssets';

/** What somebody who has never played needs to know before the first turn. */
export const PAMIR_GUIDE: GameGuide = {
  name: 'Pax Pamir',
  cards: [
    {
      title: 'How you win',
      text: 'British, Russians and Afghans fight over six regions. You back one side, and may change. Points come only when a red Dominance Check card is scored. Most points win.',
      image: PAMIR_ASSETS.cover,
    },
    {
      title: 'Two actions a turn',
      text: 'Buy a card from the market, play one from your hand, or use one lying in front of you. Using a card of the favored suit costs no action.',
      image: PAMIR_ASSETS.marketBoard,
    },
    {
      title: 'What a card does',
      text: 'The symbols on the right of a card happen when you play it. Tribes and spies are your own pieces, armies and roads belong to your side.',
      image: PRINTED_IMAGE(7),
    },
    {
      title: 'Rule a region',
      text: 'You rule a region with at least one tribe and more tribes plus armies of your side than anyone else. Others then pay you to play cards there.',
      image: PAX_PAMIR_CUTOUT_ASSETS.tokens.rulerToken,
    },
    {
      title: 'Careful: changing sides',
      text: 'Gifts, patriots and prizes are your influence with your side. Play a patriot (colored name strip) of another side and you join it: all of that is lost.',
      image: PRINTED_IMAGE(22),
    },
    {
      title: 'The red card scores',
      text: 'Is one side four armies and roads ahead of both others? Its backers score by influence. If not, your tribes, spies and gifts count. Four points ahead wins at once.',
      image: PRINTED_IMAGE(101),
    },
  ],
};
