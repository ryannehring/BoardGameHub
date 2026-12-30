import { describe, expect, it } from 'vitest';
import { AI_BACKUP_BASE_MS, aiRunnerDelay } from '../../hub/aiRunnerDelay';
import type { LobbyMember, LobbyState } from '../../hub/lanSync';
import { roomSeats } from '../../hub/tableRoom';
import { DEFAULT_AI_NAMES } from './data';
import { lookIn, seatsWithColors } from './seats';

const member = (clientId: string, colorId?: string): LobbyMember => ({
  clientId,
  name: clientId,
  spiritId: null,
  boardId: null,
  fighterIds: [],
  meta: colorId ? { colorId } : {},
  ready: false,
});
const seatsOf = (members: LobbyMember[], bots: number) =>
  seatsWithColors(roomSeats({ members, settings: { bots } } as unknown as LobbyState, null, members[0].clientId, 6, DEFAULT_AI_NAMES));

describe('seatsWithColors', () => {
  it('gives everybody the color they have picked, and the computer players the rest', () => {
    const seats = seatsOf([member('ann'), member('bo', 'coral'), member('cy', 'pink')], 3);
    expect(seats.map((s) => s.id)).toEqual(['p_1', 'p_2', 'p_3', 'p_4', 'p_5', 'p_6']);
    expect(new Set(seats.map((s) => s.colorId)).size).toBe(6);
    expect(seats[1]).toMatchObject({ name: 'bo', colorId: 'coral', clientId: 'bo', isAi: false });
    expect(seats[2].colorId).toBe('pink');
    expect(seats.map((s) => s.isAi)).toEqual([false, false, false, true, true, true]);
  });

  it('never seats more than six', () => {
    expect(seatsOf([member('ann'), member('bo')], 6)).toHaveLength(6);
  });

  it('shows everybody in the waiting room as they will be on the table', () => {
    const members = [member('ann'), member('bo', 'coral')];
    const colors = seatsOf(members, 0).map((s) => s.colorId);
    expect(new Set(members.map((m) => lookIn(members)(m).color)).size).toBe(2);
    expect(colors[1]).toBe('coral');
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
