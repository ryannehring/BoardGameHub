import React, { useState } from 'react';
import { X } from 'lucide-react';
import { TAG_LABEL, TREE_SYMBOL_COLOR } from './assets';
import type { ForestCardDef, ForestShuffleState } from './types';

export type ForestInspectTarget =
  | { kind: 'card'; def: ForestCardDef; highlight?: string }
  | { kind: 'guide'; tab?: 'rules' | 'bonuses' };

interface ForestShuffleHelpCardProps {
  target: ForestInspectTarget | null;
  state: ForestShuffleState;
  onClose: () => void;
}

export const ForestShuffleHelpCard: React.FC<ForestShuffleHelpCardProps> = ({
  target,
  state,
  onClose,
}) => {
  const [tab, setTab] = useState<'rules' | 'bonuses'>(
    target?.kind === 'guide' ? (target.tab ?? 'rules') : 'rules'
  );

  if (!target) return null;

  const renderHalf = (label: string, h: NonNullable<ForestCardDef['top']>) => (
    <div className="fs-half-box">
      <div className="fs-half-head">
        <strong>{label}: {h.name}</strong>
        <span className="fs-sym-pill" style={{ background: TREE_SYMBOL_COLOR[h.symbol] }}>
          {h.symbol}
        </span>
      </div>
      <div className="fs-half-meta">
        <span>Cost: <strong>{h.cost}</strong></span>
        <span>{h.tags.map((t) => TAG_LABEL[t]).join(', ')}</span>
      </div>
      {h.effect && <p><strong>Effect:</strong> {h.effect}</p>}
      {h.bonus && <p className="fs-bonus-line"><strong>Color Bonus:</strong> {h.bonus}</p>}
      <p><strong>Scoring:</strong> {h.scoreText}</p>
    </div>
  );

  return (
    <div
      className="fs-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Forest Shuffle Inspector & Rules"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="fs-modal-card">
        <div className="fs-modal-head">
          <h2>
            {target.kind === 'card'
              ? target.def.name ?? `${target.def.top?.name ?? target.def.left?.name} / ${target.def.bottom?.name ?? target.def.right?.name}`
              : 'Forest Shuffle Guide'}
          </h2>
          <button
            type="button"
            className="fs-icon-btn"
            onClick={onClose}
            aria-label="Close Forest Shuffle inspector"
          >
            <X size={18} />
          </button>
        </div>

        {target.kind === 'card' && (
          <div className="fs-inspect-body">
            <img className="fs-inspect-img" src={target.def.image} alt={target.def.name ?? target.def.code} />
            <div className="fs-inspect-meta">
              <span className="fs-chip">
                {target.def.expansion === 'base' ? 'Base Game' : target.def.expansion === 'alpine' ? 'Alpine Expansion' : 'Woodland Edge'}
              </span>
              {target.def.kind === 'tree' || target.def.kind === 'shrub' ? (
                <div className="fs-half-box">
                  <div className="fs-half-head">
                    <strong>{target.def.name}</strong>
                    {target.def.symbol && (
                      <span className="fs-sym-pill" style={{ background: TREE_SYMBOL_COLOR[target.def.symbol] }}>
                        {target.def.symbol}
                      </span>
                    )}
                  </div>
                  <p><strong>Cost:</strong> {target.def.cost ?? 0} card{(target.def.cost ?? 0) === 1 ? '' : 's'}</p>
                  {target.def.effect && <p><strong>Effect:</strong> {target.def.effect}</p>}
                  {target.def.bonus && <p className="fs-bonus-line"><strong>Color Bonus:</strong> {target.def.bonus}</p>}
                  <p><strong>Scoring:</strong> {target.def.scoreText}</p>
                </div>
              ) : (
                <>
                  {target.def.top && renderHalf('Top', target.def.top)}
                  {target.def.bottom && renderHalf('Bottom', target.def.bottom)}
                  {target.def.left && renderHalf('Left', target.def.left)}
                  {target.def.right && renderHalf('Right', target.def.right)}
                </>
              )}
            </div>
          </div>
        )}

        {target.kind === 'guide' && (
          <div className="fs-rules-body">
            <div className="fs-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'rules'}
                className={`fs-tab ${tab === 'rules' ? 'is-active' : ''}`}
                onClick={() => setTab('rules')}
              >
                Turn Structure &amp; End
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'bonuses'}
                className={`fs-tab ${tab === 'bonuses' ? 'is-active' : ''}`}
                onClick={() => setTab('bonuses')}
              >
                Color Bonuses &amp; Expansions
              </button>
            </div>
            {tab === 'rules' ? (
              <ul>
                <li><strong>On your turn, do ONE:</strong> (a) <strong>Draw up to 2 cards</strong> from the deck or face-up Clearing (max hand size <strong>10</strong>), OR (b) <strong>Play 1 card</strong> into your forest.</li>
                <li><strong>Paying with cards:</strong> To play a card with cost <em>N</em>, discard <em>N</em> other cards from your hand face-up into the Clearing.</li>
                <li><strong>Saplings:</strong> Any card in hand can be planted face-down as a free <strong>Sapling</strong> (hosts 1 top, 1 bottom, 1 left, 1 right dweller).</li>
                <li><strong>Clearing Overflow:</strong> If the Clearing ends a turn with <strong>10 or more cards</strong>, every card in the Clearing is permanently removed from the game.</li>
                <li><strong>Winter Ending:</strong> 3 Winter cards sit in the bottom third of the deck. The moment the <strong>3rd Winter card</strong> is revealed, the game ends immediately and points are tallied.</li>
              </ul>
            ) : (
              <ul>
                <li><strong>Color Bonus:</strong> If every card you paid matches the played card&apos;s tree symbol, you trigger its golden Color Bonus!</li>
                <li><strong>Alpine ({state.expansions.alpine ? 'ON' : 'OFF'}):</strong> Adds 36 mountain cards including European Larch, Stone Pine, Golden Eagle, Steinbock &amp; Marmot.</li>
                <li><strong>Woodland Edge ({state.expansions.woodland ? 'ON' : 'OFF'}):</strong> Adds 36 woodland cards including 12 Shrubs (Elderberry, Common Hazel, Blackthorn), Bison &amp; Nightingale.</li>
                <li><strong>Collector&apos;s Caves ({state.expansions.collectorsCaves ? 'ON' : 'OFF'}):</strong> Asymmetric caves awarding extra VP for cave cards, bats, empty caves, or draw triggers.</li>
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
