import React, { useEffect, useRef, useState } from 'react';
import './rollingDie.css';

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

function nextDifferentFace(prev: DieValue): DieValue {
  const candidates: DieValue[] = [1, 2, 3, 4, 5, 6].filter((v) => v !== prev) as DieValue[];
  return candidates[Math.floor(Math.random() * candidates.length)];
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
  const [phase, setPhase] = useState<'idle' | 'rolling' | 'landed'>('idle');
  const [displayValue, setDisplayValue] = useState<DieValue>(value);
  const lastRollKeyRef = useRef<string | number | null | undefined>(undefined);
  const onRollEndRef = useRef(onRollEnd);
  onRollEndRef.current = onRollEnd;

  // Keep synced when not rolling
  useEffect(() => {
    if (phase !== 'rolling' && !forceRolling) {
      setDisplayValue(value);
    }
  }, [value, phase, forceRolling]);

  // Trigger roll whenever rollKey changes (including initial mount if rollKey is provided!)
  useEffect(() => {
    if (rollKey === undefined || rollKey === null) return;
    if (lastRollKeyRef.current === rollKey) return;
    lastRollKeyRef.current = rollKey;

    let cancelled = false;
    let faceTimer: ReturnType<typeof setTimeout> | null = null;
    let endTimer: ReturnType<typeof setTimeout> | null = null;
    let landTimer: ReturnType<typeof setTimeout> | null = null;

    const startRoll = () => {
      if (cancelled) return;
      setPhase('rolling');
      const startTime = Date.now();

      const stepFace = () => {
        if (cancelled) return;
        const elapsed = Date.now() - startTime;
        if (elapsed >= durationMs - 90) {
          setDisplayValue(value);
          return;
        }
        setDisplayValue((prev) => nextDifferentFace(prev));
        // Decelerate face flips as the die slows down
        const progress = elapsed / durationMs;
        const interval = Math.round(58 + progress * 85);
        faceTimer = setTimeout(stepFace, interval);
      };

      stepFace();

      endTimer = setTimeout(() => {
        if (cancelled) return;
        setDisplayValue(value);
        setPhase('landed');
        onRollEndRef.current?.();
        landTimer = setTimeout(() => {
          if (!cancelled) setPhase('idle');
        }, 440);
      }, durationMs);
    };

    const delayTimer = delayMs > 0 ? setTimeout(startRoll, delayMs) : null;
    if (delayMs <= 0) startRoll();

    return () => {
      cancelled = true;
      if (delayTimer) clearTimeout(delayTimer);
      if (faceTimer) clearTimeout(faceTimer);
      if (endTimer) clearTimeout(endTimer);
      if (landTimer) clearTimeout(landTimer);
    };
  }, [rollKey, value, durationMs, delayMs]);

  // Manual forceRolling loop
  useEffect(() => {
    if (!forceRolling) return;
    const t = setInterval(() => {
      setDisplayValue((prev) => nextDifferentFace(prev));
    }, 75);
    return () => clearInterval(t);
  }, [forceRolling]);

  const resolvedPipColor = pipColor ?? (isLightDieColor(color) ? '#1c1209' : '#ffffff');
  const isRollingNow = forceRolling || phase === 'rolling';
  const isLandedNow = !forceRolling && phase === 'landed';

  return (
    <span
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
        style={{
          display: 'block',
          opacity: used && !isRollingNow ? 0.32 : 1,
          filter: selected
            ? 'drop-shadow(0 0 7px rgba(250, 204, 21, 1))'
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
          stroke={selected || isRollingNow ? '#fde047' : '#2b180a'}
          strokeWidth={selected ? 4 : isRollingNow ? 3.2 : 2.5}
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
