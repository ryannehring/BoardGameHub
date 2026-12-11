import type { AllyType, Chip, FactionId, Player, RegionId, Reward } from './types';
import { WW_CUTOUT_ASSETS } from './wwCutoutAssets';

const BASE = '/assets/wonderlands-war';

export const TABLETOP_BG_ART = WW_CUTOUT_ASSETS.tabletopBg;
export const MADNESS_SHARD_ART = WW_CUTOUT_ASSETS.tokens.madnessShard;
export const CASTLE_TOWER_ART = WW_CUTOUT_ASSETS.tokens.castleTower;
export const POISON_CUP_ART = WW_CUTOUT_ASSETS.tokens.poisonCup;

export const BOARD_ART = `${BASE}/board/main-board.webp`;
export const TEA_TABLE_ART = `${BASE}/board/tea-table.webp`;
export const TEA_CLOTH_BOARD_ART = `${BASE}/board/tea-cloth-board.webp`;
export const WONDERLAND_MAP_CANVAS_ART = `${BASE}/board/wonderland-map-canvas.webp`;

export const REGION_ART: Record<RegionId, string> = {
  'red-keep': `${BASE}/regions/red-keep.webp`,
  tulgey: `${BASE}/regions/tulgey.webp`,
  meadow: `${BASE}/regions/meadow.webp`,
  pool: `${BASE}/regions/pool.webp`,
  witzend: `${BASE}/regions/witzend.webp`,
};

export const FACTION_BOARD_ART: Record<FactionId, string> = {
  alice: `${BASE}/factions/board-alice.webp`,
  hatter: `${BASE}/factions/board-hatter.webp`,
  queen: `${BASE}/factions/board-queen.webp`,
  jabberwock: `${BASE}/factions/board-jabberwock.webp`,
  cheshire: `${BASE}/factions/board-cheshire.webp`,
};

export const FACTION_FIG_ART: Record<FactionId, string> = {
  alice: `${BASE}/factions/fig-alice.webp`,
  hatter: `${BASE}/factions/fig-hatter.webp`,
  queen: `${BASE}/factions/fig-queen.webp`,
  jabberwock: `${BASE}/factions/fig-jabberwock.webp`,
  cheshire: `${BASE}/factions/fig-cheshire.webp`,
};

export const FACTION_CARD_ART: Record<FactionId, string> = {
  alice: `${BASE}/factions/card-alice.webp`,
  hatter: `${BASE}/factions/card-hatter.webp`,
  queen: `${BASE}/factions/card-queen.webp`,
  jabberwock: `${BASE}/factions/card-jabberwock.webp`,
  cheshire: `${BASE}/factions/card-cheshire.webp`,
};

export const WONDER_ART: Record<string, string> = {
  walrus: `${BASE}/wonders/art-walrus.webp`,
  gryphon: `${BASE}/wonders/art-gryphon.webp`,
  hare: `${BASE}/wonders/art-hare.webp`,
  dodo: `${BASE}/wonders/art-dodo.webp`,
  rabbit: `${BASE}/wonders/art-rabbit.webp`,
  carpenter: `${BASE}/wonders/art-carpenter.webp`,
  dormouse: `${BASE}/wonders/art-dormouse.webp`,
  lizard: `${BASE}/wonders/art-lizard.webp`,
};

export const WONDER_FIG_ART: Record<string, string> = {
  walrus: `${BASE}/wonders/fig-walrus.webp`,
  gryphon: `${BASE}/wonders/fig-gryphon.webp`,
  hare: `${BASE}/wonders/fig-hare.webp`,
  dodo: `${BASE}/wonders/fig-dodo.webp`,
  rabbit: `${BASE}/wonders/fig-rabbit.webp`,
  carpenter: `${BASE}/wonders/fig-carpenter.webp`,
  dormouse: `${BASE}/wonders/fig-dormouse.webp`,
  lizard: `${BASE}/wonders/fig-lizard.webp`,
};

export const WONDER_BACK_ART = `${BASE}/wonders/card-back.webp`;

export const ALLY_CARD_ART: Record<AllyType | 'forge', string> = {
  soldier: `${BASE}/allies/soldier-a.webp`,
  flamingo: `${BASE}/allies/flamingo-a.webp`,
  rose: `${BASE}/allies/rose-a.webp`,
  rook: `${BASE}/allies/rook-a.webp`,
  creature: `${BASE}/allies/creature-a.webp`,
  forge: `${BASE}/allies/forge-a.webp`,
};

