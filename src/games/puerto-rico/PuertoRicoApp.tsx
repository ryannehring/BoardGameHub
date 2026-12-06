import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  ArrowLeft,
  Award,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  Compass,
  Crown,
  HelpCircle,
  Link2,
  Package,
  Play,
  Radio,
  RotateCcw,
  Ship,
  Sparkles,
  Store,
  Users,
  Wand2,
  Wifi,
  WifiOff,
  X,
  ZoomIn,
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
  RoomSyncPayload,
  sanitizeRoomCode,
  setUrlParams,
  startLanLobbyGame,
  subscribeToRoom,
  updateLobbyMember,
} from '../../hub/lanSync';
import { SeedInputRow } from '../../hub/SeedControls';
import { GameMenu } from '../../hub/GameMenu';
import { resolveGameSeed } from '../../hub/random';
import { useRoomMoves } from '../../hub/useRoomMoves';
import { AnimatedActionCard, AnimatedBattleTarget } from '../../hub/animations';
import type { GameAppProps } from '../../hub/types';
import {
  BUILDING_COLUMNS,
  BUILDINGS,
  GOOD_INFO,
  GOODS_ORDER,
  PR_ASSETS,
  ROLES,
  SETUP_BY_PLAYERS,
} from './data';
import {
  autoStaffPlayerInMayor,
  buildCityBuilding,
  canBuildBuilding,
  confirmMayorPlacement,
  createPuertoRicoGame,
  getActiveQuarriesCount,
  getBuildingCost,
  getLegalShipments,
  getSellableGoods,
  getTotalColonists,
  getTotalGoods,
  getTradePrice,
  getUsedCitySpaces,
  getWarehouseCapacity,
  hasActiveBuilding,
  hasBuilding,
  pickCraftsmanBonusGood,
  resolveCaptainStorage,
  runAiStep,
  selectRole,
  sellGoodInTrader,
  shipGoodsInCaptain,
  takeSettlerTile,
  toggleBuildingColonist,
  toggleIslandColonist,
  useHaciendaAction,
} from './puertoRicoEngine';
import {
  BuildingDef,
  BuildingId,
  GoodType,
  PuertoRicoConfig,
  PuertoRicoPlayer,
  PuertoRicoState,
  RoleDef,
} from './types';
import './puertoRico.css';

/** Tactile wooden/brass Caribbean trade-good barrel icon (Special Edition style) */
const GoodBarrelIcon: React.FC<{ good: GoodType; size?: number }> = ({
  good,
  size = 16,
}) => {
  const info = GOOD_INFO[good];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}
    >
      <path
        d="M6 3 C3.5 7, 3.5 17, 6 21 L18 21 C20.5 17, 20.5 7, 18 3 Z"
        fill={info.color}
        stroke={info.border}
        strokeWidth="1.6"
      />
      <path d="M4.6 8.2 L19.4 8.2" stroke="#1e1208" strokeWidth="1.8" opacity="0.7" />
      <path d="M4.6 15.8 L19.4 15.8" stroke="#1e1208" strokeWidth="1.8" opacity="0.7" />
      <ellipse cx="12" cy="3.5" rx="6" ry="1.6" fill={info.border} opacity="0.75" />
    </svg>
  );
};

