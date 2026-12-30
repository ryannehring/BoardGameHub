import React, { useRef } from 'react';
import { useGlide } from '../../hub/useGlide';
import { EV_ASSETS, RESOURCE_LABEL, RESOURCE_LIST } from './assets';
import type { Target } from './EverdellSheets';
import { CardTile, CityTile, WorkerShape } from './pieces';
import { canPlayCard, CITY_LIMIT, citySpacesUsed, defOf, freePlayBlocked, HAND_LIMIT, hasCardInCity, hasRoom, isRedPlace, missingFor, nameOf, scoreOf, totalResources } from './rules';
import { whyNotThere } from './telling';
import { EVERDELL_CARD_MAP } from './data';
import type { CityCard, EverdellPlayer, EverdellState, PlaceRef, ResourceBag, Season } from './types';

/** What the board, the cities and the hand have in common, on every screen. */
export interface ViewProps {
  state: EverdellState;
  /** Null for somebody who only watches. */
  me: EverdellPlayer | null;
  /** This player may do something now. */
  mine: boolean;
  /** Something covers the table: pieces wait until everybody can see them move. */
  hold: boolean;
  onOpen: (target: Target) => void;
}

export const SEASON_NAME: Record<Season, string> = { winter: 'Winter', spring: 'Spring', summer: 'Summer', autumn: 'Autumn', finished: 'Finished' };

/** What a player has: season, workers, resources and points so far. */
export const MyThings: React.FC<{ state: EverdellState; me: EverdellPlayer }> = ({ state, me }) => (
  <div className="ev-mine">
    <span className="ev-season" data-season={me.season}>{SEASON_NAME[me.season]}</span>
    {me.season !== 'finished' && (
      <span className="ev-pips" data-glide-spot={`home:${me.id}`} role="img" aria-label={`${me.availableWorkers} of ${me.totalWorkers} workers at home`} title="Your workers at home">
        {Array.from({ length: me.totalWorkers }, (_, i) => <i key={i} data-out={i >= me.availableWorkers || undefined}><WorkerShape player={me} /></i>)}
      </span>
    )}
    <span className="ev-res">
      {RESOURCE_LIST.map((r) => (
        <span key={r} title={RESOURCE_LABEL[r]}><img src={EV_ASSETS.tokens[r]} alt={RESOURCE_LABEL[r]} /><b key={me.resources[r]}>{me.resources[r]}</b></span>
      ))}
    </span>
    <span className="ev-points" title="Your points so far"><img src={EV_ASSETS.tokens.vp} alt="Points so far" /><b>{scoreOf(state, me).total}</b></span>
  </div>
);

interface Offer { ok: boolean; free: boolean; note: string; goods?: Partial<ResourceBag> }

/** Under a card that is on offer: what it costs, or what is missing. */
export function offerOf(state: EverdellState, me: EverdellPlayer | null, source: 'hand' | 'meadow', index: number): Offer {
  const defId = (source === 'hand' ? me?.hand : state.meadow)?.[index];
  const def = defId ? EVERDELL_CARD_MAP[defId] : undefined;
  if (!def) return { ok: false, free: false, note: '' };
  const price: Offer = { ok: false, free: false, ...(totalResources(def.cost) ? { note: 'Costs', goods: def.cost } : { note: 'Costs nothing' }) };
  if (!me) return price;
  if (me.season === 'finished') return { ok: false, free: false, note: '' };
  const { ok, ways } = canPlayCard(state, me, source, index);
  if (ways.some((w) => w.via === 'free')) return { ok, free: true, note: 'Free for you' };
  // Not free, even if nothing is paid: a card of the city is needed for it.
  if (ok) return ways.some((w) => w.via === 'price') ? { ...price, ok, free: !price.goods } : { ok, free: false, note: `With your ${nameOf(ways[0].helper!)}` };
  // What no resources would change comes first: nobody should save up for nothing.
  if (def.unique && hasCardInCity(me, def.id)) return { ok, free: false, note: 'You have it already' };
  if (freePlayBlocked(state, me, def)) return { ok, free: false, note: hasRoom(me, def.id) ? 'Not possible now' : 'Your city is full' };
  return { ok, free: false, note: 'Missing', goods: missingFor(me.resources, def.cost) };
}

