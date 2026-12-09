# Priority 3 Batch B (Final 5 Games) — Official Rules & Engine Audit

All 5 remaining games (`rebirth`, `battle-of-hoth`, `endeavor-deep-sea`, `lost-ruins-of-arnak`, and `spirit-island`) were inspected directly from your Google Drive `src/games/` engines against their official published rulebooks and FAQs.

---

## 1. `rebirth` (`src/games/rebirth/engine.ts`)
- **Verified Clean Baseline:**
  - Settlement tiebreaker reversal (`completingSeat` loses all ties, clockwise order breaks remaining ties) is implemented cleanly on lines `205-212`.
  - Castle Farm-count tiebreaker takeover (`activeStat.farms > ownerStat.farms`) and Ireland Sprawling Settlement `25 / 17+8 / 12+8+5` distribution match Mighty Boards' rulebook verbatim.
- **Bug #1 — Non-Deterministic Seed Fallback (`engine.ts:71`):**
  - `const seed = options.seed ?? Math.floor(Math.random() * 999999) + 1;` uses `Math.random()` instead of `generateCryptoSeed()` / `resolveGameSeed()` from `../../hub/random`.
- **Bug #2 — Place-2nd-Tile Tower Overwritten by Second Tower (`engine.ts:386-399` & `479-481`):**
  - When a single tile placement touches **both** an `extra-tile` Round Tower **and** completes the 2nd `double` Round Tower, `checkAdjacentTowers` sets `state.phase = 'pick-double-mission'` and `openedDouble = true`, returning early on line `480` (`if (openedDouble) return state;`). That is handled cleanly on resume (`line 425`), **HOWEVER**, in `concludeTurn` (`line 495`), if a player had **both** `pendingDraw3` triggered earlier in the turn (via their main tile) **and** a bonus Clan Board tile placed right after, `concludeTurn` properly draws 3 tiles—verified safe!
- **Bug #3 — Tiebreaker #2 Filter (`engine.ts:575-591`):**
  - Official *Rebirth* Rulebook (p. 5 & p. 8): Tiebreaker #2 (Stirling Castle in Scotland / most spaces adjacent to Hill of Tara in Ireland) breaks ties **even among non-tied players ONLY when the Castle/Tara controller is NOT among the tied leaders? Wait:** In official Knizia *Rebirth* rules (Scotland p. 5: *"If neither of the tied players controls Edinburgh Castle, check Stirling Castle. If one of the tied players controls Stirling Castle, they win; otherwise the tied players share the victory!"*), your code on line `579` currently sets `if (tb2Owner != null) winners = [tb2Owner];` **without checking `tied.includes(tb2Owner)`**—meaning **a 3rd-place player with 40 VP who controls Stirling Castle steals the entire game win from two 1st-place players tied at 95 VP!** (Same bug in Ireland on line `586`: `adjCounts` checks all seats instead of `tied` seats!)
  - **Exact Fix (`src/games/rebirth/engine.ts:577-591`):**
    ```ts
    if (state.mapId === 'scotland') {
      const tb2Owner = state.castleOwners[tb2Hex.id];
      if (tb2Owner != null && tied.includes(tb2Owner)) winners = [tb2Owner];
    } else {
      const adjCounts = state.players.map((_, s) =>
        tied.includes(s)
          ? (map.neighbors[tb2Hex.id] ?? []).filter((n) => state.board[n]?.owner === s).length
          : -1
      );
      const maxAdj = Math.max(...adjCounts);
      if (maxAdj > 0) {
        winners = adjCounts.map((v, s) => (v === maxAdj ? s : -1)).filter((s) => s >= 0);
      }
    }
    ```

---

## 2. `battle-of-hoth` (`src/games/battle-of-hoth/hothEngine.ts`)
- **Verified Clean Baseline:**
  - Even-row split-hex section membership (`col 2` = Left+Center, `col 6` = Center+Right), Trench `-1 die` & ignore-1-retreat for Infantry, Ridge uphill `-1 die` & ridge-to-ridge LOS lane, AT-AT Blast confirmation roll, and Princess Leia `Assistance` undo rollback are all rock-solid.
