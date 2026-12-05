import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Flame,
  HelpCircle,
  Link2,
  RotateCcw,
  Save,
  ShieldAlert,
  Skull,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { GameState } from '../engine/types';

interface TopBarProps {
  state: GameState;
  lanRoomId: string | null;
  lanConnected: boolean;
  lanClientsCount: number;
  onBackHome: () => void;
  onNewGame: () => void;
  onSaveGame: () => void;
  onShowHelp: () => void;
  onInspectBlightCard?: () => void;
  onInspectLastFearCard?: () => void;
  savedToast: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  state,
  lanRoomId,
  lanConnected,
  lanClientsCount,
  onBackHome,
  onNewGame,
  onSaveGame,
  onShowHelp,
  onInspectBlightCard,
  onInspectLastFearCard,
  savedToast,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);

  const terrorGoal =
    state.terrorLevel === 1
      ? 'Destroy all Invaders'
      : state.terrorLevel === 2
      ? 'Destroy all Towns & Cities'
      : 'Destroy all Cities';

  const handleCopyShareLink = () => {
    const url = window.location.href;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <header className="top-bar">
      <div className="top-bar-brand">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onBackHome}
          title="Back to Board Game Hub"
        >
          <ArrowLeft size={13} /> Hub
        </button>
        <h1 className="top-bar-title">SPIRIT ISLAND</h1>
        <span className="turn-badge">Turn {state.turn}</span>

        {lanRoomId && (
          <div
            className="metric-chip"
            style={{
              borderColor: lanConnected
                ? 'rgba(52, 211, 153, 0.5)'
                : 'rgba(248, 113, 113, 0.5)',
              background: lanConnected
                ? 'rgba(6, 78, 59, 0.35)'
                : 'rgba(127, 29, 29, 0.35)',
              padding: '3px 8px',
            }}
            title="Live LAN Multiplayer Sync"
          >
            {lanConnected ? (
              <Wifi size={13} color="#34d399" />
            ) : (
              <WifiOff size={13} color="#f87171" />
            )}
            <span style={{ fontSize: 11.5, color: lanConnected ? '#6ee7b7' : '#fca5a5', fontWeight: 700 }}>
              {lanRoomId} ({lanClientsCount})
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ padding: '1px 6px', fontSize: 10.5, marginLeft: 2 }}
              onClick={handleCopyShareLink}
              title="Copy direct room link to share on your network"
            >
              {copiedLink ? <Check size={11} color="#34d399" /> : <Link2 size={11} />}
              {copiedLink ? 'Copied' : 'Share'}
            </button>
          </div>
        )}
      </div>

      {/* Phase Stepper */}
      <div className="phase-stepper" aria-label="Turn Phases">
        <span
          className={`phase-pill ${
            state.phase === 'spirit_phase' ? 'active' : ''
          }`}
        >
          1. Spirit
        </span>
        <span
          className={`phase-pill phase-fast ${
            state.phase === 'fast_powers' ? 'active' : ''
          }`}
        >
          2. Fast
        </span>
        <span
          className={`phase-pill phase-invader ${
            state.phase === 'invader_phase' ? 'active' : ''
          }`}
        >
          3. Invader
        </span>
        <span
          className={`phase-pill phase-slow ${
            state.phase === 'slow_powers' ? 'active' : ''
          }`}
        >
          4. Slow
        </span>
      </div>

      {/* Fear, Blight & Invader Track */}
      <div className="hud-metrics">
        <div
          className="metric-chip"
          onClick={
            state.discardedFearCards.length > 0 && onInspectLastFearCard
              ? onInspectLastFearCard
              : undefined
          }
          style={
            state.discardedFearCards.length > 0 && onInspectLastFearCard
              ? { cursor: 'pointer' }
              : undefined
          }
          title={`Terror Level ${state.terrorLevel} Victory: ${terrorGoal}. Fear Deck remaining: ${state.fearDeck.length} cards.${
            state.discardedFearCards.length > 0 ? ' Click to inspect last resolved Fear Card.' : ''
          }`}
        >
          <Skull size={14} color="#c084fc" />
          <div>
            <span style={{ color: '#c084fc', fontWeight: 700 }}>
              TL {state.terrorLevel}
            </span>
            <span style={{ color: 'var(--text-muted)', margin: '0 4px' }}>•</span>
            <span>
              Next Card: <strong>{state.fearPool}</strong>/{state.fearPoolMax}
            </span>
            {state.earnedFearCards.length > 0 && (
              <span
                style={{
                  marginLeft: 6,
                  padding: '1px 6px',
                  borderRadius: 99,
                  background: 'rgba(192, 132, 252, 0.25)',
                  color: '#e9d5ff',
                  fontWeight: 700,
                  fontSize: 11,
                }}
              >
                {state.earnedFearCards.length} Earned
              </span>
            )}
          </div>
        </div>

        <div
          className={`metric-chip ${state.isBlightedIsland ? 'blighted' : ''}`}
          onClick={
            state.isBlightedIsland && state.blightCardId && onInspectBlightCard
              ? onInspectBlightCard
              : undefined
          }
          style={
            state.isBlightedIsland && state.blightCardId && onInspectBlightCard
              ? { cursor: 'pointer' }
              : undefined
          }
          title={
            state.isBlightedIsland
              ? 'The Island is Blighted! Click to inspect the active Blighted Island Card.'
              : 'Healthy Island. When this reaches 0, the Blighted Island card flips.'
          }
        >
          {state.isBlightedIsland ? (
            <Flame size={14} color="#fb7185" />
          ) : (
            <ShieldAlert size={14} color="#f59e0b" />
          )}
          <span>
            {state.isBlightedIsland ? 'Blighted' : 'Healthy'}:{' '}
            <strong>{state.blightPool}</strong>
          </span>
        </div>

        <div className="invader-track">
          <div className="invader-slot slot-ravage">
            <span className="invader-slot-label">Ravage</span>
            <span className="invader-slot-val">
              {state.ravageCard ? state.ravageCard.label : '—'}
            </span>
          </div>
          <div className="invader-slot slot-build">
            <span className="invader-slot-label">Build</span>
            <span className="invader-slot-val">
              {state.buildCard ? state.buildCard.label : '—'}
            </span>
          </div>
          <div className="invader-slot slot-explore">
            <span className="invader-slot-label">
              Deck ({state.invaderDeck.length})
            </span>
            <span className="invader-slot-val">
              {state.exploreCard
                ? state.exploreCard.label
                : state.invaderDeck[0]
                ? `Stage ${state.invaderDeck[0].stage}`
                : 'Empty!'}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 5 }}>
          <button
            className="btn btn-ghost btn-sm"
            onClick={onSaveGame}
            title="Save game to browser storage"
          >
            <Save size={13} />
            {savedToast ? 'Saved!' : 'Save'}
          </button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={onShowHelp}
            title="Quick Rules & Victory Guide"
          >
            <HelpCircle size={13} />
          </button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={onNewGame}
            title="Return to Setup / Leave Room"
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>
    </header>
  );
};
