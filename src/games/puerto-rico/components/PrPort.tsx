import React, { useRef } from 'react';
import { GOODS_ORDER, GOOD_INFO, PR_ASSETS } from '../data';
import { PR_CUTOUT_ASSETS } from '../prCutoutAssets';
import { canTakeField, getLegalShipments, getSellableGoods, getTradePrice, mayTakeQuarry } from '../puertoRicoEngine';
import { an, coins, goodWord, points, tileWord, workers } from '../tell';
import type { CargoShip, GoodType, PrEvent, PuertoRicoState } from '../types';
import { Barrel, CoinIcon, FieldArt, tileName, usePieces } from './PrBits';

/** The printed cards have two cells in a row, and an odd one in the middle below. In parts of what is shown of the card. */
function cell(capacity: number, i: number): React.CSSProperties {
  const rows = Math.ceil(capacity / 2);
  const alone = i === capacity - 1 && capacity % 2 === 1;
  return { left: `${alone ? 49.6 : i % 2 === 0 ? 34.4 : 64.8}%`, top: `${((210.5 - rows * 39.5 + 79 * Math.floor(i / 2)) / 342) * 100}%` };
}

/** Whose barrels came last, so that they travel from there. */
function lastFrom(state: PuertoRicoState, kind: 'ship' | 'sell'): string | undefined {
  const last = [...(state.events ?? [])].reverse().find((e): e is Extract<PrEvent, { kind: 'ship' | 'sell' }> => e.kind === kind);
  return last && `player-${state.players[last.player].id}`;
}

const shipText = ({ capacity, count, good }: CargoShip): string => (
  !good ? 'Empty: takes any one kind' : count === capacity ? `Full of ${goodWord(good)}. It sails soon.` : `${count} ${goodWord(good)}, room for ${capacity - count} more`
);

interface PrPortProps {
  state: PuertoRicoState;
  /** The player who loads or sells now on this device, or null. */
  seat: number | null;
  /** On a phone what is needed now comes first. */
  tradeFirst: boolean;
  onShip: (good: GoodType, target: string) => void;
  onSell: (good: GoodType) => void;
  shipTip?: React.ReactNode;
  tradeTip?: React.ReactNode;
}

