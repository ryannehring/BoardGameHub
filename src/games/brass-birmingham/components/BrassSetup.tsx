import React from 'react';
import { ArrowLeft, Factory, Shuffle, Wifi } from 'lucide-react';
import { SeedInputRow } from '../../../hub/SeedControls';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { BRASS_ASSETS } from '../assets';
import { PLAYER_PALETTES } from '../data';
import type { BrassState, PlayerSetupConfig } from '../types';

interface BrassSetupScreenProps {
  lan: ReturnType<typeof useLanRoom<BrassState>>;
  isLanHost: boolean;
  playerCount: 2 | 3 | 4;
  setPlayerCount: (n: 2 | 3 | 4) => void;
  seats: PlayerSetupConfig[];
  setSeats: React.Dispatch<React.SetStateAction<PlayerSetupConfig[]>>;
  seedInput: string;
  setSeedInput: (s: string) => void;
  lanPlayerName: string;
  setLanPlayerName: (s: string) => void;
  lanRoomInput: string;
  setLanRoomInput: (s: string) => void;
  onSwapSeats: (a: number, b: number) => void;
  onStartLocal: () => void;
  onStartLanGame: () => void;
  onBackHome: () => void;
}

export const BrassSetupScreen: React.FC<BrassSetupScreenProps> = ({
  lan,
  isLanHost,
  playerCount,
  setPlayerCount,
  seats,
  setSeats,
  seedInput,
  setSeedInput,
  lanPlayerName,
  setLanPlayerName,
  lanRoomInput,
  setLanRoomInput,
  onSwapSeats,
  onStartLocal,
  onStartLanGame,
  onBackHome,
}) => (
  <div
    className="bb-shell bb-setup-screen"
    style={{ backgroundImage: `url(${BRASS_ASSETS.playmat})` }}
  >
    <div className="bb-setup-card">
      <div className="bb-setup-banner">
        <img src={BRASS_ASSETS.cover} alt="Brass: Birmingham" className="bb-setup-cover-img" />
        <div className="bb-setup-banner-overlay">
          <button type="button" className="bb-back-pill" onClick={onBackHome}>
            <ArrowLeft size={14} /> Board Game Hub
          </button>
          <span className="bb-era-badge">ROXLEY · MARTIN WALLACE · 1770–1870</span>
          <h1>Brass: Birmingham</h1>
          <p>
            Build cotton mills, coal mines, iron works, potteries, and breweries across the
            West Midlands through the Canal and Rail Eras.
          </p>
        </div>
      </div>

      {lan.roomId && lan.lobby ? (
        <div className="bb-setup-body">
          <div className="bb-lan-head">
            <div>
              <h3>
                <Wifi size={16} /> LAN Room <strong>{lan.roomId}</strong>
              </h3>
              <p className="bb-muted">
                {lan.connected ? `${lan.clientsCount} connected` : 'Reconnecting…'} · Share the URL or room code to invite rivals.
              </p>
            </div>
            <button type="button" className="bb-btn" onClick={lan.leaveRoom}>
              Leave Room
            </button>
          </div>
          <div className="bb-seat-list">
            {lan.lobby.members.map((m, idx) => (
              <div key={m.clientId} className="bb-seat-row">
                <span className="bb-order-badge" style={{ borderColor: PLAYER_PALETTES[idx % 4].color }}>
                  {idx === 0 ? '1st' : idx === 1 ? '2nd' : idx === 2 ? '3rd' : '4th'}
                </span>
                <img src={BRASS_ASSETS.portraits[idx % 4]} alt="" className="bb-setup-portrait" />
                <strong style={{ flex: 1 }}>{m.name}</strong>
                <span className="bb-pill">Human</span>
              </div>
            ))}
          </div>
          <div className="bb-setup-row">
            <label className="bb-label">Total Seats (empty filled with AI):</label>
            <div className="bb-count-pills">
              {([2, 3, 4] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`bb-count-pill${playerCount === n ? ' is-active' : ''}`}
                  onClick={() => setPlayerCount(n)}
                  disabled={!isLanHost}
                >
                  {n} Players
                </button>
              ))}
            </div>
          </div>
          <SeedInputRow value={seedInput} onChange={setSeedInput} />
          {lan.error && <div className="bb-error-banner">{lan.error}</div>}
          {isLanHost ? (
            <button type="button" className="bb-btn is-primary is-lg" onClick={onStartLanGame}>
              Launch LAN Match
            </button>
          ) : (
            <p className="bb-muted">Waiting for host to start the Industrial Revolution…</p>
          )}
        </div>
      ) : (
        <div className="bb-setup-body">
          <div className="bb-setup-row">
            <label className="bb-label">Player Count (scales deck, merchants &amp; rounds):</label>
            <div className="bb-count-pills">
              {([2, 3, 4] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`bb-count-pill${playerCount === n ? ' is-active' : ''}`}
                  onClick={() => setPlayerCount(n)}
                >
                  {n}P · {n === 2 ? '40 cards / 10 rds' : n === 3 ? '54 cards / 9 rds' : '64 cards / 8 rds'}
                </button>
              ))}
            </div>
          </div>

          <div className="bb-seat-list">
            {seats.slice(0, playerCount).map((seat, idx) => {
              const pal = PLAYER_PALETTES[idx];
              return (
                <div key={idx} className="bb-seat-row">
                  <span className="bb-order-badge" style={{ borderColor: pal.color, color: pal.color }}>
                    {idx === 0 ? '1st' : idx === 1 ? '2nd' : idx === 2 ? '3rd' : '4th'}
                  </span>
                  <img
                    src={BRASS_ASSETS.portraits[idx]}
                    alt=""
                    className="bb-setup-portrait"
                    style={{ borderColor: pal.color }}
                  />
                  <input
                    type="text"
                    className="bb-name-input"
                    value={seat.name}
                    aria-label={`Player ${idx + 1} name`}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSeats((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, name: val } : s))
                      );
                    }}
                  />
                  <button
                    type="button"
                    className={`bb-role-toggle${seat.ai ? ' is-ai' : ''}`}
                    onClick={() =>
                      setSeats((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, ai: !s.ai } : s))
                      )
                    }
                  >
                    {seat.ai ? 'AI Rival' : 'Human'}
                  </button>
                  {idx < playerCount - 1 && (
                    <button
                      type="button"
                      className="bb-swap-btn"
                      title="Swap seat order"
                      onClick={() => onSwapSeats(idx, idx + 1)}
                    >
                      ⇄
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <SeedInputRow value={seedInput} onChange={setSeedInput} />

          <div className="bb-setup-actions">
            <button type="button" className="bb-btn is-primary is-lg" onClick={onStartLocal}>
              <Factory size={16} /> Start Industrial Era
            </button>
            <button
              type="button"
              className="bb-btn"
              onClick={() => {
                setSeats((prev) => {
                  const slice = [...prev.slice(0, playerCount)];
                  slice.push(slice.shift()!);
                  return [...slice, ...prev.slice(playerCount)];
                });
              }}
            >
              <Shuffle size={14} /> Rotate Seats
            </button>
          </div>

          <div className="bb-lan-divider">
            <span>OR PLAY OVER LAN</span>
          </div>

          <div className="bb-lan-bar">
            <input
              type="text"
              className="bb-name-input"
              placeholder="Your name"
              value={lanPlayerName}
              onChange={(e) => setLanPlayerName(e.target.value)}
            />
            <input
              type="text"
              className="bb-name-input"
              placeholder="Room code (e.g. BRASS1)"
              value={lanRoomInput}
              onChange={(e) => setLanRoomInput(e.target.value.toUpperCase())}
            />
            <button
              type="button"
              className="bb-btn"
              onClick={() => lan.createLobby(lanRoomInput || 'BRASS1', lanPlayerName)}
            >
              Create LAN
            </button>
            <button
              type="button"
              className="bb-btn"
              onClick={() => lan.joinRoom(lanRoomInput || 'BRASS1', lanPlayerName)}
            >
              Join LAN
            </button>
          </div>
          {lan.error && <div className="bb-error-banner">{lan.error}</div>}
        </div>
      )}
    </div>
  </div>
);
