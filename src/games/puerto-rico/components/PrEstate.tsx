import React, { useRef } from 'react';
import { ArrowLeft, Info } from 'lucide-react';
import { fit } from '../../../hub/words';
import { BUILDINGS } from '../data';
import { PR_CUTOUT_ASSETS } from '../prCutoutAssets';
import { getUsedCitySpaces } from '../puertoRicoEngine';
import { forecastText, idleHints } from '../tell';
import type { BuildingId, IslandTileKind, PlacedBuilding, PlacedIslandTile, PuertoRicoState } from '../types';
import { Barrels, Coins, FieldArt, paperOf, Points, Spots, tileName, usePieces, Workers } from './PrBits';

const PLACES = 12;
/** The rest would only be in the way of what has to be read. */
const MOST_HINTS = 3;

interface PrEstateProps {
  state: PuertoRicoState;
  seat: number;
  title: string;
  /** The board of whoever looks at it: with hints, which would not be polite on other boards. */
  own: boolean;
  /** This player puts workers on it now: a tap adds one, or takes them back. */
  placing: boolean;
  /** A phone shows how many places are free, and not every single one. */
  compact: boolean;
  points: number;
  onBuilding: (id: BuildingId) => void;
  onField: (tile: IslandTileKind) => void;
  onWorker: (at: { building: PlacedBuilding; delta?: 1 | -1 } | { field: PlacedIslandTile }) => void;
  /** Back from somebody else's board. */
  onHome?: () => void;
  tip?: React.ReactNode;
}

/** One player's city and island. */
export const PrEstate: React.FC<PrEstateProps> = ({ state, seat, title, own, placing, compact, points, onBuilding, onField, onWorker, onHome, tip }) => {
  const root = useRef<HTMLDivElement>(null);
  const player = state.players[seat];
  usePieces(root, `${state.seed}-${player.id}`);
  const town = `town-${player.id}`;
  const inCity = getUsedCitySpaces(player);
  const inTown = player.sanJuanColonists;
  const hints = own ? idleHints(player) : [];
  const lacks = hints.length > 0 && <ul className="pr-lacks">{hints.slice(0, MOST_HINTS).map((hint) => <li key={hint}>{hint}</li>)}</ul>;
  const free = (used: number, what: string) => (compact
    ? used < PLACES && !placing && <div className="pr-free is-rest">{used === 0 ? `${PLACES} free places` : `${PLACES - used} more ${what}`}</div>
    : Array.from({ length: PLACES - used }, (_, i) => <div key={i} className="pr-free" aria-hidden="true" />));

  return (
    <div className="pr-estate" data-placing={placing || undefined}>
      <header>
        <div className="pr-estate-head">
          <h2>{title}</h2>
          {inTown > 0 && <span className="pr-town" data-glide-spot={town}><Workers n={inTown} text=" in town" /></span>}
          {onHome && <button type="button" className="pr-btn" onClick={onHome}><ArrowLeft size={17} /> Back to your island</button>}
        </div>
        {/* On a laptop, and for the player on this phone, these numbers are in sight already. */}
        {compact && !own && (
          <div className="pr-estate-has">
            <Coins n={player.doubloons} live key={`c-${player.id}`} />
            <Points n={points} live key={`p-${player.id}`} />
            <Barrels goods={player.goods} live key={`b-${player.id}`} />
          </div>
        )}
        <p>Next harvest: <b>{forecastText(player)}</b></p>
        {!compact && lacks}
      </header>
      {!compact && tip}

      <div className="pr-boards" ref={root}>
        {(!compact || !placing || player.buildings.length > 0) && (
        <section className="pr-city" aria-label={`City, ${inCity} of ${PLACES} places used`}>
          <h3>City <small>{placing ? 'Tap to add or take back a worker' : `${inCity} of ${PLACES} places used`}</small></h3>
          <div>
            {player.buildings.map((b) => {
              const { name, maxColonists, citySpaces, vp } = BUILDINGS[b.buildingId];
              return (
                <div key={b.uid} className="pr-tile" data-wide={citySpaces === 2 || undefined}>
                  <button
                    type="button" className="pr-house" data-paper={paperOf(b.buildingId)} data-idle={b.colonists === 0 || undefined} data-takes={(placing && inTown > 0 && b.colonists < maxColonists) || undefined}
                    data-glide={b.uid} data-glide-from="market" onClick={() => (placing ? onWorker({ building: b }) : onBuilding(b.buildingId))}
                    aria-label={`${name}, ${b.colonists} of ${maxColonists} workers`}
                  >
                    <strong style={fit(name)}>{name}</strong>
                    {!placing && <em aria-hidden="true">{vp}</em>}
                  </button>
                  <Spots room={maxColonists} workers={b.colonists} piece={b.uid} from={town} onRemove={placing && maxColonists > 1 && b.colonists > 0 ? () => onWorker({ building: b, delta: -1 }) : undefined} />
                  {placing && <button type="button" className="pr-info" onClick={() => onBuilding(b.buildingId)} aria-label={`What does the ${name} do?`}><Info size={18} /></button>}
                </div>
              );
            })}
            {free(inCity, 'free')}
          </div>
        </section>
        )}
        <section className="pr-land" aria-label={`Island, ${player.island.length} of ${PLACES} places used`}>
          <h3>Fields {placing ? compact && player.buildings.length === 0 && <small>Tap to add or take back a worker</small> : <small>{player.island.length} of {PLACES} places used</small>}</h3>
          <div>
            {player.island.map((t) => (
              <div key={t.uid} className="pr-tile">
                <button
                  type="button" className="pr-field" data-idle={t.colonists === 0 || undefined} data-takes={(placing && inTown > 0 && t.colonists === 0) || undefined}
                  data-glide={t.uid} data-glide-from="fields" onClick={() => (placing ? onWorker({ field: t }) : onField(t.kind))}
                  aria-label={`${t.kind === 'quarry' ? 'Quarry' : `${tileName(t.kind)} field`}, ${t.colonists > 0 ? 'with a worker' : 'without a worker'}`}
                >
                  <FieldArt tile={t.kind} />
                  <strong>{tileName(t.kind)}</strong>
                </button>
                {t.colonists > 0 && <img className="pr-hand" src={PR_CUTOUT_ASSETS.colonist} alt="" data-glide={`${t.uid}-w`} data-glide-from={town} />}
              </div>
            ))}
            {free(player.island.length, 'free')}
          </div>
        </section>
      </div>
      {compact && <>{tip}{lacks}</>}
    </div>
  );
};
