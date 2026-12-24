import type { LobbyMember } from '../../hub/lanSync';
import { DEFAULT_AI_NAMES, MAX_PLAYERS, PLAYER_COLORS } from './data';

export { AI_BACKUP_BASE_MS, aiRunnerDelay } from '../../hub/aiRunnerDelay';

export interface LobbySeat {
  id: string;
  name: string;
  isAi: boolean;
  colorId: string;
  /** null for AI bots. */
  clientId: string | null;
}

/**
 * Seats for a room, humans first and bots after, never more than MAX_PLAYERS. Everyone gets their
 * own color: the first player to pick one keeps it, and the rest take whatever is free.
 */
export function buildLobbySeats(members: readonly LobbyMember[], bots: number): LobbySeat[] {
  const humans = members.slice(0, MAX_PLAYERS);
  const botCount = Math.max(0, Math.min(MAX_PLAYERS - humans.length, bots));
  const taken = new Set<string>();
  const picked = humans.map((m) => {
    const id = m.meta?.colorId;
    if (typeof id !== 'string' || taken.has(id) || !PLAYER_COLORS.some((c) => c.id === id)) return null;
    taken.add(id);
    return id;
  });
  const nextFree = () => {
    const free = PLAYER_COLORS.find((c) => !taken.has(c.id)) ?? PLAYER_COLORS[0];
    taken.add(free.id);
    return free.id;
  };
  const seats: LobbySeat[] = humans.map((m, idx) => ({
    id: `p_${idx + 1}`,
    name: m.name || `Player ${idx + 1}`,
    isAi: false,
    colorId: picked[idx] ?? nextFree(),
    clientId: m.clientId,
  }));
  for (let b = 0; b < botCount; b++) {
    seats.push({
      id: `p_${seats.length + 1}`,
      name: `${DEFAULT_AI_NAMES[b % DEFAULT_AI_NAMES.length]} (AI)`,
      isAi: true,
      colorId: nextFree(),
      clientId: null,
    });
  }
  return seats;
}
