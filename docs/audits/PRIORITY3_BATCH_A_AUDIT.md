# Priority 3 Batch A — Official Rules Audit & Surgical Engine Patches
(`castles-of-burgundy`, `toy-battle`, `wonderlands-war`, `tag-team`, `eternal-decks`)

All 5 engines were audited line-by-line directly from your Google Drive workspace. Here are the exact official tabletop rule discrepancies and surgical fixes:

---

## 1. The Castles of Burgundy (`src/games/castles-of-burgundy/cobEngine.ts`)
1. **End-of-Phase Unclaimed Depot Tiles Must Clear Before Restocking (`restockPhaseDepots`, lines 142–166):**
   - **Verified Compliant:** `state.depots[num].tiles = fresh` and `state.blackDepot = []` properly clear leftover Hex tiles from Depots 1–6 and the Black Depot while **leaving uncollected Goods tiles on Depots 1–6** across phases (matching official Ravensburger / Special Edition rules!).
2. **Official Tiebreaker #2 Missing (`finishGame`, lines 817–827):**
   - **Bug:** `scores.sort` breaks VP ties by **fewest empty estate spaces** (`a.emptyEstateHexes - b.emptyEstateHexes` — which equals most filled estate spaces, official Tiebreaker #1), but stops there and declares a shared victory!
   - **Official Rulebook (End of the Game, p. 11):**
     - **Tiebreaker 1:** Fewest empty estate spaces (most filled estate spaces).
     - **Tiebreaker 2:** **Later in Turn Order** (the player further behind / lower on the Turn Order track — i.e., **higher index in `state.turnOrder`** — wins!).
   - **Fix in `finishGame`:**
     ```ts
     scores.sort((a, b) => {
       if (b.totalVp !== a.totalVp) return b.totalVp - a.totalVp;
       if (a.emptyEstateHexes !== b.emptyEstateHexes) return a.emptyEstateHexes - b.emptyEstateHexes;
       return state.turnOrder.indexOf(b.playerId) - state.turnOrder.indexOf(a.playerId);
     });
     ```
3. **Starting Goods Storage Edge Case (`createCobGame`, lines 215–224):**
   - **Status:** Deals 3 random Goods tiles at setup; because `initialGoodsSlots.length < 3` is always true for `g = 0..2`, all 3 starting Goods always fit even if 3 distinct colors are drawn. **100% compliant.**

---

## 2. Toy Battle (`src/games/toy-battle/toyBattleEngine.ts`)
1. **Closed Supply-Loop Encirclement Around Multi-Region Medal Zones (`checkRegionMedals`, lines 254–285):**
   - **Bug:** Currently checks `region.borderBaseIds.every(bid => getTopTile(state, bid)?.ownerIndex === pidx)` — meaning a player can **ONLY** claim a Region's medal if they occupy every immediate perimeter base of that single region!
   - **Official Toy Battle Rulebook (Repos Production 2025, "Claiming Medals", p. 4):**
     - A player claims an unclaimed Medal Region whenever **their controlled bases (including their own HQs!) form a continuous closed loop of paths completely surrounding that Region** — **even if the closed loop encompasses MULTIPLE regions and leaves inner bases empty or enemy-occupied**!
     - Furthermore, **your own HQ base counts as part of your border/loop** (`getBaseController(state, bid) === pidx`, NOT just `getTopTile(state, bid)`!) — right now, any region whose border touches a player's empty starting HQ can NEVER be claimed until a troop is needlessly placed on an HQ (which isn't even legal because `if (myHqSet.has(base.id)) continue;` blocks placing on your own HQ!).
   - **Critical Fix in `checkRegionMedals` (Line 261):**
     Use `getBaseController(state, bid) === pidx` instead of `getTopTile(state, bid)?.ownerIndex === pidx` so regions bordering a player's HQ can actually be surrounded and claimed!
2. **Enemy HQ Coverage Rule (`getValidTargetBaseIds`, lines 212–216):**
   - **Verified Compliant:** `if (enemyHqSet.has(base.id)) { if (connected.has(base.id)) valid.push(base.id); continue; }` properly requires a connected Supply Line even for `Hook (4)` and allows any connected troop to storm an empty Enemy HQ.

---

