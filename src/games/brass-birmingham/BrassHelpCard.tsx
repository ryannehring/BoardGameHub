import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Factory, MapPin, Scale, X } from 'lucide-react';
import { BRASS_ASSETS } from './assets';
import {
  ALL_INDUSTRY_TYPES,
  INDUSTRY_META,
  INDUSTRY_TILES,
  LINK_EDGES,
  LOCATION_BY_ID,
} from './data';
import { isMerchantLocationActive } from './engine';
import type { BrassState, IndustryType } from './types';

export interface BrassHelpCardProps {
  state: BrassState;
  initialTab?: 'rules' | 'industries' | 'markets' | 'inspect';
  inspectLocationId?: string | null;
  onClose: () => void;
}

export const BrassHelpCard: React.FC<BrassHelpCardProps> = ({
  state,
  initialTab = 'rules',
  inspectLocationId = null,
  onClose,
}) => {
  const [tab, setTab] = useState<'rules' | 'industries' | 'markets' | 'inspect'>(
    inspectLocationId ? 'inspect' : initialTab
  );
  const [selectedIndustry, setSelectedIndustry] = useState<IndustryType>('cotton');

  useEffect(() => {
    if (inspectLocationId) setTab('inspect');
  }, [inspectLocationId]);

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

  const loc = inspectLocationId ? LOCATION_BY_ID[inspectLocationId] : null;
  const connectedEdges = loc
    ? LINK_EDGES.filter((e) => e.from === loc.id || e.to === loc.id)
    : [];

  const portalTarget = typeof document !== 'undefined' ? document.body : null;
  const modal = (
    <div
      className="bb-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Brass: Birmingham Rules and Inspector"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bb-help-modal">
        <div className="bb-help-head">
          <div className="bb-help-title-wrap">
            <span className="bb-help-kicker">VICTORIAN INDUSTRIAL COMPENDIUM</span>
            <h2>{loc && tab === 'inspect' ? loc.name : 'Brass: Birmingham — Rules & Reference'}</h2>
          </div>
          <button
            type="button"
            className="bb-icon-close"
            onClick={onClose}
            aria-label="Close Brass reference"
          >
            <X size={16} />
          </button>
        </div>

        <div className="bb-help-tabs" role="tablist">
          {loc && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'inspect'}
              className={`bb-help-tab${tab === 'inspect' ? ' is-active' : ''}`}
              onClick={() => setTab('inspect')}
            >
              <MapPin size={14} /> {loc.name}
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'rules'}
            className={`bb-help-tab${tab === 'rules' ? ' is-active' : ''}`}
            onClick={() => setTab('rules')}
          >
            <BookOpen size={14} /> Rules &amp; Actions
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'industries'}
            className={`bb-help-tab${tab === 'industries' ? ' is-active' : ''}`}
            onClick={() => setTab('industries')}
          >
            <Factory size={14} /> 45 Industry Tiles
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'markets'}
            className={`bb-help-tab${tab === 'markets' ? ' is-active' : ''}`}
            onClick={() => setTab('markets')}
          >
            <Scale size={14} /> Markets &amp; Scoring
          </button>
        </div>

        <div className="bb-help-body">
          {tab === 'inspect' && loc && (
            <div className="bb-inspect-pane">
              <div className="bb-inspect-summary">
                <span className="bb-pill">
                  {loc.isMerchant ? 'External Merchant Town' : loc.isFarmBrewery ? 'Countryside Farm Brewery' : 'West Midlands Industrial City'}
                </span>
                {loc.isMerchant && (
                  <span className="bb-pill is-gold">
                    Merchant Beer Bonus: {loc.merchantBonusLabel}
                  </span>
                )}
              </div>

              {loc.isMerchant ? (
                <div className="bb-inspect-section">
                  <h4>Merchant Demand Tiles</h4>
                  {!isMerchantLocationActive(state, loc.id) ? (
                    <p className="bb-muted">Inactive at {state.playerCount} players (opens at {loc.merchantMinPlayers}+ players).</p>
                  ) : (
                    <div className="bb-inspect-slot-grid">
                      {(state.merchants[loc.id] ?? []).map((ms) => (
                        <div key={ms.slotIndex} className="bb-inspect-slot-card">
                          <div className="bb-inspect-slot-title">
                            Slot {ms.slotIndex + 1}:{' '}
                            <strong>
                              {ms.demand === 'wild'
                                ? 'Wild (Any Good)'
                                : ms.demand === 'blank'
                                ? 'Blank (Coal Access Only)'
                                : INDUSTRY_META[ms.demand].label}
                            </strong>
                          </div>
                          <div className="bb-inspect-slot-meta">
                            {ms.beerAvailable ? '🍺 Merchant Beer Available' : 'No Beer remaining'}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="bb-inspect-section">
                  <h4>Build Slots ({loc.slots.length})</h4>
                  <div className="bb-inspect-slot-grid">
                    {loc.slots.map((slot) => {
                      const tile = state.boardTiles[loc.id]?.[slot.slotIndex];
                      const owner = tile ? state.players.find((p) => p.id === tile.ownerId) : null;
                      return (
                        <div key={slot.slotIndex} className="bb-inspect-slot-card">
                          <div className="bb-inspect-slot-title">
                            Slot {slot.slotIndex + 1}:{' '}
                            {tile ? (
                              <span style={{ color: owner?.color }}>
                                {owner?.name}&apos;s L{tile.level} {INDUSTRY_META[tile.type].label}
                              </span>
                            ) : (
                              <span>{slot.allowed.map((a) => INDUSTRY_META[a].label).join(' / ')}</span>
                            )}
                          </div>
                          {tile ? (
                            <div className="bb-inspect-slot-meta">
                              {tile.flipped ? `Flipped · ${tile.vp} VP · ${tile.linkVp} Link VP` : `Unflipped · Needs ${tile.beerToSell > 0 ? `${tile.beerToSell} Beer to Sell` : 'Resource Depletion'}`}
                              {tile.resources > 0 ? ` · ${tile.resources} ${INDUSTRY_META[tile.type].resourceName} on tile` : ''}
                            </div>
                          ) : (
                            <div className="bb-inspect-slot-meta">Open slot</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="bb-inspect-section">
                <h4>Connected Routes ({connectedEdges.length})</h4>
                <div className="bb-route-chips">
                  {connectedEdges.map((edge) => {
                    const otherId = edge.from === loc.id ? edge.to : edge.from;
                    const other = LOCATION_BY_ID[otherId];
                    const placed = state.links[edge.id];
                    const owner = placed ? state.players.find((p) => p.id === placed.ownerId) : null;
                    return (
                      <div key={edge.id} className="bb-route-chip">
                        <strong>{other?.name}</strong>
                        <span>{edge.modes.join(' + ')}</span>
                        {owner && <em style={{ color: owner.color }}>{owner.name}</em>}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'rules' && (
            <div className="bb-rules-grid">
              <div className="bb-rule-card">
                <h4>Two Eras &amp; Turn Order</h4>
                <p>
                  Play across the <strong>Canal Era</strong> and <strong>Rail Era</strong> ({state.maxRoundsPerEra} rounds each at {state.playerCount} players).
                  In <strong>Canal Round 1</strong> each player takes <strong>1 action</strong>; every round after grants <strong>2 actions</strong>.
                  At round end, turn order sorts by <strong>least money spent</strong> this round (ties preserve order), then everyone collects Income!
                </p>
              </div>
              <div className="bb-rule-card">
                <h4>The 6 Actions (Discard 1 Card Each)</h4>
                <ul>
                  <li><strong>Build (B):</strong> Location card builds in that city (no network needed); Industry card builds that type anywhere in your network; Wilds match any city/industry.</li>
                  <li><strong>Network (N):</strong> Canal Era: 1 Canal (£3). Rail Era: 1 Rail (£5 + 1 Coal) or 2 Rails (£15 + 2 Coal + 1 Beer).</li>
                  <li><strong>Develop (D):</strong> Discard 1–2 lowest tiles from your mat (1 Iron each). Pottery L1 &amp; L3 (lightbulb) cannot be Developed!</li>
                  <li><strong>Sell (S):</strong> Flip 1+ unflipped Cotton/Mfg/Pottery tiles connected to a matching Merchant, spending Beer (own Brewery anywhere, connected opponent Brewery, or Merchant Beer for its bonus!).</li>
                  <li><strong>Loan (O):</strong> Take +£30 immediately and drop 3 income levels (to the highest space of that level).</li>
                  <li><strong>Scout (C):</strong> Discard 3 cards (if holding no Wilds) to take 1 Wild Location + 1 Wild Industry.</li>
                </ul>
              </div>
              <div className="bb-rule-card">
                <h4>Resource Flow Rules</h4>
                <ul>
                  <li><strong>Coal (Networked):</strong> Must take from the closest connected Coal Mine first (free), then Coal Market (only if connected to an active Merchant!). New Coal Mines connected to a Merchant auto-sell to the market.</li>
                  <li><strong>Iron (Global):</strong> Takes from any Iron Works on the board (no connection needed!), then Iron Market. New Iron Works immediately auto-sell to the market.</li>
                  <li><strong>Beer:</strong> Your own Breweries supply Beer anywhere on the map; opponent Breweries require a link connection.</li>
                </ul>
              </div>
              <div className="bb-rule-card">
                <h4>Canal → Rail Transition</h4>
                <p>
                  After Canal Era scoring (Links + Flipped Industries), all <strong>Level 1 industries</strong> and all <strong>Canals</strong> are removed,
                  Merchant Beer is restocked, and the full deck reshuffles for 8 fresh cards per player. Level 2+ industries survive and score <em>twice</em>!
                </p>
              </div>
            </div>
          )}

          {tab === 'industries' && (
            <div className="bb-ind-catalog">
              <div className="bb-ind-pills">
                {ALL_INDUSTRY_TYPES.map((ind) => (
                  <button
                    key={ind}
                    type="button"
                    className={`bb-ind-pill${selectedIndustry === ind ? ' is-active' : ''}`}
                    onClick={() => setSelectedIndustry(ind)}
                  >
                    <img src={BRASS_ASSETS.industries[ind]} alt={INDUSTRY_META[ind].label} className="bb-tiny-icon" />
                    {INDUSTRY_META[ind].label}
                  </button>
                ))}
              </div>
              <p className="bb-ind-desc">{INDUSTRY_META[selectedIndustry].description}</p>
              <table className="bb-tile-table">
                <thead>
                  <tr>
                    <th>Lv</th>
                    <th>Qty</th>
                    <th>Cost</th>
                    <th>Coal / Iron</th>
                    <th>Prod / Beer</th>
                    <th>VP</th>
                    <th>Inc</th>
                    <th>Link</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {INDUSTRY_TILES[selectedIndustry].map((t) => (
                    <tr key={t.id}>
                      <td><strong>L{t.level}</strong></td>
                      <td>×{t.copies}</td>
                      <td>£{t.cost}</td>
                      <td>{t.coalCost}C / {t.ironCost}I</td>
                      <td>
                        {t.resourceProduced > 0
                          ? `${t.resourceProduced}${t.railEraResourceProduced && t.railEraResourceProduced !== t.resourceProduced ? ` (${t.railEraResourceProduced} Rail)` : ''}`
                          : t.beerToSell > 0
                          ? `${t.beerToSell} Beer`
                          : '0 Beer'}
                      </td>
                      <td><strong>{t.vp}</strong></td>
                      <td>+{t.incomeSteps}</td>
                      <td>{t.linkVp}</td>
                      <td>
                        {t.canalOnly ? 'Canal Only' : t.railOnly ? 'Rail Only' : t.cannotDevelop ? '💡 No Develop' : 'Both Eras'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'markets' && (
            <div className="bb-rules-grid">
              <div className="bb-rule-card">
                <h4>Income Track Brackets</h4>
                <ul>
                  <li><strong>Spaces 0–10:</strong> Levels -10 to 0 (1 space per level)</li>
                  <li><strong>Spaces 11–30:</strong> Levels +1 to +10 (2 spaces per level)</li>
                  <li><strong>Spaces 31–60:</strong> Levels +11 to +20 (3 spaces per level)</li>
                  <li><strong>Spaces 61–99:</strong> Levels +21 to +30 (4 spaces per level)</li>
                </ul>
              </div>
              <div className="bb-rule-card">
                <h4>Coal &amp; Iron Markets</h4>
                <ul>
                  <li><strong>Coal Market:</strong> 14 spaces (£1–£7 pairs, £8 overflow). Starts with 13 cubes.</li>
                  <li><strong>Iron Market:</strong> 10 spaces (£1–£5 pairs, £6 overflow). Starts with 8 cubes.</li>
                  <li>Auto-sold cubes fill the highest-priced empty slots first for instant cash!</li>
                </ul>
              </div>
              <div className="bb-rule-card">
                <h4>Era Scoring &amp; Tiebreakers</h4>
                <p>
                  At the end of each Era, each of your Links scores the total <strong>Link VP icons</strong> printed on all flipped industries (and active Merchants = 2) at both ends.
                  Then every flipped Industry scores its printed VP. Tiebreakers: Highest Income Level → Most Money → Turn Order.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
  return portalTarget ? createPortal(modal, portalTarget) : modal;
};
