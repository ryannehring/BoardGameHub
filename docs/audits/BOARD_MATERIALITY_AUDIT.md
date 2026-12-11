# BoardGameHub — 17-Game Physical Board Materiality & Tactile Fidelity Audit

> **Standard (Codified in `AGENTS.md`, `tool.md`, `boardgame-hub-design`, and `boardgame-hub-assets`)**:
> Every game's primary playable board should look and feel like its real physical tabletop counterpart—e.g., **Pax Pamir 2E's embroidered cream silk-linen cloth map** (`cloth-map-silk.webp`), **War of the Ring's 4K directional-light 3D-relief map** (`board-hd.webp`), or **Rebirth's feathered coastal island** (`scotland-island.webp` over `bg-celtic-sea.webp`)—with **text-free high-def material art**, **exact programmatic SVG borders/hexes**, **physical 3D cutout pieces casting soft tabletop drop shadows** (`pointer-events: none` on piece clusters), **border/margin-integrated visual tracks**, and **click-to-inspect Space/Region Miniatures Pop-ups**.

Audit script: `node .agents/skills/boardgame-hub-qa/scripts/audit-board-fidelity.mjs`

---

## Executive Summary (17 Games)

- **🟢 Tier 1 — Authentic Tactile Physical Board (8 / 17)**: Ships museum-grade physical material art / relief / illustrated battlefield surface with physical 3D pieces directly on the board.
- **🟡 Tier 2 — Thematic Surface Present, Upgradeable Materiality (4 / 17)**: Uses illustrated cards/tiles/playmats cleanly, but can be elevated with bespoke tactile playmat/board wells and deeper 3D tabletop presence.
- **🔴 Tier 3 — CSS Box / Schematic Board — Highest-Priority Upgrades (5 / 17)**: Currently renders its main playable map/board as dark CSS panels or flat vector SVG gradients instead of an authentic painted physical board surface.

---

## Full 17-Game Audit Matrix