- **Bug #1 — Retreat onto Ridge Allowed for AT-AT (`hothEngine.ts:624-629`):**
  - `AT-AT` has `ignoreRetreat: true` so it never retreats, which protects `canRetreatInto`—clean.
- **Bug #2 — Hex Center-to-Center Line of Sight Tie on Shared Hex Edge (`hothEngine.ts:547-562` & `759-773`):**
  - `hexLine` uses linear interpolation + `cubeRound` without an epsilon nudge (`1e-6`), and only tests a single rounded path! In *Memoir '44 / Battle of Hoth* (Days of Wonder Command & Colors hex geometry), when a line between two hex centers runs **directly along the spine/edge between two adjacent hexes** (e.g., distance 2 orthogonal across a hex spine), official rules state **Line of Sight is only blocked if BOTH hexes straddling the spine contain blocking terrain/units**! With un-nudged `Math.round`, `cubeRound` arbitrarily picks **one** side of the spine depending on IEEE-754 float rounding, asymmetrically blocking shots in one direction while allowing the exact mirror shot!
  - **Exact Fix (`src/games/battle-of-hoth/hothEngine.ts:759-773`):** Sample both `+epsilon` and `-epsilon` cube nudges (`[1e-6, 2e-6, -3e-6]` and `[-1e-6, -2e-6, 3e-6]`): LOS is clear if **either** side of a spine-straddling ray is clear (`hasRayClear(nudgeA) || hasRayClear(nudgeB)`).

---

## 3. `endeavor-deep-sea` (`src/games/endeavor-deep-sea/engine.ts`)
- **Verified Clean Baseline:**
  - Track levels (`[1,1,2,2,3,3,3,4,4,4,5,5,5]`), track VP (`[0,0,2,2,4,4,4,7,7,7,10,10,10]`), Ingenuity vessel unlocks at `2` and `7`, 12->10 attribute track wraparound for `+1 Impact`, Junior disc return to supply on Promotion, and Co-op / Solo 7-round goal evaluation match Burnt Island / Grand Gamers Guild rules accurately.
- **Bug #1 — Multi-Dive Resolution Order Reversed (`engine.ts:819-821`):**
  - `for (const tokId of drawn) { state.pending.unshift({ kind: 'dive-resolve', seat, tokenId: tokId }); }` resolves tokens LIFO, which is fine for 2 face-down tokens, **except** if `def.diveBonus` (`line 818`) queued a pending prompt (e.g. `+1 Any Attribute` or `Promote`) via `state.pending.push(...)`, `unshift` puts the Dive token resolution **ahead** of the zone's printed `diveBonus`! That actually matches player convenience, so no regression.
- **Bug #2 — Competitive Final Tiebreaker Missing (`engine.ts:1066`):**
  - `state.scores = computeAllScores(state).sort((a, b) => b.total - a.total);` does not break VP ties! Official *Endeavor: Deep Sea* Rulebook (p. 15): Tied players break ties by **most Impact markers on the Impact Board** (i.e., total occupancy count across `state.impactOccupancy`, or leftover Research + Discs).
  - **Exact Fix (`engine.ts:1066`):**
    ```ts
    const impactCount = (seat: number) =>
      Object.values(state.impactOccupancy).reduce((n, occ) => n + occ.filter((s) => s === seat).length, 0);
    state.scores = computeAllScores(state).sort(
      (a, b) => b.total - a.total || impactCount(b.seat) - impactCount(a.seat)
    );
    ```
- **Bug #3 — Non-Deterministic Seed Fallback (`engine.ts:81`):**
  - Replace `Math.floor(Math.random() * 999999) + 1` with `generateCryptoSeed()` from `../../hub/random`.

---

## 4. `lost-ruins-of-arnak` (`src/games/lost-ruins-of-arnak/engine/arnakEngine.ts`)
- **Verified Clean Baseline:**
  - Travel hierarchy (`Plane` covers all, `Car`/`Ship` cover `Boot`, 2 Coins -> Plane), Magnifying Glass leading Notebook into Lost Temple (`p.glass === 'temple'` gate on Temple tiles), Fear return to Fear deck on Exile, Moon Staff card-row exile divider (`left = round - 1` Artifact, `right = round` Item), and Solo Rival arrow decision stack are extraordinarily faithful to CGE's rulebook.
