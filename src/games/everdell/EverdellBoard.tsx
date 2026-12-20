import React from 'react';
import { EV_ASSETS } from './assets';
import {
  BASIC_EVENTS,
  BASIC_LOCATIONS,
  EVERDELL_CARD_MAP,
  FOREST_LOC_MAP,
  FOREST_SLOTS,
  JOURNEY_SLOTS,
  SPECIAL_EVENT_MAP,
} from './data';
import { canClaimBasicEvent, canClaimSpecialEvent, canPlayCard } from './engine';
import type { BasicEventId, EverdellCardDef, EverdellPlayer, EverdellState, ForestLocationDef, SpecialEventDef } from './types';

interface EverdellBoardProps {
  state: EverdellState;
  me: EverdellPlayer;
  interactive: boolean;
  onPlaceBasic: (id: string) => void;
  onPlaceForest: (id: string) => void;
  onPlaceJourney: (vp: number) => void;
  onClaimBasicEvent: (id: BasicEventId) => void;
  onClaimSpecialEvent: (id: string) => void;
  onPlayMeadow: (idx: number) => void;
  onInspectCard: (def: EverdellCardDef) => void;
  onInspectForest: (def: ForestLocationDef) => void;
  onInspectEvent: (ev: SpecialEventDef) => void;
}

const WorkerDots: React.FC<{ ids: string[]; players: EverdellPlayer[] }> = ({ ids, players }) => (
  <div className="ev-workers-cluster" aria-hidden="true">
    {ids.map((pid, i) => {
      const p = players.find((x) => x.id === pid);
      return (
        <span
          key={`${pid}-${i}`}
          className="ev-meeple"
          style={{ background: p?.color ?? '#94a3b8' }}
          title={p?.name}
        />
      );
    })}
  </div>
);

