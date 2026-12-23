import { getPowerAvailability } from './engine/gameEngine';
import { spiritInnates } from './engine/spirits';
import type { GameState, PlayerState } from './engine/types';
import { shortLandName } from './tableRules';

export interface TvPrompt {
  title: string;
  text: string;
  /** The Spirit everyone is waiting for, when it is one in particular. */
  player: PlayerState | null;
}

export type SeatTone = 'busy' | 'ready' | 'idle';

function usablePowers(state: GameState, player: PlayerState): number {
  return player.played.filter(id => getPowerAvailability(state, player, 'card', id).canUse).length +
    spiritInnates(player.spiritId).filter(innate => getPowerAvailability(state, player, 'innate', innate.id).canUse).length;
}

/** One short line under each Spirit on the TV. */
export function seatStatus(state: GameState, player: PlayerState): { text: string; tone: SeatTone } {
  const p = state.pending;
  if (state.winner) return { text: '', tone: 'idle' };
  if (p && 'playerId' in p) {
    return p.playerId === player.id ? { text: 'Choosing on their phone', tone: 'busy' } : { text: 'Waiting', tone: 'idle' };
  }
  if (p) return { text: 'Group choice', tone: 'busy' };
  if (state.phase === 'spirit_phase') {
    if (!player.growthDone) return { text: 'Choosing Growth', tone: 'busy' };
    return player.readyForNextPhase ? { text: 'Ready', tone: 'ready' } : { text: 'Playing cards', tone: 'busy' };
  }
  if (state.phase === 'fast_powers' || state.phase === 'slow_powers') {
    const count = usablePowers(state, player);
    return count ? { text: `${count} ${count === 1 ? 'power' : 'powers'} to use`, tone: 'busy' } : { text: 'No powers left', tone: 'ready' };
  }
  return { text: 'Watching the Invaders', tone: 'idle' };
}

/** What the table is waiting for. The TV shows it; the phones act on it. */
export function tvPrompt(state: GameState): TvPrompt {
  const p = state.pending;
  const player = p && 'playerId' in p ? state.players.find(seat => seat.id === p.playerId) ?? null : null;
  const who = player?.name ?? 'Anyone';
  if (state.winner) return { title: state.winner === 'spirits' ? 'The Spirits win' : 'The island has fallen', text: state.winLossReason ?? '', player: null };
  if (p) {
    switch (p.type) {
      case 'place_presence': return { title: `${who} is adding Presence`, text: 'It can go in any glowing land.', player };
      case 'target_power': return {
        title: `${who} is using ${p.powerName}`,
        text: p.targetDef.targetType === 'land' ? 'Choosing one of the glowing lands.' : 'Choosing a Spirit.', player,
      };
      case 'push_tokens': return { title: `${who}: ${p.title}`, text: `Moving pieces out of ${shortLandName(p.sourceLandId)}. ${p.movedCount} of ${p.maxCount} moved.`, player };
      case 'gather_tokens': return { title: `${who}: ${p.title}`, text: `Moving pieces into ${shortLandName(p.targetLandId)}. ${p.movedCount} of ${p.maxCount} moved.`, player };
      case 'assign_damage': return { title: `${who}: ${p.title}`, text: `${p.remainingDamage} Damage left to assign in ${shortLandName(p.landId)}.`, player };
      case 'destroy_presence': return { title: `${who} loses 1 Presence`, text: p.reason, player };
      case 'blight_cascade': return { title: `Blight cascades from ${shortLandName(p.sourceLandId)}`, text: 'Decide together, then anyone picks a glowing land on their phone.', player };
      case 'prussia_land_rush': return { title: `Land Rush on Board ${p.boardId}`, text: 'Decide together, then anyone picks a glowing land on their phone.', player };
      case 'choose_fear_land': return { title: `Fear: ${p.title}`, text: 'Decide together, then anyone picks a glowing land on their phone.', player };
      case 'choose_effect_land': return { title: `${who}: ${p.title}`, text: 'Choosing one of the glowing lands.', player };
      default: return { title: `${who} is choosing`, text: 'title' in p ? p.title : 'The choice is on their phone.', player };
    }
  }
  if (state.phase === 'spirit_phase') {
    const waiting = state.players.filter(seat => !seat.readyForNextPhase);
    return { title: 'Grow and play cards', text: waiting.length ? `Waiting for ${waiting.map(seat => seat.name).join(', ')}.` : 'Everyone is ready.', player: null };
  }
  if (state.phase === 'fast_powers' || state.phase === 'slow_powers') {
    const left = state.players.filter(seat => usablePowers(state, seat) > 0);
    return {
      title: state.phase === 'fast_powers' ? 'Use Fast Powers' : 'Use Slow Powers',
      text: left.length ? `Powers ready: ${left.map(seat => seat.name).join(', ')}.` : 'No powers left. Anyone can finish the phase.', player: null,
    };
  }
  if (state.phase === 'invader_phase') return { title: 'The Invaders act', text: 'Anyone can continue from their phone.', player: null };
  return { title: 'Spirit Island', text: '', player: null };
}
