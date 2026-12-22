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

## 22. 2-browser LAN sync QA, visual tweaks & refactor roadmap (2026-12-21)

- **Live 2-browser LAN sync QA (`HEG963`, two isolated Chromium contexts over `localhost:5173`):**
  - Tab A created room `HEG963` (`phase: lobby`); Tab B opened `?game=hegemony&room=HEG963` in a separate browser context and auto-joined as `"Player 2"` (`members: ["Citizen", "Player 2"]`, distinct `clientId`s).
  - Stale-tab `instanceId` hijack attempt (`POST /api/rooms/HEG963/lobby` with mismatched `instanceId`) rejected live with **HTTP `409`**.
  - Tab A launched the 2-player match; Tab B transitioned automatically via **SSE** to the live board (`Round 1/5 · Action Turn 1/5`).
  - Tab A played `Grassroots Organizing` → server `version: 3 → 4`, `activeRoleIndex: 0 → 1`; Tab B immediately showed active Capitalist controls (`Quarterly Market Rally`, `L1/L2/L3`, `5₻ Bonus (Commit)`) while Tab A cleanly showed `"Waiting for Player 2 to take their turn..."` with zero leaked decision banners.
  - Note: `DELETE /api/rooms/HEG963` without host payload returned `400` (flagged in Phase 3 of the long-term refactor plan); dev server stopped cleanly.
  - Minor timing note: `tabB` auto-joined as `"Player 2"` before the script typed `"Guest Tab B"`, so Tab A saw `"Player 2"` accurately (UI auto-join works!).
- **Screenshot visual tweaks (verified with fresh `1440×900` screenshots):**
  - **Everdell (`everdell.css`):** moved `.ev-sp-wrap > .ev-mini-info` to `bottom: 2px; right: 2px` so the `i` inspect circles never overlap Special Event title banners.
  - **Hegemony (`hegemonyTheme.css`):** increased `.heg-workspace` bottom padding (`28px → 180px`) so all bottom-row elements (Voting Bag, Public Services, State Events, Unemployed Workers, Assign queue) scroll cleanly above the open sticky hand dock.
- **Long-term refactor plan written:** measured 74,320 lines across `*App.tsx`, 87,000 lines of game CSS, and 3,468 `.webp` files / 149 MB in `public/assets/`. Full 5-phase plan saved in session artifact `long-term-refactor-plan.md`.

## 23. Long-term refactor Phase 1 — shared hub primitives (2026-12-21)

- **Promoted `TableDialog` to `src/hub/TableDialog.tsx`** with `DialogPeekContext` and `TableDialogProps` (`maxWidth`, `onDismiss`, `peekButtonClassName`, `peekKbdClassName`, `peekLabel`), guarding `showModal()`/`close()` with feature/open checks for safe teardown.
- **Preserved Spirit Island compatibility** via a thin wrapper at `src/games/spirit-island/components/TableDialog.tsx` re-exporting `DialogPeekContext` and supplying Spirit Island's default classes (`modal-card si-choice-dialog`, `si-ph-peek`, `si-kbd`) so all existing callers stay untouched.
- **Added `src/hub/modalPrimitives.css`** providing `.bgh-dialog`, `.bgh-dialog::backdrop`, `:focus-visible`, `.bgh-dialog-peek`, `.bgh-dialog-kbd`, and `@media (prefers-reduced-motion: reduce)`.
- **Deduplicated `src/hub/RollingDie.tsx`** by extracting `pickDifferentFace`, `PIP_FACES`, and `useRollingFace<F>` shared between `RollingDie` and `RollingCustomDie`; added `role="img"` and descriptive `aria-label` (including `outcomeLabel`) to `RollingCustomDie`.
- **Added `src/hub/tableDialog.test.tsx`** (5 SSR tests covering hub `TableDialog`, `DialogPeekContext` Peek Board button, Spirit Island wrapper compatibility, `RollingDie`, and `RollingCustomDie`).
- **Verification:** `npx tsc --noEmit` clean · `npx vitest run src/hub/ src/games/spirit-island/` **23/23 files, 420/420 tests pass** (`7.72s`) · `npm run build` clean (`9.10s`, entry chunk `308.39 kB` / `97.05 kB` gzip).
- **Working-tree note:** §22 tweaks (`everdell.css`, `hegemonyTheme.css`) and Phase 1 files remain uncommitted locally; the 12 concurrent `src/games/magical-athlete/*` edits are untouched.

## 24. Long-term refactor Phase 2 (batch 1) — Old King's Crown decomposition (2026-12-21)

- **Split `src/games/old-kings-crown/OldKingsCrownApp.tsx` from `4,294 → 1,401` lines** (`-67.4%`) with zero behavior change, keeping all engine mutation + LAN sync orchestration in the shell and re-exporting `FactionCardArt`, `HqCardArt`, `KingdomCardArt`, and `TacticTileArt` for compatibility:
  - `src/games/old-kings-crown/viewHelpers.ts` (100 lines) — `SetupMode`, `SeatDraft`, `PhoneTab`, `InspectTarget`, `OkcClashEvent`, `phaseLabel`, `possessiveName`, `OKC_HOTKEYS`, `OKC_SETUP_WAVES`.
  - `src/games/old-kings-crown/components/OkcCardArt.tsx` (103 lines) — `FactionCardArt`, `HqCardArt`, `TacticTileArt`, `KingdomCardArt`.
  - `src/games/old-kings-crown/components/OkcModals.tsx` (405 lines) — `CardInspectModal`, `CompendiumModal`, `HandPileModal`.
  - `src/games/old-kings-crown/components/OkcSetup.tsx` (567 lines) — solo/local/LAN setup & lobby screen.
  - `src/games/old-kings-crown/components/OkcRoadAndCouncils.tsx` (478 lines) — Great Road, revealed bids, steal targets, Three Councils & inline Chronicle log.
  - `src/games/old-kings-crown/components/OkcMapPanel.tsx` (657 lines) — 3 Regions & 6 Locations map, deployed cards, clash tallies, Day/Autumn command buttons.
  - `src/games/old-kings-crown/components/OkcFactionMat.tsx` (480 lines) — player board banner, occupied Kingdom cards, HQs, Tactic tiles & Site of Power shop.
  - `src/games/old-kings-crown/components/OkcHandDock.tsx` (508 lines) — parchment live preview strip, flanking deck/discard/lost stacks & `CardHandFan`.
- **Verification:**
  - `npx tsc --noEmit` — clean (exit 0).
  - `npx vitest run` — **70/70 test files, 1,180/1,180 tests passed** (`25.06s`, including `oldKingsCrown.test.ts` **8/8**).
  - `npm run build` — clean (`17.50s`); `OldKingsCrownApp` chunk `171.91 kB → 174.67 kB` (`+1.6%`, gzip `45.70 kB → 46.91 kB`, `+2.6%`, well within ±5%); entry chunk unchanged (`308.39 kB`).
  - Live `1440×900` Chromium render verified (`03-okc-phase2.png`): `errs: []`, `nested: 0`, `brokenImgs: []`, `overflowX: false` (`1433/1440`), `regions: 3`, `handCards: 6`, `roadCards: 4`.
- **Next Phase 2 candidate:** `tag-team/TagTeamApp.tsx` (3,945 lines).

## 25. Long-term refactor Phase 2 (batch 2) — Tag Team decomposition (2026-12-21)

