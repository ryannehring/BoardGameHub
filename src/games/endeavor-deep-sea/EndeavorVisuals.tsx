import React, { useEffect, useState } from 'react';
import { BookOpen, RefreshCw, X, ZoomIn } from 'lucide-react';
import {
  DISC_ART,
  DIVE_BACK_ART,
  IMPACT_ART,
  PLAYER_BOARD_ART,
  SCENARIO_ART,
  SCORESHEET_ART,
  SUB_ART,
  journalArt,
  specialistArt,
  zoneArt,
} from './assets';
import {
  FACTION_META,
  FIELD_META,
  journalById,
  rewardText,
  scenarioById,
  specialistById,
  zoneById,
} from './data';
import type {
  EndeavorState,
  FactionId,
  JournalDef,
  OwnedSpecialist,
  PlacedZone,
  SpecialistDef,
} from './types';

export interface ZoomSpec {
  title: string;
  subtitle?: string;
  image: string;
  altImage?: string;
  altLabel?: string;
  rules?: string[];
  gallery?: { id: string; label: string; image: string; subtitle?: string }[];
}

export const ZoomReaderModal: React.FC<{
  item: ZoomSpec | null;
  onClose: () => void;
}> = ({ item, onClose }) => {
  const [flipped, setFlipped] = useState(false);
  const [showRules, setShowRules] = useState(true);
  const [activeTab, setActiveTab] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    setFlipped(false);
    setShowRules(Boolean(item.rules && item.rules.length > 0));
    setActiveTab(item.gallery?.[0]?.id ?? null);
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  const currentGallery = item.gallery?.find((g) => g.id === activeTab);
  const img = currentGallery ? currentGallery.image : flipped && item.altImage ? item.altImage : item.image;
  const title = currentGallery ? currentGallery.label : item.title;
  const subtitle = currentGallery ? currentGallery.subtitle : item.subtitle;

  return (
    <div className="eds-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="eds-modal-card" onClick={(e) => e.stopPropagation()}>
        <header className="eds-modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <div className="eds-modal-actions">
            {item.altImage && !item.gallery ? (
              <button type="button" className="eds-btn eds-btn-sm" onClick={() => setFlipped((v) => !v)}>
                <RefreshCw size={13} /> {flipped ? 'Show Junior Side' : (item.altLabel ?? 'Show Senior Side')}
              </button>
            ) : null}
            {item.rules && item.rules.length > 0 && !item.gallery ? (
              <button type="button" className="eds-btn eds-btn-sm" onClick={() => setShowRules((v) => !v)}>
                <BookOpen size={13} /> {showRules ? 'Art Only' : 'Show Details'}
              </button>
            ) : null}
            <button type="button" className="eds-modal-close" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>
        </header>

        {item.gallery ? (
          <div className="eds-modal-tabs">
            {item.gallery.map((g) => (
              <button
                key={g.id}
                type="button"
                className={activeTab === g.id ? 'eds-tab is-on' : 'eds-tab'}
                onClick={() => setActiveTab(g.id)}
              >
                {g.label}
              </button>
            ))}
          </div>
        ) : null}

        <div className={`eds-modal-body ${item.rules && showRules && !item.gallery ? 'has-rules' : ''}`}>
          <div className="eds-modal-img-wrap">
            <img src={img} alt={title} className="eds-modal-img" />
          </div>
          {item.rules && showRules && !item.gallery ? (
            <div className="eds-modal-rules">
              <h4>Card &amp; Zone Details</h4>
              <ul>
                {item.rules.map((r, idx) => (
                  <li key={idx}>{r}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export function specialistZoom(def: SpecialistDef, senior: boolean, faction?: FactionId): ZoomSpec {
  const jrText = [
    `Junior (${def.juniorName}):`,
    def.juniorRewards.length ? `Immediate: ${def.juniorRewards.map(rewardText).join(', ')}` : 'Immediate: None',
    def.juniorActions.length
      ? `Actions: ${def.juniorActions.map((a) => (a.copySpecialist ? 'Copy another Specialist' : a.promoteOnly ? 'Promote' : a.options.join(' / '))).join(' + ')}`
      : 'Actions: Passive only',
  ];
  const srText = [
    `Senior (${def.seniorName}):`,
    def.seniorRewards.length ? `On Promotion: ${def.seniorRewards.map(rewardText).join(', ')}` : 'On Promotion: None',
    def.seniorScoreText
      ? `Endgame Scoring: ${def.seniorScoreText}`
      : def.seniorActions.length
        ? `Actions: ${def.seniorActions.map((a) => a.options.join(' / ')).join(' + ')}`
        : 'Actions: Passive only',
  ];
  return {
    title: senior ? def.seniorName : def.juniorName,
    subtitle: def.tier === 0 ? 'Team Leader (Always Senior)' : `Tier ${def.tier} Specialist`,
    image: specialistArt(def.id, senior, faction),
    altImage: def.tier > 0 ? specialistArt(def.id, !senior, faction) : undefined,
    altLabel: senior ? 'Show Junior Side' : 'Show Senior Side',
    rules: [...jrText, ...srText],
  };
}

export function journalZoom(def: JournalDef): ZoomSpec {
  const rules: string[] = [
    `Research Cost: ${def.cost} · Fields: ${def.fields.map((f) => FIELD_META[f].name).join(', ')}`,
  ];
  if (def.vp > 0) rules.push(`Endgame Score: ${def.vp} VP`);
  if (def.youRewards.length) rules.push(`You gain: ${def.youRewards.map(rewardText).join(', ')}`);
  if (def.otherRewards.length) rules.push(`All other players gain: ${def.otherRewards.map(rewardText).join(', ')}`);
  if (def.actionSlots?.length) {
    rules.push(`Permanent Action Circles: ${def.actionSlots.length}× (${def.summary})`);
  }
  return {
    title: def.title,
    subtitle: def.anchor ? 'Anchor Journal' : 'Research Journal',
    image: journalArt(def.id),
    rules,
  };
}

export function zoneZoom(placed: PlacedZone): ZoomSpec {
  const def = zoneById(placed.zoneId);
  const rules: string[] = [
    `Depth ${def.depth} · Column ${'ABCDE'[placed.col]}`,
    `Discovery Bonus: ${def.discoveryBonus.map(rewardText).join(', ') || 'None'}`,
    `Arrival Bonus: ${def.arrivalBonus.map(rewardText).join(', ') || 'None'}`,
  ];
  if (def.diveCount) {
    rules.push(
      `Dive Site: ${placed.diveTokens.length}/${def.diveCount} tokens remaining${def.diveBonus?.length ? ` (Bonus: ${def.diveBonus.map(rewardText).join(', ')})` : ''}`
    );
  }
  if (def.sonarTracks.length) {
    rules.push(
      `Sonar Tracks: ${def.sonarTracks.map((t) => `${t.spaces.length} spaces`).join(', ')}`
    );
  }
  if (def.conserveSites.length) {
    rules.push(
      `Conservation Sites: ${def.conserveSites.map((c) => `Cost ${c.cost} (${c.rewards.map(rewardText).join(', ') || (c.discover ? `Discover D${c.discover[0]}-${c.discover[1]}` : 'Link')})`).join(' · ')}`
    );
  }
  if (def.journalSites.length) {
    rules.push(`Journal Sites: ${def.journalSites.map((j) => FIELD_META[j.field].name).join(', ')}`);
  }
  if (def.specialRule) rules.push(`Special Rule: ${def.specialRule}`);
  return {
    title: def.name,
    subtitle: `Ocean Zone · Depth ${def.depth}`,
    image: zoneArt(def.id),
    rules,
  };
}

export function referenceGalleryZoom(scenarioId: EndeavorState['scenarioId'], faction: FactionId): ZoomSpec {
  const sc = scenarioById(scenarioId);
  return {
    title: sc.name,
    image: SCENARIO_ART[scenarioId],
    gallery: [
      { id: 'mission', label: `Mission ${sc.number} Sheet`, image: SCENARIO_ART[scenarioId], subtitle: sc.subtitle },
      { id: 'board', label: `${FACTION_META[faction].name} Mat`, image: PLAYER_BOARD_ART[faction], subtitle: 'Attribute tracks, brackets (0/2/4/7/10 VP), Vessels at ING 2 & 7' },
      { id: 'scoresheet', label: 'Score Pad', image: SCORESHEET_ART, subtitle: 'Final scoring categories' },
      { id: 'm1', label: 'Mission 1', image: SCENARIO_ART['mission-1'], subtitle: 'The Call of the Ocean' },
      { id: 'm2', label: 'Mission 2', image: SCENARIO_ART['mission-2'], subtitle: 'Maps and Charts' },
      { id: 'm3', label: 'Mission 3', image: SCENARIO_ART['mission-3'], subtitle: 'The Oceanic Journal' },
    ],
  };
}

export const SpecialistCardTile: React.FC<{
  defId: string;
  senior?: boolean;
  occupied?: boolean;
  faction?: FactionId;
  supplyCount?: number;
  selectable?: boolean;
  highlightLabel?: string;
  onClick?: () => void;
  onZoom: (spec: ZoomSpec) => void;
}> = ({
  defId,
  senior = false,
  occupied = false,
  faction,
  supplyCount,
  selectable,
  highlightLabel,
  onClick,
  onZoom,
}) => {
  const def = specialistById(defId);
  const src = specialistArt(defId, senior, faction);
  const name = senior ? def.seniorName : def.juniorName;

  return (
    <div
      className={`eds-spec ${selectable ? 'is-pickable' : ''} ${occupied ? 'is-used' : ''} ${senior ? 'is-senior' : ''}`}
      onClick={selectable && onClick ? onClick : undefined}
      role={selectable ? 'button' : undefined}
      tabIndex={selectable ? 0 : undefined}
      onKeyDown={
        selectable && onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      title={name}
    >
      <img src={src} alt={name} className="eds-spec-img" loading="lazy" />
      {supplyCount != null ? <span className="eds-spec-count">×{supplyCount}</span> : null}
      {occupied && faction ? (
        <img src={DISC_ART[faction]} alt="Activated" className="eds-spec-disc" title="Activated (disc placed)" />
      ) : null}
      {highlightLabel ? <span className="eds-spec-action-tag">{highlightLabel}</span> : null}
      <button
        type="button"
        className="eds-zoom-fab"
        aria-label={`Inspect ${name}`}
        title={`Expand ${name}`}
        onClick={(e) => {
          e.stopPropagation();
          onZoom(specialistZoom(def, senior, faction));
        }}
      >
        <ZoomIn size={12} />
      </button>
    </div>
  );
};

export const JournalCardTile: React.FC<{
  journalId: string;
  usedSlots?: boolean[];
  faction?: FactionId;
  selectable?: boolean;
  onClick?: () => void;
  onSlotClick?: (slotIndex: number) => void;
  onZoom: (spec: ZoomSpec) => void;
}> = ({ journalId, usedSlots, faction, selectable, onClick, onSlotClick, onZoom }) => {
  const def = journalById(journalId);
  return (
    <div
      className={`eds-jcard ${selectable ? 'is-pickable' : ''}`}
      onClick={selectable && onClick ? onClick : undefined}
      role={selectable ? 'button' : undefined}
      tabIndex={selectable ? 0 : undefined}
    >
      <div className="eds-jcard-img-wrap">
        <img src={journalArt(journalId)} alt={def.title} loading="lazy" />
        <button
          type="button"
          className="eds-zoom-fab"
          aria-label={`Inspect ${def.title}`}
          onClick={(e) => {
            e.stopPropagation();
            onZoom(journalZoom(def));
          }}
        >
          <ZoomIn size={12} />
        </button>
      </div>
      <div className="eds-jcard-foot">
        <strong>{def.title}</strong>
        <small>{def.summary}</small>
        {usedSlots && def.actionSlots && def.actionSlots.length > 0 ? (
          <div className="eds-jcard-slots">
            {def.actionSlots.map((_, idx) => {
              const used = usedSlots[idx];
              return (
                <button
                  key={idx}
                  type="button"
                  className={`eds-btn eds-btn-xs ${used ? 'is-used' : ''}`}
                  disabled={used || !onSlotClick}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSlotClick?.(idx);
                  }}
                >
                  {used && faction ? (
                    <img src={DISC_ART[faction]} alt="Used" className="eds-tiny-tok" />
                  ) : null}
                  {used ? 'Used' : `Use Slot ${idx + 1}`}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
};

export const OceanZoneTile: React.FC<{
  state: EndeavorState;
  placed: PlacedZone;
  selected: boolean;
  highlightTravel?: boolean;
  highlightLaunch?: boolean;
  onSelect: () => void;
  onZoom: (spec: ZoomSpec) => void;
}> = ({ state, placed, selected, highlightTravel, highlightLaunch, onSelect, onZoom }) => {
  const def = zoneById(placed.zoneId);
  const vesselsHere = state.players.flatMap((p) =>
    p.vessels.filter((v) => v.zoneId === placed.zoneId).map((v) => ({ vessel: v, player: p }))
  );
  const discEntries = Object.entries(placed.discs);
  const openSonar = def.sonarTracks.reduce(
    (s, t) => s + (t.spaces.some((sp) => placed.discs[sp.id] === undefined) ? 1 : 0),
    0
  );
  const openConserve = def.conserveSites.filter((c) => placed.discs[c.id] === undefined).length;
  const openJournal = def.journalSites.filter((j) => placed.discs[j.id] === undefined).length;

  return (
    <div
      className={[
        'eds-zone',
        `depth-${placed.depth}`,
        selected ? 'is-selected' : '',
        highlightTravel || highlightLaunch ? 'is-target' : '',
      ].join(' ')}
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
    >
      <img src={zoneArt(placed.zoneId)} alt={def.name} className="eds-zone-img" loading="lazy" />
      <div className="eds-zone-scrim" />

      <div className="eds-zone-top">
        <span className="eds-zone-name">{def.name}</span>
        <button
          type="button"
          className="eds-zoom-fab"
          aria-label={`Inspect ${def.name}`}
          title={`Expand ${def.name}`}
          onClick={(e) => {
            e.stopPropagation();
            onZoom(zoneZoom(placed));
          }}
        >
          <ZoomIn size={11} />
        </button>
      </div>

      {/* Vessels docked in this zone */}
      {vesselsHere.length > 0 ? (
        <div className="eds-zone-vessels">
          {vesselsHere.map(({ vessel, player }) => (
            <img
              key={vessel.id}
              src={SUB_ART[player.faction]}
              alt={`${player.name} vessel`}
              className="eds-sub-tok"
              title={`${player.name}'s Submersible`}
            />
          ))}
        </div>
      ) : null}

      {/* Bottom status badges: dive tokens, discs placed, open actions */}
      <div className="eds-zone-bottom">
        {placed.diveTokens.length > 0 ? (
          <span className="eds-zone-pill is-dive" title={`${placed.diveTokens.length} Dive Tokens left`}>
            <img src={DIVE_BACK_ART} alt="Dive" className="eds-tiny-tok" />
            {placed.diveTokens.length}
          </span>
        ) : null}
        {openSonar > 0 ? <span className="eds-zone-pill">📡 {openSonar}</span> : null}
        {openConserve > 0 ? <span className="eds-zone-pill">🐢 {openConserve}</span> : null}
        {openJournal > 0 ? <span className="eds-zone-pill">📓 {openJournal}</span> : null}

        {discEntries.length > 0 ? (
          <div className="eds-zone-discs" title={`${discEntries.length} disc(s) placed in this zone`}>
            {discEntries.map(([sid, owner]) => {
              const p = state.players[owner];
              if (!p) return null;
              return <img key={sid} src={DISC_ART[p.faction]} alt={p.name} className="eds-disc-mini" />;
            })}
          </div>
        ) : null}
      </div>

      {highlightTravel ? <span className="eds-zone-cta">Travel Here</span> : null}
      {highlightLaunch ? <span className="eds-zone-cta">Launch Here</span> : null}
    </div>
  );
};

export const ImpactBoardView: React.FC<{
  state: EndeavorState;
  canPick: boolean;
  legalHexIds: string[];
  onPickHex: (hexId: string) => void;
  onZoomMission: () => void;
}> = ({ state, canPick, legalHexIds, onPickHex, onZoomMission }) => {
  const scenario = scenarioById(state.scenarioId);
  const legalSet = new Set(legalHexIds);

  return (
    <div className="eds-impact-wrap">
      <div className="eds-impact-head">
        <div>
          <h4>{scenario.name} — Impact Board</h4>
          <small>Place Impact markers on entry hexes or adjacent to any occupied hex.</small>
        </div>
        <button type="button" className="eds-btn eds-btn-sm" onClick={onZoomMission}>
          <ZoomIn size={13} /> Full Mission Sheet
        </button>
      </div>

      <div className="eds-impact-canvas">
        <svg className="eds-impact-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {scenario.impactHexes.flatMap((h) =>
            h.neighbors
              .filter((nid) => h.id < nid)
              .map((nid) => {
                const other = scenario.impactHexes.find((x) => x.id === nid);
                if (!other) return null;
                return (
                  <line
                    key={`${h.id}-${nid}`}
                    x1={h.x}
                    y1={h.y}
                    x2={other.x}
                    y2={other.y}
                    stroke="rgba(162, 224, 240, 0.28)"
                    strokeWidth="0.6"
                  />
                );
              })
          )}
        </svg>

        {scenario.impactHexes.map((hex) => {
          const owners = state.impactOccupancy[hex.id] ?? [];
          const isLegal = canPick && legalSet.has(hex.id);
          const label = hex.infinite
            ? '∞'
            : hex.rewards.length > 0
              ? hex.rewards.map(rewardText).join(' ')
              : `${hex.vp} VP`;
          return (
            <button
              key={hex.id}
              type="button"
              className={[
                'eds-hex',
                `vp-${hex.vp}`,
                hex.entry ? 'is-entry' : '',
                hex.infinite ? 'is-inf' : '',
                owners.length > 0 ? 'is-filled' : '',
                isLegal ? 'is-legal' : '',
              ].join(' ')}
              style={{ left: `${hex.x}%`, top: `${hex.y}%` }}
              disabled={!isLegal}
              onClick={() => isLegal && onPickHex(hex.id)}
              title={`${hex.vp} VP${hex.entry ? ' (Entry)' : ''}${hex.rewards.length ? ' · ' + hex.rewards.map(rewardText).join(', ') : ''}`}
            >
              {owners.length > 0 ? (
                <div className="eds-hex-markers">
                  {owners.slice(0, 4).map((seat, i) => {
                    const f = state.players[seat]?.faction ?? 'sharks';
                    return <img key={i} src={IMPACT_ART[f]} alt="" className="eds-hex-star" />;
                  })}
                  {owners.length > 4 ? <span>+{owners.length - 4}</span> : null}
                </div>
              ) : (
                <span className="eds-hex-lbl">{label}</span>
              )}
              {hex.vp > 0 && owners.length === 0 ? (
                <span className="eds-hex-vp">{hex.vp}★</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const _unusedVis = { specialistById, journalById, zoneById };
export type { OwnedSpecialist };
