import { UNIT_STATS, type DieFace, type RollRecord, type UnitKind } from './hothEngine';

/** What one die did. The scene says it under the die. */
export interface DieWord {
  face: DieFace;
  outcome: 'hit' | 'retreat' | 'miss';
  text: string;
}

export const TUMBLE_MS = 660;
export const STAGGER_MS = 85;
const LAND_MS = 140;
/** Each die is told on its own. */
const TELL_MS = 580;
/** A pause before the second roll against an AT-AT: people read which dice go again. */
const SECOND_MS = 1100;
/** The attacker keeps the dice as they are. */
const KEPT_MS = 700;

/** The kind of unit that was hit. Null for a shield generator or the ion cannon. */
export function targetUnit(roll: RollRecord): UnitKind | null {
  const kind = roll.targetKind;
  if (kind === 'shield' || kind === 'ion') return null;
  // A match from before the record had this field.
  return kind ?? (Object.keys(UNIT_STATS) as UnitKind[]).find((k) => UNIT_STATS[k].name === roll.targetName) ?? null;
}

/** How many dice were rolled first. The rest is the second roll against an AT-AT. */
export const firstRow = (roll: RollRecord): number => roll.confirmFrom ?? roll.faces.length;

export function readDice(roll: RollRecord): DieWord[] {
  const kind = targetUnit(roll);
  const stats = kind && UNIT_STATS[kind];
  const lost = roll.lostToRetreat ?? 0;
  const arrows = roll.faces.slice(0, firstRow(roll)).filter((face) => face === 'retreat').length;
  const steady = !stats || stats.ignoreRetreat || Boolean(roll.arrowsOff) || (roll.eliminated && lost === 0);
  // Whatever neither pushed the unit back nor cost it a figure was stopped by its trench.
  let held = roll.open || roll.eliminated ? 0 : arrows - roll.retreats - lost;
  let back = roll.open ? arrows : roll.retreats;
  let stuck = lost;
  return roll.faces.map((face, i): DieWord => {
    if (i >= firstRow(roll)) {
      return face === 'blast' ? { face, outcome: 'hit', text: 'IT FALLS' } : { face, outcome: 'miss', text: 'ARMOR HOLDS' };
    }
    const own = face === stats?.unitClass;
    if (face === 'blast' || own || (face === 'retreat' && roll.arrowsHit)) return { face, outcome: 'hit', text: 'HIT' };
    if (face === 'miss') return { face, outcome: 'miss', text: 'MISS' };
    if (face === 'retreat' && !steady) {
      if (held-- > 0) return { face, outcome: 'miss', text: 'TRENCH HOLDS' };
      if (back-- > 0) return { face, outcome: 'retreat', text: '1 HEX BACK' };
      if (stuck-- > 0) return { face, outcome: 'hit', text: 'NO WAY BACK' };
    }
    return { face, outcome: 'miss', text: 'NO EFFECT' };
  });
}

/** In ms after the scene has opened. */
export interface DiceClock {
  /** When each die is thrown. Null: it lies on the table already. */
  falls: (number | null)[];
  /** When each die is told. */
  told: number[];
  /** When everything is told. */
  end: number;
}

/** One die after the other. Nothing here may get faster: people read along on the TV. */
export function diceClock(roll: RollRecord): DiceClock {
  const first = firstRow(roll);
  const falls: (number | null)[] = roll.faces.map(() => null);
  const told = roll.faces.map(() => 0);
  /** Throws these dice at this moment, and gives back when the last one has been told. */
  const throwDice = (dice: readonly number[], at: number): number => {
    const landed = at + TUMBLE_MS + STAGGER_MS * (dice.length - 1) + LAND_MS;
    dice.forEach((die, k) => {
      falls[die] = at + k * STAGGER_MS;
      told[die] = landed + k * TELL_MS;
    });
    return landed + dice.length * TELL_MS;
  };
  const thrown = roll.again ?? roll.faces.slice(0, first).map((_, i) => i);
  let end = thrown.length > 0 ? throwDice(thrown, 0) : KEPT_MS;
  if (first < roll.faces.length) end = throwDice(roll.faces.slice(first).map((_, i) => first + i), end + SECOND_MS);
  return { falls, told, end };
}
