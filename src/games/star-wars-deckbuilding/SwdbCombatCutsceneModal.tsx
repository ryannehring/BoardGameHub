import React from 'react';
import { Eye, Keyboard, Shield, Swords, X, Zap } from 'lucide-react';
import { AutoCloseSwitch, useAutoCloseCutscene } from '../../hub/autoCloseCutscenes';
import { TableDialog } from '../../hub/TableDialog';
import { baseImageUrl, cardImageUrl, getBaseDef, getCardDef } from './data';
import type { GameActionEvent } from './types';

export const SwdbCombatCutsceneModal: React.FC<{
  event: GameActionEvent;
  peekBoard: boolean;
  onTogglePeek: () => void;
  onDisableCutscenes: () => void;
  onClose: () => void;
  /** Overrides the faction headline (expansion factions) */
  kicker?: string;
}> = ({ event, peekBoard, onTogglePeek, onDisableCutscenes, onClose, kicker }) => {
  const sceneKey = `${event.title}|${event.detail}`;
  useAutoCloseCutscene(peekBoard ? null : sceneKey, onClose);
  const attackers = (event.attackerCardDefIds ?? []).slice(0, 3);
  const primaryAttackerDef = attackers[0] ? getCardDef(attackers[0]) : null;
  const targetCardDef = event.targetCardDefId ? getCardDef(event.targetCardDefId) : null;
  const targetBaseDef = event.targetBaseDefId ? getBaseDef(event.targetBaseDefId) : null;
  const targetName = targetBaseDef?.name ?? targetCardDef?.name ?? 'Target';

  const maxHp = event.targetMaxHp ?? targetBaseDef?.hp ?? targetCardDef?.hp ?? 1;
  const hpBefore = event.targetHpBefore ?? maxHp;
  const hpAfter = event.targetHpAfter ?? Math.max(0, hpBefore - (event.damageDealt ?? 0));
  const hpPct = Math.max(0, Math.min(100, (hpAfter / Math.max(1, maxHp)) * 100));

  if (peekBoard) {
    return (
      <div className="sw-cutscene-peek-bar" role="status" aria-live="polite">
        <span className="sw-cutscene-peek-label">
          <Swords size={14} color="#facc15" />
          <strong>{event.title}</strong>
        </span>
        <button type="button" className="btn btn-primary btn-sm" onClick={onTogglePeek}>
          <Eye size={13} /> Return to Cutscene <kbd className="sw-kbd">P</kbd>
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
          Continue <kbd className="sw-kbd">Enter</kbd>
        </button>
      </div>
    );
  }

  return (
    <div
      className="modal-backdrop sw-cutscene-backdrop"
      style={{ zIndex: 210 }}
      role="dialog"
      aria-modal="true"
      aria-label={event.title}
    >
      <div className={`modal-card sw-cutscene-modal is-${event.faction}`}>
        <div className="sw-cutscene-head">
          <div>
            <span className="sw-cutscene-kicker">
              <Swords size={12} />{' '}
              {kicker ?? (event.faction === 'empire' ? 'IMPERIAL STRIKE' : 'REBEL ASSAULT')}
            </span>
            <h2 className="sw-cutscene-title">{event.title}</h2>
            <p className="sw-cutscene-sub">{event.detail}</p>
          </div>
          <div className="sw-cutscene-head-actions">
            <button
              type="button"
              className="btn btn-accent btn-sm"
              onClick={onTogglePeek}
              title="Hide cutscene to inspect the Galaxy tabletop (P)"
            >
              <Eye size={13} /> Peek Board <kbd className="sw-kbd">P</kbd>
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onClose}
              aria-label="Close cutscene"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* 2-Card Side-by-Side Clash Stage */}
        <div className="sw-cutscene-clash">
          {/* Left: Attacking Card(s) */}
          <div className="sw-clash-side is-attacker">
            <span className="sw-clash-role">ATTACKER</span>
            <div className="sw-clash-card-stack">
              {attackers.length > 0 ? (
                attackers.map((defId, idx) => (
                  <img
                    key={`${defId}-${idx}`}
                    src={cardImageUrl(defId)}
                    alt={getCardDef(defId).name}
                    className={`sw-clash-card-img ${idx === 0 ? 'is-primary' : 'is-wingman'}`}
                    style={{ zIndex: 4 - idx }}
                  />
                ))
              ) : (
                <div className="sw-clash-fallback-card">
                  <Zap size={32} color="#facc15" />
                  <span>Bonus Attack</span>
                </div>
              )}
            </div>
            <strong className="sw-clash-name">
              {primaryAttackerDef ? primaryAttackerDef.name : 'Tactical Strike'}
              {(event.attackerCardDefIds?.length ?? 0) > 1
                ? ` +${(event.attackerCardDefIds?.length ?? 1) - 1}`
                : ''}
            </strong>
          </div>

          {/* Center: Blaster Impact & Shield Soak */}
          <div className="sw-clash-center">
            <div className="sw-clash-bolt-badge">
              <Zap size={20} color="#fde047" />
              <strong>−{event.damageDealt ?? 0}</strong>
              <span>DMG</span>
            </div>
            {(event.shieldBlocked ?? 0) > 0 && (
              <div className="sw-clash-shield-pill">
                <Shield size={12} /> Shield −{event.shieldBlocked}
              </div>
            )}
          </div>

          {/* Right: Defending Capital Ship / Galaxy Row Card / Planetary Base */}
          <div className={`sw-clash-side is-defender ${event.targetDestroyed ? 'is-destroyed' : ''}`}>
            <span className="sw-clash-role">
              {targetBaseDef ? 'PLANETARY BASE' : 'TARGET'}
            </span>
            <div className="sw-clash-target-wrap">
              {targetBaseDef ? (
                <img
                  src={baseImageUrl(targetBaseDef.id)}
                  alt={targetBaseDef.name}
                  className="sw-clash-base-img"
                />
              ) : targetCardDef ? (
                <img
                  src={cardImageUrl(targetCardDef.id)}
                  alt={targetCardDef.name}
                  className="sw-clash-card-img is-primary"
                />
              ) : null}
              {event.targetDestroyed && (
                <span className="sw-clash-destroyed-stamp">DESTROYED</span>
              )}
            </div>
            <strong className="sw-clash-name">{targetName}</strong>
            <div className="sw-clash-hp-bar">
              <div className="sw-clash-hp-track">
                <span className="sw-clash-hp-fill" style={{ width: `${hpPct}%` }} />
              </div>
              <span className="sw-clash-hp-label">
                {hpBefore} → <strong>{hpAfter}/{maxHp} HP</strong>
              </span>
            </div>
          </div>
        </div>

        <div className="sw-cutscene-foot">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              onDisableCutscenes();
              onClose();
            }}
          >
            Disable Combat Cutscenes (Fast Mode)
          </button>
          <AutoCloseSwitch sceneKey={sceneKey} />
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Continue <kbd className="sw-kbd">Enter</kbd>
          </button>
        </div>
      </div>
    </div>
  );
};

