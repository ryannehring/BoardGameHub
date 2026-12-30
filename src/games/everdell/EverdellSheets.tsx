import React, { useEffect, useRef, useState } from 'react';
import { ScrollText, X } from 'lucide-react';
import { TableDialog } from '../../hub/TableDialog';
import { listNames } from '../../hub/words';
import { CATEGORY_COLOR, EV_ASSETS } from './assets';
import { BASIC_EVENTS, BASIC_LOCATIONS, EVERDELL_CARDS, EVERDELL_CARD_MAP, FOREST_LOC_MAP, SPECIAL_EVENT_MAP } from './data';
import { Coin, Goods, OnCard, WorkerShape } from './pieces';
import {
  bagWords, cardsWord, CITY_LIMIT, cityCardAt, defOf, foolTargets, HAND_LIMIT, handRoom, isRedPlace, nameOf, paymentsFor, placeLabel, pointsWord,
  takersOfGoods, totalResources, waysToPlay, type PayWay,
} from './rules';
import { drawsOf, movesOf, pairingOf, placeText, tell, whoIsThere, whyNotThere } from './telling';
import type { CardCategory, EverdellCardDef, EverdellPlayer, EverdellState, PayPlan, PlaceRef, ResourceBag } from './types';

/** What a sheet can show: a card wherever it is, or a place for workers. */
export type Target =
  | { kind: 'card'; defId: string; source?: 'hand' | 'meadow'; index?: number; ownerId?: string; uid?: string }
  | { kind: 'place'; place: PlaceRef };

export const Sheet: React.FC<{
  title: string;
  onClose?: () => void;
  /** Without a way to close it: what a tap beside it does. */
  onAway?: () => void;
  footer?: React.ReactNode;
  wide?: boolean;
  className?: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLDialogElement>;
  children: React.ReactNode;
}> = ({ title, onClose, onAway, footer, wide, className = '', onKeyDown, children }) => {
  const box = useRef<HTMLDivElement>(null);
  // Enter plays the card, or sends the worker. By itself a dialog starts on the button that closes it.
  useEffect(() => { if (onClose) box.current?.querySelector<HTMLElement>('.is-go:enabled')?.focus({ preventScroll: true }); }, []);
  return (
    <div className="tc-theme" data-theme="forest" ref={box}>
      <TableDialog label={title} onDismiss={onClose ?? onAway} onKeyDown={onKeyDown} maxWidth={wide ? 860 : 620} className={`bgh-dialog tc-dialog ev-sheet ${wide ? 'is-wide ' : ''}${className}`.trim()}>
        <header>
          <h2>{title}</h2>
          {onClose && <button type="button" className="tc-close" onClick={onClose} aria-label={`Close: ${title}`}><X size={22} /></button>}
        </header>
        <div className="ev-sheet-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </TableDialog>
    </div>
  );
};

const COLOR_MEANS: Record<CardCategory, { name: string; means: string }> = {
  green: { name: 'Green', means: 'works when you play it, and again in spring and autumn' },
  red: { name: 'Red', means: 'a place where you can send a worker' },
  blue: { name: 'Blue', means: 'helps you from now on' },
  purple: { name: 'Purple', means: 'brings extra points at the end' },
  tan: { name: 'Brown', means: 'works once, when you play it' },
};

/** Who gets something. A single person needs no choice. */
export const Takers: React.FC<{ state: EverdellState; ids: readonly string[]; value: string | null; label: string; onChange: (id: string) => void }> = ({ state, ids, value, label, onChange }) => (
  <div className="ev-takers" role="group" aria-label={label}>
    <span>{label}</span>
    {ids.map((id) => {
      const player = state.players.find((p) => p.id === id);
      return player && (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>
          <WorkerShape player={player} />{player.name}
        </button>
      );
    })}
  </div>
);

// --- Playing a card ----------------------------------------------------------

function wayText(me: EverdellPlayer, way: PayWay): string | null {
  switch (way.via) {
    case 'free': return `It moves into your ${nameOf(way.helper!)}`;
    case 'judge': return `With your Judge: 1 ${way.plan.judgeSwap!.give} instead of 1 ${way.plan.judgeSwap!.for}`;
    case 'crane': case 'innkeeper': return `Your ${nameOf(way.via)} leaves the city: 3 less to pay`;
    case 'dungeon': return `Your ${nameOf(way.prisoner!)} goes into the Dungeon: 3 less to pay`;
    case 'price': return way.off && me.resources ? `${way.off} less to pay here` : null;
  }
}

