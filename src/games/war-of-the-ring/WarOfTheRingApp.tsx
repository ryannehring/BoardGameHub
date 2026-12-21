import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crown,
  Eye,
  Film,
  Flame,
  Keyboard,
  MapPin,
  Play,
  RotateCcw,
  ScrollText,
  Search,
  Shield,
  Swords,
  Users,
  Wifi,
  WifiOff,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CardHandFan } from '../../hub/CardHandFan';
import { GameMenu } from '../../hub/GameMenu';
import { SeedBadge, SeedInputRow } from '../../hub/SeedControls';
import { generateCryptoSeed, resolveGameSeed } from '../../hub/random';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import {
  ActionDieView,
  CharacterCardSprite,
  DIE_FACE_META,
  EVENT_DIE_META,
  EventCardArtLayer,
  EventCardSprite,
  isCharacterDeck,
} from './WotrCardArt';
import { DECK_SHEET_URLS, EVENT_CARDS, EVENT_CARD_BY_ID } from './cardsData';
import {
  COMPANIONS,
  MINIONS,
  MORDOR_TRACK_COORDS,
  NATION_META,
  REGIONS,
  REGION_BY_ID,
} from './mapData';
import type {
  ActionDieFace,
  CompanionId,
  ElvenRingId,
  MinionId,
  NationId,
  Side,
  WotrState,
} from './types';
import { getAiActingSide, takeWotrAiStep } from './wotrAi';
import {
  FP_NATIONS,
  SHADOW_NATIONS,
  actionAdvancePolitics,
  actionAttack,
  actionDrawEventCard,
  actionHideFellowship,
  actionMoveArmy,
  actionMoveFellowship,
  actionMoveCharacters,
  actionMusterUnits,
  actionPlayEventCard,
  actionSeparateCompanion,
  actionSummonCharacter,
  canMoveArmyBetween,
  canPassActionTurn,
  canPlayEventCardWithDie,
  canSummonCharacter,
  changeFellowshipGuide,
  confirmHuntAllocation,
  continueOrEndBattle,
  createWotrGame,
  declareFellowship,
  discardExcessCard,
  endFellowshipPhase,
  enterMordor,
  getArmyCombatStrength,
  getArmyLeadership,
  getArmyUnitCount,
  getEligibleGuides,
  getEventCardPlayability,
  getHuntAllocationBounds,
  getMusterTargetsForNation,
  getReachableRegionsForFellowship,
  getShadowEyesInHuntBox,
  getUnusedDice,
  otherSide,
  passActionTurn,
  resolveHuntDamageChoice,
  submitCombatCard,
  useElvenRing,
  type CharacterMove,
} from './wotrEngine';
import { WOTR_CUTOUT_ASSETS } from './wotrCutoutAssets';
import { WotrBattleModal } from './WotrBattleModal';
import { WotrMiddleEarthBoard } from './WotrMiddleEarthBoard';
import { WotrPhoneTable, getCardPlayOptions } from './WotrPhone';
import {
  getMoverTargets,
  getMovers,
  groupOf,
  moverName,
  planTargets,
  remainingMovers,
  validPlan,
  type Mover,
  type MoverId,
  type SummonId,
} from './wotrMovers';
import { RegionMiniaturesPopup } from './WotrMiniatures';
import { WOTR_MAP_HEIGHT, WOTR_MAP_WIDTH, projectWotrPoint } from './wotrCartography';
import './wotrTheme.css';

import {
  countWord,
  moverIcon,
  NO_PLAN,
  summonName,
  WOTR_SETUP_WAVES,
  type MapActionMode,
  type SetupMode,
  type ZoomModalTarget,
} from './viewHelpers';
import { WotrReferenceModal, WotrZoomModal } from './components/WotrModals';
import { WotrLanLobby, WotrSetup } from './components/WotrSetup';
import { WotrHandDock } from './components/WotrHandDock';
import { WotrCommandConsole } from './components/WotrCommandConsole';