export const TEA_BACK_ART: Record<1 | 2 | 3, string> = {
  1: `${BASE}/cards/tea-r1-back.webp`,
  2: `${BASE}/cards/tea-r2-back.webp`,
  3: `${BASE}/cards/tea-r3-back.webp`,
};

export const QUEST_BACK_ART = `${BASE}/cards/quest-back.webp`;

export const SHIELD_ART = {
  ready: `${BASE}/chips/shield-intact.webp`,
  used: `${BASE}/chips/shield-broken.webp`,
};

export const STARTING_BATTLE_ART = WW_CUTOUT_ASSETS.tokens.battleMarker;
export const POISON_CHIP_ART = `${BASE}/chips/poison.webp`;
export const FORGE_CHIP_ART = `${BASE}/chips/forge.webp`;
export const MADNESS_CHIP_ART = {
  1: `${BASE}/chips/madness-1.webp`,
  2: `${BASE}/chips/madness-2.webp`,
};

export const REFERENCE_SHEETS = [
  { id: 'board', title: 'Main Game Board', subtitle: 'Tea Party Table, 5 Regions & Battle Track', image: BOARD_ART },
  { id: 'ally-a', title: 'Ally Set A Reference', subtitle: 'Card Soldiers, Flamingos, Creatures, Red Rooks & Roses', image: `${BASE}/reference/ally-set-a.webp` },
  { id: 'turn-tea', title: 'Tea Party Turn Guide', subtitle: 'Moving around the table & taking Tea Cards', image: `${BASE}/reference/turn-tea.webp` },
  { id: 'turn-war', title: 'War Phase Guide', subtitle: 'Wagers, Battle steps, Forge & Exhaustion', image: `${BASE}/reference/turn-war.webp` },
  { id: 'quick-1', title: 'Quick Reference — Tea & Icons', subtitle: 'Official Tabletop Simulator reference sheet (Front)', image: `${BASE}/reference/quick-ref-front.webp` },
  { id: 'quick-2', title: 'Quick Reference — Waging War', subtitle: 'Official Tabletop Simulator reference sheet (Back)', image: `${BASE}/reference/quick-ref-back.webp` },
] as const;

export function allyChipArt(ally: AllyType, tier: 'weak' | 'strong'): string {
  return `${BASE}/chips/${ally}-${tier}.webp`;
}

export function factionChipArt(faction: FactionId, strength: number): string {
  const tier = strength >= 3 ? 3 : strength === 2 ? 2 : 1;
  return `${BASE}/chips/${faction}-${tier}.webp`;
}

export function chipArt(chip: Chip, players: Player[], fallbackFaction?: FactionId): string {
  if (chip.kind === 'madness') {
    return chip.madness === 2 ? MADNESS_CHIP_ART[2] : MADNESS_CHIP_ART[1];
  }
  if (chip.kind === 'poison') return POISON_CHIP_ART;
  if (chip.kind === 'forge') return FORGE_CHIP_ART;
  if (chip.kind === 'ally' && chip.ally) {
    return allyChipArt(chip.ally, chip.tier === 'strong' ? 'strong' : 'weak');
  }
  if (chip.kind === 'wonder' || chip.kind === 'artifact') {
    const key = chip.wonderId && WONDER_ART[chip.wonderId] ? chip.wonderId : 'dormouse';
    return `${BASE}/chips/wonder-${key}.webp`;
  }
  const ownerFaction =
    (chip.owner != null ? players[chip.owner]?.faction : undefined) ?? fallbackFaction ?? 'alice';
  return factionChipArt(ownerFaction, chip.strength);
}

export function rewardIconArt(reward: Reward): string | null {
  switch (reward.kind) {
    case 'ally':
      return allyChipArt(reward.ally, reward.tier);
    case 'forge':
      return FORGE_CHIP_ART;
    case 'madness-out':
      return MADNESS_CHIP_ART[1];
    case 'wonder':
      return WONDER_BACK_ART;
    case 'quest':
    case 'quest-pick':
      return QUEST_BACK_ART;
    default:
      return null;
  }
}
