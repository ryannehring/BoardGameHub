import { describe, expect, it } from 'vitest';
import type { LobbyMember, LobbyState } from '../../hub/lanSync';
import { assignLanSeats, readLobbyPlan, type LanSeatPlan } from './FateLobby';

const member = (clientId: string, name: string): LobbyMember => ({
  clientId,
  name,
  spiritId: null,
  boardId: null,
  fighterIds: [],
  ready: false,
});

const plan: LanSeatPlan[] = [
  { name: 'Ring-bearer', isAi: false, characterIds: ['frodo-sam', 'aragorn'] },
  { name: 'Companion 2', isAi: true, characterIds: ['gandalf', 'legolas'] },
  { name: 'Companion 3', isAi: false, characterIds: ['eowyn', 'boromir'] },
];

const lobby = (settings: Record<string, unknown>): LobbyState => ({
  hostClientId: 'a',
  useBlightedIslandCard: true,
  members: [member('a', 'Ann')],
  settings,
});

describe('online seats', () => {
  it('gives people the seats in the order they joined, and AI companions the rest', () => {
    const { seats, owners, watchers } = assignLanSeats(plan, [member('a', 'Ann'), member('b', 'Ben')]);
    expect(seats.map((s) => [s.name, s.isAi])).toEqual([
      ['Ann', false],
      ['Ben', false],
      // A seat marked Human that nobody took would stall the room, so AI plays it.
      ['Companion 3', true],
    ]);
    expect(owners).toEqual({ '0': 'a', '1': 'b' });
    expect(watchers).toEqual([]);
  });

  it('keeps each seat’s heroes, whoever takes it', () => {
    const { seats } = assignLanSeats(plan, [member('a', 'Ann'), member('b', 'Ben')]);
    expect(seats.map((s) => s.characterIds)).toEqual(plan.map((s) => s.characterIds));
  });

  it('lets people past the last seat watch', () => {
    const { seats, owners, watchers } = assignLanSeats(plan.slice(0, 2), [member('a', 'Ann'), member('b', 'Ben'), member('c', 'Cara')]);
    expect(seats).toHaveLength(2);
    expect(owners).toEqual({ '0': 'a', '1': 'b' });
    expect(watchers.map((w) => w.name)).toEqual(['Cara']);
  });

  it('falls back to the seat name when someone has no name', () => {
    const { seats } = assignLanSeats(plan, [member('a', '  ')]);
    expect(seats[0].name).toBe('Ring-bearer');
  });

  it('reads only a well-formed seat plan from the lobby', () => {
    expect(readLobbyPlan(null)).toBeNull();
    expect(readLobbyPlan(lobby({}))).toBeNull();
    expect(readLobbyPlan(lobby({ seats: plan }))).toEqual(plan);
    expect(readLobbyPlan(lobby({ seats: [{ name: 'Ghost', isAi: false, characterIds: ['sauron'] }] }))).toBeNull();
  });
});
