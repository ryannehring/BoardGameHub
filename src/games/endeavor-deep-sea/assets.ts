import type { FactionId, ScenarioDef } from './types';

const BASE = '/assets/endeavor-deep-sea';

export const PLAYER_BOARD_ART: Record<FactionId, string> = {
  sharks: `${BASE}/boards/player-sharks.webp`,
  rangers: `${BASE}/boards/player-rangers.webp`,
  clearwater: `${BASE}/boards/player-clearwater.webp`,
  octopus: `${BASE}/boards/player-octopus.webp`,
};

export const SCENARIO_ART: Record<ScenarioDef['id'], string> = {
  'mission-1': `${BASE}/boards/mission-1.webp`,
  'mission-2': `${BASE}/boards/mission-2.webp`,
  'mission-3': `${BASE}/boards/mission-3.webp`,
  'mission-4': `${BASE}/boards/mission-4.webp`,
  'mission-5': `${BASE}/boards/mission-5.webp`,
  'mission-6': `${BASE}/boards/mission-6.webp`,
  'mission-7': `${BASE}/boards/mission-7.webp`,
  'mission-8': `${BASE}/boards/mission-8.webp`,
  'mission-9': `${BASE}/boards/mission-9.webp`,
  'mission-10': `${BASE}/boards/mission-10.webp`,
};

/** Impact board part of the printed sheet, for the missions that show it as the board */
export function impactBoardArt(number: number): string {
  return `${BASE}/boards/impact-${number}.webp`;
}

export const SCORESHEET_ART = `${BASE}/boards/scoresheet.webp`;

export const SUB_ART: Record<FactionId, string> = {
  sharks: `${BASE}/tokens/sub-sharks.webp`,
  rangers: `${BASE}/tokens/sub-rangers.webp`,
  clearwater: `${BASE}/tokens/sub-clearwater.webp`,
  octopus: `${BASE}/tokens/sub-octopus.webp`,
};

export const DISC_ART: Record<FactionId, string> = {
  sharks: `${BASE}/tokens/disc-sharks.webp`,
  rangers: `${BASE}/tokens/disc-rangers.webp`,
  clearwater: `${BASE}/tokens/disc-clearwater.webp`,
  octopus: `${BASE}/tokens/disc-octopus.webp`,
};

export const IMPACT_ART: Record<FactionId, string> = {
  sharks: `${BASE}/tokens/impact-sharks.webp`,
  rangers: `${BASE}/tokens/impact-rangers.webp`,
  clearwater: `${BASE}/tokens/impact-clearwater.webp`,
  octopus: `${BASE}/tokens/impact-octopus.webp`,
};

export const WAVE_ART = `${BASE}/tokens/wave.webp`;
export const DIVE_BACK_ART = `${BASE}/tokens/dive-back.webp`;

export function diveTokenArt(tokenId: string): string {
  return `${BASE}/tokens/${tokenId}.webp`;
}

export function teamLeaderArt(faction: FactionId): string {
  return `${BASE}/specialists/leader-${faction}.webp`;
}

export function specialistArt(defId: string, senior: boolean, faction?: FactionId): string {
  if (defId === 'team-leader') {
    return teamLeaderArt(faction ?? 'sharks');
  }
  return `${BASE}/specialists/${defId}-${senior ? 'sr' : 'jr'}.webp`;
}

export function zoneArt(zoneId: string): string {
  return `${BASE}/zones/${zoneId.replace(/-printed$/, '')}.webp`;
}

export function zoneBackArt(depth: 1 | 2 | 3 | 4 | 5): string {
  return `${BASE}/zones/back-${depth}.webp`;
}

export function journalArt(journalId: string): string {
  return `${BASE}/journals/${journalId}.webp`;
}

export const ANCHOR_JOURNAL_BACK_ART = `${BASE}/journals/anchor-back.webp`;
export const JOURNAL_BACK_ART = `${BASE}/journals/journal-back.webp`;

export function bonusGoalArt(id: string): string {
  return `${BASE}/coop/${id}.webp`;
}

export function setbackArt(id: string): string {
  return `${BASE}/coop/${id}.webp`;
}
