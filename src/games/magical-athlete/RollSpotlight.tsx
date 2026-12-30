import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { RollingDie, type DieValue } from '../../hub/RollingDie';
import { fit } from '../../hub/words';
import { getBorrowedPower, getPlayer, getRacer, getRacerDisplayName } from './engine';
import { RacerArt } from './RacerArt';
import { ROLL_TIMING, type RollSpeed, type RollTiming } from './racerHops';
import type { ActiveRacer, LastDieInfo, MagicalAthleteState, RacerId } from './types';

/** What the big roll pop-up shows for one roll. */
export interface SpotlightRoll {
  /** Changes on every roll (seed + the engine's roll counter). */
  key: string;
  value: number;
  values?: number[];
  rollerName: string;
  label: string;
  /** What powers made of the number: "5 + 3 (Blimp) = 8 spaces". */
  sum: string | null;
  tone: LastDieInfo['tone'];
  racerId: RacerId | null;
  borrowed?: RacerId | null;
  isWeremouth: boolean;
  ownerId: string | null;
  ownerName: string | null;
  ownerColor: string | null;
}

/**
 * Describes the latest roll in `state.lastDie`, with the racer and owner who rolled it.
 * `decided`: its player has chosen what to do with it, so it says how far the racer walks in any case.
 */
export function describeLatestRoll(state: MagicalAthleteState, decided = false): SpotlightRoll | null {
  const { lastDie: die, lastWalk: walk } = state;
  if (!die) return null;
  // Racer names are unique on the track, and the engine records the roller by that name.
  const racer = state.activeRacers.find((r) => getRacerDisplayName(state, r) === die.rollerName);
  return {
    key: `${state.seed}:${die.seq}`,
    value: die.value,
    values: die.values,
    rollerName: die.rollerName,
    label: die.label,
    sum: walk && walk.dieSeq === die.seq && (walk.changed || decided) ? walk.text : null,
    tone: die.tone,
    ...describeRacer(state, racer),
  };
}

function describeRacer(state: MagicalAthleteState, racer: ActiveRacer | undefined) {
  const owner = racer && getPlayer(state, racer.ownerId);
  return {
    racerId: racer?.racerId ?? null,
    borrowed: racer ? getBorrowedPower(state, racer) : null,
    isWeremouth: racer?.isWeremouth ?? false,
    ownerId: owner?.id ?? null,
    ownerName: owner?.name ?? null,
    ownerColor: owner?.color ?? null,
  };
}

/** A walk without a roll (Legs, Mole): the same pop-up, but no die. */
function describeWalk(state: MagicalAthleteState): SpotlightRoll | null {
  const walk = state.lastWalk;
  const racer = getRacer(state, walk?.instanceId);
  if (!walk || !racer) return null;
  return {
    key: `${state.seed}:walk${walk.id}`,
    value: 0,
    rollerName: getRacerDisplayName(state, racer),
    label: 'Walks without a roll',
    sum: walk.text,
    tone: 'normal',
    ...describeRacer(state, racer),
  };
}

/** The pop-up stays this long after the game moves on. */
const LINGER_MS = 250;
/** A slow device starts its die late. Nobody waits longer than this for the die to say that it has landed. */
const LATE_MS = 400;
const LEAVE_MS = 240;

/**
 * Pops up every new roll. Returns the roll on show (null when none), whether it is on its way out,
 * `holding` — true for the first `timing.holdMs` (tumble + pause), which the game waits on — and
 * `tumbling`, true until the die lands (`land`), so nothing else on screen gives the result away.
 * `keepOpen` leaves the pop-up on show past its normal time (until the hops end).
 * When a player has first decided what to do with the roll, it comes back for the walk, without tumbling.
 * The roll that is already there when a game is opened or joined is not replayed.
 */
export function useRollSpotlight(
  state: MagicalAthleteState | null,
  enabled: boolean,
  timing: RollTiming,
  keepOpen = false
): { roll: SpotlightRoll | null; leaving: boolean; holding: boolean; tumbling: boolean; land: () => void } {
  const [roll, setRoll] = useState<SpotlightRoll | null>(null);
  const [expired, setExpired] = useState(false);
  const [holding, setHolding] = useState(false);
  const [tumbling, setTumbling] = useState(false);
  const seenRef = useRef<{ die: string | null; walk: string | null } | undefined>(undefined);
  const timersRef = useRef<number[]>([]);
  const stateRef = useRef(state);
  stateRef.current = state;
  const dieKey = state?.lastDie ? `${state.seed}:${state.lastDie.seq}` : null;
  const walkKey = state?.lastWalk ? `${state.seed}:${state.lastWalk.id}` : null;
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
    const seen = seenRef.current;
    seenRef.current = { die: dieKey, walk: walkKey };
    // The roll already on the table when a game is opened or joined: don't replay it.
    if (!seen) return;
    if (!enabled) {
      hide();
      return;
    }
    const rolled = dieKey !== seen.die;
    if (!rolled && walkKey === seen.walk) return;
    const current = stateRef.current;
    hide();
    if (!current) return;
    const next = !rolled && current.lastWalk?.dieSeq === null ? describeWalk(current) : describeLatestRoll(current, !rolled);
    if (!next) return;
    const holdMs = rolled ? timing.holdMs : timing.holdMs - timing.tumbleMs;
    setRoll(next);
    setHolding(true);
    setTumbling(rolled);
    timersRef.current.push(
      window.setTimeout(() => setTumbling(false), timing.tumbleMs + LATE_MS),
      window.setTimeout(() => setHolding(false), holdMs),
      window.setTimeout(() => setExpired(true), holdMs + LINGER_MS)
    );
  }, [dieKey, walkKey, enabled, timing, hasGame]);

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

  return { roll, leaving, holding, tumbling, land: () => setTumbling(false) };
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
  onLand: () => void;
  /** 'phone' → compact, 'tv' → largest (shared iPad / TV screen), otherwise desktop. */
  size: 'phone' | 'desk' | 'tv';
  /** Drops the pop-up's own zoom. The die still tumbles: "Rolls & Hops" turns that off. */
  reducedMotion: boolean;
  /** The racer is on its way: on a big screen the pop-up only stays if it does not hide the track. */
  walking: boolean;
  /** Whose device this is: their roll says "You". */
  meId: string | null;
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
  phone: { die: 68, art: 58, mini: 32 },
  desk: { die: 112, art: 96, mini: 50 },
  tv: { die: 148, art: 128, mini: 66 },
} as const;

