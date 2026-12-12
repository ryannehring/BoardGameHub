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
| HD 3D-Relief / Tactile Material Board | `public/assets/<game-id>/board-hd.webp` or `cloth-map-silk.webp` | `1344px–2560px` wide | Strictly 90° flat orthographic, **zero text/numbers/pieces baked in**; authentic physical surface (woven silk-linen + embroidered floral border, 4K directional-light 3D relief, painted cavern strata, bathymetric chart, or parchment) so SVG borders & typography align pixel-perfectly |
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

## Workflow 1B: Generate Authentic Physical Board Art & Porcelain/Ivory Cutouts (Pax Pamir Silk Cloth Pattern)

When replacing dark CSS boxes or schematic layouts with an authentic physical tabletop board (woven silk cloth, parchment map, subterranean mine strata, ocean bathymetry, or storybook tablecloth):

1. **Generate strictly flat 90° orthographic, text-free board art** via `image-generator`:
   - Require **zero perspective tilt**, **zero text/letters/numbers**, **zero game pieces**, and **zero rigid grid lines** inside the play area so crisp SVG borders, curved seams, hexes, and italic calligraphy overlay cleanly at every zoom level.
   - Keep interior surface contrast **low-to-medium** (e.g., cream silk-linen weave with soft watercolor mountains, or muted parchment/stone relief) so colorful 3D blocks, cylinders, miniatures, and tokens pop dramatically on top.
2. **Measure exact inner-frame coordinates programmatically** with Pillow + NumPy before coding SVG coordinates (e.g., detect exact inner border pixel bounds and convert directly into your SVG `viewBox` so outer region seams snap flush to embroidered/painted borders with zero gap!).
3. **Chroma-key green (`#00b140`) for white/ivory/porcelain tokens**:
   - Never generate white/bone/ivory pieces (like Pax Pamir's white porcelain ruler medallion) on a white background—prompt them on a pure shadowless `#00b140` chroma-key green background, apply circular/BFS green-excess keying + 2px edge despill, crop to `128×128` WebP, and visually inspect on a checkerboard preview!
4. **Anchor piece clusters below region labels with `pointer-events: none`**:
   - Position region calligraphy near the top of each organic zone and anchor the horizontal piece cluster (`transform: translate(-50%, 0)`) cleanly below it with `pointer-events: none` so pieces never cover the region name or intercept region clicks.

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
   - **Blank / Solid-Black Card Detection**: Always check sliced card sheets for near-black or zero-variance frames (`mean_luma < 8` or `std_luma < 5`) so failed/dark slices (e.g. Hegemony company cards) are regenerated before shipping.
   - **Color-to-Filename Semantic Verification**: When slicing multi-color token sheets (e.g. `disc-blue/green/yellow.webp`), verify each exported file's dominant non-transparent RGB hue matches its filename so sheet column swaps never silently permute player colors.
   - **Direct-Child `> img` CSS Scoping**: Whenever styling full-bleed card art containers (e.g. `.market-art > img`), always use a direct child combinator (`> img`) rather than a descendant selector (`img`) so overlay currency/resource sprites inside the card frame never get stretched to full card dimensions.

3. **Surgical Cutout Cleanup (When Black Shadow Blobs Appear)**:
   - Exterior BFS flood-fill from transparent pixels using per-sprite luminance (`max(r,g,b)`) and low-chroma (`max-min`) thresholds—**never** run a blind global threshold on dark-colored subjects (e.g. espresso coffee barrels or dark bronze cups) without a silhouette mask or tight `max_val <= 18` guard.
   - Always render a **Before / After checkerboard preview sheet** first and visually verify every cleaned sprite before overwriting `public/assets/`.
   - After removing exterior shadow blobs that pushed a sprite off-center or tiny (like `token-madness-shard` or `barrel-tobacco`), recompute bounding box strictly on `alpha > 20`, crop, and recenter to `~84–86%` of the `128×128` canvas.

## Validation Checklist

- [ ] `audit-assets.mjs` reports `0` broken paths and `0` unsized cutout `<img>` tags.
- [ ] All new/cleaned assets visually verified via checkerboard contact sheet.
- [ ] No raw `.jpg` sheets or `.zip` archives left in `public/assets/` or repo root.
- [ ] `npx tsc --noEmit && npx vitest run && npm run build` passes cleanly.
