import type React from 'react';
import { generateRoomCode } from '../../hub/lanNetwork';
import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import type { SetupWave } from '../../hub/useSetupChoreography';
import { FACTION_NAME, REGION_NAME, rewardLabel, wonderById } from './data';
import { actorSeat, moveDir, promptLine } from './engine';
import type { Action, FactionId, RegionId, TeaCard, TrackId, WonderState } from './types';
import type { HelpTarget } from './WonderlandHelpCard';

export const FACTIONS: FactionId[] = ['alice', 'hatter', 'queen', 'jabberwock', 'cheshire'];

export const WONDERLAND_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Unfolding Wonderland Storybook Table…', delayMs: 0 },
  { id: 'regions', label: 'Revealing 5 Battle Regions & VP Tiles…', delayMs: 380 },
  { id: 'tea', label: 'Setting the Tea Party Table & Wonderlandian Market…', delayMs: 940 },
  { id: 'hand', label: 'Dealing Faction Leaders, Secret Quests & War Bags…', delayMs: 1520 },
];

export const ROMAN_ROUND: Record<number, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
};

export const TRACK_LABEL: Record<TrackId, string> = {
  leader: 'Leader track',
  supporters: 'Supporter track',
  castle: 'Castle track',
};

export interface SeatRow {
  name: string;
  faction: FactionId;
  ai: boolean;
}

export interface BattleFx {
  chipId: string | null;
  seat: number;
  label: string;
  tone: 'good' | 'mad' | 'bust' | 'forge';
  bustSeat: number | null;
}

export interface HandItem {
  id: string;
  kind: 'leader' | 'quest' | 'wonder';
  title: string;
  subtitle: string;
  badge?: string;
  badgeTone?: 'good' | 'gold' | 'muted';
  image: string;
  accent?: string;
  detail1?: string;
  detail2?: string;
  helpTarget: HelpTarget;
}

export function freshRows(count: number, aiOthers = true): SeatRow[] {
  return Array.from({ length: count }, (_, index) => ({
    name: index === 0 ? 'Player 1' : aiOthers ? `Bot ${index}` : `Player ${index + 1}`,
    faction: FACTIONS[index] ?? 'alice',
    ai: aiOthers ? index > 0 : false,
  }));
}

export function spot(index: number, count: number): React.CSSProperties {
  const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
  return {
    left: `${50 + Math.cos(angle) * 43.2}%`,
    top: `${50 + Math.sin(angle) * 40.5}%`,
  };
}

/** Grid cell (0-4, 0-4) of a cup on the phone layout: the 16 cups walk the rim of a 5x5 square, clockwise from top centre. */
export function ringCell(index: number): { col: number; row: number } {
  const i = (index + 2) % 16;
  if (i < 5) return { col: i, row: 0 };
  if (i < 9) return { col: 4, row: i - 4 };
  if (i < 13) return { col: 12 - i, row: 4 };
  return { col: 0, row: 16 - i };
}

export function ringPlateStyle(index: number): React.CSSProperties {
  const { col, row } = ringCell(index);
  return { gridColumn: col + 1, gridRow: row + 1 };
}

/** Leaders stand just inside the rim, beside their cup, so they never hide its rewards. */
export function ringStandeeStyle(index: number): React.CSSProperties {
  const { col, row } = ringCell(index);
  const x = col === 0 ? 1.28 : col === 4 ? 3.72 : col + 0.5;
  const y = row === 0 ? 1.72 : row === 4 ? 3.94 : row + 0.85;
  return { left: `${x * 20}%`, top: `${y * 20}%` };
}

/** Prompts are written for a mouse; on touch the boards sit above the prompt dock and nothing hovers. */
export function touchWords(text: string, touch: boolean): string {
  if (!touch) return text;
  return text
    .replace(/Hover and pick/g, 'Pick')
    .replace(/\bClick\b/g, 'Tap')
    .replace(/\bclick\b/g, 'tap')
    .replace(/ in the Market below/g, '')
    .replace(/ below\b/g, '');
}

export type PhoneTab = 'table' | 'hand' | 'players';

export function phasePillInfo(phase: WonderState['phase']): { group: 'tea' | 'war' | 'end'; label: string } {
  if (phase === 'tea') return { group: 'tea', label: 'Tea Party · Draft' };
  if (phase === 'venture') return { group: 'tea', label: 'Tea Party · Venture' };
  if (phase === 'wager') return { group: 'war', label: 'War · Wagers' };
  if (phase === 'battle') return { group: 'war', label: 'War · Battle' };
  if (phase === 'award') return { group: 'war', label: 'War · Spoils' };
  if (phase === 'forge') return { group: 'war', label: 'War · Forge' };
  return { group: 'end', label: 'Final Scores' };
}

