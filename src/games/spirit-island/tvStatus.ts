import { listNames } from '../../hub/words';
import type { GameState, PlayerState } from './engine/types';
import { choiceLine, count, doing, guideLine, openFearCard, ownerOf, plainLands, powersLeft, usablePowers } from './tableTalk';

export interface TvPrompt {
  title: string;
  text: string;
  /** The Spirit everyone is waiting for, when it is one in particular. */
  player: PlayerState | null;
}

export type SeatTone = 'busy' | 'ready' | 'idle';

/** One short line under each Spirit on the TV. */
export function seatStatus(state: GameState, player: PlayerState): { text: string; tone: SeatTone } {
  const p = state.pending;
  if (state.winner) return { text: '', tone: 'idle' };
  if (p && 'playerId' in p) {
    return p.playerId === player.id ? { text: 'Choosing on their phone', tone: 'busy' } : { text: 'Waiting', tone: 'idle' };
  }
  if (p) return { text: 'Group choice', tone: 'busy' };
  if (state.phase === 'spirit_phase') {
    if (!player.growthDone) return { text: 'Growing', tone: 'busy' };
    return player.readyForNextPhase ? { text: 'Ready', tone: 'ready' } : { text: 'Playing cards', tone: 'busy' };
  }
  if (state.phase === 'fast_powers' || state.phase === 'slow_powers') {
    const left = usablePowers(state, player);
    return left ? { text: `${count(left, 'power')} to use`, tone: 'busy' } : { text: `No ${state.phase === 'fast_powers' ? 'fast' : 'slow'} power left`, tone: 'ready' };
  }
  return { text: 'Watching the Invaders', tone: 'idle' };
}

/** What the table is waiting for. The TV shows it; the phones act on it. */
export function tvPrompt(state: GameState): TvPrompt {
  const p = state.pending;
  const player = ownerOf(state);
  if (state.winner) return { ...guideLine(state, { seat: null, shared: false }), player: null };
  if (p) {
    const { title: about, text } = choiceLine(state, p);
    if (!player) return { title: about, text: `${text} Decide together, then tap a land on any phone.`, player };
    if (openFearCard(state)) return { title: about, text: `${text} ${player.name} chooses.`.trim(), player };
    const title = `${player.name} ${doing(p)}`;
    switch (p.type) {
      case 'place_presence': return { title, text: 'It can go in any glowing land.', player };
      case 'target_power': return { title, text: p.targetDef.targetType === 'land' ? 'Choosing one of the glowing lands.' : 'Choosing a spirit.', player };
      case 'push_tokens': case 'gather_tokens': return { title, text: `${plainLands(p.title)}. ${p.movedCount} of ${p.maxCount} moved.`, player };
      case 'assign_damage': return { title, text: `${p.remainingDamage} damage left.`, player };
      case 'destroy_presence': return { title, text: plainLands(p.reason), player };
      case 'choose_effect_land': return { title, text: `${plainLands(p.title)}: one of the glowing lands.`, player };
      case 'gain_power_deck': case 'gain_power_draft': case 'forget_power': case 'reclaim_one': case 'choose_elements':
        return { title, text: 'The choice is on their phone.', player };
      default: return { title, text: about, player };
    }
  }
  if (state.phase === 'spirit_phase') {
    const waiting = state.players.filter(seat => !seat.readyForNextPhase);
    return { title: 'Grow and play cards', text: waiting.length ? `Everybody at once, on their own phone. Waiting for ${listNames(waiting.map(seat => seat.name))}.` : 'Everyone is ready.', player: null };
  }
  if (state.phase === 'fast_powers' || state.phase === 'slow_powers') {
    const left = powersLeft(state);
    const fast = state.phase === 'fast_powers';
    return {
      title: fast ? 'Use fast powers' : 'Use slow powers',
      text: left.length ? `${listNames(left.map(({ player: seat, count: n }) => `${seat.name} has ${count(n, 'power')}`))} ready.` : `Nobody has a ${fast ? 'fast' : 'slow'} power left. Anyone can tap on.`,
      player: null,
    };
  }
  const line = guideLine(state, { seat: null, shared: false });
  return { ...line, text: `${line.text} Anyone can tap on.`.trim(), player: null };
}
