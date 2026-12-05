import React from 'react';
import { Award, BookOpen, RotateCcw, Skull, X } from 'lucide-react';
import { GameState } from '../engine/types';

interface EndGameOverlayProps {
  state: GameState;
  onNewGame: () => void;
}

export const EndGameOverlay: React.FC<EndGameOverlayProps> = ({
  state,
  onNewGame,
}) => {
  if (!state.winner) return null;
  const isWin = state.winner === 'spirits';

  return (
    <div className="modal-backdrop">
      <div
        className="modal-card"
        style={{
          maxWidth: 520,
          textAlign: 'center',
          borderColor: isWin ? '#34d399' : '#f43f5e',
        }}
      >
        <div style={{ marginBottom: 10 }}>
          {isWin ? (
            <Award size={48} color="#34d399" />
          ) : (
            <Skull size={48} color="#f43f5e" />
          )}
        </div>
        <h2
          className="modal-title"
          style={{
            fontSize: 28,
            color: isWin ? '#6ee7b7' : '#fda4af',
          }}
        >
          {isWin ? 'VICTORY FOR THE SPIRITS!' : 'THE ISLAND HAS FALLEN'}
        </h2>
        <p className="modal-subtitle" style={{ fontSize: 14 }}>
          {state.winLossReason}
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: 10,
            marginBottom: 20,
          }}
        >
          <div className="dash-card-panel">
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Turns Survived</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--gold-bright)' }}>
              {state.turn}
            </div>
          </div>
          <div className="dash-card-panel">
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Terror Level</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#c084fc' }}>
              Level {state.terrorLevel}
            </div>
          </div>
          <div className="dash-card-panel">
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Invaders Destroyed</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#38bdf8' }}>
              {state.stats.invadersDestroyed}
            </div>
          </div>
          <div className="dash-card-panel">
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Total Fear Generated</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#e9d5ff' }}>
              {state.totalFearGenerated}
            </div>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          style={{ padding: '10px 26px', fontSize: 14 }}
          onClick={onNewGame}
        >
          <RotateCcw size={15} /> Play Again
        </button>
      </div>
    </div>
  );
};

interface RulesHelpModalProps {
  open: boolean;
  onClose: () => void;
}

export const RulesHelpModal: React.FC<RulesHelpModalProps> = ({
  open,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 640 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BookOpen size={20} /> Spirit Island Quick Rules
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <strong style={{ color: 'var(--gold-bright)' }}>Turn Sequence:</strong>
            <ol style={{ margin: '4px 0 0', paddingLeft: 18 }}>
              <li>
                <strong>Spirit Phase</strong>: Each Spirit chooses 1 Growth option, gains Energy from their Energy Track, and plays Power Cards (up to Card Plays limit). Click <em>Ready</em> when done.
              </li>
              <li>
                <strong>Fast Powers</strong>: Resolve played Fast cards &amp; Fast Innate Powers in any order across players.
              </li>
              <li>
                <strong>Invader Phase</strong>: Resolve Blighted Island -&gt; Earned Fear Cards -&gt; <strong>Ravage</strong> (Invaders deal 1/2/3 dmg; net 2+ dmg adds Blight &amp; kills Dahan; surviving Dahan counterattack for 2 dmg each!) -&gt; <strong>Build</strong> (Town if Cities &gt;= Towns, else City) -&gt; <strong>Explore</strong> (1 Explorer into matching lands adjacent to Coast/Town/City) -&gt; Advance Cards.
              </li>
              <li>
                <strong>Slow Powers</strong>: Resolve played Slow cards &amp; Slow Innate Powers.
              </li>
              <li>
                <strong>Time Passes</strong>: Damage heals, Defend resets, played cards move to Discard.
              </li>
            </ol>
          </div>

          <div>
            <strong style={{ color: '#6ee7b7' }}>How to Win (Terror Levels):</strong>
            <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
              <li><strong>Terror Level I</strong>: Destroy all Invaders (Explorers, Towns, Cities).</li>
              <li><strong>Terror Level II</strong> (3+ Fear Cards): Destroy all Towns &amp; Cities.</li>
              <li><strong>Terror Level III</strong> (6+ Fear Cards): Destroy all Cities.</li>
              <li><strong>Fear Victory</strong> (9 Fear Cards): Empty the Fear Deck for instant victory!</li>
            </ul>
          </div>

          <div>
            <strong style={{ color: '#fda4af' }}>How You Lose:</strong> Blight Pool empties after Blighted Island flips, any Spirit has 0 Presence left on the island, or the Invader Deck runs empty.
          </div>

          <div>
            <strong style={{ color: '#7dd3fc' }}>Key Mechanics:</strong>
            <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
              <li><strong>Invader HP &amp; Fear</strong>: Explorer = 1 HP (0 Fear), Town = 2 HP (1 Fear when destroyed), City = 3 HP (2 Fear when destroyed).</li>
              <li><strong>Sacred Site</strong>: Any land with 2+ of your Presence (marked with a golden dashed ring on the map). <em>River Surges in Sunlight</em> counts even 1 Presence in Wetlands as a Sacred Site!</li>
              <li><strong>Hot-Seat Play</strong>: Switch freely between Spirits using the player tabs along the bottom dock.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
