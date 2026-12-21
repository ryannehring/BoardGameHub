# BoardGameHub — Full Code & Game Audit (2026-12-20)

> Method: 12 parallel auditors + adversarial critic + synthesis (14 agents, ~500 tool calls). Every cited file body was opened; grep alone was never treated as evidence. No code was changed by the audit. Status: **Partial** — see §8 for Batch D / live-browser / fresh-build gaps.
>
> Provenance: audited against a **dirty working tree** at commit `77ac23d` with ~1,612 insertions of uncommitted Hegemony / War of the Ring changes already present. Those changes already fix agency issues a clean-tree audit would otherwise flag (e.g. summons auto-placed at `validRegionIds[0]`, desktop buy box buying max quantity on one click). Post-audit external review: see §9.

## 0. Correction to the brief

- Repo has **28 games**, not 17: `src/games/registry.ts:39-68`. `AGENTS.md:4,9,31` is stale.
- Hub RNG API is `createSeededRng` / `nextStateRandom` (`src/hub/random.ts:65,87`), not `createRng(seed)`.
- LAN transport is **SSE + HTTP polling**, not WebSockets (`AGENTS.md:33` wrong; `server/lanSyncPlugin.ts`, `src/hub/lanSync.ts:404-511`).

## 1. Executive summary

Structurally sound, lean deps (3 runtime deps), type-clean (`npx tsc --noEmit` pass), every game tested (66 files, 1101 tests; full run 1096/1101 with 5 timeouts, isolated rebirth+wotr 25/25 pass).

| Area | Score /5 | Verdict |
|---|---|---|
| Engine determinism / serializability | 4.5 | Essentially PASS all 28; clone-first, seeded write-back, plain JSON, zero `Math.random` in engines |
| Repo structure / docs | 3.5 | Code healthy; docs stale; 3 non-lazy games bloat entry bundle |
| Tests / type safety | 3.5 | Strict TS, 0 `@ts-ignore`/`any`; no `testTimeout` so full-suite flake |
| Hub primitives (`src/hub/`, 39 files) | 3.5 | Best-engineered LAN code; 3 clipboard behaviours, 16 `Math.random` room codes, dual combat systems |
| UI invariants / hotkeys | 3 | `audit-wave-compliance.mjs` 28/28 by grep; static audit finds fan-lift fails, dialog gaps; only brass/dune/fate/rebirth near-full hotkeys |
| AI quality (18 `ai.ts`) | 3 | Zero `Math.random`; Patchwork/Rebirth/Pax strong; no live AI stall verified on re-inspection (see §9); only 6/18 have difficulty; none >1 ply |
| Assets / performance | 3.5 | 0 broken paths, 3204 `.webp` verified; OKC/WotR atlases decode whole sheets; Google Fonts external |
| LAN / server | 3 | CAS correct today; trusted-LAN only — bearer clientIds broadcast, unredacted hidden info |
| Code quality / a11y | 3 | No TODO/console.log, 100% img alt; 2.5k–4.3k-line App monoliths, `:focus-visible` missing in half of CSS |
| Rules/UX Batches A–D (all 28) | 3.5 | Strong state machines/agency; per-game gaps below (§§5, 11) |

## 2. P0 — Fix first

1. **Wonderland seed replay break** — `wonderlands-war/engine.ts:395-396` calls `generateCryptoSeed()` twice; stored seed ≠ `rngSeed`. Call once. *0.5h.*
2. **Flaky gate** — no `vitest.config`/`testTimeout`; 5× 5000 ms timeouts in full-game sims (e.g. `brass-birmingham/engine.test.ts:213`, `war-of-the-ring/wotrEngine.test.ts:489`) pass isolated. Add `testTimeout: 30000`. *1h.*
3. **LAN cross-room hijack** — lobby actions carry no `instanceId` (`server/lanSyncPlugin.ts:518-525` vs `/state :869-890`); stale tab can hijack reused room code. Add `instanceId` to every lobby action; cap join name (`:620-622`). *1d.*

> Removed/demoted in review (§9) after re-inspection: **(a)** "Fate AI infinite stall" — `choose-event-target` (`fate-of-the-fellowship/types.ts:264`, stub at `ai.ts:169-171`) is never constructed; the engine only emits `search-mitigate`/`battle-mitigate`/`mirror-reorder`/`discard-to-limit` (`engine.ts:1248,1386,1591,1668`). Dead-type cleanup only (P2). **(b)** "Hegemony solo election stall" — false; `createElection` (`hegemony/engine.ts:1661`) auto-confirms every AI vote (`:1685`), so `submitElectionVote` (`:1726`) resolves on the human vote; "Resolve Vote Now" (`HegemonyApp.tsx:3340`) also exists. **(c)** "Spirit Island agency fail" demoted to P1 §3.10: `choose()` (`branchAndClawEffects.ts:121-128`) always prompts when ≥1 option is open and single-target damage (`coreOps.ts:868-882`) is mandatory; the substantive loss is only wipe-all overkill choice (`coreOps.ts:848-866`).

## 3. P1 — Important

