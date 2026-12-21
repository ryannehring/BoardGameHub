import React from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { CardHandFan } from '../../../hub/CardHandFan';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import { DECK_SHEET_URLS, EVENT_CARD_BY_ID } from '../cardsData';
import type { ActionDie, Side, WotrState } from '../types';
import { DIE_FACE_META, EVENT_DIE_META, EventCardArtLayer, isCharacterDeck } from '../WotrCardArt';
import { WOTR_CUTOUT_ASSETS } from '../wotrCutoutAssets';
import {
  actionPlayEventCard,
  canPlayEventCardWithDie,
  getEventCardPlayability,
} from '../wotrEngine';
import type { ZoomModalTarget } from '../viewHelpers';

export interface WotrHandDockProps {
  state: WotrState;
  viewerSide: Side;
  myHand: string[];
  canActActiveSide: boolean;
  activeDie: ActionDie | null;
  selectedHandCardId: string | null;
  setSelectedHandCardId: React.Dispatch<React.SetStateAction<string | null>>;
  hoveredHandCardId: string | null;
  setHoveredHandCardId: React.Dispatch<React.SetStateAction<string | null>>;
  handCollapsed: boolean;
  setHandCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  setupAnim: SetupChoreographyResult;
  setRulesTab: (t: 'rules' | 'characters' | 'cards') => void;
  setCardDeckFilter: (f: 'all' | 'fp' | 'shadow') => void;
  setShowRulesModal: (show: boolean) => void;
  setZoomModal: (z: ZoomModalTarget) => void;
  commitMove: (fn: (s: WotrState) => WotrState) => void;
}

