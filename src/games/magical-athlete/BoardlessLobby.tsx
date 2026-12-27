import React from 'react';
import { Bot, Check, Flag, Plus, Smartphone, UserMinus, Wifi } from 'lucide-react';
import { JackboxJoinCard } from '../../hub/JackboxJoinCard';
import type { LobbyState } from '../../hub/lanSync';
import { EDITION_META, MAX_PLAYERS, MIN_PLAYERS, PLAYER_COLORS } from './data';
import { buildLobbySeats } from './lobbySeats';
import type { EditionMode } from './types';

interface BoardlessLobbyProps {
  roomId: string;
  lobby: LobbyState;
  clientId: string;
  connected: boolean;
  error: string | null;
  edition: EditionMode;
  bots: number;
  /** The name typed so far: saving it to the room is debounced. */
  name: string;
  onName: (name: string) => void;
  onColor: (colorId: string) => void;
  onReady: (ready: boolean) => void;
  onSettings: (settings: { edition?: EditionMode; aiBots?: number }) => void;
  onKick: (clientId: string) => void;
  onStart: () => void;
  onLeave: () => void;
}

/** Waiting room for a match without a shared board: the host is a player like everyone else. */
export const BoardlessLobby: React.FC<BoardlessLobbyProps> = ({
  roomId,
  lobby,
  clientId,
  connected,
  error,
  edition,
  bots,
  name,
  onName,
  onColor,
  onReady,
  onSettings,
  onKick,
  onStart,
  onLeave,
}) => {
  const isHost = lobby.hostClientId === clientId;
  const me = lobby.members.find((m) => m.clientId === clientId);
  const hostName = lobby.members.find((m) => m.clientId === lobby.hostClientId)?.name ?? 'the host';
  const seats = buildLobbySeats(lobby.members, bots);
  const botCount = seats.filter((s) => s.isAi).length;
  const mySeat = seats.find((s) => s.clientId === clientId);
  const takenColors = new Set(
    seats.filter((s) => !s.isAi && s.clientId !== clientId).map((s) => s.colorId)
  );

  return (
    <div className="ma-root">
      <header className="ma-topbar">
        <div className="ma-brand">
          <Flag size={18} color="#fde047" />
          <span className="ma-brand-title">MAGICAL ATHLETE</span>
          <span className="ma-pill is-phone">
            <Smartphone size={12} /> EVERYONE ON THEIR OWN SCREEN
          </span>
          <span className="ma-pill">
            <Wifi size={12} color={connected ? '#4ade80' : '#f87171'} /> ROOM {roomId}
          </span>
        </div>
        <div className="ma-topbar-right">
          <button type="button" className="ma-btn is-sm" onClick={onLeave}>
            Leave
          </button>
        </div>
      </header>

      <div className="ma-setup-wrap">
        {error && (
          <div className="ma-panel" style={{ borderColor: '#ef4444', color: '#fecaca' }} role="alert">
            {error}
          </div>
        )}

        <div className="ma-tv-lobby-grid">
          <div className="ma-lobby-col">
            <div className="ma-panel ma-lobby-col">
              <label className="ma-lobby-col" style={{ gap: 6 }}>
                <strong className="ma-lobby-label">Your Name</strong>
                <input
                  type="text"
                  className="ma-input"
                  maxLength={20}
                  value={name}
                  placeholder="Enter your name…"
                  onChange={(e) => onName(e.target.value)}
                />
              </label>
              <strong className="ma-lobby-label">Team Color</strong>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                {PLAYER_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`ma-btn is-sm${mySeat?.colorId === c.id ? ' is-gold' : ''}`}
                    style={{ borderColor: c.hex }}
                    aria-pressed={mySeat?.colorId === c.id}
                    disabled={takenColors.has(c.id)}
                    title={takenColors.has(c.id) ? 'Taken by another player' : undefined}
                    onClick={() => onColor(c.id)}
                  >
                    {c.emblem} {c.name.split(' ')[0]}
                  </button>
                ))}
              </div>
              {!isHost && (
                <button
                  type="button"
                  className={`ma-btn ${me?.ready ? 'is-success' : 'is-gold'}`}
                  onClick={() => onReady(!me?.ready)}
                >
                  <Check size={15} /> {me?.ready ? 'Ready! (Tap to Unready)' : 'I’m Ready!'}
                </button>
              )}
            </div>

            <JackboxJoinCard
              gameType="magical-athlete"
              roomId={roomId}
              view={null}
              qrSize={170}
              title="Invite Your Friends"
              subtitle="Scan the code or send the link. It works on phones, tablets and computers."
            />
          </div>

          <div className="ma-panel ma-lobby-col">
            <div>
              <div className="ma-lobby-kicker">STARTING GRID</div>
              <h2 style={{ margin: '2px 0 0', fontSize: 20 }}>
                {lobby.members.length} Player{lobby.members.length === 1 ? '' : 's'}
                {botCount > 0 ? ` + ${botCount} AI` : ''} ({seats.length}/{MAX_PLAYERS})
              </h2>
            </div>

            <div className="ma-seat-grid">
              {seats.map((s) => {
                const color = PLAYER_COLORS.find((c) => c.id === s.colorId) ?? PLAYER_COLORS[0];
                const isMe = s.clientId === clientId;
                const seatIsHost = s.clientId === lobby.hostClientId;
                const ready = lobby.members.find((m) => m.clientId === s.clientId)?.ready;
                return (
                  <div key={s.id} className="ma-lobby-seat" style={{ borderColor: color.hex }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>
                        {s.isAi ? '🤖' : color.emblem} {s.name}
                        {isMe ? ' (You)' : ''}
                      </strong>
                      {isHost && !isMe && s.clientId && (
                        <button
                          type="button"
                          className="ma-btn is-sm"
                          style={{ padding: '2px 5px' }}
                          aria-label={`Remove ${s.name}`}
                          onClick={() => onKick(s.clientId!)}
                        >
                          <UserMinus size={12} />
                        </button>
                      )}
                    </div>
                    <span style={{ fontSize: 11, color: ready || seatIsHost ? '#86efac' : '#94a3b8' }}>
                      {s.isAi ? 'AI Bot' : seatIsHost ? 'Host' : ready ? 'Ready!' : 'Joined'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div style={{ fontSize: 12, color: '#94a3b8' }}>
              Draft order is randomized when the tournament starts.
            </div>

            {isHost ? (
              <>
                <strong className="ma-lobby-label">EDITION &amp; TRACKS</strong>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(['combined', 'original', 'second_wind'] as EditionMode[]).map((ed) => (
                    <button
                      key={ed}
                      type="button"
                      className={`ma-btn is-sm${edition === ed ? ' is-gold' : ''}`}
                      aria-pressed={edition === ed}
                      onClick={() => onSettings({ edition: ed })}
                    >
                      {ed === 'combined' ? 'All-Stars (72)' : ed === 'original' ? 'Original (36)' : 'Second Wind (36)'}
                    </button>
                  ))}
                </div>
                <div style={{ fontSize: 12, color: '#cbd5e1' }}>{EDITION_META[edition].description}</div>
                <div className="ma-bot-row">
                  <strong style={{ fontSize: 13 }}>
                    <Bot size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                    AI Opponents: {botCount}
                  </strong>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="ma-btn is-sm"
                      aria-label="Remove a bot"
                      disabled={botCount <= 0}
                      onClick={() => onSettings({ aiBots: botCount - 1 })}
                    >
                      −
                    </button>
                    <button
                      type="button"
                      className="ma-btn is-sm"
                      disabled={seats.length >= MAX_PLAYERS}
                      onClick={() => onSettings({ aiBots: botCount + 1 })}
                    >
                      <Plus size={13} /> Bot
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  className="ma-btn is-gold"
                  style={{ padding: '12px 18px', fontSize: 15 }}
                  disabled={seats.length < MIN_PLAYERS}
                  onClick={onStart}
                >
                  <Flag size={16} />{' '}
                  {seats.length < MIN_PLAYERS
                    ? 'Invite a Friend or Add a Bot'
                    : `Start Tournament (${seats.length} Players)`}
                </button>
              </>
            ) : (
              <div style={{ fontSize: 13, color: '#cbd5e1' }}>
                <strong style={{ color: '#fde047' }}>{EDITION_META[edition].name}</strong>. Waiting for{' '}
                {hostName} to start the tournament…
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