1. **Lazy-load 3 eager games** — `cascadia/index.ts:3`, `everdell/index.ts:3`, `forest-shuffle/index.ts:3` direct-import vs 25/28 `React.lazy` (`spirit-island/index.ts:5-7`). Entry chunk 613 KB raw / 166 KB gzip suffers. *1h.*
2. **Structured cutscene events** — Arnak `LostRuinsOfArnakApp.tsx:400-405` + `HegemonyApp.tsx:406-414` use log regexes (Invariant 7 violation). Emit `lastEvent` kinds. *1–2d.*
3. **De-duplicate PRNGs** — 7 local Mulberry copies (Hoth, BotC, Dune, Hegemony, Arnak core, Star Wars, Wonderland) → `src/hub/random.ts`. Also fix `shuffleArray` default `cryptoFloat` (`random.ts:105`) silent non-determinism. *2–3d.*
4. **Hub clipboard / room codes** — one `useCopyToClipboard` with honest failure state; today `GameMenu.tsx:219-226` + `SeedControls.tsx:17-23` show false "copied!" and ~14 games copy-paste `navigator.clipboard`. Use `generateShortRoomCode` (`lanNetwork.ts:9-15`), delete 16 `Math.random` generators. *1d.*
5. **Modal a11y / focus** — `CombatCutsceneShell.tsx:78-82` capture-phase Enter/Space steals button activation; no trap/restore/inert despite `aria-modal`. Uplift `src/games/spirit-island/components/TableDialog.tsx:18-32` (not a hub file today) / native `<dialog>` pattern. Add `:focus-visible`, dice `aria-label` + reduced-motion (`RollingDie.tsx:212-251`, `combatCutsceneShell.css` has 0 reduced-motion rules). Extract `useRollingFace` (duplicated ~170 lines). *2–3d.*
6. **LAN AI policy (future-proofing, not a live stall)** — today the cited games create every LAN seat as human (`isAi: false`), so their `lan.roomId` AI bail cannot stall a running LAN game. If AI seats are ever allowed in LAN, standardize on `hostClientId` host-drive + watchdog (bail sites include CoB, Arnak, Hegemony, Eternal, Drillers, Star Wars, WotR; Puerto Rico + Tag Team use a seat-0 proxy). Note: seat takeover during `playing` already exists via `claim_seat` + `force` (`lanSyncPlugin.ts:829-851`); what's missing is `hostClientId` migration during `playing` (lobby-leave migration at `:799-801` only). *2–3d if LAN AI seats are wanted; otherwise document.*
7. **Test depth** — Puerto Rico 6 cases / 1671-line engine, Hegemony 8 engine + 2 phone (10 total), CoB 20, Everdell 3, Forest 4. SSR render tests do exist (`renderToStaticMarkup` in `wotrEngine.test.ts:199`, `arnakEngine.test.ts:296`, `lanNetwork.test.tsx:28`); interactive DOM tests are what's absent. Illegal-action coverage via `toThrow` undercounts no-op-style engines (Hegemony/WotR return `prevState`, tested via `toBe`). Add per-pending + error-path tests in each engine's own style. *3–5d.*
8. **AI quality** — CoB free placements take `legal[0]` unscored (`cobEngine.ts:1796,1808`); Hegemony AI is fixed-priority scripts (`ai.ts:17-60`, skill `(round+actionTurn)%5 :45`); Forest/Everdell cascades similarly dumb; 5 games lack AI toasts. Score placements, add valuation + toasts. *1–2d for CoB/Hegemony; more broadly 1–2w.*
9. **Hub polish** — generic `useLocalStoragePreference` (mount-write is real in `useTabletopPreferences.ts:50-57`; cross-game overwrite is latent only — all callers pass static `gameId` literals in game-root components today); de-Spirit-Island `lanSync` types (`lanSync.ts:5-23`); unify error surfacing (no `[]`/`null` swallowing in `lanSync.ts:118-153`, `useLanRoom.ts:207-250`); reconcile `CardHandFan` default lift `-28px/1.15` (`cardHandFan.css:9-14`) with Invariant 4; end dual combat systems (`BattleEffects` 1065 lines vs `CombatCutsceneModal`).
10. **Spirit Island wipe-all damage choice (demoted from P0)** — when `amount >= totalHpLeft` with `targets.length > 1` (`coreOps.ts:848-866`) the engine destroys all, preventing deliberate overkill (leave one alive for counterattack/Fear). Offer the `assign_damage` prompt in that case too (Invariant 2 confirmation for the mandatory single-target case is lower value). *0.5–1d.*

## 4. P2 — Polish

- **Docs (1h):** 17→28 (`AGENTS.md:4,9,31`), README row for Feed the Kraken, `index.html:13` title, `AGENTS.md:33` WebSocket→SSE.
- **Assets (2–4d):** slice OKC/WotR atlases (1.2–1.5 MB sheets, `OldKingsCrownApp.tsx:128-215`, `WotrCardArt.tsx:23-24`) to 384 px cards; re-encode `pax-pamir` playmat (623 KB) + 4 legacy 760 px covers; self-host fonts (`index.html:14-19` Google Fonts blocks offline LAN); fix `audit-assets.mjs:41,122` template blindness (1853 "orphans" mostly false positives; only `wotr/board.webp` 858 KB high-confidence). `audit-assets.mjs` itself: 0 broken paths, 2 undefined classes (`DrillerArt.tsx:79,106`). Only 36/986 `<img>` use `loading=lazy`.
- **Fan/hotkey/dialog (3–5d):** complete hotkeys in CoB/Drillers; fix dialog gaps (`EternalDecksApp.tsx:715-716`, `HegemonyApp.tsx:3171-3172`, WotR ×5); bottom-anchor peek bars (`rebirth.css:1699-1702`, `wotrTheme.css:2223-2226` `top: 56px` currently top); standardize 1024–1280 px band; split 2.5k–4.3k-line App monoliths; de-duplicate modal/button CSS (51 files, 1914 KB).
- **Determinism leftovers (1d):** Cascadia/Everdell log-counter reshuffles → persisted cursor; capped log IDs (Hoth/Toy/Tag) → monotonic counters; `formatSeed` doc vs decimal return (`random.ts:52-58`); seed 0 coerced to 1.
- **LAN scale/security (document or fix):** full-snapshot `O(state)` broadcast + `O(all-rooms)` sync rewrite per move/keystroke (debounce lobby name edits); Host/Origin/Content-Type checks in plugin; per-client redaction hook if ever beyond trusted tables; backpressure; migrate 5 bespoke apps onto `useLanRoom`; replace BotC `canReplay ()=>true` (`BloodOnTheClocktowerApp.tsx:201-205`).
- **Dead-type cleanup:** remove unused Fate `choose-event-target` union member + exhaustiveness stub (`fate-of-the-fellowship/types.ts:264`, `ai.ts:169-171`), or wire it if a targeted-event prompt is planned.

