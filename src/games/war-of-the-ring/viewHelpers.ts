import type { SetupWave } from '../../hub/useSetupChoreography';
import { COMPANIONS, MINIONS } from './mapData';
import type { CompanionId, MinionId, NationId } from './types';
import type { CharacterMove } from './wotrEngine';
import type { MoverId, SummonId } from './wotrMovers';

export type SetupMode = 'ai' | 'local' | 'lan';

export type ZoomModalTarget =
  | { kind: 'event'; cardId: string }
  | { kind: 'companion'; id: CompanionId }
  | { kind: 'minion'; id: MinionId }
  | { kind: 'ring_bearers' }
  | null;

export type MapActionMode =
  | { type: 'declare_fellowship' }
  | { type: 'separate_companion'; dieId: string; companionId: CompanionId }
  | { type: 'move_army'; dieId: string; fromRegionId: string | null }
  /**
   * Planning a Character die, which moves any or all of your characters, each once. `plan` holds the moves chosen
   * so far; regionId marks a clicked region where more than one character is still free to move.
   */
  | { type: 'pick_mover'; dieId: string; regionId: string | null; plan: CharacterMove[] }
  /** Choosing where `charId` goes: the move joins the plan, which is spent in one go. */
  | { type: 'move_character'; dieId: string; fromRegionId: string; charId: MoverId; plan: CharacterMove[] }
  | { type: 'summon'; dieId: string; who: SummonId }
  | { type: 'muster'; dieId: string; nation: NationId; unitType: 'regular' | 'elite' | 'leader'; firstRegionId: string | null }
  | null;

export const NO_PLAN: CharacterMove[] = [];
export const moverIcon = (id: MoverId) => (id === 'nazgul' ? '🦇' : id in MINIONS ? '🔥' : '🧭');
export const countWord = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const planLabel = (plan: CharacterMove[]) => `Move ${countWord(plan.length, 'character')}`;

export const summonName = (who: SummonId) =>
  who in MINIONS ? MINIONS[who as MinionId].name : COMPANIONS[who as CompanionId].name;

export const WOTR_SETUP_WAVES: readonly SetupWave[] = [
  {
    id: 'board',
    label: 'Unrolling the Middle-earth 105-Region Map…',
    delayMs: 0,
  },
  {
    id: 'tracks',
    label: 'Setting Political Track, Fellowship & Hunt Box…',
    delayMs: 440,
  },
  {
    id: 'dice',
    label: 'Preparing Action Dice Pools & Elven Rings…',
    delayMs: 980,
  },
  {
    id: 'hands',
    label: 'Dealing Opening Character & Strategy Hands…',
    delayMs: 1560,
  },
];
