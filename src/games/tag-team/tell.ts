import { listNames } from '../../hub/words';
import { FIGHTERS } from './fighters';
import { capital } from './tagTeamEngine';
import type { FighterId, TagTeamState } from './types';
import type { Side } from './viewHelpers';

/*
 * Sentences for one device. `me` is the seat of whoever holds it: their things are "your", everybody else has a name.
 * It is null for somebody who looks on, and while two people share one device.
 */

/** "Ann’s", "your" */
export const whose = (state: TagTeamState, side: Side, me: Side | null): string =>
  side === me ? 'your' : `${state.players[side].name}’s`;

/** The name without its "The", for "your Golem". */
export const shortName = (id: FighterId): string => FIGHTERS[id].name.replace(/^The /, '');

const areMany = (id: FighterId): boolean => id === 'the-fey-folk' || id === 'the-wild-bunch';

/** "your Golem", "Ann’s Joan" */
export const fighterOf = (state: TagTeamState, side: Side, id: FighterId, me: Side | null): string =>
  `${whose(state, side, me)} ${shortName(id)}`;

export function endTitle(state: TagTeamState, me: Side | null): string {
  const { winnerIndex: winner, players } = state;
  if (winner === null) return '';
  return winner === 'draw' ? 'A draw!' : winner === me ? 'You win!' : `${players[winner].name} wins!`;
}

/** Why the match is over. */
export function endReason(state: TagTeamState, me: Side | null): string {
  const { winnerIndex: winner, outcome } = state;
  if (!outcome || winner === null) return state.winReason ?? '';
  const { fallen, by, dragged } = outcome;
  const name = (f: { side: Side; fighterId: FighterId }) => fighterOf(state, f.side, f.fighterId, me);
  if (fallen.length === 0) return 'There are no three new cards left to choose from, and all four fighters still stand.';
  if (winner === 'draw') return `${capital(listNames(fallen.map(name)))} were knocked out in the same turn.`;
  if (dragged) return `${capital(whose(state, winner, me))} team was about to lose, but Mephisto’s card Drag You to Hell turns that around.`;
  const [first] = fallen;
  if (first.how === 'burned') return `${fallen.length > 1 ? 'Both teams lost a fighter, but fire decides: five' : 'Five'} Aflame! tokens have burned ${name(first)}.`;
  if (first.how === 'spirits') return `All of ${name(first)} are Spirits, and the card All Legends Must Pass ends the match.`;
  return by
    ? `${capital(name(by))} ${areMany(by.fighterId) ? 'have' : 'has'} knocked out ${name(first)}.`
    : `${capital(name(first))} ${areMany(first.fighterId) ? 'are' : 'is'} knocked out.`;
}