/** One button for each way to pay. What may be left out can be changed first. Cards that help wait behind a line, if it works without them. */
export const PlayWays: React.FC<{ state: EverdellState; me: EverdellPlayer; def: EverdellCardDef; ways: readonly PayWay[]; onPlay: (plan: PayPlan) => void }> = ({ state, me, def, ways, onPlay }) => {
  const takers = def.id === 'fool' ? foolTargets(state, me.id) : def.id === 'shepherd' && ways.some((w) => totalResources(w.pay)) ? takersOfGoods(state, me.id) : [];
  const [to, setTo] = useState<string | null>(takers.length === 1 ? takers[0].id : null);
  const [pays, setPays] = useState<Record<number, ResourceBag>>({});
  const needsTaker = (way: PayWay) => takers.length > 0 && !to && (def.id === 'fool' || totalResources(way.pay) > 0);
  const button = (way: PayWay) => {
    const i = ways.indexOf(way);
    const all = paymentsFor(me.resources, way.cost, way.off);
    const pay = pays[i] ?? all[0];
    const text = wayText(me, way);
    return (
      <div key={i} className="ev-way">
        <button
          type="button" className={i === 0 ? 'is-go' : undefined} disabled={needsTaker(way)} data-choice
          onClick={() => onPlay({ ...way.plan, ...(all.length > 1 ? { pay } : {}), ...(to ? { targetOpponentId: to } : {}) })}
        >
          <span>{totalResources(pay) ? <>Play it for {bagWords(pay)}</> : 'Play it for free'}</span>
          {text && <small>{text}</small>}
        </button>
        {all.length > 1 && (
          <div className="ev-pays" role="group" aria-label="What you pay">
            {all.map((bag, n) => (
              <button key={n} type="button" aria-pressed={bag === pay} aria-label={bagWords(bag)} onClick={() => setPays({ ...pays, [i]: bag })}><Goods bag={bag} /></button>
            ))}
          </div>
        )}
      </div>
    );
  };
  const plain = ways.filter((w) => w.via === 'free' || w.via === 'price');
  const helped = ways.filter((w) => !plain.includes(w));
  return (
    <div className="ev-ways">
      {takers.length > 0 && (def.id === 'fool' || state.players.length > 2) && (
        <Takers state={state} ids={takers.map((p) => p.id)} value={to} label={def.id === 'fool' ? 'Whose city?' : 'Who gets the berries?'} onChange={setTo} />
      )}
      {(plain.length ? plain : helped).map(button)}
      {plain.length > 0 && helped.length > 0 && (
        <details>
          <summary>Your {listNames([...new Set(helped.map((w) => nameOf(w.helper!)))])} can help, too</summary>
          {helped.map(button)}
        </details>
      )}
      {takers.length > 0 && !to && <p className="ev-why">{def.id === 'fool' ? 'Choose a city first.' : 'Choose who gets the berries first.'}</p>}
    </div>
  );
};

interface SheetProps {
  state: EverdellState;
  /** Null for somebody who only watches. */
  me: EverdellPlayer | null;
  /** This player may do something now. */
  mine: boolean;
  onClose: () => void;
}

