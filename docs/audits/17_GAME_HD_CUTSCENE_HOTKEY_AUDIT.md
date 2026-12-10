# 17-Game Audit: Organic Environment-Integrated Boards, Visual Tracks, Combat Cutscenes Toggle & Keyboard Hotkeys

Audited against the updated [tool.md](../../tool.md) (§1.6–§1.8) and [COMBAT_CUTSCENES_AND_HOTKEYS.md](../playbooks/COMBAT_CUTSCENES_AND_HOTKEYS.md) standards.

## Repo-Wide Summary (All 4 Waves Complete — 17 / 17 Games Upgraded!)

| Standard | Passing | Partial | Needs Upgrade |
| :--- | :---: | :---: | :---: |
| **Dark-Mode Environment Playmat (`bg-tabletop.webp` / `bg-celtic-sea.webp` / `arena-bg.webp`)** | **17 / 17** | 0 / 17 | 0 / 17 |
| **Combat / Action / Discovery Cutscene Pop-up + `Peek Board` (`P`)** | **17 / 17** | 0 / 17 | 0 / 17 |
| **`Cutscenes: ON / OFF` Settings Toggle (`useCutscenesPreference`)** | **17 / 17** | 0 / 17 | 0 / 17 |
| **Keyboard-First Hotkeys + `?` Hotkeys Modal + `isTypingInInput` Guard** | **17 / 17** | 0 / 17 | 0 / 17 |
| **Unified `<GameMenu />` / Topbar Menu** | **17 / 17** | 0 / 17 | 0 / 17 |

---

## Per-Game Scorecard (All 17 Games)

