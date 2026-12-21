import React from 'react';
import { Eye, X } from 'lucide-react';
import { BRASS_ASSETS } from '../assets';
import { INDUSTRY_META, LOCATION_BY_ID } from '../data';
import { checkBuildLegality, getLowestTileDef } from '../engine';
import type { BrassAction, CardDef, IndustryType, PlayerState } from '../types';
import { ROMAN, shortCardBannerTitle } from '../viewHelpers';

export interface RadialCityOption {
  key: string;
  slotIndex: number;
  industry: IndustryType;
  cardToUse: CardDef;
  check: ReturnType<typeof checkBuildLegality>;
  tileDef: ReturnType<typeof getLowestTileDef>;
}

interface BrassRadialBuildProps {
  radialBuildCityId: string;
  activePlayer: PlayerState;
  selectedCard: CardDef;
  radialCityOptions: RadialCityOption[];
  choicePeekBoard: boolean;
  setChoicePeekBoard: (peek: boolean) => void;
  setRadialBuildCityId: (id: string | null) => void;
  setPreferredCoalKey: (key: string | null) => void;
  setPreferredIronKey: (key: string | null) => void;
  parsedCoalPref?: Array<{ locationId: string; slotIndex: number }>;
  parsedIronPref?: Array<{ locationId: string; slotIndex: number }>;
  onCommitAction: (action: BrassAction) => void;
}

