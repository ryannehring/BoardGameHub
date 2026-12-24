import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Letter, sideOf } from './Secrets';
import { byId } from './scriptCore';
import { people, town } from './testTown';
import { whatTownKnows } from './TownTable';
import type { BotcGameState, CharacterId, PlayerState } from './types';

describe('what a player reads about themselves', () => {
  const told = (now: CharacterId, title: string, ids: string[], lies?: CharacterId[]) =>
    sideOf({ perceivedRoleId: now, nightInbox: [{ id: 'n_1', night: 1, title, body: '', highlightPlayerIds: ids, revealCharacterIds: lies }] } as unknown as PlayerState);

  it('names the others on their side, and says so when that was before their character changed', () => {
    expect(told('imp', 'Demon info', ['p2'], ['chef'])).toEqual({ label: 'Your Minion:', ids: ['p2'], lies: ['chef'], past: false });
    expect(told('imp', 'Demon info', ['p2', 'p3'])?.label).toBe('Your Minions:');
    expect(told('witch', 'Minion info', ['p1'])).toMatchObject({ label: 'The Demon:', past: false });
    expect(told('witch', 'Minion info', ['p1', 'p3'])?.label).toBe('The Demon and your fellow Minions:');
    expect(told('thief', 'Your alignment', ['p1'])?.label).toBe('The Demon:');
    // The Snake Charmer has swapped with them: Priya was their Minion, and is not the Demon.
    expect(told('snake_charmer', 'Demon info', ['p2'], ['mutant'])).toEqual({ label: 'When you were the Demon, your Minion was:', ids: ['p2'], lies: ['mutant'], past: true });
    // The Imp has passed it on.
    expect(told('imp', 'Minion info', ['p1'])?.label).toBe('When you were a Minion, the Demon was:');
    expect(told('imp', 'Minion info', ['p1', 'p3'])?.label).toBe('When you were a Minion, the Demon and your fellow Minions were:');
    expect(told('chef', 'Chef', ['p1'])).toBeNull();
  });

  /** The message of a night without news. */
  const quiet = (s: BotcGameState, id: string) =>
    renderToStaticMarkup(createElement(Letter, { state: s, me: byId(s, id)!, notes: [], open: true, label: '', onPutAway: () => {} }));
  const dead = (s: BotcGameState, id: string, more: Partial<PlayerState> = {}): BotcGameState => ({ ...s, players: s.players.map((p) => (p.id === id ? { ...p, alive: false, ...more } : p)) });

  it('tells nobody at night that they have just been killed, and a fallen Zombuul that it lives on', () => {
    let s = town(3, 7, 0, 'bad-moon-rising');
    while (s.phase !== 'night_info') s = people(s)!;
    const victim = dead(s, 'p2');
    expect(quiet(victim, 'p2')).toContain('Nobody told you anything tonight.');
    const known = (at: BotcGameState): BotcGameState => ({ ...at, v2: { ...at.v2!, shown: { ...at.v2!.shown, p2: false } } });
    expect(quiet(known(victim), 'p2')).toContain('You are dead');
    const fell = known(dead(s, 'p2', { v: { ...byId(s, 'p2')!.v!, secretAlive: true } }));
    expect(quiet(fell, 'p2')).toContain('but you live on');
    expect(quiet(fell, 'p2')).not.toContain('You are dead');
  });
});

describe('the list of the town', () => {
  it('keeps the secret until the end has been told', () => {
    const before = town(1, 5, 0);
    const over: BotcGameState = { ...before, phase: 'game_over', winner: 'good' };
    const event = (kind: string) => ({ id: 9, day: 1, kind }) as never;
    expect(whatTownKnows({ busy: true, event: event('victory'), before }, over)).toBe(before);
    expect(whatTownKnows({ busy: false, event: null, before: over }, over)).toBe(over);
    expect(whatTownKnows({ busy: true, event: event('dawn'), before }, over)).toBe(over);
  });
});
