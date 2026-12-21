import type { SetupWave } from '../../hub/useSetupChoreography';
import { getBaseDef, getCardDef } from './data';
import type { ActiveBaseState, CardInstance, PendingPrompt } from './types';

export type SetupMode = 'ai' | 'local' | 'lan';
export type PileViewKind = 'my-discard' | 'my-deck' | 'opp-discard' | 'galaxy-discard' | 'exiled' | null;
export type LogFilter = 'all' | 'combat' | 'force' | 'base';

export interface CombatFeedback {
  id: number;
  text: string;
  tone: 'combat' | 'buy' | 'force';
  targetKey?: string;
}

export function getPromptSummary(prompt: PendingPrompt): string {
  switch (prompt.type) {
    case 'choose-base':
      return 'Deploy your next Planetary Base from the selection modal.';
    case 'discard-from-hand':
      return `Choose ${prompt.count} card${prompt.count > 1 ? 's' : ''} from your hand to discard.`;
    case 'choice-inquisitor':
      return `${prompt.cardName}: choose +${prompt.amount} Attack, +${prompt.amount} Resource, or +${prompt.amount} Force.`;
    case 'choice-res-or-repair':
      return `${prompt.cardName}: choose +${prompt.resourcesAmount} Resource or Repair ${prompt.repairAmount} damage.`;
    case 'opponent-choice':
      return `${prompt.cardName}: opponent must choose to discard 1 card or grant ${prompt.kind === 'b-wing' ? '+2 Attack' : '+1 Force'}.`;
    case 'exile-cards':
      return prompt.exactCount
        ? `Select ${prompt.exactCount} card to permanently Exile (or Cancel).`
        : `Select up to ${prompt.maxCount} card${prompt.maxCount > 1 ? 's' : ''} to permanently Exile (or Skip).`;
    case 'free-acquire':
      return `${prompt.sourceName}: choose an eligible Galaxy Row card for free.`;
    case 'coruscant-scry':
      return 'Coruscant Intelligence: choose 1 Galaxy Deck card to keep on top.';
    case 'reveal-galaxy-top':
      return `${prompt.sourceName}: revealed top card of the Galaxy Deck — review and confirm.`;
    case 'jerjerrod-scry':
      return 'Moff Jerjerrod: inspect the top card of the Galaxy Deck (swap if Force is with you).';
    case 'peek-opponent-hand':
      return `${prompt.sourceName}: inspect opponent's hand${prompt.canPlaceOnTop ? ' and place 1 card on top of their deck' : ''}.`;
    case 'recover-discard':
      return `${prompt.sourceName}: return an eligible card from your discard pile to hand.`;
    case 'destroy-capital-ship':
      return `${prompt.sourceName}: select a Capital Ship target to destroy immediately.`;
    case 'choose-damage-target':
      return `${prompt.sourceName}: choose enemy Base or Capital Ship to deal ${prompt.damage} damage.`;
    case 'jawa-buy-discard':
      return `${prompt.sourceName ?? 'Jawa Scavenger'}: exile to purchase an eligible card from Galaxy Discard.`;
    case 'exile-galaxy-row':
      return `${prompt.sourceName}: discard 1 card from the Galaxy Row to replace it.`;
    case 'tatooine-swap':
      return 'Tatooine: swap a Galaxy Row card with a Rebel card from Galaxy Discard (or Skip).';
    case 'pick':
      return `${prompt.title}: ${prompt.reason}`;
  }
}

export function computeShipDamagePreview(
  ship: CardInstance,
  attackVal: number,
  isManualSelection: boolean
): string {
  const def = getCardDef(ship.defId);
  const hp = def.hp ?? 3;
  const rem = Math.max(0, hp - ship.damage);
  if (attackVal >= rem) {
    const excess = attackVal - rem;
    if (isManualSelection && excess > 0) {
      return `DESTROY! (no spillover)`;
    }
    return `−${rem} → DESTROY!`;
  }
  return `−${attackVal} HP (${rem - attackVal} left)`;
}

export function computeBaseDamagePreview(
  attackVal: number,
  oppShips: CardInstance[],
  oppBase: ActiveBaseState | null,
  baseAttackedThisTurn: boolean
): string {
  if (!oppBase) return `${attackVal} Atk`;
  if (oppShips.length > 0) {
    return `Blocked by ${oppShips.length} Ship${oppShips.length > 1 ? 's' : ''}`;
  }
  const baseDef = getBaseDef(oppBase.defId);
  const baseRem = Math.max(0, baseDef.hp - oppBase.damage);
  const hothActive = baseDef.abilityId === 'hoth-shield' && !baseAttackedThisTurn;
  const dealt = hothActive ? Math.max(0, attackVal - 2) : attackVal;

  if (dealt >= baseRem) {
    return `−${dealt} → DESTROY BASE!`;
  }
  return hothActive
    ? `−${dealt} HP (Shield −2)`
    : `−${dealt} HP (${baseRem - dealt} left)`;
}

export const SWDB_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Preparing Galactic Arena…', delayMs: 0 },
  { id: 'bases', label: 'Deploying Starting Bases (Lothal & Dantooine)', delayMs: 260 },
  { id: 'tracks', label: 'Setting Balance of the Force & Outer Rim Pilots', delayMs: 680 },
  { id: 'galaxy', label: 'Dealing the 6-Card Galaxy Row…', delayMs: 1060 },
  { id: 'hand', label: 'Drawing 5-Card Opening Hand…', delayMs: 1680 },
];
