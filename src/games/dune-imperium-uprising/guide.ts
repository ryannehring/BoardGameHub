import type { HowToCard } from '../../hub/partyCoach';
import type { GameGuide } from '../../hub/tableCoach';

const ART = '/assets/dune-imperium-uprising';

const goal: HowToCard = {
  title: 'First to 10 points',
  text: 'You lead a house on a desert planet. When somebody has 10 points at the end of a round, the match is over, and the most points win. After ten rounds it is over anyway.',
  image: '/assets/hub/cover-dune-imperium-uprising.webp',
};
const teams: HowToCard[] = [
  {
    title: 'Two teams, 10 points',
    text: 'Three against three on a desert planet. When any player has 10 points at the end of a round, the match is over. Each team adds up its points, and the higher sum wins. Nine rounds at most.',
    image: '/assets/hub/cover-dune-imperium-uprising.webp',
  },
  {
    title: 'Commanders and Allies',
    text: 'Muad’Dib and Shaddam lead the teams. They have no troops of their own: each of their turns helps one of their two Allies, who gets the troops and the Influence.',
    image: `${ART}/six/leader/muadDib.webp`,
  },
];
const turns: HowToCard[] = [
  {
    title: 'Send your Agents',
    text: 'A round starts with five cards and two Agents. In turns, everybody plays a card and sends an Agent to a space with the same symbol. Some spaces cost something, and all of them give something.',
    image: `${ART}/six/card/diplomacy.webp`,
  },
  {
    title: 'Then reveal and buy',
    text: 'No Agents left? Reveal the rest of your hand. The blue numbers on it are persuasion: use it to buy better cards. You draw them in a later round.',
    image: `${ART}/six/card/convincingArgument.webp`,
  },
  {
    title: 'Fight for the prize',
    text: 'Every round has a prize card. Spaces with crossed swords let you send troops into the fight. A troop counts 2 and a sword 1. The strongest wins. Troops you sent are used up.',
    image: `${ART}/std/conflict/skirmishA.webp`,
  },
  {
    title: 'Friends give points',
    text: 'Visit the four Factions on the left side of the board. The second step up a track gives 1 point. Whoever is first on the fourth step gets 1 more, until somebody climbs higher.',
    image: `${ART}/std/board.webp`,
  },
];
const extras: HowToCard = {
  title: 'Pictures and Spies',
  text: 'You start with a picture: a mouse, a knife or a flyer. Win a prize card with the same picture, and you get 1 point. A Spy next to a space lets you in when somebody is there already, or gives you a card.',
  image: `${ART}/tokens/token-spy.webp`,
};

export const DUNE_GUIDE: GameGuide = { name: 'Dune: Imperium – Uprising', cards: [goal, ...turns, extras] };
/** Three against three. The picture pairs are in the full rules there. */
export const DUNE_TEAM_GUIDE: GameGuide = { name: DUNE_GUIDE.name, cards: [...teams, ...turns] };
