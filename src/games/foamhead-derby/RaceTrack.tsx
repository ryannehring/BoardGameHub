import React from 'react';
import { DERBY_ART, POSES, laneY, mascotArt, spaceX, type Pose } from './assets';
import { FINISH, MASCOTS, MASCOT_IDS } from './data';
import type { Step } from './playback';
import { PlayerDot } from './pieces';
import type { DerbyPlayer, MascotId, Runners } from './types';

/** 1 for the leader, shared when level. Null for a mascot that is still in the start box. */
export function rankOf(runners: Runners, id: MascotId): number | null {
  const me = runners[id];
  if (me.place !== null) return me.place;
  if (me.space === 0) return null;
  return 1 + MASCOT_IDS.filter((m) => runners[m].place !== null || runners[m].space > me.space).length;
}

export const ORDINALS = ['', '1st', '2nd', '3rd', '4th'];

export function statusOf(runners: Runners, id: MascotId): string {
  const r = runners[id];
  if (r.place !== null) return `Finished ${ORDINALS[r.place]}`;
  if (r.space >= FINISH) return 'On the line!';
  const left = FINISH - r.space;
  // Short enough for one line on the TV.
  if (r.down) return `Down,${r.backward ? ' dizzy,' : ''} ${left} to go`;
  if (r.backward) return `Dizzy, ${left} to go`;
  return r.space === 0 ? 'In the start box' : `${left} ${left === 1 ? 'space' : 'spaces'} to go`;
}

function poseOf(runners: Runners, id: MascotId, step: Step | null): Pose {
  const r = runners[id];
  if (step?.beat?.kind === 'hop' && step.beat.who.includes(id)) return step.hop % 2 ? 'runa' : 'runb';
  if (r.place !== null) return 'cheer';
  if (r.down) return 'fall';
  return 'stand';
}

/** Stars round the head of a mascot that will run the wrong way. */
export const DizzyStars: React.FC = () => (
  <svg className="fd-dizzy" viewBox="0 0 60 24" aria-hidden="true">
    <ellipse cx="30" cy="12" rx="26" ry="8" fill="none" stroke="#ffe27a" strokeWidth="3" strokeDasharray="6 7" />
    <path d="M10 8l2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1zM48 6l2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1z" fill="#ffd23c" />
  </svg>
);

export interface RaceTrackProps {
  runners: Runners;
  step?: Step | null;
  /** Mascots on the track so far. The others are still behind the start. */
  here?: readonly MascotId[];
  /** They are strolling to the start box, not racing. */
  walking?: boolean;
  /** The phone-shaped turf. */
  compact?: boolean;
  /** Mascots this player has money on. */
  mine?: ReadonlySet<MascotId>;
  /** Who backed whom, shown as a crowd behind the finish line. */
  fans?: Partial<Record<MascotId, Pick<DerbyPlayer, 'id' | 'name' | 'color'>[]>>;
  /** Counts up when someone cheers, so the mascot can react. */
  cheered?: Partial<Record<MascotId, number>>;
  /** They move one after another instead of all at once. */
  wave?: boolean;
  onInspect?: (id: MascotId) => void;
}

/** The turf with the mascots on it. They always walk: moving a space takes the whole beat. */
export const RaceTrack: React.FC<RaceTrackProps> = ({ runners, step = null, here = MASCOT_IDS, walking, compact, mine, fans, cheered, wave, onInspect }) => {
  const beat = step?.beat ?? null;
  const front = beat ? Math.max(...beat.who.map((id) => beat.after[id]?.space ?? 0), 0) : 0;
  // Close in on the line for the last steps, and pull back for everything else.
  const close = Boolean(beat && ((beat.kind === 'hop' && front >= FINISH - 1) || beat.kind === 'photo' || beat.kind === 'finish'));
  const focusLane = beat?.who[0] ? MASCOT_IDS.indexOf(beat.who[0]) : 1.5;
  return (
    <div className="fd-track" data-compact={compact || undefined} data-walking={walking || undefined} data-photo={beat?.kind === 'photo' || undefined} data-wave={wave || undefined}>
      <div
        className="fd-turf"
        data-close={close || undefined}
        style={{
          backgroundImage: `url("${compact ? DERBY_ART.trackPhone : DERBY_ART.trackWide}")`,
          '--focus': `${laneY(focusLane)}%`,
          '--beat': `${step?.ms ?? 400}ms`,
        } as React.CSSProperties}
      >
        <span className="fd-paint is-start" aria-hidden="true">Start</span>
        <span className="fd-paint is-finish" aria-hidden="true">Finish</span>
        {Array.from({ length: FINISH - 1 }, (_, i) => (
          <span key={i} className="fd-paint is-number" style={{ left: `${spaceX(i + 1)}%` }} aria-hidden="true">{i + 1}</span>
        ))}
        {MASCOT_IDS.map((id, lane) => {
          const r = runners[id];
          const acting = Boolean(beat?.who.includes(id));
          const rank = rankOf(runners, id);
          const pose = poseOf(runners, id, step);
          const body = (
            <>
              <i className="fd-shadow" />
              <span className="fd-body" data-act={acting ? beat!.kind : undefined} data-turn={(step?.hop ?? 0) % 2} data-idle={pose === 'stand' || undefined} data-cheer={!acting && cheered?.[id] ? cheered[id]! % 2 : undefined}>
                <span className="fd-face" data-back={r.backward || undefined}>
                  {POSES.map((p) => <img key={p} src={mascotArt(id, p)} alt="" data-on={p === pose || undefined} draggable={false} />)}
                </span>
                {r.backward && !r.down && <DizzyStars />}
                {cheered?.[id] ? <i key={cheered[id]} className="fd-cheerpulse" style={{ borderColor: MASCOTS[id].color }} /> : null}
              </span>
              <b className="fd-plate" data-front={r.space <= (compact ? 2 : 1) || undefined} data-rank={rank ?? undefined} style={{ '--slip': MASCOTS[id].color } as React.CSSProperties}>
                {rank !== null && rank <= 2 && <i>{ORDINALS[rank]}</i>}
                <span>{MASCOTS[id].name}</span>
              </b>
            </>
          );
          return (
            <React.Fragment key={id}>
              {mine?.has(id) && <span className="fd-mylane" style={{ top: `${laneY(lane)}%`, '--slip': MASCOTS[id].color } as React.CSSProperties} aria-hidden="true">Your bet</span>}
              {!compact && fans?.[id]?.length ? (
                <span className="fd-fans" style={{ top: `${laneY(lane)}%` }} aria-hidden="true">
                  {fans[id]!.map((p, i) => <PlayerDot key={`${p.id}-${i}`} player={p} />)}
                </span>
              ) : null}
              <div
                className="fd-runner"
                data-acting={acting || undefined}
                data-away={!here.includes(id) || undefined}
                data-down={pose === 'fall' || undefined}
                style={{ '--lane': lane, '--x': here.includes(id) ? spaceX(r.space) : -14, top: `${laneY(lane)}%`, zIndex: 10 + lane } as React.CSSProperties}
              >
                {onInspect ? (
                  <button type="button" onClick={() => onInspect(id)} aria-label={`${MASCOTS[id].name}. ${statusOf(runners, id)}. See details.`}>{body}</button>
                ) : (
                  <div role="img" aria-label={`${MASCOTS[id].name}. ${statusOf(runners, id)}.`}>{body}</div>
                )}
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