export const WarOfTheRingApp: React.FC<GameAppProps> = ({
  initialRoomCode,
  onBackHome,
}) => {
  // === ALL HOOKS AT TOP (NO HOOKS BELOW EARLY RETURNS) ===
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const [state, setState] = useState<WotrState | null>(null);
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);

  // Setup state
  const [setupMode, setSetupMode] = useState<SetupMode>(initialRoomCode ? 'lan' : 'ai');
  const [humanSide, setHumanSide] = useState<Side>('fp');
  const [fpName, setFpName] = useState('Free Peoples');
  const [shadowName, setShadowName] = useState('Dark Lord Sauron');
  const [seedInput, setSeedInput] = useState('');
  const [lanPlayerName, setLanPlayerName] = useState('Ring-bearer');
  const [lanRoomInput, setLanRoomInput] = useState(initialRoomCode ?? 'MORDOR');

  // Table UI state
  const [selectedDieId, setSelectedDieId] = useState<string | null>(null);
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>('rivendell');
  const [mapActionMode, setMapActionMode] = useState<MapActionMode>(null);
  const [huntAllocDraft, setHuntAllocDraft] = useState<number>(1);
  const [ringPickerId, setRingPickerId] = useState<ElvenRingId | null>(null);
  const [mapZoom, setMapZoom] = useState<number>(1);
  const [mapPan, setMapPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [handCollapsed, setHandCollapsed] = useState<boolean>(false);
  const [commandCollapsed, setCommandCollapsed] = useState<boolean>(false);
  const [showCrispLabels, setShowCrispLabels] = useState<boolean>(true);
  const [activeEdgeDrawer, setActiveEdgeDrawer] = useState<
    'region' | 'politics' | 'heroes' | 'log' | null
  >(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [zoomModal, setZoomModal] = useState<ZoomModalTarget>(null);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [rulesTab, setRulesTab] = useState<'rules' | 'characters' | 'cards'>('rules');
  const [cardDeckFilter, setCardDeckFilter] = useState<'all' | 'fp' | 'shadow'>('all');
  const [selectedHandCardId, setSelectedHandCardId] = useState<string | null>(null);
  const [hoveredHandCardId, setHoveredHandCardId] = useState<string | null>(null);
  const [hoveredModalCardId, setHoveredModalCardId] = useState<string | null>(null);
  const [keepGarrison, setKeepGarrison] = useState<boolean>(true);
  const [aiToast, setAiToast] = useState<{ side: Side; text: string } | null>(null);
  const [battlePeekBoard, setBattlePeekBoard] = useState<boolean>(false);
  const [battleDiceAnimating, setBattleDiceAnimating] = useState<boolean>(false);
  const [dismissedBattleReportId, setDismissedBattleReportId] = useState<number>(0);
  const [showHotkeysModal, setShowHotkeysModal] = useState<boolean>(false);
  const [menuToast, setMenuToast] = useState<string | null>(null);
  const { cutscenesEnabled, toggleCutscenes } = useCutscenesPreference('war-of-the-ring');
  const prevLogIdRef = useRef<number>(0);
  const prevBattleIdRef = useRef<string | null>(null);
  const mapViewportRef = useRef<HTMLDivElement | null>(null);
  const mapCanvasRef = useRef<HTMLDivElement | null>(null);
  const consoleChoiceRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef({ zoom: 1, panX: 0, panY: 0 });
  cameraRef.current = { zoom: mapZoom, panX: mapPan.x, panY: mapPan.y };
  const panDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const clampPan = useCallback((panX: number, panY: number, zoom: number) => {
    const vp = mapViewportRef.current;
    const canvas = mapCanvasRef.current;
    if (!vp || !canvas) return { x: panX, y: panY };
    const maxPanX = Math.max(160, (canvas.offsetWidth * zoom - vp.clientWidth) / 2 + 220);
    const maxPanY = Math.max(140, (canvas.offsetHeight * zoom - vp.clientHeight) / 2 + 200);
    return {
      x: Math.max(-maxPanX, Math.min(maxPanX, panX)),
      y: Math.max(-maxPanY, Math.min(maxPanY, panY)),
    };
  }, []);

  const applyZoomAt = useCallback(
    (rawZoom: number, clientX?: number, clientY?: number) => {
      const newZoom = Math.max(1, Math.min(3, Number(rawZoom.toFixed(2))));
      const { zoom: oldZoom, panX, panY } = cameraRef.current;
      if (newZoom <= 1.001) {
        setMapZoom(1);
        setMapPan({ x: 0, y: 0 });
        return;
      }
      const vp = mapViewportRef.current;
      if (vp && clientX !== undefined && clientY !== undefined) {
        const rect = vp.getBoundingClientRect();
        const mx = clientX - (rect.left + rect.width / 2);
        const my = clientY - (rect.top + rect.height / 2);
        const ratio = newZoom / oldZoom;
        const nextPan = clampPan(mx - (mx - panX) * ratio, my - (my - panY) * ratio, newZoom);
        setMapZoom(newZoom);
        setMapPan(nextPan);
      } else {
        const ratio = newZoom / oldZoom;
        const nextPan = clampPan(panX * ratio, panY * ratio, newZoom);
        setMapZoom(newZoom);
        setMapPan(nextPan);
      }
    },
    [clampPan]
  );

  const focusRegionOnMap = useCallback(
    (rid: string) => {
      const def = REGION_BY_ID[rid];
      const canvas = mapCanvasRef.current;
      setSelectedRegionId(rid);
      setActiveEdgeDrawer('region');
      if (!def || !canvas) return;
      const targetZoom = Math.max(1.85, cameraRef.current.zoom);
      const pt = projectWotrPoint(def.x, def.y);
      const offsetX =
        ((WOTR_MAP_WIDTH / 2 - pt.x) / WOTR_MAP_WIDTH) * canvas.offsetWidth * targetZoom;
      const offsetY =
        ((WOTR_MAP_HEIGHT / 2 - pt.y) / WOTR_MAP_HEIGHT) * canvas.offsetHeight * targetZoom;
      setMapZoom(targetZoom);
      setMapPan(clampPan(offsetX, offsetY, targetZoom));
    },
    [clampPan]
  );

  // Ctrl+Wheel / trackpad pinch focal-point zoom on the full-bleed map
  const hasActiveMatch = Boolean(state);
  useEffect(() => {
    const el = mapViewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      applyZoomAt(cameraRef.current.zoom * factor, e.clientX, e.clientY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [applyZoomAt, hasActiveMatch]);

  // Right-click (or middle-click) drag panning across the map
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      const drag = panDragRef.current;
      if (!drag?.active) return;
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      setMapPan(clampPan(drag.origPanX + dx, drag.origPanY + dy, cameraRef.current.zoom));
    };
    const onMouseUp = () => {
      if (!panDragRef.current?.active) return;
      panDragRef.current = null;
      setIsPanning(false);
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [clampPan]);

  const lan = useLanRoom<WotrState>({
    gameType: 'war-of-the-ring',
    initialRoomCode,
    maxPlayers: 2,
    setLocalState: setState,
    onStateSync: (synced) => {
      if (synced) {
        setState(synced);
        setMapActionMode(null);
      }
    },
  });

  const isLan = Boolean(lan.roomId);

  // Staged tabletop setup waves: Middle-earth map -> Political/Fellowship tracks -> Action Dice & Rings -> Opening Hands
  const setupAnim = useSetupChoreography({
    matchKey: state ? `${state.seed ?? 'wotr'}-${setupRunSeq}` : null,
    waves: WOTR_SETUP_WAVES,
    enabled: Boolean(state && state.round === 1 && !state.winner),
    settleDurationMs: 560,
  });

  const handleToggleCutscenes = useCallback(() => {
    const nextVal = !cutscenesEnabled;
    toggleCutscenes();
    setMenuToast(nextVal ? 'Cutscenes ON' : 'Cutscenes OFF');
    window.setTimeout(() => setMenuToast(null), 1600);
  }, [cutscenesEnabled, toggleCutscenes]);

  const pendingConcludedBattleReport = useMemo(() => {
    if (!cutscenesEnabled || !state || state.battle || !state.lastBattleReport) return null;
    if (state.lastBattleReport.outcome === 'ongoing') return null;
    if (state.lastBattleReport.id === dismissedBattleReportId) return null;
    return state.lastBattleReport;
  }, [cutscenesEnabled, state, dismissedBattleReportId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingInInput(e)) return;
      if (setupAnim.isAnimating && (e.key === 'Escape' || e.key === ' ')) {
        e.preventDefault();
        setupAnim.skip();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === '?') {
        e.preventDefault();
        setShowHotkeysModal((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        if (battlePeekBoard) {
          setBattlePeekBoard(false);
          return;
        }
        if (showHotkeysModal) {
          setShowHotkeysModal(false);
          return;
        }
        setZoomModal(null);
        setShowRulesModal(false);
        setMapActionMode(null);
        setRingPickerId(null);
        setSelectedHandCardId(null);
        setActiveEdgeDrawer(null);
        return;
      }

      if (!state || showRulesModal || zoomModal || showHotkeysModal) return;

      // Toggle Peek Board during combat or concluded battle recap
      if (
        (e.key === 'p' || e.key === 'P') &&
        ((state.phase === 'combat' && state.battle) || pendingConcludedBattleReport)
      ) {
        e.preventDefault();
        setBattlePeekBoard((p) => !p);
        return;
      }
      if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        handleToggleCutscenes();
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setHandCollapsed((v) => !v);
        return;
      }
      if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        setActiveEdgeDrawer((d) => (d === 'log' ? null : 'log'));
        return;
      }
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        applyZoomAt(cameraRef.current.zoom * 1.25);
        return;
      }
      if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        applyZoomAt(cameraRef.current.zoom / 1.25);
        return;
      }
      if (e.key === '0') {
        e.preventDefault();
        setMapZoom(1);
        setMapPan({ x: 0, y: 0 });
        return;
      }

      // 1-9 selects unused Action Die during Action Resolution
      if (state.phase === 'action_resolution' && /^[1-9]$/.test(e.key)) {
        const unused = getUnusedDice(state, state.activeSide);
        const picked = unused[Number(e.key) - 1];
        if (picked) {
          e.preventDefault();
          setSelectedDieId(picked.id);
          setMapActionMode(null);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    setupAnim.isAnimating,
    setupAnim.skip,
    battlePeekBoard,
    showHotkeysModal,
    showRulesModal,
    zoomModal,
    state,
    pendingConcludedBattleReport,
    handleToggleCutscenes,
    applyZoomAt,
  ]);

  // Auto-select first unused die for active side
  useEffect(() => {
    if (!state || state.phase !== 'action_resolution') {
      setSelectedDieId(null);
      setMapActionMode(null);
      setRingPickerId(null);
      return;
    }
    const unused = getUnusedDice(state, state.activeSide);
    if (unused.length === 0) {
      setSelectedDieId(null);
      return;
    }
    if (!selectedDieId || !unused.some((d) => d.id === selectedDieId)) {
      setSelectedDieId(unused[0].id);
      setMapActionMode(null);
    }
  }, [state, selectedDieId]);

  // Keep Hunt Allocation draft clamped to bounds
  useEffect(() => {
    if (!state || state.phase !== 'hunt_allocation') return;
    const { min, max } = getHuntAllocationBounds(state);
    setHuntAllocDraft((prev) => Math.max(min, Math.min(max, prev || Math.max(min, 1))));
  }, [state?.phase, state?.round]);

  // Auto-close left edge drawer when entering map-targeting mode so the prompt ribbon never overlaps it
  useEffect(() => {
    if (mapActionMode) {
      setActiveEdgeDrawer(null);
    }
  }, [mapActionMode]);

  // A choice list that opens at the foot of a long Command Console scrolls into view inside the dock
  const consoleChoiceKey =
    mapActionMode?.type === 'pick_mover' || mapActionMode?.type === 'summon'
      ? `${mapActionMode.type}:${mapActionMode.dieId}:${mapActionMode.type === 'summon' ? mapActionMode.who : ''}`
      : null;
  useEffect(() => {
    if (consoleChoiceKey) consoleChoiceRef.current?.scrollIntoView({ block: 'nearest' });
  }, [consoleChoiceKey]);

  // Reset battle peek mode whenever a brand-new battle starts
  const currentBattleId = state?.battle
    ? `${state.battle.fromRegionId}->${state.battle.targetRegionId}`
    : null;
  useEffect(() => {
    if (currentBattleId && currentBattleId !== prevBattleIdRef.current) {
      setBattlePeekBoard(false);
    }
    if (!currentBattleId && !state?.lastBattleReport) {
      setBattlePeekBoard(false);
    }
    prevBattleIdRef.current = currentBattleId;
  }, [currentBattleId, state?.lastBattleReport]);

  // AI execution loop (pauses while setup waves animate, while battle dice roll, while concluded battle recap is open, or while peeking board mid-battle)
  const aiTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (aiTimerRef.current) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (
      !state ||
      isLan ||
      setupAnim.isAnimating ||
      battleDiceAnimating ||
      Boolean(pendingConcludedBattleReport) ||
      (battlePeekBoard && state.phase === 'combat')
    ) {
      return;
    }
    const aiSide = getAiActingSide(state);
    if (!aiSide) return;

    aiTimerRef.current = window.setTimeout(() => {
      setState((curr) => {
        if (!curr) return curr;
        return takeWotrAiStep(curr);
      });
    }, 440);

    return () => {
      if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    };
  }, [
    state,
    isLan,
    setupAnim.isAnimating,
    battleDiceAnimating,
    pendingConcludedBattleReport,
    battlePeekBoard,
  ]);

  // Surface AI moves via non-blocking bottom-right spotlight toast
  useEffect(() => {
    if (!state) {
      prevLogIdRef.current = 0;
      setAiToast(null);
      return;
    }
    const latest = state.log[0];
    if (!latest || latest.id === prevLogIdRef.current) return;
    prevLogIdRef.current = latest.id;
    if ((latest.side === 'fp' || latest.side === 'shadow') && state.players[latest.side].isAi) {
      setAiToast({ side: latest.side, text: latest.text });
      const t = window.setTimeout(() => setAiToast(null), 3200);
      return () => window.clearTimeout(t);
    }
  }, [state?.log[0]?.id]);

  const commitMove = useCallback(
    (updater: (prev: WotrState) => WotrState) => {
      setMapActionMode(null);
      setRingPickerId(null);
      setSelectedHandCardId(null);
      setHoveredHandCardId(null);
      setHoveredModalCardId(null);
      if (isLan) {
        lan.mutateShared((prev) => updater(prev));
        return;
      }
      setState((prev) => (prev ? updater(prev) : prev));
    },
    [isLan, lan]
  );

  const startOfflineMatch = (freshRematch = false) => {
    const fresh = createWotrGame({
      fpName: setupMode === 'ai' ? (humanSide === 'fp' ? fpName : 'Free Peoples AI') : fpName,
      shadowName:
        setupMode === 'ai' ? (humanSide === 'shadow' ? shadowName : 'Dark Lord AI') : shadowName,
      fpAi: setupMode === 'ai' && humanSide !== 'fp',
      shadowAi: setupMode === 'ai' && humanSide !== 'shadow',
      seed: freshRematch ? generateCryptoSeed() : resolveGameSeed(seedInput),
    });
    setSetupRunSeq((n) => n + 1);
    setSelectedRegionId('rivendell');
    setMapActionMode(null);
    setBattlePeekBoard(false);
    setBattleDiceAnimating(false);
    setDismissedBattleReportId(0);
    setState(fresh);
  };

  const handleStartLanMatch = async () => {
    if (!lan.lobby || lan.lobby.members.length < 2) return;
    const members = lan.lobby.members;
    const fpMem = members.find((m) => m.meta?.side === 'fp') ?? members[0];
    const shMem = members.find((m) => m.clientId !== fpMem.clientId) ?? members[1];
    const lobbySeed =
      typeof lan.lobby.settings?.seed === 'number' && Number.isFinite(lan.lobby.settings.seed)
        ? lan.lobby.settings.seed
        : resolveGameSeed(seedInput);
    const initial = createWotrGame({
      fpName: fpMem.name || 'Free Peoples',
      shadowName: shMem.name || 'Shadow',
      fpAi: false,
      shadowAi: false,
      seed: lobbySeed,
    });
    setSetupRunSeq((n) => n + 1);
    await lan.startGame(initial, {
      fp: fpMem.clientId,
      shadow: shMem.clientId,
    });
  };

  const handleBackToSetup = async () => {
    if (isLan) {
      await lan.leaveRoom();
    }
    setState(null);
    setMapActionMode(null);
    setBattlePeekBoard(false);
    setBattleDiceAnimating(false);
    setDismissedBattleReportId(0);
  };

  const viewerSide: Side = useMemo(() => {
    if (!state) return 'fp';
    if (isLan) {
      if (lan.controlledPlayerId === 'fp' || lan.controlledPlayerId === 'shadow') {
        return lan.controlledPlayerId;
      }
      return state.activeSide;
    }
    if (state.players.fp.isAi && !state.players.shadow.isAi) return 'shadow';
    if (state.players.shadow.isAi && !state.players.fp.isAi) return 'fp';
    return state.activeSide;
  }, [state, isLan, lan.controlledPlayerId]);

  const canControlSide = useCallback(
    (side: Side): boolean => {
      if (!state || state.winner || setupAnim.isAnimating) return false;
      if (state.players[side].isAi) return false;
      if (isLan) return lan.controlledPlayerId === side;
      return true;
    },
    [state, isLan, lan.controlledPlayerId, setupAnim.isAnimating]
  );

  // Who the active side could move with a Character die (separated companions, or Nazgûl and
  // minions), each with its legal destinations: whether the Command Console offers the move at all.
  const characterMovers = useMemo((): Array<{ mover: Mover; targets: string[] }> => {
    if (!state || state.phase !== 'action_resolution') return [];
    const side = state.activeSide;
    return getMovers(state, side).map((mover) => ({ mover, targets: getMoverTargets(state, side, mover) }));
  }, [state]);

  // The plan being built for a Character die, and who is still free to join it, with where each could go.
  const moverPlan =
    mapActionMode?.type === 'pick_mover' || mapActionMode?.type === 'move_character' ? mapActionMode.plan : NO_PLAN;
  const planChoices = useMemo((): Array<{ mover: Mover; targets: string[] }> => {
    if (!state || state.phase !== 'action_resolution') return [];
    const side = state.activeSide;
    return remainingMovers(state, side, moverPlan).map((mover) => ({
      mover,
      targets: planTargets(state, side, moverPlan, mover),
    }));
  }, [state, moverPlan]);

  // Compute highlighted target regions on the Middle-earth map based on mapActionMode (or active battle when peeking board!)
  const mapHighlights = useMemo(() => {
    const moveTargets = new Set<string>();
    const attackTargets = new Set<string>();
    if (!state) return { moveTargets, attackTargets };
    if (!mapActionMode) {
      if (battlePeekBoard) {
        const activeB = state.battle ?? pendingConcludedBattleReport;
        if (activeB) {
          moveTargets.add(activeB.fromRegionId);
          attackTargets.add(activeB.targetRegionId);
        }
      }
      return { moveTargets, attackTargets };
    }

    if (mapActionMode.type === 'declare_fellowship') {
      const reach = getReachableRegionsForFellowship(state, state.fellowship.progress);
      for (const rid of Object.keys(reach)) {
        if (rid !== state.fellowship.regionId) moveTargets.add(rid);
      }
    } else if (mapActionMode.type === 'separate_companion') {
      const comp = COMPANIONS[mapActionMode.companionId];
      const reach = getReachableRegionsForFellowship(
        state,
        state.fellowship.progress + comp.level
      );
      for (const rid of Object.keys(reach)) {
        if (state.regions[rid].army?.side !== 'shadow') moveTargets.add(rid);
      }
    } else if (mapActionMode.type === 'move_army') {
      const side = state.activeSide;
      if (!mapActionMode.fromRegionId) {
        for (const r of REGIONS) {
          const reg = state.regions[r.id];
          if (reg.army?.side === side && getArmyUnitCount(reg.army) > 0) {
            moveTargets.add(r.id);
          }
        }
      } else {
        const fromId = mapActionMode.fromRegionId;
        const fromDef = REGION_BY_ID[fromId];
        const fromReg = state.regions[fromId];
        if (
          fromReg?.besiegedArmy &&
          fromReg.besiegedArmy.side === otherSide(side)
        ) {
          attackTargets.add(fromId);
        }
        for (const nb of fromDef?.neighbors ?? []) {
          const chk = canMoveArmyBetween(state, side, fromId, nb);
          if (chk.canMove) moveTargets.add(nb);
          if (chk.canAttack) attackTargets.add(nb);
        }
      }
    } else if (mapActionMode.type === 'pick_mover') {
      // Where the characters still free to move stand (only those with somewhere to go)
      for (const { mover, targets } of planChoices) {
        if (targets.length > 0) moveTargets.add(mover.from);
      }
    } else if (mapActionMode.type === 'move_character') {
      const mover: Mover = { id: mapActionMode.charId, from: mapActionMode.fromRegionId, count: 1 };
      for (const rid of planTargets(state, state.activeSide, mapActionMode.plan, mover)) moveTargets.add(rid);
    } else if (mapActionMode.type === 'summon') {
      for (const rid of canSummonCharacter(state, mapActionMode.who).validRegionIds) moveTargets.add(rid);
    } else if (mapActionMode.type === 'muster') {
      for (const rid of getMusterTargetsForNation(state, mapActionMode.nation)) {
        if (mapActionMode.unitType === 'elite') {
          const sett = REGION_BY_ID[rid].settlement;
          if (sett !== 'stronghold' && sett !== 'city') continue;
        }
        if (mapActionMode.firstRegionId === rid) continue;
        moveTargets.add(rid);
      }
    }

    return { moveTargets, attackTargets };
  }, [state, mapActionMode, battlePeekBoard, pendingConcludedBattleReport, planChoices]);

  const filteredRegionsForSearch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return REGIONS.filter((r) => r.name.toLowerCase().includes(q)).slice(0, 8);
  }, [searchQuery]);

  // === RENDER 1: LAN LOBBY ===
  if (isLan && lan.phase === 'lobby' && lan.lobby) {
    return (
      <WotrLanLobby
        lan={lan}
        handleBackToSetup={handleBackToSetup}
        handleStartLanMatch={handleStartLanMatch}
      />
    );
  }

  // === RENDER 2: SETUP SCREEN ===
  if (!state) {
    return (
      <WotrSetup
        onBackHome={onBackHome}
        setupMode={setupMode}
        setSetupMode={setSetupMode}
        humanSide={humanSide}
        setHumanSide={setHumanSide}
        fpName={fpName}
        setFpName={setFpName}
        shadowName={shadowName}
        setShadowName={setShadowName}
        lanPlayerName={lanPlayerName}
        setLanPlayerName={setLanPlayerName}
        lanRoomInput={lanRoomInput}
        setLanRoomInput={setLanRoomInput}
        seedInput={seedInput}
        setSeedInput={setSeedInput}
        lan={lan}
        startOfflineMatch={startOfflineMatch}
        showHotkeysModal={showHotkeysModal}
        setShowHotkeysModal={setShowHotkeysModal}
        showRulesModal={showRulesModal}
        setShowRulesModal={setShowRulesModal}
        rulesTab={rulesTab}
        setRulesTab={setRulesTab}
        cardDeckFilter={cardDeckFilter}
        setCardDeckFilter={setCardDeckFilter}
        zoomModal={zoomModal}
        setZoomModal={setZoomModal}
      />
    );
  }

  // === RENDER 3: LIVE MIDDLE-EARTH TABLE ===
  const activeDie = state.dice.find((d) => d.id === selectedDieId && !d.used && !d.inHuntBox) ?? null;
  const canActActiveSide = canControlSide(state.activeSide);
  // Choices the selected die is waiting on (listed in the Command Console and highlighted on the map)
  const moverChoiceOpen =
    activeDie !== null &&
    (mapActionMode?.type === 'pick_mover' || mapActionMode?.type === 'move_character') &&
    mapActionMode.dieId === activeDie.id;
  const summonChoice =
    activeDie !== null && mapActionMode?.type === 'summon' && mapActionMode.dieId === activeDie.id
      ? mapActionMode
      : null;
  const inspectedDef = selectedRegionId ? REGION_BY_ID[selectedRegionId] : null;
  const inspectedReg = selectedRegionId ? state.regions[selectedRegionId] : null;

  // Fellowship marker position (either on Mordor Track 1..5 or at last declared regionId)
  const fellowshipPos = (() => {
    const ms = state.fellowship.mordorStep;
    if (ms !== null && ms >= 1) {
      const mCoord = MORDOR_TRACK_COORDS[Math.min(4, ms - 1)];
      return { x: mCoord.x, y: mCoord.y, label: `💍 Mordor ${ms}/5` };
    }
    const rDef = REGION_BY_ID[state.fellowship.regionId];
    return {
      x: rDef.x,
      y: Math.max(2, rDef.y - 2.3),
      label:
        ms === 0
          ? '💍 Mordor Entry (0/5)'
          : `💍 ${state.fellowship.revealed ? 'REVEALED' : `+${state.fellowship.progress}`}`,
    };
  })();

  // A Character die's plan moves everyone in it at once and spends the die.
  const commitCharacterPlan = (dieId: string, plan: CharacterMove[]) =>
    commitMove((s) => actionMoveCharacters(s, dieId, plan));
  const planLabel = (plan: CharacterMove[]) => `Move ${countWord(plan.length, 'character')}`;

  // Switching dice drops a half-chosen map action (as the 1–9 hotkeys do), so it never spends the other die.
  const selectActionDie = (dieId: string) => {
    if (dieId !== selectedDieId) setMapActionMode(null);
    setSelectedDieId(dieId);
  };

  const handleRegionClick = (rid: string) => {
    setSelectedRegionId(rid);
    if (!mapActionMode) {
      setActiveEdgeDrawer('region');
      return;
    }

    if (mapActionMode.type === 'declare_fellowship') {
      if (mapHighlights.moveTargets.has(rid)) {
        commitMove((s) => declareFellowship(s, rid));
      }
      return;
    }

    if (mapActionMode.type === 'separate_companion') {
      if (mapHighlights.moveTargets.has(rid)) {
        const { dieId, companionId } = mapActionMode;
        commitMove((s) => actionSeparateCompanion(s, dieId, companionId, rid));
      }
      return;
    }

    if (mapActionMode.type === 'move_army') {
      if (!mapActionMode.fromRegionId) {
        if (mapHighlights.moveTargets.has(rid)) {
          setMapActionMode({ ...mapActionMode, fromRegionId: rid });
        }
        return;
      }
      const { dieId, fromRegionId } = mapActionMode;
      if (mapHighlights.attackTargets.has(rid)) {
        commitMove((s) => actionAttack(s, dieId, fromRegionId, rid));
        return;
      }
      if (mapHighlights.moveTargets.has(rid)) {
        const srcUnits = getArmyUnitCount(state.regions[fromRegionId]?.army);
        const shouldKeep = keepGarrison && srcUnits >= 2;
        commitMove((s) => actionMoveArmy(s, dieId, fromRegionId, rid, shouldKeep));
        return;
      }
      // Allow switching source army if clicking another friendly army
      if (state.regions[rid].army?.side === state.activeSide) {
        setMapActionMode({ ...mapActionMode, fromRegionId: rid });
      }
      return;
    }

    if (mapActionMode.type === 'pick_mover' || mapActionMode.type === 'move_character') {
      const { dieId, plan } = mapActionMode;
      if (mapActionMode.type === 'move_character' && mapHighlights.moveTargets.has(rid)) {
        // The move joins the plan; the die is spent once the player confirms the whole plan.
        const { fromRegionId, charId } = mapActionMode;
        setMapActionMode({ type: 'pick_mover', dieId, regionId: null, plan: [...plan, { who: charId, from: fromRegionId, to: rid }] });
        return;
      }
      // Who is clicked: one character still free to move there is picked; for several, the list shows them.
      const here = planChoices.filter((m) => m.mover.from === rid && m.targets.length > 0);
      if (here.length === 1) {
        setMapActionMode({ type: 'move_character', dieId, fromRegionId: rid, charId: here[0].mover.id, plan });
      } else if (here.length > 1) {
        setMapActionMode({ type: 'pick_mover', dieId, regionId: rid, plan });
      }
      return;
    }

    if (mapActionMode.type === 'summon') {
      if (mapHighlights.moveTargets.has(rid)) {
        const { dieId, who } = mapActionMode;
        commitMove((s) => actionSummonCharacter(s, dieId, who, rid));
      }
      return;
    }

    if (mapActionMode.type === 'muster') {
      if (!mapHighlights.moveTargets.has(rid)) return;
      const { dieId, nation, unitType, firstRegionId } = mapActionMode;
      if (unitType === 'elite') {
        commitMove((s) => actionMusterUnits(s, dieId, nation, rid, 'elite'));
        return;
      }
      // If 2+ reserves and 2+ legal settlements exist, let player optionally pick a 2nd settlement or confirm 1!
      const targets = getMusterTargetsForNation(state, nation);
      const availRes = unitType === 'leader' ? state.reserves[nation].leader : state.reserves[nation].regular;
      if (!firstRegionId && availRes >= 2 && targets.length >= 2) {
        setMapActionMode({ ...mapActionMode, firstRegionId: rid });
      } else {
        commitMove((s) =>
          actionMusterUnits(s, dieId, nation, firstRegionId ?? rid, unitType, firstRegionId ? rid : undefined)
        );
      }
    }
  };

  const phaseLabel: Record<WotrState['phase'], string> = {
    recover_and_draw: '1. Recover & Draw',
    fellowship_phase: '2. Fellowship Phase',
    hunt_allocation: '3. Hunt Allocation',
    action_roll: '4. Action Roll',
    action_resolution: '5. Action Resolution',
    combat: '⚔️ Battle in Middle-earth',
    hunt_damage: '👁️ The Hunt for the Ring',
    victory_check: '6. Victory Check',
    game_over: '🏁 War Concluded',
  };

  const myHand = state.players[viewerSide].hand;

  const gameMenu = (
    <GameMenu
      theme="temple"
      toastLabel={menuToast}
      lan={
        isLan && lan.roomId
          ? {
              roomId: lan.roomId,
              connected: lan.connected,
              clientsCount: lan.clientsCount,
              extraContent: !lan.controlledPlayerId ? (
                <>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => lan.claimSeat('fp')}
                  >
                    Claim Free Peoples
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => lan.claimSeat('shadow')}
                  >
                    Claim Shadow
                  </button>
                </>
              ) : undefined,
            }
          : null
      }
      actions={[
        {
          id: 'cutscenes',
          label: 'Combat Cutscenes',
          icon: <Film size={15} />,
          badge: cutscenesEnabled ? 'ON' : 'OFF',
          keepOpen: true,
          onClick: handleToggleCutscenes,
        },
        ...(isTouch
          ? []
          : [
              {
                id: 'hotkeys',
                label: 'Keyboard Hotkeys',
                icon: <Keyboard size={15} />,
                badge: '?',
                onClick: () => setShowHotkeysModal(true),
              },
            ]),
        {
          id: 'rules',
          label: 'Rules & 96-Card Reference',
          icon: <BookOpen size={15} />,
          onClick: () => setShowRulesModal(true),
        },
      ]}
      onNewGame={handleBackToSetup}
      newGameLabel={isLan ? 'Leave room' : 'New match'}
      onBackHome={onBackHome}
    />
  );

  const battleOnPeek =
    isPhone && battlePeekBoard
      ? ((state.phase === 'combat' ? state.battle : null) ?? pendingConcludedBattleReport)
      : null;

  return (
    <div className="wotr-shell">
      <SetupStageToast setup={setupAnim} />
      {isPhone && (
        <WotrPhoneTable
          state={state}
          viewerSide={viewerSide}
          canControlSide={canControlSide}
          isSettingUp={setupAnim.isAnimating}
          commitMove={commitMove}
          selectedDieId={selectedDieId}
          onSelectDie={setSelectedDieId}
          selectedRegionId={selectedRegionId}
          onSelectRegion={setSelectedRegionId}
          fellowshipPos={fellowshipPos}
          peekBattle={
            battleOnPeek
              ? { from: battleOnPeek.fromRegionId, to: battleOnPeek.targetRegionId }
              : null
          }
          menu={gameMenu}
          waveClass={setupAnim.waveClass}
          onInspectCard={(cardId) => setZoomModal({ kind: 'event', cardId })}
          onInspectCharacter={(kind, id) => {
            if (kind === 'ring_bearers') setZoomModal({ kind: 'ring_bearers' });
            else if (kind === 'companion') setZoomModal({ kind, id: id as CompanionId });
            else setZoomModal({ kind, id: id as MinionId });
          }}
          onBrowseCards={() => {
            setRulesTab('cards');
            setShowRulesModal(true);
          }}
        />
      )}
      {aiToast && !isPhone && (
        <div
          className="wotr-ai-toast"
          role="status"
          aria-live="polite"
          style={{
            borderColor: aiToast.side === 'shadow' ? 'rgba(248, 113, 113, 0.7)' : 'rgba(96, 165, 250, 0.7)',
          }}
        >
          <img
            src={aiToast.side === 'fp' ? WOTR_CUTOUT_ASSETS.crests.fp : WOTR_CUTOUT_ASSETS.crests.shadow}
            alt=""
            className="wotr-hud-crest"
          />
          <span>{aiToast.text}</span>
        </div>
      )}

      {!isPhone && (
        <>
      {/* === TOP COMMAND BAR === */}
      <header className="wotr-topbar">
        <div className="wotr-brand">
          <h1 className="wotr-title">WAR OF THE RING</h1>
          <span className="wotr-pill">Round {state.round}</span>
          <span className="wotr-pill">{phaseLabel[state.phase]}</span>
          <span className={`wotr-pill side-${state.activeSide}`}>
            <img
              src={state.activeSide === 'fp' ? WOTR_CUTOUT_ASSETS.crests.fp : WOTR_CUTOUT_ASSETS.crests.shadow}
              alt=""
              className="wotr-hud-crest"
            />
            {state.activeSide === 'fp' ? 'Free Peoples' : 'Shadow'}
            {getAiActingSide(state) ? ' (AI thinking…)' : ''}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span
            className="wotr-pill"
            title="Fellowship Progress / Mordor Track & Ring Corruption (12 = Shadow Ring Victory)"
          >
            <img src={WOTR_CUTOUT_ASSETS.tokens.fellowship} alt="" className="wotr-hud-tok" />
            {state.fellowship.mordorStep !== null
              ? `Mordor ${state.fellowship.mordorStep}/5`
              : `${REGION_BY_ID[state.fellowship.regionId].name} (+${state.fellowship.progress})`}
            {' • '}
            <img src={WOTR_CUTOUT_ASSETS.tokens.corruption} alt="" className="wotr-hud-tok" />
            <span style={{ color: state.fellowship.corruption >= 8 ? '#f87171' : '#fde68a' }}>
              Corruption {state.fellowship.corruption}/12
            </span>
          </span>

          <span className="wotr-pill side-fp" title="Free Peoples Military Victory Points (Goal: 4 VP)">
            <img src={WOTR_CUTOUT_ASSETS.crests.fp} alt="" className="wotr-hud-crest" />
            FP {state.fpMilitaryVp}/4 VP
          </span>
          <span className="wotr-pill side-shadow" title="Shadow Military Victory Points (Goal: 10 VP)">
            <img src={WOTR_CUTOUT_ASSETS.crests.shadow} alt="" className="wotr-hud-crest" />
            Shadow {state.shadowMilitaryVp}/10 VP
          </span>

          <SeedBadge seed={state.seed} />

          {gameMenu}
        </div>
      </header>

      {/* === FULL-BLEED MIDDLE-EARTH TABLETOP STAGE === */}
      <div className="wotr-stage">
        {/* FULL-BLEED INTERACTIVE MAP VIEWPORT (Ctrl+Scroll zoom, Right-drag pan) */}
        <div
          ref={mapViewportRef}
          className={`wotr-map-viewport ${isPanning ? 'is-panning' : ''} ${setupAnim.waveClass('board', 'slide')}`}
          onContextMenu={(e) => e.preventDefault()}
          onMouseDown={(e) => {
            if (e.button === 2 || e.button === 1) {
              e.preventDefault();
              panDragRef.current = {
                active: true,
                startX: e.clientX,
                startY: e.clientY,
                origPanX: cameraRef.current.panX,
                origPanY: cameraRef.current.panY,
              };
              setIsPanning(true);
            }
          }}
        >
          <div
            ref={mapCanvasRef}
            className={`wotr-map-canvas ${isPanning ? 'is-panning' : ''}`}
            style={{
              transform: `translate3d(${mapPan.x}px, ${mapPan.y}px, 0) scale(${mapZoom})`,
            }}
          >
            <WotrMiddleEarthBoard
              state={state}
              selectedRegionId={selectedRegionId}
              moveTargets={mapHighlights.moveTargets}
              attackTargets={mapHighlights.attackTargets}
              fellowshipPos={fellowshipPos}
              mapZoom={mapZoom}
              showCrispLabels={showCrispLabels}
              tracksWaveClass={setupAnim.waveClass('tracks', 'drop')}
              onRegionClick={handleRegionClick}
            />
          </div>
          </div>

          {/* BOTTOM FANNED EVENT CARD HAND DOCK */}
          <WotrHandDock
            state={state}
            viewerSide={viewerSide}
            myHand={myHand}
            canActActiveSide={canActActiveSide}
            activeDie={activeDie}
            selectedHandCardId={selectedHandCardId}
            setSelectedHandCardId={setSelectedHandCardId}
            hoveredHandCardId={hoveredHandCardId}
            setHoveredHandCardId={setHoveredHandCardId}
            handCollapsed={handCollapsed}
            setHandCollapsed={setHandCollapsed}
            setupAnim={setupAnim}
            setRulesTab={setRulesTab}
            setCardDeckFilter={setCardDeckFilter}
            setShowRulesModal={setShowRulesModal}
            setZoomModal={setZoomModal}
            commitMove={commitMove}
          />

        {/* TOP-CENTER FLOATING MAP ACTION PROMPT RIBBON (only while choosing map targets) */}
        {mapActionMode && (
          <div className="wotr-map-prompt">
            <span>
              {mapActionMode.type === 'declare_fellowship' &&
                'Click a highlighted region on the map to Declare the Fellowship!'}
              {mapActionMode.type === 'separate_companion' &&
                `Click a highlighted region to send ${COMPANIONS[mapActionMode.companionId].name}!`}
              {mapActionMode.type === 'move_army' &&
                (mapActionMode.fromRegionId
                  ? `Selected ${REGION_BY_ID[mapActionMode.fromRegionId].name}: click green neighbor to March or red neighbor to Attack!`
                  : 'Click one of your highlighted Armies on the map to March or Attack!')}
              {mapActionMode.type === 'pick_mover' &&
                (mapActionMode.regionId
                  ? `More than one can move from ${REGION_BY_ID[mapActionMode.regionId].name}: pick one in Command & Dice.`
                  : mapActionMode.plan.length > 0
                  ? planChoices.some((m) => m.targets.length > 0)
                    ? `${countWord(mapActionMode.plan.length, 'move')} planned. Click who else moves, or move them now.`
                    : `${countWord(mapActionMode.plan.length, 'move')} planned. Everyone who can move has a place.`
                  : `${
                      state.activeSide === 'fp' ? 'Which companions move?' : 'Which Nazgûl and minions move?'
                    } One die moves any or all of them. Click a highlighted region or pick in Command & Dice.`)}
              {mapActionMode.type === 'move_character' &&
                `Click a highlighted region to ${
                  mapActionMode.charId === 'nazgul'
                    ? 'fly a Nazgûl'
                    : `move ${moverName({ id: mapActionMode.charId, from: mapActionMode.fromRegionId, count: 1 })}`
                } from ${REGION_BY_ID[mapActionMode.fromRegionId].name}.`}
              {mapActionMode.type === 'summon' &&
                `Where does ${summonName(mapActionMode.who)} arrive? Click a highlighted region or pick one in Command & Dice.`}
              {mapActionMode.type === 'muster' &&
                (mapActionMode.firstRegionId
                  ? `1st unit in ${REGION_BY_ID[mapActionMode.firstRegionId].name} — click 2nd settlement (or Finish 1)!`
                  : `Click a highlighted ${NATION_META[mapActionMode.nation].name} settlement to Muster!`)}
            </span>
            {mapActionMode.type === 'move_army' &&
              mapActionMode.fromRegionId &&
              getArmyUnitCount(state.regions[mapActionMode.fromRegionId]?.army) >= 2 && (
                <label
                  className="wotr-garrison-toggle"
                  title="Keep 1 unit behind to hold the settlement/stronghold while marching the rest"
                >
                  <input
                    type="checkbox"
                    checked={keepGarrison}
                    onChange={(e) => setKeepGarrison(e.target.checked)}
                  />
                  Leave 1 Garrison
                </label>
              )}
            {mapActionMode.type === 'muster' && mapActionMode.firstRegionId && (
              <button
                type="button"
                className="btn btn-success btn-sm"
                onClick={() =>
                  commitMove((s) =>
                    actionMusterUnits(
                      s,
                      mapActionMode.dieId,
                      mapActionMode.nation,
                      mapActionMode.firstRegionId!,
                      mapActionMode.unitType
                    )
                  )
                }
              >
                Finish (1 Unit)
              </button>
            )}
            {(mapActionMode.type === 'pick_mover' || mapActionMode.type === 'move_character') &&
              mapActionMode.plan.length > 0 && (
                <button
                  type="button"
                  className="btn btn-success btn-sm"
                  onClick={() => commitCharacterPlan(mapActionMode.dieId, mapActionMode.plan)}
                >
                  ✓ {planLabel(mapActionMode.plan)}
                </button>
              )}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setMapActionMode(null)}
            >
              Cancel
            </button>
          </div>
        )}

        {/* TOP-RIGHT FLOATING COLLAPSIBLE COMMAND & ACTION DICE DOCK (Spirit Island corner hub style) */}
        <WotrCommandConsole
          state={state}
          phaseLabel={phaseLabel}
          commandCollapsed={commandCollapsed}
          setCommandCollapsed={setCommandCollapsed}
          canControlSide={canControlSide}
          canActActiveSide={canActActiveSide}
          activeDie={activeDie}
          selectedDieId={selectedDieId}
          selectActionDie={selectActionDie}
          huntAllocDraft={huntAllocDraft}
          setHuntAllocDraft={setHuntAllocDraft}
          mapActionMode={mapActionMode}
          setMapActionMode={setMapActionMode}
          moverChoiceOpen={moverChoiceOpen}
          summonChoice={summonChoice}
          characterMovers={characterMovers}
          planChoices={planChoices}
          consoleChoiceRef={consoleChoiceRef}
          setSelectedRegionId={setSelectedRegionId}
          commitCharacterPlan={commitCharacterPlan}
          ringPickerId={ringPickerId}
          setRingPickerId={setRingPickerId}
          setupAnim={setupAnim}
          commitMove={commitMove}
        />

        {/* TOP-LEFT FLOATING CAMERA, SEARCH & SPIRIT-ISLAND EDGE DRAWER RAIL */}
        <div className="wotr-left-edge">
          <div className="wotr-camera-pill">
            <button
              type="button"
              className="wotr-cam-btn"
              onClick={() => applyZoomAt(mapZoom / 1.25)}
              title="Zoom out (Ctrl + Scroll)"
              aria-label="Zoom out"
            >
              <ZoomOut size={13} />
            </button>
            <button
              type="button"
              className="wotr-cam-pct"
              onClick={() => {
                setMapZoom(1);
                setMapPan({ x: 0, y: 0 });
              }}
              title="Reset camera zoom & pan to 100%"
            >
              {Math.round(mapZoom * 100)}%
            </button>
            <button
              type="button"
              className="wotr-cam-btn"
              onClick={() => applyZoomAt(mapZoom * 1.25)}
              title="Zoom in (Ctrl + Scroll)"
              aria-label="Zoom in"
            >
              <ZoomIn size={13} />
            </button>
            <button
              type="button"
              className={`wotr-cam-toggle ${showCrispLabels ? 'is-on' : ''}`}
              onClick={() => setShowCrispLabels((v) => !v)}
              title="Toggle crisp vector region labels"
            >
              Labels
            </button>

            <div className="wotr-search-wrap">
              <Search size={12} color="#94a3b8" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Find region…"
                className="wotr-search-input"
              />
              {filteredRegionsForSearch.length > 0 && (
                <div className="wotr-search-results">
                  {filteredRegionsForSearch.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className="wotr-search-item"
                      onClick={() => {
                        focusRegionOnMap(r.id);
                        setSearchQuery('');
                      }}
                    >
                      {r.name} {r.settlement ? `(${r.settlement})` : ''}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="wotr-camera-hint">Ctrl+Scroll zoom • Right-drag pan</div>

          <div className="wotr-edge-rail-row">
            {/* Vertical Spirit-Island-style border tabs */}
            <div className="wotr-edge-tabs">
              <button
                type="button"
                className={`wotr-edge-tab ${activeEdgeDrawer === 'region' ? 'is-active' : ''}`}
                onClick={() =>
                  setActiveEdgeDrawer((d) => (d === 'region' ? null : 'region'))
                }
                title="Inspect selected region"
              >
                <MapPin size={13} />
                <span>{inspectedDef ? inspectedDef.name : 'Region'}</span>
              </button>
              <button
                type="button"
                className={`wotr-edge-tab ${activeEdgeDrawer === 'politics' ? 'is-active' : ''}`}
                onClick={() =>
                  setActiveEdgeDrawer((d) => (d === 'politics' ? null : 'politics'))
                }
                title="Political Track & Reserves"
              >
                <Crown size={13} />
                <span>Politics</span>
              </button>
              <button
                type="button"
                className={`wotr-edge-tab ${activeEdgeDrawer === 'heroes' ? 'is-active' : ''}`}
                onClick={() =>
                  setActiveEdgeDrawer((d) => (d === 'heroes' ? null : 'heroes'))
                }
                title="Fellowship & Heroes"
              >
                <Users size={13} />
                <span>Heroes</span>
              </button>
              <button
                type="button"
                className={`wotr-edge-tab ${activeEdgeDrawer === 'log' ? 'is-active' : ''}`}
                onClick={() =>
                  setActiveEdgeDrawer((d) => (d === 'log' ? null : 'log'))
                }
                title="Chronicle of the Third Age"
              >
                <ScrollText size={13} />
                <span>Chronicle</span>
              </button>
            </div>

            {/* On-demand floating Region Miniatures Pop-up OR Spirit-Island Edge Drawer */}
            {activeEdgeDrawer === 'region' && inspectedDef && inspectedReg && (
              <RegionMiniaturesPopup
                state={state}
                regionDef={inspectedDef}
                regionState={inspectedReg}
                onSelectRegion={(rid) => {
                  setSelectedRegionId(rid);
                }}
                onFocusRegion={(rid) => focusRegionOnMap(rid)}
                onInspectCharacter={(kind, id) => {
                  if (kind === 'ring_bearers') {
                    setZoomModal({ kind: 'ring_bearers' });
                  } else if (kind === 'companion' && id) {
                    setZoomModal({ kind: 'companion', id: id as CompanionId });
                  } else if (kind === 'minion' && id) {
                    setZoomModal({ kind: 'minion', id: id as MinionId });
                  }
                }}
                onClose={() => setActiveEdgeDrawer(null)}
              />
            )}

            {activeEdgeDrawer && activeEdgeDrawer !== 'region' && (
              <div className="wotr-edge-drawer">
                <div className="wotr-edge-drawer-head">
                  <span>
                    {activeEdgeDrawer === 'politics' && 'POLITICAL TRACK & RESERVES'}
                    {activeEdgeDrawer === 'heroes' && 'FELLOWSHIP & HEROES'}
                    {activeEdgeDrawer === 'log' && 'CHRONICLE OF THE THIRD AGE'}
                  </span>
                  <button
                    type="button"
                    className="wotr-dock-collapse-btn"
                    onClick={() => setActiveEdgeDrawer(null)}
                    aria-label="Close drawer"
                  >
                    <X size={13} />
                  </button>
                </div>

                {/* 4. POLITICAL TRACK & RESERVES */}
                {activeEdgeDrawer === 'politics' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {([...FP_NATIONS, ...SHADOW_NATIONS] as NationId[]).map((nid) => {
                      const meta = NATION_META[nid];
                      const pol = state.politics[nid];
                      const res = state.reserves[nid];
                      return (
                        <div
                          key={nid}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 6,
                            padding: '3px 6px',
                            borderRadius: 6,
                            background: 'rgba(15, 23, 42, 0.65)',
                            fontSize: 11,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <img
                              src={meta.tokenImg}
                              alt={meta.name}
                              style={{ width: 18, height: 18, borderRadius: '50%' }}
                            />
                            <strong style={{ color: meta.color }}>{meta.name}</strong>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontSize: 10, color: '#94a3b8', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <img
                                src={meta.side === 'fp' ? WOTR_CUTOUT_ASSETS.units.fpRegular : WOTR_CUTOUT_ASSETS.units.shadowRegular}
                                alt="Regular"
                                style={{ width: 12, height: 12, objectFit: 'contain' }}
                                draggable={false}
                              />
                              {res.regular}
                              <img
                                src={meta.side === 'fp' ? WOTR_CUTOUT_ASSETS.units.fpElite : WOTR_CUTOUT_ASSETS.units.shadowElite}
                                alt="Elite"
                                style={{ width: 12, height: 12, objectFit: 'contain', marginLeft: 2 }}
                                draggable={false}
                              />
                              {res.elite}
                              {res.leader > 0 ? `/${res.leader}L` : ''}
                            </span>
                            <span
                              style={{
                                padding: '1px 6px',
                                borderRadius: 99,
                                fontWeight: 800,
                                fontSize: 10,
                                background:
                                  pol.step === 0
                                    ? 'rgba(220, 38, 38, 0.38)'
                                    : pol.active
                                    ? 'rgba(234, 179, 8, 0.25)'
                                    : 'rgba(71, 85, 105, 0.38)',
                                color: pol.step === 0 ? '#fecaca' : pol.active ? '#fde047' : '#cbd5e1',
                              }}
                            >
                              {pol.step === 0 ? 'AT WAR' : `Step ${pol.step} (${pol.active ? 'Active' : 'Passive'})`}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 5. FELLOWSHIP & CHARACTERS */}
                {activeEdgeDrawer === 'heroes' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ alignSelf: 'flex-start', padding: '3px 9px', fontSize: 11 }}
                      onClick={() => setZoomModal({ kind: 'ring_bearers' })}
                    >
                      💍 Inspect Frodo &amp; Sam
                    </button>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {(Object.keys(COMPANIONS) as CompanionId[]).map((cid) => {
                        const rt = state.companions[cid];
                        if (rt.status === 'available' || rt.status === 'eliminated') return null;
                        const isGuide = state.fellowship.guideId === cid;
                        return (
                          <button
                            key={cid}
                            type="button"
                            onClick={() => setZoomModal({ kind: 'companion', id: cid })}
                            className="btn btn-ghost btn-sm"
                            style={{
                              padding: '2px 7px',
                              fontSize: 10.5,
                              borderColor: isGuide ? '#facc15' : 'rgba(96, 165, 250, 0.4)',
                            }}
                          >
                            {isGuide ? '👑 ' : ''}
                            {COMPANIONS[cid].name}
                            {rt.status === 'on_map' && rt.regionId ? ` (${REGION_BY_ID[rt.regionId].name})` : ''}
                          </button>
                        );
                      })}
                      {(Object.keys(MINIONS) as MinionId[]).map((mid) => {
                        const rt = state.minions[mid];
                        if (rt.status !== 'on_map') return null;
                        return (
                          <button
                            key={mid}
                            type="button"
                            onClick={() => setZoomModal({ kind: 'minion', id: mid })}
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '2px 7px', fontSize: 10.5, borderColor: '#f87171', color: '#fecaca' }}
                          >
                            🔥 {MINIONS[mid].name} ({rt.regionId ? REGION_BY_ID[rt.regionId].name : ''})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 6. CHRONICLE LOG */}
                {activeEdgeDrawer === 'log' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11 }}>
                    {state.log.slice(0, 36).map((entry) => (
                      <div
                        key={entry.id}
                        style={{
                          color:
                            entry.side === 'fp'
                              ? '#bfdbfe'
                              : entry.side === 'shadow'
                              ? '#fecaca'
                              : '#fde68a',
                          lineHeight: 1.35,
                        }}
                      >
                        <span style={{ opacity: 0.6 }}>[R{entry.round}]</span> {entry.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

        </>
      )}

      {/* === MODAL 1: HUNT DAMAGE RESOLUTION (phones ask in the thumb dock instead) === */}
      {!isPhone && state.phase === 'hunt_damage' && state.pendingHunt && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Hunt damage resolution" style={{ zIndex: 180 }}>
          <div className="modal-card" style={{ maxWidth: 520, borderColor: '#ef4444' }}>
            <h2 className="modal-title" style={{ color: '#fca5a5', marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <img
                src={WOTR_CUTOUT_ASSETS.units.huntTileEye}
                alt="Hunt Tile Eye"
                style={{ width: 26, height: 26, objectFit: 'contain' }}
                draggable={false}
              />
              The Eye Finds the Fellowship!
            </h2>
            <p style={{ fontSize: 13.5, color: '#e2e8f0' }}>
              Drawn Hunt Tile: <strong>{state.pendingHunt.tile.label}</strong> —{' '}
              <strong>{state.pendingHunt.remainingDamage}</strong> Hunt Damage remaining to absorb
              (Current Corruption: <strong>{state.fellowship.corruption}/12</strong>).
            </p>

            {canControlSide('fp') ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => commitMove((s) => resolveHuntDamageChoice(s, 'ring'))}
                >
                  💍 Ring-bearers Bear the Burden (+{state.pendingHunt.remainingDamage} Corruption)
                </button>

                {state.fellowship.guideId !== 'gollum' &&
                  state.fellowship.companions.includes(state.fellowship.guideId) && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => commitMove((s) => resolveHuntDamageChoice(s, 'guide'))}
                    >
                      🛡️ Sacrifice Guide: {COMPANIONS[state.fellowship.guideId].name} (absorbs{' '}
                      {COMPANIONS[state.fellowship.guideId].level} damage)
                    </button>
                  )}

                {state.fellowship.companions.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-accent"
                    onClick={() => commitMove((s) => resolveHuntDamageChoice(s, 'random_companion'))}
                  >
                    🎲 Draw Random Companion Casualty ({state.fellowship.companions.length} in Fellowship)
                  </button>
                )}

                {state.fellowship.guideId === 'gollum' &&
                  !state.pendingHunt.willReveal &&
                  !state.fellowship.revealed &&
                  state.fellowship.mordorStep === null && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => commitMove((s) => resolveHuntDamageChoice(s, 'gollum_reveal'))}
                    >
                      👁️ Gollum: Reveal the Fellowship to Reduce Damage by 1
                    </button>
                  )}
              </div>
            ) : (
              <div style={{ color: '#94a3b8', fontSize: 13 }}>
                Waiting for Free Peoples to allocate Hunt Damage…
              </div>
            )}
          </div>
        </div>
      )}

      {/* === MODAL 2: ANIMATED TACTICAL BATTLE & SIEGE ARENA (with Miniatures, Dice & Peek Board) === */}
      {((state.phase === 'combat' && state.battle) || pendingConcludedBattleReport) && (
        <WotrBattleModal
          state={state}
          animateDice={cutscenesEnabled}
          activeReport={
            state.phase === 'combat' && state.battle
              ? state.lastBattleReport
              : pendingConcludedBattleReport
          }
          peekBoard={battlePeekBoard}
          onTogglePeekBoard={() => setBattlePeekBoard((p) => !p)}
          canControlSide={canControlSide}
          onAnimatingChange={setBattleDiceAnimating}
          onSubmitCombatCard={(side, cardId) =>
            commitMove((s) => submitCombatCard(s, side, cardId))
          }
          onContinueOrEnd={(decision) =>
            commitMove((s) => continueOrEndBattle(s, decision))
          }
          onDismissConcluded={() => {
            if (pendingConcludedBattleReport) {
              setDismissedBattleReportId(pendingConcludedBattleReport.id);
            }
            setBattlePeekBoard(false);
          }}
          onInspectCharacter={(kind, id) => {
            if (kind === 'companion') {
              setZoomModal({ kind: 'companion', id: id as CompanionId });
            } else {
              setZoomModal({ kind: 'minion', id: id as MinionId });
            }
          }}
          onInspectCard={(cardId) => setZoomModal({ kind: 'event', cardId })}
        />
      )}

      {/* === MODAL 3: HAND LIMIT DISCARD === */}
      {!isPhone && state.pendingHandDiscardSide && canControlSide(state.pendingHandDiscardSide) && (() => {
        const discardSide = state.pendingHandDiscardSide;
        const discardHand = state.players[discardSide].hand;
        const hoveredDiscardDef =
          hoveredModalCardId && discardHand.includes(hoveredModalCardId)
            ? EVENT_CARD_BY_ID[hoveredModalCardId]
            : null;
        return (
          <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Hand limit discard" style={{ zIndex: 185 }}>
            <div className="modal-card" style={{ maxWidth: 700, borderColor: '#f87171' }}>
              <h2 className="modal-title" style={{ marginTop: 0, color: '#fecaca' }}>
                Hand Limit (6 Cards) — Choose a Card to Discard ({discardHand.length}/6)
              </h2>
              <CardHandFan
                className="wotr-hand-fan is-modal"
                mobileLayout="scroll"
                items={discardHand.filter((cid) => Boolean(EVENT_CARD_BY_ID[cid]))}
                getKey={(cid) => cid}
                getCardClassName={(cid) => {
                  const c = EVENT_CARD_BY_ID[cid];
                  return `wotr-fan-card is-${c.side} is-discard-card`;
                }}
                renderItem={(cid) => {
                  const c = EVENT_CARD_BY_ID[cid];
                  const isChar = isCharacterDeck(c.deck);
                  const dieMeta = EVENT_DIE_META[c.eventIcon];
                  return (
                    <div
                      role="button"
                      tabIndex={0}
                      className="wotr-fan-card-surface"
                      onMouseEnter={() => setHoveredModalCardId(cid)}
                      onMouseLeave={() =>
                        setHoveredModalCardId((curr) => (curr === cid ? null : curr))
                      }
                      onFocus={() => setHoveredModalCardId(cid)}
                      onBlur={() =>
                        setHoveredModalCardId((curr) => (curr === cid ? null : curr))
                      }
                      onClick={() =>
                        commitMove((s) => discardExcessCard(s, discardSide, cid))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          commitMove((s) => discardExcessCard(s, discardSide, cid));
                        }
                      }}
                      title={`Discard ${c.name} — Event: ${c.eventSummary} | Combat: ${c.combatSummary}`}
                    >
                      <EventCardArtLayer cardId={cid} />
                      <div className="wotr-fan-badge-row">
                        <span
                          className={`wotr-deck-badge ${
                            isChar ? 'is-character' : 'is-strategy'
                          } is-${c.side}`}
                        >
                          {isChar ? '✦ CHR' : '⚜ STR'}
                        </span>
                        <span className="wotr-die-badge" title={dieMeta.label}>
                          {dieMeta.glyph}
                        </span>
                      </div>
                      <div className="wotr-fan-card-footer">
                        <span className="wotr-fan-play-btn is-discard">
                          Discard
                        </span>
                      </div>
                    </div>
                  );
                }}
              />
              <div className="wotr-modal-card-readout">
                {hoveredDiscardDef ? (
                  <>
                    <strong style={{ color: '#fde68a' }}>{hoveredDiscardDef.name}</strong>
                    {' — '}
                    <span style={{ color: '#93c5fd' }}>Event:</span> {hoveredDiscardDef.eventSummary}
                    {' | '}
                    <span style={{ color: '#fca5a5' }}>
                      Combat [{hoveredDiscardDef.initiative}] {hoveredDiscardDef.combatName}:
                    </span>{' '}
                    {hoveredDiscardDef.combatSummary}
                  </>
                ) : (
                  <span style={{ color: '#94a3b8' }}>
                    Hover any card to read both Event &amp; Combat effects before discarding.
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* === MODAL 4: GAME OVER VICTORY BANNER === */}
      {state.winner && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Game over" style={{ zIndex: 195 }}>
          <div
            className="modal-card"
            style={{
              maxWidth: 540,
              textAlign: 'center',
              borderColor: state.winner === 'fp' ? '#60a5fa' : '#ef4444',
            }}
          >
            <div style={{ fontSize: 40, marginBottom: 6 }}>
              {state.victoryKind === 'ring_destroyed'
                ? '💍🔥'
                : state.victoryKind === 'ring_corrupted'
                ? '👁️💍'
                : state.winner === 'fp'
                ? '👑⚔️'
                : '🏴🔥'}
            </div>
            <h2 className="modal-title" style={{ margin: '0 0 8px', fontSize: 26, color: '#fde68a' }}>
              {state.winner === 'fp' ? 'FREE PEOPLES VICTORY!' : 'SHADOW VICTORY!'}
            </h2>
            <p style={{ color: '#e2e8f0', fontSize: 14, lineHeight: 1.5 }}>{state.winReason}</p>
            <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 16 }}>
              Round {state.round} • Corruption {state.fellowship.corruption}/12 • FP {state.fpMilitaryVp}/4 VP • Shadow {state.shadowMilitaryVp}/10 VP
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
              {!isLan && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => startOfflineMatch(true)}
                >
                  <RotateCcw size={15} /> Rematch (New Seed)
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={handleBackToSetup}>
                Back to Setup
              </button>
            </div>
          </div>
        </div>
      )}

      {showHotkeysModal && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 215 }}
          onClick={() => setShowHotkeysModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="War of the Ring Keyboard Hotkeys"
        >
          <div
            className="modal-card"
            style={{ maxWidth: 520, borderColor: '#f5d68a' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 className="modal-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Keyboard size={18} color="#fde047" /> War of the Ring Hotkeys
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowHotkeysModal(false)}
                aria-label="Close"
              >
                <X size={15} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 13 }}>
              {[
                ['1 – 9', 'Select unused Action Die in Action Resolution'],
                ['P', 'Toggle Peek Board during Battle Arena'],
                ['H', 'Tuck / expand floating Hand fan'],
                ['L', 'Toggle Chronicle drawer'],
                ['C', 'Toggle Combat Cutscenes ON / OFF'],
                ['+ / - / 0', 'Zoom Middle-earth map in, out, or reset 100%'],
                ['Ctrl+Scroll / Right-Drag', 'Focal zoom & pan across Middle-earth'],
                ['Esc', 'Cancel targeting, close modal, or return from Peek Board'],
                ['?', 'Toggle this Keyboard Hotkeys guide'],
              ].map(([k, desc]) => (
                <div
                  key={k}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '6px 9px',
                    borderRadius: 8,
                    background: 'rgba(15, 23, 42, 0.72)',
                    border: '1px solid rgba(212, 175, 95, 0.25)',
                  }}
                >
                  <kbd
                    style={{
                      minWidth: 112,
                      textAlign: 'center',
                      padding: '2px 7px',
                      borderRadius: 6,
                      background: 'rgba(30, 41, 59, 0.95)',
                      border: '1px solid rgba(245, 214, 138, 0.5)',
                      color: '#fde68a',
                      fontSize: 11.5,
                      fontWeight: 800,
                    }}
                  >
                    {k}
                  </kbd>
                  <span style={{ color: '#e2e8f0' }}>{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {showRulesModal && (
        <WotrReferenceModal
          tab={rulesTab}
          setTab={setRulesTab}
          deckFilter={cardDeckFilter}
          setDeckFilter={setCardDeckFilter}
          onZoom={setZoomModal}
          onClose={() => setShowRulesModal(false)}
        />
      )}
      {zoomModal && (
        <WotrZoomModal
          target={zoomModal}
          onPlayEvent={
            !isPhone &&
            zoomModal.kind === 'event' &&
            state.phase === 'action_resolution' &&
            state.activeSide === viewerSide &&
            canActActiveSide &&
            activeDie !== null &&
            myHand.includes(zoomModal.cardId) &&
            canPlayEventCardWithDie(state, activeDie, zoomModal.cardId)
              ? () => {
                  const cid = zoomModal.cardId;
                  const dieId = activeDie.id;
                  setZoomModal(null);
                  commitMove((s) => actionPlayEventCard(s, dieId, cid));
                }
              : undefined
          }
          phonePlay={
            isPhone && zoomModal.kind === 'event' && state.players[EVENT_CARD_BY_ID[zoomModal.cardId].side].hand.includes(zoomModal.cardId)
              ? (() => {
                  const cid = zoomModal.cardId;
                  const side = EVENT_CARD_BY_ID[cid].side;
                  const { dice, reason } = getCardPlayOptions(
                    state,
                    cid,
                    state.phase === 'action_resolution' &&
                      state.activeSide === side &&
                      !state.pendingHandDiscardSide &&
                      canControlSide(side)
                  );
                  return {
                    reason,
                    options: dice.map((d) => ({
                      label: `Play with your ${DIE_FACE_META[d.face].label} die`,
                      run: () => {
                        setZoomModal(null);
                        commitMove((s) => actionPlayEventCard(s, d.id, cid));
                      },
                    })),
                  };
                })()
              : undefined
          }
          onClose={() => setZoomModal(null)}
        />
      )}
    </div>
  );
};

