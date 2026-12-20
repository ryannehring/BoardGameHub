import React, { useEffect, useRef, useState } from 'react';
import { Info, ZoomIn } from 'lucide-react';
import { IMPACT_ART, impactBoardArt } from './assets';
import { rewardText, scenarioFor, zoneFor } from './data';
import { impactClusters, impactHexBlock, impactHexVp, type ImpactMove } from './engine';
import { ENDEAVOR_DELUXE_ASSETS } from './endeavorCutoutAssets';
import type { EndeavorState, ImpactHexDef, ImpactSource } from './types';

/** One sentence that says where the pending Impact came from, when the mission cares about it */
export function impactSourceText(state: EndeavorState, source?: ImpactSource): string {
  const matters = scenarioFor(state).impactHexes.some(
    (h) => h.directConserve || h.onlyFromZone || h.depths
  );
  if (!matters) return '';
  if (!source) return 'This Impact does not come from an Ocean Zone.';
  const zone = `${zoneFor(state, source.zoneId).name} (depth ${source.depth})`;
  return source.direct === 'conserve' ? `Gained from a Conserve in ${zone}.` : `Gained in ${zone}.`;
}

function hexText(state: EndeavorState, hex: ImpactHexDef, seat: number): string {
  const parts: string[] = [];
  if (hex.rewards.length > 0) parts.push(hex.rewards.map(rewardText).join(', '));
  if (hex.choosesGoal) {
    const goal = scenarioFor(state).goals.find((g) => g.id === hex.choosesGoal);
    parts.push(`Choose the scoring of ${goal?.title ?? 'the goal'}`);
  }
  const vp = impactHexVp(state, hex, seat);
  if (vp !== 0 || parts.length === 0) parts.push(`${vp} VP`);
  if (hex.infinite) parts.push('holds any number of markers');
  return parts.join(' · ');
}

/** Printed Impact board: the board picture with the hexes as buttons on top. */
export const PrintedImpactBoard: React.FC<{
  state: EndeavorState;
  seat: number;
  canPick: boolean;
  moves: ImpactMove[];
  source?: ImpactSource;
  onPick: (hexId: string, fromHexId?: string) => void;
  onZoomMission: () => void;
  onInspectImpact?: () => void;
}> = ({ state, seat, canPick, moves, source, onPick, onZoomMission, onInspectImpact }) => {
  const scenario = scenarioFor(state);
  const printed = scenario.printed!;
  const [fromId, setFromId] = useState<string | null>(null);

  // Star Search: pick which of your markers moves, then where it goes
  const movable = canPick ? [...new Set(moves.flatMap((m) => (m.fromHexId ? [m.fromHexId] : [])))] : [];
  const from = fromId && movable.includes(fromId) ? fromId : movable[0];
  const targets = new Map(
    canPick ? moves.filter((m) => !m.fromHexId || m.fromHexId === from).map((m) => [m.hexId, m]) : []
  );

  const scrollRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const box = scrollRef.current;
    if (!canPick || !box) return;
    const hex = box.querySelector<HTMLElement>('.eds-hex.is-legal');
    if (hex) box.scrollLeft = hex.offsetLeft - box.clientWidth / 2;
  }, [canPick, from]);

  return (
    <div className="eds-impact-wrap">
      <div className="eds-impact-head">
        <div className="eds-impact-head-copy">
          <h4 className="eds-impact-title">
            <img src={ENDEAVOR_DELUXE_ASSETS.tokens.impactBadge} alt="" className="eds-impact-badge-ico" />
            {scenario.name} — Impact Board
          </h4>
          <small>
            {movable.length > 1
              ? 'Pick one of your glowing markers, then a glowing hex.'
              : printed.movingMarkers
                ? 'An Impact moves your marker to an adjacent empty hex.'
                : 'Place Impact markers on entry spaces or adjacent to any occupied space.'}
          </small>
        </div>
        <div className="eds-chip-row">
          {onInspectImpact ? (
            <button type="button" className="eds-btn eds-btn-sm" onClick={onInspectImpact}>
              <Info size={13} /> Impact Rules
            </button>
          ) : null}
          <button type="button" className="eds-btn eds-btn-sm" onClick={onZoomMission}>
            <ZoomIn size={13} /> Full Mission Sheet
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="eds-impact-scroll">
        <div
          className="eds-impact-canvas is-printed"
          style={{ aspectRatio: String(printed.impactBoard.aspect) }}
        >
          <img
            src={impactBoardArt(scenario.number)}
            alt={`Impact board of ${scenario.name}`}
            className="eds-impact-print"
          />
          {scenario.impactHexes.map((hex) => {
            const owners = state.impactOccupancy[hex.id] ?? [];
            const move = targets.get(hex.id);
            const isSource = movable.length > 1 && movable.includes(hex.id);
            const blocked = canPick && !move ? impactHexBlock(state, hex, seat, source) : null;
            const what = hexText(state, hex, seat);
            const who = owners.map((s) => state.players[s]?.name).join(', ');
            return (
              <button
                key={hex.id}
                type="button"
                className={[
                  'eds-hex',
                  'is-print',
                  move ? 'is-legal' : '',
                  isSource ? 'is-source' : '',
                  isSource && hex.id === from ? 'is-picked' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                style={{
                  left: `${hex.x}%`,
                  top: `${hex.y}%`,
                  width: `${printed.impactBoard.hexWidth}%`,
                }}
                disabled={!move && !isSource}
                aria-label={
                  isSource && !move
                    ? `Move this marker of ${state.players[seat]?.name}`
                    : `Impact hex: ${what}${who ? ` (${who})` : ''}`
                }
                title={`${what}${who ? ` · ${who}` : ''}${blocked ? ` · ${blocked}` : ''}`}
                onClick={() => {
                  if (move) onPick(move.hexId, move.fromHexId);
                  else setFromId(hex.id);
                }}
              >
                {owners.length > 0 ? (
                  <span className="eds-hex-markers">
                    {owners.slice(0, 4).map((s, i) => (
                      <img
                        key={i}
                        src={IMPACT_ART[state.players[s]?.faction ?? 'sharks']}
                        alt=""
                        className="eds-hex-star"
                      />
                    ))}
                    {owners.length > 4 ? <b>+{owners.length - 4}</b> : null}
                  </span>
                ) : null}
              </button>
            );
          })}
          {printed.cleanup
            ? state.players.map((p) => {
                const spot = printed.cleanup!.spots[p.cleanup ?? 0]!;
                return (
                  <img
                    key={p.id}
                    src={IMPACT_ART[p.faction]}
                    alt={`${p.name}: Cleanup ${p.cleanup ?? 0}`}
                    title={`${p.name}: Cleanup ${p.cleanup ?? 0}`}
                    className="eds-cleanup-marker"
                    style={{
                      left: `${spot.x + (p.id % 2 === 0 ? -1.7 : 1.7)}%`,
                      top: `${spot.y + (p.id < 2 ? 0.6 : 5.2)}%`,
                    }}
                  />
                );
              })
            : null}
        </div>
      </div>

      {printed.secondClusterVp ? (
        <div className="eds-goal-bars eds-impact-extra">
          {state.players.map((p) => {
            const second = impactClusters(state, p.id)[1] ?? 0;
            return (
              <span key={p.id}>
                {p.name}: second cluster <b>{second}</b> (+{second * printed.secondClusterVp!} VP)
              </span>
            );
          })}
        </div>
      ) : null}
      {printed.rules.length > 0 ? (
        <ul className="eds-mission-rules">
          {printed.rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};