export const CityGrid: React.FC<ViewProps & { owner: EverdellPlayer }> = ({ state, me, mine, hold, owner, onOpen }) => {
  const grid = useRef<HTMLDivElement>(null);
  useGlide(grid, `${state.seed}:${owner.id}`, { hold });
  const canGo = (card: CityCard) => {
    const place: PlaceRef = { zone: 'city', ownerId: owner.id, cardUid: card.uid };
    return isRedPlace(card.defId) && (owner === me || Boolean(defOf(card)?.openDestination)) && !whyNotThere(state, me, mine, place);
  };
  return (
    <div className="ev-cards" ref={grid}>
      {owner.city.filter(defOf).map((card) => (
        <CityTile
          key={card.uid} state={state} owner={owner} card={card} own={owner === me} glow={canGo(card)}
          onOpen={() => onOpen({ kind: 'card', defId: card.defId, ownerId: owner.id, uid: card.uid })}
        />
      ))}
      {owner.city.length === 0 && <p className="ev-empty">{owner === me ? 'Your city is still empty. The first card you play goes here.' : `The city of ${owner.name} is still empty.`}</p>}
    </div>
  );
};

export const cityCount = (owner: EverdellPlayer): string => `${citySpacesUsed(owner.city)} of ${CITY_LIMIT} spaces`;

/** Gives every card in the hand a name of its own, so that a new one can be told from the others. */
function useHandCards(hand: readonly string[], whose: string): { id: string; defId: string; isNew: boolean }[] {
  const known = useRef<{ whose: string; next: number; cards: { id: string; defId: string; isNew: boolean }[] } | null>(null);
  if (known.current?.whose !== whose) {
    known.current = { whose, next: hand.length, cards: hand.map((defId, i) => ({ id: `${whose}-${i}`, defId, isNew: false })) };
  } else if (known.current.cards.map((c) => c.defId).join() !== hand.join()) {
    const { cards: before, next } = known.current;
    let from = 0;
    let made = next;
    const cards = hand.map((defId) => {
      const at = before.findIndex((c, i) => i >= from && c.defId === defId);
      if (at < 0) return { id: `${whose}-${made++}`, defId, isNew: true };
      from = at + 1;
      return { ...before[at], isNew: false };
    });
    known.current = { whose, next: made, cards };
  }
  return known.current.cards;
}

export const HandGrid: React.FC<ViewProps & { me: EverdellPlayer }> = ({ state, me, mine, hold, onOpen }) => {
  const grid = useRef<HTMLDivElement>(null);
  const cards = useHandCards(me.hand, me.id);
  useGlide(grid, `${state.seed}:${me.id}`, { hold });
  return (
    <div className="ev-cards" ref={grid} data-glide-spot="hand">
      {cards.map(({ id, defId, isNew }, index) => {
        const { ok, free, note, goods } = offerOf(state, me, 'hand', index);
        return (
          <CardTile
            key={id} defId={defId} glow={mine && ok} free={mine && free} note={note} goods={goods} isNew={isNew} glide={{ id, from: isNew ? 'deck' : undefined }}
            onOpen={() => onOpen({ kind: 'card', defId, source: 'hand', index })}
          />
        );
      })}
      {cards.length === 0 && <p className="ev-empty">You have no cards. Places with a card on their sign bring new ones, and you can always play from the Meadow.</p>}
    </div>
  );
};

export const handCount = (me: EverdellPlayer): string => (me.hand.length >= HAND_LIMIT ? `${me.hand.length} of ${HAND_LIMIT}, full` : `${me.hand.length} of ${HAND_LIMIT}`);
