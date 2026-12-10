# 17-Game Audit: Organic Environment-Integrated Boards, Visual Tracks, Combat Cutscenes Toggle & Keyboard Hotkeys

Audited against the updated [tool.md](../../tool.md) (§1.6–§1.8) and [COMBAT_CUTSCENES_AND_HOTKEYS.md](../playbooks/COMBAT_CUTSCENES_AND_HOTKEYS.md) standards.

## Repo-Wide Summary (After Wave 1 Rebirth & Wave 2 Combat Trio)

| Standard | Passing | Partial | Needs Upgrade |
| :--- | :---: | :---: | :---: |
| **Organic Environment-Integrated Board (No Boxy Frame)** | 5 / 17 | 4 / 17 | 8 / 17 |
| **Visual VP / Metric Tracks (CoB / Arnak Style) & Clean HUD** | 5 / 17 | 5 / 17 | 7 / 17 |
| **Dynamic Camera (Zoom / Pan) & Space Inspector** | 3 / 17 | 4 / 17 | 10 / 17 |
| **Combat / Damage / Action Cutscene Pop-up + `Peek Board`** | 4 / 17 | 1 / 17 | 12 / 17 |
| **`Cutscenes: ON / OFF` Settings Toggle (`useCutscenesPreference`)** | 4 / 17 | 0 / 17 | 13 / 17 |
| **Keyboard-First Hotkeys (`1–9`, `Arrows`/`Tab`, `Enter`, `P`, `L`, `G`, `?`)** | 4 / 17 | 1 / 17 | 12 / 17 |

---

## Per-Game Scorecard (All 17 Games)

