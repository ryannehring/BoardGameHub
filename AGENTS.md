---
description: >-
  Workspace rules, architecture map, engineering invariants, and skill router
  for BoardGameHub (17 React + TypeScript + Vite + Vitest board games).
---

# BoardGameHub — Agent Operating Manual (`AGENTS.md`)

`BoardGameHub` is a local-first + LAN multiplayer web tabletop hosting **17 full-rules board games** built with React 19, TypeScript, Vite 6, and Vitest 3.

## Quick Commands

| Task | Command |
|---|---|
| Start dev server (LAN + HMR) | `npm run dev` (`http://localhost:5173/`) |
| Typecheck | `npx tsc --noEmit` |
| Run full test suite | `npx vitest run` |
| Run one game's tests | `npx vitest run src/games/<game-id>/` |
| Production build | `npm run build` |
| Asset path & wiring audit | `node .agents/skills/boardgame-hub-assets/scripts/audit-assets.mjs` |
| Cutscene / hotkey / playmat compliance audit | `node .agents/skills/boardgame-hub-qa/scripts/audit-wave-compliance.mjs` |
| Physical board materiality & fidelity audit | `node .agents/skills/boardgame-hub-qa/scripts/audit-board-fidelity.mjs` |
| Visual asset contact sheets | `python3 .agents/skills/boardgame-hub-assets/scripts/make-contact-sheets.py <output-dir>` |

## Repository Map

- `src/hub/` — Shared Hub primitives (`GameMenu`, `CombatCutsceneShell` [`CombatCutsceneModal` + `HotkeysGuideModal`], `CardHandFan`, `RollingDie`, `SeedControls`, `useSetupChoreography`, `useTabletopPreferences`, `useLanRoom`, `random.ts`). **Always reuse these instead of duplicating.**
- `src/games/<game-id>/` — Self-contained game module:
  - `types.ts` (serializable state & actions), `data.ts` (printed catalog), `engine.ts` (pure deterministic rules), `ai.ts` (automated opponents), `assets.ts` / `*CutoutAssets.ts`, `<Game>App.tsx`, `<Game>HelpCard.tsx`, `*.css`, `engine.test.ts`, `index.ts`.
- `src/games/registry.ts` — Central `GAME_REGISTRY` (all 17 lazy `GameModule`s).
- `public/assets/<game-id>/` — Optimized `.webp` boards, cards, dark-mode `1920×1080` `bg-tabletop.webp` playmats, `128×128` transparent cutouts, and Hub covers (`public/assets/hub/`).
- `server/` — Vite LAN WebSocket room sync plugin (`lanSyncPlugin.ts`).
- `tool.md` — Canonical BoardGameHub UI/UX design philosophy blueprint.
- `docs/playbooks/` — End-to-end agentic workflow & live QA playbooks.
- `docs/audits/` — Historical official-rules audit records.

## Skill Router (Load Before Acting)

Always read the matching skill's `SKILL.md` before starting multi-step work:

| Task | Skill | Supporting Docs / Scripts |
|---|---|---|
| Build a new game or overhaul UI | [boardgame-hub-design](.agents/skills/boardgame-hub-design/SKILL.md) | [tool.md](tool.md), [COMBAT_CUTSCENES_AND_HOTKEYS.md](docs/playbooks/COMBAT_CUTSCENES_AND_HOTKEYS.md) |
| Debug rules, card abilities, or state bugs | [boardgame-hub-debug](.agents/skills/boardgame-hub-debug/SKILL.md) | `docs/audits/` |
| Live browser QA & vs-AI playtesting | [boardgame-hub-qa](.agents/skills/boardgame-hub-qa/SKILL.md) | [QA_PLAYTEST_PLAYBOOK.md](docs/playbooks/QA_PLAYTEST_PLAYBOOK.md) |
| Generate, slice, clean, or audit `.webp` assets | [boardgame-hub-assets](.agents/skills/boardgame-hub-assets/SKILL.md) | `scripts/audit-assets.mjs`, `scripts/make-contact-sheets.py` |
| Build, tune, or verify game AI (`ai.ts`) | [boardgame-hub-ai](.agents/skills/boardgame-hub-ai/SKILL.md) | [AGENTIC_WORKFLOWS.md](docs/playbooks/AGENTIC_WORKFLOWS.md) |

