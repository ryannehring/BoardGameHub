import React from 'react';
import { FastForward, Play, Shield, Swords } from 'lucide-react';
import {
  getEffectiveDefend,
  invaderAttack,
  invaderMaxHp,
  isSacredSite,
  landMatchesInvaderCard,
} from '../engine/coreOps';
import { BLIGHT_CARDS } from '../engine/powers';
import { SPIRITS } from '../engine/spirits';
import { GameState } from '../engine/types';
import { TERRAIN_META } from './ElementIcon';

interface LandInspectorProps {
  state: GameState;
  onStepInvader: () => void;
  onAutoRunInvader: () => void;
  onAdvancePowers: () => void;
}

const INVADER_STEP_LABELS: Record<string, { title: string; btn: string }> = {
  blighted_island: {
    title: '1. Blighted Island Effect',
    btn: 'Check Blighted Island',
  },
  fear: {
    title: '2. Earned Fear Cards',
    btn: 'Resolve Fear Cards',
  },
  ravage: {
    title: '3. Invaders Ravage',
    btn: 'Execute Ravage',
  },
  build: {
    title: '4. Invaders Build',
    btn: 'Execute Build',
  },
  explore: {
    title: '5. Invaders Explore',
    btn: 'Reveal & Explore',
  },
  advance: {
    title: '6. Advance Invader Cards',
    btn: 'Advance & Start Slow Phase',
  },
};

