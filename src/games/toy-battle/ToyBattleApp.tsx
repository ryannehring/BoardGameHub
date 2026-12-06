import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  HelpCircle,
  Info,
  Layers,
  Link2,
  Lock,
  LogOut,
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
  RoomSyncPayload,
  sanitizeRoomCode,
  setUrlParams,
  startLanLobbyGame,
  subscribeToRoom,
  updateLobbyMember,
  updateLobbySettings,
} from '../../hub/lanSync';
import { useRoomMoves } from '../../hub/useRoomMoves';
import { GameMenu } from '../../hub/GameMenu';
import { generateCryptoSeed, resolveGameSeed } from '../../hub/random';
import { SeedBadge, SeedInputRow } from '../../hub/SeedControls';
import {
  getTroopBackUrl,
  getTroopImageUrl,
  MEDAL_IMAGE_URL,
  TABLE_BG_URL,
  TERRAIN_BOARD_URLS,
} from './assets';
import { TERRAIN_LIST, TERRAINS, TROOP_DEFS, TROOP_LIST } from './data';
import {
  canPlayerDraw,
  createToyBattleGame,
  deployTroop,
  drawTwoTroops,
  getTopTile,
  getValidTargetBaseIds,
  MAX_RACK_SIZE,
  resolveCastleRetreat,
  resolveCemeteryRevive,
  resolveJumboDiscard,
  resolveVolcanoPickDest,
  resolveVolcanoPickEnemy,
  skipPendingToyAction,
  takeAiTurn,
} from './toyBattleEngine';
import './toyBattleTheme.css';
import {
  BaseNodeDef,
  TerrainId,
  ToyBattleState,
  TroopTile,
} from './types';

interface ToyBattleAppProps {
  initialRoomCode: string | null;
  onBackHome: () => void;
}

type ToyInspector =
  | { kind: 'troop'; tile: TroopTile }
  | { kind: 'stack'; base: BaseNodeDef; stack: TroopTile[] };

function isValidTerrainId(val: unknown): val is TerrainId {
  return typeof val === 'string' && Object.prototype.hasOwnProperty.call(TERRAINS, val);
}

/** Medal coin offsets inside a region center so 1, 2, or 3 real gold coins sit cleanly */
function getMedalOffsets(count: number): [number, number][] {
  if (count === 1) return [[0, 0]];
  if (count === 2) return [[0, -14], [0, 14]];
  return [[0, -22], [0, 0], [0, 22]];
}

