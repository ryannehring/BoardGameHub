import React, { useState } from 'react';
import { Layers, ScrollText, Sprout, Trees, Users } from 'lucide-react';
import { FS_ASSETS, TREE_SYMBOL_COLOR } from './assets';
import { FOREST_CARD_MAP } from './data';
import { getHalfDef, scoreForestShuffle } from './engine';
import { ForestShuffleBoard } from './ForestShuffleBoard';
import type { CardSlot, ForestAction, ForestCardDef, ForestPlayer, ForestShuffleState } from './types';

type Tab = 'forest' | 'clearing' | 'hand' | 'rivals';

interface ForestShufflePhoneProps {
  state: ForestShuffleState;
  me: ForestPlayer;
  isMyTurn: boolean;
  menu: React.ReactNode;
  selectedHandIdx: number | null;
  selectedSide: CardSlot | null;
  paymentIndices: number[];
  onSelectHandIdx: (i: number | null) => void;
  onSelectSide: (s: CardSlot | null) => void;
  onTogglePayment: (i: number) => void;
  onDispatch: (action: ForestAction) => void;
  onInspectCard: (def: ForestCardDef) => void;
  onOpenLog: () => void;
}

export const ForestShufflePhone: React.FC<ForestShufflePhoneProps> = ({
  state,
  me,
  isMyTurn,
  menu,
  selectedHandIdx,
  selectedSide,
  paymentIndices,
  onSelectHandIdx,
  onSelectSide,
  onTogglePayment,
  onDispatch,
  onInspectCard,
  onOpenLog,
}) => {
  const [tab, setTab] = useState<Tab>('forest');
  const [rivalIdx, setRivalIdx] = useState<number | null>(null);

  const active = state.players[state.activePlayerIndex];
  const viewed = rivalIdx !== null ? state.players[rivalIdx] : me;
  const scores = scoreForestShuffle(state);
  const myScore = scores.find((s) => s.playerId === me.id)?.total ?? 0;

  const selDef = selectedHandIdx !== null ? FOREST_CARD_MAP[me.hand[selectedHandIdx]] : null;
  const selHalf = selDef && selectedSide ? getHalfDef(selDef, selectedSide) : null;
  const requiredCost = selDef
    ? selDef.kind === 'tree' || selDef.kind === 'shrub'
      ? selDef.cost ?? 0
      : selHalf?.cost ?? 0
    : 0;
  const canDraw = isMyTurn && state.pending.length === 0 && state.drawsThisTurn < 2 && me.hand.length < 10;

  return (
    <div className="fs-phone">
      <header className="fs-ph-top">
        <div>
          <strong>Forest Shuffle</strong>
          <div className="fs-ph-sub">
            ❄ {state.winterCount}/3 · Hand {me.hand.length}/10 · {isMyTurn ? 'Your turn' : active.name}
          </div>
        </div>
        <div className="fs-ph-pills">
          <span className="fs-ph-score">{myScore} pts</span>
          <button type="button" className="fs-icon-btn" onClick={onOpenLog} aria-label="Open Chronicle log">
            <ScrollText size={16} />
          </button>
          {menu}
        </div>
      </header>

      <main className="fs-ph-body">
        {isMyTurn && state.pending[0]?.kind === 'mole-play' && (
          <div className="fs-ph-banner">
            <span>{state.pending[0].reason}</span>
            <button type="button" className="fs-btn-xs is-primary" onClick={() => onDispatch({ type: 'skip-pending' })}>
              Done
            </button>
          </div>
        )}
        {tab === 'forest' && (
          <div className="fs-ph-scroll">
            {rivalIdx !== null && (
              <div className="fs-ph-banner">
                <span>Viewing {viewed.name}&apos;s forest</span>
                <button type="button" className="fs-btn-xs" onClick={() => setRivalIdx(null)}>
                  My Forest
                </button>
              </div>
            )}
            <ForestShuffleBoard
              player={viewed}
              deckCount={state.deck.length}
              clearing={[]}
              winterCount={state.winterCount}
              winterImages={state.winterImages}
              interactive={isMyTurn && rivalIdx === null && (state.pending.length === 0 || state.pending[0]?.kind === 'mole-play') && state.drawsThisTurn === 0}
              placingDef={selDef}
              placingSide={selectedSide}
              canDraw={false}
              onChooseSlot={(treeUid, side) => {
                if (selectedHandIdx !== null && paymentIndices.length === requiredCost) {
                  onDispatch({ type: 'play-dweller', handIndex: selectedHandIdx, side, targetTreeUid: treeUid, paymentIndices });
                  setTab('forest');
                }
              }}
              onInspectCard={(d) => onInspectCard(d)}
            />
          </div>
        )}

        {tab === 'clearing' && (
          <div className="fs-ph-scroll">
            <div className="fs-ph-action-bar">
              <button
                type="button"
                className="fs-btn is-primary"
                disabled={!canDraw || state.deck.length === 0}
                onClick={() => onDispatch({ type: 'draw-deck' })}
              >
                Draw Deck ({state.deck.length})
              </button>
              {isMyTurn && state.drawsThisTurn > 0 && (
                <button type="button" className="fs-btn" onClick={() => onDispatch({ type: 'end-draw-turn' })}>
                  End Draw
                </button>
              )}
            </div>
            <p className="fs-ph-note">
              Clearing: {state.clearing.length}/10 cards {state.clearing.length >= 8 ? '— flushes at 10!' : ''}
            </p>
            <div className="fs-ph-card-grid">
              {state.clearing.map((cid, idx) => {
                const def = FOREST_CARD_MAP[cid];
                if (!def) return null;
                return (
                  <div key={`${cid}-${idx}`} className="fs-card-wrap">
                    <button
                      type="button"
                      className="fs-card-btn"
                      disabled={!canDraw && !(isMyTurn && state.pending[0]?.kind.startsWith('take-clearing'))}
                      onClick={() => {
                        if (state.pending[0]?.kind.startsWith('take-clearing')) {
                          onDispatch({ type: 'resolve-take-clearing', clearingIndex: idx });
                        } else {
                          onDispatch({ type: 'draw-clearing', index: idx });
                        }
                      }}
                    >
                      <img src={def.image} alt={def.name ?? def.code} />
                    </button>
                    <button type="button" className="fs-info-btn" onClick={() => onInspectCard(def)} aria-label="Inspect card">
                      i
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'hand' && (
          <div className="fs-ph-scroll">
            {selDef && isMyTurn && (
              <div className="fs-ph-play-box">
                <div className="fs-ph-play-head">
                  <strong>
                    {selDef.kind === 'tree' || selDef.kind === 'shrub'
                      ? `Plant ${selDef.name}`
                      : selHalf
                      ? `Play ${selHalf.name} (${selectedSide})`
                      : 'Choose which half to play'}
                  </strong>
                  <button type="button" className="fs-btn-xs" onClick={() => { onSelectHandIdx(null); onSelectSide(null); }}>
                    Cancel
                  </button>
                </div>

                {selDef.kind !== 'tree' && selDef.kind !== 'shrub' && (
                  <div className="fs-ph-side-btns">
                    {(selDef.kind === 'topBottom' ? (['top', 'bottom'] as const) : (['left', 'right'] as const)).map((s) => {
                      const h = getHalfDef(selDef, s);
                      return (
                        <button
                          key={s}
                          type="button"
                          className={`fs-btn-xs ${selectedSide === s ? 'is-primary' : ''}`}
                          onClick={() => onSelectSide(s)}
                        >
                          {s.toUpperCase()}: {h?.name} ({h?.cost})
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="fs-ph-pay-cta">
                  <span>Tap {requiredCost} other card{requiredCost === 1 ? '' : 's'} to pay ({paymentIndices.length}/{requiredCost})</span>
                  {(selDef.kind === 'tree' || selDef.kind === 'shrub') ? (
                    <button
                      type="button"
                      className="fs-btn-xs is-primary"
                      disabled={paymentIndices.length !== requiredCost}
                      onClick={() => {
                        onDispatch({ type: 'play-tree', handIndex: selectedHandIdx!, paymentIndices });
                        setTab('forest');
                      }}
                    >
                      Confirm Plant
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="fs-btn-xs is-primary"
                      disabled={!selHalf || paymentIndices.length !== requiredCost}
                      onClick={() => setTab('forest')}
                    >
                      Pick Tree Slot →
                    </button>
                  )}
                  {state.pending[0]?.kind !== 'mole-play' && (
                  <button
                    type="button"
                    className="fs-btn-xs"
                    onClick={() => {
                      onDispatch({ type: 'play-sapling', handIndex: selectedHandIdx! });
                      setTab('forest');
                    }}
                  >
                    Plant as Sapling (0)
                  </button>
                  )}
                </div>
              </div>
            )}

            <div className="fs-ph-card-grid">
              {me.hand.map((cid, idx) => {
                const def = FOREST_CARD_MAP[cid];
                if (!def) return null;
                const isSel = selectedHandIdx === idx;
                const isPay = paymentIndices.includes(idx);
                return (
                  <div key={`${cid}-${idx}`} className={`fs-card-wrap ${isSel ? 'is-sel' : ''} ${isPay ? 'is-pay' : ''}`}>
                    <button
                      type="button"
                      className="fs-card-btn"
                      onClick={() => {
                        if (!isMyTurn) { onInspectCard(def); return; }
                        if (state.pending[0]?.kind === 'tuck-hand-to-cave') {
                          onDispatch({ type: 'resolve-tuck-cave', handIndex: idx });
                          return;
                        }
                        if (selectedHandIdx !== null && selectedHandIdx !== idx) {
                          onTogglePayment(idx);
                        } else {
                          onSelectHandIdx(isSel ? null : idx);
                          onSelectSide(null);
                        }
                      }}
                    >
                      <img src={def.image} alt={def.name ?? def.code} />
                      {def.symbol && (
                        <span className="fs-dot-sym" style={{ background: TREE_SYMBOL_COLOR[def.symbol] }} />
                      )}
                      {isPay && <span className="fs-pay-badge">PAY</span>}
                    </button>
                    <button type="button" className="fs-info-btn" onClick={() => onInspectCard(def)} aria-label="Inspect card">
                      i
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'rivals' && (
          <div className="fs-ph-scroll">
            {state.players.map((p, idx) => {
              const sc = scores.find((s) => s.playerId === p.id)?.total ?? 0;
              return (
                <div key={p.id} className="fs-ph-rival-row">
                  <div>
                    <strong>{p.name}</strong>
                    <div className="fs-ph-sub">
                      {p.forest.length} trees · {p.hand.length} hand · {p.caveCards.length} cave · {sc} pts
                    </div>
                  </div>
                  <button
                    type="button"
                    className="fs-btn-xs"
                    onClick={() => { setRivalIdx(p.id === me.id ? null : idx); setTab('forest'); }}
                  >
                    View
                  </button>
                </div>
              );
            })}
            <div className="fs-ph-cave-info">
              <img src={FS_ASSETS.cardBack} alt="Deck" />
              <span>{state.deck.length} cards remain in the deck. Winter {state.winterCount}/3.</span>
            </div>
          </div>
        )}
      </main>

      <nav className="fs-ph-tabs" aria-label="Forest Shuffle views">
        {(
          [
            ['forest', 'Forest', Trees],
            ['clearing', 'Clearing', Layers],
            ['hand', `Hand (${me.hand.length})`, Sprout],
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