## 5. Per-game scorecard (all 28; 18–28 added by Batch D, §11)

| # | Game | Score | Headline |
|---|---|---|---|
| 1 | Spirit Island | B+ | 20+ prompts, 136 tests; wipe-all overkill choice only (P1, §3.10) |
| 2 | Lost Ruins of Arnak | B | 19-variant Pending, 34 tests; log-regex cutscenes |
| 3 | Castles of Burgundy | B− | AI in-engine, `legal[0]` placements, 20 tests, sparse hotkeys |
| 4 | Puerto Rico | C+ | Best HelpCard (614 L); worst test gap (6 cases) |
| 5 | Hegemony | C | Heaviest rules, weakest AI (2/5); mandatory Food is official — only equal-price seller tie-break is silent (`engine.ts:1488`) |
| 6 | Tag Team | B− | Draws modelled, fair AI; lobby `Math.random`, thin chronicle |
| 7 | Toy Battle | A− | Strong fidelity, explicit pendings |
| 8 | Battle of Hoth | B+ | Best error hygiene; auto retreat, 3729-line monolith |
| 9 | Star Wars Deckbuilding | A− | Exemplary agency (test `:108`), AI 4/5; LAN AI off |
| 10 | Drillers | B− | Clean phases; silent hold truncation, no HelpCard |
| 11 | Wonderland's War | B | Best LAN routing; P0 double-seed (A− after fix) |
| 12 | Eternal Decks | B− | 6 stages×5 modes; seed default 1, thin E/F tests |
| 13 | Endeavor: Deep Sea | A− | Strongest in C; full prompts, 5-tab help, AI 4/5 |
| 14 | Old King's Crown | B | Rich bids/tiebreaks; AI hardcodes, atlas perf |
| 15 | War of the Ring | B | All 4 victories, correct acting-side AI; no `G`, top peek bar |
| 16 | Pax Pamir 2E | B+ | Best prompt pattern (disabled reasons); dual-rules router risk |
| 17 | Rebirth | B+ | Simplest explicit model; simulation AI; shallowest AI |
| 18 | Brass: Birmingham | B+ | Full 2-era economy, exemplary modals/hotkeys; iron-source auto-pick, thin action tests |
| 19 | Hansa Teutonica | B | Exemplary claim/displace prompts, complete scoring; thinnest tests (10), AI ignores Move-3 |
| 20 | Patchwork | A− | 33-patch duel + official Automa (24 cards × 5 levels), 41 tests; silent-noop engine errors |
| 21 | Blood on the Clocktower | A− | Script engine all 3 scripts + Travellers, 49 tests, strongest agency; UI-filtered hidden info on LAN |
| 22 | Fate of the Fellowship | B− | Complete co-op loop, exemplary mitigation prompts; desktop share truncates hand, thinnest test depth |
| 23 | Feed the Kraken | B+ | Exact official catalogs, exemplary canReplay, full TV/phone flow; TV-cutscene AI stall |
| 24 | Dune: Imperium – Uprising | B+ | Printed-faithful std/six task-stack engines, 64 tests; triplicate engines + silent legacy fallback |
| 25 | Cascadia | A− | Exact 85-tile / A–D solver fidelity, coupled-draft AI; log-counter RNG reshuffles only |
| 26 | Forest Shuffle | B− | Lua-ported scoring + full expansions, 230-card catalog; Mole effect unimplemented, 4 thin tests |
| 27 | Everdell | C+ | Complete seasons/events skeleton; Crane/Occupied/Fool auto-resolves + wide approximations, 3 thin tests |
| 28 | Magical Athlete | B+ | 72 racers / 4 tracks / 13 twists, exhaustive prompts, host-guarded TV+phone LAN AI; Spoilsport keeps gold |

## 6. Quick wins (<1 h each, ~half a day total)

Wonderland seed · `testTimeout` config · lazy-wrap 3 games · docs sweep · honest clipboard interim · distinct close labels · `generateShortRoomCode` at touched sites · delete `wotr/board.webp` after grep · Patchwork `ADVANCE` fallback · (optional) Fate dead-type removal.

## 7. Already excellent — do not change

Determinism core (clone-first reducers, monotonic counters, plain-JSON state) · LAN CAS + bounded `canReplay` (`lanSync.ts:361-396`; Spirit strictest predicate, FTK per-handler predicates as templates) · agency exemplars (Star Wars pending-queue, Pax disabled reasons) · AI exemplars (Patchwork 5/5, Brass 4.5/5 fallback, Cascadia coupled draft) · hotkey exemplars (Brass/Dune/Fate) · hygiene (strict TS, 0 TODO/console, 27/27 playmats 1920×1080, public-host `timingSafeEqual`). Don't rewrite the RNG, replace SSE/CAS with WebSockets, or homogenize per-game art — fix defects inside these shapes.

## 8. Gaps / unresolved (why this is "partial")

- ~~Batch D missing~~ — **closed by §11** (games 18–28 scored, all AIs rated; critic-verified, zero false P0s).
- ~~No fresh build~~ — **closed in §10** (`tsc + vitest 1122 + build` green together). Board-fidelity + contact sheets still not run — Invariant 7 materiality unverified.
- **No live browser:** DOM nested-button query, ≤8 px shift, viewports, toasts, 2-browser LAN, a11y — all static only. Phone variants spot-checked. (Hegemony election + Fate prompt paths resolved by code inspection in §9; no live repro needed.)
- **Print fidelity** unverified vs physical rulebooks (counts from tests/comments only).
- **Unreconciled counts:** LAN-AI census, `ai.ts` census, room-code count, vitest failing-file names, true orphan census, coverage % (no provider).

## 9. Post-audit external review (2026-12-20)

Two independent reviewers were asked to review the working-tree changes (this report + the pre-existing Hegemony/WotR edits) without editing files. Independently corroborated by the audit author: `npx tsc --noEmit` pass; `npx vitest run src/games/hegemony/ src/games/war-of-the-ring/` — 4 files, 42 tests passed.

