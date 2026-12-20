import React, { useEffect, useMemo, useState } from 'react';
import {
  Anchor,
  BookOpen,
  Compass,
  HelpCircle,
  Layers,
  Map as MapIcon,
  Radar,
  RefreshCw,
  Shield,
  Sparkles,
  Trophy,
  Waves,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  DISC_ART,
  DIVE_BACK_ART,
  IMPACT_ART,
  PLAYER_BOARD_ART,
  SCENARIO_ART,
  SUB_ART,
  journalArt,
  specialistArt,
  zoneArt,
} from './assets';
import {
  ATTR_META,
  ATTRIBUTES,
  COLUMN_LETTERS,
  DEPTH_NAMES,
  FACTION_META,
  FIELD_META,
  SCENARIOS,
  SPECIALISTS,
  TRACK_LEVEL,
  TRACK_VP,
  journalById,
  rewardText,
  scenarioById,
  scenarioFor,
  specialistById,
  zoneFor,
} from './data';
import { useIsTouch } from '../../hub/useViewport';
import { goalValueForPlayer } from './engine';
import type {
  ActionChoice,
  ActionType,
  AttributeId,
  EndeavorState,
  FactionId,
  FieldSymbol,
  PlacedZone,
  ScenarioDef,
} from './types';

export type HelpTab = 'inspect' | 'actions' | 'tracks' | 'scenario' | 'specialists';

export type HelpTarget =
  | { kind: 'specialist'; defId: string; senior?: boolean; faction?: FactionId }
  | { kind: 'zone'; placed: PlacedZone }
  | { kind: 'zoneDef'; zoneId: string }
  | { kind: 'journal'; journalId: string }
  | { kind: 'track'; attr?: AttributeId }
  | { kind: 'impact'; scenarioId: ScenarioDef['id'] }
  | { kind: 'scenario'; scenarioId: ScenarioDef['id']; goalId?: string }
  | { kind: 'guide'; tab?: Exclude<HelpTab, 'inspect'> };

export const ACTION_META: Record<
  ActionType,
  { label: string; glyph: string; color: string; cost: string; summary: string }
> = {
  travel: {
    label: 'Travel',
    glyph: '⚓',
    color: '#53d3e8',
    cost: 'Free (uses Tech level)',
    summary:
      'Move 1 Submersible orthogonally up to your Ingenuity (Tech) level. Cannot enter or cross zones deeper than your Tech level. Gain the destination Arrival Bonus.',
  },
  sonar: {
    label: 'Sonar',
    glyph: '📡',
    color: '#38bdf8',
    cost: '1 Staging Disc + Vessel in zone',
    summary:
      'Place 1 Staging Disc on the next open space of a Sonar track in a zone with your Vessel. Triggers Discoveries (draw 2 zones, place 1) or immediate rewards.',
  },
  dive: {
    label: 'Dive',
    glyph: '🤿',
    color: '#fbbf24',
    cost: 'Free + Vessel in zone',
    summary:
      'Claim the top Dive Token from a zone with your Vessel (plus any Dive Bonus). Spend it immediately for Research, trigger its special effect, or Store 1 token on your mat.',
  },
  conserve: {
    label: 'Conservation',
    glyph: '🐢',
    color: '#34d399',
    cost: '1 Staging Disc + Research cost + Vessel',
    summary:
      'Spend Research and place 1 Staging Disc on an open Conservation site in a zone with your Vessel to gain Impact, Track advances, or Discoveries and complete Links.',
  },
  journal: {
    label: 'Journal',
    glyph: '📓',
    color: '#f472b6',
    cost: '1 Staging Disc + Research cost + Vessel',
    summary:
      'Match an open Journal site Field symbol with a face-up Journal card, pay its Research cost, and place 1 Disc. Gain VP, rewards, and permanent one-time action circles.',
  },
};

