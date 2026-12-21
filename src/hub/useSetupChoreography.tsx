import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FastForward } from 'lucide-react';
import './setupChoreography.css';

export interface SetupWave {
  /** Unique wave identifier, e.g. 'board' | 'bases' | 'tracks' | 'market' | 'hand' */
  id: string;
  /** Short human-readable label displayed in the floating SetupStageToast */
  label: string;
  /** Cumulative delay in ms from start of setup when this wave reveals */
  delayMs: number;
}

export type SetupMotionKind = 'deal' | 'drop' | 'slide';

export interface UseSetupChoreographyOptions {
  /**
   * Stable key representing the current match instance (e.g. String(seed)).
   * Changing matchKey while `enabled` is true triggers a fresh setup wave sequence.
   * Pass null when on the setup screen.
   */
  matchKey: string | null;
  /** Ordered list of setup waves starting from wave 0 (base board). */
  waves: readonly SetupWave[];
  /**
   * Only animate when true (e.g. turn === 1 for a freshly started game).
   * When false (e.g. joining a mid-game LAN room), all waves reveal immediately.
   */
  enabled?: boolean;
  /** Extra milliseconds after the final wave starts before marking setup complete (default 520ms). */
  settleDurationMs?: number;
}

export interface SetupChoreographyResult {
  /** True while staged waves are actively playing out. */
  isAnimating: boolean;
  /** Current highest revealed wave index (0..waves.length-1), or waves.length when settled. */
  waveIndex: number;
  /** Human-readable label of the currently revealing wave. */
  currentLabel: string;
  /** 1-based step number for UI progress display. */
  stepNumber: number;
  /** Total number of waves. */
  totalSteps: number;
  /** 0..1 progress fraction for progress bar. */
  progress: number;
  /** Returns true if the given wave has been revealed (or setup is settled). */
  isRevealed: (waveId: string) => boolean;
  /** Returns CSS class (`hub-setup-hidden`, `hub-setup-deal|drop|slide`, or `''` when settled). */
  waveClass: (waveId: string, motion?: SetupMotionKind) => string;
  /** Returns inline `--hub-stagger` CSS custom property for sequential per-item deal/drop timing. */
  itemStyle: (
    waveId: string,
    itemIndex: number,
    staggerMs?: number
  ) => React.CSSProperties | undefined;
  /** Immediately skips to the fully settled board state. */
  skip: () => void;
}

/** Pure helper returning the highest wave index revealed at `elapsedMs`. */
export function computeRevealedWaveIndex(
  waves: readonly SetupWave[],
  elapsedMs: number
): number {
  if (waves.length === 0) return 0;
  let revealed = 0;
  for (let i = 0; i < waves.length; i += 1) {
    if (elapsedMs >= waves[i]!.delayMs) {
      revealed = i;
    }
  }
  return revealed;
}

