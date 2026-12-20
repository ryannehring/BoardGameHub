import React, { useEffect, useState } from 'react';
import { BookOpen, Compass, Shield, Sparkles, Swords, X } from 'lucide-react';
import { FOTF_ASSETS, getFactionMiniAsset } from './assets';
import {
  BATTLE_FACE_META,
  CHARACTER_IDS,
  CHARACTERS,
  LOCATIONS,
  OBJECTIVES,
  REGIONS,
  SEARCH_FACE_META,
  SYMBOL_META,
} from './data';
import { getNazgulCountInRegion } from './engine';
import type {
  BattleDieFace,
  CharacterId,
  FateGameState,
  LocationId,
  PlayerCard,
  SearchDieFace,
  SymbolType,
} from './types';

export type InspectTarget =
  | { kind: 'location'; locationId: LocationId }
  | { kind: 'character'; characterId: CharacterId }
  | { kind: 'card'; card: PlayerCard }
  | { kind: 'rules'; tab?: 'rules' | 'characters' | 'objectives' | 'dice' };

export interface FateHelpCardProps {
  target: InspectTarget | null;
  state: FateGameState;
  onClose: () => void;
  /** Phones: what the player can do with the open card or place. A lock reason is printed, not a tooltip. */
  action?: { label: string; lock: string | null; onClick: () => void } | null;
}

