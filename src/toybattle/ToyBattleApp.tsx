import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bot,
  Check,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  HelpCircle,
  Layers,
  Link2,
  Lock,
  LogOut,
  MapPin,
  Play,
  Radio,
  RotateCcw,
  Shield,
  SkipForward,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ActiveRoomSummary,
  claimSeatInGame,
  createLanLobby,
  fetchActiveRooms,
  fetchRoomState,
  getClientId,
  joinLanLobby,
  leaveLanLobby,
  LobbyState,
  pushRoomState,
  RoomSyncPayload,
  sanitizeRoomCode,
  setUrlParams,
  startLanLobbyGame,
  subscribeToRoom,
  updateLobbyMember,
  updateLobbySettings,
} from '../engine/lanSync';
import { TERRAIN_LIST, TERRAINS, TROOP_DEFS, TROOP_LIST } from './data';
import {
  canPlayerDraw,
  createToyBattleGame,
  deployTroop,
  drawTwoTroops,
  getTopTile,
  getValidTargetBaseIds,
  MAX_RACK_SIZE,
  resolveJumboDiscard,
  skipPendingToyAction,
  takeAiTurn,
} from './toyBattleEngine';
import {
  TerrainId,
  ToyBattleState,
  TroopTile,
} from './types';

interface ToyBattleAppProps {
  initialRoomCode: string | null;
  onBackHome: () => void;
}