/** Pure helper computing CSS stagger delay string for an item inside a setup wave. */
export function computeItemStaggerMs(itemIndex: number, staggerMs = 65): number {
  return Math.max(0, Math.round(itemIndex * staggerMs));
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Shared BoardGameHub hook that stages a new match's tabletop setup in delayed waves:
 * Wave 0 (base board) -> Wave 1 (bases/landmarks) -> Wave 2 (tracks/decks) ->
 * Wave 3 (market/board pieces) -> Wave 4 (opening hand/tokens).
 *
 * StrictMode-safe, reduced-motion-aware, and skippable at any moment.
 */
export function useSetupChoreography({
  matchKey,
  waves,
  enabled = true,
  settleDurationMs = 520,
}: UseSetupChoreographyOptions): SetupChoreographyResult {
  const totalSteps = waves.length;
  const settledIndex = totalSteps;
  // Key the timers on what the waves say, not on the array's identity. A caller that passes an
  // inline array literal hands over a new array on every render; keyed on identity, each render
  // restarted the sequence, so it never settled until Skip (and the constant re-renders starved
  // other timers, such as an AI turn runner, of the time they needed to fire).
  const wavesKey = waves.map((w) => `${w.id}@${w.delayMs}`).join('|');
  const wavesRef = useRef(waves);
  wavesRef.current = waves;

  const [waveIndex, setWaveIndex] = useState<number>(settledIndex);
  const completedKeysRef = useRef<Set<string>>(new Set());

  const waveOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    wavesRef.current.forEach((w, idx) => map.set(w.id, idx));
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on content (see wavesKey)
  }, [wavesKey]);

  const skip = useCallback(() => {
    if (matchKey) {
      completedKeysRef.current.add(matchKey);
    }
    setWaveIndex(settledIndex);
  }, [matchKey, settledIndex]);

  useEffect(() => {
    if (!matchKey || totalSteps === 0) {
      setWaveIndex(settledIndex);
      return;
    }
    if (!enabled || prefersReducedMotion() || completedKeysRef.current.has(matchKey)) {
      completedKeysRef.current.add(matchKey);
      setWaveIndex(settledIndex);
      return;
    }

    // Start at wave 0 (base board visible, subsequent waves hidden until their delay)
    setWaveIndex(0);
    const timers: number[] = [];
    const waves = wavesRef.current;

    waves.forEach((wave, idx) => {
      if (idx === 0) return;
      const t = window.setTimeout(() => {
        setWaveIndex((prev) => Math.max(prev, idx));
      }, Math.max(0, wave.delayMs));
      timers.push(t);
    });

    const lastDelay = waves[totalSteps - 1]?.delayMs ?? 0;
    const settleTimer = window.setTimeout(() => {
      completedKeysRef.current.add(matchKey);
      setWaveIndex(settledIndex);
    }, Math.max(0, lastDelay) + settleDurationMs);
    timers.push(settleTimer);

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on content (see wavesKey)
  }, [matchKey, enabled, wavesKey, totalSteps, settledIndex, settleDurationMs]);

  const isAnimating = Boolean(matchKey && waveIndex < settledIndex);
  const clampedIdx = Math.min(Math.max(0, waveIndex), Math.max(0, totalSteps - 1));
  const currentLabel = waves[clampedIdx]?.label ?? 'Setting up table…';
  const stepNumber = isAnimating ? clampedIdx + 1 : totalSteps;
  const progress = totalSteps > 0 ? Math.min(1, stepNumber / totalSteps) : 1;

  const isRevealed = useCallback(
    (waveId: string): boolean => {
      if (!isAnimating) return true;
      const idx = waveOrderMap.get(waveId);
      if (idx === undefined) return true;
      return waveIndex >= idx;
    },
    [isAnimating, waveOrderMap, waveIndex]
  );

  const waveClass = useCallback(
    (waveId: string, motion: SetupMotionKind = 'deal'): string => {
      if (!isAnimating) return '';
      const idx = waveOrderMap.get(waveId);
      if (idx === undefined) return '';
      if (waveIndex < idx) return 'hub-setup-hidden';
      return `hub-setup-${motion}`;
    },
    [isAnimating, waveOrderMap, waveIndex]
  );

  const itemStyle = useCallback(
    (
      waveId: string,
      itemIndex: number,
      staggerMs = 65
    ): React.CSSProperties | undefined => {
      if (!isAnimating) return undefined;
      const idx = waveOrderMap.get(waveId);
      if (idx === undefined || waveIndex < idx) return undefined;
      return {
        ['--hub-stagger' as string]: `${computeItemStaggerMs(itemIndex, staggerMs)}ms`,
      };
    },
    [isAnimating, waveOrderMap, waveIndex]
  );

  return {
    isAnimating,
    waveIndex,
    currentLabel,
    stepNumber,
    totalSteps,
    progress,
    isRevealed,
    waveClass,
    itemStyle,
    skip,
  };
}

export interface SetupStageToastProps {
  setup: Pick<
    SetupChoreographyResult,
    'isAnimating' | 'currentLabel' | 'stepNumber' | 'totalSteps' | 'progress' | 'skip'
  >;
}

export const SetupStageToast: React.FC<SetupStageToastProps> = ({ setup }) => {
  if (!setup.isAnimating) return null;
  return (
    <div className="hub-setup-toast" role="status" aria-live="polite">
      <span className="hub-setup-toast-dot" aria-hidden="true" />
      <div className="hub-setup-toast-body">
        <div className="hub-setup-toast-label">
          <span className="hub-setup-toast-step">
            Setup {setup.stepNumber}/{setup.totalSteps}
          </span>
          <span>{setup.currentLabel}</span>
        </div>
        <div className="hub-setup-toast-bar" aria-hidden="true">
          <div
            className="hub-setup-toast-fill"
            style={{ width: `${Math.round(setup.progress * 100)}%` }}
          />
        </div>
      </div>
      <button
        type="button"
        className="hub-setup-skip-btn"
        onClick={setup.skip}
        title="Skip setup animation (Space or Esc)"
      >
        <FastForward size={12} /> Skip
      </button>
    </div>
  );
};
