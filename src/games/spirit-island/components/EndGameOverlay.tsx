import React from 'react';
import { Award, BookOpen, RotateCcw, Skull, X } from 'lucide-react';
import { GameState } from '../engine/types';
import { PRUSSIA } from '../engine/prussia';
import { ALL_ELEMENTS } from '../engine/types';
import { ElementIcon } from './ElementIcon';
import { TableDialog } from './TableDialog';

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
    <TableDialog label={isWin ? 'Victory for the spirits' : 'The island has fallen'} maxWidth={520}>
      <div style={{ textAlign: 'center' }}>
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
    </TableDialog>
  );
};

interface RulesHelpModalProps {
  open: boolean;
  state: GameState;
  onClose: () => void;
}

export const RulesHelpModal: React.FC<RulesHelpModalProps> = ({
  open,
  state,
  onClose,
}) => {
  if (!open) return null;
  const [first, second, third] = PRUSSIA[state.prussiaLevel ?? 0].fear;

  return (
    <TableDialog label="Spirit Island Quick Rules" onDismiss={onClose} maxWidth={650}>
      <div className="si-rules-heading">
        <h2 className="modal-title"><BookOpen size={20} /> Spirit Island Quick Rules</h2>
        <button type="button" className="btn btn-ghost" aria-label="Close rules" onClick={onClose}><X size={17} /></button>
      </div>
      <div className="si-table-guide">
        <section>
          <h3>Your hand</h3>
          <p>Select a card face to read it. The number at the upper left is its Energy cost. The symbols down the side are the elements it grants while in play. Look below the illustration for speed, range, and target.</p>
          <div className="si-guide-elements">{ALL_ELEMENTS.map(element =>
            <ElementIcon key={element} element={element} size={22} showLabel />)}</div>
        </section>
        <section>
          <h3>Playing a turn</h3>
          <ol>
            <li><strong>Spirit phase.</strong> Choose Growth, collect Energy, and play cards within your Energy and card-play limits. You can return a card to your hand before you finish planning.</li>
            <li><strong>Fast powers.</strong> Resolve your available Fast cards and innate powers. When a power needs a target land, select one of the highlighted lands.</li>
            <li><strong>Invader phase.</strong> Resolve Blighted Island effects and earned Fear cards. Invaders then Ravage, Build, and Explore in the lands shown on their cards. Two or more undefended damage adds Blight. Surviving Dahan normally deal two damage each in return.</li>
            <li><strong>Slow powers.</strong> Resolve available Slow powers before advancing. When time passes, damage heals, Defend expires, and played cards go to your discard.</li>
          </ol>
        </section>
        <details><summary>Victory and defeat</summary>
          <p>At Terror I, destroy every Invader. After {first} Fear cards, destroy every Town and City. After {first + second}, destroy every City. Earn all {first + second + third} Fear cards for an immediate victory.</p>
          <p>You lose if a Spirit has no Presence left on the island, the Invaders must Explore with an empty deck, or the final Blight pool runs out.</p>
        </details>
        <details><summary>Pieces and special rules</summary>
          <ul>
            <li>Explorers have 1 health, Towns 2, and Cities 3. Destroying a Town generates 1 Fear. Destroying a City generates 2.</li>
            <li>Two or more of your Presence in a land form a Sacred Site. River Surges in Sunlight also treats a single Presence in Wetlands as a Sacred Site.</li>
            {state.prussiaLevel != null && <li>Brandenburg-Prussia’s Land Rush adds a Town on each settled board before Explore when the Stage II Escalation symbol appears.</li>}
            {state.useBranchAndClawPowers && <li>A Wilds token prevents one Explore that would add an Explorer. A Disease token prevents one Build. Remove the token when it prevents the action.</li>}
            {state.useBranchAndClawPowers && <li>An Invader with Strife loses one Strife instead of dealing Damage when it Ravages. Beasts do nothing by themselves, but many powers and Fear cards use them.</li>}
          </ul>
        </details>
      </div>
    </TableDialog>
  );
};
