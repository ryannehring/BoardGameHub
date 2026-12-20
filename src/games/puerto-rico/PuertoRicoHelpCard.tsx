import React, { useEffect, useState } from 'react';
import {
  Anchor,
  BookOpen,
  Building2,
  Coins,
  Compass,
  Crown,
  Package,
  Ship,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  BUILDING_COLUMNS,
  BUILDINGS,
  GOOD_INFO,
  GOODS_ORDER,
  PR_ASSETS,
  ROLES,
} from './data';
import { getBuildingCost } from './puertoRicoEngine';
import { PR_CUTOUT_ASSETS } from './prCutoutAssets';
import type { BuildingDef, GoodType, PuertoRicoState, RoleDef, RoleId } from './types';

/** Tactile wooden/brass Caribbean trade-good barrel cutout sprite (128x128 WebP) */
export const GoodBarrelIcon: React.FC<{ good: GoodType; size?: number }> = ({
  good,
  size = 16,
}) => {
  const info = GOOD_INFO[good];
  const dim = Math.max(14, size + 3);
  return (
    <img
      src={PR_CUTOUT_ASSETS.barrels[good]}
      alt={info.name}
      aria-hidden="true"
      draggable={false}
      style={{
        width: dim,
        height: dim,
        objectFit: 'contain',
        display: 'inline-block',
        verticalAlign: 'middle',
        flexShrink: 0,
        filter: 'drop-shadow(0 1px 2px rgba(0, 0, 0, 0.55))',
      }}
    />
  );
};

export type PRGuideTab = 'rules' | 'roles' | 'buildings' | 'goods';

export type PRHelpTarget =
  | { kind: 'building'; def: BuildingDef }
  | { kind: 'role'; def: RoleDef }
  | { kind: 'good'; good: GoodType }
  | { kind: 'quarry' }
  | { kind: 'guide'; initialTab?: PRGuideTab };

/** Phone-only footer: a confirm button for the enlarged card, or why it cannot be taken now. */
export type PRCardAction = { label: string; onConfirm: () => void } | { reason: string };

export interface PuertoRicoHelpCardProps {
  target: PRHelpTarget | null;
  state?: PuertoRicoState | null;
  playerIndex?: number;
  action?: PRCardAction | null;
  onSelectTarget: (next: PRHelpTarget | null) => void;
  onClose: () => void;
}

const GOOD_PRODUCTION_NOTES: Record<GoodType, { plant: string; tip: string }> = {
  corn: {
    plant: 'No factory required — a staffed Corn Plantation produces directly!',
    tip: 'Sells for 0 Doubloons (unless boosted by Trader privilege or Markets), making Corn the premier cargo for early Captain VP shipping.',
  },
  indigo: {
    plant: 'Requires a staffed Indigo Plantation + a staffed Small Indigo Plant (1) or Indigo Plant (3).',
    tip: 'Reliable early-game cash & shipping engine with affordable Column 1–2 refineries.',
  },
  sugar: {
    plant: 'Requires a staffed Sugar Plantation + a staffed Small Sugar Mill (1) or Sugar Mill (3).',
    tip: 'Balanced mid-game good: 2 Doubloons at the Trading House and steady cargo volume.',
  },
  tobacco: {
    plant: 'Requires a staffed Tobacco Plantation + a staffed Tobacco Storage (up to 3 slots).',
    tip: 'High 3-Doubloon market price pairs strongly with Small/Large Market and Factory combos.',
  },
  coffee: {
    plant: 'Requires a staffed Coffee Plantation + a staffed Coffee Roaster (up to 2 slots).',
    tip: 'Top 4-Doubloon market value! Selling Coffee early funds expensive Column 3–4 buildings.',
  },
};

const BUILDING_CATEGORY_LABEL: Record<BuildingDef['category'], string> = {
  production_small: 'Small Production Refinery',
  production_large: 'Large Production Refinery',
  violet_small: 'Violet Civic Building',
  violet_large: 'Large Endgame Monument (2 Spaces)',
};

const CORE_ROLE_IDS: RoleId[] = [
  'settler',
  'mayor',
  'builder',
  'craftsman',
  'trader',
  'captain',
  'prospector_1',
];

