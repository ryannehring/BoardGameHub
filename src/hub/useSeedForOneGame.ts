import { useEffect } from 'react';

/**
 * Empties the seed box as soon as a game is on the table. Left in the box, a seed would
 * deal every later game the same cards. A start that fails keeps the chosen seed.
 */
export function useSeedForOneGame(
  game: { seed?: number } | null | undefined,
  roomId: string | null | undefined,
  setSeedText: (next: string) => void
): void {
  // The same seed can be played again in another room.
  const gameKey = game ? `${roomId ?? ''}:${game.seed}` : '';
  useEffect(() => {
    if (gameKey) setSeedText('');
  }, [gameKey, setSeedText]);
}
