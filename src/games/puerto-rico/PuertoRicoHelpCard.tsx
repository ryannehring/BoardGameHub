import React, { useState } from 'react';
import { Building2, Check, X } from 'lucide-react';
import { TableDialog } from '../../hub/TableDialog';
import { fit } from '../../hub/words';
import { Barrel, CoinIcon, Coins, FieldArt, paperOf, PointIcon, Points, RoleArt, Spots, tileName, Workers } from './components/PrBits';
import { BUILDING_COLUMNS, BUILDINGS, GOOD_INFO, GOODS_ORDER, ROLES, SETUP_BY_PLAYERS } from './data';
import { canTakeField, getActor, getBuildingCost, getUsedCitySpaces, mayTakeQuarry } from './puertoRicoEngine';
import { buildingLack, coins, fieldText, pickText, points, roleHint } from './tell';
import type { BuildingId, IslandTileKind, PuertoRicoState, RoleId } from './types';

/** Something on the table that somebody wants to know more about, or to take. */
export type CardTarget =
  | { kind: 'role'; id: RoleId }
  | { kind: 'building'; id: BuildingId }
  /** `index`: its place among the fields on offer. */
  | { kind: 'field'; tile: IslandTileKind; index?: number; offer?: boolean }
  | { kind: 'supply' }
  | { kind: 'mine' };

interface DialogProps { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }

export const PrDialog: React.FC<DialogProps> = ({ title, onClose, children, footer, wide }) => (
  <div className="tc-theme" data-theme="maritime">
    <TableDialog label={title} onDismiss={onClose} maxWidth={wide ? 760 : 480} className={`bgh-dialog tc-dialog pr-dialog${wide ? ' is-wide' : ''}`}>
      <header>
        <h2>{title}</h2>
        <button type="button" className="tc-close" onClick={onClose} aria-label={`Close: ${title}`}><X size={22} /></button>
      </header>
      {children}
      {footer && <footer>{footer}</footer>}
    </TableDialog>
  </div>
);

interface PrCardProps {
  target: CardTarget;
  state: PuertoRicoState;
  /** The player this device speaks to, or null. */
  seat: number | null;
  /** It is their turn. */
  mine: boolean;
  /** Who picked the role in this round. */
  picker: string | null;
  onRole: (id: RoleId) => void;
  onBuy: (id: BuildingId) => void;
  onTake: (choice: { kind: 'plantation'; displayIndex: number } | { kind: 'quarry' }) => void;
  onClose: () => void;
}

