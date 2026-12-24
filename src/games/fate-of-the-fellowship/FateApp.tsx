import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  Crown,
  Dices,
  Eye,
  Film,
  Flag,
  Flame,
  Info,
  Keyboard,
  Maximize,
  Minus,
  Plus,
  RefreshCw,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  CombatCutsceneModal,
  HotkeysGuideModal,
  type HotkeySpec,
} from '../../hub/CombatCutsceneShell';
import { GameMenu, type GameMenuAction } from '../../hub/GameMenu';
import { generateRoomCode } from '../../hub/lanNetwork';
import { resolveGameSeed } from '../../hub/random';
import { RollingCustomDie } from '../../hub/RollingDie';
import { SeedInputRow } from '../../hub/SeedControls';
import type { GameAppProps } from '../../hub/types';
import type { PanZoomHandle, PanZoomRect } from '../../hub/PanZoomStage';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone, useIsPhoneLandscape, useIsTouch } from '../../hub/useViewport';
import { chooseAiAction } from './ai';
import { FOTF_ASSETS, getFactionMiniAsset } from './assets';
import {
  BATTLE_DIE_FACES,
  BATTLE_FACE_META,
  CHARACTER_IDS,
  CHARACTERS,
  DIFFICULTY_CONFIG,
  EVENT_CARDS,
  getPresetFellowship,
  HAND_LIMIT,
  LOCATION_IDS,
  LOCATIONS,
  OBJECTIVES,
  REGIONS,
  SEARCH_DIE_FACES,
  SEARCH_FACE_META,
  SYMBOL_META,
  THREAT_TRACK,
} from './data';
import {
  applyAction,
  createInitialGame,
  getCharacterRemainingActions,
  getFrodoSearchDiceCount,
  getNextShadowBanner,
  getObjectiveReadiness,
  getThreatRate,
  getTotalActionsLeftThisTurn,
} from './engine';
import { FateBoard, fateLocationsRect } from './FateBoard';
import { FatePhoneDock, FatePhoneSheet, FatePhoneStatus, type PhoneLocks, type PhoneSheet } from './FatePhone';
import { FateHelpCard, type InspectTarget } from './FateHelpCard';
import { assignLanSeats, FateLobbyCard, FateSeatDialog, readLobbyPlan } from './FateLobby';
import type {
  BattleDieFace,
  CharacterId,
  DifficultyId,
  FateAction,
  FateGameState,
  GameMode,
  LocationId,
  PlayerCard,
  SearchDieFace,
  SetupConfig,
  SymbolType,
} from './types';
import './fate.css';

import {
  makeDefaultSeats,
  randomRoomCode,
  type SetupSeatDraft,
  type TargetingMode,
} from './viewHelpers';
import { FateSetupScreen } from './components/FateSetup';
import { FateHandDock } from './components/FateHandDock';
import { FateOverlays } from './components/FateModals';

