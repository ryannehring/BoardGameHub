import type { GameGuide } from '../../hub/tableCoach';
import { cardImageUrl, guardianUrl, siteTileUrl, templeTileUrl } from './assets';
import { ARNAK_DELUXE_ASSETS } from './arnakCutoutAssets';

export const ARNAK_GUIDE: GameGuide = {
  name: 'Lost Ruins of Arnak',
  cards: [
    {
      title: 'Five rounds, most points win',
      text: 'You lead an expedition on a lost island: find sites and idols, overcome guardians, buy cards and climb to the temple. After five rounds the most points win.',
      image: ARNAK_DELUXE_ASSETS.hubCover,
    },
    {
      title: 'One action in every turn',
      text: 'Go to a site, buy a card, research, overcome a guardian, or play a card. What has a lightning bolt ⚡ is free on top. Nothing left to do? Pass until the next round.',
      image: cardImageUrl('exploration-car', 'red'),
    },
    {
      title: 'Cards also pay the way',
      text: 'A way costs a boot, car, ship or plane. A card pays with the symbol in its top corner, instead of being played. Or hire a plane for 2 coins: it pays any way.',
      image: cardImageUrl('automobile'),
    },
    {
      title: 'Discover new sites',
      text: 'It costs 3 compasses, or 6 for the sites at the top, and the way there. You get an idol worth 3 points and the reward of the site at once. But a guardian wakes up.',
      image: siteTileUrl('s1601'),
    },
    {
      title: 'Overcome guardians, or get Fear',
      text: 'Pay the price on the guardian beside your archaeologist: 5 points and a bonus to use once. If it is still there when the round ends, you get a Fear card: minus 1 point.',
      image: guardianUrl('g1301'),
    },
    {
      title: 'Climb to the Lost Temple',
      text: 'Pay to move your magnifying glass or your notebook one row up. Every row brings a reward and more points. The notebook can never be higher than the glass.',
      image: templeTileUrl(11),
    },
  ],
};

/** The six cards stand side by side on a TV: only what can be read from the sofa. The phones tell the rest. */
const TV_TEXTS = [
  'Find sites, overcome guardians, buy cards and climb to the temple.',
  'Go to a site, buy a card, research, overcome a guardian, or play a card. What has a ⚡ is free.',
  'Every way costs a boot, car, ship or plane. The symbol at the top of a card pays for it.',
  'Pay 3 or 6 compasses and the way. You get an idol and the reward of the site.',
  'Pay its price and get 5 points. Or take a Fear card home: minus 1 point.',
  'Move your magnifying glass and your notebook up: a reward and more points in every row.',
];
export const ARNAK_TV_CARDS = ARNAK_GUIDE.cards.map((card, i) => ({ ...card, text: TV_TEXTS[i] }));
