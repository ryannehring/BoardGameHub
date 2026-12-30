import React from 'react';
import { Check } from 'lucide-react';
import { CATEGORY_COLOR, EV_ASSETS, RESOURCE_LIST } from './assets';
import { EVERDELL_CARD_MAP } from './data';
import { bagWords, nameOf, placeKey, totalResources, workersOn } from './rules';
import type { CityCard, EverdellCardDef, EverdellPlayer, EverdellState, PlaceRef, ResourceBag } from './types';

/** The wooden workers: everybody has an animal of their own, not only a color. */
const ANIMALS: Record<string, { body: string; eye: [number, number]; tail?: string }> = {
  Hedgehogs: { body: 'M4 25.5 2.5 21l3-1.6-2-3.4 4-.6-1-4 4.3.6.7-4.2 3.8 2L18 6.2l2.2 3.4 4-1.2-.2 4L29.6 19q1.4 2.4-.8 3.6h-2.3l-.8 2.9z', eye: [25, 17.6] },
  Squirrels: { body: 'M13.6 27c-1.8-4.6-.3-9.4 3.9-12.2l-.4-6.3 3.2 2.6c4.2-.5 7.7 1.9 8 5.3.1 2-1.8 3-4 3 1.4 2.6 1.6 5.2.8 7.6zM12.6 26.6C4.4 27.4.9 19 4 11.6 5.8 7.2 11 5.4 13.4 8.2c1.9 2.3-.4 4.2-1.2 6.3-1.2 3 .6 5.3 1 7.6z', eye: [23.4, 15] },
  Turtles: { body: 'M3.5 21.5C3 13 8.5 7 14.7 7c6.4 0 10.5 5 10.7 11.2.7-1.7 2.5-2.7 4.1-1.9 2 1.1 1.5 4.7-1.4 5.4l-3.6.6v3.5h-4.4l-.9-3.5H11l-1 3.5H5.6v-3.9z', eye: [28.2, 18.4] },
  Mice: { body: 'M7 26c-.6-7.4 3.7-12.6 10.3-13-.2-3.9 2.9-6.2 5.5-4.9 2.2 1.2 2.3 3.8 1.2 5.8 3.3 1.4 5.7 3.9 6.5 6.6.2 1.7-1.9 2.5-3.9 2.5l-.5 3z', eye: [25.4, 18], tail: 'M7.4 24.6C2 24.8.8 18.6 4.4 15.2' },
};

export const WorkerShape: React.FC<{ player: Pick<EverdellPlayer, 'clan' | 'color'> }> = ({ player }) => {
  const animal = ANIMALS[player.clan] ?? ANIMALS.Mice;
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      {animal.tail && <path d={animal.tail} fill="none" stroke="#fff" strokeWidth="4.6" strokeLinecap="round" />}
      <path d={animal.body} fill={player.color} stroke="#fff" strokeWidth="3.6" strokeLinejoin="round" paintOrder="stroke" />
      {animal.tail && <path d={animal.tail} fill="none" stroke={player.color} strokeWidth="2.2" strokeLinecap="round" />}
      <circle cx={animal.eye[0]} cy={animal.eye[1]} r="1.3" fill="#fff" />
    </svg>
  );
};

export const Workers: React.FC<{ state: EverdellState; place: PlaceRef; ids: readonly string[] }> = ({ state, place, ids }) => {
  if (!ids.length) return null;
  const key = placeKey(place);
  const newest = state.newest?.at === key ? state.newest.from : null;
  return (
    <span className="ev-workers">
      {ids.map((id, i) => {
        const player = state.players.find((p) => p.id === id);
        const nth = ids.slice(0, i).filter((other) => other === id).length;
        const isNewest = newest !== null && i === ids.length - 1;
        return player && (
          <span key={`${id}-${nth}`} className="ev-worker" data-newest={isNewest || undefined} title={player.name} data-glide={`w:${id}:${key}:${nth}`} data-glide-from={isNewest ? newest : `home:${id}`}>
            <WorkerShape player={player} />
          </span>
        );
      })}
    </span>
  );
};