/** Big, non-blocking roll pop-up (clicks pass through it). */
export const RollSpotlight: React.FC<RollSpotlightProps> = ({ roll, leaving, tumbling, onLand, size, reducedMotion, walking, meId, boardRef, children }) => {
  const px = SIZES[size];
  const { tumbleMs } = useRollSpeed().timing;
  const isFace = roll.value >= 1 && roll.value <= 6;
  const cardRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ x: number; y: number; scale: number } | null>(null);

  // Measure before paint, and again when the die has landed and the sum makes the card bigger:
  // in the infield when the board is on screen, else centred.
  useLayoutEffect(() => {
    const card = cardRef.current;
    setPlace(card && size !== 'phone' ? infieldPlacement(boardRef?.current, card) : null);
  }, [roll.key, size, boardRef, tumbling]);
  // The die tumbles only once, also when the pop-up comes back for the walk.
  const tumbledRef = useRef('');
  if (tumbling) tumbledRef.current = roll.key;
  const rollKey = tumbledRef.current === roll.key ? roll.key : undefined;
  const twice = (v: number) => (roll.values ?? []).filter((x) => x === v).length > 1;
  const inTheWay = walking && !place && size !== 'phone';

  const style = place
    ? ({ left: place.x, top: place.y, ['--spot-scale' as string]: place.scale } as React.CSSProperties)
    : undefined;
  return (
    <div
      className={`ma-roll-spot is-${roll.tone} is-${size}${leaving || inTheWay ? ' is-leaving' : ''}${reducedMotion ? ' is-still' : ''}${tumbling ? ' is-tumbling' : ''}`}
      style={style}
      role="status"
      aria-live="polite"
      aria-label={tumbling ? `${roll.rollerName} is rolling` : `${roll.rollerName}: ${roll.label}. ${roll.sum ?? ''}`}
    >
      <div className="ma-roll-spot-card" ref={cardRef}>
        {roll.racerId && (
          <div className="ma-roll-spot-art" style={{ ['--owner-color' as string]: roll.ownerColor ?? '#facc15' }}>
            <RacerArt racerId={roll.racerId} isWeremouth={roll.isWeremouth} borrowed={roll.borrowed} size={px.art} />
          </div>
        )}
        <div className="ma-roll-spot-main">
          {roll.values && roll.values.length > 1 ? (
            <div className="ma-roll-spot-row" aria-hidden="true">
              {roll.values.map((v, i) => (
                <RollingDie
                  key={`${roll.key}-${i}`}
                  value={v as DieValue}
                  rollKey={rollKey}
                  durationMs={tumbleMs}
                  size={px.mini}
                  onRollEnd={onLand}
                  selected={!tumbling && twice(v)}
                  used={!tumbling && !twice(v)}
                />
              ))}
            </div>
          ) : (
            isFace && (
              <div className="ma-roll-spot-dice">
                <RollingDie key={roll.key} value={roll.value as DieValue} rollKey={rollKey} durationMs={tumbleMs} size={px.die} onRollEnd={onLand} />
                <span className="ma-roll-spot-num" aria-hidden="true">
                  {roll.value}
                </span>
              </div>
            )
          )}
        </div>
        <div className="ma-roll-spot-text">
          {roll.ownerName && (
            <span className="ma-roll-spot-owner">
              <span className="ma-roll-spot-dot" style={{ background: roll.ownerColor ?? '#facc15' }} />
              {roll.ownerId === meId ? 'You' : roll.ownerName}
            </span>
          )}
          <strong className="ma-roll-spot-name" style={fit(roll.rollerName)}>{roll.rollerName}</strong>
          <span className="ma-roll-spot-result">
            <span className="ma-roll-spot-label">{roll.label}</span>
            <span className="ma-roll-spot-wait" aria-hidden="true">Rolling…</span>
          </span>
          {/* Only now: a card that is bigger from the start tells that something will happen. */}
          {size !== 'phone' && roll.sum && !tumbling && <span className="ma-roll-spot-sum">{roll.sum}</span>}
        </div>
        {size === 'phone' && roll.sum && !tumbling && <span className="ma-roll-spot-sum">{roll.sum}</span>}
      </div>
      {children}
    </div>
  );
};