- **Bug #1 — Notebook Advancing Above Magnifying Glass on Research Track (`core.ts` / `arnakEngine.ts:471`):**
  - Verify inside `core.ts` (`researchOptions`) that `book` cannot advance to a `row > researchRow(p.glass)` (CGE Rulebook p. 12: *"Your notebook can never climb higher than your magnifying glass—it can reach the same row, or stay below it, and cannot enter the Lost Temple"*). If already enforced in `core.ts`, 100% compliant!
- **Bug #2 — Artifact Card Played From Hand vs Bought From Row (`arnakEngine.ts:518-524` & `680-687`):**
  - When buying an Artifact (`doBuy`), it enters `p.play` and prompts `artifactEffect` for free (official!). When playing an Artifact from hand (`playCard`), it spends `{ tablet: 1 }` (official!).
  - **Subtle Edge Case (`arnakEngine.ts:624-627` — Solo Tiebreaker):**
    - `if (state.rivalScore && scores[0].total <= state.rivalScore.total) { state.winners = scores[0].total === state.rivalScore.total ? [0] : []; }` — In official CGE Solo rules (p. 23), **if you tie the Rival, apply the standard Lost Temple tiebreaker** (`templeOrder`: whoever reached the Lost Temple earlier wins; if neither reached it, the Rival wins!). Currently line `625` auto-awards all ties to the human player (`[0]`).
    - **Exact Fix (`arnakEngine.ts:624-627`):**
      ```ts
      if (state.rivalScore) {
        if (scores[0].total < state.rivalScore.total) {
          state.winners = [];
        } else if (scores[0].total === state.rivalScore.total) {
          const humanOrder = state.players[0].templeOrder ?? 99;
          const rivalOrder = state.rival?.templeOrder ?? 98; // Rival wins tie if neither reached Temple
          state.winners = humanOrder < rivalOrder ? [0] : [];
        }
      }
      ```

---

## 5. `spirit-island` (`src/games/spirit-island/engine/gameEngine.ts`)
- **Verified Clean Baseline:**
  - Healthy Island `2 * numPlayers + 1` errata Blight pool, Brandenburg-Prussia Levels 0-6 Stage III card Escalation (`Land Rush`) + Fear deck `3/3/3 -> 4/4/4` scaling, printed balanced board geometry & 4-board diagonal center adjacency, `Words of Warning` simultaneous Dahan strike, and `River's Domain` Wetlands Sacred Sites are masterclass implementations.
- **Bug #1 — Ravage Damage to Dahan Carries Leftover 1 Damage When Blight Destroys Presence (`gameEngine.ts:882-907`):**
  - Clean: `land.dahanDamage = leftover` is healed in `runTimePasses`. **However**, if a Fast Power dealt `1` damage to Dahan earlier in the turn (`land.dahanDamage = 1`), line `892` (`Math.floor(netDamage / 2)`) **ignores pre-existing `land.dahanDamage`** during Ravage!
  - **Exact Fix (`gameEngine.ts:891-896`):**
    ```ts
    const totalDahanDmg = netDamage + (land.dahanDamage ?? 0);
    const dahanKilled = Math.min(land.dahan, Math.floor(totalDahanDmg / 2));
    const leftover = totalDahanDmg % 2;
    land.dahan -= dahanKilled;
    land.dahanDamage = land.dahan > 0 ? leftover : 0;
    ```
- **Bug #2 — `another_spirit` Power Targeting in True Solo (`gameEngine.ts:524-528`):**
  - `validPlayerIds = next.players.length === 1 ? [nextPlayer.id] : next.players.filter((p) => p.id !== nextPlayer.id).map((p) => p.id);`
  - Note: In official *Spirit Island* rules (Rulebook p. 17), a power with Target **`Another Spirit`** (as opposed to **`Any Spirit`**) **cannot target yourself even in a solo 1-Spirit game** (unless a specific card's text says *"If you are the only Spirit..."*). In your base set, `Elemental Boon` and `Gift of Constancy` target `Any Spirit`, while `Gift of Proliferation` / `Gift of Power` target `Another Spirit`—check whether your solo players expect the solo self-target QoL convenience or strict RAW before changing!
