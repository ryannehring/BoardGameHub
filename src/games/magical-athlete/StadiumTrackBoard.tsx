import React, { useMemo, useRef } from 'react';
import { RollingDie, type DieValue } from '../../hub/RollingDie';
import {
  getGoldTokenAsset,
  getSilverTokenAsset,
  getTwistCardUrl,
  getTwistIcon,
  MA_ASSETS,
} from './assets';
import {
  getGoldPointsForRace,
  getRacerDef,
  getSilverPointsForRace,
  getTrackDef,
  getTwistDef,
} from './data';
import { countHogs, getBorrowedPower, getPlayer, getRacerDisplayName } from './engine';
import { RacerArt } from './RacerArt';
import { hopTravelMs, type HopFrame } from './racerHops';
import { useRollSpeed } from './RollSpotlight';
import { tubePath, useTubeRide } from './whirlTubes';
import type { ActiveRacer, MagicalAthleteState, TrackSpace } from './types';

interface StadiumTrackBoardProps {
  state: MagicalAthleteState;
  compact?: boolean;
  /** Racers part-way through a move, drawn hopping space by space (see useRacerHops). */
  hops?: HopFrame | null;
  onInspectSpace?: (space: TrackSpace, racersHere: ActiveRacer[]) => void;
  onInspectRacer?: (racer: ActiveRacer) => void;
}

/**
 * Exact bullseye percentage centers (0..100 of width & height) measured directly
 * from the official Workshop U-track boards (3180×975, ~3.26:1 aspect ratio).
 * - 0: START pill (top-left)
 * - 1..12: Top straight (left → right)
 * - 13, 14: Right turn
 * - 15..29: Bottom straight (right → left)
 * - 30: 1st/2nd Podium Finish arch (left-middle above space 29)
 */
export const SPACE_COORDS_PCT: ReadonlyArray<{ x: number; y: number }> = (() => {
  const pts: Array<{ x: number; y: number }> = new Array(31);
  pts[0] = { x: 11.8, y: 17.95 };
  for (let i = 1; i <= 12; i++) {
    pts[i] = { x: Number((24.71 + (i - 1) * ((94.39 - 24.71) / 11)).toFixed(2)), y: 17.95 };
  }
  pts[13] = { x: 94.39, y: 39.16 };
  pts[14] = { x: 94.39, y: 60.84 };
  for (let i = 15; i <= 29; i++) {
    pts[i] = { x: Number((94.39 - (i - 15) * ((94.39 - 5.68) / 14)).toFixed(2)), y: 81.82 };
  }
  pts[30] = { x: 5.68, y: 52.0 };
  return pts;
})();

// Convert % coords into SVG viewBox (1000 × 306.6)
const VB_W = 1000;
const VB_H = 306.6;

