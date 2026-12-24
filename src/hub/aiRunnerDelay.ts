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
