import React from 'react';
import { BUILDING_COLUMNS, BUILDINGS } from '../data';
import { canBuildBuilding, getBuildingCost, hasBuilding } from '../puertoRicoEngine';
import { coins } from '../tell';
import type { BuildingId, PuertoRicoState } from '../types';
import { CoinIcon, paperOf, PointIcon, Spots } from './PrBits';

interface PrMarketProps {
  state: PuertoRicoState;
  /** Whose prices these are: with quarries and the Builder a building costs less. */
  seat: number | null;
  /** This player buys one now. */
  buying: boolean;
  onOpen: (id: BuildingId) => void;
  tip?: React.ReactNode;
}

/** All buildings, with what they do. */
export const PrMarket: React.FC<PrMarketProps> = ({ state, seat, buying, onOpen, tip }) => (
  <>
    {tip}
    <div className="pr-market" data-buying={buying || undefined}>
      {BUILDING_COLUMNS.map((ids, column) => (
        <section key={column} aria-label={`Buildings, group ${column + 1}`}>
          <h3>Quarries save up to {coins(column + 1)}</h3>
          <ul>
            {ids.map((id) => {
              const { name, effect, cost, vp, maxColonists } = BUILDINGS[id];
              const price = seat === null ? cost : getBuildingCost(state, seat, id);
              const left = state.buildingSupply[id] ?? 0;
              const owned = seat !== null && hasBuilding(state.players[seat], id);
              return (
                <li key={id}>
                  <button
                    type="button" className="pr-offer" data-paper={paperOf(id)} data-out={owned ? 'yours' : left === 0 ? 'gone' : undefined}
                    data-can={(buying && canBuildBuilding(state, seat!, id)) || undefined} onClick={() => onOpen(id)}
                  >
                    <span className="pr-price-box" title={price < cost ? `Costs ${coins(cost)} without your savings` : undefined}>
                      <span className="pr-price"><CoinIcon /><b>{price}</b></span>
                      {price < cost && <s className="pr-price-old" aria-label={`was ${coins(cost)}`}>{cost}</s>}
                    </span>
                    <span className="pr-offer-text">
                      <strong>{name} <Spots room={maxColonists} /></strong>
                      <small>{effect}</small>
                    </span>
                    <span className="pr-worth">
                      <span><PointIcon />{vp}</span>
                      <small>{owned ? 'Yours' : left === 0 ? 'None left' : `${left} left`}</small>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  </>
);
