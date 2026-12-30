import React, { useRef, useState } from 'react';
import { Compass, Hand, Home, Store } from 'lucide-react';
import { useGlide } from '../../hub/useGlide';
import { EV_ASSETS } from './assets';
import { BASIC_EVENTS, BASIC_LOCATIONS, FOREST_LOC_MAP, JOURNEY_SLOTS, SPECIAL_EVENT_MAP } from './data';
import { EventOwner } from './EverdellBoard';
import { PlacePicture } from './EverdellSheets';
import { cityCount, CityGrid, handCount, HandGrid, MyThings, offerOf, SEASON_NAME, type ViewProps } from './EverdellTable';
import { CardTile, Workers, WorkerShape } from './pieces';
import { defOf, eventOwner, HAND_LIMIT, isRedPlace, placeKey, placeLabel, pointsWord, scoreOf, workerRoom, workersAt } from './rules';
import { actorOf, placeText, whyNotThere } from './telling';
import type { EverdellPlayer, EverdellState, PlaceRef } from './types';

type Tab = 'valley' | 'meadow' | 'hand' | 'cities';

/** Everything in the valley as a list, with the same places as on the board. */
const Valley: React.FC<ViewProps & { onPlace: (place: PlaceRef) => void }> = ({ state, me, mine, hold, onOpen, onPlace }) => {
  const list = useRef<HTMLDivElement>(null);
  useGlide(list, state.seed, { hold });

  /** `text`: what somebody has to know who has never been there. */
  const tile = (place: PlaceRef, text: React.ReactNode, open = () => onPlace(place)) => {
    const why = whyNotThere(state, me, mine, place);
    return (
      <button key={placeKey(place)} type="button" className="ev-tile" data-zone={place.zone} data-glow={!why || undefined} data-glide-spot={placeKey(place)} onClick={open}>
        <span className="ev-tile-pic"><PlacePicture place={place} state={state} /></span>
        <span className="ev-tile-text"><b>{placeLabel(state, place)}</b><small>{text}</small></span>
        <Workers state={state} place={place} ids={workersAt(state, place)} />
        {place.zone === 'event' && !workersAt(state, place).length && <EventOwner state={state} id={place.id} />}
      </button>
    );
  };
  /** The animals show who is there, so the words only say when it is full. */
  const unlessFull = (place: PlaceRef, room: number, text: string) => {
    const there = workersAt(state, place);
    if (there.length < room) return text;
    return there.length > 1 ? 'Both spots are taken' : there[0] === me?.id ? 'You are here' : `Taken by ${state.players.find((p) => p.id === there[0])?.name}`;
  };

  const events: PlaceRef[] = [...BASIC_EVENTS.map((e) => e.id), ...state.specialEventIds].map((id) => ({ zone: 'event', id }));
  const reachable = events.filter((place) => !whyNotThere(state, me, mine, place));
  const eventText = ({ id }: { id: string }) => {
    const owner = state.players.find((p) => p.id === eventOwner(state, id));
    return owner ? `${owner === me ? 'You have' : `${owner.name} has`} reached it.`
      : BASIC_EVENTS.some((e) => e.id === id) ? `3 points for ${BASIC_EVENTS.find((e) => e.id === id)!.requires}`
      : `Needs ${SPECIAL_EVENT_MAP[id].requires}`;
  };
  const red = state.players.flatMap((owner) => owner.city
    .filter((c) => isRedPlace(c.defId) && (owner === me || defOf(c)?.openDestination))
    .map((c) => ({ owner, card: c, place: { zone: 'city', ownerId: owner.id, cardUid: c.uid } as PlaceRef })));
  const journeys = (
    <section>
      <h3>Journey{me?.season !== 'autumn' && <small>Opens for you in autumn</small>}</h3>
      <div className="ev-tiles">{JOURNEY_SLOTS.map((j) => {
        const place: PlaceRef = { zone: 'journey', id: String(j.vp) };
        return tile(place, unlessFull(place, j.shared ? Infinity : 1, `Discard ${j.vp} cards`));
      })}</div>
    </section>
  );

  return (
    <div className="ev-valley" ref={list}>
      {reachable.length > 0 && (
        <section className="is-now">
          <h3>You can reach {reachable.length === 1 ? 'an event' : `${reachable.length} events`} now!</h3>
          <div className="ev-tiles is-wide">{reachable.map((place) => tile(place, placeText(state, place)))}</div>
        </section>
      )}
      {me?.season === 'autumn' && journeys}
      <section>
        <h3>In the valley</h3>
        <div className="ev-tiles">
          {BASIC_LOCATIONS.map((loc) => {
            const place: PlaceRef = { zone: 'basic', id: loc.id };
            return tile(place, loc.haven ? 'Cards for resources' : loc.shared ? 'Room for all' : unlessFull(place, 1, 'Room for one'));
          })}
        </div>
      </section>
      <section>
        <h3>In the forest</h3>
        <div className="ev-tiles is-wide">{state.forestIds.map((id) => {
          const place: PlaceRef = { zone: 'forest', id };
          const { text = '' } = FOREST_LOC_MAP[id];
          const there = workersAt(state, place);
          const room = state.players.length === 4 ? 2 : 1;
          const free = there.includes(me?.id ?? '') ? 'You are here' : there.length ? 'Room for one more' : text ? '' : room > 1 ? 'Room for two' : 'Room for one';
          const status = unlessFull(place, room, free);
          return tile(place, <>{text}{text && status && <br />}{status}</>);
        })}</div>
      </section>
      {red.length > 0 && (
        <section>
          <h3>Red cards</h3>
          <div className="ev-tiles">{red.map(({ owner, card, place }) =>
            tile(place, unlessFull(place, workerRoom(owner, card.defId), owner === me ? 'In your city' : `${owner.name} gets 1 point`), () => onOpen({ kind: 'card', defId: card.defId, ownerId: owner.id, uid: card.uid })))}</div>
        </section>
      )}
      <section>
        <h3>Events<small>For the first who has the cards</small></h3>
        <div className="ev-tiles is-wide">{events.filter((place) => !reachable.includes(place)).map((place) => tile(place, eventText(place as { id: string })))}</div>
      </section>
      {me?.season !== 'autumn' && journeys}
    </div>
  );
};

