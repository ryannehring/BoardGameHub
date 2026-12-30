import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { GameGuide } from '../../hub/tableCoach';
import { getTroopBackUrl, getTroopImageUrl, HQ_STAR_BLUE_URL, HQ_STAR_RED_URL, MEDAL_IMAGE_URL } from './assets';
import { ruleCounts, TERRAINS } from './data';
import type { TerrainId, TroopKind } from './types';

const picture = (src: string) => <img src={src} alt="" />;
const troop = (side: 0 | 1, kind: TroopKind) => picture(getTroopImageUrl(side, kind));
/** The rule of a card, shown with the pieces of the game. */
const row = (...pieces: React.ReactNode[]) => <span className="tb-howto" aria-hidden="true">{React.createElement('span', null, ...pieces)}</span>;

/** The game in a minute, for the board that is played on. The rule of the board can stay out where the screen shows it already. */
export function toyBattleGuide(terrainId: TerrainId, specialBases = true, withBoardRule = true): GameGuide {
  const board = TERRAINS[terrainId];
  const link = <i className="is-link" />;
  return {
    name: 'Toy Battle',
    cards: [
      {
        title: 'Two ways to win',
        text: `Walk a troop into the enemy headquarters, and you win at once. Or be first to ${board.medalGoal} medals. This board is ${board.name}.`,
        art: row(troop(0, 'capn'), <ArrowRight />, picture(HQ_STAR_RED_URL), <b>or</b>, <b>{board.medalGoal} ×</b>, picture(MEDAL_IMAGE_URL)),
      },
      {
        title: 'One thing per turn',
        text: 'Place one troop, or draw 2 from your bag. You can hold 8. If somebody can do neither, the match ends, and most medals win.',
        art: row(troop(0, 'star'), <b>or</b>, <span className="is-pair">{picture(getTroopBackUrl(0))}{picture(getTroopBackUrl(0))}</span>),
      },
      {
        title: 'Stay connected',
        text: 'Place troops next to your headquarters, or next to your own troops that link back to it. Only Hook can jump to any base.',
        art: row(picture(HQ_STAR_BLUE_URL), link, troop(0, 'skully'), link, troop(0, 'capn'), link, <i className="is-base" />),
      },
      {
        title: 'Higher wins',
        text: 'Cover an enemy troop with a higher number, and the base is yours. Kwak the duck covers everyone, and everyone covers Kwak.',
        art: row(<span className="is-cover">{troop(1, 'jumbo')}{troop(0, 'star')}</span>, <span className="is-cover">{troop(1, 'roxy')}{troop(0, 'kwak')}</span>),
      },
      {
        title: 'Win medals',
        text: 'Medals lie between the bases. Hold every base around them, and they are yours for good, even if you lose a base later.',
        art: row(troop(0, 'skully'), link, <span className="is-medals">{picture(MEDAL_IMAGE_URL)}{picture(MEDAL_IMAGE_URL)}</span>, link, troop(0, 'hook')),
      },
      {
        title: 'Tricks',
        text: `Most troops do a trick when you place them, and their card says which.${withBoardRule && ruleCounts(board, specialBases) ? ` This board has something special, too: ${board.briefRule ?? board.specialRule}` : ''}`,
        art: row(troop(0, 'skully'), troop(0, 'capn'), troop(0, 'jumbo'), troop(0, 'xb42')),
      },
    ],
  };
}
