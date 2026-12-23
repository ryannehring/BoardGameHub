import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Play,
  Radio,
  RotateCcw,
  Shield,
  Tv,
  Users,
  Wifi,
} from 'lucide-react';
import {
  ActiveRoomSummary,
  fetchActiveRooms,
  sanitizeRoomCode,
} from '../../../hub/lanSync';
import { resolveGameSeed } from '../../../hub/random';
import { SeedInputRow } from '../../../hub/SeedControls';
import { SPIRIT_LIST, SPIRITS } from '../engine/spirits';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { MatchOptions, readMatchOptions, type SpiritMatchOptions } from './MatchOptions';
import { WorkshopButton } from './WorkshopButton';
import { SpiritPortrait } from './SpiritPortrait';
import {
  BoardId,
  GameConfig,
  SetupPlayerConfig,
  SpiritId,
} from '../engine/types';

interface SetupScreenProps {
  hasSavedGame: boolean;
  errorMsg: string | null;
  initialRoomCode: string | null;
  onBackHome: () => void;
  onCreateLanLobby: (
    roomId: string,
    hostName: string,
    useBlightedIslandCard: boolean,
    options: SpiritMatchOptions
  ) => void;
  onCreateTvLobby: (useBlightedIslandCard: boolean, options: SpiritMatchOptions) => void;
  onJoinLanRoom: (roomId: string, playerName: string) => void;
  onStartLocalGame: (config: GameConfig) => void;
  onResumeGame: () => void;
}

const DEFAULT_PLAYERS: SetupPlayerConfig[] = [
  { name: 'Player 1', spiritId: 'lightning', boardId: 'A' },
  { name: 'Player 2', spiritId: 'river', boardId: 'B' },
  { name: 'Player 3', spiritId: 'earth', boardId: 'C' },
  { name: 'Player 4', spiritId: 'shadows', boardId: 'D' },
];

const ALL_BOARDS: BoardId[] = ['A', 'B', 'C', 'D'];