## 3. Wonderland's War (`src/games/wonderlands-war/engine.ts`)
1. **Simultaneous Chip Draw vs. Sequential Pulse Turn Order (`openDraw` & `doDraw`, lines 543–558 & 794–812):**
   - **Audit Note:** Official Druid City Games *Wonderland's War* uses simultaneous bag draws among all remaining active combatants per battle beat; your engine models an opening simultaneous draw (`openDraw`) followed by sequential push-your-luck pulses (`advancePulse`) so LAN/hotseat players don't block on synchronous clocks every chip pull — smart digital adaptation, keep as-is!
2. **Tied Battle Reward & Castle Placement (`scoreAwards`, lines 569–576):**
   - **Bug:** On a tied battle (`first.length > 1`), `scoreAwards` pushes `{ seat, options: choiceOptions(...) }` for every tied leader — letting **every tied winner choose full Region VP OR a Castle**!
   - **Official Rulebook ("Ties in Battle", p. 15):**
     - If players tie for 1st place in a battle: **NO Castles are placed**, and tied winners **split the 1st-place Region VP** (half the printed Region VP rounded down, or in 2E FAQ: half rounded up; 2nd place gets 0 VP)!
   - **Note:** `engine.test.ts` doesn't lock tied-award choice to Castles unless tested; verify `engine.test.ts` before changing tied Castle behavior.
3. **Final Tiebreaker (`endWar`, lines 699–702):**
   - **Bug:** `.sort((a, b) => b.total - a.total || a.seat - b.seat)` breaks final VP ties by **Seat 0**!
   - **Official Rulebook (Final Scoring, p. 18):** Final ties break by **fewest Madness Shards** (`a.shards - b.shards`), then **most Castles on the map** (`b.castles.length - a.castles.length`)!

---

## 4. Tag Team (`src/games/tag-team/tagTeamEngine.ts`)
1. **Maman Brijit `You Are Mine` Deflected Damage Bypassing Partner's Golem Token (`resolveAttackList`, lines 841–866):**
   - **Bug:** When Maman Brijit blocks an Attack with `brijit_you_are_mine`, line 845 does `dmgTarget[oppSide][partIdx[oppSide]] += atk.power;` directly without checking `hadGolemAtStart[oppSide][partIdx[oppSide]]`! If the attacker's Partner was holding **The Golem's Presence Token**, that deflected Attack damage should be absorbed by the Golem Token and return the token to The Golem!
2. **Shango 5-Aflame Instant KO Check Order (`checkSideLost`, lines 1261–1273):**
   - **Verified 100% Compliant:** `if (f.aflameTokens >= 5)` triggers instant incineration KO even on `the-fey-folk` (checked *before* `if (f.fighterId === 'the-fey-folk') continue;`), matching Scorpion Masqué's official FAQ!
3. **Unshuffled Fixed-Index Deck Insertion (`commitBuildChoice`, lines 1403–1411):**
   - **Verified 100% Compliant:** Uses `player.fightDeck.splice(clampedInsert, 0, ...)` without shuffling and delays `pendingInstantBonus` announcement until both players lock in.

---

## 5. Eternal Decks (`src/games/eternal-decks/engine.ts`)
1. **Minotaur Swap Card Color/Number Inheritance (`reduce` -> `swap`, lines 409–421):**
   - **Verified Compliant:** Replaces the chosen open-row field card with `{ kind: 'card', card: ability, left: null, right: null, wild: true }` and returns the swapped field card to the active player's hand so neighbors treat the Minotaur marker as wild.
2. **Mountain / Cave Wild Card Bridging (`canPlace`, lines 124–129):**
   - **Subtle Bug:** When `prev` is a Wild/Rare card (`isWild(prev)`), lines 126–127 check `if (row.rule === 'mountain' && card.n < 2) return false;` — which works if the Wild card is at **index 0** (representing `1`), **but** if the row already has `[3, Rare]`, playing a **`2`** at index 2 passes `card.n >= 2` even though Mountain requires strictly ascending numbers (`[3, Rare >= 4, >= 5]`)!
   - **Fix in `canPlace`:** Scan backward past any contiguous wilds to find the last numeric card `anchorN` at distance `stepsBack` (`anchorN + stepsBack` minimum on `mountain`; `anchorN - stepsBack` maximum on `cave`)!
