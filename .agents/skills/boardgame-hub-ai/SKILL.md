---
name: boardgame-hub-ai
description: >-
  Board game AI design, tactical tuning, and self-play verification skill for
  BoardGameHub. Use whenever implementing or improving src/games/<game-id>/ai.ts,
  fixing AI stalls or poor decisions, adding AI turn visibility/toasts, or
  writing deterministic multi-AI self-play Vitest suites.
---

# BoardGameHub AI Design, Tuning & Self-Play Skill

Use this workflow to build fast, legal, competitive, and readable AI opponents across 2-player, 4-player, Solo, and Co-op modes.

## 1. Engine & Prompt Completeness (Zero Stalls)

1. **Exhaustive `PendingPrompt` Coverage**:
   - Every `PendingPrompt['kind']` in `types.ts` must have an explicit `case` in `chooseAiAction(state)` (prefer `switch (top.kind)` so TypeScript catches unhandled prompt kinds).
   - Never rely on UI-only side effects—AI must interact strictly through `applyAction(state, action)`.
2. **Cover Every Legal Action Source**:
   - Audit all actions a human can take during their turn (not just the primary card type!). Common blind spots to explicitly evaluate:
     * Published/persistent cards with action slots (e.g. Endeavor Journals, SWDB Capital Ships attacking the Galaxy Row).
     * Stored or one-shot tokens—evaluate **both** resource conversion and special `'effect'` modes (e.g. Endeavor Stored Dive Tokens).
     * Conditional/optional triggers and free conversions (e.g. Drillers default `-3F/+1M`, Reactor Overdrive).
3. **Strict Progress Guarantee**:
   - Every AI step must advance state (`next !== state`). Wrap AI timers in `try/catch` in the UI only as a safety net—fix any thrown error in `ai.ts` immediately.

## 2. Tactical Scoring Heuristics (Avoiding Dumb Moves)

1. **Avoid Pointless Movement / Bounce Loops & Suicide Plays**:
   - **Anti-Oscillation Guard**: Weight `Travel` / movement lower than immediate scoring or board-claiming actions (`Conserve`, `Journal`, `Sonar`, `Dive`, `Attack`, `Claim`) unless moving unlocks deeper/higher-value sites AND the AI still has productive work/follow-up actions there (e.g. Drillers `hasWorkBelow` guard preventing `Surface ↔ Floor 1` ping-pong).
   - **Lookahead Anti-Suicide Guard**: In hand-exhaustion or co-op defeat games (e.g. Eternal Decks), simulate `applyAction` before committing multi-card crafts/burns and reject non-winning actions that leave `hand.length + deck.length === 0`.
   - **Anti-Tunnel-Vision Concentration Cap**: In area-majority / battle games (e.g. Wonderland's War), cap same-region concentration bonuses and reward claiming open contested regions so AI spreads forces intelligently instead of piling 100% into a single zone.
   - Penalize moving a second piece to a zone already occupied by a friendly piece when no extra benefit exists.
2. **Round-Phase Awareness**:
   - Early rounds (`round <= 2`): prioritize engine growth (unlocking extra vessels/workers, higher tiers, attribute tracks, deck thinning).
   - Late rounds (`round >= maxRounds - 1`): pivot hard toward direct VP, mission goals, and tiebreaker bonuses (e.g. Impact markers).
3. **Flexible Piece Conservation**:
   - Use specialized cards/units before burning wildcard/flexible pieces (e.g. save `Team Leader` until specialized Specialists are spent).

## 3. Human-Readable AI Pacing & Visibility

Players should always know **what each AI just did** without losing control of their own view:

1. **Never Hijack Human UI State or Leak AI Prompts**:
   - Gate auto-tab switching, modal focus, and viewport scrolling strictly on `canActLocally && !actorPlayer?.ai`.
   - When an AI seat owns an intermediate `PendingPrompt`, keep the top action ribbon displaying a calm `AI TURN` status rather than player-style `RESOLVE: choose...` directives, and suppress floating toasts while the Chronicle drawer is open.
2. **Detailed Chronicle Entries in `engine.ts`**:
   - Log exact targets, rewards, and card/piece names (e.g. `"Expedition AI 2 placed an Impact marker (1 VP, +1 Res) on the Impact Board."` and `"Expedition AI 1 reassigned Team Leader (+1 Staging disc)."`—never vague `"placed a marker"` or `"finished reassigning"`).
3. **Non-Blocking AI Action Spotlight Toast**:
   - Position floating AI toasts in the **bottom-right corner** (`position: fixed; bottom: 16px; right: 16px; pointer-events: none;`) so they never obscure top-right action buttons (`Pass`, `End Turn`, `Done / Skip`, `GameMenu`).
4. **LAN & Reduced-Motion Safety**:
   - In rooms, the step timer runs only where `lan.runsComputers` is true (the host, or somebody else while the host is gone). It chooses the move inside `lan.mutateShared((now) => ..., undefined, true)` from the newest state.
   - One visible step at a time, about 1.2 to 2 seconds each, told in plain words (`<TurnLine>` `last`), also with reduced motion. A computer player whose move is refused does something simpler instead of standing still.
   - `prefers-reduced-motion: reduce` stops movements, never the pauses: one device moves the computers for the whole room, and everybody has to be able to read along. Fast simulations belong in tests and scripts, not in a match that somebody watches.

## 4. Mandatory Deterministic Self-Play Tests

In `src/games/<game-id>/engine.test.ts`, always include deterministic self-play tests covering:
- **Standard 2-player Competitive AI match** to `game-over` with a finite step guard.
- **Max-player (e.g. 4-player) Competitive AI match** to verify multi-AI congestion, turn order, tiebreakers, and detailed logs.
- **Solo / Co-op AI modes** (where supported by the game).
- **Targeted tactical unit tests** for any fixed AI blind spot (e.g. AI activates a published Journal slot, uses a stored token effect, or picks Conserve over a pointless return bounce).
