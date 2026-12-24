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
  fetchActiveRooms,
  sanitizeRoomCode,
} from '../../hub/lanSync';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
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

import {
  isFighterKnockedOut,
  OFFICIAL_FIRST_P1,
  OFFICIAL_FIRST_P2,
  TAG_TEAM_SETUP_WAVES,
  type TagTeamAppProps,
} from './viewHelpers';
import { TagTeamBuildDock } from './components/TagTeamBuildDock';
import { TagTeamModals } from './components/TagTeamModals';
import { TagTeamLanLobby, TagTeamSetup } from './components/TagTeamSetup';

export const TagTeamApp: React.FC<TagTeamAppProps> = ({
  initialRoomCode,
  onBackHome,
}) => {
  const [state, setState] = useState<TagTeamState | null>(null);
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);
  const lan = useLanRoom<TagTeamState>({
    gameType: 'tag-team',
    initialRoomCode,
    maxPlayers: 2,
    setLocalState: setState,
    onStateSync: (nextState, payload) => {
      if (payload.phase === 'playing' && nextState) {
        setState(nextState);
      } else if (payload.phase === 'lobby') {
        setState(null);
      }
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
  useSeedForOneGame(state, lan.roomId, setSeedInput);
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
    const code = sanitizeRoomCode(roomCodeInput);
    await lan.createLobby(
      code,
      myName.trim() || 'Player 1',
      { seed: resolveGameSeed(seedInput) },
      { useBlightedIslandCard: false }
    );
  };

  const handleJoinRoom = async (roomId: string) => {
    await lan.joinRoom(roomId, myName.trim() || '');
  };

  const handleToggleLobbyFighter = async (fid: FighterId) => {
    if (!lanRoomId || !lobbyState) return;
    const me = lobbyState.members.find((m) => m.clientId === clientId);
    if (!me) return;

    let nextFighters: string[];
    if (me.fighterIds.includes(fid)) {
      nextFighters = me.fighterIds.filter((id) => id !== fid);
    } else if (me.fighterIds.length >= 2) {
      nextFighters = [me.fighterIds[1], fid];
    } else {
      nextFighters = [...me.fighterIds, fid];
    }

    await lan.updateMember({
      fighterIds: nextFighters,
      ready: false,
    });
  };

  const handleSwapLobbyOrder = async () => {
    if (!lanRoomId || !lobbyState) return;
    const me = lobbyState.members.find((m) => m.clientId === clientId);
    if (!me || me.fighterIds.length !== 2) return;
    await lan.updateMember({
      fighterIds: [me.fighterIds[1], me.fighterIds[0]],
      ready: false,
    });
  };

  const handleUpdateLobbyMe = async (patch: { name?: string; ready?: boolean }) => {
    await lan.updateMember(patch);
  };

  const lobbyAl = lobbyState?.settings?.arthursLegacy === true;

  const handleToggleLobbyAl = async () => {
    if (!lanRoomId || !lobbyState || lobbyState.hostClientId !== clientId) return;
    setErrorMsg(null);
    await lan.updateSettings({
      arthursLegacy: !lobbyAl,
    });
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

    const ok = await lan.startGame(fresh, owners);
    if (ok) setSetupRunSeq((n) => n + 1);
  };

  const handleLeaveOrReset = async () => {
    setPopupDismissedRound(null);
    setClashPeek(false);
    setShowLogDrawer(false);
    await lan.leaveRoom();
    setState(null);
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
    void lan.leaveRoom();
    setSetupRunSeq((n) => n + 1);
    setState(createTagTeamGame(cfg));
  };

  // === VIEW 1: LAN FIGHTER SELECT LOBBY ===
  if (lanRoomId && lanPhase === 'lobby' && lobbyState) {
    return (
      <TagTeamLanLobby
        lanRoomId={lanRoomId}
        lobbyState={lobbyState}
        lobbyAl={lobbyAl}
        lanClientsCount={lanClientsCount}
        clientId={clientId}
        errorMsg={errorMsg}
        linkCopyState={linkCopyState}
        handleCopyLink={handleCopyLink}
        handleLeaveOrReset={handleLeaveOrReset}
        handleUpdateLobbyMe={handleUpdateLobbyMe}
        handleSwapLobbyOrder={handleSwapLobbyOrder}
        handleToggleLobbyAl={handleToggleLobbyAl}
        handleToggleLobbyFighter={handleToggleLobbyFighter}
        handleStartLobbyMatch={handleStartLobbyMatch}
        inspectTarget={inspectTarget}
        setInspectTarget={setInspectTarget}
      />
    );
  }

  // === VIEW 2: VISUAL 12-FIGHTER SETUP SCREEN ===
  if (!state) {
    return (
      <TagTeamSetup
        onBackHome={onBackHome}
        setupMode={setupMode}
        setSetupMode={setSetupMode}
        activeRooms={activeRooms}
        handleJoinRoom={handleJoinRoom}
        myName={myName}
        setMyName={setMyName}
        roomCodeInput={roomCodeInput}
        setRoomCodeInput={setRoomCodeInput}
        errorMsg={errorMsg}
        seedInput={seedInput}
        setSeedInput={setSeedInput}
        handleCreateLobby={handleCreateLobby}
        p1Name={p1Name}
        setP1Name={setP1Name}
        p2Name={p2Name}
        setP2Name={setP2Name}
        p1Team={p1Team}
        p2Team={p2Team}
        draftingSide={draftingSide}
        setDraftingSide={setDraftingSide}
        swapLocalTeamOrder={swapLocalTeamOrder}
        applyOfficialFirstGame={applyOfficialFirstGame}
        applyRandomizeTeams={applyRandomizeTeams}
        isTouch={isTouch}
        alEnabled={alEnabled}
        toggleLocalAl={toggleLocalAl}
        toggleLocalTeamPick={toggleLocalTeamPick}
        startLocalOrAiMatch={startLocalOrAiMatch}
        inspectTarget={inspectTarget}
        setInspectTarget={setInspectTarget}
      />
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
          <TagTeamBuildDock
            state={state}
            activeBuildPlayerIndex={activeBuildPlayerIndex}
            activeBuilder={activeBuilder}
            myCrowWaiting={myCrowWaiting}
            needsPrivacyCover={needsPrivacyCover}
            setHotSeatRevealedIndex={setHotSeatRevealedIndex}
            selectedBuildOptIdx={selectedBuildOptIdx}
            setSelectedBuildOptIdx={setSelectedBuildOptIdx}
            selectedInsertIndex={selectedInsertIndex}
            setSelectedInsertIndex={setSelectedInsertIndex}
            chosenBuildCard={chosenBuildCard}
            isPhone={isPhone}
            setInspectTarget={setInspectTarget}
          />
        )}

        {/* Bottom Fight Decks Dock (Full Viewport Width — Log lives in Drawer!) */}
        <section className="tt-decks-dock" aria-label="Fight Decks">
          {renderDeckStrip(state.players[0], 0)}
          {renderDeckStrip(state.players[1], 1)}
        </section>
      </main>

      <TagTeamModals
        state={state}
        lanRoomId={lanRoomId}
        clientId={clientId}
        seatOwners={seatOwners}
        onClaimSeat={(playerId, force) => void lan.claimSeat(playerId, force)}
        showLogDrawer={showLogDrawer}
        setShowLogDrawer={setShowLogDrawer}
        needsSeatClaim={needsSeatClaim}
        clashIsPlaying={clashPlayer.isPlaying}
        skipClashToEnd={clashPlayer.skipToEnd}
        handleRematch={handleRematch}
        handleLeaveOrReset={handleLeaveOrReset}
        onBackHome={onBackHome}
        pendingKnowledge={pendingKnowledge}
        knowledgeOpen={knowledgeOpen}
        knowledgeChooser={knowledgeChooser}
        knowledgePeek={knowledgePeek}
        setKnowledgePeek={setKnowledgePeek}
        knowledgeOptions={knowledgeOptions}
        pickKnowledge={pickKnowledge}
        showFightPopup={showFightPopup}
        clashPeek={clashPeek}
        setClashPeek={setClashPeek}
        setPopupDismissedRound={setPopupDismissedRound}
        totalTurnsThisRound={totalTurnsThisRound}
        autoFightAgreed={autoFightAgreed}
        activeClash={activeClash}
        visualStats={visualStats}
        renderAnimatedClashArena={renderAnimatedClashArena}
        setCutscenesEnabled={setCutscenesEnabled}
        renderAutoFightControl={renderAutoFightControl}
        fightFinished={fightFinished}
        setupIsAnimating={setupAnim.isAnimating}
        mutateShared={mutateShared}
        showHotkeys={showHotkeys}
        setShowHotkeys={setShowHotkeys}
        inspectTarget={inspectTarget}
        setInspectTarget={setInspectTarget}
      />
    </div>
  );
};
