import React from 'react';
import { Info } from 'lucide-react';
import {
  AUTOMA_CARD_BY_NUMBER,
  AUTOMA_FILTER_LABEL,
  ROMAN,
  getAutomaLevel,
} from './automa';
import { automaCardBack, automaCardFace, PATCHWORK_ASSETS } from './assets';
import { PATCH_BY_ID } from './data';
import { getAutomaNextCardButtons, getScoreBreakdown } from './engine';
import { PatchTileArt } from './PatchTileArt';
import type { PatchworkState } from './types';

export interface AutomaPanelProps {
  state: PatchworkState;
  /** Opens the inspect pop-up for a patch on one of Automa's piles. */
  onInspectPatch?: (patchId: string) => void;
  /** Opens the Automa rules tab. */
  onShowRules?: () => void;
  variant?: 'side' | 'main';
}

/** Automa's table area: its card, why it chose, its two patch piles and its running score. */
export const AutomaPanel: React.FC<AutomaPanelProps> = ({
  state,
  onInspectPatch,
  onShowRules,
  variant = 'side',
}) => {
  const automa = state.automa;
  if (!automa) return null;
  const bot = state.players[automa.playerId];
  const decision = automa.lastDecision;
  const card = automa.currentCard ? AUTOMA_CARD_BY_NUMBER[automa.currentCard] : null;
  const nextButtons = getAutomaNextCardButtons(state);
  const score = getScoreBreakdown(state, automa.playerId);
  const lvl = getAutomaLevel(automa.level);

  const chosenPatch = decision?.chosenPatchId ? PATCH_BY_ID[decision.chosenPatchId] : null;
  const offeredNames = decision?.offered.map((id) => PATCH_BY_ID[id]?.name ?? id) ?? [];

  const pileChips = (ids: readonly string[]) =>
    ids.map((id, i) => {
      const p = PATCH_BY_ID[id];
      if (!p) return null;
      return (
        <button
          key={`${id}-${i}`}
          type="button"
          className="pw-automa-pile-chip"
          onClick={() => onInspectPatch?.(id)}
          title={`${p.name}: ${p.cells.length} squares, ${p.buttonIncome} button${p.buttonIncome === 1 ? '' : 's'}`}
          aria-label={`Inspect ${p.name}`}
        >
          <PatchTileArt
            cells={p.cells}
            color={p.color}
            accent={p.accent}
            pattern={p.pattern}
            buttonIncome={p.buttonIncome}
            cellSize={7}
            showButtons={false}
          />
          {p.buttonIncome > 0 && <b>{p.buttonIncome}</b>}
        </button>
      );
    });

  const scoreParts: string[] = [`7×7 ${score.sevenBySevenBonus}`];
  if (score.automa) {
    if (lvl.scoresButtons) scoreParts.push(`buttons ${score.automa.buttonPoints}`);
    if (lvl.scoresPatchesWithButtons) scoreParts.push(`patches ${score.automa.patchPoints}`);
    if (lvl.scoresButtonsOnPatches) scoreParts.push(`patch buttons ${score.automa.patchButtonPoints}`);
  }

  return (
    <div className={`pw-automa-panel is-${variant}`} aria-label={`${bot.name}'s cards and piles`}>
      <div className="pw-automa-cards">
        <figure className="pw-automa-card">
          <img
            src={card ? automaCardFace(card.number) : automaCardBack(automa.deck, null)}
            alt={
              card
                ? `Automa card ${card.number}: ${card.buttons} buttons, filters ${card.filters
                    .map((f) => AUTOMA_FILTER_LABEL[f])
                    .join(', ') || 'none'}, income +${card.income}`
                : 'Automa deck, no card revealed yet'
            }
            draggable={false}
          />
          <figcaption>{card ? `Card #${card.number}` : 'No card yet'}</figcaption>
        </figure>
        <div className="pw-automa-deckinfo">
          <span className="pw-automa-level">
            Level {ROMAN[automa.level]} · {lvl.name}
          </span>
          <span>
            {automa.deck === 'tactical' ? 'Tactical' : 'Normal'} deck: {automa.drawPile.length} left ·{' '}
            {automa.discardPile.length} discarded
          </span>
          {automa.deck === 'tactical' && (
            <span className="pw-automa-next">
              <img
                src={automaCardBack('tactical', nextButtons)}
                alt={nextButtons === null ? 'Next card unknown' : `Next card: ${nextButtons} buttons`}
                draggable={false}
              />
              Next card: <strong>{nextButtons ?? '?'}</strong> button{nextButtons === 1 ? '' : 's'}
            </span>
          )}
          {card && (
            <span>
              Income per marker: <strong>+{card.income}</strong>
            </span>
          )}
          {onShowRules && (
            <button type="button" className="pw-automa-rules-btn" onClick={onShowRules}>
              <Info size={12} /> Automa rules
            </button>
          )}
        </div>
      </div>

      <div className="pw-automa-decision" aria-live="polite">
        {!decision ? (
          <p>Automa reveals a card on its turn and takes a patch it can afford with the card's buttons.</p>
        ) : (
          <>
            <strong className="pw-automa-verdict">
              {chosenPatch
                ? `Took ${chosenPatch.name} → pile ${decision.pile === 'buttons' ? 'with' : 'without'} buttons`
                : 'Passed'}
              <em>
                {' '}
                ({decision.fromPos} → {decision.toPos})
              </em>
            </strong>
            <ol className="pw-automa-offer">
              {offeredNames.map((name, i) => {
                const p = PATCH_BY_ID[decision.offered[i]];
                const affordable = decision.affordable.includes(i);
                const chosen = decision.chosenCircleIndex === i;
                return (
                  <li
                    key={decision.offered[i]}
                    className={`${chosen ? 'is-chosen' : ''} ${affordable ? '' : 'is-out'}`}
                  >
                    <span>{name}</span>
                    <small>
                      {p ? `${p.buttonCost}b · ${p.timeCost}t · ${p.cells.length}sq` : ''}
                      {affordable ? '' : ' · too dear'}
                    </small>
                  </li>
                );
              })}
            </ol>
            {decision.steps.length > 0 && (
              <ol className="pw-automa-steps">
                {decision.steps.map((st, n) => (
                  <li key={st.filter} className={st.skipped ? 'is-skipped' : ''}>
                    <b>{n + 1}.</b> {AUTOMA_FILTER_LABEL[st.filter]}:{' '}
                    {st.skipped
                      ? 'none fit, skipped'
                      : st.kept.map((k) => offeredNames[k]).join(', ')}
                  </li>
                ))}
              </ol>
            )}
            {(decision.incomeEarned > 0 || decision.leatherTaken.length > 0 || decision.claimedBonus) && (
              <p className="pw-automa-extras">
                {decision.incomeEarned > 0 ? `+${decision.incomeEarned} buttons income. ` : ''}
                {decision.leatherTaken.length > 0
                  ? `Took ${decision.leatherTaken.length} leather patch${decision.leatherTaken.length === 1 ? '' : 'es'}. `
                  : ''}
                {decision.claimedBonus ? 'Took the 7×7 tile!' : ''}
              </p>
            )}
          </>
        )}
      </div>

      <div className="pw-automa-piles">
        <div className="pw-automa-pile">
          <span>
            With buttons <b>{automa.patchesWithButtons.length}</b>
          </span>
          <div className="pw-automa-pile-row">
            {automa.patchesWithButtons.length ? pileChips(automa.patchesWithButtons) : <em>empty</em>}
          </div>
        </div>
        <div className="pw-automa-pile">
          <span>
            Without buttons <b>{automa.patchesWithoutButtons.length + automa.leatherPatches}</b>
          </span>
          <div className="pw-automa-pile-row">
            {pileChips(automa.patchesWithoutButtons)}
            {Array.from({ length: automa.leatherPatches }, (_, i) => (
              <img
                key={`leather-${i}`}
                src={PATCHWORK_ASSETS.tokens.leatherPatch}
                alt="Leather patch"
                className="pw-automa-leather"
              />
            ))}
            {automa.patchesWithoutButtons.length + automa.leatherPatches === 0 && <em>empty</em>}
          </div>
        </div>
      </div>

      <div className="pw-automa-score">
        <span>{scoreParts.join(' + ')}</span>
        <strong>{score.finalScore} pts</strong>
      </div>
    </div>
  );
};
