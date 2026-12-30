import type { AllyType, Chip, FactionId, RegionId, Reward } from './types';
import { WW_CUTOUT_ASSETS } from './wwCutoutAssets';

const BASE = '/assets/wonderlands-war';

export const COVER_ART = '/assets/hub/cover-wonderlands-war.webp';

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
  { id: 'board', title: 'The board', image: BOARD_ART },
  { id: 'ally-a', title: 'The ally chips', image: `${BASE}/reference/ally-set-a.webp` },
  { id: 'turn-tea', title: 'The tea party', image: `${BASE}/reference/turn-tea.webp` },
  { id: 'turn-war', title: 'The war', image: `${BASE}/reference/turn-war.webp` },
  { id: 'quick-1', title: 'Signs', image: `${BASE}/reference/quick-ref-front.webp` },
  { id: 'quick-2', title: 'A battle', image: `${BASE}/reference/quick-ref-back.webp` },
] as const;

export function allyChipArt(ally: AllyType, tier: 'weak' | 'strong'): string {
  return `${BASE}/chips/${ally}-${tier}.webp`;
}

export function factionChipArt(faction: FactionId, strength: number): string {
  const tier = strength >= 3 ? 3 : strength === 2 ? 2 : 1;
  return `${BASE}/chips/${faction}-${tier}.webp`;
}

export function chipArt(chip: Chip, faction: FactionId): string {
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
  return factionChipArt(faction, chip.strength);
}

const ALLIES: AllyType[] = ['soldier', 'flamingo', 'rose', 'rook', 'creature'];

/** Loaded before they are needed, or the first chip out of a bag flies as an empty circle. */
export const picturesAhead = (factions: readonly FactionId[]): string[] => [
  ...factions.flatMap((faction) => [1, 2, 3].map((strength) => factionChipArt(faction, strength))),
  ...ALLIES.flatMap((ally) => [allyChipArt(ally, 'weak'), allyChipArt(ally, 'strong')]),
  ...Object.values(MADNESS_CHIP_ART), POISON_CHIP_ART, FORGE_CHIP_ART, CASTLE_TOWER_ART,
];

/** The picture of what a cup gives. Supporters, skills and leaders have a sign instead. */
export function rewardArt(reward: Reward): string | null {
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
    case 'castle':
      return CASTLE_TOWER_ART;
    case 'shards':
      return MADNESS_SHARD_ART;
    default:
      return null;
  }
}

/** One to three crystals on a violet die: the shard die has no other faces. */
const shardFace = (spots: readonly (readonly [number, number])[]): string => `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60"><rect x="1.5" y="1.5" width="57" height="57" rx="11" fill="#3a1750" stroke="#e2b9ff" stroke-width="3"/>${
    spots.map(([x, y]) => `<path d="M${x} ${y - 11}l7 8-7 14-7-14z" fill="#e3a6ff" stroke="#fff" stroke-width="1.2"/>`).join('')}</svg>`,
)}`;
export const SHARD_FACES: Record<'1' | '2' | '3', string> = {
  1: shardFace([[30, 30]]),
  2: shardFace([[19, 30], [41, 30]]),
  3: shardFace([[30, 18], [18, 40], [42, 40]]),
};
