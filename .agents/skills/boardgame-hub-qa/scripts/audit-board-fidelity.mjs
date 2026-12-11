#!/usr/bin/env node
/**
 * BoardGameHub 17-Game Physical Board Materiality & Tactile Fidelity Audit
 *
 * Inspects every game under src/games/ to verify whether its primary playable board
 * resembles its real physical tabletop surface (woven silk cloth, 4K relief map,
 * feathered island, painted parchment/hex terrain, illustrated battlefield, etc.)
 * rather than generic dark CSS boxes or schematic vector divs.
 *
 * Usage:
 *   node .agents/skills/boardgame-hub-qa/scripts/audit-board-fidelity.mjs [--json]
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const GAMES_DIR = path.join(ROOT, 'src', 'games');
const PUBLIC_ASSETS = path.join(ROOT, 'public', 'assets');
const asJson = process.argv.includes('--json');

const ASSET_DIR_ALIAS = {
  'battle-of-hoth': 'hoth',
  'castles-of-burgundy': 'cob',
  'lost-ruins-of-arnak': 'arnak',
  'war-of-the-ring': 'wotr',
};

/**
 * Curated materiality baseline per game (combined with live filesystem + code checks).
 * Updated whenever a game's physical board surface is upgraded.
 */
const BOARD_PROFILES = {
  'pax-pamir': {
    tier: 1,
    material: 'Embroidered cream silk-linen cloth (`cloth-map-silk.webp`) + Persian floral border',
    liveBoardPattern: /clothMapSilk|cloth-map-silk\.webp/,
    piecePattern: /pp-silk-army-block|pp-porcelain-disc|pp-silk-road-block-img/,
    upgradeNote: 'Benchmark — silk cloth, stitched seams, physical blocks/roads/cylinders, porcelain ruler discs, woven VP & suit border tracks.',
  },
  'war-of-the-ring': {
    tier: 1,
    material: '4K directional-light 3D-relief Middle-earth map (`board-hd.webp`)',
    liveBoardPattern: /board-hd\.webp|boardHd/,
    piecePattern: /WotrMiniatures|drop-shadow/,
    upgradeNote: 'Benchmark — 4K relief map, border-traced SVG regions, sculpted miniatures & Region Inspector.',
  },
  rebirth: {
    tier: 1,
    material: 'Feathered Scotland & Ireland islands (`*-island.webp`) over dark Celtic Sea (`bg-celtic-sea.webp`)',
    liveBoardPattern: /island\.webp|scotland-island|ireland-island|mapImg/,
    piecePattern: /castle-|cathedral-|tower-|drop-shadow/,
    upgradeNote: 'Benchmark — organic feathered landmass, pointy-top hex frames, 3D castles/cathedrals, visual VP race track.',
  },
  'spirit-island': {
    tier: 1,
    material: 'Full-bleed organic archipelago canvas (`IslandMap.tsx`) over dark wood tabletop',
    liveBoardPattern: /IslandMap|MapTerrain/,
    piecePattern: /MapPieces|presence-disc|dahan|explorer/,
    upgradeNote: 'Benchmark — full-bleed island canvas, sculpted 3D Invader/Dahan/Blight/Presence sprites, Land Inspector.',
  },
  'lost-ruins-of-arnak': {
    tier: 1,
    material: 'Official painted jungle-temple parchment board (`board.webp`) with crisp SVG crops',
    liveBoardPattern: /board\.webp|ArnakBoard/,
    piecePattern: /BoardTargets|drop-shadow/,
    upgradeNote: 'Benchmark — full painted jungle parchment board, direct-click sites, visual research & expedition tracks.',
  },
  'castles-of-burgundy': {
    tier: 1,
    material: 'Carved wooden-bezel & parchment hex Estate Board (`EstateBoard.tsx`) + illustrated hex tiles',
    liveBoardPattern: /EstateBoard|cobRingWood/,
    piecePattern: /CobIcons|building_|drop-shadow/,
    upgradeNote: 'Benchmark — tactile wood/parchment hex estate boards, illustrated tiles, staged dice animations.',
  },
  'battle-of-hoth': {
    tier: 1,
    material: 'Illustrated snowy Hoth terrain hex board (`HothBoard.tsx`) + sculpted miniature meeples',
    liveBoardPattern: /HothBoard|hoth-hex/,
    piecePattern: /drop-shadow|<image/,
    upgradeNote: 'Benchmark — illustrated hex terrain crops, sculpted AT-AT / Snowspeeder / Trooper meeples.',
  },
  'toy-battle': {
    tier: 1,
    material: '8 illustrated thematic battlefield playboards (`board_battlefield.webp`, `board_castle.webp`, etc.)',
    liveBoardPattern: /board_|ToyBattleBoard/,
    piecePattern: /drop-shadow|<image/,
    upgradeNote: 'Benchmark — 8 painted thematic battlefields rendered directly beneath sculpted toy tokens.',
  },
  'puerto-rico': {
    tier: 2,
    material: 'Illustrated city/plantation tiles & harbor header (`se_city_header.webp`, `se_island_terrain.webp`)',
    liveBoardPattern: /se_city_header|se_island_terrain|board_player_classic/,
    piecePattern: /PR_ASSETS|barrel|colonist|coin1/,
    upgradeNote: 'Upgrade city & island grids onto a warm carved colonial wood/parchment player mat with deeper 3D piece shadows.',
  },
  'tag-team': {
    tier: 2,
    material: 'Fighter boards + `arena-bg.webp` + popped-out animated Fight Arena Popup',
    liveBoardPattern: /arena-bg|boards\//,
    piecePattern: /portraitUrl|powerCube|drop-shadow/,
    upgradeNote: 'Paint a tactile stone/parchment tournament fighting-ring playmat under the main build/arena tabletop.',
  },
  'star-wars-deckbuilding': {
    tier: 2,
    material: 'Official Star Wars card/base art + Force Balance track over `bg-tabletop.webp`',
    liveBoardPattern: /bg-tabletop\.webp|baseImageUrl/,
    piecePattern: /cardImageUrl|drop-shadow/,
    upgradeNote: 'Add a brushed-beskar / starfield tactical command playmat with recessed Galaxy Row & Base card wells.',
  },
  'eternal-decks': {
    tier: 2,
    material: 'Illustrated field/eternal cards over `bg-tabletop.webp` (`board.webp` shown in setup/reference)',
    liveBoardPattern: /ED_ASSETS\.board|bg-tabletop\.webp/,
    piecePattern: /ED_ASSETS\.field|drop-shadow/,
    upgradeNote: 'Mount the 4 live playing lanes onto a woven/carved stone ritual altar board surface matching `board.webp`.',
  },
  drillers: {
    tier: 3,
    material: 'Flat vector SVG strata gradients (`MineBoardSvg.tsx`) — lacks painted cavern/rock board art',
    liveBoardPattern: /mine-board-hd\.webp|cavern-board\.webp|strata-board\.webp/i,
    piecePattern: /mech-|drop-shadow/,
    upgradeNote: 'PRIORITY: Paint a high-def subterranean geological strata & glowing crystal cavern board matching the physical CGE mine board, with sculpted 3D drill-mechs & crystal pickups resting directly on rock.',
  },
  'endeavor-deep-sea': {
    tier: 3,
    material: 'Dark CSS grid cards & connectors over `bg-tabletop.webp` — lacks painted ocean chart surface',
    liveBoardPattern: /ocean-chart|bathymetry-board|deep-sea-map/i,
    piecePattern: /SUB_ART|drop-shadow/,
    upgradeNote: 'PRIORITY: Paint a full bathymetric deep-sea nautical chart (Sunlight → Twilight → Midnight → Abyssal depth bands) so ocean tiles, 3D submersibles, and sonar tokens rest directly on an authentic ocean map.',
  },
  hegemony: {
    tier: 3,
    material: 'Dark UI dashboard panels (`board.webp` exists on disk but is ONLY shown inside a zoom modal)',
    liveBoardPattern: /heg-physical-board|board-canvas\.webp/i,
    piecePattern: /HEGEMONY_ASSETS|drop-shadow/,
    upgradeNote: 'PRIORITY: Replace dark dashboard boxes with an authentic engraved linen/parchment Political-Economy tabletop board (Company districts, Markets, State/Policy Agenda tracks) with 3D class worker tokens.',
  },
  'old-kings-crown': {
    tier: 3,
    material: 'Dark CSS region boxes (`board.webp` & `pboard_*.webp` exist on disk, not used as live map canvas)',
    liveBoardPattern: /kingdom-tapestry|vellum-map|okc-board-canvas/i,
    piecePattern: /OKC_CUTOUT_ASSETS|drop-shadow/,
    upgradeNote: 'PRIORITY: Paint a medieval illuminated vellum/tapestry Kingdom map (Highlands, Lowlands, Foothills, Castle & Council) with wax-seal influence tokens & carved faction heralds directly on parchment.',
  },
  'wonderlands-war': {
    tier: 3,
    material: 'Dark CSS Tea Party & Battle Region panels (`board/main-board.webp` & `tea-table.webp` exist on disk)',
    liveBoardPattern: /tea-cloth-board|wonderland-map-canvas/i,
    piecePattern: /FACTION_FIG_ART|drop-shadow/,
    upgradeNote: 'PRIORITY: Render an illustrated storybook embroidered Tea Party tablecloth & painted 5-region Wonderland map with porcelain tea spots, sculpted Wonderlandist miniatures, madness shards & castles on the board.',
  },
};

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else if (/\.(tsx?|css)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) acc.push(full);
  }
  return acc;
}