export const ActionChoiceBadges: React.FC<{ actions: ActionChoice[]; compact?: boolean }> = ({
  actions,
  compact = false,
}) => {
  if (actions.length === 0) {
    return <span className="eds-act-badge is-passive">Passive / Scoring</span>;
  }
  return (
    <div className={`eds-act-badge-row ${compact ? 'is-compact' : ''}`}>
      {actions.map((choice, idx) => {
        let content: React.ReactNode;
        if (choice.copySpecialist) {
          content = (
            <span className="eds-act-badge is-special">
              <span>🤖</span> Copy Specialist
            </span>
          );
        } else if (choice.promoteOnly) {
          content = (
            <span className="eds-act-badge is-special">
              <span>⭐</span> Promote
            </span>
          );
        } else {
          content = (
            <span className="eds-act-group">
              {choice.options.map((opt, oi) => {
                const m = ACTION_META[opt];
                return (
                  <React.Fragment key={opt}>
                    {oi > 0 ? <span className="eds-act-sep">/</span> : null}
                    <span
                      className="eds-act-badge"
                      style={{ '--ac': m.color } as React.CSSProperties}
                      title={m.summary}
                    >
                      <span>{m.glyph}</span> {m.label}
                      {choice.discount ? ` -${choice.discount}🧬` : ''}
                      {choice.techBonus ? ` +${choice.techBonus} Tech` : ''}
                      {choice.extraDive ? ' ×2' : ''}
                    </span>
                  </React.Fragment>
                );
              })}
            </span>
          );
        }
        return (
          <React.Fragment key={idx}>
            {idx > 0 ? <span className="eds-act-plus">+</span> : null}
            {content}
          </React.Fragment>
        );
      })}
    </div>
  );
};

export interface EndeavorHelpCardProps {
  target: HelpTarget | null;
  state?: EndeavorState | null;
  activeScenarioId: ScenarioDef['id'];
  viewerFaction?: FactionId;
  onClose: () => void;
  onSelectTarget: (next: HelpTarget) => void;
  onOpenFullSheet?: () => void;
}