| # | Game | Organic Board & Environment | Visual Tracks & Toggleable Tips | Cutscene Pop-up & `Peek` | `Cutscenes` Toggle | Hotkeys | Priority Upgrades |
| :-: | :--- | :--- | :--- | :--- | :-: | :--- | :--- |
| 1 | **Rebirth** (`rebirth`) | ✅ **Gold Standard** (Feathered `scotland-island.webp` & `ireland-island.webp` over painted `bg-celtic-sea.webp` + pointy-top SVG hexes) | ✅ CoB/Arnak VP Race Track, sculpted piece counters, supply bars, `Tips & Scoring (G)` | ✅ Castle/Cathedral/Tower/Settlement/Mission Cutscene + `Peek Board` | ✅ | ✅ `Arrows`/`Tab`, `Enter`, `1–8`, `I`, `H`, `M`, `L`, `G`, `P`, `C`, `R`, `+/-`/`0`, `?`, `Esc` | **Wave 1 Complete & Live-Verified** |
| 2 | **War of the Ring** (`war-of-the-ring`) | ✅ **Gold Standard** (Feathered 4K 3D-relief `board-hd.webp` over `bg-tabletop.webp` + border-traced SVG + Region Miniatures Pop-up) | ✅ Compact top HUD + edge Politics/Heroes drawers | ✅ Animated Battle Arena + `RollingDie` + `Peek Board` | ✅ | ✅ `1–9`, `P`, `H`, `L`, `C`, `+/-`/`0`, `?`, `Esc` | **Wave 2A Complete & Live-Verified** |
| 3 | **Star Wars: Deckbuilding** (`star-wars-deckbuilding`) | ✅ Full-screen dark galactic tabletop (`bg-tabletop.webp`) + floating fanned hand | ✅ Force Track & Base HP visual meters | ✅ **2-Card Attack & Damage Clash Cutscene** + HP bar + Hoth Shield + `Peek Board` | ✅ | ✅ `1–9`, `A`, `E`, `P`, `H`, `L`, `C`, `?`, `Esc` | **Wave 2B Complete & Live-Verified** |
| 4 | **Spirit Island** (`spirit-island`) | ✅ **Gold Standard** (Organic SVG islands floating over `bg-tabletop.webp` + 8 sculpted sprites + Land Inspector) | ✅ Corner medallion hubs + Fear/Terror/Blight visual tracks | ✅ **Land Damage / Ravage / Dahan Counterattack Cutscene** + sculpted sprites + `Peek Board` | ✅ | ✅ `1–4`, `[`/`]`, `H`, `B`, `U`, `A`, `L`, `C`, `P`, `V`, `K`, `M`, `S`, `Space`/`Enter`, `?`, `Esc` | **Wave 2C Complete & Live-Verified** |
| 5 | **Castles of Burgundy** (`castles-of-burgundy`) | ✅ Organic hexagonal SVG estate boards + floating depot islands over `bg-tabletop.webp` | ✅ **Exemplar** visual VP & turn-order track + Icon Guide | ✅ **Estate Region / Goods Sale Cutscene** + `Peek Board` (skips round goods flight when OFF) | ✅ | ✅ `1–2`, `E`, `P`, `G`, `C`, `?`, `Esc` | **Wave 4A Complete & Live-Verified** |
| 6 | **Lost Ruins of Arnak** (`lost-ruins-of-arnak`) | ✅ Jungle temple vista & Research Track over `bg-tabletop.webp` | ✅ **Exemplar** Research Temple & Moon Staff visual tracks | ✅ **Guardian Defeat / Discovery / Temple Cutscene** + `Peek Board` | ✅ | ✅ `1–9`, `E`, `P`, `L`, `G`, `C`, `?`, `Esc` | **Wave 4A Complete & Live-Verified** |
| 7 | **Battle of Hoth** (`battle-of-hoth`) | ✅ **Organic Glacier Snowfield** (Jagged frosted hex-cluster floating over `bg-tabletop.webp` + 18 sculpted unit miniatures + floating hand) | ✅ Single-row Medal & Command HUD | ✅ **Battle Clash Cutscene** (`RollingCustomDie` + unit miniatures + `Peek Board`) | ✅ | ✅ `1–9`, `H`, `E`/`Enter`, `P`, `L`, `G`, `C`, `Ctrl+Z`, `?`, `Esc` | **Wave 3A Complete & Live-Verified** |
| 8 | **Endeavor: Deep Sea** (`endeavor-deep-sea`) | ✅ Modular organic ocean zones over deep-sea tabletop + 31 cutouts | ✅ Visual Attribute & Impact tracks | ✅ **Deep Dive / Sonar Discovery / Journal Cutscene** + `Peek Board` | ✅ | ✅ `1–4`, `P`, `L`, `G`, `C`, `?`, `Esc` | **Wave 4A Complete & Live-Verified** |
| 9 | **Old King's Crown** (`old-kings-crown`) | 🟡 Kingdom board over `bg-tabletop.webp` | ✅ Influence, Crown & Faction trackers | ✅ **Kingdom Clash Cutscene** (Summer Clash victor vs. rival + `Peek Board`) | ✅ | ✅ `1–9`, `P`, `G`, `C`, `?`, `Esc` | **Wave 3C Complete & Live-Verified** |
| 10 | **Pax Pamir (2E)** (`pax-pamir`) | ✅ Organic SVG Afghanistan map + border-softened Bazaar over silk-carpet `bg-tabletop.webp` | ✅ Coalition blocks, Favored suit & Dominance checks | ✅ **Dominance Check & Battle Cutscene** + `Peek Board` | ✅ | ✅ `E`, `P`, `L`, `G`, `R`, `C`, `?`, `Esc` | **Wave 3C Complete & Live-Verified** |
| 11 | **Toy Battle** (`toy-battle`) | ✅ **Organic Feathered Terrain** (Soft radial-feathered terrain mat floating over toy-box `bg-tabletop.webp`, no chunky border frame) | ✅ Visual Medal Coin HUD & HQ threat alerts | ✅ **Toy Troop Clash / HQ / Medal Region Cutscene** + `Peek Board` | ✅ | ✅ `1–8`, `D`, `P`, `L`, `G`, `C`, `?`, `Esc` | **Wave 3A Complete & Live-Verified** |
| 12 | **Tag Team** (`tag-team`) | ✅ Full-screen glowing fighting-stage tabletop (`arena-bg.webp`) | ✅ Live Fighter HP & Power meters | ✅ **Fighter Clash Cutscene** (side-by-side Fight Cards + HP bars + notes + `Peek Board`) | ✅ | ✅ `Space`/`Enter`, `1–3`, `A`, `P`, `L`, `G`, `C`, `?`, `Esc` | **Wave 3B Complete & Live-Verified** |
| 13 | **Wonderland's War** (`wonderlands-war`) | ✅ Tea Party & 5 Wonderland battle regions over `bg-tabletop.webp` | ✅ Madness, Shard & Castle tracks | ✅ **Wonderland Battle & Madness Bust Cutscene** + `Peek Board` | ✅ | ✅ `D`, `H`, `P`, `L`, `G`, `C`, `?`, `Esc` | **Wave 3B Complete & Live-Verified** |
| 14 | **Drillers** (`drillers`) | ✅ Custom painted 26 cards + stratified mine visual shafts over `bg-tabletop.webp` | ✅ Ore, Fuel & Credit tracks | ✅ **Barrier Smash / Corridor / Milestone Cutscene** + `Peek Board` | ✅ | ✅ `E`, `P`, `G`, `C`, `?`, `Esc` | **Wave 4B Complete & Live-Verified** |
| 15 | **Hegemony** (`hegemony`) | ✅ Civic economy & politics workspace over `bg-tabletop.webp` | ✅ Class Prosperity & Policy matrix | ✅ **Parliamentary Election / Strike / Bill Cutscene** + `Peek Board` | ✅ | ✅ `1–7`, `P`, `L`, `G`, `C`, `?`, `Esc` | **Wave 4B Complete & Live-Verified** |
| 16 | **Puerto Rico** (`puerto-rico`) | ✅ San Juan harbor & plantations over Caribbean `bg-tabletop.webp` | ✅ Doubloon, VP & Colonist harbor HUD | ✅ **Cargo Shipping / Trade / Construction Cutscene** + `Peek Board` | ✅ | ✅ `1–8`, `P`, `L`, `G`, `C`, `?`, `Esc` | **Wave 4C Complete & Live-Verified** |
| 17 | **Eternal Decks** (`eternal-decks`) | ✅ Woodblock Field Lanes & Ouroboros Altar over `bg-tabletop.webp` | ✅ Gem & River lanes | ✅ **Eternal Awakening / Jewel / Field Cutscene** + `Peek Board` | ✅ | ✅ `1–9`, `P`, `L`, `G`, `C`, `?`, `Esc` | **Wave 4C Complete & Live-Verified** |