const games = fs
  .readdirSync(GAMES_DIR)
  .filter((name) => fs.statSync(path.join(GAMES_DIR, name)).isDirectory())
  .sort();

const results = games.map((game) => {
  const files = walk(path.join(GAMES_DIR, game));
  const combined = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const assetFolder = ASSET_DIR_ALIAS[game] ?? game;
  const assetPath = path.join(PUBLIC_ASSETS, assetFolder);
  const hasPlaymat =
    fs.existsSync(path.join(assetPath, 'bg-tabletop.webp')) ||
    fs.existsSync(path.join(assetPath, 'bg-celtic-sea.webp')) ||
    fs.existsSync(path.join(assetPath, 'arena-bg.webp'));
  const profile = BOARD_PROFILES[game] ?? {
    tier: 3,
    material: 'Unknown — needs review',
    liveBoardPattern: /$^/,
    piecePattern: /drop-shadow/,
    upgradeNote: 'Review board surface materiality.',
  };
  const liveBoardDetected = profile.liveBoardPattern.test(combined);
  const tactilePiecesDetected = profile.piecePattern.test(combined);
  const effectiveTier = profile.tier === 3 && liveBoardDetected ? 1 : profile.tier;
  return {
    game,
    tier: effectiveTier,
    hasPlaymat,
    liveBoardDetected,
    tactilePiecesDetected,
    material: profile.material,
    upgradeNote: profile.upgradeNote,
  };
});

