import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Award, Check, Eye, Info, LayoutGrid, Map as MapIcon, RotateCcw, RotateCw, ScrollText, Users, X } from 'lucide-react';
import { PanZoomStage, type PanZoomHandle } from '../../hub/PanZoomStage';
import { ALL_ANIMALS, ALL_HABITATS, ANIMAL_META, CASCADIA_ASSETS, HABITAT_META } from './assets';
import { CascadiaBoard, getBoardBounds } from './CascadiaBoard';
import { HABITAT_TILES, getScoringCard } from './data';
import { getLegalTokenCoords, getMarketOverpopulation, largestHabitatCorridor, scoreAnimal } from './engine';
import type { Animal, AxialCoord, CascadiaAction, CascadiaPlayer, CascadiaState, PlacedTile } from './types';

type PhoneTab = 'map' | 'market' | 'scoring' | 'rivals';

interface CascadiaPhoneProps {
  state: CascadiaState;
  me: CascadiaPlayer;
  isMyTurn: boolean;
  menu: React.ReactNode;
  pendingSpot: AxialCoord | null;
  pendingRotation: number;
  selectedTileSlot: number | null;
  selectedTokenSlot: number | null;
  onSelectTileSlot: (i: number) => void;
  onSelectTokenSlot: (i: number) => void;
  onSelectSpot: (q: number, r: number) => void;
  onRotate: (delta: number) => void;
  onDispatch: (action: CascadiaAction) => void;
  onInspectScoring: (animal: Animal) => void;
  onInspectTile: (tile: PlacedTile) => void;
  onOpenLog: () => void;
}