export const StadiumTrackBoard: React.FC<StadiumTrackBoardProps> = ({
  state,
  compact = false,
  hops = null,
  onInspectSpace,
  onInspectRacer,
}) => {
  const track = getTrackDef(state.trackId);
  const goldPts = getGoldPointsForRace(state.raceNumber);
  const silverPts = getSilverPointsForRace(state.raceNumber);
  const activeRacerId = state.turn?.activeRacerId ?? null;

  const { tumbleMs } = useRollSpeed().timing;
  const hopAt = hops?.at ?? null;
  const racersBySpace = useMemo(() => {
    const map = new Map<number, ActiveRacer[]>();
    for (const r of state.activeRacers) {
      if (r.eliminated) continue;
      // Racers mid-move are drawn by the hop layer below instead.
      if (hopAt && hopAt[r.instanceId] !== undefined) continue;
      const arr = map.get(r.space) ?? [];
      arr.push(r);
      map.set(r.space, arr);
    }
    return map;
  }, [state.activeRacers, hopAt]);

  return (
    <div className={`ma-board-wrap${compact ? ' is-compact' : ''}`}>
      {/* Clean Race Status, Trophies, Rolling Die & Twist bar ABOVE the board so bold center art stays unobstructed! */}
      {!compact && (
        <div className="ma-board-header-bar">
          <div className="ma-track-plaque" style={{ borderColor: track.accentColor }}>
            <div className="ma-track-plaque-kicker">
              RACE {state.raceNumber}/{state.totalRaces} •{' '}
              {track.edition === 'original' ? 'ORIGINAL' : 'SECOND WIND'}
            </div>
            <div className="ma-track-plaque-title">{track.name}</div>
            {state.raceDirection === -1 && (
              <div className="ma-reverse-badge">↺ MIRROR WORLD REVERSED</div>
            )}
            {state.seasonFinale?.stage === 'running' && (
              <div className="ma-finale-badge">🏁 SEASON FINALE • ONE-ON-ONE</div>
            )}
          </div>

          <div className="ma-trophy-stacks">
            <div className="ma-trophy-pill is-gold">
              <img src={getGoldTokenAsset(goldPts)} alt={`${goldPts}pt Gold Trophy`} className="ma-tok-img" />
              <div>
                <span className="ma-trophy-label">1ST</span>
                <strong>{goldPts} pts</strong>
              </div>
            </div>
            <div className="ma-trophy-pill is-silver">
              <img src={getSilverTokenAsset(silverPts)} alt={`${silverPts}pt Silver Rosette`} className="ma-tok-img" />
              <div>
                <span className="ma-trophy-label">2ND</span>
                <strong>{silverPts} pts</strong>
              </div>
            </div>
          </div>

          <div className="ma-board-die-slot">
            {state.lastDie ? (
              <div className={`ma-die-tray is-${state.lastDie.tone}`}>
                {state.lastDie.value >= 1 && state.lastDie.value <= 6 && (
                  <RollingDie
                    value={state.lastDie.value as DieValue}
                    rollKey={state.lastDie.seq}
                    durationMs={tumbleMs}
                    size={42}
                  />
                )}
                <div className="ma-die-meta">
                  <strong>{state.lastDie.rollerName}</strong>
                  <span>{state.lastDie.label}</span>
                </div>
              </div>
            ) : (
              <div className="ma-infield-hint">
                {state.phase === 'draft'
                  ? `Snake Draft • Wave ${state.draftWave}/2`
                  : state.phase === 'race_select'
                  ? `Secretly pick your racer${state.doubleRacerMode ? 's' : ''} for ${track.name}!`
                  : track.subtitle}
              </div>
            )}
          </div>

          {state.activeTwists.length > 0 && (
            <div className="ma-twist-strip">
              {state.activeTwists.map((tid, idx) => {
                const td = getTwistDef(tid);
                return (
                  <span
                    key={`${tid}-${idx}`}
                    className="ma-twist-chip"
                    style={{ borderColor: td.accentColor }}
                    title={td.fullText}
                  >
                    <img
                      src={getTwistCardUrl(tid)}
                      alt={td.name}
                      style={{ width: 32, height: 18, objectFit: 'cover', borderRadius: 3 }}
                    />
                    {getTwistIcon(tid)} {td.name}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Official Printed Workshop Track Board (natural ~3.26:1 aspect ratio) */}
      <div className="ma-board-aspect">
        <img
          src={MA_ASSETS.boards[state.trackId]}
          alt={`${track.name} official board`}
          className="ma-board-bg-img"
          draggable={false}
        />

        {/* Transparent SVG hitboxes aligned directly over each printed space + Piñata chips + W.E.R.E.M.O.U.T.H. */}
        <svg
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          className="ma-board-svg"
          role="region"
          aria-label={`${track.name} official racing track`}
        >
          <defs>
            <filter id="maPieceShadow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="2" stdDeviation="2.2" floodColor="#09070d" floodOpacity="0.65" />
            </filter>
          </defs>

          {track.spaces.map((sp) => {
            const p = SPACE_COORDS_PCT[sp.index];
            if (!p) return null;
            const cx = (p.x / 100) * VB_W;
            const cy = (p.y / 100) * VB_H;
            const isStart = sp.kind === 'start';
            const isFinish = sp.kind === 'finish';
            const hasPinata = state.pinataSpaces.includes(sp.index);
            const racersHere = racersBySpace.get(sp.index) ?? [];
            const isHighlighted =
              state.raceDirection === -1 && (isStart || isFinish);

            return (
              <g
                key={sp.index}
                transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}
                className="ma-space-node"
                onClick={() => onInspectSpace?.(sp, racersHere)}
                role="button"
                tabIndex={-1}
                aria-label={`Space ${sp.index}${sp.label ? ` (${sp.label})` : ''}`}
              >
                {isStart ? (
                  <rect
                    x={-88}
                    y={-28}
                    width={176}
                    height={56}
                    rx={26}
                    fill="transparent"
                    stroke={isHighlighted ? '#22d3ee' : 'transparent'}
                    strokeWidth={3}
                    className="ma-space-hit"
                  />
                ) : isFinish ? (
                  <rect
                    x={-28}
                    y={-34}
                    width={56}
                    height={68}
                    rx={12}
                    fill="transparent"
                    stroke={isHighlighted ? '#facc15' : 'transparent'}
                    strokeWidth={3}
                    className="ma-space-hit"
                  />
                ) : (
                  <rect
                    x={-28}
                    y={-28}
                    width={56}
                    height={56}
                    rx={6}
                    fill="transparent"
                    stroke="transparent"
                    strokeWidth={3}
                    className="ma-space-hit"
                  />
                )}

                {hasPinata && (
                  <image
                    href={MA_ASSETS.tokens.bronze1}
                    x={6}
                    y={-26}
                    width={20}
                    height={20}
                    pointerEvents="none"
                    filter="url(#maPieceShadow)"
                  />
                )}
              </g>
            );
          })}

          {/* Autonomous W.E.R.E.M.O.U.T.H. monster token (Twist #1) */}
          {state.weremouthSpace !== null && SPACE_COORDS_PCT[state.weremouthSpace] && (
            <g
              transform={`translate(${(SPACE_COORDS_PCT[state.weremouthSpace].x / 100) * VB_W}, ${
                (SPACE_COORDS_PCT[state.weremouthSpace].y / 100) * VB_H - 18
              })`}
              pointerEvents="none"
              filter="url(#maPieceShadow)"
            >
              <image
                href={MA_ASSETS.tokens.weremouth}
                x={-18}
                y={-24}
                width={36}
                height={48}
              />
            </g>
          )}
        </svg>

        {/* Official Die-Cut Racer Standees (pointer-events: none clusters so clicks hit printed spaces cleanly!) */}
        <div className="ma-standee-layer" aria-hidden="false">
          {Array.from(racersBySpace.entries()).map(([spIndex, list]) => {
            const p = SPACE_COORDS_PCT[spIndex];
            if (!p) return null;
            return (
              <div
                key={`stack-${spIndex}`}
                className="ma-standee-cluster"
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
              >
                {list.map((r, idx) => {
                  const owner = getPlayer(state, r.ownerId);
                  const isActive = r.instanceId === activeRacerId && state.phase === 'racing';
                  const hasHog = countHogs(state, r) > 0;
                  const def = getRacerDef(r.racerId);
                  const borrowed = getBorrowedPower(state, r);
                  const spread = compact ? 16 : spIndex === 0 ? 28 : 20;
                  const ox = (idx - (list.length - 1) / 2) * spread;
                  const oy = list.length > 3 && spIndex !== 0 ? (idx % 2 === 0 ? -12 : 8) : -4;
                  const standeePx = compact ? 32 : 50;

                  return (
                    <button
                      key={r.instanceId}
                      type="button"
                      className={`ma-standee${isActive ? ' is-active' : ''}${
                        r.tripped ? ' is-tripped' : ''
                      }${r.finishedPlace === 1 ? ' is-first' : ''}${
                        r.finishedPlace === 2 ? ' is-second' : ''
                      }`}
                      style={{
                        transform: `translate(calc(-50% + ${ox}px), calc(-50% + ${oy}px))${
                          r.tripped ? ' rotate(72deg)' : ''
                        }`,
                        ['--owner-color' as string]: owner?.color ?? def.primaryColor,
                      }}
                      title={`${getRacerDisplayName(state, r)} (${owner?.name ?? ''})${
                        borrowed ? ` — has ${getRacerDef(borrowed).name}'s power` : ''
                      }${
                        r.tripped ? ' — TRIPPED!' : ''
                      }${hasHog ? ' — Riding Hog (+2)' : ''}`}
                      aria-label={`Inspect ${getRacerDisplayName(state, r)}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onInspectRacer?.(r);
                      }}
                    >
                      <RacerArt racerId={r.racerId} isWeremouth={r.isWeremouth} size={standeePx} />
                      <BorrowedPowerBadge state={state} racer={r} compact={compact} />
                      <span className="ma-standee-base" style={{ background: owner?.color ?? def.primaryColor }} />
                      {hasHog && (
                        <img
                          src={MA_ASSETS.tokens.hog}
                          alt="Hog"
                          className="ma-hog-badge"
                          draggable={false}
                        />
                      )}
                      {r.tripped && <span className="ma-trip-tag">TRIP</span>}
                      {r.finishedPlace === 1 && <span className="ma-place-tag is-gold">1st</span>}
                      {r.finishedPlace === 2 && <span className="ma-place-tag is-silver">2nd</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}

          {/* Racers mid-move: one hop per space, gliding between spaces (pointer-events: none) */}
          {hops &&
            Object.entries(hops.at).map(([id, spIndex]) => {
              const r = state.activeRacers.find((x) => x.instanceId === id);
              const p = SPACE_COORDS_PCT[spIndex];
              if (!r || r.eliminated || !p) return null;
              return <Hopper key={`hop-${id}`} state={state} racer={r} hops={hops} compact={compact} />;
            })}
        </div>
      </div>
    </div>
  );
};

/** Small round picture of the racer whose power this one has right now (Egg, Copy Cat, Mush...). */
const BorrowedPowerBadge: React.FC<{ state: MagicalAthleteState; racer: ActiveRacer; compact: boolean }> = ({
  state,
  racer,
  compact,
}) => {
  const borrowed = getBorrowedPower(state, racer);
  if (!borrowed) return null;
  return (
    <span className="ma-power-badge">
      <RacerArt racerId={borrowed} size={compact ? 15 : 22} />
    </span>
  );
};

/** A racer mid-move: one hop per space, or a ride through a Whirl tube. */
const Hopper: React.FC<{ state: MagicalAthleteState; racer: ActiveRacer; hops: HopFrame; compact: boolean }> = ({
  state,
  racer,
  hops,
  compact,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const space = hops.at[racer.instanceId];
  const tubeFrom = hops.tube[racer.instanceId];
  const p = SPACE_COORDS_PCT[space];
  const riding = tubeFrom !== undefined;
  useTubeRide(ref, riding ? tubePath(tubeFrom, space, SPACE_COORDS_PCT[tubeFrom], p) : null, hops.tubeMs, (at) => ({
    left: `${at.x}%`,
    top: `${at.y}%`,
  }));
  const color = getPlayer(state, racer.ownerId)?.color ?? getRacerDef(racer.racerId).primaryColor;
  const hop = hops.hop[racer.instanceId] ?? 0;
  return (
    <div
      ref={ref}
      className="ma-hopper"
      style={{ left: `${p.x}%`, top: `${p.y}%`, transitionDuration: riding ? '0ms' : `${hopTravelMs(hops.stepMs)}ms` }}
    >
      <div
        key={hop}
        className={`ma-hopper-bounce${hop > 0 ? ' is-hopping' : ''}${compact ? ' is-compact' : ''}`}
        style={{ animationDuration: `${hopTravelMs(hops.stepMs)}ms` }}
      >
        <div className={`ma-standee is-moving${riding ? ' is-riding' : ''}`}>
          <div className={riding ? 'ma-tube-spin' : undefined} style={{ animationDuration: `${hops.tubeMs}ms` }}>
            <RacerArt racerId={racer.racerId} isWeremouth={racer.isWeremouth} size={compact ? 32 : 50} />
          </div>
          <BorrowedPowerBadge state={state} racer={racer} compact={compact} />
          <span className="ma-standee-base" style={{ background: color }} />
        </div>
      </div>
    </div>
  );
};