export const WotrHandDock: React.FC<WotrHandDockProps> = ({
  state,
  viewerSide,
  myHand,
  canActActiveSide,
  activeDie,
  selectedHandCardId,
  setSelectedHandCardId,
  hoveredHandCardId,
  setHoveredHandCardId,
  handCollapsed,
  setHandCollapsed,
  setupAnim,
  setRulesTab,
  setCardDeckFilter,
  setShowRulesModal,
  setZoomModal,
  commitMove,
}) => {
  const viewerPlayer = state.players[viewerSide];
  const charDeckKey = viewerSide === 'fp' ? 'fp_character' : 'sh_character';
  const stratDeckKey = viewerSide === 'fp' ? 'fp_strategy' : 'sh_strategy';
  const isActionTurnForViewer =
    state.phase === 'action_resolution' &&
    state.activeSide === viewerSide &&
    canActActiveSide;
  const effectiveSelectedId =
    selectedHandCardId && myHand.includes(selectedHandCardId)
      ? selectedHandCardId
      : null;
  const previewCardId =
    hoveredHandCardId && myHand.includes(hoveredHandCardId)
      ? hoveredHandCardId
      : effectiveSelectedId;
  const previewDef = previewCardId ? EVENT_CARD_BY_ID[previewCardId] : null;
  const previewIsSelected =
    previewCardId !== null && previewCardId === effectiveSelectedId;
  const previewPlayable =
    previewCardId !== null &&
    isActionTurnForViewer &&
    activeDie !== null &&
    canPlayEventCardWithDie(state, activeDie, previewCardId);

  return (
    <div
      className={`wotr-floating-hand is-${viewerSide} ${
        handCollapsed ? 'is-tucked' : 'is-open'
      }`}
    >
      {/* Floating Parchment Card Readout & Quick-Action Bar */}
      {!handCollapsed && previewDef && previewCardId && (
        <div
          className={`wotr-card-preview-bar is-${previewDef.side} ${
            previewIsSelected ? '' : 'is-hover-only'
          }`}
        >
          <div className="wotr-card-preview-top">
            <div className="wotr-card-preview-title">
              <span
                className={`wotr-deck-badge ${
                  isCharacterDeck(previewDef.deck) ? 'is-character' : 'is-strategy'
                } is-${previewDef.side}`}
              >
                {isCharacterDeck(previewDef.deck) ? '✦ Character' : '⚜ Strategy'}
              </span>
              <span>{previewDef.name}</span>
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  color: '#cbd5e1',
                }}
              >
                {EVENT_DIE_META[previewDef.eventIcon].glyph}{' '}
                {EVENT_DIE_META[previewDef.eventIcon].label}
              </span>
            </div>
            {previewIsSelected && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {previewPlayable && activeDie ? (
                  <button
                    type="button"
                    className="btn btn-success btn-sm"
                    style={{ padding: '2px 9px', fontSize: 11 }}
                    onClick={() =>
                      commitMove((s) =>
                        actionPlayEventCard(s, activeDie.id, previewCardId)
                      )
                    }
                  >
                    Play Event Card
                  </button>
                ) : (() => {
                  const playCheck = getEventCardPlayability(state, previewCardId);
                  return !playCheck.playable && playCheck.reason ? (
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        color: '#fca5a5',
                        background: 'rgba(127, 29, 29, 0.4)',
                        border: '1px solid rgba(248, 113, 113, 0.45)',
                        borderRadius: 6,
                        padding: '2px 7px',
                      }}
                    >
                      Locked: {playCheck.reason}
                    </span>
                  ) : null;
                })()}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '2px 8px', fontSize: 11 }}
                  onClick={() => setZoomModal({ kind: 'event', cardId: previewCardId })}
                >
                  Full Zoom
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '2px 6px', fontSize: 11 }}
                  onClick={() => setSelectedHandCardId(null)}
                  aria-label="Close card preview"
                >
                  <X size={13} />
                </button>
              </div>
            )}
          </div>
          <div className="wotr-card-preview-grid">
            <div className="wotr-card-preview-box is-event">
              <strong>Event Effect</strong>
              {previewDef.eventSummary}
            </div>
            <div className="wotr-card-preview-box is-combat">
              <strong>
                Combat [{previewDef.initiative}] — {previewDef.combatName}
              </strong>
              {previewDef.combatSummary}
            </div>
          </div>
        </div>
      )}

      {/* Floating Hand Crest Pill Bar (Battle of Hoth style) */}
      <div className="wotr-floating-hand-bar">
        <button
          type="button"
          className="wotr-hand-toggle-btn"
          onClick={() => setHandCollapsed((v) => !v)}
          title={handCollapsed ? 'Show Event Hand' : 'Tuck Event Hand to view map'}
        >
          {handCollapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          {handCollapsed ? 'Hand' : 'Tuck'}
        </button>
        <span
          className={`wotr-hand-crest-pill ${
            myHand.length > 6 ? 'is-over-limit' : ''
          }`}
        >
          <img
            src={
              viewerSide === 'fp'
                ? WOTR_CUTOUT_ASSETS.crests.fp
                : WOTR_CUTOUT_ASSETS.crests.shadow
            }
            alt=""
            className="wotr-hud-crest"
          />
          {viewerSide === 'fp' ? 'Free Peoples Hand' : 'Shadow Hand'} • {myHand.length}/6
        </span>
        <span className="wotr-hand-crest-meta">
          Discard: {viewerPlayer.discard.length}
          {viewerPlayer.tableCards.length > 0
            ? ` • Table: ${viewerPlayer.tableCards.length}`
            : ''}
          {!handCollapsed && isActionTurnForViewer && activeDie
            ? ` • [${DIE_FACE_META[activeDie.face].label}]`
            : ''}
        </span>
      </div>

      {/* Symmetric Dock: Character Deck | Fanned Hand | Strategy Deck */}
      {!handCollapsed && (
        <div className="wotr-hand-dock-inner">
          {/* Left Stack: Character Deck */}
          <button
            type="button"
            className={`wotr-deck-stack is-${viewerSide} ${
              viewerPlayer.characterDeck.length === 0 ? 'is-empty' : ''
            } ${setupAnim.waveClass('hands', 'slide')}`}
            onClick={() => {
              setRulesTab('cards');
              setCardDeckFilter(viewerSide);
              setShowRulesModal(true);
            }}
            title={`${
              viewerSide === 'fp' ? 'Free Peoples' : 'Shadow'
            } Character Event Deck (${viewerPlayer.characterDeck.length} remaining) — click to browse card reference`}
          >
            <img
              src={DECK_SHEET_URLS[charDeckKey].back}
              alt="Character Event Deck"
              draggable={false}
            />
            <span className="wotr-deck-stack-label">
              Char {viewerPlayer.characterDeck.length}
            </span>
          </button>

          {/* Center: Tactile Fanned Event Hand (shared hub CardHandFan) */}
          <CardHandFan
            className="wotr-hand-fan"
            mobileLayout="scroll"
            items={myHand.filter((cid) => Boolean(EVENT_CARD_BY_ID[cid]))}
            getKey={(cid) => cid}
            isSelected={(cid) => effectiveSelectedId === cid}
            isPlayable={(cid) =>
              isActionTurnForViewer &&
              activeDie !== null &&
              canPlayEventCardWithDie(state, activeDie, cid)
            }
            isDim={(cid) => {
              const playableNow =
                isActionTurnForViewer &&
                activeDie !== null &&
                canPlayEventCardWithDie(state, activeDie, cid);
              return (
                (isActionTurnForViewer && activeDie !== null && !playableNow) ||
                (!isActionTurnForViewer && state.phase === 'action_resolution')
              );
            }}
            getSlotClassName={() => setupAnim.waveClass('hands', 'deal')}
            getSlotStyle={(_, idx) => setupAnim.itemStyle('hands', idx, 75)}
            getCardClassName={(cid) => {
              const def = EVENT_CARD_BY_ID[cid];
              const playableNow =
                isActionTurnForViewer &&
                activeDie !== null &&
                canPlayEventCardWithDie(state, activeDie, cid);
              return `wotr-fan-card is-${def.side}${playableNow ? ' is-playable' : ''}`;
            }}
            empty={
              <div className="wotr-hand-empty">
                No Event cards in hand — use a Palantír Event die to draw cards, or draw 2 at the start of next round.
              </div>
            }
            renderItem={(cid) => {
              const def = EVENT_CARD_BY_ID[cid];
              const isChar = isCharacterDeck(def.deck);
              const dieMeta = EVENT_DIE_META[def.eventIcon];
              const playCheck = getEventCardPlayability(state, cid);
              const playableNow =
                isActionTurnForViewer &&
                activeDie !== null &&
                canPlayEventCardWithDie(state, activeDie, cid);

              return (
                <div
                  className="wotr-fan-card-surface"
                  onMouseEnter={() => setHoveredHandCardId(cid)}
                  onMouseLeave={() =>
                    setHoveredHandCardId((curr) => (curr === cid ? null : curr))
                  }
                >
                  <EventCardArtLayer cardId={cid} />
                  <div className="wotr-fan-badge-row">
                    <span
                      className={`wotr-deck-badge ${
                        isChar ? 'is-character' : 'is-strategy'
                      } is-${def.side}`}
                    >
                      {isChar ? '✦ CHR' : '⚜ STR'}
                    </span>
                    <span className="wotr-die-badge" title={dieMeta.label}>
                      {dieMeta.glyph}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="wotr-fan-card-hit"
                    aria-label={`Inspect ${def.name}`}
                    onFocus={() => setHoveredHandCardId(cid)}
                    onBlur={() =>
                      setHoveredHandCardId((curr) => (curr === cid ? null : curr))
                    }
                    onClick={() =>
                      setSelectedHandCardId((curr) => (curr === cid ? null : cid))
                    }
                    onDoubleClick={() => setZoomModal({ kind: 'event', cardId: cid })}
                    title={`${def.name} (${isChar ? 'Character' : 'Strategy'} • ${dieMeta.label})${
                      !playCheck.playable && playCheck.reason ? ` — LOCKED: ${playCheck.reason}` : ''
                    } — Event: ${def.eventSummary} | Combat [${def.initiative}] ${def.combatName}: ${def.combatSummary}`}
                  />
                  {playableNow && activeDie && (
                    <div className="wotr-fan-card-footer">
                      <button
                        type="button"
                        className="wotr-fan-play-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          commitMove((s) =>
                            actionPlayEventCard(s, activeDie.id, cid)
                          );
                        }}
                      >
                        Play
                      </button>
                    </div>
                  )}
                </div>
              );
            }}
          />

          {/* Right Stack: Strategy Deck */}
          <button
            type="button"
            className={`wotr-deck-stack is-${viewerSide} ${
              viewerPlayer.strategyDeck.length === 0 ? 'is-empty' : ''
            } ${setupAnim.waveClass('hands', 'slide')}`}
            onClick={() => {
              setRulesTab('cards');
              setCardDeckFilter(viewerSide);
              setShowRulesModal(true);
            }}
            title={`${
              viewerSide === 'fp' ? 'Free Peoples' : 'Shadow'
            } Strategy Event Deck (${viewerPlayer.strategyDeck.length} remaining) — click to browse card reference`}
          >
            <img
              src={DECK_SHEET_URLS[stratDeckKey].back}
              alt="Strategy Event Deck"
              draggable={false}
            />
            <span className="wotr-deck-stack-label">
              Strat {viewerPlayer.strategyDeck.length}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
