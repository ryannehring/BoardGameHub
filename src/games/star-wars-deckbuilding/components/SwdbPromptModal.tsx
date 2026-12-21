import React, { useEffect, useState } from 'react';
import { Coins, Crosshair, Eye, Shield, Sparkles, Swords, X, ZoomIn } from 'lucide-react';
import { isTypingInInput } from '../../../hub/useTabletopPreferences';
import { useIsTouch } from '../../../hub/useViewport';
import { BaseCardView, DeckCardView, PlanetOrb } from '../CardView';
import { baseImageUrl, cardImageUrl, getBaseDef, getCardDef } from '../data';
import {
  chooseNextBase,
  getEffectivePurchaseCost,
  getOpponent,
  getPlayer,
  getRecoverCandidates,
  hasForce,
  resolveChoiceResOrRepair,
  resolveChooseDamageTarget,
  resolveCoruscantScry,
  resolveDestroyCapitalShip,
  resolveDiscardFromHand,
  resolveExileCards,
  resolveExileGalaxyRow,
  resolveFreeAcquire,
  resolveInquisitorChoice,
  resolveJawaBuyDiscard,
  resolveJerjerrodScry,
  resolveOpponentChoice,
  resolvePeekOpponentHand,
  resolveRecoverDiscard,
  resolveRevealGalaxyTop,
  resolveTatooineSwap,
} from '../engine';
import { resolvePick } from '../expansionEngine';
import { PickPromptDialog } from '../ExpansionUI';
import {
  canSeatBuyAffiliation,
  enemyFaction,
  factionLong,
  factionShort,
  isEnemyAffiliation,
} from '../factions';
import type { HelpInspectTarget } from '../SwdbHelpCard';
import type { StarWarsDeckState } from '../types';

interface PromptModalProps {
  state: StarWarsDeckState;
  multiSelectUids: string[];
  setMultiSelectUids: React.Dispatch<React.SetStateAction<string[]>>;
  commitMove: (updater: (prev: StarWarsDeckState) => StarWarsDeckState, recordUndo?: boolean) => void;
  onExpand: (target: NonNullable<HelpInspectTarget>) => void;
}

