import React, { useState } from 'react';
import { X } from 'lucide-react';
import { CATEGORY_COLOR, EV_ASSETS, RESOURCE_LABEL, RESOURCE_LIST } from './assets';
import { EVERDELL_CARD_MAP } from './data';
import type { EverdellCardDef, ForestLocationDef, SpecialEventDef } from './types';

export type EverdellInspectTarget =
  | { kind: 'card'; def: EverdellCardDef }
  | { kind: 'forest'; def: ForestLocationDef }
  | { kind: 'event'; def: SpecialEventDef }
  | { kind: 'guide'; tab?: 'rules' | 'pairs' };

interface EverdellHelpCardProps {
  target: EverdellInspectTarget | null;
  onClose: () => void;
}

export const EverdellHelpCard: React.FC<EverdellHelpCardProps> = ({ target, onClose }) => {
  const [tab, setTab] = useState<'rules' | 'pairs'>(
    target?.kind === 'guide' ? (target.tab ?? 'rules') : 'rules'
  );
  if (!target) return null;

  return (
    <div
      className="ev-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Everdell Inspector & Rules"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="ev-modal-card">
        <div className="ev-modal-head">
          <h2>
            {target.kind === 'card' && target.def.name}
            {target.kind === 'forest' && `Forest: ${target.def.name}`}
            {target.kind === 'event' && target.def.name}
            {target.kind === 'guide' && 'Everdell Guide & Pairings'}
          </h2>
          <button type="button" className="ev-icon-btn" onClick={onClose} aria-label="Close Everdell inspector">
            <X size={18} />
          </button>
        </div>

        {target.kind === 'card' && (
          <div className="ev-inspect-body">
            <img className="ev-inspect-img" src={target.def.image} alt={target.def.name} />
            <div className="ev-inspect-meta">
              <div className="ev-pill-row">
                <span className="ev-pill" style={{ background: CATEGORY_COLOR[target.def.category] }}>
                  {target.def.category.toUpperCase()}
                </span>
                <span className="ev-pill">{target.def.unique ? 'Unique' : 'Common'} {target.def.kind}</span>
                <span className="ev-pill is-gold">{target.def.baseVp} VP</span>
              </div>
              <div className="ev-cost-row">
                <strong>Cost:</strong>{' '}
                {RESOURCE_LIST.filter((k) => target.def.cost[k] > 0).length === 0 ? (
                  <span>Free</span>
                ) : (
                  RESOURCE_LIST.filter((k) => target.def.cost[k] > 0).map((k) => (
                    <span key={k} className="ev-res-chip">
                      <img src={EV_ASSETS.tokens[k]} alt={k} /> {target.def.cost[k]} {RESOURCE_LABEL[k]}
                    </span>
                  ))
                )}
              </div>
              {target.def.pairedWith && target.def.pairedWith.length > 0 && (
                <p>
                  <strong>Paired With (FREE play):</strong>{' '}
                  {target.def.pairedWith[0] === '*'
                    ? 'Any 1 Critter (via Ever Tree)'
                    : target.def.pairedWith.map((id) => EVERDELL_CARD_MAP[id]?.name ?? id).join(' / ')}
                </p>
              )}
              <p className="ev-rule-p">{target.def.text}</p>
            </div>
          </div>
        )}

        {target.kind === 'forest' && (
          <div className="ev-inspect-body">
            <img className="ev-inspect-img" src={target.def.image} alt={target.def.name} />
            <div>
              <p>{target.def.text}</p>
              <p className="ev-sub-note">In 2–3P games holds 1 worker; in 4P holds 2 workers from different players.</p>
            </div>
          </div>
        )}

        {target.kind === 'event' && (
          <div className="ev-inspect-body">
            <img className="ev-inspect-img" src={target.def.image} alt={target.def.name} />
            <div>
              <p><strong>Requires:</strong> {target.def.requires}</p>
              <p><strong>Reward:</strong> {target.def.text}</p>
            </div>
          </div>
        )}

        {target.kind === 'guide' && (
          <div>
            <div className="ev-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={tab === 'rules'} className={`ev-tab ${tab === 'rules' ? 'is-active' : ''}`} onClick={() => setTab('rules')}>
                Rules
              </button>
              <button type="button" role="tab" aria-selected={tab === 'pairs'} className={`ev-tab ${tab === 'pairs' ? 'is-active' : ''}`} onClick={() => setTab('pairs')}>
                Key Pairings
              </button>
            </div>
            {tab === 'rules' ? (
              <ul className="ev-rules-list">
                <li><strong>3 Actions:</strong> (1) Place a Worker on a Basic/Forest Location, Event, Red Destination, or Autumn Journey; (2) Play a Card from Hand or Meadow; (3) Prepare for Season (recall workers &amp; gain Spring/Summer/Autumn bonus).</li>
                <li><strong>Occupied Tokens:</strong> Building a Construction lets you later play its paired Critter <strong>FREE</strong> (marked <code>FREE</code>!).</li>
                <li><strong>15-Space City:</strong> Wanderer takes 0 spaces. Harvester &amp; Gatherer may share 1 space!</li>
                <li><strong>Seasons Are Independent:</strong> Spring (+1 worker, Green Production), Summer (+1 worker, pick 2 Meadow cards), Autumn (+2 workers, Green Production &amp; Journey opens).</li>
              </ul>
            ) : (
              <ul className="ev-rules-list">
                <li>Farm → Harvester / Gatherer · Storehouse → Woodcarver · Twig Barge → Barge Toad</li>
                <li>Resin Refinery → Chip Sweep · Mine → Miner Mole · General Store → Shopkeeper</li>
                <li>Inn → Innkeeper · Post Office → Postal Pigeon · Crane → Architect</li>
                <li>Courthouse → Judge · Clock Tower → Historian · Chapel → Shepherd</li>
                <li>Castle → King · Palace → Queen · Theater → Bard · School → Teacher</li>
                <li>University → Doctor · Dungeon → Ranger · Cemetery → Undertaker · Monastery → Monk</li>
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
