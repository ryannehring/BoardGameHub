import {
  attackUnit,
  DIE_FACES,
  resolveStrike,
  UNIT_STATS,
  type DieFace,
  type HothState,
} from './hothEngine';

export interface ShotOdds {
  dice: number;
  /** Faces that count as a hit on this target. */
  hitFaces: DieFace[];
  /** Chance (0-1) that the attack removes at least one figure by hits. */
  hit: number;
  /** Chance (0-1) that hits alone remove every figure left. */
  destroy: number;
  /** Chance (0-1) that at least one Retreat flag comes up and counts. */
  retreat: number;
  walker: boolean;
}

/**
 * Exact odds of a shot, read from the rules engine itself: the shot is tried on a copy of the state with
 * scripted dice, so every card, cover and scout modifier counts and the real roll is never revealed.
 */
export function shotOdds(state: HothState, attackerId: string | null, targetId: string): ShotOdds | null {
  // Without support cards nobody is asked to roll again, so every try runs to its end.
  const players = state.players.map((player) => ({ ...player, campaign: [] })) as unknown as HothState['players'];
  const tryFaces = (faces: DieFace[]) => {
    const diceQueue = [...faces, ...Array<DieFace>(60).fill('miss')];
    const copy = { ...state, players, diceQueue };
    const res = attackerId ? attackUnit(copy, attackerId, targetId) : resolveStrike(copy, targetId);
    return res.ok ? res.state.lastRoll : null;
  };
  const blank = tryFaces([]);
  if (!blank) return null;
  const dice = blank.faces.length;
  const target = state.units.find((u) => u.id === targetId);
  const attacker = state.units.find((u) => u.id === attackerId);
  const walker = target?.kind === 'atat';
  const figures = target?.figures ?? 1;
  const steady = !target || UNIT_STATS[target.kind].ignoreRetreat;

  // A hit on a walker only counts once a second roll confirms it with a blast.
  const confirmed = (face: DieFace): DieFace[] => [face, ...Array<DieFace>(dice - 1).fill('miss'), 'blast'];
  const hitFaces = (['infantry', 'vehicle', 'blast', 'retreat'] as const).filter(
    (face) => (tryFaces(walker ? confirmed(face) : [face])?.hits ?? 0) > 0
  );
  const share = (faces: readonly DieFace[]) =>
    DIE_FACES.filter((face) => faces.includes(face)).length / DIE_FACES.length;

  const eweb = attacker?.badge === 'eweb' && !state.moved[attacker.id];
  const flagFace = !hitFaces.includes('retreat');
  // E-Web rolls its useless dice once more. A Retreat face counts as useful against any unit.
  const junk = 1 - share(hitFaces) - (target && flagFace ? share(['retreat']) : 0);
  const again = eweb ? junk : 0;
  const perDie = share(hitFaces) * (1 + again) * (walker ? share(['blast']) : 1);
  const perDieRetreat = steady || !flagFace ? 0 : share(['retreat']) * (1 + again);

  const need = walker ? 1 : figures;
  let fewer = 0;
  let ways = 1;
  for (let k = 0; k < need && k <= dice; k += 1) {
    fewer += ways * perDie ** k * (1 - perDie) ** (dice - k);
    ways = (ways * (dice - k)) / (k + 1);
  }
  return {
    dice,
    hitFaces,
    hit: 1 - (1 - perDie) ** dice,
    destroy: need > dice ? 0 : 1 - fewer,
    retreat: 1 - (1 - perDieRetreat) ** dice,
    walker,
  };
}
