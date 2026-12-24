import type { GameModule } from '../hub/types';
import { hothModule } from './battle-of-hoth';
import { castlesOfBurgundyModule } from './castles-of-burgundy';
import { drillersModule } from './drillers';
import { duneImperiumUprisingModule } from './dune-imperium-uprising';
import { endeavorDeepSeaModule } from './endeavor-deep-sea';
import { hegemonyModule } from './hegemony';
import { lostRuinsOfArnakModule } from './lost-ruins-of-arnak';
import { puertoRicoModule } from './puerto-rico';
import { rebirthModule } from './rebirth';
import { spiritIslandModule } from './spirit-island';
import { starWarsDeckbuildingModule } from './star-wars-deckbuilding';
import { tagTeamModule } from './tag-team';
import { toyBattleModule } from './toy-battle';
import { eternalDecksModule } from './eternal-decks';
import { oldKingsCrownModule } from './old-kings-crown';
import { paxPamirModule } from './pax-pamir';
import { warOfTheRingModule } from './war-of-the-ring';
import { wonderlandModule } from './wonderlands-war';
import { brassBirminghamModule } from './brass-birmingham';
import { hansaTeutonicaModule } from './hansa-teutonica';
import { fateOfTheFellowshipModule } from './fate-of-the-fellowship';
import { patchworkModule } from './patchwork';
import { bloodOnTheClocktowerModule } from './blood-on-the-clocktower';
import { feedTheKrakenModule } from './feed-the-kraken';
import { cascadiaModule } from './cascadia';
import { forestShuffleModule } from './forest-shuffle';
import { everdellModule } from './everdell';
import { magicalAthleteModule } from './magical-athlete';
import { foamheadDerbyModule } from './foamhead-derby';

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
  hegemonyModule,
  tagTeamModule,
  toyBattleModule,
  hothModule,
  starWarsDeckbuildingModule,
  drillersModule,
  wonderlandModule,
  eternalDecksModule,
  endeavorDeepSeaModule,
  oldKingsCrownModule,
  warOfTheRingModule,
  paxPamirModule,
  rebirthModule,
  brassBirminghamModule,
  hansaTeutonicaModule,
  patchworkModule,
  bloodOnTheClocktowerModule,
  fateOfTheFellowshipModule,
  feedTheKrakenModule,
  duneImperiumUprisingModule,
  cascadiaModule,
  forestShuffleModule,
  everdellModule,
  magicalAthleteModule,
  foamheadDerbyModule,
];

export const GAME_IDS: readonly string[] = GAME_REGISTRY.map((g) => g.id);

export function getGameById(id: string | null | undefined): GameModule | undefined {
  if (!id) return undefined;
  return GAME_REGISTRY.find((g) => g.id === id);
}
