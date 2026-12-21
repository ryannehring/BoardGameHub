import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import type { SetupWave } from '../../hub/useSetupChoreography';
import type { FighterId, FighterRuntimeState } from './types';

export interface TagTeamAppProps {
  initialRoomCode: string | null;
  onBackHome: () => void;
}

export const OFFICIAL_FIRST_P1: [FighterId, FighterId] = ['joan', 'ching-shih'];
export const OFFICIAL_FIRST_P2: [FighterId, FighterId] = ['bodvar', 'wong-fei-hung'];

export const TAG_TEAM_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Preparing Fighting Ring Arena…', delayMs: 0 },
  { id: 'fighters', label: 'Entering Tag Team Fighters…', delayMs: 320 },
  { id: 'decks', label: 'Dealing Starting Fight Decks…', delayMs: 920 },
  { id: 'stage', label: 'Ready for Round 1 Clash!', delayMs: 1480 },
];

export function isFighterKnockedOut(f: FighterRuntimeState, shownHp: number): boolean {
  if (f.aflameTokens >= 5) return true;
  // Excalibur is never KO'd: it Breaks instead (Arthur's Legacy).
  if (f.fighterId === 'excalibur') return false;
  if (f.fighterId === 'the-fey-folk' && f.feySprites) {
    return f.feySprites[0] <= 0 && f.feySprites[1] <= 0 && f.feySprites[2] <= 0;
  }
  return shownHp <= 0;
}

export const TAG_TEAM_HOTKEYS: HotkeySpec[] = [
  { keys: ['Space', 'Enter'], label: 'Resolve next Fighter Clash / Enter Build Step' },
  { keys: ['1', '–', '3'], label: 'Select Build card option (during Build Step)' },
  { keys: ['1', '–', '3'], label: 'Choose where Merlin’s Tree marker moves (Arthur’s Legacy)' },
  { keys: ['A'], label: 'Toggle Auto-Fight playback' },
  { keys: ['P'], label: 'Peek Board during Fighter Clash cutscene' },
  { keys: ['L'], label: 'Toggle Combat Log drawer' },
  { keys: ['G'], label: 'Open Rules & Icon Legend' },
  { keys: ['C'], label: 'Toggle Combat Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals, drawers, or clear Build selection' },
];
