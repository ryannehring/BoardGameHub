import React from 'react';
import { Award, RotateCcw, ScrollText, X } from 'lucide-react';
import { PuertoRicoState } from '../types';

interface PrChronicleDrawerProps {
  log: PuertoRicoState['log'];
  onClose: () => void;
}

export const PrChronicleDrawer: React.FC<PrChronicleDrawerProps> = ({ log, onClose }) => (
  <div
    className="pr-drawer-backdrop"
    role="dialog"
    aria-modal="true"
    aria-label="San Juan Action Chronicle"
    onClick={onClose}
  >
    <div className="pr-chronicle-drawer" onClick={(e) => e.stopPropagation()}>
      <div className="pr-drawer-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ScrollText size={17} color="#fde047" />
          <div>
            <div className="font-display" style={{ fontSize: 17, color: '#fef3c7', fontWeight: 800 }}>
              San Juan Chronicle
            </div>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>
              {log.length} recorded maritime events
            </div>
          </div>
        </div>
        <button
          type="button"
          className="pr-help-close"
          onClick={onClose}
          aria-label="Close Chronicle drawer"
        >
          <X size={16} />
        </button>
      </div>
      <div className="pr-drawer-list">
        {log.map((entry) => (
          <div key={entry.id} className={`pr-log-entry cat-${entry.category}`}>
            <span className="pr-log-round">R{entry.round}</span>
            {entry.message}
          </div>
        ))}
      </div>
    </div>
  </div>
);

interface PrSeatClaimModalProps {
  players: PuertoRicoState['players'];
  seatOwners: Record<string, string>;
  clientId: string;
  onClaimSeat: (playerId: string, force: boolean) => void;
}

export const PrSeatClaimModal: React.FC<PrSeatClaimModalProps> = ({
  players,
  seatOwners,
  clientId,
  onClaimSeat,
}) => (
  <div className="pr-modal-backdrop">
    <div className="modal-card pr-panel pr-panel-gold" style={{ maxWidth: 460 }}>
      <h2 className="modal-title">Claim Your Governor Seat</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {players.map((p) => {
          const taken = Boolean(seatOwners[p.id] && seatOwners[p.id] !== clientId);
          return (
            <div
              key={p.id}
              className="pr-panel"
              style={{
                padding: '10px 14px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <strong>{p.name}</strong>
              <button
                type="button"
                className={`btn btn-sm ${taken ? 'btn-ghost' : 'btn-primary'}`}
                onClick={() => onClaimSeat(p.id, taken)}
              >
                {taken ? 'Reclaim' : `Play as ${p.name}`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  </div>
);

interface PrGameOverModalProps {
  state: PuertoRicoState;
  onRematch: () => void;
  onLeaveOrReset: () => void;
  onBackHome: () => void;
}

export const PrGameOverModal: React.FC<PrGameOverModalProps> = ({
  state,
  onRematch,
  onLeaveOrReset,
  onBackHome,
}) => {
  if (!state.finalScores) return null;
  return (
    <div className="pr-modal-backdrop">
      <div
        className="modal-card pr-panel pr-panel-gold"
        style={{ maxWidth: 560, textAlign: 'center' }}
      >
        <Award size={46} color="#fde047" style={{ marginBottom: 6 }} />
        <h2 className="modal-title" style={{ color: '#fef3c7', fontSize: 28 }}>
          {state.winnerIndices.map((i) => state.players[i].name).join(' & ')} WINS!
        </h2>
        <p className="modal-subtitle">
          Triggered by: {state.endGameReasons.join(' • ')}
        </p>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            marginBottom: 16,
            textAlign: 'left',
          }}
        >
          {state.finalScores.map((sc, rank) => (
            <div
              key={sc.playerId}
              className="pr-panel"
              style={{
                padding: '10px 14px',
                borderColor: rank === 0 ? '#fde047' : 'rgba(212,166,74,0.3)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <div>
                <div
                  style={{
                    fontWeight: 800,
                    color: rank === 0 ? '#fde047' : '#f8fafc',
                    fontSize: 14,
                  }}
                >
                  #{rank + 1} {sc.name}
                </div>
                <div style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                  Chips: {sc.vpChips} + Buildings: {sc.buildingVp}
                  {sc.largeBuildingBonusVp > 0
                    ? ` + Large Bonus: ${sc.largeBuildingBonusVp}`
                    : ''}{' '}
                  • Tie-Breaker: {sc.tieBreaker}
                </div>
                {sc.largeBuildingDetails.length > 0 && (
                  <div style={{ fontSize: 10.5, color: '#fde68a' }}>
                    {sc.largeBuildingDetails.join(' • ')}
                  </div>
                )}
              </div>
              <div
                className="font-display"
                style={{ fontSize: 24, fontWeight: 900, color: '#fde047' }}
              >
                {sc.totalVp} VP
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
          <button type="button" className="btn btn-primary" onClick={onRematch}>
            <RotateCcw size={14} /> Rematch
          </button>
          <button type="button" className="btn btn-ghost" onClick={onLeaveOrReset}>
            New Setup
          </button>
          <button type="button" className="btn btn-ghost" onClick={onBackHome}>
            Game Hub
          </button>
        </div>
      </div>
    </div>
  );
};
