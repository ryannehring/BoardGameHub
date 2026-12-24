import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  BookOpen,
  Check,
  Coins,
  Compass,
  Crown,
  Eye,
  Film,
  Flag,
  Keyboard,
  Maximize2,
  Move,
  Network,
  Plus,
  Minus,
  ScrollText,
  Sparkles,
  Swords,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import {
  CombatCutsceneModal,
  HotkeysGuideModal,
  type HotkeySpec,
} from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { generateRoomCode } from '../../hub/lanNetwork';
import { formatSeed, resolveGameSeed } from '../../hub/random';
import { SeedInputRow } from '../../hub/SeedControls';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import type { PanZoomHandle } from '../../hub/PanZoomStage';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import type { GameAppProps } from '../../hub/types';
import { chooseAiAction } from './ai';
import { HANSA_ASSETS } from './assets';
import {
  ABILITY_META,
  ACTION_TRACK_VALUES,
  ALL_ABILITY_TRACKS,
  BONUS_MARKER_META,
  BURSA_TRACK_VALUES,
  CITIES,
  CITY_BY_ID,
  CLAVIS_TRACK_VALUES,
  LIBER_TRACK_VALUES,
  PLAYER_COLORS,
  PLAYER_COLOR_ORDER,
  PRIVILEGE_META,
  PRIVILEGIUM_TRACK_VALUES,
  ROUTE_BY_ID,
  ROUTES,
  TARGET_COMPLETED_CITIES,
  TARGET_VP_END,
  scoreBonusMarkersCount,
} from './data';
import {
  applyAction,
  createInitialState,
  getActingPlayerId,
  getActivePlayer,
  getCityController,
  getClaimRouteOptions,
  getLargestConnectedNetwork,
  getPlayerActionsMax,
  getPlayerBursaMax,
  getPlayerById,
  getPlayerClavisMultiplier,
  getPlayerLiberMax,
  getPlayerPrivilege,
  isRouteCompleteForPlayer,
} from './engine';
import { HansaBoard, type BoardInteractionMode, type PhoneHit } from './HansaBoard';
import { HansaHelpCard } from './HansaHelpCard';
import {
  PhoneBar,
  PhoneDeskSheet,
  PhoneDock,
  cityRect,
  describeTarget,
  resolveSlot,
  routesRect,
} from './HansaPhone';
import type {
  AbilityTrack,
  BonusMarker,
  HansaAction,
  HansaCutsceneEvent,
  HansaPlayer,
  HansaSeatConfig,
  HansaState,
  MapVariant,
  MovePieceStep,
  PieceType,
} from './types';
import './hansa.css';

const HOTKEY_SPECS: HotkeySpec[] = [
  { keys: ['1'], label: 'Place Tradesman mode' },
  { keys: ['2'], label: 'Displace Opponent mode' },
  { keys: ['3'], label: 'Move Tradesmen (Liber Sophiae)' },
  { keys: ['4'], label: 'Income / Hire from Stock (Bursa)' },
  { keys: ['5'], label: 'Claim Completed Route mode' },
  { keys: ['C', 'M'], label: 'Select Trader Cube (C) or Merchant Disc (M)' },
  { keys: ['E'], label: 'End Turn' },
  { keys: ['N'], label: 'Toggle Largest Connected Network Highlight' },
  { keys: ['G'], label: 'Open Rules & 15 Bonus Markers Reference' },
  { keys: ['L'], label: 'Toggle Chronicle Log Drawer' },
  { keys: ['P'], label: 'Peek Board during Cutscene or Choice Modal' },
  { keys: ['+', '-', '0'], label: 'Zoom Map In / Out / Reset' },
  { keys: ['?'], label: 'Show / Hide Keyboard Controls' },
  { keys: ['Esc'], label: 'Cancel Mode / Close Modal / Un-Peek' },
];

// A fresh code per room, so a second group never collides with the first group's room.
function randomRoomCode(): string {
  return generateRoomCode('HT');
}

const DEFAULT_SEATS: HansaSeatConfig[] = PLAYER_COLOR_ORDER.map((cid, idx) => ({
  name: idx === 0 ? 'You' : `${PLAYER_COLORS[cid].defaultName} AI`,
  ai: idx > 0,
  colorId: cid,
}));

