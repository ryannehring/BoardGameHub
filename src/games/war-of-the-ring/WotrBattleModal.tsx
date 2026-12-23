import React, { useEffect, useMemo, useState } from 'react';
import {
  Castle,
  Crown,
  Dices,
  Eye,
  RotateCcw,
  Shield,
  Swords,
  Trophy,
} from 'lucide-react';
import { AutoCloseSwitch, useAutoCloseCutscene } from '../../hub/autoCloseCutscenes';
import { CardHandFan } from '../../hub/CardHandFan';
import { RollingDie, type DieValue } from '../../hub/RollingDie';
import { EVENT_CARD_BY_ID } from './cardsData';
import { REGION_BY_ID } from './mapData';
import type {
  ArmyStack,
  BattleReport,
  BattleRollSummary,
  CompanionId,
  MinionId,
  Side,
  WotrState,
} from './types';
import { EventCardArtLayer, isCharacterDeck } from './WotrCardArt';
import { useIsPhone } from '../../hub/useViewport';
import { PhoneCombatPicker } from './WotrPhone';
import { ArmyMiniatureFormation } from './WotrMiniatures';
import {
  getArmyCombatStrength,
  getArmyLeadership,
  getArmyUnitCount,
  otherSide,
} from './wotrEngine';

export interface WotrBattleModalProps {
  state: WotrState;
  /** Latest battle report to animate/display (used both during active battles and right after a decisive final round) */
  activeReport: BattleReport | null;
  /** Whether dice roll tumble & cutscene animations are enabled (Settings toggle) */
  animateDice?: boolean;
  /** Whether the user has toggled "Peek Board" to inspect Middle-earth during combat */
  peekBoard: boolean;
  onTogglePeekBoard: () => void;
  /** True when the human controls the given side */
  canControlSide: (side: Side) => boolean;
  /** Called whenever dice animation starts/settles so parent can pause AI auto-advance while dice tumble */
  onAnimatingChange?: (animating: boolean) => void;
  /** Submit a combat card (or 'none') for pendingSide */
  onSubmitCombatCard: (side: Side, cardId: string | 'none') => void;
  /** Continue, withdraw into stronghold, or cease attack */
  onContinueOrEnd: (decision: 'press' | 'cease' | 'retreat_into_stronghold') => void;
  /** Dismiss a concluded battle recap */
  onDismissConcluded: () => void;
  /** Open character or event zoom modal */
  onInspectCharacter: (kind: 'companion' | 'minion', id: CompanionId | MinionId) => void;
  onInspectCard: (cardId: string) => void;
}

function clampDie(n: number): DieValue {
  if (n <= 1) return 1;
  if (n >= 6) return 6;
  return n as DieValue;
}

