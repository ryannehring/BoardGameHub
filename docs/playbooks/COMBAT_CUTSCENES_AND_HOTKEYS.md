# BoardGameHub Standard: Combat/Action Cutscenes, Settings Toggle & Keyboard Hotkeys

This playbook codifies two cross-cutting UX standards required across BoardGameHub games alongside our **4K 3D-Relief Board & Sculpted Miniatures** pipeline (detailed in `tool.md` §1.6).

---

## 1. Combat, Damage & Major Action Cutscene Pop-ups

### Core Principle
Whenever combat, direct damage, a siege, a duel, an area ravage, or a major scoring event occurs, players should **immediately see both sides' pieces/cards and the exact resolution** instead of trying to decode silent stat changes on a crowded board.

### Visual Choreography Pattern
1. **Opposing Stage (Left vs. Right)**:
   - Render the **attacker / active card / initiating force** on the left and the **defender / target ship / affected land** on the right, using real illustrated cards or sculpted miniature sprites (never bare text labels).
   - Animate hits/damage cleanly: staggered tumbling `RollingDie` / `RollingCustomDie` dice (with a secondary wave for leader re-rolls when applicable), glowing `HIT!` / `MISS` badges, shield soak indicators, and crimson hit/casualty animations right on the struck pieces.
2. **Decisive Outcome Recap**:
   - Even if a battle or strike finishes in a single round (wiping out a unit, destroying a Capital Ship/Base, or triggering Blight), preserve the pre/post snapshot in a serializable engine report (`lastBattleReport` / `recentEvents`) so the pop-up still plays the animation and lets the player acknowledge the result.
   - Pause AI auto-advance timers while a cutscene animation is actively rolling or awaiting human dismissal.
3. **Mandatory `Peek Board` Toggle**:
   - Every active combat/action/choice pop-up MUST include a prominent **`Peek Board`** button (and `P` hotkey).
   - Toggling **Peek Board** ON hides the modal backdrop cleanly, highlights the involved board spaces/cards, allows full camera zoom & pan, and displays a sleek floating **`Return to Battle / Action`** pill at the top of the viewport.

### Game-Specific Cutscene Blueprints

| Game / Archetype | Trigger | What Pops Up on Screen | When Cutscenes = OFF |
| :--- | :--- | :--- | :--- |
| **War of the Ring** | Field Battle / Stronghold Siege | Both armies' sculpted miniatures facing off + staggered `RollingDie` combat & Leader re-roll waves + casualty markers + `Peek Board` | Compact battle prompt; dice & casualties resolve directly without animation delay |
| **Star Wars: Deckbuilding** | Attacking Base / Capital Ship / Unit, or Direct Damage | Attacking unit/card & defending Capital Ship or Base side-by-side showing attack total, shield soak (e.g., Hoth shield), remaining HP, and destroy/exile FX | Cards pulse directly in Play Area / Enemy Row with subtle floating damage badge |
| **Spirit Island** | Invader Ravage, Dahan Counterattack, or Power Damage to a Land | Land-clash pop-up showing the land terrain, Spirit Power / Dahan miniatures vs. Explorer/Town/City miniatures, Defense shield, damage dealt, and Blight cascade | Piece counts & damage flashes animate directly on the island land |
| **Battle of Hoth / Toy Battle** | Tactical Strike / Ambush / HQ Capture | Opposing unit miniatures + `RollingCustomDie` battle dice + hit/retreat callouts | Direct hex pulse & floating `-1` badge on the board |
| **Tag Team / Wonderland's War** | Clash Round / Wonderland Battle | Battling fighters/cards or faction tokens + strength tally & special triggers | Direct clash tally in the battle bar without modal fanfare |
| **Rebirth** | Castle/Cathedral/Mission Scoring Burst or Tile Clash | Crisp scoring celebration pop-up showing the placed tile/landmark miniature, chain/majority breakdown, and VP awarded (with `Peek Board`) | Tiles place directly on the hex with floating `+VP` pop and Chronicle log entry |

### Mandatory Settings Toggle (`Cutscenes: ON / OFF`)
- Every game that displays combat, damage, or scoring cutscene pop-ups MUST expose a persistent **`Cutscenes: ON / OFF`** toggle inside `<GameMenu />` using `useCutscenesPreference(gameId)` from `src/hub/useTabletopPreferences.ts`.
- Default: **`ON`**, also with `prefers-reduced-motion: reduce`: a scene tells a result, so it stands still there but it is never left out.
- When **`OFF`**:
  - Skip non-blocking cutscene/spotlight pop-ups and dice/impact fanfare delays.
  - Still **always** show required player-agency choice prompts (e.g., choosing a Combat Card, allocating Hunt Damage, choosing an optional Power target)—never silently auto-resolve decisions!
  - Animate pieces/cards directly on the board and write full structured entries to the Chronicle log.

---

## 2. Keyboard-First Hotkeys Standard

### Core Principle
Every BoardGameHub game should be comfortably playable from the keyboard to reduce mouse fatigue and accelerate turn flow—while keeping click/touch play 100% intact.

### Standard Universal Bindings

