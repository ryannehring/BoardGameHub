import type { LobbyMember } from '../../hub/lanSync';
import { DEFAULT_AI_NAMES, MAX_PLAYERS, PLAYER_COLORS } from './data';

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

/** First wait before another player's device moves the bots, when the host has gone quiet. */
export const AI_BACKUP_BASE_MS = 7000;
const AI_BACKUP_STEP_MS = 2500;

/**
 * Extra delay before this device runs a bot's move, or null if it never should.
 * In a room without a shared board the host is just someone's phone, which can lock or close, so
 * the other seated players stand by in seat order. A shared board still runs its own bots alone.
 */
export function aiRunnerDelay(options: {
  clientId: string;
  hostClientId: string;
  hostAsDisplay: boolean;
  seatOwners: Record<string, string>;
}): number | null {
  const { clientId, hostClientId, hostAsDisplay, seatOwners } = options;
  const owners = Object.values(seatOwners);
  // Only seated players and display hosts may save moves.
  if (clientId === hostClientId && (hostAsDisplay || owners.includes(clientId))) return 0;
  if (hostAsDisplay) return null;
  const rank = owners.filter((id) => id !== hostClientId).indexOf(clientId);
  return rank < 0 ? null : AI_BACKUP_BASE_MS + rank * AI_BACKUP_STEP_MS;
}
