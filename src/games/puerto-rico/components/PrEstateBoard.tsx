import React from 'react';
import { Building2, Crown, Package, Users, X, ZoomIn } from 'lucide-react';
import { BUILDINGS, GOOD_INFO, GOODS_ORDER, PR_ASSETS } from '../data';
import {
  getActiveQuarriesCount,
  getTotalColonists,
  getUsedCitySpaces,
  toggleBuildingColonist,
  toggleIslandColonist,
} from '../puertoRicoEngine';
import { PuertoRicoPlayer, PuertoRicoState } from '../types';
import { GoodBarrelIcon, PRHelpTarget } from '../PuertoRicoHelpCard';
import { PR_CUTOUT_ASSETS } from '../prCutoutAssets';

interface PrEstateBoardProps {
  state: PuertoRicoState;
  player: PuertoRicoPlayer;
  playerIdx: number;
  editable: boolean;
  isModal?: boolean;
  isPhone: boolean;
  tapWord: string;
  onMutate: (fn: (s: PuertoRicoState) => PuertoRicoState) => void;
  onSelectHelpTarget: (target: PRHelpTarget | null) => void;
  onCloseModal?: () => void;
}

export const PrEstateBoard: React.FC<PrEstateBoardProps> = ({
  state,
  player,
  playerIdx,
  editable,
  isModal = false,
  isPhone,
  tapWord,
  onMutate,
  onSelectHelpTarget,
  onCloseModal,
}) => {
  const usedSpaces = getUsedCitySpaces(player);
  const emptyCitySlots = Math.max(0, 12 - usedSpaces);
  const emptyIslandSlots = Math.max(0, 12 - player.island.length);
  const activeQuarries = getActiveQuarriesCount(player);
  const totalCols = getTotalColonists(player);

  return (
    <>
      {/* San Juan Skyline Banner */}
      <div className="pr-city-banner">
        <div className="pr-estate-top">
          <div>
            <div className="pr-estate-title font-display">
              {playerIdx === state.governorIndex && (
                <Crown size={18} color="#fde047" />
              )}
              <span>{player.name}’s Province</span>
              {isModal && (
                <span className="pr-gov-badge">Rival Inspection</span>
              )}
            </div>
            <div className="pr-estate-sub">
              City {usedSpaces}/12 • Island {player.island.length}/12 • Active Quarries:{' '}
              <strong>{activeQuarries}</strong> • Total Colonists:{' '}
              <strong>{totalCols}</strong>
            </div>
          </div>

          <div className="pr-estate-treasury">
            <div className="pr-treasury-chip" title="Doubloons in Treasury">
              <img src={PR_ASSETS.coin1} alt="Doubloons" className="pr-mini-token" />
              <span style={{ color: '#fde047' }}>{player.doubloons}</span>
            </div>
            <div className="pr-treasury-chip" title="Earned Victory Point Chips">
              <img src={PR_ASSETS.vp1} alt="VP" className="pr-mini-token" />
              <span style={{ color: '#fde68a' }}>{player.vpChips} VP</span>
            </div>
            <div
              className={`pr-treasury-chip${
                editable && player.sanJuanColonists > 0 ? ' is-sanjuan-alert' : ''
              }`}
              title="Unplaced Colonists waiting in San Juan"
            >
              <Users size={13} color="#fef08a" />
              <span>{player.sanJuanColonists}</span>
              <span style={{ fontSize: 10, color: '#fde68a', fontWeight: 700 }}>San Juan</span>
            </div>
            {isModal && onCloseModal && (
              <button
                type="button"
                className="pr-help-close"
                onClick={onCloseModal}
                aria-label="Close rival estate modal"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Clickable Goods Barrels Bar */}
        <div className="pr-goods-bar">
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 800,
              color: '#fde68a',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <Package size={12} /> GOODS:
          </span>
          {GOODS_ORDER.map((g) => {
            const count = player.goods[g];
            const info = GOOD_INFO[g];
            return (
              <button
                key={g}
                type="button"
                className="pr-good-pill"
                onClick={() => onSelectHelpTarget({ kind: 'good', good: g })}
                title={`Inspect ${info.name} (Trade value: ${info.tradeValue} ${info.tradeValue === 1 ? 'Doubloon' : 'Doubloons'})`}
                style={{
                  background: count > 0 ? info.bg : 'rgba(11, 19, 30, 0.68)',
                  border: `1px solid ${count > 0 ? info.border : 'rgba(148,163,184,0.22)'}`,
                  color: count > 0 ? info.text : '#64748b',
                }}
              >
                <GoodBarrelIcon good={g} size={14} />
                {info.name}: {count}
              </button>
            );
          })}
        </div>
      </div>

      {/* CITY + ISLAND */}
      <div className="pr-estate-body">
        {/* City Buildings 4x3 */}
        <div>
          <div className="pr-section-head" style={{ marginBottom: 5 }}>
            <span className="pr-section-title">
              <Building2 size={12} />
              {isPhone ? `City (${usedSpaces}/12)` : <>City of San Juan ({usedSpaces}/12 Spaces)</>}
            </span>
            {editable && (
              <span style={{ fontSize: 11, fontWeight: 800, color: '#fde047' }}>
                {isPhone
                  ? 'Tap to add or remove'
                  : `${tapWord} buildings or colonist circles to staff / unstaff`}
              </span>
            )}
          </div>
          <div className="pr-city-grid">
            {player.buildings.map((b) => {
              const def = BUILDINGS[b.buildingId];
              const isLarge = def.citySpaces === 2;
              return (
                <div
                  key={b.uid}
                  className={`pr-built-tile${isLarge ? ' is-large' : ''}${
                    editable ? ' is-mayor-target' : ''
                  }`}
                  onClick={() => {
                    if (!editable) {
                      if (isPhone) onSelectHelpTarget({ kind: 'building', def });
                      return;
                    }
                    const canAdd =
                      player.sanJuanColonists > 0 && b.colonists < def.maxColonists;
                    const delta: 1 | -1 = canAdd ? 1 : b.colonists > 0 ? -1 : 1;
                    onMutate((s) =>
                      toggleBuildingColonist(s, playerIdx, b.uid, delta)
                    );
                  }}
                  title={`${def.name}: ${def.effect}`}
                >
                  {isPhone && editable && (
                    // A real button under the finger; its click bubbles to the tile handler.
                    <button
                      type="button"
                      className="pr-tile-hit"
                      aria-label={`Add or remove a colonist on ${def.name}`}
                    />
                  )}
                  <img src={def.imageUrl} alt={def.name} className="pr-built-bg" />
                  <div
                    style={{
                      position: 'relative',
                      zIndex: 2,
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 4,
                    }}
                  >
                    <strong style={{ fontSize: 11.5, color: '#fffbeb', lineHeight: 1.15 }}>
                      {def.name}
                    </strong>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 800,
                        color: '#fde047',
                        flexShrink: 0,
                      }}
                    >
                      {def.vp} VP
                    </span>
                  </div>
                  <div
                    style={{
                      position: 'relative',
                      zIndex: 2,
                      fontSize: 9.5,
                      color: '#e2e8f0',
                      lineHeight: 1.22,
                    }}
                  >
                    {def.effect.slice(0, isLarge ? 86 : 50)}
                    {def.effect.length > (isLarge ? 86 : 50) ? '…' : ''}
                  </div>
                  <div className="pr-colonist-row">
                    <div className="pr-colonist-pegs">
                      {Array.from({ length: def.maxColonists }).map((_, ci) => {
                        const filled = ci < b.colonists;
                        if (isPhone) {
                          // The whole tile is the tap target on a phone.
                          return (
                            <span
                              key={ci}
                              className={`pr-colonist-peg ${filled ? 'is-filled' : 'is-empty'}`}
                            >
                              {filled ? (
                                <img
                                  src={PR_CUTOUT_ASSETS.colonist}
                                  alt="Colonist"
                                  className="pr-colonist-sprite"
                                  draggable={false}
                                />
                              ) : null}
                            </span>
                          );
                        }
                        return (
                          <button
                            key={ci}
                            type="button"
                            disabled={!editable}
                            aria-label={
                              filled
                                ? `Remove colonist from ${def.name}`
                                : `Assign colonist to ${def.name}`
                            }
                            className={`pr-colonist-peg ${
                              filled ? 'is-filled' : 'is-empty'
                            }${editable ? ' is-interactive' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!editable) return;
                              const delta: 1 | -1 = filled ? -1 : 1;
                              onMutate((s) =>
                                toggleBuildingColonist(s, playerIdx, b.uid, delta)
                              );
                            }}
                          >
                            {filled ? (
                              <img
                                src={PR_CUTOUT_ASSETS.colonist}
                                alt="Colonist"
                                className="pr-colonist-sprite"
                                draggable={false}
                              />
                            ) : (
                              '●'
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      className="pr-inspect-dot"
                      style={{ position: 'static', width: 20, height: 20 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectHelpTarget({ kind: 'building', def });
                      }}
                      aria-label={`Inspect ${def.name}`}
                      title={`Inspect ${def.name}`}
                    >
                      <ZoomIn size={10} />
                    </button>
                  </div>
                </div>
              );
            })}
            {Array.from({ length: emptyCitySlots }).map((_, i) => (
              <div key={`empty_c_${i}`} className="pr-empty-slot">
                City Lot
              </div>
            ))}
          </div>
        </div>

        {/* Island Plantations & Quarries 4x3 */}
        <div>
          <div className="pr-section-head" style={{ marginBottom: 5 }}>
            <span className="pr-section-title" style={{ color: '#86efac' }}>
              {isPhone
                ? `Island (${player.island.length}/12)`
                : <>Island Plantations &amp; Quarries ({player.island.length}/12 Spaces)</>}
            </span>
            {editable && (
              <span style={{ fontSize: 11, fontWeight: 800, color: '#fde047' }}>
                {isPhone ? 'Tap to add or remove' : `${tapWord} tiles to toggle Colonist`}
              </span>
            )}
          </div>
          <div className="pr-island-grid">
            {player.island.map((t) => {
              const tileImg = PR_ASSETS.tiles[t.kind];
              const label = t.kind === 'quarry' ? 'Quarry' : GOOD_INFO[t.kind].name;
              return (
                <div
                  key={t.uid}
                  className={`pr-island-tile${editable ? ' is-mayor-target' : ''}`}
                  title={
                    t.kind === 'quarry'
                      ? 'Quarry: -1 Doubloon when building (if staffed!)'
                      : `${label} Plantation (${t.colonists ? 'Staffed' : 'Unstaffed'})`
                  }
                >
                  <button
                    type="button"
                    className="pr-card-hit-btn"
                    disabled={!editable && !isPhone}
                    onClick={() => {
                      if (!editable) {
                        if (isPhone) {
                          onSelectHelpTarget(
                            t.kind === 'quarry'
                              ? { kind: 'quarry' }
                              : { kind: 'good', good: t.kind }
                          );
                        }
                        return;
                      }
                      onMutate((s) => toggleIslandColonist(s, playerIdx, t.uid));
                    }}
                    aria-label={
                      editable
                        ? `Toggle colonist on ${label}`
                        : `${label} (${t.colonists ? 'Staffed' : 'Unstaffed'})`
                    }
                  >
                    <img
                      src={tileImg}
                      alt={label}
                      style={{ width: '100%', height: 78, objectFit: 'cover', display: 'block' }}
                    />
                    <div className="pr-island-scrim">
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 800,
                          color: '#fff',
                          textShadow: '0 1px 4px #000',
                        }}
                      >
                        {label}
                      </span>
                      <span
                        className={`pr-colonist-peg ${
                          t.colonists > 0 ? 'is-filled' : 'is-empty'
                        }${editable ? ' is-interactive' : ''}`}
                      >
                        {t.colonists > 0 ? (
                          <img
                            src={PR_CUTOUT_ASSETS.colonist}
                            alt="Colonist"
                            className="pr-colonist-sprite"
                            draggable={false}
                          />
                        ) : (
                          '●'
                        )}
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    className="pr-inspect-dot"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectHelpTarget(
                        t.kind === 'quarry'
                          ? { kind: 'quarry' }
                          : { kind: 'good', good: t.kind }
                      );
                    }}
                    aria-label={`Inspect ${label}`}
                    title={`Inspect ${label}`}
                  >
                    <ZoomIn size={10} />
                  </button>
                </div>
              );
            })}
            {Array.from({ length: emptyIslandSlots }).map((_, i) => (
              <div key={`empty_i_${i}`} className="pr-empty-slot">
                Island
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
};
