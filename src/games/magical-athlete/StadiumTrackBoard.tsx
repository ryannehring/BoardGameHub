import React, { useMemo, useRef } from 'react';
import { RollingDie, type DieValue } from '../../hub/RollingDie';
import { getGoldTokenAsset, getSilverTokenAsset, getTwistCardUrl, MA_ASSETS } from './assets';
import { getGoldPointsForRace, getRacerDef, getSilverPointsForRace, getTrackDef, getTwistDef, plural, TWIST_LASTS } from './data';
import { countHogs, getBorrowedPower, getPlayer, getRacerDisplayName } from './engine';
import { RacerArt } from './RacerArt';
import { hopTravelMs, type HopFrame } from './racerHops';
import { statusOf } from './tell';
import { tubePath, useTubeRide } from './whirlTubes';
import type { ActiveRacer, MagicalAthleteState, TrackSpace } from './types';

interface StadiumTrackBoardProps {
  state: MagicalAthleteState;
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

/** What this race is about: the prizes, and the latest roll for whoever has missed it. */
export const RaceBar: React.FC<{ state: MagicalAthleteState }> = ({ state }) => {
  const track = getTrackDef(state.trackId);
  const [gold, silver] = [getGoldPointsForRace(state.raceNumber), getSilverPointsForRace(state.raceNumber)];
  const { lastDie: die, lastWalk: walk } = state;
  return (
    <div className="ma-race-bar">
      <span><img src={getGoldTokenAsset(gold)} alt="" /> 1st: {plural(gold, 'point')}</span>
      <span><img src={getSilverTokenAsset(silver)} alt="" /> 2nd: {plural(silver, 'point')}</span>
      {state.raceDirection === -1 && <b>The race runs backwards!</b>}
      {state.seasonFinale?.stage === 'running' && <b>Season Finale: one against one</b>}
      {die && state.phase === 'racing' ? (
        <span className="ma-last-roll">
          {die.value >= 1 && die.value <= 6 && <RollingDie value={die.value as DieValue} size={30} />}
          <span>{die.rollerName}: {walk?.dieSeq === die.seq && walk.changed ? walk.text : die.label}</span>
        </span>
      ) : <span className="ma-last-roll"><span>{track.subtitle}</span></span>}
    </div>
  );
};

/** What the Twist cards of this race have changed for everybody. */
export const TwistNotes: React.FC<{ state: MagicalAthleteState }> = ({ state }) => (
  <>
    {(state.phase === 'draft' || state.phase === 'race_select' ? [] : state.activeTwists).map((id) => {
      const { name, accentColor } = getTwistDef(id);
      return TWIST_LASTS[id] && (
        <div key={id} className="ma-panel ma-twist" style={{ borderColor: accentColor }}>
          <img src={getTwistCardUrl(id)} alt="" />
          <p><strong>{name}</strong> {TWIST_LASTS[id]}</p>
        </div>
      );
    })}
  </>
);

export const StadiumTrackBoard: React.FC<StadiumTrackBoardProps> = ({
  state,
  hops = null,
  onInspectSpace,
  onInspectRacer,
}) => {
  const track = getTrackDef(state.trackId);
  const activeRacerId = state.turn?.activeRacerId ?? null;
  // Before a race the track is empty: the racers of the last one have gone home.
  const empty = state.phase === 'draft' || state.phase === 'race_select';

  const hopAt = hops?.at ?? null;
  const racersBySpace = useMemo(() => {
    const map = new Map<number, ActiveRacer[]>();
    for (const r of empty ? [] : state.activeRacers) {
      if (r.eliminated) continue;
      // Racers mid-move are drawn by the hop layer below instead.
      if (hopAt && hopAt[r.instanceId] !== undefined) continue;
      const arr = map.get(r.space) ?? [];
      arr.push(r);
      map.set(r.space, arr);
    }
    // At the finish, the winner stands on the left.
    for (const arr of map.values()) arr.sort((x, y) => (x.finishedPlace ?? 0) - (y.finishedPlace ?? 0));
    return map;
  }, [state.activeRacers, empty, hopAt]);

  return (
    // The printed track, about 3.26 times as wide as it is high.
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
      </svg>

      {/* Official Die-Cut Racer Standees (pointer-events: none clusters so clicks hit printed spaces cleanly!) */}
      <div className="ma-standee-layer">
        {!empty && state.weremouthSpace !== null && SPACE_COORDS_PCT[state.weremouthSpace] && (
          <img
            src={MA_ASSETS.tokens.weremouth} alt="The monster" className="ma-monster" draggable={false}
            style={{ left: `${SPACE_COORDS_PCT[state.weremouthSpace].x}%`, top: `${SPACE_COORDS_PCT[state.weremouthSpace].y}%` }}
          />
        )}
        {Array.from(racersBySpace.entries()).map(([spIndex, list]) => {
          const p = SPACE_COORDS_PCT[spIndex];
          if (!p) return null;
          return (
            <div
              key={`stack-${spIndex}`}
              className={`ma-standee-cluster${list.length > 2 && spIndex !== 0 ? ' is-crowded' : ''}`}
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
            >
              {list.map((r, idx) => {
                const owner = getPlayer(state, r.ownerId);
                const isActive = r.instanceId === activeRacerId && state.phase === 'racing';
                const hasHog = countHogs(state, r) > 0;
                const borrowed = getBorrowedPower(state, r);
                const color = owner?.color ?? getRacerDef(r.racerId).primaryColor;
                // Side by side: with more room at the start and at the finish, and in two rows when a space is crowded.
                const ox = (idx - (list.length - 1) / 2) * (spIndex === 0 || r.finishedPlace ? 0.56 : 0.4);
                const oy = list.length > 3 && spIndex !== 0 ? (idx % 2 === 0 ? -0.24 : 0.16) : -0.08;

                return (
                  <button
                    key={r.instanceId}
                    type="button"
                    className={`ma-standee${isActive ? ' is-active' : ''}${r.tripped ? ' is-tripped' : ''}`}
                    style={{
                      transform: `translate(calc(-50% + ${ox} * var(--figure)), calc(-50% + ${oy} * var(--figure)))${
                        r.tripped ? ' rotate(72deg)' : ''
                      }`,
                    }}
                    title={`${getRacerDisplayName(state, r)} (${owner?.name ?? ''})${borrowed ? ` — has ${getRacerDef(borrowed).name}’s power` : ''}: ${statusOf(state, r)}`}
                    aria-label={`${getRacerDisplayName(state, r)}, ${owner?.name ?? ''}${borrowed ? `, has ${getRacerDef(borrowed).name}’s power` : ''}: ${statusOf(state, r)}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onInspectRacer?.(r);
                    }}
                  >
                    <RacerArt racerId={r.racerId} isWeremouth={r.isWeremouth} borrowed={borrowed} size="var(--figure)" />
                    <span className="ma-standee-base" style={{ background: color }} />
                    {hasHog && (
                      <img
                        src={MA_ASSETS.tokens.hog}
                        alt=""
                        className="ma-hog-badge"
                        draggable={false}
                      />
                    )}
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
            return <Hopper key={`hop-${id}`} state={state} racer={r} hops={hops} />;
          })}
      </div>
    </div>
  );
};

/** A spot on the board as a shift from its corner: this moves in step with the phone's camera, also when the page is busy. */
const shiftTo = ({ x, y }: { x: number; y: number }) => ({ translate: `${x}cqw ${((y * VB_H) / VB_W).toFixed(3)}cqw` });

/** A racer mid-move: one hop per space, or a ride through a Whirl tube. */
const Hopper: React.FC<{ state: MagicalAthleteState; racer: ActiveRacer; hops: HopFrame }> = ({ state, racer, hops }) => {
  const ref = useRef<HTMLDivElement>(null);
  const space = hops.at[racer.instanceId];
  const tubeFrom = hops.tube[racer.instanceId];
  const p = SPACE_COORDS_PCT[space];
  const riding = tubeFrom !== undefined;
  useTubeRide(ref, riding ? tubePath(tubeFrom, space, SPACE_COORDS_PCT[tubeFrom], p) : null, hops.tubeMs, shiftTo);
  const color = getPlayer(state, racer.ownerId)?.color ?? getRacerDef(racer.racerId).primaryColor;
  const hop = hops.hop[racer.instanceId] ?? 0;
  return (
    <div
      ref={ref}
      className="ma-hopper"
      style={{ ...shiftTo(p), transitionDuration: riding ? '0ms' : `${hopTravelMs(hops.stepMs)}ms` }}
    >
      <div
        key={hop}
        className={`ma-hopper-bounce${hop > 0 ? ' is-hopping' : ''}`}
        style={{ animationDuration: `${hopTravelMs(hops.stepMs)}ms` }}
      >
        <div className={`ma-standee is-moving${riding ? ' is-riding' : ''}`}>
          <div className={riding ? 'ma-tube-spin' : undefined} style={{ animationDuration: `${hops.tubeMs}ms` }}>
            <RacerArt racerId={racer.racerId} isWeremouth={racer.isWeremouth} borrowed={getBorrowedPower(state, racer)} size="var(--figure)" />
          </div>
          <span className="ma-standee-base" style={{ background: color }} />
        </div>
      </div>
    </div>
  );
};
