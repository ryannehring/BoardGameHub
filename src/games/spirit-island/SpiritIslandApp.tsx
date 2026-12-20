import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MapActionBanner, PendingActionModal } from './components/ActionModal';
import { CardReader, type CardInspection } from './components/CardReader';
import { DialogPeekContext, TableDialog } from './components/TableDialog';
import { SpiritPhoneTable } from './components/SpiritPhone';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import { cardZone, type HandCardAction } from './powerPresentation';
import { EndGameOverlay, RulesHelpModal } from './components/EndGameOverlay';
import { IslandMap } from './components/IslandMap';
import { LobbyScreen } from './components/LobbyScreen';
import { SetupScreen } from './components/SetupScreen';
import { SpiritCornerHub, cornerPositionsFor } from './components/SpiritCornerHub';
import { SpiritSheetOverlay, SteamHandDrawer } from './components/SpiritSheetOverlay';
import {
  LandClashCutsceneModal,
  detectSpiritIslandDamageClash,
  type SpiritLandClashEvent,
} from './components/LandClashCutscene';
import {
  FloatingChronicleDrawer,
  FloatingLandDrawer,
  SteamFlowBar,
  SteamGameMenu,
  SteamLeftRibbon,
  SteamRightFlowDock,
} from './components/SteamFlowBar';
import { readMatchOptions, type SpiritMatchOptions } from './components/MatchOptions';
import './spiritIsland.css';
import './tableLayout.css';
import './components/steamLayout.css';
import {
  advanceFromPowersPhase,
  assignDamageToUnit,
  autoOptimizeRemainingDamage,
  beginAnyElement,
  beginReclaimOne,
  beginRitual,
  beginUsePower,
  cancelAnyElement,
  cancelPendingTargeting,
  chooseBlightCascadeLand,
  chooseDestroyPresenceLand,
  chooseEffectLand,
  chooseFearLand,
  chooseGrowthOption,
  chooseLandRushLand,
  choosePowerDeck,
  chooseRepeatPowerCard,
  confirmChooseElements,
  confirmPowerTarget,
  createGame,
  draftPowerCard,
  finishGatherTokens,
  finishPushTokens,
  forgetPowerCard,
  gatherOneToken,
  loadGameFromStorage,
  placePresenceOnLand,
  pushOneToken,
  restoreBoardMap,
  saveGameToStorage,
  selectChooseOption,
  selectPresenceTrack,
  selectReclaimOneCard,
  setActivePlayerIndex,
  setSelectedLand,
  skipRepeatPower,
  stepInvaderPhase,
  toggleChooseElement,
  togglePlayCard,
  togglePlayerReady,
  toggleShadowsReach,
} from './engine/gameEngine';
import {
  claimSeatInGame,
  createLanLobby,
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
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import { useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { countMovable, pushCounts } from './engine/coreOps';
import { spiritInnates, SPIRITS } from './engine/spirits';

const HOTKEYS: [string[], string][] = [
  [['H'], 'Show / hide hand'],
  [['B'], 'Show / hide Spirit Board'],
  [['Space', 'Enter'], 'Main action: Finish playing cards · Finish powers · Next Invader step'],
  [['U', 'J'], 'Use first / second innate power (when elements are met)'],
  [['A'], 'Auto-run Invader phase'],
  [['1', '–', '4'], 'Select spirit 1–4'],
  [['[', ']'], 'Previous / next spirit'],
  [['L'], 'Land info'],
  [['C'], 'Chronicle / log'],
  [['P'], 'Peek Board during a choice or Land Clash cutscene'],
  [['V'], 'Toggle Land Damage Cutscenes ON / OFF'],
  [['K'], 'Map key'],
  [['G'], 'Rules & victory guide'],
  [['M'], 'Game menu'],
  [['S'], 'Save game (local games)'],
  [['?'], 'This list'],
  [['Esc'], 'Close boards, hand and popups'],
];
import {
  BoardId,
  GameConfig,
  GameState,
  MovableTokenType,
  SpiritId,
} from './engine/types';

interface SpiritIslandAppProps {
  initialRoomCode: string | null;
  onBackHome: () => void;
}

const SI_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Charting Ocean & Island Boards…', delayMs: 0 },
  { id: 'dahan', label: 'Placing Dahan & Starting Blight…', delayMs: 360 },
  { id: 'invaders', label: 'Placing Invaders & Island Tokens…', delayMs: 920 },
  { id: 'presence', label: 'Placing Spirit Presence & Awakening Spirits…', delayMs: 1480 },
  { id: 'flow', label: 'Setting Invader Track, Fear & Blight…', delayMs: 2020 },
  { id: 'hand', label: 'Preparing Turn Guidance & Power Hand…', delayMs: 2440 },
];

export const SpiritIslandApp: React.FC<SpiritIslandAppProps> = ({
  initialRoomCode,
  onBackHome,
}) => {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);
  const [hasSaved, setHasSaved] = useState<boolean>(() =>
    Boolean(loadGameFromStorage())
  );
  const [showHelp, setShowHelp] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [selectedPushType, setSelectedPushType] =
    useState<MovableTokenType>('explorer');
  const [zoomItem, setZoomItem] = useState<CardInspection | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [handOpen, setHandOpen] = useState(false);
  const [openPopover, setOpenPopover] = useState<'land' | 'chronicle' | null>(null);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('spirit-island');
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const [choicePeek, setChoicePeek] = useState(false);
  const [landClashEvent, setLandClashEvent] = useState<SpiritLandClashEvent | null>(null);
  const [landClashPeek, setLandClashPeek] = useState(false);
  const prevGameStateRef = useRef<GameState | null>(null);
  const clashSeqRef = useRef(0);

  const clientIdRef = useRef<string>(getClientId());
  const [lanRoomId, setLanRoomId] = useState<string | null>(null);
  const [lanPhase, setLanPhase] = useState<'lobby' | 'playing' | null>(null);
  const [lobbyState, setLobbyState] = useState<LobbyState | null>(null);
  const [seatOwners, setSeatOwners] = useState<Record<string, string>>({});
  const [lanConnected, setLanConnected] = useState<boolean>(false);
  const [lanClientsCount, setLanClientsCount] = useState<number>(1);
  const [lobbyError, setLobbyError] = useState<string | null>(null);

  const clientId = clientIdRef.current;

  const controlledPlayerId = useMemo<string | null>(() => {
    if (!lanRoomId) return null;
    for (const [pid, ownerCid] of Object.entries(seatOwners)) {
      if (ownerCid === clientId) return pid;
    }
    return null;
  }, [lanRoomId, seatOwners, clientId]);

  const showRoomSnapshot = useCallback(
    (payload: RoomSyncPayload<GameState>, jumpToOwnSeat = false) => {
      setLanClientsCount(payload.connectedClients || 1);
      setLanPhase(payload.phase);
      setLobbyState(payload.lobby);
      setSeatOwners(payload.seatOwners || {});

      if (payload.phase === 'playing' && payload.state) {
        const state = restoreBoardMap(payload.state);
        const myPid =
          Object.entries(payload.seatOwners || {}).find(
            ([, cid]) => cid === clientId
          )?.[0] ?? null;
        const myIdx = myPid
          ? state.players.findIndex((p) => p.id === myPid)
          : -1;

        setGameState((prev) => {
          if (!prev || jumpToOwnSeat) {
            return {
              ...state,
              activePlayerIndex: myIdx >= 0 ? myIdx : 0,
              selectedLandId: prev?.selectedLandId ?? null,
            };
          }
          const clampedIdx = Math.min(
            prev.activePlayerIndex,
            Math.max(0, state.players.length - 1)
          );
          return {
            ...state,
            activePlayerIndex: clampedIdx,
            selectedLandId: prev.selectedLandId,
          };
        });
      } else if (payload.phase === 'lobby') {
        setGameState(null);
      }
    },
    [clientId]
  );

  const { applySnapshot: applyRoomSnapshot, enterRoom, mutateShared: commitMove, roomInstanceId } = useRoomMoves<GameState>(
    lanRoomId, 'spirit-island', clientId, showRoomSnapshot, setLobbyError, setGameState
  );
  const mutateShared: typeof commitMove = (move, canReplay) => commitMove(incoming => {
    const state = restoreBoardMap(incoming);
    const next = move(state);
    return next === state ? incoming : next;
  }, canReplay);

  // Auto-join if launched with an initial room code
  useEffect(() => {
    if (!initialRoomCode) return;
    let alive = true;
    setLobbyError(null);
    fetchRoomState<GameState>(initialRoomCode).then(async (existing) => {
      if (!alive) return;
      if (!existing) {
        setLobbyError('Room not found. Check the room code and your connection.');
        return;
      }
      if (existing.gameType !== 'spirit-island') {
        setLobbyError('That room is for a different game. Choose a Spirit Island room.');
        return;
      }
      if (existing.phase === 'lobby') {
        const res = await joinLanLobby<GameState>(initialRoomCode, clientId);
        if (!alive) return;
        if (res.error || !res.data) {
          setLobbyError(res.error || 'Could not join lobby');
          return;
        }
        setLanRoomId(res.data.roomId);
        setUrlParams('spirit-island', res.data.roomId);
        enterRoom(res.data, true);
      } else if (existing.phase === 'playing' && existing.state) {
        setLanRoomId(existing.roomId);
        setUrlParams('spirit-island', existing.roomId);
        enterRoom(existing, true);
      }
    });
    return () => {
      alive = false;
    };
  }, [initialRoomCode, clientId, enterRoom]);

  // Subscribe to SSE updates
  useEffect(() => {
    if (!lanRoomId || !roomInstanceId) {
      setLanConnected(false);
      setLanClientsCount(1);
      return;
    }

    const unsubscribe = subscribeToRoom<GameState>(lanRoomId, {
      onSync: (payload) => {
        setLanClientsCount(payload.connectedClients || 1);
        applyRoomSnapshot(payload);
      },
      onPresence: (count) => setLanClientsCount(count || 1),
      onStatusChange: (connected) => setLanConnected(connected),
    }, roomInstanceId);

    return unsubscribe;
  }, [lanRoomId, roomInstanceId, applyRoomSnapshot]);

  const localGameState = lanRoomId === null && lanPhase === null ? gameState : null;
  useEffect(() => {
    if (localGameState) {
      saveGameToStorage(localGameState);
      setHasSaved(true);
    }
  }, [localGameState]);

  useEffect(() => {
    if (gameState?.pending?.type === 'push_tokens') {
      const p = gameState.pending;
      const src = gameState.lands[p.sourceLandId];
      if (src) {
        const available = pushCounts(src, p).map(({ type }) => type);
        if (available.length > 0 && !available.includes(selectedPushType)) {
          setSelectedPushType(available[0]);
        }
      }
    }
  }, [gameState?.pending, gameState?.lands, selectedPushType]);

  const canControlPlayer = useCallback(
    (playerId: string): boolean => {
      if (!lanRoomId) return true;
      return controlledPlayerId === playerId;
    },
    [lanRoomId, controlledPlayerId]
  );

  // Spirits plan independently. Retry a choice only while its owner and phase are unchanged.
  const updateSpiritPlan = (playerId: string, update: (state: GameState) => GameState) => {
    mutateShared(update, (original, current) => {
      if (current.turn !== original.turn || current.phase !== 'spirit_phase' || current.pending) return false;
      const before = original.players.find(player => player.id === playerId);
      const after = current.players.find(player => player.id === playerId);
      return !!before && !!after && JSON.stringify(before) === JSON.stringify(after);
    });
  };

  const handleCreateLanLobby = async (
    roomId: string,
    hostName: string,
    useBlightedIslandCard: boolean,
    options: SpiritMatchOptions
  ) => {
    setLobbyError(null);
    const code = sanitizeRoomCode(roomId);
    const res = await createLanLobby<GameState>(
      code,
      clientId,
      hostName,
      useBlightedIslandCard,
      'spirit-island',
      undefined,
      undefined,
      { ...options }
    );
    if (res.error || !res.data) {
      setLobbyError(res.error || 'Failed to create lobby');
      return;
    }
    setLanRoomId(code);
    setUrlParams('spirit-island', code);
    enterRoom(res.data, true);
  };

  const handleJoinLanRoom = async (roomId: string, playerName: string) => {
    setLobbyError(null);
    const code = sanitizeRoomCode(roomId);
    const existing = await fetchRoomState<GameState>(code);
    if (!existing) {
      setLobbyError('Room not found.');
      return;
    }
    if (existing.gameType !== 'spirit-island') {
      setLobbyError('That room is for a different game. Choose it from the hub.');
      return;
    }
    if (existing.phase === 'lobby') {
      const res = await joinLanLobby<GameState>(code, clientId, playerName);
      if (res.error || !res.data) {
        setLobbyError(res.error || 'Could not join lobby');
        return;
      }
      setLanRoomId(code);
      setUrlParams('spirit-island', code);
      enterRoom(res.data, true);
    } else {
      setLanRoomId(code);
      setUrlParams('spirit-island', code);
      enterRoom(existing, true);
    }
  };

  const handleUpdateLobbyMe = async (patch: {
    name?: string;
    spiritId?: SpiritId | null;
    boardId?: BoardId | null;
    ready?: boolean;
  }) => {
    if (!lanRoomId) return;
    setLobbyError(null);
    const res = await updateLobbyMember<GameState>(lanRoomId, clientId, patch);
    if (res.error) setLobbyError(res.error);
    else if (res.data) {
      applyRoomSnapshot(res.data);
    }
  };

  const handleToggleLobbyBlighted = async (enabled: boolean) => {
    if (!lanRoomId) return;
    const res = await updateLobbySettings<GameState>(lanRoomId, clientId, enabled);
    if (res.error) setLobbyError(res.error);
    if (res.data) {
      applyRoomSnapshot(res.data);
    }
  };

  const handleMatchOptions = async (patch: Partial<SpiritMatchOptions>) => {
    if (!lanRoomId) return;
    const res = await updateLobbySettings<GameState>(lanRoomId, clientId, undefined, undefined, patch);
    if (res.error) setLobbyError(res.error);
    if (res.data) applyRoomSnapshot(res.data);
  };

  const handleStartLobbyGame = async () => {
    if (!lanRoomId || !lobbyState) return;
    const members = lobbyState.members;
    if (members.length === 0 || members.some((m) => !m.spiritId || !m.boardId)) {
      setLobbyError('Every player must choose a Spirit and Board first.');
      return;
    }

    const config: GameConfig = {
      players: members.map((m, idx) => ({
        name: m.name.trim() || `Player ${idx + 1}`,
        spiritId: m.spiritId as SpiritId,
        boardId: m.boardId as BoardId,
      })),
      useBlightedIslandCard: lobbyState.useBlightedIslandCard,
      ...readMatchOptions(lobbyState.settings),
    };

    const fresh = createGame(config);
    const owners: Record<string, string> = {};
    fresh.players.forEach((p, idx) => {
      owners[p.id] = members[idx].clientId;
    });

    const res = await startLanLobbyGame(lanRoomId, clientId, fresh, owners);
    if (res.error) setLobbyError(res.error);
    else if (res.data) {
      setSetupRunSeq((n) => n + 1);
      applyRoomSnapshot(res.data, true);
    }
  };

  const handleLeaveLobby = async () => {
    if (lanRoomId && lanPhase === 'lobby') {
      await leaveLanLobby(lanRoomId, clientId);
    }
    setLobbyError(null);
    setLanRoomId(null);
    setLanPhase(null);
    setLobbyState(null);
    setSeatOwners({});
    setGameState(null);
    setUrlParams('spirit-island', null);
  };

  const handleClaimSeat = async (playerId: string, force = false) => {
    if (!lanRoomId) return;
    const res = await claimSeatInGame<GameState>(lanRoomId, clientId, playerId, force);
    if (res.data) {
      applyRoomSnapshot(res.data, true);
    }
  };

  const handleStartLocalGame = (config: GameConfig) => {
    setLanRoomId(null);
    setLanPhase(null);
    setLobbyState(null);
    setSeatOwners({});
    setUrlParams('spirit-island', null);
    setSetupRunSeq((n) => n + 1);
    setGameState(createGame(config));
  };

  const handleResumeGame = () => {
    const loaded = loadGameFromStorage();
    if (loaded) {
      setLanRoomId(null);
      setLanPhase(null);
      setLobbyState(null);
      setSeatOwners({});
      setUrlParams('spirit-island', null);
      setGameState(loaded);
    }
  };

  const handleManualSave = () => {
    if (!localGameState) return;
    saveGameToStorage(localGameState);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1600);
  };

  const handleAutoRunInvader = () => {
    mutateShared((prev) => {
      let curr = prev;
      let guard = 0;
      while (
        curr.phase === 'invader_phase' &&
        !curr.pending &&
        !curr.winner &&
        guard < 12
      ) {
        const beforeStep = curr;
        curr = stepInvaderPhase(curr);
        guard += 1;
        // When Action Cutscenes are ON, pause right after a Ravage that dealt damage/blight/defense
        // so the Land Clash Cutscene displays the exact Ravage state before Build/Explore run.
        if (
          cutscenesEnabled &&
          beforeStep.invaderSubPhase === 'ravage' &&
          detectSpiritIslandDamageClash(beforeStep, curr, 0)
        ) {
          break;
        }
      }
      return curr;
    });
  };

  const pendingOwnerId =
    gameState?.pending && 'playerId' in gameState.pending
      ? gameState.pending.playerId
      : null;

  const isWaitingForOtherLanPlayer = Boolean(
    lanRoomId && pendingOwnerId && pendingOwnerId !== controlledPlayerId
  );

  const pendingOwnerPlayer = pendingOwnerId
    ? gameState?.players.find((pl) => pl.id === pendingOwnerId) ?? null
    : null;

  const needsToClaimSeat = Boolean(
    lanRoomId && lanPhase === 'playing' && gameState && !controlledPlayerId
  );

  const atTable = Boolean(gameState) && lanPhase !== 'lobby';
  useLayoutEffect(() => {
    if (atTable) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [atTable]);

  // Staged tabletop setup waves: Ocean/Island -> Invader Track, Fear & Blight -> Spirits -> Ribbon & Hand
  const setupAnim = useSetupChoreography({
    matchKey:
      atTable && gameState
        ? `${gameState.seed ?? 'si'}-${gameState.boards.join('')}-${setupRunSeq}`
        : null,
    waves: SI_SETUP_WAVES,
    enabled: Boolean(
      atTable &&
        gameState &&
        gameState.turn === 1 &&
        gameState.phase === 'spirit_phase' &&
        !gameState.winner
    ),
    settleDurationMs: 560,
  });

  const pendingType = gameState?.pending?.type;
  useEffect(() => setChoicePeek(false), [pendingType]);

  // Detect Land Damage / Ravage / Blight clashes when Action Cutscenes are enabled
  useEffect(() => {
    const prev = prevGameStateRef.current;
    prevGameStateRef.current = gameState;
    if (!gameState) {
      setLandClashEvent(null);
      setLandClashPeek(false);
      return;
    }
    if (!cutscenesEnabled || !prev) return;
    const clash = detectSpiritIslandDamageClash(prev, gameState, clashSeqRef.current + 1);
    if (clash) {
      clashSeqRef.current = clash.id;
      setLandClashEvent(clash);
      setLandClashPeek(false);
    }
  }, [gameState, cutscenesEnabled]);

  useEffect(() => {
    if (!cutscenesEnabled) {
      setLandClashEvent(null);
      setLandClashPeek(false);
    }
  }, [cutscenesEnabled]);

  // ---------------------------------------------------------------- Keyboard shortcuts
  // The handler is rebuilt every render (so it always sees fresh state) and read through a ref
  // by a single window listener.
  const [showHotkeys, setShowHotkeys] = useState(false);
  const hotkeyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  hotkeyRef.current = (e: KeyboardEvent) => {
    if (!gameState || lanPhase === 'lobby') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;

    if (setupAnim.isAnimating && (e.key === 'Escape' || e.key === ' ')) {
      e.preventDefault();
      setupAnim.skip();
      return;
    }

    const toggleDetails = (selector: string) => {
      const el = document.querySelector<HTMLDetailsElement>(selector);
      if (el) el.open = !el.open;
    };

    if (e.key === 'Escape') {
      if (landClashEvent) {
        e.preventDefault();
        if (landClashPeek) {
          setLandClashPeek(false);
        } else {
          setLandClashEvent(null);
        }
        return;
      }
      setSheetOpen(false);
      setOpenPopover(null);
      setHandOpen(false);
      setShowHotkeys(false);
      document.querySelectorAll<HTMLDetailsElement>('.si-map-key, .si-flow-menu').forEach((d) => { d.open = false; });
      return;
    }

    if (choicePeek && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      setChoicePeek(false);
      return;
    }

    // Active Land Clash Cutscene hotkeys (Peek Board / Continue)
    if (landClashEvent) {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k === 'p') {
        e.preventDefault();
        setLandClashPeek((v) => !v);
        return;
      }
      if (k === 'Enter' || k === ' ') {
        e.preventDefault();
        setLandClashEvent(null);
        setLandClashPeek(false);
        return;
      }
      return;
    }

    // Leave keys alone while a modal (card reader, choices, rules, seat picker…) is up.
    let modalOpen = false;
    try { modalOpen = Boolean(document.querySelector('dialog:modal')); } catch { modalOpen = Boolean(document.querySelector('dialog[open]')); }
    if (modalOpen || zoomItem || showHelp || needsToClaimSeat) return;

    const actingPlayer = lanRoomId
      ? gameState.players.find((p) => p.id === controlledPlayerId) ?? null
      : gameState.players[gameState.activePlayerIndex] ?? null;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const onActivatable = Boolean(target?.closest('button, summary, a, [role="button"], [role="tab"]'));

    const handled = (() => {
      switch (key) {
        case 'h':
          setHandOpen((v) => !v);
          return true;
        case 'b':
          setSheetOpen((v) => !v);
          return true;
        case 'l':
          setOpenPopover((cur) => (cur === 'land' ? null : 'land'));
          return true;
        case 'c':
          setOpenPopover((cur) => (cur === 'chronicle' ? null : 'chronicle'));
          return true;
        case 'g':
          setShowHelp((v) => !v);
          return true;
        case 'v':
          toggleCutscenes();
          return true;
        case 'k':
          toggleDetails('.si-map-key');
          return true;
        case 'm':
          toggleDetails('.si-flow-menu');
          return true;
        case '?':
        case '/':
          setShowHotkeys((v) => !v);
          return true;
        case 's':
          if (localGameState) { handleManualSave(); return true; }
          return false;
        case 'u':
        case 'j':
        case 'i': {
          if (!actingPlayer || gameState.pending || isWaitingForOtherLanPlayer) return false;
          const innate = spiritInnates(actingPlayer.spiritId)[key === 'j' ? 1 : 0];
          if (!innate) return false;
          mutateShared((s) => beginUsePower(s, actingPlayer.id, 'innate', innate.id));
          return true;
        }
        case 'a':
          if (gameState.phase !== 'invader_phase' || gameState.pending) return false;
          handleAutoRunInvader();
          return true;
        case '[':
        case ']': {
          const n = gameState.players.length;
          const next = (gameState.activePlayerIndex + (key === ']' ? 1 : n - 1)) % n;
          setGameState((s) => (s ? setActivePlayerIndex(s, next) : s));
          return true;
        }
        case ' ':
        case 'Enter': {
          if (onActivatable || gameState.pending || isWaitingForOtherLanPlayer) return false;
          const phase = gameState.phase;
          if (phase === 'spirit_phase') {
            if (!actingPlayer?.growthDone || !canControlPlayer(actingPlayer.id)) return false;
            updateSpiritPlan(actingPlayer.id, (s) => togglePlayerReady(s, actingPlayer.id));
            return true;
          }
          if (phase === 'fast_powers' || phase === 'slow_powers') {
            mutateShared((s) => advanceFromPowersPhase(s));
            return true;
          }
          if (phase === 'invader_phase' && gameState.invaderSubPhase) {
            mutateShared((s) => stepInvaderPhase(s));
            return true;
          }
          return false;
        }
        default:
          if (/^[1-4]$/.test(key)) {
            const idx = Number(key) - 1;
            if (idx >= gameState.players.length) return false;
            setGameState((s) => (s ? setActivePlayerIndex(s, idx) : s));
            return true;
          }
          return false;
      }
    })();
    if (handled) e.preventDefault();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => hotkeyRef.current(e);
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // Auto-close Hand Drawer when leaving Spirit Phase or entering a map-targeting prompt
  useEffect(() => {
    if (!gameState) return;
    if (gameState.phase !== 'spirit_phase' || gameState.pending) {
      setHandOpen(false);
    }
  }, [gameState?.phase, gameState?.pending]);

  const inspectPlayerCard = (playerId: string, id: string) => {
    if (!gameState) return;
    const player = gameState.players.find((p) => p.id === playerId) ?? gameState.players[gameState.activePlayerIndex];
    const zone = player && cardZone(player, id);
    if (zone) setZoomItem({ kind: 'power', id, playerId: player.id, zone });
  };

  const inspectHandCard = (id: string) => {
    if (!gameState) return;
    const player = gameState.players[gameState.activePlayerIndex];
    if (player) inspectPlayerCard(player.id, id);
  };

  const handleHandCardAction = (playerId: string, id: string, action: HandCardAction) => {
    if (!canControlPlayer(playerId)) return;
    setZoomItem(null);
    if (action === 'resolve') {
      mutateShared(s => s.players.find(p => p.id === playerId)?.played.includes(id)
        ? beginUsePower(s, playerId, 'card', id) : s);
    } else {
      const zone = action === 'play' ? 'hand' : 'played';
      updateSpiritPlan(playerId, s => s.players.find(p => p.id === playerId)?.[zone].includes(id)
        ? togglePlayCard(s, playerId, id) : s);
    }
  };

  const handleLandClick = (landId: string) => {
    if (!gameState) return;
    const p = gameState.pending;

    if (p && !isWaitingForOtherLanPlayer && !needsToClaimSeat) {
      if (p.type === 'place_presence' && p.validLandIds.includes(landId)) {
        mutateShared((s) => placePresenceOnLand(s, landId));
        return;
      }
      if (
        p.type === 'target_power' &&
        p.targetDef.targetType === 'land' &&
        p.validLandIds.includes(landId)
      ) {
        mutateShared((s) => confirmPowerTarget(s, landId));
        return;
      }
      if (p.type === 'blight_cascade' && p.validLandIds.includes(landId)) {
        mutateShared((s) => chooseBlightCascadeLand(s, landId));
        return;
      }
      if (p.type === 'destroy_presence' && p.validLandIds.includes(landId)) {
        mutateShared((s) => chooseDestroyPresenceLand(s, landId));
        return;
      }
      if (p.type === 'choose_fear_land' && p.validLandIds.includes(landId)) {
        mutateShared((s) => chooseFearLand(s, landId));
        return;
      }
      if (p.type === 'choose_effect_land' && p.validLandIds.includes(landId)) {
        mutateShared((s) => chooseEffectLand(s, landId));
        return;
      }
      if (p.type === 'prussia_land_rush' && p.validLandIds.includes(landId)) {
        mutateShared(s => chooseLandRushLand(s, landId));
        return;
      }
      if (p.type === 'push_tokens') {
        const src = gameState.lands[p.sourceLandId];
        if (src && src.adjacentLandIds.includes(landId)) {
          const avail = pushCounts(src, p).map(({ type }) => type);
          const activeType = avail.includes(selectedPushType)
            ? selectedPushType
            : avail[0];
          if (activeType) {
            mutateShared((s) => pushOneToken(s, activeType, landId));
            return;
          }
        }
      }
      if (p.type === 'gather_tokens') {
        const tgt = gameState.lands[p.targetLandId];
        const src = gameState.lands[landId];
        if (tgt && src && tgt.adjacentLandIds.includes(landId)) {
          const eligible = p.allowedTypes.find((t) => countMovable(src, t) > 0
          );
          if (eligible) {
            mutateShared((s) => gatherOneToken(s, landId, eligible));
            return;
          }
        }
      }
    }

    setGameState((prev) => (prev ? setSelectedLand(prev, landId) : prev));
  };

  if (lanRoomId && lanPhase === 'lobby' && lobbyState) {
    return (
      <LobbyScreen
        roomId={lanRoomId}
        lobby={lobbyState}
        clientId={clientId}
        connectedClients={lanClientsCount}
        errorMsg={lobbyError}
        onUpdateMe={handleUpdateLobbyMe}
        onToggleBlightedCard={handleToggleLobbyBlighted}
        onMatchOptions={handleMatchOptions}
        onStartGame={handleStartLobbyGame}
        onLeaveLobby={handleLeaveLobby}
      />
    );
  }

  if (!gameState) {
    return (
      <SetupScreen
        hasSavedGame={hasSaved}
        errorMsg={lobbyError}
        initialRoomCode={initialRoomCode}
        onBackHome={onBackHome}
        onCreateLanLobby={handleCreateLanLobby}
        onJoinLanRoom={handleJoinLanRoom}
        onStartLocalGame={handleStartLocalGame}
        onResumeGame={handleResumeGame}
      />
    );
  }

  const cornerPositions = cornerPositionsFor(gameState.players.length);
  const activeSpiritPlayer =
    gameState.players[gameState.activePlayerIndex] ?? gameState.players[0];

  const mapActionBanner = (
    <MapActionBanner
      state={gameState}
      selectedPushType={selectedPushType}
      onSelectPushType={setSelectedPushType}
      onSelectPresenceTrack={(track) =>
        mutateShared((s) => selectPresenceTrack(s, track))
      }
      onToggleShadowsReach={() =>
        mutateShared((s) => toggleShadowsReach(s))
      }
      onCancelTarget={() =>
        mutateShared((s) => cancelPendingTargeting(s))
      }
      onPushOne={(t, destId) =>
        mutateShared((s) => pushOneToken(s, t, destId))
      }
      onChooseEffectLand={(landId) => mutateShared((s) => chooseEffectLand(s, landId))}
      onFinishPush={() => mutateShared((s) => finishPushTokens(s))}
      onGatherOne={(srcId, t) =>
        mutateShared((s) => gatherOneToken(s, srcId, t))
      }
      onFinishGather={() =>
        mutateShared((s) => finishGatherTokens(s))
      }
      onInspectFearCard={(fearId) =>
        setZoomItem({ kind: 'fear', id: fearId })
      }
    />
  );

  const phoneTable = isPhone && (
    <SpiritPhoneTable
      state={gameState}
      seatId={controlledPlayerId}
      online={Boolean(lanRoomId)}
      waitingFor={isWaitingForOtherLanPlayer ? pendingOwnerPlayer : null}
      menu={
        <SteamGameMenu
          state={gameState}
          lanRoomId={lanRoomId}
          lanConnected={lanConnected}
          lanClientsCount={lanClientsCount}
          savedToast={savedToast}
          onSaveGame={localGameState ? handleManualSave : undefined}
          onShowHelp={() => setShowHelp(true)}
          onShowHotkeys={isTouch ? undefined : () => setShowHotkeys(true)}
          cutscenesEnabled={cutscenesEnabled}
          onToggleCutscenes={toggleCutscenes}
          onNewGame={handleLeaveLobby}
          onBackHome={onBackHome}
        />
      }
      toast={<SetupStageToast setup={setupAnim} />}
      board={(stage, onTapLand) => (
        <IslandMap
          state={gameState}
          setupAnim={setupAnim}
          suppressTargetHighlight={isWaitingForOtherLanPlayer || needsToClaimSeat}
          onLandClick={onTapLand}
          phoneStage={stage}
        />
      )}
      fallbackPrompt={mapActionBanner}
      peeking={choicePeek}
      onEndPeek={() => setChoicePeek(false)}
      pushType={selectedPushType}
      onPushType={setSelectedPushType}
      onSelectLand={(landId) => setGameState((prev) => (prev ? setSelectedLand(prev, landId) : prev))}
      onConfirmLand={handleLandClick}
      onGather={(landId, type) => mutateShared((s) => gatherOneToken(s, landId, type))}
      onTrack={(track) => mutateShared((s) => selectPresenceTrack(s, track))}
      onShadowsReach={() => mutateShared((s) => toggleShadowsReach(s))}
      onCancelTarget={() => mutateShared((s) => cancelPendingTargeting(s))}
      onSkipLand={() => mutateShared((s) => chooseEffectLand(s, ''))}
      onFinishPush={() => mutateShared((s) => finishPushTokens(s))}
      onFinishGather={() => mutateShared((s) => finishGatherTokens(s))}
      onInspect={setZoomItem}
      onInspectCard={inspectPlayerCard}
      onSelectPlayer={(idx) => setGameState((s) => (s ? setActivePlayerIndex(s, idx) : s))}
      onGrowth={(pid, gid) => {
        if (canControlPlayer(pid)) updateSpiritPlan(pid, (s) => chooseGrowthOption(s, pid, gid));
      }}
      onReady={(pid) => {
        if (canControlPlayer(pid)) updateSpiritPlan(pid, (s) => togglePlayerReady(s, pid));
      }}
      onFinishPowers={() => mutateShared((s) => advanceFromPowersPhase(s))}
      onStepInvader={() => mutateShared((s) => stepInvaderPhase(s))}
      onAutoInvader={handleAutoRunInvader}
      onInnate={(pid, innateId) => {
        if (canControlPlayer(pid)) mutateShared((s) => beginUsePower(s, pid, 'innate', innateId));
      }}
      onAnyElement={(pid) => {
        if (canControlPlayer(pid)) mutateShared((s) => beginAnyElement(s, pid));
      }}
      onRitual={() => mutateShared((s) => beginRitual(s))}
      onCardAction={handleHandCardAction}
      onReclaimOne={(pid) => {
        if (canControlPlayer(pid)) updateSpiritPlan(pid, (s) => beginReclaimOne(s, pid));
      }}
    />
  );

  return (
    <div className={`app-shell si-game si-steam${isPhone ? ' is-phone' : ''}`}>
      {!isPhone && <SetupStageToast setup={setupAnim} />}

      {lanRoomId && lobbyError && (
        <p role="alert" className="room-action-error" style={{ position: 'fixed', top: 8, left: '50%', transform: 'translateX(-50%)', zIndex: 80 }}>
          {lobbyError}
        </p>
      )}

      {phoneTable || (<>
      {/* Full-Bleed Ocean Canvas + Island Map + 4-Corner Spirit Hubs (Handelabra Steam UI) */}
      <main id="si-table-island" className="si-ocean-stage" aria-label="Spirit Island tabletop">
        {/* Top-Center Interactive Map Targeting Prompt */}
        <div className="si-steam-map-prompt" aria-live="polite">
          {isWaitingForOtherLanPlayer && pendingOwnerPlayer ? (
            <div className="map-action-banner" style={{ borderColor: pendingOwnerPlayer.color }}>
              <div>
                <div className="map-action-banner-title">
                  Waiting for {pendingOwnerPlayer.name} ({SPIRITS[pendingOwnerPlayer.spiritId].name})...
                </div>
                <div className="map-action-banner-sub">
                  They are resolving an action for their Spirit on their screen.
                </div>
              </div>
            </div>
          ) : (
            !needsToClaimSeat && mapActionBanner
          )}
        </div>

        {/* Full-Bleed Island Map */}
        <div className={`si-ocean-map-wrap ${setupAnim.waveClass('board', 'slide')}`}>
          <div className="map-viewport">
            <IslandMap
              state={gameState}
              setupAnim={setupAnim}
              suppressTargetHighlight={
                isWaitingForOtherLanPlayer || needsToClaimSeat
              }
              onLandClick={(landId) => {
                handleLandClick(landId);
                if (!gameState.pending) setOpenPopover('land');
              }}
            />
          </div>
        </div>

        {/* All 1-4 Spirits in the Ocean Corners — Teammates' Cards, Elements & Innates Visible! */}
        {gameState.players.map((player, idx) => (
          <SpiritCornerHub
            key={player.id}
            state={gameState}
            player={player}
            playerIndex={idx}
            position={cornerPositions[idx] ?? 'pos-tl'}
            isActive={idx === gameState.activePlayerIndex}
            handOpen={handOpen && idx === gameState.activePlayerIndex}
            readOnly={Boolean(lanRoomId && controlledPlayerId !== player.id)}
            onOpenSheet={(i) => {
              setGameState((s) => (s ? setActivePlayerIndex(s, i) : s));
              setSheetOpen(true);
            }}
            onOpenHand={(i) => {
              // Pressing the Hand button again hides this spirit's hand.
              if (handOpen && i === gameState.activePlayerIndex) {
                setHandOpen(false);
                return;
              }
              setGameState((s) => (s ? setActivePlayerIndex(s, i) : s));
              setSheetOpen(false);
              setHandOpen(true);
            }}
            onChooseGrowth={(pid, gid) => {
              if (!canControlPlayer(pid)) return;
              setGameState((s) => (s ? setActivePlayerIndex(s, idx) : s));
              updateSpiritPlan(pid, (s) => chooseGrowthOption(s, pid, gid));
            }}
            onTogglePlayCard={(pid, cid) => {
              if (!canControlPlayer(pid)) return;
              updateSpiritPlan(pid, (s) => togglePlayCard(s, pid, cid));
            }}
            onToggleReady={(pid) => {
              if (!canControlPlayer(pid)) return;
              updateSpiritPlan(pid, (s) => togglePlayerReady(s, pid));
            }}
            onBeginUsePower={(pid, kind, powerId) => {
              if (!canControlPlayer(pid)) return;
              mutateShared((s) => beginUsePower(s, pid, kind, powerId));
            }}
            onZoomPower={(pid, cid) => inspectPlayerCard(pid, cid)}
            onAnyElement={(pid) => {
              if (canControlPlayer(pid)) mutateShared((s) => beginAnyElement(s, pid));
            }}
            setupClassName={setupAnim.waveClass('presence', 'drop')}
            setupStyle={setupAnim.itemStyle('presence', idx, 110)}
          />
        ))}

        {/* Left Edge Vine-Bordered Turn Guidance Ribbon */}
        <SteamLeftRibbon
          state={gameState}
          controlledPlayerId={lanRoomId ? controlledPlayerId ?? '__none__' : null}
          setupClassName={setupAnim.waveClass('hand', 'slide')}
        />

        {/* Right Edge Floating Phase Action Button + Show/Hide Hand */}
        <SteamRightFlowDock
          state={gameState}
          controlledPlayerId={lanRoomId ? controlledPlayerId ?? '__none__' : null}
          handOpen={handOpen}
          onToggleHand={() => setHandOpen((v) => !v)}
          onToggleReady={(pid) => {
            if (!canControlPlayer(pid)) return;
            updateSpiritPlan(pid, (s) => togglePlayerReady(s, pid));
          }}
          onAdvancePowers={() => mutateShared((s) => advanceFromPowersPhase(s))}
          onStepInvader={() => mutateShared((s) => stepInvaderPhase(s))}
          onAutoRunInvader={handleAutoRunInvader}
          onRitual={() => mutateShared((s) => beginRitual(s))}
          setupClassName={setupAnim.waveClass('hand', 'slide')}
        />

        {/* On-Demand Floating Land Inspector / Chronicle Popovers */}
        {openPopover === 'land' && (
          <FloatingLandDrawer state={gameState} onClose={() => setOpenPopover(null)} />
        )}
        {openPopover === 'chronicle' && (
          <FloatingChronicleDrawer state={gameState} onClose={() => setOpenPopover(null)} />
        )}
      </main>

      {/* Slim Bottom Parchment Game-Flow Bar (si_0.jpg, si_2.jpg, si_5.jpg) */}
      <SteamFlowBar
        state={gameState}
        lanRoomId={lanRoomId}
        lanConnected={lanConnected}
        lanClientsCount={lanClientsCount}
        savedToast={savedToast}
        openPopover={openPopover}
        onTogglePopover={(pop) => setOpenPopover((cur) => (cur === pop ? null : pop))}
        onInspectBlightCard={() => {
          if (gameState.blightCardId) setZoomItem({ kind: 'blight', id: gameState.blightCardId });
        }}
        onInspectLastFearCard={() => {
          const lastFear = gameState.discardedFearCards[gameState.discardedFearCards.length - 1];
          if (lastFear) setZoomItem({ kind: 'fear', id: lastFear });
        }}
        onSaveGame={localGameState ? handleManualSave : undefined}
        onShowHelp={() => setShowHelp(true)}
        onShowHotkeys={() => setShowHotkeys(true)}
        cutscenesEnabled={cutscenesEnabled}
        onToggleCutscenes={toggleCutscenes}
        onNewGame={handleLeaveLobby}
        onBackHome={onBackHome}
        flowClassName={setupAnim.waveClass('flow', 'slide')}
        invadersClassName={setupAnim.waveClass('flow', 'deal')}
      />

      {/* Expandable Full Parchment Spirit Board Overlay (si_3.jpg) */}
      {sheetOpen && (
        <SpiritSheetOverlay
          state={gameState}
          playerIndex={gameState.activePlayerIndex}
          controlledPlayerId={lanRoomId ? controlledPlayerId ?? '__none__' : null}
          onSelectPlayer={(idx) =>
            setGameState((s) => (s ? setActivePlayerIndex(s, idx) : s))
          }
          onChooseGrowth={(pid, gid) => {
            if (!canControlPlayer(pid)) return;
            updateSpiritPlan(pid, (s) => chooseGrowthOption(s, pid, gid));
          }}
          onSelectPresenceTrack={(track) => {
            if (pendingOwnerId && !canControlPlayer(pendingOwnerId)) return;
            mutateShared((s) => selectPresenceTrack(s, track));
          }}
          onBeginUsePower={(pid, kind, powerId) => {
            if (!canControlPlayer(pid)) return;
            mutateShared((s) => beginUsePower(s, pid, kind, powerId));
          }}
          onClose={() => setSheetOpen(false)}
        />
      )}

      {/* Toggleable Bottom Fanned Hand Drawer (si_3.jpg) */}
      {(handOpen || sheetOpen) && activeSpiritPlayer && (
        <SteamHandDrawer
          state={gameState}
          player={activeSpiritPlayer}
          controlledPlayerId={lanRoomId ? controlledPlayerId ?? '__none__' : null}
          onSelectPlayer={(idx) =>
            setGameState((s) => (s ? setActivePlayerIndex(s, idx) : s))
          }
          onTogglePlayCard={(pid, cid) => {
            if (!canControlPlayer(pid)) return;
            updateSpiritPlan(pid, (s) => togglePlayCard(s, pid, cid));
          }}
          onBeginUsePower={(pid, kind, powerId) => {
            if (!canControlPlayer(pid)) return;
            mutateShared((s) => beginUsePower(s, pid, kind, powerId));
          }}
          onReclaimOne={(pid) => {
            if (!canControlPlayer(pid)) return;
            updateSpiritPlan(pid, (s) => beginReclaimOne(s, pid));
          }}
          onZoomCard={inspectHandCard}
          onOpenSheet={(idx) => {
            setGameState((s) => (s ? setActivePlayerIndex(s, idx) : s));
            setSheetOpen(true);
          }}
          onClose={() => {
            setHandOpen(false);
            setSheetOpen(false);
          }}
        />
      )}

      </>)}

      {needsToClaimSeat && (
        <TableDialog label="Choose Your Spirit Seat" maxWidth={500}>
          <h2 className="modal-title">Choose Your Spirit Seat</h2>
          <p className="modal-subtitle">
            Select which Spirit you are controlling in room <strong>{lanRoomId}</strong>. You will only be able to control your own Spirit.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {gameState.players.map((p) => {
              const sp = SPIRITS[p.spiritId];
              const ownerCid = seatOwners[p.id];
              const takenByOther = Boolean(ownerCid && ownerCid !== clientId);
              return (
                <div
                  key={p.id}
                  className="dash-card-panel"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 14px',
                    borderColor: `${sp.color}55`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span
                      className="spirit-dot"
                      style={{ background: p.color, color: p.color }}
                    />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{p.name}</div>
                      <div style={{ fontSize: 12, color: sp.color }}>
                        {sp.name} (Board {p.startingBoardId})
                      </div>
                    </div>
                  </div>
                  {takenByOther ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleClaimSeat(p.id, true)}
                    >
                      Reclaim Seat
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleClaimSeat(p.id, false)}
                    >
                      Play as {p.name}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </TableDialog>
      )}

      {!isWaitingForOtherLanPlayer && !needsToClaimSeat && !choicePeek && (
        <DialogPeekContext.Provider value={() => setChoicePeek(true)}>
        <PendingActionModal
          state={gameState}
          onChoosePowerDeck={(deck) =>
            mutateShared((s) => choosePowerDeck(s, deck))
          }
          onDraftPowerCard={(cid) =>
            mutateShared((s) => draftPowerCard(s, cid))
          }
          onForgetPowerCard={(cid) =>
            mutateShared((s) => forgetPowerCard(s, cid))
          }
          onSelectReclaimOne={(cid) =>
            mutateShared((s) => selectReclaimOneCard(s, cid))
          }
          onConfirmSpiritTarget={(targetPid) =>
            mutateShared((s) => confirmPowerTarget(s, targetPid))
          }
          onCancelTarget={() =>
            mutateShared((s) => cancelPendingTargeting(s))
          }
          onChooseOption={(optId) =>
            mutateShared((s) => selectChooseOption(s, optId))
          }
          onToggleElement={(el) =>
            mutateShared((s) => toggleChooseElement(s, el))
          }
          onConfirmElements={() =>
            mutateShared((s) => confirmChooseElements(s))
          }
          onCancelElements={() => mutateShared((s) => cancelAnyElement(s))}
          onAssignDamage={(unitId, amt) =>
            mutateShared((s) => assignDamageToUnit(s, unitId, amt))
          }
          onAutoDamage={() =>
            mutateShared((s) => autoOptimizeRemainingDamage(s))
          }
          onChooseRepeatCard={(cid) =>
            mutateShared((s) => chooseRepeatPowerCard(s, cid))
          }
          onSkipRepeat={() => mutateShared((s) => skipRepeatPower(s))}
          onZoomCard={(id, choices) => setZoomItem({ kind: 'power', id, choices })}
        />
        </DialogPeekContext.Provider>
      )}
      {choicePeek && !isPhone && gameState.pending && (
        <div className="si-clash-peek-bar">
          <button type="button" className="si-clash-btn is-primary" onClick={() => setChoicePeek(false)}>
            Return to Choice <kbd className="si-kbd">P</kbd>
          </button>
        </div>
      )}

      {landClashEvent && cutscenesEnabled && !gameState.winner && (
        <LandClashCutsceneModal
          event={landClashEvent}
          peekBoard={landClashPeek}
          onTogglePeek={() => setLandClashPeek((v) => !v)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={() => {
            setLandClashEvent(null);
            setLandClashPeek(false);
          }}
        />
      )}

      <EndGameOverlay state={gameState} onNewGame={handleLeaveLobby} />

      <RulesHelpModal open={showHelp} state={gameState} onClose={() => setShowHelp(false)} />

      {showHotkeys && (
        <TableDialog label="Keyboard shortcuts" maxWidth={420} onDismiss={() => setShowHotkeys(false)}>
          <h2 className="modal-title">Keyboard Shortcuts</h2>
          <div className="si-hotkey-sheet">
            {HOTKEYS.map(([keys, label]) => (
              <React.Fragment key={label}>
                <span>{keys.map((k) => <kbd key={k} style={{ marginRight: 4 }}>{k}</kbd>)}</span>
                <span>{label}</span>
              </React.Fragment>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowHotkeys(false)}>Got it</button>
          </div>
        </TableDialog>
      )}

      {zoomItem && <CardReader item={zoomItem} state={gameState} canControl={canControlPlayer}
        onClose={() => setZoomItem(null)} onChange={setZoomItem} onCardAction={handleHandCardAction} />}
    </div>
  );
};
