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

---

## 1. Core Design Philosophies

### 1.1 Board-First, Full-Bleed Canvas (No Permanent Clutter)
* **The game board is the hero.** Give the map, tableau, or playfield maximum viewport area (see `src/games/spirit-island/components/steamLayout.css`: `100dvh × 100vw`, `grid-template-rows: 72px minmax(0, 1fr)`).
* **Eliminate permanent sidebars and dense top button bars.** Use a slim top status/flow bar (~56–72px) showing only active phase, round/turn, key global tracks, player score pills, and a single **Menu** button (`<GameMenu />`).
* **Use floating overlays, corner hubs, and collapsible drawers** for secondary information (logs, full player sheets, rulebooks, discard piles, reference aids) so players open them on demand without shrinking the board.
* **Show the next action clearly.** Pair a concise contextual prompt ribbon (*what to do right now*, e.g. Spirit Island's `SteamLeftRibbon`) with one prominent primary phase/confirm button and direct board highlights.

### 1.2 Tactile, Visual Components Over Text Boxes
* **Never use plain text circles or generic HTML tables for physical game pieces.** Render real illustrated cards, sculpted meeples/miniatures (Battle of Hoth `HothBoard.tsx`), wooden/brass tokens, silver coins, hex tiles (Castles of Burgundy `EstateBoard.tsx`, `CobIcons.tsx`), or cropped board art (Arnak `ArnakBoard.tsx`).
* **Direct manipulation on the board.** When an action requires picking a hex, region, worker space, card, or target unit, glow every legal target directly on the board (`BoardTargets` pattern in Arnak / `moveHexes` & `targets` sets in Hoth) so players click the space itself instead of dropdown forms.
* **Visual Setup & Scenario Selection.** First screens should be clean, visual, and scannable: mode tabs (`Solo / vs AI`, `Local`, `LAN`), visual scenario/map cards with miniature previews and badges (Battle of Hoth), faction/character cards, and `<SeedInputRow />` — never a wall of setup paragraphs.

### 1.3 Progressive Disclosure & In-Context Inspection
* **Click-to-inspect everything.** Players should never have to guess what an icon, tile, unit, terrain hex, or card does:
  * **Card / Tile Zoom Modal or Hover Preview** (Arnak `FocusActionOverlay`, Castles of Burgundy `ResourceInspectorModal`, Pax Pamir card zoom).
  * **Contextual Help Card** (Battle of Hoth `HothHelpCard.tsx`): clicking a unit, badge, or terrain opens a focused quick-reference sheet showing movement, combat dice, cover, and special traits.
  * **Official Reference Sheets inside the Menu**: When official Workshop player aids exist, include them as optimized WebP images in a modal triggered from `<GameMenu />`.

### 1.4 Choreographed Feedback (Dice, Cards & Combat)
* **Fanned Card Hands (`CardHandFan`)**: Render hands in a gentle parabolic arc with spring lift on hover/keyboard focus, zero click-focus stickiness, and automatic mobile flattening.
* **Staged Dice & Combat Reveals**: Don't silently mutate numbers when dice roll. Tumble dice visibly (`RollingDie` / `RollingCustomDie`), reveal outcomes sequentially, and pulse the affected board space (`activeRollPulse` in Hoth, `RoundAnimState` `rolling → flying → landed` in Castles of Burgundy) so players immediately see *what rolled* and *what effect it triggered*.
* **Respect `prefers-reduced-motion`**: Keep animations snappy or instant when reduced motion is enabled, and make sure every `useEffect` timer cleans up safely under React 18 StrictMode.

### 1.5 Clean Topbar with Shared Spirit-Island-Style `<GameMenu />`
* Every game uses `src/hub/GameMenu.tsx` instead of scattering `Rules`, `Undo`, `Seed`, `LAN Link`, `New Game`, and `Home` buttons across the top header.
* Top bar keeps only live gameplay HUD (phase, turn/round, tracks, scores, optional single primary action) + `<GameMenu />`.

---

## 2. Shared BoardGameHub Primitives (Reuse First!)

Always check `src/hub/` before writing bespoke infrastructure:

| Primitive | File | What It Provides |
| :--- | :--- | :--- |
| **Game Menu** | `src/hub/GameMenu.tsx` + `gameMenu.css` | Spirit-Island-style popover menu with 10 themes (`forest`, `burgundy`, `maritime`, `ice`, `arena`, `arcade`, `temple`, `galactic`, `industrial`, `wonderland`), LAN room status + 1-click invite link copy, 1-click Seed copy, custom `actions[]`, `infoItems[]`, New Game / Leave Room, and Back to Hub. |
| **Fanned Card Hand** | `src/hub/CardHandFan.tsx` + `cardHandFan.css` | Symmetrical fan rotation, parabolic drop, auto overlap by hand size, non-jittery hover/focus-visible lift (`CardHandSlot` outer frame + inner lift), mobile wrap/scroll fallback. |
| **Animated Dice** | `src/hub/RollingDie.tsx` + `rollingDie.css` | `RollingDie` (1–6 pips) & `RollingCustomDie` (custom icon/image faces) with `rollKey`, `delayMs`, `durationMs`, landing bounce, and StrictMode-safe cleanup. |
| **Combat FX** | `src/hub/BattleEffects.tsx` + `battleAnimations.css` | Reusable hit flashes, floating damage/retreat callouts, and battle choreography helpers. |
| **Seeded RNG & UI** | `src/hub/random.ts` + `SeedControls.tsx` | `createRng(seed)`, `resolveGameSeed(input)`, `shuffleWithRng`, `<SeedInputRow />`, `<SeedBadge />` for deterministic replays & bug repros. |
| **LAN Multiplayer** | `src/hub/useLanRoom.ts` + `lanSync.ts` | Auto-join `?room=CODE`, SSE real-time state sync, lobby creation/joining, seat claiming (`claimSeat`), and `mutateShared(fn)` for synchronized moves. |
| **Module Contract** | `src/hub/types.ts` + `src/games/registry.ts` | `GameModule` metadata (`id`, `coverImage`, `genreGroup`, `architectureSummary`, `features`, `React.lazy` `Component`) automatically wired into Home Screen, URL routing, ErrorBoundary, and LAN discovery. |

---

## 3. Flagship Reference Blueprints

When building or upgrading a specific pattern, copy the proven structure from the matching exemplar:

* **Full-screen map + floating HUD + hotkeys** → Study `src/games/spirit-island/components/SteamFlowBar.tsx`, `SpiritCornerHub.tsx`, `SpiritSheetOverlay.tsx`, and `steamLayout.css`.
* **Cropping regions/cards from a single high-res board WebP via SVG `viewBox`** → Study `L0_CROPS`, `Level0SiteArt`, and `BirdTempleArt` in `src/games/lost-ruins-of-arnak/components/ArnakBoard.tsx`.
* **Unified legal-target highlighting (`BoardTargets` + `BoardHandlers`)** → Study `src/games/lost-ruins-of-arnak/components/ArnakBoard.tsx` and `LostRuinsOfArnakApp.tsx`.
* **Deluxe SVG hex board + staged round/dice animation + Icon Guide modal** → Study `src/games/castles-of-burgundy/EstateBoard.tsx`, `CobIcons.tsx`, and `CastlesOfBurgundyApp.tsx`.
* **Visual scenario picker + sculpted miniature meeples + sequential combat dice + contextual unit/terrain help card** → Study `src/games/battle-of-hoth/HothApp.tsx`, `HothBoard.tsx`, and `HothHelpCard.tsx`.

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
* **LAN AI ownership**: When AI seats exist inside a LAN room, **only the host client** (`lan.lobby?.hostClientId === lan.clientId`) drives AI turns via `lan.mutateShared` so two browsers never double-step the AI.
* **Scoped CSS**: Prefix every CSS class with a short unique game namespace (e.g. `.pp-`, `.hoth-`, `.arnak-`, `.cob-`) to prevent cross-game style leaks.
* **Keyboard & accessibility**: Support `Escape` to close modals/selections, clear `:focus-visible` outlines, `aria-label` on icon buttons, and `prefers-reduced-motion` fallbacks.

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
   * Setup screen: visual hero banner, mode tabs (`Solo / AI`, `Local`, `LAN`), visual scenario/faction pickers, `<SeedInputRow />`.
   * In-game topbar: slim status/score bar + `<GameMenu theme="..." seed={...} lan={...} />`.
   * Board: interactive glowing targets, tactile SVG/WebP pieces/meeples, animated dice (`RollingDie`), fanned card hand (`CardHandFan`), contextual inspector/help card.
   * Wire `useLanRoom<State>` for instant LAN play (`?game=<id>&room=<CODE>`).
5. **Register in the Hub**:
   * Export `GameModule` in `src/games/<game-id>/index.ts` (including `coverImage`, `genreGroup`, `architectureSummary`, `features`) and add to `GAME_REGISTRY` in `src/games/registry.ts`.
   * Update the game table in `README.md`.
6. **Mandatory Verification Checklist**:
   * `npx tsc --noEmit` — **0 TypeScript errors**.
   * `npx vitest run` — **all tests passing** (especially the game's `engine.test.ts`).
   * `npx vite build` — **clean production build** with proper code-split chunk.
   * **Live Dev Server Check**: Verify `http://127.0.0.1:5173/` serves the app module, hub cover, and key WebP assets with `HTTP 200`.
