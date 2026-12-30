import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import './rollingDie.css';

interface DiceWatch { rolling: boolean; watch: () => () => void }

/** Put this around a scene with dice, so that they can say when the last of them lies still. */
export const DiceWatchContext = createContext<DiceWatch | null>(null);

export function useDiceWatch(): DiceWatch {
  const [inAir, setInAir] = useState(0);
  const watch = useCallback(() => {
    setInAir((n) => n + 1);
    return () => setInAir((n) => n - 1);
  }, []);
  const rolling = inAir > 0;
  return useMemo(() => ({ rolling, watch }), [rolling, watch]);
}

/** Inside such a scene: true while dice are in the air, so nothing may tell the result yet. */
export const useDiceRolling = (): boolean => useContext(DiceWatchContext)?.rolling ?? false;

export type DieValue = 1 | 2 | 3 | 4 | 5 | 6;

export interface RollingDieProps {
  /** Final settled face value (1..6) */
  value: DieValue;
  /** Change this key whenever a new roll happens to trigger the tumble animation */
  rollKey?: string | number | null;
  /** Optional explicit override to keep the die tumbling */
  forceRolling?: boolean;
  /** Roll duration in milliseconds (default 780ms) */
  durationMs?: number;
  /** Optional stagger delay before rolling starts (ms) */
  delayMs?: number;
  /** Body color of the die */
  color?: string;
  /** Override pip color (auto-contrasted if omitted) */
  pipColor?: string;
  /** Pixel width & height of the square SVG die */
  size?: number;
  /** Dimmed state for already-spent dice */
  used?: boolean;
  /** Highlighted active/selected state */
  selected?: boolean;
  /** Callback fired once the die settles on its final value */
  onRollEnd?: () => void;
}

const DIE_PIPS: Record<DieValue, [number, number][]> = {
  1: [[25, 25]],
  2: [
    [14, 14],
    [36, 36],
  ],
  3: [
    [14, 14],
    [25, 25],
    [36, 36],
  ],
  4: [
    [14, 14],
    [36, 14],
    [14, 36],
    [36, 36],
  ],
  5: [
    [14, 14],
    [36, 14],
    [25, 25],
    [14, 36],
    [36, 36],
  ],
  6: [
    [14, 13],
    [36, 13],
    [14, 25],
    [36, 25],
    [14, 37],
    [36, 37],
  ],
};

function isLightDieColor(hex: string): boolean {
  const norm = hex.trim().toLowerCase();
  return (
    norm === '#f8fafc' ||
    norm === '#facc15' ||
    norm === '#ffffff' ||
    norm === '#fbf3dc' ||
    norm === '#fef3c7' ||
    norm === '#fde68a'
  );
}

function pickDifferentFace<F>(prev: F, faces: readonly F[]): F {
  const others = faces.filter((f) => f !== prev);
  const pool = others.length > 0 ? others : faces;
  return pool[Math.floor(Math.random() * pool.length)];
}

const PIP_FACES: readonly DieValue[] = [1, 2, 3, 4, 5, 6];

interface UseRollingFaceOptions<F> {
  value: F;
  allFaces: readonly F[];
  rollKey?: string | number | null;
  forceRolling?: boolean;
  durationMs: number;
  delayMs: number;
  endLeadMs: number;
  baseIntervalMs: number;
  intervalSpreadMs: number;
  landHoldMs: number;
  onRollEnd?: () => void;
}

/**
 * Shared tumble/face-cycle/landing timer choreography for both `RollingDie`
 * and `RollingCustomDie`. Safely handles React StrictMode remounts.
 */
