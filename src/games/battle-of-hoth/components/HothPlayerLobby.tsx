import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { LobbyState } from '../../../hub/lanSync';
import { TableDialog } from '../../../hub/TableDialog';
import { HOTH_EMBLEM_IMG } from '../hothAssets';
import { ScenarioMiniMap } from '../HothBoard';
import { HOTH_DELUXE_ASSETS } from '../hothCutoutAssets';
import { SCENARIO_BY_ID, type HothState, type ScenarioId, type Side } from '../hothEngine';
import { seatsBySide, sideName } from '../tvStatus';
import './hothTv.css';

interface HothPlayerLobbyProps {
  roomId: string;
  lobby: LobbyState;
  clientId: string;
  error: string | null;
  scenarioId: ScenarioId;
  onUpdateMe: (patch: { name?: string; meta?: { side: Side } }) => void;
  onLeave: () => void;
}

/** A player's own screen in a TV room before the battle: name and side. */
export const HothPlayerLobby: React.FC<HothPlayerLobbyProps> = ({
  roomId, lobby, clientId, error, scenarioId, onUpdateMe, onLeave,
}) => {
  const me = lobby.members.find((m) => m.clientId === clientId);
  const [name, setName] = useState<string | null>(null);
  const seats = seatsBySide(lobby.members);
  const scenario = SCENARIO_BY_ID[scenarioId];
  return (
    <div
      className="hoth-shell"
      style={{ '--hoth-tabletop-bg': `url(${HOTH_DELUXE_ASSETS.tabletopBg})` } as React.CSSProperties}
    >
      <div className="hoth-setup-container hoth-join" style={{ maxWidth: 820 }}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onLeave}>
          <ArrowLeft size={14} /> Leave room {roomId}
        </button>
        <div className="hoth-board-card hoth-join-grid">
          <div>
            {error && <p role="alert" className="hoth-join-error">{error}</p>}
            {me ? (
              <>
                <label>
                  Your name
                  <input
                    className="setup-input"
                    maxLength={24}
                    value={name ?? me.name}
                    onChange={(e) => {
                      setName(e.target.value);
                      onUpdateMe({ name: e.target.value });
                    }}
                  />
                </label>
                <div role="group" aria-label="Your side" className="hoth-join-sides">
                  {(['rebel', 'empire'] as const).map((side) => {
                    const owner = seats[side];
                    const mine = owner === me;
                    const taken = !mine && owner?.meta?.side === side;
                    return (
                      <button
                        key={side}
                        type="button"
                        aria-pressed={mine}
                        disabled={taken}
                        className={`is-${side}`}
                        onClick={() => onUpdateMe({ meta: { side } })}
                      >
                        <img src={HOTH_EMBLEM_IMG[side]} alt="" />
                        <strong>{sideName(side)}</strong>
                        <span>{mine ? 'You' : owner ? owner.name : 'Open'}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="hoth-join-wait">Start the battle on the TV.</p>
              </>
            ) : (
              <p className="hoth-join-wait">You are not in this room. Scan the code on the TV to join.</p>
            )}
          </div>
          <div className="hoth-join-mission">
            <strong>{scenario.name}</strong>
            <ScenarioMiniMap scenario={scenario} />
            <p>{scenario.briefing}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

interface HothSeatClaimProps {
  state: HothState;
  seatOwners: Record<string, string>;
  error: string | null;
  onClaim: (playerId: string, force: boolean) => void;
  onLeave: () => void;
}

/** Shown to a device in a TV room that holds no seat, such as a phone that was closed and scanned again. */
export const HothSeatClaim: React.FC<HothSeatClaimProps> = ({ state, seatOwners, error, onClaim, onLeave }) => (
  <TableDialog label="Take your seat" maxWidth={440} className="bgh-dialog hoth-claim">
    <h2>Take your seat</h2>
    {error && <p role="alert" className="hoth-join-error">{error}</p>}
    <div className="hoth-join-sides">
      {state.players.map((p) => (
        <button key={p.id} type="button" className={`is-${p.side}`} onClick={() => onClaim(p.id, Boolean(seatOwners[p.id]))}>
          <img src={HOTH_EMBLEM_IMG[p.side]} alt="" />
          <strong>{p.name}</strong>
          <span>{seatOwners[p.id] ? 'Play here' : 'Open seat'}</span>
        </button>
      ))}
    </div>
    <button type="button" className="btn btn-ghost" onClick={onLeave}>Leave room</button>
  </TableDialog>
);
