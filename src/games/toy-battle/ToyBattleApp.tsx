import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  HelpCircle,
  Info,
  Keyboard,
  Layers,
  Link2,
  Lock,
  LogOut,
  Map as MapIcon,
  Play,
  Plus,
  Radio,
  RotateCcw,
  ScrollText,
  Shield,
  SkipForward,
  Sparkles,
  Swords,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { copyTextToClipboard } from '../../hub/clipboard';
import { buildRoomInviteUrl } from '../../hub/lanNetwork';
import { CardHandFan } from '../../hub/CardHandFan';
import {
  CombatCutsceneModal,
  HotkeysGuideModal,
  type HotkeySpec,
} from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsTouch } from '../../hub/useViewport';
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
import { generateCryptoSeed, resolveGameSeed } from '../../hub/random';
import { SeedInputRow } from '../../hub/SeedControls';
import { useRoomMoves } from '../../hub/useRoomMoves';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import {
  getTroopBackUrl,
  getTroopImageUrl,
  HQ_STAR_BLUE_URL,
  HQ_STAR_RED_URL,
  MEDAL_IMAGE_URL,
  TABLE_BG_URL,
  TILE_RACK_WOOD_URL,
  TERRAIN_BOARD_URLS,
} from './assets';
import { TERRAIN_LIST, TERRAINS, TROOP_DEFS } from './data';
import { ToyBattleBoard } from './ToyBattleBoard';
import {
  TERRAIN_SHORT_TAGS,
  ToyBattleHelpCard,
  ToyHelpContext,
} from './ToyBattleHelpCard';
import {
  canPlayerDraw,
  createToyBattleGame,
  deployTroop,
  drawTwoTroops,
  getConnectedTargetableBaseIds,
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
import { BaseNodeDef, TerrainId, ToyBattleState, TroopTile } from './types';

interface ToyBattleAppProps {
  initialRoomCode: string | null;
  onBackHome: () => void;
}

const TOY_BATTLE_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Preparing Wooden Table & Terrain Map…', delayMs: 0 },
  { id: 'hud', label: 'Setting Medal Track, Terrain Intel & Opponent Squad…', delayMs: 320 },
  { id: 'bases', label: 'Deploying HQ Bases & Terrain Board…', delayMs: 780 },
  { id: 'rack', label: 'Filling Reserve Bag & Opening Toy Rack…', delayMs: 1420 },
];

function isValidTerrainId(val: unknown): val is TerrainId {
  return (
    typeof val === 'string' && Object.prototype.hasOwnProperty.call(TERRAINS, val)
  );
}

const TOY_BATTLE_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '8'], label: 'Select / deselect Troop Tile in your rack' },
  { keys: ['D'], label: 'Draw 2 Troops from Supply (when legal)' },
  { keys: ['P'], label: 'Peek Board during Troop Clash cutscene' },
  { keys: ['L'], label: 'Toggle Battle Chronicle log' },
  { keys: ['G'], label: 'Open Troop & Rules Guide' },
  { keys: ['C'], label: 'Toggle Combat Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Deselect troop or close modals & drawers' },
];

interface ToyClashEvent {
  id: number;
  kind: 'capture' | 'hq' | 'region';
  baseName: string;
  attacker: TroopTile;
  defender: TroopTile | null;
  attackerPlayerName: string;
  defenderPlayerName: string;
  medalsClaimed: number;
  regionNames: string[];
  summary: string;
}

interface BoardSnap {
  turn: number;
  lastPlayedBaseId: string | null;
  topOwners: Record<string, 0 | 1 | null>;
  topTiles: Record<string, TroopTile | null>;
  stackSizes: Record<string, number>;
  claimedKeys: string[];
}

