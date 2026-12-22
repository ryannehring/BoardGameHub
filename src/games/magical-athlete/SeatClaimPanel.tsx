import React from 'react';
import type { MagicalAthleteState } from './types';

/** Shown to anyone in a running room without a seat, such as a phone that reloaded the page. */
export const SeatClaimPanel: React.FC<{
  state: MagicalAthleteState;
  seatOwners: Record<string, string>;
  onClaimSeat: (playerId: string, force?: boolean) => void;
}> = ({ state, seatOwners, onClaimSeat }) => (
  <div className="ma-panel">
    <h3 style={{ margin: '0 0 6px', color: '#fde047' }}>Claim Your Racer Seat</h3>
    <p style={{ margin: '0 0 10px', fontSize: 12.5, color: '#cbd5e1' }}>
      Tap your name to play from this device:
    </p>
    <div className="ma-target-grid">
      {state.players
        .filter((p) => !p.isAi)
        .map((p) => {
          const taken = Boolean(seatOwners[p.id]);
          return (
            <button key={p.id} type="button" className="ma-target-btn" onClick={() => onClaimSeat(p.id, true)}>
              <strong>{p.emblem} {p.name}</strong>
              <span style={{ color: taken ? '#fde68a' : '#86efac' }}>{taken ? 'Reclaim Seat' : 'Open Seat'}</span>
            </button>
          );
        })}
    </div>
  </div>
);