export const ToyBattleApp: React.FC<ToyBattleAppProps> = ({
  initialRoomCode,
  onBackHome,
}) => {
  // === ALL HOOKS AT TOP ===
  const clientIdRef = useRef<string>(getClientId());
  const clientId = clientIdRef.current;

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
  const [helpTab, setHelpTab] = useState<'troops' | 'terrains'>('troops');

  // Setup state
  const [setupMode, setSetupMode] = useState<'ai' | 'local' | 'lan'>(
    initialRoomCode ? 'lan' : 'ai'
  );
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);
  const [myName, setMyName] = useState('Player 1');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode || 'TOYS');
  const [selectedTerrain, setSelectedTerrain] = useState<TerrainId>('castle');
  const [specialBasesEnabled, setSpecialBasesEnabled] = useState<boolean>(true);
  const [p1Name, setP1Name] = useState('Blue Squad');
  const [p2Name, setP2Name] = useState('Red Squad');
  const [seedInput, setSeedInput] = useState('');

  // Gameplay UI state
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [hotSeatPrivacy, setHotSeatPrivacy] = useState<boolean>(false);
  const [hotSeatRevealedTurnKey, setHotSeatRevealedTurnKey] = useState<string>('');
  const [inspector, setInspector] = useState<ToyInspector | null>(null);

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

  const showRoomSnapshot = useCallback(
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

  const {
    applySnapshot: applyRoomSnapshot,
    enterRoom,
    mutateShared,
    roomInstanceId,
  } = useRoomMoves<ToyBattleState>(
    lanRoomId,
    'toy-battle',
    clientId,
    showRoomSnapshot,
    setErrorMsg,
    setState
  );

  // Close modals on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspector(null);
        setShowHelp(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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
          setLanRoomId(res.data.roomId);
          setUrlParams('toy-battle', res.data.roomId);
          enterRoom(res.data);
        }
      } else if (existing.phase === 'playing' && existing.state) {
        setLanRoomId(existing.roomId);
        setUrlParams('toy-battle', existing.roomId);
        enterRoom(existing);
      }
    });
    return () => {
      alive = false;
    };
  }, [initialRoomCode, clientId, enterRoom]);

  // SSE subscription
  useEffect(() => {
    if (!lanRoomId || !roomInstanceId) {
      setLanConnected(false);
      setLanClientsCount(1);
      return;
    }
    return subscribeToRoom<ToyBattleState>(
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

  // Clear selected tile on turn or pending change
  useEffect(() => {
    setSelectedTileId(null);
  }, [state?.currentPlayerIndex, state?.turn, state?.pending?.type]);

  // Automatic AI Bot turns in Solo vs AI mode
  useEffect(() => {
    if (!state || state.winnerIndex !== null) return;
    const curr = state.players[state.currentPlayerIndex];
    if (!curr.isAi) return;
    const t = setTimeout(() => {
      mutateShared((s) => takeAiTurn(s));
    }, 680);
    return () => clearTimeout(t);
  }, [state, mutateShared]);

  // === LOBBY & SETUP ACTIONS ===
  const handleCreateLobby = async () => {
    setErrorMsg(null);
    const code = sanitizeRoomCode(roomCodeInput || 'TOYS');
    if (code.length < 2) {
      setErrorMsg('Enter a room code (2+ characters).');
      return;
    }
    const res = await createLanLobby<ToyBattleState>(
      code,
      clientId,
      myName.trim() || 'Player 1',
      false,
      'toy-battle',
      selectedTerrain,
      2,
      { terrainId: selectedTerrain, specialBasesEnabled, seed: resolveGameSeed(seedInput) }
    );
    if (res.error || !res.data) {
      setErrorMsg(res.error || 'Could not create LAN lobby.');
      return;
    }
    setLanRoomId(res.data.roomId);
    setUrlParams('toy-battle', res.data.roomId);
    enterRoom(res.data);
  };

  const handleJoinRoom = async (roomId: string) => {
    setErrorMsg(null);
    const code = sanitizeRoomCode(roomId);
    const existing = await fetchRoomState<ToyBattleState>(code);
    if (existing && existing.phase === 'playing' && existing.state) {
      setLanRoomId(existing.roomId);
      setUrlParams('toy-battle', existing.roomId);
      enterRoom(existing);
      return;
    }
    const res = await joinLanLobby<ToyBattleState>(
      code,
      clientId,
      myName.trim() || 'Player 2'
    );
    if (res.error || !res.data) {
      setErrorMsg(res.error || 'Could not join room.');
      return;
    }
    setLanRoomId(res.data.roomId);
    setUrlParams('toy-battle', res.data.roomId);
    enterRoom(res.data);
  };

  const handleUpdateLobbyMe = async (patch: { name?: string; ready?: boolean }) => {
    if (!lanRoomId) return;
    const res = await updateLobbyMember<ToyBattleState>(lanRoomId, clientId, patch);
    if (res.data) applyRoomSnapshot(res.data);
  };

  const handleChangeLobbySettings = async (patch: {
    terrainId?: TerrainId;
    specialBasesEnabled?: boolean;
  }) => {
    if (!lanRoomId) return;
    const nextTerrain: TerrainId =
      patch.terrainId ??
      (isValidTerrainId(lobbyState?.terrainId)
        ? lobbyState.terrainId
        : isValidTerrainId(lobbyState?.settings?.terrainId)
        ? lobbyState.settings.terrainId
        : 'castle');
    const nextSpecial =
      patch.specialBasesEnabled ?? lobbyState?.settings?.specialBasesEnabled !== false;
    const res = await updateLobbySettings<ToyBattleState>(
      lanRoomId,
      clientId,
      false,
      nextTerrain,
      { terrainId: nextTerrain, specialBasesEnabled: nextSpecial }
    );
    if (res.data) applyRoomSnapshot(res.data);
  };

  const handleStartLobbyMatch = async () => {
    if (!lanRoomId || !lobbyState || lobbyState.members.length < 2) return;
    const m0 = lobbyState.members[0];
    const m1 = lobbyState.members[1];
    const tid: TerrainId = isValidTerrainId(lobbyState.settings?.terrainId)
      ? lobbyState.settings.terrainId
      : 'castle';
    const specialOn = lobbyState.settings?.specialBasesEnabled !== false;
    const lobbySeed =
      typeof lobbyState.settings?.seed === 'number' && Number.isFinite(lobbyState.settings.seed)
        ? lobbyState.settings.seed
        : resolveGameSeed(seedInput);
    const initial = createToyBattleGame({
      terrainId: tid,
      specialBasesEnabled: specialOn,
      players: [
        { name: m0.name || 'Blue Squad', isAi: false },
        { name: m1.name || 'Red Squad', isAi: false },
      ],
      seed: lobbySeed,
    });
    const owners: Record<string, string> = {
      p_1: m0.clientId,
      p_2: m1.clientId,
    };
    const res = await startLanLobbyGame<ToyBattleState>(
      lanRoomId,
      clientId,
      initial,
      owners
    );
    if (res.error) setErrorMsg(res.error);
    else if (res.data) applyRoomSnapshot(res.data);
  };

  const handleLeaveOrReset = async () => {
    if (lanRoomId) {
      await leaveLanLobby(lanRoomId, clientId);
    }
    setLanRoomId(null);
    setLanPhase(null);
    setLobbyState(null);
    setSeatOwners({});
    setState(null);
    setInspector(null);
    setUrlParams('toy-battle', null);
  };

  const handleRematch = () => {
    if (!state) return;
    const fresh = createToyBattleGame({
      terrainId: state.terrainId,
      specialBasesEnabled: state.specialBasesEnabled,
      players: [
        { name: state.players[0].name, isAi: state.players[0].isAi },
        { name: state.players[1].name, isAi: state.players[1].isAi },
      ],
      seed: generateCryptoSeed(),
    });
    mutateShared(() => fresh);
  };

  const handleCopyLink = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(window.location.href).catch(() => {});
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  // Shared Terrain Picker Grid (used in both Setup & LAN Lobby)
  const renderTerrainPicker = (
    currentTid: TerrainId,
    onPick: (tid: TerrainId) => void,
    disabled = false
  ) => (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))',
        gap: 10,
      }}
    >
      {TERRAIN_LIST.map((t) => {
        const active = currentTid === t.id;
        return (
          <button
            key={t.id}
            type="button"
            disabled={disabled}
            onClick={() => onPick(t.id)}
            style={{
              textAlign: 'left',
              cursor: disabled ? 'default' : 'pointer',
              padding: 8,
              borderRadius: 12,
              background: active
                ? 'linear-gradient(180deg, rgba(250,204,21,0.22) 0%, rgba(15,23,42,0.95) 100%)'
                : 'rgba(15, 23, 42, 0.82)',
              border: active
                ? '2px solid #facc15'
                : '1.5px solid rgba(148, 163, 184, 0.25)',
              color: '#f8fafc',
              display: 'flex',
              gap: 9,
              alignItems: 'center',
              boxShadow: active ? '0 0 18px rgba(250, 204, 21, 0.28)' : 'none',
            }}
          >
            <img
              src={TERRAIN_BOARD_URLS[t.id]}
              alt={t.name}
              style={{
                width: 54,
                height: 90,
                objectFit: 'cover',
                borderRadius: 7,
                border: '1.5px solid rgba(255,255,255,0.22)',
                flexShrink: 0,
              }}
            />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: 13.5, color: active ? '#fde047' : '#f8fafc' }}>
                {t.name}
              </div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 11,
                  fontWeight: 800,
                  color: '#facc15',
                  margin: '3px 0',
                }}
              >
                <img src={MEDAL_IMAGE_URL} alt="Medal" style={{ width: 14, height: 14 }} />
                <span>{t.medalGoal} Medals</span>
              </div>
              <div style={{ fontSize: 10.5, color: '#cbd5e1', lineHeight: 1.3 }}>
                {t.specialTitle}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );

  // Shared Player Aid Modal (Official 8 Troops + 8 Terrains)
  const renderPlayerAidModal = () =>
    showHelp && (
      <div className="modal-backdrop" style={{ zIndex: 140 }} onClick={() => setShowHelp(false)}>
        <div
          className="tb-panel"
          style={{
            width: '94%',
            maxWidth: 880,
            maxHeight: '88vh',
            padding: 18,
            display: 'flex',
            flexDirection: 'column',
            borderColor: '#facc15',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img src={MEDAL_IMAGE_URL} alt="Medal" style={{ width: 26, height: 26 }} />
              <h2 className="font-display" style={{ margin: 0, fontSize: 22, color: '#fde047' }}>
                Official Toy Battle Player Aid
              </h2>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => setShowHelp(false)}>
              <X size={14} /> Close
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <button
              type="button"
              className={`btn btn-sm ${helpTab === 'troops' ? 'btn-primary' : ''}`}
              onClick={() => setHelpTab('troops')}
            >
              All 8 Troops &amp; Core Rules
            </button>
            <button
              type="button"
              className={`btn btn-sm ${helpTab === 'terrains' ? 'btn-primary' : ''}`}
              onClick={() => setHelpTab('terrains')}
            >
              All 8 Terrains &amp; Special Bases
            </button>
          </div>

          <div style={{ overflowY: 'auto', flex: 1, paddingRight: 4 }}>
            {helpTab === 'troops' ? (
              <>
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'rgba(15, 23, 42, 0.72)',
                    border: '1px solid rgba(148,163,184,0.22)',
                    fontSize: 12.5,
                    color: '#e2e8f0',
                    marginBottom: 12,
                    lineHeight: 1.5,
                  }}
                >
                  <strong>Setup:</strong> Each army has 24 Troops (3 of each). <strong>4 random Troops are removed face-down</strong>. Random starter draws <strong>3</strong>; opponent draws <strong>4</strong>.<br />
                  <strong>Your Turn:</strong> Either <strong>Draw 2 Troops</strong> (max 8 on Rack) OR <strong>Deploy 1 Troop</strong> onto a base connected by a continuous chain of your controlled bases from your H.Q.<br />
                  <strong>Win:</strong> Capture any <strong>Enemy H.Q.</strong> OR reach the Terrain&apos;s <strong>Medal Goal</strong> by surrounding regions!
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 10 }}>
                  {TROOP_LIST.map((tr) => (
                    <div
                      key={tr.kind}
                      style={{
                        display: 'flex',
                        gap: 12,
                        alignItems: 'center',
                        padding: 10,
                        borderRadius: 10,
                        background: 'rgba(15, 23, 42, 0.75)',
                        border: '1px solid rgba(148, 163, 184, 0.22)',
                      }}
                    >
                      <img
                        src={getTroopImageUrl(0, tr.kind)}
                        alt={tr.name}
                        style={{ width: 64, height: 85, objectFit: 'contain', flexShrink: 0 }}
                      />
                      <div>
                        <div style={{ fontWeight: 800, fontSize: 14.5, color: '#fde047' }}>
                          {tr.name} ({tr.badge}) <span style={{ fontSize: 11, color: '#94a3b8' }}>×3</span>
                        </div>
                        <div style={{ fontSize: 11.5, fontStyle: 'italic', color: '#93c5fd', marginBottom: 3 }}>
                          {tr.quote}
                        </div>
                        <div style={{ fontSize: 12, color: '#e2e8f0', lineHeight: 1.4 }}>
                          {tr.fullEffect}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 10 }}>
                {TERRAIN_LIST.map((t) => (
                  <div
                    key={t.id}
                    style={{
                      display: 'flex',
                      gap: 12,
                      alignItems: 'center',
                      padding: 10,
                      borderRadius: 10,
                      background: 'rgba(15, 23, 42, 0.75)',
                      border: '1px solid rgba(148, 163, 184, 0.22)',
                    }}
                  >
                    <img
                      src={TERRAIN_BOARD_URLS[t.id]}
                      alt={t.name}
                      style={{
                        width: 68,
                        height: 112,
                        objectFit: 'cover',
                        borderRadius: 8,
                        border: '1.5px solid rgba(250,204,21,0.35)',
                        flexShrink: 0,
                      }}
                    />
                    <div>
                      <div style={{ fontWeight: 800, fontSize: 15, color: '#fde047' }}>
                        {t.name}{' '}
                        <span style={{ fontSize: 12, color: '#facc15' }}>• {t.medalGoal} Medals</span>
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 800, color: '#7dd3fc', margin: '3px 0' }}>
                        {t.specialTitle}
                      </div>
                      <div style={{ fontSize: 12, color: '#e2e8f0', lineHeight: 1.45 }}>
                        {t.specialRule}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );

  // Shared Enlarged Troop & Base Stack Inspector Modal
  const renderInspectorModal = () => {
    if (!inspector) return null;
    return (
      <div className="modal-backdrop" style={{ zIndex: 145 }} onClick={() => setInspector(null)}>
        <div
          className="tb-panel"
          style={{ width: '92%', maxWidth: 540, padding: 20, borderColor: '#facc15' }}
          onClick={(e) => e.stopPropagation()}
        >
          {inspector.kind === 'troop' ? (
            (() => {
              const def = TROOP_DEFS[inspector.tile.kind];
              const isBlue = inspector.tile.ownerIndex === 0;
              return (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                    <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', color: isBlue ? '#7dd3fc' : '#fda4af' }}>
                      {isBlue ? 'BLUE SQUAD (OCTOPUS CLAN)' : 'RED SQUAD (CACTUS CLAN)'} • STRENGTH {def.badge}
                    </span>
                    <button type="button" className="btn btn-sm" onClick={() => setInspector(null)}>
                      <X size={14} />
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <img
                      src={getTroopImageUrl(inspector.tile.ownerIndex, inspector.tile.kind)}
                      alt={def.name}
                      style={{
                        width: 170,
                        height: 226,
                        objectFit: 'contain',
                        filter: 'drop-shadow(0 12px 24px rgba(0,0,0,0.65))',
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 210 }}>
                      <h3 className="font-display" style={{ margin: '0 0 4px', fontSize: 26, color: '#fde047' }}>
                        {def.name} ({def.badge})
                      </h3>
                      <div style={{ fontSize: 13, fontStyle: 'italic', color: '#93c5fd', marginBottom: 10 }}>
                        {def.quote}
                      </div>
                      <p style={{ margin: 0, fontSize: 14, color: '#f1f5f9', lineHeight: 1.55 }}>
                        {def.fullEffect}
                      </p>
                    </div>
                  </div>
                </>
              );
            })()
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <span style={{ fontSize: 12.5, fontWeight: 800, color: '#fde047' }}>
                  BASE STACK: {inspector.base.label} ({inspector.stack.length} Troop{inspector.stack.length !== 1 ? 's' : ''})
                </span>
                <button type="button" className="btn btn-sm" onClick={() => setInspector(null)}>
                  <X size={14} />
                </button>
              </div>
              {inspector.base.special && (
                <div
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'rgba(250, 204, 21, 0.14)',
                    border: '1px solid rgba(250, 204, 21, 0.4)',
                    fontSize: 12,
                    color: '#fef08a',
                    marginBottom: 12,
                  }}
                >
                  <strong>Special Base:</strong>{' '}
                  {inspector.base.allowedStrengths
                    ? `Only Troops with strength ${inspector.base.allowedStrengths.join(' / ')} may be placed here.`
                    : state
                    ? TERRAINS[state.terrainId].specialRule
                    : ''}
                </div>
              )}
              {inspector.stack.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>
                  Empty base — no troops stacked here yet.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
                    Top visible Troop controls the base (ordered Top → Bottom):
                  </div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                    {[...inspector.stack].reverse().map((t, idx) => {
                      const def = TROOP_DEFS[t.kind];
                      return (
                        <div
                          key={t.id}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 4,
                            padding: 8,
                            borderRadius: 10,
                            background: idx === 0 ? 'rgba(250,204,21,0.16)' : 'rgba(15,23,42,0.75)',
                            border: idx === 0 ? '2px solid #facc15' : '1px solid rgba(148,163,184,0.25)',
                          }}
                        >
                          <span style={{ fontSize: 10, fontWeight: 800, color: idx === 0 ? '#fde047' : '#94a3b8' }}>
                            {idx === 0 ? 'TOP (ACTIVE)' : `UNDER #${idx + 1}`}
                          </span>
                          <img
                            src={getTroopImageUrl(t.ownerIndex, t.kind)}
                            alt={def.name}
                            style={{ width: 92, height: 122, objectFit: 'contain' }}
                          />
                          <strong style={{ fontSize: 12 }}>{def.name} ({def.badge})</strong>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  // === VIEW 1: LAN LOBBY ===
  if (lanRoomId && lanPhase === 'lobby' && lobbyState) {
    const me = lobbyState.members.find((m) => m.clientId === clientId) || null;
    const isHost = lobbyState.hostClientId === clientId;
    const lobbyTerrain: TerrainId = isValidTerrainId(lobbyState.settings?.terrainId)
      ? lobbyState.settings.terrainId
      : 'castle';
    const lobbySpecial = lobbyState.settings?.specialBasesEnabled !== false;
    const canStart = lobbyState.members.length === 2;

    return (
      <div className="tb-shell" style={{ backgroundImage: `url(${TABLE_BG_URL})`, padding: '24px 16px' }}>
        <div style={{ maxWidth: 960, width: '100%', margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 18 }}>
            <h1 className="font-display" style={{ margin: '0 0 6px', fontSize: 36, color: '#fde047' }}>
              TOY BATTLE — LAN LOBBY
            </h1>
            <p style={{ margin: 0, color: '#cbd5e1', fontSize: 14 }}>
              Official 8-Terrain Edition • Share the room code so your opponent can join!
            </p>
          </div>

          <div
            className="tb-panel"
            style={{
              padding: '12px 16px',
              marginBottom: 14,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              borderColor: 'rgba(56, 189, 248, 0.45)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ color: '#4ade80', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Wifi size={15} /> ROOM: {lanRoomId}
              </span>
              <span style={{ fontSize: 12.5, color: '#cbd5e1' }}>
                {lobbyState.members.length}/2 Squads ({lanClientsCount} online)
              </span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={handleCopyLink}>
                {copiedLink ? <Check size={13} /> : <Link2 size={13} />}
                {copiedLink ? 'Copied!' : 'Copy Invite Link'}
              </button>
              <button type="button" className="btn btn-sm btn-danger" onClick={handleLeaveOrReset}>
                <LogOut size={13} /> Leave
              </button>
            </div>
          </div>

          {errorMsg && (
            <div style={{ marginBottom: 12, padding: '8px 12px', borderRadius: 8, background: 'rgba(239,68,68,0.2)', border: '1px solid #ef4444', color: '#fecaca', fontSize: 13 }}>
              {errorMsg}
            </div>
          )}

          <div className="tb-panel" style={{ padding: 14, marginBottom: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: '#94a3b8', marginBottom: 10 }}>
              COMMANDERS IN LOBBY
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
              {[0, 1].map((slotIdx) => {
                const m = lobbyState.members[slotIdx];
                const isMe = m?.clientId === clientId;
                return (
                  <div
                    key={slotIdx}
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      background: 'rgba(15,23,42,0.75)',
                      border: `1.5px solid ${slotIdx === 0 ? 'rgba(56,189,248,0.55)' : 'rgba(244,63,94,0.55)'}`,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <img
                      src={getTroopBackUrl(slotIdx as 0 | 1)}
                      alt={slotIdx === 0 ? 'Blue Clan' : 'Red Clan'}
                      style={{ width: 42, height: 56, objectFit: 'contain' }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 11, fontWeight: 800, color: slotIdx === 0 ? '#7dd3fc' : '#fda4af' }}>
                        {slotIdx === 0 ? 'BLUE SQUAD (OCTOPUS)' : 'RED SQUAD (CACTUS)'}
                      </div>
                      {m ? (
                        isMe ? (
                          <input
                            value={m.name}
                            onChange={(e) => handleUpdateLobbyMe({ name: e.target.value })}
                            style={{
                              width: '100%',
                              marginTop: 4,
                              padding: '5px 8px',
                              borderRadius: 6,
                              background: '#0f172a',
                              color: '#f8fafc',
                              border: '1px solid #38bdf8',
                              fontWeight: 700,
                            }}
                          />
                        ) : (
                          <div style={{ fontWeight: 800, fontSize: 15, marginTop: 2 }}>
                            {m.name} {m.clientId === lobbyState.hostClientId && <Crown size={14} color="#facc15" style={{ display: 'inline' }} />}
                          </div>
                        )
                      ) : (
                        <div style={{ fontSize: 12.5, color: '#94a3b8', marginTop: 2 }}>Waiting for opponent...</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="tb-panel" style={{ padding: 14, marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
              <span style={{ fontSize: 12, fontWeight: 800, color: '#fde047' }}>
                CHOOSE BATTLEFIELD (ALL 8 OFFICIAL TERRAINS)
              </span>
              {isHost && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={lobbySpecial}
                    onChange={(e) => handleChangeLobbySettings({ specialBasesEnabled: e.target.checked })}
                  />
                  <span>Special Base Powers (Official)</span>
                </label>
              )}
            </div>
            {renderTerrainPicker(
              lobbyTerrain,
              (tid) => handleChangeLobbySettings({ terrainId: tid }),
              !isHost
            )}
          </div>

          <div style={{ textAlign: 'center', display: 'flex', justifyContent: 'center', gap: 10 }}>
            {me && (
              <button
                type="button"
                className={`btn ${me.ready ? '' : 'btn-primary'}`}
                onClick={() => handleUpdateLobbyMe({ ready: !me.ready })}
              >
                <CheckCircle2 size={15} /> {me.ready ? 'Ready ✓' : 'Lock In Ready'}
              </button>
            )}
            {isHost && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={!canStart}
                onClick={handleStartLobbyMatch}
              >
                <Play size={15} /> {canStart ? 'Start Toy Battle!' : 'Need 2 Squads'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // === VIEW 2: SETUP SCREEN ===
  if (!state) {
    return (
      <div className="tb-shell" style={{ backgroundImage: `url(${TABLE_BG_URL})`, padding: '22px 16px' }}>
        <div style={{ maxWidth: 1020, width: '100%', margin: '0 auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <button type="button" className="btn btn-sm" onClick={onBackHome}>
              <ArrowLeft size={14} /> Back to Game Hub
            </button>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => setShowHelp(true)}>
              <HelpCircle size={14} /> Official Player Aid
            </button>
          </div>

          <div style={{ textAlign: 'center', marginBottom: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 8 }}>
              <img src={getTroopImageUrl(0, 'roxy')} alt="Roxy" style={{ width: 52, height: 69, objectFit: 'contain' }} />
              <img src={getTroopImageUrl(0, 'kwak')} alt="Kwak" style={{ width: 52, height: 69, objectFit: 'contain' }} />
              <img src={MEDAL_IMAGE_URL} alt="Medal" style={{ width: 46, height: 46, alignSelf: 'center' }} />
              <img src={getTroopImageUrl(1, 'hook')} alt="Hook" style={{ width: 52, height: 69, objectFit: 'contain' }} />
              <img src={getTroopImageUrl(1, 'xb42')} alt="XB-42" style={{ width: 52, height: 69, objectFit: 'contain' }} />
            </div>
            <h1 className="font-display" style={{ margin: '0 0 6px', fontSize: 40, color: '#fde047', textShadow: '0 4px 14px rgba(0,0,0,0.75)' }}>
              TOY BATTLE
            </h1>
            <p style={{ margin: 0, fontSize: 14, color: '#cbd5e1', maxWidth: 680, marginInline: 'auto' }}>
              Official Workshop Edition — All 8 illustrated Terrains, 48 official Troop tiles, automated 4-tile setup removal, randomized 3 vs 4 start, &amp; every Special Base power!
            </p>
          </div>

          {/* Mode Selector Tabs */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
            <button
              type="button"
              className={`btn ${setupMode === 'ai' ? 'btn-primary' : ''}`}
              onClick={() => setSetupMode('ai')}
            >
              <Bot size={15} /> Solo vs Tactical AI
            </button>
            <button
              type="button"
              className={`btn ${setupMode === 'local' ? 'btn-primary' : ''}`}
              onClick={() => setSetupMode('local')}
            >
              <Users size={15} /> Local Pass &amp; Play (2P)
            </button>
            <button
              type="button"
              className={`btn ${setupMode === 'lan' ? 'btn-primary' : ''}`}
              onClick={() => setSetupMode('lan')}
            >
              <Wifi size={15} /> LAN Multiplayer
            </button>
          </div>

          {/* 8-Terrain Visual Selector */}
          <div className="tb-panel" style={{ padding: 14, marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
              <span style={{ fontSize: 12.5, fontWeight: 800, color: '#fde047', letterSpacing: '0.06em' }}>
                SELECT BATTLEFIELD (8 OFFICIAL TERRAINS)
              </span>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, color: '#e2e8f0', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={specialBasesEnabled}
                  onChange={(e) => setSpecialBasesEnabled(e.target.checked)}
                />
                <span>Special Base Powers Enabled (Uncheck for Beginner Mode)</span>
              </label>
            </div>
            {renderTerrainPicker(selectedTerrain, setSelectedTerrain)}
          </div>

          {setupMode === 'ai' && (
            <div className="tb-panel" style={{ maxWidth: 580, margin: '0 auto', padding: 16 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#7dd3fc', marginBottom: 4 }}>
                    YOUR BLUE SQUAD NAME
                  </label>
                  <input
                    value={p1Name}
                    onChange={(e) => setP1Name(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 8, background: '#0f172a', color: '#f8fafc', border: '1px solid #38bdf8' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#fda4af', marginBottom: 4 }}>
                    AI RED SQUAD
                  </label>
                  <input
                    value="Bot Commander"
                    disabled
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 8, background: '#0f172a', color: '#94a3b8', border: '1px solid rgba(244,63,94,0.4)' }}
                  />
                </div>
              </div>
              <SeedInputRow value={seedInput} onChange={setSeedInput} style={{ marginBottom: 12 }} />
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%', padding: '12px 20px', fontSize: 15 }}
                onClick={() => {
                  setUrlParams('toy-battle', null);
                  setState(
                    createToyBattleGame({
                      terrainId: selectedTerrain,
                      specialBasesEnabled,
                      players: [
                        { name: p1Name.trim() || 'Blue Squad', isAi: false },
                        { name: 'Bot Commander', isAi: true },
                      ],
                      seed: resolveGameSeed(seedInput),
                    })
                  );
                }}
              >
                <Play size={16} /> Start Match on {TERRAINS[selectedTerrain].name}
              </button>
            </div>
          )}

          {setupMode === 'local' && (
            <div className="tb-panel" style={{ maxWidth: 580, margin: '0 auto', padding: 16 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#7dd3fc', marginBottom: 4 }}>
                    BLUE SQUAD (OCTOPUS)
                  </label>
                  <input
                    value={p1Name}
                    onChange={(e) => setP1Name(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 8, background: '#0f172a', color: '#f8fafc', border: '1px solid #38bdf8' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#fda4af', marginBottom: 4 }}>
                    RED SQUAD (CACTUS)
                  </label>
                  <input
                    value={p2Name}
                    onChange={(e) => setP2Name(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 8, background: '#0f172a', color: '#f8fafc', border: '1px solid #f43f5e' }}
                  />
                </div>
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, color: '#cbd5e1', marginBottom: 14, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={hotSeatPrivacy}
                  onChange={(e) => setHotSeatPrivacy(e.target.checked)}
                />
                <span>Hide racks between turns (Pass &amp; Play Privacy Shield)</span>
              </label>
              <SeedInputRow value={seedInput} onChange={setSeedInput} style={{ marginBottom: 12, marginTop: 0 }} />
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%', padding: '12px 20px', fontSize: 15 }}
                onClick={() => {
                  setUrlParams('toy-battle', null);
                  setState(
                    createToyBattleGame({
                      terrainId: selectedTerrain,
                      specialBasesEnabled,
                      players: [
                        { name: p1Name.trim() || 'Blue Squad', isAi: false },
                        { name: p2Name.trim() || 'Red Squad', isAi: false },
                      ],
                      seed: resolveGameSeed(seedInput),
                    })
                  );
                }}
              >
                <Play size={16} /> Start 2P Match on {TERRAINS[selectedTerrain].name}
              </button>
            </div>
          )}

          {setupMode === 'lan' && (
            <div style={{ maxWidth: 680, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="tb-panel" style={{ padding: 14 }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: '#4ade80', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Radio size={14} /> ACTIVE TOY BATTLE LAN ROOMS
                </div>
                {activeRooms.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: '#94a3b8' }}>No open rooms yet — create one below!</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {activeRooms.map((r) => (
                      <div
                        key={r.roomId}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '8px 12px',
                          borderRadius: 8,
                          background: 'rgba(15,23,42,0.75)',
                          border: '1px solid rgba(148,163,184,0.2)',
                        }}
                      >
                        <div>
                          <strong style={{ color: '#fde047', marginRight: 8 }}>{r.roomId}</strong>
                          <span style={{ fontSize: 12, color: '#cbd5e1' }}>
                            {r.phase === 'lobby' ? 'Lobby' : 'In Progress'} • {r.playersSummary.join(', ')}
                          </span>
                        </div>
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => handleJoinRoom(r.roomId)}>
                          <Wifi size={13} /> Join
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="tb-panel" style={{ padding: 16 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#94a3b8', marginBottom: 4 }}>
                      YOUR DISPLAY NAME
                    </label>
                    <input
                      value={myName}
                      onChange={(e) => setMyName(e.target.value)}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 8, background: '#0f172a', color: '#f8fafc', border: '1px solid rgba(148,163,184,0.35)' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#94a3b8', marginBottom: 4 }}>
                      ROOM CODE
                    </label>
                    <input
                      value={roomCodeInput}
                      onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 8, background: '#0f172a', color: '#f8fafc', border: '1px solid rgba(148,163,184,0.35)' }}
                    />
                  </div>
                </div>
                {errorMsg && <div style={{ color: '#fca5a5', fontSize: 12.5, marginBottom: 10 }}>{errorMsg}</div>}
                <SeedInputRow value={seedInput} onChange={setSeedInput} style={{ marginBottom: 12 }} />
                <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={handleCreateLobby}>
                  <Play size={15} /> Create LAN Lobby ({sanitizeRoomCode(roomCodeInput || 'TOYS')})
                </button>
              </div>
            </div>
          )}

          {renderPlayerAidModal()}
        </div>
      </div>
    );
  }

  // === VIEW 3: LIVE OFFICIAL TOY BATTLEFIELD ===
  const terrain = TERRAINS[state.terrainId];
  const currentPlayer = state.players[state.currentPlayerIndex];
  const needsSeatClaim = Boolean(lanRoomId && controlledPlayerIndex === null);
  const canControlCurrent =
    state.winnerIndex === null &&
    !currentPlayer.isAi &&
    !needsSeatClaim &&
    (!lanRoomId || controlledPlayerIndex === state.currentPlayerIndex);

  const turnRevealKey = `${state.turn}_${state.currentPlayerIndex}`;
  const showHotSeatShield =
    hotSeatPrivacy &&
    !lanRoomId &&
    !state.players[0].isAi &&
    !state.players[1].isAi &&
    state.winnerIndex === null &&
    hotSeatRevealedTurnKey !== turnRevealKey;

  const selectedTile =
    canControlCurrent && selectedTileId
      ? currentPlayer.rack.find((t) => t.id === selectedTileId) ?? null
      : null;

  const deployTargets =
    selectedTile &&
    canControlCurrent &&
    (!state.pending || state.pending.type === 'capn_extra_deploy')
      ? new Set(getValidTargetBaseIds(state, state.currentPlayerIndex, selectedTile))
      : new Set<string>();

  const pendingBaseTargets = (() => {
    if (!canControlCurrent || !state.pending) return new Set<string>();
    switch (state.pending.type) {
      case 'jumbo_discard':
      case 'castle_retreat':
        return new Set(state.pending.validTargetBaseIds);
      case 'volcano_erupt_pick_enemy':
        return new Set(state.pending.validEnemyBaseIds);
      case 'volcano_erupt_pick_dest':
        return new Set(state.pending.validDestBaseIds);
      default:
        return new Set<string>();
    }
  })();

  const handleBaseClick = (base: BaseNodeDef) => {
    const stack = state.baseStacks[base.id] || [];

    if (canControlCurrent && state.pending) {
      if (state.pending.type === 'jumbo_discard' && pendingBaseTargets.has(base.id)) {
        mutateShared((s) => resolveJumboDiscard(s, base.id));
        return;
      }
      if (state.pending.type === 'castle_retreat' && pendingBaseTargets.has(base.id)) {
        mutateShared((s) => resolveCastleRetreat(s, base.id));
        return;
      }
      if (state.pending.type === 'volcano_erupt_pick_enemy' && pendingBaseTargets.has(base.id)) {
        mutateShared((s) => resolveVolcanoPickEnemy(s, base.id));
        return;
      }
      if (state.pending.type === 'volcano_erupt_pick_dest' && pendingBaseTargets.has(base.id)) {
        mutateShared((s) => resolveVolcanoPickDest(s, base.id));
        return;
      }
    }

    if (selectedTile && deployTargets.has(base.id)) {
      mutateShared((s) => deployTroop(s, selectedTile.id, base.id));
      setSelectedTileId(null);
      return;
    }

    // Otherwise open the Base Stack Inspector (official Page 4 rule!)
    setInspector({ kind: 'stack', base, stack });
  };

  // Render a Squad Panel (Left = Blue/Octopus [0], Right = Red/Cactus [1])
  const renderSquadColumn = (pidx: 0 | 1) => {
    const p = state.players[pidx];
    const isBlue = pidx === 0;
    const isTurn = state.currentPlayerIndex === pidx && state.winnerIndex === null;
    const isMyControlled = !lanRoomId ? !p.isAi : controlledPlayerIndex === pidx;
    const rackVisible =
      state.winnerIndex !== null ||
      (lanRoomId
        ? controlledPlayerIndex === pidx
        : p.isAi
        ? false
        : hotSeatPrivacy
        ? isTurn && !showHotSeatShield
        : true);

    const canActThisSquad = isTurn && canControlCurrent;
    const canReviveDiscard =
      canActThisSquad && state.pending?.type === 'cemetery_revive';
    const canDrawNow = canActThisSquad && !state.pending && canPlayerDraw(state, pidx);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {/* SQUAD HEADER + MEDAL TRACK */}
        <div
          className="tb-panel"
          style={{
            padding: 12,
            borderColor: isTurn
              ? '#facc15'
              : isBlue
              ? 'rgba(56, 189, 248, 0.4)'
              : 'rgba(244, 63, 94, 0.4)',
            boxShadow: isTurn ? '0 0 22px rgba(250, 204, 21, 0.25)' : undefined,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <img
                src={getTroopBackUrl(pidx)}
                alt={p.name}
                style={{ width: 32, height: 42, objectFit: 'contain' }}
              />
              <div>
                <div style={{ fontWeight: 900, fontSize: 16, color: isBlue ? '#7dd3fc' : '#fda4af' }}>
                  {p.name}
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>
                  {isBlue ? 'Bottom HQ • Octopus Clan' : 'Top HQ • Cactus Clan'}
                  {p.isAi ? ' • AI Bot' : ''}
                </div>
              </div>
            </div>
            {isTurn && (
              <span
                style={{
                  padding: '3px 9px',
                  borderRadius: 99,
                  background: '#facc15',
                  color: '#0f172a',
                  fontSize: 11,
                  fontWeight: 900,
                }}
              >
                ACTIVE TURN
              </span>
            )}
          </div>

          {/* Real Gold Medal Progress Track */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '7px 10px',
              borderRadius: 10,
              background: 'rgba(15, 23, 42, 0.72)',
              border: '1px solid rgba(250, 204, 21, 0.28)',
              marginBottom: 8,
            }}
          >
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
              {Array.from({ length: state.medalGoal }, (_, i) => (
                <img
                  key={i}
                  src={MEDAL_IMAGE_URL}
                  alt="Medal"
                  style={{
                    width: 24,
                    height: 24,
                    opacity: i < p.medals ? 1 : 0.2,
                    filter: i < p.medals ? 'drop-shadow(0 0 6px rgba(250,204,21,0.75))' : 'grayscale(1)',
                  }}
                />
              ))}
            </div>
            <strong style={{ fontSize: 14, color: '#fde047', flexShrink: 0, marginLeft: 8 }}>
              {p.medals}/{state.medalGoal}
            </strong>
          </div>

          {/* Reserve + Removed + Draw 2 Action */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 10, fontSize: 12, color: '#cbd5e1', fontWeight: 700 }}>
              <span title="Troops remaining in draw pile">Reserve: <strong style={{ color: '#f8fafc' }}>{p.reserve.length}</strong></span>
              <span title="4 troops removed face-down at match start (official rule)">Box: <strong>{p.removedCount}</strong></span>
              <span>Discard: <strong>{p.discard.length}</strong></span>
            </div>
            {canDrawNow && (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => mutateShared((s) => drawTwoTroops(s))}
              >
                Draw {Math.min(2, p.reserve.length, MAX_RACK_SIZE - p.rack.length)} Troop(s)
              </button>
            )}
          </div>
        </div>

        {/* WOODEN RACK TRAY WITH OFFICIAL TROOP TILES */}
        <div className="tb-rack-tray">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 900, color: '#fde68a', letterSpacing: '0.06em' }}>
              TROOP RACK ({p.rack.length}/{MAX_RACK_SIZE})
            </span>
            {p.pinnedTileId && (
              <span style={{ fontSize: 10.5, fontWeight: 800, color: '#fca5a5', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Lock size={11} /> 1 Pinned by Sniper
              </span>
            )}
          </div>

          {p.rack.length === 0 ? (
            <div style={{ padding: '18px 8px', textAlign: 'center', fontSize: 12.5, color: '#d6bc96' }}>
              Rack empty — draw from Reserve!
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              {p.rack.map((tile) => {
                const isPinned = p.pinnedTileId === tile.id;
                const isSel = canActThisSquad && selectedTileId === tile.id;
                const def = TROOP_DEFS[tile.kind];
                const canSelect =
                  canActThisSquad &&
                  !isPinned &&
                  (!state.pending || state.pending.type === 'capn_extra_deploy') &&
                  getValidTargetBaseIds(state, pidx, tile).length > 0;

                if (!rackVisible) {
                  return (
                    <div key={tile.id} style={{ position: 'relative' }}>
                      <img
                        src={getTroopBackUrl(pidx)}
                        alt="Hidden Troop"
                        style={{
                          width: 64,
                          height: 85,
                          objectFit: 'contain',
                          opacity: isPinned ? 0.55 : 0.95,
                          transform: isPinned ? 'rotate(90deg) scale(0.85)' : undefined,
                          filter: 'drop-shadow(0 3px 5px rgba(0,0,0,0.5))',
                        }}
                      />
                      {isPinned && (
                        <span
                          style={{
                            position: 'absolute',
                            bottom: 4,
                            left: '50%',
                            transform: 'translateX(-50%)',
                            padding: '1px 5px',
                            borderRadius: 4,
                            background: '#991b1b',
                            color: '#fef2f2',
                            fontSize: 9,
                            fontWeight: 900,
                          }}
                        >
                          PINNED
                        </span>
                      )}
                    </div>
                  );
                }

                return (
                  <div key={tile.id} style={{ position: 'relative' }}>
                    <button
                      type="button"
                      className={`tb-troop-card-btn${isSel ? ' selected' : ''}`}
                      disabled={isPinned || (canActThisSquad && !canSelect && !isMyControlled)}
                      onClick={() => {
                        if (isPinned) return;
                        if (canActThisSquad && canSelect) {
                          setSelectedTileId(isSel ? null : tile.id);
                        } else {
                          setInspector({ kind: 'troop', tile });
                        }
                      }}
                      title={
                        isPinned
                          ? 'Pinned face-down by Battlefield Sniper until end of turn!'
                          : `${def.name} (${def.badge}): ${def.shortEffect}`
                      }
                      style={{
                        opacity: isPinned ? 0.6 : canActThisSquad && !canSelect ? 0.45 : 1,
                      }}
                    >
                      <img
                        src={isPinned ? getTroopBackUrl(pidx) : getTroopImageUrl(pidx, tile.kind)}
                        alt={isPinned ? 'Pinned Troop' : def.name}
                        style={{
                          width: 78,
                          height: 104,
                          objectFit: 'contain',
                          display: 'block',
                          transform: isPinned ? 'rotate(-8deg)' : undefined,
                        }}
                      />
                    </button>

                    {isPinned ? (
                      <span
                        style={{
                          position: 'absolute',
                          bottom: 6,
                          left: '50%',
                          transform: 'translateX(-50%)',
                          padding: '2px 6px',
                          borderRadius: 5,
                          background: '#991b1b',
                          border: '1px solid #fecaca',
                          color: '#fff',
                          fontSize: 9.5,
                          fontWeight: 900,
                        }}
                      >
                        PINNED
                      </span>
                    ) : (
                      <button
                        type="button"
                        title={`Enlarge ${def.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspector({ kind: 'troop', tile });
                        }}
                        style={{
                          position: 'absolute',
                          top: 2,
                          right: 2,
                          width: 19,
                          height: 19,
                          borderRadius: '50%',
                          border: '1px solid #fde047',
                          background: 'rgba(15, 23, 42, 0.92)',
                          color: '#fde047',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: 0,
                          cursor: 'zoom-in',
                        }}
                      >
                        <Info size={11} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* DISCARD PILE (INTERACTIVE FOR CURSED CEMETERY REVIVE!) */}
        <div
          className="tb-panel"
          style={{
            padding: 10,
            borderColor: canReviveDiscard ? '#c084fc' : 'rgba(148,163,184,0.22)',
            boxShadow: canReviveDiscard ? '0 0 20px rgba(192,132,252,0.45)' : undefined,
          }}
        >
          <div style={{ fontSize: 10.5, fontWeight: 800, color: canReviveDiscard ? '#e9d5ff' : '#94a3b8', marginBottom: 6 }}>
            {canReviveDiscard
              ? 'CURSED PUMPKIN: CLICK A DISCARDED TROOP TO REVIVE!'
              : `FACE-UP DISCARD (${p.discard.length})`}
          </div>
          {p.discard.length === 0 ? (
            <div style={{ fontSize: 11.5, color: '#64748b' }}>No discarded troops yet.</div>
          ) : (
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              {p.discard.map((dt) => (
                <button
                  key={dt.id}
                  type="button"
                  onClick={() => {
                    if (canReviveDiscard) {
                      mutateShared((s) => resolveCemeteryRevive(s, dt.id));
                    } else {
                      setInspector({ kind: 'troop', tile: dt });
                    }
                  }}
                  title={
                    canReviveDiscard
                      ? `Revive ${TROOP_DEFS[dt.kind].name} back to your Rack!`
                      : `Inspect discarded ${TROOP_DEFS[dt.kind].name}`
                  }
                  style={{
                    background: 'transparent',
                    border: canReviveDiscard ? '2px solid #c084fc' : 'none',
                    borderRadius: 6,
                    padding: 1,
                    cursor: 'pointer',
                  }}
                >
                  <img
                    src={getTroopImageUrl(pidx, dt.kind)}
                    alt={TROOP_DEFS[dt.kind].name}
                    style={{ width: 42, height: 56, objectFit: 'contain', display: 'block' }}
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* BATTLE CHRONICLE LOG (rendered under Red Squad on right so both sides stay balanced!) */}
        {pidx === 1 && (
          <div className="tb-panel" style={{ padding: 10 }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, color: '#fde047', marginBottom: 6 }}>
              BATTLE CHRONICLE
            </div>
            <div style={{ maxHeight: 200, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
              {state.log.slice(0, 24).map((entry) => (
                <div
                  key={entry.id}
                  style={{
                    fontSize: 11.5,
                    lineHeight: 1.38,
                    color:
                      entry.category === 'win'
                        ? '#fde047'
                        : entry.category === 'medal'
                        ? '#facc15'
                        : entry.category === 'ability'
                        ? '#c4b5fd'
                        : entry.category === 'system'
                        ? '#86efac'
                        : '#e2e8f0',
                    fontWeight: entry.category === 'win' || entry.category === 'medal' ? 700 : 400,
                  }}
                >
                  <span style={{ color: '#64748b', marginRight: 5 }}>[T{entry.turn}]</span>
                  {entry.message}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TERRAIN SPECIAL BASE REFERENCE CARD (under Blue Squad on left!) */}
        {pidx === 0 && (
          <div className="tb-panel" style={{ padding: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 800, color: '#fde047', marginBottom: 4 }}>
              <Shield size={13} /> {terrain.name.toUpperCase()} — {terrain.specialTitle}
            </div>
            <div style={{ fontSize: 11.5, color: '#cbd5e1', lineHeight: 1.45 }}>
              {state.specialBasesEnabled
                ? terrain.specialRule
                : 'Beginner Mode active: Special Base effects are disabled for this match.'}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="tb-shell" style={{ backgroundImage: `url(${TABLE_BG_URL})` }}>
      {/* TOP BAR */}
      <header className="tb-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="font-display" style={{ fontSize: 17, fontWeight: 900, color: '#fde047', letterSpacing: '0.05em' }}>
            TOY BATTLE
          </span>
          <span
            style={{
              padding: '3px 9px',
              borderRadius: 99,
              background: 'rgba(250, 204, 21, 0.16)',
              border: '1px solid rgba(250, 204, 21, 0.45)',
              fontSize: 11.5,
              fontWeight: 800,
              color: '#fef08a',
            }}
          >
            {terrain.name} • Goal: {state.medalGoal} Medals • Turn {state.turn}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <SeedBadge seed={state.seed} />
          <GameMenu
          theme="arcade"
          lan={
            lanRoomId
              ? {
                  roomId: lanRoomId,
                  connected: lanConnected,
                  clientsCount: lanClientsCount,
                }
              : null
          }
          infoItems={[
            {
              id: 'terrain',
              icon: <Layers size={14} />,
              label: `${terrain.name} · ${state.medalGoal} Medals to win`,
            },
          ]}
          actions={[
            {
              id: 'aid',
              label: 'Player Aid & Rules',
              icon: <HelpCircle size={15} />,
              onClick: () => setShowHelp(true),
            },
            {
              id: 'rematch',
              label: 'Quick Rematch',
              icon: <RotateCcw size={15} />,
              onClick: handleRematch,
            },
          ]}
          onNewGame={handleLeaveOrReset}
          newGameLabel={lanRoomId ? 'Leave room' : 'Change terrain'}
          onBackHome={onBackHome}
        />
        </div>
      </header>

      {/* PENDING ABILITY / SPECIAL BASE ACTION BANNER */}
      {state.pending && state.winnerIndex === null && (
        <div
          style={{
            margin: '8px 14px 0',
            padding: '10px 16px',
            borderRadius: 12,
            background: 'linear-gradient(90deg, rgba(124, 58, 237, 0.92), rgba(217, 119, 6, 0.92))',
            border: '2px solid #fde047',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            boxShadow: '0 8px 22px rgba(0,0,0,0.45)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontWeight: 800, fontSize: 13.5, color: '#fff' }}>
            <Sparkles size={18} color="#fef08a" />
            <span>
              {!canControlCurrent
                ? `Waiting for ${currentPlayer.name} to resolve bonus effect...`
                : state.pending.type === 'jumbo_discard'
                ? 'Jumbo (3) Effect: Click a glowing crimson adjacent enemy Troop to knock it off its base!'
                : state.pending.type === 'capn_extra_deploy'
                ? "Cap'n (2) Effect: Select 1 extra Troop on your Rack and deploy it onto the Terrain!"
                : state.pending.type === 'castle_retreat'
                ? 'Castle Watchtower: Click one of your other glowing cyan Troops on the board to return it to your Rack!'
                : state.pending.type === 'cemetery_revive'
                ? 'Cursed Pumpkin: Click any glowing purple Troop in your Discard pile to revive it onto your Rack!'
                : state.pending.type === 'volcano_erupt_pick_enemy'
                ? 'Volcanic Eruption (Step 1/2): Click a glowing orange adjacent enemy Troop to push!'
                : 'Volcanic Eruption (Step 2/2): Click a glowing gold adjacent base to push that enemy Troop onto!'}
            </span>
          </div>
          {canControlCurrent && (
            <button
              type="button"
              className="btn btn-sm"
              style={{ background: 'rgba(15,23,42,0.85)', color: '#fde047', borderColor: '#fde047' }}
              onClick={() => mutateShared((s) => skipPendingToyAction(s))}
            >
              <SkipForward size={13} /> Skip Optional Effect
            </button>
          )}
        </div>
      )}

      {/* MAIN 3-COLUMN TABLETOP */}
      <div className="tb-workspace">
        {/* LEFT: BLUE SQUAD */}
        {renderSquadColumn(0)}

        {/* CENTER: OFFICIAL HIGH-RES ILLUSTRATED TERRAIN BOARD */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div className="tb-board-frame">
            <svg
              viewBox="0 0 600 1000"
              style={{
                height: 'min(82vh, 840px)',
                width: 'auto',
                maxWidth: '94vw',
                display: 'block',
                borderRadius: 12,
              }}
              role="img"
              aria-label={`Toy Battle — ${terrain.name}`}
            >
              {/* Official Full-Color Illustrated Board Artwork */}
              <image
                href={TERRAIN_BOARD_URLS[terrain.id]}
                x="0"
                y="0"
                width="600"
                height="1000"
                preserveAspectRatio="none"
              />

              {/* Official Region Gold Medal Coins */}
              {terrain.regions.map((reg) => {
                const claimedBy = state.claimedRegions[reg.id];
                const offsets = getMedalOffsets(reg.medals);
                return (
                  <g key={reg.id} pointerEvents="none">
                    {claimedBy === undefined ? (
                      offsets.map(([dx, dy], idx) => (
                        <image
                          key={idx}
                          href={MEDAL_IMAGE_URL}
                          x={reg.centerX + dx - 17}
                          y={reg.centerY + dy - 17}
                          width={34}
                          height={34}
                          style={{ filter: 'drop-shadow(0 3px 5px rgba(0,0,0,0.65))' }}
                        />
                      ))
                    ) : (
                      <g transform={`translate(${reg.centerX}, ${reg.centerY})`}>
                        <rect
                          x="-24"
                          y="-12"
                          width="48"
                          height="24"
                          rx="12"
                          fill={claimedBy === 0 ? 'rgba(2, 132, 199, 0.92)' : 'rgba(225, 29, 72, 0.92)'}
                          stroke="#fef08a"
                          strokeWidth="2"
                        />
                        <text
                          x="0"
                          y="4.5"
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="11.5"
                          fontWeight="900"
                        >
                          ★{reg.medals} ✓
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Interactive Bases, Legal Target Highlights & Official Illustrated Troop Tiles */}
              {terrain.bases.map((base) => {
                const stack = state.baseStacks[base.id] || [];
                const top = getTopTile(state, base.id);
                const isDeployTarget = deployTargets.has(base.id);
                const isPendingTarget = pendingBaseTargets.has(base.id);
                const isClickable = isDeployTarget || isPendingTarget || stack.length > 0 || Boolean(base.special);
                const justPlaced = state.lastPlayedBaseId === base.id;

                const ringColor = isPendingTarget
                  ? state.pending?.type === 'castle_retreat'
                    ? '#38bdf8'
                    : state.pending?.type === 'volcano_erupt_pick_enemy'
                    ? '#fb923c'
                    : state.pending?.type === 'volcano_erupt_pick_dest'
                    ? '#facc15'
                    : '#f43f5e'
                  : isDeployTarget
                  ? base.hqOwner !== undefined
                    ? '#ef4444'
                    : '#facc15'
                  : null;

                return (
                  <g
                    key={base.id}
                    transform={`translate(${base.x}, ${base.y})`}
                    style={{ cursor: isClickable ? 'pointer' : 'default' }}
                    onClick={() => handleBaseClick(base)}
                  >
                    <title>
                      {base.label}
                      {top ? ` — ${TROOP_DEFS[top.kind].name} (${TROOP_DEFS[top.kind].badge})` : ' — Empty'}
                      {stack.length > 1 ? ` [Stack ×${stack.length}]` : ''}
                    </title>

                    {/* Hit area */}
                    <circle cx="0" cy="0" r="38" fill="transparent" />

                    {/* Glowing Legal Target Ring */}
                    {ringColor && (
                      <>
                        <circle
                          cx="0"
                          cy="0"
                          r="38"
                          fill={ringColor}
                          fillOpacity="0.22"
                          stroke={ringColor}
                          strokeWidth="4.5"
                          className="tb-target-ring"
                        />
                        {!top && (
                          <circle
                            cx="0"
                            cy="0"
                            r="11"
                            fill={ringColor}
                            stroke="#0f172a"
                            strokeWidth="2"
                          />
                        )}
                      </>
                    )}

                    {/* Official Illustrated Troop Tile */}
                    {top && (
                      <g className={justPlaced ? 'tb-tile-just-placed' : undefined}>
                        <image
                          href={getTroopImageUrl(top.ownerIndex, top.kind)}
                          x="-38"
                          y="-51"
                          width="76"
                          height="102"
                          style={{ filter: 'drop-shadow(0 5px 7px rgba(0,0,0,0.65))' }}
                        />
                        {stack.length > 1 && (
                          <g transform="translate(26, -34)">
                            <circle cx="0" cy="0" r="13" fill="#0f172a" stroke="#facc15" strokeWidth="2" />
                            <text x="0" y="4.5" textAnchor="middle" fill="#fde047" fontSize="12" fontWeight="900">
                              ×{stack.length}
                            </text>
                          </g>
                        )}
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* RIGHT: RED SQUAD */}
        {renderSquadColumn(1)}
      </div>

      {/* HOT-SEAT PASS & PLAY PRIVACY SHIELD */}
      {showHotSeatShield && (
        <div className="modal-backdrop" style={{ zIndex: 130 }}>
          <div className="tb-panel" style={{ width: '92%', maxWidth: 420, padding: 24, textAlign: 'center', borderColor: '#facc15' }}>
            <EyeOff size={34} color="#fde047" style={{ marginBottom: 8 }} />
            <h2 className="font-display" style={{ margin: '0 0 8px', color: '#fde047' }}>
              Pass Device to {currentPlayer.name}
            </h2>
            <p style={{ margin: '0 0 16px', fontSize: 13.5, color: '#cbd5e1' }}>
              Click below when ready to reveal your hidden Troop Rack.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setHotSeatRevealedTurnKey(turnRevealKey)}
            >
              <Eye size={15} /> Reveal {currentPlayer.name}&apos;s Rack
            </button>
          </div>
        </div>
      )}

      {/* LAN SEAT CLAIM MODAL */}
      {needsSeatClaim && (
        <div className="modal-backdrop" style={{ zIndex: 132 }}>
          <div className="tb-panel" style={{ width: '92%', maxWidth: 420, padding: 20, borderColor: '#38bdf8' }}>
            <h2 className="font-display" style={{ margin: '0 0 10px', color: '#fde047' }}>
              Claim Your Squad Seat
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {state.players.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="btn btn-primary"
                  onClick={async () => {
                    if (!lanRoomId) return;
                    const res = await claimSeatInGame<ToyBattleState>(lanRoomId, clientId, p.id, true);
                    if (res.data) applyRoomSnapshot(res.data);
                  }}
                >
                  Command {p.name} ({p.medals}/{state.medalGoal} Medals)
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* VICTORY MODAL */}
      {state.winnerIndex !== null && (
        <div className="modal-backdrop" style={{ zIndex: 136 }}>
          <div
            className="tb-panel"
            style={{ width: '92%', maxWidth: 500, padding: 24, textAlign: 'center', borderColor: '#facc15' }}
          >
            <img
              src={MEDAL_IMAGE_URL}
              alt="Victory Medal"
              style={{ width: 64, height: 64, marginBottom: 8, filter: 'drop-shadow(0 0 16px rgba(250,204,21,0.85))' }}
            />
            <h2 className="font-display" style={{ margin: '0 0 8px', fontSize: 28, color: '#fde047' }}>
              {state.winnerIndex === 'draw'
                ? 'Battle Drawn!'
                : `${state.players[state.winnerIndex].name} Wins!`}
            </h2>
            <p style={{ margin: '0 0 18px', fontSize: 14, color: '#e2e8f0', lineHeight: 1.5 }}>
              {state.winReason}
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
              <button type="button" className="btn btn-primary" onClick={handleRematch}>
                <RotateCcw size={15} /> Play Again
              </button>
              <button type="button" className="btn" onClick={handleLeaveOrReset}>
                <Layers size={15} /> Switch Terrain
              </button>
              <button type="button" className="btn" onClick={onBackHome}>
                Back to Hub
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ENLARGED TROOP / STACK INSPECTOR & OFFICIAL PLAYER AID MODALS */}
      {renderInspectorModal()}
      {renderPlayerAidModal()}
    </div>
  );
};