export const EverdellBoard: React.FC<EverdellBoardProps> = ({
  state,
  me,
  interactive,
  onPlaceBasic,
  onPlaceForest,
  onPlaceJourney,
  onClaimBasicEvent,
  onClaimSpecialEvent,
  onPlayMeadow,
  onInspectCard,
  onInspectForest,
  onInspectEvent,
}) => {
  const hasWorker = interactive && me.availableWorkers > 0 && !state.pending;
  const maxForestW = state.players.length === 4 ? 2 : 1;

  return (
    <div className="ev-board-stage">
      {/* Real Official Everdell Base Board with aligned hotspot buttons */}
      <div className="ev-board-frame">
        <img className="ev-board-img" src={EV_ASSETS.board} alt="Everdell Valley Board" />

        {/* Real Ever Tree backdrop badge at top stump */}
        <img className="ev-tree-art is-events" src={EV_ASSETS.everTreeEvents} alt="" aria-hidden="true" />
        <img className="ev-tree-art is-meeples" src={EV_ASSETS.everTreeMeeples} alt="" aria-hidden="true" />

        {/* 4 Basic Event Tiles */}
        <div className="ev-basic-events-bar">
          {BASIC_EVENTS.map((ev) => {
            const owner = state.basicEventOwners[ev.id];
            const ownerP = owner ? state.players.find((p) => p.id === owner) : null;
            const canClaim = hasWorker && !owner && canClaimBasicEvent(me, ev.id);
            return (
              <button
                key={ev.id}
                type="button"
                className={`ev-basic-ev-btn ${canClaim ? 'is-legal' : ''} ${owner ? 'is-claimed' : ''}`}
                disabled={!canClaim}
                onClick={() => onClaimBasicEvent(ev.id)}
                title={`${ev.name}: ${ev.requires} (+${ev.vp} VP)`}
              >
                <img src={ev.image} alt={ev.name} />
                {ownerP && <span className="ev-claimed-dot" style={{ background: ownerP.color }} />}
              </button>
            );
          })}
        </div>

        {/* 4 Special Event Cards perched along the Ever Tree */}
        <div className="ev-special-events-bar">
          {state.specialEventIds.map((eid) => {
            const ev = SPECIAL_EVENT_MAP[eid];
            if (!ev) return null;
            const owner = state.specialEventOwners[eid];
            const ownerP = owner ? state.players.find((p) => p.id === owner) : null;
            const canClaim = hasWorker && !owner && canClaimSpecialEvent(me, eid);
            return (
              <div key={eid} className={`ev-sp-wrap ${canClaim ? 'is-legal' : ''} ${owner ? 'is-claimed' : ''}`}>
                <button
                  type="button"
                  className="ev-sp-btn"
                  disabled={!canClaim}
                  onClick={() => onClaimSpecialEvent(eid)}
                  title={`${ev.name}: ${ev.requires}`}
                >
                  <img src={ev.image} alt={ev.name} />
                  {ownerP && <span className="ev-claimed-dot" style={{ background: ownerP.color }} />}
                </button>
                <button
                  type="button"
                  className="ev-mini-info"
                  aria-label={`Inspect ${ev.name}`}
                  onClick={() => onInspectEvent(ev)}
                >
                  i
                </button>
              </div>
            );
          })}
        </div>

        {/* 8 Basic Locations + Haven positioned pixel-accurately from ev-board-grid.png */}
        {BASIC_LOCATIONS.map((loc) => {
          const workers = state.basicWorkers[loc.id] ?? [];
          const legal = hasWorker && (loc.shared || workers.length === 0);
          return (
            <button
              key={loc.id}
              type="button"
              className={`ev-hotspot ${legal ? 'is-legal' : ''} ${loc.haven ? 'is-haven' : ''}`}
              style={{ left: `${loc.xPct}%`, top: `${loc.yPct}%` }}
              disabled={!legal}
              onClick={() => onPlaceBasic(loc.id)}
              aria-label={`${loc.label}: ${loc.shortReward}`}
              title={`${loc.label}: ${loc.shortReward}${loc.shared ? ' (shared)' : ' (exclusive)'}`}
            >
              <WorkerDots ids={workers} players={state.players} />
            </button>
          );
        })}

        {/* 3 (2P) or 4 (3–4P) Forest Location cards sitting directly on the clearing dirt patches */}
        {state.forestIds.map((fid, i) => {
          const slot = FOREST_SLOTS[i];
          const def = FOREST_LOC_MAP[fid];
          if (!slot || !def) return null;
          const workers = state.forestWorkers[fid] ?? [];
          const legal = hasWorker && workers.length < maxForestW && !(state.players.length === 4 && workers.includes(me.id));
          return (
            <div
              key={fid}
              className={`ev-forest-slot ${legal ? 'is-legal' : ''}`}
              style={{ left: `${slot.xPct}%`, top: `${slot.yPct}%` }}
            >
              <button
                type="button"
                className="ev-forest-btn"
                disabled={!legal}
                onClick={() => onPlaceForest(fid)}
                title={`${def.name}: ${def.text}`}
              >
                <img src={def.image} alt={def.name} />
                <WorkerDots ids={workers} players={state.players} />
              </button>
              <button
                type="button"
                className="ev-mini-info"
                aria-label={`Inspect ${def.name}`}
                onClick={() => onInspectForest(def)}
              >
                i
              </button>
            </div>
          );
        })}

        {/* 4 Journey Slots (Autumn only) */}
        {JOURNEY_SLOTS.map((j) => {
          const workers = state.journeyWorkers[j.vp] ?? [];
          const legal =
            hasWorker &&
            me.season === 'autumn' &&
            me.hand.length >= j.vp &&
            (j.shared || workers.length === 0);
          return (
            <button
              key={j.vp}
              type="button"
              className={`ev-hotspot is-journey ${legal ? 'is-legal' : ''}`}
              style={{ left: `${j.xPct}%`, top: `${j.yPct}%` }}
              disabled={!legal}
              onClick={() => onPlaceJourney(j.vp)}
              aria-label={`Journey ${j.vp} VP (discard ${j.vp} cards)`}
              title={`Journey (+${j.vp} VP): discard ${j.vp} cards (Autumn only)`}
            >
              <WorkerDots ids={workers} players={state.players} />
            </button>
          );
        })}

        {/* 8-Card Upright Meadow sitting cleanly inside the center olive clearing! */}
        <div className="ev-meadow-overlay">
          {state.meadow.map((cid, idx) => {
            const def = cid ? EVERDELL_CARD_MAP[cid] : null;
            if (!def) return <div key={idx} className="ev-meadow-empty" />;
            const playCheck = interactive && !state.pending ? canPlayCard(state, me, 'meadow', idx) : { ok: false };
            return (
              <div
                key={`${cid}-${idx}`}
                className={`ev-card-wrap ${playCheck.ok ? 'is-playable' : ''} ${playCheck.freeVia ? 'is-free' : ''}`}
              >
                <button
                  type="button"
                  className="ev-card-btn"
                  disabled={!playCheck.ok}
                  onClick={() => onPlayMeadow(idx)}
                  title={`${def.name} — ${playCheck.freeVia ? `FREE via ${playCheck.freeVia}!` : playCheck.ok ? 'Click to play' : playCheck.reason ?? ''}`}
                >
                  <img src={def.image} alt={def.name} />
                  {playCheck.freeVia && <span className="ev-free-tag">FREE</span>}
                </button>
                <button
                  type="button"
                  className="ev-mini-info"
                  aria-label={`Inspect ${def.name}`}
                  onClick={() => onInspectCard(def)}
                >
                  i
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
