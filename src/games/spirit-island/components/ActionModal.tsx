import React, { useEffect, useState } from 'react';
import { Flame, Sparkles, Wand2, X } from 'lucide-react';
import { cardValue, countMovable, getPlayer, healthLeft, invaderHealth, pushCounts, strikable } from '../engine/coreOps';
import { ALL_POWERS } from '../engine/powers';
import { SPIRITS } from '../engine/spirits';
import {
  ALL_ELEMENTS,
  ElementType,
  GameState,
  MovableTokenType,
} from '../engine/types';
import { cardAtTable, landName, presenceReach } from '../tableRules';
import { ElementIcon } from './ElementIcon';
import { TableDialog } from './TableDialog';
import { workshopMediaUrl } from '../workshopArt';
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
  onChooseEffectLand?: (landId: string) => void;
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
  onChooseEffectLand,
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
            {player.name}: Place 1 Presence ({presenceReach(p)})
          </div>
          <div className="map-action-banner-sub">
            {p.fromDestroyed ? 'A destroyed Presence returns. Select a highlighted land.' : 'Choose a track, then select a highlighted land.'}
          </div>
        </div>
        {!p.fromDestroyed && <div style={{ display: 'flex', gap: 6 }}>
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
        </div>}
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
              ? `Select a highlighted land (${p.targetDef.targetDescription}).`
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
            Blight Cascade from {landName(p.sourceLandId)}!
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

  if (p.type === 'prussia_land_rush') {
    return <div className="map-action-banner si-land-rush" role="status">
      <div>
        <div className="map-action-banner-title">Land Rush · Board {p.boardId}</div>
        <div className="map-action-banner-sub">Choose a highlighted land without a Town. Add one Town there before the Invaders explore.</div>
      </div>
    </div>;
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

  if (p.type === 'choose_effect_land') {
    return (
      <div className="map-action-banner" role="status">
        <div>
          <div className="map-action-banner-title">{p.title}</div>
          <div className="map-action-banner-sub">{p.description}</div>
          <div style={{ display: 'flex', gap: 5, marginTop: 6, flexWrap: 'wrap' }}>
            {p.validLandIds.map((id) => (
              <button key={id} type="button" className="btn btn-ghost btn-sm" onClick={() => onChooseEffectLand?.(id)}>
                {landName(id)}
              </button>
            ))}
          </div>
        </div>
        {p.skipLabel && (
          <button type="button" className="btn btn-success btn-sm" onClick={() => onChooseEffectLand?.('')}>
            {p.skipLabel}
          </button>
        )}
      </div>
    );
  }

  if (p.type === 'push_tokens') {
    const src = state.lands[p.sourceLandId];
    if (!src) return null;
    const availCounts = pushCounts(src, p);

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
            Select token type from {landName(p.sourceLandId)}, then click an adjacent land on the map (or below):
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
                {type.charAt(0).toUpperCase() + type.slice(1)} ({count})
              </button>
            ))}
            <span style={{ color: 'var(--text-muted)', fontSize: 11, margin: '0 4px' }}>
              →
            </span>
            {(p.destLandIds ?? src.adjacentLandIds).map((adjId) => (
              <button
                key={adjId}
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ borderColor: 'rgba(56, 189, 248, 0.5)' }}
                onClick={() => onPushOne(activeType, adjId)}
              >
                {landName(adjId)}
              </button>
            ))}
          </div>
        </div>
        {!p.required && <button
          type="button"
          className="btn btn-success btn-sm"
          onClick={onFinishPush}
        >
          Done Pushing
        </button>}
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
        const c = countMovable(adj, t);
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
            Click a token below (or click an adjacent green land) to gather into {landName(p.targetLandId)}:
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
                + {ch.type.charAt(0).toUpperCase() + ch.type.slice(1)} from {landName(ch.adjId)} ({ch.count})
              </button>
            ))}
          </div>
        </div>
        {!p.required && <button
          type="button"
          className="btn btn-success btn-sm"
          onClick={onFinishGather}
        >
          Done Gathering
        </button>}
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
  /** Puts off setting an "any Element" space. */
  onCancelElements: () => void;
  onAssignDamage: (unitId: string, amount?: number) => void;
  onAutoDamage: () => void;
  onChooseRepeatCard: (cardId: string) => void;
  onSkipRepeat: () => void;
  onZoomCard?: (cardId: string, choices: string[]) => void;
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
  onCancelElements,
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
      <TableDialog key={p.type} label="Gain a Power Card" maxWidth={520}>
        <h2 className="modal-title">Gain a Power Card</h2>
        <p className="modal-subtitle">
          Choose a deck for {SPIRITS[player.spiritId].name}.
        </p>
        <div className="si-deck-choices">
          <button type="button" onClick={() => onChoosePowerDeck('minor')}>
            <img alt="" src={workshopMediaUrl('48d7b7bf')} />
            <strong>Minor Power</strong><span>Draw four and keep one.</span>
          </button>
          <button type="button" onClick={() => onChoosePowerDeck('major')}>
            <img alt="" src={workshopMediaUrl('15d52583')} />
            <strong>Major Power</strong><span>Draw four, keep one, then forget a power.</span>
          </button>
        </div>
      </TableDialog>
    );
  }

  // 2. Draft 1 of 4 Power Cards
  if (p.type === 'gain_power_draft') {
    const player = getPlayer(state, p.playerId);
    return (
      <TableDialog key={p.type} label={p.deck === 'major' ? 'Choose 1 Major Power' : 'Choose 1 Minor Power'}>
        <h2 className="modal-title">
          Choose 1 {p.deck === 'major' ? 'Major' : 'Minor'} Power
        </h2>
        <p className="modal-subtitle">
          {player.name}: Pick 1 card to add to your hand. The {p.options.length === 2 ? 'other' : 'others'} will be discarded.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          {p.options.map((cid) => (
            <PowerCardView
              key={cid}
              card={cardAtTable(state, ALL_POWERS[cid])}
              actionLabel="Take card"
              onClick={() => onDraftPowerCard(cid)}
              onZoom={onZoomCard ? () => onZoomCard(cid, p.options) : undefined}
            />
          ))}
        </div>
      </TableDialog>
    );
  }

  // 3. Forget a Power Card (for Major Power)
  if (p.type === 'forget_power') {
    const player = getPlayer(state, p.playerId);
    const forgettable = [...player.hand, ...player.discard, ...player.played];
    return (
      <TableDialog key={p.type} label="Forget a Power Card">
        <h2 className="modal-title">Forget a Power Card</h2>
        <p className="modal-subtitle">{p.reason}</p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          {forgettable.map((cid) => (
            <PowerCardView
              key={cid}
              card={cardAtTable(state, ALL_POWERS[cid])}
              actionLabel="Forget card"
              onClick={() => onForgetPowerCard(cid)}
              onZoom={onZoomCard ? () => onZoomCard(cid, forgettable) : undefined}
            />
          ))}
        </div>
      </TableDialog>
    );
  }

  // 4. Reclaim One
  if (p.type === 'reclaim_one') {
    const player = getPlayer(state, p.playerId);
    return (
      <TableDialog key={p.type} label="Reclaim 1 Power Card">
        <h2 className="modal-title">Reclaim 1 Power Card</h2>
        <p className="modal-subtitle">
          {player.name}: Choose 1 card from your Discard pile to return to your Hand.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          {player.discard.map((cid) => (
            <PowerCardView
              key={cid}
              card={cardAtTable(state, ALL_POWERS[cid])}
              actionLabel="Reclaim card"
              onClick={() => onSelectReclaimOne(cid)}
              onZoom={onZoomCard ? () => onZoomCard(cid, player.discard) : undefined}
            />
          ))}
        </div>
      </TableDialog>
    );
  }

  // 5. Target a Spirit
  if (p.type === 'target_power' && p.targetDef.targetType !== 'land') {
    const caster = getPlayer(state, p.playerId);
    return (
      <TableDialog key={p.type} label={p.powerName} maxWidth={480} onDismiss={onCancelTarget}>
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
      </TableDialog>
    );
  }

  // 6. Choose Option (OR powers)
  if (p.type === 'choose_option') {
    return (
      <TableDialog key={p.type} label={p.title} maxWidth={480}>
        <h2 className="modal-title">{p.title}</h2>
        <p className="modal-subtitle">{p.description}</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {p.options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className="growth-btn"
              style={{ padding: '12px 14px', opacity: opt.disabled ? 0.55 : undefined }}
              disabled={opt.disabled}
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
      </TableDialog>
    );
  }

  // 7. Choose Elements (Elemental Boon)
  if (p.type === 'choose_elements') {
    return (
      <TableDialog key={p.type} label={p.title} maxWidth={480}>
        <h2 className="modal-title">{p.title}</h2>
        <p className="modal-subtitle">
          {p.fromTrack
            ? 'It counts until the end of this turn and cannot be changed.'
            : <>Selected {p.chosen.length} / {p.count} different Elements:</>}
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {ALL_ELEMENTS.map((el) => {
            const selected = p.chosen.includes(el);
            return (
              <button
                key={el}
                type="button"
                aria-pressed={selected}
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
          <Sparkles size={14} /> {p.count === 1 ? 'Confirm Element' : 'Confirm Elements'}
        </button>
        {p.fromTrack && (
          <button type="button" className="btn btn-ghost" style={{ width: '100%', marginTop: 8 }} onClick={onCancelElements}>
            Choose later
          </button>
        )}
      </TableDialog>
    );
  }

  // 8. Assign Damage
  if (p.type === 'assign_damage') {
    const land = state.lands[p.landId];
    if (!land) return null;
    return (
      <TableDialog key={p.type} label={p.title} maxWidth={480}>
        <h2 className="modal-title">{p.title}</h2>
        <p className="modal-subtitle">
          Distribute <strong style={{ color: '#fde68a' }}>{p.remainingDamage}</strong> remaining Damage in <strong>{landName(p.landId)}</strong> (Total {p.totalDamage}):
        </p>

        <button
          type="button"
          className="btn btn-primary"
          style={{ width: '100%', marginBottom: 12 }}
          onClick={onAutoDamage}
        >
          <Wand2 size={14} /> Assign damage automatically
        </button>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {strikable(state, land).map((u) => {
            const maxHp = invaderHealth(state, u);
            const left = healthLeft(state, u);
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
                    HP: {left}/{maxHp}{u.strife ? ` · ${u.strife} Strife` : ''}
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
                  {p.remainingDamage > left && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      title="Waste the excess Damage here to spare the other Invaders"
                      onClick={() => onAssignDamage(u.id, p.remainingDamage)}
                    >
                      All {p.remainingDamage} (overkill)
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </TableDialog>
    );
  }

  // 9. Repeat Power (Gift of Strength / Powerstorm)
  if (p.type === 'repeat_power') {
    const target = getPlayer(state, p.targetPlayerId);
    const eligible = target.played.filter(
      (cid) => ALL_POWERS[cid] && cardValue(state, target, cid) <= p.maxCost
    );
    return (
      <TableDialog key={p.type} label={p.title}>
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
                card={cardAtTable(state, ALL_POWERS[cid])}
                actionLabel="Grant Repeat"
                onClick={() => onChooseRepeatCard(cid)}
                onZoom={onZoomCard ? () => onZoomCard(cid, eligible) : undefined}
              />
            ))}
          </div>
        )}
        <div style={{ marginTop: 14, textAlign: 'right' }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onSkipRepeat}>
            Done / Skip
          </button>
        </div>
      </TableDialog>
    );
  }

  return null;
};
