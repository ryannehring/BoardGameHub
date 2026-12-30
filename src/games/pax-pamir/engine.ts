import * as legacy from './legacy/engine';
import { NEIGHBORS as LEGACY_NEIGHBORS } from './legacy/data';
import { NEIGHBORS, REGION_NAME, REGIONS, borderId } from './data';
import * as rules from './rules';
import { aiStep as printedAiStep, takeAiTurnV2 } from './ai';
import type { Action, ActKind, Card, CourtCard, CreateOptions, HandOver, LegacyAction, LegacyMoveStep, PamirState, PlayerState, RegionId } from './types';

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

/** Who plays a seat may change at any time, also while a question is open. */
function handOver(state: PamirState, action: HandOver): PamirState {
  if (state.over) throw new Error('The match is over.');
  const next = structuredClone(state);
  const person = next.players[action.seat];
  if (!person || person.wakhan) throw new Error('Nobody else can play this seat.');
  if (action.type === 'stand-in') {
    if (action.on ? person.ai : !person.standIn) throw new Error('This seat is played already.');
    person.ai = action.on;
    person.standIn = action.on;
    rules.pushLog(next, action.on ? `The computer plays for {${action.seat}} for now.` : `{${action.seat} is} back and {${action.seat}:plays} again.`);
    return next;
  }
  const name = action.name.trim();
  if (!person.ai) throw new Error('Somebody plays this seat already.');
  if (!name || next.players.some((other) => other !== person && other.name === name)) throw new Error('Take a name that nobody else has.');
  // A log line names seats, and from now on this seat has the new name.
  rules.pushLog(next, `{${action.seat} plays} for ${person.name === name ? 'the computer' : person.name} now.`);
  Object.assign(person, { ai: false, standIn: false, name });
  return next;
}

export function apply(state: PamirState, action: Action | HandOver): PamirState {
  if (action.type === 'stand-in' || action.type === 'take-over') return handOver(state, action);
  return isPrinted(state) ? rules.apply(state, action) : legacy.apply(state, toLegacy(state, action));
}

export function createGame(options: CreateOptions): PamirState {
  return rules.createGame(options);
}

export function takeAiTurn(state: PamirState): PamirState {
  return isPrinted(state) ? takeAiTurnV2(state) : legacy.takeAiTurn(state);
}

/** One step of a computer seat (not Wakhan). Under the old rules it is a whole turn. */
export function aiStep(state: PamirState): PamirState {
  if (isPrinted(state)) return printedAiStep(state);
  const offer = state.wakhan?.ask;
  if (offer && state.players[offer.seat]!.ai) return apply(state, { type: 'answer-bribe', pay: Math.min(offer.amount, offer.purse) });
  return legacy.takeAiTurn(state);
}

export function actorSeat(state: PamirState): number | null {
  return isPrinted(state) ? rules.actorSeat(state) : legacy.actorSeat(state);
}

export function purchaseCost(state: PamirState, row: number, col: number, seat = state.active): number {
  return isPrinted(state) ? rules.purchaseCost(state, row, col, seat) : legacy.purchaseCost(state, row, col);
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

/** The old rules' own line for the player whose turn it is. */
export const legacyPromptLine = legacy.promptLine;

export {
  actionBlocker,
  armyDestinations,
  battleCap,
  battleSites,
  battleTargets,
  betrayTargets,
  blocksInPlay,
  buildCost,
  buildLimit,
  buildSpots,
  busy,
  cardName,
  cylindersInPlay,
  dominanceLeft,
  giftOptions,
  hasAbility,
  influence,
  isFavoredCard,
  lostBySwitching,
  pickKey,
  playBribe,
  previewSteps,
  purchaseBlocker,
  scoring,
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
