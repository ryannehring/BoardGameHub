import React from 'react';
import { Dices, Eye, ScrollText, Swords, X } from 'lucide-react';
import { CombatCutsceneModal, HotkeysGuideModal } from '../../../hub/CombatCutsceneShell';
import { RollingCustomDie } from '../../../hub/RollingDie';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { FOTF_ASSETS, getFactionMiniAsset } from '../assets';
import {
  BATTLE_DIE_FACES,
  BATTLE_FACE_META,
  CHARACTERS,
  HAND_LIMIT,
  LOCATIONS,
  REGIONS,
  SEARCH_DIE_FACES,
  SEARCH_FACE_META,
  SYMBOL_META,
} from '../data';
import { getThreatRate } from '../engine';
import { FateHelpCard, type InspectTarget } from '../FateHelpCard';
import { FateSeatDialog } from '../FateLobby';
import type { FateAction, FateGameState, ShadowEventReport } from '../types';
import { BATTLE_DIE_IMAGES, HOTKEYS, SEARCH_DIE_IMAGES } from '../viewHelpers';

export interface FateOverlaysProps {
  gameState: FateGameState;
  lan: ReturnType<typeof useLanRoom<FateGameState>>;
  isPhone: boolean;
  logOpen: boolean;
  setLogOpen: React.Dispatch<React.SetStateAction<boolean>>;
  waitingOnText: string | null;
  canActLocally: boolean;
  needsSeat: boolean;
  watchOnly: boolean;
  setWatchOnly: React.Dispatch<React.SetStateAction<boolean>>;
  handleClaimSeat: (seatIdx: number) => void;
  aiToast: string | null;
  canAnswerPrompt: boolean;
  peekBoard: boolean;
  setPeekBoard: React.Dispatch<React.SetStateAction<boolean>>;
  setCutscenesEnabled: (val: boolean) => void;
  rollAnimTick: number;
  activeShadowEventCutscene: ShadowEventReport | null;
  setDismissedEventId: React.Dispatch<React.SetStateAction<string | null>>;
  discardPick: string | null;
  setDiscardPick: React.Dispatch<React.SetStateAction<string | null>>;
  mirrorOrder: string[];
  setMirrorOrder: React.Dispatch<React.SetStateAction<string[]>>;
  inspectTarget: InspectTarget | null;
  setInspectTarget: React.Dispatch<React.SetStateAction<InspectTarget | null>>;
  phoneInspectAction: React.ComponentProps<typeof FateHelpCard>['action'];
  hotkeysOpen: boolean;
  setHotkeysOpen: React.Dispatch<React.SetStateAction<boolean>>;
  dispatchAction: (action: FateAction) => void;
}

