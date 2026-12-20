import React, { useState } from 'react';
import { X } from 'lucide-react';
import { ALL_ANIMALS, ALL_HABITATS, ANIMAL_META, CASCADIA_ASSETS, HABITAT_META } from './assets';
import { getScoringCard } from './data';
import { largestHabitatCorridor, scoreAnimal } from './engine';
import type { Animal, CascadiaPlayer, CascadiaState, PlacedTile } from './types';

export type CascadiaInspectTarget =
  | { kind: 'scoring-card'; animal: Animal }
  | { kind: 'tile'; tile: PlacedTile }
  | { kind: 'guide'; tab?: 'rules' | 'scoring' | 'scorepad' };

interface CascadiaHelpCardProps {
  target: CascadiaInspectTarget | null;
  state: CascadiaState;
  activePlayer: CascadiaPlayer;
  onClose: () => void;
}

export const CascadiaHelpCard: React.FC<CascadiaHelpCardProps> = ({
  target,
  state,
  activePlayer,
  onClose,
}) => {
  const [tab, setTab] = useState<'rules' | 'scoring' | 'scorepad'>(
    target?.kind === 'guide' ? (target.tab ?? 'rules') : 'rules'
  );

  if (!target) return null;

  return (
    <div
      className="cas-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Cascadia Inspector & Rules"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cas-modal-card">
        <div className="cas-modal-head">
          <h2>
            {target.kind === 'scoring-card' &&
              `${ANIMAL_META[target.animal].label} — ${getScoringCard(target.animal, state.scoringConfig.cards[target.animal]).title}`}
            {target.kind === 'tile' &&
              (target.tile.isStarter ? 'Starter Habitat Hex' : `Habitat Tile #${target.tile.tileDefId}`)}
            {target.kind === 'guide' && 'Cascadia Guide & Reference'}
          </h2>
          <button
            type="button"
            className="cas-icon-btn"
            onClick={onClose}
            aria-label="Close Cascadia inspector"
          >
            <X size={18} />
          </button>
        </div>

        {target.kind === 'scoring-card' && (() => {
          const variant = state.scoringConfig.cards[target.animal];
          const card = getScoringCard(target.animal, variant);
          const myPts = scoreAnimal(activePlayer.board, target.animal, variant);
          return (
            <div className="cas-inspect-body">
              <div className="cas-inspect-card-art">
                <img src={card.image} alt={`${card.title} scoring card`} />
              </div>
              <div className="cas-inspect-info">
                <div className="cas-pill-row">
                  <span className="cas-pill" style={{ background: ANIMAL_META[target.animal].bg }}>
                    {ANIMAL_META[target.animal].label}
                  </span>
                  <span className="cas-pill">
                    {variant === 'family' ? 'Family' : variant === 'intermediate' ? 'Intermediate ★' : `Card ${variant}`}
                  </span>
                  <span className="cas-pill is-gold">Your score: {myPts} pts</span>
                </div>
                <p>{card.shortRule}</p>
                <div className="cas-live-compare">
                  <h4>Current Scores for {ANIMAL_META[target.animal].label}</h4>
                  {state.players.map((p) => (
                    <div key={p.id} className="cas-compare-row">
                      <span>
                        <i className="cas-swatch" style={{ background: p.color }} />
                        {p.name}
                      </span>
                      <strong>{scoreAnimal(p.board, target.animal, variant)} pts</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

        {target.kind === 'tile' && (
          <div className="cas-inspect-body">
            <div className="cas-inspect-tile-art">
              {target.tile.isStarter ? (
                <img src={target.tile.image} alt="Starter habitat tile" />
              ) : (
                <img
                  src={target.tile.image}
                  alt={`Tile #${target.tile.tileDefId}`}
                  style={{ transform: `rotate(${target.tile.rotation * 60}deg)` }}
                />
              )}
            </div>
            <div className="cas-inspect-info">
              <div className="cas-pill-row">
                {target.tile.keystone && <span className="cas-pill is-gold">Keystone (+1 Nature Token)</span>}
                <span className="cas-pill">
                  Coords ({target.tile.q}, {target.tile.r})
                </span>
              </div>
              <p>
                <strong>Allowed Wildlife:</strong>{' '}
                {target.tile.animals.map((a) => ANIMAL_META[a].label).join(', ')}
              </p>
              <p>
                <strong>Current Token:</strong>{' '}
                {target.tile.token ? ANIMAL_META[target.tile.token].label : 'Empty'}
              </p>
              <p>
                <strong>Edges (NE → NW):</strong>
              </p>
              <div className="cas-edge-chips">
                {['NE', 'E', 'SE', 'SW', 'W', 'NW'].map((dir, i) => {
                  const h = target.tile.edges[i];
                  return (
                    <span key={dir} className="cas-pill" style={{ background: HABITAT_META[h].bg }}>
                      {dir}: {HABITAT_META[h].short}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {target.kind === 'guide' && (
          <div className="cas-guide-wrap">
            <div className="cas-tabs" role="tablist">
              {(['rules', 'scoring', 'scorepad'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  className={`cas-tab ${tab === t ? 'is-active' : ''}`}
                  onClick={() => setTab(t)}
                >
                  {t === 'rules' ? 'How to Play' : t === 'scoring' ? 'Active Cards & Corridors' : 'Official Scorepad'}
                </button>
              ))}
            </div>

            {tab === 'rules' && (
              <div className="cas-rules-text">
                <p>
                  <strong>Goal:</strong> Over <strong>20 turns</strong>, draft habitat tiles and wildlife tokens to build the most harmonious Pacific Northwest ecosystem.
                </p>
                <ul>
                  <li><strong>1. Overpopulation:</strong> If all 4 market tokens match, they are replaced automatically. If 3 match, you may clear those 3 once per turn before drafting.</li>
                  <li><strong>2. Nature Tokens (Pinecones):</strong> Placing a matching wildlife token on a single-habitat <strong>Keystone</strong> tile immediately awards 1 Nature Token. Before drafting, spend 1 Nature Token to either <em>take any tile + any token</em> from different columns, OR <em>replace any number of market wildlife tokens</em>.</li>
                  <li><strong>3. Place Tile &amp; Token:</strong> Place the tile adjacent to an existing tile (rotate freely — matching edges grows your Habitat Corridors!). Then place the token on any empty matching tile (or return it to the bag).</li>
                  <li><strong>4. Final Scoring:</strong> Sum all 5 Wildlife Scoring Cards + your largest contiguous corridor for each of the 5 habitats + Corridor Majority bonuses (2P: +2, tie +1/+1; 3–4P: +3 / +1, tie +2 each; Solo: +2 per corridor of 7+) + 1 pt per leftover Nature Token.</li>
                </ul>
              </div>
            )}

            {tab === 'scoring' && (
              <div className="cas-rules-text">
                <div className="cas-guide-cards">
                  {ALL_ANIMALS.map((a) => {
                    const card = getScoringCard(a, state.scoringConfig.cards[a]);
                    return (
                      <div key={a} className="cas-guide-card-row">
                        <img src={card.image} alt={card.title} />
                        <div>
                          <strong>
                            {ANIMAL_META[a].label}: {card.title}
                          </strong>
                          <p>{card.shortRule}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <h4>Your Current Largest Corridors</h4>
                <div className="cas-edge-chips">
                  {ALL_HABITATS.map((h) => (
                    <span key={h} className="cas-pill" style={{ background: HABITAT_META[h].bg }}>
                      {HABITAT_META[h].label}: {largestHabitatCorridor(activePlayer.board, h)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {tab === 'scorepad' && (
              <div className="cas-scorepad-wrap">
                <img src={CASCADIA_ASSETS.scorepad} alt="Official Cascadia Scorepad" />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
