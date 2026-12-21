import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import type { SetupWave } from '../../hub/useSetupChoreography';

export const SETUP_WAVES: readonly SetupWave[] = [
  { id: 'boards', label: 'Unrolling linen quilt boards…', delayMs: 0 },
  { id: 'time', label: 'Placing 5 leather patches on spiral track…', delayMs: 260 },
  { id: 'market', label: 'Arranging 33 fabric patches around Neutral Spool…', delayMs: 540 },
];

export const PATCHWORK_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '2', '3'], label: 'Select Patch #1, #2, or #3 from market' },
  { keys: ['A'], label: 'Advance ahead of opponent & collect buttons' },
  { keys: ['R'], label: 'Rotate selected patch 90° clockwise (or Right-Click)' },
  { keys: ['F'], label: 'Flip / mirror selected patch horizontally' },
  { keys: ['Arrows'], label: 'Move placement cursor on your 9×9 quilt' },
  { keys: ['Enter'], label: 'Stitch selected patch or 1×1 leather patch' },
  { keys: ['Esc'], label: 'Cancel placement or close dialog / drawer' },
  { keys: ['P'], label: 'Peek Board during a cutscene pop-up' },
  { keys: ['G'], label: 'Open Rules, Track & 33-Patch Catalog' },
  { keys: ['L'], label: 'Toggle Chronicle log drawer' },
  { keys: ['?'], label: 'Show Keyboard Hotkeys guide' },
];

export type SetupMode = 'vs-ai' | 'local-2p' | 'lan' | 'ai-vs-ai';
