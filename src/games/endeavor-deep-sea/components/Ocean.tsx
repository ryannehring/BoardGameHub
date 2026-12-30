import React, { useRef } from 'react';
import { useGlide } from '../../../hub/useGlide';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import { DISC_ART, DIVE_BACK_ART, IMPACT_ART, SUB_ART, zoneArt } from '../assets';
import { COLUMN_LETTERS, DEPTH_NAMES, scenarioFor, zoneFor } from '../data';
import { linksText, rewardsText, spoken, zoneLines } from '../tell';
import type { EndeavorState, PlacedZone } from '../types';
import { dockSpots, spotOf, type Spot } from '../zoneSpots';
import type { TableView } from './parts';
import { Symbol } from './Symbol';

type Depth = PlacedZone['depth'];

const at = ([left, top]: Spot): React.CSSProperties => ({ left: `${left}%`, top: `${top}%` });

/** The tokens that still lie at a zone, one pile for each printed place */
function divePiles(state: EndeavorState, placed: PlacedZone): { id: string; left: number }[] {
  if (placed.diveTokens.length === 0) return [];
  const sites = zoneFor(state, placed.zoneId).diveSites;
  if (!sites) return [{ id: 'dive', left: placed.diveTokens.length }];
  return sites.map(({ id }) => ({ id, left: (placed.diveTokenSites ?? []).filter((site) => site === id).length })).filter((pile) => pile.left > 0);
}

/** A zone with everything that lies on it, where the printed picture has a place for it. Only pieces of the map glide. */
const ZonePicture: React.FC<{ state: EndeavorState; placed: PlacedZone; me: number | null; glide?: boolean; firstRow?: number }> = ({ state, placed, me, glide = false, firstRow }) => {
  const boats = state.players.flatMap((p) => p.vessels.filter((v) => v.zoneId === placed.zoneId).map((v) => ({ id: v.id, player: p })));
  const dock = dockSpots(boats.length, firstRow);
  return (
    <>
      <img className="eds-zone-art" src={zoneArt(placed.zoneId)} alt="" />
      {divePiles(state, placed).map(({ id, left }) => (
        <span key={id} className="eds-pile" style={at(spotOf(placed.zoneId, id))}><img src={DIVE_BACK_ART} alt="" /><b>{left}</b></span>
      ))}
      {Object.entries(placed.discs).map(([siteId, seat], i) => (
        <img
          key={siteId} className="eds-disc" src={DISC_ART[state.players[seat].faction]} alt="" style={at(spotOf(placed.zoneId, siteId, i))}
          {...(glide && { 'data-glide': `${placed.zoneId}:${siteId}`, 'data-glide-from': `supply-${seat}` })}
        />
      ))}
      {boats.map(({ id, player }, i) => (
        <img
          key={id} className={`eds-boat${player.id === me ? ' is-mine' : ''}`} src={SUB_ART[player.faction]} alt="" style={at(dock[i])}
          {...(glide && { 'data-glide': id })}
        />
      ))}
    </>
  );
};

export interface ZoneMark {
  /** What a tap leads to: “Sail here” */
  go?: string;
  /** How many things can be done there */
  actions?: number;
}

interface OceanMapProps {
  view: TableView;
  /** The zone that is shown large */
  chosen: string;
  marks: Record<string, ZoneMark>;
  newest: string | null;
  /** Names of the zones that may lie on a free square */
  squareNames: (col: number, depth: Depth) => string[];
  onZone: (zoneId: string) => void;
  onSquare: (col: number, depth: Depth) => void;
  /** Something covers the map: pieces wait. */
  hold: boolean;
  setup: SetupChoreographyResult;
}