/** Goods as pictures with numbers. Its words are for whoever cannot see them. */
export const Goods: React.FC<{ bag: Partial<ResourceBag>; cards?: number; points?: number; className?: string }> = ({ bag, cards, points, className = '' }) => (
  <span className={`ev-goods ${className}`.trim()} role="img" aria-label={bagWords(bag) || undefined}>
    {RESOURCE_LIST.filter((r) => bag[r]).map((r) => <span key={r}>{bag[r]! > 1 && <b>{bag[r]}</b>}<img src={EV_ASSETS.tokens[r]} alt="" /></span>)}
    {cards ? <span>{cards > 1 && <b>{cards}</b>}<img className="is-card" src={EV_ASSETS.cardBack} alt="" /></span> : null}
    {points ? <span>{points > 1 && <b>{points}</b>}<img src={EV_ASSETS.tokens.vp} alt="" /></span> : null}
  </span>
);

export const Coin: React.FC<{ points: number | string }> = ({ points }) => <span className="ev-coin">{String(points).replace('-', '−')}</span>;

/** What lies on a card in a city: goods, points, prisoners, and whether somebody has moved in. */
export const OnCard: React.FC<{ card: CityCard }> = ({ card }) => (
  <span className="ev-on-card">
    {totalResources(card.resources) > 0 && <Goods bag={card.resources} />}
    {card.vpTokens > 0 && <Goods bag={{}} points={card.vpTokens} />}
    {(card.tucked ?? []).map((id, i) => <img key={i} className="is-card" src={EVERDELL_CARD_MAP[id].image} alt={nameOf(id)} />)}
    {card.occupied && <i title="An animal has moved in"><Check size={13} strokeWidth={4} aria-hidden="true" /></i>}
  </span>
);

export interface CardTileProps {
  defId: string;
  /** What can be done with it now. */
  glow?: boolean;
  free?: boolean;
  note?: string;
  /** What the note is about: what it costs, or what is missing. */
  goods?: Partial<ResourceBag>;
  onOpen: () => void;
  label?: string;
  newest?: boolean;
  isNew?: boolean;
  glide?: { id: string; from?: string };
  children?: React.ReactNode;
}

/** The small print of a card is not legible at this size. Its name, color and points take that place, and what it does where there is room. */
export const CardName: React.FC<{ def: EverdellCardDef; note?: string; goods?: Partial<ResourceBag> }> = ({ def, note, goods }) => (
  <>
    <span className="ev-card-name" style={{ borderColor: CATEGORY_COLOR[def.category] }}><b>{def.name}</b>{note && <small>{note}{goods && <Goods bag={goods} />}</small>}<em>{def.text}</em></span>
    <Coin points={def.baseVp} />
  </>
);

/** A card that opens when it is tapped. */
export const CardTile: React.FC<CardTileProps> = ({ defId, glow, free, note, goods, onOpen, label, newest, isNew, glide, children }) => {
  const def = EVERDELL_CARD_MAP[defId];
  return (
    <button
      type="button" className="ev-card" data-glow={glow || undefined} data-newest={newest || undefined} data-glide={glide?.id} data-glide-from={glide?.from}
      aria-label={[label ?? def.name, note && `${note}${goods ? ` ${bagWords(goods)}` : ''}`].filter(Boolean).join(': ')} onClick={onOpen}
    >
      <img src={def.image} alt="" draggable={false} />
      <CardName def={def} note={note} goods={goods} />
      {free && <span className="ev-free">Free</span>}
      {isNew && !free && <span className="ev-new">New</span>}
      {children}
    </button>
  );
};

/** A card in somebody's city, and the workers on it. */
export const CityTile: React.FC<{ state: EverdellState; owner: EverdellPlayer; card: CityCard; /** It is the city of whoever looks at it. */ own: boolean; glow?: boolean; onOpen: () => void }> = ({ state, owner, card, own, glow, onOpen }) => {
  const newest = state.newest?.at === `card:${card.uid}` ? state.newest.from : null;
  return (
    <div className="ev-slot">
      <CardTile defId={card.defId} glow={glow} newest={newest !== null} onOpen={onOpen} glide={{ id: card.uid, from: newest === 'hand' && !own ? `home:${owner.id}` : newest ?? undefined }}>
        <OnCard card={card} />
      </CardTile>
      <Workers state={state} place={{ zone: 'city', ownerId: owner.id, cardUid: card.uid }} ids={workersOn(card)} />
    </div>
  );
};