| Game | Tier | Current Live Board Surface | Existing Board Art on Disk | Recommended Tactile Upgrade |
| :--- | :---: | :--- | :--- | :--- |
| **`pax-pamir`** | 🟢 Tier 1 | Embroidered cream silk-linen cloth (`cloth-map-silk.webp`), 6 curved SVG regions, stitched charcoal seams, physical army/road blocks, porcelain ruler discs (`token-ruler.webp`), woven border VP & Favored Suit tracks | `cloth-map-silk.webp`, `market-board.webp`, `bg-tabletop.webp` | **Benchmark** — Reference model for textile/cloth board materiality. |
| **`war-of-the-ring`** | 🟢 Tier 1 | 4K directional-light 3D-relief Middle-earth map (`board-hd.webp`), border-traced SVG contours, sculpted miniatures, Region Inspector | `board-hd.webp`, `bg-tabletop.webp` | **Benchmark** — Reference model for 4K 3D-relief cartographic boards. |
| **`rebirth`** | 🟢 Tier 1 | Feathered Scotland/Ireland islands floating over painted Celtic Sea (`bg-celtic-sea.webp`), pointy-top SVG hexes, 3D castles/cathedrals, visual VP race track | `scotland-island.webp`, `ireland-island.webp`, `bg-celtic-sea.webp` | **Benchmark** — Reference model for feathered organic island boards. |
| **`spirit-island`** | 🟢 Tier 1 | Full-bleed organic archipelago canvas (`IslandMap.tsx`) over dark tabletop, sculpted Dahan/Invader/Blight/Presence sprites, Land Inspector | `bg-tabletop.webp`, `tokens/*.webp` | **Benchmark** — Reference model for full-bleed island map & HUD. |
| **`lost-ruins-of-arnak`** | 🟢 Tier 1 | Official painted jungle-temple parchment board (`board.webp`) via crisp SVG crops (`ArnakBoard.tsx`), glowing sites & expedition pieces | `board.webp`, `player-board-*.webp`, `bg-tabletop.webp` | **Benchmark** — Reference model for cropped official board art. |
| **`castles-of-burgundy`** | 🟢 Tier 1 | Carved wooden-bezel & parchment SVG hex Estate Boards (`EstateBoard.tsx`) with illustrated hex tiles & staged dice choreography | `bg-tabletop.webp`, `building_*.webp` | **Benchmark** — Reference model for deluxe hex estate boards. |
| **`battle-of-hoth`** | 🟢 Tier 1 | Illustrated snowy Hoth terrain hex map (`HothBoard.tsx`) with sculpted AT-AT / Snowspeeder / Trooper meeples | `bg-tabletop.webp`, terrain & unit sprites | **Benchmark** — Reference model for wargame hex boards & miniatures. |
| **`toy-battle`** | 🟢 Tier 1 | 8 distinct painted battlefield playboards (`board_battlefield.webp`, `board_castle.webp`, `board_volcano.webp`, etc.) directly under sculpted tokens | 8× `board_*.webp`, `bg-tabletop.webp` | **Benchmark** — Reference model for multi-map illustrated battleboards. |
| **`puerto-rico`** | 🟡 Tier 2 | Illustrated buildings/plantations & `se_city_header.webp` over `bg-tabletop.webp` | `board_player_classic.webp`, `board_buildings_classic.webp`, `se_island_terrain.webp` | Mount the City & Island tile grids onto a warm carved colonial wood & aged parchment mat with deeper 3D barrel/colonist shadows. |
| **`tag-team`** | 🟡 Tier 2 | Fighter boards + `arena-bg.webp` + popped-out animated Fight Arena Popup | `arena-bg.webp`, `boards/*.webp` | Paint a custom parchment/stone tournament ring playmat beneath the live Build/Fight tabletop zones. |
| **`star-wars-deckbuilding`** | 🟡 Tier 2 | Official Star Wars base/card art + Force Balance track over `bg-tabletop.webp` | `bg-tabletop.webp`, `bases/*.webp`, `cards/*.webp` | Add a recessed brushed-beskar / tactical star-chart command mat with stitched Galaxy Row & Base card wells. |
| **`eternal-decks`** | 🟡 Tier 2 | Illustrated field & eternal cards on 4 dark CSS lanes over `bg-tabletop.webp` | `board.webp`, `bg-tabletop.webp`, `fields/*.webp` | Float a carved stone / woven ritual altar playmat (`altar-board.webp`) behind the 4 live playing lanes with recessed card niches. |
| **`drillers`** | 🔴 Tier 3 | Flat SVG gradient strata (`MineBoardSvg.tsx`) with solid fills | `bg-tabletop.webp`, `mechs/*.webp`, `cards/*.webp` | **Priority Upgrade**: Paint a high-def text-free **subterranean cavern & geological rock-strata board** (`mine-board-hd.webp`, inspired by the physical CGE mine board) with textured rock depths, glowing ore/crystal veins, recessed tunnel slots, and 3D drill-mech shadows. |
| **`endeavor-deep-sea`** | 🔴 Tier 3 | Dark CSS zone cards & SVG connectors over `bg-tabletop.webp` | `bg-tabletop.webp`, `boards/mission-*.webp`, `zones/*.webp` | **Priority Upgrade**: Paint a **bathymetric deep-ocean nautical chart** (`ocean-chart-hd.webp`) with authentic depth bands (Sunlight → Twilight → Midnight → Abyssal trench contours & compass lines) so illustrated ocean tiles, 3D submersibles, and sonar tokens sit directly on the chart. |
| **`hegemony`** | 🔴 Tier 3 | Dark UI dashboard cards (`board.webp` exists on disk but is ONLY used inside a zoom modal!) | `board.webp`, `mat-*.webp`, `bg-tabletop.webp` | **Priority Upgrade**: Replace dark dashboard boxes with an **engraved parchment & linen Political-Economy tabletop board** (`economy-board-linen.webp`) featuring physical Company districts, Market stalls, woven Policy Agenda tracks, and 3D class worker cubes/tokens. |
| **`old-kings-crown`** | 🔴 Tier 3 | Dark CSS region cards (`board.webp` & `pboard_*.webp` exist on disk, not rendered as live map) | `board.webp`, `pboard_*.webp`, `bg-tabletop.webp` | **Priority Upgrade**: Paint an **illuminated medieval vellum/tapestry Kingdom Map** (`kingdom-map-vellum.webp`) with ornate gold-leaf borders, organic Highlands / Lowlands / Foothills zones, wax-seal influence tokens, and physical herald card slots resting directly on parchment. |
| **`wonderlands-war`** | 🔴 Tier 3 | Dark CSS Tea Party & 5 Battle Region panels (`board/main-board.webp` & `tea-table.webp` exist on disk) | `board/main-board.webp`, `board/tea-table.webp`, `bg-tabletop.webp` | **Priority Upgrade**: Paint an **embroidered storybook Tea Party tablecloth** (`tea-table-cloth.webp`) with porcelain place settings + an **illustrated 5-region Wonderland cloth/parchment map** (`wonderland-map-hd.webp`) with sculpted Wonderlandist miniatures, castles, and madness shards resting directly on the art. |

---

## Recommended Rollout Waves (Tier 3 → Tier 1)

1. **Wave A — Physical Map Games**: `wonderlands-war` (Embroidered Tea Party Tablecloth + Painted 5-Region Wonderland Map) & `old-kings-crown` (Illuminated Medieval Vellum Kingdom Map).
2. **Wave B — Spatial / Exploration Boards**: `drillers` (Painted Subterranean Cavern & Geological Strata Board) & `endeavor-deep-sea` (Bathymetric Deep-Ocean Nautical Chart).
3. **Wave C — Economic & Tableau Mats**: `hegemony` (Engraved Linen Political-Economy Tabletop Board) + Tier 2 polish (`eternal-decks`, `puerto-rico`, `star-wars-deckbuilding`, `tag-team`).
