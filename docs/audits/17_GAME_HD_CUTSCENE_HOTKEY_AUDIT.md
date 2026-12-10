# 17-Game Audit: HD 3D-Relief Boards, Combat/Action Cutscenes Toggle & Keyboard Hotkeys

Audited against the updated [tool.md](../../tool.md) (§1.6–§1.8) and [COMBAT_CUTSCENES_AND_HOTKEYS.md](../playbooks/COMBAT_CUTSCENES_AND_HOTKEYS.md) standards.

## Repo-Wide Summary (Baseline Before Rebirth Upgrade)

| Standard | Passing | Partial | Needs Upgrade |
| :--- | :---: | :---: | :---: |
| **HD Board / Scalable Tabletop & Piece Art** | 9 / 17 | 5 / 17 | 3 / 17 |
| **Dynamic Camera (Zoom / Pan) & Space Inspector** | 2 / 17 | 4 / 17 | 11 / 17 |
| **Combat / Damage / Action Cutscene Pop-up** | 2 / 17 | 3 / 17 | 12 / 17 |
| **`Cutscenes: ON / OFF` Settings Toggle (`useCutscenesPreference`)** | 0 / 17 | 0 / 17 | 17 / 17 |
| **`Peek Board` Toggle During Cutscene / Choice Modals** | 2 / 17 | 0 / 17 | 15 / 17 |
| **Keyboard-First Hotkeys (`Arrows`/`Tab`, `1–9`, `Enter`, `P`, `L`, `?`)** | 0 / 17 | 4 / 17 | 13 / 17 |

---

## Per-Game Scorecard (All 17 Games)

| # | Game | Board / Pieces | Zoom / Inspector | Cutscene Pop-up & `Peek` | `Cutscenes` Toggle | Hotkeys | Priority Upgrades Needed |
| :-: | :--- | :--- | :--- | :--- | :-: | :--- | :--- |
| 1 | **War of the Ring** (`war-of-the-ring`) | ✅ **Gold Standard** (`board-hd.webp` 2304×1728 3D relief + 23 sculpted minis) | ✅ `Ctrl+Scroll` zoom, right-drag pan, Region Miniatures Pop-up | ✅ Animated Battle Arena + `RollingDie` + `Peek Board` | ❌ | `Esc` only | Wire `Cutscenes ON/OFF` toggle in Menu; add `1–9` dice/cards, `P` Peek, `H` Hand, `L` Log, `+/-`/`0` zoom, `?` cheat sheet |
| 2 | **Star Wars: Deckbuilding** (`star-wars-deckbuilding`) | ✅ Dark tabletop + full card art + 6 cutouts | 🟡 Card zoom modal | 🟡 `recentEvents` Spotlight + `Peek Board` | ❌ | `Esc`, `P` | Upgrade attack/damage into **2-Card Side-by-Side Clash Cutscene** (Attacker vs. Target Ship/Base + shield soak), add `Cutscenes ON/OFF`, `1–9` hand/market, `E` End Turn, `?` |
| 3 | **Spirit Island** (`spirit-island`) | ✅ Scalable SVG island + `bg-tabletop` + 8 sculpted sprites | ✅ Full-bleed map + Land Inspector | ❌ Damage/Ravage mutates on map | ❌ | `Esc`, `Space`, `Enter` + Help | Add **Land Damage / Ravage / Dahan Counterattack Cutscene Pop-up** (showing Spirit Power + Dahan vs. Invaders & Blight) + `Peek Board` + `Cutscenes ON/OFF` + `1–9`/land hotkeys |
| 4 | **Rebirth** (`rebirth`) | ✅ Crisp `1500×2240` Scotland/Ireland maps + 29 tile/tower/clan WebPs | ✅ `Ctrl+Scroll` zoom, right-drag pan, viewport-fixed Space/Landmark Inspector Pop-up | ✅ Castle/Cathedral/Tower/Mission/Settlement Cutscene Pop-up + `Peek Board` | ✅ | ✅ `Arrows`/`Tab`, `Enter`, `1–8`, `I`, `P`, `C`, `R`, `+/-`/`0`, `?`, `Esc` | **Completed & Live-Verified** (full 2P Scotland match + 4P Ireland spot-check, 0 errors) |
| 5 | **Battle of Hoth** (`battle-of-hoth`) | ✅ Crisp SVG hexes + 18 sculpted unit miniatures | 🟡 Unit/terrain HelpCard | 🟡 Sequential `RollingCustomDie` bar (no modal / no `Peek`) | ❌ | `Esc` only | Add Battle Clash Pop-up with opposing miniatures + `Peek Board` + `Cutscenes ON/OFF` + `1–9` cards / `Arrows` hexes / `Enter` |
| 6 | **Toy Battle** (`toy-battle`) | ⚠️ `720×1201` terrain boards + 4 cutouts | 🟡 HelpCard | ❌ Troop clash/HQ capture inline | ❌ | `D`, `Esc`, `Enter` | Upscale/remaster boards to HD 3D-relief (`1500+`), add Troop Clash / HQ Capture Cutscene + `Cutscenes ON/OFF` + `1–9` troops + `Arrows` bases |
| 7 | **Tag Team** (`tag-team`) | 🟡 `720×1473` fighter boards + 6 cutouts | 🟡 HelpCard | ❌ Clash resolves in lane | ❌ | `Esc`, `Enter` | Add **Fighter Clash Cutscene Pop-up** showing both revealed cards + KO/power exchange + `Cutscenes ON/OFF` + `1–9` deck slots / `Space` Reveal |
| 8 | **Wonderland's War** (`wonderlands-war`) | 🟡 `1400×850` faction boards + 4 cutouts | 🟡 HelpCard | ❌ Wonderland battles inline | ❌ | `Esc`, `Enter` | Add **Tea Party / Wonderland Battle Cutscene Pop-up** (chips drawn + opposing faction totals + madness blasts) + `Cutscenes ON/OFF` + `Peek Board` + hotkeys |
| 9 | **Lost Ruins of Arnak** (`lost-ruins-of-arnak`) | ✅ `2000×2815` HD board + 34 cutouts | 🟡 Card/site zoom (no wheel zoom) | ❌ Guardian defeats inline | ❌ | `Esc`, `Space` | Add `Ctrl+Scroll` board zoom/pan, **Guardian Battle / Research Cutscene** + `Cutscenes ON/OFF`, `1–9` cards, `E` Pass, `?` |
| 10 | **Castles of Burgundy** (`castles-of-burgundy`) | ✅ Deluxe SVG hex boards + `RollingDie` | 🟡 Icon/tile HelpCard | 🟡 Dice-to-board animation | ❌ | `Esc`, `Space` | Add Estate Completion / Sale Cutscene + `Cutscenes ON/OFF` toggle + `1–2` dice / `Arrows` hexes / `Enter` / `?` |
| 11 | **Endeavor: Deep Sea** (`endeavor-deep-sea`) | ✅ Modular SVG ocean zones + 31 cutouts | 🟡 Crew/Zone HelpCard | ❌ Dive/Discovery inline | ❌ | `Esc`, `Enter` | Add Dive Discovery Cutscene + `Cutscenes ON/OFF` + `1–9` specialists / `T` tabs / `L` log / `?` |
| 12 | **Old King's Crown** (`old-kings-crown`) | ✅ `2200×2262` HD map + 6 cutouts | 🟡 Zoom modal | ❌ Clash phase inline | ❌ | `Enter`, `Space` | Add **Kingdom Clash Cutscene** (revealed faction cards facing off per region + `Peek Board` + `Cutscenes ON/OFF`) + `1–9` / `Arrows` / `?` |
| 13 | **Pax Pamir (2E)** (`pax-pamir`) | 🟡 `1400×693` market + SVG map + 10 cutouts | 🟡 Card inspect | ❌ Dominance Check / Battle inline | ❌ | `Enter`, `Space` | Add **Dominance Check & Battle Cutscene Pop-up** + `Cutscenes ON/OFF` + `Peek Board` + `1–9` court/market + `?` |
| 14 | **Drillers** (`drillers`) | ✅ Custom painted 26 cards + 8 cutouts | 🟡 Card inspect | ❌ Deep drill / gem strike inline | ❌ | `Esc`, `Space` | Add Drill Strike / Contract Cutscene + `Cutscenes ON/OFF` + `1–9` hand/shop + `E` End Turn + `?` |
| 15 | **Hegemony** (`hegemony`) | ⚠️ `1200×1800` board + 15 cutouts | 🟡 Card inspect | ❌ Election / Strike / Bill vote inline | ❌ | None | Remaster board to 2K+, add Election / Policy Vote Cutscene + `Cutscenes ON/OFF` + `1–9` hand + `L` log + `?` |
| 16 | **Puerto Rico** (`puerto-rico`) | ⚠️ `900×1279` / `1200×845` boards + 24 cutouts | 🟡 Rival & Building HelpCard | 🟡 Ship/role feedback | ❌ | `Esc`, `Enter` | Remaster boards to HD, add Shipping / Role Cutscene + `Cutscenes ON/OFF` + `1–9` roles/buildings + `?` |
| 17 | **Eternal Decks** (`eternal-decks`) | ⚠️ `1200×1200` board + 10 cutouts | 🟡 Stage/Card HelpCard | ❌ Eternal / Gem unlock inline | ❌ | `Esc`, `Space` | Remaster board to HD, add Eternal Awakening Cutscene + `Cutscenes ON/OFF` + `1–9` hand/lanes + `?` |