/** One card, big, in plain words, with everything that can be done with it. */
export const CardSheet: React.FC<SheetProps & { target: Extract<Target, { kind: 'card' }>; onPlay: (source: 'hand' | 'meadow', index: number, plan: PayPlan) => void; onSend: (place: PlaceRef) => void }> = ({
  state, me, mine, target, onPlay, onSend, onClose,
}) => {
  const def = EVERDELL_CARD_MAP[target.defId];
  const { source, index = 0 } = target;
  const place: PlaceRef | null = target.uid && target.ownerId ? { zone: 'city', ownerId: target.ownerId, cardUid: target.uid } : null;
  const city = place && cityCardAt(state, place);
  const open = city && isRedPlace(def.id) && (city.owner === me || def.openDestination);
  const there = source === 'hand' ? me?.hand[index] : state.meadow[index];
  const gone = source !== undefined && there !== def.id;
  const { ways, reason } = me && source && !gone ? waysToPlay(state, me, def) : { ways: [], reason: undefined };
  const whyNot = open ? whyNotThere(state, me, mine, place!) : null;
  const room = me ? handRoom(me) + (source === 'hand' ? 1 : 0) : 0;
  const pairing = pairingOf(def.id);
  const isBuilding = def.kind === 'construction';
  return (
    <Sheet
      title={def.name} onClose={onClose}
      footer={open && !whyNot ? <button type="button" className="is-go" onClick={() => onSend(place!)}>Send a worker here</button> : undefined}
    >
      <div className="ev-look">
        <img src={def.image} alt="" />
        <p className="ev-text">{def.text}</p>
        <ul className="ev-facts">
          <li><i style={{ background: CATEGORY_COLOR[def.category] }} /><span><b>{COLOR_MEANS[def.category].name}</b>: {COLOR_MEANS[def.category].means}</span></li>
          <li><Coin points={def.baseVp} /><span>Worth <b>{pointsWord(def.baseVp)}</b></span></li>
          {!city && <li>{totalResources(def.cost) ? <><span>Costs</span><Goods bag={def.cost} /></> : <span>Costs nothing</span>}</li>}
          <li><span>{def.unique ? 'Unique' : 'Common'} {isBuilding ? 'building' : 'animal'}: {def.unique ? 'only one in each city' : 'you can have several'}</span></li>
          {pairing && !(city && !isBuilding) && <li><span>{city?.card.occupied ? 'An animal has moved in for free already.' : pairing}</span></li>}
        </ul>
      </div>
      {city && (
        <div className="ev-status">
          <p>In {city.owner === me ? 'your city' : `the city of ${city.owner.name}`}. {!whyNot && whoIsThere(state, place!, me?.id ?? null)}</p>
          {(totalResources(city.card.resources) > 0 || city.card.vpTokens > 0 || (city.card.tucked?.length ?? 0) > 0) && <p>On it: <OnCard card={{ ...city.card, occupied: false }} /></p>}
          {open && whyNot && <p className="ev-why">{whyNot}</p>}
        </div>
      )}
      {gone && <p className="ev-why">This card is not there any more.</p>}
      {me && source && !gone && (
        ways.length ? (
          <>
            {source && drawsOf(def.id) > room && <p className="ev-why">{room ? `Your hand has room for only ${cardsWord(room)} more.` : 'Your hand is full, so you would draw nothing.'}</p>}
            {mine ? <PlayWays state={state} me={me} def={def} ways={ways} onPlay={(plan) => onPlay(source, index, plan)} />
              : <p className="ev-status">{me.season === 'finished' ? 'You are finished for this game.' : `You can play it on your turn, for ${bagWords(ways[0].pay) || 'free'}.`}</p>}
          </>
        ) : <p className="ev-why">{reason}</p>
      )}
    </Sheet>
  );
};

// --- Places ------------------------------------------------------------------

export const PlacePicture: React.FC<{ place: PlaceRef; state: EverdellState }> = ({ place, state }) => {
  if (place.zone === 'basic') {
    const { cards, vp, ...goods } = BASIC_LOCATIONS.find((l) => l.id === place.id)!.reward;
    return place.id === 'haven' ? <span className="ev-haven"><Goods bag={{}} cards={2} /> → <b>?</b></span> : <Goods bag={goods} cards={cards} points={vp} />;
  }
  if (place.zone === 'journey') return <Coin points={place.id} />;
  const image = place.zone === 'forest' ? FOREST_LOC_MAP[place.id].image
    : place.zone === 'event' ? (SPECIAL_EVENT_MAP[place.id] ?? BASIC_EVENTS.find((e) => e.id === place.id))!.image
    : defOf(cityCardAt(state, place)!.card)!.image;
  return <img src={image} alt="" />;
};

export const PlaceSheet: React.FC<SheetProps & { place: PlaceRef; onSend: (place: PlaceRef) => void }> = ({ state, me, mine, place, onSend, onClose }) => {
  const whyNot = whyNotThere(state, me, mine, place);
  const there = !whyNot && whoIsThere(state, place, me?.id ?? null);
  return (
    <Sheet title={placeLabel(state, place)} onClose={onClose} footer={!whyNot && <button type="button" className="is-go" onClick={() => onSend(place)}>Send a worker</button>}>
      <div className="ev-look" data-zone={place.zone}>
        <div className="ev-look-place"><PlacePicture place={place} state={state} /></div>
        <p className="ev-text">{placeText(state, place)}</p>
      </div>
      {there && <p className="ev-status">{there}</p>}
      {whyNot && <p className="ev-why">{whyNot}</p>}
    </Sheet>
  );
};

