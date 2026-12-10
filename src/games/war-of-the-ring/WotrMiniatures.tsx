import React, { useMemo } from 'react';
import {
  Crosshair,
  Crown,
  Flame,
  MapPin,
  Shield,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { CHARACTER_SHEET_URL } from './cardsData';
import { COMPANIONS, MINIONS, NATION_META, REGION_BY_ID } from './mapData';
import type {
  ArmyStack,
  CompanionId,
  FpNationId,
  MinionId,
  NationId,
  RegionDef,
  RegionState,
  Side,
  WotrState,
} from './types';
import { spriteBgStyle } from './WotrCardArt';
import { WOTR_CUTOUT_ASSETS } from './wotrCutoutAssets';
import {
  getArmyCombatStrength,
  getArmyLeadership,
  getArmyUnitCount,
} from './wotrEngine';

export interface MiniatureFigureItem {
  key: string;
  kind: 'regular' | 'elite' | 'leader' | 'nazgul' | 'companion' | 'minion';
  side: Side;
  nation?: NationId;
  label: string;
  sublabel: string;
  spriteUrl?: string;
  charKind?: 'companion' | 'minion';
  charId?: CompanionId | MinionId;
  status: 'alive' | 'casualty' | 'downgraded';
}

function buildMiniatureList(
  stack: ArmyStack,
  afterStack?: ArmyStack | null,
  revealCasualties = false
): MiniatureFigureItem[] {
  const items: MiniatureFigureItem[] = [];

  // Count remaining after-battle units per nation so we can animate exact casualties & elite downgrades!
  const afterUnitsByNation: Record<string, { regular: number; elite: number }> = {};
  if (afterStack) {
    for (const ug of afterStack.units) {
      afterUnitsByNation[ug.nation] = {
        regular: ug.regular,
        elite: ug.elite,
      };
    }
  }

  // 1. Elites first (frontline heavy hitters)
  for (const ug of stack.units) {
    const meta = NATION_META[ug.nation];
    const afterU = afterUnitsByNation[ug.nation] ?? { regular: 0, elite: 0 };
    const survivingElites = afterStack ? Math.min(ug.elite, afterU.elite) : ug.elite;
    const lostElites = ug.elite - survivingElites;
    // Extra regulars created by elite downgrade
    const gainedRegs = afterStack ? Math.max(0, afterU.regular - ug.regular) : 0;
    const downgradedElites = Math.min(lostElites, gainedRegs);

    for (let i = 0; i < ug.elite; i++) {
      let status: MiniatureFigureItem['status'] = 'alive';
      if (revealCasualties && afterStack !== undefined) {
        if (i >= survivingElites) {
          const lossIdx = i - survivingElites;
          status = lossIdx < downgradedElites ? 'downgraded' : 'casualty';
        }
      }
      items.push({
        key: `elite-${ug.nation}-${i}`,
        kind: 'elite',
        side: stack.side,
        nation: ug.nation,
        label: `${meta.short} Elite`,
        sublabel: status === 'downgraded' ? '→ REG' : 'ELT',
        spriteUrl:
          stack.side === 'fp'
            ? WOTR_CUTOUT_ASSETS.units.fpElite
            : WOTR_CUTOUT_ASSETS.units.shadowElite,
        status,
      });
    }
  }

  // 2. Regulars
  for (const ug of stack.units) {
    const meta = NATION_META[ug.nation];
    const afterU = afterUnitsByNation[ug.nation] ?? { regular: 0, elite: 0 };
    const survivingRegs = afterStack ? Math.min(ug.regular, afterU.regular) : ug.regular;

    for (let i = 0; i < ug.regular; i++) {
      const status: MiniatureFigureItem['status'] =
        revealCasualties && afterStack !== undefined && i >= survivingRegs
          ? 'casualty'
          : 'alive';
      items.push({
        key: `reg-${ug.nation}-${i}`,
        kind: 'regular',
        side: stack.side,
        nation: ug.nation,
        label: `${meta.short} Regular`,
        sublabel: 'REG',
        spriteUrl:
          stack.side === 'fp'
            ? WOTR_CUTOUT_ASSETS.units.fpRegular
            : WOTR_CUTOUT_ASSETS.units.shadowRegular,
        status,
      });
    }
  }

  // 3. Free Peoples Leaders
  for (const [natKey, count] of Object.entries(stack.leaders)) {
    const nat = natKey as FpNationId;
    const cnt = count ?? 0;
    const afterCnt = afterStack ? afterStack.leaders[nat] ?? 0 : cnt;
    const meta = NATION_META[nat];
    for (let i = 0; i < cnt; i++) {
      items.push({
        key: `ldr-${nat}-${i}`,
        kind: 'leader',
        side: 'fp',
        nation: nat,
        label: `${meta.short} Leader`,
        sublabel: 'LDR',
        spriteUrl: WOTR_CUTOUT_ASSETS.units.fpLeader,
        status:
          revealCasualties && afterStack !== undefined && i >= afterCnt
            ? 'casualty'
            : 'alive',
      });
    }
  }

  // 4. Shadow Nazgûl
  const afterNazgul = afterStack ? afterStack.nazgul : stack.nazgul;
  for (let i = 0; i < stack.nazgul; i++) {
    items.push({
      key: `naz-${i}`,
      kind: 'nazgul',
      side: 'shadow',
      nation: 'sauron',
      label: 'Winged Nazgûl',
      sublabel: 'NAZ',
      spriteUrl: WOTR_CUTOUT_ASSETS.units.nazgul,
      status:
        revealCasualties && afterStack !== undefined && i >= afterNazgul
          ? 'casualty'
          : 'alive',
    });
  }

  // 5. Companions
  for (const cid of stack.companions) {
    const c = COMPANIONS[cid];
    items.push({
      key: `comp-${cid}`,
      kind: 'companion',
      side: 'fp',
      label: c.name,
      sublabel: `L${c.level} • ★${c.leadership}`,
      charKind: 'companion',
      charId: cid,
      status: 'alive',
    });
  }

  // 6. Minions
  for (const mid of stack.minions) {
    const m = MINIONS[mid];
    items.push({
      key: `min-${mid}`,
      kind: 'minion',
      side: 'shadow',
      nation: mid === 'saruman' ? 'isengard' : 'sauron',
      label: m.name,
      sublabel: `★${m.leadership}`,
      charKind: 'minion',
      charId: mid,
      status: 'alive',
    });
  }

  return items;
}

export const ArmyMiniatureFormation: React.FC<{
  stack: ArmyStack;
  afterStack?: ArmyStack | null;
  revealCasualties?: boolean;
  facing?: 'left' | 'right';
  size?: 'sm' | 'md' | 'lg';
  onInspectCharacter?: (kind: 'companion' | 'minion', id: CompanionId | MinionId) => void;
}> = ({
  stack,
  afterStack,
  revealCasualties = false,
  facing = 'right',
  size = 'md',
  onInspectCharacter,
}) => {
  const figures = useMemo(
    () => buildMiniatureList(stack, afterStack, revealCasualties),
    [stack, afterStack, revealCasualties]
  );

  if (figures.length === 0) {
    return (
      <div className="wotr-mini-empty">No army units remaining</div>
    );
  }

  return (
    <div className={`wotr-mini-formation size-${size} facing-${facing}`}>
      {figures.map((fig) => {
        const nationMeta = fig.nation ? NATION_META[fig.nation] : null;
        const rimColor =
          nationMeta?.color ?? (fig.side === 'fp' ? '#60a5fa' : '#f87171');
        const isHero = fig.kind === 'companion' || fig.kind === 'minion';
        const heroSpriteIdx =
          fig.charKind === 'companion' && fig.charId
            ? COMPANIONS[fig.charId as CompanionId].spriteIndex
            : fig.charKind === 'minion' && fig.charId
            ? MINIONS[fig.charId as MinionId].spriteIndex
            : 20;

        const inner = (
          <>
            <div
              className="wotr-mini-pedestal"
              style={
                {
                  '--mini-rim': rimColor,
                } as React.CSSProperties
              }
            >
              {isHero ? (
                <div
                  className="wotr-mini-hero-bust"
                  style={spriteBgStyle(CHARACTER_SHEET_URL, heroSpriteIdx)}
                />
              ) : (
                <img
                  src={fig.spriteUrl}
                  alt={fig.label}
                  className={`wotr-mini-img kind-${fig.kind}`}
                  draggable={false}
                />
              )}
              {nationMeta && !isHero && (
                <img
                  src={nationMeta.tokenImg}
                  alt={nationMeta.short}
                  className="wotr-mini-nation-pip"
                  draggable={false}
                />
              )}
              {fig.status === 'casualty' && (
                <span className="wotr-mini-status-overlay is-casualty" aria-label="Casualty">
                  ✕
                </span>
              )}
              {fig.status === 'downgraded' && (
                <span className="wotr-mini-status-overlay is-downgraded" aria-label="Downgraded to Regular">
                  ↓
                </span>
              )}
            </div>
            <span className="wotr-mini-tag" style={{ borderColor: `${rimColor}66` }}>
              {isHero ? fig.label.split(' ')[0] : fig.sublabel}
            </span>
          </>
        );

        if (isHero && onInspectCharacter && fig.charKind && fig.charId) {
          return (
            <button
              key={fig.key}
              type="button"
              className={`wotr-mini-fig is-hero is-clickable status-${fig.status} side-${fig.side}`}
              onClick={() => onInspectCharacter(fig.charKind!, fig.charId!)}
              title={`Inspect ${fig.label} (${fig.sublabel})`}
            >
              {inner}
            </button>
          );
        }

        return (
          <div
            key={fig.key}
            className={`wotr-mini-fig kind-${fig.kind} status-${fig.status} side-${fig.side}`}
            title={`${fig.label}${fig.status === 'casualty' ? ' — Eliminated!' : fig.status === 'downgraded' ? ' — Downgraded to Regular' : ''}`}
          >
            {inner}
          </div>
        );
      })}
    </div>
  );
};

export interface RegionMiniaturesPopupProps {
  state: WotrState;
  regionDef: RegionDef;
  regionState: RegionState;
  onSelectRegion: (rid: string) => void;
  onFocusRegion: (rid: string) => void;
  onInspectCharacter: (kind: 'companion' | 'minion' | 'ring_bearers', id?: CompanionId | MinionId) => void;
  onClose: () => void;
}

export const RegionMiniaturesPopup: React.FC<RegionMiniaturesPopupProps> = ({
  state,
  regionDef,
  regionState,
  onSelectRegion,
  onFocusRegion,
  onInspectCharacter,
  onClose,
}) => {
  const nationMeta = regionDef.nation ? NATION_META[regionDef.nation] : null;
  const politics = regionDef.nation ? state.politics[regionDef.nation] : null;
  const reserves = regionDef.nation ? state.reserves[regionDef.nation] : null;
  const sarumanInPlay = state.minions.saruman.status === 'on_map';

  const isFellowshipHere =
    state.fellowship.regionId === regionDef.id &&
    (state.fellowship.mordorStep === null || state.fellowship.mordorStep === 0);

  const isCaptured =
    Boolean(regionDef.nativeSide && regionState.control && regionState.control !== regionDef.nativeSide);

  const defenseRule = (() => {
    if (regionState.besiegedArmy) {
      return 'Stronghold Under Siege: Besieged defenders hit on 5+ (max 5 units); attackers need 6+ and must downgrade 1 Elite per extra round.';
    }
    if (regionDef.settlement === 'stronghold') {
      return 'Stronghold: Defenders may withdraw inside walls (max 5 units). Attackers need 6+ to hit during siege.';
    }
    if (regionDef.settlement === 'fortification') {
      return 'Fortification: Attacker needs 6+ to hit during Combat Round 1.';
    }
    if (regionDef.settlement === 'city') {
      return 'City: Defending controller forces attackers to hit on 6+ in Combat Round 1.';
    }
    return 'Open Terrain: Standard combat hits on 5+ (stacking limit 10 units).';
  })();

  const musterStatus = (() => {
    if (!regionDef.settlement || regionDef.settlement === 'fortification' || !regionDef.nation || !politics) {
      return { ok: false, text: 'No Muster Settlement' };
    }
    if (regionState.besiegedArmy) {
      return { ok: false, text: 'Blocked (Besieged)' };
    }
    if (regionState.control !== politics.side) {
      return { ok: false, text: 'Blocked (Enemy Held)' };
    }
    if (politics.step > 0) {
      return { ok: false, text: `Needs At War (Step ${politics.step})` };
    }
    if (getArmyUnitCount(regionState.army) >= 10) {
      return { ok: false, text: 'Stack Full (10/10)' };
    }
    const unitScope =
      regionDef.settlement === 'stronghold' || regionDef.settlement === 'city'
        ? 'Regular, Elite, Leader'
        : 'Regular / Leader';
    return { ok: true, text: `Muster Ready (${unitScope})` };
  })();

  const hasFieldArmy = Boolean(regionState.army && getArmyUnitCount(regionState.army) > 0);
  const hasBesiegedArmy = Boolean(
    regionState.besiegedArmy && getArmyUnitCount(regionState.besiegedArmy) > 0
  );
  const hasLonePieces =
    regionState.freeCompanions.length > 0 ||
    regionState.loneNazgul > 0 ||
    regionState.loneMinions.length > 0;
  const hasAnyMiniature = hasFieldArmy || hasBesiegedArmy || hasLonePieces || isFellowshipHere;

  const renderArmyStatsRow = (army: ArmyStack, isBesieged: boolean) => {
    const totalUnits = getArmyUnitCount(army);
    const totalRegs = army.units.reduce((s, u) => s + u.regular, 0);
    const totalElites = army.units.reduce((s, u) => s + u.elite, 0);
    const totalLeaders =
      army.side === 'fp'
        ? Object.values(army.leaders).reduce((s, c) => s + (c ?? 0), 0)
        : army.nazgul;
    const combatDice = getArmyCombatStrength(army);
    const leadership = getArmyLeadership(army, sarumanInPlay);
    const stackCap = isBesieged ? 5 : 10;

    return (
      <div className="wotr-region-stats-grid">
        <div className="wotr-region-stat-cell">
          <span className="wotr-stat-k">UNITS</span>
          <strong className="wotr-stat-v">
            {totalUnits}/{stackCap}
          </strong>
          <span className="wotr-stat-sub">
            {totalRegs}R • {totalElites}E
          </span>
        </div>
        <div className="wotr-region-stat-cell">
          <span className="wotr-stat-k">COMBAT DICE</span>
          <strong className="wotr-stat-v" style={{ color: '#fde68a' }}>
            {combatDice}d6
          </strong>
          <span className="wotr-stat-sub">max 5 dice</span>
        </div>
        <div className="wotr-region-stat-cell">
          <span className="wotr-stat-k">LEADERSHIP</span>
          <strong className="wotr-stat-v" style={{ color: '#93c5fd' }}>
            {leadership}
          </strong>
          <span className="wotr-stat-sub">
            {army.side === 'fp' ? `${totalLeaders} Ldr` : `${totalLeaders} Naz`}
          </span>
        </div>
        <div className="wotr-region-stat-cell">
          <span className="wotr-stat-k">NATIONS</span>
          <strong className="wotr-stat-v" style={{ fontSize: 11 }}>
            {army.units.map((u) => NATION_META[u.nation].short).join(' + ')}
          </strong>
          <span className="wotr-stat-sub">
            {army.side === 'fp' ? 'Free Peoples' : 'Shadow'}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div
      className="wotr-region-popup"
      role="dialog"
      aria-label={`Region Inspector: ${regionDef.name}`}
    >
      {/* Header */}
      <div className="wotr-region-popup-head">
        <div className="wotr-region-popup-title-wrap">
          {nationMeta ? (
            <img
              src={nationMeta.tokenImg}
              alt={nationMeta.name}
              className="wotr-region-nation-crest"
              draggable={false}
            />
          ) : (
            <span className="wotr-region-wild-crest">
              <MapPin size={16} />
            </span>
          )}
          <div style={{ minWidth: 0 }}>
            <div className="wotr-region-popup-name">{regionDef.name}</div>
            <div className="wotr-region-popup-sub">
              <span>{nationMeta ? nationMeta.name : 'Wild / Neutral Territory'}</span>
              {regionDef.settlement && (
                <>
                  <span>•</span>
                  <span className="wotr-region-settlement-tag">
                    {regionDef.settlement.toUpperCase()}
                    {regionDef.vp > 0 ? ` (${regionDef.vp} VP)` : ''}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
          <button
            type="button"
            className="wotr-dock-collapse-btn"
            onClick={() => onFocusRegion(regionDef.id)}
            title="Center & zoom camera on this region"
            aria-label="Zoom to region"
          >
            <Crosshair size={13} />
          </button>
          <button
            type="button"
            className="wotr-dock-collapse-btn"
            onClick={onClose}
            title="Close region popup (Esc)"
            aria-label="Close region popup"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Territory State Pills */}
      <div className="wotr-region-state-pills">
        {regionState.control ? (
          <span
            className={`wotr-region-pill ${
              regionState.control === 'fp' ? 'is-fp' : 'is-shadow'
            }`}
          >
            <Shield size={11} />
            {regionState.control === 'fp' ? 'Free Peoples Held' : 'Shadow Held'}
            {isCaptured ? ' (CAPTURED)' : ''}
          </span>
        ) : (
          <span className="wotr-region-pill is-neutral">Unclaimed Wildland</span>
        )}

        {politics && (
          <span
            className={`wotr-region-pill ${
              politics.step === 0
                ? 'is-war'
                : politics.active
                ? 'is-active-pol'
                : 'is-neutral'
            }`}
          >
            <Crown size={11} />
            {politics.step === 0
              ? 'AT WAR'
              : `Step ${politics.step} • ${politics.active ? 'Active' : 'Passive'}`}
          </span>
        )}

        <span
          className={`wotr-region-pill ${musterStatus.ok ? 'is-muster-ok' : 'is-neutral'}`}
        >
          {musterStatus.text}
        </span>
      </div>

      {/* Defense & Nation Reserves Summary */}
      <div className="wotr-region-rule-note">
        <Shield size={12} style={{ flexShrink: 0, marginTop: 1, color: '#f5d68a' }} />
        <span>{defenseRule}</span>
      </div>

      {reserves && nationMeta && (
        <div className="wotr-region-reserves-strip">
          <span style={{ color: '#94a3b8' }}>{nationMeta.name} Reinforcements:</span>
          <span>
            <strong>{reserves.regular}</strong> Reg • <strong>{reserves.elite}</strong> Elite
            {reserves.leader > 0 ? (
              <>
                {' '}
                • <strong>{reserves.leader}</strong>{' '}
                {nationMeta.side === 'fp' ? 'Ldr' : 'Naz'}
              </>
            ) : null}
          </span>
        </div>
      )}

      {/* Miniatures Diorama Stage */}
      <div className="wotr-region-minis-stage">
        <div className="wotr-region-section-label">
          <Swords size={12} /> MINIATURES ON THIS LAND
        </div>

        {!hasAnyMiniature && (
          <div className="wotr-region-empty-stage">
            No armies, heroes, or Nazgûl currently occupy {regionDef.name}.
          </div>
        )}

        {hasFieldArmy && regionState.army && (
          <div
            className={`wotr-region-army-box is-${regionState.army.side}`}
          >
            <div className="wotr-region-army-header">
              <span>
                {regionState.army.side === 'fp' ? '🛡️ Free Peoples' : '🔥 Shadow'}{' '}
                {hasBesiegedArmy ? 'Besieging Field Army' : 'Field Army'}
              </span>
              <span style={{ fontSize: 10.5, opacity: 0.85 }}>
                {getArmyUnitCount(regionState.army)} unit
                {getArmyUnitCount(regionState.army) === 1 ? '' : 's'}
              </span>
            </div>
            <ArmyMiniatureFormation
              stack={regionState.army}
              size="md"
              facing={regionState.army.side === 'fp' ? 'right' : 'left'}
              onInspectCharacter={(kind, id) => onInspectCharacter(kind, id)}
            />
            {renderArmyStatsRow(regionState.army, false)}
          </div>
        )}

        {hasBesiegedArmy && regionState.besiegedArmy && (
          <div className="wotr-region-army-box is-besieged">
            <div className="wotr-region-army-header">
              <span>🏰 Besieged Stronghold Garrison</span>
              <span style={{ fontSize: 10.5, color: '#fde68a' }}>
                {getArmyUnitCount(regionState.besiegedArmy)}/5 inside walls
              </span>
            </div>
            <ArmyMiniatureFormation
              stack={regionState.besiegedArmy}
              size="md"
              facing="left"
              onInspectCharacter={(kind, id) => onInspectCharacter(kind, id)}
            />
            {renderArmyStatsRow(regionState.besiegedArmy, true)}
          </div>
        )}

        {hasLonePieces && (
          <div className="wotr-region-army-box is-lone">
            <div className="wotr-region-army-header">
              <span>
                <Users size={11} style={{ verticalAlign: -2, marginRight: 4 }} />
                Independent Heroes &amp; Winged Nazgûl
              </span>
            </div>
            <div className="wotr-mini-formation size-sm">
              {regionState.freeCompanions.map((cid) => {
                const c = COMPANIONS[cid];
                return (
                  <button
                    key={`lone-c-${cid}`}
                    type="button"
                    className="wotr-mini-fig is-hero is-clickable side-fp"
                    onClick={() => onInspectCharacter('companion', cid)}
                    title={`Inspect ${c.name} (Level ${c.level}, Leadership ${c.leadership})`}
                  >
                    <div
                      className="wotr-mini-pedestal"
                      style={{ '--mini-rim': '#60a5fa' } as React.CSSProperties}
                    >
                      <div
                        className="wotr-mini-hero-bust"
                        style={spriteBgStyle(CHARACTER_SHEET_URL, c.spriteIndex)}
                      />
                    </div>
                    <span className="wotr-mini-tag">{c.name.split(' ')[0]}</span>
                  </button>
                );
              })}

              {Array.from({ length: regionState.loneNazgul }).map((_, idx) => (
                <div
                  key={`lone-naz-${idx}`}
                  className="wotr-mini-fig kind-nazgul side-shadow"
                  title="Lone Winged Nazgûl (Leadership 1)"
                >
                  <div
                    className="wotr-mini-pedestal"
                    style={{ '--mini-rim': '#ef4444' } as React.CSSProperties}
                  >
                    <img
                      src={WOTR_CUTOUT_ASSETS.units.nazgul}
                      alt="Winged Nazgûl"
                      className="wotr-mini-img kind-nazgul"
                      draggable={false}
                    />
                  </div>
                  <span className="wotr-mini-tag">NAZ</span>
                </div>
              ))}

              {regionState.loneMinions.map((mid) => {
                const m = MINIONS[mid];
                return (
                  <button
                    key={`lone-m-${mid}`}
                    type="button"
                    className="wotr-mini-fig is-hero is-clickable side-shadow"
                    onClick={() => onInspectCharacter('minion', mid)}
                    title={`Inspect ${m.name} (Leadership ${m.leadership})`}
                  >
                    <div
                      className="wotr-mini-pedestal"
                      style={{ '--mini-rim': '#f87171' } as React.CSSProperties}
                    >
                      <div
                        className="wotr-mini-hero-bust"
                        style={spriteBgStyle(CHARACTER_SHEET_URL, m.spriteIndex)}
                      />
                    </div>
                    <span className="wotr-mini-tag">{m.name.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {isFellowshipHere && (
          <button
            type="button"
            className="wotr-region-fellowship-card"
            onClick={() => onInspectCharacter('ring_bearers')}
            title="Inspect The Ring-bearers (Frodo & Samwise)"
          >
            <img
              src={WOTR_CUTOUT_ASSETS.tokens.fellowship}
              alt="Fellowship"
              className="wotr-region-fellowship-img"
              draggable={false}
            />
            <div style={{ textAlign: 'left', flex: 1 }}>
              <div style={{ fontWeight: 800, color: '#fde68a', fontSize: 12 }}>
                💍 The Fellowship of the Ring
              </div>
              <div style={{ fontSize: 10.5, color: '#cbd5e1' }}>
                {state.fellowship.revealed
                  ? 'REVEALED'
                  : `Hidden • Progress +${state.fellowship.progress}`}{' '}
                • Guide: <strong>{COMPANIONS[state.fellowship.guideId].name}</strong> •
                Corruption {state.fellowship.corruption}/12
              </div>
            </div>
          </button>
        )}
      </div>

      {/* Adjacent Passable Neighbors */}
      <div className="wotr-region-neighbors">
        <div className="wotr-region-section-label">
          <Flame size={11} /> PASSABLE BORDERS ({regionDef.neighbors.length})
        </div>
        <div className="wotr-neighbor-chips">
          {regionDef.neighbors.map((nid) => {
            const nDef = REGION_BY_ID[nid];
            const nReg = state.regions[nid];
            if (!nDef || !nReg) return null;
            const nUnits = getArmyUnitCount(nReg.army);
            return (
              <button
                key={nid}
                type="button"
                className={`wotr-neighbor-chip ${
                  nUnits > 0
                    ? nReg.army?.side === 'fp'
                      ? 'has-fp'
                      : 'has-shadow'
                    : ''
                }`}
                onClick={() => onSelectRegion(nid)}
                title={`Inspect ${nDef.name}`}
              >
                <span>{nDef.name}</span>
                {nUnits > 0 && (
                  <span className="wotr-neighbor-count">
                    {nUnits}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