export const EndeavorHelpCard: React.FC<EndeavorHelpCardProps> = ({
  target,
  state,
  activeScenarioId,
  viewerFaction = 'sharks',
  onClose,
  onSelectTarget,
  onOpenFullSheet,
}) => {
  const [activeTab, setActiveTab] = useState<HelpTab>('actions');
  const [specSeniorPreview, setSpecSeniorPreview] = useState(false);
  const [tierFilter, setTierFilter] = useState<number | 'all'>('all');

  const isTouch = useIsTouch();

  useEffect(() => {
    if (!target) return;
    if (target.kind === 'guide') {
      setActiveTab(target.tab ?? 'actions');
    } else if (target.kind === 'track') {
      setActiveTab('tracks');
    } else if (target.kind === 'scenario' || target.kind === 'impact') {
      setActiveTab('scenario');
    } else {
      setActiveTab('inspect');
      if (target.kind === 'specialist') {
        setSpecSeniorPreview(Boolean(target.senior));
      }
    }
  }, [target]);

  const scenario = useMemo(() => {
    const id =
      target && (target.kind === 'scenario' || target.kind === 'impact') ? target.scenarioId : state?.scenarioId ?? activeScenarioId;
    return state && state.scenarioId === id ? scenarioFor(state) : scenarioById(id);
  }, [target, state, activeScenarioId]);

  const filteredSpecialists = useMemo(() => {
    if (tierFilter === 'all') return SPECIALISTS;
    return SPECIALISTS.filter((s) => s.tier === tierFilter);
  }, [tierFilter]);

  if (!target) return null;

  const hasInspectContext =
    target.kind === 'specialist' ||
    target.kind === 'zone' ||
    target.kind === 'zoneDef' ||
    target.kind === 'journal';

  const headerInfo = (() => {
    if (activeTab === 'inspect') {
      if (target.kind === 'specialist') {
        const def = specialistById(target.defId);
        return {
          title: specSeniorPreview ? def.seniorName : def.juniorName,
          subtitle:
            def.tier === 0
              ? 'Team Leader · Always Senior'
              : `Tier ${def.tier} Specialist · ${specSeniorPreview ? 'Senior Side' : 'Junior Side'}`,
        };
      }
      if (target.kind === 'zone' || target.kind === 'zoneDef') {
        const zid = target.kind === 'zone' ? target.placed.zoneId : target.zoneId;
        const def = zoneFor(state, zid);
        return {
          title: def.name,
          subtitle: `Ocean Zone · Depth ${def.depth} — ${DEPTH_NAMES[def.depth]}`,
        };
      }
      if (target.kind === 'journal') {
        const def = journalById(target.journalId);
        return {
          title: def.title,
          subtitle: `${def.anchor ? 'Anchor Journal' : 'Research Journal'} · Cost ${def.cost} Research · ${def.vp} VP`,
        };
      }
    }
    if (activeTab === 'actions') {
      return {
        title: 'Expedition Actions & Symbols',
        subtitle: 'Travel, Sonar, Dive, Conservation, Journals & Scientific Fields',
      };
    }
    if (activeTab === 'tracks') {
      return {
        title: 'Round Flow & Institute Tracks',
        subtitle: 'Preparation, Recruitment, Activation & Attribute Level Brackets',
      };
    }
    if (activeTab === 'scenario') {
      return {
        title: scenario.name,
        subtitle: scenario.subtitle,
      };
    }
    return {
      title: 'Specialist Roster (Tiers 0–5)',
      subtitle: `${isTouch ? 'Tap' : 'Click'} any Specialist to inspect Junior & Senior track bonuses and actions`,
    };
  })();

  const focusedAttr = target.kind === 'track' ? target.attr : undefined;
  const focusedGoalId = target.kind === 'scenario' ? target.goalId : undefined;

  return (
    <div
      className="eds-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={headerInfo.title}
    >
      <div className="eds-help-modal" onClick={(e) => e.stopPropagation()}>
        <header className="eds-modal-head">
          <div className="eds-help-head-title">
            <span className="eds-help-badge">
              <HelpCircle size={14} /> Deep Sea Reference
            </span>
            <h3>{headerInfo.title}</h3>
            <p>{headerInfo.subtitle}</p>
          </div>
          <div className="eds-modal-actions">
            {onOpenFullSheet ? (
              <button type="button" className="eds-btn eds-btn-sm" onClick={onOpenFullSheet}>
                <ZoomIn size={13} /> Official Sheets
              </button>
            ) : null}
            <button
              type="button"
              className="eds-modal-close"
              onClick={onClose}
              aria-label="Close reference"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        <nav className="eds-help-tabs" aria-label="Reference sections">
          {hasInspectContext ? (
            <button
              type="button"
              className={activeTab === 'inspect' ? 'eds-tab is-on' : 'eds-tab'}
              onClick={() => setActiveTab('inspect')}
            >
              <Sparkles size={14} /> Inspected Card
            </button>
          ) : null}
          <button
            type="button"
            className={activeTab === 'actions' ? 'eds-tab is-on' : 'eds-tab'}
            onClick={() => setActiveTab('actions')}
          >
            <Compass size={14} /> Actions &amp; Icons
          </button>
          <button
            type="button"
            className={activeTab === 'tracks' ? 'eds-tab is-on' : 'eds-tab'}
            onClick={() => setActiveTab('tracks')}
          >
            <Waves size={14} /> Round Flow &amp; Tracks
          </button>
          <button
            type="button"
            className={activeTab === 'scenario' ? 'eds-tab is-on' : 'eds-tab'}
            onClick={() => setActiveTab('scenario')}
          >
            <Trophy size={14} /> Mission &amp; Impact
          </button>
          <button
            type="button"
            className={activeTab === 'specialists' ? 'eds-tab is-on' : 'eds-tab'}
            onClick={() => setActiveTab('specialists')}
          >
            <Layers size={14} /> Specialists
          </button>
        </nav>

        <div className="eds-help-body">
          {/* ===== TAB 1: CONTEXTUAL INSPECTOR ===== */}
          {activeTab === 'inspect' && target.kind === 'specialist' && (() => {
            const def = specialistById(target.defId);
            const faction = target.faction ?? viewerFaction;
            const img = specialistArt(def.id, specSeniorPreview, faction);
            return (
              <div className="eds-help-inspect-grid">
                <div className="eds-help-art-col">
                  <img src={img} alt={headerInfo.title} className="eds-help-art-card" />
                  {def.tier > 0 ? (
                    <button
                      type="button"
                      className="eds-btn eds-btn-sm is-accent"
                      onClick={() => setSpecSeniorPreview((v) => !v)}
                    >
                      <RefreshCw size={13} />
                      {specSeniorPreview ? 'Flip to Junior Side' : 'Flip to Senior Side'}
                    </button>
                  ) : null}
                </div>

                <div className="eds-help-detail-col">
                  <div className={`eds-help-side-box ${!specSeniorPreview ? 'is-active' : ''}`}>
                    <div className="eds-help-side-head">
                      <strong>Junior: {def.juniorName}</strong>
                      <span className="eds-pill">Tier {def.tier}</span>
                    </div>
                    <div className="eds-help-row">
                      <span className="eds-help-lbl">Recruit Bonus</span>
                      <div className="eds-chip-row">
                        {def.juniorRewards.length > 0 ? (
                          def.juniorRewards.map((r, i) => (
                            <span key={i} className="eds-reward-chip">
                              {rewardText(r)}
                            </span>
                          ))
                        ) : (
                          <span className="eds-muted">None</span>
                        )}
                      </div>
                    </div>
                    <div className="eds-help-row">
                      <span className="eds-help-lbl">Actions (1 Disc)</span>
                      <ActionChoiceBadges actions={def.juniorActions} />
                    </div>
                  </div>

                  {def.tier > 0 ? (
                    <div className={`eds-help-side-box is-senior ${specSeniorPreview ? 'is-active' : ''}`}>
                      <div className="eds-help-side-head">
                        <strong>Senior: {def.seniorName}</strong>
                        <span className="eds-pill is-gold">Promoted</span>
                      </div>
                      <div className="eds-help-row">
                        <span className="eds-help-lbl">On Promotion</span>
                        <div className="eds-chip-row">
                          {def.seniorRewards.length > 0 ? (
                            def.seniorRewards.map((r, i) => (
                              <span key={i} className="eds-reward-chip">
                                {rewardText(r)}
                              </span>
                            ))
                          ) : (
                            <span className="eds-muted">None</span>
                          )}
                        </div>
                      </div>
                      {def.seniorScoreText ? (
                        <div className="eds-help-row">
                          <span className="eds-help-lbl">Endgame Scoring</span>
                          <span className="eds-help-score-callout">★ {def.seniorScoreText}</span>
                        </div>
                      ) : (
                        <div className="eds-help-row">
                          <span className="eds-help-lbl">Actions (1 Disc)</span>
                          <ActionChoiceBadges actions={def.seniorActions} />
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })()}

          {activeTab === 'inspect' && (target.kind === 'zone' || target.kind === 'zoneDef') && (() => {
            const placed = target.kind === 'zone' ? target.placed : null;
            const zoneId = target.kind === 'zone' ? target.placed.zoneId : target.zoneId;
            const def = zoneFor(state, zoneId);
            return (
              <div className="eds-help-inspect-grid">
                <div className="eds-help-art-col">
                  <img src={zoneArt(def.id)} alt={def.name} className="eds-help-art-zone" />
                  <div className="eds-chip-row">
                    <span className="eds-pill">Depth {def.depth}</span>
                    {placed ? <span className="eds-pill">Column {COLUMN_LETTERS[placed.col]}</span> : null}
                    <span className="eds-pill">Req. Tech ≥ {def.depth}</span>
                  </div>
                </div>

                <div className="eds-help-detail-col">
                  <div className="eds-help-side-box is-active">
                    <div className="eds-help-row">
                      <span className="eds-help-lbl">Discovery Bonus</span>
                      <div className="eds-chip-row">
                        {def.discoveryBonus.length > 0
                          ? def.discoveryBonus.map((r, i) => (
                              <span key={i} className="eds-reward-chip">
                                {rewardText(r)}
                              </span>
                            ))
                          : <span className="eds-muted">None</span>}
                      </div>
                    </div>
                    <div className="eds-help-row">
                      <span className="eds-help-lbl">Arrival Bonus</span>
                      <div className="eds-chip-row">
                        {def.arrivalBonus.length > 0
                          ? def.arrivalBonus.map((r, i) => (
                              <span key={i} className="eds-reward-chip">
                                {rewardText(r)}
                              </span>
                            ))
                          : <span className="eds-muted">None</span>}
                      </div>
                    </div>

                    {def.diveCount ? (
                      <div className="eds-help-row">
                        <span className="eds-help-lbl">🤿 Dive Site</span>
                        <span>
                          {placed
                            ? `${placed.diveTokens.length} / ${def.diveCount} Dive Tokens remaining`
                            : `${def.diveCount} Dive Tokens`}
                          {def.diveSites?.map((d, i) => (
                            <React.Fragment key={d.id}>
                              {' '}· Site {i + 1}: {d.count}
                              {d.bonus ? ` (${d.bonus.map(rewardText).join(', ')})` : ''}
                            </React.Fragment>
                          ))}
                          {def.diveBonus?.length
                            ? ` · Bonus: ${def.diveBonus.map(rewardText).join(', ')}`
                            : ''}
                        </span>
                      </div>
                    ) : null}

                    {def.sonarTracks.length > 0 ? (
                      <div className="eds-help-row">
                        <span className="eds-help-lbl">📡 Sonar Tracks</span>
                        <div className="eds-help-site-list">
                          {def.sonarTracks.map((tr, ti) => (
                            <div key={tr.id} className="eds-help-site-item">
                              <b>Track {ti + 1}:</b>{' '}
                              {tr.spaces.map((sp, si) => {
                                const filled = placed && placed.discs[sp.id] !== undefined;
                                const txt = sp.discover
                                  ? `Discover D${sp.discover[0]}–${sp.discover[1]}`
                                  : (sp.rewards ?? []).map(rewardText).join(', ');
                                return (
                                  <span
                                    key={sp.id}
                                    className={`eds-site-step ${filled ? 'is-filled' : ''}`}
                                  >
                                    {si > 0 ? ' → ' : ''}
                                    {txt}
                                    {filled ? ' ✓' : ''}
                                  </span>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {def.conserveSites.length > 0 ? (
                      <div className="eds-help-row">
                        <span className="eds-help-lbl">🐢 Conservation</span>
                        <div className="eds-help-site-list">
                          {def.conserveSites.map((cs, ci) => {
                            const filled = placed && placed.discs[cs.id] !== undefined;
                            const rw =
                              cs.rewards.map(rewardText).join(', ') ||
                              (cs.discover ? `Discover D${cs.discover[0]}–${cs.discover[1]}` : 'Link');
                            return (
                              <div key={cs.id} className={`eds-help-site-item ${filled ? 'is-filled' : ''}`}>
                                <b>Site {ci + 1}</b> (Cost {cs.cost} 🧬): {rw}
                                {filled ? ' ✓' : ''}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    {def.journalSites.length > 0 ? (
                      <div className="eds-help-row">
                        <span className="eds-help-lbl">📓 Journal Sites</span>
                        <div className="eds-chip-row">
                          {def.journalSites.map((js) => {
                            const fm = FIELD_META[js.field];
                            const filled = placed && placed.discs[js.id] !== undefined;
                            return (
                              <span
                                key={js.id}
                                className="eds-field-chip"
                                style={{ borderColor: fm.color, color: fm.color }}
                              >
                                {fm.glyph} {fm.name}
                                {js.rewards ? ` ${js.rewards.map(rewardText).join(', ')}` : ''}
                                {filled ? ' ✓' : ''}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    {def.links.length > 0 ? (
                      <div className="eds-help-row">
                        <span className="eds-help-lbl">🔗 Zone Links</span>
                        <div className="eds-chip-row">
                          {def.links.map((lk, li) => (
                            <span key={li} className="eds-reward-chip">
                              Link #{li + 1}: {lk.rewards.map(rewardText).join(', ')}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {def.specialRule ? (
                      <div className="eds-help-score-callout">★ {def.specialRule}</div>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })()}

          {activeTab === 'inspect' && target.kind === 'journal' && (() => {
            const def = journalById(target.journalId);
            return (
              <div className="eds-help-inspect-grid">
                <div className="eds-help-art-col">
                  <img src={journalArt(def.id)} alt={def.title} className="eds-help-art-card" />
                </div>
                <div className="eds-help-detail-col">
                  <div className="eds-help-side-box is-active">
                    <div className="eds-help-side-head">
                      <strong>{def.title}</strong>
                      <span className="eds-pill is-gold">{def.vp} VP</span>
                    </div>
                    <div className="eds-help-row">
                      <span className="eds-help-lbl">Research Cost</span>
                      <b>🧬 {def.cost} Research</b>
                    </div>
                    <div className="eds-help-row">
                      <span className="eds-help-lbl">Scientific Fields</span>
                      <div className="eds-chip-row">
                        {def.fields.map((f: FieldSymbol, i: number) => (
                          <span
                            key={i}
                            className="eds-field-chip"
                            style={{ borderColor: FIELD_META[f].color, color: FIELD_META[f].color }}
                          >
                            {FIELD_META[f].glyph} {FIELD_META[f].name}
                          </span>
                        ))}
                      </div>
                    </div>
                    {def.youRewards.length > 0 ? (
                      <div className="eds-help-row">
                        <span className="eds-help-lbl">You Gain</span>
                        <div className="eds-chip-row">
                          {def.youRewards.map((r, i) => (
                            <span key={i} className="eds-reward-chip">
                              {rewardText(r)}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {def.otherRewards.length > 0 ? (
                      <div className="eds-help-row">
                        <span className="eds-help-lbl">Others Gain</span>
                        <div className="eds-chip-row">
                          {def.otherRewards.map((r, i) => (
                            <span key={i} className="eds-reward-chip">
                              {rewardText(r)}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {def.actionSlots && def.actionSlots.length > 0 ? (
                      <div className="eds-help-row">
                        <span className="eds-help-lbl">Permanent Slots ({def.actionSlots.length}×)</span>
                        <ActionChoiceBadges actions={def.actionSlots} />
                      </div>
                    ) : null}
                    <p className="eds-muted" style={{ marginTop: 6 }}>
                      {def.summary}
                    </p>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* ===== TAB 2: ACTIONS & ICONS ===== */}
          {activeTab === 'actions' && (
            <div className="eds-help-section-stack">
              <div className="eds-help-action-grid">
                {(['travel', 'sonar', 'dive', 'conserve', 'journal'] as ActionType[]).map((act) => {
                  const meta = ACTION_META[act];
                  return (
                    <div
                      key={act}
                      className="eds-help-action-card"
                      style={{ '--ac': meta.color } as React.CSSProperties}
                    >
                      <div className="eds-help-action-top">
                        <span className="eds-help-action-glyph">{meta.glyph}</span>
                        <div>
                          <strong>{meta.label}</strong>
                          <small>{meta.cost}</small>
                        </div>
                      </div>
                      <p>{meta.summary}</p>
                    </div>
                  );
                })}
              </div>

              <div className="eds-help-dual-strip">
                <div className="eds-help-mini-box">
                  <div className="eds-help-mini-head">
                    <img src={DIVE_BACK_ART} alt="" className="eds-tiny-tok" />
                    <strong>Dive Tokens</strong>
                  </div>
                  <p>
                    Drawn when Diving. Choose immediately: gain its <b>Research</b>, trigger its{' '}
                    <b>Special Effect</b>, or <b>Store 1</b> on your mat to spend anytime during your turn.
                  </p>
                </div>
                <div className="eds-help-mini-box">
                  <div className="eds-help-mini-head">
                    <BookOpen size={15} />
                    <strong>Scientific Fields (Journals)</strong>
                  </div>
                  <div className="eds-chip-row" style={{ marginTop: 6 }}>
                    {(Object.keys(FIELD_META) as FieldSymbol[]).map((f) => (
                      <span
                        key={f}
                        className="eds-field-chip"
                        style={{ borderColor: FIELD_META[f].color, color: FIELD_META[f].color }}
                      >
                        {FIELD_META[f].glyph} {FIELD_META[f].name}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ===== TAB 3: ROUND FLOW & ATTRIBUTE TRACKS ===== */}
          {activeTab === 'tracks' && (
            <div className="eds-help-section-stack">
              <div className="eds-help-phase-row">
                <div className="eds-help-phase-card">
                  <span>1a · Recruit</span>
                  <strong>Hire 1 Specialist</strong>
                  <p>Take 1 Specialist up to your Reputation level (Tiers 1–5) &amp; gain its Junior bonus.</p>
                </div>
                <div className="eds-help-phase-card">
                  <span>1b · Effort</span>
                  <strong>Gain Staging Discs</strong>
                  <p>Automatically receive Staging Discs equal to your Inspiration level (1–5).</p>
                </div>
                <div className="eds-help-phase-card">
                  <span>1c · Reassign</span>
                  <strong>Reclaim Crew Discs</strong>
                  <p>Pull back up to your Coordination level discs from occupied Specialists.</p>
                </div>
                <div className="eds-help-phase-card">
                  <span>2 · Action</span>
                  <strong>Take Turns Until Pass</strong>
                  <p>Spend 1 Staging Disc to activate a Specialist or Journal slot, use Dive Tokens, or Pass.</p>
                </div>
              </div>

              <div className="eds-help-track-grid">
                {ATTRIBUTES.map((attr) => {
                  const meta = ATTR_META[attr];
                  const isFocused = focusedAttr === attr;
                  return (
                    <div
                      key={attr}
                      className={`eds-help-track-card ${isFocused ? 'is-focused' : ''}`}
                      style={{ '--tc': meta.color } as React.CSSProperties}
                    >
                      <div className="eds-help-track-head">
                        <strong>{meta.name}</strong>
                        <span className="eds-pill">{meta.short}</span>
                      </div>
                      <p>{meta.effect}</p>
                      <div className="eds-help-brackets">
                        {[
                          ['0–1', 'Lvl 1', '0 VP'],
                          ['2–3', 'Lvl 2', '2 VP'],
                          ['4–6', 'Lvl 3', '4 VP'],
                          ['7–9', 'Lvl 4', '7 VP'],
                          ['10–12', 'Lvl 5 + ★Impact', '10 VP'],
                        ].map(([rng, lvl, vp]) => (
                          <div key={rng} className="eds-bracket-chip">
                            <b>{rng}</b>
                            <span>{lvl}</span>
                            <small>{vp}</small>
                          </div>
                        ))}
                      </div>
                      {attr === 'ingenuity' ? (
                        <small className="eds-help-subnote">
                          <Anchor size={12} /> Unlocks Submersible #2 at space <b>2</b> &amp; Submersible #3 at space <b>7</b>.
                        </small>
                      ) : null}
                      {attr === 'reputation' ? (
                        <small className="eds-help-subnote">
                          Reaching space 10 (or looping past 12) awards <b>+1 Impact</b>!
                        </small>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              <div className="eds-help-mat-preview">
                <img src={PLAYER_BOARD_ART[viewerFaction]} alt="Institute Mat" />
                <div>
                  <strong>Institute Board Brackets</strong>
                  <p className="eds-muted">
                    Every track shares the same 0–12 scale (Levels: {TRACK_LEVEL[0]}–{TRACK_LEVEL[12]}; VP: {TRACK_VP[0]}/{TRACK_VP[2]}/{TRACK_VP[4]}/{TRACK_VP[7]}/{TRACK_VP[10]}).
                    Passing space 12 loops to 10 and grants another Impact placement.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ===== TAB 4: SCENARIO, GOALS & IMPACT BOARD ===== */}
          {activeTab === 'scenario' && (
            <div className="eds-help-section-stack">
              <div className="eds-help-scenario-hero">
                <img src={SCENARIO_ART[scenario.id]} alt={scenario.name} />
                <div className="eds-help-scenario-meta">
                  <div className="eds-chip-row">
                    <span className="eds-pill is-gold">Mission {scenario.number}</span>
                    <span className="eds-pill">
                      <MapIcon size={11} /> {scenario.startingZones.length} Starting Zones
                    </span>
                    <span className="eds-pill">
                      <Radar size={11} /> Launch:{' '}
                      {scenario.launchZoneId === 'any-depth-1'
                        ? 'Any Depth 1'
                        : zoneFor(state, scenario.launchZoneId).name}
                    </span>
                  </div>
                  <p className="eds-muted">{scenario.subtitle}</p>
                  <div className="eds-help-impact-rule">
                    <img src={IMPACT_ART[viewerFaction]} alt="" className="eds-tiny-tok" />
                    {scenario.printed ? (
                      <span>
                        <b>Impact Board:</b>{' '}
                        {scenario.printed.movingMarkers
                          ? 'Your first marker starts in an Entry hex, then each Impact moves it.'
                          : 'Place markers in Entry hexes (white arrows) or adjacent to any occupied hex.'}{' '}
                        The frame of a hex shows its VP, see the key on the board.
                        {scenario.printed.mustPlaceImpact ? '' : ' You may skip an Impact.'}
                      </span>
                    ) : (
                      <span>
                        <b>Impact Board:</b> Place markers on blue-rimmed Entry hexes or adjacent to any occupied hex.
                        Yellow hexes = <b>1 VP</b>, Coral hexes = <b>2 VP</b>, ∞ hex holds unlimited markers.
                      </span>
                    )}
                  </div>
                  {scenario.printed && scenario.printed.rules.length > 0 ? (
                    <ul className="eds-mission-rules">
                      {scenario.printed.rules.map((rule) => (
                        <li key={rule}>{rule}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </div>

              <div className="eds-help-goals-list">
                {scenario.goals.map((g) => (
                  <div
                    key={g.id}
                    className={`eds-help-goal-card ${focusedGoalId === g.id ? 'is-focused' : ''}`}
                  >
                    <div className="eds-help-goal-head">
                      <strong>{g.title}</strong>
                      {g.firstBonus > 0 ? (
                        <span className="eds-pill is-gold">
                          {g.fieldMajorityBonus
                            ? `+${g.fieldMajorityBonus} VP per Field majority`
                            : `+${g.firstBonus} / +${g.secondBonus} VP Leader`}
                        </span>
                      ) : null}
                    </div>
                    <p>{g.description}</p>
                    {g.options ? (
                      <ul className="eds-mission-rules">
                        {g.options.map((o) => (
                          <li key={o.id}>
                            <b>{o.label}:</b> {o.description}
                            {state?.mission?.goalChoices[g.id]?.optionId === o.id ? ' ✓ chosen' : ''}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <div className="eds-chip-row">
                      <small className="eds-muted">
                        {(g.options && g.scoring?.coopCheck !== 'by-round' ? g.options : [null]).map((o) => {
                          const t = (o ?? g).coopThresholds;
                          const check = (o ?? g.scoring)?.coopCheck;
                          return (
                            <React.Fragment key={o?.id ?? 'goal'}>
                              Co-op Targets{o ? ` ${o.label}` : ''} (1P/2P/3P/4P): {check === 'by-round' ? 'by round ' : ''}
                              {t[1]} / {t[2]} / {t[3]} / {t[4]}
                              {check === 'each-player' ? ' for each player' : ''}
                              {check === 'ocean-zones' ? ' zones in the ocean' : ''}
                              {check === 'shared-zones' ? ' zones that hold every player' : ''}
                              {'. '}
                            </React.Fragment>
                          );
                        })}
                      </small>
                    </div>
                    {state ? (
                      <div className="eds-goal-bars" style={{ marginTop: 4 }}>
                        {state.players.map((p) => (
                          <span
                            key={p.id}
                            style={{ borderColor: FACTION_META[p.faction].color }}
                          >
                            <img src={DISC_ART[p.faction]} alt="" className="eds-tiny-tok" />
                            {p.name}: <b>{goalValueForPlayer(state, p.id, g)}</b>
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ===== TAB 5: SPECIALIST BROWSER ===== */}
          {activeTab === 'specialists' && (
            <div className="eds-help-section-stack">
              <div className="eds-chip-row">
                {(['all', 0, 1, 2, 3, 4, 5] as const).map((t) => (
                  <button
                    key={String(t)}
                    type="button"
                    className={`eds-btn eds-btn-xs ${tierFilter === t ? 'is-on' : ''}`}
                    onClick={() => setTierFilter(t)}
                  >
                    {t === 'all' ? 'All Tiers' : t === 0 ? 'Leader' : `Tier ${t}`}
                  </button>
                ))}
              </div>

              <div className="eds-help-spec-grid">
                {filteredSpecialists.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    className="eds-help-spec-item"
                    onClick={() =>
                      onSelectTarget({
                        kind: 'specialist',
                        defId: sp.id,
                        senior: sp.tier === 0,
                        faction: viewerFaction,
                      })
                    }
                  >
                    <img
                      src={specialistArt(sp.id, sp.tier === 0, viewerFaction)}
                      alt={sp.juniorName}
                      loading="lazy"
                    />
                    <div className="eds-help-spec-meta">
                      <span className="eds-kicker">
                        {sp.tier === 0 ? 'Leader' : `Tier ${sp.tier}`}
                      </span>
                      <strong>{sp.juniorName}</strong>
                      <small>→ {sp.seniorName}</small>
                      <ActionChoiceBadges actions={sp.juniorActions} compact />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const _helpCardVisuals = { SUB_ART, SCENARIOS, Shield };