export const WotrBattleModal: React.FC<WotrBattleModalProps> = ({
  state,
  activeReport,
  animateDice = true,
  peekBoard,
  onTogglePeekBoard,
  canControlSide,
  onAnimatingChange,
  onSubmitCombatCard,
  onContinueOrEnd,
  onDismissConcluded,
  onInspectCharacter,
  onInspectCard,
}) => {
  const b = state.phase === 'combat' ? state.battle : null;
  const isPhone = useIsPhone();
  const isConcludedRecap = !b && Boolean(activeReport && activeReport.outcome !== 'ongoing');

  const [hoveredModalCardId, setHoveredModalCardId] = useState<string | null>(null);
  const [replayNonce, setReplayNonce] = useState<number>(0);
  const [diceSettled, setDiceSettled] = useState<boolean>(true);

  // Identify the active roll summary to animate (matches current battle round or concluded recap)
  const displayedRoll: BattleRollSummary | null = useMemo(() => {
    if (b) {
      // Only show roll summary for the CURRENT battle round (clear once Round N+1 choose_cards begins)
      if (b.lastRollSummary && b.lastRollSummary.round === b.round) {
        return b.lastRollSummary;
      }
      return null;
    }
    return isConcludedRecap ? activeReport?.roll ?? null : null;
  }, [b, isConcludedRecap, activeReport]);

  const rollAnimId = useMemo(() => {
    if (!displayedRoll) return null;
    const reportId = activeReport?.id ?? 0;
    return `battle-${reportId}-r${displayedRoll.round}-rep${replayNonce}`;
  }, [displayedRoll, activeReport?.id, replayNonce]);

  const hasAnyRerolls = Boolean(
    displayedRoll &&
      (displayedRoll.attackerRerolls.length > 0 || displayedRoll.defenderRerolls.length > 0)
  );

  // Only a finished battle's recap closes by itself, once its dice have landed.
  const recapKey = isConcludedRecap ? `${activeReport?.id ?? 0}-${replayNonce}` : null;
  useAutoCloseCutscene(diceSettled && !peekBoard ? recapKey : null, onDismissConcluded);

  // Track rolling -> settled choreography so casualties drop right as dice land!
  useEffect(() => {
    if (!rollAnimId || !displayedRoll || !animateDice) {
      setDiceSettled(true);
      onAnimatingChange?.(false);
      return;
    }
    setDiceSettled(false);
    onAnimatingChange?.(true);

    const maxMainCount = Math.max(
      displayedRoll.attackerDice.length,
      displayedRoll.defenderDice.length,
      1
    );
    const maxRerollCount = Math.max(
      displayedRoll.attackerRerolls.length,
      displayedRoll.defenderRerolls.length,
      0
    );
    const settleMs =
      maxRerollCount > 0
        ? 860 + maxRerollCount * 105 + 680
        : Math.min(4, maxMainCount - 1) * 95 + 780;

    const timer = window.setTimeout(() => {
      setDiceSettled(true);
      onAnimatingChange?.(false);
    }, settleMs);

    return () => {
      window.clearTimeout(timer);
      onAnimatingChange?.(false);
    };
  }, [rollAnimId, displayedRoll, animateDice, onAnimatingChange]);

  // If neither active battle nor concluded recap, render nothing
  if (!b && !isConcludedRecap) return null;

  const attackerSide: Side = b ? b.attackerSide : activeReport!.attackerSide;
  const defenderSide: Side = otherSide(attackerSide);
  const fromRegionId = b ? b.fromRegionId : activeReport!.fromRegionId;
  const targetRegionId = b ? b.targetRegionId : activeReport!.targetRegionId;
  const roundNum = b ? b.round : activeReport!.round;
  const isSiege = b ? b.isSiege : activeReport!.isSiege;
  const fortifiedFirstRound = b ? b.fortifiedFirstRound : activeReport!.fortifiedFirstRound;

  const fromDef = REGION_BY_ID[fromRegionId];
  const targetDef = REGION_BY_ID[targetRegionId];
  const sarumanInPlay = state.minions.saruman.status === 'on_map';

  // Choose pre-roll vs live army stacks for the miniature diorama!
  // While dice are rolling (or just landed with casualties), render `Before` + casualty markers against `After`!
  const liveAtkArmy: ArmyStack | null = b ? state.regions[fromRegionId]?.army ?? null : null;
  const liveDefArmy: ArmyStack | null = b
    ? isSiege
      ? state.regions[targetRegionId]?.besiegedArmy ?? null
      : state.regions[targetRegionId]?.army ?? null
    : null;

  const atkDisplayStack: ArmyStack | null = displayedRoll
    ? displayedRoll.attackerBefore
    : liveAtkArmy;
  const defDisplayStack: ArmyStack | null = displayedRoll
    ? displayedRoll.defenderBefore
    : liveDefArmy;

  const atkAfterStack: ArmyStack | null | undefined = displayedRoll
    ? displayedRoll.attackerAfter
    : undefined;
  const defAfterStack: ArmyStack | null | undefined = displayedRoll
    ? displayedRoll.defenderAfter
    : undefined;

  const atkStatArmy = displayedRoll && diceSettled ? displayedRoll.attackerAfter : atkDisplayStack;
  const defStatArmy = displayedRoll && diceSettled ? displayedRoll.defenderAfter : defDisplayStack;

  const atkHitNeeded = displayedRoll
    ? displayedRoll.attackerTarget
    : roundNum === 1 && fortifiedFirstRound
    ? 6
    : 5;
  const defHitNeeded = displayedRoll ? displayedRoll.defenderTarget : 5;

  const pendingCardSide: Side | null =
    b && b.step === 'choose_cards'
      ? b.fpCardId === null && canControlSide('fp')
        ? 'fp'
        : b.shadowCardId === null && canControlSide('shadow')
        ? 'shadow'
        : null
      : null;

  const atkCardDef =
    displayedRoll?.attackerCardId ? EVENT_CARD_BY_ID[displayedRoll.attackerCardId] : null;
  const defCardDef =
    displayedRoll?.defenderCardId ? EVENT_CARD_BY_ID[displayedRoll.defenderCardId] : null;

  // === PEEK BOARD MODE: unobtrusive floating pill so player sees & zooms the full map! ===
  if (peekBoard) {
    return (
      <div className="wotr-battle-peek-bar" role="status" aria-live="polite">
        <span className="wotr-battle-peek-label">
          <Swords size={14} color="#fde047" />
          <span>
            Battle of <strong>{targetDef.name}</strong> (Round {roundNum}
            {isSiege ? ' • Siege' : ''})
            {!diceSettled ? ' • Dice Rolling…' : ''}
          </span>
        </span>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={onTogglePeekBoard}
        >
          <Swords size={13} /> Return to Battle
        </button>
      </div>
    );
  }

  const renderDicePool = (
    side: Side,
    rolls: number[],
    rerolls: number[],
    target: number,
    hits: number,
    roleLabel: string
  ) => {
    const dieColor = side === 'fp' ? '#eff6ff' : '#2a0b0e';
    const pipColor = side === 'fp' ? '#1e3a8a' : '#fca5a5';
    const rerollColor = side === 'fp' ? '#fef3c7' : '#451a03';
    const rerollPip = side === 'fp' ? '#92400e' : '#fde047';

    return (
      <div className={`wotr-battle-dice-col is-${side}`}>
        <div className="wotr-battle-dice-head">
          <span className="wotr-battle-dice-who">
            {roleLabel} (Hits {target}+)
          </span>
          <span
            className={`wotr-battle-hit-pill ${diceSettled ? 'is-visible' : ''} ${
              hits > 0 ? 'has-hits' : ''
            }`}
          >
            {diceSettled ? `${hits} HIT${hits === 1 ? '' : 'S'}` : 'Rolling…'}
          </span>
        </div>

        {/* Initial Combat Volley */}
        <div className="wotr-battle-dice-row">
          {rolls.length === 0 ? (
            <span className="wotr-battle-no-dice">0 Combat Dice</span>
          ) : (
            rolls.map((val, idx) => {
              const isHit = val >= target;
              return (
                <div
                  key={`${rollAnimId}-m-${idx}`}
                  className={`wotr-combat-die-slot ${
                    diceSettled ? (isHit ? 'is-hit' : 'is-miss') : 'is-rolling'
                  }`}
                >
                  <RollingDie
                    value={clampDie(val)}
                    rollKey={animateDice ? rollAnimId : null}
                    delayMs={animateDice ? idx * 95 : 0}
                    durationMs={animateDice ? 700 : 120}
                    size={isPhone ? 28 : 42}
                    color={dieColor}
                    pipColor={pipColor}
                    selected={diceSettled && isHit}
                    used={diceSettled && !isHit}
                  />
                  <span className="wotr-combat-die-tag">
                    {diceSettled ? (isHit ? 'HIT!' : 'MISS') : '…'}
                  </span>
                </div>
              );
            })
          )}
        </div>

        {/* Leader Re-Rolls Wave */}
        {rerolls.length > 0 && (
          <div className="wotr-battle-reroll-block">
            <div className="wotr-battle-reroll-label">
              <Crown size={11} /> Leader Re-Rolls
            </div>
            <div className="wotr-battle-dice-row">
              {rerolls.map((val, idx) => {
                const isHit = val >= target;
                return (
                  <div
                    key={`${rollAnimId}-r-${idx}`}
                    className={`wotr-combat-die-slot is-reroll ${
                      diceSettled ? (isHit ? 'is-hit' : 'is-miss') : 'is-rolling'
                    }`}
                  >
                    <RollingDie
                      value={clampDie(val)}
                      rollKey={animateDice ? rollAnimId : null}
                      delayMs={animateDice ? 840 + idx * 105 : 0}
                      durationMs={animateDice ? 660 : 120}
                      size={isPhone ? 26 : 38}
                      color={rerollColor}
                      pipColor={rerollPip}
                      selected={diceSettled && isHit}
                      used={diceSettled && !isHit}
                    />
                    <span className="wotr-combat-die-tag">
                      {diceSettled ? (isHit ? 'HIT!' : 'MISS') : '…'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="modal-backdrop wotr-battle-backdrop" style={{ zIndex: 175 }}>
      <div
        className="modal-card wotr-battle-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Battle of ${targetDef.name}`}
      >
        {/* === TOP HEADER + PEEK BOARD TOGGLE === */}
        <div className="wotr-battle-header">
          <div>
            <div className="wotr-battle-kicker">
              {isSiege ? (
                <>
                  <Castle size={12} /> STRONGHOLD SIEGE ASSAULT
                </>
              ) : fortifiedFirstRound && roundNum === 1 ? (
                <>
                  <Shield size={12} /> FORTIFIED ASSAULT (RD 1: ATTACKER HITS ON 6+)
                </>
              ) : (
                <>
                  <Swords size={12} /> FIELD BATTLE IN MIDDLE-EARTH
                </>
              )}
              <span>•</span>
              <span>
                {fromDef.name} → {targetDef.name}
              </span>
            </div>
            <h2 className="wotr-battle-title">
              Battle of {targetDef.name} — Round {roundNum}
            </h2>
          </div>

          <div className="wotr-battle-header-actions">
            {displayedRoll && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setReplayNonce((n) => n + 1)}
                title="Replay dice roll animation"
              >
                <RotateCcw size={13} /> Replay Dice
              </button>
            )}
            <button
              type="button"
              className="btn btn-accent btn-sm wotr-peek-btn"
              onClick={onTogglePeekBoard}
              title="Temporarily hide battle overlay to inspect the Middle-earth board"
            >
              <Eye size={13} /> Peek Board
            </button>
          </div>
        </div>

        {/* === OPPOSING MINIATURES BATTLEFIELD ARENA === */}
        <div className={`wotr-battle-arena ${isSiege ? 'is-siege' : ''}`}>
          {/* Attacker Column (Left) */}
          <div className={`wotr-battle-side-card is-${attackerSide}`}>
            <div className="wotr-battle-side-top">
              <div>
                <div className="wotr-battle-role-label">
                  ATTACKER • {attackerSide === 'fp' ? 'FREE PEOPLES' : 'SHADOW'}
                </div>
                <div className="wotr-battle-origin">From {fromDef.name}</div>
              </div>
              {displayedRoll && diceSettled && displayedRoll.attackerCasualties > 0 && (
                <span className="wotr-battle-dmg-badge">
                  -{displayedRoll.attackerCasualties} Hit
                  {displayedRoll.attackerCasualties === 1 ? '' : 's'}
                </span>
              )}
            </div>

            <div className="wotr-battle-mini-stage">
              {atkDisplayStack ? (
                <ArmyMiniatureFormation
                  stack={atkDisplayStack}
                  afterStack={atkAfterStack}
                  revealCasualties={Boolean(displayedRoll && diceSettled)}
                  facing="right"
                  size={isPhone ? 'sm' : 'md'}
                  onInspectCharacter={onInspectCharacter}
                />
              ) : (
                <div className="wotr-mini-empty">Attacking army eliminated</div>
              )}
            </div>

            <div className="wotr-battle-side-stats">
              <span>
                Units: <strong>{getArmyUnitCount(atkStatArmy)}</strong>
              </span>
              <span>
                Dice: <strong>{getArmyCombatStrength(atkStatArmy)}d6</strong>
              </span>
              <span>
                Lead: <strong>{getArmyLeadership(atkStatArmy, sarumanInPlay)}</strong>
              </span>
              <span>
                Hits: <strong>{atkHitNeeded}+</strong>
              </span>
            </div>

            {atkCardDef && (
              <button
                type="button"
                className={`wotr-battle-card-chip is-${atkCardDef.side}`}
                onClick={() => onInspectCard(atkCardDef.id)}
                title={`${atkCardDef.combatName}: ${atkCardDef.combatSummary}`}
              >
                <span>🃏 [{atkCardDef.initiative}] {atkCardDef.combatName}</span>
              </button>
            )}
          </div>

          {/* Center Clash Crest */}
          <div className="wotr-battle-vs-col">
            <div className={`wotr-battle-vs-badge ${!diceSettled ? 'is-clashing' : ''}`}>
              {isSiege ? <Castle size={20} /> : <Swords size={20} />}
            </div>
            <span className="wotr-battle-vs-text">{isSiege ? 'SIEGE' : 'VS'}</span>
          </div>

          {/* Defender Column (Right) */}
          <div className={`wotr-battle-side-card is-${defenderSide}`}>
            <div className="wotr-battle-side-top">
              <div>
                <div className="wotr-battle-role-label">
                  DEFENDER • {defenderSide === 'fp' ? 'FREE PEOPLES' : 'SHADOW'}
                </div>
                <div className="wotr-battle-origin">
                  {isSiege ? `Stronghold Garrison (${targetDef.name})` : `Holding ${targetDef.name}`}
                </div>
              </div>
              {displayedRoll && diceSettled && displayedRoll.defenderCasualties > 0 && (
                <span className="wotr-battle-dmg-badge">
                  -{displayedRoll.defenderCasualties} Hit
                  {displayedRoll.defenderCasualties === 1 ? '' : 's'}
                </span>
              )}
            </div>

            <div className="wotr-battle-mini-stage">
              {defDisplayStack ? (
                <ArmyMiniatureFormation
                  stack={defDisplayStack}
                  afterStack={defAfterStack}
                  revealCasualties={Boolean(displayedRoll && diceSettled)}
                  facing="left"
                  size={isPhone ? 'sm' : 'md'}
                  onInspectCharacter={onInspectCharacter}
                />
              ) : (
                <div className="wotr-mini-empty">Defending army eliminated</div>
              )}
            </div>

            <div className="wotr-battle-side-stats">
              <span>
                Units: <strong>{getArmyUnitCount(defStatArmy)}</strong>
              </span>
              <span>
                Dice: <strong>{getArmyCombatStrength(defStatArmy)}d6</strong>
              </span>
              <span>
                Lead: <strong>{getArmyLeadership(defStatArmy, sarumanInPlay)}</strong>
              </span>
              <span>
                Hits: <strong>{defHitNeeded}+</strong>
              </span>
            </div>

            {defCardDef && (
              <button
                type="button"
                className={`wotr-battle-card-chip is-${defCardDef.side}`}
                onClick={() => onInspectCard(defCardDef.id)}
                title={`${defCardDef.combatName}: ${defCardDef.combatSummary}`}
              >
                <span>🃏 [{defCardDef.initiative}] {defCardDef.combatName}</span>
              </button>
            )}
          </div>
        </div>

        {/* === ANIMATED DICE ROLL TRAY === */}
        {displayedRoll ? (
          <div className="wotr-battle-dice-arena">
            <div className="wotr-battle-dice-title">
              <Dices size={14} color="#fde047" />
              <span>
                COMBAT ROLL — ROUND {displayedRoll.round}
                {hasAnyRerolls ? ' (WITH LEADER RE-ROLLS)' : ''}
              </span>
            </div>

            <div className="wotr-battle-dice-grid">
              {renderDicePool(
                attackerSide,
                displayedRoll.attackerDice,
                displayedRoll.attackerRerolls,
                displayedRoll.attackerTarget,
                displayedRoll.attackerHits,
                'Attacker'
              )}
              {renderDicePool(
                defenderSide,
                displayedRoll.defenderDice,
                displayedRoll.defenderRerolls,
                displayedRoll.defenderTarget,
                displayedRoll.defenderHits,
                'Defender'
              )}
            </div>

            {displayedRoll.notes.length > 0 && diceSettled && (
              <div className="wotr-battle-notes">
                {displayedRoll.notes.map((n, idx) => (
                  <div key={idx}>• {n}</div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="wotr-battle-ready-banner">
            <Dices size={15} color="#f5d68a" />
            <span>
              Commit optional Combat Cards below, then roll{' '}
              <strong>{getArmyCombatStrength(atkDisplayStack)}d6</strong> vs{' '}
              <strong>{getArmyCombatStrength(defDisplayStack)}d6</strong>!
            </span>
          </div>
        )}

        {/* === CONCLUDED BATTLE BANNER (when decisive round wiped out a side) === */}
        {isConcludedRecap && activeReport && (
          <div
            className={`wotr-battle-outcome-banner is-${activeReport.outcome} ${
              diceSettled ? 'is-visible' : ''
            }`}
          >
            <div className="wotr-battle-outcome-text">
              <Trophy size={18} color="#fde047" />
              <span>
                {activeReport.outcome === 'attacker_won'
                  ? activeReport.conqueredSettlement
                    ? `${state.players[attackerSide].name} conquers ${targetDef.name} (${targetDef.vp} VP)!`
                    : `${state.players[attackerSide].name} wins the battle and clears ${targetDef.name}!`
                  : activeReport.outcome === 'mutual'
                  ? `Both armies are annihilated in ${targetDef.name}!`
                  : `${state.players[defenderSide].name} repels the assault on ${targetDef.name}!`}
              </span>
            </div>
            <AutoCloseSwitch sceneKey={`${recapKey}-${diceSettled}`} />
            <button
              type="button"
              className="btn btn-primary"
              onClick={onDismissConcluded}
            >
              Continue Campaign
            </button>
          </div>
        )}

        {/* === ACTIVE BATTLE ACTION CONTROLS === */}
        {b && (
          <div className="wotr-battle-controls">
            {b.step === 'choose_cards' ? (
              pendingCardSide && isPhone ? (
                <PhoneCombatPicker
                  key={`${pendingCardSide}-${b.round}`}
                  state={state}
                  side={pendingCardSide}
                  onSubmit={onSubmitCombatCard}
                  onInspect={onInspectCard}
                />
              ) : pendingCardSide ? (
                (() => {
                  const combatHand = state.players[pendingCardSide].hand;
                  const hoveredCombatDef =
                    hoveredModalCardId && combatHand.includes(hoveredModalCardId)
                      ? EVENT_CARD_BY_ID[hoveredModalCardId]
                      : null;
                  return (
                    <div>
                      <div
                        style={{
                          fontSize: 12.5,
                          fontWeight: 800,
                          marginBottom: 12,
                          color: '#fde68a',
                        }}
                      >
                        {state.players[pendingCardSide].name}: Choose an optional Combat Card (or Roll Dice Without a Card)
                      </div>
                      {combatHand.length === 0 ? (
                        <div className="wotr-hand-empty" style={{ margin: '8px auto' }}>
                          No Event cards in hand for Combat.
                        </div>
                      ) : (
                        <>
                          <CardHandFan
                            className="wotr-hand-fan is-modal"
                            mobileLayout="scroll"
                            items={combatHand.filter((cid) => Boolean(EVENT_CARD_BY_ID[cid]))}
                            getKey={(cid) => cid}
                            isPlayable={() => true}
                            getCardClassName={(cid) => {
                              const c = EVENT_CARD_BY_ID[cid];
                              return `wotr-fan-card is-${c.side} is-playable`;
                            }}
                            renderItem={(cid) => {
                              const c = EVENT_CARD_BY_ID[cid];
                              const isChar = isCharacterDeck(c.deck);
                              return (
                                <div
                                  role="button"
                                  tabIndex={0}
                                  className="wotr-fan-card-surface"
                                  onMouseEnter={() => setHoveredModalCardId(cid)}
                                  onMouseLeave={() =>
                                    setHoveredModalCardId((curr) => (curr === cid ? null : curr))
                                  }
                                  onFocus={() => setHoveredModalCardId(cid)}
                                  onBlur={() =>
                                    setHoveredModalCardId((curr) => (curr === cid ? null : curr))
                                  }
                                  onClick={() => onSubmitCombatCard(pendingCardSide, cid)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      onSubmitCombatCard(pendingCardSide, cid);
                                    }
                                  }}
                                  title={`Play Combat Card [${c.initiative}] ${c.combatName}: ${c.combatSummary}`}
                                >
                                  <EventCardArtLayer cardId={cid} />
                                  <div className="wotr-fan-badge-row">
                                    <span
                                      className={`wotr-deck-badge ${
                                        isChar ? 'is-character' : 'is-strategy'
                                      } is-${c.side}`}
                                    >
                                      {isChar ? '✦ CHR' : '⚜ STR'}
                                    </span>
                                    <span
                                      className="wotr-die-badge"
                                      title={`Initiative ${c.initiative}`}
                                    >
                                      {c.initiative}
                                    </span>
                                  </div>
                                  <div className="wotr-fan-card-footer">
                                    <span className="wotr-fan-combat-tag">
                                      [{c.initiative}] {c.combatName}
                                    </span>
                                  </div>
                                </div>
                              );
                            }}
                          />
                          <div className="wotr-modal-card-readout">
                            {hoveredCombatDef ? (
                              <>
                                <strong style={{ color: '#fde68a' }}>
                                  [{hoveredCombatDef.initiative}] {hoveredCombatDef.combatName}
                                </strong>{' '}
                                <span style={{ color: '#94a3b8' }}>({hoveredCombatDef.name})</span>
                                {' — '}
                                {hoveredCombatDef.combatSummary}
                              </>
                            ) : (
                              <span style={{ color: '#94a3b8' }}>
                                Hover any card to inspect its Combat Initiative &amp; Battle effect; click to commit it.
                              </span>
                            )}
                          </div>
                        </>
                      )}
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ marginTop: 6 }}
                        onClick={() => onSubmitCombatCard(pendingCardSide, 'none')}
                      >
                        🎲 Roll Combat Dice Without a Card
                      </button>
                    </div>
                  );
                })()
              ) : (
                <div style={{ fontSize: 13, color: '#94a3b8' }}>
                  {isPhone
                    ? `Waiting for ${state.players[b.fpCardId === null ? 'fp' : 'shadow'].name} to choose a combat card…`
                    : 'Waiting for Combat Card selection…'}
                </div>
              )
            ) : canControlSide(b.attackerSide) ? (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={
                    !diceSettled ||
                    (b.isSiege && !(liveAtkArmy?.units.some((u) => u.elite > 0) ?? false))
                  }
                  onClick={() => onContinueOrEnd('press')}
                >
                  ⚔️{' '}
                  {b.isSiege
                    ? 'Downgrade 1 Elite & Press Siege'
                    : `Press Attack (Round ${b.round + 1})`}
                </button>
                {isPhone && b.isSiege && !(liveAtkArmy?.units.some((u) => u.elite > 0) ?? false) && (
                  <span className="wotr-ph-text is-quiet">No Elite left to downgrade, so the siege cannot go on.</span>
                )}
                {!b.isSiege &&
                  targetDef.settlement === 'stronghold' &&
                  state.regions[b.targetRegionId].control === otherSide(b.attackerSide) && (
                    <button
                      type="button"
                      className="btn btn-accent"
                      disabled={!diceSettled}
                      onClick={() => onContinueOrEnd('retreat_into_stronghold')}
                    >
                      🏰 Defenders Withdraw into Stronghold
                    </button>
                  )}
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={!diceSettled}
                  onClick={() => onContinueOrEnd('cease')}
                >
                  Cease Attack
                </button>
              </div>
            ) : (
              <div style={{ fontSize: 13, color: '#94a3b8' }}>
                {diceSettled
                  ? isPhone
                    ? `Waiting for ${state.players[b.attackerSide].name} to press on or stop…`
                    : 'Waiting for Attacker decision…'
                  : 'Resolving combat dice & casualties…'}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
