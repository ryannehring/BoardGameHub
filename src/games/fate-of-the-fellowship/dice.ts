import { FOTF_ASSETS } from './assets';
import type { BattleDieFace, BattleRollReport, SearchDieFace } from './types';

/*
 * The sides of the two dice, in words. A newcomer reads under each die what it means, not what it is called.
 */

interface Side { image: string; /** How many of the six sides show it. */ sides: number; rule: string }

export const SEARCH_FACES: Record<SearchDieFace, Side> = {
  slip: { image: FOTF_ASSETS.tokens.cloak, sides: 2, rule: 'They slip by. Nothing happens.' },
  weary: { image: FOTF_ASSETS.minis.oneRing, sides: 2, rule: 'The Ring is heavy: 1 Hope lost.' },
  exposed: { image: FOTF_ASSETS.minis.eye, sides: 1, rule: 'The Eye sees them: 1 Hope lost, but not in a Haven.' },
  recall: { image: FOTF_ASSETS.minis.nazgul, sides: 1, rule: 'A Nazgûl of this region flies one region away toward Mordor.' },
};

export const BATTLE_FACES: Record<BattleDieFace, Side> = {
  rout: { image: FOTF_ASSETS.tokens.valor, sides: 2, rule: '1 enemy falls.' },
  exchange: { image: FOTF_ASSETS.minis.shadow, sides: 2, rule: '1 enemy and 1 of our troops fall.' },
  overrun: { image: FOTF_ASSETS.minis.stronghold, sides: 1, rule: '1 of our troops falls, but not in a Haven.' },
  nazgul: { image: FOTF_ASSETS.minis.nazgul, sides: 1, rule: '2 of our troops fall if a Nazgûl is in the region.' },
};

/** What one die did: good, bad, or nothing at all. */
export interface Outcome { text: string; tone: 'good' | 'mixed' | 'bad' | 'none' }

export function searchOutcome(face: SearchDieFace, { haven, nazgul, harmless }: { haven: boolean; /** A Nazgûl can fly away from here. */ nazgul: boolean; /** Whatever the die says, nothing happens. */ harmless: boolean }): Outcome {
  if (face === 'recall') return nazgul && !harmless ? { text: 'A Nazgûl leaves', tone: 'good' } : { text: 'Safe', tone: 'good' };
  if (face === 'slip') return { text: 'Safe', tone: 'good' };
  if (harmless) return { text: 'No harm', tone: 'none' };
  return face === 'exposed' && haven ? { text: 'Haven: no harm', tone: 'none' } : { text: '−1 Hope', tone: 'bad' };
}

export function battleOutcome(face: BattleDieFace, { inHaven, nazgulPresent, characterId }: BattleRollReport): Outcome {
  switch (face) {
    case 'rout': return { text: '1 enemy falls', tone: 'good' };
    case 'exchange': return { text: '1 enemy and 1 of ours', tone: 'mixed' };
    case 'overrun': return inHaven ? { text: 'Haven: no harm', tone: 'none' } : { text: '1 of ours falls', tone: 'bad' };
    case 'nazgul': return !nazgulPresent ? { text: 'No Nazgûl here: no harm', tone: 'none' }
      : characterId === 'eowyn' ? { text: 'Éowyn stands firm', tone: 'none' } : { text: '2 of ours fall', tone: 'bad' };
  }
}
