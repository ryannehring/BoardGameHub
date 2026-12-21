import React from 'react';
import { X } from 'lucide-react';
import { EVENT_CARD_BY_ID, EVENT_CARDS } from '../cardsData';
import { COMPANIONS, MINIONS } from '../mapData';
import type { CompanionId, MinionId } from '../types';
import { CharacterCardSprite, EventCardSprite } from '../WotrCardArt';
import type { ZoomModalTarget } from '../viewHelpers';

export const WotrZoomModal: React.FC<{
  target: NonNullable<ZoomModalTarget>;
  onPlayEvent?: () => void;
  /** Phones: one button per die that can play the card, or the printed reason none can. */
  phonePlay?: { options: Array<{ label: string; run: () => void }>; reason: string | null };
  onClose: () => void;
}> = ({ target, onPlayEvent, phonePlay, onClose }) => {
  return (
    <div className="modal-backdrop wotr-zoom-backdrop" role="dialog" aria-modal="true" aria-label="Card preview" style={{ zIndex: 220 }} onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 660, display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}
        onClick={(e) => e.stopPropagation()}
      >
        {target.kind === 'event' ? (
          (() => {
            const c = EVENT_CARD_BY_ID[target.cardId];
            if (!c) return null;
            return (
              <>
                <EventCardSprite cardId={c.id} width={260} />
                <div style={{ flex: 1, minWidth: 230 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <div>
                      <div style={{ fontSize: 11, color: '#fde68a', fontWeight: 800 }}>
                        {c.deck.toUpperCase()} #{c.number} • {c.eventIcon.toUpperCase()} DIE
                      </div>
                      <h2 className="modal-title" style={{ margin: '4px 0 8px' }}>
                        {c.name}
                      </h2>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ flexShrink: 0 }}
                      aria-label="Close"
                      onClick={onClose}
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <div className="wotr-panel" style={{ marginBottom: 10 }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#93c5fd' }}>EVENT EFFECT</div>
                    <p style={{ margin: '4px 0 0', fontSize: 13 }}>{c.eventSummary}</p>
                  </div>
                  <div className="wotr-panel">
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#fca5a5' }}>
                      COMBAT EFFECT — [{c.initiative}] {c.combatName}
                    </div>
                    <p style={{ margin: '4px 0 0', fontSize: 13 }}>{c.combatSummary}</p>
                  </div>
                  {phonePlay && (
                    <div className="wotr-ph-play">
                      {phonePlay.options.map((o) => (
                        <button key={o.label} type="button" className="wotr-ph-btn is-main" onClick={o.run}>
                          {o.label}
                        </button>
                      ))}
                      {phonePlay.reason && <span className="wotr-ph-lock">{phonePlay.reason}</span>}
                    </div>
                  )}
                  {onPlayEvent && (
                    <button
                      type="button"
                      className="btn btn-success"
                      style={{ marginTop: 12, width: '100%' }}
                      onClick={onPlayEvent}
                    >
                      Play Event Card
                    </button>
                  )}
                </div>
              </>
            );
          })()
        ) : target.kind === 'companion' ? (
          (() => {
            const c = COMPANIONS[target.id];
            return (
              <>
                <CharacterCardSprite kind="companion" id={c.id} width={250} />
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <h2 className="modal-title" style={{ margin: 0 }}>
                      {c.name}
                    </h2>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ flexShrink: 0 }}
                      aria-label="Close"
                      onClick={onClose}
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <div style={{ fontSize: 12, color: '#93c5fd', margin: '4px 0 10px' }}>
                    {c.title} • Level {c.level} • Leadership {c.leadership}
                  </div>
                  <p style={{ fontSize: 13.5, lineHeight: 1.5 }}>{c.abilitySummary}</p>
                </div>
              </>
            );
          })()
        ) : target.kind === 'minion' ? (
          (() => {
            const m = MINIONS[target.id];
            return (
              <>
                <CharacterCardSprite kind="minion" id={m.id} width={250} />
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <h2 className="modal-title" style={{ margin: 0, color: '#fca5a5' }}>
                      {m.name}
                    </h2>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ flexShrink: 0 }}
                      aria-label="Close"
                      onClick={onClose}
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <div style={{ fontSize: 12, color: '#fde68a', margin: '4px 0 8px' }}>
                    {m.title} • Leadership {m.leadership} • Summon: {m.summonRequirement}
                  </div>
                  <p style={{ fontSize: 13.5, lineHeight: 1.5 }}>{m.abilitySummary}</p>
                </div>
              </>
            );
          })()
        ) : (
          <>
            <CharacterCardSprite kind="ring_bearers" width={250} />
            <div style={{ flex: 1, minWidth: 220 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <h2 className="modal-title" style={{ margin: 0, color: '#fde68a' }}>
                  The Ring-bearers (Frodo &amp; Samwise)
                </h2>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ flexShrink: 0 }}
                  aria-label="Close"
                  onClick={onClose}
                >
                  <X size={15} />
                </button>
              </div>
              <p style={{ fontSize: 13.5, lineHeight: 1.5 }}>
                Carry the One Ring from Rivendell to the Crack of Doom (Step 5 of the Mordor Track). If
                Corruption reaches 12, Sauron reclaims the Ring and wins immediately!
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export const WotrReferenceModal: React.FC<{
  tab: 'rules' | 'characters' | 'cards';
  setTab: (t: 'rules' | 'characters' | 'cards') => void;
  deckFilter: 'all' | 'fp' | 'shadow';
  setDeckFilter: (f: 'all' | 'fp' | 'shadow') => void;
  onZoom: (z: ZoomModalTarget) => void;
  onClose: () => void;
}> = ({ tab, setTab, deckFilter, setDeckFilter, onZoom, onClose }) => {
  return (
    <div className="modal-backdrop wotr-ref-backdrop" role="dialog" aria-modal="true" aria-label="War of the Ring reference" style={{ zIndex: 210 }} onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 920, maxHeight: '86dvh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'rules' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setTab('rules')}
            >
              Rules &amp; Victory
            </button>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'characters' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setTab('characters')}
            >
              Companions &amp; Minions (14)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'cards' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setTab('cards')}
            >
              All 96 Event Cards
            </button>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ flexShrink: 0 }}
            aria-label="Close"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        {tab === 'rules' && (
          <div style={{ fontSize: 13.5, lineHeight: 1.55, color: '#e2e8f0', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="wotr-panel">
              <strong style={{ color: '#fde68a' }}>Four Ways to Win</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: 20 }}>
                <li><strong>Ring Destroyed (Free Peoples Instant Win):</strong> Reach Step 5 (Crack of Doom) on the Mordor Track with less than 12 Corruption.</li>
                <li><strong>Ring Corrupted (Shadow Instant Win):</strong> Inflict 12 Corruption on the Ring-bearers.</li>
                <li><strong>Shadow Military Victory (Phase 6):</strong> Control <strong>10+ VP</strong> of Free Peoples Strongholds (2 VP) &amp; Cities (1 VP).</li>
                <li><strong>Free Peoples Military Victory (Phase 6):</strong> Control <strong>4+ VP</strong> of Shadow Strongholds (2 VP) &amp; Cities (1 VP).</li>
              </ul>
            </div>
            <div className="wotr-panel">
              <strong style={{ color: '#93c5fd' }}>Action Dice, Politics &amp; Borders</strong>
              <p style={{ margin: '6px 0 0' }}>
                Nations begin at Peace on Steps 1–3 of the Political Track. Passive Free Peoples Nations
                activate when Shadow crosses their borders, attacks their armies, or a Companion enters one
                of their Cities/Strongholds. Only <strong>Active</strong> Nations can advance onto{' '}
                <strong>At War</strong>, and only Nations <strong>At War</strong> may cross foreign borders,
                attack, or muster troops!
              </p>
              <p style={{ margin: '6px 0 0' }}>
                One <strong>Character</strong> die moves any or all of your characters, each once. Free Peoples
                Companions outside the Fellowship move up to their Level; Companions leaving a region together
                for the same place go as far as the highest Level among them. Nazgûl (the Witch-king too) fly
                anywhere except into an unbesieged Free Peoples Stronghold, the Mouth of Sauron moves up to 3
                regions, and Saruman never leaves Orthanc.
              </p>
            </div>
            <div className="wotr-panel">
              <strong style={{ color: '#fca5a5' }}>The Hunt &amp; Mordor Track</strong>
              <p style={{ margin: '6px 0 0' }}>
                Each time the Fellowship moves with a Character / Will of the West die, that die enters the
                Hunt Box. Outside Mordor, Shadow rolls up to 5 dice (1 per Eye in the Hunt Box, hitting on 6+
                reduced by prior FP Fellowship moves this round) to draw a Hunt Tile. Declare the Fellowship in
                Minas Morgul or Morannon during the Fellowship Phase to enter the 5-step Mordor Track!
              </p>
            </div>
          </div>
        )}

        {tab === 'characters' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'center' }}>
            <CharacterCardSprite kind="ring_bearers" width={126} onClick={() => onZoom({ kind: 'ring_bearers' })} />
            {(Object.keys(COMPANIONS) as CompanionId[]).map((cid) => (
              <CharacterCardSprite
                key={cid}
                kind="companion"
                id={cid}
                width={126}
                onClick={() => onZoom({ kind: 'companion', id: cid })}
              />
            ))}
            {(Object.keys(MINIONS) as MinionId[]).map((mid) => (
              <CharacterCardSprite
                key={mid}
                kind="minion"
                id={mid}
                width={126}
                onClick={() => onZoom({ kind: 'minion', id: mid })}
              />
            ))}
          </div>
        )}

        {tab === 'cards' && (
          <div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              {(['all', 'fp', 'shadow'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`btn btn-sm ${deckFilter === f ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setDeckFilter(f)}
                >
                  {f === 'all' ? 'All 96 Cards' : f === 'fp' ? 'Free Peoples (48)' : 'Shadow (48)'}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
              {EVENT_CARDS.filter((c) => deckFilter === 'all' || c.side === deckFilter).map((c) => (
                <EventCardSprite
                  key={c.id}
                  cardId={c.id}
                  width={118}
                  onClick={() => onZoom({ kind: 'event', cardId: c.id })}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