export const PuertoRicoHelpCard: React.FC<PuertoRicoHelpCardProps> = ({
  target,
  state,
  playerIndex = 0,
  action,
  onSelectTarget,
  onClose,
}) => {
  const [guideTab, setGuideTab] = useState<PRGuideTab>('rules');

  useEffect(() => {
    if (target?.kind === 'guide' && target.initialTab) {
      setGuideTab(target.initialTab);
    }
  }, [target]);

  if (!target) return null;

  const isGuide = target.kind === 'guide';

  return (
    <div
      className="pr-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Puerto Rico Maritime Reference"
      onClick={onClose}
    >
      <div
        className={`pr-help-card${isGuide ? ' is-wide' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* === HEADER === */}
        <div className="pr-help-header">
          <div className="pr-help-header-title">
            <Compass size={17} className="pr-help-compass" />
            <div>
              <div className="pr-help-kicker">
                {target.kind === 'building'
                  ? BUILDING_CATEGORY_LABEL[target.def.category]
                  : target.kind === 'role'
                  ? 'SAN JUAN ROLE CARD'
                  : target.kind === 'good'
                  ? 'CARIBBEAN TRADE GOOD'
                  : target.kind === 'quarry'
                  ? 'ISLAND QUARRY TILE'
                  : 'SPECIAL EDITION 1897 • GOVERNOR’S GUIDE'}
              </div>
              <h3 className="pr-help-title font-display">
                {target.kind === 'building'
                  ? target.def.name
                  : target.kind === 'role'
                  ? target.def.name
                  : target.kind === 'good'
                  ? GOOD_INFO[target.good].name
                  : target.kind === 'quarry'
                  ? 'Stone Quarry'
                  : 'Puerto Rico — Maritime Reference'}
              </h3>
            </div>
          </div>

          <div className="pr-help-header-actions">
            {!isGuide && (
              <button
                type="button"
                className="pr-help-nav-btn"
                onClick={() =>
                  onSelectTarget({
                    kind: 'guide',
                    initialTab:
                      target.kind === 'building'
                        ? 'buildings'
                        : target.kind === 'role'
                        ? 'roles'
                        : 'goods',
                  })
                }
              >
                <BookOpen size={13} /> Full Guide
              </button>
            )}
            <button
              type="button"
              className="pr-help-close"
              onClick={onClose}
              aria-label="Close reference card"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* === BODY: BUILDING INSPECTOR === */}
        {target.kind === 'building' && (() => {
          const def = target.def;
          const stock = state ? state.buildingSupply[def.id] ?? 0 : null;
          const liveCost =
            state && state.players[playerIndex]
              ? getBuildingCost(state, playerIndex, def.id)
              : def.cost;
          const discount = def.cost - liveCost;

          return (
            <div className="pr-help-body">
              <div className="pr-help-art-frame">
                <img src={def.imageUrl} alt={def.name} className="pr-help-art-img" />
                <span className="pr-help-phase-pill">{def.phaseTag}</span>
              </div>

              <div className="pr-help-stat-grid">
                <div className="pr-help-stat">
                  <span className="pr-help-stat-label">Cost</span>
                  <strong className="pr-help-stat-val">
                    <img src={PR_ASSETS.coin1} alt="" className="pr-mini-token" />
                    {discount > 0 ? (
                      <>
                        <s className="pr-strike">{def.cost}</s> {liveCost}
                      </>
                    ) : (
                      def.cost
                    )}
                  </strong>
                </div>
                <div className="pr-help-stat">
                  <span className="pr-help-stat-label">Victory Points</span>
                  <strong className="pr-help-stat-val">
                    <img src={PR_ASSETS.vp1} alt="" className="pr-mini-token" />
                    {def.vp} VP
                  </strong>
                </div>
                <div className="pr-help-stat">
                  <span className="pr-help-stat-label">Colonist Slots</span>
                  <strong className="pr-help-stat-val">
                    <Users size={13} /> {def.maxColonists}
                  </strong>
                </div>
                <div className="pr-help-stat">
                  <span className="pr-help-stat-label">Quarry Discount</span>
                  <strong className="pr-help-stat-val">
                    Col {def.column} (Max -{def.column})
                  </strong>
                </div>
              </div>

              <div className="pr-help-rule-box">
                <div className="pr-help-rule-heading">Building Ability</div>
                <p className="pr-help-rule-text">{def.effect}</p>
              </div>

              <div className="pr-help-footnote">
                <span>
                  Occupies <strong>{def.citySpaces}</strong> City{' '}
                  {def.citySpaces === 1 ? 'space' : 'spaces'} • Must hold at least 1 Colonist
                  to activate its ability.
                </span>
                {stock !== null && (
                  <span className="pr-help-stock-pill">{stock} left in Market</span>
                )}
              </div>
            </div>
          );
        })()}

        {/* === BODY: ROLE INSPECTOR === */}
        {target.kind === 'role' && (() => {
          const def = target.def;
          const coinsOnCard = state ? state.roleDoubloons[def.id] ?? 0 : 0;
          const isAvailable = state ? state.availableRoles.includes(def.id) : true;
          return (
            <div className="pr-help-body">
              <div className="pr-help-role-split">
                <div className="pr-help-art-frame is-portrait">
                  <img src={def.imageUrl} alt={def.name} className="pr-help-art-img" />
                  {coinsOnCard > 0 && (
                    <span className="pr-help-coin-tag">
                      <img src={PR_ASSETS.coin1} alt="" className="pr-mini-token" />+
                      {coinsOnCard} Doubloon{coinsOnCard > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
                <div className="pr-help-role-details">
                  <div className="pr-help-rule-box">
                    <div className="pr-help-rule-heading">
                      <Ship size={13} /> All Governors (Clockwise)
                    </div>
                    <p className="pr-help-rule-text">{def.actionSummary}</p>
                  </div>

                  <div className="pr-help-rule-box is-privilege">
                    <div className="pr-help-rule-heading">
                      <Crown size={13} /> Role Chooser Privilege
                    </div>
                    <p className="pr-help-rule-text">{def.privilegeSummary}</p>
                  </div>

                  {state && (
                    <div className="pr-help-footnote">
                      <span>
                        Status:{' '}
                        <strong>
                          {state.activeRole === def.id
                            ? 'Currently Active'
                            : isAvailable
                            ? 'Available to Draft'
                            : 'Already Chosen This Round'}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* === BODY: GOOD INSPECTOR === */}
        {target.kind === 'good' && (() => {
          const g = target.good;
          const info = GOOD_INFO[g];
          const notes = GOOD_PRODUCTION_NOTES[g];
          const remaining = state ? state.goodsSupply[g] : null;
          return (
            <div className="pr-help-body">
              <div className="pr-help-role-split">
                <div className="pr-help-art-frame is-square">
                  <img src={PR_ASSETS.tiles[g]} alt={info.name} className="pr-help-art-img" />
                  <span className="pr-help-phase-pill">
                    <GoodBarrelIcon good={g} size={13} /> {info.name}
                  </span>
                </div>
                <div className="pr-help-role-details">
                  <div className="pr-help-stat-grid is-two">
                    <div className="pr-help-stat">
                      <span className="pr-help-stat-label">Trading House Price</span>
                      <strong className="pr-help-stat-val">
                        <img src={PR_ASSETS.coin1} alt="" className="pr-mini-token" />
                        {info.tradeValue} {info.tradeValue === 1 ? 'Doubloon' : 'Doubloons'}
                      </strong>
                    </div>
                    <div className="pr-help-stat">
                      <span className="pr-help-stat-label">Shipping Value</span>
                      <strong className="pr-help-stat-val">
                        <img src={PR_ASSETS.vp1} alt="" className="pr-mini-token" />1 VP / Barrel
                      </strong>
                    </div>
                  </div>
                  <div className="pr-help-rule-box">
                    <div className="pr-help-rule-heading">Production Requirement</div>
                    <p className="pr-help-rule-text">{notes.plant}</p>
                  </div>
                  <div className="pr-help-rule-box is-privilege">
                    <div className="pr-help-rule-heading">
                      <Sparkles size={13} /> Governor’s Tip
                    </div>
                    <p className="pr-help-rule-text">{notes.tip}</p>
                  </div>
                  {remaining !== null && (
                    <div className="pr-help-footnote">
                      <span>
                        Supply Remaining: <strong>{remaining} barrels</strong>
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* === BODY: QUARRY INSPECTOR === */}
        {target.kind === 'quarry' && (
          <div className="pr-help-body">
            <div className="pr-help-role-split">
              <div className="pr-help-art-frame is-square">
                <img src={PR_ASSETS.tiles.quarry} alt="Stone Quarry" className="pr-help-art-img" />
                <span className="pr-help-phase-pill">Island Tile</span>
              </div>
              <div className="pr-help-role-details">
                <div className="pr-help-rule-box">
                  <div className="pr-help-rule-heading">Quarry Discount Rule</div>
                  <p className="pr-help-rule-text">
                    Each <strong>staffed</strong> Quarry on your island reduces the cost of any
                    Building you construct during the Builder phase by <strong>1 Doubloon</strong>,
                    up to the Building’s Column number (max -1 / -2 / -3 / -4).
                  </p>
                </div>
                <div className="pr-help-rule-box is-privilege">
                  <div className="pr-help-rule-heading">How to Claim a Quarry</div>
                  <p className="pr-help-rule-text">
                    Draft the <strong>Settler</strong> role (Chooser privilege) or staff a{' '}
                    <strong>Construction Hut</strong> in your City to claim a Quarry instead of a
                    face-up Plantation.
                  </p>
                </div>
                {state && (
                  <div className="pr-help-footnote">
                    <span>
                      Quarries left in Supply: <strong>{state.quarriesRemaining}</strong>
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* === BODY: FULL INTERACTIVE GUIDE === */}
        {isGuide && (
          <div className="pr-help-body">
            <div className="pr-guide-tabs" role="tablist">
              {(
                [
                  { id: 'rules', label: 'Core Rules', icon: <BookOpen size={13} /> },
                  { id: 'roles', label: 'Roles (7)', icon: <Crown size={13} /> },
                  { id: 'buildings', label: 'Buildings (23)', icon: <Building2 size={13} /> },
                  { id: 'goods', label: 'Goods & Scoring', icon: <Package size={13} /> },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={guideTab === tab.id}
                  className={`pr-guide-tab${guideTab === tab.id ? ' is-active' : ''}`}
                  onClick={() => setGuideTab(tab.id)}
                >
                  {tab.icon} {tab.label}
                </button>
              ))}
            </div>

            {guideTab === 'rules' && (
              <div className="pr-guide-scroll">
                <div className="pr-help-rule-box">
                  <div className="pr-help-rule-heading">
                    <Crown size={13} /> 1. Role Selection &amp; Doubloon Bonuses
                  </div>
                  <p className="pr-help-rule-text">
                    Starting with the Governor, players take turns drafting 1 available Role card
                    (collecting any Doubloons sitting on it). Every player performs that role’s
                    action clockwise, while the chooser gains its exclusive privilege. At round
                    end, every unchosen role receives +1 Doubloon, and the Governor crest passes
                    clockwise. In 2-player games, players alternate picking 3 roles each per round.
                  </p>
                </div>

                <div className="pr-help-rule-box">
                  <div className="pr-help-rule-heading">
                    <Users size={13} /> 2. Colonists, Production &amp; Quarries
                  </div>
                  <p className="pr-help-rule-text">
                    Buildings and Plantations only function when staffed by Colonists. Corn
                    produces directly from staffed Corn Plantations. Indigo, Sugar, Tobacco, and
                    Coffee require BOTH a staffed Plantation AND a staffed slot in a matching
                    Production Building. Staffed Quarries discount Buildings by 1 Doubloon each,
                    capped by Column (1–4).
                  </p>
                </div>

                <div className="pr-help-rule-box">
                  <div className="pr-help-rule-heading">
                    <Anchor size={13} /> 3. Trading House &amp; Mandatory Shipping
                  </div>
                  <p className="pr-help-rule-text">
                    During Trader, sell 1 good type not yet in the 4-slot Trading House (Office
                    bypasses duplicates). During Captain, you MUST ship goods onto Cargo Ships if
                    able — each ship carries 1 good type, and no two ships may carry the same good.
                    After shipping ends, you may keep 1 single barrel on your windrose plus all
                    barrels of 1/2 types with staffed Small/Large Warehouses; all surplus spoils!
                  </p>
                </div>

                <div className="pr-help-rule-box is-privilege">
                  <div className="pr-help-rule-heading">
                    <Coins size={13} /> 4. Game End &amp; Final Scoring
                  </div>
                  <p className="pr-help-rule-text">
                    The final round triggers when: (a) Colonist supply cannot refill the Colonist
                    Ship, (b) any Governor fills all 12 City spaces, or (c) the VP Chip pool hits
                    0. Finish the current round, then total: VP Chips + Building VPs + staffed
                    Large Violet Building bonuses. Tie-breaker: Doubloons + remaining Goods.
                  </p>
                </div>
              </div>
            )}

            {guideTab === 'roles' && (
              <div className="pr-guide-scroll pr-guide-role-grid">
                {CORE_ROLE_IDS.map((rid) => {
                  const r = ROLES[rid];
                  return (
                    <button
                      key={rid}
                      type="button"
                      className="pr-guide-item-card"
                      onClick={() => onSelectTarget({ kind: 'role', def: r })}
                    >
                      <img src={r.imageUrl} alt={r.name} className="pr-guide-thumb" />
                      <div className="pr-guide-item-text">
                        <strong>{r.name}</strong>
                        <span>{r.actionSummary}</span>
                        <em>Privilege: {r.privilegeSummary}</em>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {guideTab === 'buildings' && (
              <div className="pr-guide-scroll">
                {BUILDING_COLUMNS.map((col, colIdx) => (
                  <div key={colIdx} className="pr-guide-bld-col">
                    <div className="pr-guide-col-label">
                      Column {colIdx + 1} • Max -{colIdx + 1} Quarry Discount
                    </div>
                    <div className="pr-guide-bld-grid">
                      {col.map((bid) => {
                        const b = BUILDINGS[bid];
                        return (
                          <button
                            key={bid}
                            type="button"
                            className="pr-guide-bld-row"
                            onClick={() => onSelectTarget({ kind: 'building', def: b })}
                          >
                            <img src={b.imageUrl} alt={b.name} className="pr-guide-bld-img" />
                            <div className="pr-guide-item-text">
                              <div className="pr-guide-bld-top">
                                <strong>{b.name}</strong>
                                <span>
                                  {b.cost}💰 • {b.vp} VP
                                </span>
                              </div>
                              <span>{b.effect}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {guideTab === 'goods' && (
              <div className="pr-guide-scroll pr-guide-role-grid">
                {GOODS_ORDER.map((g) => {
                  const info = GOOD_INFO[g];
                  return (
                    <button
                      key={g}
                      type="button"
                      className="pr-guide-item-card"
                      onClick={() => onSelectTarget({ kind: 'good', good: g })}
                    >
                      <img src={PR_ASSETS.tiles[g]} alt={info.name} className="pr-guide-thumb is-sq" />
                      <div className="pr-guide-item-text">
                        <strong>
                          <GoodBarrelIcon good={g} size={13} /> {info.name} ({info.tradeValue}💰)
                        </strong>
                        <span>{GOOD_PRODUCTION_NOTES[g].plant}</span>
                      </div>
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="pr-guide-item-card"
                  onClick={() => onSelectTarget({ kind: 'quarry' })}
                >
                  <img src={PR_ASSETS.tiles.quarry} alt="Quarry" className="pr-guide-thumb is-sq" />
                  <div className="pr-guide-item-text">
                    <strong>Stone Quarry (-1💰 Building Discount)</strong>
                    <span>
                      Each staffed Quarry discounts Building costs by 1 Doubloon (capped by Column
                      1–4).
                    </span>
                  </div>
                </button>
              </div>
            )}
          </div>
        )}

        {action && (
          <div className="pr-help-action">
            {'reason' in action ? (
              <span className="pr-lock-reason">{action.reason}</span>
            ) : (
              <button type="button" className="btn btn-primary" onClick={action.onConfirm}>
                {action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
