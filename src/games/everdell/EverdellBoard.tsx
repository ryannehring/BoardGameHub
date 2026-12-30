import React, { useRef } from 'react';
import { useGlide } from '../../hub/useGlide';
import { EV_ASSETS } from './assets';
import { BASIC_EVENTS, BASIC_LOCATIONS, FOREST_LOC_MAP, FOREST_SLOTS, JOURNEY_SLOTS, SPECIAL_EVENT_MAP } from './data';
import { offerOf, type ViewProps } from './EverdellTable';
import { CardTile, Workers, WorkerShape } from './pieces';
import { eventOwner, placeKey, placeLabel, workersAt } from './rules';
import { whyNotThere } from './telling';
import type { EverdellState, PlaceRef } from './types';

/** Whoever has reached an event keeps it, also when the worker has gone home. */
export const EventOwner: React.FC<{ state: EverdellState; id: string }> = ({ state, id }) => {
  const owner = state.players.find((p) => p.id === eventOwner(state, id));
  return owner && <span className="ev-owner" title={`${owner.name} has reached it`}><WorkerShape player={owner} /></span>;
};

const areaOf = ([left, top, right, bottom]: readonly [number, number, number, number]): React.CSSProperties =>
  ({ left: `${left}%`, top: `${top}%`, width: `${right - left}%`, height: `${bottom - top}%` });

/** The valley as it lies on the table. Every place answers to a click: it takes a worker, or says why not. */
export const EverdellBoard: React.FC<ViewProps & { meadowClass: string; onPlace: (place: PlaceRef) => void }> = ({ state, me, mine, hold, meadowClass, onOpen, onPlace }) => {
  const frame = useRef<HTMLDivElement>(null);
  useGlide(frame, state.seed, { hold });

  const spot = (place: PlaceRef) => {
    const why = whyNotThere(state, me, mine, place);
    const label = placeLabel(state, place);
    return {
      type: 'button' as const,
      'data-glow': !why || undefined,
      'data-glide-spot': placeKey(place),
      'aria-label': why ? `${label}: ${why}` : `Send a worker: ${label}`,
      title: why ? `${label}: ${why}` : label,
      onClick: () => onPlace(place),
    };
  };
  /** A place that is printed on the board, with the workers on its paw. */
  const printed = (place: PlaceRef, { box, xPct, yPct }: { box: readonly [number, number, number, number]; xPct: number; yPct: number }) => (
    <React.Fragment key={placeKey(place)}>
      <button className="ev-spot" style={areaOf(box)} {...spot(place)} />
      <div className="ev-paw" style={{ left: `${xPct}%`, top: `${yPct}%` }}><Workers state={state} place={place} ids={workersAt(state, place)} /></div>
    </React.Fragment>
  );
  const event = (id: string, name: string, image: string) => {
    const place: PlaceRef = { zone: 'event', id };
    return (
      <div key={id} className="ev-event" data-done={eventOwner(state, id) ? true : undefined}>
        <button {...spot(place)}><img src={image} alt={name} /></button>
        {workersAt(state, place).length ? <Workers state={state} place={place} ids={workersAt(state, place)} /> : <EventOwner state={state} id={id} />}
      </div>
    );
  };

  return (
    <div className="ev-board">
      <div className="ev-frame" ref={frame}>
        <img className="ev-map" src={EV_ASSETS.board} alt="The valley of Everdell" />
        <div className="ev-events is-special">{state.specialEventIds.map((id) => event(id, SPECIAL_EVENT_MAP[id].name, SPECIAL_EVENT_MAP[id].image))}</div>
        <div className="ev-events">{BASIC_EVENTS.map((e) => event(e.id, e.name, e.image))}</div>
        {BASIC_LOCATIONS.map((loc) => printed({ zone: 'basic', id: loc.id }, loc))}
        {JOURNEY_SLOTS.map((slot) => printed({ zone: 'journey', id: String(slot.vp) }, slot))}
        {state.forestIds.map((id, i) => {
          const place: PlaceRef = { zone: 'forest', id };
          return (
            <div key={id} className="ev-forest" style={{ left: `${FOREST_SLOTS[i].xPct}%`, top: `${FOREST_SLOTS[i].yPct}%` }}>
              <button {...spot(place)}><img src={FOREST_LOC_MAP[id].image} alt="" /></button>
              <Workers state={state} place={place} ids={workersAt(state, place)} />
            </div>
          );
        })}
        <div className={`ev-meadow ${meadowClass}`}>
          {state.meadow.map((defId, i) => {
            if (!defId) return <span key={i} data-glide-spot={`meadow:${i}`} />;
            const { ok, free, note, goods } = offerOf(state, me, 'meadow', i);
            return (
              <span key={`${i}-${defId}`} data-glide-spot={`meadow:${i}`}>
                <CardTile defId={defId} glow={mine && ok} free={mine && free} note={note} goods={goods} glide={{ id: `m${i}-${defId}`, from: 'deck' }} onOpen={() => onOpen({ kind: 'card', defId, source: 'meadow', index: i })} />
              </span>
            );
          })}
        </div>
        <div className="ev-piles">
          <span data-glide-spot="deck"><img src={EV_ASSETS.cardBack} alt="" /><b>{state.deck.length}</b><small>Pile</small></span>
          <span data-empty={!state.discard.length || undefined}><img src={EV_ASSETS.cardBack} alt="" /><b>{state.discard.length}</b><small>Discarded</small></span>
        </div>
      </div>
    </div>
  );
};
