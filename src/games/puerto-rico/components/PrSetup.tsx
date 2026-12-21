import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  Compass,
  Link2,
  Play,
  Radio,
  Ship,
  User,
  Users,
  Wifi,
} from 'lucide-react';
import {
  ActiveRoomSummary,
  LobbyState,
  sanitizeRoomCode,
} from '../../../hub/lanSync';
import { SeedInputRow } from '../../../hub/SeedControls';
import { GOOD_INFO, PR_ASSETS, SETUP_BY_PLAYERS } from '../data';
import { PuertoRicoState } from '../types';
import { PRHelpTarget, PuertoRicoHelpCard } from '../PuertoRicoHelpCard';

interface PrLanLobbyProps {
  lanRoomId: string;
  lobbyState: LobbyState;
  clientId: string;
  lanConnected: boolean;
  lanClientsCount: number;
  linkCopyState: 'copied' | 'failed' | null;
  errorMsg: string | null;
  onLeave: () => void;
  onCopyLink: () => void;
  onStartLobbyMatch: () => void;
  onToggleReady: (ready: boolean) => void;
}

export const PrLanLobby: React.FC<PrLanLobbyProps> = ({
  lanRoomId,
  lobbyState,
  clientId,
  lanConnected,
  lanClientsCount,
  linkCopyState,
  errorMsg,
  onLeave,
  onCopyLink,
  onStartLobbyMatch,
  onToggleReady,
}) => {
  const isHost = lobbyState.hostClientId === clientId;
  const me = lobbyState.members.find((m) => m.clientId === clientId);
  const canStart = lobbyState.members.length >= 2 && lobbyState.members.length <= 5;

  return (
    <div className="pr-shell">
      <div className="pr-setup-wrap" style={{ maxWidth: 820 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onLeave}>
            <ArrowLeft size={14} /> Leave Lobby
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onCopyLink}>
            {linkCopyState === 'copied' ? <Check size={13} color="#4ade80" /> : <Link2 size={13} />}{' '}
            {linkCopyState === 'copied' ? 'Invite Link Copied!' : linkCopyState === 'failed' ? 'Copy failed' : `Share Room ${lanRoomId}`}
          </button>
        </div>
        <div className="pr-panel pr-panel-gold" style={{ padding: 20 }}>
          <h1 className="font-display" style={{ margin: '0 0 6px', color: '#fde68a', fontSize: 28 }}>
            PUERTO RICO — LAN LOBBY ({lanRoomId})
          </h1>
          <p style={{ margin: '0 0 16px', fontSize: 13, color: '#cbd5e1' }}>
            2–5 Governors • Special Edition 1897 Table •{' '}
            {lanConnected ? `Connected (${lanClientsCount})` : 'Connecting...'}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
            {lobbyState.members.map((m, idx) => (
              <div
                key={m.clientId}
                className="pr-panel"
                style={{
                  padding: '10px 14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <strong style={{ color: '#fde68a' }}>
                    #{idx + 1} {m.name}
                  </strong>{' '}
                  {m.clientId === lobbyState.hostClientId && (
                    <span
                      style={{
                        fontSize: 10,
                        padding: '2px 6px',
                        borderRadius: 4,
                        background: 'rgba(250,204,21,0.2)',
                        color: '#fde047',
                      }}
                    >
                      HOST
                    </span>
                  )}
                </div>
                {m.clientId === clientId && (
                  <button
                    type="button"
                    className={`btn btn-sm ${m.ready ? 'btn-success' : 'btn-ghost'}`}
                    onClick={() => onToggleReady(!m.ready)}
                  >
                    {m.ready ? 'Ready ✓' : 'Mark Ready'}
                  </button>
                )}
              </div>
            ))}
          </div>
          {errorMsg && (
            <div style={{ color: '#fca5a5', fontSize: 12.5, marginBottom: 10 }}>{errorMsg}</div>
          )}
          {isHost ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!canStart}
              onClick={onStartLobbyMatch}
            >
              <Ship size={15} />{' '}
              {canStart
                ? `Start ${lobbyState.members.length}-Player Puerto Rico!`
                : 'Waiting for at least 2 Governors...'}
            </button>
          ) : (
            <div style={{ fontSize: 13, color: '#cbd5e1' }}>
              {me ? 'Waiting for the Host to launch the voyage...' : 'Joining lobby...'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface PrSetupProps {
  setupMode: 'ai' | 'local' | 'lan';
  playerCount: 2 | 3 | 4 | 5;
  playerNames: string[];
  seatAiFlags: boolean[];
  myName: string;
  roomCodeInput: string;
  activeRooms: ActiveRoomSummary[];
  seedInput: string;
  errorMsg: string | null;
  helpTarget: PRHelpTarget | null;
  onBackHome: () => void;
  onSelectSetupMode: (mode: 'ai' | 'local' | 'lan') => void;
  onSetPlayerCount: (count: 2 | 3 | 4 | 5) => void;
  onSetPlayerNames: (names: string[]) => void;
  onToggleSeatAi: (idx: number) => void;
  onSetMyName: (name: string) => void;
  onSetRoomCodeInput: (code: string) => void;
  onSetSeedInput: (seed: string) => void;
  onStartLocalOrAi: () => void;
  onCreateLobby: () => void;
  onJoinRoom: (roomId: string) => void;
  onSelectHelpTarget: (target: PRHelpTarget | null) => void;
}

export const PrSetup: React.FC<PrSetupProps> = ({
  setupMode,
  playerCount,
  playerNames,
  seatAiFlags,
  myName,
  roomCodeInput,
  activeRooms,
  seedInput,
  errorMsg,
  helpTarget,
  onBackHome,
  onSelectSetupMode,
  onSetPlayerCount,
  onSetPlayerNames,
  onToggleSeatAi,
  onSetMyName,
  onSetRoomCodeInput,
  onSetSeedInput,
  onStartLocalOrAi,
  onCreateLobby,
  onJoinRoom,
  onSelectHelpTarget,
}) => {
  const previewSetup = SETUP_BY_PLAYERS[playerCount];

  return (
    <div className="pr-shell">
      <div className="pr-setup-wrap">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onBackHome}>
            <ArrowLeft size={14} /> Back to Game Hub
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onSelectHelpTarget({ kind: 'guide', initialTab: 'rules' })}
          >
            <BookOpen size={14} /> Rules &amp; Building Guide
          </button>
        </div>

        <div className="pr-panel pr-panel-gold" style={{ overflow: 'hidden', marginBottom: 18 }}>
          <div className="pr-setup-hero">
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '3px 12px',
                borderRadius: 99,
                background: 'rgba(18, 12, 4, 0.82)',
                border: '1px solid rgba(245, 211, 130, 0.65)',
                color: '#fde68a',
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: '0.1em',
                marginBottom: 8,
              }}
            >
              <Compass size={13} /> SPECIAL EDITION 1897 • 2–5 PLAYERS
            </div>
            <h1
              className="font-display"
              style={{
                margin: '0 0 6px',
                fontSize: 42,
                color: '#fef3c7',
                textShadow: '0 3px 14px rgba(0,0,0,0.85)',
              }}
            >
              PUERTO RICO
            </h1>
            <p
              style={{
                margin: 0,
                fontSize: 14,
                color: '#e2e8f0',
                textShadow: '0 1px 6px rgba(0,0,0,0.9)',
              }}
            >
              Draft Roles • Cultivate Plantations • Construct San Juan • Ship Cargo for Victory Points
            </p>
          </div>

          <div style={{ padding: '18px 22px 22px' }}>
            <div className="pr-setup-tabs">
              <button
                type="button"
                className={`btn ${setupMode === 'ai' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => onSelectSetupMode('ai')}
              >
                <Bot size={15} /> Solo vs AI
              </button>
              <button
                type="button"
                className={`btn ${setupMode === 'local' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => onSelectSetupMode('local')}
              >
                <Users size={15} /> Local Pass-and-Play
              </button>
              <button
                type="button"
                className={`btn ${setupMode === 'lan' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => onSelectSetupMode('lan')}
              >
                <Wifi size={15} /> LAN Multiplayer
              </button>
            </div>

            {setupMode === 'lan' ? (
              <div
                style={{
                  maxWidth: 680,
                  margin: '0 auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div className="pr-panel" style={{ padding: '12px 16px' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#6ee7b7',
                      marginBottom: 8,
                    }}
                  >
                    <Radio size={14} /> ACTIVE PUERTO RICO LAN ROOMS
                  </div>
                  {activeRooms.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>
                      No open Puerto Rico rooms on your network yet. Host one below!
                    </p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {activeRooms.map((r) => (
                        <div
                          key={r.roomId}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '8px 12px',
                            borderRadius: 8,
                            background: 'rgba(8, 15, 24, 0.72)',
                          }}
                        >
                          <div>
                            <strong style={{ color: '#fde68a', marginRight: 8 }}>
                              {r.roomId}
                            </strong>
                            <span style={{ fontSize: 12, color: '#cbd5e1' }}>
                              {r.phase === 'lobby' ? 'Lobby Open' : `Round ${r.turn}`} •{' '}
                              {r.playersSummary.join(', ')}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="btn btn-success btn-sm"
                            onClick={() => onJoinRoom(r.roomId)}
                          >
                            Join
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pr-panel" style={{ padding: '16px 18px' }}>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: 12,
                      marginBottom: 12,
                    }}
                  >
                    <div>
                      <label
                        style={{
                          display: 'block',
                          fontSize: 11.5,
                          color: '#94a3b8',
                          marginBottom: 4,
                        }}
                      >
                        Your Governor Name
                      </label>
                      <input
                        className="setup-input"
                        value={myName}
                        onChange={(e) => onSetMyName(e.target.value)}
                      />
                    </div>
                    <div>
                      <label
                        style={{
                          display: 'block',
                          fontSize: 11.5,
                          color: '#94a3b8',
                          marginBottom: 4,
                        }}
                      >
                        Room Code
                      </label>
                      <input
                        className="setup-input"
                        style={{ textTransform: 'uppercase', fontWeight: 700 }}
                        value={roomCodeInput}
                        onChange={(e) => onSetRoomCodeInput(e.target.value)}
                      />
                    </div>
                  </div>
                  {errorMsg && (
                    <div style={{ color: '#fca5a5', fontSize: 12, marginBottom: 8 }}>
                      {errorMsg}
                    </div>
                  )}
                  <button type="button" className="btn btn-primary" onClick={onCreateLobby}>
                    <Play size={14} /> Host Puerto Rico Lobby ({sanitizeRoomCode(roomCodeInput)})
                  </button>
                </div>
              </div>
            ) : (
              <div>
                {/* Player count pills */}
                <div className="pr-setup-counts">
                  {([2, 3, 4, 5] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      className={`btn btn-sm ${playerCount === cnt ? 'btn-accent' : 'btn-ghost'}`}
                      onClick={() => onSetPlayerCount(cnt)}
                    >
                      {cnt}P {cnt === 2 ? '• 2P Variant' : cnt === 3 ? '• Classic' : ''}
                    </button>
                  ))}
                </div>

                {/* Official Setup Summary Bar */}
                <div className="pr-panel pr-setup-specs">
                  <div>
                    <div style={{ color: '#94a3b8', fontSize: 10 }}>VP CHIP POOL</div>
                    <strong style={{ color: '#fde68a', fontSize: 14 }}>
                      <img src={PR_ASSETS.vp5} alt="" className="pr-mini-token" />{' '}
                      {previewSetup.vpPool} VP Chips
                    </strong>
                  </div>
                  <div>
                    <div style={{ color: '#94a3b8', fontSize: 10 }}>COLONISTS</div>
                    <strong style={{ color: '#fdba74', fontSize: 14 }}>
                      {previewSetup.colonistSupply} Supply (+{playerCount} Ship)
                    </strong>
                  </div>
                  <div>
                    <div style={{ color: '#94a3b8', fontSize: 10 }}>CARGO SHIPS</div>
                    <strong style={{ color: '#7dd3fc', fontSize: 14 }}>
                      {previewSetup.shipCapacities.join(' / ')} Spaces
                    </strong>
                  </div>
                  <div>
                    <div style={{ color: '#94a3b8', fontSize: 10 }}>TREASURY &amp; ROLES</div>
                    <strong style={{ color: '#facc15', fontSize: 14 }}>
                      <img src={PR_ASSETS.coin1} alt="" className="pr-mini-token" />{' '}
                      {previewSetup.startingDoubloons} Each • {previewSetup.roles.length} Roles
                    </strong>
                  </div>
                </div>

                {/* Seats with AI toggles + starting crop tile preview */}
                <div className="pr-seat-grid">
                  {Array.from({ length: playerCount }).map((_, idx) => {
                    const isBot = idx > 0 && seatAiFlags[idx];
                    const startCrop = previewSetup.startingPlantations[idx];
                    return (
                      <div key={idx} className="pr-panel pr-seat-card">
                        <div className="pr-seat-top">
                          <span style={{ fontWeight: 800, color: '#fef3c7' }}>
                            {idx === 0 ? '👑 Governor #1' : `Seat #${idx + 1}`}
                          </span>
                          {idx > 0 ? (
                            <button
                              type="button"
                              className={`pr-seat-toggle${isBot ? ' is-ai' : ''}`}
                              onClick={() => onToggleSeatAi(idx)}
                              title="Toggle Human or AI Bot"
                            >
                              {isBot ? <Bot size={11} /> : <User size={11} />}
                              {isBot ? 'AI Bot' : 'Human'}
                            </button>
                          ) : (
                            <span className="pr-seat-toggle">
                              <User size={11} /> You
                            </span>
                          )}
                        </div>

                        {isBot ? (
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: '#7dd3fc',
                              padding: '6px 8px',
                              borderRadius: 7,
                              background: 'rgba(14, 116, 144, 0.16)',
                              border: '1px solid rgba(56, 189, 248, 0.25)',
                            }}
                          >
                            Governor Bot {idx}
                          </div>
                        ) : (
                          <input
                            className="setup-input"
                            aria-label={`Governor ${idx + 1} name`}
                            value={playerNames[idx]}
                            onChange={(e) => {
                              const copy = [...playerNames];
                              copy[idx] = e.target.value;
                              onSetPlayerNames(copy);
                            }}
                          />
                        )}

                        <div
                          className="pr-seat-crop"
                          style={{ fontSize: 11, color: GOOD_INFO[startCrop].text }}
                        >
                          <img src={PR_ASSETS.tiles[startCrop]} alt={GOOD_INFO[startCrop].name} />
                          <span>Starts: {GOOD_INFO[startCrop].name}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div style={{ maxWidth: 420, margin: '0 auto 14px', textAlign: 'left' }}>
                  <SeedInputRow value={seedInput} onChange={onSetSeedInput} />
                </div>
                <div style={{ textAlign: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '12px 34px', fontSize: 15 }}
                    onClick={onStartLocalOrAi}
                  >
                    <Ship size={16} /> Sail for San Juan — Start Puerto Rico!
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <PuertoRicoHelpCard
        target={helpTarget}
        onSelectTarget={onSelectHelpTarget}
        onClose={() => onSelectHelpTarget(null)}
      />
    </div>
  );
};
