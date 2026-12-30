import React, { useState } from 'react';
import { Fuel, Package, RefreshCw, Trash2 } from 'lucide-react';
import { CGE_RULES, CARGO_CAP_LEVELS, FUEL_CAP_LEVELS, getDrillerCardDef, MILESTONE_BY_ID, UPGRADE_COSTS, UPGRADE_VPS } from './data';
import { Battery, DiggerImg, DrillerCard, OreImg, Points } from './DrillerArt';
import { Track, type Commands } from './DrillersDock';
import { amount, buyShopCard, calculateFinalScores, getActivePlayer, getAvailableBatteryTiles, getSalePrices, placeName, upgradeMechGauge } from './engine';
import { logText } from './tell';
import type { DrillerCardInstance, DrillerPlayer, DrillersState } from './types';

type Slot = DrillerCardInstance | null;
export interface Slots { basic: Slot[]; advanced: Slot[] }

/**
 * The cards keep their places in the shop. Where one was bought there is a gap until the next one comes, so that
 * nothing slides under a finger.
 */
export function useSlots(cards: readonly DrillerCardInstance[]): Slot[] {
  const [slots, setSlots] = useState<(string | null)[]>([]);
  const fresh = cards.map((c) => c.uid).filter((uid) => !slots.includes(uid));
  const next = slots.map((uid) => (cards.some((c) => c.uid === uid) ? uid : fresh.shift() ?? null)).concat(fresh);
  if (next.join() !== slots.join()) setSlots(next);
  return next.map((uid) => cards.find((c) => c.uid === uid) ?? null);
}

interface BuyProps {
  state: DrillersState;
  me: DrillerPlayer;
  card: DrillerCardInstance;
  tier: 'basic' | 'advanced';
  commands: Commands;
}

export const BuyButton: React.FC<BuyProps> = ({ state, me, card, tier, commands: { act, hint, open } }) => {
  const def = getDrillerCardDef(card.defId);
  const byDrone = state.phase === 'operations';
  const why = byDrone && me.dronesReady === 0 ? 'No drone is ready. They come back when you stop on the Surface.'
    : me.credits < def.cost ? `${def.name} costs ${amount(def.cost, 'credit')}. You have ${me.credits}.`
    : tier === 'advanced' && getAvailableBatteryTiles(me).length === 0 ? 'You need a battery. Most tunnels and every barrier come with one.' : null;
  return (
    <button
      type="button" className="dr-buy" aria-disabled={why !== null}
      onClick={() => (why ? hint(why) : tier === 'advanced' ? open({ kind: 'battery', uid: card.uid }) : act(`buy ${card.uid}`, (now) => buyShopCard(now, tier, card.uid, byDrone)))}
    >
      {byDrone ? 'By drone' : 'Buy'}<small>{amount(def.cost, 'credit')}{tier === 'advanced' && <> + <Battery /></>}</small>
    </button>
  );
};

interface ShopProps {
  state: DrillersState;
  me: DrillerPlayer | null;
  /** This player may buy right now: on the Surface, or by drone. */
  buying: boolean;
  slots: Slots;
  commands: Commands;
  /** Not given on a phone, where this button is below the page. */
  onSellAll?: () => void;
}

export const Shop: React.FC<ShopProps> = ({ state, me, buying, slots, commands, onSellAll }) => {
  const { act, hint, open } = commands;
  const shopping = buying && state.phase === 'surfacing' ? me : null;
  const batteries = me ? getAvailableBatteryTiles(me).length : 0;

  const upgrade = (kind: 'fuel' | 'cargo', title: string, level: number, caps: readonly number[]) => {
    const cost = UPGRADE_COSTS[level];
    const update = (now: DrillersState) => upgradeMechGauge(now, kind);
    const can = shopping !== null && update(state) !== state;
    return (
      <button type="button" aria-disabled={!can} onClick={() => (can ? act(`upgrade ${kind}`, update) : hint(cost === undefined ? 'It cannot get any bigger.' : `It costs ${amount(cost, 'credit')}. You have ${shopping!.credits}.`))}>
        {kind === 'fuel' ? <Fuel size={20} aria-hidden="true" /> : <Package size={20} aria-hidden="true" />}
        <b>{title}</b>
        <span>{cost === undefined ? `${caps[level]}, the biggest` : <>{caps[level]} → {caps[level + 1]} {kind === 'fuel' ? 'fuel' : 'ore'} <Points n={UPGRADE_VPS[level + 1] - UPGRADE_VPS[level]} /></>}</span>
        {cost !== undefined && <small>{amount(cost, 'credit')}</small>}
      </button>
    );
  };

  const row = (tier: 'basic' | 'advanced') => (
    <section>
      <h3>{tier === 'basic' ? 'Basic cards' : 'Advanced cards'}{tier === 'advanced' && <small>{batteries === 0 ? 'Each one needs a battery.' : <>You have {batteries} <Battery /></>}</small>}</h3>
      <ul className="dr-cards">
        {slots[tier].map((card, i) => {
          if (!card) return <li key={i} className="dr-gap">The next one comes after this turn.</li>;
          const def = getDrillerCardDef(card.defId);
          return (
            <li key={i}>
              <DrillerCard key={card.uid} def={def} full onRead={() => open({ kind: 'card', defId: def.id, uid: card.uid, from: tier })}>
                {buying && me ? <BuyButton state={state} me={me} card={card} tier={tier} commands={commands} /> : <span className="dr-price">{amount(def.cost, 'credit')}{tier === 'advanced' && <> + <Battery /></>}</span>}
              </DrillerCard>
            </li>
          );
        })}
      </ul>
    </section>
  );

  return (
    <div className="dr-shop">
      {shopping && (
        <>
          {onSellAll && shopping.cargo.length > 0 && <SellAll me={shopping} onSell={onSellAll} />}
          <div className="dr-offers">
            {upgrade('fuel', 'Bigger tank', shopping.fuelCapLevel, FUEL_CAP_LEVELS)}
            {upgrade('cargo', 'Bigger storage', shopping.cargoCapLevel, CARGO_CAP_LEVELS)}
            <RemoveOffer state={state} me={shopping} commands={commands} />
            <button type="button" aria-disabled={!shopping.shopRefreshReady} onClick={() => (shopping.shopRefreshReady ? open({ kind: 'refresh' }) : hint('You can do this once a game.'))}>
              <RefreshCw size={20} aria-hidden="true" />
              <b>New cards</b>
              <span>in one of the shops</span>
              <small>{shopping.shopRefreshReady ? 'free, once a game' : 'used'}</small>
            </button>
          </div>
        </>
      )}
      {buying && !shopping && me && <p>{me.dronesReady > 0 ? `You have ${amount(me.credits, 'credit')} and ${me.dronesReady} ${me.dronesReady === 1 ? 'drone' : 'drones'}: each one brings you a card right here.` : 'No drone is ready. They come back when you stop on the Surface.'}</p>}
      {row('basic')}
      {row('advanced')}
    </div>
  );
};