### Claude Opus 5.5 — approve with fixes

- **Code can ship; report fixed above.** No blockers. Required report fixes (false Hegemony P0, peek-bar citation, Hegemony test count, dirty-tree provenance) are applied in §§0/2/3/4/5/8.
- Code minors to consider (not blockers): employed-worker meeples are mouse-only `<span onClick>` (`HegemonyApp.tsx:1252,1293`); sell confirmation (`:3117-3150`) lacks focus trap/restore + Peek (`P`); WotR phone Cancel (`WotrPhone.tsx:1039`) discards a multi-move plan in one tap. Nits: `wotrAi.ts:500` conservative `loneNazgul`, `wotrTheme.css:1080` negative width below ~586 px, unmemoised per-render clones (`HegemonyApp.tsx:1104`).
- Praised and left unchanged: all-or-nothing `actionMoveCharacters`, shared `wotrMovers.ts` (fixes besieged-garrison movers), explicit summons/buy-box/worker-queue/sell-confirm agency wins, no new nested buttons, dice-switch clears partial plans.
- Confirmed audit claims: Hegemony log-regex cutscenes, LAN AI skip, `(round+actionTurn)%5` skill pick, pile modal without `role="dialog"`, WotR missing `G` + top peek bar, forced Food auto-buy.
- Not verified by Opus: live browser/layouts/LAN/build, official-rules edge cases, repo-wide counts.

### Gemini Carbon — approve with fixes (`gemini-4-carbon-high`)

- **Code: approve. Report: fixes applied above.** No blockers in the Hegemony/WotR diff (pure/deterministic, invariants respected, official-rules + agency gaps fixed). `npx tsc --noEmit` pass; targeted Vitest 4 files / 42 tests pass (matches Opus + author re-run).
- Required report fixes (all applied): Fate P0 was unreachable dead code → P2 cleanup; Hegemony P0 false → removed (agrees with Opus); Spirit Island P0 overstated → demoted to §3.10 wipe-all-only; `TableDialog` path, LAN-AI contradiction (LAN seats are human; `claim_seat`+`force` takeover exists), test-count / SSR-render / `toThrow` corrections, latent-only overwrite wording.
- Code minors (not blockers, agree/extend Opus): "5₻ Bonus (Commit)" burns 5₻ + Free Action for zero change once workers are already committed — lock it (`phoneActions.ts:741`, `engine.ts:1388`); employed-worker `<span onClick>` blocks keyboard queueing (agrees Opus); 3 desktop Basic Action buttons still bypass `phoneActions` locks (`state_event`/`demonstration`/`build_company`); 721–820 px non-phone viewports over-squeeze `.wotr-map-prompt`. Nits: `wotrMovers` Level-0 guard parity, test `moments` cache freeze, Sell modal missing Peek (`P`) (agrees Opus).
- Praised and left unchanged: atomic multi-character/group movement + Nazgûl relay guard, desktop agency fixes (no silent summons/source picks), worker queue + seller/quantity stepper + 3-tier prices, model-vs-engine property tests. High-value audit findings explicitly confirmed to stay: §0 corrections, Wonderland double-seed, `testTimeout`, LAN `instanceId`, lazy-wrap, log-regex cutscenes, PRNG copies, clipboard false-success, cutscene key capture, CoB `legal[0]`.
- Not verified by Carbon: live layouts/DOM query, full suite + production build (read-only review), Batch D rulebooks beyond cited games.

## 10. Fixes applied (2026-12-20, post-review)

Verified together after all edits: `npx tsc --noEmit` pass · `npx vitest run` **67 files / 1122 tests pass** (previously 1096/1101 with 5 timeouts) · `npm run build` pass · wave compliance 28/28. New regression tests were observed failing before each engine fix.

- **P0 Wonderland seed:** resolve once (`wonderlands-war/engine.ts` `gameSeed`); replay test added.
- **P0 flaky gate:** `testTimeout/hookTimeout: 30000` in `vite.config.ts` (via `vitest/config`).
- **P0 LAN stale-tab guard:** server rejects mismatched `instanceId` on lobby writes + join name capped at 24 (`server/lanSyncPlugin.ts`); client echoes last-seen instance (`src/hub/lanSync.ts` `rememberRoomInstance`). Fresh joins by code (no instance yet) stay allowed — this guards staleness, not auth. Server + client tests added.
- **Lazy-load:** Cascadia/Everdell/Forest Shuffle via `React.lazy`; entry chunk 613 KB → 307 KB raw (96 KB gzip) with separate game chunks.
- **Hegemony (both reviewers):** bonus locked once workers are committed (`phoneActions.ts`, UI-only like "Current wage/price" — engine/rules unchanged); employed/bonus meeples are real `<button>`s with `aria-pressed` + focus ring; desktop Resolve/Demonstration/Build buttons honour `phoneActions` locks; Sell confirmation gains Peek Board (`P`, bottom-anchored bar, Esc returns); pile viewer gains `role="dialog"`.
- **WotR:** phone plan Cancel now needs a second tap ("Discard N moves?"); Level-0 (Gollum) movers excluded in `wotrMovers.ts` (+ test); 240 px floor for `.wotr-map-prompt` at 721–820 px.
- **Spirit Island (§3.10):** multi-Invader Damage always prompts; excess may be wasted to spare an Invader (`assignDamageToUnit` cap removed, "All N (overkill)" button). Bringer dreamed wipes stay immediate (Fear/Push conversion). Regression test added.
- **Fate:** dead `choose-event-target` union member + AI stub removed.
- **Hub honesty/labels:** shared `copyTextToClipboard` (`src/hub/clipboard.ts` + tests incl. failure case); GameMenu/SeedBadge only claim success on real success; seed input `htmlFor`/`id`; hotkeys close label made distinct.
- **Docs/assets:** 17→28 + SSE + RNG API name (`AGENTS.md`), Feed the Kraken row (`README.md`), title (`index.html`); deleted unreferenced `public/assets/wotr/board.webp` (859 KB; `board-hd.webp` is used).
- **Deliberately not done here:** Patchwork `ADVANCE` fallback (null only at the finish where `ADVANCE` itself no-ops — no reachable repro, blind fallback could spin; Batch D §11 independently confirmed unreachable); large P1 refactors (7× PRNG de-duplication, structured cutscene events for Arnak/Hegemony, full clipboard sweep across ~14 game files, modal focus-trap system, per-pending test depth, OKC/WotR atlas slicing, self-hosted fonts, live-browser QA). Those remain as §§3–4 roadmap items.

