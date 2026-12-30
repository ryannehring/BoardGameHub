import React, { useRef } from 'react';
import { useGlide } from '../../hub/useGlide';
import { automaCardBack, automaCardFace, PATCHWORK_ASSETS } from './assets';
import { AUTOMA_CARD_BY_NUMBER, AUTOMA_FILTER_LABEL } from './automa';
import { PATCH_BY_ID } from './data';
import { getAutomaNextCardButtons } from './engine';
import { PatchTileArt } from './PatchTileArt';
import { count } from './tell';
import type { PatchworkState } from './types';

/** "Clover Cross, Loom Frame or River Runner" */
const oneOf = (names: readonly string[]) => names.join(', ').replace(/, ([^,]*)$/, ' or $1');

/** The Automa has no cloth. This is its card, why it took a patch, and what it has got. */
export const AutomaPanel = React.memo<{ state: PatchworkState; onInspect: (patchId: string) => void; onRules: () => void }>(({ state, onInspect, onRules }) => {
  const root = useRef<HTMLDivElement>(null);
  useGlide(root, state.seed);
  const { automa } = state;
  if (!automa) return null;
  const { lastDecision: done, currentCard } = automa;
  const card = currentCard ? AUTOMA_CARD_BY_NUMBER[currentCard] : null;
  const next = getAutomaNextCardButtons(state);
  const nameOf = (slot: number) => PATCH_BY_ID[done!.offered[slot]].name;
  const last = done?.steps.filter((step) => !step.skipped).pop();
  const pile = (label: string, ids: readonly string[], leather = 0) => (
    <div>
      <h3>{label}</h3>
      <div>
        {ids.map((id) => {
          const p = PATCH_BY_ID[id];
          return (
            <button key={id} type="button" onClick={() => onInspect(id)} aria-label={`About ${p.name}`} data-glide={id} data-glide-from={done?.chosenPatchId === id ? `slot-${done.chosenCircleIndex}` : undefined}>
              <PatchTileArt cells={p.cells} color={p.color} accent={p.accent} pattern={p.pattern} buttonIncome={p.buttonIncome} cellSize={11} />
            </button>
          );
        })}
        {Array.from({ length: leather }, (_, i) => <img key={i} src={PATCHWORK_ASSETS.tokens.leatherPatch} alt="Free patch" />)}
        {!ids.length && !leather && <small>None yet</small>}
      </div>
    </div>
  );
  return (
    <div ref={root} className="pw-automa">
      <div className="pw-automa-now">
        <img src={card ? automaCardFace(card.number) : automaCardBack(automa.deck, null)} alt={card ? `Its card: ${count(card.buttons, 'button')} to spend, ${card.income} at a blue button` : 'Its cards, face down'} />
        <div aria-live="polite">
          {!done || !card ? <p>On its turn it turns over a card. The card tells how much it may spend, and which patch it takes.</p> : (
            <>
              <p><b>This card lets it spend {count(card.buttons, 'button')}.</b></p>
              <p>
                {done.outcome === 'pass' ? 'None of the three patches was cheap enough, so it moved past you.'
                  : done.outcome === 'single' ? `Only ${nameOf(done.affordable[0])} was cheap enough, so it took that.`
                  : `It could take ${oneOf(done.affordable.map(nameOf))}. It took ${PATCH_BY_ID[done.chosenPatchId!].name}${last ? ` (${AUTOMA_FILTER_LABEL[last.filter].toLowerCase()})` : ''}.`}
              </p>
            </>
          )}
          {next !== null && <p>Its next card lets it spend {count(next, 'button')}.</p>}
          <button type="button" className="pw-btn" onClick={onRules}>How Automa plays</button>
        </div>
      </div>
      {pile('Its patches with buttons', automa.patchesWithButtons)}
      {pile('Without buttons', automa.patchesWithoutButtons, automa.leatherPatches)}
    </div>
  );
});
