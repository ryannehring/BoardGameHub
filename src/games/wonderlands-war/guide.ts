import type { GameGuide } from '../../hub/tableCoach';
import { BOARD_ART, factionChipArt, FORGE_CHIP_ART, MADNESS_CHIP_ART, REGION_ART, TEA_TABLE_ART } from './assets';

/** The game in a minute, for whoever plays it for the first time. */
export const WONDERLAND_GUIDE: GameGuide = {
  name: 'Wonderland’s War',
  cards: [
    { title: 'Most points after three rounds', text: 'Every round has two parts: a tea party, where you collect helpers and chips, and a war for the regions. After round three, the most points win.', image: BOARD_ART },
    { title: 'Take four cups', text: 'On your turn, walk ahead to any cup and take what it gives. At the Head of the table there are new cups, but you roll for shards, and each one costs a point at the end.', image: TEA_TABLE_ART },
    { title: 'Supporters are your lives', text: 'You fight only where you have a supporter, your leader or a Wonderlandian. Supporters add no strength, but each one lets you survive some Madness.', image: REGION_ART.tulgey },
    { title: 'Draw a chip, or stop', text: 'Chips from your bag add strength. The strongest gets the points and a castle, the second one half the points. Used chips come back only in the next round.', image: factionChipArt('alice', 3) },
    { title: 'Beware of Madness', text: 'Your first Madness chip in a war costs one unit where you fight, the second two, the third three, and the fourth four. After the fourth, used chips come back. No units left: you are out.', image: MADNESS_CHIP_ART[1] },
    { title: 'Gold spaces', text: 'End a battle exactly on a gold number, and you may forge a chip. It leaves your bag for good, and makes you stronger or brings 4 points.', image: FORGE_CHIP_ART },
  ],
};
