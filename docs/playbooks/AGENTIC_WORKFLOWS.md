# BoardGameHub Agentic Workflows

This guide maps how `AGENTS.md`, `tool.md`, and the 5 workspace skills in `.agents/skills/` fit together across the full lifecycle of building, debugging, polishing, and shipping games in `BoardGameHub`.

## Lifecycle Overview

```text
  AGENTS.md (always-on rules, invariants, command cheatsheet, skill router)
      │
      ├── 1. Build / Upgrade Game ──────► .agents/skills/boardgame-hub-design/SKILL.md (+ tool.md)
      ├── 2. Generate / Audit Assets ───► .agents/skills/boardgame-hub-assets/SKILL.md (+ scripts/)
      ├── 3. Debug Rules & Cards ───────► .agents/skills/boardgame-hub-debug/SKILL.md
      ├── 4. Tune & Test AI ────────────► .agents/skills/boardgame-hub-ai/SKILL.md
      └── 5. Live Browser QA ───────────► .agents/skills/boardgame-hub-qa/SKILL.md (+ QA_PLAYTEST_PLAYBOOK.md)
```

## Standard End-to-End Delivery Loop

1. **Scope & Ground Truth**
   - Read the relevant skill(s) before touching code.
   - For rules or card bugs, verify printed assets (`public/assets/<game-id>/`) against `data.ts`, `engine.ts`, `ai.ts`, and `<Game>App.tsx`.
2. **Implement Purely & Reusably**
   - Keep `engine.ts` pure, deterministic (`createRng(seed)`), and JSON-serializable.
   - Reuse `src/hub/` primitives (`GameMenu`, `CardHandFan`, `RollingDie`, `SeedControls`, `useSetupChoreography`, `useLanRoom`).
   - Follow accessibility invariants: zero nested `<button>`, sibling `ⓘ` inspect buttons, explicit player choice prompts.
3. **Audit Assets Visually**
   - Run `node .agents/skills/boardgame-hub-assets/scripts/audit-assets.mjs` for path and CSS sizing integrity.
   - Run `make-contact-sheets.py /tmp/bgh-sheets --game <id>` and inspect every new cutout or card image visually.
4. **Prove with Deterministic Vitest Suites**
   - Add targeted unit tests for every rule/card fix.
   - Include full **2P and max-player (4P) AI self-play tests** (plus Solo/Co-op where applicable) to guarantee zero stalls, prompt deadlocks, or illegal moves.
5. **Live Browser QA**
   - Run the dev server (`npm run dev`) and playtest live at `http://localhost:5173/` across desktop viewports (`1440×900` and `1024×768`).
   - Confirm `0` console errors, `0` page errors, `0` failed `/assets/` requests, clean layout bounds, and readable AI turn pacing/toasts.
6. **Ship Cleanly**
   - Run `npx tsc --noEmit && npx vitest run && npm run build`.
   - Confirm no temporary `.zip` archives, scratch images, or `dist/` artifacts are staged, then commit and push to `main`.