export const FateApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  // Setup state
  const [setupMode, setSetupMode] = useState<GameMode>('coop');
  const [setupPlayerCount, setSetupPlayerCount] = useState<number>(2);
  const [setupDifficulty, setSetupDifficulty] = useState<DifficultyId>('standard');
  const [setupSeats, setSetupSeats] = useState<SetupSeatDraft[]>(() => makeDefaultSeats('coop', 2));
  const [seedText, setSeedText] = useState<string>('');
  const [joinCodeInput, setJoinCodeInput] = useState<string>(initialRoomCode ?? '');

  // Active game state
  const [gameState, setGameState] = useState<FateGameState | null>(null);
  const [selectedCharId, setSelectedCharId] = useState<CharacterId | null>(null);
  const [targeting, setTargeting] = useState<TargetingMode>(null);
  const [travelTroops, setTravelTroops] = useState<number>(0);
  const [travelCloaks, setTravelCloaks] = useState<number>(0);
  const [attackDiceChoice, setAttackDiceChoice] = useState<number>(2);
  const [prepareSymbolChoice, setPrepareSymbolChoice] = useState<SymbolType>('cloak');
  const [showPrepareMenu, setShowPrepareMenu] = useState<boolean>(false);
  const [showShareMenu, setShowShareMenu] = useState<boolean>(false);
  const [mirrorOrder, setMirrorOrder] = useState<string[]>([]);

  // UI & Preferences
  const { cutscenesEnabled, toggleCutscenes, setCutscenesEnabled } =
    useCutscenesPreference('fate-of-the-fellowship');
  const [peekBoard, setPeekBoard] = useState<boolean>(false);
  const [handOpen, setHandOpen] = useState<boolean>(true);
  const [logOpen, setLogOpen] = useState<boolean>(false);
  const [inspectTarget, setInspectTarget] = useState<InspectTarget | null>(null);
  const [hotkeysOpen, setHotkeysOpen] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1);
  const [focusedLocationId, setFocusedLocationId] = useState<LocationId | null>(null);
  const [aiToast, setAiToast] = useState<string | null>(null);
  const [dismissedEventId, setDismissedEventId] = useState<string | null>(null);
  const [rollAnimTick, setRollAnimTick] = useState<number>(1);
  // Phones: pinch / drag map, status strip with a details sheet, and a thumb dock.
  const isPhone = useIsPhone();
  const isPhoneLandscape = useIsPhoneLandscape();
  const isTouch = useIsTouch();
  const mapRef = useRef<PanZoomHandle>(null);
  const lastFocusRef = useRef<PanZoomRect | null>(null);
  const [phoneSheet, setPhoneSheet] = useState<PhoneSheet | null>(null);
  const [discardPick, setDiscardPick] = useState<string | null>(null);
  // Online: someone in a running room with no seat chose to just watch.
  const [watchOnly, setWatchOnly] = useState<boolean>(false);
  const aiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // LAN multiplayer room sync
  const lan = useLanRoom<FateGameState>({
    gameType: 'fate-of-the-fellowship',
    initialRoomCode,
    maxPlayers: 4,
    setLocalState: setGameState,
    onStateSync: (synced) => {
      if (synced) {
        setGameState(synced);
      }
    },
  });
  useSeedForOneGame(gameState, lan.roomId, setSeedText);

  const isLanActive = Boolean(lan.roomId);
  const isLanHost = !isLanActive || !lan.lobby || lan.lobby.hostClientId === lan.clientId;

  const dispatchAction = useCallback(
    (action: FateAction) => {
      if (action.type === 'ATTACK' || action.type === 'BATTLE_REROLL' || action.type === 'SEARCH_REROLL') {
        setRollAnimTick((n) => n + 1);
      }
      if (isLanActive) {
        lan.mutateShared((prev) => applyAction(prev, action));
      } else {
        setGameState((prev) => (prev ? applyAction(prev, action) : prev));
      }
    },
    [isLanActive, lan]
  );

  // Sync setup mode / player count changes cleanly
  const handleSelectMode = (mode: GameMode, count = setupPlayerCount) => {
    setSetupMode(mode);
    const nextCount = mode === 'solo' ? 1 : Math.max(2, Math.min(4, count));
    setSetupPlayerCount(nextCount);
    setSetupSeats(makeDefaultSeats(mode, nextCount));
  };

  const handleCycleHero = (seatIdx: number, slotIdx: number) => {
    // Keep Frodo & Sam locked in seat 0 slot 0!
    if (seatIdx === 0 && slotIdx === 0) return;
    setSetupSeats((prev) => {
      const used = new Set(prev.flatMap((s) => s.characterIds));
      const curr = prev[seatIdx].characterIds[slotIdx];
      used.delete(curr);
      const startIdx = CHARACTER_IDS.indexOf(curr);
      let nextHero = curr;
      for (let step = 1; step <= CHARACTER_IDS.length; step += 1) {
        const cand = CHARACTER_IDS[(startIdx + step) % CHARACTER_IDS.length];
        if (!used.has(cand)) {
          nextHero = cand;
          break;
        }
      }
      return prev.map((s, si) =>
        si !== seatIdx
          ? s
          : {
              ...s,
              characterIds: s.characterIds.map((c, ci) => (ci === slotIdx ? nextHero : c)),
            }
      );
    });
  };

  const handleStartLocalGame = () => {
    const seed = resolveGameSeed(seedText);
    const config: SetupConfig = {
      seed,
      mode: setupMode,
      difficulty: setupDifficulty,
      playerCount: setupSeats.length,
      seats: setupSeats,
    };
    const initial = createInitialGame(config);
    setGameState(initial);
    setSelectedCharId(initial.players[0]?.characterIds[0] ?? 'frodo-sam');
    setTargeting(null);
    setPeekBoard(false);
    setInspectTarget(null);
    setDismissedEventId(null);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  // The host opens a lobby first. Friends join it, then the host begins and everyone gets a seat.
  const lobbyPlan = useMemo(
    () => ({ mode: setupMode, difficulty: setupDifficulty, seats: setupSeats }),
    [setupMode, setupDifficulty, setupSeats]
  );

  const handleCreateLanRoom = async () => {
    await lan.createLobby(randomRoomCode(), setupSeats[0]?.name || 'Host', lobbyPlan);
  };

  // Keep the lobby's seat plan current, so friends see which heroes they will play.
  const publishPlan = lan.updateSettings;
  const isLobbyHost = Boolean(lan.roomId && lan.phase === 'lobby' && lan.lobby && lan.lobby.hostClientId === lan.clientId);
  useEffect(() => {
    if (isLobbyHost) void publishPlan(lobbyPlan);
  }, [isLobbyHost, lobbyPlan, publishPlan]);

  const handleStartLanQuest = async () => {
    if (!lan.lobby) return;
    const { seats, owners } = assignLanSeats(setupSeats, lan.lobby.members);
    const initial = createInitialGame({
      seed: resolveGameSeed(seedText),
      mode: setupMode,
      difficulty: setupDifficulty,
      playerCount: seats.length,
      seats,
    });
    const started = await lan.startGame(initial, owners);
    if (started) {
      setSelectedCharId(initial.players[0]?.characterIds[0] ?? 'frodo-sam');
      setTargeting(null);
      setPeekBoard(false);
      setInspectTarget(null);
      setDismissedEventId(null);
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  };

  const handleJoinLanRoom = async () => {
    if (!joinCodeInput.trim()) return;
    // No name yet: the room numbers newcomers, and they can rename themselves in the lobby.
    await lan.joinRoom(joinCodeInput.trim(), '');
  };

  const handleLeaveLanRoom = () => {
    void lan.leaveRoom();
  };

  const handleClaimSeat = async (seatIdx: number) => {
    // A forced claim lets a player whose tab closed take their own seat back.
    await lan.claimSeat(String(seatIdx), true);
    setWatchOnly(false);
  };

  const handleNewGame = () => {
    if (isLanActive) {
      void lan.leaveRoom();
    }
    setWatchOnly(false);
    setGameState(null);
    setTargeting(null);
    setPeekBoard(false);
    setInspectTarget(null);
    setAiToast(null);
  };

  // Derive active turn context safely
  const activeSeat = gameState ? gameState.players[gameState.activePlayerIndex] : null;
  const isAiControllingNow = useMemo(() => {
    if (!gameState || gameState.status !== 'playing') return false;
    if (gameState.pendingPrompt) {
      const p = gameState.pendingPrompt;
      if (p.kind === 'battle-mitigate') return Boolean(gameState.players[p.battle.actorPlayerIndex]?.isAi);
      if (p.kind === 'search-mitigate') return Boolean(gameState.players[p.search.actorPlayerIndex]?.isAi);
      if (p.kind === 'discard-to-limit') return Boolean(gameState.players[p.playerIndex]?.isAi);
      if (p.kind === 'mirror-reorder') return Boolean(gameState.players[p.playerIndex]?.isAi);
    }
    return Boolean(activeSeat?.isAi);
  }, [gameState, activeSeat]);

  const canActLocally = useMemo(() => {
    if (!gameState || gameState.status !== 'playing') return false;
    if (isAiControllingNow) return false;
    if (!isLanActive) return true;
    const controlled = lan.controlledPlayerId;
    if (!controlled) return false;
    return Number(controlled) === gameState.activePlayerIndex;
  }, [gameState, isAiControllingNow, isLanActive, lan.controlledPlayerId]);

  // A pending decision belongs to one seat. Online, only that seat's owner answers it;
  // everyone else sees who the table is waiting for.
  const promptSeatIdx = useMemo<number | null>(() => {
    const p = gameState?.pendingPrompt;
    if (!p) return null;
    if (p.kind === 'battle-mitigate') return p.battle.actorPlayerIndex;
    if (p.kind === 'search-mitigate') return p.search.actorPlayerIndex;
    return p.playerIndex;
  }, [gameState?.pendingPrompt]);
  const canAnswerPrompt =
    !isAiControllingNow &&
    (!isLanActive || (lan.controlledPlayerId !== null && Number(lan.controlledPlayerId) === promptSeatIdx));
  const waitingOnText = (() => {
    const p = gameState?.pendingPrompt;
    if (!isLanActive || !p || promptSeatIdx === null || isAiControllingNow || canAnswerPrompt) return null;
    const who = gameState?.players[promptSeatIdx]?.name ?? 'another player';
    const what =
      p.kind === 'battle-mitigate'
        ? 'finish the battle'
        : p.kind === 'search-mitigate'
          ? 'finish the search'
          : p.kind === 'discard-to-limit'
            ? `discard down to ${HAND_LIMIT} cards`
            : p.kind === 'mirror-reorder'
              ? 'reorder the Mirror cards'
              : 'choose a target';
    return `Waiting for ${who} to ${what}…`;
  })();
  const needsSeat = Boolean(isLanActive && lan.phase === 'playing' && gameState && !lan.controlledPlayerId);

  // Someone who took over an AI companion's seat plays it from now on: the AI stops.
  // This runs once the room confirms the seat, with fresh state (a retry happens on the next update).
  const { mutateShared } = lan;
  const takeoverRef = useRef<{ seat: string; at: number } | null>(null);
  useEffect(() => {
    const seat = lan.controlledPlayerId;
    if (!isLanActive || !gameState || seat === null) return;
    const idx = Number(seat);
    if (!gameState.players[idx]?.isAi) return;
    // One request at a time: room updates can arrive before the room has answered the first one.
    const last = takeoverRef.current;
    if (last && last.seat === seat && Date.now() - last.at < 3000) return;
    takeoverRef.current = { seat, at: Date.now() };
    mutateShared((prev) => ({
      ...prev,
      players: prev.players.map((pl, i) => (i === idx ? { ...pl, isAi: false } : pl)),
    }));
  }, [isLanActive, gameState, lan.controlledPlayerId, mutateShared]);

  // Keep selectedCharId synced with active seat
  useEffect(() => {
    if (!gameState || !activeSeat) return;
    if (
      !selectedCharId ||
      !activeSeat.characterIds.includes(selectedCharId) ||
      getCharacterRemainingActions(gameState, selectedCharId) <= 0
    ) {
      const preferred =
        gameState.activeTurnCharacterId &&
        activeSeat.characterIds.includes(gameState.activeTurnCharacterId) &&
        getCharacterRemainingActions(gameState, gameState.activeTurnCharacterId) > 0
          ? gameState.activeTurnCharacterId
          : activeSeat.characterIds.find((c) => getCharacterRemainingActions(gameState, c) > 0) ??
            activeSeat.characterIds[0] ??
            null;
      setSelectedCharId(preferred);
    }
  }, [gameState, activeSeat, selectedCharId]);

  // Keep mirrorOrder synced when Mirror of Galadriel prompt opens
  useEffect(() => {
    if (gameState?.pendingPrompt?.kind === 'mirror-reorder') {
      setMirrorOrder(gameState.pendingPrompt.cardUids);
    }
  }, [gameState?.pendingPrompt]);

  // Reset travel sliders when switching character
  useEffect(() => {
    setTravelTroops(0);
    setTravelCloaks(0);
    setTargeting(null);
    setShowPrepareMenu(false);
    setShowShareMenu(false);
  }, [selectedCharId, gameState?.activePlayerIndex, gameState?.phase]);

  // Active cutscene event (respects Cutscenes ON/OFF toggle)
  const activeShadowEventCutscene = useMemo(() => {
    if (!gameState || !cutscenesEnabled) return null;
    const ev = gameState.lastShadowEvent;
    if (!ev || ev.id === dismissedEventId) return null;
    if (ev.kind === 'shadow-card') return null; // keep routine shadow card draws crisp in HUD, popup for major events!
    return ev;
  }, [gameState, cutscenesEnabled, dismissedEventId]);

  // AI automated turn runner (host-only in LAN, pauses while human cutscene open!)
  useEffect(() => {
    if (aiTimerRef.current) {
      clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (!gameState || gameState.status !== 'playing') return;
    if (!isAiControllingNow || !isLanHost) return;
    // Event cutscenes wait behind a pending prompt, so the AI must answer its own prompt first
    // (pausing here as well would leave both waiting for each other).
    if (activeShadowEventCutscene && !gameState.pendingPrompt) return;

    aiTimerRef.current = setTimeout(() => {
      try {
        const nextAction = chooseAiAction(gameState);
        const nextState = applyAction(gameState, nextAction);
        const latestLog = nextState.log[0]?.text;
        if (latestLog) {
          setAiToast(latestLog);
        }
        dispatchAction(nextAction);
      } catch (err) {
        console.error('Fate of the Fellowship AI error:', err);
      }
    }, 520);

    return () => {
      if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
    };
  }, [gameState, isAiControllingNow, isLanHost, activeShadowEventCutscene, dispatchAction]);

  // Auto-fade AI toast after 3.4s
  useEffect(() => {
    if (!aiToast) return;
    const t = setTimeout(() => setAiToast(null), 3400);
    return () => clearTimeout(t);
  }, [aiToast]);

  // Compute legal highlighted locations for active targeting mode
  const highlightLocations = useMemo<Set<LocationId>>(() => {
    const set = new Set<LocationId>();
    if (!gameState || !targeting || !canActLocally) return set;

    if (targeting.kind === 'travel' && selectedCharId) {
      const origin = gameState.characters[selectedCharId]?.location;
      if (origin) {
        for (const n of LOCATIONS[origin].connections) set.add(n);
      }
    } else if (targeting.kind === 'ability') {
      const cid = targeting.characterId;
      const origin = gameState.characters[cid]?.location;
      if (cid === 'gandalf' && origin) {
        for (const id of LOCATION_IDS) {
          if (gameState.locations[id].hasHaven && id !== origin) set.add(id);
        }
      } else if (cid === 'legolas' && origin) {
        if (gameState.locations[origin].shadowTroops > 0) set.add(origin);
        for (const n of LOCATIONS[origin].connections) {
          if (gameState.locations[n].shadowTroops > 0) set.add(n);
        }
      } else if (cid === 'eomer' && origin) {
        for (const n of LOCATIONS[origin].connections) set.add(n);
      }
    } else if (targeting.kind === 'event') {
      if (
        targeting.eventId === 'eagles-of-the-misty-mountains' ||
        targeting.eventId === 'lighting-the-beacons'
      ) {
        for (const id of LOCATION_IDS) {
          if (gameState.locations[id].hasHaven) set.add(id);
        }
      } else if (targeting.eventId === 'anduril-reforged') {
        for (const id of LOCATION_IDS) {
          if (gameState.locations[id].shadowTroops > 0) set.add(id);
        }
      }
    }
    return set;
  }, [gameState, targeting, selectedCharId, canActLocally]);

  const handleLocationClick = useCallback(
    (locId: LocationId) => {
      if (!gameState) return;
      setFocusedLocationId(locId);

      if (targeting && highlightLocations.has(locId) && canActLocally) {
        if (targeting.kind === 'travel' && selectedCharId) {
          const origin = gameState.characters[selectedCharId].location;
          const merryHere =
            selectedCharId !== 'merry-pippin' &&
            gameState.characters['merry-pippin']?.location === origin;
          dispatchAction({
            type: 'TRAVEL',
            characterId: selectedCharId,
            destination: locId,
            bringTroops: travelTroops,
            cloaksToSpend: selectedCharId === 'frodo-sam' ? travelCloaks : 0,
            bringCompanionId: merryHere ? 'merry-pippin' : undefined,
          });
          setTargeting(null);
          return;
        }
        if (targeting.kind === 'ability') {
          dispatchAction({
            type: 'USE_CHARACTER_ABILITY',
            characterId: targeting.characterId,
            targetLocation: locId,
          });
          setTargeting(null);
          return;
        }
        if (targeting.kind === 'event') {
          dispatchAction({
            type: 'PLAY_EVENT',
            playerIndex: targeting.playerIndex,
            cardUid: targeting.cardUid,
            targetLocation: locId,
            targetCharacterId: selectedCharId ?? undefined,
          });
          setTargeting(null);
          return;
        }
      }

      // Default: open rich Location Inspector pop-up!
      setInspectTarget({ kind: 'location', locationId: locId });
    },
    [gameState, targeting, highlightLocations, canActLocally, selectedCharId, travelTroops, travelCloaks, dispatchAction]
  );

  // Phone map: follow the player's own hero or the places they can pick. While somebody else is
  // playing the last rectangle is kept, so the map never moves under the player's finger.
  const phoneFocusRect = useMemo<PanZoomRect | null>(() => {
    if (!isPhone || !gameState) return null;
    const seat = gameState.players[gameState.activePlayerIndex];
    if (canActLocally && selectedCharId && seat.characterIds.includes(selectedCharId)) {
      const here = gameState.characters[selectedCharId].location;
      lastFocusRef.current =
        targeting && highlightLocations.size > 0
          ? fateLocationsRect([...(targeting.kind === 'event' ? [] : [here]), ...highlightLocations], 260, 200)
          : fateLocationsRect([here]);
    } else if (!lastFocusRef.current) {
      const mine = gameState.players.find((p) => !p.isAi) ?? gameState.players[0];
      lastFocusRef.current = fateLocationsRect([gameState.characters[mine.characterIds[0]].location]);
    }
    return lastFocusRef.current;
  }, [isPhone, gameState, canActLocally, selectedCharId, targeting, highlightLocations]);

  // Turning the phone resets the map view; look at the same place again afterwards.
  useEffect(() => {
    const t = setTimeout(() => {
      if (lastFocusRef.current) mapRef.current?.focus(lastFocusRef.current);
    }, 80);
    return () => clearTimeout(t);
  }, [isPhoneLandscape]);

  // Global Keyboard-First Hotkeys (guarded with isTypingInInput)
  useEffect(() => {
    if (!gameState) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key;
      const lower = key.toLowerCase();

      if (key === '?') {
        e.preventDefault();
        setHotkeysOpen((o) => !o);
        return;
      }

      if (key === 'Escape') {
        if (hotkeysOpen) {
          e.preventDefault();
          setHotkeysOpen(false);
          return;
        }
        if (inspectTarget) {
          e.preventDefault();
          setInspectTarget(null);
          return;
        }
        if (peekBoard) {
          e.preventDefault();
          setPeekBoard(false);
          return;
        }
        if (targeting) {
          e.preventDefault();
          setTargeting(null);
          return;
        }
        if (logOpen) {
          e.preventDefault();
          setLogOpen(false);
          return;
        }
        return;
      }

      if (lower === 'p') {
        if (gameState.pendingPrompt || activeShadowEventCutscene) {
          e.preventDefault();
          setPeekBoard((p) => !p);
          return;
        }
      }

      if (lower === 'h') {
        e.preventDefault();
        setHandOpen((o) => !o);
        return;
      }
      if (lower === 'l') {
        e.preventDefault();
        setLogOpen((o) => !o);
        return;
      }
      if (lower === 'g') {
        e.preventDefault();
        setInspectTarget((prev) => (prev?.kind === 'rules' ? null : { kind: 'rules', tab: 'rules' }));
        return;
      }
      if (lower === 'i' && focusedLocationId) {
        e.preventDefault();
        setInspectTarget({ kind: 'location', locationId: focusedLocationId });
        return;
      }
      if (key === '+' || key === '=') {
        e.preventDefault();
        setZoom((z) => Math.min(2.1, Number((z + 0.15).toFixed(2))));
        return;
      }
      if (key === '-') {
        e.preventDefault();
        setZoom((z) => Math.max(0.85, Number((z - 0.15).toFixed(2))));
        return;
      }
      if (key === '0') {
        e.preventDefault();
        setZoom(1);
        return;
      }

      // Cycle board locations with Arrows / Tab
      if (key === 'ArrowRight' || key === 'ArrowDown' || (key === 'Tab' && !e.shiftKey)) {
        const pool = highlightLocations.size > 0 ? Array.from(highlightLocations) : [...LOCATION_IDS];
        if (pool.length > 0) {
          e.preventDefault();
          const idx = focusedLocationId ? pool.indexOf(focusedLocationId) : -1;
          setFocusedLocationId(pool[(idx + 1) % pool.length]);
        }
        return;
      }
      if (key === 'ArrowLeft' || key === 'ArrowUp' || (key === 'Tab' && e.shiftKey)) {
        const pool = highlightLocations.size > 0 ? Array.from(highlightLocations) : [...LOCATION_IDS];
        if (pool.length > 0) {
          e.preventDefault();
          const idx = focusedLocationId ? pool.indexOf(focusedLocationId) : 0;
          setFocusedLocationId(pool[(idx - 1 + pool.length) % pool.length]);
        }
        return;
      }

      // Number keys 1..4 switch active seat's hero during action phase
      if (canActLocally && !gameState.pendingPrompt && /^[1-4]$/.test(key) && activeSeat) {
        const idx = Number(key) - 1;
        const cid = activeSeat.characterIds[idx];
        if (cid && getCharacterRemainingActions(gameState, cid) > 0) {
          e.preventDefault();
          setSelectedCharId(cid);
          dispatchAction({ type: 'SELECT_ACTIVE_CHARACTER', characterId: cid });
        }
        return;
      }

      // Enter confirms focused target or advances draw/shadow phase
      if (key === 'Enter' && canActLocally && !inspectTarget && !hotkeysOpen) {
        if (targeting && focusedLocationId && highlightLocations.has(focusedLocationId)) {
          e.preventDefault();
          handleLocationClick(focusedLocationId);
          return;
        }
        if (!gameState.pendingPrompt && gameState.phase === 'draw') {
          e.preventDefault();
          dispatchAction({ type: 'DRAW_PLAYER_CARDS' });
          return;
        }
        if (!gameState.pendingPrompt && gameState.phase === 'shadow') {
          e.preventDefault();
          dispatchAction({ type: 'DRAW_NEXT_SHADOW_CARD' });
          return;
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    gameState,
    hotkeysOpen,
    inspectTarget,
    peekBoard,
    targeting,
    logOpen,
    activeShadowEventCutscene,
    focusedLocationId,
    highlightLocations,
    canActLocally,
    activeSeat,
    handleLocationClick,
    dispatchAction,
  ]);

  // Menu actions (must be constructed above early returns)
  const menuActions: GameMenuAction[] = useMemo(
    () => [
      {
        id: 'cutscenes',
        label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`,
        icon: <Film size={15} />,
        badge: cutscenesEnabled ? 'ON' : 'OFF',
        keepOpen: true,
        onClick: toggleCutscenes,
      },
      {
        id: 'rules',
        label: isTouch ? 'Rules, Heroes & Dice' : 'Rules, Heroes & Dice (G)',
        icon: <BookOpen size={15} />,
        onClick: () => setInspectTarget({ kind: 'rules', tab: 'rules' }),
      },
      ...(isTouch
        ? []
        : [
            {
              id: 'hotkeys',
              label: 'Keyboard Hotkeys (?)',
              icon: <Keyboard size={15} />,
              onClick: () => setHotkeysOpen(true),
            },
          ]),
      {
        id: 'chronicle',
        label: isTouch ? 'Chronicle Log' : 'Chronicle Log (L)',
        icon: <ScrollText size={15} />,
        onClick: () => setLogOpen((o) => !o),
      },
      ...(needsSeat
        ? [{ id: 'seat', label: 'Take a Seat', icon: <UserPlus size={15} />, onClick: () => setWatchOnly(false) }]
        : []),
    ],
    [cutscenesEnabled, toggleCutscenes, isTouch, needsSeat]
  );

  // =========================================================================
  // PRE-GAME SETUP LOBBY
  // =========================================================================
  if (!gameState) {
    return (
      <FateSetupScreen
        lan={lan}
        isLanHost={isLanHost}
        isTouch={isTouch}
        setupMode={setupMode}
        setupPlayerCount={setupPlayerCount}
        setupDifficulty={setupDifficulty}
        setSetupDifficulty={setSetupDifficulty}
        setupSeats={setupSeats}
        setSetupSeats={setSetupSeats}
        seedText={seedText}
        setSeedText={setSeedText}
        joinCodeInput={joinCodeInput}
        setJoinCodeInput={setJoinCodeInput}
        onSelectMode={handleSelectMode}
        onCycleHero={handleCycleHero}
        onStartLocalGame={handleStartLocalGame}
        onCreateLanRoom={handleCreateLanRoom}
        onStartLanQuest={handleStartLanQuest}
        onJoinLanRoom={handleJoinLanRoom}
        onLeaveLanRoom={handleLeaveLanRoom}
        onBackHome={onBackHome}
      />
    );
  }

  // =========================================================================
  // ACTIVE GAME COMPUTED VALUES
  // =========================================================================
  const curSeat = gameState.players[gameState.activePlayerIndex];
  const curCharId = selectedCharId ?? curSeat.characterIds[0];
  const curCharState = gameState.characters[curCharId];
  const curCharDef = CHARACTERS[curCharId];
  const curLocState = gameState.locations[curCharState.location];
  const curLocDef = LOCATIONS[curCharState.location];
  const curCharActions = getCharacterRemainingActions(gameState, curCharId);
  const totalActionsLeft = getTotalActionsLeftThisTurn(gameState);

  const maxCarryTroops = Math.min(
    curCharId === 'aragorn' || curCharId === 'eomer' ? 3 : 2,
    curLocState.friendlyTroops
  );
  const maxAttackDice = Math.min(3, curLocState.friendlyTroops);
  const canAttackHere =
    canActLocally &&
    gameState.phase === 'actions' &&
    !gameState.pendingPrompt &&
    curCharActions > 0 &&
    curLocState.friendlyTroops > 0 &&
    curLocState.shadowTroops > 0;
  const canPrepareHere =
    canActLocally &&
    gameState.phase === 'actions' &&
    !gameState.pendingPrompt &&
    curCharActions > 0 &&
    curLocState.hasHaven;
  const canMusterHere =
    canActLocally &&
    gameState.phase === 'actions' &&
    !gameState.pendingPrompt &&
    curCharActions > 0 &&
    gameState.friendlySupply > 0 &&
    (curLocState.hasHaven || curSeat.tokens.valor > 0);
  const canCaptureHere =
    canActLocally &&
    gameState.phase === 'actions' &&
    !gameState.pendingPrompt &&
    curCharActions > 0 &&
    curLocState.hasShadowStronghold &&
    curLocState.shadowTroops === 0 &&
    (curLocState.friendlyTroops > 0 || curSeat.tokens.valor > 0);

  const readyObjectivesHere = gameState.objectives.filter(
    (o) => !o.completed && getObjectiveReadiness(gameState, curCharId, o.id).canComplete
  );

  // Shareable teammates at same location (or same Region if Gandalf involved)
  const sharePartners = gameState.players.filter((p) => {
    if (p.index === curSeat.index) return false;
    return p.characterIds.some((cid) => {
      const otherLoc = gameState.characters[cid].location;
      if (otherLoc === curCharState.location) return true;
      if (
        (curCharId === 'gandalf' || cid === 'gandalf') &&
        LOCATIONS[otherLoc].region === curLocDef.region
      ) {
        return true;
      }
      return false;
    });
  });

  // Character ability availability
  const abilityAvailable = (() => {
    if (!canActLocally || gameState.phase !== 'actions' || gameState.pendingPrompt) return false;
    if (curCharState.abilityUsedThisTurn) return false;
    switch (curCharId) {
      case 'frodo-sam':
        return curLocState.hasHaven;
      case 'gandalf':
        return LOCATION_IDS.some((id) => gameState.locations[id].hasHaven && id !== curCharState.location);
      case 'aragorn':
      case 'faramir':
        return curLocState.shadowTroops > 0;
      case 'legolas':
        return (
          curLocState.shadowTroops > 0 ||
          curLocDef.connections.some((n) => gameState.locations[n].shadowTroops > 0)
        );
      case 'gimli':
      case 'boromir':
        return gameState.friendlySupply > 0;
      case 'merry-pippin':
      case 'arwen':
      case 'eomer':
      case 'eowyn':
        return true;
      case 'galadriel':
        return gameState.shadowDeck.length > 0;
      case 'elrond':
        return gameState.playerDiscard.some((c) => c.kind === 'region');
    }
  })();

  const handleTriggerAbility = () => {
    if (!abilityAvailable) return;
    if (curCharId === 'gandalf' || curCharId === 'legolas' || curCharId === 'eomer') {
      setTargeting({ kind: 'ability', characterId: curCharId });
      return;
    }
    dispatchAction({ type: 'USE_CHARACTER_ABILITY', characterId: curCharId });
  };

  const nextShadowBanner = getNextShadowBanner(gameState);
  const completedObjCount = gameState.objectives.filter((o) => o.completed).length;

  const targetingHint = targeting
    ? targeting.kind === 'travel'
      ? `Select an adjacent glowing location for ${curCharDef.name} to Travel (Arrows/Tab + Enter, Esc to cancel)`
      : targeting.kind === 'ability'
        ? `Select a glowing target location for ${curCharDef.abilityName} (Esc to cancel)`
        : `Select a glowing target location for ${EVENT_CARDS[targeting.eventId as keyof typeof EVENT_CARDS]?.title ?? 'Event'} (Esc to cancel)`
    : null;

  const gameMenu = (
    <GameMenu
      theme="burgundy"
      seed={gameState.seed}
      lan={
        isLanActive
          ? {
              roomId: lan.roomId,
              connected: lan.connected,
              clientsCount: lan.clientsCount,
            }
          : null
      }
      infoItems={[
        {
          id: 'diff',
          label: `${DIFFICULTY_CONFIG[gameState.difficulty].label} · Round ${gameState.round}`,
        },
        {
          id: 'supply',
          label: `Supply: ${gameState.friendlySupply} Free · ${gameState.shadowSupply} Shadow`,
        },
      ]}
      actions={menuActions}
      onNewGame={handleNewGame}
      onBackHome={onBackHome}
    />
  );

  // =========================================================================
  // PHONE LAYOUT (same state and actions, arranged for one thumb)
  // =========================================================================
  const spent = curCharActions <= 0 ? 'No actions left' : null;
  const phoneLocks: PhoneLocks = {
    travel: spent,
    prepare: spent ?? (canPrepareHere ? null : 'Needs a Haven'),
    muster:
      spent ??
      (canMusterHere ? null : gameState.friendlySupply <= 0 ? 'No troops left' : 'Haven or Valor'),
    attack:
      spent ??
      (canAttackHere ? null : curLocState.shadowTroops <= 0 ? 'No foe here' : 'No troops here'),
    capture:
      spent ??
      (canCaptureHere
        ? null
        : !curLocState.hasShadowStronghold
          ? 'No Stronghold'
          : curLocState.shadowTroops > 0
            ? 'Clear foes first'
            : 'Troop or Valor'),
    share:
      spent ??
      (sharePartners.length === 0
        ? gameState.players.length === 1
          ? 'Solo game'
          : 'No ally here'
        : curSeat.hand.length === 0
          ? 'No cards'
          : null),
    ability: abilityAvailable
      ? null
      : curCharState.abilityUsedThisTurn
        ? 'Used this turn'
        : curCharId === 'frodo-sam' || curCharId === 'gandalf'
          ? 'Needs a Haven'
          : curCharId === 'aragorn' || curCharId === 'faramir' || curCharId === 'legolas'
            ? 'No foe in reach'
            : curCharId === 'gimli' || curCharId === 'boromir'
              ? 'No troops left'
              : curCharId === 'elrond'
                ? 'No discards'
                : 'Not available',
  };
  const localSeat =
    (isLanActive && lan.controlledPlayerId ? gameState.players[Number(lan.controlledPlayerId)] : null) ??
    gameState.players.find((p) => !p.isAi) ??
    curSeat;
  const handSeat = canActLocally ? curSeat : localSeat;
  const phoneTargetId = focusedLocationId && highlightLocations.has(focusedLocationId) ? focusedLocationId : null;

  const startPhoneTravel = (dest: LocationId | null = null) => {
    setTravelTroops(0);
    setTravelCloaks(0);
    setFocusedLocationId(dest);
    setInspectTarget(null);
    setTargeting({ kind: 'travel' });
  };
  const startEvent = (card: PlayerCard) => {
    if (!card.eventId) return;
    if (EVENT_CARDS[card.eventId].needsLocation) {
      setFocusedLocationId(null);
      setTargeting({ kind: 'event', playerIndex: curSeat.index, cardUid: card.uid, eventId: card.eventId });
    } else {
      dispatchAction({ type: 'PLAY_EVENT', playerIndex: curSeat.index, cardUid: card.uid });
    }
  };
  const showOnMap = (locId: LocationId) => {
    setPhoneSheet(null);
    setFocusedLocationId(locId);
    mapRef.current?.focus(fateLocationsRect([locId]));
  };

  /** The button at the foot of a tapped card or place. */
  const phoneInspectAction = (() => {
    if (!isPhone || !inspectTarget || gameState.status !== 'playing' || gameState.pendingPrompt) return null;
    if (inspectTarget.kind === 'location') {
      const dest = inspectTarget.locationId;
      if (!canActLocally || gameState.phase !== 'actions' || targeting) return null;
      if (!curLocDef.connections.includes(dest)) return null;
      return {
        label: `Travel here with ${curCharDef.name}`,
        lock: spent ? `${curCharDef.name}: no actions left` : null,
        onClick: () => startPhoneTravel(dest),
      };
    }
    if (inspectTarget.kind === 'card') {
      const { card } = inspectTarget;
      if (!handSeat.hand.some((c) => c.uid === card.uid)) return null;
      const notYourTurn = canActLocally ? null : 'Wait for your turn';
      if (card.kind === 'event') {
        return {
          label: 'Play event (free)',
          lock:
            notYourTurn ??
            (card.eventId === 'horn-of-the-mark' && gameState.phase !== 'actions'
              ? 'Only while you are taking actions'
              : card.eventId === 'anduril-reforged' && !LOCATION_IDS.some((id) => gameState.locations[id].shadowTroops > 0)
                ? 'There are no Shadow troops on the map'
                : null),
          onClick: () => {
            setInspectTarget(null);
            startEvent(card);
          },
        };
      }
      return {
        label: `Prepare with ${curCharDef.name} (1 action${card.region === curLocDef.region ? ', +1 bonus' : ''})`,
        lock:
          notYourTurn ??
          (gameState.phase !== 'actions'
            ? 'Only while you are taking actions'
            : phoneLocks.prepare === 'Needs a Haven'
              ? `${curCharDef.name} must be at a Haven to Prepare`
              : phoneLocks.prepare),
        onClick: () => {
          setInspectTarget(null);
          dispatchAction({ type: 'PREPARE', characterId: curCharId, cardUid: card.uid });
        },
      };
    }
    return null;
  })();

  const phoneTable = isPhone ? (
    <>
      <FatePhoneStatus state={gameState} menu={gameMenu} onSheet={setPhoneSheet} onLog={() => setLogOpen(true)} />
      <main className="fotf-ph-stage">
        <FateBoard
          state={gameState}
          selectedCharacterId={curCharId}
          highlightLocations={highlightLocations}
          focusedLocationId={focusedLocationId}
          targetingHint={null}
          zoom={1}
          onZoomChange={setZoom}
          onLocationClick={(locId) => {
            // Choosing a place selects it; the dock's big button commits.
            if (targeting && highlightLocations.has(locId)) setFocusedLocationId(locId);
            else {
              if (!targeting) setFocusedLocationId(locId);
              setInspectTarget({ kind: 'location', locationId: locId });
            }
          }}
          onInspectLocation={(locId) => setInspectTarget({ kind: 'location', locationId: locId })}
          phoneMap
          phoneMapRef={mapRef}
          phoneFocusRect={phoneFocusRect}
        />
        <div className="fotf-ph-zoom">
          <button type="button" aria-label="Zoom in map" onClick={() => mapRef.current?.zoomBy(1.35)}>
            <Plus size={18} />
          </button>
          <button type="button" aria-label="Zoom out map" onClick={() => mapRef.current?.zoomBy(1 / 1.35)}>
            <Minus size={18} />
          </button>
          <button type="button" aria-label="Show the whole map" onClick={() => mapRef.current?.reset()}>
            <Maximize size={17} />
          </button>
        </div>
      </main>
      <FatePhoneDock
        state={gameState}
        curCharId={curCharId}
        handSeat={handSeat}
        canAct={canActLocally}
        waitingOn={waitingOnText}
        isAiTurn={isAiControllingNow}
        locks={phoneLocks}
        readyObjectives={readyObjectivesHere.map((o) => o.id)}
        sharePartners={sharePartners}
        maxCarryTroops={maxCarryTroops}
        maxAttackDice={maxAttackDice}
        merryTagsAlong={
          curCharId !== 'merry-pippin' &&
          gameState.characters['merry-pippin']?.location === curCharState.location
        }
        targeting={
          targeting
            ? targeting.kind === 'travel'
              ? {
                  kind: 'travel',
                  title: 'Travel to',
                  prompt: `Where should ${curCharDef.name} go from ${curLocDef.name}?`,
                }
              : targeting.kind === 'ability'
                ? {
                    kind: 'ability',
                    title: curCharId === 'legolas' ? 'Shoot at' : 'Ride to',
                    prompt: `${curCharDef.abilityName}: pick a place`,
                  }
                : {
                    kind: 'event',
                    title:
                      targeting.eventId === 'eagles-of-the-misty-mountains'
                        ? 'Fly to'
                        : targeting.eventId === 'lighting-the-beacons'
                          ? 'Place troops at'
                          : 'Strike',
                    prompt:
                      targeting.eventId === 'eagles-of-the-misty-mountains'
                        ? `Eagles: which Haven should ${curCharDef.name} fly to?`
                        : `${EVENT_CARDS[targeting.eventId as keyof typeof EVENT_CARDS]?.title ?? 'Event'}: pick a place`,
                  }
            : null
        }
        targetIds={[...highlightLocations]}
        targetId={phoneTargetId}
        travelTroops={Math.min(travelTroops, maxCarryTroops)}
        travelCloaks={travelCloaks}
        handOpen={handOpen}
        onTravelTroops={setTravelTroops}
        onTravelCloaks={setTravelCloaks}
        onPickTarget={setFocusedLocationId}
        onConfirmTarget={() => {
          if (!phoneTargetId) return;
          handleLocationClick(phoneTargetId);
          setFocusedLocationId(null);
        }}
        onCancelTarget={() => setTargeting(null)}
        onStartTravel={() => startPhoneTravel()}
        onUseAbility={() => {
          setFocusedLocationId(null);
          handleTriggerAbility();
        }}
        onSelectHero={(cid) => {
          mapRef.current?.focus(fateLocationsRect([gameState.characters[cid].location]));
          if (cid === curCharId || getCharacterRemainingActions(gameState, cid) <= 0) return;
          setSelectedCharId(cid);
          dispatchAction({ type: 'SELECT_ACTIVE_CHARACTER', characterId: cid });
        }}
        onToggleHand={() => setHandOpen((o) => !o)}
        onInspect={setInspectTarget}
        onShowLocation={showOnMap}
        onNewGame={handleNewGame}
        dispatch={dispatchAction}
      />
      {phoneSheet && (
        <FatePhoneSheet
          state={gameState}
          tab={phoneSheet}
          curCharId={curCharId}
          onTab={setPhoneSheet}
          onClose={() => setPhoneSheet(null)}
          onInspect={setInspectTarget}
          onShowLocation={showOnMap}
        />
      )}
    </>
  ) : null;

  // =========================================================================
  // ACTIVE TABLETOP UI
  // =========================================================================
  return (
    <div
      className={`fotf-root fotf-active-tabletop${isPhone ? ' is-phone' : ''}`}
      style={{ backgroundImage: `url(${FOTF_ASSETS.playmat})` }}
    >
      {phoneTable ?? (
      <>
      {/* TIER 1: SLIM SINGLE-ROW TOP FLOW BAR */}
      <header className="fotf-topbar">
        <div className="fotf-topbar-left">
          <div className="fotf-brand-title">
            <Flame size={15} color="#f59e0b" />
            <span>Fate of the Fellowship</span>
            <span className="fotf-round-chip">R{gameState.round}</span>
          </div>
        </div>

        <div className="fotf-topbar-tracks">
          {/* Hope Track */}
          <div className="fotf-track-pill is-hope" title="Hope Track — if Hope falls to 0, Middle-earth falls to despair">
            <img className="fotf-tok-20" src={FOTF_ASSETS.minis.hopeStar} alt="Hope" />
            <span className="fotf-track-label">HOPE</span>
            <div className="fotf-hope-bar">
              <div
                className="fotf-hope-fill"
                style={{ width: `${(gameState.hope / gameState.maxHope) * 100}%` }}
              />
            </div>
            <strong>{gameState.hope}/{gameState.maxHope}</strong>
          </div>

          {/* Threat Track & Next Dual-Banner Preview */}
          <div className="fotf-track-pill is-threat" title="Threat Rate: Shadow cards drawn each turn + back banner of top Shadow card">
            <img className="fotf-tok-20" src={FOTF_ASSETS.minis.eye} alt="Threat" />
            <span className="fotf-track-label">THREAT {getThreatRate(gameState)}</span>
            <div className="fotf-threat-dots">
              {THREAT_TRACK.map((v, i) => (
                <span
                  key={i}
                  className={`fotf-threat-step${i === gameState.threatStep ? ' is-current' : i < gameState.threatStep ? ' is-past' : ''}`}
                >
                  {v}
                </span>
              ))}
            </div>
            <span className={`fotf-banner-tag is-${nextShadowBanner}`}>
              {nextShadowBanner === 'march' ? 'CRIMSON MARCH' : 'OBSIDIAN HUNT'}
            </span>
          </div>

          {/* Deck & Objectives Counter */}
          <div className="fotf-track-pill">
            <Flag size={13} color="#fde047" />
            <span>Objectives</span>
            <strong>{completedObjCount}/{gameState.objectives.length}</strong>
            <span className="fotf-sep">·</span>
            <span>Deck</span>
            <strong>{gameState.playerDeck.length}</strong>
          </div>
        </div>

        <div className="fotf-topbar-right">
          <button
            type="button"
            className="fotf-icon-pill-btn"
            onClick={() => setInspectTarget({ kind: 'rules', tab: 'rules' })}
            title="Rules, Heroes & Objectives (G)"
          >
            <BookOpen size={14} /> Guide <kbd>G</kbd>
          </button>
          <button
            type="button"
            className={`fotf-icon-pill-btn${logOpen ? ' is-active' : ''}`}
            onClick={() => setLogOpen((o) => !o)}
            title="Toggle Chronicle Log (L)"
          >
            <ScrollText size={14} /> Chronicle <kbd>L</kbd>
          </button>
          {gameMenu}
        </div>
      </header>

      {/* TIER 2: CONTEXTUAL ACTION & 4+1 HERO RIBBON */}
      <section className="fotf-action-ribbon" aria-label="Turn controls">
        {gameState.status !== 'playing' ? (
          <div className="fotf-ribbon-gameover">
            <Crown size={18} color={gameState.status === 'won' ? '#fde047' : '#ef4444'} />
            <strong>
              {gameState.status === 'won' ? 'VICTORY — THE ONE RING IS DESTROYED!' : 'DEFEAT — DARKNESS FALLS OVER MIDDLE-EARTH'}
            </strong>
            <span>{gameState.endReason}</span>
            <button type="button" className="fotf-btn-primary" onClick={handleNewGame}>
              Play Again
            </button>
          </div>
        ) : isAiControllingNow ? (
          <div className="fotf-ribbon-ai">
            <RefreshCw size={15} className="fotf-spin" />
            <strong>AI FELLOWSHIP TURN — {curSeat.name}</strong>
            <span>
              {gameState.phase === 'actions'
                ? `${curCharDef.name} planning Fellowship actions…`
                : gameState.phase === 'draw'
                  ? 'Drawing 2 Player Cards…'
                  : `Resolving Shadow Deck (${gameState.shadowCardsRemainingToDraw} remaining)…`}
            </span>
          </div>
        ) : gameState.phase === 'draw' ? (
          <div className="fotf-ribbon-phase">
            <span className="fotf-phase-kicker">PHASE 2 · DRAW</span>
            <strong>{curSeat.name}: Draw 2 Player Cards from the Quest Deck</strong>
            {canActLocally ? (
              <button
                type="button"
                className="fotf-btn-primary"
                onClick={() => dispatchAction({ type: 'DRAW_PLAYER_CARDS' })}
              >
                Draw 2 Cards <ArrowRight size={14} />
              </button>
            ) : (
              <span className="fotf-ribbon-wait">Waiting for {curSeat.name}…</span>
            )}
          </div>
        ) : gameState.phase === 'shadow' ? (
          <div className="fotf-ribbon-phase is-shadow-phase">
            <span className="fotf-phase-kicker is-crimson">PHASE 3 · SHADOW DECK</span>
            <strong>
              {gameState.shadowCardsRemainingToDraw} Shadow{' '}
              {gameState.shadowCardsRemainingToDraw === 1 ? 'card' : 'cards'} remaining · Next Mode:{' '}
              {nextShadowBanner === 'march' ? 'CRIMSON MARCH' : 'OBSIDIAN HUNT'}
            </strong>
            {canActLocally ? (
              <button
                type="button"
                className="fotf-btn-danger"
                onClick={() => dispatchAction({ type: 'DRAW_NEXT_SHADOW_CARD' })}
              >
                Draw Next Shadow Card <ArrowRight size={14} />
              </button>
            ) : (
              <span className="fotf-ribbon-wait">Waiting for {curSeat.name}…</span>
            )}
          </div>
        ) : (
          <div className="fotf-ribbon-actions-wrap">
            {/* 4+1 Hero Switcher */}
            <div className="fotf-hero-switcher">
              {curSeat.characterIds.map((cid, idx) => {
                const cDef = CHARACTERS[cid];
                const rem = getCharacterRemainingActions(gameState, cid);
                const isSelected = cid === curCharId;
                const roleTag =
                  gameState.primaryCharacterId === cid
                    ? 'PRIMARY'
                    : gameState.secondaryCharacterId === cid
                      ? 'SECONDARY'
                      : !gameState.primaryCharacterId
                        ? '4 ACT'
                        : '1 ACT';
                return (
                  <div key={cid} className={`fotf-hero-tab${isSelected ? ' is-selected' : ''}${rem === 0 ? ' is-spent' : ''}`}>
                    <button
                      type="button"
                      className="fotf-hero-tab-main"
                      onClick={() => {
                        setSelectedCharId(cid);
                        dispatchAction({ type: 'SELECT_ACTIVE_CHARACTER', characterId: cid });
                      }}
                    >
                      <img className="fotf-avatar-28" src={FOTF_ASSETS.portraits[cid]} alt={cDef.name} />
                      <div className="fotf-hero-tab-text">
                        <strong>{cDef.name}</strong>
                        <span>
                          {roleTag} · {rem} left
                        </span>
                      </div>
                      <kbd className="fotf-kbd-mini">{idx + 1}</kbd>
                    </button>
                    <button
                      type="button"
                      className="fotf-hero-info-btn"
                      onClick={() => setInspectTarget({ kind: 'character', characterId: cid })}
                      aria-label={`Inspect ${cDef.name}`}
                      title={`Inspect ${cDef.name}`}
                    >
                      <Info size={12} />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Action Buttons */}
            <div className="fotf-action-buttons">
              <button
                type="button"
                className={`fotf-act-btn${targeting?.kind === 'travel' ? ' is-active' : ''}`}
                disabled={curCharActions <= 0 || Boolean(gameState.pendingPrompt)}
                onClick={() => setTargeting(targeting?.kind === 'travel' ? null : { kind: 'travel' })}
              >
                <Compass size={14} /> Travel
              </button>

              {targeting?.kind === 'travel' && (
                <div className="fotf-inline-opts">
                  {maxCarryTroops > 0 && (
                    <label className="fotf-mini-control">
                      <span>Lead Troops:</span>
                      <select
                        value={travelTroops}
                        onChange={(e) => setTravelTroops(Number(e.target.value))}
                      >
                        {Array.from({ length: maxCarryTroops + 1 }, (_, i) => (
                          <option key={i} value={i}>
                            {i}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {curCharId === 'frodo-sam' && curSeat.tokens.cloak > 0 && (
                    <label className="fotf-mini-control">
                      <span>Spend Cloaks:</span>
                      <select
                        value={travelCloaks}
                        onChange={(e) => setTravelCloaks(Number(e.target.value))}
                      >
                        {Array.from({ length: Math.min(4, curSeat.tokens.cloak) + 1 }, (_, i) => (
                          <option key={i} value={i}>
                            {i}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              )}

              <button
                type="button"
                className={`fotf-act-btn${showPrepareMenu ? ' is-active' : ''}`}
                disabled={!canPrepareHere}
                title={curLocState.hasHaven ? 'Prepare symbol tokens at this Haven' : 'Must be at a Friendly Haven to Prepare'}
                onClick={() => setShowPrepareMenu((v) => !v)}
              >
                <Sparkles size={14} /> Prepare
              </button>

              <button
                type="button"
                className="fotf-act-btn"
                disabled={!canMusterHere}
                title={curLocState.hasHaven ? 'Muster +2 Friendly troops at this Haven' : 'Spend 1 Valor token to Muster +1 troop outside a Haven'}
                onClick={() =>
                  dispatchAction({
                    type: 'MUSTER',
                    characterId: curCharId,
                    spendValorToken: !curLocState.hasHaven,
                  })
                }
              >
                <Shield size={14} /> {curLocState.hasHaven ? 'Muster (+2)' : 'Muster (-1 Val)'}
              </button>

              {canAttackHere && (
                <div className="fotf-attack-group">
                  <select
                    aria-label="Battle dice count"
                    className="fotf-dice-select"
                    value={Math.min(attackDiceChoice, maxAttackDice)}
                    onChange={(e) => setAttackDiceChoice(Number(e.target.value))}
                  >
                    {Array.from({ length: maxAttackDice }, (_, i) => (
                      <option key={i + 1} value={i + 1}>
                        {i + 1} {i === 0 ? 'Die' : 'Dice'}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="fotf-act-btn is-combat"
                    onClick={() =>
                      dispatchAction({
                        type: 'ATTACK',
                        characterId: curCharId,
                        diceCount: Math.min(attackDiceChoice, maxAttackDice),
                      })
                    }
                  >
                    <Swords size={14} /> Attack
                  </button>
                </div>
              )}

              {canCaptureHere && (
                <button
                  type="button"
                  className="fotf-act-btn is-gold"
                  onClick={() => dispatchAction({ type: 'CAPTURE', characterId: curCharId })}
                >
                  <Flag size={14} /> Capture (+1 Hope)
                </button>
              )}

              {sharePartners.length > 0 && curCharActions > 0 && (
                <button
                  type="button"
                  className={`fotf-act-btn${showShareMenu ? ' is-active' : ''}`}
                  onClick={() => setShowShareMenu((v) => !v)}
                >
                  <Users size={14} /> Share
                </button>
              )}

              <button
                type="button"
                className="fotf-act-btn is-ability"
                disabled={!abilityAvailable}
                title={curCharDef.abilitySummary}
                onClick={handleTriggerAbility}
              >
                <Sparkles size={14} /> {curCharDef.abilityName}
              </button>

              {readyObjectivesHere.map((obj) => (
                <button
                  key={obj.id}
                  type="button"
                  className="fotf-act-btn is-objective"
                  onClick={() =>
                    dispatchAction({
                      type: 'COMPLETE_OBJECTIVE',
                      characterId: curCharId,
                      objectiveId: obj.id,
                    })
                  }
                >
                  <Crown size={14} /> Complete: {OBJECTIVES[obj.id].title}
                </button>
              ))}

              {canActLocally ? (
                <button
                  type="button"
                  className={totalActionsLeft === 0 ? 'fotf-btn-primary' : 'fotf-btn-secondary'}
                  onClick={() => dispatchAction({ type: 'END_ACTIONS' })}
                >
                  {totalActionsLeft === 0 ? 'Draw 2 Cards' : 'End Actions'} <ArrowRight size={14} />
                </button>
              ) : (
                <span className="fotf-ribbon-wait">Waiting for {curSeat.name}…</span>
              )}
            </div>
          </div>
        )}
      </section>

      {/* INLINE PREPARE POPOVER BAR (Never silently auto-resolves!) */}
      {showPrepareMenu && canPrepareHere && (
        <div className="fotf-sub-bar" role="region" aria-label="Prepare token options">
          <span><strong>Prepare at {curLocDef.name}:</strong> Bank 1 symbol token directly, or discard a Region card from hand for its symbols (+1 bonus if matching {REGIONS[curLocDef.region].name})!</span>
          <div className="fotf-sub-bar-controls">
            {(['friendship', 'valor', 'cloak', 'ring'] as SymbolType[]).map((sym) => (
              <button
                key={sym}
                type="button"
                className={`fotf-mini-sym-btn${prepareSymbolChoice === sym ? ' is-selected' : ''}`}
                onClick={() => {
                  setPrepareSymbolChoice(sym);
                  dispatchAction({ type: 'PREPARE', characterId: curCharId, chosenSymbol: sym });
                  setShowPrepareMenu(false);
                }}
              >
                <img className="fotf-tok-20" src={FOTF_ASSETS.tokens[sym]} alt={SYMBOL_META[sym].label} />
                +1 {SYMBOL_META[sym].label}
              </button>
            ))}
            <button
              type="button"
              className="fotf-btn-ghost"
              onClick={() => setShowPrepareMenu(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* INLINE SHARE CARD POPOVER BAR */}
      {showShareMenu && sharePartners.length > 0 && (
        <div className="fotf-sub-bar" role="region" aria-label="Share card with companion">
          <span><strong>Fellowship Share:</strong> Give a card to a companion at {curLocDef.name}:</span>
          <div className="fotf-sub-bar-controls">
            {sharePartners.map((partner) =>
              curSeat.hand.map((card) => (
                <button
                  key={`${partner.index}-${card.uid}`}
                  type="button"
                  className="fotf-mini-sym-btn"
                  onClick={() => {
                    dispatchAction({
                      type: 'SHARE_CARD',
                      fromPlayerIndex: curSeat.index,
                      toPlayerIndex: partner.index,
                      cardUid: card.uid,
                    });
                    setShowShareMenu(false);
                  }}
                >
                  Give {card.title} → {partner.name}
                </button>
              ))
            )}
            <button type="button" className="fotf-btn-ghost" onClick={() => setShowShareMenu(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* TIER 3: FULL-BLEED MIDDLE-EARTH BOARD + COMPACT OBJECTIVES RAIL */}
      <main className="fotf-stage">
        <div className="fotf-board-col">
          <FateBoard
            state={gameState}
            selectedCharacterId={curCharId}
            highlightLocations={highlightLocations}
            focusedLocationId={focusedLocationId}
            targetingHint={targetingHint}
            zoom={zoom}
            onZoomChange={setZoom}
            onLocationClick={handleLocationClick}
            onInspectLocation={(locId) => setInspectTarget({ kind: 'location', locationId: locId })}
          />
        </div>

        <aside className="fotf-right-rail" aria-label="Objectives and Fellowship status">
          <div className="fotf-rail-card">
            <div className="fotf-rail-head">
              <Crown size={14} color="#fde047" />
              <h4>Quest Objectives</h4>
            </div>
            <div className="fotf-obj-list">
              {gameState.objectives.map((prog) => {
                const def = OBJECTIVES[prog.id];
                const readiness = getObjectiveReadiness(gameState, curCharId, prog.id);
                return (
                  <div
                    key={prog.id}
                    className={`fotf-obj-item${prog.completed ? ' is-done' : ''}${def.isFinal ? ' is-final' : ''}${readiness.canComplete ? ' is-ready' : ''}`}
                  >
                    <div className="fotf-obj-item-top">
                      <strong>{prog.completed ? '✓ ' : def.isFinal ? '💍 ' : '★ '}{def.title}</strong>
                      <button
                        type="button"
                        className="fotf-loc-jump"
                        onClick={() => setInspectTarget({ kind: 'location', locationId: def.location })}
                      >
                        {LOCATIONS[def.location].name}
                      </button>
                    </div>
                    <div className="fotf-obj-reqs">
                      {(Object.entries(def.requiredSymbols) as Array<[SymbolType, number]>).map(([sym, n]) => (
                        <span key={sym} className="fotf-obj-sym-pill">
                          <img className="fotf-tok-16" src={FOTF_ASSETS.tokens[sym]} alt={SYMBOL_META[sym].label} />
                          ×{n}
                        </span>
                      ))}
                      {def.requiresMinFriendlyTroops && (
                        <span className="fotf-obj-cond-pill">{def.requiresMinFriendlyTroops}+ Troops</span>
                      )}
                      {def.requiresNoShadowAtLocation && (
                        <span className="fotf-obj-cond-pill">0 Shadow</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active Seat & Teammates Overview */}
          <div className="fotf-rail-card">
            <div className="fotf-rail-head">
              <Users size={14} color="#93c5fd" />
              <h4>Fellowship Seats</h4>
            </div>
            <div className="fotf-seats-rail">
              {gameState.players.map((p) => (
                <div
                  key={p.index}
                  className={`fotf-seat-rail-item${p.index === gameState.activePlayerIndex ? ' is-active' : ''}`}
                >
                  <div className="fotf-seat-rail-top">
                    <strong>{p.name}{p.isAi ? ' (AI)' : ''}</strong>
                    <span className="fotf-muted">{p.hand.length}/{HAND_LIMIT} cards</span>
                  </div>
                  <div className="fotf-seat-rail-tokens">
                    {(['friendship', 'valor', 'cloak', 'ring'] as SymbolType[]).map((sym) => (
                      <span key={sym} className="fotf-tok-count" title={SYMBOL_META[sym].label}>
                        <img className="fotf-tok-16" src={FOTF_ASSETS.tokens[sym]} alt={SYMBOL_META[sym].label} />
                        {p.tokens[sym]}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Frodo Search Danger Preview */}
          {curCharId === 'frodo-sam' && (
            <div className="fotf-rail-card is-ring-card">
              <div className="fotf-rail-head">
                <img className="fotf-tok-18" src={FOTF_ASSETS.minis.oneRing} alt="One Ring" />
                <h4>Ring-bearer Vigilance</h4>
              </div>
              <p className="fotf-small-note">
                At <strong>{curLocDef.name}</strong> ({REGIONS[curLocDef.region].name}). Adjacent search dice:
              </p>
              <div className="fotf-danger-list">
                {curLocDef.connections.map((n) => {
                  const dice = getFrodoSearchDiceCount(gameState, n, 0);
                  return (
                    <div key={n} className="fotf-danger-row">
                      <span>{LOCATIONS[n].name}</span>
                      <strong className={dice === 0 ? 'fotf-text-safe' : 'fotf-text-danger'}>
                        {dice === 0 ? 'SAFE (0)' : `${dice} Search ${dice === 1 ? 'Die' : 'Dice'}`}
                      </strong>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </main>

      {/* BOTTOM TUCKABLE HAND & TOKENS DOCK (Zero nested buttons, flat 0deg cards!) */}
      <FateHandDock
        gameState={gameState}
        curSeat={curSeat}
        curCharId={curCharId}
        curLocDef={curLocDef}
        handOpen={handOpen}
        setHandOpen={setHandOpen}
        canActLocally={canActLocally}
        canPrepareHere={canPrepareHere}
        setInspectTarget={setInspectTarget}
        setTargeting={setTargeting}
        dispatchAction={dispatchAction}
      />

      </>
      )}

      <FateOverlays
        gameState={gameState}
        lan={lan}
        isPhone={isPhone}
        logOpen={logOpen}
        setLogOpen={setLogOpen}
        waitingOnText={waitingOnText}
        canActLocally={canActLocally}
        needsSeat={needsSeat}
        watchOnly={watchOnly}
        setWatchOnly={setWatchOnly}
        handleClaimSeat={handleClaimSeat}
        aiToast={aiToast}
        canAnswerPrompt={canAnswerPrompt}
        peekBoard={peekBoard}
        setPeekBoard={setPeekBoard}
        setCutscenesEnabled={setCutscenesEnabled}
        rollAnimTick={rollAnimTick}
        activeShadowEventCutscene={activeShadowEventCutscene}
        setDismissedEventId={setDismissedEventId}
        discardPick={discardPick}
        setDiscardPick={setDiscardPick}
        mirrorOrder={mirrorOrder}
        setMirrorOrder={setMirrorOrder}
        inspectTarget={inspectTarget}
        setInspectTarget={setInspectTarget}
        phoneInspectAction={phoneInspectAction}
        hotkeysOpen={hotkeysOpen}
        setHotkeysOpen={setHotkeysOpen}
        dispatchAction={dispatchAction}
      />
    </div>
  );
};
