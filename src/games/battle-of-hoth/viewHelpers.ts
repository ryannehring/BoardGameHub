import type { CustomDieOutcome } from '../../hub/animations';
import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import type { SetupWave } from '../../hub/useSetupChoreography';
import {
  cardDef,
  SCENARIOS,
  type DieFace,
  type HothState,
  type RollRecord,
  type ScenarioId,
  type Side,
} from './hothEngine';

export interface HothAppProps {
  initialRoomCode: string | null;
  onBackHome: () => void;
}

export const HOTH_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Preparing Hoth Hex Battlefield…', delayMs: 0 },
  { id: 'units', label: 'Deploying Scenario Forces & Structures…', delayMs: 320 },
  { id: 'hud', label: 'Setting Flow Bar, Medals & Campaign Support…', delayMs: 920 },
  { id: 'hand', label: 'Dealing Opening Command Hand…', delayMs: 1520 },
];

export const ALL_HOTH_DIE_FACES: readonly DieFace[] = [
  'infantry',
  'vehicle',
  'blast',
  'retreat',
  'miss',
];

export interface EvaluatedHothDie {
  face: DieFace;
  outcome: CustomDieOutcome;
  badge: string;
  faceTitle: string;
  explanation: string;
}

export interface HothClashData {
  atkSide: Side;
  defSide: Side;
  atkImg: string;
  defImg: string;
  defMax: number;
  defBefore: number;
  defAfter: number;
}

export interface HothDockFanItem {
  uid: string;
  playable: boolean;
  blocked: boolean;
  selected: boolean;
  tag?: string;
  tagTone?: 'gold' | 'warn' | 'ice';
  onClick?: () => void;
}

export function evaluateHothRollDice(roll: RollRecord): EvaluatedHothDie[] {
  const lowerTarget = roll.targetName.toLowerCase();
  const isAtAt = lowerTarget.includes('at-at');
  const isStructure = lowerTarget.includes('ion') || lowerTarget.includes('shield');
  const isArtillery = lowerTarget.includes('artillery');
  const isInfantry =
    lowerTarget.includes('snowtrooper') || lowerTarget.includes('echo');
  const isVehicle =
    isAtAt || lowerTarget.includes('speeder') || lowerTarget.includes('probe');
  const ignoresRetreat = isAtAt || isStructure || isArtillery;

  const naturalHits = roll.faces.filter((f) => {
    if (f === 'blast') return true;
    if (f === 'infantry' && isInfantry) return true;
    if (f === 'vehicle' && isVehicle) return true;
    return false;
  }).length;

  const retreatsConvertedToHits =
    !ignoresRetreat && roll.retreats === 0 && roll.hits > naturalHits;
  const walkerDeflected = isAtAt && roll.hits === 0;

  return roll.faces.map((face) => {
    if (face === 'blast') {
      if (walkerDeflected) {
        return {
          face,
          outcome: 'miss',
          badge: 'ARMOR',
          faceTitle: 'Blast',
          explanation: `Blast bounced off ${roll.targetName}’s heavy armor!`,
        };
      }
      return {
        face,
        outcome: 'hit',
        badge: '💥 HIT!',
        faceTitle: 'Blast',
        explanation: `Blast scores 1 direct hit on ${roll.targetName}!`,
      };
    }

    if (face === 'infantry') {
      if (isInfantry) {
        return {
          face,
          outcome: 'hit',
          badge: '💥 HIT!',
          faceTitle: 'Infantry',
          explanation: `Infantry symbol matches ${roll.targetName} — 1 hit!`,
        };
      }
      return {
        face,
        outcome: 'miss',
        badge: 'NO MATCH',
        faceTitle: 'Infantry',
        explanation: `Infantry symbol does not damage ${roll.targetName}.`,
      };
    }

    if (face === 'vehicle') {
      if (isVehicle) {
        if (walkerDeflected) {
          return {
            face,
            outcome: 'miss',
            badge: 'NO BLAST',
            faceTitle: 'Armor',
            explanation: `Armor match needs a Blast confirmation to destroy ${roll.targetName}.`,
          };
        }
        return {
          face,
          outcome: 'hit',
          badge: '💥 HIT!',
          faceTitle: 'Armor',
          explanation: `Armor symbol matches ${roll.targetName} — 1 hit!`,
        };
      }
      return {
        face,
        outcome: 'miss',
        badge: 'NO MATCH',
        faceTitle: 'Armor',
        explanation: `Armor symbol does not damage ${roll.targetName}.`,
      };
    }

    if (face === 'retreat') {
      if (ignoresRetreat) {
        return {
          face,
          outcome: 'miss',
          badge: 'IGNORED',
          faceTitle: 'Retreat',
          explanation: `${roll.targetName} ignores Retreat flags!`,
        };
      }
      if (retreatsConvertedToHits) {
        return {
          face,
          outcome: 'hit',
          badge: '💥 HIT!',
          faceTitle: 'Retreat → Hit',
          explanation: `Card effect converts Retreat into 1 hit on ${roll.targetName}!`,
        };
      }
      return {
        face,
        outcome: 'retreat',
        badge: '↩ RETREAT',
        faceTitle: 'Retreat',
        explanation: `Forces ${roll.targetName} back 1 hex (or -1 figure if blocked)!`,
      };
    }

    return {
      face,
      outcome: 'miss',
      badge: '✕ MISS',
      faceTitle: 'Miss',
      explanation: `Shot missed wide of ${roll.targetName}.`,
    };
  });
}