---

## Rollout Waves

1. **Wave 1 (Complete & Live-Verified)**: **Rebirth** — Organic feathered Scotland & Ireland islands over painted Celtic Sea, pointy-top SVG hex slots, CoB/Arnak Visual VP Race Track, toggleable `Tips & Scoring (G)`, Event Cutscenes + `Peek Board` + `Cutscenes ON/OFF`, full keyboard hotkeys.
2. **Wave 2 (Complete & Live-Verified)**:
   - **2A. War of the Ring** — Persistent `Combat Cutscenes: ON / OFF` toggle in `<GameMenu>` (`animateDice` instant settle when OFF) + full keyboard hotkeys (`1–9`, `P`, `H`, `L`, `C`, `+/-`/`0`, `?`, `Esc`).
   - **2B. Star Wars: The Deckbuilding Game** — Side-by-side **2-Card Attack / Damage Cutscene Pop-up** (`SwdbCombatCutsceneModal`) + `Peek Board` + `Combat Cutscenes: ON / OFF` toggle + full keyboard hotkeys (`1–9`, `A`, `E`, `P`, `H`, `L`, `C`, `?`, `Esc`).
   - **2C. Spirit Island** — **Land Damage / Ravage / Dahan Counterattack Cutscene Pop-up** (`LandClashCutsceneModal`) with sculpted piece sprites + `Peek Board` + `Action Cutscenes: ON / OFF` toggle in `SteamFlowBar` Menu + keyboard hotkeys (`P`, `V`, `?`).
3. **Wave 3 (Complete & Live-Verified)**: Shared `src/hub/CombatCutsceneShell.tsx` (`createPortal` modal + `Peek Board` + `HotkeysGuideModal`) deployed across **Battle of Hoth**, **Toy Battle**, **Tag Team**, **Wonderland's War**, **The Old King's Crown**, and **Pax Pamir 2E** — plus organic feathered board integration for Hoth, Toy Battle, and Pax Pamir.
4. **Wave 4 (Complete & Live-Verified — `17 / 17` Hub Compliance!)**: **Lost Ruins of Arnak**, **Castles of Burgundy**, **Endeavor: Deep Sea**, **Drillers**, **Hegemony**, **Puerto Rico**, and **Eternal Decks** — all wired with portaled `CombatCutsceneModal` + `Peek Board` (`P`), persistent `Action Cutscenes: ON / OFF` toggles, and full keyboard hotkeys + `?` `HotkeysGuideModal`, verified by `audit-wave-compliance.mjs` (`17/17`).