---

## Prioritized Implementation Waves

1. **Wave 1 (Completed & Live-Verified)**: **Rebirth** (`rebirth`) — Full upgrade with `<GameMenu>`, `Ctrl+Scroll` zoom & right-drag pan, viewport-fixed Space/Landmark Inspector Pop-up, **Castle / Cathedral / Tower / Settlement / Mission Cutscene Pop-up** with `Peek Board` & persistent `Cutscenes: ON / OFF` toggle, full Keyboard Hotkeys (`Arrows`/`Tab`, `Enter`, `1–8`, `I`, `P`, `C`, `R`, `+/-`/`0`, `?`), plus live full-game vs-AI playtest & bug fixes.
2. **Wave 2 (High-Impact Combat Games)**:
   - **Star Wars: The Deckbuilding Game** — Side-by-side 2-Card Attack/Damage Cutscene Pop-up + `Cutscenes ON/OFF` + `1–9`/`E`/`P`/`?` hotkeys.
   - **Spirit Island** — Land Ravage / Dahan Counterattack / Power Damage Cutscene Pop-up + `Peek Board` + `Cutscenes ON/OFF` + full hotkeys.
   - **War of the Ring** — Wire `useCutscenesPreference('war-of-the-ring')` into `<GameMenu />` + full keyboard hotkeys (`1–9`, `P`, `H`, `L`, `+/-`/`0`, `?`).
3. **Wave 3 (Tactical Clash & Duel Games)**: Battle of Hoth, Tag Team, Toy Battle, Wonderland's War, Old King's Crown, Pax Pamir 2E.
4. **Wave 4 (Euro & Engine-Building Games + HD Board Remasters)**: Lost Ruins of Arnak, Castles of Burgundy, Endeavor: Deep Sea, Drillers, Hegemony, Puerto Rico, Eternal Decks.
