import React from 'react';
import { CheckCircle2, Eye, EyeOff, Plus } from 'lucide-react';
import { CardHandFan } from '../../../hub/CardHandFan';
import { ALL_FIGHT_CARDS, FIGHTERS } from '../fighters';
import { FightCardView } from '../FightCardView';
import type { TagTeamInspectTarget } from '../TagTeamHelpCard';
import { TT_CUTOUT_ASSETS } from '../ttCutoutAssets';
import type { FightCardDef, TagTeamPlayerState, TagTeamState } from '../types';

export interface TagTeamBuildDockProps {
  state: TagTeamState;
  activeBuildPlayerIndex: 0 | 1 | null;
  activeBuilder: TagTeamPlayerState | null;
  myCrowWaiting: boolean;
  needsPrivacyCover: boolean;
  setHotSeatRevealedIndex: (idx: 0 | 1 | null) => void;
  selectedBuildOptIdx: number | null;
  setSelectedBuildOptIdx: (idx: number | null) => void;
  selectedInsertIndex: number | null;
  setSelectedInsertIndex: (idx: number | null) => void;
  chosenBuildCard: FightCardDef | null;
  isPhone: boolean;
  setInspectTarget: (t: TagTeamInspectTarget | null) => void;
}

export const TagTeamBuildDock: React.FC<TagTeamBuildDockProps> = ({
  state,
  activeBuildPlayerIndex,
  activeBuilder,
  myCrowWaiting,
  needsPrivacyCover,
  setHotSeatRevealedIndex,
  selectedBuildOptIdx,
  setSelectedBuildOptIdx,
  selectedInsertIndex,
  setSelectedInsertIndex,
  chosenBuildCard,
  isPhone,
  setInspectTarget,
}) => {
  return (
    <section className="tt-ring-stage is-build" aria-label="Build Step">
      {activeBuildPlayerIndex === null ? (
        <div className="tt-build-locked-box">
          <CheckCircle2 size={40} color="#34d399" />
          <div
            className="font-display"
            style={{ fontSize: 21, color: '#6ee7b7' }}
          >
            {myCrowWaiting ? 'CROW’S EYE — WAIT FOR YOUR OPPONENT' : 'YOUR FIGHT DECK IS LOCKED IN ✓'}
          </div>
          <p
            style={{
              margin: 0,
              color: 'var(--tt-text-soft)',
              fontSize: 13.5,
              maxWidth: 480,
            }}
          >
            {myCrowWaiting
              ? 'Morgan’s Crow’s Eye: your opponent picks their Build! card first and shows it to you. Then you draw your 3 cards.'
              : 'Waiting for your opponent to secretly draft 1 of 3 cards and slide it into their Fight Deck...'}
          </p>
        </div>
      ) : needsPrivacyCover && activeBuilder ? (
        <div className="tt-privacy-cover">
          <EyeOff size={38} color="#38bdf8" />
          <div
            className="font-display"
            style={{ fontSize: 22, color: 'var(--tt-gold-soft)' }}
          >
            PASS DEVICE TO {activeBuilder.name.toUpperCase()}
          </div>
          <p
            style={{
              margin: 0,
              color: 'var(--tt-text-soft)',
              fontSize: 13,
            }}
          >
            Keep your 3 drafted cards and placement slot secret!
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setHotSeatRevealedIndex(activeBuildPlayerIndex)}
          >
            <Eye size={15} /> Reveal {activeBuilder.name}’s 3 Build Cards
          </button>
        </div>
      ) : activeBuilder ? (
        <div className="tt-build-layout">
          <div className="tt-build-fan-wrap">
            <div
              className="tt-section-kicker"
              style={{ width: '100%', justifyContent: 'center' }}
            >
              <span>Step 1 — Draft 1 of 3 Cards (Other 2 go to bottom of Build Deck)</span>
            </div>

            {activeBuilder.crowSeenCardId && ALL_FIGHT_CARDS[activeBuilder.crowSeenCardId] && (
              <div className="tt-crow-reveal" role="status">
                <img
                  src={TT_CUTOUT_ASSETS.tokens.crow}
                  alt=""
                  aria-hidden="true"
                  className="tt-crow-reveal-icon"
                />
                <span>
                  <strong>Crow’s Eye:</strong> {state.players[activeBuildPlayerIndex === 0 ? 1 : 0].name} added{' '}
                </span>
                <button
                  type="button"
                  className="tt-crow-reveal-card"
                  onClick={() =>
                    setInspectTarget({
                      kind: 'card',
                      card: ALL_FIGHT_CARDS[activeBuilder.crowSeenCardId!],
                    })
                  }
                >
                  {ALL_FIGHT_CARDS[activeBuilder.crowSeenCardId].name} ⓘ
                </button>
                <span>to their Fight Deck (slot kept secret).</span>
              </div>
            )}

            <CardHandFan<string>
              items={activeBuilder.buildOptions}
              getKey={(cid, optIdx) => `${cid}_${optIdx}`}
              className="tt-build-fan"
              maxStepDeg={4.5}
              maxHalfSpreadDeg={10}
              arcDepth={2.6}
              overlapPx={12}
              ariaLabel="Build Step Draft Options"
              isSelected={(_, optIdx) => selectedBuildOptIdx === optIdx}
              isPlayable={() => true}
              renderItem={(cid, optIdx) => (
                <FightCardView
                  card={ALL_FIGHT_CARDS[cid]}
                  selected={selectedBuildOptIdx === optIdx}
                  onClick={() => setSelectedBuildOptIdx(optIdx)}
                  onZoom={() =>
                    setInspectTarget({
                      kind: 'card',
                      card: ALL_FIGHT_CARDS[cid],
                    })
                  }
                />
              )}
            />

            {/* Phones: three cards share one row, so the picked card's rules text is spelled out here. */}
            {isPhone && (
              <div className="tt-build-detail" aria-live="polite">
                {chosenBuildCard ? (
                  <>
                    <strong
                      style={{ color: FIGHTERS[chosenBuildCard.fighterId].color }}
                    >
                      {chosenBuildCard.name}
                    </strong>
                    <span>{chosenBuildCard.description}</span>
                    {chosenBuildCard.instantBonus && (
                      <span className="tt-build-detail-bonus">
                        Instant Bonus: {chosenBuildCard.instantBonus.label}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="tt-build-detail-hint">
                    Tap a card to read its effect here.
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="tt-section-kicker">
            <span>
              Step 2 — Slide Into Your Fight Deck (Existing Order Never Changes)
            </span>
            {isPhone ? (
              // Phones name the drafted card in the read-out above; from 3 cards on, the track scrolls sideways.
              activeBuilder.fightDeck.length >= 3 && (
                <span className="tt-swipe-hint">
                  Swipe ↔ for all {activeBuilder.fightDeck.length + 1} slots
                </span>
              )
            ) : (
              chosenBuildCard && (
                <span style={{ color: '#7dd3fc' }}>
                  Drafting: {chosenBuildCard.name}
                </span>
              )
            )}
          </div>

          <div className="tt-insert-track">
            {Array.from({
              length: activeBuilder.fightDeck.length + 1,
            }).map((_, insertPos) => {
              const isPickedPos = selectedInsertIndex === insertPos;
              const existingSlot = activeBuilder.fightDeck[insertPos];

              return (
                <React.Fragment key={insertPos}>
                  <button
                    type="button"
                    className={`tt-insert-slot${
                      isPickedPos
                        ? ' is-picked'
                        : chosenBuildCard !== null
                        ? ' is-ready'
                        : ''
                    }`}
                    onClick={() => setSelectedInsertIndex(insertPos)}
                  >
                    <Plus size={16} />
                    <span>
                      {insertPos === 0
                        ? 'Top (#1)'
                        : insertPos === activeBuilder.fightDeck.length
                        ? `End (#${insertPos + 1})`
                        : `Slot #${insertPos + 1}`}
                    </span>
                    <span style={{ fontSize: 9.5, opacity: 0.85 }}>
                      {isPickedPos ? '✓ Insert Here' : 'Insert Here'}
                    </span>
                    {isPickedPos && chosenBuildCard && (
                      <span className="tt-insert-ghost">
                        {chosenBuildCard.name}
                      </span>
                    )}
                  </button>

                  {existingSlot && (
                    <FightCardView
                      card={ALL_FIGHT_CARDS[existingSlot.cardId]}
                      compact
                      width={122}
                      flipped={existingSlot.flipped}
                      badgeText={`Now #${insertPos + 1}`}
                      onZoom={() =>
                        setInspectTarget({
                          kind: 'card',
                          card: ALL_FIGHT_CARDS[existingSlot.cardId],
                          flipped: existingSlot.flipped,
                        })
                      }
                    />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      ) : null}
    </section>
  );
};
