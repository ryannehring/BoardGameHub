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

1. **Read the full blueprint**: Open [tool.md](../../../tool.md) for the exact patterns from Spirit Island, Lost Ruins of Arnak, Castles of Burgundy, and Battle of Hoth.
2. **Reuse `src/hub/` primitives** instead of rebuilding them:
   * `GameMenu` (`src/hub/GameMenu.tsx`) for a clean Spirit-Island-style in-game topbar menu (LAN link, Seed copy, Rules/Help, Log, New Game, Home).
   * `CardHandFan` (`src/hub/CardHandFan.tsx`) for arched, jitter-free card hands.
   * `RollingDie` / `RollingCustomDie` (`src/hub/RollingDie.tsx`) for StrictMode-safe dice animations synced with board effects.
   * `useLanRoom` (`src/hub/useLanRoom.ts`) + `createRng` / `SeedInputRow` (`src/hub/random.ts`, `src/hub/SeedControls.tsx`) for deterministic LAN-ready multiplayer.
3. **Optimize visual assets locally**:
   * Save cropped WebP art under `public/assets/<game-id>/` and a 960×540 16:9 banner at `public/assets/hub/cover-<game-id>.webp`.
   * Prefer tactile pieces/meeples, direct board target highlights, visual scenario/faction cards, and click-to-inspect contextual help cards over walls of text.
4. **Keep engine pure & verify everything**:
   * Separate pure serializable `engine.ts` from React UI; keep all hooks above early returns; guard host-only AI turns in LAN rooms.
   * Register the lazy `GameModule` in `src/games/registry.ts` and update `README.md`.
   * Verify with:
     ```bash
     npx tsc --noEmit && npx vitest run && npx vite build
     ```
