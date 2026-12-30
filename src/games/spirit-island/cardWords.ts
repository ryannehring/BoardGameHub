/** Words on the cards that nobody can know in a first game, each in one line. The first ones matter most. */
const WORDS: readonly (readonly [RegExp, string, string])[] = [
  [/\bPush/, 'Push', 'move them to neighboring lands. You choose where.'],
  [/\bGather/, 'Gather', 'bring them in from neighboring lands.'],
  [/\bDefend/, 'Defend', 'stops this much of the Invaders’ damage here until the turn ends.'],
  [/\bActions\b/, 'Actions', 'Ravage (attack), Build and Explore.'],
  [/\bReclaim/, 'Reclaim', 'take used cards back into your hand.'],
  [/\bForget/, 'Forget', 'give up a card for good.'],
  [/\bRepeat/, 'Repeat', 'use it once more this turn.'],
  [/\bStrife/, 'Strife', 'the next time this Invader would do damage, it does none.'],
  [/\bWilds/, 'Wilds', 'stop Explorers from coming here once.'],
  [/\bDisease/, 'Disease', 'stops one Build here.'],
  [/\bBeasts/, 'Beasts', 'do nothing alone, but many powers use them.'],
  [/\bDahan/, 'Dahan', 'the people who live here. They are on your side.'],
  [/\bFear\b/, 'Fear', 'enough of it earns a Fear card, which helps you all.'],
];

export interface CardWord { word: string; meaning: string }

/** What to explain under a card with this text. */
export const cardWords = (text: string, most = 3): CardWord[] =>
  WORDS.filter(([found]) => found.test(text)).slice(0, most).map(([, word, meaning]) => ({ word, meaning }));