| # | Game | Organic Board & Environment | Visual Tracks & Toggleable Tips | Cutscene Pop-up & `Peek` | `Cutscenes` Toggle | Hotkeys | Priority Upgrades |
| :-: | :--- | :--- | :--- | :--- | :-: | :--- | :--- |
| 1 | **Rebirth** (`rebirth`) | ✅ **Gold Standard** (Feathered `scotland-island.webp` & `ireland-island.webp` over painted `bg-celtic-sea.webp` + pointy-top SVG hexes) | ✅ CoB/Arnak VP Race Track, sculpted piece counters, supply bars, `Tips & Scoring (G)` | ✅ Castle/Cathedral/Tower/Settlement/Mission Cutscene + `Peek Board` | ✅ | ✅ `Arrows`/`Tab`, `Enter`, `1–8`, `I`, `H`, `M`, `L`, `G`, `P`, `C`, `R`, `+/-`/`0`, `?`, `Esc` | **Wave 1 Complete & Live-Verified** |
| 2 | **War of the Ring** (`war-of-the-ring`) | ✅ **Gold Standard** (Feathered 4K 3D-relief `board-hd.webp` over `bg-tabletop.webp` + border-traced SVG + Region Miniatures Pop-up) | ✅ Compact top HUD + edge Politics/Heroes drawers | ✅ Animated Battle Arena + `RollingDie` + `Peek Board` | ✅ | ✅ `1–9`, `P`, `H`, `L`, `C`, `+/-`/`0`, `?`, `Esc` | **Wave 2A Complete & Live-Verified** |
| 3 | **Star Wars: Deckbuilding** (`star-wars-deckbuilding`) | ✅ Full-screen dark galactic tabletop (`bg-tabletop.webp`) + floating fanned hand | ✅ Force Track & Base HP visual meters | ✅ **2-Card Attack & Damage Clash Cutscene** + HP bar + Hoth Shield + `Peek Board` | ✅ | ✅ `1–9`, `A`, `E`, `P`, `H`, `L`, `C`, `?`, `Esc` | **Wave 2B Complete & Live-Verified** |
| 4 | **Spirit Island** (`spirit-island`) | ✅ **Gold Standard** (Organic SVG islands floating over `bg-tabletop.webp` + 8 sculpted sprites + Land Inspector) | ✅ Corner medallion hubs + Fear/Terror/Blight visual tracks | ✅ **Land Damage / Ravage / Dahan Counterattack Cutscene** + sculpted sprites + `Peek Board` | ✅ | ✅ `1–4`, `[`/`]`, `H`, `B`, `U`, `A`, `L`, `C`, `P`, `V`, `K`, `M`, `S`, `Space`/`Enter`, `?`, `Esc` | **Wave 2C Complete & Live-Verified** |
| 5 | **Castles of Burgundy** (`castles-of-burgundy`) | ✅ Organic hexagonal SVG estate boards + floating depot islands | ✅ **Exemplar** visual VP & turn-order track + Icon Guide | 🟡 Staged dice-to-board animation | ❌ | `Esc`, `Space` | Add Estate Completion / Sale Cutscene + `Cutscenes ON/OFF` + `1–2` dice / `Arrows` hexes / `Enter` / `?` |
| 6 | **Lost Ruins of Arnak** (`lost-ruins-of-arnak`) | 🟡 Rectangular `2000×2815` board crop (needs feathered jungle environment frame + `Ctrl+Scroll` zoom) | ✅ **Exemplar** Research Temple & Moon Staff visual tracks | ❌ Guardian defeats inline | ❌ | `Esc`, `Space` | Feather board into jungle temple tabletop, add `Ctrl+Scroll` zoom, Guardian Battle Cutscene + `Cutscenes ON/OFF` + `1–9`/`E`/`?` |
| 7 | **Battle of Hoth** (`battle-of-hoth`) | ✅ Scalable SVG snow-hex battlefield + 18 sculpted unit miniatures + floating hand | 🟡 Medal & Command HUD | 🟡 Sequential `RollingCustomDie` bar (no modal / no `Peek`) | ❌ | `Esc` only | Feather snowfield edges into Hoth glacier playmat, add Battle Clash Cutscene + `Peek Board` + `Cutscenes ON/OFF` + hotkeys |
| 8 | **Endeavor: Deep Sea** (`endeavor-deep-sea`) | ✅ Modular organic ocean zones over deep-sea tabletop + 31 cutouts | ✅ Visual Attribute & Impact tracks | ❌ Dive/Discovery inline | ❌ | `Esc`, `Enter` | Add Dive Discovery Cutscene + `Cutscenes ON/OFF` + `1–9`/`T`/`L`/`?` |
| 9 | **Old King's Crown** (`old-kings-crown`) | ⚠️ Boxy rectangular `2200×2262` kingdom board + player mat rectangles | 🟡 Influence & Crown counters | ❌ Kingdom Clash inline | ❌ | `Enter`, `Space` | Extract organic realm landmass over parchment/velvet tabletop, add **Kingdom Clash Cutscene** + `Peek Board` + `Cutscenes ON/OFF` + hotkeys |
| 10 | **Pax Pamir (2E)** (`pax-pamir`) | 🟡 Organic SVG Afghanistan map + rectangular `1400×693` market mat | 🟡 Dominance & Coalition blocks | ❌ Dominance Check / Battle inline | ❌ | `Enter`, `Space` | Integrate silk-carpet Afghan tabletop cleanly, add **Dominance Check & Battle Cutscene** + `Peek Board` + `Cutscenes ON/OFF` + hotkeys |
| 11 | **Toy Battle** (`toy-battle`) | ⚠️ Boxy `720×1201` scanned terrain rectangles + separate medal strip | 🟡 Medal strip | ❌ Troop clash / HQ capture inline | ❌ | `D`, `Esc`, `Enter` | Extract organic battlefield silhouettes over toy-box tabletop, replace separate medal strip with CoB-style visual VP bar, add Clash Cutscene + `Cutscenes ON/OFF` + hotkeys |
| 12 | **Tag Team** (`tag-team`) | ⚠️ Rectangular `720×1473` fighter boards | 🟡 Health / Power meters | ❌ Clash resolves in lane | ❌ | `Esc`, `Enter` | Frame fighter arena over glowing fighting-stage tabletop, add **Fighter Clash Cutscene** + `Cutscenes ON/OFF` + hotkeys |
| 13 | **Wonderland's War** (`wonderlands-war`) | ⚠️ Boxy `1400×850` faction mats + region boxes | 🟡 Madness & Quest counters | ❌ Wonderland battles inline | ❌ | `Esc`, `Enter` | Build organic Wonderland region islands over tea-party tabletop, add **Wonderland Battle Cutscene** + `Peek Board` + `Cutscenes ON/OFF` + hotkeys |
| 14 | **Drillers** (`drillers`) | ✅ Custom painted 26 cards + stratified mine visual shafts | 🟡 Ore & Credit tracks | ❌ Deep drill / gem strike inline | ❌ | `Esc`, `Space` | Integrate subterranean cavern shaft borders organically, add Drill Strike Cutscene + `Cutscenes ON/OFF` + `1–9`/`E`/`?` |
| 15 | **Hegemony** (`hegemony`) | ⚠️ Boxy `1200×1800` rectangular city/economy board | 🟡 Class Prosperity & Policy matrix | ❌ Election / Strike / Bill vote inline | ❌ | None | Remaster/integrate city board over civic wood tabletop, add Election/Policy Cutscene + `Cutscenes ON/OFF` + hotkeys |
| 16 | **Puerto Rico** (`puerto-rico`) | ⚠️ Boxy `900×1279` / `1200×845` classic rectangular boards | 🟡 Doubloon/VP/Colonist pills | 🟡 Ship/role feedback | ❌ | `Esc`, `Enter` | Extract organic island plantation/harbor silhouette over Caribbean sea tabletop, add Shipping Cutscene + `Cutscenes ON/OFF` + hotkeys |
| 17 | **Eternal Decks** (`eternal-decks`) | ⚠️ Boxy `1200×1200` rectangular stone board | 🟡 Gem & River lanes | ❌ Eternal / Gem unlock inline | ❌ | `Esc`, `Space` | Feather stone temple altar organically over arcane dark playmat, add Eternal Awakening Cutscene + `Cutscenes ON/OFF` + hotkeys |

