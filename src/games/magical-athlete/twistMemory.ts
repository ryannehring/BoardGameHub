import { fetchActiveRooms, fetchRoomState } from '../../hub/lanSync';
import { generateCryptoSeed } from '../../hub/random';
import { EDITION_META, TWIST_CARDS } from './data';
import { createMagicalAthleteGame } from './engine';
import type { EditionMode, MagicalAthleteState, TwistId } from './types';

/*
 * A match draws only a card or two, and even a fair shuffle puts the last one back on top every 13th
 * time. To players that looks like a deck nobody shuffled. So a random seed is only used if its Twist
 * deck does not start with a card from the latest games.
 */

const STORAGE_KEY = 'bgh.magical-athlete.twists';
/** Less than half of the deck, so nobody can work out which card is next. */
const REMEMBERED = 6;
/** The Fans Demand Chaos! turns up two more cards after itself. */
const FIRST_CARDS = 3;

/** When each Twist card last came up, as far as this browser knows. */
function lastDrawn(): Partial<Record<TwistId, number>> {
  try {
    return { ...JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null') };
  } catch {
    return {};
  }
}

/** The Twist cards that are no longer in a match's deck. */
export const drawnTwists = (twistDeck: readonly TwistId[]): TwistId[] =>
  TWIST_CARDS.map((t) => t.id).filter((id) => !twistDeck.includes(id));

/** Twist cards from the latest games, newest first. */
export function recentTwists(): TwistId[] {
  const at = lastDrawn();
  return TWIST_CARDS.map((t) => t.id)
    .filter((id) => at[id]! > 0)
    .sort((a, b) => at[b]! - at[a]!)
    .slice(0, REMEMBERED);
}

/** Notes the cards that came up in a match. */
export function rememberTwists(drawn: readonly TwistId[], when = Date.now()): void {
  if (drawn.length === 0) return;
  const at = lastDrawn();
  for (const id of drawn) at[id] = Math.max(Number(at[id]) || 0, when);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(at));
  } catch {
    // Without storage every game still gets a shuffle of its own.
  }
}

/**
 * Adds the cards from the latest rooms on this host. Friends take turns hosting, and a public link
 * changes with every restart: the browser starts empty then, but the rooms are still there.
 */
export async function learnTwistsFromRooms(): Promise<void> {
  const rooms = (await fetchActiveRooms('magical-athlete')).filter((r) => r.phase === 'playing');
  await Promise.all(
    rooms.slice(0, REMEMBERED).map(async (r) => {
      const game = await fetchRoomState<MagicalAthleteState>(r.roomId);
      if (game?.state) rememberTwists(drawnTwists(game.state.twistDeck), r.updatedAt);
    })
  );
}

/** A random seed that brings up new Twist cards in every edition. The seed alone still decides the whole shuffle. */
export function rollFreshSeed(): number {
  const recent = recentTwists();
  const isFresh = (seed: number) =>
    (Object.keys(EDITION_META) as EditionMode[]).every((edition) => {
      // The decks do not depend on who plays.
      const { twistDeck } = createMagicalAthleteGame({ players: [], edition, seed });
      return !twistDeck.slice(0, FIRST_CARDS).some((id) => recent.includes(id));
    });
  let seed = generateCryptoSeed();
  // With six cards to avoid, about one seed in 67 will do.
  for (let tries = 0; tries < 2000 && !isFresh(seed); tries += 1) seed = generateCryptoSeed();
  return seed;
}
