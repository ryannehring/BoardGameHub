import type { LobbyMember } from '../../hub/lanSync';
import {
  leaderName,
  legalTargets,
  orderLimit,
  UNIT_STATS,
  type HothPlayer,
  type HothState,
  type Side,
} from './hothEngine';

/** The player the table is waiting for. A ridge discard belongs to the side that lost it. */
export function waitingFor(state: HothState): HothPlayer {
  const side = state.phase === 'ridge-discard' ? state.ridgeDiscardSide : null;
  return state.players.find((p) => p.side === side) ?? state.players[state.active];
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function tvPhase(state: HothState): string {
  switch (state.phase) {
    case 'over':
      return 'Battle over';
    case 'order':
    case 'choose-section':
      return 'Give orders';
    case 'move':
    case 'relocate':
      return 'Move';
    case 'deploy':
      return 'Deploy';
    case 'battle':
    case 'strike':
      return 'Attack';
    case 'pick-discard':
    case 'pick-recon':
      return 'Draw';
    case 'ridge-discard':
      return 'Discard';
    default:
      return 'Play a card';
  }
}

/** What the table is waiting for. The TV shows it, so it never names a card that is still hidden. */
export function tvPrompt(state: HothState): { title: string; text: string } {
  const who = waitingFor(state).name;
  const moving = () =>
    state.units.filter((u) => u.figures > 0 && state.orderedIds.includes(u.id) && !state.moved[u.id]).length;
  if (state.phase === 'over') {
    return {
      title: state.winner === null ? 'The battle is over' : `${state.players[state.winner].name} wins`,
      text: state.winReason ?? '',
    };
  }
  if (state.aim) return { title: `${who} is using a support card`, text: 'Choosing one of their own units.' };
  if (state.breakthrough) {
    return { title: `${who} cleared a hex`, text: 'The shock troopers may move into it.' };
  }
  switch (state.phase) {
    case 'choose-section':
      return { title: `${who} is choosing a section`, text: 'Left, center or right.' };
    case 'order': {
      const limit = orderLimit(state);
      return {
        title: `${who} is giving orders`,
        text: `${state.orderedIds.length} of up to ${count(limit, 'unit')} chosen.`,
      };
    }
    case 'move':
      return { title: `${who} is moving`, text: `${count(moving(), 'ordered unit')} can still move.` };
    case 'relocate':
      return { title: `${who} may move again`, text: 'Units that attacked may move 1 hex.' };
    case 'battle': {
      const armed = state.orderedIds.filter((id) => legalTargets(state, id).length > 0).length;
      return {
        title: `${who} is attacking`,
        text: armed > 0 ? `${count(armed, 'unit')} can still fire.` : 'No unit has a target left.',
      };
    }
    case 'strike':
      return {
        title: `${who} is choosing a strike`,
        text: `${count(state.strike?.targetsLeft ?? 1, 'enemy unit')} left to hit.`,
      };
    case 'fleet':
      return { title: `${who} is swapping cards`, text: 'Up to 3 cards, and 1 extra to draw.' };
    case 'pick-discard':
      return { title: `${who} is taking back a card`, text: 'Any 1 card from their discard pile.' };
    case 'pick-recon':
      return { title: `${who} drew 2 cards`, text: 'They keep 1 and discard the other.' };
    case 'deploy':
      return {
        title: `${who} is bringing in units`,
        text: state.deploy
          ? `${UNIT_STATS[state.deploy.unitKind].name}: ${state.deploy.remaining} left to place.`
          : '',
      };
    case 'ridge-discard':
      return { title: `${who} lost the ridge`, text: 'They must discard 1 card.' };
    default:
      return { title: `${who}: play a card`, text: 'Pick a command card on your phone.' };
  }
}

export function seatStatus(state: HothState, player: HothPlayer): string {
  if (state.phase === 'over') return state.winner !== null && state.players[state.winner].id === player.id ? 'Winner' : '';
  return waitingFor(state).id === player.id ? tvPhase(state) : 'Waiting';
}

/** The log names the card a Recon draw put into a hidden hand. Everyone else may only read the discard. */
export function publicLogText(text: string): string {
  return text.replace(/\bkeeps (.+?)(,? and discards [^,]+)?\.$/, (_, _card, rest = '') => `keeps 1 card${rest}.`);
}

/** Players who picked a side get it. The rest fill the seats in the order they joined. */
export function seatsBySide(members: LobbyMember[]): Partial<Record<Side, LobbyMember>> {
  const seats: Partial<Record<Side, LobbyMember>> = {};
  for (const m of members) {
    const side = m.meta?.side;
    if (side === 'rebel' || side === 'empire') seats[side] ??= m;
  }
  for (const m of members) {
    if (seats.rebel === m || seats.empire === m) continue;
    if (!seats.rebel) seats.rebel = m;
    else seats.empire ??= m;
  }
  return seats;
}

export const sideName = (side: Side) => (side === 'rebel' ? 'Rebellion' : 'Empire');

export const seatDetail = (player: HothPlayer) => `${sideName(player.side)}, ${leaderName(player.leader)}`;

