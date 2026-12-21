import React from 'react';
import { Flame, ZoomIn } from 'lucide-react';
import { CardHandFan } from '../../../hub/CardHandFan';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import { ALL_KINGDOM_CARDS, FACTIONS, REGION_IDS, REGIONS } from '../data';
import {
  getBidStrength,
  getCardCommands,
  getCardLore,
  getCardTraits,
  getCardVotes,
  getEffectiveCardDef,
} from '../engine';
import type {
  CardInstance,
  OkcAction,
  OkcPlayerState,
  OkcState,
  RegionId,
} from '../types';
import { possessiveName, type InspectTarget } from '../viewHelpers';
import { FactionCardArt } from './OkcCardArt';

export interface OkcHandDockProps {
  gameState: OkcState;
  me: OkcPlayerState;
  isMyTurn: boolean;
  isPhone: boolean;
  isTouch: boolean;
  setupAnim: SetupChoreographyResult;
  curClashRegion: RegionId | null;
  canFlankNow: boolean;
  regionDraft: Partial<Record<RegionId, string>>;
  selectedHandCardUid: string | null;
  setSelectedHandCardUid: (uid: string | null) => void;
  hoveredHandCardUid: string | null;
  setHoveredHandCardUid: React.Dispatch<React.SetStateAction<string | null>>;
  flankDestRegion: RegionId;
  setFlankDestRegion: (r: RegionId) => void;
  setPileModalTab: (tab: 'deck' | 'discard' | 'lost' | null) => void;
  setInspectTarget: (t: InspectTarget | null) => void;
  dispatchAction: (action: OkcAction) => void;
}