/** Ships, trading house, and the ship that brings workers. */
export const PrPort: React.FC<PrPortProps> = ({ state, seat, tradeFirst, onShip, onSell, shipTip, tradeTip }) => {
  const root = useRef<HTMLDivElement>(null);
  usePieces(root, `${state.seed}`);
  const loads = seat !== null && state.phase === 'captain' && !state.captainMeta?.inStorageSubphase ? getLegalShipments(state, seat) : [];
  const own = loads.filter((l) => l.target === 'wharf');
  const sells = seat !== null && state.phase === 'trader' ? getSellableGoods(state, seat) : [];
  const shipFrom = lastFrom(state, 'ship');
  const sellFrom = lastFrom(state, 'sell');
  return (
    <div className="pr-port" ref={root} data-first={tradeFirst ? 'trade' : undefined}>
      <section className="pr-ships">
        <h3>Ships <small>1 point for each barrel you load</small></h3>
        <ul>
          {state.cargoShips.map((ship) => {
            const here = loads.filter((l) => l.target === ship.id);
            return (
              <li key={ship.id} data-can={here.length > 0 || undefined}>
                <div className="pr-ship-card" style={{ backgroundImage: `url(${ship.imageUrl})` }} aria-hidden="true">
                  {ship.good && Array.from({ length: ship.count }, (_, i) => (
                    <img key={i} src={PR_CUTOUT_ASSETS.barrels[ship.good!]} alt="" style={cell(ship.capacity, i)} data-glide={`${ship.id}-${ship.good}-${i}`} data-glide-from={shipFrom} />
                  ))}
                </div>
                <div>
                  <strong>Ship for {ship.capacity}</strong>
                  <p>{shipText(ship)}</p>
                  {here.map((l) => (
                    <button key={l.good} type="button" className="pr-btn is-go" onClick={() => onShip(l.good, ship.id)}>Load {l.quantity} {goodWord(l.good)} (+{l.vpEarned})</button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
        {own.length > 0 && (
          <div className="pr-wharf">
            <strong>Your Wharf</strong>
            <p>Your own ship takes all your barrels of one kind, once in this round.</p>
            <div>{own.map((l) => <button key={l.good} type="button" className="pr-btn is-go" onClick={() => onShip(l.good, 'wharf')}>Ship {l.quantity} {goodWord(l.good)} (+{l.vpEarned})</button>)}</div>
          </div>
        )}
        {shipTip}
      </section>

      <section className="pr-trade">
        <h3>Trading house <small>4 places, each kind only once</small></h3>
        <div className="pr-slots">
          {Array.from({ length: 4 }, (_, i) => (
            <span key={i}>{state.tradingHouse[i] && <span data-glide={`house-${i}`} data-glide-from={sellFrom}><Barrel good={state.tradingHouse[i]} /></span>}</span>
          ))}
        </div>
        {sells.length > 0
          ? <div className="pr-sells">{sells.map((g) => <button key={g} type="button" className="pr-btn is-go" onClick={() => onSell(g)}>Sell 1 {goodWord(g)} for {coins(getTradePrice(state, seat!, g))}</button>)}</div>
          : <ul className="pr-prices" aria-label="What it pays">{GOODS_ORDER.map((g) => <li key={g}><Barrel good={g} />{GOOD_INFO[g].name} <CoinIcon /><b>{GOOD_INFO[g].tradeValue}</b></li>)}</ul>}
        {tradeTip}
      </section>

      <section className="pr-worker-ship">
        <h3>Worker ship</h3>
        <div>
          <i style={{ backgroundImage: `url(${PR_ASSETS.colonistShipCard})` }} aria-hidden="true" />
          {state.phase === 'mayor' && state.colonistShip === 0
            ? <p>The workers have gone ashore. New ones come after the Mayor.</p>
            : <p><b>{workers(state.colonistShip)}</b> for the next Mayor. {state.colonistSupply > 0 ? `${state.colonistSupply} more will come later.` : 'No more will come after these.'}</p>}
        </div>
      </section>
    </div>
  );
};

interface PrFieldsProps {
  state: PuertoRicoState;
  /** The player who takes one now on this device, or null. */
  seat: number | null;
  /** `index` is the place of a field in the row. A quarry has none. */
  onOpen: (tile: GoodType | 'quarry', index?: number) => void;
  tip?: React.ReactNode;
}

/** What the Settler can take. */
export const PrFields: React.FC<PrFieldsProps> = ({ state, seat, onOpen, tip }) => {
  const takes = seat !== null && canTakeField(state, seat);
  const quarry = takes && mayTakeQuarry(state, seat);
  const drawn = seat !== null && state.settlerMeta?.haciendaUsedBy.includes(seat) ? state.players[seat].island.at(-1)?.kind : undefined;
  return (
    <section className="pr-fields" data-glide-spot="fields">
      {drawn && <p className="pr-drawn"><FieldArt tile={drawn} /> <span>The surprise is {an(tileWord(drawn))}. {takes ? 'Now take one more.' : 'That was the last free place.'}</span></p>}
      <h3>Fields on offer <small>{state.phase === 'settler' ? 'New ones come after the Settler' : 'For the next Settler'}</small></h3>
      <ul>
        {state.faceUpPlantations.map((tile, i) => (
          <li key={i}><button type="button" className="pr-field" data-takes={takes || undefined} data-shut={(seat !== null && !takes) || undefined} onClick={() => onOpen(tile, i)}><FieldArt tile={tile} /><strong>{tileName(tile)}</strong></button></li>
        ))}
        {state.quarriesRemaining > 0 && (
          <li><button type="button" className="pr-field" data-takes={quarry || undefined} data-shut={(seat !== null && !quarry) || undefined} onClick={() => onOpen('quarry')}><FieldArt tile="quarry" /><strong>Quarry</strong><em>{state.quarriesRemaining} left</em></button></li>
        )}
      </ul>
      {tip}
    </section>
  );
};
