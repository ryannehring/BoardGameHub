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

type SetupMode = 'ai' | 'local' | 'lan';

type ZoomModalTarget =
  | { kind: 'event'; cardId: string }
  | { kind: 'companion'; id: CompanionId }
  | { kind: 'minion'; id: MinionId }
  | { kind: 'ring_bearers' }
  | null;

type MapActionMode =
  | { type: 'declare_fellowship' }
  | { type: 'separate_companion'; dieId: string; companionId: CompanionId }
  | { type: 'move_army'; dieId: string; fromRegionId: string | null }
  /**
   * Planning a Character die, which moves any or all of your characters, each once. `plan` holds the moves chosen
   * so far; regionId marks a clicked region where more than one character is still free to move.
   */
  | { type: 'pick_mover'; dieId: string; regionId: string | null; plan: CharacterMove[] }
  /** Choosing where `charId` goes: the move joins the plan, which is spent in one go. */
  | { type: 'move_character'; dieId: string; fromRegionId: string; charId: MoverId; plan: CharacterMove[] }
  | { type: 'summon'; dieId: string; who: SummonId }
  | { type: 'muster'; dieId: string; nation: NationId; unitType: 'regular' | 'elite' | 'leader'; firstRegionId: string | null }
  | null;

const NO_PLAN: CharacterMove[] = [];
const moverIcon = (id: MoverId) => (id === 'nazgul' ? '🦇' : id in MINIONS ? '🔥' : '🧭');
const countWord = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const summonName = (who: SummonId) =>
  who in MINIONS ? MINIONS[who as MinionId].name : COMPANIONS[who as CompanionId].name;

