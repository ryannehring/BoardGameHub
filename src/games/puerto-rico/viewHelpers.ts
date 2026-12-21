import React from 'react';
import { Anchor, Building2, Compass, Crown, Users } from 'lucide-react';
import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import type { SetupWave } from '../../hub/useSetupChoreography';

export const PR_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '7'], label: 'Choose available Role card (during Role Selection)' },
  { keys: ['P'], label: 'Peek Board during Shipping / Building cutscene' },
  { keys: ['L'], label: 'Toggle Action Chronicle drawer' },
  { keys: ['G'], label: 'Open Building & Role Guide' },
  { keys: ['C'], label: 'Toggle Action Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals or Chronicle drawer' },
];

/** Phone layout: the table is split into five zones behind a tab strip. */
export type PrPhoneTab = 'roles' | 'market' | 'port' | 'island' | 'players';

export const PR_PHONE_TABS: readonly { id: PrPhoneTab; label: string; icon: React.ReactNode }[] = [
  { id: 'roles', label: 'Roles', icon: React.createElement(Crown, { size: 15 }) },
  { id: 'market', label: 'Build', icon: React.createElement(Building2, { size: 15 }) },
  { id: 'port', label: 'Port', icon: React.createElement(Anchor, { size: 15 }) },
  { id: 'island', label: 'Island', icon: React.createElement(Compass, { size: 15 }) },
  { id: 'players', label: 'Players', icon: React.createElement(Users, { size: 15 }) },
];

export interface PrClashEvent {
  id: number;
  title: string;
  subtitle: string;
  playerName: string;
  vp: number;
  doubloons: number;
  badge: string;
  targetName: string;
  centerSecondary: string;
  imgUrl: string;
}

export const PR_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Charting Caribbean Harbor & Supplies…', delayMs: 0 },
  { id: 'roles', label: 'Dealing Governor Role Cards…', delayMs: 360 },
  { id: 'harbor', label: 'Berthing Cargo Ships, Trading House & Plantations…', delayMs: 920 },
  { id: 'estate', label: 'Opening Building Market & Governor Estates…', delayMs: 1520 },
];