## 11. Batch D — games 18–28 (2026-12-20)

> Method: 5 parallel auditors (D1 Brass/Hansa/Patchwork · D2 BotC/Fate/Kraken · D3 Dune incl. std/six · D4 Cascadia/Forest/Everdell · D5 Magical Athlete + 8 unrated AIs) + adversarial critic + synthesis. Every cited body opened; §10 fixes not re-reported. Critic: coverage 18–28 complete, zero false P0s, 7/7 spot-checks verified. Author corroboration: fresh `vitest` for all 11 games — 16 files / 232 tests pass; Fate `slice(0,4)` and Forest Mole gaps re-grepped exact. Scorecard rows are in §5 (18–28). **No P0 in Batch D.**

**AI ratings:** Brass 4/5 · Hansa 3.5/5 · Patchwork Master 4.5/5 + Casual 3/5 + Automa fidelity 5/5 · BotC 4/5 · Fate 3.5/5 · Feed the Kraken 3.5/5 · Dune std 4/5 + six 4/5 + legacy 3.5/5 · Cascadia 4/5 · Forest Shuffle 3/5 · Everdell 3/5 · Magical Athlete 3.5/5 · *(previously unrated)* Arnak 4/5 (+ Rival automa 4/5) · War of the Ring 3/5 · Pax Pamir Wakhan 5/5 (printed automa) · Battle of Hoth 3/5 · Toy Battle 4/5 · Wonderland's War 3.5/5 · Eternal Decks 4.5/5 (determinized Monte-Carlo).

**New P1 (critic-verified):** Fate desktop Share shows only first 4 cards (`FateApp.tsx:1838` `slice(0,4)`; phone shows full hand) · Feed the Kraken TV-host AI freezes behind cutscenes in LAN (`FeedTheKrakenApp.tsx:340,271`; workaround Cutscenes OFF) · Forest Mole printed effect has zero engine handling (`data.ts:889`; needs pay-to-play pending + AI/UI) · Everdell Crane/Innkeeper/Occupied/Fool auto-resolves (`engine.ts:681,687-694,700-701`; 5 prompt kinds declared, never constructed) · Magical Athlete Spoilsport cancelled after 1st place keeps gold (`engine.ts:522-526,1505-1513`; trace-proven, needs repro test).

**New P1 (auditor-evidenced, critic did not reopen — not disputed):** Brass iron/coal source auto-pick · Dune silent legacy fallback (`DuneRoot.tsx:14,26`) + `Math.random` room codes ×3 · Hansa AI never Move-3/disc-displace · test depth (Brass actions, Hansa 10, Fate 9 engine, Forest 4, Everdell 3).

**Excellent in Batch D — keep:** Hansa claim/displace prompts · Dune std/six disabled-reason `ask()` + single shared printed catalog · Fate pre-casualty mitigation prompts · Feed the Kraken per-handler `canReplay` · BotC 49 tests (60-seed setup + JSON replay) + suggestion-pre-filled prompts · Patchwork official Automa card-by-card · Cascadia exact bitmask scorers · seeded-only determinism everywhere (zero `Math.random` in engines/AIs).

**Still unresolved:** live-browser DOM/layout/LAN + physical-rulebook print fidelity (static-only, as §8) · BotC legacy tail grep-only.

## 12. Batch D P1 fixes applied (2026-12-20)

Verified after all edits: `tsc` pass · full `vitest` **67 files / 1125 tests pass** · `npm run build` pass (on top of intervening commit `0860623`). Engine regression tests observed failing first (Spoilsport, Mole, Everdell).

- **Fate Share:** desktop shows the full hand (`FateApp.tsx` — removed `slice(0,4)`; engine never capped it, phone already correct).
- **Magical Athlete Spoilsport:** cancellation revokes this race's Gold/Silver trophies and records no winner (`concludeRace`); executed repro/regression test added (closes the trace-only caveat).
- **Feed the Kraken stall:** host auto-dismisses non-victory cutscenes after 3.5 s while an AI crew member waits (`FeedTheKrakenApp.tsx`); phones never freeze behind an unattended TV.
- **Forest Mole:** implemented end-to-end — `mole-play` pending (paid plays via normal handlers until Done/hand-empty), AI plays-or-Done, desktop + phone UI (Done banner, no Sapling shortcut during Mole); regression test added.
- **Everdell agency:** Occupied/Crane/Innkeeper/Fool are now explicit choices — engine requires `payOccupied` / `sacrificeUid` / `targetOpponentId` and revalidates affordability; AI chooses explicitly; shared desktop+phone choice modal (illegal options disabled with reasons, Esc cancels). Regression test added; prior free-play test now opts in explicitly. *Remaining:* Judge swap is still approximated as −1 any, and `judge-swap`/`copy-green`/`ranger-move`/`spend-for-vp` kinds stay unconstructed with inline approximations — rules-fidelity work, not claimed fixed.

## 13. P1 refactors applied (2026-12-20)

Verified together after all edits: `npx tsc --noEmit` pass · full `vitest` **67 files / 1126 tests pass** · `npm run build` pass (entry chunk `index-BZQle0Wr.js` 308.38 kB / 97.06 kB gzip).