export function contextualPrompt(game: WonderState, picked: number | null): string {
  const pending = game.pending;
  const active = game.players[game.active];
  const battleRegion = game.battle ? REGION_NAME[game.battle.region] : REGION_NAME[game.token];

  if (game.phase === 'game-over') return 'The war for Wonderland is decided. Review the final scores below.';
  if (pending?.kind === 'poison') {
    return 'Jabberwock Power: Click any glowing Tea Cup on the table to poison it.';
  }
  if (pending?.kind === 'supporters') {
    return pending.split
      ? `Deploy ${pending.left} Supporter${pending.left === 1 ? '' : 's'} — click glowing Regions (you may split your drop).`
      : `Deploy ${pending.left} Supporter${pending.left === 1 ? '' : 's'} — click any glowing Region below.`;
  }
  if (pending?.kind === 'figure') {
    const wName = wonderById(pending.wonderId)?.name ?? 'Wonderlandian';
    return `Deploy ${wName} — click any glowing Region below to place this standee.`;
  }
  if (pending?.kind === 'castle') {
    return 'Build a Castle — click a glowing Region where you do not yet hold a Castle.';
  }
  if (pending?.kind === 'unlock') return 'House Secret: Choose a Leader Table Upgrade to unlock.';
  if (pending?.kind === 'wonder') return 'Recruit a Wonderlandian — click any glowing Wonder Card in the Market below.';
  if (pending?.kind === 'quest') return 'Errand Choice: Hover and pick 1 Secret Quest Card to keep.';
  if (pending?.kind === 'ally') return 'Supply empty for that ally — choose another Ally Chip of the same tier.';
  if (pending?.kind === 'cheshire') return 'Cheshire Cat: The Shard Die rolled 2 or 3 — hand 1 Shard to a rival, or keep them.';
  const actor = actorSeat(game);
  const actingPlayer = actor != null ? game.players[actor] : null;
  if (actingPlayer?.ai) {
    return `${actingPlayer.name} (${FACTION_NAME[actingPlayer.faction]}) is taking their turn…`;
  }
  if (pending?.kind === 'shield') {
    return pending.chip.kind === 'poison'
      ? 'Poison Chip Drawn! Spend your Faction Shield to return it to your bag?'
      : 'Madness Chip Drawn! Spend your Faction Shield to return it to your bag?';
  }
  if (pending?.kind === 'soldier') return 'Card Soldier Drawn! Double its strength, or return an exhausted chip to your bag.';
  if (pending?.kind === 'award') return `Victory in ${battleRegion}! Claim Region VP or Build a Castle.`;
  if (pending?.kind === 'forge') return 'Forge Upgrade: Select an active chip, then choose a Leader track or ★ Star Slot (+4 VP).';
  if (game.phase === 'venture') {
    return `${active?.name ?? 'Leader'} has 4 Tea Cards! Click a glowing Region below to deploy your Leader.`;
  }
  if (game.phase === 'wager') {
    return `Wager on ${battleRegion}: Bet on which fighter will win this battle.`;
  }
  if (game.phase === 'battle') {
    return `Battle in ${battleRegion}: Draw a Chip from your War Bag, or Halt before 4 Madness busts you!`;
  }
  if (game.phase === 'tea') {
    const pickedCard = picked != null ? game.plates[picked]?.card : null;
    if (pickedCard) {
      return `Selected "${pickedCard.label}" — click "Draft This Cup" to confirm, or pick another glowing cup.`;
    }
    const dir = active && moveDir(active.faction) === -1 ? 'counter-clockwise' : 'clockwise';
    return `Move ${active?.name ?? 'your Leader'} ${dir} around the Tea Party table & draft a glowing cup.`;
  }
  return promptLine(game);
}

export function randomRoomCode(): string {
  return generateRoomCode('WW');
}

export const WONDERLAND_HOTKEYS: HotkeySpec[] = [
  { keys: ['D'], label: 'Draw Chip from War Bag (during Battle)' },
  { keys: ['H'], label: 'Halt & Lock Strength (during Battle)' },
  { keys: ['P'], label: 'Peek Board during Battle Clash cutscene' },
  { keys: ['L'], label: 'Toggle Chronicle Log drawer' },
  { keys: ['G'], label: 'Open Faction, Chip & Rules Guide' },
  { keys: ['C'], label: 'Toggle Combat Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals, drawers, or clear card pick' },
];

export interface WonderClashEvent {
  id: number;
  kind: 'bust' | 'battle-win' | 'battle-tie';
  region: RegionId;
  title: string;
  subtitle: string;
  leftSeat: number;
  rightSeat: number;
  leftStrength: number;
  rightStrength: number;
  leftMadness: number;
  rightMadness: number;
  bustedSeat: number | null;
  winnerSeat: number | null;
}

export function chooseRegion(game: WonderState, region: RegionId, splitCount: number, act: (action: Action) => void) {
  if (game.closed === region) return;
  const pending = game.pending;
  if (pending?.kind === 'supporters') {
    act({ type: 'supporters', region, count: pending.split ? splitCount : pending.left });
    return;
  }
  if (pending?.kind === 'figure') act({ type: 'figure', region });
  else if (pending?.kind === 'castle') act({ type: 'castle', region });
  else if (game.phase === 'venture' && !pending) act({ type: 'leader', region });
}

export function describe(card: TeaCard): string {
  const parts = card.fixed.map(rewardLabel);
  if (card.choice) {
    parts.push(
      `Or choose: ${card.choice[0].map(rewardLabel).join(', ')} / ${card.choice[1].map(rewardLabel).join(', ')}`
    );
  }
  if (card.corrupt) parts.push(`Shards also grant ${card.corrupt.map(rewardLabel).join(', ')}`);
  return parts.join('. ');
}
