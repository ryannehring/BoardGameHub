import type { HowToCard } from '../../hub/partyCoach';
import type { GameGuide } from '../../hub/tableCoach';
import { BOARD_ISLAND_ART, SCOTLAND_MISSION_BACK, missionArt, tileArt, towerBonusArt } from './assets';
import { REBIRTH_DELUXE_ASSETS } from './rebirthCutoutAssets';
import type { MapId } from './types';

const cards = (land: string, image: string, own: readonly HowToCard[]): HowToCard[] => [
  {
    title: 'One tile each turn',
    text: `You rebuild ${land} with your clan. On your turn you place your tile on a glowing space, and then you get the next one. When all tiles are placed, the most points win.`,
    image,
  },
  {
    title: 'Food and Energy',
    text: 'Food goes on spaces with a leaf, Energy on spaces with a lightning bolt, and both on plain green. A new tile scores 1 point for each of your tiles of that kind it is connected to, itself included.',
    image: tileArt('orange', 'food'),
  },
  {
    title: 'Houses',
    text: 'Tiles with houses go on spaces with a house. When every space inside a ring is full, the most houses there win: 5 and 3 points for two spaces, 8 and 5 for three. A single space pays its houses at once.',
    image: tileArt('orange', 's3'),
  },
  {
    title: 'Castles',
    text: 'Place a tile next to a castle, and it is yours. Somebody with more tiles around it takes it from you. Each castle pays 5 points at the end.',
    image: REBIRTH_DELUXE_ASSETS.castles.orange,
  },
  ...own,
];

export const REBIRTH_GUIDE: Record<MapId, GameGuide> = {
  scotland: {
    name: 'Rebirth',
    cards: cards('Scotland', BOARD_ISLAND_ART.scotland, [
      {
        title: 'Secret missions',
        text: 'Your first tile next to each cathedral brings you a secret mission, such as the most tiles around a certain castle. It pays 3 or 5 points at the end, if you have done it by then.',
        image: SCOTLAND_MISSION_BACK,
      },
    ]),
  },
  ireland: {
    name: 'Rebirth',
    cards: cards('Ireland', BOARD_ISLAND_ART.ireland, [
      {
        title: 'Round towers',
        text: 'Your first tile next to each round tower brings what its sign shows: a second tile, 3 points, a choice of three tiles or a secret mission. The signs with 13 and ×2 pay when you have reached all of them.',
        image: towerBonusArt('extra-tile'),
      },
      {
        title: 'Public missions',
        text: 'Eight missions lie open for everybody. You get the points as soon as you complete one, and whoever is first gets more.',
        image: missionArt('ir-3-offshore'),
      },
    ]),
  },
};
