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
  'blood-on-the-clocktower': {
    tier: 1,
    material: 'Illustrated Ravenswood Bluff Town Square circular board (`town-square-board.webp`) + 9 custom WebP role/shroud/ghost-vote tokens',
    liveBoardPattern: /town-square-board\.webp|townSquareBoard/,
    piecePattern: /token-townsfolk|token-shroud|drop-shadow/,
    upgradeNote: 'Upgraded — illustrated gothic town square board, wooden clock/shroud/ghost tokens, Grimoire storyteller table.',
  },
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
    tier: 1,
    material: 'Carved colonial wood & ivory harbor player mat (`island-mat-wood.webp`) + illustrated tiles',
    liveBoardPattern: /island-mat-wood\.webp/,
    piecePattern: /PR_ASSETS|barrel|colonist|coin1/,
    upgradeNote: 'Upgraded — carved mahogany & brass harbor mat framing the City & Island plantation grids.',
  },
  'tag-team': {
    tier: 1,
    material: 'Sandstone & vintage parchment fighting-ring playmat (`ring-mat-parchment.webp`) + popped-out Fight Arena',
    liveBoardPattern: /ring-mat-parchment\.webp/,
    piecePattern: /portraitUrl|powerCube|drop-shadow/,
    upgradeNote: 'Upgraded — crimson-and-gold tournament ring octagon playmat framing Build & Fight stages.',
  },
  'star-wars-deckbuilding': {
    tier: 1,
    material: 'Brushed-beskar & galactic star-chart command playmat (`command-mat-beskar.webp`) + official card/base art',
    liveBoardPattern: /command-mat-beskar\.webp/,
    piecePattern: /cardImageUrl|drop-shadow/,
    upgradeNote: 'Upgraded — metallic beskar tactical holotable mat framing Bases, Galaxy Row & Play Area.',
  },
  'eternal-decks': {
    tier: 1,
    material: 'Carved slate-sandstone & gold-leaf arcane ritual altar mat (`altar-board-stone.webp`) + illustrated field lanes',
    liveBoardPattern: /altar-board-stone\.webp/,
    piecePattern: /ED_ASSETS\.field|drop-shadow/,
    upgradeNote: 'Upgraded — carved obsidian-and-gold ritual altar mat beneath the live playing lanes.',
  },
  drillers: {
    tier: 1,
    material: 'Painted 7-layer subterranean geological strata & glowing crystal cavern mine board (`mine-board-hd.webp`)',
    liveBoardPattern: /mine-board-hd\.webp/i,
    piecePattern: /mech-|drop-shadow/,
    upgradeNote: 'Upgraded — riveted bronze frame & 7 painted subterranean rock strata from desert mesa to glowing magma bedrock.',
  },
  'endeavor-deep-sea': {
    tier: 1,
    material: 'Painted bathymetric deep-ocean nautical chart (`ocean-chart-hd.webp`) with brass compass border & depth zones',
    liveBoardPattern: /ocean-chart-hd\.webp/i,
    piecePattern: /SUB_ART|drop-shadow/,
    upgradeNote: 'Upgraded — Sunlight-to-Abyssal bathymetric ocean chart with compass rose & rhumb lines beneath the 5×5 ocean grid.',
  },
  hegemony: {
    tier: 1,
    material: 'Engraved neoclassical ivory linen-parchment Political-Economy board (`economy-board-linen.webp`)',
    liveBoardPattern: /economy-board-linen\.webp/i,
    piecePattern: /HEGEMONY_ASSETS|drop-shadow/,
    upgradeNote: 'Upgraded — Greek-key & gold laurel archival linen board framing Politics, Economy, Companies & Markets.',
  },
  'old-kings-crown': {
    tier: 1,
    material: 'Illuminated medieval vellum & gold-leaf Kingdom Map (`kingdom-map-vellum.webp`) with Celtic border',
    liveBoardPattern: /kingdom-map-vellum\.webp/i,
    piecePattern: /OKC_CUTOUT_ASSETS|drop-shadow/,
    upgradeNote: 'Upgraded — hand-tinted Highlands / Foothills / Lowlands vellum map with Celtic oak-leaf border beneath the 3 regions.',
  },
  'wonderlands-war': {
    tier: 1,
    material: 'Embroidered lace Tea Party tablecloth (`tea-cloth-board.webp`) + painted 5-region Wonderland map (`wonderland-map-canvas.webp`)',
    liveBoardPattern: /tea-cloth-board\.webp|wonderland-map-canvas\.webp/i,
    piecePattern: /FACTION_FIG_ART|drop-shadow/,
    upgradeNote: 'Upgraded — embroidered Victorian Tea Party damask cloth + storybook painted Wonderland cloth map.',
  },
  'brass-birmingham': {
    tier: 1,
    material: 'Painted 19th-century Victorian West Midlands cartographic parchment board (`board-midlands.webp`) with riveted brass border',
    liveBoardPattern: /board-midlands\.webp|boardMidlands/i,
    piecePattern: /BRASS_ASSETS|canal-barge|locomotive|feDropShadow/,
    upgradeNote: 'Benchmark — painted Victorian West Midlands map, 3D coal/iron/beer/barge/locomotive cutouts, riveted enamel industry plaques & City Inspector.',
  },
  patchwork: {
    tier: 1,
    material: 'Woven linen & carved walnut 9×9 quilt boards (`quilt-board-linen.webp`) + embroidered sage-felt 54-space spiral Time Board (`time-board-felt.webp`)',
    liveBoardPattern: /quilt-board-linen\.webp|time-board-felt\.webp|quiltBoardLinen|timeBoardFelt/i,
    piecePattern: /PATCHWORK_ASSETS|leather-patch|token-p1|feDropShadow|drop-shadow/,
    upgradeNote: 'Benchmark — woven linen 9×9 quilt boards, embroidered felt 54-space spiral track, 33 stitched fabric polyominoes & 3D wooden button/spool/leather cutouts.',
  },
  'fate-of-the-fellowship': {
    tier: 1,
    material: 'Painted 16:9 watercolor-and-parchment Middle-earth relief map (`board-middle-earth.webp`) with gilded Elven filigree border',
    liveBoardPattern: /board-middle-earth\.webp|FOTF_ASSETS\.board/i,
    piecePattern: /FOTF_ASSETS|feDropShadow|troop-gondor|shadow-troop/,
    upgradeNote: 'Benchmark — painted Middle-earth relief map, 3D sculpted troop/Nazgûl/Eye/token cutouts, 13 oil-painted hero medallions & Barad-dûr dice cutscenes.',
  },
  'feed-the-kraken': {
    tier: 1,
    material: 'Painted 17th-century antique nautical parchment & abyssal sea-chart board (`board-voyage-hd.webp`) with walnut/brass compass frame',
    liveBoardPattern: /board-voyage-hd\.webp|boardHd/i,
    piecePattern: /FTK_ASSETS|ship-instabil|drop-shadow|feDropShadow/,
    upgradeNote: 'Benchmark — painted nautical voyage chart, 3D wooden Instabil galleon & officer/pistol/Kraken cutouts, Jackbox TV + Phone controller mode.',
  },
  'hansa-teutonica': {
    tier: 1,
    material: 'Illuminated medieval Northern Germany parchment cartographic board (`board-hansa.webp`) with terracotta-ochre mosaic border',
    liveBoardPattern: /board-hansa\.webp|HANSA_ASSETS\.board/i,
    piecePattern: /HANSA_ASSETS|cube-red|disc-red|feDropShadow/,
    upgradeNote: 'Benchmark — 90° flat illuminated parchment map of 27 Hanseatic cities, sculpted 3D wooden Trader cubes & Merchant discs, gold wax Bonus Markers & interactive Writing Desk.',
  },
  'dune-imperium-uprising': {
    tier: 1,
    material: 'Carved brass-framed Arrakis desert parchment & stone-citadel strategy board (`board-arrakis.webp`)',
    liveBoardPattern: /board-arrakis\.webp|boardArrakis/i,
    piecePattern: /DIU_TOKEN_ASSETS|diuPieceShadow|drop-shadow/,
    upgradeNote: 'Benchmark — painted 16:9 Arrakis relief board, 4 house terraces, Shield Wall ridge, 12 Spy Observation Posts & sculpted 3D miniatures.',
  },
  cascadia: {
    tier: 1,
    material: 'Pacific Northwest dark playmat (`bg-tabletop.webp`) with real transparent Workshop habitat hex tiles & wooden wildlife discs',
    liveBoardPattern: /cascadia\/bg-tabletop\.webp/,
    piecePattern: /CASCADIA_ASSETS|drop-shadow|feDropShadow/,
    upgradeNote: 'Real Steam Workshop mod 2297447892 assets — 85 habitat tiles, 5 starters, 26 scoring cards, 6 tokens.',
  },
  'forest-shuffle': {
    tier: 1,
    material: 'Official Clearing board (`clearing-board.webp`) over forest playmat (`bg-tabletop.webp`) with real card art & peeking tucked dwellers',
    liveBoardPattern: /forest-shuffle\/bg-tabletop\.webp|clearing-board\.webp/,
    piecePattern: /FS_ASSETS|FOREST_CARD_MAP/,
    upgradeNote: 'Real Steam Workshop mod 3527256518 assets — Base + Alpine + Woodland Edge + Collector’s Caves.',
  },
  everdell: {
    tier: 1,
    material: 'Official illustrated Everdell Valley board (`base-board.webp`) & Ever Trees with real cards, Forest Locations & 2D resource tokens',
    liveBoardPattern: /everdell\/base-board\.webp|EV_ASSETS/,
    piecePattern: /EV_ASSETS|ev-meeple|drop-shadow/,
    upgradeNote: 'Real Steam Workshop mod 1929354615 assets — 128 cards, 11 Forest Locations, 20 Events, real resource crops.',
  },
  'magical-athlete': {
    tier: 1,
    material: 'Official CMYK / Angela Kirkwood folding U-track boards (`board-mild-mile.webp`, `board-wild-wilds.webp`, `board-twisty-twirl.webp`, `board-whirly-world.webp`) + 72 official cards & die-cut standees',
    liveBoardPattern: /board-mild-mile\.webp|MA_ASSETS\.boards/i,
    piecePattern: /MA_ASSETS|RacerArt|drop-shadow|feDropShadow/,
    upgradeNote: 'Official Steam Workshop 3571528259 assets — 4 tracks, 72 cards, 72 die-cut standees, 13 Twist cards, 8 point/trophy chips, Shared iPad/TV Board + Phone QR Controllers.',
  },
  'foamhead-derby': {
    tier: 1,
    material: 'Painted stadium turf board with a wooden frame (`track-wide.webp`, `track-phone.webp`) under a crowd of wooden pawns (`crowd.webp`) + foam mascot cutouts, race cards and betting slips',
    liveBoardPattern: /DERBY_ART\.track(Wide|Phone)|foamhead-derby\/track-/,
    piecePattern: /mascotArt|drop-shadow/,
    upgradeNote: 'Original art — text-free turf board measured to the pixel, mascots walk every space with soft shadows, tap a mascot to inspect it.',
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

console.log(`# BoardGameHub ${games.length}-Game Physical Board Materiality & Tactile Fidelity Audit\n`);
console.log('| Game | Tier | Playmat | Tactile Surface | 3D Pieces | Current Board Material |');
console.log('| :--- | :---: | :---: | :---: | :---: | :--- |');
for (const r of results) {
  const badge = r.tier === 1 ? '🟢 Tier 1' : r.tier === 2 ? '🟡 Tier 2' : '🔴 Tier 3';
  console.log(
    `| \`${r.game}\` | ${badge} | ${r.hasPlaymat ? '✅' : '❌'} | ${r.liveBoardDetected ? '✅' : '❌'} | ${r.tactilePiecesDetected ? '✅' : '❌'} | ${r.material} |`
  );
}
console.log(
  `\nSummary: ${t1.length}/${games.length} Tier 1 (Authentic Tactile Board) | ${t2.length}/${games.length} Tier 2 (Upgradeable Surface) | ${t3.length}/${games.length} Tier 3 (CSS/Schematic — Priority Upgrades)`
);
console.log('\n## Priority Tier 3 Upgrade Targets:');
for (const r of t3) {
  console.log(`- ${r.game}: ${r.upgradeNote}`);
}
