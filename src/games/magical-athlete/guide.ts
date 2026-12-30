import type { GameGuide } from '../../hub/tableCoach';
import { getRacerCardUrl, MA_ASSETS } from './assets';

/** The game in a minute, for whoever plays it for the first time. */
export const MAGICAL_ATHLETE_GUIDE: GameGuide = {
  name: 'Magical Athlete',
  cards: [
    { title: 'Win points in four races', text: 'Everybody has a team of silly racers. The first two racers home win gold and silver points, and the race is over. After four races, the most points win.', image: MA_ASSETS.tokens.gold3 },
    { title: 'Build your team', text: 'First, take turns choosing racers until you have four (with two players, eight). Read what they can do: every racer breaks the rules in its own way.', image: getRacerCardUrl('legs') },
    { title: 'Choose one in secret', text: 'Before each race, choose one of your racers. Nobody sees it until all are shown together. Each racer runs only once, so save a good one: later races bring more points.', image: MA_ASSETS.cards.backRacer },
    { title: 'Roll, and your racer walks', text: 'On your turn, roll the die and your racer walks that far. Powers add steps, pull rivals back or trip them, so the walk can differ from the die.', image: MA_ASSETS.boards.mild_mile },
    { title: 'Tripped? Stand up first', text: 'A racer lying on its side has tripped. On its next turn it only stands up and does not move. After that it rolls again.', image: getRacerCardUrl('banana') },
    { title: 'New tracks, new surprises', text: 'Stop on a star: 1 point. On an arrow: it pushes you. On a Trip rock: you fall. Later, Twist cards and whirl tubes shake up the race.', image: MA_ASSETS.boards.wild_wilds },
  ],
};
