/** First wait before another player's device moves the bots, when the host has gone quiet. */
export const AI_BACKUP_BASE_MS = 7000;
const AI_BACKUP_STEP_MS = 2500;

/**
 * Extra delay before this device runs a bot's move, or null if it never should.
 * In a room without a shared board the host is just someone's phone, which can lock or close, so
 * the other seated players stand by in seat order. A shared board runs its own bots alone, until it has gone.
 */
export function aiRunnerDelay(options: {
  clientId: string;
  hostClientId: string;
  hostAsDisplay: boolean;
  seatOwners: Record<string, string>;
  /** The host has not been connected for a while, so nobody gives it a head start any more. */
  hostGone?: boolean;
  /** The devices somebody can see the game on. Once the host has gone, they come first. */
  here?: readonly string[] | null;
}): number | null {
  const { clientId, hostClientId, hostAsDisplay, seatOwners, hostGone = false, here } = options;
  const owners = Object.values(seatOwners);
  // Only seated players and display hosts may save moves.
  if (clientId === hostClientId && (hostAsDisplay || owners.includes(clientId))) return 0;
  if (hostAsDisplay && !hostGone) return null;
  const others = owners.filter((id) => id !== hostClientId);
  const awake = others.filter((id) => !hostGone || !here || here.includes(id));
  const rank = [...awake, ...others.filter((id) => !awake.includes(id))].indexOf(clientId);
  return rank < 0 ? null : (hostGone ? 0 : AI_BACKUP_BASE_MS) + rank * AI_BACKUP_STEP_MS;
}