export const BrassRadialBuild: React.FC<BrassRadialBuildProps> = ({
  radialBuildCityId,
  activePlayer,
  selectedCard,
  radialCityOptions,
  choicePeekBoard,
  setChoicePeekBoard,
  setRadialBuildCityId,
  setPreferredCoalKey,
  setPreferredIronKey,
  parsedCoalPref,
  parsedIronPref,
  onCommitAction,
}) =>
  choicePeekBoard ? (
    <div className="bb-choice-peek-bar" role="status" aria-live="polite">
      <span>Inspecting board for {LOCATION_BY_ID[radialBuildCityId]?.name}…</span>
      <button
        type="button"
        className="bb-btn is-primary is-sm"
        onClick={() => setChoicePeekBoard(false)}
      >
        <Eye size={13} /> Return to Build <kbd>P</kbd>
      </button>
    </div>
  ) : (
    <div
      className="bb-radial-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Build in ${LOCATION_BY_ID[radialBuildCityId]?.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) setRadialBuildCityId(null);
      }}
    >
      <div className="bb-radial-stage">
        <div className="bb-radial-topbar">
          <div>
            <span className="bb-help-kicker">SELECT INDUSTRY TO BUILD</span>
            <h2>{LOCATION_BY_ID[radialBuildCityId]?.name.toUpperCase()}</h2>
          </div>
          <div className="bb-choice-head-btns">
            <button type="button" className="bb-btn is-sm" onClick={() => setChoicePeekBoard(true)}>
              <Eye size={13} /> Peek Board <kbd>P</kbd>
            </button>
            <button
              type="button"
              className="bb-icon-close"
              onClick={() => setRadialBuildCityId(null)}
              aria-label="Close city build overlay"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="bb-radial-cards-grid">
          {radialCityOptions.map((opt) => {
            const def = opt.tileDef;
            const canBuild = opt.check.ok;
            return (
              <div
                key={opt.key}
                className={`bb-radial-card${canBuild ? ' is-legal' : ' is-blocked'}`}
              >
                <div className="bb-rc-head">
                  {INDUSTRY_META[opt.industry].label.toUpperCase()}
                </div>
                <div className="bb-rc-mid">
                  <div className="bb-rc-col-left">
                    <span className="bb-dock-cost">{opt.check.totalCost || def?.cost || 0}</span>
                    {def && def.coalCost > 0 && (
                      <img src={BRASS_ASSETS.tokens.coal} alt="Coal" className="bb-dock-res" />
                    )}
                    {def && def.ironCost > 0 && (
                      <img src={BRASS_ASSETS.tokens.iron} alt="Iron" className="bb-dock-res" />
                    )}
                  </div>
                  <div
                    className="bb-rc-tile-box"
                    style={{ background: activePlayer.color }}
                  >
                    <img
                      src={BRASS_ASSETS.industries[opt.industry]}
                      alt={INDUSTRY_META[opt.industry].label}
                      className="bb-rc-emblem"
                    />
                    <span className="bb-rc-roman">
                      {def ? ROMAN[def.level] : '—'}
                    </span>
                  </div>
                  <div className="bb-rc-col-right">
                    <span className="bb-dock-vp">{def?.vp ?? 0}</span>
                    <span className="bb-dock-inc">{def?.incomeSteps ?? 0}</span>
                  </div>
                </div>

                {canBuild && (opt.check.coalPlan?.hasTie || opt.check.ironPlan?.hasChoice) && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width: '100%', fontSize: 11 }}>
                    {opt.check.coalPlan?.hasTie && opt.check.coalPlan.candidates && (() => {
                      const minDist = opt.check.coalPlan.candidates[0].dist;
                      const tied = opt.check.coalPlan.candidates.filter((c) => c.dist === minDist);
                      const activeKey = `${opt.check.coalPlan.mineSources[0]?.locationId}:${opt.check.coalPlan.mineSources[0]?.slotIndex}`;
                      return (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                          <strong>Coal:</strong>
                          {tied.map((c) => {
                            const k = `${c.locationId}:${c.slotIndex}`;
                            const picked = k === activeKey;
                            return (
                              <button
                                key={k}
                                type="button"
                                onClick={() => setPreferredCoalKey(k)}
                                style={{
                                  padding: '2px 6px',
                                  borderRadius: 6,
                                  border: picked ? '1.5px solid #fbbf24' : '1px solid rgba(255,255,255,0.28)',
                                  background: picked ? 'rgba(251,191,36,0.24)' : 'rgba(0,0,0,0.35)',
                                  color: '#fef3c7',
                                  cursor: 'pointer',
                                  fontSize: 10.5,
                                }}
                              >
                                {LOCATION_BY_ID[c.locationId]?.name ?? c.locationId} ({c.available})
                              </button>
                            );
                          })}
                        </div>
                      );
                    })()}
                    {opt.check.ironPlan?.hasChoice && opt.check.ironPlan.candidates && (() => {
                      const activeKey = `${opt.check.ironPlan.worksSources[0]?.locationId}:${opt.check.ironPlan.worksSources[0]?.slotIndex}`;
                      return (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                          <strong>Iron:</strong>
                          {opt.check.ironPlan.candidates.map((c) => {
                            const k = `${c.locationId}:${c.slotIndex}`;
                            const picked = k === activeKey;
                            return (
                              <button
                                key={k}
                                type="button"
                                onClick={() => setPreferredIronKey(k)}
                                style={{
                                  padding: '2px 6px',
                                  borderRadius: 6,
                                  border: picked ? '1.5px solid #fb923c' : '1px solid rgba(255,255,255,0.28)',
                                  background: picked ? 'rgba(251,146,60,0.24)' : 'rgba(0,0,0,0.35)',
                                  color: '#ffedd5',
                                  cursor: 'pointer',
                                  fontSize: 10.5,
                                }}
                              >
                                {LOCATION_BY_ID[c.locationId]?.name ?? c.locationId} ({c.available})
                              </button>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                )}

                {canBuild ? (
                  <button
                    type="button"
                    className="bb-parchment-cta is-build"
                    onClick={() =>
                      onCommitAction({
                        type: 'build',
                        playerId: activePlayer.id,
                        cardId: opt.cardToUse.id,
                        locationId: radialBuildCityId,
                        slotIndex: opt.slotIndex,
                        industryType: opt.industry,
                        ...(parsedCoalPref ? { coalSources: parsedCoalPref } : {}),
                        ...(parsedIronPref ? { ironSources: parsedIronPref } : {}),
                      })
                    }
                  >
                    Build (£{opt.check.totalCost}
                    {opt.cardToUse.id !== selectedCard.id ? ` · ${shortCardBannerTitle(opt.cardToUse)}` : ''})
                  </button>
                ) : (
                  <div className="bb-rc-blocked-reason">
                    {(opt.check.reason ?? 'Cannot build here').toUpperCase()}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
