import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Crosshair,
  HelpCircle,
  Keyboard,
  Radio,
  RotateCcw,
  ScrollText,
  Shield,
  Snowflake,
  Sparkles,
  Swords,
  Undo2,
  Users,
  Wifi,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  ActiveRoomSummary,
  fetchActiveRooms,
  sanitizeRoomCode,
} from '../../hub/lanSync';
import { SeedInputRow } from '../../hub/SeedControls';
import { GameMenu } from '../../hub/GameMenu';
import { CardHandFan } from '../../hub/CardHandFan';
import { resolveGameSeed } from '../../hub/random';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import {
  AnimatedBattleTarget,
  RollingCustomDie,
  type CustomDieOutcome,
} from '../../hub/animations';
import {
  CombatCutsceneModal,
  HotkeysGuideModal,
  type HotkeySpec,
} from '../../hub/CombatCutsceneShell';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import {
  getHothCardImage,
  getHothUnitMiniImage,
  HOTH_DIE_FACE_IMG,
  HOTH_EMBLEM_IMG,
  HOTH_LEADER_IMG,
  HOTH_MEDAL_IMG,
  HOTH_REF_TERRAIN_IMG,
  HOTH_REF_UNITS_IMG,
  HOTH_STRUCT_IMG,
} from './hothAssets';
import { HOTH_DELUXE_ASSETS } from './hothCutoutAssets';
import { HothBoard, ScenarioMiniMap } from './HothBoard';
import { HothHelpCard } from './HothHelpCard';
import { HothPhoneTable } from './HothPhone';
import { useIsPhone } from '../../hub/useViewport';
import { useTvHotkeys, useTvView } from '../../hub/tvRoom';
import {
  airReady,
  attackUnit,
  attacksRemaining,
  callAirSupport,
  CAMPAIGN_CARDS,
  campaignCardIdsForSide,
  canEvacuate,
  canExit,
  canLeaveOfficer,
  canPassForAttrition,
  canSkipDeploy,
  canUndoCommand,
  cancelAim,
  cardDef,
  cardLabel,
  chooseAimTarget,
  chooseReconCard,
  chooseSection,
  confirmFleet,
  createHothGame,
  deployUnit,
  discardRidgeCard,
  endTurn,
  evacuateOfficer,
  exitUnit,
  fireIonCannon,
  hexKey,
  LEADERS,
  UNIT_STATS,
  leaderName,
  leaveOfficer,
  legalTargets,
  lockMovement,
  lockOrders,
  moveUnit,
  orderLimit,
  passForAttrition,
  playableCardIds,
  playCampaign,
  playCommand,
  rematch,
  resolveStrike,
  RULE_LINES,
  SCENARIO_BY_ID,
  SCENARIOS,
  skipBreakthrough,
  skipDeploy,
  takeAiTurn,
  takeBreakthrough,
  takeDiscard,
  toggleOrder,
  undoCommand,
  type DieFace,
  type HothState,
  type LeaderId,
  type RollRecord,
  type ScenarioId,
  type Section,
  type Side,
  type StepResult,
  type UnitKind,
} from './hothEngine';
import './hothTheme.css';

import {
  ALL_HOTH_DIE_FACES,
  campaignReady,
  evaluateHothRollDice,
  HOTH_HOTKEYS,
  HOTH_SETUP_WAVES,
  HOTH_TV_HOTKEYS,
  isReversibleTransition,
  isScenarioId,
  rollSnapshotSig,
  type EvaluatedHothDie,
  type HothAppProps,
  type HothClashData,
  type HothDockFanItem,
} from './viewHelpers';
import { HothLanLobby, HothScenarioSelector } from './components/HothSetup';
import { HothHandDock } from './components/HothHandDock';
import { HothModals } from './components/HothModals';
import { HothPlayerLobby, HothSeatClaim } from './components/HothPlayerLobby';
import { HothTvLobby, HothTvTable } from './components/HothTv';
import { seatsBySide } from './tvStatus';

