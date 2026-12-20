import React from 'react';
import { BookOpen, X } from 'lucide-react';
import { useIsTouch } from '../../hub/useViewport';
import {
  getHothUnitMiniImage,
  HOTH_BADGE_IMG,
  HOTH_DIE_FACE_IMG,
  HOTH_MEDAL_IMG,
  HOTH_STRUCT_IMG,
  HOTH_TERRAIN_IMG,
} from './hothAssets';
import {
  UNIT_STATS,
  attacksRemaining,
  legalTargets,
  sectionsOf,
  type Badge,
  type DieFace,
  type FieldStructure,
  type FieldUnit,
  type HothState,
  type Side,
  type TerrainKind,
  type UnitKind,
} from './hothEngine';

interface UnitHelpMeta {
  side: Side;
  hitBy: DieFace[];
  hitNote: string;
  moveSummary: string;
  traits: string[];
}

export const UNIT_HELP_META: Record<UnitKind, UnitHelpMeta> = {
  snowtrooper: {
    side: 'empire',
    hitBy: ['infantry', 'blast'],
    hitNote: 'Hit by Infantry or Blast',
    moveSummary: 'Move 1 + Attack  /  Move 2 (no attack)',
    traits: ['Standard Infantry'],
  },
  echo: {
    side: 'rebel',
    hitBy: ['infantry', 'blast'],
    hitNote: 'Hit by Infantry or Blast',
    moveSummary: 'Move 1 + Attack  /  Move 2 (no attack)',
    traits: ['Standard Infantry'],
  },
  atat: {
    side: 'empire',
    hitBy: ['vehicle', 'blast'],
    hitNote: 'Vehicle/Blast hit — must confirm with a Blast!',
    moveSummary: 'Move 1 + Attack',
    traits: ['Ignores Retreats', 'Cannot enter Ridges'],
  },
  probe: {
    side: 'empire',
    hitBy: ['blast'],
    hitNote: 'Destroyed only by Blast',
    moveSummary: 'Move up to 2 + Attack',
    traits: [],
  },
  speeder: {
    side: 'rebel',
    hitBy: ['vehicle', 'blast'],
    hitNote: 'Hit by Vehicle or Blast',
    moveSummary: 'Move up to 3 + Attack',
    traits: ['Flying (crosses Crevasses)'],
  },
  artillery: {
    side: 'rebel',
    hitBy: ['blast'],
    hitNote: 'Destroyed only by Blast',
    moveSummary: 'Stationary (0 Move) + Long-Range Fire',
    traits: ['Ignores Retreats'],
  },
};

export const BADGE_HELP: Record<Badge, { title: string; rule: string }> = {
  elite: {
    title: 'Elite Unit',
    rule: 'Infantry may move 2 hexes and still attack.',
  },
  scout: {
    title: 'Scout Spotter',
    rule: 'While on a Ridge with LOS to a target, grants +1 attack die to other friendly units firing at that target.',
  },
  shock: {
    title: 'Shock Troopers',
    rule: 'After eliminating or forcing a retreat in close combat (range 1), may advance into the vacated hex.',
  },
  eweb: {
    title: 'E-Web Heavy Blaster',
    rule: 'If this unit did not move this turn, reroll all misses on its attack.',
  },
};

interface TerrainHelpDetail {
  title: string;
  movement?: string;
  attack?: string;
  protection?: string;
  los?: string;
  special?: string;
}

export const TERRAIN_HELP_DETAILS: Record<TerrainKind, TerrainHelpDetail> = {
  open: {
    title: 'Open Snowfield',
    movement: 'No movement restrictions.',
    protection: 'No combat cover modifiers.',
    los: 'Clear line of sight.',
  },
  ridge: {
    title: 'Ice Ridge',
    movement: 'AT-AT walkers cannot move onto ridges.',
    protection: 'Attackers not on a ridge roll -1 attack die vs targets on a ridge.',
    los: 'Blocks line of sight.',
    special: 'Units on ridges see each other unless blocked by another ridge unit or serac.',
  },
  rocks: {
    title: 'Rocky Outcrop',
    movement: 'Entering unit must stop immediately.',
    attack: 'Cannot attack on the turn it enters.',
    protection: 'Attackers roll -2 dice (vehicles) or -1 die (other units).',
    los: 'Blocks line of sight.',
  },
  building: {
    title: 'Echo Base Bunker',
    movement: 'Entering unit must stop immediately.',
    attack: 'Cannot attack on entry turn. Vehicles attacking from here roll -2 dice.',
    protection: 'Attackers roll -2 dice (vehicles) or -1 die (other units).',
    los: 'Blocks line of sight.',
  },
  wreckage: {
    title: 'Downed Wreckage',
    movement: 'Entering unit must stop immediately.',
    attack: 'Cannot attack on entry turn. Vehicles attacking from here roll -2 dice.',
    protection: 'Attackers roll -2 dice (vehicles) or -1 die (other units).',
    los: 'Blocks line of sight.',
  },
  trench: {
    title: 'Rebel Trench',
    protection: 'Attackers roll -1 die vs infantry in trenches. Infantry ignore 1 retreat flag.',
    los: 'Clear line of sight.',
  },
  crevasse: {
    title: 'Glacial Crevasse',
    movement: 'Impassable except for flying units (Snowspeeders).',
    los: 'Does not block line of sight.',
  },
  serac: {
    title: 'Ice Serac',
    movement: 'Impassable to all units.',
    los: 'Always blocks line of sight.',
  },
};