---

## Rollout Waves

1. **Wave 1 (Complete & Live-Verified)**: **Rebirth** — Organic feathered Scotland & Ireland islands over painted Celtic Sea, pointy-top SVG hex slots, CoB/Arnak Visual VP Race Track, toggleable `Tips & Scoring (G)`, Event Cutscenes + `Peek Board` + `Cutscenes ON/OFF`, full keyboard hotkeys.
2. **Wave 2 (Complete & Live-Verified)**:
   - **2A. War of the Ring** — Persistent `Combat Cutscenes: ON / OFF` toggle in `<GameMenu>` (`animateDice` instant settle when OFF) + full keyboard hotkeys (`1–9`, `P`, `H`, `L`, `C`, `+/-`/`0`, `?`, `Esc`).
   - **2B. Star Wars: The Deckbuilding Game** — Side-by-side **2-Card Attack / Damage Cutscene Pop-up** (`SwdbCombatCutsceneModal`) + `Peek Board` + `Combat Cutscenes: ON / OFF` toggle + full keyboard hotkeys (`1–9`, `A`, `E`, `P`, `H`, `L`, `C`, `?`, `Esc`).
   - **2C. Spirit Island** — **Land Damage / Ravage / Dahan Counterattack Cutscene Pop-up** (`LandClashCutsceneModal`) with sculpted piece sprites + `Peek Board` + `Action Cutscenes: ON / OFF` toggle in `SteamFlowBar` Menu + keyboard hotkeys (`P`, `V`, `?`).
3. **Wave 3**: Battle of Hoth, Toy Battle, Tag Team, Wonderland's War, Old King's Crown, Pax Pamir 2E (organic arena cutouts + clash cutscenes + hotkeys).
4. **Wave 4**: Lost Ruins of Arnak, Castles of Burgundy, Endeavor: Deep Sea, Drillers, Hegemony, Puerto Rico, Eternal Decks (organic board integration + visual tracks + cutscenes toggle + hotkeys).
