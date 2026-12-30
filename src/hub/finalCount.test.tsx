import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { readingMs } from './autoCloseCutscenes';
import { FinalCount, winnerText, type CountRow } from './finalCount';
import type { LobbyState } from './lanSync';
import { NextGame, type RoomLan } from './tableRoom';

// On a device this takes seconds, because a page that is loaded again is not somebody who has left.
vi.mock('./useAwaySeats', async (original) => ({
  ...(await original<typeof import('./useAwaySeats')>()),
  useAwaySeats: (here: string[] | null, owners: Record<string, string>) => new Set(Object.keys(owners).filter((seat) => here && !here.includes(owners[seat]))),
}));

const players = [{ id: 'a', name: 'Hank' }, { id: 'b', name: 'Rose' }, { id: 'c', name: 'Max' }];
const rows: CountRow[] = [
  { label: 'Bears', points: { a: 11, b: 4, c: 5 } },
  { label: 'Pine cones', points: { a: 1, b: 9 } },
  { label: 'Foxes', points: { a: 0 } },
];

describe('the final count', () => {
  it('says who has won, by how much, and where you came in', () => {
    expect(winnerText(players, rows, ['b'], 'b')).toEqual({ title: 'You win!', text: '13 points, 1 more than Hank.' });
    expect(winnerText(players, rows, ['b'], 'a')).toEqual({ title: 'Rose wins!', text: '13 points, 1 more than you. You came 2nd with 12.' });
    expect(winnerText(players, rows, ['b'], null).title).toBe('Rose wins!');
  });

  it('gives the reason when a tie was broken, and shares a win', () => {
    const tie: CountRow[] = [{ label: 'Bears', points: { a: 7, b: 7, c: 1 } }];
    expect(winnerText(players, tie, ['a'], 'b', 'Hank has more pine cones')).toEqual({ title: 'Hank wins!', text: '7 points. Hank has more pine cones. You came 2nd with 7.' });
    expect(winnerText(players, tie, ['a', 'b'], 'b').title).toBe('You and Hank share the win!');
  });

  it('leaves the last move in sight, then starts at zero and keeps the winner to itself', () => {
    const show = () => renderToStaticMarkup(<FinalCount match={1} players={players} rows={rows} winners={['b']} meId="a" />);
    expect(show()).toBe('');
    vi.stubGlobal('window', { sessionStorage: { getItem: () => JSON.stringify({ key: '1 11,4,5,1,9,0,0,0,0', at: 1, since: Date.now() }) } });
    const html = show();
    vi.unstubAllGlobals();
    expect(html).toContain('The final count');
    expect(html).not.toMatch(/wins|\+11|Total/);
  });
});

describe('the next game in a room', () => {
  const lan = (over: Partial<RoomLan>, again: string[] = []) => ({
    roomId: 'WXYZ', phase: 'playing', lobby: { hostClientId: 'c0', members: [], again } as unknown as LobbyState, clientId: 'c1', here: ['c0', 'c1'],
    seatOwners: { a: 'c0', b: 'c1', c: 'c2' }, controlledPlayerId: 'b', playAgain: vi.fn(), reopenLobby: vi.fn(), ...over,
  } as unknown as RoomLan);
  const show = (l: RoomLan, tv = false) => renderToStaticMarkup(<NextGame lan={l} seats={players} onLocal={() => {}} tv={tv} />);

  it('waits for those who are still here, not for a phone that has gone', () => {
    expect(show(lan({}))).toContain('Play again');
    expect(show(lan({}, ['c1']))).toContain('Waiting for Hank<');
    expect(show(lan({}, ['c1']))).not.toContain('Go on without waiting');
    expect(show(lan({ clientId: 'c0', controlledPlayerId: 'a' }, ['c0']))).toContain('Go on without waiting');
  });

  it('tells the shared screen how many want to go on, and a guest without a seat to stay', () => {
    expect(show(lan({ clientId: 'tv', controlledPlayerId: null }, ['c1']), true)).toMatch(/1<!-- --> of <!-- -->2|1 of 2/);
    expect(show(lan({ clientId: 'late', controlledPlayerId: null }))).toContain('you can join the next game');
  });
});

it('gives a scene with a story more time than one with a few words, but never forever', () => {
  expect(readingMs('Two hits')).toBe(2000);
  expect(readingMs('word '.repeat(20))).toBe(3700);
  expect(readingMs('word '.repeat(200))).toBe(6500);
});