export const OkcHandDock: React.FC<OkcHandDockProps> = ({
  gameState,
  me,
  isMyTurn,
  isPhone,
  isTouch,
  setupAnim,
  curClashRegion,
  canFlankNow,
  regionDraft,
  selectedHandCardUid,
  setSelectedHandCardUid,
  hoveredHandCardUid,
  setHoveredHandCardUid,
  flankDestRegion,
  setFlankDestRegion,
  setPileModalTab,
  setInspectTarget,
  dispatchAction,
}) => {
  const hasUnusedOccupiedSeason = (season: 'spring' | 'day' | 'autumn') =>
    me.occupiedKingdom.some(
      (slot) =>
        !slot.usedThisRound &&
        ALL_KINGDOM_CARDS[slot.kingdomDefId]?.season === season,
    );
  const hasDayAmbush =
    gameState.phase === 'summer_clash_day' &&
    Boolean(curClashRegion) &&
    gameState.regionCards[curClashRegion!].some(
      (rc) =>
        rc.ownerId === me.id &&
        rc.revealed &&
        !(rc.card.usedCommandsThisRound ?? []).includes('ambush') &&
        getCardCommands(gameState, me, rc.card).includes('ambush'),
    );

  const isCardPlayable = (votes: number, lore: number): boolean => {
    if (!isMyTurn) return false;
    switch (gameState.phase) {
      case 'spring_bids':
      case 'spring_region_cards':
      case 'summer_clash_tiebreak':
        return true;
      case 'spring_actions':
        return hasUnusedOccupiedSeason('spring');
      case 'summer_clash_day':
        return hasDayAmbush || hasUnusedOccupiedSeason('day');
      case 'summer_claim_reward':
        return (
          curClashRegion === 'highlands' && (votes > 0 || lore > 0)
        );
      case 'autumn_actions':
        return (
          (!me.governedThisRound && votes > 0) ||
          (!me.journeyedThisRound && lore > 0) ||
          hasUnusedOccupiedSeason('autumn')
        );
      default:
        return false;
    }
  };

  const idleHint = isTouch ? 'Tap 🔍 on a card to enlarge it' : 'Hover any card to inspect';
  const handHint = (() => {
    if (!isMyTurn) return isTouch ? 'Waiting for turn' : 'Waiting for turn — hover any card to read';
    switch (gameState.phase) {
      case 'spring_bids':
        return 'Select 1 card to Lock Secret Bid';
      case 'spring_region_cards':
        return isTouch ? 'Select a card, then tap a Region' : 'Select a card, then click a Region to deploy';
      case 'summer_clash_tiebreak':
        return 'Select 1 card to commit to Tiebreaker';
      case 'summer_clash_day':
        return hasDayAmbush
          ? isTouch ? 'Select a card for Ambush' : 'Select a card for Ambush, or hover to inspect'
          : idleHint;
      case 'summer_claim_reward':
        return curClashRegion === 'highlands'
          ? 'Optional: select a card for Castle or Wilderness'
          : idleHint;
      case 'autumn_actions':
        return !me.governedThisRound || !me.journeyedThisRound
          ? 'Select a card to Govern (🗳️) or Journey (🔑)'
          : idleHint;
      default:
        return idleHint;
    }
  })();

  const previewCard =
    (isTouch ? undefined : me.hand.find((c) => c.uid === hoveredHandCardUid)) ??
    me.hand.find((c) => c.uid === selectedHandCardUid) ??
    null;
  const previewDef = previewCard
    ? getEffectiveCardDef(previewCard)
    : null;
  const previewCommands = previewCard
    ? getCardCommands(gameState, me, previewCard)
    : [];
  const previewTraits = previewCard
    ? getCardTraits(gameState, me, previewCard)
    : [];

  const topDiscard =
    me.discard.length > 0 ? me.discard[me.discard.length - 1] : null;
  const topDiscardDef = topDiscard
    ? getEffectiveCardDef(topDiscard)
    : null;
  const topLost =
    me.lost.length > 0 ? me.lost[me.lost.length - 1] : null;
  const topLostDef = topLost ? getEffectiveCardDef(topLost) : null;

  return (
    <div className={`okc-hand-dock-panel ${previewCard ? 'has-preview' : ''}`}>
      <div className="okc-hand-header">
        <div className="okc-hand-title-group">
          <span
            className="okc-hand-faction-crest"
            style={{ background: FACTIONS[me.faction].color }}
          />
          <span className="okc-panel-title">
            {possessiveName(me.name)} Hand — {FACTIONS[me.faction].name}
          </span>
          <span className="okc-hand-count-pill">
            {me.hand.length}/{me.handSize} Cards
          </span>
          <span
            className={`okc-hand-hint-pill ${isMyTurn ? 'active' : ''}`}
          >
            {handHint}
          </span>
        </div>

        <div className="okc-hand-tools" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {gameState.phase === 'summer_clash_day' && isMyTurn && (!isPhone || canFlankNow) && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                fontSize: '0.74rem',
              }}
            >
              <span>Flank Target:</span>
              <select
                value={flankDestRegion}
                onChange={(e) =>
                  setFlankDestRegion(e.target.value as RegionId)
                }
                style={{
                  background: '#0d1525',
                  color: '#fde68a',
                  border: '1px solid rgba(240,196,90,0.35)',
                  borderRadius: 5,
                  padding: '2px 6px',
                }}
              >
                {REGIONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {gameState.phase === 'autumn_actions' &&
            isMyTurn &&
            !me.journeyedThisRound &&
            selectedHandCardUid &&
            (() => {
              const sel = me.hand.find(
                (c) => c.uid === selectedHandCardUid,
              );
              if (!sel || getCardLore(gameState, me, sel) <= 0)
                return null;
              return (
                <button
                  className="okc-btn okc-btn-gold"
                  onClick={() =>
                    dispatchAction({
                      type: 'AUTUMN_JOURNEY',
                      playerId: me.id,
                      cardUid: sel.uid,
                    })
                  }
                >
                  <Flame size={14} /> Journey with{' '}
                  {getEffectiveCardDef(sel).title} (+
                  {getCardLore(gameState, me, sel)} Lore)
                </button>
              );
            })()}
        </div>
      </div>

      {/* Illuminated Parchment Live Card Readout */}
      <div className={`okc-hand-preview-strip ${previewCard ? '' : 'is-empty'}`}>
        {previewCard && previewDef ? (
          <>
            <span>
              <strong style={{ color: '#fae09c' }}>
                {previewDef.title}
              </strong>{' '}
              <span style={{ opacity: 0.72, textTransform: 'capitalize' }}>
                ({previewDef.archetype.replace('_', ' ')})
              </span>
              {' • '}
              ⚔️{getBidStrength(gameState, me, previewCard)} · 🗳️
              {getCardVotes(gameState, me, previewCard)} · 🔑
              {getCardLore(gameState, me, previewCard)}
              {previewTraits.length > 0 && (
                <span style={{ color: '#f6d27a' }}>
                  {' · '}
                  {previewTraits
                    .map((t) => t[0].toUpperCase() + t.slice(1))
                    .join(', ')}
                </span>
              )}
              {previewCommands.length > 0 && (
                <span style={{ color: '#93c5fd' }}>
                  {' · '}
                  {previewCommands
                    .map((c) => c.replace('_', ' '))
                    .join(', ')}
                </span>
              )}
              {previewDef.rulesText && (
                <span style={{ color: '#e9e1ce' }}>
                  {' — '}
                  {previewDef.rulesText}
                </span>
              )}
            </span>
          </>
        ) : (
          <span className="okc-hand-preview-empty">
            Hover or select a Faction Card in your hand to inspect its
            abilities, traits, and commands. Click Deck, Discard, or Lost
            stacks to browse piles.
          </span>
        )}
      </div>

      {/* Flanking Deck + Fanned Hand + Discard/Lost Stacks */}
      <div className="okc-hand-dock">
        {/* Left Flank: Draw Deck Stack */}
        <div className={`okc-pile-group ${setupAnim.waveClass('factions', 'slide')}`}>
          <button
            type="button"
            className={`okc-pile-stack ${
              me.deck.length === 0 ? 'pile-empty' : ''
            } ${me.deck.length >= 2 ? 'has-cards' : ''} ${
              me.deck.length >= 5 ? 'deep-stack' : ''
            }`}
            onClick={() => setPileModalTab('deck')}
            title={`${possessiveName(me.name)} Draw Deck (${me.deck.length} cards) — click for deck & attrition info`}
          >
            {me.deck.length > 0 ? (
              <div className="okc-pile-art-clip">
                <FactionCardArt
                  faction={me.faction}
                  sheetIndex={19}
                  faceDown
                  fluid
                />
              </div>
            ) : (
              <span>Empty Deck</span>
            )}
            <span className="okc-pile-label">
              Deck {me.deck.length}
            </span>
          </button>
        </div>

        {/* Center: Symmetrical Fanned Hand (shared hub CardHandFan) */}
        <CardHandFan
          className="okc-hand-fan"
          items={me.hand}
          getKey={(card) => card.uid}
          maxStepDeg={3.6}
          maxHalfSpreadDeg={11}
          arcDepth={2.4}
          maxDropPx={20}
          ariaLabel={`${possessiveName(me.name)} hand`}
          isSelected={(card) => selectedHandCardUid === card.uid}
          isPlayable={(card) =>
            isCardPlayable(
              getCardVotes(gameState, me, card),
              getCardLore(gameState, me, card),
            )
          }
          isDim={(card) =>
            !isCardPlayable(
              getCardVotes(gameState, me, card),
              getCardLore(gameState, me, card),
            )
          }
          getSlotClassName={() => setupAnim.waveClass('hand', 'deal')}
          getSlotStyle={(_, idx) => setupAnim.itemStyle('hand', idx, 70)}
          getCardClassName={(card) => {
            const assignedRegion = REGION_IDS.find(
              (r) => regionDraft[r] === card.uid,
            );
            return `okc-fan-card${assignedRegion ? ' assigned' : ''}`;
          }}
          empty={
            <div className="okc-hand-empty">
              No cards remaining in hand.
            </div>
          }
          renderItem={(card: CardInstance) => {
            const cDef = getEffectiveCardDef(card);
            const isSelected = selectedHandCardUid === card.uid;
            const assignedRegion = REGION_IDS.find(
              (r) => regionDraft[r] === card.uid,
            );
            const strength = getBidStrength(gameState, me, card);
            const votes = getCardVotes(gameState, me, card);
            const lore = getCardLore(gameState, me, card);
            const traits = getCardTraits(gameState, me, card);

            return (
              <div
                className="okc-fan-card-body"
                onMouseEnter={() => setHoveredHandCardUid(card.uid)}
                onMouseLeave={() =>
                  setHoveredHandCardUid((cur) =>
                    cur === card.uid ? null : cur,
                  )
                }
              >
                {assignedRegion ? (
                  <span className="okc-fan-badge region">
                    →{' '}
                    {REGIONS.find((r) => r.id === assignedRegion)
                      ?.name.replace(/^The /, '')}
                  </span>
                ) : isSelected ? (
                  <span className="okc-fan-badge selected-pip">
                    Selected
                  </span>
                ) : null}

                <button
                  type="button"
                  className="okc-fan-select-btn"
                  aria-pressed={isSelected}
                  onFocus={() => setHoveredHandCardUid(card.uid)}
                  onBlur={() =>
                    setHoveredHandCardUid((cur) =>
                      cur === card.uid ? null : cur,
                    )
                  }
                  onClick={() =>
                    setSelectedHandCardUid(isSelected ? null : card.uid)
                  }
                >
                  <div className="okc-fan-card-frame">
                    <div className="okc-fan-card-art">
                      <FactionCardArt
                        faction={card.originalFaction}
                        sheetIndex={cDef.sheetIndex}
                        fluid
                      />
                    </div>
                    <div className="okc-fan-card-footer">
                      <div
                        className="okc-fan-card-title"
                        title={cDef.title}
                      >
                        {cDef.title}
                      </div>
                      <div className="okc-fan-card-stats">
                        {isPhone
                          ? `⚔️${strength} 🗳️${votes} 🔑${lore}`
                          : <>⚔️{strength} · 🗳️{votes} · 🔑{lore}</>}
                        {!isPhone && traits.includes('pathfinder') ? ' · 🧭' : ''}
                        {!isPhone && traits.includes('invulnerable') ? ' · 🛡️' : ''}
                        {!isPhone && traits.includes('resilient') ? ' · ♻️' : ''}
                      </div>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  className="okc-fan-zoom-btn"
                  title={`Inspect ${cDef.title}`}
                  aria-label={`Inspect ${cDef.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setInspectTarget({
                      kind: 'faction',
                      defId: card.defId,
                    });
                  }}
                >
                  <ZoomIn size={12} />
                </button>
              </div>
            );
          }}
        />

        {/* Right Flank: Discard & Lost Piles */}
        <div className="okc-pile-group">
          <button
            type="button"
            className={`okc-pile-stack ${
              me.discard.length === 0 ? 'pile-empty' : ''
            } ${me.discard.length >= 2 ? 'has-cards' : ''} ${
              me.discard.length >= 5 ? 'deep-stack' : ''
            }`}
            onClick={() => setPileModalTab('discard')}
            title={`${possessiveName(me.name)} Discard Pile (${me.discard.length} cards) — click to inspect`}
          >
            {topDiscard && topDiscardDef ? (
              <div className="okc-pile-art-clip">
                <FactionCardArt
                  faction={topDiscard.originalFaction}
                  sheetIndex={topDiscardDef.sheetIndex}
                  fluid
                />
              </div>
            ) : (
              <span>Discard</span>
            )}
            <span className="okc-pile-label">
              Discard {me.discard.length}
            </span>
          </button>

          <button
            type="button"
            className={`okc-pile-stack pile-lost ${
              me.lost.length === 0 ? 'pile-empty' : ''
            } ${me.lost.length >= 2 ? 'has-cards' : ''} ${
              me.lost.length >= 5 ? 'deep-stack' : ''
            }`}
            onClick={() => setPileModalTab('lost')}
            title={`${possessiveName(me.name)} Lost Pile (${me.lost.length} cards) — click to inspect`}
          >
            {topLost && topLostDef ? (
              <div className="okc-pile-art-clip">
                <FactionCardArt
                  faction={topLost.originalFaction}
                  sheetIndex={topLostDef.sheetIndex}
                  fluid
                />
              </div>
            ) : (
              <span>Lost</span>
            )}
            <span className="okc-pile-label">
              Lost {me.lost.length}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