export const FateHelpCard: React.FC<FateHelpCardProps> = ({ target, state, onClose, action = null }) => {
  const [tab, setTab] = useState<'rules' | 'characters' | 'objectives' | 'dice'>('rules');

  useEffect(() => {
    if (target?.kind === 'rules' && target.tab) {
      setTab(target.tab);
    }
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [target, onClose]);

  if (!target) return null;

  return (
    <div className="fotf-modal-backdrop" onClick={onClose}>
      <div
        className="fotf-help-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Fate of the Fellowship Inspector and Rules"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="fotf-help-header">
          <div className="fotf-help-title-row">
            {target.kind === 'location' && (
              <>
                <Compass size={18} color="#fbbf24" />
                <h3>{LOCATIONS[target.locationId].name}</h3>
                <span className="fotf-pill">{REGIONS[LOCATIONS[target.locationId].region].name}</span>
              </>
            )}
            {target.kind === 'character' && (
              <>
                <Shield size={18} color="#fbbf24" />
                <h3>{CHARACTERS[target.characterId].name}</h3>
                <span className="fotf-pill">{CHARACTERS[target.characterId].title}</span>
              </>
            )}
            {target.kind === 'card' && (
              <>
                <Sparkles size={18} color="#fbbf24" />
                <h3>{target.card.title}</h3>
                <span className="fotf-pill">{target.card.kind.toUpperCase()}</span>
              </>
            )}
            {target.kind === 'rules' && (
              <>
                <BookOpen size={18} color="#fbbf24" />
                <h3>Fate of the Fellowship — Guide & Reference</h3>
              </>
            )}
          </div>
          <button
            type="button"
            className="fotf-modal-close"
            onClick={onClose}
            aria-label="Close inspector modal"
          >
            <X size={16} />
          </button>
        </div>

        {target.kind === 'location' && (() => {
          const def = LOCATIONS[target.locationId];
          const loc = state.locations[target.locationId];
          const nazgulCount = getNazgulCountInRegion(state, def.region);
          const hasEye = state.eyeRegion === def.region;
          const charsHere = state.activeCharacterOrder.filter(
            (cid) => state.characters[cid].location === target.locationId
          );
          return (
            <div className="fotf-help-body">
              <p className="fotf-flavor">{def.flavor}</p>
              <div className="fotf-inspect-grid">
                <div className="fotf-inspect-box">
                  <span className="fotf-inspect-label">Site Status</span>
                  <div className="fotf-inspect-row">
                    {loc.hasHaven && (
                      <>
                        <img className="fotf-mini-32" src={FOTF_ASSETS.minis.haven} alt="Friendly Haven" />
                        <strong>Friendly Haven (Prepare & Muster +2)</strong>
                      </>
                    )}
                    {loc.hasShadowStronghold && (
                      <>
                        <img className="fotf-mini-32" src={FOTF_ASSETS.minis.stronghold} alt="Shadow Stronghold" />
                        <strong>Shadow Stronghold (Capture when cleared)</strong>
                      </>
                    )}
                    {!loc.hasHaven && !loc.hasShadowStronghold && (
                      <strong>{def.id === 'mount-doom' ? 'Mount Doom — Final Ring Objective Site' : 'Open Road / Territory'}</strong>
                    )}
                  </div>
                </div>

                <div className="fotf-inspect-box">
                  <span className="fotf-inspect-label">Forces Present</span>
                  <div className="fotf-inspect-row">
                    <img className="fotf-mini-32" src={getFactionMiniAsset(loc.friendlyFaction)} alt="Friendly troops" />
                    <span>{loc.friendlyTroops} Friendly {loc.friendlyTroops === 1 ? 'troop' : 'troops'}</span>
                  </div>
                  <div className="fotf-inspect-row">
                    <img className="fotf-mini-32" src={FOTF_ASSETS.minis.shadow} alt="Shadow troops" />
                    <span>{loc.shadowTroops} Shadow {loc.shadowTroops === 1 ? 'troop' : 'troops'}</span>
                  </div>
                </div>

                <div className="fotf-inspect-box">
                  <span className="fotf-inspect-label">Regional Sauron Presence</span>
                  <div className="fotf-inspect-row">
                    <img className="fotf-mini-32" src={FOTF_ASSETS.minis.nazgul} alt="Nazgûl" />
                    <span>{nazgulCount} {nazgulCount === 1 ? 'Nazgûl' : 'Nazgûl'} patrolling {REGIONS[def.region].name}</span>
                  </div>
                  {hasEye && (
                    <div className="fotf-inspect-row">
                      <img className="fotf-mini-32" src={FOTF_ASSETS.minis.eye} alt="Eye of Sauron" />
                      <span className="fotf-text-danger">Eye of Sauron watches this Region (+1 Search die!)</span>
                    </div>
                  )}
                </div>

                <div className="fotf-inspect-box">
                  <span className="fotf-inspect-label">Connected Roads</span>
                  <div className="fotf-tag-row">
                    {def.connections.map((cid) => (
                      <span key={cid} className="fotf-pill">{LOCATIONS[cid].name}</span>
                    ))}
                  </div>
                  {def.battleLineNext && (
                    <p className="fotf-small-note">
                      Shadow Battle Line marches toward <strong>{LOCATIONS[def.battleLineNext].name}</strong>.
                    </p>
                  )}
                </div>
              </div>

              {charsHere.length > 0 && (
                <div className="fotf-inspect-heroes">
                  <span className="fotf-inspect-label">Heroes Here</span>
                  <div className="fotf-hero-chip-row">
                    {charsHere.map((cid) => (
                      <div key={cid} className="fotf-hero-mini-chip">
                        <img className="fotf-avatar-28" src={FOTF_ASSETS.portraits[cid]} alt={CHARACTERS[cid].name} />
                        <span>{CHARACTERS[cid].name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {target.kind === 'character' && (() => {
          const def = CHARACTERS[target.characterId];
          const cState = state.characters[target.characterId];
          return (
            <div className="fotf-help-body">
              <div className="fotf-char-inspect-layout">
                <div className="fotf-char-portrait-frame">
                  <img src={FOTF_ASSETS.portraits[def.id]} alt={def.name} />
                </div>
                <div className="fotf-char-inspect-details">
                  <h4>{def.abilityName} (Once per turn)</h4>
                  <p>{def.abilitySummary}</p>
                  <h4>Passive Trait</h4>
                  <p>{def.passiveSummary}</p>
                  {cState && (
                    <p className="fotf-small-note">
                      Currently at <strong>{LOCATIONS[cState.location].name}</strong> ({REGIONS[LOCATIONS[cState.location].region].name}) · Controlled by{' '}
                      <strong>{state.players[cState.ownerPlayerIndex]?.name}</strong>.
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {target.kind === 'card' && (
          <div className="fotf-help-body">
            <p>{target.card.description}</p>
            {target.card.region && (
              <p className="fotf-small-note">
                Region Affinity: <strong>{REGIONS[target.card.region].name}</strong> (Preparing this card at a Haven in {REGIONS[target.card.region].name} grants an extra bonus token!)
              </p>
            )}
            <div className="fotf-tag-row">
              {target.card.symbols.map((sym, i) => (
                <span key={`${sym}-${i}`} className="fotf-symbol-badge">
                  <img className="fotf-tok-20" src={FOTF_ASSETS.tokens[sym]} alt={SYMBOL_META[sym].label} />
                  {SYMBOL_META[sym].label}
                </span>
              ))}
            </div>
          </div>
        )}

        {target.kind === 'rules' && (
          <div className="fotf-help-body">
            <div className="fotf-help-tabs">
              <button
                type="button"
                className={`fotf-tab-btn${tab === 'rules' ? ' is-active' : ''}`}
                onClick={() => setTab('rules')}
              >
                Turn & Rules
              </button>
              <button
                type="button"
                className={`fotf-tab-btn${tab === 'characters' ? ' is-active' : ''}`}
                onClick={() => setTab('characters')}
              >
                13 Heroes
              </button>
              <button
                type="button"
                className={`fotf-tab-btn${tab === 'objectives' ? ' is-active' : ''}`}
                onClick={() => setTab('objectives')}
              >
                Objectives
              </button>
              <button
                type="button"
                className={`fotf-tab-btn${tab === 'dice' ? ' is-active' : ''}`}
                onClick={() => setTab('dice')}
              >
                <Swords size={13} /> Dice & Symbols
              </button>
            </div>

            {tab === 'rules' && (
              <div className="fotf-rules-columns">
                <section>
                  <h4>Victory & Defeat</h4>
                  <ul>
                    <li><strong>Win:</strong> Complete all assigned Story Objectives, then bring <strong>Frodo & Sam</strong> to <strong>Mount Doom</strong> and complete <em>Destroy the One Ring</em>.</li>
                    <li><strong>Lose:</strong> The <strong>Hope Track</strong> reaches 0, or the Player Deck runs out when drawing cards.</li>
                  </ul>
                  <h4>The 4 + 1 Action Economy</h4>
                  <ul>
                    <li>On your turn, take up to <strong>4 actions</strong> with one of your characters (Primary) and <strong>1 action</strong> with your second character (Secondary).</li>
                    <li>Once you take an action with your Secondary character, your Primary character’s remaining actions end.</li>
                    <li>Each character also has a <strong>free Once-Per-Turn Ability</strong>, and <strong>Event Cards</strong> cost 0 actions!</li>
                  </ul>
                </section>
                <section>
                  <h4>6 Core Actions</h4>
                  <ul>
                    <li><strong>Travel:</strong> Move 1 step along a road (carrying up to 2 Friendly troops, or 3 for Aragorn/Éomer). Frodo triggers a <strong>Search Roll</strong> if Shadow troops, Nazgûl, or the Eye are present.</li>
                    <li><strong>Prepare:</strong> At a Friendly Haven, bank a Symbol Token (discard a matching Region card for bonus tokens!).</li>
                    <li><strong>Muster:</strong> Add 2 Friendly troops at a Haven (or 1 anywhere by spending 1 Valor token).</li>
                    <li><strong>Attack:</strong> Roll 1–3 Battle Dice (up to Friendly troop count) in a contested space.</li>
                    <li><strong>Capture:</strong> Liberate a cleared Shadow Stronghold (+1 Hope, converts to a Haven!).</li>
                    <li><strong>Share (Fellowship):</strong> Trade a card with a teammate at the same location (or same Region for Gandalf).</li>
                  </ul>
                  <h4>Dual-Banner Shadow Phase</h4>
                  <p>
                    After drawing 2 Player Cards (hand limit 7), draw Shadow Cards equal to the current <strong>Threat Rate</strong>. The banner shown on the back of the next Shadow Deck card dictates whether the drawn card resolves <strong>Crimson March</strong> (troops advance along red arrows toward Havens) or <strong>Obsidian Hunt</strong> (spawn Shadow troops & hunt Frodo with Nazgûl).
                  </p>
                </section>
              </div>
            )}

            {tab === 'characters' && (
              <div className="fotf-char-catalog">
                {CHARACTER_IDS.map((cid) => {
                  const c = CHARACTERS[cid];
                  return (
                    <div key={cid} className="fotf-char-catalog-card">
                      <img className="fotf-avatar-40" src={FOTF_ASSETS.portraits[cid]} alt={c.name} />
                      <div>
                        <strong>{c.name}</strong> <span className="fotf-muted">· {c.title}</span>
                        <p><strong>{c.abilityName}:</strong> {c.abilitySummary}</p>
                        <p className="fotf-small-note">{c.passiveSummary}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'objectives' && (
              <div className="fotf-obj-catalog">
                {state.objectives.map((o) => {
                  const def = OBJECTIVES[o.id];
                  return (
                    <div key={o.id} className={`fotf-obj-ref-card${o.completed ? ' is-done' : ''}`}>
                      <div className="fotf-obj-ref-head">
                        <strong>{o.completed ? '✓ ' : '★ '}{def.title}</strong>
                        <span className="fotf-pill">{LOCATIONS[def.location].name}</span>
                      </div>
                      <p>{def.summary}</p>
                      <p className="fotf-flavor">{def.flavor}</p>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'dice' && (
              <div className="fotf-rules-columns">
                <section>
                  <h4>4 Fellowship Symbols</h4>
                  {(['friendship', 'valor', 'cloak', 'ring'] as SymbolType[]).map((sym) => (
                    <div key={sym} className="fotf-dice-row">
                      <img className="fotf-tok-24" src={FOTF_ASSETS.tokens[sym]} alt={SYMBOL_META[sym].label} />
                      <div>
                        <strong>{SYMBOL_META[sym].label}</strong>
                        <p>{SYMBOL_META[sym].desc}</p>
                      </div>
                    </div>
                  ))}
                </section>
                <section>
                  <h4>White Battle Dice (Max 3)</h4>
                  {(['rout', 'exchange', 'overrun', 'nazgul'] as BattleDieFace[]).map((f) => (
                    <p key={f} className="fotf-small-note">
                      <strong>{BATTLE_FACE_META[f].label} ({BATTLE_FACE_META[f].badge}):</strong> {BATTLE_FACE_META[f].desc}
                    </p>
                  ))}
                  <h4>Black Search Dice (Max 7)</h4>
                  {(['slip', 'weary', 'exposed', 'recall'] as SearchDieFace[]).map((f) => (
                    <p key={f} className="fotf-small-note">
                      <strong>{SEARCH_FACE_META[f].label} ({SEARCH_FACE_META[f].badge}):</strong> {SEARCH_FACE_META[f].desc}
                    </p>
                  ))}
                </section>
              </div>
            )}
          </div>
        )}

        {action && (
          <div className="fotf-help-action">
            {action.lock && <p className="fotf-ph-reason">{action.lock}</p>}
            <button
              type="button"
              className="fotf-ph-btn is-main"
              disabled={Boolean(action.lock)}
              onClick={action.onClick}
            >
              {action.label}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
