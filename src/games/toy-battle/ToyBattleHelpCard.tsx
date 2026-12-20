import React, { useState } from 'react';
import { BookOpen, Layers, Map as MapIcon, Shield, Sparkles, Swords, X } from 'lucide-react';
import {
  getTroopImageUrl,
  MEDAL_IMAGE_URL,
  TERRAIN_BOARD_URLS,
} from './assets';
import { TERRAIN_LIST, TERRAINS, TROOP_DEFS, TROOP_LIST } from './data';
import { BaseNodeDef, TerrainId, TroopKind, TroopTile } from './types';

export const TERRAIN_SHORT_TAGS: Record<TerrainId, string> = {
  castle: 'Watchtower Retreat',
  clouds: 'Rainbow +1 Draw',
  volcano: 'Lava Crater Push',
  cemetery: 'Pumpkin Revive',
  caribbean: '2 Blue vs 1 Red HQ',
  battlefield: 'Tank Sniper Pin',
  pool: 'Buoy Strength Limits',
  metalx: 'Shield Nullifies Powers',
  croisette: '4 Special Base Kinds',
};

export type ToyHelpContext =
  | { mode: 'troop'; kind: TroopKind; ownerIndex: 0 | 1 }
  | {
      mode: 'stack';
      base: BaseNodeDef;
      stack: TroopTile[];
      terrainId: TerrainId;
      specialBasesEnabled: boolean;
    }
  | { mode: 'guide'; tab: 'troops' | 'terrains' | 'rules'; terrainId?: TerrainId };

interface ToyBattleHelpCardProps {
  context: ToyHelpContext | null;
  onChangeContext: (next: ToyHelpContext | null) => void;
}

function getTroopMatchupSummary(kind: TroopKind): { beats: string; losesTo: string } {
  if (kind === 'kwak') {
    return {
      beats: 'Covers ANY enemy Troop (1–7), even Roxy!',
      losesTo: 'Covered by ANY enemy Troop (1–7), even Skully!',
    };
  }
  const str = TROOP_DEFS[kind].strength ?? 0;
  const beats =
    str <= 1
      ? 'Kwak (★) only'
      : str === 2
      ? 'Skully (1) & Kwak (★)'
      : `Enemy 1–${str - 1} & Kwak (★)`;
  const losesTo =
    str >= 7
      ? 'Kwak (★) only'
      : str === 6
      ? 'Roxy (7) & Kwak (★)'
      : `Enemy ${str + 1}–7 & Kwak (★)`;
  return { beats, losesTo };
}

