import type { CSSProperties } from 'react';

/** About how wide a text is in a heavy font, in em. */
const emsOf = (text: string): number =>
  [...text].reduce((n, c) =>
    n + (/[ijlI.,:;!|’' ]/.test(c) ? 0.31 : /[frt1()]/.test(c) ? 0.43 : /[mw]/.test(c) ? 0.92 : /[MW@]/.test(c) ? 1 : c > '\u2e7f' ? 1.3 : /\p{Lu}/u.test(c) ? 0.77 : 0.63), 0);

/**
 * For names in narrow places: tells the CSS how wide the longest word (--w) and the whole name (--t) are,
 * so that it can use smaller letters instead of breaking a word in the middle or cutting it off.
 */
export function fit(name: string): CSSProperties {
  const w = Math.max(1, ...name.split(/[\s-]+/).map(emsOf));
  return { '--w': w.toFixed(2), '--t': Math.max(1, emsOf(name)).toFixed(2) } as CSSProperties;
}

/** For two letters in a small round badge: "WA" gets smaller type than "Jo", so that both stay inside. */
export const badgeFit = (text: string): CSSProperties => ({ fontSize: `${Math.min(1, 1.34 / emsOf(text)).toFixed(2)}em` });

/** "Player 3" is a name the room made up. */
export const isMadeUp = (name: string): boolean => !name.trim() || /^Player \d+$/.test(name.trim());

/** Two people called Anna play as "Anna" and "Anna 2", so that everybody knows who is meant. */
export function distinctNames(names: readonly string[]): string[] {
  const taken = new Set<string>();
  return names.map((name) => {
    let own = name;
    for (let n = 2; taken.has(own.toLowerCase()); n++) own = `${[...name].slice(0, 10).join('').trim()} ${n}`;
    taken.add(own.toLowerCase());
    return own;
  });
}

/** "Ann", "Ann and Max", "Ann, Max and Rose". */
export const listNames = (names: readonly string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** At the start of a sentence: “You and Walt share the lead”, never “Walt and You”. */
export const youFirst = (names: readonly string[]): string[] =>
  [...names].sort((a, b) => Number(b === 'You') - Number(a === 'You'));

/** For the start of a sentence: “Three are left.” */
export const numberWord = (n: number): string =>
  ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'][n] ?? String(n);

/** What to say while the game waits for phones that are locked or out of reach. Null if there are none. */
export const asleepText = (names: readonly string[]): string | null =>
  names.length === 0 ? null : `${names.length === 1 ? `${names[0]}’s phone is` : names.length === 2 ? 'Two phones are' : `${names.length} phones are`} asleep. Let the computer play for them?`;

/** The same for the shared screen, where nobody can tap anything. */
export const goneText = (names: readonly string[]): string | null =>
  names.length === 0 ? null : `${names.length === 1 ? `${names[0]}’s phone is` : `The phones of ${listNames(names)} are`} asleep or offline. On any other phone you can let the computer play for them.`;

/**
 * What the bar on top says without a connection. `unsent`: the last tap is still waiting on this device.
 * `waits`: nothing can be tapped before it is back.
 */
export const offlineNow = (unsent: boolean, waits = false): { title: string; text: string } =>
  unsent
    ? { title: 'Not sent yet', text: 'No connection. Your tap is saved, and is sent as soon as it is back.' }
    : { title: 'No connection', text: `Your place is safe. ${waits ? 'You can go on' : 'You can go on: what you tap is sent'} as soon as it is back.` };

/** A name with the right verb: "Bo is", "You are". `low` is for the middle of a sentence. */
export interface Person { name: string; low: string; me: boolean; is: string; was: string; has: string; does: string; s: string; whose: string }

export function personOf(name: string, me: boolean): Person {
  return me
    ? { name: 'You', low: 'you', me, is: 'are', was: 'were', has: 'have', does: 'do', s: '', whose: 'your' }
    : { name, low: name, me, is: 'is', was: 'was', has: 'has', does: 'does', s: 's', whose: `${name}’s` };
}

/**
 * Whether somebody in the waiting room is the one from a tab that has gone, or somebody else in the same browser.
 * Two people have two names.
 */
export const isSamePerson = (now: string, before: string): boolean =>
  isMadeUp(now) || isMadeUp(before) || now.trim().toLowerCase() === before.trim().toLowerCase();