function useRollingFace<F>({
  value,
  allFaces,
  rollKey,
  forceRolling = false,
  durationMs,
  delayMs,
  endLeadMs,
  baseIntervalMs,
  intervalSpreadMs,
  landHoldMs,
  onRollEnd,
}: UseRollingFaceOptions<F>): {
  phase: 'idle' | 'waiting' | 'rolling' | 'landed';
  displayFace: F;
  rollAnimId: number;
} {
  // A die that is about to roll shows some other face: its result would give the roll away.
  const [phase, setPhase] = useState<'idle' | 'waiting' | 'rolling' | 'landed'>(() => (rollKey === undefined || rollKey === null ? 'idle' : 'waiting'));
  const [displayFace, setDisplayFace] = useState<F>(() => (phase === 'waiting' ? pickDifferentFace(value, allFaces) : value));
  const [rollAnimId, setRollAnimId] = useState(0);
  const lastRollKeyRef = useRef<string | number | null | undefined>(undefined);
  const valueRef = useRef(value);
  valueRef.current = value;
  const allFacesRef = useRef(allFaces);
  allFacesRef.current = allFaces;
  const durationMsRef = useRef(durationMs);
  durationMsRef.current = durationMs;
  const delayMsRef = useRef(delayMs);
  delayMsRef.current = delayMs;
  const onRollEndRef = useRef(onRollEnd);
  onRollEndRef.current = onRollEnd;

  useEffect(() => {
    if (phase !== 'waiting' && phase !== 'rolling' && !forceRolling) {
      setDisplayFace(value);
    }
  }, [value, phase, forceRolling]);

  useEffect(() => {
    if (rollKey === undefined || rollKey === null) return;
    if (lastRollKeyRef.current === rollKey) return;
    lastRollKeyRef.current = rollKey;

    let cancelled = false;
    let finished = false;
    let faceTimer: ReturnType<typeof setTimeout> | null = null;
    let endTimer: ReturnType<typeof setTimeout> | null = null;
    let landTimer: ReturnType<typeof setTimeout> | null = null;

    const dur = durationMsRef.current;
    const delay = delayMsRef.current;

    const startRoll = () => {
      if (cancelled) return;
      setRollAnimId((n) => n + 1);
      setPhase('rolling');
      const startTime = Date.now();

      const stepFace = () => {
        if (cancelled) return;
        const elapsed = Date.now() - startTime;
        if (elapsed >= dur - endLeadMs) {
          setDisplayFace(valueRef.current);
          return;
        }
        setDisplayFace((prev) => pickDifferentFace(prev, allFacesRef.current));
        const progress = elapsed / dur;
        faceTimer = setTimeout(stepFace, Math.round(baseIntervalMs + progress * intervalSpreadMs));
      };

      stepFace();

      endTimer = setTimeout(() => {
        if (cancelled) return;
        finished = true;
        setDisplayFace(valueRef.current);
        setPhase('landed');
        onRollEndRef.current?.();
        landTimer = setTimeout(() => {
          if (!cancelled) setPhase('idle');
        }, landHoldMs);
      }, dur);
    };

    const delayTimer = delay > 0 ? setTimeout(startRoll, delay) : null;
    if (delay > 0) {
      setPhase('waiting');
      setDisplayFace(pickDifferentFace(valueRef.current, allFacesRef.current));
    } else {
      startRoll();
    }

    return () => {
      cancelled = true;
      if (!finished) {
        lastRollKeyRef.current = undefined;
        setPhase('idle');
      }
      if (delayTimer) clearTimeout(delayTimer);
      if (faceTimer) clearTimeout(faceTimer);
      if (endTimer) clearTimeout(endTimer);
      if (landTimer) clearTimeout(landTimer);
    };
  }, [rollKey, endLeadMs, baseIntervalMs, intervalSpreadMs, landHoldMs]);

  useEffect(() => {
    if (!forceRolling) return;
    const t = setInterval(() => {
      setDisplayFace((prev) => pickDifferentFace(prev, allFacesRef.current));
    }, 75);
    return () => clearInterval(t);
  }, [forceRolling]);

  const inAir = forceRolling || phase === 'waiting' || phase === 'rolling';
  const watch = useContext(DiceWatchContext)?.watch;
  useLayoutEffect(() => (inAir ? watch?.() : undefined), [inAir, watch]);

  return { phase, displayFace, rollAnimId };
}

/**
 * Reusable animated 6-sided pipped die for any game in Board Game Hub.
 * Pass a changing `rollKey` (e.g. `${phase}-${round}`) to trigger a smooth
 * tumbling roll with cycling faces and a tactile golden landing bounce.
 */
export const RollingDie: React.FC<RollingDieProps> = ({
  value,
  rollKey,
  forceRolling = false,
  durationMs = 780,
  delayMs = 0,
  color = '#fbf3dc',
  pipColor,
  size = 38,
  used = false,
  selected = false,
  onRollEnd,
}) => {
  const { phase, displayFace: displayValue, rollAnimId } = useRollingFace<DieValue>({
    value,
    allFaces: PIP_FACES,
    rollKey,
    forceRolling,
    durationMs,
    delayMs,
    endLeadMs: 90,
    baseIntervalMs: 58,
    intervalSpreadMs: 85,
    landHoldMs: 440,
    onRollEnd,
  });

  const resolvedPipColor = pipColor ?? (isLightDieColor(color) ? '#1c1209' : '#ffffff');
  const isRollingNow = forceRolling || phase === 'rolling';
  const isLandedNow = !forceRolling && phase === 'landed';
  const isSelectedActive = selected && !used;

  return (
    <span
      key={rollAnimId}
      className={`hub-rolling-die${isRollingNow ? ' is-rolling' : isLandedNow ? ' is-landed' : ''}`}
      style={
        {
          width: size,
          height: size,
          '--hub-die-duration': `${durationMs}ms`,
        } as React.CSSProperties
      }
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 50 50"
        role="img"
        aria-label={`Die showing ${displayValue}${used ? ' (used)' : ''}${isSelectedActive ? ' (selected)' : ''}`}
        style={{
          display: 'block',
          opacity: used && !isRollingNow ? 0.32 : 1,
          transform: isSelectedActive && !isRollingNow ? 'scale(1.06)' : 'scale(1)',
          transition: 'transform 140ms ease, filter 140ms ease, opacity 140ms ease',
          filter: isSelectedActive
            ? 'drop-shadow(0 0 8px rgba(250, 204, 21, 1))'
            : isRollingNow
            ? 'drop-shadow(0 6px 8px rgba(24, 12, 4, 0.55))'
            : 'drop-shadow(0 2px 3px rgba(24, 12, 4, 0.45))',
        }}
      >
        <rect
          x="3"
          y="3"
          width="44"
          height="44"
          rx="9"
          fill={color}
          stroke={isSelectedActive ? '#fde047' : isRollingNow ? '#f5d57a' : '#2b180a'}
          strokeWidth={isSelectedActive ? 4.2 : isRollingNow ? 2.8 : 2.5}
        />
        <rect
          x="6"
          y="6"
          width="38"
          height="38"
          rx="6"
          fill="none"
          stroke="rgba(255,255,255,0.38)"
          strokeWidth="1.3"
        />
        {DIE_PIPS[displayValue].map(([cx, cy], idx) => (
          <circle key={idx} cx={cx} cy={cy} r="4.3" fill={resolvedPipColor} />
        ))}
      </svg>
    </span>
  );
};