export const ToyBattleApp: React.FC<ToyBattleAppProps> = ({
  initialRoomCode,
  onBackHome,
}) => {
  const clientIdRef = useRef<string>(getClientId());
  const clientId = clientIdRef.current;
  const lastVersionRef = useRef<number>(0);

  // Game & LAN state
  const [state, setState] = useState<ToyBattleState | null>(null);
  const [lanRoomId, setLanRoomId] = useState<string | null>(null);
  const [lanPhase, setLanPhase] = useState<'lobby' | 'playing' | null>(null);
  const [lobbyState, setLobbyState] = useState<LobbyState | null>(null);
  const [seatOwners, setSeatOwners] = useState<Record<string, string>>({});
  const [lanConnected, setLanConnected] = useState<boolean>(false);
  const [lanClientsCount, setLanClientsCount] = useState<number>(1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  // Setup state
  const [setupMode, setSetupMode] = useState<'lan' | 'ai' | 'local'>('lan');
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);
  const [myName, setMyName] = useState('Player 1');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode || 'TOYS');
  const [selectedTerrain, setSelectedTerrain] = useState<TerrainId>('castle');
  const [p1Name, setP1Name] = useState('Blue Squad');
  const [p2Name, setP2Name] = useState('Red Squad');

  // Gameplay UI state
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [hotSeatPrivacy, setHotSeatPrivacy] = useState<boolean>(false);
  const [hotSeatRevealedTurnKey, setHotSeatRevealedTurnKey] = useState<string>('');

  const controlledPlayerIndex = useMemo<0 | 1 | null>(() => {
    if (!lanRoomId || !state) return null;
    for (const [pid, ownerCid] of Object.entries(seatOwners)) {
      if (ownerCid === clientId) {
        const idx = state.players.findIndex((p) => p.id === pid);
        if (idx === 0 || idx === 1) return idx;
      }
    }
    return null;
  }, [lanRoomId, state, seatOwners, clientId]);

  const applyRoomSnapshot = useCallback(
    (payload: RoomSyncPayload<ToyBattleState>) => {
      setLanClientsCount(payload.connectedClients || 1);
      setLanPhase(payload.phase);
      setLobbyState(payload.lobby);
      setSeatOwners(payload.seatOwners || {});
      if (payload.phase === 'playing' && payload.state) {
        setState(payload.state);
      } else if (payload.phase === 'lobby') {
        setState(null);
      }
    },
    []
  );

  // Poll active Toy Battle LAN rooms on Setup screen
  useEffect(() => {
    if (state || lanRoomId) return;
    let alive = true;
    const load = async () => {
      const list = await fetchActiveRooms('toy-battle');
      if (alive) setActiveRooms(list);
    };
    load();
    const timer = setInterval(load, 3500);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [state, lanRoomId]);

  // Auto-join if opened via shared link
  useEffect(() => {
    if (!initialRoomCode) return;
    let alive = true;
    fetchRoomState<ToyBattleState>(initialRoomCode).then(async (existing) => {
      if (!alive || !existing || existing.gameType !== 'toy-battle') return;
      if (existing.phase === 'lobby') {
        const res = await joinLanLobby<ToyBattleState>(initialRoomCode, clientId);
        if (alive && res.data) {
          lastVersionRef.current = res.data.version;
          setLanRoomId(res.data.roomId);
          setUrlParams('toy-battle', res.data.roomId);
          applyRoomSnapshot(res.data);
        }
      } else if (existing.phase === 'playing' && existing.state) {
        lastVersionRef.current = existing.version;
        setLanRoomId(existing.roomId);
        setUrlParams('toy-battle', existing.roomId);
        applyRoomSnapshot(existing);
      }
    });
    return () => {
      alive = false;
    };
  }, [initialRoomCode, clientId, applyRoomSnapshot]);

  // SSE subscription
  useEffect(() => {
    if (!lanRoomId) {
      setLanConnected(false);
      setLanClientsCount(1);
      return;
    }
    return subscribeToRoom<ToyBattleState>(lanRoomId, {
      onSync: (payload) => {
        setLanClientsCount(payload.connectedClients || 1);
        if (
          payload.clientId === clientId &&
          payload.version <= lastVersionRef.current
        ) {
          return;
        }
        lastVersionRef.current = payload.version;
        applyRoomSnapshot(payload);
      },
      onPresence: (cnt) => setLanClientsCount(cnt || 1),
      onStatusChange: (ok) => setLanConnected(ok),
    });
  }, [lanRoomId, clientId, applyRoomSnapshot]);

  // Clear selected tile on turn change or pending change
  useEffect(() => {
    setSelectedTileId(null);
  }, [state?.currentPlayerIndex, state?.turn, state?.pending?.type]);

  const mutateShared = useCallback(
    (updater: (prev: ToyBattleState) => ToyBattleState) => {
      setState((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        if (next !== prev && lanRoomId) {
          pushRoomState(lanRoomId, next, clientId).then((res) => {
            if (res) {
              lastVersionRef.current = Math.max(
                lastVersionRef.current,
                res.version
              );
              setLanClientsCount(res.connectedClients || 1);
            }
          });
        }
        return next;
      });
    },
    [lanRoomId, clientId]
  );

  // Automatic AI Bot turns in Solo vs AI mode
  useEffect(() => {
    if (!state || state.winnerIndex !== null) return;
    const curr = state.players[state.currentPlayerIndex];
    if (!curr.isAi) return;
    const t = setTimeout(() => {
      mutateShared((s) => takeAiTurn(s));
    }, 650);
    return () => clearTimeout(t);
  }, [state, mutateShared]);

  // === LOBBY ACTIONS ===
  const handleCreateLobby = async () => {
    setErrorMsg(null);
    const code = sanitizeRoomCode(roomCodeInput);
    const res = await createLanLobby<ToyBattleState>(
      code,
      clientId,
      myName.trim() || 'Player 1',
      false,
      'toy-battle',
      selectedTerrain
    );
    if (res.error || !res.data) {
      setErrorMsg(res.error || 'Could not create Toy Battle lobby');
      return;
    }
    lastVersionRef.current = res.data.version;
    setLanRoomId(code);
    setUrlParams('toy-battle', code);
    applyRoomSnapshot(res.data);
  };

  const handleJoinRoom = async (roomId: string) => {
    setErrorMsg(null);
    const code = sanitizeRoomCode(roomId);
    const existing = await fetchRoomState<ToyBattleState>(code);
    if (!existing) {
      setErrorMsg('Room not found.');
      return;
    }
    if (existing.phase === 'lobby') {
      const res = await joinLanLobby<ToyBattleState>(
        code,
        clientId,
        myName.trim() || undefined
      );
      if (res.error || !res.data) {
        setErrorMsg(res.error || 'Could not join lobby');
        return;
      }
      lastVersionRef.current = res.data.version;
      setLanRoomId(code);
      setUrlParams('toy-battle', code);
      applyRoomSnapshot(res.data);
    } else {
      lastVersionRef.current = existing.version;
      setLanRoomId(code);
      setUrlParams('toy-battle', code);
      applyRoomSnapshot(existing);
    }
  };

  const handleUpdateLobbyMe = async (patch: { name?: string; ready?: boolean }) => {
    if (!lanRoomId) return;
    const res = await updateLobbyMember<ToyBattleState>(lanRoomId, clientId, patch);
    if (res.data) {
      lastVersionRef.current = res.data.version;
      applyRoomSnapshot(res.data);
    }
  };

  const handleChangeLobbyTerrain = async (tid: TerrainId) => {
    if (!lanRoomId) return;
    const res = await updateLobbySettings<ToyBattleState>(
      lanRoomId,
      clientId,
      false,
      tid
    );
    if (res.data) {
      lastVersionRef.current = res.data.version;
      applyRoomSnapshot(res.data);
    }
  };

  const handleStartLobbyMatch = async () => {
    if (!lanRoomId || !lobbyState) return;
    if (lobbyState.members.length !== 2) {
      setErrorMsg('Toy Battle requires 2 players in the lobby!');
      return;
    }
    const [m0, m1] = lobbyState.members;
    const tid = (lobbyState.terrainId as TerrainId) || 'castle';
    const fresh = createToyBattleGame({
      terrainId: TERRAINS[tid] ? tid : 'castle',
      players: [
        { name: m0.name.trim() || 'Blue Squad' },
        { name: m1.name.trim() || 'Red Squad' },
      ],
    });
    const owners: Record<string, string> = {
      p_1: m0.clientId,
      p_2: m1.clientId,
    };
    const res = await startLanLobbyGame(lanRoomId, clientId, fresh, owners);
    if (res.error) setErrorMsg(res.error);
    else if (res.data) {
      lastVersionRef.current = res.data.version;
      applyRoomSnapshot(res.data);
    }
  };

  const handleLeaveOrReset = async () => {
    if (lanRoomId && lanPhase === 'lobby') {
      await leaveLanLobby(lanRoomId, clientId);
    }
    setLanRoomId(null);
    setLanPhase(null);
    setLobbyState(null);
    setSeatOwners({});
    setState(null);
    setUrlParams('toy-battle', null);
  };

  const handleRematch = () => {
    if (!state) return;
    mutateShared(() =>
      createToyBattleGame({
        terrainId: state.terrainId,
        players: [
          { name: state.players[0].name, isAi: state.players[0].isAi },
          { name: state.players[1].name, isAi: state.players[1].isAi },
        ],
      })
    );
  };

  const handleCopyLink = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(window.location.href).catch(() => {});
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  // === VIEW 1: LAN LOBBY ===
  if (lanRoomId && lanPhase === 'lobby' && lobbyState) {
    const isHost = lobbyState.hostClientId === clientId;
    const activeTerrainId =
      (lobbyState.terrainId as TerrainId) && TERRAINS[lobbyState.terrainId as TerrainId]
        ? (lobbyState.terrainId as TerrainId)
        : 'castle';

    return (
      <div className="setup-screen">
        <div className="setup-container" style={{ maxWidth: 820 }}>
          <div className="setup-hero" style={{ marginBottom: 16 }}>
            <h1 style={{ fontSize: 34, color: '#4ade80' }}>
              TOY BATTLE — SQUAD LOBBY
            </h1>
            <p>
              Blue Squad vs Red Squad! Pick a Battlefield Terrain and ready up. Your Troop Rack stays private on your own screen!
            </p>
          </div>

          <div
            className="dash-card-panel"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              padding: '12px 16px',
              borderColor: 'rgba(74, 222, 128, 0.5)',
              marginBottom: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Wifi size={15} color="#34d399" />
              <strong style={{ color: 'var(--gold-bright)', letterSpacing: '0.06em' }}>
                ROOM: {lanRoomId}
              </strong>
              <span style={{ fontSize: 12, color: '#7dd3fc' }}>
                {lobbyState.members.length}/2 Squads ({lanClientsCount} online)
              </span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-accent btn-sm" onClick={handleCopyLink}>
                {copiedLink ? <Check size={13} /> : <Link2 size={13} />}
                {copiedLink ? 'Copied!' : 'Copy Invite Link'}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleLeaveOrReset}>
                <LogOut size={13} /> Leave
              </button>
            </div>
          </div>

          {errorMsg && (
            <div style={{ padding: '8px 12px', marginBottom: 12, borderRadius: 8, background: 'rgba(220,38,38,0.22)', border: '1px solid #f87171', color: '#fecaca', fontSize: 12.5 }}>
              {errorMsg}
            </div>
          )}

          {/* 2 Squads */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
            {[0, 1].map((slot) => {
              const m = lobbyState.members[slot];
              const squadColor = slot === 0 ? '#38bdf8' : '#f43f5e';
              const squadLabel = slot === 0 ? 'BLUE SQUAD (West HQ)' : 'RED SQUAD (East HQ)';
              if (!m) {
                return (
                  <div
                    key={slot}
                    className="dash-card-panel"
                    style={{ padding: 18, textAlign: 'center', borderStyle: 'dashed', borderColor: `${squadColor}66`, color: 'var(--text-muted)' }}
                  >
                    <div style={{ color: squadColor, fontWeight: 700, fontSize: 12, marginBottom: 4 }}>
                      {squadLabel}
                    </div>
                    Waiting for opponent to join room <strong>{lanRoomId}</strong>...
                  </div>
                );
              }
              const isMe = m.clientId === clientId;
              return (
                <div
                  key={m.clientId}
                  className="dash-card-panel"
                  style={{
                    padding: '12px 14px',
                    borderColor: isMe ? squadColor : `${squadColor}55`,
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 800, color: squadColor, marginBottom: 6, display: 'flex', justifyContent: 'space-between' }}>
                    <span>{squadLabel}</span>
                    {m.clientId === lobbyState.hostClientId && <Crown size={14} color="#facc15" />}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    {isMe ? (
                      <input
                        className="setup-input"
                        style={{ fontWeight: 700, padding: '5px 8px' }}
                        value={m.name}
                        onChange={(e) => handleUpdateLobbyMe({ name: e.target.value })}
                      />
                    ) : (
                      <strong>{m.name}</strong>
                    )}
                    {isMe ? (
                      <button
                        type="button"
                        className={`btn btn-sm ${m.ready ? 'btn-ghost' : 'btn-success'}`}
                        onClick={() => handleUpdateLobbyMe({ ready: !m.ready })}
                      >
                        <CheckCircle2 size={13} /> {m.ready ? 'Unready' : 'Ready'}
                      </button>
                    ) : (
                      <span style={{ fontSize: 12, fontWeight: 700, color: m.ready ? '#6ee7b7' : 'var(--text-muted)' }}>
                        {m.ready ? 'Ready ✓' : 'Waiting...'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Terrain Selector */}
          <div className="dash-card-panel" style={{ padding: '14px 16px', marginBottom: 18 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--gold)', marginBottom: 10 }}>
              BATTLEFIELD TERRAIN {isHost ? '(Host Selects)' : ''}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              {TERRAIN_LIST.map((t) => {
                const picked = activeTerrainId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={!isHost}
                    onClick={() => handleChangeLobbyTerrain(t.id)}
                    style={{
                      textAlign: 'left',
                      padding: 12,
                      borderRadius: 10,
                      background: `linear-gradient(135deg, ${t.bgGradient[0]}, ${t.bgGradient[1]})`,
                      border: `2px solid ${picked ? '#facc15' : 'rgba(255,255,255,0.14)'}`,
                      boxShadow: picked ? '0 0 16px rgba(250,204,21,0.3)' : undefined,
                      opacity: !isHost && !picked ? 0.65 : 1,
                    }}
                  >
                    <div className="font-display" style={{ fontSize: 15, fontWeight: 700, color: '#fff' }}>
                      {t.name}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>
                      {t.subtitle}
                    </div>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: '#fde047', marginTop: 6 }}>
                      🏅 {t.medalGoal} Medals to Win
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ textAlign: 'center' }}>
            {isHost ? (
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '12px 34px', fontSize: 15 }}
                disabled={lobbyState.members.length !== 2}
                onClick={handleStartLobbyMatch}
              >
                <Play size={16} />{' '}
                {lobbyState.members.length === 2
                  ? 'START TOY BATTLE!'
                  : 'Waiting for 2nd Player to Join...'}
              </button>
            ) : (
              <div className="dash-card-panel" style={{ display: 'inline-block', padding: '10px 20px', fontSize: 13 }}>
                Waiting for the Host to launch the battle...
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // === VIEW 2: SETUP SCREEN ===
  if (!state) {
    return (
      <div className="setup-screen">
        <div className="setup-container" style={{ maxWidth: 920 }}>
          <div style={{ marginBottom: 10 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onBackHome}>
              <ArrowLeft size={14} /> Back to Game Hub
            </button>
          </div>

          <div className="setup-hero" style={{ marginBottom: 18 }}>
            <h1 style={{ fontSize: 38, color: '#4ade80' }}>TOY BATTLE</h1>
            <p>
              Head-to-Head Tactical Toy Warfare • Build Supply Lines • Claim Medal Regions • Storm the Enemy HQ
            </p>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 18, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn ${setupMode === 'lan' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setSetupMode('lan')}
            >
              <Wifi size={15} /> LAN 2P (Private Racks)
            </button>
            <button
              type="button"
              className={`btn ${setupMode === 'ai' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setSetupMode('ai')}
            >
              <Bot size={15} /> Solo vs AI Bot
            </button>
            <button
              type="button"
              className={`btn ${setupMode === 'local' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setSetupMode('local')}
            >
              <Users size={15} /> Local 2P Hot-Seat
            </button>
          </div>

          {setupMode === 'lan' ? (
            <div style={{ maxWidth: 740, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Active Toy Battle LAN Rooms */}
              <div
                className="dash-card-panel"
                style={{
                  padding: '14px 18px',
                  borderColor: activeRooms.length > 0 ? 'rgba(52,211,153,0.5)' : 'var(--border-subtle)',
                  background: activeRooms.length > 0 ? 'rgba(6,78,59,0.22)' : undefined,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 700, color: activeRooms.length > 0 ? '#6ee7b7' : 'var(--gold)', marginBottom: 8 }}>
                  <Radio size={14} /> ACTIVE TOY BATTLE LAN ROOMS
                </div>
                {activeRooms.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
                    No active Toy Battle rooms yet. Create one below!
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {activeRooms.map((r) => (
                      <div
                        key={r.roomId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: '9px 12px',
                          borderRadius: 8,
                          background: 'rgba(9,17,26,0.72)',
                          border: '1px solid rgba(52,211,153,0.3)',
                        }}
                      >
                        <div>
                          <strong style={{ color: 'var(--gold-bright)', marginRight: 8 }}>
                            {r.roomId}
                          </strong>
                          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                            {r.phase === 'lobby' ? 'Lobby Open' : `Turn ${r.turn}`} •{' '}
                            {r.playersSummary.join(' vs ')}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-success btn-sm"
                          onClick={() => handleJoinRoom(r.roomId)}
                        >
                          <Wifi size={13} /> {r.phase === 'lobby' ? 'Join Lobby' : 'Join Battle'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Create Lobby */}
              <div className="dash-card-panel" style={{ padding: '18px 20px' }}>
                <h2 className="font-display" style={{ margin: '0 0 6px', fontSize: 18, color: 'var(--gold-bright)' }}>
                  Host a Toy Battle Lobby
                </h2>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>
                      Your Name
                    </label>
                    <input
                      className="setup-input"
                      value={myName}
                      onChange={(e) => setMyName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>
                      Room Code
                    </label>
                    <input
                      className="setup-input"
                      style={{ textTransform: 'uppercase', fontWeight: 700 }}
                      value={roomCodeInput}
                      onChange={(e) => setRoomCodeInput(e.target.value)}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 14 }}>
                  {TERRAIN_LIST.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTerrain(t.id)}
                      style={{
                        textAlign: 'left',
                        padding: '9px 10px',
                        borderRadius: 8,
                        background: `linear-gradient(135deg, ${t.bgGradient[0]}, ${t.bgGradient[1]})`,
                        border: `2px solid ${selectedTerrain === t.id ? '#facc15' : 'rgba(255,255,255,0.12)'}`,
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{t.name}</div>
                      <div style={{ fontSize: 11, color: '#fde047' }}>🏅 {t.medalGoal} Medals</div>
                    </button>
                  ))}
                </div>

                {errorMsg && <div style={{ color: '#fca5a5', fontSize: 12, marginBottom: 8 }}>{errorMsg}</div>}
                <button type="button" className="btn btn-primary" onClick={handleCreateLobby}>
                  <Play size={15} /> Create Lobby ({sanitizeRoomCode(roomCodeInput)})
                </button>
              </div>
            </div>
          ) : (
            <div style={{ maxWidth: 740, margin: '0 auto' }}>
              <div className="dash-card-panel" style={{ padding: '18px 20px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, color: '#38bdf8', fontWeight: 700, marginBottom: 4 }}>
                      Blue Squad (Player 1)
                    </label>
                    <input
                      className="setup-input"
                      value={p1Name}
                      onChange={(e) => setP1Name(e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, color: '#f43f5e', fontWeight: 700, marginBottom: 4 }}>
                      Red Squad ({setupMode === 'ai' ? 'AI Bot' : 'Player 2'})
                    </label>
                    {setupMode === 'ai' ? (
                      <div className="setup-input" style={{ color: '#fda4af', fontWeight: 700 }}>
                        Toy Commander Bot
                      </div>
                    ) : (
                      <input
                        className="setup-input"
                        value={p2Name}
                        onChange={(e) => setP2Name(e.target.value)}
                      />
                    )}
                  </div>
                </div>

                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--gold)', marginBottom: 8 }}>
                  SELECT BATTLEFIELD TERRAIN
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 16 }}>
                  {TERRAIN_LIST.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTerrain(t.id)}
                      style={{
                        textAlign: 'left',
                        padding: 12,
                        borderRadius: 10,
                        background: `linear-gradient(135deg, ${t.bgGradient[0]}, ${t.bgGradient[1]})`,
                        border: `2px solid ${selectedTerrain === t.id ? '#facc15' : 'rgba(255,255,255,0.14)'}`,
                      }}
                    >
                      <div className="font-display" style={{ fontSize: 15, fontWeight: 700 }}>{t.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>{t.subtitle}</div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: '#fde047', marginTop: 6 }}>
                        🏅 {t.medalGoal} Medals to Win
                      </div>
                    </button>
                  ))}
                </div>

                <div style={{ textAlign: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '12px 34px', fontSize: 15 }}
                    onClick={() => {
                      setLanRoomId(null);
                      setLanPhase(null);
                      setState(
                        createToyBattleGame({
                          terrainId: selectedTerrain,
                          players: [
                            { name: p1Name.trim() || 'Blue Squad', isAi: false },
                            {
                              name:
                                setupMode === 'ai'
                                  ? 'Toy Bot'
                                  : p2Name.trim() || 'Red Squad',
                              isAi: setupMode === 'ai',
                            },
                          ],
                        })
                      );
                    }}
                  >
                    <Play size={16} /> Deploy Squads!
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Quick Troop Roster Preview */}
          <div style={{ marginTop: 18 }}>
            <div style={{ textAlign: 'center', fontSize: 11.5, fontWeight: 700, color: 'var(--gold)', letterSpacing: '0.08em', marginBottom: 8 }}>
              THE 8 TOY TROOPS (24 TILES PER ARMY)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: 8 }}>
              {TROOP_LIST.map((t) => (
                <div key={t.kind} className="dash-card-panel" style={{ padding: '8px 10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 }}>
                    <strong style={{ fontSize: 13, color: t.color }}>
                      {t.emoji} {t.name}
                    </strong>
                    <span style={{ fontSize: 12, fontWeight: 800, padding: '1px 7px', borderRadius: 99, background: 'rgba(255,255,255,0.1)', color: '#fff' }}>
                      {t.badge}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.3 }}>
                    {t.shortEffect}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // === VIEW 3: LIVE TOY BATTLEFIELD ===
  const terrain = TERRAINS[state.terrainId];
  const currIdx = state.currentPlayerIndex;
  const currentPlayer = state.players[currIdx];
  const needsSeatClaim = Boolean(
    lanRoomId && lanPhase === 'playing' && controlledPlayerIndex === null
  );

  // Strict seat ownership: in LAN mode you can ONLY act on your own turn for your own seat!
  const canActNow =
    state.winnerIndex === null &&
    !currentPlayer.isAi &&
    !needsSeatClaim &&
    (lanRoomId === null || controlledPlayerIndex === currIdx);

  // Which player's rack is shown face-up at the bottom?
  const viewerIdx: 0 | 1 =
    lanRoomId && controlledPlayerIndex !== null
      ? controlledPlayerIndex
      : state.players[1].isAi
      ? 0
      : currIdx;
  const viewerPlayer = state.players[viewerIdx];
  const otherPlayer = state.players[viewerIdx === 0 ? 1 : 0];

  const isLocalHotSeat = !lanRoomId && !state.players[0].isAi && !state.players[1].isAi;
  const turnKey = `${state.turn}_${currIdx}`;
  const hideLocalRack =
    isLocalHotSeat && hotSeatPrivacy && hotSeatRevealedTurnKey !== turnKey;

  const selectedTile: TroopTile | null =
    canActNow && selectedTileId
      ? currentPlayer.rack.find((t) => t.id === selectedTileId) ?? null
      : null;

  // Highlighted target bases on SVG map
  const validBaseSet = useMemo(() => {
    if (!canActNow) return new Set<string>();
    if (state.pending?.type === 'jumbo_discard') {
      return new Set(state.pending.validTargetBaseIds);
    }
    if (selectedTile) {
      return new Set(getValidTargetBaseIds(state, currIdx, selectedTile));
    }
    return new Set<string>();
  }, [canActNow, state, currIdx, selectedTile]);

  // Unique edges list for SVG rendering
  const edges = useMemo(() => {
    const seen = new Set<string>();
    const list: { a: typeof terrain.bases[0]; b: typeof terrain.bases[0] }[] = [];
    const map = new Map(terrain.bases.map((b) => [b.id, b]));
    for (const base of terrain.bases) {
      for (const nbId of base.neighbors) {
        const key = base.id < nbId ? `${base.id}_${nbId}` : `${nbId}_${base.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const nb = map.get(nbId);
        if (nb) list.push({ a: base, b: nb });
      }
    }
    return list;
  }, [terrain]);

  const handleBaseClick = (baseId: string) => {
    if (!canActNow) return;
    if (state.pending?.type === 'jumbo_discard') {
      if (state.pending.validTargetBaseIds.includes(baseId)) {
        mutateShared((s) => resolveJumboDiscard(s, baseId));
      }
      return;
    }
    if (selectedTile && validBaseSet.has(baseId)) {
      const tid = selectedTile.id;
      setSelectedTileId(null);
      mutateShared((s) => deployTroop(s, tid, baseId));
    }
  };

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="top-bar">
        <div className="top-bar-brand">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onBackHome}>
            <ArrowLeft size={13} /> Hub
          </button>
          <h1 className="top-bar-title" style={{ color: '#4ade80' }}>
            TOY BATTLE
          </h1>
          <span className="turn-badge">{terrain.name}</span>
          {lanRoomId && (
            <div className="metric-chip" style={{ padding: '3px 8px', borderColor: lanConnected ? 'rgba(52,211,153,0.5)' : '#f87171' }}>
              {lanConnected ? <Wifi size={13} color="#34d399" /> : <WifiOff size={13} color="#f87171" />}
              <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6ee7b7' }}>
                {lanRoomId} ({lanClientsCount})
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: '1px 6px', fontSize: 10.5 }}
                onClick={handleCopyLink}
              >
                {copiedLink ? <Check size={11} color="#34d399" /> : <Link2 size={11} />}
                {copiedLink ? 'Copied' : 'Share'}
              </button>
            </div>
          )}
        </div>

        {/* Scoreboard: Blue vs Red Medals */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div
            className="metric-chip"
            style={{
              borderColor: currIdx === 0 ? '#38bdf8' : 'rgba(56,189,248,0.35)',
              background: currIdx === 0 ? 'rgba(14,116,144,0.35)' : undefined,
            }}
          >
            <span className="spirit-dot" style={{ background: '#38bdf8', color: '#38bdf8' }} />
            <strong>{state.players[0].name}</strong>
            <span style={{ color: '#fde047', fontWeight: 800 }}>
              🏅 {state.players[0].medals}/{state.medalGoal}
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              ({state.players[0].reserve.length} left)
            </span>
          </div>

          <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)' }}>VS</span>

          <div
            className="metric-chip"
            style={{
              borderColor: currIdx === 1 ? '#f43f5e' : 'rgba(244,63,94,0.35)',
              background: currIdx === 1 ? 'rgba(159,18,57,0.35)' : undefined,
            }}
          >
            <span className="spirit-dot" style={{ background: '#f43f5e', color: '#f43f5e' }} />
            <strong>{state.players[1].name}</strong>
            <span style={{ color: '#fde047', fontWeight: 800 }}>
              🏅 {state.players[1].medals}/{state.medalGoal}
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              ({state.players[1].reserve.length} left)
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          {isLocalHotSeat && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setHotSeatPrivacy((v) => !v)}
              title="Toggle hidden pass-screen privacy veil for hot-seat play"
            >
              {hotSeatPrivacy ? <EyeOff size={13} /> : <Eye size={13} />}
              {hotSeatPrivacy ? 'Privacy ON' : 'Open Racks'}
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowHelp(true)}>
            <HelpCircle size={13} /> Rules
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleLeaveOrReset}>
            <RotateCcw size={13} /> Leave
          </button>
        </div>
      </header>

      {/* Main Battlefield + Right Chronicle */}
      <div className="main-workspace">
        <div className="map-column">
          <div
            className="map-viewport"
            style={{
              background: `radial-gradient(circle at 50% 50%, ${terrain.bgGradient[0]} 0%, ${terrain.bgGradient[1]} 85%)`,
            }}
          >
            {/* Status / Prompt Banner */}
            <div
              className="map-action-banner"
              style={{
                borderColor:
                  state.pending?.type === 'jumbo_discard'
                    ? '#a78bfa'
                    : state.pending?.type === 'capn_extra_deploy'
                    ? '#38bdf8'
                    : currentPlayer.color,
              }}
            >
              {state.pending?.type === 'jumbo_discard' ? (
                <>
                  <div>
                    <div className="map-action-banner-title" style={{ color: '#c4b5fd' }}>
                      🐘 Jumbo Ability! ({currentPlayer.name})
                    </div>
                    <div className="map-action-banner-sub">
                      {canActNow
                        ? 'Click a glowing adjacent enemy Troop to discard it (exposing any troop beneath)!'
                        : `Waiting for ${currentPlayer.name} to choose an enemy troop to discard...`}
                    </div>
                  </div>
                  {canActNow && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => mutateShared((s) => skipPendingToyAction(s))}
                    >
                      <SkipForward size={13} /> Skip
                    </button>
                  )}
                </>
              ) : state.pending?.type === 'capn_extra_deploy' ? (
                <>
                  <div>
                    <div className="map-action-banner-title" style={{ color: '#7dd3fc' }}>
                      ⚓ Cap’n Extra Deploy! ({currentPlayer.name})
                    </div>
                    <div className="map-action-banner-sub">
                      {canActNow
                        ? 'Pick 1 extra Troop from your Rack and click a glowing base, or Skip!'
                        : `Waiting for ${currentPlayer.name} to deploy their bonus troop...`}
                    </div>
                  </div>
                  {canActNow && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => mutateShared((s) => skipPendingToyAction(s))}
                    >
                      <SkipForward size={13} /> Skip Bonus
                    </button>
                  )}
                </>
              ) : (
                <div>
                  <div
                    className="map-action-banner-title"
                    style={{ color: currentPlayer.color }}
                  >
                    Turn {state.turn} — {currentPlayer.name}’s Turn
                    {currentPlayer.isAi ? ' (Thinking...)' : ''}
                  </div>
                  <div className="map-action-banner-sub">
                    {canActNow
                      ? selectedTile
                        ? `Click any glowing base to deploy ${TROOP_DEFS[selectedTile.kind].emoji} ${TROOP_DEFS[selectedTile.kind].name} (${TROOP_DEFS[selectedTile.kind].badge})!`
                        : 'Select a Troop on your Rack to deploy, OR click "Draw 2 Troops".'
                      : `Waiting for ${currentPlayer.name} to make their move...`}
                  </div>
                </div>
              )}
            </div>

            {/* Interactive SVG Battlefield */}
            <svg
              className="island-svg"
              viewBox="0 0 760 420"
              preserveAspectRatio="xMidYMid meet"
            >
              {/* Region Polygons + Permanent Medal Emblems */}
              {terrain.regions.map((reg) => {
                const baseMap = new Map(terrain.bases.map((b) => [b.id, b]));
                const pts = reg.borderBaseIds
                  .map((bid) => baseMap.get(bid))
                  .filter(Boolean)
                  .sort((a, b) => {
                    const angA = Math.atan2(a!.y - reg.centerY, a!.x - reg.centerX);
                    const angB = Math.atan2(b!.y - reg.centerY, b!.x - reg.centerX);
                    return angA - angB;
                  })
                  .map((b) => `${b!.x},${b!.y}`)
                  .join(' ');

                const claimedBy = state.claimedRegions[reg.id];
                const fill =
                  claimedBy === 0
                    ? 'rgba(56, 189, 248, 0.25)'
                    : claimedBy === 1
                    ? 'rgba(244, 63, 94, 0.25)'
                    : reg.fillColor;

                return (
                  <g key={reg.id} pointerEvents="none">
                    <polygon
                      points={pts}
                      fill={fill}
                      stroke={
                        claimedBy === 0
                          ? 'rgba(56, 189, 248, 0.5)'
                          : claimedBy === 1
                          ? 'rgba(244, 63, 94, 0.5)'
                          : 'rgba(255,255,255,0.12)'
                      }
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                    />
                    <g transform={`translate(${reg.centerX}, ${reg.centerY})`}>
                      <circle
                        r={19}
                        fill={
                          claimedBy !== undefined
                            ? 'rgba(15, 23, 42, 0.72)'
                            : 'rgba(28, 22, 10, 0.88)'
                        }
                        stroke={
                          claimedBy === 0
                            ? '#38bdf8'
                            : claimedBy === 1
                            ? '#f43f5e'
                            : '#facc15'
                        }
                        strokeWidth={2}
                      />
                      {claimedBy !== undefined ? (
                        <text
                          y={4}
                          textAnchor="middle"
                          fill={claimedBy === 0 ? '#7dd3fc' : '#fda4af'}
                          fontSize="11"
                          fontWeight="900"
                        >
                          ✓ {reg.medals}
                        </text>
                      ) : (
                        <>
                          <text
                            y={-1}
                            textAnchor="middle"
                            fill="#fde047"
                            fontSize="11.5"
                            fontWeight="900"
                          >
                            🏅{reg.medals}
                          </text>
                          <text
                            y={11}
                            textAnchor="middle"
                            fill="rgba(255,255,255,0.65)"
                            fontSize="7"
                            fontWeight="700"
                          >
                            MEDAL{reg.medals > 1 ? 'S' : ''}
                          </text>
                        </>
                      )}
                    </g>
                  </g>
                );
              })}

              {/* Supply Line Paths */}
              {edges.map(({ a, b }) => {
                const topA = getTopTile(state, a.id);
                const topB = getTopTile(state, b.id);
                const ownA = topA ? topA.ownerIndex : a.hqOwner ?? null;
                const ownB = topB ? topB.ownerIndex : b.hqOwner ?? null;
                const blueRoad = ownA === 0 && ownB === 0;
                const redRoad = ownA === 1 && ownB === 1;

                return (
                  <line
                    key={`${a.id}_${b.id}`}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={
                      blueRoad
                        ? '#38bdf8'
                        : redRoad
                        ? '#f43f5e'
                        : terrain.pathColor
                    }
                    strokeWidth={blueRoad || redRoad ? 5 : 3.2}
                    strokeOpacity={blueRoad || redRoad ? 0.85 : 0.38}
                    strokeLinecap="round"
                  />
                );
              })}

              {/* Bases & HQs */}
              {terrain.bases.map((base) => {
                const stack = state.baseStacks[base.id] ?? [];
                const top = stack.length > 0 ? stack[stack.length - 1] : null;
                const isHq = base.hqOwner !== undefined;
                const isValid = validBaseSet.has(base.id);
                const isJumboTarget =
                  state.pending?.type === 'jumbo_discard' && isValid;

                const radius = isHq ? 34 : 26;
                const hqColor = base.hqOwner === 0 ? '#0284c7' : '#e11d48';
                const tileColor = top
                  ? top.ownerIndex === 0
                    ? '#0284c7'
                    : '#e11d48'
                  : 'rgba(15, 25, 38, 0.92)';

                const stackTooltip =
                  stack.length > 1
                    ? `Stack (${stack.length}): ${stack
                        .map(
                          (t) =>
                            `${t.ownerIndex === 0 ? 'Blue' : 'Red'} ${TROOP_DEFS[t.kind].name}(${TROOP_DEFS[t.kind].badge})`
                        )
                        .join(' -> ')}`
                    : base.label;

                return (
                  <g
                    key={base.id}
                    transform={`translate(${base.x}, ${base.y})`}
                    onClick={() => handleBaseClick(base.id)}
                    style={{ cursor: isValid ? 'pointer' : 'default' }}
                  >
                    <title>{stackTooltip}</title>

                    {/* Outer target pulse ring */}
                    {isValid && (
                      <circle
                        r={radius + 6}
                        fill="none"
                        stroke={isJumboTarget ? '#c084fc' : '#facc15'}
                        strokeWidth={3.5}
                        className="land-valid-target"
                      />
                    )}

                    {/* Base Circle / HQ Fortress */}
                    {isHq ? (
                      <>
                        <rect
                          x={-34}
                          y={-30}
                          width={68}
                          height={60}
                          rx={14}
                          fill={hqColor}
                          stroke={isValid ? '#fde047' : '#fff'}
                          strokeWidth={isValid ? 3.5 : 2.2}
                        />
                        <text
                          y={-6}
                          textAnchor="middle"
                          fill="#fff"
                          fontSize="16"
                        >
                          🏰
                        </text>
                        <text
                          y={12}
                          textAnchor="middle"
                          fill="#fff"
                          fontSize="9.5"
                          fontWeight="900"
                          letterSpacing="0.06em"
                        >
                          {base.label}
                        </text>
                      </>
                    ) : (
                      <>
                        <circle
                          r={radius}
                          fill={tileColor}
                          stroke={
                            isValid
                              ? isJumboTarget
                                ? '#e9d5ff'
                                : '#fde047'
                              : top
                              ? '#ffffff'
                              : 'rgba(255,255,255,0.38)'
                          }
                          strokeWidth={isValid ? 3.2 : top ? 2.4 : 1.8}
                        />

                        {top ? (
                          <>
                            <text y={-3} textAnchor="middle" fontSize="15">
                              {TROOP_DEFS[top.kind].emoji}
                            </text>
                            <text
                              y={12}
                              textAnchor="middle"
                              fill="#fff"
                              fontSize="8.5"
                              fontWeight="800"
                            >
                              {TROOP_DEFS[top.kind].name}
                            </text>
                            {/* Strength Badge Corner */}
                            <g transform="translate(18, -18)">
                              <circle
                                r={10.5}
                                fill="#0f172a"
                                stroke={
                                  top.kind === 'kwak' ? '#fde047' : '#ffffff'
                                }
                                strokeWidth={1.6}
                              />
                              <text
                                y={3.8}
                                textAnchor="middle"
                                fill={
                                  top.kind === 'kwak' ? '#fde047' : '#ffffff'
                                }
                                fontSize="11"
                                fontWeight="900"
                              >
                                {TROOP_DEFS[top.kind].badge}
                              </text>
                            </g>
                            {/* Stack Depth Indicator */}
                            {stack.length > 1 && (
                              <g transform="translate(-19, 17)">
                                <rect
                                  x={-11}
                                  y={-7}
                                  width={22}
                                  height={14}
                                  rx={5}
                                  fill="#0f172a"
                                  stroke="#94a3b8"
                                  strokeWidth={1}
                                />
                                <text
                                  y={3}
                                  textAnchor="middle"
                                  fill="#cbd5e1"
                                  fontSize="8.5"
                                  fontWeight="800"
                                >
                                  ×{stack.length}
                                </text>
                              </g>
                            )}
                          </>
                        ) : (
                          <text
                            y={4}
                            textAnchor="middle"
                            fill="rgba(255,255,255,0.45)"
                            fontSize="10.5"
                            fontWeight="700"
                          >
                            {base.label}
                          </text>
                        )}
                      </>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Right Sidebar: Opponent Rack + Battle Chronicle */}
        <aside className="right-sidebar">
          <div className="sidebar-section">
            <div className="sidebar-section-title">
              <span>{otherPlayer.name}’s Rack</span>
              <span>
                {otherPlayer.rack.length}/{MAX_RACK_SIZE} tiles
              </span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {otherPlayer.rack.length === 0 ? (
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Empty Rack
                </span>
              ) : (
                otherPlayer.rack.map((t) => (
                  <div
                    key={t.id}
                    style={{
                      width: 30,
                      height: 36,
                      borderRadius: 6,
                      background:
                        otherPlayer.id === 'p_1'
                          ? 'linear-gradient(135deg, #0369a1, #0c4a6e)'
                          : 'linear-gradient(135deg, #be123c, #881337)',
                      border: '1.5px solid rgba(255,255,255,0.28)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                    title="Hidden Opponent Troop"
                  >
                    <Lock size={12} color="rgba(255,255,255,0.65)" />
                  </div>
                ))
              )}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
              Reserve: {otherPlayer.reserve.length} • Discarded: {otherPlayer.discard.length}
            </div>
          </div>

          <div className="log-box">
            <div className="sidebar-section-title">
              <span>Battle Log</span>
              <span>Turn {state.turn}</span>
            </div>
            <div className="log-list">
              {state.log.map((entry) => (
                <div
                  key={entry.id}
                  className={`log-item ${
                    entry.category === 'win'
                      ? 'cat-system'
                      : entry.category === 'medal'
                      ? 'cat-spirit'
                      : entry.category === 'ability'
                      ? 'cat-fear'
                      : entry.category === 'deploy'
                      ? 'cat-power'
                      : ''
                  }`}
                >
                  {entry.message}
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* Bottom Dock: Your Private Troop Rack */}
      <section className="spirit-dock" style={{ height: 192 }}>
        <div className="player-tabs-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              className="spirit-dot"
              style={{ background: viewerPlayer.color, color: viewerPlayer.color }}
            />
            <strong style={{ fontSize: 13.5 }}>{viewerPlayer.name}’s Rack</strong>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              ({viewerPlayer.rack.length}/{MAX_RACK_SIZE} on Rack •{' '}
              {viewerPlayer.reserve.length} in Reserve)
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {canActNow && !state.pending && (
              <button
                type="button"
                className="btn btn-accent btn-sm"
                disabled={!canPlayerDraw(state, currIdx)}
                onClick={() => mutateShared((s) => drawTwoTroops(s))}
              >
                <Layers size={13} /> Draw 2 Troops (End Turn)
              </button>
            )}
          </div>
        </div>

        <div style={{ flex: 1, padding: '10px 14px', overflowX: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
          {hideLocalRack ? (
            <div style={{ width: '100%', textAlign: 'center' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setHotSeatRevealedTurnKey(turnKey)}
              >
                <Eye size={15} /> Reveal {viewerPlayer.name}’s Private Rack
              </button>
            </div>
          ) : viewerPlayer.rack.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              Your Rack is empty — click <strong>Draw 2 Troops</strong> to reinforce!
            </div>
          ) : (
            viewerPlayer.rack.map((tile) => {
              const def = TROOP_DEFS[tile.kind];
              const isSelected = selectedTileId === tile.id;
              const canDeployThis =
                canActNow &&
                (!state.pending || state.pending.type === 'capn_extra_deploy') &&
                getValidTargetBaseIds(state, currIdx, tile).length > 0;

              return (
                <button
                  key={tile.id}
                  type="button"
                  disabled={!canDeployThis}
                  onClick={() =>
                    setSelectedTileId((prev) =>
                      prev === tile.id ? null : tile.id
                    )
                  }
                  style={{
                    minWidth: 146,
                    width: 146,
                    height: '100%',
                    padding: '8px 10px',
                    borderRadius: 11,
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    background: isSelected
                      ? `linear-gradient(180deg, ${viewerPlayer.color}44 0%, #152538 100%)`
                      : 'linear-gradient(180deg, #1b2f45 0%, #111e2d 100%)',
                    border: `2px solid ${
                      isSelected
                        ? '#fde047'
                        : canDeployThis
                        ? `${viewerPlayer.color}88`
                        : 'rgba(148,179,209,0.16)'
                    }`,
                    boxShadow: isSelected
                      ? '0 0 16px rgba(250,204,21,0.38)'
                      : undefined,
                    transform: isSelected ? 'translateY(-4px)' : undefined,
                    transition: 'all 0.14s',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 20 }}>{def.emoji}</span>
                    <span
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: '50%',
                        background:
                          tile.kind === 'kwak'
                            ? 'linear-gradient(135deg, #fde047, #ca8a04)'
                            : viewerPlayer.color,
                        color: '#09111a',
                        fontWeight: 900,
                        fontSize: 13.5,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {def.badge}
                    </span>
                  </div>
                  <div className="font-display" style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>
                    {def.name}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', lineHeight: 1.3, flex: 1 }}>
                    {def.shortEffect}
                  </div>
                  <div style={{ fontSize: 10, fontWeight: 700, color: isSelected ? '#fde047' : canDeployThis ? '#7dd3fc' : 'var(--text-muted)' }}>
                    {isSelected
                      ? 'Click a glowing base!'
                      : canDeployThis
                      ? 'Click to Select'
                      : canActNow
                      ? 'No Legal Targets'
                      : 'Opponent Turn'}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Seat Claim Modal if joining an already-running LAN match */}
      {needsSeatClaim && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 460 }}>
            <h2 className="modal-title">Claim Your Squad</h2>
            <p className="modal-subtitle">
              Choose which Squad you are commanding in room <strong>{lanRoomId}</strong>.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {state.players.map((p) => {
                const taken = Boolean(seatOwners[p.id] && seatOwners[p.id] !== clientId);
                return (
                  <div
                    key={p.id}
                    className="dash-card-panel"
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="spirit-dot" style={{ background: p.color, color: p.color }} />
                      <strong>{p.name}</strong>
                    </div>
                    <button
                      type="button"
                      className={`btn btn-sm ${taken ? 'btn-ghost' : 'btn-primary'}`}
                      onClick={async () => {
                        if (!lanRoomId) return;
                        const res = await claimSeatInGame<ToyBattleState>(
                          lanRoomId,
                          clientId,
                          p.id,
                          taken
                        );
                        if (res.data) {
                          lastVersionRef.current = res.data.version;
                          applyRoomSnapshot(res.data);
                        }
                      }}
                    >
                      {taken ? 'Reclaim Seat' : `Command ${p.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Win / Draw Overlay */}
      {state.winnerIndex !== null && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 480, textAlign: 'center', borderColor: '#4ade80' }}>
            <Award size={48} color="#facc15" style={{ marginBottom: 10 }} />
            <h2 className="modal-title" style={{ fontSize: 28 }}>
              {state.winnerIndex === 'draw'
                ? 'BATTLE DRAW!'
                : `${state.players[state.winnerIndex].name.toUpperCase()} WINS!`}
            </h2>
            <p className="modal-subtitle">{state.winReason}</p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
              <button type="button" className="btn btn-primary" onClick={handleRematch}>
                <RotateCcw size={15} /> Rematch
              </button>
              <button type="button" className="btn btn-ghost" onClick={handleLeaveOrReset}>
                Change Terrain
              </button>
              <button type="button" className="btn btn-ghost" onClick={onBackHome}>
                Game Hub
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Rules Modal */}
      {showHelp && (
        <div className="modal-backdrop" onClick={() => setShowHelp(false)}>
          <div className="modal-card" style={{ maxWidth: 600 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 className="modal-title">Toy Battle — Quick Rules</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowHelp(false)}>
                <X size={15} />
              </button>
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div>
                <strong style={{ color: '#4ade80' }}>3 Ways to Win:</strong>
                <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                  <li><strong>Capture the Enemy HQ</strong>: Place any troop directly onto the opposing castle!</li>
                  <li><strong>Medal Victory</strong>: Surround Medal Regions by controlling every base around them to permanently claim their Medals (reach {state.medalGoal} Medals on {terrain.name}).</li>
                  <li><strong>Depletion</strong>: If your opponent cannot Draw or Deploy on their turn, highest Medals wins!</li>
                </ul>
              </div>
              <div>
                <strong style={{ color: '#7dd3fc' }}>Supply Line Rule:</strong> You can only deploy a troop to a base connected by an unbroken chain of your controlled bases back to your HQ (except <strong>Hook 4</strong>, who drops on any non-HQ base!). You can cover an enemy troop only with a <strong>strictly higher number</strong> (or <strong>Kwak ★</strong>, who covers anything and can be covered by anything!).
              </div>
              <div>
                <strong style={{ color: 'var(--gold-bright)' }}>All 8 Troop Abilities:</strong>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 6 }}>
                  {TROOP_LIST.map((t) => (
                    <div key={t.kind} style={{ fontSize: 11.5, padding: '4px 7px', borderRadius: 6, background: 'rgba(8,15,24,0.6)' }}>
                      <strong style={{ color: t.color }}>
                        {t.emoji} {t.badge} {t.name}:
                      </strong>{' '}
                      {t.shortEffect}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
