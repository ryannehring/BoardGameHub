---
name: boardgame-hub-design
description: >-
  BoardGameHub Design Philosophy & Engineering Skill distilled from Spirit Island,
  Lost Ruins of Arnak, Castles of Burgundy, and Battle of Hoth. Use whenever creating
  a new board game or upgrading an existing game's UI, assets, animations, menus,
  card hands, dice, maps, AI, or LAN multiplayer in this repository.
---

# BoardGameHub Game Design & Build Guide (`tool.md`)

This skill defines the visual language, interaction architecture, shared primitives, asset pipeline, and engineering standards used across **BoardGameHub**. It distills the best patterns from our four flagship tabletop implementations:

1. **Spirit Island** (`src/games/spirit-island/`) — Full-bleed Steam-edition canvas, slim top flow bar, corner medallion hubs, peeking hand drawer, and uncluttered Menu popover.
2. **Lost Ruins of Arnak** (`src/games/lost-ruins-of-arnak/`) — High-res board art with crisp SVG viewport crops, unified on-board target highlighting, hover/click zoom inspection, and fanned card play.
3. **Castles of Burgundy** (`src/games/castles-of-burgundy/`) — Custom deluxe SVG hex boards & tiles, staged dice-to-board animations, and click-anywhere icon/tile inspectors.
4. **Battle of Hoth** (`src/games/battle-of-hoth/`) — Visual scenario cards (no walls of text), sculpted workshop miniature meeples, step-by-step combat dice synced with hex pulses, and contextual unit/terrain help cards.
5. **War of the Ring** (`src/games/war-of-the-ring/`) — From-scratch 4K directional-light 3D-relief board (`2304×1728` stitched over dark tabletop), border-traced interactive SVG outlines, crisp toggleable vector typography, sculpted painted miniature sprites, Region Miniatures Inspector pop-up, and Animated Battle Arena with tumbling `RollingDie` + `Peek Board` toggle.
6. **Pax Pamir (2nd Edition)** (`src/games/pax-pamir/`) — Museum-grade embroidered cream silk-linen cloth map (`cloth-map-silk.webp`) with Persian indigo-and-gold Suzani floral border, soft watercolor Hindu Kush relief, 6 exact interlocking quadratic-Bezier SVG regions & stitched charcoal seams, physical standing coalition blocks, laying-flat roads across seams, white porcelain ruler tokens (`token-ruler.webp`), wooden tribe cylinders, woven border VP & Favored Suit tracks, and Region Inspector pop-up.

---

## 1. Core Design Philosophies

### 1.1 Board-First, Full-Bleed Canvas (No Permanent Clutter)
* **The game board is the hero.** Give the map, tableau, or playfield maximum viewport area (see `src/games/spirit-island/components/steamLayout.css`: `100dvh × 100vw`, `grid-template-rows: 72px minmax(0, 1fr)`).
* **Standard 3-Tier Tabletop Shell**:
  1. **Slim Sticky Flow Bar (~56–72px)**: Active phase/round, compact global tracks, live score/resource pills, a Chronicle Log toggle button with entry count badge, and a single `<GameMenu />`.
  2. **Contextual Prompt / Action Ribbon** directly beneath the flow bar: Concise directive telling the active player *what to do right now*, paired with 1–2 primary quick-action CTAs (`Play All`, `Auto-Staff & Confirm`, `Draw Chip`, `End Turn`) so players never hunt for the next step.
  3. **Full-Width Board + Collapsible Drawers**: Move the Action/Battle Chronicle into a right-side slide-over drawer (closed by default) and collapse opponent tableaus into sleek clickable Rival Summary Cards (opening a Rival Inspector modal on demand, as in `PuertoRicoApp.tsx`) so the main board owns 100% horizontal width.