export type CustomDieOutcome = 'pending' | 'hit' | 'retreat' | 'miss' | 'neutral';

export interface RollingCustomDieProps<F extends string = string> {
  /** Settled custom face key */
  value: F;
  /** All possible face keys to cycle through while rolling */
  allFaces: readonly F[];
  /** Image URL for each face key */
  faceImages: Record<F, string>;
  /** Change this key whenever a new roll occurs */
  rollKey?: string | number | null;
  /** Roll duration in milliseconds (default 680ms) */
  durationMs?: number;
  /** Optional stagger delay before rolling starts (ms) */
  delayMs?: number;
  /** Square pixel size of the die (default 46px) */
  size?: number;
  /** Outcome highlight state shown once evaluated */
  outcome?: CustomDieOutcome;
  /** Short badge label under the die (e.g. "HIT!", "RETREAT", "MISS") */
  outcomeLabel?: string | null;
  /** Emphasizes this die while stepping through individual die effects */
  spotlight?: boolean;
  /** Softly dims un-evaluated or missed dice */
  dimmed?: boolean;
  /** Tooltip text */
  title?: string;
  /** Callback fired once this die finishes landing */
  onRollEnd?: () => void;
}

/**
 * Reusable animated custom-symbol die for any game in Board Game Hub
 * (e.g. Star Wars: Battle of Hoth, custom wargame or fantasy dice).
 */
export function RollingCustomDie<F extends string = string>({
  value,
  allFaces,
  faceImages,
  rollKey,
  durationMs = 680,
  delayMs = 0,
  size = 46,
  outcome = 'pending',
  outcomeLabel,
  spotlight = false,
  dimmed = false,
  title,
  onRollEnd,
}: RollingCustomDieProps<F>): React.ReactElement {
  const { phase, displayFace, rollAnimId } = useRollingFace<F>({
    value,
    allFaces,
    rollKey,
    durationMs,
    delayMs,
    endLeadMs: 85,
    baseIntervalMs: 52,
    intervalSpreadMs: 82,
    landHoldMs: 360,
    onRollEnd,
  });

  const isRollingNow = phase === 'rolling';
  const isLandedNow = phase === 'landed';
  const inAir = isRollingNow || phase === 'waiting';
  const outcomeClass =
    !inAir && (outcome === 'hit' || outcome === 'retreat' || outcome === 'miss')
      ? ` outcome-${outcome}`
      : '';

  const badgeColors =
    outcome === 'hit'
      ? { bg: 'linear-gradient(135deg, #be123c, #e11d48)', color: '#fff', border: '#fda4af' }
      : outcome === 'retreat'
      ? { bg: 'linear-gradient(135deg, #6b21a8, #9333ea)', color: '#faf5ff', border: '#d8b4fe' }
      : outcome === 'miss'
      ? { bg: 'rgba(30, 41, 59, 0.9)', color: '#94a3b8', border: 'rgba(148,163,184,0.35)' }
      : { bg: 'rgba(15, 23, 42, 0.85)', color: '#cbd5e1', border: 'rgba(148,163,184,0.3)' };

  return (
    <div
      className={`hub-custom-die-wrap${spotlight ? ' is-spotlight' : ''}${
        dimmed && !inAir ? ' is-dimmed' : ''
      }`}
      role="img"
      aria-label={inAir ? 'The die is rolling' : outcomeLabel ? `${displayFace} (${outcomeLabel})` : displayFace}
      title={inAir ? undefined : title}
    >
      <span
        key={rollAnimId}
        className={`hub-rolling-die${isRollingNow ? ' is-rolling' : isLandedNow ? ' is-landed' : ''}`}
        style={
          {
            width: size,
            height: size,
            '--hub-die-duration': `${durationMs}ms`,
          } as React.CSSProperties
        }
      >
        <div
          className={`hub-custom-die-face${outcomeClass}`}
          style={{ width: size, height: size }}
        >
          <img
            src={faceImages[displayFace]}
            alt={displayFace}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        </div>
      </span>
      {outcomeLabel && !inAir && (
        <span
          className="hub-custom-die-badge"
          style={{
            background: badgeColors.bg,
            color: badgeColors.color,
            border: `1px solid ${badgeColors.border}`,
          }}
        >
          {outcomeLabel}
        </span>
      )}
    </div>
  );
}
