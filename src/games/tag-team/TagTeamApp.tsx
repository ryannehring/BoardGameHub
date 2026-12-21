import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowLeftRight,
  Award,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Crown,
  Dices,
  Eye,
  EyeOff,
  FastForward,
  Info,
  Keyboard,
  Link2,
  Lock,
  LogOut,
  Play,
  Plus,
  Radio,
  RotateCcw,
  ScrollText,
  Shuffle,
  Skull,
  Sparkles,
  Swords,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { copyTextToClipboard } from '../../hub/clipboard';
import { buildRoomInviteUrl } from '../../hub/lanNetwork';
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
import { CardHandFan } from '../../hub/CardHandFan';
import {
  HotkeysGuideModal,
  type HotkeySpec,
} from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import { generateCryptoSeed, resolveGameSeed, shuffleArray } from '../../hub/random';
import { SeedInputRow } from '../../hub/SeedControls';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import { TT_CUTOUT_ASSETS } from './ttCutoutAssets';
import {
  AnimatedActionCard,
  AnimatedBattleTarget,
  BATTLE_ACTION_THEME,
  BattleProjectileLane,
  BattleStepBanner,
  CardAnimState,
  renderActionIcon,
  TargetVfxState,
  useBattleStepPlayer,
} from '../../hub/animations';
import {
  ALL_FIGHT_CARDS,
  DRAGON_MAX_SCALES,
  FIGHTERS,
  getRosterList,
  isArthursLegacyFighter,
} from './fighters';
import { FightCardView } from './FightCardView';
import { legalTreeMoves, MERLIN_TREE, TREE_BRANCH_LABEL, TREE_NODES, describeTreeActions } from './merlinTree';
import { TagTeamHelpCard, TagTeamInspectTarget } from './TagTeamHelpCard';
import {
  chooseKnowledgeMove,
  commitBuildChoice,
  createTagTeamGame,
  enterBuildPhase,
  getAutoFightStatus,
  greenKnightTempPower,
  isFightRoundFinished,
  percevalCardsPlayed,
  resolveNextClash,
  swapStartingOrder,
  toggleAutoFightReady,
} from './tagTeamEngine';
import {
  ClashStep,
  DeckSlot,
  FighterId,
  FighterRuntimeState,
  TagTeamConfig,
  TagTeamPlayerState,
  TagTeamState,
} from './types';
import './tagTeamTheme.css';

interface TagTeamAppProps {
  initialRoomCode: string | null;
  onBackHome: () => void;
}

const OFFICIAL_FIRST_P1: [FighterId, FighterId] = ['joan', 'ching-shih'];
const OFFICIAL_FIRST_P2: [FighterId, FighterId] = ['bodvar', 'wong-fei-hung'];

const TAG_TEAM_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Preparing Fighting Ring Arena…', delayMs: 0 },
  { id: 'fighters', label: 'Entering Tag Team Fighters…', delayMs: 320 },
  { id: 'decks', label: 'Dealing Starting Fight Decks…', delayMs: 920 },
  { id: 'stage', label: 'Ready for Round 1 Clash!', delayMs: 1480 },
];

function isFighterKnockedOut(f: FighterRuntimeState, shownHp: number): boolean {
  if (f.aflameTokens >= 5) return true;
  // Excalibur is never KO'd: it Breaks instead (Arthur's Legacy).
  if (f.fighterId === 'excalibur') return false;
  if (f.fighterId === 'the-fey-folk' && f.feySprites) {
    return f.feySprites[0] <= 0 && f.feySprites[1] <= 0 && f.feySprites[2] <= 0;
  }
  return shownHp <= 0;
}

const TAG_TEAM_HOTKEYS: HotkeySpec[] = [
  { keys: ['Space', 'Enter'], label: 'Resolve next Fighter Clash / Enter Build Step' },
  { keys: ['1', '–', '3'], label: 'Select Build card option (during Build Step)' },
  { keys: ['1', '–', '3'], label: 'Choose where Merlin’s Tree marker moves (Arthur’s Legacy)' },
  { keys: ['A'], label: 'Toggle Auto-Fight playback' },
  { keys: ['P'], label: 'Peek Board during Fighter Clash cutscene' },
  { keys: ['L'], label: 'Toggle Combat Log drawer' },
  { keys: ['G'], label: 'Open Rules & Icon Legend' },
  { keys: ['C'], label: 'Toggle Combat Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals, drawers, or clear Build selection' },
];

