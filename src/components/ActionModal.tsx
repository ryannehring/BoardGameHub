import React, { useEffect, useState } from 'react';
import { Flame, Sparkles, Wand2, X } from 'lucide-react';
import { getPlayer, invaderMaxHp } from '../engine/coreOps';
import { ALL_POWERS } from '../engine/powers';
import { SPIRITS } from '../engine/spirits';
import {
  ALL_ELEMENTS,
  ElementType,
  GameState,
  MovableTokenType,
} from '../engine/types';
import { ElementIcon } from './ElementIcon';
import { PowerCardView } from './PowerCardView';

interface MapActionBannerProps {
  state: GameState;
  selectedPushType: MovableTokenType;
  onSelectPushType: (t: MovableTokenType) => void;
  onSelectPresenceTrack: (track: 'energy' | 'plays') => void;
  onToggleShadowsReach: () => void;
  onCancelTarget: () => void;
  onPushOne: (tokenType: MovableTokenType, destLandId: string) => void;
  onFinishPush: () => void;
  onGatherOne: (sourceLandId: string, tokenType: MovableTokenType) => void;
  onFinishGather: () => void;
  onInspectFearCard?: (fearId: string) => void;
}

export const MapActionBanner: React.FC<MapActionBannerProps> = ({
  state,
  selectedPushType,
  onSelectPushType,
  onSelectPresenceTrack,
  onToggleShadowsReach,
  onCancelTarget,
  onPushOne,
  onFinishPush,
  onGatherOne,
  onFinishGather,
  onInspectFearCard,
}) => {
  const p = state.pending;
  if (!p) return null;

  if (p.type === 'place_presence') {
    const player = getPlayer(state, p.playerId);
    const spirit = SPIRITS[player.spiritId];
    const canEnergy = player.energyTrackRevealed < spirit.energyTrack.length;
    const canPlays = player.playsTrackRevealed < spirit.playsTrack.length;
    return (
      <div className="map-action-banner">
        <div>
          <div className="map-action-banner-title">
            {player.name}: Place 1 Presence (Range {p.range})
          </div>
          <div className="map-action-banner-sub">
            Choose a track, then click any glowing cyan land on the map.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className={`btn btn-sm ${
              p.selectedTrack === 'energy' ? 'btn-accent' : 'btn-ghost'
            }`}
            disabled={!canEnergy}
            onClick={() => onSelectPresenceTrack('energy')}
          >
            From Energy Track
          </button>
          <button
            type="button"
            className={`btn btn-sm ${
              p.selectedTrack === 'plays' ? 'btn-accent' : 'btn-ghost'
            }`}
            disabled={!canPlays}
            onClick={() => onSelectPresenceTrack('plays')}
          >
            From Plays Track
          </button>
        </div>
      </div>
    );
  }

  if (p.type === 'target_power' && p.targetDef.targetType === 'land') {
    const player = getPlayer(state, p.playerId);
    return (
      <div className="map-action-banner">
        <div>
          <div className="map-action-banner-title">
            {player.name}: Target {p.powerName}
          </div>
          <div className="map-action-banner-sub">
            {p.validLandIds.length > 0
              ? `Click any glowing golden land (${p.targetDef.targetDescription}).`
              : 'No valid target lands in range!'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {p.canUseShadowsReach && (
            <button
              type="button"
              className={`btn btn-sm ${
                p.useShadowsReach ? 'btn-primary' : 'btn-ghost'
              }`}
              onClick={onToggleShadowsReach}
            >
              <Flame size={13} />
              {p.useShadowsReach
                ? 'Shadows of the Dahan ON (-1 ⚡)'
                : 'Pay 1 ⚡: Any Land w/ Dahan'}
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onCancelTarget}
          >
            <X size={13} /> Cancel
          </button>
        </div>
      </div>
    );
  }

  if (p.type === 'blight_cascade') {
    return (
      <div
        className="map-action-banner"
        style={{ borderColor: '#f43f5e' }}
      >
        <div>
          <div className="map-action-banner-title" style={{ color: '#fda4af' }}>
            Blight Cascade from {p.sourceLandId}!
          </div>
          <div className="map-action-banner-sub">
            Click an adjacent glowing crimson land to receive 1 cascaded Blight.
          </div>
        </div>
      </div>
    );
  }

  if (p.type === 'destroy_presence') {
    return (
      <div
        className="map-action-banner"
        style={{ borderColor: '#f43f5e' }}
      >
        <div>
          <div className="map-action-banner-title" style={{ color: '#fda4af' }}>
            {p.reason}
          </div>
          <div className="map-action-banner-sub">
            Click a glowing land containing your Presence to destroy 1 Presence.
          </div>
        </div>
      </div>
    );
  }

  if (p.type === 'choose_fear_land') {
    return (
      <div
        className="map-action-banner"
        style={{ borderColor: '#c084fc' }}
      >
        <div>
          <div className="map-action-banner-title" style={{ color: '#e9d5ff' }}>
            Fear Effect: {p.title}
          </div>
          <div className="map-action-banner-sub">
            {p.description} (Click a glowing purple land.)
          </div>
        </div>
        {onInspectFearCard && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ borderColor: 'rgba(192, 132, 252, 0.5)', color: '#e9d5ff' }}
            onClick={() => onInspectFearCard(p.fearCardId)}
          >
            Inspect Fear Card
          </button>
        )}
      </div>
    );
  }

  if (p.type === 'push_tokens') {
    const src = state.lands[p.sourceLandId];
    if (!src) return null;
    const availCounts: { type: MovableTokenType; count: number }[] = p.allowedTypes
      .map((t) => ({
        type: t,
        count:
          t === 'dahan'
            ? src.dahan
            : src.invaders.filter((u) => u.type === t).length,
      }))
      .filter((x) => x.count > 0);

    const activeType = availCounts.some((x) => x.type === selectedPushType)
      ? selectedPushType
      : availCounts[0]?.type ?? p.allowedTypes[0];

    return (
      <div className="map-action-banner" style={{ borderColor: '#38bdf8' }}>
        <div>
          <div className="map-action-banner-title" style={{ color: '#7dd3fc' }}>
            {p.title} ({p.movedCount}/{p.maxCount})
          </div>
          <div className="map-action-banner-sub">
            Select token type from {p.sourceLandId}, then click an adjacent land on the map (or below):
          </div>
          <div style={{ display: 'flex', gap: 5, marginTop: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {availCounts.map(({ type, count }) => (
              <button
                key={type}
                type="button"
                className={`btn btn-sm ${
                  activeType === type ? 'btn-accent' : 'btn-ghost'
                }`}
                onClick={() => onSelectPushType(type)}
              >
                {type} ({count})
              </button>
            ))}
            <span style={{ color: 'var(--text-muted)', fontSize: 11, margin: '0 4px' }}>
              -&gt;
            </span>
            {src.adjacentLandIds.map((adjId) => (
              <button
                key={adjId}
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ borderColor: 'rgba(56, 189, 248, 0.5)' }}
                onClick={() => onPushOne(activeType, adjId)}
              >
                {adjId}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          className="btn btn-success btn-sm"
          onClick={onFinishPush}
        >
          Done Pushing
        </button>
      </div>
    );
  }

  if (p.type === 'gather_tokens') {
    const tgt = state.lands[p.targetLandId];
    if (!tgt) return null;

    const choices: { adjId: string; type: MovableTokenType; count: number }[] = [];
    for (const adjId of tgt.adjacentLandIds) {
      const adj = state.lands[adjId];
      if (!adj) continue;
      for (const t of p.allowedTypes) {
        const c =
          t === 'dahan'
            ? adj.dahan
            : adj.invaders.filter((u) => u.type === t).length;
        if (c > 0) choices.push({ adjId, type: t, count: c });
      }
    }

    return (
      <div className="map-action-banner" style={{ borderColor: '#34d399' }}>
        <div>
          <div className="map-action-banner-title" style={{ color: '#6ee7b7' }}>
            {p.title} ({p.movedCount}/{p.maxCount})
          </div>
          <div className="map-action-banner-sub">
            Click a token below (or click an adjacent green land) to gather into {p.targetLandId}:
          </div>
          <div style={{ display: 'flex', gap: 5, marginTop: 6, flexWrap: 'wrap' }}>
            {choices.map((ch) => (
              <button
                key={`${ch.adjId}_${ch.type}`}
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ borderColor: 'rgba(52, 211, 153, 0.5)' }}
                onClick={() => onGatherOne(ch.adjId, ch.type)}
              >
                + {ch.type} from {ch.adjId} ({ch.count})
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          className="btn btn-success btn-sm"
          onClick={onFinishGather}
        >
          Done Gathering
        </button>
      </div>
    );
  }

  return null;
};

interface PendingActionModalProps {
  state: GameState;
  onChoosePowerDeck: (deck: 'minor' | 'major') => void;
  onDraftPowerCard: (cardId: string) => void;
  onForgetPowerCard: (cardId: string) => void;
  onSelectReclaimOne: (cardId: string) => void;
  onConfirmSpiritTarget: (targetPlayerId: string) => void;
  onCancelTarget: () => void;
  onChooseOption: (optionId: string) => void;
  onToggleElement: (el: ElementType) => void;
  onConfirmElements: () => void;
  onAssignDamage: (unitId: string, amount?: number) => void;
  onAutoDamage: () => void;
  onChooseRepeatCard: (cardId: string) => void;
  onSkipRepeat: () => void;
  onZoomCard?: (cardId: string) => void;
}

export const PendingActionModal: React.FC<PendingActionModalProps> = ({
  state,
  onChoosePowerDeck,
  onDraftPowerCard,
  onForgetPowerCard,
  onSelectReclaimOne,
  onConfirmSpiritTarget,
  onCancelTarget,
  onChooseOption,
  onToggleElement,
  onConfirmElements,
  onAssignDamage,
  onAutoDamage,
  onChooseRepeatCard,
  onSkipRepeat,
  onZoomCard,
}) => {
  const p = state.pending;
  if (!p) return null;

  // 1. Gain Power Deck Choice
  if (p.type === 'gain_power_deck') {
    const player = getPlayer(state, p.playerId);
    return (
      <div className="modal-backdrop">
        <div className="modal-card" style={{ maxWidth: 520 }}>
          <h2 className="modal-title">Gain a Power Card</h2>
          <p className="modal-subtitle">
            {player.name} ({SPIRITS[player.spiritId].name}): Choose which Power Deck to draw 4 cards from and keep 1.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <button
              type="button"
              className="dash-card-panel"
              style={{
                padding: 16,
                textAlign: 'left',
                borderColor: 'rgba(56, 189, 248, 0.5)',
              }}
              onClick={() => onChoosePowerDeck('minor')}
            >
              <div className="font-display" style={{ fontSize: 16, color: '#7dd3fc', marginBottom: 6 }}>
                Minor Power
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                Low Energy cost (0–1), great for triggering Innate elements and flexible utility. Keep 1 of 4.
              </div>
            </button>
            <button
              type="button"
              className="dash-card-panel"
              style={{
                padding: 16,
                textAlign: 'left',
                borderColor: 'rgba(192, 132, 252, 0.55)',
                background: 'rgba(45, 31, 61, 0.7)',
              }}
              onClick={() => onChoosePowerDeck('major')}
            >
              <div className="font-display" style={{ fontSize: 16, color: '#d8b4fe', marginBottom: 6 }}>
                Major Power
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                Game-changing high-cost powers (3–6) with Elemental Thresholds. You must <strong>Forget 1 Power Card</strong>.
              </div>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Draft 1 of 4 Power Cards
  if (p.type === 'gain_power_draft') {
    const player = getPlayer(state, p.playerId);
    return (
      <div className="modal-backdrop">
        <div className="modal-card">
          <h2 className="modal-title">
            Choose 1 {p.deck === 'major' ? 'Major' : 'Minor'} Power
          </h2>
          <p className="modal-subtitle">
            {player.name}: Pick 1 card to add to your hand. The other 3 will be discarded.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            {p.options.map((cid) => (
              <PowerCardView
                key={cid}
                card={ALL_POWERS[cid]}
                actionLabel="Click to Take"
                onClick={() => onDraftPowerCard(cid)}
                onZoom={onZoomCard ? () => onZoomCard(cid) : undefined}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 3. Forget a Power Card (for Major Power)
  if (p.type === 'forget_power') {
    const player = getPlayer(state, p.playerId);
    const forgettable = [...player.hand, ...player.discard, ...player.played];
    return (
      <div className="modal-backdrop">
        <div className="modal-card">
          <h2 className="modal-title">Forget a Power Card</h2>
          <p className="modal-subtitle">{p.reason}</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            {forgettable.map((cid) => (
              <PowerCardView
                key={cid}
                card={ALL_POWERS[cid]}
                actionLabel="Click to Forget"
                onClick={() => onForgetPowerCard(cid)}
                onZoom={onZoomCard ? () => onZoomCard(cid) : undefined}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 4. Reclaim One
  if (p.type === 'reclaim_one') {
    const player = getPlayer(state, p.playerId);
    return (
      <div className="modal-backdrop">
        <div className="modal-card">
          <h2 className="modal-title">Reclaim 1 Power Card</h2>
          <p className="modal-subtitle">
            {player.name}: Choose 1 card from your Discard pile to return to your Hand.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            {player.discard.map((cid) => (
              <PowerCardView
                key={cid}
                card={ALL_POWERS[cid]}
                actionLabel="Click to Reclaim"
                onClick={() => onSelectReclaimOne(cid)}
                onZoom={onZoomCard ? () => onZoomCard(cid) : undefined}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 5. Target a Spirit
  if (p.type === 'target_power' && p.targetDef.targetType !== 'land') {
    const caster = getPlayer(state, p.playerId);
    return (
      <div className="modal-backdrop">
        <div className="modal-card" style={{ maxWidth: 480 }}>
          <h2 className="modal-title">{p.powerName}</h2>
          <p className="modal-subtitle">
            {caster.name}: Choose which Spirit to target.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {p.validPlayerIds.map((pid) => {
              const tgt = getPlayer(state, pid);
              const sp = SPIRITS[tgt.spiritId];
              return (
                <button
                  key={pid}
                  type="button"
                  className="growth-btn"
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px' }}
                  onClick={() => onConfirmSpiritTarget(pid)}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      className="spirit-dot"
                      style={{ background: tgt.color, color: tgt.color }}
                    />
                    <strong>{tgt.name}</strong>
                    <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                      ({sp.name})
                    </span>
                  </span>
                  <span style={{ fontSize: 12, color: '#fde68a' }}>
                    {tgt.energy} ⚡ • {tgt.played.length} Played
                  </span>
                </button>
              );
            })}
          </div>
          <div style={{ marginTop: 12, textAlign: 'right' }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onCancelTarget}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 6. Choose Option (OR powers)
  if (p.type === 'choose_option') {
    return (
      <div className="modal-backdrop">
        <div className="modal-card" style={{ maxWidth: 480 }}>
          <h2 className="modal-title">{p.title}</h2>
          <p className="modal-subtitle">{p.description}</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {p.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className="growth-btn"
                style={{ padding: '12px 14px' }}
                onClick={() => onChooseOption(opt.id)}
              >
                <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--gold-bright)' }}>
                  {opt.label}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {opt.detail}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 7. Choose Elements (Elemental Boon)
  if (p.type === 'choose_elements') {
    return (
      <div className="modal-backdrop">
        <div className="modal-card" style={{ maxWidth: 480 }}>
          <h2 className="modal-title">{p.title}</h2>
          <p className="modal-subtitle">
            Selected {p.chosen.length} / {p.count} different Elements:
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {ALL_ELEMENTS.map((el) => {
              const selected = p.chosen.includes(el);
              return (
                <button
                  key={el}
                  type="button"
                  className="btn btn-ghost"
                  style={{
                    borderColor: selected ? 'var(--gold)' : undefined,
                    background: selected ? 'rgba(232, 193, 112, 0.2)' : undefined,
                  }}
                  onClick={() => onToggleElement(el)}
                >
                  <ElementIcon element={el} size={16} showLabel />
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={p.chosen.length !== p.count}
            onClick={onConfirmElements}
          >
            <Sparkles size={14} /> Confirm Elements
          </button>
        </div>
      </div>
    );
  }

  // 8. Assign Damage
  if (p.type === 'assign_damage') {
    const land = state.lands[p.landId];
    if (!land) return null;
    return (
      <div className="modal-backdrop">
        <div className="modal-card" style={{ maxWidth: 480 }}>
          <h2 className="modal-title">{p.title}</h2>
          <p className="modal-subtitle">
            Distribute <strong style={{ color: '#fde68a' }}>{p.remainingDamage}</strong> remaining Damage in <strong>{p.landId}</strong> (Total {p.totalDamage}):
          </p>

          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%', marginBottom: 12 }}
            onClick={onAutoDamage}
          >
            <Wand2 size={14} /> Auto-Optimize Damage (Best Kills)
          </button>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {land.invaders.map((u) => {
              const maxHp = invaderMaxHp(u.type);
              const left = maxHp - u.damage;
              return (
                <div
                  key={u.id}
                  className="dash-card-panel"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    <strong style={{ textTransform: 'capitalize' }}>{u.type}</strong>
                    <span style={{ color: 'var(--text-muted)', fontSize: 12, marginLeft: 8 }}>
                      HP: {left}/{maxHp}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => onAssignDamage(u.id, 1)}
                    >
                      -1 HP
                    </button>
                    {left > 1 && p.remainingDamage >= left && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => onAssignDamage(u.id, left)}
                      >
                        Destroy ({left} Dmg)
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // 9. Repeat Power (Gift of Strength / Powerstorm)
  if (p.type === 'repeat_power') {
    const target = getPlayer(state, p.targetPlayerId);
    const eligible = target.played.filter(
      (cid) => ALL_POWERS[cid] && ALL_POWERS[cid].cost <= p.maxCost
    );
    return (
      <div className="modal-backdrop">
        <div className="modal-card">
          <h2 className="modal-title">{p.title}</h2>
          <p className="modal-subtitle">
            Repeats remaining: {p.remainingRepeats}. Choose a played Power Card to unlock an extra use this turn.
          </p>
          {eligible.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              No eligible played Power Cards of cost {p.maxCost} or less.
            </p>
          ) : (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              {eligible.map((cid) => (
                <PowerCardView
                  key={cid}
                  card={ALL_POWERS[cid]}
                  actionLabel="Grant Repeat"
                  onClick={() => onChooseRepeatCard(cid)}
                  onZoom={onZoomCard ? () => onZoomCard(cid) : undefined}
                />
              ))}
            </div>
          )}
          <div style={{ marginTop: 14, textAlign: 'right' }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onSkipRepeat}>
              Done / Skip
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
