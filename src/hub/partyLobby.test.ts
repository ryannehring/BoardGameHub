import { describe, expect, it } from 'vitest';
import type { LobbyMember, LobbyState } from './lanSync';
import { statusOf, withoutGhosts } from './partyLobby';

const member = (clientId: string, name: string): LobbyMember => ({ clientId, name, spiritId: null, boardId: null, fighterIds: [], ready: false });
const lobby = { hostClientId: 'tv', hostAsDisplay: true, members: [member('a', 'Ann'), member('b', 'Player 2'), member('c', ''), member('d', 'Player 4')] } as unknown as LobbyState;
const left = (here: string[] | null, me: string) => withoutGhosts(lobby, here, me).members.map((m) => m.clientId);

describe('People who opened the link and went away again', () => {
  it('are not in the way, unless they have said who they are', () => {
    // Ann has a name and only locked her phone. "Player 4" is still thinking about one.
    expect(left(['tv', 'd'], 'tv')).toEqual(['a', 'd']);
    expect(left(['tv', 'b', 'c', 'd'], 'tv')).toEqual(['a', 'b', 'c', 'd']);
  });

  it('does not claim that somebody is getting ready while their phone is asleep', () => {
    const [ann] = lobby.members;
    expect(statusOf(ann, ['tv', 'a'])).toBe('Getting ready');
    expect(statusOf({ ...ann, ready: true }, ['tv', 'a'])).toBe('Ready');
    expect(statusOf({ ...ann, ready: true }, ['tv'])).toBe('Ready, phone asleep');
    expect(statusOf(ann, ['tv'])).toBe('Phone asleep');
    expect(statusOf(ann, null)).toBe('Getting ready');
  });

  it('never drops the phone in your own hand, or anybody while nothing is known', () => {
    expect(left(['tv'], 'b')).toEqual(['a', 'b']);
    expect(left(null, 'tv')).toEqual(['a', 'b', 'c', 'd']);
  });
});