// --- Everything that has happened --------------------------------------------

export const LogSheet: React.FC<{ state: EverdellState; meId: string | null; onOpen: (about: string) => void; onClose: () => void }> = ({ state, meId, onOpen, onClose }) => (
  <Sheet title="Moves so far" onClose={onClose}>
    <ol className="ev-log">
      {movesOf(state, 220).map((e) => (
        <li key={e.id}>
          <span>{tell(state, e, meId)}</span>
          {e.about && EVERDELL_CARD_MAP[e.about] && <button type="button" aria-label={`Look at the ${nameOf(e.about)}`} onClick={() => onOpen(e.about!)}><img src={EVERDELL_CARD_MAP[e.about].image} alt="" /></button>}
        </li>
      ))}
    </ol>
  </Sheet>
);

// --- All the rules -----------------------------------------------------------

const PAIRS = EVERDELL_CARDS.filter((c) => c.kind === 'construction' && c.pairedWith && c.pairedWith[0] !== '*');

export const RulesSheet: React.FC<{ onOpenCard: (defId: string) => void; onClose: () => void }> = ({ onOpenCard, onClose }) => (
  <Sheet title="All the rules" onClose={onClose} wide className="ev-rules">
    <h3>Your turn</h3>
    <p>You do one of these three things. Then the next player goes.</p>
    <ul>
      <li><b>Send a worker</b> to a place and do what it says. Most places have room for only one worker. The 4 places in the valley that also bring cards, and the Haven, have room for everybody.</li>
      <li><b>Play a card</b> from your hand or from the Meadow into your city, and pay its price. The Meadow is always filled up to 8 cards.</li>
      <li><b>Start your next season</b>, when all your workers are out.</li>
    </ul>
    <h3>The colors of the cards</h3>
    <ul className="ev-legend">
      {(Object.keys(COLOR_MEANS) as CardCategory[]).map((c) => <li key={c}><i style={{ background: CATEGORY_COLOR[c] }} /><span><b>{COLOR_MEANS[c].name}</b> {COLOR_MEANS[c].means}</span></li>)}
    </ul>
    <p><b>Unique</b> means only one in each city. Of a <b>Common</b> card you can have several.</p>
    <h3>Seasons</h3>
    <p>Everybody goes from season to season at their own speed. Your workers come home, and:</p>
    <ul>
      <li><b>Spring</b> brings 1 more worker, and your green cards work again.</li>
      <li><b>Summer</b> brings 1 more worker, and you may take 2 cards from the Meadow.</li>
      <li><b>Autumn</b> brings 2 more workers, your green cards work again, and the Journey opens: discard cards for points.</li>
      <li>After autumn you finish your year. The others play on until they are finished, too.</li>
    </ul>
    <h3>Cities</h3>
    <ul>
      <li>A city has {CITY_LIMIT} spaces. The Wanderer needs none, and a Harvester shares one with a Gatherer.</li>
      <li>You can hold {HAND_LIMIT} cards. You draw no more than that.</li>
      <li>Only its owner can send a worker to a red card. The Inn and the Post Office are open for everybody, and each visit of another player brings the owner 1 point.</li>
      <li>The Crane, the Innkeeper, the Judge and the Dungeon help you to pay for a card. Only one of them can help with each card.</li>
    </ul>
    <h3>Events</h3>
    <p>Have the cards that an event asks for in your city, and send a worker there. Only the first player gets it.</p>
    <h3>The end</h3>
    <p>When everybody is finished, you count the points on your cards, your point coins, the extra points of purple cards, events and Journeys. In a tie, more events win, and then more resources that are left.</p>
    <h3>Buildings bring friends</h3>
    <p>Each building lets one animal move in for free. Into the Ever Tree any animal can move.</p>
    <ul className="ev-pairs">
      {PAIRS.map((c) => (
        <li key={c.id}>
          <button type="button" onClick={() => onOpenCard(c.id)} aria-label={`Look at the ${c.name}`}><img src={c.image} alt="" /></button>
          <span><b>{c.name}</b>{c.pairedWith!.map(nameOf).join(' or ')}</span>
        </li>
      ))}
    </ul>
  </Sheet>
);

export const LogButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button type="button" className="ev-icon-btn" onClick={onClick} aria-label="Moves so far" title="Moves so far (L)"><ScrollText size={18} /></button>
);