export const SwdbHotkeysModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const rows: [string, string][] = [
    ['1 – 9', 'Play card #1–#9 from your hand'],
    ['A', 'Play All simple Resource / Attack / Force cards'],
    ['E', 'End Turn (when no prompt is open)'],
    ['P', 'Toggle Peek Board during Combat Cutscene or choice modal'],
    ['H', 'Tuck / expand your floating Hand fan'],
    ['L', 'Toggle Galactic Chronicle battle log drawer'],
    ['G', 'Toggle Rules & Card Reference guide'],
    ['C', 'Toggle 2-Card Combat Cutscenes ON / OFF'],
    ['Esc', 'Close modal / drawer, return from Peek Board, or clear attackers'],
    ['?', 'Toggle this Keyboard Hotkeys guide'],
  ];

  return (
    <TableDialog
      className="bgh-dialog-frame"
      maxWidth={520}
      label="Star Wars Deckbuilding Keyboard Hotkeys"
      onDismiss={onClose}
    >
      <div
        className="modal-card"
        style={{ maxWidth: 520, borderColor: '#facc15' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 className="modal-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Keyboard size={18} color="#facc15" /> Galactic Hotkeys
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 13 }}>
          {rows.map(([k, desc]) => (
            <div
              key={k}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '6px 9px',
                borderRadius: 8,
                background: 'rgba(15, 23, 42, 0.78)',
                border: '1px solid rgba(148, 163, 184, 0.25)',
              }}
            >
              <kbd className="sw-kbd is-lg">{k}</kbd>
              <span style={{ color: '#e2e8f0' }}>{desc}</span>
            </div>
          ))}
        </div>
      </div>
    </TableDialog>
  );
};
