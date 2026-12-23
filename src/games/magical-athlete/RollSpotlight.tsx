import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { RollingDie, type DieValue } from '../../hub/RollingDie';
import { getPlayer, getRacerDisplayName } from './engine';
import { RacerArt } from './RacerArt';
import { ROLL_TIMING, type RollSpeed, type RollTiming } from './racerHops';
import type { LastDieInfo, MagicalAthleteState, RacerId } from './types';

/** What the big roll pop-up shows for one roll. */
export interface SpotlightRoll {
  /** Changes on every roll (seed + the engine's roll counter). */
  key: string;
  value: number;
  values?: number[];
  rollerName: string;
  label: string;
  tone: LastDieInfo['tone'];
  racerId: RacerId | null;
  isWeremouth: boolean;
  ownerName: string | null;
  ownerColor: string | null;
}

/** Describes the latest roll in `state.lastDie`, with the racer and owner who rolled it. */
export function describeLatestRoll(state: MagicalAthleteState): SpotlightRoll | null {
  const die = state.lastDie;
  if (!die) return null;
  // Racer names are unique on the track, and the engine records the roller by that name.
  const racer = state.activeRacers.find((r) => getRacerDisplayName(state, r) === die.rollerName) ?? null;
  const owner = racer ? getPlayer(state, racer.ownerId) : undefined;
  return {
    key: `${state.seed}:${die.seq}`,
    value: die.value,
    values: die.values,
    rollerName: die.rollerName,
    label: die.label,
    tone: die.tone,
    racerId: racer?.racerId ?? null,
    isWeremouth: racer?.isWeremouth ?? false,
    ownerName: owner?.name ?? null,
    ownerColor: owner?.color ?? null,
  };
}

/** The pop-up stays this long after the game moves on. */
const LINGER_MS = 250;
const LEAVE_MS = 240;

/**
 * Pops up every new roll. Returns the roll on show (null when none), whether it is on its way out,
 * `holding` — true for the first `timing.holdMs` (tumble + pause), which the game waits on — and
 * `tumbling`, true until the die lands, so nothing else on screen gives the result away.
 * `keepOpen` leaves the pop-up on show past its normal time (the phone keeps it until the hops end).
 * The roll that is already there when a game is opened or joined is not replayed.
 */
export function useRollSpotlight(
  state: MagicalAthleteState | null,
  enabled: boolean,
  timing: RollTiming,
  keepOpen = false
): { roll: SpotlightRoll | null; leaving: boolean; holding: boolean; tumbling: boolean } {
  const [roll, setRoll] = useState<SpotlightRoll | null>(null);
  const [expired, setExpired] = useState(false);
  const [holding, setHolding] = useState(false);
  const [tumbling, setTumbling] = useState(false);
  const seenRef = useRef<string | null | undefined>(undefined);
  const timersRef = useRef<number[]>([]);
  const stateRef = useRef(state);
  stateRef.current = state;
  const key = state?.lastDie ? `${state.seed}:${state.lastDie.seq}` : null;
  const hasGame = Boolean(state);

  // Layout effect: `holding` must be on before the new state is painted.
  useLayoutEffect(() => {
    const hide = () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
      setRoll(null);
      setExpired(false);
      setHolding(false);
      setTumbling(false);
    };
    if (!hasGame) {
      seenRef.current = undefined;
      hide();
      return;
    }
    if (seenRef.current === undefined) {
      // The roll already on the table when a game is opened or joined: don't replay it.
      seenRef.current = key;
      return;
    }
    if (!enabled) {
      seenRef.current = key;
      hide();
      return;
    }
    if (key === seenRef.current) return;
    seenRef.current = key;
    const current = stateRef.current;
    hide();
    if (!key || !current) return;
    setRoll(describeLatestRoll(current));
    setHolding(true);
    setTumbling(true);
    timersRef.current.push(
      window.setTimeout(() => setTumbling(false), timing.tumbleMs),
      window.setTimeout(() => setHolding(false), timing.holdMs),
      window.setTimeout(() => setExpired(true), timing.holdMs + LINGER_MS)
    );
  }, [key, enabled, timing, hasGame]);

  const leaving = expired && !keepOpen;
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => {
      setRoll(null);
      setExpired(false);
    }, LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  useEffect(
    () => () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    },
    []
  );

  return { roll, leaving, holding, tumbling };
}

const ROLL_SPEED_STORAGE_KEY = 'bgh.rollfx.magical-athlete';
const NEXT_SPEED: Record<RollSpeed, RollSpeed> = { fast: 'full', full: 'off', off: 'fast' };

const speedListeners = new Set<() => void>();
let speed: RollSpeed | null = null;

function readSpeed(): RollSpeed {
  if (speed) return speed;
  try {
    // Earlier versions saved only '1' (on) and '0' (off). Suspense is the default.
    const saved = window.localStorage.getItem(ROLL_SPEED_STORAGE_KEY);
    speed = saved === '0' || saved === 'off' ? 'off' : saved === 'fast' ? 'fast' : 'full';
  } catch {
    speed = 'full';
  }
  return speed;
}

function cycleRollSpeed() {
  speed = NEXT_SPEED[readSpeed()];
  try {
    window.localStorage.setItem(ROLL_SPEED_STORAGE_KEY, speed);
  } catch {
    // Private mode: the setting just lasts for this visit.
  }
  speedListeners.forEach((notify) => notify());
}

function subscribeSpeed(onChange: () => void): () => void {
  speedListeners.add(onChange);
  return () => speedListeners.delete(onChange);
}