/** The first thing to do on the Surface. */
export const SellAll: React.FC<{ me: DrillerPlayer; onSell: () => void }> = ({ me, onSell }) => (
  <button type="button" className="dr-sell is-go" onClick={onSell}>
    <span>{me.cargo.map((m, i) => <OreImg key={i} mineral={m} size={22} />)}</span>
    <b>Sell {me.cargo.length === 1 ? 'your ore' : `all ${me.cargo.length}`}: +{amount(getSalePrices(me, me.cargo).reduce((a, b) => a + b, 0), 'credit')}</b>
  </button>
);

const RemoveOffer: React.FC<{ state: DrillersState; me: DrillerPlayer; commands: Commands }> = ({ state: { pool }, me, commands: { hint, open } }) => {
  const free = pool.repairs > 0;
  const cost = CGE_RULES.surfacePaidRepairCost;
  const why = free ? null : pool.surfaceRepairedPaid ? 'You can pay for this once each time you are up here.' : me.credits < cost ? `It costs ${amount(cost, 'credit')}. You have ${me.credits}.` : null;
  return (
    <button type="button" aria-disabled={why !== null} onClick={() => (why ? hint(why) : open({ kind: 'remove' }))}>
      <Trash2 size={20} aria-hidden="true" />
      <b>Remove a card</b>
      <span>from your deck, for good</span>
      <small>{free ? 'free' : pool.surfaceRepairedPaid ? 'done' : amount(cost, 'credit')}</small>
    </button>
  );
};

interface PlayersProps {
  state: DrillersState;
  nameOf: (player: DrillerPlayer) => string;
  onLook: (player: DrillerPlayer) => void;
  /** The match is over, but nobody knows yet who has won. */
  secret: boolean;
}

/** Where everybody is, how full the tracks are, and who was first. */
export const Players: React.FC<PlayersProps> = ({ state, nameOf, onLook, secret }) => {
  const scores = secret ? [] : calculateFinalScores(state);
  const active = getActivePlayer(state);
  return (
    <div className="dr-players">
      {state.players.map((p) => {
        const score = scores.find((s) => s.playerId === p.id);
        const points = score && amount(score.totalVP, 'point').replace('-', '−');
        return (
          <article key={p.id} style={{ '--c': p.color } as React.CSSProperties} data-active={(p === active && !state.finished) || undefined}>
            <header>
              <DiggerImg mechId={p.mechId} robot={p.isCorpBot} size={40} />
              <div>
                <strong>{nameOf(p)}</strong>
                <span>{p.floor === 0 ? 'On the Surface' : `On ${placeName(p.floor)}`}{!p.isCorpBot && ` · ${amount(p.credits, 'credit')}`}{p.cargo.length > 0 && ` · ${p.cargo.length} ore`}</span>
              </div>
              <button type="button" className="dr-chip" onClick={() => onLook(p)} aria-label={`Look at the digger of ${p.name}`}>Look</button>
            </header>
            <Track state={state} player={p} />
            {points && <p>{state.finished ? '' : 'If the mine closed now: '}<b>{points}</b></p>}
          </article>
        );
      })}
      <section>
        <h3>First on the track</h3>
        <ul className="dr-goals">
          {state.milestones.map(({ id, claimedByPlayerId }) => {
            const { progressThreshold, vp, otherPlayersCredits } = MILESTONE_BY_ID[id];
            const by = state.players.find((p) => p.id === claimedByPlayerId);
            return (
              <li key={id} data-claimed={by ? '' : undefined} style={by && ({ '--c': by.color } as React.CSSProperties)}>
                <span>{progressThreshold} places</span> <Points n={vp} /> <small>{by ? nameOf(by) : `the others get ${amount(otherPlayersCredits, 'credit')}`}</small>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
};

/** What happened, turn by turn. The newest is on top. */
export const Log: React.FC<{ state: DrillersState; youId: string | null }> = ({ state: { log }, youId }) => (
  <ol className="dr-log">
    {log.map((entry, i) => (
      <li key={entry.id} data-big={entry.moment ? '' : undefined}>
        {log[i - 1]?.turn !== entry.turn && <h3>Turn {entry.turn}</h3>}
        {logText(entry, youId)}
      </li>
    ))}
  </ol>
);
