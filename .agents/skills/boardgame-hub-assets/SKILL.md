---
name: boardgame-hub-assets
description: >-
  Visual asset generation, sprite-sheet slicing, alpha shadow cleanup, and
  repo-wide asset wiring audit skill for BoardGameHub. Use whenever generating
  new card/token/playmat art with image-generator, slicing WebP assets into
  public/assets/, fixing dark cast-shadow cutouts, or auditing asset quality
  and UI references across games.
---

# BoardGameHub Visual Asset Generation & Audit Skill

Use this workflow whenever adding, replacing, or auditing `.webp` art under `public/assets/`. Never ship generated or sliced sprites without visual contact-sheet verification.

## Standard Asset Specs

| Category | Path Pattern | Dimensions | Format / Notes |
|---|---|---|---|
| Hub Cover | `public/assets/hub/cover-<game-id>.webp` | `960×540` (16:9) | Rich atmospheric banner, zero clipping |
| Tabletop Playmat | `public/assets/<game-id>/bg-tabletop.webp` | `1920×1080` | Dark mode (`luma 20–50`), CSS `cover` + subtle scrim |
| HD 3D-Relief Board | `public/assets/<game-id>/board-hd.webp` | `2048px–2560px` wide | Text-free 4K 2×2 stitched directional-light 3D relief (NW light / SE shadows, volumetric forests, snow peaks, feathered ocean cutout) so `Ctrl+Scroll` zoom (`100–300%`) stays razor-sharp |
| Card Back | `public/assets/<game-id>/cards/card-back-*.webp` | `360×504` (`504×360` landscape) | Match container `aspect-ratio` + `object-fit: cover` |
| Painted Card Art | `public/assets/<game-id>/cards/<card-id>.webp` | `384px` wide (`~3:2` or `5:7`) | WebP quality `88`, zero text/numbers baked in |
| Sculpted Miniatures / Tokens | `public/assets/<game-id>/units/*.webp` or `tokens/*.webp` | `128×128` RGBA | Transparent background (exterior + enclosed interior white pockets cleared), centered (`~84–90%` fill), zero dark shadow blobs |

---

## Workflow 1: Generate Cohesive Painted Card Art in Batches

When replacing placeholder SVG card art (e.g. Drillers' 26 cards):

1. **Inventory every unique card ID** from `src/games/<game-id>/data.ts` and group into 2–4 balanced grids (`2×2`, `3×2`, or `4×2`).
2. **Generate sheets in parallel** via `image-generator` subagents:
   - Specify a **strict uniform grid** with thin solid black gutters (`6px`), zero outer margin, and **zero text, letters, numbers, or UI icons** (so dynamic UI text stays crisp and exact).
   - Match the game's painterly tabletop reference style and color palette.
3. **Auto-slice along gutter minima** into `public/assets/<game-id>/cards/<card-id>.webp`:
   - Detect exact dark gutter column/row centers with Pillow, inset by `~1.1%` gutter padding so zero black border lines bleed onto any card edge, and export `384px`-wide `.webp` (`quality=88, method=6`).
4. **Verify via contact sheet** before wiring into `assets.ts` and `<Game>Art.tsx`.

---

## Workflow 2: Audit Wiring & Visual Quality Across All Games

1. **Run the automated wiring & sizing audit**:
   ```bash
   node .agents/skills/boardgame-hub-assets/scripts/audit-assets.mjs
   ```
   Checks:
   - Every `/assets/...` path referenced in `src/` exists on disk (`0` broken paths).
   - Every Hub `coverImage` in `src/games/*/index.ts` exists.
   - Cutout `<img>` tags have defined CSS sizing classes or inline dimensions (catches giant unstyled `128×128` or `500×700` blowups!).
   - Lists any unreferenced files under `public/assets/` (optional `--orphans`).

2. **Generate visual contact sheets (in a scratch directory outside the repo!)**:
   ```bash
   python3 .agents/skills/boardgame-hub-assets/scripts/make-contact-sheets.py /tmp/bgh-contact-sheets
   ```
   - Renders all `128×128` cutouts on a **bright teal checkerboard** (so both black cast-shadow remnants AND white fringes jump out immediately!), plus grids for Hub covers, playmats, and card backs.
   - Inspect every generated contact sheet image directly with `read_file`.

3. **Surgical Cutout Cleanup (When Black Shadow Blobs Appear)**:
   - Exterior BFS flood-fill from transparent pixels using per-sprite luminance (`max(r,g,b)`) and low-chroma (`max-min`) thresholds—**never** run a blind global threshold on dark-colored subjects (e.g. espresso coffee barrels or dark bronze cups) without a silhouette mask or tight `max_val <= 18` guard.
   - Always render a **Before / After checkerboard preview sheet** first and visually verify every cleaned sprite before overwriting `public/assets/`.
   - After removing exterior shadow blobs that pushed a sprite off-center or tiny (like `token-madness-shard` or `barrel-tobacco`), recompute bounding box strictly on `alpha > 20`, crop, and recenter to `~84–86%` of the `128×128` canvas.

## Validation Checklist

- [ ] `audit-assets.mjs` reports `0` broken paths and `0` unsized cutout `<img>` tags.
- [ ] All new/cleaned assets visually verified via checkerboard contact sheet.
- [ ] No raw `.jpg` sheets or `.zip` archives left in `public/assets/` or repo root.
- [ ] `npx tsc --noEmit && npx vitest run && npm run build` passes cleanly.
