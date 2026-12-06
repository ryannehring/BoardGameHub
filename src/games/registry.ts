import type { GameModule } from '../hub/types';
import { hothModule } from './battle-of-hoth';
import { castlesOfBurgundyModule } from './castles-of-burgundy';
import { drillersModule } from './drillers';
import { lostRuinsOfArnakModule } from './lost-ruins-of-arnak';
import { puertoRicoModule } from './puerto-rico';
import { spiritIslandModule } from './spirit-island';
import { starWarsDeckbuildingModule } from './star-wars-deckbuilding';
import { tagTeamModule } from './tag-team';
import { toyBattleModule } from './toy-battle';
import { eternalDecksModule } from './eternal-decks';
import { wonderlandModule } from './wonderlands-war';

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
  lostRuinsOfArnakModule,
  castlesOfBurgundyModule,
  puertoRicoModule,
  tagTeamModule,
  toyBattleModule,
  hothModule,
  starWarsDeckbuildingModule,
  drillersModule,
  wonderlandModule,
  eternalDecksModule,
];

export const GAME_IDS: readonly string[] = GAME_REGISTRY.map((g) => g.id);

export function getGameById(id: string | null | undefined): GameModule | undefined {
  if (!id) return undefined;
  return GAME_REGISTRY.find((g) => g.id === id);
}
