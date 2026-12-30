import { OBJECTIVES } from './data';
import { getActingSeat, getCharacterRemainingActions, getTotalActionsLeftThisTurn } from './engine';
import { actions, capital, dice, heroInText, placeInText, verb } from './tell';
import type { CharacterId, FateGameState, StoryEvent } from './types';

const has = (hero: CharacterId) => verb(hero, 'has', 'have');

/** What everybody is looking at while the news of the Shadow, or of a quest, are told. */
function newsLine(news: StoryEvent): string | null {
  switch (news.kind) {
    case 'card': {
      const left = news.after.shadowLeft;
      return `The Shadow moves. ${left > 0 ? `${left} more ${left === 1 ? 'card' : 'cards'} after this one.` : 'This is the last card of the turn.'}`;
    }
    case 'darken': return 'The Skies Darken: the Shadow grows stronger.';
    case 'fallen': return `${capital(placeInText(news.place))} has fallen.`;
    case 'freed': return `${capital(placeInText(news.place))} is free.`;
    case 'quest': return `A quest is done: ${OBJECTIVES[news.quest].title}.`;
    default: return null;
  }
}

/** The one line that is always in sight: whose turn it is, and what this person does now. */
export function nowText(state: FateGameState, { me, mine, shared, rolled, news }: {
  /** The seat of this device, if there is just one. */
  me: number | null;
  /** Somebody at this device has to act. */
  mine: boolean;
  shared: boolean;
  /** This screen has already shown the dice that lie on the table. */
  rolled: boolean;
  news: StoryEvent | null;
}): string {
  const told = news && newsLine(news);
  if (told) return told;
  if (state.status === 'won') return `You did it: the Ring is destroyed, in round ${state.round}.`;
  if (state.status === 'lost') return state.endReason ?? 'The Shadow has won.';

  const seat = state.players[getActingSeat(state)];
  const who = seat.standIn && seat.index === me ? 'The computer' : seat.isAi ? `${seat.name} (computer)` : seat.name;
  const others = me === null && !shared ? `You are watching. ${who}` : who;
  /** On a shared device the name says who is meant. */
  const call = (text: string) => (shared ? `${seat.name}: ${text}` : capital(text));
  const prompt = state.pendingPrompt;
  switch (prompt?.kind) {
    case 'battle-mitigate': return mine ? call('your dice are down. What now?')
      : rolled ? `${others} has rolled, and decides what to do now.` : `${others} is fighting at ${placeInText(prompt.battle.locationId)} with ${dice(prompt.battle.diceCount)}.`;
    case 'search-mitigate': return mine ? 'The Eye is looking for Frodo and Sam.'
      : rolled ? `${others} has rolled, and decides what to do now.` : `${others} rolls: will the Eye find Frodo and Sam?`;
    case 'discard-to-limit': return mine
      ? call(`you hold ${seat.hand.length} cards, and 7 are allowed. Choose ${prompt.mustDiscard} to put away.`)
      : `${others} has too many cards and puts ${prompt.mustDiscard} away.`;
    case 'mirror-reorder': return mine ? 'These Shadow cards come next. Put them in the order that hurts least.' : `${others} sorts the next Shadow cards in Galadriel’s Mirror.`;
  }

  const deck = state.playerDeck.length;
  if (state.phase === 'draw') return mine ? call(`draw 2 cards. ${deck} ${deck === 1 ? 'is' : 'are'} left, and an empty deck loses the game.`) : `${others} draws 2 cards.`;
  if (state.phase === 'shadow') {
    const n = state.shadowCardsRemainingToDraw;
    return mine ? call(`now the Shadow moves. Turn over ${n === 1 ? '1 more card' : `${n} cards, one after the other`}.`) : `${others} turns over Shadow cards. ${n} ${n === 1 ? 'is' : 'are'} left.`;
  }

  const left = (hero: CharacterId) => getCharacterRemainingActions(state, hero);
  const first = state.primaryCharacterId;
  const second = seat.characterIds.find((id) => id !== first && left(id) > 0);
  const more = seat.characterIds.length > 2;
  if (!mine) {
    const hero = first && left(first) > 0 ? first : second;
    return `${others} is playing${first && hero ? `: ${heroInText(hero)} ${has(hero)} ${actions(left(hero))} left` : ''}.`;
  }
  if (getTotalActionsLeftThisTurn(state) <= 0) return call('all your actions are done. Now draw 2 cards.');
  if (deck < 2) return `${shared ? `${seat.name}, your last turn` : 'Your last turn'}: win with these actions, or the cards run out.`;
  const yours = shared ? `${seat.name}’s turn: ` : 'Your turn: ';
  if (!first) return `${yours}one hero takes 4 actions, then ${more ? 'another' : 'the other'} 1.`;
  if (left(first) > 0) return `${yours}${heroInText(first)} ${has(first)} ${actions(left(first))} left${second ? `, then ${more ? 'another hero has' : `${heroInText(second)} ${has(second)}`} ${left(second)}` : ''}.`;
  return `${yours}${more ? 'one more hero has' : `${heroInText(second!)} ${has(second!)}`} ${actions(left(second!))} left. Then you draw cards.`;
}
