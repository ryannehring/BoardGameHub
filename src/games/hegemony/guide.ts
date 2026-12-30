import type { GameGuide } from '../../hub/tableCoach';
import { HEGEMONY_CUTOUT_ASSETS } from './cutoutAssets';
import { HEGEMONY_ASSETS } from './data';

const { resources, workers } = HEGEMONY_CUTOUT_ASSETS;

/** What a first-time guest needs, before the full rules. */
export const HEGEMONY_GUIDE: GameGuide = {
  name: 'Hegemony',
  cards: [
    {
      title: 'Four classes, one country',
      text: 'Each of you leads one class: Working, Middle, Capitalists or the State. You share jobs, shops and laws. After five rounds the most points win.',
      image: HEGEMONY_ASSETS.cover,
    },
    {
      title: 'One card each turn',
      text: 'You have five turns a round. Use what a card says, or give the card away for a basic action: send workers, buy, build, propose a law. Once a turn you can take a free action as well.',
      image: workers.workingSkilled,
    },
    {
      title: 'Workers make companies run',
      text: 'A company runs when all its places are filled. At the end of the round it makes goods and pays wages to the class of its workers.',
      image: '/assets/hegemony/companies/cap_clinic.webp',
    },
    {
      title: 'What gives you points',
      text: 'Working and Middle Class: use health care, education and luxury. Capitalists: save money. The State: solve events and be trusted by every class. A law you get through: 3 points.',
      image: resources.health,
    },
    {
      title: 'You vote on laws',
      text: 'Five cubes come out of a bag. Each votes the way its class wants. With Influence you add votes. Laws change wages, taxes and prices for everybody.',
      image: workers.votingCubes,
    },
    {
      title: 'The end of a round',
      text: 'Goods are made, wages are paid, families eat, taxes are due. Then you vote, and points are counted. Too little money means a loan, and loans cost money every round.',
      image: resources.money,
    },
  ],
};
