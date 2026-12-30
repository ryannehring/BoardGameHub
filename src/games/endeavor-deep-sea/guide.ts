import type { GameGuide } from '../../hub/tableCoach';

const PICTURES = '/assets/endeavor-deep-sea';

export const ENDEAVOR_GUIDE: GameGuide = {
  name: 'Endeavor: Deep Sea',
  cards: [
    {
      title: 'Explore the deep sea',
      text: 'You lead a research team with a submarine. After six rounds, the most points win. The host can also choose to play together: then you reach goals as one team.',
      image: '/assets/hub/cover-endeavor-deep-sea.webp',
    },
    {
      title: 'Each round, hire somebody',
      text: 'Every round begins with one new specialist for your crew. The card shows what you get at once, and what this person can do.',
      image: `${PICTURES}/specialists/sonar-operator-jr.webp`,
    },
    {
      title: 'One disc, one person',
      text: 'On your turn, put a disc on somebody who is free and do what the card shows. Then the next player goes. Nothing left to do? Pass until the next round.',
      image: `${PICTURES}/specialists/leader-rangers.webp`,
    },
    {
      title: 'What you can do',
      text: 'Travel moves your submarine. Where it is, Sonar finds new zones, and Dive brings a token. Conserve and Journal cost research, and bring steps and points.',
      image: `${PICTURES}/zones/volcanic-island.webp`,
    },
    {
      title: 'Four tracks make you stronger',
      text: 'Reputation: hire better people. Inspiration: more discs. Coordination: more of your crew is free again. Ingenuity: sail farther and deeper, with more submarines.',
      image: `${PICTURES}/boards/player-rangers.webp`,
    },
    {
      title: 'Where points come from',
      text: 'From your four tracks, markers on the Impact board, journals, and the three goals of the mission. Whoever is best at a goal gets extra points.',
      image: `${PICTURES}/boards/impact-1.webp`,
    },
  ],
};