export const LandInspector: React.FC<LandInspectorProps> = ({
  state,
  onStepInvader,
  onAutoRunInvader,
  onAdvancePowers,
}) => {
  const land = state.selectedLandId ? state.lands[state.selectedLandId] : null;

  const renderPhaseController = () => {
    if (state.phase === 'fast_powers') {
      return (
        <div className="sidebar-section" style={{ background: 'rgba(14, 116, 144, 0.16)' }}>
          <div className="sidebar-section-title" style={{ color: '#7dd3fc' }}>
            <span>Fast Powers Phase</span>
          </div>
          <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--text-secondary)' }}>
            Resolve any played <strong>Fast</strong> powers &amp; Innates across all Spirits, then proceed to the Invader Phase.
          </p>
          <button
            className="btn btn-accent"
            style={{ width: '100%' }}
            disabled={Boolean(state.pending)}
            onClick={onAdvancePowers}
          >
            <FastForward size={14} /> End Fast Powers -&gt; Invader Phase
          </button>
        </div>
      );
    }

    if (state.phase === 'slow_powers') {
      return (
        <div className="sidebar-section" style={{ background: 'rgba(194, 65, 12, 0.16)' }}>
          <div className="sidebar-section-title" style={{ color: '#fdba74' }}>
            <span>Slow Powers Phase</span>
          </div>
          <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--text-secondary)' }}>
            Resolve any remaining <strong>Slow</strong> powers &amp; Innates, then finish Turn {state.turn}.
          </p>
          <button
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={Boolean(state.pending)}
            onClick={onAdvancePowers}
          >
            <FastForward size={14} /> End Slow Powers -&gt; Time Passes
          </button>
        </div>
      );
    }

    if (state.phase === 'invader_phase' && state.invaderSubPhase) {
      const info = INVADER_STEP_LABELS[state.invaderSubPhase];
      return (
        <div className="sidebar-section" style={{ background: 'rgba(185, 28, 28, 0.16)' }}>
          <div className="sidebar-section-title" style={{ color: '#fca5a5' }}>
            <span>Invader Phase</span>
            <span>{info.title}</span>
          </div>
          {state.isBlightedIsland && state.blightCardId && (
            <div
              style={{
                fontSize: 11,
                color: '#fecdd3',
                background: 'rgba(136,19,55,0.35)',
                padding: '5px 7px',
                borderRadius: 5,
                marginBottom: 8,
              }}
            >
              <strong>{BLIGHT_CARDS[state.blightCardId].name}:</strong>{' '}
              {BLIGHT_CARDS[state.blightCardId].ongoingText}
            </div>
          )}
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="btn btn-danger"
              style={{ flex: 1 }}
              disabled={Boolean(state.pending)}
              onClick={onStepInvader}
            >
              <Play size={13} /> {info.btn}
            </button>
            <button
              className="btn btn-ghost btn-sm"
              disabled={Boolean(state.pending)}
              onClick={onAutoRunInvader}
              title="Automatically step through remaining Invader sub-phases (pauses for choices)"
            >
              Auto
            </button>
          </div>
        </div>
      );
    }

    return null;
  };

  const renderLandDetails = () => {
    if (!land) {
      return (
        <div className="sidebar-section inspector-box">
          <div className="sidebar-section-title">Land Inspector</div>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
            Click any land on the Island Map to inspect its terrain, Invaders, Dahan, Presence, Defend, and Ravage forecast.
          </p>
        </div>
      );
    }

    const meta = TERRAIN_META[land.terrain];
    const defend = getEffectiveDefend(state, land);
    const rawAttack = land.invaders.reduce(
      (sum, u) => sum + invaderAttack(u.type),
      0
    );
    const netDamage = Math.max(0, rawAttack - defend);
    const isRavaging =
      landMatchesInvaderCard(land, state.ravageCard) &&
      !land.skipInvaderActions &&
      land.invaders.length > 0;
    const isBuilding =
      landMatchesInvaderCard(land, state.buildCard) &&
      !land.skipInvaderActions &&
      land.invaders.length > 0;

    return (
      <div className="sidebar-section inspector-box">
        <div className="sidebar-section-title">
          <span>
            Land {land.id} • {meta.label}
          </span>
          <span style={{ color: land.isCoastal ? '#38bdf8' : 'var(--text-muted)' }}>
            {land.isCoastal ? 'Coastal' : 'Inland'}
          </span>
        </div>

        {/* Status pills */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
          {defend > 0 && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: '2px 7px',
                borderRadius: 4,
                background: 'rgba(14, 116, 144, 0.35)',
                color: '#67e8f9',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <Shield size={11} /> Defend {defend}
            </span>
          )}
          {land.skipInvaderActions && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: '2px 7px',
                borderRadius: 4,
                background: 'rgba(126, 34, 206, 0.35)',
                color: '#e9d5ff',
              }}
            >
              Skip Invader Actions
            </span>
          )}
          {land.dahanInvulnerable && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: '2px 7px',
                borderRadius: 4,
                background: 'rgba(168, 85, 247, 0.3)',
                color: '#e9d5ff',
              }}
            >
              Dahan Protected
            </span>
          )}
          {land.blight > 0 && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: '2px 7px',
                borderRadius: 4,
                background: 'rgba(244, 63, 94, 0.25)',
                color: '#fda4af',
              }}
            >
              Blight: {land.blight}
            </span>
          )}
        </div>

        {/* Ravage / Build Forecast */}
        {isRavaging && (
          <div
            style={{
              padding: '6px 8px',
              borderRadius: 6,
              background: 'rgba(220, 38, 38, 0.18)',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              marginBottom: 8,
              fontSize: 11.5,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 700, color: '#fca5a5' }}>
              <Swords size={12} /> Ravage Forecast
            </div>
            <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
              {rawAttack} Atk − {defend} Def = <strong>{netDamage} Net Dmg</strong>
              {netDamage >= 2 ? ' -> Adds Blight!' : ' -> Land safe!'}
              {land.dahan > 0 && (
                <div>
                  Dahan surviving:{' '}
                  <strong>
                    {land.dahanInvulnerable
                      ? land.dahan
                      : Math.max(0, land.dahan - Math.floor(netDamage / 2))}
                  </strong>{' '}
                  (Counter:{' '}
                  {(land.dahanInvulnerable
                    ? land.dahan
                    : Math.max(0, land.dahan - Math.floor(netDamage / 2))) * 2}{' '}
                  Dmg)
                </div>
              )}
            </div>
          </div>
        )}

        {isBuilding && (
          <div
            style={{
              padding: '5px 8px',
              borderRadius: 6,
              background: 'rgba(217, 119, 6, 0.16)',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              marginBottom: 8,
              fontSize: 11.5,
              color: '#fde68a',
            }}
          >
            Scheduled to <strong>Build</strong> this turn.
          </div>
        )}

        {/* Units breakdown */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 12 }}>
          <div className="dash-card-panel">
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginBottom: 4 }}>
              INVADERS ({land.invaders.length})
            </div>
            {land.invaders.length === 0 ? (
              <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>None</span>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {land.invaders.map((u) => (
                  <div key={u.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                    <span style={{ textTransform: 'capitalize' }}>{u.type}</span>
                    <span style={{ color: u.damage > 0 ? '#f87171' : 'var(--text-muted)' }}>
                      {invaderMaxHp(u.type) - u.damage}/{invaderMaxHp(u.type)} HP
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="dash-card-panel">
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginBottom: 4 }}>
              INHABITANTS
            </div>
            <div style={{ fontSize: 11.5, marginBottom: 4 }}>
              Dahan: <strong style={{ color: '#e5b271' }}>{land.dahan}</strong>
            </div>
            {state.players.map((p) => {
              const cnt = land.presence[p.id] ?? 0;
              if (cnt === 0) return null;
              const sacred = isSacredSite(p, land);
              return (
                <div
                  key={p.id}
                  style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, marginTop: 2 }}
                >
                  <span
                    className="spirit-dot"
                    style={{ background: p.color, color: p.color }}
                  />
                  <span>
                    {p.name}: <strong>{cnt}</strong>
                    {sacred && (
                      <span style={{ color: '#fde047', marginLeft: 3 }} title="Sacred Site">
                        ★
                      </span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div style={{ marginTop: 7, fontSize: 11, color: 'var(--text-muted)' }}>
          Adjacent: {land.adjacentLandIds.join(', ')}
        </div>
      </div>
    );
  };

  return (
    <aside className="right-sidebar">
      {renderPhaseController()}
      {renderLandDetails()}

      <div className="log-box">
        <div className="sidebar-section-title">
          <span>Chronicle</span>
          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
            {state.log.length} events
          </span>
        </div>
        <div className="log-list">
          {state.log.map((entry) => (
            <div key={entry.id} className={`log-item cat-${entry.category}`}>
              <span style={{ opacity: 0.6, marginRight: 5 }}>T{entry.turn}</span>
              {entry.message}
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
};