export const TagTeamApp: React.FC<TagTeamAppProps> = ({
  initialRoomCode,
  onBackHome,
}) => {
  const clientIdRef = useRef<string>(getClientId());
  const clientId = clientIdRef.current;

  const [state, setState] = useState<TagTeamState | null>(null);
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);
  const [lanRoomId, setLanRoomId] = useState<string | null>(null);
  const [lanPhase, setLanPhase] = useState<'lobby' | 'playing' | null>(null);
  const [lobbyState, setLobbyState] = useState<LobbyState | null>(null);
  const [seatOwners, setSeatOwners] = useState<Record<string, string>>({});
  const [lanConnected, setLanConnected] = useState<boolean>(false);
  const [lanClientsCount, setLanClientsCount] = useState<number>(1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [linkCopyState, setLinkCopyState] = useState<'copied' | 'failed' | null>(null);

  // Setup state — defaults to Official First Game (Joan & Ching Shih vs Bodvar & Wong Fei-Hung)
  const [setupMode, setSetupMode] = useState<'lan' | 'ai' | 'local'>('lan');
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);
  const [myName, setMyName] = useState('Player 1');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode || 'ARENA');
  const [p1Name, setP1Name] = useState('Player 1');
  const [p2Name, setP2Name] = useState('Player 2');
  const [p1Team, setP1Team] = useState<[FighterId, FighterId]>(OFFICIAL_FIRST_P1);
  const [p2Team, setP2Team] = useState<[FighterId, FighterId]>(OFFICIAL_FIRST_P2);
  const [draftingSide, setDraftingSide] = useState<0 | 1>(0);
  const [seedInput, setSeedInput] = useState('');
  // Opt-in: Tag Team: Arthur's Legacy expansion (6 extra Fighters).
  const [alEnabled, setAlEnabled] = useState(false);

  // Build! step selection (use index into buildOptions so duplicate cards work cleanly!)
  const [selectedBuildOptIdx, setSelectedBuildOptIdx] = useState<number | null>(
    null
  );
  const [selectedInsertIndex, setSelectedInsertIndex] = useState<number | null>(
    null
  );
  const [hotSeatRevealedIndex, setHotSeatRevealedIndex] = useState<0 | 1 | null>(
    null
  );
  const [inspectTarget, setInspectTarget] =
    useState<TagTeamInspectTarget | null>(null);
  const [showLogDrawer, setShowLogDrawer] = useState(false);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('tag-team');
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [popupDismissedRound, setPopupDismissedRound] = useState<number | null>(null);
  const [clashPeek, setClashPeek] = useState(false);
  // Phone / touch layout switches (wording without keyboard or hover, phone-only helpers).
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();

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
    (payload: RoomSyncPayload<TagTeamState>) => {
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
  } = useRoomMoves<TagTeamState>(
    lanRoomId,
    'tag-team',
    clientId,
    showRoomSnapshot,
    setErrorMsg,
    setState
  );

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

  useEffect(() => {
    if (!initialRoomCode) return;
    let alive = true;
    fetchRoomState<TagTeamState>(initialRoomCode).then(async (existing) => {
      if (!alive || !existing || existing.gameType !== 'tag-team') return;
      if (existing.phase === 'lobby') {
        const res = await joinLanLobby<TagTeamState>(initialRoomCode, clientId);
        if (alive && res.data) {
          setLanRoomId(res.data.roomId);
          setUrlParams('tag-team', res.data.roomId);
          enterRoom(res.data);
        }
      } else if (existing.phase === 'playing' && existing.state) {
        setLanRoomId(existing.roomId);
        setUrlParams('tag-team', existing.roomId);
        enterRoom(existing);
      }
    });
    return () => {
      alive = false;
    };
  }, [initialRoomCode, clientId, enterRoom]);

  useEffect(() => {
    if (!lanRoomId || !roomInstanceId) {
      setLanConnected(false);
      setLanClientsCount(1);
      return;
    }
    return subscribeToRoom<TagTeamState>(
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

  useEffect(() => {
    setSelectedBuildOptIdx(null);
    setSelectedInsertIndex(null);
    setHotSeatRevealedIndex(null);
    if (state?.phase === 'fight') {
      setPopupDismissedRound(null);
      setClashPeek(false);
    }
  }, [state?.round, state?.phase]);

  // Step-by-step animated clash player (powered by reusable Hub animations!)
  const activeClash = useMemo(() => {
    if (!state?.lastClash) return null;
    if (state.phase === 'fight' && state.lastClash.round === state.round) {
      return state.lastClash;
    }
    if (state.phase === 'game_over' && state.lastClash.round === state.round) {
      return state.lastClash;
    }
    return null;
  }, [state]);

  const clashSequenceKey = useMemo(() => {
    if (!activeClash || !state) return null;
    return `${activeClash.round}_${activeClash.turnNumber}_${activeClash.p1CardId}_${activeClash.p2CardId}_${state.roundClashes.length}`;
  }, [activeClash, state]);

  const clashSteps = useMemo<ClashStep[]>(() => {
    if (!activeClash) return [];
    if (activeClash.steps && activeClash.steps.length > 0) {
      return activeClash.steps;
    }
    return activeClash.notes.map((n, i) => ({
      id: `fallback_${activeClash.round}_${activeClash.turnNumber}_${i}`,
      kind: 'special',
      actorSide: 'both',
      targetSide: 'both',
      label: n,
    }));
  }, [activeClash]);

  const clashPlayer = useBattleStepPlayer<ClashStep>({
    sequenceKey: clashSequenceKey,
    steps: clashSteps,
    initialSpeed: 1,
  });

  const autoFightStatus = useMemo(
    () => (state ? getAutoFightStatus(state) : null),
    [state]
  );
  const autoFightAgreed = Boolean(autoFightStatus?.agreed);

  // Merlin's Gain Ancient Knowledge fork (Arthur's Legacy): only his player chooses.
  const pendingKnowledge = state?.pendingKnowledge ?? null;
  const knowledgeChooser: 0 | 1 | null =
    pendingKnowledge &&
    state &&
    (lanRoomId
      ? controlledPlayerIndex === pendingKnowledge.side
      : !state.players[pendingKnowledge.side].isAi)
      ? pendingKnowledge.side
      : null;
  const knowledgeOpen = knowledgeChooser !== null && !clashPlayer.isPlaying;
  const [knowledgePeek, setKnowledgePeek] = useState(false);
  const knowledgeOptions = useMemo(() => {
    if (!state || !pendingKnowledge) return [] as string[];
    const m = state.players[pendingKnowledge.side].fighters[pendingKnowledge.fighterIdx];
    return legalTreeMoves(m.treeMarkers ?? [], m.treeActive ?? null);
  }, [state, pendingKnowledge]);
  const pickKnowledge = useCallback(
    (nodeId: string) => {
      if (knowledgeChooser === null) return;
      const side = knowledgeChooser;
      setKnowledgePeek(false);
      mutateShared((s) => chooseKnowledgeMove(s, side, nodeId));
    },
    [knowledgeChooser, mutateShared]
  );

  const needsSeatClaim = Boolean(
    lanRoomId && lanPhase === 'playing' && controlledPlayerIndex === null
  );

  // Pop-out Fight Arena modal: opens when Fight Cutscenes are ON and either a clash is active or Auto-Fight consensus is active!
  const showFightPopup = Boolean(
    cutscenesEnabled &&
      state &&
      !needsSeatClaim &&
      (state.phase === 'fight' ||
        (state.phase === 'game_over' && clashPlayer.isPlaying)) &&
      popupDismissedRound !== state.round &&
      !knowledgeOpen &&
      (Boolean(activeClash) || autoFightAgreed)
  );

  useEffect(() => {
    if (!cutscenesEnabled && clashPlayer.isPlaying) {
      clashPlayer.skipToEnd();
    }
  }, [cutscenesEnabled, clashPlayer]);

  // Progressive visual HP & Power preview while stepping through a clash's actions
  const visualStats = useMemo(() => {
    if (
      !state ||
      !activeClash ||
      !clashPlayer.isPlaying ||
      !activeClash.preHp ||
      !activeClash.prePower
    ) {
      return null;
    }
    const hp: [[number, number], [number, number]] = [
      [activeClash.preHp[0][0], activeClash.preHp[0][1]],
      [activeClash.preHp[1][0], activeClash.preHp[1][1]],
    ];
    const power: [[number, number], [number, number]] = [
      [activeClash.prePower[0][0], activeClash.prePower[0][1]],
      [activeClash.prePower[1][0], activeClash.prePower[1][1]],
    ];
    for (let i = 0; i <= clashPlayer.activeIndex && i < clashSteps.length; i++) {
      const st = clashSteps[i];
      if (st.hpChange) {
        const { side, fighterIdx, delta } = st.hpChange;
        const maxHp = state.players[side].fighters[fighterIdx].maxHp;
        hp[side][fighterIdx] = Math.max(
          0,
          Math.min(maxHp, hp[side][fighterIdx] + delta)
        );
      }
      if (st.powerChange) {
        const { side, fighterIdx, delta } = st.powerChange;
        power[side][fighterIdx] = Math.max(0, power[side][fighterIdx] + delta);
      }
    }
    return { hp, power };
  }, [
    state,
    activeClash,
    clashPlayer.isPlaying,
    clashPlayer.activeIndex,
    clashSteps,
  ]);

  // Staged tabletop setup animation: board -> fighters -> decks -> stage
  const setupAnim = useSetupChoreography({
    matchKey: state ? `${state.seed}-${setupRunSeq}` : null,
    waves: TAG_TEAM_SETUP_WAVES,
    enabled: Boolean(
      state &&
        state.round === 1 &&
        state.fightTurnIndex === 0 &&
        state.phase !== 'game_over'
    ),
    settleDurationMs: 560,
  });

  // Multiplayer-aware Auto-Fight driver: runs automatically once ALL non-AI players have Auto-Fight toggled ON!
  // In LAN rooms, only Player 0 drives clash ticks so clients never double-dispatch.
  useEffect(() => {
    if (!autoFightAgreed || !state || setupAnim.isAnimating) return;
    if (
      state.phase !== 'fight' ||
      state.pendingKnowledge ||
      state.winnerIndex !== null ||
      isFightRoundFinished(state)
    ) {
      return;
    }
    if (lanRoomId && controlledPlayerIndex !== 0) return;
    if (clashPlayer.isPlaying) return;

    const pauseBetweenTurnsMs =
      state.fightTurnIndex === 0
        ? 340
        : Math.max(280, Math.round(620 / clashPlayer.speed));

    const t = setTimeout(() => {
      mutateShared((s) => resolveNextClash(s));
    }, pauseBetweenTurnsMs);
    return () => clearTimeout(t);
  }, [
    autoFightAgreed,
    state,
    lanRoomId,
    controlledPlayerIndex,
    mutateShared,
    clashPlayer.isPlaying,
    clashPlayer.speed,
    setupAnim.isAnimating,
  ]);

  const handleToggleAutoFightForSeat = useCallback(
    (seatIdx: 0 | 1) => {
      if (!state || state.winnerIndex !== null) return;
      if (state.players[seatIdx].isAi) return;
      setPopupDismissedRound(null);
      mutateShared((s) => toggleAutoFightReady(s, seatIdx));
    },
    [state, mutateShared]
  );

  // Global keyboard shortcuts: Escape/Space skips setup animation; Escape closes modals/drawers/selections; Space/Enter advances clash; P peeks board; A toggles Auto-Fight
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (setupAnim.isAnimating && (e.key === 'Escape' || e.key === ' ')) {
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
        return;
      }

      if (e.key === 'Escape') {
        if (inspectTarget) {
          e.preventDefault();
          setInspectTarget(null);
          return;
        }
        if (knowledgeOpen && knowledgePeek) {
          e.preventDefault();
          setKnowledgePeek(false);
          return;
        }
        if (showFightPopup && clashPeek) {
          e.preventDefault();
          setClashPeek(false);
          return;
        }
        if (showFightPopup && state) {
          e.preventDefault();
          setPopupDismissedRound(state.round);
          return;
        }
        if (showLogDrawer) {
          e.preventDefault();
          setShowLogDrawer(false);
          return;
        }
        if (selectedInsertIndex !== null) {
          e.preventDefault();
          setSelectedInsertIndex(null);
          return;
        }
        if (selectedBuildOptIdx !== null) {
          e.preventDefault();
          setSelectedBuildOptIdx(null);
          return;
        }
        return;
      }

      if (isTypingInInput(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (showHotkeys) return;

      const k = e.key.toLowerCase();
      if (knowledgeOpen && !inspectTarget) {
        if (k === 'p') {
          e.preventDefault();
          setKnowledgePeek((v) => !v);
          return;
        }
        const n = Number(e.key);
        if (!knowledgePeek && Number.isInteger(n) && n >= 1 && n <= knowledgeOptions.length) {
          e.preventDefault();
          pickKnowledge(knowledgeOptions[n - 1]);
          return;
        }
      }
      if (k === 'p' && showFightPopup) {
        e.preventDefault();
        setClashPeek((v) => !v);
        return;
      }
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
      if (k === 'l' && state && !showFightPopup) {
        e.preventDefault();
        setShowLogDrawer((v) => !v);
        return;
      }
      if (k === 'g' && state && !showFightPopup) {
        e.preventDefault();
        setInspectTarget((cur) => (cur ? null : { kind: 'guide', initialTab: 'rules' }));
        return;
      }
      if (k === 'a' && state && !needsSeatClaim && state.winnerIndex === null) {
        const seat: 0 | 1 =
          lanRoomId && controlledPlayerIndex !== null
            ? controlledPlayerIndex
            : !state.players[0].isAi
            ? 0
            : 1;
        if (!state.players[seat].isAi) {
          e.preventDefault();
          handleToggleAutoFightForSeat(seat);
        }
        return;
      }
      if (/^[1-3]$/.test(k) && state && state.phase === 'build' && !inspectTarget) {
        const idx = Number(k) - 1;
        setSelectedBuildOptIdx((cur) => (cur === idx ? null : idx));
        return;
      }

      if (
        (e.key === ' ' || e.key === 'Enter') &&
        !inspectTarget &&
        !showLogDrawer &&
        state &&
        !needsSeatClaim &&
        state.phase === 'fight'
      ) {
        const tag = (document.activeElement?.tagName || '').toUpperCase();
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          tag === 'BUTTON' ||
          tag === 'A' ||
          tag === 'SUMMARY'
        ) {
          return;
        }
        e.preventDefault();
        setPopupDismissedRound(null);
        setClashPeek(false);
        if (!isFightRoundFinished(state)) {
          if (clashPlayer.isPlaying) clashPlayer.skipToEnd();
          mutateShared((s) => resolveNextClash(s));
        } else if (!clashPlayer.isPlaying) {
          mutateShared((s) => enterBuildPhase(s));
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    inspectTarget,
    showLogDrawer,
    selectedInsertIndex,
    selectedBuildOptIdx,
    state,
    lanRoomId,
    controlledPlayerIndex,
    needsSeatClaim,
    clashPlayer,
    showFightPopup,
    clashPeek,
    showHotkeys,
    knowledgeOpen,
    knowledgePeek,
    knowledgeOptions,
    pickKnowledge,
    toggleCutscenes,
    handleToggleAutoFightForSeat,
    mutateShared,
    setupAnim.isAnimating,
    setupAnim.skip,
  ]);

  // === LOBBY & SETUP HANDLERS ===
  const handleCreateLobby = async () => {
    setErrorMsg(null);
    const code = sanitizeRoomCode(roomCodeInput);
    const res = await createLanLobby<TagTeamState>(
      code,
      clientId,
      myName.trim() || 'Player 1',
      false,
      'tag-team',
      undefined,
      undefined,
      { seed: resolveGameSeed(seedInput) }
    );
    if (res.error || !res.data) {
      setErrorMsg(res.error || 'Could not create Tag Team lobby');
      return;
    }

    setLanRoomId(code);
    setUrlParams('tag-team', code);
    enterRoom(res.data);
  };

  const handleJoinRoom = async (roomId: string) => {
    setErrorMsg(null);
    const code = sanitizeRoomCode(roomId);
    const existing = await fetchRoomState<TagTeamState>(code);
    if (!existing) {
      setErrorMsg('Room not found.');
      return;
    }
    if (existing.gameType !== 'tag-team') {
      setErrorMsg('That room is for a different game. Choose it from the hub.');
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

      setLanRoomId(code);
      setUrlParams('tag-team', code);
      enterRoom(res.data);
    } else {
      setLanRoomId(code);
      setUrlParams('tag-team', code);
      enterRoom(existing);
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
    } else if (me.fighterIds.length >= 2) {
      nextFighters = [me.fighterIds[1], fid];
    } else {
      nextFighters = [...me.fighterIds, fid];
    }

    const res = await updateLobbyMember<TagTeamState>(lanRoomId, clientId, {
      fighterIds: nextFighters,
      ready: false,
    });
    if (res.error) setErrorMsg(res.error);
    else if (res.data) {
      applyRoomSnapshot(res.data);
    }
  };

  const handleSwapLobbyOrder = async () => {
    if (!lanRoomId || !lobbyState) return;
    const me = lobbyState.members.find((m) => m.clientId === clientId);
    if (!me || me.fighterIds.length !== 2) return;
    setErrorMsg(null);
    const res = await updateLobbyMember<TagTeamState>(lanRoomId, clientId, {
      fighterIds: [me.fighterIds[1], me.fighterIds[0]],
      ready: false,
    });
    if (res.error) setErrorMsg(res.error);
    else if (res.data) {
      applyRoomSnapshot(res.data);
    }
  };

  const handleUpdateLobbyMe = async (patch: { name?: string; ready?: boolean }) => {
    if (!lanRoomId) return;
    setErrorMsg(null);
    const res = await updateLobbyMember<TagTeamState>(lanRoomId, clientId, patch);
    if (res.error) setErrorMsg(res.error);
    else if (res.data) {
      applyRoomSnapshot(res.data);
    }
  };

  const lobbyAl = lobbyState?.settings?.arthursLegacy === true;

  const handleToggleLobbyAl = async () => {
    if (!lanRoomId || !lobbyState || lobbyState.hostClientId !== clientId) return;
    setErrorMsg(null);
    const res = await updateLobbySettings<TagTeamState>(lanRoomId, clientId, undefined, undefined, {
      arthursLegacy: !lobbyAl,
    });
    if (res.error) setErrorMsg(res.error);
    else if (res.data) applyRoomSnapshot(res.data);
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
          fighterIds: [
            m0.fighterIds[0] as FighterId,
            m0.fighterIds[1] as FighterId,
          ],
        },
        {
          name: m1.name.trim() || 'Player 2',
          fighterIds: [
            m1.fighterIds[0] as FighterId,
            m1.fighterIds[1] as FighterId,
          ],
        },
      ],
      seed:
        typeof lobbyState.settings?.seed === 'number' &&
        Number.isFinite(lobbyState.settings.seed)
          ? lobbyState.settings.seed
          : resolveGameSeed(seedInput),
      ...(lobbyAl ? { arthursLegacy: true } : {}),
    };
    if (!lobbyAl && [...m0.fighterIds, ...m1.fighterIds].some((id) => isArthursLegacyFighter(id as FighterId))) {
      setErrorMsg('Arthur’s Legacy is off: pick Fighters from the base box, or turn the expansion back on.');
      return;
    }

    const fresh = createTagTeamGame(cfg);
    const owners: Record<string, string> = {
      p_1: m0.clientId,
      p_2: m1.clientId,
    };

    const res = await startLanLobbyGame(lanRoomId, clientId, fresh, owners);
    if (res.error) setErrorMsg(res.error);
    else if (res.data) {
      setSetupRunSeq((n) => n + 1);
      applyRoomSnapshot(res.data);
    }
  };

  const handleLeaveOrReset = async () => {
    setPopupDismissedRound(null);
    setClashPeek(false);
    setShowLogDrawer(false);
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
      seed: generateCryptoSeed(),
      ...(state.arthursLegacy ? { arthursLegacy: true } : {}),
    };
    setSetupRunSeq((n) => n + 1);
    mutateShared(() => createTagTeamGame(cfg));
  };

  const handleCopyLink = async () => {
    const ok = await copyTextToClipboard(buildRoomInviteUrl());
    setLinkCopyState(ok ? 'copied' : 'failed');
    setTimeout(() => setLinkCopyState(null), 2200);
  };

  const toggleLocalTeamPick = (side: 0 | 1, fid: FighterId) => {
    const otherTeam = side === 0 ? p2Team : p1Team;
    if (otherTeam.includes(fid)) return;
    const setter = side === 0 ? setP1Team : setP2Team;
    setter((prev) => {
      if (prev[0] === fid) return prev;
      if (prev[1] === fid) return [prev[1], prev[0]];
      return [prev[1], fid];
    });
  };

  const swapLocalTeamOrder = (side: 0 | 1) => {
    const setter = side === 0 ? setP1Team : setP2Team;
    setter((prev) => [prev[1], prev[0]]);
  };

  const toggleLocalAl = () => {
    if (alEnabled) {
      // Turning the expansion off: drop any expansion Fighters from both teams.
      if ([...p1Team, ...p2Team].some((id) => isArthursLegacyFighter(id))) {
        setP1Team(OFFICIAL_FIRST_P1);
        setP2Team(OFFICIAL_FIRST_P2);
      }
    }
    setAlEnabled(!alEnabled);
  };

  const applyOfficialFirstGame = () => {
    setP1Team(OFFICIAL_FIRST_P1);
    setP2Team(OFFICIAL_FIRST_P2);
  };

  const applyRandomizeTeams = () => {
    const pool = shuffleArray(getRosterList(alEnabled).map((f) => f.id));
    setP1Team([pool[0], pool[1]]);
    setP2Team([pool[2], pool[3]]);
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
      seed: resolveGameSeed(seedInput),
      ...(alEnabled ? { arthursLegacy: true } : {}),
    };
    setLanRoomId(null);
    setLanPhase(null);
    setSetupRunSeq((n) => n + 1);
    setState(createTagTeamGame(cfg));
  };

  // === VIEW 1: LAN FIGHTER SELECT LOBBY ===
  if (lanRoomId && lanPhase === 'lobby' && lobbyState) {
    const me = lobbyState.members.find((m) => m.clientId === clientId) ?? null;
    const isHost = lobbyState.hostClientId === clientId;
    const bothReadyToStart =
      lobbyState.members.length === 2 &&
      lobbyState.members.every((m) => m.fighterIds.length === 2);

    return (
      <div className="tt-setup-shell">
        <div className="tt-setup-inner">
          <div className="tt-setup-hero">
            <div>
              <h1 className="font-display">TAG TEAM — LAN FIGHTER DRAFT</h1>
              <p>
                Draft <strong>2 unique Fighters</strong> from the {lobbyAl ? '18' : '12'}-fighter roster. Build! Step selections remain secret on each screen.
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="tt-round-chip">
                <Wifi size={13} color="#34d399" /> ROOM {lanRoomId} ({lobbyState.members.length}/2 • {lanClientsCount} online)
              </span>
              <button
                type="button"
                className="btn btn-accent btn-sm"
                onClick={handleCopyLink}
              >
                {linkCopyState === 'copied' ? <Check size={13} /> : <Link2 size={13} />}
                {linkCopyState === 'copied' ? 'Copied!' : linkCopyState === 'failed' ? 'Copy failed' : 'Copy Invite Link'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setInspectTarget({ kind: 'guide', initialTab: 'rules' })}
              >
                <BookOpen size={13} /> Rules
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleLeaveOrReset}
              >
                <LogOut size={13} /> Leave
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              style={{
                padding: '9px 12px',
                borderRadius: 9,
                background: 'rgba(220,38,38,0.22)',
                border: '1px solid #f87171',
                color: '#fecaca',
                fontSize: 12.5,
              }}
            >
              {errorMsg}
            </div>
          )}

          {/* 2 Player Lobby Slots */}
          <div className="tt-matchup-bar">
            {[0, 1].map((slot) => {
              const m = lobbyState.members[slot];
              const node = !m ? (
                <div
                  key={slot}
                  className="tt-matchup-side"
                  style={{ borderStyle: 'dashed', textAlign: 'center', cursor: 'default', justifyContent: 'center' }}
                >
                  <span style={{ fontSize: 13, color: 'var(--tt-text-muted)' }}>
                    Waiting for Player {slot + 1} to join Room <strong>{lanRoomId}</strong>...
                  </span>
                </div>
              ) : (
                (() => {
                  const isMe = m.clientId === clientId;
                  return (
                    <div
                      key={m.clientId}
                      className={`tt-matchup-side${isMe ? ' is-drafting' : ''}`}
                      style={{ cursor: 'default' }}
                    >
                      <div className="tt-matchup-side-head">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flex: 1 }}>
                          {isMe ? (
                            <input
                              className="setup-input"
                              style={{ padding: '4px 8px', fontWeight: 700, maxWidth: 190 }}
                              value={m.name}
                              onChange={(e) => handleUpdateLobbyMe({ name: e.target.value })}
                            />
                          ) : (
                            <strong style={{ fontSize: 14 }}>{m.name}</strong>
                          )}
                          {m.clientId === lobbyState.hostClientId && (
                            <Crown size={14} color="#facc15" />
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
                          <span
                            className={`tt-build-status ${m.ready ? 'is-done' : 'is-drafting'}`}
                          >
                            {m.ready ? 'Ready ✓' : `${m.fighterIds.length}/2`}
                          </span>
                        )}
                      </div>
                      <div className="tt-matchup-slots">
                        {m.fighterIds.length === 0 ? (
                          <span style={{ fontSize: 12, color: 'var(--tt-text-muted)' }}>
                            Select 2 Fighters below...
                          </span>
                        ) : (
                          m.fighterIds.map((fid, fIdx) => {
                            const f = FIGHTERS[fid as FighterId];
                            if (!f) return null;
                            return (
                              <React.Fragment key={fid}>
                                {fIdx === 1 && isMe && (
                                  <button
                                    type="button"
                                    className="tt-swap-order-btn"
                                    title="Swap Lead (#1) and Partner (#2) starting order"
                                    aria-label="Swap fighter order"
                                    onClick={handleSwapLobbyOrder}
                                  >
                                    <ArrowLeftRight size={13} />
                                    <span>Swap</span>
                                  </button>
                                )}
                                <span
                                  className={`tt-picked-chip${fIdx === 0 ? ' is-lead' : ''}`}
                                  style={{ '--tt-fighter-color': f.color } as React.CSSProperties}
                                  title={
                                    fIdx === 0
                                      ? 'Starting Card #1 (opens Turn 1)'
                                      : 'Starting Card #2 (opens Turn 2)'
                                  }
                                >
                                  <span className="tt-slot-order-badge">
                                    {fIdx === 0 ? '1st' : '2nd'}
                                  </span>
                                  <img src={f.portraitUrl} alt={f.name} />
                                  {f.name}
                                </span>
                              </React.Fragment>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })()
              );

              if (slot === 0) {
                return (
                  <React.Fragment key={slot}>
                    {node}
                    <div className="font-display" style={{ fontSize: 16, fontWeight: 900, color: 'var(--tt-accent)', textAlign: 'center' }}>
                      VS
                    </div>
                  </React.Fragment>
                );
              }
              return node;
            })}
          </div>

          <div className="tt-expansion-row">
            <button
              type="button"
              className={`tt-expansion-toggle${lobbyAl ? ' is-on' : ''}`}
              aria-pressed={lobbyAl}
              disabled={!isHost}
              title={isHost ? 'Add or remove the 6 Arthur’s Legacy Fighters' : 'Only the host can change the expansion'}
              onClick={handleToggleLobbyAl}
            >
              <span className="tt-expansion-switch" aria-hidden="true" />
              Arthur’s Legacy expansion: <strong>{lobbyAl ? 'ON' : 'OFF'}</strong>
            </button>
            <span className="tt-expansion-hint">
              {isHost
                ? 'Adds Excalibur, Merlin, Morgan, Perceval, the Dragon and the Green Knight (mix freely with the base box).'
                : 'Only the host can change this.'}
            </span>
          </div>

          {/* Visual Fighter Roster (12 base + 6 Arthur's Legacy when enabled) */}
          <div className="tt-roster-grid">
            {getRosterList(lobbyAl).map((f) => {
              const owner = lobbyState.members.find((m) => m.fighterIds.includes(f.id));
              const isMine = owner?.clientId === clientId;
              const takenByOther = Boolean(owner && !isMine);

              return (
                <div
                  key={f.id}
                  className={`tt-roster-card${isMine ? ' is-picked-p1' : ''}${
                    takenByOther ? ' is-taken' : ''
                  }`}
                  style={{ '--tt-fighter-color': f.color } as React.CSSProperties}
                >
                  <button
                    type="button"
                    className="tt-roster-inspect-icon"
                    title={`Inspect ${f.name}’s Board & Deck`}
                    aria-label={`Inspect ${f.name}`}
                    onClick={() => setInspectTarget({ kind: 'fighter', fighter: f })}
                  >
                    <Info size={14} />
                  </button>

                  <div className="tt-roster-head">
                    <button
                      type="button"
                      className="tt-roster-portrait-btn"
                      title={`Inspect ${f.name}’s Fighter Board`}
                      onClick={() => setInspectTarget({ kind: 'fighter', fighter: f })}
                    >
                      <img src={f.portraitUrl} alt={f.name} className="tt-roster-portrait" />
                    </button>
                    <div className="tt-roster-info">
                      <div className="font-display tt-roster-name">{f.name}</div>
                      <div className="tt-roster-nick">{f.nickname}</div>
                      <div className="tt-roster-stats">
                        <span style={{ color: '#4ade80' }}>
                          {f.id === 'the-fey-folk' ? '3/4/5 HP' : `${f.maxHp} HP`}
                        </span>
                        <span style={{ color: '#c084fc' }}>{f.startingPower} PWR</span>
                      </div>
                    </div>
                  </div>

                  <div className="tt-roster-tags">
                    {f.roleTags.map((tag) => (
                      <span key={tag} className="tt-archetype-pill">
                        {tag}
                      </span>
                    ))}
                    <span className="tt-complexity-pill" title={`Complexity ${f.complexity}/5`}>
                      {'★'.repeat(f.complexity)}
                    </span>
                    {f.box === 'arthurs-legacy' && (
                      <span className="tt-box-pill" title="Tag Team: Arthur’s Legacy expansion">AL</span>
                    )}
                  </div>

                  <div className="tt-roster-summary">{f.specialSummary}</div>

                  <div className="tt-roster-actions">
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
                        ? `✓ ${me?.fighterIds[0] === f.id ? '1st Lead' : '2nd Tag'}`
                        : takenByOther && owner
                        ? `Drafted by ${owner.name}`
                        : `Draft ${f.name}`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ textAlign: 'center', marginTop: 6 }}>
            {isHost ? (
              <button
                type="button"
                className="btn btn-primary tt-start-cta"
                style={{ padding: '12px 34px', fontSize: 15 }}
                disabled={!bothReadyToStart}
                onClick={handleStartLobbyMatch}
              >
                <Swords size={16} />{' '}
                {bothReadyToStart
                  ? 'START TAG TEAM FIGHT!'
                  : 'Waiting for Both Players to Pick 2 Fighters...'}
              </button>
            ) : (
              <div className="tt-round-chip" style={{ padding: '9px 18px', fontSize: 13 }}>
                Waiting for the Host to start the Fight...
              </div>
            )}
          </div>
        </div>

        <TagTeamHelpCard
          target={inspectTarget}
          onSelectTarget={setInspectTarget}
          onClose={() => setInspectTarget(null)}
        />
      </div>
    );
  }

  // === VIEW 2: VISUAL 12-FIGHTER SETUP SCREEN ===
  if (!state) {
    return (
      <div className="tt-setup-shell">
        <div className="tt-setup-inner">
          <div className="tt-setup-topbar">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onBackHome}
            >
              <ArrowLeft size={14} /> Back to Game Hub
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setInspectTarget({ kind: 'guide', initialTab: 'rules' })}
            >
              <BookOpen size={14} /> Rules &amp; Icon Guide
            </button>
          </div>

          <div className="tt-setup-hero">
            <div>
              <h1 className="font-display">TAG TEAM</h1>
              <p>
                12 Official Fighters (+6 with Arthur’s Legacy) • Secret Deck-Programming Auto-Battler
              </p>
            </div>

            <div className="tt-mode-tabs" role="tablist" aria-label="Game Mode">
              <button
                type="button"
                role="tab"
                aria-selected={setupMode === 'lan'}
                className={`tt-mode-tab${setupMode === 'lan' ? ' is-active' : ''}`}
                onClick={() => setSetupMode('lan')}
              >
                <Wifi size={14} /> LAN 2P
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={setupMode === 'ai'}
                className={`tt-mode-tab${setupMode === 'ai' ? ' is-active' : ''}`}
                onClick={() => setSetupMode('ai')}
              >
                <Bot size={14} /> vs AI Bot
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={setupMode === 'local'}
                className={`tt-mode-tab${setupMode === 'local' ? ' is-active' : ''}`}
                onClick={() => setSetupMode('local')}
              >
                <Users size={14} /> Local 2P
              </button>
            </div>
          </div>

          {setupMode === 'lan' ? (
            <div style={{ maxWidth: 740, width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div
                className="tt-team-panel"
                style={{
                  padding: '14px 18px',
                  borderColor:
                    activeRooms.length > 0
                      ? 'rgba(52,211,153,0.52)'
                      : 'var(--tt-border)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    fontSize: 12,
                    fontWeight: 800,
                    color: activeRooms.length > 0 ? '#6ee7b7' : 'var(--tt-accent-bright)',
                    marginBottom: 8,
                    letterSpacing: '0.05em',
                  }}
                >
                  <Radio size={14} /> ACTIVE TAG TEAM LAN ROOMS
                </div>
                {activeRooms.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--tt-text-muted)' }}>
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
                          borderRadius: 9,
                          background: 'rgba(9,13,24,0.78)',
                          border: '1px solid rgba(52,211,153,0.32)',
                        }}
                      >
                        <div>
                          <strong style={{ color: 'var(--tt-gold-soft)', marginRight: 8 }}>
                            {r.roomId}
                          </strong>
                          <span style={{ fontSize: 12, color: 'var(--tt-text-soft)' }}>
                            {r.phase === 'lobby'
                              ? 'Fighter Select Open'
                              : `Round ${r.turn}`}{' '}
                            • {r.playersSummary.join(' vs ')}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-success btn-sm"
                          onClick={() => handleJoinRoom(r.roomId)}
                        >
                          <Wifi size={13} />{' '}
                          {r.phase === 'lobby' ? 'Join Lobby' : 'Join Match'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="tt-team-panel" style={{ padding: '18px 20px' }}>
                <h2
                  className="font-display"
                  style={{ margin: '0 0 6px', fontSize: 19, color: 'var(--tt-gold-soft)' }}
                >
                  Host a Secret-Draft LAN Lobby
                </h2>
                <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--tt-text-soft)' }}>
                  Each player connects on their own device, drafts 2 Fighters (12 base, +6 if the host turns on Arthur’s Legacy), and secretly slides cards into their Fight Deck every round.
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: 11.5,
                        color: 'var(--tt-text-muted)',
                        marginBottom: 4,
                      }}
                    >
                      Your Name
                    </label>
                    <input
                      className="setup-input"
                      value={myName}
                      onChange={(e) => setMyName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: 11.5,
                        color: 'var(--tt-text-muted)',
                        marginBottom: 4,
                      }}
                    >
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
                  <div style={{ color: '#fca5a5', fontSize: 12, marginBottom: 10 }}>
                    {errorMsg}
                  </div>
                )}
                <SeedInputRow
                  value={seedInput}
                  onChange={setSeedInput}
                  style={{ marginBottom: 14 }}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleCreateLobby}
                >
                  <Play size={15} /> Create Fighter Select Lobby ({sanitizeRoomCode(roomCodeInput)})
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Matchup Summary Bar — Click Either Team to Set Active Draft Target */}
              <div className="tt-matchup-bar">
                {([0, 1] as const).map((side) => {
                  const isP1 = side === 0;
                  const team = isP1 ? p1Team : p2Team;
                  const isDrafting = draftingSide === side;
                  const panel = (
                    <div
                      key={side}
                      className={`tt-matchup-side${isDrafting ? ' is-drafting' : ''}`}
                      onClick={() => setDraftingSide(side)}
                    >
                      <div className="tt-matchup-side-head">
                        {isP1 ? (
                          <input
                            className="setup-input"
                            style={{ maxWidth: 175, fontWeight: 800, padding: '4px 8px' }}
                            value={p1Name}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => setP1Name(e.target.value)}
                          />
                        ) : setupMode === 'ai' ? (
                          <strong style={{ color: '#38bdf8', fontSize: 14 }}>
                            <Bot size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
                            Arena Bot (AI)
                          </strong>
                        ) : (
                          <input
                            className="setup-input"
                            style={{ maxWidth: 175, fontWeight: 800, padding: '4px 8px' }}
                            value={p2Name}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => setP2Name(e.target.value)}
                          />
                        )}
                        <span
                          className={`tt-build-status ${isDrafting ? 'is-done' : 'is-drafting'}`}
                        >
                          {isDrafting ? 'Picking Fighters' : `Team ${side + 1}`}
                        </span>
                      </div>

                      <div className="tt-matchup-slots">
                        {team.map((fid, fIdx) => {
                          const f = FIGHTERS[fid];
                          return (
                            <React.Fragment key={fid}>
                              {fIdx === 1 && (
                                <button
                                  type="button"
                                  className="tt-swap-order-btn"
                                  title="Swap 1st (Lead) and 2nd (Partner) fighter order"
                                  aria-label={`Swap Team ${side + 1} fighter order`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDraftingSide(side);
                                    swapLocalTeamOrder(side);
                                  }}
                                >
                                  <ArrowLeftRight size={13} />
                                  <span>Swap</span>
                                </button>
                              )}
                              <span
                                className={`tt-picked-chip${fIdx === 0 ? ' is-lead' : ''}`}
                                style={{ '--tt-fighter-color': f.color } as React.CSSProperties}
                                title={
                                  fIdx === 0
                                    ? '1st Fighter — starting card plays Turn 1'
                                    : '2nd Fighter — starting card plays Turn 2'
                                }
                              >
                                <span className="tt-slot-order-badge">
                                  {fIdx === 0 ? '1st' : '2nd'}
                                </span>
                                <img src={f.portraitUrl} alt={f.name} />
                                {f.name}
                              </span>
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </div>
                  );

                  if (side === 0) {
                    return (
                      <React.Fragment key={side}>
                        {panel}
                        <div className="font-display" style={{ fontSize: 18, fontWeight: 900, color: 'var(--tt-accent)', textAlign: 'center' }}>
                          VS
                        </div>
                      </React.Fragment>
                    );
                  }
                  return panel;
                })}
              </div>

              {/* Quick Presets & Drafting Hint */}
              <div className="tt-presets-row">
                <div className="tt-presets-group">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={applyOfficialFirstGame}
                  >
                    <Sparkles size={13} /> Official First Game
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={applyRandomizeTeams}
                  >
                    <Shuffle size={13} /> Randomize Teams
                  </button>
                </div>
                <div className="tt-presets-hint" style={{ fontSize: 12, color: 'var(--tt-text-muted)' }}>
                  {isTouch ? (
                    <>
                      Tap a Fighter’s portrait to inspect full board art &amp; 10-card deck. Your <strong>1st</strong> Fighter’s starting card plays Turn 1, your <strong>2nd</strong> plays Turn 2.
                    </>
                  ) : (
                    <>
                      Click a Fighter’s portrait or <strong>i</strong> icon to inspect full board art &amp; 10-card deck.
                    </>
                  )}
                </div>
              </div>

              <div className="tt-expansion-row">
                <button
                  type="button"
                  className={`tt-expansion-toggle${alEnabled ? ' is-on' : ''}`}
                  aria-pressed={alEnabled}
                  onClick={toggleLocalAl}
                >
                  <span className="tt-expansion-switch" aria-hidden="true" />
                  Arthur’s Legacy expansion: <strong>{alEnabled ? 'ON' : 'OFF'}</strong>
                </button>
                <span className="tt-expansion-hint">
                  Adds Excalibur, Merlin, Morgan, Perceval, the Dragon and the Green Knight (mix freely with the base box).
                </span>
              </div>

              {/* Visual Fighter Roster Grid (12 base + 6 Arthur's Legacy when enabled) */}
              <div className="tt-roster-grid">
                {getRosterList(alEnabled).map((f) => {
                  const onP1 = p1Team.includes(f.id);
                  const onP2 = p2Team.includes(f.id);

                  return (
                    <div
                      key={f.id}
                      className={`tt-roster-card${
                        onP1 ? ' is-picked-p1' : onP2 ? ' is-picked-p2' : ''
                      }`}
                      style={{ '--tt-fighter-color': f.color } as React.CSSProperties}
                    >
                      <button
                        type="button"
                        className="tt-roster-inspect-icon"
                        title={`Inspect ${f.name}’s Board & Deck`}
                        aria-label={`Inspect ${f.name}`}
                        onClick={() => setInspectTarget({ kind: 'fighter', fighter: f })}
                      >
                        <Info size={14} />
                      </button>

                      <div className="tt-roster-head">
                        <button
                          type="button"
                          className="tt-roster-portrait-btn"
                          title={`Inspect ${f.name}’s Fighter Board`}
                          onClick={() => setInspectTarget({ kind: 'fighter', fighter: f })}
                        >
                          <img src={f.portraitUrl} alt={f.name} className="tt-roster-portrait" />
                        </button>
                        <div className="tt-roster-info">
                          <div className="font-display tt-roster-name">{f.name}</div>
                          <div className="tt-roster-nick">{f.nickname}</div>
                          <div className="tt-roster-stats">
                            <span style={{ color: '#4ade80' }}>
                              {f.id === 'the-fey-folk' ? '3/4/5 HP' : `${f.maxHp} HP`}
                            </span>
                            <span style={{ color: '#c084fc' }}>{f.startingPower} PWR</span>
                          </div>
                        </div>
                      </div>

                      <div className="tt-roster-tags">
                        {f.roleTags.map((tag) => (
                          <span key={tag} className="tt-archetype-pill">
                            {tag}
                          </span>
                        ))}
                        <span
                          className="tt-complexity-pill"
                          title={`Complexity ${f.complexity}/5`}
                        >
                          {'★'.repeat(f.complexity)}
                        </span>
                        {f.box === 'arthurs-legacy' && (
                          <span className="tt-box-pill" title="Tag Team: Arthur’s Legacy expansion">AL</span>
                        )}
                      </div>

                      <div className="tt-roster-summary">{f.specialSummary}</div>

                      <div className="tt-roster-actions">
                        <button
                          type="button"
                          className={`btn btn-sm ${
                            onP1 ? 'btn-primary' : 'btn-ghost'
                          }`}
                          style={{ flex: 1 }}
                          disabled={onP2}
                          onClick={() => {
                            setDraftingSide(0);
                            toggleLocalTeamPick(0, f.id);
                          }}
                        >
                          {onP1
                            ? `✓ Team 1 (${p1Team[0] === f.id ? '1st' : '2nd'})`
                            : '+ Team 1'}
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${
                            onP2 ? 'btn-accent' : 'btn-ghost'
                          }`}
                          style={{ flex: 1 }}
                          disabled={onP1}
                          onClick={() => {
                            setDraftingSide(1);
                            toggleLocalTeamPick(1, f.id);
                          }}
                        >
                          {onP2
                            ? setupMode === 'ai'
                              ? `✓ AI (${p2Team[0] === f.id ? '1st' : '2nd'})`
                              : `✓ Team 2 (${p2Team[0] === f.id ? '1st' : '2nd'})`
                            : setupMode === 'ai'
                            ? '+ AI Bot'
                            : '+ Team 2'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer: Seed + Start Match CTA */}
              <div className="tt-setup-footer">
                <SeedInputRow
                  value={seedInput}
                  onChange={setSeedInput}
                  style={{ marginTop: 0, flex: '1 1 320px' }}
                />
                <button
                  type="button"
                  className="btn btn-primary tt-start-cta"
                  style={{ padding: '12px 32px', fontSize: 15 }}
                  onClick={startLocalOrAiMatch}
                >
                  <Swords size={16} /> Start Tag Team Match!
                </button>
              </div>
            </>
          )}
        </div>

        <TagTeamHelpCard
          target={inspectTarget}
          onSelectTarget={setInspectTarget}
          onClose={() => setInspectTarget(null)}
        />
      </div>
    );
  }

  // === VIEW 3: FULL-BLEED TAG TEAM ARENA ===
  let activeBuildPlayerIndex: 0 | 1 | null = null;
  if (state.phase === 'build') {
    if (lanRoomId) {
      if (
        controlledPlayerIndex !== null &&
        !state.players[controlledPlayerIndex].buildLocked &&
        !state.players[controlledPlayerIndex].crowWaiting
      ) {
        activeBuildPlayerIndex = controlledPlayerIndex;
      }
    } else {
      // Morgan's Crow's Eye: her player waits (crowWaiting) until the other player has picked.
      const canBuild = (i: 0 | 1) =>
        !state.players[i].isAi && !state.players[i].buildLocked && !state.players[i].crowWaiting;
      if (canBuild(0)) {
        activeBuildPlayerIndex = 0;
      } else if (canBuild(1)) {
        activeBuildPlayerIndex = 1;
      }
    }
  }

  const isLocalHotSeat =
    !lanRoomId && !state.players[0].isAi && !state.players[1].isAi;
  const myCrowWaiting =
    state.phase === 'build' &&
    lanRoomId !== null &&
    controlledPlayerIndex !== null &&
    Boolean(state.players[controlledPlayerIndex].crowWaiting);
  const needsPrivacyCover =
    isLocalHotSeat &&
    activeBuildPlayerIndex !== null &&
    hotSeatRevealedIndex !== activeBuildPlayerIndex;

  const myViewerIndex: 0 | 1 | null = lanRoomId
    ? controlledPlayerIndex
    : state.players[1].isAi
    ? 0
    : state.phase === 'build'
    ? hotSeatRevealedIndex
    : null;

  const currentAnimStep = clashPlayer.isPlaying ? clashPlayer.activeStep : null;
  const currentAnimKey = currentAnimStep
    ? `${clashSequenceKey}_${clashPlayer.activeIndex}_${currentAnimStep.id}`
    : 'idle';

  const getCardAnimation = (
    side: 0 | 1
  ): {
    animState: CardAnimState;
    accentColor: string;
    glowColor: string;
    activeBadge: string | null;
    dimmed: boolean;
  } => {
    if (!currentAnimStep) {
      return {
        animState: 'idle',
        accentColor: '#facc15',
        glowColor: 'rgba(250,204,21,0.55)',
        activeBadge: null,
        dimmed: false,
      };
    }
    const theme = BATTLE_ACTION_THEME[currentAnimStep.kind];
    const lungeDir: CardAnimState = side === 0 ? 'lunge-right' : 'lunge-left';

    if (currentAnimStep.kind === 'reveal') {
      return {
        animState: 'reveal',
        accentColor: theme.accent,
        glowColor: theme.glow,
        activeBadge: null,
        dimmed: false,
      };
    }

    if (currentAnimStep.kind === 'block') {
      const isCardBlock =
        currentAnimStep.actorSide === currentAnimStep.targetSide;
      if (isCardBlock) {
        if (currentAnimStep.actorSide === side) {
          return {
            animState: 'blocking',
            accentColor: '#38bdf8',
            glowColor: 'rgba(56,189,248,0.75)',
            activeBadge: currentAnimStep.badge || '🛡️ BLOCK!',
            dimmed: false,
          };
        }
        return {
          animState: lungeDir,
          accentColor: '#fb7185',
          glowColor: 'rgba(244,63,94,0.65)',
          activeBadge: '⚔️ ATTACK',
          dimmed: false,
        };
      }
      // Golem Shield token
      if (currentAnimStep.actorSide === side) {
        return {
          animState: lungeDir,
          accentColor: '#fb7185',
          glowColor: 'rgba(244,63,94,0.65)',
          activeBadge: '⚔️ ATTACK',
          dimmed: false,
        };
      }
      return {
        animState: 'blocking',
        accentColor: '#fbbf24',
        glowColor: 'rgba(251,191,36,0.7)',
        activeBadge: currentAnimStep.badge || '🛡️ SHIELDED!',
        dimmed: false,
      };
    }

    if (currentAnimStep.kind === 'attack') {
      if (currentAnimStep.actorSide === side) {
        return {
          animState: lungeDir,
          accentColor: theme.accent,
          glowColor: theme.glow,
          activeBadge: currentAnimStep.badge || '⚔️ ATTACK!',
          dimmed: false,
        };
      }
      return {
        animState: 'idle',
        accentColor: theme.accent,
        glowColor: theme.glow,
        activeBadge: null,
        dimmed: true,
      };
    }

    if (currentAnimStep.kind === 'cancel') {
      if (currentAnimStep.actorSide === side) {
        return {
          animState: 'acting',
          accentColor: '#f43f5e',
          glowColor: 'rgba(244,63,94,0.75)',
          activeBadge: '🚫 CANCEL!',
          dimmed: false,
        };
      }
      if (
        currentAnimStep.targetSide === side ||
        currentAnimStep.targetSide === 'both'
      ) {
        return {
          animState: 'cancelled',
          accentColor: '#f43f5e',
          glowColor: 'rgba(244,63,94,0.65)',
          activeBadge: currentAnimStep.badge || '✕ CANCELLED',
          dimmed: false,
        };
      }
    }

    const isActor =
      currentAnimStep.actorSide === side || currentAnimStep.actorSide === 'both';
    if (isActor) {
      const stateKind: CardAnimState =
        currentAnimStep.kind === 'heal' || currentAnimStep.kind === 'power'
          ? 'buff'
          : 'acting';
      return {
        animState: stateKind,
        accentColor: theme.accent,
        glowColor: theme.glow,
        activeBadge: currentAnimStep.badge || theme.label,
        dimmed: false,
      };
    }

    return {
      animState: 'idle',
      accentColor: theme.accent,
      glowColor: theme.glow,
      activeBadge: null,
      dimmed: true,
    };
  };

  const getFighterVfx = (
    side: 0 | 1,
    fighter: FighterRuntimeState,
    isActive: boolean
  ): { effect: TargetVfxState; floatingText: string | null } => {
    if (!currentAnimStep || currentAnimStep.kind === 'reveal') {
      return { effect: 'idle', floatingText: null };
    }
    const st = currentAnimStep;
    const matchesSide =
      st.targetSide === side || (st.targetSide === 'both' && Boolean(st.hitsAll));
    if (!matchesSide) return { effect: 'idle', floatingText: null };

    const matchesFighter =
      Boolean(st.hitsAll) ||
      st.targetFighterId === fighter.fighterId ||
      (!st.targetFighterId &&
        (st.kind === 'ko'
          ? fighter.hp <= 0 || fighter.aflameTokens >= 5 || isActive
          : isActive));

    if (!matchesFighter) return { effect: 'idle', floatingText: null };

    const mapKind: Record<string, TargetVfxState> = {
      attack: 'hit',
      block: 'blocked',
      direct: 'direct',
      heal: 'heal',
      power: 'power',
      special: 'special',
      ko: 'ko',
    };
    const effect = mapKind[st.kind] ?? 'idle';
    if (effect === 'idle') return { effect: 'idle', floatingText: null };
    return {
      effect,
      floatingText: st.badge ?? null,
    };
  };

  const renderFighterPanel = (
    fighter: FighterRuntimeState,
    isActive: boolean,
    sideIdx: 0 | 1,
    fighterIdx: 0 | 1
  ) => {
    const def = FIGHTERS[fighter.fighterId];
    const isFey = fighter.fighterId === 'the-fey-folk' && fighter.feySprites;
    const shownHp = visualStats
      ? visualStats.hp[sideIdx][fighterIdx]
      : fighter.hp;
    const shownPower = visualStats
      ? visualStats.power[sideIdx][fighterIdx]
      : fighter.power;
    const isKo = isFighterKnockedOut(fighter, shownHp);
    const hpPct = Math.max(0, Math.min(100, (shownHp / fighter.maxHp) * 100));
    const vfx = getFighterVfx(sideIdx, fighter, isActive);

    const openFighterInspector = () =>
      setInspectTarget({
        kind: 'fighter',
        fighter: def,
        runtime: fighter,
        showBearBack: Boolean(fighter.isBear || fighter.isBroken),
      });

    const vfxBorder =
      vfx.effect === 'hit' || vfx.effect === 'ko'
        ? '#fb7185'
        : vfx.effect === 'blocked'
        ? '#38bdf8'
        : vfx.effect === 'heal'
        ? '#4ade80'
        : vfx.effect === 'power'
        ? '#c084fc'
        : undefined;

    const vfxShadow =
      vfx.effect === 'hit' || vfx.effect === 'ko'
        ? '0 0 22px rgba(244,63,94,0.65)'
        : vfx.effect === 'blocked'
        ? '0 0 22px rgba(56,189,248,0.65)'
        : vfx.effect === 'heal'
        ? '0 0 20px rgba(74,222,128,0.55)'
        : vfx.effect === 'power'
        ? '0 0 20px rgba(192,132,252,0.6)'
        : undefined;

    return (
      <AnimatedBattleTarget
        key={fighter.fighterId}
        effect={vfx.effect}
        effectKey={currentAnimKey}
        floatingText={vfx.floatingText}
        title={def.specialSummary}
        className={`tt-fighter-card${isActive ? ' is-active' : ''}${
          isKo ? ' is-ko' : ''
        } ${setupAnim.waveClass('fighters', 'drop')}`}
        style={
          {
            '--tt-fighter-color': def.color,
            borderColor: vfxBorder,
            boxShadow: vfxShadow,
            ...setupAnim.itemStyle('fighters', sideIdx * 2 + fighterIdx, 110),
          } as React.CSSProperties
        }
      >
        <div className="tt-fighter-top">
          <button
            type="button"
            className="tt-fighter-inspect-btn"
            title={`Click to inspect ${def.name}’s Fighter Board & Deck`}
            onClick={openFighterInspector}
          >
            <img
              src={def.portraitUrl}
              alt={def.name}
              className="tt-fighter-portrait"
            />
            <div className="tt-fighter-titles">
              <span className="font-display tt-fighter-name">
                {fighter.isBear ? '🐻 Berserker Bear' : fighter.isBroken ? 'The Broken Blade' : def.name}
              </span>
              <span className="tt-fighter-sub">{def.nickname}</span>
            </div>
          </button>

          <span
            className={`tt-role-pill${
              isKo ? ' is-ko' : isActive ? ' is-active' : ''
            }`}
          >
            {isKo ? 'KO!' : fighter.isBroken ? (isActive ? 'BROKEN • ACTIVE' : 'BROKEN') : isActive ? 'ACTIVE' : 'PARTNER'}
          </span>
        </div>

        {/* HP Bar (or Fey Folk 3-Sprite Bars!) */}
        {isFey && fighter.feySprites ? (
          <div className="tt-fey-sprites">
            {([3, 4, 5] as const).map((maxS, si) => {
              const cur = fighter.feySprites![si];
              return (
                <div
                  key={si}
                  className={`tt-fey-sprite${cur <= 0 ? ' is-down' : ''}`}
                >
                  {cur > 0 ? `${cur}/${maxS}` : '👻'}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="tt-hp-row">
            <div className="tt-hp-track">
              <div
                className={`tt-hp-fill ${
                  hpPct > 50 ? 'is-high' : hpPct > 25 ? 'is-mid' : 'is-low'
                }`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <span className="tt-hp-num">
              {shownHp}/{fighter.maxHp}
            </span>
          </div>
        )}

        {/* Power Cubes */}
        <div className="tt-power-row">
          <span className="tt-power-label">Power</span>
          <div className="tt-power-cubes">
            {Array.from({ length: Math.min(8, Math.max(3, shownPower)) }).map(
              (_, ci) =>
                ci < shownPower ? (
                  <img
                    key={ci}
                    src={TT_CUTOUT_ASSETS.tokens.powerCube}
                    alt=""
                    aria-hidden="true"
                    className="tt-power-cube-img"
                  />
                ) : (
                  <span key={ci} className="tt-power-cube" />
                )
            )}
            <strong className="tt-power-val">{shownPower}</strong>
          </div>
        </div>

        {/* Clickable Special Track & Token Badges */}
        <div className="tt-token-strip">
          {fighter.fighterId === 'bodvar' && !fighter.isBear && (
            <button
              type="button"
              className="tt-token-badge tone-rage"
              onClick={openFighterInspector}
              title="Bödvar transforms into Berserker Bear at 8 Rage"
            >
              🐾 Rage {fighter.rage ?? 0}/8
            </button>
          )}
          {fighter.fighterId === 'ching-shih' && (
            <button
              type="button"
              className="tt-token-badge tone-ships"
              onClick={openFighterInspector}
              title="Red Flag Fleet Ship Track (0–20)"
            >
              ⛵ Ships {fighter.ships ?? 0}/20
            </button>
          )}
          {fighter.fighterId === 'joan' && (
            <button
              type="button"
              className="tt-token-badge tone-voice"
              onClick={openFighterInspector}
              title="Joan’s Divine Voice cycle (0–3)"
            >
              ✨ Voice {fighter.divineVoice ?? 0}/4
            </button>
          )}
          {fighter.fighterId === 'mephisto' && (
            <button
              type="button"
              className="tt-token-badge tone-serpent"
              onClick={openFighterInspector}
              title="Mephisto’s Serpent polarity"
            >
              <img
                src={TT_CUTOUT_ASSETS.tokens.serpentCoin}
                alt=""
                aria-hidden="true"
                className="tt-token-icon"
              />
              {fighter.serpentSide === 'black'
                ? 'Black Serpent'
                : 'White Serpent'}
            </button>
          )}
          {fighter.fighterId === 'milady' && (
            <button
              type="button"
              className="tt-token-badge tone-schemes"
              onClick={openFighterInspector}
              title="Milady’s planted face-down Schemes"
            >
              🗡️ Schemes: {fighter.plantedSchemes?.length ?? 0}
            </button>
          )}
          {fighter.fighterId === 'the-fey-folk' && (
            <button
              type="button"
              className="tt-token-badge tone-spirits"
              onClick={openFighterInspector}
              title="Fey Folk active Spirits"
            >
              👻 Spirits {fighter.feySpirits ?? 1}/4
            </button>
          )}
          {fighter.fighterId === 'the-wild-bunch' && (
            <button
              type="button"
              className="tt-token-badge tone-stop"
              onClick={openFighterInspector}
              title="Wild Bunch STOP spaces at 4/3/2/1 HP"
            >
              ✋ STOP Track
            </button>
          )}
          {fighter.fighterId === 'excalibur' && (
            <button
              type="button"
              className="tt-token-badge tone-stop"
              onClick={openFighterInspector}
              title={fighter.isBroken ? 'The Broken Blade: no HP gain or loss; ‘When Broken’ effects apply' : 'Excalibur Breaks instead of being KO’d'}
            >
              🗡️ {fighter.isBroken ? 'Broken Blade' : 'Unbroken'}
            </button>
          )}
          {fighter.fighterId === 'the-dragon' && (
            <button
              type="button"
              className="tt-token-badge tone-golem"
              onClick={openFighterInspector}
              title="Each Scale soaks 1 HP of Attack damage, then is discarded"
            >
              🐉 Scales {fighter.scales ?? 0}/{DRAGON_MAX_SCALES}
            </button>
          )}
          {fighter.fighterId === 'the-green-knight' && (
            <button
              type="button"
              className="tt-token-badge tone-spirits"
              onClick={openFighterInspector}
              title="Greenwood Mask sets the Max HP; the Health space gives Temporary Power when Attacking"
            >
              🎭 Max {fighter.maxHp} • +{greenKnightTempPower(shownHp)} Temp
            </button>
          )}
          {fighter.fighterId === 'perceval' && state && (
            <button
              type="button"
              className="tt-token-badge tone-voice"
              onClick={openFighterInspector}
              title="Knight Errant: Perceval cards played so far this Round add to his Attack"
            >
              🏇 Knight Errant {percevalCardsPlayed(state.players[sideIdx], state.fightTurnIndex - 1)}
            </button>
          )}
          {fighter.fighterId === 'merlin' && fighter.treeMarkers && (
            <button
              type="button"
              className="tt-token-badge tone-schemes"
              onClick={() =>
                setInspectTarget({ kind: 'fighter', fighter: def, runtime: fighter, showBearBack: true })
              }
              title="Open Merlin’s Tree board"
            >
              🌳 Trees {fighter.treeMarkers.length}/4
            </button>
          )}
          {fighter.fighterId === 'morgan' && (
            <button
              type="button"
              className="tt-token-badge tone-serpent"
              onClick={openFighterInspector}
              title="Crow’s Eye: Morgan’s player sees the Opponent’s Build! card before drawing"
            >
              <img
                src={TT_CUTOUT_ASSETS.tokens.crow}
                alt=""
                aria-hidden="true"
                className="tt-token-icon"
              />
              Crow’s Eye
            </button>
          )}
          {fighter.hasGolemToken && (
            <button
              type="button"
              className="tt-token-badge tone-golem"
              onClick={() => setInspectTarget({ kind: 'guide', initialTab: 'icons' })}
              title="1-use Golem Shield Token: blocks next incoming Attack"
            >
              <img
                src={TT_CUTOUT_ASSETS.tokens.golemShield}
                alt=""
                aria-hidden="true"
                className="tt-token-icon"
              />
              Golem Shield
            </button>
          )}
          {fighter.hasSheriffToken && (
            <button
              type="button"
              className="tt-token-badge tone-sheriff"
              onClick={() => setInspectTarget({ kind: 'guide', initialTab: 'icons' })}
              title="Wild Bunch Sheriff Token"
            >
              <img
                src={TT_CUTOUT_ASSETS.tokens.sheriffStar}
                alt=""
                aria-hidden="true"
                className="tt-token-icon"
              />
              Sheriff
            </button>
          )}
          {fighter.aflameTokens > 0 && (
            <button
              type="button"
              className="tt-token-badge tone-aflame"
              onClick={() => setInspectTarget({ kind: 'guide', initialTab: 'icons' })}
              title="Shango Aflame! tokens — 5 causes an instant KO!"
            >
              <img
                src={TT_CUTOUT_ASSETS.tokens.aflame}
                alt=""
                aria-hidden="true"
                className="tt-token-icon"
              />
              Aflame {fighter.aflameTokens}/5
            </button>
          )}
          {fighter.concentrationTokens > 0 && (
            <button
              type="button"
              className="tt-token-badge tone-conc"
              onClick={() => setInspectTarget({ kind: 'guide', initialTab: 'icons' })}
              title="Wong Fei-Hung Concentration tokens"
            >
              <img
                src={TT_CUTOUT_ASSETS.tokens.concentration}
                alt=""
                aria-hidden="true"
                className="tt-token-icon"
              />
              Conc. ×{fighter.concentrationTokens}
            </button>
          )}
        </div>
      </AnimatedBattleTarget>
    );
  };

  const renderDeckStrip = (player: TagTeamPlayerState, sideIdx: 0 | 1) => {
    const canSeeHidden = myViewerIndex === sideIdx;
    const canSwapStart =
      state.round === 1 &&
      state.phase === 'fight' &&
      state.fightTurnIndex === 0 &&
      !player.isAi &&
      (lanRoomId === null || controlledPlayerIndex === sideIdx);

    return (
      <div
        className={`tt-deck-panel${canSeeHidden ? ' is-mine' : ''} ${setupAnim.waveClass('decks', 'slide')}`}
        style={setupAnim.itemStyle('decks', sideIdx, 110)}
      >
        <div className="tt-deck-head">
          <span>
            {player.name}’s Fight Deck ({player.fightDeck.length})
            {canSeeHidden && ' • YOURS'}
          </span>
          <div className="tt-deck-meta">
            {canSwapStart && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: '2px 8px', fontSize: 10.5 }}
                onClick={() => mutateShared((s) => swapStartingOrder(s, sideIdx))}
                title="Swap the order of your 2 Starting Cards before Round 1 begins"
              >
                <ArrowLeftRight size={11} /> Swap Start Order
              </button>
            )}
            <span style={{ color: 'var(--tt-text-muted)' }}>
              Build Deck: {player.buildDeck.length}
            </span>
          </div>
        </div>

        <div className="tt-deck-scroll">
          <CardHandFan<DeckSlot>
            items={player.fightDeck}
            getKey={(slot, i) =>
              canSeeHidden ? slot.uid : `hidden_${sideIdx}_${i}`
            }
            className="tt-deck-fan"
            maxStepDeg={1.5}
            maxHalfSpreadDeg={4.5}
            arcDepth={0.75}
            overlapPx={4}
            mobileLayout="scroll"
            ariaLabel={`${player.name} Fight Deck`}
            getSlotClassName={() => setupAnim.waveClass('decks', 'deal')}
            getSlotStyle={(_, i) => setupAnim.itemStyle('decks', sideIdx * 2 + i, 80)}
            isSelected={(_, i) =>
              state.phase === 'fight' && state.fightTurnIndex - 1 === i
            }
            renderItem={(slot, i) => {
              const visible =
                canSeeHidden ||
                (state.phase === 'fight' && i < state.fightTurnIndex);
              const isCurrent =
                state.phase === 'fight' && state.fightTurnIndex - 1 === i;
              const isNext =
                state.phase === 'fight' && state.fightTurnIndex === i;

              if (!visible) {
                return (
                  <div className={`tt-card-back${isNext ? ' is-next' : ''}`}>
                    <img
                      src={TT_CUTOUT_ASSETS.cardBackFighter}
                      alt={`Face down Turn #${i + 1}`}
                      className="tt-card-back-art"
                    />
                    <span className="tt-card-back-pill">TURN #{i + 1}</span>
                    <span className="tt-card-back-footer">
                      <Lock size={11} /> Face Down
                    </span>
                  </div>
                );
              }

              const card = ALL_FIGHT_CARDS[slot.cardId];
              return (
                <div
                  className={`tt-deck-card-ring${
                    isCurrent ? ' is-current' : isNext ? ' is-next' : ''
                  }`}
                >
                  <FightCardView
                    card={card}
                    compact
                    width={118}
                    flipped={slot.flipped}
                    badgeText={`#${i + 1}${
                      canSeeHidden && !slot.revealedEver ? ' NEW' : ''
                    }`}
                    onZoom={() =>
                      setInspectTarget({
                        kind: 'card',
                        card,
                        flipped: slot.flipped,
                      })
                    }
                  />
                </div>
              );
            }}
          />
        </div>
      </div>
    );
  };

  const fightFinished = isFightRoundFinished(state);
  const totalTurnsThisRound = Math.min(
    state.players[0].fightDeck.length,
    state.players[1].fightDeck.length
  );

  // Multiplayer-aware persistent Auto-Fight toggle control (1P vs AI: 1-click toggle; 2P Human: BOTH non-AI players must toggle ON!)
  const renderAutoFightControl = () => {
    if (!autoFightStatus || state.winnerIndex !== null) return null;
    const { humanIndices, ready, readyCount, requiredCount, agreed } = autoFightStatus;
    if (requiredCount === 0) return null;

    // Single human vs AI Bot
    if (requiredCount === 1) {
      const seat = humanIndices[0]!;
      const isOn = ready[seat];
      return (
        <button
          type="button"
          className={`btn ${isOn ? 'btn-danger' : 'btn-accent'}`}
          disabled={needsSeatClaim || setupAnim.isAnimating}
          aria-pressed={isOn}
          onClick={() => handleToggleAutoFightForSeat(seat)}
          title="Persistent Auto-Fight toggle (A) — automatically rolls into the Fight Popup once Build ends"
        >
          <FastForward size={14} />{' '}
          {isOn ? 'Auto-Fight: ON' : 'Auto-Fight'}
          <span className="tt-kbd-hint">A</span>
        </button>
      );
    }

    // 2 Human Players over LAN: each player controls their own opt-in; displays 1/2 -> 2/2 consensus
    if (lanRoomId && controlledPlayerIndex !== null) {
      const mySeat = controlledPlayerIndex;
      const mineOn = ready[mySeat];
      const oppSeat = mySeat === 0 ? 1 : 0;
      const oppOn = ready[oppSeat];
      return (
        <button
          type="button"
          className={`btn ${agreed ? 'btn-danger' : mineOn ? 'btn-success' : 'btn-accent'}`}
          disabled={needsSeatClaim || setupAnim.isAnimating}
          aria-pressed={mineOn}
          onClick={() => handleToggleAutoFightForSeat(mySeat)}
          title="Both human players must toggle Auto-Fight ON for Auto-Fight to run automatically after Build"
        >
          <FastForward size={14} />{' '}
          {agreed
            ? 'Auto-Fight: ON (2/2)'
            : mineOn
            ? `Auto-Fight ✓ (1/2 Waiting)`
            : oppOn
            ? 'Agree Auto-Fight (1/2)'
            : 'Auto-Fight (0/2)'}
        </button>
      );
    }

    // 2 Human Players Local Pass-and-Play: explicit per-player opt-in pills so BOTH humans must agree!
    return (
      <div
        className={`tt-autofight-group${agreed ? ' is-agreed' : ''}`}
        role="group"
        aria-label="Auto-Fight consensus (both players must opt in)"
      >
        {([0, 1] as const).map((seat) => {
          const isOn = ready[seat];
          return (
            <button
              key={seat}
              type="button"
              className={`tt-autofight-seat-btn${isOn ? ' is-on' : ''}`}
              disabled={setupAnim.isAnimating}
              aria-pressed={isOn}
              onClick={() => handleToggleAutoFightForSeat(seat)}
              title={`Toggle Auto-Fight opt-in for ${state.players[seat].name}`}
            >
              {isOn ? <Check size={12} /> : <FastForward size={12} />}
              <span>{state.players[seat].name}</span>
            </button>
          );
        })}
        <span className={`tt-autofight-tally${agreed ? ' is-agreed' : ''}`}>
          {agreed ? 'AUTO ON ✓' : `Auto ${readyCount}/${requiredCount}`}
        </span>
      </div>
    );
  };

  // Shared live animated Fight Arena stage (renders in the pop-out spotlight when Cutscenes ON, or inline when Cutscenes OFF — NEVER animating in both places at once!)
  const renderAnimatedClashArena = () => {
    if (!activeClash) {
      return (
        <div className={`tt-clash-empty ${setupAnim.waveClass('stage', 'drop')}`}>
          <div className="tt-clash-empty-emblem">
            <Swords size={26} />
          </div>
          <div
            className="font-display"
            style={{ fontSize: 18, fontWeight: 800, color: '#fff' }}
          >
            {autoFightAgreed
              ? `Round ${state.round} Auto-Fight Rolling…`
              : `Round ${state.round} Arena Ready`}
          </div>
          <div style={{ fontSize: 13, maxWidth: 460 }}>
            {autoFightAgreed
              ? 'All players opted into Auto-Fight — revealing Turn #1 automatically!'
              : state.round === 1 && state.fightTurnIndex === 0
              ? isTouch
                ? 'Optionally swap your 2 Starting Cards below, then tap Reveal Turn #1!'
                : 'Optionally swap your 2 Starting Cards below, then press Reveal Turn #1 (or Space)!'
              : isTouch
              ? `Tap Reveal Turn #1 or start Auto-Fight to clash through Round ${state.round}!`
              : `Press Reveal Turn #1 (or Space) or start Auto-Fight to clash through Round ${state.round}!`}
          </div>
        </div>
      );
    }

    const p1Anim = getCardAnimation(0);
    const p2Anim = getCardAnimation(1);
    return (
      <div className="tt-clash-arena">
        <div className="tt-clash-corner">
          <div className="tt-clash-corner-label">
            <span>{state.players[0].name}</span>
            <span>•</span>
            <strong
              style={{
                color: FIGHTERS[activeClash.p1FighterId].color,
              }}
            >
              {FIGHTERS[activeClash.p1FighterId].name}
            </strong>
          </div>
          <AnimatedActionCard
            animState={p1Anim.animState}
            animKey={currentAnimKey}
            accentColor={p1Anim.accentColor}
            glowColor={p1Anim.glowColor}
            activeBadge={p1Anim.activeBadge}
            dimmed={p1Anim.dimmed}
          >
            <FightCardView
              card={ALL_FIGHT_CARDS[activeClash.p1CardId]}
              flipped={activeClash.p1CardFlipped}
              badgeText={`Turn #${activeClash.turnNumber}`}
              onZoom={() =>
                setInspectTarget({
                  kind: 'card',
                  card: ALL_FIGHT_CARDS[activeClash.p1CardId],
                  flipped: activeClash.p1CardFlipped,
                })
              }
            />
          </AnimatedActionCard>
        </div>

        <div className="tt-clash-center">
          <BattleProjectileLane
            activeStep={currentAnimStep}
            stepKey={currentAnimKey}
          />

          <BattleStepBanner player={clashPlayer} />

          <div className="tt-step-checklist">
            {clashSteps.map((st, i) => {
              const isCurrentStep =
                clashPlayer.isPlaying && i === clashPlayer.activeIndex;
              const isRevealed =
                clashPlayer.isFinished || i <= clashPlayer.activeIndex;
              const theme = BATTLE_ACTION_THEME[st.kind];
              return (
                <div
                  key={st.id}
                  className="tt-step-row"
                  style={{
                    background: isCurrentStep ? `${theme.bg}` : 'transparent',
                    borderColor: isCurrentStep ? theme.border : 'transparent',
                    color: isCurrentStep
                      ? '#fff'
                      : isRevealed
                      ? 'var(--tt-text)'
                      : 'var(--tt-text-muted)',
                    opacity: isRevealed ? 1 : 0.34,
                    fontWeight: isCurrentStep ? 700 : 500,
                  }}
                >
                  <span
                    style={{
                      color: theme.accent,
                      marginTop: 1,
                      flexShrink: 0,
                    }}
                  >
                    {renderActionIcon(st.kind, 12)}
                  </span>
                  <span>
                    {isRevealed ? st.label : 'Upcoming effect...'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="tt-clash-corner">
          <div className="tt-clash-corner-label">
            <span>{state.players[1].name}</span>
            <span>•</span>
            <strong
              style={{
                color: FIGHTERS[activeClash.p2FighterId].color,
              }}
            >
              {FIGHTERS[activeClash.p2FighterId].name}
            </strong>
          </div>
          <AnimatedActionCard
            animState={p2Anim.animState}
            animKey={currentAnimKey}
            accentColor={p2Anim.accentColor}
            glowColor={p2Anim.glowColor}
            activeBadge={p2Anim.activeBadge}
            dimmed={p2Anim.dimmed}
          >
            <FightCardView
              card={ALL_FIGHT_CARDS[activeClash.p2CardId]}
              flipped={activeClash.p2CardFlipped}
              badgeText={`Turn #${activeClash.turnNumber}`}
              onZoom={() =>
                setInspectTarget({
                  kind: 'card',
                  card: ALL_FIGHT_CARDS[activeClash.p2CardId],
                  flipped: activeClash.p2CardFlipped,
                })
              }
            />
          </AnimatedActionCard>
        </div>
      </div>
    );
  };

  // Build! step contextual helpers for prompt ribbon
  const activeBuilder =
    activeBuildPlayerIndex !== null
      ? state.players[activeBuildPlayerIndex]
      : null;
  const chosenBuildCardId =
    activeBuilder && selectedBuildOptIdx !== null
      ? activeBuilder.buildOptions[selectedBuildOptIdx] ?? null
      : null;
  const chosenBuildCard = chosenBuildCardId
    ? ALL_FIGHT_CARDS[chosenBuildCardId]
    : null;

  const commitSelectedBuild = () => {
    if (
      activeBuildPlayerIndex === null ||
      chosenBuildCardId === null ||
      selectedInsertIndex === null
    ) {
      return;
    }
    const pidx = activeBuildPlayerIndex;
    const cid = chosenBuildCardId;
    const ins = selectedInsertIndex;
    setSelectedBuildOptIdx(null);
    setSelectedInsertIndex(null);
    setHotSeatRevealedIndex(null);
    mutateShared(
      (s) => commitBuildChoice(s, pidx, cid, ins),
      (shown, current) =>
        current.phase === 'build' && current.round === shown.round
    );
  };

  // Contextual Prompt Ribbon content
  const renderPromptRibbon = () => {
    if (state.phase === 'game_over' && !clashPlayer.isPlaying) {
      return null;
    }

    if (state.phase === 'fight' || (state.phase === 'game_over' && clashPlayer.isPlaying)) {
      const isRound1Start = state.round === 1 && state.fightTurnIndex === 0;
      const title =
        state.phase === 'game_over'
          ? 'Final Knockout Clash Resolving...'
          : fightFinished
          ? `Round ${state.round} Complete — Ready for BUILD! Step`
          : `Round ${state.round} • Clash Turn ${state.fightTurnIndex + 1} of ${totalTurnsThisRound}`;
      const sub =
        state.phase === 'game_over'
          ? 'Watch the decisive clash play out before the victory banner appears.'
          : fightFinished
          ? clashPlayer.isPlaying
            ? 'Finishing the final clash animation...'
            : isPhone
            ? 'Next: secretly draft 1 new card into your Fight Deck.'
            : 'All Fight Deck cards resolved! Enter Build! to secretly draft and insert 1 new card.'
          : isPhone
          ? '' // Phones keep the dock to one title line: the ring banner carries the start-of-round advice.
          : isRound1Start
          ? 'Optional: swap your 2 starting cards below, then reveal Turn #1 or toggle Auto-Fight.'
          : 'Both fighters flip simultaneously—watch attacks, blocks, and triggers step through.';

      return (
        <div className={`tt-prompt-ribbon ${setupAnim.waveClass('stage', 'slide')}`}>
          <div className="tt-prompt-main">
            <span className="tt-prompt-icon">
              <Swords size={16} />
            </span>
            <div className="tt-prompt-copy">
              <div className="tt-prompt-title">{title}</div>
              {sub && <div className="tt-prompt-sub">{sub}</div>}
            </div>
          </div>

          <div className="tt-prompt-actions">
            {state.phase === 'fight' && !fightFinished ? (
              <>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={needsSeatClaim || setupAnim.isAnimating}
                  onClick={() => {
                    setPopupDismissedRound(null);
                    setClashPeek(false);
                    if (clashPlayer.isPlaying) clashPlayer.skipToEnd();
                    mutateShared((s) => resolveNextClash(s));
                  }}
                >
                  <Swords size={15} /> Reveal Turn #{state.fightTurnIndex + 1}
                  <span className="tt-kbd-hint">Space</span>
                </button>
                {renderAutoFightControl()}
                {cutscenesEnabled && activeClash && popupDismissedRound === state.round && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      setPopupDismissedRound(null);
                      setClashPeek(false);
                    }}
                  >
                    <Eye size={14} /> Pop Out Fight
                  </button>
                )}
              </>
            ) : state.phase === 'fight' && fightFinished ? (
              <>
                <button
                  type="button"
                  className="btn btn-success"
                  disabled={needsSeatClaim || clashPlayer.isPlaying}
                  onClick={() => mutateShared((s) => enterBuildPhase(s))}
                >
                  <Sparkles size={15} />{' '}
                  {clashPlayer.isPlaying
                    ? 'Resolving Final Clash...'
                    : 'Enter BUILD! Step'}
                  {!clashPlayer.isPlaying && <span className="tt-kbd-hint">Space</span>}
                </button>
                {renderAutoFightControl()}
              </>
            ) : null}
          </div>
        </div>
      );
    }

    // BUILD! Phase Ribbon
    const ribbonClass = `tt-prompt-ribbon is-build${
      activeBuildPlayerIndex === null ? ' is-locked' : ''
    }`;

    if (activeBuildPlayerIndex === null) {
      return (
        <div className={ribbonClass}>
          <div className="tt-prompt-main">
            <span className="tt-prompt-icon">
              <CheckCircle2 size={16} />
            </span>
            <div className="tt-prompt-copy">
              <div className="tt-prompt-title">Your Fight Deck Is Locked In</div>
              <div className="tt-prompt-sub">
                Waiting for your opponent to secretly pick 1 of 3 cards and slide it into their Fight Deck...
              </div>
            </div>
          </div>
          <div className="tt-prompt-actions">{renderAutoFightControl()}</div>
        </div>
      );
    }

    if (needsPrivacyCover && activeBuilder) {
      return (
        <div className={ribbonClass}>
          <div className="tt-prompt-main">
            <span className="tt-prompt-icon">
              <EyeOff size={16} />
            </span>
            <div className="tt-prompt-copy">
              <div className="tt-prompt-title">
                Pass Device to {activeBuilder.name}
              </div>
              <div className="tt-prompt-sub">
                Keep your 3 drafted Build! cards and insertion slot secret from your opponent!
              </div>
            </div>
          </div>
          <div className="tt-prompt-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setHotSeatRevealedIndex(activeBuildPlayerIndex)}
            >
              <Eye size={15} /> Reveal {activeBuilder.name}’s Cards
            </button>
          </div>
        </div>
      );
    }

    // Phones get one-line titles (the top bar already says BUILD!) and tap wording; touch tablets only swap the pointer verbs.
    const buildTitle =
      chosenBuildCard === null
        ? isPhone
          ? `Step 1/2 — ${activeBuilder?.name}: Pick 1 of 3 Cards`
          : `BUILD! Step (${activeBuilder?.name}) — Step 1/2: Pick 1 of 3 Fanned Cards`
        : selectedInsertIndex === null
        ? isPhone
          ? `Step 2/2 — ${activeBuilder?.name}: Tap an Insert Slot`
          : `BUILD! Step (${activeBuilder?.name}) — Step 2/2: ${
              isTouch ? 'Tap' : 'Click'
            } a Glowing "+ Insert Here" Slot`
        : isPhone
        ? `Lock In "${chosenBuildCard.name}" at Slot #${selectedInsertIndex + 1}?`
        : `Ready to Lock In "${chosenBuildCard.name}" at Slot #${selectedInsertIndex + 1}`;
    const buildSub =
      chosenBuildCard === null
        ? isPhone
          ? 'Tap a card to select it and read its effect. The zoom button shows it full-size.'
          : isTouch
          ? 'Tap a card to draft it, or tap its zoom button to inspect.'
          : 'Hover any card in the fan to lift it, click to draft, or press the zoom button to inspect.'
        : selectedInsertIndex === null
        ? `Selected ${chosenBuildCard.name}. Slide it anywhere in your Fight Deck—existing order never changes!`
        : isPhone
        ? 'Tap Lock In to confirm your deck for the next Fight! round.'
        : 'Confirm below to lock your deck programming for the next Fight! round.';

    return (
      <div className={ribbonClass}>
        <div className="tt-prompt-main">
          <span className="tt-prompt-icon">
            <Sparkles size={16} />
          </span>
          <div className="tt-prompt-copy">
            <div className="tt-prompt-title">{buildTitle}</div>
            <div className="tt-prompt-sub">{buildSub}</div>
          </div>
        </div>
        <div className="tt-prompt-actions">
          {renderAutoFightControl()}
          <button
            type="button"
            className="btn btn-success"
            disabled={chosenBuildCardId === null || selectedInsertIndex === null}
            onClick={commitSelectedBuild}
          >
            <CheckCircle2 size={15} /> Lock In at Slot #
            {selectedInsertIndex !== null ? selectedInsertIndex + 1 : '?'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div
      className={`app-shell tt-arena-shell${
        showFightPopup && clashPeek ? ' is-peeking' : ''
      }`}
    >
      <SetupStageToast setup={setupAnim} />
      {/* Slim Top Flow Bar (~60px) */}
      <header className="tt-flowbar">
        <div className="tt-flowbar-left">
          <h1 className="font-display tt-brand-title">TAG TEAM</h1>
          <span className="tt-round-chip">Round {state.round}</span>
          {state.phase === 'fight' && (
            <span className="tt-turn-subchip">
              Turn {Math.min(state.fightTurnIndex, totalTurnsThisRound)}/{totalTurnsThisRound}
            </span>
          )}
        </div>

        <div className="tt-flowbar-center">
          <div className="tt-phase-track" aria-label="Round Phase">
            <span
              className={`tt-phase-pill is-fight${
                state.phase === 'fight' ? ' is-active' : ''
              }`}
            >
              1. Fight!
            </span>
            <span
              className={`tt-phase-pill is-build${
                state.phase === 'build' ? ' is-active' : ''
              }`}
            >
              2. Build!
            </span>
            {state.phase === 'game_over' && (
              <span className="tt-phase-pill is-over is-active">KO</span>
            )}
          </div>

          {/* Live Team Vitality / KO Pips */}
          <div className="tt-score-pips" title="Fighter Vitality (Alive vs KO)">
            <div className="tt-score-side">
              <span className="tt-score-name">{state.players[0].name}</span>
              {state.players[0].fighters.map((f, fi) => {
                const hp = visualStats ? visualStats.hp[0][fi] : f.hp;
                const ko = isFighterKnockedOut(f, hp);
                return (
                  <span
                    key={f.fighterId}
                    className={`tt-ko-pip${ko ? ' is-ko' : ''}`}
                    style={{ background: FIGHTERS[f.fighterId].color }}
                    title={`${FIGHTERS[f.fighterId].name}: ${
                      ko ? 'KO!' : `${hp}/${f.maxHp} HP`
                    }`}
                  />
                );
              })}
            </div>
            <span className="tt-score-vs">VS</span>
            <div className="tt-score-side">
              {state.players[1].fighters.map((f, fi) => {
                const hp = visualStats ? visualStats.hp[1][fi] : f.hp;
                const ko = isFighterKnockedOut(f, hp);
                return (
                  <span
                    key={f.fighterId}
                    className={`tt-ko-pip${ko ? ' is-ko' : ''}`}
                    style={{ background: FIGHTERS[f.fighterId].color }}
                    title={`${FIGHTERS[f.fighterId].name}: ${
                      ko ? 'KO!' : `${hp}/${f.maxHp} HP`
                    }`}
                  />
                );
              })}
              <span className="tt-score-name">{state.players[1].name}</span>
            </div>
          </div>
        </div>

        <div className="tt-flowbar-right">
          <button
            type="button"
            className={`tt-icon-pill-btn${showLogDrawer ? ' is-open' : ''}`}
            onClick={() => setShowLogDrawer((v) => !v)}
            aria-expanded={showLogDrawer}
            aria-label="Toggle Combat Log"
            title="Toggle Combat Log Drawer"
          >
            <ScrollText size={14} />
            <span>Log</span>
            <span className="tt-count-badge">{state.log.length}</span>
          </button>

          <GameMenu
            theme="arena"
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
                id: 'round-info',
                icon: <Dices size={14} />,
                label: `Round ${state.round} • ${
                  state.phase === 'fight'
                    ? 'FIGHT! Step'
                    : state.phase === 'build'
                    ? 'BUILD! Step'
                    : 'Match Complete'
                }`,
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
                id: 'combat-log',
                label: showLogDrawer ? 'Hide Combat Log' : 'Open Combat Log',
                icon: <ScrollText size={15} />,
                badge: String(state.log.length),
                onClick: () => setShowLogDrawer((v) => !v),
              },
              {
                id: 'rules',
                label: 'Rules & Icon Legend',
                icon: <BookOpen size={15} />,
                onClick: () =>
                  setInspectTarget({ kind: 'guide', initialTab: 'rules' }),
              },
              {
                id: 'rematch',
                label: 'Quick Rematch (Same Teams)',
                icon: <RotateCcw size={15} />,
                onClick: handleRematch,
              },
            ]}
            onNewGame={handleLeaveOrReset}
            newGameLabel={lanRoomId ? 'Leave room' : 'New match'}
            onBackHome={onBackHome}
          />
        </div>
      </header>

      {lanRoomId && errorMsg && (
        <p role="alert" className="room-action-error">
          {errorMsg}
        </p>
      )}

      {/* Full-Bleed Arena Stage */}
      <main className="tt-stage">
        {/* Floating Contextual Prompt Ribbon */}
        {renderPromptRibbon()}

        {/* Fighter Teams HUD Row */}
        <section className="tt-teams-grid" aria-label="Fighters Status">
          {([0, 1] as const).map((idx) => {
            const p = state.players[idx];
            const isMine = controlledPlayerIndex === idx;
            return (
              <div
                key={p.id}
                className={`tt-team-panel${isMine ? ' is-mine' : ''}`}
              >
                <div className="tt-team-head">
                  <div className="tt-team-ident">
                    <strong className="tt-team-name">{p.name}</strong>
                    {isMine && <span className="tt-tag-you">YOU</span>}
                    {p.doubleNextTurn && (
                      <span className="tt-tag-reanim">×2 REANIMATION NEXT!</span>
                    )}
                  </div>
                  {state.phase === 'build' && (
                    <span
                      className={`tt-build-status ${
                        p.buildLocked ? 'is-done' : 'is-drafting'
                      }`}
                    >
                      {p.buildLocked ? 'Build Locked ✓' : 'Drafting...'}
                    </span>
                  )}
                </div>

                <div className="tt-fighters-pair">
                  {renderFighterPanel(
                    p.fighters[0],
                    p.activeFighterIndex === 0,
                    idx,
                    0
                  )}
                  {renderFighterPanel(
                    p.fighters[1],
                    p.activeFighterIndex === 1,
                    idx,
                    1
                  )}
                </div>
              </div>
            );
          })}
        </section>

        {/* Center Ring Stage: FIGHT! (quiescent placeholder when popped out so zero duplicate animation runs behind the popup!) */}
        {(state.phase === 'fight' ||
          (state.phase === 'game_over' && clashPlayer.isPlaying)) && (
          <section className="tt-ring-stage" aria-label="Clash Arena">
            {showFightPopup && !clashPeek ? (
              <div className="tt-ring-popped-out">
                <div className="tt-clash-empty-emblem">
                  <Swords size={24} />
                </div>
                <div className="font-display" style={{ fontSize: 17, fontWeight: 800, color: '#fff' }}>
                  Round {state.round} Fight Arena Active in Spotlight
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--tt-text-soft)' }}>
                  Turn {Math.min(state.fightTurnIndex, totalTurnsThisRound)} of {totalTurnsThisRound}
                  {autoFightAgreed ? ' · Auto-Fight Engaged' : ''}
                </div>
              </div>
            ) : (
              renderAnimatedClashArena()
            )}
          </section>
        )}

        {/* Center Ring Stage: BUILD! Step with Shared CardHandFan + Glowing Insert Slots */}
        {state.phase === 'build' && (
          <section className="tt-ring-stage is-build" aria-label="Build Step">
            {activeBuildPlayerIndex === null ? (
              <div className="tt-build-locked-box">
                <CheckCircle2 size={40} color="#34d399" />
                <div
                  className="font-display"
                  style={{ fontSize: 21, color: '#6ee7b7' }}
                >
                  {myCrowWaiting ? 'CROW’S EYE — WAIT FOR YOUR OPPONENT' : 'YOUR FIGHT DECK IS LOCKED IN ✓'}
                </div>
                <p
                  style={{
                    margin: 0,
                    color: 'var(--tt-text-soft)',
                    fontSize: 13.5,
                    maxWidth: 480,
                  }}
                >
                  {myCrowWaiting
                    ? 'Morgan’s Crow’s Eye: your opponent picks their Build! card first and shows it to you. Then you draw your 3 cards.'
                    : 'Waiting for your opponent to secretly draft 1 of 3 cards and slide it into their Fight Deck...'}
                </p>
              </div>
            ) : needsPrivacyCover && activeBuilder ? (
              <div className="tt-privacy-cover">
                <EyeOff size={38} color="#38bdf8" />
                <div
                  className="font-display"
                  style={{ fontSize: 22, color: 'var(--tt-gold-soft)' }}
                >
                  PASS DEVICE TO {activeBuilder.name.toUpperCase()}
                </div>
                <p
                  style={{
                    margin: 0,
                    color: 'var(--tt-text-soft)',
                    fontSize: 13,
                  }}
                >
                  Keep your 3 drafted cards and placement slot secret!
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setHotSeatRevealedIndex(activeBuildPlayerIndex)}
                >
                  <Eye size={15} /> Reveal {activeBuilder.name}’s 3 Build Cards
                </button>
              </div>
            ) : activeBuilder ? (
              <div className="tt-build-layout">
                <div className="tt-build-fan-wrap">
                  <div
                    className="tt-section-kicker"
                    style={{ width: '100%', justifyContent: 'center' }}
                  >
                    <span>Step 1 — Draft 1 of 3 Cards (Other 2 go to bottom of Build Deck)</span>
                  </div>

                  {activeBuilder.crowSeenCardId && ALL_FIGHT_CARDS[activeBuilder.crowSeenCardId] && (
                    <div className="tt-crow-reveal" role="status">
                      <img
                        src={TT_CUTOUT_ASSETS.tokens.crow}
                        alt=""
                        aria-hidden="true"
                        className="tt-crow-reveal-icon"
                      />
                      <span>
                        <strong>Crow’s Eye:</strong> {state.players[activeBuildPlayerIndex === 0 ? 1 : 0].name} added{' '}
                      </span>
                      <button
                        type="button"
                        className="tt-crow-reveal-card"
                        onClick={() =>
                          setInspectTarget({
                            kind: 'card',
                            card: ALL_FIGHT_CARDS[activeBuilder.crowSeenCardId!],
                          })
                        }
                      >
                        {ALL_FIGHT_CARDS[activeBuilder.crowSeenCardId].name} ⓘ
                      </button>
                      <span>to their Fight Deck (slot kept secret).</span>
                    </div>
                  )}

                  <CardHandFan<string>
                    items={activeBuilder.buildOptions}
                    getKey={(cid, optIdx) => `${cid}_${optIdx}`}
                    className="tt-build-fan"
                    maxStepDeg={4.5}
                    maxHalfSpreadDeg={10}
                    arcDepth={2.6}
                    overlapPx={12}
                    ariaLabel="Build Step Draft Options"
                    isSelected={(_, optIdx) => selectedBuildOptIdx === optIdx}
                    isPlayable={() => true}
                    renderItem={(cid, optIdx) => (
                      <FightCardView
                        card={ALL_FIGHT_CARDS[cid]}
                        selected={selectedBuildOptIdx === optIdx}
                        onClick={() => setSelectedBuildOptIdx(optIdx)}
                        onZoom={() =>
                          setInspectTarget({
                            kind: 'card',
                            card: ALL_FIGHT_CARDS[cid],
                          })
                        }
                      />
                    )}
                  />

                  {/* Phones: three cards share one row, so the picked card's rules text is spelled out here. */}
                  {isPhone && (
                    <div className="tt-build-detail" aria-live="polite">
                      {chosenBuildCard ? (
                        <>
                          <strong
                            style={{ color: FIGHTERS[chosenBuildCard.fighterId].color }}
                          >
                            {chosenBuildCard.name}
                          </strong>
                          <span>{chosenBuildCard.description}</span>
                          {chosenBuildCard.instantBonus && (
                            <span className="tt-build-detail-bonus">
                              Instant Bonus: {chosenBuildCard.instantBonus.label}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="tt-build-detail-hint">
                          Tap a card to read its effect here.
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="tt-section-kicker">
                  <span>
                    Step 2 — Slide Into Your Fight Deck (Existing Order Never Changes)
                  </span>
                  {isPhone ? (
                    // Phones name the drafted card in the read-out above; from 3 cards on, the track scrolls sideways.
                    activeBuilder.fightDeck.length >= 3 && (
                      <span className="tt-swipe-hint">
                        Swipe ↔ for all {activeBuilder.fightDeck.length + 1} slots
                      </span>
                    )
                  ) : (
                    chosenBuildCard && (
                      <span style={{ color: '#7dd3fc' }}>
                        Drafting: {chosenBuildCard.name}
                      </span>
                    )
                  )}
                </div>

                <div className="tt-insert-track">
                  {Array.from({
                    length: activeBuilder.fightDeck.length + 1,
                  }).map((_, insertPos) => {
                    const isPickedPos = selectedInsertIndex === insertPos;
                    const existingSlot = activeBuilder.fightDeck[insertPos];

                    return (
                      <React.Fragment key={insertPos}>
                        <button
                          type="button"
                          className={`tt-insert-slot${
                            isPickedPos
                              ? ' is-picked'
                              : chosenBuildCard !== null
                              ? ' is-ready'
                              : ''
                          }`}
                          onClick={() => setSelectedInsertIndex(insertPos)}
                        >
                          <Plus size={16} />
                          <span>
                            {insertPos === 0
                              ? 'Top (#1)'
                              : insertPos === activeBuilder.fightDeck.length
                              ? `End (#${insertPos + 1})`
                              : `Slot #${insertPos + 1}`}
                          </span>
                          <span style={{ fontSize: 9.5, opacity: 0.85 }}>
                            {isPickedPos ? '✓ Insert Here' : 'Insert Here'}
                          </span>
                          {isPickedPos && chosenBuildCard && (
                            <span className="tt-insert-ghost">
                              {chosenBuildCard.name}
                            </span>
                          )}
                        </button>

                        {existingSlot && (
                          <FightCardView
                            card={ALL_FIGHT_CARDS[existingSlot.cardId]}
                            compact
                            width={122}
                            flipped={existingSlot.flipped}
                            badgeText={`Now #${insertPos + 1}`}
                            onZoom={() =>
                              setInspectTarget({
                                kind: 'card',
                                card: ALL_FIGHT_CARDS[existingSlot.cardId],
                                flipped: existingSlot.flipped,
                              })
                            }
                          />
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </section>
        )}

        {/* Bottom Fight Decks Dock (Full Viewport Width — Log lives in Drawer!) */}
        <section className="tt-decks-dock" aria-label="Fight Decks">
          {renderDeckStrip(state.players[0], 0)}
          {renderDeckStrip(state.players[1], 1)}
        </section>
      </main>

      {/* Collapsible Battle Log Drawer */}
      {showLogDrawer && (
        <>
          <div
            className="tt-drawer-backdrop"
            onClick={() => setShowLogDrawer(false)}
          />
          <aside
            className="tt-log-drawer"
            aria-label="Combat Log Drawer"
          >
            <div className="tt-log-drawer-head">
              <div className="tt-log-drawer-title">
                <ScrollText size={16} />
                <span>Combat Chronicle</span>
                <span className="tt-count-badge">{state.log.length}</span>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowLogDrawer(false)}
                aria-label="Close Combat Log"
              >
                <X size={15} />
              </button>
            </div>
            <div className="tt-log-drawer-body">
              {state.log.length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--tt-text-muted)', padding: 12 }}>
                  No combat events recorded yet. Reveal Turn #1 to begin!
                </div>
              ) : (
                state.log.map((entry) => (
                  <div
                    key={entry.id}
                    className={`tt-log-entry cat-${entry.category}`}
                  >
                    {entry.message}
                  </div>
                ))
              )}
            </div>
          </aside>
        </>
      )}

      {/* Seat Claim Modal */}
      {needsSeatClaim && (
        <div className="tt-modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 460 }}>
            <h2 className="modal-title">Choose Your Seat</h2>
            <p className="modal-subtitle">
              Select which player you are controlling in Tag Team room{' '}
              <strong>{lanRoomId}</strong>.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {state.players.map((p) => {
                const taken = Boolean(
                  seatOwners[p.id] && seatOwners[p.id] !== clientId
                );
                return (
                  <div
                    key={p.id}
                    className="dash-card-panel"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 14px',
                    }}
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
                      className={`btn btn-sm ${
                        taken ? 'btn-ghost' : 'btn-primary'
                      }`}
                      onClick={async () => {
                        if (!lanRoomId) return;
                        const res = await claimSeatInGame<TagTeamState>(
                          lanRoomId,
                          clientId,
                          p.id,
                          taken
                        );
                        if (res.data) {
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

      {/* KO / Match Over Modal (waits until final clash animation finishes playing!) */}
      {state.winnerIndex !== null && !clashPlayer.isPlaying && (
        <div className="tt-modal-backdrop">
          <div
            className="modal-card"
            style={{
              maxWidth: 480,
              textAlign: 'center',
              borderColor: '#facc15',
            }}
          >
            <div style={{ marginBottom: 10 }}>
              {state.winnerIndex === 'draw' ? (
                <Skull size={48} color="#facc15" />
              ) : (
                <Award size={48} color="#34d399" />
              )}
            </div>
            <h2 className="modal-title" style={{ fontSize: 28 }}>
              {state.winnerIndex === 'draw'
                ? 'DRAW!'
                : `${state.players[state.winnerIndex].name.toUpperCase()} WINS!`}
            </h2>
            <p className="modal-subtitle">{state.winReason}</p>
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                gap: 10,
                flexWrap: 'wrap',
              }}
            >
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleRematch}
              >
                <RotateCcw size={15} /> Rematch
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleLeaveOrReset}
              >
                Change Fighters
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={onBackHome}
              >
                Game Hub
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MERLIN — GAIN ANCIENT KNOWLEDGE: choose where the Special marker advances (Arthur's Legacy) */}
      {pendingKnowledge && knowledgeOpen &&
        typeof document !== 'undefined' &&
        (() => {
          const side = pendingKnowledge.side;
          const merlin = state.players[side].fighters[pendingKnowledge.fighterIdx];
          const markers = merlin.treeMarkers ?? [];
          const activeIdx = merlin.treeActive ?? null;
          const cur = activeIdx !== null ? TREE_NODES[markers[activeIdx]] : null;
          const children = cur ? MERLIN_TREE.filter((n) => n.parent === cur.id) : [];
          const optionLabel = (id: string) => {
            const n = TREE_NODES[id];
            if (n.branch) return TREE_BRANCH_LABEL[n.branch];
            return id === 'up' ? 'Up the trunk (Heal or Block Branch next)' : 'Down the roots (Attack or Direct Damage Branch next)';
          };
          const disabledReason = (id: string) => {
            if (knowledgeOptions.includes(id)) return null;
            const n = TREE_NODES[id];
            return n.branch
              ? `Another Special marker is already on the ${TREE_BRANCH_LABEL[n.branch]}`
              : 'Every Branch beyond this space is already taken';
          };
          return createPortal(
            knowledgePeek ? (
              <div
                className="bgh-cs-peek-bar"
                role="status"
                aria-live="polite"
                style={{ ['--cs-accent' as string]: '#a78bfa' }}
              >
                <span className="bgh-cs-peek-label">
                  <Sparkles size={14} color="#a78bfa" />
                  <strong>Merlin: choose where Ancient Knowledge leads</strong>
                </span>
                <button
                  type="button"
                  className="bgh-cs-btn is-primary"
                  onClick={() => setKnowledgePeek(false)}
                >
                  <Eye size={13} /> Return to Choice <kbd className="bgh-cs-kbd">P</kbd>
                </button>
              </div>
            ) : (
              <div
                className="bgh-cs-backdrop"
                role="dialog"
                aria-modal="true"
                aria-label="Merlin gains Ancient Knowledge"
                style={{ ['--cs-accent' as string]: '#a78bfa' }}
              >
                <div className="bgh-cs-modal tt-knowledge-modal">
                  <div className="bgh-cs-head">
                    <div>
                      <div className="bgh-cs-kicker">
                        <Sparkles size={12} /> {state.players[side].name.toUpperCase()} · MERLIN’S TREE
                        {pendingKnowledge.remaining > 1 ? ` · ${pendingKnowledge.remaining} MOVES LEFT` : ''}
                      </div>
                      <h2 className="bgh-cs-title">Gain Ancient Knowledge</h2>
                    </div>
                  </div>
                  <div className="tt-knowledge-body">
                    <div className="tt-knowledge-tree">
                      <img src={FIGHTERS.merlin.boardBackUrl} alt="Merlin’s Tree board" />
                      {markers.map((nid, mi) => {
                        const n = TREE_NODES[nid];
                        if (!n) return null;
                        return (
                          <span
                            key={`m-${nid}-${mi}`}
                            className={`tt-tree-marker${mi === activeIdx ? ' is-active' : ''}`}
                            style={{ left: `${n.x}%`, top: `${n.y}%` }}
                          />
                        );
                      })}
                      {knowledgeOptions.map((id, oi) => {
                        const n = TREE_NODES[id];
                        return (
                          <span
                            key={`o-${id}`}
                            className="tt-tree-option-dot"
                            style={{ left: `${n.x}%`, top: `${n.y}%` }}
                            aria-hidden="true"
                          >
                            {oi + 1}
                          </span>
                        );
                      })}
                    </div>
                    <div className="tt-knowledge-options">
                      <p className="tt-knowledge-hint">
                        Move Merlin’s active Special marker 1 space. Each Branch holds only one marker; reaching a ringed Branch end gives Merlin 1 Power and starts the next marker from the Pool.
                      </p>
                      {children.map((n) => {
                        const reason = disabledReason(n.id);
                        const num = knowledgeOptions.indexOf(n.id) + 1;
                        return (
                          <button
                            key={n.id}
                            type="button"
                            className="tt-knowledge-option"
                            disabled={Boolean(reason)}
                            title={reason ?? undefined}
                            onClick={() => pickKnowledge(n.id)}
                          >
                            <span className="tt-knowledge-num">{reason ? '–' : num}</span>
                            <span className="tt-knowledge-text">
                              <strong>{optionLabel(n.id)}</strong>
                              <span>
                                {n.actions.length ? `Adds: ${describeTreeActions(n.actions)}` : 'No Action on this space'}
                                {n.end ? ' · Branch end: +1 Power' : ''}
                              </span>
                              {reason && <em>{reason}</em>}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="bgh-cs-foot">
                    <button
                      type="button"
                      className="bgh-cs-btn is-accent"
                      onClick={() => setKnowledgePeek(true)}
                      title="Peek at the arena behind this choice (P)"
                    >
                      <Eye size={13} /> Peek Board <kbd className="bgh-cs-kbd">P</kbd>
                    </button>
                  </div>
                </div>
              </div>
            ),
            document.body
          );
        })()}

      {pendingKnowledge && knowledgeChooser === null && (
        <div className="tt-knowledge-wait" role="status" aria-live="polite">
          <Sparkles size={13} /> Waiting for {state.players[pendingKnowledge.side].name} to choose Merlin’s Tree Branch…
        </div>
      )}

      {/* POPPED-OUT ANIMATED FIGHT ARENA POPUP (portaled to document.body; full step-by-step animation + Reveal Turn + Multiplayer Auto-Fight inside!) */}
      {showFightPopup &&
        typeof document !== 'undefined' &&
        createPortal(
          clashPeek ? (
            <div
              className="bgh-cs-peek-bar"
              role="status"
              aria-live="polite"
              style={{ ['--cs-accent' as string]: '#f97316' }}
            >
              <span className="bgh-cs-peek-label">
                <Swords size={14} color="#f97316" />
                <strong>
                  Round {state.round} · Turn{' '}
                  {Math.min(state.fightTurnIndex, totalTurnsThisRound)}/{totalTurnsThisRound}
                </strong>
              </span>
              <button
                type="button"
                className="bgh-cs-btn is-primary"
                onClick={() => setClashPeek(false)}
              >
                <Eye size={13} /> Return to Fight <kbd className="bgh-cs-kbd">P</kbd>
              </button>
              <button
                type="button"
                className="bgh-cs-btn"
                onClick={() => {
                  setPopupDismissedRound(state.round);
                  setClashPeek(false);
                }}
              >
                Minimize <kbd className="bgh-cs-kbd">Esc</kbd>
              </button>
            </div>
          ) : (
            <div
              className="bgh-cs-backdrop tt-fight-popup-backdrop"
              role="dialog"
              aria-modal="true"
              aria-label={`Round ${state.round} Fight Arena`}
              style={{ ['--cs-accent' as string]: '#f97316' }}
            >
              <div className="bgh-cs-modal tt-fight-popup">
                {/* Popup Header */}
                <div className="bgh-cs-head">
                  <div>
                    <div className="bgh-cs-kicker">
                      <Swords size={12} /> TAG TEAM · ROUND {state.round} · TURN{' '}
                      {Math.min(state.fightTurnIndex, totalTurnsThisRound)} OF{' '}
                      {totalTurnsThisRound}
                      {autoFightAgreed && (
                        <span className="tt-popup-auto-pill">AUTO-FIGHT ACTIVE</span>
                      )}
                    </div>
                    <h2 className="bgh-cs-title">
                      {activeClash
                        ? `${FIGHTERS[activeClash.p1FighterId].name} vs ${
                            FIGHTERS[activeClash.p2FighterId].name
                          }`
                        : `Round ${state.round} Fight Arena`}
                    </h2>
                  </div>
                  <div className="bgh-cs-head-actions">
                    <button
                      type="button"
                      className="bgh-cs-btn is-accent"
                      onClick={() => setClashPeek(true)}
                      title="Peek at the full arena & Fight Decks behind the popup (P)"
                    >
                      <Eye size={13} /> Peek Board <kbd className="bgh-cs-kbd">P</kbd>
                    </button>
                    <button
                      type="button"
                      className="bgh-cs-close"
                      onClick={() => {
                        setPopupDismissedRound(state.round);
                        setClashPeek(false);
                      }}
                      aria-label="Minimize fight popup"
                      title="Minimize fight popup to inline ring (Esc)"
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>

                {/* Live Animated Fighter HP & Power Strip (updates step-by-step with visualStats!) */}
                <div className="tt-popup-vitality-strip">
                  {([0, 1] as const).map((side) => {
                    const p = state.players[side];
                    return (
                      <div key={p.id} className="tt-popup-team-vitals">
                        <span className="tt-popup-team-label">{p.name}</span>
                        <div className="tt-popup-fighters-mini">
                          {p.fighters.map((f, fi) => {
                            const def = FIGHTERS[f.fighterId];
                            const liveHp = visualStats ? visualStats.hp[side][fi] : f.hp;
                            const livePow = visualStats
                              ? visualStats.power[side][fi]
                              : f.power;
                            const pct = Math.max(
                              0,
                              Math.min(100, (liveHp / Math.max(1, f.maxHp)) * 100)
                            );
                            const isActive = p.activeFighterIndex === fi;
                            return (
                              <div
                                key={f.fighterId}
                                className={`tt-popup-fighter-pill${
                                  isActive ? ' is-active' : ''
                                }${liveHp <= 0 ? ' is-ko' : ''}`}
                                style={{ ['--tt-fcol' as string]: def.color }}
                              >
                                <img
                                  src={def.portraitUrl}
                                  alt={def.name}
                                  className="tt-popup-fighter-thumb"
                                />
                                <div className="tt-popup-fighter-info">
                                  <div className="tt-popup-fighter-top">
                                    <strong>{def.name}</strong>
                                    <span>
                                      {liveHp}/{f.maxHp} HP · ⚡{livePow}
                                    </span>
                                  </div>
                                  <div className="tt-popup-hp-bar">
                                    <div
                                      className="tt-popup-hp-fill"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Full Live Animated Fight Stage (AnimatedActionCard + BattleProjectileLane + BattleStepBanner!) */}
                <div className="tt-popup-stage-host">{renderAnimatedClashArena()}</div>

                {/* Interactive Fight Controls Right Inside the Popup */}
                <div className="bgh-cs-foot tt-popup-foot">
                  <button
                    type="button"
                    className="bgh-cs-link"
                    onClick={() => {
                      setCutscenesEnabled(false);
                      setClashPeek(false);
                    }}
                  >
                    Prefer inline board? Turn Combat Cutscenes Off
                  </button>

                  <div className="tt-popup-controls">
                    {renderAutoFightControl()}
                    {state.phase === 'fight' && !fightFinished ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={needsSeatClaim || setupAnim.isAnimating}
                        onClick={() => {
                          if (clashPlayer.isPlaying) clashPlayer.skipToEnd();
                          mutateShared((s) => resolveNextClash(s));
                        }}
                      >
                        <Swords size={15} /> Reveal Turn #{state.fightTurnIndex + 1}
                        <span className="tt-kbd-hint">Space</span>
                      </button>
                    ) : state.phase === 'fight' && fightFinished ? (
                      <button
                        type="button"
                        className="btn btn-success"
                        disabled={needsSeatClaim || clashPlayer.isPlaying}
                        onClick={() => mutateShared((s) => enterBuildPhase(s))}
                      >
                        <Sparkles size={15} />{' '}
                        {clashPlayer.isPlaying
                          ? 'Resolving Final Clash...'
                          : 'Enter BUILD! Step'}
                        {!clashPlayer.isPlaying && (
                          <span className="tt-kbd-hint">Space</span>
                        )}
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          ),
          document.body
        )}

      {showHotkeys && (
        <HotkeysGuideModal
          title="Tag Team — Keyboard Hotkeys"
          subtitle="Step through clashes, toggle Auto-Fight, and manage Cutscenes from your keyboard."
          accentColor="#f97316"
          shortcuts={TAG_TEAM_HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}

      {/* Contextual Fighter, Card, and Rules/Icon Legend Inspector */}
      <TagTeamHelpCard
        target={inspectTarget}
        onSelectTarget={setInspectTarget}
        onClose={() => setInspectTarget(null)}
      />
    </div>
  );
};
