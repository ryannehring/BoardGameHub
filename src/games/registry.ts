import type { GameModule } from '../hub/types';
import { spiritIslandModule } from './spirit-island';
import { tagTeamModule } from './tag-team';
import { toyBattleModule } from './toy-battle';

/**
 * Central BoardGameHub registry.
 * To add a new board game to the hub:
 *   1. Create `src/games/<your-game>/index.ts` exporting a `GameModule`.
 *   2. Add it to `GAME_REGISTRY` below.
 * The Home Screen, URL routing (?game=<id>&room=<code), LAN room discovery,
 * error boundary, and code-splitting all pick it up automatically.
 */
export const GAME_REGISTRY: readonly GameModule[] = [
  spiritIslandModule,
  tagTeamModule,
  toyBattleModule,
];

export const GAME_IDS: readonly string[] = GAME_REGISTRY.map((g) => g.id);

export function getGameById(id: string | null | undefined): GameModule | undefined {
  if (!id) return undefined;
  return GAME_REGISTRY.find((g) => g.id === id);
}
