import { describe, expect, it } from 'vitest';
import type { LobbyMember, LobbyState } from './lanSync';
import { statusOf, withoutGhosts } from './partyLobby';
import { hasNewcomer, rematchText } from './PlayAgain';
import { distinctNames } from './words';

const member = (clientId: string, name: string): LobbyMember => ({ clientId, name, spiritId: null, boardId: null, fighterIds: [], ready: false });
const lobby = { hostClientId: 'tv', hostAsDisplay: true, members: [member('a', 'Ann'), member('b', 'Player 2'), member('c', ''), member('d', 'Player 4')] } as unknown as LobbyState;
const left = (here: string[] | null, me: string) => withoutGhosts(lobby, here, me).members.map((m) => m.clientId);

describe('Two people with the same name', () => {
  it('are told apart, and nobody else gets a new name', () => {
    expect(distinctNames(['Anna', 'Ben', 'anna', 'Anna', 'Ben 2'])).toEqual(['Anna', 'Ben', 'anna 2', 'Anna 3', 'Ben 2']);
    expect(distinctNames(['Anna', 'Anna 2', 'Anna'])).toEqual(['Anna', 'Anna 2', 'Anna 3']);
    // No longer than any other name, and the same again in the next match.
    const long = distinctNames(['Maximilian J', 'Maximilian J', '👩‍🚀🚀🚀🚀🚀🚀🚀', '👩‍🚀🚀🚀🚀🚀🚀🚀']);
    expect(long.slice(0, 2)).toEqual(['Maximilian J', 'Maximilian 2']);
    expect(distinctNames(long)).toEqual(long);
  });
});

describe('Somebody who comes during a match', () => {
  it('is pointed out when it is over, and only then', () => {
    const room = { lobby: { hostClientId: 'tv' }, seatOwners: { p1: 'a', p2: 'b' } };
    expect(hasNewcomer({ ...room, here: ['tv', 'a'] })).toBe(false);
    expect(hasNewcomer({ ...room, here: null })).toBe(false);
    expect(hasNewcomer({ ...room, here: ['tv', 'a', 'b', 'finn'] })).toBe(true);
    const vote = { yes: 1, of: 2, waitingFor: ['Ben'] };
    expect(rematchText({ ...vote, newcomer: false }, ['Cy'])).toBe('One more? Tap “Play again” on your phone. 1 of 2 so far. The computer plays for Cy.');
    expect(rematchText({ ...vote, newcomer: true })).toContain('“Change who plays” lets them in.');
  });
});

describe('People who opened the link and went away again', () => {
  it('are not in the way, unless they have said who they are', () => {
    // Ann has a name and only locked her phone. "Player 4" is still thinking about one.
    expect(left(['tv', 'd'], 'tv')).toEqual(['a', 'd']);
    expect(left(['tv', 'b', 'c', 'd'], 'tv')).toEqual(['a', 'b', 'c', 'd']);
  });

  it('are not there twice after opening the link again', () => {
    const twice = { ...lobby, members: [member('a', 'Ann'), member('b', 'Ben'), { ...member('a-2', 'Ann'), meta: { was: 'a' } }] };
    const names = (here: string[]) => withoutGhosts(twice, here, 'tv').members.map((m) => m.clientId);
    // The old tab still counts as connected for a moment.
    expect(names(['tv', 'a', 'b', 'a-2'])).toEqual(['a', 'b', 'a-2']);
    expect(names(['tv', 'b', 'a-2'])).toEqual(['b', 'a-2']);
    // Two people in two tabs of one browser have two names.
    twice.members[2].name = 'Cy';
    expect(names(['tv', 'b', 'a-2'])).toEqual(['a', 'b', 'a-2']);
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
