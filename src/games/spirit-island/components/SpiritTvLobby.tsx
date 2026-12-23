import React from 'react';
import { Check, LogOut, Play, Shield, UserMinus } from 'lucide-react';
import { JackboxJoinCard } from '../../../hub/JackboxJoinCard';
import type { LobbyState } from '../../../hub/lanSync';
import { SPIRITS } from '../engine/spirits';
import type { SpiritId } from '../engine/types';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { MatchOptions, readMatchOptions, type SpiritMatchOptions } from './MatchOptions';
import { SpiritPortrait } from './SpiritPortrait';
import './spiritTv.css';

interface SpiritTvLobbyProps {
  roomId: string;
  lobby: LobbyState;
  /** False on a second screen that only watches. */
  isHost: boolean;
  errorMsg: string | null;
  onToggleBlightedCard: (enabled: boolean) => void;
  onMatchOptions: (patch: Partial<SpiritMatchOptions>) => void;
  onKick: (clientId: string) => void;
  onStart: () => void;
  onLeave: () => void;
}

const SEATS = [0, 1, 2, 3];

/** The TV before the game: join code, who is in, and the match options. Spirits are picked on the phones. */
export function SpiritTvLobby({ roomId, lobby, isHost, errorMsg, onToggleBlightedCard, onMatchOptions, onKick, onStart, onLeave }: SpiritTvLobbyProps) {
  const members = lobby.members;
  const choosing = members.filter(m => !m.spiritId || !m.boardId);
  const canStart = members.length > 0 && choosing.length === 0;
  const blighted = lobby.useBlightedIslandCard ?? true;
  return <div className="setup-screen si-preparation si-tv-lobby"
    style={{ '--si-tabletop-bg': `url(${SPIRIT_ISLAND_DELUXE_ASSETS.tabletopBg})` } as React.CSSProperties}>
    <div className="setup-container">
      <header>
        <h1>Join with your phone</h1>
        <button type="button" className="btn btn-ghost" onClick={onLeave}><LogOut size={16} /> {isHost ? 'Close room' : 'Leave'}</button>
      </header>
      {errorMsg && <p role="alert" className="si-tv-lobby-error">{errorMsg}</p>}
      <div className="si-tv-lobby-grid">
        <JackboxJoinCard gameType="spirit-island" roomId={roomId} qrSize={240} title="Scan to pick your Spirit"
          subtitle="Your cards and choices stay on your phone. The island stays up here." />
        <ul className="si-tv-lobby-seats" aria-label="Players">
          {SEATS.map(index => {
            const m = members[index];
            if (!m) return <li key={index} className="is-open">Open seat</li>;
            const spirit = m.spiritId ? SPIRITS[m.spiritId as SpiritId] : null;
            return <li key={m.clientId} style={{ borderColor: spirit?.color }}>
              {spirit ? <SpiritPortrait id={spirit.id} /> : <i />}
              <div><strong>{m.name}</strong><span>{spirit ? `${spirit.name}, Board ${m.boardId ?? '?'}` : 'Choosing a Spirit'}</span></div>
              {m.ready && <Check size={22} color="#6ee7b7" aria-label="Ready" />}
              {isHost && <button type="button" className="btn btn-ghost btn-sm" aria-label={`Remove ${m.name}`} onClick={() => onKick(m.clientId)}><UserMinus size={15} /></button>}
            </li>;
          })}
        </ul>
      </div>
      <div className="dash-card-panel si-tv-lobby-options">
        <label><input type="checkbox" checked={blighted} disabled={!isHost} onChange={event => onToggleBlightedCard(event.target.checked)} />
          <Shield size={15} color="#f59e0b" /> Use Blighted Island Card</label>
        <MatchOptions value={readMatchOptions(lobby.settings)} onChange={isHost ? onMatchOptions : undefined} />
      </div>
      {isHost && <button type="button" className="btn btn-primary si-tv-lobby-start" disabled={!canStart} onClick={onStart}>
        <Play size={20} /> {canStart ? `Start with ${members.length} ${members.length === 1 ? 'Spirit' : 'Spirits'}`
          : members.length ? `Waiting for ${choosing.map(m => m.name).join(', ')} to choose` : 'Waiting for players'}
      </button>}
    </div>
  </div>;
}
