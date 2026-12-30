import type { GameGuide } from '../../hub/tableCoach';
import { FOTF_ASSETS } from './assets';

/** The game in a minute, for whoever plays it for the first time. */
export const FATE_GUIDE: GameGuide = {
  name: 'Fate of the Fellowship',
  cards: [
    { title: 'Save Middle-earth together', text: 'You all win or lose together. Finish the quests, then bring Frodo and Sam to Mount Doom. You lose when Hope is at 0 or the cards run out.', image: FOTF_ASSETS.hubCover },
    { title: 'Two heroes, five actions', text: 'One of your heroes takes 4 actions, then another takes 1. They travel, call troops, fight or collect symbols. After that you draw 2 cards.', image: FOTF_ASSETS.portraits.gandalf },
    { title: 'Symbols pay for quests', text: 'In a Haven, marked with a white tower, a hero takes 1 symbol, or trades a card for its symbols. The quests at the starred places cost such symbols.', image: FOTF_ASSETS.minis.haven },
    { title: 'The Eye hunts Frodo', text: 'When Frodo and Sam move, dice search for them: one for each enemy, Nazgûl or Eye where they arrive. Bad dice cost Hope. A Cloak takes one die away, a Ring rolls one again.', image: FOTF_ASSETS.minis.eye },
    { title: 'Then the Shadow moves', text: 'After every turn 2 to 4 Shadow cards bring new enemies or make them march along the red arrows. If they reach a Haven without troops, it falls: 2 Hope lost.', image: FOTF_ASSETS.minis.shadow },
    { title: 'Plan it together', text: 'Talk about your cards before you move. Heroes in the same place can hand over a card. Every hero has a free ability, once each turn.', image: FOTF_ASSETS.portraits.legolas },
  ],
};
