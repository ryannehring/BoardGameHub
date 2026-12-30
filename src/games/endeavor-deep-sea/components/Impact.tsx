import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useGlide } from '../../../hub/useGlide';
import { IMPACT_ART, impactBoardArt } from '../assets';
import { FACTION_META, scenarioFor, zoneFor } from '../data';
import { impactClusters, impactHexBlock, impactHexVp, legalImpactMoves } from '../engine';
import { pointsText, rewardsText } from '../tell';
import type { EndeavorState, ImpactHexDef, ImpactSource } from '../types';
import type { TableView } from './parts';

/** Where the marker comes from, in the missions where that decides where it may go */
export function impactSourceText(state: EndeavorState, source?: ImpactSource): string {
  if (!scenarioFor(state).impactHexes.some((h) => h.directConserve || h.onlyFromZone || h.depths)) return '';
  if (!source) return 'No zone brought this marker.';
  const { name } = zoneFor(state, source.zoneId);
  return source.direct === 'conserve' ? `This marker comes from a Conserve at ${name}, depth ${source.depth}.` : `This marker comes from ${name}, depth ${source.depth}.`;
}

function hexText(state: EndeavorState, hex: ImpactHexDef, seat: number): string {
  const goal = hex.choosesGoal && scenarioFor(state).goals.find((g) => g.id === hex.choosesGoal);
  const points = impactHexVp(state, hex, seat);
  const parts = [
    rewardsText(hex.rewards), goal ? `you decide what ${goal.title} counts` : '', points !== 0 ? pointsText(points) : '', hex.infinite ? 'room for any number of markers' : '',
  ].filter(Boolean);
  return parts.join(', ') || 'brings nothing by itself';
}

interface Marker { id: string; seat: number; hexId: string; at: number }

/** Gives every marker a name of its own that it keeps when it moves, so that it can be seen to travel. */
function useMarkers(occupancy: EndeavorState['impactOccupancy']): Marker[] {
  const last = useRef<{ from: EndeavorState['impactOccupancy'] | null; markers: Marker[]; next: number }>({ from: null, markers: [], next: 0 });
  if (last.current.from !== occupancy) {
    const free = [...last.current.markers];
    let { next } = last.current;
    const spots = Object.entries(occupancy).flatMap(([hexId, seats]) => seats.map((seat, at) => ({ hexId, seat, at })));
    const take = (test: (m: Marker) => boolean): string | undefined => {
      const i = free.findIndex(test);
      return i < 0 ? undefined : free.splice(i, 1)[0].id;
    };
    const stays = spots.map((s) => take((m) => m.hexId === s.hexId && m.seat === s.seat));
    const markers = spots.map((s, i) => ({ ...s, id: stays[i] ?? take((m) => m.seat === s.seat) ?? `impact-${next++}` }));
    last.current = { from: occupancy, markers, next };
  }
  return last.current.markers;
}

