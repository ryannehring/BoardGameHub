import type { Badge, DieFace, LeaderId, Side, TerrainKind, UnitKind } from './hothEngine';

const BASE = '/assets/hoth';

const UNIT_MAX_RENDERED: Record<UnitKind, number> = {
  atat: 1,
  artillery: 1,
  probe: 2,
  echo: 4,
  speeder: 4,
  snowtrooper: 4,
};

/**
 * Returns the 3D-rendered Workshop 3467779810 miniature WebP sprite matching the exact unit & remaining figure count!
 */
export function getHothUnitMiniImage(kind: UnitKind, figures: number): string {
  const maxAvail = UNIT_MAX_RENDERED[kind] ?? 1;
  const clamped = Math.max(1, Math.min(maxAvail, Math.round(figures)));
  return `${BASE}/units/${kind}_${clamped}.webp`;
}

export const HOTH_TERRAIN_IMG: Partial<Record<TerrainKind, string>> = {
  crevasse: `${BASE}/terrain_crevasse.webp`,
  serac: `${BASE}/terrain_serac.webp`,
  rocks: `${BASE}/terrain_rocks.webp`,
  trench: `${BASE}/terrain_trench.webp`,
  ridge: `${BASE}/terrain_ridge.webp`,
  wreckage: `${BASE}/terrain_wreckage.webp`,
  building: `${BASE}/terrain_building.webp`,
};

export const HOTH_STRUCT_IMG: Record<'ion' | 'shield', string> = {
  ion: `${BASE}/struct_ion.webp`,
  shield: `${BASE}/struct_shield.webp`,
};

export const HOTH_EMBLEM_IMG: Record<Side, string> = {
  rebel: `${BASE}/emblem_rebel.webp`,
  empire: `${BASE}/emblem_empire.webp`,
};

export const HOTH_BADGE_IMG: Record<Badge, string> = {
  scout: `${BASE}/badge_scout.webp`,
  elite: `${BASE}/badge_elite.webp`,
  shock: `${BASE}/badge_shock.webp`,
  eweb: `${BASE}/badge_eweb.webp`,
};

export const HOTH_DIE_FACE_IMG: Record<DieFace, string> = {
  infantry: `${BASE}/die_infantry.webp`,
  vehicle: `${BASE}/die_heavy.webp`,
  blast: `${BASE}/die_star.webp`,
  retreat: `${BASE}/die_retreat.webp`,
  miss: `${BASE}/die_miss.webp`,
};

export const HOTH_LEADER_IMG: Record<LeaderId, string> = {
  leia: `${BASE}/leaders/leia.webp`,
  luke: `${BASE}/leaders/luke.webp`,
  han: `${BASE}/leaders/han.webp`,
  piett: `${BASE}/leaders/piett.webp`,
  vader: `${BASE}/leaders/vader.webp`,
  veers: `${BASE}/leaders/veers.webp`,
};

export const HOTH_MEDAL_IMG = `${BASE}/token_medal.webp`;
export const HOTH_REF_TERRAIN_IMG = `${BASE}/ref_terrain.webp`;
export const HOTH_REF_UNITS_IMG = `${BASE}/ref_units.webp`;

/**
 * Resolves the official Workshop 3467779810 card WebP for any command or campaign card ID.
 */
export function getHothCardImage(side: Side, cardId: string): string {
  const prefix = side === 'rebel' ? 'reb' : 'imp';
  return `${BASE}/cards/${prefix}_${cardId}.webp`;
}

export const TERRAIN_RULES_SHORT: Record<TerrainKind, string> = {
  open: 'Open Snowfield — No movement or combat modifiers.',
  ridge: 'Ice Ridge — Attacking uphill reduces attack dice by 1; blocks Line of Sight.',
  rocks: 'Rocky Outcrop — Must stop on entry; -1 attack die vs Infantry, -2 vs Vehicles; blocks LOS.',
  crevasse: 'Glacial Crevasse — Impassable to ground units (Snowspeeders & Probes may fly over).',
  serac: 'Ice Serac — Impassable terrain; blocks Line of Sight.',
  trench: 'Rebel Trench — Must stop on entry; -1 attack die vs Infantry, -2 vs Vehicles.',
  building: 'Echo Base Bunker — Must stop on entry; cannot attack on entry turn; strong cover; blocks LOS.',
  wreckage: 'Downed Wreckage — Must stop on entry; cannot attack on entry turn; strong cover; blocks LOS.',
};