| Key(s) | Standard Action | Notes |
| :--- | :--- | :--- |
| `1` – `9` | Select hand card / action die / draft slot / choice option | Show subtle keycap badge (`1`–`9`) on cards/options when space permits |
| `Arrow Keys` / `Tab` / `Shift+Tab` | Cycle focused legal board hex, region, lane, or target | Draw a crisp golden `:focus` / keyboard cursor ring on the active board target |
| `Enter` / `Space` | Confirm focused placement / action / End Turn / Next Phase | Never hijack `Space`/`Enter` when a `<button>` already handles it unless intentional |
| `Esc` | Cancel targeting mode → Close inspector/modal → Return from `Peek Board` | Layered dismissal order so `Esc` always feels predictable |
| `P` | Toggle **Peek Board** during combat, cutscene, or choice modals | Works mid-animation too |
| `H` | Toggle floating hand drawer (`Hand / Tuck`) | For games with collapsible floating hands |
| `L` | Toggle Chronicle / Action Log drawer | Consistent across all games |
| `I` | Open Space / Region / Card Inspector for focused target | Mirrors clicking the space or `ⓘ` |
| `C` | Toggle **Cutscenes ON / OFF** (optional shortcut alongside Menu) | Shows brief menu/HUD toast |
| `+` / `-` / `0` | Camera Zoom In / Zoom Out / Reset to `100%` | For zoomable map & hex boards |
| `?` (or `Shift+/`) | Toggle **Keyboard Hotkeys** cheat-sheet modal | Always list hotkeys in `<GameMenu />` or `<Game>HelpCard.tsx` |

### Mandatory Engineering Guards
1. **Never fire hotkeys while typing**: Always start every global `keydown` handler with `if (isTypingInInput(e)) return;` (`src/hub/useTabletopPreferences.ts`) and ignore `e.ctrlKey || e.metaKey || e.altKey` (so browser shortcuts like `Ctrl+R`, `Ctrl+L`, `Ctrl+C` never break).
2. **Pause during AI turns & setup animations**: Only accept gameplay action hotkeys when the local player controls the active seat (navigation/camera/inspector/log/cutscene/help keys may remain active anytime).
3. **Visual keyboard cursor**: When the player uses `Arrow Keys` or `Tab` to navigate hexes/regions/targets, visibly highlight the focused target on the board AND show a subtle footer/prompt hint (e.g., `Enter to place • Arrows/Tab to move • ? Hotkeys`).
4. **Live QA verification**: During Mode B browser playtests, exercise at least 3 keyboard hotkeys (`Arrow`/`Tab`, `Enter`, `Esc`, `?`, and `Cutscenes ON/OFF`) to verify zero stuck focus, zero double-firing, and clean visual feedback.

---

## 3. Shared Hub Primitive & Battle-Tested Pitfalls (Waves 2–3)

### Always Reuse `src/hub/CombatCutsceneShell.tsx`
Instead of writing bespoke modal CSS or Peek Board bars for each game, import directly from `src/hub/CombatCutsceneShell.tsx`:
- **`CombatCutsceneModal`**: Renders side-by-side Attacker vs. Defender artwork/miniatures, HP bars, status stamps (`DESTROYED`, `VICTORIOUS`, `SHIELD`), optional custom children (e.g. `RollingCustomDie` tray or clash notes), mandatory **`Peek Board` (`P`)** floating top pill bar, **`Turn Combat Cutscenes Off`** quick link, and `Enter`/`Esc` keyboard handlers.
- **The result comes after the dice**: `CombatCutsceneModal` hides stamps, health bars and texts that tell the result while hub dice inside it still roll. A game that reads its dice one after another passes `rolling` until it is done, and children that tell the result are a function of `rolling`. Nothing outside the scene (score, board, log line) may give the result away earlier.
- **The clock starts with the result**: a scene closes by itself 2 seconds after the last die, later when there is more to read (`readingMs`). Hand-made scenes use `useAutoCloseCutscene(rolling ? null : id, onClose, readingMs(text))`. Never shorten a roll or a reveal to make a scene fit.
- **`HotkeysGuideModal`**: Renders the standardized `?` Keyboard Controls modal (`shortcuts: HotkeySpec[]`).
- **Automatic `createPortal(..., document.body)`**: Both modals portal directly to `document.body` so `position: fixed` overlays never shrink flex/grid board containers or get trapped by parent `transform`/`backdrop-filter` containing blocks.

### Wave 2–3 Pitfalls Checklist (Check Before Shipping)
1. **Verify `state.log` direction before displaying "latest action"**: Engines using `unshift()` (Spirit Island, Pax Pamir) store the newest entry at `log[0]`, whereas engines using `push()` store it at `log[log.length - 1]`.
2. **Multi-return `App.tsx` safety**: Games with separate Setup, LAN Lobby, and Active Gameplay `return (...)` blocks often repeat `<HelpCard` or `{refModal}`. Always include unique active-game context when editing and confirm with `grep` that `CombatCutsceneModal` / `HotkeysGuideModal` only mount once in the active game view.
3. **Wild / Joker pieces**: Use display badge strings (e.g., `TROOP_DEFS[kind].badge` → `'★'`) rather than nullable numeric `strength` so cutscenes never print `null vs 5`.
4. **Sync on-screen `<kbd>` hints with `?` Hotkeys modal**: Whenever you bind `P` to Peek Board, update any legacy on-screen `P` hint (e.g., `"Play All"` → `A`) so inline labels and the cheat sheet match 100%.
5. **Desktop topbar & scroll hygiene**: Keep desktop topbars single-row (`flex-wrap: nowrap` above `1180px`) so `<GameMenu />` never wraps onto row 2 and clips its dropdown off the left edge; call `window.scrollTo({ top: 0, behavior: 'instant' })` when transitioning from a tall setup lobby into an active game.
6. **Automated 17-Game Compliance Audit**: Run `node .agents/skills/boardgame-hub-qa/scripts/audit-wave-compliance.mjs` before and after any wave rollout to verify Hub-wide cutscene, hotkey, input-guard, and playmat coverage in under 1 second.