/** One card explained, with the button that takes it when that is possible now. */
export const PrCard: React.FC<PrCardProps> = ({ target, state, seat, mine, picker, onRole, onBuy, onTake, onClose }) => {
  const acting = mine && seat !== null && getActor(state) === seat;
  const go = (text: string, onClick: () => void) => <button type="button" className="is-go" onClick={onClick}><Check size={20} aria-hidden="true" /> {text}</button>;
  const back = <button type="button" onClick={onClose}>Close</button>;

  if (target.kind === 'role') {
    const { name, actionSummary } = ROLES[target.id];
    const free = state.availableRoles.includes(target.id);
    const extra = state.roleDoubloons[target.id];
    const hint = acting && free && state.phase === 'select_role' ? roleHint(state, seat, target.id) : null;
    return (
      <PrDialog title={name} onClose={onClose} footer={<>{back}{acting && free && state.phase === 'select_role' && go(`Pick the ${name}`, () => onRole(target.id))}</>}>
        <div className="pr-explain">
          <RoleArt id={target.id} />
          <div>
            <p>{actionSummary}</p>
            <p className="is-you">{pickText(target.id)}</p>
            {extra > 0 && <p><CoinIcon /> {coins(extra)} on the card {extra === 1 ? 'goes' : 'go'} to whoever picks it.</p>}
          </div>
        </div>
        {hint && <p className="pr-hint"><b>For you right now:</b> {hint}</p>}
        {!free && <p className="pr-hint">{picker ? `${picker} picked it in this round.` : 'Somebody picked it in this round.'}</p>}
      </PrDialog>
    );
  }

  if (target.kind === 'building') {
    const { name, effect, cost, vp, column, maxColonists, citySpaces } = BUILDINGS[target.id];
    const buying = acting && state.phase === 'builder';
    const lack = seat === null ? null : buildingLack(state, seat, target.id);
    const price = seat === null ? cost : getBuildingCost(state, seat, target.id);
    const left = state.buildingSupply[target.id] ?? 0;
    return (
      <PrDialog
        title={name} onClose={onClose}
        footer={<>{back}{buying && !lack && go(price > 0 ? `Buy it for ${coins(price)}` : 'Take it for free', () => onBuy(target.id))}</>}
      >
        <div className="pr-explain">
          <span className="pr-house is-big" data-paper={paperOf(target.id)}><strong style={fit(name)}>{name}</strong><em aria-hidden="true">{vp}</em><Spots room={maxColonists} /></span>
          <div>
            <p>{effect}</p>
            {!BUILDINGS[target.id].produces && <p>It only works with a worker in it.</p>}
          </div>
        </div>
        <ul className="pr-facts">
          <li><CoinIcon /> Costs {coins(cost)}{price < cost && `, for you ${price > 0 ? `only ${price}` : 'nothing'}`}</li>
          <li><PointIcon /> {points(vp)} at the end{citySpaces === 2 ? ', and the bonus' : ''}</li>
          <li>Quarries save up to {coins(column)}</li>
          <li>{left === 0 ? 'None left' : `${left} left`}{citySpaces === 2 ? ', needs 2 places' : ''}</li>
        </ul>
        {lack && (buying || lack.startsWith('You have this')) && <p className="pr-hint">{lack}</p>}
        {!buying && state.phase !== 'builder' && !lack?.startsWith('You have this') && <p className="pr-hint">Everybody can buy one when somebody picks the Builder.</p>}
      </PrDialog>
    );
  }

  if (target.kind === 'field') {
    const { tile, index, offer } = target;
    const choosing = acting && offer && state.phase === 'settler';
    const taking = choosing && canTakeField(state, seat);
    const shut = tile === 'quarry' && seat !== null && !mayTakeQuarry(state, seat);
    return (
      <PrDialog
        title={tile === 'quarry' ? 'Quarry' : `${tileName(tile)} field`} onClose={onClose}
        footer={<>{back}{taking && !shut && go(tile === 'quarry' ? 'Take the quarry' : 'Take this field', () => onTake(tile === 'quarry' ? { kind: 'quarry' } : { kind: 'plantation', displayIndex: index! }))}</>}
      >
        <div className="pr-explain">
          <span className="pr-field is-big"><FieldArt tile={tile} /></span>
          <div><p>{fieldText(tile)}</p></div>
        </div>
        {offer && tile === 'quarry' && shut && <p className="pr-hint">Only whoever picked the Settler may take a quarry, or a player with a worker in a Construction Hut.</p>}
        {choosing && state.players[seat].island.length >= 12 && <p className="pr-hint">Your island is full.</p>}
        {offer && state.phase !== 'settler' && <p className="pr-hint">Everybody takes a field when somebody picks the Settler.</p>}
      </PrDialog>
    );
  }

  if (target.kind === 'supply') {
    return (
      <PrDialog title="What is left" onClose={onClose} footer={back}>
        <p>When one of these runs out, or when a city is full, the game ends with that round.</p>
        <ul className="pr-facts is-list">
          <li><Points n={state.vpPool} /> points for loading ships</li>
          <li><Workers n={state.colonistSupply + state.colonistShip} /> workers, {state.colonistShip} of them on the worker ship</li>
        </ul>
        <p>These can run out too, but the game goes on.</p>
        <ul className="pr-facts is-list">
          <li><FieldArt tile="quarry" /> <b>{state.quarriesRemaining}</b> {state.quarriesRemaining === 1 ? 'quarry' : 'quarries'}</li>
          {GOODS_ORDER.map((g) => <li key={g}><Barrel good={g} /> <b>{state.goodsSupply[g]}</b> {GOOD_INFO[g].name.toLowerCase()}</li>)}
        </ul>
      </PrDialog>
    );
  }

  const player = state.players[seat ?? 0];
  const inCity = getUsedCitySpaces(player);
  return (
    <PrDialog title="What you have" onClose={onClose} footer={back}>
      <ul className="pr-facts is-list is-mine">
        <li><Coins n={player.doubloons} /> <span><b>Coins</b> pay for buildings. You get them from the Trader and from role cards.</span></li>
        <li><Points n={player.vpChips} /> <span><b>Points from shipping.</b> Your buildings are worth {points(player.buildings.reduce((sum, b) => sum + BUILDINGS[b.buildingId].vp, 0))} more.</span></li>
        <li><Workers n={player.sanJuanColonists} /> <span><b>Workers in town</b> have no place yet. You can put them somewhere when somebody picks the Mayor.</span></li>
        <li><Barrel good="corn" /> <span><b>Barrels</b> can be sold for coins, or shipped for points. After every shipping you keep only one, and more with a warehouse.</span></li>
        <li><Building2 size={22} aria-hidden="true" /> <span><b>Your city</b> has {inCity} of 12 places used. When one is full, the game ends with that round.</span></li>
      </ul>
    </PrDialog>
  );
};