if (asJson) {
  console.log(JSON.stringify(results, null, 2));
  process.exit(0);
}

const t1 = results.filter((r) => r.tier === 1);
const t2 = results.filter((r) => r.tier === 2);
const t3 = results.filter((r) => r.tier === 3);

console.log('# BoardGameHub 17-Game Physical Board Materiality & Tactile Fidelity Audit\n');
console.log('| Game | Tier | Playmat | Tactile Surface | 3D Pieces | Current Board Material |');
console.log('| :--- | :---: | :---: | :---: | :---: | :--- |');
for (const r of results) {
  const badge = r.tier === 1 ? '🟢 Tier 1' : r.tier === 2 ? '🟡 Tier 2' : '🔴 Tier 3';
  console.log(
    `| \`${r.game}\` | ${badge} | ${r.hasPlaymat ? '✅' : '❌'} | ${r.liveBoardDetected ? '✅' : '❌'} | ${r.tactilePiecesDetected ? '✅' : '❌'} | ${r.material} |`
  );
}
console.log(
  `\nSummary: ${t1.length}/17 Tier 1 (Authentic Tactile Board) | ${t2.length}/17 Tier 2 (Upgradeable Surface) | ${t3.length}/17 Tier 3 (CSS/Schematic — Priority Upgrades)`
);
console.log('\n## Priority Tier 3 Upgrade Targets:');
for (const r of t3) {
  console.log(`- ${r.game}: ${r.upgradeNote}`);
}
