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
  FastForward,
  HelpCircle,
  Link2,
  Lock,
  LogOut,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Skull,
  Sparkles,
  Swords,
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
} from '../engine/lanSync';
import { ALL_FIGHT_CARDS, FIGHTER_LIST, FIGHTERS } from './fighters';
import { FightCardView } from './FightCardView';
import {
  commitBuildChoice,
  createTagTeamGame,
  enterBuildPhase,
  isFightRoundFinished,
  resolveNextClash,
} from './tagTeamEngine';
import {
  FighterId,
  FighterRuntimeState,
  TagTeamConfig,
  TagTeamPlayerState,
  TagTeamState,
} from './types';

interface TagTeamAppProps {
  initialRoomCode: string | null;
  onBackHome: () => void;
}

export const TagTeamApp: React.FC<TagTeamAppProps> = ({
  initialRoomCode,
  onBackHome,
}) => {
  const clientIdRef = useRef<string>(getClientId());
  const clientId = clientIdRef.current;
  const lastVersionRef = useRef<number>(0);

  // Game & LAN state
  const [state, setState] = useState<TagTeamState | null>(null);
  const [lanRoomId, setLanRoomId] = useState<string | null>(null);
  const [lanPhase, setLanPhase] = useState<'lobby' | 'playing' | null>(null);
  const [lobbyState, setLobbyState] = useState<LobbyState | null>(null);
  const [seatOwners, setSeatOwners] = useState<Record<string, string>>({});
  const [lanConnected, setLanConnected] = useState<boolean>(false);
  const [lanClientsCount, setLanClientsCount] = useState<number>(1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  // Setup screen state
  const [setupMode, setSetupMode] = useState<'lan' | 'ai' | 'local'>('lan');
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);
  const [myName, setMyName] = useState('Player 1');
  const [roomCodeInput, setRoomCodeInput] = useState(
    initialRoomCode || 'ARENA'
  );
  const [p1Name, setP1Name] = useState('Player 1');
  const [p2Name, setP2Name] = useState('Player 2');
  const [p1Team, setP1Team] = useState<[FighterId, FighterId]>(['joan', 'bodvar']);
  const [p2Team, setP2Team] = useState<[FighterId, FighterId]>([
    'wong',
    'chingshih',
  ]);

  // Build! interactive UI state
  const [selectedBuildCardId, setSelectedBuildCardId] = useState<string | null>(
    null
  );
  const [selectedInsertIndex, setSelectedInsertIndex] = useState<number | null>(
    null
  );
  const [hotSeatRevealedIndex, setHotSeatRevealedIndex] = useState<0 | 1 | null>(
    null
  );
  const [autoFighting, setAutoFighting] = useState(false);

  // Determine which player index (0 or 1) this browser controls in LAN mode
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

  const applyRoomSnapshot = useCallback((payload: RoomSyncPayload<TagTeamState>) => {
    setLanClientsCount(payload.connectedClients || 1);
    setLanPhase(payload.phase);
    setLobbyState(payload.lobby);
    setSeatOwners(payload.seatOwners || {});
    if (payload.phase === 'playing' && payload.state) {
      setState(payload.state);
    } else if (payload.phase === 'lobby') {
      setState(null);
    }
  }, []);

  // Poll active Tag Team LAN rooms while on Setup screen
  useEffect(() => {
    if (state || lanRoomId) return;
    let alive = true;
    const load = async () => {
      const list = await fetchActiveRooms('tag-team');
      if (alive) setActiveRooms(list);
    };
    load();
    const timer = setInterval(load, 3500);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [state, lanRoomId]);

  // Auto-join if opened with initialRoomCode
  useEffect(() => {
    if (!initialRoomCode) return;
    let alive = true;
    fetchRoomState<TagTeamState>(initialRoomCode).then(async (existing) => {
      if (!alive || !existing || existing.gameType !== 'tag-team') return;
      if (existing.phase === 'lobby') {
        const res = await joinLanLobby<TagTeamState>(initialRoomCode, clientId);
        if (alive && res.data) {
          lastVersionRef.current = res.data.version;
          setLanRoomId(res.data.roomId);
          setUrlParams('tag-team', res.data.roomId);
          applyRoomSnapshot(res.data);
        }
      } else if (existing.phase === 'playing' && existing.state) {
        lastVersionRef.current = existing.version;
        setLanRoomId(existing.roomId);
        setUrlParams('tag-team', existing.roomId);
        applyRoomSnapshot(existing);
      }
    });
    return () => {
      alive = false;
    };
  }, [initialRoomCode, clientId, applyRoomSnapshot]);

  // Subscribe to SSE room updates
  useEffect(() => {
    if (!lanRoomId) {
      setLanConnected(false);
      setLanClientsCount(1);
      return;
    }

    return subscribeToRoom<TagTeamState>(lanRoomId, {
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

  // Reset build selections whenever round or phase changes
  useEffect(() => {
    setSelectedBuildCardId(null);
    setSelectedInsertIndex(null);
    setHotSeatRevealedIndex(null);
    if (state?.phase !== 'fight') setAutoFighting(false);
  }, [state?.round, state?.phase]);

  const mutateShared = useCallback(
    (updater: (prev: TagTeamState) => TagTeamState) => {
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

  // Auto-Fight timer during Fight! Step
  useEffect(() => {
    if (!autoFighting || !state) return;
    if (state.phase !== 'fight' || state.winnerIndex !== null || isFightRoundFinished(state)) {
      setAutoFighting(false);
      return;
    }
    const t = setTimeout(() => {
      mutateShared((s) => resolveNextClash(s));
    }, 850);
    return () => clearTimeout(t);
  }, [autoFighting, state, mutateShared]);

  // === LOBBY ACTIONS ===
  const handleCreateLobby = async () => {
    setErrorMsg(null);
    const code = sanitizeRoomCode(roomCodeInput);
    const res = await createLanLobby<TagTeamState>(
      code,
      clientId,
      myName.trim() || 'Player 1',
      false,
      'tag-team'
    );
    if (res.error || !res.data) {
      setErrorMsg(res.error || 'Could not create Tag Team lobby');
      return;
    }
    lastVersionRef.current = res.data.version;
    setLanRoomId(code);
    setUrlParams('tag-team', code);
    applyRoomSnapshot(res.data);
  };

  const handleJoinRoom = async (roomId: string) => {
    setErrorMsg(null);
    const code = sanitizeRoomCode(roomId);
    const existing = await fetchRoomState<TagTeamState>(code);
    if (!existing) {
      setErrorMsg('Room not found.');
      return;
    }
    if (existing.phase === 'lobby') {
      const res = await joinLanLobby<TagTeamState>(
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
      setUrlParams('tag-team', code);
      applyRoomSnapshot(res.data);
    } else {
      lastVersionRef.current = existing.version;
      setLanRoomId(code);
      setUrlParams('tag-team', code);
      applyRoomSnapshot(existing);
    }
  };

  const handleToggleLobbyFighter = async (fid: FighterId) => {
    if (!lanRoomId || !lobbyState) return;
    const me = lobbyState.members.find((m) => m.clientId === clientId);
    if (!me) return;
    setErrorMsg(null);

    let nextFighters: string[];
    if (me.fighterIds.includes(fid)) {
      nextFighters = me.fighterIds.filter((id) => id !== fid);
    } else {
      if (me.fighterIds.length >= 2) {
        nextFighters = [me.fighterIds[1], fid];
      } else {
        nextFighters = [...me.fighterIds, fid];
      }
    }

    const res = await updateLobbyMember<TagTeamState>(lanRoomId, clientId, {
      fighterIds: nextFighters,
      ready: false,
    });
    if (res.error) setErrorMsg(res.error);
    else if (res.data) {
      lastVersionRef.current = res.data.version;
      applyRoomSnapshot(res.data);
    }
  };

  const handleUpdateLobbyMe = async (patch: { name?: string; ready?: boolean }) => {
    if (!lanRoomId) return;
    setErrorMsg(null);
    const res = await updateLobbyMember<TagTeamState>(lanRoomId, clientId, patch);
    if (res.error) setErrorMsg(res.error);
    else if (res.data) {
      lastVersionRef.current = res.data.version;
      applyRoomSnapshot(res.data);
    }
  };

  const handleStartLobbyMatch = async () => {
    if (!lanRoomId || !lobbyState) return;
    if (lobbyState.members.length !== 2) {
      setErrorMsg('Tag Team requires 2 players in the lobby!');
      return;
    }
    const [m0, m1] = lobbyState.members;
    if (m0.fighterIds.length !== 2 || m1.fighterIds.length !== 2) {
      setErrorMsg('Both players must choose 2 Fighters first.');
      return;
    }

    const cfg: TagTeamConfig = {
      players: [
        {
          name: m0.name.trim() || 'Player 1',
          fighterIds: [m0.fighterIds[0] as FighterId, m0.fighterIds[1] as FighterId],
        },
        {
          name: m1.name.trim() || 'Player 2',
          fighterIds: [m1.fighterIds[0] as FighterId, m1.fighterIds[1] as FighterId],
        },
      ],
    };

    const fresh = createTagTeamGame(cfg);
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
    setAutoFighting(false);
    if (lanRoomId && lanPhase === 'lobby') {
      await leaveLanLobby(lanRoomId, clientId);
    }
    setLanRoomId(null);
    setLanPhase(null);
    setLobbyState(null);
    setSeatOwners({});
    setState(null);
    setUrlParams('tag-team', null);
  };

  const handleRematch = () => {
    if (!state) return;
    const cfg: TagTeamConfig = {
      players: [
        {
          name: state.players[0].name,
          fighterIds: [
            state.players[0].fighters[0].fighterId,
            state.players[0].fighters[1].fighterId,
          ],
          isAi: state.players[0].isAi,
        },
        {
          name: state.players[1].name,
          fighterIds: [
            state.players[1].fighters[0].fighterId,
            state.players[1].fighters[1].fighterId,
          ],
          isAi: state.players[1].isAi,
        },
      ],
    };
    mutateShared(() => createTagTeamGame(cfg));
  };

  const handleCopyLink = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(window.location.href).catch(() => {});
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const toggleLocalTeamPick = (side: 0 | 1, fid: FighterId) => {
    const otherTeam = side === 0 ? p2Team : p1Team;
    if (otherTeam.includes(fid)) return;
    const setter = side === 0 ? setP1Team : setP2Team;
    setter((prev) => {
      if (prev.includes(fid)) return prev;
      return [prev[1], fid];
    });
  };

  const startLocalOrAiMatch = () => {
    const cfg: TagTeamConfig = {
      players: [
        { name: p1Name.trim() || 'Player 1', fighterIds: p1Team, isAi: false },
        {
          name: setupMode === 'ai' ? 'Arena Bot' : p2Name.trim() || 'Player 2',
          fighterIds: p2Team,
          isAi: setupMode === 'ai',
        },
      ],
    };
    setLanRoomId(null);
    setLanPhase(null);
    setState(createTagTeamGame(cfg));
  };

  // === VIEW 1: TAG TEAM LAN CHARACTER SELECT LOBBY ===
  if (lanRoomId && lanPhase === 'lobby' && lobbyState) {
    const me = lobbyState.members.find((m) => m.clientId === clientId) ?? null;
    const isHost = lobbyState.hostClientId === clientId;
    const bothReadyToStart =
      lobbyState.members.length === 2 &&
      lobbyState.members.every((m) => m.fighterIds.length === 2);

    return (
      <div className="setup-screen">
        <div className="setup-container">
          <div className="setup-hero" style={{ marginBottom: 16 }}>
            <h1 style={{ fontSize: 34, color: '#fb923c' }}>
              TAG TEAM — FIGHTER SELECT LOBBY
            </h1>
            <p>
              Each player drafts a tag team of <strong>2 Fighters</strong>. Your Build! cards stay secret on your own screen!
            </p>
          </div>

          {/* Room Bar */}
          <div
            className="dash-card-panel"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              padding: '12px 16px',
              borderColor: 'rgba(251, 146, 60, 0.5)',
              marginBottom: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Wifi size={15} color="#34d399" />
              <strong style={{ color: 'var(--gold-bright)', letterSpacing: '0.06em' }}>
                ROOM: {lanRoomId}
              </strong>
              <span style={{ fontSize: 12, color: '#7dd3fc' }}>
                {lobbyState.members.length}/2 Players ({lanClientsCount} online)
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

          {/* 2 Player Slots */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
            {[0, 1].map((slot) => {
              const m = lobbyState.members[slot];
              if (!m) {
                return (
                  <div
                    key={slot}
                    className="dash-card-panel"
                    style={{ padding: 16, textAlign: 'center', borderStyle: 'dashed', color: 'var(--text-muted)' }}
                  >
                    Waiting for Player {slot + 1} to join Room <strong>{lanRoomId}</strong>...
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
                    borderColor: isMe ? 'var(--gold)' : 'var(--border-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                    {isMe ? (
                      <input
                        className="setup-input"
                        style={{ padding: '4px 8px', fontWeight: 700 }}
                        value={m.name}
                        onChange={(e) => handleUpdateLobbyMe({ name: e.target.value })}
                      />
                    ) : (
                      <strong>{m.name}</strong>
                    )}
                    {m.clientId === lobbyState.hostClientId && (
                      <Crown size={14} color="#facc15" />
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {m.fighterIds.length === 0 ? (
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          Pick 2 Fighters below...
                        </span>
                      ) : (
                        m.fighterIds.map((fid) => {
                          const f = FIGHTERS[fid as FighterId];
                          return (
                            <span
                              key={fid}
                              style={{
                                fontSize: 11.5,
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: 99,
                                background: `${f.color}28`,
                                border: `1px solid ${f.color}`,
                                color: '#fff',
                              }}
                            >
                              {f.name}
                            </span>
                          );
                        })
                      )}
                    </div>
                    {isMe ? (
                      <button
                        type="button"
                        className={`btn btn-sm ${m.ready ? 'btn-ghost' : 'btn-success'}`}
                        disabled={m.fighterIds.length !== 2}
                        onClick={() => handleUpdateLobbyMe({ ready: !m.ready })}
                      >
                        <CheckCircle2 size={13} /> {m.ready ? 'Unready' : 'Ready'}
                      </button>
                    ) : (
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: m.ready ? '#6ee7b7' : 'var(--text-muted)' }}>
                        {m.ready ? 'Ready ✓' : `${m.fighterIds.length}/2`}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 8 Fighters Roster Grid */}
          <div className="setup-grid">
            {FIGHTER_LIST.map((f) => {
              const owner = lobbyState.members.find((m) => m.fighterIds.includes(f.id));
              const isMine = owner?.clientId === clientId;
              const takenByOther = Boolean(owner && !isMine);

              return (
                <div
                  key={f.id}
                  className="setup-player-card"
                  style={{
                    borderColor: isMine ? f.color : `${f.color}44`,
                    boxShadow: isMine ? `0 0 18px ${f.color}44` : undefined,
                    opacity: takenByOther ? 0.55 : 1,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div className="font-display" style={{ fontSize: 16, fontWeight: 700, color: f.color }}>
                        {f.name}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {f.title}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', fontSize: 11.5 }}>
                      <div style={{ color: '#4ade80', fontWeight: 700 }}>{f.maxHp} HP</div>
                      <div style={{ color: '#c084fc', fontWeight: 700 }}>{f.startingPower} PWR</div>
                    </div>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--gold)', fontWeight: 600 }}>
                    {f.archetype}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.35, flex: 1 }}>
                    {f.summary}
                  </div>
                  <button
                    type="button"
                    className={`btn btn-sm ${
                      isMine ? 'btn-success' : takenByOther ? 'btn-ghost' : 'btn-primary'
                    }`}
                    style={{ width: '100%' }}
                    disabled={takenByOther || !me}
                    onClick={() => handleToggleLobbyFighter(f.id)}
                  >
                    {isMine
                      ? '✓ On Your Team'
                      : takenByOther && owner
                      ? `Drafted by ${owner.name}`
                      : `Draft ${f.name}`}
                  </button>
                </div>
              );
            })}
          </div>

          <div style={{ marginTop: 22, textAlign: 'center' }}>
            {isHost ? (
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '12px 34px', fontSize: 15 }}
                disabled={!bothReadyToStart}
                onClick={handleStartLobbyMatch}
              >
                <Swords size={16} />{' '}
                {bothReadyToStart
                  ? 'START TAG TEAM MATCH!'
                  : 'Waiting for Both Players to Pick 2 Fighters...'}
              </button>
            ) : (
              <div className="dash-card-panel" style={{ display: 'inline-block', padding: '10px 20px', fontSize: 13 }}>
                Waiting for the Host to start the match...
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // === VIEW 2: TAG TEAM SETUP SCREEN ===
  if (!state) {
    return (
      <div className="setup-screen">
        <div className="setup-container">
          <div style={{ marginBottom: 10 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onBackHome}>
              <ArrowLeft size={14} /> Back to Game Hub
            </button>
          </div>

          <div className="setup-hero" style={{ marginBottom: 18 }}>
            <h1 style={{ fontSize: 38, color: '#fb923c' }}>TAG TEAM</h1>
            <p>
              2-Player Deck-Programming Auto-Battler • Never Shuffle Your Deck • Outsmart Your Opponent
            </p>
          </div>

          {/* Mode Tabs */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 18, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn ${setupMode === 'lan' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setSetupMode('lan')}
            >
              <Wifi size={15} /> LAN 2P (Secret Drafting)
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
              <Users size={15} /> Local 2P Pass-and-Play
            </button>
          </div>

          {setupMode === 'lan' ? (
            <div style={{ maxWidth: 720, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Active Tag Team LAN Rooms */}
              <div
                className="dash-card-panel"
                style={{
                  padding: '14px 18px',
                  borderColor: activeRooms.length > 0 ? 'rgba(52, 211, 153, 0.5)' : 'var(--border-subtle)',
                  background: activeRooms.length > 0 ? 'rgba(6, 78, 59, 0.22)' : undefined,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 700, color: activeRooms.length > 0 ? '#6ee7b7' : 'var(--gold)', marginBottom: 8 }}>
                  <Radio size={14} /> ACTIVE TAG TEAM LAN ROOMS
                </div>
                {activeRooms.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
                    No active Tag Team lobbies on your network yet. Create one below!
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
                            {r.phase === 'lobby' ? 'Fighter Select Open' : `Round ${r.turn}`} •{' '}
                            {r.playersSummary.join(' vs ')}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-success btn-sm"
                          onClick={() => handleJoinRoom(r.roomId)}
                        >
                          <Wifi size={13} /> {r.phase === 'lobby' ? 'Join Lobby' : 'Join Match'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Create Lobby */}
              <div className="dash-card-panel" style={{ padding: '18px 20px' }}>
                <h2 className="font-display" style={{ margin: '0 0 6px', fontSize: 18, color: 'var(--gold-bright)' }}>
                  Host a Tag Team Lobby
                </h2>
                <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--text-secondary)' }}>
                  Each player joins on their own screen, drafts 2 Fighters in the lobby, and secretly inserts cards during every Build! step.
                </p>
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
                {errorMsg && (
                  <div style={{ color: '#fca5a5', fontSize: 12, marginBottom: 10 }}>{errorMsg}</div>
                )}
                <button type="button" className="btn btn-primary" onClick={handleCreateLobby}>
                  <Play size={15} /> Create Fighter Select Lobby ({sanitizeRoomCode(roomCodeInput)})
                </button>
              </div>
            </div>
          ) : (
            <div>
              {/* Local / AI Team Picker */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 16 }}>
                {[0, 1].map((side) => {
                  const isP1 = side === 0;
                  const team = isP1 ? p1Team : p2Team;
                  return (
                    <div key={side} className="dash-card-panel" style={{ padding: 14 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                        {isP1 ? (
                          <input
                            className="setup-input"
                            style={{ maxWidth: 200, fontWeight: 700 }}
                            value={p1Name}
                            onChange={(e) => setP1Name(e.target.value)}
                          />
                        ) : setupMode === 'ai' ? (
                          <strong style={{ color: '#38bdf8' }}>Arena Bot (AI)</strong>
                        ) : (
                          <input
                            className="setup-input"
                            style={{ maxWidth: 200, fontWeight: 700 }}
                            value={p2Name}
                            onChange={(e) => setP2Name(e.target.value)}
                          />
                        )}
                        <span style={{ fontSize: 12, color: 'var(--gold)' }}>
                          Team: {FIGHTERS[team[0]].name} &amp; {FIGHTERS[team[1]].name}
                        </span>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                        {FIGHTER_LIST.map((f) => {
                          const pickedHere = team.includes(f.id);
                          const pickedOther = (isP1 ? p2Team : p1Team).includes(f.id);
                          return (
                            <button
                              key={f.id}
                              type="button"
                              className="btn btn-sm"
                              disabled={pickedOther}
                              onClick={() => toggleLocalTeamPick(side as 0 | 1, f.id)}
                              style={{
                                flexDirection: 'column',
                                padding: '7px 4px',
                                background: pickedHere
                                  ? `${f.color}30`
                                  : 'rgba(8,15,24,0.65)',
                                border: `1.5px solid ${
                                  pickedHere ? f.color : 'rgba(148,179,209,0.16)'
                                }`,
                                opacity: pickedOther ? 0.35 : 1,
                              }}
                            >
                              <span style={{ fontWeight: 700, fontSize: 11.5, color: pickedHere ? '#fff' : f.color }}>
                                {f.name}
                              </span>
                              <span style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>
                                {f.maxHp}HP • {f.startingPower}P
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ textAlign: 'center' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '12px 34px', fontSize: 15 }}
                  onClick={startLocalOrAiMatch}
                >
                  <Swords size={16} /> Start Tag Team Match!
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // === VIEW 3: LIVE TAG TEAM ARENA ===
  const needsSeatClaim = Boolean(
    lanRoomId && lanPhase === 'playing' && controlledPlayerIndex === null
  );

  // Determine which player is currently programming their deck in Build! Step
  let activeBuildPlayerIndex: 0 | 1 | null = null;
  if (state.phase === 'build') {
    if (lanRoomId) {
      if (
        controlledPlayerIndex !== null &&
        !state.players[controlledPlayerIndex].buildLocked
      ) {
        activeBuildPlayerIndex = controlledPlayerIndex;
      }
    } else {
      // Local / AI mode: first unlocked human player
      if (!state.players[0].isAi && !state.players[0].buildLocked) {
        activeBuildPlayerIndex = 0;
      } else if (!state.players[1].isAi && !state.players[1].buildLocked) {
        activeBuildPlayerIndex = 1;
      }
    }
  }

  const isLocalHotSeat = !lanRoomId && !state.players[0].isAi && !state.players[1].isAi;
  const needsPrivacyCover =
    isLocalHotSeat &&
    activeBuildPlayerIndex !== null &&
    hotSeatRevealedIndex !== activeBuildPlayerIndex;

  // Which player's full deck is visible at bottom (in LAN: only YOUR own deck; in AI: P1; in Local: hidden during build unless revealed)
  const myViewerIndex: 0 | 1 | null = lanRoomId
    ? controlledPlayerIndex
    : state.players[1].isAi
    ? 0
    : state.phase === 'build'
    ? hotSeatRevealedIndex
    : null;

  const renderFighterPanel = (
    fighter: FighterRuntimeState,
    isActive: boolean
  ) => {
    const def = FIGHTERS[fighter.fighterId];
    const hpPct = Math.max(0, (fighter.hp / fighter.maxHp) * 100);
    return (
      <div
        key={fighter.fighterId}
        style={{
          flex: 1,
          padding: '9px 11px',
          borderRadius: 10,
          background: isActive
            ? `linear-gradient(135deg, ${def.color}28 0%, rgba(16,28,42,0.95) 100%)`
            : 'rgba(13, 23, 36, 0.85)',
          border: `1.5px solid ${
            fighter.hp <= 0
              ? '#f43f5e'
              : isActive
              ? def.color
              : 'var(--border-subtle)'
          }`,
          boxShadow: isActive ? `0 0 16px ${def.color}33` : undefined,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
          <span className="font-display" style={{ fontWeight: 700, fontSize: 14, color: def.color }}>
            {def.name}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            {fighter.poison > 0 && (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 800,
                  padding: '1px 5px',
                  borderRadius: 4,
                  background: 'rgba(168, 85, 247, 0.28)',
                  color: '#e9d5ff',
                }}
                title="Poison deals direct damage when this Fighter reveals a card"
              >
                ☠ {fighter.poison}
              </span>
            )}
            <span
              style={{
                fontSize: 9.5,
                fontWeight: 800,
                padding: '1px 6px',
                borderRadius: 99,
                background:
                  fighter.hp <= 0
                    ? '#dc2626'
                    : isActive
                    ? def.color
                    : 'rgba(148,179,209,0.16)',
                color: fighter.hp <= 0 || isActive ? '#09111a' : 'var(--text-muted)',
              }}
            >
              {fighter.hp <= 0 ? 'KO!' : isActive ? 'ACTIVE' : 'PARTNER'}
            </span>
          </div>
        </div>

        {/* HP Bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <div style={{ flex: 1, height: 10, borderRadius: 99, background: 'rgba(0,0,0,0.45)', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.12)' }}>
            <div
              style={{
                width: `${hpPct}%`,
                height: '100%',
                background:
                  hpPct > 50
                    ? 'linear-gradient(90deg, #16a34a, #4ade80)'
                    : hpPct > 25
                    ? 'linear-gradient(90deg, #d97706, #facc15)'
                    : 'linear-gradient(90deg, #b91c1c, #f43f5e)',
                transition: 'width 0.35s ease',
              }}
            />
          </div>
          <span style={{ fontSize: 12, fontWeight: 800, minWidth: 46, textAlign: 'right' }}>
            {fighter.hp}/{fighter.maxHp}
          </span>
        </div>

        {/* Purple Power Cubes */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11 }}>
          <span style={{ color: 'var(--text-muted)' }}>Power Cubes</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {[0, 1, 2, 3, 4, 5].map((cubeIdx) => (
              <span
                key={cubeIdx}
                style={{
                  width: 11,
                  height: 11,
                  borderRadius: 2.5,
                  background:
                    cubeIdx < fighter.power
                      ? 'linear-gradient(135deg, #d8b4fe, #9333ea)'
                      : 'rgba(255,255,255,0.08)',
                  border:
                    cubeIdx < fighter.power
                      ? '1px solid #f3e8ff'
                      : '1px solid rgba(255,255,255,0.12)',
                  boxShadow:
                    cubeIdx < fighter.power
                      ? '0 0 6px rgba(192, 132, 252, 0.55)'
                      : undefined,
                }}
              />
            ))}
            <strong style={{ color: '#d8b4fe', marginLeft: 3 }}>{fighter.power}</strong>
          </div>
        </div>
      </div>
    );
  };

  const renderDeckStrip = (player: TagTeamPlayerState, sideIdx: 0 | 1) => {
    const canSeeHidden = myViewerIndex === sideIdx;
    return (
      <div className="dash-card-panel" style={{ padding: '8px 10px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: 'var(--gold)', marginBottom: 6 }}>
          <span>
            {player.name}’s Fight Deck ({player.fightDeck.length} cards)
            {canSeeHidden && ' • YOUR DECK'}
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            Build Pool: {player.buildDeck.length}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 3 }}>
          {player.fightDeck.map((slot, i) => {
            const visible = canSeeHidden || slot.revealedEver;
            const isCurrent = state.phase === 'fight' && state.fightTurnIndex - 1 === i;
            const isNext = state.phase === 'fight' && state.fightTurnIndex === i;
            if (!visible) {
              return (
                <div
                  key={i}
                  style={{
                    minWidth: 112,
                    padding: '8px',
                    borderRadius: 8,
                    background: 'rgba(9, 15, 24, 0.85)',
                    border: `1.5px dashed ${isNext ? '#facc15' : 'rgba(148,179,209,0.28)'}`,
                    textAlign: 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-muted)' }}>
                    TURN #{i + 1}
                  </span>
                  <Lock size={14} color="#64748b" />
                  <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                    Secret Card
                  </span>
                </div>
              );
            }
            const card = ALL_FIGHT_CARDS[slot.cardId];
            return (
              <div
                key={`${slot.cardId}_${i}`}
                style={{
                  outline: isCurrent
                    ? '2px solid #facc15'
                    : isNext
                    ? '2px solid #38bdf8'
                    : 'none',
                  borderRadius: 11,
                }}
              >
                <FightCardView
                  card={card}
                  compact
                  badgeText={`#${i + 1}${!slot.revealedEver ? ' NEW' : ''}`}
                />
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const fightFinished = isFightRoundFinished(state);

  return (
    <div className="app-shell">
      {/* Top Arena Bar */}
      <header className="top-bar">
        <div className="top-bar-brand">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onBackHome}>
            <ArrowLeft size={13} /> Hub
          </button>
          <h1 className="top-bar-title" style={{ color: '#fb923c' }}>
            TAG TEAM
          </h1>
          <span className="turn-badge">Round {state.round}</span>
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

        <div className="phase-stepper">
          <span className={`phase-pill phase-invader ${state.phase === 'fight' ? 'active' : ''}`}>
            1. FIGHT! Step
          </span>
          <span className={`phase-pill phase-fast ${state.phase === 'build' ? 'active' : ''}`}>
            2. BUILD! Step
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowHelp(true)}>
            <HelpCircle size={13} /> Rules
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleLeaveOrReset}>
            <RotateCcw size={13} /> Leave
          </button>
        </div>
      </header>

      {/* Main Arena Body */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Fighter Teams Row */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          {([0, 1] as const).map((idx) => {
            const p = state.players[idx];
            const isMine = controlledPlayerIndex === idx;
            return (
              <div
                key={p.id}
                className="dash-card-panel"
                style={{
                  padding: '10px 12px',
                  borderColor: isMine ? 'var(--gold)' : 'var(--border-subtle)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 14 }}>{p.name}</strong>
                    {isMine && (
                      <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 4, background: 'rgba(232,193,112,0.25)', color: '#fde68a', fontWeight: 800 }}>
                        YOU
                      </span>
                    )}
                    {p.isAi && (
                      <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 4, background: 'rgba(56,189,248,0.2)', color: '#7dd3fc', fontWeight: 700 }}>
                        BOT
                      </span>
                    )}
                  </div>
                  {state.phase === 'build' && (
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: p.buildLocked ? '#6ee7b7' : '#fdba74',
                      }}
                    >
                      {p.buildLocked ? 'Build Locked ✓' : 'Drafting Card...'}
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {renderFighterPanel(p.fighters[0], p.activeFighterIndex === 0)}
                  {renderFighterPanel(p.fighters[1], p.activeFighterIndex === 1)}
                </div>
              </div>
            );
          })}
        </div>

        {/* Center Stage: FIGHT! OR BUILD! */}
        {state.phase === 'fight' && (
          <div
            className="dash-card-panel"
            style={{
              padding: '16px 20px',
              background: 'radial-gradient(circle at 50% 0%, rgba(185, 28, 28, 0.22) 0%, rgba(14, 24, 38, 0.92) 70%)',
              borderColor: 'rgba(251, 146, 60, 0.45)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <div className="font-display" style={{ fontSize: 18, fontWeight: 700, color: '#fdba74' }}>
                  ROUND {state.round} — FIGHT! STEP (Clash {Math.min(state.fightTurnIndex, state.players[0].fightDeck.length)} / {state.players[0].fightDeck.length})
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Both players flip their next Fight Card simultaneously. Attacks deal damage equal to your Fighter’s Power Cubes!
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                {!fightFinished ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={needsSeatClaim}
                      onClick={() => mutateShared((s) => resolveNextClash(s))}
                    >
                      <Swords size={15} /> Reveal Clash #{state.fightTurnIndex + 1}
                    </button>
                    <button
                      type="button"
                      className={`btn ${autoFighting ? 'btn-danger' : 'btn-accent'}`}
                      disabled={needsSeatClaim}
                      onClick={() => setAutoFighting((v) => !v)}
                    >
                      <FastForward size={14} /> {autoFighting ? 'Pause' : 'Auto-Fight'}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn btn-success"
                    style={{ padding: '9px 22px', fontSize: 14 }}
                    disabled={needsSeatClaim}
                    onClick={() => mutateShared((s) => enterBuildPhase(s))}
                  >
                    <Sparkles size={15} /> Round Complete — Start BUILD! Step
                  </button>
                )}
              </div>
            </div>

            {/* Active Clash Cards VS Display */}
            {state.lastClash && state.lastClash.round === state.round ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 22, flexWrap: 'wrap' }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 5 }}>
                    {state.players[0].name}
                  </div>
                  <FightCardView
                    card={ALL_FIGHT_CARDS[state.lastClash.p1CardId]}
                    badgeText={`Clash #${state.lastClash.turnNumber}`}
                  />
                </div>

                <div style={{ maxWidth: 320, minWidth: 220, textAlign: 'center' }}>
                  <div
                    className="font-display"
                    style={{ fontSize: 28, fontWeight: 800, color: '#facc15', marginBottom: 8 }}
                  >
                    VS
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 5,
                      textAlign: 'left',
                      background: 'rgba(8, 15, 24, 0.7)',
                      padding: '10px 12px',
                      borderRadius: 9,
                      border: '1px solid var(--border-subtle)',
                      fontSize: 12,
                      color: 'var(--text-primary)',
                    }}
                  >
                    {state.lastClash.notes.map((n, i) => (
                      <div key={i}>• {n}</div>
                    ))}
                  </div>
                </div>

                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 5 }}>
                    {state.players[1].name}
                  </div>
                  <FightCardView
                    card={ALL_FIGHT_CARDS[state.lastClash.p2CardId]}
                    badgeText={`Clash #${state.lastClash.turnNumber}`}
                  />
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-muted)', fontSize: 14 }}>
                Click <strong>Reveal Clash #1</strong> or <strong>Auto-Fight</strong> to begin Round {state.round}!
              </div>
            )}
          </div>
        )}

        {/* BUILD! STEP */}
        {state.phase === 'build' && (
          <div
            className="dash-card-panel"
            style={{
              padding: '16px 20px',
              background: 'radial-gradient(circle at 50% 0%, rgba(14, 116, 144, 0.22) 0%, rgba(14, 24, 38, 0.94) 70%)',
              borderColor: 'rgba(56, 189, 248, 0.5)',
            }}
          >
            {activeBuildPlayerIndex === null ? (
              <div style={{ textAlign: 'center', padding: '20px 0' }}>
                <div className="font-display" style={{ fontSize: 20, color: '#6ee7b7', marginBottom: 6 }}>
                  YOUR FIGHT DECK IS LOCKED IN ✓
                </div>
                <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13.5 }}>
                  Waiting for your opponent to secretly pick 1 of 3 cards and slot it into their Fight Deck...
                </p>
              </div>
            ) : needsPrivacyCover ? (
              <div style={{ textAlign: 'center', padding: '26px 0' }}>
                <EyeOff size={36} color="#38bdf8" style={{ marginBottom: 8 }} />
                <div className="font-display" style={{ fontSize: 22, color: 'var(--gold-bright)', marginBottom: 6 }}>
                  PASS SCREEN TO {state.players[activeBuildPlayerIndex].name.toUpperCase()}
                </div>
                <p style={{ margin: '0 0 14px', color: 'var(--text-secondary)', fontSize: 13 }}>
                  Keep your drafted card and insertion slot secret from your opponent!
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setHotSeatRevealedIndex(activeBuildPlayerIndex)}
                >
                  <Eye size={15} /> Reveal {state.players[activeBuildPlayerIndex].name}’s 3 Build Cards
                </button>
              </div>
            ) : (
              (() => {
                const builder = state.players[activeBuildPlayerIndex];
                const opp = state.players[activeBuildPlayerIndex === 0 ? 1 : 0];
                return (
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                      <div>
                        <div className="font-display" style={{ fontSize: 18, fontWeight: 700, color: '#7dd3fc' }}>
                          BUILD! STEP — {builder.name}: Draft 1 of 3 Cards
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          1) Pick 1 card below. 2) Choose WHERE to slide it into your Fight Deck (existing cards stay in order!).
                        </div>
                      </div>

                      <button
                        type="button"
                        className="btn btn-success"
                        disabled={
                          selectedBuildCardId === null ||
                          selectedInsertIndex === null
                        }
                        onClick={() => {
                          if (
                            selectedBuildCardId !== null &&
                            selectedInsertIndex !== null
                          ) {
                            const pidx = activeBuildPlayerIndex;
                            const cid = selectedBuildCardId;
                            const ins = selectedInsertIndex;
                            setSelectedBuildCardId(null);
                            setSelectedInsertIndex(null);
                            setHotSeatRevealedIndex(null);
                            mutateShared((s) =>
                              commitBuildChoice(s, pidx, cid, ins)
                            );
                          }
                        }}
                      >
                        <CheckCircle2 size={15} /> Lock In Card at Slot #
                        {selectedInsertIndex !== null ? selectedInsertIndex + 1 : '?'}
                      </button>
                    </div>

                    {/* Step 1: 3 Drafted Cards */}
                    <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap', marginBottom: 16 }}>
                      {builder.buildOptions.map((cid) => (
                        <FightCardView
                          key={cid}
                          card={ALL_FIGHT_CARDS[cid]}
                          selected={selectedBuildCardId === cid}
                          onClick={() => setSelectedBuildCardId(cid)}
                        />
                      ))}
                    </div>

                    {/* Step 2: Visual Deck Insertion Timeline with Opponent Known-Card Alignment */}
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--gold)', marginBottom: 6 }}>
                      CHOOSE INSERTION SLOT IN YOUR FIGHT DECK (Opponent’s known cards shown below each slot for counter-programming):
                    </div>
                    <div style={{ display: 'flex', alignItems: 'stretch', gap: 6, overflowX: 'auto', paddingBottom: 6 }}>
                      {Array.from({ length: builder.fightDeck.length + 1 }).map(
                        (_, insertPos) => {
                          const isPickedPos = selectedInsertIndex === insertPos;
                          const existingSlot = builder.fightDeck[insertPos];
                          const oppSlot = opp.fightDeck[insertPos];
                          const oppKnownCard =
                            oppSlot && oppSlot.revealedEver
                              ? ALL_FIGHT_CARDS[oppSlot.cardId]
                              : null;

                          return (
                            <React.Fragment key={insertPos}>
                              {/* Insertion Slot Button */}
                              <button
                                type="button"
                                onClick={() => setSelectedInsertIndex(insertPos)}
                                style={{
                                  minWidth: 74,
                                  padding: '8px 6px',
                                  borderRadius: 9,
                                  border: `2px dashed ${
                                    isPickedPos
                                      ? '#34d399'
                                      : 'rgba(56, 189, 248, 0.55)'
                                  }`,
                                  background: isPickedPos
                                    ? 'rgba(16, 185, 129, 0.25)'
                                    : 'rgba(14, 116, 144, 0.14)',
                                  color: isPickedPos ? '#a7f3d0' : '#7dd3fc',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: 4,
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                }}
                              >
                                <Plus size={15} />
                                <span>
                                  {insertPos === 0
                                    ? 'Top (#1)'
                                    : insertPos === builder.fightDeck.length
                                    ? `End (#${insertPos + 1})`
                                    : `Slot #${insertPos + 1}`}
                                </span>
                                {isPickedPos && <span>✓ HERE</span>}
                              </button>

                              {/* Existing Card at insertPos + Opponent Known Card Hint */}
                              {existingSlot && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                  <FightCardView
                                    card={ALL_FIGHT_CARDS[existingSlot.cardId]}
                                    compact
                                    badgeText={`Now #${insertPos + 1}`}
                                  />
                                  <div
                                    style={{
                                      fontSize: 10,
                                      padding: '3px 6px',
                                      borderRadius: 5,
                                      background: 'rgba(8,15,24,0.75)',
                                      border: '1px solid var(--border-subtle)',
                                      color: oppKnownCard ? '#fca5a5' : 'var(--text-muted)',
                                      textAlign: 'center',
                                    }}
                                  >
                                    Opp #{insertPos + 1}:{' '}
                                    {oppKnownCard
                                      ? `${FIGHTERS[oppKnownCard.fighterId].name} (${oppKnownCard.name})`
                                      : 'Hidden ?'}
                                  </div>
                                </div>
                              )}
                            </React.Fragment>
                          );
                        }
                      )}
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        )}

        {/* Deck Strips & Combat Chronicle */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 290px', gap: 12 }}>
          {renderDeckStrip(state.players[0], 0)}
          {renderDeckStrip(state.players[1], 1)}

          <div className="dash-card-panel" style={{ padding: '8px 10px', maxHeight: 205, display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--gold)', marginBottom: 5 }}>
              COMBAT LOG
            </div>
            <div className="log-list">
              {state.log.map((entry) => (
                <div
                  key={entry.id}
                  className={`log-item ${
                    entry.category === 'ko'
                      ? 'cat-blight'
                      : entry.category === 'bonus'
                      ? 'cat-fear'
                      : entry.category === 'system'
                      ? 'cat-system'
                      : 'cat-power'
                  }`}
                >
                  {entry.message}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Seat Claim Modal for joining a running LAN match */}
      {needsSeatClaim && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 460 }}>
            <h2 className="modal-title">Choose Your Seat</h2>
            <p className="modal-subtitle">
              Select which player you are controlling in Tag Team room <strong>{lanRoomId}</strong>.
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
                    <div>
                      <strong>{p.name}</strong>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {FIGHTERS[p.fighters[0].fighterId].name} &amp;{' '}
                        {FIGHTERS[p.fighters[1].fighterId].name}
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`btn btn-sm ${taken ? 'btn-ghost' : 'btn-primary'}`}
                      onClick={async () => {
                        if (!lanRoomId) return;
                        const res = await claimSeatInGame<TagTeamState>(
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
                      {taken ? 'Reclaim Seat' : `Play as ${p.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* KO / Match Over Modal */}
      {state.winnerIndex !== null && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 480, textAlign: 'center', borderColor: '#facc15' }}>
            <div style={{ marginBottom: 10 }}>
              {state.winnerIndex === 'draw' ? (
                <Skull size={48} color="#facc15" />
              ) : (
                <Award size={48} color="#34d399" />
              )}
            </div>
            <h2 className="modal-title" style={{ fontSize: 28 }}>
              {state.winnerIndex === 'draw'
                ? 'DOUBLE KNOCKOUT!'
                : `${state.players[state.winnerIndex].name.toUpperCase()} WINS!`}
            </h2>
            <p className="modal-subtitle">{state.winReason}</p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
              <button type="button" className="btn btn-primary" onClick={handleRematch}>
                <RotateCcw size={15} /> Rematch
              </button>
              <button type="button" className="btn btn-ghost" onClick={handleLeaveOrReset}>
                Change Fighters
              </button>
              <button type="button" className="btn btn-ghost" onClick={onBackHome}>
                Game Hub
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tag Team Quick Rules Modal */}
      {showHelp && (
        <div className="modal-backdrop" onClick={() => setShowHelp(false)}>
          <div className="modal-card" style={{ maxWidth: 580 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 className="modal-title">Tag Team — How to Play</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowHelp(false)}>
                <X size={15} />
              </button>
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div>
                <strong style={{ color: 'var(--gold-bright)' }}>The Golden Rule:</strong> You <strong>never shuffle</strong> your Fight Deck! Every round runs through your programmed Fight Deck from top to bottom in exact order.
              </div>
              <div>
                <strong style={{ color: '#fdba74' }}>1. FIGHT! Step:</strong> Both players simultaneously flip card #1, then #2, etc. Whoever is pictured on your card becomes your <strong>Active Fighter</strong> (your other is your <strong>Partner</strong>).
                <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                  <li><strong>Attack</strong> deals damage equal to your Active Fighter’s purple <strong>Power Cubes</strong> (plus any card bonus).</li>
                  <li><strong>Block</strong> completely stops a normal Attack (but <em>Direct Damage</em> and <em>Piercing Attacks</em> bypass Block!).</li>
                  <li><strong>Poison</strong> deals unblockable Direct Damage whenever that Fighter reveals a card.</li>
                </ul>
              </div>
              <div>
                <strong style={{ color: '#7dd3fc' }}>2. BUILD! Step:</strong> Draw 3 cards from your Build Pool, secretly pick 1, and slide it anywhere into your Fight Deck without changing the order of existing cards. If it has an <strong>Instant Bonus</strong>, it triggers right away!
              </div>
              <div>
                <strong style={{ color: '#6ee7b7' }}>Winning:</strong> Knock out EITHER of your opponent’s Fighters (0 HP) to win instantly!
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