const WOTR_SETUP_WAVES: readonly SetupWave[] = [
  {
    id: 'board',
    label: 'Unrolling the Middle-earth 105-Region Map…',
    delayMs: 0,
  },
  {
    id: 'tracks',
    label: 'Setting Political Track, Fellowship & Hunt Box…',
    delayMs: 440,
  },
  {
    id: 'dice',
    label: 'Preparing Action Dice Pools & Elven Rings…',
    delayMs: 980,
  },
  {
    id: 'hands',
    label: 'Dealing Opening Character & Strategy Hands…',
    delayMs: 1560,
  },
];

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
    const isHost = lan.lobby.hostClientId === lan.clientId;
    const me = lan.lobby.members.find((m) => m.clientId === lan.clientId);
    const mySide = (me?.meta?.side as Side | undefined) ?? null;
    const takenSides = new Set(
      lan.lobby.members
        .filter((m) => m.clientId !== lan.clientId)
        .map((m) => m.meta?.side)
        .filter(Boolean)
    );
    const allReady = lan.lobby.members.length === 2 && lan.lobby.members.every((m) => m.ready);

    return (
      <div className="wotr-setup-bg">
        <div style={{ maxWidth: 820, margin: '0 auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleBackToSetup}>
              <ArrowLeft size={14} /> Leave Lobby
            </button>
            <span className="wotr-pill">
              {lan.connected ? <Wifi size={14} /> : <WifiOff size={14} />}
              Room {lan.roomId} • {lan.clientsCount} online
            </span>
          </div>

          <div className="wotr-panel" style={{ padding: 22 }}>
            <h1 style={{ margin: '0 0 6px', color: '#f5d68a', fontSize: 28 }}>
              WAR OF THE RING — LAN COUNCIL
            </h1>
            <p style={{ margin: '0 0 16px', color: '#cbd5e1', fontSize: 13.5 }}>
              Share room code <strong>{lan.roomId}</strong> on your local network. Choose Free Peoples or Shadow and ready up.
            </p>

            {lan.error && <div className="room-action-error">{lan.error}</div>}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
              {lan.lobby.members.map((m) => {
                const s = m.meta?.side as Side | undefined;
                return (
                  <div
                    key={m.clientId}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '10px 14px',
                      borderRadius: 8,
                      background: 'rgba(15, 23, 42, 0.75)',
                      border: '1px solid rgba(212, 175, 95, 0.3)',
                    }}
                  >
                    <strong>
                      {m.name} {m.clientId === lan.lobby?.hostClientId ? '(Host)' : ''}
                    </strong>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span className={`wotr-pill ${s ? `side-${s}` : ''}`}>
                        {s === 'fp' ? 'Free Peoples' : s === 'shadow' ? 'Shadow' : 'Choose Side'}
                      </span>
                      <span style={{ fontSize: 12, color: m.ready ? '#4ade80' : '#94a3b8' }}>
                        {m.ready ? 'Ready ✓' : 'Not Ready'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
              <button
                type="button"
                className={`btn ${mySide === 'fp' ? 'btn-primary' : 'btn-ghost'}`}
                disabled={takenSides.has('fp')}
                onClick={() => lan.updateMember({ meta: { side: 'fp' }, uniqueMetaKey: 'side' })}
              >
                <Shield size={15} /> Play Free Peoples
              </button>
              <button
                type="button"
                className={`btn ${mySide === 'shadow' ? 'btn-primary' : 'btn-ghost'}`}
                disabled={takenSides.has('shadow')}
                onClick={() => lan.updateMember({ meta: { side: 'shadow' }, uniqueMetaKey: 'side' })}
              >
                <Eye size={15} /> Play Shadow
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              <button
                type="button"
                className={`btn ${me?.ready ? 'btn-ghost' : 'btn-success'}`}
                onClick={() => lan.updateMember({ ready: !me?.ready })}
              >
                <CheckCircle2 size={15} /> {me?.ready ? 'Unready' : 'Ready Up'}
              </button>
              {isHost && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!allReady}
                  onClick={handleStartLanMatch}
                >
                  <Play size={15} /> Begin the War of the Ring
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // === RENDER 2: SETUP SCREEN ===
  if (!state) {
    return (
      <div className="wotr-setup-bg">
        <div style={{ maxWidth: 940, margin: '0 auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onBackHome}>
              <ArrowLeft size={14} /> Back to Board Game Hub
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowRulesModal(true)}
            >
              <BookOpen size={14} /> Rules, Characters &amp; 96-Card Reference
            </button>
          </div>

          <div style={{ textAlign: 'center', marginBottom: 20 }}>
            <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.14em', color: '#f5d68a' }}>
              SECOND EDITION • 105 MIDDLE-EARTH REGIONS • 8 NATIONS • 96 EVENT CARDS • ACTION DICE &amp; THE HUNT
            </div>
            <h1 style={{ margin: '6px 0 8px', fontSize: 40, color: '#fde68a', letterSpacing: '0.06em' }}>
              WAR OF THE RING
            </h1>
            <p style={{ margin: '0 auto', maxWidth: 700, color: '#d6d3d1', fontSize: 14, lineHeight: 1.5 }}>
              Guide Frodo &amp; the Fellowship from Rivendell to the Crack of Doom—or rally the Free Peoples
              to seize 4 Shadow Victory Points—before Dark Lord Sauron corrupts the Ring-bearers or conquers
              10 Victory Points across Middle-earth!
            </p>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 18, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn ${setupMode === 'ai' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setSetupMode('ai')}
            >
              <Bot size={15} /> Solo vs Tactical AI
            </button>
            <button
              type="button"
              className={`btn ${setupMode === 'local' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setSetupMode('local')}
            >
              <Users size={15} /> Local 2P Pass-and-Play
            </button>
            <button
              type="button"
              className={`btn ${setupMode === 'lan' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setSetupMode('lan')}
            >
              <Wifi size={15} /> LAN Multiplayer (2P)
            </button>
          </div>

          <div className="wotr-panel" style={{ maxWidth: 720, margin: '0 auto', padding: 22 }}>
            {setupMode === 'ai' && (
              <>
                <div className="wotr-panel-title">CHOOSE YOUR ALLEGIANCE</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
                  <button
                    type="button"
                    onClick={() => setHumanSide('fp')}
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      textAlign: 'left',
                      cursor: 'pointer',
                      background: humanSide === 'fp' ? 'rgba(30, 64, 175, 0.42)' : 'rgba(15, 23, 42, 0.7)',
                      border: `2px solid ${humanSide === 'fp' ? '#60a5fa' : 'rgba(148, 163, 184, 0.25)'}`,
                      color: '#f8fafc',
                    }}
                  >
                    <div className="wotr-allegiance-head" style={{ color: '#93c5fd' }}>
                      <img src={WOTR_CUTOUT_ASSETS.crests.fp} alt="" className="wotr-crest-lg" />
                      <span>The Free Peoples</span>
                    </div>
                    <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.4 }}>
                      Start with 4 Action Dice &amp; 3 Elven Rings. Guide the Fellowship secretly to Mount Doom
                      or capture 4 Shadow Victory Points.
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setHumanSide('shadow')}
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      textAlign: 'left',
                      cursor: 'pointer',
                      background: humanSide === 'shadow' ? 'rgba(153, 27, 27, 0.48)' : 'rgba(15, 23, 42, 0.7)',
                      border: `2px solid ${humanSide === 'shadow' ? '#f87171' : 'rgba(148, 163, 184, 0.25)'}`,
                      color: '#f8fafc',
                    }}
                  >
                    <div className="wotr-allegiance-head" style={{ color: '#fca5a5' }}>
                      <img src={WOTR_CUTOUT_ASSETS.crests.shadow} alt="" className="wotr-crest-lg" />
                      <span>The Shadow Armies</span>
                    </div>
                    <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.4 }}>
                      Start with 7 Action Dice (+3 for Saruman, Witch-king &amp; Mouth of Sauron). Hunt the Ring
                      to 12 Corruption or conquer 10 Free Peoples VP!
                    </div>
                  </button>
                </div>

                <div style={{ marginBottom: 10 }}>
                  <label style={{ display: 'block', fontSize: 11.5, color: '#cbd5e1', marginBottom: 4 }}>
                    Your Commander Name
                  </label>
                  <input
                    className="setup-input"
                    value={humanSide === 'fp' ? fpName : shadowName}
                    onChange={(e) =>
                      humanSide === 'fp' ? setFpName(e.target.value) : setShadowName(e.target.value)
                    }
                  />
                </div>
              </>
            )}

            {setupMode === 'local' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, color: '#93c5fd', marginBottom: 4 }}>
                    Free Peoples Player
                  </label>
                  <input className="setup-input" value={fpName} onChange={(e) => setFpName(e.target.value)} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, color: '#fca5a5', marginBottom: 4 }}>
                    Shadow Player
                  </label>
                  <input className="setup-input" value={shadowName} onChange={(e) => setShadowName(e.target.value)} />
                </div>
              </div>
            )}

            {setupMode === 'lan' ? (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, color: '#cbd5e1', marginBottom: 4 }}>
                      Your Name
                    </label>
                    <input
                      className="setup-input"
                      value={lanPlayerName}
                      onChange={(e) => setLanPlayerName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, color: '#cbd5e1', marginBottom: 4 }}>
                      Room Code
                    </label>
                    <input
                      className="setup-input"
                      value={lanRoomInput}
                      onChange={(e) => setLanRoomInput(e.target.value.toUpperCase())}
                    />
                  </div>
                </div>
                <SeedInputRow value={seedInput} onChange={setSeedInput} style={{ marginBottom: 14 }} />
                {lan.error && <div className="room-action-error">{lan.error}</div>}
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() =>
                      lan.createLobby(lanRoomInput, lanPlayerName, {
                        seed: resolveGameSeed(seedInput),
                      })
                    }
                  >
                    <Wifi size={15} /> Create LAN Lobby
                  </button>
                  <button
                    type="button"
                    className="btn btn-accent"
                    onClick={() => lan.joinRoom(lanRoomInput, lanPlayerName)}
                  >
                    <Users size={15} /> Join Existing Room
                  </button>
                </div>
              </>
            ) : (
              <>
                <SeedInputRow value={seedInput} onChange={setSeedInput} style={{ marginBottom: 16 }} />
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%', padding: '12px 24px', fontSize: 15 }}
                  onClick={() => startOfflineMatch(false)}
                >
                  <Play size={16} /> Begin War of the Ring
                </button>
              </>
            )}
          </div>
        </div>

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
        {zoomModal && <WotrZoomModal target={zoomModal} onClose={() => setZoomModal(null)} />}
      </div>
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
          {(() => {
            const viewerPlayer = state.players[viewerSide];
            const charDeckKey = viewerSide === 'fp' ? 'fp_character' : 'sh_character';
            const stratDeckKey = viewerSide === 'fp' ? 'fp_strategy' : 'sh_strategy';
            const isActionTurnForViewer =
              state.phase === 'action_resolution' &&
              state.activeSide === viewerSide &&
              canActActiveSide;
            const effectiveSelectedId =
              selectedHandCardId && myHand.includes(selectedHandCardId)
                ? selectedHandCardId
                : null;
            const previewCardId =
              hoveredHandCardId && myHand.includes(hoveredHandCardId)
                ? hoveredHandCardId
                : effectiveSelectedId;
            const previewDef = previewCardId ? EVENT_CARD_BY_ID[previewCardId] : null;
            const previewIsSelected =
              previewCardId !== null && previewCardId === effectiveSelectedId;
            const previewPlayable =
              previewCardId !== null &&
              isActionTurnForViewer &&
              activeDie !== null &&
              canPlayEventCardWithDie(state, activeDie, previewCardId);

            return (
              <div
                className={`wotr-floating-hand is-${viewerSide} ${
                  handCollapsed ? 'is-tucked' : 'is-open'
                }`}
              >
                {/* Floating Parchment Card Readout & Quick-Action Bar */}
                {!handCollapsed && previewDef && previewCardId && (
                  <div
                    className={`wotr-card-preview-bar is-${previewDef.side} ${
                      previewIsSelected ? '' : 'is-hover-only'
                    }`}
                  >
                    <div className="wotr-card-preview-top">
                      <div className="wotr-card-preview-title">
                        <span
                          className={`wotr-deck-badge ${
                            isCharacterDeck(previewDef.deck) ? 'is-character' : 'is-strategy'
                          } is-${previewDef.side}`}
                        >
                          {isCharacterDeck(previewDef.deck) ? '✦ Character' : '⚜ Strategy'}
                        </span>
                        <span>{previewDef.name}</span>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            color: '#cbd5e1',
                          }}
                        >
                          {EVENT_DIE_META[previewDef.eventIcon].glyph}{' '}
                          {EVENT_DIE_META[previewDef.eventIcon].label}
                        </span>
                      </div>
                      {previewIsSelected && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {previewPlayable && activeDie ? (
                            <button
                              type="button"
                              className="btn btn-success btn-sm"
                              style={{ padding: '2px 9px', fontSize: 11 }}
                              onClick={() =>
                                commitMove((s) =>
                                  actionPlayEventCard(s, activeDie.id, previewCardId)
                                )
                              }
                            >
                              Play Event Card
                            </button>
                          ) : (() => {
                            const playCheck = getEventCardPlayability(state, previewCardId);
                            return !playCheck.playable && playCheck.reason ? (
                              <span
                                style={{
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                  color: '#fca5a5',
                                  background: 'rgba(127, 29, 29, 0.4)',
                                  border: '1px solid rgba(248, 113, 113, 0.45)',
                                  borderRadius: 6,
                                  padding: '2px 7px',
                                }}
                              >
                                Locked: {playCheck.reason}
                              </span>
                            ) : null;
                          })()}
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '2px 8px', fontSize: 11 }}
                            onClick={() => setZoomModal({ kind: 'event', cardId: previewCardId })}
                          >
                            Full Zoom
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '2px 6px', fontSize: 11 }}
                            onClick={() => setSelectedHandCardId(null)}
                            aria-label="Close card preview"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="wotr-card-preview-grid">
                      <div className="wotr-card-preview-box is-event">
                        <strong>Event Effect</strong>
                        {previewDef.eventSummary}
                      </div>
                      <div className="wotr-card-preview-box is-combat">
                        <strong>
                          Combat [{previewDef.initiative}] — {previewDef.combatName}
                        </strong>
                        {previewDef.combatSummary}
                      </div>
                    </div>
                  </div>
                )}

                {/* Floating Hand Crest Pill Bar (Battle of Hoth style) */}
                <div className="wotr-floating-hand-bar">
                  <button
                    type="button"
                    className="wotr-hand-toggle-btn"
                    onClick={() => setHandCollapsed((v) => !v)}
                    title={handCollapsed ? 'Show Event Hand' : 'Tuck Event Hand to view map'}
                  >
                    {handCollapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    {handCollapsed ? 'Hand' : 'Tuck'}
                  </button>
                  <span
                    className={`wotr-hand-crest-pill ${
                      myHand.length > 6 ? 'is-over-limit' : ''
                    }`}
                  >
                    <img
                      src={
                        viewerSide === 'fp'
                          ? WOTR_CUTOUT_ASSETS.crests.fp
                          : WOTR_CUTOUT_ASSETS.crests.shadow
                      }
                      alt=""
                      className="wotr-hud-crest"
                    />
                    {viewerSide === 'fp' ? 'Free Peoples Hand' : 'Shadow Hand'} • {myHand.length}/6
                  </span>
                  <span className="wotr-hand-crest-meta">
                    Discard: {viewerPlayer.discard.length}
                    {viewerPlayer.tableCards.length > 0
                      ? ` • Table: ${viewerPlayer.tableCards.length}`
                      : ''}
                    {!handCollapsed && isActionTurnForViewer && activeDie
                      ? ` • [${DIE_FACE_META[activeDie.face].label}]`
                      : ''}
                  </span>
                </div>

                {/* Symmetric Dock: Character Deck | Fanned Hand | Strategy Deck */}
                {!handCollapsed && (
                <div className="wotr-hand-dock-inner">
                  {/* Left Stack: Character Deck */}
                  <button
                    type="button"
                    className={`wotr-deck-stack is-${viewerSide} ${
                      viewerPlayer.characterDeck.length === 0 ? 'is-empty' : ''
                    } ${setupAnim.waveClass('hands', 'slide')}`}
                    onClick={() => {
                      setRulesTab('cards');
                      setCardDeckFilter(viewerSide);
                      setShowRulesModal(true);
                    }}
                    title={`${
                      viewerSide === 'fp' ? 'Free Peoples' : 'Shadow'
                    } Character Event Deck (${viewerPlayer.characterDeck.length} remaining) — click to browse card reference`}
                  >
                    <img
                      src={DECK_SHEET_URLS[charDeckKey].back}
                      alt="Character Event Deck"
                      draggable={false}
                    />
                    <span className="wotr-deck-stack-label">
                      Char {viewerPlayer.characterDeck.length}
                    </span>
                  </button>

                  {/* Center: Tactile Fanned Event Hand (shared hub CardHandFan) */}
                  <CardHandFan
                    className="wotr-hand-fan"
                    mobileLayout="scroll"
                    items={myHand.filter((cid) => Boolean(EVENT_CARD_BY_ID[cid]))}
                    getKey={(cid) => cid}
                    isSelected={(cid) => effectiveSelectedId === cid}
                    isPlayable={(cid) =>
                      isActionTurnForViewer &&
                      activeDie !== null &&
                      canPlayEventCardWithDie(state, activeDie, cid)
                    }
                    isDim={(cid) => {
                      const playableNow =
                        isActionTurnForViewer &&
                        activeDie !== null &&
                        canPlayEventCardWithDie(state, activeDie, cid);
                      return (
                        (isActionTurnForViewer && activeDie !== null && !playableNow) ||
                        (!isActionTurnForViewer && state.phase === 'action_resolution')
                      );
                    }}
                    getSlotClassName={() => setupAnim.waveClass('hands', 'deal')}
                    getSlotStyle={(_, idx) => setupAnim.itemStyle('hands', idx, 75)}
                    getCardClassName={(cid) => {
                      const def = EVENT_CARD_BY_ID[cid];
                      const playableNow =
                        isActionTurnForViewer &&
                        activeDie !== null &&
                        canPlayEventCardWithDie(state, activeDie, cid);
                      return `wotr-fan-card is-${def.side}${playableNow ? ' is-playable' : ''}`;
                    }}
                    empty={
                      <div className="wotr-hand-empty">
                        No Event cards in hand — use a Palantír Event die to draw cards, or draw 2 at the start of next round.
                      </div>
                    }
                    renderItem={(cid) => {
                      const def = EVENT_CARD_BY_ID[cid];
                      const isChar = isCharacterDeck(def.deck);
                      const dieMeta = EVENT_DIE_META[def.eventIcon];
                      const playCheck = getEventCardPlayability(state, cid);
                      const playableNow =
                        isActionTurnForViewer &&
                        activeDie !== null &&
                        canPlayEventCardWithDie(state, activeDie, cid);

                      return (
                        <div
                          className="wotr-fan-card-surface"
                          onMouseEnter={() => setHoveredHandCardId(cid)}
                          onMouseLeave={() =>
                            setHoveredHandCardId((curr) => (curr === cid ? null : curr))
                          }
                        >
                          <EventCardArtLayer cardId={cid} />
                          <div className="wotr-fan-badge-row">
                            <span
                              className={`wotr-deck-badge ${
                                isChar ? 'is-character' : 'is-strategy'
                              } is-${def.side}`}
                            >
                              {isChar ? '✦ CHR' : '⚜ STR'}
                            </span>
                            <span className="wotr-die-badge" title={dieMeta.label}>
                              {dieMeta.glyph}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="wotr-fan-card-hit"
                            aria-label={`Inspect ${def.name}`}
                            onFocus={() => setHoveredHandCardId(cid)}
                            onBlur={() =>
                              setHoveredHandCardId((curr) => (curr === cid ? null : curr))
                            }
                            onClick={() =>
                              setSelectedHandCardId((curr) => (curr === cid ? null : cid))
                            }
                            onDoubleClick={() => setZoomModal({ kind: 'event', cardId: cid })}
                            title={`${def.name} (${isChar ? 'Character' : 'Strategy'} • ${dieMeta.label})${
                              !playCheck.playable && playCheck.reason ? ` — LOCKED: ${playCheck.reason}` : ''
                            } — Event: ${def.eventSummary} | Combat [${def.initiative}] ${def.combatName}: ${def.combatSummary}`}
                          />
                          {playableNow && activeDie && (
                            <div className="wotr-fan-card-footer">
                              <button
                                type="button"
                                className="wotr-fan-play-btn"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  commitMove((s) =>
                                    actionPlayEventCard(s, activeDie.id, cid)
                                  );
                                }}
                              >
                                Play
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    }}
                  />

                  {/* Right Stack: Strategy Deck */}
                  <button
                    type="button"
                    className={`wotr-deck-stack is-${viewerSide} ${
                      viewerPlayer.strategyDeck.length === 0 ? 'is-empty' : ''
                    } ${setupAnim.waveClass('hands', 'slide')}`}
                    onClick={() => {
                      setRulesTab('cards');
                      setCardDeckFilter(viewerSide);
                      setShowRulesModal(true);
                    }}
                    title={`${
                      viewerSide === 'fp' ? 'Free Peoples' : 'Shadow'
                    } Strategy Event Deck (${viewerPlayer.strategyDeck.length} remaining) — click to browse card reference`}
                  >
                    <img
                      src={DECK_SHEET_URLS[stratDeckKey].back}
                      alt="Strategy Event Deck"
                      draggable={false}
                    />
                    <span className="wotr-deck-stack-label">
                      Strat {viewerPlayer.strategyDeck.length}
                    </span>
                  </button>
                </div>
                )}
              </div>
            );
          })()}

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
        <aside className={`wotr-command-dock ${commandCollapsed ? 'is-collapsed' : ''}`}>
          <div className="wotr-command-dock-head">
            <span className="wotr-command-dock-title">
              <Swords size={13} />
              <span>Command &amp; Dice</span>
              <span className="wotr-command-badge">
                {getUnusedDice(state, state.activeSide).length} dice
              </span>
            </span>
            <button
              type="button"
              className="wotr-dock-collapse-btn"
              onClick={() => setCommandCollapsed((v) => !v)}
              aria-label={commandCollapsed ? 'Expand Command Dock' : 'Collapse Command Dock'}
              title={commandCollapsed ? 'Expand Command & Dice' : 'Collapse to border'}
            >
              {commandCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </button>
          </div>

          {!commandCollapsed && (
            <div className="wotr-command-dock-body">
          {/* 1. PHASE / DIE COMMAND CONSOLE */}
          <div className="wotr-panel" style={{ borderColor: 'rgba(250, 204, 21, 0.5)' }}>
            <div className="wotr-panel-title">
              <span>COMMAND CONSOLE</span>
              <span style={{ color: '#93c5fd' }}>{phaseLabel[state.phase]}</span>
            </div>

            {/* Phase 2: Fellowship Phase */}
            {state.phase === 'fellowship_phase' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 12, color: '#e2e8f0', lineHeight: 1.4 }}>
                  Fellowship at <strong>{REGION_BY_ID[state.fellowship.regionId].name}</strong>{' '}
                  (Progress: <strong>{state.fellowship.progress}</strong>, Guide:{' '}
                  <strong>{COMPANIONS[state.fellowship.guideId].name}</strong>).
                </div>

                {canControlSide('fp') ? (
                  <>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {!state.fellowship.revealed &&
                        state.fellowship.mordorStep === null &&
                        state.fellowship.progress > 0 && (
                          <button
                            type="button"
                            className="btn btn-accent btn-sm"
                            onClick={() => setMapActionMode({ type: 'declare_fellowship' })}
                          >
                            📍 Declare Position on Map
                          </button>
                        )}
                      {!state.fellowship.revealed &&
                        state.fellowship.mordorStep === null &&
                        (() => {
                          const r = getReachableRegionsForFellowship(state, state.fellowship.progress);
                          return r.minas_morgul !== undefined || r.morannon !== undefined;
                        })() && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => commitMove((s) => enterMordor(s))}
                          >
                            🌋 Enter Mordor Track!
                          </button>
                        )}
                    </div>

                    {getEligibleGuides(state).length > 1 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 11.5 }}>
                        <span style={{ color: '#94a3b8' }}>Guide:</span>
                        {getEligibleGuides(state).map((gid) => (
                          <button
                            key={gid}
                            type="button"
                            className={`btn btn-sm ${
                              state.fellowship.guideId === gid ? 'btn-primary' : 'btn-ghost'
                            }`}
                            onClick={() => commitMove((s) => changeFellowshipGuide(s, gid))}
                          >
                            {COMPANIONS[gid].name}
                          </button>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => commitMove((s) => endFellowshipPhase(s))}
                    >
                      Proceed to Hunt Allocation →
                    </button>
                  </>
                ) : (
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>
                    Waiting for Free Peoples to complete the Fellowship Phase…
                  </div>
                )}
              </div>
            )}

            {/* Phase 3: Hunt Allocation */}
            {state.phase === 'hunt_allocation' && (() => {
              const { min, max } = getHuntAllocationBounds(state);
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontSize: 12, color: '#e2e8f0', lineHeight: 1.4 }}>
                    Shadow allocates <strong>{min}–{max}</strong> Action Dice to the Hunt Box before rolling Action Dice.
                  </div>
                  {canControlSide('shadow') ? (
                    <>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
                          <button
                            key={n}
                            type="button"
                            className={`btn btn-sm ${huntAllocDraft === n ? 'btn-primary' : 'btn-ghost'}`}
                            onClick={() => setHuntAllocDraft(n)}
                          >
                            {n} {n === 1 ? 'Eye' : 'Eyes'}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => commitMove((s) => confirmHuntAllocation(s, huntAllocDraft))}
                      >
                        🎲 Commit {huntAllocDraft} Hunt Die &amp; Roll Action Dice!
                      </button>
                    </>
                  ) : (
                    <div style={{ fontSize: 12, color: '#94a3b8' }}>
                      Waiting for Shadow to allocate Hunt Dice &amp; roll…
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Phase 5: Action Resolution */}
            {state.phase === 'action_resolution' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {!canActActiveSide ? (
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>
                    Waiting for {state.players[state.activeSide].name} to resolve an Action Die…
                  </div>
                ) : !activeDie ? (
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>
                    Select one of your unused Action Dice below.
                  </div>
                ) : (
                  <>
                    <div style={{ fontSize: 12, color: '#fde68a', fontWeight: 700 }}>
                      Selected Die: [{DIE_FACE_META[activeDie.face].label}]
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {/* FP Move / Hide / Separate Fellowship */}
                      {state.activeSide === 'fp' &&
                        !state.fellowship.revealed &&
                        (activeDie.face === 'character' || activeDie.face === 'will_of_the_west') && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => commitMove((s) => actionMoveFellowship(s, activeDie.id))}
                          >
                            💍 Move Fellowship (+1)
                          </button>
                        )}

                      {state.activeSide === 'fp' &&
                        state.fellowship.revealed &&
                        (state.fellowship.guideId === 'strider' ||
                          activeDie.face === 'character' ||
                          activeDie.face === 'will_of_the_west') && (
                          <button
                            type="button"
                            className="btn btn-success btn-sm"
                            onClick={() => commitMove((s) => actionHideFellowship(s, activeDie.id))}
                          >
                            🌿 Hide Fellowship
                          </button>
                        )}

                      {state.activeSide === 'fp' &&
                        state.fellowship.mordorStep === null &&
                        state.fellowship.companions.length > 0 &&
                        (activeDie.face === 'character' || activeDie.face === 'will_of_the_west') && (
                          <select
                            className="setup-input"
                            style={{ width: 'auto', padding: '4px 8px', fontSize: 11.5 }}
                            value=""
                            onChange={(e) => {
                              const cid = e.target.value as CompanionId;
                              if (cid) {
                                setMapActionMode({
                                  type: 'separate_companion',
                                  dieId: activeDie.id,
                                  companionId: cid,
                                });
                              }
                            }}
                          >
                            <option value="">Separate Companion…</option>
                            {state.fellowship.companions.map((cid) => (
                              <option key={cid} value={cid}>
                                {COMPANIONS[cid].name} (Lvl {COMPANIONS[cid].level})
                              </option>
                            ))}
                          </select>
                        )}

                      {/* Crown Aragorn / Summon Gandalf the White / Summon Minions
                          (the player then picks where the character arrives, below or on the map) */}
                      {state.activeSide === 'fp' &&
                        activeDie.face === 'will_of_the_west' &&
                        (['aragorn', 'gandalf_white'] as const).map((hero) => {
                          const chk = canSummonCharacter(state, hero);
                          if (!chk.ok) return null;
                          const isOpen = summonChoice?.who === hero;
                          return (
                            <button
                              key={hero}
                              type="button"
                              className="btn btn-accent btn-sm"
                              aria-expanded={isOpen}
                              aria-controls={isOpen ? 'wotr-summon-choice' : undefined}
                              onClick={() =>
                                setMapActionMode(
                                  isOpen ? null : { type: 'summon', dieId: activeDie.id, who: hero }
                                )
                              }
                            >
                              <Crown size={13} /> Summon {COMPANIONS[hero].name}!
                            </button>
                          );
                        })}

                      {state.activeSide === 'shadow' &&
                        (activeDie.face === 'muster' || activeDie.face === 'muster_army') &&
                        (['saruman', 'witch_king', 'mouth_of_sauron'] as const).map((mId) => {
                          const chk = canSummonCharacter(state, mId);
                          if (!chk.ok) return null;
                          const isOpen = summonChoice?.who === mId;
                          return (
                            <button
                              key={mId}
                              type="button"
                              className="btn btn-accent btn-sm"
                              aria-expanded={isOpen}
                              aria-controls={isOpen ? 'wotr-summon-choice' : undefined}
                              onClick={() =>
                                setMapActionMode(
                                  isOpen ? null : { type: 'summon', dieId: activeDie.id, who: mId }
                                )
                              }
                            >
                              <Flame size={13} /> Summon {MINIONS[mId].name}!
                            </button>
                          );
                        })}

                      {/* Army March / Attack */}
                      {(activeDie.face === 'army' ||
                        activeDie.face === 'muster_army' ||
                        activeDie.face === 'will_of_the_west' ||
                        activeDie.face === 'character' ||
                        (state.activeSide === 'shadow' &&
                          activeDie.face === 'muster' &&
                          state.minions.mouth_of_sauron.status === 'on_map')) && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() =>
                            setMapActionMode({ type: 'move_army', dieId: activeDie.id, fromRegionId: null })
                          }
                        >
                          <Swords size={13} />{' '}
                          {activeDie.face === 'character' ? 'Leader Attack on Map' : 'March / Attack Army'}
                        </button>
                      )}

                      {/* Move Companions (FP) / Move Nazgûl & Minions (Shadow): one die moves any or all of them,
                          each once. The player plans who goes where, then confirms the whole plan */}
                      {((state.activeSide === 'fp' &&
                        (activeDie.face === 'character' || activeDie.face === 'will_of_the_west') &&
                        characterMovers.length > 0) ||
                        (state.activeSide === 'shadow' && activeDie.face === 'character')) && (() => {
                        const canMove = characterMovers.some((m) => m.targets.length > 0);
                        return (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={!canMove}
                            aria-expanded={moverChoiceOpen}
                            aria-controls={moverChoiceOpen ? 'wotr-mover-choice' : undefined}
                            onClick={() =>
                              setMapActionMode(
                                moverChoiceOpen
                                  ? null
                                  : { type: 'pick_mover', dieId: activeDie.id, regionId: null, plan: [] }
                              )
                            }
                          >
                            {state.activeSide === 'fp' ? '🧭 Move Companions' : '🦇 Move Nazgûl & Minions'}
                            {canMove
                              ? ''
                              : characterMovers.length === 0
                              ? ' (none on the map)'
                              : ' (no legal move)'}
                          </button>
                        );
                      })()}

                      {/* Advance Politics */}
                      {(activeDie.face === 'muster' ||
                        activeDie.face === 'muster_army' ||
                        activeDie.face === 'will_of_the_west') && (
                        <select
                          className="setup-input"
                          style={{ width: 'auto', padding: '4px 8px', fontSize: 11.5 }}
                          value=""
                          onChange={(e) => {
                            const nat = e.target.value as NationId;
                            if (nat) commitMove((s) => actionAdvancePolitics(s, activeDie.id, nat));
                          }}
                        >
                          <option value="">Advance Politics…</option>
                          {(state.activeSide === 'fp' ? FP_NATIONS : SHADOW_NATIONS)
                            .filter((n) => {
                              const p = state.politics[n];
                              return p.step > 1 || (p.step === 1 && p.active);
                            })
                            .map((n) => (
                              <option key={n} value={n}>
                                {NATION_META[n].name} (Step {state.politics[n].step} →{' '}
                                {state.politics[n].step - 1 === 0 ? 'AT WAR' : state.politics[n].step - 1})
                              </option>
                            ))}
                        </select>
                      )}

                      {/* Muster Units (for Nations At War!) */}
                      {(activeDie.face === 'muster' ||
                        activeDie.face === 'muster_army' ||
                        activeDie.face === 'will_of_the_west') && (
                        <select
                          className="setup-input"
                          style={{ width: 'auto', padding: '4px 8px', fontSize: 11.5 }}
                          value=""
                          onChange={(e) => {
                            const [nat, utype] = e.target.value.split(':') as [
                              NationId,
                              'regular' | 'elite' | 'leader'
                            ];
                            if (nat && utype) {
                              setMapActionMode({
                                type: 'muster',
                                dieId: activeDie.id,
                                nation: nat,
                                unitType: utype,
                                firstRegionId: null,
                              });
                            }
                          }}
                        >
                          <option value="">Muster Troops (At War)…</option>
                          {(state.activeSide === 'fp' ? FP_NATIONS : SHADOW_NATIONS)
                            .filter((n) => state.politics[n].step === 0 && getMusterTargetsForNation(state, n).length > 0)
                            .flatMap((n) => {
                              const r = state.reserves[n];
                              const opts: React.ReactElement[] = [];
                              if (r.regular > 0) {
                                opts.push(
                                  <option key={`${n}:regular`} value={`${n}:regular`}>
                                    {NATION_META[n].name}: Regulars ({r.regular} left)
                                  </option>
                                );
                              }
                              if (r.elite > 0) {
                                opts.push(
                                  <option key={`${n}:elite`} value={`${n}:elite`}>
                                    {NATION_META[n].name}: 1 Elite ({r.elite} left)
                                  </option>
                                );
                              }
                              if (r.leader > 0) {
                                opts.push(
                                  <option key={`${n}:leader`} value={`${n}:leader`}>
                                    {NATION_META[n].name}: {state.activeSide === 'fp' ? 'Leader' : 'Nazgûl'} ({r.leader} left)
                                  </option>
                                );
                              }
                              return opts;
                            })}
                        </select>
                      )}

                      {/* Event Die Draw */}
                      {(activeDie.face === 'event' || activeDie.face === 'will_of_the_west') && (
                        <>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              commitMove((s) => actionDrawEventCard(s, activeDie.id, 'strategy'))
                            }
                          >
                            📜 Draw Strategy Card
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              commitMove((s) => actionDrawEventCard(s, activeDie.id, 'character'))
                            }
                          >
                            📜 Draw Character Card
                          </button>
                        </>
                      )}

                      {/* Pass Turn */}
                      {canPassActionTurn(state) && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => commitMove((s) => passActionTurn(s))}
                        >
                          ⏭️ Pass (Fewer Dice)
                        </button>
                      )}
                    </div>

                    {/* The Character die's plan: who goes where (each character once), then one confirm moves them all */}
                    {moverChoiceOpen &&
                      (mapActionMode?.type === 'pick_mover' || mapActionMode?.type === 'move_character') && (() => {
                        const mode = mapActionMode;
                        const plan = mode.plan;
                        const name = (p: CharacterMove) => moverName({ id: p.who, from: p.from, count: 1 });
                        const removeMove = (i: number) =>
                          setMapActionMode({
                            type: 'pick_mover',
                            dieId: mode.dieId,
                            regionId: null,
                            // A companion who only reached its place with the removed one drops out too.
                            plan: validPlan(state, state.activeSide, plan.filter((_, j) => j !== i)),
                          });
                        return (
                          <div
                            id="wotr-mover-choice"
                            ref={consoleChoiceRef}
                            className="wotr-console-choice"
                            role="group"
                            aria-labelledby="wotr-mover-choice-title"
                          >
                            {plan.length > 0 && (
                              <div className="wotr-mover-plan" aria-label="Planned moves">
                                <div className="wotr-console-choice-title">
                                  Planned for this die ({countWord(plan.length, 'move')})
                                </div>
                                <ul>
                                  {plan.map((p, i) => {
                                    // Companions leaving together travel as far as the best of them, so the group is shown.
                                    const group = state.activeSide === 'fp' ? groupOf(plan.slice(0, i), p) : [];
                                    return (
                                      <li key={`${p.who}-${p.from}-${p.to}-${i}`}>
                                        <span>
                                          {moverIcon(p.who)} <strong>{name(p)}</strong> {REGION_BY_ID[p.from].name} →{' '}
                                          {REGION_BY_ID[p.to].name}
                                          {group.length > 0 && (
                                            <em> with {group.map(name).join(' and ')}</em>
                                          )}
                                        </span>
                                        <button
                                          type="button"
                                          className="btn btn-ghost btn-sm"
                                          aria-label={`Take back ${name(p)}'s move to ${REGION_BY_ID[p.to].name}`}
                                          onClick={() => removeMove(i)}
                                        >
                                          Remove
                                        </button>
                                      </li>
                                    );
                                  })}
                                </ul>
                                <div className="wotr-mover-plan-actions">
                                  <button
                                    type="button"
                                    className="btn btn-success btn-sm"
                                    onClick={() => commitCharacterPlan(mode.dieId, plan)}
                                  >
                                    ✓ {planLabel(plan)}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={() =>
                                      setMapActionMode({ type: 'pick_mover', dieId: mode.dieId, regionId: null, plan: [] })
                                    }
                                  >
                                    Clear plan
                                  </button>
                                </div>
                              </div>
                            )}
                            <div id="wotr-mover-choice-title" className="wotr-console-choice-title">
                              {plan.length > 0
                                ? 'Who else moves?'
                                : state.activeSide === 'fp'
                                ? 'Which companions move? One die moves any or all of them, each once.'
                                : 'Which Nazgûl and minions move? One die moves any or all of them, each once.'}
                            </div>
                            <div className="wotr-console-choice-list">
                              {planChoices.length === 0 && (
                                <span className="wotr-console-choice-note">Everyone who can move has a place in the plan.</span>
                              )}
                              {planChoices.map(({ mover, targets }) => {
                                const isPicked =
                                  mode.type === 'move_character' &&
                                  mode.charId === mover.id &&
                                  mode.fromRegionId === mover.from;
                                const isHinted = mode.type === 'pick_mover' && mode.regionId === mover.from;
                                return (
                                  <button
                                    key={`${mover.id}-${mover.from}`}
                                    type="button"
                                    className={`btn btn-sm ${isPicked ? 'btn-primary' : 'btn-ghost'}${
                                      isHinted ? ' is-hinted' : ''
                                    }`}
                                    aria-pressed={isPicked}
                                    disabled={targets.length === 0}
                                    title={
                                      targets.length === 0
                                        ? 'No legal destination'
                                        : `${countWord(targets.length, 'legal destination')}`
                                    }
                                    onClick={() => {
                                      setSelectedRegionId(mover.from);
                                      setMapActionMode({
                                        type: 'move_character',
                                        dieId: mode.dieId,
                                        fromRegionId: mover.from,
                                        charId: mover.id,
                                        plan,
                                      });
                                    }}
                                  >
                                    {moverIcon(mover.id)} {moverName(mover)}
                                    {mover.count > 1 ? ` (1 of ${mover.count})` : ''} ·{' '}
                                    {REGION_BY_ID[mover.from].name}
                                    {targets.length === 0 ? ' (no legal move)' : ''}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                    {/* Where a summoned character arrives: every legal region, even when there is only one */}
                    {summonChoice && (
                      <div
                        id="wotr-summon-choice"
                        ref={consoleChoiceRef}
                        className="wotr-console-choice"
                        role="group"
                        aria-labelledby="wotr-summon-choice-title"
                      >
                        <div id="wotr-summon-choice-title" className="wotr-console-choice-title">
                          Where does {summonName(summonChoice.who)} arrive?
                        </div>
                        <div className="wotr-console-choice-list">
                          {canSummonCharacter(state, summonChoice.who).validRegionIds.map((rid) => (
                            <button
                              key={rid}
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => {
                                const { dieId, who } = summonChoice;
                                commitMove((s) => actionSummonCharacter(s, dieId, who, rid));
                              }}
                            >
                              <MapPin size={12} /> {REGION_BY_ID[rid].name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* 2. ACTION DICE, HUNT BOX & ELVEN RINGS */}
          <div className={`wotr-panel ${setupAnim.waveClass('dice', 'slide')}`}>
            <div className="wotr-panel-title">
              <span>ACTION DICE &amp; HUNT BOX</span>
              <span style={{ color: '#fca5a5', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <img
                  src={WOTR_CUTOUT_ASSETS.units.huntTileEye}
                  alt="Hunt Eyes"
                  className="wotr-hunt-tile-sprite"
                  draggable={false}
                />
                {getShadowEyesInHuntBox(state)} Hunt Eyes
              </span>
            </div>

            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 10.5, color: '#93c5fd', fontWeight: 700, marginBottom: 4 }}>
                Free Peoples Dice ({getUnusedDice(state, 'fp').length} unused)
              </div>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {state.dice
                  .filter((d) => d.side === 'fp' && !d.inHuntBox)
                  .map((d) => (
                    <ActionDieView
                      key={d.id}
                      side="fp"
                      face={d.face}
                      used={d.used}
                      selected={selectedDieId === d.id}
                      onClick={
                        !d.used && state.activeSide === 'fp'
                          ? () => selectActionDie(d.id)
                          : undefined
                      }
                    />
                  ))}
              </div>
            </div>

            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 10.5, color: '#fca5a5', fontWeight: 700, marginBottom: 4 }}>
                Shadow Dice ({getUnusedDice(state, 'shadow').length} unused)
              </div>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {state.dice
                  .filter((d) => d.side === 'shadow' && !d.inHuntBox)
                  .map((d) => (
                    <ActionDieView
                      key={d.id}
                      side="shadow"
                      face={d.face}
                      used={d.used}
                      selected={selectedDieId === d.id}
                      onClick={
                        !d.used && state.activeSide === 'shadow'
                          ? () => selectActionDie(d.id)
                          : undefined
                      }
                    />
                  ))}
              </div>
            </div>

            {/* Elven Rings Row */}
            <div
              style={{
                borderTop: '1px solid rgba(148,163,184,0.2)',
                paddingTop: 7,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div className="wotr-rings-header">
                <span style={{ fontSize: 10.5, fontWeight: 800, color: '#fde68a' }}>
                  ELVEN RINGS OF POWER
                </span>
                <div className="wotr-rings-row">
                  {state.rings.map((r, ringIdx) => {
                    const usable =
                      state.phase === 'action_resolution' &&
                      !state.ringUsedThisTurn &&
                      r.owner === state.activeSide &&
                      canActActiveSide &&
                      activeDie !== null;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        className={setupAnim.waveClass('dice', 'drop')}
                        disabled={!usable}
                        onClick={() => setRingPickerId(ringPickerId === r.id ? null : r.id)}
                        title={`${r.name} — Owner: ${
                          r.owner === 'fp' ? 'Free Peoples' : r.owner === 'shadow' ? 'Shadow' : 'Used'
                        }`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '2px 7px',
                          borderRadius: 99,
                          fontSize: 10.5,
                          fontWeight: 800,
                          opacity: r.owner === 'removed' ? 0.3 : 1,
                          border: `1px solid ${
                            r.owner === 'fp' ? '#60a5fa' : r.owner === 'shadow' ? '#f87171' : '#475569'
                          }`,
                          background: ringPickerId === r.id ? 'rgba(250,204,21,0.25)' : 'rgba(15,23,42,0.8)',
                          color: '#f8fafc',
                          cursor: usable ? 'pointer' : 'default',
                          ...setupAnim.itemStyle('dice', ringIdx, 75),
                        }}
                      >
                        <img
                          src={`/assets/wotr/tokens/ring_${r.id}.webp`}
                          alt={r.name}
                          style={{ width: 15, height: 15, borderRadius: '50%' }}
                        />
                        {r.id.toUpperCase()}
                      </button>
                    );
                  })}
                </div>
              </div>

              {ringPickerId && activeDie && (
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: 10.5, color: '#fde68a' }}>Change die to:</span>
                  {(state.activeSide === 'fp'
                    ? (['character', 'army', 'muster', 'event', 'muster_army'] as ActionDieFace[])
                    : (['character', 'army', 'muster', 'event', 'muster_army', 'eye'] as ActionDieFace[])
                  ).map((f) => (
                    <button
                      key={f}
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '2px 6px', fontSize: 10.5 }}
                      onClick={() => commitMove((s) => useElvenRing(s, ringPickerId, activeDie.id, f))}
                    >
                      {DIE_FACE_META[f].label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
            </div>
          )}
        </aside>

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

const WotrZoomModal: React.FC<{
  target: NonNullable<ZoomModalTarget>;
  onPlayEvent?: () => void;
  /** Phones: one button per die that can play the card, or the printed reason none can. */
  phonePlay?: { options: Array<{ label: string; run: () => void }>; reason: string | null };
  onClose: () => void;
}> = ({ target, onPlayEvent, phonePlay, onClose }) => {
  return (
    <div className="modal-backdrop wotr-zoom-backdrop" role="dialog" aria-modal="true" aria-label="Card preview" style={{ zIndex: 220 }} onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 660, display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}
        onClick={(e) => e.stopPropagation()}
      >
        {target.kind === 'event' ? (
          (() => {
            const c = EVENT_CARD_BY_ID[target.cardId];
            if (!c) return null;
            return (
              <>
                <EventCardSprite cardId={c.id} width={260} />
                <div style={{ flex: 1, minWidth: 230 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <div>
                      <div style={{ fontSize: 11, color: '#fde68a', fontWeight: 800 }}>
                        {c.deck.toUpperCase()} #{c.number} • {c.eventIcon.toUpperCase()} DIE
                      </div>
                      <h2 className="modal-title" style={{ margin: '4px 0 8px' }}>
                        {c.name}
                      </h2>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ flexShrink: 0 }}
                      aria-label="Close"
                      onClick={onClose}
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <div className="wotr-panel" style={{ marginBottom: 10 }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#93c5fd' }}>EVENT EFFECT</div>
                    <p style={{ margin: '4px 0 0', fontSize: 13 }}>{c.eventSummary}</p>
                  </div>
                  <div className="wotr-panel">
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#fca5a5' }}>
                      COMBAT EFFECT — [{c.initiative}] {c.combatName}
                    </div>
                    <p style={{ margin: '4px 0 0', fontSize: 13 }}>{c.combatSummary}</p>
                  </div>
                  {phonePlay && (
                    <div className="wotr-ph-play">
                      {phonePlay.options.map((o) => (
                        <button key={o.label} type="button" className="wotr-ph-btn is-main" onClick={o.run}>
                          {o.label}
                        </button>
                      ))}
                      {phonePlay.reason && <span className="wotr-ph-lock">{phonePlay.reason}</span>}
                    </div>
                  )}
                  {onPlayEvent && (
                    <button
                      type="button"
                      className="btn btn-success"
                      style={{ marginTop: 12, width: '100%' }}
                      onClick={onPlayEvent}
                    >
                      Play Event Card
                    </button>
                  )}
                </div>
              </>
            );
          })()
        ) : target.kind === 'companion' ? (
          (() => {
            const c = COMPANIONS[target.id];
            return (
              <>
                <CharacterCardSprite kind="companion" id={c.id} width={250} />
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <h2 className="modal-title" style={{ margin: 0 }}>
                      {c.name}
                    </h2>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ flexShrink: 0 }}
                      aria-label="Close"
                      onClick={onClose}
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <div style={{ fontSize: 12, color: '#93c5fd', margin: '4px 0 10px' }}>
                    {c.title} • Level {c.level} • Leadership {c.leadership}
                  </div>
                  <p style={{ fontSize: 13.5, lineHeight: 1.5 }}>{c.abilitySummary}</p>
                </div>
              </>
            );
          })()
        ) : target.kind === 'minion' ? (
          (() => {
            const m = MINIONS[target.id];
            return (
              <>
                <CharacterCardSprite kind="minion" id={m.id} width={250} />
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <h2 className="modal-title" style={{ margin: 0, color: '#fca5a5' }}>
                      {m.name}
                    </h2>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ flexShrink: 0 }}
                      aria-label="Close"
                      onClick={onClose}
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <div style={{ fontSize: 12, color: '#fde68a', margin: '4px 0 8px' }}>
                    {m.title} • Leadership {m.leadership} • Summon: {m.summonRequirement}
                  </div>
                  <p style={{ fontSize: 13.5, lineHeight: 1.5 }}>{m.abilitySummary}</p>
                </div>
              </>
            );
          })()
        ) : (
          <>
            <CharacterCardSprite kind="ring_bearers" width={250} />
            <div style={{ flex: 1, minWidth: 220 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <h2 className="modal-title" style={{ margin: 0, color: '#fde68a' }}>
                  The Ring-bearers (Frodo &amp; Samwise)
                </h2>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ flexShrink: 0 }}
                  aria-label="Close"
                  onClick={onClose}
                >
                  <X size={15} />
                </button>
              </div>
              <p style={{ fontSize: 13.5, lineHeight: 1.5 }}>
                Carry the One Ring from Rivendell to the Crack of Doom (Step 5 of the Mordor Track). If
                Corruption reaches 12, Sauron reclaims the Ring and wins immediately!
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const WotrReferenceModal: React.FC<{
  tab: 'rules' | 'characters' | 'cards';
  setTab: (t: 'rules' | 'characters' | 'cards') => void;
  deckFilter: 'all' | 'fp' | 'shadow';
  setDeckFilter: (f: 'all' | 'fp' | 'shadow') => void;
  onZoom: (z: ZoomModalTarget) => void;
  onClose: () => void;
}> = ({ tab, setTab, deckFilter, setDeckFilter, onZoom, onClose }) => {
  return (
    <div className="modal-backdrop wotr-ref-backdrop" role="dialog" aria-modal="true" aria-label="War of the Ring reference" style={{ zIndex: 210 }} onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 920, maxHeight: '86dvh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'rules' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setTab('rules')}
            >
              Rules &amp; Victory
            </button>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'characters' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setTab('characters')}
            >
              Companions &amp; Minions (14)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'cards' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setTab('cards')}
            >
              All 96 Event Cards
            </button>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ flexShrink: 0 }}
            aria-label="Close"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        {tab === 'rules' && (
          <div style={{ fontSize: 13.5, lineHeight: 1.55, color: '#e2e8f0', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="wotr-panel">
              <strong style={{ color: '#fde68a' }}>Four Ways to Win</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: 20 }}>
                <li><strong>Ring Destroyed (Free Peoples Instant Win):</strong> Reach Step 5 (Crack of Doom) on the Mordor Track with less than 12 Corruption.</li>
                <li><strong>Ring Corrupted (Shadow Instant Win):</strong> Inflict 12 Corruption on the Ring-bearers.</li>
                <li><strong>Shadow Military Victory (Phase 6):</strong> Control <strong>10+ VP</strong> of Free Peoples Strongholds (2 VP) &amp; Cities (1 VP).</li>
                <li><strong>Free Peoples Military Victory (Phase 6):</strong> Control <strong>4+ VP</strong> of Shadow Strongholds (2 VP) &amp; Cities (1 VP).</li>
              </ul>
            </div>
            <div className="wotr-panel">
              <strong style={{ color: '#93c5fd' }}>Action Dice, Politics &amp; Borders</strong>
              <p style={{ margin: '6px 0 0' }}>
                Nations begin at Peace on Steps 1–3 of the Political Track. Passive Free Peoples Nations
                activate when Shadow crosses their borders, attacks their armies, or a Companion enters one
                of their Cities/Strongholds. Only <strong>Active</strong> Nations can advance onto{' '}
                <strong>At War</strong>, and only Nations <strong>At War</strong> may cross foreign borders,
                attack, or muster troops!
              </p>
              <p style={{ margin: '6px 0 0' }}>
                One <strong>Character</strong> die moves any or all of your characters, each once. Free Peoples
                Companions outside the Fellowship move up to their Level; Companions leaving a region together
                for the same place go as far as the highest Level among them. Nazgûl (the Witch-king too) fly
                anywhere except into an unbesieged Free Peoples Stronghold, the Mouth of Sauron moves up to 3
                regions, and Saruman never leaves Orthanc.
              </p>
            </div>
            <div className="wotr-panel">
              <strong style={{ color: '#fca5a5' }}>The Hunt &amp; Mordor Track</strong>
              <p style={{ margin: '6px 0 0' }}>
                Each time the Fellowship moves with a Character / Will of the West die, that die enters the
                Hunt Box. Outside Mordor, Shadow rolls up to 5 dice (1 per Eye in the Hunt Box, hitting on 6+
                reduced by prior FP Fellowship moves this round) to draw a Hunt Tile. Declare the Fellowship in
                Minas Morgul or Morannon during the Fellowship Phase to enter the 5-step Mordor Track!
              </p>
            </div>
          </div>
        )}

        {tab === 'characters' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'center' }}>
            <CharacterCardSprite kind="ring_bearers" width={126} onClick={() => onZoom({ kind: 'ring_bearers' })} />
            {(Object.keys(COMPANIONS) as CompanionId[]).map((cid) => (
              <CharacterCardSprite
                key={cid}
                kind="companion"
                id={cid}
                width={126}
                onClick={() => onZoom({ kind: 'companion', id: cid })}
              />
            ))}
            {(Object.keys(MINIONS) as MinionId[]).map((mid) => (
              <CharacterCardSprite
                key={mid}
                kind="minion"
                id={mid}
                width={126}
                onClick={() => onZoom({ kind: 'minion', id: mid })}
              />
            ))}
          </div>
        )}

        {tab === 'cards' && (
          <div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              {(['all', 'fp', 'shadow'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`btn btn-sm ${deckFilter === f ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setDeckFilter(f)}
                >
                  {f === 'all' ? 'All 96 Cards' : f === 'fp' ? 'Free Peoples (48)' : 'Shadow (48)'}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
              {EVENT_CARDS.filter((c) => deckFilter === 'all' || c.side === deckFilter).map((c) => (
                <EventCardSprite
                  key={c.id}
                  cardId={c.id}
                  width={118}
                  onClick={() => onZoom({ kind: 'event', cardId: c.id })}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