/** The ocean: a square for every column and depth. */
export const OceanMap: React.FC<OceanMapProps> = ({ view, chosen, marks, newest, squareNames, onZone, onSquare, hold, setup }) => {
  const { state, me, compact } = view;
  const grid = useRef<HTMLDivElement>(null);
  useGlide(grid, state.seed ?? 0, { hold });
  /** Where the submarines begin on a small zone: below its name, if that is shown */
  const firstRow = compact ? 22 : 54;
  const scenario = scenarioFor(state);
  const deepest = Math.min(5, Math.max(2, ...state.zones.map((z) => z.depth)) + 1);
  const depths = ([1, 2, 3, 4, 5] as Depth[]).filter((d) => d <= deepest && !scenario.printed?.removeDepths?.includes(d));
  const columns = Array.from({ length: scenario.columns }, (_, col) => col);
  return (
    <div ref={grid} className={`eds-map ${setup.waveClass('board')}`} style={{ '--cols': scenario.columns } as React.CSSProperties}>
      <span aria-hidden="true" />
      {columns.map((col) => <span key={col} className="eds-map-col">{COLUMN_LETTERS[col]}</span>)}
      {depths.map((depth) => (
        <React.Fragment key={depth}>
          <span className="eds-map-depth" data-depth={depth}><b>{depth}</b>{!compact && <small>{DEPTH_NAMES[depth]}</small>}</span>
          {columns.map((col) => {
            const place = `${COLUMN_LETTERS[col]}${depth}`;
            const index = state.zones.findIndex((z) => z.col === col && z.depth === depth);
            const placed = state.zones[index];
            if (!placed) {
              const fits = squareNames(col, depth);
              if (fits.length === 0) return <span key={col} className="eds-square">{place}</span>;
              return (
                <button key={col} type="button" className="eds-square is-open" aria-label={`Place it at ${place}: ${fits.join(' or ')}`} onClick={() => onSquare(col, depth)}>
                  {place}{!compact && <small>{fits.length === 1 ? fits[0] : 'Place it here'}</small>}
                </button>
              );
            }
            const { name } = zoneFor(state, placed.zoneId);
            const mark = marks[placed.zoneId] ?? {};
            const finder = scenario.printed?.markDiscoveries ? state.players[state.mission?.discoveredBy[placed.zoneId] ?? -1] : undefined;
            const boats = state.players.filter((p) => p.vessels.some((v) => v.zoneId === placed.zoneId)).map((p) => (p.id === me ? 'You' : p.name));
            return (
              <button
                key={col} type="button" className={`eds-zone ${setup.waveClass('zones', 'drop')}`} style={setup.itemStyle('zones', index, 75)}
                data-go={mark.go ? '' : undefined} data-new={newest === placed.zoneId || undefined} aria-pressed={chosen === placed.zoneId}
                aria-label={[`${mark.go ? `${mark.go}: ` : ''}${name}, ${place}`, boats.length > 0 && `submarines of ${boats.join(', ')}`, mark.actions && `${mark.actions} possible`].filter(Boolean).join('. ')}
                onClick={() => onZone(placed.zoneId)}
              >
                <ZonePicture state={state} placed={placed} me={me} glide firstRow={firstRow} />
                {!compact && <span className="eds-zone-name">{name}</span>}
                {finder && <img className="eds-finder" src={IMPACT_ART[finder.faction]} alt={`Discovered by ${finder.name}`} />}
                {mark.go && !compact && <span className="eds-zone-go">{mark.go}</span>}
                {mark.actions ? <span className="eds-zone-count">{mark.actions}</span> : null}
                {newest === placed.zoneId && !mark.go && <span className="eds-zone-new">New</span>}
              </button>
            );
          })}
        </React.Fragment>
      ))}
    </div>
  );
};

/** One zone, large, with everything on it in words */
export const ZonePanel: React.FC<{ view: TableView; placed: PlacedZone }> = ({ view, placed }) => {
  const { state, me, inspect } = view;
  const def = zoneFor(state, placed.zoneId);
  const arrival = rewardsText(def.arrivalBonus);
  const links = linksText(state, placed);
  return (
    <section className="eds-zonebox" aria-label={def.name}>
      <button type="button" className="eds-zonebox-pic" aria-label={`Look closely: ${def.name}`} onClick={() => inspect({ kind: 'zone', zoneId: placed.zoneId })}>
        <ZonePicture state={state} placed={placed} me={me} />
      </button>
      <div>
        <h3>{def.name} <small>Depth {placed.depth}, column {COLUMN_LETTERS[placed.col]}</small></h3>
        {arrival && <p>Whoever sails here gets {spoken(arrival)}.</p>}
        <ul className="eds-spaces">
          {zoneLines(state, placed).map((line) => (
            <li key={line.id} data-full={line.full || undefined}>
              <Symbol name={line.symbol} />
              <span><b>{line.title}</b> {line.text}</span>
              {line.owners.length > 0 && (
                <span className="eds-owners">{line.owners.map((seat, i) => <img key={i} src={DISC_ART[state.players[seat].faction]} alt={seat === me ? 'You' : state.players[seat].name} />)}</span>
              )}
            </li>
          ))}
        </ul>
        {links && <p>{links}</p>}
        {def.specialRule && <p className="eds-rule">{def.specialRule}</p>}
        {state.mission?.usedZones.includes(placed.zoneId) && <p className="eds-rule">The pink space for 3 points has been used from here.</p>}
      </div>
    </section>
  );
};