const Meadow: React.FC<ViewProps> = ({ state, me, mine, hold, onOpen }) => {
  const grid = useRef<HTMLDivElement>(null);
  useGlide(grid, state.seed, { hold });
  return (
    <>
      <h3 className="ev-ph-head">Meadow <small>for everybody</small><span className="ev-pile" data-glide-spot="deck"><img src={EV_ASSETS.cardBack} alt="" />{state.deck.length} left</span></h3>
      <div className="ev-cards" ref={grid}>
        {state.meadow.map((defId, i) => {
          if (!defId) return null;
          const { ok, free, note, goods } = offerOf(state, me, 'meadow', i);
          return <CardTile key={`${i}-${defId}`} defId={defId} glow={mine && ok} free={mine && free} note={note} goods={goods} glide={{ id: `m${i}-${defId}`, from: 'deck' }} onOpen={() => onOpen({ kind: 'card', defId, source: 'meadow', index: i })} />;
        })}
      </div>
    </>
  );
};

/** Every player on one row of buttons: whose turn it is, how far they are, and their city. */
export const Players: React.FC<{ state: EverdellState; me: EverdellPlayer | null; shown: string; onShow: (id: string) => void }> = ({ state, me, shown, onShow }) => {
  const actor = actorOf(state);
  return (
    <div className="ev-players" role="group" aria-label="Whose city">
      {state.players.map((p) => (
        <button key={p.id} type="button" aria-pressed={shown === p.id} data-turn={p === actor || undefined} data-glide-spot={p === me ? undefined : `home:${p.id}`} onClick={() => onShow(p.id)}>
          <WorkerShape player={p} />
          <span><b>{p === me ? 'You' : p.name}</b><small>{SEASON_NAME[p.season]}</small>{p.season !== 'finished' && <small>{p.availableWorkers} of {p.totalWorkers} workers</small>}</span>
          <strong title={`${pointsWord(scoreOf(state, p).total)} so far`}><img src={EV_ASSETS.tokens.vp} alt="Points so far:" />{scoreOf(state, p).total}</strong>
        </button>
      ))}
    </div>
  );
};

export const EverdellPhone: React.FC<ViewProps & {
  menu: React.ReactNode;
  /** What is happening, and the button for the next season. */
  line: React.ReactNode;
  tip: React.ReactNode;
  shown: string;
  onShow: (id: string) => void;
  onPlace: (place: PlaceRef) => void;
}> = ({ menu, line, tip, shown, onShow, onPlace, ...view }) => {
  const { state, me, mine } = view;
  const [tab, setTab] = useState<Tab>('valley');
  const owner = state.players.find((p) => p.id === shown)!;
  const canPlay = (source: 'hand' | 'meadow') => mine && (source === 'hand' ? me!.hand : state.meadow).some((id, i) => id && offerOf(state, me, source, i).ok);
  const tabs = ([
    ['valley', 'Valley', Compass, mine && me!.availableWorkers > 0],
    ['meadow', 'Meadow', Store, canPlay('meadow')],
    ...(me ? [['hand', me.hand.length >= HAND_LIMIT ? 'Hand: full' : `Hand: ${me.hand.length}`, Hand, canPlay('hand')] as const] : []),
    ['cities', 'Cities', Home, false],
  ] as const);

  return (
    <div className="ev-phone">
      <header className="ev-ph-top">
        {me ? <MyThings state={state} me={me} /> : <strong className="ev-watching">{state.phase === 'playing' ? 'You are watching' : 'The year is over'}</strong>}
        {menu}
      </header>
      {line}
      {tip}
      <main className="ev-ph-body" key={tab}>
        {tab === 'valley' && <Valley {...view} onPlace={onPlace} />}
        {tab === 'meadow' && <Meadow {...view} />}
        {tab === 'hand' && me && <><h3 className="ev-ph-head">Your hand <small>{handCount(me)}</small></h3><HandGrid {...view} me={me} /></>}
        {tab === 'cities' && <><Players state={state} me={me} shown={shown} onShow={onShow} /><h3 className="ev-ph-head">{owner === me ? 'Your city' : `The city of ${owner.name}`} <small>{cityCount(owner)}</small></h3><CityGrid {...view} owner={owner} /></>}
      </main>
      <nav className="ev-tabs" aria-label="Views">
        {tabs.map(([id, label, Icon, dot]) => (
          <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}><Icon size={21} aria-hidden="true" /><span>{label}</span>{dot && <i title="Something is possible here" />}</button>
        ))}
      </nav>
    </div>
  );
};
