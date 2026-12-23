import type { ArnakState, Pending } from './types';

/** What a choice is about. Never names a card, a price or an option: those can come from a hidden hand or deck. */
function choiceText(p: Pending): string {
  switch (p.type) {
    case 'arch':
    case 'freeDigL0':
      return 'Sending an archaeologist to a site';
    case 'relocate':
      return 'Moving an archaeologist';
    case 'moveGuardian':
      return 'Moving a guardian';
    case 'overcome':
      return 'Overcoming a guardian';
    case 'activate':
      return 'Choosing a site to activate';
    case 'buy':
      return p.free ? 'Choosing a card to gain' : 'Buying a card at a discount';
    case 'research':
      return 'Moving up the research track';
    case 'selectCard':
      return p.purpose === 'exile'
        ? 'Choosing a card to exile'
        : p.purpose === 'useUp'
        ? 'Choosing a card to use up'
        : 'Looking at drawn cards';
    case 'artifactEffect':
      return 'Using an artifact';
    case 'researchBonusChoice':
    case 'lostTempleBonus':
      return 'Choosing a bonus tile';
    case 'pickAssistant':
    case 'pickOwnAssistant':
    case 'rescueAssistant':
      return 'Choosing an assistant';
    case 'payTravel':
      return 'Paying for travel';
    default:
      return 'Choosing a reward';
  }
}

/** One short line under each explorer on the TV. The prompt on top has the detail. */
export function seatStatus(state: ArnakState, idx: number): string {
  if (state.gameOver) return state.winners.includes(idx) ? 'Winner' : 'Finished';
  if (state.players[idx].passed) return 'Passed this round';
  if (idx !== state.turn.player) return 'Waiting';
  return state.pending ? 'Making a choice' : state.turn.mainDone ? 'Free actions left' : 'Choosing an action';
}

/** Whose turn it is and what they are doing. The TV shows it; the phones act on it. */
export function tvPrompt(state: ArnakState): { title: string; text: string; player: number | null } {
  if (state.gameOver) {
    const names = state.winners.map((i) => state.players[i].name);
    return {
      title: names.length === 1 ? `${names[0]} wins` : `Tie: ${names.join(' and ')}`,
      text: 'The expedition is over.',
      player: names.length === 1 ? state.winners[0] : null,
    };
  }
  const player = state.turn.player;
  const text = state.pending
    ? `${choiceText(state.pending)}.`
    : state.turn.mainDone
    ? 'Main action done. Free actions, then end the turn.'
    : 'One main action: go to a site, overcome a guardian, research, buy or play a card, or pass.';
  return { title: `${state.players[player].name}'s turn`, text, player };
}