- **Unified honest clipboard (completed from interrupted run):** `src/hub/clipboard.ts` is now the single `navigator.clipboard.writeText` call site in `src/`.
- **Unified room codes (completed from interrupted run):** zero `Math.random` calls remain in `src/games/**/*.tsx`.
- **Single Mulberry32 PRNG (`src/hub/random.ts`):** added allocation-free `stepMulberry32`, reused inside `createSeededRng` and `nextStateRandom`, and replaced all 7 local engine copies (`wonderlands-war`, `dune-imperium-uprising`, `hegemony`, `blood-on-the-clocktower`, `battle-of-hoth`, `star-wars-deckbuilding`, `lost-ruins-of-arnak`). Only `src/hub/random.ts:66` now contains `0x6d2b79f5`. Lockstep sequence test added in `src/hub/random.test.ts`.
- **Structured cutscene events (Arnak & Hegemony):** replaced log-regex detection with JSON-serializable `lastCutscene` + monotonic `cutsceneSeq` emitted directly by the engines (`arnakEngine.ts` + `rival.ts`; `hegemony/engine.ts` for `election`, `strike`, `demonstration`, `union`, and `strike_wave`).
- **Modal & dice a11y (`CombatCutsceneShell.tsx`, `combatCutsceneShell.css`, `RollingDie.tsx`, `rollingDie.css`):** added focus trap + focus restore on close (`CombatCutsceneModal` & `HotkeysGuideModal`), stopped capture-phase `Enter`/`Space` from stealing activation from focused buttons/links, added `:focus-visible` rings, added `role="img"` + `aria-label` on `RollingDie`, and added `@media (prefers-reduced-motion: reduce)` guards.

## 14. AI, Dune room-error, and test-depth pass (2026-12-20)

Verified together after all edits: `npx tsc --noEmit` pass · full `vitest` **67 files / 1132 tests pass** · `npm run build` pass (entry chunk `index-Bqii04gw.js` 308.38 kB / 97.04 kB gzip).

- **Castles of Burgundy AI (`cobEngine.ts`):** extracted `pickBestStoragePlacement` (scores tile value + region completion bonus + region size) for `building_city_hall_place` and `castle_free_action` instead of picking `legal[0]`, and sorted `goodsStorage` by count before selling in `castle_free_action`.
- **Hegemony AI (`ai.ts`):** `use_education` now picks a skill matching an open company slot on the board (then a missing Working Class union) instead of blindly cycling `(round + actionTurn) % 5`.
- **Hansa Teutonica AI (`ai.ts`):** now displaces blocking **merchant discs** (paying 2 extra pieces when supply allows) to complete a route, and `move-tradesmen` moves up to `getPlayerLiberMax(active)` pieces instead of always 1.
- **Dune room-fetch error handling (`DuneRoot.tsx`):** missing rooms and failed `fetchRoomState` calls now show an alert with Retry / Open New Table / Back Home instead of silently dropping into the legacy table (existing rooms with no `mode` setting still route to `legacy` for backward compatibility).
- **Test depth:** added 3 Puerto Rico tests (`puertoRicoEngine.test.ts` — illegal actions, Prospector immediate doubloon, deterministic VP-pool endgame) and 3 Hegemony tests (`hegemonyEngine.test.ts` — structured `lastCutscene` monotonic sequence, illegal-action `prevState` rejections, smart `use_education` AI skill pick).

## 15. Peek bars, dialog a11y, Hansa AI scoring fix, and test depth (2026-12-21)

Committed prior stack locally (not pushed): `5aea555` (Magical Athlete + `useSetupChoreography`) and `cbc3693` (audit fixes & P1 refactors).

Verified after this batch: full `vitest` **68/69 files / 1151/1152 tests passed** on first run (only the new Hansa multi-move test failed), then fixed the Hansa stranded-piece bias and re-ran `npx vitest run src/games/hansa-teutonica/engine.test.ts` (**13/13 pass**), `npx tsc --noEmit` (pass), `npm run build` (pass, entry chunk `index-Bn-0ZBma.js` 308.39 kB / 97.06 kB gzip), and `audit-wave-compliance.mjs` (**28/28 compliant**).

- **Bottom-anchored desktop peek bars (Invariant 7):** moved `.rb-peek-bar` (`rebirth.css`) and `.wotr-battle-peek-bar` (`wotrTheme.css`) from `top: 66px`/`top: 56px` to `top: auto; bottom: 18px` to match mobile and the Hub shell.
- **Dialog a11y gaps:** added `role="dialog" aria-modal="true"` + labels on Eternal Decks' shared discard viewer (`EternalDecksApp.tsx`), `aria-modal="true"` on `WotrBattleModal.tsx`, `role="dialog" aria-modal="true"` + labels on 5 modals in `WarOfTheRingApp.tsx` (hunt damage, hand limit discard, game over, card preview, reference), and a descriptive close `aria-label` on Hegemony's pile modal (`HegemonyApp.tsx`).
- **Hansa AI bug caught by new test (`hansa-teutonica/ai.ts`):** `move-tradesmen` was keeping a stranded piece's own `+16` presence bonus on its source route score, making higher-value open targets look artificially worse. Stripped `+16` when `ownOnRoute === 1` so stranded pieces actually relocate to better open routes up to the Liber limit.
- **Test depth (+8 cases):** Everdell (`engine.test.ts` — 15-space cap + 0-space Wanderer, Innkeeper explicit sacrifice, basic exclusive worker spot blocking), Forest Shuffle (`engine.test.ts` — illegal payment & 10-card draw limit, clearing/deck draw + deterministic full-match score replay), and Hansa Teutonica (`engine.test.ts` — AI merchant-disc displacement, AI multi-piece Liber relocation, illegal displacement rejection).

## 16. Hub preference/error polish, DrillerArt CSS, and Brass action tests (2026-12-21)

Committed §15 locally (not pushed): `8fe9bf0`.

Verified together after all edits: `npx tsc --noEmit` pass · full `vitest` **69 files / 1154 tests pass** · `npm run build` pass (entry chunk `index-BGd95ueM.js` 308.39 kB / 97.06 kB gzip) · `audit-assets.mjs` **28 games / 1101 referenced assets / 0 broken paths / 0 missing covers / 0 undefined cutout CSS classes**.

