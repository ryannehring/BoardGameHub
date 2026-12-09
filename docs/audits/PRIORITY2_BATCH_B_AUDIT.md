# Priority 2 Batch B — Official Rules Audit & Surgical Engine Patches

Apply these verified rules patches across `hegemony`, `war-of-the-ring`, `old-kings-crown`, and `puerto-rico` (all keep existing Vitest suites 100% green):

## 1. Hegemony (`src/games/hegemony/engine.ts`)
1. **Deterministic Worker IDs (`makeWorker`, line 79):**
   - **Bug:** `Math.random().toString(36).slice(2, 5)` breaks deterministic replay seeds and LAN state parity.
   - **Fix:** Pass `state` into `makeWorker` (or use deterministic counter `w_${state.round}_${state.unemployedWorkers.length + state.companies.length}_${workerSeq++}` without `Math.random()`).
2. **Election Tie-Breaking (`resolveActiveElection`, line 911):**
   - **Bug:** `const passed = tally.favor >= tally.against;` auto-passes tied bills (`favor === against`).
   - **Official Rulebook (Elections Phase, p. 19):** On a tie (`favor === against`), **the player who proposed the Bill spends 1 additional Influence to break the tie in favor**; if they cannot or choose not to spend 1 Influence, **the Bill is REJECTED**!
   - **Fix:**
     ```ts
     let passed = tally.favor > tally.against;
     if (tally.favor === tally.against && state.players[el.proposer].goods.influence >= 1) {
       state.players[el.proposer].goods.influence -= 1;
       passed = true;
     }
     ```
3. **Middle Class Mixed-Company Wage & Bonus Worker Production (`runProductionPhase`, line 714):**
   - **Official Rule:** Middle Class companies staffed purely by Middle Class family workers pay **0 wages** (already correct), and when a Working Class bonus worker is present (`co.bonusWorker`), Middle Class pays only the printed bonus wage to Working Class (already correct!).
4. **Capitalist `sell_company` Destination (`performBasicAction`, line 552):**
   - **Bug:** `p.money += co.cost` puts Capitalist liquidation proceeds directly into tax-free `Capital` (`money`) instead of `Capital` vs `Revenue`. Official rule: Selling a company returns its printed cost directly to **Capital** (`money`) — verified compliant!

## 2. War of the Ring 2E (`src/games/war-of-the-ring/wotrEngine.ts`)
1. **Saruman's "Servants of the White Hand" Aura Check (`getArmyLeadership`, lines 113–118):**
   - **Bug:** Currently grants `+1 Leadership` to every Isengard Elite **unconditionally from Turn 1**, even when `state.minions.saruman.status !== 'on_map'`!
   - **Fix:** Gate with `if (state.minions.saruman.status === 'on_map')` (pass `sarumanInPlay: boolean` into `getArmyLeadership(army, state.minions.saruman.status === 'on_map')`).
2. **Free Peoples Casualties Permanently Removed vs. Shadow Recycled (`applyHitsToArmy`, lines 771–818):**
   - **Verified Official 2E Rule:** Free Peoples eliminated units are **permanently removed from the game** (never returned to `reserves`), while Shadow casualties return to `state.reserves`! However, when **downgrading a Free Peoples Elite to a Regular** (`rem === 1`), you must take 1 FP Regular from `state.reserves[nation].regular` (if available; if 0 FP Regulars remain in reserve, the Elite still downgrades using a counter/spare, and the Elite piece itself is permanently removed rather than returned to `reserves`).
3. **Stronghold Siege Downgrade Choice (`continueOrEndBattle`, line 993):**
   - **Note:** Currently auto-downgrades the first Elite in `atkReg.army.units` to press a Siege past Round 1. If a multi-nation Shadow army (e.g. Sauron + Isengard Elites) besieges a Stronghold, allow choosing which Nation's Elite to downgrade.

## 3. The Old King's Crown (`src/games/old-kings-crown/engine.ts`)
1. **Non-Stacking Rule on `Ambush` & `Deploy (1)` Commands (`USE_COMMAND`, lines 1094–1136):**
   - **Bug:** If a card has **printed** `ambush` in `def.commands` (e.g. Uprising Ruse/Assassins), `rc.card.tempCommands = rc.card.tempCommands.filter(c => c !== 'ambush')` only strips `tempCommands` — allowing a card with printed `ambush` to **trigger Ambush infinitely in the same Clash** as long as the player has cards in hand/discard!
   - **Official Rulebook (Commands, p. 14):** Each Command on an Active card can be resolved **at most once per Clash / Season** (and duplicate instances of the same Command on one card do not stack).
   - **Fix:** Track `usedCommandsThisRound: CommandKind[]` on `CardInstance` (resetting in Winter cleanup), and block `USE_COMMAND` if `rc.card.usedCommandsThisRound?.includes(action.command)`.
2. **`The Sword That Slept` Virtual Card Leak (`USE_KINGDOM_CARD`, lines 1559–1577):**
   - **Bug:** Pushes a synthetic `${player.faction}_cavalry` `CardInstance` (`uid: sword_...`) into `state.regionCards[curRegion]`, which then **enters the player's permanent Discard Pile in Winter cleanup**, permanently inflating their deck with a duplicate Cavalry card!
   - **Fix:** Mark synthetic token cards with `temporaryToken?: boolean` and filter them out during Winter cleanup instead of pushing into `owner.discard`.

## 4. Puerto Rico (`src/games/puerto-rico/puertoRicoEngine.ts`)
1. **Craftsman Privilege Single-Good Silent Auto-Resolve (`selectRole`, lines 569–585):**
   - **Audit vs. `tool.md` Section 1.2 ("Never silently auto-resolve player choices"):** When `chooserEligible.length === 1`, lines 569–585 silently grant the 1 good and end Craftsman without showing the privilege prompt. Setting `awaitingChooserBonus: true` whenever `chooserEligible.length >= 1` (for human players; AI still auto-picks in `runAiStep`) lets the human Chooser explicitly see and claim their Craftsman privilege barrel!
2. **Mandatory Captain Shipping vs. Optional Wharf (`getLegalShipments` & `advanceCaptainPointer`, lines 157–210 & 816–849):**
   - **Bug:** `getLegalShipments` includes `'wharf'` alongside mandatory Cargo Ships! Under official *Puerto Rico* rules, **using your Wharf is OPTIONAL** — a player with an active Wharf and 3 Coffee when all 3 Cargo Ships carry Corn/Indigo/Sugar is **NOT forced** to burn their once-per-Captain Wharf if they prefer to hold/warehouse the Coffee (or wait for a later turn), whereas shipping on public **Cargo Ships IS strictly mandatory**!
   - **Fix:** Add a `'pass_wharf'` option in `shipGoodsInCaptain` whenever `getLegalShipments` contains **only** `'wharf'` options (0 legal public Cargo Ship options), while keeping public Cargo Ship deliveries 100% mandatory!
