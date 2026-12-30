import React from 'react';
import { RollingDie } from '../../hub/RollingDie';
import type { GameGuide } from '../../hub/tableCoach';
import { getAnimalImageUrl, getHexTileImageUrl, WORKER_CARD_IMAGE_URL } from './assets';
import { PLAYER_COLORS } from './data';

const picture = (category: 'castle' | 'ship') => getHexTileImageUrl({ id: category, category })!;

/** The game in a minute, for whoever plays it for the first time. */
export const COB_GUIDE: GameGuide = {
  name: 'Castles of Burgundy',
  cards: [
    {
      title: 'Fill your estate',
      text: 'Everybody has a map with 37 spaces. Cover it with tiles: animals, ships, castles, buildings. After 25 rounds (short match: 15) the most points win.',
      image: '/assets/hub/cover_cob.webp',
    },
    {
      title: 'Two dice, two actions',
      text: 'Each die does one thing: take a tile from the depot with that number, place a stored tile, sell goods, or bring you 2 workers.',
      art: <span className="cob-howto-dice">{([5, 2] as const).map((n) => <RollingDie key={n} value={n} size={64} color={PLAYER_COLORS[0]} />)}</span>,
    },
    {
      title: 'Take first, place later',
      text: 'A new tile waits in your storage, which holds three. Place it on a space of its color with the number of your die, next to a tile you have.',
      image: picture('castle'),
    },
    {
      title: 'Workers and silver',
      text: 'Each worker you pay moves a die by one, and 6 and 1 are neighbors. Once per turn, 2 silver buy a tile from the Black Market, without a die.',
      image: WORKER_CARD_IMAGE_URL,
    },
    {
      title: 'Placed tiles help you',
      text: 'Animals score points, ships bring goods, a castle gives an extra action, mines pay silver after each phase, and every building has a bonus. Tap a tile to read it.',
      image: picture('ship'),
    },
    {
      title: 'Fill areas early',
      text: 'Fill every space of one area for points: the bigger, the better. And the sooner, the better: 10 extra points in phase A, only 2 in phase E.',
      image: getAnimalImageUrl('sheep', 3),
    },
  ],
};
