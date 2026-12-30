import type { SpiritId } from './engine/types';

/** From easy to hard. The first four are the ones for a first game. */
export const SPIRITS_BY_EASE: readonly SpiritId[] = ['river', 'lightning', 'earth', 'shadows', 'eyes', 'thunderspeaker', 'green', 'ocean', 'bringer'];
export const FIRST_GAME = SPIRITS_BY_EASE.slice(0, 4);

/** What playing this spirit is like, for somebody who picks one without knowing the game. */
export const SPIRIT_INTRO: Record<SpiritId, string> = {
  river: 'Washes Invaders away before they do harm. A bit of everything.',
  lightning: 'Hits hard and fast. Destroys Towns before they can attack.',
  earth: 'Slow and strong. Protects its lands, so they stay healthy.',
  shadows: 'Frightens the Invaders and picks off small groups.',
  eyes: 'Watches over the Dahan and frightens intruders.',
  thunderspeaker: 'Leads the Dahan into battle and moves with them.',
  green: 'Spreads over the whole island and holds the Invaders up.',
  ocean: 'Drags Invaders from the coast into the sea. Weak inland.',
  bringer: 'Destroys nothing. Wins by fear, with friends beside it.',
};
