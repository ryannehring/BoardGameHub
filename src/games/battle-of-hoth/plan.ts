import {
  canEvacuate, canExit, canOrderUnit, cardDef, cardPlayable, chooseSection, hexDistance, legalTargets, mayMove, orderLimit, playCommand, reachableHexes, supportUnits, unitById,
  UNIT_STATS, type HothState, type Section,
} from './hothEngine';
import { shotOdds, type ShotOdds } from './hothOdds';
import { count } from './story';

export const SECTIONS: readonly { id: Section; label: string }[] = [
  { id: 'left', label: 'Left' }, { id: 'center', label: 'Center' }, { id: 'right', label: 'Right' },
];

/** Units that have an order or could get one. */
const orderable = (state: HothState): string[] => state.units.filter((u) => state.orderedIds.includes(u.id) || canOrderUnit(state, u.id)).map((u) => u.id);

/** How many units the card would reach in each part of the map. */
export function sectionReach(state: HothState): { id: Section; label: string; units: string[] }[] {
  return SECTIONS.map(({ id, label }) => {
    const chosen = chooseSection(state, id);
    return { id, label, units: chosen.ok ? orderable(chosen.state) : [] };
  });
}

/** What a card in the hand would do, tried on a copy of the table: the units it reaches, and a line about them. */
export function previewCard(state: HothState, uid: string): { units: string[]; note: string } {
  const played = playCommand(state, uid);
  if (!played.ok) return { units: [], note: played.error };
  const next = played.state;
  if (!cardPlayable(state, uid)) {
    return { units: [], note: 'None of your units stands where this card says. Swap it for a new one, and your turn is over.' };
  }
  if (next.phase === 'strike') return { units: [], note: 'You choose the enemy unit next.' };
  if (next.phase === 'fleet') return { units: [], note: 'You choose the cards that go next. Then you play another card.' };
  if (next.phase === 'choose-section') {
    return { units: [...new Set(sectionReach(next).flatMap((part) => part.units))], note: 'Next you choose the part of the map: left, center or right.' };
  }
  const units = orderable(next);
  if (next.fallbackOrder) return { units, note: 'You have none of the units on this card. It orders any 1 unit instead.' };
  const limit = orderLimit(next);
  if (units.length <= limit) return { units, note: `This card orders ${count(units.length, 'unit')}, lit on the map.` };
  return { units, note: `This card orders up to ${limit} of the ${units.length} units that are lit on the map.` };
}

/** Own units that can still do something in this part of the turn. */
export function readyUnits(state: HothState): string[] {
  if (state.aim) return supportUnits(state, state.aim);
  switch (state.phase) {
    case 'order':
      return orderable(state);
    case 'move':
      return state.orderedIds.filter((id) => mayMove(state, id) && (reachableHexes(state, id).length > 0 || canExit(state, id) || canEvacuate(state, id)));
    case 'relocate':
      return state.orderedIds.filter((id) => state.attacked.includes(id) && !state.relocatedIds.includes(id) && reachableHexes(state, id).length > 0);
    case 'battle':
      return state.breakthrough ? [] : state.orderedIds.filter((id) => legalTargets(state, id).length > 0);
    default:
      return [];
  }
}

/** There will be no attack in this turn: the card is for long moves only, or everybody with an order has left the map. */
export function nobodyFires(state: HothState): boolean {
  const ordered = state.orderedIds.filter((id) => unitById(state, id));
  const holdsFire = !state.fallbackOrder && Boolean(state.pendingCardId && cardDef(state.pendingCardId).noAttack);
  return ordered.every((id) => holdsFire && !state.unbuffedIds.includes(id));
}

export interface ShotChoice {
  id: string;
  col: number;
  row: number;
  name: string;
  /** "3 of 4 figures left" */
  detail: string;
  /** How far away. Null for a card that strikes anywhere. */
  hexes: number | null;
  odds: ShotOdds | null;
}

/** Everything a unit can fire at now, or that the card can strike. */
export function shotChoices(state: HothState, attackerId: string | null): ShotChoice[] {
  const attacker = attackerId ? unitById(state, attackerId) : undefined;
  if (attackerId && !attacker) return [];
  const ids = attackerId ? legalTargets(state, attackerId)
    : state.phase === 'strike' ? state.units.filter((u) => u.side !== state.players[state.active].side && !state.strike?.struck.includes(u.id)).map((u) => u.id)
    : [];
  return ids.flatMap((id) => {
    const unit = unitById(state, id);
    const spot = unit ?? state.structures.find((s) => s.id === id);
    if (!spot) return [];
    return [{
      id, col: spot.col, row: spot.row,
      name: unit ? UNIT_STATS[unit.kind].name : spot.kind === 'ion' ? 'Ion cannon' : 'Shield generator',
      detail: unit ? `${count(unit.figures, 'figure')} left` : 'One blast destroys it',
      hexes: attacker ? hexDistance(attacker, spot) : null,
      odds: shotOdds(state, attackerId, id),
    }];
  }).sort((a, b) => (a.hexes ?? 0) - (b.hexes ?? 0) || a.col - b.col);
}

/** Whether the table can be set back from `now` to `then`: same turn, and no dice, no new cards, nobody else in a seat. */
export function canGoBack(then: HothState, now: HothState): boolean {
  if (then === now || now.winner !== null || now.phase === 'ridge-discard') return false;
  if (then.seed !== now.seed || then.turn !== now.turn || then.active !== now.active || then.rngSeed !== now.rngSeed) return false;
  if (then.diceQueue.length !== now.diceQueue.length || (then.lastRoll?.rollId ?? 0) !== (now.lastRoll?.rollId ?? 0)) return false;
  return then.players.every((p, i) => {
    const q = now.players[i]!;
    return p.deck.length === q.deck.length && p.name === q.name && p.isAi === q.isAi && p.standIn === q.standIn;
  });
}