export const CascadiaPhone: React.FC<CascadiaPhoneProps> = ({
  state,
  me,
  isMyTurn,
  menu,
  pendingSpot,
  pendingRotation,
  selectedTileSlot,
  selectedTokenSlot,
  onSelectTileSlot,
  onSelectTokenSlot,
  onSelectSpot,
  onRotate,
  onDispatch,
  onInspectScoring,
  onInspectTile,
  onOpenLog,
}) => {
  const [tab, setTab] = useState<PhoneTab>('map');
  const [viewingRivalIdx, setViewingRivalIdx] = useState<number | null>(null);
  const [wipeOpen, setWipeOpen] = useState(false);
  const [wipeSlots, setWipeSlots] = useState<number[]>([]);
  const pzRef = useRef<PanZoomHandle>(null);

  const active = state.players[state.activePlayerIndex];
  const viewedPlayer = viewingRivalIdx !== null ? state.players[viewingRivalIdx] : me;
  const over = getMarketOverpopulation(state.market);

  const bounds = useMemo(
    () => getBoardBounds(viewedPlayer, isMyTurn && viewingRivalIdx === null && state.turnStep === 'place-tile'),
    [viewedPlayer, isMyTurn, viewingRivalIdx, state.turnStep]
  );

  // Switch cleanly to Market when it becomes our draft turn, and back to Map when placing!
  useEffect(() => {
    if (!isMyTurn) return;
    if (state.turnStep === 'draft') setTab('market');
    else setTab('map');
    setViewingRivalIdx(null);
  }, [isMyTurn, state.turnStep]);

  const legalTokenCount = useMemo(
    () => (state.draftedToken ? getLegalTokenCoords(me.board, state.draftedToken).length : 0),
    [me.board, state.draftedToken]
  );

  const draftedDef = state.draftedTileDefId !== null ? HABITAT_TILES[state.draftedTileDefId] : null;
  const liveAnimalTotal = ALL_ANIMALS.reduce(
    (s, a) => s + scoreAnimal(me.board, a, state.scoringConfig.cards[a]),
    0
  );

  const toggleWipeSlot = (i: number) => {
    setWipeSlots((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]));
  };

  return (
    <div className="cas-phone">
      {/* Compact Sticky Top HUD */}
      <header className="cas-ph-top">
        <div className="cas-ph-title">
          <strong>Cascadia</strong>
          <span className="cas-ph-sub">
            Turn {state.round}/{state.totalRounds} · {isMyTurn ? 'Your turn' : `${active.name}`}
          </span>
        </div>
        <div className="cas-ph-hud-pills">
          <span className="cas-ph-pill" title="Your Nature Tokens">
            <img src={CASCADIA_ASSETS.tokens.nature} alt="" />
            {me.natureTokens}
          </span>
          <span className="cas-ph-pill is-gold" title="Estimated wildlife pts">
            {liveAnimalTotal}
          </span>
          <button
            type="button"
            className="cas-icon-btn"
            onClick={onOpenLog}
            aria-label="Open Chronicle log"
          >
            <ScrollText size={17} />
          </button>
          {menu}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="cas-ph-body">
        {tab === 'map' && (
          <div className="cas-ph-map-wrap">
            {viewingRivalIdx !== null && (
              <div className="cas-ph-banner">
                <span>Viewing {viewedPlayer.name}&apos;s map</span>
                <button type="button" className="cas-btn-xs" onClick={() => setViewingRivalIdx(null)}>
                  <Eye size={13} /> My Map
                </button>
              </div>
            )}
            <PanZoomStage
              ref={pzRef}
              className="cas-ph-pz"
              contentWidth={Math.max(400, bounds.width)}
              contentHeight={Math.max(400, bounds.height)}
              maxScale={2.2}
            >
              <div style={{ width: Math.max(400, bounds.width), height: Math.max(400, bounds.height) }}>
                <CascadiaBoard
                  player={viewedPlayer}
                  interactive={isMyTurn && viewingRivalIdx === null}
                  turnStep={state.turnStep}
                  draftedTileDefId={state.draftedTileDefId}
                  draftedToken={state.draftedToken}
                  pendingSpot={pendingSpot}
                  pendingRotation={pendingRotation}
                  onSelectSpot={onSelectSpot}
                  onPlaceToken={(q, r) => onDispatch({ type: 'place-token', q, r })}
                  onInspectTile={onInspectTile}
                />
              </div>
            </PanZoomStage>

            {/* Thumb-friendly action dock above bottom tabs */}
            {isMyTurn && viewingRivalIdx === null && state.turnStep === 'place-tile' && draftedDef && (
              <div className="cas-ph-action-dock">
                <div className="cas-ph-dock-info">
                  <img
                    src={draftedDef.image}
                    alt="Drafted tile"
                    style={{ transform: `rotate(${pendingRotation * 60}deg)` }}
                  />
                  <span>
                    {pendingSpot ? 'Rotate or confirm placement' : 'Tap a glowing hex to place tile'}
                  </span>
                </div>
                <div className="cas-ph-dock-btns">
                  <button type="button" className="cas-btn" onClick={() => onRotate(-1)} aria-label="Rotate left">
                    <RotateCcw size={16} />
                  </button>
                  <button type="button" className="cas-btn" onClick={() => onRotate(1)} aria-label="Rotate right">
                    <RotateCw size={16} />
                  </button>
                  <button
                    type="button"
                    className="cas-btn is-primary"
                    disabled={!pendingSpot}
                    onClick={() =>
                      pendingSpot &&
                      onDispatch({
                        type: 'place-tile',
                        q: pendingSpot.q,
                        r: pendingSpot.r,
                        rotation: pendingRotation,
                      })
                    }
                  >
                    <Check size={16} /> Place
                  </button>
                </div>
              </div>
            )}

            {isMyTurn && viewingRivalIdx === null && state.turnStep === 'place-token' && state.draftedToken && (
              <div className="cas-ph-action-dock">
                <div className="cas-ph-dock-info">
                  <img src={CASCADIA_ASSETS.tokens[state.draftedToken]} alt={state.draftedToken} />
                  <span>
                    {legalTokenCount > 0
                      ? `Tap a glowing ${ANIMAL_META[state.draftedToken].label} tile (${legalTokenCount})`
                      : `No space for ${ANIMAL_META[state.draftedToken].label}`}
                  </span>
                </div>
                <button
                  type="button"
                  className="cas-btn is-muted"
                  onClick={() => onDispatch({ type: 'discard-token' })}
                >
                  <X size={15} /> Return
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'market' && (
          <div className="cas-ph-scroll">
            <div className="cas-ph-market-bar">
              <span>{state.tileBag.length} tiles left</span>
              {isMyTurn && state.turnStep === 'draft' && over?.count === 3 && !state.usedOptionalWipeThisTurn && (
                <button
                  type="button"
                  className="cas-btn-xs is-warn"
                  onClick={() => onDispatch({ type: 'wipe-overpopulation' })}
                >
                  Clear 3 {ANIMAL_META[over.animal].label}
                </button>
              )}
              {isMyTurn && state.turnStep === 'draft' && (me.natureTokens > 0 || state.natureDecoupleActive) && (
                <div className="cas-ph-nature-btns">
                  {state.natureDecoupleActive ? (
                    <button
                      type="button"
                      className="cas-btn-xs is-active"
                      onClick={() => onDispatch({ type: 'cancel-nature-decouple' })}
                    >
                      Cancel Decouple
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="cas-btn-xs"
                      onClick={() => onDispatch({ type: 'use-nature-decouple' })}
                    >
                      Decouple (1)
                    </button>
                  )}
                  {!state.natureDecoupleActive && me.natureTokens > 0 && (
                    <button
                      type="button"
                      className="cas-btn-xs"
                      onClick={() => { setWipeOpen((v) => !v); setWipeSlots([]); }}
                    >
                      Wipe (1)
                    </button>
                  )}
                </div>
              )}
            </div>

            {wipeOpen && (
              <div className="cas-ph-wipe-bar">
                <span>Tap tokens to replace, then confirm:</span>
                <button
                  type="button"
                  className="cas-btn-xs is-primary"
                  disabled={wipeSlots.length === 0}
                  onClick={() => {
                    onDispatch({ type: 'use-nature-wipe', slots: wipeSlots });
                    setWipeOpen(false);
                    setWipeSlots([]);
                  }}
                >
                  Replace {wipeSlots.length}
                </button>
              </div>
            )}

            <div className="cas-ph-market-grid">
              {state.market.map((slot, i) => {
                const def = slot.tileDefId !== null ? HABITAT_TILES[slot.tileDefId] : null;
                const tok = slot.token;
                const isTileSel = state.natureDecoupleActive && selectedTileSlot === i;
                const isTokSel = state.natureDecoupleActive && selectedTokenSlot === i;
                const isWipeSel = wipeOpen && wipeSlots.includes(i);
                return (
                  <div key={i} className={`cas-ph-pair ${isWipeSel ? 'is-wipe' : ''}`}>
                    <div className="cas-ph-pair-tile">
                      {def && (
                        <button
                          type="button"
                          className={`cas-ph-pick ${isTileSel ? 'is-selected' : ''}`}
                          disabled={!isMyTurn || state.turnStep !== 'draft' || wipeOpen}
                          onClick={() => {
                            if (state.natureDecoupleActive) {
                              onSelectTileSlot(i);
                            } else {
                              onDispatch({ type: 'draft-pair', tileSlot: i, tokenSlot: i });
                            }
                          }}
                        >
                          <img src={def.image} alt={`Habitat tile ${def.id}`} />
                          {def.keystone && <span className="cas-ks-dot" title="Keystone">★</span>}
                        </button>
                      )}
                    </div>
                    <div className="cas-ph-pair-tok">
                      {tok && (
                        <button
                          type="button"
                          className={`cas-ph-pick is-tok ${isTokSel ? 'is-selected' : ''}`}
                          disabled={!isMyTurn || state.turnStep !== 'draft'}
                          onClick={() => {
                            if (wipeOpen) {
                              toggleWipeSlot(i);
                            } else if (state.natureDecoupleActive) {
                              onSelectTokenSlot(i);
                            } else {
                              onDispatch({ type: 'draft-pair', tileSlot: i, tokenSlot: i });
                            }
                          }}
                        >
                          <img src={CASCADIA_ASSETS.tokens[tok]} alt={tok} />
                        </button>
                      )}
                    </div>
                    {isMyTurn && state.turnStep === 'draft' && !state.natureDecoupleActive && !wipeOpen && def && tok && (
                      <button
                        type="button"
                        className="cas-btn-xs is-primary cas-ph-take-btn"
                        onClick={() => onDispatch({ type: 'draft-pair', tileSlot: i, tokenSlot: i })}
                      >
                        Draft Pair {i + 1}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {isMyTurn && state.turnStep === 'draft' && state.natureDecoupleActive && (
              <div className="cas-ph-decouple-cta">
                <button
                  type="button"
                  className="cas-btn is-primary"
                  disabled={selectedTileSlot === null || selectedTokenSlot === null}
                  onClick={() =>
                    selectedTileSlot !== null &&
                    selectedTokenSlot !== null &&
                    onDispatch({
                      type: 'draft-pair',
                      tileSlot: selectedTileSlot,
                      tokenSlot: selectedTokenSlot,
                    })
                  }
                >
                  Confirm Decoupled Draft
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'scoring' && (
          <div className="cas-ph-scroll">
            <div className="cas-ph-cards-list">
              {ALL_ANIMALS.map((a) => {
                const card = getScoringCard(a, state.scoringConfig.cards[a]);
                return (
                  <div key={a} className="cas-ph-score-card">
                    <button type="button" className="cas-ph-card-btn" onClick={() => onInspectScoring(a)}>
                      <img src={card.image} alt={card.title} />
                    </button>
                    <div>
                      <strong>
                        {ANIMAL_META[a].label}: {card.title}
                      </strong>
                      <p>{card.shortRule}</p>
                      <span className="cas-pill is-gold">
                        You: {scoreAnimal(me.board, a, state.scoringConfig.cards[a])} pts
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            <h4>Your Largest Corridors</h4>
            <div className="cas-edge-chips">
              {ALL_HABITATS.map((h) => (
                <span key={h} className="cas-pill" style={{ background: HABITAT_META[h].bg }}>
                  {HABITAT_META[h].label}: {largestHabitatCorridor(me.board, h)}
                </span>
              ))}
            </div>
          </div>
        )}

        {tab === 'rivals' && (
          <div className="cas-ph-scroll">
            <div className="cas-ph-rivals">
              {state.players.map((p, idx) => {
                const aPts = ALL_ANIMALS.reduce(
                  (s, a) => s + scoreAnimal(p.board, a, state.scoringConfig.cards[a]),
                  0
                );
                return (
                  <div key={p.id} className="cas-ph-rival-card">
                    <div>
                      <strong>
                        <i className="cas-swatch" style={{ background: p.color }} />
                        {p.name}
                      </strong>
                      <div className="cas-ph-rival-meta">
                        <span>{Object.keys(p.board).length} tiles</span>
                        <span>Nature: {p.natureTokens}</span>
                        <span>Wildlife: {aPts}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="cas-btn-xs"
                      onClick={() => {
                        setViewingRivalIdx(p.id === me.id ? null : idx);
                        setTab('map');
                      }}
                    >
                      <Info size={13} /> View Map
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* Bottom Tab Bar */}
      <nav className="cas-ph-tabs" aria-label="Cascadia views">
        {(
          [
            ['map', 'Map', MapIcon],
            ['market', 'Market', LayoutGrid],
            ['scoring', 'Scoring', Award],
            ['rivals', 'Players', Users],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            className={tab === id ? 'is-active' : ''}
            onClick={() => setTab(id)}
          >
            <Icon size={18} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
};
