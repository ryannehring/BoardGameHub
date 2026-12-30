import React from 'react';
import { BRASS_ASSETS } from '../assets';
import { marketNextBuyPrice } from '../data';
import type { BrassState, MarketTrack } from '../types';

const nextPrice = ({ cubes, maxCubes, overflowPrice }: MarketTrack): number => marketNextBuyPrice(cubes, maxCubes, overflowPrice);
export const coalPrice = (state: BrassState): number => nextPrice(state.coalMarket);
export const ironPrice = (state: BrassState): number => nextPrice(state.ironMarket);

const Tube: React.FC<{ kind: 'coal' | 'iron'; market: MarketTrack }> = ({ kind, market }) => {
  const { cubes, maxCubes, overflowPrice } = market;
  const tiers = maxCubes / 2;
  const now = nextPrice(market);
  return (
    <div className="bb-tube">
      <b>{kind === 'coal' ? 'Coal' : 'Iron'}</b>
      <span className="bb-tube-now">next: £{now}</span>
      <ol>
        <li data-now={cubes === 0 || undefined}><i>£{overflowPrice}</i><small>empty</small></li>
        {Array.from({ length: tiers }, (_, i) => tiers - i).map((price) => {
          const filled = Math.max(0, Math.min(2, cubes - (tiers - price) * 2));
          return (
            <li key={price} data-now={now === price || undefined}>
              <i>£{price}</i>
              {[0, 1].map((n) => <span key={n}>{n < filled && <img src={BRASS_ASSETS.tokens[kind]} alt="" draggable={false} />}</span>)}
            </li>
          );
        })}
      </ol>
    </div>
  );
};

/** What coal and iron cost where nobody has a mine or works. */
export const BrassMarkets: React.FC<{ state: BrassState }> = ({ state }) => (
  <div className="bb-tubes">
    <Tube kind="coal" market={state.coalMarket} />
    <Tube kind="iron" market={state.ironMarket} />
  </div>
);