export const ToyBattleHelpCard: React.FC<ToyBattleHelpCardProps> = ({
  context,
  onChangeContext,
}) => {
  const [previewFaction, setPreviewFaction] = useState<0 | 1 | null>(null);

  if (!context) return null;

  const close = () => {
    setPreviewFaction(null);
    onChangeContext(null);
  };

  if (context.mode === 'troop') {
    const def = TROOP_DEFS[context.kind];
    const displayOwner: 0 | 1 = previewFaction ?? context.ownerIndex;
    const isBlue = displayOwner === 0;
    const matchup = getTroopMatchupSummary(context.kind);

    return (
      <div className="tb-modal-backdrop" onClick={close} role="dialog" aria-modal="true" aria-label={`${def.name} Troop Card`}>
        <div className="tb-help-card tb-help-troop" onClick={(e) => e.stopPropagation()}>
          <div className="tb-help-header">
            <div className="tb-help-title-row">
              <span className={`tb-faction-chip ${isBlue ? 'is-blue' : 'is-red'}`}>
                {isBlue ? 'BLUE OCTOPUS' : 'RED CACTUS'}
              </span>
              <span className="tb-strength-pill" style={{ borderColor: def.color, color: def.color }}>
                STRENGTH {def.badge}
              </span>
              <span className="tb-count-chip">×{def.countInArmy} per Army</span>
            </div>
            <button type="button" className="tb-icon-close" onClick={close} aria-label="Close troop card">
              <X size={16} />
            </button>
          </div>

          <div className="tb-troop-hero">
            <div className="tb-troop-art-stage">
              <img
                src={getTroopImageUrl(displayOwner, context.kind)}
                alt={def.name}
                className="tb-troop-art-lg"
              />
              <div className="tb-faction-switch">
                <button
                  type="button"
                  className={`tb-mini-seg ${displayOwner === 0 ? 'is-active is-blue' : ''}`}
                  onClick={() => setPreviewFaction(0)}
                >
                  Blue
                </button>
                <button
                  type="button"
                  className={`tb-mini-seg ${displayOwner === 1 ? 'is-active is-red' : ''}`}
                  onClick={() => setPreviewFaction(1)}
                >
                  Red
                </button>
              </div>
            </div>

            <div className="tb-troop-details">
              <h3 className="font-display tb-help-h3">
                {def.name} <span className="tb-badge-inline">({def.badge})</span>
              </h3>
              <p className="tb-troop-quote">{def.quote}</p>

              <div className="tb-ability-box">
                <div className="tb-ability-label">
                  <Sparkles size={13} /> {def.shortEffect}
                </div>
                <p className="tb-ability-text">{def.fullEffect}</p>
              </div>

              <div className="tb-matchup-grid">
                <div className="tb-matchup-item is-beats">
                  <span className="tb-matchup-k">COVERS</span>
                  <span className="tb-matchup-v">{matchup.beats}</span>
                </div>
                <div className="tb-matchup-item is-loses">
                  <span className="tb-matchup-k">VULNERABLE TO</span>
                  <span className="tb-matchup-v">{matchup.losesTo}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Quick 8-Troop Flip Strip */}
          <div className="tb-troop-strip" aria-label="Inspect another troop">
            {TROOP_LIST.map((tr) => {
              const active = tr.kind === context.kind;
              return (
                <button
                  key={tr.kind}
                  type="button"
                  className={`tb-strip-btn${active ? ' is-active' : ''}`}
                  onClick={() =>
                    onChangeContext({
                      mode: 'troop',
                      kind: tr.kind,
                      ownerIndex: displayOwner,
                    })
                  }
                  title={`${tr.name} (${tr.badge})`}
                >
                  <img
                    src={getTroopImageUrl(displayOwner, tr.kind)}
                    alt={tr.name}
                    className="tb-strip-thumb"
                  />
                  <span>{tr.badge}</span>
                </button>
              );
            })}
          </div>

          <div className="tb-help-footer">
            <button
              type="button"
              className="tb-btn-ghost"
              onClick={() =>
                onChangeContext({ mode: 'guide', tab: 'troops' })
              }
            >
              <BookOpen size={14} /> Open Full Player Aid
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (context.mode === 'stack') {
    const terrain = TERRAINS[context.terrainId];
    const { base, stack, specialBasesEnabled } = context;

    return (
      <div className="tb-modal-backdrop" onClick={close} role="dialog" aria-modal="true" aria-label={`${base.label} Base Stack`}>
        <div className="tb-help-card tb-help-stack" onClick={(e) => e.stopPropagation()}>
          <div className="tb-help-header">
            <div className="tb-help-title-row">
              <Layers size={16} color="#fde047" />
              <h3 className="font-display tb-help-h3-sm">{base.label}</h3>
              {base.hqOwner !== undefined && (
                <span className={`tb-faction-chip ${base.hqOwner === 0 ? 'is-blue' : 'is-red'}`}>
                  {base.hqOwner === 0 ? 'BLUE HQ' : 'RED HQ'}
                </span>
              )}
              <span className="tb-count-chip">
                {stack.length} Troop{stack.length === 1 ? '' : 's'}
              </span>
            </div>
            <button type="button" className="tb-icon-close" onClick={close} aria-label="Close base inspector">
              <X size={16} />
            </button>
          </div>

          {base.special && (
            <div className={`tb-special-callout${specialBasesEnabled ? '' : ' is-muted'}`}>
              <Shield size={15} />
              <div>
                <strong>
                  {specialBasesEnabled
                    ? (base.specialTitle ?? terrain.specialTitle)
                    : `${base.specialTitle ?? terrain.specialTitle} (Disabled in Beginner Mode)`}
                </strong>
                <p>
                  {base.specialRule
                    ? base.specialRule
                    : base.allowedStrengths
                    ? `Only Troops with strength ${base.allowedStrengths.join(' / ')} may be placed on this base.`
                    : terrain.specialRule}
                </p>
              </div>
            </div>
          )}

          {stack.length === 0 ? (
            <div className="tb-empty-stack">
              Empty base — connect a continuous supply line from your H.Q. (or drop Hook 4) to claim it!
            </div>
          ) : (
            <div className="tb-stack-section">
              <div className="tb-stack-caption">
                Top visible Troop controls this base (click any tile for full ability card):
              </div>
              <div className="tb-stack-row">
                {[...stack].reverse().map((tile, idx) => {
                  const def = TROOP_DEFS[tile.kind];
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      className={`tb-stack-card${idx === 0 ? ' is-top' : ''}`}
                      onClick={() =>
                        onChangeContext({
                          mode: 'troop',
                          kind: tile.kind,
                          ownerIndex: tile.ownerIndex,
                        })
                      }
                    >
                      <span className="tb-stack-rank">
                        {idx === 0 ? 'TOP · CONTROLS BASE' : `UNDER #${idx + 1}`}
                      </span>
                      <img
                        src={getTroopImageUrl(tile.ownerIndex, tile.kind)}
                        alt={def.name}
                        className="tb-stack-art"
                      />
                      <strong>
                        {def.name} ({def.badge})
                      </strong>
                      <span className="tb-stack-short">{def.shortEffect}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // mode === 'guide'
  const activeTab = context.tab;
  const activeTerrainId = context.terrainId;

  return (
    <div className="tb-modal-backdrop" onClick={close} role="dialog" aria-modal="true" aria-label="Toy Battle Reference Guide">
      <div className="tb-help-card tb-help-guide" onClick={(e) => e.stopPropagation()}>
        <div className="tb-help-header">
          <div className="tb-help-title-row">
            <img src={MEDAL_IMAGE_URL} alt="Medal" className="tb-header-medal" />
            <h2 className="font-display tb-help-h2">Toy Battle Field Guide</h2>
          </div>
          <button type="button" className="tb-icon-close" onClick={close} aria-label="Close guide">
            <X size={16} />
          </button>
        </div>

        <div className="tb-guide-tabs">
          <button
            type="button"
            className={`tb-guide-tab${activeTab === 'troops' ? ' is-active' : ''}`}
            onClick={() => onChangeContext({ ...context, tab: 'troops' })}
          >
            <Swords size={14} /> All 8 Troops
          </button>
          <button
            type="button"
            className={`tb-guide-tab${activeTab === 'terrains' ? ' is-active' : ''}`}
            onClick={() => onChangeContext({ ...context, tab: 'terrains' })}
          >
            <MapIcon size={14} /> 9 Terrains &amp; Special Bases
          </button>
          <button
            type="button"
            className={`tb-guide-tab${activeTab === 'rules' ? ' is-active' : ''}`}
            onClick={() => onChangeContext({ ...context, tab: 'rules' })}
          >
            <BookOpen size={14} /> Quick Rules
          </button>
        </div>

        <div className="tb-guide-body">
          {activeTab === 'troops' && (
            <div className="tb-guide-grid">
              {TROOP_LIST.map((tr) => (
                <button
                  key={tr.kind}
                  type="button"
                  className="tb-guide-troop-item"
                  onClick={() =>
                    onChangeContext({ mode: 'troop', kind: tr.kind, ownerIndex: 0 })
                  }
                >
                  <img
                    src={getTroopImageUrl(0, tr.kind)}
                    alt={tr.name}
                    className="tb-guide-troop-img"
                  />
                  <div className="tb-guide-troop-meta">
                    <div className="tb-guide-troop-name">
                      <strong>{tr.name}</strong>
                      <span className="tb-strength-mini" style={{ borderColor: tr.color, color: tr.color }}>
                        {tr.badge}
                      </span>
                      <span className="tb-x3">×3</span>
                    </div>
                    <div className="tb-guide-troop-short">{tr.shortEffect}</div>
                    <p className="tb-guide-troop-desc">{tr.fullEffect}</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {activeTab === 'terrains' && (
            <div className="tb-guide-grid">
              {TERRAIN_LIST.map((t) => {
                const isCurrent = activeTerrainId === t.id;
                return (
                  <div
                    key={t.id}
                    className={`tb-guide-terrain-item${isCurrent ? ' is-current' : ''}`}
                  >
                    <img
                      src={TERRAIN_BOARD_URLS[t.id]}
                      alt={t.name}
                      className="tb-guide-terrain-img"
                    />
                    <div className="tb-guide-terrain-meta">
                      <div className="tb-guide-terrain-head">
                        <strong>{t.name}</strong>
                        {isCurrent && <span className="tb-active-chip">CURRENT</span>}
                      </div>
                      <div className="tb-guide-terrain-badges">
                        <span className="tb-medal-chip">
                          <img src={MEDAL_IMAGE_URL} alt="" /> {t.medalGoal} Medals
                        </span>
                        <span className="tb-tag-chip">{TERRAIN_SHORT_TAGS[t.id]}</span>
                      </div>
                      <div className="tb-guide-terrain-special">{t.specialTitle}</div>
                      <p className="tb-guide-terrain-desc">{t.specialRule}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'rules' && (
            <div className="tb-rules-cards">
              <div className="tb-rule-card">
                <h4>1. Army Setup</h4>
                <p>
                  Each player has <strong>24 Troops</strong> (3 of each). At match start,{' '}
                  <strong>4 random Troops are removed face-down</strong>. The random starter draws{' '}
                  <strong>3</strong>; the second player draws <strong>4</strong>.
                </p>
              </div>
              <div className="tb-rule-card">
                <h4>2. Your Turn (Pick One)</h4>
                <p>
                  <strong>Draw 2 Troops</strong> from Reserve onto your Rack (max 8; hotkey <code>D</code>){' '}
                  <strong>OR</strong> <strong>Deploy 1 Troop</strong> onto a glowing legal base and trigger its effect.
                </p>
              </div>
              <div className="tb-rule-card">
                <h4>3. Supply Lines &amp; Stacking</h4>
                <p>
                  Deploy onto any base linked by a continuous chain of your controlled bases from your H.Q.
                  To cover an enemy Troop, play a <strong>strictly higher Strength</strong> (or <strong>Kwak ★</strong>, who beats all and loses to all).
                </p>
              </div>
              <div className="tb-rule-card">
                <h4>4. Winning the Battle</h4>
                <p>
                  Win instantly by <strong>capturing any Enemy H.Q.</strong> along a connected supply line, OR by surrounding Medal Regions to reach the Terrain&apos;s <strong>Medal Goal</strong>!
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
