# BoardGameHub Live Browser QA & Playtest Playbook

Use this checklist alongside `.agents/skills/boardgame-hub-qa/SKILL.md` whenever running live browser QA on `http://localhost:5173/`.

## 1. Automated Runtime Health Checks (Every Session)

Attach listeners before navigating and require **zero** failures:
- `console.error` count = `0`
- `pageerror` (uncaught exceptions / React ErrorBoundary) = `0`
- Failed network responses (`status >= 400`, especially `/assets/*.webp`) = `0`
- Visible `<img>` and `<svg><image>` with `naturalWidth === 0` = `0`

## 2. Desktop Viewport & Breakpoint Checks

Test at **`1440×900`** and watch for medium-desktop breakpoints (**`1024×768`–`1120px`**):

| Failure Mode | What to Look For | Standard Fix |
|---|---|---|
| Collapsed main board | Stacking `@media (max-width: 1120px)` crushes `<main>` behind a tall `<footer>` dock (e.g. Drillers, WotR). | Keep 2-column desktop grids down to `880px–920px` and set explicit `min-height` on `<main>` / map viewports when stacked. |
| Horizontal market clipping | 7-card market rows (e.g. SWDB Galaxy Row + Reserve) clip rightmost cards at `1024px`. | Use fluid `minmax(108px, 1fr)` grid tracks and activate single-screen desktop layout by `min-width: 960px`. |
| Topbar wrap / sticky occlusion | Topbar wraps active player badge onto row 2, hiding action banner buttons on scroll. | Keep `.flowbar` single-row down to `880px` and compact gap/padding. |
| 4-Player congestion | 4 player status cards or 4 stacked tokens/subs collide with corner `ⓘ` inspect buttons. | Offset token stacks below corner `ⓘ` buttons (`top: 30px; pointer-events: none`) and use a 4-column compact crew strip. |

## 3. Interactive & Card-Control Traps

Always click these manually during a full-round playtest:

1. **Every `ⓘ` Inspect Button** (Setup missions, Market/Tray cards, Ready hand cards, Occupied/played cards, Ocean/Map tiles):
   - Must open the Help/Reference modal **without** recruiting, activating, or selecting the underlying card.
   - Root cause if broken: nested `<button>` inside `<button>` or `role="button"`, OR hover-lift shifting the button out from under the cursor.
2. **Card Footer CTA Buttons (`Recruit`, `Activate`, `Play`, `Buy`)**:
   - Clicking the visible CTA label must reliably trigger the action on the first click.
   - **CardHandFan Trap**: Do NOT use arched hover-lifting `CardHandFan` on static market/tray/shop rows that hold footer CTA buttons or top-right `ⓘ` buttons—use flat responsive grids (`overflow: visible`) so targets stay rock-steady and never clip at the container top edge.
3. **Prompt Shortcut Buttons (`View My Crew`, `Open Specialist Tray`, `Jump to Impact Board`)**:
   - Must switch the active tab **and** call `scrollIntoView({ behavior: 'smooth', block: 'nearest' })` when the lower workspace sits below the fold.
4. **AI Turn UX**:
   - Watch 1–3 AI opponents play a full round. Confirm:
     * Human's active tab is **never** forcibly switched during an AI turn.
     * Floating AI Action Toast sits in the **bottom-right** (`pointer-events: none`) so it never blocks top-right `Pass` / `End Turn` / `Done` buttons.
     * Chronicle entries name exact targets, cards, rewards, and reclaimed pieces.
     * AI makes sensible plays (no pointless return bounces, uses all legal action sources like Journals / Capital Ships / Stored tokens).

## 4. Playtest Report Template

When reporting findings before editing:
1. **Session Meta**: Game ID, Mode, Player Count, Seed, Viewport, Console/Page/Network error counts.
2. **Bugs to Fix (High / Medium / Low)**: Exact screen/control, observed behavior, and verified `src/` root cause.
3. **AI Behavior & Pacing**: Turn-by-turn highlights, stalls/loops, blind spots, and log clarity.
4. **UX, Visual & Layout Improvements**: Concrete, scannable polish items.
