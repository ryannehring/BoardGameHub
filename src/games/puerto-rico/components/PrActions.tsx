import React, { useState } from 'react';
import { ArrowRight, Check, Users } from 'lucide-react';
import { ALL_BUILDING_IDS, GOODS_ORDER } from '../data';
import { bestStorage, canBuildBuilding, canDrawHacienda, canPassOptionalWharf, canTakeField, getSellableGoods, getWarehouseCapacity, getWorkersToPlace } from '../puertoRicoEngine';
import { goodWord, storageText } from '../tell';
import type { GoodType, PuertoRicoPlayer, PuertoRicoState } from '../types';
import { Barrel } from './PrBits';

/** The part of the table where something has to be done now. */
export type Place = 'roles' | 'market' | 'port' | 'fields' | 'estate';

export function placeOf({ phase, captainMeta }: PuertoRicoState): Place | null {
  switch (phase) {
    case 'select_role': return 'roles';
    case 'settler': return 'fields';
    case 'mayor': return 'estate';
    case 'builder': return 'market';
    case 'trader': return 'port';
    case 'captain': return captainMeta?.inStorageSubphase ? null : 'port';
    default: return null;
  }
}

export const PLACE_NAME: Record<Place, string> = { roles: 'the role cards', market: 'the buildings', port: 'the ships', fields: 'the fields', estate: 'your island' };

/** After the ships one barrel stays, and more with a warehouse. The best choice is made already. */
const Storage: React.FC<{ player: PuertoRicoPlayer; onKeep: (warehouse: GoodType[], single: GoodType | null) => void }> = ({ player, onKeep }) => {
  const [{ warehouse, single }, setChoice] = useState(() => bestStorage(player));
  const room = getWarehouseCapacity(player);
  const owned = GOODS_ORDER.filter((g) => player.goods[g] > 0);
  const chip = (good: GoodType, on: boolean, text: string, onClick: () => void) => (
    <button key={good} type="button" className="pr-chip" aria-pressed={on} onClick={onClick}><Barrel good={good} />{text}</button>
  );
  const put = (good: GoodType) => {
    const next = warehouse.includes(good) ? warehouse.filter((g) => g !== good) : [...warehouse, good].slice(-room);
    const others = owned.filter((g) => !next.includes(g));
    setChoice({ warehouse: next, single: single && others.includes(single) ? single : others.at(-1) ?? null });
  };
  return (
    <div className="pr-store">
      {room > 0 && (
        <div role="group" aria-label="In your warehouse">
          <p>Your warehouse keeps all barrels of {room === 1 ? 'one kind' : `${room} kinds`}:</p>
          <div>{owned.map((g) => chip(g, warehouse.includes(g), `${player.goods[g]} ${goodWord(g)}`, () => put(g)))}</div>
        </div>
      )}
      {owned.some((g) => !warehouse.includes(g)) && (
        <div role="group" aria-label="One barrel">
          <p>{room > 0 ? 'And you keep 1 more barrel:' : 'You keep 1 barrel. The others spoil:'}</p>
          <div>{owned.filter((g) => !warehouse.includes(g)).map((g) => chip(g, single === g, `1 ${goodWord(g)}`, () => setChoice({ warehouse, single: g })))}</div>
        </div>
      )}
      <button type="button" className="pr-btn is-go" onClick={() => onKeep(warehouse, single)}><Check size={18} /> {storageText(player, { warehouse, single })}</button>
    </div>
  );
};

export interface PrMoves {
  draw: () => void;
  placeAll: () => void;
  confirmWorkers: () => void;
  bonus: (good: GoodType) => void;
  keep: (warehouse: GoodType[], single: GoodType | null) => void;
  /** Goes on without a field, a building, a sale or the Wharf. */
  pass: () => void;
}

interface PrActionsProps {
  state: PuertoRicoState;
  /** The player who has to do something now, on this device. */
  seat: number;
  /** Where that is, if it is not in sight. */
  away: Place | null;
  onGo: (place: Place) => void;
  moves: PrMoves;
}

/** What can be done right now, always in the same place. */
export const PrActions: React.FC<PrActionsProps> = ({ state, seat, away, onGo, moves }) => {
  const player = state.players[seat];
  const go = away === null ? null : (
    <button key="go" type="button" className="pr-btn is-go" onClick={() => onGo(away)}>Go to {away === 'port' && state.phase === 'trader' ? 'the trading house' : PLACE_NAME[away]} <ArrowRight size={18} /></button>
  );
  /** Going on without it is offered next to what would be given up, and from anywhere when there is nothing. */
  const pass = (some: boolean, text: string) => <button key={some ? 'pass' : 'go-on'} type="button" className={some ? 'pr-btn' : 'pr-btn is-go'} onClick={moves.pass}>{some ? text : 'Go on'}</button>;
  switch (state.phase) {
    case 'settler': {
      const some = canTakeField(state, seat);
      if (some && go) return <div className="pr-actions">{go}</div>;
      const draws = canDrawHacienda(state, seat);
      return <div className="pr-actions">{draws && <button key="draw" type="button" className="pr-btn is-go" onClick={moves.draw}>Draw a surprise field</button>}{pass(some || draws, 'Take no field')}</div>;
    }
    case 'mayor': {
      const open = getWorkersToPlace(player);
      return (
        <div className="pr-actions">
          {go ?? (open > 0
            ? <button key="place" type="button" className="pr-btn" onClick={moves.placeAll}><Users size={18} /> Place {open === 1 ? 'it' : 'them'} for me</button>
            : <button key="confirm" type="button" className="pr-btn is-go" onClick={moves.confirmWorkers}><Check size={18} /> Confirm</button>)}
        </div>
      );
    }
    case 'builder': {
      const some = ALL_BUILDING_IDS.some((id) => canBuildBuilding(state, seat, id));
      return <div className="pr-actions">{some && go ? go : pass(some, 'Build nothing')}</div>;
    }
    case 'trader': {
      const some = getSellableGoods(state, seat).length > 0;
      return <div className="pr-actions">{some && go ? go : pass(some, 'Sell nothing')}</div>;
    }
    case 'craftsman': {
      const kinds = (state.craftsmanMeta?.producedByPlayer[seat] ?? []).filter((g) => state.goodsSupply[g] > 0);
      return (
        <div className="pr-actions">
          {kinds.map((g) => <button key={g} type="button" className={kinds.length === 1 ? 'pr-btn is-go' : 'pr-chip'} onClick={() => moves.bonus(g)}><Barrel good={g} /> Take 1 {goodWord(g)}</button>)}
        </div>
      );
    }
    case 'captain':
      if (state.captainMeta?.inStorageSubphase) return <Storage key={player.id} player={player} onKeep={moves.keep} />;
      if (!go && canPassOptionalWharf(state, seat)) return <div className="pr-actions">{pass(true, 'Do not use the Wharf')}</div>;
  }
  return go && <div className="pr-actions">{go}</div>;
};
