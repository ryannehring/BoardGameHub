import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { LobbyState } from './lanSync';
import { AwayNote } from './tableCoach';
import { atTheDoor, roomSeats, TableRoom, type RoomLan } from './tableRoom';

const lobbyOf = (names: string[], settings = {}): LobbyState => ({
  hostClientId: 'c0', settings, members: names.map((name, i) => ({ clientId: `c${i}`, name, ready: false, joinedAt: i })),
} as unknown as LobbyState);

const lanOf = (over: Partial<RoomLan>): RoomLan => ({
  roomId: 'WXYZ', phase: 'lobby', lobby: lobbyOf(['Hank', 'Rose']), clientId: 'c1', error: null, here: ['c0', 'c1'], hostGone: false, looking: false,
  seatOwners: {}, controlledPlayerId: null, updateMember: vi.fn(), updateSettings: vi.fn(), kickMember: vi.fn(), joinRoom: vi.fn(), claimSeat: vi.fn(), leaveRoom: vi.fn(), ...over,
} as unknown as RoomLan);

const room = (lan: RoomLan, extra = {}) => renderToStaticMarkup(
  <TableRoom lan={lan} gameType="cascadia" guide={{ name: 'Cascadia', cards: [{ title: 'Take a pair', text: 'Pick one.' }] }} cover="/c.webp" initialCode="WXYZ" minPlayers={2} maxPlayers={4} computers onStart={() => {}} {...extra} />
);

describe('the way into an online board game', () => {
  it('seats people first, then the computer players the host added, each with a name of their own', () => {
    const seats = roomSeats(lobbyOf(['Rose', 'Rose'], { bots: 5 }), ['c0', 'c1'], 'c0', 4, ['River', 'Pine']);
    expect(seats.map((s) => [s.name, s.isAi, s.clientId])).toEqual([['Rose', false, 'c0'], ['Rose 2', false, 'c1'], ['River', true, null], ['Pine', true, null]]);
  });

  it('keeps no seat for somebody who never gave a name and has gone again', () => {
    expect(roomSeats(lobbyOf(['Hank', 'Player 2', 'Rose']), ['c0', 'c2'], 'c0', 4, ['River']).map((s) => s.name)).toEqual(['Hank', 'Rose']);
  });

  it('sends a guest to the waiting room, a stranger to “Who are you?”, and players to the table', () => {
    expect(atTheDoor(lanOf({ roomId: null, looking: true }), false)).toBe(true);
    expect(atTheDoor(lanOf({ roomId: null }), false)).toBe(false);
    expect(atTheDoor(lanOf({}), false)).toBe(true);
    expect(atTheDoor(lanOf({ phase: 'playing' }), true)).toBe(true);
    expect(atTheDoor(lanOf({ phase: 'playing' }), true, true)).toBe(false);
    expect(atTheDoor(lanOf({ phase: 'playing', controlledPlayerId: 'p1' }), true)).toBe(false);
  });

  it('teaches the game while people wait, and asks a stranger who they are', () => {
    expect(room(lanOf({}))).toContain('Take a pair');
    const claim = room(lanOf({ phase: 'playing', seatOwners: { p0: 'c0', p1: 'c9' } }), { seats: [{ id: 'p0', name: 'Hank' }, { id: 'p1', name: 'Rose' }], onWatch: () => {} });
    expect(claim).toMatch(/Hank<\/b><small>Playing now.*Rose<\/b><small>Free/);
    expect(claim).toContain('Just watch');
  });

  it('offers a late guest the seats of computer players, but only where the game can hand them over', () => {
    const seats = [{ id: 'p0', name: 'Hank' }, { id: 'p1', name: 'Bo', computer: true }];
    const running = lanOf({ phase: 'playing', seatOwners: { p0: 'c0' } });
    expect(room(running, { seats, onTakeOver: () => {} })).toMatch(/Take over from a computer player.*Bo<\/b><small>Computer player/);
    expect(room(running, { seats })).not.toContain('Bo');
  });
});

it('lets somebody who was away take over from the computer again', () => {
  const lan = { roomId: 'WXYZ', here: ['c0', 'c1'], seatOwners: { p0: 'c0', p1: 'c1' }, controlledPlayerId: 'p1', clientId: 'c1', lobby: null };
  const seats = [{ id: 'p0', name: 'Hank' }, { id: 'p1', name: 'Rose', standIn: true }];
  expect(renderToStaticMarkup(<AwayNote lan={lan} seats={seats} waitingFor="p1" onStandIn={() => {}} />)).toContain('I play again');
  expect(renderToStaticMarkup(<AwayNote lan={{ ...lan, controlledPlayerId: 'p0' }} seats={seats} waitingFor="p1" onStandIn={() => {}} />)).toBe('');
});