/** "Rolls & Hops" setting, remembered per device: fast, full (suspenseful) or off. */
export function useRollSpeed(): { speed: RollSpeed; timing: RollTiming; cycleRollSpeed: () => void } {
  const current = useSyncExternalStore(subscribeSpeed, readSpeed, () => 'fast' as RollSpeed);
  return { speed: current, timing: ROLL_TIMING[current === 'full' ? 'full' : 'fast'], cycleRollSpeed };
}

interface RollSpotlightProps {
  roll: SpotlightRoll;
  leaving: boolean;
  /** The die is still in the air: the result stays hidden. */
  tumbling: boolean;
  /** 'phone' → compact, 'tv' → largest (shared iPad / TV screen), otherwise desktop. */
  size: 'phone' | 'desk' | 'tv';
  /** Drops the pop-up's own zoom. The die still tumbles: "Rolls & Hops" turns that off. */
  reducedMotion: boolean;
  /** Element holding the stadium board: the pop-up sits in the board's infield when it fits. */
  boardRef?: React.RefObject<HTMLElement | null>;
  /** Shown under the card (the phone's close-up of the move). */
  children?: React.ReactNode;
}

/** Infield of the U-track: between the top and bottom straights, right of the podium arch. */
const INFIELD = { x: 0.52, y: 0.5, height: 0.42, width: 0.74 };

/** Centre of the board's infield and the scale that fits the card inside it, if the board is in view. */
function infieldPlacement(boardEl: Element | null | undefined, card: HTMLElement): { x: number; y: number; scale: number } | null {
  const board = boardEl?.querySelector('.ma-board-aspect') ?? null;
  if (!board) return null;
  const r = board.getBoundingClientRect();
  const top = r.top + r.height * (INFIELD.y - INFIELD.height / 2);
  const bottom = r.top + r.height * (INFIELD.y + INFIELD.height / 2);
  if (r.width < 600 || top < 0 || bottom > window.innerHeight) return null;
  const scale = Math.min(1, (r.height * INFIELD.height) / card.offsetHeight, (r.width * INFIELD.width) / card.offsetWidth);
  if (scale < 0.6) return null;
  return { x: r.left + r.width * INFIELD.x, y: r.top + r.height * INFIELD.y, scale };
}

const SIZES = {
  phone: { die: 68, art: 58, mini: 22 },
  desk: { die: 112, art: 96, mini: 30 },
  tv: { die: 148, art: 128, mini: 38 },
} as const;

/** Big, non-blocking roll pop-up (clicks pass through it). */
export const RollSpotlight: React.FC<RollSpotlightProps> = ({ roll, leaving, tumbling, size, reducedMotion, boardRef, children }) => {
  const px = SIZES[size];
  const { tumbleMs } = useRollSpeed().timing;
  const isFace = roll.value >= 1 && roll.value <= 6;
  const cardRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ x: number; y: number; scale: number } | null>(null);

  // Measure once per roll, before paint: in the infield when the board is on screen, else centred.
  useLayoutEffect(() => {
    const card = cardRef.current;
    setPlace(card && size !== 'phone' ? infieldPlacement(boardRef?.current, card) : null);
  }, [roll.key, size, boardRef]);

  const style = place
    ? ({ left: place.x, top: place.y, ['--spot-scale' as string]: place.scale } as React.CSSProperties)
    : undefined;
  return (
    <div
      className={`ma-roll-spot is-${roll.tone} is-${size}${leaving ? ' is-leaving' : ''}${reducedMotion ? ' is-still' : ''}${tumbling ? ' is-tumbling' : ''}`}
      style={style}
      role="status"
      aria-live="polite"
      aria-label={tumbling ? `${roll.rollerName} is rolling` : `${roll.rollerName}: ${roll.label}`}
    >
      <div className="ma-roll-spot-card" ref={cardRef}>
        {roll.racerId && (
          <div className="ma-roll-spot-art" style={{ ['--owner-color' as string]: roll.ownerColor ?? '#facc15' }}>
            <RacerArt racerId={roll.racerId} isWeremouth={roll.isWeremouth} size={px.art} />
          </div>
        )}
        <div className="ma-roll-spot-main">
          <div className="ma-roll-spot-dice">
            {isFace && (
              <RollingDie
                key={roll.key}
                value={roll.value as DieValue}
                rollKey={roll.key}
                durationMs={tumbleMs}
                size={px.die}
              />
            )}
            <span className="ma-roll-spot-num" aria-hidden="true">
              {roll.value}
            </span>
          </div>
          {roll.values && roll.values.length > 1 && (
            <div className="ma-roll-spot-row" aria-hidden="true">
              {roll.values.map((v, i) =>
                v >= 1 && v <= 6 ? (
                  <RollingDie key={`${roll.key}-${i}`} value={v as DieValue} size={px.mini} selected={v === roll.value} used={v !== roll.value} />
                ) : null
              )}
            </div>
          )}
        </div>
        <div className="ma-roll-spot-text">
          {roll.ownerName && (
            <span className="ma-roll-spot-owner">
              <span className="ma-roll-spot-dot" style={{ background: roll.ownerColor ?? '#facc15' }} />
              {roll.ownerName}
            </span>
          )}
          <strong className="ma-roll-spot-name">{roll.rollerName}</strong>
          <span className="ma-roll-spot-result">
            <span className="ma-roll-spot-label">{roll.label}</span>
            <span className="ma-roll-spot-wait" aria-hidden="true">Rolling…</span>
          </span>
        </div>
      </div>
      {children}
    </div>
  );
};
