import { useEffect, useMemo, useRef, useState } from 'react';
import { defaultStepDurationMs, useBattleStepPlayer } from '../../hub/animations';
import { useMatchMemory } from '../../hub/partyCoach';
import type { ClashStep, ClashSummary, Standing, TagTeamState } from './types';

/** Between two turns that were played while this device was still busy with an earlier one. */
const BREATH_MS = 1800;

/** Long enough to read the sentence without hurry. */
const readable = (step: ClashStep): ClashStep =>
  ({ ...step, durationMs: Math.max(defaultStepDurationMs(step.kind), 900 + 36 * step.label.length) });

const NOTHING: ClashStep[] = [];

const healthOf = (state: TagTeamState): Standing =>
  state.players.map((p) => p.fighters.map((f) => Math.max(0, f.hp))) as unknown as Standing;
const powerOf = (state: TagTeamState): Standing =>
  state.players.map((p) => p.fighters.map((f) => f.power)) as unknown as Standing;

/**
 * Every device tells each turn to its end, step by step and at its own pace. What the others have played in the
 * meantime waits in line, so nobody is cut off by somebody quicker. Until a turn has been told, `view` is the table
 * as it was before that turn, with the health and the Power that the steps have reached.
 */
export function useTelling(state: TagTeamState) {
  const newest = state.clashCount ?? 0;
  const [saved, setSaved] = useMatchMemory('bgh.tag-team.told', state.seed ?? 0, newest);
  // A page that is loaded again in the middle of a turn tells this turn once more.
  useEffect(() => setSaved(saved), []);

  /** The number of the turn on the stage. */
  const [at, setAt] = useState(0);
  const clash = state.roundClashes.find((c) => c.no === at && at > 0) ?? null;
  const lastClash = useMemo(
    () => [...state.roundClashes].reverse().find((c) => (c.no ?? 0) > 0) ?? null,
    [state.roundClashes]
  );
  const steps = useMemo(() => clash?.steps?.map(readable) ?? NOTHING, [at, Boolean(clash)]);
  const player = useBattleStepPlayer<ClashStep>({ sequenceKey: clash ? `${state.seed}.${at}` : null, steps });
  const playing = clash !== null && !player.isFinished;
  const replayLast = () => {
    if (clash) player.replay();
    else if (lastClash?.no) setAt(lastClash.no);
  };

  const told = playing ? Math.min(saved, at - 1) : Math.max(saved, at);
  const next = playing ? null : state.roundClashes.find((c) => (c.no ?? 0) > told) ?? null;

  const quietSince = useRef(0);
  useEffect(() => {
    if (playing) return;
    quietSince.current = performance.now();
    if (at > saved) setSaved(at);
  }, [playing, at]);

  const nextNo = next?.no ?? 0;
  useEffect(() => {
    if (!nextNo) return;
    const rested = performance.now() - quietSince.current;
    const timer = window.setTimeout(() => setAt(nextNo), at === 0 ? 0 : Math.max(0, BREATH_MS - rested));
    return () => window.clearTimeout(timer);
  }, [nextNo]);

  const shown = playing ? clash : next;
  const step = playing ? player.activeStep : null;
  const before = step && (player.activeIndex > 0 ? steps[player.activeIndex - 1] : null);
  const view = useMemo(() => (shown ? tableBefore(state, shown) : state), [state, shown]);
  return {
    /** The turn on the stage: the one being told, or the last one that was. */
    clash,
    lastClash,
    replayLast,
    player,
    step,
    playing,
    /** Nothing is left to tell, so this device may go on. */
    caughtUp: !playing && !next,
    told,
    view,
    hp: step?.hp ?? shown?.preHp ?? healthOf(state),
    power: step?.power ?? shown?.prePower ?? powerOf(state),
    /** Health and Power before the step that is told now, to show what it changes. */
    hpBefore: before?.hp ?? (step ? clash?.preHp : undefined),
    powerBefore: before?.power ?? (step ? clash?.prePower : undefined),
  };
}

export type Telling = ReturnType<typeof useTelling>;

/** The table before a turn, with its two cards already turned over. */
function tableBefore(state: TagTeamState, clash: ClashSummary): TagTeamState {
  const { no = 0 } = clash;
  // Only the newest turns keep the table before them. For an older one the next is close enough.
  const before = clash.before ?? state.roundClashes.find((c) => (c.no ?? 0) > no && c.before)?.before;
  return {
    ...state,
    round: clash.round,
    phase: 'fight',
    fightTurnIndex: clash.turnNumber,
    clashCount: no - 1,
    winnerIndex: null,
    winReason: null,
    outcome: undefined,
    pendingFey: null,
    pendingKnowledge: null,
    ready: undefined,
    players: before ? (state.players.map((p, i) => ({ ...p, ...before.teams[i] })) as TagTeamState['players']) : state.players,
  };
}
