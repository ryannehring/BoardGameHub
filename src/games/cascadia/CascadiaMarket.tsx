import React, { useRef } from 'react';
import { useGlide } from '../../hub/useGlide';
import { ANIMAL_META, CASCADIA_ASSETS } from './assets';
import { HABITAT_TILES } from './data';
import { getLegalTokenCoords, getMarketOverpopulation, tileWords } from './engine';
import type { CascadiaAction, CascadiaPlayer, CascadiaState } from './types';

/** A tile and an animal from different pairs, for a pinecone. */
export interface MixedPair { tile: number | null; animal: number | null }

interface CascadiaMarketProps {
  state: CascadiaState;
  /** Whoever chooses a pair at this device now, or null. */
  chooser: CascadiaPlayer | null;
  mixed: MixedPair;
  onMixed: (pair: MixedPair) => void;
  /** The animals to swap for a pinecone, or null while nobody swaps. */
  swap: number[] | null;
  onSwap: (slots: number[] | null) => void;
  onAction: (action: CascadiaAction) => void;
  /** With a keyboard the pairs have numbers. */
  numbered?: boolean;
  hold?: boolean;
}

/** The four pairs on offer, and what a pinecone can do about them. One thing at a time. */
export const CascadiaMarket: React.FC<CascadiaMarketProps> = ({ state, chooser, mixed, onMixed, swap, onSwap, onAction, numbered, hold }) => {
  const pairs = useRef<HTMLDivElement>(null);
  useGlide(pairs, state.seed, { hold });
  const mixing = Boolean(chooser && state.natureDecoupleActive);
  const three = getMarketOverpopulation(state.market);

  return (
    <div className="cas-market">
      <div ref={pairs} className="cas-pairs">
        {state.market.map(({ tileDefId, token, tokenNo }, i) => {
          const def = tileDefId === null ? null : HABITAT_TILES[tileDefId];
          // What somebody has just taken stays there in pale until the turn is over, so that everybody sees it.
          const tileTaken = i === state.draftedTileSlot && state.draftedTileDefId !== null;
          const animalTaken = i === state.draftedTokenSlot && state.draftedToken !== null;
          const tile = def ? (
            <>
              <img src={def.image} alt={`${tileWords(def)} tile`} data-glide={`tile-${i}-${def.id}`} />
              {def.keystone && <img className="cas-pair-cone" src={CASCADIA_ASSETS.tokens.nature} alt="Gives a pinecone" title="An animal on this tile gives a pinecone" />}
            </>
          ) : tileTaken && <img src={HABITAT_TILES[state.draftedTileDefId!].image} alt="" data-glide-spot="taken-tile" />;
          const animal = token ? <img src={CASCADIA_ASSETS.tokens[token]} alt={ANIMAL_META[token].one} data-glide={`animal-${i}-${tokenNo ?? token}`} />
            : animalTaken && <img src={CASCADIA_ASSETS.tokens[state.draftedToken!]} alt="" data-glide-spot="taken-animal" />;

          if (chooser && !mixing && !swap && def && token) {
            const homeless = !def.animals.includes(token) && getLegalTokenCoords(chooser.board, token).length === 0;
            return (
              <div key={i} className="cas-pair" data-take>
                <span className="cas-pair-tile">{tile}</span>
                <span className="cas-pair-animal">{animal}</span>
                <button
                  type="button" className="cas-pair-go"
                  onClick={() => onAction({ type: 'draft-pair', tileSlot: i, tokenSlot: i })}
                  aria-label={`Take the ${tileWords(def)} tile with ${ANIMAL_META[token].a}${homeless ? '. It has no home yet' : ''}`}
                >
                  {numbered && <kbd>{i + 1}</kbd>}Take{homeless && <small>no home yet</small>}
                </button>
              </div>
            );
          }
          return (
            <div key={i} className="cas-pair">
              {mixing && def
                ? <button type="button" className="cas-pair-tile" aria-pressed={mixed.tile === i} aria-label={`Choose the ${tileWords(def)} tile${def.keystone ? ' (gives a pinecone)' : ''}`} onClick={() => onMixed({ ...mixed, tile: i })}>{tile}</button>
                : <span className="cas-pair-tile" data-off={swap || !def ? true : undefined}>{tile}</span>}
              {mixing && token
                ? <button type="button" className="cas-pair-animal" aria-pressed={mixed.animal === i} aria-label={`Choose ${ANIMAL_META[token].a}`} onClick={() => onMixed({ ...mixed, animal: i })}>{animal}</button>
                : swap && token
                  ? <button type="button" className="cas-pair-animal" aria-pressed={swap.includes(i)} aria-label={`Swap ${ANIMAL_META[token].a} in pair ${i + 1}`} onClick={() => onSwap(swap.includes(i) ? swap.filter((x) => x !== i) : [...swap, i])}>{animal}</button>
                  : <span className="cas-pair-animal" data-off={token ? undefined : true}>{animal}</span>}
              {(tileTaken || animalTaken) && <span className="cas-pair-go">Taken</span>}
            </div>
          );
        })}
      </div>

      {chooser && (mixing ? (
        <div className="cas-market-go">
          <button type="button" className="cas-btn" onClick={() => onAction({ type: 'cancel-nature-decouple' })}>Never mind</button>
          <button type="button" className="cas-btn is-primary" disabled={mixed.tile === null || mixed.animal === null} onClick={() => onAction({ type: 'draft-pair', tileSlot: mixed.tile!, tokenSlot: mixed.animal! })}>
            {mixed.tile !== null && mixed.tile === mixed.animal ? 'Take pair (free)' : 'Take both (1 pinecone)'}
          </button>
        </div>
      ) : swap ? (
        <div className="cas-market-go">
          <button type="button" className="cas-btn" onClick={() => onSwap(null)}>Never mind</button>
          <button type="button" className="cas-btn is-primary" disabled={swap.length === 0} onClick={() => { onAction({ type: 'use-nature-wipe', slots: swap }); onSwap(null); }}>Swap them (1 pinecone)</button>
        </div>
      ) : (
        <>
          {three?.count === 3 && !state.usedOptionalWipeThisTurn && (
            <button type="button" className="cas-btn cas-three" onClick={() => onAction({ type: 'wipe-overpopulation' })}>
              <img src={CASCADIA_ASSETS.tokens[three.animal]} alt="" /> Swap the three {ANIMAL_META[three.animal].many} (free)
            </button>
          )}
          {chooser.natureTokens > 0 && (
            <div className="cas-cones">
              <h3><img src={CASCADIA_ASSETS.tokens.nature} alt="" /> You have {chooser.natureTokens === 1 ? 'a pinecone' : `${chooser.natureTokens} pinecones`}. Spend one?</h3>
              <button type="button" className="cas-btn" onClick={() => onAction({ type: 'use-nature-decouple' })}>Mix any tile with any animal</button>
              <button type="button" className="cas-btn" onClick={() => onSwap([])}>Swap animals</button>
            </div>
          )}
        </>
      ))}
    </div>
  );
};