- **Split `src/games/tag-team/TagTeamApp.tsx` from `3,945 → 2,502` lines** (`-36.6%`) with zero behavior change, keeping battle-step choreography, engine mutations, and LAN sync in the shell:
  - `src/games/tag-team/viewHelpers.ts` (41 lines) — `TagTeamAppProps`, `OFFICIAL_FIRST_P1`, `OFFICIAL_FIRST_P2`, `TAG_TEAM_SETUP_WAVES`, `isFighterKnockedOut`, `TAG_TEAM_HOTKEYS`.
  - `src/games/tag-team/components/TagTeamSetup.tsx` (926 lines) — `TagTeamLanLobby` (LAN fighter draft) + `TagTeamSetup` (12/18-fighter solo/local/LAN setup screen).
  - `src/games/tag-team/components/TagTeamBuildDock.tsx` (262 lines) — `BUILD!` step (`CardHandFan`, Crow's Eye banner, pass-and-play privacy cover, Fight Deck insert track).
  - `src/games/tag-team/components/TagTeamModals.tsx` (622 lines) — Combat Log drawer, Seat Claim modal, KO/Match Over modal, Merlin's Ancient Knowledge modal, popped-out Fight Arena popup, Hotkeys guide & Help card host.
- **Verification:**
  - `npx tsc --noEmit` — clean (exit 0).
  - `npx vitest run src/games/tag-team/` — **2/2 test files, 24/24 tests passed** (`1.64s`: `tagTeamEngine.test.ts` 8/8, `arthursLegacy.test.ts` 16/16).
  - `npm run build` — clean (`9.40s`); `TagTeamApp` chunk `186.07 kB → 189.59 kB` (`+1.9%`, gzip `51.89 kB → 53.55 kB`, `+3.2%`, well within ±5%); entry chunk unchanged (`308.39 kB`).
  - Live `1440×900` Chromium renders verified (`08-tag-team-phase2.png` setup + `08-tag-team-arena.png` live arena): `errs: []`, `nested: 0`, `brokenImgs: []`, `overflowX: false` (`1440/1440`), `fighters: 4`, `decks: 2`.
- **Next Phase 2 candidate:** `war-of-the-ring/WarOfTheRingApp.tsx` (3,737 lines).

## 26. Long-term refactor Phase 2 (batch 3) — War of the Ring decomposition (2026-12-21)

- **Split `src/games/war-of-the-ring/WarOfTheRingApp.tsx` from `3,737 → 2,005` lines** (`-46.3%`) with zero behavior change, keeping map targeting, AI loop, battle modal orchestration, and LAN sync in the shell:
  - `src/games/war-of-the-ring/viewHelpers.ts` (60 lines) — `SetupMode`, `ZoomModalTarget`, `MapActionMode`, `NO_PLAN`, `moverIcon`, `countWord`, `planLabel`, `summonName`, `WOTR_SETUP_WAVES`.
  - `src/games/war-of-the-ring/components/WotrModals.tsx` (315 lines) — `WotrZoomModal`, `WotrReferenceModal`.
  - `src/games/war-of-the-ring/components/WotrSetup.tsx` (493 lines) — `WotrLanLobby`, `WotrSetup` (solo/local/LAN setup + inline hotkeys/rules modals).
  - `src/games/war-of-the-ring/components/WotrHandDock.tsx` (380 lines) — floating parchment card readout, crest bar, Character/Strategy deck stacks & `CardHandFan`.
  - `src/games/war-of-the-ring/components/WotrCommandConsole.tsx` (861 lines) — collapsible top-right Command & Action Dice dock (Fellowship, Hunt Allocation, Action Resolution, Character-die mover planner, Summon picker, Action Dice & Elven Rings).
- **Verification:**
  - `npx tsc --noEmit` — clean (exit 0).
  - `npx vitest run src/games/war-of-the-ring/` — **2/2 test files, 33/33 tests passed** (`3.21s`: `wotrEngine.test.ts` 18/18, `wotrMovers.test.ts` 15/15).
  - `npm run build` — clean (`8.65s`); `WarOfTheRingApp` chunk `373.63 kB → 375.86 kB` (`+0.6%`, gzip `104.37 kB → 105.49 kB`, `+1.1%`, well within ±5%); entry chunk unchanged (`308.39 kB`).
  - Live `1440×900` Chromium render verified (`02-wotr-phase2.png`): `errs: []`, `nested: 0`, `brokenImgs: []`, `overflowX: false` (`1440/1440`), `hasCommandDock: true`, `hasHandDock: true`, `handCards: 2`.
- **Next Phase 2 candidate:** `star-wars-deckbuilding/StarWarsDeckbuildingApp.tsx` (3,720 lines).

## 27. Long-term refactor Phase 2 (batch 4) — Star Wars: The Deckbuilding Game decomposition (2026-12-21)

- **Split `src/games/star-wars-deckbuilding/StarWarsDeckbuildingApp.tsx` from `3,720 → 2,094` lines** (`-43.7%`) with zero behavior change, keeping combat/buy handlers, AI loop, cutscenes, and LAN sync in the shell:
  - `src/games/star-wars-deckbuilding/viewHelpers.ts` (106 lines) — `SetupMode`, `PileViewKind`, `LogFilter`, `CombatFeedback`, `getPromptSummary`, `computeShipDamagePreview`, `computeBaseDamagePreview`, `SWDB_SETUP_WAVES`.
  - `src/games/star-wars-deckbuilding/components/SwdbSetup.tsx` (572 lines) — `SwdbLanLobby`, `SwdbSetup` (OG/Clone Wars/Mandalorian setup & lobby screens).
  - `src/games/star-wars-deckbuilding/components/SwdbPromptModal.tsx` (1,069 lines) — full choice prompt modal with Peek Board toggle.
  - `src/games/star-wars-deckbuilding/components/SwdbPileInspectorModal.tsx` (87 lines) — deck/discard/galaxy-discard/exile pile viewer.
- **Verification:**
  - `npx tsc --noEmit` — clean (exit 0).
  - `npx vitest run src/games/star-wars-deckbuilding/` — **2/2 test files, 35/35 tests passed** (`4.43s`: `engine.test.ts` 17/17, `expansion.test.ts` 18/18).
  - `npm run build` — clean (`8.90s`); `StarWarsDeckbuildingApp` chunk `286.34 kB → 287.31 kB` (`+0.3%`, gzip `70.37 kB → 70.55 kB`, `+0.3%`, well within ±5%); entry chunk unchanged (`308.39 kB`).
  - Live `1440×900` Chromium render verified (`09-swdb-phase2.png`): `errs: []`, `nested: 0`, `brokenImgs: []`, `overflowX: false` (`1440/1440`), `handCards: 5`.
- **Next Phase 2 candidate:** `pax-pamir/PaxPamirApp.tsx` (3,634 lines).

## 28. Long-term refactor Phase 2 (batch 5) — Pax Pamir 2E decomposition (2026-12-21)

- **Split `src/games/pax-pamir/PaxPamirApp.tsx` from `3,634 → 2,440` lines** (`-32.9%`) with zero behavior change, keeping turn/action orchestration, AI/Wakhan loop, cutscenes, and LAN sync in the shell:
  - `src/games/pax-pamir/viewHelpers.ts` (293 lines) — `ACT_NAME`, `IMPACT_LABEL`, `SUIT_SYMBOL`, `HELP`, `REGION_GEO`, `BORDER_SEAMS`, `PRINTED_REGION_GEO`, `PRINTED_BORDER_SEAMS`, `mapGeometry`, `VP_TRACK_STOPS`, `vpTrackCoord`, `HERO_PREVIEW_CARDS`, `WAKHAN_SEAT`, `Draft`, `borderLabel`, `pickKey`, `randomRoomCode`, `seatCylinderSrc`, `ribbonOf`, `coalitionInk`, `PAMIR_HOTKEYS`, `PamirClashEvent`, `PAMIR_SETUP_WAVES`.
  - `src/games/pax-pamir/components/PamirCardVisuals.tsx` (310 lines) — `InspectCardButton`, `RupeePill`, `CourtCardVisual`, `MarketBody`, `RegionChips`, `WakhanOption`.
  - `src/games/pax-pamir/components/AfghanistanClothMap.tsx` (412 lines) — embroidered silk-linen cloth map, SVG region hit-areas, dotted border seams, Favored Suit tower, woven VP track, and 3D piece clusters.
  - `src/games/pax-pamir/components/PamirSetup.tsx` (370 lines) — local/AI/Wakhan & LAN lobby setup screen.
- **Verification:**
  - `npx tsc --noEmit` — clean (exit 0).
  - `npx vitest run src/games/pax-pamir/` — **3/3 test files, 101/101 tests passed** (`2.59s`: `engine.test.ts` 54/54, `legacy/engine.test.ts` 13/13, `legacy/wakhan.test.ts` 34/34).
  - `npm run build` — clean (`9.32s`); `PaxPamirApp` chunk `281.15 kB → 281.92 kB` (`+0.3%`, gzip `81.00 kB → 81.47 kB`, `+0.6%`, well within ±5%); entry chunk unchanged (`308.39 kB`).
  - Live `1440×900` Chromium render verified (`10-pax-pamir-board.png` after clicking through `Sit Down` on the pass-the-seat curtain): `errs: []`, `nested: 0`, `brokenImgs: []`, `overflowX: false` (`1433/1440`).
- **Next Phase 2 candidate:** `castles-of-burgundy/CastlesOfBurgundyApp.tsx` (3,492 lines).

## 29. Long-term refactor Phase 2 (batch 6) — Castles of Burgundy decomposition (2026-12-21)

- **Split `src/games/castles-of-burgundy/CastlesOfBurgundyApp.tsx` from `3,492 → 2,500` lines** (`-28.4%`) with zero behavior change, keeping dice/depot/estate placement handlers, AI loop, hotkey dispatch, and LAN sync in the shell:
  - `src/games/castles-of-burgundy/viewHelpers.ts` (89 lines) — `RoundAnimState`, `PendingStorageWarn`, `GAME_ID`, `COB_HOTKEYS`, `CobClashEvent`, `COB_SETUP_WAVES`, `PhoneTab`, `PHONE_TABS`, `TouchPick`, `PieceAction`, `readLobbyExpansions`.
  - `src/games/castles-of-burgundy/components/CobSetup.tsx` (649 lines) — `CobLanLobby`, `CobSetup` (solo/local/LAN parchment setup & lobby screens).
  - `src/games/castles-of-burgundy/components/CobModals.tsx` (568 lines) — storage full warning & replacement modals, expansion/shield prompts, LAN seat claim modal, endgame scoring modal, round-start White Die & flying goods animation, cutscenes, hotkeys guide & resource/icon inspectors.
- **Verification:**
  - `npx tsc --noEmit` — clean (exit 0).
  - `npx vitest run src/games/castles-of-burgundy/` — **2/2 test files, 20/20 tests passed** (`2.85s`: `cobEngine.test.ts` 6/6, `cobExpansions.test.ts` 14/14).
  - `npm run build` — clean (`8.73s`); `CastlesOfBurgundyApp` chunk `177.56 kB → 179.80 kB` (`+1.3%`, gzip `49.52 kB → 50.33 kB`, `+1.6%`, well within ±5%); entry chunk unchanged (`308.39 kB`).
  - Live `1440×900` Chromium render verified (`11-cob-phase2.png`, capturing the live White Die `[6]` → Depot 6 flying Honey animation): `errs: []`, `nested: 0`, `brokenImgs: []`, `overflowX: false` (`1440/1440`).
- **Next Phase 2 candidate:** `hegemony/HegemonyApp.tsx` (3,425 lines).

## 30. Long-term refactor Phase 2 (batch 7) — Hegemony decomposition (2026-12-21)

- **Split `src/games/hegemony/HegemonyApp.tsx` from `3,425 → 2,626` lines** (`-23.3%`) with zero behavior change, keeping economy/politics handlers, AI loop, cutscenes, and LAN sync in the shell:
  - `src/games/hegemony/viewHelpers.ts` (114 lines) — `getWorkerCutoutSprite`, `GAME_ID`, `ROLES_FOR_COUNT`, `ALL_INDUSTRIES`, `MARKET_GOODS`, `plural`, `CONSOLE_LABEL`, `HEGEMONY_SETUP_WAVES`, `getCardEffectBadges`, `HEGEMONY_HOTKEYS`, `HegClashEvent`.
  - `src/games/hegemony/components/HegSetup.tsx` (411 lines) — `HegLanLobby`, `HegSetup` (solo/pass-and-play/LAN setup & lobby screens).
  - `src/games/hegemony/components/HegHandDock.tsx` (196 lines) — sticky bottom fanned action-card hand dock with flanking deck/discard stacks.
  - `src/games/hegemony/components/HegModals.tsx` (390 lines) — Sell Company confirm modal (with Peek Board), Deck/Discard inspector, Parliamentary Election modal, and Game Over Victory modal.
- **Verification:**
  - `npx tsc --noEmit` — clean (exit 0).
  - `npx vitest run src/games/hegemony/` — **2/2 test files, 14/14 tests passed** (`5.09s`: `hegemonyEngine.test.ts` 11/11, `phoneActions.test.ts` 3/3).
  - `npm run build` — clean (`8.59s`); `HegemonyApp` chunk `210.56 kB → 212.67 kB` (`+1.0%`, gzip `56.91 kB → 57.68 kB`, `+1.4%`, well within ±5%); entry chunk unchanged (`308.39 kB`).
  - Live `1440×900` Chromium render verified (`12-hegemony-phase2.png`): `errs: []`, `nested: 0`, `brokenImgs: []`, `overflowX: false` (`1433/1440`), `handCards: 7`, `hasHandDock: true`.
- **Next Phase 2 candidate:** `endeavor-deep-sea/EndeavorApp.tsx` (3,348 lines).

## 31. Long-term refactor Phase 2 (batch 8) — Endeavor: Deep Sea decomposition (2026-12-21)

- **Split `src/games/endeavor-deep-sea/EndeavorApp.tsx` from `3,348 → 2,533` lines** (`-24.3%`) with zero behavior change, keeping pending action handlers, AI loop, cutscenes, dock tabs, and LAN sync in the shell:
  - `src/games/endeavor-deep-sea/viewHelpers.ts` (66 lines) — `SeatConfig`, `defaultSeats`, `randomRoomCode`, `depthSummaryBadges`, `PHASE_STEPS`, `ENDEAVOR_HOTKEYS`, `EndeavorClashEvent`, `ENDEAVOR_SETUP_WAVES`.
  - `src/games/endeavor-deep-sea/components/EndeavorSetup.tsx` (660 lines) — `EndeavorLanLobby`, `EndeavorSetup` (visual scenario picker + expedition setup panel + LAN lobby).
  - `src/games/endeavor-deep-sea/components/EndeavorOceanMap.tsx` (284 lines) — modular 5×5 bathymetric Ocean Map, phone tile zoom, and selected zone footer bar.
  - `src/games/endeavor-deep-sea/components/EndeavorScoreboard.tsx` (80 lines) — `EndGameScoreboard` (competitive & co-op scoring breakdown).
- **Verification:**
  - `npx tsc --noEmit` — clean (exit 0).
  - `npx vitest run src/games/endeavor-deep-sea/` — **2/2 test files, 72/72 tests passed** (`3.72s`: `engine.test.ts` 8/8, `missions.test.ts` 64/64).
  - `npm run build` — clean (`8.59s`); `EndeavorApp` chunk `253.31 kB → 255.16 kB` (`+0.7%`, gzip `66.57 kB → 67.43 kB`, `+1.3%`, well within ±5%); entry chunk unchanged (`308.39 kB`).
  - Live `1440×900` Chromium render verified (`13-endeavor-phase2.png`): `errs: []`, `nested: 0`, `brokenImgs: []`, `overflowX: false` (`1433/1440`), `hasOceanGrid: true`, `zones: 4`.
- **Next Phase 2 candidate:** `puerto-rico/PuertoRicoApp.tsx` (3,288 lines).

## 32. Long-term refactor Phase 2 (batch 9) — Puerto Rico decomposition (2026-12-21)

- **Split `src/games/puerto-rico/PuertoRicoApp.tsx` from `3,288 → 2,266` lines** (`-31.1%`) with zero behavior change, keeping phase/action orchestration, AI loop, cutscenes, hotkey dispatch, and LAN sync in the shell:
  - `src/games/puerto-rico/viewHelpers.ts` (45 lines) — `PR_HOTKEYS`, `PrPhoneTab`, `PR_PHONE_TABS`, `PrClashEvent`, `PR_SETUP_WAVES` (using `React.createElement` for icons to keep the helper module pure `.ts`).
  - `src/games/puerto-rico/components/PrEstateBoard.tsx` (420 lines) — shared San Juan City & Island estate renderer used both inline and inside the Rival Estate Inspector modal.
  - `src/games/puerto-rico/components/PrSetup.tsx` (545 lines) — `PrLanLobby` and `PrSetup` (solo/local/LAN setup & lobby screens).
  - `src/games/puerto-rico/components/PrModals.tsx` (205 lines) — `PrChronicleDrawer`, `PrSeatClaimModal`, and `PrGameOverModal`.
  - `src/games/puerto-rico/components/PrRoleStrip.tsx` (122 lines) — Round Role Cards drafting strip with Doubloon bonuses and zoom inspection buttons.
- **Verification:**
  - `npx tsc --noEmit` — clean (exit 0).
  - `npx vitest run src/games/puerto-rico/` — **1/1 test file, 9/9 tests passed** (`717ms`).
  - `npm run build` (`tsc -b && vite build`) — clean (`10.38s`); `PuertoRicoApp` chunk `108.04 KiB → 109.95 KiB` (`+1.8%`, gzip `29.57 KiB → 30.43 KiB`, `+2.9%`, well within ±5%; Vite decimal display `112.59 kB` / `31.16 kB` gzip); entry chunk unchanged (`308.39 kB` decimal / `301.17 KiB`).
  - Live `1440×900` Chromium render verified (`14-puerto-rico-phase2.png`): `errs: []`, `nested: 0`, `brokenImgs: []`, `overflowX: false` (`1433/1440`), `roleCards: 6`, `cityGrid: true`, `islandGrid: true`.
- **Next Phase 2 candidate:** `battle-of-hoth/HothApp.tsx` (3,258 lines).

## 33. Long-term refactor Phase 2 (batch 10 — COMPLETE) — Battle of Hoth decomposition (2026-12-21)

- **Split `src/games/battle-of-hoth/HothApp.tsx` from `3,258 → 2,236` lines** (`-31.4%`) with zero behavior change, keeping tactical map interactions, dice roll choreography, AI loop, hotkeys, and LAN sync in the shell:
  - `src/games/battle-of-hoth/viewHelpers.ts` (254 lines) — `HothAppProps`, `HOTH_SETUP_WAVES`, `ALL_HOTH_DIE_FACES`, `EvaluatedHothDie`, `HothClashData`, `HothDockFanItem`, `evaluateHothRollDice`, `HOTH_HOTKEYS`, `isScenarioId`, `rollSnapshotSig`, `isReversibleTransition`, `campaignReady`.
  - `src/games/battle-of-hoth/components/HothSetup.tsx` (532 lines) — `HothScenarioSelector` (2-pane 18-mission selector + commanders + campaign options + LAN join/create) and `HothLanLobby`.
  - `src/games/battle-of-hoth/components/HothHandDock.tsx` (301 lines) — floating fanned Command Card hand dock with deck/discard stacks, pass-and-play privacy cover, and hover readout pill.
  - `src/games/battle-of-hoth/components/HothModals.tsx` (353 lines) — Discard Pile inspector, Enlarged Card inspector, Battle Clash cutscene modal (with `RollingCustomDie`), Hotkeys guide, and Official Rules & Reference Charts modal.
- **Verification:**
  - `npx tsc --noEmit` — clean (exit 0).
  - Full repo `npx vitest run` — **70/70 test files, 1,197/1,197 tests passed** (`29.16s`).
  - `npm run build` (`tsc -b && vite build`) — clean (`19.64s`); `HothApp` chunk `214.55 KiB → 217.30 KiB` (`+1.3%`, gzip `56.57 KiB → 57.92 KiB`, `+2.4%`, well within ±5%; Vite decimal display `219.70 kB → 222.51 kB` / `59.31 kB` gzip); entry chunk steady (`308.40 kB` decimal / `301.17 KiB`, gzip `94.80 KiB`).
  - Live `1440×900` Chromium render verified (`15-hoth-phase2.png`): `errs: []`, `nested: 0`, `brokenImgs: []`, `overflowX: false` (`1440/1440`), `hasHandDock: true`, `handCards: 4`, `hexBoard: true`.
- **Phase 2 complete (10/10 top monoliths decomposed):** **`36,141 → 22,603` shell lines (`-37.5%`)**, every chunk within ±5%, 10/10 rendered `1440×900` screenshots verified clean, and full repo test suite green (**70/70 files, 1,197/1,197 tests**).

## 34. Long-term refactor Phase 3 (batch 1) — LAN hardening, name-write debounce & legacy type deprecation (2026-12-21)

- **Origin/Host & Content-Type guards (`server/lanSyncPlugin.ts`):**
  - Mutating `/api/rooms*` requests (`POST`, `DELETE`) now reject mismatched `Origin` vs `Host` headers (HTTP `403`, allowing `options.publicUrl()` origin match) and non-JSON `Content-Type` headers (HTTP `415`). No-header CLI/test requests remain accepted.
  - Confirmed `DELETE /api/rooms/:id` intentionally enforces CAS `{ instanceId, baseVersion }` preconditions (`400` without payload, `409` while clients are connected, `200` when disconnected with current revision) — no server weakening needed.
- **Debounced lobby-name writes (`src/hub/useLanRoom.ts`):**
  - Name-only `updateMember({ name })` calls now debounce by `250ms` across all 23 games using `useLanRoom`, flushing automatically before non-name `updateMember` calls (merging latest pending name) and `startGame`, and clearing on `leaveRoom`/unmount.
- **Legacy Spirit Island lobby field deprecation (`src/hub/lanSync.ts`, `server/lanSyncPlugin.ts`, Spirit Island callers):**
  - Marked `LobbyState.useBlightedIslandCard?: boolean` optional and `@deprecated` (keeping runtime default `true` in `server/lanSyncPlugin.ts` and `?? true` guards in `SpiritIslandApp.tsx` and `LobbyScreen.tsx`).
- **Tests & verification:**
  - Added `server/lanSyncPlugin.test.ts` test covering cross-origin `POST` (`403`), non-JSON `Content-Type` (`415`), same-origin `application/json; charset=utf-8` (`200`, defaulting `useBlightedIslandCard: true`), and cross-origin `DELETE` (`403`).
  - `npx tsc --noEmit` — clean (exit 0).
  - `npx vitest run server/ src/hub/ src/games/spirit-island/ src/games/fate-of-the-fellowship/lobby.test.ts` — **26/26 test files, 440/440 tests passed** (`5.21s`).
  - `npm run build` (`tsc -b && vite build`) — clean (`9.14s`; entry chunk `308.40 kB`).
  - Live dev-server + headless Chromium smoke check: `CROSS_ORIGIN=403`, `CONTENT_TYPE=415`, `STALE_INSTANCE=409`, `BROWSER={"joined":true,"memberCount":2,"members":["Host","Player 2"],"version":2}`, `DELETE_CAS=200`.
- **Remaining Phase 3 candidate (batch 2):** migrate the 5 remaining bespoke LAN games onto `useLanRoom` (`toy-battle`, `battle-of-hoth`, `puerto-rico`, `tag-team`, `spirit-island`).

## 35. Long-term refactor Phase 3 (batch 2 — COMPLETE) — Migrate remaining 5 bespoke LAN games onto `useLanRoom` (2026-12-21)

- **Migrated all 5 remaining bespoke LAN games onto `src/hub/useLanRoom.ts`** (eliminating duplicated SSE subscriptions, auto-join effects, room state boilerplate, and direct child `lanSync` calls; **0 bespoke LAN games remain** across all 28 titles):
  - `src/games/toy-battle/ToyBattleApp.tsx` (chunk `104.65 kB → 103.34 kB`).
  - `src/games/battle-of-hoth/HothApp.tsx` (chunk `222.51 kB → 221.33 kB`).
  - `src/games/puerto-rico/PuertoRicoApp.tsx`, `components/PrSetup.tsx`, `components/PrModals.tsx` (chunk `112.58 kB → 111.18 kB`).
  - `src/games/tag-team/TagTeamApp.tsx`, `components/TagTeamModals.tsx` (chunk `189.58 kB → 188.02 kB`).
  - `src/games/spirit-island/SpiritIslandApp.tsx` (preserving `restoreBoardMap` wrapper inside `mutateShared`; chunk `522.45 kB → 520.35 kB`).
- **Hub fix (`src/hub/useLanRoom.ts`):** `updateSettings` now forwards `extra?.useBlightedIslandCard` without coercing `undefined` to `true`, so partial settings updates (e.g. Spirit Island `handleMatchOptions`) never silently reset `useBlightedIslandCard`.
- **Verification:**
  - Bespoke LAN audit confirmed **0 remaining bespoke LAN games** across `src/games/*`.
  - `npx tsc --noEmit` — clean (exit 0).
  - `npx vitest run src/games/toy-battle/ src/games/battle-of-hoth/ src/games/puerto-rico/ src/games/tag-team/ src/games/spirit-island/ src/hub/ server/` — **31/31 test files, 509/509 tests passed** (`5.60s`).
  - `npm run build` (`tsc -b && vite build`) — clean (`9.17s`; entry chunk `308.40 kB → 308.14 kB`).
  - Live `toy-battle` `useLanRoom` smoke test: `{"joined":true,"errs":[],"memberCount":2,"members":["Blue","Player 2"],"version":2}`, `DELETE_CAS=200`.
- **Phase 3 core complete** (optional AI-in-LAN & per-client hidden-info redaction deferred until needed). **Next:** **Phase 4** (asset helper-path tracking + BotC explicit `canReplay` predicates).

## 36. Long-term refactor Phase 4 (batch 1) — Asset audit convergence, map re-encoding & BotC explicit `canReplay` (2026-12-21)

- **Asset audit script convergence (`.agents/skills/boardgame-hub-assets/scripts/audit-assets.mjs`):**
  - Excluded `*.test.ts` / `*.test.tsx` from asset path scans (removing 4 false-positive `/assets/test/*` broken paths from `src/hub/tableDialog.test.tsx`).
  - Added tracking for `import.meta.env.BASE_URL + 'assets/...'` (`workshopArt.ts`), `BASE + 'dir/...'` string concatenation (`arnak/assets.ts`), and template literals with inline filenames before `${...}` (`pax-pamir/data.ts`, `endeavor-deep-sea/assets.ts`, `rebirth/assets.ts`).
  - Result: **`brokenPathsCount: 0`**, **`missingCovers: []`**, **`undefinedCutoutCssClassesCount: 0`**, **`referencedAssets: 1,270`**, **`templatePrefixesTracked: 54`**, **`potentialOrphansCount: 901 → 18`**.
  - Shortlist of 18 remaining orphan candidates (not deleted pending owner confirmation): `everdell/cards/c-{41700,41800,42700}.webp`, `hegemony/companies/pub_{1..10}.webp`, `hoth/die_infantry2.webp`, `old-kings-crown/councils.webp`, `spirit-island/portraits/{bringer,eyes,thunderspeaker}.webp`.
- **Oversized asset audit & safe re-encoding (all 12 largest assets confirmed lossy `VP8`/`VP8X`):**
  - Re-encoded the 3 primary boards with significant savings at `quality=86, method=6` and visually verified all 3 razor-sharp with preserved alpha coastlines:
    - `public/assets/wotr/board-hd.webp`: `1,137.3 KB → 742.2 KB` (`-34.7%`).
    - `public/assets/rebirth/boards/ireland-island.webp`: `828.9 KB → 716.4 KB` (`-13.6%`).
    - `public/assets/rebirth/boards/scotland-island.webp`: `850.3 KB → 748.3 KB` (`-12.0%`).
    - Total saved: **`609.6 KB` (`-21.6%`)**. Left already-tight boards (`arnak/board*.webp`, `rebirth/boards/{ireland,scotland}.webp`, `old-kings-crown/board.webp`, `wonderlands-war/board/main-board.webp`) untouched.
  - Noted 4 legacy `760px` hub covers (`cover_cob.webp`, `cover_drillers.webp`, `cover_hoth.webp`, `cover_starwars.webp`) — kept intact rather than upscaling.
- **BotC explicit `canReplay` predicates (`BloodOnTheClocktowerApp.tsx`, `BotcPhoneView.tsx`):**
  - Removed blind `() => true` replay fallback in `mutateGame`; default is now strict CAS (`undefined`).
  - Added explicit per-action replay predicates on concurrent actions across both desktop and phone views: `night_actions` + matching `day` (`submitNightAction`), `day_voting` + matching `day`/`nomination` (`castVote`), and `day_discussion` + matching `day` (`postPublicSpeech`).
- **Verification:**
  - `node .agents/skills/boardgame-hub-assets/scripts/audit-assets.mjs --orphans` — exit 0, `brokenPathsCount: 0`, `potentialOrphansCount: 18`.
  - `npx tsc --noEmit` — clean (exit 0).
  - `npx vitest run src/games/blood-on-the-clocktower/` — **2/2 test files, 49/49 tests passed** (`3.21s`).
  - `npm run build` (`tsc -b && vite build`) — clean (`8.82s`; entry chunk `308.14 kB`).
- **Remaining Phase 4/5 items:** physical rulebook verification on the 5 priority titles (`everdell`, `forest-shuffle`, `dune-imperium-uprising`, `hegemony`, `war-of-the-ring`), optional deletion of confirmed unused orphan assets from the 18-file shortlist, and Phase 5 (thin-suite unit tests + checked-in headless CDP smoke script).

## 37. Long-term refactor Phase 5 & orphan cleanup — ALL ZEROS asset audit, thin-suite tests & checked-in CDP smoke harness (2026-12-21)

- **Confirmed all 18 remaining orphan candidates (`audit-assets.mjs --orphans`):**
  - **Kept 3 live dynamic assets:** `public/assets/spirit-island/portraits/{bringer,eyes,thunderspeaker}.webp` (loaded via `import.meta.env.BASE_URL + 'assets/spirit-island/portraits/' + id + '.webp'` in `SpiritPortrait.tsx` and `SpiritCardArt.tsx`). Updated `audit-assets.mjs` to track inline `import.meta.env.BASE_URL + 'assets/.../'` expressions.
  - **Deleted 15 confirmed unused orphan assets** (`0` refs across `src/`, `public/assets/app/`, `index.html`, `scripts/`, `.agents/`; **`~396 KB` removed**):
    - `public/assets/everdell/cards/c-{41700,41800,42700}.webp` (old alternate cards, visually verified)
    - `public/assets/hegemony/companies/pub_{1..10}.webp` (superseded by named company assets)
    - `public/assets/hoth/die_infantry2.webp` (superseded by `die_infantry.webp`)
    - `public/assets/old-kings-crown/councils.webp` (superseded by interactive `OkcRoadAndCouncils.tsx`)
  - **Asset audit result:** **`gamesScanned: 28`**, **`referencedAssets: 1,270`**, **`brokenPathsCount: 0`**, **`missingCovers: []`**, **`undefinedCutoutCssClassesCount: 0`**, **`templatePrefixesTracked: 55`**, **`potentialOrphansCount: 0`**.
- **Thin-suite engine tests (+9 cases across the 3 thinnest engines):**
  - `src/games/feed-the-kraken/engine.test.ts` (+3): illegal team appointments/off-phase bids, mutiny gun-bid clamping to held guns & captain exclusion, deterministic seed setup replay.
  - `src/games/drillers/engine.test.ts` (+3): illegal card plays/buys/out-of-fuel conversions, 1/turn emergency damage limit, deterministic solo AI seed replay.
  - `src/games/rebirth/engine.test.ts` (+3): throwing on occupied/nonexistent hexes, terrain separation in `legalHexesForTile`, deterministic Scotland AI seed replay.
- **Checked-in headless CDP & 2-browser LAN smoke harness (`scripts/smoke-cdp.mjs`, `npm run smoke:cdp`):**
  - Spawns isolated `vite` + headless Chromium process groups (auto-cleaned via `process.kill(-pid)` on exit), verifies `errs: []`, `nested: 0`, `brokenImgs: []`, `overflowX: false` at `1440×900` across `--games=...`, and verifies LAN security/sync (`403` cross-origin, `415` non-JSON `Content-Type`, `409` stale `instanceId`, live 2nd-browser auto-join, `200` CAS `DELETE`).
- **Final verification:**
  - `node .agents/skills/boardgame-hub-assets/scripts/audit-assets.mjs --orphans` — exit `0`, **all zeros** (`0` broken, `0` missing covers, `0` undefined cutout classes, `0` orphans).
  - `npm run smoke:cdp -- --port=5196 --cdp-port=9396` — exit `0` (`hub`, `puerto-rico`, `battle-of-hoth`, plus LAN `SMK168`: `403`/`415`/`409`/`memberCount: 2`/`200`).
  - `npx tsc --noEmit` — clean (exit `0`).
  - Full repo `npx vitest run` — **70/70 test files, 1,241/1,241 tests passed** (`10.86s`).
  - `npm run build` (`tsc -b && vite build`) — clean (`8.54s`; entry chunk `308.14 kB`).
- **Long-term refactor roadmap complete (Phases 1–5):** only ongoing physical-rulebook verification on the 5 priority titles (`everdell`, `forest-shuffle`, `dune-imperium-uprising`, `hegemony`, `war-of-the-ring`) remains as future work. All changes remain uncommitted locally (nothing pushed); `src/games/magical-athlete/*` untouched.

## 38. Wave 2 Track A (batch 1) — Wonderland's War decomposition (2026-12-21)

- Committed §22 + Phases 1–5 locally as **`c5c4307`** (not pushed).
- **Split `src/games/wonderlands-war/WonderlandApp.tsx` from `3,063 → 1,487` lines** (`-51.5%`) with zero behavior change, keeping AI driver, battle draw/bust fx, cutscenes, hotkeys, and `useLanRoom` orchestration in the shell:
  - `src/games/wonderlands-war/viewHelpers.ts` (231 lines) — `FACTIONS`, `WONDERLAND_SETUP_WAVES`, `ROMAN_ROUND`, `TRACK_LABEL`, `SeatRow`, `BattleFx`, `HandItem`, `freshRows`, `spot`, `ringCell`, `ringPlateStyle`, `ringStandeeStyle`, `touchWords`, `PhoneTab`, `phasePillInfo`, `contextualPrompt`, `randomRoomCode`, `WONDERLAND_HOTKEYS`, `WonderClashEvent`, `chooseRegion`, `describe`.
  - `src/games/wonderlands-war/components/WonderlandSetup.tsx` (573 lines) — `WonderlandLanLobby` and `WonderlandSetup`.
  - `src/games/wonderlands-war/components/WonderlandPromptRibbon.tsx` (464 lines) — `PromptRibbon` (contextual prompt, pending choices, Forge chip/track tray, phone Market dock, Quest fan picker).
  - `src/games/wonderlands-war/components/WonderlandTables.tsx` (543 lines) — `TeaTable`, `WarTable`, `RegionStrip`, `TeaConfirm`, and `ScoreSheet`.
- **Verification:**
  - `npx tsc --noEmit` — clean (exit 0).
  - `npx vitest run src/games/wonderlands-war/` — **1/1 test file, 13/13 tests passed** (`668ms`).
  - `npm run build` (`tsc -b && vite build`) — clean (`9.34s`); `WonderlandApp` chunk `140.07 KiB → 141.38 KiB` (`+0.9%`, gzip `40.62 KiB → 41.13 KiB`, `+1.3%`; Vite decimal `143.43 kB → 144.77 kB`); entry chunk unchanged (`308.14 kB`).
  - Live `1440×900` Chromium render verified (`16-wonderland-phase2.png`): `errs: []`, `nested: 0`, `brokenImgs: []`, `overflowX: false` (`1433/1440`), `hasTeaTable: true`, `hasRegions: 5`, `hasRibbon: true`.
- **Next Track A candidate:** `eternal-decks/EternalDecksApp.tsx` (2,947 lines).

## 39. Wave 2 Track A (batch 2) — Eternal Decks decomposition (2026-12-21)

- **Split `src/games/eternal-decks/EternalDecksApp.tsx` from `2,947 → 2,238` lines** (`-24.1%`) with zero behavior change, keeping play/jewel handlers, AI partner loop, awakening cutscenes, hotkeys, and `useLanRoom` orchestration in the shell:
  - `src/games/eternal-decks/viewHelpers.ts` (116 lines) — `GAME_ID`, `ETERNAL_HOTKEYS`, `EternalClashEvent`, `ETERNAL_DECKS_SETUP_WAVES`, `ENERGY`, `FIELD_SHORT_TAG`, `DIFF_CLASS`, `SeatDraft`, `draftsFor`, `nextSignal`, `placedFace`, `getLaneBlockReason`, `shortCurse`.
  - `src/games/eternal-decks/components/EternalCardVisuals.tsx` (137 lines) — `WoodblockCard` and `EternalCutscene`.
  - `src/games/eternal-decks/components/EternalModals.tsx` (149 lines) — `EternalModals` (`EternalHelpCard`, shared discard viewer, board zoom modal, Chronicle log drawer).
  - `src/games/eternal-decks/components/EternalSetup.tsx` (562 lines) — `EternalLanLobby` and `EternalSetup`.
- **Verification:**
  - `npx tsc --noEmit` — clean on first pass (exit 0).
  - `npx vitest run src/games/eternal-decks/` — **2/2 test files, 40/40 tests passed** (`1.71s`: `stages.test.ts` 28/28, `engine.test.ts` 12/12).
  - `npm run build` (`tsc -b && vite build`) — clean (`8.94s`); `EternalDecksApp` chunk `158.14 KiB → 159.53 KiB` (`+0.9%`, gzip `48.31 KiB → 48.98 KiB`, `+1.4%`; Vite decimal `161.94 kB → 163.36 kB`); entry chunk unchanged (`308.14 kB`).
  - Live `1440×900` Chromium render verified (`17-eternal-decks-phase2.png`): `errs: []`, `nested: 0`, `brokenImgs: []`, `overflowX: false` (`1433/1440`), `hasRoot: true`, `cardArts: 3`.
- **Next Track A candidate:** `brass-birmingham/BrassApp.tsx` (2,932 lines).

## 40. Wave 2 Track A (batch 3) — Brass: Birmingham decomposition (2026-12-21)

- **Split `src/games/brass-birmingham/BrassApp.tsx` from `2,932 → 2,306` lines** (`-626` lines, `-21.4%`) with zero behavior change, keeping AI driver, city/link action handlers, hotkeys, and `useLanRoom` orchestration in the shell:
  - `src/games/brass-birmingham/viewHelpers.ts` (140 lines) — `ActionMode`, `ROMAN`, `HOTKEY_SPECS`, `DEFAULT_SEATS`, `DOCK_INDUSTRY_ORDER`, `shortCardBannerTitle`, `getCardArtUrl`, `getCardBannerColor`, `renderMarketTube` (pure `.ts` using `React.createElement`; imported `marketNextBuyPrice` from `./data`).
  - `src/games/brass-birmingham/components/BrassSetup.tsx` (249 lines) — `BrassSetupScreen`.
  - `src/games/brass-birmingham/components/BrassRadialBuild.tsx` (228 lines) — `RadialCityOption` and `BrassRadialBuild` (preserving Coal/Iron source pickers and `Peek Board`).
  - `src/games/brass-birmingham/components/BrassModals.tsx` (221 lines) — `BrassIndustriesModal`, `BrassIncomeTrackModal`, and `BrassLogDrawer`.
- **Verification:**
  - `npx tsc --noEmit` — clean (exit 0; fixed 1 import path: `marketNextBuyPrice` from `./data` instead of `./engine`).
  - `npx vitest run src/games/brass-birmingham/` — **1/1 test file, 16/16 tests passed** (`2.17s`).
  - `npm run build` (`tsc -b && vite build`) — clean (`9.12s`); `BrassApp` chunk `134.86 KiB → 136.03 KiB` (`+0.9%`, gzip `38.61 KiB → 38.99 KiB`, `+1.0%`; Vite decimal `139.29 kB`, Vite gzip `40.22 kB`); entry chunk unchanged (`308.14 kB` / `300.91 KiB`).
  - Live `1440×900` Chromium render verified (`18-brass-phase2.png`): `errs: []`, `nested: 0`, `brokenImgs: []`, `overflowX: false` (`1440/1440`), `hasBoard: true`, `cardImgs: 58`, `hasTopbar: true`; clicked `Start Industrial Era` and visually inspected full-bleed Midlands map, Coal/Iron market tubes, right-side industry dock, `ACTION 1/1` wheel, player cards, and 8-card bottom hand peek.
- **Next Track A candidate:** `fate-of-the-fellowship/FateApp.tsx` (2,639 lines).

## 41. Wave 2 Track A (batch 4) — Fate of the Fellowship decomposition (2026-12-21)

- **Split `src/games/fate-of-the-fellowship/FateApp.tsx` from `2,639 → 1,793` lines** (`-846` lines, `-32.1%`) with zero behavior change, keeping AI companion loop, targeting/action handlers, hotkeys, and `useLanRoom` orchestration in the shell:
  - `src/games/fate-of-the-fellowship/viewHelpers.ts` (66 lines) — `BATTLE_DIE_IMAGES`, `SEARCH_DIE_IMAGES`, `HOTKEYS`, `TargetingMode`, `SetupSeatDraft`, `makeDefaultSeats`, `randomRoomCode`.
  - `src/games/fate-of-the-fellowship/components/FateSetup.tsx` (278 lines) — `FateSetupScreen` (banner, LAN lobby wait card, mode/difficulty/seed controls, hero roster customization).
  - `src/games/fate-of-the-fellowship/components/FateHandDock.tsx` (171 lines) — `FateHandDock` (tuckable hand & tokens dock, flat upright cards with sibling inspect icons).
  - `src/games/fate-of-the-fellowship/components/FateModals.tsx` (602 lines) — `FateOverlays` (Chronicle drawer, online wait/AI toasts, `FateSeatDialog`, Battle/Search/Major Event cutscenes, Discard to hand limit, Mirror of Galadriel reorder, `FateHelpCard`, `HotkeysGuideModal`).
- **Verification:**
  - `npx tsc --noEmit` — clean (exit 0; fixed `useLanRoom<FateGameState>` single-generic type arg and `ShadowEventReport | null`).
  - `npx vitest run src/games/fate-of-the-fellowship/` — **2/2 test files, 17/17 tests passed** (`lobby.test.ts` 5/5, `engine.test.ts` 12/12).
  - `npm run build` (`tsc -b && vite build`) — clean (`9.04s`); `FateApp` chunk `163.18 KiB → 165.02 KiB` (`+1.1%`, gzip `45.49 KiB → 46.48 KiB`, `+2.2%`; Vite decimal `167.10 kB → 168.98 kB`, Vite gzip `46.82 kB → 47.85 kB`); entry chunk unchanged (`308.14 kB` / `300.91 KiB`).
  - Live `1440×900` Chromium render verified (`19-fate-phase2.png`): clicked `Begin the Quest`, `errs: []`, `nested: 0`, `brokenImgs: []`, `overflowX: false` (`1440/1440`), `imgCount: 32`, `hasBoard: true`, `hasDock: true`; visually verified Middle-earth map, HUD bars, right sidebar objectives/seats, and bottom `FateHandDock`.

## 42. Wave 2 Track A (batch 5) — Patchwork decomposition (2026-12-21)

- **Split `src/games/patchwork/PatchworkApp.tsx` from `2,617 → 1,946` lines** (`-671` lines, `-25.6%`) with zero behavior change, keeping placement/touch gesture handlers, AI/Automa driver, hotkeys, and `useLanRoom` orchestration in the shell:
  - `src/games/patchwork/viewHelpers.ts` (24 lines) — `SETUP_WAVES`, `PATCHWORK_HOTKEYS`, `SetupMode`.
  - `src/games/patchwork/components/PatchworkSetup.tsx` (532 lines) — `PatchworkSetupScreen` (mode tabs, seat config, Automa deck/level selector, seed input, LAN lobby).
  - `src/games/patchwork/components/PatchworkCutscene.tsx` (266 lines) — `PatchworkCutscene` (`seven-by-seven`, `automa-bonus`, `income-harvest`, and `game-finished` cutscenes).
  - `src/games/patchwork/components/PatchworkChronicle.tsx` (45 lines) — `PatchworkChronicle` slide-over drawer.
- **Verification:**
  - `npx tsc --noEmit` — clean on first pass (exit 0).
  - `npx vitest run src/games/patchwork/` — **2/2 test files, 41/41 tests passed** (`engine.test.ts` 13/13, `automa.test.ts` 28/28).
  - `npm run build` (`tsc -b && vite build`) — clean (`9.04s`); `PatchworkApp` chunk `113.34 KiB → 114.30 KiB` (`+0.8%`, gzip `33.13 KiB → 33.49 KiB`, `+1.1%`; Vite decimal `116.06 kB → 117.05 kB`, Vite gzip `34.17 kB → 34.49 kB`); entry chunk unchanged (`308.14 kB` / `300.91 KiB`).
  - Live `1440×900` Chromium render verified (`20-patchwork-phase2.png`): clicked `Start Quilting Match`, `errs: []`, `nested: 0`, `brokenImgs: []`, `overflowX: false` (`1440/1440`), `imgCount: 16`, `hasBoard: true`, `quilts: 2`, `marketCards: 3`; visually verified 3-column wood tabletop, both linen 9×9 quilts, spiral time track, Next 3 market cards, milestones card, and clockwise ring queue.
- **Wave 2 Track A complete:** All 5 target monoliths decomposed (`14,198 → 9,770` shell lines, **`-4,428` lines / `-31.2%`** across `WonderlandApp`, `EternalDecksApp`, `BrassApp`, `FateApp`, `PatchworkApp`).

## 43. Wave 2 Track B — `TableDialog` adoption & top-level CSS deduplication (2026-12-21)

- **Shared primitive (`src/hub/modalPrimitives.css`):** Added frameless native `<dialog>` wrapper `.bgh-dialog-frame` (`::backdrop`, `:focus-visible`, `prefers-reduced-motion`) so existing themed modal cards gain native top-layer stacking, focus trapping, inert background, `Esc` dismiss, and focus restoration with zero visual redesign.
- **Migrated 23 bespoke modal `<div role="dialog">` wrappers onto `TableDialog` (`src/hub/TableDialog.tsx`):**
  - `eternal-decks` (**3 dialogs**): `EternalModals.tsx` (`showDiscard` `maxWidth={660}`, `zoomBoard` `maxWidth={860}`) and `EternalHelpCard.tsx` (`maxWidth={860}`).
  - `wonderlands-war` (**2 dialogs**): `WonderlandVisuals.tsx` (reference/card gallery viewer) and `WonderlandHelpCard.tsx`.
  - `star-wars-deckbuilding` (**18 dialogs**): all 17 `<div className="modal-backdrop">` prompt dialogs in `SwdbPromptModal.tsx` plus `PickPromptDialog` in `ExpansionUI.tsx`.
- **Top-level CSS deduplication (`0` duplicates remain across all 4 largest stylesheets):**
  - `src/games/wonderlands-war/wonderland.css`: merged **2** duplicate top-level selectors (`.ww-plate.is-empty`, `.ww-region.is-target`) → `510` top-level rules, **`0` duplicates**.
  - `src/games/star-wars-deckbuilding/starWarsDeckbuilding.css`: merged **8** duplicate top-level selectors (`.sw-zone-row`, `.sw-base-title-group`, `.sw-card.sw-aff-neutral`, `.sw-card-targetable`, `.sw-pilot-stack-wrap`, `.sw-kbd`, `.sw-base-badges`, `.sw-galaxy-slot`) → `589` top-level rules, **`0` duplicates**.
  - Confirmed `bloodOnTheClocktower.css` (`330` top-level rules) and `eternal.css` (`310` top-level rules) already had **`0` duplicate top-level selectors**.
- **Verification:**
  - `npx tsc --noEmit` — clean (exit 0; re-verified after `maxWidth` polish on Eternal Decks).
  - `npx vitest run src/hub/tableDialog.test.tsx src/games/eternal-decks/ src/games/wonderlands-war/ src/games/star-wars-deckbuilding/` — **6/6 test files, 93/93 tests passed** (`4.37s`).
  - `npm run build` (`tsc -b && vite build`) — clean (`8.92s`); shared `TableDialog` chunk `1.39 kB` (`gzip 0.77 kB`) **reduced** every migrated chunk: `StarWarsDeckbuildingApp` `287.26 kB → 286.55 kB` (`-0.71 kB`), `WonderlandApp` `144.77 kB → 144.65 kB` (`-0.12 kB`), `EternalDecksApp` `163.36 kB → 163.23 kB` (`-0.13 kB`), `SpiritIslandApp` `520.35 kB → 519.14 kB` (`-1.21 kB`).
  - Live `1440×900` Chromium verification:
    - `21-eternal-dialog.png`: opened `Field & Eternal Guide` → `<dialog open>`, `errs: []`, `nested: 0`, `overflowX: false`, `closedByEsc: true` (added `maxWidth={860}` / `maxWidth={660}` afterward so backdrop click-to-dismiss hugs the card edge instead of `1408px`).
    - `22-wonderland-dialog.png`: opened `Official TTS Reference Sheets` → `<dialog open>`, `rect === innerRect` (`1080×828`), `errs: []`, `nested: 0`, `overflowX: false`, `closedByEsc: true`.
    - `23-swdb-trackb.png`: launched `Launch Galactic Conflict` → active board renders cleanly post-CSS-dedup (`errs: []`, `nested: 0`, `overflowX: false`).
- **Remaining Track B candidates (optional):** `blood-on-the-clocktower` modals (`3` in `BloodOnTheClocktowerApp.tsx`, `1` in `BotcHelpCard.tsx`) and `StarWarsDeckbuildingApp.tsx` non-prompt overlays (`3`).

## 44. Wave 2 Track C — Thinnest test suites & rulebook edge-case coverage (2026-12-21)

- **Added +15 deterministic rulebook & edge-case tests** across the 5 thinnest single-file game suites (confirmed `spirit-island` actually has `137` tests across `14` nested files via `rglob`):
  - `src/games/forest-shuffle/engine.test.ts` (**`7 → 10`**, +3): 3P (`123`) & 4P (`127`) official deck sizing + 3 Winter cards, 10-card Clearing overflow flush & `clearing-flush` event, standard Cave `+1 VP/card` scoring.
  - `src/games/toy-battle/toyBattleEngine.test.ts` (**`7 → 10`**, +3): Enemy HQ instant-win capture along `hq_b → b14 → b12 → b7 → b3 → b1 → hq_r`, medal-goal instant victory, deterministic AI seed replay & illegal disconnected deploy rejection.
  - `src/games/cascadia/engine.test.ts` (**`8 → 11`**, +3): Nature Token decouple (rejects mismatch without token; stays active through the turn), Nature Token market wipe (rejects with `0` tokens, returns wiped tokens to bag), 2P habitat majority bonuses & tie-split (`+2/0` and `+1/+1`).
  - `src/games/old-kings-crown/oldKingsCrown.test.ts` (**`8 → 11`**, +3): rejects duplicate Spring bids by the same player (simultaneous bidding), deterministic full 4-player AI seed replay, non-negative supporter & influence invariants across full AI match.
  - `src/games/puerto-rico/puertoRicoEngine.test.ts` (**`9 → 12`**, +3): active Office duplicate-good sale stacked with Large Market (`+2`) + Trader Chooser privilege (`+1`) = `7`, 12/12 City Spaces triggering `endGameTriggered`, Captain spoilage returning excess non-warehoused barrels to supply.
- **Full-repo verification (Tracks A + B + C combined):**
  - `npx tsc --noEmit` — clean (exit `0`).
  - `npx vitest run` — **70/70 test files, 1,256/1,256 tests passed** (`10.50s`; up from `1,241` at `c5c4307`).
  - `npm run build` (`tsc -b && vite build`) — clean (`10.03s`).

## 45. Wave 3 (batch 1) — `TableDialog` wave 2: War of the Ring & Star Wars: DBG + Esc priority fix (2026-12-21)

- **Committed Wave 2 locally as `881bcd1`** (`39 files changed, 6,478 insertions(+), 4,894 deletions(-)`, not pushed).
- **Migrated 12 more full-modal overlays onto native `<TableDialog className="bgh-dialog-frame">`** (**35 total** migrated across Tracks B + B2):
  - **War of the Ring (`7` dialogs):**
    - `src/games/war-of-the-ring/components/WotrModals.tsx` — `WotrZoomModal` (`maxWidth={660}`), `WotrReferenceModal` (`maxWidth={920}`).
    - `src/games/war-of-the-ring/components/WotrSetup.tsx` — setup hotkeys modal (`maxWidth={520}`).
    - `src/games/war-of-the-ring/WarOfTheRingApp.tsx` — Hunt damage (`maxWidth={520}`), Hand limit discard (`maxWidth={700}`), Game over (`maxWidth={540}`), Hotkeys (`maxWidth={520}`).
    - Remaining `role="dialog"` sites (`3`) are intentionally non-centered/custom surfaces (`WotrPhone` sheet, floating `WotrMiniatures` region popup, custom `WotrBattleModal` arena).
  - **Star Wars: Deckbuilding Game (`5` dialogs — finishes all standard modals to `0`):**
    - `src/games/star-wars-deckbuilding/components/SwdbPileInspectorModal.tsx` (`maxWidth={820}`).
    - `src/games/star-wars-deckbuilding/SwdbHelpCard.tsx` (`maxWidth={960}`).
    - `src/games/star-wars-deckbuilding/SwdbCombatCutsceneModal.tsx` — `SwdbHotkeysModal` (`maxWidth={520}`).
    - `src/games/star-wars-deckbuilding/StarWarsDeckbuildingApp.tsx` — Pass-and-Play privacy handoff (`maxWidth={480}`), Match victory (`maxWidth={560}`).
    - Remaining `role="dialog"` sites (`2`) are intentionally custom surfaces (slide-over Chronicle drawer and 2-card Combat Cutscene modal).
- **Real UX bug caught & fixed live in `StarWarsDeckbuildingApp.tsx`:** Pressing `Escape` while a modal (`Hotkeys`, `Guide`, or `Pile Inspector`) was open during the opening setup animation previously intercepted `Escape` to call `setupAnim.skip()` instead of closing the topmost modal. Moved modal `Escape` checks ahead of `setupAnim.isAnimating`.
- **Verification:**
  - `npx tsc --noEmit` — clean (exit `0`).
  - `npx vitest run src/hub/tableDialog.test.tsx src/games/war-of-the-ring/ src/games/star-wars-deckbuilding/` — **5/5 test files, 73/73 tests passed** (`4.37s`).
  - `npm run build` (`tsc -b && vite build`) — clean (`9.14s` pre-Esc fix; re-verified post-fix); `WarOfTheRingApp` chunk `375.82 kB → 375.37 kB` (`-0.45 kB`), `StarWarsDeckbuildingApp` chunk `286.55 kB → 286.28 kB` (`-0.27 kB`).
  - Live `1440×900` Chromium verification:
    - `24-wotr-dialog.png`: opened `War of the Ring Keyboard Hotkeys` → `<dialog open>`, `rect === innerRect` (`520×447`), `errs: []`, `nested: 0`, `overflowX: false`, `closedByEsc: true`.
    - `25-swdb-dialog.png`: opened `Star Wars Deckbuilding Keyboard Hotkeys` → `<dialog open>`, `rect === innerRect` (`520×534`), `errs: []`, `nested: 0`, `overflowX: false`; caught `closedByEsc: false` during setup animation, fixed, and re-verified `{"opened":true,"closedByEsc":true}`.
- **Next Wave 3 candidates:** remaining `role="dialog"` modal migrations (`dune-imperium-uprising`, `lost-ruins-of-arnak`, `blood-on-the-clocktower`) or remaining `<12`-test suites (`everdell` 9, `feed-the-kraken` 9, `drillers` 10, `rebirth` 10).

## 46. Wave 3 (batch 2) — `TableDialog` wave 3: Dune Uprising, Arnak & Blood on the Clocktower (2026-12-21)

- **Migrated 13 more standard centered modal overlays onto native `<TableDialog className="bgh-dialog-frame">`** (**48 total** migrated across Tracks B + B2 + Wave 3 Batch 2):
  - **Dune: Imperium – Uprising (`6` dialogs):**
    - `src/games/dune-imperium-uprising/DuneModals.tsx` — Decision Prompt, Inspect Player, Pile Viewer (all `maxWidth={640}`).
    - `src/games/dune-imperium-uprising/DuneApp.tsx` — Match Victory Summary (`maxWidth={640}`), Imperium Market Gallery (`maxWidth={980}`).
    - `src/games/dune-imperium-uprising/DuneHelpCard.tsx` — Reference (`maxWidth={760}`).
    - *(Left `DuneApp` non-modal Chronicle drawer and `SixApp`/`StdApp` pass-the-screen overlays untouched.)*
  - **Lost Ruins of Arnak (`4` dialogs):**
    - `src/games/lost-ruins-of-arnak/components/ArnakModals.tsx` — Expedition Choice (`maxWidth={660}`), Final Scoring (`maxWidth={740}`), Expedition Guide (`maxWidth={740}`).
    - `src/games/lost-ruins-of-arnak/LostRuinsOfArnakApp.tsx` — Pass Device (`maxWidth={480}`).
    - *(Left non-modal drawers, phone bottom sheets, and payment focus backdrop untouched.)*
  - **Blood on the Clocktower (`3` dialogs):**
    - `src/games/blood-on-the-clocktower/BotcHelpCard.tsx` — Script & Rules (`maxWidth={920}`).
    - `src/games/blood-on-the-clocktower/BloodOnTheClocktowerApp.tsx` — Seat Inspector (`maxWidth={440}`), Phone Join QR modal (`maxWidth={680}`).
    - *(Left slide-over Chronicle drawer untouched.)*
- **Verification:**
  - `npx tsc --noEmit` — clean on first pass (exit `0`).
  - `npx vitest run src/hub/tableDialog.test.tsx src/games/dune-imperium-uprising/ src/games/lost-ruins-of-arnak/ src/games/blood-on-the-clocktower/` — **8/8 test files, 162/162 tests passed** (`6.90s`).
  - `npm run build` (`tsc -b && vite build`) — clean (`11.42s`); all 3 chunks shrank: `DuneRoot` `207.41 kB → 207.21 kB` (`-0.20 kB`), `LostRuinsOfArnakApp` `223.05 kB → 222.93 kB` (`-0.12 kB`), `BloodOnTheClocktowerApp` `226.82 kB → 226.68 kB` (`-0.14 kB`).
  - Live `1440×900` Chromium verification (all 3 matched `rect === innerRect`, `errs: []`, `nested: 0`, `overflowX: false`, `closedByEsc: true`):
    - `26-dune-dialog.png`: `Dune: Imperium – Uprising Reference` (`760×576`).
    - `27-arnak-dialog.png`: `Lost Ruins of Arnak — Expedition Guide` (`740×636`).
    - `28-botc-dialog.png`: `Blood on the Clocktower Script & Rules` (`920×792`).

## 47. Wave 4 — `TableDialog` wave 4: Toy Battle, Drillers & Hegemony (2026-12-21)

- **Committed Wave 3 locally as `554b2d3`** (`15 files changed, 200 insertions(+), 151 deletions(-)`, not pushed).
- **Migrated 18 more standard centered modal overlays onto native `<TableDialog className="bgh-dialog-frame">`** (**66 total** across 11 games):
  - **Toy Battle (`7` dialogs):**
    - `src/games/toy-battle/ToyBattleHelpCard.tsx` — Troop Card (`maxWidth={560}`), Base Stack (`maxWidth={560}`), Reference Guide (`maxWidth={880}`).
    - `src/games/toy-battle/ToyBattleApp.tsx` — Discard Pile, Pass Device Privacy Shield, Claim Squad Seat, Match Victory (all `maxWidth={560}`).
    - *(Left non-modal slide-over Battle Chronicle drawer untouched.)*
  - **Drillers (`7` dialogs — finishes all bespoke `role="dialog"` modals to `0`):**
    - `src/games/drillers/DrillersApp.tsx` — Card Zoom (`maxWidth={680}`), Deck & Discard Piles (`maxWidth={780}`), Battery Flip (`maxWidth={620}`), Overflow Storage (`maxWidth={620}`), Final Scoreboard (`maxWidth={860}`), Repair & Remove (`maxWidth={820}`), Rules Guide (`maxWidth={880}`).
  - **Hegemony (`4` dialogs — finishes all bespoke desktop modals to `0`):**
    - `src/games/hegemony/HegemonyApp.tsx` — Rules & Official Player Aids (`maxWidth={820}`), Asset Zoom (`maxWidth={920}`).
    - `src/games/hegemony/components/HegModals.tsx` — Sell Company (`maxWidth={460}`), Deck/Discard Pile Viewer (`maxWidth={620}`).
    - *(Left `HegemonyPhone` mobile sheets untouched.)*
- **Verification:**
  - `npx tsc --noEmit` — clean on first pass (exit `0`).
  - `npx vitest run src/hub/tableDialog.test.tsx src/games/toy-battle/ src/games/drillers/ src/games/hegemony/` — **5/5 test files, 39/39 tests passed** (`5.16s`).
  - `npm run build` (`tsc -b && vite build`) — clean (`9.60s`); all 3 chunks shrank: `ToyBattleApp` `103.34 kB → 103.05 kB` (`-0.29 kB`), `DrillersApp` `122.62 kB → 122.29 kB` (`-0.33 kB`), `HegemonyApp` `212.62 kB → 212.41 kB` (`-0.21 kB`).
  - Live `1440×900` Chromium verification (all 3 matched `rect === innerRect`, `errs: []`, `nested: 0`, `overflowX: false`, `closedByEsc: true`):
    - `29-toybattle-dialog.png`: `Toy Battle Reference Guide` (`880×588`).
    - `30-drillers-dialog.png`: `Drillers Rules and Mechanics Guide` (`880×427`).
    - `31-hegemony-dialog.png`: `Hegemony Rules and Official Player Aids` (`820×350`).










