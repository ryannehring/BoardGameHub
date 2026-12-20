import React, { useState } from 'react';
import { Building2, Compass, ScrollText, Sparkles, Users } from 'lucide-react';
import { EV_ASSETS, RESOURCE_LIST } from './assets';
import { BASIC_EVENTS, BASIC_LOCATIONS, EVERDELL_CARD_MAP, FOREST_LOC_MAP, JOURNEY_SLOTS, SPECIAL_EVENT_MAP } from './data';
import {
  CITY_LIMIT,
  canClaimBasicEvent,
  canClaimSpecialEvent,
  canPlayCard,
  citySpacesUsed,
  scoreEverdellGame,
} from './engine';
import type { EverdellAction, EverdellCardDef, EverdellPlayer, EverdellState } from './types';

type Tab = 'valley' | 'meadow' | 'city' | 'rivals';

interface EverdellPhoneProps {
  state: EverdellState;
  me: EverdellPlayer;
  isMyTurn: boolean;
  menu: React.ReactNode;
  onDispatch: (action: EverdellAction) => void;
  onInspectCard: (def: EverdellCardDef) => void;
  onOpenLog: () => void;
}

export const EverdellPhone: React.FC<EverdellPhoneProps> = ({
  state,
  me,
  isMyTurn,
  menu,
  onDispatch,
  onInspectCard,
  onOpenLog,
}) => {
  const [tab, setTab] = useState<Tab>('valley');
  const active = state.players[state.activePlayerIndex];
  const scores = scoreEverdellGame(state);
  const myScore = scores.find((s) => s.playerId === me.id)?.total ?? 0;
  const hasWorker = isMyTurn && me.availableWorkers > 0 && !state.pending;
  const maxForestW = state.players.length === 4 ? 2 : 1;

  return (
    <div className="ev-phone">
      {/* Compact Sticky Resource & Season HUD */}
      <header className="ev-ph-top">
        <div className="ev-ph-brand">
          <strong>Everdell</strong>
          <span className="ev-ph-sub">
            {me.season.toUpperCase()} · {me.availableWorkers}/{me.totalWorkers}w · {myScore}vp
          </span>
        </div>
        <div className="ev-ph-res">
          {RESOURCE_LIST.map((r) => (
            <span key={r} className="ev-ph-rpill">
              <img src={EV_ASSETS.tokens[r]} alt={r} />
              {me.resources[r]}
            </span>
          ))}
          <button type="button" className="ev-icon-btn" onClick={onOpenLog} aria-label="Open Chronicle log">
            <ScrollText size={16} />
          </button>
          {menu}
        </div>
      </header>

      <main className="ev-ph-body">
        {tab === 'valley' && (
          <div className="ev-ph-scroll">
            <div className="ev-ph-status-bar">
              <span>{isMyTurn ? 'Your turn' : `${active.name}'s turn`}</span>
              {isMyTurn && me.availableWorkers === 0 && !state.pending && me.season !== 'finished' && (
                <button type="button" className="ev-btn-xs is-primary" onClick={() => onDispatch({ type: 'prepare-season' })}>
                  Prepare for Next Season
                </button>
              )}
            </div>

            <h4 className="ev-ph-h">Basic Locations</h4>
            <div className="ev-ph-loc-grid">
              {BASIC_LOCATIONS.map((loc) => {
                const ws = state.basicWorkers[loc.id] ?? [];
                const legal = hasWorker && (loc.shared || ws.length === 0);
                return (
                  <button
                    key={loc.id}
                    type="button"
                    className={`ev-ph-loc-btn ${legal ? 'is-legal' : ''}`}
                    disabled={!legal}
                    onClick={() => onDispatch({ type: 'place-basic', locationId: loc.id })}
                  >
                    <strong>{loc.label}</strong>
                    <span>{loc.shortReward} · {ws.length}{loc.shared ? '∞' : '/1'}</span>
                  </button>
                );
              })}
            </div>

            <h4 className="ev-ph-h">Forest Locations</h4>
            <div className="ev-ph-forest-grid">
              {state.forestIds.map((fid) => {
                const def = FOREST_LOC_MAP[fid];
                const ws = state.forestWorkers[fid] ?? [];
                const legal = hasWorker && ws.length < maxForestW && !(state.players.length === 4 && ws.includes(me.id));
                return (
                  <button
                    key={fid}
                    type="button"
                    className={`ev-ph-fbtn ${legal ? 'is-legal' : ''}`}
                    disabled={!legal}
                    onClick={() => onDispatch({ type: 'place-forest', forestId: fid })}
                  >
                    <img src={def.image} alt={def.name} />
                    <span>{def.name} ({ws.length}/{maxForestW})</span>
                  </button>
                );
              })}
            </div>

            <h4 className="ev-ph-h">Events &amp; Journey</h4>
            <div className="ev-ph-loc-grid">
              {BASIC_EVENTS.map((ev) => {
                const owner = state.basicEventOwners[ev.id];
                const legal = hasWorker && !owner && canClaimBasicEvent(me, ev.id);
                return (
                  <button
                    key={ev.id}
                    type="button"
                    className={`ev-ph-loc-btn ${legal ? 'is-legal' : ''}`}
                    disabled={!legal}
                    onClick={() => onDispatch({ type: 'claim-basic-event', eventId: ev.id })}
                  >
                    <strong>{ev.name}</strong>
                    <span>{owner ? 'Claimed' : `${ev.requires} (+3)`}</span>
                  </button>
                );
              })}
              {state.specialEventIds.map((eid) => {
                const ev = SPECIAL_EVENT_MAP[eid];
                const owner = state.specialEventOwners[eid];
                const legal = hasWorker && !owner && canClaimSpecialEvent(me, eid);
                return (
                  <button
                    key={eid}
                    type="button"
                    className={`ev-ph-loc-btn ${legal ? 'is-legal' : ''}`}
                    disabled={!legal}
                    onClick={() => onDispatch({ type: 'claim-special-event', eventId: eid })}
                  >
                    <strong>{ev.name}</strong>
                    <span>{owner ? 'Claimed' : ev.requires}</span>
                  </button>
                );
              })}
              {JOURNEY_SLOTS.map((j) => {
                const ws = state.journeyWorkers[j.vp] ?? [];
                const legal = hasWorker && me.season === 'autumn' && me.hand.length >= j.vp && (j.shared || ws.length === 0);
                return (
                  <button
                    key={j.vp}
                    type="button"
                    className={`ev-ph-loc-btn ${legal ? 'is-legal' : ''}`}
                    disabled={!legal}
                    onClick={() => onDispatch({ type: 'place-journey', slotVp: j.vp })}
                  >
                    <strong>Journey +{j.vp} VP</strong>
                    <span>Discard {j.vp} (Autumn)</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'meadow' && (
          <div className="ev-ph-scroll">
            <p className="ev-ph-sub">Meadow — tap any glowing card to play directly into your city!</p>
            <div className="ev-ph-cards">
              {state.meadow.map((cid, idx) => {
                const def = cid ? EVERDELL_CARD_MAP[cid] : null;
                if (!def) return null;
                const check = isMyTurn && !state.pending ? canPlayCard(state, me, 'meadow', idx) : { ok: false };
                return (
                  <div key={`${cid}-${idx}`} className={`ev-card-wrap ${check.ok ? 'is-playable' : ''}`}>
                    <button
                      type="button"
                      className="ev-card-btn"
                      disabled={!check.ok}
                      onClick={() => onDispatch({ type: 'play-card', source: 'meadow', index: idx })}
                    >
                      <img src={def.image} alt={def.name} />
                      {check.freeVia && <span className="ev-free-tag">FREE</span>}
                    </button>
                    <button type="button" className="ev-mini-info" aria-label={`Inspect ${def.name}`} onClick={() => onInspectCard(def)}>
                      i
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'city' && (
          <div className="ev-ph-scroll">
            <h4 className="ev-ph-h">Your City ({citySpacesUsed(me.city)}/{CITY_LIMIT})</h4>
            {me.city.length === 0 ? (
              <p className="ev-ph-sub">No cards built yet.</p>
            ) : (
              <div className="ev-ph-cards is-4">
                {me.city.map((c) => {
                  const def = EVERDELL_CARD_MAP[c.defId];
                  if (!def) return null;
                  return (
                    <div key={c.uid} className="ev-card-wrap">
                      <button type="button" className="ev-card-btn" onClick={() => onInspectCard(def)}>
                        <img src={def.image} alt={def.name} />
                        {c.occupied && <span className="ev-occ-dot" title="Occupied">●</span>}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <h4 className="ev-ph-h">Your Hand ({me.hand.length}/8)</h4>
            <div className="ev-ph-cards">
              {me.hand.map((cid, idx) => {
                const def = EVERDELL_CARD_MAP[cid];
                if (!def) return null;
                const check = isMyTurn && !state.pending ? canPlayCard(state, me, 'hand', idx) : { ok: false };
                return (
                  <div key={`${cid}-${idx}`} className={`ev-card-wrap ${check.ok ? 'is-playable' : ''}`}>
                    <button
                      type="button"
                      className="ev-card-btn"
                      disabled={!check.ok}
                      onClick={() => onDispatch({ type: 'play-card', source: 'hand', index: idx })}
                    >
                      <img src={def.image} alt={def.name} />
                      {check.freeVia && <span className="ev-free-tag">FREE</span>}
                    </button>
                    <button type="button" className="ev-mini-info" aria-label={`Inspect ${def.name}`} onClick={() => onInspectCard(def)}>
                      i
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'rivals' && (
          <div className="ev-ph-scroll">
            {state.players.map((p) => {
              const sc = scores.find((s) => s.playerId === p.id)?.total ?? 0;
              return (
                <div key={p.id} className="ev-ph-rival">
                  <div>
                    <strong>{p.name} ({p.clan})</strong>
                    <div className="ev-ph-sub">
                      {p.season.toUpperCase()} · {citySpacesUsed(p.city)}/15 city · {p.hand.length} hand · {p.availableWorkers}/{p.totalWorkers} workers
                    </div>
                  </div>
                  <strong>{sc} VP</strong>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <nav className="ev-ph-tabs" aria-label="Everdell views">
        {(
          [
            ['valley', 'Valley', Compass],
            ['meadow', 'Meadow', Sparkles],
            ['city', 'City & Hand', Building2],
            ['rivals', 'Players', Users],
          ] as const
        ).map(([id, lbl, Icon]) => (
          <button key={id} type="button" className={tab === id ? 'is-active' : ''} onClick={() => setTab(id)}>
            <Icon size={18} />
            <span>{lbl}</span>
          </button>
        ))}
      </nav>
    </div>
  );
};