const PAGES = ['The game', 'Roles', 'Buildings', 'Barrels'] as const;
const FACTORY = [0, 1, 2, 3, 5];

/** All the rules, in the words of the table. */
export const PuertoRicoRules: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [page, setPage] = useState<(typeof PAGES)[number]>('The game');
  return (
    <PrDialog title="All the rules" onClose={onClose} wide>
      <nav className="pr-pages" aria-label="Pages">
        {PAGES.map((p) => <button key={p} type="button" aria-current={p === page ? 'page' : undefined} onClick={() => setPage(p)}>{p}</button>)}
      </nav>
      <div className="pr-rules">
        {page === 'The game' && (
          <>
            <h3>What it is about</h3>
            <p>You have an island with fields and a city with buildings. Whoever has the most points at the end wins. Points come from barrels on ships and from buildings.</p>
            <h3>A round</h3>
            <p>The governor picks one role card, and then everybody does what it says, one after another. Then the next player picks another card. When everybody has had a pick, the round is over. With 2 players everybody picks 3 cards.</p>
            <p>Whoever picks a card acts first and gets an extra. A card can be picked once in a round. The cards nobody picked get 1 coin, for whoever picks them later. Then the next player is governor.</p>
            <h3>Workers</h3>
            <p>A field, a quarry or a building does nothing without a worker. Workers come with the Mayor. Then you may also move the ones you have. Whoever still has a free place must use it; the others wait in town.</p>
            <h3>The end</h3>
            <p>The game ends with the round in which one of these happens:</p>
            <ul>
              <li>There are not enough workers for the worker ship.</li>
              <li>The points for loading ships have run out.</li>
              <li>Somebody has filled all 12 places in their city.</li>
            </ul>
            <p>Then you count the points from ships, the points on your buildings, and the bonus of large buildings with a worker. After a tie, more coins and barrels win.</p>
          </>
        )}
        {page === 'Roles' && (
          <ul className="pr-rule-list">
            {([
              ['settler', 'Your island has 12 places, and one field is there from the start.'],
              ['mayor', 'The workers from the worker ship are given out one by one. Then a new ship comes: 1 worker for each free place in all the buildings, and at least 1 for each player.'],
              ['builder', 'You can have each building only once. Quarries with a worker save you coins.'],
              ['craftsman', 'The extra barrel must be a kind you have just harvested.'],
              ['trader', 'The trading house has 4 places and takes each kind only once. When it is full, it is emptied after the Trader.'],
              ['captain', 'If you can load, you must, again and again until nobody can. A ship takes only one kind, and a kind is only on one ship. If you start with an empty ship, it must be the one where most of it fits. Then full ships sail, and you keep only 1 barrel. The others spoil.'],
              ['prospector_1', 'Only with 2, 4 or 5 players. With 5 there are two of them.'],
            ] as const).map(([id, more]) => (
              <li key={id}><RoleArt id={id} /><div><h3>{ROLES[id].name}</h3><p>{ROLES[id].actionSummary} <b>{pickText(id)}</b> {more}</p></div></li>
            ))}
          </ul>
        )}
        {page === 'Buildings' && BUILDING_COLUMNS.map((ids, column) => (
          <section key={column}>
            <h3>Quarries save up to {coins(column + 1)} here</h3>
            <ul className="pr-rule-list">
              {ids.map((id) => {
                const { name, effect, cost, vp } = BUILDINGS[id];
                return <li key={id}><span className="pr-num"><CoinIcon /><b>{cost}</b></span><div><h4>{name} <span><PointIcon />{vp}</span></h4><p>{effect}</p></div></li>;
              })}
            </ul>
          </section>
        ))}
        {page === 'Barrels' && (
          <>
            <h3>What a field needs, and what a barrel sells for</h3>
            <ul className="pr-rule-list">
              {GOODS_ORDER.map((g) => <li key={g}><Barrel good={g} /><div><h4>{GOOD_INFO[g].name}</h4><p>{fieldText(g)}</p></div></li>)}
            </ul>
            <h3>Ships</h3>
            <p>Every barrel on a ship is worth 1 point, no matter which kind. {[3, 4, 5].map((n) => `With ${n} players there are ships for ${SETUP_BY_PLAYERS[n].shipCapacities.join(', ')}`).join('. ')}. With 2 players there are only two, for {SETUP_BY_PLAYERS[2].shipCapacities.join(' and ')}.</p>
            <h3>Factory</h3>
            <p>With a worker in it, it pays for different kinds in one harvest: {FACTORY.map((n, i) => `${i + 1} ${i === 0 ? 'kind' : 'kinds'} ${n === 0 ? 'nothing' : coins(n)}`).join(', ')}.</p>
          </>
        )}
      </div>
    </PrDialog>
  );
};
