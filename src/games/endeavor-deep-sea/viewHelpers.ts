import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import { generateRoomCode } from '../../hub/lanNetwork';
import type { SetupWave } from '../../hub/useSetupChoreography';
import { FACTIONS } from './data';
import type { FactionId, ScenarioDef } from './types';

export interface SeatConfig {
  name: string;
  faction: FactionId;
  ai: boolean;
}

export function defaultSeats(count: number, withAi = true): SeatConfig[] {
  return Array.from({ length: count }, (_, idx) => ({
    name: idx === 0 ? 'Captain 1' : withAi ? `Expedition AI ${idx}` : `Captain ${idx + 1}`,
    faction: FACTIONS[idx] ?? 'sharks',
    ai: withAi ? idx > 0 : false,
  }));
}

export function randomRoomCode(): string {
  return generateRoomCode('DS');
}

export function depthSummaryBadges(sc: ScenarioDef): { depth: number; count: number }[] {
  const counts: Record<number, number> = {};
  for (const sz of sc.startingZones) {
    counts[sz.depth] = (counts[sz.depth] ?? 0) + 1;
  }
  return Object.entries(counts)
    .map(([d, c]) => ({ depth: Number(d), count: c }))
    .sort((a, b) => a.depth - b.depth);
}

export const PHASE_STEPS: { id: 'recruit' | 'reassign' | 'activation'; label: string }[] = [
  { id: 'recruit', label: 'Recruit' },
  { id: 'reassign', label: 'Rest / Reassign' },
  { id: 'activation', label: 'Action' },
];

export const ENDEAVOR_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '4'], label: 'Switch Dock tab (Institute · Crew · Journals · Impact)' },
  { keys: ['P'], label: 'Peek Board during Deep Dive / Discovery cutscene' },
  { keys: ['L'], label: 'Toggle Expedition Log drawer' },
  { keys: ['G'], label: 'Open Scenario & Specialist Guide' },
  { keys: ['C'], label: 'Toggle Action Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals, log, or clear discovery selection' },
];

export interface EndeavorClashEvent {
  id: number;
  kind: 'dive' | 'discover' | 'journal';
  title: string;
  subtitle: string;
  playerName: string;
  faction: FactionId;
  zoneId: string;
}

export const ENDEAVOR_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Charting Modular Ocean Grid…', delayMs: 0 },
  { id: 'zones', label: 'Placing Depth Zones, Submersibles & Impact Board…', delayMs: 380 },
  { id: 'tray', label: 'Stocking Specialist Tray & Research Journals…', delayMs: 960 },
  { id: 'crew', label: 'Assembling Institute Crew & Opening Discs…', delayMs: 1540 },
];