export const PuertoRicoApp: React.FC<GameAppProps> = ({
  initialRoomCode,
  onBackHome,
}) => {
  const clientIdRef = useRef<string>(getClientId());
  const clientId = clientIdRef.current;

  const [state, setState] = useState<PuertoRicoState | null>(null);
  const [lanRoomId, setLanRoomId] = useState<string | null>(null);
  const [lanPhase, setLanPhase] = useState<'lobby' | 'playing' | null>(null);
  const [lobbyState, setLobbyState] = useState<LobbyState | null>(null);
  const [seatOwners, setSeatOwners] = useState<Record<string, string>>({});
  const [lanConnected, setLanConnected] = useState<boolean>(false);
  const [lanClientsCount, setLanClientsCount] = useState<number>(1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [zoomTarget, setZoomTarget] = useState<
    | { kind: 'building'; def: BuildingDef }
    | { kind: 'role'; def: RoleDef }
    | null
  >(null);

  // Setup configuration
  const [setupMode, setSetupMode] = useState<'ai' | 'local' | 'lan'>('ai');
  const [playerCount, setPlayerCount] = useState<2 | 3 | 4 | 5>(3);
  const [playerNames, setPlayerNames] = useState<string[]>([
    'Governor 1',
    'Governor 2',
    'Governor 3',
    'Governor 4',
    'Governor 5',
  ]);
  const [myName, setMyName] = useState('Governor 1');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode || 'SANJUAN');
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);
  const [seedInput, setSeedInput] = useState<string>('');

  // Live UI view state
  const [viewedPlayerIdx, setViewedPlayerIdx] = useState<number>(0);
  const [storageWarehousePicks, setStorageWarehousePicks] = useState<GoodType[]>([]);
  const [storageWindrosePick, setStorageWindrosePick] = useState<GoodType | null>(null);

  // Escape closes modals
  useEffect(() => {
    if (!zoomTarget && !showRules) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setZoomTarget(null);
        setShowRules(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomTarget, showRules]);

  const controlledPlayerIndex = useMemo<number | null>(() => {
    if (!lanRoomId || !state) return null;
    for (const [pid, ownerCid] of Object.entries(seatOwners)) {
      if (ownerCid === clientId) {
        const idx = state.players.findIndex((p) => p.id === pid);
        if (idx >= 0) return idx;
      }
    }
    return null;
  }, [lanRoomId, state, seatOwners, clientId]);

  const showRoomSnapshot = useCallback(
    (payload: RoomSyncPayload<PuertoRicoState>) => {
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

  const {
    applySnapshot: applyRoomSnapshot,
    enterRoom,
    mutateShared,
    roomInstanceId,
  } = useRoomMoves<PuertoRicoState>(
    lanRoomId,
    'puerto-rico',
    clientId,
    showRoomSnapshot,
    setErrorMsg,
    setState
  );

  // Poll active LAN rooms while on setup screen
  useEffect(() => {
    if (state || lanRoomId) return;
    let alive = true;
    const load = async () => {
      const list = await fetchActiveRooms('puerto-rico');
      if (alive) setActiveRooms(list);
    };
    load();
    const t = setInterval(load, 3500);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [state, lanRoomId]);

  // Auto-join room from URL
  useEffect(() => {
    if (!initialRoomCode) return;
    let alive = true;
    fetchRoomState<PuertoRicoState>(initialRoomCode).then(async (existing) => {
      if (!alive || !existing || existing.gameType !== 'puerto-rico') return;
      if (existing.phase === 'lobby') {
        const res = await joinLanLobby<PuertoRicoState>(initialRoomCode, clientId);
        if (alive && res.data) {
          setLanRoomId(res.data.roomId);
          setUrlParams('puerto-rico', res.data.roomId);
          enterRoom(res.data);
        }
      } else if (existing.phase === 'playing' && existing.state) {
        setLanRoomId(existing.roomId);
        setUrlParams('puerto-rico', existing.roomId);
        enterRoom(existing);
      }
    });
    return () => {
      alive = false;
    };
  }, [initialRoomCode, clientId, enterRoom]);

  // Subscribe to LAN SSE room
  useEffect(() => {
    if (!lanRoomId || !roomInstanceId) {
      setLanConnected(false);
      setLanClientsCount(1);
      return;
    }
    return subscribeToRoom<PuertoRicoState>(
      lanRoomId,
      {
        onSync: (payload) => {
          setLanClientsCount(payload.connectedClients || 1);
          applyRoomSnapshot(payload);
        },
        onPresence: (cnt) => setLanClientsCount(cnt || 1),
        onStatusChange: (ok) => setLanConnected(ok),
      },
      roomInstanceId
    );
  }, [lanRoomId, roomInstanceId, applyRoomSnapshot]);

  const currentActorIndex = state
    ? state.phase === 'select_role'
      ? state.roleSelectorIndex
      : state.activePlayerIndex
    : 0;

  // Auto-focus viewed player board on active human player (or your LAN seat)
  useEffect(() => {
    if (!state) return;
    if (lanRoomId && controlledPlayerIndex !== null) {
      setViewedPlayerIdx(controlledPlayerIndex);
      return;
    }
    const actor = state.players[currentActorIndex];
    if (actor && !actor.isAi) {
      setViewedPlayerIdx(currentActorIndex);
    }
  }, [state?.phase, currentActorIndex, lanRoomId, controlledPlayerIndex, state?.players]);

  // Reset storage draft choices whenever Captain storage player changes
  useEffect(() => {
    setStorageWarehousePicks([]);
    setStorageWindrosePick(null);
  }, [state?.captainMeta?.inStorageSubphase, state?.activePlayerIndex]);

  // Automated AI Governor turns
  useEffect(() => {
    if (!state || state.phase === 'game_over') return;
    const actor = state.players[currentActorIndex];
    if (!actor?.isAi) return;
    // In LAN mode, only seat 0 (host) drives AI turns
    if (lanRoomId && controlledPlayerIndex !== 0) return;

    const t = setTimeout(() => {
      mutateShared((s) => runAiStep(s));
    }, 640);
    return () => clearTimeout(t);
  }, [state, currentActorIndex, lanRoomId, controlledPlayerIndex, mutateShared]);

  // === LOBBY & SETUP HANDLERS ===
  const handleStartLocalOrAi = () => {
    const playersCfg: PuertoRicoConfig['players'] = Array.from({ length: playerCount }).map(
      (_, idx) => ({
        name:
          setupMode === 'ai' && idx > 0
            ? `Governor Bot ${idx}`
            : playerNames[idx]?.trim() || `Governor ${idx + 1}`,
        isAi: setupMode === 'ai' && idx > 0,
      })
    );
    const created = createPuertoRicoGame({ players: playersCfg, seed: resolveGameSeed(seedInput) });
    setState(created);
    setViewedPlayerIdx(0);
  };

  const handleCreateLobby = async () => {
    setErrorMsg(null);
    const code = sanitizeRoomCode(roomCodeInput);
    const res = await createLanLobby<PuertoRicoState>(
      code,
      clientId,
      myName.trim() || 'Governor 1',
      false,
      'puerto-rico'
    );
    if (res.error || !res.data) {
      setErrorMsg(res.error || 'Could not create Puerto Rico lobby');
      return;
    }
    setLanRoomId(code);
    setUrlParams('puerto-rico', code);
    enterRoom(res.data);
  };

  const handleJoinRoom = async (roomId: string) => {
    setErrorMsg(null);
    const code = sanitizeRoomCode(roomId);
    const existing = await fetchRoomState<PuertoRicoState>(code);
    if (!existing) {
      setErrorMsg('Room not found.');
      return;
    }
    if (existing.gameType !== 'puerto-rico') {
      setErrorMsg('That room is for a different game.');
      return;
    }
    if (existing.phase === 'lobby') {
      const res = await joinLanLobby<PuertoRicoState>(
        code,
        clientId,
        myName.trim() || undefined
      );
      if (res.error || !res.data) {
        setErrorMsg(res.error || 'Could not join lobby');
        return;
      }
      setLanRoomId(code);
      setUrlParams('puerto-rico', code);
      enterRoom(res.data);
    } else {
      setLanRoomId(code);
      setUrlParams('puerto-rico', code);
      enterRoom(existing);
    }
  };

  const handleStartLobbyMatch = async () => {
    if (!lanRoomId || !lobbyState) return;
    if (lobbyState.members.length < 2 || lobbyState.members.length > 5) {
      setErrorMsg('Puerto Rico requires 2 to 5 Governors in the lobby!');
      return;
    }
    const cfg: PuertoRicoConfig = {
      players: lobbyState.members.map((m, i) => ({
        name: m.name.trim() || `Governor ${i + 1}`,
        isAi: false,
      })),
      seed: resolveGameSeed(seedInput),
    };
    const initialState = createPuertoRicoGame(cfg);
    const seatMap: Record<string, string> = {};
    lobbyState.members.forEach((m, i) => {
      seatMap[initialState.players[i].id] = m.clientId;
    });
    const res = await startLanLobbyGame<PuertoRicoState>(
      lanRoomId,
      clientId,
      initialState,
      seatMap
    );
    if (res.error) setErrorMsg(res.error);
    else if (res.data) applyRoomSnapshot(res.data);
  };

  const handleCopyLink = () => {
    if (!lanRoomId) return;
    const url = `${window.location.origin}${window.location.pathname}?game=puerto-rico&room=${lanRoomId}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleLeaveOrReset = async () => {
    if (lanRoomId && lanPhase === 'lobby') {
      await leaveLanLobby(lanRoomId, clientId);
    }
    setLanRoomId(null);
    setLanPhase(null);
    setLobbyState(null);
    setState(null);
    setUrlParams('puerto-rico', null);
  };

  const handleRematch = () => {
    if (!state) return;
    const cfg: PuertoRicoConfig = {
      players: state.players.map((p) => ({ name: p.name, isAi: p.isAi })),
    };
    mutateShared(() => createPuertoRicoGame(cfg));
  };

  // === ZOOM MODAL ===
  const renderZoomModal = () => {
    if (!zoomTarget) return null;
    return (
      <div className="modal-backdrop" onClick={() => setZoomTarget(null)}>
        <div
          className="modal-card pr-panel pr-panel-gold"
          style={{ maxWidth: 460, textAlign: 'center' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <h3 className="font-display" style={{ margin: 0, color: '#fde68a', fontSize: 20 }}>
              {zoomTarget.kind === 'building' ? zoomTarget.def.name : zoomTarget.def.name}
            </h3>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setZoomTarget(null)}>
              <X size={15} />
            </button>
          </div>
          <img
            src={zoomTarget.def.imageUrl}
            alt={zoomTarget.def.name}
            style={{
              width: '100%',
              maxHeight: 280,
              objectFit: 'contain',
              borderRadius: 10,
              border: '2px solid rgba(212, 166, 74, 0.65)',
              marginBottom: 12,
              background: '#0b141e',
            }}
          />
          {zoomTarget.kind === 'building' ? (
            <div style={{ fontSize: 13, color: '#e2e8f0', lineHeight: 1.5, textAlign: 'left' }}>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                <span className="metric-chip">Cost: {zoomTarget.def.cost} Doubloons</span>
                <span className="metric-chip">VP: {zoomTarget.def.vp}</span>
                <span className="metric-chip">Column {zoomTarget.def.column} (Max -{zoomTarget.def.column} Quarry)</span>
                <span className="metric-chip">
                  Spaces: {zoomTarget.def.citySpaces} • Slots: {zoomTarget.def.maxColonists}
                </span>
              </div>
              <p style={{ margin: 0 }}>{zoomTarget.def.effect}</p>
            </div>
          ) : (
            <div style={{ fontSize: 13, color: '#e2e8f0', lineHeight: 1.5, textAlign: 'left' }}>
              <p style={{ margin: '0 0 6px' }}>
                <strong style={{ color: '#fde68a' }}>Action:</strong> {zoomTarget.def.actionSummary}
              </p>
              <p style={{ margin: 0 }}>
                <strong style={{ color: '#6ee7b7' }}>Privilege:</strong> {zoomTarget.def.privilegeSummary}
              </p>
            </div>
          )}
        </div>
      </div>
    );
  };

  // === VIEW 1: LAN LOBBY ===
  if (lanRoomId && lanPhase === 'lobby' && lobbyState && !state) {
    const isHost = lobbyState.hostClientId === clientId;
    const me = lobbyState.members.find((m) => m.clientId === clientId);
    const canStart = lobbyState.members.length >= 2 && lobbyState.members.length <= 5;
    return (
      <div className="pr-shell">
        <div style={{ maxWidth: 820, width: '100%', margin: '24px auto', padding: '0 16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleLeaveOrReset}>
              <ArrowLeft size={14} /> Leave Lobby
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleCopyLink}>
              {copiedLink ? <Check size={13} color="#4ade80" /> : <Link2 size={13} />}{' '}
              {copiedLink ? 'Invite Link Copied!' : `Share Room ${lanRoomId}`}
            </button>
          </div>
          <div className="pr-panel pr-panel-gold" style={{ padding: 20 }}>
            <h1 className="font-display" style={{ margin: '0 0 6px', color: '#fde68a', fontSize: 28 }}>
              PUERTO RICO — LAN LOBBY ({lanRoomId})
            </h1>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: '#cbd5e1' }}>
              2–5 Governors • Special Edition 1897 Table • {lanConnected ? `Connected (${lanClientsCount})` : 'Connecting...'}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
              {lobbyState.members.map((m, idx) => (
                <div
                  key={m.clientId}
                  className="pr-panel"
                  style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <div>
                    <strong style={{ color: '#fde68a' }}>
                      #{idx + 1} {m.name}
                    </strong>{' '}
                    {m.clientId === lobbyState.hostClientId && (
                      <span style={{ fontSize: 10, padding: '2px 6px', borderRadius: 4, background: 'rgba(250,204,21,0.2)', color: '#fde047' }}>
                        HOST
                      </span>
                    )}
                  </div>
                  {m.clientId === clientId && (
                    <button
                      type="button"
                      className={`btn btn-sm ${m.ready ? 'btn-success' : 'btn-ghost'}`}
                      onClick={async () => {
                        const res = await updateLobbyMember<PuertoRicoState>(lanRoomId, clientId, {
                          ready: !m.ready,
                        });
                        if (res.data) applyRoomSnapshot(res.data);
                      }}
                    >
                      {m.ready ? 'Ready ✓' : 'Mark Ready'}
                    </button>
                  )}
                </div>
              ))}
            </div>
            {errorMsg && <div style={{ color: '#fca5a5', fontSize: 12.5, marginBottom: 10 }}>{errorMsg}</div>}
            {isHost ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={!canStart}
                onClick={handleStartLobbyMatch}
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
  }

  // === VIEW 2: SETUP SCREEN ===
  if (!state) {
    const previewSetup = SETUP_BY_PLAYERS[playerCount];
    return (
      <div className="pr-shell">
        <div style={{ maxWidth: 960, width: '100%', margin: '20px auto', padding: '0 16px 32px' }}>
          <div style={{ marginBottom: 12 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onBackHome}>
              <ArrowLeft size={14} /> Back to Game Hub
            </button>
          </div>

          <div className="pr-panel pr-panel-gold" style={{ overflow: 'hidden', marginBottom: 18 }}>
            <div className="pr-city-banner" style={{ padding: '24px 24px', textAlign: 'center' }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '3px 12px',
                  borderRadius: 99,
                  background: 'rgba(18, 12, 4, 0.8)',
                  border: '1px solid rgba(245, 211, 130, 0.65)',
                  color: '#fde68a',
                  fontSize: 11,
                  fontWeight: 800,
                  letterSpacing: '0.1em',
                  marginBottom: 8,
                }}
              >
                <Compass size={13} /> SPECIAL EDITION 1897 • OFFICIAL 2–5 PLAYER ENGINE
              </div>
              <h1 className="font-display" style={{ margin: '0 0 6px', fontSize: 40, color: '#fef3c7', textShadow: '0 3px 14px rgba(0,0,0,0.8)' }}>
                PUERTO RICO
              </h1>
              <p style={{ margin: 0, fontSize: 14, color: '#e2e8f0', textShadow: '0 1px 6px rgba(0,0,0,0.9)' }}>
                Draft Roles • Cultivate Plantations • Construct San Juan • Ship Cargo for Victory Points
              </p>
            </div>

            <div style={{ padding: '18px 22px' }}>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 18, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`btn ${setupMode === 'ai' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setSetupMode('ai')}
                >
                  <Bot size={15} /> Solo vs AI Governors
                </button>
                <button
                  type="button"
                  className={`btn ${setupMode === 'local' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setSetupMode('local')}
                >
                  <Users size={15} /> Local 2–5P Pass-and-Play
                </button>
                <button
                  type="button"
                  className={`btn ${setupMode === 'lan' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setSetupMode('lan')}
                >
                  <Wifi size={15} /> LAN Multiplayer
                </button>
              </div>

              {setupMode === 'lan' ? (
                <div style={{ maxWidth: 680, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="pr-panel" style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#6ee7b7', marginBottom: 8 }}>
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
                              <strong style={{ color: '#fde68a', marginRight: 8 }}>{r.roomId}</strong>
                              <span style={{ fontSize: 12, color: '#cbd5e1' }}>
                                {r.phase === 'lobby' ? 'Lobby Open' : `Round ${r.turn}`} • {r.playersSummary.join(', ')}
                              </span>
                            </div>
                            <button
                              type="button"
                              className="btn btn-success btn-sm"
                              onClick={() => handleJoinRoom(r.roomId)}
                            >
                              Join
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pr-panel" style={{ padding: '16px 18px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                      <div>
                        <label style={{ display: 'block', fontSize: 11.5, color: '#94a3b8', marginBottom: 4 }}>
                          Your Governor Name
                        </label>
                        <input
                          className="setup-input"
                          value={myName}
                          onChange={(e) => setMyName(e.target.value)}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: 11.5, color: '#94a3b8', marginBottom: 4 }}>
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
                    {errorMsg && <div style={{ color: '#fca5a5', fontSize: 12, marginBottom: 8 }}>{errorMsg}</div>}
                    <button type="button" className="btn btn-primary" onClick={handleCreateLobby}>
                      <Play size={14} /> Host Puerto Rico Lobby ({sanitizeRoomCode(roomCodeInput)})
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  {/* Player count picker */}
                  <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
                    {([2, 3, 4, 5] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        className={`btn btn-sm ${playerCount === cnt ? 'btn-accent' : 'btn-ghost'}`}
                        onClick={() => setPlayerCount(cnt)}
                      >
                        {cnt} Players {cnt === 2 ? '(Official 2P Variant)' : cnt === 3 ? '(Classic)' : ''}
                      </button>
                    ))}
                  </div>

                  {/* Official Setup Summary Card */}
                  <div
                    className="pr-panel"
                    style={{
                      padding: '12px 16px',
                      marginBottom: 16,
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                      gap: 10,
                      fontSize: 12,
                    }}
                  >
                    <div>
                      <div style={{ color: '#94a3b8', fontSize: 10.5 }}>VP CHIP POOL</div>
                      <strong style={{ color: '#fde68a', fontSize: 14 }}>{previewSetup.vpPool} VP Chips</strong>
                    </div>
                    <div>
                      <div style={{ color: '#94a3b8', fontSize: 10.5 }}>COLONISTS</div>
                      <strong style={{ color: '#fdba74', fontSize: 14 }}>
                        {previewSetup.colonistSupply} Supply (+{playerCount} Ship)
                      </strong>
                    </div>
                    <div>
                      <div style={{ color: '#94a3b8', fontSize: 10.5 }}>CARGO SHIPS</div>
                      <strong style={{ color: '#7dd3fc', fontSize: 14 }}>
                        {previewSetup.shipCapacities.join(' / ')} Spaces
                      </strong>
                    </div>
                    <div>
                      <div style={{ color: '#94a3b8', fontSize: 10.5 }}>START DOUBLOONS</div>
                      <strong style={{ color: '#facc15', fontSize: 14 }}>
                        {previewSetup.startingDoubloons} Each • {previewSetup.roles.length} Roles
                      </strong>
                    </div>
                  </div>

                  {/* Player Names */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 10, marginBottom: 18 }}>
                    {Array.from({ length: playerCount }).map((_, idx) => {
                      const isBot = setupMode === 'ai' && idx > 0;
                      const startCrop = previewSetup.startingPlantations[idx];
                      return (
                        <div key={idx} className="pr-panel" style={{ padding: '10px 12px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#94a3b8', marginBottom: 4 }}>
                            <span>{idx === 0 ? '👑 Governor #1' : `Seat #${idx + 1}`}</span>
                            <span style={{ color: GOOD_INFO[startCrop].text, fontWeight: 700 }}>
                              Starts: {GOOD_INFO[startCrop].name}
                            </span>
                          </div>
                          {isBot ? (
                            <div style={{ fontSize: 13.5, fontWeight: 700, color: '#7dd3fc', padding: '5px 0' }}>
                              <Bot size={13} style={{ display: 'inline', marginRight: 5 }} />
                              Governor Bot {idx} (AI)
                            </div>
                          ) : (
                            <input
                              className="setup-input"
                              value={playerNames[idx]}
                              onChange={(e) => {
                                const copy = [...playerNames];
                                copy[idx] = e.target.value;
                                setPlayerNames(copy);
                              }}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div style={{ maxWidth: 420, margin: '0 auto 14px', textAlign: 'left' }}>
                    <SeedInputRow value={seedInput} onChange={setSeedInput} />
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: '12px 34px', fontSize: 15 }}
                      onClick={handleStartLocalOrAi}
                    >
                      <Ship size={16} /> Sail for San Juan — Start Puerto Rico!
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // === VIEW 3: LIVE PUERTO RICO SPECIAL EDITION TABLE ===
  const needsSeatClaim = Boolean(
    lanRoomId && lanPhase === 'playing' && controlledPlayerIndex === null
  );
  const activePlayer = state.players[currentActorIndex];
  const canControlCurrent =
    !needsSeatClaim &&
    !activePlayer.isAi &&
    (lanRoomId === null || controlledPlayerIndex === currentActorIndex);

  const viewedPlayer: PuertoRicoPlayer =
    state.players[viewedPlayerIdx] ?? state.players[0];
  const isViewingActive = viewedPlayerIdx === currentActorIndex;
  const isMayorEditable =
    state.phase === 'mayor' && canControlCurrent && isViewingActive;

  const legalShipments =
    state.phase === 'captain' && !state.captainMeta?.inStorageSubphase && canControlCurrent
      ? getLegalShipments(state, currentActorIndex)
      : [];
  const sellableGoods =
    state.phase === 'trader' && canControlCurrent
      ? getSellableGoods(state, currentActorIndex)
      : [];
  const canTakeQuarry =
    state.phase === 'settler' &&
    canControlCurrent &&
    state.quarriesRemaining > 0 &&
    activePlayer.island.length < 12 &&
    (state.roleChooserIndex === currentActorIndex ||
      hasActiveBuilding(activePlayer, 'construction_hut'));
  const canUseHacienda =
    state.phase === 'settler' &&
    canControlCurrent &&
    activePlayer.island.length < 12 &&
    hasActiveBuilding(activePlayer, 'hacienda') &&
    !state.settlerMeta?.haciendaUsedBy.includes(currentActorIndex);

  const phasePrompt = (() => {
    if (state.phase === 'game_over') return 'Voyage Complete — Final Scoring!';
    if (activePlayer.isAi) {
      return `${activePlayer.name} (AI) is thinking during ${
        state.phase === 'select_role'
          ? 'Role Selection'
          : state.activeRole
          ? ROLES[state.activeRole].name
          : state.phase
      }...`;
    }
    switch (state.phase) {
      case 'select_role':
        return `${activePlayer.name}: Select a Role Card from the top strip!`;
      case 'settler':
        return `${activePlayer.name}: Pick a face-up Plantation${
          canTakeQuarry ? ' or a Quarry' : ''
        } on the right (or Pass).`;
      case 'mayor':
        return `${activePlayer.name}: Click Buildings & Plantations to assign your ${activePlayer.sanJuanColonists} San Juan Colonist(s), then Confirm Staffing.`;
      case 'builder':
        return `${activePlayer.name}: Click any highlighted Building below to construct it (or Pass).`;
      case 'craftsman':
        return `${activePlayer.name}: Craftsman Privilege — Pick 1 bonus barrel of a good you produced!`;
      case 'trader':
        return `${activePlayer.name}: Sell 1 good to the Trading House on the right (or Pass).`;
      case 'captain':
        if (state.captainMeta?.inStorageSubphase) {
          const whCap = getWarehouseCapacity(activePlayer);
          return `${activePlayer.name}: Storage Check — Keep 1 free barrel${
            whCap > 0 ? ` + ${whCap} Warehouse type(s)` : ''
          }; remaining barrels spoil!`;
        }
        return `${activePlayer.name}: Mandatory Shipping — Load goods onto a Cargo Ship${
          hasActiveBuilding(activePlayer, 'wharf') &&
          !state.captainMeta?.wharfUsedBy.includes(currentActorIndex)
            ? ' or your Wharf'
            : ''
        }!`;
      default:
        return '';
    }
  })();

  const usedSpaces = getUsedCitySpaces(viewedPlayer);
  const emptyCitySlots = Math.max(0, 12 - usedSpaces);
  const emptyIslandSlots = Math.max(0, 12 - viewedPlayer.island.length);

  return (
    <div className="pr-shell">
      {/* TOP BAR */}
      <header className="pr-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
          <span className="font-display" style={{ fontSize: 19, fontWeight: 800, color: '#fde68a', letterSpacing: '0.04em' }}>
            PUERTO RICO
          </span>
          <span className="turn-badge">Round {state.round}</span>
          {state.endGameTriggered && (
            <span
              style={{
                padding: '3px 9px',
                borderRadius: 99,
                background: 'rgba(185, 28, 28, 0.85)',
                border: '1px solid #fca5a5',
                color: '#fff',
                fontSize: 11,
                fontWeight: 800,
              }}
            >
              FINAL ROUND!
            </span>
          )}
        </div>

        {/* Shared Supply Chips */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 12 }}>
          <div className="metric-chip" title="Remaining Victory Point Chips (Game ends at 0!)">
            <img src={PR_ASSETS.vp5} alt="VP" style={{ width: 18, height: 18 }} />
            <strong style={{ color: '#fde68a' }}>{state.vpPool}</strong>
            <span style={{ color: '#94a3b8' }}>VP Pool</span>
          </div>
          <div className="metric-chip" title="Colonists aboard the Colonist Ship / Supply remaining">
            <Users size={13} color="#fdba74" />
            <strong style={{ color: '#fdba74' }}>{state.colonistShip}</strong>
            <span style={{ color: '#94a3b8' }}>Ship • {state.colonistSupply} Sup</span>
          </div>
          <div className="metric-chip" title="Quarries remaining">
            <strong style={{ color: '#cbd5e1' }}>{state.quarriesRemaining}</strong>
            <span style={{ color: '#94a3b8' }}>Quarries</span>
          </div>
        </div>

        <GameMenu
          theme="maritime"
          lan={
            lanRoomId
              ? {
                  roomId: lanRoomId,
                  connected: lanConnected,
                  clientsCount: lanClientsCount,
                }
              : null
          }
          seed={state.seed}
          actions={[
            {
              id: 'rules',
              label: 'Rules & Reference',
              icon: <HelpCircle size={15} />,
              onClick: () => setShowRules(true),
            },
          ]}
          onNewGame={handleLeaveOrReset}
          newGameLabel={lanRoomId ? 'Leave room' : 'New game'}
          onBackHome={onBackHome}
        />
      </header>

      {lanRoomId && errorMsg && <p role="alert" className="room-action-error">{errorMsg}</p>}

      <div style={{ flex: 1, padding: '10px 14px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* 1. ROLE CARDS STRIP */}
        <div className="pr-panel" style={{ padding: '8px 12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
            <div style={{ fontSize: 11.5, fontWeight: 800, color: '#fde68a', letterSpacing: '0.06em' }}>
              ROLE CARDS — ROUND {state.round} ({state.rolesChosenThisRound} / {SETUP_BY_PLAYERS[state.players.length].rolesPerRound} CHOSEN)
            </div>
            {state.lastActionEvent && (
              <div style={{ fontSize: 11.5, color: '#a7f3d0', fontWeight: 700 }}>
                <Sparkles size={12} style={{ display: 'inline', marginRight: 4 }} />
                {state.lastActionEvent.label}
              </div>
            )}
          </div>

          <div className="pr-role-strip">
            {state.rolesInGame.map((rid) => {
              const def = ROLES[rid];
              const isAvailable = state.availableRoles.includes(rid);
              const isActiveRole = state.activeRole === rid;
              const coins = state.roleDoubloons[rid] ?? 0;
              const canPick = state.phase === 'select_role' && canControlCurrent && isAvailable;

              return (
                <AnimatedActionCard
                  key={rid}
                  animState={isActiveRole ? 'acting' : 'idle'}
                  animKey={state.lastActionEvent?.id}
                  accentColor={def.accentColor}
                  glowColor={`${def.accentColor}99`}
                  activeBadge={isActiveRole ? 'ACTIVE ROLE' : null}
                >
                  <button
                    type="button"
                    disabled={!canPick}
                    onClick={() => mutateShared((s) => selectRole(s, currentActorIndex, rid))}
                    className={`pr-role-card${isActiveRole ? ' is-active' : !isAvailable ? ' is-used' : ''}`}
                    title={`${def.name}: ${def.actionSummary} | Privilege: ${def.privilegeSummary}`}
                  >
                    <div style={{ position: 'relative', width: '100%', height: 96, overflow: 'hidden' }}>
                      <img
                        src={def.imageUrl}
                        alt={def.name}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                      {coins > 0 && (
                        <span className="pr-role-coin-badge">
                          <img src={PR_ASSETS.coin1} alt="Doubloon" style={{ width: 13, height: 13 }} />
                          +{coins}
                        </span>
                      )}
                      <span
                        role="button"
                        tabIndex={-1}
                        onClick={(e) => {
                          e.stopPropagation();
                          setZoomTarget({ kind: 'role', def });
                        }}
                        title={`Inspect ${def.name}`}
                        style={{
                          position: 'absolute',
                          bottom: 4,
                          right: 4,
                          width: 20,
                          height: 20,
                          borderRadius: '50%',
                          background: 'rgba(9,16,24,0.85)',
                          color: '#fde68a',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'zoom-in',
                        }}
                      >
                        <ZoomIn size={11} />
                      </span>
                    </div>
                    <div style={{ padding: '4px 6px', background: 'rgba(13, 22, 33, 0.96)' }}>
                      <div style={{ fontSize: 11.5, fontWeight: 800, color: isActiveRole ? '#fde047' : '#f8fafc' }}>
                        {def.name}
                      </div>
                      <div style={{ fontSize: 9.5, color: '#94a3b8', lineHeight: 1.25 }}>
                        {def.privilegeSummary.slice(0, 44)}
                        {def.privilegeSummary.length > 44 ? '…' : ''}
                      </div>
                    </div>
                  </button>
                </AnimatedActionCard>
              );
            })}
          </div>
        </div>

        {/* 2. DYNAMIC ACTION PROMPT BAR */}
        <div className="pr-action-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Crown size={18} color="#fde047" />
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 800, color: '#fffbeb' }}>{phasePrompt}</div>
              {state.activeRole && (
                <div style={{ fontSize: 11, color: '#fde68a' }}>
                  Privilege ({state.roleChooserIndex !== null ? state.players[state.roleChooserIndex].name : ''}):{' '}
                  {ROLES[state.activeRole].privilegeSummary}
                </div>
              )}
            </div>
          </div>

          {/* Contextual Phase Controls */}
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center' }}>
            {state.phase === 'settler' && canControlCurrent && (
              <>
                {canUseHacienda && (
                  <button
                    type="button"
                    className="btn btn-accent btn-sm"
                    onClick={() => mutateShared((s) => useHaciendaAction(s, currentActorIndex))}
                  >
                    <Sparkles size={13} /> Hacienda: Draw Blind Plantation
                  </button>
                )}
                {canTakeQuarry && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() =>
                      mutateShared((s) =>
                        takeSettlerTile(s, currentActorIndex, { kind: 'quarry' })
                      )
                    }
                  >
                    Take Quarry ({state.quarriesRemaining})
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    mutateShared((s) =>
                      takeSettlerTile(s, currentActorIndex, { kind: 'pass' })
                    )
                  }
                >
                  Pass Settler
                </button>
              </>
            )}

            {state.phase === 'mayor' && canControlCurrent && (
              <>
                <button
                  type="button"
                  className="btn btn-accent btn-sm"
                  onClick={() =>
                    mutateShared((s) => autoStaffPlayerInMayor(s, currentActorIndex))
                  }
                >
                  <Wand2 size={13} /> Auto-Assign Optimal
                </button>
                <button
                  type="button"
                  className="btn btn-success btn-sm"
                  onClick={() =>
                    mutateShared((s) => confirmMayorPlacement(s, currentActorIndex))
                  }
                >
                  <CheckCircle2 size={14} /> Confirm Colonist Staffing
                </button>
              </>
            )}

            {state.phase === 'builder' && canControlCurrent && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() =>
                  mutateShared((s) => buildCityBuilding(s, currentActorIndex, null))
                }
              >
                Pass Building
              </button>
            )}

            {state.phase === 'craftsman' &&
              state.craftsmanMeta?.awaitingChooserBonus &&
              canControlCurrent && (
                <>
                  {(state.craftsmanMeta.producedByPlayer[currentActorIndex] ?? [])
                    .filter((g) => state.goodsSupply[g] > 0)
                    .map((g) => (
                      <button
                        key={g}
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{
                          background: GOOD_INFO[g].bg,
                          borderColor: GOOD_INFO[g].border,
                          color: GOOD_INFO[g].text,
                        }}
                        onClick={() =>
                          mutateShared((s) =>
                            pickCraftsmanBonusGood(s, currentActorIndex, g)
                          )
                        }
                      >
                        +1 Bonus {GOOD_INFO[g].name}
                      </button>
                    ))}
                </>
              )}

            {state.phase === 'trader' && canControlCurrent && (
              <>
                {sellableGoods.map((g) => {
                  const price = getTradePrice(state, currentActorIndex, g);
                  return (
                    <button
                      key={g}
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() =>
                        mutateShared((s) =>
                          sellGoodInTrader(s, currentActorIndex, g)
                        )
                      }
                    >
                      Sell {GOOD_INFO[g].name} (+{price}💰)
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    mutateShared((s) => sellGoodInTrader(s, currentActorIndex, null))
                  }
                >
                  Pass Trader
                </button>
              </>
            )}

            {state.phase === 'captain' &&
              state.captainMeta?.inStorageSubphase &&
              canControlCurrent && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  {getWarehouseCapacity(activePlayer) > 0 && (
                    <span style={{ fontSize: 11, color: '#fde68a', fontWeight: 700 }}>
                      Warehouse ({storageWarehousePicks.length}/{getWarehouseCapacity(activePlayer)}):
                    </span>
                  )}
                  {GOODS_ORDER.filter((g) => activePlayer.goods[g] > 0).map((g) => {
                    const whCap = getWarehouseCapacity(activePlayer);
                    const inWh = storageWarehousePicks.includes(g);
                    const isWind = storageWindrosePick === g;
                    return (
                      <button
                        key={g}
                        type="button"
                        className={`btn btn-sm ${
                          inWh ? 'btn-accent' : isWind ? 'btn-success' : 'btn-ghost'
                        }`}
                        onClick={() => {
                          if (whCap > 0) {
                            if (inWh) {
                              setStorageWarehousePicks((prev) => prev.filter((x) => x !== g));
                            } else if (storageWarehousePicks.length < whCap) {
                              setStorageWarehousePicks((prev) => [...prev, g]);
                              if (storageWindrosePick === g) setStorageWindrosePick(null);
                            } else {
                              setStorageWindrosePick(g);
                            }
                          } else {
                            setStorageWindrosePick(g);
                          }
                        }}
                      >
                        {GOOD_INFO[g].name} ×{activePlayer.goods[g]}{' '}
                        {inWh ? '[WAREHOUSE]' : isWind ? '[KEEP 1]' : ''}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() =>
                      mutateShared((s) =>
                        resolveCaptainStorage(
                          s,
                          currentActorIndex,
                          storageWarehousePicks,
                          storageWindrosePick
                        )
                      )
                    }
                  >
                    <Check size={13} /> Confirm Storage
                  </button>
                </div>
              )}
          </div>
        </div>

        {/* 3. MAIN TABLE: LEFT = PLAYER BOARD + BUILDING MARKET, RIGHT = HARBOR + TRADING + PLANTATIONS + LOG */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1.55fr) minmax(300px, 0.85fr)',
            gap: 12,
            alignItems: 'start',
          }}
        >
          {/* LEFT COLUMN: PLAYER BOARD + 4-COLUMN BUILDING MARKET */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
            {/* Governor Board Switcher Tabs */}
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center' }}>
              {state.players.map((p, idx) => {
                const isTurn = idx === currentActorIndex && state.phase !== 'game_over';
                const isGov = idx === state.governorIndex;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`pr-tab-btn${viewedPlayerIdx === idx ? ' is-selected' : ''}${
                      isTurn ? ' is-turn' : ''
                    }`}
                    onClick={() => setViewedPlayerIdx(idx)}
                  >
                    <span
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: '50%',
                        background: p.color,
                        display: 'inline-block',
                      }}
                    />
                    <span>
                      {isGov ? '👑 ' : ''}
                      {p.name}
                    </span>
                    <span style={{ color: '#facc15', fontSize: 11 }}>{p.doubloons}💰</span>
                    <span style={{ color: '#fde68a', fontSize: 11 }}>{p.vpChips} VP</span>
                    {getTotalGoods(p) > 0 && (
                      <span style={{ color: '#7dd3fc', fontSize: 11 }}>
                        📦{getTotalGoods(p)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* HERO SPECIAL EDITION PLAYER BOARD */}
            <AnimatedBattleTarget
              effect={
                state.lastActionEvent &&
                state.lastActionEvent.playerIndex === viewedPlayerIdx
                  ? state.lastActionEvent.kind === 'ship'
                    ? 'power'
                    : state.lastActionEvent.kind === 'trade'
                    ? 'heal'
                    : 'special'
                  : 'idle'
              }
              effectKey={state.lastActionEvent?.id}
              floatingText={
                state.lastActionEvent &&
                state.lastActionEvent.playerIndex === viewedPlayerIdx
                  ? state.lastActionEvent.badge
                  : null
              }
              className="pr-board-hero"
            >
              {/* San Juan Skyline Header */}
              <div className="pr-city-banner">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div className="font-display" style={{ fontSize: 20, fontWeight: 800, color: '#fef3c7', textShadow: '0 2px 8px rgba(0,0,0,0.85)' }}>
                      {viewedPlayerIdx === state.governorIndex ? '👑 ' : ''}
                      {viewedPlayer.name}’s Province
                    </div>
                    <div style={{ fontSize: 11.5, color: '#e2e8f0' }}>
                      City {usedSpaces}/12 • Island {viewedPlayer.island.length}/12 • Active Quarries: {getActiveQuarriesCount(viewedPlayer)} • Total Colonists: {getTotalColonists(viewedPlayer)}
                    </div>
                  </div>

                  {/* Personal Treasury, VP Chips, San Juan Colonists, Goods */}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <div className="metric-chip" style={{ background: 'rgba(15,23,42,0.88)', borderColor: '#facc15' }}>
                      <img src={PR_ASSETS.coin1} alt="Doubloons" style={{ width: 17, height: 17 }} />
                      <strong style={{ color: '#fde047', fontSize: 14 }}>{viewedPlayer.doubloons}</strong>
                    </div>
                    <div className="metric-chip" style={{ background: 'rgba(15,23,42,0.88)', borderColor: '#fbbf24' }}>
                      <img src={PR_ASSETS.vp1} alt="VP" style={{ width: 17, height: 17 }} />
                      <strong style={{ color: '#fde68a', fontSize: 14 }}>{viewedPlayer.vpChips} VP</strong>
                    </div>
                    <div
                      className="metric-chip"
                      style={{
                        background:
                          viewedPlayer.sanJuanColonists > 0
                            ? 'rgba(180, 83, 9, 0.82)'
                            : 'rgba(15,23,42,0.88)',
                        borderColor:
                          viewedPlayer.sanJuanColonists > 0 ? '#fde047' : 'rgba(212,166,74,0.4)',
                      }}
                      title="Unplaced Colonists in San Juan"
                    >
                      <Users size={13} color="#fef08a" />
                      <strong style={{ color: '#fff' }}>{viewedPlayer.sanJuanColonists}</strong>
                      <span style={{ fontSize: 10.5, color: '#fde68a' }}>San Juan</span>
                    </div>
                  </div>
                </div>

                {/* Personal Goods Barrels Bar */}
                <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: '#fde68a', marginRight: 2 }}>
                    <Package size={12} style={{ display: 'inline', marginRight: 4 }} />
                    GOODS:
                  </span>
                  {GOODS_ORDER.map((g) => {
                    const count = viewedPlayer.goods[g];
                    const info = GOOD_INFO[g];
                    return (
                      <span
                        key={g}
                        style={{
                          padding: '2px 8px',
                          borderRadius: 99,
                          background: count > 0 ? info.bg : 'rgba(15,23,42,0.65)',
                          border: `1px solid ${count > 0 ? info.border : 'rgba(148,163,184,0.22)'}`,
                          color: count > 0 ? info.text : '#64748b',
                          fontSize: 11.5,
                          fontWeight: 800,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                        }}
                      >
                        <GoodBarrelIcon good={g} size={14} />
                        {info.name}: {count}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* CITY DISTRICT + ISLAND PLANTATIONS */}
              <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {/* City Buildings 4x3 */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                    <span style={{ fontSize: 11, fontWeight: 800, color: '#fde68a', letterSpacing: '0.06em' }}>
                      <Building2 size={12} style={{ display: 'inline', marginRight: 4 }} />
                      CITY OF SAN JUAN ({usedSpaces}/12 SPACES)
                      {isMayorEditable && ' — CLICK BUILDINGS TO ADD/REMOVE COLONISTS'}
                    </span>
                  </div>
                  <div className="pr-city-grid">
                    {viewedPlayer.buildings.map((b) => {
                      const def = BUILDINGS[b.buildingId];
                      const isLarge = def.citySpaces === 2;
                      return (
                        <div
                          key={b.uid}
                          className={`pr-built-tile${isLarge ? ' is-large' : ''}${
                            isMayorEditable ? ' is-clickable' : ''
                          }`}
                          onClick={() => {
                            if (!isMayorEditable) return;
                            const canAdd =
                              viewedPlayer.sanJuanColonists > 0 &&
                              b.colonists < def.maxColonists;
                            const delta: 1 | -1 = canAdd ? 1 : b.colonists > 0 ? -1 : 1;
                            mutateShared((s) =>
                              toggleBuildingColonist(s, currentActorIndex, b.uid, delta)
                            );
                          }}
                          title={`${def.name}: ${def.effect}`}
                        >
                          <img
                            src={def.imageUrl}
                            alt={def.name}
                            style={{
                              position: 'absolute',
                              inset: 0,
                              width: '100%',
                              height: '100%',
                              objectFit: 'cover',
                              opacity: 0.34,
                              pointerEvents: 'none',
                            }}
                          />
                          <div style={{ position: 'relative', zIndex: 2, display: 'flex', justifyContent: 'space-between', gap: 4 }}>
                            <strong style={{ fontSize: 11, color: '#fffbeb', lineHeight: 1.15 }}>
                              {def.name}
                            </strong>
                            <span style={{ fontSize: 10, fontWeight: 800, color: '#fde047', flexShrink: 0 }}>
                              {def.vp} VP
                            </span>
                          </div>
                          <div style={{ position: 'relative', zIndex: 2, fontSize: 9.5, color: '#e2e8f0', lineHeight: 1.2 }}>
                            {def.effect.slice(0, isLarge ? 80 : 48)}
                            {def.effect.length > (isLarge ? 80 : 48) ? '…' : ''}
                          </div>
                          <div style={{ position: 'relative', zIndex: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 3 }}>
                            <div style={{ display: 'flex', gap: 4 }}>
                              {Array.from({ length: def.maxColonists }).map((_, ci) => {
                                const filled = ci < b.colonists;
                                return (
                                  <span
                                    key={ci}
                                    className={`pr-colonist-peg ${filled ? 'is-filled' : 'is-empty'}`}
                                  >
                                    ●
                                  </span>
                                );
                              })}
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setZoomTarget({ kind: 'building', def });
                              }}
                              title={`Inspect ${def.name}`}
                              style={{
                                width: 18,
                                height: 18,
                                borderRadius: '50%',
                                background: 'rgba(8,14,22,0.85)',
                                border: '1px solid rgba(212,166,74,0.5)',
                                color: '#fde68a',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: 0,
                                cursor: 'zoom-in',
                              }}
                            >
                              <ZoomIn size={10} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {Array.from({ length: emptyCitySlots }).map((_, i) => (
                      <div key={`empty_c_${i}`} className="pr-empty-slot">
                        City Lot
                      </div>
                    ))}
                  </div>
                </div>

                {/* Island Plantations 4x3 */}
                <div>
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#86efac', letterSpacing: '0.06em', marginBottom: 5 }}>
                    ISLAND PLANTATIONS &amp; QUARRIES ({viewedPlayer.island.length}/12 SPACES)
                    {isMayorEditable && ' — CLICK TILES TO TOGGLE COLONISTS'}
                  </div>
                  <div className="pr-island-grid">
                    {viewedPlayer.island.map((t) => {
                      const tileImg = PR_ASSETS.tiles[t.kind];
                      const label =
                        t.kind === 'quarry' ? 'Quarry' : GOOD_INFO[t.kind].name;
                      return (
                        <button
                          key={t.uid}
                          type="button"
                          className={`pr-island-tile${isMayorEditable ? ' is-clickable' : ''}`}
                          onClick={() => {
                            if (!isMayorEditable) return;
                            mutateShared((s) =>
                              toggleIslandColonist(s, currentActorIndex, t.uid)
                            );
                          }}
                          title={
                            t.kind === 'quarry'
                              ? 'Quarry: -1 Doubloon when building (if staffed!)'
                              : `${label} Plantation (${t.colonists ? 'Staffed' : 'Unstaffed'})`
                          }
                        >
                          <img
                            src={tileImg}
                            alt={label}
                            style={{ width: '100%', height: 76, objectFit: 'cover', display: 'block' }}
                          />
                          <div
                            style={{
                              position: 'absolute',
                              inset: 0,
                              background: 'linear-gradient(180deg, rgba(0,0,0,0.5) 0%, transparent 45%, rgba(0,0,0,0.65) 100%)',
                              padding: '4px 6px',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between',
                              alignItems: 'flex-start',
                            }}
                          >
                            <span style={{ fontSize: 10.5, fontWeight: 800, color: '#fff', textShadow: '0 1px 4px #000' }}>
                              {label}
                            </span>
                            <span
                              className={`pr-colonist-peg ${
                                t.colonists > 0 ? 'is-filled' : 'is-empty'
                              }`}
                            >
                              ●
                            </span>
                          </div>
                        </button>
                      );
                    })}
                    {Array.from({ length: emptyIslandSlots }).map((_, i) => (
                      <div key={`empty_i_${i}`} className="pr-empty-slot">
                        Island
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </AnimatedBattleTarget>

            {/* 4-COLUMN ROYAL BUILDING MARKET */}
            <div className="pr-panel" style={{ padding: '10px 12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: '#fde68a', letterSpacing: '0.05em' }}>
                  <Building2 size={13} style={{ display: 'inline', marginRight: 5 }} />
                  SAN JUAN BUILDING MARKET (4 QUARRY DISCOUNT COLUMNS)
                </span>
                <span style={{ fontSize: 11, color: '#94a3b8' }}>
                  Click any building’s zoom icon to inspect • {state.phase === 'builder' && canControlCurrent ? 'Green border = Buildable now!' : 'Available during Builder phase'}
                </span>
              </div>

              <div className="pr-market-grid">
                {BUILDING_COLUMNS.map((colIds, colIdx) => (
                  <div key={colIdx} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div
                      style={{
                        fontSize: 10.5,
                        fontWeight: 800,
                        color: '#fde68a',
                        textAlign: 'center',
                        padding: '3px 6px',
                        borderRadius: 6,
                        background: 'rgba(120, 53, 15, 0.38)',
                        border: '1px solid rgba(212, 166, 74, 0.35)',
                      }}
                    >
                      COL {colIdx + 1} • MAX -{colIdx + 1} QUARRY
                    </div>

                    {colIds.map((bid) => {
                      const def = BUILDINGS[bid];
                      const stock = state.buildingSupply[bid] ?? 0;
                      const buyable =
                        state.phase === 'builder' &&
                        canControlCurrent &&
                        canBuildBuilding(state, currentActorIndex, bid);
                      const liveCost = getBuildingCost(state, viewedPlayerIdx, bid);
                      const ownedByViewed = hasBuilding(viewedPlayer, bid);

                      return (
                        <button
                          key={bid}
                          type="button"
                          disabled={!buyable}
                          onClick={() =>
                            mutateShared((s) =>
                              buildCityBuilding(s, currentActorIndex, bid)
                            )
                          }
                          className={`pr-market-card${buyable ? ' is-buyable' : stock <= 0 ? ' is-soldout' : ''}`}
                          title={`${def.name} (Cost ${def.cost}, ${def.vp} VP): ${def.effect}`}
                        >
                          <div className="pr-market-art">
                            <img src={def.imageUrl} alt={def.name} loading="lazy" decoding="async" />
                            <div className="pr-market-art-scrim">
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                                <span
                                  style={{
                                    padding: '1px 6px',
                                    borderRadius: 99,
                                    background: 'rgba(14, 18, 26, 0.88)',
                                    border: '1px solid #facc15',
                                    color: '#fde047',
                                    fontSize: 10.5,
                                    fontWeight: 900,
                                  }}
                                >
                                  {liveCost !== def.cost ? (
                                    <>
                                      <s style={{ color: '#94a3b8', marginRight: 3 }}>{def.cost}</s>
                                      {liveCost}💰
                                    </>
                                  ) : (
                                    `${def.cost}💰`
                                  )}
                                </span>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <span
                                    style={{
                                      padding: '1px 5px',
                                      borderRadius: 5,
                                      background: 'rgba(14, 18, 26, 0.88)',
                                      border: '1px solid rgba(253, 230, 138, 0.65)',
                                      color: '#fde68a',
                                      fontSize: 10,
                                      fontWeight: 800,
                                    }}
                                  >
                                    {def.vp} VP
                                  </span>
                                  <span
                                    role="button"
                                    tabIndex={-1}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setZoomTarget({ kind: 'building', def });
                                    }}
                                    style={{
                                      width: 19,
                                      height: 19,
                                      borderRadius: '50%',
                                      background: 'rgba(10, 16, 24, 0.9)',
                                      color: '#fde68a',
                                      cursor: 'zoom-in',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                    }}
                                  >
                                    <ZoomIn size={11} />
                                  </span>
                                </div>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <strong style={{ fontSize: 11, color: ownedByViewed ? '#86efac' : '#fff', textShadow: '0 1px 4px #000' }}>
                                  {def.name}
                                  {ownedByViewed ? ' ✓' : ''}
                                </strong>
                                <span style={{ fontSize: 9.5, fontWeight: 800, color: '#e2e8f0', textShadow: '0 1px 3px #000' }}>
                                  ×{stock}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="pr-market-body">
                            <div style={{ fontSize: 9.8, color: '#cbd5e1', lineHeight: 1.28 }}>
                              {def.effect}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: CARGO SHIPS + TRADING HOUSE + SETTLER MARKET + SUPPLY + LOG */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
            {/* CARGO SHIPS HARBOR */}
            <div className="pr-panel" style={{ padding: '10px 12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: '#7dd3fc', letterSpacing: '0.06em' }}>
                  <Anchor size={12} style={{ display: 'inline', marginRight: 4 }} />
                  CARGO SHIPS (CAPTAIN HARBOR)
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {state.cargoShips.map((ship) => {
                  const shipOpts = legalShipments.filter((o) => o.target === ship.id);
                  const goodInfo = ship.good ? GOOD_INFO[ship.good] : null;
                  return (
                    <div
                      key={ship.id}
                      className={`pr-ship-card${shipOpts.length > 0 ? ' is-shippable' : ''}`}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                        <img
                          src={ship.imageUrl}
                          alt={`${ship.capacity}-Cargo Ship`}
                          style={{
                            width: 44,
                            height: 54,
                            objectFit: 'cover',
                            borderRadius: 6,
                            border: '1px solid rgba(125,211,252,0.45)',
                          }}
                        />
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 800 }}>
                            <span style={{ color: '#e0f2fe' }}>Ship ({ship.capacity} Spaces)</span>
                            <span style={{ color: goodInfo ? goodInfo.text : '#94a3b8' }}>
                              {goodInfo ? `${goodInfo.name} ${ship.count}/${ship.capacity}` : 'Empty'}
                            </span>
                          </div>
                          <div style={{ display: 'flex', gap: 4, marginTop: 5, flexWrap: 'wrap' }}>
                            {Array.from({ length: ship.capacity }).map((_, si) => {
                              const filled = si < ship.count && goodInfo;
                              return (
                                <span
                                  key={si}
                                  className="pr-barrel-pip"
                                  style={{
                                    background: filled ? goodInfo.color : 'rgba(8, 16, 28, 0.72)',
                                    borderColor: filled ? goodInfo.border : 'rgba(125,211,252,0.28)',
                                  }}
                                />
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {shipOpts.length > 0 && (
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                          {shipOpts.map((opt) => (
                            <button
                              key={`${opt.good}_${opt.target}`}
                              type="button"
                              className="btn btn-primary btn-sm"
                              style={{ padding: '4px 8px', fontSize: 11 }}
                              onClick={() =>
                                mutateShared((s) =>
                                  shipGoodsInCaptain(s, currentActorIndex, opt.good, opt.target)
                                )
                              }
                            >
                              Ship {opt.quantity} {GOOD_INFO[opt.good].name} (+{opt.vpEarned} VP)
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Private Wharf Option during Captain */}
                {legalShipments.some((o) => o.target === 'wharf') && (
                  <div className="pr-ship-card is-shippable" style={{ borderColor: '#d946ef' }}>
                    <div style={{ fontSize: 11.5, fontWeight: 800, color: '#f0abfc' }}>
                      ⚓ YOUR PRIVATE WHARF (Unlimited Capacity!)
                    </div>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      {legalShipments
                        .filter((o) => o.target === 'wharf')
                        .map((opt) => (
                          <button
                            key={`wharf_${opt.good}`}
                            type="button"
                            className="btn btn-accent btn-sm"
                            style={{ padding: '4px 8px', fontSize: 11 }}
                            onClick={() =>
                              mutateShared((s) =>
                                shipGoodsInCaptain(s, currentActorIndex, opt.good, 'wharf')
                              )
                            }
                          >
                            Wharf {opt.quantity} {GOOD_INFO[opt.good].name} (+{opt.vpEarned} VP)
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* TRADING HOUSE (4 SLOTS) */}
            <div className="pr-panel" style={{ padding: '10px 12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: '#facc15', letterSpacing: '0.06em' }}>
                  <Store size={12} style={{ display: 'inline', marginRight: 4 }} />
                  TRADING HOUSE ({state.tradingHouse.length}/4)
                </span>
                <span style={{ fontSize: 10, color: '#94a3b8' }}>Corn 0 • Ind 1 • Sug 2 • Tob 3 • Cof 4</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                {[0, 1, 2, 3].map((slotIdx) => {
                  const g = state.tradingHouse[slotIdx];
                  const info = g ? GOOD_INFO[g] : null;
                  return (
                    <div
                      key={slotIdx}
                      style={{
                        minHeight: 44,
                        borderRadius: 8,
                        border: `1.5px solid ${info ? info.border : 'rgba(212,166,74,0.28)'}`,
                        background: info ? info.bg : 'rgba(8,14,22,0.65)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 11,
                        fontWeight: 800,
                        color: info ? info.text : '#475569',
                      }}
                    >
                      {info ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <GoodBarrelIcon good={g} size={15} />
                          {info.name}
                        </span>
                      ) : (
                        `Slot ${slotIdx + 1}`
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* FACE-UP PLANTATIONS & QUARRIES (SETTLER MARKET) */}
            <div className="pr-panel" style={{ padding: '10px 12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: '#86efac', letterSpacing: '0.06em' }}>
                  PLANTATION MARKET ({state.plantationDeck.length} IN DECK)
                </span>
                <span style={{ fontSize: 10.5, color: '#cbd5e1' }}>
                  Quarries: {state.quarriesRemaining}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                {state.faceUpPlantations.map((crop, idx) => {
                  const canPick =
                    state.phase === 'settler' &&
                    canControlCurrent &&
                    activePlayer.island.length < 12;
                  return (
                    <button
                      key={`${crop}_${idx}`}
                      type="button"
                      disabled={!canPick}
                      onClick={() =>
                        mutateShared((s) =>
                          takeSettlerTile(s, currentActorIndex, {
                            kind: 'plantation',
                            displayIndex: idx,
                          })
                        )
                      }
                      className={`pr-island-tile${canPick ? ' is-clickable' : ''}`}
                      style={{
                        minHeight: 62,
                        borderColor: canPick ? '#4ade80' : 'rgba(212,166,74,0.38)',
                      }}
                    >
                      <img
                        src={PR_ASSETS.tiles[crop]}
                        alt={GOOD_INFO[crop].name}
                        style={{ width: '100%', height: 62, objectFit: 'cover', display: 'block' }}
                      />
                      <span
                        style={{
                          position: 'absolute',
                          bottom: 3,
                          left: 5,
                          fontSize: 10.5,
                          fontWeight: 800,
                          color: '#fff',
                          textShadow: '0 1px 4px #000',
                        }}
                      >
                        {GOOD_INFO[crop].name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* GOODS SUPPLY BARRELS */}
            <div className="pr-panel" style={{ padding: '8px 12px' }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, color: '#fde68a', marginBottom: 5 }}>
                GOODS SUPPLY REMAINING
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {GOODS_ORDER.map((g) => (
                  <span
                    key={g}
                    style={{
                      padding: '2px 8px',
                      borderRadius: 6,
                      background: GOOD_INFO[g].bg,
                      border: `1px solid ${GOOD_INFO[g].border}`,
                      color: GOOD_INFO[g].text,
                      fontSize: 11,
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <GoodBarrelIcon good={g} size={13} />
                    {GOOD_INFO[g].name}: {state.goodsSupply[g]}
                  </span>
                ))}
              </div>
            </div>

            {/* GOVERNOR'S CHRONICLE LOG */}
            <div className="pr-panel" style={{ padding: '8px 12px', maxHeight: 220, display: 'flex', flexDirection: 'column' }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, color: '#fde68a', marginBottom: 5 }}>
                SAN JUAN CHRONICLE
              </div>
              <div className="log-list">
                {state.log.map((entry) => (
                  <div
                    key={entry.id}
                    className={`log-item ${
                      entry.category === 'ship'
                        ? 'cat-fear'
                        : entry.category === 'build'
                        ? 'cat-power'
                        : entry.category === 'system'
                        ? 'cat-system'
                        : 'cat-invader'
                    }`}
                  >
                    {entry.message}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SEAT CLAIM MODAL FOR LAN */}
      {needsSeatClaim && (
        <div className="modal-backdrop">
          <div className="modal-card pr-panel pr-panel-gold" style={{ maxWidth: 460 }}>
            <h2 className="modal-title">Claim Your Governor Seat</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {state.players.map((p) => {
                const taken = Boolean(seatOwners[p.id] && seatOwners[p.id] !== clientId);
                return (
                  <div
                    key={p.id}
                    className="pr-panel"
                    style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <strong>{p.name}</strong>
                    <button
                      type="button"
                      className={`btn btn-sm ${taken ? 'btn-ghost' : 'btn-primary'}`}
                      onClick={async () => {
                        if (!lanRoomId) return;
                        const res = await claimSeatInGame<PuertoRicoState>(
                          lanRoomId,
                          clientId,
                          p.id,
                          taken
                        );
                        if (res.data) applyRoomSnapshot(res.data);
                      }}
                    >
                      {taken ? 'Reclaim' : `Play as ${p.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* FINAL SCOREBOARD MODAL */}
      {state.phase === 'game_over' && state.finalScores && (
        <div className="modal-backdrop">
          <div className="modal-card pr-panel pr-panel-gold" style={{ maxWidth: 560, textAlign: 'center' }}>
            <Award size={46} color="#fde047" style={{ marginBottom: 6 }} />
            <h2 className="modal-title" style={{ color: '#fef3c7', fontSize: 28 }}>
              {state.winnerIndices.map((i) => state.players[i].name).join(' & ')} WINS!
            </h2>
            <p className="modal-subtitle">
              Triggered by: {state.endGameReasons.join(' • ')}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16, textAlign: 'left' }}>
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
                    <div style={{ fontWeight: 800, color: rank === 0 ? '#fde047' : '#f8fafc', fontSize: 14 }}>
                      #{rank + 1} {sc.name}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                      Chips: {sc.vpChips} + Buildings: {sc.buildingVp}
                      {sc.largeBuildingBonusVp > 0 ? ` + Large Bonus: ${sc.largeBuildingBonusVp}` : ''}
                      {' '}• Tie-Breaker: {sc.tieBreaker}
                    </div>
                    {sc.largeBuildingDetails.length > 0 && (
                      <div style={{ fontSize: 10.5, color: '#fde68a' }}>
                        {sc.largeBuildingDetails.join(' • ')}
                      </div>
                    )}
                  </div>
                  <div className="font-display" style={{ fontSize: 24, fontWeight: 900, color: '#fde047' }}>
                    {sc.totalVp} VP
                  </div>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
              <button type="button" className="btn btn-primary" onClick={handleRematch}>
                <RotateCcw size={14} /> Rematch
              </button>
              <button type="button" className="btn btn-ghost" onClick={handleLeaveOrReset}>
                New Setup
              </button>
              <button type="button" className="btn btn-ghost" onClick={onBackHome}>
                Game Hub
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OFFICIAL RULES MODAL */}
      {showRules && (
        <div className="modal-backdrop" onClick={() => setShowRules(false)}>
          <div className="modal-card pr-panel pr-panel-gold" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h2 className="modal-title" style={{ margin: 0, color: '#fde68a' }}>
                Puerto Rico — Official Rules Guide
              </h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowRules(false)}>
                <X size={15} />
              </button>
            </div>
            <div style={{ fontSize: 13, color: '#e2e8f0', lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div>
                <strong style={{ color: '#fde047' }}>Role Selection:</strong> Starting with the Governor, players pick 1 available Role card (collecting any Doubloons on it). Everyone takes that role’s action clockwise, while the chooser gains its special privilege. Unchosen roles get +1 Doubloon at round end. (In 2P, players alternate picking 3 roles each per round!)
              </div>
              <div>
                <strong style={{ color: '#86efac' }}>Production &amp; Colonists:</strong> Corn plantations produce directly when staffed. Indigo, Sugar, Tobacco, and Coffee require BOTH a staffed Plantation AND a staffed matching Production Building slot. Quarries reduce building costs by 1 each (capped by Building Column 1–4).
              </div>
              <div>
                <strong style={{ color: '#7dd3fc' }}>Mandatory Shipping &amp; Spoilage:</strong> In the Captain phase, you MUST ship goods if able. Each Cargo Ship carries 1 good type; no two ships can carry the same type. After shipping, you keep 1 single barrel (plus all barrels of 1/2 types with staffed Small/Large Warehouses) — everything else spoils!
              </div>
              <div>
                <strong style={{ color: '#f9a8d4' }}>End of Game:</strong> Triggered when (1) Colonists cannot refill the Colonist Ship, (2) any Governor fills all 12 City spaces, or (3) the VP Pool hits 0. Finish the current round, then score VP Chips + Building VPs + staffed Large Violet Building bonuses!
              </div>
            </div>
          </div>
        </div>
      )}

      {renderZoomModal()}
    </div>
  );
};