/** The Impact board of the mission, with a button on every space where a marker may go */
export const ImpactBoard: React.FC<{ view: TableView; hold: boolean }> = ({ view, hold }) => {
  const { state, seat, me, mine, act } = view;
  const scenario = scenarioFor(state);
  const { printed } = scenario;
  const prompt = mine ? state.pending[0] : undefined;
  const picking = prompt?.kind === 'impact' && seat !== null ? prompt : null;
  const moves = picking ? legalImpactMoves(state, seat!, picking.source) : [];
  const canvas = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useGlide(canvas, state.seed ?? 0, { hold });
  const markers = useMarkers(state.impactOccupancy);
  const newest = (state.events ?? []).filter((e) => e.kind === 'impact').at(-1)?.hex;

  // Where markers move: first which one, then where to
  const [picked, setPicked] = useState<string | null>(null);
  const movable = [...new Set(moves.flatMap((m) => m.fromHexId ?? []))];
  const from = picked !== null && movable.includes(picked) ? picked : movable[0];
  const targets = new Map(moves.filter((m) => !m.fromHexId || m.fromHexId === from).map((m) => [m.hexId, m]));
  const [blocked, setBlocked] = useState<{ step: string; text: string } | null>(null);
  const step = `${state.events?.at(-1)?.id} ${state.pending.length} ${from}`;

  // A phone shows a part of the board: the first space that is possible comes into view.
  useEffect(() => {
    if (!picking || !box.current) return;
    const hex = box.current.querySelector<HTMLElement>('.eds-hex.is-open');
    if (hex) box.current.scrollTo({ left: hex.offsetLeft - box.current.clientWidth / 2, behavior: 'smooth' });
  }, [Boolean(picking), from]);
  // Without a choice to make, it starts in the middle.
  useLayoutEffect(() => {
    if (box.current && !picking) box.current.scrollLeft = (box.current.scrollWidth - box.current.clientWidth) / 2;
  }, []);

  const hexWidth = printed?.impactBoard.hexWidth ?? 9;
  const watched = seat ?? 0;
  return (
    <section className="eds-impact" aria-label="Impact board">
      <p className="eds-lead">
        {movable.length > 1 ? 'Tap one of your glowing markers, then a glowing space next to it.'
          : blocked?.step === step ? blocked.text
          : printed?.movingMarkers ? 'A new marker starts at the edge. After that, your markers move on, one space at a time.'
          : 'A marker goes on a space at the edge, or next to a space that is taken, no matter by whom.'}
      </p>
      <div ref={box} className="eds-impact-scroll">
        <div ref={canvas} className="eds-impact-board" style={{ aspectRatio: printed?.impactBoard.aspect ?? 1.4 }}>
          {printed ? <img className="eds-impact-art" src={impactBoardArt(scenario.number)} alt="" /> : (
            <svg className="eds-impact-art" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {scenario.impactHexes.flatMap((h) => h.neighbors.filter((id) => h.id < id).map((id) => {
                const other = scenario.impactHexes.find((x) => x.id === id);
                return other && <line key={`${h.id} ${id}`} x1={h.x} y1={h.y} x2={other.x} y2={other.y} />;
              }))}
            </svg>
          )}
          {scenario.impactHexes.map((hex) => {
            const move = targets.get(hex.id);
            const isSource = movable.length > 1 && movable.includes(hex.id);
            const owners = [...new Set(state.impactOccupancy[hex.id] ?? [])].map((s) => (s === me ? 'you' : state.players[s].name));
            const why = picking && !move && !isSource ? impactHexBlock(state, hex, watched, picking.source) ?? 'Too far from the other markers' : null;
            const what = hexText(state, hex, watched);
            return (
              <button
                key={hex.id} type="button" className={`eds-hex${move ? ' is-open' : ''}${isSource ? ' is-source' : ''}${printed ? '' : ' is-plain'}`} data-from={(isSource && hex.id === from) || undefined}
                style={{ left: `${hex.x}%`, top: `${hex.y}%`, width: `${hexWidth}%` }}
                aria-label={`${isSource ? 'Move this marker' : move ? 'Put the marker here' : 'Space'}: ${what}${owners.length > 0 ? `. Marker of ${owners.join(', ')}` : ''}`}
                title={what}
                onClick={() => {
                  if (move) act({ type: 'choose-impact', hexId: move.hexId, ...(move.fromHexId ? { fromHexId: move.fromHexId } : {}) });
                  else if (isSource) setPicked(hex.id);
                  else setBlocked({ step, text: `This space: ${what}.${owners.length > 0 ? ` Taken by ${owners.join(', ')}.` : why ? ` ${why}.` : ''}` });
                }}
              >
                {!printed && owners.length === 0 && (hex.infinite ? '∞' : rewardsText(hex.rewards) || hex.vp)}
              </button>
            );
          })}
          {markers.map(({ id, seat: owner, hexId, at }) => {
            const hex = scenario.impactHexes.find((h) => h.id === hexId);
            if (!hex) return null;
            const many = state.impactOccupancy[hexId].length;
            const angle = (at / many) * 2 * Math.PI;
            const spread = many > 1 ? hexWidth * 0.24 : 0;
            return (
              <img
                key={id} data-glide={id} data-glide-from={`marker-${owner}`} className={`eds-marker${newest === hexId && at === many - 1 ? ' is-newest' : ''}`} src={IMPACT_ART[state.players[owner].faction]} alt=""
                style={{ left: `${hex.x + spread * Math.cos(angle)}%`, top: `${hex.y + spread * Math.sin(angle)}%`, width: `${hexWidth * (many > 1 ? 0.46 : 0.72)}%` }}
              />
            );
          })}
          {printed?.cleanup && state.players.map((p) => {
            const spot = printed.cleanup!.spots[p.cleanup ?? 0];
            return (
              <img
                key={p.id} data-glide={`cleanup-${p.id}`} className="eds-cleanup" src={IMPACT_ART[p.faction]} alt={`Cleanup of ${p.name}: ${p.cleanup ?? 0}`}
                style={{ left: `${spot.x + (p.id % 2 === 0 ? -1.7 : 1.7)}%`, top: `${spot.y + (p.id < 2 ? 0.6 : 5.2)}%` }}
              />
            );
          })}
        </div>
      </div>
      {printed?.secondClusterVp && (
        <ul className="eds-counts">
          {state.players.map((p) => <li key={p.id}><i style={{ background: FACTION_META[p.faction].color }} />{p.id === me ? 'You' : p.name}: second group <b>{impactClusters(state, p.id)[1] ?? 0}</b></li>)}
        </ul>
      )}
    </section>
  );
};