- **`useCutscenesPreference` mount-write (`src/hub/useTabletopPreferences.ts`):** removed the mount-time `localStorage.setItem` effect; preference is now only persisted when explicitly changed via `setCutscenesEnabled` / `toggleCutscenes`, and re-reads cleanly when `gameId` changes.
- **LAN error surfacing (`src/hub/useLanRoom.ts`):** `updateSettings` and `claimSeat` now call `setError(res.error)` on failure instead of silently discarding errors.
- **PRNG JSDoc (`src/hub/random.ts`):** corrected `formatSeed` doc comment to match its decimal return value.
- **DrillerArt CSS (`src/games/drillers/drillers.css`):** added `.dr-mineral-sprite` and `.dr-credit-sprite`, bringing `undefinedCutoutCssClassesCount` from `2` to `0`.
- **Brass action tests (`src/games/brass-birmingham/engine.test.ts`):** added `pass` + out-of-turn rejection + loan `-10` income floor, and Canal Era 1-link cap + valid £3 link placement via `LINK_EDGES` / `state.links`.

## 17. Offline self-hosted fonts & WotR/OKC atlas slicing (2026-12-21)

Committed §16 locally (not pushed): `9518441`.

Verified together: `npx tsc --noEmit` pass · full `vitest` **69 files / 1154 tests pass** · `npm run build` (`tsc -b && vite build`) pass (entry chunk `index-Dv1ZDinw.js` 308.39 kB / 97.08 kB gzip) · `audit-assets.mjs` **28 games / 1094 referenced assets / 0 broken paths / 0 missing covers / 0 undefined cutout CSS classes**.

- **Self-hosted offline fonts (`public/fonts/`):** downloaded and deduplicated latin variable `.woff2` files for all 7 font families (`Cinzel`, `Inter`, `Figtree`, `Fraunces`, `IBM Plex Mono`, `Literata`, `Nunito Sans` — ~300 KB total) into `public/fonts/fonts.css`. Replaced Google Fonts links in `index.html` and removed `@import url('https://fonts.googleapis.com/...')` from `wonderland.css`, `pamir.css`, `endeavorDeepSea.css`, and `rebirth.css`. Zero external font URLs remain anywhere in `index.html`, `src/`, or `public/`.
- **WotR & OKC card atlas slicing (~13 MB of redundant full sheets removed):**
  - Sliced all 5 WotR `3060×3074` (`9×5`) sheets into 110 individual WebP cards (`public/assets/wotr/cards/sliced/<deck>/<idx>.webp`, 96/96 event cards + 14/14 character sprites verified present and visually spot-checked) and updated `WotrCardArt.tsx` + `cardsData.ts`.
  - Sliced all 8 OKC sheets (`nobility`, `uprising`, `clans`, `gathering`, `kingdom_cards`, `wild_kingdom_cards`, `tactics`, `hq_cards`) into 168 individual WebP cards (`public/assets/old-kings-crown/sliced/<sheet>/<idx>.webp`, visually spot-checked including edge cards) and updated `OldKingsCrownApp.tsx`, `oldKingsCrown.css`, and `data.ts`.
  - Deleted the 13 giant full-sheet `.webp` files (~12.9 MB) so cards decode individually (~23–59 KB each) instead of decoding 1.1–1.5 MB atlases.
- **Playmat optimization:** re-encoded `public/assets/pax-pamir/bg-tabletop.webp` (`1920×1080`, `622 KB → 491 KB`).

## 18. Deep Everdell & Brass agency upgrades (2026-12-21)

Verified: full `vitest` run **67/69 files / 1154/1156 tests passed** before fixing 2 test setup typos (`e-dudley-birmingham` and Chip Sweep cost `3` berries), then `npx vitest run src/games/everdell/engine.test.ts src/games/brass-birmingham/engine.test.ts` (**2 files / 24/24 passed**), `npx tsc --noEmit` (clean), and `npm run build` (`tsc -b && vite build`, clean, entry chunk `index-HJptzdV0.js` 308.39 kB / 97.04 kB gzip).

- **Everdell explicit pending choices (`types.ts`, `engine.ts`, `ai.ts`, `EverdellApp.tsx`):**
  - **Woodcarver** (`spend-for-vp`, up to 3 Twigs → 1 VP each), **Monk** (`spend-for-vp`, up to 2 Berries given to an opponent → 2 VP each), and **Doctor** (`spend-for-vp`, up to 3 Berries → 1 VP each) no longer silently spend 1 resource (and Monk now actually transfers the berries to the opponent).
  - **Chip Sweep** (`copy-green`, own city) and **Miner Mole** (`copy-green`, opponent city) now prompt the player to pick the target Green Production card instead of picking the first match.
  - Added `inWave` guard in `activateSingleGreen` so season-change multi-card production waves (`activateAllGreen`) never clobber `state.pending`.
  - Updated `ai.ts` and `EverdellApp.tsx` UI controls for both prompt kinds; added regression tests covering all 5 cards.
  - *Still remaining in Everdell:* Judge swap is still approximated as `-1 any`, and `ranger-move` still grants `+1 any` instead of moving a placed worker.
- **Brass: Birmingham explicit Coal & Iron source choice (`types.ts`, `engine.ts`, `BrassApp.tsx`):**
  - `planCoalSupply` now returns `candidates` and `hasTie` and accepts `preferredSources` to break ties strictly **within the same shortest-distance tier** (closer mines are still forced first per official rules).
  - `planIronSupply` now returns `candidates` and `hasChoice` and accepts `preferredSources` so players can pick which Iron Works anywhere on the board to deplete first.
  - Wired `coalSources` / `ironSources` through `checkBuildLegality` and `case 'build'`, added clickable Coal/Iron source-picker pills inside `BrassApp.tsx`'s radial build menu when a tie/choice exists, and added regression tests covering equidistant Coal tie-breaks, closer-mine enforcement, and Iron Works choice.

