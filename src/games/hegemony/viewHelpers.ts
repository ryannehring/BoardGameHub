import type React from 'react';
import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import type { SetupWave } from '../../hub/useSetupChoreography';
import { HEGEMONY_CUTOUT_ASSETS } from './cutoutAssets';
import { GOOD_META, ROLE_META } from './data';
import type { HegemonyCard, Industry, MarketGoodType, RoleId, WorkerSkill } from './types';

export function getWorkerCutoutSprite(owner: 'working' | 'middle', skill: WorkerSkill): string {
  if (owner === 'working') {
    return skill === 'unskilled'
      ? HEGEMONY_CUTOUT_ASSETS.workers.workingUnskilled
      : HEGEMONY_CUTOUT_ASSETS.workers.workingSkilled;
  }
  return skill === 'unskilled'
    ? HEGEMONY_CUTOUT_ASSETS.workers.middleUnskilled
    : HEGEMONY_CUTOUT_ASSETS.workers.middleSkilled;
}

export const GAME_ID = 'hegemony';

export const ROLES_FOR_COUNT: Record<2 | 3 | 4, RoleId[]> = {
  2: ['working', 'capitalist'],
  3: ['working', 'middle', 'capitalist'],
  4: ['working', 'middle', 'capitalist', 'state'],
};

export const ALL_INDUSTRIES: Industry[] = ['agriculture', 'luxury', 'healthcare', 'education', 'media'];
export const MARKET_GOODS: MarketGoodType[] = ['food', 'luxury', 'health', 'education'];
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Small uppercase label over a group of desktop console buttons. */
export const CONSOLE_LABEL: React.CSSProperties = { fontSize: 10, fontWeight: 800, color: '#cbd5e1', marginBottom: 4 };

export const HEGEMONY_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Preparing Nation Board & Politics Table…', delayMs: 0 },
  { id: 'policies', label: 'Setting Starting Policies & Class Boards…', delayMs: 360 },
  { id: 'economy', label: 'Opening Companies, Public Services & Markets…', delayMs: 920 },
  { id: 'hand', label: 'Dealing Action Cards & Opening Hand…', delayMs: 1520 },
];

export function getCardEffectBadges(card: HegemonyCard): string[] {
  const badges: string[] = [];
  for (const eff of card.effects) {
    switch (eff.kind) {
      case 'gain_money':
        badges.push(`+${eff.amount ?? 0}₻`);
        break;
      case 'tax_subsidy':
        badges.push(`+${eff.amount ?? 0}₻ Cap`);
        break;
      case 'gain_influence':
        badges.push(`+${eff.amount ?? 1}🟣`);
        break;
      case 'gain_vp':
        badges.push(`+${eff.amount ?? 1} VP`);
        break;
      case 'gain_good': {
        const g = eff.good ?? 'food';
        badges.push(`+${eff.amount ?? 1} ${GOOD_META[g].short}`);
        break;
      }
      case 'gain_prosperity':
        badges.push(`+${eff.amount ?? 1} Prosp`);
        break;
      case 'gain_legitimacy':
        badges.push(
          eff.targetRole && eff.targetRole !== 'state'
            ? `+${eff.amount ?? 1} ${ROLE_META[eff.targetRole].shortName}`
            : `+${eff.amount ?? 1} All Legit`
        );
        break;
      case 'add_voting_cubes':
        badges.push(`+${eff.amount ?? 3} Cubes`);
        break;
      case 'spawn_worker':
        badges.push(`+${eff.amount ?? 1} Worker`);
        break;
      case 'install_machinery':
        badges.push('Machinery');
        break;
      case 'build_coop_farm':
        badges.push('Co-op Farm');
        break;
      case 'strike_wave':
        badges.push('Strike');
        break;
      case 'public_investment':
        badges.push(`+${eff.amount ?? 3} Public`);
        break;
      default:
        break;
    }
  }
  return badges;
}

export const HEGEMONY_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '7'], label: 'Select Action Card in your Hand' },
  { keys: ['P'], label: 'Peek Board during cutscene or Sell confirmation' },
  { keys: ['H'], label: 'Hide / Show Action Card Hand dock' },
  { keys: ['L'], label: 'Toggle Chronicle Log drawer' },
  { keys: ['G'], label: 'Open Rules & Official Player Aids' },
  { keys: ['C'], label: 'Toggle Action Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals or zoomed reference sheets' },
];

export interface HegClashEvent {
  id: number;
  title: string;
  subtitle: string;
  role: RoleId;
  badge: string;
  round: number;
}
