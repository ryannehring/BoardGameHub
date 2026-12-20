import * as legacy from './legacy/engine';
import { NEIGHBORS as LEGACY_NEIGHBORS } from './legacy/data';
import { NEIGHBORS, REGION_NAME, REGIONS, borderId } from './data';
import * as rules from './rules';
import { takeAiTurnV2 } from './ai';
import type { Action, ActKind, Card, CourtCard, CreateOptions, LegacyAction, LegacyMoveStep, PamirState, PlayerState, RegionId } from './types';

/**
 * Entry point for the table. Games created now use the printed deck and rules (`rules.ts`,
 * `version: 2`). Games saved earlier have no version and keep the rules they were started with
 * (`legacy/`), so old saves and LAN rooms load and finish exactly as before.
 */

export function isPrinted(state: PamirState): boolean {
  return state.version === 2;
}

/** The map the game is played on: the printed one, or the old one for old saves. */
export function neighborsFor(state: PamirState): Record<RegionId, RegionId[]> {
  return isPrinted(state) ? NEIGHBORS : LEGACY_NEIGHBORS;
}

export function bordersFor(state: PamirState, region?: RegionId): string[] {
  const map = neighborsFor(state);
  const all = (region ? [region] : REGIONS).flatMap((from) => map[from].map((to) => borderId(from, to)));
  return Array.from(new Set(all));
}

/** Old saves understand only the old action shapes. */
function toLegacy(state: PamirState, action: Action): LegacyAction {
  if (action.type === 'answer') throw new Error('This saved game uses the old rules, which never ask that.');
  if (action.type === 'build') {
    if (!action.pieces) return { type: 'build', cardId: action.cardId, region: action.region!, armies: action.armies ?? 0, border: action.border };
    const armies = action.pieces.filter((piece) => piece.kind === 'army');
    const roads = action.pieces.filter((piece) => piece.kind === 'road');
    const regions = new Set(armies.map((piece) => (piece as { region: RegionId }).region));
    if (regions.size > 1 || roads.length > 1) throw new Error('Under the old rules a build places armies in one region and at most one road.');
    const road = roads[0] as { border: string } | undefined;
    const region = [...regions][0] ?? (road ? (road.border.split('|') as RegionId[]).find((end) => legacy.rulerOf(state, end) === state.active) : undefined);
    if (!region) throw new Error('Build in a region you rule.');
    return { type: 'build', cardId: action.cardId, region, armies: armies.length, border: road?.border };
  }
  if (action.type === 'move') {
    const ring = state.players.flatMap((person, owner) => person.court.map((_card, index) => ({ owner, index })));
    const steps: LegacyMoveStep[] = action.steps.map((step) => {
      if (step.kind === 'tribe') throw new Error('Tribes cannot move under the old rules.');
      if (step.kind === 'army' || !step.to) return step.kind === 'army' ? step : { kind: 'spy', owner: step.owner, index: step.index, dir: step.dir };
      const at = ring.findIndex((spot) => spot.owner === step.owner && spot.index === step.index);
      const next = ring[(at + 1) % ring.length];
      const dir = next && next.owner === step.to.owner && next.index === step.to.index ? 1 : -1;
      return { kind: 'spy', owner: step.owner, index: step.index, dir };
    });
    return { type: 'move', cardId: action.cardId, steps };
  }
  if (action.type === 'betray') return { ...action, takePrize: !!action.takePrize };
  return action;
}

export function apply(state: PamirState, action: Action): PamirState {
  return isPrinted(state) ? rules.apply(state, action) : legacy.apply(state, toLegacy(state, action));
}

export function createGame(options: CreateOptions): PamirState {
  return rules.createGame(options);
}

export function takeAiTurn(state: PamirState): PamirState {
  return isPrinted(state) ? takeAiTurnV2(state) : legacy.takeAiTurn(state);
}

export function actorSeat(state: PamirState): number | null {
  return isPrinted(state) ? rules.actorSeat(state) : legacy.actorSeat(state);
}

export function promptLine(state: PamirState): string {
  return isPrinted(state) ? rules.promptLine(state) : legacy.promptLine(state);
}

export function purchaseCost(state: PamirState, row: number, col: number): number {
  return isPrinted(state) ? rules.purchaseCost(state, row, col) : legacy.purchaseCost(state, row, col);
}

export function hostageDue(state: PamirState, card: CourtCard): { seat: number; spies: number; cost: number } | null {
  return isPrinted(state) ? rules.hostageDue(state, card) : legacy.hostageDue(state, card);
}

export function influenceFor(state: PamirState, person: PlayerState, coalition: PlayerState['loyalty']): number {
  return isPrinted(state) ? rules.influenceFor(state, person, coalition) : legacy.influenceFor(person, coalition);
}

/** Same formula under both rule sets. */
export const rulerOf = rules.rulerOf;
export const tribesIn = rules.tribesIn;
export const armiesIn = rules.armiesIn;
export const rulingArmies = rules.rulingArmies;
export const stars = rules.stars;
export const courtLimit = rules.courtLimit;
export const handLimit = rules.handLimit;

export {
  actionBlocker,
  armyDestinations,
  battleCap,
  battleSites,
  battleTargets,
  betrayTargets,
  buildCost,
  buildLimit,
  buildSpots,
  busy,
  cardName,
  giftOptions,
  hasAbility,
  isFavoredCard,
  pickKey,
  playBribe,
  previewSteps,
  purchaseBlocker,
  spyDestinations,
  taxSources,
} from './rules';

export function cardTitle(card: Card): string {
  if (card.kind === 'dominance') return 'Dominance check';
  if (card.kind === 'event') return card.name;
  return card.name ?? REGION_NAME[card.region];
}

export function hasAct(card: CourtCard, kind: ActKind): boolean {
  return card.actions.includes(kind);
}