export const PromptModal: React.FC<PromptModalProps> = ({
  state,
  multiSelectUids,
  setMultiSelectUids,
  commitMove,
  onExpand,
}) => {
  const [tatooineRowUid, setTatooineRowUid] = useState<string | null>(null);
  const [peekBoard, setPeekBoard] = useState(false);
  const isTouch = useIsTouch();
  const tapWord = isTouch ? 'Tap' : 'Click';
  const prompt = state.prompt;
  useEffect(() => {
    setTatooineRowUid(null);
    setPeekBoard(false);
  }, [prompt?.type, state.version]);

  // Allow P hotkey to toggle Peek Board during any choice modal (e.g. Choose Your Next Base),
  // and Esc to return from Peek Board back to the choice modal.
  useEffect(() => {
    if (!prompt) return;
    const onPromptKey = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        setPeekBoard((v) => !v);
      } else if (e.key === 'Escape' && peekBoard) {
        e.preventDefault();
        setPeekBoard(false);
      }
    };
    window.addEventListener('keydown', onPromptKey, true);
    return () => window.removeEventListener('keydown', onPromptKey, true);
  }, [prompt, peekBoard]);

  if (!prompt) return null;
  const player = getPlayer(state, prompt.faction);
  const opp = getOpponent(state, prompt.faction);

  const promptLabel =
    prompt.type === 'choose-base'
      ? 'Choose Your Next Base'
      : prompt.type === 'discard-from-hand'
      ? 'Choose Discard'
      : prompt.type === 'free-acquire'
      ? prompt.sourceName
      : prompt.type === 'exile-cards'
      ? 'Exile Cards'
      : prompt.type === 'destroy-capital-ship'
      ? prompt.sourceName
      : prompt.type === 'choose-damage-target'
      ? prompt.sourceName
      : prompt.type === 'tatooine-swap'
      ? 'Tatooine Swap'
      : prompt.type === 'coruscant-scry'
      ? 'Coruscant Intel'
      : prompt.type === 'pick'
      ? prompt.title
      : 'Resolve Card Choice';

  if (peekBoard) {
    return (
      <div className="sw-peek-banner" role="region" aria-label="Peeking at board">
        <Eye size={15} />
        <span>Peeking at Board — <strong>{promptLabel}</strong></span>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setPeekBoard(false)}
        >
          Return to Choice <kbd className="sw-kbd">P</kbd>
        </button>
      </div>
    );
  }

  const peekTrigger = (
    <button
      type="button"
      className="btn btn-ghost btn-sm sw-peek-board-btn"
      onClick={() => setPeekBoard(true)}
      title="Temporarily hide this dialog to inspect the Galaxy Row, Fleet, and Discard piles (P)"
    >
      <Eye size={13} /> Peek Board <kbd className="sw-kbd">P</kbd>
    </button>
  );

  const toggleMulti = (uid: string, limit: number) => {
    setMultiSelectUids((prev) => {
      if (prev.includes(uid)) return prev.filter((x) => x !== uid);
      if (prev.length >= limit) return prev;
      return [...prev, uid];
    });
  };

  if (prompt.type === 'pick') {
    return (
      <PickPromptDialog
        prompt={prompt}
        label={promptLabel}
        peekTrigger={peekTrigger}
        tapWord={tapWord}
        onResolve={(ids) => commitMove((s) => resolvePick(s, ids), false)}
        onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
      />
    );
  }

  if (prompt.type === 'choose-base') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 920 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">Choose Your Next Base</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">{prompt.reason}</p>
          <div className="sw-base-choice-grid">
            {player.availableBaseIds.map((baseId) => {
              const def = getBaseDef(baseId);
              return (
                <div
                  key={baseId}
                  className={`sw-base-choice-card sw-aff-${def.faction}`}
                >
                  {def.imageUrl && (
                    <div
                      className="sw-base-choice-img-wrap"
                      onClick={() => onExpand({ kind: 'base', def })}
                      title={`Inspect ${def.name}`}
                    >
                      <img src={def.imageUrl} alt={def.name} className="sw-base-choice-img" />
                      <button
                        type="button"
                        className="sw-expand-btn"
                        aria-label={`Inspect ${def.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onExpand({ kind: 'base', def });
                        }}
                      >
                        <ZoomIn size={13} />
                      </button>
                    </div>
                  )}
                  <div className="sw-base-choice-head">
                    <PlanetOrb base={def} size={32} />
                    <div>
                      <strong>{def.name}</strong>
                      <span className="sw-base-hp-badge">{def.hp} HP</span>
                    </div>
                  </div>
                  <p>{def.abilityText}</p>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => commitMove((s) => chooseNextBase(s, baseId), false)}
                  >
                    Deploy {def.name}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'choice-inquisitor') {
    const amt = prompt.amount;
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 540 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">{prompt.cardName}</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">Choose one bonus for this turn:</p>
          <div className="sw-choice-row">
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => commitMove((s) => resolveInquisitorChoice(s, 'attack'))}
            >
              <Swords size={15} /> +{amt} Attack
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => commitMove((s) => resolveInquisitorChoice(s, 'resource'))}
            >
              <Coins size={15} /> +{amt} Resource{amt > 1 ? 's' : ''}
            </button>
            <button
              type="button"
              className="btn btn-accent"
              onClick={() => commitMove((s) => resolveInquisitorChoice(s, 'force'))}
            >
              <Sparkles size={15} /> +{amt} Force
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'choice-res-or-repair') {
    const baseDamage = player.activeBase?.damage ?? 0;
    const canRepair = Boolean(player.activeBase && baseDamage > 0);
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 540 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">{prompt.cardName}</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">Choose one effect for this turn:</p>
          <div className="sw-choice-row">
            <button
              type="button"
              className="btn btn-primary sw-choice-option-btn"
              onClick={() => commitMove((s) => resolveChoiceResOrRepair(s, 'resources'))}
            >
              <Coins size={15} />
              <span>
                Gain +{prompt.resourcesAmount} Resource{prompt.resourcesAmount > 1 ? 's' : ''}
              </span>
            </button>
            <button
              type="button"
              className="btn btn-success sw-choice-option-btn"
              disabled={!canRepair}
              title={!canRepair ? 'Base is currently at full HP' : `Repair up to ${prompt.repairAmount} damage`}
              onClick={() => commitMove((s) => resolveChoiceResOrRepair(s, 'repair'))}
            >
              <Shield size={15} />
              <span>
                Repair {prompt.repairAmount} Damage
                {!canRepair ? ' (Base at full HP)' : ` (${baseDamage} dmg)`}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'opponent-choice') {
    const canDiscard = player.hand.length > 0;
    const bonusLabel =
      prompt.kind === 'b-wing'
        ? `${prompt.cardName} gains +2 Attack`
        : `${getPlayer(state, prompt.sourceFaction).name} gains +1 Force`;
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 560 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">
              {player.name}: Respond to {prompt.cardName}
            </h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">
            {prompt.cardName} forces you to choose one of the following outcomes:
          </p>
          <div className="sw-choice-row">
            <button
              type="button"
              className="btn btn-danger sw-choice-option-btn"
              disabled={!canDiscard}
              title={!canDiscard ? 'Your hand is empty' : 'Discard 1 card from your hand'}
              onClick={() => commitMove((s) => resolveOpponentChoice(s, 'discard'), false)}
            >
              <span>Discard 1 Card{!canDiscard ? ' (Hand empty)' : ''}</span>
            </button>
            <button
              type="button"
              className="btn btn-primary sw-choice-option-btn"
              onClick={() => commitMove((s) => resolveOpponentChoice(s, 'bonus'), false)}
            >
              <span>{bonusLabel}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'discard-from-hand') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card">
          <div className="sw-modal-head-row">
            <h2 className="modal-title">Discard {prompt.count} Card{prompt.count > 1 ? 's' : ''}</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">{prompt.reason}</p>
          <div className="sw-modal-card-grid">
            {player.hand.map((c) => (
              <DeckCardView
                key={c.uid}
                instance={c}
                variant="hand"
                selected={multiSelectUids.includes(c.uid)}
                onClick={() => toggleMulti(c.uid, prompt.count)}
                onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
              />
            ))}
          </div>
          <div className="sw-modal-footer">
            {prompt.canCancel && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => commitMove((s) => resolveDiscardFromHand(s, []), false)}
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              className="btn btn-danger"
              disabled={multiSelectUids.length !== prompt.count}
              onClick={() => commitMove((s) => resolveDiscardFromHand(s, multiSelectUids), false)}
            >
              Confirm Discard ({multiSelectUids.length}/{prompt.count})
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'exile-cards') {
    const needsExact = prompt.exactCount !== undefined;
    const canConfirm = needsExact
      ? multiSelectUids.length === prompt.exactCount
      : multiSelectUids.length > 0;
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card">
          <div className="sw-modal-head-row">
            <h2 className="modal-title">
              {needsExact
                ? `Exile ${prompt.exactCount} Card`
                : `Exile Up To ${prompt.maxCount} Card${prompt.maxCount > 1 ? 's' : ''}`}
            </h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">{prompt.reason}</p>
          {prompt.fromHand && player.hand.length > 0 && (
            <>
              <h4 className="sw-modal-subhead">Your Hand</h4>
              <div className="sw-modal-card-grid">
                {player.hand.map((c) => (
                  <DeckCardView
                    key={c.uid}
                    instance={c}
                    variant="compact"
                    selected={multiSelectUids.includes(c.uid)}
                    onClick={() => toggleMulti(c.uid, prompt.maxCount)}
                    onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                  />
                ))}
              </div>
            </>
          )}
          {prompt.fromDiscard && player.discard.length > 0 && (
            <>
              <h4 className="sw-modal-subhead">Your Discard Pile</h4>
              <div className="sw-modal-card-grid">
                {player.discard.map((c) => (
                  <DeckCardView
                    key={c.uid}
                    instance={c}
                    variant="compact"
                    selected={multiSelectUids.includes(c.uid)}
                    onClick={() => toggleMulti(c.uid, prompt.maxCount)}
                    onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                  />
                ))}
              </div>
            </>
          )}
          <div className="sw-modal-footer">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveExileCards(s, []), false)}
            >
              {needsExact ? 'Cancel' : 'Skip Exile'}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!canConfirm}
              onClick={() => commitMove((s) => resolveExileCards(s, multiSelectUids), false)}
            >
              Exile Selected ({multiSelectUids.length}/{prompt.maxCount})
              {prompt.drawOnExile ? ` → Draw ${prompt.drawOnExile}` : ''}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'free-acquire') {
    const eligible = state.galaxyRow.filter((c) => {
      const def = getCardDef(c.defId);
      return (
        prompt.allowedAffiliations.includes(def.affiliation) &&
        (prompt.maxCost === null || def.cost <= prompt.maxCost)
      );
    });
    const destTag =
      prompt.destination === 'top-of-deck'
        ? 'FREE → Top of Deck'
        : prompt.destination === 'hand'
        ? prompt.exileAtEndOfTurn
          ? 'FREE → Hand (Exile EOT)'
          : 'FREE → Hand'
        : 'FREE → Discard';
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card">
          <div className="sw-modal-head-row">
            <h2 className="modal-title">{prompt.sourceName}: Free Acquisition</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">{prompt.reason}</p>
          {eligible.length === 0 ? (
            <div className="sw-empty-slot" style={{ margin: '12px 0' }}>
              No eligible cards are currently in the Galaxy Row.
              {prompt.canDefer
                ? ` You can ${isTouch ? 'tap' : 'click'} "Use Later This Turn" to keep this ability ready after clearing/refreshing the Galaxy Row.`
                : ''}
            </div>
          ) : (
            <div className="sw-modal-card-grid">
              {eligible.map((c) => (
                <DeckCardView
                  key={c.uid}
                  instance={c}
                  variant="hand"
                  effectiveCost={0}
                  canBuy
                  damagePreview={destTag}
                  onClick={() => commitMove((s) => resolveFreeAcquire(s, c.uid, false), false)}
                  onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                />
              ))}
            </div>
          )}
          <div className="sw-modal-footer">
            {prompt.canDefer && (
              <button
                type="button"
                className="btn btn-accent"
                onClick={() => commitMove((s) => resolveFreeAcquire(s, null, true), false)}
              >
                Use Later This Turn
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveFreeAcquire(s, null, false), false)}
            >
              {eligible.length === 0 ? 'Continue' : 'Skip'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'coruscant-scry') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 580 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">Coruscant Imperial Intelligence</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">
            {tapWord} the card you want to <strong>keep on top</strong> of the Galaxy Deck. The other card
            will be discarded.
          </p>
          <div className="sw-modal-card-grid">
            {prompt.cards.map((c) => (
              <DeckCardView
                key={c.uid}
                instance={c}
                variant="hand"
                onClick={() => commitMove((s) => resolveCoruscantScry(s, c.uid), false)}
                onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'reveal-galaxy-top') {
    const revDef = getCardDef(prompt.card.defId);
    const enemy = enemyFaction(state, prompt.faction);
    const outcomeText =
      revDef.affiliation === 'empire'
        ? prompt.kind === 'scout-trooper'
          ? 'Empire card revealed → Gain +1 Force (card returns to top of Galaxy Deck).'
          : 'Empire card revealed → Draw 1 card (card returns to top of Galaxy Deck).'
        : revDef.affiliation === enemy
        ? 'Enemy card revealed → Discard it to the Galaxy Discard pile!'
        : 'Neutral card revealed → Returned to top of Galaxy Deck (no bonus).';
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 460 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">{prompt.sourceName}: Galaxy Deck Intel</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">{outcomeText}</p>
          <div style={{ display: 'flex', justifyContent: 'center', margin: '12px 0' }}>
            <DeckCardView
              instance={prompt.card}
              variant="hand"
              onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
            />
          </div>
          <div className="sw-choice-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => commitMove((s) => resolveRevealGalaxyTop(s), false)}
            >
              Confirm Outcome
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'jerjerrod-scry') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 820 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">Moff Jerjerrod: Top of Galaxy Deck</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">
            {prompt.canSwap
              ? `The Force is with you! ${tapWord} any Galaxy Row card below to swap it with this top card, or keep it on top.`
              : 'You do not hold the Force — you may inspect the top card, then return it to the top of the Galaxy Deck.'}
          </p>
          <h4 className="sw-modal-subhead">Top Card of Galaxy Deck</h4>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
            <DeckCardView
              instance={prompt.card}
              variant="hand"
              onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
            />
          </div>
          {prompt.canSwap && (
            <>
              <h4 className="sw-modal-subhead">Swap With a Galaxy Row Card (Optional)</h4>
              <div className="sw-modal-card-grid">
                {state.galaxyRow.map((c) => (
                  <DeckCardView
                    key={c.uid}
                    instance={c}
                    variant="compact"
                    onClick={() => commitMove((s) => resolveJerjerrodScry(s, c.uid), false)}
                    onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                  />
                ))}
              </div>
            </>
          )}
          <div className="sw-modal-footer">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => commitMove((s) => resolveJerjerrodScry(s, null), false)}
            >
              Keep on Top of Galaxy Deck
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'peek-opponent-hand') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 780 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">{prompt.sourceName}: Opponent&apos;s Hand</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">
            {prompt.canPlaceOnTop
              ? `The Force is with you! ${tapWord} 1 card from ${opp.name}'s hand to place it on top of their deck.`
              : `Scouting ${opp.name}'s hand (${opp.hand.length} cards). Gain the Force to place a card on top of their deck.`}
          </p>
          {opp.hand.length === 0 ? (
            <div className="sw-empty-slot">{opp.name}&apos;s hand is currently empty.</div>
          ) : (
            <div className="sw-modal-card-grid">
              {opp.hand.map((c) => (
                <DeckCardView
                  key={c.uid}
                  instance={c}
                  variant="hand"
                  canBuy={prompt.canPlaceOnTop}
                  onClick={
                    prompt.canPlaceOnTop
                      ? () => commitMove((s) => resolvePeekOpponentHand(s, c.uid), false)
                      : undefined
                  }
                  onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                />
              ))}
            </div>
          )}
          <div className="sw-modal-footer">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => commitMove((s) => resolvePeekOpponentHand(s, null), false)}
            >
              {prompt.canPlaceOnTop ? 'Skip (Leave Hand Unchanged)' : 'Done Scouting'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'recover-discard') {
    const candidates = getRecoverCandidates(player, prompt.filter);
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card">
          <div className="sw-modal-head-row">
            <h2 className="modal-title">{prompt.sourceName}</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">{prompt.reason}</p>
          {candidates.length === 0 ? (
            <div className="sw-empty-slot" style={{ margin: '12px 0' }}>
              No matching cards are currently in your discard pile.
            </div>
          ) : (
            <div className="sw-modal-card-grid">
              {candidates.map((c) => (
                <DeckCardView
                  key={c.uid}
                  instance={c}
                  variant="hand"
                  canBuy
                  onClick={() => commitMove((s) => resolveRecoverDiscard(s, c.uid, false), false)}
                  onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                />
              ))}
            </div>
          )}
          <div className="sw-modal-footer">
            {prompt.canDefer && (
              <button
                type="button"
                className="btn btn-accent"
                onClick={() => commitMove((s) => resolveRecoverDiscard(s, null, true), false)}
              >
                Use Later This Turn
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveRecoverDiscard(s, null, false), false)}
            >
              {candidates.length === 0 ? 'Continue' : 'Skip'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'destroy-capital-ship') {
    const enemy = enemyFaction(state, prompt.faction);
    const galaxyShips = state.galaxyRow.filter((c) => {
      const d = getCardDef(c.defId);
      return (
        d.type === 'capital-ship' &&
        (prompt.allowAnyGalaxyShips || (prompt.allowEnemyGalaxyShips && d.affiliation === enemy))
      );
    });
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card">
          <div className="sw-modal-head-row">
            <h2 className="modal-title">{prompt.sourceName}</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">
            Choose a Capital Ship to destroy immediately
            {prompt.selfCardUidToExile ? ' (this card will be exiled)' : ''}:
          </p>
          {prompt.allowOppShips && opp.capitalShips.length > 0 && (
            <>
              <h4 className="sw-modal-subhead">Enemy Capital Ships in Play</h4>
              <div className="sw-modal-card-grid">
                {opp.capitalShips.map((ship) => (
                  <DeckCardView
                    key={ship.uid}
                    instance={ship}
                    variant="enemy-ship"
                    canAttackShip
                    damagePreview="INSTANT DESTROY"
                    onClick={() =>
                      commitMove(
                        (s) => resolveDestroyCapitalShip(s, { zone: 'opp-play', uid: ship.uid }),
                        false
                      )
                    }
                    onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                  />
                ))}
              </div>
            </>
          )}
          {galaxyShips.length > 0 && (
            <>
              <h4 className="sw-modal-subhead">Capital Ships in Galaxy Row</h4>
              <div className="sw-modal-card-grid">
                {galaxyShips.map((ship) => (
                  <DeckCardView
                    key={ship.uid}
                    instance={ship}
                    variant="enemy-ship"
                    canAttackShip
                    damagePreview="DESTROY IN ROW"
                    onClick={() =>
                      commitMove(
                        (s) => resolveDestroyCapitalShip(s, { zone: 'galaxy-row', uid: ship.uid }),
                        false
                      )
                    }
                    onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                  />
                ))}
              </div>
            </>
          )}
          <div className="sw-modal-footer">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveDestroyCapitalShip(s, null), false)}
            >
              Cancel / Use Later
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'choose-damage-target') {
    const oppBaseDefModal = opp.activeBase ? getBaseDef(opp.activeBase.defId) : null;
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 680 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">
              {prompt.sourceName}: Deal {prompt.damage} Damage
            </h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">
            Exile {prompt.sourceName} and select a target to deal {prompt.damage} direct damage:
          </p>
          <div className="sw-choice-row" style={{ marginBottom: 12 }}>
            <button
              type="button"
              className="btn btn-danger sw-choice-option-btn"
              disabled={!opp.activeBase}
              onClick={() =>
                commitMove((s) => resolveChooseDamageTarget(s, { kind: 'base' }), false)
              }
            >
              <Crosshair size={15} />
              <span>
                {oppBaseDefModal
                  ? `Enemy Base: ${oppBaseDefModal.name} (${Math.max(0, oppBaseDefModal.hp - (opp.activeBase?.damage ?? 0))}/${oppBaseDefModal.hp} HP) → −${prompt.damage}`
                  : 'Enemy Base Destroyed'}
              </span>
            </button>
          </div>
          {opp.capitalShips.length > 0 && (
            <>
              <h4 className="sw-modal-subhead">Or Target an Enemy Capital Ship</h4>
              <div className="sw-modal-card-grid">
                {opp.capitalShips.map((ship) => (
                  <DeckCardView
                    key={ship.uid}
                    instance={ship}
                    variant="enemy-ship"
                    canAttackShip
                    damagePreview={`−${prompt.damage} DAMAGE`}
                    onClick={() =>
                      commitMove(
                        (s) => resolveChooseDamageTarget(s, { kind: 'ship', uid: ship.uid }),
                        false
                      )
                    }
                    onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                  />
                ))}
              </div>
            </>
          )}
          <div className="sw-modal-footer">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveChooseDamageTarget(s, null), false)}
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'jawa-buy-discard') {
    const eligible = state.galaxyDiscard.filter((c) => {
      const d = getCardDef(c.defId);
      return canSeatBuyAffiliation(state, prompt.faction, d.affiliation);
    });
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card">
          <div className="sw-modal-head-row">
            <h2 className="modal-title">{prompt.sourceName ?? 'Jawa Scavenger'}: Buy from Galaxy Discard</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">
            Exile {prompt.sourceName ?? 'Jawa Scavenger'} and pay normal Resource cost
            {prompt.toHand ? '; the card goes to your hand' : ''} (You have{' '}
            <strong>{state.turnPool.resources} Res</strong>):
          </p>
          {eligible.length === 0 ? (
            <div className="sw-empty-slot">No eligible cards in the Galaxy Discard pile.</div>
          ) : (
            <div className="sw-modal-card-grid">
              {eligible.map((c) => {
                const cost = getEffectivePurchaseCost(state, c.defId);
                const affordable = state.turnPool.resources >= cost;
                return (
                  <DeckCardView
                    key={c.uid}
                    instance={c}
                    variant="hand"
                    canBuy={affordable}
                    dimmed={!affordable}
                    damagePreview={affordable ? `Buy (${cost} Res)` : `Needs ${cost} Res`}
                    onClick={
                      affordable
                        ? () => commitMove((s) => resolveJawaBuyDiscard(s, c.uid), false)
                        : undefined
                    }
                    onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                  />
                );
              })}
            </div>
          )}
          <div className="sw-modal-footer">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveJawaBuyDiscard(s, null), false)}
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'exile-galaxy-row') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card">
          <div className="sw-modal-head-row">
            <h2 className="modal-title">{prompt.sourceName}: Discard Galaxy Row Card</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">Choose 1 card in the Galaxy Row to discard and replace:</p>
          <div className="sw-modal-card-grid">
            {state.galaxyRow.map((c) => (
              <DeckCardView
                key={c.uid}
                instance={c}
                variant="hand"
                onClick={() => commitMove((s) => resolveExileGalaxyRow(s, c.uid, false), false)}
                onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
              />
            ))}
          </div>
          <div className="sw-modal-footer">
            {prompt.canDefer && (
              <button
                type="button"
                className="btn btn-accent"
                onClick={() => commitMove((s) => resolveExileGalaxyRow(s, null, true), false)}
              >
                Use Later This Turn
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveExileGalaxyRow(s, null, false), false)}
            >
              Skip
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'tatooine-swap') {
    const rebelDiscards = state.galaxyDiscard.filter((c) => getCardDef(c.defId).affiliation === 'rebel');
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 860 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">Tatooine Revealed (+1 Resource)</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">{prompt.reason}</p>
          {rebelDiscards.length === 0 ? (
            <div className="sw-empty-slot" style={{ margin: '12px 0' }}>
              No Rebel cards are currently in the Galaxy Discard pile. (+1 Resource already gained!)
            </div>
          ) : (
            <>
              <h4 className="sw-modal-subhead">1. Select Galaxy Row Card to Swap Out</h4>
              <div className="sw-modal-card-grid">
                {state.galaxyRow.map((c) => (
                  <DeckCardView
                    key={c.uid}
                    instance={c}
                    variant="compact"
                    selected={tatooineRowUid === c.uid}
                    onClick={() => setTatooineRowUid(c.uid)}
                    onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                  />
                ))}
              </div>
              <h4 className="sw-modal-subhead">
                2. {tapWord} a Rebel Card from Galaxy Discard to Swap In
              </h4>
              <div className="sw-modal-card-grid">
                {rebelDiscards.map((c) => (
                  <DeckCardView
                    key={c.uid}
                    instance={c}
                    variant="compact"
                    canBuy={Boolean(tatooineRowUid)}
                    dimmed={!tatooineRowUid}
                    onClick={
                      tatooineRowUid
                        ? () =>
                            commitMove(
                              (s) =>
                                resolveTatooineSwap(s, {
                                  rowCardUid: tatooineRowUid,
                                  discardCardUid: c.uid,
                                }),
                              false
                            )
                        : undefined
                    }
                    onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                  />
                ))}
              </div>
            </>
          )}
          <div className="sw-modal-footer">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveTatooineSwap(s, null), false)}
            >
              {rebelDiscards.length === 0 ? 'Continue' : 'Skip Swap'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};

