import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  BatteryCharging,
  Check,
  Hammer,
  Lock,
  Pickaxe,
  Sparkles,
} from 'lucide-react';
import type { SetupChoreographyResult } from '../../hub/useSetupChoreography';
import { MINERAL_INFO, MINERAL_ORDER } from './data';
import { MechIllustrationSvg, MineralGemSvg, MineralPricePlaque } from './DrillerArt';
import { getCargoCap, getMineralSellPrice, hasPermanent } from './engine';
import { useIsPhone } from '../../hub/useViewport';
import type { DrillerPlayer, DrillersState } from './types';

const FLOOR_DEPTH_LABEL = ['0 m', '-120 m', '-260 m', '-440 m', '-650 m', '-900 m', '-1200 m'];

export interface MineBoardViewProps {
  state: DrillersState;
  viewerPlayer: DrillerPlayer;
  isOps: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (dir: 'up' | 'down') => void;
  onDrillCorridor: (floorLevel: number, corridorId: string) => void;
  onBreakBarrier: (floorLevel: number) => void;
  onMineMineral: (floorLevel: number, mineralIndex: number) => void;
  setupAnim?: Pick<SetupChoreographyResult, 'waveClass' | 'itemStyle'>;
}

export const MineBoardView: React.FC<MineBoardViewProps> = ({
  state,
  viewerPlayer,
  isOps,
  canMoveUp,
  canMoveDown,
  onMove,
  onDrillCorridor,
  onBreakBarrier,
  onMineMineral,
  setupAnim,
}) => {
  const isPhone = useIsPhone();
  const activePlayer = state.players[state.activePlayerIndex];
  const sellBonus = hasPermanent(viewerPlayer, 'sell-bonus-1') ? 1 : 0;
  const cargoCap = getCargoCap(viewerPlayer);
  const hasCargoSpace = viewerPlayer.cargo.length < cargoCap;

  const renderShaftCell = (level: number, revealed: boolean) => {
    const mechsHere = state.players.filter((p) => p.floor === level);
    const isHere = viewerPlayer.floor === level;
    const canStepHereUp = canMoveUp && viewerPlayer.floor - 1 === level;
    const canStepHereDown = canMoveDown && viewerPlayer.floor + 1 === level;

    return (
      <div
        className={`dr-shaft-cell ${isHere ? 'is-viewer-here' : ''} ${
          canStepHereUp || canStepHereDown ? 'is-step-target' : ''
        } ${!revealed ? 'is-sealed' : ''}`}
        onClick={
          canStepHereUp
            ? () => onMove('up')
            : canStepHereDown
            ? () => onMove('down')
            : undefined
        }
        role={canStepHereUp || canStepHereDown ? 'button' : undefined}
        tabIndex={canStepHereUp || canStepHereDown ? 0 : undefined}
        title={
          canStepHereUp
            ? `Click to Ascend to Floor ${level} (1 Move)`
            : canStepHereDown
            ? `Click to Descend to Floor ${level} (1 Move)`
            : undefined
        }
      >
        <div className="dr-shaft-rails" aria-hidden="true" />
        <div className="dr-depth-plate">
          <strong>{level === 0 ? 'SURF' : `F${level}`}</strong>
          <span>{FLOOR_DEPTH_LABEL[level]}</span>
        </div>

        <div className="dr-shaft-mechs">
          {mechsHere.map((p, mechIdx) => (
            <div
              key={p.id}
              className={`dr-shaft-mech-fig ${p.id === activePlayer.id ? 'is-active-turn' : ''} ${
                setupAnim ? setupAnim.waveClass('mine', 'drop') : ''
              }`}
              style={{
                ...setupAnim?.itemStyle('mine', mechIdx, 90),
                ['--mech-color' as string]: p.color,
              }}
              title={`${p.name} (${p.floor === 0 ? 'Surface' : `Floor ${p.floor}`})`}
            >
              <MechIllustrationSvg mechId={p.mechId} isCorpBot={p.isCorpBot} size={38} />
              <span className="dr-shaft-mech-tag">{p.name}</span>
            </div>
          ))}
        </div>

        {canStepHereUp && (
          <div className="dr-shaft-step-badge">
            <ArrowUp size={12} /> Ascend
          </div>
        )}
        {canStepHereDown && (
          <div className="dr-shaft-step-badge">
            <ArrowDown size={12} /> Descend
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={`dr-mine-board ${setupAnim ? setupAnim.waveClass('board', 'slide') : ''}`}>
      {/* === SURFACE HEADFRAME & MARKET EXCHANGE (FLOOR 0) === */}
      <div className={`dr-strata-row dr-strata-surface ${viewerPlayer.floor === 0 ? 'is-active-floor' : ''}`}>
        {renderShaftCell(0, true)}

        <div className="dr-surface-deck">
          {/* Illustrated Surface Mining Headframe Backdrop */}
          <svg
            viewBox="0 0 600 92"
            preserveAspectRatio="none"
            className="dr-surface-sky-svg"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="dr-twilight" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1b314a" />
                <stop offset="65%" stopColor="#354252" />
                <stop offset="100%" stopColor="#5b4331" />
              </linearGradient>
            </defs>
            <rect width="600" height="92" fill="url(#dr-twilight)" />
            {/* Distant mesas */}
            <polygon points="0,92 0,68 70,56 145,70 240,58 340,72 460,52 540,66 600,56 600,92" fill="#231c18" opacity="0.65" />
            {/* Steel headframe derrick tower */}
            <path d="M510,92 L525,20 L542,20 L558,92 M518,52 L550,52 M522,36 L546,36 M514,72 L554,72" stroke="#b48a56" strokeWidth="2.4" fill="none" opacity="0.5" />
            <circle cx="534" cy="20" r="8" fill="none" stroke="#fbbf24" strokeWidth="2" opacity="0.55" />
          </svg>

          <div className="dr-surface-foreground">
            <div className="dr-surface-title-row">
              <div>
                <h2 className="dr-surface-title">SURFACE OPERATIONS &amp; ORE EXCHANGE</h2>
                <p className="dr-surface-sub">
                  End Operations here to refill Fuel, recharge all Drones, sell Ore, buy Upgrades &amp; Repair.
                </p>
              </div>
              <div className="dr-elevator-pad">
                <button
                  type="button"
                  className="dr-elev-btn"
                  disabled={!canMoveUp}
                  onClick={() => onMove('up')}
                  title="Move 1 Floor Up (1 Move)"
                >
                  <ArrowUp size={14} /> Up
                </button>
                <button
                  type="button"
                  className="dr-elev-btn"
                  disabled={!canMoveDown}
                  onClick={() => onMove('down')}
                  title="Move 1 Floor Down (1 Move)"
                >
                  <ArrowDown size={14} /> Down
                </button>
              </div>
            </div>

            <div className="dr-price-plaques">
              {MINERAL_ORDER.map((m) => (
                <MineralPricePlaque
                  key={m}
                  mineral={m}
                  price={getMineralSellPrice(viewerPlayer, m)}
                  filledCount={viewerPlayer.market?.[m] ?? 0}
                  bonusCredits={sellBonus}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* === UNDERGROUND STRATA FLOORS 1..6 === */}
      {state.floors.map((floor) => {
        const isHere = viewerPlayer.floor === floor.level;
        const canBreakThisBarrier =
          isOps &&
          !floor.revealed &&
          floor.barrier !== null &&
          !floor.barrier.broken &&
          viewerPlayer.floor === floor.level - 1 &&
          state.pool.drills >= floor.barrier.drillCost;

        return (
          <div
            key={floor.level}
            className={`dr-strata-row dr-strata-level-${floor.level} ${
              isHere ? 'is-active-floor' : ''
            } ${!floor.revealed ? 'is-sealed-floor' : ''}`}
          >
            {renderShaftCell(floor.level, floor.revealed)}

            {!floor.revealed && floor.barrier ? (
              <div
                className={`dr-barrier-chamber ${setupAnim ? setupAnim.waveClass('mine', 'slide') : ''}`}
                style={setupAnim?.itemStyle('mine', floor.level, 80)}
              >
                <div className="dr-hazard-trim" aria-hidden="true" />
                <div className="dr-barrier-content">
                  <div className="dr-barrier-emblem">
                    <Lock size={20} />
                  </div>
                  <div className="dr-barrier-text">
                    <div className="dr-barrier-heading">
                      <strong>{floor.barrier.name}</strong>
                      <span className="dr-floor-name-muted">→ Floor {floor.level}: {floor.name}</span>
                      <span className="dr-vp-medallion">+{floor.barrier.vp} VP</span>
                      {floor.barrier.hasBattery && (
                        <span className="dr-battery-pill" title="Grants 1 Battery Progress Tile (required for Advanced Shop)">
                          <BatteryCharging size={11} /> Battery
                        </span>
                      )}
                      {floor.barrier.expandsAdvancedShop && (
                        <span className="dr-shop-unlock-pill">
                          <Sparkles size={11} /> Unlocks +2 Advanced Shop Slots
                        </span>
                      )}
                    </div>
                    <p>{floor.barrier.revealText}</p>
                  </div>
                  <button
                    type="button"
                    className={`dr-break-btn ${canBreakThisBarrier ? 'ready' : ''}`}
                    disabled={!canBreakThisBarrier}
                    title={
                      viewerPlayer.floor !== floor.level - 1
                        ? `Stand on Floor ${floor.level - 1} to drill this Barrier`
                        : `Requires ${floor.barrier.drillCost} Drills`
                    }
                    onClick={() => onBreakBarrier(floor.level)}
                  >
                    <Hammer size={14} /> Break Barrier
                    <span className="dr-btn-cost-badge">{floor.barrier.drillCost} Drill</span>
                  </button>
                  {isPhone && !canBreakThisBarrier && (
                    <span className="dr-phone-lock">
                      {viewerPlayer.floor !== floor.level - 1
                        ? `Stand on Floor ${floor.level - 1} to break`
                        : `Needs ${floor.barrier.drillCost} Drills`}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="dr-cavern-chamber">
                <div className="dr-cavern-header">
                  <div className="dr-cavern-title-group">
                    <strong>{floor.name}</strong>
                    {isHere && <span className="dr-here-badge">YOUR MECH IS HERE</span>}
                  </div>
                  <div className="dr-vein-tray">
                    <span className="dr-vein-label">Loose Ore:</span>
                    {floor.minerals.length === 0 ? (
                      <span className="dr-vein-empty">Depleted — drill corridors to expose veins</span>
                    ) : (
                      floor.minerals.map((m, idx) => {
                        const canMine = isOps && isHere && state.pool.drills >= 1 && hasCargoSpace;
                        return (
                          <button
                            key={`${m}-${idx}`}
                            type="button"
                            disabled={!canMine}
                            className={`dr-ore-token ${canMine ? 'is-mineable' : ''} ${
                              setupAnim ? setupAnim.waveClass('mine', 'drop') : ''
                            }`}
                            style={{
                              ...setupAnim?.itemStyle('mine', idx, 70),
                              ['--gem-color' as string]: MINERAL_INFO[m].color,
                            }}
                            title={
                              canMine
                                ? `Extract ${MINERAL_INFO[m].name} into Storage (1 Drill)`
                                : !hasCargoSpace && isOps && isHere
                                ? `Storage full (${viewerPlayer.cargo.length}/${cargoCap}) — sell Ore first`
                                : `${MINERAL_INFO[m].name} (next market slot: ${getMineralSellPrice(viewerPlayer, m)} Cr)`
                            }
                            onClick={() => onMineMineral(floor.level, idx)}
                          >
                            <MineralGemSvg mineral={m} size={17} />
                            <span>{MINERAL_INFO[m].name}</span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* 3 Excavatable Corridor Tiles */}
                <div className="dr-corridor-grid">
                  {floor.corridors.map((c, corrIdx) => {
                    const canDrill =
                      isOps && isHere && !c.excavated && state.pool.drills >= c.drillCost;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        disabled={!canDrill}
                        className={`dr-corridor-plaque ${c.excavated ? 'is-excavated' : ''} ${
                          canDrill ? 'is-drillable' : ''
                        } ${setupAnim ? setupAnim.waveClass('mine', 'deal') : ''}`}
                        style={setupAnim?.itemStyle('mine', corrIdx, 75)}
                        onClick={() => onDrillCorridor(floor.level, c.id)}
                      >
                        <div className="dr-corridor-head">
                          <span className="dr-corridor-name">{c.name}</span>
                          <div className="dr-corridor-head-badges">
                            {c.hasBattery && (
                              <span
                                className="dr-battery-mini"
                                title="Progress Tile includes 1 Battery (for Advanced Shop)"
                              >
                                <BatteryCharging size={10} />
                              </span>
                            )}
                            <span className="dr-vp-medallion">+{c.vp} VP</span>
                          </div>
                        </div>
                        {c.excavated ? (
                          <div className="dr-corridor-cleared">
                            <Check size={12} /> Tunnel Excavated
                          </div>
                        ) : (
                          <div className="dr-corridor-foot">
                            <span className="dr-corridor-cost">
                              <Pickaxe size={11} /> {c.drillCost}
                            </span>
                            <span className="dr-corridor-spawns" title="Minerals spawned onto this floor when drilled">
                              {c.spawnsMinerals.map((m, i) => (
                                <MineralGemSvg key={`${m}-${i}`} mineral={m} size={15} />
                              ))}
                            </span>
                            <span className="dr-corridor-bonuses">
                              {c.bonusCredits && <em className="b-cr">+{c.bonusCredits}Cr</em>}
                              {c.bonusFuel && <em className="b-fuel">+{c.bonusFuel}F</em>}
                              {c.bonusRepair && <em className="b-rep">+Rep</em>}
                              {c.bonusDraw && <em className="b-draw">+Draw</em>}
                            </span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
