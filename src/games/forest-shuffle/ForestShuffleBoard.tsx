import React from 'react';
import { FS_ASSETS } from './assets';
import { FOREST_CARD_MAP } from './data';
import { canAttachToSlot, getCaveDef, getHalfDef } from './engine';
import type { CardSlot, ForestCardDef, ForestPlayer, PlantedTree } from './types';

interface ForestShuffleBoardProps {
  player: ForestPlayer;
  deckCount: number;
  clearing: string[];
  winterCount: number;
  winterImages: string[];
  interactive: boolean;
  /** When playing a split card, the selected def + chosen side highlights glowing legal slots */
  placingDef: ForestCardDef | null;
  placingSide: CardSlot | null;
  canDraw: boolean;
  onDrawDeck?: () => void;
  onDrawClearing?: (idx: number) => void;
  onChooseSlot?: (treeUid: string, side: CardSlot) => void;
  onInspectCard?: (def: ForestCardDef, title?: string) => void;
}

export const ForestShuffleBoard: React.FC<ForestShuffleBoardProps> = ({
  player,
  deckCount,
  clearing,
  winterCount,
  winterImages,
  interactive,
  placingDef,
  placingSide,
  canDraw,
  onDrawDeck,
  onDrawClearing,
  onChooseSlot,
  onInspectCard,
}) => {
  const cave = getCaveDef(player.caveId);
  const placingHalf = placingDef && placingSide ? getHalfDef(placingDef, placingSide) : null;

  const isTreeSlotLegal = (tree: PlantedTree, side: CardSlot): boolean => {
    if (!interactive || !placingHalf || placingSide !== side) return false;
    return canAttachToSlot(tree, side, placingHalf);
  };

  return (
    <div className="fs-board">
      {/* Real Official Clearing Board + Face-Up Upright Cards */}
      <section className="fs-clearing-zone">
        <div
          className="fs-clearing-mat"
          style={{ backgroundImage: `url(${FS_ASSETS.clearingBoard})` }}
        >
          <div className="fs-deck-cluster">
            <button
              type="button"
              className="fs-deck-btn"
              disabled={!interactive || !canDraw || deckCount === 0}
              onClick={onDrawDeck}
              title="Draw from the forest deck"
            >
              <img src={FS_ASSETS.cardBack} alt="Forest deck" />
              <span className="fs-deck-count">{deckCount}</span>
            </button>

            <div className="fs-winter-stack" title={`${winterCount} of 3 Winter cards revealed`}>
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className={`fs-winter-pip ${i < winterCount ? 'is-revealed' : ''}`}
                >
                  {i < winterCount ? (
                    <img src={winterImages[i % winterImages.length]} alt={`Winter ${i + 1}`} />
                  ) : (
                    <span>❄</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="fs-clearing-cards">
            <div className="fs-clearing-label">
              Clearing ({clearing.length}/10)
              {clearing.length >= 8 && <span className="fs-warn-tag">Flushes at 10!</span>}
            </div>
            <div className="fs-clearing-row">
              {clearing.length === 0 ? (
                <span className="fs-empty-hint">The Clearing is empty.</span>
              ) : (
                clearing.map((cid, idx) => {
                  const def = FOREST_CARD_MAP[cid];
                  if (!def) return null;
                  return (
                    <div key={`${cid}-${idx}`} className="fs-card-wrap fs-clearing-card">
                      <button
                        type="button"
                        className="fs-card-btn"
                        disabled={!interactive || !canDraw}
                        onClick={() => onDrawClearing?.(idx)}
                      >
                        <img src={def.image} alt={def.name ?? def.code} />
                      </button>
                      <button
                        type="button"
                        className="fs-info-btn"
                        aria-label={`Inspect ${def.name ?? def.code}`}
                        onClick={() => onInspectCard?.(def)}
                      >
                        i
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Player's Cave & Planted Forest Trees */}
      <section className="fs-forest-zone">
        <div className="fs-forest-strip">
          {/* Player Cave (Real Upright Cave Art) */}
          <div className="fs-cave-slot">
            <div className="fs-card-wrap fs-cave-card">
              <img src={cave.image} alt={cave.name} />
            </div>
            <span className="fs-cave-count">{player.caveCards.length} tucked</span>
            <span className="fs-tree-caption">{cave.name}</span>
          </div>

          {/* Planted Trees & Shrubs with peeking tucked dwellers */}
          {player.forest.length === 0 ? (
            <div className="fs-no-trees">
              No trees planted yet — select a Tree/Shrub from your hand or plant any card face-down as a free <strong>Sapling</strong>!
            </div>
          ) : (
            player.forest.map((tree) => {
              const def = tree.isSapling ? null : FOREST_CARD_MAP[tree.defId];
              return (
                <div key={tree.uid} className={`fs-tree-cluster ${tree.isShrub ? 'is-shrub' : ''}`}>
                  {/* TOP slot */}
                  <div className="fs-slot-top">
                    {tree.top.map((a, ai) => {
                      const ad = FOREST_CARD_MAP[a.defId];
                      return (
                        <button
                          key={a.uid}
                          type="button"
                          className="fs-tuck-chip is-top"
                          style={{ marginLeft: ai > 0 ? -42 : 0 }}
                          onClick={() => ad && onInspectCard?.(ad, a.name)}
                          title={a.name}
                        >
                          <img src={ad?.image ?? FS_ASSETS.cardBack} alt={a.name} />
                        </button>
                      );
                    })}
                    {isTreeSlotLegal(tree, 'top') && (
                      <button
                        type="button"
                        className="fs-slot-target"
                        onClick={() => onChooseSlot?.(tree.uid, 'top')}
                      >
                        + Top
                      </button>
                    )}
                  </div>

                  {/* Middle Row: LEFT | TREE | RIGHT */}
                  <div className="fs-slot-mid">
                    <div className="fs-slot-side">
                      {tree.left.map((a, ai) => {
                        const ad = FOREST_CARD_MAP[a.defId];
                        return (
                          <button
                            key={a.uid}
                            type="button"
                            className="fs-tuck-chip is-left"
                            style={{ marginLeft: ai > 0 ? -44 : 0 }}
                            onClick={() => ad && onInspectCard?.(ad, a.name)}
                            title={a.name}
                          >
                            <img src={ad?.image ?? FS_ASSETS.cardBack} alt={a.name} />
                          </button>
                        );
                      })}
                      {isTreeSlotLegal(tree, 'left') && (
                        <button
                          type="button"
                          className="fs-slot-target"
                          onClick={() => onChooseSlot?.(tree.uid, 'left')}
                        >
                          + L
                        </button>
                      )}
                    </div>

                    <div className="fs-tree-center">
                      <button
                        type="button"
                        className="fs-tree-img-btn"
                        onClick={() => def && onInspectCard?.(def)}
                        disabled={!def}
                        title={tree.isSapling ? 'Sapling (counts as a Tree)' : tree.name}
                      >
                        <img
                          src={def?.image ?? FS_ASSETS.cardBack}
                          alt={tree.name}
                        />
                        {tree.isSapling && <span className="fs-sapling-badge">Sapling</span>}
                      </button>
                    </div>

                    <div className="fs-slot-side">
                      {tree.right.map((a, ai) => {
                        const ad = FOREST_CARD_MAP[a.defId];
                        return (
                          <button
                            key={a.uid}
                            type="button"
                            className="fs-tuck-chip is-right"
                            style={{ marginLeft: ai > 0 ? -44 : 0 }}
                            onClick={() => ad && onInspectCard?.(ad, a.name)}
                            title={a.name}
                          >
                            <img src={ad?.image ?? FS_ASSETS.cardBack} alt={a.name} />
                          </button>
                        );
                      })}
                      {isTreeSlotLegal(tree, 'right') && (
                        <button
                          type="button"
                          className="fs-slot-target"
                          onClick={() => onChooseSlot?.(tree.uid, 'right')}
                        >
                          + R
                        </button>
                      )}
                    </div>
                  </div>

                  {/* BOTTOM slot */}
                  <div className="fs-slot-bottom">
                    {tree.bottom.map((a, ai) => {
                      const ad = FOREST_CARD_MAP[a.defId];
                      return (
                        <button
                          key={a.uid}
                          type="button"
                          className="fs-tuck-chip is-bottom"
                          style={{ marginLeft: ai > 0 ? -42 : 0 }}
                          onClick={() => ad && onInspectCard?.(ad, a.name)}
                          title={a.name}
                        >
                          <img src={ad?.image ?? FS_ASSETS.cardBack} alt={a.name} />
                        </button>
                      );
                    })}
                    {isTreeSlotLegal(tree, 'bottom') && (
                      <button
                        type="button"
                        className="fs-slot-target"
                        onClick={() => onChooseSlot?.(tree.uid, 'bottom')}
                      >
                        + Bottom
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