### 1.2 Tactile, Visual Components Over Text Boxes
* **Never use plain text circles or generic HTML tables for physical game pieces.** Render real illustrated cards, sculpted meeples/miniatures (Battle of Hoth `HothBoard.tsx`), wooden/brass tokens, silver coins, hex tiles (Castles of Burgundy `EstateBoard.tsx`, `CobIcons.tsx`), or cropped board art (Arnak `ArnakBoard.tsx`).
* **Direct manipulation on the board + clear lock reasons.** When an action requires picking a hex, region, worker space, card, or target unit, glow every legal target directly on the board (`BoardTargets` in Arnak, `moveHexes`/`targets` in Hoth, `ZoneDirectActions` in Endeavor) so players click the space itself instead of dropdown forms. When a lane or space is blocked by a rule, show a concise **lock-reason badge** (e.g. Eternal Decks `getLaneBlockReason()`) rather than silently disabling it.
* **Never silently auto-resolve player choices or card actions (the *Lost Ruins of Arnak* principle).** When a card, base, or tile offers a **"choose one" ("this or that")**, optional effect, or targeted action, **always present the choice/action prompt to the player** — even when only one option is currently available, only one legal target exists, or an effect triggers automatically. Show every printed option clearly, disabling unavailable options with a concise reason (e.g., *"Base at full HP"* or *"No Rebel cards in Galaxy Row"*), so players always see *how the card works* and *confirm that the action happened* instead of wondering why numbers changed silently in the background.
* **One-screen desktop tabletop & public opponent card visibility.** On standard desktop screens (`1280×800` / `1440×900`), fit the Opponent Zone, shared market/board, Deployed/Played Row, and the player's Fanned Hand onto a single viewport without requiring vertical scrolling to see your own hand. Always display opposing players' public card zones visibly (hand count with face-down card backs, deck count, and top discard card + clickable discard inspector whenever discard piles are public information).
* **Visual Setup, Scenario Picker & Order Controls.** First screens should be clean, visual, and scannable: mode tabs (`Solo / vs AI`, `Local`, `LAN`), visual scenario/terrain/mission/faction cards with thumbnail previews and concise rule tags (Battle of Hoth, Toy Battle, Eternal Decks, Endeavor), quick presets, and `<SeedInputRow />` — never a wall of setup paragraphs. Whenever draft order matters (e.g., Lead `#1` vs Partner `#2` in Tag Team), show explicit order badges and a 1-click **`⇄ Swap`** button in **both** Local/AI setup and LAN Lobby.

### 1.3 Progressive Disclosure & Unified `<Game>HelpCard.tsx`
* **Click-to-inspect everything via one dedicated `<Game>HelpCard.tsx` modal.** Every game ships a unified contextual inspector & tabbed quick-reference modal (see `HothHelpCard.tsx`, `TagTeamHelpCard.tsx`, `ToyBattleHelpCard.tsx`, `PuertoRicoHelpCard.tsx`, `SwdbHelpCard.tsx`, `EternalHelpCard.tsx`, `WonderlandHelpCard.tsx`, `EndeavorHelpCard.tsx`):
  * **Contextual Mode**: Clicking the info/zoom trigger on any card, unit, building, region, specialist, or faction opens a focused visual reference card showing official artwork, live stats, and exact rules.
  * **Guide Mode**: Opening the Guide from `<GameMenu />` or pressing **`G`** opens the same modal in tabbed Quick Rules / Catalog mode (`Core Rules`, `Keywords/Icons`, `Cards/Buildings/Units`).
  * **Zero nested interactive elements**: Always wrap cards in a non-interactive `<div>` containing a sibling `<button>` for the card's primary action, a sibling `<button>` for `ⓘ`/zoom inspection, and a sibling footer container for CTA buttons (`button button, [role="button"] button, button [role="button"] === 0`). Keep status pills (`ATTACKED`, `KEEP`, `COMMITTED`) clear of corner `ⓘ` buttons and card titles.
  * **Upright Market Readability & Direct-Child Image CSS**: Always render readable market/Neutral cards upright (never rotated 90° sideways), and scope full-bleed card artwork CSS with direct child combinators (`> img`) so overlay coin/resource sprites inside a card never stretch to full card size.
  * **Official Reference Sheets inside the Menu**: When official Workshop player aids exist, include them as optimized WebP images in a modal triggered from `<GameMenu />`.

