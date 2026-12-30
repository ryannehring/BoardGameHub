---
name: boardgame-hub-design
description: >-
  Use this skill whenever creating a new board game or upgrading an existing game
  in BoardGameHub. Applies the shared design philosophies from Spirit Island,
  Lost Ruins of Arnak, Castles of Burgundy, and Battle of Hoth (full-bleed tactile
  boards, GameMenu topbars, CardHandFan, RollingDie choreography, contextual help
  inspectors, WebP Workshop asset optimization, LAN sync, and Vitest verification).
---

# BoardGameHub Game Design & Upgrade Skill

Follow the canonical architecture and design philosophies in [tool.md](../../../tool.md) whenever adding or upgrading a game in this repository.

## Quick Execution Checklist

1. **Read the full blueprint**: Open [tool.md](../../../tool.md) and [COMBAT_CUTSCENES_AND_HOTKEYS.md](../../../docs/playbooks/COMBAT_CUTSCENES_AND_HOTKEYS.md) for the exact patterns from Spirit Island, Lost Ruins of Arnak, Castles of Burgundy, Battle of Hoth, and War of the Ring.
2. **Reuse `src/hub/` primitives** instead of rebuilding them:
   * `GameMenu` (`src/hub/GameMenu.tsx`) for a clean Spirit-Island-style in-game topbar menu (LAN link, Seed copy, Cutscenes ON/OFF toggle, Hotkeys guide, Rules/Help, Log, New Game, Home). Keep desktop topbars single-row (`flex-wrap: nowrap` above `1180px`) so `<GameMenu />` never wraps and clips its dropdown.
   * `CombatCutsceneModal` & `HotkeysGuideModal` (`src/hub/CombatCutsceneShell.tsx`) for portaled (`document.body`) side-by-side Combat/Action Cutscenes with mandatory bottom-anchored `Peek Board` (`P` → `Return to Cutscene`), `Turn Cutscenes Off`, and `?` Keyboard Hotkeys cheat sheets.
   * `useCutscenesPreference` & `isTypingInInput` (`src/hub/useTabletopPreferences.ts`) for persistent `Cutscenes: ON / OFF` settings and safe keyboard hotkey guards.
   * `CardHandFan` (`src/hub/CardHandFan.tsx`) for jitter-free card hands; whenever hand cards contain interactive corner `ⓘ`/zoom triggers or footer CTA buttons, flatten fan rotation (`maxStepDeg={0}`, `maxHalfSpreadDeg={0}`, `arcDepth={0}`, `maxDropPx={0}`) and cap hover lift to `0px` to `-6px` so buttons never teleport out from under the cursor.
   * `RollingDie` / `RollingCustomDie` (`src/hub/RollingDie.tsx`) for StrictMode-safe dice animations synced with board effects.
   * `useSetupChoreography` + `SetupStageToast` (`src/hub/useSetupChoreography.tsx`) so new matches start on the base board and deal/drop pieces in staggered waves (with Skip, mid-game bypass, and reduced-motion support).
   * `useLanRoom` (`src/hub/useLanRoom.ts`) + `createRng` / `SeedInputRow` (`src/hub/random.ts`, `src/hub/SeedControls.tsx`) for deterministic LAN-ready multiplayer.
   * `useSeedForOneGame` (`src/hub/useSeedForOneGame.ts`) whenever the App component holds the `SeedInputRow` text: it empties the box once a game appears, so a seed deals one game and later games are not the same shuffle again.
   * `WaysToPlay` (`src/hub/waysToPlay.tsx`), `TableRoom` / `NextGame` / `roomSeats` (`src/hub/tableRoom.tsx`), `GameGuide` / `TurnLine` / `Moment` / `AskFirst` / `AwayNote` / `useTableTurn` / `useHandOver` (`src/hub/tableCoach.tsx`), `FinalCount` (`src/hub/finalCount.tsx`), `useKeptMatch` (`src/hub/keptMatch.tsx`) and `useGlide` (`src/hub/useGlide.ts`) for everything a friend with a phone needs who has never played the game (next point). `src/games/cascadia/` shows all of them in use.
   * **Somebody who has never played opens the link on a phone.** Every game has to pass this:
     - They type a name, see who else is there and what they wait for, and can leaf through 4 to 6 how-to cards (`guide.ts`). The same cards are behind the "?" during the whole match.
     - The ways to play have the same names everywhere (`WaysToPlay`): "With friends", "TV and phones", "Against the computer", "One device for all". No LAN, Hot-Seat, AI or Bot in anything a player reads.
     - One plain line always says whose turn it is and what they do now, and a tap on it tells what happened since the last turn. The phone buzzes when its turn comes.
     - Pieces travel (`data-glide`), a computer player takes one visible step at a time, and dice, reveals and pauses are never shortened. Fast means that every tap answers at once.
     - Nobody can stop the match by leaving: computer players run where `lan.runsComputers` is true, the computer can stand in for somebody who is gone, and whoever comes back or comes late takes over again.
     - What costs something and cannot be taken back asks once, on every screen size. A disabled button says why.
     - The end leaves the last move in sight, counts the points kind by kind, says why somebody won, and `NextGame` leads the whole room back to the waiting room.