## Non-Negotiable Engineering Invariants

1. **Pure, Deterministic Engines**: Keep `engine.ts` React-free and JSON-serializable. Never use `Math.random()` in engines or ID generators—use `createRng(seed)` from `src/hub/random.ts` and monotonic state counters so LAN rooms and seeds replay deterministically.
2. **Explicit Player Agency (Never Silently Auto-Resolve)**: For every "choose one", optional, or single-target triggered ability, show the explicit choice/confirmation UI (disabling illegal options with a concise reason) rather than silently skipping or auto-picking.
3. **Zero Nested Interactive Elements**: Never place a `<button>` inside another `<button>` or inside a `role="button"` container. Always pair card action buttons with **sibling** `ⓘ` inspect buttons inside a non-interactive wrapper.
4. **Rock-Steady Click Targets**: Avoid large hover-lift transforms on cards containing small footer CTA buttons or corner `ⓘ` triggers (use flat responsive grids for market/shop/tray displays so buttons never shift out from under the pointer).
5. **Respect the Human Player During AI Turns**:
   - Never auto-switch tabs or steal focus when an AI seat is acting.
   - Surface AI moves via non-blocking `pointer-events: none` bottom-right toasts and detailed Chronicle log entries (naming exact cards, rewards, nodes, and zones).
   - Guard AI timers so only the host executes AI turns in LAN rooms.
6. **Clean Desktop Responsive Breakpoints**: Verify desktop layouts at both `1440×900` and `1024×768` so side-by-side boards, docks, and 7-card market rows never collapse or clip horizontally.
7. **Authentic Tactile Physical Boards, Cutscenes Toggle & Keyboard Hotkeys**:
   - **Real Physical Board Materiality (No Generic Dark CSS Boxes as Boards)**: Every game's primary board MUST resemble its real physical tabletop counterpart—embroidered cream silk-linen cloth (`cloth-map-silk.webp` in Pax Pamir 2E), 4K 3D-relief cartography (`board-hd.webp` in War of the Ring), feathered coastal islands over painted sea (`bg-celtic-sea.webp` in Rebirth), jungle parchment (Arnak), illustrated hex/battlefield maps (Spirit Island, CoB, Hoth, Toy Battle), bathymetric ocean charts, subterranean cavern strata, or illuminated parchment/cloth tables. Generate **text-free 90° flat orthographic board art**, measure exact frame bounds programmatically, snap seamless interactive SVG polygons/seams/hexes directly to the art, place **3D cutout pieces casting soft tabletop drop shadows** (`pointer-events: none` on piece clusters so clicks pass cleanly to the region), weave VP/status tracks into the border or open margins, keep extra tips in a toggleable **`Tips & Scoring` (`G`)** pop-up, and ship click-to-inspect **Space / Region Miniatures Pop-ups**.
   - Surface visual Combat / Damage / Scoring Cutscene Pop-ups with a mandatory **`Peek Board`** toggle (`P`) AND a persistent **`Cutscenes: ON / OFF`** setting in `<GameMenu />` (`useCutscenesPreference`).
   - Ship keyboard-first hotkeys (`1–9`, `Arrows`/`Tab`, `Enter`, `Esc`, `P`, `H`, `L`, `G`, `+/-`/`0`, `?` cheat sheet) guarded with `isTypingInInput(e)`.
8. **Asset Hygiene & Clean Commits**:
   - Visually inspect every newly generated or sliced `.webp` cutout on a checkerboard contact sheet before shipping.
   - Never commit `dist/`, temporary scratch files, or raw asset `.zip` archives.
   - Always finish code changes with `npx tsc --noEmit && npx vitest run && npm run build`.