### 1.4 Choreographed Feedback (Setup Waves, Dice, Cards & Combat)
* **Staged Tabletop Setup Waves (`useSetupChoreography`)**: When a new match starts, don't pop the entire pre-populated board into existence in a single static frame. Start with the **base board/table canvas** (Wave 0) and reveal game components in crisp, delayed waves (~1.8–2.4s total):
  1. **Wave 0 (`board`)**: Empty table / base map frame settles in.
  2. **Wave 1 (`bases` / `landmarks`)**: Starting bases, HQs, citadels, or scenario tiles drop into place (`.hub-setup-drop`).
  3. **Wave 2 (`tracks` / `decks`)**: Global tracks (Force, Fear, Round, Supply) and reserve decks slide in (`.hub-setup-slide`).
  4. **Wave 3 (`market` / `pieces`)**: Market rows, depots, units, or ocean zones deal/place sequentially with per-item stagger (`.hub-setup-deal` + `itemStyle`).
  5. **Wave 4 (`hand` / `tokens`)**: Opening player hand fans out card-by-card into `CardHandFan` before Turn 1 unlocks.
  * Always render `<SetupStageToast />`, pause AI timers while `setupAnim.isAnimating`, skip immediately on `Space`/`Escape` (ignoring focused inputs) or clicking `Skip`, skip automatically when joining a mid-game LAN turn (`turn > 1` / `round > 1`), and skip automatically under `prefers-reduced-motion: reduce`.
  * **Layout tip**: Apply `waveClass` on an inner wrapper when an element uses `transform: translateY(-50%)` for centering (so CSS keyframe transforms don't override centering), and set `transformBox: 'fill-box'` on animated SVG `<g>` layers.
* **Fanned / Rock-Steady Card Hands (`CardHandFan`)**: Render hands cleanly with zero click-focus stickiness and automatic mobile flattening. Whenever hand cards carry interactive corner `ⓘ`/zoom icons or footer CTA buttons, flatten fan rotation (`maxStepDeg={0}`, `maxHalfSpreadDeg={0}`, `arcDepth={0}`, `maxDropPx={0}`) and cap hover lift (`0px` to `-6px`) with explicit `gap` spacing so hovering an unhovered card never teleports corner or footer buttons out from under the cursor.
* **Staged Dice & Combat Reveals**: Don't silently mutate numbers when dice roll. Tumble dice visibly (`RollingDie` / `RollingCustomDie`), reveal outcomes sequentially, and pulse the affected board space (`activeRollPulse` in Hoth, `RoundAnimState` `rolling → flying → landed` in Castles of Burgundy) so players immediately see *what rolled* and *what effect it triggered*.
* **Respect `prefers-reduced-motion`**: Movements are instant when reduced motion is enabled, but nobody gets less to read or less time for it: the same scenes, the same steps, the same pauses between the moves of a computer player, and make sure every `useEffect` timer cleans up safely under React 18 StrictMode.

### 1.5 Clean Topbar with Shared Spirit-Island-Style `<GameMenu />`
* Every game uses `src/hub/GameMenu.tsx` instead of scattering `Rules`, `Undo`, `Seed`, `LAN Link`, `New Game`, and `Home` buttons across the top header.
* Top bar keeps only live gameplay HUD (phase, turn/round, tracks, scores, optional single primary action) + `<GameMenu />`.

### 1.6 Authentic Physical Board Materiality, Organic 3D-Relief Boards & Dynamic Camera (Pax Pamir, War of the Ring & Rebirth Standard)
* **Every game's primary board must look and feel like its real physical tabletop material—never dark UI boxes or schematic CSS grids.** Match the board's surface materiality directly to the physical game: embroidered cream silk-linen cloth with stitched seams (Pax Pamir 2E), 4K directional-light 3D-relief parchment/terrain (War of the Ring), feathered coastal island over painted sea (Rebirth), jungle temple parchment (Arnak), illustrated terrain/battlefield boards (Spirit Island, CoB, Hoth, Toy Battle), subterranean rock strata (Drillers), bathymetric ocean charts (Endeavor), or illuminated cloth/parchment tables (Wonderland's War, Old King's Crown, Hegemony).
* **Text-Free High-Def Board Art + Exact Programmatic SVG Alignment**:
  1. **Authentic Material Surface + Organic Silhouette**: Paint strictly 90° flat orthographic, **text-free, piece-free** board art (`1344px–2560px` `.webp`)—either a full embroidered cloth/parchment board floating with warm tabletop drop shadow, or a feathered organic landmass (`scotland-island.webp`, `board-hd.webp`) floating over a painted dark-mode environment playmat (`bg-celtic-sea.webp`, `bg-tabletop.webp`). Measure exact inner border pixels programmatically so interactive SVG polygons, dotted seams, or hexes snap flush with zero gaps.
  2. **From-Scratch 4K 3D-Relief Pipeline (for blurry or legacy maps)**: Generate a text-free painted master board, run a 2×2 overlapping 4K directional-light 3D-relief remaster (NW golden-hour light, SE valley shadows, snow-capped alpine peaks, volumetric forests, misty marshes, sculpted river cliffs), stitch at exact `(0, 0)` alignment, and trace interactive SVG region contours with crisp vector calligraphy and halo contrast.
  3. **Geometry-Matched Interactive Slots & Tactile Tabletop Pieces**: Match glowing legal placement/target overlays to real board geometry (pointy-top/flat-top SVG hexes, interlocking curved Bezier region polygons, or stitched border seams). Place actual 3D cutout pieces (resin army blocks, laying-flat roads angled along border seams, wooden cylinders, porcelain ruler tokens, painted miniatures) directly on the surface casting soft drop shadows, with `pointer-events: none` on piece clusters anchored cleanly below region calligraphy so clicks never get occluded.
  4. **Integrated Border / Margin Visual Scoring & Metric Tracks**: Weave VP and favor tracks organically into embroidered borders (Pax Pamir's woven VP track + left-border Favored Suit tower) or dock compact CoB/Arnak visual VP Race Tracks in open outer margins so 100% of the board stays unobstructed.
  5. **Toggleable `Tips, Scoring & Aids` Pop-up (`G`)**: Keep the live tabletop free of permanent hint text and legend clutter — place scoring formulas, payout tiers, tactical tips, and official Player Aids inside one crisp toggleable pop-up.
  6. **Sculpted Miniatures & Region / Space Inspector**: Render armies, landmarks, and pieces with painted 3D tabletop WebP cutouts (`128×128` RGBA audited on bright teal checkerboard; use `#00b140` chroma-key green for white/porcelain tokens) and a click-to-inspect **Region / Space Miniatures Pop-up** showing every piece, ruler/bribe, connected roads, and live combat stats.
* **Full-Bleed Dynamic Camera**: On large maps and hex boards, fill `100vh × 100vw` with zero page scroll, supporting **`Ctrl+Scroll` focal-point zoom** (`100%–280%`), **right-click drag panning**, `+ / 100% / -` controls, and Spirit-Island-style collapsible edge drawers (`Missions`, `Politics`, `Chronicle`) + tuckable hand tray (`H`).

### 1.7 Tactical Combat, Damage & Scoring Cutscene Pop-ups (With Settings Toggle & `Peek Board`)
* **Show the clash visually instead of mutating numbers silently.** In games with combat, damage, sieges, area ravages, or major scoring triggers, surface a focused **Action / Combat Cutscene Pop-up** showing both sides' cards, units, or miniatures and what happened (see [docs/playbooks/COMBAT_CUTSCENES_AND_HOTKEYS.md](docs/playbooks/COMBAT_CUTSCENES_AND_HOTKEYS.md)):
  * **War of the Ring**: Opposing sculpted miniatures facing off + staggered `RollingDie` combat dice & Leader re-roll waves + animated casualty overlays + decisive final-round recap.
  * **Star Wars: The Deckbuilding Game**: Attacking card/unit and target Capital Ship or Base popping up side-by-side showing attack damage, shield soak (e.g., Hoth shield), destruction, or Force/Exile triggers.
  * **Spirit Island**: When Invaders Ravage, Dahan counterattack, or a Spirit Power deals damage/Blight in a land, a land-clash pop-up showing the active Power card + Dahan/Invader/Blight miniatures resolving the damage.
  * **Battle of Hoth / Toy Battle / Tag Team / Wonderland's War / Rebirth**: Opposing units, cards, or scoring landmarks popping up to celebrate and explain every clash or major scoring event.
* **Mandatory `Cutscenes: ON / OFF` Settings Toggle**: Every game with cutscene/combat pop-ups MUST include a persistent **`Cutscenes: ON / OFF`** toggle in `<GameMenu />` (via `useCutscenesPreference(gameId)` from `src/hub/useTabletopPreferences.ts`). When toggled **OFF**, skip the cutscene pop-up: move cards and figures directly on the board, say the result in the turn line, and log the full detail in the Chronicle. It is ON until somebody turns it off, also on devices that ask for less motion.
* **Cutscene Specificity & Entity Artwork**: Trigger cutscenes strictly from structured engine events or pre-mutation state snapshots (`lastClashSummary`, `nextStackSize > prevStackSize` for captures)—never loose log regexes that can fire on role picks or awakenings—and display the actual involved entity portraits (Buildings, Mechs, Guardians, Eternals, Cards) rather than generic currency/meeple stand-ins.
* **Mandatory Bottom-Anchored `Peek Board` Toggle**: Every active combat cutscene AND choice modal MUST include a 1-click **`Peek Board`** button (`P` hotkey) whose floating return bar (`Return to Cutscene` / `Return to Choice`) anchors cleanly at **`bottom: 18px`** (`white-space: nowrap`) so it never overlaps sticky topbars, action ribbons, or top-left corner hubs.

### 1.8 Keyboard-First Hotkeys Standard
* **Design every game so players can play comfortably from the keyboard with minimal mouse travel.** See [docs/playbooks/COMBAT_CUTSCENES_AND_HOTKEYS.md](docs/playbooks/COMBAT_CUTSCENES_AND_HOTKEYS.md) for the full binding table.
* **Standard Universal Keymap**:
  * `1`–`9`: Select hand card / action die / slot / tile option
  * `Arrow Keys` or `Tab` / `Shift+Tab`: Navigate legal board spaces, hexes, or targets
  * `Enter` / `Space`: Confirm focused placement, attack, action, or End Turn
  * `Esc`: Cancel active targeting mode, close modal/inspector, or return from Peek Board
  * `P`: Toggle **Peek Board** during combat/cutscene/choice modals
  * `H`: Toggle floating hand tuck (`Hand / Tuck`)
  * `L`: Toggle Chronicle log drawer
  * `+` / `-` / `0`: Camera zoom in / zoom out / reset (`100%`)
  * `?`: Toggle the **Keyboard Hotkeys** reference overlay (also accessible from `<GameMenu />` / `<Game>HelpCard.tsx`)
* **Safety & Discoverability**: Always guard keydown listeners with `isTypingInInput(e)` (`src/hub/useTabletopPreferences.ts`), ignore `ctrlKey`/`metaKey`/`altKey` shortcuts that conflict with browser controls, and display compact `<kbd>` keycap hints on primary actions.

---

## 2. Shared BoardGameHub Primitives (Reuse First!)

Always check `src/hub/` before writing bespoke infrastructure:

| Primitive | File | What It Provides |
| :--- | :--- | :--- |
| **Game Menu** | `src/hub/GameMenu.tsx` + `gameMenu.css` | Spirit-Island-style popover menu with 10 themes (`forest`, `burgundy`, `maritime`, `ice`, `arena`, `arcade`, `temple`, `galactic`, `industrial`, `wonderland`), LAN room status + 1-click invite link copy, 1-click Seed copy, custom `actions[]`, `infoItems[]`, New Game / Leave Room, and Back to Hub. |
| **Fanned Card Hand** | `src/hub/CardHandFan.tsx` + `cardHandFan.css` | Symmetrical fan rotation, parabolic drop, auto overlap by hand size, non-jittery hover/focus-visible lift (`CardHandSlot` outer frame + inner lift), mobile wrap/scroll fallback. |
| **Animated Dice** | `src/hub/RollingDie.tsx` + `rollingDie.css` | `RollingDie` (1–6 pips) & `RollingCustomDie` (custom icon/image faces) with `rollKey`, `delayMs`, `durationMs`, landing bounce, and StrictMode-safe cleanup. |
| **Staged Setup Waves** | `src/hub/useSetupChoreography.tsx` + `setupChoreography.css` | `useSetupChoreography` hook + `<SetupStageToast />` revealing the base board first, then dropping bases/landmarks, sliding tracks/decks, and dealing market/hand cards in staggered waves (StrictMode-safe, skippable, reduced-motion-aware). |
| **Combat FX** | `src/hub/BattleEffects.tsx` + `battleAnimations.css` | Reusable hit flashes, floating damage/retreat callouts, and battle choreography helpers. |
| **Seeded RNG & UI** | `src/hub/random.ts` + `SeedControls.tsx` | `createRng(seed)`, `resolveGameSeed(input)`, `shuffleWithRng`, `<SeedInputRow />`, `<SeedBadge />` for deterministic replays & bug repros. |
| **LAN Multiplayer** | `src/hub/useLanRoom.ts` + `lanSync.ts` | Auto-join `?room=CODE`, SSE real-time state sync, lobby creation/joining, seat claiming (`claimSeat`), and `mutateShared(fn)` for synchronized moves. |
| **The way in** | `src/hub/waysToPlay.tsx`, `tableRoom.tsx` | `<WaysToPlay>`: the first page with the same names in every game ("With friends", "Against the computer", "One device for all" ...), room code and open rooms. `<TableRoom>`: name, how-to cards, who is ready, the host's options, and "Who are you?" for whoever opens a running match. `roomSeats` seats people and computer players; `<NextGame>` brings the whole room back for another match. |
| **Follow along** | `src/hub/tableCoach.tsx`, `partyCoach.tsx` | `<TurnLine>` (whose turn it is, what they do, and on a tap what happened since the last turn), `<Moment>` (new round, last turn), `<AskFirst>`, `<AwayNote>` (somebody's phone is gone: the computer can play for them), `<ConnectionNote>`, `useTableTurn`, `useHandOver` (one device, hidden hands), first-time tips. |
| **Pieces that travel** | `src/hub/useGlide.ts` | Mark a piece with `data-glide="<its id>"`, and it glides to its new place, in HTML and SVG, also on a zoomed map. New pieces are set down or come from a `data-glide-spot`. |
| **The end** | `src/hub/finalCount.tsx` | `<FinalCount>` leaves the last move in sight, counts the points kind by kind, and names the winner and why. The rows must add up to the engine's own final score. |
| **Kept matches** | `src/hub/keptMatch.tsx` | `useKeptMatch` keeps a match on one device through a reload and offers it on the first page. |
| **Taps** | `src/hub/taps.ts` | Runs by itself: a button looks pressed at once, and the second half of a double tap does nothing when something else lies under the finger by then. The same button twice still acts twice, so ask first where that costs something. |
| **Combat Cutscene & Hotkeys Shell** | `src/hub/CombatCutsceneShell.tsx` + `combatCutsceneShell.css` | Portaled (`createPortal(..., document.body)`) `<CombatCutsceneModal />` (side-by-side Attacker vs. Defender art, HP bars, stamps, `Peek Board` [`P`], `Turn Cutscenes Off`) and `<HotkeysGuideModal />` (`?` cheat sheet). |
| **Tabletop Preferences & Hotkey Guards** | `src/hub/useTabletopPreferences.ts` | `useCutscenesPreference(gameId)` (`localStorage`-persisted Cutscenes ON/OFF toggle for `<GameMenu />`) and `isTypingInInput(event)` safe keyboard guard. |
| **Module Contract** | `src/hub/types.ts` + `src/games/registry.ts` | `GameModule` metadata (`id`, `coverImage`, `genreGroup`, `architectureSummary`, `features`, `React.lazy` `Component`) automatically wired into Home Screen, URL routing, ErrorBoundary, and LAN discovery. |

---

## 3. Flagship Reference Blueprints

When building or upgrading a specific pattern, copy the proven structure from the matching exemplar:

* **Full-screen map + floating HUD + hotkeys** → Study `src/games/spirit-island/components/SteamFlowBar.tsx`, `SpiritCornerHub.tsx`, `SpiritSheetOverlay.tsx`, and `steamLayout.css`.
* **Cropping regions/cards from a single high-res board WebP via SVG `viewBox`** → Study `L0_CROPS`, `Level0SiteArt`, and `BirdTempleArt` in `src/games/lost-ruins-of-arnak/components/ArnakBoard.tsx`.
* **Unified legal-target highlighting (`BoardTargets` + `BoardHandlers`)** → Study `src/games/lost-ruins-of-arnak/components/ArnakBoard.tsx` and `LostRuinsOfArnakApp.tsx`.
* **Deluxe SVG hex board + staged round/dice animation + Icon Guide modal** → Study `src/games/castles-of-burgundy/EstateBoard.tsx`, `CobIcons.tsx`, and `CastlesOfBurgundyApp.tsx`.
* **Visual scenario picker + sculpted miniature meeples + sequential combat dice + contextual unit/terrain help card** → Study `src/games/battle-of-hoth/HothApp.tsx`, `HothBoard.tsx`, and `HothHelpCard.tsx`.
* **Staged tabletop setup waves (base board → bases → tracks → Galaxy Row → fanned opening hand)** → Study `SWDB_SETUP_WAVES` and `useSetupChoreography` in `src/games/star-wars-deckbuilding/StarWarsDeckbuildingApp.tsx`.
* **4K 3D-relief stitched board + Region Miniatures Inspector + Animated Battle Arena with `Peek Board`** → Study `WotrMiddleEarthBoard.tsx`, `WotrMiniatures.tsx`, and `WotrBattleModal.tsx` in `src/games/war-of-the-ring/`.
* **Organic feathered island over Celtic Sea + hexagonal SVG slots + CoB/Arnak VP Race Track + toggleable Tips (`G`) + Cutscenes ON/OFF + full Hotkeys** → Study `src/games/rebirth/RebirthApp.tsx`, `RebirthOverlays.tsx`, and `src/hub/useTabletopPreferences.ts`.
* **Embroidered silk-linen cloth map + interlocking quadratic-Bezier SVG regions + laying-flat border roads + porcelain ruler tokens + woven border VP & Favored Suit tracks** → Study `AfghanistanClothMap` and `.pp-silk-cloth` in `src/games/pax-pamir/PaxPamirApp.tsx` and `pamir.css`.
* **Shared portaled Combat Cutscene & Hotkeys Shell across battle/arena games** → Study `src/hub/CombatCutsceneShell.tsx`, `src/games/battle-of-hoth/HothApp.tsx` (custom dice inside modal), `src/games/toy-battle/ToyBattleApp.tsx`, and `src/games/tag-team/TagTeamApp.tsx`.

---

## 4. Asset & Steam Workshop Optimization Pipeline

All game art MUST be stored locally under `public/assets/` as optimized **WebP** — never hotlink external Steam/Imgur/Google Drive URLs at runtime.

1. **Directory layout**:
   * Game assets: `public/assets/<game-id>/` (boards, sliced cards, tokens, meeples, reference sheets).
   * Hub cover banner: `public/assets/hub/cover-<game-id>.webp` (**16:9, 960×540**, subtle bottom/side readability vignette so Hub card text pops).
2. **Extracting from Steam Workshop (TTS mods)** when requested:
   * Rewrite legacy `http://cloud-3.steamusercontent.com/` URLs → `https://steamusercontent-a.akamaihd.net/` and `http://drive.google.com/uc?id=` → `https://drive.google.com/uc?export=download&id=`.
   * Slice sprite sheets cleanly with Pillow (`PIL.Image`) into individual WebPs (cards ~240–360px wide, tokens 96–160px with circular alpha masks where appropriate, boards max ~1400–2000px wide, quality 80–86).
   * Keep raw downloads in temporary scratch directories outside the repository — **never commit `.img`, `.bin`, `.tmp`, or uncompressed PNGs > 1 MB**.
   * Target **1–5 MB total** per game asset folder so pages load instantaneously over LAN.
3. **Visual QA**: Always inspect cropped sample assets (cover banner, first card, circular token, board crop) before wiring them in to catch stray borders, clipped icons, or opaque corners.

---

## 5. Architecture & Code Standards

### 5.1 Folder Structure per Game (`src/games/<game-id>/`)
```text
src/games/<game-id>/
├── index.ts              # GameModule export with React.lazy Component & coverImage
├── types.ts              # Pure serializable state, action, and card/board types
├── data.ts               # Static cards, maps, scenarios, PAMIR/GAME_ASSETS paths
├── engine.ts             # Pure deterministic reducer & legal-move queries (zero React imports!)
├── ai.ts                 # (Optional) Tactical AI opponent operating purely on engine state
├── engine.test.ts        # Vitest suite: rules, edge cases, deterministic seeds, full AI self-play
├── <Game>App.tsx         # Setup/Lobby + Active Tabletop UI
├── <Game>Board.tsx       # Focused interactive SVG/layered board component
├── <Game>Modals.tsx      # Inspectors, Reference Aids, Contextual Help Card
└── <game>.css            # Scoped CSS prefix (e.g. .si-, .cob-, .hoth-, .pp-)
```

### 5.2 Engineering Rules & Guardrails
* **Pure, serializable state**: `GameState` must be plain JSON (no `Map`, `Set`, functions, or class instances) so LAN SSE sync (`useLanRoom`) and snapshots work seamlessly.
* **Hooks order**: Declare ALL React hooks (`useState`, `useMemo`, `useEffect`, `useCallback`, `useLanRoom`) at the top of `<Game>App.tsx` — never after an early `if (!gameState) return ...`.
* **StrictMode-safe animations & timers**: Always clear `setTimeout` / `requestAnimationFrame` / `setInterval` in `useEffect` cleanup; guard async callbacks with an `alive` ref.
* **Who moves the computer players**: exactly one device, the one where `lan.runsComputers` is true. That is the host, or somebody else while the host is gone, so a closed laptop never stops the match. Choose the move inside `lan.mutateShared((now) => ..., undefined, true)` from the newest state, and do nothing there when no computer is to move. No other timer, clean-up or phase change may depend on the host's screen.
* **Scoped CSS**: Prefix every CSS class with a short unique game namespace (e.g. `.pp-`, `.hoth-`, `.arnak-`, `.cob-`) to prevent cross-game style leaks.
* **Keyboard, Accessibility & Copy Polish**: Register a single capture-phase `Escape` listener (`window.addEventListener('keydown', fn, true)`) to cleanly close modals, choice prompts, drawers, or Peek Board; expose `role="dialog"`, `aria-modal`, and uniquely labeled close buttons on every modal, choice prompt, pile viewer, and slide-over drawer; keep base/region headers wrapping cleanly so titles never truncate to 1–2 letters (`H...`, `Co...`); keep AI turns showing calm `AI TURN` status (never leaking player-style `RESOLVE` prompts or painting toasts over open Chronicle drawers); and enforce clean 2nd-person `"You"` (`Your`, `You play/win/go/deal`) and singular/plural counts (`1 Ship` vs `2 Ships`, `1 Explorer` vs `2 Explorers`, plural unit verb agreement).

---

## 6. Step-by-Step Workflow: Creating or Upgrading a Game

1. **Audit & Plan**:
   * Identify the core tabletop loop (board, cards/hands, dice/tokens, player HUD, win conditions).
   * Pick the matching visual layout archetype from Section 3 (full-bleed map, SVG board + crops, hex grid, or tableau + market).
2. **Prepare Assets**:
   * Slice/generate WebPs into `public/assets/<game-id>/` and create a 960×540 `public/assets/hub/cover-<game-id>.webp`.
   * Visually verify sample crops.
3. **Build / Preserve Pure Engine & Tests**:
   * Implement deterministic seeded setup (`createRng`), legal-target queries (for glowing board targets!), pure action reducer, and AI turn helper.
   * Keep existing unit tests 100% green when upgrading an existing game; add tests for any new mechanics and an end-to-end AI smoke test.
4. **Build the Visual Tabletop UI**:
   * Setup screen: the game's own picture and heading, `<WaysToPlay>` for the ways to play, visual scenario/faction pickers, `<SeedInputRow />`. In a room: `<TableRoom>` with a `guide.ts` of 4 to 6 how-to cards.
   * In-game topbar: slim status/score bar + `<GameMenu theme="..." seed={...} lan={...} />`.
   * Board: staged tabletop setup waves (`useSetupChoreography` + `<SetupStageToast />`), interactive glowing targets, tactile SVG/WebP pieces/meeples, animated dice (`RollingDie`), fanned card hand (`CardHandFan`), contextual inspector/help card.
   * Wire `useLanRoom<State>` for rooms (`?game=<id>&room=<CODE>`), with `<TurnLine>`, `<AwayNote>`, `useGlide` and `<FinalCount>` so that somebody who has never played can follow on a phone.
   * `:hover` rules work only with a mouse (`vite.config.ts` wraps them): nothing a phone needs may appear on hover alone.
5. **Register in the Hub**:
   * Export `GameModule` in `src/games/<game-id>/index.ts` (including `coverImage`, `genreGroup`, `architectureSummary`, `features`) and add to `GAME_REGISTRY` in `src/games/registry.ts`.
   * Update the game table in `README.md`.
6. **Mandatory Verification Checklist**:
   * `npx tsc --noEmit` — **0 TypeScript errors**.
   * `npx vitest run` — **all tests passing** (especially the game's `engine.test.ts`).
   * `npx vite build` — **clean production build** with proper code-split chunk.
   * **Live Dev Server Check**: Verify `http://127.0.0.1:5173/` serves the app module, hub cover, and key WebP assets with `HTTP 200`.
