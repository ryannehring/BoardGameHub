import type { GameGuide } from '../../hub/tableCoach';

const IMG = '/assets/tag-team';

/** The game in a minute, for whoever plays it for the first time. */
export const TAG_TEAM_GUIDE: GameGuide = {
  name: 'Tag Team',
  cards: [
    { title: 'Knock out one fighter', text: 'Each of you leads a team of two fighters. As soon as one of them has no health left, the match is over, and the other team wins.', image: '/assets/hub/cover_tagteam.webp' },
    { title: 'Cards turn over together', text: 'In a fight, both teams turn over their cards one by one: first against first, second against second, to the end. Both cards count at once.', image: `${IMG}/cards/card-back-fighter.webp` },
    { title: 'Attack, block and heal', text: 'The red star is an attack. It takes as much health as that fighter has Power, the purple cubes. A shield stops all attacks of this turn. Green heals.', image: `${IMG}/cards/joan_sword-of-st-michael.webp` },
    { title: 'Add one card', text: 'After each fight you get three cards. Keep one, and put it anywhere in your row. Nothing is ever shuffled: your cards keep their order for the whole match.', image: `${IMG}/cards/ching-shih_raiding-party.webp` },
    { title: 'Remember what comes next', text: 'The other team’s cards keep their order, too. Remember where the big attack comes, and put a shield there. A new card can push it back by one.', image: `${IMG}/cards/joan_holy-shield.webp` },
    { title: 'Every fighter has a trick', text: 'Tap a fighter’s picture to see the board and all the cards. For your first match, two good teams are ready.', image: `${IMG}/boards/bodvar.webp` },
  ],
};