export const HOTH_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '9'], label: 'Play / select Command Card from hand' },
  { keys: ['H'], label: 'Raise or tuck Command Card Hand' },
  { keys: ['E', 'Enter'], label: 'Lock Orders · Proceed to Attacks · End Turn' },
  { keys: ['P'], label: 'Peek Board during Battle Clash cutscene' },
  { keys: ['L'], label: 'Toggle Mission Overview & Battle Log' },
  { keys: ['G'], label: 'Toggle Unit & Terrain Help Card' },
  { keys: ['C'], label: 'Toggle Combat Cutscenes ON / OFF' },
  { keys: ['Ctrl+Z'], label: 'Undo last non-rolling tactical step' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals, popovers, or clear selection' },
];

export const HOTH_TV_HOTKEYS: HotkeySpec[] = [
  { keys: ['Q'], label: 'Show the join code' },
  { keys: ['F'], label: 'Full screen' },
  { keys: ['V'], label: 'Combat cutscenes on or off' },
  { keys: ['P'], label: 'Look at the board during a cutscene' },
  { keys: ['G'], label: 'Rules and unit charts' },
  { keys: ['?'], label: 'This list' },
];

export function isScenarioId(value: unknown): value is ScenarioId {
  return typeof value === 'string' && SCENARIOS.some((scenario) => scenario.id === value);
}

export function rollSnapshotSig(s: HothState): string {
  const r = s.lastRoll;
  const rPart = r
    ? `${r.rollId ?? ''}|${r.attackerId}|${r.targetId}|${r.faces.join(',')}|${r.hits}|${r.retreats}`
    : '';
  return `${rPart}#${s.attacked.length}#${s.strike?.struck.length ?? 0}`;
}

/**
 * Returns true if transitioning from `prev` to `next` involved no dice rolls,
 * no RNG / card draws, no turn handoff, and no game ending — safe to undo!
 */
export function isReversibleTransition(prev: HothState, next: HothState): boolean {
  if (next.winner !== null) return false;
  if (next.turn !== prev.turn || next.active !== prev.active) return false;
  if (prev.phase === 'ridge-discard' || next.phase === 'ridge-discard') return false;
  if (next.rngSeed !== prev.rngSeed) return false;
  if (next.diceQueue.length !== prev.diceQueue.length) return false;
  if (
    next.players[0].deck.length !== prev.players[0].deck.length ||
    next.players[1].deck.length !== prev.players[1].deck.length
  ) {
    return false;
  }
  if (rollSnapshotSig(next) !== rollSnapshotSig(prev)) return false;
  return true;
}

export function campaignReady(state: HothState, uid: string): boolean {
  const kind = cardDef(uid).campaign;
  if (!kind || state.aim) return false;
  if (kind === 'special-orders') {
    return state.phase === 'play' && state.players[state.active].discard.length > 0;
  }
  if (kind === 'reserve') return state.phase === 'play';
  if (kind === 'air-support') {
    return state.phase === 'play' || state.phase === 'move' || state.phase === 'battle';
  }
  if (kind === 'desperate') {
    return state.phase === 'play' || state.phase === 'move' || state.phase === 'battle';
  }
  if (kind === 'combat-experience' || kind === 'reroll') {
    return state.phase === 'move' || state.phase === 'battle';
  }
  if (kind === 'scout') return state.phase === 'order';
  if (kind === 'incursion' || kind === 'rout') return state.phase === 'battle';
  if (state.phase !== 'battle' || !state.lastRoll || state.lastRoll.retreats <= 0) return false;
  return state.units.some((unit) => unit.id === state.lastRoll?.targetId && unit.figures > 0);
}