export interface HothHelpCardProps {
  state: HothState;
  unit: FieldUnit | null;
  structure: FieldStructure | null;
  terrain: TerrainKind | null;
  hexCoords: { col: number; row: number } | null;
  previewKind: UnitKind | null;
  isPinned: boolean;
  onSelectPreviewKind: (kind: UnitKind) => void;
  onClearPin: () => void;
  onOpenCharts: (tab: 'units' | 'terrain') => void;
}

const QUICK_UNIT_ORDER: UnitKind[] = ['atat', 'snowtrooper', 'probe', 'echo', 'speeder', 'artillery'];

export const HothHelpCard: React.FC<HothHelpCardProps> = ({
  state,
  unit,
  structure,
  terrain,
  hexCoords,
  previewKind,
  isPinned,
  onSelectPreviewKind,
  onClearPin,
  onOpenCharts,
}) => {
  const isTouch = useIsTouch();
  const effectiveKind = unit?.kind ?? previewKind;
  const stats = effectiveKind ? UNIT_STATS[effectiveKind] : null;
  const meta = effectiveKind ? UNIT_HELP_META[effectiveKind] : null;
  const displaySide: Side | null = unit?.side ?? meta?.side ?? null;
  const displayFigures = unit?.figures ?? stats?.figures ?? 1;
  const medalVal = unit ? unit.medalValue : stats?.medalValue ?? 0;
  const dynamicTraits = meta
    ? [
        ...meta.traits,
        ...(medalVal === 0 ? ['Worth 0 Medals'] : []),
        ...(unit && stats && stats.medalValue === 0 && medalVal > 0
          ? [`Mission Target: ${medalVal} Medals`]
          : []),
      ]
    : [];

  const isOrdered = Boolean(unit && state.orderedIds.includes(unit.id));
  const hasMoved = Boolean(unit && state.moved[unit.id]);
  const isDesperate = Boolean(unit && state.desperateId === unit.id);
  const carryingOfficer = Boolean(unit && state.officerCarrier === unit.id);
  const shotsLeft = unit && isOrdered ? attacksRemaining(state, unit.id) : null;
  const hasBattleTarget =
    unit && isOrdered && state.phase === 'battle'
      ? legalTargets(state, unit.id).length > 0
      : false;

  const terrainDetail = terrain ? TERRAIN_HELP_DETAILS[terrain] : null;
  const sections = hexCoords ? sectionsOf(hexCoords.col, hexCoords.row) : [];
  const sectionLabel =
    sections.length > 1
      ? `${sections.map((s) => s.toUpperCase()).join(' / ')} BORDER`
      : sections[0]
      ? `${sections[0].toUpperCase()} FLANK`
      : null;

  return (
    <div className="hoth-help-card">
      <div className="hoth-help-header">
        <div className="hoth-help-eyebrow">
          <span>{effectiveKind ? 'UNIT HELP CARD' : structure ? 'STRUCTURE HELP' : terrain ? 'TERRAIN HELP' : 'TACTICAL HELP CARD'}</span>
          {isPinned && <span className="hoth-help-pin-badge">PINNED</span>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <button
            type="button"
            className="hoth-help-mini-btn"
            onClick={() => onOpenCharts(effectiveKind ? 'units' : 'terrain')}
            title="Open official reference charts"
          >
            <BookOpen size={11} /> Charts
          </button>
          {isPinned && (
            <button
              type="button"
              className="hoth-help-mini-btn"
              onClick={onClearPin}
              title="Unpin inspector"
              aria-label="Unpin inspector"
            >
              <X size={11} />
            </button>
          )}
        </div>
      </div>

      {/* UNIT REFERENCE CARD */}
      {stats && meta && displaySide ? (
        <div className="hoth-help-body">
          <div className="hoth-help-unit-top">
            <div className={`hoth-help-unit-thumb is-${displaySide}`}>
              <img
                src={getHothUnitMiniImage(stats.kind, displayFigures)}
                alt={stats.name}
                draggable={false}
              />
            </div>
            <div className="hoth-help-unit-title-wrap">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <strong className={`hoth-help-unit-name is-${displaySide}`}>{stats.name}</strong>
                <span className="hoth-help-class-pill">{stats.unitClass}</span>
              </div>
              <div className="hoth-help-metrics-row">
                <span className="hoth-help-metric">
                  <strong>{displayFigures}</strong>/{stats.figures} {stats.figures === 1 ? 'Fig' : 'Figs'}
                </span>
                <span className="hoth-help-metric">
                  {medalVal > 0 ? (
                    <>
                      <img src={HOTH_MEDAL_IMG} alt="Medal" style={{ width: 12, height: 12 }} />
                      {medalVal} Medal{medalVal > 1 ? 's' : ''}
                    </>
                  ) : (
                    '0 Medals'
                  )}
                </span>
                {sectionLabel && <span className="hoth-help-metric is-sector">{sectionLabel}</span>}
              </div>

              {/* Live status chips when inspecting a board unit */}
              {unit && (
                <div className="hoth-help-status-row">
                  {isOrdered && <span className="hoth-status-chip is-gold">ORDERED</span>}
                  {hasMoved && <span className="hoth-status-chip is-ice">MOVED</span>}
                  {shotsLeft !== null && state.phase === 'battle' && (
                    <span className={`hoth-status-chip ${shotsLeft > 0 && hasBattleTarget ? 'is-red' : 'is-dim'}`}>
                      {shotsLeft <= 0
                        ? 'EXHAUSTED'
                        : hasBattleTarget
                        ? `${shotsLeft} SHOT${shotsLeft > 1 ? 'S' : ''} LEFT`
                        : 'NO TARGETS'}
                    </span>
                  )}
                  {isDesperate && <span className="hoth-status-chip is-gold">+2 DICE (DESPERATE)</span>}
                  {unit.pinned && <span className="hoth-status-chip is-red">PINNED</span>}
                  {carryingOfficer && <span className="hoth-status-chip is-gold">★ OFFICER</span>}
                </div>
              )}
            </div>
          </div>

          {/* Attack Dice by Range Hex Chain (mirrors official ref_units card) */}
          <div className="hoth-help-section">
            <div className="hoth-help-label">ATTACK DICE BY RANGE</div>
            <div className="hoth-range-strip">
              {stats.dice.slice(1).map((diceCount, idx) => {
                const range = idx + 1;
                return (
                  <div key={range} className={`hoth-range-hex is-r${range}`}>
                    <span className="hoth-range-dist">R{range}</span>
                    <strong className="hoth-range-val">{diceCount}</strong>
                    <span className="hoth-range-unit">{diceCount === 1 ? 'die' : 'dice'}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Movement + Hit Vulnerability Row */}
          <div className="hoth-help-two-col">
            <div className="hoth-help-box">
              <div className="hoth-help-label">HIT BY</div>
              <div className="hoth-hit-icons">
                {meta.hitBy.map((face) => (
                  <img
                    key={face}
                    src={HOTH_DIE_FACE_IMG[face]}
                    alt={face}
                    className="hoth-help-die-img"
                  />
                ))}
              </div>
              <div className="hoth-help-sub">{meta.hitNote}</div>
            </div>

            <div className="hoth-help-box">
              <div className="hoth-help-label">MOVEMENT</div>
              <div className="hoth-help-move-val">
                {unit?.badge === 'elite' && stats.unitClass === 'infantry'
                  ? 'Move 2 + Attack (Elite!)'
                  : meta.moveSummary}
              </div>
              {dynamicTraits.length > 0 && (
                <div className="hoth-help-traits">
                  {dynamicTraits.map((t) => (
                    <span key={t} className="hoth-trait-chip">{t}</span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Special Unit Badge Callout */}
          {unit?.badge && (
            <div className="hoth-help-badge-box">
              <img src={HOTH_BADGE_IMG[unit.badge]} alt={unit.badge} className="hoth-help-badge-img" />
              <div>
                <strong style={{ color: '#fde68a', fontSize: 11.5 }}>{BADGE_HELP[unit.badge].title}:</strong>{' '}
                <span style={{ color: '#e2e8f0', fontSize: 11.5 }}>{BADGE_HELP[unit.badge].rule}</span>
              </div>
            </div>
          )}

          {/* Terrain underneath this unit (if on a board hex) */}
          {terrain && terrainDetail && (
            <div className="hoth-help-terrain-inline">
              {HOTH_TERRAIN_IMG[terrain] && (
                <img src={HOTH_TERRAIN_IMG[terrain]} alt={terrainDetail.title} className="hoth-help-terrain-img" />
              )}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: '#7dd3fc' }}>
                  HEX TERRAIN: {terrainDetail.title.toUpperCase()}
                </div>
                <div className="hoth-help-terrain-lines">
                  {terrainDetail.protection && <span>• {terrainDetail.protection}</span>}
                  {terrainDetail.attack && <span>• {terrainDetail.attack}</span>}
                  {terrainDetail.movement && terrain !== 'open' && <span>• {terrainDetail.movement}</span>}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : structure ? (
        /* STRUCTURE HELP CARD */
        <div className="hoth-help-body">
          <div className="hoth-help-unit-top">
            <div className="hoth-help-unit-thumb is-rebel">
              <img src={HOTH_STRUCT_IMG[structure.kind]} alt={structure.kind} draggable={false} />
            </div>
            <div className="hoth-help-unit-title-wrap">
              <strong className="hoth-help-unit-name is-rebel">
                {structure.kind === 'ion' ? 'Echo Base Ion Cannon' : 'Shield Generator'}
              </strong>
              <div className="hoth-help-sub" style={{ marginTop: 3 }}>
                Destroyed by a single <strong>Blast</strong> hit. Cannot move or retreat.
              </div>
              {sectionLabel && <span className="hoth-help-metric is-sector" style={{ marginTop: 4 }}>{sectionLabel}</span>}
            </div>
          </div>
          {terrain && terrainDetail && terrain !== 'open' && (
            <div className="hoth-help-terrain-inline">
              {HOTH_TERRAIN_IMG[terrain] && (
                <img src={HOTH_TERRAIN_IMG[terrain]} alt={terrainDetail.title} className="hoth-help-terrain-img" />
              )}
              <div className="hoth-help-terrain-lines">
                <strong style={{ color: '#7dd3fc' }}>{terrainDetail.title}:</strong> {terrainDetail.protection ?? terrainDetail.movement}
              </div>
            </div>
          )}
        </div>
      ) : terrain && terrainDetail ? (
        /* TERRAIN-ONLY HELP CARD */
        <div className="hoth-help-body">
          <div className="hoth-help-unit-top">
            {HOTH_TERRAIN_IMG[terrain] && (
              <img src={HOTH_TERRAIN_IMG[terrain]} alt={terrainDetail.title} className="hoth-help-terrain-lg" />
            )}
            <div className="hoth-help-unit-title-wrap">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <strong style={{ color: '#bae6fd', fontSize: 14 }}>{terrainDetail.title}</strong>
                {sectionLabel && <span className="hoth-help-metric is-sector">{sectionLabel}</span>}
              </div>
              <div className="hoth-help-terrain-bullets">
                {terrainDetail.movement && <div><strong>Movement:</strong> {terrainDetail.movement}</div>}
                {terrainDetail.attack && <div><strong>Attack:</strong> {terrainDetail.attack}</div>}
                {terrainDetail.protection && <div><strong>Protection:</strong> {terrainDetail.protection}</div>}
                {terrainDetail.los && <div><strong>Line of Sight:</strong> {terrainDetail.los}</div>}
                {terrainDetail.special && <div><strong>Special:</strong> {terrainDetail.special}</div>}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* DEFAULT IDLE PROMPT */
        <div className="hoth-help-idle">
          {isTouch ? 'Tap' : 'Click'} any miniature or hex on the board to view its full <strong>Help Card</strong> (attack dice by range, hit dice, movement &amp; terrain cover).
        </div>
      )}

      {/* Quick Unit Type Reference Switcher */}
      <div className="hoth-help-quickbar" aria-label="Quick unit reference">
        {QUICK_UNIT_ORDER.map((kind) => {
          const st = UNIT_STATS[kind];
          const sd = UNIT_HELP_META[kind].side;
          const active = effectiveKind === kind;
          return (
            <button
              key={kind}
              type="button"
              className={`hoth-help-quick-btn is-${sd}${active ? ' is-active' : ''}`}
              onClick={() => onSelectPreviewKind(kind)}
              title={`Inspect ${st.name} Help Card`}
            >
              <img src={getHothUnitMiniImage(kind, st.figures)} alt={st.name} draggable={false} />
              <span>{st.short}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
