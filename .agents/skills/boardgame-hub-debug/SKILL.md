---
name: boardgame-hub-debug
description: >-
  Structured reasoning and debugging skill for BoardGameHub games. Use whenever
  investigating broken card abilities, wrong printed stats, silent auto-resolved
  prompts, state-transition bugs, AI stalls, double animations, or desktop
  viewport/scroll layout issues in any game under src/games/.
---

# BoardGameHub Game Feature Debugging & Rules-Audit Skill

Use this structured reasoning workflow whenever a player reports a gameplay bug (for example: *"Princess Leia should let me buy a Rebel card for free, but I had to pay for it"*, *"a card auto-picked without showing me the options"*, or *"dice animate twice"*). Never patch just the single reported card in isolation — **audit the entire class of bug across the game**.

---

## Phase 1: Establish Ground Truth (Printed Assets vs Code)

Bugs in digital board game adaptations almost always come from a mismatch between **what the player reads on the card/board scan** and **what `data.ts` + `engine.ts` actually execute**.

1. **Inspect the actual visual assets first (`public/assets/<game-id>/`)**:
   * When a game displays real card, tile, or base scans, build contact sheets (in a temporary scratch folder outside the repo) and visually read **every** card/tile/base scan in the game — not just the one reported by the user.
   * Record every printed stat (Cost, Attack, Resources, Force, HP, Target Value, Reward), trait, trigger timing (*When you purchase*, *When you play*, *While in play*, *When this defeats a target*, *Exile this unit to…*, *Reveal*, *End of turn*), and exact wording.
2. **Cross-check all 4 layers for every card/ability**:
   * **Layer A — `data.ts`**: Do `cost`, `attack`, `resources`, `force`, `hp`, `targetValue`, `reward`, `traits`, `abilityText`, and `effect`/`abilityId` match the printed asset?
   * **Layer B — `engine.ts`**: Does the `switch` branch actually execute every clause of the printed text (including conditional bonuses, free costs, destination zones like *hand* / *top of deck* / *exile at end of turn*, and dynamic vs play-time modifiers)?
   * **Layer C — `ai.ts`**: Can the AI resolve every prompt type and use every updated ability without stalling or returning the exact same state (`next === state`)?
   * **Layer D — `<Game>App.tsx` + `<Game>HelpCard.tsx`**: Does the UI render a clear prompt for every `PendingPrompt` variant, display live dynamic stats, and keep reference text in sync?

---

## Phase 2: Hunt High-Frequency Digital Tabletop Bug Classes

Systematically check these recurring failure modes while reasoning through the engine:

1. **Placeholder / Approximated Effects**:
   * Cards implemented with a generic fallback effect (`draw-1`, `repair-2`, `next-buy-to-top`) instead of their printed rule (e.g., Princess Leia missing free Rebel purchase, Landing Craft granting both Resources and Repair instead of *Choose one*).
2. **Static vs Dynamic Modifiers**:
   * "While the Force is with you, this unit gains +X Attack" or "While in play, each of your Fighters gains +1 Attack" must be computed **dynamically** in `getEffectiveCardAttack()` (not only checked once when the card is played, in case the Force flips or a Capital Ship enters play later in the turn).
3. **Silent Auto-Resolution (Player Agency Bug)**:
   * Never silently auto-pick a choice or skip an effect just because only 1 option is currently legal (e.g., *Choose: Gain 4 Resources OR Repair 4 damage* when base damage is 0, or *Destroy an enemy Capital Ship* when the opponent has 1 ship).
   * Always present the explicit choice/confirmation UI (like **Lost Ruins of Arnak**), showing all printed options and marking unavailable options disabled with a clear reason so the player sees *how the card works* and *what action occurred*.
4. **Trigger Timing & Zone Leaks**:
   * Check *When you purchase* vs *When you play* vs *When this specific unit defeats a target* vs *At the end of your turn* (e.g., temporary cards that must be exiled at end of turn instead of discarded).
   * Check whether targeting rules exclude non-targetable card types (e.g., Capital Ships in the Galaxy Row have no target value and cannot be bounty-hunted/sabotaged by normal unit attacks).
5. **React StrictMode, Portal & Animation Bugs**:
   * Check for double-firing `useEffect` animations (use monotonic `rollId`/`eventId` refs and proper timer cleanup).
   * Check for hooks placed after early returns or nested `<button>` elements.
   * **Portal full-screen Cutscene / Hotkeys modals to `document.body`** (`CombatCutsceneShell.tsx` does this automatically via `createPortal`) so `position: fixed` overlays never become grid/flex items that shrink the underlying board or get clipped by parent `transform`/`backdrop-filter` containing blocks.
   * **Verify `state.log` order** (`unshift()` → `log[0]` vs `push()` → `log[log.length - 1]`) and **nullable wild/joker stats** (display `.badge` like `'★'`, never raw `null`) in cutscene subtitles.
   * **Multi-return `App.tsx` edits**: Never accidentally inject active-game modals or hotkey closures into Setup or LAN Lobby return blocks when targeting repeated tags like `<HelpCard` or `{refModal}`.
6. **Desktop Viewport, Topbar & Visibility Bugs**:
   * Measure `scrollHeight` vs `innerHeight` at `1440×900` and `1280×800`. The player's hand, played row, central market/board, and opponent's public card counts (hand size, deck size, inspectable discard) should all be visible on one screen on desktop without vertical scrolling.
   * Keep desktop topbars single-row (`flex-wrap: nowrap` above `1180px`) so `<GameMenu />` stays anchored on the right and its dropdown never clips off the left viewport edge, and reset `window.scrollTo({ top: 0, behavior: 'instant' })` when entering an active match from a tall lobby screen.

---

## Phase 3: Reproduce, Fix, and Prove with Deterministic Tests

1. **Write targeted regression tests in `src/games/<game-id>/engine.test.ts`**:
   * Repro the user's exact bug first (e.g., playing Princess Leia with 0 Resources purchases a Rebel card from the Galaxy Row for free, and puts it on top of deck when the Force is with you).
   * Add unit tests for every fixed mechanic: choice prompts with 1 unavailable option, dynamic Force/aura modifiers, self-exile abilities, on-purchase triggers, end-of-turn exile, opponent choices, and illegal target guards.
   * Run a full **AI vs AI self-play test** to completion (`expect(next).not.toBe(state)`) to guarantee zero prompt deadlocks across all cards and bases.
2. **Verify TypeScript, Tests, Build, and Live UI**:
   ```bash
   npx tsc --noEmit && npx vitest run && npx vite build
   ```
   * Capture live headless browser screenshots at desktop resolutions (`1440×900` and `1280×800`) to verify:
     * Zero vertical overflow cutting off the player's hand.
     * Opponent hand/deck/discard stacks and counts clearly visible.
     * Choice/action modals show all options clearly (even when only one is legal).
     * Zero console errors or broken card artwork.
   * For full-round live browser playtests vs AI, follow `.agents/skills/boardgame-hub-qa/SKILL.md`; for AI tactical/deadlock tuning, follow `.agents/skills/boardgame-hub-ai/SKILL.md`; for visual cutout/card-art audits, follow `.agents/skills/boardgame-hub-assets/SKILL.md`.
