import React, { useEffect, useState } from 'react';
import { BookOpen, Compass, Ship, Skull, X } from 'lucide-react';
import { FTK_ASSETS } from './assets';
import { FACTION_META, getMapNode, MAP_ACTION_INFO, NAV_EFFECT_INFO } from './data';
import type { FeedTheKrakenState, MapNode } from './types';

interface FeedTheKrakenHelpCardProps {
  state: FeedTheKrakenState | null;
  inspectedNode: MapNode | null;
  onClose: () => void;
}

export const FeedTheKrakenHelpCard: React.FC<FeedTheKrakenHelpCardProps> = ({
  state,
  inspectedNode,
  onClose,
}) => {
  const [tab, setTab] = useState<'inspect' | 'rules' | 'cards' | 'actions'>(
    inspectedNode ? 'inspect' : 'rules'
  );

  useEffect(() => {
    if (inspectedNode) setTab('inspect');
  }, [inspectedNode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const journey = state?.journey ?? 'quick';

  return (
    <div
      className="ftk-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Feed the Kraken Rules & Chart Inspector"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ftk-modal">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#f4d38c', letterSpacing: '0.08em' }}>
              CAPTAIN’S LOGBOOK &amp; FIELD GUIDE
            </div>
            <h2 style={{ margin: '2px 0 0', fontSize: 20, color: '#f8f3e8' }}>
              {tab === 'inspect' && inspectedNode ? inspectedNode.name : 'Feed the Kraken — Rules & Reference'}
            </h2>
          </div>
          <button
            type="button"
            className="ftk-btn is-sm"
            onClick={onClose}
            aria-label="Close rules guide"
          >
            <X size={15} /> Close
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '12px 0 14px' }}>
          {inspectedNode && (
            <button
              type="button"
              className={`ftk-btn is-sm${tab === 'inspect' ? ' is-gold' : ''}`}
              onClick={() => setTab('inspect')}
            >
              <Compass size={13} /> Space Inspector
            </button>
          )}
          <button
            type="button"
            className={`ftk-btn is-sm${tab === 'rules' ? ' is-gold' : ''}`}
            onClick={() => setTab('rules')}
          >
            <BookOpen size={13} /> Core Rules &amp; Factions
          </button>
          <button
            type="button"
            className={`ftk-btn is-sm${tab === 'cards' ? ' is-gold' : ''}`}
            onClick={() => setTab('cards')}
          >
            <Ship size={13} /> Navigation Cards
          </button>
          <button
            type="button"
            className={`ftk-btn is-sm${tab === 'actions' ? ' is-gold' : ''}`}
            onClick={() => setTab('actions')}
          >
            <Skull size={13} /> Map Actions &amp; Rituals
          </button>
        </div>

        {tab === 'inspect' && inspectedNode && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="ftk-panel" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <img
                src={
                  inspectedNode.harborWinner === 'cult'
                    ? FTK_ASSETS.pieces.kraken
                    : inspectedNode.action === 'cabin_search'
                    ? FTK_ASSETS.pieces.cabinSearch
                    : inspectedNode.action === 'flogging'
                    ? FTK_ASSETS.pieces.flogging
                    : inspectedNode.action === 'feed_the_kraken'
                    ? FTK_ASSETS.pieces.kraken
                    : FTK_ASSETS.pieces.ship
                }
                alt={inspectedNode.name}
                className="ftk-piece-ico is-lg"
                style={{ width: 52, height: 52 }}
              />
              <div>
                <div style={{ fontWeight: 800, fontSize: 15, color: '#f4d38c' }}>
                  {inspectedNode.harborWinner
                    ? `${FACTION_META[inspectedNode.harborWinner].plural} Victory Harbor`
                    : MAP_ACTION_INFO[inspectedNode.action].title}
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: '#cbd5e1', lineHeight: 1.45 }}>
                  {inspectedNode.harborWinner
                    ? FACTION_META[inspectedNode.harborWinner].summary
                    : MAP_ACTION_INFO[inspectedNode.action].description}
                </p>
              </div>
            </div>

            {!inspectedNode.harborWinner && (
              <div className="ftk-panel">
                <div style={{ fontSize: 12, fontWeight: 800, color: '#f4d38c', marginBottom: 8 }}>
                  OUTGOING SEA LANES FROM HERE
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  {(['red', 'yellow', 'blue'] as const).map((color) => {
                    const nextId = inspectedNode.edges[color];
                    const dest = nextId ? getMapNode(journey, nextId) : null;
                    return (
                      <div
                        key={color}
                        style={{
                          padding: 9,
                          borderRadius: 9,
                          background: 'rgba(9, 15, 23, 0.82)',
                          border: `1px solid ${color === 'red' ? '#f87171' : color === 'yellow' ? '#facc15' : '#38bdf8'}`,
                        }}
                      >
                        <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase' }}>
                          {color === 'red' ? 'Red (West)' : color === 'yellow' ? 'Yellow (North)' : 'Blue (East)'}
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 700, marginTop: 3 }}>
                          {dest ? dest.name : '—'}
                        </div>
                        {dest && dest.action !== 'none' && (
                          <div style={{ fontSize: 11, color: '#fde68a', marginTop: 2 }}>
                            {MAP_ACTION_INFO[dest.action].short}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'rules' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13, lineHeight: 1.55 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
              {(['sailor', 'pirate', 'cult'] as const).map((f) => (
                <div
                  key={f}
                  className="ftk-panel"
                  style={{ borderColor: FACTION_META[f].color, background: FACTION_META[f].bg }}
                >
                  <div style={{ fontWeight: 800, color: FACTION_META[f].color, marginBottom: 4 }}>
                    {FACTION_META[f].plural}
                  </div>
                  <div style={{ fontSize: 12, color: '#e2e8f0' }}>{FACTION_META[f].summary}</div>
                </div>
              ))}
            </div>

            <div className="ftk-panel">
              <strong style={{ color: '#f4d38c' }}>Turn Structure (Every Round)</strong>
              <ol style={{ margin: '6px 0 0 18px', padding: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
                <li>
                  <strong>Appoint Bridge Crew:</strong> The Captain chooses an eligible Lieutenant &amp; Navigator
                  (not Off-Duty). If fewer than 2 non-Off-Duty crew remain, all Off-Duty signs clear.
                </li>
                <li>
                  <strong>Mutiny (Secret Guns):</strong> Every other alive crewmate secretly commits 0..N guns in a
                  closed fist. Reach the threshold (<strong>3</strong> for 5–7P, <strong>4</strong> for 8–9P,{' '}
                  <strong>5</strong> for 10–11P) to overthrow the Captain! On success, ALL committed guns are discarded
                  and the top bidder takes office (outgoing Captain breaks ties). On failure, ALL guns are kept!
                </li>
                <li>
                  <strong>Secret Navigation:</strong> Captain draws 2 → seals 1 in Logbook; Lieutenant draws 2 → seals
                  1 in Logbook; Navigator receives both shuffled cards and steers with 1 — OR{' '}
                  <strong>Jumps Overboard</strong> (triggering Emergency Navigation with no Mutiny!).
                </li>
                <li>
                  <strong>Sail &amp; Resolve:</strong> Move <em>The Instabil</em> along the chosen color lane, resolve
                  any Map Action token on that space, then resolve the Navigation Card’s effect. Lieutenant &amp;
                  Navigator go Off-Duty.
                </li>
              </ol>
            </div>
          </div>
        )}

        {tab === 'cards' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
            {(Object.keys(NAV_EFFECT_INFO) as Array<keyof typeof NAV_EFFECT_INFO>).map((key) => (
              <div key={key} className="ftk-panel">
                <div style={{ fontWeight: 800, color: '#f4d38c', marginBottom: 4 }}>
                  {NAV_EFFECT_INFO[key].title}
                </div>
                <div style={{ fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.45 }}>
                  {NAV_EFFECT_INFO[key].description}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'actions' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(['cabin_search', 'flogging', 'off_with_tongue', 'feed_the_kraken'] as const).map((act) => (
              <div key={act} className="ftk-panel">
                <strong style={{ color: '#f4d38c' }}>{MAP_ACTION_INFO[act].title}:</strong>{' '}
                <span style={{ fontSize: 13, color: '#cbd5e1' }}>{MAP_ACTION_INFO[act].description}</span>
              </div>
            ))}
            <div className="ftk-panel" style={{ borderColor: 'rgba(250, 204, 21, 0.5)' }}>
              <strong style={{ color: '#fde047' }}>Cult Ritual Deck (5 Cards):</strong>
              <ul style={{ margin: '6px 0 0 18px', padding: 0, fontSize: 12.5, color: '#e2e8f0' }}>
                <li><strong>3× Conversion to Cult:</strong> Cult Leader secretly converts any non-immune player.</li>
                <li><strong>1× Cult’s Guns Stash:</strong> Cult Leader secretly distributes +3 Guns among alive crew.</li>
                <li><strong>1× Cult Cabin Search:</strong> Cult Leader inspects the current Navigation Team’s roles.</li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