export const SetupScreen: React.FC<SetupScreenProps> = ({
  hasSavedGame,
  errorMsg,
  initialRoomCode,
  onBackHome,
  onCreateLanLobby,
  onCreateTvLobby,
  onJoinLanRoom,
  onStartLocalGame,
  onResumeGame,
}) => {
  const [mode, setMode] = useState<'lan' | 'tv' | 'local'>('lan');
  const [myName, setMyName] = useState<string>('Player 1');
  const [roomCode, setRoomCode] = useState<string>(initialRoomCode || 'ISLAND');
  const [lanBlighted, setLanBlighted] = useState<boolean>(true);
  const [options, setOptions] = useState(() => readMatchOptions());
  const updateOptions = (patch: Partial<SpiritMatchOptions>) => setOptions(previous => ({ ...previous, ...patch }));
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);

  // Local hot-seat state
  const [playerCount, setPlayerCount] = useState<number>(2);
  const [players, setPlayers] = useState<SetupPlayerConfig[]>(DEFAULT_PLAYERS);
  const [localBlighted, setLocalBlighted] = useState<boolean>(true);
  const [seedInput, setSeedInput] = useState<string>('');

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const list = await fetchActiveRooms('spirit-island');
      if (alive) setActiveRooms(list);
    };
    load();
    const timer = setInterval(load, 3500);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  const activePlayers = players.slice(0, playerCount);

  const updatePlayerSpirit = (index: number, spiritId: SpiritId) => {
    setPlayers((prev) => {
      const next = prev.map((p) => ({ ...p }));
      const existingIdx = next.findIndex(
        (p, i) => i !== index && p.spiritId === spiritId
      );
      if (existingIdx !== -1) {
        next[existingIdx].spiritId = next[index].spiritId;
      }
      next[index].spiritId = spiritId;
      return next;
    });
  };

  const updatePlayerBoard = (index: number, boardId: BoardId) => {
    setPlayers((prev) => {
      const next = prev.map((p) => ({ ...p }));
      const existingIdx = next.findIndex(
        (p, i) => i !== index && p.boardId === boardId
      );
      if (existingIdx !== -1) {
        next[existingIdx].boardId = next[index].boardId;
      }
      next[index].boardId = boardId;
      return next;
    });
  };

  const updatePlayerName = (index: number, name: string) => {
    setPlayers((prev) => {
      const next = prev.map((p) => ({ ...p }));
      next[index].name = name;
      return next;
    });
  };

  return (
    <div
      className="setup-screen si-preparation"
      style={{ '--si-tabletop-bg': `url(${SPIRIT_ISLAND_DELUXE_ASSETS.tabletopBg})` } as React.CSSProperties}
    >
      <div className="setup-container">
        <div style={{ marginBottom: 10 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onBackHome}>
            <ArrowLeft size={14} /> Back to Game Hub
          </button>
        </div>
        <header className="si-setup-hero">
          <div className="si-hero-art" aria-hidden="true">
            <SpiritPortrait id="eyes" /><SpiritPortrait id="river" /><SpiritPortrait id="lightning" />
          </div>
          <div className="si-hero-title">
            <h1>Spirit Island</h1>
            <p>Defend the island together. Choose your spirits and decide who you’ll face.</p>
            <WorkshopButton />
          </div>
        </header>

        {/* Mode Switcher */}
        <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 18 }}>
          <button
            type="button"
            className={`btn ${mode === 'lan' ? 'btn-primary' : 'btn-ghost'}`}
            aria-pressed={mode === 'lan'}
            onClick={() => setMode('lan')}
          >
            <Wifi size={15} /> LAN Multiplayer (Separate Screens)
          </button>
          <button
            type="button"
            className={`btn ${mode === 'tv' ? 'btn-primary' : 'btn-ghost'}`}
            aria-pressed={mode === 'tv'}
            onClick={() => setMode('tv')}
          >
            <Tv size={15} /> TV + Phones (Shared Island)
          </button>
          <button
            type="button"
            className={`btn ${mode === 'local' ? 'btn-primary' : 'btn-ghost'}`}
            aria-pressed={mode === 'local'}
            onClick={() => setMode('local')}
          >
            <Users size={15} /> Solo / Local Hot-Seat (One Screen)
          </button>
        </div>

        {mode === 'tv' && (
          <div className="dash-card-panel" style={{ maxWidth: 740, margin: '0 auto', padding: '18px 20px' }}>
            <h2 className="font-display" style={{ margin: '0 0 6px', fontSize: 20, color: 'var(--gold-bright)' }}>
              Put the island on this screen
            </h2>
            <p style={{ margin: '0 0 14px', fontSize: 14, color: 'var(--text-secondary)' }}>
              Open this page on the TV, or on a computer connected to it. Everyone scans a code and plays their Spirit
              from their phone. When a choice needs a land, the map opens on that phone.
            </p>
            {errorMsg && <p role="alert" style={{ color: '#fecaca' }}>{errorMsg}</p>}
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
              <input type="checkbox" checked={lanBlighted} onChange={(e) => setLanBlighted(e.target.checked)} />
              <Shield size={14} color="#f59e0b" /> Use Blighted Island Card
            </label>
            <MatchOptions value={options} onChange={updateOptions} />
            <SeedInputRow value={seedInput} onChange={setSeedInput} />
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', marginTop: 14, padding: '12px 24px', fontSize: 16, justifyContent: 'center' }}
              onClick={() => onCreateTvLobby(lanBlighted, { ...options, seed: resolveGameSeed(seedInput) })}
            >
              <Tv size={17} /> Show the join code
            </button>
          </div>
        )}
        {mode === 'tv' ? null : mode === 'lan' ? (
          <div style={{ maxWidth: 740, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
            {errorMsg && (
              <div role="alert" className="dash-card-panel" style={{ padding: '10px 14px', color: '#fecaca', borderColor: '#f87171' }}>
                {errorMsg}
              </div>
            )}
            {/* Active LAN Lobbies & Games */}
            <div
              className="dash-card-panel"
              style={{
                padding: '16px 18px',
                borderColor:
                  activeRooms.length > 0
                    ? 'rgba(52, 211, 153, 0.55)'
                    : 'var(--border-subtle)',
                background:
                  activeRooms.length > 0
                    ? 'rgba(6, 78, 59, 0.22)'
                    : 'rgba(15, 27, 42, 0.85)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 10,
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7,
                    fontSize: 12.5,
                    fontWeight: 700,
                    color: activeRooms.length > 0 ? '#6ee7b7' : 'var(--gold)',
                    letterSpacing: '0.06em',
                  }}
                >
                  <Radio size={15} /> ACTIVE LAN LOBBIES &amp; GAMES
                </span>
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Auto-refreshing
                </span>
              </div>

              {activeRooms.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
                  No active LAN rooms yet. Create a lobby below and share your link so friends can join and choose their Spirit!
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {activeRooms.map((r) => (
                    <div
                      key={r.roomId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        flexWrap: 'wrap',
                        padding: '10px 14px',
                        borderRadius: 9,
                        background: 'rgba(9, 17, 26, 0.72)',
                        border: '1px solid rgba(52, 211, 153, 0.32)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontWeight: 800,
                            color: 'var(--gold-bright)',
                            letterSpacing: '0.06em',
                          }}
                        >
                          {r.roomId}
                        </span>
                        <span
                          style={{
                            fontSize: 11,
                            padding: '2px 7px',
                            borderRadius: 99,
                            background:
                              r.phase === 'lobby'
                                ? 'rgba(56, 189, 248, 0.2)'
                                : 'rgba(250, 204, 21, 0.2)',
                            color: r.phase === 'lobby' ? '#7dd3fc' : '#fde047',
                            fontWeight: 700,
                          }}
                        >
                          {r.phase === 'lobby'
                            ? 'Character Select Open'
                            : `In Progress (Turn ${r.turn})`}
                        </span>
                        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          {r.playersSummary.join(', ') || 'Waiting for players'}
                        </span>
                      </div>

                      <button
                        type="button"
                        className="btn btn-success btn-sm"
                        onClick={() => onJoinLanRoom(r.roomId, myName)}
                      >
                        <Wifi size={13} />{' '}
                        {r.phase === 'lobby' ? 'Join Lobby' : 'Join Game'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Create a New LAN Lobby */}
            <div className="dash-card-panel" style={{ padding: '18px 20px' }}>
              <h2
                className="font-display"
                style={{ margin: '0 0 6px', fontSize: 18, color: 'var(--gold-bright)' }}
              >
                Create a LAN Character Select Lobby
              </h2>
              <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--text-secondary)' }}>
                Each player joins from their own device, picks their own Spirit in the lobby, and only controls their chosen Spirit during the game.
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>
                    Your Display Name
                  </label>
                  <input
                    className="setup-input"
                    value={myName}
                    onChange={(e) => setMyName(e.target.value)}
                    placeholder="Enter your name"
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>
                    Room Code
                  </label>
                  <input
                    className="setup-input"
                    style={{ textTransform: 'uppercase', fontWeight: 700 }}
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value)}
                    placeholder="ISLAND"
                  />
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 12.5,
                    cursor: 'pointer',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={lanBlighted}
                    onChange={(e) => setLanBlighted(e.target.checked)}
                  />
                  <Shield size={14} color="#f59e0b" />
                  <span>Use Blighted Island Card</span>
                </label>

                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '10px 24px', fontSize: 14 }}
                  onClick={() =>
                    onCreateLanLobby(
                      sanitizeRoomCode(roomCode),
                      myName.trim() || 'Player 1',
                      lanBlighted,
                      { ...options, seed: resolveGameSeed(seedInput) }
                    )
                  }
                >
                  <Play size={15} /> Create Lobby ({sanitizeRoomCode(roomCode)})
                </button>
              </div>
              <MatchOptions value={options} onChange={updateOptions} />
              <SeedInputRow value={seedInput} onChange={setSeedInput} />
            </div>
          </div>
        ) : (
          <>
            {/* Local Hot-Seat Options Bar */}
            <div
              className="dash-card-panel"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 14,
                padding: '12px 18px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <Users size={16} color="#e8c170" />
                <span style={{ fontSize: 13, fontWeight: 600 }}>Spirits:</span>
                {[1, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={playerCount === n}
                    className={`btn btn-sm ${
                      playerCount === n ? 'btn-primary' : 'btn-ghost'
                    }`}
                    onClick={() => setPlayerCount(n)}
                  >
                    {n} {n === 1 ? 'Solo' : 'Players'}
                  </button>
                ))}
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  fontSize: 12.5,
                  cursor: 'pointer',
                  color: 'var(--text-secondary)',
                }}
              >
                <input
                  type="checkbox"
                  checked={localBlighted}
                  onChange={(e) => setLocalBlighted(e.target.checked)}
                />
                <Shield size={14} color="#f59e0b" />
                <span>
                  Blighted Island ({localBlighted ? `${playerCount * 2 + 1} -> Flips` : `${playerCount * 5}`})
                </span>
              </label>
            </div>

            <MatchOptions value={options} onChange={updateOptions} />
            <div className="dash-card-panel" style={{ padding: '10px 18px', marginBottom: 14 }}>
              <SeedInputRow value={seedInput} onChange={setSeedInput} style={{ marginTop: 0 }} />
            </div>
            {/* Player & Spirit Grid */}
            <div className="setup-grid">
              {activePlayers.map((cfg, idx) => {
                const spirit = SPIRITS[cfg.spiritId];
                return (
                  <div
                    key={idx}
                    className="setup-player-card"
                    style={{ borderColor: `${spirit.color}66` }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <input
                        className="setup-input"
                        aria-label={`Player ${idx + 1} name`}
                        value={cfg.name}
                        onChange={(e) => updatePlayerName(idx, e.target.value)}
                        placeholder={`Player ${idx + 1}`}
                        style={{ fontWeight: 700 }}
                      />
                      <select
                        className="setup-input"
                        aria-label={`Player ${idx + 1} starting board`}
                        style={{ width: 92, flexShrink: 0 }}
                        value={cfg.boardId}
                        onChange={(e) =>
                          updatePlayerBoard(idx, e.target.value as BoardId)
                        }
                      >
                        {ALL_BOARDS.map((b) => (
                          <option key={b} value={b}>
                            Board {b}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="si-spirit-roster" role="group" aria-label={`Choose a spirit for ${cfg.name || 'Player ' + (idx + 1)}`}>
                      {SPIRIT_LIST.map((sp) => {
                        const selected = cfg.spiritId === sp.id;
                        return (
                          <button
                            key={sp.id}
                            type="button"
                            aria-label={sp.name}
                            aria-pressed={selected}
                            className="si-roster-choice"
                            onClick={() => updatePlayerSpirit(idx, sp.id)}
                          >
                            <span className="si-roster-image"><SpiritPortrait id={sp.id} />
                              {selected && <Check size={15} aria-hidden="true" />}
                            </span>
                            <span>{sp.name}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="si-selected-spirit" style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 8 }}>
                      <SpiritPortrait id={spirit.id} />
                      <div>
                      <div
                        className="font-display"
                        style={{ fontSize: 15, fontWeight: 700, color: spirit.color }}
                      >
                        {spirit.name}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 8 }}>
                        {spirit.subtitle}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                        <strong style={{ color: 'var(--gold)' }}>
                          {spirit.specialRuleName}:
                        </strong>{' '}
                        {spirit.specialRuleText}
                      </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div
              style={{
                marginTop: 22,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '12px 32px', fontSize: 15 }}
                onClick={() =>
                  onStartLocalGame({
                    players: activePlayers,
                    useBlightedIslandCard: localBlighted,
                    ...options,
                    seed: resolveGameSeed(seedInput),
                  })
                }
              >
                <Play size={16} /> Begin Local Game
              </button>

              {hasSavedGame && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: '12px 22px', fontSize: 14 }}
                  onClick={onResumeGame}
                >
                  <RotateCcw size={15} /> Resume Local Save
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