## 19. Everdell Judge & Ranger completed (2026-12-21)

Verified after edits: `npx vitest run src/games/everdell/engine.test.ts` (**9/9 passed**, including full 2–4P AI games across all 4 seasons), `npx tsc --noEmit` (clean), and `npm run build` (`tsc -b && vite build`, clean, entry chunk `index-CrdiRnFx.js` 308.39 kB / 97.05 kB gzip).

- **Judge (`judgeSwap`):** removed the flat `-1 any` discount in `canPlayCard` / `applyEverdellAction` / `EverdellApp.tsx`. Added `getLegalJudgeSwaps` and explicit `judgeSwap: { give, for }` payment buttons so Judge now strictly replaces 1 resource in a card's cost with 1 of any other resource the player holds.
- **Ranger (`ranger-move`):** replaced the `+1 any resource` stub with real worker relocation (`getPlacedWorkerSpots` + `resolve-ranger-move`). Moves 1 non-permanent deployed worker from a Basic, Forest, or City destination to a different legally open spot, applying its normal placement rules and rewards. Added AI support and a 2-step worker-then-destination picker in `EverdellApp.tsx`.
- **Regression tests:** added tests verifying Judge rejects silent discounts and unswappable shortages, Judge swaps 1 Pebble for 1 Resin on Farm (leaving `+1 Berry` from Farm's green production), Ranger rejects moving to the same spot, and Ranger relocates a deployed worker and grants the new spot's reward.

## 20. Live browser click-through (2026-12-21)

Verified live against `http://localhost:5173/` in Chromium at `1280×800` via preview automation (`preview_evaluate`; note: `preview_snapshot` returned no screenshot frames because no desktop client displayed the tab, so checks verified DOM, computed CSS, focus state, HTTP status for images/assets, and interactive modal open/close). **Zero issues found.**

| View / Game | Images / Sliced Cards | Nested Interactive | Horiz. Overflow | Specific Checks |
| :--- | :---: | :---: | :---: | :--- |
| Hub Home (`/`) | 28/28 HTTP 200 (lazy) | 0 | — | `externalFonts: []`, `Cinzel:500 800` & `Inter:400 700` loaded locally |
| War of the Ring | 12 imgs + 2 sliced cards HTTP 200 | 0 | None (1280) | `.wotr-battle-peek-bar` computed `fixed; bottom: 18px` |
| Old King's Crown | 8 imgs + 13 sliced cards HTTP 200 | 0 | None (1273) | Kingdom, tactics & faction sliced WebP cards verified |
| Everdell | 32/32 HTTP 200 | 0 | None (1280) | `HotkeysGuideModal` opened with `role="dialog"`, trapped focus inside, closed cleanly |
| Brass: Birmingham | 61/61 HTTP 200 | 0 | None (1280) | Zero error-boundary / console-banner errors on active board |
| Hegemony | 58/58 HTTP 200 | 0 | None (1273) | 24 `<button aria-pressed>` worker meeples; pile modal `aria-label="Draw deck viewer"` & `aria-label="Close draw deck viewer"` |
| Rebirth | — | 0 | None | `.rb-peek-bar` computed `fixed; bottom: 18px`; `externalFonts: []` |

Temporary preview tab closed and dev server stopped after completion. Note: visual screenshot inspection and 2-browser LAN sync remain untested (no screenshot frames available in headless tab).

## 21. Rendered screenshots & P2 tooling/test pass (2026-12-21)

Captured 7 real `1440×900` PNG screenshots via headless Chromium CDP (saved outside repo under session scratch dir) and inspected every frame visually:
- **Hub (`01-hub.png`):** crisp self-hosted `Cinzel` + `Inter`, zero broken covers, clean dark shelf & LAN room list.
- **War of the Ring (`02-wotr.png`):** razor-sharp 4K relief map + sliced event cards in hand fan, zero overlap/bleed.
- **Old King's Crown (`03-okc.png`):** razor-sharp sliced Kingdom, Tactics & Faction cards with zero crop drift.
- **Everdell (`04-everdell.png`):** circular Valley board, Meadow, Forest, Events & Hand crisp (minor cosmetic note: top-right `i` inspect circles on the 4 Special Events slightly overlap the right edge of the event title banners).
- **Brass: Birmingham (`05-brass.png`):** crisp West Midlands painted map, Coal/Iron tubes & HUD.
- **Hegemony (`06-hegemony.png`):** clean politics table, standings & companies (note: while the hand dock is open, it sits over the lower scroll edge covering Policies 6–7 & Middle Class Firms until tucked with `H`).
- **Rebirth (`07-rebirth.png`):** feathered Scotland island over Celtic Sea, crisp self-hosted `Fraunces`/`Figtree`.

P2 upgrades completed and verified (`npx vitest run src/games/fate-of-the-fellowship/engine.test.ts` **12/12 pass** · `npx tsc --noEmit` pass · `audit-board-fidelity.mjs` **28/28 Tier 1** · `audit-assets.mjs --orphans` **0 broken paths / 0 missing covers / 0 undefined cutout CSS classes**):
- **`audit-board-fidelity.mjs`:** added `blood-on-the-clocktower` Tier 1 profile (`town-square-board.webp` + 9 custom WebP tokens) and fixed the hardcoded `/17` denominator to `/${games.length}` → **28/28 Tier 1 | 0 Tier 2 | 0 Tier 3**.
- **`audit-assets.mjs`:** added `index.html` + `public/assets/app/manifest.json`, dynamic template-prefix tracking (50 prefixes), and local `const BASE = '/assets/...'` resolution, cutting false-positive potential orphans from **1,853 → 901** (1,257 referenced assets verified).
- **Fate of the Fellowship tests (`engine.test.ts`, +3 cases → 12 total):** Hope=0 defeat handling, illegal action / out-of-phase rejection, and deterministic identical-seed full solo match outcomes.

