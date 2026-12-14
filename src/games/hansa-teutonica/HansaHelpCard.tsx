import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Award, BookOpen, Compass, MapPin, ScrollText, X } from 'lucide-react';
import { HANSA_ASSETS } from './assets';
import {
  ABILITY_META,
  ALL_ABILITY_TRACKS,
  BONUS_MARKER_META,
  CITY_BY_ID,
  CITY_ROUTES,
  PRIVILEGE_META,
  getCityOfficeDefs,
} from './data';
import { getCityController, getPlayerById, isCityCompleted } from './engine';
import type { BonusMarkerKind, HansaState } from './types';

export interface HansaHelpCardProps {
  state: HansaState;
  initialTab?: 'inspect' | 'rules' | 'desk' | 'bonuses';
  inspectCityId?: string | null;
  onClose: () => void;
}

const ALL_BONUS_KINDS: BonusMarkerKind[] = [
  'extra-post',
  'exchange-offices',
  'move-3',
  'develop',
  'actions-3',
  'actions-4',
];

export const HansaHelpCard: React.FC<HansaHelpCardProps> = ({
  state,
  initialTab = 'rules',
  inspectCityId = null,
  onClose,
}) => {
  const [tab, setTab] = useState<'inspect' | 'rules' | 'desk' | 'bonuses'>(
    inspectCityId ? 'inspect' : initialTab
  );

  useEffect(() => {
    if (inspectCityId) setTab('inspect');
  }, [inspectCityId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const city = inspectCityId ? CITY_BY_ID[inspectCityId] : null;
  const cityControllerId = city ? getCityController(state, city.id) : null;
  const cityController = cityControllerId ? getPlayerById(state, cityControllerId) : null;

  const portalTarget = typeof document !== 'undefined' ? document.body : null;
  const modal = (
    <div
      className="ht-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Hansa Teutonica Rules and City Inspector"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ht-help-modal">
        <div className="ht-modal-head">
          <div>
            <span className="ht-modal-kicker">HANSEATIC LEAGUE COMPENDIUM</span>
            <h2>
              {city && tab === 'inspect' ? city.name : 'Hansa Teutonica: Big Box — Rules & Reference'}
            </h2>
          </div>
          <button
            type="button"
            className="ht-icon-close"
            onClick={onClose}
            aria-label="Close Hansa Teutonica reference"
          >
            <X size={16} />
          </button>
        </div>

        <div className="ht-tabs" role="tablist">
          {city && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'inspect'}
              className={`ht-tab${tab === 'inspect' ? ' is-active' : ''}`}
              onClick={() => setTab('inspect')}
            >
              <MapPin size={14} /> {city.name}
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'rules'}
            className={`ht-tab${tab === 'rules' ? ' is-active' : ''}`}
            onClick={() => setTab('rules')}
          >
            <BookOpen size={14} /> Core Rules
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'desk'}
            className={`ht-tab${tab === 'desk' ? ' is-active' : ''}`}
            onClick={() => setTab('desk')}
          >
            <ScrollText size={14} /> Writing Desk
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'bonuses'}
            className={`ht-tab${tab === 'bonuses' ? ' is-active' : ''}`}
            onClick={() => setTab('bonuses')}
          >
            <Award size={14} /> 15 Bonus Markers &amp; Scoring
          </button>
        </div>

        <div className="ht-modal-body">
          {tab === 'inspect' && city && (
            <div className="ht-inspect-pane">
              <div className="ht-pill-row">
                <span className="ht-pill">
                  {isCityCompleted(state, city.id) ? 'Completed City' : 'Open Hanseatic City'}
                </span>
                {cityController ? (
                  <span className="ht-pill" style={{ borderColor: cityController.colorHex }}>
                    Controlled by <strong style={{ color: cityController.colorHex }}>{cityController.name}</strong> (Tiebreaker: rightmost office)
                  </span>
                ) : (
                  <span className="ht-pill">Uncontrolled</span>
                )}
                {city.upgradeTrack && (
                  <span className="ht-pill is-gold">
                    Upgrade City: {ABILITY_META[city.upgradeTrack].name}
                  </span>
                )}
                {city.isEastWest && (
                  <span className="ht-pill is-crimson">East–West Endpoint (7 / 4 / 2 PP)</span>
                )}
                {city.isCoellen && (
                  <span className="ht-pill is-gold">Coellen Special Table (7 / 8 / 9 / 11 PP)</span>
                )}
              </div>

              <div className="ht-inspect-section">
                <h4>Trading Post Offices (Filled Left → Right)</h4>
                <div className="ht-slot-grid">
                  {getCityOfficeDefs(city, state.mapVariant).map((slotDef, idx) => {
                    const occ = state.cityOffices[city.id]?.[idx];
                    const owner = occ ? getPlayerById(state, occ.ownerId) : null;
                    const pMeta = PRIVILEGE_META[slotDef.privilege];
                    return (
                      <div key={slotDef.slotIndex} className="ht-slot-card">
                        <div className="ht-slot-top">
                          <span
                            className="ht-priv-swatch"
                            style={{ background: pMeta.fill, color: pMeta.text, borderColor: pMeta.stroke }}
                          >
                            {pMeta.label}
                          </span>
                          <strong>
                            Slot {idx + 1} · {slotDef.pieceType === 'merchant' ? 'Merchant (Disc)' : 'Trader (Cube)'}
                          </strong>
                        </div>
                        <div className="ht-slot-meta">
                          {owner ? (
                            <span style={{ color: owner.colorHex, fontWeight: 700 }}>
                              Occupied by {owner.name} ({occ!.pieceType === 'merchant' ? 'Disc' : 'Cube'})
                            </span>
                          ) : (
                            <span>
                              Open{slotDef.firstOfficeVp ? ` · Grants +${slotDef.firstOfficeVp} PP immediately!` : ''}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {(state.cityAnnexes[city.id]?.length ?? 0) > 0 && (
                <div className="ht-inspect-section">
                  <h4>Bonus Marker Annexes</h4>
                  <div className="ht-pill-row">
                    {state.cityAnnexes[city.id].map((anx) => {
                      const owner = getPlayerById(state, anx.ownerId);
                      return (
                        <span key={anx.markerId} className="ht-pill" style={{ borderColor: owner.colorHex }}>
                          {owner.name}&apos;s Annex ({anx.pieceType === 'merchant' ? 'Disc' : 'Cube'})
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="ht-inspect-section">
                <h4>Connected Trade Routes ({CITY_ROUTES[city.id]?.length ?? 0})</h4>
                <div className="ht-route-chips">
                  {(CITY_ROUTES[city.id] ?? []).map((r) => {
                    const otherId = r.from === city.id ? r.to : r.from;
                    const other = CITY_BY_ID[otherId];
                    const bm = state.routeBonusMarkers[r.id];
                    const occCount = (state.routeSpaces[r.id] ?? []).filter(Boolean).length;
                    return (
                      <div key={r.id} className="ht-route-chip">
                        <Compass size={13} />
                        <strong>{other.name}</strong>
                        <span>
                          {occCount}/{r.spaces} spaces
                        </span>
                        {bm && <em>★ {BONUS_MARKER_META[bm.kind].shortTitle}</em>}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'rules' && (
            <div className="ht-rules-grid">
              <div className="ht-rule-card">
                <h4>5 Core Actions (1 Action Each)</h4>
                <ul>
                  <li>
                    <strong>Place Tradesman (1):</strong> Place 1 Trader cube or Merchant disc from Personal Supply onto any empty route space.
                  </li>
                  <li>
                    <strong>Displace Opponent (2):</strong> Bump an opponent off a route space by placing your piece + paying <strong>1 extra piece</strong> to Stock (for a cube) or <strong>2 extra pieces</strong> (for a disc). The displaced opponent immediately places their piece + 1 or 2 free pieces from Stock onto the nearest adjacent route!
                  </li>
                  <li>
                    <strong>Move Tradesmen (3):</strong> Relocate up to <strong>Liber Sophiae</strong> (2–5) of your own route pieces to any empty route spaces.
                  </li>
                  <li>
                    <strong>Income / Bursa (4):</strong> Move up to <strong>Bursa</strong> (3, 5, 7, or ALL) pieces from General Stock into Personal Supply.
                  </li>
                  <li>
                    <strong>Claim Route (5):</strong> When every space on a route holds your pieces, score +1 PP to whoever controls each endpoint, grab any Bonus Marker, then either establish an Office, develop an Upgrade City&apos;s ability, or score Coellen (via Coellen–Warburg)!
                  </li>
                </ul>
              </div>
              <div className="ht-rule-card">
                <h4>City Control &amp; Endgame Triggers</h4>
                <ul>
                  <li>
                    <strong>City Control:</strong> Most offices in a city (printed + annexes). Ties are always won by the <strong>rightmost</strong> printed office!
                  </li>
                  <li>
                    <strong>Immediate Endgame Triggers:</strong> Game ends immediately when (1) any player hits <strong>20+ PP</strong>, (2) <strong>10 cities</strong> are completed, or (3) the Bonus Marker stack runs out when replenishing at end of turn.
                  </li>
                  <li>
                    <strong>East–West Route:</strong> Connect Arnheim ↔ Stendal via a chain of cities with your offices for <strong>7 / 4 / 2 PP</strong>!
                  </li>
                </ul>
              </div>
            </div>
          )}

          {tab === 'desk' && (
            <div className="ht-desk-ref-grid">
              {ALL_ABILITY_TRACKS.map((tr) => {
                const meta = ABILITY_META[tr];
                return (
                  <div key={tr} className="ht-rule-card ht-desk-ref-card">
                    <div className="ht-ref-head">
                      <img src={HANSA_ASSETS.trackIcon(tr)} alt="" className="ht-ref-icon" />
                      <div>
                        <h4>{meta.name}</h4>
                        <span>Upgrade City: {meta.cityName}</span>
                      </div>
                    </div>
                    <p>{meta.summary}</p>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'bonuses' && (
            <div className="ht-rules-grid">
              <div className="ht-rule-card">
                <h4>15 Big Box Bonus Markers</h4>
                <p className="ht-muted">
                  3 Gold Starting Markers begin on the 3 Taverns; 12 Regular Markers form the draw stack. Spend a Bonus Marker as a free action on any turn (even the turn acquired).
                </p>
                <ul>
                  {ALL_BONUS_KINDS.map((kind) => (
                    <li key={kind}>
                      <strong>{BONUS_MARKER_META[kind].title}:</strong> {BONUS_MARKER_META[kind].description}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="ht-rule-card">
                <h4>Final Scoring Breakdown</h4>
                <ul>
                  <li><strong>In-Game PP:</strong> Control bonuses, corner (+1) cities, East–West (7/4/2).</li>
                  <li><strong>Maxed Abilities:</strong> +4 PP each for maxing Actiones, Privilegium, Liber Sophiae, or Bursa (Clavis Urbis does NOT give +4 PP).</li>
                  <li><strong>Bonus Markers Collected (used + unused):</strong> 1→1 · 2–3→3 · 4–5→6 · 6–7→10 · 8–9→15 · 10+→21 PP.</li>
                  <li><strong>Coellen Special Niches:</strong> 7, 8, 9, or 11 PP for your Merchant discs there.</li>
                  <li><strong>Controlled Cities:</strong> +2 PP per city you control.</li>
                  <li><strong>Largest Connected Network:</strong> (Cities in your largest connected chain) × <strong>Clavis Urbis</strong> (1× to 4×).</li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return portalTarget ? createPortal(modal, portalTarget) : modal;
};