3. **Apply the 3-Tier Tabletop Layout, Authentic Tactile Physical Boards, Cutscene Pop-ups & Keyboard Hotkeys**:
   * **Authentic Physical Board Materiality & Tabletop Fidelity (Pax Pamir / WotR / Rebirth Standard)**: Never substitute generic dark CSS boxes or schematic UI panels for a game's physical board. Render a true-to-life tactile board surface matching the real game's theme and materials—e.g. embroidered cream silk-linen cloth with stitched floral borders & watercolor relief (`cloth-map-silk.webp` in Pax Pamir 2E), 4K directional-light 3D-relief cartography (`board-hd.webp` in War of the Ring), organic feathered coastal islands over painted sea (`bg-celtic-sea.webp` in Rebirth), jungle parchment (Arnak), illustrated terrain/battlefield maps (Spirit Island, CoB, Hoth, Toy Battle), bathymetric ocean charts, subterranean mine strata, or illustrated storybook cloth tables.
   * **Text-Free Painted Art + Seamless Vector Overlays + 3D Tabletop Pieces**: Generate strictly flat 90° orthographic **text-free** board art, measure exact inner frame bounds programmatically, and align exact interlocking SVG region polygons / dotted border seams / pointy-top hexes + razor-sharp vector typography directly onto the material. Rest physical 3D cutout pieces (resin blocks, laying-flat roads across border seams, wooden cylinders, white porcelain ruler discs, painted miniatures) directly on the surface with soft tabletop drop shadows (`pointer-events: none` on piece clusters so clicks hit the underlying region cleanly), weave VP & favor tracks into the embroidered border or open margins, move extra tips into a toggleable **`Tips & Scoring` (`G`)** pop-up, and ship click-to-inspect **Region / Space Miniatures Pop-ups**.
   * **Combat / Damage / Action Cutscene Pop-ups + Settings Toggle**: In games with combat, direct damage, sieges, area ravages, or major scoring events (e.g., War of the Ring battles, SWDB ship/base attacks, Spirit Island land ravages/damage, Rebirth castle/mission scoring), show a visual pop-up with both sides' actual entity artwork/miniatures (never generic currency/meeple stand-ins) and animated dice/damage resolution—plus a mandatory **bottom-anchored (`bottom: 18px`) `Peek Board`** toggle (`P` → `Return to Cutscene`) AND a persistent **`Cutscenes: ON / OFF`** setting in `<GameMenu />`. Trigger cutscenes from exact engine events or pre-mutation snapshots (never loose log regexes), and check `nextStackSize > prevStackSize` before firing capture cutscenes.
   * **Keyboard-First Hotkeys & Dialog Semantics**: Ship full keyboard play (`1–9` cards/options, `Arrows`/`Tab` legal targets, `Enter`/`Space` confirm, capture-phase `Esc` cancel/close/un-peek, `P` Peek Board on both cutscenes & choice modals, `G` Rules/Tips, `H` Hand tuck, `L` Chronicle, `+/-`/`0` zoom, `?` Hotkeys cheat sheet) guarded with `isTypingInInput(e)`. Every modal, choice prompt, pile viewer, and slide-over drawer must expose `role="dialog"`, `aria-modal`, and a uniquely labeled close button.
   * **Card, CSS & Copy Hygiene**: Always render market/row cards upright (never rotated 90° sideways); use non-interactive card wrappers with sibling main-action and `ⓘ`/zoom `<button>` elements (`0` nested buttons); scope card-art image CSS with direct child combinators (`> img`) so overlay coin/icon sprites never blow up; keep status pills clear of corner `ⓘ` buttons; never leak player `RESOLVE` prompts during AI turns; and enforce clean 2nd-person `"You"` and singular/plural grammar (`1 Ship`, `2 Explorers`, `"3 attackers deal"`).
   * Slim sticky top Flow Bar (`GameMenu` + Chronicle drawer toggle badge) + Contextual Prompt/Action Ribbon + full-width interactive board that keeps the **Opponent Zone, Board/Market, Played Row, and Player Hand on one desktop screen** without scrolling to see your hand (no permanent log sidebars; show opponent public hand/deck/discard card stacks visibly).
   * **Never silently auto-resolve choices or actions (*Lost Ruins of Arnak* principle)**: For every "choose one" ("this or that"), optional, or single-target triggered card ability, always show the explicit choice/confirmation UI even when only one option/target is currently legal (disable unavailable options with a concise reason) so players see how the card works and witness every action.
   * Ship a single `<Game>HelpCard.tsx` for both click-anywhere object inspection (sibling zoom triggers, never nested `<button>`) and tabbed Quick Rules/Catalog browsing, plus `Escape` keyboard dismissal.
   * When draft/turn order matters during setup, include `1st / 2nd` badges and a 1-click `⇄ Swap` button in both Local/AI setup and LAN Lobby.
   * For rules bugs, card ability audits, or state/UI debugging, also follow `.agents/skills/boardgame-hub-debug/SKILL.md`.
4. **Optimize visual assets locally**:
   * Save cropped WebP art under `public/assets/<game-id>/` and a 960×540 16:9 banner at `public/assets/hub/cover-<game-id>.webp`.
   * Prefer tactile pieces/meeples, glowing direct-click board targets (with lock-reason pills for blocked spaces), and visual scenario/faction setup cards over walls of text.
5. **Keep engine pure & verify everything**:
   * Separate pure serializable `engine.ts` from React UI; keep all hooks above early returns; move computer players only where `lan.runsComputers` is true.
   * Register the lazy `GameModule` in `src/games/registry.ts` and update `README.md`.
   * Verify with:
     ```bash
     npx tsc --noEmit && npx vitest run && npx vite build
     ```
6. **Companion Skills**:
   * Visual asset generation, slicing & contact-sheet audits: `.agents/skills/boardgame-hub-assets/SKILL.md`
   * AI heuristics, visibility toasts & self-play suites: `.agents/skills/boardgame-hub-ai/SKILL.md`
   * Live browser QA & full-round vs-AI playtesting: `.agents/skills/boardgame-hub-qa/SKILL.md`