export const FateOverlays: React.FC<FateOverlaysProps> = ({
  gameState,
  lan,
  isPhone,
  logOpen,
  setLogOpen,
  waitingOnText,
  canActLocally,
  needsSeat,
  watchOnly,
  setWatchOnly,
  handleClaimSeat,
  aiToast,
  canAnswerPrompt,
  peekBoard,
  setPeekBoard,
  setCutscenesEnabled,
  rollAnimTick,
  activeShadowEventCutscene,
  setDismissedEventId,
  discardPick,
  setDiscardPick,
  mirrorOrder,
  setMirrorOrder,
  inspectTarget,
  setInspectTarget,
  phoneInspectAction,
  hotkeysOpen,
  setHotkeysOpen,
  dispatchAction,
}) => (
  <>
    {/* CHRONICLE SLIDE-OVER DRAWER */}
    {logOpen && (
      <div
        className="fotf-chronicle-drawer"
        role="dialog"
        aria-modal="false"
        aria-label="Chronicle Log"
      >
        <div className="fotf-chronicle-head">
          <div className="fotf-help-title-row">
            <ScrollText size={16} color="#fbbf24" />
            <h4>Chronicle of Middle-earth</h4>
          </div>
          <button
            type="button"
            className="fotf-modal-close"
            onClick={() => setLogOpen(false)}
            aria-label="Close Chronicle drawer"
          >
            <X size={15} />
          </button>
        </div>
        <div className="fotf-chronicle-list">
          {gameState.log.map((entry) => (
            <div key={entry.id} className={`fotf-log-entry is-${entry.tone}`}>
              <span className="fotf-log-round">R{entry.round}</span>
              <p>{entry.text}</p>
            </div>
          ))}
        </div>
      </div>
    )}

    {/* ONLINE: WHO THE TABLE IS WAITING FOR (non-blocking) */}
    {waitingOnText && !logOpen && !(isPhone && canActLocally) && (
      <div className="fotf-ai-toast fotf-wait-toast" role="status" aria-live="polite">
        <span className="fotf-ai-toast-kicker">ONLINE ROOM</span>
        <p>{waitingOnText}</p>
      </div>
    )}

    {/* ONLINE: NO SEAT YET (joined late, or this tab lost its seat) */}
    {needsSeat && !watchOnly && lan.roomId && (
      <FateSeatDialog
        state={gameState}
        roomId={lan.roomId}
        lobby={lan.lobby}
        seatOwners={lan.seatOwners}
        onClaim={(i) => void handleClaimSeat(i)}
        onWatch={() => setWatchOnly(true)}
      />
    )}

    {/* NON-BLOCKING BOTTOM-RIGHT AI SPOTLIGHT TOAST (Suppressed when Chronicle open) */}
    {aiToast && !logOpen && !isPhone && (
      <div className="fotf-ai-toast" role="status" aria-live="polite">
        <span className="fotf-ai-toast-kicker">FELLOWSHIP AI</span>
        <p>{aiToast}</p>
      </div>
    )}

    {/* INTERACTIVE BATTLE CUTSCENE MODAL (CombatCutsceneModal + Peek Board) */}
    {gameState.pendingPrompt?.kind === 'battle-mitigate' && canAnswerPrompt && (() => {
      const b = gameState.pendingPrompt.battle;
      const loc = gameState.locations[b.locationId];
      const seat = gameState.players[b.actorPlayerIndex];
      return (
        <CombatCutsceneModal
          stay
          kicker={`BARAD-DÛR BATTLE RESOLUTION · ${LOCATIONS[b.locationId].name.toUpperCase()}`}
          title={`Clash at ${LOCATIONS[b.locationId].name}`}
          subtitle={
            b.nazgulPresent
              ? 'A Nazgûl shrieks overhead! Spend Ring tokens to reroll or Valor to press the attack.'
              : b.inHaven
                ? 'Defending inside a Friendly Haven — Overrun losses are negated!'
                : 'Resolve the White Battle Dice — spend Ring to reroll or Valor for +1 Shadow hit.'
          }
          accentColor="#f59e0b"
          peekBoard={peekBoard}
          onTogglePeek={() => setPeekBoard((p) => !p)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={() => {
            setPeekBoard(false);
            dispatchAction({ type: 'BATTLE_CONFIRM' });
          }}
          continueLabel="Confirm Battle Results"
          returnLabel="Return to Battle"
          leftSide={{
            roleLabel: 'FREE PEOPLES',
            name: CHARACTERS[b.characterId].name,
            sublabel: `${b.friendlyBefore} Friendly → ${Math.max(0, b.friendlyBefore - b.friendlyRemoved)} left`,
            accentColor: '#38bdf8',
            imageUrl: FOTF_ASSETS.portraits[b.characterId],
            imageAlt: CHARACTERS[b.characterId].name,
            imageFit: 'cover',
            sprites: Array.from({ length: Math.min(6, b.friendlyBefore) }, (_, i) => ({
              src: getFactionMiniAsset(loc.friendlyFaction),
              alt: 'Friendly troop',
              fallen: i >= b.friendlyBefore - b.friendlyRemoved,
            })),
            stats: [
              { label: 'Friendly Loss', value: `-${b.friendlyRemoved}`, tone: b.friendlyRemoved > 0 ? 'bad' : 'good' },
              { label: 'Ring / Valor', value: `${seat.tokens.ring} / ${seat.tokens.valor}`, tone: 'gold' },
            ],
          }}
          rightSide={{
            roleLabel: 'SHADOW HOST',
            name: b.nazgulPresent ? 'Shadow Troops & Nazgûl' : 'Forces of Mordor',
            sublabel: `${b.shadowBefore} Shadow → ${Math.max(0, b.shadowBefore - b.shadowRemoved)} left`,
            accentColor: '#ef4444',
            imageUrl: b.nazgulPresent ? FOTF_ASSETS.minis.nazgul : FOTF_ASSETS.minis.baradDur,
            imageAlt: 'Shadow Host',
            imageFit: 'contain',
            sprites: Array.from({ length: Math.min(6, b.shadowBefore) }, (_, i) => ({
              src: FOTF_ASSETS.minis.shadow,
              alt: 'Shadow troop',
              fallen: i >= b.shadowBefore - b.shadowRemoved,
            })),
            stats: [
              { label: 'Shadow Slain', value: `-${b.shadowRemoved}`, tone: b.shadowRemoved > 0 ? 'good' : 'neutral' },
              { label: 'Nazgûl', value: b.nazgulPushed ? 'BANISHED!' : b.nazgulPresent ? 'PRESENT' : 'None', tone: b.nazgulPushed ? 'good' : b.nazgulPresent ? 'bad' : 'neutral' },
            ],
          }}
          centerBadge={{
            primary: `${b.shadowRemoved} vs ${b.friendlyRemoved}`,
            secondary: 'SLAIN / LOST',
            tone: b.shadowRemoved >= b.friendlyRemoved ? 'gold' : 'danger',
          }}
        >
          <div className="fotf-cutscene-dice-tray">
            {isPhone && (
              <p className="fotf-ph-outcome">
                You lose <strong>{b.friendlyRemoved}</strong> of {b.friendlyBefore} · Shadow loses{' '}
                <strong>{b.shadowRemoved}</strong> of {b.shadowBefore}
              </p>
            )}
            <div className="fotf-dice-strip">
              {b.diceFaces.map((face, idx) => (
                <div key={idx} className="fotf-die-column">
                  <RollingCustomDie
                    value={face}
                    allFaces={BATTLE_DIE_FACES}
                    faceImages={BATTLE_DIE_IMAGES}
                    rollKey={`${b.id}-${rollAnimTick}-${idx}`}
                    delayMs={idx * 90}
                    size={56}
                    outcome={
                      face === 'rout'
                        ? 'hit'
                        : face === 'exchange'
                          ? 'retreat'
                          : 'miss'
                    }
                    outcomeLabel={BATTLE_FACE_META[face].badge}
                    title={BATTLE_FACE_META[face].desc}
                  />
                  <button
                    type="button"
                    className="fotf-reroll-btn"
                    disabled={seat.tokens.ring <= 0}
                    onClick={() => dispatchAction({ type: 'BATTLE_REROLL', dieIndex: idx })}
                  >
                    <Dices size={12} /> Reroll (-1 Ring)
                  </button>
                </div>
              ))}
            </div>
            <div className="fotf-mitigate-bar">
              <button
                type="button"
                className="fotf-btn-secondary"
                disabled={seat.tokens.valor <= 0 || b.shadowRemoved >= loc.shadowTroops}
                onClick={() => dispatchAction({ type: 'BATTLE_SPEND_VALOR' })}
              >
                <Swords size={14} /> Spend 1 Valor (+1 Shadow Hit) · Have {seat.tokens.valor}
              </button>
            </div>
          </div>
        </CombatCutsceneModal>
      );
    })()}

    {/* INTERACTIVE SEARCH ROLL CUTSCENE (Eye of Sauron & Frodo & Sam) */}
    {gameState.pendingPrompt?.kind === 'search-mitigate' && canAnswerPrompt && (() => {
      const s = gameState.pendingPrompt.search;
      const seat = gameState.players[s.actorPlayerIndex];
      const canSamAid = !gameState.characters['frodo-sam'].abilityUsedThisTurn && !s.samAidUsed;
      return (
        <CombatCutsceneModal
          stay
          kicker={`EYE OF SAURON SEARCH ROLL · ${LOCATIONS[s.locationId].name.toUpperCase()}`}
          title="Shadow Searches for Frodo & Sam"
          subtitle={
            s.usedOneRing
              ? 'Frodo slipped on the One Ring — all Search damage canceled!'
              : `Rolled ${s.diceCount} Search ${s.diceCount === 1 ? 'die' : 'dice'}${s.cloaksSpent > 0 ? ` (${s.cloaksSpent} avoided with Cloak)` : ''}. Spend Ring tokens or Sam’s Aid to reroll!`
          }
          accentColor="#ef4444"
          peekBoard={peekBoard}
          onTogglePeek={() => setPeekBoard((p) => !p)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={() => {
            setPeekBoard(false);
            dispatchAction({ type: 'SEARCH_CONFIRM' });
          }}
          continueLabel={s.hopeLost > 0 ? `Accept (-${s.hopeLost} Hope)` : 'Slip By Safely'}
          returnLabel="Return to Search"
          leftSide={{
            roleLabel: 'RING-BEARERS',
            name: 'Frodo & Sam',
            sublabel: `Hope: ${gameState.hope} → ${Math.max(0, gameState.hope - s.hopeLost)}`,
            accentColor: '#fbbf24',
            imageUrl: FOTF_ASSETS.portraits['frodo-sam'],
            imageAlt: 'Frodo & Sam',
            imageFit: 'cover',
            stats: [
              { label: 'Hope Penalty', value: s.hopeLost > 0 ? `-${s.hopeLost}` : '0 SAFE', tone: s.hopeLost > 0 ? 'bad' : 'good' },
              { label: 'Ring Tokens', value: `${seat.tokens.ring}`, tone: 'gold' },
            ],
          }}
          rightSide={{
            roleLabel: 'THE LIDLESS EYE',
            name: REGIONS[s.regionId].name,
            sublabel: `${s.diceCount} Search ${s.diceCount === 1 ? 'Die' : 'Dice'}`,
            accentColor: '#dc2626',
            imageUrl: FOTF_ASSETS.minis.eye,
            imageAlt: 'Eye of Sauron',
            imageFit: 'contain',
            stats: [
              { label: 'Cloaks Used', value: `${s.cloaksSpent}`, tone: 'good' },
              { label: 'Recall', value: s.nazgulRecalled ? 'NAZGÛL RECALLED' : 'None', tone: s.nazgulRecalled ? 'good' : 'neutral' },
            ],
          }}
          centerBadge={{
            primary: s.hopeLost > 0 ? `-${s.hopeLost} HOPE` : 'UNSEEN',
            secondary: 'SEARCH TEST',
            tone: s.hopeLost > 0 ? 'danger' : 'gold',
          }}
        >
          <div className="fotf-cutscene-dice-tray">
            <div className="fotf-dice-strip">
              {s.diceFaces.map((face, idx) => (
                <div key={idx} className="fotf-die-column">
                  <RollingCustomDie
                    value={face}
                    allFaces={SEARCH_DIE_FACES}
                    faceImages={SEARCH_DIE_IMAGES}
                    rollKey={`${s.id}-${rollAnimTick}-${idx}`}
                    delayMs={idx * 75}
                    size={52}
                    outcome={
                      face === 'slip' || face === 'recall' ? 'hit' : 'miss'
                    }
                    outcomeLabel={SEARCH_FACE_META[face].badge}
                    title={SEARCH_FACE_META[face].desc}
                  />
                  <div className="fotf-die-btn-stack">
                    {canSamAid && (
                      <button
                        type="button"
                        className="fotf-reroll-btn is-gold"
                        onClick={() => dispatchAction({ type: 'SEARCH_REROLL', dieIndex: idx, useSamAid: true })}
                      >
                        Sam’s Aid
                      </button>
                    )}
                    <button
                      type="button"
                      className="fotf-reroll-btn"
                      disabled={seat.tokens.ring <= 0}
                      onClick={() => dispatchAction({ type: 'SEARCH_REROLL', dieIndex: idx })}
                    >
                      -1 Ring
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {!s.usedOneRing && s.hopeLost >= 2 && gameState.hope > 1 && (
              <div className="fotf-mitigate-bar">
                <button
                  type="button"
                  className="fotf-btn-danger"
                  onClick={() => dispatchAction({ type: 'SEARCH_USE_RING' })}
                >
                  Put on the One Ring (-1 Hope instead of -{s.hopeLost} Hope)
                </button>
              </div>
            )}
          </div>
        </CombatCutsceneModal>
      );
    })()}

    {/* MAJOR EVENT CUTSCENE (Skies Darken / Haven Fallen / Objective Won) */}
    {!gameState.pendingPrompt && activeShadowEventCutscene && (
      <CombatCutsceneModal
        kicker={
          activeShadowEventCutscene.kind === 'skies-darken'
            ? 'ESCALATION EVENT'
            : activeShadowEventCutscene.kind === 'objective-complete'
              ? 'FELLOWSHIP MILESTONE'
              : activeShadowEventCutscene.kind === 'stronghold-captured'
                ? 'STRONGHOLD LIBERATED'
                : 'HAVEN OVERRUN'
        }
        title={activeShadowEventCutscene.title}
        subtitle={activeShadowEventCutscene.subtitle}
        accentColor={
          activeShadowEventCutscene.kind === 'objective-complete' ||
          activeShadowEventCutscene.kind === 'stronghold-captured'
            ? '#fbbf24'
            : '#ef4444'
        }
        peekBoard={peekBoard}
        onTogglePeek={() => setPeekBoard((p) => !p)}
        onDisableCutscenes={() => setCutscenesEnabled(false)}
        onClose={() => {
          setPeekBoard(false);
          setDismissedEventId(activeShadowEventCutscene.id);
        }}
        leftSide={{
          roleLabel: 'FELLOWSHIP',
          name: `Hope ${gameState.hope}/${gameState.maxHope}`,
          imageUrl:
            activeShadowEventCutscene.kind === 'objective-complete'
              ? FOTF_ASSETS.minis.hopeStar
              : FOTF_ASSETS.minis.haven,
          imageAlt: 'Fellowship Hope',
          imageFit: 'contain',
        }}
        rightSide={{
          roleLabel: 'MORDOR',
          name: `Threat Rate ${getThreatRate(gameState)}`,
          imageUrl:
            activeShadowEventCutscene.kind === 'skies-darken'
              ? FOTF_ASSETS.minis.baradDur
              : FOTF_ASSETS.minis.stronghold,
          imageAlt: 'Shadow Threat',
          imageFit: 'contain',
        }}
      />
    )}

    {/* DISCARD TO HAND LIMIT MODAL (Explicit Player Agency + Peek Board) */}
    {gameState.pendingPrompt?.kind === 'discard-to-limit' && canAnswerPrompt && (
      peekBoard ? (
        <div className="bgh-cs-peek-bar" role="status">
          <span className="bgh-cs-peek-label">
            <strong>Discard down to {HAND_LIMIT} cards ({gameState.pendingPrompt.mustDiscard} left)</strong>
          </span>
          <button type="button" className="bgh-cs-btn is-primary" onClick={() => setPeekBoard(false)}>
            <Eye size={13} /> Return to Choice <kbd className="bgh-cs-kbd">P</kbd>
          </button>
        </div>
      ) : (
        <div className="fotf-modal-backdrop">
          <div
            className="fotf-choice-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Discard to Hand Limit"
          >
            <div className="fotf-help-header">
              <h3>Hand Limit Exceeded — Discard {gameState.pendingPrompt.mustDiscard} {gameState.pendingPrompt.mustDiscard === 1 ? 'Card' : 'Cards'}</h3>
              <button type="button" className="fotf-btn-ghost" onClick={() => setPeekBoard(true)}>
                <Eye size={14} /> Peek Board <kbd>P</kbd>
              </button>
            </div>
            <div className="fotf-choice-grid">
              {gameState.players[gameState.pendingPrompt.playerIndex].hand.map((card) => (
                <button
                  key={card.uid}
                  type="button"
                  className={`fotf-discard-pick-btn${isPhone && discardPick === card.uid ? ' is-selected' : ''}`}
                  onClick={() =>
                    isPhone
                      ? setDiscardPick(card.uid)
                      : dispatchAction({
                          type: 'DISCARD_HAND_CARD',
                          playerIndex: gameState.pendingPrompt!.kind === 'discard-to-limit' ? gameState.pendingPrompt!.playerIndex : 0,
                          cardUid: card.uid,
                        })
                  }
                >
                  <strong>{card.title}</strong>
                  <span>{card.symbols.map((s) => SYMBOL_META[s].label).join(' · ') || 'Event'}</span>
                  {isPhone && card.kind === 'event' && <span>{card.description}</span>}
                </button>
              ))}
            </div>
            {isPhone && (
              <button
                type="button"
                className="fotf-ph-btn is-main is-danger"
                disabled={!discardPick}
                onClick={() => {
                  if (!discardPick || gameState.pendingPrompt?.kind !== 'discard-to-limit') return;
                  dispatchAction({
                    type: 'DISCARD_HAND_CARD',
                    playerIndex: gameState.pendingPrompt.playerIndex,
                    cardUid: discardPick,
                  });
                  setDiscardPick(null);
                }}
              >
                {discardPick ? 'Discard this card' : 'Pick a card to discard'}
              </button>
            )}
          </div>
        </div>
      )
    )}

    {/* MIRROR OF GALADRIEL MODAL (Reorder Top 3 Shadow Cards + Peek Board) */}
    {gameState.pendingPrompt?.kind === 'mirror-reorder' && canAnswerPrompt && (
      peekBoard ? (
        <div className="bgh-cs-peek-bar" role="status">
          <span className="bgh-cs-peek-label">
            <strong>Mirror of Galadriel — Reorder Shadow Deck</strong>
          </span>
          <button type="button" className="bgh-cs-btn is-primary" onClick={() => setPeekBoard(false)}>
            <Eye size={13} /> Return to Choice <kbd className="bgh-cs-kbd">P</kbd>
          </button>
        </div>
      ) : (
        <div className="fotf-modal-backdrop">
          <div
            className="fotf-choice-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Mirror of Galadriel"
          >
            <div className="fotf-help-header">
              <h3>Mirror of Galadriel — Top {mirrorOrder.length} Shadow Cards</h3>
              <button type="button" className="fotf-btn-ghost" onClick={() => setPeekBoard(true)}>
                <Eye size={14} /> Peek Board <kbd>P</kbd>
              </button>
            </div>
            <p className="fotf-small-note">Order from TOP (drawn first) to BOTTOM:</p>
            <div className="fotf-mirror-list">
              {mirrorOrder.map((uid, idx) => {
                const sc = gameState.shadowDeck.find((c) => c.uid === uid);
                if (!sc) return null;
                return (
                  <div key={uid} className="fotf-mirror-row">
                    <span className="fotf-round-chip">#{idx + 1}</span>
                    <div className="fotf-mirror-info">
                      <strong>{sc.title}</strong>
                      <span>
                        {LOCATIONS[sc.targetLocation].name} · March {sc.marchCount} / Spawn {sc.spawnCount}
                      </span>
                    </div>
                    <div className="fotf-mirror-btns">
                      <button
                        type="button"
                        className="fotf-btn-ghost"
                        disabled={idx === 0}
                        onClick={() => {
                          const next = [...mirrorOrder];
                          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                          setMirrorOrder(next);
                        }}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="fotf-btn-ghost"
                        disabled={idx === mirrorOrder.length - 1}
                        onClick={() => {
                          const next = [...mirrorOrder];
                          [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                          setMirrorOrder(next);
                        }}
                      >
                        ↓
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="fotf-mitigate-bar">
              <button
                type="button"
                className="fotf-btn-primary"
                onClick={() => dispatchAction({ type: 'REORDER_SHADOW_TOP', orderedUids: mirrorOrder })}
              >
                Confirm Shadow Order
              </button>
            </div>
          </div>
        </div>
      )
    )}

    {/* CONTEXTUAL INSPECTOR & RULES MODAL */}
    <FateHelpCard
      target={inspectTarget}
      state={gameState}
      onClose={() => setInspectTarget(null)}
      action={phoneInspectAction}
    />

    {/* KEYBOARD HOTKEYS MODAL (`?`) */}
    {hotkeysOpen && (
      <HotkeysGuideModal
        title="The Lord of the Rings: Fate of the Fellowship"
        accentColor="#f59e0b"
        shortcuts={HOTKEYS}
        onClose={() => setHotkeysOpen(false)}
      />
    )}
  </>
);
