---
name: boardgame-hub-qa
description: >-
  Live browser QA and multi-AI playtesting workflow for BoardGameHub games.
  Use whenever live-testing one or all 17 games on http://localhost:5173/,
  playing a full round vs 1-3 AI opponents, checking desktop viewports
  (1440x900 / 1280x800 / 1024x768), auditing console/network errors, inspect
  modals, hover clipping, or compiling a bug and improvement report.
---

# BoardGameHub Live Browser QA & Playtesting Skill

Use this structured workflow to catch real visual, interactive, responsive, and AI bugs that unit tests alone cannot see. For full checklists and common traps, see [QA_PLAYTEST_PLAYBOOK.md](../../../docs/playbooks/QA_PLAYTEST_PLAYBOOK.md).

## Prerequisites

1. Ensure the Vite dev server is running (`npm run dev` as a background daemon) on `http://localhost:5173/`.
2. Run the instant 17-game structural compliance & physical board materiality checks:
   ```bash
   node .agents/skills/boardgame-hub-qa/scripts/audit-wave-compliance.mjs
   node .agents/skills/boardgame-hub-qa/scripts/audit-board-fidelity.mjs
   ```
3. Delegate live UI testing to the `browser` subagent (never scrape or probe localhost with `curl` as a substitute for visual inspection).
4. Always attach listeners for:
   - `console.error`
   - uncaught `pageerror`
   - failed HTTP responses (`status >= 400`, especially under `/assets/`)
5. During Cutscene & Hotkey QA specifically verify:
   - Board dimensions do **not** shrink or shift while a Cutscene or Hotkeys modal is open (portal check).
   - `<GameMenu />` dropdown never clips past `x < 0` or `x > innerWidth` on desktop `1440×900`.
   - On-screen `<kbd>` hints match the `?` Hotkeys modal bindings verbatim, and cutscene subtitles show the newest event with zero `null`/`undefined` text on wild/joker pieces.

---

## Mode A: Multi-Game Sweep (Hub + All 17 Games)

Use when validating a repo-wide asset drop, CSS theme pass, or pre-release sweep.

1. **Hub Home (`http://localhost:5173/`)**:
   - Confirm all 17 game cards render and every cover `<img>` satisfies `complete && naturalWidth > 0`.
2. **Each Game (`/?game=<id>`)**:
   - Verify the Setup screen renders cleanly with 0 console/page/network errors.
   - Launch a default Local/AI match and enter the **active game board**.
   - Measure key container bounds (`main` board height vs bottom dock height, right-edge horizontal clipping, sidebar wrapping) at desktop viewport (`1440×900` and watch for `<= 1120px` responsive breakpoint bugs).
   - Check every visible `<img>` and SVG `<image>` for `naturalWidth === 0` or giant unstyled `128×128` / `500×700` blowups.
3. **Output**: A 17-row status table + exact measured pixel bounds for any layout or asset defect.

---

## Mode B: Deep Full-Round Vs-AI Playtest (Single Game)

Use when the user asks to play a round of a game vs 1–3 AI opponents and collect bugs and improvements.

1. **Setup Verification**:
   - Test changing player count (2P and 4P with 1 Human + 3 AI), faction/scenario selection, `SeedInputRow` placeholder fit, and clicking every `ⓘ` Inspect button on setup cards (verify inspecting never accidentally selects/launches).
2. **Play a Complete Round (Round 1 → Cleanup → Round 2)**:
   - Exercise every core mechanic available in Round 1 (draft/recruit, activate/play, move/travel, discover/sonar, dive/combat, resource/market, pass, round cleanup/reassignment).
   - **Test every `ⓘ` Inspect trigger** on ready, occupied, recruitable, and market cards—verify none trigger the card's primary action or fail silently.
   - **Test hover states & footer CTA buttons** on every card list/grid/fan—watch for top-edge clipping or hover-lift shifting a button out from under the pointer.
   - **Test prompt shortcut buttons & `Peek Board`** (e.g. `"View My Crew"`, `"Jump to Impact Board"`, `"Peek Board"` / `"Return to Battle"`)—verify they switch views cleanly and preserve active combat/modal state.
   - **Test Cutscenes ON/OFF toggle & Keyboard Hotkeys**: Toggle `Cutscenes` ON and OFF in `<GameMenu />` (verifying persistence and streamlined direct-on-board behavior when OFF), and play at least 2–3 actions using keyboard hotkeys (`Arrows`/`Tab`, `Enter`, `Esc`, `P`, `L`, `?`) verifying zero stuck focus and zero interference when typing in inputs.
3. **Audit AI Turns & Chronicle**:
   - Verify AI turns run promptly without stalling or looping.
   - Verify AI turns **do not hijack the human's active tab or focus**.
   - Check visual feedback (AI Action Spotlight Toast, board highlights, non-overlapping placement) and read every Chronicle log line to verify exact targets/rewards and sensible tactical decisions.
4. **Cross-Check Against Source Code Before Reporting**:
   - Before presenting the final bug list, verify every suspected rules/AI/CSS bug directly in `src/games/<game-id>/` (`engine.ts`, `ai.ts`, `*.tsx`, `*.css`) so every finding has an exact file/line root cause and zero false positives.

---

## Report Structure (Before Editing, Unless Told to Fix Immediately)

Organize findings into three concise sections with clickable `file://` links:
1. **Bugs to Fix** (High / Medium / Low — exact location, observed behavior, root cause)
2. **AI Behavior & Pacing** (decision quality, missing action sources, visibility/logging)
3. **UX, Visual & Layout Improvements** (above-the-fold fit, readability, lock reasons, 4-player density)

## Post-Fix Re-Verification

After fixing bugs from a playtest:
1. Re-verify **only the fixed flows** live in the browser (`0` console/page/network errors).
2. Add or update deterministic Vitest regression tests (`src/games/<game-id>/engine.test.ts`).
3. Run `npx tsc --noEmit && npx vitest run && npm run build`.
