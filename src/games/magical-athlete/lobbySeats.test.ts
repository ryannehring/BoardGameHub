import { describe, expect, it } from 'vitest';
import type { LobbyMember } from '../../hub/lanSync';
import { AI_BACKUP_BASE_MS, aiRunnerDelay, buildLobbySeats } from './lobbySeats';

const member = (clientId: string, colorId?: string): LobbyMember => ({
  clientId,
  name: clientId,
  spiritId: null,
  boardId: null,
  fighterIds: [],
  meta: colorId ? { colorId } : {},
  ready: false,
});

describe('buildLobbySeats', () => {
  it('gives every seat its own color, keeping the first pick of each', () => {
    const seats = buildLobbySeats([member('a'), member('b', 'coral'), member('c', 'coral')], 3);
    expect(seats).toHaveLength(6);
    expect(new Set(seats.map((s) => s.colorId)).size).toBe(6);
    expect(seats[1].colorId).toBe('coral');
    expect(seats.map((s) => s.isAi)).toEqual([false, false, false, true, true, true]);
  });

  it('never seats more than six', () => {
    expect(buildLobbySeats([member('a'), member('b')], 6)).toHaveLength(6);
  });
});

describe('aiRunnerDelay', () => {
  const seatOwners = { p_1: 'host', p_2: 'bea', p_3: 'cy' };

  it('lets the host run bots at once and the other players stand by in order', () => {
    const at = (clientId: string) =>
      aiRunnerDelay({ clientId, hostClientId: 'host', hostAsDisplay: false, seatOwners });
    expect(at('host')).toBe(0);
    expect(at('bea')).toBe(AI_BACKUP_BASE_MS);
    expect(at('cy')).toBeGreaterThan(AI_BACKUP_BASE_MS);
    expect(at('stranger')).toBeNull();
  });

  it('still has a runner after the host reopens the game on a new device', () => {
    const owners = { ...seatOwners, p_1: 'host-new' };
    const opts = { hostClientId: 'host', hostAsDisplay: false, seatOwners: owners };
    expect(aiRunnerDelay({ clientId: 'host-new', ...opts })).toBe(AI_BACKUP_BASE_MS);
    expect(aiRunnerDelay({ clientId: 'host', ...opts })).toBeNull();
  });

  it('leaves bots to the shared board when there is one', () => {
    const opts = { hostClientId: 'tv', hostAsDisplay: true, seatOwners };
    expect(aiRunnerDelay({ clientId: 'tv', ...opts })).toBe(0);
    expect(aiRunnerDelay({ clientId: 'bea', ...opts })).toBeNull();
  });

  it('lets the first player who is there go on as soon as the shared board has gone', () => {
    const opts = { hostClientId: 'tv', hostAsDisplay: true, seatOwners, hostGone: true, here: ['bea', 'cy', 'laptop'] };
    expect(aiRunnerDelay({ clientId: 'bea', ...opts })).toBe(0);
    expect(aiRunnerDelay({ clientId: 'cy', ...opts })).toBeGreaterThan(0);
    // Whoever only watches may not save moves.
    expect(aiRunnerDelay({ clientId: 'laptop', ...opts })).toBeNull();
    // Two phones never do it at the same moment, also if one of them is asleep.
    expect(aiRunnerDelay({ clientId: 'bea', ...opts, here: ['cy'] })).toBeGreaterThan(aiRunnerDelay({ clientId: 'cy', ...opts, here: ['cy'] })!);
    // No board either: the host's phone is off, and nobody waits seven seconds for each computer player.
    expect(aiRunnerDelay({ clientId: 'bea', ...opts, hostAsDisplay: false, hostClientId: 'host' })).toBe(0);
    expect(aiRunnerDelay({ clientId: 'cy', ...opts, hostAsDisplay: false, hostClientId: 'host', here: ['cy'] })).toBe(0);
  });
});
