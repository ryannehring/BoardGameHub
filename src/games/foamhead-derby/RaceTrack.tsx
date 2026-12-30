import React from 'react';
import { DERBY_ART, FOLD_LINE_X, colX, laneY, mascotArt } from './assets';
import { MASCOTS, MASCOT_IDS } from './data';
import type { Step } from './playback';
import { PlayerDot } from './pieces';
import { placeWord, statusOf } from './tally';
import type { DerbyPlayer, MascotId, Runners } from './types';

export interface RaceTrackProps {
  runners: Runners;
  foldLevel?: number;
  step?: Step | null;
  compact?: boolean;
  mine?: ReadonlySet<MascotId>;
  fans?: Partial<Record<MascotId, Pick<DerbyPlayer, 'id' | 'name' | 'color'>[]>>;
  cheered?: Partial<Record<MascotId, number>>;
  onInspect?: (id: MascotId) => void;
}

/** Official Hot Streak 4-lane × 14-column track mat (Finish on left, Start at col 2 on right, mat folds left). */
export const RaceTrack: React.FC<RaceTrackProps> = ({
  runners,
  foldLevel = 0,
  step = null,
  compact,
  mine,
  fans,
  cheered,
  onInspect,
}) => {
  const beat = step?.beat ?? null;
  const foldLeft = FOLD_LINE_X[Math.min(FOLD_LINE_X.length - 1, foldLevel)];

  // Spread mascots slightly when multiple active racers share the exact same (col, lane).
  const offsetMap = new Map<MascotId, { dx: number; dy: number }>();
  const buckets = new Map<string, MascotId[]>();
  for (const id of MASCOT_IDS) {
    const r = runners[id];
    const key = `${r.col}-${r.lane}`;
    const list = buckets.get(key) ?? [];
    list.push(id);
    buckets.set(key, list);
  }
  for (const ids of buckets.values()) {
    ids.forEach((id, i) => {
      const spread = ids.length > 1 ? (i - (ids.length - 1) / 2) : 0;
      offsetMap.set(id, { dx: spread * 1.4, dy: spread * 3.5 });
    });
  }

  return (
    <div className="fd-track" data-compact={compact || undefined}>
      <div
        className="fd-turf fd-hotstreak-mat"
        style={{
          backgroundImage: `url("${compact ? DERBY_ART.trackPhone : DERBY_ART.trackWide}")`,
          '--beat': `${step?.ms ?? 400}ms`,
        } as React.CSSProperties}
      >
        {/* Subtle fold-mat overlay covering disqualified columns behind the white fold line */}
        {foldLevel > 0 && (
          <div
            className="fd-mat-fold"
            style={{ left: `${foldLeft}%` }}
            aria-label={`Track folded to line ${foldLevel}`}
          >
            <span>FOLDED</span>
          </div>
        )}

        {MASCOT_IDS.map((id) => {
          const r = runners[id];
          const acting = Boolean(beat?.who.includes(id));
          const off = offsetMap.get(id) ?? { dx: 0, dy: 0 };
          const isBack = r.backward && r.status === 'racing';
          const isDq = r.status === 'dq';
          const isFinished = r.status === 'finished';

          const body = (
            <>
              <i
                className="fd-shadow"
                data-act={acting ? beat!.kind : undefined}
                data-down={r.down || undefined}
                data-dq={isDq || undefined}
                aria-hidden="true"
              />
              <span
                className="fd-cast"
                data-act={acting ? beat!.kind : undefined}
                data-down={r.down || undefined}
                data-back={isBack || undefined}
                data-dq={isDq || undefined}
                aria-hidden="true"
              >
                <img src={mascotArt(id)} alt="" draggable={false} />
              </span>
              <span
                className="fd-body"
                data-act={acting ? beat!.kind : undefined}
                data-down={r.down || undefined}
                data-back={isBack || undefined}
                data-dq={isDq || undefined}
                data-done={isFinished || undefined}
                data-cheer={!acting && cheered?.[id] ? cheered[id]! % 2 : undefined}
              >
                <span className="fd-face" data-back={isBack || undefined}>
                  <img src={mascotArt(id)} alt="" draggable={false} />
                </span>
                {isBack && <span className="fd-turn-badge" aria-hidden="true">↻</span>}
                {isDq && <span className="fd-dq-stamp" aria-hidden="true">DQ</span>}
                {cheered?.[id] ? (
                  <i key={cheered[id]} className="fd-cheerpulse" style={{ borderColor: MASCOTS[id].color }} />
                ) : null}
              </span>
              <b
                className="fd-plate"
                style={{ '--slip': MASCOTS[id].color } as React.CSSProperties}
              >
                {r.podiumPlace && (
                  <i>
                    {r.status === 'dq' && r.payoutPlace !== null && r.payoutPlace !== r.podiumPlace
                      ? `T-${placeWord(r.payoutPlace)}`
                      : placeWord(r.podiumPlace)}
                  </i>
                )}
                <span>{MASCOTS[id].name}</span>
              </b>
            </>
          );

          return (
            <React.Fragment key={id}>
              {mine?.has(id) && (
                <span
                  className="fd-mylane"
                  style={{ top: `${laneY(r.lane)}%`, '--slip': MASCOTS[id].color } as React.CSSProperties}
                  aria-hidden="true"
                >
                  Your bet
                </span>
              )}
              {!compact && fans?.[id]?.length ? (
                <span className="fd-fans" style={{ top: `${laneY(MASCOT_IDS.indexOf(id))}%` }} aria-hidden="true">
                  {fans[id]!.map((p, i) => (
                    <PlayerDot key={`${p.id}-${i}`} player={p} />
                  ))}
                </span>
              ) : null}
              <div
                className="fd-runner"
                data-acting={acting || undefined}
                data-down={r.down || undefined}
                data-dq={isDq || undefined}
                data-done={isFinished || undefined}
                style={{
                  '--x': colX(r.col) + off.dx,
                  top: `${laneY(r.lane) + off.dy}%`,
                  zIndex: isDq ? 5 : acting ? 25 : 10 + r.lane,
                } as React.CSSProperties}
              >
                {onInspect ? (
                  <button
                    type="button"
                    onClick={() => onInspect(id)}
                    aria-label={`${MASCOTS[id].name}. ${statusOf(runners, id)}. See details.`}
                  >
                    {body}
                  </button>
                ) : (
                  <div role="img" aria-label={`${MASCOTS[id].name}. ${statusOf(runners, id)}.`}>
                    {body}
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
