import { describe, expect, it } from 'vitest';
import { chairsFor, newMatch, placeOf, type Wish } from './seating';

const person = (name: string, more: Partial<Wish> = {}): Wish => ({ name, human: true, ...more });
const computer: Wish = { name: '', human: false };

describe('seating', () => {
  it('gives everybody the leader they chose, and the others a free one', () => {
    const chairs = chairsFor('std', false, [person('Ben'), person('Rose', { leader: 'gurney' }), person('Ida', { leader: 'gurney' }), computer]);
    expect(chairs[1]!.leader).toBe('gurney');
    expect(new Set(chairs.map((c) => c.leader)).size).toBe(4);
    expect(chairs.map((c) => c.seat)).toEqual([0, 1, 2, 3]);
  });

  it('has Shaddam only in a match with contracts', () => {
    const wish = [person('Ben', { leader: 'shaddam' }), computer];
    expect(chairsFor('std', false, wish)[0]!.leader).not.toBe('shaddam');
    expect(chairsFor('std', true, wish)[0]!.leader).toBe('shaddam');
  });

  it('calls the computer players by their leaders, and nobody has the name of somebody else', () => {
    const chairs = chairsFor('std', false, [computer, person('Gurney', { leader: 'amber' }), person('Gurney')]);
    expect(chairs[1]!.name).toBe('Gurney');
    expect(new Set(chairs.map((c) => c.name)).size).toBe(3);
  });

  it('fills two teams: the host leads one of them, and places can be chosen', () => {
    const chairs = chairsFor('six', true, [person('Ben'), person('Rose', { place: 3 }), person('Ida', { place: 0 }), person('Max', { leader: 'jessica' })]);
    expect(chairs).toHaveLength(6);
    expect(new Set(chairs.map((c) => c.seat)).size).toBe(6);
    expect(new Set(chairs.map((c) => c.leader)).size).toBe(6);
    expect(chairs[1]).toMatchObject({ seat: 3, leader: 'shaddam' });
    expect(chairs[2]).toMatchObject({ seat: 0, leader: 'muaddib' });
    expect(chairs[3]!.leader).toBe('jessica');
    expect(chairs.filter((c) => c.human)).toHaveLength(4);
  });

  it('starts a match with these people at these seats', () => {
    const six = newMatch('six', true, 5, chairsFor('six', true, [person('Ben', { leader: 'feyd', place: placeOf('feyd') })]));
    expect(six.players[5]).toMatchObject({ name: 'Ben', human: true, leader: 'feyd' });
    expect(six.players.filter((p) => p.human)).toHaveLength(1);
    const std = newMatch('std', false, 5, chairsFor('std', false, [person('Ben'), computer, computer]));
    expect(std.players.map((p) => p.human)).toEqual([true, false, false]);
    expect(std.players[0]!.name).toBe('Ben');
  });
});