export const HothApp: React.FC<HothAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<HothState | null>(null);
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);
  const isPhone = useIsPhone();
  const tv = useTvView('battle-of-hoth', isPhone);
  const lan = useLanRoom<HothState>({
    gameType: 'battle-of-hoth',
    initialRoomCode,
    spectatorAutoJoin: tv.openedAsScreen,
    maxPlayers: 2,
    setLocalState: setState,
    onStateSync: (nextState, payload) => {
      if (payload.phase === 'playing' && nextState) setState(nextState);
      else if (payload.phase === 'lobby') setState(null);
    },
  });
  const {
    clientId,
    roomId: lanRoomId,
    phase: lanPhase,
    lobby: lobbyState,
    seatOwners,
    connected: lanConnected,
    clientsCount: lanClientsCount,
    error: errorMsg,
    setError: setErrorMsg,
    mutateShared,
  } = lan;
  const { sharedBoard, isTv, isHandheld, inviteUrl } = tv.roleIn(lan);
  const [showJoin, setShowJoin] = useState(false);
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);
  const [setupMode, setSetupMode] = useState<'local' | 'ai' | 'lan'>('ai');
  const [scenarioId, setScenarioId] = useState<ScenarioId>('scout-mission');
  const [rebelName, setRebelName] = useState('Rebel Alliance');
  const [empireName, setEmpireName] = useState('Galactic Empire');
  const [humanSide, setHumanSide] = useState<Side>('rebel');
  const [rebelLeader, setRebelLeader] = useState<LeaderId>('leia');
  const [empireLeader, setEmpireLeader] = useState<LeaderId>('veers');
  const [campaignEnabled, setCampaignEnabled] = useState<boolean>(true);
  const [rebelCampaignIds, setRebelCampaignIds] = useState<string[]>(() =>
    campaignCardIdsForSide('rebel')
  );
  const [empireCampaignIds, setEmpireCampaignIds] = useState<string[]>(() =>
    campaignCardIdsForSide('empire')
  );
  const [fleetPick, setFleetPick] = useState<string[]>([]);
  const [myName, setMyName] = useState('Commander 1');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode || 'HOTH');
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [hoveredHexKey, setHoveredHexKey] = useState<string | null>(null);
  const [pinnedHexKey, setPinnedHexKey] = useState<string | null>(null);
  const [previewUnitKind, setPreviewUnitKind] = useState<UnitKind | null>(null);
  const [handOpenOverride, setHandOpenOverride] = useState<boolean | null>(null);
  const [showOverviewLog, setShowOverviewLog] = useState(false);
  const [showHelpPopover, setShowHelpPopover] = useState(false);
  const [showSupportPopover, setShowSupportPopover] = useState(false);
  const [diceDismissedKey, setDiceDismissedKey] = useState<string | null>(null);
  const [revealedKey, setRevealedKey] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const [helpTab, setHelpTab] = useState<'summary' | 'terrain' | 'units'>('summary');
  const [zoomCard, setZoomCard] = useState<{ side: Side; uid: string } | null>(null);
  const [hoveredCard, setHoveredCard] = useState<{ side: Side; uid: string } | null>(null);
  const [showDiscardModal, setShowDiscardModal] = useState(false);
  const [undoStack, setUndoStack] = useState<HothState[]>([]);
  const { cutscenesEnabled: cutscenesOn, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('battle-of-hoth');
  const cutscenesEnabled = cutscenesOn && !isHandheld;
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [showSupportPicker, setShowSupportPicker] = useState(false);
  const [clashDismissedSig, setClashDismissedSig] = useState<string | null>(null);
  const [clashPeekBoard, setClashPeekBoard] = useState(false);
  const hothHotkeyRef = useRef<(e: KeyboardEvent) => void>(() => {});

  // Sequential animated Combat Dice Roll -> Per-Die Effect Highlight state
  const [rollStage, setRollStage] = useState<'idle' | 'rolling' | 'highlighting' | 'done'>('idle');
  const [activeDieIdx, setActiveDieIdx] = useState<number>(-1);
  const [rollReplayNonce, setRollReplayNonce] = useState<number>(0);
  const lastRollSigRef = useRef<string | null>(null);

  const currentRollSig = useMemo(() => {
    if (!state?.lastRoll) return null;
    const r = state.lastRoll;
    if (r.rollId !== undefined) return `roll_${r.rollId}`;
    return `${r.attackerId}_${r.targetId}_${r.faces.join(',')}_${r.hits}_${r.retreats}`;
  }, [state?.lastRoll]);

  const evaluatedDice = useMemo<EvaluatedHothDie[]>(() => {
    if (!state?.lastRoll) return [];
    return evaluateHothRollDice(state.lastRoll);
  }, [state?.lastRoll]);

  const fullRollAnimKey = currentRollSig ? `${currentRollSig}#${rollReplayNonce}` : null;

  // Trigger dice tumble -> step-by-step die effect highlight whenever a new attack roll happens!
  useEffect(() => {
    if (!fullRollAnimKey || evaluatedDice.length === 0) {
      lastRollSigRef.current = null;
      setRollStage('idle');
      setActiveDieIdx(-1);
      return;
    }
    if (lastRollSigRef.current === fullRollAnimKey) return;
    lastRollSigRef.current = fullRollAnimKey;
    setClashPeekBoard(false);

    if (!cutscenesEnabled) {
      setRollStage('done');
      setActiveDieIdx(evaluatedDice.length - 1);
      return;
    }

    setRollStage('rolling');
    setActiveDieIdx(-1);

    let transitioned = false;
    const totalRollMs = 660 + Math.max(0, evaluatedDice.length - 1) * 85 + 140;
    const t = setTimeout(() => {
      transitioned = true;
      setRollStage('highlighting');
      setActiveDieIdx(0);
    }, totalRollMs);
    return () => {
      clearTimeout(t);
      if (!transitioned) lastRollSigRef.current = null;
    };
  }, [fullRollAnimKey, evaluatedDice.length, cutscenesEnabled]);

  // Step through each landed die one-by-one to spotlight its exact effect!
  useEffect(() => {
    if (rollStage !== 'highlighting' || evaluatedDice.length === 0) return;
    const t = setTimeout(() => {
      if (activeDieIdx + 1 < evaluatedDice.length) {
        setActiveDieIdx((prev) => prev + 1);
      } else {
        setRollStage('done');
      }
    }, 580);
    return () => clearTimeout(t);
  }, [rollStage, activeDieIdx, evaluatedDice.length]);

  const activeRollPulse = useMemo<
    { key: string; outcome: 'hit' | 'retreat' | 'miss' | 'rolling' } | null
  >(() => {
    if (!fullRollAnimKey) return null;
    if (rollStage === 'rolling') {
      return { key: `${fullRollAnimKey}_roll`, outcome: 'rolling' };
    }
    if (rollStage === 'highlighting' && activeDieIdx >= 0 && evaluatedDice[activeDieIdx]) {
      const oc = evaluatedDice[activeDieIdx].outcome;
      return {
        key: `${fullRollAnimKey}_d${activeDieIdx}`,
        outcome: oc === 'hit' ? 'hit' : oc === 'retreat' ? 'retreat' : 'miss',
      };
    }
    return null;
  }, [fullRollAnimKey, rollStage, activeDieIdx, evaluatedDice]);
  const [seedInput, setSeedInput] = useState('');
  useSeedForOneGame(state, lan.roomId, setSeedInput);

  useEffect(() => {
    if (
      !zoomCard &&
      !showHelp &&
      !showDiscardModal &&
      !showOverviewLog &&
      !showHelpPopover &&
      !showSupportPopover
    ) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setZoomCard(null);
        setShowHelp(false);
        setShowDiscardModal(false);
        setShowOverviewLog(false);
        setShowHelpPopover(false);
        setShowSupportPopover(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [zoomCard, showHelp, showDiscardModal, showOverviewLog, showHelpPopover, showSupportPopover]);

  useEffect(() => {
    if (state || lanRoomId) return;
    let alive = true;
    const load = async () => {
      const list = await fetchActiveRooms('battle-of-hoth');
      if (alive) setActiveRooms(list);
    };
    load();
    const timer = setInterval(load, 3500);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [state, lanRoomId]);

  // Staged tabletop setup animation: board -> units -> hud -> hand
  const setupAnim = useSetupChoreography({
    matchKey: state ? `${state.seed}-${setupRunSeq}` : null,
    waves: HOTH_SETUP_WAVES,
    enabled: Boolean(state && state.turn === 1 && state.phase !== 'over' && !isHandheld),
    settleDurationMs: 560,
  });

  // Escape / Space skips setup animation when no form input is focused
  useEffect(() => {
    if (!setupAnim.isAnimating) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== ' ') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setupAnim.skip();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setupAnim.isAnimating, setupAnim.skip]);

  useTvHotkeys(isTv && Boolean(state), () => setShowJoin(true), {
    v: toggleCutscenes,
    g: () => setShowHelp(true),
    '?': () => setShowHotkeys(true),
    '/': () => setShowHotkeys(true),
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => hothHotkeyRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!state || state.phase === 'over' || setupAnim.isAnimating) return;
    if (!state.players[state.active].isAi) return;
    // Wait while the current combat dice roll & die-by-die effect highlight or Battle Clash cutscene is active!
    if (rollStage === 'rolling' || rollStage === 'highlighting') return;
    if (cutscenesEnabled && currentRollSig && clashDismissedSig !== currentRollSig) return;
    const timer = setTimeout(() => mutateShared((current) => takeAiTurn(current)), 650);
    return () => clearTimeout(timer);
  }, [state, mutateShared, rollStage, setupAnim.isAnimating, cutscenesEnabled, currentRollSig, clashDismissedSig]);

  useEffect(() => {
    setSelectedUnitId(null);
    setFleetPick([]);
    setHoveredCard(null);
    setShowDiscardModal(false);
    setHandOpenOverride(null);
  }, [state?.turn, state?.phase, state?.active]);

  useEffect(() => {
    setUndoStack([]);
  }, [state?.turn, state?.active]);

  useEffect(() => {
    const settings = lobbyState?.settings;
    if (!settings) return;
    const picked = settings.scenarioId;
    if (isScenarioId(picked)) setScenarioId(picked);
    const rebel = LEADERS.find((leader) => leader.id === settings.rebelLeader && leader.side === 'rebel');
    const empire = LEADERS.find((leader) => leader.id === settings.empireLeader && leader.side === 'empire');
    if (rebel) setRebelLeader(rebel.id);
    if (empire) setEmpireLeader(empire.id);
    if (typeof settings.campaignEnabled === 'boolean') {
      setCampaignEnabled(settings.campaignEnabled);
    }
    if (Array.isArray(settings.rebelCampaignIds)) {
      const valid = new Set(campaignCardIdsForSide('rebel'));
      setRebelCampaignIds(settings.rebelCampaignIds.filter((id): id is string => typeof id === 'string' && valid.has(id)));
    }
    if (Array.isArray(settings.empireCampaignIds)) {
      const valid = new Set(campaignCardIdsForSide('empire'));
      setEmpireCampaignIds(settings.empireCampaignIds.filter((id): id is string => typeof id === 'string' && valid.has(id)));
    }
  }, [lobbyState]);

  const controlled = useMemo<0 | 1 | null>(() => {
    if (!lanRoomId || !state) return null;
    for (const [pid, owner] of Object.entries(seatOwners)) {
      if (owner === clientId) {
        const index = state.players.findIndex((player) => player.id === pid);
        if (index === 0 || index === 1) return index;
      }
    }
    return null;
  }, [lanRoomId, state, seatOwners, clientId]);

  const commit = (result: StepResult) => {
    if (!result.ok) {
      setErrorMsg(result.error);
      return;
    }
    setErrorMsg(null);
    if (state) {
      const next = result.state;
      const wasAimCancel =
        state.aim !== null &&
        next.aim === null &&
        next.players[next.active].campaign.length === state.players[state.active].campaign.length;
      if (wasAimCancel) {
        setUndoStack((prev) => prev.slice(0, -1));
      } else if (isReversibleTransition(state, next)) {
        setUndoStack((prev) => [...prev.slice(-39), state]);
      } else {
        setUndoStack([]);
      }
    }
    mutateShared(() => result.state);
  };

  const handleUndo = useCallback(() => {
    if (!state) return;
    setErrorMsg(null);
    setSelectedUnitId(null);
    setFleetPick([]);
    if (undoStack.length > 0) {
      const previous = undoStack[undoStack.length - 1];
      setUndoStack((prev) => prev.slice(0, -1));
      mutateShared(() => previous);
      return;
    }
    if (canUndoCommand(state)) {
      const res = undoCommand(state);
      if (res.ok) mutateShared(() => res.state);
      else setErrorMsg(res.error);
    }
  }, [state, undoStack, mutateShared]);

  useEffect(() => {
    if (!state || state.phase === 'over' || isTv) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        const actingPlayer = state.players[state.active];
        const canUndoNow =
          (lanRoomId ? controlled === state.active : !actingPlayer.isAi) &&
          (undoStack.length > 0 || canUndoCommand(state));
        if (!canUndoNow) return;
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state, isTv, lanRoomId, controlled, undoStack.length, handleUndo]);

  const startLocal = () => {
    tv.clearView();
    void lan.leaveRoom();
    setErrorMsg(null);
    setRevealedKey('');
    setPinnedHexKey(null);
    setPreviewUnitKind(null);
    setHandOpenOverride(null);
    setUndoStack([]);
    setSetupRunSeq((n) => n + 1);
    setState(
      createHothGame({
        scenarioId,
        rebelName,
        empireName,
        rebelLeader,
        empireLeader,
        campaignEnabled,
        rebelCampaignIds,
        empireCampaignIds,
        aiSide: setupMode === 'ai' ? (humanSide === 'rebel' ? 'empire' : 'rebel') : 'none',
        seed: resolveGameSeed(seedInput),
      })
    );
  };

  const lobbySettings = {
    scenarioId,
    rebelLeader,
    empireLeader,
    campaignEnabled,
    rebelCampaignIds,
    empireCampaignIds,
  };

  const handleCreateLobby = async () => {
    tv.clearView();
    const code = sanitizeRoomCode(roomCodeInput);
    await lan.createLobby(code, myName.trim() || 'Commander 1', lobbySettings, {
      useBlightedIslandCard: false,
    });
  };

  const handleCreateTvRoom = () =>
    tv.openTvRoom((code) =>
      lan.createLobby(code, 'Battle of Hoth Table', lobbySettings, { hostAsDisplay: true })
    );

  const handleJoinRoom = async (roomId: string) => {
    tv.clearView();
    await lan.joinRoom(roomId, myName.trim() || '');
  };

  const handleStartLobby = async () => {
    if (!lanRoomId || !lobbyState) return;
    if (lobbyState.members.length !== 2) {
      setErrorMsg('Battle of Hoth needs two players in the room.');
      return;
    }
    const { rebel: first, empire: second } = seatsBySide(lobbyState.members);
    if (!first || !second) return;
    const settings = lobbyState.settings ?? {};
    const picked = settings.scenarioId;
    const scenario: ScenarioId = isScenarioId(picked) ? picked : scenarioId;
    const rebelPick = LEADERS.find((leader) => leader.id === settings.rebelLeader && leader.side === 'rebel');
    const empirePick = LEADERS.find((leader) => leader.id === settings.empireLeader && leader.side === 'empire');
    const lobbyCampaignEnabled =
      typeof settings.campaignEnabled === 'boolean' ? settings.campaignEnabled : campaignEnabled;
    const lobbyRebelCampaign = Array.isArray(settings.rebelCampaignIds)
      ? settings.rebelCampaignIds.filter((id): id is string => typeof id === 'string')
      : rebelCampaignIds;
    const lobbyEmpireCampaign = Array.isArray(settings.empireCampaignIds)
      ? settings.empireCampaignIds.filter((id): id is string => typeof id === 'string')
      : empireCampaignIds;
    const fresh = createHothGame({
      scenarioId: scenario,
      rebelName: first.name.trim() || 'Rebel Alliance',
      empireName: second.name.trim() || 'Galactic Empire',
      rebelLeader: rebelPick?.id ?? rebelLeader,
      empireLeader: empirePick?.id ?? empireLeader,
      campaignEnabled: lobbyCampaignEnabled,
      rebelCampaignIds: lobbyRebelCampaign,
      empireCampaignIds: lobbyEmpireCampaign,
      aiSide: 'none',
      seed: resolveGameSeed(seedInput),
    });
    const ok = await lan.startGame(fresh, {
      p_1: first.clientId,
      p_2: second.clientId,
    });
    if (ok) setSetupRunSeq((n) => n + 1);
  };

  const handleLeave = async () => {
    tv.clearView();
    setShowJoin(false);
    await lan.leaveRoom();
    setState(null);
    setUndoStack([]);
  };

  const panelStyle: React.CSSProperties = {
    background: 'rgba(13, 25, 40, 0.92)',
    border: '1.5px solid rgba(125, 211, 252, 0.24)',
    borderRadius: 12,
    padding: 13,
  };

  const syncLobbyCampaign = (
    nextEnabled: boolean,
    nextRebel: string[],
    nextEmpire: string[]
  ) => {
    setCampaignEnabled(nextEnabled);
    setRebelCampaignIds(nextRebel);
    setEmpireCampaignIds(nextEmpire);
    if (lanRoomId && lanPhase === 'lobby') {
      void lan.updateSettings({
        scenarioId,
        rebelLeader,
        empireLeader,
        campaignEnabled: nextEnabled,
        rebelCampaignIds: nextRebel,
        empireCampaignIds: nextEmpire,
      }, { useBlightedIslandCard: false });
    }
  };

  const toggleCampaignCard = (side: Side, cardId: string) => {
    const canonical = campaignCardIdsForSide(side);
    const computeNext = (prev: string[]) =>
      prev.includes(cardId)
        ? prev.filter((id) => id !== cardId)
        : canonical.filter((id) => id === cardId || prev.includes(id));
    if (side === 'rebel') {
      setRebelCampaignIds((prev) => {
        const updated = computeNext(prev);
        if (lanRoomId && lanPhase === 'lobby') {
          void lan.updateSettings({
            scenarioId,
            rebelLeader,
            empireLeader,
            campaignEnabled,
            rebelCampaignIds: updated,
            empireCampaignIds,
          }, { useBlightedIslandCard: false });
        }
        return updated;
      });
    } else {
      setEmpireCampaignIds((prev) => {
        const updated = computeNext(prev);
        if (lanRoomId && lanPhase === 'lobby') {
          void lan.updateSettings({
            scenarioId,
            rebelLeader,
            empireLeader,
            campaignEnabled,
            rebelCampaignIds,
            empireCampaignIds: updated,
          }, { useBlightedIslandCard: false });
        }
        return updated;
      });
    }
  };

  const renderCampaignSelector = (readOnly = false) => {
    const rebelCards = CAMPAIGN_CARDS.filter((c) => c.factions.includes('rebel'));
    const empireCards = CAMPAIGN_CARDS.filter((c) => c.factions.includes('empire'));
    return (
      <div className="hoth-campaign-config">
        <div className="hoth-campaign-config-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={14} color="#7dd3fc" />
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 800, color: '#e0f2fe', letterSpacing: '0.06em' }}>
                CAMPAIGN SUPPORT CARDS
              </div>
              <div style={{ fontSize: 11, color: '#94a3b8' }}>
                {campaignEnabled
                  ? `Active — Rebels: ${rebelCampaignIds.length}/${rebelCards.length} · Empire: ${empireCampaignIds.length}/${empireCards.length}`
                  : 'Disabled — Standard command decks only'}
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={campaignEnabled}
            disabled={readOnly}
            className={`hoth-toggle-switch${campaignEnabled ? ' is-on' : ''}`}
            onClick={() => syncLobbyCampaign(!campaignEnabled, rebelCampaignIds, empireCampaignIds)}
          >
            <span className="hoth-toggle-knob" />
            <span className="hoth-toggle-label">{campaignEnabled ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        {(isPhone || isTv) && campaignEnabled && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-expanded={showSupportPicker}
            onClick={() => setShowSupportPicker((v) => !v)}
          >
            {showSupportPicker ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            {showSupportPicker ? 'Hide the cards' : readOnly ? 'See the cards' : 'See or change the cards'}
          </button>
        )}
        {campaignEnabled && (!(isPhone || isTv) || showSupportPicker) && (
          <div className="hoth-campaign-sides">
            {(
              [
                ['rebel', 'Rebel Support Cards', rebelCards, rebelCampaignIds],
                ['empire', 'Imperial Support Cards', empireCards, empireCampaignIds],
              ] as const
            ).map(([side, heading, cards, selectedList]) => (
              <div key={side} className={`hoth-campaign-side-block is-${side}`}>
                <div className="hoth-campaign-side-head">
                  <span className={`hoth-campaign-side-title is-${side}`}>
                    {heading} ({selectedList.length}/{cards.length})
                  </span>
                  {!readOnly && (
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button
                        type="button"
                        className="hoth-help-mini-btn"
                        onClick={() => {
                          const allIds = campaignCardIdsForSide(side);
                          if (side === 'rebel') syncLobbyCampaign(true, allIds, empireCampaignIds);
                          else syncLobbyCampaign(true, rebelCampaignIds, allIds);
                        }}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        className="hoth-help-mini-btn"
                        onClick={() => {
                          if (side === 'rebel') syncLobbyCampaign(true, [], empireCampaignIds);
                          else syncLobbyCampaign(true, rebelCampaignIds, []);
                        }}
                      >
                        None
                      </button>
                    </div>
                  )}
                </div>

                <div className="hoth-campaign-picker-grid">
                  {cards.map((card) => {
                    const checked = selectedList.includes(card.id);
                    return (
                      <button
                        key={card.id}
                        type="button"
                        disabled={readOnly}
                        aria-pressed={checked}
                        className={`hoth-campaign-pick-card is-${side}${checked ? ' is-checked' : ''}`}
                        onClick={() => toggleCampaignCard(side, card.id)}
                        title={card.text}
                      >
                        <img
                          src={getHothCardImage(side, card.id)}
                          alt={card.name}
                          className="hoth-campaign-pick-art"
                          draggable={false}
                        />
                        <div className="hoth-campaign-pick-info">
                          <div className="hoth-campaign-pick-name">{card.name}</div>
                          <div className="hoth-campaign-pick-text">{card.text}</div>
                        </div>
                        <span className={`hoth-campaign-pick-check${checked ? ' is-checked' : ''}`}>
                          {checked && <Check size={11} strokeWidth={3} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  // === VIEW 1: VISUAL 2-PANE SCENARIO SELECTOR ===
  if (!state && lanPhase !== 'lobby') {
    return (
      <HothScenarioSelector
        setupMode={setupMode}
        scenarioId={scenarioId}
        rebelLeader={rebelLeader}
        empireLeader={empireLeader}
        humanSide={humanSide}
        rebelName={rebelName}
        empireName={empireName}
        myName={myName}
        roomCodeInput={roomCodeInput}
        seedInput={seedInput}
        activeRooms={activeRooms}
        errorMsg={errorMsg}
        isPhone={isPhone}
        renderCampaignSelector={renderCampaignSelector}
        onBackHome={onBackHome}
        onSetSetupMode={setSetupMode}
        onSetScenarioId={setScenarioId}
        onSetRebelLeader={setRebelLeader}
        onSetEmpireLeader={setEmpireLeader}
        onSetHumanSide={setHumanSide}
        onSetRebelName={setRebelName}
        onSetEmpireName={setEmpireName}
        onSetMyName={setMyName}
        onSetRoomCodeInput={setRoomCodeInput}
        onSetSeedInput={setSeedInput}
        onStartLocal={startLocal}
        onCreateLobby={handleCreateLobby}
        onCreateTvRoom={handleCreateTvRoom}
        onJoinRoom={handleJoinRoom}
      />
    );
  }

  // === VIEW 2: LAN LOBBY ===
  if (!state && lanPhase === 'lobby' && lobbyState && lanRoomId && isTv) {
    const isHost = lobbyState.hostClientId === clientId;
    return (
      <HothTvLobby
        roomId={lanRoomId}
        lobby={lobbyState}
        isHost={isHost}
        error={errorMsg}
        scenarioId={scenarioId}
        leaders={{ rebel: rebelLeader, empire: empireLeader }}
        supportCards={renderCampaignSelector(!isHost)}
        onSettings={(patch) => void lan.updateSettings(patch)}
        onKick={(target) => void lan.kickMember(target)}
        onStart={handleStartLobby}
        onLeave={handleLeave}
      />
    );
  }

  if (!state && lanPhase === 'lobby' && lobbyState && lanRoomId && sharedBoard) {
    return (
      <HothPlayerLobby
        roomId={lanRoomId}
        lobby={lobbyState}
        clientId={clientId}
        error={errorMsg}
        scenarioId={scenarioId}
        onUpdateMe={(patch) => void lan.updateMember(patch)}
        onLeave={handleLeave}
      />
    );
  }

  if (!state && lanPhase === 'lobby' && lobbyState) {
    return (
      <HothLanLobby
        lanRoomId={lanRoomId}
        lobbyState={lobbyState}
        clientId={clientId}
        lanConnected={lanConnected}
        errorMsg={errorMsg}
        scenarioId={scenarioId}
        rebelLeader={rebelLeader}
        empireLeader={empireLeader}
        campaignEnabled={campaignEnabled}
        rebelCampaignIds={rebelCampaignIds}
        empireCampaignIds={empireCampaignIds}
        renderCampaignSelector={renderCampaignSelector}
        onLeave={handleLeave}
        onStartLobby={handleStartLobby}
      />
    );
  }

  if (!state) return null;

  // === VIEW 3: LIVE MINIATURE BATTLEFIELD ===
  const actor = state.players[state.active];
  const ridgeSeat: 0 | 1 | null =
    state.phase === 'ridge-discard' && state.ridgeDiscardSide
      ? state.ridgeDiscardSide === 'rebel'
        ? 0
        : 1
      : null;
  const acting = ridgeSeat === null ? actor : state.players[ridgeSeat];
  const seat = ridgeSeat === null ? state.active : ridgeSeat;
  const passAndPlay = !lanRoomId && state.players.every((player) => !player.isAi);
  const turnKey = `${state.turn}:${state.active}`;
  const revealKey = ridgeSeat === null ? turnKey : `ridge:${state.turn}:${state.ridgeDiscardSide}`;
  const iAmActive = lanRoomId ? controlled === seat : !acting.isAi;
  const covered = passAndPlay && revealedKey !== revealKey && state.phase !== 'over';
  const canAct = iAmActive && !covered && state.phase !== 'over' && !setupAnim.isAnimating;
  const playable = new Set(playableCardIds(state));
  const limit = orderLimit(state);
  const viewerPlayer = covered
    ? null
    : lanRoomId
    ? controlled !== null
      ? state.players[controlled]
      : null
    : passAndPlay
    ? acting
    : state.players.find((player) => !player.isAi) ?? acting;

  const onHex = (col: number, row: number) => {
    const clickedKey = hexKey(col, row);
    setPinnedHexKey(clickedKey);
    setPreviewUnitKind(null);
    const clickedUnit = state.units.find(
      (item) => item.col === col && item.row === row && item.figures > 0
    );
    const clickedStructure = state.structures.find(
      (item) => item.alive && item.col === col && item.row === row
    );
    if (clickedUnit || clickedStructure || (state.terrain[clickedKey] && state.terrain[clickedKey] !== 'open')) {
      setShowHelpPopover(true);
    }
    if (!canAct) return;
    const unit = clickedUnit;
    if (state.aim) {
      if (unit && unit.side === actor.side) commit(chooseAimTarget(state, unit.id));
      return;
    }
    if (state.phase === 'deploy') {
      commit(deployUnit(state, col, row));
      return;
    }
    if (state.phase === 'strike') {
      if (unit && unit.side !== actor.side) commit(resolveStrike(state, unit.id));
      return;
    }
    if (state.phase === 'order') {
      if (unit && unit.side === actor.side) commit(toggleOrder(state, unit.id));
      return;
    }
    if (state.phase === 'move' || state.phase === 'relocate') {
      const already =
        state.phase === 'relocate'
          ? state.relocatedIds.includes(unit?.id ?? '')
          : Boolean(state.moved[unit?.id ?? '']);
      if (unit && unit.side === actor.side && state.orderedIds.includes(unit.id) && !already) {
        setSelectedUnitId(unit.id);
        setErrorMsg(null);
        return;
      }
      if (selectedUnitId) {
        const res = moveUnit(state, selectedUnitId, col, row);
        commit(res);
        if (res.ok) setSelectedUnitId(null);
      }
      return;
    }
    if (state.phase === 'battle') {
      if (
        unit &&
        unit.side === actor.side &&
        state.orderedIds.includes(unit.id) &&
        attacksRemaining(state, unit.id) > 0
      ) {
        setSelectedUnitId(unit.id);
        setErrorMsg(null);
        return;
      }
      if (selectedUnitId && unit && legalTargets(state, selectedUnitId).includes(unit.id)) {
        const res = attackUnit(state, selectedUnitId, unit.id);
        commit(res);
        if (res.ok && attacksRemaining(res.state, selectedUnitId) <= 0) {
          setSelectedUnitId(null);
        }
        return;
      }
      const structure = state.structures.find((item) => item.alive && item.col === col && item.row === row);
      if (selectedUnitId && structure && legalTargets(state, selectedUnitId).includes(structure.id)) {
        const res = attackUnit(state, selectedUnitId, structure.id);
        commit(res);
        if (res.ok && attacksRemaining(res.state, selectedUnitId) <= 0) {
          setSelectedUnitId(null);
        }
      }
    }
  };

  const phasePrompt =
    state.aim === 'reserve'
      ? 'Click one of your units to restore it to full strength.'
      : state.aim === 'desperate'
      ? 'Click an infantry unit with 1 figure left.'
      : state.phase === 'play'
      ? 'Play a Command Card from your hand to start your turn.'
      : state.phase === 'choose-section'
      ? 'Choose Left, Center, or Right Flank for this order.'
      : state.phase === 'order'
      ? `Click your units on the map to order them (${state.orderedIds.length}/${limit}), then Lock Orders.`
      : state.phase === 'move'
      ? 'Click a gold-starred ordered unit, then click a green hex to move (or Proceed to Attacks).'
      : state.phase === 'relocate'
      ? 'Each ordered unit may relocate 1 hex, then End Turn.'
      : state.phase === 'strike'
      ? `Click an enemy unit to strike (${state.strike?.targetsLeft ?? 1} left).`
      : state.phase === 'fleet'
      ? 'Select up to 3 Command Cards to discard & redraw (+1 extra card).'
      : state.phase === 'pick-discard'
      ? 'Pick 1 Command Card from your discard pile.'
      : state.phase === 'pick-recon'
      ? 'Recon draw: choose 1 of the 2 drawn Command Cards to keep (the other is discarded).'
      : state.phase === 'deploy'
      ? state.deploy?.kind === 'atat'
        ? 'Click a green hex adjacent to an AT-AT to deploy Snowtroopers (or Skip).'
        : 'Click a green baseline hex to deploy reinforcements.'
      : state.phase === 'ridge-discard'
      ? `${acting.name}: Discard 1 Command Card (ridge changed hands).`
      : 'Click a gold-starred unit, then click a red-ringed target to fire (or End Turn).';

  const hothStepIndex =
    state.phase === 'play' ||
    state.phase === 'choose-section' ||
    state.phase === 'fleet' ||
    state.phase === 'pick-discard' ||
    state.phase === 'pick-recon'
      ? 0
      : state.phase === 'order'
      ? 1
      : state.phase === 'move' || state.phase === 'relocate' || state.phase === 'deploy'
      ? 2
      : 3;

  // Pinned click OR live hover OR selected unit inspector info for the Unit Help Card!
  const inspectedHex = previewUnitKind
    ? null
    : pinnedHexKey ??
      hoveredHexKey ??
      (() => {
        const su = selectedUnitId ? state.units.find((u) => u.id === selectedUnitId && u.figures > 0) : null;
        return su ? hexKey(su.col, su.row) : null;
      })();
  const inspectedCoords = (() => {
    if (!inspectedHex) return null;
    const [c, r] = inspectedHex.split(',').map(Number);
    return Number.isFinite(c) && Number.isFinite(r) ? { col: c, row: r } : null;
  })();
  const inspectedUnit = inspectedHex
    ? state.units.find((u) => hexKey(u.col, u.row) === inspectedHex && u.figures > 0) ?? null
    : null;
  const inspectedStructure = inspectedHex
    ? state.structures.find((s) => s.alive && hexKey(s.col, s.row) === inspectedHex) ?? null
    : null;
  const inspectedTerrain = inspectedHex ? state.terrain[inspectedHex] ?? 'open' : null;

  const renderCommandCardTile = (
    side: Side,
    uid: string,
    opts: {
      disabled?: boolean;
      picked?: boolean;
      tag?: string;
      tagTone?: 'gold' | 'warn' | 'ice';
      onClick: () => void;
    }
  ) => {
    const def = cardDef(uid);
    const label = cardLabel(uid);
    const imgUrl = getHothCardImage(side, def.id);
    const isDim = Boolean(opts.disabled);
    const tagToneClass =
      opts.tagTone === 'warn' ? ' is-warn' : opts.tagTone === 'ice' ? ' is-ice' : '';
    return (
      <div
        key={uid}
        className={`hoth-card-tile-wrap${isDim ? ' is-dim' : ''}`}
        onMouseEnter={() => setHoveredCard({ side, uid })}
        onMouseLeave={() => setHoveredCard((cur) => (cur?.uid === uid ? null : cur))}
      >
        <button
          type="button"
          aria-disabled={isDim || undefined}
          onClick={() => {
            if (!isDim) opts.onClick();
          }}
          className={`hoth-card-tile${!isDim ? ' is-playable' : ''}${opts.picked ? ' is-picked' : ''}`}
          title={`${label.name}: ${label.text}`}
        >
          <img src={imgUrl} alt={label.name} loading="lazy" decoding="async" draggable={false} />
          {opts.tag && <span className={`hoth-card-tag${tagToneClass}`}>{opts.tag}</span>}
        </button>
        <button
          type="button"
          className="hoth-card-zoom"
          title={`Enlarge ${label.name}`}
          aria-label={`Enlarge ${label.name}`}
          onClick={(e) => {
            e.stopPropagation();
            setZoomCard({ side, uid });
          }}
        >
          <ZoomIn size={11} />
        </button>
      </div>
    );
  };

  const isPickDiscardMode = canAct && state.phase === 'pick-discard';
  const isPickReconMode = canAct && state.phase === 'pick-recon';
  const isFleetMode = canAct && state.phase === 'fleet';
  const isRidgeDiscardMode = canAct && state.phase === 'ridge-discard';
  const isPlayMode = canAct && state.phase === 'play';
  const isCardFocusPhase =
    setupAnim.isAnimating ||
    covered ||
    isPlayMode ||
    isFleetMode ||
    isRidgeDiscardMode ||
    isPickDiscardMode ||
    isPickReconMode ||
    state.phase === 'over';
  const isHandExpanded = handOpenOverride !== null ? handOpenOverride : isCardFocusPhase;
  const dockOwner =
    isPickDiscardMode || isPickReconMode
      ? actor
      : isRidgeDiscardMode
      ? acting
      : viewerPlayer ?? acting;
  const dockSide = dockOwner.side;
  const dockCards = isPickReconMode
    ? state.reconChoices
    : isPickDiscardMode
    ? actor.discard
    : dockOwner.hand;
  const dockFanItems: Array<{
    uid: string;
    playable: boolean;
    blocked: boolean;
    selected: boolean;
    tag?: string;
    tagTone?: 'gold' | 'warn' | 'ice';
    onClick?: () => void;
  }> =
    covered || !viewerPlayer
      ? []
      : dockCards.map((uid) => {
          if (isPlayMode) {
            const canPlayThis = playable.has(uid);
            return {
              uid,
              playable: canPlayThis,
              blocked: !canPlayThis,
              selected: false,
              onClick: () => commit(playCommand(state, uid)),
            };
          }
          if (isFleetMode) {
            const picked = fleetPick.includes(uid);
            return {
              uid,
              playable: true,
              blocked: false,
              selected: picked,
              tag: picked ? 'DISCARD' : undefined,
              tagTone: 'warn',
              onClick: () =>
                setFleetPick((current) => {
                  if (current.includes(uid)) return current.filter((id) => id !== uid);
                  if (current.length >= 3) return current;
                  return [...current, uid];
                }),
            };
          }
          if (isRidgeDiscardMode) {
            return {
              uid,
              playable: true,
              blocked: false,
              selected: false,
              tag: 'DISCARD',
              tagTone: 'warn',
              onClick: () => commit(discardRidgeCard(state, uid)),
            };
          }
          if (isPickDiscardMode) {
            return {
              uid,
              playable: true,
              blocked: false,
              selected: false,
              tag: 'RECOVER',
              tagTone: 'ice',
              onClick: () => commit(takeDiscard(state, uid)),
            };
          }
          if (isPickReconMode) {
            return {
              uid,
              playable: true,
              blocked: false,
              selected: false,
              tag: 'KEEP',
              tagTone: 'gold',
              onClick: () => commit(chooseReconCard(state, uid)),
            };
          }
          return {
            uid,
            playable: false,
            blocked: false,
            selected: false,
          };
        });
  const dockDeckCount = dockOwner.deck.length;
  const dockDiscard = dockOwner.discard;
  const topDiscardUid = dockDiscard.length > 0 ? dockDiscard[dockDiscard.length - 1] : null;
  const dockStatusLabel = covered
    ? 'HAND CONCEALED'
    : !viewerPlayer
    ? `WAITING FOR ${acting.name.toUpperCase()}…`
    : isPlayMode
    ? 'PLAY 1 COMMAND CARD'
    : isFleetMode
    ? `SELECT UP TO 3 TO REDRAW (${fleetPick.length}/3)`
    : isRidgeDiscardMode
    ? 'RIDGE LOST · DISCARD 1 CARD'
    : isPickDiscardMode
    ? 'RECOVER 1 FROM DISCARD'
    : isPickReconMode
    ? 'RECON · KEEP 1 OF 2 DRAWN'
    : !iAmActive && state.phase !== 'over'
    ? `WAITING FOR ${acting.name.toUpperCase()}…`
    : state.phase === 'over'
    ? 'BATTLE COMPLETE'
    : 'STANDBY · HOVER TO INSPECT';
  const dockStatusTone = isRidgeDiscardMode
    ? ' is-warn'
    : isPlayMode || isFleetMode || isPickDiscardMode || isPickReconMode
    ? ' is-action'
    : '';
  const showActiveCommandBanner = Boolean(
    state.pendingCardId &&
      state.phase !== 'play' &&
      state.phase !== 'fleet' &&
      state.phase !== 'pick-discard' &&
      state.phase !== 'pick-recon' &&
      state.phase !== 'ridge-discard'
  );
  const canUseCampaignPanel =
    canAct &&
    state.phase !== 'ridge-discard' &&
    state.phase !== 'deploy' &&
    actor.campaign.length > 0;
  const readyCampaignCount = canUseCampaignPanel
    ? actor.campaign.filter((uid) => campaignReady(state, uid)).length
    : 0;
  const showDicePopover = Boolean(state.lastRoll && diceDismissedKey !== currentRollSig);
  const showBattleClashCutscene = Boolean(
    cutscenesEnabled &&
      state.lastRoll &&
      currentRollSig &&
      clashDismissedSig !== currentRollSig &&
      state.phase !== 'over'
  );

  // Build Battle Clash modal combatant data for current lastRoll
  const hothClashData = (() => {
    const roll = state.lastRoll;
    if (!roll) return null;
    const atkUnit = state.units.find((u) => u.id === roll.attackerId) ?? null;
    const tgtUnit = state.units.find((u) => u.id === roll.targetId) ?? null;
    const tgtStruct = state.structures.find((s) => s.id === roll.targetId) ?? null;
    const atkSide: Side = atkUnit?.side ?? actor.side;
    const defSide: Side = tgtUnit?.side ?? (atkSide === 'rebel' ? 'empire' : 'rebel');
    const atkImg = atkUnit
      ? getHothUnitMiniImage(atkUnit.kind, atkUnit.figures)
      : HOTH_EMBLEM_IMG[atkSide];
    const defImg = tgtUnit
      ? getHothUnitMiniImage(tgtUnit.kind, Math.max(1, tgtUnit.figures))
      : tgtStruct
      ? HOTH_STRUCT_IMG[tgtStruct.kind]
      : HOTH_EMBLEM_IMG[defSide];
    const defMax = tgtUnit ? UNIT_STATS[tgtUnit.kind].figures : tgtStruct ? 1 : 0;
    const defAfter = tgtUnit ? tgtUnit.figures : tgtStruct?.alive ? 1 : 0;
    const defBefore = Math.min(defMax || defAfter + roll.hits, defAfter + roll.hits);

    return {
      atkSide,
      defSide,
      atkImg,
      defImg,
      defMax,
      defBefore,
      defAfter,
    };
  })();

  // Keep global keyboard hotkeys wired to fresh render state
  hothHotkeyRef.current = (e: KeyboardEvent) => {
    if (isTv || isTypingInInput(e)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (setupAnim.isAnimating || showBattleClashCutscene || showHotkeys) return;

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
    if (k === 'h' && !covered) {
      e.preventDefault();
      setHandOpenOverride(!isHandExpanded);
      return;
    }
    if (k === 'l') {
      e.preventDefault();
      setShowOverviewLog((v) => !v);
      return;
    }
    if (k === 'g') {
      e.preventDefault();
      setShowHelpPopover((v) => !v);
      return;
    }
    if (showHelp || zoomCard || showDiscardModal) return;

    if (/^[1-9]$/.test(k)) {
      const idx = Number(k) - 1;
      const item = dockFanItems[idx];
      if (item && item.playable && item.onClick) {
        e.preventDefault();
        item.onClick();
      }
      return;
    }
    if ((k === 'e' || e.key === 'Enter') && canAct) {
      const target = e.target as HTMLElement | null;
      if (e.key === 'Enter' && target?.closest('button, a, summary')) return;
      if (state.phase === 'order') {
        e.preventDefault();
        commit(lockOrders(state));
      } else if (state.phase === 'move') {
        e.preventDefault();
        commit(lockMovement(state));
      } else if (state.phase === 'battle' || state.phase === 'relocate') {
        e.preventDefault();
        commit(endTurn(state));
      } else if (state.phase === 'fleet') {
        e.preventDefault();
        commit(confirmFleet(state, fleetPick));
      }
    }
  };

  const gameMenu = (
    <GameMenu
      theme="ice"
      lan={
        lanRoomId
          ? {
              roomId: lanRoomId,
              connected: lanConnected,
              clientsCount: lanClientsCount,
              url: inviteUrl,
            }
          : null
      }
      seed={state.seed}
      infoItems={[
        {
          id: 'scenario',
          icon: <Snowflake size={14} />,
          label: state.scenarioName,
        },
      ]}
      actions={[
        ...(isHandheld
          ? []
          : [
              {
                id: 'cutscenes',
                label: 'Combat Cutscenes',
                icon: <Swords size={15} />,
                badge: cutscenesEnabled ? 'ON' : 'OFF',
                keepOpen: true,
                onClick: toggleCutscenes,
              },
            ]),
        ...(isPhone
          ? []
          : [
              {
                id: 'hotkeys',
                label: 'Keyboard Hotkeys',
                icon: <Keyboard size={15} />,
                badge: '?',
                onClick: () => setShowHotkeys(true),
              },
            ]),
        {
          id: 'rules',
          label: 'Rules & Unit Charts',
          icon: <HelpCircle size={15} />,
          onClick: () => setShowHelp(true),
        },
      ]}
      onNewGame={handleLeave}
      newGameLabel={lanRoomId ? 'Leave room' : 'Change mission'}
      onBackHome={onBackHome}
    />
  );

  const boardFx = {
    activeRollPulse,
    unitsWaveClass: setupAnim.waveClass('units', 'drop'),
    unitsItemStyle: (idx: number) => setupAnim.itemStyle('units', idx, 45),
  };

  return (
    <div
      className={`hoth-shell hoth-shell-live${isTv ? ' is-tv' : ''}`}
      style={{ '--hoth-tabletop-bg': `url(${HOTH_DELUXE_ASSETS.tabletopBg})` } as React.CSSProperties}
    >
      {!isPhone && !isTv && <SetupStageToast setup={setupAnim} />}
      {isTv && lanRoomId ? (
        <HothTvTable
          state={state}
          roomId={lanRoomId}
          connected={lanConnected}
          menu={gameMenu}
          boardFx={boardFx}
          showJoin={showJoin}
          onShowJoin={setShowJoin}
        />
      ) : isPhone ? (
        <HothPhoneTable
          handheld={isHandheld}
          state={state}
          menu={gameMenu}
          viewer={viewerPlayer}
          acting={acting}
          canAct={canAct}
          covered={covered}
          waiting={!iAmActive}
          settingUp={setupAnim.isAnimating}
          onSkipSetup={setupAnim.skip}
          cards={dockFanItems}
          fleetPick={fleetPick}
          selectedId={selectedUnitId}
          onSelect={(id) => {
            setSelectedUnitId(id);
            setErrorMsg(null);
          }}
          errorMsg={errorMsg}
          commit={commit}
          canUndo={canAct && (undoStack.length > 0 || canUndoCommand(state))}
          onUndo={handleUndo}
          onReveal={() => setRevealedKey(revealKey)}
          onZoomCard={(side, uid) => setZoomCard({ side, uid })}
          onRules={(tab) => {
            setHelpTab(tab);
            setShowHelp(true);
          }}
          onRematch={() => {
            setSetupRunSeq((n) => n + 1);
            setUndoStack([]);
            mutateShared((current) => rematch(current));
          }}
          onLeave={handleLeave}
          leaveLabel={lanRoomId ? 'Leave room' : 'Change mission'}
          campaignReady={(uid) => campaignReady(state, uid)}
          boardFx={boardFx}
        />
      ) : (
      <>
      {/* SLIM TOP BAR */}
      <header className="hoth-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
          <img
            src={HOTH_EMBLEM_IMG[acting.side]}
            alt={acting.side}
            style={{ width: 26, height: 26, borderRadius: '50%' }}
          />
          <div>
            <div style={{ color: '#7dd3fc', fontSize: 10, letterSpacing: '0.07em', fontWeight: 800, whiteSpace: 'nowrap' }}>
              {state.scenarioName.toUpperCase()} · TURN {state.turn}
            </div>
            <div className="font-display" style={{ fontSize: 14.5, fontWeight: 800, color: '#f0f9ff', lineHeight: 1.15, whiteSpace: 'nowrap' }}>
              {`${acting.name}’s Turn`}
            </div>
          </div>
        </div>

        <div
          className={`hoth-phase-strip ${setupAnim.waveClass('hud', 'slide')}`}
          style={setupAnim.itemStyle('hud', 0, 80)}
        >
          {['1. Command', '2. Orders', '3. Move', '4. Battle'].map((lbl, idx) => (
            <span
              key={lbl}
              className={`hoth-phase-pill${hothStepIndex === idx && state.phase !== 'over' ? ' is-active' : ''}`}
            >
              {lbl}
            </span>
          ))}
        </div>

        <div
          className={setupAnim.waveClass('hud', 'slide')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            flexWrap: 'nowrap',
            flexShrink: 0,
            ...setupAnim.itemStyle('hud', 1, 80),
          }}
        >
          {state.players.map((player) => (
            <div
              key={player.id}
              className="metric-chip"
              style={{
                padding: '2px 7px',
                whiteSpace: 'nowrap',
                borderColor:
                  player.id === actor.id
                    ? 'rgba(247, 217, 140, 0.85)'
                    : player.side === 'rebel'
                    ? 'rgba(251,146,60,0.4)'
                    : 'rgba(125,211,252,0.4)',
                background:
                  player.id === actor.id ? 'rgba(30, 58, 138, 0.45)' : 'rgba(9, 18, 30, 0.78)',
              }}
            >
              <img
                src={HOTH_EMBLEM_IMG[player.side]}
                alt={player.side}
                style={{ width: 13, height: 13, borderRadius: '50%' }}
              />
              <strong style={{ fontSize: 11 }}>{player.name}</strong>
              <img src={HOTH_MEDAL_IMG} alt="Medals" style={{ width: 13, height: 13 }} />
              <strong style={{ fontSize: 12, color: 'var(--gold-bright)' }}>
                {player.medals}/{player.medalGoal}
              </strong>
            </div>
          ))}

          {/* POPOVER TOGGLES */}
          <button
            type="button"
            className={`hoth-hud-toggle${showOverviewLog ? ' is-open' : ''}`}
            onClick={() => setShowOverviewLog((v) => !v)}
            title="Toggle Mission Overview & Battle Log"
          >
            <ScrollText size={13} />
            <span>Overview &amp; Log</span>
          </button>

          {canUseCampaignPanel && (
            <button
              type="button"
              className={`hoth-hud-toggle${showSupportPopover ? ' is-open' : ''}${
                readyCampaignCount > 0 ? ' has-ready' : ''
              }`}
              onClick={() => setShowSupportPopover((v) => !v)}
              title="Toggle Campaign Support Cards"
            >
              <Sparkles size={13} />
              <span>Support ({actor.campaign.length})</span>
              {readyCampaignCount > 0 && (
                <span className="hoth-hud-ready-dot">{readyCampaignCount} READY</span>
              )}
            </button>
          )}

          <button
            type="button"
            className={`hoth-hud-toggle${showHelpPopover ? ' is-open' : ''}`}
            onClick={() => setShowHelpPopover((v) => !v)}
            title="Toggle Unit & Terrain Help Card"
          >
            <BookOpen size={13} />
            <span>Help Card</span>
          </button>

          {gameMenu}
        </div>
      </header>

      {/* FULL-SCREEN MINIATURE HEX BATTLEFIELD WITH FLOATING POPOVERS & FLOATING CARDS */}
      <main className={`hoth-fullscreen-stage${isHandExpanded ? ' has-hand-open' : ' has-hand-tucked'}`}>
        {/* FULL-SCREEN HEX BOARD VIEWPORT */}
        <div className="hoth-fullscreen-board">
          <HothBoard
            state={state}
            selectedId={selectedUnitId}
            hoveredHexKey={hoveredHexKey}
            inspectedHexKey={showHelpPopover ? pinnedHexKey : null}
            {...boardFx}
            onHoverHex={setHoveredHexKey}
            onHex={onHex}
          />
        </div>

        {/* FLOATING TOP-CENTER TURN PROMPT & ACTION PILL */}
        <div
          className={`hoth-floating-action-bar ${setupAnim.waveClass('hud', 'slide')}`}
          style={setupAnim.itemStyle('hud', 2, 80)}
        >
          {showActiveCommandBanner && state.pendingCardId && (
            <button
              type="button"
              className="hoth-active-order-chip"
              onClick={() => setZoomCard({ side: actor.side, uid: state.pendingCardId! })}
              title={`${cardLabel(state.pendingCardId).name}: ${cardLabel(state.pendingCardId).text} (click to enlarge)`}
            >
              <img
                src={getHothCardImage(actor.side, cardDef(state.pendingCardId).id)}
                alt={cardLabel(state.pendingCardId).name}
              />
              <span>{cardLabel(state.pendingCardId).name}</span>
            </button>
          )}

          <div className="hoth-action-prompt">
            <span>
              {state.phase === 'over'
                ? state.winReason
                : covered
                ? `Pass device to ${acting.name}.`
                : !iAmActive
                ? `Waiting for ${acting.name}…`
                : phasePrompt}
            </span>
            {errorMsg && <span className="hoth-action-error">• {errorMsg}</span>}
          </div>

          <div className="hoth-action-buttons">
            {canAct && (undoStack.length > 0 || canUndoCommand(state)) && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleUndo}
                title="Undo last non-rolling action (Ctrl+Z)"
              >
                <Undo2 size={13} /> Undo{undoStack.length > 1 ? ` (${undoStack.length})` : ''}
              </button>
            )}
            {canAct && state.phase === 'choose-section' &&
              (['left', 'center', 'right'] as const).map((section: Section) => (
                <button
                  key={section}
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => commit(chooseSection(state, section))}
                >
                  Order {section.toUpperCase()} Flank
                </button>
              ))}
            {canAct && state.aim && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => commit(cancelAim(state))}>
                Cancel Choice
              </button>
            )}
            {canAct && state.phase === 'order' && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => commit(lockOrders(state))}>
                Lock Orders ({state.orderedIds.length}/{limit})
              </button>
            )}
            {canAct && state.phase === 'move' && (
              <>
                {selectedUnitId && canExit(state, selectedUnitId) && (
                  <button type="button" className="btn btn-accent btn-sm" onClick={() => commit(exitUnit(state, selectedUnitId))}>
                    Exit Map
                  </button>
                )}
                {selectedUnitId && canEvacuate(state, selectedUnitId) && (
                  <button type="button" className="btn btn-success btn-sm" onClick={() => commit(evacuateOfficer(state, selectedUnitId))}>
                    Evacuate Officer
                  </button>
                )}
                {canLeaveOfficer(state) && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => commit(leaveOfficer(state))}>
                    Leave Officer
                  </button>
                )}
                <button type="button" className="btn btn-primary btn-sm" onClick={() => commit(lockMovement(state))}>
                  <Crosshair size={13} /> Proceed to Attacks
                </button>
              </>
            )}
            {canAct && state.breakthrough && (
              <>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => commit(takeBreakthrough(state))}>
                  Advance into Hex
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => commit(skipBreakthrough(state))}>
                  Hold Position
                </button>
              </>
            )}
            {canAct &&
              state.phase === 'play' &&
              actor.side === 'rebel' &&
              SCENARIO_BY_ID[state.setup.scenarioId].ion &&
              state.ionCharge >= (SCENARIO_BY_ID[state.setup.scenarioId].ion?.need ?? 99) && (
                <button type="button" className="btn btn-accent btn-sm" onClick={() => commit(fireIonCannon(state))}>
                  ⚡ Fire Ion Cannon
                </button>
              )}
            {canAct && airReady(state) && (
              <button type="button" className="btn btn-accent btn-sm" onClick={() => commit(callAirSupport(state))}>
                ✈ Deploy Reserve Speeders
              </button>
            )}
            {canAct && canPassForAttrition(state) && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => commit(passForAttrition(state))}>
                Pass &amp; Thin Hand
              </button>
            )}
            {canAct && state.phase === 'deploy' && canSkipDeploy(state) && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => commit(skipDeploy(state))}>
                {state.deploy?.kind === 'atat' ? 'Skip Deployment' : 'Continue'}
              </button>
            )}
            {canAct && state.phase === 'fleet' && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => commit(confirmFleet(state, fleetPick))}
              >
                Discard {fleetPick.length} &amp; Draw {fleetPick.length + 1}
              </button>
            )}
            {canAct && (state.phase === 'battle' || state.phase === 'relocate') && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => commit(endTurn(state))}>
                End Turn
              </button>
            )}
            {state.phase === 'over' && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setSetupRunSeq((n) => n + 1);
                  setUndoStack([]);
                  mutateShared((current) => rematch(current));
                }}
              >
                <RotateCcw size={13} /> Rematch
              </button>
            )}
          </div>
        </div>

        {/* FLOATING SCENARIO RESOURCE COUNTERS (TOP-LEFT WHEN PRESENT) */}
        {(SCENARIO_BY_ID[state.setup.scenarioId].ion ||
          state.airTokens > 0 ||
          (state.setup.scenarioId === 'outpost-attack' && !state.airUsed) ||
          state.respawnNow + state.respawnNext > 0) && (
          <div
            className={`hoth-board-counters ${setupAnim.waveClass('hud', 'slide')}`}
            style={setupAnim.itemStyle('hud', 3, 80)}
          >
            {SCENARIO_BY_ID[state.setup.scenarioId].ion && (
              <span className="hoth-legend-chip is-rebel">
                ⚡ Ion {state.ionCharge}/{SCENARIO_BY_ID[state.setup.scenarioId].ion?.need}
              </span>
            )}
            {(state.airTokens > 0 || (state.setup.scenarioId === 'outpost-attack' && !state.airUsed)) && (
              <span className="hoth-legend-chip is-rebel">✈ Air Reserve {state.airTokens}</span>
            )}
            {state.respawnNow + state.respawnNext > 0 && (
              <span className="hoth-legend-chip is-empire">
                ↺ Replacements {state.respawnNow + state.respawnNext}
              </span>
            )}
          </div>
        )}

        {/* POPOVER 1 (LEFT): BATTLE OVERVIEW & BATTLE LOG */}
        {showOverviewLog && (
          <aside
            className="hoth-popover hoth-popover-overview"
            role="dialog"
            aria-modal="false"
            aria-label="Mission Overview and Battle Log"
          >
            <div className="hoth-popover-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <ScrollText size={13} color="#7dd3fc" />
                <span>BATTLE OVERVIEW &amp; LOG</span>
              </div>
              <button
                type="button"
                className="hoth-help-mini-btn"
                onClick={() => setShowOverviewLog(false)}
                aria-label="Close Overview and Log"
              >
                <X size={12} />
              </button>
            </div>

            <div className="hoth-overview-briefing">
              <div style={{ fontSize: 12, fontWeight: 800, color: '#fde68a', marginBottom: 3 }}>
                {state.scenarioName} · Turn {state.turn}
              </div>
              <p style={{ margin: 0, fontSize: 11.5, color: '#cbd5e1', lineHeight: 1.4 }}>
                {state.briefing}
              </p>
            </div>

            <div className="hoth-overview-sides">
              {state.players.map((pl) => {
                const livingUnits = state.units.filter((u) => u.side === pl.side && u.figures > 0);
                const totalFigs = livingUnits.reduce((sum, u) => sum + u.figures, 0);
                return (
                  <div key={pl.id} className={`hoth-overview-side is-${pl.side}`}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                        <img
                          src={HOTH_EMBLEM_IMG[pl.side]}
                          alt={pl.side}
                          style={{ width: 15, height: 15, borderRadius: '50%' }}
                        />
                        <strong style={{ fontSize: 11.5, color: pl.side === 'rebel' ? '#fdba74' : '#7dd3fc', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {pl.name}
                        </strong>
                      </div>
                      <span style={{ fontSize: 11, fontWeight: 800, color: '#fde68a', flexShrink: 0 }}>
                        ★ {pl.medals}/{pl.medalGoal}
                      </span>
                    </div>
                    <div className="hoth-overview-stats">
                      <span>Leader: <strong>{leaderName(pl.leader)}</strong></span>
                      <span>Units: <strong>{livingUnits.length}</strong> ({totalFigs} figs)</span>
                      <span>Hand/Deck: <strong>{pl.hand.length}</strong> / {pl.deck.length}</span>
                      <span>Support Left: <strong>{pl.campaign.length}</strong></span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hoth-overview-log-title">
              <span>BATTLE LOG ({state.log.length})</span>
              {state.lastRoll && !showDicePopover && (
                <button
                  type="button"
                  className="hoth-help-mini-btn"
                  onClick={() => setDiceDismissedKey(null)}
                >
                  Show Last Roll
                </button>
              )}
            </div>
            <div className="hoth-overview-log-list">
              {state.log.length === 0 ? (
                <div style={{ fontSize: 11.5, color: '#94a3b8' }}>Battle begins…</div>
              ) : (
                [...state.log].reverse().map((line) => (
                  <div key={line.id} className="hoth-log-entry">
                    {line.text}
                  </div>
                ))
              )}
            </div>
          </aside>
        )}

        {/* POPOVER 2 (TOP-RIGHT): UNIT & TERRAIN HELP CARD (POPS ON UNIT CLICK OR TOPBAR BUTTON) */}
        {showHelpPopover && (
          <aside
            className="hoth-popover hoth-popover-help"
            role="dialog"
            aria-modal="false"
            aria-label="Unit Help Card"
          >
            <HothHelpCard
              state={state}
              unit={inspectedUnit}
              structure={inspectedStructure}
              terrain={inspectedTerrain}
              hexCoords={inspectedCoords}
              previewKind={previewUnitKind}
              isPinned={true}
              onSelectPreviewKind={(kind) => {
                setPinnedHexKey(null);
                setPreviewUnitKind(kind);
              }}
              onClearPin={() => {
                setShowHelpPopover(false);
                setPinnedHexKey(null);
                setPreviewUnitKind(null);
              }}
              onOpenCharts={(tab) => {
                setHelpTab(tab);
                setShowHelp(true);
              }}
            />
          </aside>
        )}

        {/* POPOVER 3 (RIGHT): CAMPAIGN SUPPORT CARDS */}
        {showSupportPopover && canUseCampaignPanel && (
          <aside
            className="hoth-popover hoth-popover-support"
            role="dialog"
            aria-modal="false"
            aria-label="Campaign Support Cards"
          >
            <div className="hoth-popover-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={13} color="#7dd3fc" />
                <span>CAMPAIGN SUPPORT CARDS (1-USE)</span>
              </div>
              <button
                type="button"
                className="hoth-help-mini-btn"
                onClick={() => setShowSupportPopover(false)}
                aria-label="Close Campaign Support Cards"
              >
                <X size={12} />
              </button>
            </div>
            <div className="hoth-hand-grid">
              {actor.campaign.map((uid) => {
                const ready = campaignReady(state, uid);
                return renderCommandCardTile(actor.side, uid, {
                  disabled: !ready,
                  tag: ready ? 'READY' : undefined,
                  tagTone: 'ice',
                  onClick: () => {
                    commit(playCampaign(state, uid));
                    setShowSupportPopover(false);
                  },
                });
              })}
            </div>
          </aside>
        )}

        {/* POPOVER 4 (BOTTOM-RIGHT): ANIMATED COMBAT DICE TRAY */}
        {showDicePopover && state.lastRoll && (
          <aside className="hoth-popover hoth-popover-dice" aria-label="Combat Dice Roll">
            <AnimatedBattleTarget
              effect={
                rollStage === 'done'
                  ? state.lastRoll.eliminated
                    ? 'ko'
                    : state.lastRoll.hits > 0
                    ? 'hit'
                    : state.lastRoll.retreats > 0
                    ? 'power'
                    : 'idle'
                  : rollStage === 'highlighting' && evaluatedDice[activeDieIdx]
                  ? evaluatedDice[activeDieIdx].outcome === 'hit'
                    ? 'hit'
                    : evaluatedDice[activeDieIdx].outcome === 'retreat'
                    ? 'power'
                    : 'idle'
                  : 'idle'
              }
              effectKey={`${fullRollAnimKey}_${rollStage}_${activeDieIdx}`}
              floatingText={
                rollStage === 'done'
                  ? state.lastRoll.eliminated
                    ? '💀 ELIMINATED!'
                    : state.lastRoll.hits > 0
                    ? `💥 ${state.lastRoll.hits} HIT${state.lastRoll.hits > 1 ? 'S' : ''}!`
                    : state.lastRoll.retreats > 0
                    ? `↩ ${state.lastRoll.retreats} RETREAT`
                    : 'NO HITS'
                  : null
              }
              style={{
                ...panelStyle,
                borderColor:
                  rollStage === 'highlighting' && evaluatedDice[activeDieIdx]
                    ? evaluatedDice[activeDieIdx].outcome === 'hit'
                      ? '#fb7185'
                      : evaluatedDice[activeDieIdx].outcome === 'retreat'
                      ? '#c084fc'
                      : 'rgba(148,163,184,0.45)'
                    : state.lastRoll.hits > 0
                    ? 'rgba(251, 113, 133, 0.65)'
                    : 'rgba(125, 211, 252, 0.42)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#94a3b8', marginBottom: 8, gap: 6, flexWrap: 'wrap' }}>
                <div>
                  <strong style={{ color: '#fde68a' }}>COMBAT DICE</strong>
                  <span>
                    {' · '}
                    {state.lastRoll.attackerName} → {state.lastRoll.targetName}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  {rollStage === 'rolling' || rollStage === 'highlighting' ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '1px 7px', fontSize: 10 }}
                      onClick={() => {
                        setRollStage('done');
                        setActiveDieIdx(evaluatedDice.length - 1);
                      }}
                    >
                      Skip
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '1px 7px', fontSize: 10 }}
                      onClick={() => setRollReplayNonce((n) => n + 1)}
                    >
                      <RotateCcw size={10} /> Replay
                    </button>
                  )}
                  <button
                    type="button"
                    className="hoth-help-mini-btn"
                    onClick={() => setDiceDismissedKey(currentRollSig)}
                    aria-label="Dismiss combat dice"
                  >
                    <X size={11} />
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-start', paddingTop: 3, paddingBottom: 3 }}>
                {evaluatedDice.map((die, index) => {
                  const isEvaluated =
                    rollStage === 'done' ||
                    (rollStage === 'highlighting' && index <= activeDieIdx);
                  const isSpotlight =
                    rollStage === 'highlighting' && index === activeDieIdx;
                  const isDimmed =
                    (rollStage === 'highlighting' && index > activeDieIdx) ||
                    (rollStage === 'done' && die.outcome === 'miss');

                  return (
                    <RollingCustomDie<DieFace>
                      key={`${fullRollAnimKey}_${index}`}
                      value={die.face}
                      allFaces={ALL_HOTH_DIE_FACES}
                      faceImages={HOTH_DIE_FACE_IMG}
                      rollKey={fullRollAnimKey}
                      durationMs={660}
                      delayMs={index * 85}
                      size={44}
                      outcome={isEvaluated ? die.outcome : 'pending'}
                      outcomeLabel={isEvaluated ? die.badge : null}
                      spotlight={isSpotlight}
                      dimmed={isDimmed}
                      title={`${die.faceTitle}: ${die.explanation}`}
                    />
                  );
                })}
              </div>

              <div
                style={{
                  marginTop: 7,
                  padding: '6px 9px',
                  borderRadius: 8,
                  background: 'rgba(7, 14, 24, 0.86)',
                  border: `1px solid ${
                    rollStage === 'highlighting' && evaluatedDice[activeDieIdx]
                      ? evaluatedDice[activeDieIdx].outcome === 'hit'
                        ? 'rgba(251, 113, 133, 0.7)'
                        : evaluatedDice[activeDieIdx].outcome === 'retreat'
                        ? 'rgba(192, 132, 252, 0.7)'
                        : 'rgba(148, 163, 184, 0.35)'
                      : 'rgba(125, 211, 252, 0.25)'
                  }`,
                  fontSize: 11.5,
                  color: '#f8fafc',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                {rollStage === 'rolling' ? (
                  <span style={{ color: '#fde68a', fontWeight: 700 }}>
                    Rolling {evaluatedDice.length} combat {evaluatedDice.length === 1 ? 'die' : 'dice'}…
                  </span>
                ) : rollStage === 'highlighting' && evaluatedDice[activeDieIdx] ? (
                  <div>
                    <strong
                      style={{
                        color:
                          evaluatedDice[activeDieIdx].outcome === 'hit'
                            ? '#fb7185'
                            : evaluatedDice[activeDieIdx].outcome === 'retreat'
                            ? '#d8b4fe'
                            : '#94a3b8',
                        marginRight: 6,
                      }}
                    >
                      Die {activeDieIdx + 1}/{evaluatedDice.length} ({evaluatedDice[activeDieIdx].faceTitle}):
                    </strong>
                    <span>{evaluatedDice[activeDieIdx].explanation}</span>
                  </div>
                ) : (
                  <strong
                    style={{
                      color: state.lastRoll.eliminated
                        ? '#fb7185'
                        : state.lastRoll.hits > 0
                        ? '#fda4af'
                        : '#cbd5e1',
                    }}
                  >
                    {state.lastRoll.eliminated
                      ? `${state.lastRoll.targetName} ELIMINATED!`
                      : `Result: ${state.lastRoll.hits} Hit${state.lastRoll.hits === 1 ? '' : 's'}${
                          state.lastRoll.retreats > 0
                            ? ` • ${state.lastRoll.retreats} Retreat${state.lastRoll.retreats === 1 ? '' : 's'}`
                            : ''
                        }`}
                  </strong>
                )}
              </div>
            </AnimatedBattleTarget>
          </aside>
        )}

        {/* FLOATING FANNED COMMAND CARD HAND OVER THE FULL-SCREEN BOARD */}
        <HothHandDock
          dockSide={dockSide}
          dockOwner={dockOwner}
          acting={acting}
          viewerPlayer={viewerPlayer}
          isHandExpanded={isHandExpanded}
          isPickDiscardMode={isPickDiscardMode}
          dockCards={dockCards}
          dockDeckCount={dockDeckCount}
          dockDiscard={dockDiscard}
          topDiscardUid={topDiscardUid}
          dockStatusLabel={dockStatusLabel}
          dockStatusTone={dockStatusTone}
          covered={covered}
          revealKey={revealKey}
          dockFanItems={dockFanItems}
          hoveredCard={hoveredCard}
          setupAnim={setupAnim}
          onSetHandOpenOverride={setHandOpenOverride}
          onSetRevealedKey={setRevealedKey}
          onSetHoveredCard={setHoveredCard}
          onSetZoomCard={setZoomCard}
          onOpenDiscardModal={() => setShowDiscardModal(true)}
        />
      </main>
      </>
      )}

      <HothModals
        state={state}
        dockOwnerName={dockOwner.name}
        dockSide={dockSide}
        dockDiscard={dockDiscard}
        covered={covered}
        showDiscardModal={showDiscardModal}
        zoomCard={zoomCard}
        showBattleClashCutscene={showBattleClashCutscene}
        hothClashData={hothClashData}
        clashPeekBoard={clashPeekBoard}
        evaluatedDice={evaluatedDice}
        rollStage={rollStage}
        activeDieIdx={activeDieIdx}
        fullRollAnimKey={fullRollAnimKey}
        showHotkeys={showHotkeys}
        hotkeys={isTv ? HOTH_TV_HOTKEYS : HOTH_HOTKEYS}
        showHelp={showHelp}
        helpTab={helpTab}
        renderCommandCardTile={renderCommandCardTile}
        onCloseDiscardModal={() => setShowDiscardModal(false)}
        onSetZoomCard={setZoomCard}
        onToggleClashPeek={() => setClashPeekBoard((v) => !v)}
        onDisableCutscenes={() => setCutscenesEnabled(false)}
        onCloseBattleClash={() => {
          setClashDismissedSig(currentRollSig);
          setClashPeekBoard(false);
          setRollStage('done');
          setActiveDieIdx(evaluatedDice.length - 1);
        }}
        onCloseHotkeys={() => setShowHotkeys(false)}
        onCloseHelp={() => setShowHelp(false)}
        onSetHelpTab={setHelpTab}
      />

      {sharedBoard && !isTv && controlled === null && (
        <HothSeatClaim
          state={state}
          seatOwners={seatOwners}
          error={errorMsg}
          onClaim={(playerId, force) => void lan.claimSeat(playerId, force)}
          onLeave={handleLeave}
        />
      )}
    </div>
  );
};