export const HansaApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  // Setup & LAN state
  const [playerCount, setPlayerCount] = useState<3 | 4 | 5>(4);
  const [mapVariant, setMapVariant] = useState<MapVariant>('standard-4-5');
  const [seedInput, setSeedInput] = useState<string>('');
  const [seats, setSeats] = useState<HansaSeatConfig[]>(DEFAULT_SEATS);
  const [state, setState] = useState<HansaState | null>(null);

  const lan = useLanRoom<HansaState>({
    gameType: 'hansa-teutonica',
    initialRoomCode,
    maxPlayers: 5,
    setLocalState: setState,
    onStateSync: (synced) => {
      if (synced) setState(synced);
    },
  });
  useSeedForOneGame(state, lan.roomId, setSeedInput);

  const isLan = Boolean(lan.roomId);
  const isLanHost = !isLan || lan.lobby?.hostClientId === lan.clientId;

  // UI & Preferences
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('hansa-teutonica');
  const [zoom, setZoom] = useState<number>(1);
  const [mode, setMode] = useState<BoardInteractionMode>('place');
  const [selectedPieceType, setSelectedPieceType] = useState<PieceType>('trader');
  const [inspectedDeskPlayerId, setInspectedDeskPlayerId] = useState<string | null>(null);
  const [highlightNetworkPlayerId, setHighlightNetworkPlayerId] = useState<string | null>(null);

  // Move staging (Liber Sophiae & Bonus Move 3)
  const [moveSource, setMoveSource] = useState<{ routeId: string; slotIndex: number } | null>(null);
  const [stagedMoves, setStagedMoves] = useState<MovePieceStep[]>([]);

  // Active Bonus Marker modals / targeting
  const [activeBonusMarker, setActiveBonusMarker] = useState<BonusMarker | null>(null);
  const [exchangeCityId, setExchangeCityId] = useState<string | null>(null);
  const [showIncomeModal, setShowIncomeModal] = useState<boolean>(false);
  const [incomeTraders, setIncomeTraders] = useState<number>(0);
  const [incomeMerchants, setIncomeMerchants] = useState<number>(0);

  // Displace confirmation modal (explicit payment choice when player holds both cubes & discs!)
  const [displaceTarget, setDisplaceTarget] = useState<{
    routeId: string;
    slotIndex: number;
  } | null>(null);

  // Modals, Drawers & Cutscenes
  const [showLogDrawer, setShowLogDrawer] = useState<boolean>(false);
  const [showHotkeys, setShowHotkeys] = useState<boolean>(false);
  const [helpState, setHelpState] = useState<{
    open: boolean;
    tab: 'inspect' | 'rules' | 'desk' | 'bonuses';
    cityId: string | null;
  }>({ open: false, tab: 'rules', cityId: null });
  const [choicePeekBoard, setChoicePeekBoard] = useState<boolean>(false);
  const [activeCutscene, setActiveCutscene] = useState<HansaCutsceneEvent | null>(null);
  const [cutscenePeek, setCutscenePeek] = useState<boolean>(false);
  const lastCutsceneIdRef = useRef<number>(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [aiToast, setAiToast] = useState<{ text: string; color: string } | null>(null);
  const aiToastTimerRef = useRef<number | null>(null);

  // Phones: pinch / drag map, tap a target -> confirm in the bar above the thumb dock
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const mapRef = useRef<PanZoomHandle>(null);
  const [phoneSel, setPhoneSel] = useState<PhoneHit | null>(null);
  const [showPhoneDesk, setShowPhoneDesk] = useState<boolean>(false);
  const [confirmEndTurn, setConfirmEndTurn] = useState<boolean>(false);

  // Sync setup mapVariant default when playerCount changes
  const handleSelectPlayerCount = (cnt: 3 | 4 | 5) => {
    setPlayerCount(cnt);
    setMapVariant(cnt === 3 ? 'tight-3' : 'standard-4-5');
  };

  // Push state updates (Local or LAN)
  const pushState = useCallback(
    (next: HansaState) => {
      if (lan.roomId) {
        lan.pushState(next);
      } else {
        setState(next);
      }
    },
    [lan]
  );

  // Determine active & acting player
  const activePlayer = state ? getActivePlayer(state) : null;
  const actingPlayerId = state ? getActingPlayerId(state) : null;
  const actingPlayer = state && actingPlayerId ? getPlayerById(state, actingPlayerId) : null;

  const canActLocally = useMemo(() => {
    if (!state || state.phase === 'game-over' || !actingPlayer) return false;
    if (actingPlayer.ai) return false;
    if (lan.roomId && lan.controlledPlayerId) {
      return lan.controlledPlayerId === actingPlayer.id;
    }
    return true;
  }, [state, actingPlayer, lan.roomId, lan.controlledPlayerId]);

  // Viewed desk defaults to local human player (or active player)
  const viewedPlayer: HansaPlayer | null = useMemo(() => {
    if (!state) return null;
    if (inspectedDeskPlayerId) {
      const found = state.players.find((p) => p.id === inspectedDeskPlayerId);
      if (found) return found;
    }
    if (lan.roomId && lan.controlledPlayerId) {
      const owned = state.players.find((p) => p.id === lan.controlledPlayerId);
      if (owned) return owned;
    }
    const firstHuman = state.players.find((p) => !p.ai);
    if (activePlayer && !activePlayer.ai) return activePlayer;
    return firstHuman ?? activePlayer ?? state.players[0];
  }, [state, inspectedDeskPlayerId, lan.roomId, lan.controlledPlayerId, activePlayer]);

  // Auto-select available piece type when current choice empties
  useEffect(() => {
    if (!actingPlayer || actingPlayer.ai) return;
    if (selectedPieceType === 'trader' && actingPlayer.supplyTraders === 0 && actingPlayer.supplyMerchants > 0) {
      setSelectedPieceType('merchant');
    } else if (
      selectedPieceType === 'merchant' &&
      actingPlayer.supplyMerchants === 0 &&
      actingPlayer.supplyTraders > 0
    ) {
      setSelectedPieceType('trader');
    }
  }, [actingPlayer, selectedPieceType]);

  // Trigger structured cutscenes cleanly
  useEffect(() => {
    if (!state?.lastCutscene) return;
    if (state.lastCutscene.id <= lastCutsceneIdRef.current) return;
    lastCutsceneIdRef.current = state.lastCutscene.id;
    // Defer cutscene if the human has an immediate claim-route choice modal open
    if (state.pendingPrompt && !actingPlayer?.ai) return;
    if (cutscenesEnabled) {
      setActiveCutscene(state.lastCutscene);
      setCutscenePeek(false);
    }
  }, [state?.lastCutscene, state?.pendingPrompt, actingPlayer?.ai, cutscenesEnabled]);

  // Commit action safely (validates before clearing UI modals)
  const commitAction = useCallback(
    (action: HansaAction): boolean => {
      if (!state) return false;
      try {
        const next = applyAction(state, action);
        setActionError(null);
        setDisplaceTarget(null);
        setShowIncomeModal(false);
        setExchangeCityId(null);
        setActiveBonusMarker(null);
        setMoveSource(null);
        setStagedMoves([]);
        setChoicePeekBoard(false);
        // Phones: keep the tapped route only while the next piece could go on it too
        const again =
          action.type === 'place-tradesman'
            ? next.actionsRemaining > 0 &&
              (next.routeSpaces[action.routeId].includes(null) ||
                isRouteCompleteForPlayer(next, action.routeId, action.playerId))
            : action.type === 'resolve-displace-relocate' &&
              next.pendingPrompt?.kind === 'displace-relocate' &&
              next.pendingPrompt.allowedRouteIds.includes(action.routeId) &&
              next.routeSpaces[action.routeId].includes(null);
        if (!again) setPhoneSel(null);
        if (mode === 'bonus-extra-post' || mode === 'bonus-exchange' || mode === 'bonus-move-3') {
          setMode('place');
        }
        pushState(next);
        return true;
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Illegal action.');
        return false;
      }
    },
    [state, mode, pushState]
  );

  // AI Turn Driver (Host-only in LAN, paused while cutscene is open)
  useEffect(() => {
    if (!state || state.phase === 'game-over' || !actingPlayer || !actingPlayer.ai) return;
    if (!isLanHost) return;
    if (activeCutscene) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const allAi = state.players.every((p) => p.ai);
    const delayMs = prefersReduced ? 100 : allAi ? 180 : 540;

    const timer = window.setTimeout(() => {
      try {
        const aiAct = chooseAiAction(state);
        const prevLogLen = state.log.length;
        const next = applyAction(state, aiAct);
        const latestLog =
          next.log.length > prevLogLen ? next.log[next.log.length - 1]?.text : null;
        if (latestLog) {
          setAiToast({ text: latestLog, color: actingPlayer.colorHex });
          if (aiToastTimerRef.current) window.clearTimeout(aiToastTimerRef.current);
          aiToastTimerRef.current = window.setTimeout(() => setAiToast(null), 2800);
        }
        pushState(next);
      } catch (err) {
        console.error('Hansa AI step error:', err);
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [state, actingPlayer, isLanHost, activeCutscene, pushState]);

  // Open Income modal helper
  const openIncomeModal = useCallback(() => {
    if (!state || !activePlayer || !canActLocally || state.pendingPrompt) return;
    if (state.actionsRemaining < 1) {
      setActionError('No actions remaining this turn.');
      return;
    }
    const totalStock = activePlayer.stockTraders + activePlayer.stockMerchants;
    if (totalStock === 0) {
      setActionError('Your General Stock is empty — all your pieces are already in Supply or on the map.');
      return;
    }
    const maxHire = Math.min(getPlayerBursaMax(activePlayer), totalStock);
    const defMerch = Math.min(activePlayer.stockMerchants, maxHire);
    const defTrad = Math.min(activePlayer.stockTraders, maxHire - defMerch);
    setIncomeMerchants(defMerch);
    setIncomeTraders(defTrad);
    setShowIncomeModal(true);
    setChoicePeekBoard(false);
  }, [state, activePlayer, canActLocally]);

  const hasClaimableRoute = useMemo(() => {
    if (!state || !activePlayer) return false;
    return ROUTES.some((r) => isRouteCompleteForPlayer(state, r.id, activePlayer.id));
  }, [state, activePlayer]);

  // Phones: a selection belongs to one decision; a forced choice brings its routes into view.
  const promptKind = state?.pendingPrompt?.kind ?? null;
  const forcedRoutes =
    canActLocally && state?.pendingPrompt?.kind === 'displace-relocate'
      ? state.pendingPrompt.allowedRouteIds.join()
      : '';
  const decisionKey = canActLocally ? `${actingPlayerId}:${promptKind ?? ''}` : 'waiting';
  useEffect(() => {
    setPhoneSel(null);
    setConfirmEndTurn(false);
  }, [decisionKey]);
  useEffect(() => {
    if (!canActLocally) return;
    if (forcedRoutes) {
      const rect = routesRect(forcedRoutes.split(','));
      if (rect) mapRef.current?.focus(rect);
    } else if (promptKind === 'place-replacement-bonus') {
      mapRef.current?.reset();
    }
  }, [canActLocally, forcedRoutes, promptKind]);

  // Check if any explicit choice modal is open
  const hasClaimModal = Boolean(
    state?.pendingPrompt?.kind === 'claim-route-reward' && canActLocally
  );
  const hasDevelopBonusModal = Boolean(activeBonusMarker?.kind === 'develop' && canActLocally);
  const hasExchangeModal = Boolean(
    activeBonusMarker?.kind === 'exchange-offices' && exchangeCityId && canActLocally
  );
  const hasChoiceModal = Boolean(
    hasClaimModal ||
      showIncomeModal ||
      displaceTarget ||
      hasDevelopBonusModal ||
      hasExchangeModal
  );

  // Global Keyboard Hotkeys (capture phase, guarded with isTypingInInput)
  useEffect(() => {
    if (!state) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (activeCutscene) return;

      const k = e.key.toLowerCase();

      if (k === 'p' && hasChoiceModal) {
        e.preventDefault();
        setChoicePeekBoard((v) => !v);
        return;
      }

      if (e.key === 'Escape') {
        if (choicePeekBoard) {
          e.preventDefault();
          setChoicePeekBoard(false);
          return;
        }
        if (showHotkeys) {
          e.preventDefault();
          setShowHotkeys(false);
          return;
        }
        if (helpState.open) {
          e.preventDefault();
          e.stopPropagation();
          setHelpState((h) => ({ ...h, open: false }));
          return;
        }
        if (showIncomeModal || displaceTarget || activeBonusMarker || exchangeCityId) {
          e.preventDefault();
          setShowIncomeModal(false);
          setDisplaceTarget(null);
          setActiveBonusMarker(null);
          setExchangeCityId(null);
          setMoveSource(null);
          setStagedMoves([]);
          setMode('place');
          return;
        }
        if (showLogDrawer) {
          e.preventDefault();
          setShowLogDrawer(false);
          return;
        }
        if (moveSource || stagedMoves.length > 0) {
          e.preventDefault();
          setMoveSource(null);
          setStagedMoves([]);
          return;
        }
        if (mode !== 'place') {
          e.preventDefault();
          setMode('place');
          return;
        }
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        setShowHotkeys((v) => !v);
        return;
      }
      if (k === 'g') {
        e.preventDefault();
        setHelpState((h) => ({ open: !h.open, tab: 'rules', cityId: null }));
        return;
      }
      if (k === 'l') {
        e.preventDefault();
        setShowLogDrawer((v) => !v);
        return;
      }
      if (k === 'n' && viewedPlayer) {
        e.preventDefault();
        setHighlightNetworkPlayerId((cur) => (cur === viewedPlayer.id ? null : viewedPlayer.id));
        return;
      }
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom((z) => Math.min(1.45, +(z + 0.1).toFixed(2)));
        return;
      }
      if (e.key === '-') {
        e.preventDefault();
        setZoom((z) => Math.max(0.8, +(z - 0.1).toFixed(2)));
        return;
      }
      if (e.key === '0') {
        e.preventDefault();
        setZoom(1);
        return;
      }

      if (!canActLocally || !activePlayer || state.pendingPrompt || hasChoiceModal) return;

      if (k === '1') {
        e.preventDefault();
        setMode('place');
        setMoveSource(null);
        setStagedMoves([]);
      } else if (k === '2') {
        e.preventDefault();
        setMode('displace');
        setMoveSource(null);
        setStagedMoves([]);
      } else if (k === '3') {
        e.preventDefault();
        setMode('move');
        setMoveSource(null);
        setStagedMoves([]);
      } else if (k === '4') {
        e.preventDefault();
        openIncomeModal();
      } else if (k === '5') {
        e.preventDefault();
        setMode('claim');
        setMoveSource(null);
        setStagedMoves([]);
      } else if (k === 'c') {
        e.preventDefault();
        setSelectedPieceType('trader');
      } else if (k === 'm') {
        e.preventDefault();
        setSelectedPieceType('merchant');
      } else if (k === 'e') {
        e.preventDefault();
        commitAction({ type: 'end-turn', playerId: activePlayer.id });
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    state,
    activeCutscene,
    hasChoiceModal,
    choicePeekBoard,
    showHotkeys,
    helpState.open,
    showIncomeModal,
    displaceTarget,
    activeBonusMarker,
    exchangeCityId,
    showLogDrawer,
    moveSource,
    stagedMoves.length,
    mode,
    viewedPlayer,
    canActLocally,
    activePlayer,
    openIncomeModal,
    commitAction,
  ]);

  // Board Click Handlers
  const handleClickRouteSlot = (routeId: string, slotIndex: number) => {
    if (!state || !canActLocally || !actingPlayer) return;

    // 1. Displace relocation prompt
    if (state.pendingPrompt?.kind === 'displace-relocate') {
      commitAction({
        type: 'resolve-displace-relocate',
        playerId: actingPlayer.id,
        routeId,
        slotIndex,
      });
      return;
    }

    if (state.pendingPrompt || !activePlayer) return;

    // 2. Place Tradesman
    if (mode === 'place') {
      commitAction({
        type: 'place-tradesman',
        playerId: activePlayer.id,
        routeId,
        slotIndex,
        pieceType: selectedPieceType,
      });
      return;
    }

    // 3. Displace Opponent
    if (mode === 'displace') {
      const victim = state.routeSpaces[routeId]?.[slotIndex];
      if (!victim || victim.ownerId === activePlayer.id) return;
      const requiredExtra = victim.pieceType === 'merchant' ? 2 : 1;
      const totalSupply = activePlayer.supplyTraders + activePlayer.supplyMerchants;
      if (totalSupply < 1 + requiredExtra) {
        setActionError(
          `Displacing a ${victim.pieceType === 'merchant' ? 'Merchant disc' : 'Trader cube'} requires ${
            1 + requiredExtra
          } pieces in Personal Supply (you have ${totalSupply}).`
        );
        return;
      }
      // Open explicit displace confirmation modal (so player can pick placed piece & payment pieces cleanly)
      setDisplaceTarget({ routeId, slotIndex });
      setChoicePeekBoard(false);
      return;
    }

    // 4. Move Tradesmen (Liber Sophiae) or Move 3 Opponents (Bonus Marker)
    if (mode === 'move' || mode === 'bonus-move-3') {
      const maxCap = mode === 'bonus-move-3' ? 3 : getPlayerLiberMax(activePlayer);
      if (!moveSource) {
        if (stagedMoves.length >= maxCap) {
          setActionError(`Already queued maximum of ${maxCap} moves — confirm or undo.`);
          return;
        }
        setMoveSource({ routeId, slotIndex });
      } else if (moveSource.routeId === routeId && moveSource.slotIndex === slotIndex) {
        setMoveSource(null);
      } else {
        const nextMoves: MovePieceStep[] = [
          ...stagedMoves,
          {
            fromRouteId: moveSource.routeId,
            fromSlotIndex: moveSource.slotIndex,
            toRouteId: routeId,
            toSlotIndex: slotIndex,
          },
        ];
        setStagedMoves(nextMoves);
        setMoveSource(null);
      }
    }
  };

  const handleClickClaimRoute = (routeId: string) => {
    if (!state || !canActLocally || !activePlayer || state.pendingPrompt) return;
    commitAction({ type: 'claim-route', playerId: activePlayer.id, routeId });
  };

  const handleClickBonusPlacementRoute = (routeId: string) => {
    if (!state || !canActLocally || !actingPlayer) return;
    if (state.pendingPrompt?.kind !== 'place-replacement-bonus') return;
    commitAction({ type: 'resolve-place-bonus', playerId: actingPlayer.id, routeId });
  };

  const handleClickCity = (cityId: string) => {
    if (!state || !canActLocally || !activePlayer || !activeBonusMarker) return;
    if (mode === 'bonus-extra-post' && activeBonusMarker.kind === 'extra-post') {
      commitAction({
        type: 'use-bonus-marker',
        playerId: activePlayer.id,
        markerId: activeBonusMarker.id,
        cityId,
        pieceType: selectedPieceType,
      });
    } else if (mode === 'bonus-exchange' && activeBonusMarker.kind === 'exchange-offices') {
      setExchangeCityId(cityId);
      setChoicePeekBoard(false);
    }
  };

  const handleActivateBonusMarker = (marker: BonusMarker) => {
    if (!state || !canActLocally || !activePlayer || state.pendingPrompt || marker.used) return;
    setActionError(null);
    if (marker.kind === 'actions-3' || marker.kind === 'actions-4') {
      commitAction({ type: 'use-bonus-marker', playerId: activePlayer.id, markerId: marker.id });
    } else if (marker.kind === 'develop') {
      setActiveBonusMarker(marker);
      setChoicePeekBoard(false);
    } else if (marker.kind === 'extra-post') {
      if (activePlayer.supplyTraders + activePlayer.supplyMerchants < 1) {
        setActionError('You need at least 1 Trader or Merchant in Personal Supply to place an Annex.');
        return;
      }
      setActiveBonusMarker(marker);
      setMode('bonus-extra-post');
    } else if (marker.kind === 'exchange-offices') {
      setActiveBonusMarker(marker);
      setMode('bonus-exchange');
    } else if (marker.kind === 'move-3') {
      setActiveBonusMarker(marker);
      setMoveSource(null);
      setStagedMoves([]);
      setMode('bonus-move-3');
    }
  };

  // ---------- Phone taps ----------
  const handlePhonePick = (hit: PhoneHit, legal: boolean) => {
    setActionError(null);
    setConfirmEndTurn(false);
    if (hasChoiceModal) return;
    if (canActLocally && !state?.pendingPrompt && (mode === 'move' || mode === 'bonus-move-3')) {
      // Picking up and dropping is undoable until "Confirm", so it needs no extra step.
      if (legal && hit.kind === 'slot') handleClickRouteSlot(hit.routeId, hit.slotIndex);
      return;
    }
    const sameSpot =
      phoneSel &&
      (hit.kind === 'slot'
        ? phoneSel.kind === 'slot' && phoneSel.routeId === hit.routeId
        : phoneSel.kind === 'city' && phoneSel.cityId === hit.cityId);
    setPhoneSel(hit);
    if (sameSpot) return;
    const rect = hit.kind === 'slot' ? routesRect([hit.routeId]) : cityRect(hit.cityId);
    if (rect) mapRef.current?.focus(rect);
  };

  const choosePhoneMode = (next: 'place' | 'displace' | 'move' | 'claim') => {
    if (!state || !activePlayer) return;
    setMode(next);
    setMoveSource(null);
    setStagedMoves([]);
    setActiveBonusMarker(null);
    setActionError(null);
    setConfirmEndTurn(false);
    const holds = (routeId: string, mine: boolean) =>
      state.routeSpaces[routeId].some((s) => s && (s.ownerId === activePlayer.id) === mine);
    const legal =
      next === 'claim'
        ? ROUTES.filter((r) => isRouteCompleteForPlayer(state, r.id, activePlayer.id))
        : next === 'place'
        ? []
        : ROUTES.filter((r) => holds(r.id, next === 'move'));
    const keeps =
      phoneSel?.kind === 'slot' && (next === 'place' || legal.some((r) => r.id === phoneSel.routeId));
    if (keeps && next !== 'move') {
      if (next === 'displace') {
        const rival = state.routeSpaces[phoneSel.routeId].findIndex((s) => s && s.ownerId !== activePlayer.id);
        setPhoneSel({ ...phoneSel, slotIndex: rival });
      }
      return;
    }
    setPhoneSel(
      next === 'claim' && legal.length === 1 ? { kind: 'slot', routeId: legal[0].id, slotIndex: 0 } : null
    );
    const rect = routesRect(legal.map((r) => r.id));
    if (rect) mapRef.current?.focus(rect);
  };

  // Start Local / LAN match
  const handleStartLocal = () => {
    const resolvedSeed = resolveGameSeed(seedInput);
    const next = createInitialState({
      playerCount,
      seed: resolvedSeed,
      seats: seats.slice(0, playerCount),
      mapVariant,
    });
    lastCutsceneIdRef.current = 0;
    setActiveCutscene(null);
    setState(next);
    setMode('place');
    setInspectedDeskPlayerId(null);
    setPhoneSel(null);
  };

  const handleCreateLan = async () => {
    // The solo default is "You", which would make everyone else in the room read "Waiting for You…".
    const hostName = seats[0]?.name.trim();
    await lan.createLobby(randomRoomCode(), hostName && hostName !== 'You' ? hostName : 'Host Guild', { playerCount, mapVariant });
  };

  const handleStartLanMatch = async () => {
    if (!lan.lobby) return;
    const members = lan.lobby.members;
    const total = Math.max(3, Math.min(5, Math.max(members.length, playerCount))) as 3 | 4 | 5;
    const lanSeats: HansaSeatConfig[] = [];
    const owners: Record<string, string> = {};
    for (let i = 0; i < total; i++) {
      const pid = `p${i + 1}`;
      const colId = PLAYER_COLOR_ORDER[i];
      const member = members[i];
      if (member) {
        lanSeats.push({ name: member.name, ai: false, colorId: colId });
        owners[pid] = member.clientId;
      } else {
        lanSeats.push({
          name: `${PLAYER_COLORS[colId].defaultName} AI`,
          ai: true,
          colorId: colId,
        });
      }
    }
    const resolvedSeed = resolveGameSeed(seedInput);
    const next = createInitialState({
      playerCount: total,
      seed: resolvedSeed,
      seats: lanSeats,
      mapVariant: total === 3 ? 'tight-3' : mapVariant,
    });
    lastCutsceneIdRef.current = 0;
    setActiveCutscene(null);
    await lan.startGame(next, owners);
  };

  const handleNewGame = () => {
    setState(null);
    setActiveCutscene(null);
    setHelpState({ open: false, tab: 'rules', cityId: null });
    setShowLogDrawer(false);
    setActionError(null);
    if (lan.roomId) lan.leaveRoom();
  };

  // ==================== SETUP / LOBBY SCREEN ====================
  if (!state) {
    const lobby = lan.roomId ? lan.lobby : null;

    return (
      <div
        className="ht-setup-shell"
        style={{ backgroundImage: `url(${HANSA_ASSETS.playmat})` }}
      >
        <div className="ht-setup-card">
          <div className="ht-setup-hero">
            <img src={HANSA_ASSETS.cover} alt="Hansa Teutonica: Big Box" />
            <div className="ht-setup-hero-scrim" />
            <div className="ht-setup-hero-text">
              <span className="ht-kicker">ANDREAS STEDING · PEGASUS SPIELE</span>
              <h1>Hansa Teutonica: Big Box</h1>
              <p>
                Compete across 27 medieval Hanseatic cities. Build trade routes, bump rivals for free
                reinforcements, upgrade your Writing Desk, and claim 15 Bonus Markers.
              </p>
            </div>
            <button type="button" className="ht-back-btn" onClick={onBackHome}>
              ← Back to Hub
            </button>
          </div>

          <div className="ht-setup-body">
            {lobby ? (
              <div className="ht-lan-panel">
                <div className="ht-lan-head">
                  <Wifi size={16} />
                  <strong>LAN Guildhall Room: {lan.roomId}</strong>
                  <span>{lan.clientsCount} connected</span>
                </div>
                <p className="ht-muted">
                  Share this room code with friends on your network. Empty seats up to {playerCount} players are filled by AI.
                </p>
                <div className="ht-seat-list">
                  {lobby.members.map((member, idx) => {
                    const colId = PLAYER_COLOR_ORDER[idx % PLAYER_COLOR_ORDER.length];
                    return (
                      <div key={member.clientId} className="ht-seat-row">
                        <span
                          className="ht-seat-dot"
                          style={{ background: PLAYER_COLORS[colId].hex }}
                        />
                        <span className="ht-seat-order">#{idx + 1}</span>
                        <strong>{member.name}</strong>
                        <span className="ht-seat-tag">
                          {member.clientId === lobby.hostClientId ? 'Host' : 'Player'}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="ht-setup-actions">
                  {isLanHost ? (
                    <button type="button" className="ht-btn is-primary" onClick={handleStartLanMatch}>
                      Launch Hanseatic League Match
                    </button>
                  ) : (
                    <span className="ht-muted">Waiting for host to launch…</span>
                  )}
                  <button type="button" className="ht-btn" onClick={() => lan.leaveRoom()}>
                    Leave Room
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="ht-setup-grid">
                  <div className="ht-setup-box">
                    <label className="ht-field-label">
                      <Users size={14} /> Player Count &amp; Map Side
                    </label>
                    <div className="ht-seg-row">
                      {([3, 4, 5] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          className={`ht-seg-btn${playerCount === cnt ? ' is-active' : ''}`}
                          onClick={() => handleSelectPlayerCount(cnt)}
                        >
                          {cnt} Players
                        </button>
                      ))}
                    </div>
                    <div className="ht-seg-row" style={{ marginTop: 8 }}>
                      <button
                        type="button"
                        className={`ht-seg-btn${mapVariant === 'tight-3' ? ' is-active' : ''}`}
                        onClick={() => setMapVariant('tight-3')}
                      >
                        3P Tight Board
                      </button>
                      <button
                        type="button"
                        className={`ht-seg-btn${mapVariant === 'standard-4-5' ? ' is-active' : ''}`}
                        onClick={() => setMapVariant('standard-4-5')}
                      >
                        4–5P Standard Board
                      </button>
                    </div>
                    <div style={{ marginTop: 12 }}>
                      <SeedInputRow value={seedInput} onChange={setSeedInput} />
                    </div>
                  </div>

                  <div className="ht-setup-box">
                    <label className="ht-field-label">
                      <Crown size={14} /> Guild Seats &amp; Starting Supply (5+1 → 9+1)
                    </label>
                    <div className="ht-seat-list">
                      {seats.slice(0, playerCount).map((seat, idx) => (
                        <div key={idx} className="ht-seat-row">
                          <img
                            src={HANSA_ASSETS.cubes[seat.colorId]}
                            alt=""
                            className="ht-seat-cube"
                          />
                          <span className="ht-seat-order">#{idx + 1}</span>
                          <input
                            type="text"
                            className="ht-seat-input"
                            value={seat.name}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSeats((prev) =>
                                prev.map((s, i) => (i === idx ? { ...s, name: val } : s))
                              );
                            }}
                            aria-label={`Seat ${idx + 1} name`}
                          />
                          <button
                            type="button"
                            className={`ht-btn is-sm${seat.ai ? '' : ' is-primary'}`}
                            onClick={() =>
                              setSeats((prev) =>
                                prev.map((s, i) => (i === idx ? { ...s, ai: !s.ai } : s))
                              )
                            }
                          >
                            {seat.ai ? 'AI' : 'Human'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="ht-setup-actions">
                  <button type="button" className="ht-btn is-primary is-lg" onClick={handleStartLocal}>
                    Start Local / vs AI Match
                  </button>
                  <button type="button" className="ht-btn is-lg" onClick={handleCreateLan}>
                    <Wifi size={15} /> Host LAN Guildhall
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== IN-GAME TABLETOP SCREEN ====================
  const displaceVictim =
    displaceTarget && state.routeSpaces[displaceTarget.routeId]?.[displaceTarget.slotIndex];
  const displaceExtraCost = displaceVictim?.pieceType === 'merchant' ? 2 : 1;

  const claimOptions =
    state.pendingPrompt?.kind === 'claim-route-reward'
      ? getClaimRouteOptions(
          state,
          state.pendingPrompt.playerId,
          state.pendingPrompt.routeId,
          state.pendingPrompt.routePieces
        )
      : [];

  // Contextual Prompt Banner text (respect human during AI turn!)
  let promptBannerText = '';
  let promptTone: 'human' | 'ai' | 'warn' = 'human';
  if (state.phase === 'game-over') {
    const winNames = state.winnerIds.map((id) => getPlayerById(state, id).name).join(' & ');
    promptBannerText = `Match Complete (${state.endReason}) — ${winNames} won!`;
    promptTone = 'human';
  } else if (!canActLocally && actingPlayer) {
    promptBannerText = `${actingPlayer.name} is deliberating…`;
    promptTone = 'ai';
  } else if (state.pendingPrompt?.kind === 'displace-relocate') {
    const rem = state.pendingPrompt.remainingPieces;
    promptBannerText = `You were displaced! Click a highlighted adjacent route space to place your ${
      rem[0] === 'merchant' ? 'Merchant disc' : 'Trader cube'
    } (${rem.length} remaining).`;
    promptTone = 'warn';
  } else if (state.pendingPrompt?.kind === 'place-replacement-bonus') {
    const nextBm = state.pendingPrompt.markersToPlace[0];
    promptBannerText = `Place replacement Bonus Marker (${BONUS_MARKER_META[nextBm.kind].shortTitle}) on any glowing + BONUS route.`;
    promptTone = 'warn';
  } else if (mode === 'bonus-extra-post') {
    promptBannerText = `Bonus Marker (+1 Annex): Click any city on the map to place a ${
      selectedPieceType === 'merchant' ? 'Merchant disc' : 'Trader cube'
    } annex!`;
    promptTone = 'warn';
  } else if (mode === 'bonus-exchange') {
    promptBannerText = `Bonus Marker (Swap Offices): Click any highlighted city with 2+ adjacent offices (including yours).`;
    promptTone = 'warn';
  } else if (mode === 'bonus-move-3') {
    promptBannerText = moveSource
      ? `Click any empty route space to drop that opponent's piece (${stagedMoves.length}/3 queued).`
      : `Bonus Marker (Move 3 Foes): Click an opponent's piece on a route to pick it up (${stagedMoves.length}/3 queued).`;
    promptTone = 'warn';
  } else if (mode === 'move') {
    const maxMv = activePlayer ? getPlayerLiberMax(activePlayer) : 2;
    promptBannerText = moveSource
      ? `Click an empty route space to place your moved piece (${stagedMoves.length}/${maxMv} queued).`
      : `Move Tradesmen (Liber Sophiae): Click your own piece on a route (${stagedMoves.length}/${maxMv} queued).`;
  } else if (mode === 'displace') {
    promptBannerText = `Displace Mode: Click any opponent's tradesman on a route (-1 extra piece for cube, -2 for disc).`;
  } else if (mode === 'claim') {
    promptBannerText = hasClaimableRoute
      ? `Claim Route Mode: Click a glowing CLAIM ★ route filled entirely with your tradesmen!`
      : `No route is completely filled with your tradesmen yet — place more pieces first!`;
  } else if (activePlayer) {
    promptBannerText =
      state.actionsRemaining > 0
        ? `Your Turn · ${state.actionsRemaining}/${state.actionsMaxThisTurn} Actions left — click an empty route space to place a ${
            selectedPieceType === 'merchant' ? 'Merchant disc' : 'Trader cube'
          }${hasClaimableRoute ? ', or click CLAIM ★ on a completed route' : ''}.`
        : `0 Actions remaining — spend any Bonus Markers or click End Turn (E).`;
  }

  if (isTouch) {
    promptBannerText = promptBannerText.replace(/\bClick\b/g, 'Tap').replace(/\bclick\b/g, 'tap').replace(' (E)', '');
  }

  // ---------- Phone bar: the prompt, or the tapped target with its confirm button ----------
  const me = canActLocally && actingPlayer ? actingPlayer : viewedPlayer;
  const phoneActor = canActLocally ? actingPlayer : null;
  const humansHere = isLan ? 1 : state.players.filter((p) => !p.ai).length;
  const phoneTurnName = humansHere > 1 && actingPlayer ? `${actingPlayer.name}'s turn` : 'Your turn';
  const isMoveMode = canActLocally && !state.pendingPrompt && (mode === 'move' || mode === 'bonus-move-3');
  const phoneTarget =
    phoneSel && !isMoveMode ? describeTarget(state, phoneSel, mode, phoneActor, selectedPieceType) : null;
  const phoneWantsEmpty = mode === 'place' || state.pendingPrompt?.kind === 'displace-relocate';
  const phoneShownSel: PhoneHit | null =
    phoneSel?.kind === 'slot'
      ? {
          ...phoneSel,
          slotIndex: phoneActor
            ? Math.max(0, resolveSlot(state, phoneSel, phoneWantsEmpty))
            : phoneSel.slotIndex,
        }
      : phoneSel;
  const phoneGhost =
    phoneActor && phoneTarget?.cta?.act === 'slot' && !phoneTarget.cta.disabled
      ? {
          pieceType:
            state.pendingPrompt?.kind === 'displace-relocate'
              ? state.pendingPrompt.remainingPieces[0]
              : selectedPieceType,
          colorId: phoneActor.colorId,
        }
      : null;

  const cancelPhoneMode = () => {
    setMoveSource(null);
    setStagedMoves([]);
    setActiveBonusMarker(null);
    setActionError(null);
    setMode('place');
    setPhoneSel(null);
  };

  const closePhoneDesk = () => {
    setShowPhoneDesk(false);
    setInspectedDeskPlayerId(null);
  };

  const endTurnOnPhone = () => {
    if (!activePlayer) return;
    if (state.actionsRemaining > 0 && !confirmEndTurn) {
      setActionError(null);
      setPhoneSel(null);
      setConfirmEndTurn(true);
      return;
    }
    setConfirmEndTurn(false);
    setPhoneSel(null);
    setMode('place');
    commitAction({ type: 'end-turn', playerId: activePlayer.id });
  };

  const phoneBar = (): React.ComponentProps<typeof PhoneBar> => {
    if (phoneTarget) {
      const cta = phoneTarget.cta;
      return {
        tone: cta && !cta.quiet ? 'warn' : promptTone,
        title: phoneTarget.title,
        detail: phoneTarget.detail,
        primary: cta
          ? {
              label: cta.label,
              disabled: cta.disabled,
              quiet: cta.quiet,
              onClick: () => {
                if (cta.act === 'inspect') setHelpState({ open: true, tab: 'inspect', cityId: cta.cityId! });
                else if (cta.act === 'city') handleClickCity(cta.cityId!);
                else if (cta.act === 'claim') handleClickClaimRoute(cta.routeId!);
                else if (cta.act === 'bonus-route') handleClickBonusPlacementRoute(cta.routeId!);
                else handleClickRouteSlot(cta.routeId!, cta.slotIndex!);
              },
            }
          : null,
        onCancel: () => {
          setPhoneSel(null);
          setActionError(null);
        },
      };
    }
    if (state.phase === 'game-over') return { tone: 'human', title: promptBannerText };
    if (!canActLocally) {
      return {
        tone: 'ai',
        title: `Waiting for ${actingPlayer?.name ?? 'the next player'}…`,
        detail: state.log[state.log.length - 1]?.text,
      };
    }
    const prompt = state.pendingPrompt;
    if (prompt?.kind === 'displace-relocate') {
      const rem = prompt.remainingPieces;
      return {
        tone: 'warn',
        title: `${humansHere > 1 ? `${actingPlayer?.name} was` : 'You were'} displaced!`,
        detail: `Tap a glowing route for your ${rem[0] === 'merchant' ? 'disc' : 'cube'} (${rem.length} to place).`,
      };
    }
    if (prompt?.kind === 'place-replacement-bonus') {
      return {
        tone: 'warn',
        title: 'Place a new bonus marker',
        detail: `${BONUS_MARKER_META[prompt.markersToPlace[0].kind].shortTitle}: tap any glowing route.`,
      };
    }
    if (prompt) return { tone: 'warn', title: 'Choose your reward' };
    if (isMoveMode) {
      const cap = mode === 'bonus-move-3' ? 3 : getPlayerLiberMax(activePlayer!);
      const n = stagedMoves.length;
      return {
        tone: 'warn',
        title: moveSource
          ? 'Tap a free space to drop it'
          : n >= cap
          ? `All ${cap} moves chosen`
          : mode === 'bonus-move-3'
          ? 'Tap a rival piece to pick up'
          : 'Tap one of your pieces',
        detail: `${n} of ${cap} moved${moveSource ? ' · tap it again to put it back' : ''}`,
        primary:
          n > 0 && !moveSource
            ? {
                label: `Confirm ${n}`,
                onClick: () =>
                  mode === 'bonus-move-3' && activeBonusMarker
                    ? commitAction({
                        type: 'use-bonus-marker',
                        playerId: activePlayer!.id,
                        markerId: activeBonusMarker.id,
                        opponentMoves: stagedMoves,
                      })
                    : commitAction({ type: 'move-tradesmen', playerId: activePlayer!.id, moves: stagedMoves }),
              }
            : null,
        onCancel: cancelPhoneMode,
      };
    }
    if (mode === 'bonus-extra-post' || mode === 'bonus-exchange') {
      return {
        tone: 'warn',
        title: mode === 'bonus-extra-post' ? 'Add a trading post' : 'Swap two offices',
        detail:
          mode === 'bonus-extra-post'
            ? 'Tap any city.'
            : CITIES.some((c) =>
                state.cityOffices[c.id].some((o, i, all) => {
                  const next = all[i + 1];
                  return o && next && (o.ownerId === activePlayer!.id || next.ownerId === activePlayer!.id);
                })
              )
            ? 'Tap a glowing city with your office.'
            : 'No city fits yet: your office must sit beside another one.',
        onCancel: cancelPhoneMode,
      };
    }
    if (confirmEndTurn) {
      const n = state.actionsRemaining;
      return {
        tone: 'warn',
        title: 'End your turn now?',
        detail: `You still have ${n} action${n === 1 ? '' : 's'}.`,
        primary: { label: 'End turn', onClick: endTurnOnPhone },
        onCancel: () => setConfirmEndTurn(false),
      };
    }
    const left = state.actionsRemaining;
    const supply = activePlayer!.supplyTraders + activePlayer!.supplyMerchants;
    return {
      tone: 'human',
      title: `${phoneTurnName} · ${left}/${state.actionsMaxThisTurn} actions left`,
      detail:
        left < 1
          ? 'Use a bonus marker from your desk, or tap End Turn.'
          : mode === 'displace'
          ? 'Tap a rival piece to bump it.'
          : mode === 'claim'
          ? 'Tap a route that is all yours.'
          : supply < 1
          ? 'Supply empty: take Income to hire pieces.'
          : 'Tap a route to place a piece.',
    };
  };

  return (
    <div
      className="ht-viewport"
      style={{ backgroundImage: `url(${HANSA_ASSETS.playmat})` }}
    >
      {/* 1. SLIM SINGLE-ROW TOP BAR */}
      <header className="ht-topbar">
        <div className="ht-top-left">
          <div className="ht-menu-wrap">
            <GameMenu
              theme="burgundy"
              seed={state.seed}
              lan={
                isLan
                  ? {
                      roomId: lan.roomId,
                      connected: lan.connected,
                      clientsCount: lan.clientsCount,
                    }
                  : undefined
              }
              infoItems={[
                { id: 'turn', label: `Turn ${state.turnNumber}` },
                { id: 'cities', label: `Cities ${state.completedCitiesCount}/${TARGET_COMPLETED_CITIES}` },
                { id: 'stack', label: `Bonus Stack ${state.bonusStack.length}` },
              ]}
              actions={[
                {
                  id: 'cutscenes',
                  label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`,
                  icon: <Film size={15} />,
                  onClick: toggleCutscenes,
                },
                {
                  id: 'rules',
                  label: 'Rules & 15 Bonus Markers',
                  icon: <BookOpen size={15} />,
                  badge: isTouch ? undefined : 'G',
                  onClick: () => setHelpState({ open: true, tab: 'rules', cityId: null }),
                },
                ...(isTouch
                  ? []
                  : [
                      {
                        id: 'hotkeys',
                        label: 'Keyboard Controls',
                        icon: <Keyboard size={15} />,
                        badge: '?',
                        onClick: () => setShowHotkeys(true),
                      },
                    ]),
                {
                  id: 'log',
                  label: 'Chronicle Log',
                  icon: <ScrollText size={15} />,
                  badge: isTouch ? undefined : 'L',
                  onClick: () => setShowLogDrawer((v) => !v),
                },
              ]}
              onNewGame={handleNewGame}
              onBackHome={onBackHome}
            />
          </div>

          <div className="ht-meta-pills">
            <span className="ht-meta-pill" title="Game ends immediately at 10 completed cities">
              Cities <strong>{state.completedCitiesCount}/{TARGET_COMPLETED_CITIES}</strong>
            </span>
            <span className="ht-meta-pill" title="Game ends immediately if stack empties on replenish">
              {isPhone ? 'Markers' : 'Bonus Stack'} <strong>{state.bonusStack.length}</strong>
            </span>
            <span className="ht-meta-pill" title="Game ends immediately when anyone reaches 20 PP">
              Goal <strong>{TARGET_VP_END} PP</strong>
            </span>
          </div>
        </div>

        {/* Compact Player Standings Strip (click to view any player's Writing Desk!) */}
        <div className="ht-standings-strip" role="group" aria-label="Player standings">
          {state.players.map((p) => {
            const isAct = state.phase === 'playing' && activePlayer?.id === p.id;
            const isViewed = viewedPlayer?.id === p.id;
            const ctrlCount = CITIES.filter((c) => getCityController(state, c.id) === p.id).length;
            const net = getLargestConnectedNetwork(state, p.id);
            return (
              <button
                key={p.id}
                type="button"
                className={`ht-player-chip${isAct ? ' is-active' : ''}${isViewed ? ' is-viewed' : ''}`}
                style={{ ['--p-hex' as string]: p.colorHex }}
                onClick={() => {
                  setInspectedDeskPlayerId(p.id);
                  if (isPhone) setShowPhoneDesk(true);
                }}
                title={`${p.name}: ${p.vp} PP · ${ctrlCount} controlled cities · Largest network ${net.size}×${getPlayerClavisMultiplier(p)} · Click to inspect Writing Desk`}
              >
                <img src={HANSA_ASSETS.cubes[p.colorId]} alt="" className="ht-chip-cube" />
                <span className="ht-chip-name">{p.name}</span>
                <span className="ht-chip-vp">{p.vp} PP</span>
                <span className="ht-chip-sub">
                  {isPhone ? (
                    <>
                      <Network size={11} aria-label="Network" /> {net.size}
                    </>
                  ) : (
                    <>
                      ★{ctrlCount} · Net {net.size}
                    </>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <div className="ht-top-right">
          <button
            type="button"
            className={`ht-icon-btn${highlightNetworkPlayerId ? ' is-active' : ''}`}
            onClick={() =>
              viewedPlayer &&
              setHighlightNetworkPlayerId((cur) =>
                cur === viewedPlayer.id || (isPhone && cur) ? null : viewedPlayer.id
              )
            }
            aria-label="Highlight Largest Connected Network"
            title="Highlight Largest Connected Network (N)"
          >
            <Network size={14} />
          </button>
          <button
            type="button"
            className={`ht-icon-btn${showLogDrawer ? ' is-active' : ''}`}
            onClick={() => setShowLogDrawer((v) => !v)}
            aria-label="Toggle Chronicle Log"
            title="Chronicle Log (L)"
          >
            <ScrollText size={14} />
          </button>
          <button
            type="button"
            className="ht-icon-btn"
            onClick={() => setHelpState({ open: true, tab: 'rules', cityId: null })}
            aria-label="Rules and Reference"
            title="Rules & Reference (G)"
          >
            <BookOpen size={14} />
          </button>
          <button
            type="button"
            className="ht-icon-btn ht-keys-btn"
            onClick={() => setShowHotkeys(true)}
            aria-label="Keyboard Controls"
            title="Keyboard Controls (?)"
          >
            <Keyboard size={14} />
          </button>
        </div>
      </header>

      {/* 2. CONTEXTUAL ACTION RIBBON */}
      {!isPhone && (
      <div className={`ht-prompt-ribbon is-${promptTone}`} role="status" aria-live="polite">
        <span className="ht-prompt-text">{promptBannerText}</span>
        {actionError && (
          <span className="ht-error-pill" role="alert">
            {actionError}
            <button
              type="button"
              className="ht-err-close"
              onClick={() => setActionError(null)}
              aria-label="Dismiss warning"
            >
              ×
            </button>
          </span>
        )}
        {(mode === 'move' || mode === 'bonus-move-3') && canActLocally && !state.pendingPrompt && (
          <div className="ht-move-controls">
            <button
              type="button"
              className="ht-btn is-primary is-sm"
              disabled={stagedMoves.length === 0}
              onClick={() => {
                if (!activePlayer) return;
                if (mode === 'bonus-move-3' && activeBonusMarker) {
                  commitAction({
                    type: 'use-bonus-marker',
                    playerId: activePlayer.id,
                    markerId: activeBonusMarker.id,
                    opponentMoves: stagedMoves,
                  });
                } else {
                  commitAction({
                    type: 'move-tradesmen',
                    playerId: activePlayer.id,
                    moves: stagedMoves,
                  });
                }
              }}
            >
              <Check size={13} /> Confirm {stagedMoves.length} Move{stagedMoves.length === 1 ? '' : 's'}
            </button>
            <button
              type="button"
              className="ht-btn is-sm"
              onClick={() => {
                setMoveSource(null);
                setStagedMoves([]);
                setActiveBonusMarker(null);
                setMode('place');
              }}
            >
              Cancel
            </button>
          </div>
        )}
        {(mode === 'bonus-extra-post' || mode === 'bonus-exchange') && (
          <button
            type="button"
            className="ht-btn is-sm"
            onClick={() => {
              setActiveBonusMarker(null);
              setMode('place');
            }}
          >
            Cancel Bonus
          </button>
        )}
        <div className="ht-zoom-pills">
          <button
            type="button"
            className="ht-zoom-btn"
            onClick={() => setZoom((z) => Math.max(0.8, +(z - 0.1).toFixed(2)))}
            aria-label="Zoom out"
            title="Zoom Out (-)"
          >
            <Minus size={12} />
          </button>
          <button
            type="button"
            className="ht-zoom-btn"
            onClick={() => setZoom(1)}
            aria-label="Reset zoom"
            title="Reset Zoom (0)"
          >
            <Maximize2 size={11} />
          </button>
          <button
            type="button"
            className="ht-zoom-btn"
            onClick={() => setZoom((z) => Math.min(1.45, +(z + 0.1).toFixed(2)))}
            aria-label="Zoom in"
            title="Zoom In (+)"
          >
            <Plus size={12} />
          </button>
        </div>
      </div>
      )}

      {/* 3. CENTERPIECE FULL-BLEED MEDIEVAL PARCHMENT MAP */}
      <main className="ht-main-board">
        <HansaBoard
          state={state}
          zoom={zoom}
          mode={mode}
          canActLocally={canActLocally}
          localActorId={actingPlayer?.id ?? null}
          highlightNetworkPlayerId={highlightNetworkPlayerId}
          moveSource={moveSource}
          stagedMoves={stagedMoves}
          onClickRouteSlot={handleClickRouteSlot}
          onClickClaimRoute={handleClickClaimRoute}
          onClickBonusPlacementRoute={handleClickBonusPlacementRoute}
          onClickCity={handleClickCity}
          onInspectCity={(cid) => setHelpState({ open: true, tab: 'inspect', cityId: cid })}
          phone={isPhone ? { mapRef, selected: phoneShownSel, ghost: phoneGhost, onPick: handlePhonePick } : null}
        />
        {isPhone && (
          <div className="ht-phone-zoom">
            <button type="button" onClick={() => mapRef.current?.zoomBy(1.5)} aria-label="Zoom in">
              <Plus size={18} />
            </button>
            <button type="button" onClick={() => mapRef.current?.zoomBy(1 / 1.5)} aria-label="Zoom out">
              <Minus size={18} />
            </button>
            <button type="button" onClick={() => mapRef.current?.reset()} aria-label="Show whole map">
              <Maximize2 size={16} />
            </button>
          </div>
        )}
      </main>

      {isPhone && <PhoneBar {...phoneBar()} error={actionError} />}
      {isPhone && me && (
        <PhoneDock
          state={state}
          me={me}
          canAct={canActLocally}
          mode={mode}
          pieceType={selectedPieceType}
          hasClaimable={hasClaimableRoute}
          hasRivalPieces={ROUTES.some((r) => state.routeSpaces[r.id].some((s) => s && s.ownerId !== me.id))}
          hasOwnPieces={ROUTES.some((r) => state.routeSpaces[r.id].some((s) => s && s.ownerId === me.id))}
          onPieceType={setSelectedPieceType}
          onMode={choosePhoneMode}
          onIncome={openIncomeModal}
          onEndTurn={endTurnOnPhone}
          onOpenDesk={() => {
            setInspectedDeskPlayerId(me.id);
            setShowPhoneDesk(true);
          }}
        />
      )}
      {isPhone && showPhoneDesk && viewedPlayer && (
        <PhoneDeskSheet
          state={state}
          player={viewedPlayer}
          isMine={viewedPlayer.id === me?.id}
          canSpend={canActLocally && !state.pendingPrompt && activePlayer?.id === viewedPlayer.id}
          networkShown={highlightNetworkPlayerId === viewedPlayer.id}
          onShowNetwork={() => {
            setHighlightNetworkPlayerId((cur) => (cur === viewedPlayer.id ? null : viewedPlayer.id));
            closePhoneDesk();
            mapRef.current?.reset();
          }}
          onUseMarker={(bm) => {
            closePhoneDesk();
            setPhoneSel(null);
            handleActivateBonusMarker(bm);
            if (bm.kind !== 'develop') mapRef.current?.reset();
          }}
          onClose={closePhoneDesk}
        />
      )}

      {/* 4. BOTTOM TACTILE CARVED-OAK WRITING DESK & ACTION DOCK */}
      {!isPhone && viewedPlayer && (
        <section className="ht-desk-dock" aria-label="Writing Desk and Actions">
          {/* Left: Actions & Piece Selector */}
          <div className="ht-dock-actions">
            <div className="ht-dock-act-head">
              <span className="ht-act-badge">
                Actions <strong>{canActLocally ? state.actionsRemaining : 0}/{state.actionsMaxThisTurn}</strong>
              </span>
              <div className="ht-piece-toggle" role="group" aria-label="Active piece type">
                <button
                  type="button"
                  className={`ht-piece-btn${selectedPieceType === 'trader' ? ' is-selected' : ''}`}
                  onClick={() => setSelectedPieceType('trader')}
                  title="Place Trader Cube (C)"
                >
                  <img src={HANSA_ASSETS.cubes[viewedPlayer.colorId]} alt="" className="ht-mini-piece" />
                  <span>{viewedPlayer.supplyTraders}</span>
                </button>
                <button
                  type="button"
                  className={`ht-piece-btn${selectedPieceType === 'merchant' ? ' is-selected' : ''}`}
                  onClick={() => setSelectedPieceType('merchant')}
                  title="Place Merchant Disc (M)"
                >
                  <img src={HANSA_ASSETS.discs[viewedPlayer.colorId]} alt="" className="ht-mini-piece" />
                  <span>{viewedPlayer.supplyMerchants}</span>
                </button>
                <span className="ht-stock-pill" title="Pieces waiting in General Stock (hire via Income / Bursa)">
                  Stock: <strong>{viewedPlayer.stockTraders}</strong>▪ <strong>{viewedPlayer.stockMerchants}</strong>●
                </span>
              </div>
            </div>

            <div className="ht-action-btn-row">
              <button
                type="button"
                className={`ht-act-btn${mode === 'place' ? ' is-active' : ''}`}
                disabled={!canActLocally || Boolean(state.pendingPrompt) || state.actionsRemaining < 1}
                onClick={() => {
                  setMode('place');
                  setMoveSource(null);
                  setStagedMoves([]);
                }}
              >
                <Compass size={13} /> Place <kbd>1</kbd>
              </button>
              <button
                type="button"
                className={`ht-act-btn${mode === 'displace' ? ' is-active' : ''}`}
                disabled={!canActLocally || Boolean(state.pendingPrompt) || state.actionsRemaining < 1}
                onClick={() => {
                  setMode('displace');
                  setMoveSource(null);
                  setStagedMoves([]);
                }}
              >
                <Swords size={13} /> Displace <kbd>2</kbd>
              </button>
              <button
                type="button"
                className={`ht-act-btn${mode === 'move' ? ' is-active' : ''}`}
                disabled={!canActLocally || Boolean(state.pendingPrompt) || state.actionsRemaining < 1}
                onClick={() => {
                  setMode('move');
                  setMoveSource(null);
                  setStagedMoves([]);
                }}
              >
                <Move size={13} /> Move ({getPlayerLiberMax(viewedPlayer)}) <kbd>3</kbd>
              </button>
              <button
                type="button"
                className="ht-act-btn"
                disabled={
                  !canActLocally ||
                  Boolean(state.pendingPrompt) ||
                  state.actionsRemaining < 1 ||
                  viewedPlayer.stockTraders + viewedPlayer.stockMerchants === 0
                }
                onClick={openIncomeModal}
              >
                <Coins size={13} /> Income ({getPlayerBursaMax(viewedPlayer) >= 99 ? 'ALL' : getPlayerBursaMax(viewedPlayer)}) <kbd>4</kbd>
              </button>
              <button
                type="button"
                className={`ht-act-btn${mode === 'claim' ? ' is-active' : ''}${
                  hasClaimableRoute && canActLocally ? ' is-ready' : ''
                }`}
                disabled={!canActLocally || Boolean(state.pendingPrompt) || !hasClaimableRoute || state.actionsRemaining < 1}
                onClick={() => setMode('claim')}
              >
                <Flag size={13} /> Claim <kbd>5</kbd>
              </button>
              <button
                type="button"
                className={`ht-act-btn is-end${
                  canActLocally && !state.pendingPrompt && state.actionsRemaining === 0 ? ' is-ready' : ''
                }`}
                disabled={!canActLocally || Boolean(state.pendingPrompt)}
                onClick={() => activePlayer && commitAction({ type: 'end-turn', playerId: activePlayer.id })}
              >
                End Turn <kbd>E</kbd>
              </button>
            </div>
          </div>

          {/* Center: 5 Authentic Writing Desk Ability Tracks with 3D Wooden Pieces! */}
          <div className="ht-desk-tracks" aria-label={`${viewedPlayer.name}'s Writing Desk`}>
            <div className="ht-desk-owner-label">
              <span className="ht-owner-swatch" style={{ background: viewedPlayer.colorHex }} />
              <strong>{viewedPlayer.name}&apos;s Writing Desk</strong>
              {inspectedDeskPlayerId && activePlayer && inspectedDeskPlayerId !== activePlayer.id && (
                <button
                  type="button"
                  className="ht-link-btn"
                  onClick={() => setInspectedDeskPlayerId(null)}
                >
                  Back to Yours
                </button>
              )}
            </div>

            <div className="ht-tracks-row">
              {/* Clavis Urbis */}
              <div className="ht-track-box" title={ABILITY_META.clavis.summary}>
                <div className="ht-track-lbl">
                  <img src={HANSA_ASSETS.tokens.clavis} alt="" className="ht-track-emblem" />
                  <span>Keys</span>
                </div>
                <div className="ht-track-slots">
                  {CLAVIS_TRACK_VALUES.map((val, idx) => {
                    const covered = idx > viewedPlayer.desk.clavis;
                    return (
                      <span key={idx} className={`ht-tslot${covered ? ' is-covered' : ' is-open'}`}>
                        {covered ? (
                          <img src={HANSA_ASSETS.cubes[viewedPlayer.colorId]} alt="" className="ht-desk-piece" />
                        ) : (
                          `${val}×`
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Privilegium */}
              <div className="ht-track-box" title={ABILITY_META.privilegium.summary}>
                <div className="ht-track-lbl">
                  <img src={HANSA_ASSETS.tokens.privilegium} alt="" className="ht-track-emblem" />
                  <span>Privilege</span>
                  <em className="ht-max4">+4</em>
                </div>
                <div className="ht-track-slots">
                  {PRIVILEGIUM_TRACK_VALUES.map((col, idx) => {
                    const covered = idx > viewedPlayer.desk.privilegium;
                    const pm = PRIVILEGE_META[col];
                    return (
                      <span
                        key={col}
                        className={`ht-tslot${covered ? ' is-covered' : ' is-open'}`}
                        style={{ background: pm.fill, color: pm.text, borderColor: pm.stroke }}
                      >
                        {covered ? (
                          <img src={HANSA_ASSETS.cubes[viewedPlayer.colorId]} alt="" className="ht-desk-piece" />
                        ) : (
                          pm.label[0]
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Liber Sophiae (Merchant Discs!) */}
              <div className="ht-track-box" title={ABILITY_META.liber.summary}>
                <div className="ht-track-lbl">
                  <img src={HANSA_ASSETS.tokens.liber} alt="" className="ht-track-emblem" />
                  <span>Move</span>
                  <em className="ht-max4">+4</em>
                </div>
                <div className="ht-track-slots">
                  {LIBER_TRACK_VALUES.map((val, idx) => {
                    const covered = idx > viewedPlayer.desk.liber;
                    return (
                      <span key={idx} className={`ht-tslot is-round${covered ? ' is-covered' : ' is-open'}`}>
                        {covered ? (
                          <img src={HANSA_ASSETS.discs[viewedPlayer.colorId]} alt="" className="ht-desk-piece" />
                        ) : (
                          val
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Actiones */}
              <div className="ht-track-box" title={ABILITY_META.actions.summary}>
                <div className="ht-track-lbl">
                  <img src={HANSA_ASSETS.tokens.bonusGold} alt="" className="ht-track-emblem" />
                  <span>Actions</span>
                  <em className="ht-max4">+4</em>
                </div>
                <div className="ht-track-slots">
                  {ACTION_TRACK_VALUES.map((val, idx) => {
                    const covered = idx > viewedPlayer.desk.actions;
                    return (
                      <span key={idx} className={`ht-tslot${covered ? ' is-covered' : ' is-open'}`}>
                        {covered ? (
                          <img src={HANSA_ASSETS.cubes[viewedPlayer.colorId]} alt="" className="ht-desk-piece" />
                        ) : (
                          val
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Bursa */}
              <div className="ht-track-box" title={ABILITY_META.bursa.summary}>
                <div className="ht-track-lbl">
                  <img src={HANSA_ASSETS.tokens.bursa} alt="" className="ht-track-emblem" />
                  <span>Bursa</span>
                  <em className="ht-max4">+4</em>
                </div>
                <div className="ht-track-slots">
                  {BURSA_TRACK_VALUES.map((val, idx) => {
                    const covered = idx > viewedPlayer.desk.bursa;
                    return (
                      <span key={idx} className={`ht-tslot${covered ? ' is-covered' : ' is-open'}`}>
                        {covered ? (
                          <img src={HANSA_ASSETS.cubes[viewedPlayer.colorId]} alt="" className="ht-desk-piece" />
                        ) : val >= 99 ? (
                          '∞'
                        ) : (
                          val
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Right: Collected Bonus Marker Medallions */}
          <div className="ht-bonus-tray">
            <div className="ht-bonus-head">
              <Sparkles size={13} />
              <strong>Bonus Markers ({viewedPlayer.bonusMarkers.length})</strong>
              <span className="ht-bonus-vp">
                +{scoreBonusMarkersCount(viewedPlayer.bonusMarkers.length)} PP
              </span>
            </div>
            <div className="ht-bonus-list">
              {viewedPlayer.bonusMarkers.length === 0 ? (
                <span className="ht-muted-sm">Claim a route with a seal to collect</span>
              ) : (
                viewedPlayer.bonusMarkers.map((bm) => {
                  const canSpend =
                    !bm.used &&
                    canActLocally &&
                    !state.pendingPrompt &&
                    activePlayer?.id === viewedPlayer.id;
                  return (
                    <button
                      key={bm.id}
                      type="button"
                      className={`ht-bm-chip${bm.used ? ' is-used' : ''}${
                        activeBonusMarker?.id === bm.id ? ' is-active' : ''
                      }`}
                      disabled={!canSpend}
                      onClick={() => handleActivateBonusMarker(bm)}
                      title={`${BONUS_MARKER_META[bm.kind].title}: ${BONUS_MARKER_META[bm.kind].description}${
                        bm.used ? ' (Already spent — still counts for end-game PP!)' : ''
                      }`}
                    >
                      <img
                        src={bm.gold ? HANSA_ASSETS.tokens.bonusGold : HANSA_ASSETS.tokens.bonusNormal}
                        alt=""
                        className="ht-bm-icon"
                      />
                      <span>{BONUS_MARKER_META[bm.kind].shortTitle}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </section>
      )}

      {/* 5. EXPLICIT CHOICE MODALS (All support Peek Board P + role="dialog"!) */}
      {hasChoiceModal &&
        (choicePeekBoard ? (
          <div className="ht-peek-bar" role="status" aria-live="polite">
            <span>Inspecting the Hanseatic map…</span>
            <button
              type="button"
              className="ht-btn is-primary is-sm"
              onClick={() => setChoicePeekBoard(false)}
            >
              <Eye size={13} /> Return to Choice <kbd>P</kbd>
            </button>
          </div>
        ) : (
          <div
            className="ht-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Resolve Hanseatic action choice"
          >
            <div className="ht-choice-modal">
              {/* 5A. CLAIM ROUTE REWARD MODAL */}
              {hasClaimModal && state.pendingPrompt?.kind === 'claim-route-reward' && activePlayer && (
                <>
                  <div className="ht-modal-head">
                    <div>
                      <span className="ht-modal-kicker">TRADE ROUTE CLAIMED</span>
                      <h3>
                        {CITY_BY_ID[ROUTE_BY_ID[state.pendingPrompt.routeId].from].name} ↔{' '}
                        {CITY_BY_ID[ROUTE_BY_ID[state.pendingPrompt.routeId].to].name}
                      </h3>
                    </div>
                    <button
                      type="button"
                      className="ht-btn is-sm"
                      onClick={() => setChoicePeekBoard(true)}
                    >
                      <Eye size={13} /> Peek Board <kbd>P</kbd>
                    </button>
                  </div>
                  {state.pendingPrompt.claimedBonusMarker && (
                    <div className="ht-bonus-banner">
                      <img
                        src={
                          state.pendingPrompt.claimedBonusMarker.gold
                            ? HANSA_ASSETS.tokens.bonusGold
                            : HANSA_ASSETS.tokens.bonusNormal
                        }
                        alt=""
                        className="ht-bm-icon"
                      />
                      <span>
                        Collected Bonus Marker:{' '}
                        <strong>
                          {BONUS_MARKER_META[state.pendingPrompt.claimedBonusMarker.kind].title}
                        </strong>
                      </span>
                    </div>
                  )}
                  <p className="ht-muted" style={{ margin: '6px 0 12px' }}>
                    Choose one reward for completing this route (remaining route pieces return to your General Stock):
                  </p>
                  <div className="ht-choice-list">
                    {claimOptions.map((opt, idx) => (
                      <button
                        key={`${opt.kind}-${opt.cityId}-${opt.coellenIndex ?? idx}`}
                        type="button"
                        className="ht-choice-opt"
                        disabled={!opt.ok}
                        onClick={() => {
                          if (opt.kind === 'office') {
                            commitAction({
                              type: 'resolve-claim-route',
                              playerId: activePlayer.id,
                              choice: { kind: 'office', cityId: opt.cityId },
                            });
                          } else if (opt.kind === 'upgrade' && opt.track) {
                            commitAction({
                              type: 'resolve-claim-route',
                              playerId: activePlayer.id,
                              choice: { kind: 'upgrade', track: opt.track, cityId: opt.cityId },
                            });
                          } else if (opt.kind === 'coellen' && opt.coellenIndex !== undefined) {
                            commitAction({
                              type: 'resolve-claim-route',
                              playerId: activePlayer.id,
                              choice: { kind: 'coellen', coellenIndex: opt.coellenIndex },
                            });
                          }
                        }}
                      >
                        <img
                          src={
                            opt.kind === 'upgrade' && opt.track
                              ? HANSA_ASSETS.trackIcon(opt.track)
                              : opt.pieceType === 'merchant'
                              ? HANSA_ASSETS.discs[activePlayer.colorId]
                              : HANSA_ASSETS.cubes[activePlayer.colorId]
                          }
                          alt=""
                          className="ht-choice-img"
                        />
                        <div className="ht-choice-text">
                          <strong>{opt.label}</strong>
                          <span>{opt.ok ? opt.subtitle : opt.reason}</span>
                        </div>
                      </button>
                    ))}
                    <button
                      type="button"
                      className="ht-btn"
                      onClick={() =>
                        commitAction({
                          type: 'resolve-claim-route',
                          playerId: activePlayer.id,
                          choice: { kind: 'none' },
                        })
                      }
                    >
                      Clear Route Only (Return all pieces to Stock)
                    </button>
                  </div>
                </>
              )}

              {/* 5B. INCOME (BURSA) MODAL */}
              {showIncomeModal && activePlayer && (
                <>
                  <div className="ht-modal-head">
                    <div>
                      <span className="ht-modal-kicker">INCOME ACTION (BURSA)</span>
                      <h3>
                        Hire up to{' '}
                        {getPlayerBursaMax(activePlayer) >= 99
                          ? 'ALL'
                          : getPlayerBursaMax(activePlayer)}{' '}
                        Pieces from General Stock
                      </h3>
                    </div>
                    <div className="ht-head-actions">
                      <button
                        type="button"
                        className="ht-btn is-sm"
                        onClick={() => setChoicePeekBoard(true)}
                      >
                        <Eye size={13} /> Peek Board <kbd>P</kbd>
                      </button>
                      <button
                        type="button"
                        className="ht-icon-close"
                        onClick={() => setShowIncomeModal(false)}
                        aria-label="Cancel Income action"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>
                  <div className="ht-income-rows">
                    <div className="ht-income-row">
                      <img src={HANSA_ASSETS.cubes[activePlayer.colorId]} alt="" className="ht-choice-img" />
                      <div>
                        <strong>Traders (Cubes)</strong>
                        <span className="ht-muted">In Stock: {activePlayer.stockTraders}</span>
                      </div>
                      <div className="ht-stepper">
                        <button
                          type="button"
                          className="ht-btn is-sm"
                          disabled={incomeTraders <= 0}
                          onClick={() => setIncomeTraders((v) => Math.max(0, v - 1))}
                        >
                          −
                        </button>
                        <strong>{incomeTraders}</strong>
                        <button
                          type="button"
                          className="ht-btn is-sm"
                          disabled={
                            incomeTraders >= activePlayer.stockTraders ||
                            incomeTraders + incomeMerchants >= getPlayerBursaMax(activePlayer)
                          }
                          onClick={() => setIncomeTraders((v) => v + 1)}
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="ht-income-row">
                      <img src={HANSA_ASSETS.discs[activePlayer.colorId]} alt="" className="ht-choice-img" />
                      <div>
                        <strong>Merchants (Discs)</strong>
                        <span className="ht-muted">In Stock: {activePlayer.stockMerchants}</span>
                      </div>
                      <div className="ht-stepper">
                        <button
                          type="button"
                          className="ht-btn is-sm"
                          disabled={incomeMerchants <= 0}
                          onClick={() => setIncomeMerchants((v) => Math.max(0, v - 1))}
                        >
                          −
                        </button>
                        <strong>{incomeMerchants}</strong>
                        <button
                          type="button"
                          className="ht-btn is-sm"
                          disabled={
                            incomeMerchants >= activePlayer.stockMerchants ||
                            incomeTraders + incomeMerchants >= getPlayerBursaMax(activePlayer)
                          }
                          onClick={() => setIncomeMerchants((v) => v + 1)}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="ht-modal-foot">
                    <button
                      type="button"
                      className="ht-btn is-primary"
                      disabled={incomeTraders + incomeMerchants <= 0}
                      onClick={() =>
                        commitAction({
                          type: 'income',
                          playerId: activePlayer.id,
                          traders: incomeTraders,
                          merchants: incomeMerchants,
                        })
                      }
                    >
                      Hire {incomeTraders + incomeMerchants} Piece
                      {incomeTraders + incomeMerchants === 1 ? '' : 's'} (1 Action)
                    </button>
                  </div>
                </>
              )}

              {/* 5C. DISPLACE CONFIRMATION MODAL */}
              {displaceTarget && displaceVictim && activePlayer && (
                <>
                  <div className="ht-modal-head">
                    <div>
                      <span className="ht-modal-kicker">DISPLACE OPPONENT</span>
                      <h3>
                        Bump {getPlayerById(state, displaceVictim.ownerId).name}&apos;s{' '}
                        {displaceVictim.pieceType === 'merchant' ? 'Merchant Disc' : 'Trader Cube'}
                      </h3>
                    </div>
                    <div className="ht-head-actions">
                      <button
                        type="button"
                        className="ht-btn is-sm"
                        onClick={() => setChoicePeekBoard(true)}
                      >
                        <Eye size={13} /> Peek Board <kbd>P</kbd>
                      </button>
                      <button
                        type="button"
                        className="ht-icon-close"
                        onClick={() => setDisplaceTarget(null)}
                        aria-label="Cancel displacement"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>
                  <p className="ht-muted" style={{ marginBottom: 12 }}>
                    Displacing costs <strong>1 placed piece</strong> +{' '}
                    <strong>
                      {displaceExtraCost} extra piece{displaceExtraCost === 1 ? '' : 's'} returned to Stock
                    </strong>
                    . Your opponent will immediately place their piece + {displaceExtraCost} free from Stock onto adjacent routes!
                  </p>
                  <div className="ht-choice-list">
                    {(['trader', 'merchant'] as PieceType[]).map((myPt) => {
                      const remTrad = activePlayer.supplyTraders - (myPt === 'trader' ? 1 : 0);
                      const remMerch = activePlayer.supplyMerchants - (myPt === 'merchant' ? 1 : 0);
                      const hasPlaced = myPt === 'trader' ? activePlayer.supplyTraders >= 1 : activePlayer.supplyMerchants >= 1;
                      const payTrad = Math.min(Math.max(0, remTrad), displaceExtraCost);
                      const payMerch = displaceExtraCost - payTrad;
                      const ok = hasPlaced && remTrad >= payTrad && remMerch >= payMerch && payMerch >= 0;
                      return (
                        <button
                          key={myPt}
                          type="button"
                          className="ht-choice-opt"
                          disabled={!ok}
                          onClick={() =>
                            commitAction({
                              type: 'displace-tradesman',
                              playerId: activePlayer.id,
                              routeId: displaceTarget.routeId,
                              slotIndex: displaceTarget.slotIndex,
                              myPieceType: myPt,
                              paymentTraders: payTrad,
                              paymentMerchants: payMerch,
                            })
                          }
                        >
                          <img
                            src={
                              myPt === 'merchant'
                                ? HANSA_ASSETS.discs[activePlayer.colorId]
                                : HANSA_ASSETS.cubes[activePlayer.colorId]
                            }
                            alt=""
                            className="ht-choice-img"
                          />
                          <div className="ht-choice-text">
                            <strong>
                              Place {myPt === 'merchant' ? 'Merchant Disc' : 'Trader Cube'}
                            </strong>
                            <span>
                              {ok
                                ? `Returns ${payTrad > 0 ? `${payTrad} Trader${payTrad === 1 ? '' : 's'}` : ''}${
                                    payTrad > 0 && payMerch > 0 ? ' + ' : ''
                                  }${payMerch > 0 ? `${payMerch} Merchant${payMerch === 1 ? '' : 's'}` : ''} to Stock`
                                : 'Not enough pieces in Personal Supply'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {/* 5D. DEVELOP 1 ABILITY BONUS MARKER MODAL */}
              {hasDevelopBonusModal && activeBonusMarker && activePlayer && (
                <>
                  <div className="ht-modal-head">
                    <div>
                      <span className="ht-modal-kicker">BONUS MARKER: DEVELOP 1 ABILITY</span>
                      <h3>Choose an Ability Track to Upgrade</h3>
                    </div>
                    <div className="ht-head-actions">
                      <button
                        type="button"
                        className="ht-btn is-sm"
                        onClick={() => setChoicePeekBoard(true)}
                      >
                        <Eye size={13} /> Peek Board <kbd>P</kbd>
                      </button>
                      <button
                        type="button"
                        className="ht-icon-close"
                        onClick={() => setActiveBonusMarker(null)}
                        aria-label="Cancel Develop Bonus Marker"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>
                  <div className="ht-choice-list">
                    {ALL_ABILITY_TRACKS.map((tr) => {
                      const meta = ABILITY_META[tr];
                      const cur = activePlayer.desk[tr];
                      const maxed = cur >= meta.maxSteps;
                      return (
                        <button
                          key={tr}
                          type="button"
                          className="ht-choice-opt"
                          disabled={maxed}
                          onClick={() =>
                            commitAction({
                              type: 'use-bonus-marker',
                              playerId: activePlayer.id,
                              markerId: activeBonusMarker.id,
                              upgradeTrack: tr,
                            })
                          }
                        >
                          <img src={HANSA_ASSETS.trackIcon(tr)} alt="" className="ht-choice-img" />
                          <div className="ht-choice-text">
                            <strong>
                              {meta.name} ({cur}/{meta.maxSteps})
                            </strong>
                            <span>{maxed ? 'Already fully developed' : meta.summary}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {/* 5E. EXCHANGE OFFICES BONUS MARKER MODAL */}
              {hasExchangeModal && activeBonusMarker && exchangeCityId && activePlayer && (
                <>
                  <div className="ht-modal-head">
                    <div>
                      <span className="ht-modal-kicker">BONUS MARKER: EXCHANGE OFFICES</span>
                      <h3>Swap Two Adjacent Offices in {CITY_BY_ID[exchangeCityId].name}</h3>
                    </div>
                    <div className="ht-head-actions">
                      <button
                        type="button"
                        className="ht-btn is-sm"
                        onClick={() => setChoicePeekBoard(true)}
                      >
                        <Eye size={13} /> Peek Board <kbd>P</kbd>
                      </button>
                      <button
                        type="button"
                        className="ht-icon-close"
                        onClick={() => {
                          setExchangeCityId(null);
                          setActiveBonusMarker(null);
                          setMode('place');
                        }}
                        aria-label="Cancel Exchange Offices"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>
                  <div className="ht-choice-list">
                    {(state.cityOffices[exchangeCityId] ?? []).map((occ, idx, arr) => {
                      const next = arr[idx + 1];
                      if (!occ || !next) return null;
                      const involvesYou = occ.ownerId === activePlayer.id || next.ownerId === activePlayer.id;
                      const p1 = getPlayerById(state, occ.ownerId);
                      const p2 = getPlayerById(state, next.ownerId);
                      return (
                        <button
                          key={idx}
                          type="button"
                          className="ht-choice-opt"
                          disabled={!involvesYou}
                          onClick={() =>
                            commitAction({
                              type: 'use-bonus-marker',
                              playerId: activePlayer.id,
                              markerId: activeBonusMarker.id,
                              cityId: exchangeCityId,
                              swapLeftIndex: idx,
                            })
                          }
                        >
                          <ArrowLeftRight size={20} />
                          <div className="ht-choice-text">
                            <strong>
                              Swap Slot {idx + 1} ({p1.name}) ⇄ Slot {idx + 2} ({p2.name})
                            </strong>
                            <span>
                              {involvesYou
                                ? 'Ignores Privilege color & cube/disc shape (shifts rightmost tiebreaker!)'
                                : 'Must involve one of your own offices'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        ))}

      {/* 6. FINAL END-GAME SCORECARD MODAL */}
      {state.phase === 'game-over' && state.finalScores && !activeCutscene && (
        <div
          className="ht-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Hansa Teutonica Final Scoring"
        >
          <div className="ht-help-modal">
            <div className="ht-modal-head">
              <div>
                <span className="ht-modal-kicker">HANSEATIC LEAGUE FINAL SCORING</span>
                <h2>
                  <Award size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  {state.winnerIds.map((id) => getPlayerById(state, id).name).join(' & ')} Triumph!
                </h2>
              </div>
              <button type="button" className="ht-btn is-primary" onClick={handleNewGame}>
                Play Again
              </button>
            </div>
            <div className="ht-modal-body">
              <p className="ht-muted" style={{ marginBottom: 12 }}>
                End trigger: <strong>{state.endReason}</strong> · Seed #{formatSeed(state.seed)}
              </p>
              <table className="ht-score-table">
                <thead>
                  <tr>
                    <th>Guild</th>
                    <th>Board PP</th>
                    <th>Maxed Desk</th>
                    <th>Bonus Seals</th>
                    <th>Coellen</th>
                    <th>Cities (×2)</th>
                    <th>Network × Keys</th>
                    <th>Total PP</th>
                  </tr>
                </thead>
                <tbody>
                  {state.finalScores.map((sc, rank) => {
                    const p = getPlayerById(state, sc.playerId);
                    const isWin = state.winnerIds.includes(sc.playerId);
                    return (
                      <tr key={sc.playerId} className={isWin ? 'is-winner' : undefined}>
                        <td>
                          <span className="ht-score-guild">
                            <strong>#{rank + 1}</strong>
                            <img src={HANSA_ASSETS.cubes[p.colorId]} alt="" className="ht-mini-piece" />
                            <span>{p.name}</span>
                          </span>
                        </td>
                        <td>{sc.inGameVp}</td>
                        <td>{sc.maxedTracksVp}</td>
                        <td>
                          {sc.bonusMarkersVp} <small>({sc.bonusMarkerCount})</small>
                        </td>
                        <td>{sc.coellenVp}</td>
                        <td>
                          {sc.controlledCitiesVp} <small>({sc.controlledCitiesCount})</small>
                        </td>
                        <td>
                          {sc.largestNetworkVp}{' '}
                          <small>
                            ({sc.largestNetworkCities}×{sc.clavisMultiplier})
                          </small>
                        </td>
                        <td>
                          <strong className="ht-total-vp">{sc.totalVp}</strong>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 7. SLIDE-OVER CHRONICLE LOG DRAWER (`L`) */}
      {showLogDrawer && (
        <aside
          className="ht-log-drawer"
          role="dialog"
          aria-modal="false"
          aria-label="Hanseatic Chronicle Log"
        >
          <div className="ht-modal-head">
            <div>
              <span className="ht-modal-kicker">HANSEATIC CHRONICLE</span>
              <h3>Match History</h3>
            </div>
            <button
              type="button"
              className="ht-icon-close"
              onClick={() => setShowLogDrawer(false)}
              aria-label="Close Chronicle log"
            >
              <X size={15} />
            </button>
          </div>
          <div className="ht-log-list">
            {[...state.log].reverse().map((entry) => {
              const p = entry.playerId ? state.players.find((pl) => pl.id === entry.playerId) : null;
              return (
                <div
                  key={entry.id}
                  className={`ht-log-item is-${entry.tone ?? 'info'}`}
                  style={p ? { borderLeftColor: p.colorHex } : undefined}
                >
                  <span className="ht-log-turn">T{entry.turn}</span>
                  <span>{entry.text}</span>
                </div>
              );
            })}
          </div>
        </aside>
      )}

      {/* 8. RULES, WRITING DESK & CITY INSPECTOR (`G` / click any city) */}
      {helpState.open && (
        <HansaHelpCard
          state={state}
          initialTab={helpState.tab}
          inspectCityId={helpState.cityId}
          onClose={() => setHelpState((h) => ({ ...h, open: false }))}
        />
      )}

      {/* 9. KEYBOARD HOTKEYS GUIDE (`?`) */}
      {showHotkeys && (
        <HotkeysGuideModal
          title="Hansa Teutonica Controls"
          subtitle="Click empty route spaces to place pieces, or use 1–5 to switch action modes."
          accentColor="#d9a426"
          shortcuts={HOTKEY_SPECS}
          onClose={() => setShowHotkeys(false)}
        />
      )}

      {/* 10. VISUAL CUTSCENE MODAL (`CombatCutsceneModal` with Peek Board P + Cutscenes Toggle) */}
      {activeCutscene && (() => {
        const actor = getPlayerById(state, activeCutscene.actorPlayerId);
        const target = activeCutscene.targetPlayerId
          ? getPlayerById(state, activeCutscene.targetPlayerId)
          : null;
        return (
          <CombatCutsceneModal
            stay={activeCutscene.kind === 'game-over'}
            kicker={
              activeCutscene.kind === 'east-west'
                ? 'EAST–WEST TRADE ROUTE'
                : activeCutscene.kind === 'coellen'
                ? 'COELLEN MERCHANT PRIVILEGE'
                : activeCutscene.kind === 'displaced'
                ? 'ROUTE DISPLACEMENT'
                : activeCutscene.kind === 'game-over'
                ? 'END OF HANSEATIC LEAGUE'
                : 'TRADE ROUTE CLAIMED'
            }
            title={activeCutscene.title}
            subtitle={activeCutscene.subtitle}
            accentColor={actor.colorHex}
            peekBoard={cutscenePeek}
            onTogglePeek={() => setCutscenePeek((v) => !v)}
            onDisableCutscenes={() => setCutscenesEnabled(false)}
            onClose={() => {
              setActiveCutscene(null);
              setCutscenePeek(false);
            }}
            leftSide={{
              roleLabel: 'ACTIVE GUILD',
              name: actor.name,
              accentColor: actor.colorHex,
              imageUrl:
                activeCutscene.kind === 'coellen'
                  ? HANSA_ASSETS.discs[actor.colorId]
                  : HANSA_ASSETS.cubes[actor.colorId],
              imageFit: 'contain',
              stats: [
                { label: 'Prestige', value: `${actor.vp} PP`, tone: 'gold' },
                { label: 'Supply', value: `${actor.supplyTraders}▪ ${actor.supplyMerchants}●` },
              ],
            }}
            rightSide={
              target
                ? {
                    roleLabel: 'DISPLACED RIVAL',
                    name: target.name,
                    accentColor: target.colorHex,
                    imageUrl: HANSA_ASSETS.cubes[target.colorId],
                    imageFit: 'contain',
                    stats: [
                      { label: 'Prestige', value: `${target.vp} PP`, tone: 'gold' },
                      { label: 'Bonus', value: 'Free pieces from Stock!', tone: 'good' },
                    ],
                  }
                : undefined
            }
            centerBadge={
              activeCutscene.vpDelta
                ? { primary: `+${activeCutscene.vpDelta} PP`, secondary: 'PRESTIGE', tone: 'gold' }
                : undefined
            }
          >
            <ul className="ht-cutscene-details">
              {activeCutscene.details.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </CombatCutsceneModal>
        );
      })()}

      {/* 11. NON-BLOCKING BOTTOM-RIGHT AI SPOTLIGHT TOAST (suppressed while Log Drawer open) */}
      {aiToast && !showLogDrawer && !isPhone && (
        <div
          className="ht-ai-toast"
          style={{ borderLeftColor: aiToast.color }}
          role="status"
          aria-live="polite"
        >
          {aiToast.text}
        </div>
      )}
    </div>
  );
};