function snapshotBoard(state: ToyBattleState): BoardSnap {
  const topOwners: Record<string, 0 | 1 | null> = {};
  const topTiles: Record<string, TroopTile | null> = {};
  const stackSizes: Record<string, number> = {};
  for (const [bid, stack] of Object.entries(state.baseStacks)) {
    const top = stack.length > 0 ? stack[stack.length - 1] : null;
    topOwners[bid] = top ? top.ownerIndex : null;
    topTiles[bid] = top;
    stackSizes[bid] = stack.length;
  }
  return {
    turn: state.turn,
    lastPlayedBaseId: state.lastPlayedBaseId ?? null,
    topOwners,
    topTiles,
    stackSizes,
    claimedKeys: Object.keys(state.claimedRegions),
  };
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
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('toy-battle');
  // Touch screens have no keyboard, so prompts drop their [D] hotkey hints.
  const isTouch = useIsTouch();
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [clashEvent, setClashEvent] = useState<ToyClashEvent | null>(null);
  const [clashPeek, setClashPeek] = useState(false);
  const clashSeqRef = useRef(0);
  const [lanRoomId, setLanRoomId] = useState<string | null>(null);
  const [lanPhase, setLanPhase] = useState<'lobby' | 'playing' | null>(null);
  const [lobbyState, setLobbyState] = useState<LobbyState | null>(null);
  const [seatOwners, setSeatOwners] = useState<Record<string, string>>({});
  const [lanConnected, setLanConnected] = useState<boolean>(false);
  const [lanClientsCount, setLanClientsCount] = useState<number>(1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [linkCopyState, setLinkCopyState] = useState<'copied' | 'failed' | null>(null);

  // Help card, drawers & overlays
  const [helpContext, setHelpContext] = useState<ToyHelpContext | null>(null);
  const [showLogDrawer, setShowLogDrawer] = useState(false);
  const [discardViewerPlayer, setDiscardViewerPlayer] = useState<0 | 1 | null>(
    null
  );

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
  const [hotSeatRevealedTurnKey, setHotSeatRevealedTurnKey] =
    useState<string>('');

  // Animated feedback states (deploy pop, capture burst, medal region claim)
  const prevBoardSnapRef = useRef<BoardSnap | null>(null);
  const [recentDeployBaseId, setRecentDeployBaseId] = useState<string | null>(
    null
  );
  const [recentCaptureBaseId, setRecentCaptureBaseId] = useState<string | null>(
    null
  );
  const [recentClaimedRegionIds, setRecentClaimedRegionIds] = useState<
    string[]
  >([]);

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

  // Staged tabletop setup animation: board -> hud -> bases -> rack
  const setupAnim = useSetupChoreography({
    matchKey: state ? `${state.seed}-${setupRunSeq}` : null,
    waves: TOY_BATTLE_SETUP_WAVES,
    enabled: Boolean(state && state.turn === 1 && state.winnerIndex === null),
    settleDurationMs: 560,
  });

  // Derived gameplay flags (computed before effects so keyboard shortcuts stay clean)
  const needsSeatClaim = Boolean(
    state && lanRoomId && controlledPlayerIndex === null
  );
  const canControlCurrent = Boolean(
    state &&
      !setupAnim.isAnimating &&
      state.winnerIndex === null &&
      !state.players[state.currentPlayerIndex].isAi &&
      !needsSeatClaim &&
      (!lanRoomId || controlledPlayerIndex === state.currentPlayerIndex)
  );
  const canDrawNow = Boolean(
    state &&
      canControlCurrent &&
      !state.pending &&
      canPlayerDraw(state, state.currentPlayerIndex)
  );

  // Detect threatened HQs (connected supply line reaching enemy HQ)
  const threatenedHqIds = useMemo<Set<string>>(() => {
    const out = new Set<string>();
    if (!state || state.winnerIndex !== null) return out;
    const blueReach = getConnectedTargetableBaseIds(state, 0);
    for (const hq of state.players[1].hqBaseIds) {
      if (blueReach.has(hq)) out.add(hq);
    }
    const redReach = getConnectedTargetableBaseIds(state, 1);
    for (const hq of state.players[0].hqBaseIds) {
      if (redReach.has(hq)) out.add(hq);
    }
    return out;
  }, [state]);

  // Keyboard shortcuts: Escape/Space skips setup animation; Escape deselects / closes modals; D draws when legal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isTyping = isTypingInInput(e);

      if (
        setupAnim.isAnimating &&
        !isTyping &&
        (e.key === 'Escape' || e.key === ' ')
      ) {
        e.preventDefault();
        setupAnim.skip();
        return;
      }

      if (e.key === 'Escape') {
        if (helpContext) {
          setHelpContext(null);
          return;
        }
        if (discardViewerPlayer !== null) {
          setDiscardViewerPlayer(null);
          return;
        }
        if (showLogDrawer) {
          setShowLogDrawer(false);
          return;
        }
        if (selectedTileId) {
          setSelectedTileId(null);
        }
        return;
      }

      if (
        !isTyping &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !clashEvent &&
        !showHotkeys
      ) {
        const k = e.key.toLowerCase();
        if (e.key === '?' || k === '/') {
          e.preventDefault();
          setShowHotkeys(true);
          return;
        }
        if (k === 'c') {
          e.preventDefault();
          toggleCutscenes();
          return;
        }
        if (k === 'l' && state) {
          e.preventDefault();
          setShowLogDrawer((v) => !v);
          return;
        }
        if (k === 'g' && state) {
          e.preventDefault();
          setHelpContext((cur) =>
            cur ? null : { mode: 'guide', tab: 'troops', terrainId: state.terrainId }
          );
          return;
        }
        if (
          k === 'd' &&
          !helpContext &&
          discardViewerPlayer === null &&
          canDrawNow
        ) {
          e.preventDefault();
          setSelectedTileId(null);
          mutateShared((s) => drawTwoTroops(s));
          return;
        }
        if (
          /^[1-8]$/.test(k) &&
          state &&
          canControlCurrent &&
          !state.pending &&
          !helpContext &&
          discardViewerPlayer === null
        ) {
          const rack = state.players[state.currentPlayerIndex].rack;
          const tile = rack[Number(k) - 1];
          if (tile) {
            e.preventDefault();
            setSelectedTileId((cur) => (cur === tile.id ? null : tile.id));
          }
          return;
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [
    state,
    helpContext,
    discardViewerPlayer,
    showLogDrawer,
    selectedTileId,
    canControlCurrent,
    canDrawNow,
    clashEvent,
    showHotkeys,
    toggleCutscenes,
    mutateShared,
    setupAnim.isAnimating,
    setupAnim.skip,
  ]);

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
        const res = await joinLanLobby<ToyBattleState>(
          initialRoomCode,
          clientId
        );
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

  // Animated visual feedback when a troop deploys, captures a base, or claims a Medal Region
  useEffect(() => {
    if (!state) {
      prevBoardSnapRef.current = null;
      setRecentDeployBaseId(null);
      setRecentCaptureBaseId(null);
      setRecentClaimedRegionIds([]);
      return;
    }
    const prev = prevBoardSnapRef.current;
    const next = snapshotBoard(state);
    prevBoardSnapRef.current = next;

    if (!prev) return;

    const playedId = state.lastPlayedBaseId ?? null;
    const prevStackSize = playedId ? (prev.stackSizes[playedId] ?? 0) : 0;
    const nextStackSize = playedId ? (next.stackSizes[playedId] ?? 0) : 0;
    const stackGrewAtPlayed = playedId !== null && nextStackSize > prevStackSize;
    const deployedChanged =
      playedId !== null &&
      stackGrewAtPlayed &&
      (playedId !== prev.lastPlayedBaseId ||
        next.turn !== prev.turn ||
        next.topOwners[playedId] !== prev.topOwners[playedId]);

    const prevOwnerAtPlayed = playedId ? prev.topOwners[playedId] : null;
    const newOwnerAtPlayed = playedId ? next.topOwners[playedId] : null;
    const terrain = TERRAINS[state.terrainId];
    const playedBase = playedId
      ? terrain.bases.find((b) => b.id === playedId)
      : null;

    const wasCapture =
      deployedChanged &&
      stackGrewAtPlayed &&
      playedId !== null &&
      newOwnerAtPlayed !== null &&
      ((prevOwnerAtPlayed !== null && prevOwnerAtPlayed !== newOwnerAtPlayed) ||
        (playedBase?.hqOwner !== undefined &&
          playedBase.hqOwner !== newOwnerAtPlayed));

    const prevClaimedSet = new Set(prev.claimedKeys);
    const newlyClaimed = next.claimedKeys.filter((k) => !prevClaimedSet.has(k));

    if (!deployedChanged && newlyClaimed.length === 0) return;

    if (deployedChanged) setRecentDeployBaseId(playedId);
    if (wasCapture) setRecentCaptureBaseId(playedId);
    if (newlyClaimed.length > 0) setRecentClaimedRegionIds(newlyClaimed);

    // Emit Clash / HQ / Medal Region Cutscene when Cutscenes are ON
    if (cutscenesEnabled && (wasCapture || newlyClaimed.length > 0) && playedId && next.topTiles[playedId]) {
      const atkTile = next.topTiles[playedId]!;
      const defTile = prev.topTiles[playedId] ?? null;
      const isHqCapture = Boolean(
        playedBase?.hqOwner !== undefined && playedBase.hqOwner !== atkTile.ownerIndex
      );
      const claimedRegions = newlyClaimed
        .map((rk) => terrain.regions.find((r) => r.id === rk))
        .filter((r): r is NonNullable<typeof r> => Boolean(r));
      const medalsClaimed = claimedRegions.reduce((sum, r) => sum + r.medals, 0);
      const kind: ToyClashEvent['kind'] = isHqCapture
        ? 'hq'
        : wasCapture
        ? 'capture'
        : 'region';
      const atkName = state.players[atkTile.ownerIndex].name;
      const defIdx = defTile ? defTile.ownerIndex : atkTile.ownerIndex === 0 ? 1 : 0;
      const defName = state.players[defIdx].name;
      const baseLabel = playedBase?.label ?? playedId;

      clashSeqRef.current += 1;
      setClashEvent({
        id: clashSeqRef.current,
        kind,
        baseName: baseLabel,
        attacker: atkTile,
        defender: defTile && defTile.ownerIndex !== atkTile.ownerIndex ? defTile : null,
        attackerPlayerName: atkName,
        defenderPlayerName: defName,
        medalsClaimed,
        regionNames: claimedRegions.map((r) => `${r.name} (+${r.medals})`),
        summary:
          kind === 'hq'
            ? `${atkName}'s ${TROOP_DEFS[atkTile.kind].name} storms ${defName}'s HQ at ${baseLabel}!`
            : kind === 'capture' && defTile
            ? `${TROOP_DEFS[atkTile.kind].name} (Str ${TROOP_DEFS[atkTile.kind].badge}) overtakes ${TROOP_DEFS[defTile.kind].name} (Str ${TROOP_DEFS[defTile.kind].badge}) at ${baseLabel}!`
            : `${atkName} locks down ${claimedRegions.map((r) => r.name).join(' & ')} for +${medalsClaimed} Medal${medalsClaimed === 1 ? '' : 's'}!`,
      });
      setClashPeek(false);
    }

    const timer = window.setTimeout(() => {
      setRecentDeployBaseId(null);
      setRecentCaptureBaseId(null);
      setRecentClaimedRegionIds([]);
    }, 950);

    return () => window.clearTimeout(timer);
  }, [state, cutscenesEnabled]);

  useEffect(() => {
    if (!cutscenesEnabled) {
      setClashEvent(null);
      setClashPeek(false);
    }
  }, [cutscenesEnabled]);

  // Automatic AI Bot turns in Solo vs AI mode (host-guarded if ever in LAN, paused while setup waves or clash cutscene animate)
  useEffect(() => {
    if (!state || state.winnerIndex !== null || setupAnim.isAnimating || clashEvent) return;
    if (lanRoomId && lobbyState?.hostClientId !== clientId) return;
    const curr = state.players[state.currentPlayerIndex];
    if (!curr.isAi) return;
    const t = window.setTimeout(() => {
      mutateShared((s) => takeAiTurn(s));
    }, 680);
    return () => window.clearTimeout(t);
  }, [
    state,
    lanRoomId,
    lobbyState?.hostClientId,
    clientId,
    mutateShared,
    setupAnim.isAnimating,
    clashEvent,
  ]);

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
      {
        terrainId: selectedTerrain,
        specialBasesEnabled,
        seed: resolveGameSeed(seedInput),
      }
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

  const handleUpdateLobbyMe = async (patch: {
    name?: string;
    ready?: boolean;
  }) => {
    if (!lanRoomId) return;
    const res = await updateLobbyMember<ToyBattleState>(
      lanRoomId,
      clientId,
      patch
    );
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
      patch.specialBasesEnabled ??
      lobbyState?.settings?.specialBasesEnabled !== false;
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
      typeof lobbyState.settings?.seed === 'number' &&
      Number.isFinite(lobbyState.settings.seed)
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
    else if (res.data) {
      setSetupRunSeq((n) => n + 1);
      applyRoomSnapshot(res.data);
    }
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
    setHelpContext(null);
    setShowLogDrawer(false);
    setDiscardViewerPlayer(null);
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
    setSelectedTileId(null);
    setSetupRunSeq((n) => n + 1);
    mutateShared(() => fresh);
  };

  const handleCopyLink = async () => {
    const ok = await copyTextToClipboard(buildRoomInviteUrl());
    setLinkCopyState(ok ? 'copied' : 'failed');
    window.setTimeout(() => setLinkCopyState(null), 2200);
  };

  // === VISUAL TERRAIN PICKER (Setup & LAN Lobby) ===
  const renderTerrainPicker = (
    currentTid: TerrainId,
    onPick: (tid: TerrainId) => void,
    disabled = false
  ) => {
    const activeTerrain = TERRAINS[currentTid];
    return (
      <div className="tb-terrain-picker">
        <div className="tb-terrain-grid">
          {TERRAIN_LIST.map((t) => {
            const active = currentTid === t.id;
            return (
              <button
                key={t.id}
                type="button"
                disabled={disabled}
                onClick={() => onPick(t.id)}
                className={`tb-terrain-card${active ? ' is-selected' : ''}`}
                aria-pressed={active}
              >
                <div className="tb-terrain-thumb-wrap">
                  <img
                    src={TERRAIN_BOARD_URLS[t.id]}
                    alt={t.name}
                    className="tb-terrain-thumb"
                    loading="lazy"
                  />
                  <span className="tb-terrain-medal-badge">
                    <img src={MEDAL_IMAGE_URL} alt="" />
                    {t.medalGoal}
                  </span>
                  {active && (
                    <span className="tb-terrain-check" aria-hidden="true">
                      <Check size={13} strokeWidth={3} />
                    </span>
                  )}
                </div>
                <div className="tb-terrain-card-foot">
                  <div className="tb-terrain-card-name">{t.name}</div>
                  <span className="tb-terrain-tag">
                    {TERRAIN_SHORT_TAGS[t.id]}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Concise Selected Terrain Preview Strip */}
        <div className="tb-terrain-selected-strip">
          <div className="tb-terrain-strip-info">
            <Shield size={14} color="#fde047" />
            <strong>{activeTerrain.name}:</strong>
            <span>
              {activeTerrain.specialTitle} — {activeTerrain.medalGoal} Medals to
              win
            </span>
          </div>
          <button
            type="button"
            className="tb-strip-guide-btn"
            onClick={() =>
              setHelpContext({
                mode: 'guide',
                tab: 'terrains',
                terrainId: currentTid,
              })
            }
          >
            <Info size={13} /> Details
          </button>
        </div>
      </div>
    );
  };

  // === VIEW 1: LAN LOBBY ===
  if (lanRoomId && lanPhase === 'lobby' && lobbyState) {
    const me = lobbyState.members.find((m) => m.clientId === clientId) || null;
    const isHost = lobbyState.hostClientId === clientId;
    const lobbyTerrain: TerrainId = isValidTerrainId(
      lobbyState.settings?.terrainId
    )
      ? lobbyState.settings.terrainId
      : 'castle';
    const lobbySpecial = lobbyState.settings?.specialBasesEnabled !== false;
    const canStart = lobbyState.members.length === 2;

    return (
      <div
        className="tb-shell tb-setup-shell"
        style={{ backgroundImage: `url(${TABLE_BG_URL})` }}
      >
        <div className="tb-setup-container">
          <div className="tb-setup-topbar">
            <button
              type="button"
              className="tb-btn-ghost"
              onClick={handleLeaveOrReset}
            >
              <LogOut size={14} /> Leave Lobby
            </button>
            <div className="tb-lobby-room-pill">
              <Wifi size={14} color="#4ade80" />
              <strong>ROOM {lanRoomId}</strong>
              <span>
                {lobbyState.members.length}/2 Squads · {lanClientsCount} online
              </span>
            </div>
            <button
              type="button"
              className="tb-btn-ghost"
              onClick={handleCopyLink}
            >
              {linkCopyState === 'copied' ? <Check size={14} /> : <Link2 size={14} />}
              {linkCopyState === 'copied' ? 'Link Copied' : linkCopyState === 'failed' ? 'Copy failed' : 'Invite Link'}
            </button>
          </div>

          <div className="tb-setup-hero is-compact">
            <h1 className="font-display tb-hero-title">TOY BATTLE — LAN</h1>
          </div>

          {errorMsg && <div className="tb-error-banner">{errorMsg}</div>}

          <div className="tb-panel tb-setup-section">
            <div className="tb-section-head">
              <span>COMMANDERS IN LOBBY</span>
            </div>
            <div className="tb-lobby-slots">
              {[0, 1].map((slotIdx) => {
                const m = lobbyState.members[slotIdx];
                const isMe = m?.clientId === clientId;
                return (
                  <div
                    key={slotIdx}
                    className={`tb-lobby-slot ${
                      slotIdx === 0 ? 'is-blue' : 'is-red'
                    }`}
                  >
                    <img
                      src={getTroopBackUrl(slotIdx as 0 | 1)}
                      alt={slotIdx === 0 ? 'Blue Clan' : 'Red Clan'}
                      className="tb-lobby-crest"
                    />
                    <div className="tb-lobby-slot-body">
                      <div className="tb-lobby-clan-label">
                        {slotIdx === 0
                          ? 'BLUE SQUAD · OCTOPUS'
                          : 'RED SQUAD · CACTUS'}
                      </div>
                      {m ? (
                        isMe ? (
                          <input
                            className="tb-input"
                            value={m.name}
                            onChange={(e) =>
                              handleUpdateLobbyMe({ name: e.target.value })
                            }
                          />
                        ) : (
                          <div className="tb-lobby-player-name">
                            {m.name}{' '}
                            {m.clientId === lobbyState.hostClientId && (
                              <Crown size={14} color="#facc15" />
                            )}
                          </div>
                        )
                      ) : (
                        <div className="tb-lobby-waiting">
                          Waiting for opponent…
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="tb-panel tb-setup-section">
            <div className="tb-section-head">
              <span>CHOOSE BATTLEFIELD</span>
              {isHost && (
                <label className="tb-toggle-label">
                  <input
                    type="checkbox"
                    checked={lobbySpecial}
                    onChange={(e) =>
                      handleChangeLobbySettings({
                        specialBasesEnabled: e.target.checked,
                      })
                    }
                  />
                  <span>Special Base Powers</span>
                </label>
              )}
            </div>
            {renderTerrainPicker(
              lobbyTerrain,
              (tid) => handleChangeLobbySettings({ terrainId: tid }),
              !isHost
            )}
          </div>

          <div className="tb-lobby-cta-row">
            {me && (
              <button
                type="button"
                className={`tb-btn ${me.ready ? 'tb-btn-ghost' : 'tb-btn-gold'}`}
                onClick={() => handleUpdateLobbyMe({ ready: !me.ready })}
              >
                <CheckCircle2 size={15} />{' '}
                {me.ready ? 'Ready ✓' : 'Lock In Ready'}
              </button>
            )}
            {isHost && (
              <button
                type="button"
                className="tb-btn tb-btn-gold"
                disabled={!canStart}
                onClick={handleStartLobbyMatch}
              >
                <Play size={15} />{' '}
                {canStart ? 'Start Toy Battle!' : 'Need 2 Squads'}
              </button>
            )}
          </div>
        </div>
        <ToyBattleHelpCard
          context={helpContext}
          onChangeContext={setHelpContext}
        />
      </div>
    );
  }

  // === VIEW 2: VISUAL SETUP SCREEN ===
  if (!state) {
    return (
      <div
        className="tb-shell tb-setup-shell"
        style={{ backgroundImage: `url(${TABLE_BG_URL})` }}
      >
        <div className="tb-setup-container">
          <div className="tb-setup-topbar">
            <button
              type="button"
              className="tb-btn-ghost"
              onClick={onBackHome}
            >
              <ArrowLeft size={14} /> Board Game Hub
            </button>
            <button
              type="button"
              className="tb-btn-ghost is-gold"
              onClick={() =>
                setHelpContext({
                  mode: 'guide',
                  tab: 'troops',
                  terrainId: selectedTerrain,
                })
              }
            >
              <HelpCircle size={14} /> Field Guide
            </button>
          </div>

          <div className="tb-setup-hero">
            <div className="tb-hero-crest">
              <img src={getTroopImageUrl(0, 'roxy')} alt="Roxy" />
              <img src={getTroopImageUrl(0, 'kwak')} alt="Kwak" />
              <img
                src={MEDAL_IMAGE_URL}
                alt="Medal"
                className="tb-hero-medal"
              />
              <img src={getTroopImageUrl(1, 'hook')} alt="Hook" />
              <img src={getTroopImageUrl(1, 'xb42')} alt="XB-42" />
            </div>
            <h1 className="font-display tb-hero-title">TOY BATTLE</h1>
            <div className="tb-hero-badges">
              <span>9 Illustrated Terrains</span>
              <span> · </span>
              <span>Supply-Line Tactics</span>
              <span> · </span>
              <span>Capture HQ or Medal Goal</span>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="tb-mode-tabs" role="tablist" aria-label="Game Mode">
            <button
              type="button"
              role="tab"
              aria-selected={setupMode === 'ai'}
              className={`tb-mode-tab${setupMode === 'ai' ? ' is-active' : ''}`}
              onClick={() => setSetupMode('ai')}
            >
              <Bot size={15} /> Solo vs AI
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={setupMode === 'local'}
              className={`tb-mode-tab${
                setupMode === 'local' ? ' is-active' : ''
              }`}
              onClick={() => setSetupMode('local')}
            >
              <Users size={15} /> Local 2P
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={setupMode === 'lan'}
              className={`tb-mode-tab${setupMode === 'lan' ? ' is-active' : ''}`}
              onClick={() => setSetupMode('lan')}
            >
              <Wifi size={15} /> LAN Multiplayer
            </button>
          </div>

          {/* Visual 8-Terrain Picker */}
          <div className="tb-panel tb-setup-section">
            <div className="tb-section-head">
              <span>SELECT TERRAIN BOARD</span>
              <label className="tb-toggle-label">
                <input
                  type="checkbox"
                  checked={specialBasesEnabled}
                  onChange={(e) => setSpecialBasesEnabled(e.target.checked)}
                />
                <span>Special Base Powers</span>
              </label>
            </div>
            {renderTerrainPicker(selectedTerrain, setSelectedTerrain)}
          </div>

          {/* Mode Config Panel */}
          {setupMode === 'ai' && (
            <div className="tb-panel tb-setup-config">
              <div className="tb-config-grid">
                <div>
                  <label className="tb-field-label is-blue">
                    BLUE SQUAD (YOU)
                  </label>
                  <input
                    className="tb-input is-blue"
                    value={p1Name}
                    onChange={(e) => setP1Name(e.target.value)}
                  />
                </div>
                <div>
                  <label className="tb-field-label is-red">
                    RED SQUAD (AI)
                  </label>
                  <input
                    className="tb-input is-red"
                    value="Bot Commander"
                    disabled
                  />
                </div>
              </div>
              <SeedInputRow
                value={seedInput}
                onChange={setSeedInput}
                style={{ marginBottom: 12 }}
              />
              <button
                type="button"
                className="tb-btn tb-btn-gold tb-btn-full"
                onClick={() => {
                  setUrlParams('toy-battle', null);
                  setSetupRunSeq((n) => n + 1);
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
                <Play size={16} /> Deploy on {TERRAINS[selectedTerrain].name}
              </button>
            </div>
          )}

          {setupMode === 'local' && (
            <div className="tb-panel tb-setup-config">
              <div className="tb-config-grid">
                <div>
                  <label className="tb-field-label is-blue">
                    BLUE SQUAD (OCTOPUS)
                  </label>
                  <input
                    className="tb-input is-blue"
                    value={p1Name}
                    onChange={(e) => setP1Name(e.target.value)}
                  />
                </div>
                <div>
                  <label className="tb-field-label is-red">
                    RED SQUAD (CACTUS)
                  </label>
                  <input
                    className="tb-input is-red"
                    value={p2Name}
                    onChange={(e) => setP2Name(e.target.value)}
                  />
                </div>
              </div>
              <label className="tb-toggle-label tb-privacy-toggle">
                <input
                  type="checkbox"
                  checked={hotSeatPrivacy}
                  onChange={(e) => setHotSeatPrivacy(e.target.checked)}
                />
                <span>Pass &amp; Play Privacy Shield (hide racks between turns)</span>
              </label>
              <SeedInputRow
                value={seedInput}
                onChange={setSeedInput}
                style={{ marginBottom: 12, marginTop: 0 }}
              />
              <button
                type="button"
                className="tb-btn tb-btn-gold tb-btn-full"
                onClick={() => {
                  setUrlParams('toy-battle', null);
                  setSetupRunSeq((n) => n + 1);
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
                <Play size={16} /> Start 2P Match on{' '}
                {TERRAINS[selectedTerrain].name}
              </button>
            </div>
          )}

          {setupMode === 'lan' && (
            <div className="tb-lan-stack">
              <div className="tb-panel tb-setup-section">
                <div className="tb-section-head">
                  <span className="tb-lan-rooms-title">
                    <Radio size={14} /> ACTIVE LAN ROOMS
                  </span>
                </div>
                {activeRooms.length === 0 ? (
                  <div className="tb-muted-note">
                    No open Toy Battle rooms — create one below!
                  </div>
                ) : (
                  <div className="tb-room-list">
                    {activeRooms.map((r) => (
                      <div key={r.roomId} className="tb-room-row">
                        <div>
                          <strong className="tb-room-code">{r.roomId}</strong>
                          <span className="tb-room-meta">
                            {r.phase === 'lobby' ? 'Lobby' : 'Playing'} ·{' '}
                            {r.playersSummary.join(', ')}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="tb-btn tb-btn-gold tb-btn-sm"
                          onClick={() => handleJoinRoom(r.roomId)}
                        >
                          <Wifi size={13} /> Join
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="tb-panel tb-setup-config">
                <div className="tb-config-grid">
                  <div>
                    <label className="tb-field-label">DISPLAY NAME</label>
                    <input
                      className="tb-input"
                      value={myName}
                      onChange={(e) => setMyName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="tb-field-label">ROOM CODE</label>
                    <input
                      className="tb-input"
                      value={roomCodeInput}
                      onChange={(e) =>
                        setRoomCodeInput(e.target.value.toUpperCase())
                      }
                    />
                  </div>
                </div>
                {errorMsg && <div className="tb-error-inline">{errorMsg}</div>}
                <SeedInputRow
                  value={seedInput}
                  onChange={setSeedInput}
                  style={{ marginBottom: 12 }}
                />
                <button
                  type="button"
                  className="tb-btn tb-btn-gold tb-btn-full"
                  onClick={handleCreateLobby}
                >
                  <Play size={15} /> Create LAN Lobby (
                  {sanitizeRoomCode(roomCodeInput || 'TOYS')})
                </button>
              </div>
            </div>
          )}
        </div>

        <ToyBattleHelpCard
          context={helpContext}
          onChangeContext={setHelpContext}
        />
      </div>
    );
  }

  // === VIEW 3: FULL-BLEED TABLETOP STAGE ===
  const terrain = TERRAINS[state.terrainId];
  const currentPlayer = state.players[state.currentPlayerIndex];

  const turnRevealKey = `${state.turn}_${state.currentPlayerIndex}`;
  const showHotSeatShield =
    hotSeatPrivacy &&
    !lanRoomId &&
    !state.players[0].isAi &&
    !state.players[1].isAi &&
    state.winnerIndex === null &&
    hotSeatRevealedTurnKey !== turnRevealKey;

  // Which player sits in the bottom fanned dock vs upper-right opponent pod
  const dockPlayerIndex: 0 | 1 = lanRoomId
    ? controlledPlayerIndex ?? 0
    : state.players[1].isAi
    ? 0
    : state.players[0].isAi
    ? 1
    : state.currentPlayerIndex;
  const oppPlayerIndex: 0 | 1 = dockPlayerIndex === 0 ? 1 : 0;

  const dockPlayer = state.players[dockPlayerIndex];
  const oppPlayer = state.players[oppPlayerIndex];
  const isDockPlayersTurn =
    state.currentPlayerIndex === dockPlayerIndex && state.winnerIndex === null;
  const canActInDock = isDockPlayersTurn && canControlCurrent;
  const canReviveDiscard =
    canActInDock && state.pending?.type === 'cemetery_revive';
  const dockDrawCount = Math.min(
    2,
    dockPlayer.reserve.length,
    MAX_RACK_SIZE - dockPlayer.rack.length
  );
  const canDrawFromDock = canActInDock && !state.pending && canDrawNow;

  const dockRackVisible =
    state.winnerIndex !== null ||
    (lanRoomId
      ? controlledPlayerIndex === dockPlayerIndex
      : dockPlayer.isAi
      ? false
      : hotSeatPrivacy
      ? !showHotSeatShield
      : true);

  const selectedTile =
    canActInDock && selectedTileId
      ? dockPlayer.rack.find((t) => t.id === selectedTileId) ?? null
      : null;

  const deployTargets =
    selectedTile &&
    canActInDock &&
    (!state.pending || state.pending.type === 'capn_extra_deploy')
      ? new Set(getValidTargetBaseIds(state, dockPlayerIndex, selectedTile))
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
      if (
        state.pending.type === 'jumbo_discard' &&
        pendingBaseTargets.has(base.id)
      ) {
        mutateShared((s) => resolveJumboDiscard(s, base.id));
        return;
      }
      if (
        state.pending.type === 'castle_retreat' &&
        pendingBaseTargets.has(base.id)
      ) {
        mutateShared((s) => resolveCastleRetreat(s, base.id));
        return;
      }
      if (
        state.pending.type === 'volcano_erupt_pick_enemy' &&
        pendingBaseTargets.has(base.id)
      ) {
        mutateShared((s) => resolveVolcanoPickEnemy(s, base.id));
        return;
      }
      if (
        state.pending.type === 'volcano_erupt_pick_dest' &&
        pendingBaseTargets.has(base.id)
      ) {
        mutateShared((s) => resolveVolcanoPickDest(s, base.id));
        return;
      }
    }

    if (selectedTile && deployTargets.has(base.id)) {
      mutateShared((s) => deployTroop(s, selectedTile.id, base.id));
      setSelectedTileId(null);
      return;
    }

    // Open contextual Base Stack Help Card
    setHelpContext({
      mode: 'stack',
      base,
      stack,
      terrainId: state.terrainId,
      specialBasesEnabled: state.specialBasesEnabled,
    });
  };

  // HQ Threat booleans for Top Flow Bar
  const blueHqThreatened = state.players[0].hqBaseIds.some((id) =>
    threatenedHqIds.has(id)
  );
  const redHqThreatened = state.players[1].hqBaseIds.some((id) =>
    threatenedHqIds.has(id)
  );

  // Contextual Prompt Ribbon content ("what to do right now")
  const promptRibbon = (() => {
    if (state.winnerIndex !== null) {
      return {
        tone: 'win' as const,
        text:
          state.winnerIndex === 'draw'
            ? 'Battle ended in a Draw!'
            : `${state.players[state.winnerIndex].name} wins the battle!`,
      };
    }
    if (state.pending) {
      if (!canControlCurrent) {
        return {
          tone: 'wait' as const,
          text: `${currentPlayer.name} is resolving a special effect…`,
        };
      }
      switch (state.pending.type) {
        case 'jumbo_discard':
          return {
            tone: 'pending' as const,
            text: 'Jumbo (3): Click a glowing crimson adjacent enemy to knock it off its base!',
          };
        case 'capn_extra_deploy':
          return {
            tone: 'pending' as const,
            text: selectedTile
              ? `Cap’n Bonus: Click a glowing base to deploy ${
                  TROOP_DEFS[selectedTile.kind].name
                } (${TROOP_DEFS[selectedTile.kind].badge})`
              : "Cap’n (2) Bonus: Select 1 extra Troop from your rack to deploy!",
          };
        case 'castle_retreat':
          return {
            tone: 'pending' as const,
            text: 'Watchtower Retreat: Click a glowing cyan friendly Troop to recall to your rack!',
          };
        case 'cemetery_revive':
          return {
            tone: 'pending' as const,
            text: 'Cursed Pumpkin: Click a glowing purple Troop below to revive onto your rack!',
          };
        case 'volcano_erupt_pick_enemy':
          return {
            tone: 'pending' as const,
            text: 'Volcanic Eruption (1/2): Click a glowing orange enemy adjacent to the crater!',
          };
        case 'volcano_erupt_pick_dest':
          return {
            tone: 'pending' as const,
            text: 'Volcanic Eruption (2/2): Click a glowing gold adjacent base to push the enemy!',
          };
      }
    }
    if (!canControlCurrent) {
      return {
        tone: 'wait' as const,
        text: currentPlayer.isAi
          ? `${currentPlayer.name} is plotting a move…`
          : `Waiting for ${currentPlayer.name}’s move…`,
      };
    }
    if (selectedTile) {
      const def = TROOP_DEFS[selectedTile.kind];
      return {
        tone: 'selected' as const,
        text: `Deploying ${def.name} (${def.badge}) — click any glowing green/red base on the board`,
      };
    }
    return {
      tone: 'turn' as const,
      text: canDrawFromDock
        ? `Your Turn: Select a Troop to deploy on a glowing base, or Draw ${dockDrawCount} Troop${
            dockDrawCount === 1 ? '' : 's'
          }${isTouch ? '' : ' [D]'}`
        : 'Your Turn: Select a Troop from your rack & click a glowing base to deploy',
    };
  })();

  const latestLog = state.log[0] ?? null;

  return (
    <div
      className="tb-shell tb-stage-shell"
      style={{ backgroundImage: `url(${TABLE_BG_URL})` }}
    >
      <SetupStageToast setup={setupAnim} />
      {/* === 1. SLIM TOP FLOW BAR === */}
      <header className="tb-flowbar">
        <div className="tb-flow-left">
          <span className="font-display tb-brand">TOY BATTLE</span>
          <button
            type="button"
            className="tb-terrain-pill"
            onClick={() =>
              setHelpContext({
                mode: 'guide',
                tab: 'terrains',
                terrainId: state.terrainId,
              })
            }
            title="Inspect Terrain & Special Bases"
          >
            <Shield size={13} />
            <span>{terrain.name}</span>
            {!state.specialBasesEnabled && (
              <span className="tb-beginner-dot">Beginner</span>
            )}
          </button>

          <span
            className={`tb-turn-pill ${
              state.currentPlayerIndex === 0 ? 'is-blue' : 'is-red'
            }`}
          >
            <span className="tb-turn-dot" />
            <span className="tb-turn-num">T{state.turn}</span>
            <strong>{currentPlayer.name}</strong>
          </span>
        </div>

        {/* Center Medal Scoreboard with real MEDAL_IMAGE_URL coins & HQ threat */}
        <div
          className={`tb-flow-scores ${setupAnim.waveClass('hud', 'slide')}`}
          style={setupAnim.itemStyle('hud', 0, 90)}
          aria-label="Medal progress"
        >
          {[0, 1].map((idx) => {
            const p = state.players[idx as 0 | 1];
            const isBlue = idx === 0;
            const isActive =
              state.currentPlayerIndex === idx && state.winnerIndex === null;
            const threatened = isBlue ? blueHqThreatened : redHqThreatened;

            return (
              <React.Fragment key={p.id}>
                {idx === 1 && <span className="tb-vs-divider">VS</span>}
                <div
                  className={`tb-score-pill ${isBlue ? 'is-blue' : 'is-red'}${
                    isActive ? ' is-active' : ''
                  }${threatened ? ' is-threat' : ''}`}
                  title={`${p.name}: ${p.medals}/${state.medalGoal} Medals${
                    threatened ? ' — HQ THREATENED!' : ''
                  }`}
                >
                  <img
                    src={isBlue ? HQ_STAR_BLUE_URL : HQ_STAR_RED_URL}
                    alt=""
                    aria-hidden="true"
                    style={{
                      width: 18,
                      height: 18,
                      objectFit: 'contain',
                      flexShrink: 0,
                    }}
                  />
                  <span className="tb-score-name">{p.name}</span>
                  <div className="tb-score-coins">
                    {Array.from({ length: state.medalGoal }, (_, ci) => (
                      <img
                        key={ci}
                        src={MEDAL_IMAGE_URL}
                        alt=""
                        className={`tb-score-coin${
                          ci < p.medals ? ' is-earned' : ''
                        }`}
                      />
                    ))}
                  </div>
                  <strong className="tb-score-num">
                    {p.medals}/{state.medalGoal}
                  </strong>
                  {threatened && (
                    <span className="tb-hq-alert" title="Enemy supply line reaches this HQ!">
                      <AlertTriangle size={11} /> HQ!
                    </span>
                  )}
                </div>
              </React.Fragment>
            );
          })}
        </div>

        {/* Right: Unified Spirit-Island-style <GameMenu theme="arcade" /> */}
        <div className="tb-flow-right">
          <GameMenu
            theme="arcade"
            seed={state.seed}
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
              {
                id: 'special',
                icon: <Shield size={14} />,
                label: state.specialBasesEnabled
                  ? terrain.specialTitle
                  : 'Beginner Mode (Special Bases Off)',
              },
            ]}
            actions={[
              {
                id: 'cutscenes',
                label: 'Combat Cutscenes',
                icon: <Swords size={15} />,
                badge: cutscenesEnabled ? 'ON' : 'OFF',
                keepOpen: true,
                onClick: toggleCutscenes,
              },
              {
                id: 'hotkeys',
                label: 'Keyboard Hotkeys',
                icon: <Keyboard size={15} />,
                badge: '?',
                onClick: () => setShowHotkeys(true),
              },
              {
                id: 'log',
                label: showLogDrawer ? 'Hide Battle Log' : 'Battle Chronicle',
                icon: <ScrollText size={15} />,
                badge: `${state.log.length}`,
                onClick: () => setShowLogDrawer((v) => !v),
              },
              {
                id: 'troops',
                label: 'Troop & Rules Guide',
                icon: <HelpCircle size={15} />,
                onClick: () =>
                  setHelpContext({
                    mode: 'guide',
                    tab: 'troops',
                    terrainId: state.terrainId,
                  }),
              },
              {
                id: 'terrains',
                label: 'Terrain Special Bases',
                icon: <MapIcon size={15} />,
                onClick: () =>
                  setHelpContext({
                    mode: 'guide',
                    tab: 'terrains',
                    terrainId: state.terrainId,
                  }),
              },
              {
                id: 'rematch',
                label: 'Quick Rematch',
                icon: <RotateCcw size={15} />,
                onClick: handleRematch,
              },
            ]}
            onNewGame={handleLeaveOrReset}
            newGameLabel={lanRoomId ? 'Leave room' : 'New Game / Terrain'}
            onBackHome={onBackHome}
          />
        </div>
      </header>

      {/* === 2. FULL-BLEED TABLETOP CANVAS === */}
      <main className="tb-tabletop">
        {/* FLOATING CONTEXTUAL PROMPT RIBBON */}
        <div
          className={`tb-prompt-ribbon is-${promptRibbon.tone} ${setupAnim.waveClass('bases', 'slide')}`}
        >
          <div className="tb-prompt-text">
            {state.pending ? (
              <Sparkles size={15} className="tb-prompt-icon" />
            ) : (
              <span
                className={`tb-prompt-pip ${
                  state.currentPlayerIndex === 0 ? 'is-blue' : 'is-red'
                }`}
              />
            )}
            <span>{promptRibbon.text}</span>
          </div>
          {canControlCurrent && state.pending && (
            <button
              type="button"
              className="tb-ribbon-btn"
              onClick={() => mutateShared((s) => skipPendingToyAction(s))}
            >
              <SkipForward size={13} /> Skip
            </button>
          )}
          {selectedTile && (
            <button
              type="button"
              className="tb-ribbon-btn"
              onClick={() => setSelectedTileId(null)}
            >
              <X size={13} /> Cancel
            </button>
          )}
        </div>

        {/* PHONES & TABLETS: opponent's hidden hand in one line (the corner HUD pods do not fit) */}
        <div
          className={`tb-opp-strip ${oppPlayerIndex === 0 ? 'is-blue' : 'is-red'}${
            state.currentPlayerIndex === oppPlayerIndex && state.winnerIndex === null ? ' is-turn' : ''
          }`}
          role="img"
          aria-label={`${oppPlayer.name} holds ${oppPlayer.rack.length} of ${MAX_RACK_SIZE} troops, ${oppPlayer.reserve.length} left in the bag`}
        >
          <span className="tb-opp-strip-name">{oppPlayer.name}</span>
          <span className="tb-opp-strip-backs">
            {Array.from({ length: MAX_RACK_SIZE }, (_, i) => {
              const tile = oppPlayer.rack[i];
              return tile ? (
                <img
                  key={tile.id}
                  src={getTroopBackUrl(oppPlayerIndex)}
                  alt=""
                  className={oppPlayer.pinnedTileId === tile.id ? 'is-pinned' : undefined}
                />
              ) : (
                <span key={`empty-${i}`} className="tb-opp-strip-slot" />
              );
            })}
          </span>
          <span className="tb-opp-strip-count">
            <strong>{oppPlayer.rack.length}</strong>/{MAX_RACK_SIZE} in hand
          </span>
        </div>

        {/* LEFT FLOATING HUD POD: Terrain Power & Quick Battle Feed */}
        <aside
          className={`tb-corner-hud tb-corner-left ${setupAnim.waveClass('hud', 'slide')}`}
          style={setupAnim.itemStyle('hud', 1, 90)}
        >
          <button
            type="button"
            className="tb-hud-card tb-terrain-hud-btn"
            onClick={() =>
              setHelpContext({
                mode: 'guide',
                tab: 'terrains',
                terrainId: state.terrainId,
              })
            }
          >
            <div className="tb-hud-label">
              <Shield size={12} /> {TERRAIN_SHORT_TAGS[terrain.id]}
            </div>
            <div className="tb-hud-desc">
              {state.specialBasesEnabled
                ? terrain.specialRule
                : 'Beginner Mode: Special Bases disabled.'}
            </div>
          </button>

          {latestLog && (
            <button
              type="button"
              className="tb-hud-card tb-log-peek-btn"
              onClick={() => setShowLogDrawer((v) => !v)}
              title="Open full Battle Chronicle"
            >
              <div className="tb-hud-label">
                <ScrollText size={12} /> BATTLE LOG · T{latestLog.turn}
              </div>
              <div className="tb-log-peek-line">{latestLog.message}</div>
            </button>
          )}
        </aside>

        {/* RIGHT FLOATING HUD POD: Opponent Squad Intel */}
        <aside
          className={`tb-corner-hud tb-corner-right ${setupAnim.waveClass('hud', 'slide')}`}
          style={setupAnim.itemStyle('hud', 2, 90)}
        >
          <div
            className={`tb-hud-card tb-opp-card ${
              oppPlayerIndex === 0 ? 'is-blue' : 'is-red'
            }${
              state.currentPlayerIndex === oppPlayerIndex &&
              state.winnerIndex === null
                ? ' is-turn'
                : ''
            }`}
          >
            <div className="tb-opp-head">
              <img
                src={getTroopBackUrl(oppPlayerIndex)}
                alt={oppPlayer.name}
                className="tb-opp-crest"
              />
              <div className="tb-opp-meta">
                <div className="tb-opp-name">
                  {oppPlayer.name}
                  {oppPlayer.isAi && <span className="tb-ai-tag">AI</span>}
                </div>
                <div className="tb-opp-stats">
                  <span>Rack {oppPlayer.rack.length}/{MAX_RACK_SIZE}</span>
                  <span>·</span>
                  <span>Bag {oppPlayer.reserve.length}</span>
                </div>
              </div>
            </div>

            {/* Miniature opponent rack backs */}
            <div className="tb-opp-backs" aria-label={`Opponent holds ${oppPlayer.rack.length} troops`}>
              {oppPlayer.rack.length === 0 ? (
                <span className="tb-opp-empty">Rack empty</span>
              ) : (
                oppPlayer.rack.map((tile) => {
                  const pinned = oppPlayer.pinnedTileId === tile.id;
                  return (
                    <img
                      key={tile.id}
                      src={getTroopBackUrl(oppPlayerIndex)}
                      alt=""
                      className={`tb-opp-mini-back${pinned ? ' is-pinned' : ''}`}
                      title={pinned ? 'Pinned by Sniper!' : 'Hidden Troop'}
                    />
                  );
                })
              )}
            </div>

            <div className="tb-opp-foot">
              <span className="tb-box-chip" title="Removed face-down at match start">
                Box: {oppPlayer.removedCount}
              </span>
              <button
                type="button"
                className="tb-discard-chip"
                onClick={() => setDiscardViewerPlayer(oppPlayerIndex)}
                disabled={oppPlayer.discard.length === 0}
              >
                Discard ({oppPlayer.discard.length})
              </button>
            </div>
          </div>
        </aside>

        {/* CENTER HERO: ILLUSTRATED TERRAIN BOARD */}
        <div className={`tb-board-stage ${setupAnim.waveClass('bases', 'drop')}`}>
          <ToyBattleBoard
            state={state}
            deployTargets={deployTargets}
            pendingBaseTargets={pendingBaseTargets}
            threatenedHqIds={threatenedHqIds}
            recentDeployBaseId={recentDeployBaseId}
            recentCaptureBaseId={recentCaptureBaseId}
            recentClaimedRegionIds={recentClaimedRegionIds}
            onBaseClick={handleBaseClick}
          />
        </div>

        {/* CEMETERY REVIVE FLOATING PICKER (pops directly above rack when pending!) */}
        {canReviveDiscard && dockPlayer.discard.length > 0 && (
          <div className="tb-revive-tray" role="region" aria-label="Cursed Pumpkin Revive">
            <div className="tb-revive-head">
              <Sparkles size={14} color="#e9d5ff" />
              <span>CURSED PUMPKIN — CLICK A DISCARDED TROOP TO REVIVE</span>
            </div>
            <div className="tb-revive-row">
              {dockPlayer.discard.map((dt) => {
                const def = TROOP_DEFS[dt.kind];
                return (
                  <button
                    key={dt.id}
                    type="button"
                    className="tb-revive-tile-btn"
                    onClick={() =>
                      mutateShared((s) => resolveCemeteryRevive(s, dt.id))
                    }
                    title={`Revive ${def.name} (${def.badge})`}
                  >
                    <img
                      src={getTroopImageUrl(dockPlayerIndex, dt.kind)}
                      alt={def.name}
                    />
                    <span>{def.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* === 3. BOTTOM FLOATING TROOP RACK DOCK (SHARED CardHandFan) === */}
        <section
          className={`tb-bottom-dock ${
            dockPlayerIndex === 0 ? 'is-blue' : 'is-red'
          }${isDockPlayersTurn ? ' is-active-turn' : ''}`}
          aria-label={`${dockPlayer.name} Troop Rack`}
        >
          <div className="hub-hand-dock tb-dock-inner">
            {/* LEFT WING: DRAW 2 TROOPS RESERVE BAG */}
            <div
              className={`tb-dock-wing tb-wing-left ${setupAnim.waveClass('rack', 'slide')}`}
              style={setupAnim.itemStyle('rack', 0, 75)}
            >
              <button
                type="button"
                className={`tb-draw-bag-btn${canDrawFromDock ? ' is-ready' : ''}`}
                disabled={!canDrawFromDock}
                onClick={() => {
                  setSelectedTileId(null);
                  mutateShared((s) => drawTwoTroops(s));
                }}
                title={
                  canDrawFromDock
                    ? `Draw ${dockDrawCount} Troop${
                        dockDrawCount === 1 ? '' : 's'
                      } (Hotkey: D)`
                    : dockPlayer.reserve.length === 0
                    ? 'Reserve bag is empty'
                    : dockPlayer.rack.length >= MAX_RACK_SIZE
                    ? 'Rack is full (8/8)'
                    : 'Wait for your turn to draw'
                }
              >
                <div className="tb-bag-stack">
                  <img
                    src={getTroopBackUrl(dockPlayerIndex)}
                    alt=""
                    className="tb-bag-card-img"
                  />
                  <span className="tb-bag-count">{dockPlayer.reserve.length}</span>
                </div>
                <div className="tb-bag-meta">
                  <span className="tb-bag-cta">
                    <Plus size={12} /> Draw {Math.max(1, dockDrawCount)}
                  </span>
                  <span className="tb-bag-sub">
                    {canDrawFromDock ? 'Key [D]' : `Box ${dockPlayer.removedCount}`}
                  </span>
                </div>
              </button>
            </div>

            {/* CENTER: SHARED FANNED TROOP RACK (CardHandFan) */}
            <div className="tb-rack-center">
              <div className="tb-rack-label-row">
                <img
                  src={TILE_RACK_WOOD_URL}
                  alt=""
                  aria-hidden="true"
                  style={{
                    width: 24,
                    height: 16,
                    objectFit: 'contain',
                    flexShrink: 0,
                  }}
                />
                <span className="tb-rack-owner">
                  {dockPlayer.name} · RACK {dockPlayer.rack.length}/{MAX_RACK_SIZE}
                </span>
                {dockPlayer.pinnedTileId && (
                  <span className="tb-pinned-notice">
                    <Lock size={11} /> 1 Pinned
                  </span>
                )}
              </div>

              <CardHandFan<TroopTile>
                items={dockPlayer.rack}
                getKey={(tile) => tile.id}
                className="tb-hand-fan"
                maxStepDeg={3.2}
                maxHalfSpreadDeg={9.5}
                arcDepth={1.9}
                maxDropPx={16}
                mobileLayout="scroll"
                ariaLabel={`${dockPlayer.name} fanned troops`}
                getSlotClassName={() => setupAnim.waveClass('rack', 'deal')}
                getSlotStyle={(_, idx) => setupAnim.itemStyle('rack', idx, 70)}
                empty={
                  <div className="tb-rack-empty">
                    Rack empty — draw from Reserve{isTouch ? '' : ' [D]'}!
                  </div>
                }
                isSelected={(tile) =>
                  canActInDock && selectedTileId === tile.id
                }
                isPlayable={(tile) => {
                  if (!canActInDock || !dockRackVisible) return false;
                  if (dockPlayer.pinnedTileId === tile.id) return false;
                  if (
                    state.pending &&
                    state.pending.type !== 'capn_extra_deploy'
                  ) {
                    return false;
                  }
                  return (
                    getValidTargetBaseIds(state, dockPlayerIndex, tile).length >
                    0
                  );
                }}
                isDim={(tile) => {
                  if (!dockRackVisible) return false;
                  if (dockPlayer.pinnedTileId === tile.id) return true;
                  if (!canActInDock) return false;
                  if (
                    state.pending &&
                    state.pending.type !== 'capn_extra_deploy'
                  ) {
                    return true;
                  }
                  return (
                    getValidTargetBaseIds(state, dockPlayerIndex, tile)
                      .length === 0
                  );
                }}
                renderItem={(tile) => {
                  const isPinned = dockPlayer.pinnedTileId === tile.id;
                  const isSel = canActInDock && selectedTileId === tile.id;
                  const def = TROOP_DEFS[tile.kind];
                  const canSelect =
                    canActInDock &&
                    dockRackVisible &&
                    !isPinned &&
                    (!state.pending ||
                      state.pending.type === 'capn_extra_deploy') &&
                    getValidTargetBaseIds(state, dockPlayerIndex, tile).length >
                      0;

                  if (!dockRackVisible) {
                    return (
                      <div className="tb-fan-tile-wrap">
                        <img
                          src={getTroopBackUrl(dockPlayerIndex)}
                          alt="Hidden Troop"
                          className={`tb-fan-tile-img${
                            isPinned ? ' is-pinned' : ''
                          }`}
                        />
                        {isPinned && (
                          <span className="tb-tile-pinned-badge">PINNED</span>
                        )}
                      </div>
                    );
                  }

                  return (
                    <div className="tb-fan-tile-wrap">
                      <button
                        type="button"
                        className={`tb-fan-tile-btn${
                          isSel ? ' is-selected' : ''
                        }${canSelect ? ' is-playable' : ''}`}
                        disabled={isPinned}
                        onClick={() => {
                          if (isPinned) return;
                          if (canSelect) {
                            setSelectedTileId(isSel ? null : tile.id);
                          } else {
                            setHelpContext({
                              mode: 'troop',
                              kind: tile.kind,
                              ownerIndex: dockPlayerIndex,
                            });
                          }
                        }}
                        title={
                          isPinned
                            ? 'Pinned face-down by Battlefield Sniper until end of turn!'
                            : `${def.name} (${def.badge}): ${def.shortEffect}`
                        }
                      >
                        <img
                          src={
                            isPinned
                              ? getTroopBackUrl(dockPlayerIndex)
                              : getTroopImageUrl(dockPlayerIndex, tile.kind)
                          }
                          alt={isPinned ? 'Pinned Troop' : `${def.name} (${def.badge})`}
                          className={`tb-fan-tile-img${
                            isPinned ? ' is-pinned' : ''
                          }`}
                        />
                      </button>

                      {isPinned ? (
                        <span className="tb-tile-pinned-badge">PINNED</span>
                      ) : (
                        <button
                          type="button"
                          className="tb-tile-info-btn"
                          aria-label={`Inspect ${def.name}`}
                          title={`Inspect ${def.name} (${def.badge})`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setHelpContext({
                              mode: 'troop',
                              kind: tile.kind,
                              ownerIndex: dockPlayerIndex,
                            });
                          }}
                        >
                          <Info size={11} />
                        </button>
                      )}
                    </div>
                  );
                }}
              />
            </div>

            {/* RIGHT WING: DISCARD PILE */}
            <div
              className={`tb-dock-wing tb-wing-right ${setupAnim.waveClass('rack', 'slide')}`}
              style={setupAnim.itemStyle('rack', 1, 75)}
            >
              <button
                type="button"
                className={`tb-discard-pile-btn${
                  canReviveDiscard ? ' is-revive' : ''
                }`}
                onClick={() => setDiscardViewerPlayer(dockPlayerIndex)}
                title={`View ${dockPlayer.name}’s Discard Pile (${dockPlayer.discard.length})`}
              >
                <div className="tb-discard-preview">
                  {dockPlayer.discard.length > 0 ? (
                    <img
                      src={getTroopImageUrl(
                        dockPlayerIndex,
                        dockPlayer.discard[dockPlayer.discard.length - 1].kind
                      )}
                      alt="Top discarded troop"
                      className="tb-bag-card-img"
                    />
                  ) : (
                    <div className="tb-discard-empty-slot">0</div>
                  )}
                  <span className="tb-bag-count">
                    {dockPlayer.discard.length}
                  </span>
                </div>
                <div className="tb-bag-meta">
                  <span className="tb-bag-cta">Discard</span>
                  <span className="tb-bag-sub">
                    {canReviveDiscard ? 'Revive!' : 'Face-up'}
                  </span>
                </div>
              </button>
            </div>
          </div>
        </section>

        {/* COLLAPSIBLE BATTLE CHRONICLE DRAWER */}
        {showLogDrawer && (
          <aside
            className="tb-log-drawer"
            role="dialog"
            aria-modal="false"
            aria-label="Battle Chronicle"
          >
            <div className="tb-drawer-head">
              <div className="tb-drawer-title">
                <ScrollText size={15} color="#fde047" />
                <span>BATTLE CHRONICLE</span>
              </div>
              <button
                type="button"
                className="tb-icon-close"
                onClick={() => setShowLogDrawer(false)}
                aria-label="Close battle log"
              >
                <X size={15} />
              </button>
            </div>
            <div className="tb-drawer-list">
              {state.log.map((entry) => (
                <div
                  key={entry.id}
                  className={`tb-log-entry is-${entry.category}`}
                >
                  <span className="tb-log-turn">T{entry.turn}</span>
                  <span>{entry.message}</span>
                </div>
              ))}
            </div>
          </aside>
        )}
      </main>

      {/* DISCARD PILE INSPECTOR MODAL */}
      {discardViewerPlayer !== null && (
        <div
          className="tb-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Face-Up Discard Pile"
          onClick={() => setDiscardViewerPlayer(null)}
        >
          <div
            className="tb-help-card tb-discard-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="tb-help-header">
              <div className="tb-help-title-row">
                <span
                  className={`tb-faction-chip ${
                    discardViewerPlayer === 0 ? 'is-blue' : 'is-red'
                  }`}
                >
                  {state.players[discardViewerPlayer].name}
                </span>
                <h3 className="font-display tb-help-h3-sm">
                  Face-Up Discard ({state.players[discardViewerPlayer].discard.length})
                </h3>
              </div>
              <button
                type="button"
                className="tb-icon-close"
                onClick={() => setDiscardViewerPlayer(null)}
                aria-label="Close discard pile"
              >
                <X size={16} />
              </button>
            </div>
            {state.players[discardViewerPlayer].discard.length === 0 ? (
              <div className="tb-empty-stack">No discarded troops yet.</div>
            ) : (
              <div className="tb-stack-row">
                {state.players[discardViewerPlayer].discard.map((dt) => {
                  const def = TROOP_DEFS[dt.kind];
                  const reviveHere =
                    canReviveDiscard && discardViewerPlayer === dockPlayerIndex;
                  return (
                    <button
                      key={dt.id}
                      type="button"
                      className={`tb-stack-card${reviveHere ? ' is-top' : ''}`}
                      onClick={() => {
                        if (reviveHere) {
                          mutateShared((s) => resolveCemeteryRevive(s, dt.id));
                          setDiscardViewerPlayer(null);
                        } else {
                          setDiscardViewerPlayer(null);
                          setHelpContext({
                            mode: 'troop',
                            kind: dt.kind,
                            ownerIndex: discardViewerPlayer,
                          });
                        }
                      }}
                    >
                      <img
                        src={getTroopImageUrl(discardViewerPlayer, dt.kind)}
                        alt={def.name}
                        className="tb-stack-art"
                      />
                      <strong>
                        {def.name} ({def.badge})
                      </strong>
                      <span className="tb-stack-short">
                        {reviveHere ? 'Click to Revive!' : def.shortEffect}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* HOT-SEAT PASS & PLAY PRIVACY SHIELD */}
      {showHotSeatShield && (
        <div
          className="tb-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Pass Device Privacy Shield"
        >
          <div className="tb-help-card tb-center-modal">
            <EyeOff size={34} color="#fde047" />
            <h2 className="font-display tb-help-h2">
              Pass Device to {currentPlayer.name}
            </h2>
            <p className="tb-modal-sub">
              Click below when ready to reveal your hidden Troop Rack.
            </p>
            <button
              type="button"
              className="tb-btn tb-btn-gold"
              onClick={() => setHotSeatRevealedTurnKey(turnRevealKey)}
            >
              <Eye size={15} /> Reveal {currentPlayer.name}&apos;s Rack
            </button>
          </div>
        </div>
      )}

      {/* LAN SEAT CLAIM MODAL */}
      {needsSeatClaim && (
        <div
          className="tb-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Claim Your Squad Seat"
        >
          <div className="tb-help-card tb-center-modal">
            <h2 className="font-display tb-help-h2">Claim Your Squad Seat</h2>
            <div className="tb-seat-buttons">
              {state.players.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="tb-btn tb-btn-gold tb-btn-full"
                  onClick={async () => {
                    if (!lanRoomId) return;
                    const res = await claimSeatInGame<ToyBattleState>(
                      lanRoomId,
                      clientId,
                      p.id,
                      true
                    );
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
        <div
          className="tb-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Match Victory"
        >
          <div className="tb-help-card tb-center-modal tb-victory-modal">
            <img
              src={MEDAL_IMAGE_URL}
              alt="Victory Medal"
              className="tb-victory-medal"
            />
            <h2 className="font-display tb-victory-title">
              {state.winnerIndex === 'draw'
                ? 'Battle Drawn!'
                : `${state.players[state.winnerIndex].name} Wins!`}
            </h2>
            <p className="tb-modal-sub">{state.winReason}</p>
            <div className="tb-victory-actions">
              <button
                type="button"
                className="tb-btn tb-btn-gold"
                onClick={handleRematch}
              >
                <RotateCcw size={15} /> Play Again
              </button>
              <button
                type="button"
                className="tb-btn tb-btn-ghost"
                onClick={handleLeaveOrReset}
              >
                <Layers size={15} /> Switch Terrain
              </button>
              <button
                type="button"
                className="tb-btn tb-btn-ghost"
                onClick={onBackHome}
              >
                Back to Hub
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TROOP CLASH / HQ / MEDAL REGION CUTSCENE POP-UP */}
      {clashEvent && cutscenesEnabled && state.winnerIndex === null && (
        <CombatCutsceneModal
          kicker={
            clashEvent.kind === 'hq'
              ? 'HEADQUARTERS ASSAULT'
              : clashEvent.kind === 'capture'
              ? 'TOY TROOP CLASH & CAPTURE'
              : 'MEDAL REGION SURROUNDED'
          }
          title={
            clashEvent.kind === 'hq'
              ? `${clashEvent.attackerPlayerName} Seizes HQ!`
              : clashEvent.kind === 'capture'
              ? `Clash at ${clashEvent.baseName}`
              : `Medal Region Claimed (+${clashEvent.medalsClaimed})`
          }
          subtitle={clashEvent.summary}
          accentColor={clashEvent.attacker.ownerIndex === 0 ? '#38bdf8' : '#fb7185'}
          peekBoard={clashPeek}
          onTogglePeek={() => setClashPeek((v) => !v)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={() => {
            setClashEvent(null);
            setClashPeek(false);
          }}
          leftSide={{
            roleLabel: `${clashEvent.attackerPlayerName} DEPLOYED`,
            name: TROOP_DEFS[clashEvent.attacker.kind].name,
            sublabel: TROOP_DEFS[clashEvent.attacker.kind].shortEffect,
            accentColor: clashEvent.attacker.ownerIndex === 0 ? '#38bdf8' : '#fb7185',
            imageUrl: getTroopImageUrl(
              clashEvent.attacker.ownerIndex,
              clashEvent.attacker.kind
            ),
            imageFit: 'contain',
            badgeText: `Strength ${TROOP_DEFS[clashEvent.attacker.kind].badge}`,
            stamp:
              clashEvent.medalsClaimed > 0
                ? { text: `+${clashEvent.medalsClaimed} MEDAL${clashEvent.medalsClaimed > 1 ? 'S' : ''}`, tone: 'gold' }
                : { text: 'VICTORIOUS', tone: 'victory' },
          }}
          rightSide={
            clashEvent.defender
              ? {
                  roleLabel: `${clashEvent.defenderPlayerName} OVERRUN`,
                  name: TROOP_DEFS[clashEvent.defender.kind].name,
                  sublabel: `At ${clashEvent.baseName}`,
                  accentColor: clashEvent.defender.ownerIndex === 0 ? '#38bdf8' : '#fb7185',
                  imageUrl: getTroopImageUrl(
                    clashEvent.defender.ownerIndex,
                    clashEvent.defender.kind
                  ),
                  imageFit: 'contain',
                  badgeText: `Strength ${TROOP_DEFS[clashEvent.defender.kind].badge}`,
                  stamp: { text: 'CAPTURED', tone: 'destroyed' },
                }
              : {
                  roleLabel: clashEvent.kind === 'hq' ? 'ENEMY HQ' : 'MEDAL REGION',
                  name:
                    clashEvent.kind === 'hq'
                      ? `${clashEvent.defenderPlayerName} HQ`
                      : clashEvent.regionNames.join(' · ') || clashEvent.baseName,
                  accentColor: '#fbbf24',
                  imageUrl:
                    clashEvent.kind === 'hq'
                      ? clashEvent.attacker.ownerIndex === 0
                        ? HQ_STAR_RED_URL
                        : HQ_STAR_BLUE_URL
                      : MEDAL_IMAGE_URL,
                  imageFit: 'contain',
                  stamp:
                    clashEvent.kind === 'hq'
                      ? { text: 'HQ SEIZED', tone: 'destroyed' }
                      : { text: 'SECURED', tone: 'gold' },
                }
          }
          centerBadge={{
            primary:
              clashEvent.kind === 'hq'
                ? 'HQ CAPTURED'
                : clashEvent.defender
                ? `${TROOP_DEFS[clashEvent.attacker.kind].badge} vs ${TROOP_DEFS[clashEvent.defender.kind].badge}`
                : `+${clashEvent.medalsClaimed} MEDAL${clashEvent.medalsClaimed > 1 ? 'S' : ''}`,
            secondary: clashEvent.regionNames[0],
            tone: clashEvent.kind === 'region' ? 'gold' : 'danger',
          }}
        />
      )}

      {showHotkeys && (
        <HotkeysGuideModal
          title="Toy Battle — Keyboard Hotkeys"
          subtitle="Deploy troops, draw reinforcements, and toggle Clash Cutscenes with the keyboard."
          accentColor="#f59e0b"
          shortcuts={TOY_BATTLE_HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}

      {/* CONTEXTUAL TROOP, STACK & TERRAIN HELP CARD */}
      <ToyBattleHelpCard
        context={helpContext}
        onChangeContext={setHelpContext}
      />
    </div>
  );
};
