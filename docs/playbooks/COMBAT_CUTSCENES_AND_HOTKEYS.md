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
- Default: **`ON`** (respecting `prefers-reduced-motion: reduce` automatically).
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
